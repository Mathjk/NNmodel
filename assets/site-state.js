(() => {
  const root=document.documentElement;
  const normalizePath = value => value.replace(/\/+$/,"").replace(/\.html$/i,"").replace(/\/index$/,"") || "/";
  const cleanPath=normalizePath(location.pathname);
  const key="atlas:reading:v3:"+cleanPath;
  const legacyPrefix="codex:visualization-widget-state-v2:";
  const legacyKey=(pathname,query)=>legacyPrefix+JSON.stringify([pathname,query]);
  let state=null;
  try {
    const paths=[cleanPath,location.pathname,cleanPath==="/"?"/index.html":cleanPath+".html"];
    const candidates=[key];
    for(const query of new Set([location.search,""])){
      for(const path of paths)candidates.push(legacyKey(path,query));
    }
    // A reader can arrive through a clean link after using only a versioned
    // link. Inspect old keys for this model without touching their contents.
    for(let i=localStorage.length-1;i>=0;i--){
      const oldKey=localStorage.key(i);
      if(!oldKey?.startsWith(legacyPrefix))continue;
      try{
        const address=JSON.parse(oldKey.slice(legacyPrefix.length));
        if(Array.isArray(address)&&typeof address[0]==="string"&&normalizePath(address[0])===cleanPath)candidates.push(oldKey);
      }catch{}
    }
    for(const candidate of new Set(candidates)){
      const raw=localStorage.getItem(candidate);
      if(!raw||raw.length>64*1024)continue;
      let parsed;
      try{parsed=JSON.parse(raw);}catch{continue;}
      if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed)){
        state=parsed;
        if(candidate!==key)localStorage.setItem(key,raw);
        break;
      }
    }
  }catch {/* The current visit still works if storage is unavailable. */}
  window.openai={
    get widgetState(){return state;},
    async setWidgetState(next){
      state=next;
      try{localStorage.setItem(key,JSON.stringify(next));}catch{/* Reading remains usable for this visit. */}
    }
  };
  if(/^#t-net(?:\/|$)/.test(location.hash))root.dataset.atlasEntry="tnet";
  else if(/^#modules(?:\/|$)/.test(location.hash))root.dataset.atlasEntry="modules";
  document.addEventListener("DOMContentLoaded",()=>{
    const mast=document.querySelector(".atlas-mast");
    const update=()=>{
      const held=mast&&getComputedStyle(mast).position==="sticky";
      root.style.setProperty("--atlas-scroll-gap",((held?mast.getBoundingClientRect().height:0)+14)+"px");
    };
    update();if(mast)new ResizeObserver(update).observe(mast);
  },{once:true});
})();


(() => {
 let ready = false;
 function notifyFailure() {
   if (ready) return;
   const shell=document.getElementById("atlas-interactive");
   if(shell){shell.hidden=true;shell.inert=true;}
   const note=document.getElementById("atlas-start-msg");
   if(note) note.textContent="交互图暂未加载。可以先阅读下方计算流程，再刷新页面重试。";
 }
 document.addEventListener("atlas:ready",()=>{ready=true;},{once:true});
 window.addEventListener("error",notifyFailure);
 window.addEventListener("DOMContentLoaded",()=>{if(!ready)setTimeout(notifyFailure,1800);},{once:true});
})();
