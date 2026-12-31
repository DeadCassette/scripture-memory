/* ---- friend groups and following: opt-in, invite only. Members share a profile: display name, date joined and totals. Never an email or a passage. ---- */
const Friends=(()=>{
  const F={fol:null,groups:null,error:"",busy:false,sent:"",ask:"",who:"",from:"friends"},CK="fr:groups",PK="fr:photos",IK="jn:code",FK="fr:follows",FI="fl:code";
  const week=()=>{const d=new Date();return addD(now(),-((d.getDay()+6)%7))}; /* weeks start on Monday */
  F.week=week;
  F.code=()=>localStorage.getItem(IK)||"";
  F.invite=c=>localStorage.setItem(IK,String(c).toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,10));
  F.fcode=()=>localStorage.getItem(FI)||"";
  F.finvite=c=>{const x=String(c).toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,10);x?localStorage.setItem(FI,x):localStorage.removeItem(FI)};
  F.flink=c=>location.origin+location.pathname+"#follow-"+c;
  /* everyone whose profile I can open: people in my groups, and people who said yes to me */
  F.people=()=>{const m={};for(const x of F.fol?.following||[])if(x.ok)m[x.id]=x;for(const g of F.groups||[])for(const x of g.members)m[x.id]=x;return Object.values(m)};
  F.asks=()=>(F.fol?.followers||[]).filter(x=>!x.ok);
  F.dot=()=>{const n=Account.user?F.asks().length:0,a=$("navfr");a.classList.toggle("dot",n>0);a.setAttribute("aria-label",n?`Friends, ${plural(n,"follow request")}`:"Friends")};
  F.myName=()=>(F.groups||[]).flatMap(g=>g.members).find(m=>m.me)?.name||F.fol?.name||"";
  const show=()=>{F.dot();if(!$("friends").hidden)rFriends()};
  const why=(e,fn)=>{const m=String(e?.message||e),c=e?.code;return c==="PGRST202"||c==="42883"?fn==="rename_group"?"Renaming isn't switched on for this site yet.":/follow|person/.test(fn)?"Following isn't switched on for this site yet.":"Groups aren't switched on for this site yet.":/no such code/.test(m)?`${fn==="follow"?"Nobody":"No group"} has that code. Check it and try again.`:/that is you/.test(m)?"That's your own code. Send it to a friend instead.":/too many follows/.test(m)?"That's the most people allowed for now.":/group is full/.test(m)?"That group is full.":/too many groups/.test(m)?"You're in the most groups allowed. Leave one first.":/fetch|network/i.test(m)||!navigator.onLine?"You're offline. This is what we last saw.":"That didn't work. Try again in a moment."};
  const totals=()=>{const s=stats(),w=week();let points=0;for(const c of all())for(const x of log(c))if(x.d>=w&&x.d<=now())points+=x.p;return{week:w,points,level:s.level,streak:s.cur,verses:s.known,total:s.xp,best:s.best,days:s.days,badges:badges(s).flat().reduce((m,b,i)=>b[2]?m|1<<i:m,0)}};
  F.mine=totals;
  F.view=(who,from)=>{if(who===F.who)return;if(who&&!F.who)F.from=from==="account"?from:"friends";F.who=who;F.ask="";F.draft=null;F.hist=null;F.error="";if(document.activeElement?.closest?.("#frs"))document.activeElement.blur()};
  async function push(){if(!F.groups?.length&&!F.fol?.code||!loaded)return false;const t=totals(),k=JSON.stringify(t);if(k===F.sent)return false;await Account.rpc("set_score",{score:t});F.sent=k;return true}
  async function fetchGroups(){const u=Account.user?.id,g=await Account.rpc("my_groups",{this_week:week()});if(Account.user?.id!==u)return;F.groups=g||[];localStorage.setItem(CK,JSON.stringify(F.groups));
    try{const f=await Account.rpc("my_follows",{this_week:week()});if(Account.user?.id!==u)return;F.fol=f;localStorage.setItem(FK,JSON.stringify(f))}catch(e){if(e?.code==="PGRST202"||e?.code==="42883")F.fol=null;else if(!F.fol)throw e} /* an older database has no following yet */
    photos(u)}
  /* friends' photos are kept on this device and only fetched again when they change */
  const cache=()=>{if(!F.pics)try{F.pics=JSON.parse(localStorage.getItem(PK))||{}}catch(e){F.pics={}}return F.pics};
  /* a friend's history is asked for when their page opens, and never kept on this device */
  F.history=async id=>{const h=F.hist={id,list:null,error:""};try{h.list=await Account.rpc("group_history",{who:id})||[]}catch(e){h.error=!navigator.onLine||/fetch|network/i.test(String(e?.message||e))?"You're offline, so this can't load right now.":"This couldn't load. Try again in a moment."}if(F.hist===h)show()};
  F.pic=m=>m.me?prof().photo:m.photo?cache()[m.id]?.p:null;
  async function photos(u){
    const c=cache(),ms={};for(const m of F.people())if(!m.me&&m.photo)ms[m.id]=m.photo;
    for(const id of Object.keys(c))if(!ms[id])delete c[id];const need=Object.keys(ms).filter(id=>c[id]?.v!==ms[id]);
    try{for(let i=0;i<need.length;i+=20){const part=need.slice(i,i+20),r=await Account.rpc("group_photos",{who:part});if(Account.user?.id!==u)return;for(const id of part)c[id]={v:ms[id],p:isPic(r?.[id])?r[id]:null}}}catch(e){}
    try{localStorage.setItem(PK,JSON.stringify(c))}catch(e){localStorage.removeItem(PK)}
    if(need.length)show()}
  F.load=async()=>{
    if(!Account.user){show();return}
    if(!F.groups){try{F.groups=JSON.parse(localStorage.getItem(CK));F.fol=JSON.parse(localStorage.getItem(FK))}catch(e){}show()}
    if(F.busy)return;F.busy=true;
    try{await fetchGroups();if(await push())await fetchGroups();F.error=""}catch(e){F.error=why(e);F.groups=F.groups||[]}
    F.busy=false;show()};
  F.synced=()=>{(async()=>{try{if(!F.groups)await fetchGroups();if(await push()&&!$("friends").hidden)await fetchGroups()}catch(e){}show()})()};
  F.act=async(fn,args,done)=>{if(F.busy)return false;F.busy=true;F.error="";show();
    try{await Account.rpc(fn,args);F.sent="";await fetchGroups();if(await push())await fetchGroups();F.busy=false;F.ask="";show();if(done)toast(done);return true}catch(e){F.busy=false;F.error=why(e,fn);show();return false}};
  /* joining a group you're already in just updates your name there */
  F.rename=async name=>{for(let i=0;F.busy&&i<50;i++)await new Promise(r=>setTimeout(r,100));if(F.busy)return false;F.busy=true;F.error="";
    try{await fetchGroups();for(const g of F.groups)await Account.rpc("join_group",{invite:g.code,my_name:name});if(F.fol?.code)await Account.rpc("set_person",{my_name:name});await fetchGroups();F.busy=false;return true}catch(e){F.busy=false;F.error=why(e);return false}};
  F.reset=()=>{F.groups=F.fol=null;F.sent="";F.error="";F.ask="";F.pics=null;F.draft=null;for(const k of[CK,PK,FK])localStorage.removeItem(k);show()};
  F.link=c=>location.origin+location.pathname+"#join-"+c;
  return F;
})();
let frForm="";
function rFriends(){
  const el=$("frs"),F=Friends,code=F.code();$("frh").hidden=!!F.who&&!!Account.user;rInvite();
  if(!Account.on){el.innerHTML=`<p class="mute">Groups need accounts, which aren't set up for this site yet.</p>`;return}
  if(!Account.user){el.innerHTML=`<p>${F.fcode()?"Someone shared their follow link with you. Sign in or make a free account to follow them.":code?`You've been invited to group <b>${esc(code)}</b>. Sign in or make a free account to join.`:"Memorize alongside friends. Make a group, share its code, and see how everyone's week is going."}</p><a href="#account"><button type="button" class="pri">Sign in or create an account</button></a>`;return}
  const typing=document.activeElement?.closest?.("#frs form");if(typing){$("frmsg").textContent=F.error;return} /* don't rebuild while typing */
  if(F.who){if(F.ask==="me"&&$("frme"))return;rProfile(el);return}
  if(!F.groups){el.innerHTML=`<p class="mute">Loading your groups…</p>`;return}
  const board=g=>{const ms=[...g.members].sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name)),sum=ms.reduce((s,m)=>s+m.points,0);let rank=0,last=null;
    return`<section class="grp"><div class="row sp"><h2>${esc(g.name)}</h2><span class="sm mute">${plural(ms.length,"member")}</span></div>
    <p><b>${sum}</b> ${sum===1?"point":"points"} together this week</p>
    <ol class="board">${ms.map((m,i)=>{if(m.points!==last){rank=i+1;last=m.points}const p=RANKS[Math.min(m.level||1,RANKS.length)-1][0];
      return`<li class="${m.me?"me":""}"><span class="rk">${m.points?rank:"–"}</span><span class="who"><a href="#u-${m.me?"me":esc(m.id)}">${avatar(m.name,F.pic(m),40)}<span><b>${esc(m.name)}</b>${m.me?" (you)":""}<br><span class="sm mute">Level ${m.level||1}: ${p} · ${plural(m.verses||0,"verse")} known${m.streak>1?` · ${m.streak}-day streak`:""}</span></span></a></span><span class="pt">${m.points||`<span class="sm mute">None yet</span>`}</span>${g.owner&&!m.me&&F.ask===g.id?`<span class="kick"><button type="button" class="dang" data-fr="kick" data-id="${esc(g.id)}" data-who="${esc(m.id)}">Remove ${esc(m.name)}</button></span>`:""}</li>`}).join("")}</ol>
    <div class="row"><button type="button" class="pri" data-fr="copy" data-code="${esc(g.code)}">Copy invite link</button><span class="sm">Code: <b class="code">${esc(g.code)}</b></span></div>
    ${F.ask===g.id?`${g.owner?`<form id="frn" class="row" data-id="${esc(g.id)}"><label class="f">Group name<input id="frnew" required maxlength="40" autocomplete="off" value="${esc(g.name)}"></label><button class="pri" style="align-self:end">Save name</button></form>`:""}<div class="row"><button type="button" class="dang" data-fr="leave" data-id="${esc(g.id)}">Leave this group</button><button type="button" data-fr="done">Done</button></div>${g.owner&&ms.length>1?`<p class="sm mute">If you leave, the person who joined next takes over.</p>`:""}`:`<button type="button" class="lnk" data-fr="manage" data-id="${esc(g.id)}">Manage</button>`}</section>`};
  const fo=F.fcode()&&F.fol?"follow":"",mode=(!F.fol&&/follow|link/.test(frForm)?"":frForm)||fo||(code?"join":!F.groups.length&&!F.fol?.following.length&&!F.fol?.followers.length?"join":""),nm0=F.myName();
  el.innerHTML=rAsks()+(F.groups.length?F.groups.map(board).join("")+`<p class="sm mute">This board counts points earned since Monday, so anyone can catch up. Your own total and level never reset.</p>`:`<p class="mute">Memorize alongside friends. Groups are invite only, and members see your profile, as do followers you say yes to: your display name, photo, life verse, the date you joined and your stats. Never your email or the words of your passages. Your history stays private unless you share it.</p>`)
    +(mode?`<form id="frf" class="acf sync" data-mode="${mode}"><h3>${mode==="follow"?"Follow someone":mode==="link"?"Get a follow link":mode==="join"?"Join a group":"Start a group"}</h3>${mode==="follow"?`<label class="f">Their follow code<input id="frcode" required maxlength="12" autocapitalize="characters" autocomplete="off" value="${esc(F.fcode())}"></label><p class="sm mute">They'll see your display name and choose whether to say yes.</p>`:mode==="link"?`<p class="sm mute">You approve everyone who asks to follow you.</p>`:mode==="join"?`<label class="f">Invite code<input id="frcode" required maxlength="12" autocapitalize="characters" autocomplete="off" value="${esc(code)}"></label>`:`<label class="f">Group name<input id="frgroup" required maxlength="40" placeholder="e.g. Tuesday small group"></label>`}<label class="f">Your display name<input id="frname" required maxlength="30" autocomplete="nickname" value="${esc(nm0)}"></label><button class="pri"${F.busy?" disabled":""}>${{follow:"Ask to follow",link:"Get my link",join:"Join"}[mode]||"Start group"}</button></form>`:"")
    +`<p id="frmsg" class="warn sm" role="alert">${esc(F.error)}</p><div class="row">${mode!=="new"?`<button type="button" data-fr="new">Start a group</button>`:""}${mode!=="join"?`<button type="button" data-fr="join">Join with a code</button>`:""}</div>`+rFollow(mode);
}
/* people waiting for a yes, at the top of the page */
const rAsks=()=>{const a=Friends.asks();return a.length?`<section class="grp"><h2>${plural(a.length,"follow request")}</h2><p class="sm mute">If you say yes, they can open your profile. They never see your email or the words of your passages.</p>${a.map(x=>`<div class="row sp fl"><b>${esc(x.name)}</b><span class="row"><button type="button" class="pri" data-fr="yes" data-who="${esc(x.id)}">Yes</button><button type="button" data-fr="no" data-who="${esc(x.id)}">No</button></span></div>`).join("")}</section>`:""};
function rFollow(mode){
  const F=Friends,f=F.fol;if(!f)return"";const yes=f.followers.filter(x=>x.ok);
  return`<section class="grp"><h2>Following</h2>${f.following.length?`<ol class="board">${f.following.map(m=>m.ok?`<li><span class="who"><a href="#u-${esc(m.id)}">${avatar(m.name,F.pic(m),40)}<span><b>${esc(m.name)}</b><br><span class="sm mute">Level ${m.level||1}: ${rankOf(m.level||1)[0]} · ${plural(m.verses||0,"verse")} known${m.streak>1?` · ${m.streak}-day streak`:""}</span></span></a></span></li>`:`<li><span class="who"><b>${esc(m.name)}</b><br><span class="sm mute">Waiting for them to say yes</span></span><button type="button" data-fr="unfollow" data-who="${esc(m.id)}">Cancel</button></li>`).join("")}</ol>`:`<p class="mute">See a friend's profile without sharing a group. They have to say yes first.</p>`}
  <div class="row">${mode!=="follow"?`<button type="button" data-fr="follow">Follow someone</button>`:""}${f.code?`<button type="button" class="pri" data-fr="flcopy">Copy my follow link</button><span class="sm">My code: <b class="code">${esc(f.code)}</b></span>`:mode!=="link"?`<button type="button" data-fr="link">Get my follow link</button>`:""}</div>
  ${yes.length||f.code?`<details class="more" id="frfl"${$("frfl")?.open?" open":""}><summary>${plural(yes.length,"follower")}</summary>${yes.map(x=>`<div class="row sp fl"><b>${esc(x.name)}</b><button type="button" class="dang" data-fr="no" data-who="${esc(x.id)}" data-old="1">Remove</button></div>`).join("")}${f.code?`<p class="sm mute">A new link stops the old one from working. People who already follow you stay.</p><button type="button" data-fr="flnew">Make a new link</button>`:""}</details>`:""}</section>`;
}
document.addEventListener("submit",async e=>{
  if(e.target.id!=="frf")return;e.preventDefault();const md=e.target.dataset.mode,join=md==="join",name=$("frname").value.trim();if(!name)return;
  if(md==="follow"||md==="link"){if(md==="follow")Friends.finvite($("frcode").value);
    if(await(md==="link"?Friends.act("set_person",{my_name:name},"Your follow link is ready."):Friends.act("follow",{their_code:Friends.fcode(),my_name:name},"Request sent."))){if(md==="follow")Friends.finvite("");frForm="";document.activeElement?.blur?.();rFriends()}return}
  const a=join?["join_group",{invite:$("frcode").value.toUpperCase().replace(/[^A-Z0-9]/g,""),my_name:name},"You're in!"]:["create_group",{group_name:$("frgroup").value.trim(),my_name:name},"Group started. Share the invite with friends."];
  if(join)Friends.invite(a[1].invite); /* so a failed try keeps the code */
  if(await Friends.act(...a)){localStorage.removeItem("jn:code");frForm="";document.activeElement?.blur?.();rFriends()}
});
/* one page for everyone. Mine is worked out here, so it's right offline and before I join a group. */
function rProfile(el){
  const F=Friends,gs=F.groups||[],me=F.who==="me"||F.who===Account.user.id,mine=m=>me?m.me:m.id===F.who,
    inn=gs.filter(g=>g.members.some(mine)),fw=(F.fol?.following||[]).find(x=>x.ok&&x.id===F.who),seen=inn[0]?.members.find(mine)||fw||(me&&F.fol?.name?{name:F.fol.name}:null),back=`<button type="button" class="back" data-fr="back">← ${F.from==="account"?"Account":"Friends"}</button>`;
  if(!me&&!seen){el.innerHTML=back+`<p class="mute">${!F.groups||F.busy?"Loading…":F.error?esc(F.error):"You don't share a group with this person or follow them now."}</p>`;return}
  const m=me?{...F.mine(),me:true,name:seen?.name||"My profile",joined:Account.user.created_at,verse:prof().verse}:seen,verse=m.verse&&verseRef(m.verse),has=x=>x!=null,l=has(m.total)?levelOf(m.total):m.level||1,r=rankOf(l),
    got=has(m.badges)?badges({...stats(),books:[]}).flat().map((b,i)=>[b[0],b[1],true,i]).filter((b,i)=>m.badges>>i&1):null;
  if(me&&F.ask==="me"){rEdit(el,seen,gs);return}
  if(!me&&m.history&&F.hist?.id!==m.id)F.history(m.id);
  const hist=me?historyHtml(myHistory(),$("hmore")?.open)+(gs.length||F.fol?.code||prof().share?`<label class="ck"><input type="checkbox" id="hshare"${prof().share?" checked":""}> Let my groups and followers see my history</label>`:""):m.history?F.hist.error?`<p class="mute">${F.hist.error}</p>`:F.hist.list?historyHtml(F.hist.list,$("hmore")?.open):`<p class="mute">Loading…</p>`:m.history===false?`<p class="mute">${esc(m.name)} hasn't shared this.</p>`:"";
  el.innerHTML=back+`<div class="ph">${avatar(seen?.name||(me?Account.user.email:m.name),F.pic(m),84)}<div><h1>${esc(m.name)}</h1><p class="mute">${[me&&seen?"You":"",m.joined?"Joined "+new Date(m.joined).toLocaleDateString([],{month:"short",day:"numeric",year:"numeric"}):"",inn.length?esc(inn.map(g=>g.name).join(", ")):"",fw?"You follow them":""].filter(Boolean).join(" · ")}</p></div></div>
  ${me?`<button type="button" style="justify-self:start" data-fr="edit">Edit profile</button>`:fw?`<button type="button" style="justify-self:start" data-fr="unfollow" data-who="${esc(fw.id)}">Unfollow</button>`:""}
  ${verse?`<div class="lvs"><span class="sm mute">Life verse</span><b>${esc(verse)}</b></div>`:""}
  <div class="lv">${has(m.total)?lvl({xp:m.total,level:l,rank:r}):`<div class="row"><b>Level ${l}: ${r[0]}</b></div><span class="sm mute">${r[0]} ${r[1]} (${r[2]}).</span>`}</div>
  <div class="figs">${figs([[m.points,"points this week"],[m.total,"points in all"],[m.verses||0,m.verses===1?"verse known":"verses known"],[m.streak||0,"day streak"],[m.best,"best streak"],[m.days,m.days===1?"day practiced":"days practiced"]].filter(x=>has(x[0])))}</div>
  ${got?`<section style="display:grid;gap:10px"><h2>Badges</h2>${got.length?medals(got,0,"Tap one to see what it is."):`<p class="mute">None yet.</p>`}</section>`:""}
  ${hist?`<section class="hs"><h2>History</h2>${hist}</section>`:""}
  ${!me&&m.total===null?`<p class="sm mute">More will show here the next time ${esc(m.name)} opens the app.</p>`:""}
  ${me?`<p class="sm mute">${gs.length||F.fol?.code?"People in your groups, and followers you say yes to, see this page too.":"If you join a group or accept a follower, they will see this page."} They never see your email or the words of your passages, and only see your history if you share it.</p>`:""}<p id="frmsg" class="warn sm" role="alert">${esc(F.error)}</p>`;
}
/* photo, name and life verse in one form. The photo waits in F.draft until Save. */
function rEdit(el,seen,gs){
  const F=Friends,p=F.draft||(F.draft={photo:prof().photo||""}),nm=seen?.name||Account.user.email;
  el.innerHTML=`<h1>Edit profile</h1><form id="frme" class="acf"><div class="ph"><span id="frav">${avatar(nm,p.photo,84)}</span><div class="row"><button type="button" data-fr="pic">${p.photo?"Change photo":"Add a photo"}</button><button type="button" data-fr="nopic"${p.photo?"":" hidden"}>Remove</button></div></div><input id="frpic" type="file" accept="image/*" hidden>
  ${gs.length||F.fol?.code?`<label class="f">Display name<input id="frmyn" required maxlength="30" autocomplete="nickname" value="${esc(seen?.name||"")}"></label>`:""}
  <label class="f">Life verse<input id="frlv" maxlength="40" autocomplete="off" placeholder="e.g. Acts 20:24" value="${esc(prof().verse||"")}"></label><p class="sm mute">Just the reference. Leave it empty if you don't want one.</p>
  <p id="frmsg" class="warn sm" role="alert"></p><div class="row"><button class="pri">Save</button><button type="button" data-fr="noedit">Cancel</button></div></form>`;
}
$("frs").addEventListener("change",e=>{
  if(e.target.id==="hshare"){const on=e.target.checked;db.doc("settings/profile").set({...prof(),share:on}).then(()=>toast(on?"Your groups and followers can see your history.":"Your history is private."));return}
  if(e.target.id!=="frpic")return;const f=e.target.files[0];e.target.value="";if(f)Crop.open(f,u=>setPic(u))});
