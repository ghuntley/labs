import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { T, FEEL } from '../../games/project-hail-mary/core/tuning.js';
import { Buffer, Guard, Clock, revealed, autoDelay, leniency, grade, Timing, hintDelay } from '../../games/project-hail-mary/core/feel.js';
import { lineKey, chapterLines, envelope } from '../../games/project-hail-mary/core/voice.js';
import { walk } from '../../games/project-hail-mary/core/script.js';
import { BARKS } from '../../games/project-hail-mary/core/barks.js';
import { PUZZLES } from '../../games/project-hail-mary/core/puzzles/index.js';
import { VOICES } from '../../games/project-hail-mary/js/voice-index.js';
import { CHAPTERS, PEOPLE } from '../../games/project-hail-mary/js/story/index.js';
import { SFX, AMB, eridianTone } from '../../games/project-hail-mary/js/synth.js';

const root = new URL('../../games/project-hail-mary/', import.meta.url);
const src = f => readFileSync(new URL(f, root), 'utf8');
const run = (t, s, fps = 240) => { let r = null; for (let i = 0; i < Math.round(s * fps); i++) r = t.tick(1 / fps) || r; return r; };

test('a buffered press survives inside its window and dies outside it', () => {
  for (const fps of [30, 60, 144]) {
    const b = new Buffer(0.5); b.push('a'); b.push('b');
    for (let t = 0; t < 0.4; t += 1 / fps) b.tick(1 / fps);
    assert.equal(b.take(), 'b'); assert.equal(b.take(), null);
    b.push('c'); for (let t = 0; t < 0.6; t += 1 / fps) b.tick(1 / fps);
    assert.equal(b.take(), null);
    b.push('d'); b.clear(); assert.equal(b.take(), null);
  }
  FEEL.buffer = false; const b = new Buffer(); b.push(1); assert.equal(b.take(), null); FEEL.buffer = true;
});

test('guards, text reveal and the clock', async () => {
  const g = new Guard(); assert.ok(g.open); g.reset(); g.tick(T.lineGuardS * 0.8); assert.ok(!g.open); g.tick(T.lineGuardS * 0.3); assert.ok(g.open);
  assert.equal(revealed(100, 0), 0); assert.equal(revealed(100, 1), T.charsPerS); assert.equal(revealed(100, 60), 100); assert.equal(revealed(100, 0, 0), 100);
  assert.ok(autoDelay(200) > autoDelay(20));
  const c = new Clock(); let hit = null; c.wait(1).then(v => { hit = v; });
  c.tick(0.9); await null; assert.equal(hit, null); c.tick(0.2); await null; assert.equal(hit, true);
  const p = c.wait(5); c.kill(); assert.equal(await p, false); assert.equal(await c.wait(1), false);
});

test('grading windows, late grace and leniency', () => {
  assert.equal(grade(0), 2); assert.equal(grade(T.beatPerfectS * 0.9), 2);
  assert.equal(grade(-T.beatGoodS * 0.95), 1); assert.equal(grade(-T.beatGoodS * 1.05), 0);
  assert.equal(grade(T.beatGoodS + T.beatGraceS * 0.5), 1); assert.equal(grade(T.beatGoodS + T.beatGraceS * 1.5), 0);
  assert.ok(leniency(0) > leniency(1) && leniency(1) > leniency(2));
  assert.ok(leniency(1, 1, 2) > 1); assert.equal(leniency(1, 1, 100), 1 + T.assistMax);
  assert.equal(leniency(1, 1, 5, false), 1, 'no hidden help in live play');
  assert.ok(hintDelay(0) < hintDelay(1)); assert.equal(hintDelay(2), T.hintAfterS);
});

test('timing checks judge the same at any frame rate', () => {
  for (const fps of [30, 60, 144]) {
    const tap = new Timing('tap', { lead: 0 }); run(tap, tap.period / 4, fps); assert.equal(tap.press().g, 2);
    assert.equal(tap.press(), null, 'judged once');
    const early = new Timing('tap', { lead: 0 }); run(early, 0.02, fps); assert.equal(early.press().g, 0);
    const stop = new Timing('stop', { lead: 0 }); run(stop, stop.span, fps); assert.equal(stop.press().g, 2);
    const late = new Timing('stop', { lead: 0 }); assert.equal(run(late, late.span + 0.5, fps).g, 0);
    const hold = new Timing('hold', { lead: 0 }); hold.press(); run(hold, hold.span * hold.at, fps); assert.equal(hold.release().g, 2);
    const over = new Timing('hold', { lead: 0 }); over.press(); assert.equal(run(over, over.span + 0.1, fps).g, 0);
    const s = new Timing('pat', { lead: 0 }); s.press(); run(s, T.longPressS * 0.5, fps); assert.equal(s.release().long, 0);
    const l = new Timing('pat', { lead: 0 }); l.press(); run(l, T.longPressS * 1.5, fps); assert.equal(l.release().long, 1);
  }
  const wait = new Timing('tap', { lead: 0.5 }); assert.equal(wait.press(), null, 'nothing counts before the lead-in ends');
  const h = new Timing('hold', { lead: 0 }); assert.equal(h.release(), null);
  h.press(); run(h, 0.3); h.cancel(); assert.equal(h.release(), null, 'a pause drops the hold');
});

