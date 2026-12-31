
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad=n=>String(n).padStart(2,"0"),ymd=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const parse=s=>{const[y,m,d]=String(s).split("-").map(Number);return new Date(y,m-1,d)};
const now=()=>ymd(new Date()),diff=(a,b)=>Math.round((parse(b)-parse(a))/864e5),addD=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return ymd(d)};
const fmt=s=>parse(s).toLocaleDateString(undefined,{month:"short",day:"numeric"}),plural=(n,w)=>n+" "+w+(n===1?"":"s");
const GN=["","Again","Hard","Good","Easy"],GC=["","var(--s1)","var(--s2)","var(--s3)","var(--s4)"];

/* ---- data ----
   chapters/<id>: {book,ch,from?,to?,order,r0,last,s,ease,reps,lapses,hist,status?,upto?,miss?,prev?}
   verses/<id>:   the same, plus ref (single verses, graded word-perfect)
   texts/<id>:    {verses:[...],from,saved}      settings/main: {perDay}
   status: absent = in review, "learning", "paused" */
let D={chapters:{},verses:{}},T={},db=null,loaded=false,lim=2,cur=null,shown=new Set(),test=null,full=0,undo=null,tt=0,cameFrom="library",parsed=null;
const all=()=>[...Object.values(D.chapters),...Object.values(D.verses)];
const get=id=>D.chapters[id]||D.verses[id];
const bk=b=>b==="Psalms"?"Psalm":b;
const nm=c=>c.ref||bk(c.book)+" "+c.ch+(c.from?":"+c.from+(c.to>c.from?"–"+c.to:""):"");
const active=c=>!c.status;
const R=c=>c.last&&c.s?Math.pow(.9,Math.max(0,diff(c.last,now()))/span(c)):(typeof c.r0==="number"?c.r0:.5);
/* a date you picked yourself wins until the next graded review */
const due=c=>c.next?c.next:c.last&&c.s?addD(c.last,span(c)):now();
/* days to the next review. Reciting the whole passage well sets it, so the schedule and the green verses agree. */
const span=c=>{const f=health(c).full,g=(c.hist||[])[(c.hist||[]).length-1]?.g;return!f||!(g>=3)?c.s:f.last===c.last?f.gap:Math.max(c.s,diff(c.last,f.due))};
const col=r=>r<.4?GC[1]:r<.7?GC[2]:r<.85?GC[3]:GC[4];
const ungraded=c=>!c.last&&!c.status&&(c.prac||[]).length>0;
const pct=c=>ungraded(c)?`<span class="pct" style="background:#6b5c63">Not graded yet</span>`:`<span class="pct" style="background:${col(R(c))}">${Math.round(R(c)*100)}%</span>`;
const dueTxt=c=>c.status==="learning"?"learning":c.status==="paused"?"paused":due(c)<=now()?"due now":"due "+fmt(due(c));
const lastTxt=c=>!c.last?"not reviewed here yet":c.last===now()?"reviewed today":"last reviewed "+fmt(c.last);
const pos=c=>{const i=NAMES.indexOf(c.book);return(i<0?99:i)*1e6+(c.ch||0)*1e3+(c.from||0)};
const vs=id=>T[id]?.verses||[],vfrom=c=>c.from||T[c.id]?.from||1;
const nverses=c=>vs(c.id).length||(c.from?c.to-c.from+1:count(c.book,c.ch));

const BY={audio:"graded by audio",type:"graded by typing",self:"graded by hand",parts:"graded in parts"},audioToday=c=>c.by==="audio"&&c.last===now();
function grade(c0,g,by="self"){
  const t=now();let c=c0,hist=[...(c0.hist||[])];
  if(c0.prev&&c0.prev.on===t&&c0.last===t){c={...c0,...c0.prev};hist=hist.slice(0,-1)} /* changing today's grade replaces it */
  const n={ease:c.ease||2.3,lapses:c.lapses||0};
  if(!c.last||!c.s){n.s=[0,1,2,4,7][g];n.ease=[0,2.1,2.2,2.3,2.5][g];if(g===1)n.lapses++}
  else{const el=Math.max(0,diff(c.last,t)),b=el>=c.s?c.s:Math.max(1,(el+c.s)/2);let e=n.ease;
    if(g===1){n.s=1;e-=.2;n.lapses++}else if(g===2){n.s=Math.max(1,Math.round(b*1.2));e-=.15}
    else if(g===3)n.s=Math.max(2,Math.round(b*e));else{n.s=Math.max(3,Math.round(b*e*1.3));e+=.15}
    n.ease=Math.round(Math.min(3,Math.max(1.3,e))*100)/100}
  n.s=Math.min(180,n.s);n.last=t;n.reps=(c.reps||0)+1;n.hist=[...hist,{d:t,g,by}].slice(-1500);n.status=null;n.next=null;n.by=by;
  n.prev={on:t,last:c.last||null,s:c.s||null,ease:c.ease||2.3,reps:c.reps||0,lapses:c.lapses||0,by:c.by||null,status:c.status||null,next:c.next||null};return n;
}
const regradable=c=>c.last===now()&&c.prev?.on===now();
const gb=c=>`<div class="g">${[1,2,3,4].map(g=>`<button type="button" data-g="${g}" data-id="${esc(c.id)}">${GN[g]}<span>${plural(span({...c,...grade(c,g)}),"day")}</span></button>`).join("")}</div>`;

/* ---- saving ---- */
const strip=c=>{const{id,coll,...o}=c;return o};
function toast(m,u,label="Undo"){undo=u||null;$("tmsg").textContent=m;$("tundo").textContent=label;$("tundo").hidden=!u;$("toast").hidden=false;clearTimeout(tt);tt=setTimeout(()=>{$("toast").hidden=true},u?9000:5000)}
async function patch(c,f,msg,noUndo){
  if(!db||!loaded){toast("Not connected yet. Try again in a moment.");return false}
  const old=c;D[c.coll][c.id]={...c,...f};render();
  try{await db.doc(c.coll+"/"+c.id).update(f);if(msg)toast(msg,noUndo?null:async()=>{D[old.coll][old.id]=old;render();await db.doc(old.coll+"/"+old.id).set(strip(old))});return true}
  catch(e){D[old.coll][old.id]=old;render();toast("Couldn't save. Check your connection and try again.");return false}
}
async function remove(c){
  if(!db)return;const tx=T[c.id];delete D[c.coll][c.id];go("library");
  try{await db.doc(c.coll+"/"+c.id).delete();const sid=slug(c.book,c.ch),stay=tx&&!c.from&&bookOf(c.book); /* a New Testament chapter keeps its text in its container */
    if(stay&&sid!==c.id)await db.doc("texts/"+sid).set({...tx});if(tx&&!(stay&&sid===c.id))await db.doc("texts/"+c.id).delete();
    toast(stay?`Removed ${nm(c)}. Its text is still in My New Testament.`:`Removed ${nm(c)}.`,async()=>{await db.doc(c.coll+"/"+c.id).set(strip(c));if(tx)await db.doc("texts/"+c.id).set({...tx})})}
  catch(e){D[c.coll][c.id]=c;render();toast("Couldn't remove it. Try again.")}
}

/* ---- points: worked out from the review history, so undo and regrades stay right ---- */
/* people in the Bible’s story, in rough order. A road to walk, not a ranking of them. */
const RANKS=[["Abraham", "set out because God spoke", "Genesis 12:1-4"], ["Moses", "wrote down all the Lord's words", "Exodus 24:4"], ["Joshua", "was told to meditate on the Law day and night", "Joshua 1:8"], ["Deborah", "spoke God's word as prophet and judge", "Judges 4:4-6"], ["Samuel", "learned to listen when God called", "1 Samuel 3:10"], ["David", "sang that God's words are sweeter than honey", "Psalm 19:10"], ["Elijah", "heard God in a quiet voice", "1 Kings 19:12"], ["Isaiah", "said God's word stands forever", "Isaiah 40:8"], ["Jeremiah", "found God's words and took joy in them", "Jeremiah 15:16"], ["Ezekiel", "ate the scroll, and it was sweet", "Ezekiel 3:3"], ["Daniel", "searched the Scriptures for understanding", "Daniel 9:2"], ["Ezra", "set his heart to study, practice and teach", "Ezra 7:10"], ["Mary", "treasured what she heard in her heart", "Luke 2:19"], ["Peter", "knew who had the words of eternal life", "John 6:68"], ["Paul", "asked for the parchments, even in prison", "2 Timothy 4:13"], ["Timothy", "knew the Scriptures from childhood", "2 Timothy 3:15"], ["John", "was told to write what he saw in a book", "Revelation 1:11"]];
const pts=(c,x)=>Math.round(nverses(c)*[0,1,1,2,3][x.g]*(x.by==="audio"?1.5:1));
/* ---- verse by verse practice ----
   prac: one entry a day, {d, ok:[verses word-perfect], no:[verses with a slip], all?}. The latest try at a verse that day wins.
   all: the fewest slips in any recitation of the whole passage that day. */
function note(c,ok,no,all=null){const t=now(),old=c.prac||[],o=old.find(x=>x.d===t)||{ok:[],no:[]},did=new Set([...ok,...no]),mix=(a,b)=>[...a.filter(v=>!did.has(v)),...b].sort((x,y)=>x-y);
  const run=all??o.all;return[...old.filter(x=>x.d!==t),{d:t,ok:mix(o.ok,ok),no:mix(o.no,no),...(run!=null?{all:run}:{})}].slice(-365)}
/* each verse has its own timer. Word-perfect on 1, 2, 3, 4 or 5+ different days keeps it fresh for this many days.
   A slip starts it over. Worked out from prac and hist, so nothing extra is stored. */
const FRESH=[1,3,7,14,30],vmemo=new WeakMap();
/* Reciting the whole passage aloud keeps every verse green for longer: these many days for the 1st, 2nd, 3rd and 4th+ day it's done.
   Moving up a step takes at least half the green time since the last step, so reciting day after day only renews the same step.
   A couple of slips are fine once those verses are drilled right the same day. A rough recitation starts the count over. */
