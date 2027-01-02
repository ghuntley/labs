// Baseline skill set pieces: rhythm, focus, balance, sneak, search, run, scrub, keypad, steps.
import { clamp, damp, lerp, wrap, approach } from '../core/util.js';
import { K, hpBar, finish, damage, cursor, fire, temp, actor, sweep, say } from './util.js';

const LANE_BTN = [['a'], ['a', 'b'], ['b', 'a', 'c']];

// Hit notes on the beat. o: { bpm, pattern:'x..x.x..' or lanes 'a.b.c', beats, onBeat(g,s,i,rating), sfx, need, act }
export const rhythm = {
  id: 'rhythm', buttons: { a: 'Hit' }, stick: false, hint: 'Hit each note as it reaches the line.',
  init(g, s, o) {
    const spb = 60 / (o.bpm || 100) / (o.div || 1), pat = o.pattern || 'x'.repeat(o.beats || 12);
    s.lanes = /[c]/.test(pat) ? 3 : /b/.test(pat) ? 2 : 1; s.btn = LANE_BTN[s.lanes - 1];
    const names = o.names || ['Left', 'Hit', 'Right'];
    g.activity.buttons = Object.fromEntries(s.btn.map((b, i) => [b, o.names?.[i] || (s.lanes === 1 ? 'Hit' : names[i])]));
    s.notes = []; [...pat].forEach((ch, i) => { if (ch === '.' || ch === ' ') return; s.notes.push({ t: 1.6 + i * spb, lane: ch === 'x' ? 0 : 'abc'.indexOf(ch), i: s.notes.length }); });
    s.score = 0; s.end = (s.notes.at(-1)?.t || 0) + 0.8; s.spb = spb;
    s.panel = { kind: 'lanes', n: s.lanes, btn: s.btn, notes: [], lead: K.laneLeadS };
  },
  update(g, s, dt, I) {
    const o = s.o, w = g.diff.window * (g.assist ? 1.5 : 1);
    const judge = (n, r) => { n.done = r; s.score += { perfect: 1, good: 0.7, ok: 0.4, miss: 0 }[r]; g.rate(r, 0.2); if (r !== 'miss') { g.sfx(o.sfx?.[n.lane] || (typeof o.sfx === 'string' ? o.sfx : 'tick')); if (o.act && g.player) g.player.do([].concat(o.act)[n.i % [].concat(o.act).length]); } o.onBeat?.(g, s, n.i, r); if (r === 'miss') say(g, s, 'miss'); };
    s.btn.forEach((b, lane) => {
      if (!I.take(b) && !(s.lanes === 1 && I.take('n'))) return;
      const n = s.notes.find(q => !q.done && q.lane === lane && Math.abs(q.t - s.t) < 0.3 * w);
      if (n) { const e = Math.abs(n.t - s.t); judge(n, e < 0.09 * w ? 'perfect' : e < 0.18 * w ? 'good' : 'ok'); }
    });
    for (const n of s.notes) if (!n.done && s.t - n.t > 0.3 * w) judge(n, g.assist ? 'ok' : 'miss');
    s.panel.notes = s.notes.filter(n => !n.done && n.t - s.t < K.laneLeadS).map(n => ({ lane: n.lane, t: n.t - s.t }));
    s.panel.pulse = (s.t - 1.6) / s.spb;
    if (s.t > s.end) { const k = s.score / s.notes.length; if (o.need && k < o.need && !g.assist) { g.fail(o.fail || 'Cut! Find the rhythm.'); return; } return finish(g, k); }
  },
  bot(g, s, I) { for (const n of s.notes) if (!n.done && Math.abs(n.t - s.t) < 0.03) I.press(s.btn[n.lane]); },
};

