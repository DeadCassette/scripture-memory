/* ---- keeping devices in step ----
   Pull what changed on the server, merge, then push local changes. The server only accepts a
   push made against its current revision, so two devices can't silently overwrite each other. */
const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
const sameDoc=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
/* both sides changed: keep the newer review state, and every review day from both */
function mergeDoc(key,mine,theirs,firstTime){
  if(key.startsWith("settings/"))return firstTime?theirs:mine;
  if(!/^(chapters|verses)\//.test(key))return mine;
  const a=mine.last||"",b=theirs.last||"",aud=c=>c.by==="audio"?1:0;
  const mineWins=a!==b?a>b:aud(mine)!==aud(theirs)?aud(mine)>aud(theirs):!firstTime||(mine.hist||[]).length>=(theirs.hist||[]).length;
  const[w,l]=mineWins?[mine,theirs]:[theirs,mine],days={};
  for(const x of[...(l.hist||[]),...(w.hist||[])])days[x.d]=x;
  const hist=Object.values(days).sort((x,y)=>x.d<y.d?-1:1),pr={};
  for(const x of[...(l.prac||[]),...(w.prac||[])]){const o=pr[x.d]||{ok:[],no:[]},ok=[...new Set([...o.ok,...x.ok])];const all=[o.all,x.all].filter(n=>n!=null);pr[x.d]={d:x.d,ok:ok.sort((a,b)=>a-b),no:[...new Set([...o.no,...x.no])].filter(v=>!ok.includes(v)).sort((a,b)=>a-b),...(all.length?{all:Math.min(...all)}:{})}}
  const prac=Object.values(pr).sort((x,y)=>x.d<y.d?-1:1);
  const label=w.label??l.label,star=w.star??l.star,err=mergeErr(w.err,l.err); /* a mastery label survives a newer review on another device */
  return{...w,...(label!=null?{label}:{}),...(star?{star}:{}),...(err?{err}:{}),...(prac.length?{prac}:{}),hist,reps:Math.max(w.reps||0,l.reps||0,hist.length)};
}
function makeSync(rpc,uid,onState){
  let busy=false,again=false,dead=false;
  const setDirty=(k,on)=>{const d=Store.meta("dirty",{});if(on)d[k]=(d[k]||0)+1;else delete d[k];Store.setMeta("dirty",d)};
  const setRev=(k,r)=>{const m=Store.meta("rev",{});m[k]=r;Store.setMeta("rev",m)};
  function apply(it){
    const known=Store.meta("rev",{})[it.key],dirty=Store.meta("dirty",{})[it.key];if(known!=null&&it.rev<=known)return;
    const mine=Store.get(it.key);
    if(!dirty)Store.put(it.key,it.deleted?undefined:it.data);
    else if(it.deleted){if(mine===undefined)setDirty(it.key,false)}
    else if(mine===undefined){Store.put(it.key,it.data);setDirty(it.key,false)}
    else{const m=mergeDoc(it.key,mine,it.data,known==null);if(!sameDoc(m,mine))Store.put(it.key,m);setDirty(it.key,!sameDoc(m,it.data))}
    setRev(it.key,it.rev);
  }
  async function pass(){
    const got=await rpc("pull_items",{since:Store.meta("cursor",null)});if(dead)return false;
    got.items.forEach(apply);Store.setMeta("cursor",got.now);
    const d=Store.meta("dirty",{}),ks=Object.keys(d);let clash=false;
    for(let i=0;i<ks.length;i+=40){
      const part=ks.slice(i,i+40),rev=Store.meta("rev",{});
      const res=await rpc("push_items",{changes:part.map(k=>{const v=Store.get(k);return{key:k,data:v??null,deleted:v===undefined,base:rev[k]??0}})});if(dead)return false;
      for(const r of res){if(r.conflict){clash=true;continue}setRev(r.key,r.rev);if(Store.meta("dirty",{})[r.key]===d[r.key])setDirty(r.key,false)}
    }
    if(clash)Store.setMeta("cursor",null);
    return clash;
  }
  async function run(){
    if(dead)return;if(busy){again=true;return}if(!navigator.onLine){onState("offline");return}
    busy=true;onState("syncing");
    try{let n=0;do{again=false;if(await pass())again=true}while(again&&!dead&&++n<6);if(!dead)onState("ok")}
    catch(e){if(!dead)onState("error",e)}
    busy=false;if(again&&!dead)setTimeout(run,2000);
  }
  return{run,stop:()=>{dead=true}};
}
/* get this device ready for a signed-in person. Returns false if it holds someone else's unsaved work. */
function claimDevice(uid){
  const o=Store.meta("owner");if(o===uid)return true;
  if(o){if(Object.keys(Store.meta("dirty",{})).length)return false;Store.clear()}
  Store.setMeta("owner",uid);Store.setMeta("dirty",Object.fromEntries(Store.keys().map(k=>[k,1])));Store.setMeta("rev",{});Store.setMeta("cursor",null);return true;
}
