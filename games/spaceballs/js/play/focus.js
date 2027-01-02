// Concentration: keep a wandering spark inside a drifting ring to build power. See README.md.
import { clamp, damp, lerp, smooth, v3 } from '../core/util.js';
import { FEEL, hpBar, activity, done, lose, fire, say, has, cue, hold, emit, win, isTouch, shapeStick, hint, flub, quip, mood, gate, keep, seated, streakRate } from './util.js';

const F = FEEL.focus;
export const FOCUS = {
  schwartz: { label: 'Schwartz', color: '#ffc040', hex: 0xffc040, beam: 'schwartzGold', loop: 'schwartz', pose: 'castHold', btn: 'Focus', fx: 'glitter' },
  dark: { label: 'Schwartz', color: '#50ff70', hex: 0x40ff60, beam: 'schwartz', loop: 'schwartz', pose: 'castHold', btn: 'Focus', fx: 'sparks' },
  lift: { label: 'Lift', color: '#ffc040', hex: 0xffc040, beam: 'schwartzGold', loop: 'schwartz', pose: 'strain', btn: 'Lift', fx: 'dust', hint: 'Hold and follow the ring to raise it. Fight the wobbles.' },
  reverse: { label: 'Reverse', color: '#ffc040', hex: 0xffc040, beam: 'schwartzGold', loop: 'schwartz', pose: 'strain', btn: 'Push', fx: 'shockwave', surges: 1.4, hint: 'Hold on and wrestle that switch over. It pushes back!' },
  beam: { label: 'Transporter', color: '#70c0ff', hex: 0x70c0ff, beam: 'tractor', loop: 'tractor', pose: 'type', btn: 'Energize', fx: 'beamIn', hint: 'Keep the beam aligned while the signal locks.' },
  dock: { label: 'Alignment', color: '#80ffb0', hex: 0x80ffb0, beam: null, loop: 'engine', pose: null, btn: 'Thrust', fx: 'steam', path: 'dock', hint: 'Line up the docking clamps and hold thrust.' },
  romance: { label: 'Romance', color: '#ff7ab0', hex: 0xff7ab0, beam: null, loop: 'heartbeat', pose: null, btn: 'Lean in', fx: 'hearts', calm: true, hint: 'Hold on and drift closer, gently.' },
  tractor: { label: 'Tractor beam', color: '#60ff90', hex: 0x60ff90, beam: 'tractor', loop: 'tractor', pose: null, btn: 'Pull', fx: 'flash' },
};
const SLIPS = ['Lost the thread. Was that lunch you were thinking of?', 'Concentrate. Pretend it matters.', 'The power flickers, unimpressed.'];

