/* ---- sign-in ---- */
const Account=(()=>{
  const cfg=window.APP_CONFIG||{},on=!!(cfg.supabaseUrl&&cfg.supabaseKey&&window.supabase);
  const A={on,user:null,state:"",error:"",at:null,sb:null,sync:null};if(!on)return A;
  A.sb=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseKey,{auth:{detectSessionInUrl:false,persistSession:true,autoRefreshToken:true}});
  const rpc=async(f,a)=>{const{data,error}=await A.sb.rpc(f,a);if(error)throw error;return data};
  const show=()=>{if(!$("account").hidden)rAcct()};
  A.rpc=rpc;A.pending=()=>Object.keys(Store.meta("dirty",{})).length;
  A.begin=u=>{
    if(A.user?.id===u.id)return true;
    if(!claimDevice(u.id)){A.sb.auth.signOut({scope:"local"});A.error="This device still has unsaved changes from another account. Sign in to that account first so they can be saved.";show();return false}
    A.user=u;A.error="";A.sync=makeSync(rpc,u.id,(s,e)=>{A.state=s;if(s==="ok"){A.at=new Date();Friends.synced()}if(e)console.warn("sync",e);show()});A.sync.run();return true};
  A.end=()=>{A.sync?.stop();A.sync=null;A.user=null;A.state="";Friends.reset()};
  let t=0;Store.onChange(()=>{clearTimeout(t);t=setTimeout(()=>A.sync?.run(),1200);show()});
  addEventListener("online",()=>A.sync?.run());addEventListener("offline",()=>{if(A.user){A.state="offline";show()}});
  document.addEventListener("visibilitychange",()=>{clearTimeout(t);A.sync?.run()});
  setInterval(()=>{if(!document.hidden)A.sync?.run()},60000);
  A.sb.auth.onAuthStateChange((ev,s)=>setTimeout(()=>{if(s?.user){A.begin(s.user);show()}else if(ev==="SIGNED_OUT"){A.end();show()}},0));
  return A;
})();
let acctNew=false,acctBusy=false,acctAsk="";
function rAcct(){
  const A=Account,el=$("acct");if(!A.on){el.innerHTML=`<p class="mute">Accounts aren't set up for this site yet. Your library is saved on this device.</p>`;return}
  if(!A.user){
    if($("acf")){$("acmsg").textContent=A.error;$("acgo").disabled=acctBusy;return} /* don't rebuild while typing */
    const n=Store.keys("chapters").length+Store.keys("verses").length;
    el.innerHTML=`<p class="mute">An account keeps your library safe and in step on every device. The app still works offline.${n?` The ${plural(n,"passage")} on this device will be added to it.`:""}</p>
    <form id="acf" class="acf"><label class="f">Email<input id="acem" type="email" autocomplete="username" required></label><label class="f">Password<input id="acpw" type="password" minlength="8" required autocomplete="${acctNew?"new-password":"current-password"}">${acctNew?`<span class="sm mute" style="font-weight:400">At least 8 characters. Use one you don't use elsewhere.</span>`:""}</label>
    <p id="acmsg" class="warn sm" role="alert">${esc(A.error)}</p><button class="pri" id="acgo">${acctNew?"Create account":"Sign in"}</button><button type="button" data-ac="swap">${acctNew?"I already have an account":"Create a new account"}</button></form>
    <p class="sm mute">We store your email, your passages and your review history. If you join a group or say yes to a follower, they see your profile: your display name, photo, life verse, the date you joined and your stats, never your email or the words of your passages. Your history of what you practiced stays private unless you share it. <a href="privacy.html">Privacy</a></p>`;return}
  const p=A.pending(),st=A.state==="syncing"?"Saving…":A.state==="offline"?"You're offline":A.state==="error"?"Couldn't reach your account":p?"Saving soon":"Everything is saved";
  el.innerHTML=`<p>Signed in as <b>${esc(A.user.email)}</b></p><div class="sync" role="status"><b>${st}</b><span class="sm mute">${p?`${plural(p,"change")} waiting to be saved to your account. ${A.state==="offline"||A.state==="error"?"They're safe on this device until then.":""}`:A.at?"Last checked at "+A.at.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):""}</span></div>
  <div class="row"><a href="#u-me"><button type="button" class="pri">My profile</button></a><button type="button" data-ac="sync">Sync now</button><button type="button" data-ac="out">Sign out</button><button type="button" class="dang" data-ac="del">Delete account</button></div>
  ${acctAsk==="out"?`<div class="sync"><b>Sign out without saving?</b><span class="sm">${plural(p,"change")} on this device would be lost.</span><div class="row"><button type="button" data-ac="out!">Sign out anyway</button><button type="button" data-ac="no">Stay signed in</button></div></div>`:""}
  ${acctAsk==="del"?`<div class="sync"><b>Delete your account and library?</b><span class="sm">This removes everything from the server and this device. It can't be undone. Copy a backup from Progress first if you might want it.</span><div class="row"><button type="button" class="dang" data-ac="del!">Delete everything</button><button type="button" data-ac="no">Keep my account</button></div></div>`:""}`;
}
const acErr=e=>{const m=String(e?.code||e?.message||e);return/invalid.*credentials/i.test(m)?"That email and password don't match.":/already|exists/i.test(m)?"There's already an account with that email. Sign in instead.":/weak|password/i.test(m)?"Choose a longer or less common password.":/rate|429/i.test(m)?"Too many tries. Wait a minute and try again.":/not_confirmed|confirm/i.test(m)?"Confirm your email first, using the link we sent.":/fetch|network/i.test(m)?"Can't reach the server. Check your connection.":"That didn't work. Try again in a moment."};
document.addEventListener("submit",async e=>{
  if(e.target.id!=="acf")return;e.preventDefault();if(acctBusy)return;const A=Account,c={email:$("acem").value.trim(),password:$("acpw").value};acctBusy=true;A.error="";rAcct();
  try{const{data,error}=await(acctNew?A.sb.auth.signUp(c):A.sb.auth.signInWithPassword(c));if(error)throw error;
    if(data.session)A.begin(data.user);else A.error="Check your email for a link to confirm your account, then sign in here."}
  catch(x){A.error=acErr(x)}
  acctBusy=false;rAcct();
});
document.addEventListener("click",async e=>{
  const a=e.target.closest("[data-ac]")?.dataset.ac,A=Account;if(!a)return;
  if(a==="swap"){acctNew=!acctNew;A.error="";const m=$("acem").value;$("acct").innerHTML="";rAcct();$("acem").value=m;return}
  if(a==="sync"){A.sync?.run();return}
  if(a==="no"){acctAsk="";rAcct();return}
  if(a==="del"){acctAsk="del";rAcct();return}
  if(a==="out"){await A.sync?.run();if(!A.user)return;if(A.pending()){acctAsk="out";rAcct();return}}
  if(a==="del!"){try{await A.rpc("delete_account",{})}catch(x){toast("Couldn't delete your account. Check your connection and try again.");return}}
  if(a==="out"||a==="out!"||a==="del!"){acctAsk="";A.end();Store.clear();try{await A.sb.auth.signOut({scope:"local"})}catch(x){}rAcct();toast(a==="del!"?"Your account and library are deleted.":"Signed out. Your library is safe in your account.")}
});
if(Account.on)$("navacct").hidden=$("navfr").hidden=false;