// Keep a wandering point inside a drifting zone to build power. o: { dur, drift, r, onK(g,s,k), label, beam:{from,to,fx}, decay }
export const focus = {
  id: 'focus', buttons: { a: 'Focus' }, stick: true, aim: true, hint: 'Hold focus and keep the spark inside the ring.',
  init(g, s, o) { s.cx = 0; s.cy = 0; s.k = 0; s.inside = 0; s.panel = { kind: 'zone', x: 0, y: 0, tx: 0, ty: 0, r: 0.3 }; if (o.beam) s.em = g.emitter(o.beam.fx || 'schwartzGold', g.thing(o.beam.from, true) || o.beam.from, { to: o.beam.to, off: o.beam.off || [0.2, 1.3, 0.5] }); },
  update(g, s, dt, I) {
    const o = s.o, P = s.panel, dr = (o.drift ?? 1) * g.diff.foe, t = s.t * 0.6 * dr;
    cursor(s, I, dt, 1.8);
    P.tx = Math.sin(t) * 0.5 * Math.min(1, dr); P.ty = Math.sin(t * 1.37 + 1) * 0.45 * Math.min(1, dr); P.r = (o.r || 0.32) * g.diff.window * (g.assist ? 1.3 : 1);
    // the power pushes back
    if (!I.pointer) { s.cx = clamp(s.cx + Math.sin(s.t * 1.9) * 0.35 * dr * dt, -1, 1); s.cy = clamp(s.cy + Math.cos(s.t * 1.3) * 0.35 * dr * dt, -1, 1); }
    P.x = s.cx; P.y = s.cy;
    const on = Math.hypot(s.cx - P.tx, s.cy - P.ty) < P.r && (fire(I) || o.noHold || g.assist); P.on = on;
    if (on) { s.k += dt / (o.dur || 6); s.inside += dt; } else s.k = Math.max(0, s.k - dt * (o.decay ?? 0.06));
    s.k = Math.min(1, s.k); if (s.em) s.em.k = on ? 1 : 0.2;
    o.onK?.(g, s, s.k, on);
    s.bars = [hpBar(o.label || 'Schwartz', s.k, o.color || '#ffc040')];
    if (s.k >= 1) return finish(g, s.inside / s.t + 0.15);
  },
  bot(g, s, I) { const P = s.panel; I.x = clamp((P.tx - s.cx) * 5, -1, 1); I.y = clamp((P.ty - s.cy) * 5, -1, 1); I.down.a = true; },
  end(g, s) { s.em?.stop(); },
};

// Keep a tipping load level, standing or while carried along a path. o: { dur, path, speed, tip, onLean(g,s,v), label, drops }
export const balance = {
  id: 'balance', buttons: {}, stick: true, hint: 'Lean against the tilt to stay upright.',
  init(g, s, o) { s.v = 0.1; s.vel = 0; s.drops = 0; s.gust = 0; s.gt = 0; s.panel = { kind: 'meter', v: 0.5, lo: 0.3, hi: 0.7, label: o.label || 'Balance' }; if (o.path) { s.path = o.path.map(p => g.spot(p)); s.i = 0; } },
  update(g, s, dt, I) {
    const o = s.o, tip = (o.tip || 1) * g.diff.foe * (g.assist ? 0.6 : 1);
    if ((s.gt -= dt) <= 0) { s.gt = g.rand.range(0.8, 1.8); s.gust = g.rand.range(-1, 1) * tip; }
    s.vel += (s.gust * 0.9 + s.v * 0.8 * tip + I.x * 3.2) * dt; s.vel *= Math.exp(-1.5 * dt); s.v += s.vel * dt;
    if (Math.abs(s.v) >= 1) { s.drops++; s.v = 0; s.vel = 0; g.sfx(o.sfx || 'thud'); g.shake(0.3); say(g, s, 'drop'); o.onDrop?.(g, s); if (o.drops && s.drops >= o.drops) { g.fail(o.fail || 'Cut! You dropped it.'); return; } }
    s.panel.v = 0.5 + s.v / 2; o.onLean?.(g, s, s.v);
    let k = s.t / (o.dur || 10);
    if (s.path) {
      const p = g.player, q = s.path[s.i], d = p.dist(q), st = (o.speed || 1.8) * dt;
      if (d <= st) { p.x = q.x; p.z = q.z; s.i++; o.onLeg?.(g, s, s.i); } else { p.x += (q.x - p.x) / d * st; p.z += (q.z - p.z) / d * st; p.yaw = Math.atan2(q.x - p.x, q.z - p.z); }
      p.driven = true; p.speed = o.speed || 1.8; p.y = g.world.ground(p.x, p.z, p.y + 0.5); p.roll = -s.v * 0.15;
      k = s.i / s.path.length;
    }
    s.bars = [hpBar(o.goalLabel || 'Progress', k, '#60b0ff')];
    if (k >= 1) return finish(g, 1 - s.drops * 0.25);
  },
  bot(g, s, I) { I.x = clamp(-s.v * 4 - s.vel * 2, -1, 1); },
  end(g, s) { if (s.path && g.player) { g.player.driven = false; g.player.roll = 0; g.player.speed = 0; } },
};

