/* computers: the browser's own speech recognition. Phones use the keyboard's microphone key. */
function speech(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR||matchMedia("(pointer:coarse)").matches)return null;
  const F=[],Q=[],Z=[],say=(state,reason)=>Z.forEach(f=>f({state,reason}));let r=null,on=false,wait=null,code=null;
  return{onFinal:f=>F.push(f),onPartial:f=>Q.push(f),onState:f=>Z.push(f),
    start:()=>new Promise((ok,no)=>{let live=false;on=true;code=null;say("starting");r=new SR();r.continuous=true;r.interimResults=true;r.lang="en-US";
      r.onstart=()=>{if(!live){live=true;say("listening");ok()}};
      r.onresult=e=>{let p="";for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal)F.forEach(f=>f({text:" "+t.trim()}));else p+=t}Q.forEach(f=>f({text:p}))};
      r.onerror=e=>{if(e.error==="no-speech")return;on=false;code=e.error==="not-allowed"||e.error==="service-not-allowed"?"not_granted":"upstream_error"};
      r.onend=()=>{if(on){try{r.start();return}catch(e){on=false;code="upstream_error"}}say("idle",code||"stopped");if(!live)no({code:code||"stopped"});wait?.();wait=null};
      r.start()}),
    stop:()=>new Promise(k=>{if(!r||!on){k();return}on=false;wait=k;say("finishing");r.stop()})};
}
