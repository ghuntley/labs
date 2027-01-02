// Rescue act on phones and tablets: overlays at the edges, every mechanic playable by touch, framing in portrait.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { autoplay, makeEnv } from '../../../games/the-matrix/core/headless.js';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { Input } from '../../../games/the-matrix/core/input.js';
import * as C from '../../../games/the-matrix/acts/rescue/common.js';
import * as M from '../../../games/the-matrix/acts/rescue/mech.js';
import * as F from '../../../games/the-matrix/acts/rescue/flight.js';
import * as H from '../../../games/the-matrix/acts/rescue/hud.js';
import { POSE, orbitCam } from '../../../games/the-matrix/acts/rescue/orbit.js';
import { TUNE } from '../../../games/the-matrix/acts/rescue/tuning.js';
import { recorder, problems, SIZES } from '../tools/overlay.mjs';

const mine = CHAPTERS.filter(c => c.act === 'rescue');
const views = SIZES.split(',').map(v => [...v.replace('t', '').split('x').map(Number), v.endsWith('t')]);

async function rig(body, o = {}) {
  const g = new Game(makeEnv(), { headless: true, quiet: true, ...o });
  g.input.device = 'touch'; g.input.assist = o.assist ?? true;
  const out = { g, done: false, value: undefined };
  await g.start({ id: 'rig', lines: {}, beats: [{ id: 'b', set: o.set || 'greybox', async run(g) { out.value = await body(g); out.done = true; await g.until(() => false); } }] });
  out.run = async (sec, each) => { for (let i = 0; i < Math.round(sec * 60) && !out.done; i++) { each?.(g, i, g.ui.activity); g.step(1 / 60); await flush(); } };
  await out.run(0.05);
  out.s = g.ui.activity;
  out.draw = (w = 390, h = 844) => { const R = recorder(); out.s.draw(R.c, w, h, out.s, g); return R.out; };
  return out;
}
// Finger gestures as touch.js reports them.
const down = (s, x, y) => { s.finger = { down: true, x, y, x0: x, y0: y, moved: 0, t: 0, fresh: true }; return s.finger; };
const drag = (s, x, y) => { const f = s.finger; f.moved += Math.hypot(x - f.x, y - f.y); f.x = x; f.y = y; };
const up = (s, held = 0.1) => { const f = s.finger; s.finger = null; (s.taps ||= []).push({ x: f.x, y: f.y, x0: f.x0, y0: f.y0, moved: f.moved, held }); };
const tap = (s, x, y) => { down(s, x, y); up(s); };

const gun = (spots = [[-2, 0, -4], [2.5, 0, -2]], hp = 200) => g => {
  const h = C.fresh(g, 'heli', { rotor: 1 }); const { neo } = C.crew(g, h); const m = C.captive(g);
  return F.minigun(g, h, neo, { friend: m, waves: [() => spots.map((p, i) => ({ a: g.spawn('x' + i, 'soldier', p), hp, spots: [p] }))] });
};

test('overlays keep to the edges at phone, tablet and desktop sizes', async () => {
  const bad = new Set(); let n = 0;
  for (const c of mine) await autoplay(c.id, { quick: true, each(g) {
    if (n++ % 3) return;
    for (const [p, s] of [[g.ui.activity?.draw, g.ui.activity], [g.ui.screen?.paint, g.ui.screen]]) {
      if (!p) continue;
      for (const [w, h, t] of views) {
        g.input.device = t ? 'touch' : 'keys';
        const R = recorder(); p(R.c, w, h, s, g);
        for (const [what, b] of problems(R.out, w, h, t && !g.cine)) bad.add(`${s.kind} ${what} "${b.s}" at ${w}x${h}`);
        for (const b of R.out) if (b.s.length > 1 && b.fs < 12) bad.add(`${s.kind} "${b.s}" is ${b.fs}px`);
      }
    }
    g.input.device = 'keys';
  } });
  assert.deepEqual([...bad], []);
});

