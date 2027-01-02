// 1. Way Out West
import lines from './lines/tumbleweed.js';
import { HELP, K, LATE, PI, act, bar, bed, cam, clamp, cut, damp, extra, facing, fadeIn, fadeOut, fidget, fire, game, handheld, heard, help, key, later, lerp,
  panel, part, roam, say, shot, talk, view } from './lib.js';
import { Weed } from './weed.js';
import * as art from './art.js';

const weedGfx = () => import('./gfx/weed.js');
const home = () => import('./gfx/common.js');

const TWILIGHT = { sky: 'afterglow', sun: [12, 120], sunCol: [0.95, 0.75, 0.8], sunI: 1.0, env: 0.75, skyI: 0.24, skyTint: [0.45, 0.65, 1.5], desat: 0, smog: 0.4, smogH: 0.06, smogCol: [0.2, 0.13, 0.18], fog: 0.002, fogCol: [0.05, 0.07, 0.16], fogOwn: 1, fogMix: 0.3, exp: 1.6, sat: 1.05, lamps: 1, disc: 0, tint: [0.97, 0.98, 1.08], shade: [0, 0.005, 0.03], high: [0, 0, 0], far: 0.3, farNight: 1 };
const SEAGLOW = { ...TWILIGHT, sun: [10, 60], sunCol: [0.7, 0.75, 1.0], sunI: 0.6, skyI: 0.34, skyTint: [0.7, 0.8, 1.3], smog: 0.5, smogCol: [0.35, 0.22, 0.25], exp: 1.35, far: 0.5, farNight: 0.7 };

// ------------------------------------------------------------------ the tumbleweed
const OBS = { rock: ['early_rock', 1], bush: ['early_shrub', 1.1], yucca: ['early_yucca', 1], log: ['early_log', 1.1], cone: ['early_cone', 1.2], can: ['early_bin', 1.1], barrier: ['early_barrier', 1.1], kerb: ['early_sawhorse', 1], crate: ['early_boxes', 1.2] };
const KNOCK = new Set(['cone', 'can', 'crate']);
const SOUND = { can: 'clang', bush: 'crinkle', crate: 'crunch', cone: 'bonk', kerb: 'clank' };
const obsFor = kinds => kinds.map(k => OBS[k][0]);

// Sets the weed and what lies in its way on the course.
function course(g, o = {}) {
  const R = g.route('run'), run = o.bare ? { ...g.x.run, obs: [], gusts: o.gusts || [] } : g.x.run, w = g.p('weed');
  const ground = (d, off) => { const q = R.at(d, off); return g.w.height(q.x, q.z) + (o.lift ? o.lift(d) : 0); };
  const W = new Weed(run, o.len || R.len, ground, { speed: o.speed, ease: g.ease, d: o.d });
  const put = () => {
    const q = R.at(W.d, W.off), a = R.at(W.d + 3, W.off), b = R.at(W.d - 3, W.off);
    w.x = q.x; w.z = q.z; w.y = W.y + W.lift + K.weedRadiusM * w.s * 0.92; w.data.gy = ground(W.d, W.off); w.data.ry = Math.atan2(a.x - b.x, a.z - b.z); w.data.squash = W.squash;
    g.me.b.x = q.x; g.me.b.y = W.y; g.me.b.z = q.z;
  };
  W.obs.forEach((ob, i) => { const q = R.at(ob.d, ob.off), [m, s] = OBS[ob.kind]; ob.p = g.prop('ob' + i, m, [q.x, ground(ob.d, ob.off) - 0.03, q.z, ob.wide || ob.kind === 'barrier' ? q.ry : q.ry + i * 1.7], { s }); });
  W.gusts.forEach((q, i) => { const p = R.at(q.d, q.off); q.p = g.prop('gust' + i, '@gust', [p.x, ground(q.d, q.off), p.z, 0]); });
  put();
  return { R, W, w, put, run: g.x.run };
}

function weedCam(C, o = {}) {
  const { R, W, w } = C; let st = null, kick = 0;
  return shot((dt, g, S) => {
    const back = R.at(Math.max(0, W.d - K.weedCamDistM), W.off * 0.7), ahead = R.at(W.d + 8, W.off * 0.5);
    let bx = back.x, bz = back.z;
    if (W.d < K.weedCamDistM) { const e = K.weedCamDistM - W.d; bx -= Math.sin(back.ry) * e; bz -= Math.cos(back.ry) * e; }
    const by = Math.max(g.w.height(bx, bz), W.y) + K.weedCamHeightM + W.h * 0.3, ay = g.w.height(ahead.x, ahead.z) - K.weedCamDropM + (o.look || 0);
    const want = [bx, by, bz, ahead.x, ay, ahead.z];
    if (!st || Math.hypot(st[0] - bx, st[2] - bz) > 10) st = want.slice();
    for (let i = 0; i < 6; i++) st[i] = damp(st[i], want[i], i % 3 === 1 ? K.weedCamPerSec : 12, dt);
    kick = damp(kick, W.gust > 0 ? 6 : 0, 3, dt);
    return { pos: [st[0], st[1], st[2]], at: [lerp(st[3], w.x, 0.3), st[4], lerp(st[5], w.z, 0.3)], fov: 60 + kick * (S ? S.opts.motion : 1), roll: -W.vx * 0.004 };
  });
}

