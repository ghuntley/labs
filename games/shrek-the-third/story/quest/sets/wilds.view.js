import { Scene, THREE, loadModels, damp } from '../kit/scene.js';
import { range, island } from '../kit/land.js';
import { cover } from '../kit/flora.js';
import { hull, rig as masts } from '../kit/ship.js';
import { flames, halos, motes, smoke, vision, vortex, SHAPES } from '../kit/glow.js';
import { rig, toward, glowOf, v3, f1 } from '../kit/light.js';
import { heroes, heroMat, loadPack } from '../kit/hero.js';
import { ground, rockMat, Rocks, woods, rigGrass, LEAF } from '../kit/woods.js';
import { fbm2, smooth, rng, noise2, clamp } from '../../../core/math.js';
import { C, FIRE, HUT, TRAIL, TREES, LAYOUT, H, shore, SUN } from './wilds.js';

const TAU = Math.PI * 2;
const LITTER = [['#6e4c3c', '#84604a'], ['#7a6248', '#907858'], ['#6a5048', '#80645a']];
const c3 = (c, k) => { const v = glowOf(c, k); return v3([v.x, v.y, v.z]); };
const dc = (x, z) => Math.hypot(x - C[0], z - C[2]);
const trailD = (x, z) => (z < 52 && z > -62 && Math.abs(x) < 45 ? TRAIL.near(x, z).d : 99);
const seg = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

// Trodden ways across the clearing, from the fire to each corner of the camp.
const WAYS = [[0, -60, 0, -80, 1.1], [0, -60, 0, -52, 1.2], [0, -60, -7, -66, 0.6], [0, -60, 10, -65.5, 0.6], [0, -71, -5, -75.5, 0.6], [0, -71, 6, -75, 0.6], [0, -60, -10, -55.5, 0.5], [0, -60, 11, -54, 0.5]];
// 0 grass .. 1 trodden earth
function bare(x, z) {
  const n = fbm2(x * 0.16, z * 0.16, 3, 4), n2 = fbm2(x * 0.55, z * 0.55, 2, 14), d = dc(x, z);
  let b = 0;
  if (d < 24) {
    const yard = 1 - smooth((Math.hypot(x - C[0], (z - C[2] + 3) * 0.85) + n * 7 - 8) / 6);
    // turf and earth interleave across the yard
    b = smooth((yard * 0.55 + n2 * 1.5 + n * 0.8 - 0.52) / 0.3);
    for (const [ax, az, bx, bz, w] of WAYS) b = Math.max(b, 1 - smooth((seg(x, z, ax, az, bx, bz) + n2 * 1.2 - w) / 1.0));
    b = Math.max(b, 1 - smooth((Math.hypot(x - FIRE[0], z - FIRE[2]) + n * 2 - 3.6) / 1.5));
  }
  const t = trailD(x, z);
  if (t < 6) b = Math.max(b, 1 - smooth((t + n * 1.5 + n2 * 0.6 - 1.1) / 1.3));
  return clamp(b);
}
const sandy = (x, z, y) => 1 - smooth((y + fbm2(x * 0.1, z * 0.1, 2, 8) * 1.2 - 2.3) / 0.8);
// How deep under the trees a place lies.
const wooded = (x, z) => Math.max(smooth((dc(x, z) - 17) / 8) * smooth((trailD(x, z) - 3) / 6) * (1 - smooth((z - 5) / 20)) * smooth((Math.hypot(x / 14, (z + 86) / 10) - 0.7) / 0.3), 0);

// Light shaped for the clearing: shade under the canopy, broken sun through it, and the glow of the fire.
function lightRig(S, v, sun) {
  const night = v === 'night', d = toward(sun.el, sun.az);
  return rig(S, {
    key: 'wilds' + (v || 'late'), uniforms: { uFire: new THREE.Vector4(0, 0, 0, 0), uFire2: new THREE.Vector4(0, -100, 0, 0) },
    head: 'uniform vec4 uFire, uFire2;',
    body: `
      vec2 rel = vW.xz - vec2(${f1(C[0])}, ${f1(C[2])}); float rc = length(rel), hgt = vW.y - ${f1(C[1])};
      ${night ? `
      qAmb = mix(1., .6, smoothstep(14., 30., rc));
      // firelight carried further than the lamp itself reaches, warming the undersides of the trees
      vec3 fd = vec3(${f1(FIRE[0])}, ${f1(FIRE[1] + 1)}, ${f1(FIRE[2])}) - vW; float fl = length(fd);
      float fa = 1. / (1. + fl * fl * .06) * (1. - smoothstep(10., 26., fl));
      qAdd += uFire.rgb * fa * (.3 + .7 * sat(dot(qN, fd / max(fl, .01)) * .6 + .4));
      qAdd += uFire.rgb * uFire2.w * qPool(vW, qN, uFire2.xyz, 7.);` : `
      // where this point's sunlight crosses the canopy
      vec3 sd = ${v3(d)}; vec2 cp = vW.xz + sd.xz / sd.y * max(0., 9. - hgt);
      float under = smoothstep(15., 24., length(cp - vec2(${f1(C[0])}, ${f1(C[2])}))) * (1. - smoothstep(4., 10., hgt)) * (1. - smoothstep(-20., 10., vW.z));
      float gap = texture2D(tNoise, cp * .045).r * .7 + texture2D(tNoise, cp * .19).g * .3;
      float dapple = smoothstep(.5, .62, gap);
      qKey = mix(1., mix(.2, .95, dapple), under * .8);
      // a few soft shadows drift across the open ground too
      qKey *= mix(1., .55 + .45 * smoothstep(.3, .5, texture2D(tNoise, cp * .03 + .4).g), (1. - under) * ${v === 'morning' ? '.6' : '.35'});
      qAmb = mix(1., .75, smoothstep(14., 26., rc) * (1. - smoothstep(3., 11., hgt)) * (1. - smoothstep(-30., 0., vW.z)));
      qAdd += ${c3('#ffb070', 0.05)} * (1. - smoothstep(8., 18., rc)) * sat(.6 - qN.y * .6);`}`,
  });
}

