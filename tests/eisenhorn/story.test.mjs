import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { compile, outputs, parse, OUT } from './compile.mjs';
import { flatten, steps, ACTION, seedHistory, offersPerk, context } from '../../games/eisenhorn/core/campaign.js';
import * as D from '../../games/eisenhorn/core/data.js';
import { RITE_KIND, LEVERS } from '../../games/eisenhorn/core/mind.js';
import { makeLayout, layoutKind, castOf, collide } from '../../games/eisenhorn/core/layout.js';
import { fresh, encode, decode, sceneId, sceneOf, openBeat, markBeat, rewindBeat, midway, resumeAt } from '../../games/eisenhorn/core/save.js';
import { createKeeper } from '../../games/eisenhorn/core/keeper.js';
import { speakers, mark } from '../../games/eisenhorn/core/staging.js';
import { afar } from './voice/script.mjs';
import { validSave, N } from '../../games/eisenhorn/core/net.js';
import { parsePack } from '../../games/eisenhorn/core/pack.js';
import { CAST, lookFor, foeLook, bossLook } from '../../games/eisenhorn/js/cast.js';
import { SFX } from '../../games/eisenhorn/js/synth.js';
import { ambienceFor, scoreFor } from '../../games/eisenhorn/js/cues.js';
import { rng } from '../../games/eisenhorn/core/util.js';

const { FOES, BOSSES, MOVES } = D;
const G = new URL('../../games/eisenhorn/', import.meta.url);
const books = compile();
const beats = books.flatMap(bk => bk.chapters.flatMap(c => c.beats.map((b, i) => ({ b, i, id: `${c.id}.${i}` }))));
const order = flatten(JSON.parse(outputs()['index.json']));

test('compiled story matches its source', () => {
  for (const [f, body] of Object.entries(outputs())) assert.ok(fs.readFileSync(`${OUT}/${f}`, 'utf8') === body, `${f} is stale: run node tests/eisenhorn/compile.mjs`);
});

test('the parser reads every construct and rejects nonsense', () => {
  const [c] = parse('# a1 | T | 1 | W\n= one / two\n@ 3-4 search ice:cold | P | G\nwith: A, B\n> n\nA: hi\n*? C [echo] | d\nA: mid\n? q | yes | no | why\n~ pick\n~p x | y\n>> z\n& L | M');
  const b = c.beats[0];
  assert.deepEqual(b.pg, [3, 4]); assert.deepEqual(b.pre, [['', 'n'], ['A', 'hi']]); assert.deepEqual(b.clues, [{ t: 'C', d: 'd', p: 'echo', h: 1 }]);
  assert.deepEqual(steps(b), ['pre', 'act', 'mid', 'deduce', 'choice', 'post']);
  assert.throws(() => parse('# a | b | c | d\n@ 1 dance ice:cold | P | G'));
  assert.throws(() => parse('# a | b | c | d\n@ 1 probe ice:cold | P | G\n^ bribe | a | b'));
});

test('the whole omnibus is covered in order', () => {
  assert.deepEqual(books.map(b => b.id), ['xenos', 'mia', 'malleus', 'backcloth', 'hereticus']);
  assert.equal(new Set(order.map(c => c.id)).size, order.length);
  const pages = new Set();
  let last = 0;
  for (const { b, id } of beats) {
    assert.ok(b.pg[0] >= last - 2 && b.pg[1] >= b.pg[0], `${id} out of order`);
    last = Math.max(last, b.pg[0]);
    for (let p = b.pg[0]; p <= b.pg[1]; p++) pages.add(p);
  }
  const missing = []; for (let p = 8; p <= last; p++) if (!pages.has(p) && ![276, 555].includes(p)) missing.push(p);
  assert.deepEqual(missing, []);
  assert.ok(last > 790);
  for (const c of order) assert.ok(c.n > 0 && c.n <= 16 && sceneId(c.idx, c.n - 1) < N.maxScene);
});