// Slip past watchers. o: { guards:[{at, path, cast, actor, range, fov, sweep}], to, r, caught:'fail'|'reset', freeze (button b to act innocent) }
export const sneak = {
  id: 'sneak', control: 'walk', buttons: { b: 'Act natural' }, stick: true, hint: 'Stay out of sight.',
  init(g, s, o) {
    s.seen = 0; s.cool = 0; s.start = { x: g.player.x, y: g.player.y, z: g.player.z }; g.speedK = o.speedK || 0.75; s.loop = g.player.loop; if (o.pose !== null) g.player.pose(o.pose || 'sneak');
    if (!o.freeze) g.activity.buttons = {};
    s.guards = (o.guards || []).map(q => { const a = q.actor ? g.thing(q.actor) : actor(g, s, 'guard', q.cast || 'trooper', q.at || q.path[0], { extra: true, held: q.held }); return { range: 9, fov: 1.1, i: 0, wait: 0, yaw: a.yaw, ...q, a }; });
    s.to = g.spot(o.to); g.goal(o.text || 'Slip past', s.to);
  },
  update(g, s, dt, I) {
    const p = g.player, o = s.o; let seen = false;
    const frozen = o.freeze && I.down.b; g.speedK = frozen ? 0 : o.speedK || 0.75;
    for (const q of s.guards) {
      const a = q.a;
      if (q.path && !a.path && (q.wait -= dt) <= 0) { q.i = (q.i + 1) % q.path.length; q.wait = q.pause ?? 1.2; a.go(q.path[q.i], { speed: q.speed || 1.5 }); }
      if (q.sweep && !q.path) a.yaw = q.yaw + Math.sin(s.t * (q.rate || 0.8)) * q.sweep;
      const d = a.dist(p), ang = Math.abs(wrap(Math.atan2(p.x - a.x, p.z - a.z) - a.yaw));
      q.sees = !frozen && d < q.range && (ang < q.fov / 2 + 0.2 || d < 1.2) && g.world.sees(a.eye, p.chest);
      if (q.sees) seen = true;
    }
    s.seen = clamp(s.seen + (seen ? dt * 1.3 * g.diff.foe * (g.assist ? 0.6 : 1) : -dt * 0.5), 0, 1);
    if (seen && !s.was) { g.sfx('beep'); say(g, s, 'seen'); } s.was = seen;
    s.marks = s.guards.map(q => ({ at: q.a.head, kind: q.sees ? 'warn' : 'foe' }));
    s.bars = [hpBar('Suspicion', s.seen, '#ff5040')];
    if (s.seen >= 1) { if (o.caught === 'reset') { s.seen = 0; s.busts = (s.busts || 0) + 1; p.place(s.start); g.flash(0.4); say(g, s, 'caught'); o.onCaught?.(g, s); } else { g.fail(o.fail || 'Cut! They spotted you.'); return; } }
    if (p.dist(s.to) < (o.r || 1.8)) return finish(g, 1 - (s.busts || 0) * 0.3);
  },
  bot(g, s, I) { if (s.o.freeze && s.guards.some(q => q.a.dist(g.player) < 4)) { I.down.b = true; return; } g.steer(s.to); },
  end(g, s) { g.speedK = 1; g.player?.pose(s.loop); for (const q of s.guards) q.a.stop(); sweep(s, s.o.keep); },
};

