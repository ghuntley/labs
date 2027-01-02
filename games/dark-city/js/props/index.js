// Shared prop library: furniture, fittings, small things and what characters hold.
// See README.md beside this file.
import * as THREE from '../vendor/three.js';
import * as assets from '../core/assets.js';
import { PROPS } from '../core/vocab.js';
import { clamp, rng, hash, EASE } from '../core/util.js';
import { LIB, AVG } from './meta.js';
import { TUNE } from './tuning.js';
import { createMaterials, isAtlas } from './material.js';
import { decode, splitGlow, geometry, recolor, merge } from './decode.js';
import { THEMES, scatter } from './clutter.js';

export { TUNE };
export const VARIANTS = Object.fromEntries(Object.entries(LIB).filter(([k]) => !k.includes(':')).map(([k, e]) => [k, e.slice(1)]));
const ALIAS = { shabby: 'poor', cheap: 'poor', worn: 'poor', ordinary: 'plain', normal: 'plain', default: 'plain', rich: 'grand', fancy: 'grand', luxury: 'grand' };
const num = v => (v === true ? 1 : v === false || v == null ? 0 : +v || 0);

// What a numbered or random variant may choose from, where the full list holds one-off pieces.
const MIX = {
  bottle: ['plain', 'wine', 'beer', 'grand', 'poor', 'green'], frame: ['plain', 'grand', 'gent', 'sea', 'flowers', 'city', 'poor'], photo: ['plain', 'grand', 'poor', 'man', 'family'],
  papers: ['plain', 'news', 'letters'], books: ['plain', 'poor', 'grand', 'row'], crate: ['plain', 'poor', 'slatted'], barrel: ['plain', 'poor', 'drum'], boxes: ['plain', 'poor'],
  cup: ['plain', 'poor', 'grand', 'mug'], plate: ['plain', 'poor', 'grand'], files: ['plain', 'poor', 'box'], chair: ['plain', 'poor', 'grand', 'bentwood', 'cane'],
};
// Which channel answers when the stage sends a single value for a prop. Others open if they can.
const DRIVE = { radio: 'on', projector: 'on', fan: 'on', wheelchair: 'on', clockWall: 'clock', clockGrand: 'clock', typewriter: 't', bathtub: 't' };
const _ax = new THREE.Vector3();
const LAMPS = new Set(['bulb', 'lampTable', 'lampFloor', 'lampDesk', 'chandelier', 'sconce', 'ceilingLamp']);

export function pickVariant(id, variant, seed) {
  const list = LIB[id]?.slice(1) || ['plain'];
  const mix = (MIX[id] || list).filter(v => list.includes(v));
  if (typeof variant === 'number') return mix[((Math.floor(variant) % mix.length) + mix.length) % mix.length];
  if (variant === 'any' || variant === 'random') return mix[Math.floor(rng(seed ?? 1)() * mix.length)];
  if (list.includes(variant)) return variant;
  const a = ALIAS[variant];
  return list.includes(a) ? a : list[0];
}