// Roll with the wind. o: { goal, label, end, each(dt, W, G), dusty, taught, stops: [[d, fn]] }
function tumble(g, C, o = {}) {
  const { W, w, put } = C, end = o.end || W.len;
  return game(g, {
    kind: 'tumble', mode: 'move', buttons: { act: 'Hop' }, goal: o.goal, cam: weedCam(C, o),
    help: help('A / D to steer, Space to hop. Roll through the gusts.', 'Steer with your thumb, tap Hop. Roll through the gusts.', 'Stick to steer, A to hop. Roll through the gusts.'),
    start(g, G) { g.vars.weed = W; g.vars.dusty = !!o.dusty; G.stops = (o.stops || []).slice(); G.got = 0; G.d0 = W.d; G.taught = !!o.taught; },
    update(dt, inp, g, G) {
      const ev = W.step(dt, inp); put();
      for (const e of ev) {
        if (e.k === 'hop') { g.sfx('whoosh', 0.35, 1.3); if (g.hud.hint) { G.taught = true; g.hint(''); } }
        else if (e.k === 'land') { if (e.v > 4) { g.sfx('crinkle', 0.4, 0.8 + g.rand() * 0.3); g.rumble(0.1, 40); if (g.vars.dusty) g.burst('dust', [w.x, W.y + 0.1, w.z], { n: 5, s: 0.6 }); } }
        else if (e.k === 'gust') {
          G.got++; e.q.p.hide(); g.sfx('whoosh', 0.6, 0.9); g.award(20); g.burst('leaves', [w.x, w.y, w.z], { n: 8, s: 0.8 });
          if (G.got % 6 === 0) G.hit(2, 'Riding the wind'); else { G.hits++; g.sfx('chime', 0.25, 1 + G.got * 0.03); }
        } else if (e.k === 'clear') { if (e.o.wide) G.hit(1, 'Cleared'); else { G.hits++; g.award(15); } g.sfx('whoosh', 0.4); }
        else if (e.k === 'bump') {
          const ob = e.o, p = ob.p; g.shake(0.3); g.rumble(0.4); g.sfx(SOUND[ob.kind] || 'bump', 0.6);
          G.miss(ob.wide ? 'Snagged' : 'Bonk');
          if (g.vars.dusty) g.burst(ob.kind === 'bush' ? 'leaves' : 'dust', [w.x, w.y, w.z], { n: 10, s: 0.8 });
          if (KNOCK.has(ob.kind)) { const x0 = p.x, z0 = p.z, dx = Math.sin(w.data.ry) * 3, dz = Math.cos(w.data.ry) * 3; g.over(0.6, u => { p.x = x0 + dx * u; p.z = z0 + dz * u; p.rx = u * 1.5; p.y = W.y + Math.sin(u * PI) * 0.5 + u * 0.15; }, 'out'); }
        }
      }
      if (!G.taught && W.obs.some(ob => ob.wide && !ob.done && ob.d - W.d < 14 && ob.d > W.d)) g.hint(help('Press Space to hop over it', 'Tap Hop to clear it', 'Press A to hop over it'));
      else if (g.hud.hint) g.hint('');
      while (G.stops.length && W.d >= G.stops[0][0]) fire(g, G.stops.shift()[1]);
      o.each?.(dt, W, G);
      g.loop('wind', 0.25 + W.v / 30 + (W.gust > 0 ? 0.2 : 0), 0.8 + W.v / 25);
      g.loop('scrub', W.grounded ? 0.1 : 0, 0.7);
      g.meter(o.label || 'Westward', (W.d - G.d0) / (end - G.d0));
      g.count(`Gusts ${G.got} / ${W.gusts.length}`);
      if (W.d >= end - 0.01) return G.result();
    },
    auto: () => W.auto(),
    skip(g, G) { for (const [, f] of G.stops) fire(g, f); },
    end() { W.d = end; W.y = W.ground(W.d, W.off); W.lift = 0; put(); g.vars.weed = null; },
  });
}

// ------------------------------------------------------------------ the market
const CARTONS = [['early_skim', 'Nonfat milk', 'skim', 'Too healthy'], ['early_cream', 'Farm cream', 'sour', 'Turned'], ['early_half', 'Half & half', null], ['early_choc', 'Chocolate milk', 'skim', 'Not for a White Russian']];
const RIGHT = 2;

