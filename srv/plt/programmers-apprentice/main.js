import {
  ARCHITECTURE_MODULES,
  DEFAULT_BUCKETS,
  DEFAULT_VECTOR,
  LOOP_ACCUMULATORS,
  LOOP_FILTERS,
  LOOP_GENERATORS,
  LOOP_TERMINATORS,
  SCENARIO_FRAMES,
  evaluateLoopPlan,
  simulateHashDelete,
} from "./plan-engine.js";

const $ = (id) => document.getElementById(id);

let frameIdx = 0;
let deleteLang = "lisp";
let loopLang = "lisp";
let activeArch = "plan";
let buckets = DEFAULT_BUCKETS.map((b) => b.slice());
let lastBucketHit = -1;
let lastDeleteSummary = "Click any symbol below to run DELETE on Figure 4's hash table.";
let lastDeleteSteps = [];

const loopState = {
  generator: "index",
  terminator: "length",
  filter: "positive",
  accumulator: "sum",
};

const NODE_STYLES = {
  port: { fill: "#eef3ff", stroke: "#244de0", text: "#1a2b6d" },
  free: { fill: "#fef3c7", stroke: "#b45309", text: "#78350f" },
  open: { fill: "#fff7ed", stroke: "#ea580c", text: "#9a3412", dash: "5 4" },
  seg: { fill: "#ffffff", stroke: "#94a3b8", text: "#1e293b" },
  pbm: { fill: "#f0fdf4", stroke: "#08714f", text: "#064e3b" },
  test: { fill: "#f5f3ff", stroke: "#6d28d9", text: "#4c1d95" },
  shared: { fill: "#e3f5eb", stroke: "#08714f", text: "#064e3b" },
  mut: { fill: "#ffebe4", stroke: "#bb422b", text: "#7f1d1d" },
  trace: { fill: "#fff1f2", stroke: "#bb422b", text: "#881337" },
};

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderPlanSvg(nodes, edges, width, height) {
  const byId = {};
  for (let i = 0; i < nodes.length; i++) byId[nodes[i].id] = nodes[i];
  const defs = [
    "<defs>",
    '<marker id="arr-data" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#244de0"/></marker>',
    '<marker id="arr-ctrl" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#64748b"/></marker>',
    '<marker id="arr-trace" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#bb422b"/></marker>',
    "</defs>",
  ].join("");

  const edgeParts = [];
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const a = byId[e.from];
    const b = byId[e.to];
    if (!a || !b) continue;
    const ax = a.x + 62;
    const ay = a.y + 24;
    const bx = b.x + 62;
    const by = b.y + 24;
    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const x1 = ax + ux * 64;
    const y1 = ay + uy * 24;
    const x2 = bx - ux * 66;
    const y2 = by - uy * 26;
    const hasReverse = edges.some((o) => o.from === e.to && o.to === e.from);
    const curve = hasReverse ? (dx >= 0 ? -24 : 24) : (Math.abs(dy) < 12 ? -12 : -4);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2 + curve;
    const isCtrl = e.type === "ctrl";
    const isTrace = e.type === "trace";
    const stroke = isTrace ? "#bb422b" : isCtrl ? "#64748b" : "#244de0";
    const dash = isCtrl ? ' stroke-dasharray="5 4"' : "";
    const marker = isTrace ? "url(#arr-trace)" : isCtrl ? "url(#arr-ctrl)" : "url(#arr-data)";
    const sw = isTrace ? "2.4" : "1.7";
    edgeParts.push(
      '<path d="M' + x1.toFixed(1) + "," + y1.toFixed(1) + " Q" + mx.toFixed(1) + "," + my.toFixed(1) + " " + x2.toFixed(1) + "," + y2.toFixed(1) + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '"' + dash + ' marker-end="' + marker + '"/>'
    );
    if (e.label) {
      edgeParts.push(
        '<text x="' + mx.toFixed(1) + '" y="' + (my + (curve > 0 ? 13 : -4)).toFixed(1) + '" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-size="10" fill="' + stroke + '">' + esc(e.label) + "</text>"
      );
    }
  }

  const nodeParts = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const st = NODE_STYLES[n.kind] || NODE_STYLES.seg;
    const sw = n.focus ? "2.6" : "1.5";
    const dash = st.dash ? ' stroke-dasharray="' + st.dash + '"' : "";
    nodeParts.push(
      '<g><rect x="' + n.x + '" y="' + n.y + '" width="124" height="48" rx="9" fill="' + st.fill + '" stroke="' + st.stroke + '" stroke-width="' + sw + '"' + dash + "/>" +
      '<text x="' + (n.x + 62) + '" y="' + (n.y + 21) + '" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-size="11.5" font-weight="700" fill="' + st.text + '">' + esc(n.label) + "</text>" +
      '<text x="' + (n.x + 62) + '" y="' + (n.y + 37) + '" text-anchor="middle" font-family="system-ui,sans-serif" font-size="10" fill="#55606d">' + esc(n.sub) + "</text></g>"
    );
  }

  return '<svg viewBox="0 0 ' + width + " " + height + '" role="img" aria-label="Plan graph diagram">' + defs + edgeParts.join("") + nodeParts.join("") + "</svg>";
}

