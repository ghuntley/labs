import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../../games/oauth2/js/sim.js';
import { Bot } from '../../games/oauth2/js/bot.js';
import { Coach } from '../../games/oauth2/js/coach.js';
import { T } from '../../games/oauth2/js/tuning.js';
import * as A from '../../games/oauth2/js/arena.js';
import { SHIFTS, RUSH, ERRANDS, SCOPES, judge, scopeMask, maskScopes } from '../../games/oauth2/js/content.js';

const DT = T.stepSec;
const CALM = { ...RUSH, rush: false, foes: {}, chain: 0, time: 0 };
function arena(cfg = {}) {
  const w = new World({ seed: 5, cfg: { ...CALM, ...cfg }, manual: true });
  const v = w.addValet();
  return { w, v };
}
const run = (w, sec, until) => { for (let i = 0; i < Math.round(sec / DT); i++) { w.step(DT); if (until?.()) return true; } return !until; };
const seen = (w, type) => w.events.filter(e => e.type === type);
const at = (v, p, dx = 0, dy = 0) => { v.x = p.x + dx; v.y = p.y + dy; v.vx = v.vy = 0; };
function start(w, v, { e = 0, mood = 0, pick, ...o } = {}) {
  const j = w.addJob({ e, mood, bribe: false, ...o });
  w.take(v, j);
  if (v.phase === 'draft') { v.offer.forEach((c, i) => { if (pick ? pick(c) : c.need) w.press(v, 'toggle', i); }); w.press(v, 'launch'); }
  return j;
}
function toCode(w, v, o) { start(w, v, o); at(v, A.GATE); assert.ok(run(w, 5, () => v.phase !== 'out' && v.phase !== 'consent')); }
function toWork(w, v, o) { toCode(w, v, o); at(v, v.door); assert.ok(run(w, 5, () => v.phase === 'work')); }
function collect(w, v) { for (let i = 0; i < 100 && v.phase === 'work'; i++) { const u = w.units.find(u => u.v === v && !u.done); at(v, u); w.step(DT); } }

test('content is consistent', () => {
  for (const e of ERRANDS) { assert.ok(e.scopes.length >= 1 && e.scopes.length <= 3); for (const s of e.scopes) assert.ok(SCOPES[s] && !SCOPES[s].wild, s); }
  assert.deepEqual(maskScopes(scopeMask(['mail:send', 'music:read'])), ['mail:send', 'music:read']);
  const e = ERRANDS[0];
  assert.ok(judge(e, ['photos:read'], 2).exact);
  assert.ok(judge(e, ['photos:read', 'music:read'], 1).allow);
  assert.ok(!judge(e, ['photos:read', 'music:read'], 2).allow);
  assert.ok(!judge(e, ['photos:read', 'account:admin'], 0).allow);
});

test('every station is reachable and every offer is answerable', () => {
  for (const p of [...A.SPOTS, ...A.VIP_SPOTS, ...A.SPAWNS, A.EXIT]) assert.ok(!A.blocked(p.x, p.y, T.bodyR), JSON.stringify(p));
  const { w } = arena();
  ERRANDS.forEach((errand, e) => {
    for (const bribe of [false, true]) {
      const o = w.makeOffer({ errand, bribe });
      assert.ok(o.length >= 3 && o.length <= 4);
      assert.equal(new Set(o.map(c => c.scope)).size, o.length);
      assert.deepEqual(o.filter(c => c.need).map(c => c.scope).sort(), [...errand.scopes].sort());
      assert.equal(o.filter(c => c.bribe).length, bribe ? 1 : 0);
    }
  });
});