// Sniff through the cartons until one will do.
function* cartons(g) {
  const me = g.me, at = CARTONS.map((_, i) => g.pos('c' + i)), out = new Set();
  const shelf = cam([at[0].x + 1.05, 1.36, -2], [at[0].x, 1.25, -2], 42, { dof: 0.4 });
  const face = cam([-7.75, 1.65, -0.55], [-7.4, 1.55, -2.0], 36, { dof: 0.5 });
  let i = 0;
  for (;;) {
    me.hide(); g.camera(shelf);
    const r = yield game(g, {
      kind: 'carton', mode: 'move', buttons: { act: 'Sniff' }, goal: 'Find something for a White Russian', help: help('A / D to look, Space to sniff', 'Swipe to look, tap Sniff', 'Stick to look, A to sniff'), points: 0,
      start(g, G) { G.i = i; },
      update(dt, inp, g, G) {
        const d = inp.dir === 'left' || inp.dir === 'up' ? -1 : inp.dir === 'right' || inp.dir === 'down' ? 1 : 0;
        if (d) { G.i = (G.i + d + 4) % 4; g.sfx('tick', 0.5); }
        g.vars.pick = 'c' + G.i;
        at.forEach((q, j) => { const p = g.p('c' + j), on = j === G.i; p.x = damp(p.x, q.x + (on ? 0.1 : 0), 14, dt); p.ry = q.ry + (on ? Math.sin(G.t * 3) * 0.25 : 0); });
        g.hud.track = { label: CARTONS[G.i][1], draw: (c, w, h, C) => { const cw = w / 4; for (let j = 0; j < 4; j++) bar(c, j * cw + 4, h * 0.3, cw - 8, h * 0.4, j === G.i ? C.mustard : out.has(j) ? C.rust : C.dim); } };
        if (inp.press && G.t > 0.25) { g.sfx('take', 0.5); return { i: G.i }; }
      },
      auto(g, G) {
        if (G.t < 0.6) return {};
        if (G.i === RIGHT) return { press: true };
        const s = Math.floor(G.t * 4); if (s === G.l) return {}; G.l = s; return { dir: 'right' };
      },
      skip: { i: RIGHT },
      end() { g.vars.pick = null; at.forEach((q, j) => g.p('c' + j).place(q)); },
    });
    i = r.i;
    const [model, , bad, label] = CARTONS[i];
    g.p('c' + i).hide(); me.show().place([-7.4, -2.0, -0.75]).hold(model); g.camera(face);
    me.overlay('sniffing'); yield 1.3; me.overlay(null);
    if (!bad) { g.judge(out.size ? 1 : 2, 'Fresh'); break; }
    g.judge(0, label); out.add(i);
    if (bad === 'sour') { g.sfx('gurgle', 0.4); me.act('recoil', 0.9); yield 0.4; }
    me.act(bad === 'sour' ? 'cough' : 'headshake', 1.2);
    if (g.speaking) { g.toast(g.block(bad).find(e => e.k === 'say').text); yield 1.6; } else yield talk(g, bad, { 0: face, keep: true });
    me.hold(null); g.p('c' + i).show();
    if (out.size >= K.clueTries) i = RIGHT;
  }
  yield heard(g, 6);
  yield talk(g, 'fresh', { 0: [face, act('me', 'nod')], keep: true });
}

// Fill in the cheque, field by field.
function writeCheque(g) {
  const c = g.p('cheque'), steps = [[0.2, 'Postdate it'], [0.4, 'Pay to the order of'], [0.58, 'Sixty-nine cents only'], [1, 'Sign it']];
  return game(g, {
    kind: 'cheque', mode: 'hold', buttons: { act: 'Write' }, goal: 'Write a cheque for sixty-nine cents', help: HELP.hold('write'),
    start(g, G) { G.v = 0; G.i = 0; G.k = 0; },
    update(dt, inp, g, G) {
      const on = !!(inp.held || inp.press);
      if (on) { G.v = Math.min(1, G.v + (inp.held ? dt / K.chequeSec : 0.06) * g.ease); if ((G.k -= dt) <= 0) { G.k = 0.4; g.sfx('pen', 0.5, 0.9 + g.rand() * 0.2); } }
      c.data.v = G.v;
      while (G.i < steps.length && G.v >= steps[G.i][0]) { G.i++; if (G.i < steps.length) g.sfx('tick', 0.5); }
      const q = Math.round(G.v * 30);
      g.hud.panel = panel('chq' + q, 'Cheque no. 199', (x, w, h) => art.cheque(x, w, h, q / 30));
      g.hud.track = { kind: 'bar', label: steps[Math.min(G.i, 3)][1], v: G.v, pips: [G.i, 4] };
      if (G.v >= 1) { G.hit(G.t < K.chequeSec + 2 ? 2 : 1, 'Signed'); return G.result(); }
    },
    auto: () => ({ held: true }),
    end() { c.data.v = 1; },
  });
}

// ------------------------------------------------------------------ the ambush
const BOWL = [9.2, 0.42, -2.2];
const KNEEL = [9.2, -1.55, PI];
const HOLD = [9.7, -1.35, -2.1];
const FLOOR = [8.62, -2.25, 0.1];

const rise = (g, to, sec = 0.35) => { const v = g.me.v, a = v.rise ?? 1; return g.over(sec, u => { v.rise = lerp(a, to, u); }, 'out'); };
function atBowl(g) { const me = g.me, bl = g.a('blond'); me.place(KNEEL, 'kneelBowl'); bl.place(HOLD, 'stoopHold'); bl.look('me'); me.v.rise = 1; bl.v.hold = 'me'; }

