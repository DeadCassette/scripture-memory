/* ---- random verses: one reference at a time, from every passage or a single book ----
   Each verse is saved to its own passage as practice, just like typing or reciting it there. */
const Random=(()=>{
  const X={on:false};let q=[],at=0,x=null,right=0,missed=[],how="type",w=0,tries=0,hits={},done=false,lastRun=null;
  const store=(k,d)=>{const v=localStorage.getItem("rnd:"+k);return v??d},keepS=(k,v)=>localStorage.setItem("rnd:"+k,v);
  function pool(){
    const b=$("rnb").value,k=$("rnk").value,out=[];
    for(const c of all()){if(b&&c.book!==b)continue;const h=health(c),st=new Set(c.star||[]);
      for(let v=vfrom(c),n=v+vs(c.id).length;v<n;v++)if(vtext(c,v)&&(k==="star"?st.has(v):k==="known"?h.has(v):h.get(v)?.left>0))out.push({id:c.id,v})}
    const seen=new Set();return out.filter(o=>{const r=vref(get(o.id),o.v);return!seen.has(r)&&seen.add(r)}); /* a verse saved twice is asked once */
  }
  const count=()=>{const n=pool().length,k=$("rnk").value;$("rnc").textContent=n?plural(n,"verse")+" to draw from.":k==="star"?"No starred verses here yet. Tap Full on any verse box to star it.":k==="known"?"No verses known here yet.":"No green verses here right now. Review a passage to turn some green.";$("rngo").disabled=!n};
  X.render=()=>{
    if(X.on)return;$("rnplay").hidden=true;$("rnset").hidden=false;$("rnend").hidden=!lastRun;if(lastRun)$("rnend").innerHTML=lastRun;
    const bs=[...new Set(all().filter(c=>vs(c.id).length).sort((a,b)=>pos(a)-pos(b)).map(c=>c.book))],was=$("rnb").value||store("book","");
    $("rnb").innerHTML=`<option value="">Every book</option>`+bs.map(b=>`<option${b===was?" selected":""}>${esc(b)}</option>`).join("");$("rnk").value=$("rnk").value||store("kind","green");count();
  };
  X.init=()=>{$("rnk").value=store("kind","green");$("rnh").value=store("how","type")};
  function start(){
    q=pool();if(!q.length)return;for(let i=q.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[q[i],q[j]]=[q[j],q[i]]}
    how=$("rnh").value;keepS("how",how);keepS("kind",$("rnk").value);keepS("book",$("rnb").value);at=right=0;missed=[];lastRun=null;X.on=true;$("rnset").hidden=true;$("rnend").hidden=true;$("rnplay").hidden=false;show();
  }
  const words=()=>toks(vtext(get(x.id),x.v)),skip=()=>{const W=words();while(w<W.length&&!key(W[w]))w++;return w>=W.length};
  function show(){
    x=q[at];const c=get(x.id);if(!c||!vtext(c,x.v)){next();return}
    w=tries=0;hits={};done=false;skip();$("rnpos").textContent=`${at+1} of ${q.length}${at?` · ${right} word-perfect`:""}`;$("rnref").textContent=vref(c,x.v);$("rnres").hidden=true;$("rnbef").hidden=true;$("rnbef").textContent="";$("rnmsg").textContent="";
    $("rnprev").hidden=!vtext(c,x.v-1);$("rntype").hidden=how!=="type";$("rnsay").hidden=how!=="say";$("rnrev").hidden=how!=="type";$("rnskip").hidden=false;X.star();
    if(how==="type"){draw();$("rni").value="";$("rni").focus({preventScroll:true})}else{$("rnt").value="";micUi($("rnmic"),$("rnmsg"),"off",Mic.why);$("rnt").focus({preventScroll:true})}
    scrollTo(0,0);
  }
  X.star=()=>{if(x&&get(x.id))$("rnstar").innerHTML=starBtn(get(x.id),x.v)};
  const draw=()=>{$("rnw").innerHTML=words().slice(0,w).map((t,i)=>hits[i]==="miss"?`<span class="x">${esc(t)}</span>`:esc(t)).join(" ")+"<u></u>";$("rnw").scrollTop=1e5};
  function step(miss){if(miss)hits[w]="miss";w++;tries=0;if(skip())finish(Object.values(hits).filter(k=>k==="miss").length);else draw()}
  function type(ch){const t=words()[w];if(done||!t)return;if(ch.toLowerCase()===key(t)){step(false);return}
    if(++tries>1){step(true);return}hits[w]="soft";const p=$("rnw");p.classList.remove("shake");void p.offsetWidth;p.classList.add("shake")}
  /* saves the verse and shows it. `was` is the passage before this verse, so changing the result doesn't count it twice. */
  let was=null;
  function finish(m,slips=[]){
    done=true;const c=get(x.id),b=was=was?.id===c.id&&was.v===x.v?was:{id:c.id,v:x.v,prac:c.prac||[],miss:c.miss||{},err:c.err};const base={...c,prac:b.prac},miss={...b.miss};if(m)miss[x.v]=m;else delete miss[x.v];
    patch(c,{prac:note(base,m?[]:[x.v],m?[x.v]:[]),miss,err:noteErr(c,{[x.v]:{miss:m>0,w:hits}},b.err)});
    missed=missed.filter(o=>o!==x);if(m)missed.push(x);right=0;right=at+1-missed.length-q.slice(0,at).filter(o=>o.skipped).length;
    $("rntype").hidden=$("rnsay").hidden=true;$("rnrev").hidden=$("rnskip").hidden=$("rnprev").hidden=true;$("rnres").hidden=false;const W=words();
    $("rnres").innerHTML=`<div class="fin${m?"":" yes"}"><b>${m?plural(m,how==="say"?"slip":"missed word"):"Word-perfect"}</b><p class="rnv">${W.map((t,i)=>hits[i]==="miss"?`<mark>${esc(t)}</mark>`:esc(t)).join(" ")}</p>${slips.length?`<ul class="slips">${slips.map(s=>`<li><div>${s.skip?"Skipped":`<mark>${s.text?esc(s.text):"＋"}</mark> <span class="sm mute">${!s.said?"Left out":s.text?"You said: "+esc(s.said):"Added: "+esc(s.said)}</span>`}</div></li>`).join("")}</ul>`:""}</div><div class="row"><button type="button" class="pri" id="rnnext">${at+1<q.length?"Next verse":"Finish"}</button>${m&&how==="say"?`<button type="button" id="rnok">I said it right</button>`:""}</div>`;
    $("rnnext").focus({preventScroll:true});
  }
  function check(){
    const c=get(x.id),t=vtext(c,x.v),said=$("rnt").value;if(!said.trim())return;Mic.stop();const r=checkSpeech([{v:x.v,t}],said,toks);
    if(!r.matched||r.matched/Math.max(1,r.spoken)<.25){$("rnmsg").textContent=`That doesn't sound like ${vref(c,x.v)}. Try again, or skip it.`;return}
    const bad=r.slips.filter(s=>s.count);for(const s of bad)if((s.ix||[]).length<6)for(const i of s.ix||[])hits[i]="miss";finish(bad.reduce((a,s)=>a+s.w,0),bad);
  }
  function next(){was=null;if(++at<q.length)show();else end()}
  function end(){
    Mic.stop();const n=Math.min(q.length,at+(done?1:0))-q.slice(0,at).filter(o=>o.skipped).length;X.on=false;was=null;
    lastRun=n?`<div class="fin yes"><b>${right} of ${plural(n,"verse")} word-perfect</b>${missed.length?`<p>Worth another look:</p><div class="row">${missed.map(o=>`<button type="button" data-open="${esc(o.id)}">${esc(vref(get(o.id),o.v))}</button>`).join("")}</div>`:""}<p class="sm mute">Saved to each passage. A verse you missed fades until you get it right.</p></div>`:null;x=null;X.render();scrollTo(0,0);
  }
  X.leave=()=>{if(X.on)end();lastRun=null};
  $("rnback").addEventListener("click",()=>go("library"));$("rnf").addEventListener("submit",e=>{e.preventDefault();start()});$("rnf").addEventListener("change",count);
  $("rni").addEventListener("input",e=>{const v=e.target.value;e.target.value="";for(const ch of v.normalize("NFD").replace(/[^\p{L}\p{N}]/gu,""))type(ch)});
  $("rnplay").addEventListener("click",e=>{const id=e.target.closest("button")?.id;if(!id)return;
    if(id==="rnnext")next();else if(id==="rnskip"){Mic.stop();x.skipped=true;next()}else if(id==="rnstop")end();else if(id==="rncheck")check();
    else if(id==="rnok"){hits={};finish(0)}
    else if(id==="rnrev"){step(true);if(!done)$("rni").focus({preventScroll:true})}
    else if(id==="rnprev"){$("rnbef").textContent=vtext(get(x.id),x.v-1);$("rnbef").hidden=false;$("rnprev").hidden=true;(how==="type"?$("rni"):$("rnt")).focus({preventScroll:true})}
    else if(id==="rnmic"){if(Mic.state!=="off"){Mic.stop();return}$("rnt").blur();Mic.start($("rnt").value,{state:(s,y)=>micUi($("rnmic"),$("rnmsg"),s,y),quiet:micQuiet($("rnmsg")),sound:()=>{if($("rnmsg").textContent)$("rnmsg").textContent=""},text:t=>{if(X.on&&!done)$("rnt").value=t}})}});
  $("rnt").addEventListener("input",()=>{$("rnmsg").textContent="";Mic.typed($("rnt").value)});
  return X;
})();
