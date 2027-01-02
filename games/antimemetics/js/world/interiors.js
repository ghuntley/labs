// Rooms of the Organization and the places its people end up.
import { PI, N, S_, E, W, face, THREE, woods, terrain, fbm2, block, skyline, shaft, motes, smoke, beast, Spider, heave, rise, rng, house, undergrowth } from './common.js';

const win = (at, w = 2, y0 = 0.9, y1 = 2.5, o) => ({ at, w, y0, y1, ...o });
const gap = (at, w = 1.4, y1 = 2.4) => ({ at, w, y0: 0, y1 });
const row = (n, from, step, w, y0, y1, o) => Array.from({ length: n }, (_, i) => win(from + i * step, w, y0, y1, o));

// A framed window with nothing but light behind it.
function pane(S, x, y, z, w, h, a, c, gain = 1, blinds = 0) {
  if (S.dry) return;
  S.windows.push({ x, y, z, w, h, a, c, fake: true, floor: 0 });
  S.k.at(x, y, z, a, k => {
    for (let i = 0; i < 6; i++) k.panel(gain * (0.55 + i * 0.16), c, 0, i * h / 6, 0.005, w, h / 6 + 0.002);
    const n = Math.max(2, Math.round(w / 0.9)), f = 0x2c2a28;
    for (let i = 0; i <= n; i++) k.box('satin', f, -w / 2 + i * w / n, 0, 0.03, 0.06, h, 0.06, { skip: '' });
    for (const v of [0, 0.68, 1]) k.box('satin', f, 0, v * h - 0.03, 0.03, w + 0.06, 0.06, 0.06, { skip: '' });
    k.box('satin', 0x8a8478, 0, -0.08, 0.08, w + 0.2, 0.05, 0.16, { skip: '' });
    for (let i = 0; i < blinds * 14; i++) k.box('satin', 0x9a9080, 0, h - 0.08 - i * 0.07, 0.08, w, 0.04, 0.01, { skip: '' });
  });
}

// Woodland seen through Wyeleigh's windows.
function outside(S, { y = -0.3, avoid, n = 90, r = 70 } = {}) {
  if (S.dry) return;
  S.k.floor('grass', 0x9aa890, 0, y, 0, 600, 600);
  woods(S, n, -r, -r, r, r, { avoid, ground: () => y, solid: false, far: 50 });
}

function liftCar(S, { w = 2.4, d = 2.6, h = 2.6, wall = 'steel', wc = 0xaaaaaa, floor = 'plate', fc = 0x777777, c = 0xd8e8ff } = {}) {
  const r = S.room(w, d, h, { wall, wc, floor, fc, ceil: 'steel', cc: 0x666666, holes: { n: [gap(w / 2, 1.5, 2.2)] } });
  S.k.box('metal', 0x999999, -0.2, 0.95, d / 2 - 0.06, w - 0.6, 0.04, 0.04, { skip: '' });
  S.lamp(0, h, 0, c, { w: 1, d: 1, r: 5, p: 5 });
  S.wallPic(r, 'e', d * 0.3, 1.3, 'buttons', 0.2);
  S.L.camDist = 0.6; S.L.surface = 'metal'; S.L.amb = 'hum'; S.L.tight = true;
  return r;
}

function corridor(S, len, { w = 3.2, h = 3, wall = 'plaster', wc = 0xb8bcb8, floor = 'lino', fc = 0x9a9a90, c = 0xe8f0ff, every = 5, doors = true, holes = {}, lamp = {}, ceil = 'ceiling', ...o } = {}) {
  const r = S.room(w, len, h, { wall, wc, floor, fc, ceil, holes, ...o });
  for (let z = -len / 2 + every / 2, i = 0; z < len / 2; z += every, i++) {
    S.lamp(0, h, z, c, { w: 0.3, d: 1.2, r: every * 1.4, ...(lamp.each?.(i) || lamp) });
    if (doors && !holes.w && i % 2 === 0) S.door(r, 'w', z - r.z0 + 1.2, o.doorC ?? 0x5a6670, o.labels?.[i / 2]);
    if (doors && !holes.e && i % 2 === 1) S.door(r, 'e', z - r.z0 - 1, o.doorC ?? 0x5a6670);
  }
  S.L.surface = 'hard'; S.L.amb = 'hum';
  return r;
}

function hall30(S, dark) {
  S.setMood(dark ? 'dark' : 'cold', dark ? { fog: 0.03, exp: 1.8, sunK: 0.4 } : { fog: 0.01, exp: 1.5, sunK: 1.1, fogC: '#1a1e22' });
  const r = S.room(70, 110, 22, { wall: 'precast', wc: 0x8a8c8c, floor: 'hangar', fc: 0x9a9a98, ceil: 'concrete', cc: 0x555555, trim: null });
  S.L.zones[0].x0 = -22; S.L.zones[0].x1 = 22; S.L.zones[0].z0 = -30;
  for (let z = -50; z <= 50; z += 12.5) for (const x of [-26, 26]) { S.box('concrete', 0x888888, x, 0, z, 2.4, 22, 2.4); S.k.box('concrete', 0x777777, 0, 20, z, 70, 2, 1.6, { skip: '' }); }
  for (let z = -45; z <= 45; z += 15) for (const x of [-12, 12]) {
    if (dark) { S.k.box('satin', 0x333333, x, 19.8, z, 3, 0.2, 1, { skip: '' }); continue; }
    S.lamp(x, 19.9, z, 0xd8e4f0, { w: 3, d: 1, r: 22, i: 1.2, p: 260, gain: 5 }); shaft(S, [x, 19.8, z], [x, 0, z], 2.2, 0xc8d8ff, 0.025);
  }
  S.prop(dark ? 'holedlock' : 'bigairlock', 0, 54.6, PI, undefined, { solid: false });
  S.flat('hazard', 0, 0, 52, 10, 0.8);
  for (const x of [-8, 8]) S.k.floor('matte', 0xa08a30, x, 0.005, 10, 0.15, 80);
  // the lorry and the wrong machine
  const a = 2.2; S.prop('lorry', 0, -14, a); S.on('warhead', -Math.sin(a) * 1.1, 1.15, -14 - Math.cos(a) * 1.1, a, undefined, { glow: dark ? 0 : 1 });
  S.prop('switchbox', 3.2, -10.5, 0.4, undefined, { solid: false, glow: dark ? 0 : 1 });
  S.k.rod('matte', 0x111111, [1.2, 1.4, -13], [2, 0.03, -12], 0.03); S.k.rod('matte', 0x111111, [2, 0.03, -12], [3.1, 0.05, -10.6], 0.03);
  if (!dark) { S.light(3, 1, -10, 0xff3020, 6, 0.8, { p: 6 }); motes(S, -10, 0, -20, 10, 8, 30, 0xc8d8ff, 10, 0.03); }
  S.over.fieldH = 20; S.shadowR = 16; S.L.amb = 'hall'; S.L.camDist = 1.3; S.L.speed = 1.5;
  return r;
}

function skullRoom(S, breach) {
  S.setMood(breach ? 'alarm' : 'warm', { fog: 0.02, sunK: 1.2 });
  S.zone(-4.5, -7, 4.5, 7, 0, 0, 'z', { h: 5, room: true });
  const k = S.k;
  k.floor('hex', 0xbbbbbb, 0, 0, 0, 14, 24);
  if (!S.dry) {
    // inside of a cranium
    const g = new THREE.SphereGeometry(1, 40, 20, 0, PI * 2, 0, PI / 2), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + (fbm2(v.x * 3 + 5, v.z * 3 + v.y * 2) - 0.5) * 0.25; p.setXYZ(i, v.x * 7.5 * n, v.y * 7 * n, v.z * 12 * n); }
    const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    g.computeVertexNormals(); k.geo('plaster', 0xd8c8a0, g, 0, -0.2, 0, { uvk: 30 });
    for (let i = -4; i <= 4; i++) { const z = i * 2.4, s = Math.sqrt(1 - (z / 12) ** 2); const t = new THREE.TorusGeometry(1, 0.035, 6, 24, PI); k.geo('plaster', 0xc0ae88, t, 0, -0.1, z, { sx: 7.2 * s, sy: 6.7 * s, sz: 8 }); }
  }
  S.prop('longtable', 0, 0); S.prop('airlock', 0, 8.2, PI, undefined, { solid: false });
  k.box('plaster', 0xc0ae88, 0, 0, 9.4, 6, 5, 1);
  for (const z of [-2, 0, 2]) S.bulb(0, 6.4, z, breach ? 0xff5040 : 0xffd0a0, { drop: 3.6, r: 8, p: 10, fl: breach ? 1 : 0 });
  S.seat('t1', -1.35, -1.2, E, 'officechair'); S.seat('t2', 1.35, -0.6, W, 'officechair'); S.seat('t3', 0, -3.2, 0, 'officechair');
  for (const [x, z, a] of [[-1.35, 0.6, E], [1.35, 1.2, W], [-1.35, -2.2, E], [1.35, -2, W]]) S.prop('officechair', x, z, a + (breach ? 1 : 0), undefined, breach && x < 0 ? { rz: 1.4, y: 0.3 } : {});
  S.clutter(0, 0.78, -1, 4, 0.8); S.clutter(0, 0.78, 1.2, 3, 0.8);
  S.on('folder', 0.2, 0.78, 2.1, 0.2); S.spot('paper', 0.2, 2.1, 0.85);
  S.mark('door', 0.8, 4.2, PI, { to: breach ? 'in' : undefined }); S.mark('in', 0.6, 3.6);
  if (breach) { S.extra('hix', -2.4, 2.2, 1, 'lie'); S.extra('devlin', -2.6, -1.5, 2, 'lie'); S.start(1.6, 2.2, face(1.6, 2.2, 1.35, -0.6)); S.litter(30, -3, -4, 3, 4); S.light(0, 1.5, 7, 0xff2010, 8, 1.5, { fl: 1, p: 15 }); }
  else S.start(0, 5.5, N);
  S.cam('open', [3.8, 3.2, 6], [0, 0.8, -1], 50);
  S.L.surface = 'soft'; S.L.amb = 'hall'; S.need.add('germ');
}

