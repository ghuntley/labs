import test from 'node:test';
import assert from 'node:assert/strict';
import { World, tier } from '../../games/enterprise-hell/js/sim.js';
import { Bot } from '../../games/enterprise-hell/js/bot.js';
import { T } from '../../games/enterprise-hell/js/tuning.js';
import { DEPTS, STARTS, PERKS, EVENTS, RANKS } from '../../games/enterprise-hell/js/content.js';
import { STAIRS_X, LIFT_X, EXEC, LOBBY, SPOT, STATION, MIN_X, MAX_X } from '../../games/enterprise-hell/js/building.js';
import { ICONS } from '../../games/enterprise-hell/js/icons.js';

const DT = 1 / 60;
function fresh(o = {}) { const w = new World({ seed: 42, dept: 0, start: 1, ...o }); w.s.plan = []; w.noAmbush = true; w.events.length = 0; return w; }
function run(w, sec, until) { for (let i = 0; i < sec * 60; i++) { w.step(DT); if (until?.()) return true; } return !until; }
const opt = (w, f) => { const i = w.dialog.options.findIndex(typeof f === 'string' ? o => o.id === f || o.label.includes(f) : f); assert.ok(i >= 0, `no option ${f} in ${w.dialog.options.map(o => o.label)}`); return i; };
const pick = (w, f) => assert.ok(w.choose(opt(w, f)), `could not choose ${f}`);
const settle = w => run(w, 20, () => w.mode !== 'busy');
const at = (w, f, x) => { w.s.p.f = f; w.s.p.x = x; w.travel = null; w.vx = 0; };
const free = (w, n) => { const [f, x] = w.post(n); n.sched = [{ a: 0, b: 999, k: 'desk', f, x }]; w.place(n); return n; };
const clearCal = w => { w.s.cal = []; for (const n of w.s.npcs) free(w, n); return w; };
function need(w, state) { const t = w.s.tasks[0], n = t.needs[0], top = w.s.topics[n.topic]; if (state) w.writeDoc(top, state); return { t, n, top }; }

test('every background and department starts somewhere distinct and playable', () => {
  const spots = new Set();
  STARTS.forEach((s, i) => DEPTS.forEach((d, j) => {
    const w = fresh({ start: i, dept: j });
    assert.equal(w.s.rank, s.rank); assert.equal(w.s.tasks.length, 1); assert.ok(w.canEnter(w.s.p.f)); assert.ok(w.boss());
    assert.ok(w.title().length > 3); spots.add(`${i}:${w.s.p.f}`);
    for (const n of w.s.tasks[0].needs) assert.notEqual(w.s.topics[n.topic].home, j, 'data always lives in another silo');
  }));
  assert.equal(new Set([...spots].map(s => s.split(':')[1])).size >= 4, true);
  for (const d of DEPTS) { assert.equal(d.titles.length, RANKS.length); assert.ok(ICONS[d.icon]); }
  for (const p of [...PERKS, ...Object.values(EVENTS)]) assert.ok(ICONS[p.icon], p.icon);
});

test('same seed, same career', () => {
  const play = () => { const w = new World({ seed: 9, start: 2, dept: 3 }); const b = new Bot(w); for (let i = 0; i < 4000; i++) { b.update(1 / 30); w.step(1 / 30); } return JSON.stringify(w.save()); };
  assert.equal(play(), play());
});

test('walking accelerates fast, stops faster and respects walls at any step rate', () => {
  const dist = hz => { const w = fresh(); at(w, 2, 400); w.input.x = 1; for (let i = 0; i < hz; i++) w.step(1 / hz); return w.s.p.x - 400; };
  const a = dist(30), b = dist(144); assert.ok(Math.abs(a - b) < 12, `${a} vs ${b}`);
  const w = fresh(); at(w, 2, 400); w.input.x = 1; w.step(DT); assert.ok(w.vx > 0, 'moves on the first frame');
  run(w, T.accelSec + 0.02); assert.ok(Math.abs(w.vx - w.speed()) < 1);
  w.input.x = 0; run(w, T.stopSec + 0.02); assert.equal(w.vx, 0);
  w.input.x = -1; run(w, 3); assert.equal(w.s.p.x, MIN_X);
});

