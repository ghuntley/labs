// The world of three suns, as the game shows it and as it is.
import { PI, N, E, W, face, THREE, shaft, motes, smoke, smooth, rng, damp, frame, fire, crowd, Fleet, shader, fxMesh, ADD, FOG, globe, starfield, swarm, U } from './common.js';
import { skins, M, PAL, uvk, disc, climate, land, rocks, ranges, arch, fbm, ridge, terrace, geos } from './trisolaris_kit.js';
import { greatPyramid, granary, rubble, band, town } from './trisolaris_build.js';
import { headquarters, precinct, vault, palace } from './trisolaris_alien.js';
import { works, hung, projection } from './trisolaris_works.js';
import { plant, meadow, CELL } from '../gfx/exteriors_flora.js';
import { standard } from './trisolaris_cloth.js';
import { humanComputer } from './trisolaris_qin.js';
import { greatHall, gothicHall, platform, obelisk, banner, cloth, beamsOfLight } from './trisolaris_halls.js';

const STONE = 0xb0a088;
const skyAt = (el, az, d = 1000) => { const e = el * PI / 180, a = az * PI / 180; return [Math.cos(e) * Math.sin(a) * d, Math.sin(e) * d, Math.cos(e) * Math.cos(a) * d]; };
function skySpot(S, name, el, az, far = 250) { const [x, y, z] = skyAt(el, az); return S.spot(name, x, z, y, { fy: 0, far }); }

// Barren plain ringed by eroded ranges.
function plain(S, { pal = PAL.waste, r0 = 150, amp = 250, y = 0, size = 6000, cz = 0, seed = 1, step = 0, flat, mix, mat, keep, n = 220 } = {}) {
  const f = 2.6 / Math.max(900, r0 + 700);
  const g = (x, z) => {
    const d = Math.hypot(x, z - cz); let k = keep ? keep(x, z) : 1;
    const roll = smooth(r0 * 0.45, r0 * 1.3, d) * (fbm(x * 0.012 + seed, z * 0.012, 3) - 0.35) * Math.min(14, r0 * 0.06 + 3);
    return y + k * (Math.max(roll, -1.5 * smooth(r0 * 0.5, r0, d)) * (flat ? 0.3 : 1) + ranges(x, z, { r0, r1: r0 + Math.max(700, amp * 2.6), amp: amp * 1.25, f, seed, step, cz }));
  };
  land(S, g, pal, { cz, size, n, warp: 2.3, core: 0.04, mix, mat: { far: Math.max(1, r0 / 300), band: 10 + r0 / 60, scale: r0 > 800 ? 3 : 1, ...mat } });
  S.barren = true; S.L.surface = 'sand'; S.L.amb = 'wind'; S.L.camDist = 1.25;
  return g;
}
// Buttes and spires standing out on the plain before the ranges.
function outcrops(S, K, g, n, r0, r1, s0, s1, { seed = 5, avoid, kinds = ['butte', 'spire', 'crag', 'hoodoo'], arc = [-PI, PI] } = {}) {
  if (S.dry) return; const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = R.range(...arc), d = R.range(r0, r1), s = R.range(s0, s1), kind = R.pick(kinds), x = Math.sin(a) * d, z = Math.cos(a) * d, hk = R.range(0.8, 1.8), ry = R() * 6;
    if (avoid?.(x, z)) continue;
    const wide = kind === 'butte' ? 1.8 : kind === 'spire' ? 0.6 : 1;
    K.add(x, g(x, z) - s * 0.1, z, s * wide, s * hk * (kind === 'spire' ? 2.6 : kind === 'hoodoo' ? 2.4 : 1.2), { kind, seed: i + seed * 50, ry, far: d > 120, sx: R.range(0.8, 1.5), beds: 7 });
  }
}
// Dust drifting low across open ground.
function spindrift(S, { col = 0x9a8c7c, rate = 2, a = 0.1, size = 2.5, y = 0.6 } = {}) {
  const R = rng(77);
  S.tick((dt, t, cam, fx) => { if (!fx?.drift) return; for (let i = fx.many(rate, dt); i > 0; i--) fx.drift(cam.position.x + R.range(-30, 20), y + R() * 0.8, cam.position.z + R.range(-35, 10), { col, a, size: size * R.range(0.7, 1.4), sp: R.range(2.5, 4.5) }); });
}
// A bronze bowl of fire on three legs.
function bowl(S, x, z, { y = 0, s = 1.15, ...o } = {}) { S.prop('tb_firebowl', x, z, x + z, undefined, { y, s, solid: !y && !!S.L.zoneAt(x, z, 1) }); return fire(S, x, y + 1.12 * s, z, 0.62 * s, { smoke: 0.45, c: 0xffa060, ...o }); }
// A torch on a wall facing along `a`.
function torch(S, x, y, z, a, light) {
  S.prop('tb_sconce', x, z, a, undefined, { y, s: 1.6, solid: false });
  const fx = x + Math.sin(a) * 0.56, fz = z + Math.cos(a) * 0.56;
  if (light) return fire(S, fx, y + 0.85, fz, 0.4, { r: 9, p: 14, smoke: 0.3, ...light });
  S.tick((dt, t, cam, F) => { if (F) { F.fire(fx, y + 0.85, fz, 0.36, dt, TORCH); F.sprite(fx, y + 1.1, fz, 0.9, 0xff8a40, 0.18); } });
}
const TORCH = { smoke: 0, embers: 0.3 };
const HALL = ['ashlar', 'slabs', 'frieze', 'glyphs', 'banners'];
const FINE = { ashlar: { scale: 0.75, depth: 0.6 }, glyphs: { scale: 0.8, depth: 0.5 }, slabs: { scale: 0.8 } };
// The flat top of a pyramid high above the plain.
function summit(S, half = 9, H = 120, c = STONE, landO = { r0: 1400, amp: 500, size: 9000 }) {
  const w = half * 2 + H * 2.2;
  S.k.box(M.slabs, c, 0, -1, 0, half * 2, 1, half * 2, { skip: 'b' });
  greatPyramid(S, 0, -H, 0, w, H - 0.4, { c, style: 'egypt', cap: 0, top: half * 2 + 0.4, courses: 80, stair: false, wear: 0.5, gate: false });
  S.zone(-half + 0.5, -half + 0.5, half - 0.5, half - 0.5);
  const g = plain(S, { y: -H, ...landO }); S.L.surface = 'hard'; S.refl = null;
  return g;
}
function monument(S, { swing = 0, z = -160 } = {}) {
  S.setMood('dusk', { fog: 0.0008, fall: 0.002, hdri: 'dusk' }); S.L.sky = 'moon'; S.skyAz = 180; S.skyOver = { fog: 0.0008, fall: 0.002 };
  skins(S, ['land', 'alloy', 'deck', 'machined', 'screens'], { machined: { scale: 3, metal: 0.4 } }); climate(S, {});
  const g = plain(S, { pal: PAL.moon, r0: 450, amp: 200, step: 30, seed: 4 });
  { const K = rocks(S, PAL.moon); outcrops(S, K, g, 22, 320, 800, 10, 26, { kinds: ['spire', 'crag', 'butte'], avoid: (x, z) => z < -200 && Math.abs(x) < 300 }); K.done(); }
  precinct(S, z);
  S.zone(-12, -12, 12, 10);
  const M = S.live('mon', 'tb_monument', 0, 0, z, 0, undefined, 1.1, { shadow: false });
  const st = { amp: swing, ph: 0 };
  S.tick((dt, t, cam, fx, g) => { st.amp = damp(st.amp, st.want ? st.want(g) : swing, 0.8, dt); st.ph += dt * (0.9 + Math.sin(t * 0.13) * 0.15); M.obj.userData.parts.bob.rotation.z = Math.sin(st.ph) * st.amp; });
  skySpot(S, 'moon', 24, 165, 330); S.spot('press', 0, z, 60, { fy: 0, far: 100 });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) S.prop('tb_lumen', s * 9.5, -34 - i * 14, 0, undefined, { solid: false, s: 1.3 });
  S.L.surface = 'hard'; S.cam('open', [16, 3.5, 26], [0, 78, z], 62);
  return st;
}
// A ring around the planet, seen edge-on across the sky.
function orbitRing(S, layer) {
  const build = () => {
    // the accelerator: a segmented hoop with three fusion plants whose radiators glow dull red
    const m = shader(S, 'uniform float uK; void main(){ float x = vU.x * 720., seg = step(.12, fract(x)), p = .55 + .45 * sin(vU.x * 90. - uTime * 2.); float node = exp(-pow((fract(vU.x * 3.) - .5) * 160., 2.)); float bead = pow(.5 + .5 * sin(vU.x * 18.85 - uTime * 1.5), 40.); gl_FragColor = vec4((vec3(.5, .72, 1.) * (.5 + .5 * seg) * p * 1.6 + vec3(.8, .9, 1.) * bead * 3. + vec3(1., .3, .12) * node * 6.) * uK, 1.); }', { uK: { value: 1 } }, { ...ADD, side: THREE.DoubleSide });
    const o = fxMesh(new THREE.TorusGeometry(3000, 9, 6, 360), m); o.rotation.set(-0.85, 0, 0.3); o.position.set(0, -300, 0);
    const halo = fxMesh(new THREE.TorusGeometry(3000, 40, 6, 200), shader(S, 'uniform float uK; void main(){ float f = abs(dot(normalize(vN), normalize(cameraPosition - vW))); gl_FragColor = vec4(vec3(.3, .5, 1.) * f * f * f * .18 * uK, 1.); }', { uK: m.uniforms.uK }, ADD)); o.add(halo);
    (layer ? S.layers[layer].group : S.group).add(o); if (layer) S.ticks.push(() => { m.uniforms.uK.value = S.lv(layer); });
  };
  if (layer) S.layer(layer, () => {}, { rate: 0.5 });
  S.after(build);
}
// A chamber of Trisolaris.
function chamber(S, R, H, o = {}) {
  S.setMood('alien', { fog: 0.008, exp: 1.9, top: '#141a22', hor: '#2a323c', gnd: '#101216', sun: '#c8d4e4', sunK: 1.2, amb: 0.9, env: 1.8, wet: 0.12, sat: 0.9, field: 3.5, tint: [[0.93, 1, 1.08], [1.03, 1, 0.97]], rim: [0.3, 0.4, 0.55] }); S.style('none', 0.2);
  skins(S, ['alloy', 'deck', 'screens', 'machined', ...(o.more || [])], { alloy: { glow: o.c || 0x8ab8e0, gain: 0.5, scale: 0.6 }, deck: { scale: 0.8 } });
  return vault(S, R, H, o);
}
// Stars and a far horizon seen through the windows of a sealed room.
function beyond(S, c = 0x30406a) {
  starfield(S, 1500, (R, p, col) => { const a = R() * 6.28, y = R.range(-0.1, 0.9), r = Math.sqrt(1 - y * y); p[0] = Math.sin(a) * r * 300; p[1] = y * 300; p[2] = Math.cos(a) * r * 300; col.setHSL(R.range(0.05, 0.65), 0.4, R.range(0.3, 0.9)); }, { size: 1.2, gain: 1.2 });
  S.after(() => {
    const m = shader(S, `uniform vec3 uC; void main(){ vec3 d = normalize(vW); float n = texture2D(tC, vec2(atan(d.z, d.x) * .6, .3)).r; float hill = .02 + (n - .4) * .25;
      vec3 c = uC * exp(-max(d.y, 0.) * 7.) * .5 + uC * .04; float neb = texture2D(tC, d.xz / (abs(d.y) + .5) * .4).g; c += vec3(.10, .06, .12) * smoothstep(.5, .8, neb) * .5;
      if (d.y < hill) c = vec3(.004, .005, .008) + uC * .05 * smoothstep(hill - .05, hill, d.y);
      gl_FragColor = vec4(c, 1.); }`, { uC: { value: new THREE.Color(c) } }, { side: THREE.BackSide, depthWrite: false });
    const o = S.add(fxMesh(new THREE.SphereGeometry(400, 32, 16), m, -5)); o.renderOrder = -5;
  });
}

