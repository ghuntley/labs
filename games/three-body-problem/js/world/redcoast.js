// Radar Peak and the rooms of Red Coast Base.
import { PI, N, E, W, face, THREE, win, wallPane, entry, hung, item, frame, outside, motes, smooth, terrain, fbm2, woods, undergrowth, ribbon, boulder, rail, fenceRun, flock, cloudSea, peaks, hut, block, shader, fxMesh, ADD } from './common.js';

const WARM = 0xffc890, GREEN = 0x50ff80;
const base = { wall: 'concrete', wc: 0x9a9c94, floor: 'floor', fc: 0x7a7c78, ceil: 'concrete', cc: 0x5a5c58, trim: null, dado: 0x4a5a50, dadoM: 'plaster', dadoC: 0x7a8a80 };
const reels = (S, list) => S.tick((dt, t) => list.forEach((m, i) => { const P = m.obj.userData.parts, v = Math.sin(t * 0.7 + i * 2) > -0.3 ? 3 : 0; P.reell.rotation.z -= dt * v; P.reelr.rotation.z -= dt * v * 1.3; }));

function monitor(S, night) {
  S.setMood(night ? 'dark' : 'dim', { fog: 0.018, sun: '#90b0a0', exp: night ? 1.9 : 1.6 }); S.style('works', 0.4);
  const r = S.room(12, 10, 3.6, base);
  for (let i = 0; i < 4; i++) { const x = -3.6 + i * 2.4; S.prop('rcconsole', x, -4.3); S.prop('chair', x, -3.3, PI + (i - 1.5) * 0.2, 0x3a4a40, { solid: false }); S.light(x - 0.3, 1.4, -3.6, GREEN, 4, 0.8, { p: 4 }); }
  S.wallPic(r, 'n', 6, 2.6, 'scope', 3, { frame: 0x222222 }); S.wallPic(r, 'n', 2.6, 2.6, 'term', 2, { frame: 0x222222 }); S.wallPic(r, 'n', 9.4, 2.6, 'stars', 1.4, { frame: 0x222222 });
  frame(S, 'tune', 0, 2.6, -4.9, 1.5, 0.94);
  const M = []; for (let i = 0; i < 5; i++) M.push(S.live('mf' + i, 'mainframe', -5.6, 0, -2.5 + i, E)); for (const m of M) S.solid(m.x, m.z, 0.7, 0.9);
  reels(S, M);
  for (let i = 0; i < 3; i++) S.against(r, 'e', 1.5 + i * 1.1, 'radiocab');
  S.prop('dewar', 5.2, 1.2, PI); S.prop('dewar', 5.2, 2.2, PI); S.prop('teletype', 3, 0.5, -0.6);
  S.prop('wooddesk', -1.5, 1.2, 0); S.on('desklamp', -2, 0.785, 1.0, 0.5); S.light(-1.9, 1.5, 1.2, WARM, 5, 1, { p: 6 });
  S.pipes(-6, 3.3, -4.8, 6, -4.8); S.lamp(-2.5, 3.6, 0, 0xc8e0d8, { r: 8, p: night ? 3 : 9, i: night ? 0.4 : 1 }); S.lamp(2.5, 3.6, 0, 0xc8e0d8, { r: 8, p: night ? 3 : 9, i: night ? 0.4 : 1 });
  entry(S, r, 's', 9, { c: 0x4a5a50, to: 0 });
  if (night) {
    S.spot('decoder', 1.2, -4.1, 1.3); S.spot('hide', -5.2, -0.5, 1.4); item(S, 'wipe', 'book', -1.4, 0.785, 1.25, 0.3, 0x6a2a24); S.spot('buffer', 3, 0.5, 1.1);
    S.start(-0.8, -2.4, N);
  } else {
    item(S, 'log', 'book', -1.4, 0.785, 1.25, 0.3, 0x6a2a24); hung(S, r, 's', 4, 1.7, 'chart', 1.6, 'sched'); S.spot('dish2', 3.6, -4.1, 1.3);
    S.extra('soldier67', -3.6, -3.55, N, 'sit'); S.extra('corpsf', 1.2, -3.55, N, 'sit');
    S.start(1, 3.2, N); S.mark('a', 0.2, 1.4); S.mark('b', 1.8, 1.6);
  }
  S.cam('open', [4.8, 2.8, 4.2], [-1, 1.2, -2.5], 50); S.L.amb = 'hum';
}