// Rushed through both doorways. Brace against each frame.
function rush(g) {
  const me = g.me, bl = g.a('blond'), x0 = 0.6, x1 = 8.2, frames = [3.08, 7.08];
  const put = x => { Object.assign(me.b, { x, z: -0.75, ry: PI / 2 }); Object.assign(bl.b, { x: x - 0.55, z: -0.95, ry: PI / 2 - 0.3 }); };
  return game(g, {
    kind: 'rush', mode: 'tap', buttons: { act: 'Brace' }, goal: 'Brace against the doorframes', help: HELP.tap('brace as you reach each doorway'),
    cam: shot((dt, g) => ({ pos: [Math.min(10.05, Math.max(5.2, me.x + 3.4)), 1.2, -0.6], at: [me.x - 0.3, 1.15, -0.8], fov: 55 })),
    start(g, G) { G.x = x0; G.i = 0; G.stop = 0; put(x0); me.overlay('hauled'); bl.overlay('hauling'); say(g, 'grab'); },
    update(dt, inp, g, G) {
      const f = frames[G.i], gap = f === undefined ? 9 : f - 0.35 - G.x, win = K.braceWindowM * g.window;
      if (G.stop > 0) G.stop -= dt;
      else {
        const sp = K.rushMps; G.x += sp * dt; me.b.speed = bl.b.speed = sp; put(G.x);
        if (f !== undefined) {
          g.hud.prompt = gap < win ? 'Brace!' : '';
          if (inp.press && gap < win && gap > -win) { G.hit(Math.abs(gap) < win * 0.4 ? 2 : 1, 'Braced'); G.i++; G.stop = 0.45; me.b.speed = bl.b.speed = 0; g.sfx('thud', 0.7); g.shake(0.3); g.hud.prompt = ''; }
          else if (inp.press) g.sfx('whoosh', 0.3);
          else if (gap < -win * 0.6) { G.miss('Through you go'); G.i++; g.tag('holes'); g.sfx('crunch', 0.7); g.shake(0.45); g.burst('dust', [f, 1.4, -0.3], { n: 12, s: 0.7 }); g.hud.prompt = ''; }
        }
      }
      g.hud.track = { kind: 'zone', label: 'Brace', pos: (G.x - x0) / (x1 - x0), lo: f === undefined ? 0 : (f - 0.35 - win - x0) / (x1 - x0), hi: f === undefined ? 0 : (f - 0.35 + win * 0.6 - x0) / (x1 - x0), sweet: f === undefined ? 0 : (f - 0.35 - x0) / (x1 - x0), pips: [G.hits, 2] };
      if (G.x >= x1) return G.result();
    },
    auto: (g, G) => ({ press: frames[G.i] !== undefined && G.stop <= 0 && frames[G.i] - 0.35 - G.x < 0.05 }),
    skip() { g.tag('holes'); },
    end() { put(x1); me.b.speed = bl.b.speed = 0; me.overlay(null); bl.overlay(null); g.block('grab'); },
  });
}

function dunk(g, n) {
  const me = g.me;
  return game(g, {
    kind: 'dunk', mode: 'hold', buttons: { act: 'Surface' }, goal: 'Come up for air', help: help('Keep pressing or hold Space to surface', 'Keep tapping or hold Surface', 'Keep pressing or hold A to surface'),
    start(g, G) {
      G.v = 0; G.under = K.dunkHoldSec; G.kick = 0; me.v.fight = 1; rise(g, 0, 0.25);
      g.after(0.2, () => { g.sfx('splash', 0.9); g.sfx('flush', 0.5); g.shake(0.4); g.rumble(0.5, 150); g.burst('splash', BOWL, { n: 14, s: 0.5 }); });
      g.setAmb('underwater'); g.loop('bubbles', 0.6); g.grade.sat = 0.7; g.grade.exp = 0.85; me.v.wet = 1;
    },
    update(dt, inp, g, G) {
      if (G.under > 0) { G.under -= dt; if (inp.press) { G.under -= 0.05; g.sfx('gurgle', 0.3); } }
      else {
        if (inp.press) { G.v += K.dunkPerPress * g.ease; G.kick = 1; g.sfx('splash', 0.3, 1.1 + g.rand() * 0.3); g.burst('splash', BOWL, { n: 3, s: 0.35 }); }
        G.v += (inp.held ? K.dunkRisePerSec * g.ease : -K.dunkSinkPerSec * 0.4) * dt + dt * K.dunkDriftPerSec;
        G.v = clamp(G.v, 0, 1);
        G.kick = Math.max(0, G.kick - dt * 5);
        me.v.rise = G.v * 0.7 + G.kick * 0.04;
        if (Math.floor(G.t * 5) !== G.k) { G.k = Math.floor(G.t * 5); g.burst('bubbles', BOWL, { n: 2, s: 0.5 }); }
      }
      g.hud.track = { kind: 'bar', label: G.under > 0 ? 'Glub' : 'Push up for air', v: G.v, pips: [n, 3] };
      if (G.v >= 1) { G.hit(G.t < 5 ? 2 : 1, 'Air!'); return G.result(); }
      if (G.t > K.dunkMaxSec) { G.miss('Hauled up'); return G.result(); }
    },
    auto: (g, G) => ({ held: true, press: Math.floor(G.t * 6) !== Math.floor((G.t - g.dt) * 6) }),
    end() {
      me.v.wet = 1; rise(g, 1, 0.3); g.setAmb('bath'); g.grade.sat = 1; g.grade.exp = 1;
      g.sfx('gasp', 0.8); g.sfx('splash', 0.6); g.burst('splash', [9.2, 0.7, -2.1], { n: 8, s: 0.4 });
    },
  });
}

