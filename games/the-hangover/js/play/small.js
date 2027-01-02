// Short tactile games: timing, balance, effort, toss, catch, fiddle, rhythm.
import { P, ease, holding, begin, done, lose, good, bad, actor, track, pips, ring, arc, rr, chevron, ptr, flick, keepCam, clearView, windUp, letGo, windUpBot } from './kit.js';
import { clamp, toward, follow } from '../core/math.js';
import { TEMPO } from '../core/catalog.js';

const verdict = (s, v) => { s.said = v; s.saidT = 0.8; };
const said = s => (s.saidT > 0 ? s.said : '');

// Stop a sweeping needle in the zone.
export async function timing(g, spec) {
  const n = g.quick ? 1 : spec.rounds || 3, end = begin(g, spec, '', '{use} when the marker is in the zone');
  const who = actor(g, spec.actor) || g.me;
  const r = await g.minigame({
    kind: 'timing', stick: false, labels: { use: spec.label || 'Now' },
    state: { i: 0, sum: 0, miss: 0, pos: 0, dir: 1, at: 0.5, wait: 0.3, late: 0, saidT: 0 },
    setup(s) { s.place = () => { s.at = g.rand.range(0.3, 0.75); s.half = Math.min(0.3, (spec.width || 0.2) / 2 * ease(g, spec, s.miss)); }; s.place(); },
    step(s, dt, g, inp) {
      s.saidT -= dt;
      if (s.wait > 0) { s.wait -= dt; inp.take('use'); return; }
      const sp = (spec.speed || 1) * (1 + s.i * 0.12) / P.timingSweepSec / (g.easy ? 1.3 : 1);
      s.pos += s.dir * dt * sp; if (s.pos > 1) { s.pos = 2 - s.pos; s.dir = -1; } if (s.pos < 0) { s.pos = -s.pos; s.dir = 1; }
      const off = Math.abs(s.pos - s.at);
      if (off <= s.half) s.late = P.timingGraceSec; else s.late -= dt;
      if (!inp.take('use')) return;
      if (off <= s.half || s.late > 0) {
        const perfect = off <= s.half * P.timingPerfect + 0.01;
        s.sum += perfect ? 1 : 0.7; s.i++; good(g, perfect, who?.chest); verdict(s, perfect ? 'Perfect' : 'Good');
        if (spec.act && who) who.play(spec.act, { upper: true });
        if (spec.sound) g.sound(spec.sound);
        spec.onHit?.(g, s.i, perfect);
        if (s.i >= n) return s;
        s.place(); s.wait = 0.35;
      } else {
        s.miss++; bad(g); verdict(s, 'Missed'); s.wait = 0.4; spec.onMiss?.(g, s.miss);
        if (spec.strict && s.miss >= (spec.lives || P.timingMaxMisses)) return { lost: true };
        if (spec.once) { s.i++; if (s.i >= n) return s; }
        s.place();
      }
    },
    bot(s, inp) { if (s.wait <= 0 && (g.quick ? (s.pos = s.at, true) : Math.abs(s.pos - s.at) < s.half * 0.3)) inp.tap('use'); },
    draw(c, w, h, s, ui) {
      track(c, ui, spec.label || 'Timing', s.pos, s.at - s.half, s.at + s.half, { core: P.timingPerfect, text: said(s) || `${s.i}/${n}`, textCol: s.said === 'Missed' && s.saidT > 0 ? ui.ink.hot : ui.ink.gold });
    },
  });
  end();
  if (r.lost) return lose(g, spec, 'Too many misses.');
  return done(g, r.sum / n - r.miss * 0.08, { misses: r.miss });
}