function transmit(S, dawn) {
  S.setMood(dawn ? 'dawn' : 'sunset', { az: 180, el: dawn ? 6 : 7, inside: 1, fog: 0.0015, fall: 0.004, field: 2.5, fieldH: 6, amb: 0.7, exp: 1.25, disc: 0, sunK: 1.6 });
  S.suns = [[dawn ? 5 : 8, 0, 2.2, dawn ? '#ffb080' : '#ff7a40']]; S.skyAz = 180; S.style('works', 0.4);
  const r = S.room(12, 9, 4, { ...base, holes: { n: [win(6, 9, 1.7, 3.6)] } });
  for (let i = 0; i < 4; i++) { const x = -3.6 + i * 2.4; S.prop('rcconsole', x, -3.8); S.light(x, 1.4, -3.1, GREEN, 4, 0.7, { p: 3 }); if (i !== 2) S.prop('chair', x, -2.8, PI, 0x3a4a40, { solid: false }); }
  S.prop('redkey', 1.2, -2.6); S.spot('press', 1.2, -2.6, 1.0);
  // the view from the window
  if (!S.dry) {
    const g = (x, z) => -30 - smooth(-20, -200, z) * 150 + fbm2(x * 0.004, z * 0.004) * 160 * smooth(-150, -900, z);
    terrain(S.k, 'forest', 0x6a7a60, 0, -600, 4000, g, { n: 60, warp: 1.6 });
    S.prop('bigdish', 95, -110, 2.8, undefined, { y: -14, solid: false, s: 1.2 }); S.k.box('concrete', 0x777777, 95, -50, -110, 30, 36, 30);
  }
  frame(S, 'sun', 0, 2.6, -4.4, 3.4, 0.75, PI, { sky: true });
  S.cam('track', [0, 2.2, -0.5], [0, 2.75, -4.4], 40);
  for (let i = 0; i < 4; i++) S.against(r, 'w', 3 + i * 1.1, 'radiocab');
  const M = [0, 1, 2].map(i => S.live('mf' + i, 'mainframe', 5.6, 0, -1 + i, W)); S.solid(5.6, 0, 0.7, 3); reels(S, M);
  S.wallPic(r, 's', 3, 2, 'schem', 2.6, { frame: 0x333333 }); S.wallPlate(r, 's', 9, 2.8, 'TRANSMISSION CONTROL', 3, { bg: '#7a1410', fg: '#f0e0c0', wide: 8 });
  S.lamp(0, 4, 1, 0xffe0c0, { r: 9, p: 10 }); S.lamp(-4, 4, 1, 0xffe0c0, { r: 6, p: 6, i: 0.6 }); S.lamp(4, 4, 1, 0xffe0c0, { r: 6, p: 6, i: 0.6 });
  const A = S.light(0, 3, 0, 0xff2010, 10, 0, { p: 20 }); let alarm = 0; S.onCmd = (c, a) => { if (a[0] === 'transmit') alarm = 1; }; S.tick((dt, t) => { if (alarm) A.k = 1 + Math.sin(t * 6) * 0.6; });
  entry(S, r, 's', 6.5, { c: 0x4a5a50, name: 'c', to: 3.5, side: 0.5 });
  if (dawn) { S.seat('g2', -3.6, -2.8, PI, null); S.L.cast.guard2 = 'g2'; S.extra('soldier67', 3.6, -3.05, N, 'sit', { slump: true }); S.start(1.2, -1.85, N, { fixed: true }); S.cam('press', [-0.9, 1.8, -2.9], [1.2, 1.3, -2.15], 45); }
  else {
    S.spot('power', -5.6, 0.7, 1.4); S.spot('freq', -1.2, -3.6, 1.3); S.spot('target', 3.6, -3.6, 1.3);
    S.extra('soldier67', -3.6, -3.05, N, 'sit'); S.start(0, 1.8, N); S.mark('a', -1.2, 0.2); S.mark('b', 1.3, 0.3);
  }
  S.cam('open', [4.5, 3, 3.8], [-1, 1.6, -3], 52); S.L.amb = 'hum';
}

