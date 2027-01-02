// The summit of Radar Peak through the years.
import { PI, N, E, face, THREE, frame, undergrowth, flock, shader, fxMesh, ADD, rng, smooth, flags, smoke, clamp, card } from './common.js';
import { Land, cloudDeck, wisps, conifers, meadow, fbm, ridged, vn } from './redcoast_land.js';
import { quarters, controlBlock, apron, gantry, wireFence, gateway, redStar, powerLine, yardLamp, hardstand, stores, slabPath, OLIVE } from './redcoast_base.js';
import { tube, bundle, sign, floorLine } from './redcoast_kit.js';

// Signed distance outside a rounded rectangle.
const outside = (x, z, [x0, z0, x1, z1], r = 12) => { const qx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r, qz = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + r; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r; };

// The mountain. `top` bounds the level summit; `flat` is kept exactly level for walking.
// spurs: [x, z, radius, height] neighbouring summits. ridges: [x0,z0,x1,z1,width,drop] shoulders running off the summit.
function mountain(S, { top, flat, depth = 240, spurs = [], ridges = [], ramp, rough = 1.5, wobble = 8, sheer = 16, range = 1, seed = 0, clear } = {}) {
  const o = seed * 17.3;
  const edge = (x, z) => { const w = typeof wobble === 'function' ? wobble(x, z) : wobble; return outside(x, z, top, Math.min(30, (top[2] - top[0]) / 3)) + ((fbm(x * 0.022 + o, z * 0.022, 3) - 0.5) * 2.6 + (vn(x * 0.13, z * 0.13 + o) - 0.5) * 0.3) * w; };
  const g = (x, z) => {
    const base = ramp ? ramp(x, z) : 0, f = outside(x, z, flat, 2);
    if (f <= 0) return base;
    const d = edge(x, z), inner = base + smooth(0, 14, f) * (fbm(x * 0.06 + o, z * 0.06, 3) - 0.42) * rough * 2;
    if (d <= 0) return inner;
    // a sheer upper face, then buttressed slopes spreading to the valley
    const gul = ridged(x * 0.018 + o, z * 0.018, 4), dd = Math.max(0, d + (gul - 0.3) * 30 * smooth(0, 25, d));
    const sh = sheer * (0.6 + 1.6 * fbm(x * 0.015 + 7, z * 0.015 + o, 2));
    let y = inner - depth * (0.36 * (1 - Math.exp(-dd / sh)) + 0.64 * smooth(-20, 300, dd));
    y -= smooth(0, 20, d) * (fbm(x * 0.08, z * 0.08 + o, 3) - 0.5) * 10;
    for (const [ax, az, bx, bz, w, drop] of ridges) {
      const vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1), q = Math.hypot(x - ax - vx * t, z - az - vz * t) + (gul - 0.3) * 40;
      y = Math.max(y, base - 4 - t * drop - Math.max(0, q - w * (1 - t * 0.5)) * 1.1 - t * 10);
    }
    y = Math.min(y, inner - Math.min(d, 1) * 0.5);
    // long forested ranges of the Greater Khingan
    const far = smooth(200, 1500, d), val = -depth + (fbm(x * 0.004 + o, z * 0.004, 4) - 0.5) * 80;
    let m = val;
    if (far > 0) { const r1 = fbm(x * 0.0009 + o + 3, z * 0.0013, 5), r2 = ridged(x * 0.0016 + o, z * 0.0016, 4); m += far * range * (Math.max(0, r1 - 0.4) * 900 + r2 * 110) * (clear ? clear(x, z) : 1); }
    for (const [sx, sz, r, h] of spurs) { const q = Math.hypot(x - sx, z - sz) / r; if (q < 2.6) { const n = ridged(x * 0.008 + sx, z * 0.008, 4); m = Math.max(m, h - (h + depth) * smooth(0, 2.2, q + (n - 0.35) * 0.8) ** 0.8 + (n - 0.3) * r * 0.18); } }
    return Math.max(y, m);
  };
  return { g, edge };
}
function dressLand(S, M, { snow = 0, grass = 0.6, worn, forest = 1, cx = 0, cz = 0, core = 70, n = 230, ...o }) {
  const L = new Land(S, M.g, o);
  L.grid({ cx, cz, n, core, size: 7000, lay: (x, y, z, ny, out) => {
    const d = M.edge(x, z), w = worn ? worn(x, z) : 0, low = smooth(-25, -70, y - (o.top || 0));
    out[0] = grass * (1 - w) * (1 - low * 0.5); out[1] = snow * (1 - w * 0.85); out[2] = 0; out[3] = forest * Math.max(low, smooth(60, 140, d)) * (o.bare ? 1 - o.bare(x, z) : 1);
    if (snow) out[1] *= 1 - out[3] * 0.6;
  } });
  return L;
}
// Buttresses standing out from the cliff along a stretch of its rim.
function buttress(L, M, pts, { n = 30, r = [3, 8], drop = [20, 60], seed = 1, snow = 0, turf = 0.5, out = 2, sink = 1.5 } = {}) {
  if (L.S.dry) return; const R = rng(seed), curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])));
  for (let i = 0; i < n; i++) {
    const t = (i + R()) / n, p = curve.getPointAt(Math.min(1, t)), T = curve.getTangentAt(Math.min(1, t)); let nx = -T.z, nz = T.x;
    if (M.edge(p.x + nx * 3, p.z + nz * 3) < M.edge(p.x, p.z)) { nx = -nx; nz = -nz; }
    // walk onto the rim
    let x = p.x, z = p.z; for (let k = 0; k < 12; k++) { const d = M.edge(x, z); x -= nx * d * 0.7; z -= nz * d * 0.7; }
    const q = R.range(...r), y = M.g(x - nx * 3, z - nz * 3), o = out + R.range(0, q);
    L.crag(x + nx * o, z + nz * o, q, y - R.range(...drop), y - sink - R() * q * 0.5, { seed: seed * 100 + i, sx: R.range(1, 1.8), sz: 0.8, ry: Math.atan2(-T.z, T.x), taper: R.range(0.05, 0.3), snow, turf, bed: R.range(3, 7) });
  }
}
function stones(L, g, n, x0, z0, x1, z1, { avoid, s = [0.2, 0.8], seed = 5, snow = 0 } = {}) {
  if (L.S.dry) return; const R = rng(seed);
  for (let i = 0; i < n * (L.S.k.lo ? 0.4 : 1); i++) { const x = R.range(x0, x1), z = R.range(z0, z1), q = s[0] + (s[1] - s[0]) * R() ** 2.5; if (avoid?.(x, z)) continue; L.stone(x, g(x, z), z, q, seed * 1000 + i, { snow }); }
}
const segDist = (x, z, pts) => { let b = 1e9; for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1); b = Math.min(b, Math.hypot(x - ax - vx * t, z - az - vz * t)); } return b; };