export async function createProps(R) {
  const level = R.q?.level ?? 2, low = level <= 1;
  const mats = await createMaterials(R);
  const models = new Map(), live = new Set(), owned = new Set();
  let clock = 0, driven = false, lastAuto = null;
  const file = b => `props/${b}${low ? '_lo' : ''}.bin`;
  const settings = () => R.settings || {};

  function model(id, v) {
    const key = `${id}.${v}`;
    if (!models.has(key)) models.set(key, assets.pack(file(LIB[id][0])).then(pk => {
      const rec = pk.m[key], age = rec.age ?? TUNE.age[v] ?? 1;
      const parts = rec.parts.map((p, i) => ({ ...p, groups: [...p.g].flatMap(g => {
        if (mats.simple && g === 'c') return [];
        const a = decode(pk, rec, i, g, p.p, age);
        if (mats.simple) flatten(a);
        return splitGlow(a, mats.simple);
      }).map(a => ({ a, geo: geometry(a, mats.simple), tints: new Map() })) }));
      const lo = rec.lo, hi = rec.lo.map((c, i) => c + rec.sc[i] * 65535);
      return { id, v, rec, parts, lo, hi };
    }).catch(e => { models.delete(key); throw e; }));
    return models.get(key);
  }

  // Without textures, pictures take their average colour and occlusion darkens the vertex colours.
  function flatten(a) {
    for (let i = 0; i < a.n; i++) {
      const ao = 0.45 + 0.55 * a.srf[i * 4 + 1];
      let c = null;
      if (a.g === 'o' && isAtlas(a.srf[i * 4])) { const u = a.uv[i * 2], v = a.uv[i * 2 + 1]; c = AVG.find(r => u >= r[0] - 1e-3 && u <= r[2] + 1e-3 && v >= r[1] - 1e-3 && v <= r[3] + 1e-3); }
      for (let j = 0; j < 3; j++) a.col[i * 3 + j] *= ao * (c ? (c[4 + j] / 255) ** 2.2 : 1);
    }
  }

  function tinted(G, color, k) {
    if (!color && k === 1) return G.geo;
    const key = `${color ? color.getHexString() : ''}${k}`;
    if (!G.tints.has(key)) {
      const g = new THREE.BufferGeometry();
      for (const n in G.geo.attributes) g.setAttribute(n, G.geo.attributes[n]);
      g.setAttribute('color', new THREE.BufferAttribute(recolor(G.a, color, k), 3));
      g.setIndex(G.geo.index); g.boundingBox = G.geo.boundingBox; g.boundingSphere = G.geo.boundingSphere;
      G.tints.set(key, g);
    }
    return G.tints.get(key);
  }

  function mesh(geo, g, small) {
    const m = new THREE.Mesh(geo, g === 'e' ? mats.glow(1) : mats.get(g));
    const clear = g === 'g' || g === 'f' || g === 'w';
    m.castShadow = mats.shadows && !clear && g !== 'e' && !small; m.receiveShadow = mats.shadows && !clear;
    if (clear) { m.renderOrder = 2; m.userData.noShadow = true; }
    if (g === 'c' && mats.depth) { m.customDepthMaterial = mats.depth; m.customDistanceMaterial = mats.dist; }
    m.name = g === 'm' ? 'prop_mirror' : 'prop_' + g;
    return m;
  }

  // ---- soft shadow where a prop meets the floor
  let blob = null;
  function contact(M) {
    if (!TUNE.contact || mats.simple || M.rec.mount !== 'floor' || M.rec.contact === 0) return null;
    const w = M.hi[0] - M.lo[0], d = M.hi[2] - M.lo[2], h = M.hi[1];
    if (h < 0.08 || Math.max(w, d) < 0.25) return null;
    if (!blob) {
      const S = 64, px = new Uint8Array(S * S * 4);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = Math.abs((x + 0.5) / S * 2 - 1), v = Math.abs((y + 0.5) / S * 2 - 1), r = Math.hypot(Math.max(u - 0.45, 0), Math.max(v - 0.45, 0)) / 0.55;
        const a = clamp(1 - r, 0, 1); px[(y * S + x) * 4 + 3] = 255 * a * a * (3 - 2 * a);
      }
      const t = new THREE.DataTexture(px, S, S); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
      const mat = new THREE.MeshBasicMaterial({ color: 0, map: t, transparent: true, opacity: TUNE.contactOpacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, fog: false });
      mat.name = 'props_contact'; mat.userData.props = true; mat.userData.noShadow = true;
      blob = { t, mat, geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) };
    }
    const s = new THREE.Mesh(blob.geo, blob.mat), pad = Math.min(0.25, 0.08 + h * 0.1);
    s.scale.set((w + pad * 2) * 1.15, 1, (d + pad * 2) * 1.15); s.position.set((M.lo[0] + M.hi[0]) / 2, 0.004, (M.lo[2] + M.hi[2]) / 2);
    s.name = 'prop_contact'; s.renderOrder = 1; s.raycast = () => {}; s.userData.noShadow = true; s.userData.contact = true; s.userData.fx = true; s.userData.noBake = true;
    return s;
  }

  function build(M, o = {}) {
    const { rec } = M, root = new THREE.Group(); root.name = M.id;
    const color = o.color != null ? new THREE.Color(o.color) : null;
    const r = rng(o.seed ?? hash(M.id));
    const k = o.seed != null && TUNE.varyTone ? 1 + (Math.round(r() * 4) - 2) / 2 * TUNE.varyTone : 1;
    const size = Math.max(M.hi[0] - M.lo[0], M.hi[1] - M.lo[1], M.hi[2] - M.lo[2]);
    const nodes = {}, moving = [], glows = [], mirrors = [];
    for (const p of M.parts) {
      let node = root;
      if (p.n) {
        node = new THREE.Group(); node.name = p.n;
        const up = p.up && nodes[p.up];
        node.position.set(p.p[0] - (up ? up.p[0] : 0), p.p[1] - (up ? up.p[1] : 0), p.p[2] - (up ? up.p[2] : 0));
        (up ? up.node : root).add(node);
        nodes[p.n] = { node, p: p.p };
        moving.push({ d: p, node, base: node.position.clone() });
      }
      for (const G of p.groups) {
        // sets hang their lights inside lamp props, which must not shade them
        const m = mesh(tinted(G, color, k), G.a.g, size < 0.12 || LAMPS.has(M.id) || o.shadow === false);
        if (LAMPS.has(M.id) || o.shadow === false) m.userData.noShadow = true;
        m.userData.kind = rec.kind === 'ceramic' ? 'porcelain' : rec.kind || 'wood';
        if (G.a.g === 'e') glows.push(m);
        else if (!p.n && G.a.g === 'o' && !o.dynamic) { m.userData.batch = true; m.userData.bake = size > 0.4; }
        if (G.a.g === 'm') { m.userData.mirror = true; mirrors.push(m); if (o.reflect ?? (TUNE.mirrors && M.id === 'wallMirror')) R.reflector?.(m, {}); }
        node.add(m);
      }
    }
    if (o.contact !== false) { const c = contact(M); if (c) root.add(c); }
    if (o.dynamic) root.userData.dynamic = true;

    const st = { open: rec.open ?? 0, on: rec.on ?? 1, t: rec.t ?? 0 };
    const goal = { ...st }, ease = {};
    const phase = r() * 100, idle = moving.some(q => q.d.spin || q.d.swing || q.d.orbit);
    const flick = rec.flicker || 0;
    let time = 0, shown = -1, lamp = null;

    const apply = () => {
      const mo = TUNE.idle ? TUNE.idleScale * (settings().motion ?? 1) : 0;
      for (const { d, node, base } of moving) {
        const by = d.by || 'open'; let x = st[by] ?? 0;
        if (d.inv) x = 1 - x;
        if (d.lag) x = clamp((x - d.lag) / (1 - d.lag), 0, 1);
        if (d.show) { node.visible = x >= d.show[0] && x <= d.show[1]; }
        node.position.copy(base); node.rotation.set(0, 0, 0); node.scale.set(1, 1, 1);
        if (d.rot) node.rotation.set(d.rot[0] * x, d.rot[1] * x, d.rot[2] * x);
        if (d.turn) { _ax.set(d.turn[0], d.turn[1], d.turn[2]); const a = _ax.length(); node.quaternion.setFromAxisAngle(_ax.divideScalar(a), a * x); }
        if (d.move) { node.position.x += d.move[0] * x; node.position.y += d.move[1] * x; node.position.z += d.move[2] * x; }
        if (d.scale) node.scale.set(1 + (d.scale[0] - 1) * x, 1 + (d.scale[1] - 1) * x, 1 + (d.scale[2] - 1) * x);
        if (d.hand) node.rotation.z = -((st.t / d.hand) % 1) * Math.PI * 2; // hours per turn
        const run = d.always ? 1 : st.on;
        if (d.spin && run) { const a = time * run; node.rotation.x += d.spin[0] * a; node.rotation.y += d.spin[1] * a; node.rotation.z += d.spin[2] * a; }
        if (d.swing && run) { const s = Math.sin((time + phase) / d.swing[3] * Math.PI * 2) * mo * run; node.rotation.x += d.swing[0] * s; node.rotation.y += d.swing[1] * s; node.rotation.z += d.swing[2] * s; }
        if (d.orbit && run) {
          const a = (time + phase) / d.orbit[1] * Math.PI * 2 * (mo > 0 ? 1 : 0);
          node.position.x += Math.cos(a) * d.orbit[0]; node.position.z += Math.sin(a) * d.orbit[0]; node.position.y += Math.sin(a * 1.7) * d.orbit[0] * 0.25;
          node.rotation.y = -a + Math.sin(time * 9) * 0.12 * mo;
        }
      }
      let g = st.on;
      if (flick && g > 0 && TUNE.flicker) {
        const f = (time + phase) * TUNE.flickerHz, n = Math.sin(f) * 0.5 + Math.sin(f * 2.3 + 1) * 0.3 + Math.sin(f * 0.37) * 0.2;
        g *= 1 - TUNE.flickerDepth * flick * (settings().flash ?? 1) * (0.5 + 0.5 * n) * 2;
      }
      const q = Math.round(g * 8);
      if (q !== shown) { shown = q; const m = mats.glow(q / 8); for (const e of glows) e.material = m; }
      if (ud.light) ud.light.level = g;
      if (lamp) lamp.set({ intensity: ud.light.intensity * g });
    };
    const step = dt => {
      time += dt;
      for (const c in ease) {
        const e = ease[c]; e.t += dt; const x = Math.min(1, e.t / e.over);
        st[c] = x >= 1 ? goal[c] : e.from + (goal[c] - e.from) * (c === 'open' ? EASE.inOutCubic : EASE.linear)(x);
        if (x >= 1) delete ease[c];
      }
      apply();
    };

    const ud = root.userData;
    Object.assign(ud, {
      id: M.id, variant: M.v, size: PROPS[M.id] || M.hi.map((c, i) => +(c - M.lo[i]).toFixed(3)), mount: rec.mount, kind: rec.kind || 'wood',
      bounds: [...M.lo, ...M.hi].map(c => +c.toFixed(3)), state: st,
      // set({ open, on, t, over }) — `over` eases there across that many seconds (true picks a natural pace).
      set(p = {}) {
        if (p.v !== undefined) p = { ...p, ...drive(num(p.v)) };
        else if (p.open !== undefined && p.open === p.t && (p.on === undefined || p.on === p.open) && p.over === undefined && TUNE.stageDrive && o.drive !== false) p = drive(num(p.open));
        for (const c of ['open', 'on', 't']) {
          if (p[c] === undefined) continue;
          const v = c === 't' ? num(p[c]) : clamp(num(p[c]), 0, c === 'on' ? 2 : 1);
          const over = p.over === true ? (c === 'on' ? TUNE.lampFadeSeconds : v > st[c] ? TUNE.openSeconds : TUNE.closeSeconds) : +p.over || 0;
          goal[c] = v;
          if (over > 0 && v !== st[c]) { ease[c] = { from: st[c], t: 0, over }; wake(); } else { st[c] = v; delete ease[c]; }
        }
        apply(); return root;
      },
      update: step,
      dispose() { live.delete(inst); inst.dead = true; lamp?.remove(); lamp = null; root.removeFromParent(); },
    });
    // One value for the whole prop, sent to the channel that suits it.
    function drive(v) {
      const uses = c => moving.some(q => (q.d.by || 'open') === c && (q.d.rot || q.d.turn || q.d.move || q.d.scale || q.d.show));
      const ch = o.drive || DRIVE[M.id] || (uses('open') ? 'open' : uses('t') ? 't' : null);
      if (!ch || ch === 'none') return {};
      if (ch === 'clock') return { t: (rec.t ?? 0) + v };
      if (ch === 'open' && rec.open) return { open: rec.open + (1 - rec.open) * v };
      return { [ch]: v };
    }
    // references to scene objects stay out of the way of Object3D.clone(), which copies userData as JSON
    const hide = (k, get) => Object.defineProperty(ud, k, { get, enumerable: false, configurable: true });
    const parts = Object.fromEntries(Object.entries(nodes).map(([n, q]) => [n, q.node]));
    hide('parts', () => parts); hide('mirrors', () => mirrors); hide('lamp', () => lamp);
    if (rec.light) {
      ud.light = { ...rec.light, pos: [...rec.light.pos], level: st.on };
      // Creates the suggested light in the renderer, following `on`.
      ud.illuminate = (extra = {}) => { lamp?.remove(); const { level: _, ...L } = ud.light; lamp = R.light?.({ type: 'point', ...L, target: L.dir && L.pos.map((c, i) => c + L.dir[i] * 4), parent: root, ...extra }) || null; apply(); return lamp; };
    }
    if (rec.at) ud.anchors = rec.at;
    if (rec.seats) ud.seats = rec.seats;
    if (rec.sfx) ud.sfx = rec.sfx;
    if (rec.fx) ud.emitters = rec.fx;
    for (const k of ['grip', 'axis', 'ramp', 'water', 'beam']) if (rec[k]) ud[k] = rec[k];
    const inst = { root, step, busy: () => !!(idle || flick || Object.keys(ease).length) };
    let first = null;
    // keeps moving even where nobody calls update
    const hook = () => { if (inst.dead) return; if (!live.has(inst) && inst.busy()) live.add(inst); auto(); };
    function wake() {
      live.add(inst);
      first ||= root.getObjectByProperty('isMesh', true);
      if (first) { first.onBeforeRender = hook; first.userData.batch = false; }
    }
    if (idle || flick) wake();
    apply();
    if (o.open !== undefined || o.on !== undefined || o.t !== undefined) ud.set(o);
    return root;
  }

  function tick(dt) {
    clock += dt; mats.tick(clock);
    for (const i of live) { if (!i.root.parent) { if (i.seen) live.delete(i); continue; } i.seen = true; i.step(dt); if (!i.busy()) live.delete(i); }
  }
  function auto() {
    if (driven) return;
    const t = R.shared?.uTime?.value;
    if (typeof t !== 'number' || t === lastAuto) return;
    const dt = lastAuto == null ? 0 : clamp(t - lastAuto, 0, 0.1); lastAuto = t;
    if (dt > 0) tick(dt);
  }

  function fallback(id, o) {
    const [w, h, d] = PROPS[id] || [0.5, 0.5, 0.5], g = new THREE.Group();
    const m = R.box ? R.box(w, h, d, R.material('wood', o.color ? { color: o.color } : {})) : new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial());
    m.position.y = h / 2; g.add(m); Object.assign(g.userData, { id, size: [w, h, d], set() { return g; }, update() {}, dispose() { g.removeFromParent(); }, missing: true });
    return g;
  }

  const resolve = id => (LIB[id] ? id : LIB['c:' + id] ? 'c:' + id : null);

  const api = {
    has: id => !!resolve(id) || id in PROPS,
    ids: () => Object.keys(VARIANTS),
    variants: id => (LIB[resolve(id)] || []).slice(1),
    themes: () => Object.keys(THEMES),
    async preload(ids) {
      const want = (ids || Object.keys(LIB)).map(i => resolve(i) || (LIB['h:' + i] ? 'h:' + i : null)).filter(Boolean);
      await Promise.all([...new Set(want.map(i => LIB[i][0]))].map(b => assets.pack(file(b))));
    },
    async get(id, o = {}) {
      const key = resolve(id);
      if (!key) { console.warn(`props: unknown prop "${id}"`); return fallback(id, o); }
      try { return build(await model(key, pickVariant(key, o.variant, o.seed)), o); }
      catch (e) { console.warn(`props: ${id} failed to load`, e); return fallback(id, o); }
    },
    async held(id, o = {}) {
      const key = 'h:' + id;
      if (!LIB[key]) { console.warn(`props: unknown held item "${id}"`); return fallback(id, o); }
      const g = build(await model(key, pickVariant(key, o.variant, o.seed)), { contact: false, dynamic: true, ...o });
      g.name = id; g.userData.id = id; g.userData.held = true;
      if (!o.frame || o.frame === 'natural') return g;
      // 'axis' runs every item's length along +Z; 'rest' sets it down on y = 0, centred
      const out = new THREE.Group(), ud = g.userData, b = ud.bounds; out.name = id; out.add(g); out.userData = ud;
      if (o.frame === 'axis' && ud.axis) g.quaternion.setFromUnitVectors(new THREE.Vector3(...ud.axis), new THREE.Vector3(0, 0, 1));
      const bb = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
      if (o.frame === 'rest' && (ud.grip === 'hang' || (ud.grip === 'point' && b[4] - b[1] > (b[3] - b[0]) * 1.3))) g.rotation.z = Math.PI / 2;
      g.updateMatrix(); bb.applyMatrix4(g.matrix);
      if (o.frame === 'rest') { const d = new THREE.Vector3(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); g.position.copy(d); g.updateMatrix(); bb.translate(d); }
      ud.bounds = [...bb.min.toArray(), ...bb.max.toArray()].map(c => +c.toFixed(3));
      if (ud.anchors) ud.anchors = Object.fromEntries(Object.entries(ud.anchors).map(([k, p]) => [k, new THREE.Vector3(...p).applyMatrix4(g.matrix).toArray()]));
      const gone = ud.dispose; ud.dispose = () => { gone(); out.removeFromParent(); };
      return out;
    },
    // Scatters small dressing over [x0, z0, x1, z1] and merges it into a few meshes.
    async clutter(theme, area, o = {}) {
      const root = new THREE.Group(); root.name = 'clutter_' + theme;
      const items = scatter(theme, area, { ...o, quality: [0.3, 0.8, 0.75, 1, 1.2][level] ?? 1 }, id => !!LIB[id]);
      const list = (await Promise.all(items.map(async it => {
        const M = await model(it.id, pickVariant(it.id, it.v ?? o.variant ?? Math.floor(it.r * 97), 0)).catch(() => null);
        return M && { it, M };
      }))).filter(Boolean);
      const placed = [], shade = [], m4 = () => new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      for (const { it, M } of list) {
        const m = m4().compose(new THREE.Vector3(it.x, it.y, it.z), q.setFromEuler(e.set(0, it.ry, 0)), new THREE.Vector3(it.s, it.s, it.s));
        for (const p of M.parts) for (const G of p.groups) placed.push({ a: G.a, k: it.k, m: p.n ? m.clone().multiply(m4().makeTranslation(...p.p)) : m });
        const c = o.contact !== false && contact(M);
        if (c) { c.updateMatrix(); shade.push(m.clone().multiply(c.matrix)); }
      }
      if (shade.length) { // every contact shadow in one draw
        const pos = new Float32Array(shade.length * 12), uv = new Float32Array(shade.length * 8), idx = [], v = new THREE.Vector3(), B = blob.geo.attributes;
        shade.forEach((m, i) => { for (let j = 0; j < 4; j++) { v.fromBufferAttribute(B.position, j).applyMatrix4(m).toArray(pos, i * 12 + j * 3); uv[i * 8 + j * 2] = B.uv.getX(j); uv[i * 8 + j * 2 + 1] = B.uv.getY(j); } for (const j of blob.geo.index.array) idx.push(i * 4 + j); });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); owned.add(g);
        const s = new THREE.Mesh(g, blob.mat); s.name = 'prop_contact'; s.renderOrder = 1; s.raycast = () => {}; Object.assign(s.userData, { noShadow: true, contact: true, fx: true, noBake: true, own: true });
        root.add(s);
      }
      const geos = merge(placed).map(a => { const g = geometry(a, mats.simple); owned.add(g); const me = mesh(g, a.g, level < 3); me.userData.batch = a.g === 'o'; me.userData.noBake = true; me.userData.own = true; root.add(me); return g; });
      for (const c of root.children) if (!geos.includes(c.geometry)) geos.push(c.geometry);
      root.userData.items = items.map(({ id, x, y, z, ry }) => ({ id: id.replace('c:', ''), pos: [x, y, z], ry }));
      root.userData.dispose = () => { geos.forEach(g => { g.dispose(); owned.delete(g); }); root.removeFromParent(); };
      return root;
    },
    // Advances easing and idle motion. Optional: props also follow R.shared.uTime on their own.
    update(dt) { driven = true; tick(dt); },
    tune: TUNE,
    refresh() { mats.tick(clock); },
    dispose() {
      for (const i of live) i.root.userData.lamp?.remove();
      live.clear();
      for (const p of models.values()) p.then(M => M.parts.forEach(q => q.groups.forEach(G => { G.geo.dispose(); G.tints.forEach(g => g.dispose()); }))).catch(() => {});
      models.clear(); owned.forEach(g => g.dispose()); owned.clear();
      if (blob) { blob.t.dispose(); blob.mat.dispose(); blob.geo.dispose(); blob = null; }
      mats.dispose(); assets.drop('props/');
    },
  };
  return api;
}
