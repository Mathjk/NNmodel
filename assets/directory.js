(() => {
  for(const menu of document.querySelectorAll("details[data-atlas-switch]")){
    const trigger=menu.querySelector("summary");
    menu.addEventListener("keydown",event=>{
      if(!menu.open || event.key!=="Escape")return;
      event.preventDefault();menu.open=false;trigger.focus({preventScroll:true});
    });
    document.addEventListener("pointerdown",event=>{if(menu.open&&!menu.contains(event.target))menu.open=false;});
    document.addEventListener("focusin",event=>{if(menu.open&&!menu.contains(event.target))menu.open=false;});
    window.addEventListener("pagehide",()=>{menu.open=false;});
  }
  const root=document.querySelector("[data-model-catalog]");
  if(!root)return;
  const form=root.querySelector(".ad-tools"),query=form.querySelector("[name=q]"),
    topic=form.querySelector("[name=group]"),status=root.querySelector(".ad-summary"),
    noResults=root.querySelector(".ad-empty"),clear=root.querySelector(".ad-reset");
  const sections=[...root.querySelectorAll("[data-catalog-group]")];
  const compact=value=>String(value).normalize("NFKC").toLowerCase().replace(/[^a-z0-9+\u3400-\u9fff]/gu,"");
  const rows=new Map(sections.map(section=>[section,[...section.querySelectorAll("[data-catalog-model]")].map(row=>
    [row,compact(row.innerText+" "+row.dataset.keywords+" "+section.querySelector("h2").textContent)])]));
  function draw(){
    const terms=query.value.trim().split(/\s+/u).filter(Boolean).map(compact).filter(Boolean);
    let total=0;
    for(const section of sections){
      const selected=topic.value==="all"||topic.value===section.dataset.catalogGroup;
      let subtotal=0;
      for(const [row,words] of rows.get(section)){
        const matched=selected&&terms.every(term=>words.includes(term));row.hidden=!matched;
        if(matched)subtotal++;
      }
      section.hidden=subtotal===0;section.querySelector(".ad-section-head span").textContent=subtotal+" 个模型";
      total+=subtotal;
    }
    status.textContent=(query.value.trim()||topic.value!=="all"?"找到 ":"共 ")+total+" 个模型";
    noResults.hidden=total!==0;
  }
  function fromUrl(){
    const url=new URL(location.href);
    query.value=url.searchParams.get("q")||"";
    const group=url.searchParams.get("group");
    topic.value=[...topic.options].some(o=>o.value===group)?group:"all";
    draw();
  }
  function change(){
    const url=new URL(location.href);
    const q=query.value.trim();if(q)url.searchParams.set("q",q);else url.searchParams.delete("q");
    if(topic.value!=="all")url.searchParams.set("group",topic.value);else url.searchParams.delete("group");
    try{if(url.href!==location.href)history.replaceState(history.state,"",url);}catch{}
    draw();
  }
  query.addEventListener("input",e=>{if(!e.isComposing)change();});
  query.addEventListener("compositionend",change);topic.addEventListener("change",change);
  clear.addEventListener("click",()=>{query.value="";topic.value="all";change();query.focus();});
  form.addEventListener("submit",e=>{e.preventDefault();change();});
  window.addEventListener("popstate",fromUrl);
  form.hidden=false;fromUrl();
})();