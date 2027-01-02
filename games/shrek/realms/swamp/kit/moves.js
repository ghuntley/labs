// Set-piece moves played out in the world: bouncing, swinging, hauling, coaxing, rounding up.
import { FEEL, MOVE } from './tune.js';
import * as S from './stage.js';
import { toy, award, tick, ease, fit, slim } from './toys.js';
import { spotNear, talkLeft } from './flow.js';

const { clamp, flat, heading, offset, follow } = S;

// Shrink a step of progress so the activity lasts as long as the talk over it.
const pace = (g, gain, p, every) => { const left = talkLeft(g); return left > 0 ? Math.min(gain, Math.max(gain / FEEL.stretchMax, (1 - p) / Math.max(1, left / every))) : gain; };

// A timing gauge: a marker sweeping through a sweet spot.
function gauge(c, w, h, s, g, o, at, lo, hi) {
  const D = slim(c, w, h, s, g, o); D.bar('bottom', o.gauge || '', clamp(at), { lo, hi }); return D;
}

// Bounce in rhythm while travelling a path. Each good bounce carries `other` further along.
// bounce(g, path, other, { lead, text, label })
export async function bounce(g, path, other, o = {}) {
  const p = g.player, b = g.actor(other), per = (o.period || MOVE.bouncePeriodSec), win = MOVE.bounceWindow / ease(g);
  const gain = MOVE.bounceGain / fit(g, o, 5 * per * 1.3), lead = o.lead ?? 0.12;
  const A = S.track(g, p, path), B = b && S.track(g, b, path, { yaw: o.back === false ? 0 : Math.PI });
  const was = b?.stance; b?.pose(o.pose || 'struggle');
  const r = await S.staged(g, S.litCam(o.cam || (() => S.chase(g, p, { side: 2.6, back: 3.4, up: 1.9, ahead: 1.5 })), o), () => toy(g, 'tug', o, {
    buttons: ['use'], labels: { use: o.button || 'Bounce' }, text: 'Press {use} as the bridge dips to bounce',
    state: { ph: 0, u: 0, air: 0, k: 0, hit: -1 },
    update(s, dt, g, i) {
      s.ph += dt / per; const f = s.ph % 1, n = Math.round(s.ph), off = Math.abs(s.ph - n);
      s.m = 1 - Math.abs(f - 0.5) * 2; s.m = 1 - s.m; // 1 at the bottom of each dip
      if ((i.take('use') || i.take('jump')) && s.hit !== n) {
        if (off < win + Math.min(0.15, s.misses * 0.03)) { s.hit = n; s.p = clamp(s.p + pace(g, gain, s.p, per)); s.k = 1; g.sound(o.sound || 'boing', { rate: 0.8 + s.p * 0.5 }); g.sound('creak', { vol: 0.6 }); p.play('jump', { dur: per * 0.8 }); g.shake(0.15); o.onBounce?.(g, s); }
        else { s.misses++; g.sound('prompt_miss', { vol: 0.4 }); }
      }
      s.k = Math.max(0, s.k - dt * 1.5); s.u = follow(s.u, s.p, 3, dt);
      const h = Math.sin(f * Math.PI);
      A(s.u * (1 - lead), dt); p.pos[1] += h * h * MOVE.bounceHeightM * (0.3 + s.k * 0.7) * (o.height ?? 1);
      if (B) { B(lead + s.u * (1 - lead), dt); const h2 = Math.sin(((f + 0.85) % 1) * Math.PI); b.pos[1] += h2 * MOVE.bounceHeightM * 1.3 * (0.4 + s.k * 0.6) * (o.height ?? 1); b.roll = Math.sin(s.t * 5) * 0.2; }
      if (s.p >= 0.999 && s.u > 0.97) { g.sound('prompt_hit'); return award(g, 1 - s.misses * 0.1); }
    },
    bot(s, i) { if (Math.abs(s.ph - Math.round(s.ph)) < 0.05 && s.ph > 0.5) i.tap('use'); },
    draw: (c, w, h, s, g) => gauge(c, w, h, s, g, o, s.m || 0, 1 - win * 2, 1),
  }));
  A(1 - lead); A.end(); if (B) { B(1); B.end(); b.roll = 0; b.stance = was; }
  return r;
}

