import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { compile, source } from './compile.mjs';
import { CHAPTERS, PARTS } from '../../games/children-of-time/js/story.js';
import { T, FEEL, DIFFICULTY } from '../../games/children-of-time/js/tuning.js';
import { SETS, CAST, FOES, WEAPONS, list, foeList, povOf } from '../../games/children-of-time/js/world.js';
import { createGround, blankInput, hurt, share } from '../../games/children-of-time/js/sim.js';
import { CRAFT } from '../../games/children-of-time/js/flight.js';
import { HELP } from '../../games/children-of-time/js/puzzle.js';
import { createSim, bot, botAct } from '../../games/children-of-time/js/bot.js';

const game = new URL('../../games/children-of-time/', import.meta.url);
// Page ranges of each chapter when the novel is cut into ~300-word pages.
const PAGES = { '1.1': [1, 16], '1.2': [17, 20], '1.3': [21, 26], '2.1': [27, 34], '2.2': [35, 42], '2.3': [43, 53], '2.4': [54, 63], '2.5': [64, 86], '2.6': [87, 97], '2.7': [98, 103], '3.1': [104, 112], '3.2': [113, 122], '3.3': [123, 129], '3.4': [130, 137], '3.5': [138, 155], '3.6': [156, 166], '3.7': [167, 175], '3.8': [176, 186], '3.9': [187, 200], '3.10': [201, 203], '3.11': [204, 206], '3.12': [207, 210], '4.1': [211, 216], '4.2': [217, 223], '4.3': [224, 228], '4.4': [229, 236], '4.5': [237, 247], '4.6': [248, 256], '4.7': [257, 263], '4.8': [264, 266], '4.9': [267, 271], '5.1': [272, 284], '5.2': [285, 301], '5.3': [302, 310], '5.4': [311, 323], '5.5': [324, 331], '5.6': [332, 347], '5.7': [348, 358], '5.8': [359, 369], '6.1': [370, 378], '6.2': [379, 387], '6.3': [388, 394], '6.4': [395, 401], '6.5': [402, 416], '6.6': [417, 431], '7.1': [432, 448], '7.2': [449, 454], '7.3': [455, 469], '7.4': [470, 476], '7.5': [477, 483], '7.6': [484, 487], '7.7': [488, 503], '7.8': [504, 508], '7.9': [509, 517], '7.10': [518, 522], '8.1': [523, 526] };
const C = id => CHAPTERS.find(c => c.id === id);
const I = o => ({ ...blankInput(), ...o });
const run = (S, sec, f = () => I()) => { for (let i = 0; i < Math.round(sec * 60); i++) S.step(1 / 60, f(S, i)); return S; };
const find = pred => { for (const c of CHAPTERS) for (let i = 0; i < c.beats.length; i++) if (pred(c.beats[i])) return [c, i]; };

test('compiled story is current', () => assert.ok(readFileSync(new URL('js/story.js', game), 'utf8') === source(compile()), 'run node tests/children-of-time/compile.mjs'));

test('every chapter and every page of the novel is covered in order', () => {
  assert.deepEqual(CHAPTERS.map(c => c.id), Object.keys(PAGES)); assert.equal(PARTS.length, 8);
  for (const c of CHAPTERS) {
    const [a, z] = PAGES[c.id]; let at = a - 1;
    assert.ok(c.beats.length >= 1 && c.beats.length <= 16 && c.title && c.blurb, c.id);
    for (const b of c.beats) { assert.ok(b.pages[0] >= a && b.pages[0] <= at + 1 && b.pages[1] >= b.pages[0], `${c.id} ${b.title} leaves a gap`); at = Math.max(at, b.pages[1]); }
    assert.equal(at, z, c.id);
  }
});

