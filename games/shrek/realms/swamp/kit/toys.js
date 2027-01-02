// Tactile toys shared by every realm. Each resolves to { q } in 0..1, works with keys, mouse, pad and touch,
// has a winning autopilot and cannot dead-end. Words stay in the docked edges.
import { FEEL } from './tune.js';
import { clamp, follow, toward } from '../../../engine/math.js';
import { dock, project } from '../../../engine/layout.js';
import { stretch, talkLeft } from './flow.js';

const ease = g => FEEL.ease[g.level] ?? 1;
const award = (g, q, base = 200) => { q = clamp(q); g.score(Math.round(base * (0.5 + q))); if (q > 0.85) g.stats.perfect++; return { q }; };
const tick = (s, k, every) => { const n = Math.floor(s.t / every); if (s[k] === n) return false; s[k] = n; return true; };
const label = (g, s) => String(s || '').replace(/\{(\w+)\}/g, (_, a) => `[${g.input.label(a)}]`);
const INK = '#2e1c0c', CREAM = '#fff3d6', GOLD = '#f6c945', LEAF = '#a8d04a', RED = '#e8603c', PLATE = 'rgba(38,26,14,0.78)';

function hud(c, w, h, s, g, bars = []) {
  const D = dock(c, w, h, g);
  if (s.text) D.text('top', label(g, s.text));
  for (const b of [...bars].reverse()) D.bar('bottom', b.label, b.v, b);
  return D;
}
function disc(c, x, y, r, fill, stroke = INK, lw = 3) { c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } }
function star(c, x, y, r, fill, n = 5) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, k = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); }
function heart(c, x, y, r, fill) { c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.4, x, y - r * 0.4); c.bezierCurveTo(x + r * 0.6, y - r * 1.4, x + r * 1.6, y - r * 0.2, x, y + r); c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); }
function arrow(c, x, y, r, a, fill) { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(r, 0); c.lineTo(0, -r * 0.8); c.lineTo(0, -r * 0.35); c.lineTo(-r, -r * 0.35); c.lineTo(-r, r * 0.35); c.lineTo(0, r * 0.35); c.lineTo(0, r * 0.8); c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke(); c.restore(); }
function plate(c, b, r = 12) { c.fillStyle = PLATE; c.beginPath(); c.roundRect ? c.roundRect(b.x, b.y, b.w, b.h, r) : c.rect(b.x, b.y, b.w, b.h); c.fill(); }
const X = (v, w) => (v * 0.5 + 0.5) * w, Y = (v, h) => (0.5 - v * 0.5) * h;

// What the hero's body does during each toy unless the scene says otherwise (`body: false` or a clip).
const BODY = { scrub: 'scrub', crank: 'stir', cook: 'cook', pluck: 'work', hush: 'shiver', pour: 'pull', echo: 'sing', creep: 'sneak' };
// How much longer a toy should run to carry the conversation over it.
const fit = (g, o, sec, max) => (o.fit === false ? 1 : stretch(g, sec, max));
// Advance progress by `gain`, easing off a little so the toy lasts about as long as the talk over it, up to `max` seconds.
const gain = (g, o, s, k, every, max = Infinity) => { const left = o.fit === false ? 0 : Math.min(talkLeft(g), max - s.t), v = s.p + (left > 0 ? Math.min(k, Math.max(k / FEEL.stretchMax, (1 - s.p) * every / left)) : k); return v > 0.999 ? 1 : v; };
// Wraps g.minigame: quick mode, onUpdate, shared feedback, and a body that acts it out.
function toy(g, kind, o, def) {
  const upd = def.update, a = o.actor ? g.actor(o.actor) : g.player, pose = o.body ?? BODY[kind];
  let was = null;
  if (FEEL.on.bodyToys && a && pose && a.stance === 'idle' && !a.mount) { was = a.stance; a.pose(pose); }
  return g.minigame({ kind, ...def, state: { text: o.text ?? def.text ?? '', p: 0, misses: 0, ...def.state },
    end(s, g) { def.end?.(s, g); if (was && a.stance === pose) a.stance = was; if (a && o.reach) a.reach = {}; },
    update(s, dt, g, i) {
      let r = upd(s, dt, g, i);
      if (!r && g.quick && s.t > FEEL.quickSec) r = award(g, 1);
      o.onUpdate?.(s, g, dt);
      return r;
    } });
}
// Compact gauge used when the action itself is shown in the world.
const slim = (c, w, h, s, g, o, v = s.p) => hud(c, w, h, s, g, [{ label: o.label || '', v }]);

// ------------------------------------------------------------------ scrub
// Rub back and forth: brushing teeth, painting, polishing, shaking someone awake.
export function scrub(g, o = {}) {
  const need = (o.strokes || 12) * ease(g) * fit(g, o, (o.strokes || 12) / 4, FEEL.mashMaxSec);
  return toy(g, 'scrub', o, { buttons: ['use'], labels: { use: o.button || 'Scrub' }, text: 'Scrub left and right with {move}, or tap {use}',
    state: { cursor: { x: 0, y: 0 }, dir: 0, x: 0, last: 0, n: 0, kick: 0 },
    update(s, dt, g, i) {
      let v = i.x;
      if (Math.abs(i.x) < 0.2 && Math.abs(i.cx - s.last) > 0.004) v = clamp((i.cx - s.last) * 30, -1, 1);
      s.last = i.cx;
      const d = v > 0.4 ? 1 : v < -0.4 ? -1 : 0;
      let hit = false;
      if (d && d !== s.dir) { s.dir = d; hit = true; }
      if (i.take('use') || i.take('jump')) { s.dir = -(s.dir || 1); hit = true; }
      if (hit) { s.n++; s.kick = 1; s.p = gain(g, o, s, 1 / need, 0.3, FEEL.mashMaxSec); g.sound(o.sound || 'scrub', { rate: 0.9 + (s.n % 4) * 0.08, vol: 0.7 }); o.onStroke?.(g, s.n, s); }
      s.x = follow(s.x, s.dir, 18, dt); s.kick = Math.max(0, s.kick - dt * 4);
      if (o.reach && g.player) { const q = g.pos(o.reach), y = g.player.yaw, w = (o.span || 0.18) * s.x; g.player.reach = { handR: [q[0] - Math.cos(y) * w, q[1], q[2] + Math.sin(y) * w] }; }
      if (s.p >= 1) { g.sound('prompt_hit'); return award(g, 1.3 - s.t / (need * 0.6)); }
    },
    bot(s, i) { i.x = Math.floor(s.t * 6) % 2 ? 1 : -1; },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, s, g, [{ label: o.label || '', v: s.p }]);
      if (o.world) return;
      const b = D.slot('bottom', 220, 54); plate(c, b);
      arrow(c, b.cx - 70, b.cy, 16, Math.PI, s.dir >= 0 ? GOLD : '#7a6448'); arrow(c, b.cx + 70, b.cy, 16, 0, s.dir <= 0 ? GOLD : '#7a6448');
      disc(c, b.cx + s.x * 30, b.cy, 14 + s.kick * 4, o.color || CREAM);
    } });
}