// Swing on a rope or chain hung from `pivot`, pumping to build height, then let go toward `to`.
// swingOn(g, pivot, to, { kind: 'chain'|'vine'|'rope', text, len })
export async function swingOn(g, pivot, to, o = {}) {
  const p = g.player, top = g.pos(pivot), end = g.pos(to), start = [...p.pos], yaw = heading(start, end), mode = p.mode, was = p.stance;
  const len = o.len || Math.max(3, top[1] - start[1] - p.h), per = o.period || MOVE.swingPeriodSec, pump = MOVE.swingPump / fit(g, o, 8);
  const rope = S.tether(g, 'swing' + g.seq++, top, p.eye, { kind: o.kind || 'rope', r: o.r, sag: 0 });
  p.stop(); p.mode = 'fixed'; p.yaw = yaw; p.pose('swing'); g.sound(o.kind === 'chain' ? 'chain_rattle' : 'whoosh');
  const c0 = [top[0], top[1], top[2]], hand0 = [start[0], start[1] + p.h * 0.95, start[2]];
  const r = await S.staged(g, S.litCam(o.cam || (() => { const m = offset(c0, yaw, 0, -len, 0); g.cam.shot({ from: S.safeCam(g, m, offset(m, yaw, len * 1.3 + 3, 1, -len * 0.4)), at: m, fov: 55, blend: 0.5, track: p }); }), o), () => toy(g, 'charge', o, {
    buttons: ['use'], labels: { use: 'Pump' }, text: 'Press {use} at each end of the swing to go higher',
    state: { ph: 0, amp: 0.25, last: -1, ready: false },
    update(s, dt, g, i) {
      s.ph += dt / per * Math.PI * 2; const sw = Math.sin(s.ph), n = Math.floor((s.ph + Math.PI / 2) / Math.PI) , edge = Math.abs(sw);
      s.edge = edge; s.fwd = sw;
      if (i.take('use') || i.take('jump')) {
        if (s.ready) { if (sw > 0.5 || s.misses > 3) { g.sound('whoosh_big'); return award(g, 1 - s.misses * 0.12, 250); } s.misses++; g.sound('prompt_miss', { vol: 0.4 }); }
        else if (edge > 0.7 / Math.sqrt(ease(g)) && s.last !== n) { s.last = n; s.amp = Math.min(1, s.amp + pace(g, pump / 0.6, (s.amp - 0.25) / 0.6, per) * 0.6); g.sound('whoosh', { rate: 0.8 + s.amp * 0.5 }); o.onPump?.(g, s); }
        else { s.misses++; g.sound('creak', { vol: 0.4 }); }
      }
      s.amp = Math.max(0.2, s.amp - MOVE.swingLoss * dt * (s.ready ? 0 : 1));
      if (s.t > 40) s.amp = 1;
      s.p = clamp((s.amp - 0.25) / 0.6);
      if (!s.ready && s.p >= 0.999) { s.ready = true; s.text = o.letGo || 'Let go with {use} on the forward swing!'; g.ui.labels = { use: 'Let go' }; g.sound('prompt'); }
      const a = sw * s.amp * 0.9, hand = offset(c0, yaw, 0, -Math.cos(a) * len, Math.sin(a) * len);
      const q = S.mix3(hand0, hand, clamp(s.t / 0.6));
      p.pos = [q[0], q[1] - p.h * 0.95, q[2]]; p.pitch = -a * 0.6; rope.pos = q;
    },
    bot(s, i) { if (s.ready ? s.fwd > 0.8 : s.edge > 0.9) { if (tick(s, 'b', 0.5)) i.tap('use'); } },
    draw: (c, w, h, s, g) => (s.ready ? gauge(c, w, h, s, g, o, (s.fwd + 1) / 2, 0.75, 1) : gauge(c, w, h, s, g, o, s.edge || 0, 0.7, 1)),
  }));
  g.removeProp(rope); p.pitch = 0; p.stance = was; p.mode = mode === 'fixed' ? 'walk' : mode;
  await S.hop(g, p, end, { dur: o.fly ?? 0.9, h: 1.5, clip: 'leap', land: 'land_heavy', shake: 0.3 });
  return r;
}

