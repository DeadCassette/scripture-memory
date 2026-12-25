/* ---- friend groups: opt-in, invite only. Members share a profile: display name, date joined and totals. Never an email or a passage. ---- */
const Friends=(()=>{
  const F={groups:null,error:"",busy:false,sent:"",ask:"",who:"",from:"friends"},CK="fr:groups",IK="jn:code";
  const week=()=>{const d=new Date();return addD(now(),-((d.getDay()+6)%7))}; /* weeks start on Monday */
  F.week=week;
  F.code=()=>localStorage.getItem(IK)||"";
  F.invite=c=>localStorage.setItem(IK,String(c).toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,10));
  const show=()=>{if(!$("friends").hidden)rFriends()};
  const why=(e,fn)=>{const m=String(e?.message||e),c=e?.code;return c==="PGRST202"||c==="42883"?fn==="rename_group"?"Renaming isn't switched on for this site yet.":"Groups aren't switched on for this site yet.":/no such code/.test(m)?"No group has that code. Check it and try again.":/group is full/.test(m)?"That group is full.":/too many groups/.test(m)?"You're in the most groups allowed. Leave one first.":/fetch|network/i.test(m)||!navigator.onLine?"You're offline. This is what we last saw.":"That didn't work. Try again in a moment."};
  const totals=()=>{const s=stats(),w=week();let points=0;for(const c of all())for(const x of log(c))if(x.d>=w&&x.d<=now())points+=x.p;return{week:w,points,level:s.level,streak:s.cur,verses:s.known,total:s.xp,best:s.best,days:s.days,badges:badges(s).flat().reduce((m,b,i)=>b[2]?m|1<<i:m,0)}};
  F.mine=totals;
  F.view=(who,from)=>{if(who===F.who)return;if(who&&!F.who)F.from=from==="account"?from:"friends";F.who=who;F.ask="";F.error="";if(document.activeElement?.closest?.("#frs"))document.activeElement.blur()};
  async function push(){if(!F.groups?.length||!loaded)return false;const t=totals(),k=JSON.stringify(t);if(k===F.sent)return false;await Account.rpc("set_score",{score:t});F.sent=k;return true}
  async function fetchGroups(){const u=Account.user?.id,g=await Account.rpc("my_groups",{this_week:week()});if(Account.user?.id!==u)return;F.groups=g||[];localStorage.setItem(CK,JSON.stringify(F.groups))}
  F.load=async()=>{
    if(!Account.user){show();return}
    if(!F.groups){try{F.groups=JSON.parse(localStorage.getItem(CK))}catch(e){}show()}
    if(F.busy)return;F.busy=true;
    try{await fetchGroups();if(await push())await fetchGroups();F.error=""}catch(e){F.error=why(e);F.groups=F.groups||[]}
    F.busy=false;show()};
  F.synced=()=>{(async()=>{try{if(!F.groups)await fetchGroups();if(await push()&&!$("friends").hidden)await fetchGroups()}catch(e){}show()})()};
  F.act=async(fn,args,done)=>{if(F.busy)return false;F.busy=true;F.error="";show();
    try{await Account.rpc(fn,args);F.sent="";await fetchGroups();if(await push())await fetchGroups();F.busy=false;F.ask="";show();if(done)toast(done);return true}catch(e){F.busy=false;F.error=why(e,fn);show();return false}};
  /* joining a group you're already in just updates your name there */
  F.rename=async name=>{if(F.busy)return false;F.busy=true;F.error="";
    try{await fetchGroups();for(const g of F.groups)await Account.rpc("join_group",{invite:g.code,my_name:name});await fetchGroups();F.busy=false;F.ask="";return true}catch(e){F.busy=false;F.error=why(e);return false}};
  F.reset=()=>{F.groups=null;F.sent="";F.error="";F.ask="";localStorage.removeItem(CK);show()};
  F.link=c=>location.origin+location.pathname+"#join-"+c;
  return F;
})();
let frForm="";
function rFriends(){
  const el=$("frs"),F=Friends,code=F.code();$("frh").hidden=!!F.who&&!!Account.user;
  if(!Account.on){el.innerHTML=`<p class="mute">Groups need accounts, which aren't set up for this site yet.</p>`;return}
  if(!Account.user){el.innerHTML=`<p>${code?`You've been invited to group <b>${esc(code)}</b>. Sign in or make a free account to join.`:"Memorize alongside friends. Make a group, share its code, and see how everyone's week is going."}</p><a href="#account"><button type="button" class="pri">Sign in or create an account</button></a>`;return}
  const typing=document.activeElement?.closest?.("#frs form");if(typing){$("frmsg").textContent=F.error;return} /* don't rebuild while typing */
  if(F.who){rProfile(el);return}
  if(!F.groups){el.innerHTML=`<p class="mute">Loading your groups…</p>`;return}
  const board=g=>{const ms=[...g.members].sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name)),sum=ms.reduce((s,m)=>s+m.points,0);let rank=0,last=null;
    return`<section class="grp"><div class="row sp"><h2>${esc(g.name)}</h2><span class="sm mute">${plural(ms.length,"member")}</span></div>
    <p><b>${sum}</b> ${sum===1?"point":"points"} together this week</p>
    <ol class="board">${ms.map((m,i)=>{if(m.points!==last){rank=i+1;last=m.points}const p=RANKS[Math.min(m.level||1,RANKS.length)-1][0];
      return`<li class="${m.me?"me":""}"><span class="rk">${m.points?rank:"–"}</span><span class="who"><a href="#u-${m.me?"me":esc(m.id)}"><b>${esc(m.name)}</b>${m.me?" (you)":""}<br><span class="sm mute">Level ${m.level||1}: ${p} · ${plural(m.verses||0,"verse")} known${m.streak>1?` · ${m.streak}-day streak`:""}</span></a></span><span class="pt">${m.points||`<span class="sm mute">None yet</span>`}</span>${g.owner&&!m.me&&F.ask===g.id?`<button type="button" class="dang" data-fr="kick" data-id="${esc(g.id)}" data-who="${esc(m.id)}">Remove</button>`:""}</li>`}).join("")}</ol>
    <div class="row"><button type="button" class="pri" data-fr="copy" data-code="${esc(g.code)}">Copy invite link</button><span class="sm">Code: <b class="code">${esc(g.code)}</b></span></div>
    ${F.ask===g.id?`${g.owner?`<form id="frn" class="row" data-id="${esc(g.id)}"><label class="f">Group name<input id="frnew" required maxlength="40" autocomplete="off" value="${esc(g.name)}"></label><button class="pri" style="align-self:end">Save name</button></form>`:""}<div class="row"><button type="button" class="dang" data-fr="leave" data-id="${esc(g.id)}">Leave this group</button><button type="button" data-fr="done">Done</button></div>${g.owner&&ms.length>1?`<p class="sm mute">If you leave, the person who joined next takes over.</p>`:""}`:`<button type="button" class="lnk" data-fr="manage" data-id="${esc(g.id)}">Manage</button>`}</section>`};
  const mode=frForm||(code?"join":!F.groups.length?"join":""),nm0=F.groups[0]?.members.find(m=>m.me)?.name||"";
  el.innerHTML=(F.groups.length?F.groups.map(board).join("")+`<p class="sm mute">This board counts points earned since Monday, so anyone can catch up. Your own total and level never reset.</p>`:`<p class="mute">Memorize alongside friends. Groups are invite only, and members see your profile: your display name, the date you joined and your stats. Never your email or passages.</p>`)
    +(mode?`<form id="frf" class="acf sync" data-mode="${mode}"><h3>${mode==="join"?"Join a group":"Start a group"}</h3>${mode==="join"?`<label class="f">Invite code<input id="frcode" required maxlength="12" autocapitalize="characters" autocomplete="off" value="${esc(code)}"></label>`:`<label class="f">Group name<input id="frgroup" required maxlength="40" placeholder="e.g. Tuesday small group"></label>`}<label class="f">Your display name<input id="frname" required maxlength="30" autocomplete="nickname" value="${esc(nm0)}"></label><button class="pri"${F.busy?" disabled":""}>${mode==="join"?"Join":"Start group"}</button></form>`:"")
    +`<p id="frmsg" class="warn sm" role="alert">${esc(F.error)}</p><div class="row">${mode!=="new"?`<button type="button" data-fr="new">Start a group</button>`:""}${mode!=="join"?`<button type="button" data-fr="join">Join with a code</button>`:""}</div>`;
}
document.addEventListener("submit",async e=>{
  if(e.target.id!=="frf")return;e.preventDefault();const join=e.target.dataset.mode==="join",name=$("frname").value.trim();if(!name)return;
  const a=join?["join_group",{invite:$("frcode").value.toUpperCase().replace(/[^A-Z0-9]/g,""),my_name:name},"You're in!"]:["create_group",{group_name:$("frgroup").value.trim(),my_name:name},"Group started. Share the invite with friends."];
  if(join)Friends.invite(a[1].invite); /* so a failed try keeps the code */
  if(await Friends.act(...a)){localStorage.removeItem("jn:code");frForm="";document.activeElement?.blur?.();rFriends()}
});
/* one page for everyone. Mine is worked out here, so it's right offline and before I join a group. */
function rProfile(el){
  const F=Friends,gs=F.groups||[],me=F.who==="me"||gs.some(g=>g.members.some(m=>m.me&&m.id===F.who)),mine=m=>me?m.me:m.id===F.who,
    inn=gs.filter(g=>g.members.some(mine)),seen=inn[0]?.members.find(mine),back=`<button type="button" class="back" data-fr="back">← ${F.from==="account"?"Account":"Friends"}</button>`;
  if(!me&&!seen){el.innerHTML=back+`<p class="mute">${!F.groups||F.busy?"Loading…":F.error?esc(F.error):"This person isn't in any of your groups now."}</p>`;return}
  const m=me?{...F.mine(),name:seen?.name||"My profile",joined:Account.user.created_at}:seen,has=x=>x!=null,l=has(m.total)?levelOf(m.total):m.level||1,r=rankOf(l),
    got=has(m.badges)?badges(stats()).flat().filter((b,i)=>m.badges>>i&1).map(b=>b[0]):null;
  el.innerHTML=back+`<div style="display:grid;gap:4px"><h1>${esc(m.name)}</h1><p class="mute">${[me&&seen?"You":"",m.joined?"Joined "+new Date(m.joined).toLocaleDateString([],{month:"short",day:"numeric",year:"numeric"}):"",inn.length?esc(inn.map(g=>g.name).join(", ")):""].filter(Boolean).join(" · ")}</p></div>
  <div class="lv">${has(m.total)?lvl({xp:m.total,level:l,rank:r}):`<div class="row"><b>Level ${l}: ${r[0]}</b></div><span class="sm mute">${r[0]} ${r[1]} (${r[2]}).</span>`}</div>
  <div class="figs">${figs([[m.points,"points this week"],[m.total,"points in all"],[m.verses||0,m.verses===1?"verse known":"verses known"],[m.streak||0,"day streak"],[m.best,"best streak"],[m.days,m.days===1?"day practiced":"days practiced"]].filter(x=>has(x[0])))}</div>
  ${got?`<section style="display:grid;gap:10px"><h2>Badges</h2>${got.length?`<div class="chips">${got.map(b=>`<span>${b}</span>`).join("")}</div>`:`<p class="mute">None yet.</p>`}</section>`:""}
  ${!me&&m.total===null?`<p class="sm mute">More will show here the next time ${esc(m.name)} opens the app.</p>`:""}
  ${me&&gs.length?F.ask==="me"?`<form id="frme" class="row"><label class="f">Your display name<input id="frmyn" required maxlength="30" autocomplete="nickname" value="${esc(seen?.name||"")}"></label><button class="pri" style="align-self:end">Save name</button></form>`:`<button type="button" class="lnk" data-fr="myname">Change your display name</button>`:""}
  ${me?`<p class="sm mute">${gs.length?"People in your groups see this page too.":"If you join a group, its members will see this page."} They never see your email or passages.</p>`:""}<p id="frmsg" class="warn sm" role="alert">${esc(F.error)}</p>`;
}
document.addEventListener("submit",async e=>{
  if(e.target.id!=="frme")return;e.preventDefault();const F=Friends,name=$("frmyn").value.trim();if(!name)return;
  if(await F.rename(name)){document.activeElement?.blur?.();rFriends();toast("Name changed.")}else if(F.error)toast(F.error);
});
document.addEventListener("submit",async e=>{
  if(e.target.id!=="frn")return;e.preventDefault();const id=e.target.dataset.id,name=$("frnew").value.trim(),F=Friends;if(!name)return;
  if(name===F.groups.find(g=>g.id===id)?.name){F.ask="";document.activeElement?.blur?.();rFriends();return}
  if(await F.act("rename_group",{gid:id,new_name:name},"Group renamed.")){document.activeElement?.blur?.();rFriends()}else if(F.error)toast(F.error); /* the message line can be below the fold */
});
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-fr]");if(!b)return;const a=b.dataset.fr,F=Friends;
  if(a==="new"||a==="join"){frForm=a;F.error="";rFriends();$("frf").querySelector("input").focus()}
  else if(a==="back")go(F.from);else if(a==="myname"){F.ask="me";rFriends();$("frmyn").focus()}
  else if(a==="manage"){F.ask=b.dataset.id;rFriends()}else if(a==="done"){F.ask="";rFriends()}
  else if(a==="copy"){const c=b.dataset.code;try{await navigator.clipboard.writeText(`Join my Scripture memory group: ${F.link(c)} (code ${c})`);toast("Invite copied. Paste it in a message.")}catch(x){toast("Copying was blocked. Share the code instead: "+c)}}
  else if(a==="leave")F.act("leave_group",{gid:b.dataset.id},"You left the group.");
  else if(a==="kick")F.act("remove_member",{gid:b.dataset.id,who:b.dataset.who},"Removed from the group.");
});