test('movement: quick start, quicker stop, same distance at 30, 60, 120 and 144 Hz', () => {
  const go = dt => {
    const { w, v } = arena(); at(v, { x: 500, y: 330 }); v.ix = 1;
    w.step(dt); assert.ok(v.vx > 0, 'moves on the first step');
    const n = Math.round(0.5 / dt);
    for (let i = 1; i < n; i++) { w.step(dt); if (i * dt > T.accelSec + dt) assert.ok(Math.abs(v.vx - T.runSpeed) < 1); }
    const x = v.x; v.ix = 0; let t = 0;
    while (v.vx > 0) { w.step(dt); t += dt; }
    assert.ok(t <= T.brakeSec + dt * 1.5);
    return x;
  };
  const d = go(1 / 60);
  for (const hz of [30, 120, 144]) assert.ok(Math.abs(d - go(1 / hz)) < 8, `${hz} Hz`);
});

test('dash buffer honours presses just inside the window only', () => {
  for (const [early, fires] of [[T.dashBufferSec - 0.05, true], [T.dashBufferSec + 0.08, false]]) {
    const { w, v } = arena(); at(v, { x: 300, y: 400 }); v.ix = 1;
    assert.ok(w.press(v, 'dash'));
    run(w, T.dashSec + T.dashCooldownSec - early);
    w.events.length = 0; v.ix = -1;
    assert.equal(w.press(v, 'dash'), false);
    run(w, early + 0.05);
    assert.equal(seen(w, 'dash').length, fires ? 1 : 0);
  }
  const { w, v } = arena();
  w.press(v, 'dash'); run(w, 0.6); w.press(v, 'dash'); w.finish(true);
  assert.equal(v.dashBuf, 0); assert.equal(w.press(v, 'dash'), false);
});

test('the full flow: request, consent, code, exchange, access', () => {
  const { w, v } = arena();
  const j = w.addJob({ e: 17, mood: 1, bribe: false });
  at(v, j); w.step(DT);
  assert.equal(v.phase, 'draft');
  assert.equal(w.press(v, 'launch'), false, 'empty request refused');
  v.offer.forEach((c, i) => c.need && w.press(v, 'toggle', i));
  w.press(v, 'dash');
  assert.equal(v.phase, 'out');
  assert.equal(v.req.code_challenge_method, 'S256'); assert.ok(v.req.state && !JSON.stringify(v.req).includes(v.pkce.verifier));
  at(v, A.GATE); w.step(DT); assert.equal(v.phase, 'consent');
  run(w, 3, () => v.phase === 'back');
  assert.ok(v.code && !v.access);
  at(v, v.door); w.step(DT); assert.equal(v.phase, 'swap');
  run(w, 3, () => v.phase === 'work');
  assert.ok(v.access && v.refresh); assert.deepEqual([...v.granted].sort(), [...ERRANDS[17].scopes].sort());
  collect(w, v);
  assert.equal(v.phase, 'idle'); assert.equal(v.stats.jobs, 1); assert.equal(v.combo, 1); assert.ok(v.score > T.ptsJob);
  const wire = seen(w, 'wire').map(e => e.line).join('\n');
  for (const s of ['GET /authorize?response_type=code', '302 ', 'grant_type=authorization_code', 'code_verifier=', 'GET /photos → 200', 'POST /mail → 201']) assert.ok(wire.includes(s), s);
});

test('greedy requests are denied; incomplete ones come back for repair', () => {
  const { w, v } = arena();
  toCode(w, v, { mood: 2, extras: ['account:admin'], pick: c => c.need || c.scope === 'account:admin' });
  assert.equal(v.phase, 'idle'); assert.equal(v.stats.denied, 1); assert.equal(w.jobs.length, 1);
  assert.ok(seen(w, 'wire').some(e => e.line.includes('error=access_denied')));
  w.jobs = [];
  toCode(w, v, { e: 17, pick: c => c.scope === 'photos:read' });
  assert.equal(v.phase, 'draft'); assert.ok(w.hinted(v)); assert.equal(w.press(v, 'drop'), false);
  v.offer.forEach((c, i) => c.need && !c.on && w.press(v, 'toggle', i));
  assert.ok(w.press(v, 'launch'));
});

