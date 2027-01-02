// Working the controls: scrub, keypad, steps, scan and mash. See README.md.
import { clamp, damp, lerp, wrap, v3, vadd } from '../core/util.js';
import { FEEL, hpBar, activity, done, lose, isSoft, temp, sweep, say, has, cue, later, hold, post, win, stop, refuse, toast, quip, hint, flub, strike, gate, streakRate, keep, nav, ring, effort, isTouch, shapeStick, clock, prompt, lookOf } from './util.js';

// ------------------------------------------------------------ scrub
const W = FEEL.scrub;
const DECKS = {
  tape: { label: 'Tape', btn: 'Stop', loop: 'rewind', ok: 'vhs', len: 5760, wrong: ['Too far. That is the sequel.', 'Wrong scene. Keep winding.', 'Nobody wants to see the bloopers.'] },
  dial: { label: 'Tuning', btn: 'Tune', loop: 'static', ok: 'accept', wrong: ['All static, no station.', 'That is the shopping channel.'] },
  safe: { label: 'Combination', btn: 'Set', loop: 'gears', ok: 'unlock', wrong: ['Still locked.'] },
  scan: { label: 'Scanner', btn: 'Lock', loop: 'static', ok: 'lockOn', wrong: ['Nothing there but plumbing.', 'That is somebody’s lunch.'] },
  signal: { label: 'Signal', btn: 'Set', loop: 'static', ok: 'accept', wrong: ['Lost the signal.'] },
};

export const scrub = activity({
  id: 'scrub', buttons: { a: 'Stop' }, stick: true, hint: 'Wind to the right moment and stop.',
  init(g, s, o) {
    const words = `${o.label || ''} ${o.text || ''}`, named = o.style || o.preset;
    s.style = DECKS[named] ? named : /static|signal|interfer/i.test(words) ? 'signal' : /scan|sensor|radar|sweep/i.test(words) ? 'scan' : /dial|radio|tun|frequen/i.test(words) ? 'dial' : /\bsafe\b|combination|\block\b/i.test(words) ? 'safe' : 'tape';
    const D = s.D = DECKS[s.style];
    s.stops = (o.stops || [0.7]).map(q => (typeof q === 'object' ? q.at : q)); s.spec = (o.stops || [0.7]).map(q => (typeof q === 'object' ? q : {}));
    Object.assign(s, { v: o.start || 0, i: 0, miss: 0, vel: 0, holdT: 0, dir: 0, wait: 0, dwell: 0, since: 0, reel: 0, found: [], wob: 0 });
    s.panel = { kind: 'track', look: 'scrub', v: s.v, marks: [], label: o.label || '', s, size: [340, 104] };
    g.activity.buttons = { a: o.button || D.btn };
    if (o.fast !== false && !o.rate) g.activity.buttons.b = 'Faster';
    s.hum = hold(g, s, o.loop || D.loop, 0, 1);
    s.who = o.who ? g.thing(o.who, true) : g.player;
    if (o.vhs) post(g, s, { vhs: g.grade.vhs });
  },
  target(s) { const q = s.spec[s.i], b = s.stops[s.i]; return q?.drift ? clamp(b + Math.sin(s.t * (q.driftHz || 0.8)) * q.drift, 0.03, 0.97) : b; },
  update(g, s, dt, I) {
    const o = s.o, D = s.D, want = this.target(s), tol = (s.spec[s.i]?.tol || o.tol || 0.035) * win(g) * (isTouch(I) ? 1.2 : 1) * (1 + Math.min(0.6, s.miss * 0.1));
    s.since += dt; s.wait -= dt; s.wob = damp(s.wob, 0, 6, dt);
    let ix = Math.abs(I.x) > 0.1 ? I.x : 0;
    if (s.wait > 0) ix = 0;
    // winding gathers speed the longer it is held, and eases off near the mark
    if (ix && Math.sign(ix) === Math.sign(s.dir || ix)) s.holdT += dt; else s.holdT = 0;
    const base = o.rate || 0.3, ramp = o.rate ? 1 : lerp(0.55, 1.25, clamp(s.holdT / W.rampS, 0, 1));
    const fast = I.down.b && g.activity.buttons.b ? W.fastK : 1;
    const dist = want - s.v, near = Math.abs(dist) <= tol;
    const drag = near && !o.blind ? 0.6 : 1;
    const goal = ix * base * ramp * fast * drag;
    s.vel = ix ? (Math.sign(ix) !== Math.sign(s.vel) && s.vel ? goal * 0.5 : damp(s.vel, goal, 14, dt)) : damp(s.vel, 0, 30, dt);
    let step = s.vel * dt;
    if (I.lx && s.wait <= 0) { step += I.lx * 0.5; s.dragV = damp(s.dragV || 0, I.lx / dt * 0.5, 20, dt); } else s.dragV = damp(s.dragV || 0, 0, 20, dt);
    if (!ix && !I.lx && near && Math.abs(s.vel) < 0.05) step += dist * Math.min(1, W.magnetPerS * dt) * (o.blind ? 0 : 1);
    const v0 = s.v; s.v = clamp(s.v + step, 0, 1);
    if ((s.v === 0 || s.v === 1) && ix && gate(s, 'endstop', 0.6)) g.sfx('click', { vol: 0.4, rate: 0.6 });
    s.dir = ix || (Math.abs(s.dragV) > 0.03 ? clamp(s.dragV / base, -1, 1) : 0);
    const moved = (s.v - v0) / (dt || 1); s.speed = damp(s.speed || 0, ix || I.lx ? moved : 0, 12, dt); s.reel += (s.v - v0) * 40;
    o.onScrub?.(g, s, s.v, s.dir);
    const sp = Math.abs(s.speed);
    s.hum.set(sp > 0.02 ? clamp(0.12 + sp * 0.6, 0, 0.4) : 0, clamp(0.7 + sp * 1.5, 0.6, 1.8) * (s.speed < 0 ? 0.85 : 1));
    if (sp > 0.02 && Math.floor(v0 * 40) !== Math.floor(s.v * 40) && gate(s, 'notch', 0.05)) g.sfx('tick', { vol: 0.12, rate: 1 + (o.blind ? clamp(1 - Math.abs(dist) * 3, 0, 1) : 0) });
    if (o.vhs) g.grade.vhs = Math.max(s.posted.vhs || 0, clamp(sp * 2.5, 0, 0.8));
    const on = Math.abs(s.v - want) <= tol;
    if (on && !s.panel.on && !o.blind) { g.sfx('blip', { vol: 0.35 }); cue(s, 'near'); }
    s.dwell = on && !s.dir ? s.dwell + dt : 0;
    const heat = clamp(1 - Math.abs(s.v - want) * 4, 0, 1);
    if (o.blind && sp > 0.02 && gate(s, 'ping', lerp(0.7, 0.12, heat))) g.sfx('beep', { vol: 0.15, rate: 0.8 + heat });
    const show = !o.blind || s.since > 20 || (g.assist && s.since > 6);
    Object.assign(s.panel, { v: s.v, marks: show ? [want] : [], on, dir: s.dir, heat, tol, label: s.spec[s.i]?.label ?? o.label ?? '' });
    let press = I.take('a', 0.1) || (isTouch(I) && !!I.tap);
    if (o.auto && s.dwell > (o.auto === true ? 0.8 : o.auto)) press = true;
    if (press && s.wait <= 0) {
      if (on) {
        const r = Math.abs(s.v - want) < tol / 2 ? 'perfect' : 'good';
        g.sfx('accept'); g.sfx(o.sfx || D.ok, { vol: 0.5 }); g.rate(r, 0.6); cue(s, 'stop', { r }); s.found.push(want); s.flash = s.t;
        say(g, s, 'stop'); s.spec[s.i]?.fn?.(g, s); o.onStop?.(g, s, s.i);
        if (++s.i >= s.stops.length) { s.count = s.stops.length > 1 ? `${s.i}/${s.stops.length}` : ''; s.hum.set(0); return done(g, s, 1 - s.miss * 0.2, { t: 0.3 }); }
        s.wait = o.gap || 0; s.since = 0; s.vel = 0;
      } else {
        s.miss++; s.wob = 1; g.sfx('deny'); cue(s, 'miss'); say(g, s, 'miss'); o.onMiss?.(g, s, s.v - want);
        if (!has(s, 'miss') && s.miss % 2 === 0) quip(g, s, D.wrong);
        flub(g, s, o.blind ? 'Listen for the faster beeps.' : 'Line the needle up with the gold mark.');
      }
    }
    if (s.stops.length > 1) s.count = `${s.i}/${s.stops.length}`;
    if (o.time && clock(g, s, o.time * g.diff.time) <= 0) {
      if (isSoft(g, s)) while (s.i < s.stops.length) { s.spec[s.i]?.fn?.(g, s); o.onStop?.(g, s, s.i++); }
      return lose(g, s, 'Cut! Wrong part of the tape.');
    }
  },
  bot(g, s, I) {
    if (s.wait > 0) return;
    const d = this.target(s) - s.v, tol = s.o.tol || 0.035;
    if (Math.abs(d) < Math.min(0.012, tol * 0.4)) I.press('a'); else I.x = Math.sign(d) * clamp(Math.abs(d) * 8, 0.15, 1);
  },
});