const allLines = () => { const seen = new Set(), out = []; const add = (ch, [who, text]) => { const k = lineKey(who, text); if (!seen.has(k)) { seen.add(k); out.push({ ch, who, text, k }); } }; for (const c of CHAPTERS) for (const l of chapterLines(c)) add(c.id, l); for (const L of Object.values(BARKS)) for (const l of L) add('crew', l); return out; };

test('every voiced line has a recording in its chapter pack', () => {
  const files = {}, n = {};
  for (const { ch, who, text, k } of allLines()) {
    assert.ok(PEOPLE[who], `${who}: ${text}`);
    const file = files[ch] ||= readFileSync(new URL(`assets/voice/${ch}.bin`, root)); n[ch] = (n[ch] || 0) + 1;
    assert.ok(file.length < 6e6, `${ch} pack is ${file.length} bytes`);
    const e = VOICES[ch]?.[k]; assert.ok(e, `${ch} ${who}: ${text}`);
    const [off, len, ms] = e; assert.ok(off + len <= file.length && len > 500);
    assert.equal(file[off], 0xff); assert.equal(file[off + 1] & 0xe0, 0xe0);
    const rate = text.length / (ms / 1000); assert.ok(ms > 250 && ms < 32000 && (text.length < 30 || (rate > 5 && rate < 28)), `${text} ${ms}ms`);
  }
  for (const ch in n) assert.equal(Object.keys(VOICES[ch]).length, n[ch], ch);
  assert.equal(readdirSync(new URL('assets/voice/', root)).length, CHAPTERS.length + 1);
});

test('every line carries a delivery direction', () => {
  const rows = readFileSync(new URL('./voice/direction.txt', import.meta.url), 'utf8').split('\n').filter(l => l.trim() && l[0] !== '#');
  const moods = readFileSync(new URL('./voice/moods.py', import.meta.url), 'utf8'), dir = new Map();
  for (const l of rows) { assert.ok(moods.includes(`'${l.split(' ')[1]}':`), l); const [a, head, ...d] = l.split(' | '); dir.set(a.split(' ')[0], { head, d: d.join(' | ') }); }
  const lines = allLines(); assert.equal(dir.size, lines.length);
  for (const { text, k } of lines) { const d = dir.get(k); assert.ok(d, text); assert.ok(text.startsWith(d.head) && d.d.length > 2, text); }
});

test('the lip-sync envelope follows loudness', () => {
  const pcm = new Float32Array(3000); pcm.fill(0.5, 1000, 2000);
  const e = envelope(pcm, 3000, 30); assert.equal(e.length, 30); assert.equal(e[5], 0); assert.equal(e[15], 1);
});

test('every sound and cue the game asks for exists', () => {
  for (const [k, f] of Object.entries({ ...SFX, ...AMB })) { const a = f(); assert.ok(a.length > 100 && a.every(Number.isFinite), k); }
  for (let i = 0; i < 6; i++) assert.ok(eridianTone(i).some(v => Math.abs(v) > 0.05));
  const files = ['js/director.js', 'js/main.js', 'js/modes.js', 'js/ui.js', ...readdirSync(new URL('js/play/', root)).map(f => 'js/play/' + f)];
  for (const f of files) {
    for (const m of src(f).matchAll(/(?:sfx|snd|sound\.play)\('([a-zA-Z]+)'|snd: '([a-zA-Z]+)'/g)) { const n = m[1] || m[2]; if (n !== 'none') assert.ok(SFX[n], `${f}: ${n}`); }
    for (const m of src(f).matchAll(/amb: '([a-z]+)'|this\.amb = '([a-z]+)'/g)) assert.ok(AMB[m[1] || m[2]], `${f}: ${m[0]}`);
  }
  for (const f of readdirSync(new URL('js/gfx/sets/', root))) for (const m of src('js/gfx/sets/' + f).matchAll(/amb: '([a-z]+)'/g)) assert.ok(AMB[m[1]], m[1]);
  const loops = src('js/audio.js');
  for (const c of CHAPTERS) for (const b of walk(c.beats)) {
    if (b.k === 'fx' && !['blackout', 'whiteout', 'arms'].includes(b.args[0])) assert.ok(SFX[b.args[0]], b.args[0]);
    if (b.k === 'music' && b.args[0] !== 'none') { assert.ok(loops.includes(`${b.args[0]}: L(`), b.args[0]); assert.ok(existsSync(new URL(`assets/m_${b.args[0]}.mp3`, root))); }
  }
  for (const P of Object.values(PUZZLES)) for (const d of P.stages) for (const s of d.steps || []) if (s.fx) assert.ok(SFX[s.fx], s.fx);
  for (const m of src('js/play/scan.js').match(/this\.amb = \{([^}]*)\}/)[1].matchAll(/'([a-z]+)'/g)) assert.ok(AMB[m[1]], m[1]);
  for (const m of src('js/play/game.js').match(/const MUSIC = \{([^}]*)\}/)[1].matchAll(/'([a-z]+)'/g)) assert.ok(loops.includes(`${m[1]}: L(`), m[1]);
  assert.ok(existsSync(new URL('assets/m_victory.mp3', root)));
});

test('assets stay within budget', () => {
  const size = d => readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? size(new URL(e.name + '/', d)) : statSync(new URL(e.name, d)).size), 0);
  assert.ok(size(root) < 120e6);
});
