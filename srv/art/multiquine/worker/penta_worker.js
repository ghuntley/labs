// Real in-browser WebAssembly execution worker for Multiquine (mqc).
// - Loads ../data/penta5.json and/or ../data/multiquine_manifest.json (relative to worker/)
// - Streams .wasm downloads from ../runtimes/ with live NET STREAM telemetry
// - Executes real language runtimes via wasi_shim.js (Lua, QuickJS, Ruby, PHP, Python)
// - Verifies exact SHA-256 byte-for-byte match against canonical oracle hashes
// - Runs unbroken 25-edge Eulerian circuit, 5-node Self-Quine Burst, and continuous Random Walk

import { createVFS, runWasmGuest } from "./wasi_shim.js";

const textDecoder = new TextDecoder("utf-8", { fatal: false });
const textEncoder = new TextEncoder();

const DEFAULT_CORE_META = {
  ruby: {
    id: "ruby",
    name: "Ruby",
    short: "RB",
    ext: ".rb",
    color: "#ff2a55",
    runtimeFile: "ruby.wasm",
    filename: "/prog.rb",
    argsPrefix: ["--disable-gems", "/prog.rb"],
    env: { HOME: "/" },
    sizeHint: 8240000,
    lazy: false,
  },
  python: {
    id: "python",
    name: "Python",
    short: "PY",
    ext: ".py",
    color: "#ffd94a",
    runtimeFile: "python.wasm",
    filename: "/prog.py",
    argsPrefix: ["-B", "/prog.py"],
    env: { HOME: "/", PYTHONDONTWRITEBYTECODE: "1" },
    sizeHint: 26270000,
    lazy: true,
  },
  lua: {
    id: "lua",
    name: "Lua",
    short: "LUA",
    ext: ".lua",
    color: "#38b6ff",
    runtimeFile: "lua.wasm",
    filename: "/prog.lua",
    argsPrefix: ["/prog.lua"],
    env: {},
    sizeHint: 340000,
    lazy: false,
  },
  js: {
    id: "js",
    name: "JavaScript",
    short: "QJS",
    ext: ".js",
    color: "#00e676",
    runtimeFile: "qjs.wasm",
    filename: "/prog.js",
    argsPrefix: ["--std", "/prog.js"],
    env: {},
    sizeHint: 1590000,
    lazy: false,
  },
  php: {
    id: "php",
    name: "PHP",
    short: "PHP",
    ext: ".php",
    color: "#b072ff",
    runtimeFile: "php.wasm",
    filename: "/prog.php",
    argsPrefix: ["-q", "/prog.php"],
    env: {},
    sizeHint: 6260000,
    lazy: false,
  },
};

const ALIAS_MAP = {
  javascript: "js",
  quickjs: "js",
  qjs: "js",
  node: "js",
  py: "python",
  python3: "python",
  rb: "ruby",
  lua5: "lua",
  lua54: "lua",
  php8: "php",
};

const CANONICAL_ORDER = ["ruby", "python", "lua", "js", "php"];

let manifest = null;
let coreLanguages = []; // 5 normalized core language entries
let coreById = new Map();
let coreByIndex = [];
let runtimeModules = new Map(); // runtimeFile -> WebAssembly.Module
let runtimePromises = new Map(); // runtimeFile -> Promise<WebAssembly.Module>
let runtimeStatus = new Map(); // runtimeFile -> { state, bytes, totalBytes, mbps, compileMs, error }
let stopRequested = false;
let busy = false;

function canonicalCoreKey(rawId) {
  const s = String(rawId || "").trim().toLowerCase();
  if (DEFAULT_CORE_META[s]) return s;
  if (ALIAS_MAP[s]) return ALIAS_MAP[s];
  return s;
}