// ------------------------------------------------------------ keypad
const KP = FEEL.keypad;
const WRONG = ['Access denied. Rude.', 'Try the other numbers.', 'The keypad sighs electronically.'];

export const keypad = activity({
  id: 'keypad', buttons: { a: 'Enter' }, stick: true, hint: 'Enter the code.',
  init(g, s, o) {
    s.code = String(o.code || '12345');
    s.keys = (o.keys || ['1', '2', '3', '4', '5', '6', '7', '8', '9']).map(String);
    for (const ch of s.code) if (!s.keys.includes(ch)) s.keys = [...s.keys, ch];
    Object.assign(s, { i: 0, sel: 0, miss: 0, row: 0, dir: 0, rep: 0, wait: o.lead || 0, idleK: 0, hitT: -9, badT: -9, bad: -1 });
    s.reveal = o.show !== false;
    s.panel = { kind: 'keys', keys: s.keys, cols: o.cols || 3, sel: 0, shown: '', hint: s.reveal && !o.oneByOne ? s.code : '', s };
    if (o.guide) s.sel = Math.max(0, s.keys.indexOf(s.code[0]));
    this.paint(s); this.ask(g, s);
  },
  ask(g, s) { if (s.o.ask) { const r = s.o.ask(g, s, s.i, s.code[s.i]); if (r?.then) { s.busy = true; r.then(() => { s.busy = false; }); } else if (typeof r === 'number') s.wait = r; } },
  paint(s) {
    const P = s.panel, o = s.o;
    P.sel = s.sel; P.shown = s.code.slice(0, s.i) + '·'.repeat(s.code.length - s.i);
    if (o.oneByOne && s.reveal) P.hint = s.busy || s.wait > 0 ? s.code.slice(0, s.i) : s.code.slice(0, s.i + 1);
    P.next = (s.reveal || s.helped) && !s.busy && s.wait <= 0 ? s.keys.indexOf(s.code[s.i]) : -1;
    P.locked = !!s.busy || s.wait > 0;
  },
  update(g, s, dt, I) {
    const P = s.panel, o = s.o, n = s.keys.length;
    if (s.busy || (s.wait -= dt) > 0 || (o.waitFor && !o.waitFor(g, s))) { if (I.take('a') || I.pick >= 0) refuse(g, s); this.paint(s); return; }
    s.idleK += dt;
    const dir = Math.abs(I.x) > 0.5 ? Math.sign(I.x) : Math.abs(I.y) > 0.5 ? -Math.sign(I.y) * P.cols : 0;
    let move = dir && dir !== s.dir;
    if (move) s.rep = KP.repeatDelayS + 0.1; else if (dir && (s.rep -= dt) <= 0) { move = true; s.rep = KP.repeatS; }
    if (move) { s.sel = (s.sel + dir + n * 4) % n; g.sfx('click', { vol: 0.4 }); }
    s.dir = dir;
    if (!s.reveal && !s.helped && o.help !== false && (s.row >= 3 || s.idleK > 15 || (g.assist && s.row >= 1))) { s.helped = true; hint(g, s, 'The next key is lit.', 3); }
    const k = I.pick >= 0 && I.pick < n ? I.pick : I.take('a') ? s.sel : -1;
    if (k >= 0) {
      s.sel = k; s.idleK = 0; const key = s.keys[k];
      if (key === s.code[s.i]) {
        g.sfx(o.sfx || 'keypad', { rate: 1 + s.i * 0.08 }); s.hitT = s.t; s.row = 0; cue(s, 'key', { k });
        if (o.act && g.player) g.player.do(o.act, { upper: true, speed: 1.6 });
        say(g, s, 'key');
        let r = o.onKey?.(g, s, s.i, key); s.i++; if (!o.await) r = null;
        if (s.i < s.code.length) {
          if (r?.then) { s.busy = true; r.then(() => { s.busy = false; this.ask(g, s); }); }
          else { s.wait = typeof r === 'number' ? r : o.gap || 0; if (s.wait > 0 && o.ask) later(s, s.wait, () => this.ask(g, s)); else this.ask(g, s); }
        } else if (r?.then) { s.busy = true; r.then(() => { s.busy = false; }); }
      } else {
        s.miss++; s.row++; s.badT = s.t; s.bad = k; g.sfx('deny'); cue(s, 'miss', { k }); say(g, s, 'miss'); o.onMiss?.(g, s, key);
        if (o.reset) { s.i = 0; }
        if (!has(s, 'miss') && s.miss % 3 === 0) quip(g, s, WRONG);
      }
    }
    this.paint(s);
    if (s.i >= s.code.length && !s.busy) { g.sfx(o.doneSfx || 'accept', { vol: 0.7 }); say(g, s, 'done'); return done(g, s, 1 - s.miss * 0.2, { t: o.gap || o.ask ? 0.5 : 0.25, sfx: null }); }
    if (o.time && clock(g, s, o.time * g.diff.time) <= 0) return lose(g, s, 'Cut! Wrong combination.');
  },
  bot(g, s, I, dt) { if (s.busy || s.wait > 0) return; if ((s.bt = (s.bt || 0) + dt) > (g.quick ? 0.1 : 0.3)) { s.bt = 0; I.pick = s.keys.indexOf(s.code[s.i]); } },
});

