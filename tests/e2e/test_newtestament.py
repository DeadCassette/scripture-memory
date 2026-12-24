"""My New Testament: paste a book into its container, then add chapters. Run the same way as test_sync.py."""
import os,subprocess,sys
from playwright.sync_api import sync_playwright
here=os.path.dirname(os.path.abspath(__file__));U='http://localhost:8136/'
srv=subprocess.Popen(['node',here+'/server.mjs'],stdout=subprocess.PIPE,text=True,env={**os.environ,'PORT':'8136'});assert 'ready' in srv.stdout.readline()
bad=[]
def ok(name,cond,info=''):
    print('ok  ' if cond else 'FAIL',name,'' if cond else info)
    if not cond: bad.append(name)
# Bible sites print the chapter number in place of verse 1
ch=lambda c,n,w='made up':' '.join(f'{i+1 if i else c} This {w} line has seven words.' for i in range(n))
G=[24,21,29,31,26,18];gal='Galatians 1-6\nEnglish Standard Version\n'+'\n'.join(f'A Heading Here\n{ch(c+1,n)}' for c,n in enumerate(G))
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox']);errs=[]
    def dev(w):
        g=b.new_context(viewport={'width':w,'height':760}).new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.goto(U+'#account');g.wait_for_timeout(300);return g
    def sign(g,mail,new):
        if new:g.click('[data-ac=swap]')
        g.fill('#acem',mail);g.fill('#acpw','longpassword');g.click('#acgo');g.wait_for_timeout(600)
    g=dev(390);sign(g,'m@x.co',True);go=lambda h:(g.evaluate('h=>location.hash=h',h),g.wait_for_timeout(80));n=lambda i:g.evaluate('i=>vs(i).length',i);msg=lambda:g.inner_text('#tmsg');lib=lambda:g.evaluate('Object.keys(D.chapters).sort().join()')
    # a chapter of their own is already in the library
    go('add');g.fill('#paste','Galatians 3\n'+ch(1,29,'original').replace('1 This','1 This',1));g.click('#save');g.wait_for_timeout(150);go('add')
    ok('27 containers, 260 chapters',g.locator('[data-book]').count()==27 and '1 of 260' in g.inner_text('#cattot'),g.inner_text('#cattot'));g.screenshot(path='/tmp/nt1.png')
    g.click('[data-book="Galatians"]');ok('a container shows what is empty',g.locator('#chs .none').count()==5 and 'missing chapters: 1, 2, 4, 5, 6' in g.inner_text('#shl'),g.inner_text('#shl'))
    g.fill('#shp',gal);t=g.inner_text('#shprev');ok('the paste is checked before saving','5 chapters found' in t and 'Every verse count is right' in t and 'left alone: Galatians 3' in t and lib()=='galatians-3',t);g.screenshot(path='/tmp/nt2.png')
    g.click('#shsave');g.wait_for_timeout(200);ok('text is saved without crowding the library',[n(f'galatians-{i}') for i in range(1,7)]==G and lib()=='galatians-3',lib());ok('their own chapter is untouched','original' in g.evaluate('vs("galatians-3")[0]'))
    ok('the next empty book is offered',g.inner_text('#catnext')=='Next: Ephesians →' and not g.is_visible('#shbox'));g.screenshot(path='/tmp/nt3.png')
    g.click('[data-ch="2"]');g.wait_for_timeout(150);ok('one tap adds a chapter',lib()=='galatians-2,galatians-3' and 'Added Galatians 2' in msg(),(lib(),msg()));g.click('#tundo');g.wait_for_timeout(150);ok('undo keeps the text',lib()=='galatians-3' and n('galatians-2')==21)
    g.click('#catadd');g.wait_for_timeout(200);ok('add the rest at once',g.evaluate('Object.keys(D.chapters).length')==6);g.click('[data-ch="4"]');g.wait_for_timeout(100);ok('then tapping opens it','Galatians 4' in g.inner_text('#phead') and 'ESV' in g.inner_text('#phead') and g.locator('.vc').count()==31)
    g.click('details.more summary >> visible=true');g.click('[data-a=del]');g.wait_for_timeout(150);ok('removing a chapter keeps its text',n('galatians-4')==31 and 'still in My New Testament' in msg(),msg())
    # replacing text once a book is full
    go('add');g.evaluate('pickBook("Galatians")');g.evaluate('patch(get("galatians-2"),{prac:[{d:now(),ok:[1,2],no:[]}]})');g.click('#catrep');new=gal.replace('Galatians 1-6','Galatians 1-6',1).replace('2 This made up line has seven words. 2 ','2 This made up line HAS seven words! 2 ',1);i=new.index('A Heading Here\n2 This');new=new[:i]+new[i:].replace('5 This made up line','5 This altered line',1)
    g.fill('#shp',new);t=g.inner_text('#shprev');ok('it shows which verses change','Galatians 2:5' in t and '30 verses will read differently' in t and 'Galatians 3:1, 2' in t,t);g.screenshot(path='/tmp/rp1.png')
    g.click('#shsave');g.wait_for_timeout(200);ok('text is replaced and progress kept','altered' in g.evaluate('vs("galatians-2")[4]') and g.evaluate('get("galatians-2").prac[0].ok.length')==2 and 'Replaced 6 chapters' in msg(),msg());g.click('#tundo');g.wait_for_timeout(200);ok('undo puts it back','made up' in g.evaluate('vs("galatians-2")[4]') and 'original' in g.evaluate('vs("galatians-3")[0]'))
    # short chapters, several books at once, wrong text
    go('add');g.evaluate('pickBook("Philemon")');g.fill('#shp','Philemon\n'+ch(1,20));ok('a cut-off chapter is flagged','has 20 verses, and it usually has 25' in g.inner_text('#shprev'),g.inner_text('#shprev'))
    g.fill('#shp','Philemon\n'+ch(1,25)+'\n\nJude\n'+ch(1,25));ok('several books in one paste',"Philemon 1; Jude 1" in g.inner_text('#shprev'),g.inner_text('#shprev'));g.click('#shsave');g.wait_for_timeout(150);ok('fill their own containers',n('philemon-1')==25 and n('jude-1')==25)
    g.evaluate('pickBook("Titus")');g.fill('#shp','just some words');ok('other text is refused',"couldn't find whole chapters" in g.inner_text('#shprev') and g.is_disabled('#shsave'))
    g.fill('#shp',ch(1,16));g.evaluate('render()');ok('an unlabeled paste goes to the open book, and survives a refresh of the screen','Titus 1' in g.inner_text('#shprev') and len(g.input_value('#shp'))>50,g.inner_text('#shprev'));g.click('#shsave');g.wait_for_timeout(1800)
    ok('the link asks for what is missing','search=Titus%202' in g.get_attribute('#shgo a','href'),g.get_attribute('#shgo a','href'))
    # the biggest book, for speed and space
    M=g.evaluate('bookOf("Matthew")[1]');g.evaluate('pickBook("Matthew")');g.fill('#shp','Matthew 1-28\n'+'\n'.join(ch(c+1,k) for c,k in enumerate(M)));g.click('#shsave');g.wait_for_timeout(1500);ok('a 28 chapter book at once',g.evaluate('bookOf("Matthew")[1].every((n,i)=>kept("Matthew",i+1)?.length===n)'),msg())
    g.wait_for_timeout(2500);h=dev(1100);sign(h,'m@x.co',False);h.wait_for_timeout(700);ok('containers follow the account',h.evaluate('kept("Matthew",28)?.length')==20 and h.evaluate('Object.keys(D.chapters).length')==5)
    f=dev(390);sign(f,'friend@x.co',True);ok('and stay private to it',f.evaluate('NT.every(b=>b[1].every((_,i)=>!kept(b[0],i+1)))'))
    bk=g.evaluate('JSON.stringify({app:"scripture-memory",chapters:D.chapters,verses:D.verses,texts:T})');f.evaluate('location.hash="progress"');f.fill('#imp',bk);f.click('#impb');f.wait_for_timeout(1500);ok('a backup carries the containers too',f.evaluate('kept("Matthew",5)?.length')==48,f.inner_text('#tmsg'))
    ok('fits on a phone',g.evaluate('document.documentElement.scrollWidth<=innerWidth'));ok('no page errors',not errs,errs);b.close()
finally: srv.kill()
sys.exit(1 if bad else 0)
