-- Scripture memory: accounts, syncing, friend groups and friends.
-- Paste all of this into Supabase > SQL Editor and run it once. Running it again is safe.

create table if not exists public.items (
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key       text not null check (key ~ '^(chapters|verses|texts|settings)/[a-z0-9-]{1,80}$'),
  data      jsonb check (data is null or octet_length(data::text) < 200000),
  deleted   boolean not null default false,
  rev       bigint not null default 1,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, key)
);
create index if not exists items_changed on public.items (user_id, synced_at);

-- Each person can only ever see and change their own rows.
alter table public.items enable row level security;
drop policy if exists "own items" on public.items;
create policy "own items" on public.items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.items from anon, authenticated;
grant select, insert, update on public.items to authenticated;

-- Everything that changed since the last pull (with a little overlap, so nothing slips through).
create or replace function public.pull_items(since timestamptz default null)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select jsonb_build_object('now', clock_timestamp(), 'items', coalesce(jsonb_agg(
    jsonb_build_object('key', key, 'data', data, 'deleted', deleted, 'rev', rev)), '[]'::jsonb))
  from public.items
  where user_id = (select auth.uid())
    and (since is null or synced_at > since - interval '30 seconds');
$$;

-- Save changes. A change made against an old revision is refused and reported as a conflict.
create or replace function public.push_items(changes jsonb)
returns jsonb language plpgsql volatile security invoker set search_path = '' as $$
declare c jsonb; r bigint; result jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if jsonb_array_length(changes) > 100 then raise exception 'too many changes at once'; end if;
  if (select count(*) from public.items where user_id = auth.uid()) > 6000 then raise exception 'library is full'; end if;
  for c in select value from jsonb_array_elements(changes) loop
    r := null;
    insert into public.items as i (user_id, key, data, deleted)
    values (auth.uid(), c->>'key', nullif(c->'data', 'null'::jsonb), coalesce((c->>'deleted')::boolean, false))
    on conflict (user_id, key) do update
      set data = excluded.data, deleted = excluded.deleted, rev = i.rev + 1, synced_at = clock_timestamp()
      where i.rev = coalesce((c->>'base')::bigint, 0)
    returning i.rev into r;
    result := result || case when r is null
      then jsonb_build_object('key', c->>'key', 'conflict', true)
      else jsonb_build_object('key', c->>'key', 'rev', r) end;
  end loop;
  return result;
end $$;

-- ---- Friend groups ----
-- Nobody can read or write these tables directly. The functions below are the only way in,
-- and they never reveal an email address or the words of a passage. Which passages someone
-- practices is only shared if they turn that on (group_history).
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  owner uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  joined_at timestamptz not null default clock_timestamp(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user on public.group_members (user_id);
create table if not exists public.scores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  week date not null, points int not null, level int not null, streak int not null, verses int not null
);
-- For profiles. Empty until that person next opens the app.
alter table public.scores add column if not exists total int, add column if not exists best int, add column if not exists days int, add column if not exists badges int;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.scores enable row level security;
revoke all on public.groups, public.group_members, public.scores from anon, authenticated;

-- ---- Friends ----
-- One person asks, the other says yes, and then each can open the other's profile. People find each other
-- by a personal code, never by searching. Like groups, nobody can touch these tables directly.
create table if not exists public.people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
);
create table if not exists public.friends (
  asker uuid not null references auth.users (id) on delete cascade,
  friend uuid not null references auth.users (id) on delete cascade,
  ok boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  primary key (asker, friend), check (asker <> friend)
);
create unique index if not exists friends_pair on public.friends (least(asker, friend), greatest(asker, friend));
create index if not exists friends_friend on public.friends (friend);
alter table public.people enable row level security;
alter table public.friends enable row level security;
revoke all on public.people, public.friends from anon, authenticated;

