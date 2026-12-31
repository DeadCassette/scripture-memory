/* ---- comparing a spoken recitation with the saved text ---- */
const nw=w=>String(w).normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g,"");
const HOM={};"to too two|their there theyre|for four fore|by buy bye|sun son|suns sons|one won|know no|knows nose|knew new|here hear|right write rite|seen scene|so sew sow|our hour|you ewe|would wood|through threw|whole hole|peace piece|reign rain rein|prophet profit|prophets profits|altar alter|pray prey|prays praise preys|bear bare|heir air|heirs airs|holy wholly|whos whose|principal principle|principles principals|passed past|led lead|sea see|be bee|in inn|might mite|i eye aye|do due dew|council counsel|vain vein|way weigh|week weak|wait weight|sight site cite|steal steel|soul sole|souls soles|heal heel|made maid|male mail|great grate|bread bred|blew blue|night knight|o oh owe|yoke yolk|not knot|ate eight|its it's|flesh fleshed|toward towards|savior saviour".split("|").forEach((g,i)=>g.split(" ").forEach(w=>HOM[nw(w)]="~"+i));
const STOP=new Set("a an the this that these those them then than they there their he she his her him it its we us our you your i me my who whom whose which what when where was were is are be been am has have had do does did will would shall should could can may might must of in on at by to for from with into unto upon and but or nor not no so as if all any some one also even now therefore because since though".split(" "));
const COMMON=new Set("god lord jesus christ spirit father son holy scripture gentiles gentile law i he him his savior".split(" "));
const NUM={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
function numv(a){let t=0,c=0,ok=false;for(const w of a){if(w==="and"||w==="a"){continue}if(/^\d+$/.test(w)){c+=+w;ok=true}else if(w in NUM){c+=NUM[w];ok=true}else if(w==="hundred"){c=(c||1)*100;ok=true}else if(w==="thousand"){t+=(c||1)*1000;c=0;ok=true}else return null}return ok?t+c:null}
const digit=w=>/^\d+$/.test(w);
function lev(a,b){let p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=q}return p[b.length]}
const simr=(a,b)=>a&&b?1-lev(a,b)/Math.max(a.length,b.length):0;
const phon=s=>s.replace(/ph/g,"f").replace(/gh|h/g,"").replace(/ck|c|q/g,"k").replace(/z/g,"s").replace(/[aeiouy]+/g,"a").replace(/(.)\1+/g,"$1");
const negated=(a,b)=>["un","in","im","dis","non"].some(p=>a===p+b||b===p+a);
/* sounds enough alike that the microphone may be to blame */
const alike=(a,b)=>!negated(a,b)&&!(STOP.has(a)&&STOP.has(b))&&Math.min(a.length,b.length)>=5&&(simr(a,b)>=.75||simr(phon(a),phon(b))>=.85);