// ------------------------------------------------------------------ crank
// Wind a crank, stir a pot, twist a balloon: circle the stick or tap.
export function crank(g, o = {}) {
  const turns = (o.turns || 4) * ease(g) * fit(g, o, (o.turns || 4) * 1.3, FEEL.mashMaxSec);
  return toy(g, 'crank', o, { buttons: ['use'], labels: { use: o.button || 'Turn' }, text: 'Circle with {move} or tap {use}',
    state: { a: 0, shown: 0, prev: null, q4: 0 },
    update(s, dt, g, i) {
      const m = Math.hypot(i.x, i.y);
      if (m > 0.5) { const a = Math.atan2(i.y, i.x); if (s.prev !== null) { let d = a - s.prev; d -= Math.PI * 2 * Math.round(d / (Math.PI * 2)); s.a += Math.min(1.8, Math.abs(d)); } s.prev = a; }
      if (i.take('use') || i.take('jump')) s.a += 1.1;
      if (i.assist && i.held.use) s.a += dt * 4;
      s.shown = follow(s.shown, s.a, 12, dt); s.p = gain(g, o, s, (s.a - (s.was || 0)) / (turns * Math.PI * 2), dt, FEEL.mashMaxSec); s.was = s.a;
      const q = Math.floor(s.a / (Math.PI / 2)); if (q !== s.q4) { s.q4 = q; g.sound(o.sound || 'crank', { vol: 0.5, rate: 0.9 + s.p * 0.4 }); o.onTurn?.(g, q, s); }
      if (s.p >= 1) { g.sound('prompt_hit'); return award(g, 1.3 - s.t / (turns * 2.5)); }
    },
    bot(s, i) { i.x = Math.cos(s.t * 12); i.y = Math.sin(s.t * 12); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, s, g, [{ label: o.label || '', v: s.p }]); if (o.world) return; const b = D.slot('bottom', 90, 84);
      disc(c, b.cx, b.cy, 36, PLATE, CREAM, 3);
      c.strokeStyle = LEAF; c.lineWidth = 6; c.beginPath(); c.arc(b.cx, b.cy, 36, -Math.PI / 2, -Math.PI / 2 + s.p * Math.PI * 2); c.stroke();
      const x = b.cx + Math.cos(s.shown) * 24, y = b.cy + Math.sin(s.shown) * 24;
      c.strokeStyle = CREAM; c.lineWidth = 5; c.beginPath(); c.moveTo(b.cx, b.cy); c.lineTo(x, y); c.stroke(); disc(c, x, y, 9, GOLD); disc(c, b.cx, b.cy, 6, CREAM);
    } });
}

// ------------------------------------------------------------------ trace
// Guide the cursor through points in order: constellations, painting a face, following a melody.
// points: [[x, y]] in -1..1, or world: [[x,y,z]] projected each frame.
export function trace(g, o = {}) {
  const pts = o.points || [[-0.4, -0.2], [-0.15, 0.25], [0.1, 0], [0.35, 0.3]];
  const R = (o.radius || FEEL.traceRadius) / ease(g);
  const screen = (k) => {
    if (!o.world) { const sq = g.aspect < 1 ? 1.5 : 1; return [clamp(pts[k][0] * sq, -0.85, 0.85), pts[k][1] * (g.aspect < 1 ? 0.8 : 1)]; }
    const [x, y] = project(g, o.world[k], 2000 * g.aspect, 2000); return [clamp(x / (1000 * g.aspect) - 1, -0.9, 0.9), clamp(1 - y / 1000, -0.85, 0.85)];
  };
  const n = o.world ? o.world.length : pts.length;
  return toy(g, 'trace', o, { buttons: ['use'], labels: { use: o.button || 'Next' }, text: 'Follow the glowing points',
    state: { cursor: { x: 0, y: 0 }, k: 0, dwell: 0, pts: [], idle: 0 },
    update(s, dt, g, i) {
      s.pts = Array.from({ length: n }, (_, k) => screen(k));
      const t = s.pts[s.k]; s.cursor.x = i.cx; s.cursor.y = i.cy;
      const d = Math.hypot((i.cx - t[0]) * g.aspect, i.cy - t[1]);
      s.idle += dt;
      let got = false;
      if (d < R * (i.assist ? 1.3 : 1) + Math.min(0.15, s.idle * 0.02)) { s.dwell += dt; if (s.dwell > FEEL.traceDwellSec * 0.5) got = true; } else s.dwell = 0;
      if ((i.take('use') || i.take('jump')) && s.idle > (o.tapAfter ?? 2.5)) got = true;
      if (o.painted && o.reach && g.player && o.world[s.k]) g.player.reach = { handR: o.world[s.k] };
      if (got) { g.sound(o.sound || 'chime', { rate: 0.8 + s.k * 0.1, vol: 0.7 }); o.onPoint?.(g, s.k, s); s.k++; s.dwell = 0; s.idle = 0; s.p = s.k / n; }
      if (s.k >= n) { g.sound('prompt_hit'); return award(g, 1.4 - s.t / (n * 2.2)); }
    },
    bot(s, i) { if (!s.pts.length || s.k >= n) return; const t = s.pts[s.k]; i.cx = toward(i.cx, t[0], 0.06); i.cy = toward(i.cy, t[1], 0.06); },
    draw(c, w, h, s, g) {
      hud(c, w, h, s, g, o.label ? [{ label: o.label, v: s.p }] : []);
      const r = Math.max(9, Math.min(w, h) * 0.022), col = o.color || GOLD;
      c.lineCap = 'round';
      for (const [upto, style, lw, dash] of o.painted ? [] : [[n, 'rgba(255,243,214,0.35)', 2, [6, 8]], [s.k, col, 5, []]]) {
        if (upto < 2) continue; c.setLineDash(dash); c.strokeStyle = style; c.lineWidth = lw; c.beginPath();
        for (let k = 0; k < upto && k < s.pts.length; k++) c.lineTo(X(s.pts[k][0], w), Y(s.pts[k][1], h)); c.stroke();
      }
      c.setLineDash([]);
      s.pts.forEach(([x, y], k) => {
        const px = X(x, w), py = Y(y, h);
        if (k < s.k) { if (!o.painted) star(c, px, py, r, col); }
        else if (k === s.k) { const pu = 1 + Math.sin(s.t * 7) * 0.2; disc(c, px, py, r * 2.2 * pu, 'rgba(255,230,150,0.25)', col, 3); star(c, px, py, r * 1.3, CREAM); }
        else disc(c, px, py, r * 0.5, 'rgba(255,243,214,0.6)', INK, 2);
      });
      disc(c, X(s.cursor.x, w), Y(s.cursor.y, h), r * 1.1, null, INK, 6); disc(c, X(s.cursor.x, w), Y(s.cursor.y, h), r * 1.1, null, CREAM, 3);
    } });
}

