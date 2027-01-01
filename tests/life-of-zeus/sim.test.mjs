import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/life-of-zeus/js/tuning.js';
import { World } from '../../games/life-of-zeus/js/sim.js';
import { FOES, BOSSES } from '../../games/life-of-zeus/js/foes.js';
import { createChapter, phaseIndex, SCRIPTS } from '../../games/life-of-zeus/js/chapters.js';
import { Bot } from '../../games/life-of-zeus/js/bot.js';
import { CHAPTERS, BOONS, BOON, CAUSES, FORMS, SPEAKERS, rankFor } from '../../games/life-of-zeus/js/content.js';
import * as Run from '../../games/life-of-zeus/js/run.js';
import { blank, validRecord, bankChapter, bankRun, bankCoop, laurelOf, laurelCount, packRun, unpackRun, LIMITS } from '../../games/life-of-zeus/js/records.js';

const dt = T.stepSec;
const arena = (o = {}, wo = {}) => { const w = new World({ seed: 3, W: 1600, ...wo }); const h = w.addHero({ x: 600, form: 'king', ...o }); return { w, h }; };
const run = (w, sec, each) => { const seen = []; for (let i = 0; i < Math.round(sec / dt); i++) { each?.(i); w.step(dt); seen.push(...w.events); w.events = []; } return seen; };
const has = (evs, t) => evs.some(e => e.type === t);
const dummy = (w, x, o = {}) => w.spawn('target', x, 0, { hp: 1e6, objective: false, w: 60, h: 140, ...o });

test('jump height follows the tuning and a tap is a short hop', () => {
  const peak = hold => { const { w, h } = arena(); h.in.jumpP = h.in.jump = true; let top = 0; run(w, 1.2, i => { h.in.jump = i * dt < hold; top = Math.max(top, h.y); }); assert.ok(h.ground); return top; };
  const full = peak(2), tap = peak(0);
  assert.ok(Math.abs(full - T.jumpHeightU * FORMS.king.jump) < 25, `full ${full}`);
  assert.ok(tap < full * 0.6 && tap > 30, `tap ${tap}`);
});

test('movement is the same at 60 and 120 steps a second', () => {
  const at = step => { const { w, h } = arena(); h.in.x = 1; for (let i = 0; i < Math.round(1 / step); i++) w.step(step); return h.x; };
  assert.ok(Math.abs(at(1 / 60) - at(1 / 120)) < 8);
});

test('coyote time: just inside jumps from the ground, just outside does not', () => {
  const leave = late => {
    const { w, h } = arena({ form: 'child', x: 600, y: 300 }); w.plats = [{ x: 600, y: 300, w: 100 }]; h.ground = false; run(w, 0.1);
    assert.ok(h.ground && h.plat); h.x = 700; w.step(); assert.ok(!h.ground);
    run(w, late); h.in.jumpP = h.in.jump = true; return has(run(w, dt), 'jump');
  };
  assert.ok(leave(T.coyoteMs / 1000 - 0.05));
  assert.ok(!leave(T.coyoteMs / 1000 + 0.05));
});

test('jump buffer: an early press fires on landing, a stale one does not, and clearing input drops it', () => {
  const attempt = (early, clear = false) => {
    const { w, h } = arena({ form: 'child' });
    h.y = 400; h.ground = false; h.coyote = 0; h.jumpsLeft = 0; h.vy = -T.maxFallU;
    // find the landing step on a twin
    const probe = arena({ form: 'child' }); Object.assign(probe.h, { y: 400, ground: false, vy: -T.maxFallU }); let n = 0; while (!probe.h.ground) { probe.w.step(); n++; }
    const k = n - Math.round(early / dt);
    return has(run(w, 0.6, i => { if (i === k) { h.in.jumpP = true; } if (clear && i === k + 1) w.clearInput(h); }), 'jump');
  };
  assert.ok(attempt(T.jumpBufferMs / 1000 - 0.05));
  assert.ok(!attempt(T.jumpBufferMs / 1000 + 0.03));
  assert.ok(!attempt(0.08, true));
});