test('power walk: burst, cooldown, buffering and cost', () => {
  const w = fresh(); at(w, 2, 400); w.s.p.face = 1;
  w.press('dash'); assert.equal(w.s.p.energy, 100 - T.dashEnergy); run(w, T.dashSec); assert.ok(w.s.p.x > 400 + T.dashSpeed * T.dashSec * 0.9);
  run(w, 1); w.press('dash'); run(w, T.dashCooldownSec - T.dashBufferSec - 0.1); w.press('dash'); run(w, T.dashBufferSec + 0.05);
  assert.ok(w.dashT <= 0 && w.events.filter(e => e.type === 'dash').length === 2, 'too early is dropped');
  run(w, 1); at(w, 2, 400); w.events.length = 0; w.press('dash'); run(w, T.dashCooldownSec - T.dashBufferSec / 2); w.press('dash'); run(w, T.dashBufferSec);
  assert.equal(w.events.filter(e => e.type === 'dash').length, 2, 'just inside the buffer fires');
  run(w, 1); w.s.p.energy = 0; w.events.length = 0; w.press('dash'); assert.equal(w.events[0].type, 'refuse');
});

test('stairs, lift and auto-routing cross floors; the executive floor is gated', () => {
  const w = clearCal(fresh());
  at(w, 2, STAIRS_X); w.press('up'); run(w, 1); assert.equal(w.s.p.f, 3);
  at(w, 3, LIFT_X); w.rideTo(0); run(w, 3); assert.equal(w.s.p.f, 0);
  assert.ok(w.walkTo(4, 1500)); assert.ok(run(w, 12, () => !w.auto && !w.travel)); assert.equal(w.s.p.f, 4); assert.ok(Math.abs(w.s.p.x - 1500) < 12);
  assert.equal(w.walkTo(EXEC, 500), false); assert.ok(w.events.some(e => e.type === 'denied'));
  w.s.rank = 3; assert.ok(w.walkTo(EXEC, 500)); run(w, 12, () => !w.auto && !w.travel); assert.equal(w.s.p.f, EXEC);
  w.s.timeline[w.s.day] = 'outage'; at(w, 3, LIFT_X); assert.equal(w.go('lift', 4), false);
  w.walkTo(5, 900); run(w, 15, () => !w.auto && !w.travel); assert.equal(w.s.p.f, 5, 'routes over the stairs during an outage');
});

test('red flags on a wiki page predict whether it is true', () => {
  const w = fresh(), tally = [[0, 0], [0, 0], [0, 0]]; let missing = 0;
  for (let i = 0; i < 4000; i++) { const t = w.s.topics[i % 30]; w.writeDoc(t); if (t.doc.state === 'missing') { missing++; continue; } if (t.doc.state === 'wrong') assert.notEqual(t.doc.says, t.home); else assert.equal(t.doc.says, t.home); tally[t.doc.flags.length][t.doc.state === 'good' ? 0 : 1]++; }
  tally.forEach(([g, b], k) => assert.ok(Math.abs(g / (g + b) - T.trustByFlags[k]) < 0.08, `flags ${k}: ${g / (g + b)}`));
  assert.ok(missing > 800);
});

test('following a wrong doc wastes a trip and reveals who knows', () => {
  const w = clearCal(fresh()), { t, n, top } = need(w, 'wrong');
  w.openDoc(t, n); pick(w, 'Follow'); const wrong = n.lead; assert.equal(wrong, top.doc.says);
  w.auto = null; at(w, DEPTS[wrong].floor, SPOT.silo - 40); const t0 = w.s.t;
  w.useSilo(wrong); settle(w);
  assert.ok(w.s.t - t0 >= T.wrongSiloMin - 1); assert.equal(w.s.stats.wrong, 1); assert.equal(n.got, false); assert.equal(n.seek, top.keeper);
  w.dialog = null; const k = w.npc(top.keeper); at(w, k.f, k.x); w.talk(k); pick(w, 'intel');
  assert.equal(n.lead, top.home); assert.ok(n.sure);
});