// ------------------------------------------------------------------ echo
// Call and response: watch a pattern, then repeat it. Singing duels, rehearsing a speech.
const ECHO = ['hit', 'use', 'jump', 'heavy'];
export function echo(g, o = {}) {
  const acts = o.actions || ECHO.slice(0, 3); let rounds = o.rounds || [[0, 1, 2], [0, 2, 1, 2]];
  const more = Math.min(2, Math.floor(fit(g, o, rounds.length * 6)) - 1); for (let k = 0; k < more; k++) rounds = [...rounds, [...rounds[k % rounds.length]].reverse()];
  const names = o.labels || ['Low', 'Mid', 'High', 'Top'];
  return toy(g, 'echo', o, { real: true, buttons: acts, labels: Object.fromEntries(acts.map((a, k) => [a, names[k]])), text: 'Listen, then answer',
    state: { r: 0, k: 0, mode: 'show', mt: 0, lit: -1, litT: 0, wait: 0.6 },
    update(s, dt, g, i) {
      const pat = rounds[s.r]; s.litT -= dt; if (s.litT <= 0) s.lit = -1;
      const light = k => { s.lit = k; s.litT = 0.35; g.sound(o.sound || 'chime', { rate: [0.8, 1, 1.26, 1.5][k] }); o.onNote?.(g, k, s.mode, s); };
      s.mt += dt;
      if (s.mode === 'show') {
        s.text = o.showText || 'Listen…';
        for (const a of acts) i.take(a);
        const step = FEEL.echoShowSec + FEEL.echoGapSec, k = Math.floor((s.mt - s.wait) / step);
        if (k >= 0 && k < pat.length && k >= s.k) { light(pat[k]); s.k = k + 1; }
        if (s.mt > s.wait + pat.length * step) { s.mode = 'play'; s.k = 0; s.mt = 0; }
        return;
      }
      s.text = o.playText || 'Your turn! Repeat the pattern';
      for (let a = 0; a < acts.length; a++) if (i.take(acts[a])) {
        s.mt = 0;
        if (a === pat[s.k]) { light(a); s.k++; }
        else { s.misses++; g.sound('prompt_miss'); o.onMiss?.(g, s); if (s.misses % 3 === 0) { light(pat[s.k]); s.k++; } }
        if (s.k >= pat.length) {
          o.onRound?.(g, s.r, s); s.r++; s.p = s.r / rounds.length; g.sound('prompt_hit');
          if (s.r >= rounds.length) return award(g, 1 - s.misses * 0.15, 300);
          s.mode = 'show'; s.k = 0; s.mt = 0; s.wait = 1; return;
        }
      }
      if (s.mt > 8) { s.mode = 'show'; s.k = 0; s.mt = 0; }
    },
    bot(s, i) { if (s.mode === 'play' && s.mt > 0.25 && tick(s, 'b', 0.3)) i.tap(acts[rounds[s.r][s.k]]); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, s, g), pat = rounds[Math.min(s.r, rounds.length - 1)], n = acts.length, cell = Math.min(70, (w - 60) / n);
      const b = D.slot('bottom', cell * n + 20, 112); plate(c, b);
      const cols = [GOLD, LEAF, '#7cc8ff', '#ff9a8a'];
      pat.forEach((k, j) => { const x = b.cx + (j - (pat.length - 1) / 2) * 22; disc(c, x, b.y + 16, 7, j < s.k ? cols[k] : '#5a4630', INK, 2); });
      acts.forEach((a, k) => {
        const x = b.x + 10 + cell * (k + 0.5), y = b.y + 78 - k * 12, on = s.lit === k, hint = s.mode === 'play' && (s.misses > 0 || s.mt > 3 || g.level === 0) && pat[s.k] === k;
        const r = on ? 22 : 17;
        if (k % 3 === 0) disc(c, x, y, r, on || hint ? cols[k] : '#6a5440');
        else if (k % 3 === 1) { c.fillStyle = on || hint ? cols[k] : '#6a5440'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7); c.fill(); c.stroke(); }
        else star(c, x, y, r * 1.25, on || hint ? cols[k] : '#6a5440');
        if (D.w > 300 && b.y > D.clear.b - 20) { c.font = '700 12px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = CREAM; c.fillText(g.input.label(a).slice(0, 6), x, b.y + 103); }
      });
    } });
}

