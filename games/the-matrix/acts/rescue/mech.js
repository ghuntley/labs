// Bespoke mechanics for the rescue act. Each returns the promise of a g.activity.
import { TUNE as T } from './tuning.js';
import { clamp, damp } from '../../core/util.js';
import { forgive, pressed, held, botTap } from './common.js';
import * as H from './hud.js';
import { release } from './touch.js';

// What each mechanic's buttons are called.
const LABELS = {
  flight: { attack: 'Boost' }, minigun: { attack: 'Fire' }, volley: { attack: 'Fire' }, sprint: { jump: 'Run', dodge: 'Swerve' },
  drag: { interact: 'Brake' }, timing: { interact: 'Set' }, search: { interact: 'Load' }, strain: { interact: 'Pull' },
};
// g.activity whose painter travels on the state, where the HUD looks for it.
export function act(g, def) {
  const { draw, end, ...rest } = def;
  g.input.hit = {};
  return g.activity({ labels: LABELS[def.kind], ...rest, state: { ...(def.state || {}), draw }, end(s, g) { release(s); end?.(s, g); } });
}

const stick = v => (Math.abs(v) < 0.15 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.15) / 0.85));
export const onTouch = inp => inp.device === 'touch';

// Gestures from a finger on the scene (see touch.js). `swipe` is [dx, dy] with y up, once per stroke.
export function gesture(s) {
  const out = { swipe: null, tap: null, x: 0, y: 0, down: !!s.finger };
  const read = (f, done) => {
    const dx = f.x - f.x0, dy = f.y0 - f.y;
    if (!s.swiped && Math.hypot(dx, dy) > T.swipePx) { s.swiped = true; out.swipe = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]; }
    if (done) { if (!s.swiped && f.moved < 16) out.tap = f; s.swiped = false; }
    else { out.x = clamp(dx / T.dragStickPx, -1, 1); out.y = clamp(dy / T.dragStickPx, -1, 1); }
  };
  for (const f of s.taps || []) read(f, true);
  s.taps = [];
  if (s.finger) { if (s.finger.fresh) { s.finger.fresh = false; s.swiped = false; } read(s.finger, false); }
  else if (!out.swipe) s.swiped = false;
  return out;
}
// The same for a drag the shell reports as look input, so swipes work through the stock controls too.
export function flick(s, inp, dt) {
  if (!onTouch(inp)) return null;
  const a = s.flick ||= { x: 0, y: 0, idle: 0, spent: false };
  if (inp.lookX || inp.lookY) { a.x += inp.lookX; a.y -= inp.lookY; a.idle = 0; } else if ((a.idle += dt) > 0.15) { a.x = a.y = 0; a.spent = false; }
  if (a.spent || Math.hypot(a.x, a.y) < T.swipePx * 0.0065) return null;
  a.spent = true; return Math.abs(a.x) > Math.abs(a.y) ? [Math.sign(a.x), 0] : [0, Math.sign(a.y)];
}

// Keep a drifting needle inside a wandering band while surges shove it aside.
export function resist(g, o = {}) {
  const dur = g.quick ? 1 : o.dur ?? 12, f = forgive(g);
  return act(g, {
    kind: 'resist', control: 'none', touch: [], draw: H.drawResist, real: true,
    state: { label: o.label || 'Resist the serum', x: 0, v: 0, band: 0, width: T.resistBand * f, will: 1, left: dur, inside: true, warn: 0, dir: 1, next: 3, low: 1 },
    update(s, dt, g, inp) {
      s.left -= dt;
      s.band = Math.sin(s.t * 0.7) * 0.45 + Math.sin(s.t * 1.9) * 0.1;
      const drift = (Math.sin(s.t * 1.3 + 2) + Math.sin(s.t * 2.7) * 0.6) * T.resistDriftPerSec * (o.hard || 1);
      s.next -= dt;
      if (s.next <= T.resistSurgeWarnSec && s.warn <= 0 && !s.armed) { s.armed = true; s.warn = T.resistSurgeWarnSec; s.dir = g.rand() < 0.5 ? -1 : 1; g.sfx('heartbeat'); o.onWarn?.(s); }
      if (s.warn > 0) s.warn -= dt;
      if (s.next <= 0) { s.v += s.dir * T.resistSurgeKick * 2.2; s.next = T.resistSurgeEverySec * g.rand.range(0.8, 1.2); s.armed = false; s.warn = 0; g.shake(T.shakeLight); g.post.damage = 0.4; g.postTarget.damage = 0; o.onSurge?.(s); }
      const G = gesture(s), want = stick(inp.mx || G.x) * T.resistPushPerSec + drift;
      s.v = damp(s.v, want, T.resistDampK, dt);
      s.x = clamp(s.x + s.v * dt, -1, 1);
      s.inside = Math.abs(s.x - s.band) < s.width;
      s.will = clamp(s.will + (s.inside ? T.resistFillPerSec : -T.resistDrainPerSec / f) * dt, 0, 1);
      s.low = Math.min(s.low, s.will);
      g.grade({ desat: (1 - s.will) * 0.6, vignette: 0.3 + (1 - s.will) * 0.5 });
      o.update?.(s, dt);
      if (s.will <= 0) return g.fail(o.fail || 'The serum broke through. The codes are theirs.'), undefined;
      if (s.left <= 0 && (!o.until || o.until())) return { low: s.low };
    },
    bot(s, inp) { inp.mx = clamp((s.band - s.x) * 6 - s.v * 0.8, -1, 1); },
    end() { g.grade({ desat: 0, vignette: 0 }); },
  });
}