test('missing docs send you to a person, or to the Archive when they are gone', () => {
  const w = clearCal(fresh()), { t, n, top } = need(w, 'missing'); top.doc.hint = top.keeper;
  w.openDoc(t, n); assert.ok(w.dialog.doc.missing); assert.equal(w.goal(t).npc, top.keeper);
  w.dialog = null; w.removeNpc(w.npc(top.keeper)); assert.equal(w.goal(t).kind, 'archive');
  at(w, LOBBY, STATION.archive.x); w.useArchive(); pick(w, 'Dig up'); settle(w); assert.equal(n.lead, top.home); assert.ok(n.sure);
});

test('cross-checking exposes the truth and fixed pages stay true', () => {
  const w = clearCal(fresh()), { t, n, top } = need(w, 'wrong');
  w.openDoc(t, n); assert.equal(w.dialog.doc.truth, null); pick(w, 'Cross-check'); settle(w);
  assert.equal(w.dialog.doc.truth, false); assert.ok(!w.dialog.options.some(o => o.label.startsWith('Follow')));
  w.dialog = null; w.learn(n); const before = w.s.impact; w.fixDoc(top); assert.equal(top.doc.state, 'good'); assert.equal(top.doc.says, top.home); assert.ok(w.s.impact > before);
});

test('silos open to friends, favors, trades, tickets and sneaking', () => {
  const setup = () => { const w = clearCal(fresh({ start: 0 })); const q = need(w); w.learn(q.n); const d = q.top.home, o = w.staff(d, 'steward'); o.aff = 10; at(w, DEPTS[d].floor, SPOT.silo - 40); return { w, d, o, ...q }; };
  let s = setup(); s.w.useSilo(s.d); pick(s.w, 'ask'); assert.equal(s.n.got, false, 'strangers are refused');
  s = setup(); s.o.aff = 60; s.w.useSilo(s.d); pick(s.w, 'ask'); assert.ok(s.n.got); assert.ok(s.w.hasPass(s.d));
  s = setup(); s.w.useSilo(s.d); assert.equal(s.w.choose(opt(s.w, 'favor')), false); s.w.dialog = null; s.w.s.favors = 1; s.w.useSilo(s.d); pick(s.w, 'favor'); assert.ok(s.n.got); assert.equal(s.w.s.favors, 0);
  s = setup(); s.o.favor = { kind: 'help', text: 'help' }; s.w.useSilo(s.d); pick(s.w, 'quid'); pick(s.w, 'Deal'); settle(s.w); assert.ok(s.n.got);
  s = setup(); s.w.s.perks.push('fasttrack'); s.w.useSilo(s.d); pick(s.w, 'ticket'); assert.ok(s.n.ticket > s.w.abs); assert.ok(s.w.goal(s.t).wait);
  s.w.s.t = s.n.ticket + 1; s.w.step(DT); assert.ok(s.n.got);
  s = setup(); s.w.useSilo(s.d); assert.ok(s.w.dialog.options[opt(s.w, 'sneak')].off, 'guarded'); s.w.dialog = null;
  for (const n of s.w.s.npcs) if (n.dept === s.d) { n.sched = [{ a: 0, b: 999, k: 'lunch', f: LOBBY, x: 1100 }]; s.w.place(n); }
  assert.ok(s.w.sneakRisk(s.d) <= 0.1); s.w.r.chance = p => (p > 0.5); s.w.useSilo(s.d); pick(s.w, 'sneak'); settle(s.w); assert.ok(s.n.got);
});

test('desk work rewards timing, builds flow and punishes misses', () => {
  const w = clearCal(fresh()), t = w.s.tasks[0]; t.needs.forEach(n => (n.got = true)); t.need = 10000;
  at(w, w.desk.f, w.desk.x); w.startWork(t);
  w.work.cur = w.work.zone; w.hit(); const one = t.work; assert.ok(one >= T.perfectWorkMin);
  w.work.cur = (w.work.zone + 0.5) % 1; if (Math.abs(w.work.cur - w.work.zone) < 0.3) w.work.cur = w.work.zone > 0.5 ? 0 : 1; w.hit(); assert.equal(w.work.combo, 0); assert.equal(t.work, one);
  w.work.cur = w.work.zone; w.hit(); assert.equal(t.work, one, 'locked out briefly after a miss');
  w.work.lock = 0; for (let i = 0; i < T.flowCombo; i++) { w.work.cur = w.work.zone; w.hit(); } assert.ok(w.work.flow > 0);
  t.need = t.work + 1; run(w, 1); assert.equal(w.mode, 'walk'); assert.equal(w.stage(t), 'deliver');
});