test('every beat is playable', () => {
  const world = fs.readFileSync(new URL('js/gfx/world.js', G), 'utf8'), mood = fs.readFileSync(new URL('js/gfx/mood.js', G), 'utf8');
  for (const { b, id } of beats) {
    assert.ok(b.env === 'void' || new RegExp(`\\n  ${b.env}\\(S\\)`).test(world), `${id} env ${b.env}`);
    assert.ok(mood.includes(`\n  ${b.mood}: {`), `${id} mood ${b.mood}`);
    assert.ok(steps(b).length, id);
    for (const [k] of (b.foes || []).flat()) assert.ok(FOES[k] || k === 'fighter', `${id} foe ${k}`);
    if (b.boss) assert.ok(BOSSES[b.boss.arch] && b.boss.tier >= 1, `${id} boss`);
    if (b.type === 'duel') assert.ok(b.boss, id);
    if (b.type === 'fight') assert.ok(b.boss || b.foes?.length, id);
    if (b.type === 'search' || b.type === 'rite') assert.ok(b.clues?.length, id);
    if (b.type === 'rite') assert.ok(RITE_KIND[b.mode], id);
    if (b.type === 'deduce') assert.ok(b.qs?.length, id);
    if (b.type === 'probe') assert.ok(b.who && b.levers?.length >= 3 && b.levers.every(l => LEVERS[l.k]), id);
    if (b.choice) assert.ok(b.choice.o.length >= 2, id);
    assert.ok(SFX[ambienceFor(b)]); assert.ok(fs.existsSync(new URL(`assets/music/${scoreFor(b)}.mp3`, G)));
  }
  for (const k of Object.values(BOSSES)) { assert.ok(FOES[k.base]); for (const m of k.moves) assert.ok(MOVES[m], m); }
});

test('layouts are deterministic and keep every point reachable', () => {
  for (const { b, id } of beats) {
    const L = makeLayout(b, id);
    assert.deepEqual(L, makeLayout(b, id));
    if (L.len) continue;
    for (const p of [L.start, L.exit, ...(L.spots || []), ...(L.spawns || [])].filter(Boolean)) {
      const q = collide(L, { x: p.x, z: p.z }, 0.2);
      assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 2.5, `${id} ${layoutKind(b)} point buried`);
    }
    if (b.type === 'search') assert.equal(L.spots.length, b.clues.length, id);
  }
});

test('everyone on stage has a body and clothes that exist', () => {
  const meta = f => parsePack(zlib.inflateSync(fs.readFileSync(new URL(`assets/${f}`, G)))).meta;
  const garb = Object.keys(meta('garb.bin').m), arms = meta('arms.bin').m, beasts = meta('beasts.bin').m, sets = meta('sets.bin').m;
  const check = (l, who) => {
    if (l.beast) return assert.ok(beasts[l.beast], `${who}: ${l.beast}`);
    if (l.prop) return assert.ok(sets[l.prop], `${who}: ${l.prop}`);
    assert.ok(fs.existsSync(new URL(`assets/cast/${l.body}.bin`, G)), `${who}: ${l.body}`);
    for (const g of l.garb) { const n = Array.isArray(g) ? g[0] : g; assert.ok(garb.some(k => k === n || k.startsWith(n)), `${who} wears ${n}`); }
    for (const w of [l.weapon, l.gun, l.off]) if (w) assert.ok(arms[w], `${who} holds ${w}`);
  };
  for (const n of Object.keys(CAST)) for (const era of [0, 1, 2]) check(lookFor(n, { era, gifts: { daemon: era === 2 } }), n);
  check(lookFor('Eisenhorn', { era: 2, gifts: { staff: true }, limp: true, rad: 10 }), 'Eisenhorn');
  for (const k of Object.keys(FOES)) check(foeLook(k, { id: 'x01' }), k);
  for (const { b, id } of beats) {
    for (const n of castOf(b)) check(lookFor(n, { id, env: b.env }), n);
    if (b.boss) check(bossLook(b.boss.name, b.boss.arch, { id }), b.boss.name);
    for (const ph of ['pre', 'mid', 'post']) for (const g of speakers(b, id, ph)) if (!g.boss) check(lookFor(g.name, { id, env: b.env }), g.name);
  }
});

test('speakers gather around the hero, except voices heard from afar', () => {
  assert.equal(fs.readFileSync(new URL('core/afar.js', G), 'utf8'), afar(), 'run node tests/eisenhorn/voice/script.mjs --afar');
  const at = id => beats.find(x => x.id === id).b;
  assert.deepEqual(speakers(at('x01.4'), 'x01.4', 'pre'), []);
  assert.deepEqual(speakers(at('m23.0'), 'm23.0', 'pre').map(g => [g.name, g.boss]), [['Quixos', true]]);
  assert.ok(speakers(at('x10.0'), 'x10.0', 'post').some(g => g.name === 'Voke' && g.guest));
  for (const { b, id } of beats) {
    const L = makeLayout(b, id); if (L.len) continue;
    const taken = [];
    for (let i = 0; i < 4; i++) {
      const q = mark(L, L.start, i >> 1, i % 2 === 0, taken);
      assert.ok(Math.abs(q.x) <= L.hw && q.z >= L.z0 && q.z <= L.z1 && Math.hypot(q.x - L.start.x, q.z - L.start.z) > 1, id);
      taken.push(q);
    }
  }
});

