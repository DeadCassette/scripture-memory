/* ---- optional built-in microphone: the browser's own speech recognition, sending words as they're spoken ----
   Not every browser has one that works, so it gives up after a few seconds and the text box stays usable. */
const Mic=(()=>{
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition,M={ok:!!SR,state:"off"};
  let r=null,on=false,base="",said="",wd=0,quick=0,cb={};
  const set=(s,why)=>{M.state=s;cb.state?.(s,why)},join=(a,b)=>a&&b?a.replace(/\s+$/,"")+" "+b.trim():a||b.trim();
  const drop=()=>{clearTimeout(wd);if(r){r.onstart=r.onresult=r.onerror=r.onend=null;try{r.abort()}catch(e){}r=null}};
  const end=why=>{on=false;drop();set("off",why)};
  function session(){
    const t0=Date.now();r=new SR();r.lang="en-US";r.interimResults=true;r.continuous=!matchMedia("(pointer:coarse)").matches; /* phones repeat words in continuous mode, so they get short sessions back to back */
    r.onstart=()=>{clearTimeout(wd);if(on&&M.state!=="on")set("on")};
    r.onresult=e=>{quick=0;said="";for(let i=0;i<e.results.length;i++)said=join(said,e.results[i][0].transcript);cb.text?.(join(base,said))};
    r.onerror=e=>{if(e.error==="no-speech"||e.error==="aborted")return;end(/not-allowed|service/.test(e.error)?"blocked":e.error==="audio-capture"?"nomic":"failed")};
    r.onend=()=>{base=join(base,said);said="";if(!on)return;
      if(Date.now()-t0<700&&++quick>4){end("failed");return} /* it keeps ending at once: give up instead of looping */
      try{session()}catch(e){end("failed")}};
    r.start();
  }
  M.start=(text,h)=>{ /* call straight from a tap */
    drop();cb=h;base=text.trim();said="";quick=0;on=true;set("starting");wd=setTimeout(()=>end("failed"),6000);try{session()}catch(e){end("failed")}};
  M.stop=()=>{if(on)end("stopped")};
  M.typed=v=>{if(on){base=v;said="";drop();try{session()}catch(e){end("failed")}}}; /* the words were edited by hand */
  document.addEventListener("visibilitychange",()=>{if(document.hidden)M.stop()});
  return M;
})();
