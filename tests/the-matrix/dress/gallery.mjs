// Contact sheets of the prop kit and the decal library, rendered in the game's own renderer.
//   node tests/the-matrix/dress/gallery.mjs [--out /tmp/gallery] [--only 'crate*'] [--from 0] [--n 24] [--decals] [--lod]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, args } from './harness.mjs';
import { PROPS, DECALS } from '../../../games/the-matrix/dress/catalog.js';

const A = args(), out = resolve(A.out || '/tmp/gallery'); mkdirSync(out, { recursive: true });
const H = await launch({ q: A.q || 'high', size: [1600, 1000] });
const re = A.only ? new RegExp('^(' + String(A.only).split(',').map(s => s.replace('*', '.*')).join('|') + ')$') : null;
const decals = !!A.decals;
let names = Object.keys(decals ? DECALS : PROPS).filter(n => !re || re.test(n));
names = names.slice(+(A.from || 0));
const per = +(A.n || (decals ? 24 : 15)), cols = +(A.cols || (decals ? 8 : 5));
await H.page.evaluate(async () => {
  const T = window.__TRAILER__, g0 = T.app;
  await T.sandbox('greybox', { cast: '' });
  const { SETS } = await import('./core/registry.js');
  const g = g0.g;
  const def = { id: 'gallery', look: 'neutral', bounds: [-40, -2, -40, 40, 30, 40], floor: 0, colliders: [], anchors: { start: [0, 0, 30, 0] },
    env: { interior: false, sky: 'overcast', sun: { dir: [0.5, 0.8, 0.6], intensity: 3 }, fog: false, dress: { auto: false, keep: true }, dof: 0, grain: 0, vignette: 0 },
    view: async () => ({ build({ R, THREE, root }) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(80, 0.2, 80), R.material('concrete', { tint: '#8a8884' })); f.position.y = -0.1; f.receiveShadow = true; root.add(f);
      const w = new THREE.Mesh(new THREE.BoxGeometry(60, 30, 0.4), R.material('plaster', { tint: '#9a968e' })); w.position.set(0, 15, -10.2); w.receiveShadow = true; root.add(w);
      return {};
    } }) };
  g.env.sets.gallery = def; SETS.gallery = def;
  await g.stage('gallery');
  await T.skip(0.5, 0.1);
});
const max = A.max ? +A.max : Infinity;
for (let i = 0, page = 0; i < names.length && page < max; i += per, page++) {
  const list = names.slice(i, i + per);
  await H.page.evaluate(async ([list, cols, decals, lod, yaw]) => {
    const T = window.__TRAILER__, V = T.V, D = V.dress;
    for (const h of window.__gal || []) h.remove();
    window.__gal = [];
    document.getElementById('gal')?.remove();
    const lab = document.createElement('div'); lab.id = 'gal'; lab.style.cssText = 'position:fixed;inset:0;pointer-events:none;font:13px monospace;color:#ff0;z-index:99999;text-shadow:0 0 3px #000,0 0 2px #000'; document.body.appendChild(lab);
    const rows = Math.ceil(list.length / cols), cell = decals ? 1.5 : 2.2;
    const W = cols * cell, Hh = rows * cell;
    const marks = [];
    list.forEach((n, k) => {
      const cx = (k % cols - (cols - 1) / 2) * cell, cy = 2 + (rows - 1 - Math.floor(k / cols)) * cell;
      if (decals) {
        const d = D.decals[n], s = (cell * 0.86) / Math.max(...d.size);
        window.__gal.push(D.decal(n, [cx, cy + cell / 2, -10], { normal: [0, 0, 1], scale: s }));
      } else {
        const p = D.props[n], s = (cell * 0.62) / Math.max(...p.size), b = p.b;
        const ox = (b[0] + b[3]) / 2 * s, oy = (b[1] + b[4]) / 2 * s, oz = (b[2] + b[5]) / 2 * s, a = yaw + (p.on === 'wall' ? 0.5 : 0.6);
        const rx = ox * Math.cos(a) + oz * Math.sin(a), rz = -ox * Math.sin(a) + oz * Math.cos(a);
        window.__gal.push(D.prop(n, [cx - rx, cy + cell / 2 - oy, -6 - rz], { yaw: a, scale: s, snap: false, contact: false, lod, shadow: false, range: 500 }));
      }
      marks.push([n, cx - cell * 0.45, cy + 0.12, decals ? -10 : -6]);
    });
    await Promise.all(window.__gal.map(h => h.ready));
    const fov = 20, z0 = decals ? -10 : -6, dist = Math.max(Hh / 2, W / 2 / 1.6) / Math.tan(fov / 2 * Math.PI / 180) * 1.02;
    const my = 2 + Hh / 2;
    T.camera([0, my + (decals ? 0 : dist * 0.28), z0 + dist], [0, my, z0], fov, { aperture: 0 });
    await T.step(1 / 30, 5);
    const v = new V.THREE.Vector3();
    for (const [n, x, y, z] of marks) { v.set(x, y, z).project(V.camera); const e = document.createElement('div'); e.textContent = n; e.style.cssText = `position:absolute;left:${(v.x * 0.5 + 0.5) * innerWidth}px;top:${(0.5 - v.y * 0.5) * innerHeight}px`; lab.appendChild(e); }
  }, [list, cols, decals, !!A.lod, +(A.yaw || 0)]);
  const f = `${out}/${decals ? 'decals' : 'props'}_${String(page).padStart(2, '0')}.jpg`;
  await H.page.screenshot({ path: f, type: 'jpeg', quality: 85 });
  console.log(f);
}
await H.close(); process.exit(0);
