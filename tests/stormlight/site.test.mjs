import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { C, chapters, index } from './load.mjs';
import { fracture, weather, edgeOf } from '../../games/stormlight/core/fracture.js';
import { siteFor, settle } from '../../games/stormlight/core/site.js';
import { makeLayout, ENVS } from '../../games/stormlight/core/layout.js';
import { Mission, stageEnv } from '../../games/stormlight/core/mission.js';
import { newSave } from '../../games/stormlight/core/rpg.js';
import { parsePack } from '../../games/stormlight/js/assets.js';

const inside = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, az] = poly[i], [bx, bz] = poly[j]; if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; } return c; };

test('the home plateau always covers the ground players walk on', () => {
  for (const s of [0, 1, 2, 3, 7, 99]) {
    const F = fracture(s, { home: ENVS.plains.hx + 3, size: 78, reach: 500, gap: 10 }), h = F.plates[0];
    assert.ok(h.home); const e = edgeOf(0, 0, weather(h.poly, 3, 10));
    for (let a = 0; a < 6.28; a += 0.05) assert.ok(e(a) > ENVS.plains.hx + 2, `seed ${s} at ${a}`);
  }
});

test('plates never overlap and chasms lie between them', () => {
  const F = fracture(5, { size: 90, reach: 500, gap: 12 });
  assert.deepEqual(F, fracture(5, { size: 90, reach: 500, gap: 12 }));
  assert.ok(F.plates.length > 30 && F.chasms.length > F.plates.length);
  for (const p of F.plates) for (const q of F.plates) if (p !== q) assert.ok(!inside(q.poly, p.x, p.z));
  for (const c of F.chasms) { assert.ok(c.gap > 0); assert.ok(!F.plates.some(p => inside(p.poly, c.x, c.z))); }
});

test('places are recognised from their names', () => {
  assert.equal(siteFor('chamber', "Lirin's surgery, Hearthstone").kind, 'infirmary');
  assert.equal(siteFor('chamber', "Bridge Four's barrack, Sadeas's warcamp").kind, 'barrack');
  assert.equal(siteFor('chamber', "Dalinar's rooms, Urithiru").kind, 'tower');
  assert.equal(siteFor('warcamp', 'Dueling arena, Shattered Plains').kind, 'arena');
  assert.notEqual(siteFor('warcamp', "Sadeas's warcamp").tint, siteFor('warcamp', 'Kholin warcamp').tint);
  assert.equal(siteFor('ship', 'Aboard Honor’s Path, Shadesmar').kind, 'shadesmar');
  assert.equal(siteFor('sky', 'Skies above the Shattered Plains', 'Chase Szeth above the clouds').kind, 'clouds');
  assert.equal(siteFor('sky', 'Sixth floor, Urithiru', 'Fly out to meet the Fourth Bridge').kind, 'urithiru');
  assert.deepEqual(siteFor('plains', 'Somewhere'), {});
});

test('every site the story visits can be built', async () => {
  const b = readFileSync(new URL('../../games/stormlight/assets/props.slk', import.meta.url)), P = await parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const world = readFileSync(new URL('../../games/stormlight/js/world.js', import.meta.url), 'utf8'), seen = new Set();
  for (const e of index) for (const bt of chapters[e.id].beats) {
    const env = stageEnv(bt, chapters[e.id]), s = siteFor(env, chapters[e.id].place, bt.obj), k = `${env}:${s.kind}`;
    if (!s.kind || seen.has(k)) continue; seen.add(k);
    assert.ok(new RegExp(`'${s.kind}'|\\b${s.kind}: \\{`).test(world), `${k} has no look`);
    const L = settle(makeLayout(env, 1), s);
    for (const o of [...L.solids, ...L.decor]) assert.ok(P.models[o.model], `${k}: ${o.model}`);
  }
  assert.ok(seen.size > 30);
  const m = new Mission(chapters['wor-057'], C, newSave(), { arc: 'all' });
  assert.equal(m.w.L.site.kind, 'arena'); assert.equal(m.w.L.solids.length, 0);
});
