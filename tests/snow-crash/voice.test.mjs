import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import * as C from '../../games/snow-crash/core/campaign.js';
import { Narration, AFTER, chapterClips, beatClips, speechIn } from '../../games/snow-crash/core/voice.js';
import { emptyInput } from '../../games/snow-crash/core/sim.js';
import { Bot } from '../../games/snow-crash/core/bot.js';
import { T } from '../../games/snow-crash/core/tuning.js';

const H = 1 / 60;
const all = C.CHAPTERS.flatMap(c => c.beats.map((b, i) => ({ c, b, i })));
const find = f => all.find(({ b, c, i }) => f(b, `${c.n}.${i}`));
function open({ c, i }, o = {}, g0 = {}) {
  const g = C.startBeat(c.n, i, { god: true, auto: true, ...g0 });
  return [g, new Narration(g, beatClips(c.n, i), o)];
}
// Runs sim and narration together and collects what was spoken.
function run(g, N, s, I = () => emptyInput(), until = () => false) {
  const said = [];
  for (let k = 0; k < s * 60 && !until(); k++) {
    const inp = I(k);
    g.update(H, N.coda ? emptyInput() : inp);
    for (const e of g.events.splice(0)) N.handle(e);
    N.update(H, N.coda ? inp : undefined);
    if (g.done && g.state === 'won') N.linger();
    for (const e of N.events.splice(0)) if (e.type === 'speak') said.push({ i: e.line.i, t: N.clock, dur: e.dur, coda: e.coda });
  }
  return said;
}
const press = k => ({ ...emptyInput(), [k]: true, ['p' + k]: true });

test('every line of the story has a recording in its chapter pack', () => {
  let total = 0;
  for (const c of C.CHAPTERS) {
    const V = chapterClips(c.n); assert.ok(V, `chapter ${c.n}`);
    const f = new URL(`../../games/snow-crash/assets/voice/${String(c.n).padStart(2, '0')}.bin`, import.meta.url);
    assert.equal(statSync(f).size, V.size, `chapter ${c.n} pack`);
    assert.equal(readFileSync(f)[0], 0xff, 'MP3 frame');
    assert.equal(V.beats.length, c.beats.length);
    c.beats.forEach((b, i) => {
      assert.equal(V.beats[i].length, b.lines.length, `${c.n}.${i}`);
      b.lines.forEach(([, , text], j) => {
        const k = V.beats[i][j];
        if (!/[a-z]/i.test(text)) return assert.equal(k, null);
        assert.ok(k && k.len > 500, `${c.n}.${i}.${j} is silent`);
        const rate = text.length / k.dur;
        assert.ok(k.dur > 0.2 && (text.length < 25 ? k.dur < 6 : rate > 5 && rate < 32), `${c.n}.${i}.${j} lasts ${k.dur}s: ${text}`);
        total += k.dur;
      });
    });
  }
  assert.ok(total > 3600);
  for (const [id, n] of Object.entries(AFTER)) { const [ch, b] = id.split('.').map(Number); assert.ok(n < C.chapter(ch).beats[b].lines.length, id); }
});

test('every line has a direction', () => {
  const d = new Set(readFileSync(new URL('./voice/direction.txt', import.meta.url), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => l.split(' ')[0]));
  for (const { c, b, i } of all) b.lines.forEach((_, j) => assert.ok(d.has(`${c.n}.${i}.${j}`), `${c.n}.${i}.${j}`));
});

test('conversations wait for the spoken line, then move on', () => {
  const [g, N] = open(find(b => b.mode === 'talk' && b.lines.length > 3));
  const said = run(g, N, 60, undefined, () => g.i >= 2);
  assert.deepEqual(said.map(s => s.i), [0, 1, 2]);
  const gap = said[1].t - said[0].t;
  assert.ok(gap >= said[0].dur + T.voiceGapSameS && gap < said[0].dur + 1.2, `gap ${gap}`);
  // a press cuts in at once
  run(g, N, 0.3); assert.deepEqual(run(g, N, 0.05, k => (k ? emptyInput() : press('a'))).map(s => s.i), [3]);
});

test('the timeline holds while audio is still sounding, but not forever', () => {
  const [g, N] = open(find(b => b.mode === 'talk'));
  for (const e of g.events.splice(0)) N.handle(e);
  N.update(N.dur - 0.01); N.update(0.5, undefined, true); assert.ok(N.speaking);
  N.update(T.voiceStallS + 0.1, undefined, true); N.update(2, undefined, true); assert.ok(N.ready);
});