export const TRISOLARIS = {
  waste(S) {
    S.setMood('reddawn', { hdri: 'dusk' }); S.L.sky = 'dawn'; S.skyAz = 165;
    S.skies = { dawn: { lightAz: 55, el: 18, exp: 1.1, sunK: 3, amb: 0.35, env: 0.9, contrast: 1.1 }, giant: { lightAz: 50, el: 22, contrast: 1.1 }, dusk: { lightAz: 30, el: 12 }, stable: { lightAz: 45 } };
    skins(S, ['land', 'ashlar', 'frieze']); climate(S, { react: true });
    const road = z => Math.sin(z * 0.045) * 3.2 * smooth(20, -20, z);
    // a dry valley between terraced walls, opening north toward the pyramid
    const g = (x, z) => {
      const out = Math.max(Math.abs(x) - 18, z - 28, -305 - z); if (out <= 0) return 0;
      const open = smooth(-250, -700, z), side = Math.abs(x + (fbm(z * 0.004, 3.3, 2) - 0.5) * 60) + (fbm(x * 0.01, z * 0.01, 3) - 0.5) * 50;
      const near = smooth(0, 22, out) * (fbm(x * 0.03, z * 0.03, 4) - 0.3) * 5;
      const wall = smooth(70 + open * 250, 330 + open * 500, side);
      const h = wall > 0 ? terrace(wall * (20 + 150 * fbm(x * 0.005 + 3, z * 0.005, 4)) * (0.5 + 0.9 * ridge(x * 0.009, z * 0.009, 5)), 18, 0.5) : 0;
      const back = z > 60 ? smooth(60, 500, z) * 160 * ridge(x * 0.004, z * 0.004, 4) : 0;
      const far = smooth(900, 2200, Math.hypot(x, z + 300));
      return near + h + back + (far > 0 ? far * 420 * ridge(x * 0.0011 + 4, z * 0.0011, 5) * (0.35 + 0.65 * smooth(100, 900, Math.abs(x))) : 0);
    };
    land(S, g, PAL.waste, { cz: -130, sx: 5000, sz: 5000, n: 200, nz: 260, warp: 2.6, core: 0.03, mat: { band: 5, tilt: [0.06, 0.03] },
      mix: (x, y, z, o) => { const d = Math.abs(x - road(z)); const on = 1 - smooth(1.2, 3.5, d); o.sand = 0.42 + on * 0.5 + smooth(14, 40, Math.abs(x)) * 0.3; o.c.setScalar(1 - on * 0.15); } });
    S.zone(-16, -290, 16, 20); S.barren = true;
    const K = rocks(S, PAL.waste, { band: 1.6, tilt: [0.08, 0.03], far: { band: 9, scale: 3 } });
    if (!S.dry) {
      const R = rng(7);
      // authored landmarks along the way
      const hero = [[-30, -34, 6.5, 22, 'spire'], [-38, -46, 4, 15, 'spire'], [-33, -52, 3, 9, 'spire'], [40, -75, 9, 16, 'crag'], [-62, -135, 16, 30, 'butte'], [44, -165, 5, 24, 'hoodoo'], [54, -176, 4, 17, 'hoodoo'], [50, -158, 3, 11, 'spire'], [-42, -225, 7, 36, 'spire'], [70, -270, 20, 38, 'butte'], [-75, -320, 14, 44, 'crag'], [-40, 40, 8, 10, 'crag'], [130, -60, 22, 40, 'butte']];
      hero.forEach(([x, z, r, h, kind], i) => { K.add(x, g(x, z) - 1, z, r, h, { kind, seed: i + 1, ry: i, sx: 1.2, lean: [R.range(-3, 3), R.range(-3, 3)], detail: 1.3 }); K.talus(x, z, r * 1.2, 14, 1.6, g, i + 1); });
      arch(K.near, -70, g(-70, -95) - 2, -95, 40, 24, 6, { ry: 1.0, detail: K.det });
      arch(K.far, 120, g(120, -420) - 4, -420, 90, 70, 13, { ry: -0.5, seed: 8, detail: K.det });
      for (let i = 0; i < 46; i++) { const s = R() < 0.5 ? -1 : 1, x = s * R.range(24, 110), z = R.range(-420, 70), r = R.range(1.5, 6); if (s > 0 && z > -15 && x < 70) continue; K.add(x, g(x, z) - 0.4, z, r, r * R.range(0.7, 2.2), { kind: R.pick(['crag', 'crag', 'spire', 'stone']), seed: 100 + i, ry: R() * 6, sx: R.range(1, 1.8), detail: 0.7 }); }
      for (let i = 0; i < 30; i++) { const s = i % 2 ? 1 : -1, x = s * R.range(120, 700), z = R.range(-1300, 200), r = R.range(18, 60); if (z < -500 && Math.abs(x) < 200) continue; const kind = R.pick(['butte', 'butte', 'spire', 'crag']); K.add(x, g(x, z) - 5, z, kind === 'spire' ? r * 0.5 : r, r * R.range(1.2, 2.6), { kind, seed: 300 + i, far: true, beds: 8, ry: R() * 6, sx: 1.4 }); }
      // stones strewn over the valley floor, thicker toward its sides
      for (let i = 0; i < 520 * S.dens; i++) { const x = R.range(-30, 30), z = R.range(-310, 35), d = Math.abs(x - road(z)); if (d < 2.5 || R() > 0.25 + d / 25) continue; const r = 0.06 + R() ** 4 * (Math.abs(x) > 15 ? 1.1 : 0.35); K.stone(x, g(x, z), z, r, { seed: i, ry: R() * 6, sx: R.range(0.8, 1.6), sy: R.range(0.5, 1) }); }
      for (let i = 0; i < 16; i++) { const x = (i % 2 ? 1 : -1) * R.range(11, 34), z = 10 - i * 19 + R.range(-6, 6); plant(S.k, 'snag', x, g(x, z) - 0.15, z, { ry: R() * 6, s: R.range(0.5, 0.85), R, lod: S.k.lo ? 2 : 1, c: [0.8, 0.75, 0.7] }); }
      for (let i = 0; i < 9; i++) { const z = -12 - i * 34, x = road(z) + (i % 2 ? 4.5 : -4.5); if (Math.abs(z + 100) < 8) continue;
        // a waymark of piled stones
        const cx = Math.abs(x) < 9 ? x + Math.sign(x || 1) * 6 : x; let y = 0;
        for (let k = 0; k < 6; k++) { const r = 0.6 - k * 0.075; K.scan(cx + R.range(-0.05, 0.05), y, z + R.range(-0.05, 0.05), r, { h: 0.3 - k * 0.02, seed: i * 10 + k, kind: ['long', 'round', 'pale', 'block'][k % 4], sink: 0.15, tilt: 0.06 }); y += 0.22 - k * 0.015; }
        K.talus(cx, z, 0.6, 6, 0.25, undefined, i + 40);
      }
      // boulders fallen along the foot of the valley sides
      for (let i = 0; i < 40; i++) { const s = i % 2 ? 1 : -1, x = s * R.range(17, 30), z = R.range(-300, 30), r = R.range(0.7, 2.2); if (s > 0 && z > 5 && x < 24) continue; K.scan(x, g(x, z), z, r, { seed: 900 + i }); }
      const G = geos(S);
      for (const [x, z, s, k] of [[-95, -330, 1.6, 0], [110, -380, 2, 1], [-150, -520, 2.6, 2], [190, -600, 3, 0], [-70, 60, 1.2, 1]]) granary(G, x, g(x, z) - 1, z, s, face(x, z, 0, -100), { kind: k, R, c: 0x9a8c7c, q: 0.5 });
      rubble(G, -22, 0, -60, 6, 9, 1.6, 0x9a8c7c, 3, g); rubble(G, 24, 0, -200, 7, 10, 2, 0x9a8c7c, 4, g);
      G.done();
    }
    meadow(S, { box: [-34, -300, 34, 30], n: 9000, cell: CELL.dry, h: [0.25, 0.6], ground: g, chunk: 60, fade: 90, c0: [0.75, 0.68, 0.58], c1: [0.55, 0.5, 0.45], at: (x, z) => smooth(3, 8, Math.abs(x - road(z))) * smooth(0.5, 0.68, fbm(x * 0.08, z * 0.08, 3)) * 0.7 });
    greatPyramid(S, 0, -5, -1500, 620, 400, { c: 0x9a8e80, courses: 70, faces: [0, 1, 3], detail: 0.7 });
    spindrift(S);
    const sh = S.L.shelters = [];
    const hearth = (x, z) => { S.prop('tb_hearth', x, z, x, undefined, { s: 1.3, solid: false }); fire(S, x, 0.25, z, 1.15, { r: 12, p: 30, far: 130 }); sh.push({ x, z, kind: 'fire', r: 3.6 }); };
    // shade falls away from the sun, which stands to the north
    const shade = (x, z, s = 4) => {
      const bx = x - 1, bz = z - s - 1; S.solid(bx, bz, s * 1.5, s * 1.5);
      // an undercut stack whose cap throws shade southward
      K.add(bx, -0.3, bz, s * 0.95, s * 2.6, { kind: 'shelf', seed: Math.abs(z | 0), lean: [0.6, s * 0.55], sx: 1.3, sz: 0.85, detail: 1.5, beds: 7 });
      K.add(bx - s * 0.9, -0.3, bz - s * 0.5, s * 0.5, s * 1.3, { kind: 'crag', seed: Math.abs(z | 0) + 5 });
      K.talus(bx, bz - s * 0.4, s, 10, 0.6, undefined, Math.abs(z | 0));
      S.flat('shade', x, 0.02, z, 9, 9); sh.push({ x, z, kind: 'shade', r: 4 }); };
    S.start(0, 14, N); S.mark('a', 1, -6); S.mark('b', -0.8, -7);
    hearth(5, -28); hearth(-5, -52); hearth(4, -76); S.spot('fire1', 3, -74, 1.5, { r: 3.5 });
    shade(-6, -100, 3); shade(5, -128, 6); S.spot('shade', 5, -128, 1.5, { r: 3.5 });
    S.L.arrive = { shade: [['follower', 'f2']] }; S.mark('f2', 7, -126.5);
    S.layer('husk', () => S.prop('husk', 7, -126.5, 0.6)); S.spot('husk', 7, -126.5, 0.3);
    for (const [z, s] of [[-152, 1], [-180, -1], [-208, 1], [-236, -1], [-260, 1]]) { hearth(-5 * s, z - 2); shade(6 * s, z, 3); } hearth(0, -280);
    S.spot('camp', 0, -277, 1.5, { r: 4 });
    S.prop('huskpile', -3, -282, 0.4); S.prop('cart', 4, -283, 0.5);
    S.prop('tb_waytent', -7, -286, 0.7, undefined, { solid: false }); S.prop('tb_waytent', 8, -288, -0.6, undefined, { solid: false }); S.prop('tb_waytent', -13, -36, 1.2, undefined, { solid: false }); S.prop('tb_waytent', -12, -80, 1.3, undefined, { solid: false });
    K.done();
    S.L.surface = 'sand'; S.L.amb = 'wind'; S.L.camDist = 1.3; S.weather = true;
    S.cam('open', [8, 2, 22], [0, 6, -60], 50);
  },
  zhaoge(S) {
    S.setMood('golden', { hdri: 'golden' }); S.L.sky = 'stable'; S.skyAz = 120; S.skyOver = { fog: 0.0005, fall: 0.002 }; S.skies = { stable: { lightAz: -55, el: 20, sunK: 3.4, contrast: 1.08 } };
    skins(S, ['land', 'ashlar', 'frieze', 'slabs', 'glyphs', 'banners']); climate(S, {});
    const g = plain(S, { pal: PAL.zhao, r0: 520, amp: 380, step: 45, seed: 2 }); S.zone(-10, -40, 10, 30);
    { const K = rocks(S, PAL.zhao); outcrops(S, K, g, 22, 480, 900, 20, 50, { kinds: ['butte', 'crag', 'spire'] }); K.done(); }
    greatPyramid(S, 0, 0, -270, 420, 280, { c: 0xb09c80, courses: 64, gate: false, wear: 0.5 });
    gateway(S, 0, -52);
    for (const s of [-1, 1]) {
      bowl(S, s * 7, -38, { r: 12, p: 20, s: 1.6 }); standard(S, s * 13, -40, s > 0 ? PI : 0, 1, 2, { solid: false });
      // guardians keep the processional way
      for (let i = 0; i < 3; i++) { S.prop('tb_guardian', s * 13, 8 - i * 18, -s * E, undefined, { s: 1.3, solid: false }); if (i < 2) bowl(S, s * 11.5, -1 - i * 18, { r: 10, p: 12, s: 1.3 }); }
    }
    S.k.floor(M.slabs, 0xb0a490, 0, 0.03, 10, 9, 104);
    const R = rng(3), live = []; S.need.add('soldier');
    for (let i = 0; i < 26; i++) {
      const s = i % 2 ? 1 : -1, x = s * (40 + (i >> 1) % 4 * 55 + R.range(0, 15)), z = 40 - (i >> 3) * 70 - R.range(0, 30) - (Math.abs(x) < 100 ? 0 : 60), sc = R.range(0.9, 1.6);
      if (z < -50 && Math.abs(x) < 230) continue;
      const ry = R.range(-0.3, 0.3) + (s > 0 ? -0.5 : 0.5); if (i < 8) live.push(S.live('sw' + i, 'tb_pendulum', x, 0, z, ry, undefined, sc)); else S.prop('tb_pendulum', x, z, ry, undefined, { s: sc, solid: false });
      crowd(S, 14, x - 12, z - 12, x + 12, z + 12, { at: [x, z], real: 0, kind: 'soldier', cols: [0x3a3028, 0x5a4a38], seed: i });
    }
    S.tick((dt, t) => live.forEach((p, i) => { p.obj.userData.parts.bob.rotation.z = Math.sin(t * 0.8 + i * 0.05) * 0.16; }));
    if (!S.dry) { const G = geos(S);
      for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, x = s * R.range(30, 260), z = i < 10 ? R.range(60, 220) : R.range(-200, 0); const X = i < 10 ? x : s * R.range(260, 420); granary(G, X, 0, z, R.range(1, 1.8), face(X, z, 0, 0), { kind: i % 3, R, q: 0.6 }); }
      // a precinct wall with towers, broken where the way passes
      const st = G(M.ashlar);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 8; i++) { const x = s * (232 + i * 30), z = -150; st.color(0xa08e74, 0.9 + R() * 0.15); st.box(x, -1, z, 30, 13, 6, { tz: 1.2 }); for (let j = 0; j < 8; j++) st.box(x - 13 + j * 3.7, 12, z, 2, 1.8, 3.6); if (i % 2 === 0) { st.color(0x96846c); st.box(x, -1, z, 12, 22, 12, { tx: 1.4 }); st.box(x, 21, z, 10.4, 1.4, 10.4, { skip: '' }); } }
        rubble(G, s * 34, 0, -30, 8, 12, 2, 0xa08e74, 7 + s); rubble(G, s * 60, 0, -52, 14, 16, 3.5, 0xa08e74, 17 + s);
      }
      const cl = cloth(S); for (const s of [-1, 1]) banner(cl, s * 9, 16, -42.0, 3.4, 12, 0, 1, { fold: 0.1 });
      G.done(); }
    lakes(S, 0.15, 10, 330, 480, 8);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) S.extra('qinsoldier', s * 5.5, -10 - i * 8, -s * E, 'guard');
    S.start(0, 26, N); S.mark('a', 1.5, 23); S.L.lead = true; S.spot('gate', 0, -38, 2, { r: 3 }); S.L.speed = 1.5;
    S.cam('open', [-20, 4, 50], [10, 80, -200], 60);
  },
  pyramid(S) {
    greatHall(S, 'zhou'); skins(S, [...HALL, 'wheel'], { ...FINE, wheel: { glow: 0xffa040, gain: 0.25 } });
    S.prop('tb_seat', 0, -15, 0, undefined, { y: 0.7, solid: false, s: 1.25 });
    for (const s of [-1, 1]) { bowl(S, s * 4.5, -7.5, { r: 14, p: 30 }); bowl(S, s * 5.5, 0, { r: 12, p: 22 }); bowl(S, s * 5.5, 10, { r: 12, p: 22 }); }
    // the cauldron in its corner
    S.prop('tb_ding', 9.4, -3, E, undefined, { s: 0.95 }); fire(S, 9.4, 0.15, -3, 1.0, { r: 14, p: 30, c: 0xffa060, smoke: 0, embers: 1.5, tall: 0.7 }); smoke(S, 9.4, 2.9, -3, { size: 0.9, rate: 4, col: 0xc8c0b8, a: 0.22, up: 1.3 });
    S.mark('exitFor', 6, -3, E);
    if (!S.dry) {
      // the calendar wheel, on the wall behind the throne and again cut into the floor
      const G = geos(S), k = uvk('wheel'), wh = G(M.wheel).color(0xc8b8a0), st = G(M.ashlar).color(0xa89880);
      disc(wh, 0, 7.6, -17.7, 4.2, [0, 0, k, k]);
      st.at(0, 7.6, -18, 0, () => st.lathe([[5.2, 0], [5.2, 0.3], [4.8, 0.55], [4.3, 0.55], [4.15, 0.3]], 48), 1, PI / 2);
      for (const s of [-1, 1]) { st.box(s * 6.2, 0, -17.5, 1.6, 12, 1, { tx: 0.2 }); G(M.glyphs).color(0xb0a088).quad([s * 6.2 - 0.45, 3, -17.03], [s * 6.2 + 0.45, 3, -17.03], [s * 6.2 + 0.45, 10, -17.15], [s * 6.2 - 0.45, 10, -17.15]); }
      wh.color(0x6e665c).at(0, 0.015, 2, 0, () => disc(wh, 0, 0, 0, 3.6, [0, 0, k, k]), 1, -PI / 2);
      G.done();
      const cl = cloth(S); for (const s of [-1, 1]) for (const z of [-6, 6]) banner(cl, s * 6.05, 10.6, z, 1.5, 5.5, -s * PI / 2, z < 0 ? 2 : 1);
    }
    for (const s of [-1, 1]) { S.prop('tb_guardian', s * 9.3, -15.6, 0, undefined, { s: 1.5 }); for (const z of [-12, 0, 6, 12]) torch(S, s * 11.65, 3.4, z, -s * E); }
    S.prop('tb_guardian', -10.4, -9, E, undefined, { s: 1.1 }); S.prop('tb_guardian', -10.4, 9, E, undefined, { s: 1.1 }); S.prop('tb_guardian', 10.4, 9, W, undefined, { s: 1.1 });
    S.prop('huskpile', -10, 3, 1.4); S.prop('huskpile', -10.2, 4.6, 1.9); S.prop('huskpile', -9.6, 3.8, 1.2, undefined, { y: 0.6, solid: false });
    S.prop('drum', -9.5, -3.5, 1.2); S.prop('tb_jars', 10.3, 3.2, 0.4); S.prop('tb_jars', -10.4, 14, 2); S.prop('tb_jars', 10.2, -9.5, 1); S.prop('weaponrack', 10.6, 14, W);
    S.prop('tb_sandglass', -3.6, -12.2, 0.3, undefined, { y: 0.6, solid: false });
    S.prop('tb_stonetable', 3.4, -12.6, -0.2, undefined, { y: 0.6, solid: false }); S.prop('lowtable', -2.5, -4.5, 0.3); S.on('hourglass', -2.8, 0.43, -4.5); S.on('scroll', -2.2, 0.43, -4.4, 0.3);
    frame(S, 'proj', 0, 3.4, -7.5, 2.6, 1.7);
    // a square of sky let in through the roof
    S.layer('shaft', k => { k.box(3, 0xfff0d0, 0, 15.9, 2, 3, 0.05, 3, { skip: 't' }); });
    S.cam('shaft', [-5, 2.5, 9], [0, 5, 1], 60);
    const L = S.light(0, 2, 2, 0xfff0d0, 12, 0, { p: 60 });
    S.tick((dt, t, cam, fx) => { const v = S.lv('shaft'), f = v * (0.3 + 0.7 * Math.max(0, Math.sin(t * 5))); L.k = f; if (fx && v > 0) { const o = Math.sin(t * 5) * 2; fx.beam(0, 16, 2, o, 0, 2, 1.4, 0xfff0d0, 0.22 * f); fx.beam(0, 16, 2, o, 0, 2, 0.8, 0xfff4e0, 0.15 * f); fx.decal(o, 0, 2, 2.8, 0xfff0d0, { kind: 2, a: f }); } });
    S.start(1, 1, N); S.mark('a', -1, -3); S.mark('b', 3, -5); S.mark('gate', 0, 16, N, { to: 'gateIn', pace: 4 }); S.mark('gateIn', 2.5, -1.5);
    for (const s of [-1, 1]) S.extra('qinsoldier', s * 4.5, -11, 0, 'guard', { y: 0.6 });
    motes(S, -8, 0, -18, 8, 8, 18, 0xffc080, 12, 0.025);
    S.cam('open', [-5, 5, 12], [0, 3, -10], 55);
  },
  longnight(S) {
    S.setMood('starry'); S.L.sky = 'dance'; S.skyAz = 180; S.skies = { dance: { fog: 0.006, sunK: 1.2 } };
    skins(S, ['land', 'ashlar', 'frieze']); climate(S, { frost: 1 });
    const g = plain(S, { pal: PAL.frost, r0: 50, amp: 220, seed: 6, mix: (x, y, z, o) => { o.sand = 1; } });
    S.zone(-8, -8, 8, 8); greatPyramid(S, -200, -30, -600, 400, 260, { c: 0x9aa4b8, courses: 50, faces: [0, 1], detail: 0.7 });
    { const K = rocks(S, PAL.frost); for (let i = 0; i < 14; i++) { const x = Math.sin(i * 2.4) * (14 + i * 3), z = Math.cos(i * 2.4) * (14 + i * 3); K.add(x, g(x, z) - 0.3, z, 1 + i % 3, 1.5 + (i % 4) * 1.6, { seed: i, kind: i % 3 ? 'crag' : 'spire' }); } outcrops(S, K, g, 14, 120, 400, 10, 25); K.done(); }
    S.prop('tb_hearth', 2.5, -2, 0, undefined, { solid: false }); fire(S, 2.5, 0.15, -2, 0.6, { r: 8, p: 12 });
    S.snow = 1; skySpot(S, 'stars', 30, 180, 200);
    { const [x, y, z] = skyAt(30, 180, 500); frame(S, 'dance', x, y, z, 220, 130, PI, { sky: true, fy: 0 }); S.cam('track', [0, 2, 0], [x, y, z], 40); }
    S.start(0, 1, N); S.mark('a', 1.6, 0); S.cam('open', [-5, 1.5, 6], [0, 8, -30], 55);
  },
  summit(S) {
    S.setMood('golden', { hdri: 'dusk' }); S.L.sky = 'dawn'; S.skyAz = 180; S.skyOver = { fog: 0.00016, fall: 0.0015 };
    S.skies = { dawn: { sunK: 3.0, el: 18, lightAz: 50, top: '#2a3e66', hor: '#b8a8a8', sun: '#ffd0b4', glowK: 0.25, rays: 0.15, contrast: 1.1 }, stable: { top: '#2a4a80', cloud: 0.2, glowK: 0.15, rays: 0.1 } };
    skins(S, ['land', 'ashlar', 'frieze', 'slabs', 'glyphs']); climate(S, { burn: true, react: true });
    summit(S, 10, 120, 0x8e8070, { flat: true, r0: 1300, amp: 420, size: 9000, seed: 3, n: 300, mat: { lavaR: [150, 260] }, keep: (x, z) => smooth(850, 1100, Math.hypot(x, z)) });
    platform(S, 10, { c: 0x9a8c78 });
    S.prop('oldscope', -6, -7, PI + 0.4); S.spot('scope', -6, -7, 1.4);
    S.prop('oldscope', -7.6, -5.6, PI + 0.9, undefined, { s: 0.8 }); S.prop('tb_greatscope', -7.4, 7.2, PI * 0.85, undefined, { s: 1.05 }); S.solid(-7.4, 7.2, 2.4, 2.4);
    const G = S.live('gears', 'gears', 7.5, 0, 0, W, undefined, 1.6); S.solid(7.8, 0, 1, 5); S.spot('gears', 7.3, 0, 2, { r: 2.6 });
    const A = S.live('arm', 'tb_universe', 0, 0, 1, 0, undefined, 1.05); S.solid(0, 1, 2, 2); S.spot('sphere', 0, 1, 2.6, { r: 2.8 });
    S.tick((dt, t) => { A.obj.userData.parts.spin.rotation.y += dt * (0.3 + 0.25 * Math.sin(t * 0.37)); A.obj.userData.parts.spin.rotation.z = Math.sin(t * 0.21) * 0.3; [0.5, -0.8, 0.95, 1.3].forEach((v, i) => { G.obj.userData.parts['g' + i].rotation.z += dt * v; }); });
    S.prop('lowtable', -6, 4, E); S.on('scroll', -6, 0.43, 4, E); S.on('hourglass', -6, 0.43, 4.6); bowl(S, 6, 6, { p: 15 }); bowl(S, -7, -1, { p: 15 });
    S.prop('tb_quadrant', 7.6, -6.8, -0.8); S.prop('tb_gnomon', -8.4, 1.6); S.prop('tb_gnomon', 4.2, 8.4, 1, undefined, { s: 0.9 }); S.prop('tb_scrollrack', -3.6, 8.8, PI); S.prop('tb_jars', 8.3, 8.2, 2, undefined, { s: 0.9 });
    if (!S.dry) {
      const B = geos(S);
      for (const [x, z] of [[-9.5, -9.5], [9.5, -9.5], [-9.5, 9.5], [9.5, 9.5]]) obelisk(B, x, z, 4.2, 0xa89880);
      // the grated well over the capstan that drives the machine
      const st = B(M.ashlar).color(0x8a7c6a), ir = B('metal').color(0x2a2826);
      B(1.3).color(0xff7a30).quad([5.2, 0.02, 1.6], [6.8, 0.02, 1.6], [6.8, 0.02, -1.6], [5.2, 0.02, -1.6]);
      for (let i = 0; i <= 10; i++) ir.box(6, 0.02, -1.6 + i * 0.32, 1.6, 0.04, 0.07); for (let i = 0; i <= 4; i++) ir.box(5.2 + i * 0.4, 0.02, 0, 0.07, 0.05, 3.2);
      for (const s of [-1, 1]) { st.box(6 + s * 0.95, 0, 0, 0.3, 0.12, 3.8); st.box(6, 0, s * 1.75, 1.6, 0.12, 0.3); }
      // drive shaft from the gears to the sphere, sunk in a channel
      B('metal').color(0x7a5a30).beam([1.1, 0.06, 0.8], [5.1, 0.06, 0.2], 0.06, 8);
      B.done();
    }
    // the town below
    if (!S.dry) { const G = geos(S); town(G, -120, 230, 780, { q: S.R.q.look === 0 ? 0.2 : S.k.lo ? 0.5 : 1 }); G.done(); }
    { const K = rocks(S, PAL.waste, { far: { band: 12, scale: 4 } }); outcrops(S, K, () => -120, 18, 950, 1500, 30, 55, { kinds: ['crag', 'spire', 'hoodoo'] }); K.done(); }
    lakes(S, -119.7, 24, 880, 1500);
    starfield(S, 600, (R, p, c) => { const a = R.range(2.2, 4.1), d = R.range(250, 500); p[0] = Math.sin(a) * d; p[1] = -110; p[2] = Math.cos(a) * d; c.set(0xff9040); }, { size: 3, parent: 'torches' });
    S.layer('torches', () => {}); S.tick((dt, t, cam, fx, g) => S.show('torches', g?.sky === 'night' || g?.sky === 'inferno'));
    const [x, y, z] = skyAt(24, 180, 500); frame(S, 'sun', x, y, z, 160, 100, PI, { sky: true, fy: 0 }); S.cam('track', [0, 2, -8], [x, y, z], 30);
    S.cam('hold', [4, 1.4, -1], [0, 14, -60], 60); S.weather = true;
    S.start(2, -3, N); S.mark('a', -1, -4.5); S.cam('open', [16, 6, 16], [0, 0, -10], 55);
  },
  gothic(S) {
    gothicHall(S); skins(S, ['ashlar', 'slabs', 'checker', 'glass', 'banners'], { ashlar: { scale: 0.6, depth: 0.5 } });
    S.light(0, 9, -15, 0xffa080, 16, 1, { p: 60 }); S.light(-5, 7, -4, 0x7088e0, 14, 0.7, { p: 45, quiet: true }); S.light(5, 7, 6, 0xd08070, 14, 0.6, { p: 40, quiet: true });
    S.prop('altar', 0, -17.5, 0, undefined, { y: 0.6, solid: false }); S.prop('throne', 0, -14.8, 0, undefined, { y: 0.6, solid: false });
    S.prop('tb_reredos', 0, -19.3, 0, undefined, { y: 0.6, solid: false, s: 1.15 });
    S.mark('head', 0, -12.8, 0, { fy: 0.6 });
    for (const s of [-1, 1]) for (const z of [-9, -3, 3, 9]) { S.prop('candles', s * 4, z); if (z < 5) S.light(s * 4, 2, z, 0xffa860, 9, 1.2, { p: 14, fl: 1 }); }
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) S.prop('tb_pew', s * 2.6, 5 + i * 2, PI);
    S.prop('roundtable', 2.8, -6); S.on('hourglass', 2.8, 0.76, -6); S.on('books', 3.1, 0.76, -5.8); S.prop('oldscope', -3.5, -8, 0.6);
    // the council's long marble table stands in the aisle; smoke-blackened gods light the way in
    S.prop('tb_longtable', 7.3, -6, 0); S.light(7.3, 2.2, -6, 0xffb070, 7, 0.8, { p: 10, fl: 1 });
    for (const s of [-1, 1]) for (const z of [0, 6, 12]) { const a = -s * E, x = s * 8.2; S.prop('tb_torchbearer', x, z, a, undefined, { s: 1.1 }); const tx = x + Math.cos(a) * 0.82 + Math.sin(a) * 0.22, tz = z - Math.sin(a) * 0.82 + Math.cos(a) * 0.22; S.tick((dt, t, cam, F) => { if (F) { F.fire(tx, 4.12, tz, 0.3, dt, TORCH); F.sprite(tx, 4.3, tz, 0.8, 0xff8a40, 0.2); } }); }
    for (const z of [-6, 6]) S.prop('tb_corona', 0, z, 0, undefined, { y: 9.5, s: 1.2, solid: false });
    frame(S, 'orbit', 0, 4.2, -7, 2.6, 2.6);
    S.start(0, -1.5, N); S.mark('a', -2.4, -4.5); S.mark('b', 2.2, -4); S.mark('c', -2.8, -1.8);
    S.mark('gate', 0, 18, N, { to: 'gateIn', pace: 5 }); S.mark('gateIn', 0.8, 2.5);
    S.extra('knight', -4, -10, 0.3, 'guard'); S.extra('knight', 4, -10, -0.3, 'guard');
    motes(S, -6, 0, -15, 6, 10, 10, 0xffd0a0, 12, 0.025);
    S.L.amb = 'hall'; S.over.fieldH = 12; S.cam('open', [1.5, 4.5, 14], [0, 5.5, -12], 60);
  },
  trisolar(S) {
    S.setMood('inferno', { hdri: 'dusk' }); S.L.sky = 'trisolar'; S.skyAz = 180; S.skyOver = { fog: 0.0012, fall: 0.003 };
    skins(S, ['land', 'ashlar', 'frieze']); climate(S, { lava: 1, heat: 1.5 });
    const g = plain(S, { pal: PAL.burnt, r0: 260, amp: 220, seed: 8, mat: { lavaR: [14, 40] }, mix: (x, y, z, o) => { o.sand = 0; } });
    { const K = rocks(S, PAL.burnt); outcrops(S, K, g, 24, 90, 500, 5, 18, { kinds: ['crag', 'crag', 'spire'], avoid: (x, z) => (z > 0 && Math.abs(x) < 80) || Math.abs(x) < -z * 0.6 }); K.done(); }
    S.zone(-8, -20, 8, 16);
    // the cathedral behind
    greatPyramid(S, 0, 0, 150, 240, 150, { c: 0x6e645c, style: 'gothic', top: 26, a: PI, courses: 50, faces: [0, 1, 3], lit: 0xff6020 });
    S.k.box(M.ashlar, 0x6e645c, 0, 0, 34, 16, 16, 26); S.k.panel('matte', 0x050505, 0, 0, 20.95, 6, 10, PI);
    const R = rng(5), G = S.dry ? null : geos(S);
    for (let i = 0; i < 22; i++) {
      const z = 10 - (i >> 1) * 22 - R.range(0, 12), x = (i % 2 ? 1 : -1) * (26 + Math.max(0, -z) * 0.55 + R.range(0, 70)), s = R.range(0.7, 1.2);
      if (G) granary(G, x, g(x, z) - 0.5, z, s, face(x, z, 0, 0), { kind: 3, R, c: 0x5e544e, q: 0.5, glow: 0xff6a20 });
      // the dehydrated burn with a bluish flame
      if (i % 2 === 0 || i % 3 === 0) fire(S, x, g(x, z) + 9 * s, z, 7, { r: 24, p: 100, far: 300, tall: 2.6, ...(i % 4 < 2 ? { c: 0x6080ff, col: 0x3a6cff } : {}) });
    }
    G?.done();
    S.start(0, 14, N); crowd(S, 60, -14, -30, 14, -8, { a: N, real: 5, bodies: ['follower', 'astro', 'qinsoldier', 'knight'], avoid: (x, z) => Math.abs(x) < 2.5 && z > -16, clips: ['idle', 'nervous'], stances: ['shade', 'nervous', 'gaze', 'nervous', 'shade'], near: [0, -8], dye: 0.4 });
    S.spot('out', 0, -12, 1.5, { r: 3, a: N }); S.cam('hold', [4, 1.2, -4], [0, 30, -70], 65);
    S.ash = true; S.weather = true; S.gaze = 0.3; S.L.alwaysRun = true; S.cam('open', [-6, 2, 0], [0, 25, -80], 65);
  },
  qinhall(S) {
    greatHall(S, 'qin'); skins(S, [...HALL, 'checker'], FINE);
    S.prop('tb_dragonseat', 0, -15, 0, undefined, { y: 0.7, solid: false, s: 1.3 });
    for (const s of [-1, 1]) {
      bowl(S, s * 4.5, -7.5, { r: 14, p: 30 }); bowl(S, s * 5.5, 0, { r: 12, p: 22 }); bowl(S, s * 5.5, 10, { r: 12, p: 22 });
      S.prop('tb_colossus', s * 9.4, -15.5, -s * 0.3, undefined, { s: 1.5 });
      for (const z of [-9, 3, 9]) S.prop('tb_colossus', s * 10.6, z, -s * E, undefined, { s: 1.05 });
      S.prop('tb_bells', s * 10.6, -3, -s * E); S.prop('drum', s * 10.4, 14.5, -s * E, undefined, { s: 1.4 });
      S.prop('censer', s * 3.5, -6.5); smoke(S, s * 3.5, 1.4, -6.5, { size: 0.2, rate: 2, col: 0xb0a8a0, a: 0.15, up: 0.5 });
    }
    beamsOfLight(S, [-1, 1].map(s => [[s * 11.5, 9, -8 + s * 4], [0, 0, 3], [0, 2.5, 0], [-s * 10, -11.5, 2], 0x9ab0e0, 0.035, 3]));
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) S.extra('qinsoldier', s * 5.8, 3 + i * 3 - 6, -s * E, 'guard');
    S.start(0.5, 2, N); S.mark('a', -1.8, -1); S.mark('b', 1.6, -1.5);
    // three soldiers make one gate
    S.layer('soldiers', () => {});
    [[-1.2, -5.2], [1.2, -5.2], [0, -3.6]].forEach(([x, z], i) => S.extra('qinsoldier', x, z, 0, 'idle', { layer: 'soldiers', gate: i, from: [i === 1 ? 8 : -8, -5] }));
    motes(S, -8, 0, -18, 8, 8, 18, 0xffc080, 12, 0.025);
    S.cam('gates', [0, 2.2, 2.5], [0, 1.6, -4.6], 45);
    S.cam('open', [3, 4, 13], [0, 3.2, -10], 55);
  },
  qin1(S) {
    S.setMood('dawn', { hdri: 'dawn' }); S.L.sky = 'two'; S.skyAz = 180; S.skyOver = { fog: 0.0001, fall: 0.001 };
    S.skies = { two: { sunK: 3.0, el: 26, lightAz: 75, airEl: 10, airAz: 160, top: '#1a3a78', hor: '#a8b4c4', glow: '#ffb080', glowK: 0.3, sun: '#ffe2c4', cloud: 0.4, cloudC: '#fff4ea', airK: 1.3, exp: 1.0, stars: 0, night: 0.2, field: 1, amb: 0.4, sat: 1.05, contrast: 1.1, wet: 0, grade: 0.6, tint: [[0.93, 0.99, 1.08], [1.05, 1, 0.95]] }, dawn: { lightAz: 60, el: 16 } };
    skins(S, ['land', 'ashlar', 'frieze', 'slabs', 'glyphs', 'ranks', 'host', 'banners']); climate(S, {});
    const H = 90; summit(S, 9, H, 0x9a8c78, { pal: PAL.qin, r0: 2300, amp: 600, size: 12000, cz: -1500, seed: 5, flat: true, keep: (x, z) => smooth(1300, 1900, Math.max(Math.abs(x), Math.abs(z + 1500))) * smooth(150, 400, Math.hypot(x, z)) });
    platform(S, 9, { c: 0x9a8c78, gaps: [[0, 6]] });
    S.prop('tb_dragonseat', -4, 3, 2.6, undefined, { s: 0.8 });
    // four great bronze cauldrons burn at the corners
    for (const [x, z] of [[-7.6, -7.6], [7.6, -7.6], [-7.6, 7.6], [3.4, 7.8]]) bowl(S, x, z, { s: x > 0 && z > 0 ? 1.2 : 1.7, p: 14, r: 10 });
    for (const s of [-1, 1]) standard(S, s * 5.6, -8.3, s > 0 ? PI : 0, 0, 1.1); standard(S, -8.4, 5, 0.3, 1, 1);
    S.prop('lowtable', 4, 0, -0.5); S.on('scroll', 4, 0.43, 0, -0.5);
    S.prop('tb_bigscroll', 6.6, 1.8, -1.9, undefined, { s: 0.9 }); S.prop('tb_gnomon', -7.4, -3.5); S.prop('oldscope', 4.5, -7.8, PI + 0.3, undefined, { s: 1.1 }); S.prop('tb_quadrant', -1, 7.6, PI, undefined, { s: 0.9 });
    if (!S.dry) { const B = geos(S); for (const s of [-1, 1]) obelisk(B, s * 2.6, -8.9, 1.9, 0xa89880, 0.6); B.done(); }
    for (const n of ['formation', 'computing', 'lockup']) S.layer(n, () => {}, { rate: 0.7 });
    S.layer('syzygy', () => {}, { rate: 0.15 });
    humanComputer(S, H);
    S.spot('cpu', 0, -1500, 0, { fy: -H, far: 350, pad: 250 }); S.spot('bus', -600, -1150, 0, { fy: -H, far: 250, pad: 150 }); S.spot('store', 800, -2000, 0, { fy: -H, far: 350, pad: 250 });
    S.cam('aim', [0, 430, -380], [0, -H, -1450], 52); S.cam('lockup', [0, 420, -800], [-228, -H, -1428], 30);
    frame(S, 'orbit', 0, 30, -120, 45, 30, PI, { fy: 0 });
    S.start(1.5, -4, N); S.mark('a', -1, -5.5); S.mark('b', 3.2, -5.6); S.mark('c', -3, -4.5);
    S.mark('steps', 6, 8, N, { to: 'stepsIn', pace: 3.5 }); S.mark('stepsIn', 0.5, -3); S.mark('exitFor', 6, 8.3, 0);
    S.float = true; S.cam('open', [6, 4, 10], [0, -2, -60], 55);
  },
  un(S) {
    S.setMood('dusk', { hdri: 'dusk' }); S.L.sky = 'moon'; S.skyAz = 200; S.skyOver = { fog: 0.0008, fall: 0.002 };
    S.skies = { moon: { sunK: 2.0, sun: '#c8d0ec', exp: 1.5, lightAz: -70, el: 22 } };
    skins(S, ['land', 'slabs', 'ensigns']); climate(S, {}); plain(S, { pal: PAL.moon, r0: 450, amp: 200, step: 30, seed: 9 }); S.zone(-12, -30, 12, 20);
    headquarters(S);
    // the monument shows itself past the shoulder of the tower
    S.prop('tb_monument', 260, -380, -0.6, undefined, { s: 1.2, solid: false, shadow: false });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { S.prop('tb_lumen', s * 10, 12 - i * 12, 0, undefined, { solid: false }); S.light(s * 10, 4.6, 12 - i * 12, 0xffe4c4, 12, 1, { p: 25 }); }
    S.light(0, 5, -33, 0xffd0a0, 26, 1, { p: 120, quiet: true });
    S.prop('tb_tophat', 2.8, -28.6, 0.5, undefined, { solid: false, s: 1.3 });
    skySpot(S, 'moon', 24, 185, 330);
    S.start(0, 16, N); S.mark('steps', 2, -28, 0, { violin: true }); S.L.surface = 'hard'; S.L.speed = 1.3;
    S.cam('open', [8, 2.4, 40], [-22, 40, -95], 64);
  },
  monument(S) {
    const st = monument(S); st.want = () => (S.layers.swing.on ? 0.14 : 0); S.layer('swing', () => {});
    S.start(0, 4, N); S.mark('a', -1.6, 1.5); S.mark('b', 1.8, 1.6); S.mark('c', 8, 6, W, { to: 'cIn', pace: 2.4 }); S.mark('cIn', 3, 3.6);
    crowd(S, 80, -20, -10, 20, 18, { at: [0, -100], real: 4, stances: ['gaze', 'crossed', 'behind', 'idle', 'talk'], avoid: (x, z) => Math.abs(x) < 6 && z > -6 && z < 9 });
    frame(S, 'orbit', 0, 5, -8, 4, 4);
  },
  monument2(S) {
    const st = monument(S, { swing: 0.14 }); st.want = () => (S.layers.halt.on ? 0 : 0.14); S.layer('halt', () => {});
    orbitRing(S, 'ring'); S.cam('ring', [0, 3, 8], [0, 300, -800], 65);
    S.start(0, 4, N); S.mark('a', 0, 0.5); S.mark('b', 2.4, 2);
    for (let i = 0; i < 6; i++) { const a = (i / 5 - 0.5) * 2.6 + PI; S.extra(i % 2 ? 'listener' : 'warlord', Math.sin(a) * 7, 2 + Math.cos(a) * 7, face(Math.sin(a) * 7, 2 + Math.cos(a) * 7, 0, 1), 'idle', { tint: [0.7, 0.75, 0.85] }); }
  },
  monument3(S) {
    monument(S); S.L.sky = 'night'; S.skies = { night: { sunK: 1.6, amb: 1.0, exp: 2.1, hor: '#26304a' } }; S.omen = [36, 70]; orbitRing(S);
    const [x, y, z] = skyAt(36, 250, 600); frame(S, 'mirror', x, y, z, 200, 200, 250 * PI / 180, { fy: 0 });
    S.cam('shoot', [10, 3, 4], [x * 0.8, y * 0.8, z], 55);
    S.batteries = [[-200, 0, 40], [-180, 0, -180], [-320, 0, -20], [-260, 0, -240]];
    for (const [bx, , bz] of S.batteries) S.prop('tb_battery', bx, bz, W + 0.3, undefined, { solid: false, shadow: false });
    works(S).put('emitter', 2.5, 1, 0, 1); S.spot('press', 2.5, 1, 1.2);
    S.start(1, 3, N); S.mark('a', -2, 1.5); S.mark('b', -3.5, 3.5);
    S.cam('hold', [6, 1.5, 10], [0, 40, -60], 70); S.cam('sky', [8, 1.5, 6], [x * 0.5, y * 0.6, z * 0.6], 65);
    swarm(S, 1500, { c: 0xa0c8ff, glow: 3, size: 0.02, spread: [12, 8, 12], at: [0, 6, 0], speed: 0.5, layer: 'threads' }); S.layer('threads', () => {});
    S.tick((dt, t, cam, fx, g) => { S.show('threads', g?.sky === 'threads'); if (fx && g?.beat?.kind === 'unfold') for (const [bx, , bz] of S.batteries) fx.beam(bx, 20, bz, bx * 3, 900, bz * 3, 3, 0x60c0ff, 0.3 + g.beat.prog); });
  },
  launch(S) {
    S.setMood('starry'); S.L.sky = 'night'; S.skyAz = 180; S.skyOver = { fog: 0.001, fall: 0.003 }; S.skies = { night: { sunK: 1.8, amb: 1.0, hor: '#3a3c50', exp: 1.9, sat: 0.75 }, fleet: { sat: 0.9 } };
    skins(S, ['land']); climate(S, {}); plain(S, { pal: PAL.moon, r0: 300, amp: 260, y: -3, seed: 11 }); S.zone(-5, -5, 5, 5);
    S.k.cyl('rock', 0x8a8a8a, 0, -3, 0, 8.4, 3, { r2: 7.4, n: 24 });
    { // the shelf of rock the last arrivals stand on
      const K = rocks(S, PAL.moon), R = rng(21);
      for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2, r = R.range(8, 8.8), s = R.range(1.2, 2.2); K.add(Math.sin(a) * r, -3.4, Math.cos(a) * r, s, R.range(2.2, 3.9), { kind: 'crag', seed: 300 + i, ry: a, beds: 4, sx: 1.5 }); }
      for (let i = 0; i < 14; i++) { const a = R() * 6.28, r = R.range(10, 13); K.stone(Math.sin(a) * r, -3, Math.cos(a) * r, R.range(0.3, 0.9), { seed: 400 + i }); }
      K.done();
    }
    S.layer('ignition', () => {}, { rate: 0.5 });
    S.need.add('person'); S.need.add('cheerer');
    const [cx, cy, cz] = skyAt(32, 180, 1500), a = PI;
    frame(S, 'fleet', cx, cy, cz, 520, 330, a, { fy: 0, far: 400 });
    S.cam('track', [0, 3, 6], [cx, cy, cz], 40);
    S.after(() => {
      const lo = S.k.lo, n = lo ? 700 : Math.round(4000 * Math.max(0.4, S.dens)), R = rng(8), P = [];
      while (P.length < n) { const z = lo ? 30 - R() ** 1.5 * 200 : R.range(-220, 40), x = lo ? R.range(-1, 1) * (30 + (30 - z) * 0.7) : R.range(-150, 150); if (Math.hypot(x, z) > 13) P.push([x, z, R.pick([0x4a4a50, 0x5a5048, 0x3a4048, 0x6a6458]), R()]); }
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
    const V = chamber(S, 6, 4.5, { open: [4], c: 0x70b8e8 }); beyond(S, 0x40588a);
    const Wk = works(S); Wk.put('console', 0, -2.9); S.light(0, 2.6, -1.8, 0xb8d4f0, 6, 0.8, { p: 10, quiet: true }); frame(S, 'tune', 0, 1.6, -3, 1.3, 0.8);
    if (V) {
      for (const s of [-1, 1]) hung(S, s * 2.2, 2.15, -3.3, 1.4, -s * 0.6, s < 0 ? 2 : 3, { to: [s * 1.4, 1.5, -2.95] });
      for (const [b, i] of [[3, 1], [5, 7], [7, 5], [1, 6]]) { const [x, z, a] = V.at(b, 0.9), [bx, bz] = V.at(b, 1.0); hung(S, x, 2.75, z, 1.7, a, i, { tilt: 0.15, to: [bx, 2.6, bz] }); }
    }
    for (const [b, n] of [[0, 'stack'], [2, 'pod'], [6, 'pod'], [8, 'stack']]) { const a = (b + 1) / 9 * PI * 2, r = 5.7; Wk.put(n, Math.sin(a) * r, Math.cos(a) * r, a + PI, 0.85, { solid: false }); }
    Wk.put('emitter', -2.6, 0.5, 0, 0.7); Wk.put('keystone', 2.4, -1.2, -0.8); S.spot('press', 2.4, -1.2, 1.0);
    S.layer('earth', () => {}); const E1 = globe(S, -2.6, 1.7, 0.5, 0.55, { kind: 0, parent: 'earth', spin: 0.15 });
    S.spot('earth', -2.6, 0.5, 1.7); S.cam('earth', [-0.8, 1.8, 2.2], [-2.6, 1.6, 0.5], 45);
    S.tick((dt, t, cam, fx) => { const v = S.lv('earth'); E1.obj.scale.setScalar(0.55 * v + 0.001); if (fx && v > 0) { fx.sprite(-2.6, 1.7, 0.5, 1.1, 0x4080ff, 0.3 * v); fx.beam(-2.6, 0.75, 0.5, -2.6, 1.7, 0.5, 0.4, 0x4080ff, 0.2 * v, 2); } });
    Wk.put('cradle', 2.5, 2, -2.4);
    S.start(0, -0.8, N); S.cam('open', [3, 2.6, 3.2], [-0.5, 1.3, -1.5], 55);
  },
  palace(S) {
    S.setMood('alien', { fog: 0.01, exp: 2.1, top: '#161a22', hor: '#30343c', gnd: '#121214', sun: '#e0d4c8', sunK: 1.1, glow: '#ff9030', amb: 0.9, env: 1.8, wet: 0.15, sat: 0.95, field: 3.5, rim: [0.6, 0.45, 0.3] }); S.style('none', 0.2);
    skins(S, ['alloy', 'deck', 'machined', 'screens'], { alloy: { glow: 0x8ab4e8, gain: 0.6, scale: 1.5 }, deck: { scale: 1.6 }, machined: { scale: 2 } });
    palace(S);
    for (let z = -14; z <= 14; z += 7) for (const s of [-1, 1]) S.light(s * 6, 4, z, 0x8ab0e0, 10, 0.7, { p: 22 });
    works(S).put('dais', 0, -10, 0, 1.6); S.mark('a', 0, -9, 0, { fy: 1.26 });
    S.light(0, 6, -6, 0xffb060, 16, 1.4, { p: 90 }); S.light(0, 13, -15, 0xff9040, 20, 1, { p: 140, quiet: true });
    S.start(0, 12, N); S.spot('front', 0, -3, 1.5, { r: 1.5, a: N }); S.mark('b', 10, 4, W, { to: 'bIn', pace: 3 }); S.mark('bIn', 3, -3.5); S.mark('exitFor', 12, 8, E);
    S.L.amb = 'hall'; S.over.fieldH = 14; S.cam('open', [2, 3.2, 15], [0, 7.5, -12], 60);
  },
  sophonlab(S) {
    const V = chamber(S, 11, 9, { c: 0x70d0c0, bays: 12, more: ['moon'] });
    const Wk = works(S), c = 0x70d0c0; Wk.put('emitter', 0, 0, 0, 1.5, { c });
    [['d3', -5, -3, 0.9], ['d4', 0, -5.8, 0], ['d6', 5, -3, -0.9]].forEach(([n, x, z, a], i) => {
      Wk.put('console', x, z, a, 1, { i: i * 3 }); S.spot(n, x, z, 1.4, { r: 2.6 });
      hung(S, x * 1.1, 2.6, z * 1.1, 2.0, a, [4, 3, 7][i], { tilt: 0.1, to: [x - Math.sin(a) * 0.75, 1.7, z - Math.cos(a) * 0.75] });
    });
    if (V) for (const [b, i] of [[4, 2], [5, 4], [6, 5]]) { const [x, z, a] = V.at(b, 0.9), [bx, bz] = V.at(b, 0.98); hung(S, x, 4.6, z, 4.2, a, i, { tilt: 0.15, to: [bx, 4.2, bz] }); } // the great displays of the control centre
    for (let b = 0; b < 12; b++) { if (b > 2 && b < 8) continue; const a = (b + 1) / 12 * PI * 2; for (const o of S.dry || S.R.q.look > 1 ? [-0.09, 0.09] : [0]) Wk.put(b % 2 ? 'pod' : 'stack', Math.sin(a + o) * 10.8, Math.cos(a + o) * 10.8, a + PI, 1.3, { solid: false, c }); }
    S.layer('sophon', () => {});
    const H = projection(S, 0, 4, 0, 1.6, c);
    const O1 = S.live('soph', 'sophon', 0, 3.2, 0, 0, undefined, 2);
    let want = 1.6, cur = 1.6; S.onUse = n => { want = { d3: 1.8, d4: 0.25, d6: 0.05 }[n] ?? want; };
    S.tick((dt, t, cam, fx, g) => {
      if (g && g.index > 0 && !g.beat && g.shown.has('sophon')) want = 0.05;
      cur = damp(cur, want, 2, dt); H.obj.scale.setScalar(cur); const v = S.lv('sophon');
      O1.obj.visible = v > 0; O1.obj.scale.setScalar(2 * v + 0.001); O1.obj.position.y = 3.2 + Math.sin(t) * 0.1;
      if (fx) { fx.sprite(0, 4, 0, Math.max(0.6, cur * 1.8), 0x60e0c0, 0.12 * (1 - v)); fx.beam(0, 1.6, 0, 0, 4, 0, 0.8, 0x60e0c0, 0.15, 2); }
    });
    S.spot('sophon', 0, 0, 3.4); S.cam('sophon', [2.5, 3, 3.5], [0, 3.2, 0], 45);
    S.start(1.5, 4.5, N); S.mark('a', -2, 4.2); S.cam('open', [6, 4, 6.5], [0, 2.5, -1], 55);
  },
};
// The gatehouse at the foot of King Zhou's pyramid: battered pylons about a deep, low door.
function gateway(S, x, z) {
  if (S.dry) return;
  const k = S.k, c = 0xa89478, G = geos(S), st = G(M.ashlar), fr = G(M.frieze), f = z + 10;
  for (const s of [-1, 1]) {
    k.box(M.ashlar, c, x + s * 9, 0, z, 10, 22, 20, { taper: 1.2 });
    k.box(M.ashlar, 0x9a886e, x + s * 9, 0, z, 11, 1.6, 21);
    k.box(M.ashlar, 0xb8a488, x + s * 9, 22, z, 8.6, 1.2, 18.6, { taper: -0.5 });
    k.box(M.ashlar, 0xb8a488, x + s * 9, 23.2, z, 9.8, 0.6, 19.8);
    fr.color(0xc0ac90); fr.at(x + s * 9, 17, f - 1.2 * 17 / 22, 0, () => band(fr, -3.9, 3.9, 0, 2.2, 0.06, 1), 1, -Math.atan(1.2 / 22));
    // obelisks before the pylons
    st.color(0x8e8274); st.at(x + s * 17, 0, f + 2, 0, () => { st.box(0, 0, 0, 3.4, 1.2, 3.4, { ch: 0.2 }); st.box(0, 1.2, 0, 2.2, 16, 2.2, { tx: 0.45, ch: 0.12 }); G('metal').color(0xb08a40).box(x + s * 17, 17.2, f + 2, 1.3, 1.8, 1.3, { tx: 0.64 }); });
  }
  k.box(M.ashlar, c, x, 9, z, 8.4, 8, 19);
  k.box(M.ashlar, 0xb8a488, x, 17, z, 9, 1, 20, { taper: -0.3 });
  k.box(M.ashlar, 0x6a5e50, x, 0, z - 9, 8, 9, 1);
  fr.color(0xc0ac90); band(fr, x - 4, x + 4, 10, 2, f - 0.48, 0); band(fr, x - 4, x + 4, 13, 2.6, f - 0.48, 2);
  // a bronze sun disc over the door
  G('metal').color(0xa87a3a).at(x, 16.2, f - 0.4, 0, () => G('metal').lathe([[0.75, 0], [0.7, 0.05], [0.5, 0.25], [0.01, 0.3]], 20), 1, PI / 2);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { k.box(2.5, 0xff8a30, x + s * 3.9, 4, f - 3 - i * 4, 0.15, 0.5, 0.3); }
  S.light(x, 4, f - 6, 0xff8a40, 12, 1, { p: 30, fl: 1 });
  // kerbs along the processional way
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) k.box(M.ashlar, 0x9a8c78, x + s * 4.8, -0.1, 58 - i * 8.4 - 4, 0.6, 0.35, 8.2);
  G.done();
}

