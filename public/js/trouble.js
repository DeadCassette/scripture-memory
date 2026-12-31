/* ---- trouble spots: verses and words that go wrong again and again ----
   err on a passage: {verse: {h: fingerprint of its text, n: {day: runs with a slip}, w: {word place: {day: [caught on the second try, missed]}}}}.
   Only places are kept, never the words. A verse whose text changes starts over. It never affects grades, points or green time. */
const TKEEP=90,TSHOW=60;
const vtext=(c,v)=>vs(c.id)[v-vfrom(c)]||"";
const vprint=t=>{let h=5381;for(const x of toks(t).map(nw).join(" "))h=(h*33^x.charCodeAt(0))>>>0;return h.toString(36)};
/* hits: {verse: {miss: true, w: {word place: "soft" | "miss"}}}, from one run */
function noteErr(c,hits,from=c.err){
  const t=now(),old=addD(t,-TKEEP),out={},fresh=o=>Object.fromEntries(Object.entries(o||{}).filter(([d])=>d>=old));
  for(const[v,e]of Object.entries(from||{})){const w={};for(const[i,o]of Object.entries(e.w||{})){const f=fresh(o);if(Object.keys(f).length)w[i]=f}const n=fresh(e.n);if(Object.keys(n).length||Object.keys(w).length)out[v]={h:e.h,n,w}}
  for(const[v,x]of Object.entries(hits)){const tx=vtext(c,+v);if(!tx||!x.miss&&!Object.keys(x.w||{}).length)continue;const h=vprint(tx),e=out[v]?.h===h?out[v]:{h,n:{},w:{}};out[v]=e;
    if(x.miss)e.n={...e.n,[t]:(e.n[t]||0)+1};
    for(const[i,k]of Object.entries(x.w||{})){const o=e.w[i]||{},a=o[t]||[0,0];e.w[i]={...o,[t]:k==="soft"?[a[0]+1,a[1]]:[a[0],a[1]+1]}}}
  return out;
}
/* two devices: the larger count for each day, so nothing is counted twice */
function mergeErr(a,b){
  if(!a||!b)return a||b;const out={...b},max=(x={},y={},f)=>Object.fromEntries([...new Set([...Object.keys(x),...Object.keys(y)])].map(k=>[k,f(x[k],y[k])]));
  for(const[v,e]of Object.entries(a)){const o=b[v];out[v]=!o||o.h!==e.h?e:{h:e.h,n:max(e.n,o.n,(x=0,y=0)=>Math.max(x,y)),w:max(e.w,o.w,(x,y)=>max(x,y,(p=[0,0],q=[0,0])=>[Math.max(p[0],q[0]),Math.max(p[1],q[1])]))}}
  return out;
}
/* what's worth showing: a verse missed in 2 or more runs, or a word that tripped you 2 or more times */
function trouble(c){
  const since=addD(now(),-TSHOW),sum=(o,f)=>Object.entries(o||{}).reduce((s,[d,x])=>d>=since?s+f(x):s,0),out=[];
  for(const[k,e]of Object.entries(c.err||{})){const v=+k,t=vtext(c,v);if(!t||e.h!==vprint(t))continue;const W=toks(t),
      words=Object.entries(e.w||{}).map(([i,o])=>({i:+i,miss:sum(o,x=>x[1]),soft:sum(o,x=>x[0])})).filter(x=>W[x.i]&&x.miss+x.soft>=2).sort((a,b)=>b.miss*2+b.soft-a.miss*2-a.soft).slice(0,4),runs=sum(e.n,x=>x);
    if(runs>=2||words.length)out.push({c,v,runs,words,score:runs*3+words.reduce((s,x)=>s+x.miss*2+x.soft,0)})}
  return out.sort((a,b)=>b.score-a.score||a.v-b.v);
}
const troubled=c=>trouble(c).map(x=>x.v);
const starred=c=>(c.star||[]).filter(v=>vtext(c,v));
const starBtn=(c,v)=>{const on=(c.star||[]).includes(v);return`<button type="button" class="sbt${on?" on":""}" data-star="${v}" data-sid="${esc(c.id)}" aria-pressed="${on}" aria-label="${on?"Remove the star from":"Star"} ${esc(vref(c,v))}">${on?"★":"☆"}</button>`};
const vref=(c,v)=>bk(c.book)+" "+c.ch+":"+v;
/* one verse: how often, and the words around each spot */
function troubleRow(x,far){
  const W=toks(vtext(x.c,x.v)),spot=w=>{const a=Math.max(0,w.i-3),b=Math.min(W.length,w.i+3),n=[w.miss?`missed ${w.miss===1?"once":w.miss+" times"}`:"",w.soft?`wrong at first ${w.soft===1?"once":w.soft+" times"}`:""].filter(Boolean).join(", ");
    return`<li>${a?"… ":""}${esc(W.slice(a,w.i).join(" "))} <mark>${esc(W[w.i])}</mark> ${esc(W.slice(w.i+1,b).join(" "))}${b<W.length?" …":""}<span class="sm mute">${n}</span></li>`};
  return`<div class="tr"><div class="row sp">${far?`<button type="button" class="lnk" data-open="${esc(x.c.id)}"><b>${esc(vref(x.c,x.v))}</b></button>`:`<b>Verse ${x.v}</b>`}<span class="row"><span class="sm mute">${x.runs?`slipped in ${plural(x.runs,"run")}`:"caught in time"}</span>${starBtn(x.c,x.v)}</span></div>${x.words.length?`<ul>${x.words.map(spot).join("")}</ul>`:""}</div>`;
}
document.addEventListener("click",e=>{const b=e.target.closest("[data-star]");if(!b)return;const c=get(b.dataset.sid),v=+b.dataset.star;if(!c)return;const s=new Set(c.star||[]);s.has(v)?s.delete(v):s.add(v);patch(c,{star:[...s].sort((x,y)=>x-y)}).then(()=>{if(!$("random").hidden)Random.star()})});
