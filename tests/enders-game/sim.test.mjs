import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { compileAll, lines, SPEAKERS } from './story/compile.mjs';
import { CHAPTERS, SCENES, sceneById, loadScene, linesOf, blank, validSave, record, isDone, countDone, resumeAt, chapterDone, bookmark, started } from '../../games/enders-game/js/campaign.js';
import { Game, NO_INPUT, modelsIn } from '../../games/enders-game/js/sim.js';
import { ENGINES, makeFold, trace } from '../../games/enders-game/js/engines.js';
import { Battle, MISSIONS as BATTLES, ROOM } from '../../games/enders-game/js/battle.js';
import { Fleet, MISSIONS as FLEETS } from '../../games/enders-game/js/fleet.js';
import { Bot } from '../../games/enders-game/js/bot.js';
import { T, FEEL, DIFFICULTY } from '../../games/enders-game/js/tuning.js';
import { CAPTION, dress, isRadio } from '../../games/enders-game/js/cast.js';
import { TRACKS } from '../../games/enders-game/js/tracks.js';
import { LOOKS } from '../../games/enders-game/js/looks.js';
import { buildLayout, SET_NAMES } from '../../games/enders-game/js/places.js';
import { decode } from '../../games/enders-game/js/pack.js';
import { rng } from '../../games/enders-game/js/util.js';
import { cuesFor } from '../../games/enders-game/js/audio.js';

const game = f => new URL(`../../games/enders-game/${f}`, import.meta.url);
const asset = f => game(`assets/${f}`);
const ALL = await Promise.all(SCENES.map(s => loadScene(s.i)));
const layouts = {};
const make = (id, o = {}) => { const s = ALL[sceneById(id).i]; return new Game(s, { layout: layouts[s.set + s.look] ||= buildLayout(s.set, s.look), ...o }); };
const I = o => ({ ...NO_INPUT, ...o });
const run = (g, sec, inp = NO_INPUT, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) g.step(1 / hz, typeof inp === 'function' ? inp(g) : inp); };
function play(g, limit = 600, o = {}, hz = 60) { const b = new Bot(g, { talkS: 0.05, ...o }); for (let i = 0; i < limit * hz && !g.done; i++) { g.step(1 / hz, b.think(1 / hz)); g.events.length = 0; } g.bot = b; return g; }
function until(g, f) { const b = new Bot(g, { talkS: 0.05 }); for (let i = 0; i < 60000 && !f(g) && !g.done; i++) g.step(1 / 60, b.think(1 / 60)); assert.ok(f(g), 'reached'); g.events.length = 0; return g; }
const at = (id, kind, o) => until(make(id, o), g => g.game && g.phase === 'play' && (!kind || g.def.id === kind || g.game.kind === kind));
const walk = (body, f) => { for (const b of body) { if (b.opts) b.opts.forEach(o => walk(o.body, f)); else f(b); } };
const commands = s => { const out = []; for (const st of s.steps) { if (st.body) walk(st.body, b => b.c && out.push(b)); for (const sp of st.spots || []) walk(sp.body, b => b.c && out.push(b)); } return out; };

// A bare host for one engine.
const host = (o = {}) => ({ fails: 0, diff: DIFFICULTY.normal, courage: 0, quick: 1, p: { x: 0, y: 0, z: 0, yaw: 0 }, stats: { perfect: 0, gates: 0 }, ev: [], sig: [], emit(type, e) { this.ev.push({ type, ...e }); }, add() {}, signal(n) { this.sig.push(n); }, ...o });
const battle = (m, over, o) => new Battle(host(o), { engine: 'battle', id: m, cfg: { m, over }, cues: [] });
const fleet = (m, o) => new Fleet(host(o), { engine: 'fleet', id: m, cfg: { m }, cues: [] });
const tick = (e, sec, inp = {}, hz = 60) => { for (let i = 0; i < Math.round(sec * hz) && !e.over; i++) e.step(1 / hz, typeof inp === 'function' ? inp(e) : inp); };
const saw = (e, type) => e.g.ev.some(x => x.type === type);
// An empty room with one motionless enemy straight ahead.
function duel(d = 10, over = {}) {
  const B = battle('rabbit', { stars: 'none', allies: 0, foes: 1, ...over });
  Object.assign(B.me, { x: 0, y: 0, z: 0 }); B.yaw = Math.PI; B.pitch = 0;
  const u = B.units[1]; Object.assign(u, { x: 0, y: 0, z: -d, gx: 0, gy: 0, gz: -d, hop: 1e9, rest: 1e9 });
  return [B, u];
}