test('meetings fill about half the calendar without overlapping', () => {
  for (let seed = 1; seed < 25; seed++) {
    const w = new World({ seed, start: 2 }); w.s.day = 2; w.s.timeline[2] = 'audit'; w.startDay();
    const share = w.booked() / T.dayMin; assert.ok(share > 0.42 && share < 0.6, `share ${share}`);
    w.s.cal.forEach((m, i) => { assert.ok(m.a >= 0 && m.b <= T.dayMin); if (i) assert.ok(m.a >= w.s.cal[i - 1].b); });
  }
});

test('attending pays, stances differ, and no-shows cost security', () => {
  const go = stance => { const w = fresh(); const m = w.s.cal[0]; w.s.cal = [m]; w.s.t = m.a; at(w, m.f, SPOT.room); for (const n of w.s.npcs) w.place(n); const o = w.npc(m.org), a0 = o.aff; w.s.p.energy = 50; w.press('act'); assert.equal(w.mode, 'meet'); w.setStance(stance); run(w, 20, () => w.mode !== 'meet'); return { w, m, vis: w.s.vis, aff: o.aff - a0, en: w.s.p.energy }; };
  const speak = go('speak'), net = go('network'), nod = go('nod');
  assert.equal(speak.m.state, 'done'); assert.ok(speak.vis > nod.vis * 2); assert.ok(net.aff > speak.aff); assert.ok(nod.en > speak.en);
  const w = fresh(), m = w.s.cal[0]; w.s.cal = [m]; const s0 = w.s.standing; w.s.t = m.b; w.step(DT); assert.equal(m.state, 'missed'); assert.ok(w.s.standing < s0);
  const v = fresh(), k = v.s.cal[1]; k.must = false; assert.ok(v.decline(k.id)); assert.equal(v.s.standing, T.standingStart - T.declineStanding); assert.equal(v.decline(v.s.cal[0].id), false, 'standup is mandatory');
});

test('being caught multitasking, and looking busy just in time', () => {
  for (const dodge of [false, true]) {
    const w = fresh(), m = w.s.cal[0], t = w.s.tasks[0]; t.needs.forEach(n => (n.got = true)); t.need = 1e4; w.s.t = m.a; at(w, m.f, SPOT.room); w.join(m); w.setStance('multi');
    assert.ok(run(w, 6, () => w.meet?.glare)); const s0 = w.s.standing; if (dodge) w.press('act'); run(w, 1.5);
    assert.equal(w.s.standing < s0, !dodge); assert.ok(t.work > 0);
  }
});

test('surprise invites land in free time and book the organiser', () => {
  const w = fresh(); w.s.cal = w.s.cal.slice(0, 1); w.s.t = 130; const m = w.surprise(); assert.ok(m); assert.ok(w.npc(m.org).sched.some(b => b.m === m.id));
});

test('a SaaS vendor kills the project unless stopped; pages can be salvaged', () => {
  let w = clearCal(fresh()); let t = w.s.tasks[0]; t.needs.forEach(n => (n.got = true)); t.work = t.need / 2;
  assert.ok(w.spawnVendor()); const seen = new Set(); for (let i = 0; i < 100; i++) { w.s.t = (w.s.vendor.fuse * i) / 100; const v = w.vendorPos(); seen.add(v.f); assert.ok(v.x >= MIN_X && v.x <= MAX_X && v.f < EXEC); }
  assert.equal(seen.size, 5); w.s.t = w.s.vendor.fuse; w.step(DT);
  assert.equal(w.s.tasks.length, 0); assert.equal(w.dialog.kind, 'saas'); assert.equal(w.s.pages.length, T.salvagePages);
  pick(w, 'migration'); assert.equal(w.s.tasks[0].kind, 'mig'); assert.equal(w.stage(w.s.tasks[0]), 'work');
  const pg = w.s.pages[0]; at(w, pg.f, pg.x); run(w, 1); assert.ok(w.s.impact > 0);
  w = clearCal(fresh()); w.spawnVendor(); w.s.favors = 1; w.confront(); pick(w, 'misdirect'); assert.equal(w.s.vendor, null); assert.equal(w.s.tasks.length, 1); assert.equal(w.s.stats.blocked, 1);
});

