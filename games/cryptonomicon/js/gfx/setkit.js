// Building blocks shared by every set: collision, rooms, facades, scatter.
import * as THREE from './three.js';
import { Batch, model, modelSize, instanced, plain, surf, dispose } from './build.js';
import { terrain, grove, water, density } from './nature.js';
import { rng, noise2, clamp, smooth, hash } from '../../core/util.js';
import { FEEL } from '../../core/tuning.js';
import { quality, patch } from './materials.js';
import { Solid } from './solid.js';
import { collide, blocked, free, Nav } from '../../core/nav.js';

// What shows through a window: a painted sky over a soft skyline.
const views = new Map();
function view(color, glow, kind) {
  const key = [color, glow, kind].join();
  if (views.has(key)) return views.get(key);
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d'), r = rng(color + kind.length);
  const col = new THREE.Color(color), dark = col.r + col.g + col.b < 0.4, css = (k, a = 1) => `rgba(${[col.r, col.g, col.b].map(v => Math.min(255, Math.pow(Math.min(1, v * k), 1 / 2.2) * 255) | 0).join()},${a})`;
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, css(0.75)); gr.addColorStop(0.6, css(1.15)); gr.addColorStop(1, css(0.6)); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  if (!dark) for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.ellipse(r() * 256, 40 + r() * 90, 20 + r() * 40, 6 + r() * 8, 0, 0, 7); g.fill(); }
  for (let layer = 0; layer < 2; layer++) {
    g.fillStyle = dark ? css(0.5 - layer * 0.25) : kind === 'trees' ? (layer ? '#3d5a34' : '#7d9488') : kind === 'sea' ? (layer ? '#4a6a80' : '#8aa0b0') : css(layer ? 0.35 : 0.6);
    for (let x = -10; x < 256;) {
      const w = 14 + r() * 30, h = (kind === 'sea' ? 8 : kind === 'air' ? 14 : 30 + r() * 70) * (layer ? 0.8 : 1.1), y = 165 + layer * 22 - h;
      if (kind === 'trees') { g.beginPath(); g.arc(x + w / 2, y + 20, w * 0.7, 0, 7); g.fill(); g.fillRect(x, y + 20, w + 1, 256); }
      else { g.fillRect(x, y, w + 1, 256); if (dark && kind !== 'trees') for (let i = 0; i < 8; i++) { g.fillStyle = r() < 0.7 ? '#ffc070' : '#a0c8ff'; g.fillRect(x + 2 + r() * (w - 5), y + 4 + r() * 60, 2.5, 3); } g.fillStyle = dark ? css(0.5 - layer * 0.25) : kind === 'sea' ? (layer ? '#4a6a80' : '#8aa0b0') : css(layer ? 0.35 : 0.6); }
      x += w;
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const m = new THREE.MeshBasicMaterial({ map: t, fog: false }); m.color.setScalar(quality().lite ? 1 : dark ? glow * 1.6 : glow * 0.6);
  views.set(key, m); return m;
}

export class SetCtx {
  constructor(o) {
    Object.assign(this, { era: 40, arena: false, seed: 1, v: {} }, o);
    this.r = rng(this.seed); this.n = noise2(this.seed);
    this.dr = rng(hash(`detail${this.seed}${this.name}`)); // ornament only, so layouts never shift
    this.ornate = FEEL.bevel ? (quality().detail ?? 1) : 0; this.sills = [];
    this.root = new THREE.Group(); this.b = new Batch({ age: 0.9 }); this.far = new Batch({ far: true });
    this.cols = []; this.lamps = []; this.fx = []; this.spots = []; this.ticks = []; this.extras = [];
    this.bounds = { x0: -14, x1: 14, z0: -14, z1: 14 };
    this.height = () => 0; this.spawn = { x: 0, z: 8, yaw: Math.PI }; this.look = 'day'; this.lookX = {}; this.amb = 'wind'; this.indoor = false; this.camMax = 6;
    this.table = 'table'; this.desk = 'papers';
  }
  get S() { return this.arena ? 1.6 : 1; } // arenas are roomier
  // ---- collision
  solid(x, z, w, d, ry = 0, low = false) { this.cols.push({ x, z, hw: w / 2, hd: d / 2, c: Math.cos(ry), s: Math.sin(ry), low }); }
  post(x, z, r) { this.cols.push({ x, z, r }); }
  free(x, z, pad = 0.5) { return free(this, x, z, pad); }
  // ---- placement
  put(name, x, z, ry = 0, o = {}) {
    const s = o.s || 1, y = (o.y ?? 0) + (o.abs ? 0 : this.height(x, z));
    (o.far ? this.far : this.b).put(name, x, y, z, ry, s, o);
    if (o.solid !== false && !o.y && !o.far) { const [w, h, d] = modelSize(name); if (h * s > 0.3) { this.solid(x, z, w * s * (o.k || 0.9), d * s * (o.k || 0.9), ry, h * s < 1.3); this.cols[this.cols.length - 1].tall = h * s; } }
    return modelSize(name)[1] * s;
  }
  on(name, base, x, z, ry = 0, dx = 0, dz = 0, o = {}) { // item resting on another model
    const c = Math.cos(ry), s = Math.sin(ry), top = typeof base === 'number' ? base : modelSize(base)[1];
    this.put(name, x + dx * c + dz * s, z - dx * s + dz * c, ry + (o.ry || 0), { ...o, y: top });
  }
  box(mat, w, h, d, x, y, z, o = {}) { this.b.box(mat, w, h, d, x, y, z, o); if (o.solid ?? (y < 1 && h > 0.4)) { this.solid(x, z, w, d, o.ry || 0, h < 1.3); this.cols[this.cols.length - 1].tall = y + h; } }
  lamp(x, y, z, color = 0xffc890, power = 12, range = 12, o = {}) { this.lamps.push({ x, y, z, color, power, range, ...o }); }
  emit(type, x, y, z, k = 1) { this.fx.push([type, x, y, z, k]); }
  spot(x, z, yaw) { this.spots.push({ x, z, yaw }); }
  add(o) { this.root.add(o); return o; }
  area(x0, x1, z0, z1) { this.bounds = { x0, x1, z0, z1 }; }

  // ---- nature
  ground(o) {
    const { flat = 22, hills = 12, freq = 0.012, shape, size = 900 } = o, n = this.n;
    const h = (x, z) => {
      const d = Math.hypot(x, z), k = smooth((d - flat) / 60);
      let y = (n.fbm(x * 0.08, z * 0.08, 2) - 0.5) * (o.bump ?? 0.25) + k * ((n.fbm(x * freq + 3, z * freq, 4) - 0.35) * hills * 2 + hills * 0.3);
      return shape ? shape(x, z, y, k) : y;
    };
    this.height = h; this.b.ground = h; this.land = o;
    this.add(terrain({ size, height: h, layers: o.layers, splat: o.splat || ((x, z) => [smooth((n.fbm(x * 0.05, z * 0.05, 3) - 0.45) * 4), 0]), scale: o.scale, tint: o.tint, albedo: o.albedo, shade: o.shade, inner: o.inner || 50, seg: o.seg || 128 }));
    return h;
  }
  scatter(n, r0, r1, o = {}) {
    const out = [], r = this.r;
    for (let tries = 0; out.length < n && tries < n * 8; tries++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r.range(r0 * r0, r1 * r1)), x = Math.cos(a) * d + (o.cx || 0), z = Math.sin(a) * d + (o.cz || 0);
      if (o.ok && !o.ok(x, z)) continue;
      if (o.clear && !this.free(x, z, o.clear)) continue;
      const t = { x, z, y: this.height(x, z) - (o.sink || 0), s: r.range(o.s0 || 0.8, o.s1 || 1.25), ry: r() * 6.28 };
      out.push(t);
      if (o.post) { this.post(x, z, o.post * t.s); const c = this.cols[this.cols.length - 1]; if (o.low) c.low = true; c.tall = o.tall ? o.tall * t.s : 0; c.tree = !!o.tree; }
    }
    return out;
  }
  trees(kind, n, r0, r1, o = {}) { const l = this.scatter(density(n), r0, r1, { ...o, tree: true }); this.add(grove(kind, l, { shadow: o.shadow ?? r1 < 70, tint: o.tint })); return l; }
  props(name, n, r0, r1, o = {}) { const l = this.scatter(n, r0, r1, { ...o, tall: modelSize(name)[1] - (o.sink || 0) / (o.s1 || 1.25) }); const m = this.add(instanced(name, l, { shadow: o.shadow ?? true })); m.userData.solid = true; return l; }
  sea(o = {}) { (this.waters ||= []).push({ y: o.y || 0, x: o.x || 0, z: o.z || 0, w: o.w || o.size || 2000, d: o.d || o.size || 2000 }); return this.add(water({ depthAt: o.shore ? (x, z) => (o.y || 0) - this.height(x, z) : null, ...o })); }

  // ---- architecture
  // A closed room. Windows are openings on the given walls.
  room(w, d, h, { floor = 'floor', wall = 'plaster', ceil = 'plaster', wains = 'panel', wallC, floorC, ceilC, win = ['n', 'w'], winW = 1.6, winH = 2.2, sill = 1, every = 4, beams, outside = 0xbfd4e8, glow = 2.2, trim = 'wood', frame = 0x3a2a1e, skirt = true, vista = 'city' } = {}) {
    this.indoor = true; this.camMax = 4.2; this.ceil = h; this.b.age = 0.4;
    const b = this.b, hw = w / 2, hd = d / 2;
    b.ao = (p, n) => { // soft corner occlusion
      const dx = hw - Math.abs(p.x), dz = hd - Math.abs(p.z), dy = Math.min(p.y, h - p.y);
      const e = Math.abs(n.y) > 0.7 ? Math.min(dx, dz) : Math.abs(n.x) > 0.7 ? Math.min(dz, dy) : Math.min(dx, dy);
      return 0.55 + 0.45 * smooth(e / 1.6);
    };
    b.box(floor, w, 0.2, d, 0, -0.2, 0, { color: floorC, seg: 10, shell: true });
    this.shellOf = { floor, wall, ceil, wains, trim, w, d, h, boxed: true, outside, glow };
    if (ceil) b.box(ceil, w, 0.2, d, 0, h, 0, { color: ceilC, seg: 8, k: 0.8, shell: true });
    const walls = { n: [0, -hd, 0, w], s: [0, hd, Math.PI, w], w: [-hw, 0, Math.PI / 2, d], e: [hw, 0, -Math.PI / 2, d] };
    this.windows = [];
    for (const [k, [x, z, ry, len]] of Object.entries(walls)) {
      b.at(x, 0, z, ry, () => {
        const cnt = win.includes(k) ? Math.max(1, Math.floor(len / every)) : 0, holes = [];
        for (let i = 0; i < cnt; i++) holes.push(-len / 2 + (i + 0.5) * len / cnt);
        const W = (x0, x1, y0, y1) => { if (x1 - x0 > 0.01 && y1 - y0 > 0.01) b.box(wall, x1 - x0, y1 - y0, 0.3, (x0 + x1) / 2, y0, -0.15, { color: wallC, shell: true }); };
        let cur = -len / 2;
        for (const c of holes) {
          W(cur, c - winW / 2, 0, h); W(c - winW / 2, c + winW / 2, 0, sill); W(c - winW / 2, c + winW / 2, sill + winH, h); cur = c + winW / 2;
          const fm = plain(frame, 0.6);
          b.box(fm, winW, 0.08, 0.36, c, sill - 0.04, -0.12); b.box(fm, 0.06, winH, 0.08, c, sill, -0.2); b.box(fm, winW, 0.06, 0.08, c, sill + winH * 0.55, -0.2);
          for (const s of [-1, 1]) b.box(fm, 0.08, winH, 0.12, c + s * winW / 2, sill, -0.15);
          b.box(fm, winW + 0.1, 0.08, 0.12, c, sill + winH - 0.04, -0.15);
          if (this.ornate) { // architrave, glazing bars and a moulded sill
            for (const s of [-1, 1]) b.box(fm, 0.1, winH + 0.1, 0.04, c + s * (winW / 2 + 0.07), sill - 0.02, 0.02);
            b.box(fm, winW + 0.34, 0.12, 0.06, c, sill + winH + 0.04, 0.03); b.box(fm, winW + 0.3, 0.04, 0.14, c, sill - 0.06, 0.07);
            if (winH > 1.5) b.box(fm, winW, 0.04, 0.06, c, sill + winH * 0.27, -0.2);
            if (winW > 2.2) for (const s of [-1, 1]) b.box(fm, 0.04, winH, 0.06, c + s * winW / 4, sill, -0.2);
          }
          this.far.at(x, 0, z, ry, f => f.quad(view(outside, glow, vista), winW + 3, winH + 2.4, c, sill - 1.4, -1.2, { uv: 'keep', rep: [1, 1] }));
          const cs = Math.cos(ry), sn = Math.sin(ry); this.windows.push({ x: x + c * cs, z: z - c * sn, k, y: sill, w: winW, h: winH, nx: sn, nz: cs });
        }
        W(cur, len / 2, 0, h);
        if (wains && trim) { const wh = Math.min(sill - 0.05, 1.1) || 1.1; b.box(wains, len, cnt ? wh : 1.1, 0.06, 0, 0, 0.03); b.box(trim, len, 0.06, 0.1, 0, cnt ? wh : 1.1, 0.05);
          if (this.ornate) { // stiles and a plinth divide the wainscot into panels
            const H = cnt ? wh : 1.1, n = Math.max(1, Math.round(len / 1.1));
            b.box(trim, len, 0.16, 0.09, 0, 0, 0.045); b.box(trim, len, 0.03, 0.13, 0, H + 0.06, 0.065);
            for (let i = 0; i <= n; i++) b.box(trim, 0.08, H - 0.16, 0.08, -len / 2 + 0.04 + i * (len - 0.08) / n, 0.16, 0.04);
          } }
        else if (skirt && trim) { if (this.ornate) { b.box(trim, len, 0.1, 0.05, 0, 0, 0.025); b.box(trim, len, 0.06, 0.03, 0, 0.1, 0.015); } else b.box(trim, len, 0.15, 0.04, 0, 0, 0.02); }
        if (ceil && trim) { if (this.ornate) { b.box(trim, len, 0.06, 0.2, 0, h - 0.06, 0.1); b.box(trim, len, 0.1, 0.11, 0, h - 0.16, 0.055); b.box(trim, len, 0.05, 0.05, 0, h - 0.21, 0.025); } else b.box(trim, len, 0.14, 0.1, 0, h - 0.14, 0.05); }
      });
    }
    if (beams && trim) for (let x = -hw + 1.5; x < hw; x += beams) { b.box(trim, 0.25, 0.3, d, x, h - 0.3, 0); if (this.ornate) for (const s of [-1, 1]) { b.box(trim, 0.22, 0.25, 0.3, x, h - 0.55, s * (hd - 0.15)); b.box(trim, 0.2, 0.15, 0.15, x, h - 0.7, s * (hd - 0.075)); } }
    b.ao = null;
    this.area(-hw + 0.3, hw - 0.3, -hd + 0.3, hd - 0.3); this.spawn = { x: 0, z: hd - 1.5, yaw: Math.PI };
    this.W = hw; this.D = hd; this.shellOf.wainH = wains && trim ? (this.windows.length ? Math.min(sill - 0.05, 1.1) || 1.1 : 1.1) : 0;
  }
  hang(x, z, color = 0xffc890, power = 14, range = 12) { this.b.put('bulb', x, this.ceil, z); this.lamp(x, this.ceil - 1.1, z, color, power, range); }

  // A building whose front faces +z in its own frame.
  house(x, z, ry, w, d, floors, o = {}) {
    const r = this.r, b = o.far ? this.far : this.b, fh = o.fh || 3.4, H = floors * fh, y0 = o.y ?? this.height(x, z);
    const wall = o.wall || 'plaster', col = o.color ?? 0xffffff, trimC = o.trim ?? 0xd8d0c0;
    const glass = o.lit ? [plain(0x1a2026, 0.15, 0.5), plain(0xffa850, 0.5, 0, 0.7), plain(0xffd0a0, 0.5, 0, 0.45), plain(0xc8d8ff, 0.5, 0, 0.4)] : [plain(0x1c242c, 0.12, 0.6)];
    const fr = plain(o.frame ?? 0x4a4038, 0.7), tm = o.trimM || ['concrete', { macro: 0.1 }];
    b.at(x, y0, z, ry, () => {
      // on a slope, carry the footing down to the lowest corner
      let foot = 2;
      if (this.land && o.y === undefined) for (const i of [-0.5, 0.5]) for (const j of [0, -1]) { const c = Math.cos(ry), s = Math.sin(ry); foot = Math.max(foot, y0 - this.height(x + i * w * c + j * d * s, z - i * w * s + j * d * c) + 1); }
      b.box(wall, w, H + foot, d, 0, -foot, -d / 2, { color: col });
      const orn = !o.far && this.ornate && Math.hypot(x, z) < (this.ornate > 1 ? 60 : 35) ? this.ornate : 0, dr = this.dr, cs = Math.cos(ry), sn = Math.sin(ry);
      if (orn) { // downpipe, quoins or pilasters, stepped cornice
        const pipe = plain(0x3a3836, 0.6, 0.4);
        b.cyl(pipe, 0.06, H - 0.2, w / 2 - 0.25, 0.1, 0.1, { n: 6 });
        b.box(tm, w + 0.6, 0.14, d + 0.6, 0, H + 0.25, -d / 2, { color: trimC }); b.box(tm, w + 0.2, 0.15, d + 0.2, 0, H - 0.25, -d / 2, { color: trimC, k: 0.9 });
        if (orn > 1) for (let i = 0.3; i < w - 0.2; i += 0.6) b.box(tm, 0.18, 0.16, 0.16, -w / 2 + i, H - 0.26, 0.16, { color: trimC, k: 0.85, bevel: 0 });
        const wn = Array.isArray(wall) ? wall[0] : wall;
        if (wn !== 'concrete' && orn > 1) for (const s of [-1, 1]) for (let y = 0.5, i = 0; y < H - 0.6; y += 0.45, i++) b.box(tm, i % 2 ? 0.35 : 0.55, 0.4, 0.08, s * (w / 2 - (i % 2 ? 0.175 : 0.275)), y, 0.03, { color: trimC, k: 0.85, bevel: 0 });
        else for (const s of [-1, 1]) b.box(tm, 0.4, H - 0.6, 0.2, s * (w / 2 - 0.2), 0.5, 0.08, { color: trimC, k: 0.8 });
      }
      if (!o.far || o.detail) {
        b.box(tm, w + 0.2, 0.5, 0.3, 0, 0, 0.05, { color: trimC, k: 0.8 });
        b.box(tm, w + 0.4, 0.35, d + 0.4, 0, H - 0.1, -d / 2, { color: trimC });
        const cols = Math.max(1, Math.floor(w / (o.bay || 3))), bw = w / cols;
        for (let f = 0; f < floors; f++) {
          if (f && o.bands !== false) b.box(tm, w + 0.15, 0.18, 0.2, 0, f * fh, 0.05, { color: trimC });
          for (let i = 0; i < cols; i++) {
            const cx = -w / 2 + (i + 0.5) * bw, y = f * fh;
            if (f === 0 && o.shop) {
              b.box(glass[o.lit ? (r() < 0.75 ? 1 + (i % 3) : 0) : 0], bw - 0.8, 2.3, 0.1, cx, 0.4, 0.02); if (o.lit) { b.box(fr, 0.08, 2.3, 0.14, cx, 0.4, 0.03); b.box(fr, bw - 0.8, 0.08, 0.14, cx, 2.1, 0.03); }
              b.box(fr, bw - 0.6, 0.5, 0.25, cx, 2.75, 0.1);
              if (orn) { for (const s of [-1, 1]) b.box(fr, 0.14, 2.4, 0.2, cx + s * (bw / 2 - 0.4), 0.35, 0.08); b.box(fr, bw - 0.5, 0.08, 0.35, cx, 3.25, 0.14); b.box(fr, bw - 0.8, 0.1, 0.16, cx, 0.35, 0.06); if (!o.lit) b.box(fr, 0.06, 2.3, 0.14, cx, 0.4, 0.03); }
              if (o.awning && r() < 0.6) b.box(plain(r.pick(o.awning), 0.9), bw - 0.5, 0.06, 1.4, cx, 2.6, 0.75, { rx: 0.35 });
              continue;
            }
            if (f === 0 && i === (cols >> 1)) { b.box(plain(0x2a1e16, 0.6), 1.4, 2.5, 0.12, cx, 0, 0.03); b.box(tm, 1.9, 0.25, 0.3, cx, 2.5, 0.1, { color: trimC });
              if (orn) { for (const s of [-1, 1]) { b.box(tm, 0.2, 2.5, 0.22, cx + s * 0.8, 0, 0.08, { color: trimC }); for (const y of [0.4, 1.4]) b.box(plain(0x3a2a1e, 0.6), 0.45, 0.8, 0.04, cx + s * 0.32, y, 0.1, { cls: 2 }); }
                b.box(tm, 2.1, 0.1, 0.4, cx, 2.75, 0.15, { color: trimC }); b.box(tm, 1.9, 0.16, 0.5, cx, 0, 0.25, { color: trimC, k: 0.7 }); }
              continue; }
            const ww = o.ww || Math.min(1.4, bw * 0.5), wh = o.wh || fh * 0.52, wy = y + fh * 0.28;
            const g = o.lit && r() < o.lit ? glass[1 + r.int(0, 2)] : glass[0];
            b.box(g, ww, wh, 0.06, cx, wy, 0.01);
            b.box(fr, 0.06, wh, 0.1, cx, wy, 0.03); b.box(fr, ww, 0.06, 0.1, cx, wy + wh * 0.6, 0.03);
            b.box(tm, ww + 0.3, 0.12, 0.25, cx, wy - 0.12, 0.1, { color: trimC }); b.box(tm, ww + 0.3, 0.2, 0.18, cx, wy + wh, 0.07, { color: trimC });
            if (orn) {
              for (const s of [-1, 1]) b.box(fr, 0.09, wh, 0.16, cx + s * ww / 2, wy, 0.06, { bevel: 0 });
              b.box(fr, ww + 0.09, 0.08, 0.16, cx, wy + wh - 0.06, 0.06, { bevel: 0 }); b.box(fr, ww, 0.07, 0.16, cx, wy, 0.06, { bevel: 0 });
              if (orn > 1) { b.box(fr, ww, 0.04, 0.09, cx, wy + wh * 0.3, 0.03, { bevel: 0 }); b.box(tm, ww + 0.45, 0.07, 0.26, cx, wy + wh + 0.2, 0.1, { color: trimC, bevel: 0 }); for (const s of [-1, 1]) b.box(tm, 0.12, 0.16, 0.16, cx + s * ww * 0.4, wy - 0.28, 0.07, { color: trimC, k: 0.85, bevel: 0 }); }
              this.sills.push({ x: x + cx * cs, y: y0 + wy - 0.12, z: z - cx * sn, nx: sn, nz: cs, w: ww });
              if (this.era === 90 && f && dr() < 0.12) b.box(plain(0xb8b4a8, 0.6), 0.7, 0.45, 0.4, cx + ww * 0.2, wy - 0.62, 0.2);
            }
            if (o.shutters) for (const s of [-1, 1]) b.box(plain(o.shutters, 0.8), ww * 0.45, wh, 0.06, cx + s * (ww * 0.75), wy, 0.04);
            if (o.balcony && f === 1) { b.box(tm, bw - 0.4, 0.15, 0.9, cx, y + 0.1, 0.45, { color: trimC }); b.box(plain(0x1a1a1a, 0.5, 0.6), bw - 0.4, 0.05, 0.05, cx, y + 1.15, 0.88); for (let k = 0; k < 7; k++) b.box(plain(0x1a1a1a, 0.5, 0.6), 0.03, 0.9, 0.03, cx - (bw - 0.5) / 2 + k * (bw - 0.5) / 6, y + 0.25, 0.88); }
          }
        }
        if (o.cols) for (let i = 0; i <= cols; i++) { b.cyl(tm, 0.3, H - 0.6, -w / 2 + i * bw, 0.5, 0.5, { color: trimC });
          if (orn) { b.box(tm, 0.8, 0.4, 0.8, -w / 2 + i * bw, 0.5, 0.5, { color: trimC }); b.box(tm, 0.85, 0.3, 0.85, -w / 2 + i * bw, H - 0.4, 0.5, { color: trimC }); b.cyl(tm, 0.3, 0.3, -w / 2 + i * bw, H - 0.7, 0.5, { r2: 0.42, color: trimC }); } }
      } else if (o.lit) {
        for (let f = 1; f < floors; f++) for (let i = 0; i < w / 4; i++) if (r() < o.lit) b.box(glass[1 + (i % 2)], 1.6, 1.4, 0.2, -w / 2 + 2 + i * 4, f * fh + 1, 0.05);
      }
      if (o.roof) b.at(0, H + 0.2, -d / 2, Math.PI / 2, () => b.roof(o.roof, d, o.roofH || d * 0.3, w, 0, 0, 0, { gable: wall, gableO: { color: col }, detail: orn }));
      if (orn && o.roof) { // chimneys
        const rh = o.roofH || d * 0.3;
        for (let i = 0, n = dr.int(1, 2); i < n; i++) { const cx = dr.range(-w / 3, w / 3), cz = -d / 2 + dr.range(-1, 1); b.box('brick', 0.9, rh + 1.4, 0.7, cx, H, cz); b.box(tm, 1.1, 0.15, 0.9, cx, H + rh + 1.4, cz, { color: trimC, k: 0.7 }); for (const s of [-0.2, 0.2]) b.cyl(plain(0x8a4a30, 0.9), 0.12, 0.4, cx + s, H + rh + 1.55, cz, { n: 8, r2: 0.1, cls: 5 }); }
      } else if (!o.roof && (orn || (o.far && this.ornate > 1))) { // parapet and rooftop plant
        const y = H + (orn ? 0.39 : 0), top = orn ? tm : wall, tc = orn ? trimC : col;
        if (orn) { for (const s of [0, -1]) b.box(top, w, 0.7, 0.25, 0, y, s * d + (s ? 0.125 : -0.125), { color: tc, k: 0.85 }); for (const s of [-1, 1]) b.box(top, 0.25, 0.7, d, s * (w / 2 - 0.125), y, -d / 2, { color: tc, k: 0.85 }); }
        const k = dr(), px = dr.range(-w / 4, w / 4), pz = -d / 2 + dr.range(-d / 5, d / 5);
        if (k < 0.35) { const m = plain(this.era === 90 ? 0x8a9096 : 0x5a4a3a, 0.7, this.era === 90 ? 0.5 : 0); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(plain(0x2a2a2a, 0.6, 0.5), 0.12, 1.5, 0.12, px + i * 0.8, y, pz + j * 0.8); b.cyl(m, 1.3, 2.2, px, y + 1.5, pz, { n: 12 }); b.cyl(m, 1.4, 0.7, px, y + 3.7, pz, { r2: 0.1, n: 12 }); }
        else if (k < 0.75) { b.box(wall, 3, 2.6, 3, px, y, pz, { color: col, k: 0.85 }); b.box(plain(0x707478, 0.6, 0.4), 1.6, 1, 1.2, px + (px > 0 ? -3 : 3), y, pz + 1); }
        if (this.era === 90 && dr() < 0.6) { b.cyl(plain(0x555555, 0.5, 0.6), 0.08, dr.range(4, 9), -px, y, pz, { n: 5, r2: 0.03 }); b.box(plain(0x555555, 0.5, 0.6), 1.6, 0.06, 0.06, -px, y + 3, pz); }
        else if (dr() < 0.5) b.box('brick', 1, 2.2, 0.8, -px * 0.8 + 1, y, -d + 1.5);
      }
    });
    if (!o.far) { const c = Math.cos(ry), s = Math.sin(ry); this.solid(x - s * d / 2, z - c * d / 2, w, d, ry); }
  }
  // rows of houses along both sides of a street running down z
  street(half, z0, z1, pick, o = {}) {
    for (const s of [-1, 1]) {
      let z = z0;
      while (z < z1) {
        const p = pick(this.r), w = p.w || this.r.range(9, 15);
        this.house(s * half, z + w / 2, -s * Math.PI / 2, w - (o.gap || 0), p.d || 10, p.floors || this.r.int(2, 4), p);
        z += w;
      }
    }
  }
  skyline(n, r0, r1, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = (o.a0 ?? 0) + this.r() * ((o.a1 ?? 6.283) - (o.a0 ?? 0)), d = this.r.range(r0, r1), x = Math.cos(a) * d, z = Math.sin(a) * d;
      this.house(x, z, Math.atan2(-x, -z), this.r.range(12, 30), 15, this.r.int(o.f0 || 3, o.f1 || 8), { far: true, y: o.y ?? -1, wall: o.wall || 'concrete', color: o.color ?? 0x9a948a, lit: o.lit, fh: 3.5 });
    }
  }
  // a nipa hut on stilts
  hut(x, z, ry, s = 1) {
    const y = this.height(x, z);
    this.b.at(x, y, z, ry, b => {
      for (const i of [-1, 1]) for (const j of [-1, 1]) b.cyl('pine', 0.12, 1.4, i * 1.8, -0.3, j * 1.4, { n: 6 });
      b.box('planks', 4.2, 0.15, 3.4, 0, 1.1, 0); b.box('bamboo', 4, 2, 3.2, 0, 1.25, 0);
      b.box(plain(0x15100c, 1), 0.9, 1.6, 0.05, 0.6, 1.25, 1.61); b.box(plain(0x15100c, 1), 1, 0.7, 0.05, -1, 2.1, 1.61);
      b.roof('thatch', 4.4, 2, 3.6, 0, 3.1, 0, { over: 0.6, gable: 'bamboo', detail: this.ornate });
      if (this.ornate) {
        for (const i of [-1, 1]) for (const j of [-1, 1]) b.cyl('bamboo', 0.09, 2.1, i * 2, 1.2, j * 1.6, { n: 6 });
        for (const y of [1.3, 2.3, 3.15]) for (const j of [-1, 1]) b.cyl('pine', 0.05, 4.1, 2.05, y, j * 1.64, { rz: Math.PI / 2, n: 6 });
        for (const s of [-1, 1]) b.box('pine', 0.08, 1.7, 0.08, 0.6 + s * 0.49, 1.25, 1.66);
        b.box('bamboo', 1.1, 0.04, 0.7, -1, 2.75, 1.95, { rx: 0.5 });
        for (let i = 0; i < 4; i++) b.box('planks', 0.9, 0.05, 0.25, 0.6, 0.2 + i * 0.25, 2.7 - i * 0.25);
        for (const s of [-1, 1]) b.box('pine', 0.06, 0.08, 1.5, 0.6 + s * 0.45, 0.55, 2.3, { rx: 0.78 });
      }
    }, s);
    this.solid(x, z, 4.2 * s, 3.4 * s, ry);
  }
  shed(x, z, ry, w, d, h, wall = 'planks', roof = 'iron', o = {}) {
    const y = this.height(x, z);
    this.b.at(x, y, z, ry, b => {
      b.box(wall, w, h + 1, d, 0, -1, 0, { color: o.color });
      b.roof(roof, w, w * 0.28, d, 0, h, 0, { gable: wall, gableO: { color: o.color }, detail: this.ornate });
      b.box(plain(0x2a2018, 0.8), 1.1, 2.1, 0.1, 0, 0, d / 2);
      const g = o.lit ? plain(0xffb060, 0.5, 0, 1.5) : plain(0x1c242c, 0.15, 0.5);
      for (let k = -d / 2 + 1.5; k < d / 2 - 1; k += 2.6) for (const s of [-1, 1]) b.box(g, 0.1, 1, 1.1, s * w / 2, h * 0.4, k);
      if (this.ornate) {
        const fr = plain(0x3e3228, 0.8), y = h * 0.4;
        for (let k = -d / 2 + 1.5; k < d / 2 - 1; k += 2.6) for (const s of [-1, 1]) {
          const x = s * (w / 2 + 0.04);
          b.box(fr, 0.16, 0.08, 1.3, x, y - 0.08, k); b.box(fr, 0.12, 0.08, 1.26, x, y + 1, k); b.box(fr, 0.1, 1, 0.05, x, y, k); b.box(fr, 0.1, 0.05, 1.1, x, y + 0.5, k);
          for (const t of [-1, 1]) b.box(fr, 0.12, 1, 0.08, x, y, k + t * 0.59);
        }
        for (const s of [-1, 1]) { b.box(fr, 0.1, 2.2, 0.16, s * 0.6, 0, d / 2 + 0.03); for (const t of [-1, 1]) b.box(fr, 0.18, h, 0.18, s * w / 2, 0, t * d / 2); }
        b.box(fr, 1.4, 0.12, 0.2, 0, 2.1, d / 2 + 0.05); b.box('concrete', 1.6, 0.15, 0.6, 0, -0.03, d / 2 + 0.3);
        b.box('concrete', w + 0.12, 0.6, d + 0.12, 0, -0.3, 0, { k: 0.7 });
        b.cyl(plain(0x2a2a2a, 0.6, 0.5), 0.12, w * 0.28 + 0.8, w * 0.2, h, -d / 4, { n: 8 }); b.cyl(plain(0x2a2a2a, 0.6, 0.5), 0.2, 0.15, w * 0.2, h + w * 0.28 + 0.85, -d / 4, { r2: 0.02, n: 8 });
      }
    });
    this.solid(x, z, w, d, ry);
  }
  finish() {
    const B = this.bounds; this.b.near = [(B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2, Math.max(B.x1 - B.x0, B.z1 - B.z0) / 2];
    this.b.age = this.indoor ? 0.4 : 0.9;
    this.built = this.b.build(); this.root.add(this.built, this.far.build({ shadow: false }));
    this.nav = new Nav(this);
    Object.assign(this.spawn, this.nav.snap(this.spawn.x, this.spawn.z));
    return this;
  }
  // what the camera can see past, worked out the first time it is asked
  get block() { return this._block ||= new Solid(this, this.built); }
  dispose() { dispose(this.root); }
}

export { collide, blocked, Nav };
export { THREE, model, modelSize, instanced, plain, surf, grove, water, terrain, density, quality, patch, smooth, clamp };
