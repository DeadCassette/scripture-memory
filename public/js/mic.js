/* ---- optional built-in microphone: the browser's own speech recognition, sending words as they're spoken ----
   Browsers differ a lot, and several offer it without having one that works. So every way it can fail has its own
   name, passed to the screen as `why`, and M.report() lists what happened (never the words) for finding out more.
   Where the browser can recognize speech on the device itself, that's the fallback when its online service fails. */
const Mic=(()=>{
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition,ua=navigator.userAgent,LK="mic:local",LANG={langs:["en-US"],processLocally:true};
  const ios=/iPhone|iPad|iPod/.test(ua)||navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1;
  const app=ios&&(navigator.standalone===true||matchMedia("(display-mode:standalone)").matches); /* Apple keeps speech recognition out of home screen apps */
  const M={ok:!!SR&&!app,why:app?"iosapp":SR?"":"none",state:"off",ios,mac:/Macintosh/.test(ua)&&!ios};
  let r=null,on=false,base="",said="",wd=0,qt=0,quick=0,hushed=0,cb={},local=localStorage.getItem(LK)==="1",heard=false,t00=0,log=[];
  const note=x=>{log.push(((Date.now()-t00)/1000).toFixed(1)+"s "+x);if(log.length>40)log.splice(5,1)};
  const set=(s,why)=>{M.state=s;cb.state?.(s,why)},join=(a,b)=>a&&b?a.replace(/\s+$/,"")+" "+b.trim():a||b.trim();
  const drop=()=>{clearTimeout(wd);clearTimeout(qt);if(r){r.onstart=r.onresult=r.onerror=r.onend=r.onsoundstart=r.onspeechstart=r.onaudiostart=null;try{r.abort()}catch(e){}r=null}};
  const end=why=>{if(why)note("ended: "+why);on=false;drop();set("off",why)};
  const allowed=async()=>{try{return(await navigator.permissions.query({name:"microphone"})).state}catch(e){return"unknown"}};
  /* nothing has started: the browser may still be waiting for someone to choose Allow */
  function watch(){
    clearTimeout(wd);wd=setTimeout(async()=>{const mine=r,p=await allowed();if(!on||r!==mine||M.state==="on")return;note("no start yet, permission "+p);
      if(p==="granted"){end("failed");return}
      if(p==="denied"){end("blocked");return}
      if(M.state!=="asking")set("asking");clearTimeout(wd);wd=setTimeout(()=>{if(on&&M.state!=="on")end("noanswer")},45000)},5000);
    allowed().then(p=>{note("permission "+p);if(on&&p==="prompt"&&M.state==="starting")set("asking")});
  }
  const listen=()=>{clearTimeout(qt);if(!heard)qt=setTimeout(()=>{if(on&&!heard){note("silence");cb.quiet?.()}},9000)};
  /* the online service failed. Some browsers can do it on the device, after a one-time download. */
  async function goLocal(){
    drop();if(local||typeof SR.available!=="function")return false;
    try{let s=await SR.available(LANG);note("on this device: "+s);if(!on)return true;if(s==="unavailable")return false;
      if(s!=="available"){set("installing");const ok=await SR.install(LANG);note("installed: "+ok);if(!on)return true;if(!ok)return false}
      local=true;localStorage.setItem(LK,"1");quick=0;set("starting");watch();session();return true}
    catch(e){note("on this device: "+(e?.name||e));return false}
  }
  function session(){
    const t0=Date.now();let over=false;r=new SR();const me=r;r.lang="en-US";r.interimResults=true;r.continuous=!matchMedia("(pointer:coarse)").matches; /* phones repeat words in continuous mode, so they get short sessions back to back */
    if(local)r.processLocally=true;
    r.onstart=()=>{note("started");clearTimeout(wd);if(on&&M.state!=="on")set("on");listen()};
    r.onsoundstart=r.onspeechstart=()=>{if(!heard){note("sound");heard=true}clearTimeout(qt);cb.sound?.()};
    r.onresult=e=>{if(!heard||hushed)note("words");heard=true;hushed=0;clearTimeout(qt);cb.sound?.();quick=0;said="";for(let i=0;i<e.results.length;i++)said=join(said,e.results[i][0].transcript);cb.text?.(join(base,said))};
    r.onerror=async e=>{const x=e.error;note("error "+x);if(x==="aborted")return;if(x==="no-speech"){if(++hushed===2)cb.quiet?.();return}
      over=true; /* browsers end the session right after an error, so onend mustn't start another */
      if(x==="network"||x==="language-not-supported"){
        if(local&&x==="language-not-supported"){local=false;localStorage.removeItem(LK)}
        if(!navigator.onLine&&!local&&typeof SR.available!=="function"){end("offline");return}
        if(await goLocal())return;if(on)end(navigator.onLine?"service":"offline");return}
      if(x==="not-allowed"){const p=await allowed();if(on&&r===me)end(p==="granted"?"service":"blocked");return}
      end(x==="service-not-allowed"?"dictation":x==="audio-capture"?"nomic":"failed")};
    r.onend=()=>{base=join(base,said);said="";if(!on||r!==me||over)return;
      if(Date.now()-t0<700&&++quick>4){end("failed");return} /* it keeps ending at once: give up instead of looping */
      try{session()}catch(e){note("couldn't restart: "+e.name);end("failed")}};
    r.start();
  }
  M.start=(text,h)=>{ /* call straight from a tap */
    drop();cb=h;base=text.trim();said="";quick=hushed=0;heard=false;on=true;t00=Date.now();log=[];note("tap"+(local?", on this device":""));set("starting");watch();
    try{session()}catch(e){note("couldn't start: "+e.name);end("failed")}};
  M.stop=()=>{if(on)end("stopped")};
  M.typed=v=>{if(on){base=v;said="";if(M.state!=="on")return;drop();try{session()}catch(e){end("failed")}}}; /* the words were edited by hand */
  M.name=()=>{const b=navigator.userAgentData?.brands?.map(x=>x.brand).filter(x=>!/Not.?A.?Brand|^Chromium$/i.test(x))[0];
    return navigator.brave?"Brave":getComputedStyle(document.documentElement).getPropertyValue("--arc-palette-title")?"Arc":b||(/Edg/.test(ua)?"Edge":/Firefox/.test(ua)?"Firefox":/Chrome|CriOS/.test(ua)?"Chrome":/Safari/.test(ua)?"Safari":"this browser")};
  M.report=async()=>["Microphone report",`Browser: ${M.name()}${app?", home screen app":""}`,`Details: ${ua}`,`Speech recognition: ${SR?"offered":"not offered"}${typeof SR?.available==="function"?", can run on the device":""}`,`Permission: ${await allowed()}`,`Online: ${navigator.onLine}`,`What happened: ${log.join(" | ")||"not tried yet"}`].join("\n");
  document.addEventListener("visibilitychange",()=>{if(document.hidden)M.stop()});
  return M;
})();