function dishAt(S, x, z, a = 0, s = 1.3, tilt = 0) {
  const D = S.live('dish', 'bigdish', x, 0, z, a, undefined, s); S.solid(x, z, 18 * s, 18 * s);
  D.dir = new THREE.Vector3(0, Math.cos(0.698 + tilt), Math.sin(0.698 + tilt)).applyAxisAngle(new THREE.Vector3(0, 1, 0), a); D.top = new THREE.Vector3(x, 21 * s, z);
  S.after(() => { D.obj.userData.parts.dish.rotation.x = tilt; });
  return D;
}
const outdoors = S => { S.L.amb = 'wind'; S.L.surface = 'soft'; S.L.camDist = 1.2; };
const prop = (S, n, x, z, a = 0, c, o = {}) => S.prop(n, x, z, a, c, { solid: !!S.L.zoneAt(x, z, 0.5), ...o });

export const PEAKS = {
  peak(S) {
    S.setMood('dusk', { az: 235, el: 6, fog: 0.0007, fall: 0.002, stars: 1.3, sunK: 1.9, sun: '#ff9a78', top: '#18244a', hor: '#a86a68', glow: '#ff7a48', glowK: 0.3, cloud: 0.25, cloudC: '#5a4a60', exp: 1.6, amb: 0.7, env: 1.6, sat: 0.95, tint: [[0.86, 0.96, 1.16], [1.08, 0.99, 0.92]] });
    outdoors(S); S.age = 0.45; S.shadowR = 40;
    const top = [-56, -96, 52, 66], flat = [-19, -25, 19, 29];
    const M = mountain(S, { top, flat, depth: 230, rough: 1.6, wobble: 20, sheer: 22, spurs: [[-300, -380, 120, -50], [380, -480, 150, -10], [-560, 60, 160, -70]], ridges: [[-10, 50, -80, 420, 14, 220], [-40, -60, -200, -200, 8, 150], [40, -40, 220, -120, 8, 160], [35, 40, 200, 200, 10, 170]] });
    const { g } = M, road = [[0, 8], [0, -8], [1, -22], [8, -27]];
    const worn = (x, z) => Math.max(1 - smooth(3, 9, segDist(x, z, road)), 1 - smooth(14, 24, Math.hypot(x, z - 16)), 1 - smooth(20, 30, Math.hypot(x - 6, z + 52)), 1 - smooth(8, 14, Math.hypot(x - 14, z + 32)), 0.55 * (1 - smooth(0, 10, outside(x, z, flat))));
    const L = dressLand(S, M, { snow: 0.5, grass: 0.5, worn, cz: -10, core: 80, turf: 0xb0a890, wood: 0x1e2a22, wood2: 0x34382a, crag: 0xb0b4c0, soil: 0xa09890 });
    buttress(L, M, [[-56, 40], [-56, -20], [-46, -90], [0, -98], [44, -90], [52, -20], [52, 40]], { n: 40, snow: 0.6, turf: 0, r: [5, 12], drop: [50, 110] });
    stones(L, g, 90, -42, -80, 40, 50, { avoid: (x, z) => worn(x, z) > 0.3 || M.edge(x, z) > -2, snow: 0.6 });
    conifers(S, 2600, -700, -900, 700, 300, g, { s: 1.7, tint: 0x7a8a90, avoid: (x, z) => M.edge(x, z) < 25 });
    conifers(S, 26, -44, -80, 40, 60, g, { s: 0.8, near: 200, tint: 0x8090a0, seed: 8, avoid: (x, z) => M.edge(x, z) > -3 || M.edge(x, z) < -12 || (Math.abs(x) < 26 && z < 30) });
    cloudDeck(S, -150, { amp: 90, scale: 1800, lit: 0xd89a98, dark: 0x30385c, gain: 1.1, cover: 0.3, glow: 0.8 });
    wisps(S, [[-120, -60, -150, 90, 22], [130, -70, -120, 100, 25], [-90, -40, 20, 60, 16], [200, -90, -300, 160, 40], [-250, -100, -200, 160, 40], [90, -50, 60, 70, 18]], { c: 0x6a6480, a: 0.4 });
    S.zone(-16, -22, 16, 26);

    // landing ground
    hardstand(S, -3, 17, 26, 20, { c: 0x77767a });
    if (!S.dry) {
      const ring = new THREE.RingGeometry(6.4, 7, 48).rotateX(-PI / 2); S.k.geo('matte', 0xc8c4b8, ring, -8, 0.04, 18);
      for (const s of [-1, 1]) S.k.box('matte', 0xc8c4b8, -8 + s * 1.6, 0.035, 18, 0.7, 0.006, 5, { skip: 'bfklr' }); S.k.box('matte', 0xc8c4b8, -8, 0.035, 18, 3, 0.006, 0.7, { skip: 'bfklr' });
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; S.k.cyl(4, 0xffb050, -8 + Math.cos(a) * 8.6, 0.03, 18 + Math.sin(a) * 8.6, 0.1, 0.1); }
      for (let i = 0; i < 9; i++) floorLine(S.k, 4, 9 + i * 2, 4, 10 + i * 2, 0xb89020, 0.15);
    }
    const H = S.live('heli', 'heli', -9, 0, 20, 0.6, 0x4a5238); S.solid(-9, 20, 3, 10, 0.6); S.tick((dt, t) => { const P = H.obj.userData.parts; if (P.r0) P.r0.rotation.y = t * 2; });
    stores(S, 7.5, 22.5, 0.3, 1); prop(S, 'rctrunks', -14.5, 11, 1.4); prop(S, 'rcjeep', 12.5, 13, 2.7, OLIVE); prop(S, 'lorry', 13, 2.5, 2.2);
    prop(S, 'rcdrum', 9, 6.5, 0.8); prop(S, 'rcfuel', 24, 20, 0.2, 0x8a8c88); prop(S, 'rctrunks', 6.5, 13.5, 1.9);
    S.extra('soldier67', 5.6, 20.5, 2.2, 'idle'); S.extra('soldier67', -13, 13.2, 0.6, 'idle');
    slabPath(S, road, 4.4, () => 0, { c: 0x6e6c68, len: 2.2, mat: 'hangar' });

    // the antenna and the buildings gathered under it
    const D = dishAt(S, 6, -52, 1.75, 1.4, 0.05);
    apron(S, 6, -52, 1.4, { snow: 1 }); gantry(S, [24, -33], [24, -44], 5); gantry(S, [-11, -39], [-6, -46], 5);
    S.spot('dish', 6, -52, 32, { fy: 0, far: 34 });
    wireFence(S, -40, -8, -4, -8, { g }); wireFence(S, 4, -8, 38, -8, { g });
    gateway(S, 0, -8, { snow: 1 });
    for (const s of [-1, 1]) { S.extra('soldier67', s * 4.4, -7, 0, 'guard'); redStar(S.k, s * 3.4, 3.3, -7.39, 0.3); sign(S, 'restrict', s * 3.4, 2.1, -7.38, 0.6, 0, { h: 0.8 }); }
    prop(S, 'rcsentry', -6.6, -5.8, 0.3, 0x8a8c80); prop(S, 'rcsandbags', 7.5, -5.5, -0.2); prop(S, 'rcsandbags', -10.5, -6.5, 0.1);
    sign(S, 'warn', 12, 1.6, -7.9, 0.7); sign(S, 'restrict', -14, 1.6, -7.9, 0.7, 0, { h: 0.9 });
    S.prop('watchtower', -15, -13, 0.3); S.prop('watchtower', 21, -13, -0.3, undefined, { solid: false });
    S.prop('rcsearchlight', 21, -13, -0.8, undefined, { y: 7.05, solid: false, s: 0.8 });
    controlBlock(S, 15, -31, 0, { w: 14, d: 9, doorX: -2, snow: 1, solid: false });
    S.spot('control', 13, -26.5, 3, { fy: 0, far: 7 });
    const q1 = quarters(S, -24, -27, 0.45, { w: 18, d: 7, floors: 2, lit: 0.55, snow: 1, solid: false, slogan: 'slogan1' });
    quarters(S, -11, -36, 0.1, { w: 9, d: 6, lit: 0.6, snow: 1, solid: false, seed: 2, sign: 'p_pow' });
    quarters(S, -27, -58, 1.2, { w: 16, d: 7, floors: 2, lit: 0.4, snow: 1, solid: false, seed: 3 });
    quarters(S, 30, -52, -1.3, { w: 12, d: 7, lit: 0.5, snow: 1, solid: false, seed: 4 });
    const q2 = quarters(S, -29, 12, E, { w: 15, d: 7, lit: 0.5, snow: 1, solid: false, seed: 5 });
    quarters(S, 29, -1, -E, { w: 12, d: 7, floors: 2, lit: 0.45, snow: 1, solid: false, seed: 6, sign: 'p_mon' });
    if (q1) for (const q of [q1, q2]) smoke(S, q.flue[0], q.top + 2.5, q.flue[1], { size: 1.2, rate: 2, life: 7, up: 1.4, a: 0.3 });
    for (const [x, z] of [[-3, -33], [-3, -37.5], [-17, -40]]) prop(S, 'rctransformer', x, z, 0.1, undefined, { solid: false });
    prop(S, 'rcmast', -36, -42, 0.4, undefined, { solid: false }); prop(S, 'rcyagi', 33, -24, 1, undefined, { solid: false }); prop(S, 'rcyagi', -20, -70, 2, undefined, { solid: false });
    prop(S, 'generator', 25, -24, 0.4, undefined, { solid: false }); prop(S, 'rcdrum', -8, -20, 2);
    powerLine(S, [[-36, 30], [-37, 6], [-36, -14], [-34, -20]], g); powerLine(S, [[20, 34], [19, 12], [18, -4]], g);
    flags(S, [[-9, 0, -11, 7, 0x901810], [9.5, 0, -11, 7, 0x901810]], { wind: 0.4 }); S.solid(-9, -11, 0.3, 0.3); S.solid(9.5, -11, 0.3, 0.3);
    for (const [x, z, a] of [[-5, 5, E], [5, -2, -E], [-5, -17, E], [-18, 8, 1.6]]) yardLamp(S, x, z, a);
    undergrowth(S, 160, -42, -70, 40, 50, { kinds: ['tuft', 'tuft', 'bush'], ground: g, tint: 0x8a8070, s: 0.8, avoid: (x, z) => worn(x, z) > 0.25 || M.edge(x, z) > -1 });
    // the transmission
    S.layer('beam', () => {}, { rate: 0.8 });
    const { dir, top: T } = D;
    const c = T.clone().addScaledVector(dir, 150), b = T.clone().addScaledVector(dir, 62);
    S.spot('cloud', c.x, c.z, c.y, { fy: 0, far: 70, pad: 45 }); S.spot('birds', b.x, b.z, b.y, { fy: 0, far: 30, pad: 70 });
    const e = T.clone().addScaledVector(dir, 900);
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
      fx.beam(T.x, T.y, T.z, e.x, e.y, e.z, 14, 0x4080ff, 0.12 * v, 2); fx.beam(T.x, T.y, T.z, e.x, e.y, e.z, 5, 0x80b0ff, 0.15 * v, 2);
      for (let i = 0; i < 6; i++) { const u = (t * 0.5 + i / 6) % 1, d = 20 + u * 300; fx.sprite(T.x + dir.x * d, T.y + dir.y * d, T.z + dir.z * d, 10 + u * 30, 0x6090ff, 0.25 * v * (1 - u)); }
      fx.sprite(c.x, c.y, c.z, 60, 0x4080ff, 0.3 * v);
      fx.sprite(T.x, T.y, T.z, 25, 0x6090ff, 0.6 * v);
    });
    flock(S, 40, b.x, b.y, b.z, { r: 16, s: 4, speed: 0.4, fall: (q, t) => (S.lv('beam') > 0.5 && q < 0.4 ? ((t * 0.25 + q * 7) % 1) * 90 : 0) });
    S.start(-3, 14, face(-3, 14, -1.5, 11.5)); S.mark('a', -1.5, 11.5); S.mark('b', -4, 11); S.L.arrive = { gate: [['yang', 'gate2']] }; S.mark('gate2', 1.5, -12.5); S.mark('exitFor', 0, -20, N);
    S.spot('gate', 0, -11, 1.5, { r: 2.5, a: N }); S.cam('aim', [30, 34, 130], [c.x, c.y, c.z], 60); S.cam('beam', [20, 22, 110], [50, 75, -55], 55);
    // the red lamp on the feed blinks while the antenna transmits
    const feed = T.clone().addScaledVector(D.dir, 24);
    S.tick((dt, t, cam, fx) => { const v = S.lv('beam'); if (fx && v > 0.05 && Math.sin(t * 14) > 0) fx.sprite(feed.x, feed.y, feed.z, 9, 0xff2010, 2 * v); });
    S.cam('open', [-24, 6, 50], [5, 17, -40], 55); S.L.speed = 1.3;
  },

  peakdawn(S) {
    S.setMood('dawn', { az: 150, el: 6, fog: 0.0009, fall: 0.002, sunK: 2.4, sun: '#ffb48c', top: '#22365e', hor: '#d8a090', cloud: 0.3, cloudC: '#a08898', exp: 1.05, amb: 0.5, wet: 0.1, sat: 1.05, tint: [[0.84, 0.95, 1.18], [1.1, 1.0, 0.9]] });
    outdoors(S); S.age = 0.5; S.shadowR = 36;
    const top = [-58, -76, 38, 56], flat = [-13, -24, 13, 24], path = [[-6, 20], [-2, 5], [3, -10], [4, -23]];
    const M = mountain(S, { top, flat, depth: 240, seed: 2, rough: 1.4, wobble: 16, sheer: 22, spurs: [[260, -420, 130, -30], [-420, -460, 170, 0], [460, -60, 140, -60]], ridges: [[0, 45, 40, 400, 12, 220], [30, -50, 200, -220, 8, 170], [-50, -40, -240, -100, 8, 160]] });
    const { g } = M, worn = (x, z) => Math.max(1 - smooth(1.2, 3.5, segDist(x, z, path)), 1 - smooth(20, 28, Math.hypot(x + 22, z + 42)), 1 - smooth(8, 13, Math.hypot(x - 4, z + 28)));
    // the forest below has been felled in great scars
    const bare = (x, z) => smooth(0.5, 0.56, fbm(x * 0.006 + 4, z * 0.006, 3));
    const L = dressLand(S, M, { grass: 0.75, worn, cz: -10, core: 75, turf: 0xc8c0a0, wood: 0x24301f, wood2: 0x4a4424, bare, soil: 0xb0a090 });
    buttress(L, M, [[34, 40], [34, -20], [30, -68], [-10, -74], [-50, -66], [-54, 0]], { n: 36, r: [4, 9], drop: [40, 100], seed: 2 });
    stones(L, g, 80, -45, -60, 30, 45, { avoid: (x, z) => worn(x, z) > 0.2 || M.edge(x, z) > -2 || outside(x, z, [-10, -22, 10, 22]) < 0 && Math.abs(x) < 8 });
    conifers(S, 2200, -700, -900, 700, 300, g, { s: 1.7, tint: 0x8a9488, avoid: (x, z) => M.edge(x, z) < 25 || bare(x, z) > 0.4 });
    conifers(S, 30, -48, -60, 30, 50, g, { s: 0.8, near: 200, seed: 9, avoid: (x, z) => M.edge(x, z) > -3 || M.edge(x, z) < -10 || z < 0 });
    cloudDeck(S, -140, { amp: 90, scale: 1800, lit: 0xffc0a0, dark: 0x48557a, gain: 1.1, cover: 0.36 });
    wisps(S, [[100, -50, -100, 90, 20], [-120, -60, -160, 110, 26], [160, -80, -260, 160, 36], [-60, -70, -200, 120, 26]], { c: 0xc0a0a8, a: 0.35 });
    S.zone(-10, -22, 10, 22);
    dishAt(S, -22, -42, 2.6, 1.4, -0.6); apron(S, -22, -42, 1.4, { lit: false }); gantry(S, [-3, -32], [-10, -36], 4.5);
    const q = quarters(S, -21, 12, E, { w: 18, d: 7, floors: 2, lit: 0.15, solid: false, slogan: 'slogan4' });
    quarters(S, -30, -12, 1.3, { w: 12, d: 7, lit: 0.2, solid: false, seed: 3 });
    quarters(S, 21, 8, -E, { w: 12, d: 6, lit: 0.1, solid: false, seed: 4, sign: 'p_mon' });
    if (q) smoke(S, q.flue[0], q.top + 2.5, q.flue[1], { size: 1, rate: 1.5, life: 7, up: 1.2, a: 0.25 });
    controlBlock(S, 5, -29.5, 0, { w: 14, d: 9, doorX: -1, lit: 0.6, solid: false });
    // pebble path between whitewashed stones
    slabPath(S, path, 2.6, () => 0, { mat: 'gravel', c: 0xb0aaa0, gap: 0, len: 1 });
    if (!S.dry) { const cv = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(p[0], 0, p[1]))); for (let i = 0; i < 70; i++) { const p = cv.getPointAt(i / 70), t = cv.getTangentAt(i / 70); for (const s of [-1.5, 1.5]) S.k.ball('matte', 0xd8d4cc, p.x + t.z * s, 0.03, p.z - t.x * s, 0.16, { sy: 0.7, n: 6 }); } }
    for (const [x, z, a] of [[-7.5, 10, 1.9], [4.5, 0, -1.3], [-1.5, -13, 1.8]]) yardLamp(S, x, z, a, { p: 14, r: 9 });
    meadow(S, 2600, -30, -40, 28, 40, g, { h: 0.5, c: 0xd0c8b0, c2: 0xa8b090, avoid: (x, z) => worn(x, z) > 0.3 || M.edge(x, z) > -1 });
    undergrowth(S, 120, -40, -50, 30, 40, { kinds: ['tuft', 'bush'], ground: g, s: 0.8, tint: 0xa0a080, avoid: (x, z) => worn(x, z) > 0.1 || Math.abs(x) < 9 });
    S.prop('watchtower', 22, -14, 0, undefined, { solid: false }); S.extra('soldier67', 8, -22, -0.3, 'dazed');
    wireFence(S, 14, -24, 28, -24, { solid: false, g }); prop(S, 'rcsandbags', 11.5, -21, -0.3, undefined, { solid: false }); prop(S, 'rcsentry', 12.5, -25.5, 0, 0x8a8c80, { solid: false });
    prop(S, 'rctransformer', 17, -34, 0.3); prop(S, 'rctransformer', 17.5, -38, 0.3); prop(S, 'rcmast', 20, -52, 1, undefined, { solid: false });
    prop(S, 'rcjeep', -13.5, -6, 0.4, OLIVE); stores(S, 13, -6, -1.4, 4); prop(S, 'rcdrum', -12.5, 2, 1);
    powerLine(S, [[27, 30], [28, 6], [27, -18]], g);
    S.start(-6, 18, face(-6, 18, 4, -22)); S.spot('door', 4, -22.5, 1.4, { r: 2 }); S.L.speed = 1.2;
    S.cam('open', [9, 3.2, 30], [-8, 12, -40], 58);
  },

  cliff(S) {
    S.setMood('day', { az: 115, el: 32, fog: 0.00045, fall: 0.0015, cloud: 0.35, exp: 0.9 });
    outdoors(S); S.age = 0.4;
    const { M } = brink(S, { seed: 3, grass: 0.85, path: [[8, 16], [5, 6], [1, -2], [-5, 2]] });
    const { g } = M;
    S.zone(-12, -4, 12, 14);
    dishAt(S, 30, 34, -2.4, 1.3, 0); apron(S, 30, 34, 1.3, { lit: false });
    // a guard rail on the trodden stretch only
    if (!S.dry) {
      for (let x = -12; x <= 12; x += 3) { if (x > 3 && x < 9) continue; S.k.box('concrete', 0xb8b4aa, x, -0.3, -4.8, 0.22, 1.35, 0.22); S.k.box('satin', 0x9a2018, x, 0.8, -4.8, 0.23, 0.15, 0.23); }
      for (const [a, b] of [[-12, 3], [9, 12]]) for (let x = a; x < b; x += 3) tube(S.k, 'metal', 0x4a4a48, [[x, 0.95, -4.8], [x + 3, 0.95, -4.8]], 0.018, { sag: 0.18, n: 4, seg: 6 });
    }
    S.prop('groundcab', -8, 0, 0.4);
    // the cabinet belongs to a line of feeders running back to the antenna
    prop(S, 'rchut', -15.5, 3, 1.2, 0x6a7466, { solid: false }); prop(S, 'rctoolbox', -6.9, 0.9, 0.5, undefined, { solid: false }); prop(S, 'rcdrum', -14, 9, 0.4, undefined, { solid: false });
    if (!S.dry) {
      for (let i = 0; i < 9; i++) S.k.box('concrete', 0x8a877e, -8.6 - i * 0.75, -0.1, -0.6 + i * 0.42, 0.72, 0.14, 0.5, { ry: 0.51 });
      bundle(S.k, [[-8.2, 0.3, -0.3], [-9.5, 0.08, 0.6], [-12, 0.08, 2.5], [-14.5, 0.5, 3.6]], 4, 0.03, 0.08, 3);
      bundle(S.k, [[-16, 2.2, 2], [-18, 0.1, 6], [-16, 0.1, 16], [-4, 0.1, 22], [14, 0.1, 26]], 3, 0.04, 0.1, 4);
      tube(S.k, 'metal', 0xb06a3a, [[-7.7, 0.4, 0.3], [-7.6, 0.05, -1], [-7.2, 0.04, -4.5], [-7.1, -0.2, -6.6], [-7, -3, -7.6], [-7, -16, -9]], 0.02, { n: 5 });
    }
    sign(S, 'warn', -11, 1.5, -4.6, 0.5); if (!S.dry) S.k.box('wood', 0x8a7a68, -11, 0, -4.65, 0.08, 1.8, 0.08);
    prop(S, 'rcyagi', 17, 2, 2.4, undefined, { solid: false }); prop(S, 'rccoil', 10.5, 9, 0, undefined, { solid: false });
    powerLine(S, [[-22, 6], [-24, 26], [-10, 44]], g);
    quarters(S, -22, 30, 2.5, { w: 15, d: 7, floors: 2, lit: 0, solid: false }); quarters(S, -4, 40, 3.1, { w: 12, d: 7, lit: 0, solid: false, seed: 2 });
    prop(S, 'rcmast', -40, 22, 0, undefined, { solid: false });
    S.start(-6, 2.5, face(-6, 2.5, -8, 0)); S.mark('a', 2, -2.6); S.spot('cab', -8, 0, 1.1); frame(S, 'tune', -7.4, 1.7, 1.2, 0.9, 0.56, face(-6, 2.5, -8, 0)); S.spot('edge', 0, -2.5, 1.5, { r: 1.2, a: E });
    S.extra('soldier67', -10.5, 4, 0.8, 'guard'); S.mark('path', 8, 12, N, { to: 'pathIn', pace: 2.2 }); S.mark('pathIn', 1.5, -0.6); S.mark('exitFor', 6, 13.5, 0);
    S.cam('open', [-13, 6.5, 6], [10, -6, -16], 58);
  },

  cliffedge(S) {
    S.setMood('overcast', { az: 200, el: 30, fog: 0.0008, fall: 0.002, sunK: 1.7, sun: '#e4e8f0', sat: 0.8, exp: 1.1, cloud: 0.85, top: '#4a5462', hor: '#a8b0b8', wet: 0.2 });
    outdoors(S); S.age = 0.55;
    const { M } = brink(S, { seed: 4, grass: 0.7, path: [[-4, 16], [-8, 10], [2, 2], [5, -3]], cloud: true, wide: 2 });
    const { g } = M;
    S.zone(-14, -5, 14, 16);
    dishAt(S, 34, 38, -2.4, 1.3, 0); apron(S, 34, 38, 1.3, { lit: false });
    S.prop('groundcab', -10, 8, 0.8); S.spot('cabinet', -10, 8, 1.1);
    prop(S, 'rchut', -17.5, 9, 1.4, 0x5e685e, { solid: false }); prop(S, 'rctoolbox', -11.3, 9.6, 1, undefined, { solid: false });
    S.prop('ironpost', 6, -3.5);
    S.spot('post', 3, 0.5, 1.2, { r: 2, a: face(3, 0.5, 6, -3.5) }); S.spot('rope', 5.2, -4.2, 0.8, { r: 1.6, a: N });
    if (!S.dry) {
      S.k.cyl('concrete', 0x8a877e, 6, -0.2, -3.5, 0.4, 0.32, { r2: 0.32 });
      for (const s of [-1, 1]) S.k.rod('metal', 0x3a3634, [6, 0.6, -3.5], [6 + s * 0.7, 0, -2.8], 0.03, 5);
      tube(S.k, 'fabric', 0xc8b890, [[6, 0.75, -3.5], [6.1, 0.4, -5], [6.2, 0.06, -6.3], [6.25, -0.4, -7.2], [6.3, -6, -8.4], [6.3, -30, -11]], 0.028, { n: 6, seg: 30 });
      // the earth wire leaves the cabinet and goes over the lip
      tube(S.k, 'metal', 0xa8683a, [[-10.2, 0.5, 7.7], [-9, 0.04, 5], [-3, 0.04, 0], [3.5, 0.04, -4.5], [4, 0.03, -6.4], [4.1, -1, -7.4], [4.2, -8, -8.6], [4.2, -16, -10]], 0.022, { n: 5, seg: 40 });
      for (const [x, z] of [[-9, 5], [-3, 0], [3.5, -4.5]]) { S.k.box('wood', 0x6a5a48, x, 0, z, 0.07, 0.35, 0.07); S.k.cyl('gloss', 0xdddddd, x, 0.3, z, 0.04, 0.08); }
      bundle(S.k, [[-10.4, 0.3, 8.2], [-13, 0.06, 9], [-16.3, 0.6, 9.5]], 4, 0.03, 0.08, 5);
      S.k.box('wood', 0x7a6a58, 9, 0, -4.6, 0.09, 1.7, 0.09);
    }
    sign(S, 'warn', 9, 1.45, -4.54, 0.55); sign(S, 'warn', 9, 1.45, -4.66, 0.55, PI);
    prop(S, 'rcwinch', 9.5, -1.5, 0.3); prop(S, 'rccoil', 7.6, -2.2, 1, undefined, { solid: false }); prop(S, 'rcdrum', -12, -1.5, 0.7);
    prop(S, 'rctrunks', 12, 6, 1.3); prop(S, 'rcyagi', -20, 0, 1, undefined, { solid: false });
    quarters(S, -26, 32, 2.5, { w: 16, d: 7, floors: 2, lit: 0.25, solid: false }); quarters(S, 2, 44, 3.1, { w: 14, d: 7, lit: 0.2, solid: false, seed: 2 });
    powerLine(S, [[-20, 14], [-22, 24], [-14, 40]], g); prop(S, 'rcmast', -44, 26, 0, undefined, { solid: false });
    S.prop('watchtower', 24, 12, 0.4, undefined, { solid: false });
    S.start(-4, 12, face(-4, 12, -10, 8)); S.mark('path', 12, 14, N, { to: 'pathIn', pace: 2.6 }); S.mark('pathIn', 4.6, -1); S.mark('exitFor', 6.5, -4.8, N);
    S.cam('open', [17, 3, -24], [0, -3, -2], 55);
  },

  ruins(S) {
    S.setMood('sunset', { az: 180, el: 7, fog: 0.0006, fall: 0.002 }); S.L.sky = 'last'; S.skyAz = 180; S.moss = 0.8; S.age = 0.9;
    S.skies = { last: { el: 9, fog: 0.0005, fall: 0.0015, sun: '#ffb070', sunK: 3.4, top: '#2c4a80', hor: '#f0b080', glow: '#ff8040', glowK: 0.3, cloud: 0.3, cloudC: '#f0b090', exp: 0.95, rays: 0.35, bloom: 0.05, amb: 0.55, env: 1.2, sat: 1.05, tint: [[0.86, 0.96, 1.14], [1.08, 1.0, 0.9]] }, low: { fog: 0.0006, fall: 0.0015, exp: 1.25, amb: 0.6 } };
    outdoors(S);
    const ramp = (x, z) => -smooth(20, 60, z) * 14;
    const top = [-50, -31, 48, 75], flat = [-14, -27.5, 14, 62];
    const M = mountain(S, { top, flat, ramp, depth: 260, seed: 5, rough: 2.2, wobble: (x, z) => 1.5 + 12 * Math.max(smooth(16, 40, Math.abs(x)), smooth(-20, 0, z)), range: 0.55, clear: (x, z) => (z > 0 ? 1 : 0.2 + 0.8 * smooth(0.15, 0.7, Math.abs(x) / Math.max(1, -z))), ridges: [[0, 70, 30, 400, 12, 220], [-45, 10, -220, -60, 8, 150], [45, 30, 220, 0, 8, 160]] });
    const { g } = M, path = [[2, 60], [3, 40], [-2, 28], [0, 14], [3, 4], [4, -10], [2, -25]];
    const worn = (x, z) => Math.max(0.9 * (1 - smooth(0.5, 1.8, segDist(x, z, path))), 0.7 * (1 - smooth(5, 8, Math.hypot(x + 2, z + 4))));
    const L = dressLand(S, M, { grass: 1, worn, cz: 10, core: 75, turf: 0xd8d0a0, mat: 'grass', col: 0x8a9060, forest: 0.6 });
    buttress(L, M, [[-50, 30], [-48, -28], [0, -32], [46, -28], [48, 30]], { n: 34, r: [3, 8], drop: [30, 90], seed: 5, turf: 1 });
    stones(L, g, 70, -44, -30, 42, 60, { s: [0.2, 1.3], avoid: (x, z) => worn(x, z) > 0.1 || M.edge(x, z) > -1 || (Math.abs(x) < 13 && Math.abs(x - 2) < 9) });
    S.zone(-12, -26, 12, 44, 0, 0, 'z', { fn: g });
    const deck = cloudDeck(S, -75, { amp: 100, scale: 1300, lit: 0xffd0a8, dark: 0x4c5678, gain: 1.25, glow: 1.0 });
    wisps(S, [[-90, -50, -90, 80, 20], [110, -55, -120, 100, 24], [-200, -60, -300, 180, 40], [220, -60, -350, 180, 40]], { c: 0xf0c0a0, a: 0.3 });
    // as the sun goes down its red runs out over the cloud
    let dusk = 0; const c0 = new THREE.Color(0xffd0a8).multiplyScalar(1.25), c1 = new THREE.Color(0xff5a30).multiplyScalar(1.3), d0 = new THREE.Color(0x4c5678), d1 = new THREE.Color(0x4a3050);
    S.onCmd = (c, a) => { if (c === 'sky' && a[0] === 'low') dusk = 0.001; };
    S.tick(dt => { if (dusk > 0 && deck.u) { dusk = Math.min(1, dusk + dt / 5); deck.u.uLit.value.lerpColors(c0, c1, dusk); deck.u.uDark.value.lerpColors(d0, d1, dusk); deck.u.uK.value.z = 1.0 + dusk * 1.5; } });

    // abandoned sentry post, roofless
    const py = g(8, 30); S.solid(8, 30, 3, 3, 0.3);
    ruinShell(S, 8, py, 30, 0.3, 3, 3, 2.8, 11);
    // the footing of the antenna, half taken by creepers
    S.prop('rcfooting', -2, -4, 0.4, undefined, { solid: false, y: -0.45 }); S.solid(-2, -4, 8, 8);
    creepers(S, -2, -4, 3.0, 46);
    undergrowth(S, 50, -8, -10, 4, 2, { kinds: ['bush', 'fern', 'tuft'], s: 0.8, ground: (x, z) => (Math.hypot(x + 2, z + 4) < 4.6 ? 0.2 : 0), avoid: (x, z) => Math.hypot(x + 2, z + 4) > 5.5 || (z > -1 && Math.abs(x + 2) < 2.5) });
    S.spot('base', -2, 1, 1, { r: 2.6 });
    S.prop('tabletstone', 7, 2, -0.6); S.plate('RED COAST 1968–1987', 7 - Math.sin(0.6) * 0.09, 0.65, 2 + Math.cos(0.6) * 0.09, 0.6, -0.6, { bg: null, fg: '#2a2620', wide: 4 }); S.spot('tablet', 7, 2, 0.8);
    // foundations showing through the grass
    for (const [x, z, a, w, d, s] of [[-24, 8, 0.4, 14, 7, 1], [24, -10, -0.3, 12, 8, 2], [-26, -16, 0.1, 10, 6, 3], [22, 16, 1.4, 12, 6, 4]]) footing(S, x, g(x, z), z, a, w, d, s);
    if (!S.dry) {
      const R = rng(8);
      // stumps of fence posts and one leaning pole
      for (let i = 0; i < 12; i++) { const x = -36 + i * 6.5; if (Math.abs(x) < 13) continue; S.k.box('concrete', 0x8a867c, x, g(x, 22) - 0.3, 22, 0.18, R.range(0.6, 2.4), 0.18, { rz: R.range(-0.3, 0.3), rx: R.range(-0.2, 0.2) }); }
      S.k.rod('bark', 0x8a8078, [-17, -0.5, -4], [-15.5, 6.5, -5], 0.13, 7); S.k.rod('bark', 0x8a8078, [-16.8, 5.6, -5.2], [-14.6, 6.1, -4.6], 0.06, 5);
      tube(S.k, 'matte', 0x1a1a1a, [[-14.8, 6, -4.7], [-13, 2, -9], [-14, 0.05, -14]], 0.015, { n: 3 });
    }
    meadow(S, 9000, -34, -31, 34, 54, g, { h: 0.8, c: 0xc8c0a0, c2: 0x90a880, kinds: [0, 1, 2, 1, 0, 2, 1], patchy: 0.3, avoid: (x, z) => worn(x, z) > 0.45 || M.edge(x, z) > -0.5 || Math.hypot(x - 7, z - 2) < 1.1 || Math.hypot(x - 8, z - 30) < 2.3 });
    undergrowth(S, 260, -44, -30, 42, 60, { kinds: ['tuft', 'bush', 'fern'], ground: g, s: 1.1, tint: 0xc0c090, avoid: (x, z) => Math.abs(x) < 13 || M.edge(x, z) > -1 });
    conifers(S, 40, -46, -20, 44, 75, g, { s: 0.9, near: 200, seed: 12, tint: 0xa0a888, avoid: (x, z) => Math.abs(x) < 24 || M.edge(x, z) > -3 || (x > 0 && z < 30) });
    S.start(2.5, 42, N); S.spot('top', 1, 12, 1.5, { r: 3 }); S.spot('brink', 2, -24.5, 1.5, { r: 2, a: N });
    S.spot('sun', 2, -1000, 90, { fy: 0, far: 200 }); S.cam('hold', [4.5, 1.3, -19], [1, 2.6, -40], 45);
    S.L.speed = 0.75; S.cam('open', [13, 4.5, 20], [-2, 1.5, -14], 52);
  },
};

