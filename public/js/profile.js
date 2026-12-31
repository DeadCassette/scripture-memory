/* ---- what makes up a profile: photo, life verse and badge icons. Plus inviting someone to the app. ----
   Your own photo and life verse live in settings/profile, so they sync like the library and work offline.
   Only people in your groups can see them, through my_groups and group_photos. */
const prof=()=>Store.get("settings/profile")||{};
const isPic=s=>typeof s==="string"&&s.length<60000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s);
/* a round photo, or the first letter of the name */
const avatar=(name,pic,size)=>`<span class="av" style="--s:${size}px" aria-hidden="true">${isPic(pic)?`<img src="${pic}" alt="">`:esc([...String(name||"?").trim()][0]?.toUpperCase()||"?")}</span>`;
/* "acts 20.24" isn't a reference, "acts 20:24" becomes "Acts 20:24". Only ever a reference, never the words. */
function verseRef(s){
  const r=parseRef(s);if(!r||!r.ch||r.rest.trim()||/:.*:/.test(s))return null;const ch=BOOKS[NAMES.indexOf(r.book)][1],n=ch[r.ch-1];
  if(r.from!=null&&(r.from<1||r.to<r.from||r.to>n))return null;
  return`${r.book==="Psalms"?"Psalm":r.book} ${ch.length===1?r.from?"":"1":r.ch+(r.from?":":"")}${r.from?r.from+(r.to>r.from?"–"+r.to:""):""}`;
}
/* ---- badges as icons, in the same order as badges() in app.js ---- */
const ICONS=[
  '<path class="f" d="M2 9h20v6H2z"/><path class="f" d="M8 6.5h8v11H8z"/><path d="M11 12h7M4.6 12h.01M20 12h.01"/>',
  '<path class="f" d="M7.5 3c1 2.6 8 2.6 9 0L21 5.5l-2 5V17c-2 2.700-4.500 4-7 4s-5-1.300-7-4v-6.500l-2-5z"/><path d="M12 8v12M6.500 10.500c1.800 1.800 4 1.800 5.500 0 1.500 1.800 3.700 1.800 5.500 0M8 15h8"/>',
  '<path class="f" d="M7 3h7v9.500l6 3c1.300.700 2 1.700 2 3V20H7z"/><path d="M7 6.500h7M7 10h7M11 14l3-1.500M14 16l2.700-2M3 8h2M2 12h3M3 16h2"/>',
  '<path class="f" d="M12 2.500c3 1.800 5.800 2.500 8.500 2.500 0 8-2.500 13.500-8.500 16.500C6 18.500 3.500 13 3.500 5c2.700 0 5.500-.700 8.500-2.500z"/><path d="M12 6.500v10.500M8 10.500h8"/>',
  '<path class="f" d="M5 21V13a7 7 0 0 1 14 0v8h-4.500v-5H12v-3H8.500v8z"/><path d="M12 6V3M5 9.500C5.500 5 8.500 2.500 13 2.500c4.500 0 7.500 2.500 8.500 7"/>',
  '<path class="f" d="M20.500 3.500l-.7 4.200L10 17.500 6.500 14l9.800-9.800z"/><path d="M4.500 12.500l7 7M8 16l-4.500 4.500M16.500 7.500l-7.500 7.500"/>',
  '<path class="f" d="M3 13h18c0 4.500-3.500 7.500-9 7.500S3 17.500 3 13z"/><path d="M12 3v2M7.500 5.500v2M16.500 5.500v2M10 9v.01M14 9v.01M5 10v.01M19 10v.01"/>',
  '<path class="f" d="M6 3.500h12v14a3 3 0 0 0 3 3H9a3 3 0 0 1-3-3z"/><path d="M6 7.500H3v-1.500A2.500 2.500 0 0 1 6 3.500M9 13l2.200 2.200L15.500 10"/>',
  '<path class="f" d="M12 6c-2.500-2-5.500-2.500-9.500-2.500v14.500c4 0 7 .5 9.500 2.500 2.500-2 5.500-2.500 9.500-2.500V3.500C17.500 3.500 14.500 4 12 6z"/><path d="M12 6v14.500M5.500 8c1.500 0 2.700.3 4 .8M5.500 12c1.500 0 2.700.3 4 .8M18.500 8c-1.500 0-2.700.3-4 .8M18.500 12c-1.500 0-2.700.3-4 .8"/>',
  '<path class="f" d="M1.500 20.500L9 7l4 6.500 2.500-3.500 7 10.500z"/><path d="M6.500 11.500l2.500 1.500 2-2.200"/><circle class="f" cx="17.500" cy="5" r="2.300"/>',
  '<path class="f" d="M3 11h11v10H3z"/><path d="M1.500 11h14M7 21v-5h3v5M8.500 8V5M6.500 6.500L8.500 4l2 2.500M17 6.500c1.500 1 1.500 4 0 5M19.500 4c3 2.500 3 7.500 0 10"/>',
  '<path class="f" d="M12 21C5 16 2.500 12.500 2.500 8.500A5 5 0 0 1 12 6.500a5 5 0 0 1 9.500 2C21.500 12.500 19 16 12 21z"/><path d="M12 9.500v7M9.500 12h5"/>'];