// Find things. o: { items:[{at, label, model, shape, size, thing, decoy, onFind}], need, scan (hot/cold meter), r, auto (collect on touch) }
export const search = {
  id: 'search', control: 'walk', buttons: { a: 'Search' }, stick: true, hint: 'Look around.',
  init(g, s, o) {
    s.items = o.items.map((q, i) => { q = q.at || q.thing ? { ...q } : { at: q }; q.i = i; q.th = q.thing ? g.thing(q.thing) : q.hidden ? null : temp(g, s, 'item', { at: q.at, model: q.model, shape: q.model ? undefined : q.shape || 'box', size: q.size || [0.4, 0.4, 0.4], color: q.color ?? 0xc8a060 }); q.p = q.th || g.spot(q.at); return q; });
    s.need = o.need || s.items.filter(q => !q.decoy).length; s.got = 0; s.wrong = 0;
  },
  update(g, s, dt, I) {
    const p = g.player, o = s.o; let best = null, bd = 1e9, goal = 1e9;
    for (const q of s.items) { if (q.done) continue; const d = p.dist(q.p); if (!q.decoy) goal = Math.min(goal, d); if (d < bd) { bd = d; best = q; } }
    const near = best && bd < (best.r || o.r || 2) ? best : null;
    g.prompt = near && !o.auto ? { label: near.label || o.label || 'Search', at: near.p } : null;
    if (near && (o.auto || I.take('a', 0.2))) {
      near.done = true; g.prompt = null;
      if (near.decoy) { s.wrong++; g.sfx('deny'); say(g, s, 'decoy'); } else { s.got++; g.sfx(o.sfx || 'pickup'); g.award(150, 'find'); g.fx('glitter', { at: g.cam.P(near.p), scale: 0.6 }); say(g, s, 'find'); if (near.th?.temp && !near.keep) near.th.remove(); }
      if (o.act) p.do(o.act);
      near.onFind?.(g, s, near); o.onFind?.(g, s, near);
    }
    if (o.scan) { const k = clamp(1 - goal / (o.scanR || 25), 0, 1); s.bars = [hpBar(o.scanLabel || 'Signal', k, k > 0.7 ? '#ff6040' : '#60b0ff')]; if ((s.beep = (s.beep || 0) - dt) <= 0) { s.beep = lerp(1.2, 0.15, k); g.sfx('beep', { vol: 0.25, rate: 1 + k }); } }
    s.marks = o.mark ? s.items.filter(q => !q.done).map(q => ({ at: q.p, kind: 'goal' })) : [];
    s.count = `${s.got}/${s.need}`;
    if (s.got >= s.need) return finish(g, 1 - s.wrong * 0.15);
  },
  bot(g, s, I) { const q = s.items.find(q => !q.done && !q.decoy); if (!q) return; if (g.player.dist(q.p) < (q.r || s.o.r || 2) * 0.8) I.press('a'); else g.steer(q.p); },
  end(g, s) { g.prompt = null; sweep(s); },
};