-- Whether I may see someone's profile: we share a group, or we are friends and both agreed.
create or replace function public.can_see(who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    exists (select 1 from public.group_members a join public.group_members b on b.group_id = a.group_id where a.user_id = auth.uid() and b.user_id = who)
    or exists (select 1 from public.friends f where f.ok and ((f.asker = auth.uid() and f.friend = who) or (f.asker = who and f.friend = auth.uid()))));
$$;

-- What a profile holds. Only other functions here can call it, after checking who is asking.
create or replace function public.profile_card(who uuid, this_week date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', w.id,
    'points', case when s.week >= this_week then s.points else 0 end,
    'level', coalesce(s.level, 1), 'streak', case when s.week >= this_week - 7 then s.streak else 0 end, 'verses', coalesce(s.verses, 0),
    'total', s.total, 'best', s.best, 'days', s.days, 'badges', s.badges, 'verse', left(p.data->>'verse', 40),
    'photo', case when p.data->>'photo' like 'data:image/jpeg;base64,%' then p.rev end, 'history', coalesce(p.data->>'share' = 'true', false),
    'joined', (select date_trunc('hour', u.created_at) from auth.users u where u.id = w.id))
  from (select who as id) w left join public.scores s on s.user_id = w.id
    left join public.items p on p.user_id = w.id and p.key = 'settings/profile' and not p.deleted;
$$;

-- Totals are kept only for people in a group or with a friend code.
create or replace function public.tidy_score(who uuid)
returns void language sql volatile security definer set search_path = '' as $$
  delete from public.scores where user_id = who and not exists (select 1 from public.group_members where user_id = who) and not exists (select 1 from public.people where user_id = who);
$$;

-- My name for friends, and my code. Making one is what turns friends on for me.
create or replace function public.set_person(my_name text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  insert into public.people (user_id, name) values (auth.uid(), trim(my_name)) on conflict (user_id) do update set name = excluded.name;
end $$;

create or replace function public.new_friend_code()
returns void language sql volatile security definer set search_path = '' as $$
  update public.people set code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)) where user_id = auth.uid();
$$;

-- Ask someone to be friends. Nothing is shared either way until they say yes. If they already asked me, that settles it.
create or replace function public.add_friend(their_code text, my_name text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); who uuid;
begin
  if me is null then raise exception 'sign in first'; end if;
  select user_id into who from public.people where code = upper(trim(their_code));
  if who is null then raise exception 'no such code'; end if;
  if who = me then raise exception 'that is you'; end if;
  perform public.set_person(my_name);
  update public.friends set ok = true where asker = who and friend = me;
  if found then return; end if;
  if (select count(*) from public.friends where asker = me or friend = me) >= 200 then raise exception 'too many friends'; end if;
  if (select count(*) from public.friends where friend = who and not ok) >= 100 then raise exception 'too many friends'; end if;
  insert into public.friends (asker, friend) values (me, who) on conflict do nothing;
end $$;

-- Say yes to someone who asked me.
create or replace function public.accept_friend(who uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update public.friends set ok = true where asker = who and friend = auth.uid();
$$;

-- Turn down a request, cancel mine, or stop being friends. It ends for both people.
create or replace function public.remove_friend(who uuid)
returns void language sql volatile security definer set search_path = '' as $$
  delete from public.friends where (asker = who and friend = auth.uid()) or (asker = auth.uid() and friend = who);
$$;

-- Everything the friends section shows. Until both have agreed, the other person is only a name.
create or replace function public.my_friends(this_week date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'name', (select name from public.people where user_id = auth.uid()), 'code', (select code from public.people where user_id = auth.uid()),
    'friends', coalesce(jsonb_agg(public.profile_card(p.user_id, this_week) || jsonb_build_object('name', p.name) order by lower(p.name)) filter (where f.ok), '[]'::jsonb),
    'asks', coalesce(jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.name) order by f.created_at) filter (where not f.ok and f.friend = auth.uid()), '[]'::jsonb),
    'sent', coalesce(jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.name) order by f.created_at) filter (where not f.ok and f.asker = auth.uid()), '[]'::jsonb)) end
  from public.friends f join public.people p on p.user_id = case when f.asker = auth.uid() then f.friend else f.asker end
  where auth.uid() in (f.asker, f.friend);
