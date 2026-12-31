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
    C=person(390,'c@example.com',10);fr(C);C.click('[data-fr=join]');C.fill('#frcode','NOPE123');C.fill('#frname','Cy');C.click('#frf button');C.wait_for_timeout(400);ok('a wrong code is explained','No group has that code' in C.inner_text('#frs'),C.inner_text('#frs'))
    C.fill('#frcode',code);C.click('#frf button');C.wait_for_timeout(600);t=fr(A);ok('the board is in points order',t.index('Ann')<t.index('Cy')<t.index('Ben') and '158 points together' in t,t)
    # profiles
    pf=lambda g,w:(g.evaluate('w=>location.hash="u-"+w',w),g.wait_for_timeout(350),g.inner_text('#frs'))[2]
    fr(C);ida,idb=(A.evaluate('Account.user.id'),B.evaluate('Account.user.id'));C.click('.board a:has-text("Ann")');C.wait_for_timeout(300);t=C.inner_text('#frs')
    ok('tapping a friend opens her profile','Ann' in t and 'Joined ' in t and '113\npoints in all' in t and '25\nverses known' in t and '1\nbest streak' in t and '1\nday practiced' in t and [x.get_attribute('aria-label') for x in C.query_selector_all('#frs .md')]==['Belt of truth, earned','Sword of the Spirit, earned','Not a word fell, earned'] and C.is_hidden('#frh'),t)
    ok('no email or passage on it','@' not in t and 'Jude' not in t and 'Edit profile' not in t,t);C.screenshot(path='/tmp/pf-friend.png')
    fr(A);A.click('.board a:has-text("Ann")');A.wait_for_timeout(300);m=A.inner_text('#frs')
    ok('mine is the same page',m.split('History')[0].replace('You · ','').replace('Edit profile','').split()==t.split('History')[0].split(),(m,t));A.screenshot(path='/tmp/pf-mine.png')
    A.click('[data-fr=edit]');A.fill('#frmyn','Annie <i>');A.click('#frme .pri');A.wait_for_timeout(500);ok('I can change my display name','Annie <i>' in A.inner_text('#frs h1') and A.query_selector('#frmyn') is None and 'Annie <i>' in fr(C),A.inner_text('#frs'))
    A.click('[data-fr=back]');A.wait_for_timeout(300);ok('back goes to the groups','Copy invite link' in A.inner_text('#frs') and A.is_visible('#frh'))
    A.evaluate('Friends.rename("Ann")');A.wait_for_timeout(400);A.evaluate('location.hash="account"');A.click('text=My profile');A.wait_for_timeout(200);ok('my profile opens from Account too','← Account' in A.inner_text('#frs'))
    # photo, life verse, badges, invites
    from PIL import Image
    im=Image.new('RGB',(900,600),(200,30,30));im.paste((30,30,200),(450,0,900,600));ex=im.getexif();ex[0x010e]='SECRETPLACE';im.save('/tmp/face.jpg',exif=ex)
    A.click('[data-fr=edit]');A.set_input_files('#frpic','/tmp/face.jpg');A.wait_for_selector('#pho[open]');A.wait_for_timeout(100);A.screenshot(path='/tmp/crop.png')
    px=lambda g,sel:g.evaluate('''async s=>{const i=document.querySelector(s);await i.decode();const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const x=c.getContext('2d');x.drawImage(i,0,0);const p=(a,b)=>{const d=x.getImageData(a*c.width,b*c.height,1,1).data;return d[0]>d[2]?'r':'b'};return[c.width,c.height,p(.1,.5),p(.65,.5)]}''',sel)
    q0=A.locator('#phc').bounding_box();A.mouse.move(q0['x']+120,q0['y']+120);A.mouse.down();A.mouse.move(q0['x']+420,q0['y']+120);A.mouse.up();A.click('#phf .pri');A.wait_for_timeout(100)
    ok('a photo can be dragged into place and is made small',px(A,'#frav img')==[192,192,'r','r'],px(A,'#frav img'))
    A.evaluate('Account.sync.run()');A.wait_for_timeout(500);ok('syncing does not close the form',A.is_visible('#frme') and A.locator('#frav img').count()==1)
    A.fill('#frlv','God is love');A.click('#frme .pri');ok('a life verse has to be a reference',"doesn't look like" in A.inner_text('#frmsg') and A.is_visible('#frme'))
    A.fill('#frlv','acts 20:24');A.click('#frme .pri');A.wait_for_timeout(300);t=A.inner_text('#frs');ok('my profile shows the verse and photo','Life verse\nActs 20:24' in t and A.locator('.ph img').count()==1,t)
    A.wait_for_timeout(2200);fr(C);C.wait_for_timeout(500);ok('friends see the photo on the board',C.locator('.board .av img').count()==1);t=pf(C,ida);ok('and the photo and verse on the profile','Life verse\nActs 20:24' in t and px(C,'.ph img')[2:]==['r','r'],t);C.screenshot(path='/tmp/pf-photo.png')
    raw=C.evaluate('atob(document.querySelector(".ph img").src.split(",")[1])');ok('hidden details are gone','SECRETPLACE' not in raw and 'Exif' not in raw and len(raw)<30000,len(raw))
    C.click('#frs .md >> nth=0');ok('tapping a badge says what it is','Belt of truth' in C.inner_text('#frs .mds p') and 'Easy grade' in C.inner_text('#frs .mds p'),C.inner_text('#frs .mds p'))
    n=[];C.on('request',lambda q_:n.append(q_.url) if 'group_photos' in q_.url else None);fr(C);C.wait_for_timeout(300);ok('an unchanged photo is not fetched again',n==[],n)
    st='00000000-0000-0000-0000-0000000000aa';ph=lambda role,uid:str(sql(role,uid,f"select public.group_photos(array['{ida}']::uuid[]) p"));ok('database: only people in my groups can get my photo','base64' in ph('authenticated',C.evaluate('Account.user.id')) and 'base64' not in ph('authenticated',st) and 'permission denied' in ph('anon',''),ph('authenticated',st)[:200])
    ok('database: nobody can read my settings directly',sql('authenticated',C.evaluate('Account.user.id'),f"select * from public.items where user_id='{ida}'")==[])
    json.loads(urllib.request.urlopen(urllib.request.Request(U+'test/sql',json.dumps(dict(role='postgres',uid='',sql=f"update public.items set data='{{\"photo\":\"data:image/jpeg;base64,x\\\" onerror=alert(1)\",\"verse\":\"<b>buy this</b>\"}}',rev=rev+1 where user_id='{ida}' and key='settings/profile'")).encode())).read())
    fr(C);C.wait_for_timeout(300);t=pf(C,ida);ok('a tampered photo or verse is not shown',C.locator('.ph img').count()==0 and 'buy this' not in t and 'A' in C.inner_text('.ph .av'),t)
    # history: mine always, a friend's only when they share it
    t=pf(C,ida);ok("a friend's history is private at first","Ann hasn't shared this." in t and 'Jude' not in t,t)
    cid=C.evaluate('Account.user.id');gh=lambda role,uid:str(sql(role,uid,f"select public.group_history('{ida}') h"));ok('database: not returned until shared','Jude' not in gh('authenticated',cid))
    A.evaluate('''(async()=>{const c=window.jude0=Store.get("chapters/jude-1"),d=n=>addD(now(),-n);await db.doc("chapters/jude-1").set({...c,prac:[...Array.from({length:9},(_,i)=>({d:d(20-i),ok:[1,2,3,7],no:[5]})),{d:d(400),ok:[9],no:[]},{d:d(1),ok:[4],no:[]},...c.prac]})})()''');A.wait_for_timeout(200);t=pf(A,'me');h=t.split('History')[1]
    ok('my history shows days and verses',h.strip().startswith('Today') and 'Jude 1\n25 verses · recited aloud' in h and 'Yesterday' in h and 'verse 4 · practiced' in h and 'verses 1–3, 5, 7 · practiced' in h and '4 earlier days' in h,h);A.screenshot(path='/tmp/hist.png',full_page=True)
    A.click('#hmore summary');A.evaluate('rFriends()');ok('opened days stay open',A.evaluate('$("hmore").open'))
    A.check('#hshare');A.wait_for_timeout(2500);fr(C);t=pf(C,ida);C.wait_for_timeout(400);t=C.inner_text('#frs');ok('once shared, friends see the same history',t.split('History')[1].split('4 earlier days')[0].strip()==h.split('4 earlier days')[0].strip(),t)
    raw=gh('authenticated',cid);ok('database: references and dates only','Jude' in raw and 'parade' not in raw and "'no'" not in raw and "'g'" not in raw and '[9]' not in raw,raw[:400]);ok('database: strangers never get it','Jude' not in gh('authenticated',st) and 'permission denied' in gh('anon',''))
    A.click('[data-fr=edit]');A.fill('#frlv','John 3:16');A.click('#frme .pri');A.wait_for_timeout(200);ok('editing the profile keeps the choice',A.is_checked('#hshare'))
    A.uncheck('#hshare');A.wait_for_timeout(2500);ok('turning it off hides it right away','Jude' not in gh('authenticated',cid));fr(C);ok('and on the page',"hasn't shared this" in pf(C,ida))
    A.evaluate('db.doc("chapters/jude-1").set(jude0)');A.wait_for_timeout(2500)
    pf(A,'me');A.click('[data-fr=edit]');A.click('[data-fr=nopic]');A.fill('#frlv','');A.click('#frme .pri');A.wait_for_timeout(200);ok('photo and verse can be removed',A.locator('.ph img').count()==0 and 'Life verse' not in A.inner_text('#frs'))
    A.wait_for_timeout(2000);fr(A);A.click('#inv summary');v=A.input_value('#invt');ok('the invite has the link, setup steps and my group code',U in v and 'Add to Home Screen' in v and 'Create a new account' in v and code in v,v)
    A.fill('#inve','friend@example.com');h=A.evaluate('inviteMail()');ok('email opens with everything filled in',h.startswith('mailto:friend@example.com?subject=Memorize') and '%0D%0A' in h and code in h and len(h)<2000+400,(len(h),h[:120]))
    A.select_option('#invg','');ok('the group part can be left out',code not in A.input_value('#invt'));A.fill('#invt','My own words');A.evaluate('rFriends()');ok('my edits to the message stay',A.input_value('#invt')=='My own words');A.screenshot(path='/tmp/inv.png')
    A.evaluate('location.hash="u-me"');A.wait_for_timeout(150);ok('the invite is not on profiles',not A.is_visible('#inv'))
    ok('an unknown person is explained',"aren't friends or in a group" in pf(A,'00000000-0000-0000-0000-000000000000'))
    # someone still on the older app, then an older database
    q=lambda uid,s:json.loads(urllib.request.urlopen(urllib.request.Request(U+'test/sql',json.dumps(dict(role='postgres',uid='',sql=s)).encode())).read())
    fr(C);q('',f"update public.scores set total=null,best=null,days=null,badges=null where user_id='{ida}'");t=pf(C,ida);ok('a friend on the older app shows the basics','113\npoints this week' in t and 'points in all' not in t and 'Badges' not in t and 'next time Ann opens' in t,t)
    def old(r):
        x=r.fetch();d=x.json()
        for grp in d:
            for mm in grp['members']:
                for k in('total','best','days','badges','joined','history','verse','photo'):mm.pop(k,None)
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
