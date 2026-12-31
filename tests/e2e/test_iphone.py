"""Nothing may sit under the notch, the rounded corners, the home bar or Netlify's badge, on any iPhone, either way up."""
import os,subprocess,sys
from PIL import Image
from playwright.sync_api import sync_playwright
here=os.path.dirname(os.path.abspath(__file__));U='http://localhost:'+os.environ.get('PORT','8137')+'/'
im=Image.new('RGB',(900,600),(200,30,30));im.paste((30,30,200),(450,0,900,600));im.save('/tmp/face.jpg')
srv=subprocess.Popen(['node',here+'/server.mjs'],stdout=subprocess.PIPE,text=True,env={**os.environ,'PORT':os.environ.get('PORT','8137')});assert 'ready' in srv.stdout.readline()
# name, width, height, top, bottom, side inset when turned, bottom inset when turned
PHONES=[('SE 1',320,568,0,0,0,0),('SE 3',375,667,0,0,0,0),('X / 13 mini',375,812,47,34,47,21),('14',390,844,47,34,47,21),('15',393,852,59,34,59,21),('16 Pro',402,874,62,34,62,21),('14 Plus',428,926,47,34,47,21),('16 Pro Max',440,956,62,34,62,21)]
if os.environ.get('PHONE'):PHONES=[PHONES[int(i)] for i in os.environ['PHONE'].split(',')]
line="Oh what a day! Who has seen it? It was before noon that the parade came along and all of them were glad to watch it pass, notwithstanding everything."
CHECK="""([t,r,b,l,badge])=>{const W=innerWidth,H=innerHeight,out=[],vis=e=>{const s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none'&&e.getClientRects().length};
 const say=(why,e,q)=>out.push(why+' '+(e.id||e.className||e.tagName)+' "'+(e.innerText||e.value||'').slice(0,24).replace(/\\n/g,' ')+'" '+[q.left,q.right,q.top,q.bottom].map(Math.round));
 if(document.documentElement.scrollWidth>W)out.push('page scrolls sideways '+document.documentElement.scrollWidth);
 const fixed=e=>{for(;e;e=e.parentElement)if(getComputedStyle(e).position==='fixed')return true;return false};
 const rng=document.createRange();
 for(const e of document.querySelectorAll('body *')){if(!vis(e)||e.closest('#nl-badge-frame'))continue;
  const boxes=[];if(e.matches('button,a,input:not([type=range]),select,textarea,.vc,.t,.sync,.pick,.q'))boxes.push(e.getBoundingClientRect());
  for(const n of e.childNodes)if(n.nodeType===3&&n.textContent.trim()){rng.selectNodeContents(n);boxes.push(...rng.getClientRects())}
  for(const q of boxes){if(q.width<2)continue;if(q.left<l-.5||q.right>W-r+.5)say('side',e,q);
   if(fixed(e)&&!e.closest('#vfull,nav')&&(!e.closest('.dlg')||e.closest('.foot'))&&(q.bottom>H+.5))say('bottom',e,q);
   if(badge&&fixed(e)&&e.matches('button,a')&&q.right>W-193&&q.bottom>H-56&&q.left<W-18&&q.top<H-18&&!(e.closest('dialog[open]')&&[.1,.5,.9].every(k=>[.1,.5,.9].every(j=>e.contains(document.elementFromPoint(q.left+q.width*k,q.top+q.height*j))))))say('badge',e,q);
   if(e.closest('nav')&&getComputedStyle(e.closest('nav')).flexDirection==='row'&&q.bottom>H-b+.5)say('home bar',e,q)}
  for(const n of e.childNodes)if(n.nodeType===3&&!e.closest('textarea,#rnw'))for(const m of n.data.matchAll(/[\\p{L}\\p{N}]{2,14}/gu)){rng.setStart(n,m.index);rng.setEnd(n,m.index+m[0].length);const y=new Set([...rng.getClientRects()].filter(q=>q.width>1).map(q=>Math.round(q.top)));if(y.size>1)say('word broken in the middle: '+m[0],e,rng.getBoundingClientRect())}
  if(e.matches('.vc')){const c=e.getBoundingClientRect();for(const h of e.querySelectorAll('.hl,.pips,.hp,button'))for(const q of(h.matches('.hl')?(rng.selectNodeContents(h),[...rng.getClientRects()]):[h.getBoundingClientRect()]))if(q.left<c.left-.5||q.right>c.right+.5||q.bottom>c.bottom+.5)say('spills out of its box',h,q)}
  if(e.matches('button,.t,.pct')&&e.scrollWidth>e.clientWidth+1)say('text cut',e,e.getBoundingClientRect())}
 return [...new Set(out)].slice(0,6)}"""
