// The classics, rebuilt small. Each game is pure logic plus a canvas painter.
// Input: { x, y (-1..1), a (held), hit (pressed this step), px, py (pointer, optional) }.
// `note` is the line the cabinet shows beneath the screen; the playfield itself stays free of messages.
import { rng, clamp } from './util.js';

export const W = 480, H = 360;
const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const circ = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const text = (g, s, x, y, c = '#fff', size = 14, al = 'center') => { g.fillStyle = c; g.font = `bold ${size}px "Courier New", monospace`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); };
const line = (g, c, pts, w = 2) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const poly = (g, c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
const heart = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y + r); g.bezierCurveTo(x - r * 1.6, y - r * 0.1, x - r * 0.8, y - r * 1.4, x, y - r * 0.45); g.bezierCurveTo(x + r * 0.8, y - r * 1.4, x + r * 1.6, y - r * 0.1, x, y + r); g.fill(); };
const sprite = (g, rows, x, y, s, pal) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') rect(g, pal[r[i]] || pal['#'], x + (i - r.length / 2) * s, y + (j - rows.length / 2) * s, s, s); });

class Game {
  constructor(o = {}) { this.o = o; this.R = rng(o.seed || 7); this.k = (o.k || 1) * (o.easy ? 0.75 : o.hard ? 1.15 : 1); this.t = 0; this.score = 0; this.lives = 3; this.over = false; this.won = false; this.sfx = []; this.msg = ''; }
  end(won, msg = '') { if (this.over) return; this.over = true; this.won = won; this.msg = msg; this.sfx.push(won ? 'win' : 'lose'); }
  lose(why) { this.lives--; this.why = why; this.sfx.push('die'); if (this.lives <= 0) this.end(false, why); return !this.over; }
  get note() { return ''; }
  tick(dt, i) { if (this.over) return; this.t += dt; this.step(dt, i); }
}

// ---------------------------------------------------------------- Joust
const LEDGES = [[150, 330, 180], [0, 250, 110], [370, 250, 110], [170, 190, 140], [40, 120, 110], [330, 120, 110]];
class Joust extends Game {
  constructor(o) { super(o); this.need = o.easy ? 4 : 6; this.lives = 4; this.kills = 0; this.foes = []; this.eggs = []; this.spawnT = 0; this.reset(); this.goal = `Unhorse ${this.need} riders`; }
  reset() { this.p = { x: 240, y: 320, vx: 0, vy: 0, f: 1, inv: 2, fl: 0 }; }
  body(b, dt, flap, dir) {
    b.vx = clamp(b.vx + dir * 260 * dt, -150, 150); if (!dir) b.vx *= 1 - dt * 0.8; if (dir) b.f = dir;
    if (flap) { b.vy = Math.max(-170, b.vy - 95); b.fl = 0.15; }
    b.fl -= dt; b.vy = Math.min(190, b.vy + 230 * dt);
    const oy = b.y; b.x = (b.x + b.vx * dt + W) % W; b.y += b.vy * dt;
    if (b.y < 30) { b.y = 30; b.vy = 0; }
    for (const [x, y, w] of LEDGES) if (b.x > x - 6 && b.x < x + w + 6) { if (oy <= y - 9 && b.y > y - 10) { b.y = y - 10; b.vy = 0; } else if (oy >= y + 18 && b.y < y + 20) { b.y = y + 20; b.vy = 20; } }
  }
  step(dt, i) {
    const p = this.p; p.inv -= dt;
    this.flapCd = (this.flapCd || 0) - dt; const flap = i.hit || (i.a && this.flapCd <= 0); if (flap) { this.flapCd = 0.28; this.sfx.push('flap'); }
    this.body(p, dt, flap, Math.sign(Math.round(i.x * 1.4)));
    if (p.y > 345) { p.y = 340; p.vy = -170; this.sfx.push('hurt'); }
    if ((this.spawnT -= dt) <= 0 && this.foes.length < 3 && this.kills + this.foes.length < this.need) { const L = LEDGES[1 + this.R.int(5)]; this.foes.push({ x: L[0] + L[2] / 2, y: L[1] - 10, vx: 0, vy: 0, f: 1, fl: 0, cd: 0, dir: this.R() < 0.5 ? -1 : 1, alt: this.R.range(120, 280) }); this.spawnT = 1.2; }
    for (const f of this.foes) {
      f.cd -= dt; const flap = f.cd <= 0 && f.y > Math.min(f.alt, p.y + 10 - 30 * (this.k - 1)); if (flap) f.cd = 0.4 / this.k + this.R() * 0.25;
      if (this.R() < dt * 0.7) { f.dir = Math.sign(p.x - f.x) || 1; f.alt = this.R.range(120, 290); }
      this.body(f, dt, flap, f.dir * 0.7); if (f.y > 335) { f.y = 335; f.vy = -120; }
      if (Math.abs(f.x - p.x) < 16 && Math.abs(f.y - p.y) < 16) {
        if (p.y < f.y + (this.k < 1 ? 3 : 0)) { f.dead = 1; this.kills++; this.score += 500; this.sfx.push('kill'); this.eggs.push({ x: f.x, y: f.y, vy: 0, t: 6 }); }
        else if (p.y > f.y + 6 && p.inv <= 0) { if (this.lose('Unhorsed from above. Stay higher than your rival.')) this.reset(); return; }
        else { p.vx = -p.vx; f.vx = -f.vx; f.dir = -f.dir; }
      }
    }
    this.foes = this.foes.filter(f => !f.dead);
    for (const e of this.eggs) { e.t -= dt; const oy = e.y; e.vy += 300 * dt; e.y += e.vy * dt; for (const [x, y, w] of LEDGES) if (e.x > x && e.x < x + w && oy <= y - 3 && e.y > y - 4) { e.y = y - 4; e.vy = 0; } if (Math.hypot(e.x - p.x, e.y - p.y) < 16) { e.t = 0; this.score += 250; this.sfx.push('coin'); } }
    this.eggs = this.eggs.filter(e => e.t > 0 && e.y < 360);
    if (this.kills >= this.need) this.end(true, `${this.o.rival || 'The challenger'} is defeated`);
  }
  bot() {
    const p = this.p, dxOf = f => { let dx = f.x - p.x; if (Math.abs(dx) > W / 2) dx -= Math.sign(dx) * W; return dx; };
    const f = [...this.foes].sort((a, b) => Math.abs(dxOf(a)) + Math.abs(a.y - p.y) - Math.abs(dxOf(b)) - Math.abs(b.y - p.y))[0];
    const flap = ty => (p.y > ty || p.y > 300) && p.vy > -30 && p.fl <= 0.05;
    if (!f) return { x: 0, hit: flap(150) };
    const dx = dxOf(f), above = p.y < f.y - 10;
    // Climb well above the rival, then drop onto it.
    if (Math.abs(dx) < 70 && !above && !(this.dive && p.y < f.y)) { this.dive = false; return { x: -Math.sign(dx) || 1, hit: flap(f.y - 50) }; }
    this.dive = Math.abs(dx) < 40 && p.y < f.y;
    return { x: Math.abs(dx) > 4 ? Math.sign(dx - p.vx * 0.3) : 0, hit: flap(this.dive ? f.y - 8 : f.y - 40) };
  }
  draw(g) {
    rect(g, '#000', 0, 0, W, H); rect(g, '#e33', 0, 348, W, 12); for (let x = 0; x < W; x += 16) rect(g, '#fa0', x + (this.t * 10 % 16), 350, 6, 3);
    for (const [x, y, w] of LEDGES) { rect(g, '#875', x, y, w, 10); rect(g, '#ba8', x, y, w, 3); rect(g, '#543', x + 8, y + 10, w - 16, 5); }
    const bird = (b, c, r) => { g.save(); g.translate(b.x, b.y); g.scale(b.f, 1); sprite(g, ['......##.', '......#o#', '......##.', '.r...##..', 'rrr####..', b.fl > 0 ? '.ww###...' : '..####...', b.fl > 0 ? 'ww.##....' : '..w##w...', '...l.l...'], 0, 0, 2.6, { '#': c, o: '#000', r, w: '#fff8', l: '#fa0' }); g.restore(); };
    for (const e of this.eggs) circ(g, '#eee', e.x, e.y, 4);
    for (const f of this.foes) bird(f, '#3a6', '#e33');
    if (this.p.inv <= 0 || (this.t * 10 | 0) % 2) bird(this.p, '#fd3', '#38f');
  }
  get status() { return `${this.kills}/${this.need}`; }
}

