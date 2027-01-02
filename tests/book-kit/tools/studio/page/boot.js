// Injected before any game script. Records three.js objects, counts GPU work and
// texture memory at the API level, tracks loading, and seeds Math.random.
(() => {
  if (window.__studio) return;
  const cfg = window.__studioCfg || {};
  const S = (window.__studio = { cfg, renderers: [], scenes: [], contexts: [], revision: null, frame: { calls: 0, tris: 0 }, total: { calls: 0, tris: 0 }, tex: new Map(), pending: 0, lastNet: 0, bytes: 0, requests: 0, mute: false, lost: 0, errors: [], onRender: null, passes: [] });

  // ------------------------------------------------------------ determinism
  const realRandom = Math.random;
  S.realRandom = realRandom; S.realNow = performance.now.bind(performance);
  S.rng = seed => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  // While a scene loads, each call site draws from its own stream. Otherwise draws made by
  // cached asset loaders, which depend on what the page showed earlier, would shift every
  // later draw and the same shot would differ with capture order.
  const hashStr = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
  let base = 1, inner = realRandom, streams = new Map(), spent = 0;
  S.sites = false;
  const prep = (e, frames) => frames;
  function routed() {
    if (!S.sites || spent > 300000) return inner();
    spent++;
    const lim = Error.stackTraceLimit, old = Error.prepareStackTrace; Error.stackTraceLimit = 8; Error.prepareStackTrace = prep;
    const o = {}; Error.captureStackTrace(o, routed); const fr = o.stack; Error.stackTraceLimit = lim; Error.prepareStackTrace = old;
    let key = '', n = 0;
    if (Array.isArray(fr)) for (let i = 0; i < fr.length && n < 3; i++) { const f = fr[i], file = f.getFileName() || f.getScriptNameOrSourceURL?.() || ''; if (!file || /three[^/]*$|\/vendor\/|__studio/.test(file.split('?')[0])) continue; key += file.slice(file.lastIndexOf('/') + 1).split('?')[0] + f.getLineNumber() + ':' + f.getColumnNumber() + ';'; n++; }
    let g = streams.get(key);
    if (!g) streams.set(key, (g = S.rng(hashStr(key) ^ Math.imul(base, 2654435761))));
    return g();
  }
  if (cfg.sites !== false && cfg.seed !== undefined) {
    try { Object.defineProperty(Math, 'random', { configurable: true, get: () => routed, set: f => { if (f !== routed) { inner = f; for (const k of Object.keys(f)) routed[k] = f[k]; } } }); } catch { cfg.sites = false; }
  }
  S.seed = n => { base = (n >>> 0) || 1; streams = new Map(); spent = 0; Math.random = S.rng(base); };
  S.reseed = n => { S.sites = false; S.seed(n); };
  if (cfg.seed !== undefined) S.seed(cfg.seed);
  if (cfg.clock) {
    // A virtual clock that only moves when the runtime advances it.
    const d0 = 1767225600000; S.vt = 1000;
    const RD = Date;
    performance.now = () => S.vt;
    Date.now = () => d0 + S.vt;
    window.Date = new Proxy(RD, { construct: (T, a) => (a.length ? new T(...a) : new T(d0 + S.vt)) });
  }

  // ------------------------------------------------------------ loading
  const track = p => { S.pending++; S.lastNet = S.realNow(); const done = () => { S.pending--; S.lastNet = S.realNow(); }; p.then(done, done); return p; };
  S.realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const u = String(input?.url || input);
    if (u.includes('/__studio/')) return S.realFetch(input, init);
    S.requests++;
    return track(S.realFetch(input, init));
  };
  for (const k of ['arrayBuffer', 'blob', 'json', 'text']) { const f = Response.prototype[k]; Response.prototype[k] = function () { return track(f.call(this)); }; }
  const cib = window.createImageBitmap; if (cib) window.createImageBitmap = function (...a) { return track(cib.apply(window, a)); };
  const dec = HTMLImageElement.prototype.decode; HTMLImageElement.prototype.decode = function () { return track(dec.call(this)); };
  const srcD = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', { ...srcD, set(v) {
    if (v && !String(v).startsWith('data:')) { S.pending++; S.lastNet = S.realNow(); let open = true; const done = () => { if (!open) return; open = false; S.pending--; S.lastNet = S.realNow(); this.removeEventListener('load', done); this.removeEventListener('error', done); }; this.addEventListener('load', done); this.addEventListener('error', done); setTimeout(done, 20000); }
    srcD.set.call(this, v);
  } });
  const xs = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (b) { S.pending++; S.requests++; this.addEventListener('loadend', () => { S.pending--; S.lastNet = S.realNow(); }, { once: true }); return xs.call(this, b); };
  try {
    new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.name.includes('/__studio/')) S.bytes += e.encodedBodySize || e.transferSize || 0; }).observe({ type: 'resource', buffered: true });
  } catch {}
  addEventListener('error', e => S.errors.push(String(e.message || e)));
  addEventListener('unhandledrejection', e => S.errors.push('unhandled rejection: ' + String(e.reason?.message || e.reason)));

  // ------------------------------------------------------------ three.js discovery
  const dt = (window.__THREE_DEVTOOLS__ = window.__THREE_DEVTOOLS__ || new EventTarget());
  dt.addEventListener('register', e => { S.revision = e.detail?.revision; });
  dt.addEventListener('observe', e => {
    const o = e.detail; if (!o) return;
    if (o.isScene) { S.scenes.push(new WeakRef(o)); if (S.scenes.length > 400) S.scenes = S.scenes.filter(r => r.deref()); return; }
    if (typeof o.render === 'function' && (o.domElement || o.isWebGLRenderer || o.isWebGPURenderer)) {
      S.renderers.push(o);
      const r = o.render;
      o.render = function (scene, camera, ...rest) {
        if (S.onRender) S.onRender(o, scene, camera);
        const c0 = S.total.calls, t0 = S.total.tris;
        const out = r.call(this, scene, camera, ...rest);
        if (S.passes.length < 256) S.passes.push({ r: o, scene, camera, calls: S.total.calls - c0, tris: S.total.tris - t0, target: !!o.getRenderTarget?.() });
        return out;
      };
    }
  });

  // ------------------------------------------------------------ WebGL accounting
  const count = (mode, n, inst = 1) => {
    S.total.calls++; S.frame.calls++;
    const t = (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0) * inst;
    S.total.tris += t; S.frame.tris += t;
  };
  const BPP = { 0x8229: 1, 0x822b: 2, 0x8051: 4, 0x8058: 4, 0x8c41: 4, 0x8c43: 4, 0x822d: 2, 0x822f: 4, 0x881b: 8, 0x881a: 8, 0x822e: 4, 0x8230: 8, 0x8815: 16, 0x8814: 16, 0x8c3a: 4, 0x8c3d: 4, 0x8059: 4, 0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x8cad: 8, 0x8d62: 2, 0x8056: 2, 0x8057: 2, 0x8d48: 1, 0x8232: 1, 0x8236: 4, 0x8d7c: 4, 0x8d70: 16, 0x8d76: 8 };
  const bpp = (ifmt, fmt, type) => {
    if (BPP[ifmt]) return BPP[ifmt];
    const ch = { 0x1903: 1, 0x8227: 2, 0x1906: 1, 0x1909: 1, 0x190a: 2, 0x1902: 1, 0x84f9: 1 }[fmt] || 4;
    const sz = type === 0x1406 ? 4 : type === 0x140b || type === 0x8d61 || type === 0x1403 ? 2 : type === 0x1405 || type === 0x84fa ? 4 : 1;
    return ch * sz;
  };
  function instrument(gl) {
    const st = { unit: 0, bound: {}, gl };
    S.contexts.push(st);
    gl.canvas?.addEventListener?.('webglcontextlost', () => { S.lost++; for (const [k, r] of S.tex) if (r.gl === gl) S.tex.delete(k); });
    const wrap = (name, f) => { const o = gl[name]; if (typeof o === 'function') gl[name] = f(o); };
    wrap('drawArrays', o => function (m, f, n) { if (S.mute) return; count(m, n); return o.call(this, m, f, n); });
    wrap('drawElements', o => function (m, n, t, off) { if (S.mute) return; count(m, n); return o.call(this, m, n, t, off); });
    wrap('drawArraysInstanced', o => function (m, f, n, i) { if (S.mute) return; count(m, n, i); return o.call(this, m, f, n, i); });
    wrap('drawElementsInstanced', o => function (m, n, t, off, i) { if (S.mute) return; count(m, n, i); return o.call(this, m, n, t, off, i); });
    wrap('drawRangeElements', o => function (m, a, b, n, t, off) { if (S.mute) return; count(m, n); return o.call(this, m, a, b, n, t, off); });
    wrap('clear', o => function (m) { if (S.mute) return; return o.call(this, m); });
    wrap('blitFramebuffer', o => function (...a) { if (S.mute) return; return o.apply(this, a); });
    const ge = gl.getExtension;
    gl.getExtension = function (name) {
      const x = ge.call(this, name);
      if (x && name === 'WEBGL_multi_draw' && !x.__s) {
        x.__s = 1;
        const sum = (arr, off, n) => { let s = 0; for (let i = 0; i < n; i++) s += arr[off + i]; return s; };
        for (const [k, ci, co, ni, ii, io] of [['multiDrawArraysWEBGL', 3, 4, 5], ['multiDrawElementsWEBGL', 1, 2, 6], ['multiDrawArraysInstancedWEBGL', 3, 4, 7, 5, 6], ['multiDrawElementsInstancedWEBGL', 1, 2, 8, 6, 7]]) {
          const o = x[k]; if (!o) continue;
          x[k] = function (...a) { if (S.mute) return; const n = a[ni]; let v = 0; if (ii) for (let i = 0; i < n; i++) v += a[ci][a[co] + i] * a[ii][a[io] + i]; else v = sum(a[ci], a[co], n); count(a[0], v); return o.apply(this, a); };
        }
      }
      return x;
    };
    if (cfg.textures === false) return;
    const tgt = t => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t);
    const cur = t => st.bound[st.unit + ':' + tgt(t)];
    const rec = (t, key, bytes, kind) => { const tex = cur(t); if (!tex) return; let r = S.tex.get(tex); if (!r) S.tex.set(tex, (r = { parts: {}, bytes: 0, kind, gl })); r.bytes += bytes - (r.parts[key] || 0); r.parts[key] = bytes; };
    wrap('activeTexture', o => function (u) { st.unit = u - 0x84c0; return o.call(this, u); });
    wrap('bindTexture', o => function (t, x) { st.bound[st.unit + ':' + t] = x; return o.call(this, t, x); });
    wrap('deleteTexture', o => function (x) { S.tex.delete(x); return o.call(this, x); });
    const chain = (w, h, d, levels, b, vol) => { let s = 0; for (let i = 0; i < levels; i++) { s += w * h * d * b; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); if (vol) d = Math.max(1, d >> 1); } return s; };
    const cbytes = (f, w, h) => w * h * ([0x83f0, 0x83f1, 0x8c4c, 0x8c4d, 0x8d64, 0x9274, 0x9275, 0x9270, 0x9271].includes(f) ? 0.5 : 1);
    wrap('texStorage2D', o => function (t, l, f, w, h) { rec(t, 's', chain(w, h, t === 0x8513 ? 6 : 1, l, bpp(f)), 'tex'); return o.call(this, t, l, f, w, h); });
    wrap('texStorage3D', o => function (t, l, f, w, h, d) { rec(t, 's', chain(w, h, d, l, bpp(f), t === 0x806f), 'tex'); return o.call(this, t, l, f, w, h, d); });
    wrap('texImage2D', o => function (...a) {
      const [t, l, f] = a; let w, h, fmt, type;
      if (a.length >= 8) { w = a[3]; h = a[4]; fmt = a[6]; type = a[7]; } else { fmt = a[3]; type = a[4]; const s = a[5]; w = s?.videoWidth || s?.naturalWidth || s?.width || 0; h = s?.videoHeight || s?.naturalHeight || s?.height || 0; }
      rec(t, t + ':' + l, w * h * bpp(f, fmt, type), 'tex'); return o.apply(this, a);
    });
    wrap('texImage3D', o => function (...a) { rec(a[0], 'l' + a[1], a[3] * a[4] * a[5] * bpp(a[2], a[7], a[8]), 'tex'); return o.apply(this, a); });
    wrap('compressedTexImage2D', o => function (...a) { rec(a[0], a[0] + ':' + a[1], cbytes(a[2], a[3], a[4]), 'tex'); return o.apply(this, a); });
    wrap('generateMipmap', o => function (t) { const r = S.tex.get(cur(t)); if (r && !r.parts.s) { const base = Object.entries(r.parts).filter(([k]) => k.endsWith(':0') || k === 'l0').reduce((s, [, v]) => s + v, 0); rec(t, 'mips', base / 3, 'tex'); } return o.call(this, t); });
    wrap('bindRenderbuffer', o => function (t, x) { st.rb = x; return o.call(this, t, x); });
    wrap('deleteRenderbuffer', o => function (x) { S.tex.delete(x); return o.call(this, x); });
    wrap('renderbufferStorage', o => function (t, f, w, h) { if (st.rb) S.tex.set(st.rb, { parts: {}, bytes: w * h * bpp(f), kind: 'rb', gl }); return o.call(this, t, f, w, h); });
    wrap('renderbufferStorageMultisample', o => function (t, n, f, w, h) { if (st.rb) S.tex.set(st.rb, { parts: {}, bytes: w * h * bpp(f) * Math.max(1, n), kind: 'rb', gl }); return o.call(this, t, n, f, w, h); });
    wrap('framebufferTexture2D', o => function (...a) { const r = S.tex.get(a[3]); if (r) r.kind = 'rt'; return o.apply(this, a); });
    wrap('framebufferTextureLayer', o => function (...a) { const r = S.tex.get(a[2]); if (r) r.kind = 'rt'; return o.apply(this, a); });
  }
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const c = gc.call(this, type, attrs);
    if (c && !c.__studioSeen) {
      try { Object.defineProperty(c, '__studioSeen', { value: type }); } catch {}
      if (/webgl/.test(type) && cfg.instrument !== false) instrument(c);
      if (type === 'webgpu') S.webgpu = c;
    }
    return c;
  };

  // ------------------------------------------------------------ WebGPU accounting
  if (window.GPUDevice && cfg.instrument !== false) {
    const D = GPUDevice.prototype, ct = D.createTexture;
    const gb = f => (/32float|32uint|32sint/.test(f) ? 4 : /16/.test(f) ? 2 : 1) * (/^rgba|^bgra/.test(f) ? 4 : /^rg/.test(f) ? 2 : 1);
    D.createTexture = function (d) {
      const t = ct.call(this, d);
      try {
        const s = d.size, w = s.width ?? s[0], h = s.height ?? s[1] ?? 1, l = s.depthOrArrayLayers ?? s[2] ?? 1, f = d.format;
        const b = /^(bc|etc|eac|astc)/.test(f) ? (/bc1|bc4|etc2-rgb8|eac-r11/.test(f) ? 0.5 : 1) : /depth|rgb10|rg11|rgb9/.test(f) ? (f === 'depth16unorm' ? 2 : 4) : gb(f);
        const bytes = w * h * l * b * (d.sampleCount || 1) * ((d.mipLevelCount || 1) > 1 ? 1.33 : 1);
        S.tex.set(t, { parts: {}, bytes, kind: d.usage & 0x10 ? 'rt' : 'tex' });
      } catch {}
      return t;
    };
    const td = GPUTexture.prototype.destroy; GPUTexture.prototype.destroy = function () { S.tex.delete(this); return td.call(this); };
    for (const C of [window.GPURenderPassEncoder, window.GPURenderBundleEncoder]) if (C) {
      const dr = C.prototype.draw, di = C.prototype.drawIndexed;
      C.prototype.draw = function (n, i = 1, ...r) { count(4, n, i); return dr.call(this, n, i, ...r); };
      C.prototype.drawIndexed = function (n, i = 1, ...r) { count(4, n, i); return di.call(this, n, i, ...r); };
    }
  }
  S.memory = () => { let tex = 0, rt = 0, n = 0; for (const r of S.tex.values()) { if (r.kind === 'tex') { tex += r.bytes; n++; } else rt += r.bytes; } return { texMB: tex / 1048576, targetMB: rt / 1048576, textures: n }; };
  S.beginFrame = () => { S.frame.calls = 0; S.frame.tris = 0; S.passes = []; };
})();