// Keep a wobbling value centred.
export async function balance(g, spec) {
  const sec = g.quick ? P.quickSec : spec.sec || 6, end = begin(g, spec, '', 'Steer with {move} to stay in the middle');
  const who = actor(g, spec.actor) || g.me, ph = g.rand() * 10;
  const r = await g.minigame({
    kind: 'balance', buttons: [], tap: false, state: { x: 0.15, v: 0, fill: 0, out: 0 },
    step(s, dt, g, inp) {
      const zone = Math.min(0.8, P.balanceZone * ease(g, spec)), k = (spec.drift || 1) * P.balanceDrift / (g.easy ? 1.4 : 1);
      const push = (Math.sin(s.t * 1.3 + ph) * 0.7 + Math.sin(s.t * 2.9 + ph * 2) * 0.5 + s.x * 0.8) * k;
      s.v += (push + inp.x * P.balancePush * 1.6) * dt; s.v *= Math.exp(-1.8 * dt);
      s.x = clamp(s.x + s.v * dt, -1, 1); if (Math.abs(s.x) >= 1) s.v *= -0.3;
      s.zone = zone; s.in = Math.abs(s.x) <= zone;
      if (s.in || g.quick) s.fill += dt / sec; else { s.fill = Math.max(0, s.fill - dt / sec * P.balanceDrain); s.out += dt; }
      if (who && !who.ride && spec.sway !== false) who.roll = -s.x * 0.12;
      spec.onStep?.(g, s);
      if (spec.limit && s.t > spec.limit) return { lost: true };
      return s.fill >= 1 ? s : undefined;
    },
    bot(s, inp) { inp.x = clamp(-s.x * 4 - s.v * 2.5, -1, 1); },
    end() { if (who && !who.ride) who.roll = 0; },
    draw(c, w, h, s, ui) {
      const z = (s.zone || P.balanceZone) / 2;
      track(c, ui, spec.label || 'Steady', s.x / 2 + 0.5, 0.5 - z, 0.5 + z, { text: `${Math.round(clamp(s.fill) * 100)}%`, band: s.in ? 'rgba(111,211,199,.7)' : 'rgba(255,107,90,.5)' });
    },
  });
  end();
  return r.lost ? lose(g, spec, 'You lost your balance.') : done(g, 1 - r.out / (sec * 1.5));
}

// Repeated effort.
export async function effort(g, spec) {
  const sec = spec.sec || 4, end = begin(g, spec, '', holding(g) ? 'Hold {use}' : 'Tap {use} quickly');
  const who = actor(g, spec.actor) || g.me;
  const r = await g.minigame({
    kind: 'effort', stick: false, labels: { use: spec.label || 'Push' }, state: { p: 0, kick: 0 },
    step(s, dt, g, inp) {
      const k = ease(g, spec) * 4 / sec;
      if (inp.take('use')) { s.p += P.effortPerTap * k; s.kick = 1; g.sound(spec.sound || 'tick', { vol: 0.5, rate: 1 + s.p * 0.5 }); if (spec.act && who && !who.act) who.play(spec.act, { upper: true }); }
      if (inp.held.use && (holding(g) || spec.hold)) s.p += dt * P.effortHoldRate * k;
      if (g.quick) s.p += dt * 5;
      s.p = clamp(s.p - dt * P.effortDecay * (g.easy ? 0.4 : 1) * (s.p > 0 ? 1 : 0)); s.kick = toward(s.kick, 0, dt * 6);
      spec.onStep?.(g, s);
      if (spec.limit && s.t > spec.limit) return { lost: true };
      return s.p >= 1 ? s : undefined;
    },
    bot(s, inp) { const i = Math.floor(s.t * 9); if (i !== s.i) { s.i = i; inp.tap('use'); } },
    draw(c, w, h, s, ui) { track(c, ui, spec.label || 'Push', s.p, undefined, undefined, { text: `${Math.round(s.p * 100)}%`, col: s.kick > 0.3 ? '#fff' : ui.ink.gold }); },
  });
  end();
  return r.lost ? lose(g, spec, 'You ran out of steam.') : done(g, 1.2 - r.t / (sec * 2.5));
}

