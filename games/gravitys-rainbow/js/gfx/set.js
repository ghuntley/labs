// A loaded place: baked geometry and light, its sun, lamps, reflections and sky.
import * as THREE from './three.js';
import { vec3 } from '../vendor/three.tsl.js';
import * as A from './assets.js';
import { Probes, objectLight, fromMeta, tameSH } from './light.js';
import { Figure, createField, syncConverted, releaseFigures, idleLight } from './figure.js';
import { surface, debugView } from './materials.js';
import { Reflections, panoSH } from './reflect.js';
import { SunShadow, KeyShadows } from './shadow.js';
import { createSky } from './atmos.js';
import { U1, U3, lumJS, clamp, num, rgb, rolloff, sstep } from './common.js';
import { layoutOf, setData, BUILT } from '../sets/index.js';

let uid = 0;

export async function loadSet(engine, id, onProgress = () => {}) {
  const meta = await setData(id), layout = layoutOf(id, meta);
  return assemble(engine, id, meta, layout, `sets/${id}/`, onProgress, BUILT[id]?.hook);
}
// Builds a set from data outside the registry (test benches, previews).
export function buildSet(engine, id, meta, dir, onProgress = () => {}) { return assemble(engine, id, meta, layoutOf(id, meta), dir, onProgress, null); }

async function assemble(engine, id, meta, layout, dir, onProgress, hook) {
  const set = meta ? await baked(engine, id, meta, layout, dir, onProgress) : standIn(engine, id, layout);
  set.layout = layout; set.id = id;
  if (layout.ride) tile(engine, set, layout.ride.tile || meta?.wrap || 60);
  if (hook) { try { set.hook = await (await hook()).default?.(engine, set); } catch (e) { console.error('set hook', id, e); } }
  return set;
}

// Repeats a length of tunnel end to end. scroll(m) slides it past the origin.
function tile(engine, set, len) {
  const strip = new THREE.Group(); strip.name = 'tiles';
  const inner = new THREE.Group();
  for (const o of [...set.root.children]) if (!o.isLight && !o.userData.fixed && o !== set.sun?.target) inner.add(o);
  strip.add(inner); set.root.add(strip);
  const n = engine.q.level === 0 ? 2 : clamp(Math.ceil(num(set.look.tileFar, 200) / len), 2, 6);
  for (let k = -1; k <= n; k++) {
    if (!k) continue;
    const c = inner.clone(); c.position.z = -k * len; strip.add(c);
    c.traverse(o => { if (o.userData.tag) (set.tags[o.userData.tag] ||= []).push(o); });
  }
  set.strip = strip;
  const W = set.world;
  set.scroll = m => {
    const z = ((m % len) + len) % len; strip.position.z = z; set.scrolled = m;
    if (set.probes) set.probes.offset = z;
    if (W) { W.shift.value = z; for (const l of W.all) { const b = l.home.z + z; l.pos.z = b - Math.round((b + len * 0.35) / len) * len; } }
  };
  set.scroll(0);
}

function base(engine, meta) {
  const root = new THREE.Group(), owned = [], tags = {};
  const set = {
    root, meta, tags, probes: null, env: null, sun: null, lights: [], look: meta.look || {}, shots: meta.shots || {}, world: null, figures: new Set(),
    own: o => (owned.push(o), o),
    show(tag, on = true) { for (const o of tags[tag] || []) o.visible = on; },
    // Gives a moving object the baked light around it. Call the returned function each frame or after it moves.
    attach(obj, o = {}) {
      if (!obj || !set.probes || !set.world) {
        obj?.traverse?.(m => { if (m.isMesh && !m.userData.noAttach) { m.castShadow = !!engine.q.shadow && !(m.material?.transparent && !m.material.depthWrite) && o?.shadow !== false; m.receiveShadow = !!engine.q.shadow; } });
        const s = { sh: new Float32Array(12), sun: 1 }, upd = () => s; upd.update = upd; upd.light = objectLight(); upd.detach = upd.dispose = upd.refresh = () => {}; return upd;
      }
      if (obj._grFigure && obj._grFigure.W === set.world && !obj._grFigure.dead) { obj._grFigure.bind(); return obj._grFigure.handle; }
      const F = new Figure(set.world, obj, o || {}); F.bind(); F.update(0); set.figures.add(F);
      const upd = F.handle = () => { if (!F.dead && !set.disposed && !set.figures.has(F)) { F.away = 0; set.figures.add(F); } return F.update(0); };
      upd.update = upd; upd.light = F.L; upd.figure = F;
      upd.refresh = () => { F.fit(); F.bind(); };  // meshes added later are picked up by themselves; this forces it
      upd.detach = upd.dispose = () => { set.figures.delete(F); F.dispose(); };
      return upd;
    },
    update(dt, t) { set.hook?.update?.(dt, t); set.world?.update?.(dt, t); },
    event(name, ...a) { return set.hook?.event?.(name, ...a); },
    dispose() {
      if (set.disposed) return; set.disposed = true;
      try { set.hook?.dispose?.(); } catch (e) { console.error(e); }
      root.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) m.dispose(); if (o.isLight) o.dispose?.(); if (o.isInstancedMesh) o.dispose(); });
      for (const o of owned) o.dispose?.();
      for (const F of set.figures) F.dispose(); set.figures.clear(); for (const F of set.resting || []) F.dispose();
      if (set.world) releaseFigures(set.world);
      root.removeFromParent();
    },
  };
  return set;
}