// Meltwater lakes scattered over a plain, mirroring the sky.
function lakes(S, y, n, r0, r1, seed = 4) {
  S.after(() => {
    const R = rng(seed), pos = [], idx = [], uv = [];
    for (let i = 0; i < n; i++) {
      const a = i < n * 0.7 ? R.range(1.6, 4.7) : R() * 6.28, d = R.range(r0, r1), cx = Math.sin(a) * d, cz = Math.cos(a) * d, s = R.range(10, 40) * (0.6 + d / 900), e = R.range(1.2, 2.6), b = pos.length / 3, m = 48;
      pos.push(cx, y, cz); uv.push(0, i);
      for (let j = 0; j <= m; j++) { const t = j / m * PI * 2, k = s * (0.55 + 0.9 * fbm(Math.cos(t) * 1.6 + i * 3, Math.sin(t) * 1.6, 3)); pos.push(cx + Math.cos(t) * k * e, y, cz + Math.sin(t) * k); uv.push(1, i); if (j) idx.push(b, b + j + 1, b + j); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const u = S.R.sky.material.uniforms;
    const m = shader(S, FOG + `uniform vec3 uTop, uHor, uGlow, uSunC; uniform float uIce;
      void main(){ vec3 V = normalize(vW - cameraPosition); vec2 w = (texture2D(tN, vW.xz * .02 + uTime * .01).rg - .5) * .08 * (1. - uIce);
        vec3 r = reflect(V, normalize(vec3(w.x, 1., w.y))); float f = .1 + .6 * pow(1. - sat(-V.y), 5.);
        vec3 c = mix(uHor + uGlow, uTop, pow(sat(r.y), .5)); c += uSunC * pow(sat(dot(r, uSunDir)), 60.) * 3.;
        c = mix(vec3(.02, .03, .035), c, f);
        float n = texture2D(tC, vW.xz * .01).r, cr = texture2D(tN, vW.xz * .05).g;
        c = mix(c, (uHor + uTop) * (.25 + .2 * cr), uIce * (.4 + .6 * smoothstep(.3, .7, n)));
        // shallows and a wet margin
        float sh = vU.x + (n - .5) * .5;
        c = mix(c, vec3(.05, .045, .04) + c * .3, smoothstep(.5, .85, sh));
        gl_FragColor = vec4(fogged(c), 1. - smoothstep(.7, .95, max(sh, vU.x * vU.x * vU.x))); }`, { uTop: u.uTop, uHor: u.uHor, uGlow: u.uGlow, uSunC: u.uSunC, uIce: { value: 0 } }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    const o = S.add(fxMesh(g, m, 1));
    S.ticks.push((dt, t, cam, fx, G) => { const Mo = S.R.mood; m.uniforms.uFog.value.set(Mo.fog, Mo.fall); m.uniforms.uIce.value = damp(m.uniforms.uIce.value, G?.sky === 'stable' ? 0 : 0.6, 1, dt); o.visible = G?.sky !== 'inferno' && G?.sky !== 'ash'; });
  });
}
