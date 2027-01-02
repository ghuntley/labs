// Above the city: a wound torn through the streets, towers writhing round it, wreckage hanging in the storm.
import { rng, lerp } from '../../core/util.js';
import { model, part, THREE, G, TAU, H, glow, light, emit, glows, many, ease, stag, flashK, mesh, halo } from './build.js';
import { storm, mistMat, glowMat } from './shaders.js';
import { engine } from './machine.js';
import * as A from './arch.js';
import { N, S, W, dial } from './kit.js';

const CONC = ['concrete', { color: 0x5a5c5a }], STONE = ['limestone', { color: 0x7a7a74 }], IRON = ['iron', { color: 0x30302e }], WOOD = ['wood', { color: 0x5e4c3c }];
const TANK_Y = 5; // height of the tank floor above the roof

export default function sky(k, o) {
  const calm = !!o.calm, r = rng(1999), B = [];
  k.vary({ look: 'midnight', weather: calm ? null : 'ash', mats: ['concrete', 'limestone', 'iron', 'wood', 'alienMetal', 'brass'],
    lookOpts: calm
      ? { fog: 0.004, fogH: 0.012, fogCol: [0.012, 0.026, 0.03], sunI: 0.7, sun: [35, 200], sunCol: [0.55, 0.8, 0.95], amb: [0.05, 0.08, 0.09], rim: [0.08, 0.14, 0.16], fill: [0.06, 0.08, 0.09], shadow: [0.85, 1.08, 1.1], mid: [0.92, 1.08, 1.0], high: [0.98, 1.04, 1.04], olive: 0.3 }
      : { fog: 0.0045, fogH: 0.012, fogCol: [0.014, 0.022, 0.028], fogMax: 0.85, skyTop: [0.004, 0.006, 0.01], skyHor: [0.02, 0.03, 0.036], skyGlow: [0.03, 0.04, 0.04], clouds: 1,
        sunI: 0.9, sun: [40, 150], sunCol: [0.6, 0.75, 1.0], amb: [0.05, 0.07, 0.09], gnd: [0.03, 0.035, 0.04], haze: 0.6, vol: 0.4,
        lampCast: 0.4, coolCast: 0.1, shadow: [0.85, 1.05, 1.15], mid: [0.95, 1.05, 1.05], high: [1.0, 1.03, 1.05], olive: 0.3, rim: [0.1, 0.16, 0.22], fill: [0.07, 0.085, 0.1], meter: 0.013, bloom: 0.18 },
    env: { shadowRange: 120 } });

  const STY = ['deco', 'gothic', 'deco', 'office', 'deco', 'gothic', 'hotel', 'deco'], CR = ['deco', 'spire', 'clock', 'pyramid', 'deco', 'gothic', 'dome', 'mast'];
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; B.push({ id: 'p' + i, x: Math.sin(a) * 55, z: Math.cos(a) * 55, w: 18, d: 18, h: 40 + (i % 3) * 15, yaw: a, style: STY[i], crown: CR[i], seed: 300 + i, max: 160, lit: 0.45, damage: calm ? 0.6 : 0.2 }); }
  B.push({ id: 'wtb', x: 0, z: -75, w: 22, d: 22, h: 50, style: 'warehouse', crown: 'flat', fixed: true, walk: true, lit: 0.3 });
  // lesser blocks crowding the wound, kept below the fight
  const clearOf = (x, z, d) => B.every(b => Math.hypot(b.x - x, b.z - z) > d);
  for (let i = 0; i < 70; i++) {
    const a = r() * TAU, d = r.range(34, 95), x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (Math.abs(x) > 72 || z < -92 || z > 72 || !clearOf(x, z, 20)) continue;
    if (Math.hypot(x - 7, z - 28) < 12 || Math.hypot(x - 15, z - 37) < 16 || (Math.abs(x) < 14 && z < 0)) continue;
    const w = r.range(11, 16);
    B.push({ x, z, w, d: w, h: Math.round(r.range(12, d < 50 ? 30 : 55) / 3.4) * 3.4, yaw: Math.round(a / H) * H, style: r.pick(['tenement', 'office', 'deco', 'gothic', 'hotel', 'victorian']), seed: r.int(1, 1e5), lit: r.range(0.2, 0.5), damage: r() * (d < 50 ? 0.8 : 0.3), lean: d < 50 ? r.range(0.03, 0.1) : 0 });
  }
  // colossi on the skyline
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.3, d = r.range(190, 260); B.push({ x: Math.sin(a) * d, z: Math.cos(a) * d, w: 30, d: 30, h: r.range(120, 200), yaw: a, style: r.pick(['deco', 'gothic', 'spire']), seed: r.int(1, 1e5), solid: false, fixed: true, lit: 0.4 }); }
  k.city({ seed: 1999, buildings: B, frozen: !calm, grid: { cols: 7, rows: 7, block: 36, street: 14, low: 20, high: 90, clear: [[-80, -100, 80, 80]], peak: 0.3, styles: ['deco', 'gothic', 'office', 'tenement', 'hotel', 'victorian'] }, view: { traffic: false, skyline: { height: 1.2 } } });

  dial(k, 'storm', calm ? 0 : 1);
  dial(k, 'mend', 0);
  k.thing('tower', { on: 'wtb', at: [0, 0, 0], lift: 8, size: 5 }, t => model(t, (m, c) => tank(m, c), { seed: 4 }));
  k.thing('core', { at: [0, -6, 0], v: calm ? 0.2 : 1.5, lift: 20, size: 10 }, t => model(t, (m, c) => {
    const E = engine(m, c, 11, 40, { color: calm ? 0x80d0e0 : 0x80b0ff, beam: calm ? 0 : 420, beamK: 0.22 });
    const st = c.game.things.storm;
    return { update(dt, tt) { E.update(dt, tt, c.thing.v); if (E.beam) E.beam.uniforms.uK.value *= st.v; } };
  }));
  k.thing('blade', { at: [0, 71, -46], lift: 0, size: 0.8, show: false }, t => model(t, (m, c) => {
    // the Strangers' knife, grown monstrous in the air; point toward +z
    const steel = ['chrome', { color: 0xc8d0d8, rough: 0.15 }];
    m.ext(steel, [[0, -0.1], [1.5, -0.12], [2.3, 0.12], [1.4, 0.14], [0, 0.12]], 0.04, 0, 0, 0, { ry: -H });
    m.box('brass', 0.08, 0.5, 0.1, 0, 0, 0); m.cyl(['alienMetal', 0x303438], 0.07, 0.7, 0, 0, -0.4, { axis: 'z', seg: 10 });
    for (let i = 0; i < 5; i++) m.cyl('brass', 0.08, 0.03, 0, 0, -0.15 - i * 0.13, { axis: 'z', seg: 10 });
    m.ball('brass', 0.1, 0, 0, -0.8);
    const h = halo(c, 0x80b0ff, 4, 0, 0, 0.8, 0.35);
    light(c, { pos: [0, 1, 1], color: 0x90b8ff, intensity: 30, range: 12, cast: false, haze: 0 });
    return { update(dt, tt) { h.material.opacity = 0.3 + 0.1 * Math.sin(tt * 8); } };
  }));

  model(k, (m, c) => wound(m, c, calm), { seed: 8 });
  model(k, (m, c) => air(m, c, calm), { seed: 12 });

  k.light(0, 25, 0, { color: 0x70a0ff, intensity: calm ? 800 : 2500, range: 140, cast: false, haze: 0.3 });
  k.light(40, 120, 40, { color: 0xffd0a0, intensity: 900, range: 200, haze: 0 });
  k.light(-40, 100, -30, { color: 0x90b0ff, intensity: 1200, range: 200, cast: false, haze: 0 });
  if (calm) { k.emit('smoke', 14, 0, 12, { size: 6, rate: 0.5 }); k.emit('embersRise', 0, 2, 0, { size: 16 }); }
  else { k.emit('embersRise', 0, 10, 0, { size: 20 }); }

  k.area(-150, -150, 150, 150); k.bounds = [-150, 0, -150, 150, 200, 150];
  k.mark('start', 0, 30, N, 80); k.mark('foe', 0, -10, S, 82); k.mark('a1', 24, -14, 0, 95); k.mark('a2', -24, -18, 0, 78); k.mark('a3', 0, -26, 0, 100); k.mark('duelJ', 0, -30, N, 70); k.mark('duelB', 0, -48, S, 70);
  k.mark('g1', 6, 26, N, 0); k.mark('g2', 8, 24, W - 0.6, 0); k.mark('gStart', 0, 34, N, 0);
  k.shot('main', [34, 100, 60], [0, 76, 0], { to: [22, 92, 52], dur: 8, fov: 60 });
  k.shot('burst', [16, 6, 34], [0, 30, 0], { to: [14, 40, 40], at2: [0, 80, 0], dur: 5, fov: 65 });
  k.shot('over', [90, 170, 130], [0, 30, 0], { to: [-60, 160, 140], dur: 14, fov: 55 });
}