function sunLight(sun, col) {
  const c = new THREE.Color(...col), k = Math.max(c.r, c.g, c.b, 1e-4);
  const L = new THREE.DirectionalLight(c.multiplyScalar(1 / k), k), d = new THREE.Vector3(...sun.dir).normalize();
  L.position.copy(d).multiplyScalar(50); L.name = 'sun';
  return L;
}

// Guesses the extent of the room around a reflection probe from the geometry, for sets baked without boxes.
function guessBox(pos, geos, loose = false) {
  let tris = 0; for (const g of geos) tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  if (!tris || tris > 150000) return null;
  const far = [0, 0, 0, 0, 0, 0], off = [[0.13, 0.07], [-0.9, 0.6], [0.8, -0.7], [-0.7, -0.8], [0.9, 0.9], [-1.1, 2.2], [1.0, -2.3], [2.2, 1.1], [-2.3, -1.0]], K = off.length, R = 2.4;
  // nearest hit along a few parallel rays per axis; their median is the wall
  const hit = new Float64Array(6 * K).fill(Infinity);
  for (const g of geos) {
    const P = g.attributes.position.array, I = g.index ? g.index.array : null, n = I ? I.length : P.length / 3;
    if (g.attributes.position.isInterleavedBufferAttribute) return null;
    for (let t = 0; t < n; t += 3) {
      const a = (I ? I[t] : t) * 3, b = (I ? I[t + 1] : t + 1) * 3, c = (I ? I[t + 2] : t + 2) * 3;
      for (let ax = 0; ax < 3; ax++) {
        const u = (ax + 1) % 3, v = (ax + 2) % 3;
        const au = P[a + u] - pos[u], av = P[a + v] - pos[v], bu = P[b + u] - pos[u], bv = P[b + v] - pos[v], cu = P[c + u] - pos[u], cv = P[c + v] - pos[v];
        if ((au > R && bu > R && cu > R) || (au < -R && bu < -R && cu < -R) || (av > R && bv > R && cv > R) || (av < -R && bv < -R && cv < -R)) continue;
        const den = (bv - cv) * (au - cu) + (cu - bu) * (av - cv); if (Math.abs(den) < 1e-12) continue;
        for (let k = 0; k < K; k++) {
          const x = off[k][0], y = off[k][1];
          const w0 = ((bv - cv) * (x - cu) + (cu - bu) * (y - cv)) / den, w1 = ((cv - av) * (x - cu) + (au - cu) * (y - cv)) / den, w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const d = w0 * P[a + ax] + w1 * P[b + ax] + w2 * P[c + ax] - pos[ax], s = (d > 0 ? ax + 3 : ax) * K + k;
          if (Math.abs(d) > 0.05 && Math.abs(d) < hit[s]) hit[s] = Math.abs(d);
        }
      }
    }
  }
  for (let i = 0; i < 6; i++) {
    const h = Array.from(hit.subarray(i * K, i * K + K)).filter(v => v < (loose ? 200 : 80)).sort((a, b) => a - b);
    if (loose) { far[i] = i === 4 ? 40 : h.length >= 4 ? Math.max(h[h.length >> 1], i === 1 ? 0.5 : 3) : i === 1 ? Math.max(pos[1], 1.5) : 60; continue; }
    if (h.length < 4) return null; far[i] = h[h.length >> 1];
  }
  return [pos[0] - far[0], pos[1] - far[1], pos[2] - far[2], pos[0] + far[3], pos[1] + far[4], pos[2] + far[5]];
}

