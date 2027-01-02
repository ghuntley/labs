import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { T, FEEL } from '../../games/player-of-games/core/tuning.js';
import { Buffer, Guard, Clock, Undo, revealed, autoDelay, closeSize, closeAxis } from '../../games/player-of-games/core/feel.js';
import { lineKey, chapterLines, tableLines, spokenChoice, envelope, IN_PLAY } from '../../games/player-of-games/core/voice.js';
import { VOICES } from '../../games/player-of-games/js/voice-index.js';
import { CHAPTERS, PEOPLE } from '../../games/player-of-games/js/story/index.js';
import { SFX, AMB } from '../../games/player-of-games/js/synth.js';

const root = new URL('../../games/player-of-games/', import.meta.url);

test('a buffered press survives inside its window and dies outside it', () => {
  for (const fps of [30, 60, 144]) {
    const b = new Buffer(0.5); b.push('a'); b.push('b');
    for (let t = 0; t < 0.4; t += 1 / fps) b.tick(1 / fps);
    assert.equal(b.take(), 'b'); assert.equal(b.take(), null);
    b.push('c'); for (let t = 0; t < 0.6; t += 1 / fps) b.tick(1 / fps);
    assert.equal(b.take(), null);
    b.push('d'); b.clear(); assert.equal(b.take(), null);
  }
});

test('the line guard refuses a double press', () => {
  const g = new Guard(); assert.ok(g.open); g.reset(); g.tick(T.lineGuardS * 0.8); assert.ok(!g.open); g.tick(T.lineGuardS * 0.3); assert.ok(g.open);
});

test('text reveal and auto-advance', () => {
  assert.equal(revealed(100, 0), 0); assert.equal(revealed(100, 1), T.charsPerS); assert.equal(revealed(100, 60), 100); assert.equal(revealed(100, 0, 0), 100);
  assert.ok(autoDelay(200) > autoDelay(20));
  // subtitles finish well before the voice does
  assert.ok(T.charsPerS * 0.6 > 20);
});

test('the clock waits in game time and releases on teardown', async () => {
  const c = new Clock(); let hit = null; c.wait(1).then(v => { hit = v; });
  c.tick(0.9); await null; assert.equal(hit, null); c.tick(0.2); await null; assert.equal(hit, true);
  const p = c.wait(5); c.kill(); assert.equal(await p, false); assert.equal(await c.wait(1), false);
});

test('undo is limited and can be switched off', () => {
  const u = new Undo(1); u.push(1); u.push(2); assert.equal(u.pop(), 2); assert.equal(u.pop(), null);
  FEEL.undo = false; const v = new Undo(3); v.push(1); assert.equal(v.can, false); FEEL.undo = true;
});

test('a close view enlarges small hexes and keeps the character in sight', () => {
  const px = (size, h) => 2 / (2 * size) * h;
  assert.equal(closeSize(10, 2, 800), 10);
  const s = closeSize(25, 2, 800); assert.ok(s < 25 && s >= 25 / T.tacCloseMax - 1e-9 && px(s, 800) > px(25, 800));
  for (const at of [-12, -5, 0, 7, 12]) for (const to of [-12, 0, 12]) {
    const f = closeAxis(at, to, 8, 13); assert.ok(Math.abs(f) <= 5 && Math.abs(at - f) <= 8, `${at} ${to} ${f}`);
  }
  assert.equal(closeAxis(3, 9, 20, 13), 0);
});