test('compiled chapters match their sources', () => {
  for (const ch of compileAll()) assert.ok(readFileSync(game(`story/ch${ch.n}.js`), 'utf8').includes(JSON.stringify(ch)), `chapter ${ch.n} is stale: run node tests/enders-game/story/compile.mjs`);
  assert.equal(CHAPTERS.length, 15);
  for (const c of CHAPTERS) assert.equal(new Set(c.scenes.map(s => s.id)).size, c.scenes.length);
});

test('every line is directed and voiced', () => {
  const cast = JSON.parse(readFileSync(new URL('./voice/cast.json', import.meta.url)));
  const alias = { think: 'ender', vthink: 'val', old: 'mazer', levy: 'officer', official: 'pace', monitor: 'nurse', radio: 'dap', game: 'imbu' };
  for (const ch of compileAll()) {
    const index = JSON.parse(readFileSync(asset(`voice/ch${ch.n}.json`), 'utf8')), size = statSync(asset(`voice/ch${ch.n}.bin`)).size;
    for (const l of lines(ch)) {
      assert.ok(l.dir.note, `no direction for: ${l.t}`);
      assert.ok(cast[alias[l.w] || (isRadio(l.w) ? l.w.slice(1) : l.w)], `no voice for ${l.w}`);
      assert.ok(!/[{}[\]<>]/.test(l.t), l.t);
      const e = index[l.v]; assert.ok(e, `no recording for: ${l.t}`);
      const [off, len, dur, env] = e;
      assert.ok(off >= 0 && len > 500 && off + len <= size);
      assert.ok(dur > 0.3 && dur < 40 && Math.abs(env.length - dur * 25) < 3, `${l.t}: ${dur}s`);
    }
  }
});

