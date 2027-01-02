// The whole campaign plays through, resumes anywhere and keeps its rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { Game, CHAPTERS, BARKS, NAMES, chapter, each, linesOf, looksIn, lineSec, bountyBefore } from '../../games/electric-sheep-fps/core/game.js';
import { Bot } from '../../games/electric-sheep-fps/core/bot.js';
import { idleInput } from '../../games/electric-sheep-fps/core/sim.js';
import { makeTask, Flight, ROUTES, trafficLane, LANE_M, needle, READS, VERDICTS, readOptions } from '../../games/electric-sheep-fps/core/tasks.js';
import { T, FOES, KITS } from '../../games/electric-sheep-fps/core/tuning.js';
import { LIMITS } from '../../games/electric-sheep-fps/core/net.js';
import { MOODS } from '../../games/electric-sheep-fps/js/synth.js';
import { storyCue, focusOf, stage, fightMood } from '../../games/electric-sheep-fps/js/director.js';

const root = new URL('../../games/electric-sheep-fps/', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const inp = o => ({ ...idleInput(), ...o });
const run = (g, sec, o = {}) => { for (let i = 0; i < Math.round(sec * 60); i++) { g.update(1 / 60, inp(o)); if (g.leaving) g.next(); } };
const find = (ch, f) => { const c = chapter(ch); for (const [sc, s] of c.scenes.entries()) { const step = s.steps.findIndex(f); if (step >= 0) return { ch, scene: sc, step }; } throw new Error('not found'); };
const at = (ch, f, o = {}) => { const g = new Game({ ...find(ch, f), ...o }); run(g, 0.7); return g; };

function play(g, b = new Bot({ skip: true }), limit = 1500, on = () => {}) {
  const dt = 1 / 30; let t = 0;
  while (!g.over && t < limit) {
    g.update(dt, b.input(g, dt)); t += dt;
    for (const e of g.events.splice(0)) { on(e, g); if (e.t === 'leave') g.next(); }
    if (g.simEvents) g.simEvents.length = 0;
    if (g.act?.t > 300) break;
  }
  return g;
}
const where = g => `chapter ${g.ch.n} scene ${g.si + 1}: ${g.act?.label} at ${g.sim.p.x.toFixed(1)},${g.sim.p.z.toFixed(1)}`;

test('the compiled script matches its source', () => {
  const before = read('core/story.js');
  execFileSync(process.execPath, [fileURLToPath(new URL('./story/compile.mjs', import.meta.url))]);
  assert.ok(read('core/story.js') === before, 'run node tests/electric-sheep-fps/story/compile.mjs');
});

test('all 22 chapters are present, in order, with known people, kits, foes and music', () => {
  assert.deepEqual(CHAPTERS.map(c => c.n), Array.from({ length: 22 }, (_, i) => i + 1));
  const synth = read('js/synth.js'), sets = read('js/gfx/sets.js');
  const cast = new Set(readdirSync(new URL('assets/cast/', root)).filter(f => f.endsWith('.webp') && !f.endsWith('_n.webp')).map(f => f.slice(0, -5)));
  const raw = inflateSync(readFileSync(new URL('assets/models/hero.bin', root))), hero = JSON.parse(raw.subarray(8, 8 + raw.readUInt32LE(4)).toString());
  const models = new Set(Object.keys(hero.m));
  const cmds = new Set(['sfx', 'fx', 'bounty', 'kit', 'give', 'hurt', 'open', 'close', 'put', 'hide', 'pose', 'move', 'leave', 'follow']);
  for (const c of CHAPTERS) {
    assert.ok(c.title && c.blurb && c.scenes.length && c.scenes.length <= LIMITS.sc);
    for (const l of linesOf(c)) { assert.ok(l.who in NAMES, l.who); assert.ok(l.text.length > 1 && l.text.length < 200 && !/[{}]/.test(l.text), l.text); }
    for (const sc of c.scenes) {
      assert.ok(sc.steps.length < LIMITS.step && KITS[sc.kit] && MOODS[sc.music], `${c.n} ${sc.cap}`);
      assert.ok(new RegExp(`\\n  ${sc.look}: `).test(sets), `look ${sc.look}`);
      for (const l of [...looksIn(sc), sc.me]) assert.ok(cast.has(l), `cast ${l}`);
      for (const m of sc.cast) assert.ok(cast.has(m.look) || models.has(m.look), m.look);
      each(sc.steps, s => {
        if (s.t === 'do') { assert.ok(cmds.has(s.cmd), s.cmd); if (s.cmd === 'kit') assert.ok(KITS[s.args[0]]); if (s.cmd === 'sfx' || s.cmd === 'fx') { const q = storyCue({ t: s.cmd, id: s.args[0] }); if (q) assert.ok(synth.includes(`case '${q[0]}'`), q[0]); else assert.notEqual(s.cmd, 'sfx', s.args[0]); } }
        if (s.t === 'fight') { for (const k of s.foes) assert.ok(FOES[k], k); assert.ok(MOODS[fightMood({ sc }, { s })]); }
        if (s.t === 'test') { assert.ok(VERDICTS[s.verdict]); for (const q of s.qs) assert.ok(READS[q.read] && readOptions(q.read).includes(q.read) && q.steps.length); }
        if (s.t === 'task') makeTask(s);
        if (s.t === 'fly') { assert.ok(ROUTES[s.kind]); if (ROUTES[s.kind].rider) assert.ok(cast.has(ROUTES[s.kind].rider)); }
        if (s.t === 'choose') assert.ok(s.opts.length >= 2 && s.opts.length <= 4);
      });
    }
  }
  for (const d of Object.values(FOES)) { if (d.model) assert.ok(models.has(d.model), d.model); for (const l of d.looks || []) assert.ok(cast.has(l), l); }
  for (const k of Object.keys(BARKS)) assert.ok(BARKS[k].length);
  assert.ok(existsSync(new URL('assets/CREDITS.txt', root)) && read('assets/CREDITS.txt').includes('Built with Fish Audio'));
});

test('an autopilot finishes every chapter', () => {
  for (const c of CHAPTERS) {
    const seen = new Set(), g = play(new Game({ ch: c.n, auto: true, god: true }), undefined, 1500, (e, g) => { storyCue(e); if (e.t === 'act') seen.add(e.a.s); if (e.t === 'line') { focusOf(g); stage(g); } });
    assert.ok(g.over, where(g));
    assert.ok(g.points >= T.chapterPts && g.points < LIMITS.pts);
    for (const sc of c.scenes) for (const s of sc.steps) if (!['say', 'do', 'choose'].includes(s.t)) assert.ok(seen.has(s), `${c.n}: ${s.label}`);
  }
});

test('the other branch of every choice also finishes', () => {
  for (const c of CHAPTERS) { let any = false; for (const sc of c.scenes) each(sc.steps, s => { any ||= s.t === 'choose'; }); if (any) assert.ok(play(new Game({ ch: c.n, auto: true, god: true }), new Bot({ skip: true, pick: 1 })).over); }
});

test('a mortal, less accurate player gets through the hardest fights', () => {
  for (const ch of [8, 11, 19]) { const g = play(new Game({ ch, auto: true, diff: 'story' }), new Bot({ skip: true, jitter: 2, aim: 6 }), 2400); assert.ok(g.over, where(g)); }
});

test('play resumes from any saved step', () => {
  for (const c of CHAPTERS) c.scenes.forEach((sc, si) => sc.steps.forEach((s, i) => {
    if (s.t === 'say' || s.t === 'do') return;
    const g = new Game({ ch: c.n, scene: si, step: i, auto: true, god: true, pts: 120 }); run(g, 0.7);
    assert.deepEqual(g.save, { ch: c.n, scene: si, step: i }); assert.equal(g.points, 120);
    if (g.act && g.act.type !== 'test') { assert.ok(g.skipAct()); assert.ok(g.skipped); }
    for (const t of g.targets()) assert.ok(Number.isFinite(t.x));
    assert.ok(g.L.free(g.sim.p.x, g.sim.p.z, 0.2) || g.flight, `${c.n}/${si}/${i}`);
  }));
  // and carries on to the end from the middle of a long scene
  const g = play(new Game({ ...find(19, s => s.foes?.includes('irmgard')), auto: true, god: true })); assert.ok(g.over, where(g));
  assert.equal(bountyBefore(15), 3000); assert.equal(bountyBefore(2), 0);
});

test('lines advance by themselves, wait when asked, and can be skipped', () => {
  const g = new Game({ ch: 1 }); run(g, 0.7); const l = g.line; assert.ok(l);
  g.update(1 / 60, inp({ skip: true })); assert.equal(g.line, l, 'a press in the first instant is ignored');
  run(g, lineSec(l) + 1); assert.notEqual(g.line, l);
  const h = new Game({ ch: 1, autoText: false }); run(h, 30); assert.equal(h.line.id, l.id);
  h.update(1 / 60, inp({ skip: true })); run(h, 0.2); assert.notEqual(h.line.id, l.id);
  h.skipTalk(); run(h, 0.5); assert.equal(h.act.type, 'fight');
  // chatter left over from a fight has no button of its own, so it never holds the story up
  h.sim.p.god = true; run(h, 1.5); assert.ok(h.bgLine); h.sim.clearFoes(); run(h, 1.5); assert.ok(h.line.carried);
  run(h, h.line.dur + 1); assert.equal(h.act?.type, 'fight');
});

test('a voiced line keeps time with its clip and falls back to text', () => {
  let clock = 0, stops = 0; const voice = { start: () => 5, stop: () => stops++, clock: () => clock };
  const g = new Game({ ch: 1, voice }); run(g, 0.7); const l = g.line; assert.ok(l.voiced);
  clock = 2; run(g, 20); assert.equal(g.line, l); assert.ok(Math.abs(l.t - 2) < 0.01);
  g.again(); clock = 5.2; run(g, 0.1); assert.equal(g.line, null);
  clock = 0; run(g, 0.5); const m = g.line; clock = null; run(g, 0.1); assert.equal(m.voiced, false); run(g, 0.3); g.skip(); assert.equal(stops, 1);
});

test('the empathy test shows its trace, scores readings and insists on the right verdict', () => {
  const g = at(5, s => s.t === 'test'); assert.equal(g.act.type, 'test'); assert.ok(g.sim.locked);
  g.skipTalk(); run(g, T.traceSec - 0.5); assert.equal(g.choice, null, 'the trace draws first'); run(g, 1);
  assert.equal(g.choice.kind, 'read'); g.choose(g.choice.keys.indexOf('flat')); assert.equal(g.score.right, 0); assert.equal(g.score.asked, 1);
  for (let i = 1; i < g.act.s.qs.length; i++) { run(g, 1.5); g.skipTalk(); run(g, T.traceSec + 0.5); g.choose(g.choice.keys.indexOf(g.act.read)); }
  assert.equal(g.score.right, 5); run(g, 1.5); assert.equal(g.choice.kind, 'verdict');
  g.choose(g.choice.keys.indexOf('human')); assert.equal(g.choice.kind, 'verdict'); g.choose(g.choice.keys.indexOf('android')); assert.equal(g.act, null);
  const peak = (k, a, b) => { let m = 0; for (let t = a; t < b; t += 0.02) m = Math.max(m, needle(k, t)); return m; };
  assert.ok(peak('strong', 0, 1) > 0.75 && peak('weak', 0, 1) < 0.5 && peak('weak', 0, 1) > 0.3 && peak('flat', 0, 3) < 0.15 && peak('late', 0, 1.2) < 0.15 && peak('late', 1.3, 2.5) > 0.7);
});

test('tasks answer to holding, timing and aiming', () => {
  const near = { near: true, facing: true, angle: 0 };
  const h = makeTask({ kind: 'pulse', n: 1 }); for (let i = 0; i < 200; i++) h.update(1 / 60, inp({ useHeld: true }), { near: false }); assert.equal(h.k, 0);
  for (let i = 0; i < 40; i++) h.update(1 / 60, inp({ useHeld: true }), near); for (let i = 0; i < 100; i++) h.update(1 / 60, inp(), near); assert.equal(h.k, 0, 'letting go drains it');
  for (let i = 0; i < 100; i++) h.update(1 / 60, inp({ useHeld: true }), near); assert.ok(h.done);
  const b = makeTask({ kind: 'boneli', n: 2 }); b.update(0.1, inp({ use: true }), near); assert.deepEqual(b.ev, ['miss']);
  for (let i = 0; i < 600 && !b.done; i++) b.update(1 / 60, inp({ use: b.lit }), near); assert.ok(b.done && b.times.every(t => t < 0.1));
  const c = makeTask({ kind: 'catch', n: 1 }); c.update(0.01, inp({ use: true }), near); assert.equal(c.i, 0);
  for (let i = 0; i < 600 && !c.done; i++) c.update(1 / 60, inp({ use: Math.abs(c.x - c.c0) < 0.05 }), near); assert.ok(c.done);
  const s = makeTask({ kind: 'scan', n: 1 }); for (let i = 0; i < 200; i++) s.update(1 / 60, inp(), { near: true, angle: 1 }); assert.ok(!s.done);
  for (let i = 0; i < 200; i++) s.update(1 / 60, inp(), near); assert.ok(s.done);
});

test('flights wait for their conversation and always arrive', () => {
  for (const k in ROUTES) {
    const f = new Flight(k); f.hold = true; f.owed = 120; for (let i = 0; i < 30 * 150; i++) f.update(1 / 30, inp()); assert.ok(!f.done && f.passed >= ROUTES[k].gates - 1, k);
    f.hold = false; for (let i = 0; i < 30 * 30; i++) f.update(1 / 30, inp()); assert.ok(f.done, k);
  }
});

test('arriving early lets the remaining lines finish', () => {
  const g = at(2, s => s.t === 'go'); const t = g.targets()[0]; g.sim.place(t.stand.x, t.stand.z); run(g, 0.5);
  assert.ok(g.act.arrived); const heard = []; for (let i = 0; i < 60 * 40 && g.act?.type === 'go'; i++) { g.update(1 / 60); for (const e of g.events.splice(0)) if (e.t === 'line') heard.push(e.line.id); }
  assert.ok(heard.length >= 2);
});

test('falling restarts the fight a little gentler', () => {
  const g = at(1, s => s.t === 'fight', { holdDown: true }); const s = g.act.s; g.sim.p.hp = 1; g.sim.hurt(50, { x: 0, z: 0, d: FOES.gunner });
  run(g, 10); assert.ok(g.sim.p.dead, 'waits for the player'); assert.equal(g.downBy, FOES.gunner.name);
  g.update(1 / 60, inp({ use: true })); assert.ok(!g.sim.p.dead); assert.equal(g.act.s, s); assert.equal(g.sim.ease, T.adaptivePerDeath); assert.equal(g.deaths, 1);
});

test('conversations open facing the speakers, and nobody appears inside the player', () => {
  const off = (g, c) => Math.abs(Math.atan2(Math.sin(Math.atan2(c.x - g.sim.p.x, c.z - g.sim.p.z) - g.sim.p.yaw), Math.cos(Math.atan2(c.x - g.sim.p.x, c.z - g.sim.p.z) - g.sim.p.yaw)));
  for (const [ch, scene, who] of [[5, 2, 'rachael'], [20, 0, 'isidore'], [14, 0, 'roy'], [1, 1, 'iran']]) {
    const g = new Game({ ch, scene }), c = g.cast.get(who);
    assert.ok(off(g, c) < 0.6, `chapter ${ch} opens facing away from ${who}`);
  }
  const g = new Game({ ch: 22, scene: 1 }), m = g.L.marks.in1; g.sim.place(m.x, m.z, 0);
  g.exec({ cmd: 'put', args: ['rick', 'in1'] });
  const c = g.cast.get('rick'); assert.ok(Math.hypot(c.x - g.sim.p.x, c.z - g.sim.p.z) > 1);
});

test('passing traffic flies clear of every tower', () => {
  const towers = [];
  for (let i = -12; i <= 12; i++) for (let j = -40; j <= 8; j++) towers.push({ x: i * 70, z: j * 70, w: 40, d: 34, top: 30 + Math.abs(i * 37 + j * 91) % 150 });
  for (const k of Object.keys(ROUTES)) for (const G of new Flight(k).gates) for (const off of [35, -60, 85]) {
    const L = trafficLane(towers, G, off, G.y - 10);
    assert.ok(L.y >= G.y - 10);
    for (let s = -LANE_M; s <= LANE_M; s += 4) {
      const x = L.x + L.fx * s, z = L.z + L.fz * s;
      for (const t of towers) if (Math.abs(x - t.x) < t.w / 2 + 4 && Math.abs(z - t.z) < t.d / 2 + 4) assert.ok(L.y > t.top + 4, `${k}: traffic inside a tower`);
    }
  }
  assert.equal(trafficLane([], { x: 0, z: 0, yaw: 1 }, 40, 80).y, 80);
});