// ---------------------------------------------------------------- maze chase
const MAZE = ['###################', '#........#........#', '#o##.###.#.###.##o#', '#.................#', '#.##.#.#####.#.##.#', '#....#...#...#....#', '####.### # ###.####', '   #.#       #.#   ', '####.# ## ## #.####', '    .  #   #  .    ', '####.# ##### #.####', '   #.#       #.#   ', '####.# ##### #.####', '#........#........#', '#.##.###.#.###.##.#', '#o.#..... .....#.o#', '##.#.#.#####.#.#.##', '#....#...#...#....#', '#.######.#.######.#', '#.................#', '###################'];
class Maze extends Game {
  constructor(o) { super(o); this.dots = new Set(); this.pow = new Set(); MAZE.forEach((r, y) => [...r].forEach((c, x) => { if (c === '.') this.dots.add(y * 19 + x); if (c === 'o') this.pow.add(y * 19 + x); })); this.total = this.dots.size + this.pow.size; this.need = Math.round(this.total * (o.hard ? 0.8 : o.easy ? 0.4 : 0.6)); this.got = 0; this.goal = `Eat ${this.need} dots`; this.cs = 16; this.reset(); }
  reset() { this.p = { x: 9, y: 15, dx: 0, dy: 0, wx: -1, wy: 0 }; this.gh = ['#f33', '#f9c', '#3ff', '#fa3'].map((c, i) => ({ x: 9, y: 7, dx: i % 2 ? 1 : -1, dy: 0, c, i, wait: 1 + i * 2.5 })); this.fright = 0; }
  open(x, y) { if (y === 9 && (x < 0 || x > 18)) return true; const c = MAZE[y]?.[x]; return c !== undefined && c !== '#' && !(y >= 8 && y <= 10 && x >= 7 && x <= 11); }
  move(b, sp, dt, choose) {
    let left = sp * dt;
    while (left > 1e-6) {
      const cx = Math.round(b.x), cy = Math.round(b.y);
      if (Math.abs(b.x - cx) < 1e-4 && Math.abs(b.y - cy) < 1e-4) { b.x = cx; b.y = cy; if (cx < 0) b.x = 19; if (cx > 18) b.x = 0; choose(b); if (!this.open(b.x + b.dx, b.y + b.dy) && !(b.y === 9 && (b.x + b.dx < 0 || b.x + b.dx > 18))) { if (b.x >= 0 && b.x <= 18) { b.dx = b.dy = 0; } if (!b.dx && !b.dy) return; } }
      const nx = b.dx > 0 ? Math.floor(b.x + 1e-6) + 1 : b.dx < 0 ? Math.ceil(b.x - 1e-6) - 1 : b.x, ny = b.dy > 0 ? Math.floor(b.y + 1e-6) + 1 : b.dy < 0 ? Math.ceil(b.y - 1e-6) - 1 : b.y;
      const d = Math.abs(nx - b.x) + Math.abs(ny - b.y); if (d < 1e-9) return;
      if (d <= left) { b.x = nx; b.y = ny; left -= d; if (b.x === 19 && b.dx > 0) b.x = 0; else if (b.x === -1) b.x = 18; } else { b.x += b.dx * left; b.y += b.dy * left; left = 0; }
    }
  }
  step(dt, i) {
    const p = this.p; this.fright -= dt;
    if (Math.abs(i.x) > 0.4 || Math.abs(i.y) > 0.4) { if (Math.abs(i.x) > Math.abs(i.y)) { p.wx = Math.sign(i.x); p.wy = 0; } else { p.wx = 0; p.wy = Math.sign(i.y); } }
    if ((p.wx || p.wy) && p.wx === -p.dx && p.wy === -p.dy) { p.dx = p.wx; p.dy = p.wy; }
    this.move(p, 6.5, dt, b => { if (this.open(b.x + b.wx, b.y + b.wy)) { b.dx = b.wx; b.dy = b.wy; } });
    const c = Math.round(p.y) * 19 + Math.round(p.x);
    if (this.dots.delete(c)) { this.got++; this.score += 10; if (this.got % 2) this.sfx.push('blip'); }
    if (this.pow.delete(c)) { this.got++; this.score += 50; this.fright = 7; this.chain = 0; this.sfx.push('power'); }
    if (this.got >= this.need) return this.end(true, this.o.hard ? 'A perfect run' : 'Maze cleared');
    for (const g of this.gh) {
      if ((g.wait -= dt) > 0) continue;
      this.move(g, (this.fright > 0 ? 3 : 4.6 * this.k), dt, b => {
        const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, y]) => this.open(b.x + x, b.y + y) && !(x === -b.dx && y === -b.dy && (b.dx || b.dy)));
        if (!opts.length) { b.dx = -b.dx; b.dy = -b.dy; return; }
        const tx = g.i === 1 ? p.x + p.dx * 4 : g.i === 3 && Math.hypot(p.x - b.x, p.y - b.y) < 6 ? 1 : p.x, ty = g.i === 2 ? p.y - 3 : p.y;
        const o = this.fright > 0 || this.R() < 0.25 ? this.R.pick(opts) : opts.sort((a, c2) => Math.hypot(b.x + a[0] - tx, b.y + a[1] - ty) - Math.hypot(b.x + c2[0] - tx, b.y + c2[1] - ty))[0];
        [b.dx, b.dy] = o;
      });
      if (Math.hypot(g.x - p.x, g.y - p.y) < 0.7) {
        if (this.fright > 0) { this.score += 200 << Math.min(3, this.chain++); Object.assign(g, { x: 9, y: 7, dx: 1, dy: 0, wait: 3 }); this.sfx.push('kill'); }
        else { if (this.lose('Caught by a ghost')) this.reset(); return; }
      }
    }
  }
  bot() {
    const p = this.p, sx = Math.round(p.x), sy = Math.round(p.y), bad = new Set();
    if (this.fright < 1) for (const g of this.gh) if (g.wait <= 0) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.abs(a) + Math.abs(b) <= 2) bad.add((Math.round(g.y) + b) * 19 + Math.round(g.x) + a);
    const search = avoid => { const seen = new Set([sy * 19 + sx]), q = []; for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) q.push([sx + d[0], sy + d[1], d]); let first = null;
      while (q.length) { const [x, y, d] = q.shift(), c = y * 19 + x; if (x < 0 || x > 18 || seen.has(c) || !this.open(x, y) || (avoid && bad.has(c))) continue; seen.add(c); first ||= d; if (this.dots.has(c) || this.pow.has(c)) return d; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) q.push([x + a, y + b, d]); } return first; };
    const d = search(true) || search(false) || [0, 0]; return { x: d[0], y: d[1] };
  }
  draw(g) {
    rect(g, '#000', 0, 0, W, H); const s = this.cs, ox = (W - 19 * s) / 2, oy = 14, X = x => ox + x * s + s / 2, Y = y => oy + y * s + s / 2;
    MAZE.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') { rect(g, '#1120a0', ox + x * s + 1, oy + y * s + 1, s - 2, s - 2); rect(g, '#000018', ox + x * s + 4, oy + y * s + 4, s - 8, s - 8); } }));
    for (const c of this.dots) rect(g, '#fb9', X(c % 19) - 1.5, Y((c / 19) | 0) - 1.5, 3, 3);
    if ((this.t * 4 | 0) % 2) for (const c of this.pow) circ(g, '#fb9', X(c % 19), Y((c / 19) | 0), 5);
    const p = this.p, a = Math.atan2(p.dy, p.dx || (p.dy ? 0 : 1)), m = 0.1 + Math.abs(Math.sin(this.t * 14)) * 0.6;
    g.fillStyle = '#ff0'; g.beginPath(); g.moveTo(X(p.x), Y(p.y)); g.arc(X(p.x), Y(p.y), 7, a + m, a + 6.283 - m); g.fill();
    for (const h of this.gh) { const x = X(h.x), y = Y(h.y), f = this.fright > 0; g.fillStyle = f ? (this.fright < 2 && (this.t * 6 | 0) % 2 ? '#fff' : '#22f') : h.c; g.beginPath(); g.arc(x, y, 7, Math.PI, 0); g.lineTo(x + 7, y + 7); for (let k = 0; k < 4; k++) g.lineTo(x + 7 - (k + 0.5) * 3.5, y + (k % 2 ? 7 : 4)); g.lineTo(x - 7, y + 7); g.fill(); if (!f) { circ(g, '#fff', x - 3, y - 1, 2.2); circ(g, '#fff', x + 3, y - 1, 2.2); circ(g, '#00a', x - 3 + h.dx, y - 1 + h.dy, 1.1); circ(g, '#00a', x + 3 + h.dx, y - 1 + h.dy, 1.1); } }
  }
  get status() { return `${this.got}/${this.need}`; }
}

// ---------------------------------------------------------------- Galaga
class Galaga extends Game {
  constructor(o) { super(o); this.waves = o.easy ? 1 : 2; this.wave = 0; this.p = { x: 240, inv: 1 }; this.shots = []; this.eshots = []; this.cd = 0; this.next(); this.goal = `Clear ${this.waves} stage${this.waves > 1 ? 's' : ''}`; }
  next() { this.wave++; this.foes = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) this.foes.push({ hx: 114 + c * 36, hy: 60 + r * 28, x: 240, y: -20 - (r * 8 + c) * 12, r, dive: 0, hp: r ? 1 : 2 }); this.diveT = 3; }
  step(dt, i) {
    const p = this.p; p.inv -= dt; this.cd -= dt;
    p.x = clamp(i.px != null ? p.x + clamp(i.px - p.x, -300 * dt, 300 * dt) : p.x + i.x * 240 * dt, 16, W - 16);
    if ((i.a || i.hit || i.auto) && this.cd <= 0 && this.shots.length < 4) { this.shots.push({ x: p.x, y: 320 }); this.cd = 0.18; this.sfx.push('shoot'); }
    for (const s of this.shots) s.y -= 480 * dt; for (const s of this.eshots) { s.y += s.vy * dt; s.x += s.vx * dt; }
    const sway = Math.sin(this.t * 1.5) * 30;
    if ((this.diveT -= dt) <= 0) { this.diveT = this.R.range(0.8, 1.8) / this.k / (this.foes.length < 6 ? 3 : 1); const f = this.R.pick(this.foes.filter(f => !f.dive)); if (f) { f.dive = 0.01; f.sx = f.x; f.tx = p.x; } }
    for (const f of this.foes) {
      if (f.dive) { f.dive += dt; f.y += 130 * this.k * dt; f.x += (f.tx - f.x) * dt * 0.8 + Math.sin(f.dive * 4) * 90 * dt; if (this.R() < dt * 0.9 * this.k && f.y < 220) this.eshots.push({ x: f.x, y: f.y, vx: (p.x - f.x) * 0.4, vy: 190 }); if (f.y > H + 10) { f.dive = 0; f.y = -10; f.x = f.hx; } }
      else { f.x += (f.hx + sway - f.x) * Math.min(1, dt * 3); f.y += (f.hy - f.y) * Math.min(1, dt * 3); }
      for (const s of this.shots) if (!s.dead && Math.abs(s.x - f.x) < 12 && Math.abs(s.y - f.y) < 12) { s.dead = 1; if (--f.hp <= 0) { f.dead = 1; this.score += f.dive ? 160 : 80; this.sfx.push('kill'); } }
      if (Math.abs(f.x - p.x) < 14 && Math.abs(f.y - 330) < 12 && p.inv <= 0) { f.dead = 1; this.die(); }
    }
    for (const s of this.eshots) if (Math.abs(s.x - p.x) < 9 && Math.abs(s.y - 330) < 10 && p.inv <= 0) { s.dead = 1; this.die(); }
    this.foes = this.foes.filter(f => !f.dead); this.shots = this.shots.filter(s => !s.dead && s.y > 0); this.eshots = this.eshots.filter(s => !s.dead && s.y < H);
    if (!this.foes.length && !this.over) { if (this.wave >= this.waves) this.end(true, 'All stages cleared'); else { this.eshots = []; this.next(); } }
  }
  die() { if (this.lose('Shot down')) { this.p.inv = 2; this.p.x = 240; this.eshots = []; } }
  bot() { const p = this.p, danger = [...this.eshots, ...this.foes.filter(f => f.dive)].find(s => s.y > 220 && Math.abs(s.x - p.x) < 30); if (danger) return { x: danger.x > p.x ? (p.x < 40 ? 1 : -1) : (p.x > W - 40 ? -1 : 1), a: 1 }; const f = this.foes.filter(f => f.y > 0).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]; return { x: f && Math.abs(f.x - p.x) > 4 ? Math.sign(f.x - p.x) : 0, a: 1 }; }
  draw(g) {
    rect(g, '#000', 0, 0, W, H); for (let i = 0; i < 60; i++) rect(g, ['#f66', '#6f6', '#66f', '#ff6'][i % 4], (i * 97) % W, (i * 57 + this.t * (20 + i % 5 * 10)) % H, 2, 2);
    const B = ['..#...#..', '...#.#...', '..#####..', '.##o#o##.', '#########', '#.#####.#', '#.#...#.#'];
    for (const f of this.foes) sprite(g, B, f.x, f.y, 2.6, { '#': ['#3c6', '#e33', '#36f', '#fc3'][f.r], o: '#fff' });
    for (const s of this.shots) rect(g, '#fff', s.x - 1, s.y - 5, 2, 10); for (const s of this.eshots) rect(g, '#f84', s.x - 2, s.y - 4, 4, 8);
    if (this.p.inv <= 0 || (this.t * 10 | 0) % 2) sprite(g, ['....#....', '....#....', '...###...', '.r.###.r.', '.#.###.#.', '.#######.', '#########'], this.p.x, 330, 2.8, { '#': '#eee', r: '#e33' });
  }
  get status() { return `Stage ${this.wave}/${this.waves}`; }
}