$$;

-- A first version of this, written the same day and never used by the live site, was one-way. Clear it if it was run.
drop function if exists public.my_follows(date);
drop function if exists public.follow(text, text);
drop function if exists public.answer_follow(uuid, boolean);
drop function if exists public.unfollow(uuid);
drop function if exists public.new_follow_code();
drop table if exists public.follows;

create or replace function public.create_group(group_name text, my_name text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); g uuid;
begin
  if me is null then raise exception 'sign in first'; end if;
  if (select count(*) from public.group_members where user_id = me) >= 10 then raise exception 'too many groups'; end if;
  insert into public.groups (name, owner) values (trim(group_name), me) returning id into g;
  insert into public.group_members (group_id, user_id, name) values (g, me, trim(my_name));
end $$;

create or replace function public.join_group(invite text, my_name text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); g uuid;
begin
  if me is null then raise exception 'sign in first'; end if;
  select id into g from public.groups where code = upper(trim(invite)) for update;
  if g is null then raise exception 'no such code'; end if;
  if not exists (select 1 from public.group_members where group_id = g and user_id = me) then
    if (select count(*) from public.group_members where user_id = me) >= 10 then raise exception 'too many groups'; end if;
    if (select count(*) from public.group_members where group_id = g) >= 50 then raise exception 'group is full'; end if;
  end if;
  insert into public.group_members (group_id, user_id, name) values (g, me, trim(my_name))
    on conflict (group_id, user_id) do update set name = excluded.name;
end $$;

create or replace function public.leave_group(gid uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  delete from public.group_members where group_id = gid and user_id = me;
  if not found then return; end if;
  update public.groups set owner = (select user_id from public.group_members where group_id = gid order by joined_at limit 1)
    where id = gid and (owner = me or owner is null);
  delete from public.groups where id = gid and not exists (select 1 from public.group_members where group_id = gid);
  perform public.tidy_score(me);
end $$;

-- Removing someone also changes the invite code, so the old link stops working.
create or replace function public.remove_member(gid uuid, who uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.groups where id = gid and owner = auth.uid()) or who = auth.uid() then raise exception 'not allowed'; end if;
  delete from public.group_members where group_id = gid and user_id = who;
  update public.groups set code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)) where id = gid;
  perform public.tidy_score(who);
end $$;

-- Only the person who runs the group can rename it.
create or replace function public.rename_group(gid uuid, new_name text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.groups set name = trim(new_name) where id = gid and owner = auth.uid();
  if not found then raise exception 'not allowed'; end if;
end $$;

create or replace function public.set_score(score jsonb)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  if not exists (select 1 from public.group_members where user_id = me) and not exists (select 1 from public.people where user_id = me) then return; end if;
  insert into public.scores (user_id, week, points, level, streak, verses, total, best, days, badges)
  values (me, (score->>'week')::date, least(greatest((score->>'points')::int, 0), 1000000), least(greatest((score->>'level')::int, 1), 1000),
    least(greatest((score->>'streak')::int, 0), 20000), least(greatest((score->>'verses')::int, 0), 40000),
    case when score ? 'total' then least(greatest((score->>'total')::int, 0), 100000000) end, case when score ? 'best' then least(greatest((score->>'best')::int, 0), 20000) end,
    case when score ? 'days' then least(greatest((score->>'days')::int, 0), 20000) end, case when score ? 'badges' then (score->>'badges')::int & 4095 end)
  on conflict (user_id) do update set week = excluded.week, points = excluded.points, level = excluded.level, streak = excluded.streak, verses = excluded.verses,
    total = coalesce(excluded.total, scores.total), best = coalesce(excluded.best, scores.best), days = coalesce(excluded.days, scores.days), badges = coalesce(excluded.badges, scores.badges);
end $$;

-- The groups I'm in, and how everyone in them is doing this week.
create or replace function public.my_groups(this_week date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'code', g.code, 'owner', coalesce(g.owner = auth.uid(), false), 'members',
    (select jsonb_agg(public.profile_card(m.user_id, this_week) || jsonb_build_object('name', m.name, 'me', m.user_id = auth.uid())) from public.group_members m where m.group_id = g.id)
  ) order by mine.joined_at), '[]'::jsonb)
  from public.group_members mine join public.groups g on g.id = mine.group_id
  where mine.user_id = auth.uid();
