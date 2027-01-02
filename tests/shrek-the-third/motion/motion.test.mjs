// The motion layer, driven without a renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { makeCast, spawn, play, finite } from '../beasts/harness.mjs';
import { CLIPS, EMOTIONS, CAST } from '../../../games/shrek-the-third/core/vocab.js';
import { HOOKS } from '../../../games/shrek-the-third/app/hooks.js';
import { C, NAMES } from '../../../games/shrek-the-third/beasts/rt/pose.js';
import { LOCO, LIB } from '../../../games/shrek-the-third/beasts/rt/clips.js';
import { guessLips } from '../../../games/shrek-the-third/audio/lips.js';
import { BANK } from '../../../games/shrek-the-third/motion/bank.js';
import { MT } from '../../../games/shrek-the-third/motion/tuning.js';
import { plan, srcTime, accent } from '../../../games/shrek-the-third/motion/act.js';
import { castOf } from '../../../games/shrek-the-third/motion/clips.js';
import { takes } from '../../../games/shrek-the-third/motion/kit.js';

const K = await makeCast(0);
const GAME = new URL('../../../games/shrek-the-third/', import.meta.url);
const without = fn => { K.motion.enable(false); try { return fn(); } finally { K.motion.enable(true); } };
const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d; };

test('the bank loads, fits its budget and is credited', () => {
  assert.ok(BANK.ready && HOOKS.clip && HOOKS.loco && HOOKS.talk);
  assert.ok(Object.keys(BANK.clips).length > 200);
  assert.ok(BANK.data.every(Number.isFinite));
  const dir = new URL('assets/motion/', GAME); let size = 0; for (const f of readdirSync(dir)) size += statSync(new URL(f, dir)).size;
  assert.ok(size < 8e6, `${size} bytes`);
  const cr = readFileSync(new URL('CREDITS.md', dir), 'utf8');
  for (const s of ['Rocketbox', 'Quaternius', 'mocap.cs.cmu.edu', 'ACCAD', '100STYLE']) assert.ok(cr.includes(s), s);
});

test('every take the code names exists', () => {
  const src = ['casting.js', 'clips.js', 'loco.js', 'act.js'].map(f => readFileSync(new URL('motion/' + f, GAME), 'utf8')).join('\n');
  const missing = [];
  for (const m of src.matchAll(/'(!?[a-zA-Z]+[\w]*(?: !?[a-zA-Z]\w*)*)'/g)) for (let n of m[1].split(' ')) {
    n = n.replace(/^!/, '');
    if (!/^(g_|say_|hear_)|^(idle|cheer|dance|fight|sit|laugh|listen|wait|heavy|clap|cry|knockdown|getup|cheerup|hit|taunt|dodge|block)\d/.test(n)) continue;
    if (!BANK.clips[n] && !BANK.clips[n + 'F'] && !CLIPS[n]) missing.push(n);
  }
  assert.deepEqual(missing, []);
});

test('loops close and gaits carry their stride', () => {
  const nc = BANK.nc;
  for (const c of Object.values(BANK.clips)) {
    if (c.l) for (let k = 0; k < nc; k++) { const a = BANK.data[c.o * nc + k], b = BANK.data[(c.o + c.n - 1) * nc + k]; if (!/^q|^wt|^fw|^fr|^fp/.test(BANK.ch[k])) assert.ok(Math.abs(a - b) < 0.35, `${c.name} ${BANK.ch[k]} jumps ${a} -> ${b}`); }
    if (c.g) assert.ok(c.s > 0.2 && c.u > 0.15 && c.u < 0.8 && c.v > 0.1, c.name);
    if (c.limb) assert.ok(c.h > 0 && c.h < c.d, c.name);
  }
});

for (const id of ['shrek', 'fiona', 'puss', 'artie', 'pig', 'knight', 'cinderella', 'dwarf', 'gingy']) test(`${id} performs every covered clip`, () => {
  const s = spawn(K, id); s.step(0.1);
  const lim = s.f.height * 2.5;
  for (const n of [...K.motion.covered(), ...Object.keys(LOCO)]) {
    const m = CLIPS[n] || s.f.clipMeta(n);
    if (m.loop) { s.a.base = n; s.a.speed = LOCO[n] ? 2.5 : 0; s.step(0.3, 0.1); }
    else { s.a.base = 'idle'; s.a.speed = 0; s.a.act = { clip: n, t: 0, dur: m.dur, speed: 1, hold: true, loop: false, upper: m.upper, fade: 0.12, seq: Math.random(), hits: m.hits }; s.step(m.dur, m.dur / 5); }
    assert.ok(finite(s.f) && !s.f.moOff, `${n}: ${NAMES.filter((_, i) => !Number.isFinite(s.f.P[i]))}`);
    assert.ok(s.at('hips').length() < lim, `${n} threw the body away`);
    s.a.act = null;
  }
  s.f.dispose();
});