// The crater where they broke through.
function wound(m, c, calm) {
  const r = m.r;
  m.cyl(['alienStone', { color: 0x2a3034 }], 17, 0.4, 0, 0, 0, { seg: 40 });
  m.noShadow(() => { for (const R of [6, 10, 14]) m.ring(glow(0x60a0ff, calm ? 0.6 : 2), R, 0.15, 0, 0.45, 0, { flat: true, seg: 64, sides: 4 }); });
  // slabs of street heaved up round the rim
  const n = m.lo ? 18 : 30;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + r() * 0.1, d = 17 + r() * 5, w = r.range(4, 8), L = r.range(6, 12);
    m.at(Math.sin(a) * d, 0, Math.cos(a) * d, a, () => { m.box(i % 3 ? CONC : ['asphalt', 0x303030], w, 1.2, L, 0, L * 0.3, 0, { rx: r.range(0.5, 1.1), rz: (r() - 0.5) * 0.3, bevel: 0 }); if (!m.lo) for (let j = 0; j < 3; j++) m.rod(IRON, [(j - 1) * 1.5, L * 0.6, -L * 0.3], [(j - 1) * 1.8, L * 0.9 + r() * 2, -L * 0.5], 0.08, { seg: 4 }); });
  }
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.4; A.rubble(m, CONC, Math.sin(a) * 24, 0, Math.cos(a) * 24, 6, 14, 1.4, { heap: 2 }); }
  // torn girders reaching out of the pit
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; m.tube(['alienMetal', 0x3a4048], [[Math.sin(a) * 12, 0, Math.cos(a) * 12], [Math.sin(a) * 15, 8, Math.cos(a) * 15], [Math.sin(a + 0.2) * 13, 16 + r() * 8, Math.cos(a + 0.2) * 13]], 0.6, { seg: 6, cuts: 12 }); }
  const pool = mesh(c, new THREE.PlaneGeometry(70, 70).rotateX(-H), glowMat(c, 0x4080ff, calm ? 0.3 : 1.2), 0, 1, 0); pool.castShadow = false;
}