export default {
  lines,
  spare: ['sour', 'skim'],
  scenes: [
    {
      id: 'desert', title: 'Way out west', set: 'desert', look: 'dusk', opts: { look: TWILIGHT, shadowExt: 20 }, music: 'western', amb: 'desert', gfx: weedGfx,
      me: null, props: { weed: ['@weed', 'start', { s: 1.25 }] }, need: ['early_weed', ...obsFor(['rock', 'bush', 'yucca', 'log'])],
      *run(g) {
        const C = course(g, { speed: K.weedSpeedMps }), { W, w, R } = C;
        g.vars.weedLight = 0.4;
        // low in the grass as the light goes
        const f = R.at(1, 3.2), fy = g.w.height(f.x, f.z), f2 = R.at(4, 3.0);
        g.camera(cam([f.x, fy + 0.55, f.z + 2.5], () => [w.x, w.y + 0.35, w.z - 1], 45, { to: [f2.x, g.w.height(f2.x, f2.z) + 0.9, f2.z], sec: 6, dof: 0.4 }));
        fadeIn(g, 2.5); bed(g, 'wind', 0.3);
        g.banner('Los Angeles', '1991');
        yield 1.5;
        W.mul = 0.3; W.v = 1;
        const roll = g.tick(dt => { W.step(dt, {}); C.put(); });
        say(g, part(g, 'west', 0, 1));
        yield 3; roll(); W.mul = 1; bed(g, 'wind', 0);
        g.mark('roll');
        // the pace eases a little while the Stranger is still talking
        const crest = C.run.crest;
        yield tumble(g, C, { goal: 'Ride the wind west', label: 'Down from the hills', dusty: true,
          stops: [[1, () => say(g, part(g, 'west', 1))], [crest - 20, () => say(g, part(g, 'city', 0, 1))]],
          each: (dt, W) => { W.mul = g.speaking && ((W.d > crest - 60 && W.d < crest - 20) || W.d > W.len - 40) ? K.weedWaitMul : 1; } });
        W.mul = 1;
        // over the edge, and the city opens below
        const e = g.pos('edge');
        g.camera(cam([e.x, e.y + 1.5, e.z + 6], [e.x, e.y, e.z - 100], 55, { to: [e.x, e.y + 14, e.z - 4], at2: [e.x, e.y - 60, e.z - 500], sec: 9, dof: 0 }));
        const x0 = w.x, y0 = w.y, z0 = w.z; w.data.air = true;
        g.over(3, u => { w.z = z0 - u * 24; w.x = x0 + u * 2; w.y = y0 + 2 * u - 14 * u * u; }, 'linear');
        g.after(3, () => w.hide());
        say(g, part(g, 'city', 1));
        yield 4; yield heard(g, 25); yield 1;
        yield fadeOut(g, 1.5);
      },
    },
    {
      id: 'streets', title: 'Through the city', set: 'early_shore', look: 'night', opts: { look: { exp: 1.8, sunI: 0.5 }, shadowExt: 20 }, music: 'western', amb: 'city', gfx: weedGfx,
      me: null, props: { weed: ['@weed', 'start', { s: 1.25 }], car1: ['sedan', [60, 90, -PI / 2], { hidden: true }], car2: ['sedan2', [-60, -10, PI / 2], { hidden: true }], car3: ['taxi', [-6.8, 0, 0], { hidden: true }] },
      need: ['early_weed', ...obsFor(['cone', 'can', 'barrier', 'kerb', 'crate'])],
      *run(g) {
        const run = g.x.run;
        const C = course(g, { speed: K.weedStreetMps, len: run.sand - 8, lift: () => 0.05 }), { W, w } = C;
        g.camera(cam([2.4, 0.7, 157], () => [w.x, w.y + 0.5, w.z], 45, { dof: 0.2 })); g.vars.weedLight = 0.6; fadeIn(g, 1.2);
        W.mul = 0.6;
        const roll = g.tick(dt => { W.step(dt, {}); C.put(); });
        say(g, part(g, 'streets', 0, 1));
        yield 1.6; roll(); W.mul = 1;
        g.mark('streets');
        const pass = (id, a, b, sec) => { const c = g.p(id); c.place(a).show(); c.v = 14; c.move(b, { sec, ease: 'linear' }); g.after(sec, () => c.hide()); };
        const cross = (id, d, dir) => () => { const z = 170 - d + dir * 3.5; pass(id, [-dir * 50, z, dir * PI / 2], [dir * 60, z, dir * PI / 2], 7); g.after(2.6, () => g.sfx('passby', 0.6)); };
        yield tumble(g, C, { goal: 'Roll on toward the sea', label: 'Across town', taught: true,
          stops: [[1, () => say(g, part(g, 'streets', 1))], [run.cross[0] - 45, cross('car1', run.cross[0], 1)],
            [100, () => { pass('car3', [-6.9, w.z - 110, 0], [-6.9, w.z + 60, 0], 12); g.after(4.5, () => g.sfx('passby', 0.5)); }],
            [run.cross[1] - 45, cross('car2', run.cross[1], -1)]] });
        g.camera(weedCam(C));
        yield heard(g, 6);
        yield fadeOut(g, 0.8);
      },
    },
    {
      id: 'surf', title: 'The edge of the West', set: 'early_shore', look: 'dusk', opts: { look: SEAGLOW, shadowExt: 16 }, music: 'western', amb: 'sea', gfx: weedGfx,
      me: null, props: { weed: ['@weed', 'sand', { s: 1.25 }] }, need: ['early_weed'],
      *run(g) {
        const run = g.x.run, s0 = run.sand + 4;
        const C = course(g, { speed: K.weedSpeedMps * K.weedSandMul, d: s0, len: run.surf - 4, bare: true, gusts: [[s0 + 12, -2.5], [s0 + 22, 2], [s0 + 32, -1]] });
        const { W, w } = C; g.vars.weedLight = 0.2;
        g.camera(cam([3, w.y + 0.6, w.z + 4], [-6, w.y + 0.5, w.z - 14], 50, { dof: 0.2 })); fadeIn(g, 1.2); bed(g, 'waves', 0.4);
        yield 1.5;
        g.mark('sand');
        yield tumble(g, C, { goal: 'One last stretch to the water', label: 'To the surf', dusty: true, taught: true, look: 0.6, stops: [[s0 + 18, () => say(g, 'surf')]] });
        // the tide takes it
        const y = w.y, z = w.z, x = w.x; w.data.air = true;
        g.camera(cam([x + 5, y + 0.7, z + 3], [x - 4, y + 0.8, z - 7], 50, { to: [x + 6, y + 1.3, z + 4], at2: [x - 14, y + 1.5, z - 16], sec: 8, dof: 0.2 }));
        g.over(9, u => { const k = Math.min(1, u * 2.5); w.z = z - 5 * k - u * 6; w.y = y - 0.3 * k + Math.sin(u * 30) * 0.06; w.x = x - u * 2; }, 'linear');
        g.after(2.5, () => { g.sfx('splash', 0.5); g.burst('splash', [w.x, w.y, w.z], { n: 14 }); });
        yield heard(g, 10); yield 3.5;
        yield fadeOut(g, 1.8);
      },
    },
    {
      id: 'market', title: 'Half and half', set: 'market', look: 'night', music: 'easy', amb: 'store', gfx: () => import('./gfx/market.js'), onscreen: ['tv'],
      me: ['dude_robe', [-6.8, -10.6, 0]],
      cast: { clerk: ['clerk', 'idle', { fixed: true }], tv: ['news', 'talk', { model: 'donnelly', fixed: true, name: 'Television' }],
        x1: extra('patron', 'x1', 'inspect'), x2: extra('patron2', 'x2', 'reach'), x3: extra('man2', [-2.9, 0.5, PI / 2], 'look'), x4: extra('woman', 'x4', 'idle') },
      props: { ...Object.fromEntries(CARTONS.map(([m], i) => ['c' + i, [m, 'c' + i, { s: 1.15 }]])), cheque: ['@cheque', 'pad', { hidden: true, s: 1.3 }] },
      need: [...CARTONS.map(c => c[0]), 'groceries'],
      *run(g) {
        const me = g.me, clerk = g.a('clerk'), tv = g.a('tv'); me.v.glasses = true; me.gait = 'walkSlow'; tv.look('none');
        fidget(g, ['x1', 'x2', 'x3', 'x4'], ['pick', 'shrug', 'nod'], 4);
        g.camera(cam([-6.2, 1.5, 1.5], [-7.0, 1.4, -10], 36, { to: [-6.2, 1.5, 2.5], sec: 8 })); fadeIn(g, 1);
        me.walk([-6.8, -5], { speed: 0.9 });
        say(g, part(g, 'market', 0, 1)); yield 4.5;
        g.camera(null); g.mark('aisle');
        say(g, part(g, 'market', 1, 2));
        yield roam(g, [
          { at: 'dairy', label: 'Browse the dairy case', r: 1.4 },
          { at: 'jerky', label: 'Eye the jerky', opt: true, r: 1.3, say: 'snacks' },
          { at: [-6.4, -9.0], label: 'Heed the wet floor sign', opt: true, r: 1.3, do: function* () { me.act('stumble', 1); g.sfx('squeal', 0.3, 1.6); g.toast('The sign was right.'); yield 1.2; } },
        ], { goal: 'Find the half and half' });
        me.place('dairy'); me.gait = 'walk';
        g.mark('dairy');
        yield cartons(g);
        g.camera(null); me.place([-7.3, -1.6, 0.3]);
        g.mark('walk');
        say(g, part(g, 'market', 2));
        yield g.go([-1.9, 6.6], 'Take it to the checkout', { r: 1.5, mul: 0.85 });
        yield cut(g, () => { me.place([-2.03, 8.6, -PI / 2 - 0.1]).hold(null); g.p('c' + RIGHT).place([-3.0, 0.88, 7.3, 1.2]).show(); g.camera(view(g, 'till')); });
        g.p('c' + RIGHT).move([-3.0, 0.905, 8.45, 1.2], { sec: 1.6 });
        yield 1.2; clerk.act('pick', 0.8); yield 0.5; g.sfx('beep', 0.6); g.sfx('register', 0.5);
        yield heard(g, 12); g.quiet();
        g.mark('till');
        const D = cam([-3.6, 1.62, 9.3], [-1.95, 1.6, 8.6], 36, { dof: 0.5 }); const CL = cam([-2.5, 1.6, 9.3], [-4.1, 1.48, 8.0], 32, { dof: 0.5 });
        const [tx, ty, tz, tr] = g.x.tv, TV = cam([tx + Math.sin(tr) * 0.62, ty + 0.06, tz + Math.cos(tr) * 0.62], [tx, ty - 0.02, tz], 34, { dof: 0.5, to: [tx + Math.sin(tr) * 0.5, ty + 0.04, tz + Math.cos(tr) * 0.5], sec: 6 });
        // the narrator loses his thread while the cheque is filled in
        me.look('clerk'); clerk.look('me').feel('bored');
        g.vars.tv = true;
        yield talk(g, part(g, 'lazy', 0, 1), { 0: [view(g, 'till', 0.12, 8), act('me', 'stretch', 1.4)], keep: true });
        g.mark('cheque');
        const chq = g.p('cheque'); chq.place([-2.48, 0.962, 8.57, PI / 2]).show(); g.sfx('paper', 0.6);
        me.pose('signCheque');
        say(g, part(g, 'lazy', 1)); say(g, part(g, 'lost', 0, 1));
        g.camera(cam([-3.3, 1.75, 10.3], [-2.35, 1.3, 8.6], 50, { to: [-3.15, 1.7, 10.1], sec: 8, dof: 0.3 }));
        yield writeCheque(g);
        yield 0.6; me.pose('idle'); g.camera(D);
        yield heard(g, 12); g.quiet();
        yield talk(g, part(g, 'lost', 1), { 0: [CL, later(1.2, () => clerk.act('shrug', 1))], 1: [view(g, 'till', 0.1, 4), act('me', 'shrug')], keep: true });
        me.look([tx, ty, tz, 0]); bed(g, 'chopper', 0.12, 1.2);
        yield talk(g, 'tv', { 0: [TV, act('tv', 'point'), later(2.5, act('tv', 'fist'))], keep: true });
        chq.hide(); me.pose('idle').look('clerk'); g.sfx('rip', 0.6); bed(g, 'chopper', 0);
        yield talk(g, 'check', { 0: [D, act('me', 'offerUp')], end: [CL, act('clerk', 'headshake')], keep: true });
        yield 1.2;
        g.p('c' + RIGHT).hide(); me.hold('groceries'); g.sfx('crinkle', 0.6);
        yield fadeOut(g, 0.8);
      },
    },
    {
      id: 'court', title: 'Home again', set: 'court', look: 'night', music: 'mellow', amb: 'night', gfx: home,
      me: ['dude_robe', 'start', 'idle', { hold: 'groceries' }], props: { car: ['torino', 'car'] },
      *run(g) {
        const me = g.me; me.v.glasses = true; key(g, 0.2, '#ffc890');
        g.camera(cam([0.6, 1.5, 4.5], [0, 1.4, 10.6], 45, { to: [0.6, 1.5, 3.5], sec: 5 })); fadeIn(g, 1);
        me.walk([0, 7.5], { speed: 1.1 });
        say(g, 'home'); yield 2.6;
        g.camera(null); g.mark('walk');
        yield roam(g, [
          { at: 'door', label: 'Let yourself in', r: 1.8 },
          { at: 'birdbath', label: 'Greet the birdbath', opt: true, r: 1.6, line: 'birdbath', pre: () => me.place('birdbath'), plan: { 0: [cam([-1.0, 1.5, 5.6], [-1.8, 1.2, 3.6], 45), act('me', 'nod')] } },
          { at: 'gnome', label: 'Nod to the gnome', opt: true, r: 1.6, do: function* () { me.place('gnome'); g.camera(cam([1.6, 0.7, 4.3], [2.6, 0.3, 3.4], 40, { dof: 0.6 })); me.act('nod'); g.toast('The gnome keeps his counsel.'); yield 1.8; g.camera(null); } },
          { at: 'mail', label: 'Check the mail', opt: true, r: 1.6, do: function* () { g.sfx('clank', 0.4); g.toast('A pizza flyer and something from the landlord. Leave it.'); yield 1.6; } },
        ], { goal: 'Head up the path to your door' });
        me.place([0, 0.3, -6.9, PI]); g.camera(view(g, 'door', 0.2, 3));
        g.sfx('keys', 0.6); yield 0.6; g.sfx('door', 0.7);
        yield fadeOut(g, 0.7);
      },
    },
    {
      id: 'ambush', title: 'Uninvited guests', set: 'bungalow', look: 'night', inside: 'night', opts: { ins: { ...LATE.ins, lampI: 1.0, bakeI: 0.5, amb: 0.1, exp: 1.15 } }, amb: 'room', gfx: home,
      me: ['dude_robe', 'outside', 'idle', { hold: 'groceries' }],
      cast: { blond: [[1.6, 0.2, -2.2], 'menace', { hidden: true, fixed: true }], woo: [[1.0, -0.6, -PI / 2], 'backTurned', { hidden: true, fixed: true }] },
      props: { rug: ['rug', 'rug'], bag: ['bag', [0.3, 0, 1.9, 0.5]], groc: ['groceries', [0.2, 0, 1.5, 0.3], { hidden: true }], specs: ['shades', [9.2, 0.31, -2.15, 0.6], { hidden: true, s: 1.3 }] },
      need: ['ball'],
      *run(g) {
        const me = g.me, bl = g.a('blond'), woo = g.a('woo'); me.v.glasses = true; me.fixed = true;
        key(g, 0.22, '#ffd8b0');
        g.camera(cam([0.9, 1.5, -0.6], [-0.3, 1.4, 2.8], 48)); fadeIn(g, 0.8); g.sfx('door', 0.7);
        yield me.walk([0.0, 1.2], { speed: 1.1, direct: true });
        me.hold(null); g.p('groc').show(); g.sfx('crinkle', 0.5); me.act('stretch', 1.2); yield 0.8;
        // seized from behind
        bl.show().place([0.5, 0.75, -0.8], 'grab'); g.sfx('sting', 0.6); g.sfx('cloth', 0.9); g.shake(0.5); g.setMusic('brawl');
        me.face(PI / 2, true); me.act('gasp', 0.8);
        g.camera(handheld(cam([1.6, 1.5, 1.9], [0.2, 1.5, 1.0], 50), 0.05)); yield 0.7;
        g.mark('rush');
        yield rush(g);
        g.quiet();
        atBowl(g);
        // framings in the bathroom
        const LOW = handheld(cam([8.75, 1.0, -2.5], [9.4, 1.36, -1.5], 55), 0.02);   // from beside the bowl, looking up
        const SIDE = handheld(cam([7.5, 1.3, -1.5], [9.3, 0.6, -1.75], 58), 0.02);
        const TOP = cam([8.0, 1.9, -0.9], [9.3, 0.6, -1.85], 52);
        g.camera(SIDE);
        yield dunk(g, 0);
        yield talk(g, 'dunk1', { 0: [LOW, () => g.shake(0.2)], keep: true });
        g.camera(TOP);
        yield dunk(g, 1);
        g.mark('dunk2');
        yield talk(g, 'dunk2', { 0: LOW, 1: [handheld(cam([8.95, 1.1, -2.45], [9.5, 1.45, -1.45], 48), 0.03), () => { g.shake(0.3); }], keep: true });
        yield talk(g, 'look', { 0: [LOW, later(2.4, () => { rise(g, 0.8, 0.6); g.sfx('drip', 0.6); })], keep: true });
        g.camera(SIDE);
        yield dunk(g, 2);
        me.v.glasses = false; g.p('specs').show();
        g.setMusic('tension');
        yield talk(g, 'owe', { 0: [LOW, () => g.shake(0.15)], keep: true });
        g.mark('rug');
        // dropped on the tiles
        const drop = () => { bl.v.hold = null; me.place(FLOOR, 'sitSlumped'); me.v.wet = 1; bl.place([9.3, -0.55, PI + 0.4], 'menace'); bl.look('me'); };
        yield cut(g, () => { drop(); g.sfx('thud', 0.6); g.camera(cam([8.75, 0.95, -0.45], [8.95, 0.7, -2.3], 46, { dof: 0.4 })); }, 0.2);
        const DUDE = cam([8.8, 0.95, -0.55], [8.9, 0.72, -2.3], 44, { dof: 0.4 }), TIGHT = cam([8.75, 0.95, -0.9], [8.65, 0.85, -2.3], 36, { dof: 0.5 });
        const BLOND = cam([8.65, 1.0, -2.05], [9.3, 1.55, -0.55], 46, { dof: 0.4 });
        const HALL = cam([8.4, 1.3, -0.8], [1.0, 1.2, -0.75], 26, { dof: 0.3 });
        woo.show().place([1.0, -0.75, -PI / 2], 'backTurned');
        bl.place([9.85, -1.3, -1.9], 'arms');
        g.camera(HALL); g.sfx('zipper', 0.5); yield 0.5; bed(g, 'pour', 0.25, 0.8);
        yield talk(g, 'rug', { 0: HALL, 1: [TIGHT, act('me', 'offerUp'), () => bed(g, 'pour', 0)], keep: true });
        bed(g, 'pour', 0);
        bl.place([9.3, -0.55, PI + 0.4], 'idle'); me.look('blond');
        yield talk(g, 'wrong', { by: { blond: BLOND, dude: DUDE }, 0: act('blond', 'point'), 1: act('me', 'wipe'), 2: act('blond', 'point'), 3: [TIGHT, act('me', 'doubletake')], keep: true });
        yield talk(g, 'ring', { 0: [DUDE, act('me', 'wave'), later(3, act('me', 'shrug'))], keep: true });
        g.mark('specs');
        // fish the shades back out
        me.look(null); me.place(facing(g, [8.95, -1.65], [9.2, -2.2]), 'kneelFish');
        me.v.fish = [-0.02, 0.36, 0.6];
        g.camera(cam([10.05, 1.5, -1.3], [9.1, 0.55, -2.0], 55));
        yield g.scrub({ verb: 'Fish around', goal: 'Fish your sunglasses out of the bowl', n: 8, sfx: 'drip', done: 'Got them', onFill: (g, v) => { me.v.dip = v < 0.9 ? 1 : 0.3; } });
        g.p('specs').hide(); me.place(FLOOR, 'sitSlumped'); me.v.glasses = true; me.look('blond'); g.sfx('drip', 0.6);
        bl.hold('ball').pose('bowlHold');
        yield talk(g, 'ball', { 0: [cam([8.7, 1.0, -2.0], [9.3, 1.45, -0.55], 48, { dof: 0.4 }), () => bl.look('none')], 1: [TIGHT, () => bl.look('me')], keep: true });
        g.mark('rich');
        bl.hold(null).pose('idle'); g.sfx('thud', 0.7);
        woo.place([2.2, -0.75, PI / 2], 'idle');
        yield talk(g, 'rich', { 0: [BLOND, () => bl.look('woo')], 1: [HALL, () => { g.setMusic(null); woo.walk([4.6, -0.75], { speed: 2, direct: true }); g.sfx('dun', 0.4); }],
          2: [cam([8.9, 1.1, -1.9], [7.6, 1.55, -0.75], 46, { dof: 0.4 }), () => { woo.place(facing(g, [7.6, -0.75], me), 'hips'); me.look('woo'); }],
          3: [TIGHT, () => { me.v.chin = 0.25; me.act('tip', 1.2); }], keep: true });
        me.v.chin = 0;
        woo.place([6.4, -0.75, -PI / 2], 'idle'); bl.place([7.4, -0.75, -PI / 2], 'idle'); bl.look(null); me.look(null);
        const OUT = cam([9.9, 1.2, -0.75], [0, 1.2, -0.75], 40, { dof: 0.2 });
        yield talk(g, 'leave', { 0: [OUT, () => { woo.walk([-0.3, -0.75], { speed: 2.2, direct: true }); }],
          1: [OUT, () => { bl.face(PI / 2, true); bl.act('shrug', 1.2); }], keep: true });
        bl.walk([-0.3, -0.75], { speed: 2.4, direct: true });
        yield 1.8; g.sfx('slam', 0.8);
        g.camera(cam([8.9, 1.0, -0.3], [8.95, 0.7, -2.3], 50, { to: [8.9, 1.3, 0.0], sec: 4 })); me.act('headshake', 1.4); g.sfx('drip', 0.5);
        yield 2.2; yield fadeOut(g, 1.2);
      },
    },
  ],
};