function normalizeRuntimeUrl(rawPath, runtimeFile) {
  if (rawPath) {
    const p = String(rawPath);
    if (p.startsWith("http://") || p.startsWith("https://")) return p;
    if (p.startsWith("../")) return p;
    if (p.startsWith("./")) return "../" + p.slice(2);
    if (p.startsWith("/runtimes/")) return ".." + p;
    if (!p.includes("/")) return `../runtimes/${p}`;
    return `../${p.replace(/^\/+/, "")}`;
  }
  return `../runtimes/${runtimeFile}`;
}

function normalizeLanguageEntry(rawKey, entry, fallbackIdx) {
  const rawId = String(entry?.id ?? entry?.lang ?? rawKey ?? fallbackIdx);
  const canon = canonicalCoreKey(entry?.key ?? entry?.guest ?? rawId ?? entry?.name);
  const base = DEFAULT_CORE_META[canon] || {
    id: rawId,
    name: entry?.name || entry?.label || canon.toUpperCase(),
    short: (entry?.short || canon).slice(0, 4).toUpperCase(),
    ext: entry?.ext || `.${canon}`,
    color: entry?.color || "#ff7777",
    runtimeFile: entry?.runtimeFile || `${canon}.wasm`,
    filename: entry?.filename || `/prog.${canon}`,
    argsPrefix: entry?.argsPrefix || [`/prog.${canon}`],
    env: entry?.env || {},
    sizeHint: entry?.sizeHint || 0,
    lazy: Boolean(entry?.lazy),
  };

  const ext = entry?.ext || base.ext;
  const filename = entry?.filename || (ext ? `/prog${ext.startsWith(".") ? ext : "." + ext}` : base.filename);
  const guestName = entry?.guest ? String(entry.guest).trim() : null;
  const runtimeFile = entry?.runtimeFile
    || (guestName ? `${guestName.replace(/\.wasm$/, "")}.wasm` : null)
    || (entry?.wasm ? String(entry.wasm).split("/").pop() : base.runtimeFile);
  const runtimeUrl = normalizeRuntimeUrl(entry?.wasmUrl || entry?.runtimeUrl || entry?.wasm || entry?.vm, runtimeFile);

  let argsPrefix = base.argsPrefix;
  if (Array.isArray(entry?.args)) {
    const flags = entry.args
      .filter((a) => a !== "{target}" && a !== "$TARGET")
      .map((a) => (a === "{file}" || a === "$FILE" ? filename : String(a)));
    const hasFile = flags.some((a) => a === filename || a.endsWith(ext));
    argsPrefix = hasFile ? flags : [...flags, filename];
  } else if (Array.isArray(entry?.argsPrefix) && entry.argsPrefix.length > 0) {
    argsPrefix = entry.argsPrefix.map(String);
  }

  const rawSpec = entry?.mqSpec ?? entry?.mq_spec ?? entry?.spec ?? "";
  const mqSpec = rawSpec && typeof rawSpec === "object" ? JSON.stringify(rawSpec, null, 2) : String(rawSpec || "");

  return {
    index: typeof entry?.index === "number" ? entry.index : fallbackIdx,
    id: rawId,
    key: canon,
    targetArg: String(entry?.targetArg ?? entry?.cliId ?? rawId),
    name: entry?.name || entry?.displayName || base.name,
    short: entry?.short || base.short,
    ext,
    color: entry?.color || base.color,
    runtimeFile,
    runtimeUrl,
    filename,
    argsPrefix,
    hasTargetPlaceholder: Array.isArray(entry?.args) && entry.args.some((a) => a === "{target}" || a === "$TARGET"),
    rawArgsTemplate: Array.isArray(entry?.args) && entry.args.some((a) => a === "{file}" || a === "$FILE" || a === "{target}" || a === "$TARGET")
      ? entry.args.map(String)
      : null,
    env: { ...base.env, ...(entry?.env || {}) },
    sizeHint: Number(entry?.wasmBytes || entry?.sizeHint || base.sizeHint || 0),
    lazy: entry?.lazy !== undefined ? Boolean(entry.lazy) : base.lazy,
    source: typeof entry?.source === "string" ? entry.source : typeof entry?.code === "string" ? entry.code : "",
    sha256: String(entry?.sha256 || entry?.canonical_sha256 || entry?.hash || "").toLowerCase(),
    bytes: Number(entry?.sizeBytes || entry?.bytes || entry?.length || 0),
    mqSpec,
    universalBody: entry?.universalBody || entry?.universal_body || entry?.body || "",
    prefixHex: entry?.prefixHex || entry?.prefix_hex || "",
    suffixHex: entry?.suffixHex || entry?.suffix_hex || "",
  };
}