test('overlays hold up when the shell measures crowded edges', async () => {
  const r = await rig(g => M.resist(g, { dur: 20 }));
  const states = [
    [H.drawResist, { ...r.s, warn: 0.5 }],
    [H.drawRope, { label: 'Hold the rope', sub: 'Tap {interact} rapidly · {move} lean against the pull', lean: true, side: 0.8, grip: 0.5, prog: 0.3, pull: 1, t: 1 }],
    [H.drawFlight, { label: 'Wrestle her down to the rooftop', sub: '{move} fight the spin', gates: [[0, 0, 50]], gi: 0, gateR: 11, alt: 100, speed: 20, prog: 0.5, warn: 'COUNTER THE GUST', gustDir: 1, t: 5 }],
    [H.drawArm, { steps: ['PRIME DETONATOR', 'LEVEL MERCURY SWITCH'], i: 0, x: 0.5, gate: 0.5, width: 0.1, msg: 'RETRY', ok: false, cool: 0, t: 1 }],
    [H.drawCard, { title: 'Twin machine pistols', sub: 'A storm of fire. Shreds stone and crowds.' }],
    [H.drawVitals, { t0: 0 }], [H.drawStunt, { flash: 1, flashText: 'FLYING KICK' }],
  ];
  for (const [w, h, t] of views) for (const [top, bottom] of [[0, 0], [70, 90], [0, 160], [120, 60]]) for (const [p, s] of states) {
    r.g.input.device = t ? 'touch' : 'keys';
    r.g.ui.frame = { w, h, touch: t, safe: { t: 0, r: 0, b: 0, l: 0 }, scale: 1, top: top + (h > w ? 80 : 0), bottom };
    const R = recorder(); p(R.c, w, h, { ...s }, r.g);
    assert.deepEqual(problems(R.out, w, h, t).map(x => x[0] + ' ' + x[1].s), [], `${p.name} at ${w}x${h} (${top}, ${bottom})`);
  }
});

// Plays a chapter the way a thumb would: only the stick and the buttons on screen reach the game.
test('every set piece can be finished with the stick and the on-screen buttons', async () => {
  const refused = new Set(), kinds = new Set();
  for (const c of mine) {
    const ch = await loadChapter(c.id);
    const g = new Game(makeEnv(), { headless: true, auto: true, quiet: true, autoSkip: true, autoMash: true, assist: true, aspect: 390 / 844 });
    g.input.device = 'touch'; g.input.assist = true;
    await g.start(ch);
    let held = new Set(), last = null, t = 0;
    while (g.state === 'play' && g.beatT < 200) {
      const s = g.ui.activity, task = g.tasks.find(k => k.kind === 'activity');
      if (s && task) {
        if (s !== last) { last = s; held = new Set(); kinds.add(s.kind); g.input.clear(); }
        g.auto = false;
        const want = new Input(); for (const a of held) want.down[a] = true;
        task.bot(want, task);
        const pads = g.ui.touch || ['attack', 'interact', 'jump'];
        const l = Math.hypot(want.mx, want.my), k = l > 1 ? 1 / l : 1;
        g.input.mx = want.mx * k; g.input.my = want.my * k;
        for (const a of new Set([...Object.keys(want.hit), ...Object.keys(want.down)])) {
          if (!want.hit[a] && !want.down[a]) continue;
          // Any of the fire buttons will do, so a thumb uses whichever is shown.
          const b = pads.includes(a) ? a : C.FIRE.includes(a) ? pads.find(p => C.FIRE.includes(p)) : null;
          if (!b) { refused.add(`${s.kind}:${a}`); continue; }
          if (want.down[a]) { if (!held.has(b)) { g.input.press(b); held.add(b); } } else g.input.tap(b);
        }
        for (const b of [...held]) if (!want.down[b]) { g.input.release(b); held.delete(b); }
        if (t++ % 10 === 0) s.draw(recorder().c, 390, 844, s, g);
        g.step(1 / 30); g.auto = true;
      } else { if (last) { last = null; g.input.clear(); } g.step(1 / 30); }
      await flush();
    }
    assert.ifError(g.error);
    assert.equal(g.state, 'done', `${c.id} stopped in ${ch.beats[g.beat].id} (${g.ui.activity?.kind || ''} ${g.failReason || ''})`);
  }
  assert.deepEqual([...refused], []);
  assert.equal(kinds.size, 13);
});

