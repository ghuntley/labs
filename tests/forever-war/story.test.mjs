import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { CHAPTERS, pages } from '../../games/forever-war/js/story/index.js';
import { Director, needs, check } from '../../games/forever-war/js/director.js';
import { MAPS, makeWorld } from '../../games/forever-war/js/maps.js';
import { ENVS } from '../../games/forever-war/js/gfx/envs.js';
import { PROPS } from '../../games/forever-war/js/proptable.js';
import { FOES, WEAPONS } from '../../games/forever-war/js/defs.js';
import { MUSIC } from '../../games/forever-war/js/audio.js';
import { SFX } from '../../games/forever-war/js/synth.js';
import { Bot } from '../../games/forever-war/js/bot.js';
import { blankInput } from '../../games/forever-war/js/sim.js';
import * as C from '../../games/forever-war/js/campaign.js';

const asset = p => existsSync(new URL(`../../games/forever-war/assets/${p}`, import.meta.url));
const MODELS = ['suit', 'suit2', 'tauran', 'tauran2', 'grazer', 'shark', 'cat'];

test('every page of the novel is covered by a scene or a journal entry', () => {
  const seen = new Set();
  for (const c of CHAPTERS) for (const pg of [...c.beats.map(b => b.pg), ...c.log.map(l => l[0])]) for (const p of pages(pg)) seen.add(p);
  const missing = Array.from({ length: 252 }, (_, i) => i + 1).filter(p => !seen.has(p));
  assert.deepEqual(missing, []);
});

test('chapters run forward in time and each has something to play', () => {
  assert.ok(CHAPTERS.length <= C.MAX_CH);
  assert.equal(new Set(CHAPTERS.map(c => c.id)).size, CHAPTERS.length);
  CHAPTERS.forEach((c, i) => {
    if (i) assert.ok(c.year >= CHAPTERS[i - 1].year && c.subj >= CHAPTERS[i - 1].subj, c.id);
    assert.ok(c.beats.length <= 64, `${c.id}: checkpoint index fits the save`);
    assert.ok(c.beats.some(b => ['do', 'task', 'ride', 'transit', 'cmd'].includes(b.k)), c.id);
    assert.ok(c.title && c.blurb && c.place && c.part && c.log.length, c.id);
  });
});

test('every map, model, body, weapon, foe and sound a chapter names exists', () => {
  for (const id in MAPS) assert.ok(ENVS[makeWorld(id).def.env], id);
  for (const m in MUSIC) assert.ok(asset(`music/${m}.mp3`), m);
  const prop = (p, c) => assert.ok(PROPS[p], `${c}: prop ${p}`);
  for (const c of CHAPTERS) c.beats.forEach((b, i) => {
    if (b.k === 'scene') {
      assert.ok(MAPS[b.map], `${c.id}: ${b.map}`);
      if (b.env) assert.ok(ENVS[b.env], b.env);
      if (b.music) assert.ok(MUSIC[b.music], b.music);
      const n = needs(c, i);
      for (const body of n.bodies) if (body.startsWith('prop:')) prop(body.slice(5), c.id); else assert.ok(MODELS.includes(body) || asset(`cast/${body}.bin`), `${c.id}: body ${body}`);
      n.props.forEach(p => prop(p, c.id));
    }
    if (b.k === 'vista') { assert.ok(ENVS[b.env], b.env); b.ships.forEach(s => prop(s.m, c.id)); }
    if (b.k === 'transit') { if (b.env) assert.ok(ENVS[b.env]); if (b.ship) prop(b.ship, c.id); }
    if (b.k === 'do') for (const w of [...(b.waves || []), b.spawn || []]) for (const g of w) assert.ok(FOES[g[0]], g[0]);
    for (const f of [b, b.pre, b.post, ...Object.values(b.each || {})]) if (f) {
      if (f.weapon) assert.ok(WEAPONS[f.weapon], f.weapon);
      if (f.sfx) assert.ok(SFX[f.sfx], f.sfx);
      if (f.music) assert.ok(MUSIC[f.music], f.music);
    }
  });
});

// Plays a chapter headless with the autopilot.
async function play(ci, save, o = {}, pick = 0) {
  const d = new Director(CHAPTERS, save, {}, o), fails = [];
  await d.start(ci);
  let bot, t = 0;
  for (let k = 0; k < 60 * 3000 && d.state !== 'end'; k++) {
    if (d.state === 'talk' || d.state === 'card') { await d.advance(pick); t = 0; continue; }
    if (d.state === 'dead') { fails.push(`${d.beat.text || d.beat.title}: ${d.why}`); await (d.tries ? d.skip() : d.retry()); bot = null; t = 0; continue; }
    if (!['do', 'task', 'cmd', 'ride', 'transit'].includes(d.state)) { await null; continue; }
    let inp = blankInput();
    if (d.state === 'do') { if (bot?.ob !== d.sim.obj) { bot = new Bot(d.sim); bot.ob = d.sim.obj; t = 0; } inp = bot.step(1 / 60); } else d.mode.auto(inp);
    d.step(1 / 60, inp); t += 1 / 60;
    if (t > 240) { fails.push(`${d.beat.text || d.beat.title}: timeout`); await d.skip(); t = 0; }
  }
  return { d, fails };
}

