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
    t=g.inner_text('#progress');ok('progress lists the passage','Jude 1' in g.inner_text('#byp') and '3 of 25 verses' in t and '3\nverses known' in t and '1\nday streak' in t and g.locator('#figs>div').count()==3,t[:600]);g.screenshot(path='/tmp/pg2.png')
    go('library');ok('library shows it','3 of 25 verses' in g.inner_text('#books'),g.inner_text('#books'));g.screenshot(path='/tmp/pg3.png')
    go('p-jude-1');g.click('[data-a=rec]:visible');
    g.fill('#rt',' '.join([line]*6+['Oh what a day']));g.click('#rchk');g.wait_for_timeout(100)
    ok('reciting part of it counts, without the unfinished verse',doc()['prac'][0]['ok']==[1,2,3,4,5,6] and 'Saved to your progress' in g.inner_text('#tres') and 'Verse 7 was only partly there' in g.inner_text('#tres'),(doc()['prac'],g.inner_text('#tres')))
    g.click('[data-a=recnew]');
    g.fill('#rt',' '.join([line]*24+[line.replace('glad to ','')]));g.click('#rchk');g.wait_for_timeout(80);ok('a slip marks its verse',doc()['prac'][0]['no']==[25])
    g.click('[data-slip]');g.wait_for_timeout(50);ok("don't count clears it",doc()['prac'][0]['no']==[])
    before=xp();g.click('#tres [data-g]');g.wait_for_timeout(80);ok('a graded review replaces that day\'s practice points',before==25 and xp()==113,(before,xp()))
    # picking verses, on a second passage with different words in each verse
    W=['The miller walked down to the river with his grain.','His daughter sang a cheerful song along the road.','Nobody remembered why the old bridge had fallen.','The builders kept their promise and worked all winter.','Children ran to the water and were not afraid.','So the town rejoiced until the evening bells rang.','Then everyone went home to supper and slept.']
    go('add');g.fill('#paste','Obadiah 1:1-7\n'+' '.join(f'{i+1} {x}' for i,x in enumerate(W)));g.select_option('#st','review');g.click('#save');g.wait_for_timeout(150)
    ob=lambda:g.evaluate('Store.get("chapters/obadiah-1-1-7")');talk=lambda *n:' '.join(W[i-1] for i in n).lower().replace('.','')
    g.select_option('#pkb','5');g.wait_for_timeout(50);ok('verses outside the choice are dimmed',g.locator('.vc.out').count()==2)
    g.click('[data-a=test]');ok('the typing test covers only those verses','of 5' in g.inner_text('#tpos'),g.inner_text('#tpos'));g.keyboard.type(''.join(w[0] for i in(0,1,2,3,4) for w in W[i].split()));g.wait_for_timeout(80)
    ok('finishing them is saved, not graded',ob()['prac'][0]['ok']==[1,2,3,4,5] and not ob()['last'] and g.locator('#tres [data-g]').count()==0,ob())
    g.click('[data-a=rec]:visible');g.screenshot(path='/tmp/pk1.png');g.fill('#rt',talk(1,2,3)+' the builders');g.wait_for_timeout(500);ok('verses light up while words arrive',g.inner_text('#rlive')=='3 of 5 verses' and g.locator('.vc.got').count()==3 and g.locator('#rstrip .got.pop').count()==3,(g.inner_text('#rlive'),g.locator('.vc.got').count()));g.screenshot(path='/tmp/pk2.png')
    g.fill('#rt',talk(2,3).replace('cheerful','happy'));g.click('#rchk');g.wait_for_timeout(80);t=g.inner_text('#tres');ok('starting partway is understood','1 slip in verses 2–3' in t and 'his daughter sang a happy song along the road' in t and ob()['prac'][0]=={'d':ob()['prac'][0]['d'],'ok':[1,3,4,5],'no':[2]},(t,ob()['prac']));g.screenshot(path='/tmp/pk3.png')
    g.click('[data-a=recnew]');g.fill('#rt',talk(1,2,3,4,5));g.click('#rchk');g.wait_for_timeout(80);ok('picked verses done',"everything you picked" in g.inner_text('#tres'),g.inner_text('#tres'))
    # finishing by itself, with words arriving a few at a time as phone dictation does
    g.click('[data-a=recnew]');ok('the slider stays while reciting',g.is_visible('#sl'));g.evaluate('setPick(2,4)');ok('changing it updates the markers',g.inner_text('#rstrip').split()==['2','3','4'])
    ws=talk(2,3,4).split();seen=[]
    for n in range(3,len(ws)+1,3):
        g.fill('#rt',' '.join(ws[:n]));g.wait_for_timeout(380);seen.append(g.locator('#rstrip .got').count())
    ok('verses light one after another',seen==sorted(seen) and set(seen)>={0,1,2},seen);ok('it waits for the very end',g.is_visible('#rp'))
    g.fill('#rt',' '.join(ws));g.wait_for_timeout(700);g.screenshot(path='/tmp/lv1.png');g.wait_for_timeout(2000);t=g.inner_text('#tres');ok('the last verse finishes the section','Verses 2–4 complete' in t and 'Word-perfect' in t and not g.is_visible('#rp'),t);g.wait_for_timeout(700);g.screenshot(path='/tmp/lv2.png')
    g.click('#tres [data-a=reckeep]');g.wait_for_timeout(2500);ok('reopening to edit does not finish by itself',g.is_visible('#rp'))
    g.click('[data-a=recclear]');g.fill('#rt',' '.join(ws));g.wait_for_timeout(3000);ok('words pasted all at once work too','Verses 2–4 complete' in g.inner_text('#tres'));g.evaluate('setPick(1,5)')
    # words streaming in without a pause must still light verses up
    g.click('[data-a=recnew]');g.evaluate("""w=>{window.peak=[];let i=0;const b=$("rt"),t=setInterval(()=>{b.value=w.slice(0,++i).join(" ");b.dispatchEvent(new Event("input",{bubbles:true}));peak.push(document.querySelectorAll("#rstrip .got").length);if(i>=w.length)clearInterval(t)},120)}""",talk(1,2,3,4).split());g.wait_for_timeout(120*len(talk(1,2,3,4).split())+300);pk=g.evaluate('peak');ok('verses light up without waiting for a pause',set(pk)>={0,1,2,3},pk);g.click('[data-a=recstop]')
    # the built-in microphone, with a stand-in for the browser's speech recognition
    def mic(js):
        m=b.new_context(viewport={'width':390,'height':760}).new_page();m.on('pageerror',lambda e:errs.append(str(e)));m.add_init_script(js);m.goto(U+'#add');m.wait_for_timeout(200);m.fill('#paste','Obadiah 1:1-7\n'+' '.join(f'{i+1} {x}' for i,x in enumerate(W)));m.click('#save');m.wait_for_timeout(150);m.evaluate('setPick(1,3)');m.click('[data-a=rec]:visible');return m
    fake="""window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){window.SPK=this;this.w=[];setTimeout(()=>this.onstart?.(),30)}abort(){window.stopped=(window.stopped||0)+1}stop(){this.onend?.()}
      hear(t,f){const r=[{transcript:t}];r.isFinal=f;this.onresult({results:[r]})}}"""
    m=mic(fake);m.click('#rmic');m.wait_for_timeout(80);ok('the microphone starts','Stop' in m.inner_text('#rmic'));m.screenshot(path='/tmp/mc1.png')
    ws=talk(1,2).split();lit=[]
    for n in range(1,len(ws)+1): m.evaluate('t=>SPK.hear(t,false)',' '.join(ws[:n]));m.wait_for_timeout(110);lit.append(m.locator('#rstrip .got').count())
    m.wait_for_timeout(350);ok('verses light up as you speak',lit[0]==0 and 1 in lit and m.locator('#rstrip .got').count()==2,lit)
    m.evaluate('SPK.onend()');m.wait_for_timeout(80);m.evaluate('t=>SPK.hear(t,true)',talk(3));m.wait_for_timeout(200);ok('it carries on when the browser stops listening',m.input_value('#rt')==talk(1,2,3),m.input_value('#rt'))
    m.wait_for_timeout(2600);ok('it finishes and turns itself off','Verses 1–3 complete' in m.inner_text('#tres') and m.evaluate('Mic.state')=='off',m.inner_text('#tres'))
    m=mic("window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){}abort(){}}");m.click('#rmic');m.wait_for_timeout(300);ok('it says it is waiting for permission' if 'Choose Allow' in m.inner_text('#rmsg') else 'it is starting',m.inner_text('#rmic') in('Cancel','Starting…'),m.inner_text('#rmic'));m.click('#rmic') if m.inner_text('#rmic')=='Cancel' else m.wait_for_timeout(6000);m.wait_for_timeout(100);ok('a microphone that never starts can be left',True and m.is_enabled('#rmic') and m.inner_text('#rmic')=='Use microphone',m.inner_text('#rmsg'));m.fill('#rt',talk(1,2,3));m.wait_for_timeout(2800);ok('and the box still works','complete' in m.inner_text('#tres'))
    m=mic("window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){setTimeout(()=>this.onend?.(),5)}abort(){}}");m.click('#rmic');m.wait_for_timeout(800);ok('one that keeps quitting gives up',"didn't start" in m.inner_text('#rmsg'),m.inner_text('#rmsg'))
    m=mic("window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){setTimeout(()=>this.onerror?.({error:'not-allowed'}),5)}abort(){}}");m.click('#rmic');m.wait_for_timeout(100);ok('a blocked microphone is explained','blocked' in m.inner_text('#rmsg'))
    m=mic("delete window.SpeechRecognition;delete window.webkitSpeechRecognition");ok('no button where there is no support',not m.is_visible('#rmic'))
    # the slider
    def at(k,d): # drag a handle to a verse, 1 to 7
        q=g.locator('#sl').bounding_box();X=lambda v:q['x']+15+(q['width']-30)*(v-1)/6;now=int(g.input_value('#sl'+k));y=q['y']+24
        g.mouse.move(X(now),y);g.mouse.down();g.mouse.move((X(now)+X(d))/2,y);g.mouse.move(X(d),y);g.mouse.up();g.wait_for_timeout(40);return g.input_value('#pka'),g.input_value('#pkb')
    g.locator('#sl').scroll_into_view_if_needed();g.evaluate('document.querySelector(".pick").scrollIntoView({block:"center"})')
    ok('dragging the last handle',at('b',4)==('1','4'));ok('dragging the first handle',at('a',2)==('2','4') and 'verses 2–4 (3)' in g.inner_text('#pkt') and g.locator('.vc.out').count()==4,g.inner_text('#pkt'));g.screenshot(path='/tmp/sl1.png')
    ok('a handle pushes the other along',at('a',6)==('6','6'));ok('and they come apart either way',at('a' if g.evaluate('$("sla").style.zIndex')=='3' else 'b',5) in(('5','6'),('5','5')))
    q=g.locator('#sl').bounding_box();g.mouse.click(q['x']+15+(q['width']-30)*2/6,q['y']+24);ok('tapping the bar moves the nearest handle',g.input_value('#pka')=='3');g.focus('#slb');g.keyboard.press('Home');ok('it works from the keyboard',(g.input_value('#pka'),g.input_value('#pkb'))==('1','1'))
    g.click('[data-a=pkall]');g.click('[data-a=rec]:visible');g.fill('#rt',talk(1,2,3,4,5,6,7));g.click('#rchk');g.wait_for_timeout(80);ok('the whole passage can be graded','Save grade: Easy' in g.inner_text('#tres'),g.inner_text('#tres'))
    g.click('[data-a=recnew]');g.fill('#rt','what is the weather like in new york today');g.click('#rchk');ok('unrelated words are refused',"doesn't sound like" in g.inner_text('#rmsg'))
    # verse timers
    put=lambda prac,extra='':g.evaluate('([p,x])=>{const c=Store.get("chapters/jude-1"),d=n=>addD(now(),-n);Store.put("chapters/jude-1",{...c,hist:[],last:null,s:null,miss:{},prac:p.map(([n,ok,no])=>({d:d(n),ok,no}))})}',[prac,extra])
    H=lambda v:g.evaluate('v=>{const o=health(get("jude-1")).get(v);return o?[o.n,diff(now(),o.due),Math.round(o.left*100)]:null}',v)
    for n,(runs,gap) in enumerate([([0],1),([1,0],3),([2,1,0],7),([3,2,1,0],14),([4,3,2,1,0],30),([9,8,7,6,5,4,3,2,1,0],30)]):
        put([[d,[1],[]] for d in runs]);ok(f'right on {len(runs)} day(s) lasts {gap}',H(1)==[len(runs),gap,100],H(1))
    put([[1,[1],[]]]);ok('a one-day verse is due the next day',H(1)==[1,0,0])
    put([[5,[1,2],[]],[3,[2],[1]],[1,[1,2],[]]]);ok('a slip starts it over',H(1)==[1,0,0] and H(2)==[3,6,86],(H(1),H(2)))
    put([[20,[1,2,3],[]],[2,[4,5],[]],[1,[4,5],[]],[0,[6],[]]]);go('library');go('p-jude-1');t=g.inner_text('#phead');ok('header says what needs a refresh','6 of 25 verses word-perfect. 3 need a refresh' in t,t)
    ok('faded and fresh look different',g.locator('.vc.ok.old').count()==3 and g.locator('.vc.ok').count()==6 and g.locator('.vc >> nth=3').locator('.pips .f').count()==2);g.evaluate('document.querySelector("#grid").scrollIntoView()');g.screenshot(path='/tmp/h1.png')
    g.click('[data-full="4"]');ok('Full shows the details','Word-perfect on 2 days' in g.inner_text('#vfull') and 'Fresh until' in g.inner_text('#vfull'));g.click('#vfull button')
    g.click('[data-a=stale]');ok('refresh drills only those','of 3' in g.inner_text('#tpos'));g.keyboard.type(keys*3);g.wait_for_timeout(80);ok('refreshing brings them back',g.locator('.vc.old').count()==0 and H(1)==[2,3,100],H(1))
    go('progress');ok('progress counts them','to refresh' in g.inner_text('#figs'))
    # reciting the whole passage keeps it green for 1, 2, 3 weeks, then a month
    A=list(range(1,26));gap=lambda:g.evaluate('(()=>{const c=get("jude-1"),h=health(c),d=[...h.values()].map(o=>diff(now(),o.due));return[h.size,Math.min(...d),Math.max(...d)]})()')
    def runs(*r): g.evaluate('p=>{const c=Store.get("chapters/jude-1"),d=n=>addD(now(),-n);Store.put("chapters/jude-1",{...c,hist:[],last:null,s:null,miss:{},prac:p.map(([n,ok,no,all])=>({d:d(n),ok,no,...(all==null?{}:{all})}))})}',[list(x) for x in r])
    for n,want in((1,7),(2,14),(3,21),(4,30),(6,30)):
        at=[0,4,11,22,37,52][:n];runs(*[(at[-1]-x,A,[],0) for x in at]);ok(f'whole recitation {n} is green for {want} days',gap()==[25,want,want],gap())
    runs(*[(i,A,[],0) for i in(3,2,1,0)]);ok('four days in a row only renews the week',gap()==[25,7,7],gap())
    runs((4,A,[],0),(1,A,[],0),(0,A,[],0));ok('reciting early does not push the next step back',gap()==[25,14,14],gap())
    runs((0,A,[],2));ok('two slips, then drilled, still earns the week',gap()==[25,7,7],gap())
    runs((0,A[:-2],[24,25],2));ok('before the drill it does not',gap()==[23,1,1] and g.evaluate('wholeToday(get("jude-1")).n')==2,gap())
    runs((0,A,[],3));ok('three slips in 25 verses does not',gap()==[25,1,1],gap())
    runs((0,A,[],None));ok('covering it in pieces does not',gap()==[25,1,1],gap())
    runs((20,A,[],0),(10,A,[],0),(5,A,[],9),(0,A,[],0));ok('a rough recitation starts the count over',gap()[0]==25 and g.evaluate('health(get("jude-1")).full.k')==1,gap())
    runs((3,A,[],0),(1,[1,2],[],None));ok('extra practice never shortens the time left',gap()==[25,4,4],gap())
    runs((3,A,[],0),(1,[],[5],None));ok('a later slip fades only that verse',gap()==[24,4,4],gap())
    # the same thing by hand: recite with two slips, save, drill
    runs();go('library');go('p-jude-1');g.click('[data-a=rec]:visible');g.fill('#rt',' '.join([line]*23+[line.replace('glad to ','')]+[line.replace('before ','')]));g.click('#rchk');g.wait_for_timeout(150);t=g.inner_text('#tres')
    ok('a near-perfect recitation says what to do','Save your grade. Drill the 2 weak verses today and all 25 verses will stay green for a week.' in t,t[:500])
    g.click('[data-a=weak]:visible');g.wait_for_timeout(80);ok('going straight to the drill keeps the audio grade',doc()['by']=='audio' and doc()['last'] and 'of 2' in g.inner_text('#tpos'),doc().get('by'))
    g.click('[data-a=endtest]');go('library');go('p-jude-1');ok('the drill is offered until it is done','Drill the 2 weak verses today' in g.inner_text('#day'));g.screenshot(path='/tmp/wk1.png')
    g.click('#day [data-a=weak]');g.keyboard.type(keys*2);g.wait_for_timeout(120);t=g.inner_text('#tres');ok('finishing the drill earns the week','All 25 verses will stay green for a week' in t and g.evaluate('fmt(addD(now(),4))')+' or later and that becomes 2 weeks' in t and gap()==[25,7,7],t)
    ok('the next review matches the green',g.evaluate('diff(now(),due(get("jude-1")))')==7 and '7 days gap' in g.inner_text('#phead'),g.inner_text('#phead'));g.screenshot(path='/tmp/wk2.png')
    # a typing test of the whole passage counts too
    runs();go('library');go('p-jude-1');g.click('[data-a=test]');g.keyboard.type(keys*25);g.wait_for_timeout(150);t=g.inner_text('#tres')
    ok('a whole typing test earns the week','All 25 verses will stay green for a week' in t and 'Save grade: Good' in t and gap()==[25,7,7],(t,gap()))
    g.click('#tres [data-g]');g.wait_for_timeout(100);ok('and the next review matches',g.evaluate('diff(now(),due(get("jude-1")))')==7)
    runs();go('library');go('p-jude-1');g.click('[data-a=test]');g.keyboard.type('zz'+keys[1:]+keys*24);g.wait_for_timeout(150);t=g.inner_text('#tres');ok('one slip asks for a drill','Save your grade. Drill the 1 weak verse today' in t,t)
    g.click('[data-a=weak]:visible');g.wait_for_timeout(80);ok('going straight to it keeps the typing grade',doc()['by']=='type');g.keyboard.type(keys);g.wait_for_timeout(120);ok('and then the week is earned',gap()==[25,7,7],gap())
    runs((8,A,[],0));k0=g.evaluate('health(get("jude-1")).full.k');go('library');go('p-jude-1');g.click('[data-a=test]');g.keyboard.type(('zz'+keys[1:])*5+keys*20);g.wait_for_timeout(150);ok('a rough typing test does not undo a recitation',g.evaluate('health(get("jude-1")).full.k')==k0==1 and 'green' not in g.inner_text('#tres'),g.inner_text('#tres'))
    # badges are icons
    go('progress');ok('badges are icons that explain themselves',g.locator('#arm .md').count()==6 and g.locator('#bdg .md').count()==6 and g.locator('.md svg path').count()>=12);g.click('#arm .md >> nth=3');ok('tapping one says how to earn it','Shield of faith' in g.inner_text('#arm p') and 'Hard or Again' in g.inner_text('#arm p'))
    # tapping boxes during a typing test never loses work
    runs();go('library');go('p-jude-1');g.click('[data-a=test]');pos=lambda:g.inner_text('#tpos');res=lambda:g.evaluate('({...test.res})')
    g.keyboard.type('zz'+keys[1:]+keys+keys[:4]);g.click('#grid [data-v="1"]')
    ok('tapping a finished verse keeps its result',res()=={'1':1,'2':0} and 'done' in pos() and g.locator('#grid .ok, #grid .meh').count()>=2 and '1 miss' in g.inner_text('#tmiss'),(res(),pos(),g.inner_text('#tmiss')))
    g.click('#grid [data-v="3"]');ok('a half-typed verse waits where it was',g.evaluate('test.w')==4 and 'Verse 3' in pos())
    g.click('#grid [data-v="2"]');g.keyboard.type(keys[:3]);g.click('#grid [data-v="3"]');ok('leaving a redo halfway keeps the first result',res()=={'1':1,'2':0} and g.evaluate('test.w')==4,res())
    g.click('#grid [data-v="1"]');g.keyboard.type(keys);ok('typing it again to the end replaces the result, then goes back to where I was',res()=={'1':0,'2':0} and 'Verse 3' in pos() and g.evaluate('test.w')==4,(res(),pos()))
    g.click('#grid [data-v="1"]');g.click('[data-a=endtest]');g.wait_for_timeout(80);ok('ending on a finished verse still saves it',doc()['prac'][-1]['ok']==[1,2],doc()['prac'])
    g.click('[data-a=resume]');g.click('#grid [data-v="3"]');g.keyboard.type(keys[4:]);ok('keep going still works after that','3' in res() and 'Verse 4' in pos(),(res(),pos()));g.click('[data-a=endtest]')
    # three dots: a review date and a label
    due=lambda:g.evaluate('diff(now(),due(get("jude-1")))');dots=lambda:(go('library'),g.click('[data-opt=jude-1]:visible'),g.wait_for_timeout(60))
    dots();ok('the dots open options, not the passage',g.is_visible('#opt') and 'library' in g.evaluate('location.hash') and 'Automatic (' in g.inner_text('#opw'));g.screenshot(path='/tmp/op1.png')
    g.select_option('#opw','14');g.select_option('#opl','Rooted');g.click('#optf .pri');g.wait_for_timeout(80);ok('a date and a label are saved',due()==14 and doc()['label']=='Rooted' and 'Rooted' in g.inner_text('#books'),doc())
    dots();ok('it opens with what was picked','Your date' in g.evaluate('$("opw").selectedOptions[0].text') and g.input_value('#opl')=='Rooted')
    g.select_option('#opw','own');g.fill('#opn','0');g.click('#optf .pri');ok('a number that makes no sense is not saved',g.is_visible('#opt') and due()==14)
    g.fill('#opn','6');g.select_option('#opu','7');g.select_option('#opl','Fruitful');g.screenshot(path='/tmp/op2.png');g.click('#optf .pri');g.wait_for_timeout(80);ok('custom weeks and a new mastery level',due()==42 and doc()['label']=='Fruitful' and 'Fruitful' in g.inner_text('#books'),doc())
    g.fill('#find','fruitful');g.wait_for_timeout(60);ok('mastery can be searched',g.locator('#books .t').count()==1);g.fill('#find','');g.wait_for_timeout(60);g.screenshot(path='/tmp/op3.png')
    g.click('#tundo');g.wait_for_timeout(80);ok('undo brings the old choice back',due()==14 and doc()['label']=='Rooted',doc())
    dots();ok('mastery has four choices and no custom one',[x.strip() for x in g.inner_text('#opl').split('\n') if x.strip()]==['Not set','Planted','Sprouting','Rooted','Fruitful'],g.inner_text('#opl'));g.keyboard.press('Escape');g.wait_for_timeout(60);ok('escape closes it',not g.is_visible('#opt') and due()==14)
    go('p-jude-1');ok('the passage shows both','(your date)' in g.inner_text('#phead') and 'Rooted' in g.inner_text('#phead'),g.inner_text('#phead'))
    g.evaluate('(async()=>{const c=get("jude-1");await patch(c,{...grade(c,3,"type")})})()');g.wait_for_timeout(80);ok('a graded review makes the date automatic again',not doc()['next'] and due()!=14 and doc()['label']=='Rooted',doc())
    dots();g.select_option('#opw','3');g.select_option('#opl','');g.click('#optf .pri');g.wait_for_timeout(60);dots();g.select_option('#opw','');g.click('#optf .pri');g.wait_for_timeout(60);ok('back to automatic, and no label',not doc()['next'] and not doc()['label'],doc())
    g.evaluate('patch(get("jude-1"),{status:"learning"})');g.wait_for_timeout(60);dots();ok('a passage still being learned explains why there is no date',"isn't on the schedule yet" in g.inner_text('#opt') and g.query_selector('#opw') is None);g.click('[data-optx]');g.evaluate('patch(get("jude-1"),{status:null})');g.wait_for_timeout(60)
    # pieces that add up to a grade
    go('add');g.fill('#paste','Titus 1:1-7\n'+' '.join(f'{i+1} {x}' for i,x in enumerate(W)));g.select_option('#st','review');g.click('#save');g.wait_for_timeout(150)
    ti=lambda:g.evaluate('Store.get("chapters/titus-1-1-7")');typ=lambda a,z:(g.evaluate('([a,z])=>setPick(a,z)',[a,z]),g.click('[data-a=test]'),g.keyboard.type(''.join(w[0] for x in W[a-1:z] for w in x.split())),g.wait_for_timeout(80))
    typ(1,4);t=g.inner_text('#tres');ok('part of it asks for the rest','Cover every verse today' in t and g.locator('#tres [data-g]').count()==0,t);ok('and says it is not graded yet','Not graded yet' in g.inner_text('#phead') and '0%' not in g.inner_text('#phead'))
    go('library');ok('the library agrees',g.evaluate('document.querySelector("[data-open=titus-1-1-7]").innerText').count('not graded yet')==1);go('p-titus-1-1-7')
    typ(5,7);t=g.inner_text('#tres');ok('the last piece completes the day',"all 7 verses today, word-perfect" in t and 'Save grade: Good' in t,t);g.screenshot(path='/tmp/dp1.png')
    go('library');go('p-titus-1-1-7');ok('the offer is still there later',g.is_visible('#day [data-g]') and 'recite it all aloud in one go' in g.inner_text('#day'));g.screenshot(path='/tmp/dp2.png')
    g.evaluate('(async()=>{const c=get(cur);await patch(c,{prac:[{d:now(),ok:[1,2,3,4,5],no:[6,7]}],miss:{6:1,7:2}})})()');g.wait_for_timeout(60);ok('slips count across the pieces','with 3 slips' in g.inner_text('#day') and 'Hard' in g.inner_text('#day'),g.inner_text('#day'))
    g.click('#day [data-g]');g.wait_for_timeout(100);ok('saving it starts reviews',ti()['by']=='parts' and ti()['hist'][-1]['g']==2 and 'graded in parts' in g.inner_text('#phead') and not g.is_visible('#day'),ti())
    g.evaluate('delete picks[cur];rPass()');g.click('[data-a=rec]:visible');g.fill('#rt',talk(1,2,3,4,5,6,7));g.wait_for_timeout(3200);g.click('#tres [data-g]');g.wait_for_timeout(100);ok('a full recitation the same day replaces it',ti()['by']=='audio' and len(ti()['hist'])==1 and ti()['hist'][0]['g']==4,ti())
    g.evaluate('(async()=>{const c=get(cur);await patch(c,{hist:[],last:null,s:null,by:null,prev:null,prac:[{d:addD(now(),-1),ok:[1,2,3],no:[]},{d:now(),ok:[4,5,6,7],no:[]}]})})()');g.wait_for_timeout(60);ok('different days do not add up',not g.is_visible('#day'))
    ok('fits on a phone',all((go(h),g.evaluate('document.documentElement.scrollWidth<=innerWidth'))[1] for h in('library','progress','p-jude-1')));ok('no page errors',not errs,errs)
    # an open app picks up a new version by itself
    sw=here+'/../../public/sw.js';old=open(sw).read()
    h=b.new_context().new_page();h.goto(U);h.evaluate('navigator.serviceWorker.ready.then(()=>1)');h.wait_for_timeout(500);h.reload();h.wait_for_timeout(300);h.evaluate('window.mark=1')
    try:
        open(sw,'w').write(old.replace('const VERSION="','const VERSION="t'));h.evaluate('navigator.serviceWorker.getRegistration().then(r=>r.update())');h.wait_for_timeout(1500);ok('updates apply by themselves',h.evaluate('window.mark')is None)
    finally: open(sw,'w').write(old)
    b.close()
finally: srv.kill()
sys.exit(1 if bad else 0)