const WHOLE=[7,14,21,30],SPAN={7:"a week",14:"2 weeks",21:"3 weeks",30:"a month"};
const stepOn=f=>addD(f.since,Math.ceil(f.gap/2)); /* the first day the next step can be earned */
const nearly=(c,m)=>m===0||m<=Math.max(2,nreal(c)/10)&&suggest(c,m,nreal(c))>=3;
function health(c){ /* Map of verse -> {n: days right, last, due, left: 1 to 0} */
  const f=vfrom(c),n=nverses(c),t=now(),k=n+t+f,m=vmemo.get(c);if(m?.k===k)return m.h;
  const days={},last=(c.hist||[]).length-1;
  (c.hist||[]).forEach((x,i)=>{if(x.g===2)return;const e=days[x.d]={ok:[],no:[]};for(let v=f;v<f+n;v++)if(!gap(c,v))(x.g>=3&&!(i===last&&c.miss?.[v])?e.ok:e.no).push(v)});
  for(const x of c.prac||[]){const e=days[x.d]||{ok:[],no:[]},did=new Set([...x.ok,...x.no]);days[x.d]={ok:[...e.ok.filter(v=>!did.has(v)),...x.ok],no:[...e.no.filter(v=>!did.has(v)),...x.no]}}
  const run={};for(const x of c.hist||[])if(x.by==="audio")run[x.d]=x.g===4?0:x.g<3?999:null;for(const x of c.prac||[])if(x.all!=null)run[x.d]=x.all; /* whole recitations */
  const h=new Map(),V=[];for(let v=f;v<f+n;v++)if(!gap(c,v))V.push(v);let runs=0;h.full=null;
  for(const d of Object.keys(days).sort()){for(const v of days[d].no)h.delete(v);
    const r=run[d],ok=new Set(days[d].ok);let whole=0,early=false;if(r!=null){if(!nearly(c,r)){runs=0;h.full=null}else if(V.length&&V.every(v=>ok.has(v))){const p=h.full,up=!p||d>=stepOn(p);early=!up;if(up)runs++;whole=WHOLE[Math.min(runs,4)-1];h.full={k:runs,since:up?d:p.since,last:d,gap:whole,due:addD(d,whole)}}}
    for(const v of ok)if(v>=f&&v<f+n){const o=h.get(v),e=(o?.n||0)+1,up=o&&early?o.up:(o?.up||0)+1,to=addD(d,Math.max(whole,FRESH[Math.min(up,5)-1]));h.set(v,{n:e,up,last:d,due:o&&o.due>to?o.due:to})}}
  for(const o of h.values())o.left=Math.max(0,Math.min(1,diff(t,o.due)/Math.max(1,diff(o.last,o.due))));
  vmemo.set(c,{k,h});return h;
}
/* verses a translation leaves out are blank, and never count for or against anyone */
const gap=(c,v)=>{const t=vs(c.id);return t.length>0&&!t[v-vfrom(c)]},nreal=c=>vs(c.id).filter(Boolean).length||nverses(c);
/* what today's run through the whole passage has earned, or what's left to earn it */
function wholeToday(c){
  const x=(c?.prac||[]).find(p=>p.d===now()),f=c&&health(c).full,every=c&&nreal(c)===1?"This verse":`All ${c?nreal(c):0} verses`;
  if(f?.last===now())return{done:true,t:`${every} will stay green for ${SPAN[f.gap]}, until ${fmt(f.due)}.${f.gap<30?` Do it all well on ${fmt(stepOn(f))} or later and that becomes ${SPAN[WHOLE[Math.min(f.k,3)]]}.`:""}`};
  if(!x||x.all==null||!x.no.length||!nearly(c,x.all))return null;
  const k=!f?1:now()>=stepOn(f)?f.k+1:f.k;return{done:false,n:x.no.length,t:`Drill the ${plural(x.no.length,"weak verse")} today and ${every[0].toLowerCase()+every.slice(1)} will stay green for ${SPAN[WHOLE[Math.min(k,4)-1]]}.`};
}
const known=c=>new Set(health(c).keys());
const stale=c=>[...health(c)].filter(([,o])=>o.left<=0).map(([v])=>v).sort((a,b)=>a-b);
const vbar=c=>{const n=nreal(c),o=stale(c).length,k=health(c).size-o;return`<i style="width:${k/n*100}%"></i><i class="old" style="width:${o/n*100}%"></i>`};
/* what each day earned: a graded review, or a point per word-perfect verse on days without one */
const log=c=>{const g=new Set((c.hist||[]).map(x=>x.d));return[...(c.hist||[]).map(x=>({d:x.d,p:pts(c,x),x})),...(c.prac||[]).filter(x=>!g.has(x.d)&&x.ok.length+x.no.length).map(x=>({d:x.d,p:x.ok.length}))]};
const need=l=>50*l*(l-1); /* points needed to reach level l */
function stats(){
  const it=all(),wk=addD(now(),-6);let xp=0,week=0,reviews=0,perfect=0,audio=0,big=false;const days=new Set();
  for(const c of it)for(const{d,p,x}of log(c)){xp+=p;days.add(d);if(d>=wk)week+=p;if(!x)continue;reviews++;if(x.g===4)perfect++;if(x.by==="audio")audio++;if(x.g===4&&nverses(c)>=20)big=true}
  const level=levelOf(xp);
  const ds=[...days].sort();let best=0,run=0,pv=null,rest=null;for(const d of ds){const n=pv?diff(pv,d):0;if(n===1)run++;else if(n===2&&(!rest||diff(rest,d)>=7)){run++;rest=d}else{run=1;rest=null}best=Math.max(best,run);pv=d}
  const away=pv?diff(pv,now()):99,cur=away<=1||away===2&&(!rest||diff(rest,now())>=7)?run:0;
  const clean=it.some(c=>(c.hist||[]).some(x=>x.g===4)),back=it.some(c=>{let low=false;return(c.hist||[]).some(x=>{if(x.g<3)low=true;return low&&x.g>=3})});
  const solid=c=>!c.status&&(c.hist||[]).length&&c.hist[c.hist.length-1].g>=3,known=it.filter(solid),verses=known.reduce((s,c)=>s+nverses(c),0);
  const ch={};known.forEach(c=>{if(!c.from)(ch[c.book]=ch[c.book]||new Set()).add(c.ch)});const books=Object.keys(ch).filter(b=>ch[b].size===BOOKS.find(x=>x[0]===b)?.[1].length);
  return{xp,week,reviews,perfect,audio,big,best,cur,clean,back,days:days.size,level,verses,books,known:it.reduce((s,c)=>s+health(c).size,0),rank:rankOf(level)};
}
const levelOf=xp=>{let l=1;while(xp>=need(l+1))l++;return l},rankOf=l=>RANKS[Math.min(l,RANKS.length)-1];
/* Armor, then milestones. Friends' badges are shared as a number with one bit for each, in this order, so only ever add to the end. */
const badges=S=>[[["Belt of truth","Earn an Easy grade by reciting aloud",S.clean],["Breastplate of righteousness","Keep a 7-day streak",S.best>=7],["Shoes of readiness","Do 10 audio reviews",S.audio>=10],["Shield of faith","Bring a passage back from Hard or Again to Good",S.back],["Helmet of salvation","Know 100 verses at Good or better",S.verses>=100],["Sword of the Spirit",S.books.length?S.books.join(", "):"Know every chapter of a book",S.books.length>0]],
  [["Manna","Review 3 days in a row (Exodus 16:4)",S.best>=3],["Not a word fell","Earn Easy on 20 verses or more (1 Samuel 3:19)",S.big],["Berean","Review on 30 different days (Acts 17:11)",S.days>=30],["Forty days","Keep a 40-day streak (Exodus 24:18)",S.best>=40],["From the housetops","Do 50 audio reviews (Matthew 10:27)",S.audio>=50],["Stored in the heart","Know 500 verses at Good or better (Psalm 119:11)",S.verses>=500]]];
let badgesFor="";
const figs=l=>l.map(([n,t])=>`<div><b>${n}</b><span class="mute">${t}</span></div>`).join("");
const lvl=s=>{const a=need(s.level),b=need(s.level+1);return`<div class="row sp"><b>Level ${s.level}: ${s.rank[0]}</b><span class="sm mute">${s.xp-a} of ${b-a} points to level ${s.level+1}</span></div><div class="xpb" role="img" aria-label="${Math.round((s.xp-a)/(b-a)*100)}% of the way to level ${s.level+1}"><i style="width:${(s.xp-a)/(b-a)*100}%"></i></div><span class="sm mute">${s.rank[0]} ${s.rank[1]} (${s.rank[2]}).</span>`};
/* ---- today ----
   Hidden while its design is worked out. Set TODAY_TAB to true and add its link to the nav to bring it back. */