test('checkpoints round-trip and stay valid', () => {
  const s = fresh(); assert.ok(validSave(encode(s)));
  Object.assign(s, { ch: 40, beat: 3, rad: 55.5, trust: 20, score: 12345, kills: 99, clues: 12, best: 900, purge: 4 });
  [0, 5, 39, 78].forEach(i => s.done.add(i)); D.takePerk(s, D.PERK_IDS[0]); D.takePerk(s, D.PERK_IDS[0]);
  const e = encode(s); assert.ok(validSave(e)); assert.deepEqual(encode(decode(e)), e);
  assert.equal(decode({ ...e, r: 5000 }), null); assert.equal(decode(null), null);
  assert.deepEqual(sceneOf(sceneId(17, 5)), { ch: 17, beat: 5 });
});

test('a checkpoint remembers the exact place inside a scene', () => {
  const s = fresh(); assert.ok(!midway(s));
  s.started = true; openBeat(s, 3, 0, { full: true }); assert.ok(!midway(s));
  openBeat(s, 3, 2, { score: 700, kills: 4, clues: 3, full: true, rad0: 200 }); assert.ok(midway(s));
  const r0 = s.rad, t0 = s.trust;
  D.applyChoice(s, 'r'); markBeat(s, 2, { score: 1500, kills: 9, clues: 5 }, 3, 0b101);
  const back = decode(JSON.parse(JSON.stringify(encode(s))));
  assert.deepEqual(back.at, { ...s.at, r1: Math.round(r0 * 10) });
  assert.deepEqual([back.ch, back.beat, back.at.step, back.at.line, back.at.found, back.at.score, back.at.full, back.at.rad0], [3, 2, 2, 3, 5, 1500, 1, 200]);
  rewindBeat(back);
  assert.deepEqual([back.rad, back.trust, back.at.step, back.at.line, back.at.found, back.at.score, back.at.kills, back.at.clues, back.at.full], [r0, t0, 0, 0, 0, 700, 4, 3, 1]);
  const e = encode(s);
  for (const w of [undefined, [], e.w.slice(1), e.w.map(() => -1), e.w.map(() => 0.5), 'x']) assert.equal(validSave({ ...e, w }), false);
  markBeat(s, 99, { score: 1e12, kills: NaN, clues: -4 }, 999, 1e9); assert.ok(validSave(encode(s)));
});

test('a checkpoint cut off mid-write is recovered, and nothing else is overwritten', () => {
  const blank = encode(fresh()), at = n => ({ ...blank, c: n });
  let disk = null;
  const store = (data, o = {}) => ({ data, calls: [], mount(opts) { this.opts = opts; }, checkpoint(d) { this.calls.push(['cp', d.c]); if (!o.slow) this.data = d; },
    start(b) { this.calls.push(['start', b]); }, finish(s, d) { this.calls.push(['finish', s]); this.data = d; }, hold() {}, menu() {} });
  const open = s => { const k = createKeeper(s, { initial: blank, valid: validSave, read: () => disk, write: j => { disk = j; } }); k.applied = []; k.mount?.({ apply: d => k.applied.push(d.c) }); return k; };

  // play begins before the store is ready
  let s = store(blank), k = open(s);
  k.start('b'); k.checkpoint(at(1)); assert.deepEqual(s.calls, []);
  s.opts.ready({}); assert.deepEqual(s.calls, [['start', 'b'], ['cp', 1]]);
  k.confirm(at(1)); assert.deepEqual(disk.past, []);

  // the page closes with two writes in flight; key order does not matter
  s = store(at(1), { slow: true }); k = open(s); k.ready(); k.checkpoint(at(2)); k.checkpoint(at(3));
  s = store(Object.fromEntries(Object.entries(at(2)).reverse())); k = open(s);
  assert.equal(k.data.c, 3); k.ready(); assert.deepEqual(s.calls, [['cp', 3]]);

  // another device's progress and a reset both win
  k = open(store(at(9))); assert.equal(k.data.c, 9);
  s = store(at(9), { slow: true }); k = open(s); k.ready(); k.checkpoint(at(10));
  s.opts.apply(blank, true); assert.deepEqual(k.data, blank); assert.equal(disk, null);
  k.checkpoint(at(1)); s.opts.apply(blank, true); assert.deepEqual(k.data, blank);

  // progress that arrives after play began is left alone until the menu
  s = store(at(5)); k = open(s); k.start('b'); k.checkpoint(at(6)); s.data = at(20); k.ready(); k.checkpoint(at(7));
  assert.deepEqual(s.calls, []); k.menu(); assert.deepEqual(k.applied, [20]);

  // without the shared store the note alone carries progress
  disk = null; const none = { data: null, checkpoint() {}, start() {}, finish() {}, hold() {}, menu() {} };
  k = open(none); for (let i = 1; i < 40; i++) k.checkpoint(at(i));
  assert.equal(open(none).data.c, 39);
  s = store(blank); k = open(s); k.ready(); assert.deepEqual(s.calls, [['cp', 39]]);
});

