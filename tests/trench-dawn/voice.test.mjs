import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, CLUES, CALLS, makeCaller, observe, believe, phrase } from '../../games/trench-dawn/js/voice.js';
import { VOICES } from '../../games/trench-dawn/js/voices.js';
import { rng } from '../../games/trench-dawn/js/rng.js';
import { T } from '../../games/trench-dawn/js/tuning.js';
import { epilogue } from '../../games/trench-dawn/js/story.js';
import { routeTo, alongRoute, groundY, poolY } from '../../games/trench-dawn/js/layout.js';
import { FATES, bank, blank, validRecord } from '../../games/trench-dawn/js/records.js';
import { quiet, run, perform, aimAt } from './helpers.mjs';

const kinds = Object.keys(KINDS);
const calling = (kind, seed = 7) => { const w = quiet({ kind, seed }); w.know.word = w.know.patrol = true; w.startVoice(); run(w, 0.5); return w; };
const crawl = (w, { heed = true, limit = 120 } = {}) => run(w, limit, w => {
  const o = w.out; if (!o) return;
  if (o.phase === 'reach') { if (!w.p.act) w.cmd('act', 'reach'); return; }
  w.cmd('move', heed && !o.sprung && (o.burn > 0 || o.warn > 0) ? 0 : o.phase === 'back' ? -1 : 1);
});

test('no single clue settles who is calling', () => {
  for (const [ch, table] of Object.entries(CLUES)) {
    const outs = Object.keys(table.own);
    for (const k of kinds) assert.deepEqual(Object.keys(table[k]).sort(), [...outs].sort(), `${ch}.${k}`);
    for (const o of outs) {
      const b = believe([[ch, o]]);
      assert.ok(Math.max(...Object.values(b)) < 0.95, `${ch}:${o} is too certain`);
      assert.ok(kinds.filter(k => table[k][o] > 0).length >= 2, `${ch}:${o} gives it away`);
    }
  }
});

test('gathering evidence usually, but not always, finds the truth', () => {
  const r = rng(11); let right = 0; const N = 600;
  for (let i = 0; i < N; i++) {
    const c = makeCaller(r);
    const b = believe(['heard', 'heard', 'heard', 'who', 'word', 'home', 'seen'].map(ch => [ch, observe(r, c, ch)]));
    if (kinds.reduce((a, k) => b[k] > b[a] ? k : a) === c.kind) right++;
  }
  assert.ok(right / N > 0.7 && right / N < 0.97, `accuracy ${right / N}`);
});

test('every answer has words and a recorded voice', () => {
  const r = rng(3);
  for (const c of CALLS) assert.ok(VOICES[c.id], c.id);
  for (let i = 0; i < 40; i++) for (const k of kinds) {
    const c = makeCaller(r, k);
    assert.notEqual(c.word, c.wrongWord); assert.ok(!c.patrol.includes(c.stranger));
    for (const ch in CLUES) for (const o in CLUES[ch][k]) {
      const p = phrase(c, ch, o, r);
      assert.ok(p.note && p.text && !/undefined/.test(p.note + p.text), `${ch}:${o}`);
      if (p.voice && p.voice !== 'moan') assert.ok(VOICES[p.voice], p.voice);
    }
  }
});

test('the first cry is the same whoever is out there', () => {
  const first = kinds.map(k => { const w = quiet({ kind: k }); w.startVoice(); return run(w, 0.2).find(e => e.type === 'voice'); });
  assert.equal(new Set(first.map(e => e.clip + e.text)).size, 1);
});

test('keeping still gathers clues; the officer’s knowledge unlocks questions', () => {
  const w = quiet({ kind: 'own' }); w.startVoice();
  run(w, 16, w => { w.p.expose = 0; });
  assert.ok(w.voice.heard.length >= 2);
  assert.ok(w.cmd('act', 'ask')); run(w, 5);
  assert.equal(w.nextQuestion(), null);
  w.know.word = w.know.patrol = true;
  assert.equal(w.nextQuestion(), 'word');
  w.cmd('act', 'ask'); run(w, 5); w.cmd('act', 'ask'); run(w, 5);
  assert.deepEqual(w.voice.evidence.map(e => e[0]).filter(c => c !== 'heard'), ['who', 'word', 'home']);

  const away = quiet({ kind: 'own' }); away.cmd('face', 'left'); away.startVoice(); run(away, 16);
  assert.equal(away.voice.heard.length, 0);
});