test('minigun by touch: holding the trigger finds targets and spares Morpheus', async () => {
  for (const [w, h] of [[390, 844], [844, 390]]) {
    const r = await rig(gun(), { set: 'gov-air', aspect: w / h, assist: true });
    r.draw(w, h); r.g.input.press('attack');
    await r.run(20, (g, i, s) => { if (i % 5 === 0) r.draw(w, h); assert.equal(s.ff, 0); });
    assert.ok(r.done && r.value.kills === 2, `${w}x${h}`);
  }
});

test('minigun by touch: touching a target locks on, and the reticle stays on a portrait screen', async () => {
  const w = 390, h = 844;
  const r = await rig(gun([[-0.8, 0, -3], [3.2, 0, -4.5], [-3.2, 0, -4.5]], 1e6), { set: 'gov-air', aspect: w / h });
  r.draw(w, h);
  const t = r.s.targets[0], p = H.project(r.g, t.a.chest, w, h);
  down(r.s, p[0] + 15, p[1] + 10);
  await r.run(1.2);
  assert.equal(r.s.lock, t); assert.ok(t.hp < t.max);
  up(r.s, 1.2); await r.run(1);
  for (const dir of [1, -1]) {
    await r.run(2, g => { g.input.mx = dir; });
    const q = H.project(r.g, r.s.aim, w, h);
    assert.ok(q[0] > 20 && q[0] < w - 20, `reticle at ${q[0]}`);
  }
});

test('minigun aim help leaves a deliberate drag where the player put it', async () => {
  const w = 390, h = 844, r = await rig(gun([[-2, 0, -4]], 1e6), { set: 'gov-air', aspect: w / h });
  r.draw(w, h); r.g.input.press('attack'); await r.run(2);
  assert.ok(r.s.lock); const y0 = r.s.y, dir = y0 > 0 ? 1 : -1;
  // 60 px in slivers, as a slow thumb delivers them at 120 Hz
  await r.run(0.5, g => { g.input.lookX = dir * 2 * 0.0065; });
  assert.equal(r.s.lock, null);
  const y1 = r.s.y; assert.ok(Math.abs(y1 - y0) > 0.06, `moved ${y1 - y0}`);
  await r.run(0.6); assert.ok(Math.abs(r.s.y - y1) < 0.005, 'stays put');
  await r.run(1.5); assert.ok(r.s.lock, 'then help resumes while the trigger is held');
});

test('rope by touch: one thumb can hold and lean', async () => {
  const r = await rig(g => M.strain(g, { dur: 6, lean: true, fail: 'dropped' }), { autoMash: true });
  r.g.input.press('interact'); let leant = 0;
  await r.run(8, (g, i, s) => { if (s.pull && !s.leant) g.input.lookX = -s.pull * 0.25; if (s.leant) leant++; });
  assert.ok(r.done); assert.ok(leant > 30);
});

test('swipes and taps drive the dodge, the sprint and the catch', async () => {
  const d = await rig(g => M.dodge(g, { cues: [[1, 0], [0, -1], [-1, 0]] }));
  await d.run(10, (g, i, s) => {
    if (!s.cue || s.ct < 0.3 || s.queued) return;
    if (s.i === 2) return tap(s, 200, 300);
    down(s, 200, 300); drag(s, 200 + s.cue[0] * 60, 300 - s.cue[1] * 60); up(s);
  });
  assert.equal(d.value, 3);

  const sp = await rig(g => F.sprint(g, g.spawn('m', 'morpheus:captive', [0, 0, 0], { mode: 'fixed' })), { set: 'gov-air' });
  down(sp.s, 250, 300);
  await sp.run(10, (g, i, s) => { if (s.cue && s.ct > 0.2) { up(s, 1); down(s, 250, 300); drag(s, 250 + s.cue * 60, 300); } });
  assert.equal(sp.value.hits, 0);

  const k = await rig(g => M.track(g, {}));
  k.draw(); down(k.s, 250, 300);
  await k.run(8, (g, i, s) => {
    const f = H.catchField(390, 844, g), fin = s.finger; if (fin.fresh) return;
    drag(s, fin.x0 + (s.tx - fin.ax) * f.k / TUNE.touchDragGain, fin.y0 - (s.ty - fin.ay) * f.k / TUNE.touchDragGain);
  });
  assert.ok(k.done && k.s.tries === 0);
});

