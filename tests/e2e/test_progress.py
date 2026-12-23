"""Practicing part of a passage still counts. Run the same way as test_sync.py."""
import os,subprocess,sys
from playwright.sync_api import sync_playwright
here=os.path.dirname(os.path.abspath(__file__));U='http://localhost:8133/'
srv=subprocess.Popen(['node',here+'/server.mjs'],stdout=subprocess.PIPE,text=True,env={**os.environ,'PORT':'8133'});assert 'ready' in srv.stdout.readline()
line="Oh what a day! Who has seen it? It was before noon that the parade came along and all of them were glad to watch it pass."
keys=''.join(w[0] for w in line.split());bad=[]
def ok(name,cond,info=''):
    print('ok  ' if cond else 'FAIL',name,'' if cond else info)
    if not cond: bad.append(name)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox']);errs=[]
    g=b.new_context(viewport={'width':390,'height':760}).new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.goto(U+'#add');g.wait_for_timeout(300)
    g.fill('#paste','Jude\n'+' '.join(f'{i+1} {line}' for i in range(25)));g.click('#save');g.wait_for_timeout(150)
    doc=lambda:g.evaluate('Store.get("chapters/jude-1")');xp=lambda:g.evaluate('stats().xp');go=lambda h:(g.evaluate('h=>location.hash=h',h),g.wait_for_timeout(80))
    g.click('[data-a=test]');g.click('[data-a=endtest]');ok('ending before any verse saves nothing','prac' not in doc())
    g.click('[data-a=test]');g.keyboard.type(keys*2+keys[:4]);g.click('[data-a=endtest]');g.wait_for_timeout(80)
    ok('ending after two verses says so','Word-perfect in 2 verses' in g.inner_text('#tres') and '23 verses to go' in g.inner_text('#tres'),g.inner_text('#tres'))
    ok('two verses are saved',doc()['prac'][0]['ok']==[1,2] and xp()==2,doc());ok('header and grid show it','2 of 25 verses' in g.inner_text('#phead') and g.locator('.vc.ok').count()==2);g.screenshot(path='/tmp/pg1.png')
    ok('it is still ungraded',not doc()['last'] and not doc()['hist'])
    g.click('[data-a=resume]');ok('keep going picks up in the same place','Verse 3' in g.inner_text('#tpos'));g.keyboard.type(keys[4:]+'zz'+keys[1:]);go('progress')
    ok('leaving mid-test keeps finished verses',doc()['prac'][0]['ok']==[1,2,3] and doc()['prac'][0]['no']==[4],doc()['prac'])
    t=g.inner_text('#progress');ok('progress lists the passage','Jude 1' in g.inner_text('#byp') and '3 of 25 verses' in t and '3\npoints in the last 7 days' in t and '1\nday streak' in t,t[:600]);g.screenshot(path='/tmp/pg2.png')
    go('library');ok('library shows it','3 of 25 verses' in g.inner_text('#books'),g.inner_text('#books'));g.screenshot(path='/tmp/pg3.png')
    go('p-jude-1');g.click('[data-a=rec]:visible');
    if g.is_visible('#rmic') and not g.is_visible('#rchk'): g.click('#rmic');g.wait_for_timeout(50)
    g.fill('#rt',' '.join([line]*6+['Oh what a day']));g.click('#rchk');g.wait_for_timeout(100)
    ok('reciting part of it counts, without the unfinished verse',doc()['prac'][0]['ok']==[1,2,3,4,5,6] and 'saved to your progress' in g.inner_text('#tres'),(doc()['prac'],g.inner_text('#tres')))
    g.click('[data-a=recnew]');
    if g.is_visible('#rmic') and not g.is_visible('#rchk'): g.click('#rmic');g.wait_for_timeout(50)
    g.fill('#rt',' '.join([line]*24+[line.replace('glad to ','')]));g.click('#rchk');g.wait_for_timeout(80);ok('a slip marks its verse',doc()['prac'][0]['no']==[25])
    g.click('[data-slip]');g.wait_for_timeout(50);ok("don't count clears it",doc()['prac'][0]['no']==[])
    before=xp();g.click('#tres [data-g]');g.wait_for_timeout(80);ok('a graded review replaces that day\'s practice points',before==25 and xp()==113,(before,xp()))
    ok('fits on a phone',all((go(h),g.evaluate('document.documentElement.scrollWidth<=innerWidth'))[1] for h in('library','progress','p-jude-1')));ok('no page errors',not errs,errs);b.close()
finally: srv.kill()
sys.exit(1 if bad else 0)