function renderScenario() {
  const f = SCENARIO_FRAMES[frameIdx];
  const pills = $("frame-pills");
  pills.innerHTML = SCENARIO_FRAMES.map((fr, idx) =>
    '<button class="pill" data-frame="' + idx + '" aria-pressed="' + (idx === frameIdx ? "true" : "false") + '">' + esc(fr.short) + "</button>"
  ).join("");
  $("prev-frame").disabled = frameIdx === 0;
  $("next-frame").disabled = frameIdx === SCENARIO_FRAMES.length - 1;
  $("frame-cmd").innerHTML = f.command.map((line) => '<div><span class="prompt">&gt;</span>' + esc(line) + "</div>").join("");
  $("plan-stage").innerHTML = renderPlanSvg(f.nodes, f.edges, 800, 266);
  $("frame-summary").innerHTML = "<strong>" + esc(f.title) + ".</strong> " + esc(f.summary);
  $("frame-delta").textContent = f.delta;
  $("delete-code").innerHTML = deleteLang === "lisp" ? f.lisp : f.js;
  $("delete-focus").textContent = "Focus (it): " + f.focusLabel;
  $("frame-note").textContent = f.note;
  $("lang-lisp").setAttribute("aria-pressed", deleteLang === "lisp" ? "true" : "false");
  $("lang-js").setAttribute("aria-pressed", deleteLang === "js" ? "true" : "false");
}

function renderBuckets() {
  const host = $("bucket-list");
  host.innerHTML = buckets.map((b, idx) => {
    const cells = b.map((item, j) => {
      const cls = j === 0 ? "cell head" : idx === lastBucketHit ? "cell hit" : "cell";
      return '<span class="' + cls + '">' + esc(item) + "</span>";
    }).join("<span>→</span>");
    return '<div class="bucket-row"><span class="bucket-idx">[' + idx + "]</span>" + cells + "</div>";
  }).join("");
  const traceEl = $("delete-trace");
  if (lastDeleteSteps.length === 0) {
    traceEl.textContent = lastDeleteSummary;
  } else {
    traceEl.innerHTML = "<div><strong>" + esc(lastDeleteSummary) + "</strong></div>" +
      lastDeleteSteps.map((s, i) => "<div>" + (i + 1) + ". PREV=" + esc(s.prev) + " · CURRENT=" + esc(s.current) + " · " + esc(s.action) + "</div>").join("");
  }
}

function renderLoopLab() {
  const ev = evaluateLoopPlan(loopState, DEFAULT_VECTOR);
  const nodes = [
    { id: "gen", label: "Generator", sub: LOOP_GENERATORS[loopState.generator].label, x: 24, y: 54, kind: "pbm" },
    { id: "term", label: "Terminator", sub: LOOP_TERMINATORS[loopState.terminator].label, x: 214, y: 54, kind: "test" },
    { id: "filt", label: loopState.filter === "none" ? "Bypass" : "Filter", sub: LOOP_FILTERS[loopState.filter].label, x: 404, y: 54, kind: loopState.filter === "none" ? "open" : "port" },
    { id: "acc", label: "Accumulator", sub: LOOP_ACCUMULATORS[loopState.accumulator].label, x: 594, y: 54, kind: "shared", focus: true },
  ];
  const edges = [
    { from: "gen", to: "term", type: "data", label: "stream i" },
    { from: "term", to: "filt", type: "data", label: "truncated" },
    { from: "filt", to: "acc", type: "data", label: loopState.filter === "none" ? "all A[i]" : "selected" },
  ];
  $("loop-stage").innerHTML = renderPlanSvg(nodes, edges, 744, 152);
  $("stream-gen").textContent = "{" + ev.generated.join(", ") + ", …}";
  $("stream-term").textContent = "{" + ev.truncated.join(", ") + "}";
  $("stream-filt").textContent = ev.filtered.length ? ev.filtered.map((x) => "A[" + x.idx + "]=" + x.val).join(", ") : "∅ (empty)";
  $("stream-res").textContent = ev.result === null ? "NIL" : String(ev.result);
  $("loop-code").textContent = loopLang === "lisp" ? ev.lisp : ev.js;
  $("loop-lisp").setAttribute("aria-pressed", loopLang === "lisp" ? "true" : "false");
  $("loop-js").setAttribute("aria-pressed", loopLang === "js" ? "true" : "false");
  $("sel-gen").value = loopState.generator;
  $("sel-term").value = loopState.terminator;
  $("sel-filt").value = loopState.filter;
  $("sel-acc").value = loopState.accumulator;
}