test('story data only names things the game can build', () => {
  const has = f => assert.ok(existsSync(new URL('assets/' + f, game)), f);
  for (const c of Object.values(CAST)) { if (c.h) has(`h_${c.h}.glb`); if (c.c) has(`${c.c}.bin`); }
  for (const f of Object.values(FOES)) has(f.h ? `h_${f.h}.glb` : `${f.c}.bin`);
  for (const s of Object.values(SETS)) if (s.room) has(`${s.room}.bin`);
  for (const c of CHAPTERS) for (const b of c.beats) {
    const w = `${c.id} ${b.title}`, p = b.p;
    assert.ok(SETS[b.set], w); assert.ok(CAST[povOf(c, b)], w);
    for (const k of ['cast', 'allies', 'guide', 'ally']) for (const id of list(p[k])) assert.ok(CAST[id], `${w}: ${id}`);
    if (b.mode === 'fly') assert.ok(CRAFT[p.craft], w); else for (const f of foeList(p.foes)) assert.ok(FOES[f], `${w}: ${f}`);
    if (p.prey) assert.ok(FOES[p.prey], w); if (p.weapon) assert.ok(WEAPONS[p.weapon], w);
    if (b.mode === 'puzzle') assert.ok(HELP[p.kind], w);
    if (['explore', 'command'].includes(b.mode) || p.goal === 'reach' && b.mode === 'hunt') assert.ok(b.tasks?.length, w);
    assert.ok((b.tasks?.length ?? 0) <= 8, w);
    if (b.mode === 'talk' || b.mode === 'cine') assert.ok(b.say.length, w);
    for (const l of [...b.say, ...(b.after ?? [])]) if (!Array.isArray(l)) assert.ok(l.o.length >= 2, w);
  }
});

function autoplay(S, limit = 180) {
  const seen = new Set(); let n = 0;
  while (S.state === 'play' && n++ < limit * 60) {
    if (S.kind === 'puzzle') { if (n % 6 === 0) botAct(S); S.step(1 / 60); } else S.step(1 / 60, bot(S));
    for (const e of S.events) if (e.type === 'task') seen.add(e.i);
    S.events.length = 0;
    assert.ok(S.progress >= 0 && S.progress <= 1 && S.score >= 0);
    if (S.p) assert.ok(Number.isFinite(S.p.x + S.p.y + S.p.z) && S.p.hp >= 0 && S.p.hp <= S.p.max);
  }
  return seen;
}

for (const diff of ['normal', 'story']) test(`the autopilot finishes every scene on ${diff} and reveals every task`, () => {
  for (const c of CHAPTERS) c.beats.forEach((b, i) => {
    const S = createSim(c, i, { diff }); if (!S) return;
    const seen = autoplay(S);
    assert.equal(S.state, 'won', `${c.id}/${i} ${b.title}: ${S.cause || 'timed out'}`);
    assert.equal(seen.size, b.tasks?.length ?? 0, `${c.id}/${i} ${b.title}`);
    assert.ok(S.score < 20000);
  });
});

test('simulation is deterministic', () => {
  const a = run(createSim(C('3.2'), 1), 8, bot), b = run(createSim(C('3.2'), 1), 8, bot);
  assert.equal(a.score, b.score); assert.equal(a.p.x, b.p.x); assert.equal(a.p.hp, b.p.hp);
});

test('movement answers on the first step and stops quickly', () => {
  const S = createGround(C('2.4'), 0), z = S.p.z;
  S.step(1 / 60, I({ mz: -1 })); assert.ok(S.p.z < z);
  run(S, 0.5, () => I({ mz: -1 })); assert.ok(Math.abs(S.p.vz) > T.runSpeed * 0.95);
  run(S, 0.3); assert.ok(Math.abs(S.p.vz) < 0.1);
});

test('jump height, buffering and variable height', () => {
  const apex = hold => { const S = createGround(C('2.4'), 0); let m = 0; run(S, 1.2, (S, i) => { m = Math.max(m, S.p.y); return I({ jumpP: i === 0, jump: hold }); }); return m; };
  assert.ok(Math.abs(apex(true) - T.jumpHeightU) < 0.15); assert.ok(apex(false) < apex(true) * 0.8);
  const buffered = early => {
    const S = createGround(C('2.4'), 0); S.p.ground = false; S.p.jumped = true; S.p.y = 5; S.p.vy = 0;
    // find the landing step, then press `early` seconds before it
    const probe = createGround(C('2.4'), 0); Object.assign(probe.p, { ground: false, jumped: true, y: 5 }); let n = 0; while (!probe.p.ground) { probe.step(1 / 60, I()); n++; }
    const at = n - Math.round(early * 60); let jumps = 0;
    for (let i = 0; i < n + 5; i++) { S.step(1 / 60, I({ jumpP: i === at })); jumps += S.events.splice(0).filter(e => e.type === 'jump').length; }
    return jumps;
  };
  assert.equal(buffered(0.08), 1); assert.equal(buffered(0.25), 0);
});