// ------------------------------------------------------------------ cook
// Several things cook at once; turn each while it is golden.
export function cook(g, o = {}) {
  const n = o.n || 3, sides = (o.sides || 2) + (fit(g, o, (o.sides || 2) * 3.2) > 1.8 ? 1 : 0), acts = ['hit', 'use', 'jump', 'heavy'].slice(0, n), slow = 1 / clamp(fit(g, o, sides * 3.2), 1, 2);
  const lo = FEEL.cookLo - (g.level === 0 ? 0.15 : 0), hi = FEEL.cookHi + (g.level === 0 ? 0.1 : 0);
  return toy(g, 'cook', o, { buttons: acts, labels: Object.fromEntries(acts.map((a, k) => [a, (o.button || 'Flip') + ' ' + (k + 1)])), text: 'Flip each one while it is golden',
    state: { items: acts.map((a, k) => ({ a, v: 0, side: 0, rate: FEEL.cookPerSec * slow * (0.8 + ((k * 0.37) % 0.5)), pop: 0, burnt: 0 })), good: 0, lo, hi, sides },
    update(s, dt, g, i) {
      let done = 0;
      s.items.forEach((it, k) => {
        it.pop = Math.max(0, it.pop - dt * 3);
        if (it.side >= sides) { done += sides; i.take(it.a); return; }
        it.v += dt * it.rate * ease(g);
        if (i.take(it.a)) {
          if (it.v >= lo && it.v <= hi) { it.side++; it.v = 0; it.pop = 1; s.good++; g.sound(o.sound || 'sizzle_pan'); g.sound('prompt_hit', { vol: 0.6 }); o.onFlip?.(g, k, it.side, true); }
          else { g.sound('prompt_miss'); it.pop = 0.5; s.misses++; }
        }
        if (it.v > FEEL.cookBurn) { it.side++; it.v = 0; it.burnt++; s.misses++; g.sound('snuff'); o.onFlip?.(g, k, it.side, false); }
        done += it.side;
      });
      s.p = done / (n * sides);
      if (done >= n * sides) { g.sound('sting_win', { vol: 0.6 }); return { ...award(g, s.good / (n * sides)), burnt: s.items.reduce((a, b) => a + b.burnt, 0) }; }
    },
    bot(s, i) { for (const it of s.items) if (it.side < sides && it.v > (lo + hi) / 2) i.tap(it.a); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, s, g);
      if (o.world) {
        // small gauges pinned under each piece in the pan
        s.items.forEach((it, k) => {
          const [x, y0, z] = project(g, o.world[k], w, h); if (z <= 0) return;
          const y = y0 + 34, R = 17, fin = it.side >= sides, ready = it.v >= lo && it.v <= hi, A = v => -Math.PI / 2 + v / FEEL.cookBurn * Math.PI * 2;
          disc(c, x, y, R + 5, PLATE, null);
          if (fin) { star(c, x, y, 12, it.burnt ? '#8a6a50' : GOLD); return; }
          c.lineWidth = 8; c.strokeStyle = 'rgba(168,208,74,0.6)'; c.beginPath(); c.arc(x, y, R, A(lo), A(hi)); c.stroke();
          c.lineWidth = 4; c.strokeStyle = it.v > hi ? RED : CREAM; c.beginPath(); c.arc(x, y, R, A(0), A(it.v)); c.stroke();
          c.font = '700 14px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ready ? LEAF : CREAM; c.fillText(String(k + 1), x, y + 1);
          if (ready) star(c, x + 20, y - 16, 9 + Math.sin(s.t * 14) * 2, LEAF);
        });
        return;
      }
      const cell = Math.min(110, (w - 40) / n), b = D.slot('bottom', cell * n + 16, 104); plate(c, b);
      s.items.forEach((it, k) => {
        const x = b.x + 8 + cell * (k + 0.5), y = b.y + 42 - Math.sin(it.pop * Math.PI) * 14, ready = it.v >= lo && it.v <= hi, fin = it.side >= sides;
        c.lineWidth = 7; c.strokeStyle = '#4a3624'; c.beginPath(); c.arc(x, b.y + 42, 30, 0, 7); c.stroke();
        const A = v => -Math.PI / 2 + v / FEEL.cookBurn * Math.PI * 2;
        if (!fin) { c.strokeStyle = 'rgba(168,208,74,0.5)'; c.lineWidth = 11; c.beginPath(); c.arc(x, b.y + 42, 30, A(lo), A(hi)); c.stroke(); c.strokeStyle = it.v > hi ? RED : CREAM; c.lineWidth = 5; c.beginPath(); c.arc(x, b.y + 42, 30, A(0), A(it.v)); c.stroke(); }
        const col = fin ? (it.burnt ? '#5a4030' : GOLD) : it.v < lo ? (o.raw || '#f0e6d0') : it.v <= hi ? (o.done || '#e0a040') : '#6a3a20';
        disc(c, x, y, ready ? 20 + Math.sin(s.t * 14) * 2 : 18, col);
        if (o.kind === 'egg') disc(c, x + 3, y - 2, 8, fin || it.v > lo ? '#f0a020' : '#f8d060', null);
        if (ready) star(c, x + 24, b.y + 16, 9, LEAF);
        if (fin) star(c, x, y, 10, CREAM);
        for (let j = 0; j < sides; j++) disc(c, x + (j - (sides - 1) / 2) * 12, b.y + 82, 4, j < it.side ? LEAF : '#5a4630', null);
        if (b.y + 90 > D.clear.b) { c.font = '700 12px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = CREAM; c.fillText(g.input.label(it.a).slice(0, 8), x, b.y + 95); }
      });
    } });
}

