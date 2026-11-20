(() => {
  "use strict";

  const svgNS = "http://www.w3.org/2000/svg";
  const routeRequests = new Map();
  const types = {data:"前向数据",side:"旁路或条件",skip:"跳跃连接",repeat:"共享或迭代",grad:"训练梯度"};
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
  const scriptSuffix = "in|out|enc|dec|self|neigh|prev|eta|[A-Za-zΑ-Ωα-ωℓ]|[0-9]+";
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

  function glossary(terms) {
    if (!Array.isArray(terms) || !terms.length) return "";
    return '<details class="ar-terms"><summary>术语中英对照</summary><dl>' +
      terms.map(({zh,en,note}) => '<div><dt><strong>' + prose(zh) + '</strong><span lang="en">' +
        escape(en) + '</span></dt><dd>' + prose(note) + '</dd></div>').join("") + '</dl></details>';
  }

  function flowDeck(record, formula) {
    const tensors = record.tensors.map(([name, shape]) =>
      '<li><span>' + tensorName(name) + '</span>' + dimension(shape) + '</li>').join("");
    const note = record.input || record.note;
    const input = '<section class="ar-flow-cell ar-flow-input"><h4 class="ar-data-label">输入</h4>' +
      '<ul class="ar-tensors" role="list">' + tensors + '</ul>' +
      (note ? '<p class="ar-explanation">' + prose(note) + '</p>' : '') + '</section>';

    const main = record.eq ? formula(record.eq, true) : "";
    const rows = (record.flowSteps ?? []).map(({label, shape, eq}) =>
      '<li class="ar-flow-step"><div class="ar-step-title"><strong>' + prose(label) + '</strong>' +
      dimension(shape) + '</div>' + formula(eq) + '</li>').join("");
    const equation = main || rows ? '<section class="ar-equation-panel"><h4 class="ar-calc-label">本层运算</h4>' +
      main + (rows ? '<ol class="ar-flow-steps" role="list">' + rows + '</ol>' : '') + '</section>' : '';

    const [name, shape] = record.out;
    const output = '<section class="ar-flow-cell ar-flow-output"><h4 class="ar-data-label">输出</h4>' +
      '<p class="ar-output"><span>' + tensorName(name) + '</span>' + dimension(shape) + '</p></section>';
    return '<div class="ar-flow">' + input + equation + output + '</div>';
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

  function calculationBody(record, formula) {
    const parameters = record.weights || record.wEq
      ? '<details class="ar-parameters ar-reading-disclosure"><summary>参数与规模</summary>' +
        formula(record.wEq) + (record.weights ? '<p class="ar-weights">' + prose(record.weights) + '</p>' : '') + '</details>'
      : '';
    return flowDeck(record, formula) + parameters;
  }

  function operationCard(route, n, formula) {
    const op = route.ops[n-1], key = route.key;
    const adjacent = (direction, text) => {
      const next = n + direction;
      return next > 0 && next <= route.ops.length
        ? '<a' + (direction < 0 ? ' data-ar-step-prev' : ' data-ar-step-next') + ' href="' + address(key,"op/" + next) + '">' + text + '</a>'
        : '<button type="button" disabled>' + text + '</button>';
    };
    return '<article class="ar-op ar-current ar-reading-card" data-ar-op="' + n + '">' +
      '<header class="ar-read-head"><p class="ar-position">第 ' + n + ' 步，共 ' + route.ops.length + ' 步</p>' +
      '<nav class="ar-step-turns" aria-label="相邻运算">' + adjacent(-1,"上一步") + adjacent(1,"下一步") + '</nav>' +
      '<h3 tabindex="-1">' + escape(op.name) + '</h3></header>' +
      '<nav class="ar-op-actions" aria-label="步骤相关视图"><button type="button" data-ar-full-map>全图</button>' +
      '<a data-ar-locate href="' + address(key,"map/" + n) + '">图中定位</a>' +
      '<a href="#modules/' + key + '/' + n + '">模块拆解</a><a href="#lab/' + key + '">数值实验</a></nav>' +
      calculationBody(op,formula) +
      '<details class="ar-substeps ar-reading-disclosure" data-ar-step-list="' + (n-1) + '"><summary>展开 ' + op.stepCount +
      ' 个计算子步</summary><div class="ar-step-body"></div></details></article>';
  }

  function stepDetails(op, formula) {
    const steps = op.steps.map(({label, shape, role, eq, why}, i) =>
      '<li class="ar-step"><div class="ar-step-title"><strong>' + (i+1) + ' · ' +
      escape(label) + '</strong>' + dimension(shape) + '<span class="ar-notes ar-step-role">' +
      escape(roles[role] || "计算子步") + '</span></div>' + formula(eq) +
      '<p class="ar-notes">' + prose(why) + '</p></li>').join("");
    return '<ol class="ar-steps" role="list">' + steps + '</ol><p class="ar-reason"><strong>设计含义</strong> ' +
      prose(op.meaning) + '</p><p class="ar-reason"><strong>核对方法</strong> ' + prose(op.check) + '</p>' + sources(op.refs);
  }

  function mapLegend(kinds) {
    const used = new Set(kinds);
    return '<div class="ar-legend" aria-label="连线图例">' + Object.entries(types).filter(([key]) => used.has(key))
      .map(([key,name]) => '<span><i class="ar-legend-' + key + '" aria-hidden="true"></i>' + name + '</span>').join("") +
      '<span class="ar-input-legend" hidden><i aria-hidden="true"></i>加粗表示当前输入</span></div>';
  }

  function connectionType(route, index) {
    return route.design?.skipEdges?.includes(index) ? "skip" : route.links[index - 1]?.[3];
  }

  function attachConnections(panel, route) {
    const links = panel.querySelectorAll(".ar-map-scroll .map-edge");
    const pairs = new Map();
    route.links.forEach(([from,to,,kind], index) => {
      const key = [from,to,kind].join("\t");
      if (!pairs.has(key)) pairs.set(key,[]);
      pairs.get(key).push(index+1);
    });

    const parsedIndex = value => {
      const n = Number(value);
      return Number.isInteger(n) && n >= 1 && n <= route.links.length ? n : null;
    };
    for (const edge of links) {
      const d = edge.dataset;
      const explicit = parsedIndex(d.routeEdge);
      const index = explicit ?? pairs.get([d.from,d.to,d.kind].join("\t"))?.shift();
      if (!index) continue;
      edge.dataset.arLink = index;
      edge.dataset.arKind = route.links[index-1][3];
      edge.dataset.arLabel = edge.getAttribute("aria-label") || route.links[index-1][2];
      edge.setAttribute("role","button");
      edge.setAttribute("tabindex","0");
      const wire = edge.querySelector(".map-wire");
      if (!wire) continue;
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
    for (const label of panel.querySelectorAll(".ar-map-scroll :is([data-link-label],.map-edge-label[data-route-edge])")) {
      const index = parsedIndex(label.dataset.routeEdge) ?? parsedIndex(Number(label.dataset.linkLabel)+1);
      if (index) {
        label.dataset.arLink = index;
        label.dataset.arKind = route.links[index-1][3];
      }
    }
  }

  function nodesForOperation(route, n) {
    const stages = route.nodes.filter(node => node[5] > 0 && node[5] <= n && node[6] >= n)
      .sort((a,b) => (a[6]-a[5])-(b[6]-b[5]));
    // Prefer individual nodes for the operation. A wider phase is a fallback
    // only when the graph represents the operation at phase granularity.
    if (!stages.length) return stages;
    const width = stages[0][6]-stages[0][5];
    return stages.filter(node => node[6]-node[5] === width);
  }

  function readingGroups(route) {
    const groups = route.design?.groups;
    if (Array.isArray(groups) && groups.length &&
        groups.every(({label,first,last},i) => label && Number.isInteger(first) &&
          Number.isInteger(last) && first === (i ? groups[i-1].last+1 : 1) && first <= last) &&
        groups.at(-1).last === route.ops.length) return groups;
    const fallback = [];
    route.ops.forEach((op,i) => {
      const n = i+1, node = nodesForOperation(route,n)[0];
      const key = node ? node[0] : "op/"+n;
      const previous = fallback.at(-1);
      if (previous?.key === key) previous.last = n;
      else fallback.push({key,label:node?.[3] || op.name,first:n,last:n});
    });
    return fallback;
  }

  function graphViews(route) {
    const views = (route.design?.views || []).filter(entry => entry.key !== "full" && entry.map);
    return [...views,{key:"full",label:route.design?.fullLabel || "全流程",map:route.map,mini:route.mini}];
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
    const narrow = matchMedia("(max-width:760px)");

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

    function buildMarkup(route, views, groups) {
      // Source geometry, tensors and MathML come from the approved review data.
      const asset = config.routes[route.key];
      const option = (value, caption) => '<option value="' + escape(value) + '">' + escape(caption) + '</option>';
      const stageOptions = route.nodes.map(node => option(node[0],node[3])).join("");
      const stageSelector = '<label class="ar-reader-select ar-node-selector"><span>图中节点</span><select data-ar-node-picker>' +
        '<option value="">选择节点</option>' + stageOptions + '</select></label>';
      const opOptions = groups.map(group => '<optgroup label="' + escape(group.label) + '">' +
        route.ops.slice(group.first-1,group.last).map((op,i) => option(group.first+i,(group.first+i) + "　" + op.name)).join("") +
        '</optgroup>').join("");
      const flow = route.design?.flow;
      const readGuide = route.design?.reading ? '<p class="ar-reading-guide">' + prose(route.design.reading) + '</p>' : '';
      const graphSwitch = views.length > 1 ? '<div class="ar-view-switch" role="group" aria-label="网络图视图">' +
        views.map(item => '<button type="button" data-ar-graph-view="' + escape(item.key) + '" aria-pressed="false">' +
          escape(item.label) + '</button>').join("") + '</div>' : '';
      const outerTitle = route.key === "training" ? "训练加噪与监督" : route.key === "generation" ? "反向采样流程" : "外层流程";
      const illustration = config.illustration ? '<details class="ar-illustration"><summary>结构示意 · ' +
        escape(config.illustration.title) + '</summary><div class="ar-illustration-body"></div></details>' : "";
      const outer = flow?.length ? '<details class="ar-outer-flow"><summary>' + outerTitle + '</summary><ol>' +
        flow.map(item => {
          const label = escape(item.label), text = prose(item.text);
          const target = route.ops[Number(item.op)-1] ? '<a href="' + address(route.key,"op/" + Number(item.op)) + '">' + label + '</a>' : label;
          return '<li><h4>' + target + '</h4><p>' + text + '</p></li>';
        }).join("") + '</ol></details>' : '';
      return '<svg class="ar-glyph-library" aria-hidden="true" focusable="false"><defs></defs></svg>' +
        '<div class="ar-metadata"><div class="ar-heading"><p><strong>' + prose(route.meta) +
        '</strong></p><a href="' + escape(asset.compare) + '">与 ' + escape(config.peer.name) + ' 对照</a></div>' +
        glossary(route.design?.terms) + '</div>' +
        '<section class="ar-map-block"><div class="ar-heading ar-map-heading"><h3><button type="button" data-ar-toggle-map ' +
        'aria-expanded="true" aria-controls="ar-map-content">整网结构 <i aria-hidden="true"></i></button></h3>' + graphSwitch +
        '</div>' + readGuide +
        '<div class="ar-map-content" id="ar-map-content">' +
        '<div class="ar-map-return"><button type="button" data-ar-return-reader>返回当前步骤</button></div>' +
        '<div class="ar-tools" role="group" aria-label="结构图缩放">' +
        '<button type="button" data-ar-zoom="minus" aria-label="缩小结构图">−</button><span class="ar-zoom-value"></span>' +
        '<button type="button" data-ar-zoom="plus" aria-label="放大结构图">+</button>' +
        '<button type="button" data-ar-zoom="fit">全图</button><button type="button" data-ar-zoom="actual">原尺寸</button></div>' +
        '<div class="ar-map-box"><div class="ar-minimap" aria-hidden="true"></div>' +
        '<div class="ar-map-scroll" role="region" aria-label="完整网络结构" tabindex="0"></div></div>' +
        '<div class="ar-current-legend"></div></div>' + outer + '</section>' +
        '<section class="ar-reader" aria-label="逐层数据与运算"><aside class="ar-index" aria-label="运算索引">' +
        '<div class="ar-rail-heading"><h3>逐层计算</h3><span>' + route.ops.length + ' 步</span></div>' +
        '<label class="ar-reader-select"><span>选择运算</span><select data-ar-op-picker><option value="">选择计算步骤</option>' +
        opOptions + '</select></label><nav class="ar-chapters" aria-label="计算阶段"></nav>' + stageSelector + '</aside>' +
        '<div class="ar-reading-body"></div></section>' +
        '<section class="ar-background"><details class="ar-guide"><summary>数据与记号约定</summary><p>' + prose(route.axes) + '</p></details>' +
        illustration +
        '<details class="ar-peer"><summary>与 ' + escape(config.peer.name) + ' 的结构差异</summary><p>' + prose(config.compare) +
        '</p></details>' +
        '<details class="ar-references"><summary>论文与作者实现</summary>' + sources(config.refs) + '</details></section>';
    }

    function setMapOpen(open) {
      get("[data-ar-toggle-map]").setAttribute("aria-expanded", String(open));
      get(".ar-map-content").hidden = !open;
      if (open) resizeMap();
    }

    function arrangeReader() {
      const map = get(".ar-map-block"), reader = get(".ar-reader");
      if (!reader || !map) return;
      const index = get(".ar-index"), body = get(".ar-reading-body");
      const active = document.activeElement;
      // Move the regions in the document too, so the tab order follows the
      // reading order at either size.
      if (narrow.matches) {
        if (map.previousElementSibling !== reader) map.before(reader);
        if (index.previousElementSibling !== body) index.before(body);
      } else {
        if (reader.previousElementSibling !== map) reader.before(map);
        if (body.previousElementSibling !== index) body.before(index);
      }
      if (active !== document.activeElement && panel.contains(active) && active.getClientRects().length) {
        active.focus({preventScroll:true});
      }
    }

    function switchGraph(key) {
      const graph = view.views.find(item => item.key === key);
      if (!graph) return;
      const box = get(".ar-map-scroll");
      view.graph = graph;
      box.dataset.arGraph = key;
      box.innerHTML = graph.map;
      const mini = get(".ar-minimap");
      mini.innerHTML = graph.mini ? "<span>全图轮廓</span>" + graph.mini : "";
      mini.hidden = !graph.mini;
      panel.querySelectorAll("[data-ar-graph-view]").forEach(button =>
        button.setAttribute("aria-pressed",String(button.dataset.arGraphView === key))
      );
      attachConnections(panel,view.route);
      const shown = [...box.querySelectorAll(".map-edge[data-ar-link]")].map(edge =>
        connectionType(view.route,Number(edge.dataset.arLink))
      );
      get(".ar-current-legend").innerHTML = mapLegend(shown.length ? shown : view.route.links.map(link => link[3]));
      zoomMode = "reading";
      box.scrollLeft = 0;
      resizeMap();
      if (view.choice) markSelection(view.choice);
    }

    function render(record) {
      const route = record.route;
      const views = graphViews(route), groups = readingGroups(route);
      panel.innerHTML = buildMarkup(route,views,groups);
      const formulas = {items:{...record.math.items},defs:{...record.math.defs}};
      const formula = glyphRenderer(get(".ar-glyph-library defs"),formulas);
      view = {
        route, formulas, formula, nodes:new Map(route.nodes.map(node => [node[0],node])),
        views, groups, graph:null, choice:null, renderedPart:null, stepData:null
      };
      arrangeReader();
      setMapOpen(!narrow.matches);
      switchGraph(views[0].key);
      lastSelection = null;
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

    function nodeCard(node, wire, index) {
      const {route,formula,nodes} = view;
      const [id,,,name,,first,last] = node;
      const entry = route.nodeInfo[id];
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
      const connections = inbound.length || outbound.length ? '<details class="ar-connections ar-reading-disclosure"><summary>查看与上下游的连线</summary>' +
        wireList(inbound,"来自") + wireList(outbound,"送往") + '</details>' : "";
      const actions = '<nav class="ar-op-actions" aria-label="节点相关视图"><button type="button" data-ar-full-map>全图</button>' +
        '<button type="button" data-ar-locate>图中定位</button>' +
        (first > 0 ? '<a href="#modules/' + activeKey + '/' + first + '">模块拆解</a>' : '') +
        '<a href="#lab/' + activeKey + '">数值实验</a></nav>';
      const interval = first ? '第 ' + first + (first === last ? '' : '–' + last) + ' 步' : "输入或已有状态";
      const title = '<p class="ar-position">' + interval + '</p><h3 tabindex="-1">' + escape(name) + '</h3>';
      const body = actions + calculationBody(entry,formula) + operations + connections;
      if (!wire) return '<article class="ar-node-info ar-reading-card" data-ar-node="' + escape(id) + '" aria-label="图中当前模块">' +
        '<header class="ar-read-head">' + title + '</header>' + body + '</article>';
      const source = nodes.get(wire[0]);
      const [outName,shape] = route.nodeInfo[source[0]].out;
      const href = stage => '<a href="' + nodeAddress(stage) + '">' + escape(stage[3]) + '</a>';
      return '<article class="ar-edge-info ar-reading-card" data-ar-edge="' + index + '" aria-label="所选连接">' +
        '<header class="ar-read-head"><p class="ar-position">' + types[connectionType(route, index)] + '</p><h3 tabindex="-1">' +
        escape(wire[2]) + '</h3></header><div class="ar-edge-path"><p>' + href(source) + ' → ' + href(node) +
        '</p><p class="ar-edge-source-output"><span>来源节点的输出</span><span>' + tensorName(outName) + '</span>' +
        dimension(shape) + '</p></div>' +
        '<section class="ar-node-info" data-ar-node="' + escape(id) + '" aria-label="连接目标模块"><header class="ar-read-head">' +
        title + '</header>' + body + '</section></article>';
    }

    function updateRail(choice) {
      const {route,groups} = view;
      const activeOp = choice.operation || choice.node?.[5];
      const links = groups.map(group => {
        const isActive = activeOp >= group.first && activeOp <= group.last;
        const range = group.first + (group.first === group.last ? '' : '–' + group.last);
        const steps = isActive && group.first < group.last ? '<ul class="ar-rail-steps">' +
          route.ops.slice(group.first-1,group.last).map((op,i) => {
            const n = group.first+i, current = choice.operation === n ? ' aria-current="step"' : '';
            return '<li><a href="' + address(route.key,"op/" + n) + '"' + current + '><span>' + n + '</span>' +
              escape(op.name) + '</a></li>';
          }).join("") + '</ul>' : '';
        const selected = isActive ? (choice.operation && group.first === group.last ? ' aria-current="step"' : ' aria-current="location"') : '';
        return '<li><a class="ar-chapter" href="' + address(route.key,"op/" + group.first) + '"' + selected + '>' +
          '<span>' + escape(group.label) + '</span><small>' + range + '</small></a>' + steps + '</li>';
      }).join("");
      get(".ar-chapters").innerHTML = '<ul>' + links + '</ul>';
      get("[data-ar-op-picker]").value = choice.operation || "";
      get("[data-ar-node-picker]").value = choice.operation ? "" : choice.node?.[0] || "";
    }

    function markSelection(choice) {
      const ids = new Set(choice.stages.length ? choice.stages.map(n => n[0]) : [choice.node?.[0]]);
      const inputs = new Set();
      view.route.links.forEach(([from,to],i) => {
        if (ids.has(to) && !ids.has(from)) inputs.add(i+1);
      });
      const map = get(".ar-map-scroll");
      map.querySelectorAll(".map-node").forEach(node => {
        const marked = ids.has(node.dataset.node);
        node.classList.toggle("ar-current",marked);
        if (node.hasAttribute("tabindex")) {
          if (marked) node.setAttribute("aria-current","true");
          else node.removeAttribute("aria-current");
        }
      });
      let hasVisibleInputs = false;
      map.querySelectorAll(":is(.map-edge,.map-edge-label)[data-ar-link]").forEach(edge => {
        const index = Number(edge.dataset.arLink);
        const incoming = inputs.has(index), selected = Boolean(choice.wire) && index === choice.index;
        edge.classList.toggle("ar-input-edge",incoming);
        if (edge.matches(".map-edge")) {
          hasVisibleInputs ||= incoming;
          edge.classList.toggle("ar-active-edge",selected);
          if (selected) edge.setAttribute("aria-current","true");
          else edge.removeAttribute("aria-current");
          edge.setAttribute("aria-label",(selected ? "已选连线，" : incoming ? "当前输入，" : "") + edge.dataset.arLabel);
        } else edge.classList.toggle("ar-picked-edge-label",selected);
      });
      get(".ar-input-legend").hidden = !hasVisibleInputs;
    }

    function focusReader() {
      const reader = get(".ar-reading-card");
      if (reader) measureNavigation(reader,reader.querySelector("h3"));
    }

    function showFullMap() {
      if (view.graph.key !== "full") switchGraph("full");
      zoomMode = "fit";
      const scroll = get(".ar-map-scroll");
      scroll.scrollLeft = 0;
      setMapOpen(true);
      const focus = narrow.matches ? get("[data-ar-return-reader]") : scroll;
      measureNavigation(get(".ar-map-block"),focus);
    }

    function focusMap(choice) {
      setMapOpen(true);
      function marker() {
        const box = get(".ar-map-scroll");
        if (choice.wire) return box.querySelector('.map-edge[data-ar-link="' + choice.index + '"]');
        const candidates = [...box.querySelectorAll(".map-node.ar-current")];
        return candidates.find(g => g.dataset.node === choice.node?.[0]) || candidates[0];
      }
      let target = marker();
      if (!target && view.graph.key !== "full") {
        switchGraph("full");
        target = marker();
      }
      const scroll = get(".ar-map-scroll");
      if (target) {
        const rect = target.getBoundingClientRect(), frame = scroll.getBoundingClientRect();
        scroll.scrollLeft += rect.left + rect.width/2 - frame.left - frame.width/2;
      }
      measureNavigation(get(".ar-map-block"),target || scroll);
    }

    function locate(part) {
      if (!view || lastSelection === part) return;
      lastSelection = part;
      const {route,nodes,formula} = view;
      const [kind, encoded] = part.split("/");
      const target = encoded ? decodeURIComponent(encoded) : "";
      const n = Number(target);
      const wire = kind === "edge" ? route.links[n-1] : null;
      const stage = kind === "stage" ? nodes.get(target) : null;
      const operation = wire || stage ? 0 : (kind === "op" || kind === "map") && route.ops[n-1] ? n : 1;
      const stages = operation ? nodesForOperation(route,operation) : [];
      const node = wire ? nodes.get(wire[1]) : stage || stages[0];
      const choice = {wire,index:n,operation,stages,node};
      view.choice = choice;
      const card = wire ? "edge/" + n : stage ? "stage/" + target : "op/" + operation;
      if (view.renderedPart !== card) {
        get(".ar-reading-body").innerHTML = operation
          ? operationCard(route,operation,formula)
          : nodeCard(node,wire,n);
        get(".ar-reading-card").classList.add("ar-current");
        view.renderedPart = card;
        updateRail(choice);
        syncFormulaFocus();
      }
      markSelection(choice);
      if (kind === "map" && route.ops[n-1]) focusMap(choice);
      else if (part && (wire || stage || kind === "op" && route.ops[n-1])) focusReader();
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
      if (!node || !view) return "";
      if (view.nodes.has(node.dataset.node)) return "stage/" + encodeURIComponent(node.dataset.node);
      const n = Number(node.dataset.start);
      return view.route.ops[n-1] ? "op/" + n : "";
    }

    function selectPart(part) {
      if (lastSelection === part) lastSelection = null;
      onSelect(part);
    }

    panel.addEventListener("click", event => {
      const el = event.target;
      if (el.closest("[data-ar-full-map]") && view) {
        showFullMap();
        return;
      }
      if (el.closest("[data-ar-return-reader]") && view) {
        focusReader();
        return;
      }
      const graphView = el.closest("[data-ar-graph-view]");
      if (graphView && view) {
        setMapOpen(true);
        if (view.graph.key !== graphView.dataset.arGraphView) switchGraph(graphView.dataset.arGraphView);
        return;
      }
      if (el.closest("[data-ar-toggle-map]") && view) {
        setMapOpen(get(".ar-map-content").hidden);
        return;
      }
      if (el.closest("button[data-ar-locate]") && view?.choice) {
        focusMap(view.choice);
        return;
      }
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
      if (el.matches("[data-ar-node-picker]") && el.value) selectPart("stage/" + encodeURIComponent(el.value));
      if (el.matches("[data-ar-op-picker]") && el.value) selectPart("op/" + el.value);
    });

    panel.addEventListener("toggle", event => {
      if (event.target.matches(".ar-substeps")) showSteps(event.target);
      if (event.target.matches(".ar-illustration")) showIllustration(event.target);
      if (event.target.matches(".ar-reading-disclosure")) syncFormulaFocus();
    }, true);

    narrow.addEventListener("change",arrangeReader);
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