/* verses: [{v,t}] in order; said: transcript. Returns slips, each with a weight and whether it counts. */
function checkSpeech(verses,said,split){
  const W=[];verses.forEach(({v,t},k)=>{let start=true;for(const[i,w]of split(t).entries()){const n=nw(w);if(n){W.push({w,n,v,k,i,name:/^[^A-Za-z]*[A-Z]/.test(w)&&!start&&!COMMON.has(n.replace(/s$/,""))&&!COMMON.has(n)});start=false}if(/[.!?]["”’']*$/.test(w))start=true}});
  const S=split(said).map(w=>({w,n:nw(w)})).filter(x=>x.n&&!/^(u+[hm]+|e+r+m*|hm+|mm+)$/.test(x.n)).slice(0,9000);
  const N=W.length,M=S.length,h=w=>HOM[w]||w,wh=W.map(x=>h(x.n)),sh=S.map(x=>h(x.n)),memo=new Map();
  if(!N||!M)return{slips:[],first:0,heard:{},through:0,matched:0,spoken:M,stop:null,lost:false};
  const cost=(i,j)=>{const a=W[i].n,b=S[j].n;if(STOP.has(a)&&STOP.has(b))return 10;const k=a+" "+b;let c=memo.get(k);if(c==null){c=Math.abs(a.length-b.length)<4&&simr(a,b)>=.55?5:10;memo.set(k,c)}return c};
  const op=new Uint8Array((N+1)*(M+1)),rows=[];let best=0,bc=1e9;
  for(let i=0;i<=N;i++){const r=new Int32Array(M+1);
    for(let j=0;j<=M;j++){if(!i&&!j)continue;let c=1e9,o=0;const t=(x,y)=>{if(x<c){c=x;o=y}};
      if(i&&j){const p=rows[1<=i?rows.length-1:0];if(wh[i-1]===sh[j-1])t(p[j-1],1);
        if(j>1&&W[i-1].n===S[j-2].n+S[j-1].n)t(p[j-2],5);
        if(i>1&&W[i-2].n+W[i-1].n===S[j-1].n)t(rows[rows.length-2][j-1],6);
        if(digit(W[i-1].n))for(let k=1;k<7&&k<=j;k++)if(numv(S.slice(j-k,j).map(x=>x.n))===+W[i-1].n)t(p[j-k],10+k);
        if(digit(S[j-1].n))for(let k=1;k<7&&k<=i;k++)if(numv(W.slice(i-k,i).map(x=>x.n))===+S[j-1].n)t(rows[rows.length-k][j-1],20+k);
        if(o!==1)t(p[j-1]+cost(i-1,j-1),2)}
      if(i)t(rows[rows.length-1][j]+6,3);if(!j&&i&&W[i-1].k!==W[i]?.k&&i<N)t(3,7); /* may begin at the start of any verse */if(j)t(r[j-1]+6,4);r[j]=c;op[i*(M+1)+j]=o}
    rows.push(r);if(rows.length>7)rows.shift();if(r[M]<=bc){bc=r[M];best=i}}
  /* stopping early is not the same as slipping, unless it's inside the last verse */
  const lastK=verses.length-1;const lastLen=W.filter(x=>x.k===lastK).length;
  if(best===0||W[best-1].k===lastK&&N-best<=lastLen/2)best=N;
  else{let j=M,n=0;while(j&&op[best*(M+1)+j]===4){j--;n++}if(n>5)best=N}
  let i=best,j=M,ev=[];
  while(i||j){const o=op[i*(M+1)+j];if(o===7)break;if(o===3)ev.push({a:--i,b:-1,bj:j});else if(o===4)ev.push({a:-1,b:--j,at:i,bj:j});else if(o===2)ev.push({a:--i,b:--j,bj:j});
    else{const da=o===6?2:o>20?o-20:1,dv=o===5?2:o>10&&o<20?o-10:1;for(let k=0;k<da;k++)ev.push({a:--i,ok:true,b0:k===da-1?j-dv:j,b1:j});j-=dv}}
  const first=W[Math.min(i,N-1)].k;
  ev.reverse();
  const hit={},tot={};let matched=0;for(const e of ev)if(e.a>=0){const k=W[e.a].k;tot[k]=(tot[k]||0)+1;if(e.ok){hit[k]=(hit[k]||0)+1;matched++}}
  const upto=W[best-1].k,gone=k=>tot[k]>=4&&(hit[k]||0)/tot[k]<.25;
  let run=0,lost=false;for(let k=first;k<=upto;k++){run=gone(k)?run+1:0;if(run>=3)lost=true}
  const slips=[];let g=null,okSince=0,seen=false;
  const close=()=>{if(!g)return;const A=g.A,B=g.B;const x=g;g=null;
    if(!A.length){const b=B.map(q=>S[q].n).join(" "),n=B.length,f=B[0];
      if(!seen&&!x.after)return; if(!x.after)return; /* before the start, or after the end */
      if(S.slice(f+n,f+2*n).map(q=>q.n).join(" ")===b||S.slice(Math.max(0,f-n),f).map(q=>q.n).join(" ")===b)return} /* a restart */
    const ja=A.map(q=>W[q].n).join(""),jb=B.map(q=>S[q].n).join("");
    const maybe=A.length>0&&B.length>0&&((A.length===1&&W[A[0]].name&&B.length<5)||(A.length<4&&alike(ja,jb))||(/\d/.test(ja+jb)&&A.length<6));
    slips.push({k:x.k,A,B,at:x.at,maybe,count:!maybe,bS:x.bS,bE:x.bE,w:Math.max(A.length,B.length)>5?2:1,gap:x.gap})};
  let gap=99,skipK=new Set();
  ev.forEach((e,ix)=>{
    const k=e.a>=0?W[e.a].k:W[Math.min(best-1,Math.max(0,e.at))].k;
    if(gone(k)){close();gap=99;if(!skipK.has(k)&&e.a>=0){skipK.add(k);slips.push({k,skip:true,A:[],B:[],count:true,w:2,gap:99})}return}
    if(e.ok){close();gap++;seen=true;return}
    if(g&&g.k!==k&&e.a>=0)close();
    if(!g){g={k,A:[],B:[],at:e.a>=0?e.a:e.at,gap,after:false,bS:e.bj};gap=0}
    if(e.a>=0)g.A.push(e.a);if(e.b>=0)g.B.push(e.b);g.bE=e.bj+(e.b>=0);
    g.after=seen&&ev.slice(ix+1).some(y=>y.a>=0);
  });close();
  /* two slips with a single right word between them are one slip, such as swapped words */
  const out=[];for(const s of slips){const p=out[out.length-1];
    if(p&&!p.skip&&!s.skip&&!p.maybe&&!s.maybe&&p.k===s.k&&s.gap<=1){const mid=[];const from=p.A.length?p.A[p.A.length-1]+1:p.at,to=s.A.length?s.A[0]:s.at;for(let q=from;q<to;q++)mid.push(q);
      p.A=[...p.A,...mid,...s.A];p.bE=s.bE;p.B=Array.from({length:p.bE-p.bS},(_,q)=>p.bS+q);p.w=Math.max(p.A.length,p.B.length)>5?2:1}
    else out.push(s)}
  const T=(a,b)=>W.slice(Math.max(0,a),b).map(x=>x.w).join(" ");
  /* which words were heard for which verse */
  const heard={};let hk=first;for(const e of ev){if(e.a>=0)hk=W[e.a].k;const h=heard[hk]=heard[hk]||[];if(e.ok)for(let q=e.b0;q<e.b1;q++)h.push(S[q].w);else if(e.b>=0)h.push(S[e.b].w)}
  return{matched,spoken:M,lost,first,heard:Object.fromEntries(Object.entries(heard).map(([k,x])=>[verses[k].v,x.join(" ")])),stop:upto<lastK||best<N?verses[upto].v:null,
    /* the very end was reached, not just started */
    ended:best===N&&(hit[lastK]||0)/lastLen>=.7&&ev.some(e=>e.ok&&e.a>=N-2),cut:best<N&&W[best].k===upto,through:upto+1,
    slips:out.map(s=>{const v=verses[s.k].v;if(s.skip)return{v,skip:true,count:true,w:2};const f=s.A.length?s.A[0]:s.at,t=s.A.length?s.A[s.A.length-1]+1:s.at;let lo=f,hi=t;while(lo>0&&f-lo<4&&W[lo-1].k===s.k)lo--;while(hi<N&&hi-t<4&&W[hi].k===s.k)hi++;
      return{v,pre:T(lo,f),text:T(f,t),post:T(t,hi),said:s.B.map(q=>S[q].w).join(" "),maybe:s.maybe,count:s.count,w:s.w,ix:s.A.length?s.A.map(q=>W[q].i):W[s.at]?.k===s.k?[W[s.at].i]:[]}})};
}
