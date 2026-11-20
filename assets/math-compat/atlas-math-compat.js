/* Offline SVG fallback for Atlas MathML. Local math renderer and outline licenses
   accompany this file. Original MathML remains in the document for accessibility. */
(function (win) {
  "use strict";
  if (win.AtlasMathCompat) return;
  const SVG = "http://www.w3.org/2000/svg", MML = "http://www.w3.org/1998/Math/MathML";
  const scriptBase = document.currentScript && document.currentScript.src;
  const defaultBase = new URL(".", scriptBase || document.baseURI).href;
  const settingsKey = "atlas:math-rendering:v1";
  const installs = new WeakMap(), loads = new Map(), layouts = new Map();
  const sourceMark = "data-av-source", svgSource = "data-av-label", ignore = ".av-ink,.av-token,.av-glyph,script,style,template,textarea,pre,code,[contenteditable=true],[data-atlas-architecture]";
  const special = /[\u00b0\u00b1\u00b2\u00b3\u00b5\u00b7\u00b9\u00d7\u00f7\u0300-\u036f\u0370-\u03ff\u1d2c-\u1dbf\u2032-\u2035\u2070-\u209f\u2100-\u22ff\u27c0-\u27ff\u{1d400}-\u{1d7ff}]/u;
  const runs = /[A-Za-z0-9\u00b0\u00b1\u00b2\u00b3\u00b5\u00b7\u00b9\u00d7\u00f7\u0300-\u036f\u0370-\u03ff\u1d2c-\u1dbf\u2032-\u2035\u2070-\u209f\u2100-\u22ff\u27c0-\u27ff\u{1d400}-\u{1d7ff}]+(?:\.[0-9]+)?/gu;
  const dense = ".tn-matrix td,.tn-matrix th,.slice-brackets td,.slice-array td,.slice-array th,.rx-id,.rx-shape,.lesson-variable,.lesson-shape";
  const tag = (name, attrs={}) => {
    const el=document.createElementNS(SVG,name);
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,String(value));
    return el;
  };
  const CSS = `
/* Preserve the accessible source without giving it a scrollable layout box. */
math[data-av-source]{
  position:absolute!important;inset-inline-start:0!important;inset-block-start:0!important;
  width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;
  overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important;border:0!important;pointer-events:none!important
}
svg text[data-av-label]{opacity:0!important;pointer-events:none!important}
.av-token{display:inline;position:relative}
.av-token>.av-raw{position:absolute!important;white-space:pre!important;opacity:0!important;pointer-events:none!important}
.av-ink{display:inline;min-width:0;max-width:100%;color:inherit;pointer-events:none}
.av-piece{display:inline-block!important;max-width:100%!important;line-height:0!important;padding:0!important;margin:0!important;border:0!important}
.av-piece>svg{display:block!important;position:static!important;width:100%!important;height:auto!important;max-width:100%!important;overflow:visible!important;color:inherit;fill:currentColor}
.av-glyph{pointer-events:none}
:is(.rx-longmath,.lesson-equation,.mathline,.math,.tn-terms,.slice-array)>.av-ink{min-width:0;max-width:100%}
.tnet-matrix-lab .tn-station[data-av-stack]{grid-template-columns:minmax(0,1fr)!important}
.tnet-matrix-lab .tn-station[data-av-stack] .tn-station-name{display:flex!important;flex-wrap:wrap}
.tnet-matrix-lab .tn-matrix[data-av-compact] :is(td,th){padding-inline:.08em!important}
.tnet-matrix-lab .tn-matrix[data-av-fold]{display:grid!important;grid-template-columns:repeat(3,max-content);width:max-content!important;max-width:100%!important;gap:0 .65em}
.tnet-matrix-lab .tn-matrix[data-av-fold] :is(thead,tbody,tr){display:contents!important}
.tnet-matrix-lab .tn-matrix[data-av-fold] :is(td,th){display:block!important;border-left:0!important;text-align:center!important;padding-inline:.04em!important}
.tnet-matrix-lab .tn-station[data-av-fold-note] .tn-station-name .text-small::after{content:" · 每行显示 3 项"}
`+Array.from({length:9},(_,i)=>
    ".tnet-matrix-lab table[data-av-fold] thead th:nth-child("+(i+1)+"){grid-column:"+(1+i%3)+";grid-row:"+(1+2*Math.floor(i/3))+"}"+
    ".tnet-matrix-lab table[data-av-fold] tbody td:nth-child("+(i+1)+"){grid-column:"+(1+i%3)+";grid-row:"+(2+2*Math.floor(i/3))+"}").join("");
  function loadFile(url) {
    if(loads.has(url))return loads.get(url);
    const promise=new Promise((resolve,reject)=>{
      const script=document.createElement("script");script.src=url;script.async=true;
      script.onload=()=>resolve();script.onerror=()=>{script.remove();loads.delete(url);reject(new Error("本地公式资源未能加载"));};
      document.head.append(script);
    });
    loads.set(url,promise);return promise;
  }
  async function engine(base){
    if(!win.MathJax || !win.MathJax.startup?.promise){
      win.MathJax=win.MathJax||{startup:{typeset:false},options:{enableMenu:false,enableAssistiveMml:false},
        svg:{fontCache:"none",mtextInheritFont:false,merrorInheritFont:false,internalSpeechTitles:false}};
    }
    await Promise.all([win.MathJax.mathml2svg?Promise.resolve():loadFile(new URL("mathjax-mml-svg-3.2.2.js",base).href),
      win.AtlasOutlineData?Promise.resolve():loadFile(new URL("atlas-outline-data.js?v=34b13e680e54",base).href)]);
    const api=win.MathJax;await api.startup.promise;
    if(typeof api.mathml2svg!=="function"||!win.AtlasOutlineData)throw new Error("本地公式引擎未就绪");
    const font=api.startup.output.font;
    if(!font.atlasOutlinePatch){
      const additional={};
      for(const [cp,spec] of Object.entries(win.AtlasOutlineData)){
        if(font.getChar("normal",Number(cp)))continue;
        const d=spec[3];additional[cp]=[spec[0],spec[1],spec[2],{p:d?d.slice(1,-1):""}];
      }
      font.defineChars("normal",additional);font.atlasOutlinePatch=true;
    }
    return api;
  }
  function wantsSVG(){
    if(/Android/i.test(navigator.userAgent))return true;
    if(typeof win.MathMLElement!=="function")return true;
    const box=document.createElement("div");
    box.setAttribute("aria-hidden","true");box.style.cssText="position:absolute;visibility:hidden;pointer-events:none;left:-10000px;top:0";
    box.innerHTML='<math><mfrac><mn>1</mn><mn>2</mn></mfrac></math>';
    document.body.append(box);const [a,b]=box.querySelectorAll("mn");
    const ok=b.getBoundingClientRect().top>a.getBoundingClientRect().top+1;box.remove();return !ok;
  }
  const esc = s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;");
  function nativeCopy(math){
    // Keys, accessibility labels and the temporary source marker affect neither
    // MathML layout nor the cache key. Retain the semantic attributes and style.
    let attrs="";
    for(const a of math.attributes){
      if(["xmlns","id","class",sourceMark].includes(a.name)||a.name.startsWith("data-")||a.name.startsWith("aria-"))continue;
      attrs+=" "+a.name+'="'+esc(a.value)+'"';
    }
    return '<math xmlns="'+MML+'"'+attrs+'>'+math.innerHTML+'</math>';
  }
  function charsBox(text){
    let w=0,h=0,d=0;const parts=[];
    for(const ch of text){
      const v=win.AtlasOutlineData[ch.codePointAt(0)];if(!v)return null;
      if(v[3])parts.push([w,v[3]]);
      h=Math.max(h,1000*v[0]);d=Math.max(d,1000*v[1]);w+=v[2]*1000;
    }
    if(!w)return null;return {w,h,d,parts};
  }
  function fillInk(group,box){
    for(const [x,d] of box.parts)group.append(tag("path",{d,transform:"translate("+x+" 0)"}));
  }
  function inlinePiece(svg,w,depth){
    const wrapper=document.createElement("span");wrapper.className="av-piece";
    wrapper.style.width=w/1000+"em";wrapper.style.verticalAlign=-depth/1000+"em";
    svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");svg.removeAttribute("role");svg.removeAttribute("style");
    wrapper.append(svg);return wrapper;
  }
  function pureSvg(layout){
    const holder=document.createElement("div");holder.innerHTML=layout.markup;
    return inlinePiece(holder.firstElementChild,layout.w,layout.d);
  }
  function drawMath(api,markup){
    if(layouts.has(markup))return layouts.get(markup);
    const container=api.mathml2svg(markup,{display:false,em:16,ex:7.072,containerWidth:10000,scale:1});
    const svg=container.querySelector("svg");
    if(!svg||svg.querySelector("[data-mml-node=merror]"))throw Error("无法转换该公式");
    // Unknown-font SVG <text> is explicitly disallowed. Original MathML stays
    // visible for unsupported future characters instead of claiming coverage.
    if(svg.querySelector("text,image,foreignObject,use"))throw Error("公式含未收录的字形");
    const [,y,w,h]=svg.getAttribute("viewBox").trim().split(/[ ,]+/).map(Number);
    if(!(w>0&&h>0))throw Error("空公式");
    svg.querySelectorAll("title,desc").forEach(n=>n.remove());
    const result={w,d:Math.max(0,h+y),markup:svg.outerHTML};
    if(layouts.size>=420)layouts.delete(layouts.keys().next().value);
    layouts.set(markup,result);return result;
  }
  function splitMath(math){
    let row=math;while(row.children.length===1&&["semantics","mrow","math"].includes(row.firstElementChild.localName))row=row.firstElementChild;
    if(row.localName==="semantics"&&row.firstElementChild?.localName==="mrow")row=row.firstElementChild;
    const parts=[];let chunk="";
    for(const child of row.children){
      if(chunk&&child.localName==="mo"&&["=","→","⇒","⇔",",",";","+","∥"].includes(child.textContent.trim())){parts.push(chunk);chunk="";}
      chunk+=child.outerHTML;
    }
    if(chunk)parts.push(chunk);
    return parts.length>1?parts.map(x=>'<math xmlns="'+MML+'" display="inline"><mrow>'+x+'</mrow></math>'):[];
  }
  function accessibleInk(){
    const visual=document.createElement("span");visual.className="av-ink";visual.setAttribute("aria-hidden","true");return visual;
  }
  function plainPiece(box){
    const svg=tag("svg",{viewBox:"0 "+(-box.h)+" "+box.w+" "+Math.max(1,box.h+box.d)});
    const g=tag("g",{fill:"currentColor",transform:"scale(1 -1)"});fillInk(g,box);svg.append(g);
    return inlinePiece(svg,box.w,box.d);
  }
  function install(options={}){
    const scope=options.root?.nodeType===9?options.root.body:(options.root||document.body);
    if(installs.has(scope))return installs.get(scope);
    let base=new URL(options.assetsBase||defaultBase,document.baseURI).href;if(!base.endsWith("/"))base+="/";
    const style=document.createElement("style");style.textContent=CSS;document.head.append(style);
    let generation=0,requested="native",effective="native",phase="ready",api=null,timer=0,lastError=null,changedPixels=false;
    let stored=null;try{if(options.remember!==false)stored=localStorage.getItem(settingsKey);}catch{}
    const queue=new Set(),pairs=new WeakMap(),selectBackup=new WeakMap(),tableSizes=new WeakMap();
    const isActive=()=>effective==="svg" && phase==="ready";
    const info=()=>({mode:requested,effective,phase,error:lastError});
    function notify(){const detail=info();scope.dispatchEvent(new CustomEvent("atlas-math-mode",{bubbles:true,detail}));options.onChange?.(detail);}
    function restoreSelect(select){
      for(const o of select.options){
        const st=selectBackup.get(o);
        if(st){if(o.textContent===st.alias)o.textContent=st.label;selectBackup.delete(o);}
      }
    }
    function selectText(select){
      for(const o of select.options){
        const old=o.textContent;
        if(selectBackup.has(o)||!special.test(old))continue;
        const subs="₀₁₂₃₄₅₆₇₈₉",sup="⁰¹²³⁴⁵⁶⁷⁸⁹";
        const alias=old.replace(/([A-Za-z])([₀-₉]+)/g,(_,name,sub)=>name+"["+[...sub].map(c=>subs.indexOf(c)).join(name==="A"?",":"")+"]")
          .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,x=>"^"+[...x].map(c=>sup.indexOf(c)).join("")).replace(/[′″]/g,c=>c==="′"?"'":"''");
        if(alias!==old&&o.hasAttribute("value")){selectBackup.set(o,{label:old,alias});o.textContent=alias;}
      }
    }
    function renderMath(node){
      const markup=nativeCopy(node),existing=pairs.get(node);
      const box=node.closest(".rx-equation,.lesson-equation,.atlas-equation,.atlas-formula,.mathline,.math>div,.slice-array td,.slice-brackets td")||node.parentElement;
      let width=box?.clientWidth||node.parentElement?.clientWidth||scope.clientWidth;
      if(width<20)width=scope.clientWidth||1000;
      const px=parseFloat(getComputedStyle(node).fontSize)||16;
      if(existing?.el.isConnected&&existing.key===markup&&Math.abs(existing.width-width)<2)return;
      const full=drawMath(api,markup);
      const pieces=full.w*px/1000>width-2?splitMath(node):[];
      const visual=accessibleInk();visual.dataset.avType="formula";
      if(pieces.length){for(const part of pieces){visual.append(pureSvg(drawMath(api,part)),document.createElement("wbr"));}}
      else visual.append(pureSvg(full));
      existing?.el.remove();node.after(visual);node.setAttribute(sourceMark,"");pairs.set(node,{el:visual,key:markup,width});changedPixels=true;
    }
    function renderTextNode(node){
      const parent=node.parentElement;if(!parent||parent.closest(ignore)||parent.closest("math,svg,select"))return;
      const s=node.nodeValue,all=!!parent.closest(dense);if(!all&&!special.test(s))return;
      const segments=[];let start=0;
      for(const m of s.matchAll(runs)){
        if(!all&&!special.test(m[0]))continue;
        const ink=charsBox(m[0]);if(!ink)continue;
        segments.push(s.slice(start,m.index));
        const wrapper=document.createElement("span");wrapper.className="av-token";wrapper.setAttribute("data-value",m[0]);
        const raw=document.createElement("span");raw.className="av-raw";raw.textContent=m[0];wrapper.append(raw);
        const visual=accessibleInk();visual.append(plainPiece(ink));wrapper.append(visual);segments.push(wrapper);start=m.index+m[0].length;
      }
      if(!segments.length)return;
      const out=document.createDocumentFragment();
      for(const s of segments)out.append(s);
      out.append(s.slice(start));node.replaceWith(out);changedPixels=true;
    }
    function renderLabel(node){
      const str=node.textContent,mathy=special.test(str)||/^[\sA-Za-z0-9+.:=,()/−-]+$/.test(str);
      // The draggable teaching sample owns and repositions its ASCII labels.
      // Preserve that SVG's child order so its fast frame updater stays valid.
      if(node.closest(".rx-preview")&&!special.test(str))return;
      if(!mathy||!str.trim()||node.children.length)return;
      const box=charsBox(str);if(!box)return;
      const style=getComputedStyle(node),fs=parseFloat(style.fontSize)||14;
      const key=[str,style.fill,fs,style.textAnchor,node.getAttribute("x"),node.getAttribute("y"),node.getAttribute("transform")].join("|");
      const existing=pairs.get(node);if(existing?.el.isConnected&&existing.key===key)return;
      const anchor=style.textAnchor==="middle"?.5:style.textAnchor==="end"?1:0;
      const x=node.x?.baseVal?.getItem(0)?.value||0,y=node.y?.baseVal?.getItem(0)?.value||0;
      const g=tag("g",{class:"av-glyph","aria-hidden":"true",transform:(node.getAttribute("transform")||"")+" translate("+x+" "+y+") scale("+fs/1000+" "+(-fs/1000)+") translate("+(-anchor*box.w)+" 0)",fill:style.fill||"currentColor"});
      fillInk(g,box);existing?.el.remove();node.after(g);node.setAttribute(svgSource,"");pairs.set(node,{el:g,key});changedPixels=true;
    }
    function fitMatrices(){
      for(const table of scope.querySelectorAll(".tnet-matrix-lab .tn-matrix")){
        if(table.closest("[hidden],[inert]")||!table.getClientRects().length)continue;
        const station=table.closest(".tn-station");if(!station)continue;
        const width=station.clientWidth,size=parseFloat(getComputedStyle(table).fontSize)||16;
        const signature=width+"/"+size+"/"+table.textContent;
        if(tableSizes.get(table)===signature)continue;tableSizes.set(table,signature);
        table.removeAttribute("data-av-fold");station.removeAttribute("data-av-fold-note");
        const compact=width<460&&(size>=22||table.getBoundingClientRect().width>width*.92);
        table.toggleAttribute("data-av-compact",compact);
        station.toggleAttribute("data-av-stack",compact);
        if(table.classList.contains("tn-grouped")&&table.getBoundingClientRect().width>width-1){
          table.setAttribute("data-av-fold","");station.setAttribute("data-av-fold-note","");
          const roles={TABLE:"table",THEAD:"rowgroup",TBODY:"rowgroup",TR:"row",TH:"columnheader",TD:"cell"};
          for(const node of [table,...table.querySelectorAll("thead,tbody,tr,th,td")]){
            if(!node.hasAttribute("role")){node.setAttribute("role",roles[node.tagName]);node.setAttribute("data-av-role-added","");}
          }
        }
      }
    }
    function contains(node){return node.isConnected&&(node===scope||scope.contains(node));}
    function walk(node){
      if(!node||!contains(node))return;
      const owner=node.nodeType===1?node:node.parentElement;if(!owner||owner.closest(ignore)||owner.closest("[inert]"))return;
      const m=owner.closest("math");if(m){queue.add(m);return;}
      const text=owner.closest("svg text"),select=owner.closest("select");
      if(text||select){queue.add(text||select);return;}
      function visit(n){
        if(n.nodeType===3){if(special.test(n.nodeValue)||n.parentElement?.closest(dense))queue.add(n);return NodeFilter.FILTER_REJECT;}
        if(n.nodeType!==1)return NodeFilter.FILTER_SKIP;
        if(n.matches(ignore)||n.hasAttribute("inert"))return NodeFilter.FILTER_REJECT;
        if(n.localName==="math"||n.localName==="select"){queue.add(n);return NodeFilter.FILTER_REJECT;}
        if(n.localName==="svg"){n.querySelectorAll("text").forEach(t=>queue.add(t));return NodeFilter.FILTER_REJECT;}
        return NodeFilter.FILTER_SKIP;
      }
      if(visit(node)===NodeFilter.FILTER_REJECT)return;
      const tw=document.createTreeWalker(node,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{acceptNode:visit});while(tw.nextNode()){}
    }
    function schedule(){
      if(timer||!queue.size||!isActive())return;
      timer=win.setTimeout(()=>{
        timer=0;if(!isActive())return;const start=performance.now();
        for(const n of queue){
          queue.delete(n);if(!contains(n))continue;
          const el=n.nodeType===1?n:n.parentElement;
          if(!el||el.closest("[hidden],[inert]")||el.closest("details:not([open])")&&!el.closest("summary"))continue;
          try{
            if(n.nodeType===3)renderTextNode(n);else if(n.localName==="math")renderMath(n);else if(n.localName==="text")renderLabel(n);else if(n.localName==="select")selectText(n);
          }catch(e){
            // Never blank the native source if conversion, outline lookup or layout fails.
            if(n.nodeType===1){pairs.get(n)?.el.remove();pairs.delete(n);n.removeAttribute(sourceMark);n.removeAttribute(svgSource);}
            lastError=e.message;
          }
          if(performance.now()-start>9)break;
        }
        if(queue.size)schedule();else{
          fitMatrices();
          if(changedPixels){changedPixels=false;scope.dispatchEvent(new CustomEvent("atlas-math-painted",{bubbles:true}));}
        }
      },0);
    }
    function refresh(node=scope){if(isActive()){walk(node);schedule();}}
    const observer=new MutationObserver(records=>{
      if(!isActive())return;
      for(const r of records){
        if(r.target.nodeType===1&&r.target.closest(ignore))continue;
        if(r.type==="childList"){
          for(const n of r.removedNodes){const rec=pairs.get(n);if(rec?.el.isConnected){rec.el.remove();pairs.delete(n);}}
          for(const n of r.addedNodes)walk(n);
        }else if(r.type!=="attributes"||["hidden","open","inert"].includes(r.attributeName)||r.target.localName==="text")walk(r.target);
      }
      schedule();
    });
    const toggle=e=>refresh(e.target),scheme=win.matchMedia("(prefers-color-scheme: dark)");
    let rw=0;
    const resize=new ResizeObserver(()=>{const w=scope.clientWidth;if(w!==rw){rw=w;refresh();}});
    const theme=()=>refresh();
    const appearance=new MutationObserver(theme);
    function stop(){
      observer.disconnect();resize.disconnect();appearance.disconnect();scope.removeEventListener("toggle",toggle,true);scheme.removeEventListener("change",theme);
      if(timer){clearTimeout(timer);timer=0;}queue.clear();changedPixels=false;
      scope.querySelectorAll(".av-ink,.av-glyph").forEach(el=>el.remove());
      scope.querySelectorAll("["+sourceMark+"],["+svgSource+"]").forEach(el=>{el.removeAttribute(sourceMark);el.removeAttribute(svgSource);pairs.delete(el);});
      scope.querySelectorAll(".av-token").forEach(el=>el.replaceWith(document.createTextNode(el.querySelector(".av-raw")?.textContent??el.getAttribute("data-value")??"")));
      scope.querySelectorAll("select").forEach(restoreSelect);
      scope.querySelectorAll("[data-av-compact],[data-av-stack],[data-av-fold],[data-av-fold-note]").forEach(n=>{
        for(const a of ["data-av-compact","data-av-stack","data-av-fold","data-av-fold-note"])n.removeAttribute(a);
        tableSizes.delete(n);
      });
      scope.querySelectorAll("[data-av-role-added]").forEach(n=>{n.removeAttribute("role");n.removeAttribute("data-av-role-added");});
    }
    async function setMode(mode,save=true){
      if(!["auto","svg","native"].includes(mode))throw TypeError("mode must be auto, svg or native");
      const stamp=++generation;requested=mode;lastError=null;
      if(save&&options.remember!==false)try{localStorage.setItem(settingsKey,mode);}catch{}
      const target=mode==="auto"?(wantsSVG()?"svg":"native"):mode;
      if(target==="native"){
        if(effective==="svg")stop();effective="native";phase="ready";notify();return info();
      }
      if(effective==="svg"&&phase==="ready"){notify();return info();}
      phase="loading";notify();
      try{const lib=await engine(base);if(stamp!==generation)return info();api=lib;effective="svg";phase="ready";rw=scope.clientWidth;
        observer.observe(scope,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["hidden","open","inert","x","y","text-anchor","transform"]});
        resize.observe(scope);scope.addEventListener("toggle",toggle,true);scheme.addEventListener("change",theme);
        appearance.observe(document.documentElement,{attributes:true,attributeFilter:["data-atlas-scheme","data-atlas-background"]});
        refresh();notify();return info();
      }catch(e){if(stamp===generation){stop();effective="native";phase="error";lastError=e.message;notify();}return info();}
    }
    const ctl={setMode:(m,s=true)=>(ctl.ready=setMode(m,s)),refresh,info,whenIdle:async()=>{
      await ctl.ready;while(queue.size||timer)await new Promise(r=>setTimeout(r,12));return info();
    },destroy:()=>{generation++;stop();style.remove();effective="native";installs.delete(scope);}};
    installs.set(scope,ctl);
    ctl.ready=setMode(options.mode||(["native","svg","auto"].includes(stored)?stored:"auto"),false);
    return ctl;
  }
  win.AtlasMathCompat={install};
})(window);