export async function build(ctx) {
  const S = new Scene(ctx, { seed: 31, kit: { moss: 0.3, grime: 0.5 } }), v = S.variant, g = S.geo, night = v === 'night', am = v === 'morning', beach = v === 'beach';
  const hi = S.lod >= 1, lo = S.lod < 0.6, mid = S.lod < 1, camp = !beach;
  const sun = SUN[v || 'late'];
  const L = lightRig(S, v, sun);
  const wrecked = !(lo && (night || am)); // play stays in the clearing after the first visit
  const [, hut, gear, nat, rockM, W] = await Promise.all([
    wrecked && loadModels(ctx.R, 'ship'), heroes(S, 'dolmen', { glow: night ? 2.5 : 1.5, tint: [0.86, 0.88, 0.92], detail: { surf: 'crag', scale: 1.2, k: 0.3, bump: 0.6 } }), heroes(S, 'camp', { lean: true, glow: night ? 2 : 1 }),
    heroes(S, 'nature', { lean: true, moss: 0.3, tint: [0.8, 0.78, 0.76] }), rockMat(S, { moss: 0.42, mossCol: '#5c5a26', water: 0 }), woods(S, { seed: 9, chunk: 60, glow: night ? 0.4 : 1 }),
  ]);
  if (am && ctx.g?.chapter?.id !== 'body-swap') loadPack(ctx.R, 'raid').catch(() => {});
  const rr = rng(77);

  // ------------------------------------------------------------ ground
  const shadeAt = (x, z) => wooded(x, z);
  await ground(S, {
    bounds: [-110, -150, 110, 110], step: 2.5, fine: { x: [[-24, 24, 0.8]], z: [[-92, -40, 0.8], [-40, 50, 1.2]] }, water: 0, key: 'w',
    map: { bounds: [-40, -100, 40, 60], res: 256 },
    layers: [{ surf: 'turf', tint: '#7c7444' }, { surf: 'earth', tint: '#9a8064', lift: 0.05 }, { id: 'sand', tint: beach ? '#c8a070' : '#c0a480', scale: 1.5 }, { id: 'forest_floor', tint: '#7a6450', scale: 1.2 }],
    splat: (x, z, y, sl) => {
      const sd = sandy(x, z, y), b = bare(x, z), w = shadeAt(x, z) * (0.4 + 0.7 * fbm2(x * 0.12, z * 0.12, 2, 21)), st = smooth((sl - 0.3) / 0.2) * (Math.abs(x) < 13 && z < -78 ? 0 : 0.6);
      const lit = clamp(Math.max(w, st)), land = 1 - sd;
      return [land * (1 - b) * (1 - lit), land * b, sd, land * (1 - b) * lit];
    },
    // the way in behind Merlin's door
    glsl: `if (abs(vW.x - ${f1(HUT[0])}) < .9 && vW.z < ${f1(HUT[2] - 0.1)} && vW.z > ${f1(HUT[2] - 2.6)} && vW.y < ${f1(HUT[1] + 2.45)}) discard;`,
    tint: (x, z) => { const ash = 1 - 0.55 * (1 - smooth((Math.hypot(x - FIRE[0], z - FIRE[2]) - 0.8) / 1.6)), w = fbm2(x * 0.06, z * 0.06, 2, 1); return [ash * (1 + w * 0.2), ash, ash * (1 - w * 0.2)]; },
  });
  const outer = (x, z) => H(x, z) + Math.max(0, -z - 150) * 0.2;
  await ground(S, { bounds: [-500, -560, 500, 300], step: 14, rig: false, height: (x, z) => (Math.abs(x) < 108 && z > -148 && z < 108 ? H(x, z) - (Math.abs(x) < 95 && z > -135 && z < 95 ? 8 : 0.6) : outer(x, z)),
    layers: [{ id: 'grass', tint: '#6e6444', scale: 4 }, { id: 'forest_floor', tint: '#6e5a48', scale: 4 }], splat: (x, z, y, sl) => [1 - smooth((sl - 0.1) / 0.3), smooth((sl - 0.1) / 0.3)] });
  S.R.addWater({ kind: 'sea', y: 0, waves: 0.7 });

  // ------------------------------------------------------------ Merlin's door
  hut.put('dolmen', HUT[0], HUT[1], HUT[2]);
  passage(S, night);
  hut.put('lightbox', HUT[0] + 1.38, HUT[1] + 1.6, HUT[2] + 0.47);
  const door = new THREE.Group(), leaf = hut.object('hutdoor'); door.add(leaf); S.prop('hutdoor', door);
  door.userData.set = s => { leaf.rotation.y = s * 1.6; };
  const lampL = S.light([HUT[0] + 1.4, HUT[1] + 1.7, HUT[2] + 1.5], { color: night ? '#ffb060' : '#c0d8b0', intensity: night ? 4 : 0.6, range: 5, flicker: night ? 'candle' : 'magic' });

  // ------------------------------------------------------------ crags and camp
  const rocks = new Rocks(S), far = new Rocks(S);
  const put = (P, k, x, z, yaw = 0, s = 1, dy = 0, o) => P.put(k, x, H(x, z) + dy, z, yaw, s, o);
  const many = new Map(), inst = (k, x, z, yaw, s, dy = 0, rx = 0) => { if (!many.has(k)) many.set(k, []); many.get(k).push([x, H(x, z) + dy, z, yaw, s, rx]); };
  const crag = (x, z, w, h, lean, a, seed, R = rocks, o = {}) => {
    const tx = Math.cos(a), tz = -Math.sin(a), y = H(x, z);
    R.add(x, y, z, w, h, { seed, lean: [tx * lean, tz * lean], taper: 0.85, flat: 0.7, yaw: a + 0.3, ...o });
    if (R === rocks) {
      R.add(x - tx * w * 1.1 * Math.sign(lean), y, z - tz * w * 1.1 * Math.sign(lean), w * 0.6, h * 0.42, { seed: seed + 40, lean: [tx * lean * 0.4, tz * lean * 0.4], taper: 0.8, det: lo ? 3 : 6 });
      R.add(x + tx * w * 1.2 * Math.sign(lean) - Math.sin(a) * 0.8, y, z + tz * w * 1.2 * Math.sign(lean) - Math.cos(a) * 0.8, w * 0.55, w * 0.8, { seed: seed + 80, taper: 0.3, flat: 0.9, det: lo ? 2 : 5 });
    }
  };
  let bi = 0;
  for (const it of LAYOUT.items) {
    const { kind, x, y, z, yaw, s = 1 } = it;
    switch (kind) {
      case 'crag': crag(x, z, it.w, it.h, it.lean, yaw, it.seed); break;
      case 'cairn': gear.put('cairn', x, y - 0.03, z, yaw, 1); break;
      case 'gong': case 'scope': case 'chimepost': case 'woodpile': gear.put(kind, x, y, z, yaw); break;
      case 'cauldron': gear.put('stewpot', x, y, z, 0.4); break;
      case 'mat': gear.put('zenmat', x, y + 0.01, z, yaw); break;
      case 'table': gear.put('herbal', x, y, z, yaw); put(nat, 'keg', x + Math.cos(yaw) * 1.45, z - Math.sin(yaw) * 1.45, 1, 0.85); put(nat, 'hamper', x - Math.cos(yaw) * 1.4, z + Math.sin(yaw) * 1.4, yaw + 0.3); break;
      case 'logseat': nat.put('logseat', x, y - 0.06, z, yaw); break;
      case 'driftlog': nat.put('driftlog', x, y - 0.1, z, yaw); break;
      case 'garden': garden(g, nat, x, y, z, yaw, lo); break;
      case 'boulder': {
        const k = s > 3 ? 'boulder' : 'rock' + (bi++ % 4), sz = nat.size(k), q = s * 2.3 / sz[0];
        if (s > 3) rocks.add(x, y, z, s * 1.1, s * 1.3, { seed: 100 + bi++, taper: 0.45, flat: 0.85, det: lo ? 4 : 9 });
        else inst(k, x, z, yaw, [q, q * clamp(s * 1.1 / (sz[1] * q), 0.8, 1.5), q], -s * 0.15);
        break;
      }
    }
  }
  // clutter round the door
  put(nat, 'crock', -3.7, -78.7, 0.4); put(nat, 'claypot', -4.2, -78.4, 1, 0.8); put(nat, 'pail', -3.5, -78.1, 2);
  put(gear, 'seatstump', 3.5, -77.7, 1, 0.8); put(gear, 'kindling', 5.4, -78.6, 1.2, 1);
  put(nat, 'crate2', -6.6, -77.6, 0.5, 0.9); put(nat, 'crock', -6.6, -77.6, 2, 0.7, 0.54);
  put(gear, 'seatstump', 8.2, -74.6, 2, 0.9);
  // the hearth and seats round it
  // the embers glow only while the fire burns
  const pitM = heroMat(S.R, gear.pack, { glow: 0 }, L); S.trash.push(pitM); const pit = gear.object('firepit', { mat: pitM }); S.add(pit, ...FIRE);
  for (const [a, d] of [[-2.3, 3.7], [2.3, 3.7]]) put(gear, 'seatstump', FIRE[0] + Math.sin(a) * d, FIRE[2] + Math.cos(a) * d, a, 0.9);
  put(gear, 'kindling', -2.9, -63.6, 0.7, 1);

  // stones, stumps and mushrooms along the trail and round the clearing
  for (let i = 0; i < (lo ? 24 : mid ? 32 : 50); i++) {
    const p = TRAIL.at(rr()), sd = rr() < 0.5 ? -1 : 1, d = rr.range(3.2, 10) * sd, x = p[0] + Math.cos(p[3]) * d, z = p[2] - Math.sin(p[3]) * d;
    if (H(x, z) < 2.6) continue;
    if (i % 7 === 0) inst('rootstump', x, z, rr() * 6, rr.range(0.8, 1.2), -0.1);
    else if (i % 4 === 1) put(gear, 'shrooms', x, z, rr() * 6, rr.range(0.9, 1.5));
    else if (i % 5 === 2) inst('branch' + (i % 2), x, z, rr() * 6, rr.range(0.8, 1.4));
    else if (i % 3) inst('stone' + (i % 3), x, z, rr() * 6, rr.range(0.25, 0.6), -0.08); else inst('rock' + (i % 4), x, z, rr() * 6, rr.range(0.5, 0.9), -0.15);
  }
  for (const u of [0.2, 0.45, 0.7]) { const p = TRAIL.at(u), x = p[0] + Math.cos(p[3]) * 3.2, z = p[2] - Math.sin(p[3]) * 3.2; put(gear, 'cairn', x, z, u * 9, 0.8, -0.03); }
  // outcrops on the hillside
  for (let i = 0, n = 0; i < 200 && n < (lo ? 6 : mid ? 8 : 12); i++) {
    const p = TRAIL.at(rr.range(0.1, 0.85)), d = rr.range(8, 18) * (i % 2 ? 1 : -1), x = p[0] + Math.cos(p[3]) * d, z = p[2] - Math.sin(p[3]) * d;
    if (trailD(x, z) < 8 || dc(x, z) < 24 || H(x, z) < 3.5 || (x > 6 && x < 20 && z < 10) || TREES.some(t => Math.hypot(t[0] - x, t[1] - z) < 2.5)) continue;
    rocks.add(x, H(x, z), z, rr.range(1.2, 2.4), rr.range(1.5, 4.5), { seed: 200 + i, taper: rr.range(0.3, 0.8), lean: [rr.range(-1, 1), rr.range(-1, 1)], det: lo ? 3 : 7 }); n++;
  }
  const keep = [[-6, -80], [7, -80], [-15.5, -70], [15, -70], [-13, -70], [14, -68], [-14, -62], [-13, -58], [13, -59], [12, -58], [-12, -57]];
  const free = (x, z, m = 2) => keep.every(([a, b]) => Math.hypot(a - x, b - z) > m) && LAYOUT.items.every(it => Math.hypot(it.x - x, it.z - z) > (it.w || 1) + 0.8);
  for (let i = 0, n = 0; i < 300 && n < (lo ? 10 : mid ? 14 : 22); i++) {
    const a = rr.range(0.5, TAU - 0.5), d = rr.range(15, 22), x = C[0] + Math.sin(a) * d, z = C[2] + Math.cos(a) * d;
    if (!free(x, z) || trailD(x, z) < 4 || (Math.abs(x) < 8 && z < -76)) continue;
    n++;
    if (n % 6 === 0) inst('rootstump', x, z, rr() * 6, rr.range(0.9, 1.3), -0.1);
    else if (n % 6 === 3) inst('logseat', x, z, a + rr.range(-0.5, 0.5), rr.range(0.9, 1.3), -0.1);
    else if (n % 4 === 1) put(gear, 'shrooms', x, z, rr() * 6, rr.range(1, 1.6));
    else inst(n % 2 ? 'rock' + (n % 4) : 'stone' + (n % 3), x, z, rr() * 6, rr.range(0.5, 1.1), -0.12);
  }
  for (let i = 0; i < (lo ? 4 : 14); i++) { const a = rr() * TAU, d = rr.range(6, 16), x = C[0] + Math.sin(a) * d, z = C[2] + Math.cos(a) * d; if (free(x, z, 1.5) && Math.hypot(x + 11, z + 55) > 3 && Math.hypot(x + 7, z + 66) > 2.5) inst('branch' + (i % 2), x, z, rr() * 6, rr.range(0.6, 1)); }
  // glowing toadstools near the hut
  for (let i = 0, n = 0; i < 60 && n < 7; i++) { const a = rr() * TAU, d = rr.range(4, 9), x = Math.sin(a) * d, z = HUT[2] - 3 + Math.cos(a) * d * 0.7; if ((Math.abs(x) < 3 && z > HUT[2] - 3) || !free(x, z, 1.2)) continue; n++; put(gear, 'glowshrooms', x, z, rr() * 6, rr.range(0.8, 1.3)); }

  // beach wrack
  for (let i = 0; i < (lo ? 12 : 36); i++) {
    const x = rr.range(-28, 28), z = rr.range(44, shore(x) - 1); if (Math.abs(x - 1) < 5 && z > 49) continue;
    if (i % 3 === 0) { if (!(x > -12 && x < -4 && z < 52)) inst('branch' + (i % 2), x, z, rr() * 6, rr.range(0.7, 1.3)); }
    else if (i % 3 === 1) inst('stone' + ((i >> 1) % 3), x, z, rr() * 6, rr.range(0.15, 0.4), -0.04);
    else if (!(x > -12 && x < -4 && z < 52)) g.at(x, H(x, z), z, rr() * 6, () => g.use('worn', '#8a7a66').box(rr.range(0.6, 1.6), 0.05, 0.2, 0, -0.01, 0, { bev: 0.01 }));
  }
  put(nat, 'keg', 17, 56, 0.3, 1, -0.1); put(nat, 'keg', 18.2, 56.6, 1, 1, 0.35, { rz: 1.5 }); put(nat, 'crate2', -12, 58.5, 0.4, 1.2, -0.15, { rx: 0.15 });
  inst('driftlog', -21, 47, 1.9, 1.1, -0.1); inst('driftlog', 20, 52, -0.4, 0.9, -0.1);
  // headland crags and the reef under the wreck
  for (let i = 0; i < 16; i++) { const sd = i % 2 ? 1 : -1, z = 30 + (i >> 1) * 9, x = sd * (37 + (i >> 1) * 3 + rr() * 4); far.add(x, H(x, z) - 3, z, rr.range(6, 10), rr.range(10, 20), { seed: 300 + i, taper: rr.range(0.3, 0.7), flat: 0.8, lean: [sd * 2, 0], det: lo ? 3 : 7, sink: 0.2 }); }
  for (let i = 0; i < 9; i++) far.add(16 + Math.sin(i * 2.4) * (9 + i * 1.5), -2, 104 + Math.cos(i * 2.4) * (9 + i), 3.5 + (i % 3) * 1.5, 4 + (i * 5) % 7, { seed: 400 + i, taper: 0.6, det: lo ? 2 : 5, sink: 0.3 });
  rocks.build(rockM); far.build(rockM, { shadow: false });
  for (const [k, list] of many) nat.inst(k, list, { shadow: !k.startsWith('branch') && !(mid && (k.startsWith('stone') || k === 'rootstump')) });

  // ------------------------------------------------------------ the wreck offshore
  if (wrecked) {
    const wreck = S.make(w => { hull(w, { far: true }); masts(w, { broken: true }); w.with({ mat: 'sailcloth', col: '#b8a890' }, () => w.grid(8, 8, (u, t) => [1 + u * 7 + t, 6.5 - t * 7 - u * 2, 2.5 + u * 5 + Math.sin(u * 9 + t * 4) * 0.4], { skip: (u, t) => noise2(u * 5, t * 5, 3) > 0.45 - t * 0.4 })); }, { shadow: false });
    S.add(wreck, 16, 1.2, 104, 2.2); wreck.rotation.set(-0.12, 2.2, 0.32, 'YXZ');
  }

  // ------------------------------------------------------------ woods
  const tr = rng(5);
  TREES.forEach(([x, z, , s], i) => {
    const d = dc(x, z), t = trailD(x, z), pick = tr(), near = camp ? Math.min(d - 18, v ? 99 : t - 4) : z > -10 ? t - 4 : 99;
    if (lo && near > 12 && i % 2) return;
    if (mid && !lo && near > 16 && i % 3 === 0) return;
    const kind = d < 26 ? (pick < 0.62 ? 'maple' : pick < 0.9 ? 'umbrella' : 'oak') : pick < 0.4 ? 'maple' : pick < 0.85 ? 'umbrella' : 'oak';
    const inward = d < 24 ? 1.2 / d : 0;
    W.tree(kind, x, H(x, z) - 0.1, z, { s, far: near > 26, lod: near < 8 ? 1 : near < 16 ? 0.6 : 0.4, ...(inward ? { lean: [(C[0] - x) * inward, (C[2] - z) * inward] } : {}) });
  });
  // a few trees standing forward of the ring, framing the clearing
  for (const [x, z, kind, s] of [[-13.5, -73.5, 'maple', 1.05], [14, -74, 'maple', 1.1], [-5.5, -90, 'umbrella', 1.1], [6, -91, 'umbrella', 1.2], [-10.5, -84, 'maple', 1.2], [10.5, -85, 'maple', 1.15], [0, -93, 'maple', 1.3], [-4, -99, 'maple', 1.3], [5, -99, 'maple', 1.2], [-17, -57, 'maple', 0.95], [16.8, -64.5, 'umbrella', 1]]) W.tree(kind, x, H(x, z) - 0.1, z, { s, lod: camp ? 1 : 0.4, lean: [-x * 0.06, (C[2] - z) * 0.06] });
  for (let i = 0, n = 0; i < 1500 && n < (lo ? 150 : mid ? 220 : 420); i++) {
    const x = rr.range(-260, 260), z = rr.range(-330, 50); if ((Math.abs(x) < 82 && z > -127) || (Math.abs(x) < 40 && z > 20)) continue;
    const y = outer(x, z); if (y < 5) continue; n++;
    W.tree(rr() < 0.5 ? 'maple' : 'umbrella', x, y - 0.5, z, { s: rr.range(1.2, 2), far: true });
  }
  // undergrowth
  const shrubs = [['#64683e', '#868656'], ['#74643e', '#96845a'], ['#7c5444', '#9a7058'], ['#58623c', '#78805a']];
  const open = (x, z) => dc(x, z) > 16.5 && trailD(x, z) > 3.6 && H(x, z) > 2.8 && !(Math.abs(x) < 5 && z < -76 && z > -86) && free(x, z, 1.5);
  for (let i = 0, n = 0; i < 900 && n < (lo ? 30 : mid ? 55 : 90); i++) {
    const x = rr.range(-36, 36), z = rr.range(-95, 34); if (!open(x, z) || (dc(x, z) > 30 && trailD(x, z) > 14)) continue;
    n++; W.bush(x, H(x, z) - 0.1, z, rr.range(0.7, 1.5), { cols: rr.pick(shrubs), cell: n % 3 ? LEAF.shrub : LEAF.maple });
  }
  for (let i = 0, n = 0; i < 1500 && n < (lo ? 30 : mid ? 80 : 160); i++) {
    const x = rr.range(-34, 34), z = rr.range(-94, 30); if (!open(x, z) || fbm2(x * 0.1, z * 0.1, 2, 31) < -0.05 || (dc(x, z) > 30 && trailD(x, z) > 12)) continue;
    n++; W.fern(x, H(x, z) - 0.05, z, rr.range(0.6, 1.1), { cols: n % 3 ? ['#66703e', '#8c8c58'] : ['#8a6a48', '#a88860'] });
  }
  // tall grass about the foot of the mound and the crags
  for (let i = 0; i < (lo ? 40 : mid ? 90 : 160); i++) {
    const c = i % 2 ? LAYOUT.of('crag')[i % 10] : null, a = rr() * TAU, d = c ? c.w + rr.range(0.2, 2) : rr.range(3, 11);
    const x = c ? c.x + Math.sin(a) * d : Math.sin(a) * d * 1.2, z = c ? c.z + Math.cos(a) * d : HUT[2] - 4 + Math.cos(a) * d * 0.6;
    if ((Math.abs(x) < 3 && z > HUT[2] - 2.5) || bare(x, z) > 0.5) continue;
    W.tuft(x, H(x, z) - 0.05, z, rr.range(0.5, 0.9));
  }
  for (let i = 0, n = 0; i < 800 && n < (lo ? 20 : 110); i++) {
    const a = rr() * TAU, d = rr.range(5, 24), x = C[0] + Math.sin(a) * d, z = C[2] + Math.cos(a) * d;
    if (Math.hypot(x + 7, z + 66) > 2 && Math.hypot(x + 11, z + 55) > 2.6 && Math.hypot(x - FIRE[0], z - FIRE[2]) > 4 && (d > 12 || rr() < 0.3)) { n++; W.litter(x, z, rr.range(0.35, 0.6), H, { cols: LITTER[n % 3] }); }
  }
  for (let i = 0; i < 40; i++) { const p = TRAIL.at(i / 40), x = p[0] + Math.sin(i * 7) * 1.6, z = p[2] + Math.cos(i * 5) * 1.6; if (z < 30) W.litter(x, z, rr.range(0.35, 0.6), H, { cols: LITTER[i % 3] }); }
  W.build();

  const grassy = (x, z) => { const y = H(x, z); if (Math.abs(x) < 2.8 && z < -79 && z > -84) return 0; if (Math.hypot(x + 11, z + 55) < 2.2 || Math.hypot(x + 7, z + 66) < 1.3) return 0; return (1 - sandy(x, z, y)) * (1 - smooth((bare(x, z) - 0.35) / 0.5)) * (1 - 0.5 * wooded(x, z)); };
  const grass = (o) => {
    if (!S.shared || !S.world.grass) return cover(S, { bounds: o.bounds, n: 6000, mask: grassy, col: '#7a7a30', col2: '#b09a40', size: 0.5, kit: false, seed: o.seed });
    const m = S.world.grass({ height: H, mask: grassy, water: -1e9, flowers: 0, base: '#4a4628', tip: '#968e58', alt: '#b09c68', ...o }); S.root.add(rigGrass(S, m)); return m;
  };
  if (camp || !lo) grass({ bounds: [-30, -96, 30, -40], kind: 'meadow', tall: 0.34, density: 1.6, seed: 5, clump: 0.15, max: hi ? 16000 : undefined, maxSlope: 60, far: hi ? 36 : undefined });
  if (!v || beach) grass({ bounds: [-32, -40, 32, 46], kind: 'tall', tall: 0.62, density: 1.4, seed: 6, clump: 0.2, max: hi ? 14000 : undefined, tip: '#9c9060', alt: '#b8a474', far: hi ? 36 : undefined });

  S.root.add(S.make(f => { range(f, { r: 520, depth: 250, h: 140, from: 1.7, to: 4.6, seed: 4, col: '#6a5c48', col2: '#7a7080', peaks: 0.6, y: 0 }); island(f, -300, 600, 160, 50, { seed: 3, sx: 2 }); island(f, 400, 520, 120, 40, { seed: 9, sx: 1.6 }); }, { shadow: false, rig: false }));

  // ------------------------------------------------------------ props the chapters bring in
  const one = (P, k, s = 1, o = {}) => p => { const grp = new THREE.Group(), m = P.object(k, o), q = (p.data.s || 1) * s; m.scale.setScalar(q); if (o.y) m.position.y = o.y; if (o.ry) m.rotation.y = o.ry; grp.add(m); return grp; };
  S.maker('boulder', one(nat, 'boulder', 0.85, { y: -0.1 }));
  S.maker('stump', one(gear, 'seatstump', 1.75));
  S.maker('firewood', one(gear, 'kindling'));
  S.maker('driftwood', one(nat, 'driftlog', 0.38));
  S.maker('barrel', one(nat, 'keg'));
  S.maker('pot', one(nat, 'claypot', 1.1));
  const pitLit = night ? heroMat(S.R, gear.pack, { glow: 5 }, L) : gear.mat; if (night) S.trash.push(pitLit);
  S.maker('campfire', one(gear, 'firepit', 0.6, { mat: pitLit }));
  S.maker('branch', () => W.bough(4, 1.7));
  // the net hangs from a line slung between the two evil trees
  let line = null;
  S.maker('net', p => {
    const ob = S.make(n => net(n));
    if (line) line.removeFromParent();
    const mat = S.R.material('rope', { tint: '#7a6648' }), seg = new THREE.CylinderGeometry(0.04, 0.04, 1, 6, 1, true).translate(0, 0.5, 0);
    line = new THREE.Group(); const legs = [0, 1].map(() => { const m = new THREE.Mesh(seg, mat); m.castShadow = true; line.add(m); return m; });
    S.root.add(line); S.trash.push(seg);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), mine = line;
    S.tick((dt, gm) => {
      if (mine !== line) return;
      mine.visible = gm.props.get(p.id) === p;
      if (!mine.visible) return;
      ['ed', 'steve'].forEach((id, i) => {
        const t = gm.actor(id), m = legs[i]; m.visible = !!t && Math.hypot(t.pos[0] - p.pos[0], t.pos[2] - p.pos[2]) < 9;
        if (!m.visible) return;
        A.set(p.pos[0], p.pos[1] + 3.2, p.pos[2]); B.set(t.pos[0], t.pos[1] + Math.min(6.2, t.height * 0.8), t.pos[2]).sub(A);
        const l = B.length(); m.position.copy(A); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(Y, B.divideScalar(l));
      });
    });
    return ob;
  });
  let heap = null; S.maker('leafpile', () => { const grp = new THREE.Group(); grp.add(W.leafMesh(heap ||= W.heap(0.8))); return grp; });
  if (am) for (const [k, h, s] of [['plank', 'gangplank', 1], ['wreckage', 'pianowreck', 1]]) S.maker(k, () => { const grp = new THREE.Group(); loadPack(S.R, 'raid').then(pk => { const m = raidM ||= heroMat(S.R, pk, {}, L); const o = new THREE.Mesh(pk.models.get(h).geo, m); o.castShadow = o.receiveShadow = true; o.scale.setScalar(s); grp.add(o); }); return grp; });
  let raidM = null; S.trash.push({ dispose: () => raidM?.dispose() });
  const swaps = { firewood: [gear, 'kindling'], toadstool: [gear, 'glowshrooms'] }, kitPickup = S.kitPickup.bind(S);
  S.kitPickup = p => {
    const sw = swaps[p.q]; if (!sw) return kitPickup(p);
    const ob = sw[0].object(sw[1], { shadow: false }), grp = new THREE.Group(), bb = new THREE.Box3().setFromObject(ob), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    ob.position.sub(c); grp.add(ob); grp.scale.setScalar((p.fit || 0.7) / Math.max(sz.x, sz.y, sz.z)); return grp;
  };

  // ------------------------------------------------------------ fire and magic, driven by ctl
  const real = !!(S.R.kit && S.fx?.emit);
  const fireL = S.light([FIRE[0], FIRE[1] + 1.1, FIRE[2]], { name: 'fire', color: '#ff9a58', intensity: 8, range: 16, flicker: 'fire', priority: 3 });
  let fire;
  if (real) {
    let e = null, col = '';
    fire = { level(k) { if (k > 0.05 && !e) e = S.fx.emit('fire', { pos: [FIRE[0], FIRE[1] + 0.15, FIRE[2]], scale: 0.95 * k, light: false, keep: true, ...(col ? { color: col } : {}) }); else if (k <= 0.05 && e) { e.stop(); e = null; } else if (e) e.set({ scale: 0.95 * Math.min(k, 1.5), rate: 0.5 + 0.5 * k }); },
      tint(c) { col = c; e?.set({ color: c || undefined }); }, dispose() { e?.stop(true); } };
  } else {
    const f = flames(S, [[FIRE[0], FIRE[1] + 0.1, FIRE[2], 0.9]], { per: 5, k: 1.1, hot: '#ffc060', col: '#ff4a10' });
    const sparks = motes(S, { center: [FIRE[0], FIRE[1] + 2.5, FIRE[2]], size: [1.6, 5, 1.6], n: 40, vel: [0.1, 1.4, 0], r: 0.025, sway: 0.3, k: 3 });
    fire = { level(k) { f.level(k); sparks.visible = k > 0.05; }, tint(c) { f.tint(c ? '#7090ff' : '#ffc060', c || '#ff4a10'); }, dispose() {} };
  }
  const halo = halos(S, [[FIRE[0], FIRE[1] + 0.8, FIRE[2], 3.2]], { k: 0.5 });
  const sm = smoke(S, [FIRE[0], FIRE[1] + 1.4, FIRE[2]], { col: night ? '#5a5058' : '#b0a8a0', alpha: 0.16 });
  const pot = LAYOUT.of('cauldron')[0];
  if (real) { S.emit('fire', { pos: [pot.x, pot.y + 0.05, pot.z], scale: 0.45, light: false, smoke: false }); S.emit('steam', { pos: [pot.x, pot.y + 1, pot.z], scale: 0.8, rate: 0.4, color: '#a8ac98' }); }
  else { flames(S, [[pot.x, pot.y + 0.05, pot.z, 0.4]], { per: 2 }); smoke(S, [pot.x, pot.y + 1, pot.z], { h: 3, r: 0.4, n: 10, col: '#c8d0b0', alpha: 0.2 }); }
  if (night) {
    motes(S, { center: [0, 18.5, -66], size: [44, 4, 40], n: 36, col: '#d0e070', col2: '#ffd070', vel: [0.2, 0.05, 0.1], r: 0.035, sway: 0.8, k: 2 });
    S.light([pot.x, pot.y + 0.6, pot.z + 0.6], { color: '#ff9040', intensity: 4, range: 7, flicker: 'fire' });
    S.light([9.5, 17.4, -73.3], { color: '#ffb060', intensity: 2.5, range: 5, flicker: 'candle' });
  } else if (camp) {
    if (real) { if (!v) S.emit('falling_leaves', { pos: [0, 14, -10], size: [40, 10, 60], variant: 'autumn' }); }
    else motes(S, { center: [0, 21, -60], size: [40, 10, 40], n: 120, col: '#c0501e', col2: '#e0a030', vel: [0.8, -0.9, 0.3], r: 0.07, sway: 0.8, add: false, leaf: true, k: 0.9, alpha: 1, twinkle: 0 });
    const d = toward(sun.el, sun.az);
    if (!lo) for (const [x, z, r] of [[-8, -70, 1.4], [6, -74, 1.8], [-13, -58, 1.2], [12, -62, 1.5]]) S.volume({ type: 'shaft', pos: [x + d[0] * 22, 16 + d[1] * 22, z + d[2] * 22], to: [x, 16, z], radius: r, intensity: 0.18 });
  }
  if (beach && real) S.emit('birds', { pos: [0, 0, 70], size: [50, 8, 30], variant: 'gull', count: 6 });

  const vis = real ? smokeVision(S) : vision(S), visL = S.light([0, 19, -60], { color: '#60b0ff', intensity: 5, range: 10, flicker: 'magic', priority: 2 });
  const vort = vortex(S, [2, 16, -58.5], { r0: 3, r1: 1.5, h: 10 });
  let lit = 'fire', fk = night ? 1 : 0, va = 0, vf = 0, vk = 0, tinted = '';
  const glowC = new THREE.Color('#ff8a48');

  S.decal('ash', [FIRE[0], FIRE[1], FIRE[2]], { size: 3.6, height: H });
  S.wear(['scuff', 'dust'], [-16, -80, 16, -46], 14, { height: H, size: [1.5, 3], opacity: 0.35, ok: (x, z) => Math.hypot(x - FIRE[0], z - FIRE[2]) > 4 && Math.hypot(x + 7, z + 66) > 2.5 && Math.hypot(x + 11, z + 55) > 3 });
  for (let i = 0; i < 24; i++) { const p = TRAIL.at(i / 24), x = p[0] + Math.sin(i * 7) * 1.2, z = p[2] + Math.cos(i * 5) * 1.2; if (z < 40 && i % 3 === 0) S.decal('footprints', [x, H(x, z), z], { size: 2, height: H, yaw: p[3], opacity: 0.5 }); }
  S.wear(['sand', 'wet'], [-24, 46, 24, 60], 12, { height: H, size: [2, 4], opacity: 0.5 });
  return S.done({
    ao: false, chunk: 80, dispose() { fire.dispose(); vis.dispose?.(); },
    update(dt, gm) {
      const c = S.ctl, d = dt;
      fk = damp(fk, c.fire ?? (night ? 1 : 0), 4, d); fire.level(fk); fireL.level(c.fireCol ? fk * 0.6 : fk); halo.level(fk * 0.12); sm.visible = fk > 0.05;
      const tn = c.fireCol || ''; if (tn !== tinted) { tinted = tn; fire.tint(tn); glowC.set(tn || '#ff8a48'); if (tn) glowC.lerp(new THREE.Color(0.6, 0.6, 0.6), 0.3); fireL.set({ color: tn ? '#' + glowC.getHexString() : '#ff9a58' }); }
      if (night) L.set(1 + 0.8 * (1 - Math.min(1, fk)), 1 + 0.9 * (1 - Math.min(1, fk))); // eyes adjust while the hearth is cold
      // faces take the colour of whatever burns
      const mood = !night ? '' : (c.fire ?? 1) > 0.05 ? tn || 'fire' : 'moon';
      if (mood !== lit) { lit = mood; S.R.shotLight?.(mood === 'fire' ? null : mood === 'moon' ? { preset: 'moon', from: 'sun', color: '#a0b0d8', ev: -0.2, hold: true } : { color: '#' + new THREE.Color(tn).lerp(new THREE.Color(1, 1, 1), 0.45).getHexString(), rimColor: tn, ev: -0.5, hold: true }); }
      const fl = 0.9 + 0.1 * Math.sin(S.t * 11) * Math.sin(S.t * 7.3);
      if (pit.material.u?.uHp) pit.material.u.uHp.value.z = fk * 6 * fl;
      const gk = fk * fl * (tn ? 0.45 : 0.7); L.u.uFire.value.set(glowC.r * gk, glowC.g * gk, glowC.b * gk, 0);
      if (night) { let f2 = null; for (const p of gm.props.values()) if (p.data?.make === 'campfire') f2 = p.pos; L.u.uFire2.value.set(f2 ? f2[0] : 0, f2 ? f2[1] + 0.6 : -100, f2 ? f2[2] : 0, f2 ? 0.5 : 0); }
      va = damp(va, c.vis ? 1 : 0, 3, d); vf = damp(vf, c.form ?? 1, 4, d);
      vis.set({ ...(c.vis ? { shape: c.vis } : {}), on: !!c.vis, alpha: va, form: vf, pos: c.visAt || [FIRE[0], FIRE[1] + 3.3, FIRE[2]], from: c.visFrom || [FIRE[0], FIRE[1] + 0.8, FIRE[2]], size: c.visSize || 1.4, col: c.visCol || '#5ab0ff' });
      visL.set({ pos: vis.st.pos, color: c.visCol || '#60b0ff' }); visL.level(va);
      vk = damp(vk, c.vortex || 0, 3, d); vort.level(vk); if (c.vortexAt) vort.position.fromArray(c.vortexAt);
      lampL.level(c.lamp ?? 1);
    },
  });
}