test('every voiced line has a recording in its chapter pack', () => {
  const seen = new Set();
  const check = (id, lines) => {
    const idx = VOICES[id], file = readFileSync(new URL(`assets/voice/${id}.bin`, root));
    assert.ok(idx, id); assert.ok(file.length < 2.5e6, `${id} pack is ${file.length} bytes`);
    assert.equal(Object.keys(idx).length, lines.length, id);
    for (const [who, text] of lines) {
      assert.ok(who === 'read' || who === 'table' || PEOPLE[who], `${who}: ${text}`);
      const k = lineKey(who, text); assert.ok(!seen.has(k), text); seen.add(k);
      const e = idx[k]; assert.ok(e, `${id} ${who}: ${text}`);
      const [off, len, ms] = e; assert.ok(off + len <= file.length && len > 500);
      assert.equal(file[off], 0xff); assert.equal(file[off + 1] & 0xe0, 0xe0);
      const rate = text.length / (ms / 1000); assert.ok(ms > 250 && ms < 32000 && (text.length < 30 || (rate > 5 && rate < 28)), `${text} ${ms}ms`);
    }
  };
  for (const c of CHAPTERS) { const { lines, asks } = chapterLines(c); check(c.id, [...lines, ...asks]); }
  check('table', tableLines());
  assert.equal(readdirSync(new URL('assets/voice/', root)).length, CHAPTERS.length + 1);
  assert.ok(Object.values(IN_PLAY).every(w => PEOPLE[w]));
});

test('every line carries a delivery direction', () => {
  const dir = new Map(readFileSync(new URL('./voice/direction.txt', import.meta.url), 'utf8').split('\n').filter(l => l.trim() && l[0] !== '#').map(l => { const [a, head, ...d] = l.split(' | '); return [a.split(' ')[0], { head, d: d.join(' | ') }]; }));
  const moods = readFileSync(new URL('./voice/moods.py', import.meta.url), 'utf8');
  for (const l of readFileSync(new URL('./voice/direction.txt', import.meta.url), 'utf8').split('\n')) if (l.trim() && l[0] !== '#') assert.ok(moods.includes(`'${l.split(' ')[1]}':`), l);
  const lines = [...CHAPTERS.flatMap(c => chapterLines(c).lines), ...CHAPTERS.flatMap(c => chapterLines(c).asks), ...tableLines()];
  assert.equal(dir.size, lines.length);
  for (const [who, text] of lines) { const d = dir.get(lineKey(who, text)); assert.ok(d, text); assert.ok(text.startsWith(d.head) && d.d.length > 3, text); }
});

test('quoted answers are spoken once', () => {
  assert.equal(spokenChoice({ text: '"Why?"', then: [] }), 'Why?');
  assert.equal(spokenChoice({ text: '"Why?"', then: [{ k: 'say', who: 'gurgeh' }] }), null);
  assert.equal(spokenChoice({ text: 'Leave', then: [] }), null);
  assert.equal(lineKey('', 'x'), lineKey('read', 'x'));
});

test('the lip-sync envelope follows loudness', () => {
  const pcm = new Float32Array(3000); pcm.fill(0.5, 1000, 2000);
  const e = envelope(pcm, 3000, 30); assert.equal(e.length, 30); assert.equal(e[5], 0); assert.equal(e[15], 1);
});

test('every sound the game asks for exists', () => {
  for (const [k, f] of Object.entries({ ...SFX, ...AMB })) { const a = f(); assert.ok(a.length > 100 && a.every(Number.isFinite), k); }
  const files = ['js/director.js', 'js/main.js', 'js/modes.js', 'js/panels.js', 'js/ui.js', 'js/play/azad.js', 'js/play/tactics.js', 'js/play/lesser.js', 'js/play/session.js'];
  for (const f of files) for (const m of readFileSync(new URL(f, root), 'utf8').matchAll(/(?:sfx|snd|sound\.play|play)\('([a-z]+)'|snd: '([a-z]+)'/g)) { const n = m[1] || m[2]; if (n !== 'none') assert.ok(SFX[n], `${f}: ${n}`); }
  for (const m of readFileSync(new URL('core/campaign.js', root), 'utf8').matchAll(/sound: '([a-z]+)'/g)) assert.ok(SFX[m[1]], m[1]);
});

test('assets stay within budget', () => {
  const size = d => readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? size(new URL(e.name + '/', d)) : statSync(new URL(e.name, d)).size), 0);
  assert.ok(size(root) < 45e6);
});