test('the whole campaign can be played through on Veteran', async () => {
  const save = C.fresh(), bad = [];
  for (let i = 0; i < CHAPTERS.length; i++) {
    const { d, fails } = await play(i, save);
    assert.equal(d.state, 'end', CHAPTERS[i].id);
    assert.ok(C.validSave(save) && C.isDone(save, i));
    bad.push(...fails.map(f => `${CHAPTERS[i].id}: ${f}`));
  }
  assert.deepEqual(bad, []);
});

test('the other branch of every choice also plays through', async () => {
  const save = C.fresh();
  for (let i = 0; i < CHAPTERS.length; i++) {
    const { d, fails } = await play(i, save, { quick: true, god: true }, 9);
    assert.equal(d.state, 'end', CHAPTERS[i].id); assert.deepEqual(fails, []);
  }
  assert.ok(C.drift(save) > 0.5, 'long arcs arrive late');
});

test('a checkpoint resumes mid-chapter and death allows a retry', async () => {
  const ci = CHAPTERS.findIndex(c => c.id === 'tet2'), bi = CHAPTERS[ci].beats.findIndex(b => b.t === 'fight');
  const d = new Director(CHAPTERS, C.fresh(), {});
  await d.start(ci, bi);
  assert.equal(d.state, 'do');
  d.sim.p.hp = 1; d.sim.hurt(50, 'test'); d.step(1 / 60, blankInput());
  assert.equal(d.state, 'dead');
  await d.retry();
  assert.equal(d.state, 'do'); assert.ok(d.sim.p.hp > 50 && d.sim.ease < 1);
  await d.skip(); assert.ok(d.bi > bi);
});

test('conditions read the save', () => {
  const s = C.fresh(); C.adjust(s, { flag: 1, bond: 20 });
  assert.ok(check('f1', s) && !check('!f1', s) && check('bond>=60', s) && !check('bond<60', s));
});

test('defenses bought earlier pay off in the battle for Sade-138', async () => {
  const found = CHAPTERS.flatMap((c, ci) => c.beats.map((b, bi) => ({ b, ci, bi }))).filter(x => x.b.perks);
  assert.ok(found.length >= 2);
  for (const { b, ci, bi } of found) {
    const open = async flags => { const s = C.fresh(), got = []; for (const flag of flags) C.adjust(s, { flag }); const d = new Director(CHAPTERS, s, { perk: p => got.push(p.say) }); await d.start(ci, bi); return { d, got }; };
    const bare = await open([]), ready = await open(b.perks.map(p => p.flag));
    assert.equal(bare.got.length, 0); assert.equal(ready.got.length, b.perks.length);
    if (b.k === 'cmd') assert.ok(ready.d.mode.icept > bare.d.mode.icept && ready.d.mode.slow < 1);
    else assert.ok(ready.d.sim.obj.need < bare.d.sim.obj.need);
  }
});

test('every flag the story reads is set somewhere', () => {
  const set = new Set(), read = new Set();
  const walk = v => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== 'object') return;
    if (v.perks) v.perks.forEach(p => read.add(p.flag));
    for (const [k, x] of Object.entries(v)) {
      if (k === 'perks') continue;
      if (k === 'flag') set.add(x); else if (k === 'if' && /^!?f\d+$/.test(x)) read.add(+x.replace(/\D/g, '')); else walk(x);
    }
  };
  walk(CHAPTERS);
  for (const f of read) assert.ok(set.has(f), `flag ${f}`);
});

test('every packed mesh has four skin weights per vertex and indices in range', () => {
  for (const d of ['models', 'cast']) for (const f of readdirSync(new URL(`../../games/forever-war/assets/${d}/`, import.meta.url)).filter(f => f.endsWith('.bin'))) {
    const b = inflateSync(readFileSync(new URL(`../../games/forever-war/assets/${d}/${f}`, import.meta.url)));
    const n = b.readUInt32LE(4), meta = JSON.parse(b.subarray(8, 8 + n)), body = b.subarray(8 + n);
    for (const m of Object.values(meta.objs || { [f]: meta })) {
      assert.equal(m.p[1], m.n * 3, f);
      if (m.j) assert.ok(m.j[1] === m.n * 4 && m.w[1] === m.n * 4, `${f}: skin weights`);
      const wide = m.n >= 65536;
      for (let i = 0; i < m.i[1]; i += 7) assert.ok((wide ? body.readUInt32LE(m.i[0] + i * 4) : body.readUInt16LE(m.i[0] + i * 2)) < m.n, `${f}: index`);
    }
  }
});
