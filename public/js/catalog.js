/* ---- choose chapters instead of pasting ----
   The Berean Standard Bible is public domain, so its text ships with the app and adds in one tap.
   The ESV is copyrighted: the app only links to it, and people paste their own copy. */
const NT=BOOKS.slice(39),TR={BSB:"Berean Standard Bible",ESV:"English Standard Version"};
let catBook="",catTr="BSB",catBusy=false,esvWait=null;try{catTr=localStorage.getItem("ct:tr")==="ESV"?"ESV":"BSB"}catch(e){}
const catCache={},slug=b=>b.toLowerCase().replace(/ /g,"-");
const inLib=(b,ch)=>same({book:b,ch,whole:true});
async function bookText(b){if(catCache[b])return catCache[b];const r=await fetch(`bible/bsb/${slug(b)}.json`);if(!r.ok)throw Error("offline");return catCache[b]=await r.json()}
function rCat(){
  $("cattr").value=catTr;const b=NT.find(x=>x[0]===catBook);
  $("cat").innerHTML=NT.map(([n,c])=>{const k=c.filter((_,i)=>{const x=inLib(n,i+1);return x&&vs(x.id).length}).length;
    return`<button type="button" class="bk${n===catBook?" on":""}" data-book="${n}" aria-expanded="${n===catBook}"><b>${n}</b><span>${k===c.length?"✓ All added":k?`${k} of ${c.length} added`:plural(c.length,"chapter")}</span></button>`+(n===catBook?`<div class="chs"><div class="row sp"><b>${n}</b>${k<b[1].length&&catTr==="BSB"&&c.length>1?`<button type="button" class="pri" data-cat="all"${catBusy?" disabled":""}>${k?`Add the other ${c.length-k}`:`Add all ${c.length} chapters`}</button>`:""}</div>
      <div class="chg">${c.map((v,i)=>{const x=inLib(n,i+1),got=x&&vs(x.id).length;return`<button type="button" class="${got?"got":""}" data-ch="${i+1}"${catBusy?" disabled":""} aria-label="${got?"Open":"Add"} ${n} ${i+1}, ${plural(v,"verse")}"><b>${got?"✓":"+"} ${i+1}</b><span>${v} v</span></button>`}).join("")}</div>
      <p class="sm mute">${catTr==="BSB"?"Tap a chapter to add it. Tap one with a check to open it.":"Tap a chapter to open it on ESV.org, then copy it and paste it below."}</p></div>`:"")}).join("");
  $("catnote").innerHTML=catTr==="BSB"?`The Berean Standard Bible is a modern translation in the public domain. <a href="https://berean.bible" target="_blank" rel="noopener">berean.bible</a>`:`The ESV is copyrighted, so it can't be built in. You paste your own copy, one chapter or a whole book at a time.`;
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
  const b=catBook;catBusy=true;rCat();
  try{const t=await bookText(b),r=await addPassages(chs.map(ch=>({book:b,ch,whole:true,from:1,to:t[ch-1].length,verses:t[ch-1]})),$("catst").value,"BSB");
    toast(chs.length===1?`Added ${b} ${chs[0]}.`:`Added ${chs.length} chapters of ${b}.`,r.made.length===chs.length?async()=>{for(const[c,id]of r.made){await db.doc(c+"/"+id).delete();await db.doc("texts/"+id).delete()}}:null)}
  catch(e){toast(navigator.onLine&&e.message!=="offline"&&e.name!=="TypeError"?"Couldn't add that. Try again in a moment.":"Adding new chapters needs internet. Everything already in your library works offline.")}
  catBusy=false;rCat();
}
document.addEventListener("click",e=>{
  const k=e.target.closest("[data-book]"),c=e.target.closest("[data-ch]");
  if(k){catBook=catBook===k.dataset.book?"":k.dataset.book;rCat();document.querySelector(`[data-book="${catBook}"]`)?.scrollIntoView({block:"nearest"});return}
  if(e.target.closest('[data-cat="all"]')){const b=NT.find(x=>x[0]===catBook);catAdd(b[1].map((_,i)=>i+1).filter(ch=>{const x=inLib(catBook,ch);return!(x&&vs(x.id).length)}));return}
  if(!c)return;const ch=+c.dataset.ch,x=inLib(catBook,ch);
  if(x&&vs(x.id).length){open(x.id);return}
  if(catTr==="BSB"){catAdd([ch]);return}
  const one=NT.find(b=>b[0]===catBook)[1].length===1,ref=one?catBook:`${catBook} ${ch}`;esvWait={book:catBook,ch};
  $("ref").value=ref;$("st").value=$("catst").value;$("esvgo").hidden=false;$("esvgo").innerHTML=`<b>Add ${esc(ref)} from the ESV</b><ol><li><a href="https://www.esv.org/${encodeURIComponent(ref).replace(/%20/g,"+")}/" target="_blank" rel="noopener">Open ${esc(ref)} on ESV.org</a></li><li>Select the chapter, with its verse numbers, and copy it.</li><li>Paste it in the box below and check the verse count.</li></ol>`;
  rPrev();$("esvgo").scrollIntoView({block:"start"});
});
document.addEventListener("change",e=>{if(e.target.id==="cattr"){catTr=e.target.value;try{localStorage.setItem("ct:tr",catTr)}catch(x){}rCat()}});