// Drag someone reluctant along a path by mashing. They pull back.
// haul(g, who, path, { text, label, gap })
export async function haul(g, who, path, o = {}) {
  const p = g.player, b = g.actor(who), P3 = [[...p.pos], ...path.map(q => g.pos(q))], L = S.pathLength(P3);
  // Progress is a share of the path, so any haul ends in a few seconds at an easy tapping pace.
  const base = clamp(L / MOVE.haulMps, MOVE.haulMinSec, MOVE.haulTalkSec), sec = base * fit(g, o, base, MOVE.haulTalkSec), perTap = 1 / (sec * MOVE.haulTapsPerSec) / Math.sqrt(ease(g)), gap = o.gap ?? 1.5;
  const A = S.track(g, p, P3), modeB = b.mode, wasA = p.stance, wasB = b.stance;
  b.stop(); b.turn(null); b.mode = 'fixed'; p.pose(o.pose || 'trudge'); b.pose(o.other || 'held_back');
  const r = await S.staged(g, S.litCam(o.cam || (() => S.chase(g, p, { side: 2.6, back: -1.8, up: p.h * 0.85, ahead: -0.8, look: p.h * 0.72, fov: 42 })), o), () => toy(g, 'tug', o, {
    buttons: ['use'], labels: { use: o.button || 'Pull' }, text: 'Tap {use} to drag them along',
    state: { goal: 0, idle: 0 },
    update(s, dt, g, i) {
      const left = o.fit === false ? 0 : Math.min(talkLeft(g), MOVE.haulTalkSec - s.t), slow = left > 0 ? clamp((1 - s.goal) / left * sec, MOVE.haulSlowest, 1) : 1;
      s.idle += dt;
      if (i.take('use') || i.take('jump')) { s.goal += perTap * slow; s.idle = 0; if (tick(s, 'snd', 0.5)) g.sound(o.sound || 'cloth', { rate: 0.9 + g.rand() * 0.2 }); }
      else if (i.held.use || i.y > 0.3) { s.goal += MOVE.haulHoldRate / sec * slow * dt; s.idle = 0; }
      else if (s.idle > MOVE.haulIdleSec && s.t < FEEL.tugMaxSec) s.goal -= MOVE.haulSlipPerSec * ease(g) * dt;
      // Past the limit it creeps on by itself.
      if (s.t > FEEL.tugMaxSec) s.goal += MOVE.haulCreepPerSec * dt;
      s.goal = clamp(s.goal); s.p = s.goal >= 1 && s.p > 0.97 ? 1 : follow(s.p, s.goal, 8, dt);
      A(s.p, dt);
      const q = S.alongPath(P3, s.p * L), back = offset(q.pos, q.yaw, 0.3, 0, -gap - Math.sin(s.t * 9) * 0.08);
      b.pos = S.follow3(b.pos, S.ground(g, back[0], back[2], q.pos[1]), 8, dt); b.yaw = q.yaw; b.speed = p.speed;
      if (p.info.rig === 'biped') p.reach = { handR: b.at(0, b.h * 0.6, 0.4) };
      if (s.p >= 1) { g.sound('prompt_hit'); return award(g, 1.6 - s.t / (sec * 1.5)); }
    },
    bot(s, i) { if (tick(s, 'b', 0.2)) i.tap('use'); },
    draw: (c, w, h, s, g) => slim(c, w, h, s, g, o),
  }));
  A(1); A.end(); b.mode = modeB; b.speed = 0; p.reach = {}; p.stance = wasA; b.stance = wasB;
  return r;
}

