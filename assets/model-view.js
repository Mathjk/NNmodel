/* Shared, buildless neural-network atlas viewer. Authored samples and equations are per-page. */
(() => {
function typesetAtlasCopy(root,spellings,forms){
 const escapeRE=s=>s.replace(/[\\^$.*+?()[\]{}|]/g,"\\$&");
 const pattern=new RegExp(Object.keys(spellings).sort((a,b)=>b.length-a.length).map(escapeRE).join("|"),"gu");
 const templates=new Map();
 const omit=".av-token,.av-ink,.av-glyph,math,svg,style,script,template,noscript,select,option,textarea,input,pre,code,[contenteditable=true],[data-plain-copy]";
 const protectedParent=e=>!e||!!e.closest(omit);
 function parts(text){
  const s=text.data;
  pattern.lastIndex=0;
  let match,last=0,fragment=null;
  while((match=pattern.exec(s))){
   const k=match[0],at=match.index,after=at+k.length;
   if(/^[A-Za-z0-9]/.test(k)&&at>0&&/[A-Za-z0-9_]/.test(s[at-1]))continue;
   if(/[A-Za-z0-9]$/.test(k)&&after<s.length&&/[A-Za-z0-9_]/.test(s[after]))continue;
   if(!fragment)fragment=document.createDocumentFragment();
   if(at>last)fragment.append(document.createTextNode(s.slice(last,at)));
   const n=spellings[k];
   if(n<0){const code=document.createElement("code");code.textContent=k;fragment.append(code);}
   else{
     if(!templates.has(n)){const t=document.createElement("template");t.innerHTML=forms[n];templates.set(n,t);}
     fragment.append(templates.get(n).content.cloneNode(true));
   }
   last=after;
  }
  if(!fragment)return;
  if(last<s.length)fragment.append(document.createTextNode(s.slice(last)));
  text.replaceWith(fragment);
 }
 function scan(node){
  if(node.nodeType===Node.TEXT_NODE){if(node.isConnected&&!protectedParent(node.parentElement))parts(node);return;}
  if(node.nodeType!==Node.ELEMENT_NODE||!node.isConnected||protectedParent(node))return;
  const walker=document.createTreeWalker(node,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
    acceptNode(child){
      if(child.nodeType===Node.ELEMENT_NODE)return child.matches(omit)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_SKIP;
      return NodeFilter.FILTER_ACCEPT;
    }
  }),leaves=[];let leaf;
  while((leaf=walker.nextNode()))leaves.push(leaf);
  leaves.forEach(parts);
 }
 scan(root);
 new MutationObserver(changes=>{
  const trees=new Set();
  for(const change of changes){
    if(change.type==="characterData")trees.add(change.target);
    else for(const n of change.addedNodes)trees.add(n);
  }
  for(const n of trees){let p=n.parentNode;while(p&&!trees.has(p))p=p.parentNode;if(!p)scan(n);}
 }).observe(root,{subtree:true,childList:true,characterData:true});
}




function makeReadingMap(root, config, simulate, makeMark, persist){
const modelID=config.slug,routeData=config.routes,labSpec=config.lab;
const fmt=v=>Number((Math.abs(v)<0.0005?0:v).toFixed(4)).toString();
function experiment(t,i,second){
 const r=simulate(t,i,second);
 for(const e of r.edges){e.eq=config.labKeys[e.tex];if(!e.eq)throw Error("Missing sample formula: "+e.tex);e.more=[];e.params=e.params||"";e.aux=e.aux||"";e.feeds=e.feeds||[];}
 return r;
}
function sampleGroups(r){
 const n=r.edges.length,k=Math.min(6,n),groups=[];
 for(let j=0;j<k;j++){const pos=Math.ceil((j+1)*n/k),node=r.nodes[pos];groups.push([node.id,node.name]);}
 return groups;
}
const host=root.querySelector(".rx-map");
const eqBank=new Map([...root.querySelector(".rx-mathbank").content.querySelectorAll("math")].map(el=>[el.dataset.k,el.outerHTML]));
const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const el=s=>host.querySelector(s);
const prefix=root.id+"-route-";
const opt=(x,i)=>'<option value="'+i+'">'+esc(x)+'</option>';
host.innerHTML='<div class="rx-toolbar"><div class="rx-group" role="group" aria-label="选择观察方式"><button type="button" class="btn" data-view="net">网络架构</button><button type="button" class="btn" data-view="lab">数值实验</button></div><div class="rx-group" role="group" aria-label="视图缩放"><button type="button" class="btn" data-zoom="-1" aria-label="缩小视图">−</button><output class="rx-pct">100%</output><button type="button" class="btn" data-zoom="1" aria-label="放大视图">＋</button><button type="button" class="btn" data-fit>全图</button></div></div><div class="rx-meta text-small text-muted rx-info"></div><div class="rx-lab-controls" hidden><label class="form-label"><span data-tname></span>　<output data-tv></output><input type="range" class="form-range" data-t></label><label class="form-label">追踪对象<select class="form-select" data-row></select></label></div><div class="rx-readout" aria-live="polite" hidden></div><div class="rx-legend text-small text-muted">节点显示单个样本的数据形状。展开箭头旁的公式可查看运算细节。X、Y 分别指该箭头的输入与输出。</div><button type="button" class="btn btn-ghost rx-refback" hidden>返回汇合处</button><div class="rx-pan" role="region" aria-label="可缩放的网络数据流"><div class="rx-sheetspace"><div class="rx-paper"></div></div></div>';
const pan=el(".rx-pan"),space=el(".rx-sheetspace"),paper=el(".rx-paper"), slider=el("[data-t]"), pick=el("[data-row]"), readout=el(".rx-readout");

const labLayout=document.createElement("div");
labLayout.className="rx-lab-layout";labLayout.hidden=true;
const controls=el(".rx-lab-controls");
controls.before(labLayout);
const preview=document.createElement("figure");preview.className="rx-preview";
preview.innerHTML='<svg role="img"></svg><figcaption class="text-small text-muted"></figcaption>';
labLayout.append(preview,controls);
// All preview attributes are owned by this renderer. Comparing the last mark
// in memory avoids a DOM attribute read for every stationary point and line.
const sampleAttributes=new WeakMap();
function syncSampleMarks(parent, marks){
  let current=parent.firstElementChild;
  for(const [tag,attributes,body] of marks){
    if(!current || current.localName!==tag){
      const created=document.createElementNS("http://www.w3.org/2000/svg",tag);
      if(current)current.replaceWith(created);else parent.append(created);
      current=created;
    }
    const previous=sampleAttributes.get(current);
    for(const [key,value] of Object.entries(attributes)){
      if(previous&&previous[key]===value)continue;
      if(value==null)current.removeAttribute(key);
      else current.setAttribute(key,String(value));
    }
    sampleAttributes.set(current,attributes);
    if(Array.isArray(body))syncSampleMarks(current,body);
    else if(body!==undefined && current.textContent!==body)current.textContent=body;
    current=current.nextElementSibling;
  }
  while(current){const next=current.nextElementSibling;current.remove();current=next;}
}
const traceViews=document.createElement("div");traceViews.className="trace-views";
preview.before(traceViews);traceViews.append(preview);
const secondFigure=document.createElement("figure");secondFigure.className="rx-preview trace-secondary";secondFigure.hidden=true;
secondFigure.innerHTML='<svg role="img"></svg><figcaption class="text-muted text-small"></figcaption>';
traceViews.append(secondFigure);
secondFigure.addEventListener("click",e=>{const b=e.target.closest("[data-pick]");if(b){closeLabGesture(true);ui.row=Number(b.dataset.pick);pick.value=String(ui.row);refreshLab();saveMap();}});
const drawingMetrics=new WeakMap(),measuring=document.createElement("canvas").getContext("2d");
function drawSample(v,reuseWidth=false){
  const hasSecond=Boolean(v.secondView);secondFigure.hidden=!hasSecond;labLayout.classList.toggle("has-two-drawings",hasSecond);
  drawTrace(preview,v,reuseWidth,"first");
  if(hasSecond)drawTrace(secondFigure,v.secondView,reuseWidth,"second");
}
function drawTrace(figure,v,reuseWidth,slot){
  const svg=figure.querySelector("svg");
  if(!reuseWidth||!drawingMetrics.has(figure)){
    const style=getComputedStyle(figure.querySelector("figcaption"));
    const marker=document.createElementNS("http://www.w3.org/2000/svg","text");
    marker.setAttribute("class","text-small");marker.setAttribute("visibility","hidden");marker.textContent="0.123";svg.append(marker);
    const inkWidth=marker.getComputedTextLength();marker.remove();
    measuring.font=style.font;const nominal=measuring.measureText("0.123").width||1;
    drawingMetrics.set(figure,{w:Math.max(160,Math.round(figure.clientWidth)),font:style.font,ratio:Math.max(1,inkWidth/nominal),px:parseFloat(style.fontSize)||14});
  }
  const metrics=drawingMetrics.get(figure),w=metrics.w,h=180,paint=["var(--viz-series-1)","var(--viz-series-2)","var(--viz-series-3)"];
  measuring.font=metrics.font;
  const tw=s=>measuring.measureText(String(s)).width*metrics.ratio, fh=metrics.px*metrics.ratio;
  const domain=(config.domains[task==="seg"?1:0]||{})[slot]||{};
  const ink="var(--foreground)",mid="var(--route-line)",faint="var(--route-light)",bg="var(--background)";
  const marks=[],occluded=[],dot=(cx,cy,r,fill,stroke=fill)=>["circle",{cx,cy,r,fill,stroke,"stroke-width":1.2}];
  const lin=(x1,y1,x2,y2,stroke=mid,sw=1)=>["line",{x1,y1,x2,y2,stroke,"stroke-width":sw,"stroke-linecap":"round"}];
  const txt=(x,y,s,an="middle",color=ink)=>["text",{x,y,class:"text-small","text-anchor":an,style:"fill:"+color},String(s)];
  const round=n=>Number(n.toPrecision(3)).toString();
  const pts=(v.points||[]),labels=(v.labels||[]),vals=(v.values||[]),sg=Number(v.selected);
  const hit=(j,children,isPick)=>["g",isPick?{"data-pick":j}:{},children];
  if(v.kind==="graph"&&pts.length){
    const X=pts.map(p=>p[0]),Y=pts.map(p=>p[1]),[xmin,xmax]=domain.x||[Math.min(...X),Math.max(...X)],[ymin,ymax]=domain.y||[Math.min(...Y),Math.max(...Y)];
    const sc=Math.min((w-78)/(xmax-xmin||1),((h-57)/(ymax-ymin||1)));
    const pos=pts.map(([x,y])=>[w/2+(x-(xmin+xmax)/2)*sc,h/2-(y-(ymin+ymax)/2)*sc]);
    const weights=(v.links||[]).map(l=>Math.abs(l[2]??1)),bound=Math.max(1e-10,...weights);
    (v.links||[]).forEach(([a,b,weight],j)=>{
      if(!pos[a]||!pos[b])return;
      const color=(a===sg||b===sg)?paint[0]:mid,sw=weight==null?1.3:.7+2.6*weights[j]/bound;
      if(a===b)marks.push(["circle",{cx:pos[a][0]+6,cy:pos[a][1]-7,r:7,fill:"none",stroke:color,"stroke-width":sw}]);
      else marks.push(lin(...pos[a],...pos[b],color,sw));
    });
    const occupied=[];
    // Place labels around crowded point sets; identical projected points remain available in the tracker.
    pos.forEach(([x,y],j)=>{
      const s=String(pts[j][2]??j+1),active=j===sg,vr=domain.nodeValues||[0,1];
      const heat=v.nodeValues?Math.max(0,Math.min(1,(v.nodeValues[j]-vr[0])/(vr[1]-vr[0]||1))):null;
      const face=heat===null?(active?paint[0]:ink):"color-mix(in srgb,"+paint[0]+" "+(8+heat*90)+"%,var(--background))";
      const children=[dot(x,y,heat===null?(active?5.4:3.6):(active?8:6),face,active?ink:mid)];
      if(pts.length<13||active){
        const labelWidth=tw(s);
        for(const [dx,dy] of [[0,-12],[0,fh+12],[labelWidth/2+10,4],[-labelWidth/2-10,4],[0,-fh-12],[0,2*fh+12]]){
          const lx=Math.max(5+labelWidth/2,Math.min(w-5-labelWidth/2,x+dx)),ly=y+dy;
          const box=[lx-labelWidth/2-2,ly-fh,lx+labelWidth/2+2,ly+3];
          if(labelWidth>w-12||ly<fh+1||ly>h-5||occupied.some(b=>b[0]<box[2]&&b[2]>box[0]&&b[1]<box[3]&&b[3]>box[1]))continue;
          occupied.push(box);children.push(txt(lx,ly,s));break;
        }
      }
      children.push(dot(x,y,6.5,"transparent"));
      const samePoints=pts.length===labSpec.targets.length||(modelID==="kpconv"&&slot==="second"&&j<labSpec.targets.length);
      marks.push(hit(j,children,samePoints));
    });
  }else if(v.kind==="grid"&&v.grid?.length){
    const rows=v.grid.length,cols=v.grid[0].length,cell=Math.min(31,(w-40)/cols,(h-13)/rows),left=(w-cell*cols)/2,top=(h-cell*rows)/2;
    const values=v.grid.flat(),probability=(modelID==="gan"||modelID==="vae"||modelID==="unet"||modelID==="deformable-convnets")&&slot==="first";
    const limits=v.domain||(probability?[0,1]:domain.value)||[Math.min(...values),Math.max(...values)];
    const bound=Math.max(1e-9,...limits.map(Math.abs));
    v.grid.forEach((row,r)=>row.forEach((val,c)=>{
      const sel=v.selected?.[0]===r&&v.selected?.[1]===c;
      const pct=Math.round(4+48*Math.min(1,Math.abs(val)/bound)),gray=Math.round(255*Math.max(0,Math.min(1,val)));
      const grayscale=modelID==="gan"||(modelID==="vae"&&task==="seg");
      const fill=grayscale?"rgb("+gray+" "+gray+" "+gray+")":"color-mix(in srgb,"+paint[val<0?1:0]+" "+pct+"%,"+bg+")";
      const x=left+c*cell,y=top+r*cell,children=[["rect",{x:x+.6,y:y+.6,width:Math.max(1,cell-1.2),height:Math.max(1,cell-1.2),fill,stroke:sel?ink:faint,"stroke-width":sel?2.2:.55}]];
      if(cell>=fh+7&&tw(round(val))<=cell-4){
        const marker=v.marker, near=marker?.length===2&&Math.abs(marker[0]-r)*cell<=fh*.55+6&&Math.abs(marker[1]-c)*cell<=tw(round(val))*.5+6;
        if(near)occluded.push("("+r+", "+c+") = "+round(val));
        else children.push(txt(x+cell/2,y+cell/2+fh*.32,round(val),"middle",grayscale?(gray<118?"white":"black"):ink));
      }
      const targetsPixels=["unet","vae","gan"].includes(modelID);
      marks.push(hit(r*cols+c,children,targetsPixels&&rows*cols===labSpec.targets.length));
    }));
    if(v.marker?.length===2){
      const [r,c]=v.marker;
      if(Number.isFinite(r)&&Number.isFinite(c)&&r>=-.5&&r<=rows-.5&&c>=-.5&&c<=cols-.5){
        const x=left+(c+.5)*cell,y=top+(r+.5)*cell;
        marks.push(dot(x,y,4.8,"none",ink),lin(x-7,y,x+7,y,ink),lin(x,y-7,x,y+7,ink));
      }
    }
  }else if(v.kind==="lines"&&v.series?.length){
    const series=v.series,all=domain.value||v.series.flatMap(s=>s.values),mn=Math.min(0,...all),mx=Math.max(0,...all),dy=mx-mn||1;
    const left=Math.max(17,...[mn,mx].map(z=>tw(round(z))+12));
    const n=Math.max(...series.map(s=>s.values.length)),X=j=>left+(w-left-18)*j/(n-1||1),Y=v=>h-fh-17-(h-2*fh-36)*(v-mn)/dy;
    marks.push(lin(X(0),Y(0),X(n-1),Y(0),faint),txt(left-6,Y(mx)+4,round(mx),"end"),txt(left-6,Y(mn)+4,round(mn),"end"));
    series.forEach((s,q)=>{
      const col=paint[q%paint.length],coords=s.values.map((y,j)=>[X(j),Y(y)]);
      marks.push(["polyline",{points:coords.map(p=>p.join(",")).join(" "),fill:"none",stroke:col,"stroke-width":1.7,"stroke-dasharray":q===1?"5 2":q===2?"2 2":null}]);
      coords.forEach(([x,y],j)=>{if(n<=24||j===sg)marks.push(hit(j,[dot(x,y,j===sg?4.7:2.6,col)],n===labSpec.targets.length));});
    });
    for(let j=0;j<n;j++){
      if(n<=7||j===0||j===sg||j===n-1)marks.push(txt(X(j),h-6,String(j+1)));
    }
  }else if(v.kind==="bars"&&vals.length){
    const scale=domain.value||vals,mn=Math.min(0,...scale),mx=Math.max(0,...scale),diff=mx-mn||1;
    const cell=(w-22)/vals.length,bw=Math.max(2,Math.min(26,cell*.57)),Y=v=>h-38-(h-68)*(v-mn)/diff;
    marks.push(lin(9,Y(0),w-9,Y(0),faint));
    vals.forEach((z,j)=>{
      const cx=11+cell*(j+.5),y=Y(z),c=j===sg?paint[0]:mid,cap=String(labels[j]??j+1);
      const children=[["rect",{x:cx-bw/2,y:Math.min(y,Y(0)),width:bw,height:Math.max(1,Math.abs(y-Y(0))),fill:c}]];
      if(tw(round(z))+4<cell)children.push(txt(cx,Math.min(h-20,Math.max(fh+1,z>=0?y-6:y+fh)),round(z)));
      if(tw(cap)+4<cell)children.push(txt(cx,h-7,cap));
      marks.push(hit(j,children,vals.length===labSpec.targets.length));
    });
  }
  const box="0 0 "+w+" "+h;
  if(svg.getAttribute("viewBox")!==box)svg.setAttribute("viewBox",box);
  syncSampleMarks(svg,marks);
  const caption=figure.querySelector("figcaption");
  const visibleCaption=v.caption+(occluded.length?"　标记附近的格值："+occluded.join("，"):"");
  if(caption.textContent!==visibleCaption)caption.textContent=visibleCaption;
  let legends=figure.querySelector(".atlas-line-legend");
  if(v.kind==="lines"){
    if(!legends){legends=document.createElement("div");legends.className="atlas-line-legend text-small";figure.insertBefore(legends,caption);}
    const id=v.series.map(s=>s.name).join("|");
    if(legends.dataset.series!==id){
       legends.replaceChildren();v.series.forEach((s,i)=>{const l=document.createElement("span"),mark=document.createElement("i");mark.setAttribute("aria-hidden","true");mark.style.setProperty("--trace-color",paint[i%paint.length]);mark.dataset.line=String(i);l.append(mark,document.createTextNode(s.name));legends.append(l);});legends.dataset.series=id;
    }
  }else if(legends)legends.remove();
  const desc=visibleCaption+(v.kind==="lines"?" 各曲线："+v.series.map(s=>s.name).join("、"):"");
  if(svg.getAttribute("aria-label")!==desc)svg.setAttribute("aria-label",desc);
}


preview.addEventListener("click",e=>{const hit=e.target.closest("[data-pick]");if(hit){closeLabGesture(true);ui.row=Number(hit.dataset.pick);pick.value=String(ui.row);refreshLab();saveMap();}});


const ui={mode:"net",scale:1,t:labSpec.initial,row:0,opened:-1,lesson:0,slice:-1,coords:"",archPart:"",panX:0,panY:0,overview:false};
const originalSize=document.createElement("button");
originalSize.type="button"; originalSize.className="btn btn-ghost rx-pct";
originalSize.setAttribute("aria-label","恢复 100% 原尺寸");originalSize.textContent="100%";
el(".rx-pct").replaceWith(originalSize);
const zoomAnnouncement=document.createElement("span");
zoomAnnouncement.className="sr-only";zoomAnnouncement.setAttribute("role","status");
zoomAnnouncement.setAttribute("aria-live","polite");zoomAnnouncement.setAttribute("aria-atomic","true");
originalSize.after(zoomAnnouncement);
let task=null, route=null,width=0, sourceEdge=-1, measureFrame=0;
let sourceNode=-1;
const sourceReturn=el(".rx-refback");
Object.assign(slider,{min:labSpec.min,max:labSpec.max,step:labSpec.step,value:ui.t});
pick.innerHTML=labSpec.targets.map(opt).join("");
el("[data-tname]").textContent=labSpec.label;
const equation=k=>'<span class="rx-equation">'+eqBank.get(k)+'</span>';
const roleText=(heading,value)=>value?'<p><span class="rx-aside text-small text-muted">'+heading+'</span>'+esc(value)+'</p>':'';

function sliceDims(text){
 const part=String(text).split(/→|⟶/).at(-1);
 const axis="(?:[1-9][0-9]*|[NMBCTEFK][₀-₉]*|\\(\\s*2\\s*ℓ\\s*\\+\\s*1\\s*\\))";
 const hit=part.match(new RegExp("(?<![0-9A-Za-z])"+axis+"(?:\\s*×\\s*"+axis+"){1,5}(?![0-9A-Za-z])","u"));
 if(!hit || /×\s*$/u.test(part.slice(0,hit.index)) || /^\s*×/u.test(part.slice(hit.index+hit[0].length)))return [];
 return hit[0].split("×").map(s=>{const v=s.replace(/\s+/g,"");return /^\d+$/.test(v)?Number(v):v;});
}
function sliceButton(step,j){
 const dims=sliceDims(step.shape);
 if(!dims.length)return "";
 const label="查看 "+dims.join(" × ")+" 的矩阵下标";
 return '<a class="lesson-index-link" id="'+prefix+'slice-'+task+'-'+ui.lesson+'-'+j+'" href="'+matrixHash(task,ui.lesson,j)+'" data-open-index="'+j+'">'+esc(label)+'</a>';
}
const inSite=document.documentElement.hasAttribute("data-atlas-site");
let matrixSection, matrixKey="", addressReady=false, restoringAddress=false, lastLocation="",returnTarget=null, writableHistory=true;
function matrixHash(t,l,j){return "#matrix/"+routeData[t].key+"/"+(l+1)+"/"+(j+1);}
function moduleHash(t,l){return "#modules/"+routeData[t].key+"/"+(l+1);}
function currentHash(){
 if(ui.mode==="net"&&architecture)return window.AtlasArchitecture.address(architectureKey(task),ui.archPart);
 if(ui.mode==="matrix")return matrixHash(task,ui.lesson,ui.slice);
 if(ui.mode==="detail")return moduleHash(task,ui.lesson);
 
 return (ui.mode==="lab"?"#lab/":"#network/")+routeData[task].key;
}
let loadedEntryId=null;
function captureReading(){
 if(task&&!pan.hidden&&(ui.mode==="net"||ui.mode==="lab")){
   ui.panX=pan.scrollLeft;ui.panY=pan.scrollTop;
 }
 return {...ui};
}
function persistentSnapshot(){
 const view=captureReading();
 if(inSite&&writableHistory)view.historyEntry=history.state?.atlasEntryId||null;
 return view;
}
function moveViewport(x=0,y=0){
 const left=pan.hidden?0:Math.max(0,Math.min(x,pan.scrollWidth-pan.clientWidth));
 const top=pan.hidden?0:Math.max(0,Math.min(y,pan.scrollHeight-pan.clientHeight));
 pan.scrollTo({left,top,behavior:"instant"});
 ui.panX=pan.scrollLeft;ui.panY=pan.scrollTop;
}
function writeAddress(method,hash,extra={}){
 if(!inSite||!addressReady||restoringAddress||!writableHistory)return;
 try{
  const state={...(history.state||{})};
  delete state.atlasFrom;delete state.atlasFocus;delete state.atlasIndices;
  if(method==="pushState"||!state.atlasEntryId)state.atlasEntryId=globalThis.crypto?.randomUUID?.()||String(Date.now())+"-"+Math.random().toString(36).slice(2);
  Object.assign(state,extra,{atlasRoute:hash,atlasReading:captureReading()});
  history[method](state,"",hash);
  lastLocation=location.href;
 }catch{writableHistory=false;}
}
function recordAddress(replace=false){
 if(!inSite||!addressReady||restoringAddress||!task||!writableHistory)return;
 const hash=currentHash();
 if(location.hash!==hash){
   writeAddress(replace?"replaceState":"pushState",hash);
   return;
 }
 const prior=history.state||{};
 const coords=ui.mode==="matrix"?ui.coords:undefined;
 if(!prior.atlasEntryId||prior.atlasRoute!==hash||prior.atlasIndices!==coords||JSON.stringify(prior.atlasReading)!==JSON.stringify(captureReading())){
   writeAddress("replaceState",hash,{atlasFrom:prior.atlasFrom,atlasFocus:prior.atlasFocus,atlasIndices:coords});
 }
}
function focusOn(target,block="center"){
 if(!target)return;
 requestAnimationFrame(()=>{
   if(!target.isConnected)return;
   target.focus?.({preventScroll:true});
   target.scrollIntoView({block,inline:"nearest",behavior:"instant"});
 });
}
function focusOnOpener(j){focusOn(lessonContent.querySelector('[data-open-index="'+j+'"]'));}
function openIndex(j){
 if(!sliceDims(routeData[task].edges[ui.lesson].lesson.steps[j]?.shape||"").length)return;
 const parent=moduleHash(task,ui.lesson);
 returnTarget={task,l:ui.lesson,j};
 writeAddress("replaceState",parent,{atlasFocus:j});
 ui.mode="matrix";ui.slice=j;ui.coords="";matrixKey="";
 resetBack();redraw();
 writeAddress("pushState",matrixHash(task,ui.lesson,j),{atlasFrom:parent,atlasIndices:ui.coords});
 saveMap();
 focusOn(matrixSection.querySelector(".index-back"),"start");
}
function backToStep(){
 const j=ui.slice;
 returnTarget={task,l:ui.lesson,j};
 if(inSite&&writableHistory&&history.state?.atlasFrom===moduleHash(task,ui.lesson)){history.back();return;}
 ui.mode="detail";ui.slice=-1;ui.coords="";matrixKey="";
 writeAddress("replaceState",moduleHash(task,ui.lesson),{atlasFocus:j});
 redraw();saveMap();focusOnOpener(j);returnTarget=null;
}
function parseAddress(){
 const extension=architecture?window.AtlasArchitecture.parseAddress(location.hash):null;
 const m=(extension?.base||location.hash).toLowerCase().match(/^#(matrix|modules|lab|network)(?:\/([a-z][a-z0-9-]*))?(?:\/([1-9]\d{0,2}))?(?:\/([1-9]\d{0,2}))?$/);
 if(!m)return null;
 const t=m[2]?Object.keys(routeData).find(k=>routeData[k].key===m[2]||k===m[2]):task||"cls";
 if(!t)return null;
 const l=boundedStage(t,m[3]?Number(m[3])-1:0),j=m[4]?Number(m[4])-1:-1;
 let mode=({matrix:"matrix",modules:"detail",lab:"lab",network:"net"})[m[1]];
 if(mode==="matrix"&&(l+1!==Number(m[3])||!m[2]||!sliceDims(routeData[t].edges[l].lesson.steps[j]?.shape||"").length))mode="detail";
 return {mode,t,l,j,archPart:mode==="net"?(extension?.part||""):""};
}
let changingAddressTask=false;
function applyAddress(initial=false){
 if(!inSite||(!initial&&lastLocation===location.href))return;
 lastLocation=location.href;
 const spec=parseAddress();if(!spec)return;
 restoringAddress=true;entryReleased=true;
 try{
   const previous={mode:ui.mode,t:task,l:ui.lesson,j:ui.slice};
   const canonical=spec.mode==="net"&&architecture?window.AtlasArchitecture.address(architectureKey(spec.t),spec.archPart):spec.mode==="matrix"?matrixHash(spec.t,spec.l,spec.j):spec.mode==="detail"?moduleHash(spec.t,spec.l):"#"+({net:"network",lab:"lab"})[spec.mode]+"/"+routeData[spec.t].key;
   const prior=history.state||{};
   const entry=prior.atlasRoute===canonical&&prior.atlasReading&&typeof prior.atlasReading==="object"?prior.atlasReading:null;
   const sameView=previous.mode===spec.mode&&previous.t===spec.t&&
     (!(spec.mode==="detail"||spec.mode==="matrix")||previous.l===spec.l)&&
     (spec.mode!=="matrix"||previous.j===spec.j);
   if(task!==spec.t){
     changingAddressTask=true;
     try{root.querySelector('[data-task="'+spec.t+'"]')?.click();}
     finally{changingAddressTask=false;}
   }
   const resumedHere=initial&&sameView&&loadedEntryId&&loadedEntryId===prior.atlasEntryId;
   if(entry&&!resumedHere)readAuxiliaryState(entry);
   else if(!sameView){ui.scale=1;ui.overview=false;ui.opened=-1;ui.panX=0;ui.panY=0;}
   ui.mode=spec.mode;ui.lesson=spec.l;ui.slice=spec.mode==="matrix"?spec.j:-1;
   ui.archPart=spec.archPart;
   ui.coords=spec.mode==="matrix"?(prior.atlasIndices??entry?.coords??(sameView?ui.coords:"")):"";
   const x=ui.panX,y=ui.panY;
   matrixKey="";resetBack();redraw();moveViewport(x,y);
   if(!initial){
     if(ui.mode==="matrix")focusOn(matrixSection.querySelector(".index-back"),"start");
     if(ui.mode==="detail"){
       const j=history.state?.atlasFocus??returnTarget?.j??(previous.mode==="matrix"?previous.j:null);
       if(Number.isInteger(j))focusOnOpener(j);
     }
   }
   returnTarget=null;
 }finally{restoringAddress=false;}
 // Synchronize the reached entry and the model's resume point without adding a history step.
 recordAddress(true);
 persist();
}
function startAddress(){
 if(!inSite)return;
 addressReady=true;applyAddress(true);
 if(!parseAddress()){
   if(!location.hash)recordAddress(true);
   redraw();
 }
 window.addEventListener("popstate",()=>applyAddress());
 window.addEventListener("hashchange",()=>applyAddress());
}
function initIndex(){
 matrixSection=document.createElement("section");matrixSection.className="atlas-index-view";matrixSection.hidden=true;
 matrixSection.setAttribute("aria-label","矩阵下标查看器");host.append(matrixSection);
 lessonContent.addEventListener("click",e=>{
  const a=e.target.closest("a[data-open-index]");
  if(!a||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  e.preventDefault();openIndex(Number(a.dataset.openIndex));
 });
 matrixSection.addEventListener("click",e=>{
  if(!e.target.closest("a.index-back")||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  e.preventDefault();backToStep();
 });
 root.addEventListener("keydown",e=>{if(e.key==="Escape"&&ui.mode==="matrix"){e.preventDefault();backToStep();}});
}
function renderIndex(){
 const r=routeData[task],edge=r.edges[ui.lesson],step=edge?.lesson?.steps[ui.slice],ds=sliceDims(step?.shape||"");
 if(!ds.length){ui.mode="detail";ui.slice=-1;matrixSection.hidden=true;lessonSection.hidden=false;renderLesson();return;}
 const key=matrixHash(task,ui.lesson,ui.slice);
 if(key===matrixKey)return;
 matrixKey=key;
 const axis=ds.map((_,i)=>"轴 "+(i+1));
 const hasDegree=ds.includes("(2ℓ+1)");
 if(ds.length===2){axis[0]="行";axis[1]="列";}
 if(ds.length===3&&!hasDegree){axis[0]="组";axis[1]="组内行";axis[2]="列";}
 const saved=String(ui.coords||"").split(",");
 const v=ds.map((d,i)=>typeof d==="string"?(saved[i]===d?d:1):(Number.isInteger(+saved[i])&&+saved[i]>=1&&+saved[i]<=d?+saved[i]:1));
 const inputs=ds.map((d,i)=>typeof d==="string"
   ?'<label class="form-label">'+axis[i]+'（长度 '+esc(d)+'）<select class="form-select" data-symbolic-axis="'+i+'" aria-label="'+axis[i]+'下标"><option value="first">首项 1</option><option value="last"'+(v[i]===d?' selected':'')+'>末项 '+esc(d)+'</option></select></label>'
   :'<label class="form-label">'+axis[i]+'（1–'+d+'）<input data-slice-axis="'+i+'" class="form-control" type="number" inputmode="numeric" aria-label="'+axis[i]+'下标" min="1" max="'+d+'" step="1" value="'+v[i]+'"></label>').join("");
 matrixSection.innerHTML='<a class="btn index-back" href="'+moduleHash(task,ui.lesson)+'">← 返回原计算步骤</a>'+
  '<p class="index-context text-small text-muted">'+esc(edge.name+" · 第 "+(ui.slice+1)+" 步")+'</p>'+
  '<h3>'+ds.join(" × ")+' 矩阵下标</h3><div class="index-layout"><div><h4>'+esc(step.label)+'</h4>'+
  lessonEq(step.eq)+'<p class="index-rule">'+esc(step.why)+'</p></div>'+
  '<div><div class="slice-inputs">'+inputs+'</div><div class="slice-array"></div><p class="slice-caption" aria-live="polite"></p></div></div>';
 const entry=coords=>'<math xmlns="http://www.w3.org/1998/Math/MathML"><msub><mi>T</mi><mrow>'+coords.map(n=>{
   if(typeof n==="number")return '<mn>'+n+'</mn>';
   if(n==="(2ℓ+1)")return '<mrow><mn>2</mn><mi>ℓ</mi><mo>+</mo><mn>1</mn></mrow>';
   const digits=Array.from(n.slice(1)).map(c=>"₀₁₂₃₄₅₆₇₈₉".indexOf(c)).join("");
   return digits?'<msub><mi>'+esc(n[0])+'</mi><mn>'+digits+'</mn></msub>':'<mi>'+esc(n)+'</mi>';
 }).join('<mo>,</mo>')+'</mrow></msub></math>';
 function ticks(n,s){
  if(typeof n==="string")return [1,null,n];
  const values=[...new Set([1,s,n])].sort((a,b)=>a-b),out=[];
  values.forEach((v,i)=>{if(i&&v-values[i-1]>1)out.push(null);out.push(v);});return out;
 }
 function draw(){
  const y=ds.length-2,x=ds.length-1;
  const body=ticks(ds[y],v[y]).map(i=>'<tr>'+ticks(ds[x],v[x]).map(j=>{
    const t=j===null?(i===null?'⋱':'⋯'):i===null?'⋮':entry([...v.slice(0,y),i,j]);
    return '<td'+(i===v[y]&&j===v[x]?' class="slice-picked"':'')+'>'+t+'</td>';
  }).join("")+'</tr>').join("");
  matrixSection.querySelector(".slice-array").innerHTML='<div class="slice-brackets"><table aria-label="矩阵中的选定元素和边界下标"><tbody>'+body+'</tbody></table></div>';
  const symbolic = ds.some(d=>typeof d==="string") ? (hasDegree?'分量轴的长度由阶数 ℓ 决定。当 ℓ 为 0、1、2、3 时，长度依次为 1、3、5、7。':'符号轴的长度由本次样本决定。')+'这里可查看首项或末项，长度为 1 时两项重合。' : '';
  matrixSection.querySelector(".slice-caption").innerHTML='当前选中 '+entry(v)+'。'+(ds.length>2?'固定前 '+(ds.length-2)+' 个索引，显示最后两轴。':'')+'T 代表本步张量，下标从 1 起计。'+symbolic;
  ui.coords=v.join(",");
 }
 matrixSection.querySelectorAll("[data-symbolic-axis]").forEach(select=>{
   const i=+select.dataset.symbolicAxis;
   select.addEventListener("change",()=>{v[i]=select.value==="last"?ds[i]:1;draw();saveMap();});
 });
 matrixSection.querySelectorAll("[data-slice-axis]").forEach(input=>{
  const i=Number(input.dataset.sliceAxis);
  input.addEventListener("input",()=>{const n=Number(input.value);if(input.value!==""&&Number.isInteger(n)&&n>=1&&n<=ds[i]){v[i]=n;draw();recordAddress();}});
  input.addEventListener("change",()=>{const n=input.value===""?v[i]:Number(input.value);v[i]=Number.isFinite(n)?Math.min(ds[i],Math.max(1,Math.round(n))):v[i];input.value=String(v[i]);draw();saveMap();});
 });
 draw();
}


const lessonSection=document.createElement("section");
lessonSection.className="atlas-lesson";
lessonSection.hidden=true;
lessonSection.setAttribute("aria-label","模块逐步计算");
lessonSection.innerHTML='<div class="lesson-controls"><label class="form-label lesson-picker">选择模块<select class="form-select" data-lesson-pick></select></label><div class="lesson-paging"><button type="button" class="btn" data-lesson-move="-1" aria-label="上一个模块">上一个</button><span class="lesson-count text-small text-muted"></span><button type="button" class="btn" data-lesson-move="1" aria-label="下一个模块">下一个</button></div></div><div class="lesson-content"></div>';
const viewBar=el("[data-view=net]").parentElement;
viewBar.setAttribute("aria-label","选择阅读方式");
function viewButton(mode,caption){
 const b=document.createElement("button");b.type="button";b.className="btn";b.dataset.view=mode;b.textContent=caption;b.setAttribute("aria-pressed","false");return b;
}
viewBar.insertBefore(viewButton("detail","模块拆解"),el("[data-view=lab]"));
host.append(lessonSection);
const lessonPick=lessonSection.querySelector("[data-lesson-pick]");
const lessonContent=lessonSection.querySelector(".lesson-content");
const roleNames={data:"样本数据",aux:"样本辅助量",training:"训练旁路",parameter:"模型参数",property:"性质检验"};
let lastLessonTask=null,entryReleased=false,renderedLesson="";
initIndex();
// The standalone bridge can deliver the initial saved state after first paint.
// An explicitly addressed view wins until the reader starts interacting.
for(const eventName of ["pointerdown","keydown","click","input"]){
 root.addEventListener(eventName,event=>{if(event.isTrusted)entryReleased=true;},{capture:true});
}
function boundedStage(taskKey,index){
 const n=routeData[taskKey].edges.length;
 return Number.isInteger(index)?Math.max(0,Math.min(n-1,index)):0;
}
function setReading(mode,stage=ui.lesson,scroll=false){

 ui.mode=mode;ui.lesson=boundedStage(task,stage);ui.scale=1;ui.overview=false;ui.opened=-1;
 ui.archPart=mode==="net"&&architecture?"map/"+(ui.lesson+1):"";
 resetBack();redraw();pan.scrollTo(0,0);saveMap();
 if(scroll){
   const target=mode==="detail"?lessonPick:host.querySelector('[data-view="'+mode+'"]');
   focusOn(target,"start");
 }
}
function changeLesson(next){
 ui.lesson=boundedStage(task,next);renderLesson();saveMap();
}
lessonPick.addEventListener("change",()=>changeLesson(Number(lessonPick.value)));
lessonSection.querySelectorAll("[data-lesson-move]").forEach(b=>b.addEventListener("click",()=>changeLesson(ui.lesson+Number(b.dataset.lessonMove))));
lessonSection.addEventListener("click",e=>{
 const link=e.target.closest("[data-locate-map]");
 if(!link)return;
 const i=ui.lesson;setReading("net",i);
 if(architecture?.hasMap)return;
 const details=paper.querySelector('details[data-edge="'+i+'"]');
 if(details){details.open=true;focusOn(details.querySelector("summary"),"center");}
});
paper.addEventListener("click",e=>{
 const trigger=e.target.closest("[data-read-edge]");
 if(trigger){e.preventDefault();setReading("detail",Number(trigger.dataset.readEdge),true);}
});
function endLabel(n,tag){
 return '<div class="lesson-endpoint"><svg viewBox="-25 -25 50 50" aria-hidden="true">'+makeMark(n.mark,0)+'</svg><div><small class="text-small text-muted">'+tag+'</small><div><span class="lesson-variable">'+esc(n.id)+'</span>'+esc(n.name)+'</div><div class="rx-shape">'+esc(n.shape)+'</div></div></div>';
}
function narrative(s){
 const out=String(s).split(/(?=【[^】]+】)/u).map(x=>x.trim()).filter(Boolean);
 return out.map(x=>{const m=x.match(/^【([^】]+)】(.*)$/su);return m?'<p><span class="rx-aside text-small text-muted">'+esc(m[1])+'</span>'+esc(m[2])+'</p>':'<p>'+esc(x)+'</p>';}).join("");
}
function lessonEq(id){const tex=eqBank.get(id);if(!tex)throw Error("Missing detailed equation "+id);return '<div class="lesson-equation" data-source-eq="'+esc(id)+'">'+tex+'</div>';}
function renderLesson(){
 const r=routeData[task];ui.lesson=boundedStage(task,ui.lesson);
 const i=ui.lesson,a=r.nodes[i],b=r.nodes[i+1],edge=r.edges[i],d=edge.lesson;
 const lessonKey=task+"/"+i;
 if(renderedLesson===lessonKey){reflowLessonMath();return;}
 renderedLesson=lessonKey;
 if(lastLessonTask!==task){
  lessonPick.innerHTML=r.edges.map((v,j)=>'<option value="'+j+'">'+esc((j+1)+'. '+r.nodes[j].id+' → '+r.nodes[j+1].id+'　'+v.name)+'</option>').join("");
  lastLessonTask=task;
 }
 lessonPick.value=String(i);
 lessonSection.querySelector(".lesson-count").textContent=(i+1)+" / "+r.edges.length;
 lessonSection.querySelector('[data-lesson-move="-1"]').disabled=i===0;
 lessonSection.querySelector('[data-lesson-move="1"]').disabled=i===r.edges.length-1;
 const steps=d.steps.map((s,j)=>'<li class="lesson-step"><div class="lesson-step-head"><div class="lesson-step-title">'+esc((j+1)+'. '+s.label)+'</div><span class="lesson-type text-small">'+esc(roleNames[s.role||"data"])+'</span><span class="lesson-shape text-small">'+esc(s.shape)+'</span></div><div class="lesson-work">'+lessonEq(s.eq)+'<p>'+esc(s.why)+'</p>'+sliceButton(s,j)+'</div></li>').join("");
 const sources=d.refs.map(([label,url])=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+'</a>').join("");
 const bridge='<svg class="lesson-arrow" viewBox="0 0 32 16" aria-hidden="true"><path d="M1 8 H29 M23 2 L29 8 23 14" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
 lessonContent.innerHTML='<div class="lesson-endpoints">'+endLabel(a,"输入")+bridge+endLabel(b,"输出")+'</div>'+
   '<div class="lesson-notes lesson-purpose"><div><h4>这一步为什么这样算</h4>'+narrative(d.meaning)+'</div></div>'+
   '<ol class="lesson-steps" aria-label="中间计算">'+steps+'</ol>'+
   '<div class="lesson-notes"><div><h4>验算与推论</h4>'+narrative(d.check)+'</div></div>'+
   '<div class="lesson-links text-small">'+sources+'</div><div class="lesson-links"><button type="button" class="btn btn-ghost" data-locate-map>在网络图中定位这一步</button></div>';
 reflowLessonMath();
}
function reflowLessonMath(){
 if(lessonSection.hidden)return;
 for(const holder of lessonContent.querySelectorAll(".lesson-equation")){
   const available=holder.clientWidth;
   if(!available||holder.dataset.typesetWidth===String(available))continue;
   if(holder.dataset.typesetWidth&&holder.dataset.sourceEq)holder.innerHTML=eqBank.get(holder.dataset.sourceEq);
   holder.dataset.typesetWidth=String(available);
   const original=holder.querySelector("math");
   if(!original)continue;
   const leaves=[...original.querySelectorAll("mi,mo,mn,mtext")];
   if(!leaves.length)continue;
   const edge=holder.getBoundingClientRect();
   if(leaves.every(q=>{const b=q.getBoundingClientRect();return b.right<=edge.right+1&&b.left>=edge.left-1;}))continue;
   const row=original.querySelector("semantics>mrow");
   if(row){
     let children=[...row.children];
     const cuts=children.map((c,j)=>j>0 && c.localName==="mo" && ["=","≈","∈","→","+","−",";",",","∥","⇒","≔"].includes(c.textContent.trim())?j:-1).filter(j=>j>=0);
     if(cuts.length){
       const pieces=document.createDocumentFragment();let start=0;
       for(const end of [...cuts,children.length]){
         const m=original.cloneNode(false);m.removeAttribute("data-k");
         const sub=document.createElementNS("http://www.w3.org/1998/Math/MathML","mrow");
         children.slice(start,end).forEach(c=>sub.append(c.cloneNode(true)));m.append(sub);pieces.append(m);start=end;
       }
       holder.replaceChildren(pieces);
     }
   }
   // Keep indivisible matrices or cases intact and locally scrollable.
   for(const m of holder.querySelectorAll("math")){
     if(m.getBoundingClientRect().width>available+1){
        const wrap=document.createElement("span");wrap.className="lesson-matrix-scroll";m.before(wrap);wrap.append(m);
     }
   }
 }
}
function architectureKey(t){return routeData[t]?.key||t;}
const architecture=inSite&&document.getElementById("atlas-architecture-data")&&window.AtlasArchitecture
 ? window.AtlasArchitecture.create(host,part=>{
     ui.archPart=part;
     architecture.refresh(architectureKey(task),part);
     saveMap();
   },redraw)
 : null;
function updateReading(){
 const structure=ui.mode==="net"&&architecture
   ? !addressReady||changingAddressTask||architecture.refresh(architectureKey(task),ui.archPart)
   : false;
 if(ui.mode!=="net")architecture?.refresh("");
 el(".rx-meta").hidden=Boolean(structure);
 const idx=ui.mode==="matrix",d=ui.mode==="detail",drawing=!idx&&!d;
 root.dataset.reading=idx?"detail":ui.mode;
 matrixSection.hidden=!idx;lessonSection.hidden=!d;pan.hidden=!drawing||Boolean(structure);
 el(".rx-legend").hidden=!drawing||Boolean(structure);el("[data-zoom]").parentElement.hidden=!drawing||Boolean(structure);
 if(d)renderLesson();
 if(idx)renderIndex();
}

function arrowBody(i){
  const e=route.edges[i],a=route.nodes[i],b=route.nodes[i+1];
  const feeds=(e.feeds||[]).map(id=>{
    const j=route.nodes.findIndex(n=>n.id===id);
    if(j<0)throw new Error("Unknown activation "+id);
    return '<a data-ref="'+j+'" data-parent="'+i+'" href="#'+prefix+'n'+j+'" aria-label="定位 '+esc(id+" "+route.nodes[j].name)+'">'+esc(id)+'</a>';
  }).join(" ");
  return '<div class="rx-detail"><details data-edge="'+i+'"'+(ui.opened===i?' open':'')+'><summary><span class="rx-opname text-small"><span class="rx-caret" aria-hidden="true">▸</span>'+esc(e.name)+'</span>'+equation(e.eq)+(e.hint?'<span class="rx-sidehint text-small text-muted">'+esc(e.hint)+'</span>':'')+'</summary><div class="rx-explain"><div class="text-small text-muted">'+esc(a.id+" · "+a.shape)+' → '+esc(b.id+" · "+b.shape)+'</div><p>'+esc(e.explain)+'</p>'+(e.more||[]).map(equation).join("")+labAux(e.aux)+roleText("权重与配置",e.params)+(ui.mode==="net"?'<button type="button" class="btn lesson-edge-action" data-read-edge="'+i+'">查看分步计算（'+e.lesson.steps.length+' 步）</button>':'')+'</div></details>'+(feeds?'<div class="rx-feeds text-small"><span class="text-muted">另取</span>'+feeds+'</div>':'')+'</div>';
}
function drawNode(i){
  const n=route.nodes[i];
  return '<div class="rx-node" id="'+prefix+'n'+i+'" data-node="'+i+'"><svg class="rx-glyph" viewBox="-25 -25 50 50" aria-hidden="true">'+makeMark(n.mark,i)+'</svg><div id="'+prefix+'node-info-'+i+'"><div class="rx-node-name"><span class="rx-id">'+esc(n.id)+'</span><span>'+esc(n.name)+'</span></div><div class="rx-shape text-small text-muted">'+esc(n.shape)+'</div>'+(n.value!=null?'<div class="rx-value">'+esc(n.value)+'</div>':'')+'</div></div>';
}
function shaft(up){
  const head=up?'M3 8L8 2 13 8':'M3 2L8 8 13 2';
  return '<svg aria-hidden="true"><line x1="8" x2="8" y1="1" y2="99%" stroke="var(--route-line)"/><svg x="0" '+(up?'y="0"':'y="100%"')+' width="16" height="10" overflow="visible"><path '+(up?'':'transform="translate(0,-10)"')+' d="'+head+'" fill="none" stroke="var(--route-line)" stroke-width="1.3"/></svg></svg>';
}
function link(i,up){return '<div class="rx-link"><span class="rx-shaft" data-shaft="'+i+'">'+shaft(up)+'</span>'+arrowBody(i)+'</div>';}
function diagram(){
  const n=route.nodes.length;
  if(width<560){
    let s=drawNode(0);
    for(let i=0;i<n-1;i++)s+=link(i,false)+drawNode(i+1);
    paper.innerHTML='<div class="rx-lane">'+s+'</div>';
  }else{
    const split=Math.ceil(n/2)-1;
    let left=drawNode(0),right=drawNode(split+1);
    for(let i=0;i<split;i++)left+=link(i,false)+drawNode(i+1);
    for(let i=split+1;i<n-1;i++)right+=link(i,true)+drawNode(i+1);
    const x=16, rightX=width/2+(parseFloat(getComputedStyle(root).fontSize)||16)*.8+16;
    const turnSvg='<svg aria-hidden="true"><path d="M'+x+' 0 V14 H'+rightX+' V1 M'+(rightX-4)+' 7 L'+rightX+' 1 '+(rightX+4)+' 7" fill="none" stroke="var(--route-line)" stroke-width="1.2"/></svg>';
    paper.innerHTML='<div class="rx-grid"><div class="rx-lane rx-lane-down">'+left+'</div><div class="rx-turn">'+turnSvg+arrowBody(split)+'</div><div class="rx-lane rx-lane-up">'+right+'</div></div>';
  }
  if(sourceEdge>=0)placeSourceReturn(false);
  paper.querySelectorAll("details[data-edge]").forEach(d=>d.addEventListener("toggle",()=>{
    if(!d.isConnected)return;
    const i=Number(d.dataset.edge);
    if(d.open&&ui.opened!==i){
      ui.opened=i;
      paper.querySelectorAll("details[open]").forEach(o=>{if(o!==d)o.open=false;});
      saveMap();
    }else if(!d.open&&ui.opened===i){ui.opened=-1;saveMap();}
    scheduleSize();
  }));
}
// Numeric experiments keep the same nodes, operators and feature dimensions
// until the task or view changes. Only patch values produced by the new input.
let labFrame=0, renderedT=NaN, renderedRow=-1, renderedTask=null, labBindings=null;
const liveInputValue=el("[data-tv]");
// A physical slider gesture can leave many diagram rows below the viewport.
// Keep the live sample and visible rows current. Reconcile all deferred
// fields on reveal or release, including text needed by the worked example.
let numericDrag=null;
function applyLabValue(node,text,optional=false){
  node.textContent=text;
  if(optional)node.parentElement.hidden=!text;
}
function writeLabField(node,text,optional=false){
  const gate=numericDrag?.fields.get(node);
  if(gate&&(!gate.visible||(gate.detail&&!gate.element.open))){
    gate.pending.set(node,{text,optional});return;
  }
  gate?.pending.delete(node);applyLabValue(node,text,optional);
}
function revealLabGate(gate,force=false){
  if(!force&&(!gate.visible||(gate.detail&&!gate.element.open)))return;
  for(const [node,{text,optional}] of gate.pending)applyLabValue(node,text,optional);
  gate.pending.clear();
}
function closeLabGesture(commit){
  const drag=numericDrag;
  if(!drag)return;
  if(commit)refreshLab();
  if(numericDrag!==drag)return;
  numericDrag=null;drag.observer.disconnect();
  if(commit)for(const gate of drag.gates.values())revealLabGate(gate,true);
}
slider.addEventListener("pointerdown",e=>{
  if(e.button!==0||ui.mode!=="lab"||!slider.closest('[data-math-display="svg"]')||
     typeof IntersectionObserver!=="function")return;
  closeLabGesture(true);
  const fields=new Map(),gates=new Map(),bindings=getLabBindings(),pad=80;
  const observer=new IntersectionObserver(records=>{
    if(!numericDrag||numericDrag.gates!==gates)return;
    for(const r of records){
      const g=gates.get(r.target);if(!g)continue;
      g.visible=r.isIntersecting;if(g.visible)revealLabGate(g);
    }
  },{rootMargin:pad+"px"});
  function observe(element,list,detail){
    if(!element)return;
    const rect=element.getBoundingClientRect();
    const visible=rect.bottom>=-pad&&rect.top<=innerHeight+pad;
    const g={element,visible,detail,pending:new Map()};gates.set(element,g);
    for(const node of list)if(node)fields.set(node,g);
    observer.observe(element);
  }
  for(const n of bindings.nodes)observe(n?.closest("[data-node]"),[n],false);
  for(const e of bindings.edges)observe(e.explain?.closest("details"),[e.explain,e.aux],true);
  numericDrag={id:e.pointerId,fields,gates,observer};
});
for(const event of ["pointerup","pointercancel"])window.addEventListener(event,e=>{
  if(numericDrag&&numericDrag.id===e.pointerId)closeLabGesture(true);
},true);
slider.addEventListener("blur",()=>closeLabGesture(true));
window.addEventListener("blur",()=>closeLabGesture(true));
document.addEventListener("visibilitychange",()=>{if(document.hidden)closeLabGesture(true);});
paper.addEventListener("toggle",e=>{
  const gate=numericDrag?.gates.get(e.target);if(gate&&e.target.open)revealLabGate(gate,true);
},true);

function labAux(text){
  if(ui.mode!=="lab")return roleText("样本辅助量",text);
  return '<p'+(text?'':' hidden')+'><span class="rx-aside text-small text-muted">样本辅助量</span><span data-lab-aux>'+esc(text||"")+'</span></p>';
}
function getLabBindings(){
  if(labBindings?.nodes[0]?.isConnected)return labBindings;
  const nodes=[],edges=[];
  for(const n of paper.querySelectorAll("[data-node]"))nodes[Number(n.dataset.node)]=n.querySelector(".rx-value");
  for(const d of paper.querySelectorAll("details[data-edge]"))edges[Number(d.dataset.edge)]={
    explain:d.querySelector(".rx-explain > p"),aux:d.querySelector("[data-lab-aux]"),hint:d.querySelector(".rx-sidehint")
  };
  labBindings={nodes,edges};
  return labBindings;
}
function refreshLab(){
  if(labFrame)cancelAnimationFrame(labFrame);
  labFrame=0;
  if(ui.mode!=="lab"||!task||renderedTask===task&&renderedT===ui.t&&renderedRow===ui.row)return;
  const previous=route, next=experiment(ui.t,ui.row,task==="seg");
  const bindings=getLabBindings();
  if(!bindings.nodes[0]||bindings.nodes.length!==next.nodes.length||bindings.edges.length!==next.edges.length){redraw();return;}
  // No geometry reads after writing dynamic values. ResizeObserver adjusts the
  // canvas bounds if a longer value wraps, without measuring every equation.
  if(renderedT!==ui.t)liveInputValue.textContent=fmt(ui.t);
  drawSample(next.visual,true);
  next.nodes.forEach((n,index)=>{
    if(n.value!==previous.nodes[index].value)writeLabField(bindings.nodes[index],n.value);
  });
  next.edges.forEach((e,index)=>{
    const old=previous.edges[index],target=bindings.edges[index];
    if(e.explain!==old.explain)writeLabField(target.explain,e.explain);
    if(e.aux!==old.aux)writeLabField(target.aux,e.aux||"",true);
    if(e.hint!==old.hint&&target.hint)target.hint.textContent=e.hint;
  });
  const last=next.nodes.at(-1),scores=next.nodes.at(-2);
  if(last.value!==previous.nodes.at(-1).value||scores.value!==previous.nodes.at(-2).value)
    readout.textContent=last.name+"　"+last.value;
  route=next;updateTraceInspector();renderedT=ui.t;renderedRow=ui.row;renderedTask=task;
}
function queueLab(){
  if(!labFrame)labFrame=requestAnimationFrame(refreshLab);
}

const manual=document.createElement("details");manual.className="trace-worked";manual.hidden=true;
manual.innerHTML='<summary>逐项验算</summary><label class="form-label">选择本实验的一步<select class="form-select" data-sample-op></select></label><div class="trace-inspector-text"><div class="trace-equation"></div><p data-sample-in></p><p data-sample-out></p><p data-sample-why></p><p class="text-small text-muted" data-sample-aux></p></div>';
readout.after(manual);
let manualTask="",manualStage=-1;
const sampleChoice=manual.querySelector("select");
sampleChoice.addEventListener("change",()=>{ui.traceStep=Number(sampleChoice.value);updateTraceInspector();saveMap();});
manual.addEventListener("toggle",()=>{if(manual.open)updateTraceInspector();});
function showTraceLine(selector,label,n){
  const line=manual.querySelector(selector);
  if(!line.firstElementChild){
    const heading=document.createElement("span"),value=document.createElement("span");
    line.replaceChildren(heading,value);
  }
  const prefix=label+"　"+n.id+" · "+n.shape+"　";
  if(line._atlasPrefix!==prefix){line.firstElementChild.textContent=prefix;line._atlasPrefix=prefix;}
  if(line._atlasValue!==n.value){line.lastElementChild.textContent=n.value;line._atlasValue=n.value;}
}

function updateTraceInspector(){
 const active=ui.mode==="lab";manual.hidden=!active;
 if(!active||!manual.open||!route?.edges.length)return;
 const id=Math.max(0,Math.min(route.edges.length-1,Number.isInteger(ui.traceStep)?ui.traceStep:0));
 const e=route.edges[id],a=route.nodes[id],b=route.nodes[id+1];
 if(manualTask!==task){
   sampleChoice.innerHTML=route.edges.map((x,j)=>'<option value="'+j+'">'+esc((j+1)+'. '+x.name)+'</option>').join("");
   manualTask=task;manualStage=-1;
 }
 sampleChoice.value=String(id);
 if(manualStage!==id){manual.querySelector(".trace-equation").innerHTML=equation(e.eq);manualStage=id;}
 const write=(q,t)=>{const n=manual.querySelector(q);if(n.textContent!==t)n.textContent=t;};
 showTraceLine("[data-sample-in]","输入",a);
 showTraceLine("[data-sample-out]","输出",b);
 write("[data-sample-why]",e.explain||"");write("[data-sample-aux]",e.aux||"");
}


function activeRoute(){
  if(labFrame){cancelAnimationFrame(labFrame);labFrame=0;}
  closeLabGesture(false);labBindings=null;
  const numeric=ui.mode==="lab";
  route=numeric?experiment(ui.t,ui.row,task==="seg"):routeData[task];
  el(".rx-meta").textContent=numeric?labSpec.note:route.meta;
  labLayout.hidden=!numeric;el(".rx-lab-controls").hidden=!numeric;readout.hidden=!numeric;
  if(numeric){
    el("[data-tv]").textContent=fmt(ui.t);
    drawSample(route.visual);
    renderedT=ui.t;renderedRow=ui.row;renderedTask=task;
    const last=route.nodes.at(-1),scores=route.nodes.at(-2);
    readout.textContent=last.name+"　"+last.value;
  }
  updateTraceInspector();
  host.querySelectorAll("[data-view]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.view===(ui.mode==="matrix"?"detail":ui.mode))));
}
function longMath(){
  paper.querySelectorAll(".rx-equation").forEach(box=>{
    const m=box.firstElementChild;
    if(m?.localName!=="math"||box.clientWidth<80)return;
    if(m.scrollWidth<=box.clientWidth+1&&m.getBoundingClientRect().width/ui.scale<=box.clientWidth+1)return;
    const row=m.querySelector("semantics>mrow");
    if(!row)return;
    const children=[...row.children];
    const cuts=children.map((e,i)=>e.localName==="mo"&&["=","+",",",";","∥"].includes(e.textContent.trim())?i:-1).filter(i=>i>0);
    if(!cuts.length)return;
    const pack=document.createDocumentFragment();
    let start=0;
    for(const end of [...cuts,children.length]){
      if(end<=start)continue;
      const piece=m.cloneNode(false);piece.removeAttribute("data-k");
      const r=document.createElementNS("http://www.w3.org/1998/Math/MathML","mrow");
      children.slice(start,end).forEach(c=>r.append(c.cloneNode(true)));piece.append(r);pack.append(piece);start=end;
    }
    box.replaceChildren(pack);box.classList.add("rx-longmath");
  });
}
const stagePanel=document.createElement("section");
stagePanel.className="rx-stage-overview";
stagePanel.hidden=true;
stagePanel.setAttribute("aria-label","完整数据流的阶段概览");
pan.insertBefore(stagePanel,space);
const fitControl=el("[data-fit]");
let stageIdentity="",stageIsVisible=false;
function renderStageOverview(){
 const tag=ui.mode+"|"+task;
 if(stageIdentity===tag)return;
 const numeric=ui.mode==="lab";
 const stages=numeric?sampleGroups(route):routeData[task].groups;
 const groups=[];
 let end=0;
 for(const [id,title] of stages){
   const j=route.nodes.findIndex(n=>n.id===id);
   if(j<=end)continue;
   groups.push({start:end,end:j,title});end=j;
 }
 if(end<route.edges.length)groups.push({start:end,end:route.edges.length,title:route.nodes.at(-1).name});
 const buttons=groups.map(({start,end,title},idx)=>{
   const n=route.nodes[end];
   const desc="查看第 "+(start+1)+(end>start+1?" 至 "+end:"")+" 步";
   return '<li><button type="button" class="rx-stage-jump" data-stage-edge="'+start+'" aria-label="'+esc(title+"，"+n.id+" "+n.shape+"，"+desc)+'"><span class="rx-stage-number" aria-hidden="true">'+(idx+1)+'</span><span class="rx-stage-lines"><span>'+esc(title)+'</span><span class="rx-stage-shape">'+esc(n.shape)+'</span></span></button></li>';
 }).join("");
 const initial=route.nodes[0],modelLabel=config.name;
 const taskLabel=routeData[task].label;
 stagePanel.innerHTML='<div class="rx-stage-heading"><h3><span class="rx-stage-model">'+esc(modelLabel)+' · </span>'+esc(taskLabel+"概览")+'</h3><button type="button" class="btn btn-ghost" data-leave-stages>返回原尺寸</button></div><p class="rx-stage-in text-small">输入 · <span class="rx-stage-input-name">'+esc(initial.name)+'　</span>'+esc(initial.shape)+'</p><ol class="rx-stage-list">'+buttons+'</ol>';
 stageIdentity=tag;
 stagePanel.removeAttribute("data-stage-layout");
}
stagePanel.addEventListener("click",e=>{
 const target=e.target.closest("[data-stage-edge],[data-leave-stages]");
 if(!target)return;
 const index=target.hasAttribute("data-stage-edge")?Number(target.dataset.stageEdge):-1;
 ui.overview=false;ui.scale=1;ui.opened=index;
 resetBack();redraw();
 const summary=paper.querySelector('details[data-edge="'+index+'"] summary');
 if(summary)focusOn(summary,"center");else focusOn(originalSize,"center");
 pan.scrollTo(0,0);saveMap();
});
function viewportBounds(){
 const vp=window.visualViewport;
 const top=vp?.offsetTop||0;
 const height=vp?.height||window.innerHeight||document.documentElement.clientHeight;
 const mast=document.querySelector(".atlas-mast");
 const sticky=mast&&["fixed","sticky"].includes(getComputedStyle(mast).position);
 const mastEdge=sticky?Math.max(0,mast.getBoundingClientRect().bottom-top):0;
 return {top:top+mastEdge,height:height-mastEdge};
}
function lensHeight(){
 const b=viewportBounds();
 // Reserve two small margins in addition to any sticky site header.
 return Math.max(1,Math.floor(b.height-28));
}
function minScale(){return .85;}
function size(){
 if(pan.hidden)return;
 const fullHeight=paper.offsetHeight, ceiling=lensHeight();
 if(!fullHeight)return;
 const fitScale=Math.min(1,ceiling/fullHeight);
 const compact=ui.overview&&(width<600||fitScale<.87);
 const z=ui.overview?(compact?1:fitScale):Math.max(minScale(),Math.min(2.5,ui.scale||1));
 ui.scale=z;
 if(compact)renderStageOverview();
 stagePanel.hidden=!compact;stageIsVisible=compact;
 space.inert=compact;
 if(compact)space.setAttribute("aria-hidden","true");else space.removeAttribute("aria-hidden");
 pan.classList.toggle("is-stage-overview",compact);
 pan.classList.toggle("is-zoom",!compact&&z>1);
 fitControl.setAttribute("aria-pressed",String(ui.overview===true));
 space.style.width=Math.ceil(width*z)+"px";space.style.height=Math.ceil(fullHeight*z)+"px";
 space.style.marginInline=z<1?"auto":"0";paper.style.transform="scale("+z+")";
 pan.style.height=compact?"auto":(z>1?Math.min(fullHeight*z,ceiling):Math.ceil(fullHeight*z))+"px";
 if(compact){
   // Use a horizontal, readable index when a phone keyboard or short
   // landscape viewport leaves too little room for a usual two-line tile.
   const grid=stagePanel.querySelector(".rx-stage-list"),count=grid.children.length;
   const unit=parseFloat(getComputedStyle(grid).fontSize)||16;
   const layoutKey=[width,ceiling,unit].join("/");
   if(stagePanel.dataset.stageLayout!==layoutKey){
     stagePanel.dataset.stageLayout=layoutKey;
     const columns=em=>{
       const cap=Math.max(1,Math.floor((width+unit*.6)/((em+.6)*unit)));
       grid.style.setProperty("--stage-count",String(Math.ceil(count/Math.ceil(count/Math.min(count,cap)))));
     };
     stagePanel.classList.remove("rx-stage-condensed");
     stagePanel.classList.toggle("rx-stage-short",ceiling<275);
     columns(ceiling<275?8.5:10.3);
     if(stagePanel.offsetHeight>ceiling){
       stagePanel.classList.add("rx-stage-condensed");
       columns(5.3);
     }
   }
 }
 const pct=compact?"概览":Math.round(z*100)+"%";
 if(originalSize.dataset.percent!==pct){
   const previous=originalSize.dataset.percent;
   originalSize.dataset.percent=pct;originalSize.textContent=pct;
   originalSize.setAttribute("aria-label",compact?"当前为阶段概览，恢复 100% 原尺寸":"当前缩放 "+pct+"，恢复 100% 原尺寸");
   if(previous)zoomAnnouncement.textContent=compact?"当前为可选择的阶段概览":"当前缩放 "+pct;
 }
 el('[data-zoom="-1"]').disabled=compact||z<=minScale()+.001;
 el('[data-zoom="1"]').disabled=!compact&&z>=2.5;
 const reading=width<560?"从上往下读。":"沿左列向下，在底部转向右列，再向上读。";
 el(".rx-legend").textContent=compact?"点选阶段可在原图查看对应运算。":reading+(z>1?"拖动空白处可平移。滚动到图的边界后，可以继续滚动页面。":"节点是样本数据，X、Y 是当前箭头的输入与输出。展开公式可看权重和旁路。");
 el(".rx-legend").hidden=compact;
}
let lastFitWidth=window.innerWidth,fitFrame=0;
function revealWholeGraph(){
 if(!ui.overview||pan.hidden)return;
 const v=viewportBounds(),rect=pan.getBoundingClientRect(),upper=v.top+12,bottom=v.top+v.height-8;
 if(rect.top>=upper-1&&rect.bottom<=bottom+1)return;
 if(inSite)window.scrollBy({top:rect.top-upper,behavior:"instant"});
 else pan.scrollIntoView({block:"nearest",inline:"nearest"});
}
function reseatView(){
 if(!task||pan.hidden)return;
 const reflow=Math.abs(window.innerWidth-lastFitWidth)>1;
 lastFitWidth=window.innerWidth;
 size();
 if(reflow&&ui.overview){
   cancelAnimationFrame(fitFrame);
   fitFrame=requestAnimationFrame(()=>{fitFrame=requestAnimationFrame(()=>{if(ui.overview){size();revealWholeGraph();}});});
 }
}
window.visualViewport?.addEventListener("resize",reseatView,{passive:true});
window.addEventListener("resize",reseatView,{passive:true});


function scheduleSize(){if(pan.hidden)return;cancelAnimationFrame(measureFrame);measureFrame=requestAnimationFrame(()=>{longMath();size();});}
function redraw(){
  width=Math.max(245,Math.floor(host.clientWidth));
  paper.style.width=width+"px";activeRoute();updateReading();if(!pan.hidden){diagram();longMath();size();scheduleSize();}
}
function resetBack(){
  sourceEdge=-1;sourceNode=-1;
  sourceReturn.hidden=true;sourceReturn.removeAttribute("aria-describedby");
  sourceReturn.removeAttribute("aria-label");
  host.insertBefore(sourceReturn,pan);
  paper.querySelectorAll(".rx-highlight").forEach(n=>n.classList.remove("rx-highlight"));
}
function placeSourceReturn(takeFocus){
  const target=paper.querySelector('[data-node="'+sourceNode+'"]'),edge=route.edges[sourceEdge];
  if(!target||!edge){resetBack();return;}
  paper.querySelectorAll(".rx-highlight").forEach(n=>n.classList.remove("rx-highlight"));
  target.classList.add("rx-highlight");
  sourceReturn.setAttribute("aria-describedby",prefix+"node-info-"+sourceNode);
  sourceReturn.setAttribute("aria-label","返回汇合处："+edge.name+"，来源 "+route.nodes[sourceNode].id);
  target.append(sourceReturn);sourceReturn.hidden=false;
  if(takeFocus)focusOn(sourceReturn,"center");
}
function changeZoom(next,anchor=null){
 const old=ui.scale||1,wasOverview=ui.overview===true,wasCompact=stageIsVisible;
 next=Math.max(minScale(),Math.min(2.5,next));if(!Number.isFinite(next))return;
 if(!wasOverview&&Math.abs(next-old)<.0005)return;
 const frame=pan.getBoundingClientRect(),bounds=viewportBounds();
 const visibleTop=Math.max(bounds.top,frame.top),visibleBottom=Math.min(bounds.top+bounds.height,frame.bottom);
 const x=anchor?.x??(frame.left+pan.clientWidth/2);
 const y=anchor?.y??(visibleBottom>visibleTop?(visibleTop+visibleBottom)/2:frame.top+Math.min(pan.clientHeight/2,240));
 const before=paper.getBoundingClientRect();
 const contentX=(x-before.left)/old,contentY=(y-before.top)/old;
 ui.overview=false;ui.scale=next;size();
 if(wasCompact){pan.scrollTo(0,0);}
 else if(next>1){
   const after=paper.getBoundingClientRect(),v=pan.getBoundingClientRect();
   const tx=Math.max(v.left,Math.min(x,v.left+pan.clientWidth));
   const ty=Math.max(v.top,Math.min(y,v.top+pan.clientHeight));
   pan.scrollBy({left:after.left+contentX*next-tx,top:after.top+contentY*next-ty,behavior:"instant"});
 }
 saveMap();
}
function zoomBy(direction,anchor){
 if(stageIsVisible){if(direction>0)changeZoom(1,anchor);return;}
 const levels=[.85,1,1.25,1.5,2,2.5];
 const next=direction>0?levels.find(v=>v>ui.scale+.001):levels.slice().reverse().find(v=>v<ui.scale-.001);
 if(next!==undefined)changeZoom(next,anchor);
}
originalSize.addEventListener("click",()=>changeZoom(1));
fitControl.addEventListener("click",()=>{
 ui.opened=-1;ui.overview=true;resetBack();redraw();pan.scrollTo(0,0);saveMap();
 requestAnimationFrame(()=>{
   if(!ui.overview)return;
   const top=viewportBounds().top+12;
   if(stageIsVisible)stagePanel.querySelector("[data-stage-edge]")?.focus({preventScroll:true});
   if(inSite)window.scrollBy({top:pan.getBoundingClientRect().top-top,behavior:"instant"});
   else pan.scrollIntoView({block:"nearest",inline:"nearest"});
 });
});


host.querySelectorAll("[data-zoom]").forEach(b=>b.addEventListener("click",()=>zoomBy(Number(b.dataset.zoom))));
host.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{
  if(ui.mode===b.dataset.view)return;
  if(ui.mode==="matrix"&&b.dataset.view==="detail"){backToStep();return;}
  ui.mode=b.dataset.view;ui.archPart="";ui.slice=-1;ui.coords="";matrixKey="";ui.scale=1;ui.overview=false;ui.opened=-1;resetBack();redraw();pan.scrollTo(0,0);saveMap();
}));
slider.addEventListener("input",()=>{ui.t=Number(slider.value);queueLab();});
slider.addEventListener("change",()=>{ui.t=Number(slider.value);refreshLab();closeLabGesture(true);saveMap();});
pick.addEventListener("change",()=>{closeLabGesture(true);ui.row=Number(pick.value);refreshLab();saveMap();});
paper.addEventListener("click",e=>{
  const shaft=e.target.closest("[data-shaft]");
  if(shaft){const d=paper.querySelector('[data-edge="'+shaft.dataset.shaft+'"]');d.open=!d.open;return;}
  const a=e.target.closest("[data-ref]");if(!a)return;
  e.preventDefault();sourceEdge=Number(a.dataset.parent);sourceNode=Number(a.dataset.ref);
  placeSourceReturn(true);
});
sourceReturn.addEventListener("click",()=>{
  const d=paper.querySelector('[data-edge="'+sourceEdge+'"]');
  const a=paper.querySelector('[data-parent="'+sourceEdge+'"][data-ref="'+sourceNode+'"]');
  if(d)d.open=true;
  resetBack();
  focusOn(a||d?.querySelector("summary"),"center");
});
let drag=null;
pan.addEventListener("pointerdown",e=>{
  if(ui.scale<=1||e.pointerType!=="mouse"||e.button!==0||e.target.closest("summary,a,button,select,input,[data-shaft]"))return;
  drag={x:e.clientX,y:e.clientY,l:pan.scrollLeft,t:pan.scrollTop};pan.setPointerCapture(e.pointerId);pan.classList.add("is-drag");
});
pan.addEventListener("pointermove",e=>{if(drag){pan.scrollLeft=drag.l+drag.x-e.clientX;pan.scrollTop=drag.t+drag.y-e.clientY;}});
function endDrag(){drag=null;pan.classList.remove("is-drag");}
pan.addEventListener("pointerup",endDrag);pan.addEventListener("pointercancel",endDrag);pan.addEventListener("lostpointercapture",endDrag);
pan.addEventListener("wheel",event=>{
  if(event.ctrlKey||event.metaKey){
    event.preventDefault();
    zoomBy(Math.sign(-event.deltaY),{x:event.clientX,y:event.clientY});
    return;
  }
  if(!inSite||!pan.classList.contains("is-zoom")||event.defaultPrevented||event.shiftKey||!event.deltaY||Math.abs(event.deltaX)>Math.abs(event.deltaY))return;
  const up=event.deltaY<0,atEdge=up?pan.scrollTop<=1:pan.scrollTop>=pan.scrollHeight-pan.clientHeight-1;
  if(!atEdge)return;
  let target=pan.parentElement;
  const scrollable=n=>{
    if(!n||n.scrollHeight-n.clientHeight<=1)return false;
    return up?n.scrollTop>0:n.scrollTop<n.scrollHeight-n.clientHeight-1;
  };
  while(target&&target!==document.body&&target!==document.documentElement){
    if(/auto|scroll/.test(getComputedStyle(target).overflowY)&&scrollable(target))break;
    target=target.parentElement;
  }
  if(!target||target===document.body||target===document.documentElement)target=document.scrollingElement;
  if(!scrollable(target)||!event.cancelable)return;
  // Some engines keep an entire wheel transaction on the inner scroller.
  // Consume this boundary event once and forward just its vertical delta.
  const unit=event.deltaMode===1?(parseFloat(getComputedStyle(pan).lineHeight)||16):event.deltaMode===2?target.clientHeight:1;
  event.preventDefault();
  target.scrollBy({top:event.deltaY*unit,behavior:"instant"});
},{passive:false});
let restoring=false;
function saveMap(){if(!restoring&&!restoringAddress&&task!==null){recordAddress();persist();}}
function readAuxiliaryState(s){
  ui.scale=Number.isFinite(s.scale)&&s.scale>0&&s.scale<=2.5?s.scale:1;
  ui.overview=s.overview===true||(s.overview===undefined&&Number.isFinite(s.scale)&&s.scale>0&&s.scale<.85&&(s.mode==="net"||s.mode==="lab"));
  ui.opened=Number.isInteger(s.opened)&&s.opened>=0?s.opened:-1;
  ui.panX=Number.isFinite(s.panX)&&s.panX>=0?s.panX:0;
  ui.panY=Number.isFinite(s.panY)&&s.panY>=0?s.panY:0;
  ui.t=Number.isFinite(s.t)?Math.max(labSpec.min,Math.min(labSpec.max,s.t)):labSpec.initial;
  ui.row=Number.isInteger(s.row)&&s.row>=0&&s.row<labSpec.targets.length?s.row:0;
  slider.value=ui.t;pick.value=ui.row;
}
function restoreMap(s={}){
  if(task!==null&&Object.keys(ui).every(k=>ui[k]===s[k]))return;
  restoring=true;
  loadedEntryId=typeof s.historyEntry==="string"?s.historyEntry:null;
  ui.mode=["net","lab","detail","matrix"].includes(s.mode)?s.mode:"net";
  ui.slice=Number.isInteger(s.slice)?s.slice:-1;ui.coords=typeof s.coords==="string"?s.coords:"";
  ui.lesson=Number.isInteger(s.lesson)?s.lesson:0;
  ui.archPart=architecture&&typeof s.archPart==="string"?(window.AtlasArchitecture.parseAddress("#network/cls/"+s.archPart)?.part||""):"";
  ui.traceStep=Number.isInteger(s.traceStep)?s.traceStep:0;
  readAuxiliaryState(s);
  task=null;resetBack();restoring=false;
}
let panSaveTimer=0;
function flushPan(){
  clearTimeout(panSaveTimer);panSaveTimer=0;
  if(!pan.hidden&&task&&ui.scale>1&&!restoring&&!restoringAddress)saveMap();
}
pan.addEventListener("scroll",()=>{
  if(pan.hidden||ui.scale<=1||restoring||restoringAddress||!task)return;
  if(pan.scrollLeft===ui.panX&&pan.scrollTop===ui.panY)return;
  ui.panX=pan.scrollLeft;ui.panY=pan.scrollTop;
  clearTimeout(panSaveTimer);panSaveTimer=setTimeout(flushPan,120);
},{passive:true});
window.addEventListener("pagehide",()=>{
  if(panSaveTimer||(!pan.hidden&&ui.scale>1&&(pan.scrollLeft!==ui.panX||pan.scrollTop!==ui.panY)))flushPan();
});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden&&(panSaveTimer||(!pan.hidden&&ui.scale>1&&(pan.scrollLeft!==ui.panX||pan.scrollTop!==ui.panY))))flushPan();
});
new ResizeObserver(()=>{if(task&&Math.abs(host.clientWidth-width)>1)redraw();}).observe(host);
let paperWidth=-1, sizeOnlyFrame=0;
new ResizeObserver(entries=>{
  if(pan.hidden)return;
  const w=entries[0].contentRect.width;
  if(w!==paperWidth){paperWidth=w;scheduleSize();return;}
  // Disclosure toggles independently schedule their newly visible formulas.
  // A change in the height of sample text needs bounds only.
  if(!sizeOnlyFrame)sizeOnlyFrame=requestAnimationFrame(()=>{sizeOnlyFrame=0;size();});
}).observe(paper);
return {
  restore:restoreMap,
  startAddress,
  show(next){
    if(task===next)return;
    if(task!==null){ui.opened=-1;ui.scale=1;ui.overview=false;ui.archPart="";resetBack();}
    const oldTask=task;
    if(oldTask&&next!==oldTask&&ui.mode==="matrix"){ui.mode="detail";ui.slice=-1;ui.coords="";matrixKey="";}
    if(oldTask&&next!==oldTask&&ui.mode==="detail"){
      const id=routeData[oldTask].nodes[boundedStage(oldTask,ui.lesson)+1].id;
      const match=routeData[next].nodes.findIndex(n=>n.id===id);
      ui.lesson=match>0?match-1:0;
    }
    const requested=document.documentElement.dataset.atlasEntry;
    if(!entryReleased&&requested){
      if(requested==="modules"){ui.mode="detail";ui.lesson=0;}
    }
    const x=oldTask===null?ui.panX:0,y=oldTask===null?ui.panY:0;
    task=next;redraw();moveViewport(x,y);if(oldTask&&oldTask!==next)recordAddress();
  },
  inspect(i){setReading("detail",i,true);},
  snapshot:persistentSnapshot
};


}


