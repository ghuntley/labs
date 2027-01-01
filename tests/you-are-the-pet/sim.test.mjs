import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/you-are-the-pet/js/tuning.js';
import { World, makePet, ROOMS, maxZaps } from '../../games/you-are-the-pet/js/sim.js';
import { Bot } from '../../games/you-are-the-pet/js/bot.js';
import { makeTutorial } from '../../games/you-are-the-pet/js/tutorial.js';
import { DAYS, GOALS, ICON, ICONS, MUTATIONS, TRICKS, formName, rankFor, callsign } from '../../games/you-are-the-pet/js/content.js';
import { blank, validRecord, bankRun, bankParty, packRun, unpackRun, LIMITS } from '../../games/you-are-the-pet/js/records.js';

const dt = T.stepSec;
function room(o = {}, pet = {}) {
  const w = new World({ seed: 4, calm: true, ...o }); w.calmOwner = true;
  const p = w.add(makePet(pet));
  return { w, p };
}
const run = (w, sec, each) => { const seen = []; for (let i = 0; i < Math.round(sec / dt); i++) { each?.(i); w.step(dt); seen.push(...w.events); w.events = []; } return seen; };
const types = evs => evs.map(e => e.type);
const jump = (w, p, hold = 1) => { p.in.jumpP = true; p.in.jump = true; let top = 0; const evs = run(w, 1.2, i => { p.in.jump = i * dt < hold; top = Math.max(top, T.floorY - p.y); }); return { top, evs }; };
const under = (w, p, id) => { p.x = p.px = w.buttons[ICON[id]].x; p.vx = 0; };
function summon(w, p, pick) {
  w.owner.rest = 0; w.owner.state = 'away';
  for (let i = 0; i < 4 && w.owner.state === 'away'; i++) { p.in.beepP = true; run(w, 0.4); }
  run(w, T.arriveSec + 0.05);
  assert.equal(w.owner.state, 'choose');
  if (pick) { w.owner.cursor = w.owner.own = ICON[pick]; w.owner.right = w.useful(p, pick); w.owner.resisted = true; }
}

test('a held jump reaches the buttons and a tap clears the flush without touching them', () => {
  for (const shape of Object.keys(ROOMS)) {
    const { w, p } = room({ room: shape }, { x: 40 });
    const clear = T.floorY - T.petH - w.top;
    const tap = jump(w, p, 0).top;
    assert.ok(tap > T.waveH && tap < clear, `${shape} tap ${tap}`);
    under(w, p, 'toy');
    assert.ok(types(jump(w, p).evs).includes('bonk'), shape);
  }
});

test('jump buffer and coyote time honour their windows', () => {
  const air = (early) => {
    const { w, p } = room({}, { x: 60 });
    // drop from a known height and press `early` seconds before touchdown
    const probe = room({}, { x: 60 }); probe.p.y = T.floorY - 100; probe.p.ground = false; probe.p.coyote = -1;
    let n = 0; while (!probe.p.ground) { probe.w.step(dt); n++; }
    p.y = T.floorY - 100; p.ground = false; p.coyote = -1;
    const at = n - Math.round(early / dt);
    return types(run(w, n * dt + 0.1, i => { if (i === at) { p.in.jumpP = true; p.in.jump = true; } })).includes('jump');
  };
  assert.ok(air(T.jumpBufferMs / 1000 - 0.03));
  assert.ok(!air(T.jumpBufferMs / 1000 + 0.04));
  const late = sec => { const { w, p } = room({}, { x: 60 }); run(w, 0.1); p.ground = false; p.y -= 100; p.vy = 0; p.cut = true; run(w, sec); assert.ok(!p.ground); p.in.jumpP = true; return types(run(w, dt)).includes('jump'); };
  assert.ok(late(0.05)); assert.ok(!late(0.16));
});

test('jumping spends coyote time, and pausing drops buffered input', () => {
  const { w, p } = room({}, { x: 60 });
  run(w, 0.1); p.in.jumpP = p.in.jump = true; run(w, 0.03);
  p.in.jumpP = true; assert.ok(!types(run(w, 0.05)).includes('jump'));
  w.clearInput(p); assert.equal(p.jumpBuf, 0); assert.equal(p.in.jump, false);
});

test('two unhurried beeps call the human; one does not', () => {
  const { w, p } = room();
  p.in.beepP = true; run(w, 1.5); assert.equal(w.owner.state, 'away');
  p.in.beepP = true; run(w, 0.1); assert.equal(w.owner.state, 'arrive');
});

