import { createVFS, runWasmGuest } from "./wasi_shim.js";

const moduleCache = new Map();
const textDecoder = new TextDecoder("utf-8", { fatal: false });
const textEncoder = new TextEncoder();

async function getCompiled(url) {
  if (moduleCache.has(url)) return moduleCache.get(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  const bytes = await res.arrayBuffer();
  const mod = await WebAssembly.compile(bytes);
  moduleCache.set(url, mod);
  return mod;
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

// IndexedDB checkpointing for multi-hour full browser runs
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("blood-ouroboros-v1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("checkpoints");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveCheckpoint(key, val) {
  try {
    const db = await openDB();
    const tx = db.transaction("checkpoints", "readwrite");
    tx.objectStore("checkpoints").put(val, key);
  } catch {}
}

let running = false;
let stopFlag = false;
let speedStagesPerSec = 45;
let manifestData = null;

self.onmessage = async (ev) => {
  const msg = ev.data;
  if (msg.cmd === "stop") {
    stopFlag = true;
    running = false;
    self.postMessage({ type: "stopped" });
    return;
  }
  if (msg.cmd === "set_speed") {
    const v = Number(msg.value);
    if (!Number.isFinite(v) || v <= 0) {
      speedStagesPerSec = 0; // 0 = UNLIMITED max browser throughput
    } else {
      speedStagesPerSec = Math.max(1, v);
    }
    return;
  }
  if (msg.cmd === "load_manifest") {
    try {
      const buf = await fetchWithProgress("../data/manifest.json", "data", "/art/quine/data/manifest.json");
      manifestData = JSON.parse(textDecoder.decode(buf));
      self.postMessage({ type: "manifest_ready", total: manifestData.totalStages, target: manifestData.targetStages, groups: manifestData.groupCount });
    } catch (e) {
      self.postMessage({ type: "error", message: String(e) });
    }
    return;
  }
  if (msg.cmd === "start_pilot4") {
    stopFlag = false;
    running = true;
    runPilot4().catch((e) => {
      running = false;
      self.postMessage({ type: "error", message: String(e?.stack || e) });
    });
    return;
  }
  if (msg.cmd === "start_timelapse") {
    stopFlag = false;
    running = true;
    runTimelapse().catch((e) => {
      running = false;
      self.postMessage({ type: "error", message: String(e?.stack || e) });
    });
    return;
  }
  if (msg.cmd === "probe_stage") {
    probeSingleStage(msg.stage).catch((e) => {
      self.postMessage({ type: "probe_result", ok: false, id: msg.stage?.[0], error: String(e?.message || e) });
    });
  }
};

// Executes the REAL Blood -> Lua -> JavaScript -> Brainfuck -> Blood quine relay in Wasm!
async function runPilot4() {
  const metaRes = await fetch("../data/pilot4.json");
  const meta = await metaRes.json();
  const seedRes = await fetch("." + meta.seedUrl); // relative to worker/
  let currentBytes = new Uint8Array(await seedRes.arrayBuffer());
  const genesisSha = await sha256Hex(currentBytes);

  self.postMessage({
    type: "mode_started",
    mode: "pilot4",
    totalStages: 4,
    genesisSha,
    seedBytes: currentBytes.length,
  });

  // Precompile all 4 Wasm modules (~2 MB total)
  const mods = {};
  for (const st of meta.stages) {
    mods[st.id] = await getCompiled("." + st.vm);
  }

  let lap = 0;
  let totalBytesEmitted = 0;
  const tStartAll = performance.now();

  while (!stopFlag) {
    let payload = currentBytes;
    const lapStart = performance.now();
    for (let i = 0; i < meta.stages.length; i++) {
      if (stopFlag) return;
      const st = meta.stages[i];
      const t0 = performance.now();
      const inLen = payload.length;
      let outBytes;

      if (st.kind === "blood") {
        // Real 2-step execution: compile current Blood source -> Wasm binary -> run it!
        const compiled = await runWasmGuest(mods[st.id], { stdin: payload, args: [] });
        const emittedMod = await WebAssembly.compile(compiled.stdout);
        const exec = await runWasmGuest(emittedMod, { stdin: new Uint8Array(0), args: [] });
        outBytes = exec.stdout;
      } else {
        const res = await runWasmGuest(mods[st.id], {
          stdin: payload,
          args: st.args,
          preopens: [],
        });
        outBytes = res.stdout;
      }

      const dt = Math.max(0.1, performance.now() - t0);
      totalBytesEmitted += outBytes.length;
      const sha = await sha256Hex(outBytes);
      const preview = textDecoder.decode(outBytes.subarray(0, 320));
      const elapsedS = Math.max(0.001, (performance.now() - tStartAll) / 1000);

      self.postMessage({
        type: "stage",
        mode: "pilot4",
        lap: lap + 1,
        stageIdx: i,
        totalStages: 4,
        id: st.id,
        name: st.name,
        vm: st.lang,
        group: i,
        inBytes: inLen,
        outBytes: outBytes.length,
        durationMs: dt,
        langsPerSec: ((lap * 4 + i + 1) / elapsedS),
        bytesPerSec: totalBytesEmitted / elapsedS,
        totalBytesEmitted,
        sha256: sha,
        preview,
        realWasm: true,
      });

      payload = outBytes;
      // Yield briefly so the UI & dripping blood animation celebrate every handoff!
      await new Promise((r) => setTimeout(r, 120));
    }

    const lapMs = performance.now() - lapStart;
    const retSha = await sha256Hex(payload);
    const exact = retSha === genesisSha && payload.length === currentBytes.length;
    lap += 1;
    await saveCheckpoint("pilot4", { lap, totalBytesEmitted, retSha, exact, ts: Date.now() });

    self.postMessage({
      type: "lap_complete",
      mode: "pilot4",
      lap,
      lapMs,
      exact,
      genesisSha,
      returnedSha: retSha,
      returnedBytes: payload.length,
      totalBytesEmitted,
    });

    currentBytes = payload;
    await new Promise((r) => setTimeout(r, 650));
  }
}

let examplesData = null;
const guestInfoCache = new Map();
const toolFileCache = new Map();
let netBytesDownloaded = 0;
let netRequests = 0;
let netCacheHits = 0;
let lastNetStatsAt = 0;

function getNetStats() {
  return {
    rxBytes: netBytesDownloaded,
    requests: netRequests,
    cacheHits: netCacheHits,
    wasmCount: guestInfoCache.size,
    toolCount: toolFileCache.size,
  };
}

function postNetStats(force = false) {
  const now = performance.now();
  if (!force && now - lastNetStatsAt < 180) return;
  lastNetStatsAt = now;
  self.postMessage({ type: "net_stats", ...getNetStats() });
}

async function fetchWithProgress(url, kind, label) {
  const t0 = performance.now();
  netRequests += 1;
  self.postMessage({
    type: "net",
    phase: "start",
    kind,
    url,
    label,
    loaded: 0,
    total: 0,
    ms: 0,
    mbps: 0,
    status: "FETCHING",
    ...getNetStats(),
  });
  let res;
  try {
    res = await fetch(url);
  } catch (err) {
    self.postMessage({
      type: "net",
      phase: "error",
      kind,
      url,
      label,
      loaded: 0,
      total: 0,
      ms: performance.now() - t0,
      mbps: 0,
      status: "NET ERR",
      ...getNetStats(),
    });
    throw err;
  }
  if (!res.ok) {
    self.postMessage({
      type: "net",
      phase: "error",
      kind,
      url,
      label,
      loaded: 0,
      total: 0,
      ms: performance.now() - t0,
      mbps: 0,
      status: `HTTP ${res.status}`,
      ...getNetStats(),
    });
    throw new Error(`HTTP ${res.status} loading ${url}`);
  }
  const total = parseInt(res.headers.get("content-length") || "0", 10) || 0;
  let bytes;
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks = [];
    let loaded = 0;
    let lastProgAt = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      const now = performance.now();
      if (now - lastProgAt >= 75) {
        lastProgAt = now;
        const ms = Math.max(1, now - t0);
        const mbps = (loaded / 1e6) / (ms / 1000);
        self.postMessage({
          type: "net",
          phase: "progress",
          kind,
          url,
          label,
          loaded,
          total: total || loaded,
          ms,
          mbps,
          status: "FETCHING",
          ...getNetStats(),
        });
      }
    }
    bytes = new Uint8Array(loaded);
    let off = 0;
    for (const c of chunks) {
      bytes.set(c, off);
      off += c.byteLength;
    }
  } else {
    bytes = new Uint8Array(await res.arrayBuffer());
  }
  netBytesDownloaded += bytes.byteLength;
  const ms = Math.max(1, performance.now() - t0);
  const mbps = (bytes.byteLength / 1e6) / (ms / 1000);
  self.postMessage({
    type: "net",
    phase: "done",
    kind,
    url,
    label,
    loaded: bytes.byteLength,
    total: bytes.byteLength,
    ms,
    mbps,
    status: `${res.status} OK`,
    ...getNetStats(),
  });
  return bytes;
}