test('scenes are well formed and their assets exist', () => {
  assert.ok(SCENES.length <= 120);
  const kit = new Set();
  for (const f of readdirSync(asset('kit'))) { const b = gunzipSync(readFileSync(asset('kit/' + f))); for (const k in decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)).models) kit.add(k); }
  const audio = readFileSync(game('js/audio.js'), 'utf8'), kinds = new Set(), checked = new Set();
  const body = m => assert.ok(existsSync(asset(`cast/${m}.bin`)) && existsSync(asset(`cast/${m}.webp`)), m);
  const check = (L, key) => {
    if (checked.has(key)) return; checked.add(key);
    assert.ok(audio.includes(`${L.amb}: [`), `${key}: ambience ${L.amb}`);
    for (const it of L.items) { if (!it.prim) assert.ok(kit.has(it.m), `${key}: no model ${it.m}`); assert.ok([it.x, it.y, it.z].every(Number.isFinite), `${key}: ${it.m}`); }
    for (const e of L.extras) if (e.m) assert.ok(kit.has(e.m), `${key}: no model ${e.m}`);
    for (const c of L.crowd) body(c.model);
    for (const [n, m] of Object.entries(L.marks)) if (m.seat === undefined && m.y === undefined) { const q = L.confine({ x: m.x, z: m.z }, 0.25); assert.ok(Math.hypot(q.x - m.x, q.z - m.z) < 0.05, `${key}: mark ${n} is blocked`); }
  };
  for (const s of ALL) {
    const g = make(s.key), L = g.L, who = new Set([s.play.who, ...s.cast.map(c => c.who)]);
    assert.ok(LOOKS[`${s.set}.${s.look}`] || LOOKS[s.set], `${s.key}: look ${s.set}.${s.look}`);
    assert.ok(TRACKS[s.music], `${s.key}: music ${s.music}`);
    const mark = m => assert.ok(L.marks[m] || who.has(m), `${s.key}: no mark ${m}`);
    mark(s.play.at); s.cast.forEach(c => mark(c.at));
    for (const { c, a } of commands(s)) {
      if (c === 'show') { who.add(a[0]); mark(a[2]); }
      if (['go', 'move', 'put'].includes(c)) { assert.ok(who.has(a[0]), `${s.key}: ${a[0]}`); mark(a[1]); }
      if (['hide', 'pose', 'act'].includes(c)) assert.ok(who.has(a[0]), `${s.key}: ${a[0]}`);
      if (c === 'follow') for (const w of a) assert.ok(who.has(w), `${s.key}: ${w}`);
      if (c === 'music') assert.ok(TRACKS[a[0]], a[0]);
      if (c === 'sfx') { assert.ok(CAPTION[a[0]] && audio.includes(`case '${cuesFor(g, { type: 'sfx', n: a[0] })[0][0]}'`), a[0]); }
      if (c === 'cam' && a[0] !== 'off') assert.ok(L.cams[a[0]], a[0]);
      if (c === 'look') assert.ok(LOOKS[`${s.set}.${a[0]}`] || (a[0] === 'default' && LOOKS[s.set]));
      if (c === 'fx' && a[0] === 'transform') assert.ok(L.marks[a[1]], a[1]);
      if (c === 'fx' && a[0] === 'reveal') assert.ok(L.revealAt);
    }
    assert.ok(s.steps.length <= 31);
    for (const st of s.steps) {
      assert.ok((st.spots || []).length <= 10 && (st.body || []).length <= 255);
      for (const sp of st.spots || []) { mark(sp.at); assert.ok(sp.label); }
      if (st.k !== 'game') continue;
      assert.ok(ENGINES[st.engine] && st.tip && st.title, st.id); kinds.add(st.engine);
      if (st.engine === 'quiz') { assert.ok(st.asks.length >= 2); for (const q of st.asks) assert.ok(q.a.length <= 4); }
      if (st.engine === 'battle') { assert.ok(BATTLES[st.cfg.m]); assert.equal(s.set, 'battle'); }
      if (st.engine === 'fleet') { assert.ok(FLEETS[st.cfg.m]); assert.ok(s.set === 'sim' || L.stage); }
      if (st.cfg.fight) assert.ok(who.has(st.cfg.fight));
    }
    for (const [w, m] of modelsIn(s)) body(dress(w, m, s.set).body);
    check(L, `${s.set}.${s.look}`);
    for (const l of linesOf(s)) assert.ok(l.w in SPEAKERS);
  }
  for (const n of SET_NAMES) check(buildLayout(n), `${n}.default`);
  check(buildLayout('sim', 'arcade'), 'sim.arcade');
  for (const m of ['star', 'fighter', 'drone', 'starship', 'hiveship', 'asteroid', 'asteroid2', 'mine', 'wolf', 'rock3', 'copter', 'rotor']) assert.ok(kit.has(m), m);
  for (const m of ['flashender', 'flasha', 'flashb', 'flashc', 'flashd', 'soldier']) body(m);
  for (const o of Object.values(LOOKS)) if (o.env) assert.ok(existsSync(asset(`env/${o.env}.bin`)), o.env);
  assert.equal(kinds.size, 8);
  for (const t in TRACKS) assert.ok(existsSync(asset(`audio/${t}.mp3`)), t);
});

test('the whole book can be played from start to finish', () => {
  let save = blank();
  for (const s of SCENES) {
    const g = play(make(s.key), 900, { secrets: true });
    assert.ok(g.done, `${s.key} not finished in ${g.mode}`);
    assert.ok(!g.bot.rescued, `${s.key}: a place could not be reached on foot`);
    assert.ok(g.score >= T.scoreClear && g.score <= T.maxScore);
    const heard = new Set(g.heard.map(l => l.v));
    for (const st of g.scene.steps) for (const c of [...(st.cues || []), ...Object.values(st.on || {}).flat()]) assert.ok(heard.has(c.v), `${s.key}: never heard: ${c.t}`);
    save = record(save, s.i, g.score, g.stats); assert.ok(validSave(save));
  }
  assert.equal(countDone(save), SCENES.length); assert.equal(resumeAt(save), SCENES.length - 1);
  assert.equal(chapterDone(save, CHAPTERS[0]), CHAPTERS[0].scenes.length);
});

test('challenges can be won on every difficulty', () => {
  for (const difficulty of ['story', 'hard']) for (const s of ALL) if (s.steps.some(st => st.k === 'game')) assert.ok(play(make(s.key, { difficulty, quick: 4 })).done, `${s.key} on ${difficulty}`);
});