// The dark way into the hill behind the door, with a little warmth deep inside.
function passage(S, night) {
  const P = [], C = [], I = [], n = 12, m = 8, near = new THREE.Color(night ? '#3a2c24' : '#4a3e34'), far = new THREE.Color(night ? '#2a1608' : '#120c08'), c = new THREE.Color();
  const at = (u, v) => { const a = (u * 2 - 1) * 2.3, b = clamp(a, -1.5, 1.5), k = 1 + noise2(u * 6, v * 5, 3) * 0.1; return [Math.sin(b) * 0.95 * k, Math.max(-0.02, 0.9 + Math.cos(b) * 1.5 * k - (Math.abs(a) - Math.abs(b)) * 1.6), -0.05 - v * 2.7]; };
  const add = (p, v, k = 1) => { P.push(HUT[0] + p[0], HUT[1] + p[1], HUT[2] + p[2]); c.copy(near).lerp(far, smooth(v * 1.6)).multiplyScalar(k * (1 - 0.6 * Math.sin(Math.min(1, v) * Math.PI))); C.push(c.r, c.g, c.b); return P.length / 3 - 1; };
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) add(at(i / n, j / m), j / m, 0.8 + 0.4 * (noise2(i * 1.7, j * 1.3, 8) * 0.5 + 0.5));
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; I.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  const o = add([0, 1, -2.75], 1, 1.4); for (let i = 0; i < n; i++) I.push(o, m * (n + 1) + i, m * (n + 1) + i + 1);
  const f = P.length / 3; for (let j = 0; j <= m; j++) { add([-1, -0.01, -0.05 - j / m * 2.7], j / m); add([1, -0.01, -0.05 - j / m * 2.7], j / m); if (j) { const a = f + j * 2; I.push(a - 2, a - 1, a + 1, a - 2, a + 1, a); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(0.6, 0.6, 0.6) });
  S.trash.push(geo, mat); S.root.add(new THREE.Mesh(geo, mat));
}