// ------------------------------------------------------------ steps
const ST = FEEL.steps;
const OOPS = ['Wrong switch!', 'That was the wipers.', 'Other button. Other button!'];

export const steps = activity({
  id: 'steps', buttons: { a: 'Go' }, stick: false, control: 'none',
  init(g, s, o) {
    Object.assign(s, { i: 0, st: 0, miss: 0, v: 0, gapT: 0, quick: 0, list: o.steps || [] });
    s.walk = !!o.walk; if (s.walk) { g.control = 'walk'; g.activity.stick = true; }
    s.left = s.list.map((q, i) => i);
    if (o.list) s.panel = { kind: 'list', look: 'list', s, size: [230, Math.min(8, s.list.length) * 22 + 12] };
    this.show(g, s);
  },
  show(g, s) {
    const q = s.list[s.i]; if (!q) return;
    s.st = 0; s.cur = q; s.v = 0; s.latch = false; s.tries = 0; s.live = false;
    const b = q.button || 'a';
    g.activity.buttons = { [b]: q.short || q.label };
    if (s.walk && q.at) { if (!s.o.any) g.goal(q.label, q.at); else if (!g.goalS) g.goal(s.o.text || q.label, null); }
    else if (!q.kind || q.kind === 'press') g.prompt = { label: q.label, at: q.at, b };
    q.enter?.(g, s);
    if (q.cam) g.cam.shot(q.cam, { blend: q.blend ?? 0.4 });
  },
  update(g, s, dt, I) {
    const o = s.o;
    if (!s.list.length) return done(g, s, 1, { t: 0 });
    if (s.busy) return;
    if (s.gapT > 0) { s.gapT -= dt; for (const k of 'abc') I.take(k); if (s.gapT <= 0) this.show(g, s); return this.hud(g, s); }
    // in any order, the nearest open step is the live one
    if (o.any && s.walk && s.v <= 0) {
      let best = s.i, bd = 1e9; for (const i of s.left) { const q = s.list[i], d = q.at ? g.player.dist(q.at) : 0; if (d < bd) { bd = d; best = i; } }
      if (best !== s.i) { s.i = best; this.show(g, s); }
    }
    const q = s.cur, b = q.button || 'a', kind = q.kind || 'press'; s.st += dt;
    let ok = false, rating = null;
    // pressing the picture, or Enter, works the control that is up
    if (b !== 'a' && !s.walk && (I.hit.a || I.down.a) && (s.glass || s.glassHeld || I.hit.n || isTouch(I))) {
      if (I.take('a')) { I.press(b); s.glassHeld = true; }
      if (s.glassHeld && I.down.a) I.down[b] = true;
    }
    if (!I.down.a) s.glassHeld = false;
    const walking = s.walk && q.at, near = !walking || g.player.dist(q.at) < (q.r || 2);
    if (near && !s.live) { s.live = true; s.lt = 0; if (walking) g.sfx('blip', { vol: 0.3 }); }
    if (!near) { s.live = false; s.v = Math.max(0, s.v - dt); }
    s.lt = (s.lt || 0) + dt;
    if (kind === 'press') {
      if (walking) { prompt(g, near ? q.label : null, q.at, b); ok = near && I.take(b, 0.2); }
      else {
        ok = I.take(b);
        // a thumb or a click anywhere on the picture works the control
        if (!ok && I.tap && s.st > 0.15) ok = true;
      }
    } else if (near) {
      g.prompt = null;
      if (kind === 'hold') {
        const dur = q.dur || ST.holdS;
        if (I.take(b)) { s.latch = !!g.o.holdToMash; g.sfx(q.startSfx || 'servo', { vol: 0.35 }); s.v = Math.max(s.v, 0.04); }
        const on = I.down[b] || s.latch || (g.auto && s.v > 0);
        s.v = on ? s.v + dt / dur * (g.assist ? 1.4 : 1) : Math.max(0, s.v - dt * 1.5);
        if (on && gate(s, 'holdTick', 0.15)) g.sfx('tick', { vol: 0.2, rate: 0.8 + s.v });
        ring(g, s, { kind: 'hold', b, label: q.label, v: s.v, t: s.lt, dur });
        ok = s.v >= 1;
      } else if (kind === 'mash') {
        const e = effort(g, I, dt, b, 7);
        if (e) { s.v += e / (q.need || ST.mashN) * Math.sqrt(win(g)); if (gate(s, 'mashSnd', 0.08)) g.sfx(q.mashSfx || 'gears', { vol: 0.3, rate: 0.9 + s.v * 0.5 }); cue(s, 'mash'); }
        s.v = Math.max(0, s.v - ST.mashDecayPerS * dt * (g.assist ? 0.3 : 1) * (s.v > 0 ? 1 : 0));
        ring(g, s, { kind: 'mash', b, label: q.label, v: s.v, t: s.lt, dur: 3 });
        ok = s.v >= 1;
      } else if (kind === 'tap' || kind === 'timed') {
        const dur = (q.dur || ST.tapS) * g.diff.time, w = 0.18 * win(g), e = (s.lt - dur * 0.7) / dur;
        ring(g, s, { kind: 'tap', b, label: q.label, t: s.lt, dur, win: w });
        if (I.take(b)) {
          if (Math.abs(e) <= w * 1.5) { ok = true; rating = Math.abs(e) <= w * 0.6 ? 'perfect' : 'good'; }
          else if (++s.tries > 2 || g.assist) { ok = true; rating = 'ok'; s.miss++; }
          else { s.miss++; g.sfx('miss', { vol: 0.6 }); say(g, s, 'miss'); s.lt = 0; }
        } else if (e > w * 1.5) { if (g.assist || ++s.tries > 2) { ok = true; rating = 'ok'; if (!g.assist) s.miss++; } else { s.miss++; g.sfx('miss', { vol: 0.6 }); say(g, s, 'miss'); s.lt = 0; } }
      } else if (kind === 'wait') { ok = s.lt >= (q.dur || 1); s.v = s.lt / (q.dur || 1); }
      q.onK?.(g, s, clamp(s.v, 0, 1));
    } else { ring(g, s, null); g.prompt = null; }
    if (!ok && !walking) for (const k of ['a', 'b', 'c']) if (k !== b && I.take(k) && s.st > 0.25) {
      s.miss++; g.sfx('deny', { vol: 0.7 }); say(g, s, 'miss'); cue(s, 'miss'); q.onMiss?.(g, s);
      if (!has(s, 'miss') && s.miss % 2 === 0) quip(g, s, OOPS);
    }
    const limit = q.limit || o.limit;
    if (!ok && limit && s.st > limit * g.diff.time) { s.miss++; ok = true; rating = 'ok'; say(g, s, 'late'); }
    if (ok) {
      ring(g, s, null);
      const r = this.complete(g, s, q, rating);
      s.left = s.left.filter(i => i !== s.i);
      if (!s.left.length) {
        s.count = `${s.list.length}/${s.list.length}`;
        if (r?.then && (q.await ?? o.await)) { s.busy = true; s.ending = true; r.then(() => { s.busy = false; }); return; }
        return done(g, s, 1 - s.miss * 0.2, { t: 0 });
      }
      s.i = o.any ? s.left[0] : s.i + 1;
      const gap = q.gap ?? o.gap ?? 0;
      if (r?.then && (q.await ?? o.await)) { s.busy = true; r.then(() => { s.busy = false; s.gapT = Math.max(gap, 0.01); }); }
      else if (gap > 0) s.gapT = gap; else this.show(g, s);
    }
    return this.hud(g, s);
  },
  complete(g, s, q, rating) {
    const n = s.list.length - s.left.length;
    g.sfx(q.sfx || 'switch', { rate: q.sfx ? 1 : 1 + n * 0.06 });
    const who = q.who ? g.thing(q.who, true) : g.player;
    if (who && s.walk && q.at && who === g.player) who.face(q.at);
    if (q.act && who) who.do(q.act);
    if (q.fx) g.fx(q.fx, { at: q.at || who || g.cam.at, scale: q.scale || 0.7 });
    if (q.shake) g.shake(q.shake);
    if (q.bark) g.bark(q.bark, { force: true });
    cue(s, 'step', { at: q.at ? g.pos(q.at) : null, i: n });
    const r = q.fn?.(g, s); g.award(100, 'step'); g.prompt = null; say(g, s, 'step');
    if (rating && rating !== 'ok') g.emit('rate', { r: rating, streak: g.streak });
    s.o.onStep?.(g, s, s.i, q);
    return r;
  },
  hud(g, s) {
    const o = s.o;
    s.count = `${s.list.length - s.left.length}/${s.list.length}`;
    if (o.any && s.walk) s.marks = s.left.filter(i => s.list[i].at).map(i => ({ at: s.list[i].at, kind: 'goal', edge: true }));
    const limit = s.cur?.limit || o.limit;
    s.bars = [];
    if (limit && o.showLimit !== false && !o.time) s.bars.push(hpBar(o.limitLabel || 'Hurry', 1 - s.st / (limit * g.diff.time), '#ffb040'));
    if (o.time) {
      const T = o.time * g.diff.time; s.bars = [hpBar('Time', 1 - s.t / T, s.t / T > 0.75 ? '#ff5a4a' : '#ffb040')];
      if (T - s.t < 5 && gate(s, 'clockTick', 1)) g.sfx('tick', { vol: 0.5 });
      if (s.t > T) {
        if (isSoft(g, s)) { ring(g, s, null); say(g, s, 'fail'); for (const i of s.left) { s.i = i; s.list[i].fn?.(g, s); } s.left = []; s.i = s.list.length; return done(g, s, 0.3, { t: 0, sfx: null }); }
        return lose(g, s, 'Cut! Too slow.');
      }
    }
  },
  bot(g, s, I, dt) {
    const q = s.cur; if (!q || s.busy || s.gapT > 0) return; const b = q.button || 'a';
    if (s.walk && q.at && g.player.dist(q.at) > (q.r || 2) * 0.8) { nav(g, s, q.at, dt); return; }
    if (s.st <= (g.quick ? 0 : 0.5)) return;
    if (q.kind === 'tap' || q.kind === 'timed') { if (s.lt >= (q.dur || ST.tapS) * g.diff.time * 0.7) I.press(b); return; }
    if (q.kind === 'mash') { if ((s.bt = (s.bt || 0) - dt) <= 0) { s.bt = 0.1; I.press(b); } return; }
    I.press(b); I.down[b] = true;
  },
  end(g) { g.prompt = null; },
});
// A last step that returns a promise holds the ending until it settles.
{ const up = steps.update; steps.update = function (g, s, dt, I) { if (s.ending && !s.out) { if (s.busy) return; s.ending = false; return done(g, s, 1 - s.miss * 0.2, { t: 0 }); } return up.call(this, g, s, dt, I); }; }