// ------------------------------------------------------------------ catcher
// Slide left and right catching falling things. s.x in -1..1, s.items [{x, y 1..0, bad}]
export function catcher(g, o = {}) {
  const need = Math.max(2, Math.round((o.need || 8) * (g.level === 0 ? 0.7 : 1) * fit(g, o, (o.need || 8) * 1.3)));
  return toy(g, 'catch', o, { buttons: [], text: 'Move left and right with {move} to catch',
    state: { x: 0, items: [], got: 0, next: 0.4, pop: 0 },
    update(s, dt, g, i) {
      s.x = clamp(s.x + i.x * FEEL.catchSpeedPerSec * dt, -1, 1); s.pop = Math.max(0, s.pop - dt * 3);
      if ((s.next -= dt) <= 0) { s.next = (o.every || FEEL.catchEverySec) / ease(g); const bad = o.bad && g.rand() < o.bad; s.items.push({ x: g.rand.range(-0.9, 0.9), y: 1, bad, k: g.rand.int(0, 3) }); }
      const half = FEEL.catchHalfWidth / ease(g) * (i.assist ? 1.25 : 1);
      for (const it of s.items) {
        it.y -= dt * (o.fall || FEEL.catchFallPerSec) * ease(g);
        if (it.y <= 0.05 && !it.done) { it.done = true;
          if (Math.abs(it.x - s.x) < half) { s.pop = 1; if (it.bad) { s.misses++; g.sound('bonk'); g.shake(0.2); o.onBad?.(g, s); } else { s.got++; g.sound(o.sound || 'pickup', { rate: 1 + s.got * 0.05 }); o.onCatch?.(g, s.got, s); } }
          else if (!it.bad) { s.misses++; o.onDrop?.(g, s); } }
      }
      s.items = s.items.filter(it => !it.done); s.p = clamp(s.got / need);
      if (s.got >= need || s.t > (o.limit || 40)) { g.sound('prompt_hit'); return { ...award(g, s.got / Math.max(1, s.got + s.misses)), got: s.got }; }
    },
    bot(s, i) { const t = s.items.filter(it => !it.bad).sort((a, b) => a.y - b.y)[0]; i.x = t ? clamp((t.x - s.x) * 6, -1, 1) : 0; },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, s, g, [{ label: `${o.label || 'Caught'} ${s.got}/${need}`, v: s.p }]);
      if (o.world) return;
      const span = Math.min(w * 0.4, 420), cx = w / 2, top = h * 0.2, bot = h * (D.touch && D.tall ? 0.62 : 0.78);
      for (const it of s.items) { const x = cx + it.x * span, y = bot - it.y * (bot - top); if (it.bad) { c.save(); c.translate(x, y); c.rotate(s.t * 4); c.fillStyle = RED; c.strokeStyle = INK; c.lineWidth = 3; c.fillRect(-11, -11, 22, 22); c.strokeRect(-11, -11, 22, 22); c.restore(); } else (o.icon === 'heart' ? heart : o.icon === 'star' ? star : disc)(c, x, y, 13, o.color || GOLD); }
      const x = cx + s.x * span, bw = FEEL.catchHalfWidth * span;
      c.fillStyle = o.basket || '#b07a3a'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(x - bw, bot); c.lineTo(x + bw, bot); c.lineTo(x + bw * 0.75, bot + 26 + s.pop * 4); c.lineTo(x - bw * 0.75, bot + 26 + s.pop * 4); c.closePath(); c.fill(); c.stroke();
    } });
}

// ------------------------------------------------------------------ creep
// Advance only while the watcher looks away. s.p progress, s.phase 'free'|'warn'|'watch', s.moving
export function creep(g, o = {}) {
  const dur = (o.dur || 7) * fit(g, o, (o.dur || 7) * 1.8);
  return toy(g, 'creep', o, { buttons: ['use'], labels: { use: o.button || 'Creep' }, text: 'Hold {use} to creep. Freeze when watched!',
    state: { phase: 'free', left: FEEL.creepFreeSec, moving: false, hurt: 0 },
    update(s, dt, g, i) {
      s.moving = !!(i.held.use || i.y > 0.3); s.hurt = Math.max(0, s.hurt - dt);
      if ((s.left -= dt) <= 0) {
        if (s.phase === 'free') { s.phase = 'warn'; s.left = FEEL.creepWarnSec / ease(g); g.sound(o.warnSound || 'creak'); }
        else if (s.phase === 'warn') { s.phase = 'watch'; s.left = FEEL.creepWatchSec; }
        else { s.phase = 'free'; s.left = FEEL.creepFreeSec * g.rand.range(0.8, 1.3); }
        o.onPhase?.(g, s.phase, s);
      }
      if (s.moving && s.phase !== 'watch') { s.p = gain(g, o, s, dt / dur, dt * 0.7, dur * 2); if (tick(s, 'st', 0.4)) g.sound(o.sound || 'step', { vol: 0.4 }); }
      else if (s.moving && s.hurt <= 0 && s.left < FEEL.creepWatchSec - 0.25) { s.misses++; s.hurt = 1; s.p = clamp(s.p - FEEL.creepPenalty); g.sound(o.seenSound || 'sting_comic'); g.shake(0.25); o.onSeen?.(g, s); }
      if (s.p >= 1) { g.sound('prompt_hit'); return award(g, 1 - s.misses * 0.25); }
    },
    bot(s, i) { if (s.phase === 'free') i.press('use'); else i.release('use'); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, s, g, [{ label: o.label || 'Closer', v: s.p }]), b = D.slot('bottom', 120, 70); plate(c, b);
      const open = s.phase === 'watch' ? 1 : s.phase === 'warn' ? 0.45 : 0.06, col = s.phase === 'watch' ? RED : s.phase === 'warn' ? GOLD : LEAF;
      c.fillStyle = s.phase === 'free' ? col : CREAM; c.strokeStyle = col; c.lineWidth = 4; c.beginPath(); c.ellipse(b.cx, b.cy, 40, 26 * open, 0, 0, 7); c.fill(); c.stroke();
      if (open > 0.3) disc(c, b.cx, b.cy, 11 * open + 2, INK, null);
      if (s.phase === 'warn') for (const k of [-1, 1]) { c.beginPath(); c.moveTo(b.cx + k * 46, b.cy - 16); c.lineTo(b.cx + k * 54, b.cy - 24); c.stroke(); }
    } });
}

