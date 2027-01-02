// Shared minigames: await g.game(kind, options) -> { won, score /*0..1*/, ... }.
// Common options: text, hint, dur, pass (0..1), fail (string: fail the scene below `pass`; otherwise the story
// goes on), label, count (counter label), onStep(g, i, ok), onTick(g, s, dt), quiet (no result toast).
import { clamp, lerp, dist, dist2, spline, pathLength, yawTo, damp, dampAngle, mix3, local, turnTo, approach, wrap, norm } from '../core/math.js';
import { project } from '../core/layout.js';
import { TEMPO } from '../audio/extra.js';

export const GT = {
  ease: [1.4, 1, 0.85],            // tolerance scale per difficulty
  rhythmGoodSec: 0.2, rhythmPerfectSec: 0.08, rhythmLeadSec: 1.6,
  balanceDrift: 1.3, balancePush: 2.6, balanceDampK: 1.6,
  aimAssist: 0.07, aimRadius: 0.075, aimCoolSec: 0.35,
  courseSteer: 1.5, courseGripK: 7, boostMul: 1.35, boostSec: 1.2, boostCoolSec: 2.5, hitSlowMul: 0.45, gateHalfM: 1.9,
  tugPush: 0.032, tugPull: 0.09, tugSurge: 2.2, mashDecay: 0.08, autoMashRate: 0.6,
  sneakFill: 1.1, sneakDrain: 0.45, catchFallMps: 5.5, catchMoveMps: 8, catchEverySec: 1.05,
  juggleRate: 0.1, defendDrain: 0.035,
};
const ease = g => GT.ease[g.difficulty] ?? 1;

function done(g, o, score, extra = {}) {
  score = clamp(Number.isFinite(score) ? score : 0); if (g.quick && g.auto) score = Math.max(score, 0.8);
  const won = score >= (o.pass ?? 0.4);
  if (o.text) g.objective('');
  g.meter(null); g.counter(null); g.ui.markers = []; g.ui.timer = null;
  if (!won && o.fail) return g.fail(o.fail);
  g.score(Math.round(score * 300), 'game'); if (score > 0.9) g.stats.perfect++;
  if (!o.quiet) { g.sfx(score > 0.9 ? 'tada' : won ? 'success' : 'sad_trombone', { vol: 0.7 }); g.toast(score > 0.9 ? 'Perfect!' : score > 0.65 ? 'Nicely done!' : won ? 'Good enough!' : 'Well, that happened.', 1.8); }
  return { ...extra, won, score };
}
const open = (g, o, hint) => { if (o.text) g.objective(o.text); const h = o.hint ?? (g.opts.hints !== false && !g.auto ? hint : ''); if (h) g.hint(h, 5); };
function run(g, kind, o, def, hint) {
  open(g, o, hint); const up = def.update;
  return g.activity({ kind, control: 'none', ...def, state: { flash: 0, flashOk: true, word: '', ...def.state }, update: (s, dt, g2, i) => { s.flash = Math.max(0, s.flash - g.rdt * 2); const r = up(s, dt, g2, i); o.onTick?.(g, s, dt); return r; } })
    .then(r => done(g, o, r.score ?? r, typeof r === 'object' ? r : {}));
}
const mark = (s, ok, word = '') => { s.flash = 1; s.flashOk = ok; s.word = word; };
const step = (g, o, s, i, ok, word) => { mark(s, ok, word); o.onStep?.(g, i, ok); };
const pressed = (i, a = 'attack') => { let h = i.consume(a); for (const b of ['use', 'jump', 'attack']) if (b !== a && i.consume(b)) h = true; return h; };
const holding = (g, i) => g.opts.autoMash && (i.down.attack || i.down.use || i.down.jump);
const timer = (g, s, D) => { if (D) g.ui.timer = { left: Math.max(0, D - s.t), label: '' }; };
const tapper = (s, i, g, t) => { const k = Math.floor(s.t * 8); if (k !== t.k) { t.k = k; i.tap('attack'); } };
const every = (s, t, gap, fn) => { if (s.t >= (t.n ?? 0.4)) { t.n = s.t + gap; fn(); } };
const nav = (g, t, key, target) => { if (t.m !== key) { t.m = key; t.wp = null; t.walked = 0; t.stuck = 0; } g.botWalk(target, t); };
const anim = (g, a, c, o) => { if (a && c) a.anim(Array.isArray(c) ? g.rand.pick(c) : c, o); };
const limit = (g, o, q = 4) => (o.dur ? g.dur(o.dur, q) : 0);
const blink = g => { g.post.fade = 0.8; g.fadeIn(0.5); g.cam.follow({ ...g.cam.opts, snap: true }); };