// ------------------------------------------------------------ scan
const SC = FEEL.scan;
const dirOf = (yaw, pitch) => v3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
const SCANS = {
  stars: { btn: 'Look', color: 0x80c0ff, css: '#8cc8ff', fov: 40, dist: 400, range: [1.0, 0.3], pitch: 0.5, meter: 'Familiar', ok: 'shimmer', hint: 'Find the blue world beside the cluster of stars.', wrong: ['Just another star.', 'That one is a satellite.', 'Pretty. Wrong, but pretty.'] },
  scanner: { btn: 'Scan', color: 0x50ff90, css: '#60ff9a', fov: 40, dist: 60, range: [0.8, 0.4], meter: 'Signal', ok: 'lockOn', lock: true, hint: 'Sweep for the pulsing contact. Hold to scan it.', wrong: ['Broom closet.', 'Somebody’s lunch.', 'Nothing but plumbing.'] },
  binoculars: { btn: 'Spot', color: 0xffc040, css: '#ffd060', fov: 22, dist: 100, range: [0.9, 0.3], ok: 'accept', wrong: ['Not them.', 'Lovely view. Wrong target.'] },
  scope: { btn: 'Look', color: 0x60c0ff, css: '#7ad8ff', fov: 30, dist: 100, range: [0.8, 0.4], ok: 'accept', wrong: ['Nothing there.', 'Keep looking.'] },
};