test('every biped in the cast has a casting with takes', () => {
  for (const id of Object.keys(CAST)) {
    if (/quad|frog|dragon|dronkey|bird/.test(CAST[id][2])) continue;
    const s = spawn(K, id, { speed: 1.5 }); s.step(0.2, 0.1); const S = castOf(s.f);
    for (const k of ['idle', 'walk', 'run', 'fight']) assert.ok(takes(S.K[k], S.fem).length, `${id} ${k}`);
    assert.ok(finite(s.f) && !s.f.moOff, id); s.f.dispose();
  }
});

test('captured motion replaces keyed idles and groups never move in step', () => {
  const at = (seed, id = 'townsman') => { const s = spawn(K, id, { seed }); s.step(1); const p = Float32Array.from(s.f.P); s.f.dispose(); return p; };
  const a = at(1), b = at(2), c = at(3);
  assert.ok(diff(a, b) > 0.3 && diff(b, c) > 0.3);
  assert.ok(diff(a, at(1)) < 1e-4, 'deterministic');
  assert.ok(diff(a, without(() => at(1))) > 0.5);
});

test('creatures keep their own animation', () => {
  const s = spawn(K, 'donkey'); s.step(0.2); assert.equal(HOOKS.clip(s.f, 'idle', s.f.rig.clip?.('idle') || LIB.idle), null);
});

test('planted feet hold still at every pace', () => {
  for (const [id, v, base] of [['townsman', 1.2, 'idle'], ['townsman', 2.2, 'idle'], ['artie', 4.8, 'idle'], ['artie', 7.4, 'idle'], ['shrek', 2, 'idle'], ['shrek', 5, 'idle'], ['fiona', 1.8, 'idle'], ['knight', 1.6, 'march'], ['puss', 1.5, 'idle']]) {
    const s = spawn(K, id, { speed: v, base }), dt = 1 / 60, rest = s.f.S.rest[s.f.S.i('footL')].y + 0.01 * s.f.height;
    const go = () => { s.a.pos[2] += v * dt; s.step(dt, dt); };
    for (let i = 0; i < 60; i++) go();
    let prev = s.at('footL'), drift = 0, n = 0;
    for (let i = 0; i < 180; i++) { go(); const p = s.at('footL'); if (p.y < rest && prev.y < rest) { drift += Math.hypot(p.x - prev.x, p.z - prev.z); n++; } prev = p; }
    assert.ok(n > 8 && drift / n / (v * dt) < 0.12, `${id} at ${v}: ${(drift / n / (v * dt)).toFixed(3)} over ${n}`);
    s.f.dispose();
  }
});

test('strafing and backing up step along the travel', () => {
  for (const [mx, mz] of [[1, 0], [-1, 0], [0, -1]]) {
    const s = spawn(K, 'townsman', { speed: 1.5 }), dt = 1 / 60;
    for (let i = 0; i < 90; i++) { s.a.pos[0] += mx * 1.5 * dt; s.a.pos[2] += mz * 1.5 * dt; s.step(dt, dt); }
    assert.ok(finite(s.f) && !s.f.moOff);
  }
});

test('strikes land on their contact time for every fighter', () => {
  for (const id of ['fiona', 'shrek', 'artie']) for (const [clip, bone] of [['jab', 'handL'], ['jab2', 'handR'], ['kick', 'footR'], ['kick_high', 'footR']]) {
    const s = spawn(K, id, { base: 'fight_idle' }); s.step(0.4);
    const act = play(s.a, clip, { hold: true }); let best = -9, at = 0;
    while (act.t < act.dur) { s.step(0.01, 0.01); const z = s.at(bone).z; if (z > best + 1e-3) { best = z; at = act.t; } }
    assert.ok(Math.abs(at - CLIPS[clip].hits[0]) <= 0.04, `${id} ${clip} peaks at ${at.toFixed(2)}`);
    s.f.dispose();
  }
});