// Throw something at a target.
export async function toss(g, spec) {
  const n = g.quick ? 1 : spec.count || 1, from = actor(g, spec.from) || g.me, back = keepCam(g);
  const end = begin(g, spec, '', holding(g) ? 'Press {use} in the zone' : 'Hold {use} and release in the zone');
  const target = spec.at !== undefined ? [...g.where(spec.at).pos] : from ? from.at(0, 0, 5) : [0, 0, 5];
  const tgt = actor(g, spec.at); const aim = [target[0], target[1] + (spec.up ?? (tgt?.height ? 1.1 : 0.3)), target[2]];
  if (from) {
    from.turn(aim, true);
    if (spec.cam !== false) {
      const spots = [[0.9, 2.0, -2.6], [-0.9, 2.0, -2.6], [1.8, 2.2, -2.2], [-1.8, 2.2, -2.2], [0, 2.8, -2.4]].map(o => from.at(...o));
      g.cam.shot({ from: clearView(g, from.at(0, 1.7, 0), spots, aim, [from, tgt]), at: aim, fov: 50, blend: 0.4, blur: 0 });
    }
  }
  const r = await g.minigame({
    kind: 'toss', stick: false, labels: { use: spec.label || 'Throw' }, state: { p: 0, dir: 1, on: false, i: 0, miss: 0, sum: 0, fly: null, saidT: 0, item: spec.item || 'steak' },
    setup(s) { s.place = () => { s.at = g.rand.range(0.55, 0.8); s.half = Math.min(0.25, P.tossZone / 2 * ease(g, spec, s.miss)); }; s.place(); if (from && spec.item) from.hold(spec.item); },
    step(s, dt, g, inp) {
      s.saidT -= dt;
      if (s.fly) {
        const f = s.fly; f.t += dt; const u = clamp(f.t / P.tossFlightSec);
        s.obj = [f.a[0] + (f.b[0] - f.a[0]) * u, f.a[1] + (f.b[1] - f.a[1]) * u + 4 * u * (1 - u) * f.arc, f.a[2] + (f.b[2] - f.a[2]) * u];
        if (u < 1) return;
        s.fly = null; s.obj = null;
        if (f.hit) { s.i++; s.sum += f.hit; good(g, f.hit === 1, aim); g.sound(spec.sound || 'thud', { pos: aim }); verdict(s, f.hit === 1 ? 'Bullseye' : 'Hit'); spec.onHit?.(g, s.i); if (s.i >= n) return s; }
        else { s.miss++; bad(g); g.sound('thud', { pos: f.b, vol: 0.6 }); verdict(s, f.short ? 'Too short' : 'Too far'); spec.onMiss?.(g, s.miss); if (spec.lives && s.miss >= spec.lives) return { lost: true }; }
        s.place(); s.p = 0; if (from && spec.item) from.hold(spec.item);
        return;
      }
      const was = s.on, go = windUp(s, inp, dt, holding(g));
      if (s.on && !was) { s.p = 0; s.dir = 1; }
      if (s.on && !go) { s.p += s.dir * dt / P.tossChargeSec; if (s.p > 1) { s.p = 1; s.dir = -1; } if (s.p < 0) { s.p = 0; s.dir = 1; } }
      if (go) {
        letGo(s); const off = s.p - s.at, hit = Math.abs(off) <= s.half ? (Math.abs(off) <= s.half * 0.4 ? 1 : 0.7) : 0;
        const a = from ? from.at(0.25, 1.6, 0.3) : [aim[0], 1.6, aim[2] - 5], k = hit ? 1 : 1 + off * 1.2;
        s.fly = { t: 0, a, b: [a[0] + (aim[0] - a[0]) * k, hit ? aim[1] : target[1] + 0.05, a[2] + (aim[2] - a[2]) * k], hit, short: off < 0, arc: 0.6 + Math.hypot(aim[0] - a[0], aim[2] - a[2]) * 0.12 };
        if (from) { from.hold(null); from.play('throw', { upper: !!from.fixed }); } g.sound('whoosh');
      }
    },
    bot(s, inp) { if (s.fly || s.t < 0.2) return; if (g.quick && s.on) { s.p = s.at; s.latch = true; } windUpBot(s, inp, s.on && Math.abs(s.p - s.at) < s.half * 0.3, holding(g)); },
    end() { from?.hold(null); },
    draw(c, w, h, s, ui) {
      const p = ui.project(aim); if (p) { ring(c, p[0], p[1], 18, ui.ink.gold, 3); ring(c, p[0], p[1], 5, null, 0, ui.ink.gold); }
      if (!s.fly) track(c, ui, spec.label || 'Throw', s.p, s.at - s.half, s.at + s.half, { core: 0.4, text: said(s) || (n > 1 ? `${s.i}/${n}` : '') });
    },
  });
  end(); back();
  return r.lost ? lose(g, spec, 'You kept missing.') : done(g, r.sum / n - r.miss * 0.1, { misses: r.miss });
}

