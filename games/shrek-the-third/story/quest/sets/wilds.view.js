import { Scene, loadModels, model, damp } from '../kit/scene.js';
import { P } from '../kit/props.js';
import { terrain, range, island, crag } from '../kit/land.js';
import { tree, forest, cover, flowers, farTrees, PAL } from '../kit/flora.js';
import { hull, rig } from '../kit/ship.js';
import { flames, halos, motes, smoke, vision, vortex } from '../kit/glow.js';
import { fbm2, smooth, rng, noise2 } from '../../../core/math.js';
import { C, FIRE, HUT, TRAIL, TREES, LAYOUT, H, shore } from './wilds.js';

const TAU = Math.PI * 2;

export async function build(ctx) {
  const S = new Scene(ctx, { seed: 31, kit: { moss: 0.4, grime: 0.5 } }), v = S.variant, g = S.geo, night = v === 'night', r = S.r;
  await Promise.all([loadModels(ctx.R, 'wilds'), loadModels(ctx.R, 'ship')]);
  const dc = (x, z) => Math.hypot(x - C[0], z - C[2]);
  const bare = (x, z) => { // 0 grass .. 1 trodden earth
    const n = fbm2(x * 0.15, z * 0.15, 2, 4) * 6;
    const yard = 1 - smooth((Math.hypot(x - C[0], (z - C[2] + 2) * 0.9) + n - 9) / 5);
    const path = z < 50 && z > -60 ? 1 - smooth((TRAIL.near(x, z).d + n * 0.25 - 1.2) / 1.5) : 0;
    return Math.max(yard, path);
  };
  const sandy = (x, z, y) => 1 - smooth((y + fbm2(x * 0.1, z * 0.1, 2, 8) * 1.2 - 2.3) / 0.8);

  // ground
  terrain(S, {
    bounds: [-110, -150, 110, 110], res: 200,
    layers: [{ id: 'meadow', tint: '#8a8a3c' }, { id: 'dirt', tint: '#b89a70', scale: 2 }, { id: 'sand', tint: '#e6c49a', scale: 2.5 }, { id: 'rock', tint: '#8a7c6c', tri: true, scale: 2 }],
    splat: (x, z, y, sl) => { const rk = smooth((sl - 0.3) / 0.15), sd = sandy(x, z, y), b = bare(x, z); return [(1 - rk) * (1 - sd) * (1 - b), (1 - rk) * (1 - sd) * b, (1 - rk) * sd, rk]; },
    tint: (x, z, y) => { const wet = 1 - 0.4 * (1 - smooth(y / 0.7)); const ash = 1 - 0.5 * (1 - smooth((Math.hypot(x - FIRE[0], z - FIRE[2]) - 0.6) / 1.4)); const k = wet * ash, w = fbm2(x * 0.06, z * 0.06, 2, 1); return [k * (1 + w * 0.3), k, k * (1 - w * 0.3)]; },
  });
  // outer skirt
  terrain(S, { bounds: [-500, -560, 500, 300], res: 60, height: (x, z) => (Math.abs(x) < 108 && z > -148 && z < 108 ? H(x, z) - (Math.abs(x) < 95 && z > -135 && z < 95 ? 8 : 0.6) : H(x, z) + Math.max(0, -z - 150) * 0.2), layers: [{ id: 'meadow', tint: '#7a6a34', scale: 4 }, { id: 'rock', tint: '#8a7c6c', scale: 4 }], splat: (x, z, y, sl) => [1 - smooth((sl - 0.2) / 0.2), smooth((sl - 0.2) / 0.2)] });
  S.R.addWater({ kind: 'sea', y: 0, waves: 0.7 });

  // ------------------------------------------------------------ the hut and the stones
  g.put(model('dolmen'), HUT[0], HUT[1], HUT[2]);
  g.put(model('lightbox'), HUT[0] + 1.35, HUT[1] + 1.55, HUT[2] + 0.55, 0.1, 1.2);
  const door = S.object(model('hutdoor')); S.prop('hutdoor', door);
  door.userData.set = s => { door.children.forEach(c => { c.rotation.y = -s * 1.7; }); };
  const lampL = S.light([HUT[0] + 1.4, HUT[1] + 1.7, HUT[2] + 1.4], { color: '#70f0c0', intensity: night ? 5 : 2, range: 6, flicker: 'magic' });

  for (const it of LAYOUT.items) {
    const { kind, x, y, z, yaw, s = 1 } = it;
    if (kind.startsWith('menhir') || kind === 'trilithon' || kind === 'cairn' || kind === 'gong' || kind === 'scope') { g.put(model(kind), x, y - (kind === 'cairn' ? 0.05 : 0), z, yaw, s); continue; }
    g.at(x, y, z, yaw, () => {
      switch (kind) {
        case 'cauldron':
          P.campfire(g, { lit: false }); g.at(0, 0.25, 0, () => P.cauldron(g, { col: '#90b050' }));
          g.use('wood', '#5a4030'); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; g.tube([[Math.sin(a) * 1.1, 0, Math.cos(a) * 1.1], [0, 2.3, 0]], 0.05, { seg: 6 }); }
          g.use('iron').tube([[0, 2.3, 0], [0, 1.1, 0]], 0.015, { seg: 4 }); break;
        case 'chimepost':
          g.use('bark').tube([[0, -0.2, 0], [0.1, 1.5, 0], [0, 2.8, 0.1], [0, 3.1, 0.8], [0, 2.9, 1.3]], t => 0.12 - t * 0.07, { seg: 7 });
          g.put(model('chimes'), 0, 2.95, 1.1); g.put(model('chimes'), 0.05, 3.05, 0.6, 1, 0.7); break;
        case 'mat': g.use('cloth1', '#8a4a7a').cyl(1.1, 0.03, 0, 0, 0, { seg: 20, bev: 0 }); g.use('cloth1', '#d8a040').torus(0.8, 0.04, 0, 0.03, 0, { sy: 0.3, seg: 20, tube: 4 }); g.use('velvet', '#3a6a7a').ball(0.4, 0, 0.08, 0, { sy: 0.35 }); break;
        case 'logseat': P.log(g, { len: 3.6, r: 0.3 }); break;
        case 'driftlog': g.use('worn', '#b0a088').tube([[-1.8, 0.25, 0], [0, 0.3, 0.15], [1.8, 0.2, -0.1]], t => 0.32 - t * 0.14, { seg: 9, cap: true }); for (let i = 0; i < 5; i++) { const a = i * 1.3; g.tube([[-1.7, 0.3, 0], [-2.2, 0.4 + Math.sin(a) * 0.5, Math.cos(a) * 0.6], [-2.5, 0.5 + Math.sin(a) * 0.9, Math.cos(a) * 1]], t => 0.12 - t * 0.1, { seg: 5 }); } break;
        case 'woodpile': for (let j = 0; j < 3; j++) for (let i = 0; i < 5 - j; i++) g.at(-0.7 + i * 0.34 + j * 0.17, j * 0.28, 0, Math.PI / 2, () => P.log(g, { len: 0.9, r: 0.16 })); break;
        case 'garden': // a raked sand garden with stones
          g.use('sand', '#d8c8a8').cyl(1.8, 0.06, 0, -0.02, 0, { seg: 24, bev: 0 }); g.use('sand', '#b8a888'); for (let i = 1; i < 7; i++) g.torus(i * 0.25, 0.025, 0, 0.04, 0, { seg: 28, tube: 3, sy: 0.5 });
          for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; g.at(Math.sin(a) * 1.9, 0, Math.cos(a) * 1.9, a, () => P.rock(g, 0.22, { det: 1 })); }
          g.at(0.5, 0, -0.3, () => P.rock(g, 0.4)); g.at(-0.6, 0, 0.4, () => P.rock(g, 0.25)); break;
        case 'table':
          P.table(g, { mat: 'wood' }); g.at(-0.5, 0.8, 0, () => P.books(g, { n: 3 })); ['#c040e0', '#40c0e0', '#e0c040', '#60e080'].forEach((c, i) => g.at(0.1 + i * 0.2, 0.8, (i % 2) * 0.2 - 0.1, () => P.potion(g, { col: c })));
          g.at(0.6, 0.8, -0.25, () => P.pot(g)); g.at(-0.1, 0.8, 0.25, () => P.candles(g, { n: 3, light: night ? 2 : false })); g.at(1.3, 0, 0, () => P.barrel(g, { h: 0.8, r: 0.3 })); break;
        case 'boulder': P.rock(g, s, { col: '#8a7a68', sy: 0.75, det: s > 2 ? 2 : 1 }); break;
      }
    });
  }
  // clutter round the hut
  const put = (x, z, fn, ry = 0) => g.at(x, H(x, z), z, ry, fn);
  put(-3.6, -78.6, () => { P.pot(g); g.at(-0.5, 0, 0.2, () => P.pot(g, { col: '#8a6a4a' }), 0.7); g.at(0.2, 0, 0.6, () => P.bucket(g)); });
  put(3.4, -77.6, () => P.stool(g)); put(3.4, -77.6, () => g.at(0, 0.47, 0, () => P.mug(g)));
  put(-2.2, -78.4, () => g.along([0, 0, 0.3], [0.2, 1.8, -0.1], l => { g.use('wood').cyl(0.025, l, 0, 0, 0, { seg: 5 }); g.use('hay').cyl(0.14, 0.4, 0, 0, 0, { r2: 0.04, seg: 8 }); }));
  // prayer flags from the hut to the stones
  const flagCols = ['#c04a3a', '#e0b040', '#4a8a6a', '#5a6ab0', '#e8e0d0'];
  P.bunting(g, [0, 19.6, -81], [-9.5, H(-9.5, -73.5) + 3, -73.5], { cols: flagCols, drop: 0.35 }); P.bunting(g, [0.5, 19.6, -81], [11.5, 20.2, -76], { cols: flagCols, drop: 0.35 });
  // seats round the fire
  g.at(FIRE[0], FIRE[1], FIRE[2], () => P.campfire(g, { lit: false }));
  for (const [a, d] of [[-2.3, 3.6], [2.3, 3.6]]) put(FIRE[0] + Math.sin(a) * d, FIRE[2] + Math.cos(a) * d, () => P.stump(g, { r: 0.35, h: 0.4 }));
  // mushrooms and stones along the trail
  const rr = rng(77);
  for (let i = 0; i < 60; i++) {
    const p = TRAIL.at(rr()), sd = rr() < 0.5 ? -1 : 1, d = rr.range(2.6, 6) * sd, x = p[0] + Math.cos(p[3]) * d, z = p[2] - Math.sin(p[3]) * d;
    put(x, z, () => { if (i % 3) P.rock(g, rr.range(0.2, 0.7), { det: 1 }); else for (let k = 0; k < 4; k++) g.at(rr.range(-0.4, 0.4), 0, rr.range(-0.4, 0.4), () => P.mushroom(g, { s: rr.range(0.6, 1.4), col: k % 2 ? '#c8602a' : '#b8a080' })); }, rr() * 6);
  }
  for (const u of [0.2, 0.45, 0.7]) { const p = TRAIL.at(u), x = p[0] + Math.cos(p[3]) * 3.2, z = p[2] - Math.sin(p[3]) * 3.2; g.put(model('cairn'), x, H(x, z) - 0.05, z, u * 9, 0.8); }
  // glowing toadstools near the hut
  for (let i = 0; i < 16; i++) { const a = rr() * TAU, d = rr.range(3.5, 8), x = Math.sin(a) * d, z = HUT[2] - 3 + Math.cos(a) * d * 0.7; if (Math.abs(x) < 2 && z > HUT[2] - 1) continue; put(x, z, () => P.mushroom(g, { s: rr.range(0.8, 1.8), col: i % 2 ? '#60d0e0' : '#c080f0', glow: night ? 1.5 : 0.3 })); }
  // beach wrack
  for (let i = 0; i < 40; i++) { const x = rr.range(-28, 28), z = rr.range(44, shore(x) - 1); put(x, z, () => { if (i % 4 === 0) g.use('worn', '#a89880').box(rr.range(0.6, 1.6), 0.05, 0.2, 0, 0, 0, { bev: 0 }); else if (i % 4 === 1) g.use('leaf', '#4a4a20').blob(0.3, 0, 0, 0, { sy: 0.2, det: 1 }); else g.use('gloss', '#e8d8c8').ball(0.07, 0, 0, 0, { half: true, sy: 0.6, rows: 3 }); }, rr() * 6); }
  put(17, 56, () => { P.barrel(g); g.at(1, 0.3, 0.5, () => g.rot(0, 0, 1.5, () => P.barrel(g))); }); put(-12, 58, () => g.rot(0.2, 0.4, 0.1, () => P.crate(g)), 0);
  // headland crags
  for (let i = 0; i < 16; i++) { const sd = i % 2 ? 1 : -1, z = 30 + (i >> 1) * 9, x = sd * (36 + (i >> 1) * 3 + rr() * 4); crag(g, x, H(x, z) - 6, z, rr.range(5, 9), rr.range(12, 22), { col: '#9a8670', mat: 'cliff', taper: 2.5 }); }

  // ------------------------------------------------------------ the wreck offshore
  const wreck = S.make(w => { hull(w, { far: true }); rig(w, { broken: true }); w.with({ mat: 'sailcloth', col: '#c8b8a0' }, () => w.grid(8, 8, (u, t) => [1 + u * 7 + t, 6.5 - t * 7 - u * 2, 2.5 + u * 5 + Math.sin(u * 9 + t * 4) * 0.4], { skip: (u, t) => noise2(u * 5, t * 5, 3) > 0.45 - t * 0.4 })); }, { shadow: false });
  S.add(wreck, 16, 1.2, 104, 2.2); wreck.rotation.set(-0.12, 2.2, 0.32, 'YXZ');
  for (let i = 0; i < 9; i++) crag(g, 16 + Math.sin(i * 2.4) * (8 + i * 1.5), -6, 104 + Math.cos(i * 2.4) * (8 + i), 3 + (i % 3) * 1.5, 9 + (i * 5) % 9, { col: '#6e645c' });

  // ------------------------------------------------------------ vegetation
  const protos = PAL.autumn.map((pal, i) => tree(S, 'umbrella', { seed: i + 1, pal, h: 8 + (i % 2) * 2 }));
  protos.push(tree(S, 'oak', { seed: 5, pal: PAL.autumn[2], h: 9, own: true }), tree(S, 'oak', { seed: 6, pal: PAL.autumn[1], h: 8, own: true }));
  forest(S, protos, TREES.map(([x, z, ry, s]) => [x, H(x, z) - 0.1, z, ry, s]));
  const far = []; for (let i = 0; i < 500; i++) { const x = rr.range(-300, 300), z = rr.range(-380, 60); if (Math.abs(x) < 85 && z > -125) continue; const y = H(x, z) + Math.max(0, -z - 150) * 0.2; if (y > 4) far.push([x, y - 1, z, rr() * 6, rr.range(1.2, 2.2)]); }
  farTrees(S, far, ['#a8481e', '#c07a24', '#7e2c20', '#8a7a2a'], { sy: 0.5, r: 4, y: 7 });
  const bushes = []; for (let i = 0; i < 400 && bushes.length < 70; i++) { const x = rr.range(-40, 40), z = rr.range(-95, 38); if (dc(x, z) < 16.5 || TRAIL.near(x, z).d < 3.5 || H(x, z) < 2.6 || (Math.abs(x) < 4 && z < -76 && z > -84)) continue; bushes.push([x, H(x, z) - 0.1, z, rr() * 6, rr.range(0.7, 1.6)]); }
  forest(S, [tree(S, 'bush', { seed: 1, pal: ['#7a7a2a', '#9a8a30', '#5a5a20'] }), tree(S, 'bush', { seed: 2, pal: ['#8a5a2a', '#a06a2a', '#6a4020'] }), tree(S, 'bush', { seed: 3, pal: PAL.green[0] })], bushes);
  const grassy = (x, z) => { const y = H(x, z); return (1 - sandy(x, z, y)) * (1 - bare(x, z)) * (Math.abs(x) < 3 && z < -78 && z > -85 ? 0 : 1); };
  cover(S, { bounds: [-30, -95, 30, -36], n: 9000, mask: grassy, col: '#7a7a30', col2: '#b09a40', size: 0.55 });
  cover(S, { bounds: [-30, -36, 30, 46], n: 7000, mask: grassy, col: '#7e7c34', col2: '#b8a048', size: 0.6, seed: 6 });
  cover(S, { bounds: [-30, -95, 30, 30], n: 500, kind: 'fern', mask: (x, z) => (dc(x, z) > 17 ? grassy(x, z) : 0), col: '#6a6a24', col2: '#a06a24', size: 0.9, seed: 7 });
  const fl = []; for (let i = 0; i < 1500 && fl.length < 300 * S.lod; i++) { const x = rr.range(-28, 28), z = rr.range(-90, 40); if (grassy(x, z) > 0.8 && fbm2(x * 0.1, z * 0.1, 2, 5) > 0.1) fl.push([x, H(x, z), z, rr() * 6, rr.range(0.8, 1.5)]); }
  flowers(S, fl, ['#f0e8d8', '#e8b030', '#a070c0']);

  S.root.add(S.make(f => { range(f, { r: 520, depth: 250, h: 160, from: 1.7, to: 4.6, seed: 4, col: '#7a6a40', col2: '#8a7a80', peaks: 0.6, y: 0 }); island(f, -300, 600, 160, 50, { seed: 3, sx: 2 }); island(f, 400, 520, 120, 40, { seed: 9, sx: 1.6 }); }, { shadow: false }));

  // ------------------------------------------------------------ fire and magic, driven by ctl
  const fire = flames(S, [[FIRE[0], FIRE[1] + 0.05, FIRE[2], 1.15]], { per: 5, k: 1.1, hot: '#ffc060', col: '#ff4a10' });
  const embers = S.make(e => e.use('ember').blob(0.4, 0, 0.05, 0, { sy: 0.3, det: 1 })); S.add(embers, ...FIRE);
  const fireL = S.light([FIRE[0], FIRE[1] + 1.3, FIRE[2]], { color: '#ff8a3a', intensity: 12, range: 18, flicker: 'fire', priority: 3 });
  const halo = halos(S, [[FIRE[0], FIRE[1] + 0.8, FIRE[2], 3.2]], { k: 0.5 });
  const sparks = motes(S, { center: [FIRE[0], FIRE[1] + 2.5, FIRE[2]], size: [1.6, 5, 1.6], n: 40, vel: [0.1, 1.4, 0], r: 0.025, sway: 0.3, k: 3 });
  const sm = smoke(S, [FIRE[0], FIRE[1] + 1, FIRE[2]], { col: night ? '#4a4a60' : '#b0a8a0', alpha: 0.22 });
  const pot = LAYOUT.of('cauldron')[0]; flames(S, [[pot.x, pot.y + 0.05, pot.z, 0.5]], { per: 2 }); smoke(S, [pot.x, pot.y + 1, pot.z], { h: 3, r: 0.4, n: 10, col: '#c8d0b0', alpha: 0.2 });
  if (night) { motes(S, { center: [0, 18, -62], size: [40, 4, 40], n: 90, col: '#d0ff70', col2: '#ffe070', vel: [0.2, 0.05, 0.1], r: 0.05, sway: 0.8, k: 3 }); S.light([pot.x, pot.y + 0.6, pot.z], { color: '#ff9040', intensity: 6, range: 7, flicker: 'fire' }); }
  else { motes(S, { center: [0, 21, -60], size: [40, 10, 40], n: 120, col: '#c0501e', col2: '#e0a030', vel: [0.8, -0.9, 0.3], r: 0.07, sway: 0.8, add: false, leaf: true, k: 0.9, alpha: 1, twinkle: 0 });
    if (v === 'morning') for (let i = 0; i < 3; i++) S.volume({ type: 'shaft', pos: [14 + i * 2, 34, -50 - i * 6], to: [-6 + i * 3, 16, -56 - i * 5], radius: 1.6, intensity: 0.25 }); }
  const vis = vision(S), visL = S.light([0, 19, -60], { color: '#60b0ff', intensity: 10, range: 12, flicker: 'magic', priority: 2 });
  const vort = vortex(S, [2, 16, -58.5], { r0: 3, r1: 1.5, h: 10 });
  let fk = night ? 1 : 0, va = 0, vf = 0, vk = 0, tinted = '';

  S.decal('ash', [FIRE[0], FIRE[1], FIRE[2]], { size: 3.4, height: H }); S.wear(['autumn', 'autumn', 'dirt', 'autumn'], [-18, -80, 18, -44], 40, { height: H, size: [2, 4], ok: (x, z) => Math.hypot(x - FIRE[0], z - FIRE[2]) > 4 && Math.hypot(x + 7, z + 66) > 2.5 && Math.hypot(x + 11, z + 55) > 3 });
  for (let i = 0; i < 30; i++) { const p = TRAIL.at(i / 30), x = p[0] + Math.sin(i * 7) * 1.5, z = p[2] + Math.cos(i * 5) * 1.5; if (z < 40) S.decal(i % 3 ? 'autumn' : 'footprints', [x, H(x, z), z], { size: 2.4, height: H, yaw: p[3] }); }
  S.wear(['sand', 'wet'], [-24, 46, 24, 60], 12, { height: H, size: [2, 4], opacity: 0.6 });
  return S.done({
    ao: { bounds: [-24, 14, -90, 24, 24, -40], cell: 0.4 }, chunk: 80,
    update(dt) {
      const c = S.ctl, d = dt;
      fk = damp(fk, c.fire ?? (night ? 1 : 0), 4, d); fire.level(fk); fireL.level(fk); halo.level(fk * 0.3); embers.visible = sparks.visible = sm.visible = fk > 0.05;
      const tn = c.fireCol || ''; if (tn !== tinted) { tinted = tn; fire.tint(tn ? '#7090ff' : '#ffc060', tn || '#ff4a10'); fire.material.uniforms.uI.value = tn ? 0.6 : 1.1; fireL.set({ color: tn || '#ff8a3a' }); }
      va = damp(va, c.vis ? 1 : 0, 3, d); vf = damp(vf, c.form ?? 1, 4, d);
      vis.set({ ...(c.vis ? { shape: c.vis } : {}), alpha: va, form: vf, pos: c.visAt || [FIRE[0], FIRE[1] + 3.3, FIRE[2]], from: c.visFrom || [FIRE[0], FIRE[1] + 0.8, FIRE[2]], size: c.visSize || 1.4, col: c.visCol || '#5ab0ff' });
      visL.set({ pos: vis.st.pos, color: c.visCol || '#60b0ff' }); visL.level(va);
      vk = damp(vk, c.vortex || 0, 3, d); vort.level(vk); if (c.vortexAt) vort.position.fromArray(c.vortexAt);
      lampL.level(c.lamp ?? 1);
    },
  });
}

