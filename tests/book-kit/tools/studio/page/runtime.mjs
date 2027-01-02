// Runs inside the game page. Wraps the game's ?trailer=1 hook and the per-game adapter
// behind one interface that the node side drives through window.studio.
import * as C from '../shared/camera.mjs';
import { audioRef, isAudioPath } from '../shared/audio.mjs';

const S = window.__studio;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const isObj = v => v && typeof v === 'object';
const get = (o, k) => { try { return o?.[k]; } catch { return undefined; } };

export function unpack(v) {
  if (Array.isArray(v)) return v.map(unpack);
  if (isObj(v)) {
    if (typeof v.__fn === 'string') return (0, eval)(`(${v.__fn})`);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unpack(x)]));
  }
  return v;
}
const plain = v => { try { return JSON.parse(JSON.stringify(v ?? null, (k, x) => (typeof x === 'number' && !Number.isInteger(x) ? +x.toFixed(4) : x))); } catch { return null; } };

// ------------------------------------------------------------------ discovery
const isEngine = o => isObj(o) && isObj(get(o, 'services')) && Array.isArray(get(o, 'systems')) && isObj(get(o, 'q')) && typeof get(o, 'backend') === 'string';
const isRenderer = o => isObj(o) && (get(o, 'isWebGLRenderer') || get(o, 'isWebGPURenderer') || (typeof get(o, 'render') === 'function' && get(o, 'domElement') && get(o, 'info')));
const skipKey = /^(parent|children|_listeners|domElement|canvas|geometry|material|attributes|uniforms|elements)$/;

function search(roots, test, depth = 3, limit = 4000) {
  const seen = new Set(); let q = roots.filter(isObj), n = 0;
  for (let d = 0; d <= depth && q.length; d++) {
    const next = [];
    for (const o of q) {
      if (seen.has(o)) continue; seen.add(o);
      if (++n > limit) return null;
      if (test(o)) return o;
      if (o instanceof Node || o === window || ArrayBuffer.isView(o) || o instanceof ArrayBuffer || get(o, 'isObject3D') || get(o, 'isMaterial') || get(o, 'isBufferGeometry') || isRenderer(o)) continue;
      let vals;
      if (o instanceof Map) vals = [...o.values()].slice(0, 20);
      else if (Array.isArray(o)) vals = o.slice(0, 8);
      else { vals = []; for (const k in o) { if (skipKey.test(k)) continue; const v = get(o, k); if (isObj(v)) vals.push(v); if (vals.length > 200) break; } }
      for (const v of vals) if (isObj(v) && !seen.has(v)) next.push(v);
    }
    q = next;
  }
  return null;
}
const pick = (o, names, test) => { for (const k of names) { const v = get(o, k); if (v && test(v)) return v; } return null; };
const wpos = o => { const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; };
const wdir = (o, x, y, z) => { const e = o.matrixWorld.elements; return C.norm([e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z]); };

// ------------------------------------------------------------------ rigs
const HEAD = /(^|[^a-z])head$|^head$|bip0?1[ _]?head$|mixamorig:?head$|def[-_]?head$|^head[_.]?[0-9x]*$|^j_?head$/i;
function findHead(root) {
  let best = null, any = null;
  root.traverse(o => {
    if (best || !o.name) return;
    const n = o.name;
    if (!/head/i.test(n) || /top|end|nub|hair|look|target|attach|socket|gear|light|lamp|band|phone|wear|shadow/i.test(n)) return;
    if (HEAD.test(n) && (o.isBone || !any)) { if (o.isBone) best = o; else any = o; } else if (!any && o.isBone) any = o;
  });
  return best || any;
}
function findEyes(head) {
  const eyes = []; head.traverse(o => { if (o !== head && /eye/i.test(o.name) && !/lid|brow|lash|target|look/i.test(o.name)) eyes.push(o); });
  return eyes.slice(0, 2);
}
// Facing of a head bone in its own frame, worked out once from the bind pose.
const facing = new WeakMap();
function headForwardLocal(head, root, fwd) {
  if (facing.has(head)) return facing.get(head);
  let local = null;
  let mesh = null; (root.isBone && root.parent ? root.parent : root).traverse(o => { if (!mesh && o.isSkinnedMesh && o.skeleton?.bones.includes(head)) mesh = o; });
  if (mesh) {
    const i = mesh.skeleton.bones.indexOf(head), inv = mesh.skeleton.boneInverses[i];
    // Bone space <- bind space. Characters face +z in bind space unless told otherwise.
    const f = fwd || [0, 0, 1], e = inv.elements;
    const dir = v => C.norm([e[0] * v[0] + e[4] * v[1] + e[8] * v[2], e[1] * v[0] + e[5] * v[1] + e[9] * v[2], e[2] * v[0] + e[6] * v[1] + e[10] * v[2]]);
    const bind = inv.clone().invert().elements, ws = mesh.matrixWorld.elements;
    local = { f: dir(f), u: dir([0, 1, 0]), bindY: bind[13] * (Math.hypot(ws[4], ws[5], ws[6]) || 1) };
  } else {
    const inv = head.matrixWorld.clone().invert(), e = inv.elements, f = wdir(root, ...(fwd || [0, 0, 1]));
    const dir = v => C.norm([e[0] * v[0] + e[4] * v[1] + e[8] * v[2], e[1] * v[0] + e[5] * v[1] + e[9] * v[2], e[2] * v[0] + e[6] * v[1] + e[10] * v[2]]);
    local = { f: dir(f), u: dir([0, 1, 0]) };
  }
  facing.set(head, local); return local;
}
const isFigure = f => isObj(f) && get(f, 'root')?.isObject3D && Array.isArray(get(f, 'bones')) && isObj(get(f, 'stages'));
function describeRig(a, opts = {}) {
  if (isFigure(a)) a = { id: a.id, figure: a };
  if (!a.figure) { const f = [a.root, a.fig, a.f, a.object].map(x => (isFigure(x) ? x : x?.userData?.figure)).find(isFigure); if (f) a = { ...a, figure: f }; }
  if (a.figure && !a.root?.isObject3D) a = { ...a, root: a.figure.root };
  const root = a.root || a.object;
  if (!root?.isObject3D) return C.complete({ ...a, pos: C.toArr(a.pos || [0, 0, 0]), head: a.head && C.toArr(a.head), forward: a.forward && C.toArr(a.forward) });
  root.updateWorldMatrix(true, true);
  const out = { ...a, root, pos: a.pos ? C.toArr(a.pos) : wpos(root) };
  const fwd = a.modelForward || opts.forward || [0, 0, 1];
  if (out.yaw === undefined) out.yaw = C.yawOf(wdir(root, ...fwd));
  const fig = a.figure;
  if (fig && !out.height && fig.height) out.height = fig.height * (Math.hypot(...root.matrixWorld.elements.slice(4, 7)) || 1);
  if (fig && out.speaking === undefined && (fig.performer?.state?.speaking || fig.intent?.speaking)) out.speaking = true;
  const head = a.headBone || (fig?.bone ? fig.bone('head') : null) || findHead(root);
  if (a.head) out.head = C.toArr(a.head);
  if (fig && head) {
    // Kit rigs bind with identity rotations, facing +z.
    const f = wdir(head, 0, 0, 1), u = wdir(head, 0, 1, 0), L = fig.bone('eyeL'), R = fig.bone('eyeR');
    out.forward = out.forward ? C.toArr(out.forward) : f;
    out.head ||= L && R ? C.add(C.mix(wpos(L), wpos(R), 0.5), C.mul(u, -0.01)) : C.add(wpos(head), C.mul(u, 0.09));
  } else if (head) {
    const L = headForwardLocal(head, root, fwd), hp = wpos(head), f = wdir(head, ...L.f), u = wdir(head, ...L.u);
    if (!out.height) { const h = a.figure?.height ? a.figure.height * 0.9 : L.bindY > 0.3 ? L.bindY : hp[1] - out.pos[1]; out.height = h > 0.4 && h < 6 ? h / 0.9 : 1.75; }
    const k = C.clamp(out.height / 1.75, 0.75, 1.5);
    if (!out.forward) out.forward = f;
    if (!out.head) {
      const eyes = findEyes(head);
      if (eyes.length === 2) out.head = C.add(C.mix(wpos(eyes[0]), wpos(eyes[1]), 0.5), C.mul(u, -0.01));
      else out.head = C.add(C.add(hp, C.mul(u, (opts.eyeUp ?? 0.09) * k)), C.mul(f, (opts.eyeFwd ?? 0.07) * k));
    }
  }
  if (out.forward) out.forward = C.toArr(out.forward);
  return C.complete(out);
}
// Every visible skinned character in a scene.
function kitFigures(engine) {
  const c = engine?.services?.cast, f = c && (c.figures || c.live || c.active);
  const arr = f instanceof Map ? [...f.values()] : f instanceof Set || Array.isArray(f) ? [...f] : [];
  return arr.flat().filter(isFigure);
}
function autoActors(scene, camPos, opts, engine) {
  if (!scene) return [];
  const seen = new Set(), out = [];
  scene.updateMatrixWorld();
  const live = o => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === scene) return true; } return false; };
  for (const f of kitFigures(engine)) if (f.visible !== false && live(f.root)) { seen.add(f.bones[0]); out.push(describeRig({ id: String(f.root.userData?.id || f.id).split(':')[0], name: f.id, figure: f }, opts)); }
  scene.traverseVisible(o => {
    if (!o.isSkinnedMesh || !o.skeleton?.bones.length) return;
    let top = o.skeleton.bones[0]; while (top.parent?.isBone) top = top.parent;
    if (seen.has(top)) return; seen.add(top);
    if (!findHead(top)) return;
    // Climb wrappers that sit at the same spot and hold no other character.
    let root = top.parent || o; const hp = wpos(top);
    const rigs = n => { const set = new Set(); n.traverse(c => { if (c.isSkinnedMesh && c.skeleton) { let b = c.skeleton.bones[0]; while (b.parent?.isBone) b = b.parent; set.add(b); } }); return set.size; };
    for (let i = 0; i < 3 && root.parent && !root.parent.isScene && !root.name && !root.userData?.figure; i++) {
      const q = wpos(root.parent); if (Math.hypot(q[0] - hp[0], q[2] - hp[2]) > 1 || rigs(root.parent) > 1) break; root = root.parent;
    }
    const fig = root.userData?.figure || o.userData?.figure;
    const rp = wpos(root), off = Math.hypot(rp[0] - hp[0], rp[2] - hp[2]) > 1;
    let low = hp[1]; for (const b of o.skeleton.bones) low = Math.min(low, wpos(b)[1]);
    out.push(describeRig({ id: root.userData?.id || fig?.id || root.name || o.name || `actor${out.length}`, root: off ? top : root, figure: fig, ...(off ? { pos: [hp[0], low, hp[2]] } : {}) }, opts));
  });
  const ids = {}; for (const a of out) { const n = (ids[a.id] = (ids[a.id] || 0) + 1); if (n > 1) a.id = `${a.id}#${n}`; }
  if (camPos) out.sort((a, b) => C.dist(a.pos, camPos) - C.dist(b.pos, camPos));
  return out;
}

