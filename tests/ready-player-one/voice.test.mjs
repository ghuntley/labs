import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { script, voiceKey, promptLine, optionLine, askLine } from '../../games/ready-player-one/core/script.js';
import { STORY } from '../../games/ready-player-one/core/story.js';
import { Game, saveAt } from '../../games/ready-player-one/core/game.js';
import { VOICES } from '../../games/ready-player-one/js/voice-index.js';
import { find, packOf, faceAt, mouth } from '../../games/ready-player-one/js/voice.js';

const S = script();
const all = Object.values(S).flat();

test('every spoken line has a recording', () => {
  const missing = all.filter(l => !find(l)).map(l => `${l.who}: ${l.text}`);
  assert.deepEqual(missing, []);
  for (const q of STORY) assert.ok(VOICES[packOf(q.n)], `chapter ${q.n} has a pack`);
  assert.ok(VOICES.world);
});

test('voice packs are complete and their clips do not overlap', () => {
  const dir = new URL('../../games/ready-player-one/assets/voice/', import.meta.url);
  assert.deepEqual(readdirSync(dir).sort(), Object.keys(VOICES).map(p => p + '.mp3').sort());
  const keys = new Set(all.map(l => l.key));
  for (const [p, idx] of Object.entries(VOICES)) {
    const ms = statSync(new URL(p + '.mp3', dir)).size / 5; // 40 kbit/s
    let end = 0;
    for (const [k, [at, len]] of Object.entries(idx).sort((a, b) => a[1][0] - b[1][0])) {
      assert.ok(keys.has(k), `${p}/${k} is unused`);
      assert.ok(at >= end - 1 && len > 150, `${p}/${k}`);
      end = at + len;
    }
    assert.ok(end <= ms + 500, `${p} is truncated`);
  }
});

test('every story line has a direction', () => {
  const dir = readFileSync(new URL('./voice/direction.txt', import.meta.url), 'utf8').split('\n').filter(l => l.includes(' | ') && !l.startsWith('#')).map(l => l.split(' | '));
  const known = new Set([...readFileSync(new URL('./voice/delivery.py', import.meta.url), 'utf8').matchAll(/^\s+'(\w+)':\s+R\(/gm)].map(m => m[1]));
  for (const [d, pre, note] of dir) {
    for (const x of d.split('>')) assert.ok(known.has(x), `${x} in "${pre}"`);
    if (note) assert.equal(note.split(' / ').length, d.split('>').length, pre);
    assert.ok(all.some(l => l.text.startsWith(pre)), `no line starts with "${pre}"`);
  }
  for (const l of all) assert.ok(dir.some(([, pre]) => l.text.startsWith(pre)), `undirected: ${l.text}`);
});

test('lines the game actually speaks resolve to recordings', () => {
  for (const q of STORY) q.steps.forEach((s, i) => {
    if (s.k === 'quiz') s.qs.forEach((_, j) => assert.ok(find(askLine(s, j))));
    if (s.k !== 'choose') return;
    assert.ok(find(promptLine(s)));
    s.opts.forEach((o, j) => {
      const d = saveAt(q.n); d.st = i;
      const g = new Game(d, { seed: 1, crowd: 0 }); g.start();
      for (let n = 0; n < 20 && g.modal?.k !== 'choose'; n++) { if (g.modal?.k === 'talk') g.advance(true); else g.step(0.5, {}); }
      assert.equal(g.modal?.k, 'choose', `chapter ${q.n} step ${i}`);
      g.choose(j);
      if (optionLine(s, o)) assert.equal(voiceKey(g.modal.lines[0].who, g.modal.lines[0].text), voiceKey(optionLine(s, o).who, optionLine(s, o).text));
      for (const l of g.modal?.lines || []) assert.ok(find(l), l.text);
    });
  });
});

test('faces follow the recording', () => {
  const rig = readFileSync(new URL('../../games/ready-player-one/js/gfx/rig.js', import.meta.url), 'utf8');
  const moods = new Set([.../MOODS = \{([\s\S]*?)\};/.exec(rig)[1].matchAll(/(\w+):/g)].map(m => m[1]));
  let worn = 0, turns = 0;
  for (const l of all) {
    const f = find(l);
    for (const m of [f.face, f.then]) if (m) assert.ok(moods.has(m), m);
    if (f.face) worn++;
    if (f.turn) { turns++; assert.ok(f.turn < f.dur); assert.equal(faceAt(f, f.turn + 0.01), f.then); }
  }
  assert.ok(worn > all.length * 0.7 && turns > 10);
  const tone = hz => mouth(Float32Array.from({ length: 24000 }, (_, i) => 0.2 * Math.sin(2 * Math.PI * hz * i / 24000)), 24000, 0.1, { tone: 0 });
  assert.ok(tone(300).level > 0.5 && tone(300).tone < 0 && tone(2500).tone > 0);
  assert.equal(mouth(new Float32Array(24000), 24000, 0.1, {}).level, 0);
});