// The summit of Radar Peak. The cliff falls away to the north.
function peak(S, { cliff = -40, ruins = false, slope = false } = {}) {
  const edge = x => cliff + Math.sin(x * 0.08) * 3 + fbm2(x * 0.05, 3) * 6;
  const g = (x, z) => {
    const d = Math.max(edge(x) - z, Math.abs(x) - 70, z - 90);
    const ramp = slope ? -smooth(20, 60, z) * 14 : 0;
    if (d <= 0) return ramp + smooth(30, 60, Math.hypot(x, z - 10)) * fbm2(x * 0.05, z * 0.05) * 3 * (slope ? 0 : 1);
    const below = -260 + fbm2(x * 0.003 + 9, z * 0.003) * 220 * smooth(150, 1200, d);
    return ramp + below * smooth(0, 45, d) + (fbm2(x * 0.1, z * 0.1) - 0.5) * 12 * smooth(0, 10, d) * (1 - smooth(40, 80, d));
  };
  terrain(S.k, ruins ? 'grass' : 'dirt', ruins ? 0x9aa880 : 0xa09890, 0, 0, 5000, g, { n: 150, warp: 2.4, tint: (c, x, y, z) => { if (y < -150) c.set(0x5a7a50); else if (y < -20) c.set(0x8a8078); } });
  woods(S, 900, -700, -800, 700, 300, { kind: 'pine', s: 2.2, solid: false, far: 0, ground: g, avoid: (x, z) => g(x, z) > -120, tint: 0x9aa890 });
  peaks(S, 1800, 22, 420, { y: -300, c: 0x6a7080, arc: [PI * 0.5, PI * 1.5] });
  S.L.amb = 'wind'; S.L.surface = 'soft'; S.L.camDist = 1.2;
  return { g, edge };
}
function dishAt(S, x, z, a = 0, s = 1.3, tilt = 0) {
  const D = S.live('dish', 'bigdish', x, 0, z, a, undefined, s); S.solid(x, z, 18 * s, 18 * s);
  D.dir = new THREE.Vector3(0, Math.cos(0.698 + tilt), Math.sin(0.698 + tilt)).applyAxisAngle(new THREE.Vector3(0, 1, 0), a); D.top = new THREE.Vector3(x, 21 * s, z);
  S.after(() => { D.obj.userData.parts.dish.rotation.x = tilt; });
  return D;
}
function barracks(S, x, z, a, lit = 0.5) { hut(S, x, z, a, { w: 16, d: 7, h: 3.6, wall: 'concrete', wc: 0x9a9a90, rc: 0x5a6058, lit, rh: 1.6, door: 0x3a4a40 }); }

