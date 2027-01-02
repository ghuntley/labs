import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, placeAll, Batch, xf, Geo, part } from '../art/stage.js';
import { range } from '../art/land.js';
import { dome } from '../art/vista.js';
import { halos, sign, put, Decals } from '../art/dress.js';
import { plant } from '../art/flora.js';
import { realGfx, extend } from '../art/mat.js';
import { menuTex } from '../art/kingdom.js';
import { eatery } from './arr-sky.view.js';
import { MENU, HATCH } from './arr-coach.js';

const SPAN = 160;

// Give outside scenery its own cool fill so it reads through the windows of an interior.
function moonfill(S, obj, k = 0.1) {
  if (!realGfx()) return obj;
  const made = new Map();
  obj.traverse(m => {
    if (!m.isMesh || /lamp|glow/.test(m.userData.fam || '') || !m.material.isMeshStandardMaterial || m.material.emissiveMap) return;
    if (!made.has(m.material)) { const c = S.R.clone(m.material); extend(c, { emit: `totalEmissiveRadiance += diffuseColor.rgb * vec3(0.5, 0.65, 1.2) * ${k.toFixed(2)};` }); made.set(m.material, c); S.onDispose(() => c.dispose()); }
    m.material = made.get(m.material); m.castShadow = false;
  });
  return obj;
}

export async function build(ctx) {
  const S = await setup(ctx, ['arr-coach', 'arr-sky']), r = S.rand, K = S.kits[1], drive = S.variant === 'drive';
  placeAll(S.kit, S.root); S.lamps(1, 1.5);
  if (!realGfx()) dome(S, 'night');
  S.light([0, 2.2, 0], '#ffc8a0', 9, 8, { haze: 0, always: true });
  S.light([0.6, 2.0, 0.6], '#ffd0b0', 5, 6, { haze: 0, always: true });
  S.light([-0.6, 2.0, -0.6], '#ffd0b0', 5, 6, { haze: 0, always: true });
  halos(S, [[0, 2.4, 0, 0.6, '#ffb880']], { k: 0.35 });
  const D = new Decals(); for (const s of [-1, 1]) D.add('shadow', [0, 0.02, s * 2.1], 5, 1.8, 'up', 0, 0.5); await D.build(S);
  const rg = range(S, { r: 500, depth: 200, h: 110, y: drive ? -5 : -30, color: '#4a5478', base: '#2a3450', sharp: 1.1, seed: 8 }); rg.material.emissive = new THREE.Color('#101830');

  if (drive) {
    const G = new Geo(); G.m('cobble', '#8a8490').box(0, -0.6, 0, 400, 0.5, 400);
    G.m('lime', '#a8a0a0').box(HATCH[0] - 0.4, 0, 0, 0.8, 0.12, 24);
    // menu frame
    G.m('wood', '#5a3a24').box(MENU[0][0] + 0.06, MENU[0][1] - 0.52, 0, 0.1, 1.04, 3.2);
    G.m('metal', '#2e2a28'); for (const s of [-1, 1]) G.rod([MENU[0][0] + 0.06, 2.8, s * 1.2], [MENU[0][0] + 0.06, 4.5, s * 1.2], 0.02);
    S.add(await G.build({ shadow: false }));
    eatery(S, K, HATCH, 0, { small: true }).board.visible = false;
    const panels = MENU.map((p, i) => put(S, sign('', 0.94, 0.94, { map: menuTex(i), glow: 0.7 }), ...p, -Math.PI / 2));
    S.hooks.menu = i => panels.forEach((p, j) => { p.material.emissiveIntensity = i === undefined || i === null ? 0.7 : i === j ? 1.5 : 0.35; p.scale.setScalar(i === j ? 1.08 : 1); });
    S.light([3.0, 2.2, 0.4], '#ffc080', 10, 8, { haze: 0, always: true });
    S.light([4.6, 3.2, 0], '#ffe0b0', 8, 6, { haze: 0, always: true });
    put(S, part(K, 'lib_friar'), -14, 0, -6, 1.2, 1.15);
    S.light([-8, 6, -4], '#ffb060', 40, 20, { always: true, haze: 0.2 });
    const F = new Batch();
    for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = r.range(40, 120); F.put(K, d > 70 ? 'lib_far' + (i % 2) : 'lib_h' + (1 + i % 5), xf(Math.cos(a) * d, 0, Math.sin(a) * d, r() * 3, 1.1)); }
    S.add(moonfill(S, F.build({ shadow: false })));
    await plant(S, 'cypress', Array.from({ length: 10 }, (_, i) => [-24 - r() * 6, 0, -30 + i * 6.5, r.range(1.1, 1.5)]), { lo: true, shadow: false });
    return done(S, { cache: true, resume: () => S.hooks.menu(null) });
  }

  // In flight the rooftops slide past below, northward to southward.
  const Y = -24, G = new Geo(); G.m('cobble', '#5a5660').box(0, Y - 0.5, 0, 1400, 0.5, 1400); S.add(moonfill(S, await G.build({ shadow: false })));
  const world = new THREE.Group(), tile = new THREE.Group(); S.add(world); world.add(tile);
  const F = new Batch(), glow = [];
  for (let x = -110; x <= 110; x += 18) for (let z = 0; z < SPAN; z += 20) {
    if (Math.abs(x) < 12 || r() < 0.15) continue;
    const px = x + r.range(-2, 2), pz = z - SPAN / 2 + r.range(-2, 2), k = Math.abs(x) < 50 ? r.int(0, 2) : r.int(1, 5); F.put(K, Math.abs(x) > 60 ? 'lib_far' + (k % 2) : 'lib_h' + k, xf(px, Y, pz, r.int(0, 3) * 1.5708, r.range(0.95, 1.2)));
    if (r() < 0.3) glow.push([px + 8, Y + 6, pz, 3]);
  }
  F.put(K, 'lib_spire', xf(-70, Y, 10, 0, 0.8)).put(K, 'lib_spire', xf(85, Y, -40, 1, 0.9));
  tile.add(moonfill(S, F.build({ shadow: false })));
  tile.add(halos(S, glow, { k: 0.4 }));
  for (const o of [-1, 1]) { const c = tile.clone(); c.position.z = o * SPAN; world.add(c); }
  S.light([-3.2, 2, 0], '#8098ff', 6, 6, { haze: 0, always: true }); S.light([3.2, 2, 0], '#8098ff', 6, 6, { haze: 0, always: true });
  let off = 0, speed = 14, want = 14;
  S.hooks.halt = on => { want = on === false ? 14 : 0; };
  S.tick(dt => { speed += (want - speed) * Math.min(1, dt * 4); off = (off + dt * speed) % SPAN; world.position.z = off - SPAN / 2; });
  return done(S, { cache: true, resume: () => { speed = want = 14; } });
}
