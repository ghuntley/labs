// Renders demonstration scenes built through the public API.
//   node tests/the-matrix/dress/showcase.mjs [geo|decals|relief|themes|<theme>] [--out /tmp/showcase] [--q high]
//   geo     the geometry helpers          decals  hand-placed decals on brick, concrete and asphalt
//   relief  decals seen at a grazing angle over deep parallax relief
//   themes  one view of a plain room or yard dressed by each theme
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, args } from './harness.mjs';
import { THEME_NAMES } from '../../../games/the-matrix/dress/config.js';

const A = args(), out = resolve(A.out || '/tmp/showcase'); mkdirSync(out, { recursive: true });
const H = await launch({ q: A.q || 'high', size: (A.size || '1280x720').split('x').map(Number), args: A.args || '' });
await H.page.evaluate(() => window.__TRAILER__.sandbox('greybox', { cast: '' }));

async function scene([kind, theme]) {
  const T = window.__TRAILER__, V = T.V, g = T.app.g;
  const { SETS } = await import('./core/registry.js');
  const outdoor = kind !== 'theme' || /street|alley|roof|ruin/.test(theme);
  const id = `show-${kind}-${theme || ''}`;
  const dress = kind === 'theme' ? { theme, density: 2.5, seed: 4, clearance: 0.5, routes: false } : { auto: false, keep: true };
  const env = outdoor ? { interior: false, sky: 'overcast', sun: { dir: kind === 'theme' ? [0.1, 0.7, 0.7] : [0.55, 0.6, 0.6], intensity: 3 }, fog: false, dress } : { interior: true, dress };
  const def = { id, look: outdoor ? 'matrix-day' : 'matrix-interior', bounds: [-14, -2, -14, 14, 12, 14], floor: 0, colliders: [], anchors: kind === 'theme' ? { start: [2, 0, 3, 0], b: [-1, 0, -2, 0] } : { start: [0, 0, 7, 0], b: [1, 0, -3, 0] }, env,
    view: async () => ({ async build({ R, THREE, root, dress: D }) {
      const geo = D.geo;
      await R.loadMaterials?.(['concrete', 'concrete_rough', 'brick', 'brick_dark', 'asphalt', 'pavement', 'plaster', 'plaster_dirty', 'metal_dark', 'metal_painted', 'metal_brushed', 'wood_dark', 'wood_floor', 'tile_dirty', 'roof_tar', 'carpet', 'ceiling_tile']);
      const add = (geom, m, x = 0, y = 0, z = 0, o) => { const mesh = new THREE.Mesh(geom, typeof m === 'string' ? R.material(m, o) : m); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh); return mesh; };
      const slab = (w, h, d, x, y, z, m, o) => add(geo.box(w, h, d, 0), m, x, y, z, o);
      const lamp = (x, y, z, i = 14) => R.addLight({ type: 'point', pos: [x, y, z], color: '#ffe8cc', intensity: i, range: 16 });
      if (kind === 'geo') {
        slab(40, 0.2, 40, 0, -0.1, 0, 'concrete'); slab(14, 5, 0.3, 0, 2.5, -3.15, 'concrete');
        add(geo.panels(4, 3, { cell: [1, 1.5], gap: 0.015, depth: 0.03, stagger: 0.5, inset: 0.012, bolts: true }), 'metal_painted', -3.6, 1.7, -3);
        add(geo.seams(3, 3, { every: 1, width: 0.02, depth: 0.012 }), 'concrete_rough', 0.2, 1.7, -2.98);
        add(geo.greebles(2.4, 1.6, { depth: 0.12, seed: 5 }), 'metal_dark', 3.4, 1.9, -3);
        add(geo.trim([[-6, 0, -3], [6, 0, -3]], 'plinth', { flip: true }), 'wood_dark');
        add(geo.trim([[-6, 3.6, -3], [6, 3.6, -3]], 'cornice', { flip: true, scale: 2 }), 'plaster');
        add(geo.pipe([[-5.8, 0, -2.85], [-5.8, 3.35, -2.85], [5.8, 3.35, -2.85], [5.8, 0, -2.85]], 0.05, { wall: [0, 0, -1], standoff: 0.1 }), 'metal_brushed');
        add(geo.cable([-1.4, 3.3, -2.8], [1.8, 3.3, -2.8], { sag: 0.35, r: 0.015 }), 'rubber');
        add(geo.box(1, 1, 1, { bevel: 0.03, segments: 2, base: true }), 'concrete', -3, 0, -0.6);
        add(new THREE.BoxGeometry(1, 1, 1), 'concrete', -4.4, 0.5, -0.6);
        add(geo.extrude([[0, 0], [1.2, 0], [1.2, 0.4], [0.8, 0.4], [0.8, 0.8], [0.4, 0.8], [0.4, 1.2], [0, 1.2]], 1, { bevel: 0.02 }), 'metal_painted', -1.6, 0, -1.2);
        add(geo.cylinder(0.4, 1.1, { bevel: 0.04, base: true, sides: 32 }), 'metal_brushed', 0.6, 0, -0.6);
        add(geo.lathe([[0, 0], [0.3, 0], [0.35, 0.1], [0.2, 0.3], [0.15, 0.8], [0.3, 1], [0, 1]], { sides: 32 }), 'wood_dark', 1.8, 0, -0.6);
        add(geo.bevel(new THREE.CylinderGeometry(0.5, 0.5, 0.8, 8), 0.04), 'metal_dark', 3.2, 0.4, -0.6);
        add(geo.slab(1.2, 0.8, 0.3, 0.15, { bevel: 0.03 }), 'metal_painted', 4.5, 0.4, -0.6);
      } else if (kind === 'decals' || kind === 'relief') {
        const deep = kind === 'relief' ? { pom: 0.04 } : undefined;
        slab(40, 0.2, 40, 0, -0.1, 4, 'asphalt', deep);
        slab(6, 5, 0.3, -3, 2.5, -4.15, 'brick', deep); slab(6, 5, 0.3, 3, 2.5, -4.15, kind === 'relief' ? 'brick_dark' : 'concrete_rough', deep);
        slab(12, 0.3, 0.5, 0, 4.2, -3.9, 'concrete');
        const W = (n, x, y, o) => D.decal(n, [x, y, -4], { normal: '+z', ...o }), Fl = (n, x, z, o) => D.decal(n, [x, 0, z], { normal: 'up', ...o });
        W('throwup1', -3.3, 2.1); W('poster2', -1.2, 1.6); W('tag1', -1.3, 0.7); W('leak1', -3, 4.05, { anchor: 'top' }); W('damp1', -3, 0, { anchor: 'bottom' });
        W('vent1', 1, 2.6); W('rust2', 1, 2.4, { anchor: 'top' }); W('peel2', 3, 1.8); W('crack1', 4.8, 2.2); W('hatch1', 4.6, 0.9); W('moss2', 3, 0, { anchor: 'bottom' }); W('poster4', 2.2, 1.2);
        Fl('manhole', -2.5, -1); Fl('oil', 1.5, -0.5); Fl('crack2', 3.5, 1); Fl('tyre', -4, 1.5, { yaw: 1.2 }); Fl('drain1', 0, -3.5); Fl('puddle', 0.5, 2);
        D.decal('line', [-6, 0, 0.4], { normal: 'up', to: [6, 0, 0.4] });
        if (kind === 'decals') { D.prop('dumpster', [-5.2, 0, -3.2]); D.prop('ac_wall', [3, 3.3, -4], { normal: '+z' }); D.scatter('can1_down*2 newspaper cup_down leaves', { at: [-3, 0, -3], r: 1.2, count: 14 }); D.cable([-6, 3.9, -3.6], [6, 3.9, -3.6], { sag: 0.5, count: 3 }); }
      } else {
        const M = { street: ['pavement', 'brick', 'concrete'], alley: ['asphalt', 'brick', 'brick_dark'], office: ['carpet', 'plaster', 'plaster'], home: ['wood_floor', 'plaster', 'plaster'], hotel: ['carpet', 'plaster_dirty', 'plaster'],
          industrial: ['concrete', 'concrete_rough', 'concrete'], ship: ['metal_dark', 'metal_painted', 'metal_dark'], subway: ['concrete', 'tile_dirty', 'tile_dirty'], roof: ['roof_tar', 'brick', 'concrete'], ruin: ['concrete_rough', 'plaster_dirty', 'brick'] }[theme];
        const e = outdoor ? 6 : 4.5;
        slab(e * 2 + 4, 0.2, e * 2 + 4, 0, -0.1, 0, M[0]);
        const hgt = theme === 'roof' ? 1 : outdoor ? 6 : 3.2;
        slab(e * 2, hgt, 0.3, 0, hgt / 2, -e - 0.15, M[1]); slab(0.3, hgt, e * 2, -e - 0.15, hgt / 2, 0, M[2]);
        if (theme !== 'street' && theme !== 'alley' && theme !== 'ruin') slab(0.3, hgt, e * 2, e + 0.15, hgt / 2, 0, M[2]);
        if (theme === 'roof') slab(3, 3, 3, -3.5, 1.5, -4, 'concrete');
        if (theme === 'street') { slab(12, 0.15, 4, 0, 0.075, -4, 'pavement'); slab(16, 0.01, 10, 0, 0.005, 3, 'asphalt'); }
        if (!outdoor) {
          slab(e * 2 + 1, 0.2, e * 2 + 1, 0, hgt + 0.1, 0, theme === 'office' ? 'ceiling_tile' : 'plaster'); slab(e * 2, hgt, 0.3, 0, hgt / 2, e + 0.15, M[1]);
          lamp(-2, 2.5, -2, 10); lamp(2, 2.5, -1, 10); lamp(0, 2.5, 2.5, 8);
          if (/office|home|hotel/.test(theme)) slab(1.6, 0.76, 0.8, 1.5, 0.38, -3.6, 'wood_dark');
        }
      }
      return {};
    } }) };
  g.env.sets[id] = def; SETS[id] = def;
  await g.stage(id); await T.skip(0.5, 0.1);
  const cam = { geo: [[0.3, 2.0, 6.4], [0, 1.6, -2], 55], decals: [[0, 2.2, 5.5], [0, 1.4, -4], 60], relief: [[-5.5, 1.5, -1.2], [2, 1.2, -4], 55], theme: outdoor ? [[3.5, 2.0, 3.5], [-2.5, 1.0, -5], 65] : [[3.4, 1.8, 3.4], [-2, 1.0, -3.5], 70] }[kind];
  T.camera(cam[0], cam[1], cam[2], { aperture: 0 }); await T.step(1 / 30, 8);
  return V.dressed?.stats || null;
}

const which = (A._[0] || 'geo,decals').split(',');
const jobs = which.flatMap(w => (w === 'themes' ? THEME_NAMES.map(t => ['theme', t]) : THEME_NAMES.includes(w) ? [['theme', w]] : [[w]]));
for (const j of jobs) {
  const s = await H.page.evaluate(scene, j);
  const f = `${out}/${j.join('-')}.jpg`;
  await H.page.screenshot({ path: f, type: 'jpeg', quality: 88 });
  console.log(f, s ? `${s.props} props, ${s.decals} decals, ${s.tris} tris` : '');
}
await H.close(); process.exit(0);
