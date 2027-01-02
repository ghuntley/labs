// Endless scenery for chases and flights: one tile of set dressing repeated along -Z.
import * as THREE from './three.js';
import * as A from './assets.js';
import { Builder, disposeTree } from './build.js';
import { surfacesReady } from './materials.js';
import { applyMood } from './mood.js';
import { season } from './clutter.js';
import { Site, loadWorld } from './world.js';
import { BEASTS, craft } from './beast.js';

const TILE = 240;

export async function buildCourse(R, beat, sim, ctx = {}) {
  const env = beat.env, LEAF = await A.foliage();
  await loadWorld(env === 'void' ? 'waste' : env);
  const S = new Site(beat, { ...sim.L, hw: sim.hw, z0: -TILE, z1: 0 }, R.q, ctx), B = S.B, r = S.R, has = k => S.has(k);
  const space = env === 'void' && !has('hive');
  let obs = 'rock', veh = sim.air ? 'cutter' : 'speeder', floorY = sim.air ? -30 : 0, light = { mode: 'out', fogK: 0.35, az: -2.3 };
  const along = (n, fn) => { for (let i = 0; i < S.n(n); i++) fn(i % 2 ? 1 : -1, -r() * TILE, i); };
  const ground = (mat, tint, amp = 10, wall = 0, o) => {
    B.cast = false; B.mat(mat, tint, o);
    const f = (x, z) => { const o = Math.max(0, Math.abs(x) - sim.hw - (sim.air ? 30 : 14)), w = Math.sin(z / TILE * Math.PI * 2); return floorY + Math.min(1, o / 30) * (S.N(x * 0.03, w * 3 + 10) * amp + wall * Math.min(1, o / 60)); };
    B.terrain(-300, -TILE, 300, 0, 40, f, (x, y, z, c) => { const v = 0.8 + 0.4 * S.N(x * 0.1, Math.cos(z / TILE * 6.283) * 4); return [c[0] * v, c[1] * v, c[2] * v]; });
    B.cast = true; return f;
  };
  const far = new THREE.Group();

  if (space) {
    obs = 'asteroid';
    const pc = { night: 0x6a88b8, red: 0xc05030, green: 0x50a070, fire: 0xc06030, gold: 0xc0a060, dawn: 0x8090c0, dusk: 0xa08070 }[beat.mood] || 0x7088a8;
    light = { mode: 'space', planet: has('pearl') ? [0.2, 0.1, -1, 0.3] : [-0.5, -0.25, -1, 0.55], planetC: has('pearl') ? 0xe8e4dc : /hubris/i.test(beat.place) ? 0xb8c8e0 : pc, rings: has('rings'), city: /cadia|fleet|scarus|jeganda/i.test(beat.place), az: -0.6 };
    if (has('rings')) light.planet = [0.4, 0.1, -1, 0.3];
    along(/debris|obol|wound|quill/i.test(beat.place) ? 30 : 12, (s, z, i) => B.model(BEASTS.asteroid, s * r.range(60, 220), r.range(-90, 90), z, i, r.range(3, 16), { rx: i }));
    if (has('essene') && beat.hero !== 'Maxilla') { const e = craft('essene', { det: 0.1 }); e.position.set(30, -10, -420); e.rotation.y = 2.6; e.scale.setScalar(2); far.add(e); }
    if (beat.hero === 'Maxilla') veh = 'essene';
    if (/fleet|frigate|izar|cadia|cadian|jeganda/i.test(beat.place) || sim.combat) for (let i = 0; i < 6; i++) { const w = craft('warship', { det: 0.1 }); w.position.set((i % 2 ? 1 : -1) * r.range(120, 300), r.range(-80, 80), -r.range(250, 600)); w.rotation.y = r.range(2, 4); w.scale.setScalar(r.range(1, 2)); far.add(w); }
    if (/obol/i.test(beat.place)) { floorY = -60; ground('basalt', [1.6, 1.8, 1.7], 40, 30); }
  } else if (has('hive')) {
    obs = 'spire'; floorY = -80; light = { mode: 'out', fogK: 0.25, az: -2 };
    ground('concrete', [1.5, 1.5, 1.5], 5);
    along(40, (s, z, i) => S.m(i % 3 ? 'hab' : 'spire', s * r.range(40, 220), floorY, z, i, r.range(1, 2.2)));
  } else if (env === 'cavern') {
    const lava = beat.mood === 'fire'; obs = 'stalag'; veh = 'pod';
    light = { mode: 'in', pow: 1.6, fogK: 0.8, base: lava ? [0.9, 0.45, 0.25] : [0.45, 0.55, 0.7] };
    floorY = sim.air ? -22 : 0;
    const f = ground('basalt', [1.8, 1.7, 1.7], 6, 50);
    if (lava) { const L = { c1: 0x401000, c2: 0xff5a10, emit: 3, scale: 0.04, speed: 0.6 }; if (sim.air) S.liquid(-150, -900, 150, 200, floorY + 0.5, L).userData.follow = true; else for (const s of [-1, 1]) S.liquid(s > 0 ? sim.hw + 3 : -sim.hw - 30, -900, s > 0 ? sim.hw + 30 : -sim.hw - 3, 200, 0.15, L).userData.follow = true; }
    B.cast = false; B.mat('rock', 0x807870).ceil(-120, -TILE, 120, 0, floorY + 60, 20); B.cast = true;
    along(40, (s, z, i) => { const x = s * r.range(sim.hw + 6, sim.hw + 40); S.m('stalag', x, f(x, z) - 1, z, i, r.range(2, 6)); S.m('stalag', x * 0.8, floorY + 60, z, i, r.range(3, 7), { rx: Math.PI }); });
    if (!lava) along(30, (s, z, i) => S.m('crystals', s * (sim.hw + r.range(2, 8)), 0, z, i, r.range(1, 2), { glow: 0x60c0ff, emit: 0.2 }));
  } else if (env === 'wild') {
    obs = sim.air ? 'spire2' : 'rock';
    const f = ground('grass', [0.85, 1.05, 0.7], sim.air ? 10 : 14, 0, { alt: ['meadow', 0.5, 0xa8c890, 4, 0] });
    if (!sim.air) { B.cast = false; B.mat('dirt').floor(-sim.hw - 2, -TILE, sim.hw + 2, 0, 0.03, 20); B.cast = true; }
    if (has('pylon')) { along(5, (s, z, i) => S.m('pylon', s * r.range(40, 150), -2, z, i, r.range(1.5, 3))); along(20, (s, z) => { const x = s * r.range(14, 60); S.rock(x, f(x, z), z, r.range(2, 5)); }); }
    else along(sim.air ? 260 : 60, (s, z, i) => { const x = sim.air ? r.range(-200, 200) : s * r.range(16, 90); S.farTree(x, f(x, z) - 1, z, sim.air ? (Math.abs(x) < 30 ? r.range(1.2, 1.6) : r.range(2.5, 4)) : r.range(1, 1.6), i % 3 ? 'pine' : 'tree', 0xd0d8c0); });
  } else if (env === 'mountain') {
    B.snow = 1; light.snow = 1; light.ambK = 0.7; light.powK = 1.3; obs = 'ice';
    const f = ground('snow', [1.2, 1.25, 1.38], 10, 40, { drift: 0.8, alt: ['scree', 0.32, 0x90949a, 8, 0.5] });
    along(14, (s, z) => { const x = s * r.range(14, 40); S.rock(x, f(x, z), z, r.range(2, 4), 0x9aa0a8); });
    along(70, (s, z) => { const x = s * r.range(16, 80); S.farTree(x, f(x, z) - 1, z, r.range(1, 1.8), 'pine'); });
    S.weather = { k: 'snow', rate: 120, wind: 4 };
  } else if (env === 'waste') {
    const f = ground('dirt', 0xc8b0a0, 16, 10, { alt: ['scree', 0.42, 0xc0a890, 8, 0.5] });
    along(16, (s, z) => { const x = s * r.range(13, 40); S.rock(x, f(x, z), z, r.range(1.5, 4), 0xc8b0a0); });
    along(30, (s, z, i) => { const x = s * r.range(15, 80); if (i % 2) S.m('balltree', x, f(x, z) - 0.5, z, i, r.range(1.2, 2.2)); else if (i % 4 === 0) { const w = r.range(20, 40) / 20; S.p('crag', x + s * 15, f(x, z) - 1, z, -s * 1.57, w, 0xc0a898, { sy: w * 1.6 }); } else S.p('cliff', x, f(x, z) - 1, z, i, r.range(1.5, 4), 0xc0a898); });
  } else if (env === 'swamp') {
    obs = 'crate';
    ground('grass', 0xd0b870, 3);
    B.cast = false; B.mat('dirt', 0xb09878).floor(-sim.hw - 2, -TILE, sim.hw + 2, 0, 0.03, 20); B.cast = true;
    for (let i = 0; i < S.n(1400); i++) { const s = i % 2 ? 1 : -1, x = s * (sim.hw + 2 + r() ** 2 * 50); B.card(LEAF, [0.754, 0.008, 0.996, 0.492], x, 0, -r() * TILE, 4, 2.6, r() * 3, { tint: 0xe0c070 }); }
    along(3, (s, z, i) => S.m('harvester', s * r.range(35, 70), 0, z, i, 1.6));
  } else if (env === 'coast') {
    obs = 'boat'; floorY = -1.5;
    S.liquid(-400, -900, 400, 200, floorY, { c1: 0x12302e, c2: 0x0a1a1c, scale: 0.05 }).userData.follow = true;
    for (const s of [-1, 1]) {
      B.mat('paving').box(s > 0 ? sim.hw + 4 : -80, -4, -TILE, s > 0 ? 80 : -sim.hw - 4, 0, 0);
      for (let z = 0; z > -TILE; z -= 12) S.house(s * (sim.hw + 10), z - 6, -s * 1.57, 12, r.range(10, 20), 10, { mat: 'plaster', tint: r.pick([0xe0c8a8, 0xd8b0a0, 0xc8c8b0, 0xe0d8c0]) });
      for (let z = -10; z > -TILE; z -= 30) { B.plain(0x2a2a2a, { metal: 0.8 }).cyl(s * (sim.hw + 5), 0, z, 0.12, 9, 6); S.m('banner', s * (sim.hw + 3.8), 8.5, z, 0, 1.3, { tint: r.pick([0x8a1414, 0x1e3a6a, 0x8a6a1a]), double: true }); }
    }
    for (let z = -60; z > -TILE; z -= 120) B.at(0, -3, z, 0, () => { B.mat('ashlar', 0xc8c0b0).archWall(40, 19, 5, 27, 17.5, { pointed: false }); });
  } else {
    // dome or city
    obs = 'barrier'; S.tech = true;
    light = { mode: 'out', sky: 'night', gain: [0.3, 0.33, 0.45], fogC: [0.12, 0.12, 0.14], fogK: 0.3, az: 1.9, el: 0.9, envI: 2.2, exp: 1.15 };
    floorY = -30; ground('concrete', [1.5, 1.5, 1.6], 0);
    B.mat('plate', 0x9aa0a8).box(-sim.hw - 2, -1, -TILE, sim.hw + 2, 0, 0);
    B.glow(0x60c0ff, 2.5); for (const s of [-1, 1]) B.box(s * (sim.hw + 1.8) - 0.15, 0, -TILE, s * (sim.hw + 1.8) + 0.15, 0.4, 0);
    for (let z = 0; z > -TILE; z -= 12) B.floor(-0.15, z - 5, 0.15, z, 0.02);
    along(36, (s, z, i) => S.m(i % 2 ? 'spire' : 'hab', s * r.range(30, 150), floorY, z, i, r.range(0.8, 1.8)));
    for (let z = -40; z > -TILE; z -= 80) B.at(0, 0, z, 0, () => B.mat('marble', 0xc0c0c0).archWall(34, 22, 2, 28, 20, { pointed: false }));
  }

  const tile = B.build(), tiles = [tile, tile.clone(), tile.clone()];
  const group = new THREE.Group(); group.add(...tiles, far, S.group);
  await Promise.all([surfacesReady(), applyMood(R, beat.mood, season(S, light))]);
  R.lamps = []; R.scene.add(group);

  // obstacle prototypes
  const protos = [0, 1, 2].map(i => {
    const P = new Builder({ lite: !!R.q.lite, loose: true }); const keep = S.B; S.B = P;
    // unit-radius prototypes
    if (obs === 'asteroid') P.model(BEASTS.asteroid, 0, 0, 0, i * 2, 1, { rx: i });
    else if (obs === 'spire') { P.mat('wallc', 0x707070).box(-0.8, -20, -0.8, 0.8, 1.2, 0.8); P.glow(0xff4020, 4).blk(0, 1.2, 0, 0.3, 0.3, 0.3); P.glow(0xffb060, 1.5); for (let k = 0; k < 12; k++) P.blk(0, 0.6 - k * 0.8, 0.81, 1.2, 0.15, 0.02); }
    else if (obs === 'spire2') { P.mat('bark').cyl(0, -8, 0, 0.5, 12, 8, 0.3); }
    else if (obs === 'stalag') S.m('stalag', 0, sim.air ? -3 : 0, 0, i, 0.8, { sy: sim.air ? 1.4 : 0.6 });
    else if (obs === 'ice') { P.snow = 1; if (i) S.boulder({ x: 0, z: 0, r: 1, v: i * 2 + 1 }, 1.4, 0x9aa0a8); else S.m('icespike', 0, 0, 0, i, 0.55, { sy: 0.4 }); }
    else if (obs === 'crate') S.m('bale', 0, -0.05, 0, i * 1.3, 1.05);
    else if (obs === 'barrier') { S.m('barrier', 0, 0, 0, 0, 0.7, { sy: 1.3 }); P.glow(0xff3020, 4).blk(0, 1.5, 0, 0.3, 0.2, 0.3); }
    else if (obs === 'boat') { P.mat('wood', 0xa08060).lathe(0, -0.9, 0, [[0.4, 0], [0.9, 0.6], [1, 1.3], [0, 1.3]], 10, { sz: 1.8 }); P.cyl(0, 0, 0, 0.06, 3, 5); P.mat('linen', 0xe0d0b0, { double: true }).face([0, 1, 0], [0, 1, -1.5], [0, 2.8, -0.2], [0, 3, 0]); }
    else S.boulder({ x: 0, z: 0, r: 1, v: i * 2 }, 1.3);
    if (obs === 'spire2') for (let k = 0; k < 6; k++) P.card(LEAF, [0.004, 0.008, 0.246, 0.492], Math.sin(k) * 0.8, -1 + (k % 3), Math.cos(k) * 0.8, 3.5, 3.5, k);
    S.B = keep; return P.build();
  });
  const obstacles = sim.obs.map(o => { const m = protos[o.v % 3].clone(); m.position.set(o.x, o.y, o.z); m.scale.setScalar(o.r); if (obs === 'asteroid' || obs === 'rock') m.rotation.y = o.v; m.visible = false; group.add(m); return m; });

  return {
    group, veh, emit: [], weather: S.weather, space, mood: S.M, obstacles, indoor: false, clueH: [],
    update(dt, focus) {
      const base = Math.floor(-focus.z / TILE) * -TILE;
      tiles.forEach((t, i) => { t.position.z = base + TILE - i * TILE; });
      far.position.z = focus.z * 0.85;
      for (const c of S.group.children) if (c.userData.follow) c.position.z = focus.z - 300;
      sim.obs.forEach((o, i) => { const d = focus.z - o.z; obstacles[i].visible = !o.hit && d > -20 && d < (sim.air ? 450 : 220); });
    },
    dispose() { disposeTree(group); },
  };
}