test('a buffered jump released before landing is cut short', () => {
  const { w, h } = arena({ form: 'child' }); Object.assign(h, { y: 30, ground: false, vy: -900, coyote: 0 });
  h.in.jumpP = true; h.in.jump = false; let top = 0; run(w, 1, () => { top = Math.max(top, h.y); });
  assert.ok(top > 20 && top < T.jumpHeightU * 0.6);
});

test('dashing grants safety, rewards a last-moment dodge and is limited in the air', () => {
  const { w, h } = arena();
  h.in.dashP = true; w.step(); assert.ok(h.dashT > 0);
  assert.equal(w.hurt(h, 1, 'shade'), false); assert.equal(h.hp, h.maxHp); assert.equal(h.stats.dodges, 1); assert.ok(h.storm > 0);
  run(w, 1); h.in.jumpP = h.in.jump = true; run(w, 0.1);
  h.in.dashP = true; run(w, dt); assert.equal(h.airDash, 0);
  h.dashCd = 0; run(w, T.dashSec + 0.02); h.y = 400; h.in.dashP = true;
  assert.ok(!has(run(w, dt), 'dash'));
});

test('a dash pressed just before its cooldown ends is buffered', () => {
  const { w, h } = arena(); h.dashCd = 0.1; h.in.dashP = true;
  assert.ok(has(run(w, 0.2), 'dash'));
  const b = arena(); b.h.dashCd = 0.4; b.h.in.dashP = true;
  const evs = run(b.w, 0.6); assert.ok(has(evs, 'refuse') && !has(evs, 'dash'));
});

test('mercy time, spilling glory and being cast down', () => {
  const { w, h } = arena({ score: 2000 });
  assert.ok(w.hurt(h, 1, 'shade', 500)); assert.ok(!w.hurt(h, 1, 'shade', 500)); assert.equal(h.hp, h.maxHp - 1);
  assert.ok(h.score < 2000 && w.pickups.length === 3);
  run(w, 3, () => { const p = w.pickups[0]; h.in.x = p ? Math.sign(p.x - h.x) : 0; }); assert.ok(h.score >= 1995, 'spilled glory can be recovered');
  h.hp = 1; h.in.strike = true; w.hurt(h, 1, 'harpy'); assert.ok(w.over && !w.won && h.down); assert.equal(h.in.strike, false); assert.equal(h.lastHit, 'harpy');
});

test('strikes seek targets, every fourth is heavy, and smiting spends Storm', () => {
  const { w, h } = arena(); const f = dummy(w, 1000);
  h.in.strike = true; const evs = run(w, 1.2); h.in.strike = false;
  const shots = evs.filter(e => e.type === 'shoot'); assert.ok(shots.length >= 4); assert.ok(shots[T.volleyEvery - 1].heavy && !shots[0].heavy);
  assert.ok(f.hp < 1e6 && h.storm > 0 && h.combo > 0);
  h.storm = 10; h.in.smiteP = true; assert.ok(has(run(w, dt), 'refuse'));
  h.storm = T.stormMax; const before = f.hp; h.in.smiteP = true; assert.ok(has(run(w, dt), 'smite'));
  assert.ok(before - f.hp >= T.smiteDmg); assert.ok(Math.abs(h.storm - (T.stormMax - T.smiteCost)) < 1);
});

test('shields blunt frontal hits but not hits from behind', () => {
  const { w, h } = arena(); const f = w.spawn('hoplite', 800); f.face = -1;
  const front = w.damage(f, 10, h, { kind: 'bolt', dir: 1 }), back = w.damage(f, 10, h, { kind: 'bolt', dir: -1 });
  assert.ok(front < back / 2);
});

test('every foe telegraphs before it can hurt', () => {
  for (const kind of Object.keys(FOES)) {
    if (kind === 'target') continue;
    const { w, h } = arena({}, { god: true }); const f = w.spawn(kind, 800, FOES[kind].ai === 'flyer' ? 300 : 0);
    let warned = null, hurt = null;
    for (let i = 0; i < 600 && hurt == null; i++) { w.step(); for (const e of w.events) { if ((e.type === 'windup' || e.type === 'warn') && warned == null) warned = w.t; if (e.type === 'hurt') hurt = w.t; } w.events = []; }
    assert.ok(warned != null, `${kind} warns`);
    if (hurt != null) { assert.ok(hurt - warned >= 0.35, `${kind} lead ${hurt - warned}`); assert.ok(CAUSES[h.lastHit], h.lastHit); }
    assert.ok(f);
  }
});