// ---------------------------------------------------------------- Robotron
class Robotron extends Game {
  constructor(o) { super(o); this.waves = o.easy ? 2 : 3; this.wave = 0; this.cd = 0; this.aim = [1, 0]; this.next(); this.goal = `Survive ${this.waves} waves`; }
  next() { this.wave++; this.p = { x: 240, y: 180, inv: 1.5 }; this.shots = []; this.foes = Array.from({ length: Math.round((10 + this.wave * 6) * this.k) }, (_, i) => { const side = i % 4, u = this.R(); return { x: side === 0 ? 15 : side === 1 ? W - 15 : u * W, y: side === 2 ? 30 : side === 3 ? H - 15 : 30 + u * 320, sp: this.R.range(35, 60) * this.k, big: i % 9 === 0 }; }); this.ppl = Array.from({ length: 3 }, () => ({ x: this.R.range(60, 420), y: this.R.range(60, 320), a: this.R() * 6 })); }
  step(dt, i) {
    const p = this.p; p.inv -= dt; this.cd -= dt;
    p.x = clamp(p.x + i.x * 150 * dt, 10, W - 10); p.y = clamp(p.y + i.y * 150 * dt, 30, H - 10);
    let near = null, nd = 1e9; for (const f of this.foes) { const d = Math.hypot(f.x - p.x, f.y - p.y); if (d < nd) { nd = d; near = f; } }
    if (i.px != null && i.a) { const l = Math.hypot(i.px - p.x, i.py - p.y) || 1; this.aim = [(i.px - p.x) / l, (i.py - p.y) / l]; } else if (near) this.aim = [(near.x - p.x) / (nd || 1), (near.y - p.y) / (nd || 1)];
    if ((i.a || i.hit || i.auto) && this.cd <= 0) { this.shots.push({ x: p.x, y: p.y, vx: this.aim[0] * 420, vy: this.aim[1] * 420 }); this.cd = 0.11; this.sfx.push('shoot'); }
    for (const s of this.shots) { s.x += s.vx * dt; s.y += s.vy * dt; }
    for (const f of this.foes) {
      const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1; f.x += dx / d * f.sp * dt; f.y += dy / d * f.sp * dt;
      for (const s of this.shots) if (!s.dead && Math.abs(s.x - f.x) < 10 && Math.abs(s.y - f.y) < 10) { s.dead = f.dead = 1; this.score += 100; this.sfx.push('kill'); break; }
      if (!f.dead && d < 11 && p.inv <= 0) { if (this.lose('Overrun by robots')) { this.wave--; this.next(); } return; }
    }
    for (const h of this.ppl) { h.a += this.R.range(-2, 2) * dt; h.x = clamp(h.x + Math.cos(h.a) * 20 * dt, 20, W - 20); h.y = clamp(h.y + Math.sin(h.a) * 20 * dt, 40, H - 20); if (Math.hypot(h.x - p.x, h.y - p.y) < 14) { h.dead = 1; this.score += 1000; this.sfx.push('coin'); } }
    this.foes = this.foes.filter(f => !f.dead); this.ppl = this.ppl.filter(h => !h.dead); this.shots = this.shots.filter(s => !s.dead && s.x > 0 && s.x < W && s.y > 20 && s.y < H);
    if (!this.foes.length) { if (this.wave >= this.waves) this.end(true, 'Humanity endures'); else this.next(); }
  }
  bot() { const p = this.p; let x = (240 - p.x) * 0.004, y = (190 - p.y) * 0.004; for (const f of this.foes) { const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1; if (d < 120) { x += dx / d / d * 60 - dy / d / d * 25; y += dy / d / d * 60 + dx / d / d * 25; } } const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l, a: 1 }; }
  draw(g) {
    rect(g, '#000', 0, 0, W, H); g.strokeStyle = `hsl(${this.wave * 90},90%,55%)`; g.lineWidth = 3; g.strokeRect(3, 22, W - 6, H - 25);
    for (const h of this.ppl) sprite(g, ['.#.', '###', '.#.', '#.#'], h.x, h.y, 3, { '#': '#f9c' });
    for (const f of this.foes) sprite(g, ['.###.', '#o#o#', '#####', '.#.#.', '#...#'], f.x, f.y, f.big ? 3.4 : 2.6, { '#': f.big ? '#3c3' : '#e33', o: '#ff0' });
    for (const s of this.shots) line(g, `hsl(${(this.t * 900) % 360},100%,60%)`, [[s.x, s.y], [s.x - s.vx * 0.03, s.y - s.vy * 0.03]], 3);
    if (this.p.inv <= 0 || (this.t * 10 | 0) % 2) sprite(g, ['.#.', '###', '#.#', '.#.', '#.#'], this.p.x, this.p.y, 3, { '#': '#6cf' });
  }
  get status() { return `Wave ${this.wave}/${this.waves}`; }
}

// ---------------------------------------------------------------- Tempest
class Tempest extends Game {
  constructor(o) { super(o); this.n = 16; this.pos = 8; this.levels = o.easy ? 2 : 3; this.lv = 0; this.target = o.target || 0; this.lives = 4; this.next(); this.goal = this.target ? `Beat ${this.target.toLocaleString('en-US')}` : `Clear ${this.levels} webs`; }
  next() { this.lv++; this.shape = (this.lv - 1) % 3; this.left = Math.round((14 + this.lv * 6) * Math.min(1.2, this.k)); this.foes = []; this.shots = []; this.eshots = []; this.sp = 0; this.cd = 0; this.zap = 1; this.inv = 1; }
  rim(i, d = 0) { const a = (i / this.n) * 6.2832 + 1.5708; let r = 150; if (this.shape === 1) r = 120 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); if (this.shape === 2) r = 135 + Math.cos(a * 4) * 18; const s = 1 / (1 + d * 9); return [240 + Math.cos(a) * r * s * 1.25, 190 + Math.sin(a) * r * s]; }
  mid(l, d) { const a = this.rim(l, d), b = this.rim(l + 1, d); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
  get lane() { return ((Math.floor(this.pos) % this.n) + this.n) % this.n; }
  step(dt, i) {
    this.pos += i.x * 11 * dt; if (i.px != null && i.drag) this.pos += i.drag * 0.05; this.cd -= dt; this.inv -= dt;
    if ((i.a || i.hit || i.auto) && this.cd <= 0) { this.shots.push({ l: this.lane, d: 0 }); this.cd = 0.1; this.sfx.push('shoot'); }
    if ((i.y < -0.5 || i.alt) && this.zap && this.foes.length > 2) { this.zap = 0; this.score += this.foes.length * (this.target ? 6000 : 150); this.foes = []; this.eshots = []; this.sfx.push('power'); this.flash = 0.3; }
    this.flash = (this.flash || 0) - dt;
    if (this.left > 0 && (this.sp -= dt) <= 0) { this.left--; this.sp = this.R.range(0.35, 0.8) / this.k; this.foes.push({ l: this.R.int(this.n), d: 1, sp: this.R.range(0.13, 0.2) * this.k * (1 + this.lv * 0.08), tank: this.R() < 0.3, fl: 1 }); }
    for (const s of this.shots) { s.d += 2.2 * dt; for (const f of this.foes) if (!f.dead && !s.dead && f.l === s.l && Math.abs(f.d - s.d) < 0.08) { f.dead = s.dead = 1; this.score += this.target ? 12000 * (f.tank ? 1.5 : 1) : 150 * (f.tank ? 2 : 1); this.sfx.push('kill'); } }
    for (const f of this.foes) {
      if (f.dead) continue;
      if (f.d > 0) { f.d = Math.max(0, f.d - f.sp * dt); if (f.tank && this.R() < dt * 0.5 * this.k) this.eshots.push({ l: f.l, d: f.d }); if (!f.tank && (f.fl -= dt) < 0 && f.d < 0.8) { f.fl = 1.2; f.l = (f.l + 1) % this.n; } }
      else { if ((f.fl -= dt) < 0) { f.fl = 0.45; const df = ((this.lane - f.l + this.n + 8) % this.n) - 8; f.l = (f.l + Math.sign(df) + this.n) % this.n; } if (f.l === this.lane && this.inv <= 0) return this.die('Dragged down the well'); }
    }
    for (const s of this.eshots) { s.d -= 0.5 * dt; if (s.d <= 0) { s.dead = 1; if (s.l === this.lane && this.inv <= 0) return this.die('Hit by enemy fire'); } }
    this.foes = this.foes.filter(f => !f.dead); this.shots = this.shots.filter(s => !s.dead && s.d < 1); this.eshots = this.eshots.filter(s => !s.dead);
    if (this.target && this.score > this.target) { this.score = Math.max(this.score, 802488); return this.end(true, 'New high score'); }
    if (!this.left && !this.foes.length) { this.score += this.target ? 40000 : 2000; if (!this.target && this.lv >= this.levels) this.end(true, 'Webs cleared'); else this.next(); }
  }
  die(w) { if (this.lose(w)) { this.left += this.foes.length; this.foes = []; this.eshots = []; this.inv = 1.5; } }
  bot() { const f = [...this.foes].sort((a, b) => a.d - b.d)[0]; if (!f) return { x: 0, a: 1 }; if (this.foes.filter(f => f.d < 0.15).length > 2 && this.zap) return { x: 0, y: -1 }; const df = ((f.l - this.lane + this.n + 8) % this.n) - 8; return { x: Math.sign(df), a: 1 }; }
  draw(g) {
    rect(g, this.flash > 0 ? '#223' : '#000', 0, 0, W, H); const c = ['#33f', '#f33', '#fc0'][this.shape];
    for (let i = 0; i < this.n; i++) { line(g, c, [this.rim(i), this.rim(i, 1)], 1.5); line(g, c, [this.rim(i), this.rim(i + 1)], 2); }
    const l = this.lane; line(g, '#ff0', [this.rim(l, 1), this.rim(l), this.rim(l + 1), this.rim(l + 1, 1)], 2);
    const a = this.rim(l), b = this.rim(l + 1), m = this.mid(l, 0.03); if (this.inv <= 0 || (this.t * 10 | 0) % 2) line(g, '#ff0', [a, m, b, [(a[0] + b[0]) / 2 + ((a[0] + b[0]) / 2 - 240) * 0.06, (a[1] + b[1]) / 2 + ((a[1] + b[1]) / 2 - 190) * 0.06], a], 3);
    for (const f of this.foes) { const [x, y] = this.mid(f.l, f.d), s = 14 / (1 + f.d * 6); if (f.tank) line(g, '#c6f', [[x, y - s], [x + s, y], [x, y + s], [x - s, y], [x, y - s]]); else line(g, this.shape === 1 ? '#3f6' : '#f44', [[x - s, y - s / 2], [x + s, y + s / 2], [x + s, y - s / 2], [x - s, y + s / 2], [x - s, y - s / 2]]); }
    for (const s of this.shots) { const [x, y] = this.mid(s.l, s.d); circ(g, '#ff8', x, y, 3 / (1 + s.d * 3)); }
    for (const s of this.eshots) { const [x, y] = this.mid(s.l, s.d); circ(g, '#fff', x, y, 4 / (1 + s.d * 3)); }
  }
  get note() { return this.zap ? (this.touch ? 'Superzapper ready' : 'Superzapper ready · press Up') : ''; }
  get status() { return this.target ? `${Math.min(100, Math.floor(this.score / this.target * 100))}%` : `Web ${this.lv}/${this.levels}`; }
}

