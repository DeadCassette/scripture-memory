/* ---- My New Testament: a container for every chapter ----
   Each person pastes their own ESV once, a book at a time. The text sits in texts/<book-chapter> without being in
   the library, and chapters are added to the library from there. It is private to the person who pasted it. */
const NT=BOOKS.slice(39),slug=(b,ch)=>(b+"-"+ch).toLowerCase().replace(/[^a-z0-9]+/g,"-"),ntCount=NT.reduce((s,b)=>s+b[1].length,0);
let catBook="",catBusy=false,catGot=null,catRep=false;
const inLib=(b,ch)=>same({book:b,ch,whole:true});
const kept=(b,ch)=>{const x=inLib(b,ch);if(x&&vs(x.id).length)return vs(x.id);const t=T[slug(b,ch)]?.verses;return t?.length?t:null};
const learning=(b,ch)=>{const x=inLib(b,ch);return x&&vs(x.id).length?x:null};
const bookOf=n=>NT.find(b=>b[0]===n);
function rCat(){
  const have=([n,c])=>c.filter((_,i)=>kept(n,i+1)).length,tot=NT.reduce((s,b)=>s+have(b),0),b=bookOf(catBook);
  $("catall").hidden=!!b;$("catone").hidden=!b;
  if(!b){$("cattot").innerHTML=`<div class="xpb"><i style="width:${tot/ntCount*100}%"></i></div><span class="sm mute">${tot} of ${ntCount} chapters have text</span>`;
    $("cat").innerHTML=NT.map(x=>{const k=have(x),l=x[1].filter((_,i)=>learning(x[0],i+1)).length,n=x[1].length;return`<button type="button" class="bk${k===n?" full":k?" some":""}" data-book="${x[0]}"><b>${x[0]}</b><span>${k===n?"✓ Text ready":k?`${k} of ${n} have text`:plural(n,"chapter")+", empty"}${l?` · ${l} in library`:""}</span></button>`}).join("");return}
  const[n,c]=b,k=have(b),wait=c.map((_,i)=>i+1).filter(ch=>kept(n,ch)&&!learning(n,ch)),miss=c.map((_,i)=>i+1).filter(ch=>!kept(n,ch)),one=c.length===1;
  $("cath").textContent=n;$("catadd").hidden=!wait.length;$("catadd").disabled=catBusy;$("catadd").textContent=one?"Add to library":wait.length===c.length?`Add all ${c.length} to library`:`Add ${plural(wait.length,"chapter")} to library`;
  $("chs").innerHTML=c.map((v,i)=>{const l=learning(n,i+1),t=kept(n,i+1);return`<button type="button" class="${l?"got":t?"":"none"}" data-ch="${i+1}"${catBusy?" disabled":""} aria-label="${n} ${i+1}: ${l?"in your library, open it":t?"add to library":"no text yet"}"><b>${l?"✓ ":t?"+ ":""}${i+1}</b><span>${l?"in library":t?"add":"empty"}</span></button>`}).join("");
  $("shbox").hidden=$("shsave").hidden=!miss.length&&!$("shp").value&&!catRep;$("catrep").hidden=!k;$("catrep").textContent=catRep?"Cancel replacing":"Replace text";
  $("shl").innerHTML=catRep?`Paste the new text for ${one?n:"any chapters of "+n}`:k?`Paste the ${miss.length===1?"missing chapter":"missing chapters"}: ${miss.join(", ")}`:`Paste ${one?n:"all of "+n}`;
  const q=one?n:miss.length===c.length||catRep?`${n} 1-${c.length}`:miss.length?`${n} ${miss[0]}`:n;
  $("shgo").innerHTML=`Copy it from <a href="https://www.biblegateway.com/passage/?search=${encodeURIComponent(q)}&version=ESV" target="_blank" rel="noopener">Bible Gateway</a> or <a href="https://www.esv.org/${encodeURIComponent(one?n:n+" "+(miss[0]||1)).replace(/%20/g,"+")}/" target="_blank" rel="noopener">ESV.org</a>, with verse numbers on. If a long book is cut off, paste it in parts.${catRep?" Check the edition first: these sites may show the 2025 ESV. You'll see which verses change before you save.":""}`;
  const nx=NT.slice(NT.indexOf(b)+1).concat(NT).find(x=>x[0]!==n&&have(x)<x[1].length);$("catnext").hidden=!!miss.length||!nx;if(nx){$("catnext").textContent=`Next: ${nx[0]} →`;$("catnext").dataset.book=nx[0]}
}
/* read the paste and say which containers it fills, before anything is saved */
function rShelf(){
  const raw=$("shp").value;catGot=null;$("shsave").disabled=true;$("shsave").textContent="Save text";if(!raw.trim()){$("shprev").innerHTML="";return}
  let r=parsePaste(raw,"");if(!r.pas.length||r.need)r=parsePaste(raw,catBook);
  const nt=r.pas.filter(p=>p.whole&&bookOf(p.book)),old=catRep?[]:nt.filter(p=>learning(p.book,p.ch)),go=catRep?nt:nt.filter(p=>!learning(p.book,p.ch)),off=go.filter(p=>p.verses.length!==p.n),other=r.pas.length-nt.length;
  const list=a=>{const by={};a.forEach(p=>(by[p.book]=by[p.book]||[]).push(p.ch));return Object.entries(by).map(([b,c])=>`${b} ${c.join(", ")}`).join("; ")};
  /* which verses would read differently, ignoring punctuation and capitals */
  const flat=t=>toks(t||"").map(nw).filter(Boolean).join(" "),had=go.filter(p=>kept(p.book,p.ch)),df=had.map(p=>{const o=kept(p.book,p.ch),v=[];for(let i=0;i<Math.max(o.length,p.verses.length);i++)if(flat(o[i])!==flat(p.verses[i]))v.push(i+1);return{p,v}}).filter(x=>x.v.length);
  const chg=!had.length?"":df.length?`<p><b>${plural(df.reduce((s,x)=>s+x.v.length,0),"verse")} will read differently:</b> ${esc(df.map(x=>`${x.p.book} ${x.p.ch}:${x.v.length>12?x.v.slice(0,12).join(", ")+" and more":x.v.join(", ")}`).join("; "))}</p>`:`<p class="sm mute">The wording matches what you already have.</p>`;
  $("shprev").innerHTML=go.length||old.length?(go.length?`<p><b>${go.length===1?"1 chapter":go.length+" chapters"} found:</b> ${esc(list(go))}${off.length?"":" ✓ Every verse count is right."}</p>`:"")
    +chg+off.map(p=>`<p class="warn sm">${esc(p.book)} ${p.ch} has ${p.verses.length} verses, and it usually has ${p.n}. Check that nothing was cut off.</p>`).join("")
    +(old.length?`<p class="sm mute">Already in your library, so left alone: ${esc(list(old))}</p>`:"")+(other?`<p class="sm mute">${plural(other,"shorter passage")} left out. Use “Paste something else” for those.</p>`:"")
    :`<p class="warn">I couldn't find whole chapters in this. Copy it again with verse numbers on.</p>`;
  if(go.length){catGot=go;$("shsave").disabled=false;$("shsave").textContent=`Save ${go.length===1?`${go[0].book} ${go[0].ch}`:go.length+" chapters"}`}
}
async function saveShelf(){
  if(!catGot||catBusy)return;if(!db||!loaded){toast("Not ready yet. Try again in a moment.");return}
  const ps=catGot,rep=catRep,was=[];let n=0;catBusy=true;
  try{for(const p of ps){const id=inLib(p.book,p.ch)?.id||slug(p.book,p.ch);if(T[id])was.push([id,T[id]]);const t={verses:p.verses,from:1,saved:now(),tr:"ESV"};await db.doc("texts/"+id).set(t);T[id]=t;n++}
    $("shp").value="";catRep=false;const w=rep?"Replaced":"Saved";toast(ps.length===1?`${w} ${ps[0].book} ${ps[0].ch}.`:`${w} ${ps.length} chapters.`,rep&&was.length?async()=>{for(const[id,t]of was){T[id]=t;await db.doc("texts/"+id).set(t)}}:null)}
  catch(e){toast(`Saved ${n} of ${ps.length}. This device may be out of space.`)}
  catBusy=false;rShelf();rCat();
}
/* the shared way anything gets into the library: ps is a list of {book, ch, whole, from, to, verses} */
async function addPassages(ps,st,tr){
  let ord=Math.max(0,...all().map(c=>c.order||0));const ids=[],made=[];
  try{for(const p of ps){
    const ex=same(p),single=!p.whole&&p.from===p.to,coll=ex?ex.coll:single?"verses":"chapters";
    const id=ex?ex.id:(p.book+"-"+p.ch+(p.whole?"":"-"+p.from+(single?"":"-"+p.to))).toLowerCase().replace(/[^a-z0-9]+/g,"-");
    const tx={verses:p.verses,from:p.from,saved:now(),...(tr?{tr}:{})};
    if(!ex){const c={book:p.book,ch:p.ch,order:++ord,r0:0,last:null,s:null,ease:2.3,reps:0,lapses:0,hist:[],created:now()};
      if(!p.whole){c.from=p.from;c.to=p.to}if(single)c.ref=pnm(p);if(st==="learning")c.status="learning";
      await db.doc(coll+"/"+id).set(c);D[coll][id]={...c,id,coll};made.push([coll,id])}
    await db.doc("texts/"+id).set(tx);T[id]=tx;ids.push(id)}}
  catch(e){e.ids=ids;throw e}
  return{ids,made};
}
async function catAdd(chs){
  if(catBusy)return;if(!db||!loaded){toast("Not ready yet. Try again in a moment.");return}
  const b=catBook;catBusy=true;
  try{const r=await addPassages(chs.map(ch=>{const v=kept(b,ch);return{book:b,ch,whole:true,from:1,to:v.length,verses:v}}),$("catst").value,"ESV");
    toast(chs.length===1?`Added ${nm(get(r.ids[0]))} to your library.`:`Added ${chs.length} chapters of ${b} to your library.`,r.made.length?async()=>{for(const[c,id]of r.made)await db.doc(c+"/"+id).delete()}:null)}
  catch(e){toast("Couldn't add that. Try again in a moment.")}
  catBusy=false;rCat();
}
function pickBook(b){catBook=b;catRep=false;$("shp").value="";rShelf();rCat();$("add").scrollIntoView({block:"start"})}
document.addEventListener("click",e=>{
  const k=e.target.closest("[data-book]"),c=e.target.closest("[data-ch]");
  if(k){pickBook(k.dataset.book);return}
  if(e.target.id==="catback"){pickBook("");return}
  if(e.target.id==="catadd"){catAdd(bookOf(catBook)[1].map((_,i)=>i+1).filter(ch=>kept(catBook,ch)&&!learning(catBook,ch)));return}
  if(e.target.id==="catrep"){catRep=!catRep;$("shp").value="";rShelf();rCat();if(catRep)$("shp").focus();return}
  if(e.target.id==="shsave"){saveShelf();return}
  if(!c)return;const ch=+c.dataset.ch,x=learning(catBook,ch);
  if(x)open(x.id);else if(kept(catBook,ch))catAdd([ch]);else $("shp").focus();
});
document.addEventListener("input",e=>{if(e.target.id==="shp")rShelf()});