// The secluded lip of the summit, looking north over the drop. A headland on either hand shows the face of the cliff.
function brink(S, { seed, grass, path, cloud = false, wide = 0 }) {
  const top = [-70, -6.5, 70, 80], flat = [-13 - wide, -5.2 - wide * 0.3, 13 + wide, 15 + wide];
  const M0 = mountain(S, { top, flat, depth: 220, seed, rough: 1.6, wobble: x => 0.8 + smooth(14, 40, Math.abs(x)) * 14, sheer: 9, spurs: [[320, -560, 170, -60], [-460, -640, 200, -30]], range: 0.75 });
  // headlands reaching north
  const heads = [[58, -75, 17, -16], [-80, -80, 22, -24], [150, -190, 30, -70]];
  const g = (x, z) => {
    let y = M0.g(x, z); if (z > 0) return y;
    for (const [hx, hz, r, h] of heads) {
      const t = clamp(z / hz, 0, 1), cx = hx * (0.75 + 0.25 * t), q = (Math.hypot(x - cx, (z - hz * t) * 0.9) - r * (1 - t * 0.3)) + (fbm(x * 0.05 + hx, z * 0.05, 3) - 0.5) * 16;
      const cap = h * t - 1 + (fbm(x * 0.08, z * 0.08, 3) - 0.5) * 5, f = q <= 0 ? cap : cap - 220 * (1 - Math.exp(-q / 10)) - (ridged(x * 0.06, z * 0.06, 3) - 0.3) * 20 * smooth(0, 10, q);
      y = Math.max(y, Math.min(f, cap));
    }
    return y;
  };
  const M = { g, edge: M0.edge };
  const worn = (x, z) => Math.max(0.85 * (1 - smooth(0.6, 2.2, segDist(x, z, path))), 0.5 * (1 - smooth(0, 3, z + 6)) * (Math.abs(x) < 14 ? 1 : 0));
  const L = dressLand(S, M, { grass, worn, cz: 0, core: 60, n: 240, clayDepth: 12, clay: 0x7a6450, turf: cloud ? 0xa8b098 : 0xd0d0a8, wood: 0x22321c, wood2: 0x4c5226, crag: 0xc0b8b0 });
  // jointed rock along the lip and down the face
  if (!S.dry) {
    const R = rng(seed);
    for (let i = 0; i < 46; i++) { const x = -60 + i * 2.7 + R() * 2, near = Math.abs(x) < 16, q = near ? R.range(1.5, 3.5) : R.range(3, 7); L.crag(x, -8.5 - q * 0.6 - R() * 2 - (near ? 0 : R() * 6), q, -R.range(30, 80), near ? -R.range(2.5, 7) : -R.range(3, 12), { seed: 300 + i + seed, sx: 1.5, sz: 0.8, ry: R.range(-0.3, 0.3), taper: 0.1, turf: 0.6, bed: R.range(2.5, 5) }); }
    for (const [hx, hz, r] of heads) for (let i = 0; i < 12; i++) { const a = R() * PI * 2, x = hx + Math.cos(a) * r * 0.8, z = hz * R.range(0.4, 1) + Math.sin(a) * r * 0.5, y = g(x, z); if (y < -80) continue; L.crag(x + Math.cos(a) * 4, z + Math.sin(a) * 4, R.range(4, 9), y - 90, y - R.range(2, 10), { seed: 500 + i + hx, turf: 0.8, bed: 7, taper: 0.15 }); }
    for (let i = 0; i < 40; i++) { const x = R.range(-16, 16), z = R.range(-6.8, -5.6) - wide * 0.3; if (Math.abs(x - 5) < 3) continue; L.stone(x, g(x, z), z, R.range(0.15, 0.5), 700 + i); }
  }
  stones(L, g, 60, -50, -5, 50, 50, { s: [0.2, 1.2], seed, avoid: (x, z) => outside(x, z, flat) < 1 });
  conifers(S, 5000, -800, -1100, 800, -20, g, { s: 1.8, tint: 0x90a088, avoid: (x, z) => g(x, z) > -60 });
  conifers(S, 500, -200, -260, 200, -30, g, { s: 1.5, seed: 21, tint: 0x90a088, avoid: (x, z) => g(x, z) > -100 });
  conifers(S, 160, -110, -170, 160, 0, g, { s: 1, near: 130, seed: 22, avoid: (x, z) => g(x, z) < -60 || Math.abs(x) < 30 });
  conifers(S, 40, -70, 20, 70, 80, g, { s: 0.9, near: 100, seed: 23, avoid: (x, z) => Math.abs(x) < 50 && z < 60 });
  if (cloud) { cloudDeck(S, -140, { amp: 80, scale: 1800, lit: 0xb8c0c8, dark: 0x4a5462, gain: 0.9, cover: 0.4, glow: 0.2 }); wisps(S, [[-60, -50, -90, 70, 18], [40, -70, -140, 110, 26], [-150, -80, -250, 160, 36], [150, -90, -300, 160, 36], [0, -100, -400, 240, 50]], { c: 0xa8b0b8, a: 0.45 }); }
  else wisps(S, [[-100, -150, -300, 200, 30], [200, -160, -500, 260, 40], [-300, -140, -600, 300, 40]], { c: 0xd0dce8, a: 0.3 });
  meadow(S, 5000, -35, -7, 35, 35, g, { h: 0.45, c: cloud ? 0xa0a898 : 0xc8ccb0, c2: 0x98a888, kinds: [1, 1, 0, 1, 2], avoid: (x, z) => worn(x, z) > 0.4 || g(x, z) < -1.5 });
  undergrowth(S, 160, -50, -6, 50, 50, { kinds: ['tuft', 'bush', 'fern'], ground: g, s: 0.9, avoid: (x, z) => outside(x, z, flat) < 0 });
  return { M, L };
}

