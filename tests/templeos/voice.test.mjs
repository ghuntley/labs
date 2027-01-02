import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PACKS, CAST, LINES } from '../../games/templeos/core/data/voice.js';
import { VERSES, COMICS, PASSAGES } from '../../games/templeos/core/data/words.js';
import { PROGRAMS, TOUR, loadSim } from '../../games/templeos/core/catalog.js';
import { DOCS } from '../../games/templeos/core/docs.js';
import { SPOKEN_AT, VOCAB, Oracle } from '../../games/templeos/core/oracle.js';
import { Shell } from '../../games/templeos/core/shell.js';
import { inp } from '../../games/templeos/core/sim.js';
import * as L from '../../games/templeos/core/lines.js';
import AfterEgypt, { DEEDS } from '../../games/templeos/core/games/egypt.js';
import { DEMOS } from '../../games/templeos/core/demos.js';
import { T } from '../../games/templeos/core/tuning.js';
import { Voice } from '../../games/templeos/js/voice.js';

const find = t => L.findLine(LINES, t);
const need = t => { const l = find(t); assert.ok(l, `no voice for: ${t}`); return l; };
const who = t => CAST[need(t)[4]];

test('voice packs match their index and hold MP3 frames', () => {
  const packs = PACKS.map(([n, v]) => { const b = readFileSync(new URL(`../../games/templeos/assets/voice/${n}.bin`, import.meta.url)); assert.equal(createHash('sha1').update(b).digest('hex').slice(0, 8), v); return b; });
  for (const [p, o, n, cs, c] of Object.values(LINES)) {
    assert.ok(o + n <= packs[p].length && cs > 10 && L.NAMES[CAST[c]]);
    assert.equal(packs[p][o], 0xff); assert.equal(packs[p][o + 1] & 0xe0, 0xe0);
  }
  for (const b of packs) assert.ok(b.length < 4e6);
});

test('temple narration is voiced', () => {
  for (const t of Object.values(L.HUB)) need(t);
  for (const [, t] of Object.values(L.LORE)) assert.equal(who(t), 'narr');
  for (const [, t] of TOUR) need(t);
});

test('every comic line is voiced by its speaker', () => {
  const W = { m: 'moses', g: 'god', a: 'aaron' };
  for (const [, lines] of COMICS) for (const [w, t] of L.comicLines(lines)) if (w !== '|') assert.equal(who(t), W[w], t);
});

test('everything AfterEgypt says is voiced', () => {
  for (const t of [...L.INTRO, ...Object.values(L.ELDERS), L.EGYPT_HELP]) need(t);
  L.DISPUTES.forEach((_, i) => { need(L.dispute(i, false)); need(L.dispute(i, true)); });
  const heard = new Set();
  const run = (g, sec) => { for (let i = 0; i < sec * 60 && g.state === 'play'; i++) { g.tick(1 / 60, g.bot()); for (const e of g.events.splice(0)) if (e.k === 'talk') heard.add(e.text); if (g.banner) heard.add(g.banner); if (g.card?.text) heard.add(g.card.text); if (g.ui?.kind === 'dialog') heard.add(g.ui.text); } };
  run(new AfterEgypt({ seed: 2, voiced: true, introSec: 99 }), 40);
  for (const [d] of DEEDS) run(new AfterEgypt({ seed: 3, voiced: true, scene: d === 'god' ? 'climb' : d }), 60);
  const g = new AfterEgypt({ seed: 5, scene: 'camp' }); for (let i = 0; i < 1500; i++) { g.tick(1 / 60, inp()); if (g.banner) heard.add(g.banner); if (g.card) heard.add(g.card.text); }
  g.tick(1 / 60, inp({ cmd: 'break' })); heard.add(g.banner);
  assert.ok(heard.size > 25, String(heard.size));
  for (const t of heard) need(t);
  need(VERSES.bush[1]);
});

test('the oracle and the library are voiced', () => {
  for (const [, t] of PASSAGES) assert.equal(who(t), 'god');
  assert.equal(SPOKEN_AT.length, L.SPOKEN.length);
  for (const w of L.SPOKEN) need('@w:' + w);
  const o = new Oracle(4); for (let i = 0; i < 20; i++) need('@w:' + VOCAB[o.spokenIndex()]);
  let said = []; const S = new Shell({ voiced: true, word: ws => said.push('@w:' + VOCAB[ws[0]]), passage: t => said.push(t) }, 3);
  S.exec('GodWord;'); S.exec('GodBiblePassage;'); assert.equal(said.length, 2); said.forEach(need);
  for (const d of DOCS) { const p = L.docParas(d.body); assert.ok(p.length, d.id); p.forEach(need); }
  for (const d of DEMOS) need(d.about);
});

test('every program has an introduction and a victory line', async () => {
  for (const p of PROGRAMS) {
    need(p.blurb); if (p.app || p.id === 'egypt') continue;
    const C = await loadSim(p.id), g = new C({ seed: 1 });
    for (let i = 0; i < 60 * 400 && g.state === 'play'; i++) { g.tick(1 / 60, g.bot()); g.events.length = 0; }
    if (g.state === 'won') assert.ok(find(g.why) || find(L.outcomeKey(p.id, true)), `${p.id}: ${g.why}`);
  }
  for (const [, t] of L.PATTERNS) need(t);
  for (const id of ['titanium', 'keepaway', 'zing', 'collision', 'digits', 'squirt', 'raindrops', 'tothefront', 'vocab']) need(L.outcomeKey(id, false));
  assert.equal(find('nothing like this'), null);
});

