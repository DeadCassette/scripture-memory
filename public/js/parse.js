/* ---- reading pasted Scripture ---- */
const NAMES=BOOKS.map(b=>b[0]);
const ALIAS={gn:0,jdg:6,jgs:6,"1sm":8,"2sm":9,"1kgs":10,"2kgs":11,ps:18,psalm:18,pss:18,prv:19,qoh:20,sos:21,song:21,songofsongs:21,songofsolomon:21,dn:26,mt:39,mk:40,mrk:40,lk:41,jn:42,jhn:42,rom:44,rm:44,phil:49,php:49,philem:56,phlm:56,phm:56,jas:58,jm:58,"1pt":59,"2pt":60,"1jn":61,"2jn":62,"3jn":63,jud:64,jude:64,rv:65,revelations:65};
const low=s=>s.toLowerCase().replace(/[\s.]/g,"");
function bookIx(s){
  let k=low(s).replace(/^iii(?=[a-z]{2})/,"3").replace(/^ii(?=[a-z]{2})/,"2").replace(/^i(?=(sam|kin|chr|cor|the|tim|pet|joh))/,"1");
  if(k in ALIAS)return ALIAS[k];
  const e=NAMES.findIndex(n=>low(n)===k);if(e>=0)return e;
  if(k.length<3)return -1;
  const m=NAMES.map((n,i)=>low(n).startsWith(k)?i:-1).filter(i=>i>=0);return m.length===1?m[0]:-1;
}
/* "Romans 8:28-39 ESV" -> {book,ch,from,to,rest}; whole=true when nothing follows the reference */
function parseRef(s){
  const m=String(s).trim().replace(/^[(\[—–-]+\s*/,"").match(/^((?:[1-3]|I{1,3})?\s*[A-Za-z][A-Za-z.]*(?:\s+(?:of\s+)?(?:Solomon|Songs))?)\s*(\d+)?(?:\s*:\s*(\d+))?(?:\s*[-–—]\s*(\d+)(?::(\d+))?)?(.*)$/);
  if(!m)return null;const i=bookIx(m[1]);if(i<0)return null;
  const rest=m[6].replace(/^[\s)\].,]*(?:\(?\s*(?:ESV|English Standard Version|NIV|KJV|NKJV|NASB|CSB|NLT)\s*\)?)?[\s)\]]*/,"");
  const r={book:NAMES[i],ch:m[2]?+m[2]:null,from:m[3]?+m[3]:null,to:null,rest,exact:low(m[1])===low(NAMES[i])};
  if(r.from)r.to=m[4]&&!m[5]?+m[4]:r.from;
  if(BOOKS[i][1].length===1&&!r.from){if(r.ch>1||(r.ch&&m[4])){r.from=r.ch;r.to=m[4]?+m[4]:r.ch}r.ch=1}
  if(r.ch&&r.ch>BOOKS[i][1].length)return null;
  return r;
}
const SMALL=/^(with|from|into|through|over|that|upon|your|their|under|about|than|against|toward|between|among)$/i;
function isHeading(l){
  if(/^chapter\s+\d+$/i.test(l))return true;
  if(/\d/.test(l)||/[.,;:?!”"’)—–-]$/.test(l)||/^selah$/i.test(l))return false;
  const w=l.split(/\s+/);
  return w.length<=12&&/^[A-Z“‘]/.test(l)&&w.every(x=>x.length<4||SMALL.test(x)||/^[^A-Za-z]*[A-Z]/.test(x));
}
function parseSection(ref,lines,removed){
  const text=lines.filter(l=>{if(isHeading(l)){removed.push(l);return false}return true}).join(" ");
  const tk=text.split(/\s+/).filter(Boolean).map(t=>{const m=t.match(/^(\d+)(?::(\d+))?([^\d,.:;].*)?$/);return m?{t,n:+(m[2]||m[1]),c:m[2]?+m[1]:null,r:m[3]||""}:{t}});
  const next=(i,set)=>{for(let j=i+1;j<tk.length;j++)if(tk[j].n!=null&&set.includes(tk[j].n))return tk[j].n;return null};
  const out=[];let ch=ref.ch||1,cur=null,exp=0;const pre=[];
  const start=(c,from)=>{ch=c;cur={book:ref.book,ch:c,from,v:[]};out.push(cur);exp=from};
  const push=t=>{cur.v.push(t?[t]:[]);exp++};
  tk.forEach((k,i)=>{
    if(k.n!=null){const n=k.n;
      if(k.c!=null){
        if(!cur||k.c===ch+1){start(k.c,n);push(k.r);return}
        if(k.c===ch&&n===exp){push(k.r);return}
      }else if(!cur){
        if(ref.from){
          if(n===ref.from||(ref.from===1&&n===ch)){start(ch,ref.from);push(k.r);return}
          if(n===ref.from+1&&pre.length){start(ch,ref.from);push(pre.join(" "));pre.length=0;push(k.r);return}
        }else{
          const la=next(i,[2,n+1]);
          if(n===1||(la===2&&(n===ch||!ref.ch))||(la==null&&n===ch)){start(ref.ch||n,1);push(k.r);return}
          if(la===n+1){start(ch,n);push(k.r);return}
        }
      }else if(n===exp){push(k.r);return}
      else if(!ref.from&&(n===ch+1||n===1)&&next(i,[2,exp])===2){start(ch+1,1);push(k.r);return}
      else if(n===exp+1&&next(i,[exp,n+1])===n+1){push("");push(k.r);return}
    }
    if(cur)cur.v[cur.v.length-1].push(k.t);else pre.push(k.t);
  });
  if(!cur&&pre.length&&ref.from){start(ch,ref.from);push(pre.join(" "))}
  else if(pre.length&&cur)removed.push(pre.join(" "));
  return out.map(p=>({...p,verses:p.v.map(a=>a.join(" ").trim())}));
}
/* Pasted text (one passage, many chapters, or a list of references) -> passages */
function parsePaste(raw,refInput){
  const lines=String(raw).replace(/\r/g,"").replace(/[\u00a0\u2000-\u200a\u202f]/g," ").replace(/[\u200b\ufeff]/g,"")
    .replace(/\[?\[([^\]]*)\]\(https?:[^)]*\)\]?/g,(m,x)=>/^[a-zA-Z]{1,2}$/.test(x)?"":x)
    .replace(/\[(\d+(?::\d+)?)\]/g," $1 ").replace(/\[[a-z]{1,2}\]/gi,"").replace(/\([A-Z]{1,2}\)/g,"")
    .replace(/([.,;:?!”"’)])(\d+)(?=[A-Za-z“‘"])/g,(m,a,b)=>a===":"&&/\d/.test(b)&&b.length<1?m:a+" "+b)
    .split("\n").map(l=>l.trim()).filter(Boolean);
  const removed=[],secs=[];let cur={ref:null,l:[]},skip=false;secs.push(cur);
  const link=String(raw).match(/biblegateway\.com\/passage\/\?search=([^&)\s]+)/i);let hint=null;
  if(link)try{hint=parseRef(decodeURIComponent(link[1].replace(/\+/g," ")))}catch(e){}
  const given=refInput?parseRef(refInput):hint&&!hint.from?hint:null;
  for(const l of lines){
    const r=/^\W*([1-3]|I{1,3})?\s*[A-Za-z]/.test(l)?parseRef(l):null;
    if(r&&((!r.rest&&(r.ch&&/\d/.test(l)||r.exact))||(r.from&&/\d:\d/.test(l.slice(0,40))))){skip=false;cur={ref:r,l:r.rest?[r.rest.replace(/^[-–—:]\s*/,"")]:[]};secs.push(cur);continue}
    if(/^(footnotes?|cross[- ]references?)\b/i.test(l))skip=true;
    if(skip||/^https?:/i.test(l)||/^(scripture quotations|the holy bible|copyright|©|\(?(ESV|English Standard Version)\)?$)/i.test(l))continue;
    const t=l.match(/^(.*\S)\s*[(—–-]\s*((?:[1-3]\s*)?[A-Za-z. ]+\d+:\d+(?:[-–]\d+)?)(?:\s*,?\s*ESV)?\s*\)?$/);
    const tr=t&&parseRef(t[2]);
    if(tr&&!cur.ref){cur.l.push(t[1]);cur.ref=tr;cur={ref:null,l:[]};secs.push(cur);continue}
    cur.l.push(l);
  }
  let list=secs.filter(s=>s.l.length||s.ref);
  /* reference written after each quote instead of before */
  if(list.length>1&&!list[0].ref&&list[0].l.length&&!list[list.length-1].l.length&&!given){
    list=list.slice(1).map((s,i)=>({ref:s.ref,l:list[i].l}));
  }
  list=list.filter(s=>s.l.length);
  if(given&&list.length===1&&(refInput||!list[0].ref))list[0].ref=given;
  const out=[];let need=false;
  for(const s of list){
    const r=s.ref||given;if(!r){need=true;continue}
    out.push(...parseSection(r,s.l,removed));
  }
  /* merge a repeated heading for the same chapter */
  const pas=[];for(const p of out){const q=pas[pas.length-1];if(q&&q.book===p.book&&q.ch===p.ch&&p.from===q.from+q.verses.length)q.verses.push(...p.verses);else pas.push({book:p.book,ch:p.ch,from:p.from,verses:p.verses})}
  for(const p of pas){const n=count(p.book,p.ch);p.n=n;p.whole=p.from===1&&p.verses.length>1&&(p.verses.length>=n||!list.some(s=>(s.ref||given)?.from));p.to=p.from+p.verses.length-1}
  return{pas:pas.filter(p=>p.verses.some(Boolean)),removed,need,badRef:!!refInput&&!given};
}
const count=(b,c)=>BOOKS.find(x=>x[0]===b)?.[1][c-1]||0;
