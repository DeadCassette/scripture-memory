/* ---- the library on this device (localStorage), which always works offline ----
   "sm:<collection>/<id>" holds a document. "sy:*" holds sync bookkeeping:
   owner (user id), dirty {key: n}, rev {key: server revision}, cursor (last pull time). */
const Store=(()=>{
  const P="sm:",subs=new Set(),listeners=new Set();
  const parse=v=>{try{return v==null?undefined:JSON.parse(v)}catch(e){return undefined}};
  const get=k=>parse(localStorage.getItem(P+k));
  const keys=n=>Object.keys(localStorage).filter(k=>k.startsWith(P+(n?n+"/":""))).map(k=>k.slice(P.length)).sort();
  const meta=(n,d)=>parse(localStorage.getItem("sy:"+n))??d,setMeta=(n,v)=>v==null?localStorage.removeItem("sy:"+n):localStorage.setItem("sy:"+n,JSON.stringify(v));
  const fire=k=>subs.forEach(s=>{if(!k||k===s.k||k.startsWith(s.k+"/"))s.f()});
  const mark=k=>{if(!meta("owner"))return;const d=meta("dirty",{});d[k]=(d[k]||0)+1;setMeta("dirty",d);listeners.forEach(f=>f())};
  const put=(k,v)=>{v===undefined?localStorage.removeItem(P+k):localStorage.setItem(P+k,JSON.stringify(v));fire(k)};
  const snap=k=>{const v=get(k);return{id:k.split("/")[1],exists:v!==undefined,data:()=>v}};
  const on=(k,f)=>{const s={k,f};subs.add(s);f();return()=>subs.delete(s)};
  addEventListener("storage",e=>{if(!e.key||e.key.startsWith(P))fire(e.key?.slice(P.length))}); /* another tab changed something */
  const db=()=>{try{localStorage.setItem("sm-test","1");localStorage.removeItem("sm-test")}catch(e){return null}
    return{doc:k=>({set:async v=>{put(k,v);mark(k)},update:async v=>{const o=get(k);if(!o)throw Error("missing");put(k,{...o,...v});mark(k)},delete:async()=>{put(k,undefined);mark(k)},onSnapshot:f=>on(k,()=>f(snap(k)))}),
      collection:n=>({onSnapshot:f=>on(n,()=>f({docs:keys(n).map(snap)}))})}};
  const clear=()=>{for(const k of Object.keys(localStorage))if(k.startsWith(P)||k.startsWith("sy:"))localStorage.removeItem(k);fire()};
  navigator.storage?.persist?.();
  if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js");
  return{db,get,put,keys,meta,setMeta,clear,onChange:f=>listeners.add(f)};
})();