test('colleagues keep real schedules and walk between them', () => {
  const w = new World({ seed: 5 }); w.s.day = 2; w.startDay(); w.s.plan = []; w.noAmbush = true;
  for (const n of w.s.npcs) { assert.equal(n.sched[0].a, 0); n.sched.forEach((b, i) => { assert.ok(b.b > b.a); if (i) assert.equal(b.a, n.sched[i - 1].b); }); assert.ok(n.sched.at(-1).b >= T.dayMin); }
  const n = w.s.npcs.find(n => n.sched.some(b => b.k === 'lunch' && b.b - b.a >= 45)), L = n.sched.find(b => b.k === 'lunch');
  w.s.cal.forEach(m => (m.state = 'declined')); w.s.t = L.a - 8; for (const q of w.s.npcs) w.place(q);
  run(w, 14, () => n.act === 'lunch'); assert.equal(n.f, LOBBY); assert.equal(n.act, 'lunch');
});

test('relationships grow with coffee, chat and favors, with diminishing returns', () => {
  const w = clearCal(fresh()), n = w.staff(2, 'peer'); n.aff = 20; n.favor = { kind: 'fetch', dept: 3, x: 600, text: 'fetch' }; at(w, n.f, n.x - 40);
  w.talk(n); pick(w, 'chat'); settle(w); const a1 = n.aff - 20; w.talk(n); pick(w, 'chat'); settle(w); assert.ok(n.aff - 20 - a1 < a1);
  w.s.p.coffees = 1; w.talk(n); pick(w, 'gift'); assert.equal(w.s.p.coffees, 0);
  w.talk(n); pick(w, 'favor'); at(w, DEPTS[3].floor, 600); w.step(DT); assert.ok(n.favor.ready);
  at(w, n.f, n.x); w.talk(n); pick(w, 'favorDone'); assert.equal(w.s.favors, 1); assert.ok(tier(n.aff) >= 2); assert.ok(w.backers().includes(n));
});

test('people are fired, hand over notes, and are replaced by new hires', () => {
  const w = clearCal(fresh()), { n: q, top } = need(w, 'missing'), k = w.npc(top.keeper); k.aff = 60; const count = w.s.npcs.length;
  w.fire(k); assert.ok(k.out); assert.ok(!w.backers().includes(k));
  at(w, k.f, k.x); w.talk(k); pick(w, o => o.hot); assert.ok(q.sure); assert.equal(w.s.favors, 1);
  w.s.cal = []; run(w, 60, () => !w.npc(k.id)); assert.equal(w.npc(k.id), undefined, 'walked out of the building');
  w.endDay(); w.nextDay(); w.endDay(); w.nextDay();
  assert.ok(w.s.stats.hired >= 1); assert.ok(w.s.npcs.some(n => n.hired > 0 && n.dept === k.dept && n.slot === k.slot)); assert.ok(w.s.npcs.length >= count - 1);
});

test('you can save a marked colleague, and managers choose their hires', () => {
  const w = clearCal(fresh({ start: 4, dept: 1 })), n = w.staff(1, 'peer');
  w.s.plan = [{ at: 1, k: 'warnCut', id: n.id }, { at: 100, k: 'fire', id: n.id }]; run(w, 1); assert.equal(n.marked, 0);
  w.s.favors = 1; at(w, n.f, n.x); w.talk(n); pick(w, 'vouch'); w.s.t = 101; w.step(DT); assert.ok(!n.out);
  w.fire(n); w.endDay(); w.s.timeline[1] = 'hiring'; w.nextDay(); w.s.plan = w.s.plan.filter(p => p.k === 'loop');
  assert.ok(run(w, 10, () => w.dialog?.kind === 'hire')); assert.equal(w.dialog.options.length, 3); assert.equal(w.closeDialog(), false);
  w.choose(0); assert.ok(w.s.npcs.some(q => q.perk && q.dept === 1));
});

