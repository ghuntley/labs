// Set-building kit: a Geo plus lamps, signage, moving parts and reusable fittings.
import * as THREE from './three.js';
import { Geo, lamp, col } from './geo.js';
import { Atlas } from './signs.js';
import { MODELS, CARDS, PROP_MATS, instance } from './models.js';
import { makeSky } from './sky.js';
import { shaft, weather, sprite, holoMat, beamMat } from './fx.js';
import { rng, hashStr } from '../../core/util.js';
import { roomY, N, S, E, W } from '../../core/world.js';

export { N, S, E, W };
export const NEON = ['#ff5a3a', '#ffb040', '#50c8c0', '#e8d8a0', '#ff7a50', '#80b0e0'];

export class Kit {
  constructor(L, look, q) {
    this.L = L; this.id = L.id; this.v = L.variant; this.mood = look; this.q = q; this.d = q.detail;
    this.g = new Geo(q.detail); this.r = rng(hashStr(L.id));
    this.atlas = new Atlas(q.detail ? 2048 : 1024, hashStr(L.id) + 1);
    Object.assign(this.g.custom, PROP_MATS, { sign: this.atlas.mat, add: this.atlas.addMat, cut: this.atlas.cutMat, soft: this.atlas.softMat, beam: beamMat() }); this.age = 0.5;
    this.lamps = []; this.group = new THREE.Group(); this.ticks = []; this.look = {}; this.tagged = {}; this.doors = {}; this.screens = [];
    this.own = [this.g.custom.beam]; this.steam = []; this.amb = 'room'; this.used = []; this.lampK = 1;
  }
  // ------------------------------------------------------------ basics
  lamp(x, y, z, c = '#ffc890', i = 4, r = 8, o) { const l = lamp(x, y, z, c, i, r, o); this.lamps.push(l); return l; }
  m(name, x, y, z, ry = 0, s = 1, o) { this.g.model(MODELS[name], x, y, z, ry, s, o); return this; }
  // model scaled to a height
  mh(name, x, y, z, h, ry = 0, o) { const md = MODELS[name]; if (md) this.g.model(md, x, y, z, ry, h / md.size[1], o); return this; }
  obj(name, x, y, z, ry = 0, s = 1, o) { const i = instance(name, o); i.position.set(x, y, z); i.rotation.y = ry; i.scale.setScalar(s); this.group.add(i); if (i.userData.mat && !o?.mat && i.userData.mat.userData.u) this.own.push(i.userData.mat); return i; }
  add(o, x = 0, y = 0, z = 0) { o.position.set(x, y, z); this.group.add(o); this.own.push(o); return o; }
  tick(f) { this.ticks.push(f); }
  sky(kind, o) { this.skyMesh = makeSky(kind, o); this.add(this.skyMesh); return this.skyMesh; }
  weather(kind, n, c, box) { return this.add(weather(kind, Math.round(n * this.q.parts), c, box)); }
  shaft(x, y, z, c, r, h, k, top) { if (!this.d) return null; return this.add(shaft(c, r, h, k, top), x, y, z); }
  // One sheet of lit air from edge a-b to edge c-d.
  sheet(a, b, c, d) {
    const g = this.g, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], i = g.v(...a, ...n, 0, 0); g.v(...b, ...n, 1, 0); g.v(...c, ...n, 0, 1); g.v(...d, ...n, 1, 1);
    g.tri(i, i + 1, i + 3); g.tri(i, i + 3, i + 2);
  }
  // A cone of lit dust falling from a lamp.
  cone(x, y, z, c, r = 1.2, h = 3, k = 0.05, top = 0.15) {
    if (!this.d) return; const C = col(c); this.g.set('beam', [C[0] * k, C[1] * k, C[2] * k], { r: 0 });
    for (let i = 0; i < 3; i++) { const a = i * 1.0472, cx = Math.cos(a), cz = Math.sin(a); this.sheet([x - cx * top, y, z - cz * top], [x + cx * top, y, z + cz * top], [x - cx * r, y - h, z - cz * r], [x + cx * r, y - h, z + cz * r]); }
  }
  // Daylight slanting in through a window, in the current wall space.
  slant(w, h, drop, c, k = 0.05, slats = 0, floor = null) {
    if (!this.d) return; const C = col(c), len = drop * 1.25, g = this.g, n = this.d > 1 ? 4 : 2;
    g.set('beam', [C[0] * k, C[1] * k, C[2] * k], { r: 0 });
    for (let i = 0; i < n; i++) { const y = -h / 2 + h * (i + 0.5) / n; this.sheet([-w / 2, y, 0.05], [w / 2, y, 0.05], [-w / 2 * 1.1, y - drop, len], [w / 2 * 1.1, y - drop, len]); }
    g.set('beam', [C[0] * k, C[1] * k, C[2] * k], { r: slats });
    for (let i = 0; i < n; i++) { const x = -w / 2 + w * (i + 0.5) / n; this.sheet([x, h / 2, 0.05], [x, -h / 2, 0.05], [x * 1.1, h / 2 - drop, len], [x * 1.1, -h / 2 - drop, len]); }
    // the patch it throws on the floor
    if (floor !== null) { const q = 1.25, z0 = (drop - h / 2) * q, z1 = (drop + h / 2) * q, y = -drop + 0.02, p = k * 1.6;
      g.set('beam', [C[0] * p, C[1] * p, C[2] * p], { r: 0 }); this.sheet([-w / 2, y, z0 - 0.1], [w / 2, y, z0 - 0.1], [-w * 0.55, y, z1 + 0.4], [w * 0.55, y, z1 + 0.4]); }
  }
  halo(x, y, z, c, s = 1, k = 1) { return this.add(sprite(c, s, k), x, y, z); }
  holo(geo, c, x, y, z, k = 1, o) { return this.add(new THREE.Mesh(geo, holoMat(c, k, o)), x, y, z); }
  // ------------------------------------------------------------ signage
  hang(x, z, w) { if (!this.g.stack.length) (this.hung ||= []).push([x, z, w / 2]); }
  sign(uv, x, y, z, w, h, ry = 0, e = 1.5, o = {}) { const g = this.g; this.hang(x, z, w); g.set(o.cut ? 'cut' : 'sign', o.tint || '#ffffff', { e, r: o.r ?? 0.5, m: o.m || 0 }); g.panel(x, y, z, w, h, ry, uv); return this; }
  glowSign(uv, x, y, z, w, h, ry = 0, e = 3, tint = '#ffffff') { const c = col(tint); this.g.set('add', [c[0] * e, c[1] * e, c[2] * e]); this.g.panel(x, y, z, w, h, ry, uv); return this; }
  decal(uv, x, y, z, w, d, e = 0, o = {}) { const g = this.g; g.set(o.cut ? 'cut' : 'sign', o.tint || '#ffffff', { e, r: o.r ?? 0.9 }); g.quad([x - w / 2, y, z + d / 2], [w, 0, 0], [0, 0, -d], { uv }); return this; }
  // Blended decals on a wall or the floor.
  smudge(uv, x, y, z, w, h, ry = 0, tint = '#ffffff') { this.g.set('soft', tint, { r: 0.9 }); this.g.panel(x, y, z, w, h, ry, uv); return this; }
  spill(uv, x, y, z, w, d, ry = 0, r = 0.9, tint = '#ffffff') { const g = this.g; g.push(x, y, z, ry); g.set('soft', tint, { r }).quad([-w / 2, 0, d / 2], [w, 0, 0], [0, 0, -d], { uv }); g.pop(); return this; }
  contact(x, y, z, w, d, ry = 0) { return this.spill(this.atlas.contact(), x, y + 0.015, z, w * 1.3 + 0.3, d * 1.3 + 0.3, ry, 1); }
  aspect(uv) { return (uv[2] - uv[0]) / (uv[3] - uv[1]); }
  // neon sign of height h with a backing plate and a lamp
  neon(text, c, x, y, z, h, ry = 0, o = {}) {
    const uv = this.atlas.neon(text, c, o), w = h * this.aspect(uv), g = this.g;
    g.push(x, y, z, ry); g.plain('#0c0c10', 0.5, 0.5).box(-w / 2 - 0.05, -h / 2 - 0.05, -0.1, w / 2 + 0.05, h / 2 + 0.05, 0, ''); this.sign(uv, 0, 0, 0.01, w, h, 0, o.e ?? 3); g.pop();
    if (o.light !== 0) this.lamp(x + Math.sin(ry) * 1.2, y, z + Math.cos(ry) * 1.2, c, o.light ?? 5, o.r ?? 9);
    return w;
  }
  boxSign(text, fg, bg, x, y, z, h, ry = 0, o = {}) {
    const uv = this.atlas.box(text, fg, bg, o), w = h * this.aspect(uv), g = this.g;
    g.push(x, y, z, ry); g.plain('#202024', 0.5, 0.5).box(-w / 2 - 0.04, -h / 2 - 0.04, -0.15, w / 2 + 0.04, h / 2 + 0.04, 0, ''); this.sign(uv, 0, 0, 0.01, w, h, 0, o.e ?? 1.6); g.pop();
    if (o.light) this.lamp(x + Math.sin(ry) * 1.2, y, z + Math.cos(ry) * 1.2, o.lc || bg, o.light, 8);
    return w;
  }
  // two-sided blade sign sticking out of a wall that faces ry
  blade(uv, x, y, z, h, ry) {
    const w = h * this.aspect(uv), g = this.g;
    g.push(x, y, z, ry); g.plain('#15151a', 0.5, 0.6).box(-0.06, -h / 2 - 0.04, 0.3, 0.06, h / 2 + 0.04, 0.38 + w, '');
    g.box(-0.02, h / 2 - 0.3, 0, 0.02, h / 2 - 0.25, 0.3, '').box(-0.02, -h / 2 + 0.25, 0, 0.02, -h / 2 + 0.3, 0.3, '');
    this.sign(uv, 0.07, 0, 0.34 + w / 2, w, h, E, 2.6); this.sign(uv, -0.07, 0, 0.34 + w / 2, w, h, W, 2.6); g.pop();
  }
  frame(uv, x, y, z, w, h, ry = 0, c = '#a08040') {
    this.hang(x, z, w);
    const g = this.g; g.push(x, y, z, ry); g.plain(c, 0.35, 0.8).box(-w / 2 - 0.08, -h / 2 - 0.08, 0, w / 2 + 0.08, h / 2 + 0.08, 0.06, 'z'); this.sign(uv, 0, 0, 0.065, w, h, 0, 0.08); g.pop();
  }

  // ------------------------------------------------------------ architecture
  // Build floors, ceilings and walls for every room. styles: name -> {floor, wall, ceil, trim, wains, light, ...}
  rooms(styles) {
    const g = this.g, L = this.L;
    for (const r of L.rooms) {
      const st = r.st = styles[r.style] || styles.plain || {};
      const fl = st.floor || ['cfloor', '#808080'], ce = st.ceil === null ? null : st.ceil || ['plaster', '#808080'];
      if (r.ramp) {
        const X = r.ramp.ax === 'x', len = X ? r.x1 - r.x0 : r.z1 - r.z0, wid = X ? r.z1 - r.z0 : r.x1 - r.x0, rise = r.ramp.y1 - r.y, n = Math.max(2, Math.round(Math.abs(rise) / 0.18));
        g.set(...(st.stair || fl));
        for (let i = 0; i < n; i++) {
          const a = i / n * len, b = (i + 1) / n * len, y = r.y + rise * (i + 0.5) / n, lo = y - Math.abs(rise) / n - 0.05;
          if (X) g.box(r.x0 + a, lo, r.z0, r.x0 + b, y, r.z1, 'yzZ'); else g.box(r.x0, lo, r.z0 + a, r.x1, y, r.z0 + b, 'yxX');
        }
        if (ce) { g.set(...ce); if (X) g.quad([r.x0, r.y + r.h, r.z0], [len, rise, 0], [0, 0, wid]); else g.quad([r.x0, r.y + r.h, r.z0], [wid, 0, 0], [0, rise, len]); }
        g.plain('#3a3632', 0.4, 0.7);
        for (const s of [0.08, wid - 0.08]) { if (X) g.rod([r.x0, r.y + 0.95, r.z0 + s], [r.x1, r.ramp.y1 + 0.95, r.z0 + s], 0.025); else g.rod([r.x0 + s, r.y + 0.95, r.z0], [r.x0 + s, r.ramp.y1 + 0.95, r.z1], 0.025); }
      } else {
        if (st.floor !== null) g.set(...fl).floor(r.x0, r.z0, r.x1, r.z1, r.y, r.open ? { seg: 4 } : {});
        if (ce && !r.open) g.set(...ce).ceil(r.x0, r.z0, r.x1, r.z1, r.y + r.h);
      }
    }
    this.faces = [];
    for (const w of L.walls) {
      const r = w.room, st = r.st, len = w.b - w.a, mid = (w.a + w.b) / 2;
      const x = w.ax === 'x' ? w.c : mid, z = w.ax === 'x' ? mid : w.c, ry = w.ax === 'x' ? (w.dir > 0 ? E : W) : (w.dir > 0 ? S : N);
      const wall = st.wall || ['plaster', '#a0a0a0'];
      if (w.edge) { if (st.edge !== null) { const [m, c] = st.edge || ['concrete', '#808080']; g.push(x, w.lo, z, ry); g.set(m, c).box(-len / 2 - 0.3, -0.5, -0.3, len / 2 + 0.3, r.edge, 0, 'y', { seg: 4 }); g.plain(st.cap || '#6a6660', 0.7).box(-len / 2 - 0.35, r.edge, -0.35, len / 2 + 0.35, r.edge + 0.06, 0.05, '', { seg: 1e9 }); g.pop(); } continue; }
      g.push(x, 0, z, ry);
      if (w.lintel) g.set(...wall).quad([-len / 2, w.lo, 0], [len, 0, 0], [0, w.top - w.lo, 0]);
      else if (Math.abs(w.f0 - w.f1) > 0.01) g.set(...wall).quad([-len / 2, w.lo - 0.3, 0], [len, 0, 0], [0, w.top - w.lo + 0.3, 0]);
      else {
        const y = w.lo, h = w.top - y, wn = st.wains, y0 = wn ? wn[2] : 0;
        if (wn) { g.set(wn[0], wn[1]).quad([-len / 2, y, 0], [len, 0, 0], [0, y0, 0], { ao: 0.25 }); g.plain(st.trim || '#2a2018', 0.5).box(-len / 2, y + y0 - 0.03, 0, len / 2, y + y0 + 0.04, 0.04, 'zxX', { flat: 1 }); }
        g.set(...wall).quad([-len / 2, y + y0, 0], [len, 0, 0], [0, h - y0, 0], { ao: wn ? 0 : 0.25 });
        if (st.trim) { g.plain(st.trim, 0.5).box(-len / 2, y, 0, len / 2, y + 0.14, 0.03, 'zyxX', { flat: 1 }); g.box(-len / 2, y + h - 0.15, 0, len / 2, y + h, 0.08, 'zYxX', { flat: 1 }); g.box(-len / 2, y + h - 0.19, 0, len / 2, y + h - 0.15, 0.04, 'zYxX', { flat: 1 }); }
        if (this.age > 0.3 && len > 0.8 && !r.open) for (let u = -len / 2; u < len / 2 - 0.1; u += 3) { const sw = Math.min(3, len / 2 - u), sh = 0.25 + this.age * 0.6; const b0 = st.trim ? 0.14 : 0; this.smudge(this.atlas.skirt(), u + sw / 2, y + b0 + sh / 2, 0.01, sw, sh); }
        this.faces.push({ x, y, z, ry, len, h, room: r, outer: !!w.outer, w });
      }
      g.pop();
    }
    // frames and doors
    const seen = new Set();
    for (const o of L.openings || []) {
      if (seen.has(o.g)) continue; seen.add(o.g);
      const len = o.b - o.a, mid = (o.a + o.b) / 2, x = o.ax === 'x' ? o.c : mid, z = o.ax === 'x' ? mid : o.c, ry = o.ax === 'x' ? E : S, h = o.gt - o.lo;
      g.push(x, o.lo, z, ry); g.plain(o.room.st.frame || o.room.st.trim || '#3a3028', 0.5);
      g.box(-len / 2, 0, -0.1, -len / 2 + 0.07, h, 0.1, 'y').box(len / 2 - 0.07, 0, -0.1, len / 2, h, 0.1, 'y').box(-len / 2 - 0.05, h - 0.05, -0.11, len / 2 + 0.05, h + 0.08, 0.11, '');
      g.pop();
      if (o.g.door) this.makeDoor(L.doors[o.g.door], x, o.lo, z, ry, len - 0.1, h - 0.04);
    }
    for (const r of L.rooms) if (!r.open && r.st.light) this.lightRoom(r, r.st.light);
    for (const m of Object.values(L.marks)) if (m.door) { this.door(m.door[0], m.door[1], m.door[2], { mat: 'wood', c: '#a08068', y: m.y, w: 1.2 }); this.reserve(m.door[0], m.door[1], 1.2); }
  }
  lightRoom(r, [c, i = 3, gap = 5, kind = 'panel', chance = 1]) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, nx = Math.max(1, Math.round(w / gap)), nz = Math.max(1, Math.round(d / gap));
    const box = [r.x0 - 0.3, r.z0 - 0.3, r.x1 + 0.3, r.z1 + 0.3];
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const x = r.x0 + (a + 0.5) * w / nx, z = r.z0 + (b + 0.5) * d / nz, f = roomY(r, x, z), top = f + r.h, on = this.r() < chance && this.lampK > 0.05;
      const y = Math.min(top, f + (r.st.lightH || 99)), o = { box, yr: [f - 0.5, top + 0.5], down: kind === 'none' ? 0 : 0.7 }, R = Math.max(gap * 1.8, Math.hypot(w / nx, d / nz) * 0.9 + 4, 7), I = i * this.lampK;
      if (kind === 'panel') { if (on) this.g.glow(c, 2.5 * Math.min(1, this.lampK + 0.3), chance < 1 && this.r() < 0.3 ? this.r() : 0); else this.g.plain('#55554e', 0.6); this.g.box(x - 0.6, top - 0.05, z - 0.2, x + 0.6, top - 0.005, z + 0.2, 'Y'); }
      else if (kind === 'bulb') { this.g.plain('#111').rod([x, top, z], [x, top - 0.4, z], 0.008, 4); if (on) this.g.glow(c, 6, chance < 1 && this.r() < 0.4 ? this.r() : 0); else this.g.plain('#666'); this.g.sphere(x, top - 0.45, z, 0.06, 8); }
      else if (kind === 'dome') { if (on) this.g.glow(c, 3); else this.g.plain('#777'); this.g.cyl(x, top - 0.1, z, 0.25, 0.1, 16, 0.25, 2); }
      else if (kind === 'hang') { this.m('hlamp', x, y - 1.35, z, 0, 1, { e: on ? 1 : 0 }); if (y < top) this.g.plain('#111').rod([x, y, z], [x, top, z], 0.01, 4); }
      if (on) this.lamp(x, Math.min(y, top) - (kind === 'hang' ? 1.5 : 0.5), z, c, I, R, o);
      if (on && !r.ramp && (kind === 'hang' || (kind === 'panel' && (r.h > 5 || (chance < 1 && this.age > 0.6))) || (kind === 'bulb' && this.age > 0.7))) {
        const sy = kind === 'hang' ? y - 1.3 : top - (kind === 'bulb' ? 0.45 : 0.05), sh = sy - f;
        this.cone(x, sy, z, c, sh * 0.45, sh, (kind === 'hang' ? 0.05 : 0.03) * Math.min(1, this.lampK + 0.2), kind === 'panel' ? 0.4 : 0.12);
      }
    }
    // light bounced around the room
    if (this.lampK > 0.05) { const fc = col((r.st.floor || [0, '#808080'])[1]), fm = Math.max(...fc, 0.01), lc = col(c), bc = lc.map((v, j) => v * (0.7 + 0.3 * fc[j] / fm)); const f0 = Math.min(r.y, r.ramp?.y1 ?? r.y), f1 = Math.max(r.y, r.ramp?.y1 ?? r.y) + r.h; this.lamp((r.x0 + r.x1) / 2, f0 + 1.5, (r.z0 + r.z1) / 2, bc, 0.035 * i * this.lampK * (0.4 + 0.6 * chance), 1e3, { amb: 1, noReal: true, box, yr: [f0 - 0.5, f1 + 0.5] }); }
  }
  makeDoor(d, x, y, z, ry, w, h) {
    const pivot = new THREE.Group(); pivot.position.set(x, y, z); pivot.rotation.y = ry;
    const hinge = new THREE.Group(); hinge.position.x = -w / 2; pivot.add(hinge);
    const mat = new THREE.MeshStandardMaterial({ color: '#5a4636', roughness: 0.7 }), knob = new THREE.MeshStandardMaterial({ color: '#a89878', metalness: 1, roughness: 0.35 });
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), mat); leaf.position.set(w / 2, h / 2, 0); leaf.castShadow = leaf.receiveShadow = true; hinge.add(leaf);
    for (const [py, ph] of [[h * 0.7, h * 0.36], [h * 0.25, h * 0.3]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(w * 0.66, ph, 0.08), mat); p.position.set(w / 2, py, 0); hinge.add(p); }
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), knob); k.scale.z = 3; k.position.set(w - 0.1, 1.02, 0); hinge.add(k);
    this.group.add(pivot); this.own.push(pivot);
    const o = this.doors[d.id] = { d, hinge, a: d.open ? 1 : 0, mat };
    hinge.rotation.y = -o.a * 1.75;
  }
  reserve(x, z, r) { this.used.push([x, z, r]); }
  isFree(x, z, r = 0.5) {
    if (this.used.some(u => Math.hypot(u[0] - x, u[1] - z) < u[2] + r)) return false;
    return !this.L.solids.some(s => s.kind !== 'door' && x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r);
  }
  // A window drawn on a wall, with a painted view and daylight spilling in.
  window(x, y, z, w, h, ry, kind = 'day', o = {}) {
    const g = this.g, dark = kind === 'night', e = o.e ?? (dark ? 1.1 : kind === 'dusk' ? 1.0 : 1.05);
    this.reserve(x, z, w / 2 + 0.2);
    g.push(x, y, z, ry);
    { const uv = this.atlas.view(kind).slice(), span = uv[2] - uv[0], want = Math.min(1, w / h / 2), off = (1 - want) * ((Math.abs(x * 0.37 + z * 0.61)) % 1); uv[0] += span * off; uv[2] = uv[0] + span * want;
      this.sign(uv, 0, 0, 0.02, w, h, 0, e, { r: 0.85, tint: '#c8c8c8' }); }
    g.plain(o.frame || '#3a3630', 0.5);
    g.box(-w / 2 - 0.07, -h / 2 - 0.07, 0, w / 2 + 0.07, -h / 2, 0.12, 'z').box(-w / 2 - 0.07, h / 2, 0, w / 2 + 0.07, h / 2 + 0.07, 0.08, 'z').box(-w / 2 - 0.07, -h / 2, 0, -w / 2, h / 2, 0.08, 'z').box(w / 2, -h / 2, 0, w / 2 + 0.07, h / 2, 0.08, 'z');
    const n = Math.max(1, Math.round(w / 1.1)); for (let i = 1; i < n; i++) { const px = -w / 2 + i * w / n; g.box(px - 0.025, -h / 2, 0, px + 0.025, h / 2, 0.06, 'z'); }
    if (o.blinds) { g.plain('#b8b0a0', 0.7); for (let py = h / 2; py > h / 2 - h * o.blinds; py -= 0.07) g.box(-w / 2, py - 0.04, 0.08, w / 2, py, 0.1, 'z'); }
    if (!dark && o.rays !== 0) { const fl = this.L.floorAt(x + Math.sin(ry) * 0.5, z + Math.cos(ry) * 0.5); this.slant(w, h, Math.min(y - fl, 6), { day: '#e8dcc0', morning: '#ffd8a8', dusk: '#ff9050', seattle: '#d0e0f0' }[kind] || '#e8dcc0', (o.rays ?? 0.13) * (0.7 + this.age * 0.6), o.blinds ? 9 : 0, y - fl < 6 ? 1 : null); }
    if (this.age > 0.4 && !o.curtain) this.smudge(this.atlas.stain(1), 0, -h / 2 - 0.45, 0.012, w * 0.9, 0.8);
    if (o.curtain) { g.set('fabric', o.curtain); for (const s of [-1, 1]) g.surf(32, 3, (u, v) => [s * (w / 2 - 0.1) + (u - 0.5) * 0.6 * (0.85 + 0.15 * v), -h / 2 - 0.5 + v * (h + 0.8), 0.16 + Math.sin(u * 25) * 0.035], { su: 0.8, sv: h + 0.8, shade: u => 0.75 + 0.25 * Math.sin(u * 25) }); g.plain('#222').rod([-w / 2 - 0.5, h / 2 + 0.3, 0.16], [w / 2 + 0.5, h / 2 + 0.3, 0.16], 0.015); }
    g.pop();
    const c = { day: '#d8d0c0', morning: '#f0d8b8', dusk: '#e08850', night: '#6070a0', seattle: '#c8d8e8' }[kind];
    const nx = Math.sin(ry), nz = Math.cos(ry), rm = this.L.roomAt(x + nx * 0.5, z + nz * 0.5);
    this.lamp(x + nx * 1.6, y, z + nz * 1.6, c, (o.i ?? (dark ? 1.2 : kind === 'dusk' ? 2.5 : 3.5)) * 0.9, (o.r ?? 7) + 2, rm ? { f: 0.2, real: 1.2, noAir: 1, box: [rm.x0 - 0.3, rm.z0 - 0.3, rm.x1 + 0.3, rm.z1 + 0.3], yr: [rm.y - 0.5, rm.y + rm.h + 0.5] } : {});
  }
  // Run f in wall space: x along the wall, z out into the room.
  on(x, z, ry, f, y = 0) { this.g.push(x, y, z, ry); f(this.g); this.g.pop(); }
  // doorway drawn on a wall
  door(x, z, ry, { w = 1.1, h = 2.2, c = '#3a3a40', mat = 'metal', frame = '#202024', light = null, double = false, y = 0 } = {}) {
    this.reserve(x, z, w / 2 + 0.3);
    this.on(x, z, ry, g => {
      g.plain(frame, 0.5, 0.4).box(-w / 2 - 0.1, 0, 0, w / 2 + 0.1, h + 0.1, 0.06, 'zy');
      g.set(mat, c).box(-w / 2, 0, 0, w / 2, h, 0.08, 'zy');
      if (double) g.plain('#080808').box(-0.01, 0, 0.08, 0.01, h, 0.085, 'z');
      else { g.chrome().box(w / 2 - 0.2, 1.0, 0.08, w / 2 - 0.08, 1.04, 0.14, 'z');
        if (this.d) { g.set(mat, c); for (const [py, ph] of [[1.25, 0.65], [0.25, 0.75]]) g.box(-w / 2 + 0.14, py, 0.08, w / 2 - 0.26, py + Math.min(ph, h - py - 0.15), 0.11, 'z'); } }
      if (light) g.glow(light, 4).box(w / 2 + 0.2, 1.2, 0, w / 2 + 0.3, 1.35, 0.04, 'z');
    }, y);
  }
  // lit window on a wall
  win(x, y, z, w, h, ry, c = '#ffc890', { e = 1.5, on = 1, cols = 1, rows = 1, frame = '#1a1a1e', flick = 0 } = {}) {
    const g = this.g; g.push(x, y, z, ry);
    if (frame) g.plain(frame, 0.6).box(-w / 2 - 0.06, -h / 2 - 0.06, 0, w / 2 + 0.06, h / 2 + 0.06, 0.04, 'z');
    const o = Math.floor(this.r() * 50);
    g.set('win', c, { e, r: on, m: flick, w: this.r() * 10 }).panel(0, 0, 0.05, w, h, 0, [o, o, o + cols, o + rows]);
    g.pop();
  }
  // ceiling light panel
  panelLight(x, y, z, w = 1.2, d = 0.4, c = '#e0ecff', i = 4, r = 8, e = 3) { this.g.glow(c, e).box(x - w / 2, y - 0.04, z - d / 2, x + w / 2, y - 0.005, z + d / 2, 'Y'); this.lamp(x, y - 0.4, z, c, i, r, { down: 0.7 }); }
  hangLamp(x, y, z, top, c = '#ffc080', i = 4, r = 7) {
    const g = this.g; g.plain('#111', 0.5).rod([x, y + 0.2, z], [x, top, z], 0.01, 4);
    g.plain('#2a2c2e', 0.4, 0.8).lathe(x, y, z, [[0.25, 0], [0.08, 0.18], [0.03, 0.25]], 12); g.lathe(x, y, z, [[0.25, 0], [0.08, 0.18]], 12, { inside: true });
    g.glow(c, 6).sphere(x, y + 0.04, z, 0.07, 8); this.lamp(x, y - 0.3, z, c, i, r);
  }
  sconce(x, y, z, ry, c = '#ffc080', i = 3, r = 6) {
    this.hang(x, z, 0.3);
    const g = this.g; g.push(x, y, z, ry); g.plain('#a08040', 0.3, 1).box(-0.06, -0.15, 0, 0.06, 0.15, 0.05, 'z'); g.glow(c, 4).cyl(0, -0.05, 0.15, 0.08, 0.2, 10, 0.06); g.pop();
    this.lamp(x + Math.sin(ry) * 0.6, y, z + Math.cos(ry) * 0.6, c, i, r);
  }
  strip(x0, y, z0, x1, z1, c, e = 4, t = 0.04) { this.g.glow(c, e).box(Math.min(x0, x1) - t / 2, y - t / 2, Math.min(z0, z1) - t / 2, Math.max(x0, x1) + t / 2, y + t / 2, Math.max(z0, z1) + t / 2, ''); }
  pipes(a, b, n = 3, c = '#5a5e64', r = 0.05) {
    const g = this.g; g.plain(c, 0.45, 0.8);
    const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]);
    for (let i = 0; i < n; i++) { const o = i * r * 3, rr = r * (0.6 + this.r() * 0.8); g.rod([a[0] + (alongX ? 0 : o), a[1], a[2] + (alongX ? o : 0)], [b[0] + (alongX ? 0 : o), b[1], b[2] + (alongX ? o : 0)], rr, 8); }
  }
  rail(x0, z0, x1, z1, y = 0, h = 1, c = '#2a2c30', gap = 1.5) {
    const g = this.g, len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / gap)); g.plain(c, 0.4, 0.8);
    g.rod([x0, y + h, z0], [x1, y + h, z1], 0.03).rod([x0, y + h * 0.5, z0], [x1, y + h * 0.5, z1], 0.015);
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; g.rod([x, y, z], [x, y + h, z], 0.025); }
  }
  trash(x, z, n = 3, y = 0) { for (let i = 0; i < n; i++) this.m('bag', x + this.r.range(-0.5, 0.5), y, z + this.r.range(-0.5, 0.5), this.r() * 6, this.r.range(0.9, 1.4)); }
  tufts(x0, z0, x1, z1, n, s = 0.7, tint = '#ffffff', card = 'grass0') {
    const c = CARDS[card], g = this.g; if (!c) return; n = Math.round(n * (this.d ? (this.d > 1 ? 1 : 0.5) : 0.2)); g.set('propCut', tint, { w: 1 });
    for (let i = 0; i < n; i++) { const x = this.r.range(x0, x1), z = this.r.range(z0, z1), h = s * this.r.range(0.6, 1.3), ry = this.r() * 3, yy = this.L.floorAt(x, z); const b = g.cur.nv; g.panel(x, yy + h / 2 - 0.03, z, h, h, ry, c.slice(0, 4)); for (let j = b; j < g.cur.nv; j++) { g.cur.n[j * 3] = 0; g.cur.n[j * 3 + 1] = 1; g.cur.n[j * 3 + 2] = 0; } }
  }

  // ------------------------------------------------------------ city
  // A tower block with window bands.
  tower(x, z, w, d, h, { c = '#3a3e46', mat = 'concrete', lit = '#ffc890', on = 0.4, e = 1.2, y = 0, beacon = true, fl = 3.5, crown = 0 } = {}) {
    const g = this.g, F = { seg: 1e9, flat: 1 }; g.set(mat, c).box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, 'y', F);
    const top = y + h + (crown ? this.crown(x, y + h, z, w, d, c, mat, crown, y, fl) : 0);
    const rows = Math.max(1, Math.floor(h / fl)), seed = this.r() * 20;
    g.set('win', lit, { e, r: on, w: seed });
    if (on > 0) { const face = (fx, fz, fw, ry) => { const cols = Math.max(1, Math.floor(fw / 2.5)); g.panel(fx, y + h / 2, fz, fw - 1, rows * fl - 1, ry, [0, 0, cols, rows]); };
    face(x, z + d / 2 + 0.05, w, S); face(x, z - d / 2 - 0.05, w, N); face(x + w / 2 + 0.05, z, d, E); face(x - w / 2 - 0.05, z, d, W); }
    else { g.plain('#3a4450', 0.2, 0.8); for (let yy = y + 3; yy < y + h - 3; yy += fl * 1.5) g.box(x - w / 2 - 0.05, yy, z - d / 2 - 0.05, x + w / 2 + 0.05, yy + fl * 0.6, z + d / 2 + 0.05, 'yY', F); }
    if (beacon && h > 30) g.glow('#ff2010', 8, this.r()).cbox(x + (crown ? w / 2 : 0), y + h + (crown ? 0.9 : 0), z + (crown ? d / 2 : 0), 0.8, 0.8, 0.8);
    return top;
  }
  // Rooftop plant, setbacks, masts and ledges that break up a tower's outline. level 2 adds ledges and fins.
  crown(x, top, z, w, d, c, mat, level, y, fl) {
    const g = this.g, F = { seg: 1e9, flat: 1 }, r = this.cr ||= rng(hashStr(this.id) + 7), C = col(c), dark = [C[0] * 0.7, C[1] * 0.7, C[2] * 0.7];
    const kind = r.int(0, 4); let up = 1;
    g.set(mat, c);
    g.box(x - w / 2 - 0.4, top - 0.8, z - d / 2 - 0.4, x + w / 2 + 0.4, top + 0.9, z + d / 2 + 0.4, '', F); // cornice
    if (kind === 0 || kind === 3) { const s1 = r.range(0.6, 0.8), h1 = r.range(4, 12); g.box(x - w * s1 / 2, top, z - d * s1 / 2, x + w * s1 / 2, top + h1, z + d * s1 / 2, 'y', F);
      g.box(x - w * s1 / 4, top + h1, z - d * s1 / 4, x + w * s1 / 4, top + h1 + h1 * 0.6, z + d * s1 / 4, 'y', F);
      up = h1 * 1.6;
      if (kind === 3) { const m = r.range(10, 24); up += m; g.plain('#3a3a3c', 0.6, 0.5).cyl(x, top + h1 * 1.6, z, 0.7, m, 5, 0.1, false); g.glow('#ff2010', 6, r()).cbox(x, top + h1 * 1.6 + 9, z, 1, 1, 1); } }
    else if (kind === 1) { // water tank on legs
      up = 10.5;
      const tx = x + w * 0.2, tz = z - d * 0.15; g.plain('#4a4038', 0.9).cyl(tx, top + 4, tz, 2.6, 4.5, 10).cyl(tx, top + 8.5, tz, 2.8, 1.8, 10, 0.2, false);
      g.plain('#222', 0.7); for (const [a, b] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) g.box(tx + a - 0.15, top, tz + b - 0.15, tx + a + 0.15, top + 4, tz + b + 0.15, 'yY', F);
      g.set(mat, dark).box(x - w * 0.35, top, z - 2, x - w * 0.35 + 5, top + 3.5, z + 3, 'y', F);
    } else if (kind === 2) { // billboard frame
      up = 9;
      g.plain('#2a2a2c', 0.7).box(x - w * 0.35, top + 3, z - 0.3, x + w * 0.35, top + 9, z + 0.3, '', F);
      for (const a of [-0.25, 0, 0.25]) g.box(x + w * a - 0.2, top, z - 0.2, x + w * a + 0.2, top + 3, z + 0.2, 'yY', F);
      if (this.night && r() < 0.5) { // a lit hoarding: a dim field with a few bright bars
        const nc = r.pick(NEON); g.glow(nc, 0.15).box(x - w * 0.33, top + 3.4, z - 0.35, x + w * 0.33, top + 8.6, z + 0.35, 'yY', F); g.glow(nc, 1.4);
        for (let j = 0; j < 3; j++) { const a = x - w * 0.28 + (j === 1 ? w * 0.1 : 0), b = a + w * r.range(0.2, 0.42); g.box(a, top + 4.2 + j * 1.4, z - 0.45, b, top + 4.9 + j * 1.4, z + 0.45, 'yY', F); } }
    } else { g.set(mat, dark); for (let i = 0; i < 4; i++) { const a = x + r.range(-0.35, 0.25) * w, b = z + r.range(-0.35, 0.25) * d, s = r.range(2, 5); g.box(a, top, b, a + s, top + r.range(1.5, 5), b + s * 0.8, 'y', F); }
      up = r.range(8, 18); g.plain('#333', 0.6).rod([x, top, z], [x, top + up, z], 0.25, 4); }
    if (level > 1) {
      g.set(mat, dark);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + a * w / 2 - 0.6, y, z + b * d / 2 - 0.6, x + a * w / 2 + 0.6, top, z + b * d / 2 + 0.6, 'yY', F);
      for (let yy = top - fl * 4; yy > y + 8; yy -= fl * 4) g.box(x - w / 2 - 0.35, yy, z - d / 2 - 0.35, x + w / 2 + 0.35, yy + 0.6, z + d / 2 + 0.35, '', F);
      if (r() < 0.5) for (let i = 1; i < 4; i++) { const a = x - w / 2 + w * i / 4, b = z - d / 2 + d * i / 4; g.box(a - 0.25, y, z - d / 2 - 0.5, a + 0.25, top, z + d / 2 + 0.5, 'yY', F).box(x - w / 2 - 0.5, y, b - 0.25, x + w / 2 + 0.5, top, b + 0.25, 'yY', F); }
    }
    return up;
  }
  skyline(cx, cz, r0, r1, n, o = {}) {
    n = Math.round(n * (this.d ? 1 : 0.5));
    for (let i = 0; i < n; i++) {
      const a = (o.a0 ?? 0) + this.r() * ((o.a1 ?? 6.283) - (o.a0 ?? 0)), d = this.r.range(r0, r1), h = this.r.range(o.h0 ?? 30, o.h1 ?? 140) * (0.6 + d / r1 * 0.6);
      this.tower(cx + Math.cos(a) * d, cz + Math.sin(a) * d, this.r.range(15, 35), this.r.range(15, 35), h, { y: o.y ?? -5, fl: 5, ...o });
    }
  }
  // One street frontage in wall space. kind: shop | shutter | door | blank
  front(x, z, ry, w, h, { kind = 'shop', mat = 'concrete', c = '#707070', glow = '#ffc890', i = 0, sign = null, neon = null, nc = '#ffb040', lit = 1, upper = true, awning = null, goods = true, occ = 0.15 } = {}) {
    const g = this.g, r = this.r, gh = 3.4, D = 8;
    g.push(x, 0, z, ry);
    g.set(mat, c).box(-w / 2, 0, -D, w / 2, h, 0, 'yz', { seg: 3, flat: 1 });
    g.plain('#2a2a2e', 0.6).box(-w / 2, gh, 0, w / 2, gh + 0.25, 0.25, 'z');
    if (this.d) { // cornice, drainpipe, rooftop clutter
      const q = this.cr ||= rng(hashStr(this.id) + 7), C = col(c);
      g.set(mat, [C[0] * 0.8, C[1] * 0.8, C[2] * 0.8]).box(-w / 2, h - 0.5, 0, w / 2, h + 0.3, 0.45, 'z', { seg: 1e9 }).box(-w / 2, h - 0.8, 0, w / 2, h - 0.5, 0.2, 'z', { seg: 1e9, flat: 1 });
      g.box(-w / 2, 0, 0, -w / 2 + 0.3, gh, 0.18, 'zy', { seg: 1e9 });
      g.plain('#3a3632', 0.5, 0.6).rod([w / 2 - 0.2, 0, 0.1], [w / 2 - 0.2, h - 0.8, 0.1], 0.06, 6);
      const t = q();
      if (t < 0.3) { g.plain('#4a4038', 0.9).cyl(0, h + 2, -4, 1.4, 2.6, 10).cyl(0, h + 4.6, -4, 1.5, 1, 10, 0.1, false); g.plain('#222'); for (const [a, b] of [[-1, -5], [1, -5], [-1, -3], [1, -3]]) g.rod([a, h, b], [a, h + 2, b], 0.08, 4); }
      else if (t < 0.6) { g.set('brick', '#a09890').cbox(w / 4, h, -3, 1, 2.2, 1); g.plain('#333').rod([-w / 4, h, -2], [-w / 4, h + 5, -2], 0.05, 4).rod([-w / 4 - 0.8, h + 4, -2], [-w / 4 + 0.8, h + 4, -2], 0.03, 4).rod([-w / 4 - 0.5, h + 4.6, -2], [-w / 4 + 0.5, h + 4.6, -2], 0.03, 4); }
      else g.set('concrete', '#6a665e').cbox(0, h, -4, 3, 2.5, 3);
      if (kind === 'blank' || kind === 'door') { for (let u = -w / 2 + 1; u < w / 2 - 1; u += 2.5) { if (kind === 'door' && Math.abs(u) < 1.6) continue; if (q() < 0.6) this.sign(this.atlas.poster(q.int(0, 3)), u, 1.6 + q.range(-0.1, 0.2), 0.015, 0.7, 1, 0, 0.03, { tint: '#c8c0b0' }); } }
      if (kind !== 'shop') for (let u = -w / 2; u < w / 2 - 0.5; u += 3) { const sw = Math.min(3, w / 2 - u); this.smudge(this.atlas.skirt(), u + sw / 2, 0.5, 0.075, sw, 1); }
      if (kind === 'shutter') this.smudge(this.atlas.stencil(q.pick(['CLOSED', 'NO ENTRY', 'KEEP OUT', 'CONDEMNED']), '#a83a2a'), q.range(-1, 1), 1.5, 0.08, 2.2, 0.55);
    }
    const iw = w - 0.8;
    if (kind === 'shop') {
      g.plain('#151518', 0.5, 0.5).box(-iw / 2 - 0.08, 0, 0, iw / 2 + 0.08, 2.7, 0.08, 'zy');
      const bays = Math.max(1, Math.round(iw / (goods ? 1.9 : 1.5))), bw = iw / bays;
      if (goods) for (let k = 0; k < bays; k++) { const n = (i + (i % 2) * (k % 2)) % 6, uv = this.atlas.goods(n, n !== 1 && n !== 5); this.sign(k % 2 ? [uv[2], uv[1], uv[0], uv[3]] : uv, -iw / 2 + (k + 0.5) * bw, 1.5, 0.09, bw, 2.2, 0, 1.0 * lit, { r: 0.2 }); }
      else { const o = r.int(0, 40); g.set('win', glow, { e: 1.6 * lit, r: 1, w: i }).panel(0, 1.5, 0.09, iw, 2.2, 0, [o, o, o + 1, o + 1]); }
      g.plain('#151518', 0.5, 0.5); for (let k = 1; k < bays; k++) { const px = -iw / 2 + k * bw; g.box(px - 0.04, 0.4, 0.08, px + 0.04, 2.6, 0.14, 'z'); }
      g.box(-iw / 2 - 0.1, 0.34, 0, iw / 2 + 0.1, 0.42, 0.2, 'z');
    } else if (kind === 'shutter') g.set('shutter', r.pick(['#6a7078', '#7a5a50', '#5a6a60', '#808080'])).box(-iw / 2, 0, 0, iw / 2, 2.7, 0.06, 'zy');
    else if (kind === 'door') { g.plain('#101012', 0.5).box(-0.8, 0, 0, 0.8, 2.5, 0.05, 'zy'); g.glow(glow, 1.2 * lit).box(-0.65, 0, 0.05, 0.65, 2.35, 0.06, 'z'); g.plain('#1a1a1a').box(-0.03, 0, 0.06, 0.03, 2.35, 0.08, 'z'); }
    if (awning) { g.set('fabric', awning); g.quad([-iw / 2, 2.5, 1.1], [iw, 0, 0], [0, 0.5, -1.1]); g.quad([iw / 2, 2.5, 1.1], [-iw, 0, 0], [0, 0.5, -1.1]); }
    const signed = sign ? 1.8 : neon ? 1.6 : 0;
    if (upper) for (let y = gh + 1.6; y < h - 1; y += 3.2) {
      const n = Math.max(1, Math.floor(w / 2.4));
      for (let k = 0; k < n; k++) {
        const px = -w / 2 + (k + 0.5) * w / n, o = r.int(0, 60);
        g.plain('#1a1a1c', 0.6).box(px - 0.75, y - 0.8, 0, px + 0.75, y + 0.8, 0.05, 'z');
        g.set('win', r.pick(['#ffc890', '#ffd8a8', '#a8c8ff', '#ff9060']), { e: 1.3 * lit, r: occ, w: r() * 9 }).panel(px, y, 0.06, 1.35, 1.45, 0, [o, o, o + 1, o + 1]);
        const clear = y > gh + 2 || Math.abs(px) > signed + 0.5;
        if (this.d) { g.plain('#5a5650', 0.8).box(px - 0.85, y - 0.92, 0, px + 0.85, y - 0.8, 0.18, 'z', { flat: 1 }); if (this.d > 1 && (k + i) % 3 === 0 && clear) this.smudge(this.atlas.stain(k % 2), px, y - 1.6, 0.015, 1.3, 1.4); }
        if (this.d && r() < 0.25 && clear) { g.plain('#8a8c88', 0.6, 0.3).box(px - 0.4, y - 1.5, 0, px + 0.4, y - 0.95, 0.4, 'z'); g.plain('#222').box(px - 0.3, y - 1.42, 0.4, px + 0.15, y - 1.03, 0.41, 'z'); }
      }
      if (this.d && r() < 0.3 && (y > gh + 2 || !signed)) { g.plain('#333', 0.5, 0.7).box(-w / 2 + 0.3, y - 1.1, 0, w / 2 - 0.3, y - 1.0, 0.8, 'z'); g.box(-w / 2 + 0.3, y - 0.1, 0.76, w / 2 - 0.3, y - 0.05, 0.8, ''); for (let px = -w / 2 + 0.3; px < w / 2 - 0.2; px += 0.5) g.box(px, y - 1, 0.77, px + 0.03, y - 0.1, 0.8, 'yY'); }
    }
    if (sign) this.boxSign(sign[0], sign[1], sign[2], 0, gh + 0.75, 0.3, 0.8, 0, { e: 1.5 * lit });
    if (neon) { if (sign) this.neon(neon, nc, -iw / 4, 2.15, 0.2, 0.45, 0, { light: 0, e: 3 * lit }); else this.neon(neon, nc, 0, gh + 0.8, 0.3, 0.9, 0, { light: 0, e: 3 * lit }); }
    g.pop();
    const ox = Math.sin(ry), oz = Math.cos(ry);
    if (lit > 0.2 && (kind === 'shop' || kind === 'door')) this.lamp(x + ox * 1.5, 2.2, z + oz * 1.5, glow, (this.night ? 4 : 2.5) * lit, this.night ? 9 : 7);
    if (lit > 0.2 && neon) this.lamp(x + ox * 1.8, gh + 0.8, z + oz * 1.8, nc, 6 * lit, 10);
  }

  async finish() {
    const mesh = await this.g.build(this.lamps);
    this.group.add(mesh); this.static = mesh;
    for (const o of this.group.children) { const u = o.userData.mat?.userData.u; if (u) u.uLoc.value.fromArray(this.lightAt(o.position.x, o.position.y + 0.5, o.position.z)); }
    for (const o of Object.values(this.doors)) { const p = o.hinge.parent.position, l = this.lightAt(p.x, p.y + 1.2, p.z); o.mat.emissive.setRGB(0.1 * (l[0] + 0.1), 0.06 * (l[1] + 0.1), 0.035 * (l[2] + 0.1)); }
    this.g = null;
    return this;
  }
  lightAt(x, y, z, out = [0, 0, 0]) {
    out[0] = out[1] = out[2] = 0; const k = (this.look.bake ?? 3) * 0.6;
    for (const l of this.lamps) {
      if (l.amb) { if (x > l.box[0] && z > l.box[1] && x < l.box[2] && z < l.box[3] && y > l.yr[0] && y < l.yr[1]) for (let j = 0; j < 3; j++) out[j] += l.c[j] * l.i * k; continue; }
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R2 = l.r * l.r; if (d2 > R2) continue;
      if (l.yr && (y < l.yr[0] || y > l.yr[1])) continue;
      let w = 1 - d2 / R2; w *= w; const f = l.i * w / (1 + d2 * (l.f ?? 0.35)) * k;
      out[0] += l.c[0] * f; out[1] += l.c[1] * f; out[2] += l.c[2] * f;
    }
    return out;
  }
  // The direction most of the lamp light at a point comes from; its length says how one-sided it is.
  lightDir(x, y, z, out) {
    let X = 0, Y = 0, Z = 0, W = 0;
    for (const l of this.lamps) {
      if (l.amb) continue;
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R2 = l.r * l.r; if (d2 > R2 || d2 < 1e-4) continue;
      let w = 1 - d2 / R2; w *= w; const f = l.i * w / (1 + d2 * (l.f ?? 0.35)), d = Math.sqrt(d2);
      X += dx / d * f; Y += dy / d * f; Z += dz / d * f; W += f;
    }
    return W > 0 ? out.set(X / W, Y / W, Z / W) : out.set(0, 0, 0);
  }
  dispose() {
    this.group.removeFromParent();
    this.static?.traverse(o => o.geometry?.dispose());
    for (const o of this.own) { if (o.isMaterial) o.dispose(); else o.traverse(c => { if (c.geometry && !c.isSprite && !c.userData.shared) c.geometry.dispose(); if (c.material && !c.userData.shared) c.material.dispose(); }); }
    this.atlas.dispose();
  }
}