const TODAY_TAB=false,HOME=TODAY_TAB?"today":"library";
function rToday(){
  const t=now(),it=all().filter(active);$("lim").value=String(lim);
  const d=it.filter(c=>due(c)<=t&&c.last!==t).sort((a,b)=>R(a)-R(b)||(a.order??999)-(b.order??999)),done=it.filter(c=>c.last===t).length;
  const q=d.slice(0,Math.max(0,lim-done)),L=all().filter(c=>c.status==="learning").sort((a,b)=>pos(a)-pos(b));
  const next=it.filter(c=>due(c)>t).sort((a,b)=>due(a)<due(b)?-1:1).slice(0,5);
  if(!loaded)return;
  $("lvt").innerHTML=all().length?lvl(stats()):"";
  if(!all().length){$("sum").textContent="Memorize Scripture and keep it.";$("learn").innerHTML=$("soon").innerHTML="";
    $("queue").innerHTML=welcome();return}
  $("sum").textContent=!it.length?"Nothing in review yet.":[q.length?plural(q.length,"passage")+" to recite":"Done for today",done?done+" reviewed":"",d.length>q.length?d.length-q.length+" more waiting":""].filter(Boolean).join(" · ");
  $("queue").innerHTML=q.length?q.map(c=>`<article class="q"><div class="row sp"><h2>${esc(nm(c))}</h2>${pct(c)}</div><small>${lastTxt(c)}${vs(c.id).length?"":" · no text yet"}</small><button type="button" class="pri" data-open="${esc(c.id)}">Practice</button></article>`).join("")
    :`<div class="done"><b>${done?"Today’s manna is gathered.":it.length?"Nothing due today.":"Start your library."}</b>${d.length?`${d.length} more waiting. Raise the daily number to keep going.`:it.length?"":"Add a passage and it will show up here."}</div>`;
  const li=(c,r)=>`<button type="button" class="li" data-open="${esc(c.id)}"><b>${esc(nm(c))}</b><span class="mute sm">${r}</span></button>`;
  $("learn").innerHTML=L.length?`<h2>Learning now</h2>${L.map(c=>li(c,`${c.upto?c.upto-vfrom(c)+1:0} of ${plural(nverses(c),"verse")}`)).join("")}`:"";
  $("soon").innerHTML=next.length?`<h2>Coming up</h2>${next.map(c=>li(c,fmt(due(c)))).join("")}`:"";
}
/* ---- library ---- */
const tile=(c,l)=>`<div class="tw"><button type="button" class="t${c.status?" off":""}" data-open="${esc(c.id)}"${c.status?"":` style="background:${ungraded(c)?"#6b5c63":col(R(c))}"`}><b>${esc(l)}</b><span>${c.status?dueTxt(c):ungraded(c)?"not graded yet"+(c.next?" · "+dueTxt(c):""):Math.round(R(c)*100)+"% · "+dueTxt(c)}</span>${known(c).size&&(ungraded(c)||known(c).size<nreal(c))?`<span>${known(c).size} of ${plural(nreal(c),"verse")}</span><i class="tb">${vbar(c)}</i>`:""}${stale(c).length?`<span>${stale(c).length} to refresh</span>`:""}${vs(c.id).length?"":"<span>Add text</span>"}${c.label?`<span class="lab">${esc(c.label)}</span>`:""}</button><button type="button" class="dots" data-opt="${esc(c.id)}" aria-label="Options for ${esc(nm(c))}"><svg viewBox="0 0 4 18" width="4" height="18" aria-hidden="true"><circle cx="2" cy="2" r="2"/><circle cx="2" cy="9" r="2"/><circle cx="2" cy="16" r="2"/></svg></button></div>`;
const welcome=()=>`<article class="q wel"><h2>Welcome</h2><ol><li>Paste a book of the New Testament once, or any passage you like, and pick the chapters you want to learn.</li><li>Learn it with first-letter hints, then recite it aloud or type it to get a grade.</li><li>Come back when a passage is due. The better you know it, the longer the wait.</li></ol><a href="#add"><button type="button" class="pri">Add your first passage</button></a><small>${Account.on?`Used this before? <a href="#account">Sign in</a> to bring your library here.`:"Your library is private and saved on this device. Have a backup? Load it at the bottom of Progress."}</small></article>`;
function rLib(){
  const none=loaded&&!all().length;$("lvl").innerHTML=loaded&&!none?lvl(stats()):"";$("wel").innerHTML=none?welcome():"";$("libtools").hidden=$("rndgo").hidden=none;document.querySelector("#library .lg").hidden=none;if(none){$("books").innerHTML="";return}
  if(!loaded){$("books").innerHTML=`<div class="empty">Loading…</div>`;return}
  const f=$("find").value.trim().toLowerCase(),it=all().filter(c=>!f||(nm(c)+" "+c.book+" "+(c.label||"")).toLowerCase().includes(f));
  if(!it.length){$("books").innerHTML=`<div class="empty">${f?"Nothing matches that.":"Your library is empty. Add your first passage."}</div>`;return}
  if($("sort").value==="due"){const t=now(),g=[["Due now",c=>active(c)&&due(c)<=t],["Coming up",c=>active(c)&&due(c)>t],["Still learning",c=>c.status==="learning"],["Paused",c=>c.status==="paused"]];
    $("books").innerHTML=g.map(([h,fn],i)=>{const a=it.filter(fn).sort((a,b)=>i===1?(due(a)<due(b)?-1:1):R(a)-R(b)||pos(a)-pos(b));return a.length?`<section><div class="row sp"><h2>${h}</h2><span class="mute sm">${plural(a.length,"passage")}</span></div><div class="tiles">${a.map(c=>tile(c,nm(c))).join("")}</div></section>`:""}).join("");return}
  if($("sort").value==="weak"){$("books").innerHTML=`<div class="tiles" style="margin:0">${it.sort((a,b)=>!!a.status-!!b.status||R(a)-R(b)).map(c=>tile(c,nm(c))).join("")}</div>`;return}
  const by={};it.filter(c=>c.coll==="chapters").sort((a,b)=>pos(a)-pos(b)).forEach(c=>(by[c.book]=by[c.book]||[]).push(c));
  const v=it.filter(c=>c.coll==="verses").sort((a,b)=>pos(a)-pos(b)),avg=a=>{const x=a.filter(active);return x.length?Math.round(x.reduce((s,c)=>s+R(c),0)/x.length*100)+"% average":""};
  const sec=(h,a,l)=>`<section><div class="row sp"><h2>${esc(h)}</h2><span class="mute sm">${avg(a)}</span></div><div class="tiles">${a.map(c=>tile(c,l(c))).join("")}</div></section>`;
  $("books").innerHTML=Object.keys(by).map(b=>sec(b,by[b],c=>c.from?c.ch+":"+c.from+"–"+c.to:"Chapter "+c.ch)).join("")+(v.length?sec("Single verses",v,nm):"");
}
/* ---- the three dots: pick the next review date, and how well you feel you know it ---- */
const MASTERY=["Planted","Sprouting","Rooted","Fruitful"],WHEN=[[1,"Tomorrow"],[3,"In 3 days"],[7,"In 1 week"],[14,"In 2 weeks"],[21,"In 3 weeks"],[30,"In 1 month"]];
let optId=null;
function openOpt(id){
  const c=get(id),auto=due({...c,next:null}),day=d=>d<=now()?"due now":fmt(d),o=(v,t,s)=>`<option value="${esc(v)}"${s?" selected":""}>${esc(t)}</option>`;optId=id;
  $("opt").innerHTML=`<form id="optf"><h2>${esc(nm(c))}</h2>`+(c.status?`<p class="sm mute">${c.status==="paused"?"Reviews are paused, so there's no next date to set.":"You're still learning this, so it isn't on the schedule yet. Grade it once and you can set a date."}</p>`
    :`<label class="f">Next review<select id="opw">${o("","Automatic ("+day(auto)+")",!c.next)}${c.next?o("keep","Your date ("+day(c.next)+")",true):""}${WHEN.map(([n,t])=>o(n,t)).join("")}${o("own","Custom…")}</select></label>
    <div class="row" id="opc" hidden><label class="f">How many<input id="opn" type="number" inputmode="numeric" min="1" max="365" value="10"></label><label class="f">Unit<select id="opu"><option value="1">Days</option><option value="7">Weeks</option></select></label></div><p id="opt1" class="sm mute" role="status"></p>`)
    +`<label class="f">Mastery<select id="opl">${o("","Not set",!c.label)}${MASTERY.map(l=>o(l,l,l===c.label)).join("")}</select></label>
    <div class="row foot"><button class="pri">Save</button><button type="button" data-optx>Cancel</button></div></form>`;
  optSay();$("opt").showModal();
}
/* the date picked in the form: a day, null for automatic, or undefined if the number isn't usable */
function optDate(){const w=$("opw")?.value,n=+$("opn")?.value*+$("opu")?.value;return w===""?null:w==="keep"?get(optId).next:w==="own"?(Number.isInteger(n)&&n>=1&&n<=365?addD(now(),n):undefined):addD(now(),+w)}
function optSay(){
  if($("opw")){$("opc").hidden=$("opw").value!=="own";$("opn").max=$("opu").value==="7"?52:365;const d=optDate();
    $("opt1").textContent=d===undefined?"Pick up to 365 days or 52 weeks.":d===null?"The app sets the date from how your reviews go.":`Due ${parse(d).toLocaleDateString([],{weekday:"long",month:"short",day:"numeric",year:"numeric"})}. After that review, the date is automatic again.`}
}
$("opt").addEventListener("input",optSay);
$("opt").addEventListener("change",e=>{optSay();if(e.target.value==="own")$("opn").focus()});
$("opt").addEventListener("click",e=>{if(e.target===$("opt")||e.target.closest("[data-optx]"))$("opt").close()});
$("opt").addEventListener("close",()=>document.querySelector(`main:not([hidden]) [data-opt="${optId}"]`)?.focus({preventScroll:true}));
$("opt").addEventListener("submit",e=>{
  e.preventDefault();const c=get(optId),d=$("opw")?optDate():c?.next||null;if(!c){$("opt").close();return}if(d===undefined){$("opn").focus();return}
  const label=$("opl").value;$("opt").close();
  if(d!==(c.next||null)||label!==(c.label||""))patch(c,{next:d,label},d&&d!==c.next?`${nm(c)} is due ${fmt(d)}.`:"Saved.");
});
/* ---- add ---- */
const same=p=>all().find(c=>c.book===p.book&&c.ch===p.ch&&(p.whole?!c.from:c.from===p.from&&c.to===p.to));
const pnm=p=>nm({book:p.book,ch:p.ch,...(p.whole?{}:{from:p.from,to:p.to})});
function rPrev(){
  const raw=$("paste").value;parsed=null;$("save").disabled=true;
  if(!raw.trim()){$("prev").innerHTML="";return}
  const r=parsePaste(raw,$("ref").value.trim());
  if(!r.pas.length){$("prev").innerHTML=`<p class="warn">${r.badRef?"I don't recognize that reference. Try something like Romans 8 or John 3:16.":r.need?"Add a reference below the text, such as Romans 8.":"I couldn't find verse numbers in this. Copy it again with verse numbers on."}</p>`;return}
  parsed=r.pas;const nu=r.pas.filter(p=>!same(p)).length;
  $("save").disabled=false;$("save").textContent=nu===0?"Save text":r.pas.length>1?`Save ${r.pas.length} passages`:"Add to library";
  $("prev").innerHTML=r.pas.map(p=>{const n=p.verses.length,ex=same(p),om=p.verses.filter(v=>!v).length,off=p.whole&&n!==p.n;
    return`<details class="pv"${r.pas.length===1?" open":""}><summary><b>${esc(pnm(p))}</b> <span class="sm mute">${plural(n,"verse")}${ex?" · already in your library, progress is kept":""}</span>${off?`<div class="warn sm">This chapter usually has ${p.n} verses. Check that nothing was cut off or merged.</div>`:""}${om?`<div class="warn sm">${plural(om,"verse")} missing from the numbering. Some translations leave a verse out.</div>`:""}</summary><ol>${p.verses.map((v,i)=>`<li><b>${p.from+i}</b> ${esc(v)}</li>`).join("")}</ol></details>`}).join("")
    +(r.need?`<p class="warn sm">Some text has no reference, so it won't be saved.</p>`:"")+(r.removed.length?`<p class="sm mute">Left out as headings: ${r.removed.map(esc).join("; ")}</p>`:"");
}
async function save(e){
  e.preventDefault();if(!parsed)return;if(!db||!loaded){toast("Not connected yet. Try again in a moment.");return}
  const ps=parsed,tr="";$("save").disabled=true;
  try{const{ids}=await addPassages(ps,$("st").value,tr);$("paste").value="";$("ref").value="";rPrev();
    toast(ps.length===1?`Saved ${pnm(ps[0])}.`:`Saved ${ps.length} passages.`);if(ps.length===1)open(ids[0]);else go("library")}
  catch(x){rPrev();const ok=x.ids?.length;toast(ok?`Saved ${ok} of ${ps.length}. Try again for the rest.`:"Couldn't save. Check your connection and try again.")}
}
function editText(c){
  $("ref").value=nm(c).replace("–","-");$("paste").value=vs(c.id).map((v,i)=>v?(vfrom(c)+i)+" "+v:"").filter(Boolean).join("\n");catBook="";go("add");rPrev();$("paste").focus();
}
/* ---- passage ---- */
const toks=v=>String(v).replace(/[—–]/g," $& ").split(/\s+/).filter(Boolean),key=w=>(w.match(/[\p{L}\p{N}]/u)||[""])[0].normalize("NFD")[0]?.toLowerCase()||"";
const fl=v=>toks(v).map(w=>{const m=w.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}])?.*?([^\p{L}\p{N}]*)$/u);return m[2]?m[1]+m[2]+m[3]:w}).join(" ").replace(/ ([—–])/g,"\u2060$1");
function open(id){cameFrom=location.hash.startsWith("#p-")?cameFrom:location.hash.slice(1)||HOME;if(cameFrom==="add")cameFrom="library";go("p-"+id)}
function rPass(){
  const c=get(cur);if(!c){if(loaded)$("phead").innerHTML=`<div class="empty">This passage isn't in your library.</div>`;return}
  const L=c.status==="learning",tx=vs(c.id);
  $("phead").innerHTML=`<div class="row sp"><h1>${esc(nm(c))}</h1>${c.status?`<span class="pct" style="background:#6b5c63">${L?"Learning":"Paused"}</span>`:pct(c)}</div><p class="sm mute">${T[cur]?.tr==="ESV"?`<a href="https://www.esv.org" target="_blank" rel="noopener">ESV</a> · `:""}${[lastTxt(c),c.last&&BY[c.by],c.status?"":dueTxt(c)+(c.next?" (your date)":""),c.label&&esc(c.label),c.s?plural(span(c),"day")+" gap":"",plural(c.reps||0,"review")].filter(Boolean).join(" · ")}</p>${known(c).size?`<div class="lv"><div class="xpb">${vbar(c)}</div><span class="sm">${known(c).size} of ${plural(nreal(c),"verse")} word-perfect. ${stale(c).length?`${stale(c).length===1?"1 needs":stale(c).length+" need"} a refresh.`:`Next refresh ${fmt([...health(c).values()].reduce((m,o)=>o.due<m?o.due:m,"9999-12-31"))}.`}</span></div>`:""}${(c.hist||[]).length?`<div class="hist sm mute" aria-label="Grade history">${c.hist.slice(-30).map(h=>`<i title="${esc(fmt(h.d))}: ${GN[h.g]||""}" style="background:${GC[h.g]||"#999"}"></i>`).join("")}</div>`:""}`;
  const weak=Object.keys(c.miss||{}).length;
  $("pctl").innerHTML=!tx.length?`<div class="empty" style="flex:1 1 100%;display:grid;gap:12px;justify-items:start">Paste the text once to turn on hints and the typing test.<button type="button" class="pri" data-a="edit">Add text</button></div>`
    :test?"":rec?pickBar(c):pickBar(c)+`<button type="button" class="pri" data-a="rec">Recite aloud</button><button type="button" data-a="test">Typing test</button>${stale(c).length?`<button type="button" data-a="stale">Refresh ${plural(stale(c).length,"verse")}</button>`:""}${weak?`<button type="button" data-a="weak">Drill ${plural(weak,"weak verse")}</button>`:""}${starred(c).length?`<button type="button" data-a="star">Practice ${starred(c).length} starred</button>`:""}<button type="button" data-a="hints">${shown.size?"Hide hints":"Show all hints"}</button>`;
  $("pgrade").innerHTML=test||rec?"":tx.length?`<p class="sm mute">Recite the whole passage aloud for the grade that counts most. The typing test, or covering every verse in one day, can grade it up to Good.</p>`:`<h2>Grade it by hand</h2>${gb(c)}`;
  $("pset").innerHTML=(L&&tx.length?`<label class="sm">Learned through verse <select id="upto"><option value="0">none</option>${tx.map((_,i)=>`<option${c.upto===vfrom(c)+i?" selected":""}>${vfrom(c)+i}</option>`).join("")}</select></label>`:"")
    +`${tx.length?`<button type="button" data-a="edit">Edit text</button>`:""}<button type="button" data-opt="${esc(c.id)}">Next review and mastery</button><button type="button" data-a="st-learning"${L?" hidden":""}>Move to learning</button><button type="button" data-a="st-paused"${c.status==="paused"?" hidden":""}>Pause reviews</button><button type="button" data-a="st-"${c.status?"":" hidden"}>Put in review</button>${regradable(c)?`<button type="button" data-a="ungrade">Undo today's grade</button>`:""}<button type="button" data-a="del">Remove</button>${tx.length?`<div style="flex:1 1 100%;display:grid;gap:8px"><b class="sm">Grade by hand</b>${gb(c)}</div>`:""}`;
  const tr=test||rec?[]:trouble(c);$("ptrb").innerHTML=tr.length?`<details class="more" open><summary>Trouble spots (${tr.length})</summary><p class="sm mute">What has gone wrong more than once in the past ${TSHOW} days, first tries included.</p>${tr.slice(0,8).map(x=>troubleRow(x)).join("")}<div class="row"><button type="button" data-a="trouble">Drill ${tr.length===1?"this verse":`these ${tr.length} verses`}</button><button type="button" class="lnk" data-a="errclear">Clear</button></div></details>`:"";
  rDay();showPick();rGrid();rFull();$("key").hidden=!health(c).size;
}
function rGrid(){
  const c=get(cur);if(!c)return;const tx=vs(cur),f=vfrom(c),kn=health(c),rg=range(c);
  const stars=new Set(c.star||[]);$("grid").innerHTML=Array.from({length:nverses(c)},(_,i)=>{const v=f+i,t=tx[i],m=test?test.res[v]:null,on=t&&(shown.has(v)&&!test);
    const off=!test&&(v<rg.a||v>rg.b),cls=(off?" out":"")+(test||rec?(m!=null?(m===0?" ok":m<3?" meh":" bad"):"")+(test?.v===v?" cur":""):c.miss?.[v]?(c.miss[v]<3?" meh":" bad"):kn.has(v)?(kn.get(v).left>0?" ok":" ok old"):""),hv=kn.get(v),lv=hv?Math.min(hv.n,5):0;
    return`<div class="vc${on?" on":""}${cls}"><button type="button" class="hit" data-v="${v}" aria-label="Verse ${v}${hv?`, level ${lv} of 5, ${hv.left>0?"fresh until "+fmt(hv.due):"needs a refresh"}`:""}${on?", hide hint":""}">${v}</button>${hv?`<span class="pips" aria-hidden="true">${[1,2,3,4,5].map(x=>`<i${x<=lv?` class="f"`:""}></i>`).join("")}</span><span class="hp${hv.left<=.34?" low":""}" aria-hidden="true"><i style="width:${Math.max(hv.left,0)*100}%"></i></span>`:""}${on?`<span class="hl">${esc(fl(t))}</span>`:""}${test&&letters&&t?`<span class="hl" data-let="${v}">${lettersOn(v)}</span>`:""}${stars.has(v)?`<span class="vst" aria-label="starred">★</span>`:""}${t?`<button type="button" class="fw" data-full="${v}" aria-label="Show all of verse ${v}">Full</button>`:""}</div>`}).join("");
}
function rFull(tap){const c=get(cur),t=c&&full?vs(cur)[full-vfrom(c)]:"";$("vfull").hidden=!t;const hv=t&&health(c).get(full);$("vfull").innerHTML=t?`<button type="button" data-full="0">Close</button>${starBtn(c,full)}<b>${full}</b> ${esc(t)}<br>${hv?`<span class="sm">Word-perfect on ${plural(hv.n,"day")}, last ${hv.last===now()?"today":"on "+fmt(hv.last)}. ${hv.left>0?"Fresh until "+fmt(hv.due):"Ready for a refresh"}.</span><br>`:""}`:""
  /* keep the verse you tapped above the panel */
  const p=$("passage");p.style.paddingBottom=t?$("vfull").offsetHeight+"px":"";if(t&&tap){$("toast").hidden=true;const q=document.querySelector(`#grid [data-v="${full}"]`)?.parentNode?.getBoundingClientRect(),top=innerHeight-$("vfull").offsetHeight;if(q&&q.bottom>top-8)scrollBy({top:Math.min(q.bottom-top+8,q.top-8-parseFloat(getComputedStyle(p).paddingTop))})}
}
/* ---- which verses to practice: all of them unless some are picked ---- */
const picks={};
function range(c){const f=vfrom(c),l=f+nverses(c)-1,p=picks[c.id]||{a:f,b:c.status==="learning"&&c.upto?c.upto:l},a=Math.min(Math.max(p.a,f),l);return{a,b:Math.min(Math.max(p.b,a),l)}}
const whole=c=>{const{a,b}=range(c),f=vfrom(c);return a===f&&b===f+nverses(c)-1};
function pickBar(c){const f=vfrom(c),n=nverses(c),l=f+n-1,{a,b}=range(c),o=s=>Array.from({length:n},(_,i)=>`<option${f+i===s?" selected":""}>${f+i}</option>`).join("");
  return n<2?"":`<div class="pick" role="group" aria-labelledby="pkt"><div class="row sp"><b id="pkt"></b><button type="button" class="lnk" id="pkall" data-a="pkall">All ${n}</button></div>
    <div class="pkr"><select id="pka" aria-label="First verse">${o(a)}</select><div class="sl" id="sl"><i></i><input type="range" id="sla" min="${f}" max="${l}" value="${a}" aria-label="First verse"><input type="range" id="slb" min="${f}" max="${l}" value="${b}" aria-label="Last verse"></div><select id="pkb" aria-label="Last verse">${o(b)}</select></div></div>`}
