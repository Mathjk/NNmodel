(() => {
  "use strict";

  const svgNS = "http://www.w3.org/2000/svg";
  const routeRequests = new Map();
  const types = {data:"前向数据",side:"旁路或条件",repeat:"共享或迭代",grad:"训练梯度"};
  const roles = {
    data:"数据或激活", aux:"辅助输入", parameter:"模型参数", param:"模型参数",
    property:"运算性质", training:"训练计算", train:"训练计算", compute:"计算子步"
  };

  function escape(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    })[char]);
  }

  const lowerScripts = new Map(Array.from("₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ",(c,i) => [c,"0123456789+−=()aehijklmnoprstuvx"[i]]));
  const upperScripts = new Map(Array.from("⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ᵀ′″",(c,i) => [c,"0123456789+−=()T′″"[i]]));
  const scriptSuffix = "in|out|self|neigh|prev|eta|[A-Za-zΑ-Ωα-ωℓ]|[0-9]+";
  const letter = "[A-Za-zΑ-Ωα-ωϑϕϵℓ][\\u0300-\\u036f]*";
  const scriptChars = [...lowerScripts.keys(),...upperScripts.keys()].join("");
  const symbols = new RegExp("(" + letter + ")(?:_("+scriptSuffix+")(?![A-Za-z0-9_])|(["+scriptChars+"]+)|([η]))","gu");

  function scriptMarkup(value) {
    return Array.from(value.matchAll(/[0-9]+|[+−=()′″]|[^0-9+−=()′″]+/gu), ([token]) => {
      const tag = /^[0-9]+$/.test(token) ? "mn" : /^[+−=()′″]$/.test(token) ? "mo" : "mi";
      return "<"+tag+">"+escape(token)+"</"+tag+">";
    }).join("");
  }

  function inlineMath(base, lower = "", upper = "") {
    const item = "<mi>"+escape(base)+"</mi>";
    const under = lower ? "<mrow>"+scriptMarkup(lower)+"</mrow>" : "";
    const over = upper ? "<mrow>"+scriptMarkup(upper)+"</mrow>" : "";
    const body = lower && upper ? "<msubsup>"+item+under+over+"</msubsup>" :
      lower ? "<msub>"+item+under+"</msub>" : upper ? "<msup>"+item+over+"</msup>" : item;
    return '<span class="ar-symbol"><math class="ar-symbol-native" xmlns="http://www.w3.org/1998/Math/MathML">'+body+
      '</math><span class="ar-symbol-print" aria-hidden="true"><var>'+escape(base)+"</var>"+
      (lower ? "<sub>"+escape(lower)+"</sub>" : "")+(upper ? "<sup>"+escape(upper)+"</sup>" : "")+"</span></span>";
  }

  function prose(value) {
    const raw = String(value ?? "");
    let html="", end=0;
    for (const match of raw.matchAll(symbols)) {
      const [token,base,ascii,decorated,eta] = match;
      if (/[A-Za-z0-9_]/.test(raw[match.index-1] || "") || (eta && base!=="f" && base!=="g")) continue;
      const suffix = Array.from(decorated || "");
      const lower = eta || (ascii==="eta" ? "η" : ascii) || suffix.map(c=>lowerScripts.get(c)||"").join("");
      const upper = suffix.map(c=>upperScripts.get(c)||"").join("");
      html += escape(raw.slice(end,match.index))+inlineMath(base,lower,upper);
      end = match.index+token.length;
    }
    return html+escape(raw.slice(end));
  }

  function tensorName(value) {
    const prefix = /^([A-Za-zΑ-Ωα-ωℓ])(?=\s*·)/u.exec(value);
    return prefix ? inlineMath(prefix[1])+prose(value.slice(prefix[1].length)) : prose(value);
  }

  function loadJSON(url) {
    if (!routeRequests.has(url)) {
      const request = fetch(url, {credentials:"same-origin"}).then(response => {
        if (!response.ok) throw new Error("Architecture data request failed");
        return response.json();
      }).catch(error => {
        routeRequests.delete(url);
        throw error;
      });
      routeRequests.set(url, request);
    }
    return routeRequests.get(url);
  }

  function parseAddress(hash) {
    const match = /^#network\/([a-z][a-z0-9-]*)\/(stage|edge|op|map)\/([^/?#]{1,240})$/i.exec(hash);
    if (!match) return null;
    const kind = match[2].toLowerCase();
    try {
      const value = decodeURIComponent(match[3]);
      if (!value || (kind !== "stage" && !/^[1-9]\d{0,2}$/.test(value))) return null;
      return {base:"#network/" + match[1].toLowerCase(), part:kind + "/" + encodeURIComponent(value)};
    } catch {
      return null;
    }
  }

  function address(key, part = "") {
    return "#network/" + key + (part ? "/" + part : "");
  }

  function measureNavigation(target, focus = target) {
    if (!target?.isConnected || !target.getClientRects().length) return;
    target.scrollIntoView({block:"start", inline:"nearest", behavior:"instant"});
    focus?.focus({preventScroll:true});
  }

  function sources(links) {
    const valid = links.filter(([, url]) => /^https?:\/\//i.test(url));
    return '<div class="ar-sources">' + valid.map(([label,url]) =>
      '<a href="' + escape(url) + '" target="_blank" rel="noopener noreferrer">' + escape(label) + '</a>').join("") + '</div>';
  }

  function dimension(text) {
    return '<span class="ar-dim">' + prose(text) + '</span>';
  }

  function dataColumn(record, label, note = "") {
    const tensors = record.tensors.map(([name, shape]) =>
      '<li><span>' + tensorName(name) + '</span>' + dimension(shape) + '</li>').join("");
    return '<div class="ar-lane"><h4 class="ar-data-label">' + label + '</h4><ul class="ar-tensors">' + tensors + '</ul>' +
      (note ? '<p class="ar-notes">' + prose(note) + '</p>' : '') +
      '<p class="ar-output"><strong>输出</strong><span>' + tensorName(record.out[0]) + '</span>' + dimension(record.out[1]) + '</p></div>';
  }

  function glyphRenderer(defs, formulas) {
    const inserted = new Set();
    const template = document.createElement("template");

    function install(id) {
      if (inserted.has(id)) return;
      const entry = formulas.defs[id];
      if (!entry) throw new Error("Missing architecture glyph " + id);
      for (const child of entry[1]) install(child);
      template.innerHTML = '<svg xmlns="' + svgNS + '">' + entry[0] + '</svg>';
      defs.append(template.content.firstElementChild.firstElementChild);
      inserted.add(id);
    }

    return (key, primary = false) => {
      if (!key) return "";
      const formula = formulas.items[key];
      if (!formula) throw new Error("Missing architecture formula " + key);
      const paths = formula.pieces.map(piece => {
        install(piece.ref);
        return '<svg aria-hidden="true" focusable="false" viewBox="' + escape(piece.view) +
          '" style="width:' + Number(piece.em) + 'em"><use href="#' + escape(piece.ref) + '"></use></svg>';
      }).join("");
      return '<div class="ar-equation' + (primary ? ' ar-equation-primary' : '') + '"><span class="ar-mathml">' + formula.mml +
        '</span><span class="ar-ink" aria-hidden="true">' + paths + '</span></div>';
    };
  }

  function calculationColumn(record, label, formula) {
    return '<div class="ar-lane"><h4 class="ar-calc-label">' + label + '</h4>' + formula(record.eq,true) +
      '<p class="ar-field-label">参数与规模</p><p class="ar-weights">' + prose(record.weights) + '</p>' +
      formula(record.wEq) + '</div>';
  }

  function operationRow(op, index, key, formula) {
    const n = index + 1;
    return '<article class="ar-op" data-ar-op="' + n + '">' +
      '<header class="ar-op-header"><span class="ar-number">' + n + '</span><h3 tabindex="-1">' + escape(op.name) +
      '</h3><div class="ar-op-actions"><a href="' + address(key,"map/" + n) + '">图中定位</a>' +
      '<a href="#modules/' + key + '/' + n + '">模块拆解</a></div></header>' +
      '<div class="ar-dual">' + dataColumn(op,"输入数据",op.input) + calculationColumn(op,"本层运算",formula) + '</div>' +
      '<details class="ar-substeps" data-ar-step-list="' + index + '"><summary>展开 ' + op.stepCount +
      ' 个计算子步</summary><div class="ar-step-body"></div></details></article>';
  }

  function stepDetails(op, formula) {
    const steps = op.steps.map((step,i) => '<li class="ar-step"><div class="ar-step-title"><strong>' + (i+1) + ' · ' +
      escape(step.label) + '</strong>' + dimension(step.shape) + '<span class="ar-notes">' +
      escape(roles[step.role] || "计算子步") + '</span></div>' + formula(step.eq) + '<p class="ar-notes">' +
      prose(step.why) + '</p></li>').join("");
    return '<ol class="ar-steps">' + steps + '</ol><p class="ar-reason"><strong>设计含义</strong> ' +
      prose(op.meaning) + '</p><p class="ar-reason"><strong>核对方法</strong> ' + prose(op.check) + '</p>' + sources(op.refs);
  }

  function mapLegend(links) {
    const used = new Set(links.map(link => link[3]));
    return '<div class="ar-legend" aria-label="连线图例">' + Object.entries(types).filter(([key]) => used.has(key))
      .map(([key,name]) => '<span><i class="ar-legend-' + key + '" aria-hidden="true"></i>' + name + '</span>').join("") + '</div>';
  }

  function attachConnections(panel, route) {
    const links = panel.querySelectorAll(".ar-map-scroll .map-edge");
    const pairs = new Map();
    route.links.forEach(([from,to,,kind], index) => {
      const key = [from,to,kind].join("\t");
      if (!pairs.has(key)) pairs.set(key,[]);
      pairs.get(key).push(index+1);
    });

    for (const edge of links) {
      const d = edge.dataset;
      const index = pairs.get([d.from,d.to,d.kind].join("\t"))?.shift();
      if (!index) continue;
      edge.dataset.arLink = index;
      edge.setAttribute("role","button");
      edge.setAttribute("tabindex","0");
      const wire = edge.querySelector(".map-wire");
      const guide = wire.cloneNode(false);
      guide.removeAttribute("marker-end");
      guide.removeAttribute("stroke-dasharray");
      guide.setAttribute("class","ar-hit");
      guide.setAttribute("stroke","transparent");
      guide.setAttribute("stroke-width","14");
      guide.setAttribute("pointer-events","stroke");
      edge.append(guide);
      // The focus box needs area even on a perfectly straight SVG segment.
      const mid = wire.getPointAtLength(wire.getTotalLength()/2);
      const pad = document.createElementNS(svgNS,"rect");
      for (const [name,value] of Object.entries({
        x:mid.x-7, y:mid.y-7, width:14, height:14, fill:"transparent",
        "pointer-events":"none", "aria-hidden":"true"
      })) pad.setAttribute(name,String(value));
      edge.append(pad);
    }
    for (const label of panel.querySelectorAll(".ar-map-scroll [data-link-label]")) {
      label.dataset.arLink = Number(label.dataset.linkLabel)+1;
    }
  }

  function create(host, onSelect, onFallback) {
    const config = JSON.parse(document.getElementById("atlas-architecture-data").textContent);
    const panel = document.createElement("section");
    panel.className = "ar-workbench";
    panel.dataset.atlasArchitecture = "";
    panel.dataset.plainCopy = "";
    panel.setAttribute("aria-label","网络架构与逐层计算");
    panel.hidden = true;
    host.querySelector(".rx-pan").before(panel);

    let activeKey = "", selection = "", revision = 0, active = false;
    let view = null, failure = "", zoom = 1, zoomMode = "reading", lastSelection = null;
    let formulaFrame = 0;

    function get(path) {return panel.querySelector(path);}

    function syncFormulaFocus() {
      if (formulaFrame || panel.hidden) return;
      formulaFrame = requestAnimationFrame(() => {
        formulaFrame = 0;
        if (panel.hidden) return;
        for (const equation of panel.querySelectorAll(".ar-equation")) {
          const overflows = equation.clientWidth > 0 && equation.scrollWidth > equation.clientWidth + 1;
          if (overflows) {
            equation.tabIndex = 0;
            equation.setAttribute("role","region");
            equation.setAttribute("aria-label","数学公式，左右键可滚动");
          } else {
            equation.removeAttribute("tabindex");
            equation.removeAttribute("role");
            equation.removeAttribute("aria-label");
          }
        }
      });
    }

    function resizeMap() {
      const box = get(".ar-map-scroll");
      const svg = box?.querySelector("svg");
      if (!svg || !box.clientWidth || panel.hidden) return;
      const natural = svg.viewBox.baseVal.width;
      const fitted = Math.min(1,box.clientWidth/natural);
      if (zoomMode === "fit") zoom = fitted;
      if (zoomMode === "reading") zoom = fitted < .9 ? 1 : fitted;
      const width = Math.max(1,Math.floor(natural*zoom)) + "px";
      if (svg.style.width !== width) svg.style.width = width;
      get(".ar-map-box").classList.toggle("ar-map-wide",box.scrollWidth>box.clientWidth+1);
      get(".ar-zoom-value").textContent = Math.round(zoom*100) + "%";
      get('[data-ar-zoom="plus"]').disabled = zoom >= 2.4;
      get('[data-ar-zoom="minus"]').disabled = zoom <= .12;
    }

    function buildMarkup(route) {
      // Source geometry, tensors and MathML come from the approved review data.
      const asset = config.routes[route.key];
      const option = (value, caption) => '<option value="' + escape(value) + '">' + escape(caption) + '</option>';
      const stages = route.nodes.filter(node => node[5] > 0).map(node =>
        '<a href="' + address(route.key,"stage/" + encodeURIComponent(node[0])) + '" data-ar-stage="' + escape(node[0]) +
        '"><span>' + (node[5] === node[6] ? node[5] : node[5] + "–" + node[6]) + '</span> ' + escape(node[3]) + '</a>').join("");
      return '<svg class="ar-glyph-library" aria-hidden="true" focusable="false"><defs></defs></svg>' +
        '<div class="ar-metadata"><div class="ar-heading"><p><strong>' + prose(route.meta) +
        '</strong></p><a href="' + escape(asset.compare) + '">与 ' + escape(config.peer.name) + ' 对照</a></div><p>' + prose(route.axes) +
        '</p></div><section class="ar-map-block"><div class="ar-heading"><h3>整网结构</h3>' +
        '<div class="ar-tools" role="group" aria-label="结构图缩放">' +
        '<button type="button" data-ar-zoom="minus" aria-label="缩小结构图">−</button><span class="ar-zoom-value"></span>' +
        '<button type="button" data-ar-zoom="plus" aria-label="放大结构图">+</button>' +
        '<button type="button" data-ar-zoom="fit">全图</button><button type="button" data-ar-zoom="actual">原尺寸</button></div></div>' +
        '<div class="ar-map-box"><div class="ar-minimap" aria-hidden="true"><span>全图轮廓</span>' + route.mini + '</div>' +
        '<div class="ar-map-scroll" role="region" aria-label="完整网络结构" tabindex="0">' + route.map + '</div></div>' +
        mapLegend(route.links) +
        '<details class="ar-index"' + (matchMedia("(max-width:760px)").matches ? ' open' : '') +
        '><summary>按架构阶段定位</summary><div class="ar-index-links">' + stages + '</div></details>' +
        '<section class="ar-edge-info" aria-label="所选连接" hidden></section>' +
        '<section class="ar-node-info" aria-label="图中当前模块"></section></section>' +
        '<details class="ar-illustration"><summary>结构示意 · ' + escape(config.illustration.title) +
        '</summary><div class="ar-illustration-body"></div></details>' +
        '<section class="ar-computations"><div class="ar-heading"><h3>逐层数据与运算</h3>' +
        '<label><span class="ar-sr">跳到某个操作</span><select data-ar-op-picker><option value="">选择计算层</option>' +
        route.ops.map((op,i) => option(i+1,(i+1) + "　" + op.name)).join("") + '</select></label></div>' +
        '<div class="ar-ops"></div></section>' +
        '<section class="ar-peer"><h3>与 ' + escape(config.peer.name) + ' 的结构差异</h3><p>' + prose(config.compare) +
        '</p></section>' +
        '<details class="ar-references"><summary>论文与作者实现</summary>' + sources(config.refs) + '</details>';
    }

    function render(record) {
      const route = record.route;
      panel.innerHTML = buildMarkup(route);
      const formulas = {items:{...record.math.items},defs:{...record.math.defs}};
      const formula = glyphRenderer(get(".ar-glyph-library defs"),formulas);
      const current = {
        route, formulas, formula, nodes:new Map(route.nodes.map(node => [node[0],node])),
        first:route.nodes.find(node => node[5] > 0), stepData:null
      };
      view = current;
      get(".ar-ops").innerHTML = route.ops.map((op,i) => operationRow(op,i,route.key,formula)).join("");
      attachConnections(panel,route);
      zoomMode = "reading";
      lastSelection = null;
      resizeMap();
      locate(selection);
      syncFormulaFocus();
    }

    async function showSteps(details) {
      const current = view;
      if (!current || !details.open || details.dataset.arLoaded) return;
      details.dataset.arLoaded = "pending";
      const body = details.querySelector(".ar-step-body");
      body.innerHTML = '<p class="ar-notes" role="status">正在读取计算子步…</p>';
      try {
        if (!current.stepData) {
          current.stepData = loadJSON(config.routes[current.route.key].steps).then(data => {
            Object.assign(current.formulas.items,data.math.items);
            Object.assign(current.formulas.defs,data.math.defs);
            return data.operations;
          }).catch(error => {
            current.stepData = null;
            throw error;
          });
        }
        const operations = await current.stepData;
        if (!details.isConnected || view !== current) return;
        body.innerHTML = stepDetails(operations[Number(details.dataset.arStepList)],current.formula);
        details.dataset.arLoaded = "ready";
        syncFormulaFocus();
      } catch {
        if (!details.isConnected || view !== current) return;
        body.innerHTML = '<p class="ar-notes" role="status">暂时无法读取计算子步。</p><button type="button" data-ar-retry-steps>重新载入</button>';
        delete details.dataset.arLoaded;
      }
    }

    function showIllustration(details) {
      if (!details.open || details.dataset.arLoaded) return;
      const info = config.illustration;
      get(".ar-illustration-body").innerHTML = '<div class="ar-heading"><p class="ar-notes">' + escape(info.note) +
        '</p><button type="button" data-ar-picture aria-pressed="false">放大示意</button></div>' +
        '<div class="ar-picture-scroll"><img alt="' + escape(info.title + "。" + info.note) +
        '" src="' + escape(info.file) + '"></div>';
      details.dataset.arLoaded = "ready";
    }

    function nodeAddress(node) {
      return address(activeKey,"stage/" + encodeURIComponent(node[0]));
    }

    function nodeCard(node) {
      const {route,formula,nodes} = view;
      const [id,,,name,,first,last] = node;
      const target = get(".ar-node-info");
      if (target.dataset.arNode === id) return;
      const entry = route.nodeInfo[id];
      const options = route.nodes.map(n => '<option value="' + escape(n[0]) + '"' +
        (n[0] === id ? ' selected' : '') + '>' + escape(n[3]) + '</option>').join("");
      const operations = first > 0 ? '<div class="ar-jump-links"><strong>相关计算</strong> ' +
        Array.from({length:last-first+1},(_,i) => '<a href="' + address(activeKey,"op/" + (first+i)) +
          '">' + (first+i) + ' · ' + escape(route.ops[first+i-1].name) + '</a>').join("") + '</div>' : "";
      const inbound = [], outbound = [];
      route.links.forEach((link,i) => {
        const text = p => escape(nodes.get(p)[3]) + ' <span>· ' + escape(link[2]) + '</span>';
        if (link[1] === id) inbound.push('<a href="' + address(activeKey,"edge/" + (i+1)) + '">' + text(link[0]) + '</a>');
        if (link[0] === id) outbound.push('<a href="' + address(activeKey,"edge/" + (i+1)) + '">' + text(link[1]) + '</a>');
      });
      const wireList = (w,label) => w.length ? '<div class="ar-jump-links"><strong>' + label + '</strong>' + w.join("") + '</div>' : "";
      const connections = inbound.length || outbound.length ? '<details class="ar-connections"><summary>查看与上下游的连线</summary>' +
        wireList(inbound,"来自") + wireList(outbound,"送往") + '</details>' : "";
      target.innerHTML = '<div class="ar-heading"><h3 tabindex="-1">' + escape(name) +
        '</h3><label><span class="ar-sr">选择图中模块</span><select data-ar-node-picker>' + options +
        '</select></label></div><div class="ar-dual">' + dataColumn(entry,"本模块读入") +
        calculationColumn(entry,entry.source ? "输入或已有状态" : "本模块计算",formula) + '</div>' +
        (entry.note ? '<p class="ar-reason">' + prose(entry.note) + '</p>' : '') + operations + connections;
      target.dataset.arNode = id;
      syncFormulaFocus();
    }

    function locate(part) {
      if (!view || lastSelection === part) return;
      lastSelection = part;
      const {route,nodes,first} = view;
      const [kind, encoded] = part.split("/");
      const target = encoded ? decodeURIComponent(encoded) : "";
      const n = Number(target);
      const wire = kind === "edge" ? route.links[n-1] : null;
      const operation = (kind === "op" || kind === "map") && route.ops[n-1] ? n : 0;
      const stages = operation ? route.nodes.filter(node => node[5] > 0 && node[5] <= n && node[6] >= n) : [];
      const stage = kind === "stage" ? nodes.get(target) : null;
      const node = wire ? nodes.get(wire[1]) : stage || stages.at(-1) || first;
      const edgeCard = get(".ar-edge-info");
      edgeCard.hidden = !wire;
      if (wire) {
        const source = nodes.get(wire[0]);
        const [name,shape] = route.nodeInfo[source[0]].out;
        const href = entry => '<a href="' + nodeAddress(entry) + '">' + escape(entry[3]) + '</a>';
        edgeCard.innerHTML = '<h3 tabindex="-1">' + escape(wire[2]) + '</h3><p>' + types[wire[3]] +
          '　' + href(source) + ' → ' + href(node) + '</p><p class="ar-notes">来源节点的输出　' +
          prose(name) + '　' + dimension(shape) + '</p>';
        edgeCard.dataset.arEdge = String(n);
      } else {
        delete edgeCard.dataset.arEdge;
      }
      const selected = new Set(stages.length ? stages.map(s => s[0]) : node ? [node[0]] : []);
      for (const g of panel.querySelectorAll(".map-node")) {
        const marked = selected.has(g.dataset.node);
        g.classList.toggle("ar-current",marked);
        if (g.hasAttribute("tabindex")) {
          if (marked) g.setAttribute("aria-current","true");
          else g.removeAttribute("aria-current");
        }
      }
      panel.querySelectorAll(".map-edge[data-ar-link]").forEach(g => {
        g.classList.toggle("ar-active-edge",!!wire && Number(g.dataset.arLink) === n);
      });
      panel.querySelectorAll("[data-ar-stage]").forEach(a => a.classList.toggle("ar-current",a.dataset.arStage === node?.[0]));
      panel.querySelectorAll("[data-ar-op]").forEach(a => a.classList.toggle("ar-current",Number(a.dataset.arOp) === operation));
      get("[data-ar-op-picker]").value = operation || "";
      if (node) nodeCard(node);

      if (wire) measureNavigation(edgeCard,edgeCard.querySelector("h3"));
      else if (stage) measureNavigation(get(".ar-node-info"),get(".ar-node-info h3"));
      else if (kind === "op" && operation) {
        const row = get('[data-ar-op="' + operation + '"]');
        measureNavigation(row,row.querySelector("h3"));
      } else if (kind === "map" && operation) {
        const map = get(".ar-map-scroll");
        const glyph = [...map.querySelectorAll(".map-node")].find(x => x.dataset.node === node?.[0]);
        if (glyph) {
          const r = glyph.getBoundingClientRect(), b = map.getBoundingClientRect();
          map.scrollLeft += r.left + r.width/2 - b.left - b.width/2;
        }
        measureNavigation(get(".ar-map-block"),glyph);
      }
    }

    function refresh(key, part = "") {
      active = Boolean(key && config.routes[key]);
      panel.hidden = !active;
      if (!active) return false;
      selection = part;
      if (activeKey === key) {
        if (failure === key) return false;
        if (view) requestAnimationFrame(() => {
          if (active && activeKey === key) {resizeMap();locate(selection);}
        });
        return true;
      }
      activeKey = key;
      view = null;
      failure = "";
      const ticket = ++revision;
      panel.innerHTML = '<p class="ar-loading" role="status">正在载入整网结构…</p>';
      loadJSON(config.routes[key].file).then(record => {
        if (ticket !== revision) return;
        render(record);
      }).catch(() => {
        if (ticket !== revision) return;
        failure = key;
        view = null;
        panel.innerHTML = '<div class="ar-loading"><p role="status">整网结构暂未载入。下方可继续阅读逐步数据流。</p>' +
          '<button type="button" data-ar-retry>重试加载整网结构</button></div>';
        onFallback();
      });
      return true;
    }

    function targetFor(element) {
      const edge = element.closest(".ar-map-scroll [data-ar-link]");
      if (edge) return "edge/" + edge.dataset.arLink;
      const node = element.closest(".ar-map-scroll .map-node");
      return node ? "stage/" + encodeURIComponent(node.dataset.node) : "";
    }

    function selectPart(part) {
      if (lastSelection === part) lastSelection = null;
      onSelect(part);
    }

    panel.addEventListener("click", event => {
      const el = event.target;
      const zoomButton = el.closest("[data-ar-zoom]");
      if (zoomButton) {
        const mode = zoomButton.dataset.arZoom;
        zoomMode = mode === "fit" ? "fit" : "manual";
        if (mode === "actual") zoom = 1;
        if (mode === "plus" || mode === "minus") zoom = Math.max(.12,Math.min(2.4,zoom*(mode==="plus" ? 1.33 : 1/1.33)));
        resizeMap();
        return;
      }
      if (el.closest("[data-ar-retry]")) {
        const key = activeKey;
        activeKey = "";
        refresh(key,selection);
        onFallback();
        return;
      }
      if (el.closest("[data-ar-retry-steps]")) {
        showSteps(el.closest(".ar-substeps"));
        return;
      }
      const picture = el.closest("[data-ar-picture]");
      if (picture) {
        const large = get(".ar-illustration-body").classList.toggle("ar-large-picture");
        picture.setAttribute("aria-pressed",String(large));
        picture.textContent = large ? "适应宽度" : "放大示意";
        return;
      }
      const target = targetFor(el);
      if (target) selectPart(target);
      const link = el.closest('a[href^="#network/"]');
      if (link && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        const parsed = parseAddress(link.getAttribute("href"));
        if (parsed?.base === address(activeKey)) {event.preventDefault();selectPart(parsed.part);}
      }
    });

    panel.addEventListener("keydown", event => {
      const equation = event.target.matches(".ar-equation[tabindex]") ? event.target : null;
      if (equation && (event.key==="ArrowLeft" || event.key==="ArrowRight")) {
        event.preventDefault();
        equation.scrollLeft += event.key==="ArrowLeft" ? -44 : 44;
        return;
      }
      const target = targetFor(event.target);
      if (!target || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      selectPart(target);
    });

    panel.addEventListener("change", event => {
      const el = event.target;
      if (el.matches("[data-ar-node-picker]")) selectPart("stage/" + encodeURIComponent(el.value));
      if (el.matches("[data-ar-op-picker]") && el.value) selectPart("op/" + el.value);
    });

    panel.addEventListener("toggle", event => {
      if (event.target.matches(".ar-substeps")) showSteps(event.target);
      if (event.target.matches(".ar-illustration")) showIllustration(event.target);
    }, true);

    new ResizeObserver(() => {resizeMap();syncFormulaFocus();}).observe(panel);
    const main = panel.closest("main");
    if (main) new MutationObserver(syncFormulaFocus).observe(main,{
      attributes:true,attributeFilter:["data-atlas-math-preference"]
    });
    return {refresh, get hasMap() {return active && failure !== activeKey;}};
  }

  function comparison(host, manifest) {
    const list = Object.keys(manifest);
    const initial = [list[0],Object.keys(manifest[list[0]].routes)[0],list[1],Object.keys(manifest[list[1]].routes)[0]];
    let generation = 0;

    function readPair() {
      const pair = location.hash.slice(1).split("/");
      const valid = pair.length === 4 && Object.hasOwn(manifest,pair[0]) && Object.hasOwn(manifest,pair[2]) &&
        Object.hasOwn(manifest[pair[0]].routes,pair[1]) && Object.hasOwn(manifest[pair[2]].routes,pair[3]);
      return valid ? pair : initial;
    }

    function pillOptions(slug) {
      return [...new Set(list.map(k => manifest[k].group))].map(group =>
        '<optgroup label="' + escape(group) + '">' + list.filter(k => manifest[k].group === group).map(k =>
          '<option value="' + k + '"' + (k === slug ? ' selected' : '') + '>' + escape(manifest[k].name) + '</option>'
        ).join("") + '</optgroup>').join("");
    }

    function column(slug,key,columnIndex) {
      const model = manifest[slug];
      const taskOptions = Object.entries(model.routes).map(([v,t]) =>
        '<option value="' + v + '"' + (v===key ? ' selected' : '') + '>' + escape(t.label) + '</option>').join("");
      return '<section class="ar-compare-side" data-ar-column="' + columnIndex + '">' +
        '<div class="ar-tools"><label><span class="ar-sr">第 ' + (columnIndex+1) + ' 个模型</span><select data-ar-model>' +
        pillOptions(slug) + '</select></label><label><span class="ar-sr">第 ' + (columnIndex+1) + ' 个任务</span>' +
        '<select data-ar-task>' + taskOptions + '</select></label></div><h2>' + escape(model.name) + '</h2>' +
        '<div class="ar-compare-content"><p role="status">正在载入…</p></div></section>';
    }

    function loadSide(section,slug,key,ticket) {
      const model = manifest[slug];
      const block = section.querySelector(".ar-compare-content");
      loadJSON(model.routes[key].file).then(({route}) => {
        if (ticket !== generation || !block.isConnected) return;
        const prefix = /\bid="(atm-[^"]+)"/.exec(route.mini)?.[1];
        const figure = prefix ? route.mini.replaceAll(prefix,prefix + "-compare-" + section.dataset.arColumn) : route.mini;
        const doc = model.page + address(key);
        block.innerHTML = '<p class="ar-notes">' + prose(route.meta) + '</p><div class="ar-compare-art">' + figure +
          '</div><p class="ar-notes">' + prose(route.axes) + '</p><ol>' + route.ops.map((op,i) =>
          '<li><a href="' + escape(model.page + address(key,"op/" + (i+1))) + '">' + escape(op.name) +
          '</a> ' + dimension(op.out[1]) + '</li>').join("") + '</ol><a href="' + escape(doc) + '">进入完整结构</a>';
      }).catch(() => {
        if (ticket !== generation || !block.isConnected) return;
        block.innerHTML = '<p role="status">暂时无法读取这条路径。</p><button type="button" data-ar-compare-retry>重新载入</button>';
      });
    }

    function render() {
      const [a,b,c,d] = readPair();
      const ticket = ++generation;
      const activeSelect = document.activeElement;
      const focusColumn = host.contains(activeSelect) && activeSelect.matches("select") ? activeSelect.closest("[data-ar-column]") : null;
      const focusSelector = focusColumn
        ? '[data-ar-column="'+focusColumn.dataset.arColumn+'"] '+(activeSelect.matches("[data-ar-model]") ? "[data-ar-model]" : "[data-ar-task]")
        : null;
      const rationale = manifest[a].peer===c ? manifest[a].compare : manifest[c].peer===a ? manifest[c].compare : "";
      host.innerHTML = (rationale ? '<p class="ar-compare-note">' + prose(rationale) + '</p>' : "") +
        '<div class="ar-compare-grid">' + column(a,b,0) + column(c,d,1) + '</div>';
      const [left,right] = host.querySelectorAll(".ar-compare-side");
      if (focusSelector) host.querySelector(focusSelector)?.focus({preventScroll:true});
      loadSide(left,a,b,ticket);loadSide(right,c,d,ticket);
      document.title = manifest[a].name + " 与 " + manifest[c].name + " · 神经网络架构图谱";
    }

    host.addEventListener("change", event => {
      const select = event.target.closest("select");
      if (!select) return;
      const column = select.closest("[data-ar-column]");
      const at = Number(column.dataset.arColumn)*2;
      const pair = readPair();
      if (select.matches("[data-ar-model]")) {
        pair[at] = select.value;
        pair[at+1] = Object.keys(manifest[select.value].routes)[0];
      } else pair[at+1] = select.value;
      location.hash = pair.join("/");
    });
    host.addEventListener("click",event => {
      if (event.target.closest("[data-ar-compare-retry]")) render();
    });
    window.addEventListener("hashchange",render);
    render();
  }

  window.AtlasArchitecture = {create, parseAddress, address, comparison};
  document.addEventListener("DOMContentLoaded",() => {
    const host = document.getElementById("atlas-comparison");
    if (host) comparison(host,JSON.parse(document.getElementById("atlas-comparison-data").textContent));
  });
})();