// Stop a sliding bead inside a gate, several times.
export function timing(g, steps, o = {}) {
  const f = forgive(g);
  return act(g, {
    kind: 'timing', control: 'none', touch: ['interact'], draw: H.drawArm,
    state: { steps, i: 0, x: 0, ph: 0, gate: 0.6, width: 0.11 * f, msg: '', ok: true, miss: 0, cool: 0.3 },
    update(s, dt, g, inp) {
      s.ph += dt * (2.2 + s.i * 0.5); s.x = 0.5 + 0.5 * Math.sin(s.ph); s.cool -= dt;
      if (pressed(inp) && s.cool <= 0) {
        s.cool = T.inputBufferMs / 1000;
        if (Math.abs(s.x - s.gate) <= s.width + 0.015) {
          s.ok = true; s.msg = Math.abs(s.x - s.gate) < s.width * 0.4 ? 'CLEAN' : 'SET'; g.score(s.msg === 'CLEAN' ? 100 : 50); g.sfx('beep', { rate: 1 + s.i * 0.12 });
          o.onStep?.(s.i); s.i++; s.gate = g.rand.range(0.25, 0.75);
          if (s.i >= steps.length) return true;
        } else { s.ok = false; s.msg = 'RETRY'; s.miss++; g.sfx('ui_error'); if (s.miss >= T.assistAfterMisses) s.width = Math.min(0.25, s.width * T.assistScale); }
      }
    },
    bot(s, inp) { if (Math.abs(s.x - s.gate) < s.width * 0.5 && s.cool <= 0) inp.tap('interact'); },
  });
}

// Lean away from telegraphed shots.
export function dodge(g, o = {}) {
  const cues = o.cues || [[-1, 0], [1, 0], [0, -1], [-1, 0], [1, 0]].slice(0, o.rounds || T.dodgeRounds), f = forgive(g);
  const win = (o.window ?? T.dodgeWindowSec) * f, tele = o.tele ?? T.dodgeTelegraphSec;
  return act(g, {
    kind: 'dodge', control: 'none', touch: ['dodge'], draw: H.drawDodge, real: true,
    state: { label: o.label || 'Dodge', sub: o.sub || '{move} lean away as each shot comes', cue: null, cueT: 0, i: 0, rounds: cues.length, res: [], hurt: 0, gap: 0.5, ct: 0 },
    update(s, dt, g, inp) {
      s.hurt = Math.max(0, s.hurt - dt * 2);
      const G = gesture(s), sw = G.swipe || flick(s, inp, dt);
      if (!s.cue) {
        s.gap -= dt; if (s.gap > 0) return;
        if (s.i >= cues.length) return s.res.filter(Boolean).length;
        s.cue = cues[s.i]; s.ct = 0; s.cueT = 0; s.stale = inp.mx * s.cue[0] + inp.my * s.cue[1] > 0.5; g.sfx('qte_ready'); o.onCue?.(s.cue, s.i); return;
      }
      s.ct += dt; s.cueT = s.ct / (tele + win) * 1.4;
      const [dx, dy] = s.cue, lean = inp.mx * dx + inp.my * dy;
      if (lean < 0.3) s.stale = false;
      if (sw && sw[0] * dx + sw[1] * dy > 0) s.queued = true;
      if (G.tap || pressed(inp, ['dodge', 'jump'])) s.queued = true;
      const go = ((lean > 0.5 && !s.stale) || s.queued) && s.ct > T.inputBufferMs / 1000;
      if (go || s.ct > tele + win) {
        const ok = go || g.difficulty === 0;
        s.res.push(ok); if (ok) g.score(100, 'dodge'); else { s.hurt = 1; g.sfx('hurt'); }
        o.onDodge?.(s.cue, ok, s.i); s.i++; s.cue = null; s.queued = false; s.gap = g.quick ? 0.05 : o.gap ?? 0.7;
      }
    },
    bot(s, inp) { if (s.cue && s.ct > (g.quick ? 0.2 : tele)) { inp.mx = s.cue[0]; inp.my = s.cue[1]; } },
  });
}