$$;

-- Profile photos, only for people whose profile I may see. The app asks once per new photo.
create or replace function public.group_photos(who uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(p.user_id, p.data->>'photo'), '{}'::jsonb) from public.items p
  where p.key = 'settings/profile' and not p.deleted and p.user_id = any (who[1:50])
    and length(p.data->>'photo') < 60000 and p.data->>'photo' ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'
    and public.can_see(p.user_id);
$$;

-- When someone practiced which verses, for the past year. Only if they chose to share it, and only
-- with people who may see their profile. References and dates: never the words, slips or grades.
create or replace function public.group_history(who uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('book', left(i.data->>'book', 30), 'ch', i.data->'ch', 'from', i.data->'from', 'to', i.data->'to',
    'days', (select jsonb_agg(jsonb_build_object('d', x->>'d', 'v', coalesce(x->'ok', '[]'::jsonb) || coalesce(x->'no', '[]'::jsonb)))
      from jsonb_array_elements(case when jsonb_typeof(i.data->'prac') = 'array' then i.data->'prac' else '[]'::jsonb end) x where x->>'d' >= to_char(now() - interval '1 year', 'YYYY-MM-DD')),
    'done', (select jsonb_agg(jsonb_build_object('d', x->>'d', 'by', x->>'by'))
      from jsonb_array_elements(case when jsonb_typeof(i.data->'hist') = 'array' then i.data->'hist' else '[]'::jsonb end) x where x->>'d' >= to_char(now() - interval '1 year', 'YYYY-MM-DD')))), '[]'::jsonb)
  from public.items i
  where i.user_id = who and not i.deleted and i.key ~ '^(chapters|verses)/'
    and exists (select 1 from public.items p where p.user_id = who and p.key = 'settings/profile' and not p.deleted and p.data->>'share' = 'true')
    and public.can_see(who);
$$;

-- Lets people delete their own account. Their rows go with it, and any group they ran passes on.
create or replace function public.delete_account()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  for g in select group_id from public.group_members where user_id = auth.uid() loop perform public.leave_group(g); end loop;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.pull_items(timestamptz), public.push_items(jsonb), public.delete_account(),
  public.create_group(text, text), public.join_group(text, text), public.leave_group(uuid), public.remove_member(uuid, uuid), public.rename_group(uuid, text), public.set_score(jsonb), public.my_groups(date), public.group_photos(uuid[]), public.group_history(uuid),
  public.set_person(text), public.new_friend_code(), public.add_friend(text, text), public.accept_friend(uuid), public.remove_friend(uuid), public.my_friends(date) from public, anon;
grant  execute on function public.pull_items(timestamptz), public.push_items(jsonb), public.delete_account(),
  public.create_group(text, text), public.join_group(text, text), public.leave_group(uuid), public.remove_member(uuid, uuid), public.rename_group(uuid, text), public.set_score(jsonb), public.my_groups(date), public.group_photos(uuid[]), public.group_history(uuid),
  public.set_person(text), public.new_friend_code(), public.add_friend(text, text), public.accept_friend(uuid), public.remove_friend(uuid), public.my_friends(date) to authenticated;

-- These are only for the functions above.
revoke execute on function public.can_see(uuid), public.profile_card(uuid, date), public.tidy_score(uuid) from public, anon, authenticated;