// ---------------------------------------------------------------- Adventure (Atari)
// A tiny kingdom of rooms on a 20x12 grid.
const ROOMS = {
  gold: { c: '#c8b020', m: ['####################', '#..................#', '#..................#', '#....###....###....#', '#....#........#....#', '#..................#', '#..................#', '#..................#', '#..................#', '#..................#', '#..................#', '#########..#########'], s: 'field' },
  field: { c: '#4a9a3a', m: ['#########..#########', '#..................#', '#..................#', '#..................#', '#..................#', '....................', '....................', '#..................#', '#..................#', '#..................#', '#..................#', '#########..#########'], n: 'gold', e: 'east', w: 'west', s: 'south' },
  east: { c: '#a05030', m: ['####################', '#..................#', '#..######..######..#', '#..#............#..#', '#..#..########..#..#', '......#......#.....#', '......#......#.....#', '#..#..###..###..#..#', '#..#............#..#', '#..##############..#', '#..................#', '####################'], w: 'field' },
  west: { c: '#606060', m: ['####################', '#..................#', '#.###############..#', '#.#.............#..#', '#.#..#########..#..#', '#.#..#.......#......', '#....#.......#......', '####.#..######..#..#', '#....#..........#..#', '#.###############..#', '#..................#', '####################'], e: 'field' },
  south: { c: '#5050a0', m: ['#########..#########', '#..................#', '#..................#', '#...####....####...#', '#..................#', '#..................#', '#..................#', '#...####....####...#', '#..................#', '#..................#', '#..................#', '####################'], n: 'field' },
  secret: { c: '#a040c0', m: ['####################', '#..................#', '#..................#', '#..................#', '#..................#', '#...................', '#...................', '#..................#', '#..................#', '#..................#', '#..................#', '####################'], e: 'south' },
};
class Adventure extends Game {
  constructor(o) { super(o); this.room = 'gold'; this.p = { x: 10, y: 6 }; this.hold = null; this.items = [{ k: 'sword', room: 'field', x: 5, y: 3 }, { k: 'key', room: 'east', x: 10, y: 6 }, { k: 'dot', room: 'west', x: 9, y: 6 }]; this.dragons = [{ room: 'south', x: 10, y: 8, c: '#d33' }, ...(o.easy ? [] : [{ room: 'east', x: 16, y: 3, c: '#3b3' }, { room: 'west', x: 3, y: 9.5, c: '#dd3' }])]; this.gate = !o.easy; if (o.easy) { this.items = this.items.filter(i => i.k !== 'key'); Object.assign(this.items[1], { room: 'east', x: 10, y: 6 }); } this.lives = 5; this.goal = 'Find the secret room'; this.inv = 0; }
  wall(x, y, room = this.room) { const cx = Math.floor(x), cy = Math.floor(y); if (room === 'south' && cy >= 5 && cy <= 6 && cx <= 0) return this.hold?.k !== 'dot'; if (room === 'field' && cx < 0 && this.gate) return true; if (cx < 0 || cx > 19 || cy < 0 || cy > 11) return false; return ROOMS[room].m[cy][cx] === '#'; }
  get hint() { if (this.room === 'secret') return this.o.egg ? 'Take the egg' : 'You found it! Walk to the centre'; if (this.hold?.k === 'dot') return 'Carry the dot through the left wall of the south room'; if (this.dragons.length && !this.armed) return 'Find the sword in the field below'; if (this.dragons.some(d => d.room === 'south')) return 'Slay the red dragon to the south'; if (this.dragons.length) return 'Hunt down the remaining dragons'; if (this.gate) return this.hold?.k === 'key' ? 'Take the black key to the western gate' : 'The black key lies in the eastern maze'; return `Find the grey dot in the ${this.o.easy ? 'eastern' : 'western'} catacombs`; }
  step(dt, i) {
    const p = this.p, sp = 7 * dt; this.inv -= dt; this.drop = (this.drop || 0) - dt;
    if (i.hit && this.hold) { Object.assign(this.hold, { room: this.room, x: p.x, y: p.y }); this.items.push(this.hold); this.hold = null; this.drop = 0.8; }
    const nx = p.x + i.x * sp, ny = p.y + i.y * sp;
    if (this.gate && this.room === 'field' && nx < 1 && this.hold?.k === 'key') { this.gate = false; this.hold = null; this.score += 500; this.sfx.push('power'); }
    if (!this.wall(nx + Math.sign(i.x) * 0.3, p.y)) p.x = nx; if (!this.wall(p.x, ny + Math.sign(i.y) * 0.3)) p.y = ny;
    const R = ROOMS[this.room];
    const go = (r, x, y) => { if (!r) { p.x = clamp(p.x, 0.3, 19.7); p.y = clamp(p.y, 0.3, 11.7); return; } this.room = r; p.x = x; p.y = y; this.sfx.push('blip'); };
    if (p.x < 0) go(this.room === 'south' ? 'secret' : R.w, 19.6, p.y); else if (p.x > 20) go(R.e, 0.4, p.y); else if (p.y < 0) go(R.n, p.x, 11.6); else if (p.y > 12) go(R.s, p.x, 0.4);
    if (this.room === 'secret') { if (Math.hypot(p.x - 8, p.y - 6) < 1.5) { this.score += 5000; this.end(true, this.o.egg ? 'The egg is yours' : 'Created by Warren Robinett'); } return; }
    for (const it of this.items) if (it.room === this.room && this.drop <= 0 && Math.hypot(it.x - p.x, it.y - p.y) < 0.9) { this.items.splice(this.items.indexOf(it), 1); if (it.k === 'sword') this.armed = true; else { if (this.hold) { Object.assign(this.hold, { room: this.room, x: p.x, y: p.y }); this.items.push(this.hold); this.drop = 0.8; } this.hold = it; } this.score += 250; this.sfx.push('coin'); break; }
    for (const d of this.dragons) {
      if (d.room !== this.room) continue; const dx = p.x - d.x, dy = p.y - d.y, l = Math.hypot(dx, dy) || 1, v = 2.6 * this.k * dt;
      d.x += dx / l * v; d.y += dy / l * v;
      if (l < (this.armed ? 1.4 : 0.7)) { if (this.armed) { d.dead = 1; this.score += 1000; this.sfx.push('kill'); } else if (this.inv <= 0) { if (this.lose('Swallowed by a dragon')) { this.room = 'gold'; p.x = 10; p.y = 6; this.inv = 2; } return; } }
    }
    this.dragons = this.dragons.filter(d => !d.dead);
  }
  bot() {
    const p = this.p; let goal;
    const it = k => this.items.find(i => i.k === k), dr = this.dragons.find(d => d.room === this.room) || this.dragons.find(d => !(this.gate && d.room === 'west'));
    if (this.room === 'secret') goal = { room: 'secret', x: 8, y: 6 };
    else if (this.hold?.k === 'dot') goal = { room: 'secret', x: 8, y: 6 };
    else if (dr && !this.armed) goal = it('sword');
    else if (dr) goal = dr;
    else if (this.gate) goal = this.hold?.k === 'key' ? { room: 'field', x: 0.5, y: 6 } : it('key');
    else goal = it('dot');
    let tx = goal.x, ty = goal.y;
    if (goal.room !== this.room) { const hop = this.room !== 'field' && !(this.room === 'south' && goal.room === 'secret') ? 'field' : goal.room === 'secret' ? 'south' : goal.room; const R = ROOMS[this.room]; const dir = this.room === 'south' && goal.room === 'secret' ? 'w' : ['n', 's', 'e', 'w'].find(d => R[d] === hop); [tx, ty] = { n: [10, -1], s: [10, 13], e: [21, 6], w: [-1, 6] }[dir]; }
    // breadth-first over cells
    const sx = clamp(Math.floor(p.x), 0, 19), sy = clamp(Math.floor(p.y), 0, 11), gx = clamp(Math.floor(tx), 0, 19), gy = clamp(Math.floor(ty), 0, 11);
    let wx = tx, wy = ty;
    if (sx !== gx || sy !== gy) {
      const prev = new Map([[sy * 20 + sx, -1]]), q = [sy * 20 + sx];
      while (q.length) { const c = q.shift(); if (c === gy * 20 + gx) break; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = c % 20 + a, y = ((c / 20) | 0) + b, n = y * 20 + x; if (x < 0 || y < 0 || x > 19 || y > 11 || prev.has(n) || this.wall(x + 0.5, y + 0.5)) continue; prev.set(n, c); q.push(n); } }
      let c = gy * 20 + gx; if (prev.has(c)) { while (prev.get(c) !== sy * 20 + sx) c = prev.get(c); wx = c % 20 + 0.5; wy = ((c / 20) | 0) + 0.5; if (Math.floor(wx) !== sx) wy = sy + 0.5; else wx = sx + 0.5; }
    }
    const dx = wx - p.x, dy = wy - p.y; return { x: Math.abs(dx) > 0.05 ? clamp(dx * 4, -1, 1) : 0, y: Math.abs(dy) > 0.05 ? clamp(dy * 4, -1, 1) : 0 };
  }
  draw(g) {
    const R = ROOMS[this.room], s = 24, oy = 36, X = x => x * s, Y = y => oy + y * s;
    rect(g, '#000', 0, 0, W, H); rect(g, this.room === 'west' ? '#222' : '#a8a8a8', 0, oy, W, 12 * s);
    R.m.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') rect(g, R.c, X(x), Y(y), s, s); }));
    if (this.room === 'gold') { rect(g, R.c, X(6), Y(1), 8 * s, 3 * s); for (let i = 0; i < 8; i += 2) rect(g, R.c, X(6 + i), Y(0.6), s, s); rect(g, '#000', X(9.3), Y(2.5), 1.4 * s, 1.5 * s); }
    if (this.room === 'south' && this.hold?.k === 'dot') rect(g, (this.t * 4 | 0) % 2 ? '#fff' : '#a8a8a8', 0, Y(5), s, 2 * s);
    if (this.room === 'field' && this.gate) for (let i = 0; i < 6; i++) rect(g, '#000', 4, Y(5) + i * 8, 14, 4);
    const item = (k, x, y) => { if (k === 'sword') { line(g, '#ee0', [[X(x) - 10, Y(y)], [X(x) + 10, Y(y)]], 4); line(g, '#ee0', [[X(x) + 4, Y(y) - 6], [X(x) + 10, Y(y)], [X(x) + 4, Y(y) + 6]], 3); } else if (k === 'key') { rect(g, '#000', X(x) - 9, Y(y) - 2, 18, 4); rect(g, '#000', X(x) - 9, Y(y) - 5, 7, 10); rect(g, '#000', X(x) + 5, Y(y), 4, 6); } else rect(g, this.room === 'west' ? '#777' : '#888', X(x) - 3, Y(y) - 3, 6, 6); };
    for (const it of this.items) if (it.room === this.room) item(it.k, it.x, it.y);
    for (const d of this.dragons) if (d.room === this.room) sprite(g, ['..###.', '.#####', '###...', '.####.', '...##.', '..###.', '.####.', '.####.', '..##..', '...#..', '..#...'], X(d.x), Y(d.y), 4, { '#': d.c });
    if (this.room === 'secret') { if (this.o.egg) { g.fillStyle = '#e8e8f0'; g.beginPath(); g.ellipse(X(8), Y(6), 16, 22, 0, 0, 7); g.fill(); } else for (let i = 0; i < 9; i++) rect(g, `hsl(${(this.t * 300 + i * 40) % 360},90%,60%)`, X(7.6), Y(2.4 + i * 0.8), 20, 14); }
    rect(g, R.c === '#606060' ? '#ccc' : R.c, X(this.p.x) - 7, Y(this.p.y) - 7, 14, 14);
    if (this.hold) item(this.hold.k, this.p.x + 0.7, this.p.y); if (this.armed) item('sword', this.p.x - 0.7, this.p.y);
  }
  get note() { return this.hint; }
  get status() { return this.hold ? `Holding ${this.hold.k}` : this.armed ? 'Armed' : ''; }
}