function normalizeManifest(pentaRaw, fullRaw) {
  const src = pentaRaw || fullRaw || {};
  const rawLangs = src.languages || src.nodes || src.core || [];
  let entries = [];

  if (Array.isArray(rawLangs)) {
    entries = rawLangs.map((e, idx) => normalizeLanguageEntry(e?.id ?? idx, e, idx));
  } else if (rawLangs && typeof rawLangs === "object") {
    const keys = Object.keys(rawLangs);
    keys.sort((a, b) => {
      const ia = CANONICAL_ORDER.indexOf(canonicalCoreKey(a));
      const ib = CANONICAL_ORDER.indexOf(canonicalCoreKey(b));
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return a.localeCompare(b);
    });
    entries = keys.map((k, idx) => normalizeLanguageEntry(k, rawLangs[k], idx));
  }

  // If fullRaw has extra metadata or tier counts, merge cleanly
  const tierSource = fullRaw || src;
  const tierACount = Number(
    tierSource.tierACount ??
    tierSource.tier_a_count ??
    tierSource.multiquineNodes ??
    tierSource.coreCount ??
    entries.length
  );
  const totalCorpus = Number(
    tierSource.totalCorpus ??
    tierSource.total_corpus ??
    tierSource.totalLanguages ??
    tierSource.total_languages ??
    tierSource.corpusTotal ??
    9502
  );
  const tierBCount = Number(
    tierSource.tierBCount ??
    tierSource.tier_b_count ??
    tierSource.relayLeaves ??
    Math.max(0, totalCorpus - tierACount)
  );

  // Extract optional hypergraph node preview list for KN mode
  let tierANodes = [];
  if (Array.isArray(tierSource.tierANodes)) {
    tierANodes = tierSource.tierANodes;
  } else if (Array.isArray(tierSource.tier_a_nodes)) {
    tierANodes = tierSource.tier_a_nodes;
  } else if (Array.isArray(tierSource.allLanguages)) {
    tierANodes = tierSource.allLanguages;
  } else if (fullRaw?.languages && !Array.isArray(fullRaw.languages) && typeof fullRaw.languages === "object") {
    tierANodes = Object.entries(fullRaw.languages).map(([id, v]) => ({
      id,
      name: v?.name || id,
      tier: v?.tier || "A",
      family: v?.family || "core",
    }));
  }

  // Select the 5 core interactive Wasm nodes (fallback to full list capped at 5)
  let core = entries.slice(0, 5);
  if (entries.length > 5) {
    const preferred = CANONICAL_ORDER.map((k) => entries.find((e) => e.key === k)).filter(Boolean);
    if (preferred.length === 5) core = preferred;
  }
  core = core.map((c, idx) => ({ ...c, index: idx }));

  // Compute source byte lengths if missing
  for (const c of core) {
    if (!c.bytes && c.source) c.bytes = textEncoder.encode(c.source).length;
  }

  // Also capture verified Eulerian tour from manifest if provided
  const rawTour = Array.isArray(src.eulerianTour) ? src.eulerianTour : null;

  return {
    title: src.title || fullRaw?.title || "Multiquine (mqc)",
    hasData: core.length > 0 && core.some((c) => Boolean(c.source)),
    sourceFile: pentaRaw ? "penta5.json" : fullRaw ? "multiquine_manifest.json" : "none",
    core,
    eulerianTour: rawTour,
    tierACount,
    tierBCount,
    totalCorpus,
    tierANodes,
    generatedAt: src.generatedAt || fullRaw?.generatedAt || null,
    eulerianLength: core.length * core.length,
    payloadFormat: src.payloadFormat || fullRaw?.payloadFormat || "id:prefix_hex:suffix_hex:body_hex",
    mqcVersion: src.mqcVersion || fullRaw?.mqcVersion || "mqc 1.0",
    raw: src,
  };
}