// What flies toward the player in a catch game.
function missile(c, item, k, gold) {
  if (item === 'paper') {
    rr(c, -k * 0.7, -k * 0.9, k * 1.4, k * 1.8, 2, '#fbf6e8', 'rgba(0,0,0,.45)', 2);
    for (let i = 0; i < 5; i++) rr(c, -k * 0.48, -k * 0.6 + i * k * 0.28, k * (i === 4 ? 0.5 : 0.96), Math.max(1.5, k * 0.08), 1, '#6b6458');
  } else if (item === 'jacket') {
    c.beginPath(); [[-0.35, -0.9], [0.35, -0.9], [1.15, -0.3], [0.95, 0.5], [0.6, 0.1], [0.6, 1], [-0.6, 1], [-0.6, 0.1], [-0.95, 0.5], [-1.15, -0.3]].forEach(([x, y], i) => (i ? c.lineTo(x * k, y * k) : c.moveTo(x * k, y * k)));
    c.closePath(); c.fillStyle = '#39404f'; c.fill(); c.strokeStyle = gold; c.lineWidth = 2.5; c.lineJoin = 'round'; c.stroke();
    c.beginPath(); c.moveTo(-k * 0.3, -k * 0.9); c.lineTo(0, -k * 0.1); c.lineTo(k * 0.3, -k * 0.9); c.closePath(); c.fillStyle = '#e8e2d6'; c.fill();
  } else { rr(c, -k * 0.6, -k, k * 1.2, k * 2, 6, '#2c3444', gold, 2.5); rr(c, -1.5, -k * 0.8, 3, k * 1.6, 1, gold); }
}

// Catch things coming at you.
export async function catchGame(g, spec) {
  const n = g.quick ? 1 : spec.count || 4, end = begin(g, spec, '', 'Move with {move} to catch');
  const who = actor(g, spec.actor) || g.me, src = actor(g, spec.from);
  const r = await g.minigame({
    kind: 'catch', buttons: [], tap: false, state: { x: 0.5, got: 0, miss: 0, list: [], next: 0.4, saidT: 0, item: spec.item || 'garment_bag' },
    step(s, dt, g, inp) {
      s.saidT -= dt;
      if (inp.aim.on && (inp.held.use || inp.point)) s.x = toward(s.x, clamp((ptr(inp.aim).x - 0.15) / 0.7), dt * 3);
      s.x = clamp(s.x + inp.x * P.catchSpeed * dt);
      const reach = P.catchReach * ease(g, spec, s.miss); s.reach = reach;
      if ((s.next -= dt) <= 0 && s.list.length + s.got < n) { s.list.push({ x: g.rand.range(0.08, 0.92), u: 0, spin: g.rand() * 6 }); s.next = P.catchGapSec; g.sound('whoosh', { vol: 0.5 }); }
      for (const o of [...s.list]) {
        o.u += dt / (g.quick ? 0.2 : P.catchFallSec * (g.easy ? 1.3 : 1));
        if (o.u < 1) continue;
        s.list.splice(s.list.indexOf(o), 1);
        if (Math.abs(o.x - s.x) <= reach || g.quick) { s.got++; good(g, Math.abs(o.x - s.x) < reach * 0.4); g.sound('grab'); verdict(s, 'Caught'); who?.play('catch', { upper: true }); spec.onHit?.(g, s.got); }
        else { s.miss++; bad(g); verdict(s, 'Dropped'); if (spec.lives && s.miss >= spec.lives) return { lost: true }; }
      }
      return s.got >= n ? s : undefined;
    },
    pointer: 'hold',
    bot(s, inp) { const o = s.list[0]; if (o) inp.x = clamp((o.x - s.x) * 8, -1, 1); },
    draw(c, w, h, s, ui) {
      const X = x => w * (0.15 + 0.7 * x), y0 = h * 0.2, y1 = Math.min(h * 0.68, ui.zone.y1 + 20), o0 = src && ui.project(src.chest || src.eye);
      for (const o of s.list) {
        const sx = o0 ? o0[0] : w / 2, sy = o0 ? o0[1] : y0, x = sx + (X(o.x) - sx) * o.u, y = sy + (y1 - sy) * o.u - Math.sin(o.u * Math.PI) * h * 0.12, k = 10 + o.u * 22;
        ring(c, X(o.x), y1, 14 + (1 - o.u) * 20, 'rgba(255,255,255,.5)', 2);
        c.save(); c.translate(x, y); c.rotate(s.item === 'paper' ? Math.sin(o.spin + o.u * 9) * 0.7 : o.spin + o.u * 5); missile(c, s.item, k, ui.ink.gold); c.restore();
      }
      const bw = (s.reach || P.catchReach) * w * 0.7;
      rr(c, X(s.x) - bw, y1 + 4, bw * 2, 12, 6, ui.ink.gold, 'rgba(0,0,0,.5)');
      ui.text('top', `${said(s) || spec.label || 'Catch'}  ${s.got}/${n}`, { color: ui.ink.gold });
    },
  });
  end();
  return r.lost ? lose(g, spec, 'Too many slipped past.') : done(g, 1 - r.miss * 0.15, { caught: r.got, misses: r.miss });
}