test('bonking steers the cursor, a second bonk confirms, and good care trains the human', () => {
  const { w, p } = room({}, { tummy: 30, fun: 100 });
  summon(w, p, 'meds');
  assert.equal(p.wish, 'meal');
  under(w, p, 'meal'); w.owner.fuse = 3;
  assert.ok(types(jump(w, p, 0.5).evs).includes('steer'));
  assert.equal(w.owner.cursor, ICON.meal);
  const evs = types(jump(w, p, 0.5).evs);
  assert.ok(evs.includes('press') && evs.includes('trained'));
  assert.equal(p.stats.trained, 1); assert.ok(w.wisdom.meal > 0); assert.ok(w.training > 0);
});

test('a trained human picks the right button far more often', () => {
  const rate = wis => { let n = 0; const { w, p } = room({ day: 1, wisdom: { meal: wis } }, { tummy: 20, fun: 100 }); w.owner.target = p; for (let i = 0; i < 300; i++) { w.owner.cursor = -1; w.choose(); if (w.owner.cursor === ICON.meal) n++; } return n / 300; };
  assert.ok(rate(0.7) > rate(0) + 0.4);
});

test('hacking spends Zap and is refused without it', () => {
  const { w, p } = room({}, { zaps: 1 });
  under(w, p, 'cake');
  assert.ok(types(jump(w, p).evs).includes('hack')); assert.equal(p.zaps, 0);
  assert.ok(types(jump(w, p).evs).includes('noZap'));
});

test('food feeds, mid-air catches pay double, and meals come back out', () => {
  const eat = air => { const { w, p } = room({}, { tummy: 20, x: 300 }); const q = w.spawn('meal', 300, air ? T.floorY - 40 : T.floorY); q.age = 1; if (!air) { q.landed = q.ground = true; } run(w, 0.05); return p; };
  const a = eat(true), g = eat(false);
  assert.ok(a.tummy > 40); assert.equal(a.stats.catches, 1); assert.equal(a.score, g.score * 2);
  const { w, p } = room();
  p.in.poopP = true; assert.ok(types(run(w, 0.05)).includes('refuse'));
  p.digest = 1; assert.ok(types(run(w, T.poopUrgeSec + 0.1)).includes('poop'));
});

test('the flush cleans up, sweeps standers and spares jumpers', () => {
  const go = hop => { const { w, p } = room({}, { x: 500 }); w.spawn('poop', 200, T.floorY); w.flush(-1, p);
    const evs = run(w, 3, () => { const h = w.hazards[0]; if (hop && h && h.t > 0 && p.x - h.x < 130 && p.ground) { p.in.jumpP = true; p.in.jump = false; } });
    assert.equal(w.props.length, 0); return types(evs); };
  assert.ok(go(false).includes('swept'));
  const ok = go(true); assert.ok(ok.includes('hop') && !ok.includes('swept'));
});

test('kicks splat germs, kicked poop is a weapon, and mercy frames protect', () => {
  const { w, p } = room({}, { x: 300 });
  const g = w.spawnPest('germ', 380); g.born = 1; g.stun = 5;
  p.in.x = 1; p.in.kickP = true; run(w, 0.2); p.in.x = 0;
  assert.ok(g.dead); assert.equal(p.stats.splats, 1);
  run(w, 0.6); p.x = 200; p.face = 1;
  const ammo = w.spawn('poop', 250, T.floorY); const g2 = w.spawnPest('germ', 520); g2.born = 1; g2.stun = 5; run(w, 0.05);
  p.in.kickP = true; run(w, 0.8);
  assert.ok(ammo.dead && g2.dead); assert.equal(p.stats.poopHits, 1);
  assert.ok(w.hurt(p, 'germ', 1)); assert.ok(!w.hurt(p, 'germ', 1)); assert.equal(p.hearts, T.maxHearts - 1);
});

test('an empty tummy costs hearts and the last one ends the day', () => {
  const { w, p } = room({}, { tummy: 0, hearts: 2 });
  run(w, 1.2); assert.equal(p.hearts, 1);
  const evs = run(w, T.starveEverySec + 0.1);
  assert.ok(w.over && !w.won); assert.equal(evs.find(e => e.type === 'dead').cause, 'hungry');
});

test('beeping while the teacher looks gets you confiscated', () => {
  const { w, p } = room({ day: 1 });
  w.look.state = 'look'; w.look.t = 2; p.in.beepP = true; run(w, 0.05);
  assert.equal(w.jail.who, 'pruitt'); assert.equal(p.stats.busted, 1);
  run(w, T.bustedSec + 0.1); assert.equal(w.jail, null);
});

test('at night one polite call is safe and mashing wakes Dad', () => {
  let { w, p } = room({ day: 3 }); summon(w, p); assert.equal(w.jail, null);
  ({ w, p } = room({ day: 3 }));
  run(w, 3, i => { if (i % 45 === 0) p.in.beepP = true; });
  assert.equal(w.jail?.who, 'dad');
});