export const scan = activity({
  id: 'scan', buttons: { a: 'Look' }, stick: true, hint: 'Look around and pick the right one.',
  init(g, s, o) {
    const named = o.style || o.preset, l = lookOf(g);
    s.named = !!SCANS[named]; s.style = s.named ? named : /night/.test(l) ? 'stars' : 'scope'; const T = s.T = SCANS[s.style];
    const C = g.cam, cf = v3(C.at.x - C.pos.x, C.at.y - C.pos.y, C.at.z - C.pos.z);
    s.from = o.from ? g.pos(o.from) : { ...C.pos };
    if (o.from?.isActor) s.from = o.from.eye; else if (typeof o.from === 'string' && g.actors.has(o.from)) s.from = g.actors.get(o.from).eye;
    let yaw = o.yaw ?? (o.from ? 0 : Math.atan2(cf.x, cf.z)), pitch = o.pitch ?? (o.from ? (s.named && T.pitch) || 0 : Math.atan2(cf.y, Math.hypot(cf.x, cf.z)));
    if (o.toward) { const t = g.pos(o.toward), d = v3(t.x - s.from.x, t.y - s.from.y, t.z - s.from.z); yaw = Math.atan2(d.x, d.z); pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); }
    Object.assign(s, { yaw0: yaw, yaw, pitch0: pitch, pitch, miss: 0, cool: 0.4, got: 0, lockK: 0, vy: 0, vp: 0, pingCd: 0, since: 0, zoom: 0, heat: 0 });
    s.fov = o.fov || (s.named ? T.fov : 30); s.dist = o.dist || (s.named ? T.dist : 100);
    s.range = o.range || (s.named ? T.range : [0.8, 0.4]);
    s.lock = o.lock === true ? SC.lockS : o.lock ?? (s.named && T.lock ? SC.lockS : 0);
    s.meter = o.meter ?? (s.named ? T.meter : null);
    g.activity.buttons = { a: o.label || (s.named ? T.btn : 'Look') };
    if (s.named && T.hint && !o.hint && (o.spots === undefined || s.style !== 'stars')) g.hint(T.hint, 6);
    s.canPing = o.ping ?? s.named; if (s.canPing) g.activity.buttons.b = 'Ping';
    let spots = o.spots;
    if (!spots) {
      const n = o.n || 1, m = n + (o.decoys ?? (s.style === 'stars' ? 7 : 5)); spots = [];
      const DEC = [{ look: 'world', color: 0x60e0c0, text: 'Too green. Close, though.' }, { look: 'sat', text: 'That one is blinking. A satellite.' }, { look: 'world', color: 0xff8050, text: 'Far too red.' }, { look: 'world', color: 0xa080ff, text: 'Purple. Lovely, but no.' }, { look: 'star' }, { look: 'world', color: 0x70d0ff, text: 'Right colour, wrong neighbourhood.' }, { look: 'red' }];
      for (let i = 0, tries = 0; spots.length < m && tries < 800; tries++) {
        const q = { yaw: g.rand.range(-0.85, 0.85) * s.range[0], pitch: g.rand.range(-0.8, 0.8) * s.range[1], ok: i < n };
        if (Math.abs(q.yaw) < s.range[0] * 0.4 && q.ok) continue;
        if (spots.some(z => Math.hypot(z.yaw - q.yaw, z.pitch - q.pitch) < (tries > 400 ? 0.15 : 0.24))) continue;
        if (s.style === 'stars') { if (q.ok) { q.look = 'planet'; spots.push({ yaw: q.yaw - 0.13, pitch: q.pitch + 0.04, ok: false, look: 'cluster', text: has(s, 'miss') ? undefined : 'Just the neighbours.' }); } else { Object.assign(q, DEC[(i - n) % DEC.length]); if (has(s, 'miss') || o.wrong) delete q.text; } }
        spots.push(q); i++;
      }
      if (s.style === 'stars' && !o.hint) g.hint(T.hint, 7);
    }
    const anyOk = spots.some(q => q.ok !== undefined);
    s.spots = spots.map((q, i) => {
      q = !Array.isArray(q) && (q.yaw !== undefined || q.at || q.thing) ? { ...q } : { at: q }; q.i = i;
      if (!anyOk) q.ok = !q.decoy;
      if (q.thing || q.at) {
        q.th = q.thing ? g.thing(q.thing) : null; q.own = true;
        const p = q.th ? (q.mark ? q.th.mark(q.mark) : g.cam.P(q.th)) : g.pos(q.at), d = v3(p.x - s.from.x, p.y - s.from.y, p.z - s.from.z);
        q.p = v3(p.x, p.y, p.z); q.yaw = wrap(Math.atan2(d.x, d.z) - yaw); q.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) - pitch;
      } else {
        q.p = vadd(s.from, dirOf(yaw + q.yaw, pitch + q.pitch), q.dist || s.dist);
        if (q.prop) q.th = temp(g, s, 'spot', { at: q.p, ...q.prop });
      }
      return q;
    });
    // every spot must be reachable
    s.range = [Math.max(s.range[0], ...s.spots.map(q => Math.abs(q.yaw) + 0.05)), Math.max(s.range[1], ...s.spots.map(q => Math.abs(q.pitch) + 0.05))];
    s.need = o.need || Math.max(1, s.spots.filter(q => q.ok).length);
    if (o.hide && g.player) { s.hidP = g.player.visible; g.player.hide(); }
    g.cam.drive(c => { c.pos = { ...s.from }; c.at = vadd(s.from, dirOf(s.yaw, s.pitch), 10); c.fov = s.fov * (1 - s.zoom * 0.25); }, 0.4);
  },
  update(g, s, dt, I) {
    const o = s.o, T = s.T, [rx, ry] = s.range; s.cool -= dt; s.pingCd -= dt; s.since += dt;
    const tol = (o.tol || (s.named ? Math.max(0.05, s.fov * 0.0026) : 0.07)) * (g.assist ? 1.5 : g.diff.window > 1 ? 1.25 : 1) * (isTouch(I) ? 1.3 : 1);
    const sp = (o.speed || (s.named ? 0.25 + s.fov * 0.014 : 0.6)) * (s.best ? 0.55 : 1);
    const [ix, iy] = shapeStick(I.x, I.y, 1.3);
    s.vy = damp(s.vy, -ix * sp, 16, dt); s.vp = damp(s.vp, iy * sp, 16, dt);
    const dk = clamp(s.fov / 50, 0.35, 1.2);
    let dyaw = s.vy * dt - I.lx * dk, dp = s.vp * dt - I.ly * dk;
    // a tap on the picture swings the view there
    if (I.tap && isTouch(I)) { const r = g.cam.ray(I.tap.x, I.tap.y); s.seek = { yaw: s.yaw0 + wrap(Math.atan2(r.x, r.z) - s.yaw0), pitch: Math.asin(clamp(r.y, -1, 1)) }; }
    if (ix || iy || I.lx || I.ly) s.seek = null;
    if (s.seek) { dyaw += (s.seek.yaw - s.yaw) * Math.min(1, 8 * dt); dp += (s.seek.pitch - s.pitch) * Math.min(1, 8 * dt); if (Math.hypot(s.seek.yaw - s.yaw, s.seek.pitch - s.pitch) < 0.005) s.seek = null; }
    s.yaw = clamp(s.yaw + dyaw, s.yaw0 - rx, s.yaw0 + rx); s.pitch = clamp(s.pitch + dp, Math.max(-1.45, s.pitch0 - ry), Math.min(1.45, s.pitch0 + ry));
    let best = null, bd = 1e9, heat = 9, goal = null;
    for (const q of s.spots) {
      if (q.done) continue;
      const d = Math.hypot(q.yaw + s.yaw0 - s.yaw, q.pitch + s.pitch0 - s.pitch); q.d = d;
      if (q.ok && d < heat) { heat = d; goal = q; }
      if (!q.seen && d < (q.tol || tol) && d < bd) { bd = d; best = q; }
    }
    if (best && !g.auto) { const pull = (ix || iy ? 1.5 : 5) * (isTouch(I) || I.device === 'pad' ? 1.5 : 1); s.yaw += (best.yaw + s.yaw0 - s.yaw) * Math.min(1, pull * dt); s.pitch += (best.pitch + s.pitch0 - s.pitch) * Math.min(1, pull * dt); }
    if (best !== s.best) { if (best) { g.sfx('blip', { vol: 0.35 }); say(g, s, 'hover'); best.enter?.(g, s, best); } s.lockK = 0; }
    s.best = best; s.goal = goal;
    s.reticle = { x: 0, y: 0, lock: !!best };
    const late = s.since > (o.hintAfter || 25);
    s.marks = s.named && !o.mark ? s.spots.filter(q => !q.done && late && q === goal).map(q => ({ at: q.p, kind: 'target', edge: true })) : s.spots.filter(q => !q.done && (!q.hidden || q === best || late)).map(q => ({ at: q.p, kind: q.seen ? 'foe' : 'target', edge: false }));
    s.heat = clamp(1 - heat / (o.heatR || 0.6), 0, 1);
    if (s.meter) { s.bars = [hpBar(s.meter, s.heat, s.heat > 0.75 ? '#ff6040' : '#60b0ff')]; if (goal && gate(s, 'beep', lerp(1.1, 0.15, s.heat))) g.sfx(s.style === 'stars' ? 'chime' : 'beep', { vol: s.style === 'stars' ? 0.12 : 0.15, rate: 0.9 + s.heat * 0.8 }); }
    if (s.reveal > 0) s.reveal -= dt;
    if (s.canPing && I.take('b')) { if (s.pingCd <= 0 && goal) { s.pingCd = SC.pingCoolS; s.reveal = 1.6; g.sfx('sweep', { vol: 0.4 }); cue(s, 'ping'); say(g, s, 'ping'); } else refuse(g, s); }
    let pick = false;
    if (s.lock) {
      if (best && (I.down.a || o.autoLock || g.auto)) { if (s.lockK === 0) g.sfx('powerUp', { vol: 0.2, rate: 1.5 }); s.lockK += dt / s.lock * Math.sqrt(win(g)); if (gate(s, 'lockTick', 0.12)) g.sfx('tick', { vol: 0.2, rate: 1 + s.lockK }); }
      else s.lockK = Math.max(0, s.lockK - dt * SC.decayPerS * 2);
      if (I.take('a') && !best) pick = true;
      if (s.lockK >= 1) pick = true;
    } else if (I.take('a', 0.15)) pick = true;
    s.zoom = damp(s.zoom, s.lock ? s.lockK * 0.5 : 0, 6, dt);
    if (pick && s.cool <= 0) {
      s.cool = 0.5; s.lockK = 0; s.last = best?.th || best?.p; s.spot = best;
      if (best?.ok) {
        best.done = true; s.got++; s.since = 0; g.sfx('accept'); if (T.ok !== 'accept') g.sfx(o.sfx || T.ok, { vol: 0.6 });
        cue(s, 'found', { at: best.p }); say(g, s, 'found'); if (best.text) toast(g, s, best.text, true); if (best.bark) g.bark(best.bark, { force: true });
        best.fn?.(g, s, best); o.onFind?.(g, s, best);
        if (s.got >= s.need) { s.found = best; if (s.need > 1) s.count = `${s.got}/${s.need}`; return done(g, s, s.miss ? (s.miss < 3 ? 0.7 : 0.4) : 1, { t: s.named ? 0.9 : 0.4, sfx: null }); }
        g.award(200, 'find');
      } else {
        s.miss++; g.sfx('deny', { vol: 0.7 }); cue(s, 'miss');
        if (best) { best.seen = true; best.fn?.(g, s, best); if (best.text) toast(g, s, best.text, true); if (best.bark) g.bark(best.bark, { force: true }); }
        say(g, s, 'miss'); o.onMiss?.(g, s, best);
        if (s.named && !has(s, 'miss') && !best?.text && !best?.bark && !best?.fn) quip(g, s, o.wrong || T.wrong);
        flub(g, s, s.canPing ? 'Ping to get a bearing.' : 'Take your time and sweep slowly.');
      }
    }
    if (s.need > 1) s.count = `${s.got}/${s.need}`;
    if (o.time && clock(g, s, o.time * g.diff.time) <= 0) { if (isSoft(g, s) && goal) { goal.fn?.(g, s, goal); o.onFind?.(g, s, goal); } return lose(g, s, 'Cut! You never found it.'); }
  },
  coast(g, s, dt) { if (s.found) { s.yaw = damp(s.yaw, s.yaw0 + s.found.yaw, 6, dt); s.pitch = damp(s.pitch, s.pitch0 + s.found.pitch, 6, dt); if (s.named) s.zoom = damp(s.zoom, 1, 3, dt); } },
  bot(g, s, I) {
    const q = s.goal || s.spots.find(q => q.ok && !q.done); if (!q) return;
    const dy = q.yaw + s.yaw0 - s.yaw, dp = q.pitch + s.pitch0 - s.pitch, m = (v) => (Math.abs(v) < 0.004 ? 0 : Math.sign(v) * clamp(Math.abs(v) * 6, 0.2, 1));
    I.x = m(-dy); I.y = m(dp);
    if (s.best === q) { if (s.lock) I.down.a = true; else if (Math.hypot(dy, dp) < 0.03) I.press('a'); }
  },
  end(g, s) {
    if (s.hidP) g.player?.show();
    if (s.o.keep) s.temps = []; sweep(s);
  },
});