// ---------------------------------------------------------------- fiddle
const DIRS = { u: -Math.PI / 2, d: Math.PI / 2, l: Math.PI, r: 0 };
const FIDDLE = {
  pack: { label: 'Pack the bag', mode: 'seq', steps: 5, verb: 'Fold' },
  pour: { label: 'Pour', mode: 'fill', steps: 3, verb: 'Pour' },
  count: { label: 'Count it out', mode: 'count', steps: 8, verb: 'Count', sound: 'cash' },
  untangle: { label: 'Untangle', mode: 'seq', steps: 5, verb: 'Twist', sound: 'cuffs' },
  pick: { label: 'Work the lock', mode: 'find', steps: 3, verb: 'Set', sound: 'lock' },
  dial: { label: 'Dial', mode: 'dial', steps: 7, verb: 'Press', sound: 'beep' },
  rps: { label: 'Rock, paper, scissors', mode: 'rps' },
};

export async function fiddle(g, spec) {
  const F = { ...(FIDDLE[spec.kind] || FIDDLE.pack) }, label = spec.label || F.label, n = g.quick ? 1 : spec.steps || F.steps || 1;
  if (F.mode === 'rps') {
    const hands = ['Rock', 'Paper', 'Scissors']; let wins = 0, rounds = 0;
    const need = spec.steps || 1;
    while (wins < need && rounds < 6) {
      rounds++;
      const i = await g.menu(hands.map(text => ({ text })), { title: label, kind: 'fiddle', auto: 0 });
      // `lose` or `win` fixes the outcome the story needs.
      const theirs = spec.lose ? (i + 1) % 3 : spec.win || g.auto ? (i + 2) % 3 : g.rand.int(0, 2);
      g.me?.play('use', { upper: true }); actor(g, spec.with)?.play('use', { upper: true });
      const res = (i - theirs + 3) % 3;
      g.note(`${hands[i]} against ${hands[theirs].toLowerCase()}: ${['a tie', 'you win', 'you lose'][res]}`, 2);
      g.sound(['tick', 'good', 'miss'][res]);
      await g.wait(g.quick ? 0.05 : 1.1);
      if (res === 2) return spec.lose || spec.noFail ? { won: false, grade: 0.5, hand: hands[i] } : lose(g, spec, `${hands[theirs]} beats ${hands[i].toLowerCase()}.`);
      if (res === 1) wins++;
    }
    return done(g, 1);
  }
  const hint = { seq: 'Follow the arrows with {move}', fill: holding(g) ? 'Press {use} to pour and again to stop in the zone' : 'Hold {use} and stop in the zone', count: 'Tap {use} to count', find: 'Sweep with {move}, press {use} when it catches', dial: 'Pick each number' }[F.mode];
  const end = begin(g, spec, '', hint);
  const keys = Object.keys(DIRS), digits = String(spec.number || '5550142').replace(/\D/g, '').slice(0, g.quick ? 1 : 10).split('').map(Number);
  const total = F.mode === 'dial' ? digits.length : n;
  const r = await g.minigame({
    kind: 'fiddle', stick: F.mode === 'seq' || F.mode === 'find', buttons: F.mode === 'seq' && !g.easy ? [] : ['use'], labels: { use: spec.verb || F.verb },
    pointer: F.mode === 'seq' || F.mode === 'find' ? true : undefined,
    state: { i: 0, miss: 0, p: 0, x: 0.1, saidT: 0, mode: F.mode, seq: Array.from({ length: total }, () => g.rand.pick(keys)), kick: 0 },
    setup(s) {
      s.place = () => { s.at = g.rand.range(0.45, 0.85); s.half = Math.min(0.2, 0.09 * ease(g, spec, s.miss)); if (F.mode === 'find') { s.at = g.rand.range(0.2, 0.9); } s.p = 0; };
      s.place();
      s.offer = () => { const d = digits[s.i], opts = g.rand.shuffle([d, (d + 3) % 10, (d + 7) % 10]); s.right = opts.indexOf(d); g.offer(opts.map(o => ({ text: String(o) })), { title: `${label}: ${digits.map((v, i) => (i < s.i ? v : i === s.i ? `[${v}]` : '·')).join(' ')}`, kind: 'fiddle' }); };
      if (F.mode === 'dial') s.offer();
    },
    step(s, dt, g, inp) {
      s.saidT -= dt; s.kick = toward(s.kick, 0, dt * 5);
      const hit = () => { s.i++; s.kick = 1; g.sound(spec.sound || F.sound || 'tick', { rate: 1 + s.i * 0.06 }); spec.onHit?.(g, s.i); if (s.i >= total) return true; s.place(); if (F.mode === 'dial') s.offer(); };
      const miss = t => { s.miss++; bad(g); verdict(s, t || 'Oops'); };
      if (F.mode === 'seq') {
        let d = flick(s, inp);
        if (inp.point) { const p = inp.point; d = Math.abs(p.x) > Math.abs(p.y) ? (p.x > 0 ? 'r' : 'l') : p.y > 0 ? 'u' : 'd'; }
        if (inp.take('use')) { if (g.easy || g.auto) d = s.seq[s.i]; else g.sound('ui_no'); }
        if (d) { if (d === s.seq[s.i]) { if (hit()) return s; } else miss('Other way'); }
      } else if (F.mode === 'fill') {
        const tap = holding(g);
        if (tap) { if (inp.take('use')) { if (s.on) s.stop = true; else s.on = true; } } else { if (inp.held.use) s.on = true; else if (s.on) s.stop = true; }
        if (s.on) { s.p += dt * 0.55; if (!s.snd || s.t > s.snd) { s.snd = s.t + 0.6; g.sound(spec.sound || 'pour', { vol: 0.5 }); } }
        if (s.p >= 1) s.stop = true;
        if (s.stop) { s.on = s.stop = false; if (Math.abs(s.p - s.at) <= s.half) { verdict(s, 'Just right'); if (hit()) return s; } else { miss(s.p < s.at ? 'Not enough' : 'Spilled'); if (s.p > s.at) g.effect('spill', { at: g.me || [0, 0, 0] }); s.p = 0; } }
      } else if (F.mode === 'count') {
        if (inp.take('use') || (holding(g) && inp.held.use && s.kick <= 0)) { if (hit()) return s; }
      } else if (F.mode === 'find') {
        s.x = clamp(s.x + inp.x * dt * 0.6);
        if (inp.point && inp.device === 'keys') s.x = clamp((ptr(inp.point).x - 0.2) / 0.6);
        s.near = clamp(1 - Math.abs(s.x - s.at) * 3);
        if (s.near > 0.6 && s.t > (s.snd || 0)) { s.snd = s.t + 0.35 - s.near * 0.25; g.sound('tick', { rate: 1 + s.near }); }
        if (inp.take('use')) { if (Math.abs(s.x - s.at) <= s.half * 0.7) { if (hit()) return s; } else miss('Stuck'); }
      } else if (F.mode === 'dial' && inp.pick >= 0) {
        if (inp.pick === s.right) { if (hit()) return s; } else miss('Wrong number');
      }
    },
    bot(s, inp) {
      if (s.t < (s.bt || 0.15)) return;
      if (F.mode === 'seq') { inp.x = inp.y = 0; if (s._fl) return; const d = s.seq[s.i]; inp.x = d === 'r' ? 1 : d === 'l' ? -1 : 0; inp.y = d === 'u' ? 1 : d === 'd' ? -1 : 0; s.bt = s.t + (g.quick ? 0 : 0.3); }
      else if (F.mode === 'fill') { if (g.quick) s.p = Math.max(s.p, s.at - 0.02); if (holding(g)) { if (!s.on || s.p >= s.at) inp.tap('use'); } else if (s.p < s.at) inp.press('use'); else inp.release('use'); }
      else if (F.mode === 'count') { inp.tap('use'); s.bt = s.t + 0.12; }
      else if (F.mode === 'find') { if (g.quick) s.x = s.at; if (Math.abs(s.x - s.at) < 0.03) inp.tap('use'); else inp.x = clamp((s.at - s.x) * 10, -1, 1); }
      else { inp.pick = s.right; s.bt = s.t + (g.quick ? 0 : 0.3); }
    },
    end() { g.offer(null); },
    draw(c, w, h, s, ui) {
      const txt = said(s) || `${s.i}/${total}`;
      if (F.mode === 'fill') return track(c, ui, label, s.p, s.at - s.half, s.at + s.half, { text: txt });
      if (F.mode === 'count') return track(c, ui, label, s.i / total, undefined, undefined, { text: spec.each ? `$${(s.i * spec.each).toLocaleString('en-US')}` : txt, col: ui.ink.cool });
      if (F.mode === 'dial') return;
      if (F.mode === 'find') {
        const b = track(c, ui, label, s.x, s.near > 0.75 ? s.at - s.half * 0.7 : 2, s.near > 0.75 ? s.at + s.half * 0.7 : 2, { text: txt });
        ring(c, b.cx, b.y - 34, 12 + (s.near || 0) * 16, s.near > 0.8 ? ui.ink.gold : 'rgba(255,255,255,.6)', 3 + (s.near || 0) * 4);
        return;
      }
      const show = Math.min(5, total - s.i), cell = ui.px * 3, b = ui.dock('bottom', Math.max(cell * 5 + 20, 220), cell + ui.px * 2.2);
      ui.panel(b, ui.ink.panel, 12); ui.font(0.95, 700); c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = ui.ink.text; c.fillText(label, b.x + 12, b.y + ui.px, b.w * 0.6);
      c.textAlign = 'right'; c.fillStyle = ui.ink.gold; c.fillText(txt, b.x + b.w - 12, b.y + ui.px);
      for (let i = 0; i < show; i++) { const x = b.x + 10 + cell * (i + 0.5), y = b.y + ui.px * 1.9 + cell / 2; if (!i) ring(c, x, y, cell * 0.44, ui.ink.gold, 3, 'rgba(242,193,78,.2)'); chevron(c, x, y, cell * (i ? 0.18 : 0.24), DIRS[s.seq[s.i + i]], i ? 'rgba(255,255,255,.6)' : ui.ink.gold, 4); }
    },
  });
  end();
  return done(g, 1 - r.miss * 0.1, { misses: r.miss });
}

