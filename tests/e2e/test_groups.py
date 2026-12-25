"""Friend groups and the weekly board, with three people. Run the same way as test_sync.py."""
import json,os,subprocess,sys,urllib.request
from playwright.sync_api import sync_playwright
here=os.path.dirname(os.path.abspath(__file__));U='http://localhost:8131/'
srv=subprocess.Popen(['node',here+'/server.mjs'],stdout=subprocess.PIPE,text=True,env={**os.environ,'PORT':'8131'})
assert 'ready' in srv.stdout.readline()
line="Oh what a day! Who has seen it? It was before noon that the parade came along and all of them were glad to watch it pass."
bad=[]
def ok(name,cond,info=''):
    print('ok  ' if cond else 'FAIL',name,'' if cond else info)
    if not cond: bad.append(name)
def sql(role,uid,q):
    return json.loads(urllib.request.urlopen(urllib.request.Request(U+'test/sql',json.dumps(dict(role=role,uid=uid,sql=q)).encode())).read())
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox']);errs=[]
    def person(w,mail,n,hash=''):
        x=b.new_context(viewport={'width':w,'height':760});g=x.new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.goto(U+hash);g.wait_for_timeout(300)
        if hash: ok('an invite link explains itself before sign-in','invited' in g.inner_text('#frs'),g.inner_text('#frs'))
        else: ok('new people land on the library with a welcome','Welcome' in g.inner_text('#library') and not g.is_visible('nav a[href="#today"]'))
        g.evaluate('location.hash="account"');g.click('[data-ac=swap]');g.fill('#acem',mail);g.fill('#acpw','longpassword');g.click('#acgo');g.wait_for_timeout(500)
        if n:
            g.evaluate('location.hash="add"');g.fill('#paste','Jude\n'+' '.join(f'{i+1} {line}' for i in range(n)));g.select_option('#st','review');g.click('#save');g.wait_for_timeout(150)
            g.click('[data-a=rec]:visible')
            g.fill('#rt',' '.join([line]*n));g.click('#rchk');g.click('#tres [data-g]');g.wait_for_timeout(1700)
        return g
    fr=lambda g:(g.evaluate('location.hash="library"'),g.wait_for_timeout(50),g.evaluate('location.hash="friends"'),g.wait_for_timeout(500),g.inner_text('#frs'))[4]
    A=person(1280,'a@example.com',25);fr(A);A.click('[data-fr=new]');A.fill('#frgroup','Tuesday <b>group</b>');A.fill('#frname','Ann');A.click('#frf button');A.wait_for_timeout(600)
    t=A.inner_text('#frs');ok('starting a group shows it with my points','Tuesday <b>group</b>' in t and '113' in t,t);code=A.inner_text('.code')
    B=person(390,'b@example.com',0,'#join-'+code.lower());fr(B);ok('the code is filled in',B.input_value('#frcode')==code)
    B.fill('#frname','Ben');B.click('#frf button');B.wait_for_timeout(600);t=B.inner_text('#frs');ok('joining shows both people','Ann' in t and 'Ben (you)' in t and 'None yet' in t,t)
    ok("no email or id text is shown",'@' not in t)
    C=person(390,'c@example.com',10);fr(C);C.fill('#frcode','NOPE123');C.fill('#frname','Cy');C.click('#frf button');C.wait_for_timeout(400);ok('a wrong code is explained','No group has that code' in C.inner_text('#frs'),C.inner_text('#frs'))
    C.fill('#frcode',code);C.click('#frf button');C.wait_for_timeout(600);t=fr(A);ok('the board is in points order',t.index('Ann')<t.index('Cy')<t.index('Ben') and '158 points together' in t,t)
    # profiles
    pf=lambda g,w:(g.evaluate('w=>location.hash="u-"+w',w),g.wait_for_timeout(350),g.inner_text('#frs'))[2]
    fr(C);ida,idb=(A.evaluate('Account.user.id'),B.evaluate('Account.user.id'));C.click('.board a:has-text("Ann")');C.wait_for_timeout(300);t=C.inner_text('#frs')
    ok('tapping a friend opens her profile','Ann' in t and 'Joined ' in t and '113\npoints in all' in t and '25\nverses known' in t and '1\nbest streak' in t and '1\nday practiced' in t and 'Belt of truth' in t and 'Not a word fell' in t and 'Manna' not in t and C.is_hidden('#frh'),t)
    ok('no email or passage on it','@' not in t and 'Jude' not in t and 'Change your display name' not in t,t);C.screenshot(path='/tmp/pf-friend.png')
    fr(A);A.click('.board a:has-text("Ann")');A.wait_for_timeout(300);m=A.inner_text('#frs')
    ok('mine is the same page',m.split('Change your')[0].replace('You · ','').strip()==t.strip(),(m,t));A.screenshot(path='/tmp/pf-mine.png')
    A.click('[data-fr=myname]');A.fill('#frmyn','Annie <i>');A.click('#frme button');A.wait_for_timeout(500);ok('I can change my display name','Annie <i>' in A.inner_text('#frs h1') and A.query_selector('#frmyn') is None and 'Annie <i>' in fr(C),A.inner_text('#frs'))
    A.click('[data-fr=back]');A.wait_for_timeout(300);ok('back goes to the groups','Copy invite link' in A.inner_text('#frs') and A.is_visible('#frh'))
    A.evaluate('Friends.rename("Ann")');A.wait_for_timeout(400);A.evaluate('location.hash="account"');A.click('text=My profile');A.wait_for_timeout(200);ok('my profile opens from Account too','← Account' in A.inner_text('#frs'))
    ok('an unknown person is explained',"isn't in any of your groups" in pf(A,'00000000-0000-0000-0000-000000000000'))
    # someone still on the older app, then an older database
    q=lambda uid,s:json.loads(urllib.request.urlopen(urllib.request.Request(U+'test/sql',json.dumps(dict(role='postgres',uid='',sql=s)).encode())).read())
    q('',f"update public.scores set total=null,best=null,days=null,badges=null where user_id='{ida}'");t=pf(C,ida);ok('a friend on the older app shows the basics','113\npoints this week' in t and 'points in all' not in t and 'Badges' not in t and 'next time Ann opens' in t,t)
    def old(r):
        x=r.fetch();d=x.json()
        for grp in d:
            for mm in grp['members']:
                for k in('total','best','days','badges','joined'):mm.pop(k,None)
        r.fulfill(response=x,json=d)
    C.route('**/rpc/my_groups',old);fr(C);t=pf(C,ida);ok('profiles work before the database is updated','113\npoints this week' in t and 'Joined' not in t and 'undefined' not in t and 'null' not in t and 'next time' not in t,t);C.unroute('**/rpc/my_groups')
    sql('authenticated',ida,"select public.set_score('{\"week\":\"2026-12-21\",\"points\":113,\"level\":2,\"streak\":1,\"verses\":25,\"total\":113,\"best\":1,\"days\":1,\"badges\":999999}')");ok('database: badges stay in range',q('',f"select badges b from public.scores where user_id='{ida}'")[0]['b']<4096)
    fr(A);fr(C)
    A.screenshot(path='/tmp/fr-desk.png');fr(C);C.screenshot(path='/tmp/fr-phone.png');C.evaluate('location.hash="library"');C.wait_for_timeout(100);C.screenshot(path='/tmp/lib-phone.png')
    C.select_option('#sort','due');C.wait_for_timeout(50);ok('due first sorting','Coming up' in C.inner_text('#books'),C.inner_text('#books'))
    uid=lambda g:g.evaluate('Account.user.id');a,bb,c=uid(A),uid(B),uid(C);gid=A.evaluate('Friends.groups[0].id')
    X=person(390,'x@example.com',0);x=uid(X)
    for tb in('groups','group_members','scores'): ok(f'database: {tb} can\'t be read directly','permission denied' in str(sql('authenticated',a,f'select * from public.{tb}')))
    ok('database: outsiders see no groups',sql('authenticated',x,"select public.my_groups('2026-01-01') g")==[{'g':[]}])
    ok("database: outsiders can't add themselves",'permission denied' in str(sql('authenticated',x,f"insert into public.group_members values('{gid}','{x}','X')")))
    ok("database: only the owner can remove people",'not allowed' in str(sql('authenticated',c,f"select public.remove_member('{gid}','{bb}')")))
    ok('database: signed-out visitors are refused',all('permission denied' in str(sql('anon','',q)) for q in("select public.my_groups('2026-01-01')","select public.join_group('x','y')","select public.set_score('{}')")))
    ok('last week\'s points don\'t carry over',all(m['points']==0 for m in sql('authenticated',a,"select public.my_groups('2099-01-01') g")[0]['g'][0]['members']))
    ren=lambda who,to:str(sql('authenticated',who,f"select public.rename_group('{gid}','{to}')"))
    ok('database: only the owner can rename the group',all('not allowed' in ren(w,'Mine now') for w in(bb,x)) and 'permission denied' in str(sql('anon','',f"select public.rename_group('{gid}','x')")))
    ok('database: a blank or very long name is refused',all('check constraint' in ren(a,n) for n in('   ','n'*41)))
    fr(B);B.click('[data-fr=manage]');ok("members don't see the rename box",B.query_selector('#frnew') is None);B.click('[data-fr=done]')
    fr(A);A.click('[data-fr=manage]');ok('the rename box starts with the current name',A.input_value('#frnew')=='Tuesday <b>group</b>')
    A.route('**/rpc/rename_group',lambda r:r.fulfill(status=404,content_type='application/json',body='{"code":"PGRST202","message":"not found"}'))
    A.fill('#frnew','Dawn <i>patrol</i>');A.click('#frn button');A.wait_for_timeout(500);ok('an older database explains renaming and keeps what was typed',"Renaming isn't switched on" in A.inner_text('#toast') and A.input_value('#frnew')=='Dawn <i>patrol</i>',A.inner_text('#toast'))
    A.unroute('**/rpc/rename_group');A.click('#frn button');A.wait_for_timeout(600);t=A.inner_text('#frs')
    ok('the owner can rename the group','Dawn <i>patrol</i>' in t and A.query_selector('#frnew') is None and A.inner_text('.code')==code and "isn't switched on" not in t,t)
    ok('everyone sees the new name',all('Dawn <i>patrol</i>' in fr(g) for g in(B,C)))
    fr(A);A.click('[data-fr=manage]');A.click(f'[data-who="{bb}"]');A.wait_for_timeout(500);ok('the owner can remove someone','Ben' not in A.inner_text('#frs') and 'Join a group' in fr(B));ok('and the invite code changes',A.inner_text('.code')!=code)
    fr(A);A.click('[data-fr=manage]');A.click('[data-fr=leave]');A.wait_for_timeout(500);fr(C);ok('the group passes on when its owner leaves',C.evaluate('Friends.groups[0].owner')==True)
    C.evaluate('location.hash="account"');C.click('[data-ac=del]');C.click('[data-ac="del!"]');C.wait_for_timeout(500);ok('deleting the last account tidies everything up',sql('postgres','','select (select count(*) from public.groups)::int+(select count(*) from public.group_members)::int+(select count(*) from public.scores)::int n')==[{'n':0}])
    # before schema.sql is rerun, the functions don't exist
    X.route('**/rpc/my_groups',lambda r:r.fulfill(status=404,content_type='application/json',body='{"code":"PGRST202","message":"not found"}'));t=fr(X);ok('an older database is handled',"aren't switched on" in t,t)
    ok('fits on a phone',X.evaluate('document.documentElement.scrollWidth<=innerWidth') and B.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    ok('no page errors',not errs,errs);b.close()
finally: srv.kill()
sys.exit(1 if bad else 0)