/* moves the handles, menus and grid together, without rebuilding them mid-drag. One handle pushes the other along. */
function setPick(a,b,lead){
  const c=get(cur);if(!c)return;if(a>b){if(lead==="a")b=a;else a=b}picks[cur]={a,b};if(held){held=null;$("tres").hidden=true}showPick();rGrid();if(rec){live=null;manual=false;$("rmsg").textContent="";rRec();strip0();follow()}
}
function showPick(){
  const c=get(cur);if(!c||!$("sl"))return;const{a,b}=range(c),f=vfrom(c),w=nverses(c)-1,all=whole(c);
  $("pka").value=$("sla").value=a;$("pkb").value=$("slb").value=b;$("sl").style.setProperty("--a",(a-f)/w);$("sl").style.setProperty("--b",(b-f)/w);
  $("sla").style.zIndex=a===b&&a-f>w/2?3:2;$("pkt").textContent=all?"Practice all verses":a===b?`Practice verse ${a}`:`Practice verses ${a}–${b} (${b-a+1})`;$("pkall").style.visibility=all?"hidden":"";
}
/* ---- typing test: the input is never rebuilt, so a phone keyboard stays up ---- */
function begin(only){
  const c=get(cur),f=vfrom(c),tx=vs(cur);let list=tx.map((t,i)=>t?f+i:0).filter(Boolean);
  if(only==="stale"){const o=new Set(stale(c));list=list.filter(v=>o.has(v))}else if(only==="star"||only==="trouble"){const o=new Set(only==="star"?starred(c):troubled(c));list=list.filter(v=>o.has(v))}else if(only)list=list.filter(v=>c.miss?.[v]);else{const{a,b}=range(c);list=list.filter(v=>v>=a&&v<=b)}
  if(!list.length)return;shown.clear();full=0;chk=null;$("tres").hidden=true;test={id:cur,list,v:list[0],w:0,tries:0,res:{},bad:new Set(),part:{},only,err:{},red:{}};skip();
  $("tp").hidden=false;rPass();rTest();$("ti").value="";$("ti").focus({preventScroll:true});$("tp").scrollIntoView({block:"start"});
}
const saveBtn=(c,g,by)=>`<button type="button" class="pri" style="margin-top:10px" data-g="${g}" data-by="${by}" data-id="${esc(c.id)}">Save grade: ${GN[g]}</button>`;
const suggest=(c,m,n)=>c.coll==="verses"?(m?2:4):m/n*10<=.5?4:m/n*10<=2?3:2;
const words=()=>toks(vs(cur)[test.v-vfrom(get(cur))]||"");
function skip(){const w=words();while(test.w<w.length&&!key(w[test.w]))test.w++;return test.w>=w.length}
/* move to a verse. A finished one keeps its result until it's typed again to the end, and a half-typed one waits where it was left. */
function hop(v){const p=test.part[v];delete test.part[v];test.v=v;test.w=p?.w||0;test.tries=0;test.bad=p?.bad||new Set();test.typed=!!p;if(p)test.red[v]=p.bad;skip()}
function leave(){if(test.typed)test.part[test.v]={w:test.w,bad:test.bad}}
function rTest(){
  const w=words(),n=test.list.reduce((s,v)=>s+(v===test.v?test.bad.size||test.res[v]||0:test.res[v]??test.part[v]?.bad.size??0),0),redo=test.res[test.v]!=null&&!test.typed;
  $("tpos").textContent=`Verse ${test.v} · ${redo?"done. Type it again, or tap another verse.":`${test.list.indexOf(test.v)+1} of ${test.list.length}`}`;$("tmiss").textContent=plural(n,"miss").replace("misss","misses");
  $("tw").innerHTML=w.slice(0,test.w).map((x,i)=>test.bad.has(i)?`<span class="x">${esc(x)}</span>`:esc(x)).join(" ")+"<u></u>";$("tw").scrollTop=1e5;letter(test.v);
}
/* first letters fill in on the boxes as they're typed. Off unless someone turns it on, and remembered on this device. */
let letters=localStorage.getItem("ui:letters")==="1";
function lettersOn(v){const n=v===test.v&&(test.typed||test.res[v]==null)?test.w:test.res[v]!=null?1e4:test.part[v]?.w||0,bad=test.red[v];return toks(vs(cur)[v-vfrom(get(cur))]||"").slice(0,n).map((x,i)=>bad?.has(i)?`<i class="x">${esc(fl(x))}</i>`:esc(fl(x))).join(" ")}
function letter(v){const b=$("tlet");b.textContent=letters?"Hide letters":"Show letters";b.setAttribute("aria-pressed",letters);if(!letters)return;const e=document.querySelector(`#grid [data-let="${v}"]`);if(e)e.innerHTML=lettersOn(v)}

