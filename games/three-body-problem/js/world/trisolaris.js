// The world of three suns, as the game shows it and as it is.
import { PI, N, E, W, face, THREE, terrain, fbm2, undergrowth, ribbon, shaft, motes, smoke, smooth, rng, damp, deadTree, frame, fire, brazier, crowd, pyramid, column, boulder, Fleet, shader, fxMesh, ADD, FOG, globe, starfield, swarm, U, flags } from './common.js';

const STONE = 0xb0a088;
const skyAt = (el, az, d = 1000) => { const e = el * PI / 180, a = az * PI / 180; return [Math.cos(e) * Math.sin(a) * d, Math.sin(e) * d, Math.cos(e) * Math.cos(a) * d]; };
function skySpot(S, name, el, az, far = 250) { const [x, y, z] = skyAt(el, az); return S.spot(name, x, z, y, { fy: 0, far }); }

// Barren plain ringed by mountains.
function plain(S, { mat = 'sand', c = 0xb0a090, r0 = 150, amp = 250, y = 0, size = 6000, cz = 0, seed = 1 } = {}) {
  const g = (x, z) => { const d = Math.hypot(x, z - cz); return y + smooth(r0, r0 + 900, d) * amp * (0.2 + fbm2(x * 0.002 + seed, z * 0.002) * 1.3) + smooth(r0 * 0.5, r0, d) * fbm2(x * 0.03, z * 0.03) * 3; };
  terrain(S.k, mat, c, 0, cz, size, g, { n: 110, warp: 2.2 });
  S.barren = true; S.L.surface = 'sand'; S.L.amb = 'wind'; S.L.camDist = 1.25;
  return g;
}
function lava(S, y, size = 4000, when) {
  S.after(() => {
    const m = shader(S, FOG + `uniform float uK; void main(){ vec2 p = vW.xz * .004; float n = texture2D(tC, p).r, n2 = texture2D(tC, p * 3.1 + .4).g;
      float v = smoothstep(.035, 0., abs(n - .5)) + smoothstep(.02, 0., abs(n2 - .5)) * .6;
      float f = texture2D(tN, vW.xz * .05 + uTime * .02).r; float near = smoothstep(40., 120., length(vW.xz));
      gl_FragColor = vec4(mix(vec3(1., .25, .03), vec3(1., .7, .2), f) * v * (1.5 + f * 2.) * uK * near, 1.); }`, { uK: { value: 1 } }, ADD);
    const o = S.add(fxMesh(new THREE.PlaneGeometry(size, size).rotateX(-PI / 2), m)); o.position.y = y;
    if (when) S.ticks.push((dt, t, cam, fx, g) => { m.uniforms.uK.value = damp(m.uniforms.uK.value, when(g) ? 1 : 0, 1.5, dt); o.visible = m.uniforms.uK.value > 0.01; });
  });
}
// A great hall of stone with a throne at the north end.
function throneHall(S, { w = 24, d = 36, h = 14, c = 0x8a8070, col = 0x7a7060, colM = 'block', floor = 'paving', fc = 0x8a8478 } = {}) {
  S.setMood('ember', { fog: 0.02, exp: 1.7 }); S.style('ancient', 0.6);
  const r = S.room(w, d, h, { wall: 'block', wc: c, floor, fc, ceil: 'block', cc: 0x555048, trim: null, t: 1 });
  for (let z = -d / 2 + 6; z < d / 2 - 2; z += 6) for (const s of [-1, 1]) { column(S, s * (w / 2 - 5), z, h, 0.8, { c: col, mat: colM }); S.k.box('block', c, 0, h - 1.2, z, w, 1.2, 1.2, { skip: 't' }); }
  S.k.box('block', c, 0, 0, -d / 2 + 4, 12, 0.6, 8); S.stairs('block', c, 0, -d / 2 + 9.5, -d / 2 + 8, 8, 0, 0.6, { walk: false }); S.solid(0, -d / 2 + 4.5, 12, 9);
  S.prop('throne', 0, -d / 2 + 3, 0, undefined, { y: 0.6, solid: false, s: 1.3 });
  S.mark('throne', 0, -d / 2 + 6.2, 0, { fy: 0.6 });
  for (const s of [-1, 1]) { brazier(S, s * 4.5, -d / 2 + 10.5, { r: 14, p: 30 }); brazier(S, s * 5.5, 0, { r: 12, p: 22 }); brazier(S, s * 5.5, 10, { r: 12, p: 22 }); }
  S.k.floor('carpet', 0x6a1410, 0, 0.01, 4, 3, d - 10);
  S.k.panel('matte', 0x050505, 0, 0, d / 2 - 0.02, 5, 7, PI);
  motes(S, -8, 0, -d / 2, 8, 8, d / 2, 0xffc080, 12, 0.025);
  S.L.amb = 'hall'; S.L.camDist = 1.2; S.over.fieldH = 10;
  return r;
}
// The flat top of a pyramid high above the plain.
function summit(S, half = 9, H = 120, c = STONE, land = { r0: 1400, amp: 500, size: 9000 }) {
  S.k.box('block', c, 0, -H, 0, half * 2 + H * 2.2, H, half * 2 + H * 2.2, { taper: H * 1.1, skip: 'b', top: 'paving' });
  S.zone(-half + 0.5, -half + 0.5, half - 0.5, half - 0.5);
  plain(S, { y: -H, ...land }); S.L.surface = 'hard'; S.refl = null;
}
function monument(S, { swing = 0, z = -160 } = {}) {
  S.setMood('dusk', { fog: 0.0008, fall: 0.002, hdri: 'dusk' }); S.L.sky = 'moon'; S.skyAz = 180; S.skyOver = { fog: 0.0008, fall: 0.002 };
  plain(S, { mat: 'gravel', c: 0x8a8890, r0: 250, amp: 300 });
  S.k.cyl('basalt', 0xcccccc, 0, -0.5, 0, 30, 0.52, { n: 48 }); S.k.floor('basalt', 0xcccccc, 0, 0.02, z / 2, 16, -z);
  S.k.cyl('basalt', 0xcccccc, 0, -0.5, z, 80, 0.6, { n: 48 });
  S.zone(-12, -12, 12, 10);
  const M = S.live('mon', 'monument', 0, 0, z, 0, undefined, 1.2, { shadow: false });
  const st = { amp: swing, ph: 0 };
  S.tick((dt, t, cam, fx, g) => { st.amp = damp(st.amp, st.want ? st.want(g) : swing, 0.8, dt); st.ph += dt * (0.9 + Math.sin(t * 0.13) * 0.15); M.obj.userData.parts.bob.rotation.z = Math.sin(st.ph) * st.amp; });
  skySpot(S, 'moon', 24, 165, 330); S.spot('press', 0, z, 60, { fy: 0, far: 100 });
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, x = Math.sin(a) * 22, zz = Math.cos(a) * 22; if (Math.abs(x) < 8 && zz < 0) continue; S.k.box('basalt', 0xdddddd, x, 0, zz, 1.2, 5, 1.2, { ry: a, taper: 0.3 }); S.k.box(2.5, 0x80b0ff, x, 3.5, zz, 0.9, 0.1, 0.9, { ry: a }); }
  S.L.surface = 'hard'; S.cam('open', [14, 3, 22], [0, 70, z], 60);
  return st;
}
// A ring around the planet, seen edge-on across the sky.
function orbitRing(S, layer) {
  const build = () => {
    const m = shader(S, 'uniform float uK; void main(){ float p = .6 + .4 * sin(vU.x * 400. - uTime * 3.); gl_FragColor = vec4(vec3(.5, .75, 1.) * p * 2. * uK, 1.); }', { uK: { value: 1 } }, { ...ADD, side: THREE.DoubleSide });
    const o = fxMesh(new THREE.TorusGeometry(3000, 14, 6, 200), m); o.rotation.set(-0.85, 0, 0.3); o.position.set(0, -300, 0);
    (layer ? S.layers[layer].group : S.group).add(o); if (layer) S.ticks.push(() => { m.uniforms.uK.value = S.lv(layer); });
  };
  if (layer) S.layer(layer, () => {}, { rate: 0.5 });
  S.after(build);
}
// A round chamber of dark metal.
function chamber(S, R = 8, H = 6, c = 0x40c0ff) {
  S.setMood('alien'); S.style('none', 0.2);
  const q = R * 0.68; S.zone(-q, -q, q, q, 0, 0, 'z', { h: H * 0.8, room: true });
  S.k.floor('hex', 0x8a98a8, 0, 0, 0, R * 2.2, R * 2.2);
  if (!S.dry) {
    const g = new THREE.SphereGeometry(1, 12, 8, 0, PI * 2, 0, PI / 2).toNonIndexed(), idx = g.attributes.position;
    for (let i = 0; i < idx.count; i += 3) { const a = [idx.getX(i), idx.getY(i), idx.getZ(i)]; idx.setXYZ(i, idx.getX(i + 2), idx.getY(i + 2), idx.getZ(i + 2)); idx.setXYZ(i + 2, ...a); }
    g.computeVertexNormals(); S.k.geo('steel', 0x5a6878, g, 0, 0, 0, { sx: R, sy: H, sz: R, uvk: R * 4 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; for (let j = 0; j < 6; j++) { const p = t => [Math.sin(a) * R * 0.98 * Math.cos(t), H * 0.98 * Math.sin(t), Math.cos(a) * R * 0.98 * Math.cos(t)]; S.k.rod(i % 3 ? 'metal' : 2, i % 3 ? 0x8898a8 : c, p(j / 6 * 1.4), p((j + 1) / 6 * 1.4), i % 3 ? 0.12 : 0.04, 5); } }
    S.k.geo(2, c, new THREE.TorusGeometry(R * 0.6, 0.04, 4, 48), 0, 0.03, 0, { rx: PI / 2 });
  }
  S.light(0, H * 0.7, 0, c, R * 1.6, 1, { p: R * 3 });
  S.L.surface = 'metal'; S.L.amb = 'hum';
}

export const TRISOLARIS = {
  waste(S) {
    S.setMood('reddawn', { hdri: 'dusk' }); S.L.sky = 'dawn'; S.skyAz = 165;
    const g = (x, z) => smooth(30, 500, Math.abs(x)) * 160 * (0.3 + fbm2(x * 0.004, z * 0.004)) + smooth(200, 700, Math.abs(z + 130)) * 150 * fbm2(x * 0.004 + 5, z * 0.004);
    terrain(S.k, 'dirt', 0xa89c90, 0, -130, 4000, g, { n: 140, warp: 2 });
    S.zone(-16, -290, 16, 20); S.barren = true;
    ribbon(S, 'path', 0xcccccc, [[0, 30], [4, -40], [-4, -110], [4, -180], [-3, -240], [0, -300]], 3);
    const R = rng(7);
    for (let i = 0; i < 70; i++) { const x = (R() < 0.5 ? -1 : 1) * R.range(18, 120), z = R.range(-400, 60), s = R.range(1, 7); boulder(S, x, z, s, { y: g(x, z) - s * 0.2, sy: R.range(0.8, 2), seed: i, solid: false, c: 0x9a9088 }); }
    for (let i = 0; i < 14; i++) { const x = R.range(-200, 200), z = R.range(-500, 0); if (Math.abs(x) > 40) boulder(S, x, z, R.range(8, 20), { y: g(x, z), sy: R.range(2, 4), seed: i, solid: false, c: 0x8a8078 }); }
    undergrowth(S, 500, -30, -300, 30, 30, { kinds: ['rock', 'rock', 'tuft'], tint: 0x9a8a70, avoid: x => Math.abs(x) < 3 });
    if (!S.dry) for (let i = 0; i < 20; i++) deadTree(S.k, R, (i % 2 ? 1 : -1) * R.range(10, 40), R.range(-300, 20), R.range(0.6, 1.2));
    pyramid(S, 0, -5, -1300, 500, 320, { c: 0x8a8078, steps: 12 });
    const sh = S.L.shelters = [];
    const hearth = (x, z) => { S.prop('campfire', x, z, x, undefined, { s: 1.3 }); fire(S, x, 0.3, z, 1.5, { r: 12, p: 30 }); sh.push({ x, z, kind: 'fire', r: 3.6 }); };
    // shade falls away from the sun, which stands to the north
    const shade = (x, z, s = 4) => { boulder(S, x - 1, z - s - 1, s, { sy: 2.2, seed: Math.abs(z | 0), c: 0x9a9088 }); S.flat('shade', x, 0.02, z, 9, 9); sh.push({ x, z, kind: 'shade', r: 4 }); };
    S.start(0, 14, N); S.mark('a', 1, -6); S.mark('b', -0.8, -7);
    hearth(5, -28); hearth(-5, -52); hearth(4, -76); S.spot('fire1', 3, -74, 1.5, { r: 3.5 });
    shade(-6, -100, 3); shade(5, -128, 6); S.spot('shade', 5, -128, 1.5, { r: 3.5 });
    S.L.arrive = { shade: [['follower', 'f2']] }; S.mark('f2', 7, -126.5);
    S.layer('husk', () => S.prop('husk', 7, -126.5, 0.6)); S.spot('husk', 7, -126.5, 0.3);
    for (const [z, s] of [[-152, 1], [-180, -1], [-208, 1], [-236, -1], [-260, 1]]) { hearth(-5 * s, z - 2); shade(6 * s, z, 3); } hearth(0, -280);
    S.spot('camp', 0, -277, 1.5, { r: 4 });
    S.prop('huskpile', -3, -282, 0.4); S.prop('cart', 4, -283, 0.5);
    S.L.surface = 'sand'; S.L.amb = 'wind'; S.L.camDist = 1.3; S.weather = true;
    S.cam('open', [8, 2, 22], [0, 6, -60], 50);
  },
  zhaoge(S) {
    S.setMood('golden', { hdri: 'golden' }); S.L.sky = 'stable'; S.skyAz = 120; S.skyOver = { fog: 0.0007, fall: 0.002 };
    plain(S, { r0: 400, amp: 300 }); S.zone(-10, -40, 10, 30);
    pyramid(S, 0, 0, -260, 420, 280, { c: 0xa89880, steps: 28 });
    S.k.box('block', 0x8a7c68, 0, 0, -52, 24, 20, 20); S.k.panel('matte', 0x050403, 0, 0, -41.95, 8, 12);
    for (const s of [-1, 1]) { brazier(S, s * 7, -38, { r: 12, p: 20 }); S.prop('banner', s * 13, -40, 0, 0x7a1a14, { s: 2.5, solid: false }); }
    ribbon(S, 'paving', 0xa09888, [[0, 60], [0, -42]], 8);
    const R = rng(3), live = [];
    for (let i = 0; i < 26; i++) {
      const s = i % 2 ? 1 : -1, x = s * (40 + (i >> 1) % 4 * 55 + R.range(0, 15)), z = 40 - (i >> 3) * 70 - R.range(0, 30) - (Math.abs(x) < 100 ? 0 : 60), sc = R.range(0.9, 1.6);
      if (z < -50 && Math.abs(x) < 230) continue;
      if (i < 8) live.push(S.live('sw' + i, 'swing', x, 0, z, R() * 3, undefined, sc)); else S.prop('swing', x, z, R() * 3, undefined, { s: sc, solid: false });
      crowd(S, 14, x - 12, z - 12, x + 12, z + 12, { at: [x, z], real: 0, kind: 'soldier', cols: [0x3a3028, 0x5a4a38], seed: i });
    }
    S.tick((dt, t) => live.forEach((p, i) => { p.obj.userData.parts.bob.rotation.z = Math.sin(t * 0.8 + i) * 0.35; }));
    for (let i = 0; i < 12; i++) { const x = (i % 2 ? 1 : -1) * R.range(25, 150), z = R.range(60, 160); hutLike(S, x, z, R); }
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) S.extra('qinsoldier', s * 5.5, -10 - i * 8, -s * E, 'guard');
    S.start(0, 26, N); S.mark('a', 1.5, 23); S.L.lead = true; S.spot('gate', 0, -38, 2, { r: 3 }); S.L.speed = 1.5;
    S.cam('open', [-20, 4, 50], [10, 80, -200], 60);
  },
  pyramid(S) {
    throneHall(S);
    S.prop('cauldron', 9.4, -3, 0, undefined, { s: 1.1 }); fire(S, 9.4, 0.2, -3, 2.2, { r: 14, p: 40 }); smoke(S, 9.4, 3, -3, { size: 1, rate: 4, col: 0xbbbbbb, a: 0.2, up: 1.5 });
    S.mark('exitFor', 6, -3, E);
    S.pic('hexagram', 0, 7.5, -17.98, 7); S.prop('huskpile', -9.5, 4, 1); S.prop('huskpile', -9.5, 6, 2); S.prop('drum', -8, -6, 0.8); S.prop('weaponrack', 10, 8, W);
    S.prop('lowtable', -2.5, -4.5, 0.3); S.on('hourglass', -2.8, 0.43, -4.5); S.on('scroll', -2.2, 0.43, -4.4, 0.3);
    frame(S, 'proj', 0, 3.4, -7.5, 2.6, 1.7);
    S.layer('shaft', k => { k.cyl(3, 0xfff0d0, 0, 13.9, 2, 1.5, 0.05, { n: 20 }); }); S.cam('shaft', [-5, 2.5, 9], [0, 5, 1], 60);
    const L = S.light(0, 2, 2, 0xfff0d0, 12, 0, { p: 60 });
    S.tick((dt, t, cam, fx) => { const v = S.lv('shaft'), f = v * (0.3 + 0.7 * Math.max(0, Math.sin(t * 5))); L.k = f; if (fx && v > 0) { fx.beam(0, 14, 2, Math.sin(t * 5) * 2, 0, 2, 1.2, 0xfff0d0, 0.25 * f); fx.decal(Math.sin(t * 5) * 2, 0, 2, 2.5, 0xfff0d0, { kind: 2, a: f }); } });
    S.start(1, 1, N); S.mark('a', -1, -3); S.mark('b', 3, -5); S.mark('gate', 0, 16, N, { to: 'gateIn', pace: 4 }); S.mark('gateIn', 2.5, -1.5);
    for (const s of [-1, 1]) S.extra('qinsoldier', s * 4.5, -11, 0, 'guard', { y: 0.6 });
    S.cam('open', [-5, 5, 12], [0, 2, -10], 50);
  },
  longnight(S) {
    S.setMood('starry'); S.L.sky = 'dance'; S.skyAz = 180; S.skies = { dance: { fog: 0.006, sunK: 1.2 } };
    plain(S, { mat: 'plaster', c: 0xc8d4e8, r0: 60, amp: 200 });
    S.zone(-8, -8, 8, 8); pyramid(S, -200, -5, -600, 400, 260, { c: 0x8a90a0, steps: 16 });
    for (let i = 0; i < 10; i++) boulder(S, Math.sin(i * 2.4) * (14 + i * 3), Math.cos(i * 2.4) * (14 + i * 3), 1 + i % 3, { seed: i, c: 0xa0a8c0, solid: false });
    S.prop('campfire', 2.5, -2); fire(S, 2.5, 0.2, -2, 0.6, { r: 8, p: 12 });
    S.snow = 1; skySpot(S, 'stars', 30, 180, 200);
    { const [x, y, z] = skyAt(30, 180, 500); frame(S, 'dance', x, y, z, 220, 130, PI, { sky: true, fy: 0 }); S.cam('track', [0, 2, 0], [x, y, z], 40); }
    S.start(0, 1, N); S.mark('a', 1.6, 0); S.cam('open', [-5, 1.5, 6], [0, 8, -30], 55);
  },
  summit(S) {
    S.setMood('golden', { hdri: 'dusk' }); S.L.sky = 'dawn'; S.skyAz = 180; S.skyOver = { fog: 0.0006, fall: 0.002 };
    S.skies = { dawn: { sunK: 2.4, el: 12, top: '#34486c', hor: '#d0a898', sun: '#ffc0a0' }, stable: { top: '#2a4a80', cloud: 0.2, glowK: 0.15, rays: 0.1 } };
    summit(S, 10, 120, 0xa89880);
    S.prop('oldscope', -6, -7, PI + 0.4); S.spot('scope', -6, -7, 1.4);
    const G = S.live('gears', 'gears', 7.5, 0, 0, W, undefined, 1.6); S.solid(7.8, 0, 1, 5); S.spot('gears', 7.3, 0, 2, { r: 2.6 });
    const A = S.live('arm', 'armillary', 0, 0, 1, 0, undefined, 1.5); S.solid(0, 1, 2, 2); S.spot('sphere', 0, 1, 2.6, { r: 2.8 });
    S.tick(dt => { A.obj.userData.parts.spin.rotation.y += dt * 0.3; [0.5, -0.8, 0.95, 1.3].forEach((v, i) => { G.obj.userData.parts['g' + i].rotation.z += dt * v; }); });
    S.prop('lowtable', -6, 4, E); S.on('scroll', -6, 0.43, 4, E); S.on('hourglass', -6, 0.43, 4.6); brazier(S, 6, 6, { p: 15 }); brazier(S, -7, -1, { p: 15 });
    for (const [x, z] of [[-9.5, -9.5], [9.5, -9.5], [-9.5, 9.5], [9.5, 9.5]]) S.k.box('block', STONE, x, 0, z, 1, 3, 1, { taper: 0.2 });
    // the town below
    const R = rng(9); for (let i = 0; i < 80; i++) { const a = R() * 6.28, d = R.range(260, 600); hutLike(S, Math.sin(a) * d, Math.cos(a) * d, R, -120, 3); }
    starfield(S, 600, (R, p, c) => { const a = R.range(2.2, 4.1), d = R.range(250, 500); p[0] = Math.sin(a) * d; p[1] = -117; p[2] = Math.cos(a) * d; c.set(0xff9040); }, { size: 3, parent: 'torches' });
    S.layer('torches', () => {}); S.tick((dt, t, cam, fx, g) => S.show('torches', g?.sky === 'night' || g?.sky === 'inferno'));
    lava(S, -119, 5000, g => g?.sky === 'inferno' || g?.sky === 'ash');
    const [x, y, z] = skyAt(24, 180, 500); frame(S, 'sun', x, y, z, 160, 100, PI, { sky: true, fy: 0 }); S.cam('track', [0, 2, -8], [x, y, z], 30);
    S.cam('hold', [4, 1.4, -1], [0, 14, -60], 60); S.weather = true;
    S.start(2, -3, N); S.mark('a', -1, -4.5); S.cam('open', [16, 6, 16], [0, 0, -10], 55);
  },
  gothic(S) {
    S.setMood('ember', { fog: 0.018, sun: '#c0c8ff', exp: 1.7 }); S.style('ancient', 0.5);
    const w = 18, d = 40, h = 18, c = 0x9a9488;
    S.room(w, d, h, { wall: 'block', wc: c, floor: 'marble', fc: 0x8a8680, ceil: 'block', cc: 0x555048, trim: null, t: 1 });
    for (let i = 0; i < 6; i++) {
      const z = -15 + i * 6;
      for (const s of [-1, 1]) {
        S.k.cyl('block', c, s * 5.5, 0, z, 0.7, 11, { n: 12 }); S.k.box('block', c, s * 5.5, 0, z, 1.8, 0.8, 1.8); S.k.box('block', c, s * 5.5, 10.6, z, 1.8, 0.6, 1.8); S.solid(s * 5.5, z, 1.6, 1.6);
        for (let j = 0; j < 4; j++) S.k.cyl('block', 0x8a8478, s * 5.5 + Math.cos(j * 1.57) * 0.7, 0, z + Math.sin(j * 1.57) * 0.7, 0.22, 11, { n: 8 });
        if (i < 5) { S.pic('stained', s * 8.98, 8, z + 3, 2.6, -s * E); if (!S.dry) S.windows.push({ x: s * 8.9, y: 5, z: z + 3, w: 2.4, h: 6, a: -s * E, c: i % 2 ? 0x6080ff : 0xff8060, fake: true, floor: 0 }); }
        if (!S.dry) S.k.geo('block', c, new THREE.TorusGeometry(7, 0.25, 6, 16, PI / 2.6), s * -1.5, 10.5, z, { ry: s > 0 ? 0 : PI });
      }
    }
    S.pic('rose', 0, 11.5, -19.98, 8); S.light(0, 9, -16, 0xff9060, 16, 1, { p: 60 });
    S.k.box('block', c, 0, 0, -16, 10, 0.6, 8); S.stairs('block', c, 0, -10.5, -12, 8, 0, 0.6, { walk: false }); S.solid(0, -15.5, 10, 9);
    S.prop('altar', 0, -17.5, 0, undefined, { y: 0.6, solid: false }); S.prop('throne', 0, -14.8, 0, undefined, { y: 0.6, solid: false });
    S.mark('head', 0, -12.8, 0, { fy: 0.6 });
    for (const s of [-1, 1]) for (const z of [-9, -3, 3, 9]) { S.prop('candles', s * 4, z); if (z < 5) S.light(s * 4, 2, z, 0xffa860, 9, 1.2, { p: 14, fl: 1 }); }
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) S.box('wood', 0x6a5040, s * 2.6, 0, 5 + i * 2, 3, 0.9, 0.5, { solid: true });
    S.prop('roundtable', 2.8, -6); S.on('hourglass', 2.8, 0.76, -6); S.on('books', 3.1, 0.76, -5.8); S.prop('oldscope', -3.5, -8, 0.6);
    frame(S, 'orbit', 0, 4.2, -7, 2.6, 2.6);
    S.k.panel('matte', 0x050505, 0, 0, 19.98, 5, 8, PI);
    S.start(0, -1.5, N); S.mark('a', -2.4, -4.5); S.mark('b', 2.2, -4); S.mark('c', -2.8, -1.8);
    S.mark('gate', 0, 18, N, { to: 'gateIn', pace: 5 }); S.mark('gateIn', 0.8, 2.5);
    S.extra('knight', -4, -10, 0.3, 'guard'); S.extra('knight', 4, -10, -0.3, 'guard');
    motes(S, -6, 0, -15, 6, 10, 10, 0xffd0a0, 12, 0.025);
    S.L.amb = 'hall'; S.over.fieldH = 12; S.cam('open', [1.5, 5, 14], [0, 4, -12], 55);
  },
  trisolar(S) {
    S.setMood('inferno', { hdri: 'dusk' }); S.L.sky = 'trisolar'; S.skyAz = 180; S.skyOver = { fog: 0.0012, fall: 0.003 };
    plain(S, { mat: 'basalt', c: 0xffffff, r0: 200, amp: 300 }); lava(S, 0.3, 5000);
    S.zone(-8, -20, 8, 16);
    // the cathedral behind
    const c = 0x6a6058; S.k.box('block', c, 0, 0, 40, 24, 24, 40); for (const s of [-1, 1]) { S.k.box('block', c, s * 10, 0, 22, 8, 40, 8); S.k.cyl('block', c, s * 10, 40, 22, 5, 20, { r2: 0.1, n: 4 }); }
    S.k.panel('matte', 0x050505, 0, 0, 19.95, 6, 10, PI); S.pic('rose', 0, 17, 19.95, 8, PI);
    const R = rng(5); for (let i = 0; i < 30; i++) { const x = (i % 2 ? 1 : -1) * R.range(20, 120), z = R.range(-80, 30); hutLike(S, x, z, R, 0, 1.5); if (i % 5 === 0) fire(S, x, 6, z, 6, { r: 20, p: 100 }); }
    S.start(0, 14, N); crowd(S, 60, -14, -30, 14, -8, { a: N, real: 5, bodies: ['follower', 'astro', 'qinsoldier', 'knight'], avoid: (x, z) => Math.abs(x) < 2.5 && z > -16, clips: ['idle', 'nervous'], stances: ['shade', 'nervous', 'gaze', 'nervous', 'shade'], near: [0, -8], dye: 0.4 });
    S.spot('out', 0, -12, 1.5, { r: 3, a: N }); S.cam('hold', [4, 1.2, -4], [0, 30, -70], 65);
    S.ash = true; S.weather = true; S.gaze = 0.3; S.L.alwaysRun = true; S.cam('open', [-6, 2, 0], [0, 25, -80], 65);
  },
  qinhall(S) {
    throneHall(S, { c: 0x5a5650, col: 0x6a1410, colM: 'satin', floor: 'marble', fc: 0x55504a });
    S.prop('screenwall', 0, -17, 0, undefined, { y: 0.6, s: 2.4, solid: false });
    for (let z = -12; z < 14; z += 6) for (const s of [-1, 1]) { S.prop('banner', s * 6, z + 1, s > 0 ? PI : 0, 0x1a1a1a, { s: 1.6, solid: false }); S.pic('frieze', s * 11.98, 9, z, 5.5, -s * E); }
    S.prop('censer', -3.5, -6.5); S.prop('censer', 3.5, -6.5); S.prop('drum', -9, 2, E); S.prop('drum', 9, 2, W);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) S.extra('qinsoldier', s * 5.8, 3 + i * 3 - 6, -s * E, 'guard');
    S.start(0.5, 2, N); S.mark('a', -1.8, -1); S.mark('b', 1.6, -1.5);
    // three soldiers make one gate
    S.layer('soldiers', () => {});
    [[-1.2, -5.2], [1.2, -5.2], [0, -3.6]].forEach(([x, z], i) => S.extra('qinsoldier', x, z, 0, 'idle', { layer: 'soldiers', gate: i, from: [i === 1 ? 8 : -8, -5] }));
    S.cam('gates', [0, 2.2, 2.5], [0, 1.6, -4.6], 45);
    S.cam('open', [3, 4, 13], [0, 2.5, -10], 50);
  },
  qin1(S) {
    S.setMood('dawn', { hdri: 'dawn' }); S.L.sky = 'two'; S.skyAz = 180; S.skyOver = { fog: 0.0004, fall: 0.0015 };
    S.skies = { two: { sunK: 2.8, el: 30, top: '#2a4a80', hor: '#c8b0a0', sun: '#ffe0c8', exp: 1.0, stars: 0, night: 0.2, field: 1, amb: 0.4, sat: 1, grade: 0.6, tint: [[0.95, 1, 1.06], [1.05, 1, 0.95]] } };
    const H = 90; summit(S, 9, H, 0x8a8070, { r0: 1900, amp: 600, size: 12000, cz: -1500, c: 0x8a7a68 });
    S.prop('throne', -4, 3, 2.6); for (const s of [-1, 1]) { S.prop('banner', s * 7.5, -7.5, s > 0 ? PI : 0, 0x1a1a1a); brazier(S, s * 7, 6, { p: 12 }); }
    S.prop('lowtable', 4, 0, -0.5); S.on('scroll', 4, 0.43, 0, -0.5);
    for (const n of ['formation', 'computing', 'lockup']) S.layer(n, () => {}, { rate: 0.7 });
    S.layer('syzygy', () => {}, { rate: 0.15 });
    // thirty million soldiers, drawn as a living circuit
    S.after(() => {
      const m = shader(S, FOG + `uniform vec4 uS; uniform vec3 uLight; uniform float uT;
        float box(vec2 f, float w, float aa){ vec2 d = min(f, 1. - f); return smoothstep(w - aa, w + aa, min(d.x, d.y)); }
        // one rank of flag bearers: black or white, filtered to its mean in the distance
        float ranks(vec2 q, float on, float mean){
          float fw = max(fwidth(q.x), fwidth(q.y)); vec2 f = fract(q) - .5;
          float man = smoothstep(.48, .3, max(abs(f.x), abs(f.y)));
          return mix(mix(.3, on, man), mean * .8 + .06, sat(fw * 1.1 - .2)); }
        void main(){
          vec2 p = (vW.xz - vec2(0., -1500.)) / 1200.; float r = max(abs(p.x), abs(p.y)); if (r > 1.) discard;
          float aa = max(fwidth(p.x), fwidth(p.y)), live = uS.y * (1. - uS.z), T = uT;
          float core = step(r, .25), store = step(.5, p.x) * step(p.y, -.25);
          float bx = min(abs(p.x) - .02, abs(abs(p.x) - .5) - .01), by = min(abs(p.y) - .02, abs(abs(p.y) - .5) - .01);
          float bus = 1. - smoothstep(-aa, aa, min(bx, by));
          vec3 black = vec3(.015, .014, .016), white = vec3(.95, .9, .8), earth = vec3(.32, .22, .13);
          vec3 c; float mask;
          if (core > .5) {
            // five legions of adders and registers around the heart
            vec2 g = (p + .25) * 10., id = floor(g), f = fract(g); float h = hash12(id + 3.);
            mask = box(f, .07, aa * 10.);
            vec2 q = f * vec2(8., 6.); float tick = floor(T * (1.5 + h * 2.));
            float row = floor(q.y), sh = floor(T * 6. * live + h * 9.);
            float bit = step(.5, hash12(vec2(floor(q.x) - sh * step(.5, h), row + id.x * 13. + id.y * 7.) + tick * live * step(h, .5)));
            float sweep = .5 + .5 * sin(length(p) * 60. - T * 5.);
            float mean = mix(.2 + .6 * h, .1 + sweep * .8, live);
            bit = mix(bit, step(1. - sweep, hash12(floor(q) + id * 31.) * .9 + .05), live * step(.6, h));
            float v = ranks(q, bit, mean);
            c = mix(black, mix(white, vec3(1., .55, .2), .6), v);
            float rim = 1. - box(f, .1, aa * 10.); c = mix(c, vec3(.5, .08, .05), rim * .8);
          } else if (store > .5) {
            // scholars in long rows over their paper
            vec2 g = p * vec2(8., 4.), id = floor(g), f = fract(g);
            mask = box(f, .06, aa * 8.);
            vec2 q = f * vec2(6., 20.); float row = floor(q.y);
            float bit = step(.3, hash12(vec2(floor(q.x / 2.), row + id.x * 50. + id.y * 90.))) * step(.5, mod(row, 2.));
            float v = ranks(q, bit, .35 + .5 * mod(floor(f.y * 10.), 2.));
            c = mix(vec3(.06, .05, .04), vec3(1., .9, .68), v);
          } else {
            // banks of memory, each legion holding its own words
            vec2 g = p * 8., id = floor(g), f = fract(g); float h = hash12(id);
            mask = box(f, .08, aa * 8.);
            vec2 s = f * vec2(2., 3.), sid = floor(s) + id * 7., sf = fract(s);
            float sub = box(sf, .07, aa * 32.);
            float tick = floor(T * (.4 + hash12(sid) * 1.2) + h * 5.) * live;
            float word = mix(.1, .9, step(.5, hash12(sid + tick * 1.31) * .6 + h * .4)) + (hash12(sid * 1.7) - .5) * .15;
            vec2 q = sf * vec2(8., 5.);
            float bit = step(word, hash12(floor(q) + sid * 3.1 + tick));
            float v = ranks(q, bit, 1. - word);
            c = mix(black, white * (.85 + .2 * h), v);
            c = mix(earth * .5, c, sub);
            // a legion being read lifts its colour
            c += vec3(.9, .5, .15) * v * live * step(.9, hash12(id + floor(T * 1.3)));
          }
          // cavalry on the bus, raising dust
          float along = bx < by ? p.y : p.x, across = bx < by ? p.x : p.y;
          float lane = floor(across * 400.), dir = mod(lane, 2.) * 2. - 1.;
          float ride = along * 60. - dir * T * (1. + 3. * live) + hash12(vec2(lane)) * 9.;
          float rider = step(.72, hash12(vec2(floor(ride), lane))) * smoothstep(.5, .2, abs(fract(ride) - .5));
          rider = mix(rider, .12, sat(aa * 300. - .4));
          float dust = texture2D(tC, vec2(along * 3. - T * .05 * live, across * 8.)).r;
          vec3 road = earth * (.8 + .5 * dust);
          float pulse = pow(.5 + .5 * sin(abs(along) * 40. - T * 6.), 6.) * live;
          road = mix(road * vec3(1.3, 1., .8), vec3(.06, .04, .03), rider * .8) + vec3(1.2, .6, .15) * pulse * .8;
          c = mix(c, road, bus);
          // the legions march in from the heart outward
          float grow = smoothstep(uS.x * 1.25, uS.x * 1.25 - .2, r + hash12(floor(p * 16.)) * .05);
          mask = max(mask, bus * .85) * grow;
          c *= uLight * (.9 + .2 * texture2D(tC, p * 1.3).r);
          float fault = exp(-length(p - vec2(-.19, .06)) * 25.) * uS.z;
          c += vec3(3., .3, .1) * fault * (.6 + .4 * sin(uTime * 8.));
          gl_FragColor = vec4(mix(c, fogged(c), .3), mask);
        }`, { uS: { value: new THREE.Vector4() }, uT: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
      m.vertexShader = m.vertexShader.replace('vec4 w = modelMatrix * vec4(position, 1.);', 'vec4 w = modelMatrix * vec4(position, 1.); w.y += uS.w * (40. + 500. * smoothstep(-300., -2600., w.z)) * (.6 + .4 * sin(w.x * .004 + uTime * .3));');
      m.vertexShader = 'uniform vec4 uS; uniform float uTime;\n' + m.vertexShader;
      const o = S.add(fxMesh(new THREE.PlaneGeometry(2400, 2400, 48, 48).rotateX(-PI / 2), m, 1)); o.position.set(0, -H + 1.5, -1500);
      // nearer ranks are solid figures
      const n = Math.round(3000 * S.dens), F = new Fleet('flagman', n, { shadow: false }); S.fleets.push(F); S.group.add(F.mesh);
      const R = rng(4), P = Array.from({ length: n }, (_, i) => [((i % 100) - 50) * 3 + Math.floor((i % 100) / 20) * 6 - 12, -230 - Math.floor(i / 100) * 3, R()]);
      // blocks torn from the pyramid
      const B = new Fleet('hewn', 160, { shadow: false }); S.fleets.push(B); S.group.add(B.mesh);
      const BP = Array.from({ length: 160 }, () => [R.range(-300, 300), R.range(-400, 100), R.range(0, 1), R.range(2, 14)]);
      let last = -1;
      S.ticks.push((dt, t, cam, fx, g) => {
        const f = S.lv('formation'), up = S.lv('syzygy'), M = S.R.mood;
        m.uniforms.uT.value += dt * (1 - S.lv('lockup')); m.uniforms.uS.value.set(f, S.lv('computing'), S.lv('lockup'), up); m.uniforms.uLight.value.set(M.sun).multiplyScalar(0.35 + M.sunK * 0.3);
        S.carry = up * 25;
        if (f !== last || up > 0) { last = f; F.begin(); if (f > 0) for (const [x, z, q] of P) if (q < f) F.add(x, -H + up * (30 + q * 60), z, 0, (Math.floor(x / 30) + Math.floor(z / 15)) % 2 ? 0x2a2a2a : 0xd8d0c0, 1.6, up * q * 3, up * 2); F.end(); }
        B.mesh.visible = up > 0;
        if (up > 0) { B.begin(); BP.forEach(([x, z, q, s], i) => { const near = i < 30; B.add(near ? x * 0.1 : x, near ? 10 + up * (10 + q * 30) : -H + up * (60 + q * 200) + Math.sin(t + i) * 2, near ? z * 0.1 - 10 : z, t * 0.1 + i, 0x808080, near ? s * 0.16 : s * 0.8, t * 0.2 * q + i, i); }); B.end(); }
      });
    });
    S.spot('cpu', 0, -1500, 0, { fy: -H, far: 350, pad: 250 }); S.spot('bus', -600, -1150, 0, { fy: -H, far: 250, pad: 150 }); S.spot('store', 800, -2000, 0, { fy: -H, far: 350, pad: 250 });
    S.cam('aim', [0, 430, -380], [0, -H, -1450], 52); S.cam('lockup', [0, 420, -800], [-228, -H, -1428], 30);
    frame(S, 'orbit', 0, 30, -120, 45, 30, PI, { fy: 0 });
    S.start(1.5, -4, N); S.mark('a', -1, -5.5); S.mark('b', 3.2, -5.6); S.mark('c', -3, -4.5);
    S.mark('steps', 6, 8, N, { to: 'stepsIn', pace: 3.5 }); S.mark('stepsIn', 0.5, -3); S.mark('exitFor', 6, 8.3, 0);
    S.float = true; S.cam('open', [6, 4, 10], [0, -2, -60], 55);
  },
  un(S) {
    S.setMood('dusk', { hdri: 'dusk' }); S.L.sky = 'moon'; S.skyAz = 200; S.skyOver = { fog: 0.0008, fall: 0.002 };
    plain(S, { mat: 'gravel', c: 0x8a8890, r0: 200 }); S.k.floor('paving', 0x8a8a90, 0, 0.02, -20, 120, 120); S.zone(-12, -30, 12, 20);
    S.k.box('fac1', 0x5a6a70, 0, 6, -90, 90, 160, 22); S.k.box('marble', 0xbbbbbb, -45.5, 0, -90, 1.5, 166, 23); S.k.box('marble', 0xbbbbbb, 45.5, 0, -90, 1.5, 166, 23); S.k.box('concrete', 0x555555, 0, 0, -90, 80, 6, 16);
    S.k.box('concrete', 0x777777, 0, 0, -50, 70, 8, 30); S.k.ball('concrete', 0x777777, 0, 8, -50, 12, { half: true, sy: 0.4 });
    S.stairs('concrete', 0x999999, 0, -30, -35, 40, 0, 2, { walk: false });
    const R = rng(3); flags(S, Array.from({ length: 16 }, (_, i) => [(i % 2 ? 1 : -1) * 16, 0, 20 - (i >> 1) * 6, 9.6, new THREE.Color().setHSL(R(), 0.5, 0.4).getHex()]), { pole: 0xaaaaaa, wind: 0.4 });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { S.k.cyl('metal', 0x333333, s * 10, 0, 12 - i * 12, 0.08, 4); S.k.ball(3, 0xffe0b0, s * 10, 4.1, 12 - i * 12, 0.25); S.light(s * 10, 4, 12 - i * 12, 0xffe0b0, 12, 1, { p: 25 }); }
    skySpot(S, 'moon', 24, 185, 330);
    S.start(0, 16, N); S.mark('steps', 2, -28, 0, { violin: true }); S.L.surface = 'hard'; S.L.speed = 1.3;
    S.cam('open', [-6, 2, 34], [0, 55, -90], 60);
  },
  monument(S) {
    const st = monument(S); st.want = () => (S.layers.swing.on ? 0.22 : 0); S.layer('swing', () => {});
    S.start(0, 4, N); S.mark('a', -1.6, 1.5); S.mark('b', 1.8, 1.6); S.mark('c', 8, 6, W, { to: 'cIn', pace: 2.4 }); S.mark('cIn', 3, 3.6);
    crowd(S, 80, -20, -10, 20, 18, { at: [0, -100], real: 4, stances: ['gaze', 'crossed', 'behind', 'idle', 'talk'], avoid: (x, z) => Math.abs(x) < 6 && z > -6 && z < 9 });
    frame(S, 'orbit', 0, 5, -8, 4, 4);
  },
  monument2(S) {
    const st = monument(S, { swing: 0.22 }); st.want = () => (S.layers.halt.on ? 0 : 0.22); S.layer('halt', () => {});
    orbitRing(S, 'ring'); S.cam('ring', [0, 3, 8], [0, 300, -800], 65);
    S.start(0, 4, N); S.mark('a', 0, 0.5); S.mark('b', 2.4, 2);
    for (let i = 0; i < 6; i++) { const a = (i / 5 - 0.5) * 2.6 + PI; S.extra(i % 2 ? 'listener' : 'warlord', Math.sin(a) * 7, 2 + Math.cos(a) * 7, face(Math.sin(a) * 7, 2 + Math.cos(a) * 7, 0, 1), 'idle', { tint: [0.7, 0.75, 0.85] }); }
  },
  monument3(S) {
    monument(S); S.L.sky = 'night'; S.omen = [36, 70]; orbitRing(S);
    const [x, y, z] = skyAt(36, 250, 600); frame(S, 'mirror', x, y, z, 200, 200, 250 * PI / 180, { fy: 0 });
    S.cam('shoot', [10, 3, 4], [x * 0.8, y * 0.8, z], 55);
    S.batteries = [[-200, 0, 40], [-180, 0, -180], [-320, 0, -20], [-260, 0, -240]];
    for (const [bx, , bz] of S.batteries) { S.k.cyl('steel', 0x555a60, bx, 0, bz, 8, 10, { r2: 5 }); S.k.rod('metal', 0x666a70, [bx, 10, bz], [bx - 12, 30, bz - 4], 1.2); }
    S.prop('holo', 2.5, 1); S.spot('press', 2.5, 1, 1.2);
    S.start(1, 3, N); S.mark('a', -2, 1.5); S.mark('b', -3.5, 3.5);
    S.cam('hold', [6, 1.5, 10], [0, 40, -60], 70); S.cam('sky', [8, 1.5, 6], [x * 0.5, y * 0.6, z * 0.6], 65);
    swarm(S, 1500, { c: 0xa0c8ff, glow: 3, size: 0.02, spread: [12, 8, 12], at: [0, 6, 0], speed: 0.5, layer: 'threads' }); S.layer('threads', () => {});
    S.tick((dt, t, cam, fx, g) => { S.show('threads', g?.sky === 'threads'); if (fx && g?.beat?.kind === 'unfold') for (const [bx, , bz] of S.batteries) fx.beam(bx, 20, bz, bx * 3, 900, bz * 3, 3, 0x60c0ff, 0.3 + g.beat.prog); });
  },
  launch(S) {
    S.setMood('starry'); S.L.sky = 'night'; S.skyAz = 180; S.skyOver = { fog: 0.001, fall: 0.003 }; S.skies = { night: { sunK: 2.2, amb: 1.4, hor: '#34406a', exp: 2.2 } };
    plain(S, { r0: 300, amp: 200 }); S.zone(-5, -5, 5, 5);
    S.k.cyl('rock', 0x999999, 0, -3, 0, 9, 3, { r2: 7 });
    S.layer('ignition', () => {}, { rate: 0.5 });
    S.need.add('person'); S.need.add('cheerer');
    const [cx, cy, cz] = skyAt(32, 180, 1500), a = PI;
    frame(S, 'fleet', cx, cy, cz, 520, 330, a, { fy: 0, far: 400 });
    S.cam('track', [0, 3, 6], [cx, cy, cz], 40);
    S.after(() => {
      const n = Math.round(4000 * Math.max(0.4, S.dens)), R = rng(8), P = [];
      while (P.length < n) { const x = R.range(-150, 150), z = R.range(-220, 40); if (Math.hypot(x, z) > 11) P.push([x, z, R.pick([0x4a4a50, 0x5a5048, 0x3a4048, 0x6a6458]), R()]); }
      const A = new Fleet('person', n, { shadow: false }), B = new Fleet('cheerer', n, { shadow: false }); S.fleets.push(A, B); S.group.add(A.mesh, B.mesh);
      // a thousand engines in a square, each trailing its exhaust
      const side = 16, N_ = side * side, pos = new Float32Array(N_ * 4 * 3), cor = new Float32Array(N_ * 4 * 3), idx = [];
      for (let i = 0; i < N_; i++) {
        const x = (i % side) / (side - 1) - 0.5, y = Math.floor(i / side) / (side - 1) - 0.5, s = R();
        [[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(([a, b], j) => { pos.set([x, y, 0], (i * 4 + j) * 3); cor.set([a, b, s], (i * 4 + j) * 3); });
        idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.BufferAttribute(cor, 3)); g.setIndex(idx);
      const m = new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uK: { value: 0 }, uL: { value: 0 }, uT: U.uTime },
        vertexShader: `attribute vec3 aC; uniform float uK, uL, uT; varying vec3 vC; varying float vE;
          void main(){ float on = smoothstep(aC.z * .7, aC.z * .7 + .3, uK), w = .016 + .006 * on, len = w * 2. + uL * on * (.6 + aC.z * .8);
            vC = vec3(aC.x, aC.y, on * (.8 + .2 * sin(uT * 9. + aC.z * 50.))); vC.y = aC.y * len / w; vE = 1. - aC.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(aC.x * w, w - aC.y * len, 0.), 1.); }`,
        fragmentShader: `varying vec3 vC; varying float vE; void main(){ float d = length(vec2(vC.x, vC.y - 1.)), head = max(0., 1. - d); head *= head;
          float tail = max(0., 1. - abs(vC.x) * 1.6) * step(1., vC.y) * vE * vE * vC.z;
          gl_FragColor = vec4(mix(vec3(.7, .8, 1.) * .9, vec3(1., .85, .65) * 2.6, vC.z) * head + vec3(1., .5, .2) * tail * .35, 1.); }` });
      const F = new THREE.Mesh(g, m); F.frustumCulled = false; F.name = 'fx'; F.renderOrder = 3; S.add(F);
      const C = new THREE.Vector3(cx, cy, cz), Rt = new THREE.Vector3(1, 0, 0), U_ = new THREE.Vector3(0, 1, 0); let last = -1, gone = 0;
      S.ticks.push((dt, t, cam, fx, G) => {
        const k = S.lv('ignition'), q = Math.round(k * 10);
        if (q !== last) { last = q; A.begin(); B.begin(); for (const [x, z, c, r] of P) (r < k ? B : A).add(x, -3, z, PI + (r - 0.5) * 0.4, c, 1.6); A.end(); B.end(); }
        const b = G?.beat; let u = 0;
        if (b?.k === 'track') { u = b.u; S.u = u; } else if (G && (S.u || G.scene.beats.slice(0, G.index).some(x => x.k === 'track'))) { u = 1; gone = Math.min(1, gone + dt * 0.15); }
        const mx = -0.7 + u * 1.3, my = -0.5 + u * 1.1;
        F.position.copy(C).addScaledVector(Rt, mx * 520).addScaledVector(U_, my * 330); F.lookAt(0, 0, 0); F.rotateZ(-0.7); F.rotateX(-0.3 - u * 0.35);
        F.scale.setScalar(460 * (1 - u * 0.55) * (1 - gone * 0.98)); m.uniforms.uK.value = k; m.uniforms.uL.value = 0.06 + Math.min(1, u * 4) * 0.16;
        if (fx && k > 0) fx.sprite(F.position.x, F.position.y, F.position.z, 500 * (1 - u * 0.5) * (1 - gone * 0.8), 0xffa060, 0.1 * k);
      });
    });
    S.start(0, 1, N); S.mark('a', 1.8, -0.5); S.cam('open', [-5, 3, 12], [-8, 16, -60], 60);
  },

  post(S) {
    chamber(S, 6, 4.5);
    S.prop('aliencon', 0, -2.6); frame(S, 'tune', 0, 1.6, -3, 1.3, 0.8);
    S.pic('holo', -1.6, 2.4, -3.2, 1.6, 0.4); S.pic('holo', 1.6, 2.4, -3.2, 1.6, -0.4, { v: 2 });
    S.k.geo('metal', 0x8898a8, new THREE.TorusGeometry(0.8, 0.1, 8, 32), 0, 2.8, -4.3); S.k.geo(1.2, 0x0a1430, new THREE.CircleGeometry(0.8, 32), 0, 2.8, -4.32); for (let i = 0; i < 14; i++) S.k.ball(4, 0xc8dcff, Math.sin(i * 7.1) * 0.6, 2.8 + Math.cos(i * 3.3) * 0.5, -4.3, 0.012 + (i % 3) * 0.006);
    S.prop('holo', -2.6, 0.5, 0, undefined, { s: 0.7 }); S.prop('redkey', 2.4, -1.2, -0.8); S.spot('press', 2.4, -1.2, 1.0);
    S.layer('earth', () => {}); const E1 = globe(S, -2.6, 1.7, 0.5, 0.55, { kind: 0, parent: 'earth', spin: 0.15 });
    S.spot('earth', -2.6, 0.5, 1.7); S.cam('earth', [-0.8, 1.8, 2.2], [-2.6, 1.6, 0.5], 45);
    S.tick((dt, t, cam, fx) => { const v = S.lv('earth'); E1.obj.scale.setScalar(0.55 * v + 0.001); if (fx && v > 0) { fx.sprite(-2.6, 1.7, 0.5, 1.2, 0x4080ff, 0.5 * v); fx.beam(-2.6, 0.75, 0.5, -2.6, 1.7, 0.5, 0.4, 0x4080ff, 0.2 * v, 2); } });
    S.prop('alienseat', 2.5, 2, -2.4);
    S.start(0, -0.8, N); S.cam('open', [3, 2.6, 3.2], [-0.5, 1.3, -1.5], 55);
  },
  palace(S) {
    S.setMood('alien', { fog: 0.02, sun: '#ffc890', glow: '#ff9030', rim: [0.7, 0.45, 0.2] }); S.style('none', 0.2);
    S.room(30, 40, 24, { wall: 'basalt', wc: 0xffffff, floor: 'hex', fc: 0x8a8a90, ceil: 'basalt', cc: 0x888888, trim: null });
    for (let z = -14; z <= 14; z += 7) for (const s of [-1, 1]) { S.prop('pylon', s * 8, z, 0, undefined, { s: 2 }); S.light(s * 6, 4, z, 0x40c0ff, 10, 0.8, { p: 20 }); }
    S.prop('alienthrone', 0, -10, 0, undefined, { s: 1.6 }); S.mark('a', 0, -9, 0, { fy: 1.26 });
    S.light(0, 6, -6, 0xffa040, 16, 1.4, { p: 80 }); shaft(S, [0, 24, -10], [0, 0, -10], 3, 0xffa040, 0.06);
    for (let i = 0; i < 3; i++) { const a = i * 2.09; S.k.ball(3, [0xffb050, 0xff7040, 0xffe0b0][i], Math.cos(a) * 4, 14 + Math.sin(a) * 4, -19, 1.5); }
    S.start(0, 12, N); S.spot('front', 0, -3, 1.5, { r: 1.5, a: N }); S.mark('b', 10, 4, W, { to: 'bIn', pace: 3 }); S.mark('bIn', 3, -3.5); S.mark('exitFor', 12, 8, E);
    S.L.amb = 'hall'; S.over.fieldH = 14; S.cam('open', [6, 2.5, 17], [0, 5, -10], 55);
  },
  sophonlab(S) {
    chamber(S, 11, 9, 0x60e0c0);
    S.prop('holo', 0, 0, 0, undefined, { s: 1.5 });
    [['d3', -5, -3, 0.9], ['d4', 0, -5.8, 0], ['d6', 5, -3, -0.9]].forEach(([n, x, z, a], i) => { S.prop('aliencon', x, z, a); S.spot(n, x, z, 1.4, { r: 2.6 }); S.pic('holo', x * 1.1, 2.8, z * 1.1, 2.2, a, { v: i }); });
    S.layer('sophon', () => {});
    const H = globe(S, 0, 4, 0, 1.6, { kind: 2, c: 0xc0d0e0, c2: 0x405060, air: 0x60e0c0, spin: 0.3 });
    const O1 = S.live('soph', 'sophon', 0, 3.2, 0, 0, undefined, 2);
    let want = 1.6, cur = 1.6; S.onUse = n => { want = { d3: 1.8, d4: 0.25, d6: 0.05 }[n] ?? want; };
    S.tick((dt, t, cam, fx, g) => {
      if (g && g.index > 0 && !g.beat && g.shown.has('sophon')) want = 0.05;
      cur = damp(cur, want, 2, dt); H.obj.scale.setScalar(cur); const v = S.lv('sophon');
      O1.obj.visible = v > 0; O1.obj.scale.setScalar(2 * v + 0.001); O1.obj.position.y = 3.2 + Math.sin(t) * 0.1;
      if (fx) { fx.sprite(0, 4, 0, Math.max(0.6, cur * 1.8), 0x60e0c0, 0.5 * (1 - v)); fx.sprite(0, 4, 0, Math.max(0.5, cur * 1.3), 0x60e0c0, 0.6 * (1 - v), 2); fx.beam(0, 1.6, 0, 0, 4, 0, 0.8, 0x60e0c0, 0.15, 2); }
    });
    S.spot('sophon', 0, 0, 3.4); S.cam('sophon', [2.5, 3, 3.5], [0, 3.2, 0], 45);
    S.start(1.5, 4.5, N); S.mark('a', -2, 4.2); S.cam('open', [6, 4, 6.5], [0, 2.5, -1], 55);
  },
};

function hutLike(S, x, z, R, y = 0, s = 1) {
  const w = R.range(4, 8) * s, h = R.range(3, 5) * s, a = R() * 3; if (S.dry) return;
  S.k.box('oldplaster', R.pick([0x9a8a70, 0x8a7a68, 0xa89880]), x, y, z, w, h, w * 0.8, { ry: a, raw: s > 2 });
  S.k.box('thatch', 0x8a7a60, x, y + h, z, w * 1.1, h * 0.6, w * 0.9, { ry: a, taper: w * 0.38 });
}
