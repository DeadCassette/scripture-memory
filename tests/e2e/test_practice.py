"""The microphone's ways of failing, letters on boxes, stars, trouble spots, random verses and saved grades. Run the same way as test_sync.py."""
import os,subprocess,sys
from playwright.sync_api import sync_playwright
here=os.path.dirname(os.path.abspath(__file__));U='http://localhost:8135/'
srv=subprocess.Popen(['node',here+'/server.mjs'],stdout=subprocess.PIPE,text=True,env={**os.environ,'PORT':'8135'});assert 'ready' in srv.stdout.readline()
W=['The miller walked down to the river with his grain.','His daughter sang a cheerful song along the road.','Nobody remembered why the old bridge had fallen.','The builders kept their promise and worked all winter.','Children ran to the water and were not afraid.']
bad=[]
def ok(name,cond,info=''):
    print('ok  ' if cond else 'FAIL',name,'' if cond else info)
    if not cond: bad.append(name)
talk=lambda *n:' '.join(W[i-1] for i in n).lower().replace('.','')
letters=lambda n:''.join(w[0] for w in W[n-1].split())
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox']);errs=[]
    def page(js='',perm='granted',**k):
        x=b.new_context(viewport={'width':390,'height':800},**k);g=x.new_page();g.on('pageerror',lambda e:errs.append(str(e)))
        g.add_init_script("window.PERM='%s';navigator.permissions.query=async()=>({state:PERM});"%perm+js)
        g.goto(U+'#add');g.wait_for_timeout(200);add(g,'Obadiah 1:1-5');return g
    def add(g,ref,n=5):
        g.evaluate('location.hash="add"');g.wait_for_timeout(60);g.fill('#paste',ref+'\n'+' '.join(f'{i+1} {x}' for i,x in enumerate(W[:n])));g.select_option('#st','review');g.click('#save');g.wait_for_timeout(150)
    # ---- microphone. `body` is what the browser does when asked to start.
    def rec(body,extra=''):
        return "window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){window.SPK=this;window.starts=(window.starts||0)+1;%s}abort(){}stop(){}\nhear(t,f=true){const r=[{transcript:t}];r.isFinal=f;this.onresult({results:[r]})}};%s"%(body,extra)
    err=lambda e:"setTimeout(()=>{this.onerror?.({error:'%s'});this.onend?.()},20)"%e
    def tap(js,wait=300,perm='granted',**k):
        g=page(js,perm,**k);g.click('[data-a=rec]:visible');g.click('#rmic');g.wait_for_timeout(wait);return g
    msg=lambda g:g.inner_text('#rmsg')
    g=tap(rec("window.allow=()=>{PERM='granted';this.onstart()}"),9000,'prompt');ok('mic: waits while the permission question is open','Choose Allow' in msg(g) and g.inner_text('#rmic')=='Cancel' and g.evaluate('Mic.state')=='asking',(msg(g),g.inner_text('#rmic')))
    g.evaluate('allow()');g.wait_for_timeout(60);ok('mic: and starts once allowed',g.inner_text('#rmic')=='Stop microphone' and msg(g)=='',(msg(g),g.inner_text('#rmic')))
    g.evaluate('t=>SPK.hear(t)',talk(1,2));g.wait_for_timeout(100);ok('mic: words arrive after a slow yes',g.input_value('#rt')==talk(1,2))
    g=tap(rec(err('not-allowed')),perm='denied');ok('mic: blocked','blocked for this site' in msg(g),msg(g))
    g=tap(rec(''),5600);ok('mic: allowed but silent failure ends',"didn't start" in msg(g) and g.inner_text('#rmic')=='Use microphone',msg(g))
    g=tap(rec(err('network')));ok('mic: a browser with no speech service is named as the problem',"speech service didn't answer" in msg(g) and 'Try Chrome, Edge or Safari' in msg(g),msg(g))
    g=tap(rec(err('service-not-allowed')));ok('mic: dictation off','Dictation' in msg(g) or 'turned off' in msg(g),msg(g))
    g=tap(rec(err('audio-capture')));ok('mic: none connected','No microphone was found' in msg(g),msg(g))
    loc="SpeechRecognition.available=async()=>'%s';SpeechRecognition.install=async()=>{window.inst=1;return true};"
    body="this.processLocally?setTimeout(()=>this.onstart?.(),10):"+err('network')
    g=tap(rec(body,loc%'downloadable'),500);ok('mic: falls back to the device when the service fails',g.evaluate('window.inst')==1 and g.inner_text('#rmic')=='Stop microphone' and msg(g)=='',(msg(g),g.inner_text('#rmic')))
    g.evaluate('t=>SPK.hear(t)',talk(1));g.wait_for_timeout(80);ok('mic: words arrive from the device',g.input_value('#rt')==talk(1));g.click('#rmic');g.evaluate('starts=0');g.click('#rmic');g.wait_for_timeout(100);ok('mic: it goes straight there next time',g.evaluate('starts')==1 and g.inner_text('#rmic')=='Stop microphone')
    g=tap(rec(body,loc%'unavailable'));ok('mic: no fallback, so it explains',"speech service didn't answer" in msg(g),msg(g))
    g=tap(rec("setTimeout(()=>this.onstart?.(),10)"),9400);ok('mic: says so when it hears nothing',"no sound yet" in msg(g) and g.inner_text('#rmic')=='Stop microphone',msg(g))
    g.evaluate('SPK.onspeechstart()');g.wait_for_timeout(40);ok('mic: and clears that when it does',msg(g)=='')
    r=g.evaluate('Mic.report()');ok('mic: the report has no words in it','Browser:' in r and 'started' in r and 'miller' not in r,r)
    g=page("Object.defineProperty(navigator,'standalone',{value:true});"+rec(''),user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148');g.click('[data-a=rec]:visible');ok('mic: iPhone home screen app points to the keyboard',not g.is_visible('#rmic') and 'microphone key on your keyboard' in msg(g),msg(g))
    top=g.evaluate("(()=>{scrollTo(0,300);const e=document.elementFromPoint(innerWidth/2,4),q=$('clock').getBoundingClientRect();return[e.id,q.height,q.width===innerWidth,getComputedStyle(e).backgroundColor]})()");ok('clock: a solid bar covers the top of the home screen app',top[0]=='clock' and top[1]>10 and top[2] and '0)' not in top[3].replace('0, 0)','x'),top)
    g=page("delete window.SpeechRecognition;delete window.webkitSpeechRecognition;");g.click('[data-a=rec]:visible');ok('mic: not offered, and says why',not g.is_visible('#rmic') and "doesn't have speech recognition" in msg(g),msg(g));ok('clock: no bar in a normal browser',g.evaluate('$("clock").getBoundingClientRect().height')==0)
    # ---- results
    doc=lambda i='obadiah-1-1-5':g.evaluate('i=>Store.get("chapters/"+i)',i);res=lambda:g.inner_text('#tres')
    g.fill('#rt',talk(1,2,3,4,5));g.click('#rchk');g.wait_for_timeout(150);g.click('#tres [data-g]');g.wait_for_timeout(150)
    ok('OK button after a grade','points' in g.inner_text('#toast') and g.inner_text('#tundo')=='OK',g.inner_text('#toast'));g.click('#tundo');g.wait_for_timeout(100);ok('OK keeps the grade and closes',doc()['last'] and not g.is_visible('#toast'))
    g.click('[data-a=rec]:visible');ok('a new recitation starts empty',g.input_value('#rt')=='');g.fill('#rt',talk(1,2));g.click('#rchk');g.wait_for_timeout(100);t=res();ok('no stale "to get a grade" once graded','to get a grade' not in t and "Today's grade is saved" in t,t)
    g.click('[data-a=reckeep]');ok('keep reciting keeps the words',g.input_value('#rt')==talk(1,2));g.click('[data-a=recstop]');g.wait_for_timeout(100);g.click('[data-a=rec]:visible');ok('closing and starting again is empty too',g.input_value('#rt')=='');g.click('[data-a=recstop]')
    g.evaluate('document.querySelector("#pset").closest("details").open=true');g.click('[data-a=ungrade]');g.wait_for_timeout(150);ok("today's grade can still be undone",not doc()['last'] and not doc()['hist'],doc())
    # a grade is kept when going straight to the weak verses, and the result says so
    g=page();doc_=doc;g.click('[data-a=test]');g.keyboard.type('zz'+letters(1)[1:]+''.join(letters(i) for i in(2,3,4,5)));g.wait_for_timeout(150);t=res();ok('a finished typing test offers its grade','Save grade' in t,t)
    g.click('[data-a=weak]:visible');g.wait_for_timeout(100);g.keyboard.type(letters(1));g.wait_for_timeout(150);t=res();ok('after the drill it says the grade is saved',"Today's grade is saved" in t and 'to get a grade' not in t and doc()['by']=='type',t);g.screenshot(path='/tmp/pr1.png')
    # ---- letters on the boxes
    g=page();g.click('[data-a=test]');ok('letters are off at first',g.locator('[data-let]').count()==0 or not ''.join(g.locator('[data-let]').all_inner_texts()).strip());g.click('#tlet');ok('typing carries on after the switch',g.evaluate('document.activeElement.id')=='ti')
    g.keyboard.type(letters(1)[:4]);let=lambda v:g.inner_text(f'#grid [data-let="{v}"]').replace(' ','').replace('.','').lower();ok('letters show up as they are typed',let(1)==letters(1)[:4].lower() and let(2)=='',(let(1),let(2)))
    g.keyboard.type(letters(1)[4:]+'zz');ok('finished verses keep theirs, and a miss is marked',let(1)==letters(1).lower() and g.locator('#grid [data-let="2"] .x').count()==1,(let(1),let(2)));g.screenshot(path='/tmp/pr2.png')
    g.click('#tlet');ok('and they can be hidden',g.locator('[data-let]').count()==0 or not ''.join(g.locator('[data-let]').all_inner_texts()).strip());g.click('#tlet');g.click('[data-a=endtest]');g.click('[data-a=test]');g.keyboard.type(letters(1)[:2]);ok('the choice is remembered',let(1)==letters(1)[:2].lower())
    # ---- first tries: a wrong first key that is then corrected never counts, but a pattern shows up
    g=page();one=lambda s:(g.evaluate('setPick(1,1)'),g.click('[data-a=test]'),g.keyboard.type(s),g.wait_for_timeout(120))
    L=letters(1);one(L[:2]+'z'+L[2:]);ok('a corrected first try is still word-perfect',doc()['prac'][0]['ok']==[1] and not g.locator('#ptrb .tr').count(),doc()['prac'])
    one(L[:2]+'z'+L[2:]);g.evaluate('go("library")');g.wait_for_timeout(60);g.evaluate('go("p-obadiah-1-1-5")');g.wait_for_timeout(80);t=g.inner_text('#ptrb');ok('twice on the same word is a trouble spot','Verse 1' in t and 'wrong at first 2 times' in t and g.inner_text('#ptrb mark')=='walked',t);ok('it costs no points',doc()['prac'][0]['ok']==[1])
    for _ in(1,2): g.evaluate('setPick(2,2)');g.click('[data-a=rec]:visible');g.fill('#rt',talk(2).replace('cheerful','happy'));g.click('#rchk');g.wait_for_timeout(120)
    g.evaluate('go("library")');g.wait_for_timeout(60);g.evaluate('go("p-obadiah-1-1-5")');g.wait_for_timeout(80);t=g.inner_text('#ptrb');ok('a word missed aloud twice is one too','Verse 2' in t and 'cheerful' in g.locator('#ptrb mark').all_inner_texts() and 'slipped in 2 runs' in t and 'missed 2 times' in t,t);g.locator('#ptrb').scroll_into_view_if_needed();g.screenshot(path='/tmp/pr3.png')
    raw=str(doc()['err']);ok('places are stored, not words','cheerful' not in raw and 'walked' not in raw,raw)
    g.click('[data-a=trouble]');g.wait_for_timeout(60);ok('they can be drilled together','of 2' in g.inner_text('#tpos'),g.inner_text('#tpos'));g.click('[data-a=endtest]')
    g.evaluate('go("progress")');g.wait_for_timeout(80);ok('progress lists them with the passage','Obadiah 1:2' in g.inner_text('#ptrl'),g.inner_text('#ptrl'))
    g.evaluate('''patch(get("obadiah-1-1-5"),{err:Object.fromEntries(Object.entries(get("obadiah-1-1-5").err).map(([v,e])=>[v,{h:e.h,n:Object.fromEntries(Object.entries(e.n).map(([d,x])=>[addD(d,-61),x])),w:{}}]))})''');g.wait_for_timeout(60);ok('old ones drop off',g.evaluate('trouble(get("obadiah-1-1-5")).length')==0)
    # ---- stars
    g.evaluate('go("p-obadiah-1-1-5")');g.wait_for_timeout(80);g.evaluate('document.querySelector(\'#grid [data-full="4"]\').click()');g.wait_for_timeout(60);g.click('#vfull [data-star]');g.wait_for_timeout(100);ok('starring a verse',doc()['star']==[4] and g.locator('#grid .vst').count()==1,doc().get('star'));g.click('#vfull button[data-full], #vfull button:not([data-star])')
    g.click('[data-a=star]:visible');g.wait_for_timeout(60);ok('starred verses can be drilled','of 1' in g.inner_text('#tpos') and 'Verse 4' in g.inner_text('#tpos'),g.inner_text('#tpos'));g.click('[data-a=endtest]')
    # ---- random verses
    add(g,'Titus 1:1-5');add(g,'Titus 1:1-3',3)
    g.evaluate('''(async()=>{for(const i of["obadiah-1-1-5","titus-1-1-5"]){const c=get(i);await patch(c,{prac:[{d:now(),ok:i[0]==="o"?[1,2]:[1,2,3],no:[]}],miss:{},err:{}})}})()''');g.wait_for_timeout(80);g.evaluate('go("library")');g.wait_for_timeout(60);g.click('#rndgo');g.wait_for_timeout(80)
    ok('random: every green verse',g.inner_text('#rnc')=='5 verses to draw from.',g.inner_text('#rnc'));g.select_option('#rnb','Titus');ok('random: one book',g.inner_text('#rnc').startswith('3 verses'),g.inner_text('#rnc'));g.select_option('#rnb','');g.select_option('#rnk','star');ok('random: starred',g.inner_text('#rnc').startswith('1 verse '));g.select_option('#rnk','green');g.screenshot(path='/tmp/rn0.png');g.click('#rngo');g.wait_for_timeout(60)
    seen=[]
    def cur(): return g.inner_text('#rnref'),int(g.inner_text('#rnref').split(':')[1])
    r,v=cur();seen.append(r);ok('random: shows only the reference',W[v-1] not in g.inner_text('#random'));g.keyboard.type(letters(v));g.wait_for_timeout(120);ok('random: typing it right','Word-perfect' in g.inner_text('#rnres') and W[v-1] in g.inner_text('#rnres'),g.inner_text('#rnres'));g.screenshot(path='/tmp/rn1.png')
    g.click('#rnnext');r,v=cur();seen.append(r);d='obadiah-1-1-5' if r[0]=='O' else 'titus-1-1-5';g.keyboard.type('zz'+letters(v)[1:]);g.wait_for_timeout(120);ok('random: a miss is saved to its passage',v in doc(d)['prac'][0]['no'] and v not in doc(d)['prac'][0]['ok'] and '1 missed word' in g.inner_text('#rnres'),doc(d)['prac']);g.screenshot(path='/tmp/rn2.png')
    g.click('#rnnext');seen.append(cur()[0]);g.click('#rnskip');seen.append(cur()[0]);v=cur()[1];g.keyboard.type(letters(v));g.wait_for_timeout(80);g.click('#rnnext');seen.append(cur()[0]);v=cur()[1];g.keyboard.type(letters(v));g.wait_for_timeout(80);ok('random: no repeats',len(set(seen))==5,seen);ok('random: the last one says Finish',g.inner_text('#rnnext')=='Finish');g.click('#rnnext');g.wait_for_timeout(60);ok('random: the summary leaves out skipped verses','3 of 4 verses word-perfect' in g.inner_text('#rnend'),g.inner_text('#rnend'));g.screenshot(path='/tmp/rn3.png')
    # aloud
    g.select_option('#rnk','known');g.select_option('#rnh','say');g.click('#rngo');g.wait_for_timeout(60);r,v=cur();d='obadiah-1-1-5' if r[0]=='O' else 'titus-1-1-5';g.fill('#rnt','what a lovely day it is');g.click('#rncheck');ok('random: the wrong words are refused',"doesn't sound like" in g.inner_text('#rnmsg'))
    w=W[v-1].lower().replace('.','').split();g.fill('#rnt',' '.join(w[:3]+w[4:]));g.click('#rncheck');g.wait_for_timeout(100);ok('random: a slip aloud','1 slip' in g.inner_text('#rnres') and v in doc(d)['prac'][0]['no'],g.inner_text('#rnres'));g.click('#rnok');g.wait_for_timeout(100);ok('random: a misheard word can be waved off','Word-perfect' in g.inner_text('#rnres') and v in doc(d)['prac'][0]['ok'] and v not in doc(d)['prac'][0]['no'] and not doc(d)['err'].get(str(v)),doc(d));g.click('#rnnext');g.wait_for_timeout(40);ok('random: the box is empty for the next one',g.input_value('#rnt')=='');g.click('#rnstop');g.wait_for_timeout(60);ok('random: ending early','1 of 1 verse word-perfect' in g.inner_text('#rnend'),g.inner_text('#rnend'))
    # ---- badges and history
    g.evaluate('go("progress")');g.wait_for_timeout(80);i0=g.inner_text('#bdg p');g.click('#bdg .md >> nth=0');ok('a badge opens',g.inner_text('#bdg p')!=i0);g.click('#bdg .md >> nth=0');ok('and a second tap closes it',g.inner_text('#bdg p')==i0 and g.locator('#bdg .md.on').count()==0)
    ok('no page errors',not errs,errs);b.close()
finally: srv.kill()
print(len(bad),'failed');sys.exit(1 if bad else 0)