const slipAt=k=>{const e=test.err[test.v]=test.err[test.v]||{};if(k==="miss"||!e[test.w])e[test.w]=k};
function step(miss){
  if(miss){test.bad.add(test.w);slipAt("miss")}test.red[test.v]=test.bad;test.w++;test.tries=0;test.typed=true;
  if(skip()){test.res[test.v]=test.bad.size;const nx=test.list.find(v=>v>test.v&&test.res[v]==null)??test.list.find(v=>test.res[v]==null);
    if(nx==null){finish();return}const dv=test.v;hop(nx);rGrid();const cell=document.querySelector(`#grid [data-v="${dv}"]`)?.parentNode;cell?.classList.add("got","pop");if(test.res[dv])cell?.classList.add("slip")}
  rTest();
}
function type(ch){
  if(!test)return;const w=words()[test.w];if(!w)return;
  if(ch.toLowerCase()===key(w)){step(false);return}
  if(++test.tries>1){step(true);return}
  slipAt("soft");const p=$("tw");p.classList.remove("shake");void p.offsetWidth;p.classList.add("shake");
}
function finish(){
  const c=get(cur),t=test,n=Object.keys(t.res).length,m=Object.values(t.res).reduce((a,b)=>a+b,0);
  const g=Math.min(3,suggest(c,m,n)),part=t.only||n<vs(cur).filter(Boolean).length;
  end();held=null;bank(t);typed=part||audioToday(c)?null:{id:cur,g};
  const V=Object.keys(t.res).map(Number).sort((x,y)=>x-y);
  $("tres").hidden=false;$("tres").innerHTML=doneMark(V,t.res,t.only?"Drill complete":V.length>1?`Verses ${V[0]}–${V[V.length-1]} complete`:`Verse ${V[0]} complete`)+`<h2>${m?plural(m,"missed word"):"Word-perfect"} in ${plural(n,"verse")}</h2><p>${part?partTxt(get(cur)):(w=>audioToday(c)?(w?`<b>${w.t}</b><br>`:"")+"Today's audio grade stands.":(w?`<b>${w.done?w.t:"Save your grade. "+w.t}</b><br>`:"")+saveBtn(c,g,"type"))(wholeToday(get(cur)))}</p>`;
  rDay();$("tres").scrollIntoView({block:"start"});
}
function end(){test=null;$("tp").hidden=true;$("ti").blur();rPass()}
/* every verse covered today, over any number of runs, adds up to a grade. The latest try at each verse counts.
   It tops out at Good, because a chapter in pieces is easier than in one go. */