test('coyote time', () => {
  const tryAt = t => { const S = createGround(C('2.4'), 0); Object.assign(S.p, { ground: false, y: 3, airT: t }); S.step(1 / 60, I({ jumpP: true, jump: true })); return S.p.vy > 0; };
  assert.ok(tryAt(0.05)); assert.ok(!tryAt(0.2));
});

test('mercy, last stand and death', () => {
  const S = createGround(C('3.2'), 1); S.p.inv = 0;
  assert.ok(hurt(S, 10, 'x')); assert.ok(!hurt(S, 10, 'x')); assert.equal(S.p.hp, 90);
  S.p.inv = 0; hurt(S, 500, 'x'); assert.equal(S.p.hp, 1); assert.equal(S.state, 'play');
  S.p.inv = 0; hurt(S, 50, 'eaten'); assert.equal(S.state, 'lost'); assert.equal(S.cause, 'eaten');
  const x = S.p.x; run(S, 0.5, () => I({ mx: 1, actP: true })); assert.equal(S.p.x, x);
});

test('dodging grants brief safety and a cooldown', () => {
  const S = createGround(C('3.2'), 1); S.p.inv = 0;
  S.step(1 / 60, I({ mx: 1, dashP: true })); assert.ok(S.p.inv > 0 && !hurt(S, 10, 'x'));
  S.step(1 / 60, I({ dashP: true })); assert.ok(S.events.some(e => e.type === 'refuse'));
});

test('attacks are buffered through cooldown', () => {
  const swings = early => { const S = createGround(C('3.2'), 1); S.p.cd = early; S.step(1 / 60, I({ actP: true })); run(S, 0.5); return S.events.filter(e => e.type === 'swing').length; };
  assert.equal(swings(0.1), 1); assert.equal(swings(0.4), 0);
  const S = createGround(C('1.2'), 1); S.step(1 / 60, I({ altP: true })); assert.ok(S.p.leap);
  S.step(1 / 60, I({ actP: true })); run(S, T.pounceS + 0.1);
  assert.equal(S.events.filter(e => e.type === 'swing').length, 1, 'a bite pressed mid-pounce lands with it');
});

test('enemies take turns and telegraph', () => {
  const S = createGround(C('3.2'), 1); S.dmgMul = 0; let most = 0;
  run(S, 15, S => { most = Math.max(most, S.ents.filter(e => e.st === 'wind' || e.st === 'strike').length); return I(); });
  assert.ok(most >= 1 && most <= T.attackTokens);
  for (const f of Object.values(FOES)) assert.ok(f.wind * DIFFICULTY.hard.wind * 0.9 >= 0.35, f.name);
});

test('standing still loses a fight; repeated defeat eases it', () => {
  const S = run(createGround(C('2.4'), 2), 120); assert.equal(S.state, 'lost'); assert.ok(S.cause);
  assert.ok(createGround(C('2.4'), 2, { deaths: 2 }).dmgMul < 1); assert.ok(createGround(C('2.4'), 2, { deaths: 50 }).dmgMul >= 1 - T.adaptMax - 1e-9);
});

test('shared discoveries count once', () => {
  const [c, i] = find(b => b.mode === 'explore'), S = createGround(c, i);
  assert.ok(share(S, 0)); assert.ok(!share(S, 0));
  for (let k = 1; k < c.beats[i].tasks.length; k++) share(S, k);
  assert.equal(S.state, 'won');
});

test('wrong answers cost points and an idle council fails', () => {
  const S = createSim(...find(b => b.p.kind === 'deduce')); S.score = 100;
  S.act('pick', S.opts.findIndex(o => !o.ok)); assert.equal(S.mistakes, 1); assert.equal(S.score, 100 - T.mistakeCost);
  const K = createSim(...find(b => b.mode === 'command')); for (let i = 0; i < 10; i++) K.act('end'); assert.equal(K.state, 'lost');
});

test('feel switches exist for the main assists', () => { for (const k of ['hitStop', 'coyote', 'buffer', 'mercy', 'assist', 'tokens']) assert.equal(typeof FEEL[k], 'boolean'); });