const PROGRAMS = [['C-130', 'WING', 'Heavy transport'], ['B-206', 'ROTOR', 'Light scout helicopter'], ['K-7', 'WHEEL', 'Pursuit driving'], ['R-22', 'ROTOR', 'Trainer helicopter'],
  ['F-16', 'WING', 'Interceptor'], ['S-76', 'ROTOR', 'Executive helicopter'], ['J-3', 'BODY', 'Jujitsu'], ['H-500', 'ROTOR', 'Scout helicopter'],
  ['U-60', 'ROTOR', 'Assault helicopter'], ['B-212', 'ROTOR', 'Twin utility helicopter'], ['A-10', 'WING', 'Ground attack'], ['B-412', 'ROTOR', 'Four-blade utility']];

export function search(g, o = {}) {
  const items = PROGRAMS.map(([code, kind, name]) => ({ code, kind, name })), target = items.findIndex(i => i.code === 'B-212'), n = items.length;
  const grid = s => { const cols = s.grid?.cols || T.searchCols; return { cols, rows: Math.ceil(n / cols) }; };
  return act(g, {
    kind: 'search', control: 'none', touch: ['interact'], draw: H.drawSearch,
    state: { items, i: 0, bad: 0, load: 0, found: false, rep: 0, lastDir: '' },
    update(s, dt, g, inp) {
      s.bad -= dt;
      if (s.found) { s.load += dt / (g.quick ? 0.1 : 1.6); if (s.load >= 1) return true; return; }
      const { cols, rows } = grid(s);
      const move = (dx, dy) => {
        if (rows === 1) s.i = (s.i + (dx || dy) + n) % n;
        else { const c = (s.i % cols + dx + cols) % cols, r = (Math.floor(s.i / cols) + dy + rows) % rows; s.i = Math.min(n - 1, r * cols + c); }
        s.picked = -1; g.sfx('ui_move');
      };
      const dx = Math.abs(inp.mx) > 0.5 ? Math.sign(inp.mx) : 0, dy = !dx && Math.abs(inp.my) > 0.5 ? -Math.sign(inp.my) : 0, d = dx || dy ? `${dx},${dy}` : '';
      s.rep -= dt;
      if (d && (d !== s.lastDir || s.rep <= 0)) {
        s.rep = (d !== s.lastDir ? T.searchRepeatDelayMs : T.searchRepeatMs) / 1000 * (onTouch(inp) ? 1.5 : 1);
        move(dx, dy);
      }
      s.lastDir = d;
      let load = pressed(inp);
      // A finger picks a cell and a second tap loads it; dragging across the panel scrolls.
      const G = gesture(s), fin = s.finger;
      if (fin && s.grid && fin.moved > 16) {
        fin.sx ??= fin.x0; fin.sy ??= fin.y0;
        if (rows === 1) { while (Math.abs(fin.x - fin.sx) > s.grid.cw * 0.7) { const k = fin.x < fin.sx ? 1 : -1; fin.sx -= k * s.grid.cw * 0.7; s.i = clamp(s.i + k, 0, n - 1); s.picked = -1; g.sfx('ui_move'); } }
        else while (Math.abs(fin.y - fin.sy) > s.grid.ch * 0.7) { const k = fin.y < fin.sy ? 1 : -1; fin.sy -= k * s.grid.ch * 0.7; const j = s.i + k * cols; if (j >= 0 && j < n) { s.i = j; g.sfx('ui_move'); } }
      }
      const page = d => {
        const L = s.grid, top = rows === 1 ? n - L.across : rows - L.vis;
        const f = clamp(L.first + d * (rows === 1 ? L.across : L.vis), 0, top);
        s.first = f; s.i = s.picked = Math.min(n - 1, rows === 1 ? f : f * cols); g.sfx('ui_move');
      };
      if (s.pick) s.pick.t -= dt;
      if (G.tap && s.grid) {
        const { x, y } = G.tap, again = H.searchRetap(s, x, y), at = s.seen || s.grid; s.seen = null;
        const i = again ? s.i : H.searchCell(at, s, x, y), ar = again ? 0 : H.searchArrow(at, x, y);
        if (ar) page(ar);
        else if (i === s.i) load = true; else if (i >= 0) { s.i = s.picked = i; s.pick = { i, x, y, gx: at.gx, gy: at.gy, t: T.searchRetapSec }; g.sfx('ui_move'); }
      }
      const sw = flick(s, inp, dt); if (sw) move(sw[0], -sw[1]);
      // A free mouse picks cells directly.
      if (s.view?.free && s.grid && (inp.lookX || inp.lookY || load)) {
        const { w, h } = s.view, px = (inp.ax + 1) / 2 * w, py = (1 - inp.ay) / 2 * h, i = H.searchCell(s.grid, s, px, py);
        const ar = load ? H.searchArrow(s.grid, px, py) : 0;
        if (ar) { page(ar); load = false; }
        if (i >= 0 && i !== s.i) { s.i = s.picked = i; g.sfx('ui_move'); }
      }
      if (load) {
        if (s.i === target) { s.found = true; s.load = 0.01; g.sfx('download'); g.score(100); o.onFound?.(); }
        else { s.bad = 0.6; g.sfx('ui_error'); }
      }
    },
    bot(s, inp) {
      if (s.found || s.lastDir) return;
      const { cols } = grid(s);
      if (s.i === target) return inp.tap('interact');
      if (Math.floor(s.i / cols) !== Math.floor(target / cols)) inp.my = s.i < target ? -1 : 1; else inp.mx = s.i < target ? 1 : -1;
    },
  });
}