// ------------------------------------------------------------ mash
const M = FEEL.mash;
export const mash = activity({
  id: 'mash', buttons: { a: 'Go' }, stick: false, hint: 'Keep pressing!',
  init(g, s, o) {
    Object.assign(s, { k: o.from || 0, n: 0, kick: 0, stage: 0, rate: 0, stages: o.stages || 3 });
    g.activity.buttons = { a: o.label || 'Go' };
    if (g.o.holdToMash && !o.hint) g.hint('Hold the button!', 4);
    s.who = o.who ? g.thing(o.who, true) : g.player; s.kept = keep(s.who);
    if (o.pose && s.who) s.who.pose(o.pose);
    if (o.loop) s.hum = hold(g, s, o.loop, 0.2);
    s.panel = o.panel === false ? null : { kind: 'meter', look: 'mash', v: s.k, lo: 0, hi: 1, label: o.goalLabel || 'Effort', s, size: [260, 54] };
  },
  update(g, s, dt, I) {
    const o = s.o, per = (o.need ? 1 / o.need : M.perPress) * (g.assist ? 1.6 : 1) * Math.sqrt(g.diff.window) * (1 + Math.min(0.8, Math.max(0, s.t - 8) * 0.08));
    let e = effort(g, I, dt, 'a', 7); const tap = e >= 1;
    if (!e && o.hold && I.down.a) e = dt * 7;
    if (e) {
      s.k += per * e; s.acc = (s.acc || 0) + e;
      if (tap || s.acc >= 1) {
        s.acc = 0; s.n++; s.kick = 1; g.emit('mash', { v: s.k });
        g.sfx(o.sfx || 'thump', { vol: 0.45, rate: 0.9 + s.k * 0.5 });
        if (s.who && o.act && gate(s, 'act', 0.25)) { const A = [].concat(o.act); strike(s.who, A[s.n % A.length], 0.05, { len: 0.35 }); }
        if (o.fx && gate(s, 'fx', 0.3)) g.fx(o.fx, { at: o.at || s.who || g.cam.at, scale: 0.5 });
        if (o.shake) g.shake(o.shake);
        cue(s, 'press'); o.onPress?.(g, s, s.n);
      }
    } else s.k -= dt * (o.decay ?? (o.need ? 0.08 : M.decayPerS * 0.6)) * (g.assist ? 0.4 : 1);
    s.k = clamp(s.k, o.ratchet ? s.stage / s.stages : 0, 1); s.kick = damp(s.kick, 0, 10, dt);
    const st = Math.floor(s.k * s.stages + 1e-6);
    if (st > s.stage && st < s.stages) { s.stage = st; g.sfx('good', { vol: 0.35, rate: streakRate(st * 2) }); say(g, s, 'stage'); o.onStage?.(g, s, st); cue(s, 'stage'); }
    s.hum?.set(0.2 + s.k * 0.5, 0.8 + s.k * 0.6);
    o.onK?.(g, s, s.k, dt);
    if (s.panel) s.panel.v = s.k; else s.bars = [hpBar(o.goalLabel || 'Effort', s.k, o.color || '#ffc93c')];
    const par = o.par || Math.max(3, (1 / per) / 6 + 1);
    const limit = o.limit || o.time;
    if (s.k >= 1 || (limit && s.t > limit * g.diff.time)) {
      if (s.k < 1 && o.hard && !isSoft(g, s)) return lose(g, s, 'Cut! Put some back into it.');
      const full = s.k >= 1; s.k = 1; if (s.panel) s.panel.v = 1; o.onK?.(g, s, 1, dt); say(g, s, full ? 'done' : 'fail'); cue(s, 'done');
      return done(g, s, !full ? 0.3 : s.t < par * 1.3 ? 1 : s.t < par * 2.2 ? 0.7 : 0.5, { t: 0.3 });
    }
    if (limit) s.bars = [...(s.panel ? [] : s.bars), hpBar('Time', 1 - s.t / (limit * g.diff.time), '#ffb040')];
  },
  bot(g, s, I, dt) { if ((s.bt = (s.bt || 0) - dt) <= 0) { s.bt = 0.12; I.press('a'); } },
  end(g, s) { if (s.o.pose && s.who) s.who.pose(s.kept.loop); },
});
