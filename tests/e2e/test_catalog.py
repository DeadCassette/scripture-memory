"""Choosing chapters instead of pasting. Run the same way as test_sync.py."""
import os,subprocess,sys
from playwright.sync_api import sync_playwright
here=os.path.dirname(os.path.abspath(__file__));U='http://localhost:8136/'
srv=subprocess.Popen(['node',here+'/server.mjs'],stdout=subprocess.PIPE,text=True,env={**os.environ,'PORT':'8136'});assert 'ready' in srv.stdout.readline()
bad=[]
def ok(name,cond,info=''):
    print('ok  ' if cond else 'FAIL',name,'' if cond else info)
    if not cond: bad.append(name)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox']);errs=[]
    x=b.new_context(viewport={'width':390,'height':760});g=x.new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.goto(U);g.wait_for_timeout(300)
    go=lambda h:(g.evaluate('h=>location.hash=h',h),g.wait_for_timeout(80));n=lambda i:g.evaluate('i=>vs(i).length',i);msg=lambda:g.inner_text('#tmsg')
    # someone's own pasted chapter, and an empty one, are already there
    go('add');g.fill('#paste','Galatians 3\n'+' '.join(f'{i+1} My own pasted line.' for i in range(29)));g.click('#save');g.wait_for_timeout(150);go('add')
    ok('27 books are listed',g.locator('[data-book]').count()==27);g.click('[data-book="Galatians"]');ok('a book opens to its chapters',g.locator('[data-ch]').count()==6 and '✓ 3' in g.inner_text('.chg') and '1 of 6 added' in g.inner_text('[data-book="Galatians"]'))
    g.click('[data-ch="1"]');g.wait_for_timeout(300);ok('one tap adds a chapter',n('galatians-1')==24 and msg()=='Added Galatians 1.' and g.evaluate('T["galatians-1"].tr')=='BSB',msg())
    g.click('#tundo');g.wait_for_timeout(150);ok('undo takes it back',n('galatians-1')==0 and '2 of 6' not in g.inner_text('#cat'));g.wait_for_timeout(100)
    g.click('[data-cat=all]');g.wait_for_timeout(400);ok('the rest of the book at once',[n(f'galatians-{i}') for i in(1,2,4,5,6)]==[24,21,31,26,18] and '✓ All added' in g.inner_text('#cat'),msg());g.screenshot(path='/tmp/ct1.png')
    ok('a pasted chapter is never replaced',g.evaluate('vs("galatians-3")[0]')=='My own pasted line.')
    g.click('[data-ch="2"]');g.wait_for_timeout(100);ok('tapping an added chapter opens it','Galatians 2' in g.inner_text('#phead') and 'BSB' in g.inner_text('#phead') and g.locator('.vc').count()==21)
    go('add');g.click('[data-book="Jude"]');g.select_option('#catst','review');g.click('[data-ch="1"]');g.wait_for_timeout(300);ok('the chosen status is used',not g.evaluate('get("jude-1").status') and n('jude-1')==25)
    g.click('[data-book="Matthew"]');g.click('[data-ch="17"]');g.wait_for_timeout(300);ok('verses a translation leaves out are not counted',g.evaluate('nreal(get("matthew-17"))')==26)
    # ESV: linked, never fetched
    urls=[];g.on('request',lambda r:urls.append(r.url));g.select_option('#cattr','ESV');g.click('[data-book="Ephesians"]');ok('no add-all for the ESV',g.locator('[data-cat=all]').count()==0);g.click('[data-ch="2"]')
    ok('the ESV opens at ESV.org and fills in the reference',g.get_attribute('#esvgo a','href')=='https://www.esv.org/Ephesians+2/' and g.input_value('#ref')=='Ephesians 2' and not urls,(g.inner_text('#esvgo'),urls));g.screenshot(path='/tmp/ct2.png')
    g.fill('#paste',' '.join(f'{i+1} A made up line.' for i in range(22)));g.wait_for_timeout(50);g.click('#save');g.wait_for_timeout(150);ok('pasting it finishes the job','ESV' in g.inner_text('#phead') and 'Ephesians 2' in g.inner_text('#phead'))
    # offline
    g.evaluate('navigator.serviceWorker.ready.then(()=>1)');g.wait_for_timeout(300);x.set_offline(True);go('add');g.select_option('#cattr','BSB');g.click('[data-book="Titus"]');g.click('[data-ch="1"]');g.wait_for_timeout(300);ok('offline is explained','needs internet' in msg() and n('titus-1')==0,msg());x.set_offline(False)
    ok('fits on a phone',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    d=b.new_context(viewport={'width':1200,'height':760}).new_page();d.goto(U+'#add');d.wait_for_timeout(300);d.click('[data-book="Romans"]');d.screenshot(path='/tmp/ct3.png')
    ok('no page errors',not errs,errs);b.close()
finally: srv.kill()
sys.exit(1 if bad else 0)