// Dash along a route, hopping obstacles. o: { path, speed, obstacles (count or list of 0..1), width, time, pickups, onLeg }
export const run = {
  id: 'run', buttons: { a: 'Jump', b: 'Slide' }, stick: true, hint: 'Steer around trouble, or jump it.',
  init(g, s, o) {
    s.pts = o.path.map(p => g.spot(p)); s.seg = []; s.len = 0;
    for (let i = 0; i < s.pts.length - 1; i++) { const a = s.pts[i], b = s.pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z); s.seg.push({ a, b, l, d: s.len, yaw: Math.atan2(b.x - a.x, b.z - a.z) }); s.len += l; }
    s.d = 0; s.x = 0; s.w = o.width || 2; s.air = 0; s.slow = 0; s.hits = 0; s.got = 0; s.hp = 100;
    const n = o.obstacles ?? 6, list = Array.isArray(n) ? n : Array.from({ length: n }, (_, i) => 0.15 + 0.75 * i / Math.max(1, n));
    s.obs = list.map((u, i) => { const x = [-0.6, 0.6, 0][i % 3] * s.w, q = this.at(s, u * s.len, x); return { d: u * s.len, x, p: temp(g, s, 'obs', { at: q, yaw: q.yaw, shape: o.model ? undefined : 'box', model: o.model, size: o.size || [1.2, 0.7, 0.6], color: o.color ?? 0x806040 }) }; });
    s.pick = Array.from({ length: o.pickups ?? 5 }, (_, i) => { const d = (0.1 + 0.8 * (i + 0.5) / (o.pickups ?? 5)) * s.len, x = g.rand.range(-0.7, 0.7) * s.w, q = this.at(s, d, x); return { d, x, p: temp(g, s, 'coin', { at: [q.x, q.y + 1, q.z], shape: 'orb', size: [0.4, 0.4, 0.4] }) }; });
    g.player.driven = true; this.place(g, s);
    g.cam.drive((c, dt) => { const p = g.player; s.cy = !dt || s.cy === undefined ? p.yaw : s.cy + wrap(p.yaw - s.cy) * (1 - Math.exp(-4 * dt)); const at = { x: p.x, y: s.gy + 1.3, z: p.z }; c.at = at; c.pos = g.cam.pull(at, { x: p.x - Math.sin(s.cy) * 5, y: s.gy + 2.6, z: p.z - Math.cos(s.cy) * 5 }); c.fov = 60; }, 0.4);
  },
  at(s, d, x) { const q = s.seg.find(q => d <= q.d + q.l) || s.seg[s.seg.length - 1], u = clamp((d - q.d) / (q.l || 1), 0, 1); return { x: lerp(q.a.x, q.b.x, u) - Math.cos(q.yaw) * x, y: lerp(q.a.y, q.b.y, u), z: lerp(q.a.z, q.b.z, u) + Math.sin(q.yaw) * x, yaw: q.yaw }; },
  place(g, s) { const p = g.player, q = this.at(s, s.d, s.x); s.gy = g.world.ground(q.x, q.z, q.y + 0.5); p.x = q.x; p.z = q.z; p.yaw = q.yaw; p.y = s.gy + (s.air > 0 ? Math.sin((1 - s.air / 0.7) * Math.PI) * 1.1 : 0); },
  update(g, s, dt, I) {
    const p = g.player, o = s.o, sp = (o.speed || 6) * (s.slow > 0 ? 0.45 : 1);
    s.slow -= dt; s.air -= dt; s.d += sp * dt; s.x = clamp(s.x + I.x * 5 * dt, -s.w, s.w); p.speed = sp;
    if ((I.take('a', 0.15) || I.take('b', 0.15)) && s.air <= 0) { s.air = 0.7; p.do('jump'); g.sfx('whoosh', { vol: 0.4 }); }
    for (const b of s.obs) if (!b.done && b.d <= s.d) { b.done = true; if (Math.abs(b.x - s.x) < 0.9 && s.air <= 0) { s.hits++; s.slow = 0.8; p.do('bump'); g.sfx('bonk'); g.hurt(0.3); say(g, s, 'hit'); } }
    for (const c of s.pick) if (!c.done && c.d <= s.d) { c.done = true; if (Math.abs(c.x - s.x) < 1) { s.got++; c.p.remove(); g.sfx('coins', { vol: 0.5 }); g.award(100, 'coin'); } }
    this.place(g, s); o.onK?.(g, s, s.d / s.len);
    s.bars = [hpBar(o.label || 'Escape', s.d / s.len, '#60b0ff')];
    if (o.time) { const left = o.time * g.diff.time - s.t; s.count = `${Math.max(0, left).toFixed(1)}s`; if (left <= 0) { g.fail(o.fail || 'Cut! Too slow.'); return; } }
    if (s.d >= s.len) return finish(g, 1 - s.hits * 0.15);
  },
  bot(g, s, I) { const b = s.obs.find(b => !b.done && b.d - s.d < 8); const c = s.pick.find(c => !c.done); const tx = b ? (b.x > 0 ? -0.7 : 0.7) * s.w : c ? c.x : 0; I.x = clamp((tx - s.x) * 3, -1, 1); },
  end(g, s) { const p = g.player; p.driven = false; p.speed = 0; p.y = s.gy; sweep(s); },
};

// Wind a tape (or a dial) to the right spot and stop there. o: { stops:[0..1], start, tol, onScrub(g,s,v,dir), onStop(g,s,i), show }
export const scrub = {
  id: 'scrub', buttons: { a: 'Stop' }, stick: true, hint: 'Wind to the right moment and stop.',
  init(g, s, o) { s.v = o.start || 0; s.i = 0; s.stops = o.stops || [0.7]; s.miss = 0; s.panel = { kind: 'track', v: s.v, marks: [], label: o.label || '' }; },
  update(g, s, dt, I) {
    const o = s.o, want = s.stops[s.i], tol = (o.tol || 0.035) * g.diff.window * (g.assist ? 1.5 : 1);
    s.v = clamp(s.v + I.x * (o.rate || 0.3) * dt, 0, 1); o.onScrub?.(g, s, s.v, I.x);
    const near = Math.abs(s.v - want) <= tol;
    Object.assign(s.panel, { v: s.v, marks: o.blind ? [] : [want], on: near, dir: I.x, heat: clamp(1 - Math.abs(s.v - want) * 4, 0, 1) });
    if (I.take('a')) { if (near) { g.sfx('accept'); g.rate(Math.abs(s.v - want) < tol / 2 ? 'perfect' : 'good', 0.6); o.onStop?.(g, s, s.i); if (++s.i >= s.stops.length) return finish(g, 1 - s.miss * 0.2); } else { s.miss++; g.sfx('deny'); say(g, s, 'miss'); } }
    if (s.stops.length > 1) s.count = `${s.i}/${s.stops.length}`;
  },
  bot(g, s, I) { const d = s.stops[s.i] - s.v; if (Math.abs(d) < 0.012) I.press('a'); else I.x = clamp(d * 8, -1, 1); },
};