// Coax a nervous companion along a path: walk ahead, and when they freeze, beckon them on.
// coax(g, who, path, { text, every, label })
export async function coax(g, who, path, o = {}) {
  const p = g.player, b = g.actor(who), P3 = [[...b.pos], ...path.map(q => g.pos(q))], L = S.pathLength(P3);
  const v = (o.speed || MOVE.coaxMps) / fit(g, o, L / (o.speed || MOVE.coaxMps) * 1.4), every = o.every || L / 3.5;
  const was = { w: g.sys.walkOnly, m: g.sys.speedMul, st: b.stance }; g.sys.walkOnly = true; g.sys.speedMul = 0.8;
  const B = S.track(g, b, P3); b.pose(o.pose || 'sneak');
  let d = 0, nextStop = every * 0.6, frozen = false, stops = 0;
  g.goal(o.text || 'Coax them along', P3.at(-1));
  await g.job((dt, j) => {
    const gap = flat(p.pos, b.pos);
    if (frozen) {
      B(d / L, dt);
      if (gap < 7) { g.ui.use = { action: 'use', label: o.label || 'Beckon' }; if (g.input.take('use')) { frozen = false; g.ui.use = null; g.ui.mark = { at: P3.at(-1) }; p.play('beckon'); g.sound('ui_ok'); g.score(25); b.pose(o.pose || 'sneak'); b.emote('worried'); o.onGo?.(g, stops); } }
      else g.ui.use = null;
    } else {
      const ahead_ = flat(p.pos, P3.at(-1)), left = flat(b.pos, P3.at(-1)); if (left < 3.5 || (ahead_ < left && gap > 1.2)) d = Math.min(L, d + v * dt);
      B(d / L, dt);
      if (d >= nextStop && d < L - 1) { frozen = true; stops++; nextStop += every; b.pose(o.freeze || 'shiver'); b.emote('fear'); g.sound(o.sound || 'creak'); g.ui.mark = { at: b }; o.onStop?.(g, stops); }
    }
    g.meter(o.meter || 'Along', d / L);
    return d >= L - 0.01;
  }, { kind: 'coax', bot: (i, j) => {
    if (frozen) { if (flat(p.pos, b.pos) > 5) g.botGo(b, j, false); else if ((j.f = (j.f || 0) + 1) > 25) { j.f = 0; i.tap('use'); } return; }
    const q = S.alongPath(P3, Math.min(L, d + MOVE.coaxGapM)).pos, t = d + MOVE.coaxGapM > L ? offset(P3.at(-1), heading(P3.at(-2), P3.at(-1)), 0, 0, 2.5) : q;
    if (flat(p.pos, t) > 0.3) g.botGo(t, j, false);
  }, end: () => { g.ui.goal = ''; g.ui.mark = null; g.ui.use = null; g.meter(null); } });
  B(1); B.end(); b.stance = was.st; b.emote('neutral'); g.sys.walkOnly = was.w; g.sys.speedMul = was.m;
}

// Chase down critters (or people) that scurry away. They tire after a while.
// roundUp(g, actors, { text, label, need, around, range, onCatch(g, a, n), keep })
export async function roundUp(g, list, o = {}) {
  const p = g.player, A = list.map(a => g.actor(a)), need = Math.min(A.length, o.need || A.length), c = g.pos(o.around || p), R = o.range || 12;
  const st = A.map((a, i) => ({ a, run: 0, rest: 0, got: false, t: i * 0.3, home: [...a.pos] }));
  let n = 0; const sp = (o.speed || MOVE.critterFleeMps) * ease(g);
  g.goal(o.text || 'Catch them!'); g.counter(o.label || 'Caught', 0, need);
  await g.job(dt => {
    for (const s of st) {
      if (s.got) continue; const a = s.a, d = flat(a.pos, p.pos);
      if (d < (o.r || 1.3) + a.r) {
        s.got = true; n++; a.stop(); g.counter(o.label || 'Caught', n, need); g.score(40);
        g.sound(o.sound || 'pickup', { at: a, rate: 1 + n * 0.07 }); g.fx(o.fx || 'poof', { pos: a.chest, scale: 0.7 }); p.play(o.anim || 'grab', { dur: 0.5, upper: true });
        o.onCatch?.(g, a, n); if (!o.keep) a.remove();
        continue;
      }
      if (s.rest > 0) { s.rest -= dt; continue; }
      if (d < MOVE.critterScareM * (o.scare || 1)) {
        s.run += dt;
        if (s.run > MOVE.critterTireSec) { s.run = 0; s.rest = 1.8; a.stop(); a.play('shake_off'); continue; }
        if ((s.t -= dt) <= 0 || !a.goal) {
          s.t = 0.7; let yaw = heading(p.pos, a.pos) + g.rand.range(-0.7, 0.7);
          if (flat(a.pos, c) > R) yaw = heading(a.pos, c) + g.rand.range(-1, 1);
          const to = spotNear(g, a.pos, 3, 5, { yaw, arc: 0.8 }) || spotNear(g, c, 2, R * 0.7, { from: a.pos });
          if (to) a.run(to, { speed: sp, direct: true });
        }
      }
    }
    g.ui.marks = st.filter(s => !s.got).map(s => ({ at: s.a }));
    return n >= need && (o.until ? o.until() : true);
  }, { kind: 'roundup', bot: (i, j) => { const s = st.filter(s => !s.got).sort((x, y) => flat(x.a.pos, p.pos) - flat(y.a.pos, p.pos))[0]; if (s) g.botGo(s.a, j); },
    end: () => { g.ui.marks = []; g.ui.goal = ''; g.counter(null); for (const s of st) if (!s.got && !s.a.gone) { s.a.stop(); if (!o.keep) s.a.remove(); } } });
  return n;
}

