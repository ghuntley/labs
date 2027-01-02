import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { T } from '../../games/children-of-men/js/core/tuning.js';
import { Director, autopilot, parseLine, answerLine, replyLines } from '../../games/children-of-men/js/core/director.js';
import * as sim from '../../games/children-of-men/js/core/sim.js';
import { World } from '../../games/children-of-men/js/core/world.js';
import { LAYOUT } from '../../games/children-of-men/js/core/layout.js';
import { MOODS } from '../../games/children-of-men/js/core/moods.js';
import { chapterLines, eachLine, roleOf, choiceLine } from '../../games/children-of-men/js/core/script.js';
import * as dsl from '../../games/children-of-men/js/story/dsl.js';
import * as C from '../../games/children-of-men/js/campaign.js';
import { LOOKS, INSIDE } from '../../games/children-of-men/js/gfx/looks.js';
import { TRACKS } from '../../games/children-of-men/js/tracks.js';
import { cuesFor } from '../../games/children-of-men/js/audio.js';
import { notes } from './voice/lines.mjs';

const { CHAPTERS } = C;
const G = new URL('../../games/children-of-men/', import.meta.url);
const src = f => readFileSync(new URL(f, G), 'utf8');
const has = f => existsSync(new URL('assets/' + f, G));
function header(f) { let b = readFileSync(new URL('assets/' + f, G)); if (b[0] === 0x1f) b = gunzipSync(b); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4))); }
const cases = s => new Set([...s.matchAll(/case '(\w+)'/g)].map(m => m[1]));

function play(ci, { pick = 0, hooks = {}, dt = 1 / 30, lore = true } = {}) {
  const d = new Director(CHAPTERS, hooks), fails = []; d.autoLore = lore;
  const on = hooks.on; d.h = { ...hooks, on: (e, x) => { if (e === 'fail') fails.push(x); on?.(e, x, d); } };
  d.start(ci); let t = 0;
  while (d.mode !== 'end' && t < 2000) {
    if (d.dlg?.kind === 'choose' && pick) { d.pick(Math.min(pick, d.dlg.opts.length - 1)); continue; }
    d.update(dt, autopilot(d, dt)); t += dt;
  }
  return { d, t, fails };
}

test('all 33 chapters play through to the end without failing', () => {
  assert.equal(CHAPTERS.length, 33);
  CHAPTERS.forEach((c, i) => {
    assert.equal(c.n, i + 1);
    const { d, fails } = play(i);
    assert.equal(d.mode, 'end', `chapter ${c.n} stuck at ${d.si}.${d.idx}`); assert.deepEqual(fails, [], `chapter ${c.n}`);
    assert.ok(d.chScore >= T.scoreChapter && d.chScore < C.LIMITS.best);
  });
});

test('other choices and voiced pacing also reach the end', () => {
  CHAPTERS.forEach((c, i) => {
    if (c.scenes.some(s => s.steps.some(st => st.k === 'choose'))) assert.equal(play(i, { pick: 2, lore: false, dt: 1 / 20 }).d.mode, 'end', `chapter ${c.n}`);
  });
  const heard = new Set();
  const { d } = play(8, { hooks: { dur: (l, sc) => { heard.add(l.text); return 1 + l.text.length / 40; } } });
  assert.equal(d.mode, 'end');
  for (const l of chapterLines(CHAPTERS[8])) if (l.ctx === 'drive') assert.ok(heard.has(l.text), 'lines spoken on the road are all heard');
});