// Steer a reticle onto a drifting target and hold it there.
export function track(g, o = {}) {
  const dur = g.quick ? 0.6 : o.dur ?? T.catchSec, f = forgive(g);
  return act(g, {
    kind: 'track', control: 'none', touch: [], draw: H.drawCatch, real: true,
    state: { x: -0.6, y: 0.5, tx: 0.3, ty: -0.2, r: T.catchRadius * f, hold: 0, prog: 0, inside: false, tries: 0 },
    update(s, dt, g, inp) {
      s.prog = Math.min(1, s.prog + dt / dur);
      s.tx = Math.sin(s.t * 1.1) * 0.45; s.ty = Math.sin(s.t * 1.7 + 1) * 0.35;
      const sp = T.catchSteerPerSec * dt;
      const C = s.view ? H.catchField(s.view.w, s.view.h, g) : null, fin = s.finger;
      if (fin && C) {
        // Relative drag, so the finger never hides the mark.
        if (fin.fresh) { fin.fresh = false; fin.ax = s.x; fin.ay = s.y; }
        const k = T.touchDragGain / C.k;
        s.x = clamp(fin.ax + (fin.x - fin.x0) * k, -1, 1); s.y = clamp(fin.ay - (fin.y - fin.y0) * k, -1, 1);
      } else if (s.view?.free && !inp.mx && !inp.my) {
        if (inp.lookX || inp.lookY) s.pointed = true;
        if (s.pointed) { const px = (inp.ax + 1) / 2 * s.view.w, py = (1 - inp.ay) / 2 * s.view.h; s.x = damp(s.x, clamp((px - C.x) / C.k, -1, 1), 14, dt); s.y = damp(s.y, clamp((C.y - py) / C.k, -1, 1), 14, dt); }
      } else { s.pointed = false; s.x = clamp(s.x + stick(inp.mx) * sp + inp.lookX * 2, -1, 1); s.y = clamp(s.y + stick(inp.my) * sp - inp.lookY * 2, -1, 1); }
      if (onTouch(inp) && !s.eased) { s.eased = true; s.r *= T.touchEase; }
      s.inside = Math.hypot(s.x - s.tx, s.y - s.ty) < s.r;
      s.hold = clamp(s.hold + (s.inside ? dt / (g.quick ? 0.1 : T.catchHoldSec) : -dt * 0.5), 0, 1);
      o.update?.(s, dt);
      if (s.hold >= 1 && (s.prog > 0.6 || g.quick)) return true;
      if (s.prog >= 1) {
        if (s.inside || g.difficulty === 0 || s.tries >= 1) return true;
        s.tries++; s.prog = 0.4; s.r *= T.assistScale; g.sfx('qte_miss'); g.toast('Reach again!');
      }
    },
    bot(s, inp) { inp.mx = clamp((s.tx - s.x) * 8, -1, 1); inp.my = clamp((s.ty - s.y) * 8, -1, 1); },
  });
}