// ------------------------------------------------------------------ encoding
function b64(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength);
  if (u.toBase64) return u.toBase64();
  let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
  return btoa(s);
}
const unb64 = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

const isEncoded = b => { const s = String.fromCharCode(...b.subarray(0, 4)); return /^(RIFF|OggS|fLaC|ID3)/.test(s); };

// Normalises the many shapes game hooks return audio in.
export function toAudio(a, def = {}) {
  if (a == null) return null;
  if (typeof a === 'string') {
    if (isAudioPath(a)) return { file: a };
    const b = unb64(a.replace(/^data:[^,]*,/, ''));
    return isEncoded(b) ? { bytes: b } : { pcm: b, format: 's16', channels: def.channels || 2, rate: def.rate || 48000 };
  }
  if (typeof AudioBuffer !== 'undefined' && a instanceof AudioBuffer) {
    const ch = Math.min(2, a.numberOfChannels), f = new Float32Array(a.length * ch);
    for (let c = 0; c < ch; c++) { const d = a.getChannelData(c); for (let i = 0; i < a.length; i++) f[i * ch + c] = d[i]; }
    return { pcm: new Uint8Array(f.buffer), format: 'f32', channels: ch, rate: a.sampleRate };
  }
  if (a instanceof ArrayBuffer) return { bytes: new Uint8Array(a) };
  if (a instanceof Uint8Array) return { bytes: a };
  if (ArrayBuffer.isView(a) || Array.isArray(a)) a = { pcm: a };
  let { pcm, data, bytes, samples, ...meta } = a;
  for (const k of ['mp3', 'ogg', 'wav', 'opus', 'b64', 'base64', 'clip']) if (typeof a[k] === 'string' && a[k].length > 200) { bytes = a[k]; delete meta[k]; }
  if (meta.duration === undefined && (a.dur ?? a.sec) !== undefined) meta.duration = a.dur ?? a.sec;
  if (meta.speaker === undefined && typeof a.who === 'string') meta.speaker = a.who;
  const ref = audioRef(a);
  if (ref) { delete ref.pcm; delete ref.data; delete ref.samples; if (ref.bytes !== undefined) delete ref.bytes; return ref; }
  if (bytes) return { ...meta, bytes: typeof bytes === 'string' ? unb64(bytes) : bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength) };
  let p = pcm ?? data ?? samples; const rate = a.rate || a.sr || a.sampleRate || def.rate || 48000;
  if (Array.isArray(p)) p = Float32Array.from(p);
  if (typeof p === 'string') { const b = unb64(p); return isEncoded(b) ? { ...meta, bytes: b } : { ...meta, pcm: b, format: a.format || 's16', channels: a.channels || def.channels || 1, rate }; }
  if (p instanceof Float32Array) return { ...meta, pcm: new Uint8Array(p.buffer, p.byteOffset, p.byteLength), format: 'f32', channels: a.channels || def.channels || 1, rate };
  if (p instanceof ArrayBuffer) return { ...meta, bytes: new Uint8Array(p) };
  if (p instanceof Uint8Array) return { ...meta, bytes: p };
  if (p instanceof Int16Array) return { ...meta, pcm: new Uint8Array(p.buffer, p.byteOffset, p.byteLength), format: 's16', channels: a.channels || def.channels || 1, rate };
  throw new Error('unrecognised audio result');
}