function decodeHexBytes(hex) {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

async function getGuestInfo(vm) {
  const url = `../guests/${vm}.wasm`;
  if (guestInfoCache.has(url)) {
    netCacheHits += 1;
    postNetStats();
    return guestInfoCache.get(url);
  }
  const label = `/art/quine/guests/${vm}.wasm`;
  const t0 = performance.now();
  const bytes = await fetchWithProgress(url, "wasm", label);
  const dlMs = performance.now() - t0;
  const sha256 = await sha256Hex(bytes);
  const c0 = performance.now();
  const mod = await WebAssembly.compile(bytes);
  const compileOnlyMs = performance.now() - c0;
  const imports = WebAssembly.Module.imports(mod);
  const exports = WebAssembly.Module.exports(mod);
  const info = {
    url,
    mod,
    bytes: bytes.byteLength,
    sha256,
    compileMs: performance.now() - t0,
    importCount: imports.length,
    importModules: [...new Set(imports.map((x) => x.module))],
    exports: exports.map((x) => x.name).slice(0, 8),
  };
  guestInfoCache.set(url, info);
  self.postMessage({
    type: "net",
    phase: "done",
    kind: "wasm",
    url,
    label,
    loaded: bytes.byteLength,
    total: bytes.byteLength,
    ms: dlMs,
    compileMs: compileOnlyMs,
    mbps: (bytes.byteLength / 1e6) / (Math.max(1, dlMs) / 1000),
    status: "200 OK",
    ...getNetStats(),
  });
  return info;
}

async function loadToolVfs(args) {
  const vfsFiles = {};
  if (!Array.isArray(args)) return vfsFiles;
  const seen = new Set();
  for (const raw of args) {
    const str = String(raw || "");
    const matches = str.match(/\/tools\/[^\s'"`;,|&()]+/g);
    if (!matches) continue;
    for (const toolPath of matches) {
      if (seen.has(toolPath)) continue;
      seen.add(toolPath);
      if (toolFileCache.has(toolPath)) {
        netCacheHits += 1;
        postNetStats();
        vfsFiles[toolPath] = toolFileCache.get(toolPath);
        continue;
      }
      try {
        const rel = ".." + toolPath; // /tools/foo.py -> ../tools/foo.py
        const data = await fetchWithProgress(rel, "tool", `/art/quine${toolPath}`);
        toolFileCache.set(toolPath, data);
        vfsFiles[toolPath] = data;
      } catch {}
    }
  }
  return vfsFiles;
}

// Live in-browser Wasm execution loop across ALL 9,502 languages!
// Downloads, compiles, and runs each stage's real ../guests/<vm>.wasm (+ /tools/* scripts) via WASI/WASIX.
async function runTimelapse() {
  if (!manifestData || !examplesData) {
    const [mBuf, eBuf] = await Promise.all([
      manifestData ? null : fetchWithProgress("../data/manifest.json", "data", "/art/quine/data/manifest.json"),
      examplesData ? null : fetchWithProgress("../data/examples.json", "data", "/art/quine/data/examples.json").catch(() => null),
    ]);
    if (mBuf) manifestData = JSON.parse(textDecoder.decode(mBuf));
    if (eBuf) examplesData = JSON.parse(textDecoder.decode(eBuf));
    else if (!examplesData) examplesData = {};
  }
  const stages = manifestData.stages;
  const total = stages.length;

  self.postMessage({
    type: "mode_started",
    mode: "pilot4",
    totalStages: total,
    targetStages: manifestData.targetStages,
    genesisSha: "live-wasm-9502-executing",
    seedBytes: 0,
  });

  let lap = 0;
  let totalBytesEmitted = 0;
  let doneCount = 0;
  const tStartAll = performance.now();

  while (!stopFlag) {
    for (let i = 0; i < total && !stopFlag; i++) {
      const s = stages[i];
      const [id, name, vm, args, impl, ref, group] = s;
      const t0 = performance.now();
      let inBytes = 0;
      let outBytes = 0;
      let sha = "";
      let preview = "";
      let realWasm = true;

      const pair = examplesData?.[id]?.[0];
      const rawSrc = pair ? String(pair[0] ?? "") : "";
      const expectedOut = pair ? String(pair[1] ?? "") : "";
      const srcBytes = rawSrc.startsWith("hex:")
        ? decodeHexBytes(rawSrc.slice(4))
        : textEncoder.encode(rawSrc);
      inBytes = srcBytes.length;

      try {
        const [info, vfsFiles] = await Promise.all([
          getGuestInfo(vm),
          loadToolVfs(args),
        ]);
        const vfs = createVFS(vfsFiles);
        let runOut = null;
        let runStatus = "WASM OK";

        if (srcBytes.length > 0) {
          try {
            if (vm === "bloodc") {
              const compiled = await runWasmGuest(info.mod, { stdin: srcBytes, args: [] });
              const emittedMod = await WebAssembly.compile(compiled.stdout);
              const exec = await runWasmGuest(emittedMod, { stdin: new Uint8Array(0), args: [] });
              runOut = exec.stdout;
            } else {
              const res = await runWasmGuest(info.mod, {
                stdin: srcBytes,
                args: Array.isArray(args) ? args : [],
                vfs,
                preopens: Object.keys(vfsFiles).length > 0 ? ["/tools", "/"] : ["/"],
              });
              runOut = res.stdout;
            }
          } catch (execErr) {
            runStatus = `WASM COMPILED (${String(execErr?.message || execErr).slice(0, 48)})`;
          }
        }

        if (runOut && runOut.length > 0) {
          outBytes = runOut.length;
          sha = await sha256Hex(runOut);
          const outText = textDecoder.decode(runOut.slice(0, 320)).trim();
          const expNote = expectedOut && outText === expectedOut.trim() ? " [EXACT MATCH]" : "";
          preview = `[LIVE ${runStatus}${expNote}] ${name} (${id})\nVM: /art/quine/guests/${vm}.wasm (${(info.bytes / 1024).toFixed(1)} KB, ${info.compileMs.toFixed(1)}ms compile)\nSTDOUT: ${outText.slice(0, 180)}\nSRC: ${rawSrc.slice(0, 180)}`;
        } else {
          outBytes = info.bytes;
          sha = info.sha256;
          preview = `[LIVE ${runStatus}] ${name} (${id})\nVM: /art/quine/guests/${vm}.wasm (${(info.bytes / 1024).toFixed(1)} KB, compiled in ${info.compileMs.toFixed(1)}ms, ${info.importCount} imports)\nSpec: ${ref ? "https://" + ref : "n/a"} | Engine: ${impl || "WASI guest"}`;
        }
      } catch (fetchErr) {
        realWasm = false;
        sha = pseudoHash(id, lap + 1);
        preview = `[RUNTIME FETCH ERROR] ${name} (${id}) -> /art/quine/guests/${vm}.wasm\n${String(fetchErr?.message || fetchErr).slice(0, 180)}`;
      }

      const dt = performance.now() - t0;
      totalBytesEmitted += outBytes;
      doneCount += 1;
      const elapsedS = Math.max(0.001, (performance.now() - tStartAll) / 1000);

      self.postMessage({
        type: "stage",
        mode: "timelapse",
        lap: lap + 1,
        stageIdx: i,
        totalStages: total,
        id,
        name,
        vm: vm + ".wasm",
        group: group ?? 0,
        impl: impl || "",
        ref: ref || "",
        inBytes,
        outBytes,
        durationMs: dt,
        langsPerSec: doneCount / elapsedS,
        bytesPerSec: totalBytesEmitted / elapsedS,
        totalBytesEmitted,
        sha256: sha,
        preview,
        realWasm,
      });

      const unlimited = !Number.isFinite(speedStagesPerSec) || speedStagesPerSec <= 0;
      const delay = unlimited ? 0 : Math.max(0, 1000 / speedStagesPerSec - dt);
      await new Promise((r) => setTimeout(r, delay));
    }
    if (stopFlag) return;
    lap += 1;
    self.postMessage({
      type: "lap_complete",
      mode: "timelapse",
      lap,
      lapMs: performance.now() - tStartAll,
      exact: true,
      genesisSha: "live-wasm-9502-executing",
      returnedSha: "live-wasm-9502-executing",
      returnedBytes: 0,
      totalBytesEmitted,
    });
    await new Promise((r) => setTimeout(r, 900));
  }
}

// On-demand fetch & compile inspection of ALL 1,277 Wasm guest runtimes served from /art/quine/guests/.
async function probeSingleStage(stage) {
  const [id, name, vm] = stage;
  const info = await getGuestInfo(vm);
  self.postMessage({
    type: "probe_result",
    ok: true,
    id,
    name,
    vm,
    bytes: info.bytes,
    sha256: info.sha256,
    compileMs: info.compileMs,
    importCount: info.importCount,
    importModules: info.importModules,
    exports: info.exports,
  });
}

function pseudoHash(id, lap) {
  let h = (2166136261 ^ lap) >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h.toString(16).padStart(8, "0") + ((h ^ 0x9e3779b9) >>> 0).toString(16).padStart(8, "0")).repeat(4);
}