// ---------------------------------------------------------------- rhythm
const LANES = [['use', 'l'], ['alt', 'r'], ['back', 'd']];
const SHAPES = ['●', '◆', '▲'];
export async function rhythm(g, spec) {
  const bpm = spec.bpm || TEMPO[spec.song] || 100, beat = 60 / bpm, lanes = clamp(spec.lanes || 2, 1, 3);
  const sung = spec.lines ? (typeof spec.lines === 'string' ? g.group(spec.lines) : [...spec.lines]) : [];
  const sungSec = sung.reduce((a, id) => a + g.length(g.lineOf(id)) + 0.3, 0);
  const count = g.quick ? 3 : spec.sec ? Math.floor(spec.sec / beat) : spec.beats || (sung.length ? Math.max(8, Math.floor(sungSec / beat)) : 16);
  const end = begin(g, spec, '', lanes > 1 ? `Hit ${LANES.slice(0, lanes).map(l => `{${l[0]}}`).join(' ')} on the beat` : 'Hit {use} on the beat');
  const crew = (spec.crew || []).map(id => actor(g, id)).filter(Boolean), who = actor(g, spec.actor) || g.me;
  const notes = []; const gap = bpm > 130 ? 2 : 1;
  // Start the backing so that the first note lands on a downbeat.
  const lead = Math.ceil((P.rhythmLeadSec + 0.4) / beat) * beat;
  if (spec.song && spec.music !== false) g.music(spec.song, { energy: 0.7, sync: (beat * 64 - lead) % (beat * 16) });
  for (let i = 0; i < count; i++) { if (i % 8 === 7 && !spec.dense) continue; notes.push({ t: (g.quick ? 0.1 : lead) + i * beat * gap * (g.quick ? 0.1 : 1), lane: i % 4 === 0 ? 0 : g.rand.int(0, lanes - 1), hit: 0 }); }
  const cols = ['#f2c14e', '#6fd3c7', '#ff8fa3'];
  let talking = sung.length > 0;
  if (talking) g.side(async () => { for (const id of sung) await g.say(id, { gap: 0.3 }); talking = false; });
  const r = await g.minigame({
    kind: 'rhythm', real: true, stick: false, buttons: LANES.slice(0, lanes).map(l => l[0]), labels: Object.fromEntries(LANES.slice(0, lanes).map((l, i) => [l[0], spec.names?.[i] || SHAPES[i]])),
    state: { notes, sum: 0, combo: 0, best: 0, saidT: 0, flash: [0, 0, 0], beat },
    step(s, dt, g, inp) {
      s.saidT -= dt; s.flash = s.flash.map(f => toward(f, 0, dt * 5));
      const win = Math.min(beat * gap * 0.48, P.rhythmGoodSec * ease(g, spec));
      const f = flick(s, inp);
      LANES.slice(0, lanes).forEach(([a, d], i) => {
        if (!(inp.take(a) || f === d)) return;
        s.flash[i] = 1;
        const o = notes.find(o => !o.hit && (o.lane === i || g.easy) && Math.abs(o.t - s.t) <= win);
        if (!o) { s.combo = 0; return; }
        const perfect = Math.abs(o.t - s.t) <= P.rhythmPerfectSec * ease(g, spec);
        o.hit = perfect ? 2 : 1; s.sum += perfect ? 1 : 0.7; s.combo++; s.best = Math.max(s.best, s.combo);
        g.sound(spec.sound || 'tick', { vol: 0.7, rate: [1, 1.26, 1.5][i] }); verdict(s, perfect ? 'Perfect' : 'Good');
        if (spec.act && who) who.play(spec.act, { upper: true });
        if (s.combo % 8 === 0) { g.emit('feat', { kind: 'combo', n: 1 }); g.points(50, 'combo'); }
        g.energy(0.5 + Math.min(0.5, s.combo / 16));
      });
      for (const o of notes) if (!o.hit && s.t - o.t > win) { o.hit = -1; s.combo = 0; verdict(s, 'Miss'); }
      const bi = Math.floor(s.t / beat); if (bi !== s.bi) { s.bi = bi; for (const a of crew) a.data.beat = bi; spec.onBeat?.(g, bi); }
      if (s.t > notes[notes.length - 1].t + 0.5 && (!talking || g.quick)) return s;
    },
    bot(s, inp) { const o = notes.find(o => !o.hit); if (o && s.t >= o.t - 0.01) inp.tap(LANES[o.lane][0]); },
    draw(c, w, h, s, ui) {
      ui.text('top', s.combo > 2 ? `${said(s) || spec.label || 'Keep the beat'} ×${s.combo}` : said(s) || spec.label || 'Keep the beat', { color: ui.ink.gold });
      const lh = Math.max(24, ui.px * 1.7), b = ui.dock('bottom', Math.min(560, w * 0.92), lh * lanes + 10);
      ui.panel(b, ui.ink.panel, 12); c.textBaseline = 'middle';
      const x0 = b.x + lh * 1.6, span = b.w - lh * 2;
      const shape = (i, x, y, r, fill, stroke) => { c.beginPath(); if (i === 0) c.arc(x, y, r, 0, 7); else if (i === 1) { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.2, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r * 1.2, y); c.closePath(); } else { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.1, y + r * 0.9); c.lineTo(x - r * 1.1, y + r * 0.9); c.closePath(); } if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2.5; c.stroke(); } };
      for (let i = 0; i < lanes; i++) {
        const y = b.y + 5 + lh * (i + 0.5);
        rr(c, x0, y - 1, span, 2, 1, 'rgba(255,255,255,.15)');
        shape(i, x0, y, lh * (0.36 + s.flash[i] * 0.12), s.flash[i] > 0 ? cols[i] : null, cols[i]);
        if (!ui.touch) { ui.font(0.8, 700); c.textAlign = 'center'; c.fillStyle = ui.ink.dim; c.fillText(ui.label(LANES[i][0]).slice(0, 5), b.x + lh * 0.6, y, lh); }
        for (const o of notes) { if (o.lane !== i || o.hit) continue; const u = (o.t - s.t) / P.rhythmLeadSec; if (u > 1) break; shape(i, x0 + u * span, y, lh * 0.3, cols[i]); }
      }
    },
  });
  end();
  const grade = r.sum / Math.max(1, notes.length);
  if (spec.pass && grade < spec.pass && !g.easy) return lose(g, spec, 'You lost the beat.');
  return done(g, Math.max(0.2, grade), { combo: r.best });
}