// Hold a pose or keep something steady in the world while a value drives it. Thin wrapper with a body reaction.
export function steadyOn(g, o = {}) {
  const a = g.actor(o.actor) || g.player;
  return g.games.steady({ ...o, onUpdate: (s, g, dt) => { if (o.faces !== false) a.emote(s.inside ? (o.good || 'determined') : (o.bad || 'worried')); o.onUpdate?.(s, g, dt); } }).then(r => { a.emote('neutral'); return r; });
}

// A quick chain of physical moves, each a prompt with its own clip and payoff. [[label, clip, then, opts]]
export async function combo(g, list, o = {}) {
  let sum = 0;
  for (const [i, [label, clip, then, x]] of list.entries()) {
    const r = await g.prompt({ label, window: 2.2, ...(o.prompt || {}), ...(x || {}) });
    sum += r === 'perfect' ? 1 : 0.7;
    if (clip) { const a = g.actor(x?.actor) || g.player; a.play(clip); await g.wait(g.quick ? 0 : Math.min(0.5, g.clip(clip).hit)); }
    await then?.(g, r, i);
  }
  return { q: sum / list.length };
}

// Tag someone who keeps running a loop. Each catch stops them for a moment.
// tagAlong(g, who, loop, { need, text, label, speed, onCatch })
export async function tagAlong(g, who, loop, o = {}) {
  const a = g.actor(who), p = g.player, need = o.need || 2; let k = 0, n = 0, rest = 0, t = 0, since = 0;
  a.follow(null); a.turn(null);
  g.goal(o.text || 'Catch them!', a); g.counter(o.count || 'Caught', 0, need);
  await g.job(dt => {
    t += dt;
    if (rest > 0) { rest -= dt; return false; }
    // Whoever is chased tires, so the chase always ends.
    since += dt; const v = (o.speed || 3.5) * clamp(1 - (since - 4) / 8, 0.35, 1);
    if (!a.goal) a.run(g.pos(loop[k++ % loop.length]), { speed: v }); else a.goal.speed = v;
    if (a.distTo(p) < (o.r || 1.8) + a.r) {
      n++; rest = 1.2; since = 0; a.stop(); a.turn(p); g.counter(o.count || 'Caught', n, need); g.score(40); g.sound(o.sound || 'pickup', { rate: 1 + n * 0.1 });
      p.play(o.anim || 'grab', { dur: 0.5, upper: true }); a.play(o.react || 'startle', { dur: 0.8 }); o.onCatch?.(g, n);
    }
    return n >= need && (talkLeft(g) <= 0 || t > 15);
  }, { kind: 'tag', bot: (i, j) => { if (a.distTo(p) > 1.5) g.botGo(a, j); }, end: () => { g.ui.goal = ''; g.ui.mark = null; g.counter(null); } });
  a.stop();
}