test('every place in the chronicle fits a checkpoint and resumes', () => {
  for (const c of books.flatMap(b => b.chapters)) c.beats.forEach((b, i) => {
    const list = steps(b), s = fresh(); openBeat(s, 0, i, { full: 1 });
    list.forEach((st, n) => {
      const lines = (st === 'vision' ? b.clues : b[st])?.length || 1, found = st === 'act' ? (1 << (b.clues?.length || 0)) - 1 : 0;
      markBeat(s, n, {}, lines - 1, found);
      const at = decode(encode(s)).at;
      assert.deepEqual(resumeAt(c.beats, i, at, steps), { beat: i, step: n, line: lines - 1, found, moved: false });
    });
    markBeat(s, list.length, {});
    const r = resumeAt(c.beats, i, decode(encode(s)).at, steps);
    if (i + 1 < c.beats.length) assert.deepEqual([r.beat, r.step, r.moved], [i + 1, 0, true]); else assert.equal(r.step, list.length);
  });
});

test('conviction, doctrines and verdicts', () => {
  const s = fresh(); assert.equal(D.stance(s.rad), 'puritan');
  for (let i = 0; i < 30; i++) D.applyChoice(s, 'r');
  assert.equal(s.rad, 100); assert.equal(s.trust, 0); assert.equal(D.verdict(s).stance, 'radical');
  const pure = D.stats({ rad: 0, trust: 90, perks: {} }), dark = D.stats(s);
  assert.ok(pure.armor < dark.armor && pure.ally > dark.ally && dark.forbidPow > pure.forbidPow);
  for (let i = 0; i < 9; i++) D.takePerk(s, 'iron');
  assert.equal(s.perks.iron, D.MAX_RANK);
  const offer = D.perkOffer(s, rng(1)); assert.equal(offer.length, 3); assert.ok(!offer.includes('iron'));
  assert.equal(new Set(offer.map(id => D.PERKS[id].side)).size, 3);
  const j = fresh(); assert.ok(seedHistory(j, 60, 79)); assert.ok(j.rad > 40 && Object.keys(j.perks).length);
  assert.ok(context(order, 70, 0, j).gifts.daemon && !context(order, 5, 0, j).gifts.staff);
  const offers = books.flatMap(b => b.chapters).filter(offersPerk).length; assert.ok(offers > 15 && offers < 45);
  assert.ok(ACTION.has('fight'));
});

test('scenery names only models and surfaces that exist', async () => {
  const meta = f => parsePack(zlib.inflateSync(fs.readFileSync(new URL(`assets/${f}`, G)))).meta.m;
  const { TEX } = await import(new URL('js/gfx/manifest.js', G));
  const models = { ...meta('sets.bin'), ...meta('beasts.bin') }, props = { ...meta('props/wild.bin'), ...meta('props/hall.bin') };
  const src = ['world.js', 'course.js'].map(f => fs.readFileSync(new URL(`js/gfx/${f}`, G), 'utf8')).join('\n');
  for (const [, n] of src.matchAll(/(?:\.m|craft)\('(\w+)',/g)) assert.ok(models[n], `model ${n}`);
  for (const [, n] of src.matchAll(/\.p\('(\w+)'/g)) assert.ok(props[n], `prop ${n}`);
  for (const [, n] of src.matchAll(/(?:\.mat|\.terrain|ground)\('(\w+)'/g)) assert.ok(fs.existsSync(new URL(`assets/tex/${n}.webp`, G)), `surface ${n}`);
  for (const [, n] of src.matchAll(/alt: \['(\w+)'/g)) assert.ok(TEX[n], `surface ${n}`);
  for (const n of Object.keys(TEX)) for (const s of ['', '_n']) assert.ok(fs.existsSync(new URL(`assets/tex/${n}${s}.webp`, G)), n + s);
});