// ---------------------------------------------------------------- Daggorath: wireframe crawler
class Crawl extends Game {
  constructor(o) { super(o); this.depth = 0; this.max = o.easy ? 2 : 3; this.heart = 0; this.lives = 3; this.cool = 0; this.mv = 0; this.hurtT = 0; this.swT = 0; this.gen(); this.goal = 'Defeat the wizard on the lowest level'; }
  gen() {
    this.depth++; const n = this.n = 11, m = this.m = Array.from({ length: n * n }, () => 1), R = this.R;
    const carve = (x, y) => { m[y * n + x] = 0; for (const [a, b] of R.shuffle([[2, 0], [-2, 0], [0, 2], [0, -2]])) { const X = x + a, Y = y + b; if (X > 0 && Y > 0 && X < n - 1 && Y < n - 1 && m[Y * n + X]) { m[(y + b / 2) * n + x + a / 2] = 0; carve(X, Y); } } };
    carve(1, 1); for (let i = 0; i < 8; i++) { const x = 1 + R.int(n - 2), y = 1 + R.int(n - 2); if ((!m[y * n + x - 1] && !m[y * n + x + 1]) || (!m[(y - 1) * n + x] && !m[(y + 1) * n + x])) m[y * n + x] = 0; }
    this.p = { x: 1, y: 1, d: 1 }; if (m[n + 2]) this.p.d = 2; this.exit = { x: 9, y: 9 };
    const free = []; for (let i = 0; i < n * n; i++) if (!m[i] && (i % n) + ((i / n) | 0) > 7 && i !== 9 * n + 9) free.push(i); R.shuffle(free);
    const kinds = [['SPIDER', 2], ['VIPER', 3], ['GIANT', 4], ['BLOB', 3], ['WRAITH', 4]];
    this.foes = free.slice(0, 2 + this.depth).map((c, i) => { const [k, hp] = kinds[(i + this.depth - 1) % 5]; return { k, hp, x: c % n, y: (c / n) | 0, t: 1 }; });
    if (this.depth === this.max) this.foes.push({ k: 'WIZARD', hp: Math.round(7 * this.k), x: 9, y: 9, t: 1, boss: 1 });
    this.say = this.depth === this.max ? 'I DARE YE ENTER...' : `LEVEL ${this.depth}. FIND THE LADDER.`;
  }
  get dir() { return [[0, -1], [1, 0], [0, 1], [-1, 0]][this.p.d]; }
  solid(x, y) { return this.m[y * this.n + x] !== 0; }
  foeAt(x, y) { return this.foes.find(f => f.x === x && f.y === y); }
  path(sx, sy, tx, ty) { const n = this.n, prev = new Map([[sy * n + sx, -1]]), q = [sy * n + sx]; while (q.length) { const c = q.shift(); if (c === ty * n + tx) break; for (const d of [1, -1, n, -n]) if (!this.m[c + d] && !prev.has(c + d)) { prev.set(c + d, c); q.push(c + d); } } let c = ty * n + tx, len = 0; if (!prev.has(c) || c === sy * n + sx) return null; while (prev.get(c) !== sy * n + sx) { c = prev.get(c); len++; } return { x: c % n, y: (c / n) | 0, len }; }
  step(dt, i) {
    const p = this.p; this.cool -= dt; this.mv -= dt; this.heart = Math.max(0, this.heart - dt * 9); this.hurtT -= dt; this.swT -= dt;
    const [dx, dy] = this.dir;
    if (i.hit && this.cool <= 0) { this.cool = 0.28; this.swT = 0.15; this.heart += 5; const f = this.foeAt(p.x + dx, p.y + dy); this.sfx.push('swing'); if (f) { this.sfx.push('hit'); if (--f.hp <= 0) { this.foes.splice(this.foes.indexOf(f), 1); this.score += f.boss ? 5000 : 300; this.say = `${f.k} SLAIN!`; this.sfx.push('kill'); if (f.boss) return this.end(true, 'BEHOLD! DESTINY AWAITS!'); } } }
    if (this.mv <= 0 && (Math.abs(i.x) > 0.5 || Math.abs(i.y) > 0.5)) {
      this.mv = 0.2;
      if (Math.abs(i.x) > Math.abs(i.y)) p.d = (p.d + (i.x > 0 ? 1 : 3)) % 4;
      else { const s = i.y < 0 ? 1 : -1, x = p.x + dx * s, y = p.y + dy * s; if (!this.solid(x, y) && !this.foeAt(x, y)) { p.x = x; p.y = y; this.heart += 1.5; if (x === this.exit.x && y === this.exit.y && this.depth < this.max) { this.score += 1000; this.sfx.push('power'); this.heart *= 0.5; return this.gen(); } } }
    } else if (!i.x && !i.y) this.mv = Math.min(this.mv, 0.05);
    for (const f of this.foes) {
      if ((f.t -= dt) > 0) continue; const st = this.path(f.x, f.y, p.x, p.y); if (!st) continue;
      if (st.len === 0) { f.t = 1.1 / this.k; this.heart += f.boss ? 16 : 12; this.hurtT = 0.2; this.sfx.push('hurt'); this.say = `THE ${f.k} STRIKES!`; }
      else { f.t = f.boss ? 1.4 : 0.9; if (st.len < 6 && !this.foeAt(st.x, st.y)) { f.x = st.x; f.y = st.y; } }
    }
    if (this.heart >= 100) { if (this.lose('Your heart gave out')) { this.heart = 0; this.depth--; this.gen(); } }
  }
  bot() {
    const p = this.p; let tgt = this.exit; const adj = this.foes.find(f => Math.abs(f.x - p.x) + Math.abs(f.y - p.y) === 1);
    if (adj) tgt = adj; else if (this.depth === this.max) tgt = this.foes.find(f => f.boss);
    if (this.heart > 70 && !adj) return { x: 0, y: 0 };
    const st = this.path(p.x, p.y, tgt.x, tgt.y); if (!st) return {};
    const want = st.x > p.x ? 1 : st.x < p.x ? 3 : st.y > p.y ? 2 : 0;
    if (want !== p.d) return this.mv <= 0.02 ? { x: (want - p.d + 4) % 4 === 3 ? -1 : 1, y: 0 } : {};
    if (adj) return { hit: this.cool <= 0 };
    return this.mv <= 0.02 ? { x: 0, y: -1 } : {};
  }
  draw(g) {
    const inv = this.depth === this.max, bg = inv ? '#ddd' : '#000', fg = this.hurtT > 0 ? '#f44' : inv ? '#000' : '#eee';
    rect(g, bg, 0, 0, W, H); const cx = 240, cy = 158, S = d => 1 / (1 + d * 0.75), B = d => { const s = S(d); return [cx - 220 * s, cy - 145 * s, cx + 220 * s, cy + 145 * s]; };
    const [dx, dy] = this.dir; let x = this.p.x, y = this.p.y; const vis = [];
    for (let d = 0; d < 6; d++) {
      const [a, b, c, e] = B(d), [A, Bq, C, E] = B(d + 1);
      for (const s of [-1, 1]) { const X0 = s < 0 ? a : c, X1 = s < 0 ? A : C; if (this.solid(x - dy * s, y + dx * s)) { line(g, fg, [[X0, b], [X1, Bq], [X1, E], [X0, e], [X0, b]]); } else { line(g, fg, [[X0, Bq], [X1, Bq], [X1, E], [X0, E]]); } }
      vis.push([x, y, d]);
      if (this.solid(x + dx, y + dy)) { line(g, fg, [[A, Bq], [C, Bq], [C, E], [A, E], [A, Bq]]); break; }
      x += dx; y += dy;
    }
    for (const [vx, vy, d] of vis.reverse()) {
      const s = S(d + 0.5), fy = cy + 145 * s;
      if (vx === this.exit.x && vy === this.exit.y && this.depth < this.max) { g.strokeStyle = fg; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, fy - 8 * s, 60 * s, 14 * s, 0, 0, 7); g.stroke(); }
      const f = this.foeAt(vx, vy); if (!f) continue; const u = 90 * s, Y = fy - u * 0.6;
      const P = pts => line(g, fg, pts.map(([a, b]) => [cx + a * u, Y + b * u]), 2.5);
      if (f.k === 'SPIDER') { P([[-0.3, 0], [0, -0.25], [0.3, 0], [0, 0.25], [-0.3, 0]]); for (const k of [-1, 1]) for (let j = 0; j < 3; j++) P([[k * 0.2, 0], [k * 0.6, -0.4 + j * 0.2], [k * 0.8, 0.5]]); }
      else if (f.k === 'VIPER') P([[-0.6, 0.5], [0.4, 0.4], [-0.3, 0.1], [0.2, -0.3], [0, -0.6], [0.3, -0.5]]);
      else if (f.k === 'BLOB') P([[-0.7, 0.5], [-0.5, 0], [0, -0.3], [0.5, 0], [0.7, 0.5], [-0.7, 0.5]]);
      else { P([[-0.5, 0.6], [-0.2, -0.5], [0, -0.7], [0.2, -0.5], [0.5, 0.6], [-0.5, 0.6]]); P([[-0.2, -0.3], [-0.7, -0.6]]); P([[0.2, -0.3], [0.7, -0.6]]); if (f.boss) P([[-0.25, -0.6], [0, -1.3], [0.25, -0.6]]); P([[-0.1, -0.45], [0.1, -0.45]]); }
    }
    if (this.swT > 0) line(g, fg, [[340, 295], [250, 170]], 5);
    rect(g, fg, 0, 314, W, 2);
    const beat = 1 + Math.max(0, Math.sin(this.t * (5 + this.heart / 8))) * 0.3, hc = this.heart > 70 ? '#f44' : fg;
    heart(g, hc, 30, 338, 10 * beat);
    g.strokeStyle = fg; g.lineWidth = 2; g.strokeRect(54, 330, 250, 16); rect(g, hc, 57, 333, 244 * clamp(1 - this.heart / 100, 0, 1), 10);
    for (let i = 0; i < this.max; i++) { if (i < this.depth) rect(g, fg, 400 + i * 22, 330, 16, 16); else g.strokeRect(401 + i * 22, 331, 14, 14); }
    // a small map keeps this friendly
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) if (!this.solid(i, j)) rect(g, inv ? '#999' : '#555', 418 + i * 5, 252 + j * 5, 5, 5);
    rect(g, '#3c3', 418 + this.exit.x * 5, 252 + this.exit.y * 5, 5, 5); rect(g, '#f80', 418 + this.p.x * 5, 252 + this.p.y * 5, 5, 5);
  }
  get note() { return this.say; }
  get status() { return `Level ${this.depth}/${this.max}`; }
}