export const REDCOAST = {
  monitor: S => monitor(S, false),
  monitornight: S => monitor(S, true),
  transmit: S => transmit(S, false),
  transmitdawn: S => transmit(S, true),
  rcoffice(S) {
    const late = S.sceneId === 'leioffice';
    S.setMood(late ? 'dim' : 'warm', late ? { sun: '#c0b0a0' } : { sunK: 1.1 }); S.style('office', 0.4);
    const r = S.room(8, 7, 3.2, { wall: 'oldplaster', wc: 0xc8c4b0, floor: 'planks', fc: 0xdddddd, ceil: 'plaster', cc: 0x999999, dado: 0x4a6a5a, dadoM: 'plaster', dadoC: 0x7a9a88 });
    wallPane(S, r, 'n', 6, 1.1, 2, 1.5, late ? 0x30406a : 0xe0a070, 0.8, 0, 0.8);
    S.prop('wooddesk', -0.5, -1.6); S.on('rotary', -0.95, 0.785, -1.7); S.on('desklamp', 0, 0.785, -1.8, -0.4); S.on('papers', -0.5, 0.785, -1.55); S.on('mug', -0.1, 0.785, -1.45);
    S.light(0, 1.5, -1.6, WARM, 5, 1, { p: 6 });
    S.wallPic(r, 'n', 2.5, 1.9, 'oldmap', 2.4, { frame: 0x4a3020 }); S.wallPic(r, 'w', 3, 1.8, 'schem', 2, { frame: 0x333333 });
    for (let i = 0; i < 4; i++) S.against(r, 'e', 1 + i * 0.5, 'cabinet'); S.against(r, 'e', 4.5, 'oldshelf');
    S.prop('woodchair', -0.5, -2.4, 0, undefined, { solid: false });
    S.bulb(0, 3.2, 0, WARM, { drop: 0.6, r: 8, p: 9 }); entry(S, r, 's', 6, { to: 0 });
    if (late) { S.seat('a', -0.5, -2.4, 0, null); S.start(2, 2.8, N); S.spot('front', -0.5, -0.3, 1.4, { r: 0.9, a: N }); }
    else { S.mark('a', -1.4, -0.6); S.mark('b', 0.8, -0.7); S.start(0, 1.3, N); S.extra('soldier67', -2.8, -1.5, 1.2, 'guard'); S.extra('cmdr', 2.4, -1.8, -1, 'crossed'); S.extra('soldier67', 2.6, 0.4, -1.4, 'idle'); }
    S.cam('open', [-3.2, 2.4, 3], [0.3, 1.2, -1], 50); S.L.surface = 'wood';
  },
  rcarchive(S) {
    S.setMood('dim', { fog: 0.02, sun: '#c8c0a8' }); S.style('works', 0.45);
    const r = S.room(10, 12, 3.6, base);
    for (const z of [-1, 2.5]) { S.prop('archive', -3.2, z, E); S.prop('archive', 3.2, z, W); }
    for (let i = 0; i < 6; i++) S.against(r, 'w', 1 + i * 0.5, 'cabinet');
    S.prop('woodtable', 0, -2.2); S.on('desklamp', 0.5, 0.775, -2.4, -0.5); S.light(0.4, 1.5, -2.2, WARM, 6, 1.3, { p: 8 });
    item(S, 'f1', 'folder', -0.3, 0.78, -2.1, 0.2); item(S, 'f2', 'folder', -2.7, 1.315, 2.4, E); item(S, 'f3', 'folder', 2.7, 1.315, -1, W);
    S.wallPic(r, 'n', 5, 2, 'term', 3.4, { frame: 0x222222 }); frame(S, 'proj', 0, 2, -5.9, 1.6, 1.2); S.light(0, 2, -5, GREEN, 6, 0.8, { p: 6 });
    S.prop('teletype', 2.6, -5.3); S.prop('mainframe', 3.8, -5.5);
    S.lamp(0, 3.6, 2, 0xffe0b8, { r: 8, p: 9 }); motes(S, -3, 0.5, -5, 3, 3, 5);
    entry(S, r, 's', 5, { c: 0x4a5a50, to: 0 }); S.start(0.5, 4.5, N); S.mark('a', -1.2, -1.2);
    S.cam('open', [1.5, 2.8, 5.5], [0, 1.2, -3], 50);
  },
  rclibrary(S) {
    S.setMood('office', { az: 250, el: 25, sun: '#ffe0b8' }); S.style('study', 0.35);
    const r = S.room(10, 9, 3.4, { wall: 'oldplaster', wc: 0xc8c0a8, floor: 'planks', fc: 0xdddddd, ceil: 'plaster', cc: 0x999999, holes: { w: [win(2.5, 2, 1, 2.8), win(6.5, 2, 1, 2.8)] } });
    outside(S, { y: -2, avoid: x => x > -12, kind: 'pine', mat: 'needles', c: 0x888888 }); S.daylight(-4, 2, -2, 0xffe8c8, 8, 1); S.daylight(-4, 2, 2, 0xffe8c8, 8, 1);
    for (let i = 0; i < 6; i++) S.against(r, 'e', 0.8 + i * 1.3, 'bookcase'); for (let i = 0; i < 4; i++) S.against(r, 's', 1 + i * 1.3, 'bookcase');
    S.prop('woodtable', -2, -1); S.prop('woodtable', 1.5, 1.5, E); S.prop('woodtable', 2, -1.8);
    for (const [x, z] of [[-2, -0.3], [0.8, 1.5], [2, -1.1]]) S.prop('woodchair', x, z, x === 0.8 ? E : N, undefined, { solid: false });
    item(S, 'journal', 'book', -2.2, 0.775, -1, 0.3, 0x24406a); item(S, 'diary', 'book', 1.5, 0.775, 1.4, 1.2, 0x6a2a24); item(S, 'ephem', 'books', 1.8, 0.775, -1.8, 0.2);
    S.on('papers', -1.6, 0.775, -1.1); S.on('books', 1.5, 0.775, 1.9, 1); S.on('mug', 2.4, 0.775, -1.7);
    S.wallPic(r, 'n', 5, 1.8, 'chalk2', 4, { frame: 0x5a3a20 }); frame(S, 'proj', 0, 1.8, -4.4, 1.8, 1.05);
    S.wallPic(r, 'n', 1.5, 1.8, 'chart', 1.6); S.wallPic(r, 'n', 8.5, 1.8, 'stars', 1.3, { frame: 0x333333 });
    S.bulb(-2, 3.4, -1, WARM, { r: 7, p: 6 }); S.bulb(2, 3.4, 0, WARM, { r: 7, p: 6 }); motes(S, -4.5, 0.5, -3, 0, 2.8, 3);
    S.door(r, 's', 8); S.start(2.8, 3.4, N); S.cam('open', [4, 2.6, 3.8], [-1, 1.2, -2], 50); S.L.surface = 'wood';
  },

  peak(S) {
    S.setMood('dusk', { az: 200, el: 8, fog: 0.0012, fall: 0.003, stars: 1.2, sunK: 1.4, exp: 1.4 });
    const { g } = peak(S, { cliff: -75 });
    S.zone(-16, -22, 16, 26);
    S.k.floor('concrete', 0x8a8a88, 0, 0.02, 16, 22, 18); S.flat('helipad', -6, 0.02, 18, 12);
    const H = S.live('heli', 'heli', -9, 0, 20, 0.6, 0x4a5238); S.solid(-9, 20, 3, 10, 0.6); S.tick((dt, t) => { const P = H.obj.userData.parts; if (P.r0) P.r0.rotation.y = t * 2; });
    const D = dishAt(S, 6, -52, 1.75, 1.4, 0.05);
    S.spot('dish', 6, -52, 32, { fy: 0, far: 34 });
    fenceRun(S, -30, -8, -3, -8); fenceRun(S, 3, -8, 30, -8);
    for (const s of [-1, 1]) { S.box('concrete', 0x999999, s * 3.2, 0, -8, 0.8, 4, 0.8, { solid: true }); S.k.ball(4, 0xff3020, s * 3.2, 4.2, -8, 0.15); S.extra('soldier67', s * 4.4, -7, 0, 'guard'); }
    S.plate('RED COAST', 0, 4.3, -8, 5, 0, { bg: '#7a1410', fg: '#f0e0c0', wide: 6 }); S.k.box('metal', 0x444444, 0, 3.9, -8.05, 6.4, 0.9, 0.1, { skip: '' });
    S.prop('watchtower', -14, -12, 0.3); S.prop('watchtower', 18, -14, -0.3, undefined, { solid: false });
    barracks(S, -22, -26, 0.5); barracks(S, 26, 4, -E);
    // control bunker
    block(S, 13, -30, 10, 7, 5, { mat: 'concrete', c: 0x8a8a84, solid: false }); S.k.panel(1.6, 0xffc080, 13, 2.6, -26.45, 7, 1.2); S.light(13, 3, -24, WARM, 12, 1, { p: 20 });
    S.spot('control', 13, -26.5, 3, { fy: 0, far: 7 });
    for (const [x, z] of [[-6, 4], [8, -4], [-8, -18]]) { S.k.cyl('metal', 0x444444, x, 0, z, 0.1, 6); S.k.box(4, 0xffd8a0, x, 6, z, 0.6, 0.2, 0.4, { skip: '' }); S.light(x, 5.5, z, 0xffc890, 14, 1.2, { p: 40 }); S.solid(x, z, 0.3, 0.3); }
    S.prop('lorry', 11, 12, 2.8); S.prop('crate', 8, 16, 0.3); S.prop('barrel', 9, 17.5, 0, 0x4a5238);
    ribbon(S, 'gravel', 0x999999, [[0, 8], [0, -8], [2, -30]], 5);
    undergrowth(S, 200, -50, -60, 50, 50, { kinds: ['tuft', 'rock', 'bush'], ground: g, avoid: (x, z) => Math.abs(x) < 13 && z > -25 });
    // the transmission
    S.layer('beam', () => {}, { rate: 0.8 });
    const { dir, top } = D;
    const c = top.clone().addScaledVector(dir, 150), b = top.clone().addScaledVector(dir, 62);
    S.spot('cloud', c.x, c.z, c.y, { fy: 0, far: 70, pad: 45 }); S.spot('birds', b.x, b.z, b.y, { fy: 0, far: 30, pad: 70 });
    const e = top.clone().addScaledVector(dir, 900);
    // a thin cloud lit from within where the beam passes through it
    S.after(() => {
      const m = shader(S, `uniform float uK;
        float f(vec2 p){ return texture2D(tC, p * .22 + uTime * .004, 2.).r * .7 + texture2D(tC, p * .6 - uTime * .006, 2.).g * .3; }
        void main(){ vec2 p = vU * 2. - 1.; float r = length(p), n = f(p * vec2(1.5, 1.));
        float body = smoothstep(.3, .9, n + (1. - r) * .35 - .1) * smoothstep(1., .2, r);
        float lit = exp(-r * 2.5) * (.9 + .1 * sin(uTime * 3.));
        gl_FragColor = vec4(mix(vec3(.12, .3, 1.), vec3(.55, .75, 1.), lit) * body * (.08 + lit * 1.1) * uK, 1.); }`, { uK: { value: 0 } }, { ...ADD, side: THREE.DoubleSide });
      const o = S.add(fxMesh(new THREE.PlaneGeometry(260, 150), m)); o.position.copy(c); o.lookAt(c.x - 30, c.y - 90, c.z + 160);
      S.ticks.push(() => { m.uniforms.uK.value = S.lv('beam'); o.visible = S.lv('beam') > 0.01; });
    });
    S.tick((dt, t, cam, fx) => {
      const v = S.lv('beam'); if (!fx || v <= 0) return;
      fx.beam(top.x, top.y, top.z, e.x, e.y, e.z, 14, 0x4080ff, 0.12 * v, 2); fx.beam(top.x, top.y, top.z, e.x, e.y, e.z, 5, 0x80b0ff, 0.15 * v, 2);
      for (let i = 0; i < 6; i++) { const u = (t * 0.5 + i / 6) % 1, d = 20 + u * 300; fx.sprite(top.x + dir.x * d, top.y + dir.y * d, top.z + dir.z * d, 10 + u * 30, 0x6090ff, 0.25 * v * (1 - u)); }
      fx.sprite(c.x, c.y, c.z, 60, 0x4080ff, 0.3 * v);
      fx.sprite(top.x, top.y, top.z, 25, 0x6090ff, 0.6 * v);
    });
    flock(S, 40, b.x, b.y, b.z, { r: 16, s: 4, speed: 0.4, fall: (q, t) => (S.lv('beam') > 0.5 && q < 0.4 ? ((t * 0.25 + q * 7) % 1) * 90 : 0) });
    S.start(-3, 14, face(-3, 14, -1.5, 11.5)); S.mark('a', -1.5, 11.5); S.mark('b', -4, 11); S.L.arrive = { gate: [['yang', 'gate2']] }; S.mark('gate2', 1.5, -12.5); S.mark('exitFor', 0, -20, N);
    S.spot('gate', 0, -11, 1.5, { r: 2.5, a: N }); S.cam('aim', [30, 34, 130], [c.x, c.y, c.z], 60); S.cam('beam', [20, 22, 110], [50, 75, -55], 55);
    S.cam('open', [3, 2.5, 30], [3, 22, -50], 55); S.L.speed = 1.3;
  },
  peakdawn(S) {
    S.setMood('dawn', { az: 160, el: 5, fog: 0.0018, fall: 0.003, sunK: 1.8 });
    const { g } = peak(S, { cliff: -60 });
    S.zone(-10, -22, 10, 22);
    dishAt(S, -22, -42, 2.6, 1.4, -0.6);
    cloudSea(S, -90, { lit: 0xe0c0c0, dark: 0x505a78, cover: 0.35 });
    barracks(S, -20, 14, E, 0.2);
    block(S, 4, -28, 12, 8, 5, { mat: 'concrete', c: 0x8a8a84 }); S.prop('door', 4, -23.95, 0, 0x3a4a40); S.plate('TRANSMISSION', 4, 3, -23.98, 3, 0, { bg: '#7a1410', fg: '#f0e0c0', wide: 6 });
    S.k.box(3, 0xffc080, 4, 2.5, -23.8, 0.4, 0.15, 0.3, { skip: '' }); S.light(4, 2.6, -22.5, WARM, 8, 1, { p: 12 });
    ribbon(S, 'gravel', 0x999999, [[-6, 20], [-2, 5], [3, -10], [4, -23]], 3);
    undergrowth(S, 300, -40, -50, 40, 40, { kinds: ['tuft', 'tuft', 'rock', 'bush'], ground: g, avoid: (x, z) => Math.abs(x - (4 - (z + 23) * 0.23)) < 2.5 });
    S.prop('watchtower', 20, -10, 0, undefined, { solid: false }); S.extra('soldier67', 8, -22, -0.3, 'dazed');
    S.start(-6, 18, face(-6, 18, 4, -22)); S.spot('door', 4, -22.5, 1.4, { r: 2 }); S.L.speed = 1.2;
    S.cam('open', [8, 1.5, 24], [-10, 18, -40], 55);
  },
  cliff(S) {
    S.setMood('day', { az: 120, el: 35, fog: 0.0008, fall: 0.003 });
    const { g, edge } = peak(S, { cliff: -8 });
    S.zone(-12, -4, 12, 14);
    dishAt(S, 30, 30, -2.4, 1.3, 0);
    rail(S, -12, -4.6, 12, -4.6, 0, { c: 0x5a5a50 });
    for (let i = 0; i < 8; i++) boulder(S, -30 + i * 8, edge(-30 + i * 8) - 1, 2 + (i % 3), { y: -1.5, solid: false, seed: i });
    undergrowth(S, 200, -30, -5, 30, 30, { kinds: ['tuft', 'tuft', 'rock', 'bush'], ground: g });
    S.prop('groundcab', -8, 0, 0.4); barracks(S, -24, 26, 2.4, 0);
    S.start(-6, 2.5, face(-6, 2.5, -8, 0)); S.mark('a', 2, -2.6); S.spot('cab', -8, 0, 1.1); frame(S, 'tune', -7.4, 1.7, 1.2, 0.9, 0.56, face(-6, 2.5, -8, 0)); S.spot('edge', 0, -2.5, 1.5, { r: 1.2, a: E });
    S.extra('soldier67', -10.5, 4, 0.8, 'guard'); S.mark('path', 8, 12, N, { to: 'pathIn', pace: 2.2 }); S.mark('pathIn', 1.5, -0.6); S.mark('exitFor', 6, 13.5, 0);
    S.cam('open', [-9, 4, 8], [4, 0, -6], 50);
  },
  cliffedge(S) {
    S.setMood('overcast', { fog: 0.0015, fall: 0.003, sunK: 1.2, sat: 0.75 });
    const { g, edge } = peak(S, { cliff: -8 });
    S.zone(-14, -5, 14, 16);
    dishAt(S, 34, 34, -2.4, 1.3, 0);
    cloudSea(S, -120, { lit: 0xa0a8b0, dark: 0x505860, cover: 0.3 });
    for (let i = 0; i < 8; i++) boulder(S, -30 + i * 8.5, edge(-30 + i * 8.5) - 1, 2 + (i % 3), { y: -1.5, solid: false, seed: i + 3 });
    S.prop('groundcab', -10, 8, 0.8); S.spot('cabinet', -10, 8, 1.1);
    S.prop('ironpost', 6, -3.5); S.k.rod('matte', 0xb8a888, [6, 0.75, -3.5], [6.2, 0.05, -7.5], 0.025, 5); S.k.rod('matte', 0xb8a888, [6.2, 0.05, -7.5], [6.3, -30, -12], 0.025, 5);
    S.spot('post', 3, 0.5, 1.2, { r: 2, a: face(3, 0.5, 6, -3.5) }); S.spot('rope', 5.2, -4.2, 0.8, { r: 1.6, a: N });
    undergrowth(S, 200, -30, -5, 30, 30, { kinds: ['tuft', 'rock', 'bush'], ground: g, avoid: (x, z) => Math.hypot(x - 6, z + 4) < 3 });
    barracks(S, -26, 28, 2.4, 0.2);
    S.start(-4, 12, face(-4, 12, -10, 8)); S.mark('path', 12, 14, N, { to: 'pathIn', pace: 2.6 }); S.mark('pathIn', 4.6, -1); S.mark('exitFor', 6.5, -4.8, N);
    S.cam('open', [14, 4, -18], [2, 0, -2], 50);
  },
  ruins(S) {
    S.setMood('sunset', { az: 180, el: 7, fog: 0.0008, fall: 0.002 }); S.L.sky = 'last'; S.skyAz = 180; S.moss = 0.8;
    const { g, edge } = peak(S, { cliff: -30, slope: true, ruins: true });
    S.zone(-12, -26, 12, 44, 0, 0, 'z', { fn: g });
    cloudSea(S, -70, { lit: 0xffc8a0, dark: 0x6a5a78, cover: 0.25 });
    ribbon(S, 'path', 0xbbbbbb, [[2, 60], [3, 40], [-2, 28], [0, 14]], 2, g, 0.05);
    // abandoned sentry post
    const py = g(8, 30); S.k.box('concrete', 0x8a8a80, 8, py - 1, 30, 3, 3.6, 3, { ry: 0.3 }); S.k.box('concrete', 0x777770, 8, py + 2.6, 30, 3.6, 0.3, 3.6, { ry: 0.3 }); S.solid(8, 30, 3, 3, 0.3);
    S.prop('dishbase', -2, -4, 0.4, undefined, { solid: false }); S.solid(-2, -4, 8, 8);
    undergrowth(S, 60, -7, -9, 3, 1, { kinds: ['bush', 'fern'], s: 0.8, ground: (x, z) => (Math.hypot(x + 2, z + 4) < 4.5 ? 0.6 : 0) });
    S.spot('base', -2, 1, 1, { r: 2.6 });
    S.prop('tabletstone', 7, 2, -0.6); S.plate('RED COAST 1968–1987', 7 - Math.sin(0.6) * 0.09, 0.65, 2 + Math.cos(0.6) * 0.09, 0.6, -0.6, { bg: null, fg: '#2a2620', wide: 4 }); S.spot('tablet', 7, 2, 0.8);
    for (const [x, z, w] of [[-20, 10, 10], [20, -8, 8]]) { S.k.box('concrete', 0x8a8a80, x, -0.5, z, w, 1.6, 0.4); S.k.box('concrete', 0x8a8a80, x - w / 2, -0.5, z + 3, 0.4, 2.4, 6); S.prop('rubble', x, z + 3, x, undefined, { solid: false }); }
    undergrowth(S, 700, -40, -28, 40, 60, { kinds: ['tuft', 'tuft', 'tuft', 'bush', 'fern'], ground: g, s: 1.2, avoid: (x, z) => Math.hypot(x + 2, z + 4) < 5 || Math.hypot(x - 7, z - 2) < 1.5 });
    for (let i = 0; i < 6; i++) boulder(S, -25 + i * 10, edge(-25 + i * 10) - 1, 2.5, { y: -2, solid: false, seed: i });
    S.start(2.5, 42, N); S.spot('top', 1, 12, 1.5, { r: 3 }); S.spot('brink', 2, -24.5, 1.5, { r: 2, a: N });
    S.spot('sun', 2, -1000, 90, { fy: 0, far: 200 }); S.cam('hold', [4.5, 1.3, -19], [1, 2.6, -40], 45);
        S.L.speed = 0.75; S.cam('open', [12, 5, 22], [-1, 2, -14], 50);
  },
};
