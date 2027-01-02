// Kit props: instancing single models, their moving parts and attached effects, and scattered fields with LODs.
import * as THREE from '../vendor/three.module.min.js';
import { MANIFEST } from './manifest.js';
import { SIZES } from './sizes.js';
import { loadBundle, getModel, merged, mergeGeos } from './kit.js';
import { leafMaterial, leafDepthMaterial, picMaterial, glassMaterial, loadAtlases } from './mats.js';
import { hash, rng } from '../core/math.js';
import { carry, REST } from './carry.js';
import { createCuller, cullable, cull } from './cull.js';

export const TUNE = { lodNearM: 30, lodPerM: 3, cullSmallM: 70, cullPerM: 60, hysteresis: 0.1, openRate: 6, rebucketM: 2, maxCloth: 24, pickupM: 0.6, unseenS: 30, maxChimneys: 8 };
// Kinds whose variants are interchangeable, so a row of them mixes by position.
const MIXED = /^(oak|pine|birch|apple_tree|cypress|palm|fern|reeds|rocks|stump|house|shopfront|sign_hanging|painting|stall)$/;
// Kinds that look wrong when mixed at random in one field.
const UNIFORM = /^(fence|hedge|bridge|pillar|rug|tent|flag|banner|bunting|door|door_grand|gate|bars|chair|bench|table.*|stool|lamppost|candelabra|chandelier|keep_tower|castle_far|ship|wagon|carriage|cart|piano|statue|suit_of_armour|fountain|well|target|dummy|weapon_rack|bed|sofa|armchair|wardrobe|dresser|bookshelf|fireplace|cauldron|campfire|bollard|onion_patch|balloons|signpost|outhouse|pram|throne|rowboat|brazier|fish_crate|candle|tapestry_hang|cake_tier|feast|mushrooms|log|crate)$/;
// Small ground plants thin out on the lightest tiers.
const SPARSE = /^(flowers|fern|reeds|mushrooms|lilypad)$/;
// Options read from a game prop when the engine did not pass them along.
// Only values of the expected type are taken, since `data` belongs to the caller.
const num = v => typeof v === 'number', flag = v => typeof v === 'boolean', amt = v => num(v) || flag(v), str = v => typeof v === 'string';
const LATE = { variant: v => num(v) || str(v), autumn: amt, lit: amt, on: amt, open: amt, light: amt, fx: flag, fxColor: v => num(v) || str(v), moss: num, grime: num, wet: num, glow: num, fit: flag, cloth: flag, emblem: str, static: flag, shadow: flag, lod: num };
// Flames against a wall cast their light from a little further out, so the wall behind is not scorched white.
const LIGHT_OUT = { torch_wall: 0.45, fireplace: 0.7 };
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();

export const inScene = o => { while (o.parent) o = o.parent; return !!o.isScene; };
const shown = o => { for (; o; o = o.parent) { if (!o.visible) return false; if (o.isScene) return true; } return false; };