test('launch timing: boost only inside the window', () => {
  for (const [early, ok] of [[T.launchWindowSec - 0.1, true], [T.launchWindowSec + 0.15, false]]) {
    const { w, v } = arena(); start(w, v); at(v, A.GATE); w.step(DT);
    run(w, 3, () => v.consentLen - v.pt <= early); w.press(v, 'dash');
    run(w, 2, () => v.phase === 'back');
    assert.equal(seen(w, 'code')[0].perfect, ok);
  }
});

test('an expired code sends you round again', () => {
  const { w, v } = arena({ codeTtl: 3 });
  toCode(w, v); const first = v.code;
  run(w, 3.1);
  assert.equal(v.phase, 'out'); assert.equal(v.stats.expired, 1); assert.notEqual(v.code, first);
});

test('expired access gets 401 until refreshed; refresh rotates', () => {
  const { w, v } = arena({ tokenTtl: 6 });
  toWork(w, v);
  assert.equal(w.press(v, 'act'), false, 'no point refreshing a full token');
  const old = v.refresh;
  run(w, 6.1);
  assert.equal(seen(w, 'expiring').length, 1); assert.equal(seen(w, 'lapsed').length, 1);
  at(v, w.units[0]); w.step(DT);
  assert.equal(v.got, 0); assert.equal(seen(w, 'apierr')[0].error, 'invalid_token');
  assert.ok(w.press(v, 'act')); assert.equal(w.press(v, 'act'), false);
  run(w, T.refreshSec + 0.05);
  assert.equal(v.gen, 2); assert.notEqual(v.refresh, old); assert.equal(v.got, 1);
  assert.ok(w.tokenLeft(v) > 5);
});

test('visiting an uncovered vault answers 403', () => {
  const { w, v } = arena(); toWork(w, v);
  at(v, A.VAULTS[2], 0, 60); w.step(DT);
  assert.equal(seen(w, 'apierr')[0]?.error, 'insufficient_scope');
});

test('interception: fatal without PKCE, harmless with it', () => {
  for (const pkce of [false, true]) {
    const { w, v } = arena({ pkce });
    toCode(w, v); at(v, { x: 900, y: 400 });
    const f = w.addFoe('snoop', v, { x: 960, y: 400 }); f.scripted = true;
    run(w, 6, () => seen(w, pkce ? 'pkceheld' : 'breach').length);
    assert.equal(seen(w, 'snatch').length, 1);
    assert.equal(v.phase, pkce ? 'back' : 'out');
    assert.equal(v.stats.pkce, pkce ? 1 : 0);
  }
});

test('state check rejects injected codes', () => {
  for (const state of [false, true]) {
    const { w, v } = arena({ state });
    toCode(w, v); w.addFoe('forger', v); run(w, 0.5);
    at(v, v.door); w.step(DT);
    assert.equal(seen(w, 'statecheck')[0].ok, state);
    assert.equal(v.phase, state ? 'swap' : 'out');
  }
});

function robbed() {
  const s = arena({ tokenTtl: 30 }); toWork(s.w, s.v); at(s.v, { x: 800, y: 600 });
  const f = s.w.addFoe('bandit', s.v, { x: 900, y: 600 }); f.scripted = true;
  assert.ok(run(s.w, 5, () => s.v.stolen));
  return { ...s, f, token: s.v.access };
}
test('a stolen bearer token leaks until revoked', () => {
  const { w, v, token } = robbed();
  assert.equal(w.actFor(v), 'revoke');
  run(w, 8, () => v.stats.leaks > 0); assert.equal(v.stats.leaks, 1);
  w.press(v, 'act'); run(w, T.revokeSec + 0.05);
  assert.equal(w.auth.introspect(token).active, false); assert.equal(v.stolen, null);
  run(w, T.refreshSec + 0.05);
  assert.ok(w.auth.introspect(v.access).active); assert.notEqual(v.access, token);
});
test('catching the thief, or a friend catching them, also ends the leak', () => {
  for (const friend of [false, true]) {
    const { w, v, f, token } = robbed();
    const hero = friend ? w.addValet({ slot: 1 }) : v;
    run(w, 0.6); at(hero, f, -80, 0); hero.ix = 1; hero.iy = 0; hero.stunT = 0;
    w.press(hero, 'dash'); run(w, 0.3, () => !v.stolen);
    assert.equal(v.stolen, null); assert.equal(w.auth.introspect(token).active, false);
    assert.equal(hero.stats.assists, friend ? 1 : 0);
  }
});