test('pokes are telegraphed for long enough to walk away', () => {
  assert.ok(T.pokeWarnSec >= 0.8 && (T.pokeW / 2) / T.runSpeed < T.pokeWarnSec / 2);
  const { w, p } = room({ day: 2 }, { x: 400 }); w.poke(400);
  run(w, 0.4); const evs = types(run(w, 1, i => { p.in.x = i * dt < 0.3 ? 1 : 0; }));
  assert.ok(evs.includes('poke') && evs.includes('dodge')); assert.equal(p.hearts, T.maxHearts);
});

test('every crowd request can be fulfilled', () => {
  for (const k of Object.keys(TRICKS)) {
    const { w, p } = room({ day: 4, calm: false }, { zaps: 0, tummy: 95 }); w.calmOwner = false;
    w.forceTrick = k; w.show.gap = 0; const b = new Bot(w, p, { skill: 1 });
    const evs = types(run(w, 10.5, () => b.update(dt)));
    assert.ok(evs.includes('trickDone'), k);
  }
});

test('every mutation runs and several change the rules', () => {
  for (const m of MUTATIONS) {
    const w = new World({ seed: 9, day: 2, len: 15 }), p = w.add(makePet({ muts: [m.id] })), b = new Bot(w, p);
    run(w, 16, () => b.update(dt)); assert.ok(Number.isFinite(p.x) && p.score >= 0, m.id);
  }
  const { w, p } = room({}, { muts: ['ears'], x: 60 });
  p.in.jumpP = p.in.jump = true; run(w, 0.3); p.in.jumpP = true; assert.ok(types(run(w, 0.02)).includes('doubleJump'));
  assert.equal(maxZaps(makePet({ muts: ['antenna'] })), T.maxZaps + 2);
  const h = room({}, { muts: ['halo'] }); assert.ok(!h.w.hurt(h.p, 'germ', 1)); h.p.mercy = 0; assert.ok(h.w.hurt(h.p, 'germ', 1));
});

test('the opening lesson can be played through in both rooms', () => {
  for (const shape of Object.keys(ROOMS)) {
    const w = new World({ seed: 2, room: shape }), p = w.add(makePet()), b = new Bot(w, p);
    makeTutorial(w); for (let i = 0; i < 60 / dt && w.script; i++) { b.update(dt); run(w, dt); }
    assert.equal(w.script, null, shape); assert.ok(w.hackOn); assert.equal(p.hearts, T.maxHearts);
  }
});

test('each day is survivable by a decent player and identical for one seed', () => {
  const play = (day, seed) => { const w = new World({ seed, day }), p = w.add(makePet()), b = new Bot(w, p, { skill: 0.9, seed }); while (!w.over) { b.update(dt); w.step(dt); w.events.length = 0; } return w; };
  DAYS.forEach((d, i) => { for (const g of [...d.goals, ...d.alt]) assert.ok(GOALS[g], g); const w = play(i, 11); assert.ok(w.won, d.id); assert.ok(w.me.score > 2000); });
  assert.equal(play(1, 5).me.score, play(1, 5).me.score);
});

test('records, saved runs and names', () => {
  let r = bankRun(blank(), { score: 5000, won: true, trained: 9, form: 3, day: 4 });
  assert.ok(validRecord(r)); assert.equal(r.forms, 8);
  r = bankRun(r, { score: 9000, won: false, trained: 1, ranked: false }); assert.equal(r.best, 5000); assert.equal(r.total, 14000);
  assert.equal(bankParty(r, { score: 1e9, won: true }).party, LIMITS.party);
  assert.ok(!validRecord({ ...r, extra: 1 }) && !validRecord(null));
  const saved = JSON.parse(packRun({ seed: 5, day: 2, score: 100, muts: ['ears', 'horn'], wisdom: { meal: 0.4 }, hearts: 4, stats: { trained: 1, catches: 2, splats: 3, poops: 4, hacks: 5, stars: 6 }, retries: 0, ranked: true }));
  const known = MUTATIONS.map(m => m.id);
  assert.equal(unpackRun(saved, known).day, 2);
  for (const bad of [null, {}, { ...saved, muts: ['ears', 'ears'] }, { ...saved, day: 9 }, { ...saved, wisdom: { meal: 'x' } }]) assert.equal(unpackRun(bad, known), null);
  assert.equal(formName([]), 'Factory Default'); assert.match(formName(['ears', 'horn']), /Hopsalot, the Unmuted/);
  assert.equal(rankFor(0)[1], 'D'); assert.equal(rankFor(1e7)[1], 'S'); assert.equal(callsign('abc'), callsign('abc'));
  assert.equal(ICONS.length, 5);
});