// ---------------------------------------------------------------- rhythm
const SONGS = { club: { bpm: 124, root: 57, prog: [0, 0, 5, 3], col: '#f4c' }, fitness: { bpm: 112, root: 52, prog: [0, 3, 4, 3], col: '#4cf' }, discovery: { bpm: 92, root: 50, prog: [0, 4, 5, 3], col: '#fc4' } };
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
class Rhythm extends Game {
  constructor(o) {
    super(o); const S = this.song = SONGS[o.song] || SONGS.club; this.beat = 60 / S.bpm; this.notes = []; this.lives = 0; this.hits = 0; this.combo = 0; this.best = 0; this.fx = [0, 0, 0, 0]; this.prev = [];
    const bars = o.easy ? 6 : 10; let l = 1;
    for (let b = 0; b < bars * 4; b++) { const pat = b % 8; if (pat === 7 || (b < 8 && b % 2)) continue; l = clamp(l + this.R.pick([-1, 1, 1, -1, 2, -2, 0]), 0, 3); this.notes.push({ t: 2 + b * this.beat, l, n: S.root + 12 + SCALE[(l * 2 + S.prog[(b >> 2) % 4]) % 8] }); if (b > 8 && this.R() < 0.25 * this.k && !o.easy) this.notes.push({ t: 2 + (b + 0.5) * this.beat, l: (l + 1) % 4, n: S.root + 12 + SCALE[(l * 2 + 1) % 8] }); }
    this.len = 2 + bars * 4 * this.beat + 1; this.need = Math.round(55 * clamp(this.k, 0.7, 1.2)); this.goal = `Hit ${this.need}% of the notes`; this.bi = -4; this.judge = '';
  }
  get laneW() { return this.touch ? 90 : 60; }
  laneX(l) { return 240 + (l - 1.5) * this.laneW; }
  laneAt(x) { return clamp(Math.floor((x - 240) / this.laneW + 2), 0, 3); }
  press(l) { this.fx[l] = 1; let best = null; for (const n of this.notes) if (!n.done && n.l === l && Math.abs(n.t - this.t) < 0.17 && (!best || Math.abs(n.t - this.t) < Math.abs(best.t - this.t))) best = n; if (!best) { this.combo = 0; return; } const d = Math.abs(best.t - this.t); best.done = 1; this.hits++; this.combo++; this.best = Math.max(this.best, this.combo); this.score += (d < 0.07 ? 300 : 150) * (1 + Math.floor(this.combo / 10)); this.judge = d < 0.07 ? 'PERFECT' : 'GOOD'; this.jt = 0.5; this.sfx.push(['note', best.n]); }
  step(dt, i) {
    const b = Math.floor((this.t - 2) / this.beat); if (b !== this.bi) { this.bi = b; this.sfx.push(['beat', this.song.root + SCALE[this.song.prog[(((b >> 2) % 4) + 4) % 4]] - 12, b]); }
    const cur = i.lanes || [i.x < -0.5, i.y > 0.5, i.y < -0.5, i.x > 0.5];
    for (let l = 0; l < 4; l++) { if (cur[l] && !this.prev[l]) this.press(l); this.fx[l] = Math.max(0, this.fx[l] - dt * 5); }
    this.prev = [...cur]; this.jt -= dt;
    for (const n of this.notes) if (!n.done && this.t - n.t > 0.17) { n.done = 2; this.combo = 0; this.judge = 'MISS'; this.jt = 0.4; }
    if (this.t > this.len) { const pc = Math.round(this.hits / this.notes.length * 100); this.end(pc >= this.need, `${pc}% of notes hit`); }
  }
  bot() { const lanes = [0, 0, 0, 0]; for (const n of this.notes) if (!n.done && Math.abs(n.t - this.t) < 0.02) lanes[n.l] = 1; return { lanes }; }
  draw(g) {
    rect(g, '#0a0614', 0, 0, W, H); const C = ['#f4c', '#4cf', '#6f6', '#fc4'], A = [Math.PI, Math.PI / 2, -Math.PI / 2, 0], X = l => this.laneX(l), hw = this.laneW / 2 - 4;
    const pulse = 1 - (((this.t - 2) / this.beat) % 1 + 1) % 1; g.globalAlpha = 0.15 * pulse; rect(g, this.song.col, 0, 0, W, H); g.globalAlpha = 1;
    for (let l = 0; l < 4; l++) {
      rect(g, '#ffffff10', X(l) - hw, 0, hw * 2, H); g.globalAlpha = 0.3 + this.fx[l] * 0.7; rect(g, C[l], X(l) - hw, 296, hw * 2, 8); g.globalAlpha = 0.12 * this.fx[l]; rect(g, C[l], X(l) - hw, 100, hw * 2, 200); g.globalAlpha = 1;
      g.save(); g.translate(X(l), 332); g.rotate(A[l]); poly(g, C[l], [[11, 0], [-8, -11], [-4, 0], [-8, 11]]); g.restore();
    }
    for (const n of this.notes) { if (n.done === 1) continue; const y = 300 - (n.t - this.t) * 220; if (y < -10 || y > H) continue; rect(g, n.done ? '#444' : C[n.l], X(n.l) - hw + 4, y - 7, hw * 2 - 8, 14); }
    rect(g, this.song.col, 0, 0, W * clamp(this.t / this.len, 0, 1), 4);
  }
  get note() { return [this.jt > 0 ? this.judge : '', this.combo > 2 ? `${this.combo} combo` : ''].filter(Boolean).join(' · '); }
  get status() { return `${this.hits}/${this.notes.length}`; }
}

