// The shared sets: marks stand clear, routes connect, cameras are unobstructed and the built dressing is complete.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { meta } from '../fleet/points.mjs';
import { sets } from '../../../games/spaceballs/js/sets/index.js';
import { sets as views } from '../../../games/spaceballs/js/sets/view.js';
import { COMMON } from '../../../games/spaceballs/js/sets/art.js';
import { World, sdf } from '../../../games/spaceballs/js/core/world.js';

const G = fileURLToPath(new URL('../../../games/spaceballs/', import.meta.url));
const BUILT = { bridge: 'bridge', bridgemaid: 'bridge', rv: 'rv', car: 'car', office: 'office', control: 'control', chapel: 'chapel', grounds: 'grounds', desert: 'desert', throne: 'throne', study: 'throne', lair: 'booths', news: 'booths', royal: 'booths', comms: 'booths' };
const M = Object.fromEntries(Object.keys(BUILT).map(b => [b, meta(`${G}assets/sets/${b}.bin`)]));
const all = (m, k) => [...(m[k] || []), ...Object.values(m.libx || {}).flatMap(l => l[k] || [])];

// Each distinct floor plan, merged the way the game merges variants.
const plans = [];
for (const [id, base] of Object.entries(sets)) {
  if (base.floor === null) continue;
  plans.push([id, base]);
  for (const [v, o] of Object.entries(base.variants || {})) if (o.marks || o.walls || o.shots || o.bounds) plans.push([`${id}/${v}`, { ...base, ...o, marks: { ...base.marks, ...o.marks } }]);
}
// Marks that are deliberately off the floor plan, in furniture or in the air.
const OFFSTAGE = /^(outside|outsideExit|behindDoor|window|tv|dash|glovebox|castle)$/;
const SEATED = /^(bunk|sofa|lounge|pew|guest\d|throne|hatchIn)/;
const ALOFT = /^(lever|roof|dash|wall|coin|screen)$/;
const inside = (w, x, z) => x >= w.bounds[0] && z >= w.bounds[1] && x <= w.bounds[2] && z <= w.bounds[3];

test('every set has a view', () => { for (const id of Object.keys(sets)) assert.equal(typeof views[id], 'function', id); });

for (const [id, def] of plans) {
  const w = new World(def);
  const standing = Object.entries(def.marks).filter(([n, [x, y, z]]) => inside(w, x, z) && !ALOFT.test(n) && !w.blocked(x, z, 0.3, y));

  test(`${id}: marks are clear and on the floor`, () => {
    for (const [n, m] of Object.entries(def.marks)) {
      const [x, y, z] = m; assert.ok(m.length >= 3 && m.every(Number.isFinite), n);
      if (!inside(w, x, z)) { assert.match(n, OFFSTAGE, `${n} is outside the bounds`); continue; }
      if (!ALOFT.test(n)) assert.ok(Math.abs(w.ground(x, z, y + 0.1) - y) < 0.15, `${n} floats or sinks`);
      if (!SEATED.test(n)) for (const c of w.cols) assert.ok(c.soft || y + 1.2 <= c.y0 || y + 0.3 >= c.y1 || sdf(c, x, z) >= 0.05, `${n} is inside a collider`);
    }
  });

  test(`${id}: standing marks connect on foot`, () => {
    if (!standing.length || def.terrain) return;
    const [, [x, y, z]] = standing.find(([n]) => n === 'mid') || standing[0], from = { x, y, z };
    for (const [n, [a, b, c]] of standing) {
      const to = { x: a, y: b, z: c };
      if (w.clearWalk(from, to)) continue;
      let cur = from;
      for (const p of w.path(from, to)) { assert.ok(w.clearWalk(cur, p, 0.2), `no way to ${n}`); cur = { ...p, y }; }
    }
  });

  test(`${id}: cameras stand clear`, () => {
    for (const [n, s] of Object.entries(def.shots || {})) {
      const [x, y, z] = s.pos; assert.ok([...s.pos, ...s.at].every(Number.isFinite) && s.fov > 5 && s.fov < 100, n);
      for (const c of w.cols) assert.ok(c.cam === false || c.soft || y <= c.y0 || y >= c.y1 || sdf(c, x, z) >= 0, `${n} is inside a collider`);
      if (def.terrain) assert.ok(y > def.terrain(x, z), `${n} is under the ground`);
    }
  });
}

test('sets with a feed shot carry a main screen', () => {
  for (const [id, def] of Object.entries(sets)) if (def.shots?.feed) assert.ok(all(M[id], 'screens').some(s => s.k === 'main'), id);
  assert.ok(all(M.bridgemaid, 'screens').some(s => s.k === 'main'));
});

test('every label in the built sets has artwork', async () => {
  for (const [b, v] of Object.entries(BUILT)) {
    const { art } = await import(`${G}js/sets/${v}.js`);
    for (const d of all(M[b], 'decals')) assert.ok(art[d.k] || COMMON[d.k], `${b}.${d.k}`);
  }
});

test('built sets have lights, two levels of detail and their moving parts', () => {
  for (const [b, m] of Object.entries(M)) {
    assert.ok(m.lods >= 2, b);
    if (!['grounds', 'desert'].includes(b)) assert.ok(m.lights?.length, b);
    for (const d of [...m.decals, ...m.screens, ...m.glows]) assert.ok(m.parts[d.part], `${b}.${d.part}`);
  }
  const need = { bridgemaid: ['pod1', 'hatch4'], bridge: ['brake', 'cancel', 'doorL', 'doorR'], office: ['drawer', 'surgery'], car: ['roof', 'ladder'], grounds: ['ramp', 'lift'], desert: ['hatchL', 'hatchR', 'fire'], rv: ['door', 'hatch', 'lever'] };
  for (const [b, parts] of Object.entries(need)) for (const p of parts) assert.ok(M[b].parts[p], `${b}.${p}`);
});

test('the renderer still finds the fill lights of built sets', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(`${G}js/sets/stage.js`, 'utf8');
  for (const s of ['uniform vec4 uFill, uDirK;', 'vec3 dif = mix(uGnd, uSky, nW.y * .5 + .5), spc = vec3(0.);', 'vec3 c = uFC[i].rgb * att;', 'dif += c * clamp(dot(nW, d) * .8 + .2, 0., 1.);', 'spc += c * pow(', 'reflectedLight.directDiffuse *= uDirK.x; reflectedLight.directSpecular *= uDirK.x;']) assert.ok(src.includes(s), s);
});

test('walkers leave prints in the sand', async () => {
  const { Prints } = await import(`${G}js/sets/sand.js`);
  const p = new Prints(), a = { x: 0, y: 0, z: 0, h: 1.8, visible: true }, g = { actors: new Map([['a', a]]), set: { terrain: () => 0 } };
  for (let i = 0; i < 100; i++) { a.z += 0.05; p.track(g); }
  const n = p.data.reduce((s, v) => s + (v > 0), 0); assert.ok(n > 20 && n < 2000, String(n));
  p.follow(100, 100); assert.ok(p.data.every(v => v === 0));
});