test('flare light shows something and draws fire onto a wounded man', () => {
  const w = calling('own');
  const life = w.voice.life;
  w.cmd('flare', { x: w.voice.x });
  const ev = run(w, 6);
  assert.ok(ev.some(e => e.type === 'glimpse') && ev.some(e => e.type === 'mg'));
  assert.ok(life - w.voice.life > 15);
});

test('crawling out and freezing under flares brings a man home', () => {
  for (const kind of ['own', 'foe']) {
    const w = calling(kind);
    assert.ok(perform(w, 'front', 'goout'));
    assert.ok(w.out);
    crawl(w);
    assert.equal(w.out, null); assert.equal(w.voice.fate, 'saved'); assert.equal(w.p.health, 100);
    assert.equal(w.rescued.kind, kind);
    assert.ok(perform(w, 'dugout', 'tend'));
  }
});

test('moving under a flare draws fire, the first burst only as a warning', () => {
  const w = calling('own'); w.goOut();
  const ev = crawl(w, { heed: false, limit: 14 });
  const mg = ev.findIndex(e => e.type === 'mg'), hurt = ev.findIndex(e => e.type === 'hurt');
  assert.ok(ev.findIndex(e => e.type === 'freeze') < mg && mg >= 0 && hurt > mg);
});

test('a trap springs in the open, and an empty crater holds only a coat', () => {
  const l = calling('lure'); l.goOut();
  const ev = crawl(l);
  assert.equal(l.voice.fate, 'lured'); assert.ok(ev.some(e => e.type === 'trap'));
  assert.equal(l.out, null); assert.ok(l.raidActive());

  const n = calling('none'); n.goOut(); crawl(n); run(n, 3);
  assert.equal(n.voice.fate, 'empty'); assert.equal(n.ammo, 13);
});

test('calling him in, firing at him, or leaving him each end differently', () => {
  const c = calling('lure'); c.learn('heard', 'plea');
  c.cmd('act', 'comein'); run(c, 40);
  assert.equal(c.voice.fate, 'lured');

  const s = calling('own'); const m = s.morale;
  s.cmd('fire', aimAt(s.targets().find(t => t.kind === 'voice'))); run(s, 5);
  assert.equal(s.voice.fate, 'shot'); assert.ok(s.morale < m - 8);

  const l = calling('foe'); l.cmd('down'); run(l, T.voiceLifeSec + 1);
  assert.equal(l.voice.fate, 'left');
});

test('a neighbour can add what they heard', () => {
  const w = calling('own');
  w.setNeighbour('left', { id: 1, name: 'Mill Post', here: true });
  assert.ok(perform(w, 'left', 'seek'));
  assert.ok(w.line.outbox.some(e => e.k === 'seek'));
  const n = w.voice.evidence.length;
  w.receive('left', 'heard'); w.receive('left', 'heard');
  assert.equal(w.voice.evidence.length, n + 1);
});

test('each crawl ends beside a man lying out of the water', () => {
  for (let i = 0; i < 3; i++) {
    const r = routeTo(i), end = alongRoute(r, 1);
    assert.ok(r.len > 20 && r.len < 45);
    assert.ok(Math.hypot(end.x - r.man.x, end.z - r.man.z) < 4);
    assert.ok(groundY(r.man.x, r.man.z) > poolY(r.man.x, r.man.z));
  }
});

test('every fate is told and fills a page of the field book', () => {
  const fates = { own: ['saved', 'left', 'shot', 'killedComing'], foe: ['saved', 'left', 'shot', 'killedComing'], lure: ['left', 'shot', 'lured'], none: ['left', 'shot', 'empty'] };
  let rec = blank();
  for (const k in fates) for (const f of fates[k]) for (const won of [true, false]) {
    const w = quiet({ kind: k }); w.voice.state = 'done'; w.voice.fate = f; w.t = T.nightSec;
    w.finish(won, won ? 'dawn' : 'shell');
    const ep = epilogue(w);
    assert.ok(ep.paras.length >= 3 && ep.paras.every(p => !/undefined|null/.test(p)), `${k} ${f}`);
    rec = bank(rec, w); assert.ok(validRecord(rec));
  }
  assert.equal(rec.fates, (1 << FATES.length) - 1);
  assert.equal(rec.longest, 240);
});