test('action lines play in order without overlapping', () => {
  const [g, N] = open(find(b => b.mode === 'drive' && b.lines.length > 6));
  const bot = new Bot();
  const said = run(g, N, 200, () => bot.read(g, H), () => N.over);
  assert.equal(g.state, 'won');
  assert.deepEqual(said.map(s => s.i), g.lines.map((_, i) => i));
  assert.ok(Math.abs(said[0].t - T.voiceLeadS) < 0.1);
  for (let k = 1; k < said.length; k++) assert.ok(said[k].t >= said[k - 1].t + said[k - 1].dur, 'overlap');
});

test('lines left after the action are spoken, can be skipped, and ignore mashing', () => {
  const x = find(b => b.mode === 'explore' && b.lines.length > 8);
  let [g, N] = open(x);
  run(g, N, 2); g.win();
  run(g, N, 5, undefined, () => N.coda); assert.ok(N.coda);
  const i = N.cur.i;
  run(g, N, T.codaGraceS - 0.1, () => press('a')); assert.equal(N.cur.i, i, 'grace period');
  run(g, N, 0.2); run(g, N, 0.05, k => (k ? emptyInput() : press('a'))); assert.equal(N.cur.i, i + 1);
  run(g, N, T.skipHoldS + 0.1, () => ({ ...emptyInput(), c: true })); assert.ok(N.over && !N.linger());

  [g, N] = open(x, { after: false });
  run(g, N, 2); g.win(); run(g, N, T.endDelayS + T.voiceTailS + 1, undefined, () => N.over);
  assert.ok(N.over && !N.coda);
});

test('closing lines wait for the win', () => {
  const [g, N] = open(find((b, id) => id === '61.1'));
  assert.deepEqual(run(g, N, 30).map(s => s.i), [0]);
  g.win();
  const rest = run(g, N, 120, undefined, () => N.over);
  assert.equal(rest.length, g.lines.length - 1); assert.ok(rest.every(s => s.coda));
});

test('a retry does not repeat what was heard, and failing silences the voice', () => {
  const x = find(b => b.mode === 'duel' && b.lines.length > 5), heard = new Set();
  let [g, N] = open(x, { heard });
  run(g, N, 40, undefined, () => heard.size === 1 && N.speaking);
  g.lose('x'); run(g, N, 0.1); assert.equal(N.cur, null);
  [g, N] = open(x, { heard });
  assert.equal(run(g, N, 2)[0].i, 1);
});

test('rides make room for their dialogue and Raven hears the whole story', () => {
  const x = find((b, id) => id === '36.0');
  const g = C.startBeat(x.c.n, x.i), plain = C.startBeat(x.c.n, x.i, { speech: 0 });
  assert.ok(speechIn(x.c.n, x.i) > 40 && g.len > plain.len && g.len <= plain.len * T.voiceRideStretch + 1);
  const [r, N] = open(find(b => b.p.joust));
  const bot = new Bot(); run(r, N, 200, () => bot.read(r, H), () => r.over);
  assert.equal(r.state, 'won'); assert.ok(N.i >= r.lines.length - 2, `only ${N.i} lines told`);
});

test('a cleared place stays open to wander while its story plays on', () => {
  const x = find((b, id) => id === '5.0');
  const arrive = o => { const [g, N] = open(x, o); run(g, N, 2); g.me.x = g.exit.x; g.me.z = g.exit.z; g.marks.forEach(m => { m.got = true; }); run(g, N, 0.1); return [g, N]; };
  let [g, N] = arrive();
  assert.ok(g.roam && !g.over && g.progress === 1 && g.target() === null);
  assert.deepEqual(g.verbs(), ['Next line', '', 'Hold to move on']);
  run(g, N, 0.1, () => press('c')); assert.ok(!g.over, 'grace period');
  const z = g.me.z; run(g, N, T.codaGraceS, () => ({ ...emptyInput(), y: -1 })); assert.ok(Math.abs(g.me.z - z) > 1, 'can still walk');
  run(g, N, 10, undefined, () => N.speaking && N.t > 0.3); const i = N.cur.i;
  assert.equal(run(g, N, 0.1, k => (k ? emptyInput() : press('a')))[0].i, i + 1);
  run(g, N, 0.1, k => (k ? emptyInput() : press('c'))); run(g, N, 0.1); assert.ok(!g.over, 'a tap does not leave');
  run(g, N, T.skipHoldS + 0.1, () => ({ ...emptyInput(), c: true })); assert.equal(g.state, 'won');
  run(g, N, 5, undefined, () => g.done); assert.ok(!N.linger());

  [g, N] = arrive();
  const rest = run(g, N, 300, undefined, () => g.over);
  assert.equal(g.state, 'won'); assert.equal(rest.at(-1).i, g.lines.length - 1);

  [g] = arrive({ after: false }); assert.ok(!g.roam && g.state === 'won');
});
