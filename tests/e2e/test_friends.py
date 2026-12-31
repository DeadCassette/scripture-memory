"""Friends: asking, saying yes or no, what each side sees, and what the database refuses. Run the same way as test_sync.py."""
import json,os,subprocess,sys,urllib.request
from playwright.sync_api import sync_playwright
here=os.path.dirname(os.path.abspath(__file__));U='http://localhost:8136/'
srv=subprocess.Popen(['node',here+'/server.mjs'],stdout=subprocess.PIPE,text=True,env={**os.environ,'PORT':'8136'});assert 'ready' in srv.stdout.readline()
line="Oh what a day! Who has seen it? It was before noon that the parade came along and all of them were glad to watch it pass."
bad=[]
def ok(name,cond,info=''):
    print('ok  ' if cond else 'FAIL',name,'' if cond else info)
    if not cond: bad.append(name)
def sql(role,uid,q): return json.loads(urllib.request.urlopen(urllib.request.Request(U+'test/sql',json.dumps(dict(role=role,uid=uid,sql=q)).encode())).read())
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox']);errs=[]
    def person(mail,n,hash='',w=390):
        x=b.new_context(viewport={'width':w,'height':800},permissions=['clipboard-read','clipboard-write']);g=x.new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.goto(U+hash);g.wait_for_timeout(300)
        if hash:ok('a friend link explains itself before sign-in','wants to be friends' in g.inner_text('#frs'),g.inner_text('#frs'))
        g.evaluate('location.hash="account"');g.click('[data-ac=swap]');g.fill('#acem',mail);g.fill('#acpw','longpassword');g.click('#acgo');g.wait_for_timeout(500)
        if n:
            g.evaluate('location.hash="add"');g.fill('#paste','Jude\n'+' '.join(f'{i+1} {line}' for i in range(n)));g.select_option('#st','review');g.click('#save');g.wait_for_timeout(150)
            g.click('[data-a=rec]:visible');g.fill('#rt',' '.join([line]*n));g.click('#rchk');g.click('#tres [data-g]');g.wait_for_timeout(1700)
        return g
    fr=lambda g:(g.evaluate('location.hash="library"'),g.wait_for_timeout(60),g.evaluate('location.hash="friends"'),g.wait_for_timeout(600),g.inner_text('#frs'))[4]
    pf=lambda g,w:(g.evaluate('w=>location.hash="u-"+w',w),g.wait_for_timeout(450),g.inner_text('#frs'))[2]
    uid=lambda g:g.evaluate('Account.user.id')
    A=person('a@example.com',25,w=1280);t=fr(A);ok('a new person sees both ways to connect','Start a group' in t and 'Join a group' in t and 'Your friends' in t and 'Get my friend link' in t,t)
    a=uid(A);ok('nothing is shared before turning it on',sql('postgres','',f"select * from public.scores where user_id='{a}'")==[])
    A.click('[data-fr=link]');A.fill('#frname','Ann');A.click('#frf .pri');A.wait_for_timeout(700);t=A.inner_text('#frs');code=A.inner_text('.code');ok('turning it on gives a link and a code',len(code)==10 and 'Copy my friend link' in t,t)
    A.click('[data-fr=flcopy]');A.wait_for_timeout(100);c=A.evaluate('navigator.clipboard.readText()');ok('the link can be copied',f'#friend-{code}' in c,c);A.wait_for_timeout(1500)
    B=person('b@example.com',10,'#friend-'+code.lower());b_=uid(B);fr(B);ok('the code from the link is filled in',B.input_value('#frcode')==code and 'Add a friend' in B.inner_text('#frf'),B.inner_text('#frs'))
    B.fill('#frname','Ben <b>x</b>');B.click('#frf .pri');B.wait_for_timeout(700);t=B.inner_text('#frs');ok('asking shows as waiting','Ann' in t and 'Waiting for them to say yes' in t and 'verses known' not in t,t);B.wait_for_timeout(1800)
    raw=lambda who:json.dumps(sql('authenticated',who,"select public.my_friends('2026-12-28') f"))
    ok('waiting shares only names, both ways',all(k not in raw(w) for w in(a,b_) for k in('"points"','"verses"','"photo"','"joined"')) and 'Ann' in raw(b_) and 'Ben' in raw(a),(raw(a),raw(b_)))
    gh=lambda who,of=a:str(sql('authenticated',who,f"select public.group_history('{of}') h"));ph=lambda who:str(sql('authenticated',who,f"select public.group_photos(array['{a}']::uuid[]) p"))
    sql('authenticated',b_,f"select public.accept_friend('{a}')");sql('authenticated',b_,f"select public.accept_friend('{b_}')");ok('database: nobody can approve their own request',sql('postgres','','select ok from public.friends')==[{'ok':False}])
    t=fr(A);ok('she sees the request',"1 friend request" in t and 'Ben <b>x</b>' in t and 'dot' in A.get_attribute('#navfr','class'),t);A.screenshot(path='/tmp/fl1.png')
    A.click('[data-fr=yes]');A.wait_for_timeout(600);t=A.inner_text('#frs');ok('saying yes makes them friends at once','request' not in t and 'Ben <b>x</b>' in t and '10 verses known' in t and 'dot' not in (A.get_attribute('#navfr','class') or ''),t);A.screenshot(path='/tmp/fl4.png')
    t=fr(B);ok('and he sees her too','25 verses known' in t and 'Waiting' not in t,t);B.screenshot(path='/tmp/fl2.png');B.click('.board a:has-text("Ann")');B.wait_for_timeout(300);t=B.inner_text('#frs');ok('he can open her profile','25\nverses known' in t and 'Friends' in t and "hasn't shared this" in t and 'Remove friend' in t and '@' not in t and 'Jude' not in t,t);B.screenshot(path='/tmp/fl3.png')
    t=pf(A,b_);ok('and she can open his','10\nverses known' in t and 'Remove friend' in t,t)
    pf(A,'me');A.check('#hshare');A.wait_for_timeout(2500);ok('history: friends get it once shared','Jude' in gh(b_) and 'parade' not in gh(b_),gh(b_)[:300]);ok('sharing mine does not share theirs','Jude' not in gh(a,b_));t=(fr(B),pf(B,a))[1];ok('and see it on the page','Jude 1' in t.split('History')[1],t)
    # the database
    st='00000000-0000-0000-0000-0000000000aa'
    ok('database: strangers get nothing','Jude' not in gh(st) and 'base64' not in ph(st))
    for tb in('people','friends'):ok(f'database: {tb} cannot be read or changed directly',all('permission denied' in str(sql(r,b_,q)) for r in('anon','authenticated') for q in(f'select * from public.{tb}',f'delete from public.{tb}')))
    ok('database: helpers are private',all('permission denied' in str(sql('authenticated',b_,q)) for q in(f"select public.profile_card('{a}','2026-12-28')",f"select public.tidy_score('{a}')",f"select public.can_see('{a}')")))
    ok('database: signed-out people cannot ask','permission denied' in str(sql('anon','',f"select public.add_friend('{code}','x')")))
    sql('authenticated',st,f"select public.remove_friend('{a}')");ok('database: nobody else can end it',len(sql('postgres','','select 1 from public.friends'))==1)
    # wrong codes
    fr(B);B.click('[data-fr=add]');B.fill('#frcode','NOPE');B.click('#frf .pri');B.wait_for_timeout(400);t=B.inner_text('#frs');ok('a wrong code is explained','Nobody has that code' in t,t)
    mine=sql('postgres','',f"select code from public.people where user_id='{b_}'")[0]['code'];B.fill('#frcode',mine);B.click('#frf .pri');B.wait_for_timeout(400);ok('my own code is explained',"That's your own code" in B.inner_text('#frs'),B.inner_text('#frs'))
    B.fill('#frcode',code);B.click('#frf .pri');B.wait_for_timeout(500);ok('adding a friend again changes nothing',sql('postgres','','select ok from public.friends')==[{'ok':True}])
    # a request that is turned down, one that is canceled, and a new link
    C=person('c@example.com',0);c_=uid(C);ask=lambda k:(C.evaluate('c=>Friends.act("add_friend",{their_code:c,my_name:"Cy"},"x")',k),C.wait_for_timeout(500))
    fr(C);C.click('[data-fr=add]');C.fill('#frcode',code);C.fill('#frname','Cy');C.click('#frf .pri');C.wait_for_timeout(600);fr(A);A.click('.fl:has-text("Cy") [data-fr=no]');A.wait_for_timeout(500);t=fr(C);ok('a no removes the request','Ann' not in t,t)
    ask(code);fr(C);C.click('[data-fr=unfriend]');C.wait_for_timeout(500);ok('a request can be canceled','Cy' not in fr(A))
    A.click('#frfl summary');A.click('[data-fr=flnew]');A.wait_for_timeout(600);new=A.inner_text('.code');ok('a new link replaces the old',new!=code and 'no such code' in str(sql('authenticated',st,f"select public.add_friend('{code}','x')")),new);ok('friends stay after that','25 verses known' in fr(B))
    # both asking each other counts as a yes
    ask(new);cc=sql('postgres','',f"select code from public.people where user_id='{c_}'")[0]['code'];sql('authenticated',a,f"select public.add_friend('{cc}','Ann')");ok('asking each other makes you friends',[x['ok'] for x in sql('postgres','',f"select ok from public.friends where asker='{c_}' or friend='{c_}'")]==[True])
    # ending it, and groups at the same time
    pf(A,b_);A.click('[data-fr=unfriend]');A.wait_for_timeout(700);ok('removing goes back to Friends',A.evaluate('location.hash')=='#friends' and 'Ben' not in A.inner_text('#frs'),A.inner_text('#frs'));t=fr(B);ok('and ends it for both','Ann' not in t and 'Jude' not in gh(b_) and 'base64' not in ph(b_),t);ok('and her page closes for him',"aren't friends or in a group" in pf(B,a))
    fr(A);A.click('[data-fr=new]');A.fill('#frgroup','Group');A.click('#frf .pri');A.wait_for_timeout(600);gid=sql('postgres','','select id from public.groups')[0]['id'];sql('authenticated',a,f"select public.leave_group('{gid}')");ok('leaving a group keeps totals for friends',len(sql('postgres','',f"select * from public.scores where user_id='{a}'"))==1)
    # an older database has none of this
    B.route('**/rpc/my_friends',lambda r:r.fulfill(status=404,json={'code':'PGRST202','message':'Could not find the function'}));B.evaluate('Friends.reset()');t=fr(B);ok('without the new database code the section stays hidden','Your friends' not in t and 'Join a group' in t and "Couldn't" not in t,t)
    ok('fits on a phone',all((fr(g),g.evaluate('document.documentElement.scrollWidth<=innerWidth'))[1] for g in(B,C)));ok('no page errors',not errs,errs);b.close()
finally: srv.kill()
print(len(bad),'failed');sys.exit(1 if bad else 0)