test('knockdowns end lying with the head behind the origin', () => {
  for (const clip of ['knockdown', 'ko', 'ko_spin']) for (const id of ['townsman', 'shrek']) {
    const s = spawn(K, id); s.step(0.2); play(s.a, clip); s.step(CLIPS[clip].dur + 0.1);
    const h = s.at('head'); assert.ok(h.y < s.f.height * 0.3 && h.z < -s.f.height * 0.2, `${id} ${clip} head at ${h.toArray().map(v => v.toFixed(2))}`);
    play(s.a, 'get_up'); s.step(1.8); assert.ok(s.at('head').y > s.f.height * 0.6, `${id} gets up`);
  }
});

const speak = (s, line, sec) => { for (let t = 0; t < sec; t += 1 / 30) { line.t += 1 / 30; guessLips(line); s.a.talk = line.lips.open; s.step(); } };
const LINE = 'Listen to me very carefully. Nobody touches that cake until the princess arrives!';

test('gesture strokes are retimed onto stressed words', () => {
  const s = spawn(K, 'charming'); s.step(); const S = castOf(s.f); let hit = 0, all = 0;
  for (const emo of EMOTIONS) {
    const line = { id: 'l.' + emo, t: 0, dur: 5, emo, int: 0.8, text: LINE }; guessLips(line);
    const pl = plan(S, line); assert.ok(pl.tk, emo);
    for (let i = 1; i < pl.map.length; i++) assert.ok(pl.map[i][0] > pl.map[i - 1][0] && pl.map[i][1] >= pl.map[i - 1][1]);
    for (const b of pl.beats) { all++; const x = ((srcTime(pl.map, Math.max(0.05, b - MT.gestureLeadSec)) % pl.tk.d) + pl.tk.d) % pl.tk.d; if (pl.tk.b.some(q => Math.abs(q - x) < 0.03)) hit++; }
  }
  assert.ok(hit / all > 0.5, `${hit}/${all} beats met a stroke`);
  assert.ok(accent([1], 1) > 0.99 && accent([1], 0.5) === 0 && accent([1], 2) < 0.1);
});

test('every emotion is performed, standing, seated and with folded arms', () => {
  for (const base of ['idle', 'sit', 'arms_crossed']) {
    const s = spawn(K, 'fiona', { base }); s.step(0.3); const rest = Float32Array.from(s.f.P);
    for (const emo of base === 'idle' ? EMOTIONS : ['angry', 'happy', 'sad']) {
      const line = s.a.speaking = { id: emo, t: 0, dur: 3, emo, int: 0.9, text: LINE }; speak(s, line, 0.8);
      assert.ok(finite(s.f) && !s.f.moOff, emo); assert.ok(diff(rest, s.f.P) > 0.3, `${base} ${emo}`);
      s.a.speaking = null; s.step(0.1);
    }
  }
});

test('mood lingers after a line and listeners react', () => {
  const g = { actors: new Map(), line: null }, V = { figs: new Map() };
  const a = spawn(K, 'artie', { data: {}, ctx: { g, V } }), b = spawn(K, 'fiona', { data: {}, pos: [0, 0, 2], yaw: Math.PI, ctx: { g, V } });
  g.actors.set('a', a.a); g.actors.set('b', b.a); a.a.lookAt = b.a; a.a.lookPoint = () => [0, 1.7, 2]; b.a.lookAt = a.a; b.a.lookPoint = () => [0, 1.5, 0];
  a.step(0.2); b.step(0.2);
  const line = a.a.speaking = { id: 'x', t: 0, dur: 3, emo: 'angry', int: 1, text: LINE, actorRef: a.a }; g.line = line;
  for (let i = 0; i < 60; i++) { speak(a, line, 1 / 30); b.step(); }
  assert.ok(b.f.mo.hearW > 0.8, 'listener attends');
  a.a.speaking = null; g.line = null;
  for (let i = 0; i < 60; i++) { a.step(); b.step(); }
  assert.equal(a.f.mo.mood, 'angry'); assert.ok(a.f.mo.moodW > 0.5, 'mood lingers');
  a.step(MT.moodHoldSec + MT.moodFadeSec, 0.1); assert.equal(a.f.mo.mood, null);
});