// Walls of a small roofless building, broken down unevenly.
function ruinShell(S, x, y, z, a, w, d, h, seed) {
  if (S.dry) return; const k = S.k, R = rng(seed);
  k.at(x, y, z, a, () => {
    k.box('concrete', 0x77746c, 0, -1.5, 0, w + 0.4, 1.7, d + 0.4);
    for (let s = 0; s < 4; s++) k.at(0, 0, 0, s * PI / 2, () => {
      const n = 6; for (let i = 0; i < n; i++) {
        const u = -w / 2 + (i + 0.5) * w / n, hh = h * clamp(0.35 + 0.65 * vn(i * 0.6 + s * 9 + seed, 1) * 1.3 - (s === 3 ? 0.4 : 0), 0.15, 1);
        if (s === 3 && i > 1 && i < 4) continue;
        if (s === 0 && i > 1 && i < 4) { k.box('brick', 0x9a8c80, u, 0, d / 2, w / n, 1.1, 0.25); if (hh > 2.3) k.box('brick', 0x9a8c80, u, 2.1, d / 2, w / n, hh - 2.1, 0.25, { skip: '' }); continue; }
        k.box('brick', 0x9a8c80, u, 0, d / 2, w / n + 0.01, hh, 0.25);
      }
    });
    k.box('concrete', 0x807c74, 0.4, 1.2, 0.3, 2.6, 0.18, 2.2, { rz: 0.5, rx: 0.2, skip: '' });
    for (let i = 0; i < 14; i++) k.box('brick', 0x8a7c70, R.range(-2.6, 2.6), -0.05, R.range(1.6, 3), 0.24, 0.1, 0.12, { ry: R() * 3, raw: true });
  });
}
// What demolition leaves of a building: a slab, stubs of wall, bent reinforcement.
function footing(S, x, y, z, a, w, d, seed) {
  S.need.add('rubble');
  if (S.dry) return; const k = S.k, R = rng(seed * 13);
  k.at(x, y, z, a, () => {
    k.box('concrete', 0x7e7a70, 0, -1.5, 0, w, 1.75, d);
    for (let s = 0; s < 4; s++) k.at(0, 0, 0, s * PI / 2, () => {
      const L = s % 2 ? d : w, o = (s % 2 ? w : d) / 2 - 0.15, n = Math.round(L / 1.2);
      for (let i = 0; i < n; i++) {
        const u = -L / 2 + (i + 0.5) * L / n, v = fbm(i * 0.35 + s * 7, seed * 3.3, 2), hh = Math.min(1.6, Math.max(0, (v - 0.42) * 6));
        if (hh > 0.15) k.box(s % 2 ? 'brick' : 'concrete', 0x8e887c, u, 0.2, o, L / n + 0.01, hh, 0.3);
        if (i % 4 === 0) { const ph = R.range(0.3, 1.8); k.box('concrete', 0x86827a, u, 0.2, o, 0.45, ph, 0.45); for (let j = 0; j < 3; j++) tube(k, 'rust', 0x886655, [[u - 0.12 + j * 0.12, ph, o], [u - 0.12 + j * 0.12, ph + 0.7, o], [u + R.range(-0.4, 0.4), ph + 1.1, o + R.range(-0.4, 0.4)]], 0.015, { n: 3, seg: 4 }); }
      }
    });
    for (let i = 0; i < 10; i++) k.box('concrete', 0x807c72, R.range(-w / 2, w / 2), 0.15, R.range(-d / 2, d / 2), R.range(0.4, 1.6), R.range(0.2, 0.5), R.range(0.4, 1.2), { ry: R() * 3, rx: R.range(-0.4, 0.4), rz: R.range(-0.4, 0.4) });
  });
  S.prop('rubble', x + w * 0.3, z + d * 0.6, seed, undefined, { y: y - 0.2, solid: false, s: 0.8 });
}
// Creepers climbing a drum.
function creepers(S, x, z, r, n) {
  if (S.dry) return; const R = rng(31), k = S.k;
  for (let i = 0; i < n * (k.lo ? 0.4 : 1); i++) {
    const a = R() * PI * 2; if (Math.sin(a) > 0.75 && Math.abs(Math.cos(a)) < 0.6) continue; // pulled away where she looked
    const hMax = fbm(Math.cos(a) * 1.3 + 5, Math.sin(a) * 1.3, 2) * 9 - 2.2;
    for (let y = 0.1; y < Math.min(hMax, 3.6); y += 0.5) { const b = a + Math.sin(y * 2 + i) * 0.08, q = r - y * 0.04 + 0.12; card(k, 1, R.pick([0x8aa070, 0xa0b080, 0x70885a]), x + Math.cos(b) * q, y, z + Math.sin(b) * q, 1.1, 1.1, -b + PI / 2 + R.range(-0.5, 0.5), R.range(-0.3, 0.3), () => [Math.cos(b), 0.6, Math.sin(b)]); }
  }
}