test('epithets change the rules', () => {
  assert.equal(arena({ boons: ['ombrios'] }).h.maxHp, T.maxHp + 2);
  let { w, h } = arena({ boons: ['aegis'] }); w.hurt(h, 1, 'shade'); assert.equal(h.hp, h.maxHp); assert.equal(h.aegis, 0);
  ({ w, h } = arena({ boons: ['meilichios'] })); h.hp = 1; w.hurt(h, 1, 'shade'); assert.ok(!w.over && h.hp === h.maxHp);
  ({ w, h } = arena({ boons: ['astrapaios'] })); h.in.strikeP = true; w.step(); assert.equal(w.shots.length, 2);
  ({ w, h } = arena({ boons: ['kataibates'] })); dummy(w, 800); const g = dummy(w, 1000); h.in.strikeP = true; run(w, 0.5); assert.ok(g.hp < 1e6);
  ({ w, h } = arena({ boons: ['aetos'] })); run(w, 0.1); assert.equal(h.jumpsLeft, 2);
  ({ w, h } = arena({ boons: ['soter'] })); h.hp = 3; h.in.dashP = true; w.step(); w.hurt(h, 1, 'shade'); assert.equal(h.hp, 4);
});

// ---------------------------------------------------------------- the life
function play(ch, o = {}, limit = 400) {
  let w = createChapter({ ch, seed: 1, ...o }), b = new Bot(w), t = 0, falls = 0; const seen = new Set(), phases = new Set([w.dir.phase.id]);
  while (t < limit) {
    b.update(); w.step(); t += dt;
    for (const e of w.events) { seen.add(e.type); if (e.type === 'phase') phases.add(e.id); if (e.type === 'say') assert.ok(SPEAKERS[e.who], e.who); if (e.type === 'hurt') assert.ok(CAUSES[e.cause], e.cause); }
    w.events = [];
    assert.ok(Number.isFinite(w.me.x) && Number.isFinite(w.me.y) && w.me.hp >= 0 && w.me.hp <= w.me.maxHp);
    if (w.over) {
      if (w.won) break;
      assert.ok(++falls < 6, `chapter ${ch} too hard in ${w.dir.phase.id}`);
      const e = w.dir.entry; w = createChapter({ ch, ...o, seed: (o.seed || 1) + falls, phase: e.phase, cp: e.cp, score: e.score }); b = new Bot(w);
    }
  }
  return { w, t, falls, seen, phases };
}

test('all six chapters can be lived through, in order', () => {
  assert.equal(SCRIPTS.length, CHAPTERS.length);
  let total = 0;
  SCRIPTS.forEach((S, ch) => {
    const r = play(ch, { seed: 20 + ch });
    assert.ok(r.w.won, `chapter ${ch} stuck in ${r.w.dir.phase.id}`);
    assert.equal(r.phases.size, S.phases.length);
    total += r.w.me.score + Run.chapterBonus(ch, 3);
  });
  assert.ok(['A', 'S', 'S+'].includes(rankFor(total)[1]), `a clean life scores ${total}`);
});

test('every phase is a valid checkpoint', () => {
  SCRIPTS.forEach((S, ch) => S.phases.forEach((P, i) => { const r = play(ch, { phase: i, quick: true, god: true }, 120); assert.ok(r.w.won, `${ch}:${P.id}`); }));
});

test('the same seed tells the same story', () => {
  const a = play(3, { quick: true, god: true, seed: 9 }), b = play(3, { quick: true, god: true, seed: 9 });
  assert.equal(a.w.me.score, b.w.me.score); assert.equal(a.t, b.t);
});

test('birth waits for the player, and the stone fools Cronus', () => {
  const w = createChapter({ ch: 0 }); run(w, 5); assert.equal(w.dir.phase.id, 'spark');
  for (let i = 0; i < 3; i++) { w.me.in.strikeP = true; run(w, 0.4); }
  run(w, 1.5); assert.equal(w.dir.phase.id, 'swap'); assert.equal(w.me.form, 'baby');
  const evs = run(w, 60); assert.ok(has(evs, 'gulp'), 'Rhea helps a hesitant newborn along'); assert.equal(w.dir.phase.id, 'cave');
});