/* icons only. Tapping one says what it is and how it's earned. */
const medals=(list,from,intro)=>`<div class="mds"><div class="row">${list.map(([t,d,g,i])=>`<button type="button" class="md${g?" got":""}" aria-label="${esc(t)}${g?", earned":", not earned yet"}" title="${esc(t)}" data-in="${esc(intro)}" data-md="<b>${esc(t)}</b> ${esc(esc(d))}${g?" · Earned":""}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[i??from]??""}</svg></button>`).join("")}</div><p class="sm mute" role="status">${intro}</p></div>`;
document.addEventListener("click",e=>{const b=e.target.closest("[data-md]");if(!b)return;const w=b.closest(".mds");const open=!b.classList.contains("on");w.querySelectorAll(".md").forEach(x=>x.classList.toggle("on",open&&x===b));w.querySelector("p").innerHTML=open?b.dataset.md:b.dataset.in});
/* ---- history: which verses on which day, for the past year. The same list whether it's mine or a friend's. ---- */
const myHistory=()=>{const y=addD(now(),-365);return all().map(c=>({book:c.book,ch:c.ch,from:c.from,to:c.to,days:(c.prac||[]).filter(x=>x.d>=y).map(x=>({d:x.d,v:[...x.ok,...x.no]})),done:(c.hist||[]).filter(x=>x.d>=y).map(x=>({d:x.d,by:x.by}))}))};
const spans=v=>{const o=[];for(const n of v){const l=o[o.length-1];if(l&&n===l[1]+1)l[1]=n;else o.push([n,n])}return o.map(([a,b])=>a===b?a:a+"–"+b).join(", ")};
function historyHtml(list,open){
  const by={},int=n=>Number.isInteger(n)&&n>0&&n<200,HOW={audio:"recited aloud",type:"typing test",parts:"done in parts",self:"reviewed"};
  for(const p of Array.isArray(list)?list:[]){
    const i=NAMES.indexOf(p?.book);if(i<0||!int(p.ch)||!BOOKS[i][1][p.ch-1])continue;const part=int(p.from)&&int(p.to),n=part?p.to-p.from+1:BOOKS[i][1][p.ch-1],name=(p.book==="Psalms"?"Psalm":p.book)+" "+p.ch+(part?":"+p.from+(p.to>p.from?"–"+p.to:""):""),d={};
    const at=x=>/^\d{4}-\d\d-\d\d$/.test(x?.d)?d[x.d]=d[x.d]||{v:[],how:""}:null;
    for(const x of p.days||[]){const o=at(x);if(o)o.v=[...new Set((x.v||[]).filter(int))].sort((a,b)=>a-b)}
    for(const x of p.done||[]){const o=at(x);if(o)o.how=HOW[x.by]||HOW.self}
    for(const[k,o]of Object.entries(d)){if(!o.v.length&&!o.how)continue;const w=n===1?"":!o.v.length||o.v.length>=n?plural(n,"verse"):(o.v.length===1?"verse ":"verses ")+spans(o.v);
      (by[k]=by[k]||[]).push({at:i*200+p.ch,h:`<li><b>${esc(name)}</b><span class="sm mute">${[w,o.how||"practiced"].filter(Boolean).join(" · ")}</span></li>`})}}
  const days=Object.keys(by).sort().reverse(),y=addD(now(),-1),row=k=>`<div class="hd"><h3>${k===now()?"Today":k===y?"Yesterday":parse(k).toLocaleDateString([],{weekday:"short",month:"short",day:"numeric",...(k.slice(0,4)===now().slice(0,4)?{}:{year:"numeric"})})}</h3><ul>${by[k].sort((a,b)=>a.at-b.at).map(x=>x.h).join("")}</ul></div>`;
  if(!days.length)return`<p class="mute">Nothing yet. Verses show up here on the day they're practiced.</p>`;
  return days.slice(0,7).map(row).join("")+(days.length>7?`<details class="more" id="hmore"${open?" open":""}><summary>${plural(days.length-7,"earlier day")}</summary>${days.slice(7).map(row).join("")}</details>`:"");
}
/* ---- choosing a photo: drag and zoom inside a circle. It's redrawn small here, which also drops location and other hidden details. ---- */
const Crop=(()=>{
  const S=384,OUT=192;let im=null,x=0,y=0,z=1,done=null,p=null;
  const cv=()=>$("phc");
  function draw(){const k=Math.max(S/im.width,S/im.height)*z,w=im.width*k,h=im.height*k;x=Math.max((S-w)/2,Math.min((w-S)/2,x));y=Math.max((S-h)/2,Math.min((h-S)/2,y));if(w<=S)x=0;if(h<=S)y=0;
    const c=cv().getContext("2d");c.fillStyle="#fff";c.fillRect(0,0,S,S);c.imageSmoothingQuality="high";c.drawImage(im,(S-w)/2+x,(S-h)/2+y,w,h)}
  async function load(f){try{return await createImageBitmap(f,{imageOrientation:"from-image"})}catch(e){}
    const u=URL.createObjectURL(f);try{const i=new Image();i.src=u;await i.decode();return i}finally{setTimeout(()=>URL.revokeObjectURL(u),5000)}}
  async function open(f,cb){
    try{im=await load(f);if(!im.width)throw 0}catch(e){toast("That file couldn't be opened as a photo. Try another.");return}
    x=y=0;z=1;done=cb;$("pho").innerHTML=`<form id="phf"><h2>Your photo</h2><canvas id="phc" width="${S}" height="${S}" tabindex="0" role="img" aria-label="Your photo in a circle. Drag it, or use the arrow keys, to move it."></canvas><label class="f">Zoom<input id="phz" type="range" min="1" max="4" step=".01" value="1"></label><p class="sm mute">Drag the photo to move it.</p><div class="row foot"><button class="pri">Use photo</button><button type="button" data-phx>Cancel</button></div></form>`;
    $("pho").showModal();draw();
  }
  const d=$("pho");
  d.addEventListener("pointerdown",e=>{if(e.target.id==="phc"){p=[e.clientX,e.clientY];e.target.setPointerCapture(e.pointerId)}});
  d.addEventListener("pointermove",e=>{if(!p)return;const k=S/cv().getBoundingClientRect().width;x+=(e.clientX-p[0])*k;y+=(e.clientY-p[1])*k;p=[e.clientX,e.clientY];draw()});
  for(const n of["pointerup","pointercancel"])d.addEventListener(n,()=>{p=null});
  d.addEventListener("input",e=>{if(e.target.id==="phz"){const o=z;z=+e.target.value;x*=z/o;y*=z/o;draw()}});
  d.addEventListener("keydown",e=>{const m={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];if(m&&e.target.id==="phc"){e.preventDefault();x+=m[0];y+=m[1];draw()}});
  d.addEventListener("click",e=>{if(e.target.closest("[data-phx]"))d.close()});
  d.addEventListener("submit",e=>{e.preventDefault();const o=document.createElement("canvas");o.width=o.height=OUT;const c=o.getContext("2d");c.imageSmoothingQuality="high";c.drawImage(cv(),0,0,OUT,OUT);const u=o.toDataURL("image/jpeg",.82);d.close();if(isPic(u))done(u);else toast("That photo didn't work. Try another.")});
  d.addEventListener("close",()=>{im?.close?.();im=null;p=null});
  return{open};
})();
/* ---- inviting someone to the app. It opens your own email or messages, so nothing is sent from here and no address is kept. ---- */
const appUrl=()=>location.origin+location.pathname;
function inviteText(g){
  return`Hi! I've been using this app to memorize Scripture, and I'd love for you to try it. It's free.

${appUrl()}

How to set it up:

1. Put it on your phone.
iPhone: open the link in Safari, tap Share, then Add to Home Screen.
Android: open it in Chrome, tap the three-dot menu, then Add to Home screen or Install app.
On a computer, just open the link.

2. Open the app from its new icon. Go to Account, tap "Create a new account", and use your email and a password. This saves your progress on all your devices.

3. Go to Add and paste a passage from your Bible, like Psalm 23 or Jude, with its verse numbers.

4. Tap the passage in your Library. Recite it aloud or take the typing test, and the app tells you when to review it.
${g?`
5. Join my group, "${g.name}". Go to Friends, tap "Join with a code", and enter: ${g.code}
`:""}
It works offline too.`}
let invFor="";
function rInvite(){
  const box=$("inv");box.hidden=!!Friends.who&&!!Account.user;const gs=Account.user?Friends.groups||[]:[],key=JSON.stringify(gs.map(g=>[g.id,g.name,g.code]));if(key===invFor&&$("invt").value)return;
  if(box.contains(document.activeElement))return;invFor=key; /* don't undo someone's edits */
  const s=$("invg"),was=s.value;s.innerHTML=gs.map(g=>`<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("")+`<option value="">No group, just the app</option>`;if(was&&gs.some(g=>g.id===was))s.value=was;
  $("invgl").hidden=!gs.length;$("invt").value=inviteText(gs.find(g=>g.id===s.value));$("invsh").hidden=!navigator.share;
}
$("invg").addEventListener("change",()=>{$("invt").value=inviteText((Friends.groups||[]).find(g=>g.id===$("invg").value))});
const inviteMail=()=>`mailto:${encodeURIComponent($("inve").value.trim()).replace(/%40/g,"@")}?subject=${encodeURIComponent("Memorize Scripture with me")}&body=${encodeURIComponent($("invt").value.replace(/\r?\n/g,"\r\n"))}`;
$("invf").addEventListener("submit",e=>{e.preventDefault();location.href=inviteMail()});
$("inv").addEventListener("click",async e=>{const a=e.target.closest("[data-inv]")?.dataset.inv,t=$("invt").value;if(!a)return;
  if(a==="share"){try{await navigator.share({text:t})}catch(x){if(x?.name!=="AbortError")toast("Sharing didn't open. Copy the message instead.")}}
  else try{await navigator.clipboard.writeText(t);toast("Invite copied. Paste it in a message.")}catch(x){$("invt").focus();$("invt").select();toast("Copying was blocked. The message is selected, so you can copy it yourself.")}});