test('program search: a second tap still loads when subtitles shift the panel', async () => {
  const w = 844, h = 390, r = await rig(g => M.search(g, {}));
  const edge = bottom => { r.g.ui.frame = { w, h, touch: true, safe: { t: 0, r: 0, b: 0, l: 0 }, scale: 1, top: 0, bottom }; r.draw(w, h); };
  edge(0);
  const target = r.s.items.findIndex(i => i.code === 'B-212'), L = r.s.grid, k = target - L.start;
  const x = L.gx + (k % L.across + 0.5) * L.cw, y = L.gy + (Math.floor(k / L.across) + 0.5) * L.ch;
  tap(r.s, x, y); await r.run(0.05); assert.equal(r.s.i, target);
  edge(70); assert.notEqual(H.searchCell(r.s.grid, r.s, x, y), target, 'the panel moved');
  const moved = r.s.grid.gy; edge(0); assert.equal(r.s.grid.gy, moved, 'and stays there when the subtitle goes');
  tap(r.s, x, y); await r.run(2.5);
  assert.ok(r.done);
  // A tap counts for what was under the finger when it landed.
  const q = await rig(g => M.search(g, {})); q.draw(w, h); q.s.seen = q.s.grid;
  q.g.ui.frame = { w, h, touch: true, safe: { t: 0, r: 0, b: 0, l: 0 }, scale: 1, top: 0, bottom: 70 }; q.draw(w, h);
  tap(q.s, x, y); await q.run(0.05); assert.equal(q.s.i, target);
});

test('program search: finger-sized cells, tap to pick and tap again to load', async () => {
  for (const [w, h] of [...views, [568, 320], [320, 568]]) {
    const r = await rig(g => M.search(g, {}));
    r.draw(w, h); const G = r.s.grid;
    assert.ok(G.cw >= 44 && G.ch >= 44, `${w}x${h}`);
    const target = r.s.items.findIndex(i => i.code === 'B-212');
    // Scroll until the target shows.
    for (let n = 0; n < 20 && (target < r.s.grid.start || target >= r.s.grid.start + r.s.grid.vis * r.s.grid.across); n++) {
      const L = r.s.grid, x = L.gx + L.cw * 2, y = L.gy + L.ch * 0.9;
      down(r.s, x, y); await r.run(0.02); drag(r.s, L.strip ? x - L.cw : x, L.strip ? y : y - L.ch); await r.run(0.02); up(r.s); await r.run(0.02); r.draw(w, h);
    }
    const L = r.s.grid, k = target - L.start, x = L.gx + (k % L.across + 0.5) * L.cw, y = L.gy + (Math.floor(k / L.across) + 0.5) * L.ch;
    if (r.s.i !== target) { tap(r.s, x, y); await r.run(0.05); r.draw(w, h); }
    assert.equal(r.s.i, target); assert.equal(r.s.found, false);
    assert.equal(H.searchCell(r.s.grid, r.s, x, y), target, 'the picked cell stays under the finger');
    tap(r.s, x, y); await r.run(2.5);
    assert.ok(r.done, `${w}x${h}`);
  }
});

test('program search: every program shows on common screens, and arrows page on tiny ones', async () => {
  for (const [w, h] of views) { const r = await rig(g => M.search(g, {})); r.draw(w, h); assert.equal(r.s.grid.arrow, 0, `${w}x${h}`); }
  for (const [w, h] of [[568, 320], [375, 667], [667, 375]]) {
    const r = await rig(g => M.search(g, {})); r.draw(w, h);
    const target = r.s.items.findIndex(i => i.code === 'B-212');
    for (let n = 0; n < 8; n++) {
      const L = r.s.grid; if (target >= L.start && target < L.start + L.vis * L.across) break;
      assert.ok(L.arrow >= 44); tap(r.s, L.gx + L.cw * L.across + L.arrow / 2, L.gy + 10); await r.run(0.05); r.draw(w, h);
    }
    const L = r.s.grid, k = target - L.start; assert.ok(k >= 0 && k < L.vis * L.across, `${w}x${h}`);
  }
});

test('the stunt button keeps its place in the touch layout', async () => {
  const lists = new Set(); let shown = false;
  await autoplay('lobby', { beat: 1, single: true, limit: 14, each(g) {
    g.input.device = 'touch';
    if (g.ui.touch && g.combat.enc) { lists.add(g.ui.touch.join()); assert.ok(g.ui.touch.includes('special') && g.ui.touch.includes('heavy') && g.ui.touch.length <= 8); if (g.vars.stunts) shown = true; }
  } });
  assert.ok(shown); assert.equal(lists.size, 1);
});