function dayPass(c){
  if(!c||c.last===now()||c.status==="paused")return null;const x=(c.prac||[]).find(p=>p.d===now()),V=vs(c.id).map((t,i)=>t?vfrom(c)+i:0).filter(Boolean);if(!x||!V.length)return null;
  const no=new Set(x.no),did=new Set([...x.ok,...x.no]);if(!V.every(v=>did.has(v)))return null;
  const m=V.reduce((s,v)=>s+(no.has(v)?Math.max(1,c.miss?.[v]||1):0),0);return{n:V.length,m,g:Math.min(3,suggest(c,m,V.length))};
}
/* once today's grade is saved, say so instead of asking for more verses */
const savedTxt=c=>c?.last===now()?`Today's grade is saved: ${GN[c.hist[c.hist.length-1]?.g]||""}.`:"";
const partTxt=c=>{const w=wholeToday(c),s=savedTxt(c);return w||s?[s,w?.t].filter(Boolean).join(" "):dayPass(c)?"Saved to your progress."+dayAdd(c):"Saved to your progress. Cover every verse today to get a grade."};
const dayTxt=(c,p)=>`You've been through ${p.n===1?"this verse":`all ${p.n} verses`} today, ${p.m?`with ${plural(p.m,"slip")}`:"word-perfect"}.`;
const dayAdd=c=>{const p=dayPass(c);return p?`</p><p><b>${dayTxt(c,p)}</b><br>${saveBtn(c,p.g,"parts")}`:""};
function rDay(){const c=get(cur),idle=!test&&!rec&&$("tres").hidden,w=idle&&c&&wholeToday(c),el=$("day");
  if(w&&c.last===now()){el.hidden=false;el.innerHTML=`<b>${w.t}</b>${w.done?"":`<div><button type="button" class="pri" data-a="weak">Drill ${plural(w.n,"weak verse")}</button></div>`}`;return}
  const p=idle&&dayPass(c);el.hidden=!p;if(p)el.innerHTML=`<b>${dayTxt(c,p)}</b><span class="sm mute">That adds up to a grade.${p.g===3?" For Easy, recite it all aloud in one go.":""}</span><div>${saveBtn(c,p.g,"parts")}</div>`}
/* save the finished verses of a typing test, complete or not */
function bank(t){
  const c=get(t.id),vsd=Object.keys(t.res).map(Number),hits={};if(!c)return null;
  for(const v of new Set([...vsd,...Object.keys(t.err).map(Number)]))hits[v]={miss:t.res[v]>0&&Object.values(t.err[v]||{}).includes("miss"),w:t.err[v]||{}};
  const err=Object.keys(t.err).length?{err:noteErr(c,hits)}:{};t.err={}; /* so resuming doesn't count it twice */
  if(!vsd.length){if(err.err)patch(c,err);return null}const miss={...(c.miss||{})};
  for(const v of vsd)if(t.res[v])miss[v]=t.res[v];else delete miss[v];
  /* a typing test of the whole passage counts like reciting it when it goes well. A rough one never undoes a recitation. */
  const m=vsd.reduce((a,v)=>a+t.res[v],0),run=!t.only&&vsd.length===nreal(c)&&nearly(c,m)?Math.min(m,(c.prac||[]).find(x=>x.d===now())?.all??999):null;
  patch(c,{miss,...err,prac:note(c,vsd.filter(v=>!t.res[v]),vsd.filter(v=>t.res[v]),run)});return{n:vsd.length,m:vsd.reduce((a,v)=>a+t.res[v],0)};
}
let held=null,typed=null; /* typed: a finished test whose grade isn't saved yet */
function stopTest(){
  const t=test,c=get(cur);end();const r=bank(t);if(!r)return;held=t;const left=t.list.length-r.n,tot=vs(cur).filter(Boolean).length-r.n;
  $("tres").hidden=false;$("tres").innerHTML=`<h2>${r.m?plural(r.m,"miss").replace("misss","misses"):"Word-perfect"} in ${plural(r.n,"verse")}</h2><p>Saved to your progress. ${left?`${plural(left,"verse")} to go${tot!==left?" in the ones you picked":savedTxt(get(cur))?"":" before this can be graded"}.`:""} ${savedTxt(get(cur))}${dayAdd(get(cur))}</p>${left?`<div class="row"><button type="button" class="pri" data-a="resume">Keep going</button></div>`:""}`;rDay();
  $("tres").scrollIntoView({block:"start"});
}
/* the moment a run is finished */
const doneMark=(V,miss,title)=>`<div class="fin${title?" yes":""}">${title?`<div class="row"><span class="tick" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></span><b>${esc(title)}</b></div>`:""}<div class="strip">${V.map((v,i)=>`<span class="got pop${miss[v]?" slip":""}" style="--d:${Math.min(i,25)*50}ms">${v}</span>`).join("")}</div></div>`;
/* ---- recite aloud: any dictation tool types into the box, and the words are matched to verses ---- */
let rec=false,chk=null,live=null,lt=0,at=0,manual=false;const drafts={};
const scope=()=>{const c=get(cur),f=vfrom(c),{a,b}=range(c);return vs(cur).map((t,i)=>({v:f+i,t})).filter(x=>x.t&&x.v>=a&&x.v<=b)};
const fits=r=>!(r.matched<3&&r.matched<r.spoken||r.matched/Math.max(1,r.spoken)<.4);
/* verses covered, leaving out one that was only started */
const covered=(r,L)=>{const x=L.slice(r.first,r.stop?r.through:L.length).map(q=>q.v);return r.cut?x.slice(0,-1):x};
function rRec(){
  const n=$("rt").value.trim().split(/\s+/).filter(Boolean).length;$("rp").hidden=!rec;$("rchk").disabled=!n;$("rn").textContent=n?plural(n,"word"):"";
  const c=get(cur);if(c)$("rst").textContent=whole(c)?"Recite as much as you like from memory.":`Recite verses ${range(c).a} to ${range(c).b} from memory.`;
  $("rhelp").hidden=n>0;
}
/* a marker for each verse in play, above the box, so progress shows while the keyboard covers the grid */
function strip0(){$("rstrip").innerHTML=scope().map(x=>`<span data-c="${x.v}">${x.v}</span>`).join("");paint(true)}
/* light up finished verses in place. New ones pop one after another, even when the words arrive all at once. */
function paint(quiet){
  const on=new Set(live?.vs||[]);let i=0;
  document.querySelectorAll("#rstrip [data-c]").forEach(el=>{const v=+el.dataset.c,was=el.classList.contains("got"),bad=!!live?.bad[v],cell=document.querySelector(`#grid [data-v="${v}"]`)?.parentNode;
    for(const x of[el,cell])if(x){x.classList.toggle("got",on.has(v));x.classList.toggle("slip",on.has(v)&&bad);if(on.has(v)&&!was&&!quiet){x.style.setProperty("--d",Math.min(i,20)*90+"ms");x.classList.remove("pop");void x.offsetWidth;x.classList.add("pop")}}
    if(on.has(v)&&!was)i++});
  const n=on.size,t=scope().length;$("rlive").textContent=live?.done?"That's the last verse. Finishing up…":n?`${n} of ${plural(t,"verse")}`:"";return i;
}
/* light up verses while words arrive */
/* checks at a steady pace while words stream in, instead of waiting for a pause */
let pace=250;
function follow(typed){
  clearTimeout(at);if(typed)follow.typed=true;if(lt)return;
  lt=setTimeout(()=>{lt=0;const typed=follow.typed;follow.typed=false;if(!rec)return;const L=scope(),t=$("rt").value,t0=performance.now();live=null;
    if(t.trim()&&L.length<=80){const r=checkSpeech(L,t,toks);if(fits(r)){const bad={};r.slips.forEach(x=>{if(x.count)bad[x.v]=1});const vs=covered(r,L),end=L[L.length-1].v;live={vs:r.stop||r.ended?vs:vs.filter(v=>v!==end),bad,done:r.ended&&r.first===0}}}
    pace=Math.min(1500,Math.max(250,(performance.now()-t0)*3));
    if(live?.done&&!typed)manual=true;if(live&&manual)live.done=false; /* only finish by itself while words are coming in */
    rRec();const fresh=paint();
    if(live?.done)at=setTimeout(()=>{if(rec&&live?.done)check()},1400+Math.min(fresh,20)*90)},pace);
}
/* what went wrong, and what to do about it */
const MIC={
  iosapp:"iPhone home screen apps can't use this kind of microphone. Tap the box and use the microphone key on your keyboard instead. It fills in the same way.",
  none:()=>`${Mic.name()} doesn't have speech recognition. Open this site in Chrome, Edge or Safari, or use your own voice-to-text in the box.`,
  blocked:"The microphone is blocked for this site. Click the icon next to the web address, allow the microphone, then try again.",
  noanswer:"The browser never got a yes or no for the microphone. Try again and choose Allow. If nothing pops up, click the icon next to the web address.",
  dictation:()=>Mic.ios?"Turn on Dictation first: Settings, General, Keyboard, Enable Dictation. Then try again.":Mic.mac?"Turn on Dictation first: System Settings, Keyboard, Dictation. Then try again.":"Speech recognition is turned off in this browser.",
  nomic:"No microphone was found. Check that one is connected and picked in your computer's sound settings.",
  offline:"The microphone needs internet in this browser. You're offline right now.",
  service:()=>`${Mic.name()} let us use the microphone, but its speech service didn't answer. Some browsers, like Arc and Brave, don't come with one. Try Chrome, Edge or Safari, or use your own voice-to-text in the box.`,
  failed:"The microphone didn't start. Try once more. If it still won't, your own voice-to-text works in the box."};