export const INTERIORS = {
  archive(S) {
    S.setMood('dim', { fog: 0.03, sun: '#b8c8d0', exp: 1.5 });
    const r = S.room(16, 26, 4.2, { wall: 'concrete', wc: 0x8a8c88, floor: 'floor', fc: 0x8a8a86, ceil: 'concrete', cc: 0x555555 });
    for (let j = 0; j < 4; j++) for (const x of [-5.6, -2.5, 2.5, 5.6]) if (!(j === 3 && Math.abs(x) < 3) && !(j === 0 && x > 5)) S.prop('archive', x, -8 + j * 4.2, E);
    for (let j = 0; j < 5; j++) { const z = -10 + j * 5; S.lamp(0, 4.2, z, 0xcfe0e8, { w: 0.3, d: 1.4, r: 7, p: 10, fl: j === 1 ? 1 : 0, i: j === 3 ? 0.4 : 1 }); if (j % 2) for (const x of [-4, 4]) S.lamp(x, 4.2, z, 0xcfe0e8, { w: 0.3, d: 1.4, r: 5, i: 0.6, real: false }); }
    S.pipes(-7.6, 3.9, -13, -7.6, 13);
    S.workstation(0, 8.5, 0); S.on('desklamp', -0.6, 0.76, 8.3, 0.5); S.light(0, 1.6, 8.8, 0xffc890, 5, 1.2, { p: 6 });
    S.spot('terminal', -0.1, 8.4, 1.1); S.start(0.6, 10.6, N);
    S.spot('shelf1', -2.05, 1.2, 1.4); S.spot('shelf2', 2.05, -3.4, 1.2); S.spot('shelf3', -5.15, -7.5, 1.5); S.spot('shelf4', 5.15, 0.8, 1.3); S.spot('shelf5', -2.05, -8.5, 1.1);
    for (const n of ['shelf1', 'shelf2', 'shelf3', 'shelf4', 'shelf5']) { const s = S.L.spots[n]; S.on('folder', s.x, 1.315, s.z, 0.3); }
    S.prop('desk', 6, -12.4); S.wallPic(r, 'n', 14, 1.9, 'cctv', 2.2, { frame: 0x111111 }); S.light(6, 2, -11.5, 0x80c0a0, 5, 0.8, { p: 5 }); S.spot('cctv', 6, -12.6, 1.7, { r: 2.4 });
    S.prop('bulkhead', 0, -12.6, 0, undefined, { s: 0.9 }); S.wallPlate(r, 'n', 8, 3.3, '3011A', 1.4, { bg: '#c8a020', fg: '#111' }); S.spot('door', 0, -11.2, 1.4);
    S.against(r, 'e', 22, 'cabinet'); S.against(r, 'e', 22.6, 'cabinet'); S.against(r, 'w', 23, 'cabinet');
    S.extra('civm', -4, -5.5, 1.5, 'idle2'); S.extra('civf', 4, -6, -1.5, 'crossed');
    S.litter(14, -6, -10, 6, 10); motes(S, -6, 0.5, -10, 6, 3.5, 10, 0xc8d8e0, 5);
    S.cam('open', [0.8, 3.2, -6], [0, 1, 9], 45); S.L.amb = 'hum';
  },

  reception(S) {
    S.setMood('office', { az: 200, el: 25 });
    const r = S.room(10, 8, 3.2, { wall: 'plaster', wc: 0xd8d4cc, floor: 'marble', fc: 0xcccccc, holes: { n: [win(5, 8.6, 0.3, 2.9)] }, dado: null });
    // city and river four floors down
    if (!S.dry) {
      S.k.floor('asphalt', 0x888888, 0, -16, -30, 400, 50); S.k.box('concrete', 0x999999, 0, -17, -55, 400, 1.2, 2);
      S.water = { y: -18, amp: 0.15, deep: 0x1c2a30, shallow: 0x2c3c40 };
      S.k.floor('concrete', 0x777777, 0, -16, -260, 800, 200); skyline(S, 0, -150, 40, 260, 50, { y: -16, arc: [PI * 0.6, PI * 1.4], h0: 20, h1: 90 });
      for (let i = 0; i < 12; i++) S.prop('carlo', -60 + i * 11, -14 - (i % 3) * 5, i % 2 ? E : W, [0x8a1c1c, 0xcccccc, 0x223355, 0x333333][i % 4], { y: -16, solid: false });
      const f = S.live('ferry', 'ferry', 0, -18, -100, E); S.tick(dt => { f.obj.position.x = ((S.t * 3 + 60) % 240) - 120; });
    }
    S.daylight(0, 2, -3, 0xd8e8ff, 9, 1.2);
    S.prop('reception', 2.6, 0.5, W); S.on('monitor', 2.75, 0.76, 0.5, E); S.mark('desk', 3.5, 0.5, W);
    S.against(r, 'w', 4.5, 'sofa', 0x3a3f48); S.prop('table', -2.9, 0.5, E, undefined, { s: 0.7 }); S.on('tablet', -2.9, 0.53, 0.6, 0.4, undefined, { rx: -PI / 2 });
    S.k.box('satin', 0x2a1c18, -4.3, 0, 2.2, 0.4, 0.3, 0.18); S.spot('bag', -4.3, 2.2, 0.4);
    S.against(r, 'e', 1, 'plant'); S.against(r, 'w', 1, 'plant'); S.against(r, 's', 8.5, 'plant');
    S.wallPic(r, 'w', 4.5, 1.9, 'art', 1.3, { frame: 0x222222, h: 1 }); S.wallPic(r, 'e', 4.5, 1.9, 'land', 1.8, { frame: 0x222222 });
    const d = S.door(r, 'e', 6.8, 0x3a2a20, 'C-LEVEL'); S.mark('door', d.x, d.z, W);
    S.k.box('metal', 0xaaaaaa, -1.5, 0, 3.97, 1.8, 2.4, 0.06); S.k.box('matte', 0x111111, -1.5, 0, 3.93, 0.02, 2.4, 0.02); S.mark('lift', -1.5, 3.3, 0, { pace: 1.8 });
    S.mark('corner', 4.2, -3, face(4.2, -3, 0, 0), { pose: 'crossed' });
    S.spot('window', -1, -3.8, 1.6); S.start(-1.5, 1.2, face(-1.5, 1.2, 3.5, 0.5));
    S.flat('rug', -3.2, 0, 0.5, 3.4, 2.4, E); S.lamps(r, 2, 2, 0xfff0e0, { w: 0.6, d: 0.6, i: 0.5, p: 5 });
    S.cam('open', [3.5, 1.8, 3.2], [-2, 1.3, -2], 50);
  },

  mahlo(S) {
    S.setMood('warm', { sunK: 1.1, exp: 1.35 });
    const r = S.room(8, 8, 3.4, { wall: 'panel', wc: 0xffffff, floor: 'parquet', fc: 0x9a8070, ceil: 'plaster', cc: 0x8a8070, trim: 0x1a100a });
    S.flat('rug', 0, 0, 0, 4.4, 3.2, E);
    S.prop('bigdesk', 0, -1.2); S.seat('chair', 0, -2.1, 0, 'armchair', { c: 0x3a1a14 }); S.seat('start', 0, 0.3, N, 'armchair', { c: 0x2e3a2a });
    S.on('desklamp', -0.7, 0.79, -1.4, 0.6); S.on('monitor', 0.72, 0.79, -1.25, PI + 0.9); S.on('folder', -0.1, 0.795, -1.3, 0.1); S.on('papers', 0.1, 0.79, -0.95, 1);
    S.light(-0.6, 1.5, -1.2, 0xffb870, 6, 1.4, { p: 8 }); S.bulb(0, 3.4, 0.5, 0xffc890, { drop: 0.5, r: 8, i: 0.7, p: 6 });
    for (const at of [1.2, 2.5, 5.5, 6.8]) S.against(r, 'n', at, 'bookcase');
    for (const at of [2, 3.3, 4.6]) S.against(r, 'w', at, 'bookcase');
    S.wallPic(r, 'n', 4, 2, 'land', 1.6, { frame: 0x8a6a30 }); S.wallPic(r, 'e', 3, 1.8, 'art', 1, { frame: 0x8a6a30, v: 2 });
    S.against(r, 'e', 1, 'floorlamp'); S.light(3.6, 1.8, -3, 0xffb870, 5, 0.8, { p: 5 });
    S.prop('table', 3.3, 1.2, W, undefined, { s: 0.8 }); S.on('tablet', 3.3, 0.615, 1.2, 0.5, undefined, { rx: -PI / 2 });
    S.door(r, 's', 4, 0x2a1a12);
    S.mark('side', -1.5, -0.1); S.mark('shelf', -3.1, -0.8, W, { fixed: true }); S.mark('behind', 0.9, -2.3);
    S.spot('corner', -3.2, 2.8, 1); S.spot('tablet', 3.3, 1.2, 0.7);
    S.cam('open', [3, 2.2, 3.2], [0, 1, -1], 45); S.L.surface = 'wood';
  },

  canteen(S) {
    S.setMood('office', { az: 250, el: 30, sunK: 1.5 });
    const r = S.room(22, 26, 4.5, { wall: 'plaster', wc: 0xd0ccc0, floor: 'terrazzo', fc: 0xbbbbbb, holes: { w: row(6, 2.5, 4.2, 3.4, 0.8, 3.8) } });
    outside(S, { avoid: (x, z) => x > -16 || Math.abs(z) > 60 });
    for (let i = 0; i < 3; i++) S.daylight(-9, 2.5, -8 + i * 8, 0xfff0dc, 10, 1);
    const R = rng(4); let n = 0;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
      const x = -7 + i * 4.4, z = -7 + j * 3.6; n++;
      S.prop('table', x, z);
      for (const [dx, dz, a] of [[-0.4, -0.7, 0], [0.4, -0.7, 0], [-0.4, 0.7, PI], [0.4, 0.7, PI]]) {
        const key = `${i}${j}${dx > 0 ? 'r' : 'l'}${dz > 0 ? 's' : 'n'}`;
        const named = { '12ln': 't2', '23ln': 't3', '23rn': 't4', '23rs': 't5', '13rn': 'seat' }[key];
        if (named) { S.seat(named, x + dx, z + dz, a, 'chair', { c: 0x8a4a2a }); if (named !== 'seat') S.on('tray', x + dx, 0.76, z + dz * 0.3, a); }
        else S.prop('chair', x + dx, z + dz, a + R.range(-0.3, 0.3), 0x8a4a2a, { solid: false });
      }
    }
    S.on('tray', -3, 0.76, 4.0, 0); S.on('phone', -2.5, 0.775, 4.0, 0.4, undefined, { rx: -PI / 2 }); S.spot('phone', -2.5, 4.0, 0.85);
    S.start(-2.6, 5.2, N);
    for (const x of [-4, 0.5, 5]) S.prop('cafeteria', x, -11.2);
    S.wallPlate(r, 'n', 11, 3.2, 'REFECTORY', 3, { bg: null, fg: '#333', wide: 5 });
    for (let i = 0; i < 4; i++) S.box('concrete', 0xaaaaaa, 8.5, 0, -8 + i * 5.5, 0.6, 4.5, 0.6, { solid: true });
    S.lamps(r, 3, 4, 0xfff4e4, { w: 1.6, d: 0.4, i: 0.5, p: 14 });
    const d = S.door(r, 'e', 20, 0x6a7078); S.mark('door', d.x, d.z, W);
    S.k.box('metal', 0xaaaaaa, 4, 0, 12.96, 2, 2.5, 0.08); S.k.box('matte', 0x111111, 4, 0, 12.91, 0.02, 2.5, 0.02); S.pic('exit', 4, 2.9, 12.98, 0.7, PI);
    S.spot('exit', 4, 12, 1.3); S.spot('hall', 4, -4, 1.4, { r: 3 });
    S.against(r, 's', 3, 'plant'); S.against(r, 's', 20, 'plant'); S.wallPic(r, 'e', 8, 1.8, 'notes', 2.4, { frame: 0x444444 }); S.wallPic(r, 'e', 13, 2.8, 'clock', 0.6);
    S.cam('open', [9, 3.6, -10], [-3, 0.8, 4], 50); S.L.amb = 'canteen';
  },

  lift(S) {
    S.setMood('cold', { exp: 1.2 });
    const r = liftCar(S);
    S.room(3, 6, 2.8, { cz: -4.5, wall: 'concrete', wc: 0x777777, floor: 'floor', walk: false, open: 's', trim: null });
    S.lamp(0, 2.8, -5, 0xff6040, { r: 5, p: 5, fl: 1 });
    S.layer('doors', k => { k.box('metal', 0xbbbbbb, 0, 0, -1.36, 1.6, 2.25, 0.06); k.box('matte', 0x111111, 0, 0, -1.32, 0.015, 2.2, 0.01); }, { on: true });
    S.onCmd = (c, a) => { if (c === 'sfx' && a[0] === 'ding') S.show('doors', false, true); };
    S.start(-0.2, 0.5, N); S.spot('panel', 1.15, -0.5, 1.3); S.mark('outside', 0, -2.6, 0);
    S.cam('open', [0.9, 2.2, 1.1], [-0.3, 1.2, -1], 60);
  },

  b8(S) {
    S.setMood('dim', { fog: 0.035, sun: '#c0d0e0' });
    const o = { wall: 'block', wc: 0x8a908c, floor: 'floor', fc: 0x808080, ceil: 'concrete', cc: 0x555555, trim: null };
    S.room(3.4, 30, 3.2, { ...o, cz: 5, open: 'n' });
    S.room(24, 3.4, 3.2, { ...o, cx: 10.3, cz: -11.7, holes: { s: [gap(1.7, 3.4, 3.2)], n: [gap(21.5, 2.6, 2.7)] } });
    S.room(5, 5, 3.2, { ...o, cx: 19.8, cz: -16.1, open: 's' }); S.zone(18.8, -14, 20.8, -13, 0, 0, 'z', { h: 2.7, room: true });
    for (let z = 17; z > -10; z -= 6) { S.lamp(0, 3.2, z, 0xc8d8e8, { w: 0.3, d: 1.2, r: 7, p: 8, fl: z === 5 ? 1 : 0 }); S.prop('door', z % 4 > 1 ? -1.68 : 1.68, z - 2, z % 4 > 1 ? E : W, 0x4a5560); }
    for (let x = 3; x < 22; x += 6) S.lamp(x, 3.2, -11.7, x > 14 ? 0xff5030 : 0xc8d8e8, { r: 7, p: 8, fl: 1 });
    S.pipes(-1.5, 2.95, 20, -1.5, -13); S.pipes(-1.5, 2.9, -13.2, 18, -13.2, 2);
    S.plate('B8', 1.69, 1.8, 15, 1.6, W, { bg: null, fg: '#c8a020', wide: 2 });
    S.prop('gurney', 1.1, 9, 0.1); S.prop('gastanks', -1.4, 2, E); S.prop('crate', 9, -10.6, 0.3, undefined, { s: 0.8 }); S.prop('barrel', 13, -12.9);
    const b = S.live('bulk', 'bulkhead', 19.8, 0, -13.3, 0, undefined, 0.95); S.plate('703', 17.4, 1.9, -13.39, 0.8, 0, { bg: '#c8a020', fg: '#111', wide: 2 });
    let open = 0; S.onCmd = (c, a) => { if (c === 'sfx' && a[0] === 'bulkhead') open = 1; }; S.tick(dt => { if (open) b.obj.userData.parts.slab.position.x += (1.6 - b.obj.userData.parts.slab.position.x) * Math.min(1, dt * 0.8); });
    S.lamp(19.8, 3.2, -16, 0x80c0ff, { r: 5, p: 6 });
    S.start(0, 13, N); S.mark('chaser', 0, 19.3); S.spot('bulkhead', 19.8, -12, 1.4); S.spot('inside', 19.8, -16.5, 1.2, { r: 1.4 });
    S.L.amb = 'hum';
  },

  lab703(S) {
    S.setMood('cold', { sunK: 0.9, fog: 0.02, exp: 1.4 });
    const r = S.room(10, 9, 3.2, { wall: 'block', wc: 0x9aa09a, floor: 'epoxy', fc: 0x7a807c, ceil: 'concrete', cc: 0x666666 });
    S.lamps(r, 2, 2, 0xd0e0f0, { each: (i, j) => (i && j ? { fl: 1, i: 0.6 } : {}) });
    S.workstation(0, -3.9, 0, { screen: 'crt' }); S.spot('terminal', -0.1, -4, 1.05);
    S.wallPic(r, 'n', 5, 2.2, 'tally', 1); S.wallPic(r, 'n', 2, 1.7, 'notes', 2, { frame: 0x333333 }); S.wallPic(r, 'w', 3, 1.7, 'white', 2.2, { frame: 0x888888 }); S.wallPic(r, 'w', 6.5, 1.7, 'frenzy', 2.2);
    S.spot('notes1', -3, -4.4, 1.6); S.spot('notes2', -4.9, -1.5, 1.6); S.spot('notes3', -4.9, 2, 1.6);
    S.prop('crtbroken', -1.8, 1.2, 0.5); S.spot('crt', -1.8, 1.2, 0.4);
    for (let i = 0; i < 4; i++) S.against(r, 'e', 1.5 + i * 0.7, 'rack');
    S.against(r, 'e', 6.5, 'workbench'); S.on('drives', 4.4, 1.06, 2.3, 0.3); S.spot('drives', 4.4, 2.3, 1.1);
    for (let i = 0; i < 5; i++) S.k.rod('matte', [0x2050a0, 0xc0a020, 0x202020][i % 3], [4.2, 0.02 + i * 0.01, -2 + i * 0.3], [2.5 - i * 0.2, 0.02, -0.5 + i * 0.4], 0.015, 4);
    S.spot('cables', 3.4, -1.2, 0.3); S.light(3.8, 1.5, -2, 0x40ff80, 4, 0.6, { p: 3 });
    S.against(r, 'n', 8, 'cot'); S.prop('bulkhead', 1.5, 4.3, PI, undefined, { s: 0.9, solid: false });
    S.mark('door', 1.5, 3.4, N, { to: 'in' }); S.mark('in', 1.2, 1.8);
    S.start(0.5, 2.2, N); S.litter(40, -4, -4, 4, 4); S.pipes(-5, 3, -4.3, 5, -4.3, 2);
    S.cam('open', [-4, 2.6, 3.8], [1, 1, -2], 50);
  },

  qoffice(S) {
    S.setMood('warm', { sun: '#ffe8d0', sunK: 1.3 });
    const r = S.room(6, 6, 2.9, { wall: 'plaster', wc: 0xb8b0a0, floor: 'carpet', fc: 0x6a6060 });
    S.prop('desk', 0, -1, PI); S.on('laptop', -0.5, 0.76, -1.15, PI + 0.5); S.clutter(0.3, 0.76, -1, 5, 0.8); S.on('mug', 0.1, 0.76, -0.8); S.on('desklamp', 0.65, 0.76, -0.8, PI);
    S.seat('desk', 0, -1.75, 0, 'officechair'); S.seat('chair', 0.3, 0.2, N, 'chair');
    S.on('injector', 0.35, 0.78, -0.75, 0.6, undefined, { rx: PI / 2, s: 1.3 }); S.spot('pen', 0.35, -0.75, 0.85);
    for (let i = 0; i < 5; i++) { S.against(r, 'n', 0.5 + i * 0.5, 'cabinet'); if (i % 2) S.on('papers', -2.5 + i * 0.5, 1.32, -2.65, i); }
    S.against(r, 'n', 4.8, 'bookcase'); S.against(r, 'w', 3, 'oldshelf'); S.against(r, 'e', 4.6, 'plant');
    S.wallPic(r, 'e', 2.2, 1.6, 'notes', 2.2, { frame: 0x4a3a2a }); S.wallPic(r, 'w', 1, 1.7, 'land', 0.8, { frame: 0x222222, v: 3 });
    for (let i = 0; i < 6; i++) S.on('papers', 2.5 - (i % 2) * 0.3, (i >> 1) * 0.1, -1.5 + (i % 3) * 0.1, i);
    S.door(r, 's', 3, 0x6a5a48); S.lamp(0, 2.9, 0, 0xffe8cc, { w: 0.6, d: 1.2, r: 7, p: 8 }); S.light(0.6, 1.4, -0.9, 0xffb870, 4, 0.8, { p: 3 });
    S.start(S.sceneId === 'report' ? 0 : -0.3, S.sceneId === 'report' ? -1.75 : 1.3, S.sceneId === 'report' ? 0 : N);
    if (S.sceneId === 'report') { S.L.spots.start.x = -1.2; S.L.spots.start.z = -0.6; S.L.spots.start.a = face(-1.2, -0.6, 0.3, 0); }
    S.cam('open', [2.5, 2.3, 2.6], [-0.5, 1, -1], 50); S.L.surface = 'soft';
  },

  seventies(S) {
    S.setMood('memory');
    const r = S.room(10, 8, 3.2, { wall: 'panel', wc: 0xffe0c0, floor: 'carpet', fc: 0xb07a40, ceil: 'ceiling' });
    S.lamps(r, 2, 2, 0xffd8a0, { w: 1.2, d: 0.6 });
    S.against(r, 'n', 3, 'workbench'); S.against(r, 'n', 5.2, 'workbench'); S.spot('bench', -1, -3.5, 1.2);
    S.wallPic(r, 'e', 4, 1.7, 'chalk', 3, { frame: 0x5a3a20 }); S.spot('board', 4.9, 0, 1.6);
    for (let i = 0; i < 4; i++) S.against(r, 'w', 1.5 + i * 0.5, 'cabinet'); S.spot('file', -4.6, -1.8, 1.2);
    S.workstation(2.5, 1.5, W, { screen: 'crt', c: 0x8a5a20 }); S.workstation(-2, 2, 0.3, { screen: null, c: 0x8a5a20 });
    S.L.cast.hixyoung = 'hixyoung'; S.mark('hixyoung', 2.6, -2.4);
    S.extra('civf', -3, 0.5, 1.2, 'idleF', { ghost: 0.5 }); S.extra('civm', 0.5, -2.6, PI, 'idle', { ghost: 0.5 });
    S.against(r, 's', 1, 'plant'); S.start(0, 3, N); S.L.surface = 'soft'; S.L.amb = 'memory';
    S.cam('open', [-4, 2.4, 3.4], [1, 1.2, -2], 50);
  },

  wartime(S) {
    S.setMood('memory', { sat: 0.35, fogC: '#5a544c' });
    const r = S.room(12, 10, 4.5, { wall: 'brick', wc: 0xbbbbbb, floor: 'floor', fc: 0x999999, ceil: 'corrugated', cc: 0x777777, trim: null });
    for (const x of [-3, 0, 3]) for (const z of [-2, 2]) S.bulb(x, 4.5, z, 0xffd8a0, { drop: 1.4, r: 6, p: 8 });
    S.wallPic(r, 'w', 3, 1.8, 'poster', 1.1, { frame: 0x222222 }); S.wallPic(r, 'w', 4.6, 1.7, 'chalk', 1.8, { frame: 0x4a3a2a }); S.spot('poster', -5.9, -2, 1.7);
    S.prop('oldbomb', 0, -1, 0.6); S.spot('device', 0, -1, 1.4, { r: 2.6 });
    S.layer('hidden', () => S.prop('oldbomb', 4, -3, -0.5)); S.solid(4, -3, 1.6, 2.6, -0.5); S.spot('device2', 4, -3, 1.4, { r: 2.6 });
    S.wallPic(r, 'n', 4, 1.9, 'oldmap', 3.2, { frame: 0x3a2a1a }); S.spot('map', -2, -4.9, 1.8);
    S.prop('trestle', -3, 2, 0.2); S.clutter(-3, 0.76, 2, 4); S.prop('crate', 4.5, 2.5, 0.2); S.prop('crate', 4.6, 3.6, -0.1); S.on('crate', 4.5, 1, 2.6, 0.5, undefined, { s: 0.7 }); S.prop('fieldkit', -4.5, 4);
    S.extra('guard', 2, 1, -2, 'crossed', { ghost: 0.5, tint: [0.8, 0.8, 0.6] }); S.extra('civm2', -3, 1.2, 0.2, 'idle', { ghost: 0.5 });
    S.start(0, 4, N); S.L.amb = 'memory'; S.cam('open', [5, 3, 4], [0, 1.2, -1], 50);
  },

  redroom(S) {
    S.setMood('dim', { sun: '#ffd0c0', sunK: 1.1, exp: 1.5, fog: 0.015 });
    const r = S.room(8, 7, 3.2, { wall: 'plaster', wc: 0x8a2420, floor: 'carpet', fc: 0x4a3a3a, ceil: 'plaster', cc: 0x554444 });
    S.wallPic(r, 'n', 4, 1.7, 'redwall', 5.4); S.wallPic(r, 'w', 3.5, 1.7, 'redwall', 4.6, { v: 1 }); S.wallPic(r, 'e', 2.5, 1.7, 'frenzy', 3, { v: 2 });
    S.spot('wall1', 0, -3.4, 1.6); S.spot('wall2', -3.9, 0, 1.6);
    S.on('folder', 1.2, 0.005, 0.8, 0.7); S.spot('floor', 1.2, 0.8, 0.2);
    S.prop('table', 0, -0.6); S.clutter(0, 0.76, -0.6, 5, 1.2); S.spot('report', 0.3, -0.5, 0.9);
    S.bulb(0, 3.2, -0.6, 0xffd0a0, { drop: 0.7, r: 8, p: 10 }); S.light(0, 2.6, -2.6, 0xffe0c0, 5, 0.8, { p: 5 }); S.light(-3, 2.6, 0, 0xffe0c0, 5, 0.8, { p: 5 });
    const d = S.door(r, 's', 6, 0x3a2a2a); S.mark('door', d.x, d.z, N); S.mark('wall', -1.8, 0.6);
    S.start(1.5, 2, N); S.litter(16, -3, -3, 3, 3); S.L.surface = 'soft';
    S.cam('open', [3.4, 2.5, 3], [-1, 1.4, -2.5], 50);
  },

  corridor(S) {
    S.setMood('office', { az: 100, el: 30, fog: 0.0015, top: '#6a7a8a', hor: '#b8c0c6', cloud: 0.8 });
    const r = corridor(S, 30, { holes: { e: row(7, 3, 4, 3, 0.9, 2.6) }, wall: 'plaster', wc: 0xc8ccc8, floor: 'lino', fc: 0x8a9498, dado: 0x5a6a70, labels: ['2.14', '2.16', '2.18'] });
    outside(S, { y: -4, avoid: (x, z) => x < 12, n: 160, r: 160 });
    S.k.box('carved', 0x888888, 330, -10, -60, 91, 157, 91, { ry: 0.3 });
    for (let i = 0; i < 4; i++) S.daylight(1, 2, -10 + i * 7, 0xe0ecff, 6, 0.7);
    S.start(0, 8, N); S.mark('ahead', 0.2, 3, 0); S.spot('window', 1.5, 0, 1.7, { look: [330, 70, -60] });
    S.cam('open', [-1, 1.8, 12], [0.5, 1.4, 2], 45);
  },

  bedroom(S) {
    S.setMood('dark', { sun: '#7090d0', sunK: 0.6, exp: 1.7 });
    const r = S.room(6, 6, 2.8, { wall: 'plaster', wc: 0x8a90a0, floor: 'wood', fc: 0x8a7a70, ceil: 'plaster', cc: 0x666a70, holes: { w: [win(3, 1.8, 0.9, 2.3, { bar: 0.5 })] } });
    S.k.panel(0.5, 0x304878, -3.6, -1, 0, 8, 6, E);
    S.light(-2.2, 2, 0, 0x6080d0, 7, 1.4, { p: 8 }); shaft(S, [-3, 1.8, 0], [0, 0, 0.6], 0.8, 0x6080ff, 0.05);
    S.against(r, 'n', 3, 'bed', 0x5a6478); S.against(r, 'n', 1.6, 'nightstand'); S.against(r, 'n', 4.4, 'nightstand');
    S.light(1.4, 1.2, -2.6, 0xffa860, 4, 0.7, { p: 3 });
    S.spot('bed', 0, -2.4, 0.7, { r: 2.3 });
    S.against(r, 'e', 2, 'drawers'); S.spot('drawer', 2.7, -1, 0.4);
    const d = S.door(r, 's', 4.2, 0x8a8078); S.mark('door', d.x, d.z, N, { to: 'in' }); S.mark('in', 1, 1.4);
    S.k.box(1.5, 0xffc080, d.x, 0, 2.95, 0.9, 0.015, 0.02); S.light(d.x, 0.3, 2.6, 0xffb060, 3, 0.6, { p: 2 });
    S.on('keypad', 0.1, 1.4, 2.97, PI, undefined, { s: 1.3 }); S.spot('phone', 0.1, 2.9, 1.4);
    S.wallPic(r, 'e', 2, 1.7, 'land', 1, { frame: 0x222222, v: 5 }); S.against(r, 'w', 5.2, 'armchair', 0x3a4048);
    S.flat('rug', 0, 0, 0.3, 2.6, 1.8, 0, 1); S.start(-1.3, -0.8, 0.6); S.L.surface = 'wood'; S.L.amb = 'night';
    S.cam('open', [2.5, 2.2, 2.5], [-1, 0.8, -1.5], 55);
  },

  hospital(S) {
    S.setMood('cold', { sun: '#d8f0e0', sunK: 1.2, tint: [[0.88, 1.05, 1.0], [1.0, 1.03, 0.96]] });
    const r = S.room(12, 10, 3, { wall: 'plaster', wc: 0xa8b8a8, floor: 'lino', fc: 0x9aa898, dado: 0x4a6a5a, dadoM: 'plaster', dadoC: 0x6a8a78 });
    S.lamps(r, 3, 2, 0xe0fff0, { w: 1.2, d: 0.6, each: (i, j) => (i === 2 && j === 1 ? { fl: 1 } : {}) });
    for (const [x, z, a] of [[-3.5, -1, 0], [-1.5, -1, 0], [-3.5, 1.5, 0], [-1.5, 1.5, 0], [-3.5, -1.6, PI], [-1.5, -1.6, PI]]) S.prop('bench3', x, z, a);
    S.seat('p1', -3.5, 1.5, 0, null); S.L.cast.p1 = 'p1';
    for (const [b, x, z, a] of [['civf', -1.5, -1, 0], ['civm2', -4.08, -1.6, PI], ['exec1', -0.92, 1.5, 0], ['tux', -2.92, -1, 0]]) S.extra(b, x, z + Math.cos(a) * 0.25, a, 'sit');
    S.prop('reception', 3, -3, 0); S.on('crt', 3.4, 0.76, -3.1, PI); S.mark('nurse', 3, -3.9, 0); S.L.cast.nurse = 'nurse'; S.L.spots.nurse.r = 2.8;
    S.wallPlate(r, 'n', 9, 2.4, 'ACCIDENT & EMERGENCY', 3, { bg: '#a01818', fg: '#fff', wide: 6 });
    S.against(r, 'e', 2, 'medcab'); S.prop('gurney', 5.3, 1.5); S.against(r, 'w', 8.5, 'plant'); S.wallPic(r, 'w', 4, 1.7, 'notes', 1.8, { frame: 0x666666, v: 3 }); S.wallPic(r, 's', 3, 2.3, 'clock', 0.5);
    const c = S.live('crawler', 'crawler', 2.5, 0, 2.5, 1, undefined, 2.2); S.tick((dt, t) => { c.obj.position.x = 2.5 + Math.sin(t * 0.5) * 0.3; c.obj.rotation.y = Math.cos(t * 0.5) > 0 ? E : W; });
    S.spot('crawler', 2.5, 2.5, 0.15);
    S.k.box('metal', 0x999999, 5.95, 1.1, 4, 0.1, 0.7, 0.4, { skip: '' }); S.k.box('satin', 0x111111, 5.87, 1.3, 3.9, 0.06, 0.24, 0.07); S.spot('payphone', 5.6, 4, 1.4, { r: 1.3 });
    S.door(r, 's', 8, 0x5a7a6a); S.door(r, 'n', 3, 0x5a7a6a, 'STAFF');
    S.start(1, 0.5, W); S.cam('open', [5, 2.5, 4.3], [-3, 0.8, -1], 50);
  },

  hbasement(S) {
    S.setMood('dim', { sun: '#c0d0c0', fog: 0.04 });
    const r = corridor(S, 30, { w: 4, h: 3.2, wall: 'tile', wc: 0x9aa898, floor: 'floor', fc: 0x707870, ceil: 'concrete', c: 0xc0e0c8, every: 6, lamp: { each: i => ({ fl: i % 2, i: i > 2 ? 0.5 : 1 }) }, doorC: 0x4a5a50 });
    S.pipes(1.3, 3, -15, 1.3, 15); S.prop('gurney', -1.4, -4, 0.2); S.prop('gastanks', 1.7, -1, W);
    S.start(0.3, -10, 0); S.mark('behind', -0.8, -10.8, 0);
    S.layer('mass', () => { const m = S.live('mass', 'mass', 0, 0, 6, PI, undefined, 1.15, { own: true }); S.tick((dt, t) => { heave(m.obj, t, 0.05, 1.15); m.obj.position.z = Math.max(-5, m.obj.position.z - dt * 0.35); }); }, { on: false });
    S.light(0, 2, -3, 0xff4030, 8, 1, { p: 10, fl: 1 });
    S.k.box('satin', 0x8a9488, -1.98, 0, -12.5, 0.04, 2.1, 1); S.k.box('matte', 0x111111, -1.955, 0, -12, 0.01, 2.1, 0.015); S.spot('riser', -1.9, -12.5, 1.2);
    S.k.box('satin', 0xa01818, 1.95, 0.9, -13.5, 0.12, 1, 0.6, { skip: '' }); S.on('axe', 1.87, 1.15, -13.5, 0); S.spot('axe', 1.9, -13.5, 1.4);
    for (let i = 0; i < 5; i++) S.pic('grime', i % 2 ? 1.99 : -1.99, 2.2, -8 + i * 5, 3, i % 2 ? W : E, { h: 2 });
    S.cam('open', [1.2, 1.2, -14], [0, 1.4, 0], 50);
  },

  hstairs(S) {
    S.setMood('dim', { sun: '#c0d0c0', fog: 0.03, exp: 1.6 });
    const k = S.k, o = { wall: 'block', wc: 0x8a9488 };
    // one long climb broken by landings
    let z = 0, y = 0; const foes = [];
    S.zone(-1.5, 0, 1.5, 4, 0, 0, 'z', { h: 3.4, room: true }); k.floor('floor', 0x808080, 0, 0, 2, 3, 4);
    const seg = (z0, z1, y0, y1) => {
      for (const s of [-1, 1]) k.box(o.wall, o.wc, s * 1.6, y0 - 0.5, (z0 + z1) / 2, 0.2, y1 - y0 + 4.2, Math.abs(z1 - z0));
      k.quad('concrete', 0x666666, [-1.5, y0 + 3.4, z0], [1.5, y0 + 3.4, z0], [1.5, y1 + 3.4, z1], [-1.5, y1 + 3.4, z1]);
      k.rod('metal', 0x999999, [1.4, y0 + 1, z0], [1.4, y1 + 1, z1], 0.025);
    };
    seg(4, 0, 0, 0); k.box(o.wall, o.wc, 0, 0, 4.1, 3.4, 3.6, 0.2);
    for (let i = 0; i < 4; i++) {
      S.stairs('concrete', 0x999999, 0, z, z - 6, 3, y, y + 3, { h: 3.4 }); S.L.zones.at(-1).room = true; seg(z, z - 6, y, y + 3);
      z -= 6; y += 3;
      S.zone(-1.5, z - 4, 1.5, z, y, y, 'z', { h: 3.4, room: true }); k.box('floor', 0x808080, 0, y - 0.2, z - 2, 3, 0.2, 4); seg(z, z - 4, y, y);
      S.lamp(0, y + 3.4, z - 2, i === 3 ? 0xff6040 : 0xc0e0c8, { r: 8, p: 10, fl: i % 2 });
      S.plate(String(i + 1), -1.49, y + 1.8, z - 2, 0.8, E, { bg: null, fg: '#7a1a1a', wide: 1 });
      foes.push([0, z - 1.5]); z -= 4;
    }
    k.box(o.wall, o.wc, 0, y, z - 0.1, 3.4, 3.6, 0.2); S.prop('door', 0, z + 0.02, 0, 0x6a2a2a, { y }); S.pic('exit', 0, y + 2.6, z + 0.01, 0.7);
    S.L.paths.foes = foes; S.start(0, 0.5, N); S.mark('behind', -0.9, 1.2, N); S.over.field = 0; S.L.amb = 'hum'; S.L.camDist = 0.85;
  },

  hcu(S) {
    S.setMood('warm', { sun: '#e8e0d8', sat: 0.8, sunK: 1.1 });
    const r = S.room(7, 6, 2.8, { wall: 'plaster', wc: 0xb0aca4, floor: 'wood', fc: 0xa09080, ceil: 'plaster', cc: 0x999999 });
    S.against(r, 'n', 3, 'sofa', 0x5a6a60); S.seat('sofa', -0.5, -2.45, 0, null);
    S.prop('table', -0.5, -1.1, 0, undefined, { s: 0.6 }); S.on('mug', -0.6, 0.456, -1.1); S.on('mug', -0.3, 0.456, -1.05, 2);
    S.flat('rug', -0.5, 0, -1.2, 3, 2, 0, 2); S.against(r, 'n', 5.2, 'floorlamp'); S.light(1.7, 1.8, -2.5, 0xffc890, 6, 1, { p: 6 });
    S.against(r, 'e', 2, 'kitchen'); S.against(r, 'w', 2.5, 'bookcase'); S.wallPic(r, 'n', 3, 1.8, 'land', 1.6, { frame: 0x333333, v: 7 });
    S.against(r, 'w', 4.8, 'armchair', 0x6a5a4a); S.door(r, 's', 5, 0x7a8088); S.on('keypad', 2.3, 1.4, 2.97, PI);
    S.lamp(0, 2.8, 0, 0xf0ece4, { w: 0.8, d: 0.8, i: 0.6, p: 5 });
    S.start(0.6, 1.2, face(0.6, 1.2, -0.5, -2.4)); S.L.surface = 'wood'; S.cam('open', [3, 2.2, 2.5], [-0.8, 0.9, -2], 50);
  },

  ante601(S) {
    const out = S.sceneId === 'exit601';
    S.setMood('cold', out ? { sunK: 0.8, fog: 0.03, exp: 1.4 } : {});
    const r = S.room(8, 8, 3.4, { cz: 0, wall: 'concrete', wc: 0xb0b4b4, floor: 'epoxy', fc: 0x8a9090, ceil: 'concrete', cc: 0x777777, holes: { s: [gap(4, 3, 3)] } });
    S.room(3, 34, 3, { cz: 21.1, wall: 'concrete', wc: 0xa0a4a4, floor: 'epoxy', fc: 0x8a9090, ceil: 'concrete', cc: 0x777777, open: 'n' }); S.zone(-1.5, 3.5, 1.5, 4.5, 0, 0, 'z', { h: 3, room: true });
    for (let z = 7; z < 38; z += 6) { S.lamp(0, 3, z, out ? 0xff4030 : 0xd8e8ff, { w: 0.3, d: 1.2, r: 7, p: 8, fl: out ? 1 : 0 }); S.prop('door', z % 4 > 2 ? -1.48 : 1.48, z + 2, z % 4 > 2 ? E : W, 0x5a6670); }
    S.pipes(0.9, 2.85, 4.2, 0.9, 38, 2);
    S.k.box('steel', 0xcccccc, 0, 0, -3.9, 8, 3.4, 0.2);
    const l = S.live('lock', 'airlock', 0, 0, -3.4, 0); S.solid(0, -3.4, 2, 2);
    let spin = 0; S.onCmd = (c, a) => { if (c === 'sfx' && a[0] === 'airlock') spin = PI; }; S.tick(dt => { const d = l.obj.userData.parts.drum; d.rotation.y += (spin - d.rotation.y) * Math.min(1, dt * 1.5); });
    S.plate('601', -2.6, 2.2, -3.79, 1.4, 0, { bg: '#e8e8e8', fg: '#111', wide: 2 }); S.plate('U-3125', 2.7, 2.2, -3.79, 1.4, 0, { bg: '#c8a020', fg: '#111' });
    S.flat('hazard', 0, 0, -2.1, 3, 0.4);
    S.lamps(r, 2, 2, out ? 0xffb0a0 : 0xe0ecff, { w: 0.6, d: 1.2 });
    S.prop('table', -3, 1, E, undefined, { s: 0.9 }); S.on('folder', -3, 0.69, 1, 0.3); S.spot('folder', -3, 1, 0.8);
    S.against(r, 'e', 3, 'bench3', 0x555a60); S.against(r, 'e', 6, 'lockers', 0x6a7078);
    S.mark('lock', 1.1, -1.8); S.mark('exitFor', 0, -2.3); S.mark('front', 0.4, -0.2);
    if (out) { S.start(-0.3, -1.9, 0); S.mark('chaser', -1.5, -2); } else S.start(-0.5, 2.5, N);
    S.spot('exit', 0, 36.5, 1.3); S.pic('exit', 0, 2.5, 38.08, 0.8, PI); S.prop('door', 0, 38.08, PI, 0x6a2a2a);
    S.cam('open', [3.3, 2.4, 3.4], [-0.5, 1.3, -3], 50); S.L.amb = 'hum';
  },

  v601(S) {
    const again = S.sceneId === 'again';
    S.setMood('cold', { sunK: again ? 0.8 : 1.0, fog: 0.015, exp: 1.35, top: '#20262a' });
    const r = S.room(10, 15, 3.2, { wall: 'gloss', wc: 0xc8ccd0, floor: 'epoxy', fc: 0x9a9ea0, ceil: 'ceiling', cc: 0x888888 });
    S.lamps(r, 2, 4, 0xe0ecff, { w: 0.6, d: 1.2, each: (i, j) => ((i + j) % 2 ? { gain: 0.2, i: 0.1, real: false } : { fl: i === 1 && j === 2 ? 1 : 0 }) });
    for (let i = 0; i < 3; i++) { S.wallPic(r, 'w', 2.6 + i * 4.9, 1.6, 'frenzy', 4.6, { v: i }); if (i !== 1) S.wallPic(r, 'e', 2.6 + i * 4.9, 1.6, 'frenzy', 4.6, { v: i + 3 }); }
    S.spot('wallA', -4.9, 3, 1.6);
    S.wallPic(r, 'n', 5, 1.65, 'world', 5.6); S.light(0, 1.8, -6, 0x70a0ff, 8, 1.2, { p: 10 }); S.spot('proj', 0, -7.4, 1.65, { r: 4, frame: [0, 1.65, -7.45, 2.8, 1.4, PI] });
    S.layer('sigil', () => { S.pic('sigil', 0, 1.65, -7.4, 5.6); }, {});
    S.wallPic(r, 'e', 7.5, 1.6, 'schem', 3, { frame: 0x222222 }); S.spot('schem', 4.9, 0, 1.6);
    for (const z of [-2.5, 0.5, 3.5]) { S.prop('trestle', -1.2, z, E); S.prop('trestle', 1.2, z + 0.4, E); }
    const R = rng(6);
    for (const z of [-2.5, 0.5, 3.5]) for (const x of [-1.2, 1.2]) { const zz = z + (x > 0 ? 0.4 : 0); S.on('laptop', x, 0.76, zz - 0.4, x > 0 ? E : W); S.on(R() < 0.5 ? 'papers' : 'laptop', x, 0.76, zz + 0.45, (x > 0 ? E : W) + R.range(-0.4, 0.4)); }
    S.on('projector', 0, 0.76, -3.2, PI); S.prop('cabinet', 0, -3.2, 0, undefined, { s: 0.57 });
    shaft(S, [0, 0.85, -3.3], [0, 1.65, -7.4], 0.5, 0x80b0ff, 0.06);
    for (let i = 0; i < 10; i++) S.k.rod('matte', 0x151515, [R.range(-1.5, 1.5), 0.015, R.range(-4, 5)], [R.range(-4, 4), 0.015, R.range(-6, 6)], 0.012, 4);
    S.spot('table', 1.2, 0.9, 0.95); S.spot('laptop', 1.2, -2.5, 0.95); S.spot('rec', 1.25, -2.5, 0.95);
    S.prop('officechair', 2.3, -2.4, W + 0.3, undefined, { solid: false }); S.prop('officechair', -2.4, 1, E, undefined, { solid: false });
    S.against(r, 's', 1.5, 'cabinet'); S.against(r, 's', 2.1, 'cabinet'); S.on('folder', -3.3, 1.32, 7.1); S.spot('files', -3.3, 7, 1.3);
    S.prop('desk', 3.6, 6.9, PI); S.on('radio', 3.4, 0.83, 6.9, 0.4, undefined, { s: 1.5 }); S.on('console', 4.2, 0, 5.2, W, undefined, { s: 0.8 }); S.solid(4.2, 5.2, 0.7, 1.3); S.spot('radio', 3.5, 6.8, 1);
    S.pic('ukmap', -4.96, 1.6, -5.5, 1.1, E, { frame: 0x3a2a1a }); S.spot('map', -4.9, -5.5, 1.6);
    S.prop('airlock', 0.5, 7.3, PI, undefined, { solid: false }); S.solid(0.5, 7.3, 2, 2);
    if (again) { S.prop('cot', -3.8, -1.5, 0.1); S.on('fieldkit', 3.5, 0, -5.5, 1); }
    S.litter(60, -4.5, -7, 4.5, 6); S.start(0.3, 5.6, N);
    S.cam('open', [4, 2.7, 6.5], [-1, 1.2, -5], 55); S.L.amb = 'hum';
  },

  freight(S) {
    S.setMood('dim', { fog: 0.02, exp: 1.6 });
    const r = liftCar(S, { w: 4, d: 4.4, h: 3.2, wall: 'steel', wc: 0x8a8a88, c: 0xffc890 });
    S.k.box('corrugated', 0x777777, 0, 0, -2.3, 1.8, 2.3, 0.1); S.k.box('mirror', 0x9aa0a8, -1.98, 0.7, 0.4, 0.03, 1.5, 1.4, { skip: '' }); S.k.box('metal', 0x555555, -1.99, 0.62, 0.4, 0.03, 1.66, 1.56, { skip: '' });
    for (const z of [-1.4, 1.5]) S.k.box('metal', 0x666666, -1.96, 0, z, 0.08, 3.2, 0.1);
    for (const y of [0.3, 1.0]) S.k.box('planks', 0x8a7a68, 0, y, 2.15, 3.8, 0.18, 0.06, { skip: '' });
    S.flat('hazard', 0, 0, -1.9, 1.8, 0.3); S.light(-0.8, 2.2, 1.2, 0xffd8b0, 5, 0.8, { p: 5 }); S.light(1.2, 2.4, -1.2, 0x90a8c8, 5, 0.6, { p: 4 });
    S.spot('panel', -1.95, 0.4, 1.5); S.on('ycase', -1.2, 0, 1.5, 0.5);
    S.layer('reveal', k => {
      S.wallPic(r, 'e', 2.2, 1.5, 'buttons2', 0.3); S.wallPic(r, 's', 2, 1.7, 'graffiti', 3.6); S.wallPic(r, 'w', 1, 1.7, 'graffiti', 1.8, { v: 1 });
      const R = rng(3); for (let i = 0; i < 40; i++) { const x = R.range(-1.8, 1.8), z = R.range(-2, 2), a = R() * 6; k.rod(0.8, 0xe8e8d8, [x, 0.015, z], [x + Math.cos(a) * 0.08, 0.02, z + Math.sin(a) * 0.08], 0.012, 4); }
    });
    S.extra('civm', 1.5, 1.7, -2.4, 'crouch', { ghost: 0.55, layer: 'reveal' });
    S.spot('buttons', 1.95, 0, 1.5); S.spot('graffiti', 0, 2.15, 1.6); S.spot('worms', 0.5, -0.8, 0.1); S.spot('corner', 1.5, 1.7, 0.8);
    S.onCmd = (c, a) => { if (c === 'reveal') { S.k.lights[0].c.set(0xff6040); } };
    S.start(0.2, 0.3, W, { hold: 'raygun' }); S.L.seatedLook = true; S.cam('look', [1.6, 2.6, -1.9], [-0.8, 1.1, 0.6], 62);
    S.cam('open', [1.7, 2.8, -1.9], [-0.5, 0.8, 0.8], 60);
  },

  b30(S) {
    S.setMood('dark', { fog: 0.03, sun: '#ff8070', sunK: 0.5, exp: 1.7 });
    const r = S.room(10, 50, 9, { wall: 'precast', wc: 0x8a8a8a, floor: 'hangar', fc: 0x888888, ceil: 'concrete', cc: 0x444444, trim: null });
    S.L.zones[0].x0 = -3; S.L.zones[0].x1 = 3;
    for (let z = -20; z <= 20; z += 8) { for (const s of [-1, 1]) { S.k.box('concrete', 0x777777, s * 4.5, 0, z, 1, 9, 1.2); S.k.box(3, 0xff3020, s * 3.98, 3, z, 0.05, 0.2, 0.6); } S.light(0, 3, z, 0xff4030, 9, 0.8, { p: 14, fl: z % 16 ? 1 : 0 }); }
    S.prop('bigairlock', 0, -24.3, 0, undefined, { solid: false }); S.light(0, 4, -21, 0xffe0c0, 14, 1.5, { p: 60 });
    S.start(0, 20, N, { hold: 'raygun' }); S.spot('lock', 0, -21.5, 3, { r: 2.5 }); S.L.speed = 1.6; S.L.amb = 'hall'; S.over.fieldH = 10;
    S.cam('open', [0, 1, 23], [0, 3, -24], 50);
  },
  hall30(S) {
    hall30(S, false); S.start(0, 30, N); S.spot('truck', 4, -9.5, 1.5, { r: 3 });
    S.light(2, 9, -10, 0xd8e4f0, 20, 1, { p: 160 }); shaft(S, [2, 20, -10], [2, 0, -10], 3, 0xc8d8ff, 0.03);
    S.L.zones[0].z1 = 34; S.cam('open', [14, 12, 40], [0, 2, -14], 50);
    S.layer('fall', () => {}); for (let i = 0; i < 6; i++) S.extra(['civm', 'civf', 'civm2', 'guard', 'tech', 'bretton'][i], 4 + Math.cos(i) * 4, -9 + Math.sin(i) * 4, face(4 + Math.cos(i) * 4, -9 + Math.sin(i) * 4, 4, -9), 'dazed', { layer: 'fall', gait: 'shamble' });
  },
  hall30dark(S) {
    hall30(S, true); S.start(0, 14, N); S.L.speed = 1.3;
    S.extra('marie', 3.8, -10, 0.8, 'lie');
    const B = ['civm', 'civf', 'civm2', 'guard', 'tech', 'bretton', 'exec1', 'nurse', 'rowland', 'tux', 'devlin'];
    B.forEach((b, i) => { const a = i / 11 * PI * 2; if (i === 5 || i === 6 || i === 7) return; S.extra(b, 3.8 + Math.cos(a) * 4.5, -10 + Math.sin(a) * 4.5, -a + 1.57, 'lie', { still: true }); });
    S.on('raygun', 6, 0.08, -5, 1.2, undefined, { rz: PI / 2 }); S.spot('gun', 6, -5, 0.3);
    S.spot('truck', 1.5, -12, 1.5, { r: 3 });
    S.on('injector', 4.4, 0.03, -10.3, 0.4, undefined, { rx: PI / 2, s: 1.5 }); S.spot('pen', 4.4, -10.3, 0.3);
    S.on('keycard', 3.3, 0.02, -9.4, 0.8, undefined, { s: 2 }); S.spot('card', 3.3, -9.4, 0.3);
    S.light(3.8, 4, -10, 0x8090b0, 14, 1, { p: 30 });
  },

  museum(S) {
    S.setMood('warm', { sat: 0.55, fog: 0.02, fogC: '#2a2018', tint: [[1.05, 1.0, 0.92], [1.1, 1.0, 0.85]] });
    const r = S.room(8, 80, 5, { wall: 'brick', wc: 0xaaaaaa, floor: 'planks', fc: 0xaaaaaa, ceil: 'planks', cc: 0x666666, trim: null });
    const R = rng(1907);
    for (let z = 36; z > -38; z -= 2.2) for (const s of [-1, 1]) {
      const x = s * 3.1, q = R();
      if (q < 0.45) { S.prop('crate', x, z, R() * 0.4, undefined, { s: 1.2, solid: false }); if (R() < 0.6) S.on('crate', x, 1.2, z, R(), undefined, { s: 0.9 }); }
      else if (q < 0.75) S.prop('oldshelf', x + s * 0.5, z, -s * E, undefined, { solid: false });
      else { S.prop('plinth', x, z, 0, undefined, { solid: false }); S.k.cyl('marble', 0xdddddd, x, 0.64, z, 0.25, 1.2, { r2: 0.18 }); S.k.ball('marble', 0xdddddd, x, 2.05, z, 0.22); }
    }
    for (let z = 35; z > -40; z -= 8) { S.bulb(0, 5, z, 0xffc070, { drop: 1.5, r: 9, p: 12 }); S.k.box('walnut', 0x886655, 0, 4.6, z + 4, 8, 0.4, 0.3, { skip: '' }); }
    S.prop('crate', 2.2, -26, 0.3, undefined, { solid: false }); S.on('guastone', 2.2, 1, -26, 0, undefined, { s: 0.8 }); S.light(2, 2.5, -26, 0xffd890, 5, 1.5, { p: 10 });
    S.L.track = { x: 0, z: 34, a: PI }; S.L.rideLen = 58; S.start(0, 34, N); S.L.surface = 'wood';
    S.cam('open', [1.5, 2.5, 26], [0, 1, 34], 50);
  },

  v4j(S) {
    S.setMood('warm', { sunK: 1.3 });
    const r = S.room(7, 7, 3.4, { wall: 'concrete', wc: 0xb8b0a0, floor: 'floor', fc: 0x9a948a, ceil: 'concrete', cc: 0x777777 });
    S.prop('plinth', 0, -1.2); const g = S.live('gua', 'guastone', 0, 0.64, -1.2, 0, undefined, 1, { own: true });
    S.spot('gua', 0, -1.2, 1.25);
    S.tick((dt, t, cam, fx, G) => { const on = G?.line?.b.w === 'gua'; g.obj.userData.mat.userData.u.uGlow.value.y = on ? 0.05 + 0.05 * Math.sin(t * 12) : 0; });
    S.light(0, 3, -0.6, 0xffd8a0, 6, 1.6, { p: 14 }); shaft(S, [0, 3.4, -1.2], [0, 0, -1.2], 0.9, 0xffd8a0, 0.06);
    S.k.cyl('satin', 0x222222, 0, 3.2, -1.2, 0.2, 0.2);
    S.flat('hazard', 0, 0, 0, 2.4, 0.25);
    S.prop('bicycle', 2.4, 0.5, 0.3, 0xa02020); S.spot('bike', 2.4, 0.5, 0.8);
    S.prop('chair', -1.2, 0.6, face(-1.2, 0.6, 0, -1.2), 0x6a5a48); S.against(r, 'w', 2, 'plant'); S.against(r, 'n', 6, 'plant');
    S.wallPlate(r, 'n', 3.5, 2.6, 'U-2200', 1.2); S.wallPic(r, 'w', 4.5, 1.7, 'land', 1.2, { frame: 0x6a4a2a, v: 11 });
    S.door(r, 's', 3.5, 0x6a6a70, '4J'); S.against(r, 'e', 1.2, 'cabinet');
    S.start(-0.2, 1.4, N); motes(S, -1, 0.5, -2, 1, 3, 0, 0xffd8a0, 4);
    S.cam('open', [2.8, 2, 3], [0, 1.1, -1.2], 45);
  },

  ojaihouse(S) {
    S.setMood('dim', { sun: '#e0c8a0', sunK: 0.9, fog: 0.03, fogC: '#1a1610', exp: 1.6 });
    const o = { wall: 'wallpaper', wc: 0xc8b898, floor: 'wood', fc: 0x7a6a58, ceil: 'oldplaster', cc: 0x777066, trim: 0x2a2018 };
    // hall along z with rooms off it
    const hall = S.room(2.6, 16, 2.8, { ...o, holes: { w: [gap(10, 1.6)], e: [gap(6, 1.6)], n: [gap(1.3, 1.4)] } });
    const a = S.room(5, 5, 2.8, { ...o, cx: -4, cz: 2, holes: { e: [gap(2.5, 1.6)] } });
    const b = S.room(5, 5, 2.8, { ...o, cx: 4, cz: -2, holes: { w: [gap(2.5, 1.6)] } });
    const c = S.room(7, 6, 2.8, { ...o, cz: -11.2, holes: { s: [gap(3.5, 1.4)] } });
    for (const [x0, z0, x1, z1] of [[-1.8, 1.3, -1, 2.7], [1, -2.7, 1.8, -1.3], [-0.6, -8.5, 0.6, -7.7]]) { S.zone(x0, z0, x1, z1, 0, 0, 'z', { h: 2.4, room: true }); S.k.floor('wood', 0x7a6a58, (x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, z1 - z0); }
    S.bulb(0, 2.8, 4, 0xffc080, { drop: 0.4, r: 6, p: 5, fl: 1 }); S.bulb(0, 2.8, -4, 0xffc080, { drop: 0.4, r: 6, p: 5 });
    S.k.box('satin', 0x3a2a1a, 1.28, 0.9, 3, 0.04, 1.3, 0.8, { skip: '' }); S.k.box('gloss', 0x050505, 1.255, 0.97, 3, 0.02, 1.16, 0.66, { skip: '' }); S.spot('mirror', 1.25, 3, 1.5);
    S.against(a, 'w', 2.5, 'sofa', 0x5a5040); S.against(a, 'n', 2, 'bookcase'); S.prop('armchair', -3.5, 3.6, 2.5, 0x4a3a2a); S.bulb(-4, 2.8, 2, 0xffc080, { r: 5, p: 4, i: 0.7 }); S.spot('room1', -3.6, 2, 1.2);
    S.against(b, 'e', 2.5, 'bed', 0x6a6050); S.against(b, 'n', 1.5, 'drawers'); S.bulb(4, 2.8, -2, 0xc0c8d0, { r: 5, p: 4, i: 0.6 }); S.spot('room2', 3.4, -2, 1.2);
    S.extra('guard', 5.5, -3.6, -1, 'kneel', { ghost: 0.8 });
    S.workstation(0, -13.6, 0, { c: 0x222222 }); S.on('monitor', 0.6, 0.76, -13.8, -0.3); S.light(0, 1.4, -13, 0xff5030, 6, 1.2, { p: 8 });
    S.wallPic(c, 'w', 3, 1.6, 'portal', 1.1, { h: 2.2 }); S.wallPic(c, 'e', 3, 1.6, 'frenzy', 2.4, { v: 9 }); S.prop('cot', 2.6, -10); S.bulb(0, 2.8, -11, 0xff9060, { r: 7, p: 7 });
    S.mark('last', 0, -8.6, 0, { y: 1.4, r: 2.6, to: 'out2' }); S.mark('out2', 0.3, -9.6);
    S.door(hall, 's', 1.3, 0x4a3a2a); S.light(0, 1.5, 7.5, 0xffe0b0, 5, 1, { p: 5 });
    for (let i = 0; i < 6; i++) S.pic('grime', i % 2 ? 1.29 : -1.29, 1.9, 6 - i * 2.5, 2, i % 2 ? W : E, { h: 1.8 });
    S.litter(30, -3, -13, 3, -9); S.start(0, 6.8, N); S.spot('out', 0, 7.2, 1.2);
    S.L.surface = 'wood'; S.L.camDist = 0.8; S.L.amb = 'house';
  },

  hotel(S) {
    S.setMood('warm', { sun: '#e8e4e0', sat: 0.75 });
    const r = S.room(7, 6, 2.8, { wall: 'plaster', wc: 0xb8b0a8, floor: 'carpet', fc: 0x5a5a68, ceil: 'plaster' });
    S.against(r, 'w', 3, 'bed', 0xd8d8d8); S.against(r, 'w', 1.6, 'nightstand'); S.against(r, 'w', 4.4, 'nightstand');
    S.k.box('walnut', 0x8a7060, -3.47, 0.3, 0, 0.06, 1.1, 2); S.wallPic(r, 'w', 3, 1.95, 'land', 1.3, { frame: 0x222222, v: 4 }); S.wallPic(r, 's', 2, 1.6, 'art', 0.9, { frame: 0x222222, v: 3 }); S.against(r, 's', 2, 'drawers'); S.door(r, 's', 4.2, 0x5a4a40);
    pane(S, 0.5, 0.6, -2.99, 2.4, 1.8, 0, 0xc8d4e0, 1.1, 0.3); for (const s of [-1, 1]) S.k.box('fabric', 0x6a5a50, 0.5 + s * 1.4, 0.1, -2.9, 0.6, 2.6, 0.12); S.daylight(0.5, 1.8, -2.2, 0xd8e4f0, 6, 1);
    S.wall('tile', 0xdddddd, 1.8, 0.2, 3.5, 0.2, 2.8, { solid: true }); S.k.floor('floortile', 0xcccccc, 2.65, 0.004, 1.6, 1.7, 2.8);
    S.k.panel('tile', 0xdddddd, 3.49, 0, 1.6, 2.8, 2.8, W); S.against(r, 'e', 4.6, 'sink', undefined, 0.08);
    S.k.box('mirror', 0x889098, 3.48, 1.2, 1.6, 0.02, 0.8, 0.7, { skip: '' }); S.k.box(3, 0xfff0e0, 3.45, 2.1, 1.6, 0.06, 0.06, 0.7); S.light(3, 2, 1.6, 0xfff0e0, 4, 1, { p: 5 });
    S.spot('sink', 3.2, 1.6, 1.3); S.against(r, 'n', 6, 'armchair', 0x4a5060); S.k.box('satin', 0x222428, -1, 0, 2.5, 0.7, 0.5, 0.3);
    S.start(0, 0.5, E); S.L.surface = 'soft'; S.cam('open', [-0.5, 2, 2.6], [1.5, 1, -1.5], 55);
  },

  backstage(S) {
    S.setMood('warm', { sunK: 1.1 });
    const r = S.room(6, 6, 3, { wall: 'plaster', wc: 0xa89a88, floor: 'wood', fc: 0x8a7060, ceil: 'plaster', cc: 0x777777, holes: { e: [gap(4.5, 1.4)] } });
    S.room(8, 2.4, 3, { cx: 7.2, cz: 1.5, wall: 'brick', wc: 0x999999, floor: 'floor', open: 'w', walk: false }); S.lamp(7, 3, 1.5, 0xffe0c0, { r: 6, p: 6 });
    S.prop('table', -0.5, -2.5); S.k.box('mirror', 0x889098, -0.5, 1.1, -2.98, 1.8, 1, 0.02, { skip: '' });
    for (let i = 0; i < 7; i++) S.k.ball(4, 0xffd8a0, -1.4 + i * 0.3, 2.2, -2.93, 0.04); S.light(-0.5, 2, -2.4, 0xffc890, 6, 1.3, { p: 8 });
    S.k.box('satin', 0x1a1414, -0.8, 0.76, -2.45, 0.8, 0.06, 0.3); S.on('violin', -0.85, 0.85, -2.45, 0, undefined, { rx: -PI / 2, rz: PI / 2 }); S.spot('violin', -0.8, -2.45, 0.95);
    S.on('phone', 0.05, 0.775, -2.3, 0.3, undefined, { rx: -PI / 2 }); S.spot('phone', 0.05, -2.3, 0.9);
    S.prop('chair', -2, 1, E, 0x5a1a1a); S.k.panel('matte', 0x050505, -2.99, 0.3, 1, 1, 2.2, E); S.spot('wall', -2.9, 1, 1.5);
    S.against(r, 's', 1.5, 'sofa', 0x5a2a2a); S.prop('musicstand', 1.5, -2); S.prop('cello', 2.4, -2.5, -0.5); S.wallPic(r, 's', 4.5, 1.7, 'poster', 0.7, { frame: 0x222222 });
    S.mark('hall', 2.6, 1.5, W); S.mark('exitFor', 6, 1.5, E, { direct: true });
    S.bulb(0, 3, 0.5, 0xffd0a0, { r: 6, p: 5, i: 0.7 }); S.start(0.3, 0.5, N); S.L.surface = 'wood';
    S.cam('open', [2.5, 2.3, 2.6], [-1, 1, -2], 50);
  },

  stage(S) {
    S.setMood('dark', { sun: '#ffd8b0', sunK: 1.3, exp: 1.5, fog: 0.012, top: '#0a0806', hor: '#1a120c' });
    const k = S.k; S.zone(-9, -6, 9, 4, 0, 0, 'z', { h: 10 });
    k.box('wood', 0xb08860, 0, -1.2, -1, 20, 1.2, 11); k.floor('carpet', 0x4a1a1a, 0, -1.2, 20, 30, 40);
    k.box('panel', 0xffffff, 0, 0, -6.8, 22, 12, 0.5); for (const s of [-1, 1]) { k.box('panel', 0xcccccc, s * 11, -1.2, 10, 0.5, 14, 40); for (let i = 0; i < 6; i++) k.cyl('fabric', 0x6a1018, s * (8.5 + i * 0.4), 0, 4.3 + (i % 2) * 0.2, 0.3, 10, { n: 8 }); k.box('fabric', 0x6a1018, s * 10, 0, -1, 0.3, 10, 11); }
    k.box('fabric', 0x6a1018, 0, 8, 4.4, 22, 3, 0.4, { skip: '' }); k.ceil('plaster', 0x443a30, 0, 12, 10, 24, 40); k.box('panel', 0x888888, 0, -1.2, 30, 22, 14, 0.5);
    for (let j = 0; j < 10; j++) { const y = -1.2 + j * 0.25; k.box('carpet', 0x3a1414, 0, -1.2, 8 + j * 1.6, 20, 0.01 + j * 0.25, 1.6); for (const x of [-6.5, -2.2, 2.2, 6.5]) S.prop('seatrow', x, 8 + j * 1.6, PI, undefined, { y, solid: false }); }
    for (let i = 0; i < 8; i++) S.k.ball(3, 0xffb060, (i % 2 ? 1 : -1) * 10.6, 4, 6 + (i >> 1) * 6, 0.2);
    S.prop('podium', 0, 2.6, PI, undefined, { solid: false });
    const R = rng(12); let n = 0;
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 5 + ring * 2; i++) {
      const a = PI + (i / (4 + ring * 2) - 0.5) * 2.4, d = 4 + ring * 1.7, x = Math.sin(a) * d * 1.3, z = 2.6 + Math.cos(a) * d;
      if (z < -6.2) continue; const f = face(x, z, 0, 2.6);
      S.prop('chair', x, z, f, 0x1a1a1a, { solid: false }); S.prop('musicstand', x + Math.sin(f) * 0.7, z + Math.cos(f) * 0.7, f + PI, undefined, { solid: false });
      if ((n++ + ring) % 2 === 0) S.extra(n % 3 ? 'tux' : 'exec1', x + Math.sin(f) * 0.25, z + Math.cos(f) * 0.25, f, 'sit', { orch: true, tint: n % 3 ? undefined : [0.3, 0.3, 0.32] });
    }
    for (const [x, c] of [[-5, 0xffc890], [0, 0xffe0c0], [5, 0xffc890]]) { S.light(x, 7, 3, c, 14, 1.4, { p: 120 }); shaft(S, [x, 11, 8], [x * 0.5, 0, -1], 1.6, c, 0.05); }
    S.light(0, 6, 18, 0xffa060, 16, 0.6, { p: 40 });
    S.start(-2.2, 1.6, 0.5); S.mark('front', -0.9, 2.2); S.spot('wing', 8.4, -3, 1.3); S.mark('chaser', -6, -1);
    S.light(8.5, 2.5, -3, 0x4060ff, 5, 1, { p: 8 });
    S.cam('open', [3, 3, 20], [0, 1.5, -1], 40); S.cam('play', [1.5, 1.5, 5.5], [-2.2, 1.4, 1.4], 38); S.L.surface = 'wood'; S.L.amb = 'hall'; S.over.fieldH = 10; S.shadowR = 12;
  },

  washroom(S) {
    S.setMood('cold', { sunK: 0.9, fog: 0.03, sun: '#c8e0d8' });
    const r = S.room(5, 6, 2.8, { wall: 'tile', wc: 0xb8c0b8, floor: 'floortile', fc: 0x888888, holes: { s: [gap(2.5, 1.6)] }, trim: null });
    S.room(2.6, 22, 2.8, { cz: 14.1, wall: 'plaster', wc: 0x8a8478, floor: 'carpet', fc: 0x5a2a2a, open: 'n' }); S.zone(-0.8, 2.8, 0.8, 3.4, 0, 0, 'z', { h: 2.4, room: true });
    for (const x of [-1.4, 0, 1.4]) { S.prop('sink', x, -2.7); S.layer('mirrors', k => k.box('mirror', 0x889098, x, 1.15, -2.98, 0.8, 1, 0.02, { skip: '' }), { on: true }); S.layer('reveal', () => S.pic('portal', x, 1.6, -2.98, 0.9, 0, { h: 1.5 })); }
    S.onCmd = c => { if (c === 'reveal') S.show('mirrors', false, true); };
    for (let i = 0; i < 3; i++) { S.box('satin', 0x5a6a68, 1.7, 0.15, -1 + i * 1.2, 1.6, 1.9, 0.04, { solid: true }); }
    S.lamp(0, 2.8, -1, 0xd8f0e8, { fl: 1, r: 7 }); S.spot('mirror', 0, -2.9, 1.6);
    for (let z = 6; z < 25; z += 5) { S.lamp(0, 2.8, z, 0xffc890, { w: 0.5, d: 0.5, r: 6, p: 6, i: 0.8 }); S.layer('reveal', () => S.pic('portal', z % 2 ? 1.29 : -1.29, 1.2, z + 2, 1, z % 2 ? W : E, { h: 2.2 })); }
    S.prop('door', 0, 25.08, PI, 0x6a2a2a); S.pic('exit', 0, 2.45, 25.08, 0.6, PI); S.spot('stairs', 0, 24, 1.3);
    S.start(0.4, 1.5, N);
  },

  school(S) {
    S.setMood('dim', { sun: '#ff9070', sunK: 0.9, fog: 0.03, fogC: '#1a0c0a', exp: 1.6 });
    const o = { wall: 'plaster', wc: 0xb0a890, floor: 'lino', fc: 0x8a8070, trim: 0x4a3a30 };
    const a = S.room(3.4, 24, 3, { ...o, open: 'n' });
    S.room(20, 3.4, 3, { ...o, cx: 8.3, cz: -13.7, holes: { s: [gap(1.7, 3.4, 3)] } });
    for (let z = -8; z < 10; z += 4.5) { S.against(a, 'w', z - a.z0, 'lockers', 0x3a5a7a); pane(S, 1.69, 1, z, 2.2, 1.4, W, 0xc04028, 1.1, (z + 8) % 9 ? 0.5 : 0); S.pic('kids', 1.69, 1.6, z + 2.25, 1.4, W, { v: z }); S.light(0.8, 1.8, z, 0xff5030, 6, 1, { p: 6 }); }
    for (let x = 3; x < 17; x += 5) { S.prop('lockers', x, -15.15, 0, 0x7a3a3a); S.pic('kids', x + 2.4, 1.6, -12.01, 1.8, PI, { v: x }); S.light(x, 2.2, -13.7, 0xff6040, 6, 0.7, { p: 5 }); }
    S.wallPic(a, 'w', 10.2, 1.6, 'kids', 1.8); S.prop('door', 18.28, -13.7, W, 0x6a4a30); S.plate('LIBRARY', 18.28, 2.5, -13.7, 1.2, W);
    S.prop('chair', 0.8, 3, 1, 0x8a6a30, { rz: 1.5, y: 0.25 }); S.prop('desk', 10, -12.6, 0.3); S.litter(50, -1.5, -12, 1.5, 11); S.litter(30, 0, -15, 17, -12.3);
    S.start(0, 10, N); S.L.paths.follow = [[0, 4], [-0.3, -4], [0, -12.5], [7, -14], [16.5, -13.7]];
    S.cam('open', [1, 0.6, 11.5], [0, 1.2, 0], 50);
  },

  library(S) {
    S.setMood('dim', { sun: '#ffb090', sunK: 1.1, fog: 0.02, exp: 1.5 });
    const r = S.room(14, 12, 3.4, { wall: 'plaster', wc: 0xb8b0a0, floor: 'carpet', fc: 0x4a5a6a });
    for (let i = 0; i < 6; i++) S.against(r, 'n', 1.5 + i * 1.3, 'bookcase');
    for (let i = 0; i < 3; i++) for (const s of [0, 1]) { S.prop('bookcase', -3 + i * 3, -1 + s * 0.36, s ? 0 : PI); }
    for (let i = 0; i < 4; i++) { pane(S, r.x1 - 0.01, 1.2, -4 + i * 2.6, 1.8, 1.5, W, 0xd06040, 1.1, i % 2 ? 0.4 : 0); S.light(6, 2, -4 + i * 2.6, 0xff7050, 7, 1, { p: 8 }); }
    S.prop('table', -2, 3); S.prop('table', 2, 3); S.clutter(-2, 0.76, 3, 3); S.prop('chair', -2, 3.8, PI, 0x3a6a4a); S.prop('chair', 2.3, 2.2, 0.4, 0x3a6a4a);
    S.light(0, 2.8, 2, 0xffc890, 8, 0.8, { p: 8 });
    const d = S.door(r, 'w', 9, 0x6a4a30, 'OFFICE'); S.spot('office', d.x - 0.5, d.z, 1.4);
    S.against(r, 'n', 12, 'kitchen'); S.spot('water', 5, -5.6, 1.1); S.wallPlate(r, 'n', 12, 2.7, 'STAFF', 0.8);
    S.wallPic(r, 's', 4, 1.7, 'kids', 2.4, { v: 2 }); S.wallPic(r, 'w', 4.5, 1.8, 'world', 2.6, { frame: 0x333333 });
    for (const at of [0.9, 2.2]) S.against(r, 'w', at, 'bookcase'); for (const at of [6.6, 7.8]) S.against(r, 'w', at, 'cabinet');
    for (const at of [8, 9.3, 10.6, 11.9]) S.against(r, 's', at, 'bookcase');
    S.against(r, 'w', 11, 'plant'); S.wallPic(r, 'w', 7.2, 2.1, 'clock', 0.5); S.wallPic(r, 'w', 10.9, 1.9, 'poster', 0.7, { v: 2 });
    S.against(r, 'w', 4.5, 'table'); S.on('papers', -6.5, 0.77, -1.5, 1); S.prop('bookcase', 4.5, 1.2, 0.5, undefined, { rx: -1.5, y: 0.2 }); S.solid(4.0, 0.25, 1.6, 2.2);
    S.flat('rug', 0, 0, 3, 6, 3.4); for (const x of [-4, 0, 4]) S.lamp(x, 3.4, 1.5, 0xffd0a0, { gain: x ? 0.1 : 1.5, i: x ? 0.1 : 0.6, real: !x, p: 5 });
    S.litter(30, -6, -5, 6, 5); S.start(0, 5, N); S.L.surface = 'soft'; S.spot('read', -2, -5.8, 1.4);
    S.cam('open', [6, 2.8, 5], [-2, 1, -3], 50);
  },

  corridor2(S) {
    S.setMood('dark', { fog: 0.03 });
    const o = { wall: 'plaster', wc: 0xa0a4a0, floor: 'lino', fc: 0x808080, ceil: 'ceiling', cc: 0x666666 };
    const r = S.room(3.6, 30, 3, { ...o, holes: { w: [gap(8, 2.4, 2.8)], e: [gap(18, 2.4, 2.8)] } });
    const a = S.room(6, 6, 3, { ...o, cx: -5, cz: -7, wall: 'concrete', floor: 'floor', holes: { e: [gap(3, 2.4, 2.8)] } });
    const b = S.room(6, 6, 3, { ...o, cx: 5, cz: 3, wall: 'concrete', floor: 'epoxy', holes: { w: [gap(3, 2.4, 2.8)] } });
    for (const [x, z] of [[-1.9, -7], [1.9, 3]]) { S.zone(x - 0.5, z - 1.1, x + 0.5, z + 1.1, 0, 0, 'z', { h: 2.8, room: true }); S.k.floor('floor', 0x808080, x, 0, z, 1, 2.4); }
    S.prop('plinth', -5.5, -7); S.on('guastone', -5.5, 0.64, -7); S.spot('v4j', -5.5, -7, 1.2); S.wallPlate(r, 'w', 10, 1.8, '4J', 0.5, { wide: 2 });
    S.prop('airlock', 7.3, 3, W); S.spot('v601', 6.4, 3, 1.4); S.wallPlate(r, 'e', 20, 1.8, '601', 0.5, { wide: 2 }); S.light(6.5, 1.5, 2, 0x40ff70, 4, 0.6, { p: 3 });
    S.extra('civm2', -0.8, 8, 0.5, 'lie', { still: true }); S.on('keycard', -0.2, 0.02, 8.6, 1, undefined, { s: 2 }); S.spot('pass1', -0.2, 8.6, 0.3);
    S.wallPic(r, 'n', 1.8, 1.6, 'plans', 1.8, { frame: 0x333333 }); S.spot('plans', 0, -14.9, 1.6);
    for (let z = -12; z < 14; z += 6) S.lamp(0, 3, z, 0xff3020, { w: 0.3, d: 1, r: 6, i: 0.5, p: 4, gain: 1.5, fl: z === 0 ? 1 : 0 });
    S.prop('rubble', 0.8, 13.5, 0, undefined, { s: 0.7 }); S.prop('officechair', 1, -3, 1, undefined, { rz: 1.5, y: 0.3 }); S.prop('cabinet', -1.3, -1, 1.2);
    S.door(r, 'e', 5, 0x5a6670); S.door(r, 'w', 22, 0x5a6670); S.litter(70, -1.6, -14, 1.6, 14);
    for (let i = 0; i < 6; i++) S.flat('stain', (i % 2 - 0.5), 0, -12 + i * 4.5, 2.5, 2.5, i);
    S.start(0, 11.5, N); S.L.amb = 'hum';
  },

  customs(S) {
    S.setMood('cold', { fog: 0.012, exp: 1.25 });
    const r = S.room(18, 20, 6, { wall: 'precast', wc: 0xa0a4a8, floor: 'hangar', fc: 0x999999, ceil: 'concrete', cc: 0x666666, trim: null });
    S.lamps(r, 3, 3, 0xe0ecff, { w: 2, d: 0.5, p: 30 });
    S.prop('reception', -3, -2, 0); S.on('monitor', -3.4, 0.76, -2.1, PI); S.mark('desk', -3, -2.9, 0, { r: 2.8 });
    S.solid(0.5, -2.5, 1.0, 2.6, 0, 1.4);
    S.k.at(0.5, 0, -2.5, 0, k => { // baggage scanner
      k.box('satin', 0x8a9098, 0, 0.1, 0, 1.0, 0.6, 1.5); k.box('satin', 0x8a9098, 0, 1.15, 0, 1.0, 0.3, 1.5, { skip: '' });
      for (const s of [-1, 1]) { k.box('satin', 0x7a8088, s * 0.43, 0.7, 0, 0.14, 0.45, 1.5, { skip: 'bt' }); k.box('satin', 0x2a4a7a, s * 0.505, 0.5, 0, 0.01, 0.12, 1.5); k.panel('matte', 0x15171a, 0, 0.72, s * 0.7, 0.72, 0.43, s > 0 ? 0 : PI); }
      k.box('matte', 0x1c1c1c, 0, 0.7, 0, 0.7, 0.04, 2.7, { skip: '' });
      for (const s of [-1, 1]) { k.box('steel', 0x999999, 0, 0.62, s * 1.05, 0.8, 0.08, 0.6, { skip: '' }); k.box('steel', 0x777777, 0, 0, s * 1.25, 0.7, 0.62, 0.05); }
      k.box('satin', 0x222222, 0.3, 1.45, 0.4, 0.05, 0.15, 0.05); k.box('satin', 0x222222, 0.3, 1.6, 0.4, 0.45, 0.32, 0.04, { skip: '' }); k.panel(1.2, 0x70a0d0, 0.3, 1.63, 0.425, 0.4, 0.26);
      k.box(3, 0x40ff80, -0.3, 1.45, 0.6, 0.08, 0.06, 0.08);
    });
    S.k.at(2.8, 0, -2.5, 0, k => {
      for (const s of [-1, 1]) { k.box('satin', 0x9aa0a8, s * 0.6, 0, 0, 0.12, 2.2, 0.6); k.box('satin', 0x3a4048, s * 0.6, 0, 0, 0.16, 0.12, 0.66); for (let i = 0; i < 8; i++) k.box(1.5, 0x40ff80, s * 0.6, 0.5 + i * 0.2, 0.305, 0.04, 0.1, 0.01); }
      k.box('satin', 0x9aa0a8, 0, 2.2, 0, 1.32, 0.24, 0.6, { skip: '' }); k.panel(1.5, 0x40c080, 0, 2.27, 0.305, 0.4, 0.1);
    });
    S.prop('limo', 6, 4, 0.3); S.spot('limo', 5, 4, 1.2, { r: 3.2 });
    S.prop('trestle', -7.5, 2, E); S.prop('trestle', -7.5, 4, E);
    for (let i = 0; i < 5; i++) { S.on('cage', -7.5, 0.76, 1.5 + i * 0.8, E); S.on('germfree', -7.5, 0.8, 1.5 + i * 0.8, E + i, undefined, { s: 0.6 }); }
    S.spot('cages', -7.5, 3, 1.1); S.light(-7, 2, 3, 0x9060ff, 5, 1, { p: 6 });
    S.prop('airlock', 0, -9.4, 0, undefined, { s: 1.3 }); S.wallPlate(r, 'n', 9, 4.6, 'STM-00-1006', 4, { wide: 5 }); S.flat('hazard', 0, 0, -5, 16, 0.5);
    for (let i = 0; i < 6; i++) S.prop('bollard', -6 + i * 2.4 + (i > 2 ? 1 : 0), -5.5, 0, undefined, { s: 0.8 });
    S.extra('guard', 4.5, -6, 0, 'crossed'); S.extra('guard', -5, -6.5, 0.3, 'idle');
    // the rest of a working checkpoint
    for (let z = -7.5; z <= 7.5; z += 5) { S.k.box('concrete', 0x777a7c, 0, 5.3, z, 18, 0.7, 0.6, { skip: 't' }); for (const s of [-1, 1]) S.k.box('concrete', 0x80848a, s * 8.8, 0, z, 0.4, 6, 0.7); }
    S.pipes(-8.4, 4.9, -10, -8.4, 10, 4); S.pipes(8.0, 5.0, -10, 8.0, 10, 3);
    for (const s of 'nwe') { const len = s === 'n' ? 18 : 20, [X, Z, a] = S.side(r, s, len / 2, 0.01); S.k.panel('satin', 0x3c4650, X, 0, Z, len, 1.2, a); const [X2, Z2] = S.side(r, s, len / 2, 0.015); S.k.panel('satin', 0xb08a20, X2, 1.2, Z2, len, 0.12, a); }
    S.wallPic(r, 'n', 3.5, 2.6, 'cctv', 3.2, { frame: 0x111111 }); S.wallPic(r, 'n', 14.5, 2.6, 'screen', 3.2, { frame: 0x111111 });
    S.against(r, 'n', 3.5, 'console'); S.against(r, 'n', 14, 'console'); S.against(r, 'n', 16, 'rack'); S.against(r, 'n', 16.7, 'rack');
    S.against(r, 'w', 4.2, 'lockers'); S.against(r, 'w', 9, 'lockers'); S.against(r, 'w', 16.2, 'bench3'); S.wallPic(r, 'w', 16.2, 2.3, 'poster', 0.9, { frame: 0x222222 });
    S.against(r, 'e', 4.5, 'workbench'); S.against(r, 'e', 6.3, 'gastanks'); S.prop('crate', 7.8, -1.5, 0.2); S.prop('crate', 7.9, -0.3, -0.1, undefined, { s: 0.8 });
    S.k.box('corrugated', 0x6a7078, 5, 0, 9.95, 6, 4.2, 0.1); S.k.box('satin', 0x2a2c30, 5, 4.2, 9.8, 6.4, 0.5, 0.4, { skip: '' });
    for (const x of [4.2, 8.2]) S.k.floor('matte', 0xb08a20, x - 0.2, 0.01, 4.5, 0.12, 10);
    S.wallPlate(r, 'w', 5.2, 2.8, 'SCREENING', 2.4, { bg: '#b08a20', fg: '#111', wide: 5 }); S.wallPic(r, 'e', 10, 2.6, 'clock', 0.6);
    S.start(-1, 8, N); S.cam('open', [-7, 4, 9], [2, 1, -3], 50); S.L.amb = 'hall';
  },
  skull: S => skullRoom(S, false),
  skull2: S => skullRoom(S, true),

  ducts(S) {
    S.setMood('cold', { sun: '#b0a0ff', fog: 0.02, exp: 1.4 });
    // ducts built large so the crawl reads at a playable scale
    const o = { wall: 'steel', wc: 0x9a9aa0, floor: 'steel', fc: 0x888890, ceil: 'steel', cc: 0x777780, trim: null };
    S.room(2, 14, 1.6, { ...o, cz: 20, open: 'n' });
    S.room(10, 2, 1.6, { ...o, cx: 4, cz: 12, holes: { s: [gap(1, 2, 1.6)], n: [gap(9, 2, 1.6)] } });
    S.room(2, 6, 1.6, { ...o, cx: 8, cz: 8, open: 'ns' }); S.zone(7, 4.5, 9, 5.5, 0, 0, 'z', { h: 1.6, room: true });
    for (let z = 14; z < 27; z += 2) { S.k.box('metal', 0x666666, 0, 1.55, z, 2, 0.05, 0.08, { skip: '' }); }
    for (const [x, z] of [[0, 24], [0, 17], [4, 12], [8, 8]]) { S.k.box(2, 0x9070ff, x, 1.58, z, 0.6, 0.02, 0.1, { skip: 't' }); S.light(x, 1.2, z, 0x9080ff, 6, 1, { p: 4 }); }
    const r = S.room(12, 12, 4.5, { cx: 8, cz: -1, wall: 'tile', wc: 0xa8b8c8, floor: 'epoxy', fc: 0x8090a0, holes: { s: [gap(6, 2, 1.6)] } });
    S.lamps(r, 2, 2, 0xc0d8ff, { w: 1.2, d: 0.5, p: 16 });
    for (const x of [3.5, 6.5, 9.5, 12.5]) S.prop('tank', x, -5.5, 0, undefined, { s: 0.85 });
    S.prop('gurney', 8, 0, 0); S.extra('hix', 8, 0.3, 0, 'lie', { y: 0.85, until: 'foot' });
    S.against(r, 'w', 7, 'console'); S.against(r, 'w', 9, 'medcab'); S.against(r, 'e', 9, 'gastanks');
    const d = S.door(r, 'e', 5, 0x5a6670, 'X02'); S.mark('door', d.x, d.z, W, { to: 'in' }); S.mark('in', 11, 0);
    smoke(S, 5, 0.2, -3, { size: 1, rate: 4, col: 0xa0b0a0, a: 0.2, up: 0.1 }); smoke(S, 11, 0.2, -3, { size: 1, rate: 4, col: 0xa0b0a0, a: 0.2, up: 0.1 });
    S.start(0, 26, N); S.spot('vent', 8, 2.2, 0.5, { r: 1.6 }); S.mark('wake', 9.2, 0.5, E);
    S.need.add('germfree'); S.L.surface = 'metal';
  },

  deepstair(S) {
    S.setMood('alarm', { fog: 0.03 });
    const k = S.k; let z = 0, y = 24;
    S.zone(-1.6, 0, 1.6, 4, y, y, 'z', { h: 4, room: true }); k.box('plate', 0x888888, 0, y - 0.2, 2, 3.2, 0.2, 4);
    k.box('concrete', 0x777777, 0, -2, 4.2, 4, 32, 0.4);
    for (let i = 0; i < 4; i++) {
      S.stairs('concrete', 0x888888, 0, z, z - 10, 3.2, y, y - 6, { h: 4 }); S.L.zones.at(-1).room = true;
      k.quad('concrete', 0x555555, [-1.6, y + 4, z], [1.6, y + 4, z], [1.6, y - 2, z - 10], [-1.6, y - 2, z - 10]);
      for (const s of [-1, 1]) k.rod('satin', 0xc8a020, [s * 1.5, y + 1, z], [s * 1.5, y - 5, z - 10], 0.03);
      z -= 10; y -= 6;
      S.zone(-1.6, z - 3, 1.6, z, y, y, 'z', { h: 4, room: true }); k.box('plate', 0x888888, 0, y - 0.2, z - 1.5, 3.2, 0.2, 3); k.ceil('concrete', 0x555555, 0, y + 4, z - 1.5, 3.2, 3);
      k.box('concrete', 0x666666, 0, y + 4, z + 0.01, 3.2, 0.1, 0.1);
      S.lamp(0, y + 4, z - 1.5, 0xff3020, { r: 12, p: 16, fl: 1 }); S.plate(`-${(i + 1) * 5}`, 1.59, y + 2, z - 1.5, 1, W, { bg: null, fg: '#ddd', wide: 2 });
      z -= 3;
    }
    for (const s of [-1, 1]) k.box('concrete', 0x777777, s * 1.8, -2, -24, 0.4, 32, 58);
    k.box('concrete', 0x777777, 0, -2, z - 0.2, 4, 8, 0.4); k.ceil('concrete', 0x555555, 0, 28, 2, 3.2, 4);
    S.prop('bulkhead', 0, z + 0.4, 0, undefined, { s: 0.9, solid: false });
    S.start(0, 2.5, N); S.spot('bottom', 0, z + 1.8, 1.3); S.over.field = 0; S.L.speed = 1.5; S.L.alwaysRun = true; S.L.amb = 'alarm';
  },

  airlock(S) {
    S.setMood('cold', { sunK: 0.9, exp: 1.4, fog: 0.02 });
    const r = S.room(6, 7, 3.4, { wall: 'steel', wc: 0xb0b4b8, floor: 'plate', fc: 0x888888, ceil: 'steel', cc: 0x777777, trim: null });
    for (let z = -3; z <= 3; z += 1.5) for (const s of [-1, 1]) S.k.box('metal', 0x888888, s * 2.95, 0, z, 0.15, 3.4, 0.2);
    S.prop('bigairlock', 0, -3.4, 0, undefined, { s: 0.42, solid: false }); S.solid(0, -3.4, 4, 0.6);
    S.against(r, 'e', 3, 'console'); S.spot('console', 2.5, -0.5, 1.3);
    const t = S.live('trap', 'trap', 0, 3.35, 0.3, 0.3, undefined, 1.3, { own: true }); S.spot('ceiling', 0, 0.3, 3.1, { r: 3, look: [0, 3.3, 0.3] });
    S.light(0.3, 2.8, 0.5, 0xa060ff, 5, 0.8, { p: 4 }); S.lamp(-1.8, 3.4, -1.5, 0xc8d8ff, { r: 6, p: 6 }); S.lamp(1.8, 3.4, 2, 0xc8d8ff, { r: 6, p: 6 });
    S.flat('hazard', 0, 0, -2.6, 5, 0.4); S.start(-0.5, 2.5, N); S.L.surface = 'metal'; S.L.amb = 'hum';
  },

  amplifier(S) {
    S.setMood('cold', { sunK: 0.8, fog: 0.008, exp: 1.4, fogC: '#10161e', bloom: 0.09 });
    S.room(120, 120, 50, { wall: 'precast', wc: 0x707880, floor: 'hangar', fc: 0x888888, ceil: 'concrete', cc: 0x444444, trim: null, walk: false });
    S.zone(-5, -5, 5, 5, 0.8, 0.8);
    const a = S.live('amp', 'amplifier', 0, 0, 0, 0, undefined, 1, { own: true });
    S.tick((dt, t) => { const h = a.obj.userData.parts.halo; h.rotation.y = t * 0.3; h.rotation.x = Math.sin(t * 0.2) * 0.3; a.obj.userData.mat.userData.u.uGlow.value.x = 2.5 + Math.sin(t * 2) * 0.6; });
    S.seat('start', 0, 0, 0, 'armchair', { c: 0x5a2a1c, y: 0.8, fy: 0.8 }); S.L.seated = true;
    const R = rng(5);
    for (let i = 0; i < 14; i++) { const q = i / 14 * PI * 2; S.prop('autofac', Math.sin(q) * 32, Math.cos(q) * 32, q + PI, undefined, { s: R.range(1, 1.6), solid: false }); }
    for (let i = 0; i < 40; i++) { const q = R() * 6.28, d = R.range(42, 54); S.prop('container', Math.sin(q) * d, Math.cos(q) * d, q, R.pick([0x7a4a30, 0x3a5a7a, 0x5a6a4a, 0x8a8a80]), { y: i % 3 === 0 ? 2.6 : 0, solid: false }); }
    S.light(0, 14, 0, 0xa0c8ff, 40, 1.5, { p: 500 }); S.light(2, 3, 3, 0xffd8b0, 8, 1, { p: 10 }); shaft(S, [0, 16, 0], [0, 0.8, 0], 1.2, 0xa0c8ff, 0.12);
    motes(S, -8, 1, -8, 8, 14, 8, 0xa0c8ff, 14, 0.04);
    S.over.fieldH = 30; S.shadowR = 14; S.L.amb = 'hall';
    S.cam('open', [30, 6, 34], [0, 12, 0], 50); S.cams = [[[4, 2.2, 5], [0, 1.8, 0], 40], [[-14, 3, 16], [0, 10, 0], 55], [[1.6, 2.1, 2.2], [0, 1.9, 0], 35], [[0, 22, 26], [0, 6, 0], 50], [[-3, 1.6, 3.5], [0, 6, 0], 60]];
  },

  hallway(S) {
    S.setMood('memory', { top: '#100c0a', hor: '#2a201a', fogC: '#1c1612', fog: 0.05, sunK: 0.8, sat: 0.8 });
    const r = S.room(3.6, 40, 3.4, { wall: 'wallpaper', wc: 0x9a8a78, floor: 'wood', fc: 0x8a7060, ceil: null, trim: 0x2a2018 });
    for (let i = 0; i < 4; i++) {
      const z = 12 - i * 8, s = i % 2 ? 1 : -1, c = [0xff5030, 0xc0c8e0, 0xa0a0a8, 0xffc070][i];
      S.pic('mem' + i, s * 1.79, 1.7, z, 2.4, -s * E, { frame: 0x8a6a30 }); S.light(s * 0.8, 2.4, z, c, 7, 1.4, { p: 10 });
      S.spot('f' + (i + 1), s * 1.7, z, 1.6, { r: 2.4 });
      S.prop('door', -s * 1.78, z - 3, s * E, 0x3a2a20);
    }
    S.k.panel(4, 0xfff0d8, 0, 0, -19.98, 2, 3); S.light(0, 2, -18, 0xfff0d8, 12, 1.5, { p: 30 });
    motes(S, -1.5, 0.5, -18, 1.5, 3, 18, 0xffd8a0, 10, 0.02);
    S.start(0, 18, N); S.L.surface = 'wood'; S.L.amb = 'memory'; S.L.speed = 1.3;
    S.cam('open', [0, 1.6, 19.5], [0, 1.6, -20], 45);
  },

  v3011(S) {
    S.setMood('dim', { sun: '#ffd8a0', fog: 0.03, exp: 1.6 });
    const r = S.room(12, 14, 3.6, { wall: 'concrete', wc: 0x8a8478, floor: 'floor', fc: 0x7a766e, ceil: 'concrete', cc: 0x555555 });
    for (let i = 0; i < 8; i++) { S.against(r, 'w', 1.5 + i * 1.5, 'oldshelf'); if (i < 6) S.against(r, 'e', 4 + i * 1.5, 'oldshelf'); }
    for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) { S.prop('oldshelf', -3 + i * 1.5, -1 + j * 3.5, 0); S.prop('oldshelf', -3 + i * 1.5, -1.48 + j * 3.5, PI); }
    for (let i = 0; i < 4; i++) S.against(r, 'n', 1 + i * 0.5, 'cabinet');
    S.prop('desk', 3.8, -5.6, -0.6); S.on('desklamp', 4.2, 0.76, -5.6, -0.8); S.on('folder', 3.6, 0.76, -5.5, 0.2);
    S.light(4, 1.6, -5.3, 0xffc060, 7, 1.6, { p: 10 });
    S.prop('chair', 3.2, -4.6, face(3.2, -4.6, 3.8, -5.6), 0x4a4a40, { solid: false });
    const f = face(3.2, -4.6, 3.8, -5.6); S.extra('civm', 3.2 + Math.sin(f) * 0.25, -4.6 + Math.cos(f) * 0.25, f, 'sit', { tint: [0.02, 0.02, 0.02], shade: true });
    S.spot('occupant', 3.3, -4.8, 1.15); S.spot('desk', 1.8, -3.4, 1.2, { a: face(1.8, -3.4, 3.3, -4.8), r: 1.2 });
    S.prop('bulkhead', 2, 6.8, PI, undefined, { s: 0.9, solid: false }); S.spot('door', 2, 5.6, 1.3); S.light(2, 2.5, 6, 0x8090a0, 6, 0.8, { p: 5 });
    S.bulb(-1, 3.6, -4, 0xffc890, { r: 6, i: 0.5, p: 4 });
    S.start(2.2, 5, N); motes(S, 1, 0.5, -6, 5, 3, -2, 0xffc060, 5);
    S.cam('open', [3, 2.6, 6.2], [2, 1, -5], 50);
  },
};