test('saves are validated', () => {
  assert.ok(validSave(blank())); assert.ok(isDone(record(blank(), 95, 10), 95));
  for (const d of [null, [], {}, { ...blank(), at: 120 }, { ...blank(), best: -1 }, { ...blank(), done: [0] }, { ...blank(), x: 1 }, { ...blank(), total: 1.5 }]) assert.ok(!validSave(d));
  assert.equal(record(blank(), 0, 1e9).best, T.maxScore);
});

test('dialogue waits for the voice, advances, branches and skips', () => {
  const g = make('1-class', { voiceLen: () => 3 });
  const first = g.line; assert.equal(g.talk.dur, 3);
  run(g, 3 + T.lineGapS - 0.1); assert.equal(g.line, first);
  run(g, 0.2); assert.notEqual(g.line, first);
  g.auto = false; const held = g.line; run(g, 10); assert.equal(g.line, held);
  g.advance(); assert.notEqual(g.line, held);
  g.skipTalk(); assert.equal(g.mode, 'walk');
  const k = until(make('6-table', { auto: false }), g => g.talk?.ask);
  run(k, 5); assert.ok(k.talk.ask); k.choose(9); assert.ok(k.talk.ask);
  const want = k.talk.ask.opts[1].body.find(b => b.t); k.choose(1); run(k, 3); assert.equal(k.line, want);
});

test('movement answers quickly at any frame rate', () => {
  const dist = [];
  for (const hz of [30, 60, 144]) {
    const g = until(make('15-colony'), g => g.mode === 'walk'); g.placeAt(g.p, 0, 0, Math.PI); const x = g.p.x, z = g.p.z;
    run(g, T.accelS + 0.05, I({ mz: 1, yaw: g.p.yaw }), hz); assert.ok(g.p.speed > T.runMps * 0.9, `speed at ${hz}`);
    run(g, 0.5, I({ mz: 1, yaw: g.p.yaw }), hz); run(g, T.stopS + 0.15, NO_INPUT, hz); assert.ok(g.p.speed < 0.05);
    dist.push(Math.hypot(g.p.x - x, g.p.z - z));
  }
  assert.ok(Math.max(...dist) - Math.min(...dist) < 0.3, dist.join());
});

test('an early press is remembered briefly and a stray one is refused', () => {
  const g = until(make('15-colony'), g => g.mode === 'walk');
  g.step(1 / 60, I({ actP: true })); assert.ok(g.buf > 0);
  run(g, T.bufferMs / 1000 + 0.05); assert.ok(g.events.some(e => e.type === 'deny'));
  const sp = g.target, q = g.spotPos(sp);
  g.step(1 / 60, I({ actP: true })); g.placeAt(g.p, q.x, q.z); g.step(1 / 60);
  assert.ok(sp.done, 'buffered press lands');
});

// ------------------------------------------------------------------ the Battle Room
test('battle: launching, charges, coyote time and buffering', () => {
  const [B] = duel(25);
  B.step(1 / 60, { launchP: true }); assert.equal(B.charges, T.launchCharges - 1); assert.ok(B.me.vz < -T.launchMps * 0.9);
  B.step(1 / 60, { launchP: true }); assert.equal(B.charges, 0);
  B.step(1 / 60, { launchP: true }); assert.ok(B.lbuf > 0); tick(B, T.bufferMs / 1000 + 0.05); assert.ok(saw(B, 'deny'));
  // a press just before a charge returns still counts
  B.recharge = T.launchRechargeS - 0.1; B.step(1 / 60, { launchP: true }); tick(B, 0.15); assert.equal(B.g.ev.filter(e => e.type === 'launch').length, 3);
  // just off a wall the push is still free; a moment later it is not
  for (const [late, free] of [[T.launchCoyoteMs / 1000 - 0.08, true], [T.launchCoyoteMs / 1000 + 0.08, false]]) {
    const [C] = duel(25); C.me.x = ROOM.x - 1; C.step(1 / 60, {}); C.me.x = 0; tick(C, late); C.step(1 / 60, { launchP: true });
    assert.equal(C.g.ev.find(e => e.type === 'launch').surf, free);
  }
});