// ---------------------------------------------------------------- fictional intrusion: rotate conduits to carry a signal
class Hack extends Game {
  constructor(o) { super(o); this.rounds = o.easy ? 1 : o.hard ? 3 : 2; this.round = 0; this.lives = 0; this.time = 90; this.gen(); this.goal = 'Rotate the conduits to connect the signal'; this.rep = 0; }
  gen() {
    this.round++; const n = this.n = this.round > 1 || this.o.hard ? 5 : 4, R = this.R; this.time = Math.max(this.time, 60);
    // carve a path from left edge to right edge
    for (;;) {
      const path = [[0, R.int(n)]], seen = new Set([path[0] + '']);
      const walk = () => { const [x, y] = path[path.length - 1]; if (x === n - 1 && path.length > n + 1) return true; for (const [a, b] of R.shuffle([[1, 0], [0, 1], [0, -1], [1, 0], [-1, 0]])) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= n || Y >= n || seen.has(X + ',' + Y)) continue; seen.add(X + ',' + Y); path.push([X, Y]); if (walk()) return true; seen.delete(X + ',' + Y); path.pop(); } return false; };
      if (!walk()) continue;
      const bit = (a, b) => (b[0] > a[0] ? 2 : b[0] < a[0] ? 8 : b[1] > a[1] ? 4 : 1);
      this.c = Array.from({ length: n * n }, () => ({ m: R.pick([3, 5, 6, 10, 12, 9, 7]), sol: 0 }));
      path.forEach((p, i) => { const m = (i ? bit(p, path[i - 1]) : 8) | (i < path.length - 1 ? bit(p, path[i + 1]) : 2); this.c[p[1] * n + p[0]] = { m, sol: m }; });
      this.sy = path[0][1]; this.ey = path[path.length - 1][1]; this.path = path; break;
    }
    for (const c of this.c) { const r = c.sol ? 1 + R.int(3) : R.int(4); for (let i = 0; i < r; i++) c.m = rot(c.m); if (c.sol && c.m === c.sol) c.m = rot(c.m); }
    this.cur = [0, this.sy]; this.flow(); this.wait = 0;
  }
  flow() { const n = this.n; this.lit = new Set(); let x = 0, y = this.sy, from = 8; this.ok = false; for (let i = 0; i < n * n; i++) { const c = this.c[y * n + x]; if (!(c.m & from)) return; this.lit.add(y * n + x); const out = [1, 2, 4, 8].find(b => b !== from && c.m & b); if (x === n - 1 && y === this.ey && c.m & 2) { this.ok = true; return; } if (out === 1) { y--; from = 4; } else if (out === 2) { x++; from = 8; } else if (out === 4) { y++; from = 1; } else { x--; from = 2; } if (x < 0 || y < 0 || x >= n || y >= n) return; } }
  get geo() { const s = Math.floor(310 / this.n); return { s, ox: 240 - s * this.n / 2, oy: 174 - s * this.n / 2 }; }
  turn(x, y) { const c = this.c[y * this.n + x]; c.m = rot(c.m); this.sfx.push('blip'); this.flow(); if (this.ok) { this.wait = 0.7; this.score += 1000 + Math.round(this.time) * 10; this.sfx.push('power'); } }
  step(dt, i) {
    if (this.wait > 0) { if ((this.wait -= dt) <= 0) { if (this.round >= this.rounds) this.end(true, 'ACCESS GRANTED'); else this.gen(); } return; }
    if ((this.time -= dt * this.k) <= 0) return this.end(false, 'Traced. The connection was cut.');
    const { s, ox, oy } = this.geo; this.rep -= dt;
    if (i.click && i.px != null) { const x = Math.floor((i.px - ox) / s), y = Math.floor((i.py - oy) / s); if (x >= 0 && y >= 0 && x < this.n && y < this.n) { this.cur = [x, y]; this.turn(x, y); } return; }
    if ((Math.abs(i.x) > 0.5 || Math.abs(i.y) > 0.5)) { if (this.rep <= 0) { this.rep = 0.16; this.cur = [clamp(this.cur[0] + Math.round(i.x), 0, this.n - 1), clamp(this.cur[1] + Math.round(i.y), 0, this.n - 1)]; } } else this.rep = 0;
    if (i.hit) this.turn(...this.cur);
  }
  bot() { if (this.wait > 0 || (this.bt = (this.bt || 0) + 1) % 6) return {}; const p = this.path.find(([x, y]) => this.c[y * this.n + x].m !== this.c[y * this.n + x].sol); if (!p) return {}; const { s, ox, oy } = this.geo; return { click: 1, px: ox + (p[0] + 0.5) * s, py: oy + (p[1] + 0.5) * s }; }
  draw(g) {
    rect(g, '#020a06', 0, 0, W, H); const { s, ox, oy } = this.geo;
    const iy = oy + (this.sy + 0.5) * s, ex = ox + s * this.n, ey = oy + (this.ey + 0.5) * s, ec = this.ok ? '#4f8' : '#f44';
    line(g, '#4f8', [[ox - 40, iy], [ox, iy]], 6); line(g, ec, [[ex, ey], [ex + 40, ey]], 6);
    poly(g, '#4f8', [[ox - 58, iy - 14], [ox - 36, iy], [ox - 58, iy + 14]]); circ(g, '#cfc', ox - 30 + (this.t * 40) % 28, iy, 4);
    // padlock at the far end
    rect(g, ec, ex + 40, ey - 4, 26, 20); g.strokeStyle = ec; g.lineWidth = 4; g.beginPath(); g.arc(ex + 53 + (this.ok ? 10 : 0), ey - 4 - (this.ok ? 6 : 0), 8, Math.PI, 0); g.stroke(); circ(g, '#020a06', ex + 53, ey + 6, 3.5);
    this.c.forEach((c, i) => { const x = ox + (i % this.n) * s, y = oy + ((i / this.n) | 0) * s, cx = x + s / 2, cy = y + s / 2, col = this.lit.has(i) ? '#4f8' : '#2a6a50'; rect(g, '#06200f', x + 2, y + 2, s - 4, s - 4); for (const [b, dx, dy] of [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]]) if (c.m & b) line(g, col, [[cx, cy], [cx + dx * s / 2, cy + dy * s / 2]], 7); circ(g, col, cx, cy, 6); });
    if (!this.touch) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(ox + this.cur[0] * s + 1, oy + this.cur[1] * s + 1, s - 2, s - 2); }
    rect(g, '#0a2a18', 20, 344, 440, 8); rect(g, this.time < 15 ? '#f44' : '#4f8', 20, 344, 440 * clamp(this.time / 90, 0, 1), 8);
  }
  get note() { return this.ok ? 'ACCESS GRANTED' : `Trace in ${Math.ceil(this.time)} s`; }
  get status() { return `Layer ${this.round}/${this.rounds}`; }
}
const rot = m => ((m << 1) | (m >> 3)) & 15;

// ---------------------------------------------------------------- find the hidden letters / the hidden signal
class Cipher extends Game {
  constructor(o) { super(o); this.word = o.word || 'TOMB'; this.i = 0; this.lives = 3; this.goal = 'Find each marked letter in order'; this.cols = 10; this.rows = 7; this.fill(); this.rep = 0; this.cur = [5, 3]; }
  fill() { this.grid = Array.from({ length: this.cols * this.rows }, () => 'ABCDEFGHIJKLMNOPQRSUVWXYZ'[this.R.int(25)]); const ch = this.word[this.i]; this.grid = this.grid.map(c => (c === ch ? 'E' : c)); this.at = this.R.int(this.grid.length); this.grid[this.at] = ch; for (let k = 0; k < 5; k++) { const j = this.R.int(this.grid.length); if (j !== this.at) this.grid[j] = ch; } }
  pos(i) { return [42 + (i % this.cols) * 44, 42 + ((i / this.cols) | 0) * 46]; }
  pick(i) { if (i === this.at) { this.i++; this.score += 500; this.sfx.push('coin'); if (this.i >= this.word.length) this.end(true, 'The hidden word is revealed'); else this.fill(); } else { this.bad = 0.3; this.sfx.push('hurt'); this.miss = (this.miss || 0) + 1; if (this.miss % 4 === 0) this.lose('Too many wrong letters'); } }
  step(dt, i) {
    this.bad -= dt; this.rep -= dt;
    if (i.click && i.px != null) { const x = Math.round((i.px - 42) / 44), y = Math.round((i.py - 42) / 46); if (x >= 0 && y >= 0 && x < this.cols && y < this.rows) { this.cur = [x, y]; this.pick(y * this.cols + x); } return; }
    if (Math.abs(i.x) > 0.5 || Math.abs(i.y) > 0.5) { if (this.rep <= 0) { this.rep = 0.12; this.cur = [clamp(this.cur[0] + Math.round(i.x), 0, this.cols - 1), clamp(this.cur[1] + Math.round(i.y), 0, this.rows - 1)]; } } else this.rep = 0;
    if (i.hit) this.pick(this.cur[1] * this.cols + this.cur[0]);
  }
  bot() { if ((this.bt = (this.bt || 0) + 1) % 30) return {}; const [px, py] = this.pos(this.at); return { click: 1, px, py }; }
  draw(g) {
    rect(g, this.bad > 0 ? '#3a1010' : '#1c150c', 0, 0, W, H);
    this.grid.forEach((c, i) => { const [x, y] = this.pos(i); text(g, c, x, y, '#d8c8a8', 28); if (i === this.at) { rect(g, this.bad > 0 ? '#3a1010' : '#1c150c', x + 2, y - 4, 7, 4); rect(g, '#fc6', x - 7, y + 15, 14, 3.5); } });
    if (!this.touch) { const [x, y] = this.pos(this.cur[1] * this.cols + this.cur[0]); g.strokeStyle = '#fff8'; g.lineWidth = 1.5; g.strokeRect(x - 19, y - 21, 38, 42); }
  }
  get note() { return `${[...this.word].map((c, i) => (i < this.i ? c : '_')).join(' ')}${this.i < this.word.length ? ` · find the notched ${this.word[this.i]}` : ''}`; }
  get status() { return `${this.i}/${this.word.length}`; }
}
class Scan extends Game {
  constructor(o) { super(o); this.lives = 0; this.c = { x: 240, y: 180 }; this.found = 0; this.need = 3; this.lock = 0; this.goal = o.title ? 'Lock on to three clear channels' : 'Search the terrain for three matching landmarks'; this.blobs = Array.from({ length: 40 }, () => [this.R() * W, this.R() * H, this.R.range(10, 50)]); this.place(); }
  place() { do { this.tg = { x: this.R.range(50, 430), y: this.R.range(50, 320) }; } while (Math.hypot(this.tg.x - this.c.x, this.tg.y - this.c.y) < 150); this.marks ||= []; }
  step(dt, i) {
    const c = this.c; if (i.px != null && i.a) { c.x += (i.px - c.x) * Math.min(1, dt * 10); c.y += (i.py - c.y) * Math.min(1, dt * 10); } else { c.x = clamp(c.x + i.x * 200 * dt, 10, W - 10); c.y = clamp(c.y + i.y * 200 * dt, 24, H - 10); }
    this.sig = clamp(1 - Math.hypot(c.x - this.tg.x, c.y - this.tg.y) / 260, 0, 1);
    if ((this.pt = (this.pt || 0) - dt) <= 0) { this.pt = 0.6 - this.sig * 0.5; this.sfx.push(['note', 60 + Math.round(this.sig * 24)]); }
    if (Math.hypot(c.x - this.tg.x, c.y - this.tg.y) < 16) { if ((this.lock += dt) > 0.6) { this.marks.push(this.tg); this.found++; this.lock = 0; this.score += 1000; this.sfx.push('power'); if (this.found >= this.need) this.end(true, 'Match found'); else this.place(); } } else this.lock = Math.max(0, this.lock - dt);
  }
  bot() { const dx = this.tg.x - this.c.x, dy = this.tg.y - this.c.y, l = Math.hypot(dx, dy) || 1; return l < 6 ? { x: 0, y: 0 } : { x: dx / l, y: dy / l }; }
  draw(g) {
    rect(g, '#041018', 0, 0, W, H); for (const [x, y, r] of this.blobs) { g.strokeStyle = '#0e3a44'; g.lineWidth = 1; for (let k = 1; k < 4; k++) { g.beginPath(); g.ellipse(x, y, r * k / 2, r * k / 3, x, 0, 7); g.stroke(); } }
    g.strokeStyle = '#0c2a33'; for (let x = 0; x < W; x += 40) line(g, '#0c2a33', [[x, 0], [x, H]], 1); for (let y = 0; y < H; y += 40) line(g, '#0c2a33', [[0, y], [W, y]], 1);
    for (const m of this.marks) poly(g, '#fc4', [[m.x, m.y - 11], [m.x + 3, m.y - 3], [m.x + 11, m.y], [m.x + 3, m.y + 3], [m.x, m.y + 11], [m.x - 3, m.y + 3], [m.x - 11, m.y], [m.x - 3, m.y - 3]]);
    if (this.sig > 0.8) { g.globalAlpha = (this.sig - 0.8) * 5; circ(g, '#fc4', this.tg.x, this.tg.y, 8); g.globalAlpha = 1; }
    const col = `hsl(${200 - this.sig * 160},90%,60%)`; g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(this.c.x, this.c.y, 16 + (1 - this.sig) * 20, 0, 7); g.stroke(); if (this.lock) { g.lineWidth = 5; g.beginPath(); g.arc(this.c.x, this.c.y, 16, 0, this.lock / 0.6 * 6.28); g.stroke(); }
    line(g, col, [[this.c.x - 26, this.c.y], [this.c.x + 26, this.c.y]], 1); line(g, col, [[this.c.x, this.c.y - 26], [this.c.x, this.c.y + 26]], 1);
    rect(g, '#123', 20, 8, 440, 8); rect(g, col, 20, 8, 440 * (this.sig || 0), 8);
  }
  get note() { const s = this.sig || 0; return `Signal ${Math.round(s * 100)}% · ${s > 0.93 ? 'hold steady' : s > 0.7 ? 'hot' : s > 0.4 ? 'warm' : 'cold'}`; }
  get status() { return `${this.found}/${this.need}`; }
}