/* the microphone button and its message, for any screen that has them */
function micUi(btn,msg,s,why){
  btn.hidden=!Mic.ok;btn.disabled=s==="starting"||s==="installing";btn.classList.toggle("on",s==="on");
  btn.textContent=s==="on"?"Stop microphone":s==="asking"?"Cancel":s==="starting"?"Starting…":s==="installing"?"Getting ready…":"Use microphone";
  const m=MIC[why],t=s==="asking"?"Your browser is asking to use the microphone. Choose Allow.":s==="installing"?"Downloading speech recognition to this device. This only happens once.":typeof m==="function"?m():m||"";
  msg.innerHTML=t?esc(t)+(m?` <button type="button" class="lnk" data-micrep>Copy a report</button>`:""):"";
}
const micQuiet=msg=>()=>{msg.textContent="It's listening, but there's no sound yet. Check that the right microphone is picked, and that it isn't muted."};
document.addEventListener("click",async e=>{if(!e.target.closest("[data-micrep]"))return;try{await navigator.clipboard.writeText(await Mic.report());toast("Report copied. It has no recordings and none of your words.")}catch(x){toast("Copying was blocked.")}});
const micState=(s,why)=>micUi($("rmic"),$("rmsg"),s,why);
function micToggle(){
  if(Mic.state!=="off"){Mic.stop();return}
  $("rt").blur();Mic.start($("rt").value,{state:micState,quiet:micQuiet($("rmsg")),sound:()=>{if($("rmsg").textContent)$("rmsg").textContent=""},text:t=>{if(!rec)return;const b=$("rt");b.value=drafts[cur]=t;b.scrollTop=1e6;rRec();follow(true)}});
}
function openRec(keep){if(!keep)delete drafts[cur];chk=null;live=null;manual=false;$("tres").hidden=true;shown.clear();full=0;rec=true;const b=$("rt");b.value=drafts[cur]||"";micState("off",Mic.why);rPass();rRec();strip0();follow();b.focus({preventScroll:true});b.setSelectionRange(b.value.length,b.value.length);$("rp").scrollIntoView({block:"start"})}
function closeRec(){if(rec)$("rt").blur();rec=false;live=null;Mic.stop();clearTimeout(lt);lt=0;clearTimeout(at);$("rp").hidden=true}
function check(){
  const c=get(cur);if(!c||!$("rt").value.trim())return;
  const L=scope(),total=vs(cur).filter(Boolean).length,r=checkSpeech(L,$("rt").value,toks);
  if(!fits(r)){$("rmsg").textContent=`That doesn't sound like ${whole(c)?nm(c):`the verses you picked (${range(c).a} to ${range(c).b})`}. Edit the words, or clear them and try again.`;return}
  const done=covered(r,L);closeRec();
  chk={...r,id:cur,n:Math.max(1,done.length),verses:done,goal:L.length,all:done.length===total,was:(c.prac||[]).find(x=>x.d===now())?.all,cutAt:r.cut?r.stop:null};
  rPass();rRes();$("tres").hidden=false;rDay();$("tres").scrollIntoView({block:"start"});
}
function rRes(){
  const c=get(chk.id),m=chk.slips.reduce((a,s)=>a+(s.count?s.w:0),0),g=chk.lost?1:suggest(c,m,chk.n),V=chk.verses;
  chk.miss={...(c.miss||{})};for(const v of V)delete chk.miss[v];for(const s of chk.slips)if(s.count&&V.includes(s.v))chk.miss[s.v]=(chk.miss[s.v]||0)+s.w;
  chk.g=g;const run=chk.all?Math.min(chk.was??999,chk.lost?999:m):null; /* the best whole recitation today */
  chk.err0??=c.err||{};const hits={};for(const s of chk.slips)if(s.count&&V.includes(s.v)){const h=hits[s.v]=hits[s.v]||{miss:true,w:{}};if((s.ix||[]).length<6)for(const i of s.ix||[])h.w[i]="miss"}
  if(V.length)patch(c,{prac:note(c,V.filter(v=>!chk.miss[v]),V.filter(v=>chk.miss[v]),run),miss:chk.miss,err:noteErr(c,hits,chk.err0)});
  const li=(s,i)=>`<li><div><b>${s.v}</b> ${s.skip?"Skipped this verse":`${esc(s.pre)} <mark>${s.text?esc(s.text):"＋"}</mark> ${esc(s.post)}<br><span class="sm mute">${!s.said?"Left out":s.text?"You said: "+esc(s.said):"Added: "+esc(s.said)}</span>`}</div><button type="button" data-slip="${i}">${s.count?"Don't count":"Count it"}</button></li>`;
  const row=on=>chk.slips.map((s,i)=>s.count===on?li(s,i):"").join(""),yes=row(true),no=row(false),more=chk.stop||V.length<chk.goal;
  const span=V.length?(V.length>1?`verses ${V[0]}–${V[V.length-1]}`:`verse ${V[0]}`):"";
  const fin=!more&&V.length>0;
  $("tres").innerHTML=(V.length?doneMark(V,chk.miss,fin?`${whole(c)?nm(c):span[0].toUpperCase()+span.slice(1)} complete`:""):"")+`<h2>${!V.length?"Not a full verse yet":`${m?plural(m,"slip"):"Word-perfect"} in ${span}`}</h2><p>${chk.all?(w=>w?`<b>${w.done?w.t:"Save your grade. "+w.t}</b><br>`:"")(wholeToday(get(chk.id)))+saveBtn(c,g,"audio"):(V.length?"Saved to your progress. ":"")+(chk.cutAt?`Verse ${chk.cutAt} was only partly there, so it isn't counted yet. `:"")+(more?"":"That's everything you picked. ")+(savedTxt(get(chk.id))||(V.length&&dayPass(get(chk.id))?dayAdd(get(chk.id)):"Cover every verse today to get a grade, or recite it all in one go."))}</p>`
    +(yes?`<h3>Slips</h3><ul class="slips">${yes}</ul>`:"")+(no?`<h3>Not counted</h3><p class="sm mute">Voice-to-text may have misheard these.</p><ul class="slips">${no}</ul>`:"")
    +(V.length?`<details class="more"${V.length<=8?" open":""}><summary>What was heard, verse by verse</summary><ol class="heard">${V.map(v=>`<li class="${chk.miss[v]?"no":"yes"}"><b>${v}</b> <span>${esc(chk.heard[v]||"(nothing heard)")}</span></li>`).join("")}</ol></details>`:"")
    +`<div class="row"><button type="button" data-a="reckeep">${more?"Keep reciting":"Edit the words"}</button><button type="button" data-a="recnew">Start over</button></div>`;
}
/* ---- progress ---- */
function rProg(){
  const a=all().filter(active),t=now(),S=stats();
  $("figs").innerHTML=figs([[S.cur,"day streak"],[S.known,S.known===1?"verse known":"verses known"],[all().reduce((s,c)=>s+stale(c).length,0),"to refresh"]]);
  $("baktxt").textContent="Copies all your passages, text and history. "+(Account.user?"Your account already keeps a copy, so this is just an extra.":"Everything is saved only on this device, so copy a backup now and then"+(Account.on?", or make a free account to keep it safe and use it on every device.":". You can load it on another device to move your progress there."));
  $("lvp").innerHTML=lvl(S);
  const seen=all().filter(c=>known(c).size||c.prac?.length||c.hist?.length).map(c=>({c,k:known(c).size,d:log(c).reduce((m,x)=>x.d>m?x.d:m,"")})).sort((a,b)=>a.d<b.d?1:a.d>b.d?-1:pos(a.c)-pos(b.c));
  $("byp").innerHTML=seen.length?seen.map(({c,k,d})=>`<button type="button" class="li pr" data-open="${esc(c.id)}"><span class="row sp"><b>${esc(nm(c))}</b><span class="sm mute">${k} of ${plural(nreal(c),"verse")}${stale(c).length?`, ${stale(c).length} to refresh`:""}${d?" · "+(d===now()?"today":fmt(d)):""}</span></span><span class="xpb">${vbar(c)}</span></button>`).join(""):`<p class="mute">Type or recite even one verse and it will show up here.</p>`;
  const tr=all().flatMap(trouble).sort((x,y)=>y.score-x.score);$("ptr").hidden=!tr.length;$("ptrl").innerHTML=tr.slice(0,8).map(x=>troubleRow(x,true)).join("");
  const[arm,mil]=badges(S);if(badgesFor!==JSON.stringify([arm,mil])){badgesFor=JSON.stringify([arm,mil]);const tap="Tap one to see what it is and how to earn it.";$("arm").innerHTML=medals(arm,0,tap);$("bdg").innerHTML=medals(mil,arm.length,tap)}
  $("road").innerHTML=RANKS.map(([n,t,r],i)=>`<li class="${i<S.level?"":"no"}"><b>${n}</b> ${esc(t)} <span class="sm mute">(${r}) · ${need(i+1)} points</span></li>`).join("");
  const n=Array(14).fill(0);a.forEach(c=>{const x=Math.max(0,diff(t,due(c)));if(x<14)n[x]++});const mx=Math.max(1,...n);
  $("bars").innerHTML=n.map((v,i)=>{const x=parse(addD(t,i));return`<div>${v||""}<i style="height:${v?Math.max(4,v/mx*120):2}px"></i>${x.getDate()}</div>`}).join("");
}
/* ---- routing ---- */
const go=h=>{if(location.hash==="#"+h)route();else location.hash=h};
let seenAt="friends"; /* the last screen, so a profile can go back to it */
function route(){
  if(location.hash.startsWith("#join-")){Friends.invite(location.hash.slice(6));history.replaceState(null,"","#friends")}
  if(location.hash.startsWith("#follow-")){Friends.finvite(location.hash.slice(8));history.replaceState(null,"","#friends")}
  const h=location.hash.slice(1),p=h.startsWith("p-"),v=p?"passage":h.startsWith("u-")?"friends":[...(TODAY_TAB?["today"]:[]),"library","add","random","progress","friends","account"].includes(h)?h:HOME,id=p?h.slice(2):null;
  if(id!==cur||!p){closeRec();chk=null;held=null;typed=null;if(test){const t=test;test=null;bank(t)}$("tp").hidden=true;$("tres").hidden=true;shown=new Set();full=0}cur=id;
  if(v!=="random")Random.leave();
  for(const s of["today","library","add","random","passage","progress","friends","account"])$(s).hidden=s!==v;
  document.querySelectorAll("nav a").forEach(a=>a.hash==="#"+(p&&cameFrom!=="random"?cameFrom:p||v==="random"?"library":v)?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));
  Friends.view(h.startsWith("u-")?h.slice(2):"",seenAt);seenAt=v;
  render();scrollTo(0,0);if(v==="friends")Friends.load();
}
function render(){if(!$("today").hidden)rToday();if(!$("library").hidden)rLib();if(!$("progress").hidden)rProg();if(!$("add").hidden)rCat();if(!$("random").hidden)Random.render();if(!$("friends").hidden)rFriends();if(!$("account").hidden)rAcct();if(!$("passage").hidden&&!test)rPass()}

