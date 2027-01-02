// The world outside, and what lies above it.
import { PI, N, S_, E, W, face, THREE, tree, pine, deadTree, bush, tuft, rock, terrain, fbm2, palm, woods, undergrowth, basin, ribbon, house, block, works, skyline, fenceRun, streetlamp, shaft, motes, smoke, beast, rise, Walker, Spider, Spire, heron, Fleet, model, smooth, rng } from './common.js';

const walker = (S, x, z, a, s = 3, o = {}) => beast(S, () => new Walker(s, o.c || 0x7a766e, x * 0.01 + z), x, o.y || 0, z, a, { v: 0.2, tick: (h, dt) => { if (o.drift) h.obj.translateZ(dt * o.drift); }, ...o });
const spire = (S, x, z, a, s = 1.5, o = {}) => beast(S, () => new Spire(s, x + z), x, o.y || 0, z, a, o);
const spider = (S, x, z, a, s = 1, o = {}) => beast(S, () => new Spider(s, x), x, o.y || 0, z, a, o);
const monolith = (S, x, y, z, a = 0, mat = 'carved') => S.k.box(mat, 0x9a9a9a, x, y, z, 91, 147, 91, { ry: a });

function island(S, late) {
  S.setMood(late ? 'golden' : 'tropic', late ? { az: 200, el: 14, fog: 0.0005, sat: 0.95 } : { az: 215 });
  S.water = { y: 0, amp: 0.35, deep: 0x0a3a50, shallow: 0x1a8a90 };
  const g = (x, z) => { const s = z + Math.sin(x * 0.02) * 8; return s < 0 ? Math.max(-12, s * 0.12) : Math.min(1.2, s * 0.08) + smooth(30, 160, s) * 30 * (0.4 + fbm2(x * 0.01, z * 0.01)); };
  terrain(S.k, 'sand', 0xf0e0c8, 0, 40, 900, g, { n: 90, warp: 1.8, tint: (c, x, y, z) => { if (y > 4) c.lerp(new THREE.Color(0x5a7a40), smooth(4, 12, y)); if (y < 0.3) c.multiplyScalar(0.7); } });
  S.zone(-22, 6, 22, 30, 0, 0, 'z', { fn: g });
  woods(S, 70, -120, 22, 120, 90, { kind: 'palm', ground: g, avoid: (x, z) => Math.abs(x) < 12 && z < 30, seed: 4 });
  undergrowth(S, 120, -60, 26, 60, 60, { kinds: ['bush', 'fern', 'fern', 'tuft'], ground: g });
  undergrowth(S, 20, -40, 2, 40, 20, { kinds: ['rock'], ground: g, avoid: x => Math.abs(x) < 24 });
  const R = rng(8);
  const herd = () => {
    if (late) walker(S, -120, -520, 1.2, 2.6, { drift: 1.5 });
    else { walker(S, -110, -640, 0.9, 2.6, { v: 0.12 }); for (let i = 0; i < 9; i++) walker(S, i ? 60 + R.range(0, 480) : 190, i ? -1250 - R.range(0, 700) : -1150, 1.1 + R.range(-0.2, 0.2), i ? R.range(2.2, 3.2) : 2.8, { drift: i ? 1.5 : 0, c: 0x8a867e }); }
    if (late) walker(S, 500, -1300, 1.9, 2.6, { v: 0.08 });
  };
  if (late) herd(); else S.layer('reveal', herd, rise(280));
  S.L.surface = 'sand'; S.L.amb = 'sea'; S.L.camDist = 1.2;
  return g;
}

function monolithWood(S, mood = 'rain') {
  S.setMood(mood, { fog: 0.006, fall: 0.004 });
  S.rain = mood === 'rain' ? 1 : 0.4;
  const g = basin(60, 300, 40, 0.01, 0, -40);
  terrain(S.k, 'forest', 0x8a9480, 0, -40, 1200, g, { n: 80, warp: 1.8 });
  S.L.surface = 'soft'; S.L.amb = 'rain';
  return g;
}

function ruinLand(S, { seed = 1, len = 120, w = 30, ground = 'drygrass', gc = 0x9a8a78, trees = 60, kind = 'dead' } = {}) {
  S.setMood('ruin');
  const g = (x, z) => smooth(w, w + 200, Math.abs(x)) * 50 * (0.3 + fbm2(x * 0.008 + seed, z * 0.008)) + smooth(len, len + 300, Math.abs(z)) * 20 * fbm2(x * 0.01, z * 0.01 + seed);
  terrain(S.k, ground, gc, 0, 0, 2400, g, { n: 90, warp: 2 });
  S.zone(-w * 0.6, -len / 2, w * 0.6, len / 2);
  woods(S, trees, -120, -len, 120, len, { kind, ground: g, avoid: x => Math.abs(x) < 5, seed, far: 80 });
  undergrowth(S, 260, -40, -len / 2 - 10, 40, len / 2 + 10, { kinds: ['tuft', 'tuft', 'rock'], ground: g, tint: 0xc0a080, avoid: x => Math.abs(x) < 2 });
  S.L.surface = 'soft'; S.L.amb = 'ruin'; S.L.speed = 1.5; S.L.camDist = 1.3; S.ash = true;
  return g;
}

function forestRoad(S, mood) {
  S.setMood(mood, mood === 'ruin' ? { fog: 0.008 } : { fog: 0.012 });
  const g = (x, z) => smooth(14, 120, Math.abs(x)) * 25 * (0.3 + fbm2(x * 0.02, z * 0.02));
  terrain(S.k, 'needles', 0x9a9088, 0, 0, 800, g, { n: 70, warp: 1.8 });
  S.k.floor('asphalt', 0x999999, 0, 0.02, 0, 7, 600);
  for (let z = -290; z < 290; z += 8) S.k.floor('matte', 0xaaaaa0, 0, 0.03, z, 0.12, 3);
  S.L.surface = 'hard'; S.L.amb = mood === 'ruin' ? 'ruin' : 'forest';
  return g;
}

function stanmoor(S, mood) {
  S.setMood(mood, { fog: 0.0022, fall: 0.004 });
  S.k.floor('hangar', 0x8a8a88, 0, 0, -300, 1600, 2000);
  if (!S.dry) { const R = rng(31); for (let i = 0; i < 60; i++) S.flat('stain', R.range(-40, 40), 0.01, R.range(-200, 60), R.range(4, 12), R.range(4, 12), R() * 6); }
  S.L.amb = 'wind'; S.L.surface = 'hard';
}

function base(S, z0, z1, gapX = 14, seed = 3) {
  const R = rng(seed);
  for (let z = z0; z > z1; z -= R.range(40, 60)) for (const s of [-1, 1]) {
    const w = R.range(20, 40), d = R.range(20, 36), h = R.range(8, 24), x = s * (gapX + w / 2 + R.range(0, 10));
    if (R() < 0.3) { S.prop('tank', x - s * w / 4, z, R() * 6, undefined, { s: 4, solid: false }); S.prop('tank', x, z - 14, 1, undefined, { s: 4, solid: false }); }
    else { block(S, x, z, w, d, h, { mat: R() < 0.5 ? 'precast' : 'corrugated', c: R.pick([0x8a8c8c, 0x7a8088, 0x9a948a]), solid: false }); works(S, x - s * w / 2, z, d, h, s > 0 ? W : E, Math.round(z) + 5000 + s, S.mood === 'ruin' ? 0.05 : 0.4); }
    if (R() < 0.5) for (let i = 0; i < 3; i++) S.prop('container', s * (gapX - 2), z - i * 7, 0, R.pick([0x7a4a30, 0x3a5a7a, 0x5a6a4a]), { solid: false });
    if (R() < 0.25) S.k.cyl('concrete', 0x888888, x, 0, z + 10, 3, 60, { r2: 2 });
  }
}