async function sha256Hex(bytes) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const arr = new Uint8Array(hash);
  let hex = "";
  for (let i = 0; i < arr.length; i++) {
    hex += arr[i].toString(16).padStart(2, "0");
  }
  return hex;
}

async function fetchJsonOptional(url) {
  try {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function loadRuntime(lang) {
  const key = lang.runtimeFile;
  if (runtimeModules.has(key)) return runtimeModules.get(key);
  if (runtimePromises.has(key)) return runtimePromises.get(key);

  const p = (async () => {
    const t0 = performance.now();
    const url = lang.runtimeUrl;
    runtimeStatus.set(key, { state: "downloading", bytes: 0, totalBytes: lang.sizeHint, mbps: 0, compileMs: 0 });
    self.postMessage({
      type: "net_stream",
      phase: "fetch_start",
      runtime: key,
      langId: lang.id,
      status: "FETCHING",
      bytes: 0,
      totalBytes: lang.sizeHint,
      mbps: 0,
      url,
    });

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    const headerLen = Number(res.headers.get("content-length") || 0);
    const totalBytes = headerLen || lang.sizeHint || 0;

    let bytes;
    if (res.body && res.body.getReader) {
      const reader = res.body.getReader();
      const chunks = [];
      let received = 0;
      let lastEmit = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        const now = performance.now();
        if (now - lastEmit > 60 || received === totalBytes) {
          lastEmit = now;
          const dtS = Math.max(0.001, (now - t0) / 1000);
          const mbps = (received / (1024 * 1024)) / dtS;
          runtimeStatus.set(key, { state: "downloading", bytes: received, totalBytes, mbps, compileMs: 0 });
          self.postMessage({
            type: "net_stream",
            phase: "downloading",
            runtime: key,
            langId: lang.id,
            status: "200 OK",
            bytes: received,
            totalBytes,
            mbps,
          });
        }
      }
      const merged = new Uint8Array(received);
      let off = 0;
      for (const c of chunks) {
        merged.set(c, off);
        off += c.byteLength;
      }
      bytes = merged;
    } else {
      bytes = new Uint8Array(await res.arrayBuffer());
    }

    const dlMs = Math.max(0.1, performance.now() - t0);
    const mbps = (bytes.byteLength / (1024 * 1024)) / (dlMs / 1000);
    const tc0 = performance.now();
    self.postMessage({
      type: "net_stream",
      phase: "compiling",
      runtime: key,
      langId: lang.id,
      status: "COMPILING",
      bytes: bytes.byteLength,
      totalBytes: bytes.byteLength,
      mbps,
    });

    const mod = await WebAssembly.compile(bytes);
    const compileMs = performance.now() - tc0;
    runtimeModules.set(key, mod);
    runtimeStatus.set(key, {
      state: "ready",
      bytes: bytes.byteLength,
      totalBytes: bytes.byteLength,
      mbps,
      compileMs,
    });

    self.postMessage({
      type: "net_stream",
      phase: "ready",
      runtime: key,
      langId: lang.id,
      status: "WASM OK",
      bytes: bytes.byteLength,
      totalBytes: bytes.byteLength,
      mbps,
      compileMs,
    });
    return mod;
  })();

  runtimePromises.set(key, p);
  try {
    return await p;
  } catch (err) {
    runtimePromises.delete(key);
    runtimeStatus.set(key, { state: "error", error: String(err?.message || err) });
    self.postMessage({
      type: "net_stream",
      phase: "error",
      runtime: key,
      langId: lang.id,
      status: "ERR",
      error: String(err?.message || err),
    });
    throw err;
  }
}

async function computeCanonicalHashesIfNeeded() {
  for (const lang of coreLanguages) {
    if (!lang.sha256 && lang.source) {
      lang.sha256 = await sha256Hex(textEncoder.encode(lang.source));
    }
  }
}

async function executeEdge(fromIdx, toIdx, sourceBytesOverride = null, mode = "manual", step = 0, totalSteps = 1) {
  const fromLang = coreByIndex[fromIdx];
  const toLang = coreByIndex[toIdx];
  if (!fromLang || !toLang) {
    throw new Error(`Invalid edge indices (${fromIdx} -> ${toIdx})`);
  }
  if (!fromLang.source && !sourceBytesOverride) {
    throw new Error(`No source program loaded yet for ${fromLang.name} (awaiting penta5.json)`);
  }

  self.postMessage({
    type: "edge_start",
    mode,
    from: fromIdx,
    to: toIdx,
    fromId: fromLang.id,
    toId: toLang.id,
    step,
    totalSteps,
  });

  const mod = await loadRuntime(fromLang);
  const srcBytes = sourceBytesOverride || textEncoder.encode(fromLang.source);

  const isLuaStdin = fromLang.runtimeFile === "lua.wasm";
  const vfs = createVFS({ [fromLang.filename]: srcBytes });
  let args;
  let stdinBytes = new Uint8Array(0);
  if (isLuaStdin) {
    args = ["-", toLang.targetArg];
    stdinBytes = srcBytes;
  } else if (fromLang.rawArgsTemplate) {
    args = fromLang.rawArgsTemplate.map((a) => {
      if (a === "{file}" || a === "$FILE") return fromLang.filename;
      if (a === "{target}" || a === "$TARGET") return toLang.targetArg;
      return a;
    });
    if (!fromLang.hasTargetPlaceholder) args.push(toLang.targetArg);
  } else {
    args = [...fromLang.argsPrefix, toLang.targetArg];
  }

  const t0 = performance.now();
  const res = await runWasmGuest(mod, {
    stdin: stdinBytes,
    args,
    env: fromLang.env,
    preopens: ["/"],
    vfs,
  });
  const execMs = performance.now() - t0;

  const outBytes = res.stdout;
  const sha = await sha256Hex(outBytes);
  const expectedSha = toLang.sha256 || "";
  const exact = expectedSha ? sha === expectedSha : outBytes.length > 0;
  const outText = textDecoder.decode(outBytes);

  self.postMessage({
    type: "edge_result",
    mode,
    from: fromIdx,
    to: toIdx,
    fromId: fromLang.id,
    toId: toLang.id,
    step,
    totalSteps,
    ok: exact,
    execMs,
    bytes: outBytes.length,
    expectedBytes: toLang.bytes || outBytes.length,
    sha256: sha,
    expectedSha256: expectedSha,
    outputPreview: outText.slice(0, 12000),
  });

  return { outBytes, sha, exact, execMs };
}

// Hierholzer's algorithm on the complete directed graph with self-loops K_n
// Guarantees a single unbroken closed tour hitting ALL n*n directed edges exactly once!
function buildEulerianCircuit(n, start = 0) {
  // For each vertex u, list outgoing targets (self-loop first for dramatic opening, then cycle)
  const adj = Array.from({ length: n }, (_, u) => {
    const targets = [];
    for (let k = 0; k < n; k++) {
      targets.push((u + k) % n);
    }
    return targets;
  });

  const stack = [start];
  const circuit = [];
  while (stack.length > 0) {
    const v = stack[stack.length - 1];
    if (adj[v].length > 0) {
      const next = adj[v].pop();
      stack.push(next);
    } else {
      circuit.push(stack.pop());
    }
  }
  circuit.reverse();

  const edges = [];
  for (let i = 0; i < circuit.length - 1; i++) {
    edges.push([circuit[i], circuit[i + 1]]);
  }
  return edges;
}

async function init() {
  const [pentaRaw, fullRaw] = await Promise.all([
    fetchJsonOptional("../data/penta5.json"),
    fetchJsonOptional("../data/multiquine_manifest.json"),
  ]);

  manifest = normalizeManifest(pentaRaw, fullRaw);
  coreLanguages = manifest.core;
  coreByIndex = coreLanguages;
  coreById = new Map(coreLanguages.map((c) => [c.id, c]));

  await computeCanonicalHashesIfNeeded();

  self.postMessage({
    type: "manifest_ready",
    hasData: manifest.hasData,
    sourceFile: manifest.sourceFile,
    title: manifest.title,
    core: coreLanguages.map((c) => ({
      index: c.index,
      id: c.id,
      key: c.key,
      name: c.name,
      short: c.short,
      ext: c.ext,
      color: c.color,
      runtimeFile: c.runtimeFile,
      sizeHint: c.sizeHint,
      lazy: c.lazy,
      sha256: c.sha256,
      bytes: c.bytes,
      mqSpec: c.mqSpec,
      universalBody: c.universalBody,
      source: c.source,
      prefixHex: c.prefixHex,
      suffixHex: c.suffixHex,
    })),
    tierACount: manifest.tierACount,
    tierBCount: manifest.tierBCount,
    totalCorpus: manifest.totalCorpus,
    tierANodes: manifest.tierANodes,
    payloadFormat: manifest.payloadFormat,
    mqcVersion: manifest.mqcVersion,
  });

  // Preload fast non-lazy runtimes sequentially (smallest first) so UI feels instant!
  const preloadTargets = coreLanguages.length > 0
    ? coreLanguages.filter((c) => !c.lazy)
    : ["lua", "js", "php", "ruby"].map((k) => normalizeLanguageEntry(k, DEFAULT_CORE_META[k], 0));

  const seen = new Set();
  const ordered = preloadTargets
    .filter((c) => {
      if (seen.has(c.runtimeFile)) return false;
      seen.add(c.runtimeFile);
      return true;
    })
    .sort((a, b) => (a.sizeHint || 9e9) - (b.sizeHint || 9e9));

  for (const lang of ordered) {
    try {
      await loadRuntime(lang);
    } catch {
      // Errors already streamed to NET STREAM UI
    }
  }
}

async function runEulerianTour() {
  if (busy) return;
  busy = true;
  stopRequested = false;
  const n = coreLanguages.length;
  let edges = null;
  if (Array.isArray(manifest?.eulerianTour) && manifest.eulerianTour.length === n * n + 1) {
    const mapped = manifest.eulerianTour.map((id) => coreById.get(id)?.index);
    if (mapped.every((i) => typeof i === "number")) {
      edges = [];
      for (let k = 0; k < mapped.length - 1; k++) {
        edges.push([mapped[k], mapped[k + 1]]);
      }
    }
  }
  if (!edges) edges = buildEulerianCircuit(n, 0);
  let passed = 0;
  let totalMs = 0;
  let chainBytes = null;

  self.postMessage({ type: "mode_start", mode: "eulerian", totalSteps: edges.length });
  try {
    for (let i = 0; i < edges.length; i++) {
      if (stopRequested) break;
      const [from, to] = edges[i];
      // True unbroken state-machine chain: feed previous step's EXACT stdout bytes into the next Wasm VM!
      const res = await executeEdge(from, to, chainBytes, "eulerian", i + 1, edges.length);
      chainBytes = res.outBytes;
      totalMs += res.execMs;
      if (res.exact) passed++;
      await new Promise((r) => setTimeout(r, 90));
    }
    self.postMessage({
      type: "mode_done",
      mode: "eulerian",
      stopped: stopRequested,
      passed,
      total: edges.length,
      totalMs,
    });
  } catch (err) {
    self.postMessage({ type: "error", mode: "eulerian", message: String(err?.message || err) });
  } finally {
    busy = false;
  }
}

async function runSelfQuineBurst() {
  if (busy) return;
  busy = true;
  stopRequested = false;
  const n = coreLanguages.length;
  let passed = 0;
  let totalMs = 0;

  self.postMessage({ type: "mode_start", mode: "self_burst", totalSteps: n });
  try {
    for (let i = 0; i < n; i++) {
      if (stopRequested) break;
      const res = await executeEdge(i, i, null, "self_burst", i + 1, n);
      totalMs += res.execMs;
      if (res.exact) passed++;
      await new Promise((r) => setTimeout(r, 110));
    }
    self.postMessage({
      type: "mode_done",
      mode: "self_burst",
      stopped: stopRequested,
      passed,
      total: n,
      totalMs,
    });
  } catch (err) {
    self.postMessage({ type: "error", mode: "self_burst", message: String(err?.message || err) });
  } finally {
    busy = false;
  }
}

async function runRandomWalk() {
  if (busy) return;
  busy = true;
  stopRequested = false;
  const n = coreLanguages.length;
  let cur = Math.floor(Math.random() * n);
  let chainBytes = null;
  let step = 0;
  let passed = 0;

  self.postMessage({ type: "mode_start", mode: "random_walk", totalSteps: 0 });
  try {
    while (!stopRequested) {
      const next = Math.floor(Math.random() * n);
      step++;
      const res = await executeEdge(cur, next, chainBytes, "random_walk", step, 0);
      chainBytes = res.outBytes;
      if (res.exact) passed++;
      cur = next;
      await new Promise((r) => setTimeout(r, 180));
    }
    self.postMessage({
      type: "mode_done",
      mode: "random_walk",
      stopped: true,
      passed,
      total: step,
    });
  } catch (err) {
    self.postMessage({ type: "error", mode: "random_walk", message: String(err?.message || err) });
  } finally {
    busy = false;
  }
}

self.onmessage = async (ev) => {
  const msg = ev.data || {};
  if (msg.cmd === "stop") {
    stopRequested = true;
    self.postMessage({ type: "stopped" });
    return;
  }
  if (msg.cmd === "init") {
    init().catch((err) => {
      self.postMessage({ type: "error", message: String(err?.message || err) });
    });
    return;
  }
  if (msg.cmd === "preload_runtime") {
    const lang = coreByIndex[msg.index] || coreById.get(msg.id);
    if (lang) {
      loadRuntime(lang).catch(() => {});
    } else if (msg.id && DEFAULT_CORE_META[canonicalCoreKey(msg.id)]) {
      const tmp = normalizeLanguageEntry(msg.id, DEFAULT_CORE_META[canonicalCoreKey(msg.id)], 0);
      loadRuntime(tmp).catch(() => {});
    }
    return;
  }
  if (msg.cmd === "run_edge") {
    if (busy) {
      stopRequested = true;
      await new Promise((r) => setTimeout(r, 40));
    }
    busy = true;
    stopRequested = false;
    try {
      await executeEdge(msg.from, msg.to, null, "manual", 1, 1);
    } catch (err) {
      self.postMessage({
        type: "error",
        mode: "manual",
        from: msg.from,
        to: msg.to,
        message: String(err?.message || err),
      });
    } finally {
      busy = false;
    }
    return;
  }
  if (msg.cmd === "run_eulerian") {
    runEulerianTour();
    return;
  }
  if (msg.cmd === "run_self_burst") {
    runSelfQuineBurst();
    return;
  }
  if (msg.cmd === "start_random_walk") {
    runRandomWalk();
    return;
  }
};
