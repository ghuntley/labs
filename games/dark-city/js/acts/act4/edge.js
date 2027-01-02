// The chamber at the edge of the world: a poster of the sea pasted over the last wall, and nothing behind it.
import { rng, clamp, lerp, smooth } from '../../core/util.js';
import { held } from '../../sets/common.js';
import { model, part, THREE, G, TAU, PI, H, glow, mesh, light, shaft, burst, image, picMat, basic, std, card, shapeCard, stag, ease, backOut, ratchet, motion, own, unique } from './build.js';
import * as A from './arch.js';
import { seascape } from './shaders.js';
import { N, S, E, W, collide, spot, lampAt, dial, grime, floorWear, deco } from './kit.js';

const WZ = -7.7;            // face of the last wall
const MW = 11.6, MH = 6.525, MY = 0.15, RECT = [-MW / 2, MY, MW, MH];
const CX = -0.5, CY = 1.85; // heart of the breach
const HW = 7, HH = 8.5;     // half width and height of the hall

// Outline of the hole, stepped like broken brickwork.
function outline(rx, ry, seed, n = 44, jag = 0.16) {
  const r = rng(seed), pts = []; let w = 0;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU; w = w * 0.6 + (r() - 0.5) * jag * 2;
    const k = 1 + w + 0.08 * Math.sin(a * 3 + seed);
    const c = Math.cos(a), s = Math.sin(a), q = 0.75; // squarish
    pts.push([CX + Math.sign(c) * Math.abs(c) ** q * rx * k, Math.max(0.12, CY + Math.sign(s) * Math.abs(s) ** q * ry * k)]);
  }
  return pts;
}
const HOLE = outline(1.45, 1.6, 11);
const TORN = outline(2.0, 1.95, 5, 120, 0.07).map(([x, y]) => [x, Math.max(MY + 0.08, y)]);
const inside = (pts, x, y) => { let o = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) o = !o; } return o; };
const grow = (pts, k) => pts.map(([x, y]) => [CX + (x - CX) * k, Math.max(0.05, CY + (y - CY) * k)]);

const CONC = ['concrete', { color: 0x55564e, seam: [3, 2.2, 0.006] }], DARKC = ['concrete', { color: 0x3c3e3a, seam: false }];
const IRON = ['iron', { color: 0x3a3834 }], DUCT = ['steel', { color: 0x5a5c58, rough: 0.55, grime: 1.4 }], RUST = ['rust', { color: 0x5a4034 }];
const BRICK = ['brick', { color: 0x6a4a3c }];

