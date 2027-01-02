// Every surface in the built act 3 models has its full set of maps, and the surfaces with packed height
// are the ones that ask for parallax relief.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sets } from '../../../games/the-matrix/acts/betrayal/index.js';
import { KIND, RELIEF, surface, texCap } from '../../../games/the-matrix/acts/betrayal/view/surface.js';
import { AREAS } from '../../../games/the-matrix/acts/betrayal/areas/index.js';
import { SHAFTS } from '../../../games/the-matrix/acts/betrayal/view/shafts.js';

const DIR = fileURLToPath(new URL('../../../games/the-matrix/assets/betrayal/', import.meta.url));
const files = new Set(readdirSync(DIR + 'tex').map(f => f.replace('.webp', '')));
const gltf = name => { const b = readFileSync(`${DIR}${name}.glb`); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };
const names = Object.keys(sets).map(id => id.replace('btr-', ''));
const KINDS = 'stone concrete brick plaster wood metal painted tile fabric leather plastic glass ground organic'.split(' ');

test('every built surface has colour, normal and roughness maps and a known finish', () => {
  for (const name of [...names, ...Object.keys(AREAS).map(a => 'kit-' + a)]) {
    for (const m of gltf(name).materials) {
      if (!['std', 'marks'].includes(m.extras?.kind)) continue;
      const s = surface(m.name, m.extras.surf);
      for (const f of [s.map, s.normal, s.orm]) if (f) assert.ok(files.has(f), `${name}: ${m.name} needs ${f}.webp`);
      if (s.map && m.name !== 'marks' && !s.own) assert.ok(KIND[s.tex], `${m.name} has no kind`);
      if (s.own && s.pom) {
        assert.ok(s.pom.depth >= 0.002 && s.pom.depth <= 0.05, `${m.name}: ${s.pom.depth} m`);
        assert.ok(readFileSync(`${DIR}tex/${s.normal}.webp`).includes('VP8L'), `${s.normal}.webp is lossy`);
      }
      assert.ok(KINDS.includes(s.finish.kind), `${m.name}: ${s.finish.kind}`);
      for (const [k, v] of Object.entries(s.finish)) if (k !== 'kind') assert.ok(v >= 0 && v <= 1, `${m.name}: ${k}`);
    }
  }
});

test('parallax relief is asked for exactly where height is packed', () => {
  const src = readFileSync(new URL('./build/textures.py', import.meta.url), 'utf8');
  const table = src.match(/^RELIEF = \{([\s\S]*?)\}/m)[1];
  const packed = [...table.matchAll(/'(\w+)':/g), ...src.matchAll(/packed\('(\w+)'/g)].map(m => m[1]);
  assert.deepEqual(Object.keys(RELIEF).sort(), packed.sort());
  for (const [tex, depth] of Object.entries(RELIEF)) {
    assert.ok(depth >= 0.002 && depth <= 0.05, `${tex}: ${depth} m`);
    // Packed maps are stored losslessly so height and normal stay apart.
    assert.ok(readFileSync(`${DIR}tex/${tex}_n.webp`).includes('VP8L'), `${tex}_n.webp is lossy`);
  }
});

test('every set carries decals, relief and a finish scale, and keeps fog and volumetrics', () => {
  for (const name of names) {
    const all = gltf(name).materials, mats = all.map(m => m.name), env = sets['btr-' + name].env;
    assert.ok(mats.includes('marks'), `${name} has no decals`);
    assert.ok(all.some(m => surface(m.name, m.extras?.surf).pom), `${name} has no relief`);
    assert.ok(env.finish, `${name} has no finish scale`);
    for (const k of ['vol', 'fog', 'fill', 'ao']) assert.notEqual(env[k], false, `${name} turns ${k} off`);
  }
});

test('curtains, lampshades and leaves let light through', () => {
  for (const m of ['fabric.m.2.curtain', 'shade.m.2', 'leaf.s.2']) assert.ok(surface(m).finish.sss > 0.3, m);
  assert.equal(surface('fabric.m').finish.sss, undefined);
});

test('light shafts have a direction and a strength', () => {
  for (const [name, list] of Object.entries(SHAFTS)) {
    assert.ok(names.includes(name), name);
    for (const s of list) {
      assert.ok([...s.pos, ...s.target].every(Number.isFinite) && s.pos.length === 3 && s.target.length === 3, name);
      assert.ok(Math.hypot(...s.pos.map((v, i) => v - s.target[i])) > 0.2 && s.intensity > 0 && s.intensity <= 3, name);
    }
  }
});

test('phones keep smaller maps, with the most for deep relief', () => {
  const phone = { detail: 2, handheld: true, texSize: 768, dataSize: 512 }, desk = { detail: 2, texSize: 1024 }, low = { detail: 1, texSize: 512 };
  assert.equal(texCap('brick_n', desk), 1024);
  assert.equal(texCap('brick', phone), 512);
  assert.equal(texCap('brick_n', phone), 512);
  assert.equal(texCap('wood_n', phone), 256);
  assert.equal(texCap('brick_o', phone), 256);
  assert.equal(texCap('brick_n', low), 256);
});

test('shared dressing keeps clear of scripted spots', () => {
  assert.equal(sets['btr-drive'].env.dress, false);
  const inside = (id, p) => sets[id].env.dress.keepOut.some(k => { const b = k.box || k; return [0, 1, 2].every(i => p[i] >= b[i] && p[i] <= b[i + 3]); });
  for (const [id, def] of Object.entries(sets)) {
    if (def.env.dress === false) continue;
    for (const k of def.env.dress.keepOut) {
      const b = k.box || k;
      assert.ok(b.length === 6 && b.every(Number.isFinite) && [0, 1, 2].every(i => b[i] < b[i + 3]), `${id}: ${b}`);
    }
  }
  for (const [id, prop] of [['btr-walls', 'plaster'], ['btr-walls', 'grate'], ['btr-stairs', 'cat'], ['btr-streets', 'manhole'], ['btr-eighth', 'drape'], ['btr-eighth', 'hole'], ['btr-alley', 'dropbin'], ['btr-tvshop', 'phone'], ['btr-oracle', 'vase']]) assert.ok(inside(id, sets[id].props[prop].pos), `${id} ${prop}`);
  for (const a of ['cat_a', 'cat_b']) assert.ok(inside('btr-stairs', sets['btr-stairs'].anchors[a]), a);
});