// 'oak', 'oak:b', 'oak.b' -> [kind, variant]
export function split(kind) { const m = /^([^:.@#]+)[:.#](.+)$/.exec(kind || ''); return m && !MANIFEST[kind] ? [m[1], m[2]] : [kind, undefined]; }

export function createProps(R) {
  const live = new Set(), fields = new Set(), batches = new Set(), culler = createCuller(R);
  let counter = 0;

  const need = kinds => {
    const gs = new Set(), mats = new Set();
    for (const k of kinds) { const e = MANIFEST[k]; if (e) { gs.add(e.g); e.m.forEach(i => mats.add(i)); } }
    return Promise.all([loadAtlases(R), R.kit.use([...mats]), ...[...gs].map(g => loadBundle(R, g))]);
  };
  // Runs fn(model) now or once loaded.
  function when(kind, vi, lod, fn) {
    const e = MANIFEST[kind]; R.kit.use(e.m); loadAtlases(R);
    const m = getModel(kind, vi, lod); if (m) { fn(m); return null; }
    const p = loadBundle(R, e.g).then(() => { const mm = getModel(kind, vi, lod); if (mm) fn(mm); });
    R.track?.(p); return p;
  }

  function variantOf(kind, o = {}, v) {
    const list = MANIFEST[kind].v; v = o.variant ?? o.v ?? v;
    if (typeof v === 'number') return ((Math.floor(v) % list.length) + list.length) % list.length;
    if (typeof v === 'string') { const i = list.indexOf(v); if (i >= 0) return i; if (/^\d+$/.test(v)) return +v % list.length; }
    if (o.seed !== undefined && o.seed !== null) return (typeof o.seed === 'number' ? Math.abs(Math.floor(o.seed)) : hash(o.seed)) % (MANIFEST[kind].r || list.length);
    return 0;
  }

  function matFor(layer, m, o, held) {
    const tint = o.tint ?? o.color ?? null, autumn = isAutumn(o);
    if (layer === 'leaf') return leafMaterial({ tint, autumn, see: !!m.meta.tree && o.see !== false });
    if (layer === 'pic') return picMaterial();
    if (layer === 'glass') return glassMaterial();
    return R.kit.material({ tint, moss: o.moss ?? m.meta.moss, grime: o.grime, wet: o.wet, glow: o.glow, held: !!held, autumn: autumn && tint == null });
  }
  const isAutumn = o => o.variant === 'autumn' || o.v === 'autumn' || o.autumn === true || o.autumn > 0.5;
  function dressMesh(mesh, layer, m, o, small) {
    mesh.castShadow = o.shadow ?? (layer !== 'glass' && !m.meta.noshadow && !(small && R.q.detail < 2));
    mesh.receiveShadow = layer !== 'glass';
    if (layer === 'leaf') mesh.customDepthMaterial = leafDepthMaterial();
    if (layer === 'glass') mesh.renderOrder = 3;
    mesh.userData.s3r = 1;
    return mesh;
  }

  // ------------------------------------------------------------ single props
  function build(kind, o = {}, v, mode = 'prop') {
    o = o || {}; if (v !== undefined && o.variant === undefined) o = { ...o, variant: v };
    const g = new THREE.Group(); g.name = kind.replace(/^[hc]_/, '');
    const st = { g, kind, o, parts: [], fx: [], val: 0, target: 0, t: (hash(kind) % 100) / 10 + counter++ * 1.37, seen: false, age: 0, mode, model: null, last: null, roll: 0, gen: 0 };
    const U = g.userData; U.kind = g.name;
    U.set = (s, pr) => setState(st, s, pr);
    U.isOn = () => !!st.on;
    U.update = (dt, data, pr) => { st.driven = true; if (!st.idle && !live.has(st)) live.add(st); if (data) { if (data.open !== st.dOpen) { st.dOpen = data.open; if (amt(data.open)) st.target = amount(data.open); } const l = data.lit ?? data.on; if (l !== st.dLit) { st.dLit = l; if (amt(l)) st.on = !!l; } } if (pr && typeof pr.state === 'number' && pr.state !== st.raw) setState(st, pr.state, pr, true); tick(st, dt); };
    U.dispose = () => { detach(st); live.delete(st); g.removeFromParent(); };
    load(st);
    if (o.scale && typeof o.scale === 'number') g.scale.setScalar(o.scale);
    else if (Array.isArray(o.scale)) g.scale.fromArray(o.scale);
    return g;
  }
  function load(st) {
    const { g, kind, o, mode } = st, U = g.userData, gen = ++st.gen;
    st.vi = variantOf(kind, o); U.variant = MANIFEST[kind].v[st.vi];
    st.on = o.lit ?? o.on ?? true;
    if (o.open !== undefined || o.state !== undefined) st.val = st.target = amount(o.open ?? o.state);
    const lod = o.lod ?? (R.q.detail === 0 && mode === 'prop' ? 1 : 0);
    live.add(st); st.idle = false;
    const p = when(kind, st.vi, lod, m => { if (gen === st.gen) fill(st, m); });
    if (p) U.ready = p;
  }
  // The engine hands over only size, tint and seed; pick up the rest from the prop itself.
  function adopt(st, pr) {
    st.adopted = true; let o = null;
    for (const k in LATE) { const val = pr[k] ?? pr.data?.[k]; if (val != null && LATE[k](val) && st.o[k] === undefined) (o ||= { ...st.o })[k] = val; }
    const cur = o || st.o;
    if (MIXED.test(st.kind) && cur.variant === undefined && cur.v === undefined && cur.seed == null && pr.pos) (o ||= { ...st.o }).seed = hash(`${Math.round(pr.pos[0] * 2)},${Math.round(pr.pos[2] * 2)}`);
    if (!o) return;
    detach(st); st.g.clear(); st.parts = []; st.model = null; st.o = o; load(st);
  }

  function fill(st, m) {
    const { g, o, mode } = st; st.model = m;
    const size = Math.max(m.hi[0] - m.lo[0], m.hi[1] - m.lo[1], m.hi[2] - m.lo[2]); st.size = size;
    let host = g;
    const cx = (m.lo[0] + m.hi[0]) / 2, cy = (m.lo[1] + m.hi[1]) / 2, cz = (m.lo[2] + m.hi[2]) / 2;
    if (mode === 'carry') {
      // a world prop pressed into service as a held item
      host = new THREE.Group(); const k = Math.min(1, 0.5 / size); host.scale.setScalar(k);
      host.rotation.x = Math.PI / 2; host.position.set(cx, cy, cz).applyEuler(host.rotation).multiplyScalar(-k); g.add(host);
    } else if (mode === 'pickup' || mode === 'item') {
      // centre on the origin at a readable size; held models stand upright
      host = new THREE.Group();
      const fit = Array.isArray(o.size) ? Math.max(...o.size) : 0;
      const k = mode === 'pickup' ? (m.meta.pickup ? 1 : Math.min(4, Math.max(0.2, (fit || (size > 1 ? 0.9 : TUNE.pickupM)) / size))) : fit && !m.meta.pickup && o.fit !== false ? Math.min(4, fit / size) : 1;
      host.scale.setScalar(k);
      if (m.meta.held && !m.meta.pickup && !/shield|aim|blow/.test(m.meta.carry || '')) { host.rotation.x = -Math.PI / 2; if (m.meta.carry === 'read' && mode === 'item') host.rotation.x = -Math.PI; }
      host.position.set(cx, cy, cz).applyEuler(host.rotation).multiplyScalar(-k);
      if (mode === 'item') host.position.y += (Math.abs(host.rotation.x + Math.PI / 2) < 0.1 ? m.hi[2] - m.lo[2] : m.hi[1] - m.lo[1]) * k / 2;
      g.add(host);
    } else if (mode === 'held' && (m.meta.carry || REST[g.name]) && o.carry !== false) { host = new THREE.Group(); g.add(host); st.carry = m.meta.carry || REST[g.name]; }
    else if (o.fit && Array.isArray(o.size) && SIZES[st.kind]) { const s = SIZES[st.kind]; host = new THREE.Group(); host.scale.set(o.size[0] / s[0], o.size[1] / s[1], o.size[2] / s[2]); g.add(host); }
    st.host = host;
    if (m.meta.surface) g.userData.surface = m.meta.surface;
    if (m.meta.debris) g.userData.debris = m.meta.debris;
    const still = o.static || (mode !== 'prop');
    if (still || m.parts.length === 1) {
      const G = m.parts.length === 1 && !m.parts[0].pivot.some(Boolean) ? null : merged(m);
      for (const geo of G ? Object.values(G) : m.geos[0]) host.add(dressMesh(new THREE.Mesh(geo, matFor(geo.userData.layer, m, o, mode !== 'prop')), geo.userData.layer, m, o, size < 0.6));
    } else m.parts.forEach((p, i) => {
      const node = new THREE.Group(); node.name = p.name; node.position.fromArray(p.pivot); host.add(node);
      for (const geo of m.geos[i]) node.add(dressMesh(new THREE.Mesh(geo, matFor(geo.userData.layer, m, o, false)), geo.userData.layer, m, o, size < 0.6));
      if (i > 0) st.parts.push({ node, a: p.anim, home: node.position.clone() });
    });
    g.userData.parts = Object.fromEntries(st.parts.map(p => [p.node.name, p.node]));
    g.userData.marks = m.marks;
    pose(st, 0);
    if (st.pending) { const [s, pr] = st.pending; st.pending = null; setState(st, s, pr); }
    st.idle = !st.parts.length && !st.carry && !Object.keys(m.marks).some(k => !m.marks[k][0].info);
    if (st.idle) live.delete(st);
  }

  const amount = s => (s === true || s === 'open' || s === 'on' || s === 'opened' || s === 'up' || s === 'lit' ? 1 : typeof s === 'number' ? Math.max(0, Math.min(1, s)) : 0);
  function setState(st, s, pr, creep) {
    if (pr && !st.adopted && st.mode === 'prop') adopt(st, pr);
    else if (pr && !creep && s === st.raw && st.started) return;   // a sync that changed something else
    st.raw = s;
    if (s && typeof s === 'object') { if (s.open !== undefined) st.target = amount(s.open); if (s.on !== undefined || s.lit !== undefined) st.on = !!(s.on ?? s.lit); if (s.snap) st.val = st.target; return; }
    if (s === 'off' || s === 'out' || s === 'unlit') { st.on = false; return; }
    if (s === 'on' || s === 'lit') { st.on = true; return; }
    if (pr && !s && st.o.open !== undefined && !st.seen) return;
    const a = amount(s);
    if (!st.model) { st.pending = [s, pr]; return; }
    if (st.model.meta.toggle === 'invert') { const init = st.o.lit ?? st.o.on; st.on = init === false || init === 0 ? !!a : !a; return; }   // state 1 flips the starting state, which is lit unless told otherwise
    // a value that creeps (prop.to) is followed exactly; a jump eases over
    if (pr && typeof s === 'number' && s > 0 && s < 1) st.val = a;
    if (!st.seen && !st.started) st.val = a;
    st.target = a; if (!st.started) pose(st, 0);
  }

  function pose(st, dt) {
    for (const { node, a, home } of st.parts) {
      const k = a.kind || 'hinge', ax = a.axis || 'y', v = st.val;
      if (k === 'hinge') node.rotation[ax] = (a.angle ?? 1.7) * v + (a.rest || 0);
      else if (k === 'slide') { const d = a.move || [0, 1, 0]; node.position.set(home.x + d[0] * v, home.y + d[1] * v, home.z + d[2] * v); }
      else if (k === 'spin') { if (st.on) node.rotation[ax] += (a.speed || 1) * dt; }
      else if (k === 'sway') { const w = Math.max(0.3, R.wind?.z ?? 1) * (a.amp || 0.05); node.rotation[ax] = Math.sin(st.t * (a.speed || 1.3)) * w + Math.sin(st.t * 2.9) * w * 0.3; if (a.bob) node.position.y = home.y + Math.sin(st.t * 1.7) * a.bob; }
      else if (k === 'wheel') node.rotation[ax] = st.roll / (a.r || 0.5);
      else if (k === 'show') node.visible = v > 0.5;
    }
  }

  function attach(st) {
    st.started = true; const fx = R.fx, M = st.model.marks, o = st.o;
    if (!fx || o.fx === false || st.mode === 'pickup' && !M.glow) return;
    const keep = { keep: true };
    let lights = 0; const maxL = M.light ? 0 : 1, sc = st.g.getWorldScale(_s).x;
    for (const type in M) for (const mk of M[type]) {
      if (mk.info) continue;
      const at = new THREE.Object3D(); at.position.fromArray(mk.p); (mk.part && st.g.userData.parts[mk.part] || st.host).add(at); st.anchors.push(at);
      const { p: _p, part: _part, ...rest } = mk;
      const w = at.getWorldPosition(new THREE.Vector3());
      if (type === 'cloth') {
        const fb = st.g.userData.parts.cloth;
        if (o.cloth === false || !fb || cloths >= TUNE.maxCloth) continue;
        const yaw = yawOf(st.g) + (mk.yaw || 0), pos = w.toArray();
        if (mk.kind === 'banner') at.position.z += 0.05;
        const c = fx.cloth({ ...rest, ...keep, pos, attach: at, yaw, size: mk.size.map(x => x * sc), color: o.tint ?? o.color ?? mk.color, emblem: o.emblem ?? mk.emblem, wind: mk.kind === 'banner' ? 0.5 : undefined });
        cloths++; st.fx.push({ h: c, at, cloth: true, fb }); fb.visible = false;
        continue;
      }
      if (type === 'water') {
        if (st.mode !== 'prop' || R.q.detail === 0) continue;
        const r = mk.radius * sc * (m_oct(st) ? 0.93 : 1), wt = R.addWater({ kind: 'fountain', pos: w.toArray(), radius: r, ground: () => w.y - 0.6 * sc });
        st.fx.push({ h: wt, at, water: true }); continue;
      }
      if (type === 'light') {
        if (o.light === false || (st.mode !== 'prop' && st.mode !== 'held')) continue;
        const { night, ...lo } = rest;
        if (st.mode === 'prop' && o.light === undefined && (R.lights || []).some(l => !l.userData.fx && !l.userData.kit && l.position.distanceTo(w) < 2.5)) continue;
        const l = R.addLight({ pos: w.toArray(), color: '#ffb060', intensity: 10, range: 9, flicker: 'fire', ...lo, follow: at }); l.userData.kit = true;
        if (typeof o.light === 'number') l.intensity *= o.light;
        st.fx.push({ h: l, at, light: l.intensity, night }); continue;
      }
      // the set may already burn its own fire here
      if ((type === 'fire' || type === 'torch') && st.mode === 'prop' && nearEmitter(w)) continue;
      const opt = { ...rest, ...keep, follow: at, scale: (mk.scale || 1) * sc };
      if (mk.height) opt.height = mk.height * sc;
      if (mk.drop) { opt.drop = mk.drop * sc; opt.floor = w.y - opt.drop; }
      if (mk.ring) opt.ring = mk.ring / (mk.scale || 1);
      if (type === 'chimney') { if (o.fx !== true && (chimneys >= TUNE.maxChimneys || R.q.detail === 0)) continue; chimneys++; opt.rate = 0.7; }
      if (type === 'candle' || type === 'fire' || type === 'torch') opt.light = o.light ?? (lights++ < maxL ? (mk.light ?? (st.mode !== 'prop' ? false : type === 'candle' ? 1.5 : undefined)) : false);
      if (o.fxColor) opt.color = o.fxColor;
      const out = LIGHT_OUT[st.kind]; if (out && st.mode === 'prop') { const yaw = yawOf(st.g); opt.lightOffset = [Math.sin(yaw) * out * sc, -0.2 * sc, Math.cos(yaw) * out * sc]; }
      st.fx.push({ h: fx.emit(type === 'glow' ? 'sparkles' : type, opt), at, chimney: type === 'chimney' });
    }
  }
  let cloths = 0, chimneys = 0; const m_oct = st => st.model.name === 'fountain.classic';
  const yawOf = g => { const e = g.matrixWorld.elements; return Math.atan2(e[8], e[10]); };
  function nearEmitter(w) {
    const close = p => p && Math.hypot(p[0] - w.x, p[1] - w.y, p[2] - w.z) < 1.2;
    if ((R.def?.emitters || []).some(e => /fire|torch|candle/.test(e.fx) && close(e.pos))) return true;
    return !!R.fx.near?.(w, /fire|torch/);
  }
  function detach(st) { for (const f of st.fx) { f.h.remove(); if (f.cloth) { cloths--; f.fb.visible = true; } if (f.chimney) chimneys--; } for (const a of st.anchors || []) a.removeFromParent(); st.fx = []; st.anchors = []; st.started = false; }

  function tick(st, dt) {
    if (!st.model || st.idle) return;
    st.t += dt;
    if (st.carry) carry(R, st, dt);
    if (!st.started && inScene(st.g)) { st.anchors = []; attach(st); }
    const d = st.target - st.val; if (d) { const step = Math.max(Math.abs(d) * (1 - Math.exp(-(st.o.rate || TUNE.openRate) * dt)), dt * 0.4); st.val = Math.abs(d) <= step ? st.target : st.val + Math.sign(d) * step; }
    if (st.parts.some(p => p.a.kind === 'wheel')) {
      st.g.getWorldPosition(_v);
      if (st.last) { const dx = _v.x - st.last.x, dz = _v.z - st.last.z, yaw = yawOf(st.g); st.roll += dx * Math.sin(yaw) + dz * Math.cos(yaw); st.last.copy(_v); } else st.last = _v.clone();
    }
    pose(st, dt);
    const vis = shown(st.g);
    for (const f of st.fx) {
      const on = vis && (st.on || f.cloth);
      if (f.light !== undefined) { f.h.visible = on; if (f.night) f.h.intensity = f.light * (st.o.light === true ? 1 : Math.max(R.look?.windows || 0, R.look?.interior > 0.5 ? 0.6 : 0)); }
      else if (f.cloth) { if (!f.h.object.parent) { detach(st); return; } f.h.object.visible = on; f.at.getWorldPosition(_v); f.h.object.rotation.y = yawOf(st.g); }
      else if (f.water) f.h.object.visible = vis;
      else if (f.h.dead) { detach(st); return; }
      else f.h.o.visible = on;
    }
  }

  // ------------------------------------------------------------ unknown kinds
  function fallback(kind, o = {}) {
    const g = new THREE.Group(); g.name = String(kind);
    const col = o.tint || '#' + new THREE.Color().setHSL((hash(String(kind)) % 100) / 100, 0.45, 0.5).getHexString();
    let mesh;
    if (o.size && !o.pickup && Array.isArray(o.size)) {
      const [w, h, d] = o.size, id = R.hasMaterial?.(kind) ? kind : SIZES[kind] ? 'planks' : 'wood_painted';
      mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), R.material(id, R.hasMaterial?.(kind) ? (o.tint ? { tint: o.tint } : {}) : { tint: col })); mesh.position.y = h / 2;
    } else mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 2), R.material('ceramic', { tint: col }));
    mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
    if (typeof o.scale === 'number') g.scale.setScalar(o.scale);
    return g;
  }

  // ------------------------------------------------------------ scatter
  // list: [x, y, z, yaw, scale] | [x, z] | { pos, yaw, scale, variant, tint }
  function scatter(kind, list, o = {}) {
    const [k, v] = split(kind), g = new THREE.Group(); g.name = 'scatter:' + k; o = o || {}; if (v !== undefined && o.variant === undefined) o = { ...o, variant: v };
    if (!MANIFEST[k] || !list?.length) return g;
    const e = MANIFEST[k], nv = e.r || e.v.length, fixed = (o.variant ?? v) !== undefined && variantKnown(k, o.variant ?? v);
    const r = rng(o.seed ?? hash(k)), buckets = new Map();
    // core/kit.js scatter() yields [x, z, yaw, scale]; tell those from [x, y, z, yaw]
    const flat4 = o.format ? o.format === 'xz' : list.every(it => Array.isArray(it) && it.length === 4) && (o.height !== undefined || o.y !== undefined || (list.length > 2 && list.every(it => it[2] >= 0 && it[2] <= 6.2832 && it[3] > 0.3 && it[3] < 4 && !Number.isInteger(it[3]))));
    const groundAt = o.height?.isObject3D ? o.height.userData.heightAt : typeof o.height === 'function' ? o.height : null;
    let items = list.map((it, i) => {
      let x, y, z, yaw, s, iv, tint;
      if (Array.isArray(it)) { if (it.length === 2 || flat4) { [x, z, yaw = r() * 6.283, s = 1] = it; y = ((groundAt ? groundAt(x, z) : o.y ?? o.height) ?? 0) - (o.sink || 0); } else { [x, y, z, yaw = 0, s = 1] = it; y -= o.sink || 0; } }
      else { [x, y, z] = it.pos || [it.x, it.y || 0, it.z]; yaw = it.yaw ?? it.ry ?? 0; s = it.scale ?? it.s ?? 1; iv = it.variant; tint = it.tint; }
      return { x, y, z, yaw, s: s * (o.scale || 1), iv, tint: tint ?? (o.tints ? o.tints[i % o.tints.length] : null), tilt: o.tilt ? [(r() - 0.5) * o.tilt, (r() - 0.5) * o.tilt] : null, r: r() };
    });
    const thin = o.thin ?? (R.q.detail <= 1 && items.length > 20 && SPARSE.test(k) ? [0.4, 0.6][R.q.detail] : 1); if (thin < 1) items = items.filter(it => it.r < thin);
    // cap the number of distinct variants in one field to bound draw calls
    const cap = Math.min(nv, (typeof o.variants === 'number' && o.variants) || (UNIFORM.test(k) ? 1 : items.length > 12 ? 3 : 2)), pick = Array.isArray(o.variants) ? o.variants.map(x => variantOf(k, { variant: x })) : null;
    for (const it of items) {
      const vi = it.iv !== undefined ? variantOf(k, { variant: it.iv }) : fixed ? variantOf(k, o, v) : pick ? pick[Math.floor(r() * pick.length)] : Math.floor(r() * cap);
      if (!buckets.has(vi)) buckets.set(vi, []); buckets.get(vi).push(it);
    }
    const F = { g, sets: [], at: new THREE.Vector3(1e9, 0, 0), o, dirty: true };
    for (const [vi, its] of buckets) when(k, vi, 0, m => {
      const lo = getModel(k, vi, 1), size = Math.max(m.hi[0] - m.lo[0], m.hi[1] - m.lo[1], m.hi[2] - m.lo[2]);
      const S = { its, size, lods: [], near: o.near ?? Math.max(TUNE.lodNearM * 0.5, Math.min(120, TUNE.lodNearM * 0.4 + size * TUNE.lodPerM)) * [0.4, 0.6, 0.8, 1, 1.3][R.q.detail ?? 3], far: o.far ?? (size > 6 || m.meta.tree ? 1e9 : TUNE.cullSmallM * 0.5 + size * TUNE.cullPerM) * [0.5, 0.7, 0.85, 1, 1.3][R.q.detail ?? 3] };
      if (R.q.detail === 0 && lo !== m) S.near = 0;
      if (size < 1.2) R.noReflect?.(g);
      const tinted = its.some(i => i.tint != null);
      for (const it of its) { _e.set(it.tilt ? it.tilt[0] : 0, it.yaw, it.tilt ? it.tilt[1] : 0, 'YXZ'); it.m = new THREE.Matrix4().compose(_v.set(it.x, it.y, it.z), _q.setFromEuler(_e), _s.setScalar(it.s)); it.lod = -1; if (tinted) it.c = new THREE.Color(it.tint ?? o.tint ?? '#ffffff'); }
      [m, lo].forEach((mm, li) => {
        if (li === 1 && lo === m) return;
        const G = merged(mm), L = [];
        for (const layer in G) {
          const im = new THREE.InstancedMesh(G[layer], matFor(layer, mm, o, false), its.length);
          dressMesh(im, layer, mm, o, size < 0.8); if (li === 1 && size < 3) im.castShadow = false;
          if (tinted) im.setColorAt(0, _c.set(1, 1, 1));
          im.count = 0; im.visible = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.userData.velocity = false; g.add(im); L.push(im);
        }
        S.lods.push(L);
      });
      S.center = new THREE.Vector3((m.lo[0] + m.hi[0]) / 2, (m.lo[1] + m.hi[1]) / 2, (m.lo[2] + m.hi[2]) / 2);
      S.radius = Math.hypot(m.hi[0] - m.lo[0], m.hi[1] - m.lo[1], m.hi[2] - m.lo[2]) / 2;
      S.leafy = !!merged(m).leaf;
      if (o.cull !== false) cullable(R, g, S);
      F.sets.push(S); F.dirty = true;
      rebucket(F, R.camera.position);
    });
    fields.add(F);
    g.userData.dispose = () => dropField(F);
    g.userData.count = items.length;
    return g;
  }
  const variantKnown = (k, v) => typeof v === 'number' || MANIFEST[k].v.includes(v) || /^\d+$/.test(v);

  function rebucket(F, cam) {
    F.at.copy(cam); F.dirty = false;
    F.g.updateWorldMatrix(true, false); const inv = _m.copy(F.g.matrixWorld).invert(), c = new THREE.Vector3().copy(cam).applyMatrix4(inv);
    for (const S of F.sets) {
      const n = [0, 0]; let changed = !S.done; S.done = true;
      for (const it of S.its) {
        const d = Math.hypot(it.x - c.x, (it.y - c.y) * 0.5, it.z - c.z), h = it.lod === 0 ? 1 + TUNE.hysteresis : 1;
        let l = d > S.far ? 2 : d < S.near * Math.max(0.7, it.s) * h ? 0 : 1;
        if (l === 1 && S.lods.length < 2) l = 0;
        if (l !== it.lod) { it.lod = l; changed = true; }
      }
      if (!changed) continue;
      if (F.culled && S.proxies) { F.gen = -1; continue; }
      for (const it of S.its) { if (it.lod > 1) continue; const i = n[it.lod]++; for (const im of S.lods[it.lod]) { im.setMatrixAt(i, it.m); if (it.c) im.setColorAt(i, it.c); } }
      S.lods.forEach((L, li) => { for (const im of L) { im.count = n[li]; im.visible = n[li] > 0; if (n[li]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); } } });
    }
  }
  function dropField(F) { fields.delete(F); for (const S of F.sets) for (const L of [...S.lods, ...(S.proxies || [])]) for (const im of L) im.dispose(); F.g.removeFromParent(); }
  // Culling starts with the first drawn frame, so whatever reads the field while the set loads sees all of it.
  R.onBeforeRender?.((r, sc, cam) => {
    if (!fields.size) return;
    const gen = culler.update(cam);
    for (const F of fields) {
      if (!inScene(F.g)) continue;
      F.g.updateWorldMatrix(true, false);
      const e = F.g.matrixWorld.elements, key = e[12] + e[13] * 3 + e[14] * 7 + e[0] * 11 + e[2] * 13;
      if (F.gen === gen && F.key === key && !F.dirty) continue;
      if (F.dirty || F.at.distanceToSquared(cam.position) > TUNE.rebucketM ** 2) rebucket(F, cam.position);
      F.culled = true; F.gen = gen; F.key = key;
      for (const S of F.sets) cull(culler, F.g, S);
    }
  });

  // Many different static props merged into a few draw calls. items: [{ kind, x, y, z, yaw, s, variant, tint, rx, rz }]
  function batch(items, o = {}) {
    const g = new THREE.Group(); g.name = o.name || 'batch';
    let gone = false;
    const run = () => {
      if (gone) return;
      const cells = new Map(), C = o.cell || 40;
      for (const it of items) {
        if (!MANIFEST[it.kind]) continue;
        const m = getModel(it.kind, variantOf(it.kind, it), it.lod || 0); if (!m) continue;
        const key = Math.floor(it.x / C) + ',' + Math.floor(it.z / C) + (it.shadow === false ? 'n' : '');
        let cell = cells.get(key); if (!cell) cells.set(key, (cell = { shadow: it.shadow !== false, L: {} }));
        _e.set(it.rx || 0, it.yaw || 0, it.rz || 0, 'YXZ'); const M4 = new THREE.Matrix4().compose(_v.set(it.x, it.y, it.z), _q.setFromEuler(_e), _s.setScalar(it.s || 1));
        let tint = null; if (it.tint) { const h = _c.set(it.tint).getHex(); tint = [h >> 16, (h >> 8) & 255, h & 255]; }
        const G = merged(m); for (const l in G) if (l !== 'glass') (cell.L[l] ||= []).push({ g: G[l], m: M4, tint });
      }
      for (const cell of cells.values()) for (const l in cell.L) {
        const geo = mergeGeos(cell.L[l]), mesh = new THREE.Mesh(geo, matFor(l, { meta: {} }, { autumn: o.autumn, moss: o.moss, grime: o.grime, wet: o.wet }, false));
        dressMesh(mesh, l, { meta: {} }, { shadow: cell.shadow && o.shadow !== false && l !== 'leaf' && R.q.detail > 0 ? undefined : false }); mesh.userData.own = true; g.add(mesh);
      }
    };
    const kinds = [...new Set(items.map(i => i.kind))].filter(k => MANIFEST[k]);
    const ready = need(kinds);
    if (kinds.every(k => getModel(k))) run(); else { g.userData.ready = ready.then(run); R.track?.(g.userData.ready); }
    batches.add(g);
    g.userData.dispose = () => { gone = true; batches.delete(g); g.traverse(n => n.geometry?.dispose()); g.removeFromParent(); };
    return g;
  }

  function update(dt, cam) {
    for (const st of live) {
      if (inScene(st.g)) { st.seen = true; if (!st.driven) tick(st, dt); st.driven = false; }
      else if (st.seen) { detach(st); live.delete(st); }
      else if ((st.age += dt) > TUNE.unseenS) live.delete(st);
    }
    for (const F of fields) {
      if (inScene(F.g)) { F.seen = true; if (F.dirty || F.at.distanceToSquared(cam.position) > TUNE.rebucketM ** 2) rebucket(F, cam.position); }
      else if (F.seen) dropField(F);
    }
  }
  function clear() {
    for (const st of [...live]) { detach(st); if (!inScene(st.g) && (st.seen || st.mode === 'prop')) live.delete(st); }
    for (const F of [...fields]) if (!inScene(F.g)) dropField(F);
    for (const g of [...batches]) if (!inScene(g)) g.userData.dispose();
  }
  return { build, scatter, batch, fallback, need, when, update, clear, variantOf, live, fields };
}