async function baked(engine, id, meta, layout, dir, onProgress) {
  const set = base(engine, meta), q = engine.q, G = engine.gfx, look = meta.look || {};
  const jobs = new Map(); let done = 0;
  const tex = (f, o) => { if (!f) return null; if (!jobs.has(f)) jobs.set(f, A.texture(dir + f, { max: q.tex, aniso: q.aniso, ...o }).then(t => { onProgress(++done / jobs.size); return set.own(t); }).catch(e => { console.warn('missing texture', f, e); return null; })); return jobs.get(f); };
  const lmO = { repeat: false, mips: false, max: q.level ? 0 : 1024, aniso: 1 };
  const reflList = (meta.reflections || []).slice(0, Math.max(1, q.probes));
  const [g, pb, ib, refl, skyImg, lm] = await Promise.all([
    A.gltf(dir + meta.geo), A.bytes(dir + meta.probes.file), meta.instances ? A.bytes(dir + meta.instances) : null,
    Promise.all(reflList.map((r, i) => (q.level || i === 0 ? A.hdrData(dir + r.file, q.refl < 512 ? q.refl || 128 : 0).catch(() => null) : null))),
    meta.sky ? A.hdrData(dir + meta.sky, q.level === 0 ? 512 : q.level < 2 ? 1024 : 0).catch(() => null) : null,
    meta.lightmap ? Promise.all([tex(meta.lightmap.e, lmO), q.level ? tex(meta.lightmap.dir, lmO) : null, tex(meta.lightmap.aux, lmO)]).then(([e, d, aux]) => (e ? { e, dir: d || e, aux: aux || e } : null)) : null,
    ...meta.materials.map(d => Promise.all([tex(d.c, { srgb: true }), q.level ? tex(d.n) : 0, tex(d.orm), tex(d.e, { srgb: true })])),
  ]);
  const probes = set.probes = set.own(new Probes(meta.probes, pb));
  const st = probes.measure(layout.walk || []);

  // ---- exposure and the balance of sun to shade
  const W = set.world = { uid: ++uid, G, q, look, probes, lm, progs: new Map(), gbuf: q.level > 0, water: meta.water || {}, ground: num(look.ground, layout.ground ?? 0),
    bake: U1(1), emit: U1(1), hot: U1(2.2), specK: U1(0.8), reflGain: U1(1), reflTrust: U1(0.5), ambient: U3(0.3, 0.3, 0.3), skyAvg: U3(0.2, 0.2, 0.2), shift: U1(0),
    hasSun: false, sunDir: new THREE.Vector3(0, 1, 0), sunCol: [0, 0, 0], sunLum: 0, exposure: 1, lamps: [], all: [], vlAux: !!meta.vlAux, debug: debugView(G.debug) };
  W.ambient.value.set(...st.mean);
  const amb = Math.max(st.median, 0.02);
  W.indoors = (meta.extra?.indoors || []).filter(b => Array.isArray(b) && b.length >= 6).slice(0, 8);
  W.hasSky = !!(meta.sky || meta.skyColor);
  // How much of the walkable area lies in the open. Without a sun, judge by the rooms listed and the weather.
  let openK = sstep(0.15, 0.6, st.sun);
  if (!meta.sun && W.hasSky) {
    const area = (layout.walk || []).reduce((s, r) => s + (r[2] - r[0]) * (r[3] - r[1]), 0) || 1;
    let inside = 0;
    for (const r of layout.walk || []) for (const b of W.indoors) inside += Math.max(0, Math.min(r[2], b[3]) - Math.max(r[0], b[0])) * Math.max(0, Math.min(r[3], b[5]) - Math.max(r[1], b[2]));
    const weather = (meta.fx || []).some(f => f && /rain|snow|ash/.test(f.weather || '')) || num(look.rain) > 0 || num(look.wet) > 0 || num(look.snow) > 0;
    const openProbe = (meta.reflections || []).some(r => !r.box);
    if (W.indoors.length) openK = sstep(0.2, 0.7, 1 - inside / area);
    else if (weather || (openProbe && num(look.fog?.density) > 0 && area > 150)) openK = 1;
  }
  if (look.outdoor !== undefined) openK = clamp(num(look.outdoor), 0, 1);
  W.open = openK; W.outdoor = openK > 0.6;
  W.shelterSky = W.hasSky && (openK > 0.3 || W.indoors.length > 0);
  if (meta.sun && lumJS(...meta.sun.color) > 1e-4) {
    W.hasSun = true; W.sunDir.set(...meta.sun.dir).normalize();
    // Daylight is never purer than a deep sunset; older bakes could hand over a nearly pure red.
    let sc = meta.sun.color.slice(0, 3);
    if (look.sunPure === undefined) {
      const pk = Math.max(...sc), lo = Math.min(...sc) / pk;
      if (lo < 0.08) { const l0 = lumJS(...sc), t = (0.1 - lo) / (1 - lo); sc = sc.map(v => v + (pk - v) * t); const l1 = lumJS(...sc); sc = sc.map(v => v * Math.min(1, l0 * 1.5 / l1)); }
    }
    // Interiors exposed for their shade would burn out wherever the sun falls: hold the sun to a printable ratio.
    const raw = lumJS(...sc), facing = 0.4 + 0.6 * Math.max(W.sunDir.y, 0);
    const open = sstep(0.15, 0.6, st.sun), ratio = 3 + 5 * open;
    const limit = num(look.sunLimit, Math.max(amb * ratio, 2.6 + 3.5 * open) / facing);
    let c = rolloff(sc, limit, 0.4);
    c = rolloff(c, num(look.sunMax, 12), 0.5);
    W.sunScale = lumJS(...c) / raw; W.sunBase = c;
    W.sunCol = c.map(v => v * num(look.sun, 1)); W.sunLum = lumJS(...W.sunCol);
  }
  // a gentle correction when the bake's own exposure landed far off
  const total = amb + (W.hasSun ? W.sunLum * st.sun * 0.3 : 0);
  W.exposure = num(look.autoBase, 1) ? clamp((1.5 / Math.max(total, 0.05)) ** 0.35, 0.75, 1.35) : 1;
  // The bake exposes every scene alike; night should still read as night.
  W.night = clamp(num(look.night, meta.night ? 1 : 0), 0, 1);
  if (W.night && num(look.autoBase, 1)) W.exposure *= 1 - 0.5 * W.night;

  const wrap = layout.ride ? (layout.ride.tile || meta.wrap || 60) : 0;
  if (wrap) {
    probes.enableWrap(wrap, W.shift);
    W.local = p => vec3(p.x, p.y, p.z.sub(W.shift).div(wrap).fract().mul(wrap).sub(wrap));
    W.localJS = (p, o) => o.set(p.x, p.y, ((((p.z - W.shift.value) % wrap) + wrap) % wrap) - wrap);
  }

  // ---- sky
  let skyAvg = meta.skyColor || (refl[0] ? panoSH(refl[0]).mean : [0.2, 0.2, 0.2]);
  if (skyImg) {
    const { data, w, h } = skyImg, hz = [0, 0, 0], up = [0, 0, 0]; let nh = 0, nu = 0;
    for (let y = 0; y < h / 2; y += 4) for (let x = 0; x < w; x += 8) { const o = (y * w + x) * 3, t = y > h * 0.42 ? hz : up; for (let i = 0; i < 3; i++) t[i] += Math.min(data[o + i], 20); if (t === hz) nh++; else nu++; }
    W.horizon = hz.map(v => v / Math.max(nh, 1)); skyAvg = up.map(v => v / Math.max(nu, 1));
    if (!q.level && (meta.skyGain ?? 1) === 1 && look.skyAuto !== false) { const l = lumJS(...skyAvg), want = (0.7 + 0.6 * W.open) * (1 - 0.85 * W.night); if (l > want) { const k = (want + (l - want) * 0.08) / l; for (let i = 0; i < data.length; i++) data[i] *= k; } }
    set.sky = set.own(A.hdrTexture(skyImg));
  } else if (meta.skyColor) set.skyColor = new THREE.Color(...meta.skyColor);
  W.skyAvgV = skyAvg; W.skyAvg.value.set(...skyAvg);

  // ---- geometry
  const maps = await Promise.all(meta.materials.map(async d => ({ c: await tex(d.c), n: q.level ? await tex(d.n) : null, orm: await tex(d.orm), e: await tex(d.e) })));
  const inst = ib && new Float32Array(ib), list = [];
  if (inst) for (let i = 0; i + 25 <= inst.length; i += 25) tameSH(inst, i + 12);
  g.scene.traverse(o => { if (o.isMesh) list.push(o); });
  const items = [], bounds = new THREE.Box3(), M4 = new THREE.Matrix4();
  for (const o of list) {
    const x = o.userData.m !== undefined ? o.userData : o.parent.userData, d = meta.materials[x.m];
    if (!d || (x.detail || 0) > q.detail) { o.geometry.dispose(); continue; }
    o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere();
    items.push({ o, x, d });
    if (x.mode === 'lm' || x.mode === 'vl') bounds.union(o.geometry.boundingBox);
  }

  // ---- sun and shadows
  const needShadow = q.shadow > 0;
  if (W.hasSun) {
    const L = set.sun = W.sunLight = sunLight(meta.sun, W.sunCol);
    set.root.add(L, L.target);
    if (needShadow) {
      const play = new THREE.Box3(probes.min.clone(), probes.max.clone());
      for (const r of layout.walk || []) { play.expandByPoint(new THREE.Vector3(r[0], 0, r[1])); play.expandByPoint(new THREE.Vector3(r[2], 6, r[3])); }
      let b = bounds.isEmpty() ? play.clone() : bounds.clone();
      const lim = play.clone().expandByScalar(num(look.shadowReach, 25)); lim.max.y = Math.max(lim.max.y, Math.min(b.max.y, 80));
      // small sets get one tight map over everything that can shade the playable area
      const size = b.getSize(new THREE.Vector3());
      if (Math.max(size.x, size.z) > 26 || wrap) b = b.intersect(lim.expandByVector(new THREE.Vector3(30, 0, 30)));
      if (b.isEmpty()) b = play;
      if (wrap) { b.min.z = -wrap * 3; b.max.z = wrap; }
      W.shadow = set.own(new SunShadow(G, q, W.sunDir, b, { far: look.shadowFar, soft: num(look.shadowSoft, 1) }));
      L.castShadow = true; L.shadow.shadowNode = W.shadow.node(L);
    }
  }

  // ---- materials and meshes
  const anyShadow = needShadow && (W.hasSun || (q.keyShadows > 0 && (meta.lights || []).some(l => l.bake === false && l.shadow)));
  const pending = [];
  for (const { o, x, d } of items) {
    let mesh;
    if (x.mode === 'inst') {
      let count = x.count; const idx = [];
      const thin = d.kind === 'foliage' && q.density < 1 && count > 64 ? Math.max(0.35, q.density) : 1;
      for (let i = 0; i < count; i++) if (thin === 1 || ((i * 0.618034) % 1) < thin) idx.push(i);
      count = idx.length; if (!count) continue;
      const sh = new Float32Array(count * 16);
      if (d.kind === 'foliage' && x.count > 16) { // stray bright samples among scattered plants
        const ls = Float32Array.from({ length: x.count }, (_, i) => { const r = (x.first + i) * 25 + 12; return lumJS(inst[r], inst[r + 1], inst[r + 2]); });
        const cap = Float32Array.from(ls).sort()[Math.floor(x.count * 0.9)] * 1.15 + 1e-3;
        for (let i = 0; i < x.count; i++) if (ls[i] > cap) { const r = (x.first + i) * 25 + 12, k = cap / ls[i]; for (let j = 0; j < 12; j++) inst[r + j] *= k; }
      }
      idx.forEach((i, j) => { const r = (x.first + i) * 25; for (let s = 0; s < 4; s++) for (let k = 0; k < 3; k++) sh[j * 16 + s * 4 + k] = inst[r + 12 + s * 3 + k]; sh[j * 16 + 3] = inst[r + 24]; });
      const ib16 = new THREE.InstancedInterleavedBuffer(sh, 16), geo = o.geometry;
      for (let s = 0; s < 4; s++) geo.setAttribute('_sh' + s, new THREE.InterleavedBufferAttribute(ib16, 4, s * 4));
      mesh = new THREE.InstancedMesh(geo, null, count);
      idx.forEach((i, j) => { const r = (x.first + i) * 25; M4.fromArray([inst[r], inst[r + 1], inst[r + 2], 0, inst[r + 3], inst[r + 4], inst[r + 5], 0, inst[r + 6], inst[r + 7], inst[r + 8], 0, inst[r + 9], inst[r + 10], inst[r + 11], 1]); mesh.setMatrixAt(j, M4); });
      mesh.computeBoundingSphere(); mesh.computeBoundingBox();
    } else { mesh = new THREE.Mesh(o.geometry, null); mesh.matrixAutoUpdate = false; }
    const solid = !['glass', 'decal', 'add', 'blend', 'water'].includes(d.kind) && !d.unlit;
    mesh.castShadow = anyShadow && solid && !d.nocast; mesh.receiveShadow = anyShadow;
    mesh.userData = { ...x, kind: d.kind }; mesh.name = d.name || '';
    if (d.kind === 'decal') mesh.renderOrder = -1; if (d.kind === 'water') mesh.renderOrder = -2;
    if (x.tag) (set.tags[x.tag] ||= []).push(mesh);
    set.root.add(mesh); pending.push([mesh, x, d]);
  }

  // ---- reflections
  const rl = reflList.map((r, i) => refl[i] && { img: refl[i], pos: r.pos || [0, 1.6, 0], box: r.box, open: r.open }).filter(Boolean);
  if (rl[0]) set.env = set.own(A.hdrTexture(rl[0].img));
  if (q.level > 0 && rl.length) {
    const walls = pending.filter(p => p[1].mode === 'lm').map(p => p[0].geometry);
    for (const r of rl) {
      if (r.box || wrap || look.autoBox === false) continue;
      if (!r.open) r.box = guessBox(r.pos, walls);
      // in a street or yard the facades around still give reflections their parallax
      if (!r.box) { const b = guessBox(r.pos, walls, true); if (b && Math.min(b[3] - b[0], b[5] - b[2]) < 60) r.proxy = b; }
    }
    if (W.hasSun && W.sunScale < 0.95) for (const r of rl) tameSun(r.img, W.sunScale);
    W.refl = set.own(new Reflections(rl, q.refl));
  }

  // ---- lamps
  const keyed = [];
  for (const l of meta.lights || []) {
    const live = l.bake === false, o = fromMeta(l);
    const c = rolloff([o.color.r * o.power, o.color.g * o.power, o.color.b * o.power], live ? 60 : 40, 1);
    o.power = Math.max(...c, 1e-5);
    o.home = o.pos.clone(); o.diffuse = live ? 1 : 0; o.vol = num(l.vol, l.type === 'spot' ? 1 : l.type === 'rect' ? 0.3 : 0.6);
    o.base = o.power;
    if (live) {
      // a real light object, so that hooks can steer it; the renderer mirrors it into its own pool
      const L = l.type === 'spot' ? new THREE.SpotLight(o.color.clone(), o.power, o.range, (l.cone || 60) * Math.PI / 360, 0.5, 2) : new THREE.PointLight(o.color.clone(), o.power, o.range, 2);
      L.position.copy(o.pos); L.userData = l; L.layers.disableAll(); // not gathered by three's own lighting
      set.root.add(L); set.lights.push(L); o.obj = L;
      if (L.isSpotLight) { L.target.position.copy(L.position).add(o.dir); L.target.userData.fixed = true; set.root.add(L.target); }
      o.sync = () => {
        o.on = L.visible && !!L.parent; o.power = L.intensity; o.color.copy(L.color); if (L.distance) o.range = L.distance;
        if (!wrap) { o.pos.setFromMatrixPosition(L.matrixWorld); if (L.isSpotLight) o.dir.setFromMatrixPosition(L.target.matrixWorld).sub(o.pos).normalize(); }
      };
      if (l.shadow && q.keyShadows > keyed.length) { o.shadow = keyed.length; keyed.push(o); }
      const fl = num(l.flicker ?? l.flick); if (fl) { const s0 = o.sync, ph = set.lights.length * 3.1; o.sync = () => { s0(); const t = engine.time + ph; o.power *= 1 - fl * 0.3 * G.flicker.value * (0.5 + 0.5 * Math.sin(t * 11) * Math.sin(t * 7.3)); }; }
    } else W.lamps.push(o);
    W.all.push(o);
  }
  if (keyed.length) W.keys = set.own(new KeyShadows(G, keyed, q.level >= 4 ? 2048 : 1024));

  // ---- atmosphere defaults
  const fogged = num(look.fog?.density) > 0;
  G.fog.on = fogged;
  if (q.level > 0 && (set.sky || (look.sky && typeof look.sky === 'object'))) {
    const s = typeof look.sky === 'object' ? look.sky : {};
    // A sky far brighter than the exposure can hold is brought down as a whole, so that its clouds survive.
    const open = W.open, skyL = lumJS(...skyAvg), want = (0.7 + 0.6 * open) * (1 - 0.85 * W.night);
    const authored = (meta.skyGain !== undefined && meta.skyGain !== 1) || look.skyAuto === false;
    W.skyBase = set.sky && !authored && skyL > want ? (want + (skyL - want) * (0.08 - 0.07 * W.night)) / skyL : 1;
    const cap = num(s.cap ?? look.skyCap, authored ? 8 : 2.5 + 2.5 * open);
    W.sky = set.own(createSky(G, { img: s.top && !s.hdri ? null : set.sky, top: rgb(s.top, null), horizon: rgb(s.horizon, null), bottom: rgb(s.bottom ?? s.ground, null), gain: num(look.skyGain ?? s.gain, 1) * W.skyBase,
      sunDisc: W.hasSun ? num(s.sun ?? look.sunDisc, set.sky ? 0.3 : 1) : 0, clouds: num(s.clouds, 0) }));
    W.sky.cap.value = cap; if (s.tint) W.sky.tint.value.set(...rgb(s.tint));
    if (s.top && !set.sky) { W.skyAvgV = rgb(s.horizon, rgb(s.top)); W.skyAvg.value.set(...W.skyAvgV); }
  }
  if (W.hasSun || W.all.length) W.volDefault = W.hasSun && !W.outdoor && st.sun > 0.01 ? { density: 0.016, ambient: 0.08, sun: 1, lights: 0.5 } : W.all.length ? { density: fogged ? Math.min(0.02, num(look.fog.density)) : 0.008, ambient: 0.08, sun: 0.6, lights: 0.7 } : 0;

  // ---- figures
  W.fig = { gain: 1, floor: clamp(amb * 0.45, 0.12, 0.45) * (1 - 0.4 * W.night), ceil: clamp(amb * 1.8, 1.3, 2.4), grey: 0.25, fill: 0.8, rim: 0.4 }; W.figGain = U1(1);
  { const m = Math.max(lumJS(...st.mean), 1e-4); idleLight(W, st.mean.map(v => v / m * amb), st.sun); }

  W.setLook = lk => {
    W.bake.value = num(lk.bake ?? lk.ambient, 1); W.emit.value = num(lk.emit ?? lk.glow, 1) * (1 + 0.6 * W.night);
    W.hot.value = Math.max(0.2, num(lk.hot, clamp(st.p90 * 0.3, 0.9, 2.2))); W.specK.value = num(lk.specular, 0.8); W.reflGain.value = num(lk.reflections, 1);
    const f = lk.figures || {};
    W.fig.gain = W.figGain.value = num(f.gain ?? lk.figureGain, 1); W.fig.rim = num(f.rim ?? lk.rim, 0.5); W.fig.fill = num(f.fill ?? lk.fill, 0.6);
    if (f.floor !== undefined) W.fig.floor = num(f.floor);
    if (W.hasSun) {
      const t = rgb(lk.sunTint, [1, 1, 1]), k = num(lk.sun, 1);
      W.sunCol = W.sunBase.map((v, i) => v * k * t[i]); W.sunLum = lumJS(...W.sunCol);
      const m = Math.max(...W.sunCol, 1e-4); set.sun.color.setRGB(W.sunCol[0] / m, W.sunCol[1] / m, W.sunCol[2] / m); set.sun.intensity = m; W.sunSet = m;
      if (engine.set === set) G.sunCol.value.set(...W.sunCol);
    }
    if (W.sky) { W.sky.gain.value = num(lk.skyGain ?? lk.sky?.gain, 1) * (lk.sky?.top && !lk.sky?.hdri ? 1 : W.skyBase); if (lk.sky?.tint || lk.skyTint) W.sky.tint.value.set(...rgb(lk.skyTint ?? lk.sky.tint)); }
  };
  W.setLook(look);
  // TSL access to the same light, for materials that shade themselves (see art/README.md)
  set.field = W.field = createField(W);

  // materials are built last: their programs read the state above
  const cache = new Map();
  for (const [mesh, x, d] of pending) {
    const key = `${x.m}|${x.mode}|${Object.keys(mesh.geometry.attributes).sort()}`;
    if (x.mode === 'inst' || !cache.has(key)) { const m = surface(d, maps[x.m], { mode: x.mode, geo: mesh.geometry, W }); if (x.mode === 'inst') mesh.material = m; else cache.set(key, m); }
    if (x.mode !== 'inst') mesh.material = cache.get(key);
  }
  set.materials = [...cache.values()];
  // Builds a surface material like the set's own, for meshes a hook adds. mode 'pr' lights it from the probe volume.
  set.surface = (d, m = {}, mode = 'pr', geo = null) => set.own(surface({ kind: 'opaque', color: [1, 1, 1, 1], rough: 0.7, metal: 0, ...d, ...(typeof d.color === 'string' ? { color: [...rgb(d.color), 1] } : {}) }, m, { mode, geo, W }));
  for (const t of meta.hide || []) set.show(t, false);

  // ---- per frame
  const foreign = new Map();
  let scan = 0;
  set.prepare = dt => {
    for (const l of W.all) if (!G.lights.list.has(l)) G.lights.list.add(l);
    if (W.hasSun && set.sun.intensity !== W.sunSet) { // a hook dimmed the sun directly
      const L = set.sun; W.sunCol = [L.color.r * L.intensity, L.color.g * L.intensity, L.color.b * L.intensity]; W.sunLum = lumJS(...W.sunCol); G.sunCol.value.set(...W.sunCol);
    }
    // point and spot lights that other modules put in the scene
    if (scan-- <= 0) {
      scan = 20;
      engine.scene.traverse(o => {
        if ((o.isPointLight || o.isSpotLight) && !o.userData.pooled && !foreign.has(o) && o.layers.mask !== 0) {
          const l = G.lights.add({ foreign: true, diffuse: 1, vol: num(o.userData.vol, 0.5) }); foreign.set(o, l); o._grPooled = true;
          l.sync = () => {
            let vis = o.visible, p = o.parent; while (p && p !== engine.scene) { vis &&= p.visible; p = p.parent; }
            if (!p) { G.lights.remove(l); foreign.delete(o); l.on = false; delete o._grPooled; return; }
            l.on = vis; l.power = o.intensity; l.color.copy(o.color); l.range = o.distance || clamp(Math.sqrt(o.intensity / 0.02), 3, 40); l.pos.setFromMatrixPosition(o.matrixWorld);
            if (o.isSpotLight) { (l.dir ||= new THREE.Vector3()).setFromMatrixPosition(o.target.matrixWorld).sub(l.pos).normalize(); l.cosOut = Math.cos(o.angle); l.cosIn = Math.cos(o.angle * (1 - o.penumbra)); }
          };
        }
      });
    }
    const eye = _eye.setFromMatrixPosition(engine.camera.matrixWorld), near = [];
    syncConverted(W);
    for (const F of set.figures) {
      let p = F.obj; while (p.parent) p = p.parent;
      // out of the scene: rest, and let go after a while in case it comes back
      if (p !== engine.scene) { if (F.attached && (F.away = (F.away || 0) + 1) > 300) { set.figures.delete(F); (set.resting ||= new Set()).add(F); } continue; }
      F.attached = true; F.away = 0;
      if (!F.obj.visible) continue;
      F.update(dt);
      if (F.o.occlude !== false && !F.volume && F.radius > 0.12) near.push(F);
    }
    if (G.occ) {
      near.sort((a, b) => a.p.distanceToSquared(eye) - b.p.distanceToSquared(eye));
      const n = Math.min(near.length, G.occ.max);
      for (let i = 0; i < n; i++) { const F = near[i]; G.occ.A.arr[i].set(F.p.x, F.foot, F.p.z, F.radius); G.occ.B.arr[i].set(F.height, 0, 0, 0); }
      G.occ.count.value = n;
    }
  };
  set.shadows = () => {
    if (W.shadow && W.sunLum > 0) W.shadow.render(engine.scene, engine.camera);
    if (W.keys) W.keys.render(engine.scene);
  };
  set.own({ dispose() { for (const l of W.all) G.lights.remove(l); for (const [o, l] of foreign) { G.lights.remove(l); delete o._grPooled; } if (G.occ) G.occ.count.value = 0; } });
  return set;
}
const _eye = new THREE.Vector3();