function renderArchitecture() {
  const grid = $("arch-grid");
  grid.innerHTML = ARCHITECTURE_MODULES.map((m) =>
    '<button class="arch-btn" data-arch="' + m.id + '" aria-pressed="' + (m.id === activeArch ? "true" : "false") + '">' +
    "<strong>" + esc(m.name) + "</strong><small>" + esc(m.role) + "</small></button>"
  ).join("");
  let mod = ARCHITECTURE_MODULES[0];
  for (let i = 0; i < ARCHITECTURE_MODULES.length; i++) {
    if (ARCHITECTURE_MODULES[i].id === activeArch) { mod = ARCHITECTURE_MODULES[i]; break; }
  }
  $("arch-detail").innerHTML =
    '<div class="label blue">Figure 1 Module · ' + esc(mod.name) + "</div>" +
    "<h3>" + esc(mod.role) + "</h3>" +
    "<ul>" + mod.stages.map((s) => "<li>" + esc(s) + "</li>").join("") + "</ul>" +
    "<p><strong>Key leverage:</strong> " + esc(mod.why) + "</p>";
}

function init() {
  $("frame-pills").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-frame]");
    if (!btn) return;
    frameIdx = Number(btn.getAttribute("data-frame"));
    renderScenario();
  });
  $("prev-frame").addEventListener("click", () => {
    if (frameIdx > 0) { frameIdx -= 1; renderScenario(); }
  });
  $("next-frame").addEventListener("click", () => {
    if (frameIdx < SCENARIO_FRAMES.length - 1) { frameIdx += 1; renderScenario(); }
  });
  $("lang-lisp").addEventListener("click", () => { deleteLang = "lisp"; renderScenario(); });
  $("lang-js").addEventListener("click", () => { deleteLang = "js"; renderScenario(); });

  const syms = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "L", "M", "N", "Z"];
  $("sym-grid").innerHTML = syms.map((s) => '<button class="sym-btn" data-sym="' + s + '">' + s + "</button>").join("");
  $("sym-grid").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-sym]");
    if (!btn) return;
    const res = simulateHashDelete(buckets, btn.getAttribute("data-sym"));
    buckets = res.buckets;
    lastBucketHit = res.bucketIndex;
    lastDeleteSummary = res.summary;
    lastDeleteSteps = res.steps;
    renderBuckets();
  });
  $("reset-buckets").addEventListener("click", () => {
    buckets = DEFAULT_BUCKETS.map((b) => b.slice());
    lastBucketHit = -1;
    lastDeleteSteps = [];
    lastDeleteSummary = "Reset Figure 4 hash table to initial 13-symbol set.";
    renderBuckets();
  });

  $("sel-gen").addEventListener("change", (e) => { loopState.generator = e.target.value; renderLoopLab(); });
  $("sel-term").addEventListener("change", (e) => { loopState.terminator = e.target.value; renderLoopLab(); });
  $("sel-filt").addEventListener("change", (e) => { loopState.filter = e.target.value; renderLoopLab(); });
  $("sel-acc").addEventListener("change", (e) => { loopState.accumulator = e.target.value; renderLoopLab(); });
  $("loop-lisp").addEventListener("click", () => { loopLang = "lisp"; renderLoopLab(); });
  $("loop-js").addEventListener("click", () => { loopLang = "js"; renderLoopLab(); });
  $("preset-waters-edit").addEventListener("click", () => {
    loopState.generator = "index";
    loopState.terminator = "length";
    loopState.filter = "none";
    loopState.accumulator = "product";
    renderLoopLab();
  });
  $("preset-waters-orig").addEventListener("click", () => {
    loopState.generator = "index";
    loopState.terminator = "length";
    loopState.filter = "positive";
    loopState.accumulator = "sum";
    renderLoopLab();
  });

  $("arch-grid").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-arch]");
    if (!btn) return;
    activeArch = btn.getAttribute("data-arch");
    renderArchitecture();
  });

  renderScenario();
  renderBuckets();
  renderLoopLab();
  renderArchitecture();
}

init();