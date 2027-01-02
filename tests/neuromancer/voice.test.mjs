// Every line has a voice, and the story keeps time with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CHAPTERS } from '../../games/neuromancer/js/story/index.js';
import { parse, walk } from '../../games/neuromancer/core/script.js';
import { Game } from '../../games/neuromancer/core/game.js';
import { Course, COURSES, coursePilot } from '../../games/neuromancer/core/course.js';
import { T } from '../../games/neuromancer/core/tuning.js';
import { voiceKey, spokenSteps, parseVoicePack, streamVoicePack, paceLines, holdFor, mouthTrack, mouthAt } from '../../games/neuromancer/core/voice.js';

const dir = new URL('../../games/neuromancer/assets/voice/', import.meta.url);
const pack = n => { const b = readFileSync(new URL(`${String(n).padStart(2, '0')}.bin`, dir)); return parseVoicePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const DT = 1 / 60;
const make = (body, set = {}) => { const g = new Game(parse(`# 1 | T | P\n@ garden case | Here\n${body}\n: after`)); Object.assign(g, set); g.update(DT); return g; };
const run = (g, sec, inp = {}) => { for (let i = 0; i < Math.round(sec / DT); i++) g.update(DT, inp); };

test('every spoken line in every chapter has its own clip', () => {
  assert.equal(readdirSync(dir).filter(f => f.endsWith('.bin')).length, CHAPTERS.length);
  let total = 0;
  for (const c of CHAPTERS) {
    const p = pack(c.n), keys = new Set();
    for (const s of spokenSteps(c)) {
      const k = voiceKey(s), clip = p.clips.get(k);
      assert.ok(clip, `${s.sc}: no voice for "${s.text}"`);
      keys.add(k);
      const words = s.text.split(/\s+/).length;
      assert.ok(clip.sec > 0.2 && clip.sec < 4 + words * 1.2, `${s.sc}: ${clip.sec}s for "${s.text}"`);
      if (words > 6) assert.ok(clip.sec > words * 0.15, `${s.sc}: only ${clip.sec}s for "${s.text}"`);
      const b = new Uint8Array(p.bytes(k));
      assert.ok(b.length === clip.len && b[0] === 0xff && (b[1] & 0xe0) === 0xe0, `${s.sc}: clip is not MP3`);
      total += clip.sec;
    }
    assert.equal(p.clips.size, keys.size, `chapter ${c.n} carries unused clips`);
  }
  assert.ok(total > 40 * 60, `${Math.round(total / 60)} minutes of speech`);
});

test('the recording script covers every clip with a known voice', () => {
  const read = f => readFileSync(new URL(`./voice/${f}`, import.meta.url), 'utf8');
  const cast = JSON.parse(read('cast.json')), rows = read('script.jsonl').trim().split('\n').map(l => JSON.parse(l));
  const want = CHAPTERS.flatMap(c => [...new Set(spokenSteps(c).map(voiceKey))].map(k => `${c.n}/${k}`));
  assert.deepEqual(rows.map(r => `${r.ch}/${r.key}`).sort(), want.sort());
  for (const r of rows) for (const p of r.parts) assert.ok(cast.voices[p.voice] && p.prompt, `${r.sc}: ${p.id}`);
});

test('voice keys tell speakers, kinds and repeats apart', () => {
  const [c] = parse('# 1 | T\n@ garden case\ncase: Go.\nmolly: Go.\ncase: Go.\n~ Go | Go.\n? Go.\n- a\n- b\n.');
  const keys = spokenSteps(c).map(voiceKey);
  assert.equal(new Set(keys).size, 5);
  assert.equal(voiceKey(c.scenes[0].steps[2]), keys[2]);
  assert.equal(voiceKey({ title: 'Go', text: 'Go.' }), keys[3]);
  assert.throws(() => parseVoicePack(new ArrayBuffer(16)));
});

test('lines can be heard while the rest of their pack is still arriving', async () => {
  const b = new Uint8Array(readFileSync(new URL('13.bin', dir))), s = streamVoicePack();
  assert.equal(s.push(b.subarray(0, 5)), null);
  const p = s.push(b.subarray(5, 20000)); assert.ok(p && !s.complete);
  const keys = [...p.clips.keys()], first = keys[0], second = keys[1], last = keys.at(-1);
  const at = k => p.clips.get(k).at + p.clips.get(k).len;
  const a = p.when(first), z = p.when(last); assert.equal(p.bytes(last), undefined);
  s.push(b.subarray(20000, Math.max(20000, at(second))));
  assert.deepEqual(new Uint8Array(await a), b.subarray(p.clips.get(first).at, at(first)));
  s.end(); assert.equal(await z, undefined, 'a broken download gives up on what never came');
  const w = streamVoicePack(); for (let i = 0; i < b.length; i += 7000) w.push(b.subarray(i, i + 7000));
  assert.ok(w.complete); assert.equal(w.end().bytes(last).byteLength, p.clips.get(last).len);
  assert.throws(() => streamVoicePack().push(new Uint8Array(16)));
});

test('a voiced line holds for its clip and a breath, then moves on', () => {
  const g = make(': One.\n: Two.');
  run(g, 10, { auto: true, voiced: Infinity }); assert.equal(g.line.text, 'One.', 'waits while the clip loads');
  const h = make(': One.\n: Two.');
  run(h, 3 + T.voiceGapSec - 0.1, { auto: true, voiced: 3 }); assert.equal(h.line.text, 'One.');
  run(h, 0.2, { auto: true, voiced: 3 }); assert.equal(h.line.text, 'Two.');
  run(h, 0.2); h.update(DT, { press: true, voiced: Infinity }); assert.equal(h.line.text, 'after', 'a press skips at once');
  assert.equal(holdFor({ text: 'x' }, 0.1), T.voiceMinSec);
  assert.ok(holdFor({ text: 'x'.repeat(44) }) > T.autoDelaySec);
});

test('archive notes are read in place when voiced, and filed either way', () => {
  const quiet = make('~ Lore | Something.\n: Next.');
  assert.equal(quiet.line.text, 'Next.'); assert.equal(quiet.notes.length, 1);
  const g = make('~ Lore | Something.\n: Next.\n~ More | Else.', { readNotes: true });
  assert.ok(g.line.note && g.line.title === 'Lore'); assert.equal(voiceKey(g.line), voiceKey(g.notes[0]));
  g.skipTalk(); g.update(DT);
  assert.equal(g.notes.length, 2, 'skipped notes are still filed');
});

test('lines on a course are spaced to be heard one after another', () => {
  const { total, at } = paceLines([4, 0, 5, 3], 20);
  assert.equal(total, 20);
  assert.ok((at[2] - at[0]) * total >= 4 && (at[3] - at[2]) * total >= 5);
  const long = paceLines([10, 10, 10], 20);
  assert.ok(long.total > 20 && long.total <= 20 * T.voiceRunStretch + 1e-9);
  assert.ok(at.every((f, i) => f >= 0 && f < 1 && (!i || f >= at[i - 1])));
});

test('each course leaves room for its recorded dialogue', () => {
  for (const c of CHAPTERS) {
    const p = pack(c.n);
    for (const sc of c.scenes) walk(sc.steps, st => {
      if (st.t !== 'run') return;
      const sec = l => p.clips.get(voiceKey(l))?.sec || 0;
      const k = new Course(st.course, { seed: c.n, lines: st.lines, voiced: sec });
      let t = 0, free = 0;
      while (!k.done && !k.failed && t < 200) {
        k.step(1 / 30, { ...coursePilot(k), owed: free - t }); t += 1 / 30;
        for (const e of k.events.splice(0)) if (e.type === 'line' && e.line.t === 'say') free = Math.max(free, t) + sec(e.line) + T.voiceRunGapSec * 0.6;
      }
      assert.ok(k.done, `${st.course} finishes at its voiced pace`);
      assert.ok(free - t < 2, `${sc.id} ${st.course}: ${(free - t).toFixed(1)}s of speech spills past the end`);
      assert.ok(COURSES[st.course]);
    });
  }
});

test('speech the flight outran is heard afterwards', () => {
  const g = make('run dream\n: Queued.\n: Late.\nend', { voiced: () => 2, unheard: () => [{ who: '', text: 'Queued.' }] });
  g.course.lines.shift(); g.course.s = g.course.len; run(g, 0.1);
  assert.equal(g.mode, 'say'); assert.equal(g.line.text, 'Queued.');
  assert.ok(!g.events.some(e => e.e?.type === 'line'), 'lines reached on the last step are not queued for a finished flight');
  run(g, 0.2); g.update(DT, { press: true }); assert.equal(g.line.text, 'Late.');
});

test('a flight eases off for unfinished speech, within a limit', () => {
  const fly = owed => { const k = new Course('dream'); k.s = k.len - 60; let t = 0; while (!k.done && t < 60) { k.step(DT, { owed: owed(t) }); t += DT; } return t; };
  const plain = fly(() => 0), held = fly(t => 4 - t), endless = fly(() => 100);
  assert.ok(held > plain + 1.5, `${held} vs ${plain}`);
  assert.ok(endless < T.voiceRunHoldSec + plain + 1);
});

test('mouths open with the voice and close in silence', () => {
  const rate = 24000, pcm = new Float32Array(rate);
  for (let i = rate / 4; i < rate / 2; i++) pcm[i] = 0.5 * Math.sin(2 * Math.PI * 300 * i / rate);
  for (let i = rate * 0.75; i < rate; i++) pcm[i] = 0.5 * Math.sin(2 * Math.PI * 6000 * i / rate);
  const m = mouthTrack(pcm, rate);
  assert.equal(mouthAt(m, 0.1).open, 0);
  assert.ok(mouthAt(m, 0.35).open > 0.8);
  assert.ok(mouthAt(m, 0.85).wide > mouthAt(m, 0.35).wide && mouthAt(m, 0.85).open < mouthAt(m, 0.35).open, 'hissing keeps the teeth closer');
  assert.equal(mouthAt(m, 5).open, 0); assert.equal(mouthAt(m, -1).open, 0); assert.equal(mouthAt(null, 0).open, 0);
  assert.ok(mouthTrack(new Float32Array(0), rate).open.every(Number.isFinite));
  assert.ok(mouthTrack(new Float32Array(rate), rate).open.every(v => v === 0));
});