// ------------------------------------------------------------------ hush
// Keep something bottled up: hold to suppress a rising urge, with sudden spikes. Or the reverse: build up.
export function hush(g, o = {}) {
  const dur = (o.dur || 8) * fit(g, o, o.dur || 8);
  return toy(g, 'hush', o, { buttons: ['use'], labels: { use: o.button || 'Hold in' }, text: 'Hold {use} to keep it in. Let go to breathe.',
    state: { v: 0.3, air: 1, spike: 1.8, warn: 0, tired: false, pop: 0 },
    update(s, dt, g, i) {
      const on = !!i.held.use && !s.tired; s.on = on; s.pop = Math.max(0, s.pop - dt * 2);
      s.air = clamp(s.air + (on ? -0.3 : 0.45) * dt); if (s.air <= 0) s.tired = true; if (s.air > 0.4) s.tired = false;
      s.v = clamp(s.v + (on ? -FEEL.hushFallPerSec : FEEL.hushRisePerSec * ease(g)) * dt);
      s.spike -= dt; s.warn = s.spike < 0.7 ? 1 : 0;
      if (s.spike <= 0) { s.spike = g.rand.range(1.6, 2.6); s.v = clamp(s.v + FEEL.hushSpike * (on ? 0.4 : 1) * ease(g)); s.pop = 1; g.sound(o.spikeSound || 'squeak'); o.onSpike?.(g, s); }
      if (s.v >= 1) { s.v = 0.4; s.misses++; g.sound(o.burstSound || 'burp'); g.shake(0.2); o.onBurst?.(g, s); }
      s.p = clamp(s.t / dur);
      if (s.p >= 1) { g.sound('prompt_hit'); return award(g, 1 - s.misses * 0.3); }
    },
    bot(s, i) { if (s.v > 0.55 || (s.warn && s.v > 0.3)) i.press('use'); else if (s.v < 0.2) i.release('use'); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, s, g, [{ label: o.label || 'Urge', v: s.v, color: s.v > 0.7 ? RED : GOLD }, { label: o.airLabel || 'Breath', v: s.air, color: '#7cc8ff' }, ...(h < 500 ? [] : [{ label: '', v: s.p }])]);
      if (o.world) return;
      const b = D.slot('bottom', 90, 80), r = 14 + s.v * 20 + s.pop * 6, wob = s.warn ? Math.sin(s.t * 50) * 4 : 0;
      disc(c, b.cx + wob, b.cy, r, s.v > 0.7 ? RED : s.on ? LEAF : GOLD);
      c.strokeStyle = INK; c.lineWidth = 4; c.beginPath();
      if (s.on) { c.moveTo(b.cx - r * 0.5, b.cy + r * 0.2); c.lineTo(b.cx + r * 0.5, b.cy + r * 0.2); } else c.ellipse(b.cx + wob, b.cy + r * 0.2, r * 0.3, r * 0.35, 0, 0, 7);
      c.stroke();
      if (s.warn) star(c, b.cx + 40, b.cy - 26, 11, RED, 4);
    } });
}

// ------------------------------------------------------------------ evade
// Three lanes: dodge telegraphed strikes. s.lane -1..1, s.x smoothed, s.strikes [{lane, t}]
export function evade(g, o = {}) {
  const total = Math.round((o.count || 8) * fit(g, o, (o.count || 8) * (o.gap || FEEL.dodgeGapSec) + 1.5)), warn = (o.warn || FEEL.dodgeWarnSec) / Math.sqrt(ease(g));
  return toy(g, 'evade', o, { buttons: ['hit', 'dodge'], labels: { hit: 'Left', dodge: 'Right' }, text: 'Dodge left and right with {move}',
    state: { lane: 0, x: 0, strikes: [], n: 0, next: 0.8, held: 0, safe: 0, done: 0, total, warn, span: total * (o.gap || FEEL.dodgeGapSec) / ease(g) + 1.5 },
    update(s, dt, g, i) {
      const d = i.x > 0.5 ? 1 : i.x < -0.5 ? -1 : 0; let mv = 0;
      if (d && d !== s.held) mv = d; s.held = d;
      if (i.take('hit')) mv = -1; if (i.take('dodge')) mv = 1;
      if (mv) { const l = clamp(s.lane + mv, -1, 1); if (l !== s.lane) { s.lane = l; g.sound('whoosh', { vol: 0.5 }); o.onMove?.(g, l, s); } }
      s.x = follow(s.x, s.lane, 14, dt); s.safe -= dt;
      if (s.n < total && (s.next -= dt) <= 0) {
        s.next = (o.gap || FEEL.dodgeGapSec) / ease(g); s.n++;
        const lane = g.rand() < 0.65 ? s.lane : g.rand.int(-1, 1), st = { lane, t: 0, n: s.n }; s.strikes.push(st); g.sound(o.warnSound || 'whoosh_big', { vol: 0.5 }); o.onWarn?.(g, st, s);
      }
      for (const st of s.strikes) { st.t += dt / warn; if (st.t >= 1 && !st.hit) { st.hit = true; s.done++;
        if (st.lane === s.lane && s.safe <= 0) { s.misses++; s.safe = FEEL.dodgeMercySec; g.sound(o.hitSound || 'bonk'); g.shake(0.4); o.onHit?.(g, st, s); } else { g.sound(o.missSound || 'thud', { vol: 0.7 }); o.onDodge?.(g, st, s); } } }
      s.strikes = s.strikes.filter(st => st.t < 1.3); s.p = s.done / total;
      if (s.done >= total && !s.strikes.length) { g.sound('prompt_hit'); return award(g, 1 - s.misses / total * 1.5, 250); }
    },
    bot(s, i) { const st = s.strikes.find(q => !q.hit && q.lane === s.lane && q.t > 0.3); if (st) i.tap(s.lane >= 1 ? 'hit' : s.lane <= -1 ? 'dodge' : (s.strikes.some(q => q.lane === 1) ? 'hit' : 'dodge')); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, s, g, [{ label: o.label || '', v: s.p }]); if (o.world) return; const b = D.slot('bottom', 240, 64); plate(c, b);
      for (let l = -1; l <= 1; l++) { const x = b.cx + l * 76, st = s.strikes.find(q => q.lane === l); disc(c, x, b.cy, 22, st ? (st.hit ? RED : `rgba(232,96,60,${0.3 + st.t * 0.6})`) : '#4a3624', st ? RED : CREAM, 2); if (st && !st.hit) star(c, x, b.cy, 8 + st.t * 12, RED, 4); }
      disc(c, b.cx + s.x * 76, b.cy, 11, LEAF);
    } });
}