test('battle: momentum is the same at any frame rate and walls hold', () => {
  const d = [30, 60, 144].map(hz => { const [B] = duel(25); tick(B, 1, { mz: 1 }, hz); return -B.me.z; });
  assert.ok(Math.max(...d) - Math.min(...d) < 0.4, d.join());
  const [B] = duel(25); tick(B, 12, { mx: 1, my: 0.5 }); assert.ok(Math.abs(B.me.x) <= ROOM.x && Math.abs(B.me.y) <= ROOM.y);
  const C = battle('rabbit'); const s = C.stars[4];
  assert.ok(!C.sees({ x: s.x, y: s.y, z: s.z + 8 }, { x: s.x, y: s.y, z: s.z - 8 }), 'stars block sight');
  const u = { x: s.x + s.hx, y: s.y, z: s.z, vx: -5, vy: 0, vz: 0 }; C.collide(u); assert.ok(u.x >= s.x + s.hx + T.brBodyM - 1e-6 && u.vx > 0);
});

test('battle: the beam freezes faster up close, forgives near misses and overheats', () => {
  const time = d => { const [B, u] = duel(d); let t = 0; while (!u.out && t < 10) { B.step(1 / 60, { act: true }); t += 1 / 60; } assert.equal(B.over, 'won'); return t; };
  assert.ok(time(6) < time(28));
  const off = (deg, assist) => { const [B] = duel(20); B.yaw = Math.PI + deg * Math.PI / 180; B.step(1 / 60, { assist }); return !!B.lock; };
  assert.ok(off(4)); assert.ok(!off(10)); assert.ok(off(10, true)); assert.ok(!off(25, true));
  const [B] = duel(20); B.yaw = 0; tick(B, 1 / T.heatPerS + 0.1, { act: true }); assert.ok(B.hot && !B.firing);
  tick(B, 2.5); assert.ok(!B.hot || B.heat < 0.4); B.step(1 / 60, { act: true }); assert.ok(B.firing);
});

test('battle: shield, spin, mercy and the last sliver', () => {
  const took = (f, from = { x: 0, y: 0, z: -10 }) => { const [B] = duel(); f(B); B.hurt(0.2, from); return B.me.hp; };
  const plain = took(() => {});
  assert.ok(took(B => B.step(1 / 60, { shieldP: true })) < plain * 0.5);
  assert.equal(took(B => B.step(1 / 60, { shieldP: true }), { x: 0, y: 0, z: 10 }), plain, 'no cover from behind');
  assert.ok(took(B => B.step(1 / 60, { spinP: true })) < plain * 0.3);
  const [B] = duel(); B.step(1 / 60, { spinP: true }); B.step(1 / 60, { spinP: true }); assert.ok(saw(B, 'deny'));
  B.me.hp = 0.85; B.spinT = 0; B.hurt(0.1); assert.ok(B.me.hp < 0.95);
  B.hurt(5); assert.ok(B.me.out); assert.equal(B.lives, B.maxLives - 1);
  B.step(1 / 60, { launchP: true }); assert.equal(B.charges, T.launchCharges, 'no launching while frozen');
  tick(B, T.thawS + 0.1); assert.ok(!B.me.out); B.hurt(0.5); assert.equal(B.me.hp, 0, 'mercy after thawing');
  tick(B, T.hurtDelayS); B.hurt(0.5); tick(B, T.hurtDelayS + 3); assert.equal(B.me.hp, 0, 'suits thaw out of fire');
  const [S, f] = duel(12, { ambush: true, foes: 2 }); Object.assign(S.units[2], { x: 0.5, y: 0, z: -4, out: true });
  S.hurt(0.2, f); assert.ok(S.me.hp < plain * 0.5, 'a frozen soldier gives cover');
  for (let i = 0; i < 5; i++) { B.me.out = false; B.me.mercy = 0; B.hurt(5); } assert.equal(B.over, 'lost'); assert.ok(B.why);
});

test('battle: enemies warn first, wait at the start and take turns', () => {
  const B = battle('salamander'); B.g.god = true; let most = 0;
  tick(B, T.foeGraceS - 0.1); assert.ok(!saw(B, 'aimed'));
  tick(B, 20, e => { most = Math.max(most, e.units.filter(u => u.tgt === e.me && !u.out).length); return {}; });
  assert.ok(saw(B, 'aimed')); assert.ok(most >= 1 && most <= T.foeTokens, String(most));
});