// ------------------------------------------------------------------ generic defaults over common hooks
const argNames = f => { const s = String(f); const m = /^(?:async\s+)?(?:function\s*)?[\w$]*\s*\(([\s\S]*?)\)\s*(?:=>|\{)/.exec(s) || /^(?:async\s+)?([\w$]+)\s*=>/.exec(s); if (!m) return []; const out = []; let d = 0, cur = ''; for (const ch of m[1]) { if ('{[('.includes(ch)) d++; if ('}])'.includes(ch)) d--; if (ch === ',' && !d) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; };

function generic(ctx) {
  const T = () => ctx.T;
  const stepFn = () => T().step || T().frame || T().tick || T().advance;
  let shape;
  const stepShape = () => {
    if (shape) return shape;
    const n = argNames(stepFn()).map(s => s.split('=')[0].trim());
    const iDraw = n.findIndex(s => /draw|render|paint|show/i.test(s)), iSpeed = n.findIndex(s => /speed|scale|rate|k$|mul/i.test(s));
    return (shape = { iDraw, iSpeed: iSpeed < 0 && n.length > 1 && iDraw !== 1 && !/^(n|count|frames|steps)$/.test(n[1]) ? 1 : iSpeed, n });
  };
  const G = {
    async load(shot) {
      const t = T(), o = { ...(shot.opts || {}) };
      if (shot.hud !== undefined && o.hud === undefined) o.hud = !!shot.hud;
      if (shot.seed !== undefined && o.seed === undefined) o.seed = shot.seed;
      const name = shot.call || ['scene', 'setup', 'load', 'start', 'open', 'enter', 'goto'].find(k => typeof t[k] === 'function');
      if (!name) { if (shot.scene !== undefined) throw new Error('the hook has no scene/setup/load method; write load() in the adapter'); return; }
      const f = t[name];
      if (shot.args) return f.apply(t, shot.args);
      const a = argNames(f), first = a[0] || '';
      const objFirst = first.startsWith('{') || (a.length === 1 && /^(o|opts|opt|options|cfg|conf|config|spec|desc|params|args|p)\b/.test(first));
      if (objFirst) return f.call(t, { ...(isObj(shot.scene) ? shot.scene : shot.scene !== undefined ? { [ctx.A.sceneKey || guessKey(first)]: shot.scene } : {}), ...o });
      if (shot.scene === undefined && !a.length) return f.call(t);
      return f.call(t, shot.scene, o);
    },
    step(dt, { speed = 1, draw = true }) {
      const t = T(), f = stepFn();
      if (!f) throw new Error('the hook has no step() method; write step() in the adapter');
      const { iDraw, iSpeed } = stepShape(), a = [dt];
      if (iSpeed > 0) a[iSpeed] = speed; else a[0] = dt * speed;
      if (iDraw > 0) { a[iDraw] = draw; return f.apply(t, a); }
      if (draw) return f.apply(t, a);
      return G.dry(() => f.apply(t, a));
    },
    dry(fn) {
      const t = T();
      if (typeof t.dry === 'function' && t.dry.length >= 1) return t.dry(fn);
      const g = ctx.gfx3d, e = ctx.engine;
      const host = g.host && typeof g.host.render === 'function' && !(e && !e.embedded && A.dry !== 'host') ? g.host : null;
      if (host) { const r = host.render, own = Object.hasOwn(host, 'render'); host.render = function (dt) {
        const d = typeof dt === 'number' && dt >= 0 && dt < 1 ? dt : S.dryDt || 0;
        g.camera?.updateMatrixWorld?.();
        if (e && typeof e.update === 'function') { if (e.time === S.dryT) e.update(d); S.dryT = e.time; }
        // Clocks kept inside render must keep running, or a chunk that starts mid-shot drifts.
        else if (!e && typeof host.time === 'number' && /this\.time\s*\+=/.test(String(r))) host.time += d;
      }; S.dryT = e?.time; try { return settleAfter(fn(), () => { if (own) host.render = r; else delete host.render; }); } catch (err) { if (own) host.render = r; else delete host.render; throw err; } }
      if (e?.impl?.render && !e.embedded) { const r = e.impl.render; e.impl.render = function () { for (const s of e.systems) if (s.__studio) s.beforeRender(e); e.camera?.updateMatrixWorld(); }; const back = () => { e.impl.render = r; }; try { return settleAfter(fn(), back); } catch (err) { back(); throw err; } }
      S.mute = true; const back = () => { S.mute = false; };
      try { return settleAfter(fn(), back); } catch (err) { back(); throw err; }
    },
    async skip(sec) {
      const t = T();
      if (typeof t.skip === 'function' && !ctx.A.step) return t.skip(sec);
      const n = Math.round(sec * 60); for (let i = 0; i < n; i++) await ctx.step(1 / 60, { draw: false });
    },
    camera(fn) {
      const t = T();
      if (typeof t.camera !== 'function') return false;
      if (!fn) { t.camera(null); return true; }
      t.camera(function (...args) {
        const dt = args.find(x => typeof x === 'number') ?? 1 / 60, p = fn(dt);
        const cam = args.find(x => x?.isCamera);
        if (cam) { ctx.applyPose(cam, p); return; }
        const vecs = args.filter(x => x?.isVector3);
        if (vecs.length >= 2) { vecs[0].fromArray(p.pos); vecs[1].fromArray(p.look); }
        const V = args.find(x => x?.camPos?.isVector3 && (x.camLook || x.camAt)?.isVector3);
        if (V && ctx.A.camStyle === 'mutate') { V.camPos.fromArray(p.pos); (V.camLook || V.camAt).fromArray(p.look); V.fov = p.fov; V.roll = C.rad(p.roll || 0); }
        return ctx.nativePose(p);
      });
      return true;
    },
    nativeCamera(spec) { const t = T(); (t.camera || t.cam).call(t, spec); },
    hud(on) { const h = document.getElementById('hud'); if (h && !on) h.hidden = true; },
    state() { const t = T(); try { return typeof t.state === 'function' ? t.state() : t.state; } catch { return null; } },
    cues() { const t = T(); return typeof t.cues === 'function' ? t.cues() : Array.isArray(t.cues) ? t.cues : []; },
  };
  return G;
}
const guessKey = first => (/\b(id|scene|ch|chapter|beat|set|key|name)\b/.exec(first)?.[1]) || 'id';
const settleAfter = (r, back) => (r && typeof r.then === 'function' ? r.finally(back) : (back(), r));

// ------------------------------------------------------------------ the runtime
export async function start(cfg) {
  let A = {};
  const base = cfg.base || location.pathname.replace(/[^/]*$/, '');
  const ctx = {
    slug: cfg.slug, tier: cfg.tier, gfx: cfg.gfx, width: innerWidth, height: innerHeight, baseline: !!cfg.baseline, commit: cfg.commit, mode: cfg.mode || 'still',
    shot: null, t: 0, gt: 0, events: {}, log: [], mem: {}, cam: C, sleep, b64, unb64, warnings: [],
    get T() { return window[A.hook || cfg.hook || '__TRAILER__'] || window.__TRAILER__ || window.trailer || window.TRAILER || window.__capture || window.KIT || null; },
    get g() { const t = ctx.T; return get(t, 'game') || get(t, 'g') || get(t, 'sim') || get(t?.app, 'g') || null; },
    get view() { const t = ctx.T; return get(t, 'view') || get(t, 'V') || get(t, 'stage') || get(t, 'st') || get(t?.app, 'view') || get(t?.app, 'V') || null; },
    import: p => import(new URL(p, location.origin + base).href),
    url: p => new URL(p, location.origin + base).href,
    seed: n => S.seed(n),
    warn: m => { if (!ctx.warnings.includes(m)) ctx.warnings.push(m); },
    async idle(quiet = 150, max = 30000) {
      const t0 = S.realNow();
      for (;;) {
        const pr = ctx.engine?.assets?.progress, busy = S.pending > 0 || (pr && pr.asked > pr.got);
        if (!busy && S.realNow() - S.lastNet >= quiet) return true;
        if (S.realNow() - t0 > max) { ctx.warn(`still loading after ${max / 1000}s`); return false; }
        await sleep(40);
      }
    },
  };
  window.studio = ctx;
  const G = generic(ctx); ctx.generic = G;
  const call = (k, ...a) => (A[k] ? A[k](...a, ctx) : G[k]?.(...a));

  const waitFor = async (ready, limit = cfg.bootMs || 240000, soft = false) => {
    const s0 = S.realNow();
    while (!(await ready())) {
      const scr = document.body?.dataset.screen;
      if (scr === 'error' || scr === 'fail' || scr === 'nogl') throw new Error('game failed to start: ' + (document.body.innerText || '').trim().slice(0, 300));
      if (S.realNow() - s0 > limit) { if (soft) return false; throw new Error(`timed out waiting for ${A.hook || cfg.hook || 'window.__TRAILER__'}${S.errors.length ? ': ' + S.errors[0] : ''}`); }
      await sleep(100);
    }
    return true;
  };
  const hookUp = () => { const t = ctx.T; return isObj(t) && get(t, 'ready') !== false; };
  if (cfg.adapter) {
    const m = await import(cfg.adapter);
    A = m.default || m.adapter || m;
    if (typeof A === 'function') {
      // Factories usually grab the hook straight away, so let it appear first.
      const f = A; A = {};
      if (m.waitForHook !== false) await waitFor(() => hookUp() || !!get(ctx.T, 'error'), typeof m.waitForHook === 'number' ? m.waitForHook : Math.min(cfg.bootMs || 60000, 60000), true);
      A = (await f(ctx)) || {};
    }
  }
  ctx.A = A;
  await waitFor(() => (A.ready ? A.ready(ctx) : hookUp()));

  // ---------------------------------------------------------------- graphics discovery
  let engine, gfx;
  Object.defineProperty(ctx, 'engine', { get() {
    if (engine?.fallingBack && window.__KIT__ && window.__KIT__ !== engine) { engine = undefined; gfx = null; }
    if (engine !== undefined) return engine;
    engine = (A.engine ? A.engine(ctx) : null) || [window.__KIT__, window.__kit__, window.KIT?.engine, window.kit, window.engine].find(isEngine) || [window.__KIT_ENGINE__, ...S.renderers.map(r => r.__kitEngine || r.kitEngine || r.userData?.engine), ...S.scenes.slice(-50).map(r => r.deref()?.userData?.engine)].find(isEngine) || search([ctx.T, ctx.view], isEngine, 4) || null;
    return engine;
  } });
  const mainPass = () => {
    let best = null;
    for (const p of S.passes) if (p.camera?.isPerspectiveCamera && p.scene?.isScene && !p.scene.overrideMaterial && (!best || p.calls > best.calls || (p.calls === best.calls && p.scene.children.length > best.scene.children.length))) best = p;
    return best;
  };
  let lastMain = null;
  const discover = () => {
    const given = (A.graphics || (typeof A.gfx === 'function' ? A.gfx : null))?.(ctx) || {};
    const e = ctx.engine, v = ctx.view, t = ctx.T;
    const mp = mainPass() || lastMain; if (mp) lastMain = mp;
    let host = given.host || null;
    if (!host) for (const o of [v, t, v?.gfx, v?.stage, t?.app]) { host = pick(o, ['R', 'r', 'gfx', 'renderer', 'engine', 'G', 'graphics', 'pipe', 'pipeline'], x => isObj(x) && !isRenderer(x) && !isEngine(x) && typeof x.render === 'function'); if (host) break; }
    const scopes = [host, v, t, v?.gfx, t?.app].filter(Boolean);
    let renderer = given.renderer || e?.renderer || null;
    for (const o of scopes) renderer ||= pick(o, ['r', 'renderer', 'gl', 'webgl', 'three', 'R'], isRenderer);
    renderer ||= mp?.r || S.renderers.find(r => r.domElement?.isConnected) || S.renderers[0] || null;
    let scene = given.scene || e?.scene || null, camera = given.camera || e?.camera || null;
    for (const o of scopes) { scene ||= pick(o, ['scene', 'world', 'sc'], x => x.isScene); camera ||= pick(o, ['cam', 'camera', 'persp'], x => x.isCamera); }
    if (mp && !given.scene && !e && mp.scene !== scene && mp.calls > 3) scene = mp.scene;
    if (mp && !given.camera && !e && mp.camera !== camera && (!camera || mp.calls > 3) && mp.scene === scene) camera = mp.camera;
    scene ||= S.scenes.map(r => r.deref()).filter(Boolean).sort((a, b) => b.children.length - a.children.length)[0] || null;
    let canvas = given.canvas || renderer?.domElement || null;
    if (typeof canvas === 'string') canvas = document.querySelector(canvas);
    if (!canvas || !canvas.isConnected) canvas = S.contexts.map(c => c.gl.canvas).concat(S.webgpu ? [S.webgpu.canvas] : []).filter(c => c?.isConnected).sort((a, b) => b.width * b.height - a.width * a.height)[0] || [...document.querySelectorAll('canvas')].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0] || null;
    return { host, renderer, scene, camera, canvas };
  };
  Object.defineProperty(ctx, 'gfx3d', { get: () => (gfx ||= discover()) });
  ctx.rediscover = () => { gfx = null; if (!engine || A.engine || (window.__KIT__ && window.__KIT__ !== engine && isEngine(window.__KIT__))) engine = undefined; return ctx.gfx3d; };
  const V3 = a => { const c = ctx.gfx3d.camera; const K = c?.position?.constructor || ctx.T?.THREE?.Vector3; return K ? new K(a[0], a[1], a[2]) : { x: a[0], y: a[1], z: a[2] }; };
  ctx.v3 = V3;
  ctx.nativePose = p => { const pos = V3(p.pos), look = V3(p.look); return { pos, look, p: pos, l: look, at: look, target: look, fov: p.fov, roll: C.rad(p.roll || 0), dof: p.dof || 0, focus: p.focus, aperture: p.dof || 0, k: 1e6 }; };
  ctx.applyPose = (cam, p) => {
    cam = cam || ctx.gfx3d.camera; if (!cam) return;
    if (cam.parent && !cam.parent.isScene) { const v = V3(p.pos); cam.parent.updateMatrixWorld(); cam.position.copy(cam.parent.worldToLocal(v)); } else cam.position.set(p.pos[0], p.pos[1], p.pos[2]);
    cam.up.set(0, 1, 0); cam.lookAt(p.look[0], p.look[1], p.look[2]);
    if (p.roll) cam.rotateZ(C.rad(p.roll));
    if (cam.isPerspectiveCamera && p.fov) { cam.fov = p.fov; if (p.focus < 2 && cam.near > 0.05) cam.near = 0.05; }
    if (cam.view?.enabled) cam.clearViewOffset();
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  };
  ctx.pose = () => {
    if (A.pose) return A.pose(ctx);
    const cam = ctx.gfx3d.camera; if (!cam) return null;
    cam.updateMatrixWorld();
    const pos = wpos(cam), f = wdir(cam, 0, 0, -1), v = ctx.view;
    let d = 8; const at = v?.camAt || v?.camLook || v?.camTarget || v?.focus || v?.target;
    if (at?.isVector3) { const k = C.dot(C.sub(C.toArr(at), pos), f); if (k > 0.3 && k < 5000) d = k; }
    return { pos, look: C.add(pos, C.mul(f, d)), fov: cam.fov || 50, roll: 0, focus: d, dof: 0 };
  };

  // ---------------------------------------------------------------- actors
  let actorCache = null;
  ctx.actors = () => {
    if (actorCache) return actorCache;
    const opts = A.rig || {};
    let list = A.actors ? A.actors(ctx) : null;
    list = list ? list.filter(Boolean).map(a => describeRig(a, opts)) : autoActors(ctx.gfx3d.scene, ctx.pose()?.pos, opts, ctx.engine);
    return (actorCache = list);
  };
  ctx.actor = who => C.pickActor(ctx.actors(), who);

  // ---------------------------------------------------------------- stepping
  const note = ev => {
    if (!ev) return;
    const arr = Array.isArray(ev) ? ev : [];
    for (const e of arr) {
      const k = typeof e === 'string' ? e : e?.type || e?.t || e?.name || e?.k;
      if (typeof k !== 'string') continue;
      ctx.events[k] = (ctx.events[k] || 0) + 1;
      if (ctx.log.length < 5000) ctx.log.push({ t: +ctx.gt.toFixed(4), e: k });
    }
  };
  let restoreCam = null;
  let camFn = null, camMode = null, lastPose = null, camErr = null, undo = [];
  const evalCam = dt => { try { actorCache = null; lastPose = camFn(ctx.t, dt); } catch (e) { camErr ||= e; } return lastPose; };
  ctx.step = async (dt, { speed = 1, draw = true } = {}) => {
    if (S.vt !== undefined) S.vt += dt * 1000;
    actorCache = null;
    S.dryDt = dt * speed; restoreCam?.();
    const r = await call('step', dt, { speed, draw });
    if (talkers.length) talk(dt * speed);
    ctx.gt += dt * speed; note(r); actorCache = null;
    return r;
  };
  ctx.skip = async sec => {
    if (!(sec > 0)) return;
    const g0 = ctx.gt;
    if (A.skip || (!A.step && typeof ctx.T?.skip === 'function')) { if (S.vt !== undefined) S.vt += sec * 1000; await call('skip', sec); ctx.gt = g0 + sec; if (talkers.length) talk(sec); }
    else await G.skip(sec);
    actorCache = null;
  };
  const drawFrame = async (dt = 1 / 60, speed = 1) => { S.beginFrame(); const s = S.realNow(); await ctx.step(dt, { speed, draw: true }); return S.realNow() - s; };

  // ---------------------------------------------------------------- camera binding
  function releaseCam() {
    for (const u of undo.splice(0)) try { u(); } catch {}
    if (camMode === 'native') try { call('camera', null); } catch {}
    camFn = null; camMode = null; lastPose = null; camErr = null;
  }
  function forceCam() {
    const { host, camera } = ctx.gfx3d, e = ctx.engine;
    const apply = () => { if (camFn) { const p = evalCam(1 / 60); if (p) ctx.applyPose(ctx.gfx3d.camera, p); } };
    if (e && ownsFrame() && typeof e.add === 'function') { const sys = e.add({ __studio: true, beforeRender: apply }); undo.push(() => e.remove?.(sys)); camMode = 'engine'; return; }
    if (host && typeof host.render === 'function') {
      const r = host.render, own = Object.hasOwn(host, 'render');
      host.render = function (...a) { apply(); return r.apply(this, a); };
      undo.push(() => { if (own) host.render = r; else delete host.render; }); camMode = 'host'; return;
    }
    if (!camera) throw new Error('no camera found to override; implement camera(fn, ctx) in the adapter');
    S.onRender = (r, scene, cam) => { if (cam === ctx.gfx3d.camera) apply(); };
    undo.push(() => { S.onRender = null; }); camMode = 'render';
  }
  async function bindCam(spec, dur) {
    releaseCam();
    if (C.isGameCam(spec)) return;
    if (spec.native !== undefined) { await call('nativeCamera', spec.native); camMode = 'native'; return; }
    const gamePose = ctx.pose();
    // { game: true, follow: true } rides along with the live game camera.
    const live = isObj(spec) && spec.game && spec.follow;
    const env = { dur, aspect: innerWidth / innerHeight, ctx, actor: ctx.actor, names: () => ctx.actors().map(a => a.id), game: () => (live ? (A.gamePose ? A.gamePose(ctx) : ctx.pose()) || gamePose : gamePose),
      clamp: A.clampCamera ? (a, b) => { const r = A.clampCamera(a, b, ctx); return r && C.toArr(r); } : null };
    const f = C.makeCamera(spec, env);
    camFn = t => f(t);
    lastPose = camFn(ctx.t); // surfaces unknown actors now
    const e = ctx.engine;
    let ok = false;
    if (live && !A.gamePose) {
      // Let the game place its camera, then adjust it just before drawing.
      const { host, camera: cam } = ctx.gfx3d;
      if (!cam) throw new Error('no camera found to follow');
      // The game gets its own camera back before each step, so offsets never accumulate.
      const adjust = () => { if (!camFn || restoreCam) return; const p = evalCam(1 / 60); if (!p) return; const s = [cam.position.clone(), cam.quaternion.clone(), cam.fov]; restoreCam = () => { cam.position.copy(s[0]); cam.quaternion.copy(s[1]); if (cam.isPerspectiveCamera) { cam.fov = s[2]; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(true); restoreCam = null; }; ctx.applyPose(cam, p); };
      undo.push(() => restoreCam?.());
      if (e && ownsFrame()) { const sys = e.add({ __studio: true, beforeRender: adjust }); undo.push(() => e.remove?.(sys)); camMode = 'engine'; }
      else if (host && typeof host.render === 'function') { const r = host.render, own = Object.hasOwn(host, 'render'); host.render = function (...a) { adjust(); return r.apply(this, a); }; undo.push(() => { if (own) host.render = r; else delete host.render; }); camMode = 'host'; }
      else { S.onRender = (r, scene, c) => { if (c === cam) adjust(); }; undo.push(() => { S.onRender = null; }); camMode = 'render'; }
      ok = true;
    } else if (A.camera || (!spec.force && A.camStyle !== 'force')) {
      try { ok = (await call('camera', dt => evalCam(dt) || lastPose)) !== false; } catch (err) { if (A.camera) throw err; ok = false; }
    }
    if (ok && !camMode) {
      camMode = 'native';
      if (!A.camera) {
        // Trust but verify: did the game take our pose?
        try { await ctx.step(1 / 60, { draw: !ctx.gfx3d.host && !e }); } catch { ok = false; }
        const now = ctx.pose();
        if (ok && now && ctx.gfx3d.camera && C.dist(now.pos, lastPose.pos) > 0.25) ok = false;
        if (!ok) { try { G.camera(null); } catch {} camErr = null; }
      }
    }
    if (!ok) forceCam();
    if (ctx.view && 'snap' in ctx.view) ctx.view.snap = true;
    if (e?.impl && A.engineFocus !== false && ownsFrame()) {
      // Drive the kit's depth of field and subject metering from the pose.
      const subject = isObj(spec) && (spec.face !== undefined || spec.over || spec.subject);
      let on = false;
      const lens = () => {
        const p = lastPose; if (!p) return;
        // dof 0..1 maps onto the engine's strength, where 1 is its default look.
        if (p.dof > 0 || (p.aperture && spec.dof === undefined)) { e.impl.setFocus?.({ distance: p.focus, strength: Math.min(2, (p.dof || 0.5) * 2), aperture: p.aperture || 2.8 }); on = true; }
        else if (on) { e.impl.setFocus?.(null); on = false; }
        if (subject) e.impl.setSubject?.(V3(p.look));
      };
      const sys = e.add({ __studio: true, beforeRender: lens });
      undo.push(() => { e.remove?.(sys); if (on) e.impl.setFocus?.(null); if (subject) e.impl.setSubject?.(null); });
    }
  }

  // ---------------------------------------------------------------- styles
  const style = (id, css) => { let s = document.getElementById(id); if (!s) { s = document.createElement('style'); s.id = id; document.head.append(s); } s.textContent = css || ''; };
  style('__studio_css', '*,*::before,*::after{caret-color:transparent!important}' + (A.css || ''));

  // ---------------------------------------------------------------- readback
  let scratch = null;
  const scratch2d = (w, h) => { if (!scratch) scratch = document.createElement('canvas'); if (scratch.width !== w || scratch.height !== h) { scratch.width = w; scratch.height = h; } return scratch; };
  // Does the kit engine draw the final frame? Embedded engines do only when they run the post chain.
  const ownsFrame = () => { const e = ctx.engine; if (!e?.impl) return false; if (A.engineCapture !== undefined) return !!A.engineCapture; return !e.embedded || !!(e.impl.mode?.post ?? e.options?.post); };
  const engineCap = () => (ownsFrame() && ctx.engine.impl.capture ? ctx.engine.impl : null);
  const custom = () => A.capture || (engineCap() ? (o => engineCap().capture(o.type, { quality: o.quality, settle: o.settle || 0 })) : null);
  async function toCanvas(r) {
    if (r instanceof HTMLCanvasElement || (window.OffscreenCanvas && r instanceof OffscreenCanvas)) return r;
    if (r?.data && r.width) {
      const c = scratch2d(r.width, r.height), d = r.data instanceof Uint8ClampedArray ? r.data : new Uint8ClampedArray(r.data.buffer, r.data.byteOffset, r.width * r.height * 4);
      c.getContext('2d').putImageData(new ImageData(d, r.width, r.height), 0, 0); return c;
    }
    const blob = typeof r === 'string' ? await (await S.realFetch(r)).blob() : r;
    const img = await createImageBitmap(blob), c = scratch2d(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0); img.close(); return c;
  }
  // Games often probe a throwaway context and release it, so only the live one counts.
  const liveGL = () => { const c = ctx.gfx3d.canvas; return S.contexts.find(x => x.gl.canvas === c)?.gl || null; };
  const lost = () => !!liveGL()?.isContextLost() || !!ctx.engine?.impl?.contextLost || !!ctx.engine?.fallingBack;
  const sync = () => { const gl = liveGL(); if (gl && !gl.isContextLost()) { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } };
  // Must be called in the same task as the draw for canvases without preserveDrawingBuffer.
  async function grab({ type = 'image/jpeg', quality = 0.92, converge = 0 } = {}) {
    const cu = custom();
    if (cu) {
      // Reuse the frame already drawn when nothing more has to converge.
      if (!converge && !A.capture && engineCap()?.readPixels && ctx.engine.fixedStep) { const r = await engineCap().readPixels({ settle: 0 }); if (r?.data) return (await toCanvas(r)).toDataURL(type, quality); }
      const r = await cu({ type, quality, settle: converge }, ctx);
      if (typeof r === 'string' && r.startsWith('data:' + type)) return r;
      if (r instanceof Blob && r.type === type) return `data:${type};base64,` + b64(new Uint8Array(await r.arrayBuffer()));
      return (await toCanvas(r)).toDataURL(type, quality);
    }
    const c = ctx.gfx3d.canvas; if (!c) throw new Error('no canvas to capture');
    return c.toDataURL(type, quality);
  }
  // Raw RGBA, top row first.
  let rawBuf = null;
  async function grabRaw() {
    const cu = custom();
    if (cu) {
      const im = !A.capture && engineCap();
      if (im?.readPixels) { const r = await im.readPixels({ settle: 0 }); if (r?.data && r.width) return { width: r.width, height: r.height, data: new Uint8Array(r.data.buffer, r.data.byteOffset, r.width * r.height * 4) }; }
      const r = await cu({ type: A.capture ? 'raw' : 'image/png', quality: 1, settle: 0 }, ctx);
      if (r?.data && r.width) return { width: r.width, height: r.height, data: new Uint8Array(r.data.buffer, r.data.byteOffset, r.width * r.height * 4) };
      const c = await toCanvas(r), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      return { width: c.width, height: c.height, data: new Uint8Array(d.buffer) };
    }
    const c = ctx.gfx3d.canvas, w = c.width, h = c.height, glc = S.contexts.find(x => x.gl.canvas === c)?.gl;
    if (!rawBuf || rawBuf.length !== w * h * 4) rawBuf = new Uint8Array(w * h * 4);
    if (glc && glc instanceof WebGL2RenderingContext) {
      const fb = glc.getParameter(glc.READ_FRAMEBUFFER_BINDING), pb = glc.getParameter(glc.PIXEL_PACK_BUFFER_BINDING), al = glc.getParameter(glc.PACK_ALIGNMENT), rl = glc.getParameter(glc.PACK_ROW_LENGTH);
      glc.bindFramebuffer(glc.READ_FRAMEBUFFER, null); if (pb) glc.bindBuffer(glc.PIXEL_PACK_BUFFER, null);
      if (al !== 4) glc.pixelStorei(glc.PACK_ALIGNMENT, 4); if (rl) glc.pixelStorei(glc.PACK_ROW_LENGTH, 0);
      glc.readPixels(0, 0, w, h, glc.RGBA, glc.UNSIGNED_BYTE, rawBuf);
      if (al !== 4) glc.pixelStorei(glc.PACK_ALIGNMENT, al); if (rl) glc.pixelStorei(glc.PACK_ROW_LENGTH, rl);
      if (pb) glc.bindBuffer(glc.PIXEL_PACK_BUFFER, pb); glc.bindFramebuffer(glc.READ_FRAMEBUFFER, fb);
      return { width: w, height: h, data: rawBuf, flip: true };
    }
    const s = scratch2d(w, h), x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0);
    return { width: w, height: h, data: new Uint8Array(x.getImageData(0, 0, w, h).data.buffer) };
  }
  // Is anything besides the main canvas visibly drawn over the page?
  const tag = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '');
  function overlays() {
    const c = ctx.gfx3d.canvas; if (!c) return 'no canvas';
    const r = c.getBoundingClientRect();
    if (Math.abs(r.width - innerWidth) > 2 || Math.abs(r.height - innerHeight) > 2) return 'canvas does not fill the page';
    for (const el of document.body.querySelectorAll('*')) {
      if (el === c || el.contains(c) || /^(SCRIPT|STYLE|LINK|META|TEMPLATE|NOSCRIPT)$/.test(el.tagName)) continue;
      const b = el.getBoundingClientRect(); if (b.width < 2 || b.height < 2 || b.right <= 0 || b.bottom <= 0 || b.left >= innerWidth || b.top >= innerHeight) continue;
      if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true })) continue;
      if (el instanceof HTMLCanvasElement) {
        if (!el.width || !el.height) continue;
        if (el.__studioSeen === undefined) continue;
        if (el.__studioSeen === '2d') { try { const d = el.getContext('2d').getImageData(0, 0, el.width, el.height).data; let any = false; for (let i = 3; i < d.length; i += 4 * 7) if (d[i]) { any = true; break; } if (!any) continue; } catch {} }
        return tag(el);
      }
      const cs = getComputedStyle(el);
      const paints = cs.backgroundImage !== 'none' || !/rgba\(.*, 0\)|transparent/.test(cs.backgroundColor) || cs.boxShadow !== 'none' || (cs.backdropFilter && cs.backdropFilter !== 'none') || parseFloat(cs.borderTopWidth) > 0 || /^(IMG|svg|VIDEO|INPUT|BUTTON)$/.test(el.tagName) || [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (paints) return tag(el);
      for (const ps of ['::before', '::after']) { const p = getComputedStyle(el, ps); if (p.content !== 'none' && p.content !== 'normal' && (p.backgroundImage !== 'none' || !/rgba\(.*, 0\)|transparent/.test(p.backgroundColor))) return tag(el) + ps; }
    }
    return false;
  }

  // ---------------------------------------------------------------- stats
  const alias = (o, ...ks) => { for (const k of ks) { const v = k.split('.').reduce((x, y) => x?.[y], o); if (typeof v === 'number' && Number.isFinite(v)) return v; } return undefined; };
  function stats() {
    const m = S.memory(), out = { calls: S.frame.calls, tris: Math.round(S.frame.tris), texMB: +m.texMB.toFixed(1), targetMB: +m.targetMB.toFixed(1), textures: m.textures };
    const main = mainPass();
    if (main && main.calls) { out.mainCalls = main.calls; out.mainTris = Math.round(main.tris); out.passes = S.passes.length; }
    const r = ctx.gfx3d.renderer, info = r?.info;
    if (info) {
      if (!out.calls) { out.calls = info.render?.drawCalls ?? info.render?.calls ?? 0; out.tris = info.render?.triangles ?? 0; }
      if (info.programs) out.programs = info.programs.length;
      if (info.memory?.geometries !== undefined) out.geometries = info.memory.geometries;
    }
    const c = ctx.gfx3d.canvas; if (c) out.buffer = [c.width, c.height];
    if (performance.memory) out.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576);
    let es = null; try { es = ctx.engine?.impl?.stats?.(); } catch {}
    if (es) {
      const calls = alias(es, 'calls', 'drawCalls', 'draws', 'render.calls'), tris = alias(es, 'tris', 'triangles', 'render.triangles', 'render.tris');
      let tex = alias(es, 'texMB', 'textureMB', 'texturesMB', 'mem.texMB', 'memory.texMB');
      const tb = alias(es, 'texBytes', 'textureBytes', 'texturesBytes', 'mem.tex', 'memory.textures', 'bytes.tex'); if (tex === undefined && tb > 4096) tex = tb / 1048576;
      if (ownsFrame()) {
        // The gl engine counts its main pass only; what was measured at the API covers every pass.
        if (calls && !S.frame.calls) { out.calls = calls + (es.shadowCalls || 0); out.tris = tris || 0; }
        const mp = S.passes.filter(p => p.camera === ctx.engine.camera && p.scene === ctx.engine.scene).sort((a, b) => b.calls - a.calls)[0];
        if (mp?.calls) { out.mainCalls = mp.calls; out.mainTris = Math.round(mp.tris); } else if (calls) { out.mainCalls = calls; out.mainTris = tris; }
        if (out.passes >= 256) delete out.passes;
        for (const k of ['shadowCalls', 'targetMB', 'geoMB', 'lights', 'exposure']) if (typeof es[k] === 'number') out[k] = +es[k].toFixed(2);
      }
      if (tex && ownsFrame()) out.texMB = +tex.toFixed(1);
      out.engine = plain(es);
    }
    if (A.stats) try { const x = A.stats(ctx) || {}; for (const [k, v] of Object.entries(x)) if (v !== undefined && !(k === 'frameMs' || k === 'fps')) out[k] = v; } catch (e) { ctx.warn('stats(): ' + e.message); }
    return out;
  }

  // ---------------------------------------------------------------- shots
  let actions = [], fired = new Set(), speedFn = () => 1, eachFn = null, cueBase = 0, cueList = [], clip = null, drains;
  const untilFn = u => {
    if (!u) return null;
    if (typeof u === 'function') return { test: () => u(ctx, ctx.g, ctx.T), max: 60 };
    if (typeof u === 'string') u = { expr: u };
    const max = u.max ?? 60;
    if (u.event) { const n = u.count || 1, names = [].concat(u.event); return { max, soft: u.soft, test: () => names.reduce((s, k) => s + (ctx.events[k] || 0), 0) >= n, events: true }; }
    if (u.fn) return { max, soft: u.soft, test: () => u.fn(ctx, ctx.g, ctx.T) };
    const f = new Function('ctx', 'g', 'T', 'ev', 's', `return (${u.expr || u.when});`);
    return { max, soft: u.soft, test: () => f(ctx, ctx.g, ctx.T, ctx.events, call('state') || {}) };
  };
  async function act(a) {
    const f = typeof a.do === 'function' ? a.do : A.actions?.[a.do];
    if (f) return typeof a.do === 'function' ? f(ctx, a.args || {}) : f(a.args ?? {}, ctx);
    if (a.do === 'say') {
      const { delay = 0, env, who, ...line } = isObj(a.args) ? a.args : { id: a.args };
      const q = line.line ?? (line.file || line.text ? line : line.id);
      if (A.say) { try { return await A.say(q, { ...line, who, delay, env }, ctx); } catch (e) { if (!ctx.engine?.services?.face) { ctx.warn('say: ' + e.message); return; } } }
      return kitSay({ ...line, id: line.id ?? line.line }, { delay, env, who });
    }
    if (a.do === 'call') { const [name, ...args] = [].concat(a.args); return ctx.T[name](...args); }
    if (typeof ctx.T?.[a.do] === 'function') return ctx.T[a.do](...(Array.isArray(a.args) ? a.args : a.args === undefined ? [] : [a.args]));
    throw new Error(`unknown action "${a.do}"`);
  }
  // Lip sync through the kit's face module when the adapter has no say().
  let talkers = [];
  function kitSay(line, { delay, env, who }) {
    const face = ctx.engine?.services?.face; if (!face) return;
    const a = ctx.actor(who ?? line.speaker) || (who === undefined ? null : ctx.actor('speaker'));
    const f = a?.figure || a?.root?.userData?.figure; if (!f) { ctx.warn(`say: no figure for "${who ?? line.speaker}"`); return; }
    const p = f.performer || face.performer?.(f); if (!p?.sync) return;
    const dur = line.duration || (env ? env.length / 50 : 2), k = { p, id: line.id ?? 'line', t: -delay, dur, opts: { text: line.text, duration: dur, direction: line.direction } };
    if (env?.length && !face.has?.(k.id)) k.opts.audio = () => env[Math.max(0, Math.floor(k.t * 50))] || 0;
    talkers.push(k); return dur;
  }
  function talk(dt) {
    for (const k of talkers) { k.t += dt; try { if (k.t > k.dur) k.p.sync(null); else if (k.t >= 0) k.p.sync(k.id, k.t, k.opts); } catch (e) { ctx.warn('say: ' + e.message); k.t = Infinity; } }
    talkers = talkers.filter(k => k.t <= k.dur);
  }
  let armed = new Map(), evBase = {};
  const fire = async t => {
    for (let i = 0; i < actions.length; i++) {
      if (fired.has(i)) continue;
      const a = actions[i];
      let at = a.t || 0;
      if (a.on !== undefined || a.when !== undefined) {
        // Event trigger: { on: 'hit' | ['hit', 'parry'], count, after, delay } or { when: 'g.hp < 50' }.
        if (!armed.has(i)) {
          if (t < (a.after || 0) - 1e-6) continue;
          let hit = false;
          if (a.on !== undefined) hit = [].concat(a.on).reduce((s, k) => s + (ctx.events[k] || 0) - (evBase[k] || 0), 0) >= (a.count || 1);
          else { try { a._w ||= untilFn(a.when); hit = !!a._w.test(); } catch {} }
          if (!hit) continue;
          armed.set(i, t + (a.delay || 0));
        }
        at = armed.get(i);
      }
      if (at <= t + 1e-6) { fired.add(i); await act(a); }
    }
  };
  // Some hooks return the whole log each time, others empty it.
  const drainCues = () => {
    let all; try { all = call('cues') || []; } catch { all = []; }
    if (!Array.isArray(all)) return [];
    if (drains === undefined) drains = A.drainCues ?? (!A.cues && /splice\(0\)|length\s*=\s*0|=\s*\[\]/.test(String(ctx.T?.cues || '')));
    if (drains) return all.slice();
    if (all.length < cueBase) cueBase = 0;
    const fresh = all.slice(cueBase); cueBase = all.length; return fresh;
  };

  async function open(packed, o = {}) {
    const shot = unpack(packed);
    releaseCam();
    Object.assign(ctx, { shot, attempt: o.attempt || 0, t: 0, gt: 0, events: {}, log: [], mem: {}, warnings: [], width: innerWidth, height: innerHeight });
    actorCache = null; fired = new Set(); armed = new Map(); evBase = {}; cueList = []; clip = null; cueBase = 0;
    for (const k of talkers) try { k.p.sync(null); } catch {}
    talkers = [];
    const css = (shot.css || '') + [].concat(shot.hide || []).map(s => `${s}{display:none!important}`).join('');
    style('__studio_shot', css);
    const seed = typeof shot.seed === 'number' ? shot.seed : [...String(shot.seed ?? 7)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
    S.seed(seed);
    const t0 = S.realNow();
    if (o.savings?.length && ctx.saved === undefined) ctx.saved = await savings(o.savings);
    S.sites = A.stableRandom !== false;
    let loaded;
    try { loaded = await call('load', shot); } finally { S.sites = false; }
    if (A.stableRandom !== false) S.reseed(seed * 7919 + 1);
    ctx.rediscover();
    if (A.hud) await A.hud(!!shot.hud, ctx); else if (!A.load) G.hud(!!shot.hud);
    await ctx.idle(o.quiet ?? 120, o.idleMax ?? 60000);
    if (A.settle) await A.settle(ctx);
    if (typeof ctx.T?.settle === 'function' && !A.settle) await ctx.T.settle();
    // One step so lazily built actors and the game camera exist.
    const known = ctx.gfx3d.camera && (ctx.gfx3d.host || ctx.engine || A.step);
    if (known) await ctx.step(1 / 60, { draw: false }); else await drawFrame();
    ctx.rediscover();
    if (A.after) await A.after(shot, ctx);
    const loadMs = S.realNow() - t0;
    ctx.events = {}; ctx.log = [];
    let advanced = 0;
    const U = untilFn(shot.until);
    const before = isObj(shot.until) ? +(shot.until.before ?? shot.until.lead ?? 0) : 0;
    if (U && o.advance !== undefined) { for (let i = 0, n = Math.round(o.advance * 60); i < n; i++) await ctx.step(1 / 60, { draw: false }); advanced = o.advance; }
    else if (U) {
      const h = before ? 1 / 60 : U.events || shot.untilStep ? shot.untilStep || 1 / 30 : 0.1; let hit = false;
      const after = isObj(shot.until) ? +shot.until.after || 0 : 0; let opened = !after;
      while (advanced < U.max + after) {
        if (!opened && advanced >= after) { opened = true; ctx.events = {}; }
        if (opened) try { hit = !!U.test(); } catch { hit = false; }
        if (hit) break;
        if (before || U.events || shot.untilStep) await ctx.step(h, { draw: false }); else await ctx.skip(h);
        advanced += h;
        if (Math.round(advanced / h) % 200 === 0) await sleep(0);
      }
      if (!hit) { if (U.soft) ctx.warn(`until not met in ${U.max}s`); else throw Object.assign(new Error(`until condition not met within ${U.max}s; events seen: ${Object.keys(ctx.events).join(', ') || 'none'}`), { fatal: true }); }
      // Start ahead of the moment: find it, then load again and stop short.
      if (hit && before > 0) return open(packed, { ...o, advance: Math.max(0, advanced - before) });
    }
    if (shot.setup) await shot.setup(ctx, ctx.g, ctx.T);
    actions = [...(shot.actions || []), ...(o.actions || []).map(unpack)];
    const pre = shot.pre || 0; // seconds of lead-in before t=0
    if (shot.at) await ctx.skip(shot.at);
    await ctx.idle(60, o.idleMax ?? 60000);
    if (A.settle) await A.settle(ctx);
    const eng = ctx.engine;
    if (eng && !eng.fixedStep && ownsFrame() && A.fixedStep !== false) {
      // Without fixedStep the engine meters asynchronously and may scale resolution down.
      eng.fixedStep = true; eng.resize?.(eng.width, eng.height, eng.dpr);
      ctx.warn('engine was created without fixedStep; pass fixedStep: true to createEngine under ?trailer=1');
    }
    if (eng?.impl?.prepare && A.prepare !== false) await eng.impl.prepare();
    if (eng && shot.env && !A.ownsLook) eng.setEnvironment?.(shot.env);
    if (eng && shot.look) eng.impl?.setLook?.(shot.look);
    if (eng?.post && shot.exposure !== undefined) eng.post.exposure = shot.exposure; else if (eng?.post && ctx._exposed) eng.post.exposure = 0;
    ctx._exposed = shot.exposure !== undefined;
    eachFn = shot.each || null;
    const dur = o.dur || shot.dur || shot.motion?.dur || 3;
    speedFn = C.makeSpeed(shot.speed, dur);
    ctx.t = -pre;
    // Whoever is about to speak takes the floor before the camera picks its subject.
    if (!pre) for (let i = 0; i < actions.length; i++) if (actions[i].do === 'say' && !(actions[i].t > 0) && actions[i].on === undefined) { fired.add(i); await act(actions[i]); }
    if (fired.size) await ctx.step(1 / 60, { draw: false });
    await bindCam(shot.cam, dur);
    if (pre) for (let i = 0; i < Math.round(pre * 60); i++) { await tick(1 / 60, false); }
    ctx.t = 0; evBase = { ...ctx.events };
    await fire(0);
    if (eachFn) await eachFn(ctx, 0, 0);
    if (eng?.impl?.cut) {
      // Land the camera first so level of detail and culling follow it.
      if (camFn) { if (camMode === 'engine') ctx.applyPose(eng.camera, lastPose); await ctx.step(1 / 60, { draw: false }); }
      eng.impl.cut();
    }
    drainCues();
    ctx.gt0 = ctx.gt;
    return { loadMs: Math.round(loadMs), advanced: +advanced.toFixed(2), loaded: plain(loaded), camMode };
  }
  async function tick(dt, draw) {
    await fire(ctx.t);
    if (eachFn) await eachFn(ctx, ctx.t, dt);
    const k = ctx.t < 0 ? 1 : speedFn(ctx.t + dt / 2);
    let ms = 0;
    // A frozen moment still needs a frame.
    if (draw) ms = await drawFrame(dt, k); else await ctx.step(dt, { speed: k, draw: false });
    ctx.t += dt;
    if (camErr) throw camErr;
    return ms;
  }
  // Frames drawn before a still so temporal antialiasing, exposure and history effects converge.
  const temporal = () => { const im = engineCap(); if (!im) return false; const F = im.features; if (!F) return true; return /taa|traa|tsr|taau/i.test(String(F.aa)) || F.aa === true || !!F.taau; };
  const defaultSettle = () => { if (A.settleFrames !== undefined) return A.settleFrames; if (temporal()) return 12; const F = engineCap()?.features; return F ? (F.ao || F.ssr ? 2 : 1) : 2; };
  // Redraws the current moment without advancing the game.
  async function hold(n) {
    const im = engineCap();
    if (A.redraw && !im) { for (let i = 0; i < n; i++) await A.redraw(ctx); return; }
    if (im?.readPixels) { await im.readPixels({ settle: n }); return; }
    if (im) { await im.capture('image/jpeg', { quality: 0.1, settle: n }); return; }
    const keep = ctx.t;
    for (let i = 0; i < n; i++) { await drawFrame(1 / 60, 0); ctx.t = keep; }
  }

  // Renders the still for the open shot.
  async function still(o = {}) {
    const im = !A.capture && engineCap();
    const asked = o.settle ?? ctx.shot.settle ?? o.listSettle;
    let n = Math.max(im ? 0 : 1, Math.round(asked ?? defaultSettle()));
    // Lists written for a game's old renderer often say settle: 1. On a temporal engine that would
    // switch antialiasing off, so only --settle, settleFrames or an explicit 0 go below 3 there.
    if (im && o.settle === undefined && asked > 0 && asked < 3 && temporal() && A.settleFrames === undefined) n = defaultSettle();
    // Ordinary frames let lazily created things and the camera land.
    const lead = im ? 1 : Math.min(n, 2);
    for (let i = 0; i < lead - 1; i++) { const keep = ctx.t; await tick(1 / 60, true); ctx.t = keep; if (S.pending > 0) await ctx.idle(100, 30000); }
    await ctx.idle(30, 20000); sync();
    const keep = ctx.t; let ms = await tick(1 / 60, true); ctx.t = keep;
    if (lost()) throw new Error('graphics context lost');
    const mode = grabMode(o.grab), extra = im ? n : n - lead, frame = { ...S.frame }, passes = S.passes;
    let data = null;
    const s = S.realNow();
    if (mode === 'canvas') {
      if (extra > 0 && !im) await hold(extra);
      if (im && extra > 0) { sync(); ms += S.realNow() - s; }
      data = await grab({ ...o, converge: im ? extra : 0 });
      if (!extra) ms += S.realNow() - s;
    } else { sync(); ms += S.realNow() - s; if (extra > 0) await hold(extra); }
    Object.assign(S.frame, frame); S.passes = passes;
    if (lost()) throw new Error('graphics context lost');
    return { mode, data, frameMs: Math.round(ms), settled: n, ...report() };
  }
  function grabMode(want) {
    want = want || ctx.shot?.grab || A.grab || 'auto';
    if (want !== 'auto') return want;
    // With the HUD up the page has to be photographed, unless only readback works.
    if (custom()) return ctx.shot?.hud && !A.capture ? 'page' : 'canvas';
    if (ctx.shot?.hud) return 'page';
    return overlays() ? 'page' : 'canvas';
  }
  function report() {
    const p = lastPose || ctx.pose();
    let state = null; try { state = plain(call('state')); } catch {}
    return { stats: stats(), cam: p && plain({ pos: p.pos, look: p.look, fov: p.fov }), state, warnings: [...ctx.warnings], backend: ctx.engine?.backend || (S.webgpu ? 'gpu' : 'gl'), camMode };
  }

  // ---------------------------------------------------------------- clips
  // Frames are produced in order; `from` fast-forwards deterministically.
  async function beginClip(o) {
    const fps = o.fps || 60, n = o.frames;
    clip = { fps, n, i: 0, o, cues: [], warm: o.warm ?? (temporal() ? 8 : 0) };
    clip.mode = grabMode(o.grab);
    // Let temporal effects converge on the first framing.
    if (!(o.from > 0)) await warmUp(clip.warm);
    ctx.t = 0;
    return { mode: clip.mode, temporal: temporal() };
  }
  async function warmUp(n) {
    if (!n) return;
    const im = engineCap();
    if (im) { im.cut?.(); ctx.engine.render(0); await hold(n); }
    else for (let i = 0; i < n; i++) { if (A.redraw) await A.redraw(ctx); else { const keep = ctx.t; await drawFrame(1 / 60, 1e-4); ctx.t = keep; } }
  }
  const collect = () => {
    for (const c of drainCues()) {
      if (!c || typeof c !== 'object') continue;
      const voice = c.voice ?? c.say ?? (c.clip !== undefined && c.dur !== undefined ? c.clip : undefined);
      const str = [c.name, c.n, c.sfx, c.cue, c.sound, c.s, c.id, c.k, c.type].find(v => typeof v === 'string');
      const gain = [c.gain, c.v, c.vol, c.volume, c.g].find(v => typeof v === 'number');
      const { t, ...rest } = c;
      cueList.push({ ...plain(rest), name: str ?? (voice !== undefined ? 'voice' : 'cue'), gain: gain ?? 1, ...(voice !== undefined && c.voice === undefined ? { voice } : {}), t: +(Math.max(0, clip ? clip.i : 0) / (clip?.fps || 60)).toFixed(4) });
    }
  };
  // Advance to frame i and draw it. Frames in between are stepped without drawing,
  // except `lead` frames before i so history-dependent effects are warm.
  async function skipTo(i, lead = 0, stepFps) {
    const dt = 1 / clip.fps;
    const sub = stepFps && stepFps < clip.fps ? Math.max(1, Math.round(clip.fps / stepFps)) : 1;
    while (clip.i < i) {
      const left = i - clip.i, k = left > lead ? Math.min(sub, left - lead) : 1;
      if (left === lead && clip.warm && clip.o.from > 0 && !clip.warmed) { clip.warmed = true; await warmUp(clip.warm); }
      await tick(dt * k, left <= lead);
      collect(); clip.i += k;
    }
    if (clip.o.from > 0 && !clip.warmed) { clip.warmed = true; if (clip.i > 0) await warmUp(clip.warm); }
  }
  async function frameAt(i, { lead = 0, stepFps } = {}) {
    await skipTo(i, lead, stepFps);
    const ms = await tick(1 / clip.fps, true);
    collect(); clip.i++;
    if (lost()) throw new Error('graphics context lost');
    return ms;
  }
  // Runs the clip without drawing, to learn its cues and events.
  async function clipDry(to) { await skipTo(to, 0); return endClip(); }
  async function clipStill(i, o = {}) { const ms = await frameAt(i, o); if (o.converge && engineCap() && !A.capture) await hold(o.converge); return { ms, data: clip.mode === 'canvas' ? await grab({ ...o, converge: 0 }) : null }; }
  // Streams frames [from, to) to a sink on the node side.
  async function clipRun({ from, to, sink, lead = 0, format = 'raw', quality = 0.95, blur = 0, shutter = 0.5, stepFps, every = 1 }) {
    let renderMs = 0, sendMs = 0, inflight = null, acc = null, out = null;
    const send = async (body, headers) => { if (inflight) await inflight; inflight = S.realFetch(sink, { method: 'POST', body, headers }).then(r => { if (!r.ok) return r.text().then(t => { throw new Error('sink: ' + t); }); }); inflight.catch(() => {}); };
    await skipTo(from, lead, stepFps);
    const dt = 1 / clip.fps;
    for (let i = from; i < to; i += every) {
      const s0 = S.realNow();
      if (blur > 1) {
        // Accumulate sub-frames over the open part of the shutter.
        const open = dt * shutter, h = open / blur; let fr;
        for (let b = 0; b < blur; b++) {
          await tick(h, true); fr = await grabRaw();
          if (!acc) { acc = new Uint16Array(fr.data.length); out = new Uint8Array(fr.data.length); } if (!b) acc.fill(0);
          for (let j = 0; j < acc.length; j++) acc[j] += fr.data[j];
        }
        if (dt - open > 1e-6) await tick(dt - open, false);
        collect(); clip.i++;
        const o2 = out.slice(); for (let j = 0; j < acc.length; j++) o2[j] = (acc[j] / blur + 0.5) | 0;
        const s1 = S.realNow(); renderMs += s1 - s0;
        await send(o2, { 'x-w': fr.width, 'x-h': fr.height, 'x-flip': fr.flip ? '1' : '0', 'x-i': i }); sendMs += S.realNow() - s1;
        continue;
      }
      await frameAt(i, { lead, stepFps });
      if (format === 'raw') {
        const fr = await grabRaw(); const s1 = S.realNow(); renderMs += s1 - s0;
        const body = fr.data === rawBuf ? fr.data.slice() : fr.data;
        await send(body, { 'x-w': fr.width, 'x-h': fr.height, 'x-flip': fr.flip ? '1' : '0', 'x-i': i }); sendMs += S.realNow() - s1;
      } else {
        const im = !A.capture && engineCap();
        const c = im?.readPixels ? await toCanvas(await im.readPixels({ settle: 0 })) : custom() ? await toCanvas(await custom()({ type: 'image/jpeg', quality, settle: 0 }, ctx)) : ctx.gfx3d.canvas;
        const url = c.toDataURL('image/jpeg', quality); const s1 = S.realNow(); renderMs += s1 - s0;
        await send(unb64(url.slice(url.indexOf(',') + 1)), { 'x-i': i, 'x-jpeg': '1' }); sendMs += S.realNow() - s1;
      }
    }
    if (inflight) await inflight;
    return { renderMs, sendMs };
  }
  const endClip = () => ({ cues: cueList, events: ctx.log.filter(e => e.t >= ctx.gt0).map(e => ({ e: e.e, g: +(e.t - ctx.gt0).toFixed(4) })), saved: ctx.saved, ...report() });

  // ---------------------------------------------------------------- audio
  // What the hook offers when the adapter says nothing.
  const hookAudio = () => {
    const t = ctx.T || {}, f = k => (typeof t[k] === 'function' ? t[k] : null), src = k => String(f(k) || ''), names = k => (f(k) ? argNames(f(k)).map(s => s.split('=')[0].trim()) : []);
    const o = {};
    if (f('mix') && names('mix').length >= 2) o.sfx = (cues, sec) => { const third = argNames(t.mix)[2] || ''; return third.startsWith('{') ? t.mix(cues, sec, { music: 0, voice: 0 }) : t.mix(cues, sec); };
    else if (f('audio')) {
      const first = names('audio')[0] || '';
      if (/^(sec|dur|len)/.test(first)) o.sfx = (cues, sec) => t.audio(sec, cues);
      else {
        const arrMusic = /music\s*[:=]\s*\[/.test(src('audio'));
        o.sfx = (cues, sec) => t.audio({ sec, seconds: sec, dur: sec, rate: 48000, cues, music: arrMusic ? [] : 0, score: arrMusic ? 0 : null, voices: [], voice: 0 });
        if (/moods/.test(src('audio'))) {
          o.music = (id, sec = 32) => t.audio({ sec, moods: [[0, id]], cues: [], music: 0.8, sfx: 0, voices: [], voice: 0 });
          if (isObj(t.MOODS)) o.tracks = () => Object.entries(t.MOODS).map(([id, m]) => ({ id, bpm: m?.bpm }));
          o.musicDef = { channels: 2, rate: 48000 };
        }
      }
    } else if (f('sfx')) {
      if (/^(list|cues|events|items)/.test(names('sfx')[0] || '')) o.sfx = (cues, sec) => t.sfx(cues, sec);
      else { o.one = name => t.sfx(name); o.oneDef = { channels: /OfflineAudioContext\(2/.test(src('sfx')) ? 2 : 1, rate: 44100 }; }
    }
    if (f('music')) {
      const first = names('music')[0] || '';
      if (/^(parts|list|cues)/.test(first)) { o.music = (id, sec = 32) => t.music([[sec, id, 1]]); o.musicDef = { channels: 2, rate: 44100 }; }
      else if (names('music').length <= 1 || !/desc/.test(first)) { o.music = (id, sec) => (names('music').length > 1 ? t.music(id, sec) : t.music(id)); o.musicDef = { channels: 1, rate: 44100 }; }
    }
    if (f('voice') && names('voice').length === 1) o.voice = q => t.voice(isObj(q) ? q.id ?? q.line ?? q.text : q);
    return o;
  };
  async function audio(kind, args, sink) {
    const au = A.audio || {}, H = hookAudio(); let r, def = { channels: kind === 'sfx' ? 2 : 1, rate: 48000 };
    if (au[kind]) r = await au[kind](...args, ctx);
    else if (kind === 'sfx') {
      const [cues, sec] = args, raw = cues.map(c => ({ ...c, n: c.n ?? c.name, v: c.v ?? c.gain, g: c.g ?? c.gain }));
      if (H.sfx) r = await H.sfx(raw, sec);
      else return H.one ? { each: true } : null;
    } else if (kind === 'one' && H.one) { r = await H.one(args[0]); def = H.oneDef; }
    else if (kind === 'music' && H.music) { r = await H.music(args[0], args[1]); def = H.musicDef; }
    else if ((kind === 'tracks' || kind === 'voice') && H[kind]) { try { r = await H[kind](args[0]); } catch { return null; } }
    else return null;
    if (kind === 'lines' || kind === 'tracks') return plain(r);
    if (typeof Blob !== 'undefined' && r instanceof Blob) r = await r.arrayBuffer();
    let a;
    try { a = toAudio(r, def); } catch (e) { if (au[kind]) throw e; return null; }
    if (!a) return null;
    const { pcm, bytes, ...meta } = a;
    if (pcm || bytes) await S.realFetch(sink, { method: 'POST', body: pcm || bytes });
    return { ...plain(meta), kind: pcm ? 'pcm' : bytes ? 'bytes' : 'file' };
  }
  const hasAudio = () => { const H = hookAudio(), o = Object.fromEntries(Object.keys(A.audio || {}).map(k => [k, true])); for (const k of ['sfx', 'music', 'tracks', 'voice']) if (H[k] || (k === 'sfx' && H.one)) o[k] = true; o.own = Object.keys(A.audio || {}); o.say = !!A.say || !!ctx.engine?.services?.face; return o; };

  // ---------------------------------------------------------------- savings for offline frames
  const applied = [];
  async function savings(names) {
    const table = { ...builtinSavings(), ...(A.savings || {}) }, done = [];
    const want = names.includes('auto') ? [...Object.keys(table).filter(k => table[k].default), ...names.filter(n => n !== 'auto')] : names;
    for (const n of want) {
      const s = table[n] || (n.startsWith('off:') ? featureSaving({ [n.slice(4)]: false }) : n.includes('=') && n.startsWith('f:') ? featureSaving({ [n.slice(2).split('=')[0]]: +n.split('=')[1] }) : null);
      if (!s) { ctx.warn(`unknown saving ${n}`); continue; }
      const u = await s.apply(ctx); if (u === false) continue; applied.push(u); done.push(n);
    }
    return done;
  }
  // Scales or disables kit engine features.
  function featureSaving(f, about = '') {
    return { about, apply() {
      const im = engineCap(); if (!im?.setFeatures || !im.features) return false;
      const F = im.features, next = {}, back = {};
      for (let [k, v] of Object.entries(typeof f === 'function' ? f(F) : f)) {
        if (k in F && (v === F[k] || (!F[k] && v !== true))) continue;
        next[k] = v; if (k in F) back[k] = F[k];
      }
      if (!Object.keys(next).length) return false;
      im.setFeatures(next);
      return () => im.setFeatures(back);
    } };
  }
  function builtinSavings() {
    const r = () => ctx.gfx3d.renderer, half = (v, lo) => Math.max(lo, Math.round(v / 2));
    if (engineCap()?.setFeatures) return {
      'fewer-taps': featureSaving(F => ({ taps: half(F.taps, 4) }), 'half the shadow filter taps'),
      'lean-ao': featureSaving(F => ({ ao: half(F.ao, 6), contact: half(F.contact, 8) }), 'half the ambient occlusion and contact shadow samples'),
      'lean-vol': featureSaving(F => ({ vol: half(F.vol, 12) }), 'half the volumetric steps'),
      'lean-ssr': featureSaving(F => ({ ssr: half(F.ssr, 8) }), 'half the screen-space reflection steps'),
      'lean-dof': featureSaving(F => ({ dof: half(F.dof, 16) }), 'half the depth of field samples'),
      'no-mblur': featureSaving({ mblur: 0 }, 'no post motion blur'),
    };
    return {
      'shadow-half-rate': { about: 'redraw shadow maps every other frame', apply() {
        const sm = r()?.shadowMap; if (!sm?.enabled) return false;
        const was = sm.autoUpdate, prev = S.onRender; let lastF = -1, i = 0; sm.autoUpdate = false; sm.needsUpdate = true;
        S.onRender = (...a) => { prev?.(...a); if (lastF !== ctx.gt) { lastF = ctx.gt; if (i++ % 2 === 0) sm.needsUpdate = true; } };
        return () => { sm.autoUpdate = was; S.onRender = prev; };
      } },
      'msaa-2x': { about: 'two samples instead of four in multisampled targets', apply() { return capSamples(2); } },
      'no-msaa': { about: 'no multisampling in render targets; keep only if the game also runs FXAA', apply() { return capSamples(0); } },
      'aniso-4': { about: 'cap anisotropic filtering at 4x', apply() { return capAniso(4); } },
    };
  }
  function capAniso(n) {
    const R = r(); if (!R?.capabilities || R.capabilities.getMaxAnisotropy() <= n) return false;
    const was = R.capabilities.getMaxAnisotropy; R.capabilities.getMaxAnisotropy = () => n;
    for (const c of S.contexts) { const gl = c.gl, f = gl.texParameterf; gl.texParameterf = function (t, p, v) { return f.call(this, t, p, p === 0x84fe ? Math.min(v, n) : v); }; }
    return () => { R.capabilities.getMaxAnisotropy = was; };
  }
  function capSamples(n) {
    const R = r(); if (!R?.setRenderTarget) return false;
    const set = R.setRenderTarget, seen = new Map();
    R.setRenderTarget = function (t, ...a) { if (t?.samples > n && !seen.has(t)) { seen.set(t, t.samples); t.samples = n; t.dispose(); } return set.call(this, t, ...a); };
    return () => { R.setRenderTarget = set; for (const [t, s] of seen) { t.samples = s; t.dispose(); } };
  }

  if (A.init) await A.init(ctx);
  await document.fonts?.ready;

  const api = {
    open, still, beginClip, clipStill, clipRun, clipDry, frameAt, endClip, audio, savings, report, grab, stats, hasAudio,
    listSavings: () => Object.fromEntries(Object.entries({ ...builtinSavings(), ...(A.savings || {}) }).map(([k, v]) => [k, { about: v.about || '', default: !!v.default }])),
    async scenes() { return A.scenes ? (await A.scenes(ctx)) : null; },
    info() {
      const g = ctx.rediscover(), gl = liveGL(); let gpu = '';
      try { const x = gl.getExtension('WEBGL_debug_renderer_info'); gpu = gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER); } catch {}
      const e = ctx.engine;
      return { backend: e?.backend || (S.webgpu ? 'gpu' : 'gl'), engine: !!e, tier: e?.q?.name || g.host?.level || g.host?.tier || g.host?.quality || null, three: S.revision, gpu, title: A.title || document.title, reuse: A.reuse, custom: !!custom(), temporal: temporal(), buffer: g.canvas && [g.canvas.width, g.canvas.height] };
    },
    probe() {
      const t = ctx.T || {}, keys = {};
      for (const k of Object.keys(t)) { const v = get(t, k); keys[k] = typeof v === 'function' ? `(${argNames(v).join(', ')})`.slice(0, 300) : isObj(v) ? `{${Object.keys(v).slice(0, 25).join(',')}}` : String(v); }
      const g = ctx.gfx3d, name = o => (o ? o.constructor?.name || 'object' : null);
      return { hook: keys, found: { host: name(g.host), renderer: name(g.renderer), scene: g.scene ? `${g.scene.children.length} children` : null, camera: name(g.camera), canvas: g.canvas && (g.canvas.id || 'canvas'), engine: !!ctx.engine },
        actors: ctx.actors().slice(0, 40).map(a => plain({ id: a.id, name: a.name, pos: a.pos, head: a.head, yawDeg: Math.round((a.yaw * 180) / Math.PI), hero: a.hero, speaking: a.speaking, foe: a.foe })),
        actions: Object.keys(A.actions || {}), events: ctx.events, overlay: overlays(), ...report() };
    },
    async run(src, arg) { return plain(await (0, eval)(`(${src})`)(ctx, arg)); },
    async resize(w, h) { ctx.width = w; ctx.height = h; if (A.resize) await A.resize(w, h, ctx); else { const v = ctx.view, g = ctx.gfx3d; if (ownsFrame()) ctx.engine.resize(w, h, 1); else if (v?.resize) v.resize(w, h, 1); else g.host?.resize?.(w, h, 1); } },
    eval: src => (0, eval)(src),
  };
  ctx.api = api; ctx.drawFrame = drawFrame; ctx.bindCam = bindCam; ctx.releaseCam = releaseCam; ctx.act = act;
  return api.info();
}