// Enter a code. o: { code:'12345', keys, show (reveal the code), onKey(g,s,i,key) }
export const keypad = {
  id: 'keypad', buttons: { a: 'Enter' }, stick: true, hint: 'Enter the code.',
  init(g, s, o) { s.code = String(o.code || '12345'); s.keys = o.keys || ['1', '2', '3', '4', '5', '6', '7', '8', '9']; s.i = 0; s.sel = 0; s.miss = 0; s.dir = 0; s.panel = { kind: 'keys', keys: s.keys, cols: o.cols || 3, sel: 0, shown: '', hint: o.show === false ? '' : s.code }; },
  update(g, s, dt, I) {
    const P = s.panel, n = s.keys.length, dir = Math.abs(I.x) > 0.5 ? Math.sign(I.x) : Math.abs(I.y) > 0.5 ? -Math.sign(I.y) * P.cols : 0;
    if (dir && dir !== s.dir) { s.sel = (s.sel + dir + n) % n; g.sfx('click', { vol: 0.4 }); } s.dir = dir;
    let k = I.pick >= 0 && I.pick < n ? I.pick : I.take('a') ? s.sel : -1;
    if (k >= 0) {
      s.sel = k; const key = s.keys[k];
      if (key === s.code[s.i]) { g.sfx(s.o.sfx || 'keypad', { rate: 1 + s.i * 0.08 }); s.o.onKey?.(g, s, s.i, key); s.i++; }
      else { s.miss++; g.sfx('deny'); say(g, s, 'miss'); }
    }
    P.sel = s.sel; P.shown = s.code.slice(0, s.i) + '·'.repeat(s.code.length - s.i);
    if (s.i >= s.code.length) return finish(g, 1 - s.miss * 0.2);
  },
  bot(g, s, I) { if ((s.bt = (s.bt || 0) + 1) % 8 === 0) I.pick = s.keys.indexOf(s.code[s.i]); },
};

// Work a series of controls in order, against the clock or not. o: { steps:[{label, at, button, kind, fn, sfx}], time, limit }
// With `at` and a walking hero the player walks to each; otherwise each is a prompt.
export const steps = {
  id: 'steps', buttons: { a: 'Go' }, stick: false, control: 'none',
  init(g, s, o) { s.i = 0; s.st = 0; s.miss = 0; s.walk = !!o.walk; if (s.walk) { g.control = 'walk'; g.activity.stick = true; } this.show(g, s); },
  show(g, s) { const q = s.o.steps[s.i]; if (!q) return; s.st = 0; s.cur = q; g.activity.buttons = { [q.button || 'a']: q.label }; if (s.walk && q.at) g.goal(q.label, q.at); else g.prompt = { label: q.label, at: q.at, b: q.button || 'a' }; q.enter?.(g, s); },
  update(g, s, dt, I) {
    const q = s.cur, o = s.o, b = q.button || 'a'; s.st += dt;
    let ok = false;
    if (s.walk && q.at) { const near = g.player.dist(q.at) < (q.r || 2); g.prompt = near ? { label: q.label, at: q.at, b } : null; ok = near && I.take(b, 0.2); }
    else { ok = I.take(b); if (!ok) for (const k of ['a', 'b', 'c']) if (k !== b && I.take(k)) { s.miss++; g.sfx('deny'); say(g, s, 'miss'); } }
    if (!ok && o.limit && s.st > o.limit * g.diff.time) { s.miss++; ok = true; }
    if (ok) { g.sfx(q.sfx || 'switch'); if (q.act && g.player) g.player.do(q.act); q.fn?.(g, s); g.award(100, 'step'); s.i++; g.prompt = null; if (s.i >= o.steps.length) return finish(g, 1 - s.miss * 0.2); this.show(g, s); }
    s.count = `${s.i}/${o.steps.length}`;
    if (o.time) { const T = o.time * g.diff.time; s.bars = [hpBar('Time', 1 - s.t / T, '#ffb040')]; if (s.t > T) { if (o.soft) { while (s.i < o.steps.length) o.steps[s.i++].fn?.(g, s); return finish(g, 0.3); } g.fail(o.fail || 'Cut! Too slow.'); } }
  },
  bot(g, s, I) { const q = s.cur; if (s.walk && q.at && g.player.dist(q.at) > (q.r || 2) * 0.8) { g.steer(q.at); return; } if (s.st > (g.quick ? 0 : 0.5)) I.press(q.button || 'a'); },
  end(g) { g.prompt = null; },
};