// Scales down the sunlit part of a reflection panorama to match the tamed sun.
function tameSun(img, k) {
  const d = img.data, n = d.length / 3, L = [];
  for (let i = 0; i < n; i += 7) L.push(lumJS(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]));
  L.sort((a, b) => a - b); const knee = Math.max(L[Math.floor(L.length * 0.8)] || 0.1, 0.05);
  for (let i = 0; i < d.length; i += 3) { const l = lumJS(d[i], d[i + 1], d[i + 2]); if (l > knee) { const s = (knee + (l - knee) * k) / l; d[i] *= s; d[i + 1] *= s; d[i + 2] *= s; } }
}

// Grey boxes from the layout, so that gameplay runs before a set is built.
function standIn(engine, id, layout) {
  const set = base(engine, { id, stand: true, look: {} });
  const floor = new THREE.MeshStandardNodeMaterial({ color: 0x6d6a64, roughness: 0.9 }), wall = new THREE.MeshStandardNodeMaterial({ color: 0x8a7f72, roughness: 0.8 });
  const add = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; set.root.add(o); return o; };
  for (const [a, b, c, d] of layout.walk) add(c - a, 0.2, d - b, (a + c) / 2, -0.1, (b + d) / 2, floor);
  for (const [a, b, c, d, h] of layout.block) add(c - a, h, d - b, (a + c) / 2, h / 2, (b + d) / 2, wall);
  if (layout.ground) add(4000, 1, 4000, 0, layout.ground, 0, floor);
  const hemi = new THREE.HemisphereLight(0xcfd8e8, 0x403830, 1.2); set.root.add(hemi);
  const sun = { dir: [0.4, 0.8, 0.3], color: [2.2, 2.0, 1.8] }, L = sunLight(sun, sun.color);
  const box = new THREE.Box3(); for (const r of layout.walk) { box.expandByPoint(new THREE.Vector3(r[0], 0, r[1])); box.expandByPoint(new THREE.Vector3(r[2], 6, r[3])); }
  const mid = box.getCenter(new THREE.Vector3()), rad = Math.min(45, box.getSize(new THREE.Vector3()).length() / 2 + 4);
  L.position.copy(mid).addScaledVector(new THREE.Vector3(...sun.dir).normalize(), rad * 2); L.target.position.copy(mid);
  if (engine.q.shadow) {
    L.castShadow = true; L.shadow.mapSize.setScalar(Math.min(2048, engine.q.shadow));
    Object.assign(L.shadow.camera, { left: -rad, right: rad, top: rad, bottom: -rad, near: 1, far: rad * 4 });
    L.shadow.bias = -0.0005; L.shadow.normalBias = 0.03; L.shadow.radius = 2;
  }
  set.root.add(L, L.target); set.sun = L;
  // effects' lights still show on the stand-in
  const pool = [0, 1].map(() => { const p = new THREE.PointLight(0xffffff, 0, 10, 2); p.userData.fixed = true; set.root.add(p); return p; });
  set.prepare = () => { const fx = [...engine.gfx.lights.list].filter(l => l.fx && l.power > 0); pool.forEach((p, i) => { const l = fx[i]; p.intensity = l ? l.power : 0; if (l) { p.position.copy(l.pos); p.color.copy(l.color); p.distance = l.range; } }); };
  set.skyColor = new THREE.Color(0.35, 0.4, 0.48);
  return set;
}