// ------------------------------------------------------------------ pluck
// Pick things off one by one around a circle: petals, buttons, knots. Each press takes the next.
export function pluck(g, o = {}) {
  const n = o.n || 7, pace = 1 / clamp(fit(g, o, n * 1.1), 1, 2.2);
  return toy(g, 'pluck', o, { buttons: ['use'], labels: { use: o.button || 'Pluck' }, text: 'Press {use} when the marker meets a petal',
    state: { a: 0, left: Array.from({ length: n }, (_, k) => k), fly: [], cool: 0 },
    update(s, dt, g, i) {
      s.a = (s.a + dt * (o.speed || 2.2) * ease(g) * pace) % (Math.PI * 2); s.cool -= dt;
      for (const f of s.fly) f.t += dt; s.fly = s.fly.filter(f => f.t < 1);
      const near = s.left.map(k => [k, Math.abs(Math.atan2(Math.sin(k / n * 6.2832 - s.a), Math.cos(k / n * 6.2832 - s.a)))]).sort((p, q) => p[1] - q[1])[0];
      s.near = near && near[1] < (o.free ? 9 : 0.45 / ease(g) + Math.min(0.6, s.misses * 0.1));
      if ((i.take('use') || i.take('jump')) && s.cool <= 0) {
        s.cool = 0.15;
        if (s.near) { s.left = s.left.filter(k => k !== near[0]); s.fly.push({ k: near[0], t: 0 }); const got = n - s.left.length; s.p = got / n; g.sound(o.sound || 'pop', { rate: 0.9 + got * 0.05 }); o.onPluck?.(g, got, s, near[0]); }
        else { s.misses++; g.sound('prompt_miss', { vol: 0.5 }); }
      }
      if (!s.left.length) { g.sound('prompt_hit'); return award(g, 1 - s.misses * 0.1); }
    },
    bot(s, i) { if (s.near && s.cool <= 0 && tick(s, 'b', o.every || 0.3)) i.tap('use'); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, s, g), R = o.big ? Math.min(w, h) * 0.16 : 44;
      if (o.world) {
        const [x, y] = project(g, o.world, w, h), [ex] = project(g, o.edge || o.world, w, h), rr = Math.max(40, Math.abs(ex - x) + 14);
        if (!o.free) { c.strokeStyle = 'rgba(255,243,214,0.4)'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, rr, 0, 7); c.stroke(); disc(c, x + Math.cos(s.a) * rr, y + Math.sin(s.a) * rr, s.near ? 12 : 9, s.near ? LEAF : CREAM); }
        D.bar('bottom', o.label || '', s.p); return;
      }
      const b = o.big ? { cx: w / 2, cy: h * (D.tall ? 0.42 : 0.5) } : D.slot('bottom', 130, 130);
      if (!o.big) disc(c, b.cx, b.cy, 62, PLATE, null);
      const petal = (k, off, al) => { const a = k / n * 6.2832; c.save(); c.globalAlpha = al; c.translate(b.cx + Math.cos(a) * (R * 0.65 + off), b.cy + Math.sin(a) * (R * 0.65 + off) + off * 0.8); c.rotate(a + off * 0.02); c.fillStyle = o.color || '#f4b820'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 0, R * 0.38, R * 0.17, 0, 0, 7); c.fill(); c.stroke(); c.restore(); };
      for (const k of s.left) petal(k, 0, 1); for (const f of s.fly) petal(f.k, f.t * R * 1.5, 1 - f.t);
      disc(c, b.cx, b.cy, R * 0.36, o.center || '#6a3c14');
      if (!o.free) disc(c, b.cx + Math.cos(s.a) * R * 1.12, b.cy + Math.sin(s.a) * R * 1.12, Math.max(7, R * 0.14), s.near ? LEAF : CREAM);
    } });
}