/* saves a grade, and says what it earned */
const DRILL={weak:1,test:1,stale:1,star:1,trouble:1,rec:1};
async function keep(x,f){
  const b0=stats(),g=f.hist[f.hist.length-1].g;if(!await patch(x,f))return;const s1=stats(),gain=s1.xp-b0.xp;
  toast(`${nm(x)}: ${GN[g]}. Next review ${fmt(addD(now(),span(get(x.id)||{...x,...f})))}.${gain>0?` +${gain} points.`:""}${s1.level>b0.level?` New level: ${s1.rank[0]}!`:""}`,()=>{},"OK");
}
document.addEventListener("click",async e=>{
  const b=e.target.closest("button");if(!b)return;const d=b.dataset,c=cur&&get(cur);
  if(d.open)return open(d.open);if(d.opt)return openOpt(d.opt);
  if(d.g){typed=null;const x=get(d.id),f=grade(x,+d.g,d.by||"self");if(chk&&chk.id===d.id){f.miss=chk.miss;delete drafts[d.id]}chk=null;$("tres").hidden=true;keep(x,f);return}
  if(d.slip!=null&&chk){const s=chk.slips[+d.slip];s.count=!s.count;rRes();return}
  if(d.full!=null){full=+d.full;rFull(true);return}
  if(d.v&&c){const v=+d.v;if(!vs(cur).length){toast("Add the text first to see hints.");return}
    if(test){if(test.list.includes(v)&&v!==test.v){leave();hop(v);rGrid();rTest()}$("ti").focus({preventScroll:true});return}
    shown.has(v)?shown.delete(v):shown.add(v);rPass();return}
  const a=d.a;if(!a||!c)return;
  /* going on to a drill or another test keeps the grade that was just earned */
  if(DRILL[a]&&chk?.all&&chk.id===cur){const g=chk.g,f=grade(c,g,"audio");f.miss=chk.miss;delete drafts[cur];chk=null;$("tres").hidden=true;await keep(c,f)}
  if(DRILL[a]&&typed?.id===cur){const g=typed.g;typed=null;await keep(get(cur),grade(get(cur),g,"type"))}
  if(a==="mic")micToggle();else if(a==="rec"||a==="recnew")openRec();else if(a==="reckeep")openRec(true)
  else if(a==="recstop"){const id=cur,had=$("rt").value.trim();closeRec();rPass();if(had)toast("Closed. Your next recitation starts empty.",()=>{if(cur===id&&!test)openRec(true)},"Reopen")}
  else if(a==="recclear"){$("rt").value="";delete drafts[cur];live=null;manual=false;$("rmsg").textContent="";Mic.typed("");rRec();paint(true);if(Mic.state==="off")$("rt").focus()}
  else if(a==="reccheck")check();
  else if(a==="pkall")setPick(vfrom(c),vfrom(c)+nverses(c)-1)
  else if(a==="test")begin(false);else if(a==="weak")begin(true);else if(a==="stale"||a==="star"||a==="trouble")begin(a);
  else if(a==="letters"){letters=!letters;localStorage.setItem("ui:letters",letters?"1":"0");rGrid();letter(test?.v);if(test)$("ti").focus({preventScroll:true})}
  else if(a==="errclear")patch(c,{err:{}},"Trouble spots cleared.");
  else if(a==="reveal"){step(true);if(test)$("ti").focus({preventScroll:true})}
  else if(a==="endtest")stopTest();
  else if(a==="resume"&&held?.id===cur){$("tres").hidden=true;shown.clear();test=held;held=null;$("tp").hidden=false;rPass();rTest();$("ti").value="";$("ti").focus({preventScroll:true});$("tp").scrollIntoView({block:"start"})}
  else if(a==="hints"){shown=shown.size?new Set():new Set(vs(cur).map((_,i)=>vfrom(c)+i));rPass()}
  else if(a==="ungrade"&&regradable(c)){const{on,...p}=c.prev;patch(c,{...p,hist:c.hist.slice(0,-1),prev:null},"Today's grade is removed. Your verse practice is kept.")}
  else if(a==="edit")editText(c);else if(a==="del")remove(c);
  else if(a.startsWith("st-")){const s=a.slice(3)||null;patch(c,{status:s},`${nm(c)} ${s==="learning"?"moved to learning":s?"paused":"is back in review"}.`)}
});
$("ti").addEventListener("input",e=>{const v=e.target.value;e.target.value="";for(const ch of v.normalize("NFD").replace(/[^\p{L}\p{N}]/gu,""))type(ch)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(full){full=0;rFull()}else if(test)stopTest()}});
document.addEventListener("change",e=>{if((e.target.id==="pka"||e.target.id==="pkb")&&cur){setPick(+$("pka").value,+$("pkb").value,e.target.id.slice(-1));return}
  if(e.target.id==="upto"&&cur)patch(get(cur),{upto:+e.target.value||null})});
document.addEventListener("input",e=>{if((e.target.id==="sla"||e.target.id==="slb")&&cur)setPick(+$("sla").value,+$("slb").value,e.target.id.slice(-1))});
/* tapping the bar moves the nearest handle there */
document.addEventListener("click",e=>{const s=e.target.closest?.("#sl");if(!s||e.target.tagName==="INPUT"||!cur)return;const c=get(cur),q=s.getBoundingClientRect(),t=Math.min(1,Math.max(0,(e.clientX-q.left-15)/(q.width-30))),v=vfrom(c)+Math.round(t*(nverses(c)-1)),{a,b}=range(c);
  if(v<a||v<=b&&v-a<b-v)setPick(v,b,"a");else setPick(a,v,"b")});
$("rt").addEventListener("input",()=>{if(cur)drafts[cur]=$("rt").value;$("rmsg").textContent="";if(!$("rt").value.trim())manual=false;Mic.typed($("rt").value);rRec();follow(true)});
$("back").addEventListener("click",()=>go(cameFrom));
$("find").addEventListener("input",rLib);$("sort").addEventListener("change",rLib);
$("paste").addEventListener("input",rPrev);$("ref").addEventListener("input",rPrev);$("form").addEventListener("submit",save);
$("clear").addEventListener("click",()=>{$("paste").value="";$("ref").value="";rPrev()});
$("lim").addEventListener("change",async e=>{const o=lim;lim=+e.target.value;rToday();try{await db.doc("settings/main").set({perDay:lim})}catch(x){lim=o;rToday();toast("Couldn't save your daily number.")}});
$("tundo").addEventListener("click",async()=>{const u=undo;undo=null;$("toast").hidden=true;try{await u?.()}catch(e){toast("Couldn't undo. Check your connection.")}});
$("backup").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(JSON.stringify({app:"scripture-memory",saved:now(),chapters:D.chapters,verses:D.verses,texts:T,settings:{perDay:lim}}));toast("Backup copied.")}catch(e){toast("Your browser blocked copying. Try again.")}});
addEventListener("hashchange",route);
/* a new version of the app is ready: switch to it unless something is in progress */
let newer=false;const refresh=()=>{if(newer&&!Random.on&&!document.querySelector("dialog[open]")&&Friends.ask!=="me"&&!test&&!rec&&!($("tres").hidden===false)&&!$("paste").value&&!$("shp").value&&!document.activeElement?.matches?.("input,textarea,select"))location.reload()};
if(navigator.serviceWorker?.controller)navigator.serviceWorker.addEventListener("controllerchange",()=>{newer=true;refresh()});
addEventListener("hashchange",()=>setTimeout(refresh,50));
let day=now();document.addEventListener("visibilitychange",()=>{if(!document.hidden){navigator.serviceWorker?.getRegistration?.().then(x=>x?.update()).catch(()=>{});refresh()}if(!document.hidden&&day!==now()){day=now();render()}});
$("impb").addEventListener("click",async()=>{
  let b;try{b=JSON.parse($("imp").value.trim())}catch(e){}
  if(b?.app!=="scripture-memory"||!b.chapters){toast("That isn't a full backup. Copy it again and paste all of it.");return}
  let n=0,k=0;try{for(const coll of["chapters","verses"])for(const[id,c]of Object.entries(b[coll]||{})){const mine=D[coll][id];
    if(b.texts?.[id])await db.doc("texts/"+id).set(b.texts[id]);
    if(mine&&(mine.last||"")>(c.last||"")){k++;continue}await db.doc(coll+"/"+id).set(strip(c));n++}
  let sh=0;for(const[id,t]of Object.entries(b.texts||{}))if(!b.chapters[id]&&!b.verses?.[id]&&!T[id]&&t?.verses){await db.doc("texts/"+id).set(t);sh++} /* containers */
  if(b.settings?.perDay)await db.doc("settings/main").set({perDay:b.settings.perDay});$("imp").value="";
  toast(`Loaded ${plural(n,"passage")}.${sh?` Filled ${plural(sh,"chapter")} of text.`:""}${k?` Kept newer progress on ${k}.`:""}`)}catch(e){toast("This device is out of space for the app.")}
});
Random.init();route();rPrev();
const slow=setTimeout(()=>{if(!loaded)$("sum").textContent="Still loading. Check your connection, or reopen the page."},10000);
(async()=>{
  db=Store.db();
  if(!db){clearTimeout(slow);$("sum").textContent="This browser is blocking storage, so your library can't load.";return}
  const got=new Set(),err=()=>{clearTimeout(slow);if(!loaded)$("sum").textContent="Couldn't load your library. Reopen the page to try again."};
  const sub=(n,f)=>db.collection(n).onSnapshot(s=>{f(s);if(!s.metadata?.fromCache)got.add(n);if(got.size===3&&!loaded){loaded=true;clearTimeout(slow)}render()},err);
  for(const n of["chapters","verses"])sub(n,s=>{D[n]=Object.fromEntries(s.docs.map(d=>[d.id,{...d.data(),id:d.id,coll:n}]))});
  sub("texts",s=>{T=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]))});
  db.doc("settings/profile").onSnapshot(()=>{if(!$("friends").hidden)rFriends()},()=>{});
  db.doc("settings/main").onSnapshot(s=>{if(s.exists){lim=+s.data().perDay||2;render()}},()=>{});
})();