export const focus = activity({
  id: 'focus', buttons: { a: 'Focus' }, stick: true, aim: true, hint: 'Hold focus and keep the spark inside the ring.',
  init(g, s, o) {
    const named = FOCUS[o.style || o.preset] ? o.style || o.preset : o.lift ? 'lift' : null, words = `${o.label || ''} ${o.text || ''}`;
    s.guess = !named;
    s.style = named || (/tractor/i.test(words) ? 'tractor' : /transport|teleport|beam/i.test(words) ? 'beam' : /dock|align|land|park/i.test(words) ? 'dock' : /romanc|kiss|lean in|\blove\b/i.test(words) ? 'romance' : 'schwartz');
    const S = s.S = FOCUS[s.style];
    Object.assign(s, { cx: 0, cy: 0, k: o.from || 0, inside: 0, sweet: 0, ph: 0, grace: 0, stage: 0, floor: o.from || 0, surgeT: F.surgeEveryS, warn: 0, surge: 0, sx: 0, sy: 0, on: false, offT: 0, slips: 0, glow: 0, trail: [] });
    s.dur = o.dur || F.durS; s.stages = o.stages ?? (s.dur >= 5 ? F.stages : 1);
    s.color = o.color || S.color; s.hex = o.hex || (typeof o.color === 'string' && o.color[0] === '#' ? parseInt(o.color.slice(1), 16) : S.hex);
    s.panel = { kind: 'zone', look: 'focus', x: 0, y: 0, tx: 0, ty: 0, r: 0.3, s, size: [190, 190] };
    g.activity.buttons = { a: o.button || (s.guess ? 'Focus' : S.btn) };
    if (!o.hint && S.hint && !s.guess) g.hint(S.hint, 6);
    s.who = o.who ? g.thing(o.who, true) : g.player;
    s.kept = keep(s.who);
    const pose = o.pose !== undefined ? o.pose : (o.style || o.preset || o.lift) ? S.pose : null;
    if (pose && s.who && !seated(s.who)) { s.who.pose(pose); s.posed = true; }
    // something to raise
    const L = o.lift; if (L) { const th = g.thing(L.thing || L.at || L); s.lift = { th, y: th.y, h: L.h ?? o.height ?? 3, x: th.x, z: th.z, to: L.to ? g.pos(L.to) : null, cur: 0, roll: th.roll || 0 }; if (th.isActor) { s.lift.fixed = th.fixed; th.fixed = true; } }
    const M = o.slide; if (M) { const th = g.thing(M.thing); s.slideTo = { th, a: { x: th.x, y: th.y, z: th.z }, b: g.pos(M.to) }; }
    if (o.channel) { const th = g.thing(o.channel.thing); s.chan = { th, k: o.channel.k, a: o.channel.from ?? th.st[o.channel.k] ?? 0, b: o.channel.to ?? 1 }; }
    s.target = o.target ? (g.thing(o.target, true) || g.pos(o.target)) : s.lift?.th || s.slideTo?.th || s.chan?.th || null;
    let beam = o.beam;
    if (beam === undefined && s.target && s.who && S.beam && (o.style || o.preset || o.lift)) beam = { from: s.who, to: s.target, fx: S.beam, color: S.beam === 'tractor' ? s.hex : undefined };
    if (beam) {
      const src = g.thing(beam.from, true) || beam.from;
      let to = beam.to; const tt = g.thing(to, true);
      if (tt?.isProp && !beam.raw && (s.lift || o.style || o.preset)) { s.aimPt = v3(); s.aimOn = tt; this.aimPt(s); to = s.aimPt; }
      s.em = emit(g, s, beam.fx || S.beam || 'schwartzGold', src, { to, off: beam.off || [0.2, 1.3, 0.5], scale: beam.scale, color: beam.color });
      s.em.k = 0.2; s.beamTo = to; s.beamFrom = src;
      if (!s.target) s.target = tt || g.pos(beam.to);
    }
    if (s.who && s.target && pose && !seated(s.who)) s.who.face(s.target);
    s.hum = hold(g, s, o.loop || S.loop, 0.15, 0.8);
    [s.panel.tx, s.panel.ty] = this.spot(s, 0);
    s.seed = g.rand() * 10;
  },
  aimPt(s) { const t = s.aimOn, h = (t.size?.[1] || 1) * (t.scale || 1); s.aimPt.x = t.x; s.aimPt.y = t.y + (t.def?.ground || !t.model ? h * 0.5 : 0); s.aimPt.z = t.z; },
  spot(s, t) {
    const o = s.o, amp = Math.min(1, o.drift ?? 1) * (0.55 + 0.45 * smooth(s.t / 3));
    const path = o.path || (s.guess ? null : s.S.path);
    if (path === 'circle') return [Math.cos(t) * 0.55 * amp, Math.sin(t) * 0.55 * amp];
    if (path === 'line') return [Math.sin(t) * 0.65 * amp, 0];
    if (path === 'rise') return [Math.sin(t * 1.3) * 0.45 * amp, lerp(-0.5, 0.5, s.k)];
    if (path === 'dock') { const k = 1 - s.k * 0.7; return [Math.sin(t * 1.1) * 0.6 * amp * k, Math.cos(t * 0.8) * 0.5 * amp * k]; }
    if (path === 'still') return [0, 0];
    return [(Math.sin(t) * 0.45 + Math.sin(t * 2.3 + 1) * 0.1) * amp, (Math.sin(t * 1.37 + 1) * 0.4 + Math.cos(t * 1.9) * 0.1) * amp];
  },
  update(g, s, dt, I) {
    const o = s.o, P = s.panel, touch = isTouch(I), dr = (o.drift ?? 1) * g.diff.foe * (g.assist ? 0.7 : 1);
    // surges: the power shoves back, after a warning
    const surges = o.surges ?? (s.dur >= 5 && dr > 0 && !(s.guess && s.style !== 'schwartz') ? s.S.surges || 1 : 0);
    if (surges) {
      s.surgeT -= dt * surges;
      if (s.surgeT < F.surgeWarnS && !s.warn && s.surge <= 0) { s.warn = 1; const a = g.rand() * 6.28; s.sx = Math.cos(a); s.sy = Math.sin(a); g.sfx('creak', { vol: 0.4 }); cue(s, 'warn'); say(g, s, 'surge'); if (s.lift) g.fx('dust', { at: s.lift.th, scale: 1.5 }); }
      if (s.surgeT <= 0) { s.warn = 0; s.surge = 0.7; s.surgeT = F.surgeEveryS * g.rand.range(0.8, 1.3); g.shake(0.2); g.sfx('whoosh', { vol: 0.4, rate: 0.7 }); }
      s.surge -= dt;
    }
    s.ph += dt * F.driftPerS * 1.1 * dr * (s.surge > 0 ? 1.5 : 1);
    const [tx, ty] = this.spot(s, s.ph);
    // ease in from wherever, and widen a little for strugglers
    const help = 1 + Math.min(0.35, s.slips * 0.07);
    P.tx = tx; P.ty = ty; P.r = Math.min(0.7, (o.r || F.rNdc) * win(g) * help * (touch ? 1.15 : 1));

    // steering
    let px = Math.sin(s.t * 1.9 + s.seed) * F.pushPerS * dr, py = Math.cos(s.t * 1.3 + s.seed) * F.pushPerS * dr;
    if (s.surge > 0) { px += s.sx * F.surgeK * 0.6 * Math.min(1.3, dr); py += s.sy * F.surgeK * 0.6 * Math.min(1.3, dr); }
    let holding = fire(I) || o.noHold || g.assist;
    if (touch) {
      // one thumb does both: drag anywhere, or use the stick
      if (I.pointer) {
        if (s.tp) { s.cx += (I.ax - s.tp.x) * F.touchDragK * Math.max(1, g.aspect); s.cy += (I.ay - s.tp.y) * F.touchDragK * Math.max(1, 1 / g.aspect); }
        s.tp = { x: I.ax, y: I.ay }; holding = true;
      } else s.tp = null;
      if (I.x || I.y) { s.stickT = 0.6; }
      s.stickT = (s.stickT || 0) - dt; if (s.stickT > 0) holding = true;
      s.cx += (I.x * F.stickPerS + px * 0.7) * dt; s.cy += (I.y * F.stickPerS + py * 0.7) * dt;
      if (!s.toldTouch) { s.toldTouch = 1; if (!o.hint) g.hint('Drag to keep the spark inside the ring.', 5); }
    } else if (I.pointer && !I.x && !I.y) {
      // the mouse steers in a comfortable patch around the middle of the screen
      const mx = clamp(I.ax * 1.25, -1.1, 1.1), my = clamp(I.ay * 1.25, -1.1, 1.1);
      s.mx = mx; s.my = my;
      s.ox = damp(s.ox || 0, px * 0.25, 4, dt); s.oy = damp(s.oy || 0, py * 0.25, 4, dt);
      s.cx = damp(s.cx, mx + s.ox, 18, dt); s.cy = damp(s.cy, my + s.oy, 18, dt);
    } else {
      const [x, y] = g.auto ? [I.x, I.y] : shapeStick(I.x, I.y, 1.2);
      s.cx += (x * F.stickPerS + px) * dt; s.cy += (y * F.stickPerS + py) * dt;
    }
    if ((g.assist || touch) && !g.auto) { const k = F.magnetPerS * (g.assist ? 1.5 : 0.6); if (Math.hypot(tx - s.cx, ty - s.cy) < P.r * 1.6) { s.cx = damp(s.cx, tx, k, dt); s.cy = damp(s.cy, ty, k, dt); } }
    if (g.o.holdToMash && I.hit.a) s.latch = !s.latch;
    if (s.latch) holding = true;
    s.cx = clamp(s.cx, -1, 1); s.cy = clamp(s.cy, -1, 1);
    P.x = s.cx; P.y = s.cy;

    const d = Math.hypot(s.cx - tx, s.cy - ty), inRing = d < P.r;
    if (inRing && holding) s.grace = F.graceS; else s.grace -= dt;
    const on = !!holding && (inRing || s.grace > 0), sweet = on && d < P.r * F.sweetK;
    if (on && !s.on && gate(s, 'onSnd', 0.4)) { g.sfx('shimmer', { vol: 0.3 }); cue(s, 'on'); }
    if (!on && s.on) { s.offT = 0; }
    s.on = P.on = on; s.isSweet = sweet; s.holding = !!holding;
    if (on) {
      s.k += dt / s.dur * (sweet ? F.sweetGainK : F.edgeGainK) * (g.assist ? 1.2 : 1); s.inside += dt; if (sweet) s.sweet += dt;
      if (!s.S.calm && gate(s, 'rise', 0.5)) g.sfx('tick', { vol: 0.15, rate: 0.7 + s.k });
    } else {
      s.offT += dt; s.k = Math.max(s.floor, s.k - dt * (o.decay ?? F.decayPerS) * (g.assist ? 0.5 : 1));
      if (s.offT > 0.8 && !s.slipped && s.inside > 0.5) {
        s.slipped = true; s.slips++; g.sfx(s.S.calm ? 'gulp' : 'fizzle', { vol: s.S.calm ? 0.35 : 0.5 }); cue(s, 'slip'); say(g, s, 'slip'); o.onSlip?.(g, s);
        if (s.who && s.posed) { g.fx('sweat', { at: s.who.head }); mood(s.who, 'nervous', 1.2); }
        if (s.target) g.fx('fizzle', { at: g.cam.P(s.aimPt || s.target) });
        if (!has(s, 'slip') && !s.guess && s.slips === 2 && /schwartz|lift|reverse|dark/.test(s.style)) quip(g, s, SLIPS);
        flub(g, s, holding || touch ? 'Stay with the ring. Small movements.' : 'Keep holding the button while you steer.');
      }
      if (!holding && inRing && s.t > 2.5 && !touch && gate(s, 'holdHint', 6)) hint(g, s, I.pointer ? 'Hold the mouse button to focus.' : `Hold ${g.activity.buttons.a} while you steer.`, 3);
    }
    if (on) s.slipped = false;
    s.k = Math.min(1, s.k);
    // checkpoints
    const st = Math.floor(s.k * s.stages + 1e-6);
    if (st > s.stage && st < s.stages) {
      s.stage = st; if (o.checkpoints !== false) s.floor = st / s.stages;
      g.sfx('chime', { vol: 0.45, rate: streakRate(st * 2) }); g.award(100, 'stage'); cue(s, 'stage');
      if (s.target) g.fx(s.S.fx === 'dust' ? 'dust' : 'glitter', { at: g.cam.P(s.aimPt || s.target), color: s.hex });
      say(g, s, 'stage'); o.onStage?.(g, s, st);
    }
    this.apply(g, s, dt);
    o.onK?.(g, s, s.k, on);
    s.bars = [hpBar(o.label || s.S.label, s.k, s.color)];
    if (o.time) {
      const T = o.time * g.diff.time; s.bars.push(hpBar('Time', 1 - s.t / T, '#ffb040'));
      if (s.t > T && s.k < 1) { if (o.soft !== false && !o.hard) { s.k = 1; this.apply(g, s, 1); o.onK?.(g, s, 1, true); return done(g, s, 0.4); } return lose(g, s, 'Cut! Lost focus.'); }
    }
    if (s.k >= 1) {
      const at = s.target ? g.cam.P(s.aimPt || s.target) : s.who?.chest;
      g.sfx(o.doneSfx || (s.style === 'dock' ? 'lock' : s.style === 'beam' ? 'powerUp' : s.style === 'reverse' ? 'lever' : s.S.calm ? 'chime' : 'magic'), { vol: 0.8 });
      if (at && (!s.guess || o.fx)) g.fx(o.fx || s.S.fx, { at, color: s.hex, scale: o.fxScale || 1 });
      if (!s.S.calm) g.shake(0.25); cue(s, 'done', { at }); say(g, s, 'done');
      if (s.posed && s.who) { s.who.pose(s.kept.loop); s.who.do('cheerOnce'); }
      if (s.who && !s.guess) mood(s.who, 'triumph', 2);
      s.panel = null; s.P = P;
      return done(g, s, s.inside / Math.max(0.1, s.t - 0.5) + 0.15 + (s.sweet / Math.max(0.1, s.inside)) * 0.1, { t: 0.8, ...(s.S.calm ? { sfx: null, crowd: false } : {}) });
    }
  },
  apply(g, s, dt) {
    s.glow = damp(s.glow, s.on ? (s.isSweet ? 1 : 0.75) : 0.2, 8, dt);
    if (s.em) s.em.k = s.glow;
    s.hum.set(0.12 + s.glow * 0.3, 0.8 + s.k * (s.S.calm ? 0.3 : 0.6));
    if (s.who && s.o.glow !== false && (s.posed || s.em)) s.who.st.glow = s.glow * (0.4 + s.k * 0.6);
    const L = s.lift;
    if (L) {
      L.cur = damp(L.cur, s.k, 5, Math.min(dt, 1)); if (dt >= 1) L.cur = s.k;
      const wob = (s.on ? 0.3 : 1) * Math.min(1, L.cur * 5) * (s.k >= 1 ? 0 : 1) + (s.surge > 0 ? 1 : 0);
      const th = L.th; th.y = L.y + L.h * L.cur + Math.sin(s.t * 9) * 0.03 * L.h * wob;
      if (L.to) { th.x = lerp(L.x, L.to.x, L.cur); th.z = lerp(L.z, L.to.z, L.cur); }
      th.roll = L.roll + Math.sin(s.t * 7) * 0.04 * wob;
      if (L.cur > 0.02 && !L.left) { L.left = true; g.fx('dust', { at: v3(L.x, L.y, L.z), scale: 2 }); g.sfx('rumble', { vol: 0.5 }); }
    }
    if (s.slideTo) { const { th, a, b } = s.slideTo; s.sl = dt >= 1 ? s.k : damp(s.sl || 0, s.k, 5, dt); th.x = lerp(a.x, b.x, s.sl); th.y = lerp(a.y, b.y, s.sl); th.z = lerp(a.z, b.z, s.sl); }
    if (s.chan) s.chan.th.st[s.chan.k] = lerp(s.chan.a, s.chan.b, s.k);
    if (s.aimOn) this.aimPt(s);
  },
  coast(g, s, dt) { this.apply(g, s, dt); if (s.em) s.em.k *= 0.95; },
  bot(g, s, I) { const P = s.panel; if (!P) return; I.x = clamp((P.tx - s.cx) * 5, -1, 1); I.y = clamp((P.ty - s.cy) * 5, -1, 1); I.down.a = true; },
  end(g, s) {
    if (s.lift) { const L = s.lift; if (s.k >= 1) { L.cur = 1; this.apply(g, s, 1); } L.th.roll = L.roll; if (L.th.col) L.th.solidify(); }
    if (s.slideTo && s.k >= 1) this.apply(g, s, 1);
    if (s.who && !s.who.gone) { if (s.posed || s.em) s.who.st.glow = s.who.o.st?.glow || 0; if (s.posed) s.who.pose(s.kept.loop); }
  },
});