// Mash (or hold) to keep a grip meter up for a duration, or to fill it.
export function strain(g, o = {}) {
  const f = forgive(g), fill = !!o.fill, dur = g.quick ? 0.5 : o.dur ?? T.holdSec;
  return act(g, {
    kind: 'strain', control: 'none', touch: ['interact'], labels: { interact: o.verb || 'Pull' }, draw: H.drawRope, real: true,
    state: { label: o.label, sub: o.sub || (o.lean ? 'Tap {interact} rapidly · {move} lean against the pull' : 'Tap {interact} rapidly'), fill, side: o.side, lean: !!o.lean, grip: fill ? 0.05 : 0.8, gripLabel: o.gripLabel, prog: fill ? undefined : 0, pull: 0, pullT: 1.5, n: 0 },
    update(s, dt, g, inp) {
      const per = (fill ? 1 / (o.presses || T.haulPresses) : T.holdPullPerPress) * f * (g.quick ? 4 : 1) * (onTouch(inp) ? T.touchEase : 1);
      s.pulse = Math.max(0, (s.pulse || 0) - dt * 6);
      if (pressed(inp)) { s.grip += per; s.n++; s.pulse = 1; if (s.n % 3 === 0) g.sfx('grunt', { vol: 0.5, rate: 0.9 + g.rand() * 0.2 }); o.onPull?.(s); }
      else if (held(inp) && (g.opts.autoMash || g.difficulty === 0)) s.grip += per * 6 * dt;
      let drain = (o.drain ?? T.holdDrainPerSec) / f;
      if (o.lean) {
        s.pullT -= dt;
        if (s.pullT <= 0) { s.pull = s.pull ? 0 : (g.rand() < 0.5 ? -1 : 1); s.pullT = s.pull ? 1.6 : 1.4; s.leant = false; s.flick = null; if (s.pull) g.sfx('whoosh_heavy'); }
        // One thumb can do both: slide the held button, or a finger on the scene, against the pull.
        const G = gesture(s), sw = G.swipe || flick(s, inp, dt);
        if (s.pull && sw && sw[0] * s.pull < 0) s.leant = true;
        const mx = s.leant ? -s.pull : inp.mx || G.x;
        if (s.pull && mx * s.pull > -0.4) drain *= 1.8; else if (s.pull) drain *= 0.6;
      }
      s.grip = clamp(s.grip - drain * dt, 0, 1);
      if (!fill) s.prog = Math.min(1, s.t / dur);
      o.update?.(s, dt);
      if (fill) { if (s.grip >= 1 || (o.limit && s.t > o.limit)) return true; }
      else { if (s.grip <= 0) { if (o.fail) { g.fail(o.fail); return; } } if (s.prog >= 1) return true; }
    },
    bot(s, inp) { botTap(s, inp, 'interact', g.quick ? 30 : 9); if (s.pull) inp.mx = -s.pull; },
  });
}