// Storm, drifting wreckage, and the light that follows the duellists.
function air(m, c, calm) {
  const g = c.game, r = rng(77), st = g.things.storm, mend = g.things.mend;
  const sky = storm(c, calm ? { dark: [0.004, 0.01, 0.012], lit: [0.04, 0.08, 0.09], core: [0.06, 0.16, 0.2], k: 0.85, glow: 0.5 } : { dark: [0.004, 0.006, 0.01], lit: [0.09, 0.11, 0.14], core: [0.12, 0.25, 0.5] });
  // wreckage
  const n = m.n_(calm ? 120 : 220, 0.3);
  const chunk = G.prepare(new THREE.DodecahedronGeometry(1, 0).scale(1, 0.6, 0.8), { uv: 'box' });
  const rocks = many(c, chunk, ['concrete', { color: 0x6a6a66 }], n, { shadow: false });
  const slabs = many(c, G.box(1, 0.25, 0.7, { bevel: 0 }), STONE, Math.round(n / 3), { shadow: false });
  const mk = (N2, big) => Array.from({ length: N2 }, () => { const a = r() * TAU, d = 22 + r() ** 0.7 * 70; return { a, d, y: r.range(20, 130), s: (big ? r.range(1.2, 3.5) : r.range(0.2, 1.6) * (r() < 0.1 ? 2.5 : 1)), w: r.range(0.01, 0.05) * (r() < 0.8 ? 1 : -1), sp: r.range(0.1, 0.8), ph: r() * 6 }; });
  const R1 = mk(n, false), R2 = mk(Math.round(n / 3), true);
  R1.forEach((q, i) => rocks.tint(i, 0.6 + r() * 0.6));
  let clock = 0, flash = 0, next = 3;
  const place = (set, list, t, fall) => {
    list.forEach((q, i) => {
      const a = q.a + t * q.w, f = calm ? ease(stag(fall, i % 20, 20, 0.6)) : fall;
      const y = lerp(q.y + Math.sin(t * 0.3 + q.ph) * 2, -5, f), s = q.s * (1 - f * 0.7);
      set.put(i, Math.sin(a) * q.d, y, Math.cos(a) * q.d, q.ph + t * q.sp, q.ph * 2 + t * q.sp * 0.7, 0, s);
    });
    set.done();
  };
  // key and rim riding with each fighter so that faces read against the night
  const follow = [['me', 0xffe0c0, 26], ['book', 0xa8c8ff, 26]].map(([id, col, k]) => ({ id, k, L: light(c, { pos: [0, 80, 0], color: col, intensity: k, range: 16, cast: false, haze: 0, priority: 4 }) }));
  const mist = mistMat(c, new THREE.Color(0.03, 0.045, 0.06), 0.6, { scale: 0.006 });
  if (!m.min) for (let i = 0; i < 2; i++) { const me = mesh(c, new THREE.PlaneGeometry(700, 700).rotateX(-H), mist, 0, 18 + i * 14, 0); me.castShadow = me.receiveShadow = false; }
  // fires far below
  const fires = []; for (let i = 0; i < 14; i++) { const a = r() * TAU, d = r.range(30, 300); fires.push([Math.sin(a) * d, r.range(5, 40), Math.cos(a) * d, r.range(6, 14), 0xff7a30, 0.22]); }
  const F = glows(c, fires, { fog: 0.002 });
  const cp = new THREE.Vector3();
  return { update(dt, t) {
    const s = st.v; clock += dt * (calm ? 0.3 : 0.4 + s);
    const fall = calm ? mend.v : (1 - s) * 0.6;
    place(rocks, R1, clock, fall); place(slabs, R2, clock * 0.7, fall);
    rocks.mesh.visible = slabs.mesh.visible = fall < 0.99;
    if (!calm && s > 0.3) { next -= dt; if (next < 0) { next = 3 + r() * 6; flash = 1; } }
    flash = Math.max(0, flash - dt * 3);
    sky.u.uT.value = t; sky.u.uFlash.value = flash * flash * 1.5 * flashK(c); sky.u.uGlow.value = calm ? 0.5 + mend.v : 0.3 + s;
    mist.uniforms.uT.value = t; F.material.uniforms.uK.value = calm ? 1 - mend.v : 1;
    c.R.camera.getWorldPosition(cp); sky.mesh.position.copy(cp);
    for (const f of follow) {
      const a = f.id === 'me' ? g.me : g.actors.get(f.id);
      if (!a || !a.show) { f.L.set({ intensity: 0 }); continue; }
      const yaw = a.yaw + 0.7; f.L.set({ pos: [a.p[0] + Math.sin(yaw) * 4, a.p[1] + 3.5, a.p[2] + Math.cos(yaw) * 4], intensity: f.k });
    }
  } };
}