export const GAMES = {
  // Hit notes in time. {bpm | music, beats, pattern:[0|1..3], lanes:1..3, label, labels, anim, actor}
  rhythm: (g, o) => {
    if (o.music) g.music(o.music, { restart: true, level: 0.8 });
    const bpm = o.bpm || TEMPO[o.music] || TEMPO[g.musicId] || 100, gap = 60 / bpm, n = g.quick ? 3 : o.beats || 16, lanes = clamp(o.lanes || 1, 1, 3);
    const pat = o.pattern || (lanes > 1 ? [1, 2, 1, 3, 2, 0, 1, 2] : [1, 1, 1, 0, 1, 1, 0, 1]), notes = [], coded = Math.max(...pat) > 1;
    const lead = Math.ceil(GT.rhythmLeadSec / gap) * gap;
    for (let i = 0; notes.length < n && i < 2000; i++) { const v = pat[i % pat.length]; if (v) notes.push({ t: lead + i * gap, lane: lanes > 1 ? (coded ? (v - 1) % lanes : (i * 7 + (i >> 2)) % lanes) : 0, hit: 0 }); }
    const acts = ['attack', 'jump', 'heavy'].slice(0, lanes), who = g.actor(o.actor) || g.player, W = Math.min(gap * 0.48, GT.rhythmGoodSec * ease(g));
    const labels = { attack: o.label || 'Hit', jump: 'Hop', heavy: 'Stomp', ...o.labels };
    return run(g, 'rhythm', o, { touch: acts, tap: lanes === 1, labels, real: true, state: { notes, good: 0, perfect: 0, streak: 0, lanes, gap, acts, names: acts.map(a => labels[a]), beat: 0 },
      update(s, dt, g, i) {
        const b = Math.floor(s.t / gap); if (b !== s.beat) { s.beat = b; if (s.t < lead) g.sfx('tick', { vol: 0.5 }); }
        acts.forEach((a, l) => {
          if (!(lanes === 1 ? pressed(i) : i.consume(a) || (a === 'attack' && i.consume('use')))) return;
          let m = null; for (const q of notes) if (!q.hit && q.lane === l && Math.abs(q.t - s.t) < W && (!m || Math.abs(q.t - s.t) < Math.abs(m.t - s.t))) m = q;
          if (m) { const pf = Math.abs(m.t - s.t) < GT.rhythmPerfectSec * ease(g); m.hit = 1; s.good++; s.streak++; if (pf) s.perfect++; g.sfx('note_' + 'abcd'[(notes.indexOf(m) + l) % 4], { vol: 0.8 }); anim(g, who, o.anim, { dur: Math.min(0.6, gap * 1.5) }); who?.boing(0.3); step(g, o, s, notes.indexOf(m), true, pf ? 'Perfect!' : 'Good'); }
          else { s.streak = 0; g.sfx('tick', { vol: 0.3, rate: 0.7 }); }
        });
        notes.forEach((m, k) => { if (!m.hit && s.t - m.t > W) { m.hit = -1; s.streak = 0; step(g, o, s, k, false, 'Miss'); } });
        if (s.t > notes[notes.length - 1].t + 0.6) return { score: (s.good * 0.85 + s.perfect * 0.15) / notes.length + (s.good === notes.length ? 0.1 : 0), good: s.good };
      }, bot(s, i) { for (const m of notes) if (!m.hit && Math.abs(m.t - s.t) < 0.03) i.tap(acts[m.lane]); } }, lanes > 1 ? acts.map(a => `{${a}}`).join(' ') + ' in time with the beat' : 'Press {attack} as each note reaches the ring');
  },

  // Keep a drifting needle inside the zone. {dur, drift, zone, label, axis:'x'|'y', wander, gusts}
  // State for onTick: s.v, s.c (0..1), s.ok.
  balance: (g, o) => {
    const D = g.dur(o.dur || 10, 2), z = (o.zone || 0.3) * ease(g), drift = (o.drift || 0.6) * GT.balanceDrift / ease(g), ph = g.rand() * 10;
    return run(g, 'balance', o, { touch: [], state: { v: 0.5, vel: 0, c: 0.5, inside: 0, out: 0, gust: 0, gustT: 2.5, label: o.label || 'Steady', half: z / 2, axis: o.axis || 'x', prog: 0, k: 0 },
      update(s, dt, g, i) {
        const inp = o.axis === 'y' ? i.my : i.mx;
        if (o.wander !== false) s.c = 0.5 + Math.sin(s.t * 0.7 + ph) * 0.18 * (o.wander ?? 1);
        if ((s.gustT -= dt) <= 0 && o.gusts !== false) { s.gustT = g.rand.range(1.8, 3.2); s.gust = (g.rand() < 0.5 ? -1 : 1) * drift * 1.2; }
        s.gust = damp(s.gust, 0, 2, dt);
        s.vel += ((Math.sin(s.t * 1.7 + ph) + Math.sin(s.t * 2.9 + 1 + ph)) * drift + s.gust + (s.v - 0.5) * 0.8 + inp * GT.balancePush) * dt;
        s.vel = damp(s.vel, 0, GT.balanceDampK, dt); s.v += s.vel * dt;
        if (s.v < 0 || s.v > 1) { s.v = clamp(s.v); s.vel *= -0.3; }
        s.ok = Math.abs(s.v - s.c) < z / 2; s.prog = s.t / D;
        if (s.ok) { s.inside += dt; s.out = 0; } else if ((s.out += dt) > 0.8) { s.out = 0; g.sfx('prompt_miss', { vol: 0.4 }); step(g, o, s, Math.floor(s.t), false, 'Wobbly!'); }
        const k = Math.floor(s.inside / 2); if (k > s.k) { s.k = k; g.sfx('note_b', { vol: 0.4 }); step(g, o, s, k, true, 'Steady'); }
        if (s.t >= D) return { score: s.inside / D * 1.1 };
      }, bot(s, i) { const c = clamp((s.c - s.v) * 9 - s.vel * 2.5, -1, 1); if (o.axis === 'y') i.my = c; else i.mx = c; } }, 'Use {move} to keep the marker in the zone');
  },

  // Aim and throw or shoot. {targets:[target | {at, r, move:[dx,dy,dz], speed, hp}], need, from, kind, label, dur, moving, anim, ammo, arc, react, cam:false}
  aim: (g, o, P) => {
    const p = g.player, tg = (o.targets || [p ? p.at(0, 1.5, 10) : [0, 1.5, 8]]).map((t, i) => { const d = t && !Array.isArray(t) && typeof t === 'object' && t.at !== undefined && !t.g ? t : { at: t }; return { ...d, i, t: d.at, hit: false, left: d.hp || 1, ph: i * 1.7 }; });
    const need = Math.min(o.need || tg.length, tg.length), D = limit(g, o);
    const base = m => { const w = g.where(m.t); return w.actor ? w.actor.chest : w.prop ? w.prop.center : w.pos; };
    let S;
    const posOf = m => { const b = base(m), mv = m.move || (o.moving ? [typeof o.moving === 'number' ? o.moving : 1.5, 0.3, 0] : null); if (!mv) return b; const T = (S?.t || 0) * (m.speed || 1.4), k = Math.sin(T + m.ph); return [b[0] + mv[0] * k, b[1] + mv[1] * Math.cos(T * 0.8 + m.ph), b[2] + mv[2] * k]; };
    const camWas = { ...g.cam.opts }, own = o.cam !== false && p && g.cam.mode === 'follow';
    if (own) {
      const pts = tg.map(base), c = [0, 1, 2].map(k => pts.reduce((a, q) => a + q[k], 0) / pts.length), yaw = yawTo(p.pos, c), spread = Math.max(2, ...pts.map(q => dist(q, c)));
      p.turn(yaw, true); const back = 3 + p.height, d = dist(p.pos, c) + back;
      g.cam.shot({ pos: local(p.pos, yaw, 1.4 + p.radius * 1.5, p.height + 1.1, -back), look: c, fov: clamp(2 * Math.atan((spread + 1.5) / d) * 57.3 * (g.aspect < 1 ? 1.6 : 1.1), 40, 75), blend: 0.5, aperture: 0 });
    }
    const scr = m => { const [x, y, z] = project(g, posOf(m), g.aspect * 1000, 1000); return [x / (g.aspect * 1000), y / 1000, z]; };
    const off = (m, s) => { const [x, y, z] = scr(m); return z > 0 ? Math.hypot((x - s.cursor.x) * g.aspect, y - s.cursor.y) : 9; };
    return run(g, 'aim', o, { touch: ['attack'], pointer: true, labels: { attack: o.label || 'Throw' }, state: { got: 0, shots: 0, flying: 0, cool: 0, targets: tg, posOf, cursor: { x: 0.5, y: 0.5 }, lock: null, ammo: o.ammo || 0 },
      init(s) { S = s; },
      update(s, dt, g, i) {
        s.cool -= dt; timer(g, s, D);
        s.cursor.x = i.ax * 0.5 + 0.5; s.cursor.y = 0.5 - i.ay * 0.5;
        let best = null, bd = 9; for (const m of tg) if (!m.hit && !m.pending) { const d = off(m, s); if (d < bd) { bd = d; best = m; } }
        const R = (best?.r || GT.aimRadius) * ease(g) * (i.assist || i.device === 'touch' ? 1.35 : 1);
        s.lock = bd < R ? best : null;
        if (best && !i.pointing && !g.auto && bd < R + GT.aimAssist && (i.mx || i.my)) { const [x, y] = scr(best); i.ax = damp(i.ax, x * 2 - 1, 3, dt); i.ay = damp(i.ay, 1 - y * 2, 3, dt); }
        g.counter(o.count || 'Hits', s.got, need);
        if (pressed(i) && s.cool <= 0 && (!o.ammo || s.shots < o.ammo)) {
          s.cool = GT.aimCoolSec; s.shots++; const m = s.lock;
          const from = o.from ? [...g.where(o.from).pos] : p ? p.at(0.3, p.height * 0.8, 0.5) : [...g.cam.pos];
          let to;
          if (m) { to = posOf(m); m.pending = true; }
          else { const f = g.cam.forward, r = norm([-f[2], 0, f[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], k = Math.tan(g.cam.fov * Math.PI / 360), L = tg[0] ? dist(g.cam.pos, base(tg[0])) : 15; to = [0, 1, 2].map(j => g.cam.pos[j] + (f[j] + r[j] * i.ax * k * g.aspect + u[j] * i.ay * k) * L); }
          if (p) { p.turn(yawTo(p.pos, to)); anim(g, p, o.anim || 'throw', { dur: 0.45 }); }
          g.sfx(o.sfx || 'throw', { vol: 0.6 }); s.flying++;
          const kind = o.kind || 'tomato';
          P.shoot(from, to, { kind, hostile: false, speed: o.speed || 24, arc: o.arc ?? (kind === 'arrow' || kind === 'magic' ? 0 : Math.min(2, dist(from, to) * 0.08)), sound: true, onHit: () => {
            s.flying--; if (g.ui.activity !== s) return;
            if (!m) return step(g, o, s, -1, false, 'Miss');
            m.pending = false; g.fx('hit', { pos: posOf(m) }); if (--m.left > 0) return mark(s, true, 'Again!');
            m.hit = true; s.got++; g.score(20, 'aim');
            const w = g.where(m.t); if (w.prop?.breakable) w.prop.destroy(); if (w.actor && o.react !== false) w.actor.anim(o.react || 'hit');
            step(g, o, s, m.i, true, 'Hit!');
          } });
        }
        if (s.got >= need) return { score: 0.6 + 0.4 * clamp(s.got / s.shots * 1.15), got: s.got };
        if (!s.flying && ((D && s.t > D) || (o.ammo && s.shots >= o.ammo))) return { score: s.got / need * 0.9, got: s.got };
      },
      bot(s, i, g, t) {
        const m = tg.find(m => !m.hit && !m.pending); if (!m) return; const [x, y] = scr(m);
        i.ax = damp(i.ax, x * 2 - 1, 10, g.rdt); i.ay = damp(i.ay, 1 - y * 2, 10, g.rdt);
        if (s.t > 0.7 && off(m, s) < 0.03) every(s, t, 0.45, () => { i.tap('attack'); t.since = s.t; });
        else if (s.t - (t.since || 0) > 3) { t.since = s.t; m.r = 99; i.tap('attack'); }
      },
      end() { if (own) g.cam.follow({ ...camWas, blend: 0.5 }); } }, 'Aim with {move} or the pointer, then press {attack}');
  },

  // Follow a course through gates, dodging obstacles. steer and fly boost; ride jumps.
  // {path, speed, width, gates, obstacles (false | number), obstacle (prop kind), gate ('ring' | prop kind), vehicle, label,
  //  camDist, camHeight, anim, coins:false, layout:[{u, x, y, bad, low}]}. State: s.u, s.x, s.v, s.got, s.hits.
  steer: (g, o) => course(g, 'steer', o),
  ride: (g, o) => course(g, 'ride', o),
  fly: (g, o) => course(g, 'fly', o),

  // Gather things on foot. {items | actors, kind, need, dur, label, flee, roam, keep, follow}
  collect: (g, o) => {
    const items = o.actors ? o.actors.map((a, i) => ({ a: g.actor(a), i, home: [...g.actor(a).pos] })) : (o.items || []).map((t, i) => ({ p: g.pickup(t, { kind: o.kind || 'apple', magnet: 2.2, value: 10 }), i }));
    const need = Math.min(o.need || items.length, items.length), D = limit(g, o), P = m => (m.a || m.p).pos;
    const left = () => items.filter(m => !m.got).sort((a, b) => dist2(P(a), g.player.pos) - dist2(P(b), g.player.pos));
    return run(g, 'collect', o, { control: 'walk', state: { got: 0 },
      update(s) {
        timer(g, s, D); const p = g.player;
        for (const m of items) {
          if (m.got) continue;
          if (m.p ? m.p.got : dist2(m.a.pos, p.pos) < 1.1 + p.radius + m.a.radius && Math.abs(m.a.pos[1] - p.pos[1]) < 2.5) {
            m.got = true; s.got++;
            if (m.a) { m.a.stop(); g.sfx(o.sfx || 'pickup', { rate: 1 + s.got * 0.05 }); g.fx('pickup', { pos: m.a.chest }); g.score(20, 'pickup'); if (o.follow) m.a.follow(p); else if (!o.keep) { g.fx('poof', { pos: m.a.chest, scale: 0.6 }); m.a.show(false); m.a.solid = false; } }
            step(g, o, s, o.actors ? m.i : s.got - 1, true);
          } else if (m.a && o.flee && !m.a.goal && dist2(m.a.pos, p.pos) < 7) {
            const v = (o.flee === true ? 3.2 : o.flee) / ease(g) * (s.t > 25 ? 0.6 : 1); let best = null, bs = -1e9;
            for (let k = 0; k < 9; k++) { const y = yawTo(p.pos, m.a.pos) + (k - 4) * 0.5, q = [m.a.pos[0] + Math.sin(y) * 5, m.a.pos[1], m.a.pos[2] + Math.cos(y) * 5]; if (!g.world.walkable(m.a.pos, q, 0.3)) continue; const sc = dist2(q, p.pos) - Math.max(0, dist2(q, m.home) - (o.roam || 18)) + g.rand(); if (sc > bs) { bs = sc; best = q; } }
            if (best) m.a.run(g.world.contain(best, 1), { speed: v, direct: true });
          }
        }
        g.counter(o.count || o.label || 'Collected', s.got, need);
        g.ui.markers = left().slice(0, 5).map(m => ({ target: m.a || m.p.pos, up: 0.7 }));
        if (s.got >= need || (D && s.t > D)) return { score: s.got / need * (D && s.got >= need ? 0.8 + 0.2 * clamp(1.5 - s.t / D) : 1), got: s.got };
      }, bot(s, i, g, t) { const m = (t.m && !t.m.got && t.m) || left()[0]; if (m) nav(g, t, m, m.a || m.p.pos); },
      end() { for (const m of items) { if (m.p && !m.p.got) g.pickups.delete(m.p.id); if (m.a && !m.got) m.a.stop(); } } });
  },

  // Follow or catch a runner. {target, path, speed, catch, lose, r, direct}
  chase: (g, o) => {
    const a = g.actor(o.target), v = o.speed || 5.2, pts = (typeof o.path === 'string' || typeof o.path[0] === 'number' ? [o.path] : o.path).map(q => [...g.where(q).pos]);
    const total = pathLength([a.pos, ...pts]) || 1; let arrived = false, k = 0, ran = 0, live = true;
    const leg = () => { if (!live) return; if (k >= pts.length) { arrived = true; return; } const from = [...a.pos], to = pts[k++]; a.run(to, { speed: v, direct: o.direct }).then(() => { ran += dist2(from, to); leg(); }); };
    a.leader = null; leg();
    return run(g, 'chase', o, { control: 'walk', state: { far: 0, sum: 0, wait: 0 },
      update(s, dt) {
        const p = g.player, d = dist2(a.pos, p.pos), lose = o.lose || 30; g.ui.marker = { target: a, label: a.name }; s.sum += d * dt;
        if (d > lose) { s.far += dt; if (o.fail && s.far > 5 && !g.auto) { g.fail(o.fail); return; } }
        if (a.goal) a.goal.speed = v * (g.quick ? 4 : 1) * (o.catch ? (d > 16 ? 0.55 : k >= pts.length ? 0.65 : d < 5 ? 1.05 : 0.9) / Math.sqrt(ease(g)) : d > lose * 0.8 && !o.fail ? 0.05 : d > 14 ? 0.45 : d > 9 ? 0.8 : d < 4 ? 1.25 : 1);
        g.meter(o.label || (o.catch ? `Catching ${a.name}` : 'Keeping up'), o.catch ? 1 - d / 20 : 1 - d / lose);
        if (o.catch) {
          if (d < 1.4 + a.radius + p.radius) { g.fx('bonk', { pos: a.top }); return { score: arrived ? 0.55 : clamp(1.15 - ran / total * 0.6, 0.6, 1), caught: true }; }
          if (arrived) { if (o.fail && !g.auto) { g.fail(o.fail); return; } if ((s.wait += dt) > 8) return { score: 0.45, caught: false }; }
        } else if (arrived && d < (o.r || 6)) return { score: clamp(1.1 - s.far / 8 - Math.max(0, s.sum / s.t - 10) / 30, 0.5, 1) };
      }, bot(s, i, g, t) { g.botWalk(a, t); i.down.sprint = true; }, end() { live = false; g.ui.marker = null; a.stop(); } }, o.catch ? 'Hold {sprint} to run them down' : 'Stay close. Hold {sprint} to run');
  },

  // Reach a goal unseen. {goal, guards:[{actor|cast, path|at, range, fov, pause, speed, scan}], hide:[[x,z,r]], checkpoints, lives, r, label}
  sneak: (g, o, P) => {
    const p = g.player, gs = (o.guards || []).map((d, i) => { const src = d.path || [d.at ?? d.actor]; const pts = src.map(q => [...g.where(q).pos]); const a = d.actor ? g.actor(d.actor) : g.spawn('watch' + i, d.cast || 'knight', src[0], { held: d.held }); return { ...d, a, pts, k: 0, wait: 0.5, range: (d.range || 9) / Math.sqrt(ease(g)), fov: d.fov || 1.2, own: !d.actor, yaw0: a.yaw, see: 0, ph: i * 2 }; });
    const prev = g.heroOpts || {}; g.possess(p, { ...prev, kit: 'sneak', cam: { ...prev.cam, snap: false } });
    let cp = [...p.pos, p.yaw];
    return run(g, 'sneak', o, { control: 'walk', touch: ['jump'], state: { alert: 0, caught: 0, guards: gs, hide: o.hide || [] },
      update(s, dt) {
        g.ui.marker = { target: o.goal }; let seen = 0; s.hidden = s.hide.some(([x, z, r]) => Math.hypot(p.pos[0] - x, p.pos[2] - z) < r);
        for (const w of gs) {
          const a = w.a;
          if (w.see > 0.3 && s.alert > 0.3) { a.stop(); a.turn(p); }
          else if (w.pts.length > 1) { if (!a.goal && (w.wait -= dt) <= 0) { w.k = (w.k + 1) % w.pts.length; w.wait = w.pause ?? 1.2; a.walk(w.pts[w.k], { speed: w.speed || 1.6 }); } }
          else { a.turn(null); a.yaw = dampAngle(a.yaw, w.yaw0 + Math.sin(s.t * 0.6 + w.ph) * (w.scan ?? 0.7), 3, dt); }
          const d = dist2(a.pos, p.pos), R = w.range * (p.sneak ? 1 : 1.35);
          const vis = !s.hidden && d < R && (Math.abs(wrap(yawTo(a.pos, p.pos) - a.yaw)) < w.fov / 2 || d < 1.6) && g.world.clear(a.eye, p.chest);
          w.see = vis ? 1 : Math.max(0, w.see - dt); if (vis) seen = Math.max(seen, 1.4 - d / R);
        }
        const was = s.alert; s.alert = clamp(s.alert + (seen && !g.auto ? dt * GT.sneakFill * seen * (p.sneak ? 0.8 : 1.5) : -dt * GT.sneakDrain));
        if (was < 0.25 && s.alert >= 0.25) { g.sfx('gasp', { vol: 0.5 }); const w = gs.find(w => w.see === 1); if (w) g.fx('idea', { pos: w.a.top, actor: w.a }); }
        g.meter(s.hidden ? 'Hidden' : o.label || 'Suspicion', s.alert, { danger: true });
        if (o.checkpoints && s.alert === 0) for (const c of o.checkpoints) if (g.near(c, 3)) cp = [...p.pos, p.yaw];
        if (s.alert >= 1) {
          s.alert = 0; s.caught++; g.sfx('whistle'); step(g, o, s, s.caught, false, 'Spotted!');
          if (o.fail && s.caught >= (o.lives || 3)) { g.fail(o.fail); return; }
          g.toast('Spotted! Back you go.'); p.place(cp); blink(g); for (const w of gs) { w.see = 0; w.a.turn(null); }
        }
        if (g.near(o.goal, o.r || 2)) return { score: clamp(1 - s.caught * 0.2, 0.5, 1), caught: s.caught };
      }, bot(s, i, g, t) { g.botWalk(o.goal, t); },
      end() { g.ui.marker = null; p.sneak = false; for (const w of gs) { if (w.own && !o.keep) w.a.remove(); else { w.a.stop(); w.a.turn(null); } } g.heroOpts = prev; P.possess(p, prev); } }, "Keep out of the guards' view");
  },

  // Tug of war against a rival who surges. {dur, pull, label, rival, anim, pose}
  tug: (g, o) => {
    const D = limit(g, o, 3), pull = (o.pull || 0.12) / 0.12 * GT.tugPull / ease(g), rival = g.actor(o.rival), p = g.player, b0 = p?.base, r0 = rival?.base;
    if (o.pose !== false) { if (p) p.base = o.pose || 'tug'; if (rival) rival.base = o.pose || 'tug'; }
    return run(g, 'tug', o, { touch: ['attack'], tap: true, labels: { attack: o.label || 'Pull' }, state: { v: 0.5, surge: 0, next: 2.5, warn: 0, slips: 0, label: o.label || 'Pull!', n: 0 },
      update(s, dt, g, i) {
        timer(g, s, D);
        if ((s.next -= dt) <= 0) { s.next = g.rand.range(2.5, 4); s.warn = 0.6; g.sfx('charge', { vol: 0.4 }); }
        if (s.warn > 0 && (s.warn -= dt) <= 0) { s.surge = 0.9; rival?.anim('shove'); }
        s.surge -= dt;
        s.v -= pull * (s.t > 20 ? 0.6 : 1) * (s.surge > 0 ? GT.tugSurge : 1) * dt;
        if (pressed(i)) { s.v += GT.tugPush; if (s.n++ % 3 === 0) { g.sfx('rope', { vol: 0.5, rate: 0.9 + s.v * 0.4 }); anim(g, p, o.anim); } p?.boing(0.15); o.onStep?.(g, s.n - 1, true); }
        else if (holding(g, i)) s.v += 0.4 * dt;
        s.v = clamp(s.v);
        if (s.v >= 1) return { score: clamp(1.25 - s.t / 25 - s.slips * 0.15, 0.5, 1) };
        if (D && s.t > D) return { score: s.v };
        if (s.v <= 0) { if (o.fail) return { score: 0 }; s.slips++; s.v = 0.35; g.shake(0.3); g.sfx('prompt_miss'); step(g, o, s, s.slips, false, 'Slipping!'); }
      }, bot: tapper, end() { if (p) p.base = b0; if (rival) rival.base = r0; } }, g.opts.autoMash ? 'Hold {attack} to pull' : 'Tap {attack} quickly to pull');
  },

  // Fill a meter by tapping. {count, label, anim, decay, dur, sfx}
  mash: (g, o) => {
    const n = Math.max(3, Math.round((o.count || 14) / ease(g))), D = limit(g, o, 3);
    return run(g, 'mash', o, { touch: ['attack'], tap: true, labels: { attack: o.label || 'Go' }, state: { v: 0, n: 0, label: o.label || 'Go!', kick: 0 },
      update(s, dt, g, i) {
        timer(g, s, D); s.kick = damp(s.kick, 0, 12, dt);
        if (pressed(i)) { s.v += 1 / n; s.kick = 1; if (s.n % 3 === 0) anim(g, g.player, o.anim, { dur: 0.4 }); g.sfx(o.sfx || 'tick', { vol: 0.5, rate: 0.8 + s.v * 0.8 }); g.player?.boing(0.2); o.onStep?.(g, s.n++, true); }
        else if (holding(g, i)) { s.v += dt * GT.autoMashRate; if (Math.floor(s.v * n) > s.n) o.onStep?.(g, s.n++, true); }
        else if (s.n) s.v = Math.max(0, s.v - dt * (o.decay ?? GT.mashDecay));
        if (s.v >= 0.999) { g.shake(0.3); return { score: clamp(1.5 - s.t / (n / 4), 0.5, 1) }; }
        if (D && s.t > D) return { score: s.v };
      }, bot: tapper }, g.opts.autoMash ? 'Hold {attack}' : 'Tap {attack} as fast as you can');
  },

  // Follow or memorise a sequence. {steps:['attack','jump',...], labels, show (watch, then repeat), rounds, limit (sec per step), anims, actor}
  sequence: (g, o) => {
    const NAMES = { attack: 'Hit', jump: 'Hop', heavy: 'Stomp', dodge: 'Duck', special: 'Twirl', grab: 'Grab', use: 'Use' };
    const all = o.steps || ['attack', 'jump', 'attack', 'heavy'], acts = [...new Set(all)], labels = Object.fromEntries(acts.map(a => [a, o.labels?.[a] || NAMES[a] || a]));
    const rounds = o.rounds || 1, cut = r => (rounds > 1 ? all.slice(0, Math.max(2, Math.ceil(all.length * (r + 1) / rounds))) : all);
    const begin = s => Object.assign(s, { steps: cut(s.round), k: 0, show: o.show ? -0.5 : null, lit: -1, wait: 0 });
    const act = a => { g.sfx('note_' + 'abcd'[acts.indexOf(a) % 4]); anim(g, g.actor(o.actor) || g.player, o.anims?.[a] || o.anim, { dur: 0.45 }); };
    return run(g, 'sequence', o, { touch: acts, labels, state: { round: 0, miss: 0, acts, names: labels, label: o.label || '', blind: !!o.show }, init: begin,
      update(s, dt, g, i) {
        if (rounds > 1) g.counter('Round', s.round + 1, rounds);
        if (s.show !== null) {
          s.show += dt / (0.7 * Math.sqrt(ease(g))); const k = Math.floor(s.show); for (const a of acts) i.consume(a);
          if (k >= 0 && k < s.steps.length && k !== s.lit) { s.lit = k; act(s.steps[k]); }
          if (k >= s.steps.length) { s.show = null; s.lit = -1; mark(s, true, 'Your turn!'); }
          return;
        }
        s.wait += dt; const L = o.limit ? o.limit * ease(g) : 0; s.fuse = L ? clamp(1 - s.wait / L) : null;
        const a = acts.find(a => i.consume(a)) || (L && s.wait > L ? '!' : null); if (!a) return;
        s.wait = 0;
        if (a === s.steps[s.k]) { act(a); s.k++; step(g, o, s, s.k - 1, true, ''); }
        else { s.miss++; g.sfx('prompt_miss'); step(g, o, s, s.k, false, 'Oops!'); if (o.fail && s.miss > (o.lives || 5)) return { score: 0 }; if (o.show) { if (s.miss >= 3) s.blind = false; else begin(s); } return; }
        if (s.k >= s.steps.length) { if (++s.round < rounds) { g.sfx('prompt_hit'); begin(s); return; } return { score: clamp(1 - s.miss * 0.12, 0.45, 1), miss: s.miss }; }
      }, bot(s, i, g, t) { if (s.show === null) every(s, t, 0.35, () => i.tap(s.steps[s.k])); } }, o.show ? 'Watch, then repeat' : 'Press the buttons in order');
  },

  // Catch falling things. {n, need, kind | kinds, bad, width, at, yaw, every, speed, height, cam:false}
  catch: (g, o) => {
    const p = g.player, n = g.quick ? 4 : o.n || (typeof o.count === 'number' ? o.count : 12), c = [...g.where(o.at || p).pos], W = o.width || 5, yaw = o.yaw ?? p.yaw, H = o.height || 7;
    const camWas = { ...g.cam.opts }, own = o.cam !== false; if (own) g.cam.shot({ pos: local(c, yaw, 0, 3.2, -(8 + W) * (g.aspect < 1 ? 1.5 : 1)), look: local(c, yaw, 0, 2.6, 0), fov: 55, blend: 0.5, aperture: 0 });
    const kinds = o.kinds || [o.kind || 'apple'], gapT = (o.every || GT.catchEverySec) * Math.sqrt(ease(g)), total = o.bad ? n - Math.floor(n / 4) : n, need = Math.min(o.need || total, total);
    return run(g, 'catch', o, { touch: [], state: { x: 0, vx: 0, lx: 0, got: 0, made: 0, bad: 0, drops: [], next: 0.5 },
      update(s, dt, g, i) {
        s.vx = approach(s.vx, i.mx * GT.catchMoveMps, 60 * dt); s.x = clamp(s.x + s.vx * dt, -W, W); p.pos = local(c, yaw, s.x, 0, 0); p.speed = Math.abs(s.vx);
        if (p.speed > 0.5) { p.yaw = turnTo(p.yaw, yaw - Math.sign(s.vx) * 1.3, 12 * dt); p.moveDir = [Math.sin(p.yaw), 0, Math.cos(p.yaw)]; }
        if (s.made < n && s.t > s.next) {
          const bad = !!o.bad && s.made % 4 === 3, x = s.lx = clamp(s.lx + g.rand.range(-W, W) * 0.9, -W, W), f = s.made / n; s.next = s.t + gapT * lerp(1.1, 0.75, f);
          s.drops.push({ x, y: H, bad, v: (o.speed || GT.catchFallMps) * lerp(0.9, 1.25, f) / Math.sqrt(ease(g)), ground: local(c, yaw, x, 0.05, 0), p: g.addProp('drop' + s.made++, { kind: bad ? o.bad : kinds[s.made % kinds.length], pos: local(c, yaw, x, H, 0), size: [0.5, 0.5, 0.5], look: { pickup: true }, scale: 1.5 }) });
        }
        const top = Math.max(0.8, p.height * 0.75);
        for (const d of s.drops) {
          d.y -= d.v * dt; d.p.pos = local(c, yaw, d.x, d.y, 0); d.p.rot[1] += dt * 4;
          if (d.y < top + 0.3 && Math.abs(d.x - s.x) < 0.9 + p.radius) {
            d.done = true;
            if (d.bad) { s.bad++; g.sfx('bonk'); g.fx('bonk', { pos: p.top }); g.shake(0.3); p.anim('hit'); step(g, o, s, s.got, false, 'Ouch!'); }
            else { s.got++; g.sfx(o.sfx || 'pickup', { rate: 1 + (s.got % 8) * 0.06 }); g.fx('pickup', { pos: d.p.pos }); p.boing(-0.3); g.score(10, 'catch'); step(g, o, s, s.got - 1, true, ''); }
          } else if (d.y < 0) { d.done = true; g.fx('dust', { pos: d.ground, scale: 0.5 }); if (!d.bad) { g.sfx('thud', { vol: 0.4 }); step(g, o, s, s.got, false, 'Missed'); } }
          if (d.done) d.p.remove();
        }
        s.drops = s.drops.filter(d => !d.done);
        g.counter(o.count_label || (typeof o.count === 'string' ? o.count : o.label || 'Caught'), s.got, need);
        if (s.made >= n && !s.drops.length) return { score: (s.got - s.bad * 0.5) / need, got: s.got };
      }, bot(s, i) { const d = s.drops.filter(d => !d.bad).sort((a, b) => a.y - b.y)[0]; if (d) i.mx = clamp((d.x - s.x) * 2.5, -1, 1); },
      end(s) { for (const d of s.drops) d.p.remove(); p.speed = 0; if (own) g.cam.follow({ ...camWas, blend: 0.5 }); } }, o.bad ? 'Catch the good things and dodge the rest' : 'Move left and right to catch them');
  },

  // Win someone over. {rounds:[{ask, prompt, options:[{line, text, good, pts, reply, anim}]}], need, who, limit, label, cam:false, stopEarly}
  persuade: async (g, o) => {
    open(g, o); const R = o.rounds || [], need = o.need || R.length || 1, who = g.actor(o.who), cam = (o.cam ?? true) && !g.quick; let good = 0;
    const show = () => g.meter(o.label || (who ? `Winning over ${who.name}` : 'Won over'), good / need), camWas = { ...g.cam.opts };
    for (const [k, r] of R.entries()) {
      show();
      if (r.ask) { const a = g.speaker(g.lineDef(r.ask)); if (cam && a) g.cam.frame(a, 'medium', { from: a === g.player ? who : g.player, dur: 3 }); await g.say(r.ask); }
      else if (cam && who) g.cam.frame(who, 'medium', { from: g.player });
      const val = x => x.pts ?? (x.good ? 1 : 0); let best = 0; r.options.forEach((x, i) => { if (val(x) > val(r.options[best])) best = i; });
      const order = r.options.map((x, i) => i); if (o.shuffle !== false) order.push(...order.splice(0, Math.floor(g.rand() * order.length)));
      const pick = r.options[await g.choose(order.map(i => ({ line: r.options[i].line, text: r.options[i].text, value: i })), { prompt: r.prompt || o.prompt, auto: order.indexOf(best), limit: o.limit ? o.limit * ease(g) : 0, timeout: order.length - 1 })];
      const v = val(pick); good = Math.max(0, good + v); show();
      anim(g, g.player, pick.anim); g.sfx(v > 0 ? 'prompt_hit' : 'prompt_miss');
      if (who) { who.emote(v > 0 ? 'smile' : 'angry'); who.anim(v > 0 ? 'nod' : 'shake_head'); g.fx(v > 0 ? 'sparkle' : 'anger', { pos: who.top, actor: who }); if (cam && pick.reply) g.cam.frame(who, 'close', { from: g.player, dur: 3 }); }
      if (pick.reply) await g.say(pick.reply);
      await o.onStep?.(g, k, v > 0);
      if (o.stopEarly && good >= need) break;
    }
    who?.emote('neutral');
    if (cam && !g.cine && g.player) g.cam.follow({ ...camWas, blend: 0.5 });
    return done(g, o, good / need, { good });
  },

  // Break props. {props, need, dur, label}
  smash: (g, o, P) => {
    const ps = o.props.map(p => (typeof p === 'string' ? g.prop(p) : p)); ps.forEach(p => { p.breakable = true; });
    if (!P.K?.moves) g.kit('fight');
    const need = Math.min(o.need || ps.length, ps.length), D = limit(g, o);
    return run(g, 'smash', o, { control: 'walk', touch: ['attack', 'heavy', 'jump'], labels: { attack: o.label || 'Smash' }, state: { got: 0 },
      update(s) {
        timer(g, s, D); const n = ps.filter(p => p.broken).length; while (s.got < n) { s.got++; step(g, o, s, s.got - 1, true, 'Smash!'); }
        g.counter(o.count || 'Smashed', s.got, need); g.ui.markers = ps.filter(p => !p.broken).slice(0, 6).map(p => ({ target: p }));
        if (s.got >= need || (D && s.t > D)) return { score: s.got / need, got: s.got };
      }, bot(s, i, g, t) {
        const p = g.player, q = ps.filter(p => !p.broken).sort((a, b) => dist2(a.pos, p.pos) - dist2(b.pos, p.pos))[0]; if (!q) return;
        if (t.q !== q) { t.q = q; t.w = 0; } t.w += g.rdt;
        if (dist2(q.pos, p.pos) > 1.2 + p.radius + Math.max(q.size[0], q.size[2]) / 2) { nav(g, t, q, q); if (t.w > 15) q.destroy(); }
        else { p.yaw = yawTo(p.pos, q.pos); every(s, t, 0.3, () => i.tap('attack')); if ((t.h = (t.h || 0) + g.rdt) > 3) { t.h = 0; q.destroy(); } }
      } }, 'Press {attack} to smash');
  },

  // Run for the exit with danger behind. {goal, path, chaser | chasers, speed, head, gait, dur, r, label}
  escape: (g, o) => {
    const p = g.player, cs = [...(o.chasers || []), ...(o.chaser ? [o.chaser] : [])].map(c => g.actor(c)).filter(Boolean), D = limit(g, o, 6);
    const route = [...(o.path || []), o.goal], v = (o.speed || 5) / Math.sqrt(ease(g)), homes = cs.map(c => [...c.pos]), start = [...p.pos, p.yaw]; let k = 0;
    for (const c of cs) { c.leader = null; c.solid = false; }
    return run(g, 'escape', o, { control: 'walk', state: { re: 0, tries: 0, hb: 0 },
      update(s, dt) {
        timer(g, s, D); while (k < route.length - 1 && g.near(route[k], 4)) k++;
        g.ui.marker = { target: route[k] }; let dmin = 1e9, caught = false; s.re -= dt;
        for (const c of cs) {
          const d = dist2(c.pos, p.pos) - c.radius - p.radius; dmin = Math.min(dmin, d);
          if (s.t > (o.head ?? 1) && (s.re <= 0 || !c.goal)) c.run([...p.pos], { speed: v * (d > 16 ? 1.5 : d > 10 ? 1.15 : 1) * (g.auto ? 0.8 : 1) * Math.max(0.7, 1 - s.tries * 0.1), gait: o.gait });
          if (d < 0.35 && s.t > 1.5) caught = true;
        }
        if (s.re <= 0) s.re = 0.35;
        if (cs.length) { g.meter(o.label || 'Danger', 1 - dmin / 14, { danger: true }); if (dmin < 4 && (s.hb -= dt) <= 0) { s.hb = 0.7; g.sfx('heartbeat', { vol: 0.6 }); } }
        else if (D) g.meter(o.label || 'Time', 1 - s.t / D);
        if (g.near(o.goal, o.r || 2.5)) return { score: clamp(1 - s.tries * 0.25, 0.5, 1) };
        if ((caught || (D && s.t > D)) && !g.auto) {
          if (o.fail) { g.fail(o.fail); return; }
          s.tries++; step(g, o, s, s.tries, false, 'Caught!'); g.sfx('prompt_miss'); g.toast(caught ? 'Caught! Try again.' : 'Too slow! Try again.');
          p.place(start); cs.forEach((c, i) => c.place(homes[i])); k = 0; s.t = 0; blink(g);
        }
      }, bot(s, i, g, t) { nav(g, t, k, route[k]); i.down.sprint = true; }, end() { g.ui.marker = null; for (const c of cs) { c.stop(); c.solid = true; if (o.gait) c.base = 'idle'; } } }, 'Run! Hold {sprint}');
  },

  // Hold a point against waves. {at, dur, foes, hp (toughness multiplier), r, max, every, allies, kit, music, label}
  defend: async (g, o, P) => {
    let hp = 1, wave = 0, gapT = 1.5; const at = [...g.where(o.at).pos], D = g.dur(o.dur || 30, 2), R = o.r || 4, max = o.max || 5;
    const src = o.foes?.length ? o.foes : [{ type: 'pirate' }];
    const more = enc => {
      const f = src[wave % src.length], many = Array.isArray(f.at) && (Array.isArray(f.at[0]) || typeof f.at[0] === 'string'), an = wave * 2.4;
      const pos = many ? f.at[wave % f.at.length] : f.at || g.world.spot([at[0] + Math.sin(an) * 14, at[1], at[2] + Math.cos(an) * 14], 0.6);
      const e = enc.spawn({ ...f, n: 1, id: undefined, at: pos }); if (wave++ % 3 !== 2) e.f.raid = { at, r: R * 0.5 }; g.fx('smoke_puff', { pos: e.chest });
    };
    g.ui.markers = [{ target: at, label: o.postLabel || 'Defend' }];
    await P.brawl({ text: o.text, music: o.music, foes: [], allies: o.allies, survive: o.dur || 30, kit: o.kit, until: (g, enc) => enc.lost, update: (g, enc, dt) => {
      if (!enc.begun) { enc.begun = true; enc.zone = { at, r: R }; if (o.hint) g.hint(o.hint, 5); for (let i = 0; i < Math.min(max, 3); i++) more(enc); }
      const foes = P.enemies; if ((gapT -= dt) <= 0 && foes.length < max && !g.quick) { gapT = (o.every || 2.4) * ease(g); more(enc); }
      const under = foes.filter(f => dist2(f.pos, at) < R).length;
      hp = Math.max(0, hp - under * dt * GT.defendDrain / (o.hp > 5 ? o.hp / 100 : o.hp || 1) / ease(g));
      g.meter(o.label || 'Holding', hp, { danger: under > 0 }); g.ui.timer = { left: Math.max(0, D - enc.t), label: 'Hold on' };
      o.onTick?.(g, { t: enc.t, hp, under }, dt);
      if (hp <= 0 && !enc.lost) { if (o.fail) g.fail(o.fail); else { enc.lost = true; o.onStep?.(g, 0, false); } }
    } });
    return done(g, o, o.fail ? hp : Math.max(hp, 0.4), { hp });
  },

  // Keep several stations going. {spots:[{at, label, anim, r}], dur, rate, label, anim, missFx, missSfx}
  juggle: (g, o) => {
    const N = o.spots.length, sp = o.spots.map((s, i) => ({ ...s, i, v: 0.45 - 0.4 * i / Math.max(1, N), rate: (o.rate || 0.12) / 0.12 * GT.juggleRate * (0.85 + 0.3 * ((i * 0.618) % 1)) / ease(g) * (g.quick ? 3 : 1) * clamp(3.2 / N, 0.6, 1.3) })), D = g.dur(o.dur || 30, 4);
    return run(g, 'juggle', o, { control: 'walk', touch: ['use', 'jump'], state: { fixed: 0, missed: 0, spots: sp },
      update(s, dt, g, i) {
        let near = null; timer(g, s, D);
        for (const m of sp) {
          m.v += dt * m.rate * lerp(0.85, 1.25, s.t / D);
          if (m.v >= 0.75 && !m.warned) { m.warned = true; g.sfx('tick', { vol: 0.6, rate: 1.4 }); }
          if (m.v >= 1) { m.v = 0.1; m.warned = false; s.missed++; g.sfx(o.missSfx || 'crash', { at: m.at, vol: 0.6 }); g.fx(o.missFx || 'smoke_puff', { at: m.at }); step(g, o, s, m.i, false, 'Too late!'); }
          if (m.v > 0.3 && g.near(m.at, m.r || 2.3) && (!near || m.v > near.v)) near = m;
        }
        g.ui.markers = sp.filter(m => m.v > 0.5).map(m => ({ target: m.at, label: m.label }));
        g.ui.prompt = near ? { action: 'use', label: near.label || 'Fix' } : null;
        if (near && (i.consume('use') || i.consume('attack'))) { near.v = 0; near.warned = false; s.fixed++; g.player.turn(near.at); g.player.anim(near.anim || o.anim || 'use', { dur: 0.5 }); g.sfx(o.sfx || 'prompt_hit'); g.fx('sparkle', { at: near.at }); g.score(15, 'fix'); step(g, o, s, near.i, true, ''); }
        g.counter(o.count || o.label || 'Handled', s.fixed);
        if (s.t >= D) return { score: s.fixed + s.missed ? s.fixed / (s.fixed + s.missed * 1.5) : 1, fixed: s.fixed };
      }, bot(s, i, g, t) { const m = t.m && t.m.v > 0.3 ? t.m : [...sp].sort((a, b) => b.v - a.v)[0]; if (m.v < 0.35 && t.m !== m) return; if (g.near(m.at, 1.8)) { i.tap('use'); t.m = null; } else nav(g, t, m, m.at); } }, 'Hurry between tasks before they boil over');
  },
};

// Even spacing along a spline.
export function track(pts) {
  const N = Math.max(20, Math.ceil(pathLength(pts) / 1.5)), S = [spline(pts, 0)], L = [0];
  for (let i = 1; i <= N; i++) { S.push(spline(pts, i / N)); L.push(L[i - 1] + dist(S[i - 1], S[i])); }
  const len = L[N] || 1;
  const at = d => { d = clamp(d, 0, len); let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] < d) lo = m; else hi = m; } return mix3(S[lo], S[hi], (d - L[lo]) / ((L[hi] - L[lo]) || 1)); };
  return { len, at, yaw: d => { const c = clamp(d, 0, Math.max(0, len - 3)); return yawTo(at(c - 1), at(c + 3)); } };
}