test('on a gamepad the stunt prompt leaves bullet time alone', async () => {
  const g = new Game(makeEnv(), { headless: true, auto: true, quiet: true, autoSkip: true });
  g.input.device = 'pad'; await g.start(await loadChapter('lobby'), 1);
  for (let i = 0; i < 900 && !g.ui.prompt; i++) { g.auto = !g.combat.enc; g.input.device = 'pad'; g.step(1 / 30); await flush(); }
  assert.equal(g.ui.prompt?.action, 'lock');
  g.auto = false; g.input.tap('special'); g.step(1 / 30); await flush();
  assert.ok(!g.vars.stunts);
  g.input.tap('lock'); g.step(1 / 30); await flush();
  assert.equal(g.vars.stunts, 1);
});

test('set-piece buttons say what they do', async () => {
  const r = await rig(gun(), { set: 'gov-air' });
  assert.equal(H.key(r.g, 'attack'), 'Fire');
  const s = await rig(g => M.strain(g, { fill: true, verb: 'Pry' }));
  assert.equal(H.key(s.g, 'interact'), 'Pry');
});

test('scripted shots keep their speaker in frame on a portrait screen', async () => {
  let seen = 0; const lost = [];
  for (const c of mine) {
    let key = null, due = 0;
    await autoplay(c.id, { aspect: 390 / 844, each(g) {
      const k = g.cam.s || g.cam.custom;
      if (k !== key) { key = k; due = g.realTime + 0.4; }
      if (!due || g.realTime < due) return; due = 0;
      const a = g.line?.actorRef; if (!a || !k || !g.cine) return;
      const wide = H.project(g, C.headOf(a), 1280, 720), p = H.project(g, C.headOf(a), 390, 844);
      if (!wide || wide[0] < 0 || wide[0] > 1280 || wide[1] < 0 || wide[1] > 720) return;
      seen++; if (!p || p[0] < 0 || p[0] > 390) lost.push(g.line.id);
    } });
  }
  assert.ok(seen > 40); assert.deepEqual(lost, []);
});

test('the bullet-time orbit holds Neo in frame on every screen', async () => {
  for (const [w, h] of [[1280, 720], [844, 390], [1180, 820], [1024, 768], [820, 1180], [390, 844]]) for (let i = 0; i <= 50; i++) {
    const cam = orbitCam([0, 0, 0], 1, i / 50, w / h);
    for (const b of ['head', 'chest', 'hips', 'kneeL', 'kneeR']) {
      const q = H.project({ cam }, C.local([0, 0, 0], 1, ...POSE[b]), w, h);
      assert.ok(q && q[0] > 0 && q[0] < w && q[1] > 0 && q[1] < h, `${b} at ${q} on ${w}x${h}, ${i * 2}%`);
    }
  }
  let seen = 0;
  await autoplay('bullet-time', { beat: 1, single: true, aspect: 390 / 844, each(g) {
    if (!g.cam.custom?.orbit) return;
    seen++; const a = g.actor('neo'), k = a.height / POSE.height;
    for (const b of ['head', 'kneeR']) { const q = H.project(g, a.at(...POSE[b].map(v => v * k)), 390, 844); assert.ok(q && q[0] > 0 && q[0] < 390 && q[1] > 0 && q[1] < 844, `${b} at ${q}`); }
  } });
  assert.ok(seen > 30);
});

test('no browser features that Safari lacks', () => {
  const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(new URL(e.name + '/', d)) : e.name.endsWith('.js') ? [new URL(e.name, d)] : []));
  for (const f of walk(new URL('../../../games/the-matrix/acts/rescue/', import.meta.url))) {
    const src = readFileSync(f, 'utf8');
    assert.ok(!/\.filter\s*=\s*['"`]/.test(src), `${f.pathname}: ctx.filter`);
    assert.ok(!/\(\?<[=!]|requestIdleCallback|OffscreenCanvas|deviceMemory|requestPointerLock|backdrop-filter/.test(src), f.pathname);
  }
});