// ---------------------------------------------------------------- tic-tac-toe against a machine that learns
const WINS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winner = b => { for (const [x, y, z] of WINS) if (b[x] && b[x] === b[y] && b[x] === b[z]) return b[x]; return b.every(Boolean) ? 'D' : 0; };
function best(b, me) { const op = me === 'X' ? 'O' : 'X'; const mm = (p, d, lo, hi) => { const w = winner(b); if (w) return w === 'D' ? 0 : w === me ? 10 - d : d - 10; let r = p === me ? -99 : 99; for (let i = 0; i < 9; i++) if (!b[i]) { b[i] = p; const v = mm(p === 'X' ? 'O' : 'X', d + 1, lo, hi); b[i] = 0; if (p === me) { r = Math.max(r, v); lo = Math.max(lo, r); } else { r = Math.min(r, v); hi = Math.min(hi, r); } if (lo >= hi) break; } return r; }; let bi = -1, bv = -99; for (const i of [4, 0, 2, 6, 8, 1, 3, 5, 7]) if (!b[i]) { b[i] = me; const v = mm(op, 1, bv, 99); b[i] = 0; if (v > bv) { bv = v; bi = i; } } return bi; }
class TTT extends Game {
  constructor(o) { super(o); this.lives = 0; this.b = Array(9).fill(0); this.games = 0; this.cur = 4; this.wait = 0; this.auto = 0; this.goal = 'Play, then let the computer play itself'; this.rep = 0; this.res = ''; }
  put(i, p) { this.b[i] = p; this.sfx.push('blip'); const w = winner(this.b); if (w) { this.res = w === 'D' ? 'WINNER: NONE' : `WINNER: ${w}`; this.games++; this.wait = this.auto ? 0.25 : 1.2; this.score += 100; } else if (!this.auto && p === 'X') this.wait = -0.4; }
  step(dt, i) {
    this.rep -= dt;
    if (this.wait > 0) { if ((this.wait -= dt) <= 0) { this.b = Array(9).fill(0); this.res = ''; if (this.games >= 1 && !this.auto) this.auto = 0.01; if (this.games > 7) this.end(true, 'WINNER: NONE'); } return; }
    if (this.wait < 0) { if ((this.wait += dt) >= 0) { this.wait = 0; this.put(best(this.b, 'O'), 'O'); } return; }
    if (this.auto) { if ((this.auto -= dt) <= 0) { this.auto = 0.07; const n = this.b.filter(Boolean).length; this.put(n === 0 ? this.R.int(9) : best(this.b, n % 2 ? 'O' : 'X'), n % 2 ? 'O' : 'X'); } return; }
    let pick = -1;
    if (i.click && i.px != null) { const x = Math.floor((i.px - 105) / 90), y = Math.floor((i.py - 45) / 90); if (x >= 0 && y >= 0 && x < 3 && y < 3) pick = y * 3 + x; }
    else { if (Math.abs(i.x) > 0.5 || Math.abs(i.y) > 0.5) { if (this.rep <= 0) { this.rep = 0.18; this.cur = clamp(((this.cur / 3) | 0) + Math.round(i.y), 0, 2) * 3 + clamp(this.cur % 3 + Math.round(i.x), 0, 2); } } else this.rep = 0; if (i.hit) pick = this.cur; }
    if (pick >= 0 && !this.b[pick]) this.put(pick, 'X');
  }
  bot() { if (this.auto || this.wait || (this.bt = (this.bt || 0) + 1) % 20) return {}; const i = best(this.b, 'X'); return { click: 1, px: 150 + (i % 3) * 90, py: 90 + ((i / 3) | 0) * 90 }; }
  draw(g) {
    rect(g, '#000814', 0, 0, W, H); const c = '#6cf';
    for (let i = 1; i < 3; i++) { line(g, c, [[105 + i * 90, 45], [105 + i * 90, 315]], 3); line(g, c, [[105, 45 + i * 90], [375, 45 + i * 90]], 3); }
    this.b.forEach((v, i) => {
      const x = 150 + (i % 3) * 90, y = 90 + ((i / 3) | 0) * 90;
      if (v === 'X') { line(g, '#fff', [[x - 24, y - 24], [x + 24, y + 24]], 6); line(g, '#fff', [[x + 24, y - 24], [x - 24, y + 24]], 6); }
      else if (v) { g.strokeStyle = '#fc6'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 26, 0, 7); g.stroke(); }
    });
    if (!this.auto && !this.touch) { g.strokeStyle = '#fff6'; g.lineWidth = 1; g.strokeRect(111 + (this.cur % 3) * 90, 51 + ((this.cur / 3) | 0) * 90, 78, 78); }
  }
  get note() { return this.res || (this.auto ? 'NUMBER OF PLAYERS: 0' : 'SHALL WE PLAY A GAME?'); }
  get status() { return this.auto ? 'Learning…' : 'Your move'; }
}

// pad: which touch controls a game needs ('lr', 'all' or 'none' when the screen itself is enough).
export const GAMES = {
  joust: { C: Joust, name: 'Joust', year: 1982, help: 'Left and right to steer. Tap or hold the button to flap. Hit rivals from above.', btn: 'Flap', pad: 'lr', slot: 0 },
  maze: { C: Maze, name: 'Pac-Man', year: 1980, help: 'Steer through the maze. Power pellets turn the ghosts blue.', touch: 'Swipe the maze or use the arrows. Power pellets turn the ghosts blue.', slot: 1 },
  galaga: { C: Galaga, name: 'Galaga', year: 1981, help: 'Move and hold fire.', touch: 'Drag on the screen or use the arrows to move.', btn: 'Fire', pad: 'lr', slot: 2 },
  robotron: { C: Robotron, name: 'Robotron 2084', year: 1982, help: 'Move and hold fire. Aim follows the nearest robot, or your pointer. Rescue the humans.', touch: 'Move with the arrows or drag on the screen. You aim at the nearest robot. Rescue the humans.', btn: 'Fire', slot: 3 },
  tempest: { C: Tempest, name: 'Tempest', year: 1981, help: 'Rotate around the rim and fire. Press up once per web for the Superzapper.', touch: 'Drag on the screen or use the arrows to rotate. Zap clears the web once.', btn: 'Zap', key: 'Fire', pad: 'lr', slot: 4 },
  adventure: { C: Adventure, name: 'Adventure', year: 1980, help: 'Walk over things to carry them. The button drops what you hold.', btn: 'Drop', slot: 5 },
  daggorath: { C: Crawl, name: 'Dungeons of Daggorath', year: 1982, help: 'Up and down to walk, left and right to turn, attack with the button. Rest if your heart races. The green square is the way down.', btn: 'Attack', slot: 6 },
  rhythm: { C: Rhythm, name: 'Rhythm', help: 'Press each arrow (or D F J K, or click a lane) as its note reaches the line.', touch: 'Tap each lane as its note reaches the line.', lanes: 1, slot: 7 },
  hack: { C: Hack, name: 'Override', help: 'Click a conduit, or move and press the button, to rotate it. Carry the signal from the arrow to the padlock.', touch: 'Tap a conduit to rotate it. Carry the signal from the arrow to the padlock.', btn: 'Rotate', point: 1, pad: 'none' },
  cipher: { C: Cipher, name: 'The Almanac', help: 'One copy of the letter has a tiny notch and a gold fleck beneath it. Select it.', btn: 'Select', point: 1, pad: 'none' },
  scan: { C: Scan, name: 'Scanner', help: 'Sweep the cursor toward the strongest signal and hold it there.', touch: 'Drag the cursor toward the strongest signal and hold it there.', btn: 'Hold', point: 1, pad: 'none' },
  ttt: { C: TTT, name: 'Tic-Tac-Toe', help: 'Take a square.', touch: 'Tap a square.', btn: 'Place', point: 1, pad: 'none' },
};
export function createGame(id, o = {}) { const G = GAMES[id]; const g = new G.C(o); g.id = id; g.def = G; return g; }
export function botInput(g) { return { x: 0, y: 0, ...g.bot() }; }