export default function edge(k, o) {
  const dawn = !!o.dawn, open = !!o.open;
  k.vary({ look: 'dim', amb: 'room', reverb: 'hall', mats: ['concrete', 'brick', 'brickDark', 'iron', 'steel', 'rust', 'wood'],
    lookOpts: dawn ? {} : { sky: 'space', skyMap: 'stars', stars: 1, amb: [0.05, 0.075, 0.085], gnd: [0.03, 0.04, 0.045], fog: 0.012, fogCol: [0.008, 0.014, 0.016], fogMax: 0.5, haze: 0.8, vol: 1.2, meter: 0.012, sat: 0.95,
      shadow: [0.8, 1.06, 1.12], mid: [0.9, 1.04, 1.06], high: [0.95, 1.02, 1.06], coolCast: 0, lampCast: 0.3, olive: 0.1, tame: 0, rim: [0.06, 0.1, 0.13], fill: [0.05, 0.065, 0.075], neglect: 0.8 },
    env: { probe: [0, 2, 0], autoFill: false } });
  if (dawn) {
    const look = { sky: 'none', knee: 0.3, sat: 1.05, olive: 0.2 };
    // Without bounced light and shafts the farewell sinks into murk on the lower tiers.
    const lift = { exposure: 1.2, meter: 0.014, lamps: 0.95, fill: [0.08, 0.085, 0.085], rim: [0.09, 0.12, 0.13], vig: 0.8 };
    k.vary({ lookOpts: look, load: (R, g) => ((R.q?.level ?? 2) < 2 && g.scene?.id === 'hand' ? R.setLook(g.look, { ...look, ...lift }, 0) : null) });
  }

  // ---- collision
  k.world.ground = null;
  k.floor(-1.3, 8, 1.3, 30, null); k.floor(-HW, -8, HW, 8, null);
  k.wall(-1.4, 8, -1.4, 30, null, { h: 3.2 }); k.wall(1.4, 8, 1.4, 30, null, { h: 3.2 }); k.wall(-1.4, 30, 1.4, 30, null, { h: 3.2 });
  collide(k, 0, 3.2, 19, 3, 0.3, 22, { cam: true, walk: false });
  k.wall(-HW - 0.2, -8, -HW - 0.2, 8, null, { h: HH, th: 0.4 }); k.wall(HW + 0.2, -8, HW + 0.2, 8, null, { h: HH, th: 0.4 });
  k.wall(-HW, 8.2, HW, 8.2, null, { h: HH, th: 0.4, gaps: [[HW, 2.6, 3.2]] });
  collide(k, 0, 0, -8, HW * 2, HH, 0.6, { cam: true }); collide(k, 0, HH, 0, HW * 2, 0.4, 16, { cam: true, walk: false });
  for (const s of [-1, 1]) for (const z of [-5.5, -1.5, 2.5, 6.5]) collide(k, s * (HW - 0.4), 0, z, 0.9, 4, 0.9, { cam: true });
  collide(k, -6.1, 0, -3.5, 1.4, 1.4, 1.8); collide(k, 6.2, 0, 4.6, 1.2, 1.2, 1.6);
  if (!dawn) collide(k, 6.1, 0, WZ + 0.6, 2.6, 3, 0.6, { yaw: -0.6 });
  k.bounds = [-HW, 0, -8.5, HW, HH, 30];

  model(k, (m, c) => shell(m, c, o), { seed: 3 });

  // ---- the poster and the wall behind it
  const T = (name, props, fn) => k.thing(name, props, fn && (t => model(t, fn, { seed: name.length * 31 })));
  T('mural', { at: [0, 0, WZ], show: !dawn, lift: 2.6, size: 4 }, async (m, c) => {
    const mat = await posterMat(c);
    const me = mesh(c, shapeCard([[-MW / 2, MY], [MW / 2, MY], [MW / 2, MY + MH], [-MW / 2, MY + MH]], RECT, [TORN]), mat, 0, 0, 0.012); me.castShadow = false;
    // curls of paper left hanging round the tear, and the pale fringe of the rip
    const flaps = new THREE.Group(); c.root.add(flaps);
    const r = rng(8), back = std(c, { color: 0x9a927e, roughness: 0.9, side: THREE.DoubleSide });
    const fringe = (pts, k, z, col) => {
      const P = [], I = [];
      pts.forEach((p, i) => { const d = Math.hypot(p[0] - CX, p[1] - CY), w = k * (0.3 + r()); P.push(p[0], p[1], z, p[0] + (p[0] - CX) / d * w, p[1] + (p[1] - CY) / d * w, z); const a = i * 2, b = ((i + 1) % pts.length) * 2; I.push(a, a + 1, b + 1, a, b + 1, b); });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
      mesh(c, g, col, 0, 0, 0, flaps).castShadow = false;
    };
    fringe(TORN, 0.05, 0.016, back);
    for (let i = 0; i < TORN.length; i += m.lo ? 14 : 7) {
      const a = TORN[i], b = TORN[(i + 4) % TORN.length], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, d = Math.hypot(mx - CX, my - CY), L = r.range(0.2, 0.5), curl = r.range(1.2, 2.6), out = r() < 0.6 ? 1 : -1;
      const dx = (mx - CX) / d * out, dy = (my - CY) / d * out, P = [], U = [], I = [], n = 6;
      for (let j = 0; j <= n; j++) {
        const t = j / n, ang = t * curl, along = Math.sin(ang) / curl * L, z = (1 - Math.cos(ang)) / curl * L + 0.02, w = 1 - t * 0.7;
        for (const s of [-0.5, 0.5]) {
          const px = mx + (b[0] - a[0]) * s * w + dx * along, py = my + (b[1] - a[1]) * s * w + dy * along - t * t * 0.08;
          P.push(px, py, z); U.push((mx + dx * t * L + (b[0] - a[0]) * s - RECT[0]) / MW, (my + dy * t * L - MY) / MH);
        }
        if (j < n) { const q = j * 2; I.push(q, q + 1, q + 3, q, q + 3, q + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
      mesh(c, g, r() < 0.5 ? mat : back, 0, 0, 0, flaps).castShadow = false;
    }
    const patch = c.game.things.patch;
    return { update: () => { flaps.visible = !patch.show || patch.v > 0.5; } };
  });
  T('patch', { at: [0, 0, WZ], show: !open && !dawn, lift: 1.8, size: 2 }, async (m, c) => {
    const mat = await posterMat(c), r = rng(21), bits = [];
    // wedges of the torn region, each hinged on its outer edge
    const n = TORN.length, step = 10;
    for (let i = 0; i < n; i += step) {
      const arc = []; for (let j = 0; j <= step; j++) arc.push(TORN[(i + j) % n]);
      const mid = arc[5], inner = arc.map(p => [lerp(CX, p[0], 0.5), lerp(CY, p[1], 0.5)]);
      for (const [ring, pts, piv] of [[0, [[CX, CY], ...inner], inner[5]], [1, [...arc, ...inner.slice().reverse()], mid]]) {
        const g = shapeCard(pts, RECT); g.translate(-piv[0], -piv[1], 0);
        const me = mesh(c, g, mat, piv[0], piv[1], 0.012); me.castShadow = false;
        const dx = piv[0] - CX, dy = piv[1] - CY;
        bits.push({ me, p: piv, t0: ring ? 0.35 + r() * 0.5 : r() * 0.4, v: [dx * 0.8 + r.range(-0.5, 0.5), r.range(0.5, 1.5), r.range(1, 2.6)], w: [r.range(-5, 5), r.range(-5, 5), r.range(-3, 3)], land: [piv[0] + dx * 0.5 + r.range(-1, 1), 0.02 + bits.length * 0.002, r.range(0.6, 2.6)], rot: r() * 6, t: -1 });
      }
    }
    let v = 0, first = true;
    const lay = b => { b.me.position.set(...b.land); b.me.rotation.set(-H, 0, b.rot); b.t = 9; };
    return {
      set(x) { v = x; for (const b of bits) if (v > b.t0 + 0.08 && b.t < 0) { if (first) lay(b); else b.t = 0; } first = false; },
      update(dt, t) {
        for (const b of bits) {
          if (b.t < 0) { const s = clamp((v - b.t0 + 0.15) / 0.23, 0, 1); b.me.position.z = 0.012 + s * 0.08; b.me.rotation.set(s * 0.25 * Math.sin(t * 30 + b.rot), s * 0.2, 0); continue; }
          if (b.t >= 9) continue;
          b.t += dt; const u = Math.min(1, b.t / 0.9);
          b.me.position.set(lerp(b.p[0], b.land[0], u), lerp(b.p[1], b.land[1], u * u) + Math.sin(u * PI) * 0.4, lerp(0.05, b.land[2], u));
          b.me.rotation.set(lerp(0, -H, u) + Math.sin(u * PI) * b.w[0] * 0.4, Math.sin(u * PI) * b.w[1] * 0.3, b.rot * u);
          if (u >= 1) lay(b);
        }
      },
    };
  });
  // bricks filling the hole; they loosen, drop and at last burst outward into space
  T('plug', { at: [0, 0, WZ], show: !open && !dawn, lift: CY, size: 2 }, (m, c) => {
    const r = rng(4), bw = 0.36, bh = 0.16, cells = [];
    const big = grow(HOLE, 1.12);
    for (let j = 0; j < 26; j++) for (let i = -8; i < 8; i++) {
      const x = CX + (i + (j % 2) * 0.5) * bw, y = 0.1 + j * bh;
      if (inside(big, x, y)) cells.push({ x, y, d: Math.hypot((x - CX) / 1.45, (y - CY) / 1.6) + r() * 0.35, s: r(), v: [(x - CX) * r.range(0.5, 2), (y - CY) * r.range(0.3, 1.5) + 0.5, -r.range(3, 14)], w: r.range(2, 8) });
    }
    const g = G.box(bw - 0.012, bh - 0.012, 0.5, { bevel: 0 });
    const im = new THREE.InstancedMesh(g, c.R.material('brick', { color: 0x6a4a3c }), cells.length); im.userData.own = true; im.castShadow = im.receiveShadow = c.R.q.shadows > 0; im.frustumCulled = false;
    const col = new THREE.Color(); cells.forEach((b, i) => im.setColorAt(i, col.setScalar(0.7 + b.s * 0.5)));
    c.root.add(im);
    const core = mesh(c, shapeCard(grow(HOLE, 1.05), RECT), std(c, { color: 0x1a1614, roughness: 1 }), 0, 0, -0.3);
    const O = new THREE.Object3D(); let v = 0, burstT = -1, first = true;
    const leak = light(c, { type: 'spot', pos: [CX, CY, -3], target: [CX, 1, 6], color: 0x90b8ff, intensity: 0, range: 14, angle: 0.5, cast: false });
    const place = t => {
      cells.forEach((b, i) => {
        const loose = clamp((v * 1.25 - b.d * 0.9) * 3, 0, 1), gone = b.d < v * 0.75 - 0.1;
        O.position.set(b.x, b.y, -0.25 + loose * 0.06 * b.s + (loose > 0 ? Math.sin(t * 40 + i) * 0.004 * motion(c) : 0)); O.rotation.set(loose * (b.s - 0.5) * 0.3, loose * (b.s - 0.5) * 0.4, 0); O.scale.setScalar(1);
        if (gone) { O.position.set(b.x + (b.s - 0.5), 0.08 + b.s * 0.1, 0.3 + b.s * 1.2); O.rotation.set(0, b.s * 6, 0); }
        if (burstT >= 0 && !gone) { const tt = burstT; O.position.set(b.x + b.v[0] * tt, b.y + b.v[1] * tt, -0.25 + b.v[2] * tt); O.rotation.set(tt * b.w, tt * b.w * 0.7, 0); if (tt > 12) O.scale.setScalar(0.001); }
        O.updateMatrix(); im.setMatrixAt(i, O.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
    };
    place(0);
    return {
      set(x) { if (x > 1.5 && burstT < 0) burstT = first ? 20 : 0; v = Math.min(1, x); core.visible = v < 0.3; leak.set({ intensity: burstT >= 0 ? 0 : v * 120 }); place(0); first = false; },
      update(dt, t) { if (burstT >= 0) { if (burstT < 13) { burstT += dt; place(t); } } else if (v > 0) place(t); },
    };
  });

  if (dawn) dawnWall(k, T);
  else {
    model(k, (m, c) => beyond(m, c), { seed: 9 });
    T('voidlight', { at: [0, 0, WZ], show: open }, (m, c) => {
      const L = light(c, { type: 'spot', pos: [CX + 1.5, 4.5, -7], target: [CX - 0.5, 0, 8], color: 0x8fb4ff, intensity: 260, range: 26, angle: 0.42, shadow: true, priority: 3, cast: false, near: 4, vol: 0.5 });
      const F = light(c, { pos: [CX, 2, 1.2], color: 0x7aa0e0, intensity: 10, range: 10, cast: false, haze: 0.5 });
      const sh = shaft(c, { pos: [CX, CY + 0.2, 0], dir: [-0.12, -0.22, 1], length: 11, radius: 2.6, radius0: 1.3, color: 0x7098e0, intensity: 0.2 });
      light(c, { pos: [-6, 8, -18], color: 0x8aa8d8, intensity: 400, range: 40, cast: false, haze: 0 });
      // grit drifting out through the hole
      const n = m.n_(60), r = rng(2), P = new Float32Array(n * 3), sp = [];
      for (let i = 0; i < n; i++) { P.set([CX + r.range(-3, 3), r.range(0.2, 4), r.range(-12, 6)], i * 3); sp.push(r.range(0.3, 1.4)); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      const pts = new THREE.Points(g, own(c, new THREE.PointsMaterial({ color: 0x9aa8c0, size: 0.035, transparent: true, opacity: 0.7, depthWrite: false }))); pts.userData.own = true; pts.frustumCulled = false; c.root.add(pts);
      let k2 = open ? 1 : 0;
      return { update(dt) {
        k2 = Math.min(1, k2 + dt * 0.8); L.set({ intensity: 260 * k2 }); F.set({ intensity: 10 * k2 }); sh.set({ intensity: 0.2 * k2 });
        for (let i = 0; i < n; i++) { const z = P[i * 3 + 2] - sp[i] * dt * (P[i * 3 + 2] < 1 ? 2.5 : 1); P[i * 3 + 2] = z; if (z > 0) { P[i * 3] += (CX - P[i * 3]) * dt * 0.5; P[i * 3 + 1] += (CY - P[i * 3 + 1]) * dt * 0.5; } if (z < -14) P.set([CX + r.range(-3, 3), r.range(0.2, 4), 6], i * 3); }
        g.attributes.position.needsUpdate = true;
      } };
    });
    T('lip', { at: [0, 0, WZ], show: open }, m => {
      // broken ends of courses round the rim, and what fell inside
      const big = grow(HOLE, 1.1);
      for (let j = 0; j < 26; j++) for (let i = -8; i < 8; i++) {
        const x = CX + (i + (j % 2) * 0.5) * 0.36, y = 0.1 + j * 0.16;
        if (inside(big, x, y) && !inside(grow(HOLE, 0.9), x, y) && m.r() < 0.75) { const v = 0.7 + m.r() * 0.5; m.box(BRICK, 0.34 * m.r.range(0.5, 1), 0.15, 0.5, x, y, -0.25 + m.r() * 0.04, { rz: (m.r() - 0.5) * 0.12, col: [v, v, v] }); }
      }
      A.rubble(m, BRICK, CX, 0, 0.7, 2.2, 70, 0.16, { sz: 0.45, heap: 0.25 });
      for (let i = 0; i < m.n_(26); i++) m.box(i % 2 ? 0x4a86b8 : 0xa89c84, m.r.range(0.15, 0.5), 0.006, m.r.range(0.1, 0.4), CX + m.r.range(-3, 3), 0.01 + i * 0.001, m.r.range(0.4, 3), { ry: m.r() * 6, rx: (m.r() - 0.5) * 0.2, bevel: 0 });
    });
  }

  held(k, 'bar1', 'crowbar', 3, 0.05, -5, 0.6, { s: 1.5, show: !dawn }); held(k, 'bar2', 'pipe', -3.5, 0.05, -4, 2, { s: 1.5, show: !dawn });
  // the two traps of the fight
  T('stack', { at: [-6.1, 0, -3.5], lift: 0.8, size: 1 }, (m, c) => {
    const bits = [[0, 0, -0.4, 0.8], [0.1, 0, 0.45, 0.75], [0, 0.8, 0, 0.7]].map(([x, y, z, s], i) => part(m, p => A.crate(p, s, 0, -s / 2, 0, i), x, y + s / 2, z));
    return fling(bits, [[5, 2, 2], [6, 3, -1], [7, 4, 3]]);
  });
  T('masonry', { at: [6.3, 4.2, -3.5], lift: 0.5, size: 1 }, m => {
    const bits = [0, 1, 2, 3, 4].map(i => part(m, p => p.box(CONC, 0.7, 0.6, 0.9, 0, 0, 0), (i % 2) * 0.3, (i >> 1) * 0.62, (i % 2) * 0.9 - 0.4));
    return fling(bits, bits.map((_, i) => [-3 - i * 0.6, 1, (i - 2) * 0.8]), -3.9);
  });

  // ---- dressing
  deco(k, 'barrel', 6.3, 4.2, 0, { variant: 'drum' }); deco(k, 'barrel', 6.0, 5.0, 1, { variant: 'drum' }); deco(k, 'barrel', 6.2, 4.6, 2, { y: 0.9, variant: 'drum' });
  deco(k, 'crate', -6.3, 4.6, 0.3, { variant: 'slatted' }); deco(k, 'bucket', 4.2, -6.9, 0); deco(k, 'boxes', -5.6, 7.2, 0.2, { variant: 'open' });
  k.clutter('derelict', -6.8, -7.5, -5.2, 7.5, { density: 0.8 }); k.clutter('derelict', 5.2, -7.5, 6.8, 7.5, { density: 0.8, seed: 4 });
  k.clutter('derelict', -5, 6.6, -2, 7.8, { density: 1, seed: 8 });
  floorWear(k, -6, -7, 6, 7, 14, ['crack', 'stain', 'grime', 'oil'], 0.005, 1.4);
  floorWear(k, -1, 9, 1, 29, 6, ['stain', 'grime', 'papers']);
  for (const s of [-1, 1]) grime(k, s * (HW - 0.02), 0, -s * H, 14, 8, ['leak', 'stain', 'crack', 'soot'], { top: 5, y1: 4, s: 1.6 });
  grime(k, -1.28, 19, E, 20, 6, ['leak', 'stain', 'scrawl', 'crack']); grime(k, 1.28, 19, W, 20, 6, ['leak', 'stain', 'crack']);
  k.emit('motes', 0, 3, -3, { size: [10, 5, 8] }); k.emit('drips', -4, 6, 3, { size: 2 });
  if (!dawn) k.emit('dustFall', 5.5, 7, -3, { size: 2, rate: 0.5 });

  // ---- light
  for (const z of [12, 19, 26]) lampAt(k, 0, 2.7, z, 5, { range: 7, color: 0xffd8a8, flicker: z === 19 ? 0.3 : 0 });
  if (!dawn) {
    // the lamps that sell the lie
    spot(k, [-2.5, 7.2, -4.2], [-2.6, 2.4, WZ], 70, { range: 16, angle: 1.0, penumbra: 0.9, color: 0xe8f0ff, shadow: true, priority: 2, vol: 0.3, cast: false });
    spot(k, [3, 7.2, -4.2], [3.2, 2.6, WZ], 55, { range: 16, angle: 1.0, penumbra: 0.9, color: 0xe8f0ff, cast: false });
    lampAt(k, 0, 3, -4.5, 9, { range: 12, color: 0x80b0e0, cast: false, haze: 0 }); // blue thrown back by the painted sky
  } else {
    spot(k, [1.5, 7.4, -1], [0, 0.5, -4], 70, { range: 14, angle: 0.6, color: 0xc8d8e0, shadow: true, priority: 2, vol: 0.25 });
    spot(k, [1.5, 5, 4.5], [3.6, 1.2, 2.4], 22, { range: 10, angle: 0.5, color: 0xffd0a0, haze: 0.2 });
  }
  lampAt(k, -3.5, 5.2, 3.5, 16, { range: 12, color: 0xffd0a0 }); lampAt(k, 3.8, 5.2, 1, 12, { range: 12, color: 0xffd0a0 });
  lampAt(k, 0, 3.6, 7.2, 6, { range: 7, color: 0xffc890 });
  if (open) { spot(k, [-2.5, 4.5, -1.5], [0.4, 1.5, 3.2], 40, { range: 12, angle: 0.35, color: 0xb8c8e0, cast: false, haze: 0.3 }); lampAt(k, -1.2, 2.6, -0.5, 5, { range: 6, color: 0xffd0a0, haze: 0 }); }
  k.shaft([-5.5, 8, 0.5], [0.35, -1, 0.1], { length: 9, radius: 1.6, radius0: 0.8, color: 0x90a8b8, intensity: 0.18 });

  // ---- marks and shots
  k.mark('start', 0, 27, N); k.mark('c1', 0.6, 28.5, N); k.mark('c2', -0.6, 29, N); k.mark('mouth', 0, 7, N); k.mark('mid', 0, 0, N); k.mark('wallF', -0.5, -6.3, N); k.mark('wallF2', 0.9, -6.4, N); k.mark('back', -2, -2, N);
  k.mark('breach', -0.5, -7.2, N); k.mark('f1', 0, 6.5, N); k.mark('f2', -2, 5.5, N); k.mark('f3', 2.2, 5.5, N); k.mark('f4', 1, 7, N); k.mark('hostage', 0.3, 3, N); k.mark('holder', 0.3, 3.6, N); k.mark('plead', 0, -1.5, S);
  k.mark('shadow', 5.4, 4.0, W - 0.5); k.mark('b5', 2.6, -3, 2.5); k.mark('doc', -3.2, 4.6, 2.6);
  k.shot('main', [4.2, 2.4, 5.6], [-0.5, 2.8, -8], { fov: 58 });
  k.shot('reveal', [0.5, 1.5, 7.4], [-0.3, 3.0, -8], { to: [0.3, 1.3, 3.6], at2: [-0.3, 3.1, -8], dur: 6, fov: 58 });
  k.shot('hole', [1.6, 1.7, -2.2], [-0.6, 2.0, -12], { to: [0.6, 1.8, -4.6], dur: 6, fov: 55 });
}

async function posterMat(c) {
  const key = c.kit;
  posterMat.c ||= new WeakMap();
  if (!posterMat.c.has(key)) posterMat.c.set(key, image(c, 'mural', { fallback: 'mural', aspect: 16 / 9 }).then(t => picMat(c, t, { lit: 0.06, rough: 0.8, double: true, color: 0xa8b8c8 })));
  return posterMat.c.get(key);
}

// Throws pieces outward and down as v goes 0..1.
function fling(bits, dirs, floor = 0.3) {
  const home = bits.map(b => b.position.clone());
  return { set(v) { bits.forEach((b, i) => { const d = dirs[i], u = clamp(v * 1.2 - i * 0.04, 0, 1); b.position.set(home[i].x + d[0] * u, lerp(home[i].y, floor, u * u) + Math.sin(u * PI) * d[1] * 0.5, home[i].z + d[2] * u); b.rotation.set(u * 3 + i * u, u * 2, u * 4 * (i % 2 ? 1 : -1)); b.visible = u < 0.98; }); } };
}

// ---------------------------------------------------------------- the hall
function shell(m, c, o) {
  // floor
  m.span(['concrete', { color: 0x4c4c46, seam: [3.5, 4, 0.008], pool: 0.5 }], -HW - 0.5, -0.4, -8.3, HW + 0.5, 0, 8.4, { bevel: 0 });
  m.span(['concrete', { color: 0x44443e, seam: [2.6, 3, 0.006] }], -1.5, -0.4, 8.4, 1.5, 0, 30.2, { bevel: 0 });
  // corridor: brick, ribs, pipes overhead
  for (const s of [-1, 1]) {
    m.span('brickDark', s * 1.3, 0, 8.4, s * 1.6, 3.3, 30.2);
    m.wall(s * 1.3, 19.3, -s * H, () => {
      m.mould(DARKC, A.PROF.plinth(0.5, 0.06), -10.9, 10.9, 0, 0, { caps: false });
      for (let x = -9; x <= 9; x += 3.6) m.b(DARKC, 0.4, 3.3, 0.12, x, 0, 0.06);
      m.pipe(s > 0 ? RUST : IRON, [[-10.8, 2.75, 0.2], [10.8, 2.75, 0.2]], 0.07, { flange: 2.4 });
      m.pipe(IRON, s > 0 ? [[-10.8, 2.5, 0.16], [3, 2.5, 0.16], [3, 1.2, 0.16], [10.8, 1.2, 0.16]] : [[-10.8, 2.5, 0.16], [10.8, 2.5, 0.16]], 0.04, { flange: 3 });
      if (s > 0) { A.valve(m, 3, 1.8, 0.32, 0.13); A.gauge(m, -4, 1.7, 0.1, 0.12); m.box(IRON, 0.5, 0.7, 0.18, 6.5, 1.6, 0.09); m.pipe(IRON, [[6.5, 1.95, 0.08], [6.5, 3.2, 0.08]], 0.025); }
      else { A.vent(m, -5, 2.0, 0.8, 0.5); A.vent(m, 5.5, 0.9, 0.6, 0.4); }
    });
  }
  m.span(DARKC, -1.6, 3.2, 8.4, 1.6, 3.5, 30.2);
  for (let z = 10; z < 30; z += 3.6) m.box(IRON, 2.6, 0.18, 0.16, 0, 3.1, z);
  m.cable('rubber', [-0.9, 3.15, 9], [-0.8, 3.15, 16], 0.25); m.cable('rubber', [-0.8, 3.15, 16], [-0.9, 3.15, 23], 0.3); m.cable('rubber', [-0.9, 3.15, 23], [-0.7, 3.15, 30], 0.2);
  for (const z of [12, 19, 26]) A.pendant(m, 0, 3.2, z, 0.25, { r: 0.18, k: 5 });
  m.span('brickDark', -1.6, 0, 30, 1.6, 3.3, 30.3);
  m.wall(0, 30, PI, () => { m.b(['painted', { color: 0x2e3530, seam: false }], 1.3, 2.4, 0.08, 0, 0, 0.04); A.casing(m, IRON, 1.3, 2.4, { t: 0.12 }); for (let i = 0; i < 4; i++) m.box(IRON, 1.2, 0.06, 0.04, 0, 0.4 + i * 0.55, 0.1); });

  // side walls with leaning buttresses
  for (const s of [-1, 1]) {
    m.span('brickDark', s * HW, 0, -8.3, s * (HW + 0.5), HH, 8.4);
    m.wall(s * HW, 0, -s * H, () => {
      const X = z => (s > 0 ? -z : z); // world z to local x
      m.mould(DARKC, A.PROF.plinth(0.9, 0.15), -8, 8, 0, 0, { caps: false });
      for (const z of [-5.5, -1.5, 2.5, 6.5]) {
        const x = X(z);
        // a raking pier that leans out over the floor as it rises
        m.ext(CONC, [[0, 0], [0.9, 0], [0.9, 2.6], [1.5, 5.5], [3.2, HH], [0, HH]], 0.8, x, 0, 0, { ry: -H });
        m.ext(DARKC, [[0.9, 2.6], [1.02, 2.6], [1.62, 5.5], [3.4, HH], [3.2, HH], [1.5, 5.5]], 0.9, x, 0, 0, { ry: -H });
        m.b(DARKC, 1.0, 0.5, 1.05, x, 0, 0.5);
        if (!m.lo) for (let y = 0.9; y < 2.5; y += 0.5) m.box(IRON, 0.84, 0.05, 0.05, x, y, 0.91);
      }
      // great duct along the wall
      const dy = s > 0 ? 4.6 : 5.4;
      m.cyl(DUCT, 0.55, 16.4, 0, dy, 0.75, { axis: 'x', seg: 20 });
      for (let x = -7.5; x <= 7.5; x += 1.5) m.cyl(IRON, 0.6, 0.08, x, dy, 0.75, { axis: 'x', seg: 20 });
      // risers between the piers
      for (const [z, r, mat] of [[-3.5, 0.22, RUST], [0.5, 0.3, DUCT], [4.5, 0.16, IRON]]) {
        const x = X(z) + 0.8;
        m.pipe(mat, [[x, 0, 0.4], [x, dy - 1.2, 0.4], [x, dy, 0.75]], r, { flange: 1.6, seg: 14 });
        m.pipe(IRON, [[x - 0.6, 0, 0.2], [x - 0.6, 3.2, 0.2], [x - 1.6, 3.2, 0.2], [x - 1.6, HH, 0.2]], 0.06, { flange: 2 });
      }
      A.valve(m, X(0.5) + 0.8, 1.5, 0.95, 0.22); A.gauge(m, X(4.5) + 0.2, 1.8, 0.25, 0.14); A.gauge(m, X(4.5) - 0.15, 1.8, 0.25, 0.1);
      A.vent(m, X(-3.5) - 0.6, 2.6, 1.2, 0.9);
      // a blind arch and a bricked doorway
      m.at(X(0.5) - 0.5, 0, 0, 0, () => { A.archRing(m, DARKC, 1.6, 3, 0.3, 0.3, { z: 0.1 }); m.ext(['brick', { color: 0x4a3a32 }], A.archPts(1.6, 3), 0.05, 0, 0, 0.03); });
      m.at(X(2.5), 0, 0.9, 0, () => A.bulkhead(m, 0, 2.2, { col: 0xffc880 }));
    });
  }
  m.wall(-HW + 0.02, 6.9, H, () => A.planks(m, -0.6, 5, 2.6));
  m.wall(HW - 0.02, 0.9, -H, () => A.planks(m, -0.2, 6, 2.8));

  // south wall, raked inward, with the doorway
  const sw = [[-HW - 0.5, 0], [-1.3, 0], [-1.3, 3.2], [1.3, 3.2], [1.3, 0], [HW + 0.5, 0], [HW + 0.5, HH], [-HW - 0.5, HH]];
  m.ext('brickDark', sw, 0.4, 0, 0, 8.2);
  m.wall(0, 8, PI, () => {
    A.casing(m, ['woodDark', 0x3a2c22], 2.6, 3.2, { t: 0.22, d: 0.12, grand: true });
    // raking concrete cheeks either side
    for (const s of [-1, 1]) {
      m.ext(CONC, [[0, 0], [0.3, 0], [2.2, HH], [0, HH]], 3.6, s * 4.4, 0, 0, { ry: -H });
      m.ext(DARKC, [[0, 3.9], [0.5, 3.9], [1.6, HH], [0, HH]], 4.4, 0, 0, 0, { ry: -H });
    }
    m.pipe(RUST, [[2.1, 0, 0.3], [2.1, 3.6, 0.3], [2.1, 4.2, 0.9], [2.1, HH, 2.0]], 0.2, { flange: 1.5, seg: 14 });
    m.pipe(IRON, [[-2.0, 0, 0.2], [-2.0, 3.8, 0.2], [-2.0, 4.4, 0.8], [-2.0, HH, 1.9]], 0.12, { flange: 1.5 });
    // lamp on a stalk over the door
    m.rod(IRON, [-1.75, 2.6, 0.1], [-1.75, 3.9, 0.9], 0.03); A.globe(m, -1.75, 3.95, 0.9, 0.15, { k: 3 });
    m.mould(IRON, A.PROF.band(0.3, 0.2), -2.4, 2.4, 3.75, 0.3);
    // the door itself, flung back
    m.at(1.35, 0, 0.2, -1.9, () => { m.b(['woodDark', 0x4a3426], 1.25, 3.1, 0.08, 0.62, 0, 0); A.panels(m, ['woodDark', 0x4a3426], 0.1, 1.15, 0.3, 1.3, 1, 0.04); A.panels(m, ['woodDark', 0x4a3426], 0.1, 1.15, 1.6, 2.9, 1, 0.04); });
  });

  // roof: trusses, ducts, hanging lamps
  m.span(DARKC, -HW - 0.5, HH, -8.3, HW + 0.5, HH + 0.4, 8.4, { bevel: 0 });
  for (const z of [-5.5, -1.5, 2.5, 6.5]) A.truss(m, IRON, 9, 0.9, 0, HH - 1.0, z);
  for (const x of [-3, 0, 3]) m.box(IRON, 0.15, 0.25, 16, x, HH - 0.15, 0);
  m.box(DUCT, 1.2, 0.8, 16, -1.6, HH - 1.6, 0); for (let z = -7; z < 8; z += 2) m.box(IRON, 1.28, 0.88, 0.06, -1.6, HH - 1.6, z);
  m.pipe(RUST, [[2.2, HH - 1.4, -7.6], [2.2, HH - 1.4, 7.8]], 0.18, { flange: 3, seg: 12 });
  A.pendant(m, -3.5, HH - 1, 3.5, 2.0, { r: 0.35 }); A.pendant(m, 3.8, HH - 1, 1, 2.0, { r: 0.35 });
  for (const x of [-2.5, 3]) { m.rod(IRON, [x, HH - 1, -5.5], [x, 7.4, -4.2], 0.03); m.at(x, 7.35, -4.2, PI, () => { m.cyl(IRON, 0.22, 0.4, 0, 0, 0, { axis: 'z', r2: 0.3 }); m.noShadow(() => m.cyl(o.dawn ? 0x333333 : glow(0xfff0dc, 5), 0.26, 0.02, 0, 0, 0.21, { axis: 'z' })); }, 0.9); }
  if (!m.lo) for (let i = 0; i < 5; i++) m.cable('rubber', [-5 + i * 0.3, 7.4, -5.5 + i * 0.2], [4 - i, 7.4, 2.5], 0.8 + i * 0.2, 0.02);

  // ---- the last wall
  const outer = [[-HW - 0.5, -0.4], [HW + 0.5, -0.4], [HW + 0.5, HH], [-HW - 0.5, HH]];
  const hole = o.dawn ? [[-2.6, 0], [2.6, 0], [2.6, 2.9 / 6 * 10], [-2.6, 2.9 / 6 * 10]] : grow(HOLE, 1.04);
  m.ext(o.dawn ? ['brickDark', { color: 0x4a403a }] : BRICK, outer, 0.6, 0, 0, WZ - 0.3, { holes: [hole] });
  if (!o.dawn) {
    // battens framing the poster, and the loudspeaker that plays the sea
    for (const s of [-1, 1]) m.b('woodDark', 0.12, MH + 0.2, 0.08, s * (MW / 2 + 0.06), MY - 0.1, WZ + 0.04);
    m.box('woodDark', MW + 0.24, 0.12, 0.08, 0, MY + MH + 0.06, WZ + 0.04); m.box(DARKC, MW + 0.4, MY, 0.2, 0, MY / 2, WZ + 0.1);
    m.at(3.9, 7.25, WZ + 0.3, -0.3, () => {
      m.box(['wood', 0x5a4030], 0.7, 0.9, 0.4); m.cyl(0x15130f, 0.26, 0.03, 0, 0.05, 0.2, { axis: 'z', seg: 20 });
      for (let i = 0; i < 4; i++) m.ring('brass', 0.08 + i * 0.06, 0.008, 0, 0.05, 0.22, { seg: 20, sides: 4 });
      m.cyl('brass', 0.03, 0.03, 0.2, -0.34, 0.21, { axis: 'z' });
    }, 0.35);
    m.cable('rubber', [3.9, 7.6, WZ + 0.2], [6.9, 7.8, WZ + 0.3], 0.4, 0.015);
    // an old arcade front crowding the corner of the picture
    m.at(6.1, 0, WZ + 0.6, -0.6, () => {
      const st = ['stone', { color: 0x6e6656 }];
      A.archWall(m, st, 2.6, 3.0, 1.3, 2.3, 0.5, { rise: 0.65 });
      m.quad(0x0a0a0a, 1.4, 2.4, 0, 1.2, -0.2);
      A.archRing(m, ['stone', { color: 0x7a7262 }], 1.3, 2.3, 0.2, 0.6, { rise: 0.65 });
      m.mould(st, A.PROF.cap(0.35, 0.3), -1.4, 1.4, 3.0, 0.25);
      for (let i = 0; i < 3; i++) m.b(st, 0.5, 0.3 + i * 0.25, 0.4, -0.9 + i * 0.8, 3.35, 0, { rz: (i - 1) * 0.1 });
    });
  }
  // detritus
  A.rubble(m, BRICK, -5.5, 0, -6.8, 1.2, 30, 0.14, { heap: 0.3 }); A.rubble(m, CONC, 5.8, 0, -1, 0.8, 16, 0.14, { heap: 0.2 });
  for (let i = 0; i < 4; i++) m.rod(i % 2 ? RUST : IRON, [-4.6 + i * 0.12, 0.05 + (i > 2 ? 0.09 : 0), -3.2 + i * 0.05], [-4.2 + i * 0.12, 0.05 + (i > 2 ? 0.09 : 0), -5.4], 0.04);
  for (let i = 0; i < 5; i++) m.box('wood', 2.2, 0.05, 0.2, 4.4 + (i % 2) * 0.1, 0.03 + i * 0.05, -5.9 + (i % 3) * 0.22, { ry: 0.3 + i * 0.05 });
  // drain grate
  m.box(0x0a0a0a, 1.2, 0.01, 0.6, 2.5, 0.004, 2, { bevel: 0 }); for (let i = 0; i < 12; i++) m.box(IRON, 0.04, 0.02, 0.6, 1.95 + i * 0.1, 0.01, 2, { bevel: 0 });
}

// What lies outside: the hull of the world and the stars.
async function beyond(m, c) {
  const hull = ['alienMetal', { color: 0x3a4048 }];
  // ribs of the outer shell glimpsed through the hole
  for (let i = -6; i <= 6; i++) {
    const x = i * 9, z = WZ - 1 - Math.abs(i) * Math.abs(i) * -0.9;
    if (Math.abs(x) < 5) continue;
    m.box(hull, 8.6, 60, 1, x, -10, z - 0.6, { ry: -i * 0.1, bevel: 0 });
    m.box(hull, 1.2, 64, 3, x + 4.5, -10, z - 1.5, { ry: -i * 0.1, bevel: 0 });
  }
  m.box(hull, 12, 30, 1, 0, 20, WZ - 1.2, { bevel: 0 }); m.box(hull, 12, 30, 1, 0, -15.5, WZ - 1.2, { bevel: 0 });
  for (const y of [-6, -14, -24]) m.box(hull, 100, 1.5, 4, 0, y, WZ - 3, { bevel: 0 });
  for (let i = 0; i < 8; i++) m.rod(hull, [-20 + i * 6, -2, WZ - 2], [-14 + i * 4, -60, WZ + 30], 0.8);
  // drifting bricks
  const r = rng(77), n = m.n_(40), im = new THREE.InstancedMesh(G.box(0.34, 0.15, 0.2, { bevel: 0 }), c.R.material('brick', { color: 0x6a5048 }), n);
  im.userData.own = true; im.frustumCulled = false; c.root.add(im);
  const B = Array.from({ length: n }, () => ({ p: new THREE.Vector3(CX + r.range(-6, 6), CY + r.range(-5, 6), WZ - r.range(3, 30)), w: r.range(0.1, 0.6), a: r() * 6 })), O = new THREE.Object3D();
  const tex = await image(c, 'nebula', { fallback: 'stars', aspect: 16 / 9 });
  const neb = mesh(c, card(900, 506), basic(c, { map: tex, color: new THREE.Color(0.32, 0.4, 0.5), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), CX + 40, 60, -500);
  neb.rotation.z = 0.5; neb.castShadow = neb.receiveShadow = false; neb.renderOrder = 1001;
  // a denser field of near stars, so that the view through the hole glitters
  const sn = m.n_(2500), P = new Float32Array(sn * 3), C = new Float32Array(sn * 3);
  for (let i = 0; i < sn; i++) { const a = r.range(-1.3, 1.3), e = r.range(-1.1, 1.1), d = 420; P.set([Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d, -Math.cos(a) * Math.cos(e) * d], i * 3); const b = 0.3 + r() ** 4 * 2.5; C.set([b * 0.85, b * 0.95, b * 1.15], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const stars = new THREE.Points(g, own(c, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  stars.userData.own = true; stars.renderOrder = 1001; stars.frustumCulled = false; c.root.add(stars);
  return { update(dt, t) { B.forEach((b, i) => { O.position.copy(b.p); O.position.z -= (t * b.w * 0.3) % 10; O.rotation.set(b.a + t * b.w, b.a * 2 + t * b.w * 0.7, 0); O.updateMatrix(); im.setMatrixAt(i, O.matrix); }); im.instanceMatrix.needsUpdate = true; } };
}

// ---------------------------------------------------------------- the morning after
// `form` 0..1: the broken wall knits itself into a doorway and a pier runs out beyond it.
function dawnWall(k, T) {
  const DW = 1.7, DH = 2.9;
  dial(k, 'form', 0);
  T('doorway', { at: [0, 0, WZ], lift: 1.5, size: 2 }, (m, c) => {
    const st = ['stone', { color: 0x6e6a60 }], r = rng(12), blocks = [];
    // courses filling the gap round the door
    const rows = 10, bh = DH / 6;
    for (let j = 0; j < rows; j++) {
      const y = j * bh, over = j >= 6;
      const spans = over ? [[-2.6, -0.9], [-0.9, 0.9], [0.9, 2.6]] : [[-2.6, -1.7], [-1.7, -DW / 2], [DW / 2, 1.7], [1.7, 2.6]];
      for (const [a, b] of spans) blocks.push({ x: (a + b) / 2, y: y + bh / 2, w: b - a, h: bh, from: [r.range(-5, 5), r.range(0.2, 1), r.range(1, 7)], rot: [r() * 3, r() * 3, r() * 3], i: j * 4 + blocks.length % 4 });
    }
    const im = new THREE.InstancedMesh(G.box(1, 1, 0.6, { bevel: 0.03 }), c.R.material('stone', { color: 0x6e6a60 }), blocks.length);
    im.userData.own = true; im.castShadow = im.receiveShadow = c.R.q.shadows > 0; im.frustumCulled = false; c.root.add(im);
    const frameG = part(m, p => {
      A.casing(p, ['woodDark', 0x3a2c22], DW, DH, { t: 0.16, d: 0.1, grand: true });
      A.archRing(p, st, DW + 0.5, DH + 1.3, 0.3, 0.3, { rise: 0.9, z: 0.1 });
      p.b(st, DW + 0.6, 0.06, 0.9, 0, 0, 0.1);
    });
    // the pier unfolding into the dark. It carries its own daylight, so the hall can stay dim.
    const segs = [], deck = ['floorboards', { color: 0x8a7a6a, emit: 0xa89888, emitK: 0.22, emitTex: 1 }], white = ['woodPainted', { color: 0xe0dcd0, emit: 0xe0e4e8, emitK: 0.5, emitTex: 0.6 }], post = ['wood', { color: 0x6a5a48, emit: 0x504030, emitK: 0.2, emitTex: 1 }];
    const lit = [deck, white, post].map(([id, o]) => [unique(c, id, o), o.emitK]);
    for (let i = 0; i < 10; i++) segs.push(part(m, p => {
      const w = i === 9 ? 6 : 2.6;
      p.box(lit[0][0], w, 0.2, 5, 0, -0.1, -2.5);
      for (const s of [-1, 1]) {
        const x = s * (w / 2 - 0.05);
        p.cyl(lit[2][0], 0.12, 4, x, -4, -0.2, { seg: 8 });
        for (const z of [-0.1, -2.5]) p.b(lit[1][0], 0.1, 1.05, 0.1, x, 0, z);
        for (const y of [1.05, 0.7, 0.35]) p.box(lit[1][0], 0.06, y > 1 ? 0.08 : 0.06, 5, x, y, -2.5);
      }
      if (i === 9) { for (const y of [1.05, 0.7, 0.35]) p.box(lit[1][0], w, 0.07, 0.06, 0, y, -4.95); p.b(0x1a1c24, 0.4, 1.2, 0.25, 0.5, 0.4, -4.5); p.ball(0x1a1c24, 0.12, 0.5, 1.75, -4.5); p.b(0x1a1c24, 0.25, 0.5, 0.2, 0.5, 0, -4.5); }
    }, 0, 0, -0.6 - i * 5));
    const world = seascape(c, { level: -3, gain: 0.7, sun: [0.45, 0.4, -0.8] });
    const O = new THREE.Object3D(), form = c.game.things.form, sun = c.game.things.sunlight; let last = -1, puff = 0;
    const apply = v => {
      blocks.forEach((b, i) => {
        const u = ease(stag(v / 0.6, b.i, 40, 0.7));
        O.position.set(lerp(b.from[0], b.x, u), lerp(b.from[1], b.y, u) + Math.sin(u * PI) * 1.5, lerp(b.from[2], -0.3, u));
        O.rotation.set(b.rot[0] * (1 - u), b.rot[1] * (1 - u), b.rot[2] * (1 - u)); O.scale.set(b.w - 0.01, b.h - 0.01, 1); O.updateMatrix(); im.setMatrixAt(i, O.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      const f = backOut(clamp((v - 0.45) / 0.25, 0, 1)); frameG.visible = f > 0.01; frameG.scale.set(1, Math.max(0.01, f), 1);
      segs.forEach((s, i) => { const u = stag((v - 0.4) / 0.6, i, 10, 0.8); s.visible = u > 0.01; s.position.y = -6 * (1 - backOut(u)); s.rotation.x = (1 - u) * 1.2; });
    };
    return { update(dt, t) {
      const v = form.v;
      if (v !== last) { if (last >= 0 && v > last && (puff -= dt) < 0) { puff = 0.35; burst(c, 'dust', { pos: [r.range(-2, 2), r.range(0.5, 4), WZ + 0.3], scale: 1.2 }); } apply(v); last = v; }
      const day = sun.show ? smooth(sun.v * 1.4) : 0;
      world.u.uT.value = t; world.u.uDay.value = day;
      for (const [mt, k] of lit) mt.emissiveIntensity = k * (0.03 + day * 1.2);
    } };
  });
  T('sundoor', { at: [0, 0, WZ - 0.2], lift: 1.5, size: 1.2 }, (m, c) => {
    const wood = ['woodPainted', { color: 0x3e5a66 }];
    const leaf = part(m, p => {
      p.b(wood, DW, DH, 0.08, DW / 2, 0, 0);
      for (let i = 0; i < 6; i++) p.b(wood, DW / 6 - 0.015, DH - 0.02, 0.03, (i + 0.5) * DW / 6, 0.01, 0.05);
      for (const y of [0.4, 1.45, 2.5]) p.box(wood, DW - 0.1, 0.16, 0.04, DW / 2, y, 0.08);
      p.beam(wood, [0.2, 0.5, 0.08], [DW - 0.2, 1.35, 0.08], 0.12, 0.03); p.beam(wood, [0.2, 1.55, 0.08], [DW - 0.2, 2.4, 0.08], 0.12, 0.03);
      p.cyl('brass', 0.04, 0.08, DW - 0.18, 1.15, 0.12, { axis: 'z' });
      for (const y of [0.4, 2.5]) p.box('iron', 0.6, 0.06, 0.02, 0.3, y, 0.11);
    }, -DW / 2, 0, 0);
    const form = c.game.things.form;
    return { set(v) { leaf.rotation.y = v * 2.3; }, update() { const u = clamp((form.v - 0.6) / 0.3, 0, 1); leaf.visible = u > 0; leaf.position.y = -DH * (1 - ratchet(u, 3)); } };
  });
  T('sunlight', { at: [0, 0, WZ], show: false, lift: 1.5, size: 2, v: 0 }, (m, c) => {
    // seams of light round the closed door
    const gm = basic(c, { color: new THREE.Color(6, 4.6, 3), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
    const seams = new THREE.Group(); c.root.add(seams);
    for (const [w, h, x, y] of [[DW, 0.03, 0, 0.02], [0.025, DH, -DW / 2, DH / 2], [0.025, DH, DW / 2, DH / 2], [DW, 0.025, 0, DH]]) mesh(c, card(w, h), gm, x, y, -0.1, seams).castShadow = false;
    const L = light(c, { type: 'spot', pos: [0.6, 4.5, -8], target: [0, 0.5, 7], color: 0xffe0b8, intensity: 0, range: 30, angle: 0.4, shadow: true, priority: 4, near: 6.5, cast: false, vol: 0.25 });
    const F = light(c, { pos: [0.5, 1.9, 0.5], color: 0xffd8a8, intensity: 1.5, range: 5, cast: false, haze: 0 });
    return { set(v) { L.set({ intensity: 260 * v }); F.set({ intensity: 1.5 + 2.5 * v }); gm.opacity = 1 - v; seams.visible = v < 0.99; } };
  });
}
