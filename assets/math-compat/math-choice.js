(() => {
  const main=document.querySelector("main.atlas-wrap");
  const anchor=main?.querySelector("[data-task]")?.parentElement;
  if(!main||!anchor||!window.AtlasMathCompat)return;
  const bar=document.createElement("div");bar.className="atlas-taskbar";
  const title=[...anchor.parentElement.children].find(el=>el.matches("h2,h1"));
  if(title)title.after(bar);
  else anchor.before(bar);
  bar.append(anchor);
  const field=document.createElement("label");field.className="atlas-math-option";
  field.innerHTML='<span>公式显示</span><select class="form-select" aria-label="公式显示"><option value="auto">自动</option><option value="native">数学字体</option><option value="svg">矢量字形</option></select>';
  const feedback=document.createElement("span");feedback.className="atlas-math-feedback text-small";feedback.setAttribute("role","status");
  bar.append(field,feedback);
  const select=field.querySelector("select"),key="atlas:math-rendering:v1";
  let preferred="auto",fontUnavailable=false;
  try{const saved=localStorage.getItem(key);if(["auto","native","svg"].includes(saved))preferred=saved;}catch{}
  select.value=preferred;
  main.dataset.atlasMathPreference=preferred;
  function announce(info){
    if(info.phase==="loading")feedback.textContent="正在载入矢量字形…";
    else if(info.phase==="error")feedback.textContent="矢量资源未加载，目前使用字体显示。";
    else feedback.textContent="";
    main.dataset.mathDisplay=info.effective;
  }
  const control=window.AtlasMathCompat.install({root:main,assetsBase:"./assets/math-compat/",mode:preferred,remember:false,onChange:announce});
  function apply(){
    main.dataset.atlasMathPreference=preferred;
    return control.setMode(preferred==="auto"&&fontUnavailable?"svg":preferred,false);
  }
  select.addEventListener("change",()=>{
    preferred=select.value;
    try{localStorage.setItem(key,preferred);}catch{}
    apply();
  });
  if(document.fonts?.load){
    document.fonts.load('18px "Atlas STIX Math"',"𝐴𝑇𝑃𝑌𝜙𝜂").then(result=>{
      if(!result.length){fontUnavailable=true;if(preferred==="auto")apply();}
    },()=>{fontUnavailable=true;if(preferred==="auto")apply();});
  }
})();

