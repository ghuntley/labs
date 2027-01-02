import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { play, explore, exploreAll, gather, wedgeLines, FLAGS } from './walk.mjs';
import * as G from '../../games/electric-sheep/core/rpg.js';
import { knows } from '../../games/electric-sheep/core/script.js';
import { MOODS, direct, spans, clipId, parsePack, chapterCard, asked, plain } from '../../games/electric-sheep/core/voice.js';
import { suspect } from '../../games/electric-sheep/core/suspects.js';
import { CHAPTERS } from '../../games/electric-sheep/story/index.js';
import { CODEX } from '../../games/electric-sheep/story/codex.js';
import { NAMES } from '../../games/electric-sheep/story/cast.js';
import { LOOKS, SETS } from '../../games/electric-sheep/js/gfx/looks.js';
import { SCORES } from '../../games/electric-sheep/js/synth.js';
import { gunzip, unpack } from '../../games/electric-sheep/js/pack.js';

const A = new URL('../../games/electric-sheep/assets/', import.meta.url);
const buf = f => { const b = fs.readFileSync(new URL(f, A)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const has = f => fs.existsSync(new URL(f, A));
const src = f => fs.readFileSync(new URL(`../../games/electric-sheep/${f}`, import.meta.url), 'utf8');

test('twenty-two chapters, each with a title, a lead and a score', () => {
  assert.equal(CHAPTERS.length, 22);
  for (const c of CHAPTERS) { assert.ok(c.title && c.blurb && c.run); assert.ok(['deckard', 'isidore'].includes(c.who)); assert.ok(SCORES[c.music], c.title); }
});

test('the whole story plays through on one sheet', async () => {
  const sheet = G.newSheet();
  for (let n = 1; n <= 22; n++) {
    sheet.ch = n; await play(n, { sheet }); G.gainXp(sheet, 40);
    while (sheet.pts) if (!G.raise(sheet, G.STAT_IDS[sheet.pts % 4])) break;
    assert.ok(G.validSheet(sheet), `chapter ${n}`);
  }
  assert.equal(sheet.kills, 6);
  assert.ok(G.levelOf(sheet.xp) >= 7, `level ${G.levelOf(sheet.xp)}`);
});

test('every branch ends in a valid sheet', async () => {
  const flags = new Set(), known = new Set();
  for (let n = 1; n <= 22; n++) for (const g of await explore(n, 14)) {
    assert.ok(G.validSheet(g.s), `chapter ${n}: ${JSON.stringify(g.s)}`);
    g.s.flags.forEach(f => flags.add(f));
    Object.keys(CODEX).forEach((k, i) => knows(g.s, i) && known.add(k));
  }
  for (const f of flags) assert.ok(FLAGS.includes(f), `unexplored flag ${f}`);
  assert.deepEqual(Object.keys(CODEX).filter(k => !known.has(k)), []);
});

test('a saved decision log replays to the same place', async () => {
  for (const n of [1, 3, 5, 12, 19]) {
    const a = await play(n), b = await play(n, { replay: JSON.parse(JSON.stringify(a.log)), policy: () => { throw new Error('asked again'); } });
    assert.deepEqual(a.s, b.s);
  }
});

test('a chapter resumes on the very line where it was left', async () => {
  for (const n of [1, 3, 5, 12, 19]) {
    const marks = []; let k = 0;
    const full = await play(n, { io: { saved(g) { if (g.at > 0 && k++ % 17 === 5) { if (g.s.pts) g.edit('raise', 'eye'); marks.push(JSON.parse(JSON.stringify({ replay: g.log, ahead: g.at, sheet: g.s }))); } } } });
    assert.ok(marks.length > 1);
    for (const m of marks) {
      let first = null;
      const g = await play(n, { replay: m.replay, ahead: m.ahead, io: { saved(s) { first ||= { at: s.at, n: s.log.length, sheet: G.clone(s.s) }; } } });
      assert.deepEqual(first, { at: m.ahead, n: m.replay.length, sheet: m.sheet }, `chapter ${n}`);
      assert.deepEqual(g.s.flags, full.s.flags); assert.equal(g.s.xp, full.s.xp);
    }
  }
});

test('an unfinished interview and checkpoint earnings survive a reload', async () => {
  const { Interview } = await import('../../games/electric-sheep/core/vk.js');
  const { CASES } = await import('../../games/electric-sheep/story/cases.js');
  const a = new Interview(CASES.rachael); a.tactic('press');
  for (let i = 0; i < 3; i++) { let r = a.ask(a.open[0].id); if (r.evade) r = a.handle(true, { heat: 0.1 }); a.mark(r.r.kind); }
  const b = new Interview(CASES.rachael);
  assert.ok(b.restore(JSON.parse(JSON.stringify(a.snapshot()))));
  assert.deepEqual(b.snapshot(), a.snapshot()); assert.equal(b.lean, a.lean);
  assert.ok(!new Interview(CASES.kessler).restore(a.snapshot()));
  const s = G.sheetFor(4), t = G.clone(s); G.gainXp(t, 300); G.addCash(t, 100); t.best = 900;
  const u = G.clone(s); G.edit(u, ['earn', G.earned(s, t)]); assert.ok(G.sameSheet(t, u));
  assert.equal(G.earned(s, G.sheetFor(6)), null);
});

test('everything staged exists', async () => {
  const sets = {}, synth = src('js/synth.js'), dir = src('js/director.js');
  for (const s of Object.keys(SETS)) sets[s] = await unpack(await gunzip(buf(`sets/${s}.bin`)));
  for (const [k, l] of Object.entries(LOOKS)) assert.ok(has(`cast/${l.actor}.bin`), k);
  const expr = new Set([...src('js/gfx/actor.js').matchAll(/^  (\w+): \{/gm)].map(m => m[1]));
  for (const e of Object.values(MOODS)) assert.ok(expr.has(e), e);
  const bad = new Set();
  for (let n = 1; n <= 22; n++) {
    let set, on = new Set();
    const need = (ok, what) => { if (!ok) bad.add(`${n} ${set}: ${what}`); };
    const mark = m => { if (typeof m === 'string') need(sets[set]?.marks[m], `mark ${m}`); };
    const cast = (k, s) => { const [w, at] = typeof s === 'string' ? (s.includes('@') ? s.split('@') : [k, s]) : [s.who || k, s.at]; need(LOOKS[w], `look ${w}`); mark(at); on.add(k); };
    const prop = (k, s) => { const [id, at] = typeof s === 'string' ? s.split('@') : [s.id, s.at]; need(has(`models/${id}.bin`), `model ${id}`); mark(at); on.add(k); };
    const shot = s => { const t = typeof s === 'string' ? s.split(':')[1] : s?.on; if (t && !on.has(t)) mark(t); };
    await exploreAll(n, 8, (k, a, b, c) => {
      if (k === 'scene') { set = a; on = new Set(); need(sets[a], 'set'); for (const [x, v] of Object.entries(b.cast || {})) if (v) cast(x, v); for (const [x, v] of Object.entries(b.props || {})) if (v) prop(x, v); if (b.music) need(SCORES[b.music], b.music); shot(b.shot); }
      if (k === 'enter') cast(a, b);
      if (k === 'exit') on.delete(a);
      if (k === 'shot') shot(a);
      if (k === 'act') { need(dir.includes(`case '${b}'`), b); if (b === 'emote' || b === 'react') need(expr.has(c), c); }
      if (k === 'fx') { need(dir.includes(`case '${a}'`) || synth.includes(`case '${a}'`), `fx ${a}`); if (a === 'prop') prop(...b); if (a === 'music' && b) need(SCORES[b], b); }
      if (k === 'call' && a) need(LOOKS[b?.look || a], `caller ${a}`);
      if (k === 'doc' && a.img) need(has(`img/${a.img}.webp`), a.img);
      if (k === 'line') { if (a.who) need(NAMES[a.who], `name ${a.who}`); if (a.expr) need(expr.has(a.expr), `expr ${a.expr}`); need(!/[[\]{}]|undefined/.test(a.text), a.text); shot(a.shot); }
      if (k === 'explore') for (const s of a.spots) if (s.at && !on.has(s.at)) mark(s.at);
      if (k === 'interview') { need(on.has(b.key || a.s.who), `subject ${a.s.who}`); for (const q of a.s.questions) { const e = direct(q.answer, q.expr).expr; if (e) need(expr.has(e), e); if (q.felt) need(expr.has(q.felt), q.felt); } }
      if (k === 'duel') need(on.has(a.foe), a.foe);
      if (k === 'search') for (const t of a.targets) if (!on.has(t)) mark(t);
      if (k === 'dial') for (const c of a.codes || []) need(G.MOODS.some(m => m.code === c), c);
    });
  }
  assert.deepEqual([...bad], []);
});

test('delivery tags steer the voice and stay out of subtitles', () => {
  assert.deepEqual(spans('[wry] Nice. [cold] Sit.'), [{ mood: 'wry', text: 'Nice.' }, { mood: 'cold', text: 'Sit.' }]);
  assert.deepEqual(direct('[joke] Ha.'), { mood: 'joke', text: 'Ha.', expr: 'grin' });
  assert.equal(direct('Hm.', 'wary').mood, 'tense');
  assert.notEqual(clipId('a', 'x'), clipId('b', 'x'));
  assert.equal(chapterCard(21, 'Dust'), '[grave] Chapter twenty-one. Dust.');
});

test('every spoken line has a recording in its chapter pack', async () => {
  const lines = await gather(30, wedgeLines());
  const cast = fs.readFileSync(new URL('./voice/cast.py', import.meta.url), 'utf8');
  const packs = {}, missing = [];
  for (const l of lines) {
    assert.ok(cast.includes(`'${l.voice}':`), `no voice for ${l.voice}`);
    for (const p of l.packs) {
      const pk = packs[p] ||= parsePack(buf(`voice/${p}.bin`)), e = pk.index[l.id];
      if (!e) { missing.push(`${p} ${l.voice}: ${l.text}`); continue; }
      assert.ok(e[1] > 200 && e[2] > 100 && pk.base + e[0] + e[1] <= pk.buf.byteLength);
      assert.equal(new Uint8Array(pk.buf, pk.base + e[0], 1)[0], 0xff, 'mp3 frame');
    }
  }
  assert.deepEqual(missing.slice(0, 10), []);
});

test('every traveller the checkpoint can generate is voiced', () => {
  const packs = {}, heard = (p, who, t) => assert.ok((packs[p] ||= parsePack(buf(`voice/${p}.bin`))).index[clipId(who, plain(t))], `${p}: ${t}`);
  for (let i = 0; i < 400; i++) {
    const s = suspect(i * 7919, i % 4), p = 'w_' + s.voice;
    heard(p, s.voice, s.opener);
    for (const q of s.questions) { heard('wedge', 'deckard', asked(q)); heard(p, s.voice, q.answer); }
  }
});

test('a quoted choice marked to be spoken is said by the lead', async () => {
  const said = [];
  await play(11, { trace: (k, a) => { if (k === 'line') said.push(`${a.voice}: ${a.text}`); } });
  const i = said.indexOf('deckard: What will Resch do?');
  assert.ok(i > 0); assert.match(said[i + 1], /^garland: /);
});

test('a topic already discussed is not offered again', async () => {
  const seen = new Set();
  await play(4, { policy: (k, d) => {
    if (k !== 'choose' || !d.o.hub) return;
    for (const o of d.opts) assert.ok(!seen.has(o.t), o.t);
    seen.add(d.opts[0].t);
  } });
  assert.equal(seen.size, 3);
});