bad=[];n=0
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--no-sandbox']);errs=[]
    for name,w,h,t0,b0,side,b1 in PHONES:
      for turned in(False,True):
        W,H=(h,w) if turned else(w,h);ins=dict(top=0,left=side,right=side,bottom=b1) if turned else dict(top=t0,left=0,right=0,bottom=b0)
        for badge in(True,False):
          x=b.new_context(viewport={'width':W,'height':H},is_mobile=True,has_touch=True,device_scale_factor=2,color_scheme='dark');g=x.new_page();g.on('pageerror',lambda e:errs.append(str(e)))
          x.new_cdp_session(g).send('Emulation.setSafeAreaInsetsOverride',{'insets':ins})
          if badge:g.add_init_script("if(top===window)addEventListener('DOMContentLoaded',()=>{const f=document.createElement('iframe');f.id='nl-badge-frame';f.style.cssText='position:fixed;right:18px;bottom:18px;width:175px;height:38px;border:0;z-index:99999;background:#123';document.body.append(f)})")
          g.goto(U+'#account');g.wait_for_timeout(200)
          tag=f'{name} {"turned" if turned else "upright"}{" badge" if badge else ""}'
          def look(where,shot=False):
              global n
              r=g.evaluate(CHECK,[ins['top'],ins['right'],ins['bottom'],ins['left'],badge]);n+=1
              if r:bad.append((tag,where,r));print('FAIL',tag,where,r)
              if shot or r:g.screenshot(path=f'/tmp/ip_{w}_{int(turned)}_{int(badge)}_{where.replace(" ","")}.png')
          look('account form')
          g.click('[data-ac=swap]');g.fill('#acem',f'averylongemailaddress{h}{int(turned)}{int(badge)}@examplechurch.org');g.fill('#acpw','longpassword');g.click('#acgo');g.wait_for_timeout(450);look('account')
          go=lambda k:(g.evaluate('k=>location.hash=k',k),g.wait_for_timeout(90))
          go('library');look('welcome');go('add');look('add');g.fill('#paste','1 Thessalonians 4\n'+' '.join(f'{i+1} {line}' for i in range(18)));g.wait_for_timeout(40);look('add preview');g.select_option('#st','review');g.click('#save');g.wait_for_timeout(200);look('passage saved',True)
          g.click('#pctl button:has-text("all hints")');g.wait_for_timeout(60);look('hints',True)
          for v in(1,5,6,18):
              g.evaluate('v=>document.querySelector(`#grid [data-full="${v}"]`).click()',v);g.wait_for_timeout(120);look(f'full verse {v}',v in(6,18))
              c=g.evaluate('v=>{const c=document.querySelector(`#grid [data-v="${v}"]`).parentNode.getBoundingClientRect(),p=$("vfull").getBoundingClientRect(),x=$("vfull").querySelector("button").getBoundingClientRect();return[c.top,c.bottom,p.top,x.bottom,x.right,p.height]}',v)
              if c[1]>c[2]+1 and c[1]-c[0]<c[2]:bad.append((tag,v,'panel covers the verse',c));print('FAIL',tag,v,'panel covers the verse',c)
              if c[3]>H-ins['bottom'] or c[4]>W-ins['right']:bad.append((tag,v,'close button',c));print('FAIL',tag,v,'close button',c)
              g.click('#vfull button')
          g.click('[data-a=test]');g.click('#tlet');g.keyboard.type('owad');g.wait_for_timeout(40);look('typing',True);g.keyboard.type(''.join(w[0] for w in line.split())[4:]);g.wait_for_timeout(40);look('letters',True);g.evaluate('scrollTo(0,500)');q=g.evaluate('$("tp").getBoundingClientRect().top')
          if q<ins['top']-.5:bad.append((tag,'typing test behind the clock',q));print('FAIL',tag,'typing test behind the clock',q)
          g.click('[data-a=endtest]');g.click('[data-a=rec]:visible');look('recite');g.fill('#rt',(' '+line)*3);g.wait_for_timeout(600);look('reciting');g.click('#rchk');g.wait_for_timeout(80);look('result')
          g.evaluate('document.querySelector("#pset").closest("details").open=true');look('settings');g.evaluate('''(async()=>{const c=all()[0],h=v=>vprint(vtext(c,v));await patch(c,{star:[1,18],prac:[{d:now(),ok:[1,2,3],no:[]}],err:{2:{h:h(2),n:{[now()]:3},w:{4:{[now()]:[1,2]},28:{[now()]:[2,0]}}},18:{h:h(18),n:{[now()]:2},w:{}}}})})()''');g.wait_for_timeout(80);look('trouble',True);go('progress');look('trouble on progress',True);go('random');look('random setup',True);g.click('#rngo');g.keyboard.type('owad');g.wait_for_timeout(40);look('random typing',True);g.keyboard.type('zz'+''.join(w[0] for w in line.split())[5:]);g.wait_for_timeout(80);look('random result',True);g.click('#rnstop');g.wait_for_timeout(60);look('random end');g.select_option('#rnh','say');g.click('#rngo');g.wait_for_timeout(40);look('random aloud',True);g.click('#rnstop');go('library');look('library',True)
          g.click('#books .dots');g.select_option('#opw','own');g.select_option('#opl','Sprouting');g.wait_for_timeout(60);look('options',True);q=g.evaluate('(()=>{const e=$("opt");e.scrollTo(0,1e5);const a=e.getBoundingClientRect(),b=e.querySelector(".pri").getBoundingClientRect();return[a.top,a.bottom,b.bottom]})()')
          if q[0]<ins['top'] or q[1]>H-ins['bottom'] or q[2]>q[1]:bad.append((tag,'options off screen',q));print('FAIL',tag,'options off screen',q)
          g.click('#optf .pri');g.wait_for_timeout(80);look('labelled library');go('progress');look('progress',True)
          for y in(140,333,620):
              g.evaluate('y=>scrollTo(0,y)',y);under=g.evaluate('t=>t?[.1,.3,.5,.7,.9].flatMap(x=>[.2,.6,.95].map(k=>document.elementFromPoint(innerWidth*x,t*k))).filter(e=>e&&e.id!=="clock"&&e!==document.body&&e!==document.documentElement).length:0',ins['top'])
              if under:bad.append((tag,'page shows behind the clock'));print('FAIL',tag,'page shows behind the clock',y,under)
          go('friends');g.wait_for_timeout(250);g.click('[data-fr=new]');g.fill('#frgroup','Tuesday evening small group at church');g.fill('#frname','Bartholomew Longfellow-Smith');g.click('#frf button');g.wait_for_timeout(450);look('friends',badge);g.evaluate('''()=>{Friends.fol={name:"B",code:"ABCDE12345",following:[{id:"x1",name:"Maximiliana Featherstonehaugh",ok:true,level:12,verses:240,streak:31},{id:"x2",name:"Jo",ok:false}],followers:[{id:"x3",name:"Christopher Montgomery-Smythe",ok:false},{id:"x4",name:"Alexandria Papadopoulos",ok:true}]};const m=Friends.groups[0].members;m.push({...m[0],id:"x5",me:false,name:"Bartholomew Longfellow"},{...m[0],id:"x6",me:false,name:"Jo Li"});rFriends();$("frfl").open=true}''');look('following',True);g.click('[data-fr=manage]');look('friends manage',True);g.click('.board a[href="#u-me"], .board li:has-text("(you)") a');g.wait_for_timeout(150);look('profile',True);g.click('[data-fr=edit]');look('edit profile',True);g.set_input_files('#frpic','/tmp/face.jpg');g.wait_for_selector('#pho[open]');look('photo',True);g.click('#phf .pri');g.fill('#frlv','1 Thessalonians 4:16-18');g.click('#frme .pri');g.wait_for_timeout(250);look('profile with photo',True);g.check('#hshare');g.wait_for_timeout(100);g.evaluate('scrollTo(0,1e6)');look('history',True);go('friends');g.wait_for_timeout(150);g.click('#inv summary');look('invite',True);g.click('#inv summary')
          go('add');g.click('[data-book="1 Thessalonians"]');look('container')
          # the last thing on a page can be scrolled clear of the tabs and the badge
          for k in('library','progress','account','friends'):
              go(k);k=='friends' and g.evaluate('$("inv").open=true');g.evaluate('scrollTo(0,1e6)');g.wait_for_timeout(40)
              q=g.evaluate('k=>{const e=[...document.querySelectorAll("#"+k+" button,#"+k+" a,#"+k+" p,#"+k+" textarea")].filter(x=>x.getClientRects().length&&x.checkVisibility()).pop().getBoundingClientRect(),v=document.querySelector("nav"),r=getComputedStyle(v).flexDirection==="row"?v.getBoundingClientRect().top:innerHeight;return[e.bottom,r]}',k);lim=min(q[1],H-(56 if badge else ins['bottom']))
              if q[0]>lim+1:bad.append((tag,k,'end of page hidden',q));print('FAIL',tag,k,'end of page hidden',q,lim)
          x.close()
    if errs:bad.append(errs);print('FAIL',errs[:3])
    print('ok  ' if not bad else 'FAIL',n,'screens on',len(PHONES),'iPhones, both ways up');b.close()
finally: srv.kill()
sys.exit(1 if bad else 0)
