// Contact sheets of props, plants and clutter. node tests/shrek/gfx/look.mjs tests/shrek/nature/gallery.mjs --out /tmp/gal
import { PROPS, PLANTS, SCATTER, DECALS } from '../../../games/shrek/engine/vocab.js';
const yard = (id, o = {}) => ({ id, light: 'meadow_day', env: { sun: { elevation: 45, azimuth: 35 } }, bounds: [-40, -2, -40, 40, 30, 40], floor: 0, marks: { start: [0, -30] }, nature: false, ...o });
const ground = `const m = new V.THREE.Mesh(new V.THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), V.R.material('path', { anti: false })); m.receiveShadow = true; V.root.add(m);`;
const shots = [];
const big = { cart: 4, cage_wagon: 5, tent: 5, well: 4, barrel_big: 3, fence: 3.5, bed: 3.5, table: 3.5, cage: 3, log_bench: 3, bench: 2.6 };
const small = ['mug', 'plate', 'bottle', 'candle', 'lantern', 'keepsake', 'ball'];
const large = PROPS.filter(p => !small.includes(p));
for (let i = 0; i < large.length; i += 4) {
  const ids = large.slice(i, i + 4); let x = 0; const at = ids.map(id => { const w = big[id] || 2.2; x += w / 2; const c = x; x += w / 2; return c; });
  shots.push({ name: `props${i / 4}`, def: yard('gal' + i), cast: '', cam: [x / 2, 2.2, x * .55 + 1.2, x / 2, 1, 0, 50], wait: .3,
    setup: new Function('g', 'V', `return (async () => { ${ground} const ids = ${JSON.stringify(ids)}, at = ${JSON.stringify(at)}; for (let k = 0; k < ids.length; k++) { const o = await V.nature.prop(ids[k], { data: { text: 'Keep out', still: true } }); o.position.x = at[k]; o.rotation.y = .5; o.userData.set?.(.6); V.root.add(o); if (o.userData.update) V.onFrame(dt => o.userData.update(dt)); } })()`) });
}
shots.push({ name: 'small', def: yard('gals'), cast: '', cam: [1.5, .75, 1.9, 1.5, .25, 0, 50], wait: .3,
  setup: new Function('g', 'V', `return (async () => { ${ground} const ids = ${JSON.stringify(small)}; for (let k = 0; k < ids.length; k++) { const o = await V.nature.prop(ids[k], {}); o.position.x = k * .5; V.root.add(o); if (o.userData.update) V.onFrame(dt => o.userData.update(dt)); } })()`) });
const trees = ['oak', 'elm', 'sycamore', 'willow', 'swamp_tree', 'birch', 'pine', 'redwood', 'dead_tree', 'cypress', 'sapling'];
for (let i = 0; i < trees.length; i += 4) {
  const ids = trees.slice(i, i + 4);
  shots.push({ name: `trees${i / 4}`, def: yard('galt' + i), cast: '', cam: [24, 8, 42, 24, 8, 0, 50],
    setup: new Function('g', 'V', `return (async () => { ${ground} const ids = ${JSON.stringify(ids)}; await V.nature.flora.need(ids); ids.forEach((id, k) => { const o = V.nature.plant(id, { scale: id === 'redwood' ? .5 : 1 }); o.position.x = k * 16; V.root.add(o); }); })()`) });
}
const plants = [...PLANTS, ...SCATTER, 'bush_red', 'bush_flower', 'dandelions', 'cabbage', 'pumpkin', 'stook', 'spire', 'slab'].filter(p => !trees.includes(p));
for (let i = 0; i < plants.length; i += 8) {
  const ids = plants.slice(i, i + 8);
  shots.push({ name: `plants${i / 8}`, def: yard('galp' + i), cast: '', cam: [0, 3.2, 7.5, 0, .6, -1, 55],
    setup: new Function('g', 'V', `return (async () => { ${ground} const ids = ${JSON.stringify(ids)}; await V.nature.flora.need(ids); ids.forEach((id, k) => { const o = V.nature.plant(id, {}); const M = V.nature.flora.variants(id)[0][0]; const e = Math.max(M.hi[0] - M.lo[0], M.hi[1] - M.lo[1]); o.scale.setScalar(1.8 / e); o.position.set((k % 4 - 1.5) * 2.4, M.hang ? 2 : 0, -Math.floor(k / 4) * 3); V.root.add(o); }); })()`) });
}
shots.push({ name: 'decals', def: yard('gald'), cast: '', cam: [0, 9, 5, 0, 0, 0, 55],
  setup: new Function('g', 'V', `return (async () => { ${ground} ${JSON.stringify([...DECALS, 'ogre_prints', 'cobweb', 'spill', 'straw', 'shadow'])}.forEach((k, i) => V.root.add(V.nature.decal(k, [(i % 5 - 2) * 2.4, 0, (Math.floor(i / 5) - 1.5) * 2.4], [0, 1, 0], { size: 2.2, rot: 0 }))); })()`) });
for (let i = 0; i < 4; i++) shots.push({ name: `clutter${i}`, def: yard('galc' + i), cast: '', cam: [0, 4.5, 8, 0, .4, -2, 55],
  setup: new Function('g', 'V', `return (async () => { ${ground} const { readPack } = await import('/games/shrek/nature/pack.js'); const P = await readPack(await V.assets.bytes('assets/nature/clutter.bin')); const ids = Object.keys(P.meta).slice(${i * 14}, ${i * 14 + 14}); for (let k = 0; k < ids.length; k++) { const o = await V.nature.prop('c_' + ids[k], {}); const e = Math.max(...o.userData.size); o.scale.setScalar(Math.min(3, 1.5 / e)); o.position.set((k % 5 - 2) * 2.1, 0, -Math.floor(k / 5) * 2.6); o.rotation.y = .4; V.root.add(o); } })()`) });
export default shots;