test('battle: orders and the gate', () => {
  const B = battle('rabbit'); B.step(1 / 60, { order: 3 }); assert.equal(B.order, 3);
  const G = B.gate(0);
  for (const u of B.units) if (u.side) { u.rest = 1e9; } else Object.assign(u, { x: G.x, y: G.y, z: G.z + 1 });
  tick(B, T.gateHoldS + 0.5, e => { for (const u of e.units) if (!u.side) Object.assign(u, { x: G.x, y: G.y, z: G.z + 1 }); return {}; });
  assert.equal(B.over, 'won');
  const C = battle('salamander'); C.step(1 / 60, { order: 3 }); assert.equal(C.order, 0); assert.ok(saw(C, 'deny'));
});

test('battle: the formation goes around the wall and rushes the gate together', () => {
  const B = battle('griffin'); B.g.god = true;
  const mates = () => B.units.filter(u => !u.side && !u.me && !u.out), gap = (u, p) => Math.hypot(u.x - p.x, u.y - p.y, u.z - p.z);
  tick(B, 23, e => {
    if (!e.stage) { assert.ok(!e.inside(e.form.x, e.form.y, e.form.z, T.brBodyM), 'the formation stays out of the stars'); for (const u of mates()) assert.ok(gap(u, e.form) < 8, 'soldiers keep formation'); }
    return e.bot();
  });
  assert.equal(B.stage, 1); assert.ok(mates().length >= 4);
  tick(B, 6, e => e.bot()); assert.equal(B.over, 'won'); assert.ok(mates().some(u => gap(u, B.gate(0)) < 8));
});

test('battle: doing nothing loses, and every mission can be won', () => {
  for (const m in BATTLES) {
    const B = battle(m); tick(B, 300, e => e.bot()); assert.equal(B.over, 'won', m);
    if (B.maxLives) { const C = battle(m); tick(C, 200); assert.equal(C.over, 'lost', `${m} idle`); }
  }
});

// ------------------------------------------------------------------ the simulator
test('fleet: choosing, ordering and commanding', () => {
  const F = fleet('belt'); tick(F, 0.1);
  const q = F.squads[1];
  F.step(1 / 60, { cmd: { k: 'tap', x: q.x, z: q.z } }); assert.equal(F.sel, 1);
  F.step(1 / 60, { cmd: { k: 'tap', x: 55, z: 38 } }); assert.equal(q.gx, 55); assert.notEqual(F.squads[0].gx, 55);
  F.step(1 / 60, { altP: true }); assert.equal(F.sel, -1);
  F.step(1 / 60, { cmd: { k: 'next' } }); assert.equal(F.sel, 0);
  const E = F.groups[0]; F.step(1 / 60, { cmd: { k: 'tap', x: E.x, z: E.z } }); assert.equal(F.squads[0].target, E);
  F.step(1 / 60, { cmd: { k: 'abil', i: 'focus' } }); assert.ok(F.squads[0].focus > 0 && !F.ready('focus'));
  F.step(1 / 60, { cmd: { k: 'abil', i: 'focus' } }); assert.ok(saw(F, 'deny'));
  tick(F, T.focusCdS + 0.1); assert.ok(F.ready('focus'));
});

test('fleet: Doctor Device chains through packed ships', () => {
  const F = fleet('globe'); tick(F, 0.1); assert.ok(F.probing && !F.abil.length);
  F.order(0, 2); tick(F, 20); assert.ok(F.abil.includes('doctor'));
  F.use('doctor'); assert.ok(F.arming); F.tap(55, 40); assert.ok(!F.arming && F.ready('doctor'), 'a miss costs nothing');
  const s = F.groups[0].ships[0], n = F.chainFrom(s.x, s.z).length; assert.ok(n > 20);
  F.use('doctor'); F.tap(s.x, s.z); tick(F, 4); assert.ok(F.kills >= n * 0.9); assert.ok(F.g.sig.includes('chain'));
});

test('fleet: the last battle runs through its stages', () => {
  const F = fleet('final'); tick(F, 120, e => e.bot());
  assert.equal(F.over, 'won'); assert.deepEqual(F.g.sig.slice(0, 5), ['close', 'scatter', 'regroup', 'dive', 'end']);
  const L = new Fleet(host({ lite: true }), { engine: 'fleet', id: 'final', cfg: { m: 'final' }, cues: [] }); assert.ok(L.total < F.total);
});