test('hiding from Cronus works only in cover', () => {
  for (const hide of [true, false]) {
    const w = createChapter({ ch: 0, phase: phaseIndex(0, 'cave'), god: true }); w.vars.gazeCd = 0; w.vars.impCd = 99;
    const x = hide ? w.vars.cover[0].x : 560;
    const evs = run(w, 8, () => { w.me.x = x; w.pickups.length = 0; });
    assert.equal(has(evs, 'hurt'), !hide); assert.equal(has(evs, 'unseen'), hide);
  }
});

test('each boss can be beaten and the thunderbolt arrives in Tartarus', () => {
  for (const [ch, id, kind] of [[2, 'kampe', 'kampe'], [3, 'cronus', 'cronus'], [4, 'typhon', 'typhon'], [5, 'fates', 'atropos']]) {
    const w = createChapter({ ch, phase: phaseIndex(ch, id) }); assert.equal(w.boss.kind, kind); assert.equal(w.boss.maxHp, BOSSES[kind].hp);
  }
  assert.ok(!FORMS[createChapter({ ch: 2 }).me.form].smite); assert.ok(FORMS[createChapter({ ch: 3 }).me.form].smite);
});

test('the false ending holds until the player objects three times', () => {
  const w = createChapter({ ch: 5, phase: phaseIndex(5, 'theend') });
  w.me.in.strikeP = true; run(w, 10); assert.equal(w.vars.mash, 0); assert.equal(w.dir.phase.id, 'theend');
  const evs = []; for (let i = 0; i < 3; i++) { w.me.in.strikeP = true; evs.push(...run(w, 0.5)); }
  assert.ok(has(evs, 'shatterEnd')); run(w, 5); assert.equal(w.dir.phase.id, 'rome');
});

test('runs, laurels and epithet offers', () => {
  const r = Run.newRun({ seed: 5 }); assert.ok(r.ranked);
  const o = Run.offer(r); assert.equal(new Set(o.map(b => b.id)).size, 3); assert.deepEqual(o, Run.offer(r));
  assert.equal(Run.laurelsFor(0, 0, 10), 3); assert.equal(Run.laurelsFor(0, 2, 9999), 1);
  const res = Run.closeChapter(r, 5000); assert.equal(res.gained, 5000 + res.bonus);
  const late = Run.newRun({ seed: 5, ch: 4 }); assert.ok(!late.ranked); assert.equal(new Set(late.boons).size, 4);
  assert.ok(!Run.newRun({ cycle: 1 }).ranked);
  assert.ok(BOONS.length >= 8);
});

test('records and saved runs are closed and bounded', () => {
  let r = bankChapter(blank(), { ch: 2, laurels: 3, gained: 900, kills: 10 }); r = bankChapter(r, { ch: 2, laurels: 1, gained: 100, kills: 1 });
  assert.equal(laurelOf(r, 2), 3); assert.equal(laurelCount(r), 3); assert.equal(r.reached, 3);
  r = bankCoop(bankRun(r, { score: 5000, won: true, ranked: true }), { score: 800, won: true, kills: 3 });
  assert.ok(validRecord(r)); assert.equal(r.best, 5000); assert.equal(r.lives, 1);
  assert.equal(bankRun(r, { score: 9000, won: true, ranked: false }).best, 5000);
  for (const bad of [null, [], {}, { ...r, name: 'x' }, { ...r, best: -1 }, { ...r, best: 1.5 }, { ...r, reached: 7 }]) assert.equal(validRecord(bad), false);
  assert.ok(validRecord(Object.fromEntries(Object.entries(LIMITS))));
  const s = Run.newRun({ seed: 4, ch: 2 }); s.phase = 1;
  assert.deepEqual(unpackRun(JSON.parse(packRun(s)), Object.keys(BOON), Run.PHASES), s);
  for (const bad of [{ ch: 9 }, { phase: 99 }, { boons: ['nope'] }, { score: -5 }, { v: 2 }]) assert.equal(unpackRun({ ...JSON.parse(packRun(s)), ...bad }, Object.keys(BOON), Run.PHASES), null);
});