// The water tower. v 0..1 bursts it stave by stave.
function tank(m, c) {
  const R = 3.6, Ht = 6, r = rng(5);
  // stand and roof clutter stay
  for (const [x, z] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) m.b(IRON, 0.35, TANK_Y, 0.35, x, 0, z);
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * H, () => { m.beam(IRON, [-2.4, 0.2, 2.4], [2.4, TANK_Y - 0.2, 2.4], 0.12); m.beam(IRON, [2.4, 0.2, 2.4], [-2.4, TANK_Y - 0.2, 2.4], 0.12); m.box(IRON, 5, 0.2, 0.2, 0, TANK_Y / 2, 2.4); });
  m.b(IRON, 8, 0.4, 8, 0, TANK_Y - 0.4, 0); m.cyl(WOOD, R, 0.3, 0, TANK_Y, 0, { seg: 24 });
  m.pipe(IRON, [[1, TANK_Y, 0.5], [1, 0, 0.5]], 0.3);
  m.at(0, 0, 4, 0, () => A.ladder(m, 1.5, 0, TANK_Y, 0.1));
  // parapet, vents and a bulkhead on the roof
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * H, () => { m.b(['brickDark', 0x4a403a], 22, 1.1, 0.5, 0, 0, 10.8); m.b(CONC, 22.2, 0.2, 0.7, 0, 1.1, 10.8); });
  m.b(['brick', 0x5a4a40], 4, 3.2, 5, -7.5, 0, -6); m.b(CONC, 4.4, 0.3, 5.4, -7.5, 3.2, -6);
  for (const [x, z] of [[7, 6], [8, -5], [-7, 6]]) { m.cyl(IRON, 0.5, 1.6, x, 0, z, { seg: 12 }); m.cyl(IRON, 0.9, 0.5, x, 1.6, z, { r2: 0.1, seg: 12 }); }
  const n = m.lo ? 16 : 28, sw = TAU * R / n;
  const staves = many(c, G.box(sw * 0.96, Ht, 0.25, { bevel: 0 }), WOOD, n);
  const S = Array.from({ length: n }, (_, i) => { staves.tint(i, 0.7 + r() * 0.5); const a = i / n * TAU; return { a, v: r.range(6, 16), up: r.range(2, 9), w: r.range(2, 7) }; });
  const hoops = [0, 1, 2, 3, 4].map(i => part(m, p => p.ring(IRON, R + 0.15, 0.06, 0, 0, 0, { flat: true, seg: 40, sides: 4 }), 0, TANK_Y + 0.6 + i * 1.2, 0));
  const roof = part(m, p => { p.cyl(['roof', 0x3a3a3a], R + 0.5, 2.8, 0, 0, 0, { r2: 0.15, seg: 24 }); p.ball(IRON, 0.3, 0, 2.9, 0); }, 0, TANK_Y + Ht, 0);
  const water = mesh(c, new THREE.CylinderGeometry(R - 0.2, R - 0.2, Ht - 0.6, 24), c.R.material('glass', { color: 0x6080a0 }), 0, TANK_Y + Ht / 2, 0); water.castShadow = false;
  const blast = light(c, { pos: [0, TANK_Y + 4, 0], color: 0xffa050, intensity: 0, range: 90, cast: false, flicker: 'fire' });
  const glowS = halo(c, 0xff9040, 30, 0, TANK_Y + 4, 0, 0);
  let fire = null;
  const apply = v => {
    const t = v * 2.2;
    S.forEach((q, i) => {
      const d = R + q.v * t, y = Math.max(0.2, TANK_Y + Ht / 2 + q.up * t - 9 * t * t), out = Math.min(d, 30);
      staves.put(i, Math.sin(q.a) * out, y, Math.cos(q.a) * out, t * q.w, q.a, t * q.w * 0.6, v > 0.95 ? 0.001 : 1);
    });
    staves.done();
    hoops.forEach((h, i) => { h.scale.setScalar(1 + t * (1.5 + i * 0.3)); h.visible = v < 0.25; });
    roof.position.set(t * 5, TANK_Y + Ht + 10 * t - 9 * t * t, -t * 8); roof.rotation.set(t * 2, 0, t); roof.visible = v < 0.9;
    water.visible = v < 0.12; water.scale.set(1 + v * 8, 1 - v * 5, 1 + v * 8);
  };
  let last = 0; apply(c.thing.v);
  return {
    set(v) {
      apply(v);
      const k = v > 0 ? Math.max(0, 1 - v) : 0;
      blast.set({ intensity: v > 0 ? 200 + 1500 * k * k : 0 }); glowS.material.opacity = k * 0.4 * flashK(c);
      if (v > 0 && last === 0 && !fire) { const p = c.thing.pos; fire = emit(c, 'fire', { pos: [p[0], p[1] + TANK_Y, p[2]], size: 6 }); emit(c, 'smoke', { pos: [p[0], p[1] + TANK_Y + 6, p[2]], size: 8 }); }
      last = v;
    },
  };
}