// ------------------------------------------------------------------ pour
// Fill to the line: hold to pour, the stream lags a little.
export function pour(g, o = {}) {
  const rounds = Math.max(o.rounds || 1, Math.min(5, Math.round((o.rounds || 1) * fit(g, o, (o.rounds || 1) * 3))));
  return toy(g, 'pour', o, { buttons: ['use'], labels: { use: o.button || 'Pour' }, text: 'Hold {use} to pour. Stop at the line.',
    state: { v: 0, flow: 0, r: 0, sum: 0, rest: 0, goal: o.goal || 0.75 },
    update(s, dt, g, i) {
      const tol = 0.1 / ease(g); s.tol = tol;
      if (s.rest > 0) { s.rest -= dt; if (s.rest <= 0) { if (s.r >= rounds) return award(g, s.sum / rounds); s.v = 0; s.goal = 0.5 + ((s.r * 0.37) % 0.35); } return; }
      s.flow = follow(s.flow, i.held.use ? 1 : 0, 8, dt); s.rounds = rounds; s.v = clamp(s.v + s.flow * (o.rate || 0.4) * dt);
      if (s.flow > 0.3 && tick(s, 'snd', 0.35)) g.sound(o.sound || 'bubble', { vol: 0.5, rate: 0.8 + s.v });
      if ((s.v > s.goal - tol && s.flow < 0.05) || s.v >= 1) { const q = clamp(1 - Math.abs(s.v - s.goal) / (tol * 2)); s.sum += q; g.sound(q > 0.4 ? 'prompt_hit' : 'splash'); o.onRound?.(g, s.r, q, s); s.r++; s.p = s.r / rounds; s.rest = 0.6; s.flow = 0; }
    },
    bot(s, i) { if (s.rest <= 0 && s.v < s.goal - 0.05) i.press('use'); else i.release('use'); },
    draw(c, w, h, s, g) {
      const D = hud(c, w, h, s, g); if (o.world) { const t = s.tol || 0.1; D.bar('bottom', o.label || '', s.v, { lo: s.goal - t, hi: Math.min(1, s.goal + t) }); return; } const b = D.slot('bottom', 110, 120); plate(c, b);
      const x = b.cx - 24, y = b.y + 12, H = 96, tol = s.tol || 0.1;
      c.fillStyle = '#1e140c'; c.fillRect(x, y, 48, H); c.fillStyle = o.color || '#7a5230'; c.fillRect(x, y + H * (1 - s.v), 48, H * s.v);
      c.strokeStyle = LEAF; c.lineWidth = 3; c.strokeRect(x - 6, y + H * (1 - s.goal - tol), 60, H * tol * 2);
      c.strokeStyle = CREAM; c.strokeRect(x, y, 48, H); arrow(c, x - 16, y + H * (1 - s.goal), 8, 0, LEAF);
    } });
}

export const TOYS = { scrub, crank, trace, echo, cook, catcher, creep, hush, evade, pluck, pour };
export const draw = { hud, disc, star, heart, arrow, plate, label, X, Y, INK, CREAM, GOLD, LEAF, RED, PLATE };
export { toy, award, tick, ease, fit, slim };

// ------------------------------------------------------------------ swat
// Hit things that keep appearing in the world: grab mice, catch bugs, swat away advances.
// targets: [point | actor | { at, move(t, base, i) }]. Each hit hides that target for a moment.
// Ends after `need` hits, and not before the conversation over it is nearly done.
export function swat(g, o = {}) {
  const T0 = o.targets.map((t, i) => { const d = t.at && !Array.isArray(t) && !t.who ? t : { at: t }; const a = d.at?.who ? d.at : null; return { i, a, base: a ? [...a.chest] : g.pos(d.at), move: d.move || o.move, off: 0, home: a && [...a.pos] }; });
  const need = o.need || 5, act = o.action || 'hit', R = (o.radius || 0.16) / ease(g);
  const scr = p => { const [x, y] = project(g, p, 2000 * g.aspect, 2000); return [x / (1000 * g.aspect) - 1, 1 - y / 1000]; };
  return toy(g, 'aim', o, { buttons: [act], labels: { [act]: o.button || 'Grab' }, text: `Aim and press {${act}}`,
    state: { n: 0, shots: 0, cool: 0, cursor: { x: 0, y: 0, r: 0.07 }, targets: T0 },
    update(s, dt, g, i) {
      let best = null, bd = R * (i.assist ? 1.4 : 1);
      for (const t of T0) {
        t.off -= dt; t.pos = t.move ? t.move(s.t, t.base, t.i) : t.base;
        if (t.a) { const q = [t.pos[0], t.home[1] + t.pos[1] - t.base[1], t.pos[2]]; if (t.move) { const dx = q[0] - t.a.pos[0], dz = q[2] - t.a.pos[2]; if (Math.hypot(dx, dz) > 1e-4) { t.a.yaw = Math.atan2(dx, dz); t.a.speed = Math.hypot(dx, dz) / Math.max(dt, 1e-3); } t.a.pos = q; } }
        t.s = scr(t.pos);
        if (t.off > 0) continue;
        const d = Math.hypot((t.s[0] - i.cx) * g.aspect, t.s[1] - i.cy); if (d < bd) { bd = d; best = t; }
      }
      Object.assign(s.cursor, { x: i.cx, y: i.cy, lock: !!best, marks: T0.filter(t => t.off <= 0).map(t => t.s) });
      s.cool -= dt;
      if ((i.take(act) || i.take('use')) && s.cool <= 0) {
        s.cool = o.cool ?? 0.5; s.shots++; g.sound(o.sound || 'whoosh', { vol: 0.6 });
        if (g.player && o.anim !== null) g.player.play(o.anim || 'grab', { dur: 0.45, upper: true });
        if (best) { best.off = o.respawn ?? 1.5; s.n++; g.score(20); g.fx(o.fx || 'poof', { pos: best.pos, scale: o.fxScale || 0.6 }); g.sound(o.hitSound || 'pop', { pos: best.pos, rate: 1 + (s.n % 6) * 0.06 }); o.onHit?.(g, best.i, best.pos, best); }
        else { s.misses++; o.onMiss?.(g); }
      }
      const left = s.t > Math.max(10, need * 2.5) ? 0 : talkLeft(g);
      s.p = clamp(Math.min(s.n / need, left > 0 ? 0.95 : 1));
      if (s.n >= need && left <= 0) { g.sound('prompt_hit'); return award(g, s.n / Math.max(1, s.shots) * 1.2); }
    },
    bot(s, i) { const t = T0.find(t => t.off <= 0 && t.s); if (!t || s.t < 0.6) return; i.cx = follow(i.cx, t.s[0], 10, 1 / 30); i.cy = follow(i.cy, t.s[1], 10, 1 / 30); if (Math.hypot(i.cx - t.s[0], i.cy - t.s[1]) < 0.06 && tick(s, 'b', o.botEvery || 0.9)) i.tap(act); } });
}
TOYS.swat = swat;