// Pictures in the smoke, drawn by the shared effects.
function smokeVision(S) {
  const KNOWN = new Set(['waffle', 'pram', 'unicorn', 'nest', 'bird', 'chick', 'crown', 'heart', 'star']), own = {}, st = { pos: [0, 0, 0] };
  const shape = n => (KNOWN.has(n) ? n : (own[n] ||= (c, s) => { c.save(); c.scale(s / 256, s / 256); (SHAPES[n] || SHAPES.spiral)(c); c.restore(); }));
  let e = null;
  return { st, dispose() { e?.stop(true); }, set(p) {
    Object.assign(st, p);
    if (p.on && !e) e = S.fx.emit('smoke_vision', { pos: st.from, to: st.pos, shape: shape(st.shape), size: st.size * 1.9, color: st.col, form: 0.8, amount: 0, keep: true, warm: false });
    if (!e) return;
    if (!p.on) { e.stop(); e = null; return; }
    e.set({ pos: st.from, to: st.pos, shape: shape(st.shape), size: st.size * 1.9, color: st.col, amount: 0.15 + 0.6 * st.form });
  } };
}

// A raked sand garden: furrows ring two stones inside a kerb of smaller ones.
function garden(g, nat, x, y, z, yaw, lo) {
  const R = 1.8, stones = [[0.5, -0.3, 0.45], [-0.65, 0.45, 0.3]], n = lo ? 24 : 72;
  g.at(x, y, z, yaw, () => g.use('sand', '#c8b898').with({ uvK: 0.5 }, () => g.grid(n, n, (u, v) => {
    const a = u * TAU, r = (1 - v) * R, px = Math.sin(a) * r, pz = Math.cos(a) * r;
    let d = R - r; for (const [sx, sz, sr] of stones) d = Math.min(d, Math.max(0, Math.hypot(px - sx, pz - sz) - sr * 0.8));
    const f = Math.sin(d * 34) * 0.5 + 0.5, k = 0.72 + f * 0.12;
    return [px, 0.03 + f * 0.025 - (r > R - 0.05 ? 0.05 : 0), pz, 0.75 + f * 0.25, [k, k * 0.94, k * 0.82]];
  }, { wrap: true })));
  const w = (px, pz) => [x + px * Math.cos(yaw) + pz * Math.sin(yaw), z - px * Math.sin(yaw) + pz * Math.cos(yaw)];
  stones.forEach(([sx, sz, sr], i) => { const [a, b] = w(sx, sz); nat.put('rock' + (i * 2), a, y - 0.05, b, i * 2, [sr * 0.9, sr * 1.6, sr * 0.9]); });
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, [px, pz] = w(Math.sin(a) * 1.95, Math.cos(a) * 1.95); nat.put('stone' + (i % 3), px, y - 0.06, pz, a, [0.5, 0.7, 0.35]); }
}

// A bag of knotted rope hanging from above, origin at its bottom.
function net(g) {
  const R = t => 0.2 + 1.15 * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.62) * (1 - smooth((t - 0.5) / 0.5) * 0.97), N = 16, at = (a, t) => [Math.sin(a) * R(t), t * 3.2 + 0.05 * Math.sin(a * 3), Math.cos(a) * R(t)];
  g.use('rope', '#7a6648');
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) g.tube(Array.from({ length: 13 }, (_, k) => at(i / N * TAU + s * k / 12 * 2.2, k / 12)), 0.028, { seg: 4, smooth: false });
  g.torus(0.3, 0.03, 0, 0.02, 0, { seg: 12, tube: 4 }); g.cyl(0.28, 0.03, 0, 0, 0, { seg: 10 });
  for (let i = 0; i < 4; i++) g.torus(0.14, 0.035, 0, 3.05 + i * 0.06, 0, { seg: 10, tube: 4 });
}