test('every scene refers to things that exist', () => {
  const props = header('props.bin'), clips = header('anims.bin').clips, actor = src('js/gfx/actor.js'), audio = src('js/audio.js');
  const table = n => Object.fromEntries([...new RegExp(`const ${n} = \\{([^}]*)\\}`).exec(actor)[1].matchAll(/(\w+): '(\w+)'/g)].map(m => [m[1], m[2]]));
  const alias = table('ALIAS'), fall = table('FALLBACK'), poses = new Set([...actor.matchAll(/^  (\w+): \{ base/gm)].map(m => m[1]));
  const anim = a => !a || poses.has(a) || clips[a] || clips['m_' + a] || clips['f_' + a] || clips[alias[a]] || clips['m_' + fall[a]] || clips['f_' + fall[a]];
  const prop = p => !p || props.props[p] || (p.endsWith('_s') && props.cars[p.slice(0, -2)]);
  const sounds = cases(audio.slice(0, audio.indexOf('export function cuesFor'))), bursts = cases(src('js/gfx/fx.js'));
  const ambs = new Set([...audio.slice(audio.indexOf('const AMB'), audio.indexOf('export class Sound')).matchAll(/(\w+): \[/g)].map(m => m[1]));
  const miss = new Set(), need = (ok, what) => { if (!ok) miss.add(what); };
  const music = m => need(!m || m === 'none' || (TRACKS[m] && has(`music/${m}.mp3`)), 'music ' + m);
  const mood = m => need(!m || MOODS[m], 'mood ' + m);
  for (const { sc, ch } of C.SCENES) {
    const at = `ch${ch.n}/${sc.set} `;
    need(LAYOUT[sc.set] && has(`sets/${sc.set}.bin`), at + 'set'); need(LOOKS[sc.look], 'look ' + sc.look); need(!sc.inside || INSIDE[sc.inside], 'inside ' + sc.inside);
    need(!sc.amb || ambs.has(sc.amb), 'amb ' + sc.amb); music(sc.music);
    const model = m => need(has(`cast/${m}.bin`), 'model ' + m), A = a => need(anim(a), 'anim ' + a), P = p => need(prop(p), 'prop ' + p);
    if (Array.isArray(sc.me)) { model(sc.me[0]); A(sc.me[2]); }
    P(sc.hold); A(sc.gait);
    for (const c of Object.values(sc.cast)) { model(c.model); A(c.anim); P(c.hold); mood(c.mood); }
    for (const p of Object.values(sc.props || {})) P(p[0]);
    for (const st of sc.steps) {
      need(!st.sfx || sounds.has(st.sfx), 'sfx ' + st.sfx); need(!st.burst || bursts.has(st.burst[0]), 'burst ' + st.burst?.[0]);
      need(!st.look || LOOKS[st.look], 'look ' + st.look); music(st.music); A(st.then); A(st.gait); A(st.stroke); P(st.prop); P([].concat(st.grip)[0]);
      if (st.k === 'drive') need(props.cars[st.car || 'rover'], 'car ' + st.car);
      if (typeof st.anim === 'string') A(st.anim); else Object.values(st.anim || {}).forEach(A);
      Object.values(st.hold || {}).forEach(P); Object.values(st.model || {}).forEach(model); Object.values(st.mood || {}).forEach(mood);
      for (const [m, , a, o] of Object.values(st.cast || {})) { model(m); A(a); P(o?.hold); }
      for (const p of Object.values(st.props || {})) P(p[0]);
      for (const g of st.guards || []) { model(g.model || 'ssp'); P(g.hold); }
      for (const it of st.items || []) P(it.prop);
      if (st.k === 'debate') for (const r of st.rounds) need(r.o.some(o => o[1] === 2), at + 'no good answer');
    }
  }
  for (const [, , a] of Object.values(MOODS)) need(anim(a), 'anim ' + a);
  for (const l of Object.values(LOOKS)) if (!l.night) need(has(`sky/${l.sky}.webp`) && has(`sky/${l.sky}_hd.webp`), 'sky ' + l.sky);
  for (const p of ['heli', 'rotor', 'revolver', 'flashlight', 'wheel']) need(prop(p), 'prop ' + p);
  assert.deepEqual([...miss], []);
});

test('every line has a direction and every speaker a name', () => {
  const dir = notes();
  const table = readFileSync(new URL('./voice/direct.py', import.meta.url), 'utf8');
  for (const m in MOODS) assert.ok(table.includes(`'${m}': M(`), m);
  let n = 0;
  for (const c of CHAPTERS) eachLine(c, (l, sc) => {
    n++; const m = dir[l.key]?.mood;
    assert.ok(dir[l.key]?.note, `no note: ${l.text}`);
    assert.ok(MOODS[m], `undirected: ${l.text}`);
    assert.ok(!/^[a-z_0-9]+[!:(]|^!/.test(l.text), l.text);
    if (l.who && l.who !== 'title') assert.ok(C.speaker(sc, l), `unnamed ${l.who} in ${c.n}`);
  });
  assert.ok(n > 1200);
  assert.deepEqual(parseLine('xan!cold(The Warden): No.'), { who: 'xan', text: 'No.', mood: 'cold', as: 'The Warden' });
  assert.deepEqual(answerLine('!wry Perhaps.'), { who: 'me', mood: 'wry', text: 'Perhaps.' });
  assert.deepEqual(replyLines('rolf!angry', '!calm Fine.\nn: He sat.'), [{ who: 'rolf', text: 'Fine.', mood: 'calm' }, { who: '', text: 'He sat.' }]);
  assert.equal(choiceLine('Walk on.'), null); assert.equal(choiceLine('"Yes."').text, 'Yes.');
  assert.equal(roleOf(dsl.scene('study', 'day', { cast: { xan: ['xanboy', 'start'] } }, []), 'xan'), 'xanboy');
});

// ---------------------------------------------------------------- feel
const open = () => new World(LAYOUT.road);
const one = (steps, o = {}) => { const d = new Director([dsl.chapter(1, 't', '', [dsl.scene('study', 'day', { me: 'start', ...o }, steps)])]); d.start(0); return d; };

test('walking is the same at 30, 60 and 144 Hz', () => {
  const w = { collide() {}, depth: () => 0, height: () => 0 };
  const run = hz => { const b = new sim.Body({ x: 0, z: 0 }); for (let i = 0; i < hz; i++) b.move(w, 0, 1, T.walkMps, 1 / hz); const z = b.z; for (let i = 0; i < hz * (T.decelSec + 0.05); i++) b.move(w, 0, 0, T.walkMps, 1 / hz); assert.ok(b.speed < 0.01); return z; };
  const [a, b, c] = [30, 60, 144].map(run);
  assert.ok(Math.abs(a - c) < 0.06 && Math.abs(b - c) < 0.03, `${a} ${b} ${c}`);
  const [x, y] = sim.shapeStick(0.1, 0.1); assert.deepEqual([x, y], [0, 0]); assert.ok(Math.abs(sim.shapeStick(1, 0)[0] - 1) < 1e-9);
});

test('a buffered press lives for its window only', () => {
  const b = new sim.Buffer(); b.press(1000);
  assert.ok(b.take(1000 + T.inputBufferMs - 1)); assert.ok(!b.take(1001), 'taken once');
  b.press(1000); assert.ok(!b.take(1000 + T.inputBufferMs + 1));
  b.press(1000); b.clear(); assert.ok(!b.take(1001));
});

test('dialogue ignores a press that arrives too soon, and moves on by itself', () => {
  const d = one([dsl.say('One.\nTwo.'), dsl.wait(9)]);
  d.update(T.dialogueMinMs / 1000 - 0.02); assert.ok(!d.advance());
  d.update(0.04); assert.ok(d.advance()); assert.equal(d.dlg.cur.text, 'Two.');
  d.auto = true; const end = d.dlg.dur + T.lineGapSec;
  d.update(end - 0.05); assert.ok(d.dlg); d.update(0.1); assert.ok(!d.dlg);
});

test('timing, holding and effort judge as tuned', () => {
  const hit = off => { const c = new sim.Timing({ n: 2 }); c.pos = c.zone + off * c.half; c.update(0, { press: true }); return c.events[0].e; };
  assert.equal(hit(0), 'perfect'); assert.equal(hit(0.95), 'hit'); assert.equal(hit(1.05), 'miss');
  const h = new sim.Hold({ n: 1 }); h.update(0.1, { held: true }); h.update(0.1, {}); assert.equal(h.hits, 0);
  while (h.v < (h.lo + h.hi) / 2) h.update(0.01, { held: true }); h.update(0.01, {}); assert.equal(h.state, 'win');
  const e = new sim.Effort({}); for (let i = 0; i < 600; i++) e.update(1 / 60, { held: true }); assert.equal(e.state, 'play');
  for (let i = 0; i < 600; i++) e.update(1 / 60, { held: true, assist: true }); assert.equal(e.state, 'win');
  const t = new sim.Timing({ misses: 1 }); t.update(0, { press: true }); assert.equal(t.state, 'lose'); t.update(0, { press: true }); assert.equal(t.misses, 1);
});

test('arguments cost composure and failure eases the next try', () => {
  const rounds = Array.from({ length: 8 }, () => ['xan', 'Well?', [['Yes', 2, ''], ['No', 0, '']]]);
  const d = one([dsl.debate('Argue', rounds, { limit: 5 }), dsl.wait(9)]);
  let guard = 0;
  while (d.mode === 'play' && guard++ < 100) { d.update(0.3); if (d.dlg?.kind === 'debate') d.pick(1); else d.advance(); }
  assert.equal(d.mode, 'fail'); assert.equal(d.fails, 1);
  d.update(1, { press: true }); assert.equal(d.mode, 'fail');
  d.retry(); assert.equal(d.mode, 'play'); assert.equal(d.ch_.composure, T.composure); assert.ok(d.ch_.limit > 5);
  d.update(0.3); d.advance(); d.assist = true; d.update(20); assert.equal(d.dlg.kind, 'debate', 'story mode has no clock');
  d.assist = false; d.update(20); assert.ok(d.ch_.last.timeout);
  assert.equal(sim.easeFor(99), T.assistMax);
  d.fail('x'); d.skip(); assert.equal(d.step.k, 'do');
});

test('patrols notice, can be drawn off, and spare the quiet', () => {
  const w = { clear: () => true, collide() {} };
  const mk = () => new sim.Stealth({ guards: [{ path: [[0, 0], [0, 100]] }] });
  const s = mk(), g = s.guards[0];
  assert.ok(s.sees(w, g, { x: 0, z: 10 }, false) > 0); assert.equal(s.sees(w, g, { x: 0, z: 10 }, true), 0); assert.equal(s.sees(w, g, { x: 0, z: -8 }, false), 0);
  for (let i = 0; i < 30; i++) s.update(1 / 60, w, { x: 0, z: 5 }, false); assert.equal(g.alert, 0, 'grace at the start');
  for (let i = 0; i < 400; i++) s.update(1 / 60, w, { x: 0, z: 5 }, false); assert.equal(s.state, 'lose');
  const q = mk(); assert.ok(q.distract(10, 0)); assert.ok(!q.distract(10, 0)); assert.equal(q.guards[0].mode, 'lure');
});

test('cover, surf, pursuit and aim', () => {
  const h = new sim.Hide({ first: 1 }); for (let i = 0; i < 600; i++) h.update(1 / 60, true); assert.equal(h.state, 'play'); assert.equal(h.count, 1);
  for (let i = 0; i < 1200; i++) h.update(1 / 60, false); assert.equal(h.state, 'lose');
  const push = held => { const s = new sim.Surf({}); let m = 0; for (let i = 0; i < 220; i++) m = Math.max(m, s.update(1 / 60, { held }, true)); return m; };
  assert.ok(push(true) < push(false) * 0.3);
  const f = new sim.Follow({ path: [[0, 0], [0, 100]] }); for (let i = 0; i < 400; i++) f.update(1 / 60, { x: 0, z: -50 }); assert.equal(f.state, 'lose');
  const e = new sim.Follow({ path: [[0, 0], [0, 100]], escort: true }); for (let i = 0; i < 400; i++) e.update(1 / 60, { x: 0, z: -50 }); assert.equal(e.s, 0);
  const a = new sim.Aim({ targets: [{ yaw: 0.3, pitch: 0, d: 10 }], ammo: 2 }); a.update(0.1, { press: true }); assert.equal(a.ammo, 1);
  a.update(0.1, { press: true }); assert.equal(a.ammo, 1, 'cooldown'); for (let i = 0; i < 300; i++) a.update(1 / 60, a.auto()); assert.equal(a.state, 'win');
  const w = open(), dr = new sim.Drive({ path: LAYOUT.road.p.road, to: 0.2, hazards: 0 }, w); for (let i = 0; i < 3000 && dr.state === 'play'; i++) dr.update(1 / 30, w, dr.auto()); assert.equal(dr.state, 'win');
});

test('what a companion finds counts, and waits for an open conversation', () => {
  const d = one([dsl.explore('Look', [['start', 'A', 'First.'], ['start', 'B', 'Second.']]), dsl.wait(9)]);
  d.use(d.items[0]); d.use(d.items[1], true);
  assert.equal(d.step.k, 'explore'); d.update(0.3); d.advance(); assert.equal(d.step.k, 'do');
  assert.deepEqual(cuesFor(d, 'use', { it: {}, remote: true }), [['use', 0.5, 1]]);
});

test('progress is kept within bounds', () => {
  let s = C.blank(); assert.ok(C.validSave(s)); assert.ok(!C.started(s));
  s = C.record(s, 0, 1200, 3); assert.ok(C.isDone(s, 0)); assert.equal(C.resumeAt(s), C.sceneIndex(1));
  for (let i = 0; i < 33; i++) s = C.record(s, i, 99999, 1);
  assert.equal(C.countDone(s), 33); assert.ok(C.validSave(s)); assert.equal(s.best, C.LIMITS.best);
  assert.ok(C.diary(0).every(x => x.lines.length)); assert.match(C.kindsOf(CHAPTERS[8]), /Drive/);
});

test('a raised prop stays above its place', () => {
  const d = one([dsl.wait(9)], { props: { cup: ['mug', [1, 2, 0.5], { y: 0.8, ry: 0.25 }] } });
  assert.deepEqual([d.props.cup.x, d.props.cup.y, d.props.cup.z, d.props.cup.ry], [1, 0.8, 2, 0.75]);
});

test('a prop replaced in one step stays, and every glide has something to move', () => {
  const d = one([dsl.fx({ drop: ['cup'], props: { cup: ['mug', [1, 2, 0]] } }), dsl.wait(9)], { props: { cup: ['mug', [0, 0, 0]] } });
  assert.equal(d.props.cup.x, 1);
  for (const { sc, ch } of C.SCENES) {
    const have = new Set(Object.keys(sc.props || {}));
    for (const st of sc.steps) {
      for (const id of st.drop || []) have.delete(id);
      for (const id in st.props || {}) have.add(id);
      if (st.glide) assert.ok(have.has(st.glide[0]), `ch${ch.n} glides missing ${st.glide[0]}`);
    }
  }
});
