-- Scripture memory: accounts and syncing.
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

-- Lets people delete their own account. Their rows go with it.
create or replace function public.delete_account()
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.pull_items(timestamptz), public.push_items(jsonb), public.delete_account() from public, anon;
grant  execute on function public.pull_items(timestamptz), public.push_items(jsonb), public.delete_account() to authenticated;