test('fleet: piloting, finding the queen and relieving Petra', () => {
  const A = fleet('arcade'); tick(A, 1); assert.ok(Math.hypot(A.me.vx, A.me.vz) > 5, 'the arcade ship never stops');
  A.step(1 / 60, { actP: true }); assert.equal(A.traps.length, 1);
  A.pilotHurt(); A.pilotHurt(); assert.equal(A.lives, A.maxLives - 1);
  const Q = fleet('queen'); const w = Q.ships.find(s => !s.queen && Math.hypot(s.x - Q.queen.x, s.z - Q.queen.z) > 10);
  Q.step(1 / 60, { cmd: { k: 'tap', x: w.x, z: w.z } }); assert.equal(Q.misses, 1);
  tick(Q, 1.1); Q.step(1 / 60, { cmd: { k: 'tap', x: Q.queen.x, z: Q.queen.z } }); assert.equal(Q.round, 1);
  const C = fleet('collapse'); tick(C, 15); assert.ok(C.squads[0].down && C.abil.includes('relief'));
  C.use('relief'); assert.equal(C.squads[0].who, 'tom'); assert.deepEqual(C.g.sig.filter(s => s !== 'loss'), ['collapse', 'save']);
});

test('fleet: every mission can be won and neglect is punished', () => {
  for (const m in FLEETS) {
    if (m === 'coop') continue;
    const F = fleet(m); tick(F, 300, e => e.bot()); assert.equal(F.over, 'won', m);
    if (['duel', 'archive', 'drill', 'globe', 'belt', 'collapse'].includes(m)) { const G = fleet(m); tick(G, 200); assert.equal(G.over, 'lost', `${m} idle`); }
  }
});

// ------------------------------------------------------------------ other challenges
test('holding steady: forgiveness, loss, gentler retries', () => {
  const g = at('4-launch', 'hold'), G = g.game;
  run(g, 2); assert.equal(G.progress, 0, 'waits for the player');
  run(g, 0.1, I({ act: true })); assert.ok(G.started);
  run(g, 1, I({ act: true })); run(g, 0.2, I({ act: true }));
  G.grip = 1; G.outT = 0; G.v = 1; G.c = 0.3; run(g, T.holdMercyS * 0.8, I({ act: true })); assert.equal(G.grip, 1);
  run(g, 20, I({ act: true })); assert.equal(g.phase, 'lost'); assert.ok(G.why);
  const z = G.zone; g.retry(); assert.ok(g.game.zone > z); assert.equal(g.fails, 1);
  g.skipGame(); assert.ok(!g.game);
});

test('rhythm windows, grace and losing', () => {
  const g = at('1-stilson'), G = g.game, n = G.notes[0];
  G.t = n.t - T.hitWindowMs / 1000 + 0.03; G.step(1 / 60, I({ actP: true })); assert.equal(n.st, 1);
  const m = G.notes[1]; G.t = m.t; G.step(1 / 60, I({ actP: true })); assert.ok(g.events.some(e => e.type === 'note' && e.perfect));
  G.t = G.notes[2].t + 0.5; G.step(1 / 60, NO_INPUT); assert.equal(G.notes[2].st, -1); assert.equal(G.misses, 1);
  run(g, 60); assert.equal(g.phase, 'lost');
});

test('decisions never end the story', () => {
  const g = at('2-mask', 'quiz'), G = g.game;
  G.answer(1); run(g, 0.6); assert.equal(G.lives, G.maxLives);
  G.answer(0); run(g, T.quizRightS + 0.1); assert.equal(G.k, 1);
  run(g, 60); assert.equal(g.phase, 'play');
});

test('flight', () => {
  const g = at('7-ledge'), G = g.game;
  run(g, 1, I({ mx: 1, mz: 1 })); assert.ok(G.x > 10 && G.y > 5);
  run(g, 0.5, I({ act: true })); assert.ok(G.speed > G.cruise);
  run(g, 120); assert.ok(g.done);
});

test('escape: dash, mercy, hit stop', () => {
  const g = at('6-giant'), G = g.game;
  g.step(1 / 60, I({ actP: true, mx: 1 })); assert.ok(G.dash > 0);
  G.hurt(1, 0, 'x'); assert.equal(G.lives, G.maxLives, 'safe while dashing');
  run(g, 1); G.hurt(1, 0, 'x'); assert.equal(G.lives, G.maxLives - 1); assert.ok(g.stopT > 0);
  G.hurt(1, 0, 'x'); assert.equal(G.lives, G.maxLives - 1, 'mercy');
  for (let i = 0; i < 9; i++) { G.mercy = 0; G.hurt(1, 0, 'x'); } run(g, 0.2); assert.equal(g.phase, 'lost');
});