// How far ahead a course can be furnished before it doubles back over itself.
export function reachOf(tr, gap) {
  let best = Infinity;
  for (let a = 0; a < tr.len; a += 6) for (let b = a + gap * 4; b < Math.min(tr.len, a + best); b += 6) if (dist(tr.at(a), tr.at(b)) < gap) { best = b - a; break; }
  return best * 0.8;
}

function course(g, kind, o) {
  const fly = kind === 'fly', w0 = o.vehicle ? g.where(o.vehicle) : null, body = w0 ? w0.prop || w0.actor : g.player, isA = !!body.uid;
  const pts = (o.path || [0, 1, 2, 3].map(k => local(body.pos, body.yaw, Math.sin(k * 1.3) * 12, fly ? 10 + k * 2 : 0, k * 70))).map(q => [...g.where(q).pos]);
  const tr = track(pts), L = tr.len, speed = o.speed || (fly ? 24 : kind === 'ride' ? 15 : 13), W = o.width || (fly ? 8 : 5), VH = o.vheight || 4;
  const was = { mode: body.mode, base: body.base, ctrl: body.ctrl };
  if (isA) { body.stop(); body.leader = null; body.mode = 'fixed'; body.ctrl = () => true; body.base = o.anim || (fly ? 'fly' : kind === 'ride' && body.body !== 'quad' ? 'ride_gallop' : 'run'); }
  const n = o.gates ?? clamp(Math.round(L / (speed * 1.6)), 5, 24), nObs = o.obstacles === false ? 0 : typeof o.obstacles === 'number' ? o.obstacles : Math.round(n * 0.7);
  const hopOk = kind === 'ride' && o.hop !== false;
  const marks = o.layout ? o.layout.map(m => ({ y: 0, x: 0, ...m })) : [];
  if (!o.layout) {
    let x = 0;
    for (let i = 0; i < n; i++) { x = clamp(x + g.rand.range(-0.75, 0.75) * W, -W * 0.8, W * 0.8); marks.push({ u: 0.08 + 0.86 * i / Math.max(1, n - 1), x, y: fly ? g.rand.range(-VH * 0.7, VH * 0.7) : 0, bad: false }); }
    for (let i = 0; i < nObs && n > 1; i++) { const k = Math.min(n - 2, Math.floor((i + 0.5) / nObs * (n - 1))), a = marks[k], b = marks[k + 1]; marks.push({ u: lerp(a.u, b.u, 0.6), x: clamp((a.x + b.x) / 2 + g.rand.range(-0.6, 0.6), -W, W), y: fly ? (a.y + b.y) / 2 : 0, bad: true, low: hopOk && i % 2 === 0 }); }
    if (o.coins !== false) for (let i = 0; i < n - 1; i += 2) for (let j = 1; j <= 3; j++) marks.push({ u: marks[i].u + (j * 2.5) / L, x: marks[i].x, y: marks[i].y, coin: true });
  }
  const floor = q => { if (fly || kind === 'steer' || o.ground === false) return q[1]; const gr = g.world.ground(q[0], q[1] + 2, q[2]); return gr && Math.abs(gr.y - q[1]) < 4 ? gr.y : q[1]; };
  marks.forEach((m, i) => { m.i = i; m.d = m.u * L; m.yaw = tr.yaw(m.d); m.pos = local(tr.at(m.d), m.yaw, m.x, m.y, 0); m.pos[1] = floor(m.pos); });
  marks.sort((a, b) => a.d - b.d);
  const total = marks.filter(m => !m.bad && !m.coin).length, camWas = { ...g.cam.opts };
  const size = isA ? body.height : Math.max(body.size?.[1] || 2, 2), cd = o.camDist || (kind === 'steer' ? clamp(size * 2 + 6, 9, 26) : fly ? clamp(size * 2.2, 8, 20) : 7.5), chh = o.camHeight || cd * (fly ? 0.3 : 0.42);
  let camYaw = tr.yaw(0);
  const place = (s, dt) => {
    const c = tr.at(s.d), y = tr.yaw(s.d); s.yaw = dt ? dampAngle(s.yaw, y, 6, dt) : y;
    const q = local(c, y, s.x, s.y, 0); s.gy = floor(q); q[1] = s.gy + s.hop;
    body.pos = q; const face = s.yaw - s.vx * 0.03;
    if (isA) { body.yaw = face; body.roll = damp(body.roll, s.vx * (fly ? 0.06 : 0.025), 6, dt || 1); body.speed = s.v; body.moveDir = [Math.sin(face), 0, Math.cos(face)]; if (fly) body.pitch = damp(body.pitch, -s.vy * 0.04, 5, dt || 1); }
    else { body.rot[1] = body.yaw = face; body.rot[2] = damp(body.rot[2], s.vx * 0.02, 5, dt || 1); }
  };
  return run(g, kind, o, { touch: ['jump'], labels: { jump: o.label || (hopOk ? 'Jump' : 'Boost') },
    state: { d: 0, u: 0, x: 0, y: 0, vx: 0, vy: 0, v: speed * 0.4, hop: 0, hv: 0, got: 0, hits: 0, coins: 0, marks, total, boost: 0, cool: 0, slow: 0, W, body, streak: 0, course: kind,
      theme: o.theme, reach: reachOf(tr, W * 2 + 6), gate: o.gate || 'ring', obstacle: o.obstacle || (kind === 'steer' ? 'barrel' : fly ? 'balloons' : 'crate'), lowKind: o.lowObstacle || 'log' },
    init(s) {
      place(s, 0);
      if (o.cam !== false) g.cam.drive((c, dt, rdt) => {
        camYaw = rdt ? dampAngle(camYaw, s.yaw, 4, rdt) : s.yaw; const ctr = local(tr.at(s.d), camYaw, s.x * 0.6, fly ? s.y * 0.7 : 0, 0); if (!fly) ctr[1] = s.gy;
        c.pos = local(ctr, camYaw, 0, chh, -cd); c.look = local(ctr, camYaw, s.x * 0.2, fly ? 0.5 : 1.8, 10); c.fov = damp(c.fov, 60 + (s.boost > 0 ? 10 : 0), 4, rdt || 1);
      }, { blend: 0.4 });
    },
    update(s, dt, g, i) {
      s.cool -= dt; s.boost -= dt; s.slow -= dt;
      if (pressed(i, 'jump')) { if (hopOk) { if (s.hop <= 0) { s.hv = 8; s.hop = 0.01; g.sfx('jump'); } } else if (s.cool <= 0) { s.boost = GT.boostSec; s.cool = GT.boostCoolSec; g.sfx('whoosh_heavy'); } }
      if (s.hop > 0) { s.hv -= 22 * dt; s.hop = Math.max(0, s.hop + s.hv * dt); }
      const want = speed * (fly ? 1 : 1 + clamp(i.my, -1, 1) * 0.15) * (s.boost > 0 ? GT.boostMul : 1) * (s.slow > 0 ? GT.hitSlowMul : 1);
      s.v = approach(s.v, want, speed * (s.slow > 0 ? 4 : 0.9) * dt);
      s.d = Math.min(L, s.d + s.v * dt * (g.quick ? 3 : 1)); s.u = s.d / L;
      s.vx = damp(s.vx, i.mx * Math.max(6, W * GT.courseSteer), GT.courseGripK, dt); s.x += s.vx * dt; if (Math.abs(s.x) > W) { s.x = clamp(s.x, -W, W); s.vx = 0; }
      if (fly) { s.vy = damp(s.vy, i.my * 7, 6, dt); s.y = clamp(s.y + s.vy * dt, -VH, VH); }
      g.grade({ speed: s.boost > 0 ? 0.6 : 0.15 });
      place(s, dt);
      for (const m of marks) {
        if (m.done) continue; if (m.d > s.d) break; m.done = true;
        const half = (m.r || GT.gateHalfM) * (m.bad ? 0.7 / ease(g) : ease(g)) * (fly ? 1.4 : 1);
        const hit = (g.quick && !m.bad) || (Math.abs(m.x - s.x) < half + 0.3 && (!fly || Math.abs(m.y - s.y) < half + 0.5) && !(m.bad && m.low && s.hop > 0.5) && !(g.quick && m.bad));
        if (m.coin) { if (hit) { s.coins++; m.took = true; g.stats.coins++; g.score(5, 'coin'); g.sfx('coin', { vol: 0.35, rate: 1 + (s.coins % 6) * 0.06 }); } continue; }
        const up = [m.pos[0], m.pos[1] + 1.2, m.pos[2]];
        if (m.bad) { if (hit) { m.took = true; s.hits++; s.slow = 0.8; s.streak = 0; s.boost = 0; g.shake(0.55); g.fx(kind === 'steer' ? 'splinters' : 'hit_heavy', { pos: up, scale: 1.5 }); g.sfx(o.hitSfx || 'crash'); step(g, o, s, m.i, false, 'Crash!'); } }
        else if (hit) { m.took = true; s.got++; s.streak++; g.score(20, 'gate'); g.fx('sparkle', { pos: up, scale: 1.5 }); g.sfx('chime', { vol: 0.6, rate: 1 + Math.min(8, s.streak) * 0.04 }); if (s.streak % 4 === 0) { s.boost = GT.boostSec; g.sfx('whoosh_heavy', { vol: 0.6 }); } step(g, o, s, m.i, true, s.streak > 2 ? `${s.streak} in a row!` : ''); }
        else { s.streak = 0; mark(s, false, 'Missed'); }
      }
      g.counter(o.count || 'Gates', s.got, total);
      if (s.d >= L) { const r = clamp((total ? s.got / total : 1) - s.hits * 0.04); return { score: o.fail ? r : Math.max(0.4, r), hits: s.hits, got: s.got }; }
    },
    bot(s, i) {
      const m = marks.find(m => !m.done && !m.coin); if (!m) return; let tx = m.x;
      if (m.bad) { if (m.low && hopOk) { if (m.d - s.d < s.v * 0.3 && s.hop <= 0) i.tap('jump'); tx = marks.find(q => !q.done && !q.bad && !q.coin)?.x ?? s.x; } else tx = m.x + (m.x > 0 ? -3.4 : 3.4) * (fly ? 1.3 : 1); }
      i.mx = clamp((tx - s.x) * 0.8 - s.vx * 0.05, -1, 1); if (fly) i.my = clamp((m.y - s.y) * 0.8, -1, 1);
    },
    end() {
      g.grade({ speed: 0 });
      if (isA) { Object.assign(body, { mode: was.mode, ctrl: was.ctrl, base: was.base, speed: 0, roll: 0, pitch: 0, vel: [0, 0, 0] }); }
      else { body.rot[2] = 0; body.sync(); }
      if (o.cam !== false) g.cam.follow({ ...camWas, blend: 0.6 });
    } }, hopOk ? 'Steer with {move} and jump with {jump}' : 'Steer with {move} and boost with {jump}');
}