function setPic(u){const F=Friends;if(!F.draft||!$("frme"))return;F.draft.photo=u;$("frav").innerHTML=avatar($("frmyn")?.value||Account.user.email,u,84);document.querySelector("[data-fr=nopic]").hidden=!u;document.querySelector("[data-fr=pic]").textContent=u?"Change photo":"Add a photo"}
document.addEventListener("submit",async e=>{
  if(e.target.id!=="frme")return;e.preventDefault();const F=Friends,raw=$("frlv").value.trim(),verse=raw?verseRef(raw):"",name=$("frmyn")?.value.trim();
  if(verse===null){$("frmsg").textContent="That doesn't look like a Bible reference. Try something like Acts 20:24.";$("frlv").focus();return}
  if($("frmyn")&&!name)return;const photo=F.draft?.photo||"",o=prof(),seen=F.myName();
  if(name&&name!==seen&&!(await F.rename(name))){$("frmsg").textContent=F.error||"That didn't work. Try again in a moment.";return}
  if(verse!==(o.verse||"")||photo!==(o.photo||""))try{await db.doc("settings/profile").set({...o,verse,photo})}catch(x){$("frmsg").textContent="This device is out of storage, so the photo couldn't be saved.";return}
  F.ask="";F.error="";F.draft=null;document.activeElement?.blur?.();rFriends();toast("Profile saved.");
});
document.addEventListener("submit",async e=>{
  if(e.target.id!=="frn")return;e.preventDefault();const id=e.target.dataset.id,name=$("frnew").value.trim(),F=Friends;if(!name)return;
  if(name===F.groups.find(g=>g.id===id)?.name){F.ask="";document.activeElement?.blur?.();rFriends();return}
  if(await F.act("rename_group",{gid:id,new_name:name},"Group renamed.")){document.activeElement?.blur?.();rFriends()}else if(F.error)toast(F.error); /* the message line can be below the fold */
});
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-fr]");if(!b)return;const a=b.dataset.fr,F=Friends;
  if(["new","join","follow","link"].includes(a)){frForm=a;F.error="";rFriends();$("frf").querySelector("input").focus()}
  else if(a==="back")go(F.from);else if(a==="edit"){F.ask="me";F.draft=null;rFriends()}else if(a==="noedit"){F.ask="";F.draft=null;document.activeElement?.blur?.();rFriends()}
  else if(a==="pic")$("frpic").click();else if(a==="nopic")setPic("")
  else if(a==="manage"){F.ask=b.dataset.id;rFriends()}else if(a==="done"){F.ask="";rFriends()}
  else if(a==="copy"){const c=b.dataset.code;try{await navigator.clipboard.writeText(`Join my Scripture memory group: ${F.link(c)} (code ${c})`);toast("Invite copied. Paste it in a message.")}catch(x){toast("Copying was blocked. Share the code instead: "+c)}}
  else if(a==="flcopy"){const c=F.fol.code;try{await navigator.clipboard.writeText(`Follow me on the Scripture memory app: ${F.flink(c)} (code ${c})`);toast("Follow link copied. Paste it in a message.")}catch(x){toast("Copying was blocked. Share the code instead: "+c)}}
  else if(a==="flnew")F.act("new_follow_code",{},"Your old link no longer works.");
  else if(a==="yes")F.act("answer_follow",{who:b.dataset.who,yes:true},"They can see your profile now.");
  else if(a==="no")F.act("answer_follow",{who:b.dataset.who,yes:false},b.dataset.old?"Removed. They can't see your profile through following now.":"Request declined.");
  else if(a==="unfollow"){if(await F.act("unfollow",{who:b.dataset.who},"Done.")&&F.who&&!F.people().some(m=>m.id===F.who))go("friends")}
  else if(a==="leave")F.act("leave_group",{gid:b.dataset.id},"You left the group.");
  else if(a==="kick")F.act("remove_member",{gid:b.dataset.id,who:b.dataset.who},"Removed from the group.");
});