function shapeGlyph(kind,i=0){
  const color="var(--route-key)",rule="var(--route-line)",faint="var(--route-light)",ink="var(--foreground)";
  const line=(a,b,c,d,col=rule,sw=1.4)=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" stroke="'+col+'" stroke-width="'+sw+'"/>';
  const dot=(x,y,r,col)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+col+'"/>';
  const path=(d,col=rule,w=1.4)=>'<path d="'+d+'" stroke="'+col+'" stroke-width="'+w+'" fill="none" stroke-linejoin="round"/>';
  if(kind==="graph"||kind==="att"||kind==="interp"||kind==="cloud"||kind==="mesh"){
    const pts=[[-17,6],[-10,-11],[0,0],[12,-9],[16,9],[-4,15]],edges=kind==="mesh"?[[0,1],[0,2],[1,2],[1,3],[2,3],[2,4],[2,5],[3,4],[4,5],[0,5]]:kind==="cloud"?[]:[[0,2],[1,2],[2,3],[2,4],[2,5]];
    return edges.map(([a,b],n)=>line(...pts[a],...pts[b],kind==="att"&&n%2===0?color:rule,kind==="att"?1+n%3:1.2)).join("")+pts.map(([x,y],j)=>dot(x,y,j===2?3.9:2.4,j===2?color:ink)).join("");
  }
  if(kind==="scores"||kind==="label")return [11,24,17,7].map((x,j)=>'<rect x="-12" y="'+(-12+j*7)+'" width="'+x+'" height="3" fill="'+(j===1?color:rule)+'"/>').join("");
  if(kind==="noise"){let d="";for(let j=0;j<19;j++)d+=dot(((j*19)%35)-17,((j*13+7)%31)-15,1+j%3*.45,j%4===0?color:rule);return d;}
  if(kind==="latent")return '<g transform="rotate(-25)">'+[1,2,3].map(k=>'<ellipse rx="'+(k*6)+'" ry="'+(k*3.15)+'" stroke="'+(k===1?color:rule)+'" fill="none"/>').join("")+'</g>'+dot(3,-2,2.2,color);
  if(kind==="sequence")return line(-20,0,20,0)+[-15,-5,5,15].map((x,j)=>'<rect x="'+(x-3)+'" y="-5" width="6" height="10" fill="'+(j===i%4?color:rule)+'"/>').join("");
  if(kind==="merge")return path('M-18 -10H-10L1 0H18 M-18 10H-10L1 0',rule)+dot(1,0,2.5,color);
  if(kind==="vector")return [-14,-7,0,7,14].map((x,j)=>'<rect x="'+x+'" y="-7" width="4" height="14" fill="'+(j===2?color:rule)+'"/>').join("");
  let d='';
  for(let a=0;a<4;a++)for(let b=0;b<4;b++)d+='<rect x="'+(-13+a*7)+'" y="'+(-13+b*7)+'" width="6" height="6" fill="'+(a===2&&b===1?color:faint)+'"/>';
  return d+path('M-17 -16h-3v33h3M16 -16h3v33h-3',rule);
}
function mount(root,config,simulate){
 const state={task:"cls",key:0};
 const pick=root.querySelector(".key-tabs"),panel=root.querySelector(".key-panel");
 let lastTask="",topicIndices=[];
 const escape=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
 const formulas=new Map([...root.querySelector(".rx-mathbank").content.querySelectorAll("math")].map(f=>[f.dataset.k,f.outerHTML]));
 function validKey(){return Math.max(0,Math.min(topicIndices.length-1,state.key));}
 function showTopics(){
   const data=config.routes[state.task];
   if(lastTask!==state.task){
     topicIndices=[];let first=0;
     for(const [id,caption] of data.groups){
       const end=data.nodes.findIndex(n=>n.id===id);
       if(end<=first)continue;
       let select=first;
       for(let i=first+1;i<end;i++)if(data.edges[i].lesson.steps.length>data.edges[select].lesson.steps.length)select=i;
       topicIndices.push([select,caption]);first=end;
     }
     pick.innerHTML=topicIndices.map(([idx,cap],k)=>'<button class="nav-link" data-topic="'+k+'" type="button" role="tab" id="'+config.slug+'-topic-'+k+'" aria-controls="'+config.slug+'-topic-content">'+escape(cap)+'</button>').join("");
     lastTask=state.task;
   }
   state.key=validKey();
   pick.querySelectorAll("[data-topic]").forEach((b,j)=>{const on=j===state.key;b.classList.toggle("active",on);b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;});
   const id=topicIndices[state.key][0],e=data.edges[id],n=data.nodes[id],out=data.nodes[id+1];
   panel.setAttribute("aria-labelledby",config.slug+"-topic-"+state.key);
   panel.innerHTML='<h3>'+escape(e.name)+'</h3><p class="text-small text-muted">'+escape(n.id+" · "+n.shape+"　→　"+out.id+" · "+out.shape)+'</p><div class="lesson-equation key-eq">'+formulas.get(e.eq)+'</div><p>'+escape(e.lesson.check)+'</p><button type="button" class="btn" data-inspect-topic="'+id+'">展开全部 '+e.lesson.steps.length+' 个计算步骤</button>';
 }
 function redraw(){readingMap.show(state.task);showTopics();
   root.querySelectorAll("[data-task]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.task===state.task)));
   const foot=root.querySelector(".model-sources");foot.innerHTML=config.routes[state.task].refs.map(([label,url])=>'<a target="_blank" rel="noopener noreferrer" href="'+escape(url)+'">'+escape(label)+'</a>').join("");
 }
 function persist(){window.openai?.setWidgetState?.({modelContent:{network:config.name,task:state.task},privateContent:{...state,readingMap:readingMap.snapshot()}})?.catch(()=>{});}
 const readingMap=makeReadingMap(root,config,simulate,shapeGlyph,persist);
 const stored=window.openai?.widgetState?.privateContent||{};
 state.task=stored.task==="seg"?"seg":"cls";state.key=Number.isInteger(stored.key)?stored.key:0;
 root.querySelectorAll("[data-task]").forEach(b=>b.addEventListener("click",()=>{if(state.task!==b.dataset.task)state.key=0;state.task=b.dataset.task;redraw();persist();}));
 pick.addEventListener("click",ev=>{const b=ev.target.closest("[data-topic]");if(!b)return;state.key=+b.dataset.topic;showTopics();persist();});
 panel.addEventListener("click",ev=>{const b=ev.target.closest("[data-inspect-topic]");if(b)readingMap.inspect(+b.dataset.inspectTopic);});
 const shell=document.getElementById("atlas-interactive"),summary=document.getElementById("atlas-static");
 if(shell){shell.style.visibility="hidden";shell.inert=true;shell.hidden=false;}
 readingMap.restore(stored.readingMap);redraw();readingMap.startAddress();
 typesetAtlasCopy(root,config.spellings,config.forms);
 if(shell){shell.hidden=false;shell.inert=false;shell.style.visibility="";}if(summary)summary.hidden=true;document.dispatchEvent(new Event("atlas:ready"));
}
window.AtlasModel={mount};


})();