// Ride a cable up the shaft, swinging clear of falling debris.
// o: {y0, y1, move(s, dt), onHit(s, ob), onPass(s, ob)}
export function cableRide(g, o = {}) {
  const f = forgive(g), dur = g.quick ? 1.2 : o.dur ?? T.rideSec, span = o.y1 - o.y0;
  const lanes = [[-1, 0], [1, 0], [0, 1], [0, -1], [-0.8, 0.6], [0.8, -0.6], [1, 0.4], [-1, -0.4]];
  const obs = [];
  for (let y = o.y0 + 24, i = 0; y < o.y1 - 12; y += T.rideObstacleGapM * 0.7, i++) {
    const [lx, lz] = lanes[i % lanes.length];
    obs.push({ x: lx * 0.45, z: lz * 0.45, y, pos: [(o.ox || 0) + lx * 0.45, y, (o.oz || 0) - lz * 0.45], done: false, threat: false, i });
  }
  return act(g, {
    kind: 'ride', control: 'none', touch: [], draw: H.drawRide,
    state: { x: 0, z: 0, vx: 0, vz: 0, y: o.y0, speed: 0, prog: 0, obs, hurt: 0, hits: 0, streak: 0, mercy: 0 },
    update(s, dt, g, inp) {
      s.prog = Math.min(1, s.t / dur);
      // Accelerate hard, cruise, ease off at the top.
      const u = s.prog, e = u < 0.15 ? (u * u) / 0.3 / 0.85 : u > 0.85 ? 1 - ((1 - u) ** 2) / 0.3 / 0.85 : (u - 0.075) / 0.85;
      const y = o.y0 + span * e; s.speed = dt > 0 ? (y - s.y) / dt : 0; s.y = y;
      const R = 0.75, k = T.rideSteerPerSec;
      const G = gesture(s);
      s.vx = damp(s.vx, stick(inp.mx || G.x) * k, 9, dt); s.vz = damp(s.vz, stick(inp.my || G.y) * k, 9, dt);
      s.x = clamp(s.x + s.vx * dt, -R, R); s.z = clamp(s.z + s.vz * dt, -R, R);
      s.hurt = Math.max(0, s.hurt - dt * 1.5); s.mercy -= dt;
      for (const ob of obs) {
        if (ob.done) continue;
        ob.y -= 3 * dt; ob.pos[1] = ob.y;
        const d = Math.hypot(ob.x - s.x, ob.z - s.z);
        ob.threat = d < T.rideDodgeRadiusM;
        if (ob.y <= s.y + 1.6) {
          ob.done = true;
          if (d < T.rideDodgeRadiusM * 0.8 / Math.sqrt(f) && s.mercy <= 0) { s.hits++; s.hurt = 1; s.streak = 0; s.mercy = 0.8; o.onHit?.(s, ob); }
          else { s.streak++; g.score(25 * s.streak, 'ride'); g.sfx('whoosh', { vol: 0.6, rate: 1 + s.streak * 0.05 }); o.onPass?.(s, ob); }
        }
      }
      o.move?.(s, dt);
      if (s.prog >= 1) return { hits: s.hits };
    },
    bot(s, inp) {
      const ob = obs.find(b => !b.done); if (!ob) return;
      const l = Math.hypot(ob.x, ob.z) || 1, tx = -ob.x / l * 0.6, tz = -ob.z / l * 0.6;
      inp.mx = clamp((tx - s.x) * 5, -1, 1); inp.my = clamp((tz - s.z) * 5, -1, 1);
    },
  });
}

// Hold the trigger to empty both magazines.
export function volley(g, o = {}) {
  const dur = g.quick ? 0.5 : o.dur ?? T.volleySec;
  return act(g, {
    kind: 'volley', control: 'none', touch: ['attack'], draw: H.drawDodge, real: true,
    state: { mode: 'fire', label: o.label || 'Open fire', sub: 'Hold {attack} to fire', ammo: 1, gap: 0, n: 0, idle: 0 },
    update(s, dt, g, inp) {
      s.gap -= dt;
      const on = held(inp) || pressed(inp);
      if (on) {
        s.ammo = Math.max(0, s.ammo - dt / dur);
        if (s.gap <= 0) { s.gap = 0.09; o.onShot?.(s.n++); }
      } else s.idle += dt;
      o.update?.(s, dt, on);
      if (s.ammo <= 0) return true;
    },
    bot(s, inp) { if (s.t > (g.quick ? 0 : 0.4)) inp.press('attack'); },
    end(s, g) { g.input.release('attack'); },
  });
}

export { stick };