test('AfterEgypt waits for its lines', () => {
  const secs = t => (t ? 3.5 : 0);
  const g = new AfterEgypt({ seed: 1, voiced: true, secs });
  const run = (s, sec, I = inp()) => { for (let i = 0; i < Math.round(sec * 60); i++) s.tick(1 / 60, I); };
  run(g, 3.9); assert.equal(g.card.text, L.INTRO[0]); run(g, .2); assert.equal(g.card.text, L.INTRO[1]);
  const c = new AfterEgypt({ seed: 1, voiced: true, secs, scene: 'court' });
  c.tick(1 / 60, inp({ cmd: '0' })); run(c, 3.6); assert.equal(c.ui, null); run(c, .4); assert.ok(c.ui);
  const m = new AfterEgypt({ seed: 1, voiced: true, secs: () => 14, scene: 'map' });
  run(m, 12); assert.ok(!m.ending); run(m, 1.5); assert.ok(m.ending);
  const k = new AfterEgypt({ seed: 1, scene: 'camp' }), e = k.spots[0];
  Object.assign(k.me, { x: e.x, z: e.z + T.elderHearM - .5 }); k.tick(1 / 60, inp());
  assert.equal(k.events.find(v => v.k === 'talk')?.text, L.ELDERS[e.deed]);
});

function rig(prefs = {}) {
  const srcs = [], shown = [];
  const node = () => ({ connect() {}, disconnect() {}, gain: { setTargetAtTime() {} } });
  const ctx = { state: 'running', currentTime: 0, createGain: node, decodeAudioData: async () => ({ duration: 2 }),
    createBufferSource() { const s = { ...node(), start(_, o) { s.o = o; }, stop() { s.stopped = true; }, end() { s.onended?.(); } }; srcs.push(s); return s; } };
  const sound = { B: { ctx }, voiceBus: node, duck(on) { sound.ducked = on; } };
  const v = new Voice(sound, { voice: 1, subs: true, ...prefs }, { show: l => shown.push(l) });
  v.load = async () => new ArrayBuffer(8);
  return { v, srcs, shown, sound, ctx };
}
const settle = (ms = 5) => new Promise(r => setTimeout(r, ms));

test('the voice player queues, cuts, drops, pauses and spaces lines', async () => {
  const { v, srcs, shown, sound, ctx } = rig(); const [a, b, c] = [L.HUB.welcome, L.HUB.hall, L.HUB.back];
  assert.ok(v.say(a, { sub: true })); await settle();
  assert.equal(v.now, a); assert.deepEqual(shown.at(-1), { who: 'guide', text: a, sub: true }); assert.ok(sound.ducked);
  assert.equal(v.say(b, { mode: 'drop' }), false);
  let done = 0; assert.ok(v.say(b, { mode: 'queue', done: () => done++ }));
  ctx.currentTime = .5; v.pause(true); assert.ok(srcs[0].stopped); v.pause(false); assert.equal(srcs[1].o, .5);
  srcs[1].end(); await settle(T.voiceGapSec * 1000 + 60); assert.equal(v.now, b);
  srcs[2].end(); assert.equal(done, 1); await settle(T.voiceGapSec * 1000 + 60); assert.ok(!v.busy && !sound.ducked && shown.at(-1) === null);
  v.say(a); await settle(); v.say(c, { gap: 10 }); await settle(); assert.equal(v.now, c); assert.ok(srcs[3].stopped);
  v.stop(); assert.equal(v.say(c, { gap: 10 }), false); assert.equal(v.say('no such line'), false);
  v.say(a); v.stop(); await settle(); assert.ok(!v.busy); assert.equal(srcs.length, 5);
});

test('with voices off only speech-only lines remain, as subtitles', () => {
  const { v, srcs, shown } = rig({ voice: 0 });
  assert.equal(v.say(L.HUB.ask), false);
  assert.ok(v.say(L.ELDERS.god, { sub: true, only: true })); assert.equal(shown.at(-1).who, 'elder'); assert.equal(srcs.length, 0); v.stop();
  v.prefs.subs = false; assert.equal(v.say(L.ELDERS.god, { sub: true, only: true }), false);
});

test('each spoken chunk of the library can be found on its page', async () => {
  const { layout } = await import('../../games/templeos/core/doldoc.js');
  const txt = k => k.map(r => (r.k === 'tree' ? r.s + txt(r.kids) : r.s || '')).join('');
  for (const d of DOCS) { const s = txt(layout(d.body)); let at = 0; for (const r of L.locate(s, L.docParas(d.body))) { assert.ok(r && r[0] >= at && r[1] > r[0], d.id); at = r[1]; } }
});

test('whoever speaks is the one who moves', () => {
  const c = new AfterEgypt({ seed: 1, secs: () => 2, scene: 'comics' });
  c.perform('god', '', 1, .5); assert.equal(c.me.clip, undefined); assert.ok(c.flame.pulse > 1);
  c.perform('moses', '', 1, 1); assert.equal(c.me.clip, 'talk'); assert.ok(c.flame.pulse < .01);
  const k = new AfterEgypt({ seed: 1, secs: () => 2, scene: 'camp' }); k.perform('elder', L.ELDERS.god, 1, .1);
  assert.deepEqual(k.spots.filter(e => e.idle === 'talk').map(e => e.deed), ['god']);
});

test('long captions are paged without losing words', () => {
  const bare = s => s.replace(/\s/g, '');
  for (const [, t] of [...PASSAGES, ...Object.values(VERSES)]) for (const max of [T.captionNarrow, T.captionWide]) {
    const c = L.chunks(t, max); assert.equal(bare(c.join('')), bare(t)); assert.ok(c.every(s => s.length <= max + 60), t);
    assert.equal(L.chunkAt(t, 0, max), c[0]); assert.equal(L.chunkAt(t, 1, max), c.at(-1));
  }
});