test('bandits telegraph before lunging and respect the attacker limit', () => {
  const { w, v } = arena({ tokenTtl: 60 }); toWork(w, v); at(v, { x: 760, y: 560 }); v.mercyT = 0;
  for (let i = 0; i < 3; i++) w.addFoe('bandit', v, { x: 860 + i * 20, y: 560 + i * 30 });
  let windAt = null;
  for (let i = 0; i < 400 && !v.stolen; i++) {
    w.step(DT); assert.ok(w.attackers(v) <= T.maxAttackers);
    for (const e of w.events) { if (e.type === 'windup') windAt ??= e.t; if (e.type === 'lunge') assert.ok(e.t - windAt >= T.banditWindSec - 0.02); }
  }
  assert.ok(v.stolen);
});

test('follow-up errands reuse the same grant', () => {
  const { w, v } = arena({ chain: 1, tokenTtl: 60 }); toWork(w, v);
  const g = v.grant; let chained = false;
  for (let i = 0; i < 100 && v.phase === 'work'; i++) { at(v, w.units.find(u => !u.done)); w.step(DT); if (v.follow && v.phase === 'work') { chained = true; assert.equal(v.grant, g); } }
  assert.ok(chained); assert.equal(v.stats.jobs, 1);
});

test('every shift can be won and teaches its lesson', () => {
  const must = { errand: ['hello', 'work'], scopes: ['pick', 'own'], state: ['learn', 'held'], pkce: ['learn', 'held'], refresh: ['e', 'r'], bearer: ['st', 'rv'] };
  for (const cfg of SHIFTS) for (const seed of [1, 2, 3]) {
    const w = new World({ seed, cfg: { ...cfg } }), v = w.addValet();
    const hud = { keys: { dash: 'Space', act: 'R' }, say1(_, s) { assert.ok(!/undefined/.test(s)); this.coach = { s, t: 0, dur: 1 }; }, announce() {} };
    const c = new Coach(w, v, hud), b = new Bot(w, v, { skill: 0.7, seed, pace: 3, idle: 1.5 });
    while (!w.over && w.t < 300) { b.update(DT); w.step(DT); c.update(DT); for (let i = 0; i < w.events.length; i++) c.on(w.events[i]); w.events.length = 0; hud.coach = null; }
    assert.ok(w.won, `${cfg.id} seed ${seed}`);
    for (const k of must[cfg.id]) assert.ok(c.done.has(k), `${cfg.id}: ${k}`);
  }
});

test('same seed, same game', () => {
  const play = () => { const w = new World({ seed: 9, cfg: SHIFTS[5] }), v = w.addValet(), b = new Bot(w, v, { seed: 9 }); for (let i = 0; i < 2400; i++) { b.update(DT); w.step(DT); w.events.length = 0; } return [v.score, v.x, v.y, w.foes.length]; };
  assert.deepEqual(play(), play());
});

test('dashing clear just before a lunge is a close shave; leaving early is not', () => {
  for (const [lead, ok] of [[0.1, true], [0.5, false]]) {
    const { w, v } = arena({ tokenTtl: 60 }); toWork(w, v); at(v, { x: 800, y: 560 }); v.mercyT = 0;
    const f = w.addFoe('bandit', v, { x: 900, y: 560 });
    run(w, 3, () => f.mode === 'wind');
    run(w, 1, () => f.mt >= T.banditWindSec - lead);
    v.ix = 0; v.iy = -1; w.press(v, 'dash');
    run(w, 1.2, () => f.mode === 'rest');
    assert.equal(v.stolen, null);
    assert.equal(v.stats.perfects, ok ? 1 : 0);
  }
});