test('every route can be solved, undone and helped', () => {
  for (let s = 1; s < 60; s++) for (const n of [3, 4, 5]) {
    const F = makeFold(rng(s * 7 + n), n); assert.ok(!trace(F).done);
    for (const t of F.tiles) if (t.sol !== null) t.rot = t.sol;
    assert.ok(trace(F).done);
  }
  const g = at('5-desks', 'fold'), G = g.game, r = G.F.tiles[0].rot;
  g.step(1 / 60, I({ tile: 0 })); assert.equal(G.F.tiles[0].rot, (r + 1) % 4);
  g.step(1 / 60, I({ altP: true })); assert.equal(G.F.tiles[0].rot, r);
  for (let i = 0; i < 20 && !G.solved; i++) g.step(1 / 60, I({ helpP: true })); assert.ok(G.solved);
});

test('a rally from others helps', () => {
  const g = at('4-launch', 'hold'), h = g.game.half; g.game.grip = 0.2; g.encourage();
  assert.ok(g.game.half > h && g.game.grip > 0.2 && g.game.boost > 1);
  run(g, T.courageS + 0.1); assert.equal(g.courage, 0);
  const [B] = duel(); B.me.hp = 0.5; B.charges = 0; B.aid(0.25); assert.ok(B.me.hp < 0.5 && B.charges > 0);
  assert.ok(DIFFICULTY.story.window > DIFFICULTY.normal.window && FEEL.buffer);
});

test('events make sound', () => {
  const g = at('4-launch', 'hold'), audio = readFileSync(game('js/audio.js'), 'utf8');
  for (const type of ['go', 'steady', 'shove', 'beat', 'note', 'miss', 'right', 'wrong', 'gate', 'ring', 'pick', 'hurt', 'dash', 'lost', 'courage', 'launch', 'bump', 'fire', 'froze', 'struck', 'thawed', 'aimed', 'shield', 'spin', 'overheat', 'order', 'zap', 'boom', 'select', 'ability', 'doctor', 'field', 'hop', 'planetburst', 'wave', 'trap', 'blast', 'found']) {
    const c = cuesFor(g, { type, streak: 1, mine: true, v: 10 }); assert.ok(c.length, type);
    for (const [n] of c) assert.ok(audio.includes(`case '${n}'`), n);
  }
  assert.deepEqual(cuesFor(make('1-watch'), { type: 'beat' }), []);
});

test('play resumes from a bookmark anywhere in the story', () => {
  assert.ok(!started(blank())); assert.ok(started(bookmark(blank(), 5)));
  for (const s of ALL) {
    const g = make(s.key, { quick: 4 }), b = new Bot(g, { talkS: 0.05 }), marks = new Map();
    while (!g.done) {
      g.step(1 / 60, b.think(1 / 60)); g.events.length = 0;
      if (g.done) break;
      const m = g.bookmark, k = `${m.step}:${m.spots}:${m.line > 3}`;
      if (!marks.has(k) && (!g.talk || g.line)) marks.set(k, { m, line: g.line, look: g.st.look, music: g.st.music, tags: { ...g.st.tags } });
    }
    for (const { m, line, look, music, tags } of marks.values()) {
      assert.ok(validSave(bookmark(blank(), s.i, m)));
      const r = make(s.key); r.resume(m);
      assert.equal(r.si, m.step, `${s.key} resumes at step ${m.step}`);
      assert.equal(r.bookmark.spots, m.spots);
      if (m.line && line) assert.equal(r.line, line, `${s.key} resumes on the same line`);
      assert.equal(r.st.look, look); assert.equal(r.st.music, music); assert.deepEqual(r.st.tags, tags);
      assert.ok(r.events.length || (r.talk && !r.line));
      assert.ok(Number.isFinite(r.p.x) && Number.isFinite(r.p.z));
    }
    const last = [...marks.values()].pop();
    if (last) { const r = make(s.key, { quick: 4 }); r.resume(last.m); assert.ok(play(r).done, `${s.key} finishes after resuming`); }
  }
});