test('the timeline always has its milestones and a reorg moves data', () => {
  const w = fresh(); assert.equal(w.s.timeline.length, T.days); assert.equal(w.s.timeline[0], 'onboard'); assert.equal(w.s.timeline.at(-1), 'review'); assert.equal(new Set(w.s.timeline).size, T.days);
  const before = w.s.topics.map(t => t.home); w.reorg(); assert.ok(w.s.topics.some((t, i) => t.home !== before[i]));
  for (const t of w.s.topics) if (t.doc.state !== 'missing') assert.equal(t.doc.state === 'good', t.doc.says === t.home);
});

test('promotion needs impact, visibility and backers, grants a perk and ends at the top', () => {
  const w = clearCal(fresh()), q = w.req(); w.s.impact = q.impact; w.s.vis = q.vis; for (const n of w.s.npcs) n.aff = 0;
  assert.equal(w.canPromote(), false); w.s.npcs[3].aff = 55; assert.ok(w.canPromote());
  const b = w.boss(); at(w, b.f, b.x); w.talk(b); pick(w, 'promo'); w.choose(0);
  assert.equal(w.s.rank, 2); assert.equal(w.dialog.kind, 'promoted'); assert.equal(w.dialog.options.length, 3); w.choose(1); assert.equal(w.s.perks.length, 1);
  w.s.rank = 4; for (const n of w.s.npcs) n.aff = 90; w.s.impact = w.s.vis = 9999; assert.equal(w.boss().role, 'ceo'); w.promote('vis');
  assert.equal(w.s.phase, 'over'); assert.equal(w.s.result.how, 'won');
});

test('late work pays half, and an unrecovered performance plan ends in dismissal', () => {
  const w = clearCal(fresh()), t = w.s.tasks[0]; w.s.t = 0; t.start = -1000; t.due = -1; assert.equal(w.reward(t), Math.round(t.impact * T.lateMult));
  w.gain('standing', -500); assert.ok(w.s.pip); w.dialog = null; w.s.tasks = [];
  w.endDay(); assert.equal(w.s.phase, 'night'); w.nextDay(); w.s.standing = 5; w.endDay(); assert.equal(w.s.result.how, 'fired');
});

test('a saved career resumes', () => {
  const w = new World({ seed: 3 }); const b = new Bot(w); for (let i = 0; i < 3000; i++) { b.update(1 / 30); w.step(1 / 30); }
  const v = new World({ save: w.save() }); for (const m of v.s.cal) if (m.state === 'in') m.state = 'left';
  const c = new Bot(v); for (let i = 0; i < 3000; i++) { c.update(1 / 30); v.step(1 / 30); } assert.ok(v.abs > w.abs);
});

test('careers are winnable from every background and state stays bounded', () => {
  let wins = 0;
  STARTS.forEach((_, i) => {
    const w = new World({ seed: 100 + i, start: i, dept: i }); const b = new Bot(w, { skill: 0.9 });
    for (let k = 0; k < 40000 && w.s.phase !== 'over'; k++) {
      b.update(1 / 20); w.step(1 / 20); w.events.length = 0;
      if (k % 200 === 0) { const s = w.s; assert.ok(s.p.energy >= 0 && s.p.energy <= 100 && s.standing >= 0 && s.standing <= 100 && s.impact >= 0 && s.vis >= 0); assert.ok(s.tasks.length <= w.maxTasks); assert.ok(s.npcs.length <= 23 && s.npcs.length > 12); assert.ok(Number.isFinite(s.p.x)); }
    }
    assert.equal(w.s.phase, 'over'); assert.ok(w.s.promos >= 1, STARTS[i].id); if (w.s.result.how === 'won') wins++;
  });
  assert.ok(wins >= 2, `only ${wins} wins`);
});

test('in live play the cancellation notice waits a beat and holds input', () => {
  const w = clearCal(fresh()); w.holdNotices = true; w.cancel(w.s.tasks[0], 0, true);
  assert.equal(w.dialog, null); assert.equal(w.walkTo(3, 500), false);
  run(w, T.noticeDelaySec - 0.1); assert.equal(w.dialog, null); run(w, 0.2); assert.equal(w.dialog.kind, 'saas');
});