export const EXTERIORS = {
  lake(S) {
    const esc = S.sceneId === 'escapee';
    S.setMood(esc ? 'gloom' : 'golden', esc ? { top: '#2a3040', hor: '#a08070', sun: '#e0b090', sunK: 1.8, el: 12, az: 200, fog: 0.002, cloud: 0.7, exp: 1.2 } : { az: 200, el: 20, fog: 0.0008 });
    S.water = { y: 0, amp: 0.12, deep: 0x0c1c22, shallow: 0x1c3438 };
    const shore = (x, z) => Math.hypot(x * 0.8, z + 20) - 75 + Math.sin(Math.atan2(z, x) * 3) * 8;
    const g = (x, z) => { const d = shore(x, z); return d < 0 ? Math.max(-8, d * 0.3) : Math.min(d * 0.12, 3) + smooth(15, 300, d) * 160 * (0.3 + fbm2(x * 0.004, z * 0.004)); };
    terrain(S.k, 'grass', 0x8a9a78, 0, -20, 2400, g, { n: 110, warp: 2, tint: (c, x, y) => { if (y < 1) c.set(0x8a8070); else if (y > 60) c.lerp(new THREE.Color(0x8a8480), smooth(60, 120, y)); } });
    woods(S, 500, -300, -320, 300, 280, { kind: 'pine', ground: g, avoid: (x, z) => shore(x, z) < 6 || (Math.abs(x) < 14 && z < 0), solid: false, s: 1.3, far: 110 });
    const hz = -128; house(S, 0, hz, 0, { w: 14, d: 10, two: true, wall: 'plaster', wc: 0xf0e4c8, y: g(0, hz), solid: false, lit: esc ? 0.5 : 0 });
    S.prop('car', 12, hz + 6, 0.8, 0xc01818, { y: g(12, hz + 6), solid: false });
    S.k.box('planks', 0xaaaaaa, 0, 0.3, -100, 2, 0.15, 16);
    S.zone(-30, -98, 30, 20, -0.1);
    const boat = S.live('boat', 'sailboat', 0, -0.2, 0, 0.4);
    const at = (x, z) => [x * Math.cos(0.4) + z * Math.sin(0.4), -x * Math.sin(0.4) + z * Math.cos(0.4)];
    const deck = 0.62, [ax, az] = at(0, -2.2), [bx, bz] = at(0.55, -0.9), [kx, kz] = at(-0.5, -3.2);
    S.mark('start', ax, az, 0.4, { fy: deck, pose: esc ? '' : 'sit' });
    S.mark('beside', bx, bz, face(bx, bz, ax, az), { fy: deck, pose: 'sit' });
    const [hx, hzz] = at(0, -0.35); S.mark('stand', hx, hzz, face(hx, hzz, ax, az), { fy: deck, fixed: true });
    const kit = S.live('kit', 'medkit', kx, deck, kz, 0.8);
    S.spot('house', 0, hz, 5, { fy: g(0, hz), far: 30 }); S.spot('car', 12, hz + 6, 1, { fy: g(12, hz + 6), far: 14 }); S.spot('kit', kx, kz, 0.3, { fy: deck });
    const [qx, qz] = at(0.8, 5.5), [tx, tz] = at(0.8, 4.4);
    S.spot('above', tx, tz, 4.4, { fy: deck, frame: [tx, deck + 4.3, tz, 3.0, 1.8, 0.4] });
    { const [cx, cz] = at(2.6, -6.4); S.cam('shoot', [cx, deck + 1.8, cz], [tx, deck + 3.2, tz], 50); }
    // the boom swings clear of the deck where Hilton stands
    if (esc) S.after(() => { const b = boat.obj.userData.parts.boom; if (b) b.rotation.y = 1.25; });
    S.mark('water', 4, -6, N, { fy: -0.1 }); S.spot('shore', 0, -62, 1, { r: 5 });
    S.layer('legs', () => {
      const [lx, lz] = at(0, -0.2);
      for (let i = 0; i < 6; i++) { const k = i % 3, out = (k - 0.4) * 0.45; S.prop('spiderleg', lx, lz, 0.4 + (i < 3 ? -out : PI + out), undefined, { y: deck + 1.1 + k * 0.1, s: 0.55 + (k % 2) * 0.18, rz: -0.75 + k * 0.3 }); }
      // the thing that holds him, crouched over the bow
      if (esc) spider(S, qx, qz, 0.4 + PI, 0.5, { y: deck + 1.0, v: 0.25, id: 'holder' });
    }, { anim: (v, gr) => { gr.position.y = (1 - v) * -4; }, rate: 0.8 });
    S.layer('lift', () => spider(S, hx, hzz - 6, 0.4, 2.2, { y: 2, v: 0.4 }), rise(25));
    S.onCmd = c => { if (c === 'lift') S.show('legs', false); };
    let lift = 0;
    S.tick((dt, t, cam, fx, G) => {
      lift += ((G?.lift || 0) - lift) * Math.min(1, dt * 0.6);
      const y = lift * 9 + Math.sin(t * 0.8) * 0.04;
      boat.obj.position.y = -0.2 + y; boat.obj.rotation.z = Math.sin(t * 0.6) * 0.015 + lift * 0.1; kit.obj.position.y = deck + y;
      if (S.layers.legs) for (const c of S.layers.legs.group.children) c.position.y = (c.userData.y0 ??= c.position.y) + y + (c === S.things.holder?.obj ? 0 : G?.cast.hilton?.liftY || 0);
      S.carry = y;
    });
    beast(S, () => heron(1.5), -60, 12, -50, E, { tick: (h, dt, t) => { h.obj.position.x = ((t * 6) % 160) - 80; } });
    S.L.boat = true; S.L.amb = 'lake'; S.L.surface = 'wood'; S.L.speed = 1.8; S.shadowR = 14;
    S.cam('open', [14, 4, 16], [0, 3, -10], 45);
  },

  island(S) {
    const g = island(S, false);
    S.start(0, 14, N); S.prop('fieldkit', 2, 15, 0.4, undefined, { y: g(2, 15) });
    S.spot('g1', -110, -640, 165, { fy: 0, far: 150, pad: 90 }); S.spot('g2', -110, -640, 15, { fy: 0, far: 80, pad: 50 }); S.spot('g3', 190, -1150, 175, { fy: 0, far: 200, pad: 110 });
    S.cam('open', [10, 3, 26], [-20, 30, -300], 50); S.cam('aim', [0, 2.5, 10], [150, 130, -800], 50); S.cam('dose', [1.6, 2.2, 17.5], [-20, 25, -300], 50); S.cam('reveal', [4, 1.6, 20], [60, 90, -600], 55);
  },
  island2(S) {
    const g = island(S, true), y = g(0, 18);
    S.k.box('planks', 0xbbbbbb, 0, y - 1, 18, 12, 1.3, 8); S.zone(-6, 14, 6, 22, y + 0.3); S.L.zones.unshift(S.L.zones.pop());
    const Y = y + 0.3;
    S.prop('canopy', -2, 19, 0, undefined, { y: Y, s: 1.2 }); S.prop('trestle', -2, 19.5, 0, undefined, { y: Y });
    S.on('papers', -2.3, Y + 0.76, 19.5); S.on('radio', -1.5, Y + 0.83, 19.6);
    S.k.box('planks', 0x999999, 2.5, Y, 20.5, 2.2, 2.2, 0.1); S.pic('chart', 2.5, Y + 1.5, 20.44, 1.5, PI); S.spot('chart', 2.5, 20.4, 1.5);
    S.prop('telescope', -3, 15.3, PI + 0.2, undefined, { y: Y }); S.prop('telescope', 3.5, 15.5, PI - 0.3, undefined, { y: Y }); S.spot('camera', -3, 15.3, 1.4);
    const gy = g(12, 14); S.prop('dish', 12, 14, PI, undefined, { y: gy - 0.1, s: 1.6 }); S.prop('generator', 14, 17, 0.3, undefined, { y: g(14, 17) - 0.1 }); S.spot('generator', 12, 14, 2, { r: 3 });
    S.prop('fieldkit', 4.5, 18, 1, undefined, { y: Y });
    S.layer('corrode', () => { for (let i = 0; i < 8; i++) S.flat('stain', -5 + i * 1.4, Y, 15.5 + (i * 2.3) % 5, 3, 3, i); S.flat('stain', -2, Y + 0.77, 19.5, 1.6, 0.8); });
    S.start(0, 17, N); S.cam('open', [-14, 5, 8], [4, 2, 18], 45);
  },

  monolith(S) {
    const g = monolithWood(S);
    S.zone(-10, -60, 10, 30);
    monolith(S, 0, -2, -108, 0);
    ribbon(S, 'path', 0x999999, [[0, 40], [3, 10], [-3, -20], [0, -62]], 2.6);
    const off = (x, z) => Math.abs(x - Math.sin(z * 0.1) * 2) < 4.5 || z < -58;
    woods(S, 420, -130, -200, 130, 90, { ground: g, avoid: (x, z) => off(x, z) || (Math.abs(x) < 50 && z < -60), cx: 0, cz: -15, far: 55 });
    undergrowth(S, 400, -30, -60, 30, 40, { avoid: (x) => Math.abs(x) < 1.5, kinds: ['fern', 'fern', 'bush', 'tuft', 'rock'] });
    // stair cut into the face
    S.k.box('matte', 0x050505, 0, 0, -62.4, 3, 4, 0.3);
    for (let i = 0; i < 30; i++) S.k.box('basalt', 0xaaaaaa, 4 + i * 0.6, i * 0.4, -61.6, 0.6, 0.4 + 0.4, 1.8);
    S.start(0, 26, N); S.mark('path', 1, 21, N); S.L.lead = true;
    S.spot('base', 1, -52, 2, { r: 3 }); S.spot('turn', 6, -59.5, 2, { r: 2.5 }); S.L.speed = 1.4; S.L.camDist = 1.3;
    S.cam('open', [-6, 1.2, 10], [0, 60, -100], 60);
  },
  stair(S) {
    S.setMood('rain', { fog: 0.004, fall: 0.003 }); S.rain = 0.7;
    const k = S.k, Y = 60;
    // a ledge and stair along the face of the stone; the drop is to +z
    k.box('carved', 0x9a9a9a, 0, 0, -47.5, 91, 147, 91);
    terrain(S.k, 'forest', 0x6a7a60, 0, 0, 3000, (x, z) => fbm2(x * 0.004, z * 0.004) * 60 * smooth(80, 500, Math.hypot(x, z)), { n: 60, warp: 2 });
    woods(S, 500, -300, 0, 300, 300, { kind: 'pine', s: 1.6, solid: false, far: 0, ground: (x, z) => fbm2(x * 0.004, z * 0.004) * 60 * smooth(80, 500, Math.hypot(x, z)) });
    const step = (x0, x1, y0, y1) => { if (y0 === y1) { k.box('basalt', 0xbbbbbb, (x0 + x1) / 2, y0 - 30, -0.8, x1 - x0, 30, 2.6); S.zone(x0, -2, x1, 0.4, y0); } else { S.stairs('basalt', 0xbbbbbb, -0.8, x0, x1, 2.6, y0, y1, { axis: 'x' }); } };
    step(-20, -12, Y, Y); step(-12, 0, Y, Y + 7); step(0, 10, Y + 7, Y + 7); step(10, 26, Y + 7, Y + 16);
    S.fieldY = Y;
    S.start(-18, -0.8, E); S.mark('above', 4, -1, W);
    S.spot('rock', -14, -2, 1.5); S.spot('glyphs', 2, -2, 1.5); S.spot('sky', 7, 0.4, 1.6, { look: [20, Y + 10, 200] }); S.spot('top', 23, -0.8, 1.5, { r: 2 });
    S.L.surface = 'hard'; S.L.amb = 'rain'; S.L.camDist = 1.1; S.L.camWall = -1.7;
    S.cam('open', [-30, Y + 4, 14], [0, Y + 8, -2], 50);
  },
  summit(S) {
    const rider = S.sceneId === 'rider';
    S.setMood(rider ? 'gloom' : 'rain', { fog: 0.0016, fall: 0.002 }); S.rain = rider ? 0.3 : 0.6;
    const k = S.k;
    k.floor('carved', 0x8a8a8a, 0, 0, 0, 91, 91); k.box('carved', 0x9a9a9a, 0, -147, 0, 91, 147, 91, { skip: 't' });
    const g = (x, z) => -147 + fbm2(x * 0.003, z * 0.003) * 120 * smooth(150, 900, Math.hypot(x, z));
    terrain(S.k, 'forest', 0x5a6a50, 0, 0, 5000, g, { n: 70, warp: 2 });
    woods(S, 700, -500, -500, 500, 500, { kind: 'pine', s: 2, solid: false, far: 0, ground: g, avoid: (x, z) => Math.abs(x) < 55 && Math.abs(z) < 55 });
    S.zone(-14, -44, 14, -18);
    S.prop('canopy', 0, -30); S.prop('trestle', 0, -30.3); S.on('notebook', -0.3, 0.77, -30.2, 0.3, undefined, { rx: -PI / 2 }); S.on('radio', 0.5, 0.83, -30.3); S.prop('fieldkit', 2.6, -29.5, 0.4); S.prop('chair', 0.3, -29.4, PI, 0x3a4a3a);
    S.light(0, 2.2, -30, 0xffd8a0, 6, 0.8, { p: 5 });
    S.spot('table', rider ? 1.5 : -0.3, rider ? -33 : -30.3, rider ? 1.5 : 0.9, rider ? { a: 0.3 } : {});
    S.mark('edge', -3, -42.5, N, { fixed: false });
    if (rider) { S.start(-1, -33.5, E); S.spot('sky', -150, -250, 150, { fy: -147, show: 'rider', far: 200 }); S.layer('rider', () => spire(S, -150, -250, face(-150, -250, 0, -30), 3.2, { y: -147, look: 1 }), rise(200)); S.spot('west', -30, -75, 6, { fy: 0 }); }
    else { S.start(2, -22, N); S.L.notes = ['Millions died here.', 'This is a memorial to a lost war.', 'The carvings are tombstones.']; }
    S.L.surface = 'hard'; S.L.amb = 'wind'; S.L.camDist = 1.3;
    S.cam('open', [30, 8, -70], [0, 0, -30], 50);
  },
  stairfoot(S) {
    const g = monolithWood(S, 'gloom');
    S.zone(-8, -4, 8, 16);
    monolith(S, 0, -2, -50, 0);
    // stair rising along the face toward +x
    for (let i = 0; i < 40; i++) S.k.box('basalt', 0xaaaaaa, 1 + i * 0.5, 0, -3.4, 0.5, 0.2 + i * 0.3, 2.2);
    S.solid(11, -3.4, 20, 2.2);
    woods(S, 200, -80, -2, 80, 100, { ground: g, avoid: (x, z) => Math.abs(x) < 6 && z < 30 });
    undergrowth(S, 150, -20, -2, 20, 30, { kinds: ['fern', 'bush', 'rock'], avoid: x => Math.abs(x) < 2 });
    ribbon(S, 'path', 0x999999, [[0, -2], [1, 10], [-2, 40]], 2.5);
    S.start(0, -1.5, 0); S.mark('above', 9, -3.4, W, { fy: 5 }); S.spot('out', 0, 10, 1.2, { r: 2.5 });
    S.layer('swarm', () => {});
    S.after(() => {
      const f = new Fleet('spiderling', 160, { shadow: false }), R = rng(3), P = Array.from({ length: 160 }, () => [R(), R.range(-1, 1), R.range(1.5, 3)]);
      S.fleets.push(f); S.layers.swarm.group.add(f.mesh); let t0 = null;
      S.ticks.push((dt, t) => { if (!S.layers.swarm.on) return; t0 ??= t; f.begin(); for (const [o, l, s] of P) { const d = Math.max(0, (t - t0) * 3 - o * 8), x = 16 - d; if (x > 1) f.add(x, (x - 1) * 0.6 + 0.2, -3.4 + l, W, 0x808080, s); else f.add(1 + l * (1 - x) * 0.5, 0, -3.4 + (1 - x), l * 0.4, 0x808080, s); } f.end(); });
    });
    S.need.add('spiderling');
  },

  roof(S) {
    S.setMood('reddawn', { az: 180 });
    const k = S.k; S.zone(-10, -8, 10, 8);
    k.floor('gravel', 0x888888, 0, 0, 0, 22, 18); k.box('fac0', 0x8a8078, 0, -24, 0, 22, 24, 18, { skip: 't' });
    for (const [x, z, w, d] of [[0, -9, 22.4, 0.4], [0, 9, 22.4, 0.4], [-11, 0, 0.4, 18], [11, 0, 0.4, 18]]) k.box('concrete', 0x999999, x, 0, z, w, 1, d);
    S.box('brick', 0xaaaaaa, -6, 0, 6, 4, 3, 4, { solid: true }); S.prop('door', -6, 3.98, PI, 0x6a2a2a);
    for (const [x, z] of [[6, 4], [8, 0], [-7, -3]]) { S.box('steel', 0x999999, x, 0, z, 2.4, 1.6, 1.8, { solid: true }); k.cyl('metal', 0x444444, x, 1.6, z, 0.7, 0.1, { n: 16 }); }
    k.rod('steel', 0x888888, [6, 0.8, 4], [6, 0.8, 8], 0.3); k.cyl('steel', 0x777777, 9, 0, 7, 0.08, 8);
    k.floor('asphalt', 0x777777, 0, -24, 0, 2000, 2000);
    skyline(S, 0, 0, 70, 500, 90, { y: -24, h0: 10, h1: 60 });
    const R = rng(2); for (let i = 0; i < 30; i++) S.prop('carlo', R.range(-50, 50), R.range(-60, -20), R() < 0.5 ? 0 : PI, R.pick([0x777777, 0x883333, 0x334466, 0xcccccc]), { y: -24, solid: false });
    const h = S.live('heli', 'heli', 200, 60, -400, -2); let go = false; S.onCmd = (c, a) => { if (a[0] === 'heli') go = true; };
    S.tick((dt, t) => { const P = h.obj.userData.parts; if (P.r0) P.r0.rotation.y = t * 20; if (go) h.obj.position.lerp(new THREE.Vector3(20, 25, -40), dt * 0.15); });
    S.start(-4, 2, face(-4, 2, 1, -7)); S.mark('edge', 1, -7, N);
    S.L.amb = 'wind'; S.cam('open', [8, 3, 6], [-2, 2, -20], 50);
  },

  ojai(S) {
    S.setMood('dawn', { az: 120, el: 10, top: '#4a6a98', hor: '#e8c0a0', fog: 0.002, cloud: 0.2 });
    const g = basin(40, 400, 180, 0.006);
    terrain(S.k, 'drygrass', 0xc8b090, 0, 0, 2400, g, { n: 80, warp: 2 });
    S.zone(-14, -22, 14, 30);
    ribbon(S, 'dirt', 0xc0a888, [[4, 80], [2, 30], [-1, 5], [0, -18]], 3.2);
    house(S, 0, -26, 0, { w: 12, d: 9, wc: 0xb8a890, roof: 0x6a5a50, porch: true, door: 0x0a0a0a });
    woods(S, 90, -120, -120, 120, 120, { kind: 'tree', ground: g, tint: 0xb0b080, avoid: (x, z) => (Math.abs(x) < 6 && z > -20) || (Math.abs(x) < 10 && z < -18 && z > -34) });
    undergrowth(S, 300, -40, -40, 40, 50, { kinds: ['tuft', 'tuft', 'bush', 'rock'], tint: 0xd0c090, avoid: (x, z) => Math.abs(x) < 2.5 || (Math.abs(x) < 7 && z < -19 && z > -31) });
    S.prop('car', 5, 22, PI + 0.2, 0x2a3038); S.prop('van', -9, -14, 0.7, 0x8a7a60); S.prop('barrel', 8, -20); S.prop('lumber', -8, -22, 0.3);
    for (let i = 0; i < 12; i++) if (Math.abs(i - 5.5) > 1.5) S.k.box('planks', 0x999999, -14 + i * 2.5, 0, -10, 0.12, 1.1, 0.12);
    S.k.box('planks', 0x999999, -9.5, 0.8, -10, 9, 0.08, 0.05); S.k.box('planks', 0x999999, 9, 0.8, -10, 9, 0.08, 0.05); S.solid(-9.5, -10, 9, 0.2); S.solid(9, -10, 9, 0.2);
    S.start(2.5, 24, N); S.spot('door', 0, -18.5, 1.4, { r: 2 }); S.L.surface = 'soft'; S.L.amb = 'forest'; S.L.speed = 1.3;
    S.cam('open', [12, 2, 10], [0, 2.5, -26], 45);
  },

  street(S) {
    S.setMood('night', { fog: 0.012, glow: '#ff3020', glowK: 0.15 });
    const k = S.k; k.floor('asphalt', 0x888888, 0, 0, 0, 200, 300);
    S.zone(-7, -40, 7, 30);
    const R = rng(11);
    for (const s of [-1, 1]) {
      k.box('paving', 0x888888, s * 7.5, 0, -5, 3, 0.12, 90);
      for (let z = 40; z > -50; z -= 16) { const h = R.range(12, 30); if (R() < 0.5) { k.box('brick', 0x998888, s * 17, 0, z, 16, h, 15.5); for (let y = 4; y < h - 2; y += 3.5) for (let i = -2; i <= 2; i++) k.panel(R() < 0.15 ? 1.2 : 'glass', 0xc08050, s * 8.98, y, z + i * 3, 1.4, 1.8, -s * E); } else k.box('fac' + R.int(0, 2), 0x707078, s * 17, 0, z, 16, h, 15.5); k.panel('glass', 0x303840, s * 8.97, 0.3, z, 10, 2.6, -s * E); }
      for (let z = 25; z > -45; z -= 18) streetlamp(S, s * 6.3, z + s * 5, -s * E, R() < 0.7);
    }
    k.box('fac1', 0x606068, 0, 0, -75, 120, 40, 20); k.box('fac0', 0x606068, 0, 0, 60, 120, 30, 20);
    S.prop('door', -8.98, 24, E, 0x333333); S.plate('STAGE DOOR', -8.98, 2.6, 24, 1.4, E, { glow: 1.5, wide: 4 });
    for (const [x, z, a, c] of [[-3, 14, 0.3, 0x6a1a1a], [3.5, 4, 2.8, 0x888888], [-2, -8, -0.6, 0x2a3a5a], [3, -20, 1.2, 0x222222], [-4, -28, 0.1, 0xaaaaaa]]) { S.prop('car', x, z, a, c); k.box('satin', c, x + Math.cos(a) * 1.4, 0.4, z - Math.sin(a) * 1.4, 0.9, 0.6, 0.08, { ry: a + 0.9, skip: '' }); }
    S.prop('dumpster', 7.5, 18, E); S.prop('busstop', -7.6, -16, E);
    for (let i = 0; i < 4; i++) spire(S, (i % 2 ? 1 : -1) * (40 + i * 15), -60 - i * 50, i, 1.2 + i * 0.2, { id: i ? undefined : 'watcher' });
    ['civm', 'civf', 'civm2', 'guard', 'exec1', 'tux', 'nurse', 'devlin'].forEach((b, i) => S.extra(b, -4 + (i % 4) * 2.5 + R(), -40 - (i >> 2) * 2.5, 0, 'dazed', { layer: 'crowd' }));
    S.layer('crowd', () => {});
    S.start(-5, 24, N); S.spot('corner', 0, -30, 1.3, { r: 3 }); S.L.amb = 'city'; S.L.speed = 1.5;
    S.cam('open', [4, 1, 28], [-2, 4, -40], 50);
  },

  void(S) {
    S.setMood('void', { el: 14, az: 180, wet: 0.4 });
    S.k.floor('basalt', 0x333333, 0, 0, -30, 600, 600);
    S.zone(-25, -70, 25, 10);
    const R = rng(5), way = [[0, -8], [8, -20], [-6, -34], [6, -48], [0, -62]];
    for (let i = 0; i < 70; i++) {
      const x = R.range(-60, 60), z = R.range(-110, 20), h = R.range(3, 30);
      if (way.some(([a, b]) => Math.hypot(a - x, b - z) < 7) || Math.abs(x) < 4 && z > -12) continue;
      const w = R.range(1, 4); S.k.box('basalt', 0x777777, x, 0, z, w, h, w, { ry: R() * 3, rz: R.range(-0.15, 0.15) }); if (Math.abs(x) < 26) S.solid(x, z, w, w);
      if (i % 6 === 0) { S.k.box(3, 0xff3010, x, h * 0.5, z, w + 0.05, 0.08, w + 0.05, { ry: 0 }); }
    }
    for (let i = 0; i < 30; i++) S.k.box('concrete', 0x555555, R.range(-40, 40), R.range(6, 30), R.range(-90, 0), R.range(1, 4), R.range(0.3, 2), R.range(1, 4), { rx: R() * 3, ry: R() * 3, skip: '' });
    motes(S, -20, 0, -70, 20, 8, 10, 0xff6040, 12, 0.03);
    S.L.paths.follow = way; S.start(0, 4, N); S.L.amb = 'void'; S.L.speed = 1.5; S.L.surface = 'hard';
    S.cam('open', [6, 2, 10], [0, 6, -50], 55);
  },

  suburb(S) {
    S.setMood('ruin', { az: 170 });
    const g = (x, z) => -smooth(-50, -160, z) * 60 + smooth(60, 300, Math.abs(x)) * 30 * fbm2(x * 0.01, z * 0.01);
    terrain(S.k, 'drygrass', 0x8a8070, 0, -200, 3000, g, { n: 100, warp: 2 });
    ribbon(S, 'asphalt', 0x888888, [[0, 80], [0, 0], [0, -50], [10, -120], [30, -250]], 7, g, 0.05);
    S.zone(-12, -52, 12, 30);
    const R = rng(3);
    for (let z = 40; z > -45; z -= 20) for (const s of [-1, 1]) { house(S, s * 17, z, -s * E, { wall: R() < 0.6 ? 'brick' : 'plaster', wc: 0xc8b8a8, two: true, w: 11 }); if (R() < 0.6) S.prop('carlo', s * 5, z + 6, R() * 0.5 + (s > 0 ? PI : 0), R.pick([0x555a60, 0x6a2a2a, 0x999999])); streetlamp(S, s * 4.5, z + 10, -s * E, false); }
    woods(S, 80, -100, -60, 100, 100, { kind: 'dead', ground: g, avoid: x => Math.abs(x) < 26 });
    skyline(S, 0, -600, 150, 600, 60, { y: -62, h0: 20, h1: 90, arc: [PI * 0.6, PI * 1.4] });
    S.layer('reveal', () => { S.prop('sarcophagus', 60, -900, 0.3, undefined, { y: -62, s: 1.3, solid: false }); spire(S, -160, -700, 0.3, 3.5, { y: -62, look: 1, id: 'giant' }); }, rise(300));
    S.start(0, 26, N); S.spot('hill', 0, -48, 1.5, { r: 4 }); S.spot('away', 0, 10, 1.5, { r: 4 }); S.mark('chaser', 0, -52);
    S.L.speed = 1.5; S.L.amb = 'ruin'; S.ash = true; S.L.camDist = 1.3;
    S.cam('open', [5, 2, 34], [0, 4, -50], 50); S.cam('reveal', [3, 4, -44], [-20, 120, -800], 55);
  },

  trek(S) {
    const g = ruinLand(S, { seed: 2, len: 110 });
    // ruined library at the start
    const k = S.k, z0 = 48;
    k.floor('wood', 0x8a7a6a, 0, 0.02, z0, 12, 10);
    // broken walls with tall empty windows
    const R = rng(21), ruin = (x, z, len, alongX, top) => {
      for (let i = 0; i < len; i++) {
        const u = i - len / 2 + 0.5, h = top + Math.sin(i * 0.9 + x) * 1.3 + R.range(-0.5, 0.5), X = x + (alongX ? u : 0), Z = z + (alongX ? 0 : u), w = alongX ? 1 : 0.45, d = alongX ? 0.45 : 1;
        if (i % 3 === 1 && h > 3.4) { k.box('brick', 0x8a7a70, X, 0, Z, w, 1.1, d); if (h > 4.6) k.box('brick', 0x8a7a70, X, 4.2, Z, w, h - 4.2, d, { skip: '' }); }
        else k.box('brick', 0x8a7a70, X, 0, Z, w, h, d);
      }
    };
    ruin(0, z0 + 5, 12, true, 5.5); ruin(-6, z0, 10, false, 6.2); ruin(6, z0 + 2, 6, false, 2.6);
    for (const [x, z, s] of [[-4.5, z0 - 5.5, 0.6], [5.5, z0 - 2, 0.7], [8, z0 + 5, 1.1], [-8, z0 + 6, 1.2]]) S.prop('rubble', x, z, x, undefined, { s, solid: false });
    k.box('walnut', 0x886655, 2.5, 0, z0 - 3.6, 5, 0.35, 0.35, { ry: 0.5 });
    k.box('walnut', 0x886655, -3, 6, z0, 6.4, 0.4, 0.4, { skip: '' }); k.box('planks', 0x777777, -3.5, 6.4, z0 + 2, 5, 0.2, 6, { skip: '' });
    S.solid(0, z0 + 5, 12, 0.4); S.solid(-6, z0, 0.4, 10); S.solid(6, z0 + 2, 0.4, 6);
    for (let i = 0; i < 4; i++) S.prop('bookcase', -5.5, z0 - 2.5 + i * 1.9, E, undefined, i === 2 ? { rx: 1.45, y: 0.2 } : {}); for (let i = 0; i < 3; i++) S.prop('bookcase', 0.5 + i * 1.8, z0 + 4.5, PI + (i - 1) * 0.1);
    const p = S.live('pend', 'pendulum', -1, 0, z0); let sw = 0.15; S.onUse = n => { if (n === 'pendulum') sw = 0.22; };
    S.tick((dt, t) => { p.obj.userData.parts.swing.rotation.z = Math.sin(t * 1.3) * sw; p.obj.rotation.y = t * 0.02; });
    S.spot('pendulum', -1, z0, 1, { r: 2.6 }); S.litter(40, -5, z0 - 4, 5, z0 + 4, 0.02);
    S.prop('sarcophagus', -500, -900, 0.6, undefined, { s: 1.2, solid: false, y: -10 }); S.prop('sarcophagus', 700, -1200, -0.4, undefined, { s: 1.5, solid: false, y: -10 });
    spire(S, 90, -60, -1.2, 1.6, { id: 'watcher', tick: (h, dt, t) => { h.obj.position.z = -20 + Math.sin(t * 0.05) * 60; h.obj.rotation.y = h.watch ? -E : 0.2 + Math.sin(t * 0.3); } });
    spire(S, -220, -300, 0.5, 2.2); spire(S, 300, -500, -0.5, 2.5);
    ribbon(S, 'dirt', 0x998877, [[0, 42], [4, 10], [-4, -20], [0, -60]], 3);
    S.start(2.5, 52, face(2.5, 52, -1, 48)); S.spot('far', -2, -25, 1.5, { r: 4 });
    S.cam('open', [10, 3, 30], [-2, 3, 48], 50);
  },
  trek2(S) {
    ruinLand(S, { seed: 7, len: 80, trees: 40, ground: 'dirt' });
    S.k.floor('asphalt', 0x888888, 0, 0.02, 0, 7, 800);
    S.prop('carlo', 5, -10, 0.4, 0x555555); S.prop('van', -6, -30, 2.5, 0x888070); S.prop('sarcophagus', 400, -800, -0.5, undefined, { s: 1.4, solid: false, y: -10 });
    spire(S, -200, -400, 0.4, 2.4); spire(S, 150, -500, 0, 2);
    S.start(0, 20, N); S.cam('open', [-4, 1.2, 28], [0, 3, -40], 45);
    S.cams = [[[3, 1.6, 16], [0, 1.5, 20], 35], [[-6, 0.8, 26], [0, 4, -20], 45], [[1.2, 1.7, 18.2], [0, 1.65, 20], 30]];
  },

  perimeter(S) {
    const g = forestRoad(S, 'ruin');
    S.zone(-5, -45, 5, 45); S.zone(5, -8, 22, -3);
    const side = (x, z) => x > 0 && x < 60 && Math.abs(z + 5.5) < 4;
    woods(S, 400, -90, -160, 90, 160, { ground: g, avoid: (x, z) => Math.abs(x) < 6.5 || side(x, z), tint: 0xb0a090 });
    undergrowth(S, 300, -20, -60, 30, 60, { avoid: (x, z) => Math.abs(x) < 4.5 || side(x, z), kinds: ['fern', 'bush', 'tuft'] });
    ribbon(S, 'gravel', 0x999999, [[3.5, -5.5], [20, -5.5], [60, -8]], 4);
    S.layer('cover', () => { const R = rng(4); for (let i = 0; i < 6; i++) bush(S.k, R, 6 + i * 0.8, -7.5 + (i % 3) * 2, 1.8); }, { on: true });
    S.layer('side', () => {}, { cb: on => { if (on) S.show('cover', false); } });
    S.start(0, 38, N); S.mark('loopStart', 0, 38, N); S.spot('loopEnd', 0, -40, 1.5, { r: 6 }); S.spot('side', 16, -5.5, 1.5, { r: 3 });
    spire(S, -150, -250, 0.5, 2); S.L.speed = 1.6; S.ash = true;
  },
  perimeter2(S) {
    const g = forestRoad(S, 'ruin');
    S.zone(-6, -20, 6, 20);
    woods(S, 300, -90, -160, 90, 160, { ground: g, avoid: x => Math.abs(x) < 7, tint: 0xb0a090 });
    undergrowth(S, 200, -20, -40, 20, 40, { avoid: x => Math.abs(x) < 4.5, kinds: ['fern', 'bush', 'tuft'] });
    spire(S, -60, -120, 0.4, 1.3); spire(S, 70, -160, -0.4, 1.5); spire(S, 20, -260, 0, 2);
    S.start(0, 6, N, { hold: 'raygun' }); S.mark('far', 0.5, -14, 0, { to: 'near', pace: 2.5 }); S.mark('near', 0.4, -1);
    S.light(0, 4, 2, 0xff9070, 14, 0.8, { p: 20 }); S.ash = true;
    S.cam('open', [3, 1, 10], [0, 3, -20], 45);
  },

  wyeleigh(S) {
    S.setMood('crater');
    const g = basin(70, 400, 60);
    terrain(S.k, 'grass', 0x9aa080, 0, 0, 1600, g, { n: 70, warp: 2 });
    S.zone(-30, -22, 30, 40);
    // main block with a third torn away
    block(S, -8, -32, 30, 16, 11, { style: 2, c: 0xb0aca0 });
    S.k.box('concrete', 0x777777, 12, 0, -34, 10, 4, 12, { taper: 2 }); S.k.box('fac2', 0xa09c90, 9, 0, -36, 5, 8, 8, { rz: -0.12 }); S.solid(12, -34, 10, 12);
    S.k.panel('matte', 0x0a0a0a, 7.02, 0, -27, 4, 3.5, E); S.k.box('matte', 0x0a0a0a, 9, 0, -27.9, 4, 3.2, 0.2);
    for (const [x, z, s] of [[14, -25, 1.6], [18, -30, 2], [11, -22, 0.8], [20, -22, 1]]) S.prop('rubble', x, z, x, undefined, { s });
    smoke(S, 12, 4, -34, { size: 3, rate: 2, col: 0x555555, a: 0.3, life: 8, up: 2 });
    block(S, -45, -10, 16, 24, 8, { style: 1, c: 0x9a9a94 }); block(S, 45, -20, 14, 14, 5, { mat: 'corrugated' });
    ribbon(S, 'asphalt', 0x999999, [[0, 80], [0, 30], [-6, 0], [-8, -24]], 5);
    // pond
    S.k.geo('gloss', 0x1c2c30, new THREE.CircleGeometry(7, 32).rotateX(-PI / 2), 16, 0.04, 8); S.solid(16, 8, 10, 10); S.solid(16, 8, 10, 10, PI / 4);
    undergrowth(S, 60, 7, -1, 25, 17, { kinds: ['tuft', 'rock'], avoid: (x, z) => { const d = Math.hypot(x - 16, z - 8); return d < 6.8 || d > 8.5; } });
    S.prop('parkbench', 7, 8, E); S.spot('bench', 7, 8, 0.8, { r: 2.2 });
    woods(S, 300, -200, -200, 200, 200, { ground: g, avoid: (x, z) => Math.abs(x) < 58 && Math.abs(z) < 55 });
    woods(S, 14, -28, -15, 28, 35, { kind: 'tree', avoid: (x, z) => Math.abs(x + 3) < 8 || Math.hypot(x - 14, z - 8) < 13, seed: 8 });
    undergrowth(S, 200, -35, -22, 35, 45, { kinds: ['tuft', 'bush'], avoid: (x, z) => Math.abs(x + 3) < 6 || Math.hypot(x - 16, z - 8) < 8 });
    fenceRun(S, -60, 46, -5, 46, false); fenceRun(S, 5, 46, 60, 46, false); S.prop('booth', -8, 44, 0, undefined, { solid: false });
    S.prop('carlo', -16, -16, 0.2, 0x445566); S.prop('carlo', -20, -17, -0.1, 0x888888);
    S.start(0, 36, N); S.spot('breach', 9, -21, 1.5, { r: 3 }); S.L.surface = 'soft'; S.L.amb = 'forest'; S.L.speed = 1.5; S.L.camDist = 1.2;
    S.cam('open', [20, 6, 40], [0, 5, -30], 50);
  },

  ossuary(S) {
    stanmoor(S, 'overcast');
    S.zone(-8, -60, 8, 40);
    for (const s of [-1, 1]) {
      S.prop('longbone', s * 18, -10, 0.05 * s, undefined, { solid: false, s: 1.1 });
      S.prop('longbone', s * 40, 20, 0.3 * s, undefined, { solid: false });
      for (let i = 0; i < 9; i++) S.prop('rib', s * 26, 40 - i * 12, s > 0 ? 0 : PI, undefined, { solid: false, s: 1 + (i % 3) * 0.15 });
    }
    S.prop('skull', 0, -110, 0, undefined, { s: 1.8, solid: false });
    block(S, 0, -66, 14, 6, 5, { mat: 'precast', c: 0xaaaaaa }); S.k.panel(1.5, 0xd8e8ff, 0, 0, -62.95, 3, 3); S.plate('CUSTOMS', 0, 4, -62.95, 3, 0, { wide: 4 });
    for (let z = 30; z > -60; z -= 15) for (const s of [-1, 1]) { S.prop('bollard', s * 7, z); }
    base(S, 150, -300, 90, 5);
    S.start(0, 36, N); S.spot('desk', 0, -58, 1.5, { r: 3 }); S.L.speed = 1.7; S.L.camDist = 1.5; S.shadowR = 40;
    S.cam('open', [-5, 1.5, 44], [0, 18, -100], 55);
  },

  stanmoor(S) {
    stanmoor(S, 'gloom'); S.setMood('gloom', { fog: 0.004, glow: '#ff4020', glowK: 0.3 });
    S.k.floor('asphalt', 0x888888, 0, 0.02, -450, 16, 1200);
    for (let z = 50; z > -1000; z -= 10) S.k.floor('matte', 0xc0b080, 0, 0.03, z, 0.2, 4);
    base(S, 40, -900, 16, 9);
    for (let z = 0; z > -950; z -= 40) for (const s of [-1, 1]) { S.k.cyl('steel', 0x666666, s * 9.5, 0, z, 0.15, 9); S.k.box(6, z % 80 ? 0xff3020 : 0xffb070, s * 9, 9, z, 1.2, 0.2, 0.5, { skip: '' }); S.light(s * 8, 8, z, z % 80 ? 0xff3020 : 0xffb070, 22, 1.2, { p: 120 }); }
    for (let i = 0; i < 6; i++) { spider(S, (i % 2 ? 1 : -1) * 60, -150 - i * 140, i, 4, { v: 0.5 }); smoke(S, (i % 2 ? -1 : 1) * 40, 10, -100 - i * 150, { size: 8, rate: 1.5, col: 0x222222, a: 0.5, life: 8, up: 5 }); }
    S.prop('skull', 120, 60, -1, undefined, { s: 2, solid: false });
    if (!S.dry) {
      const R = rng(77);
      for (const s of [-1, 1]) { S.k.floor('matte', 0xb0b0a8, s * 7.4, 0.03, -450, 0.18, 1200); S.k.box('concrete', 0x777777, s * 8.2, 0, -450, 0.4, 0.2, 1200); }
      for (let z = -10; z > -940; z -= R.range(9, 22)) {
        const s = R() < 0.5 ? -1 : 1, r = R();
        if (r < 0.3) for (let i = 0; i < 3; i++) S.k.box('concrete', i === 1 ? 0xa08030 : 0x8a8a88, s * 10.8, 0, z - i * 3.2, 0.7, 0.9, 3, { taper: 0.2, taperZ: 0 });
        else if (r < 0.5) for (let i = 0; i < 4; i++) S.prop('barrel', s * (11 + (i % 2) * 0.7), z - (i >> 1) * 0.7, i, R.pick([0x2a4a6a, 0x7a3a2a, 0x8a7a30]), { solid: false });
        else if (r < 0.65) S.prop('crate', s * 11.2, z, R(), undefined, { solid: false, s: 1.4 });
        else if (r < 0.8) S.prop(R() < 0.5 ? 'carlo' : 'van', s * 11.5, z, R.range(-0.3, 0.3) + (s > 0 ? 0 : PI), R.pick([0x555a60, 0x6a2a2a, 0x2a3a4a]), { solid: false });
      }
      // pipe bridges across the road
      for (let z = -180; z > -900; z -= 230) {
        for (const s of [-1, 1]) S.k.box('steel', 0x55585c, s * 10, 0, z, 0.8, 11, 0.8);
        S.k.box('steel', 0x55585c, 0, 10.4, z, 21, 0.6, 1.6, { skip: '' });
        for (let i = 0; i < 3; i++) S.k.rod(i ? 'steel' : 'rust', [0x8a6a5a, 0x8a8a88, 0x6a7078][i], [-16, 11.4, z - 0.6 + i * 0.6], [16, 11.4, z - 0.6 + i * 0.6], 0.28, 8);
        for (const x of [-4, 4]) S.k.box(5, 0xff3020, x, 10.2, z + 0.8, 1, 0.25, 0.2, { skip: '' });
      }
    }
    fenceRun(S, -100, -960, -10, -960, false); fenceRun(S, 10, -960, 100, -960, false); S.prop('booth', -12, -955, 0, undefined, { solid: false });
    S.zone(-8, -1000, 8, 20); S.L.track = { x: 0, z: 0, a: PI }; S.start(0, 0, N); S.L.amb = 'alarm'; S.shadowR = 30;
    for (const m of ['limo', 'carlo', 'van', 'crate', 'spider']) S.need.add(m);
  },
  stanmoor2(S) {
    stanmoor(S, 'ruin'); S.setMood('ruin', { fog: 0.003, az: 160 });
    S.zone(-20, -70, 20, 40);
    base(S, 60, -200, 26, 4);
    block(S, -32, -60, 20, 30, 16, { mat: 'precast' }); block(S, 32, -60, 20, 30, 20, { mat: 'precast', c: 0x8a8c90 });
    works(S, -22, -60, 30, 16, E, 8, 0.05); works(S, 22, -60, 30, 20, W, 22, 0.05);
    S.plate('8', -20.8, 10, -60, 6, E, { bg: '#222', fg: '#ddd', wide: 1 }); S.plate('22E', 20.8, 12, -60, 9, W, { bg: '#222', fg: '#ddd', wide: 2 });
    S.prop('gantry', 0, -85, 0, undefined, { solid: false });
    S.k.geo('matte', 0x050505, new THREE.CircleGeometry(14, 6).rotateX(-PI / 2), 0, 0.05, -85);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + PI / 6; S.k.box('concrete', 0x888888, Math.cos(a) * 12.6, 0, -85 + Math.sin(a) * 12.6, 14.5, 1, 1, { ry: -a + PI / 2 }); }
    S.light(0, 3, -80, 0xffc040, 30, 1.5, { p: 200 });
    S.prop('skull', -160, -260, 0.6, undefined, { s: 3, solid: false }); for (let i = 0; i < 8; i++) S.prop('rib', -100 - i * 15, -200 - i * 10, 0.6, undefined, { s: 2.5, solid: false });
    S.prop('van', 8, 10, 0.5, 0x777060); S.prop('container', -10, -15, 0.3); S.prop('rubble', 10, -35, 1, undefined, { s: 1.5 }); S.prop('container', 12, -5, 1.4, 0x3a5a7a);
    spire(S, 250, -500, -0.4, 3);
    S.start(0, 36, N); S.spot('shaft', 0, -67, 2, { r: 4 }); S.L.speed = 1.8; S.L.camDist = 1.5; S.ash = true; S.shadowR = 40;
    S.cam('open', [10, 3, 44], [0, 10, -85], 50);
  },

  garden(S) {
    S.setMood('golden', { az: 220, el: 28, bloom: 0.08, exp: 1.0, sat: 1.12 });
    const g = basin(40, 300, 50);
    terrain(S.k, 'grass', 0xa8c090, 0, 0, 1200, g, { n: 60, warp: 2 });
    S.zone(-14, -14, 14, 12);
    house(S, 0, 20, PI, { w: 14, d: 9, two: true, wc: 0xe8dcc0, wall: 'plaster' });
    S.k.floor('paving', 0xbbbbbb, 0, 0.02, 13, 14, 5);
    woods(S, 160, -120, -120, 120, 120, { kind: 'tree', ground: g, avoid: (x, z) => Math.hypot(x, z) < 24 });
    for (let i = 0; i < 40; i++) { const a = i / 40 * PI * 2; if (!S.dry && Math.cos(a) < 0.8) bush(S.k, S.rand, Math.sin(a) * 17, Math.cos(a) * 17, 1.6); }
    tree(S.k, rng(1), -9, -8, 1.8); S.solid(-9, -8, 1, 1);
    S.prop('bbq', 6, -9, -0.6); smoke(S, 6, 1, -9, { size: 0.3, rate: 5, col: 0xcccccc, a: 0.2 });
    S.prop('trestle', 3, -11, 0.2); S.clutter(3, 0.76, -11, 5, 1.4); S.on('tray', 3.3, 0.76, -11);
    S.seat('chairs', -6, -4, 0.9, 'gardenchair', { c: 0x3a6a8a, r: 1.6 }); S.seat('hixseat', -4.6, -5.4, -0.3, 'gardenchair', { c: 0x8a4a3a });
    S.prop('gardenchair', 9, 2, -1.8, 0x6a8a4a); S.prop('gardenchair', 10, 0, -1.4, 0xc0a040);
    // bunting
    for (let i = 0; i < 24; i++) { const t = i / 23, x = -9 + t * 20, z = -8 + t * 6, y = 3.4 - Math.sin(t * PI) * 0.8; S.k.box('matte', [0xc04040, 0xe0c040, 0x4080c0, 0xe8e8e8][i % 4], x, y - 0.3, z, 0.3, 0.3, 0.01, { ry: -0.3, rz: PI, taper: 0.15, skip: '' }); }
    S.k.cyl('planks', 0x999999, 11, 0, -2, 0.06, 3.5);
    const B = ['civm', 'civf', 'civm2', 'ives', 'lee', 'morgan', 'exec1', 'bretton', 'rowland'];
    [[0, -6], [1.2, -6.6], [0.4, -7.6], [5, -3], [6.2, -3.4], [-1, 3], [-2, 2.2], [8, -6], [3, 4]].forEach(([x, z], i) => S.extra(B[i], x, z, face(x, z, [0.5, 0.5, 0.5, 5.6, 5.6, -1.5, -1.5, 6, 0][i], [-6.7, -6.7, -6.7, -3.2, -3.2, 2.6, 2.6, -9, 0][i]), i % 2 ? 'talk' : 'listen', { fixed: true }));
    S.start(2, 8, N); S.mark('near', 0.6, 6.2); S.mark('bbq', 5, -8, -0.8);
    S.onArrive = { chairs: ['hix', 'hixseat'] };
    motes(S, -10, 0.5, -10, 10, 4, 10, 0xffe0a0, 8, 0.02);
    S.L.surface = 'soft'; S.L.amb = 'garden'; S.cam('open', [12, 4, 10], [-2, 1, -6], 50);
  },

  porch(S) {
    S.setMood('dawn', { az: 200, el: 8, fog: 0.008, top: '#3a5078', hor: '#e0b0a0' });
    const g = basin(40, 300, 50);
    terrain(S.k, 'grass', 0x90a0a0, 0, 0, 1200, g, { n: 60, warp: 2 });
    S.zone(-12, -16, 12, 8);
    house(S, 0, 14, PI, { w: 14, d: 9, two: true, wc: 0xe8dcc0, wall: 'plaster', lit: 0.6, porch: true });
    S.light(0.9, 2.2, 8.5, 0xffb070, 8, 1, { p: 10 });
    ribbon(S, 'gravel', 0xaaaaaa, [[0, 8], [2, -5], [4, -30], [10, -80]], 4);
    S.prop('car', 5, -8, PI + 0.3, 0x3a4a5a);
    woods(S, 220, -120, -140, 120, 100, { ground: g, avoid: (x, z) => (Math.abs(x) < 15 && z > -22 && z < 24) || (Math.abs(x - 6) < 6 && z < 0) });
    undergrowth(S, 120, -16, -20, 16, 10, { kinds: ['fern', 'bush', 'tuft'], avoid: x => Math.abs(x - 2) < 5 });
    S.layer('reveal', () => { spire(S, -200, -500, 0.4, 3, { look: 0.5 }); spider(S, 150, -400, -0.3, 12); }, rise(250));
    S.start(0, 6, N); S.mark('car', 3, -7, 0.5, { pose: '' });
    S.L.surface = 'soft'; S.L.amb = 'forest'; S.cam('open', [-6, 1.5, -14], [2, 1.5, 4], 45);
  },

  ideatic(S) {
    S.setMood('ideatic');
    S.zone(-50, -4000, 50, 50); S.start(0, 0, N, { fy: 0 });
    S.L.amb = 'space'; S.need.add('entity'); S.refl = null;
    S.after(() => {
      const R = rng(42), n = Math.round(26000 * Math.max(0.35, S.dens)), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color();
      const gauss = () => (R() + R() + R() - 1.5);
      for (let i = 0; i < n; i++) {
        const arm = i % 2, t = R() ** 0.7, r = 20 + t * 700, a = arm * PI + t * 7 + gauss() * 0.35;
        const free = i % 5 === 0;
        if (free) { pos.set([gauss() * 300, gauss() * 120, 200 - R() * 3200], i * 3); c.setHSL(R() < 0.5 ? 0.1 : 0.6, 0.6, 0.7); }
        else { pos.set([Math.cos(a) * r + gauss() * 30, -160 + gauss() * 18 * (1.2 - t), -900 + Math.sin(a) * r + gauss() * 30], i * 3); c.setHSL(arm ? 0.08 + R() * 0.06 : 0.58 + R() * 0.15, 0.7, 0.55 + (1 - t) * 0.3); }
        col.set([c.r, c.g, c.b], i * 3);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, uniforms: { uS: { value: S.R.h * 1.6 }, uT: { value: 0 } },
        vertexShader: 'uniform float uS, uT; varying vec3 vC; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uS * 2.5 / -mv.z, 1.5, 40.); vC = color * (.7 + .3 * sin(uT * 2. + position.x)); }',
        fragmentShader: 'varying vec3 vC; void main(){ float r = max(0., 1. - length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(vC * r * r * 1.6, 1.); }' });
      const pts = new THREE.Points(g, m); pts.frustumCulled = false; S.add(pts);
      // threads of relationship
      const L = []; for (let i = 0; i < n / 12; i++) { const a = (R() * n | 0) * 3, b = a + 6; if (b + 2 < pos.length && Math.hypot(pos[a] - pos[b], pos[a + 2] - pos[b + 2]) < 80) L.push(pos[a], pos[a + 1], pos[a + 2], pos[b], pos[b + 1], pos[b + 2]); }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
      const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x806040, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); lines.frustumCulled = false; S.add(lines);
      const ent = model('entity', 0x808080, { own: true, shadow: false }); S.add(ent); ent.visible = false; let ev = 0;
      S.ticks.push((dt, t, cam, fx, G) => {
        m.uniforms.uT.value = t;
        fx?.sprite(0, -160, -900, 160, 0xffc080, 0.8); fx?.sprite(0, -160, -900, 40, 0xffffff, 2);
        const on = G && (G.shown.has('entity') || G.flown > 300), burn = G?.burn || 0;
        ev += ((on ? 1 : 0) - ev) * Math.min(1, dt);
        S.entK = (S.entK ?? 0) + ((on ? 1 - burn * 0.98 : 0) * ev - (S.entK ?? 0)) * Math.min(1, dt * 2);
        if (burn >= 1 && S.entK < 0.05) S.entK = 0;
        ent.visible = S.entK > 0.02;
        if (ent.visible) {
          const p = G.p; ent.position.set(p.x * 0.5, 60 + p.y * 0.5, p.z - 320); ent.scale.setScalar(14 * S.entK); ent.rotation.z = t * 0.1; ent.rotation.x = 0.15;
          const u = ent.userData.mat.userData.u.uGlow.value; u.x = 4 + burn * 6; u.w = 3; u.y = burn * 0.3;
          fx?.sprite(ent.position.x, ent.position.y, ent.position.z + 5, 60 * S.entK, burn > 0.5 ? 0x60ff80 : 0xff3010, 1.5);
        }
      });
    });
    S.cam('open', [30, 20, 60], [0, -60, -400], 60);
  },

  blackriver(S) {
    S.setMood('golden', { az: 250, el: 24, fog: 0.00018, fall: 0.001, rays: 0.25 });
    const g = (x, z) => smooth(500, 2500, Math.hypot(x, z)) * 400 * fbm2(x * 0.0012, z * 0.0012) + fbm2(x * 0.01, z * 0.01) * 6 * smooth(150, 300, Math.hypot(x + 250, z - 150));
    terrain(S.k, 'grass', 0x9aa880, 0, 0, 9000, g, { n: 110, warp: 1.8, tile: 8 });
    S.L.scale = 30; S.L.speed = 1;
    S.zone(-450, -500, 450, 400, 0, 0, 'z', { fn: g });
    // Black River compound, toy-sized from up here
    S.k.floor('hangar', 0x999999, -250, 0.3, 150, 260, 200);
    const R = rng(6); for (let i = 0; i < 16; i++) block(S, -360 + (i % 4) * 65, 80 + (i >> 2) * 45, R.range(25, 45), R.range(20, 30), R.range(8, 20), { y: 0, solid: false, style: i % 3 });
    S.k.cyl('concrete', 0xaaaaaa, -250, 0, 150, 8, 70); S.k.ball('satin', 0xdddddd, -160, 0, 220, 18, { half: true });
    ribbon(S, 'asphalt', 0x999999, [[-120, 150], [200, 200], [800, 400], [2000, 300]], 10, g, 0.6);
    ribbon(S, 'gloss', 0x1a2a30, [[-1500, -300], [-500, -200], [0, -350], [600, -250], [1600, -500]], 40, g, 0.8);
    if (!S.dry) { S.k.far = true; for (let i = 0; i < 2500 * S.dens; i++) { const x = R.range(-1500, 1500), z = R.range(-1500, 1200); if (fbm2(x * 0.004, z * 0.004) < 0.5 || (Math.abs(x + 250) < 150 && Math.abs(z - 150) < 120)) continue; pine(S.k, R, x, z, R.range(1.2, 2), g(x, z)); } S.k.far = false; }
    S.start(150, 250, face(150, 250, 0, -200));
    spider(S, 0, -200, 0.3, 5, { id: 'prey', y: g(0, -200), v: 0.5 });
    S.spot('prey', 0, -200, 30, { r: 4.5 });
    S.spot('sky', -600, -2500, 300, { fy: 0 });
    for (const [x, z, s] of [[-700, -2600, 5], [-350, -2800, 3], [-1000, -2900, 2.6]]) walker(S, x, z, 0.3, s, { y: g(x, z) - 20, c: 0x6e6a62 });
    S.L.amb = 'wind'; S.L.surface = 'none'; S.shadowR = 300; S.refl = null; S.castShadow = false;
    S.cam('open', [500, 120, 500], [0, 150, -100], 50);
  },
};
