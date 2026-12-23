"""Two devices, one account, against the real SQL. Run: npm install, pip install playwright, python tests/e2e/test_sync.py"""
import json,os,subprocess,sys,urllib.request
from playwright.sync_api import sync_playwright
here=os.path.dirname(os.path.abspath(__file__));U='http://localhost:8130/'
srv=subprocess.Popen(['node',here+'/server.mjs'],stdout=subprocess.PIPE,text=True)
assert 'ready' in srv.stdout.readline()
line="Oh what a day! Who has seen it? It was before noon that the parade came along and all of them were glad to watch it pass."
def ok(name,cond,info=''):
    print('ok  ' if cond else 'FAIL',name,'' if cond else info)
    if not cond: ok.bad=True
ok.bad=False
def sql(role,uid,q):
    r=urllib.request.Request(U+'test/sql',json.dumps(dict(role=role,uid=uid,sql=q)).encode());return json.loads(urllib.request.urlopen(r).read())
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox']);errs=[]
    def device(w):
        x=b.new_context(viewport={'width':w,'height':760});g=x.new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.goto(U);g.wait_for_timeout(300);return x,g
    doc=lambda g,k:g.evaluate('k=>JSON.parse(localStorage["sm:"+k]||"null")',k)
    go=lambda g,h:(g.evaluate('h=>location.hash=h',h),g.wait_for_timeout(60))
    pend=lambda g:g.evaluate('Object.keys(Store.meta("dirty",{})).length')
    def sync(g): g.evaluate('Account.sync.run()');g.wait_for_timeout(350)
    def sign(g,mail,pw,new=False):
        go(g,'account')
        if new: g.click('[data-ac=swap]')
        g.fill('#acem',mail);g.fill('#acpw',pw);g.click('#acgo');g.wait_for_timeout(600)
    def add(g,ref,n):
        go(g,'add');g.fill('#paste',ref+'\n'+' '.join(f'{i+1} {line}' for i in range(n)));g.select_option('#st','review');g.click('#save');g.wait_for_timeout(120)
    def recite(g,pid,n,edit=lambda s:s):
        go(g,'p-'+pid);g.click('[data-a=rec]:visible');g.fill('#rt',edit(' '.join([line]*n)))
        if g.is_visible('#rmic') and not g.is_visible('#rchk'): g.click('#rmic');g.wait_for_timeout(50)
        g.click('#rchk');g.click('#tres [data-g]');g.wait_for_timeout(80)
    xa,A=device(390);xb,B=device(1280)
    add(A,'Jude',25);sign(A,'m@example.com','longpassword',True);A.screenshot(path='/tmp/acct-phone.png')
    ok('library made before signing up is uploaded',pend(A)==0 and 'Everything is saved' in A.inner_text('#acct'),A.inner_text('#acct'))
    sign(B,'m@example.com','wrongpassword');ok('wrong password is explained',"don't match" in B.inner_text('#acmsg'),B.inner_text('#acct'));B.screenshot(path='/tmp/acct-form.png')
    sign(B,'m@example.com','longpassword');ok('second device gets the library',doc(B,'texts/jude-1') and len(doc(B,'texts/jude-1')['verses'])==25);B.screenshot(path='/tmp/acct-desk.png')
    recite(A,'jude-1',25);A.wait_for_timeout(1700);sync(B);ok('a grade reaches the other device by itself',(doc(B,'chapters/jude-1') or {}).get('by')=='audio',doc(B,'chapters/jude-1'))
    # both change the same passage while offline
    xa.set_offline(True);xb.set_offline(True)
    A.evaluate('''()=>{const k="chapters/jude-1",c=Store.get(k);Store.db().doc(k).update({last:"2030-01-02",s:20,by:"audio",hist:[...c.hist,{d:"2030-01-02",g:4,by:"audio"}]})}''')
    B.evaluate('''()=>{const k="chapters/jude-1",c=Store.get(k);Store.db().doc(k).update({last:"2030-01-01",s:5,by:"type",hist:[...c.hist,{d:"2030-01-01",g:3,by:"type"}]})}''')
    add(B,'Philemon',25);go(B,'account');B.wait_for_timeout(1400);ok('offline changes wait on the device',pend(B)==3 and 'offline' in B.inner_text('#acct').lower(),B.inner_text('#acct'))
    xb.set_offline(False);B.wait_for_timeout(200);sync(B);xa.set_offline(False);A.wait_for_timeout(200);sync(A);sync(B)
    a,c=doc(A,'chapters/jude-1'),doc(B,'chapters/jude-1')
    ok('both devices end up the same',json.dumps(a,sort_keys=True)==json.dumps(c,sort_keys=True),(a,c))
    ok('no review day is lost and the newest wins',[h['d'] for h in c['hist']][1:]==['2030-01-01','2030-01-02'] and c['s']==20,c)
    ok('new passage arrives',doc(A,'chapters/philemon-1') is not None);ok('nothing left waiting',pend(A)==0 and pend(B)==0)
    # deleting
    go(A,'p-philemon-1');A.click('details.more summary >> visible=true');A.click('[data-a=del]');A.wait_for_timeout(100);sync(A);sync(B);ok('removing a passage removes it everywhere',doc(B,'chapters/philemon-1') is None and doc(B,'texts/philemon-1') is None)
    # reload keeps the session; a second person sees nothing
    A.reload();A.wait_for_timeout(700);go(A,'account');ok('still signed in after reopening','m@example.com' in A.inner_text('#acct'))
    xc,C=device(390);sign(C,'friend@example.com','longpassword',True);ok("a friend's library is empty",C.evaluate('Store.keys("chapters").length')==0)
    uid=lambda g:g.evaluate('Account.user.id');me,fr=uid(A),uid(C)
    ok("database: friend can't read my rows",sql('authenticated',fr,'select count(*)::int n from public.items')==[{'n':0}] and sql('authenticated',me,'select count(*)::int n from public.items')[0]['n']>0)
    ok("database: friend can't write as me",'row-level security' in str(sql('authenticated',fr,f"insert into public.items(user_id,key) values('{me}','chapters/x')")))
    ok("database: friend can't change my rows",sql('authenticated',fr,f"update public.items set data='{{}}' where user_id='{me}' returning key")==[])
    ok('database: signed-out visitors are refused','permission denied' in str(sql('anon','','select * from public.items')) and 'permission denied' in str(sql('anon','','select public.pull_items()')))
    # sign out, shared device
    B.evaluate('acctAsk=""');go(B,'account');B.click('[data-ac=out]');B.wait_for_timeout(700);ok('signing out clears this device',B.evaluate('Store.keys().length')==0)
    sign(B,'friend@example.com','longpassword');ok("next person doesn't get my library",B.evaluate('Store.keys("chapters").length')==0)
    # delete account
    go(A,'account');A.click('[data-ac=del]');A.click('[data-ac="del!"]');A.wait_for_timeout(500);ok('deleting the account removes the rows',sql('postgres','',f"select count(*)::int n from public.items where user_id='{me}'")==[{'n':0}] and A.evaluate('Store.keys().length')==0)
    for g in(C,B):
        for h in('today','account','progress'):go(g,h);ok('fits '+h,g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    ok('no page errors',not errs,errs);b.close()
finally: srv.kill()
sys.exit(1 if ok.bad else 0)
