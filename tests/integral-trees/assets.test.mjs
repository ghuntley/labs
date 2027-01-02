import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { inflate, decode } from '../../games/integral-trees/js/pack.js';
import { ALBEDO } from '../../games/integral-trees/js/gfx/baked.js';
import { RELIEF } from '../../games/integral-trees/js/gfx/pom.js';
import { PROBES } from '../../games/integral-trees/js/gfx/probes.js';
import { TRACKS } from '../../games/integral-trees/js/tracks.js';
import { SFX, SR } from '../../games/integral-trees/js/synth.js';
import { Cues } from '../../games/integral-trees/js/cues.js';
import { W } from '../../games/integral-trees/core/tuning.js';
import { PLACE_IDS, place } from '../../games/integral-trees/core/places.js';
import { ARENAS, arena } from '../../games/integral-trees/core/arenas.js';

const G = new URL('../../games/integral-trees/', import.meta.url);
const read = f => readFileSync(new URL(f, G));
const has = f => existsSync(new URL(f, G));
const src = f => String(read(f));
const list = d => readdirSync(new URL(d, G));
const load = async f => { const b = read(f); return decode(await inflate(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); };
const quoted = s => [...s.matchAll(/'([A-Za-z0-9_]+)'/g)].map(m => m[1]);
const table = (s, name) => Object.fromEntries([...new RegExp(`const ${name} = \\{([^}]*)\\}`).exec(s)[1].matchAll(/(\w+): '?([\w.]+)'?/g)].map(m => [m[1], m[2]]));
const SURFACES = [...Object.keys(ALBEDO), 'canopy', 'canopydry'];

test('every surface has colour, normal and height maps, and every probe its HDRI', () => {
  for (const s of SURFACES) { for (const x of ['', '_n', '_h']) assert.ok(has(`assets/tex/${s}${x}.webp`), s + x); assert.ok(RELIEF[s] > 0, s); }
  for (const s of ['metal', 'hull', 'rust']) assert.ok(has(`assets/tex/${s}_orm.webp`));
  for (const k of Object.keys(PROBES)) assert.ok(has(`assets/tex/hdri_${k}.webp`), k);
  for (const f of ['grime', 'decals', 'cloud', 'puffs', 'volume', 'foliage', 'foliage_n', 'panel', 'panel_e']) assert.ok(has(`assets/tex/${f}.webp`), f);
  assert.ok(has('assets/CREDITS.txt'));
});

test('every model the game draws is in a kit, with sound geometry and known surfaces', async () => {
  const kits = quoted(/KITS = \[([^\]]*)\]/.exec(src('js/gfx/kit.js'))[1]), models = {};
  const plain = ['glow', 'teamglow', 'glass', 'mirror', 'gloss', 'steel', 'panel', 'leaf', 'cloth2', 'plain', 'crag', 'crag2'];
  for (const k of kits) {
    const pk = await load(`assets/kit/${k}.bin`), n = pk.v.pos.length / 3;
    assert.equal(pk.v.edge.length, n); assert.ok(pk.v.edge.some(e => e > 0), `${k} has worn edges`);
    for (const i of pk.v.tri) assert.ok(i < n);
    for (const [name, m] of Object.entries(pk.models)) { models[name] = m; for (const [mat, start, cnt] of m.g) { assert.ok(SURFACES.includes(mat) || plain.includes(mat), `${name}: ${mat}`); assert.ok(start + cnt <= pk.v.tri.length); } }
  }
  const view = src('js/view.js'), sc = src('js/gfx/scenery.js');
  const want = [...quoted(/const names = \[([^\]]*)\]/.exec(sc)[1]), ...['CRAFT', 'ITEMS', 'ARMS'].flatMap(t => Object.values(table(view, t))), 'grip', 'standard', 'gunship', 'i_seed', 'arrow', 'spear', 'pod', 'slab'];
  for (const n of want) assert.ok(models[n], n);
  for (const w of [...PLACE_IDS.map(place), ...ARENAS.map((_, i) => arena(i))]) for (const p of w.props) assert.ok(sc.includes(`case '${p.kind}'`), `${w.id}: ${p.kind} is never drawn`);
});

test('bodies are rigged and people have faces', async () => {
  for (const f of list('assets/cast/').filter(f => f.endsWith('.bin'))) {
    const pk = await load('assets/cast/' + f), n = pk.v.kind.length;
    assert.equal(pk.v.pos.length, n * 3, f); assert.equal(pk.v.si.length, n * 4, f); assert.equal(pk.v.joints.length, pk.bones.length * 3, f);
    assert.ok(pk.v.si.every(i => i < pk.bones.length), f);
    if (pk.bones.includes('upperChest')) { assert.ok(has(`assets/cast/${f.replace('.bin', '.webp')}`), f); if (!/^(carther2?|navy2|squad|silver)\./.test(f)) assert.ok(pk.expr.includes('talk'), f); }
  }
});

test('assets stay small', () => {
  let total = 0; for (const d of ['tex', 'kit', 'cast', 'audio', 'fonts']) for (const f of list(`assets/${d}/`)) total += statSync(new URL(`assets/${d}/${f}`, G)).size;
  assert.ok(total < 30e6, `${total} bytes`);
});

test('the score and every sound effect exist and are audible', () => {
  for (const [k, len] of Object.entries(TRACKS)) { assert.ok(has(`assets/audio/${k}.mp3`), k); assert.ok(len > 20); }
  for (const [k, make] of Object.entries(SFX)) {
    const a = make(); let peak = 0; for (const v of a) { assert.ok(Number.isFinite(v), k); peak = Math.max(peak, Math.abs(v)); }
    assert.ok(a.length > SR * 0.01 && peak > 0.05 && peak <= 1.01, `${k} peak ${peak}`);
  }
  const me = { id: 1, team: 0, p: [0, 0, 0], q: [0, 0, 0, 1], def: {}, alive: true }, sim = { me, get: () => ({ def: {}, r: 5 }) }, p = [5, 0, -5];
  const evs = [...Object.keys(W).flatMap(w => [{ k: 'fire', id: 1, w, p }, { k: 'blast', w, p, r: 9 }]),
    ...['dash', 'line', 'hooked', 'unline', 'refuse', 'bump', 'swap', 'melee', 'spawn', 'board', 'gate', 'got', 'used', 'scan', 'lore', 'won', 'wave', 'stroke', 'roar', 'hurt', 'puff', 'up'].map(k => ({ k, id: 1, p, s: 20, dmg: 10, team: 0 })),
    { k: 'hit', by: 1, direct: true }, { k: 'hit', by: 1 }, { k: 'block', by: 1 }, { k: 'kill', id: 2, by: 1, kind: 'gen', p }, { k: 'kill', id: 1, p }, { k: 'tele', id: 2, at: 1, p, big: true }, { k: 'tele', id: 2, at: 1, p }, { k: 'bite', at: 1 },
    ...['take', 'cap', 'return'].flatMap(a => [0, 1].map(team => ({ k: 'flag', a, team }))), { k: 'down', what: 'gen', team: 0 }, { k: 'over', winner: 0 }, { k: 'over', winner: 1 },
    ...['shake', 'copters', 'alarm', 'splash', 'split', 'snap', 'mist', 'thunder'].map(fx => ({ k: 'fx', fx }))];
  for (const e of evs) { const out = new Cues().frame(sim, [e], 0.016, me); assert.ok(out.length, e.k); for (const c of out) assert.ok(SFX[c.name], c.name); }
});
