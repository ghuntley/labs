// Wandering: CastleFrankenstein, DunGen, Maze, RawHide, Wenceslas, ElephantWalk, CharDemo.
import { Sim, inp, walk, drive, steer, steerDrive, dress, goTo, act, actStep, collide, nearest, topCam, Buffer } from '../sim.js';
import { G, T } from '../tuning.js';
import { clamp, damp, smooth, fbm, wrap, turnTo, dist, yawTo, TAU, fmtTime } from '../util.js';
import { MAPS } from '../data/maps.js';

// ------------------------------------------------------------------ grid helpers
export class Grid {
  constructor(rows, c) { this.rows = rows; this.H = rows.length; this.W = rows[0].length; this.c = c; }
  at(i, j) { return i < 0 || j < 0 || i >= this.W || j >= this.H ? '#' : this.rows[j][i]; }
  open(i, j) { return this.at(i, j) !== '#'; }
  wx(i) { return (i - this.W / 2 + .5) * this.c; } wz(j) { return (j - this.H / 2 + .5) * this.c; }
  ci(x) { return Math.floor(x / this.c + this.W / 2); } cj(z) { return Math.floor(z / this.c + this.H / 2); }
  free(x, z) { return this.open(this.ci(x), this.cj(z)); }
  cells(f = (ch) => ch !== '#') { const o = []; for (let j = 0; j < this.H; j++) for (let i = 0; i < this.W; i++) if (f(this.rows[j][i], i, j)) o.push([i, j]); return o; }
  /** breadth-first distances from a cell */
  flow(i, j) {
    const D = new Int16Array(this.W * this.H).fill(-1), q = [j * this.W + i]; D[q[0]] = 0;
    for (let k = 0; k < q.length; k++) { const c = q[k], x = c % this.W, y = (c / this.W) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + b) * this.W + x + a; if (this.open(x + a, y + b) && D[n] < 0) { D[n] = D[c] + 1; q.push(n); } } }
    return D;
  }
  /** next cell from (i,j) down a flow field */
  down(D, i, j) { let b = [i, j], bd = D[j * this.W + i]; if (bd < 0) return b; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = this.open(i + x, j + y) ? D[(j + y) * this.W + i + x] : -1; if (v >= 0 && v < bd) { bd = v; b = [i + x, j + y]; } } return b; }
  los(a, b) { const d = dist(a, b), n = Math.ceil(d / (this.c / 3)); for (let k = 1; k < n; k++) if (!this.free(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n)) return false; return true; }
  /** slide a circle along walls */
  move(e, dx, dz, r) {
    const ok = (x, z) => this.free(x - r, z - r) && this.free(x + r, z - r) && this.free(x - r, z + r) && this.free(x + r, z + r);
    if (ok(e.x + dx, e.z)) e.x += dx; if (ok(e.x, e.z + dz)) e.z += dz;
  }
  /** merged wall boxes along the boundary */
  walls(s, h, mat, o = {}) {
    const edge = (i, j) => !this.open(i, j) && [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([a, b]) => this.open(i + a, j + b));
    for (let j = -1; j <= this.H; j++) for (let i = -1; i <= this.W; i++) {
      if (!edge(i, j)) continue; let k = i; while (edge(k + 1, j)) k++;
      s.box((this.wx(i) + this.wx(k)) / 2, h / 2, this.wz(j), (k - i + 1) * this.c, h, this.c, mat, o); i = k;
    }
  }
}

function dungeon(s, g, h, fps) {
  s.world = { env: 'dungeon', shadow: 30, people: true, ground: { flat: 'flag', size: 300, mat: { color: 0x9a948c } }, lamps: [], weather: 'motes' };
  g.walls(s, h, 'castle', { o: { color: 0xa8a098 } });
  if (fps) s.box(0, h + .25, 0, g.W * g.c + 6, .5, g.H * g.c + 6, 'castle', { o: { color: 0x605850 }, noShadow: true });
  let n = 0;
  for (const [i, j] of g.cells()) {
    const ch = g.at(i, j), x = g.wx(i), z = g.wz(j);
    if (ch === 'w') s.box(x, .03, z, g.c, .06, g.c, '#1c4a6a', { rough: .08, metal: .6, noShadow: true });
    if (ch === 'g') s.prop('potted', x + g.c * .3, z + g.c * .3, { s: g.c / 2.4 });
    if (ch === 't') { s.box(x, .02, z, g.c * .8, .04, g.c * .8, '#c89a30', { rough: .3, metal: 1, noShadow: true }); }
    if (!g.open(i, j - 1) && (i * 7 + j * 3) % 5 === 0) {
      const tz = z - g.c / 2, ty = Math.min(2, h - .5); s.prop('torch', x, tz + .03, { y: ty, s: 1.5 });
      s.add({ x, y: ty + .75, z: tz + .48, emit: { k: 'fire', s: .35, rate: 10 }, halo: { c: '#ff9030', s: 2.5, k: 1 } });
      if (n++ % 2 === 0) s.world.lamps.push({ x, y: 2.8, z: tz + 1, I: 35, d: 18 });
    }
  }
}

// ------------------------------------------------------------------ CastleFrankenstein
export class Castle extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.castle, g = this.g = new Grid(MAPS.CastleFrankenstein, K.cellM); this.goal = this.n(K.monsters, 1); this.song = 'castle';
    dungeon(this, g, 4.5, true);
    this.world.head = { I: 90, d: 60, a: .8, y: 2.2, ty: 1, c: 0xffd8a0 }; this.world.carry = { I: 14, d: 22, c: 0xffc890 }; this.world.envOver = { env: 1.8, I: 1.1, look: { exp: 1.7, fog: [.006, 0, 0, 100] } };
    this.me = this.add({ x: g.wx(1), z: g.wz(4), ry: Math.PI / 2, pitch: 0 }); this.setHp(K.hp);
    const D = g.flow(1, 4), spots = g.cells((c, i, j) => c !== '#' && D[j * g.W + i] > 8);
    this.foes = [];
    for (let k = 0; k < this.goal; k++) {
      const [i, j] = this.quick ? [6, 4] : spots.splice(this.r.int(0, spots.length - 1), 1)[0];
      this.foes.push(this.add({ p: ['brute', 'ghoul', 'goblin'][k % 3], x: g.wx(i), z: g.wz(j), hx: g.wx(i), hz: g.wz(j), ax: k & 1, hp: this.quick ? 1 : 2, cd: 1, wind: 0, lo: k > 3 }));
    }
    this.left = this.goal; this.cd = 0; this.buf = new Buffer(250);
    this.cam = { mode: 'fps', e: this.me, h: 1.7, fov: 70 }; this.ctl = { stick: true, a: 'Cast', look: true, fps: true }; this.peer = { p: 'knight' };
    this.mini = { g }; this.hint = 'Clear the castle of its ten monsters. Watch the map in the corner.';
  }
  step(dt, I) {
    const g = this.g, me = this.me, x0 = me.x, z0 = me.z;
    drive(me, dt, I, { speed: 7, turn: 2.6 }); me.pitch = clamp(me.pitch - I.ly, -.5, .5);
    let dx = me.x - x0, dz = me.z - z0; if (I.strafe) { dx -= Math.cos(me.ry) * I.strafe * 5 * dt; dz += Math.sin(me.ry) * I.strafe * 5 * dt; }
    me.x = x0; me.z = z0; g.move(me, dx, dz, .4);
    this.cd -= dt; if (I.pa || I.click) this.buf.press(this.t);
    const fx = Math.sin(me.ry), fz = Math.cos(me.ry);
    this.recoil = damp(this.recoil || 0, 0, 10, dt);
    const tip = [me.x + fx * 1.6 - fz * .5, 1.2, me.z + fz * 1.6 + fx * .5];
    this.orb ||= this.add({ halo: { c: '#80c0ff', s: .18, k: 3 } }); [this.orb.x, this.orb.y, this.orb.z] = tip; this.orb.halo.s = .14 + this.recoil * .4;
    if (this.buf.take(this.t, this.cd <= 0) || (I.a && this.cd <= -.15)) {
      this.cd = .35; this.recoil = 1; this.sfx('cast');
      let hit = null, bd = 1e9;
      for (const f of this.foes) { if (f.dying) continue; const d = dist(f, me), e = Math.abs(wrap(yawTo(me, f) - me.ry)); if (e < Math.max(.1, Math.atan(1 / d)) + (I.touch ? T.aimAssistDeg * Math.PI / 180 : 0) && d < bd && g.los(me, f)) { bd = d; hit = f; } }
      let end = 40; if (hit) end = bd; else for (let d = 1; d < 40; d += .5) if (!g.free(me.x + fx * d, me.z + fz * d)) { end = d; break; }
      const p = hit ? [hit.x, 1.2, hit.z] : [me.x + fx * end, 1.6, me.z + fz * end];
      this.fx('beam', 0, 0, 0, { a: tip, b: p, c: '#80c0ff', w: .06, life: .15 }); this.fx('burst', ...p, { c: '#80c0ff', n: 14 }); this.fx('flash', ...p, { c: '#80c0ff' });
      if (hit) { hit.flash = 1; hit.hp--; hit.seen = true; this.sfx('hit'); if (hit.hp <= 0) { hit.dying = true; hit.clip = 'die'; hit.ct = 0; hit.over = undefined; this.left--; this.award(100, hit); this.sfx('kill'); this.stop(); } }
    }
    for (const f of this.foes) {
      if (f.dying) { f.ct += dt; if (f.ct > 3) f.dead = true; continue; }
      const d = dist(f, me), see = d < 22 && g.los(me, f); f.hide = d > 45;
      if (see && !this.quick) {
        if (!f.seen) { f.seen = true; this.sfx('growl', .6); }
        if (f.wind > 0) { f.wind -= dt; f.speed = 0; f.flash = .3; if (f.wind <= 0) { act(f, 'cross', .5); f.cd = 1.4; if (d < 2.6) this.hurt(1, 'The castle\'s creatures overwhelmed you. Keep your distance and cast.'); } }
        else if (d > 1.8) { const ox = f.x, oz = f.z; goTo(f, me, 3.2, dt, 1.7); const nx = f.x - ox, nz = f.z - oz; f.x = ox; f.z = oz; g.move(f, nx, nz, .35); f.hx = f.x; f.hz = f.z; }
        else { f.speed = 0; f.ry = yawTo(f, me); if ((f.cd -= dt) <= 0) { f.wind = T.telegraphSec; this.sfx('growl'); } }
        f.over = 'reach';
      } else {
        f.over = undefined; const o = Math.sin(this.t / 2) * 1.2, tx = f.hx + (f.ax ? o : 0), tz = f.hz + (f.ax ? 0 : o);
        if (g.free(tx, tz)) { f.speed = Math.hypot(tx - f.x, tz - f.z) / dt; if (f.speed > .1) f.ry = turnTo(f.ry, Math.atan2(tx - f.x, tz - f.z), 5 * dt); f.x = tx; f.z = tz; } else f.speed = 0;
      }
      actStep(f, dt);
    }
    this.foes = this.foes.filter(f => !f.dead); this.progress = 1 - this.left / this.goal;
    if (!this.left) { this.score += Math.max(0, Math.round(1000 - this.t * 5)); this.win(`Castle cleared in ${fmtTime(this.t)}.`, this.par(this.t, this.K.par)); }
  }
  hud() { return [['Enemy', this.left], ['Time', fmtTime(this.t)]]; }
  bot() { return huntBot(this); }
}
function huntBot(s) {
  const g = s.g, me = s.me, i = g.ci(me.x), j = g.cj(me.z);
  if (!s.D || s.t - s.Dt > .5) { s.D = g.flow(i, j); s.Dt = s.t; }
  let f = null, bd = 1e9; for (const q of s.foes) if (!q.dying) { const d = s.D[g.cj(q.z) * g.W + g.ci(q.x)]; if (d >= 0 && d < bd) { bd = d; f = q; } }
  if (!f) return inp();
  if (g.los(me, f) && dist(me, f) < 25) { const st = steerDrive(me, f); return inp({ x: st.x, y: dist(me, f) > 8 ? st.y * .7 : 0, pa: Math.abs(st.err) < .06 && s.cd <= 0 }); }
  if (s.tf !== f || s.t - s.tt > 1) { s.F = g.flow(g.ci(f.x), g.cj(f.z)); s.tf = f; s.tt = s.t; }
  const [a, b] = g.down(s.F, i, j); return inp(steerDrive(me, { x: g.wx(a), z: g.wz(b) }));
}

// ------------------------------------------------------------------ DunGen
export class DunGen extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.dungen, g = this.g = new Grid(MAPS.DunGen, K.cellM); this.goal = this.n(K.monsters, 1);
    dungeon(this, g, 1.6, false); this.world.carry = { I: 40, d: 20, c: 0xffc890 }; this.world.envOver = { I: 2.2, env: 2.2, look: { exp: 1.8, fog: [0, 0, 0, 100] } };
    this.ci = 1; this.cj = 4; this.dir = [1, 0];
    this.me = this.add({ p: 'knight', x: g.wx(1), z: g.wz(4), ry: Math.PI / 2, hold: 'sword', holdRx: 1.1 }); this.setHp(K.hp);
    const D = g.flow(1, 4), spots = g.cells((c, i, j) => c !== '#' && D[j * g.W + i] > 6);
    this.foes = [];
    for (let k = 0; k < this.goal; k++) { const [i, j] = this.quick ? [4, 4] : spots.splice(this.r.int(0, spots.length - 1), 1)[0]; this.foes.push(this.add({ p: k % 3 ? 'goblin' : 'ghoul', i, j, x: g.wx(i), z: g.wz(j), lo: true, s: 1.2, wind: 0 })); }
    this.left = this.goal; this.mv = 0; this.mt = 1; this.cd = 0; this.buf = new Buffer(250);
    this.cam = { mode: 'follow', e: this.me, yaw: Math.PI, dist: 17, pitch: 1.05, h: 0, fov: 50 }; this.ctl = { stick: true, a: 'Attack' }; this.peer = { p: 'warrior' }; this.mini = { g };
    this.hint = 'Step through the dungeon and strike the monster in front of you.';
  }
  foeAt(i, j) { return this.foes.find(f => !f.dying && f.i === i && f.j === j); }
  step(dt, I) {
    const g = this.g, me = this.me, K = this.K; this.mv -= dt; this.cd -= dt;
    let d = Math.abs(I.x) > .4 || Math.abs(I.y) > .4 ? (Math.abs(I.x) > Math.abs(I.y) ? [Math.sign(I.x), 0] : [0, -Math.sign(I.y)]) : null;
    if (d && this.mv <= 0) {
      this.dir = d; me.ry = Math.atan2(d[0], d[1]); const i = this.ci + d[0], j = this.cj + d[1];
      if (this.foeAt(i, j)) this.buf.press(this.t);
      else if (g.open(i, j)) { this.ci = i; this.cj = j; this.mv = K.stepSec * 1.3; }
      else { // turn grace: slip into a nearby opening
        for (const s of [1, -1]) { const a = this.ci + d[1] * s, b = this.cj + d[0] * s; if (g.open(a, b) && g.open(a + d[0], b + d[1]) && !this.foeAt(a, b)) { this.ci = a; this.cj = b; this.mv = K.stepSec * 1.3; break; } }
      }
    }
    if (I.pa || I.click) this.buf.press(this.t);
    if (this.buf.take(this.t, this.cd <= 0)) {
      this.cd = .3; act(me, 'slash', .5); this.sfx('swing');
      let f = this.foeAt(this.ci + this.dir[0], this.cj + this.dir[1]);
      if (!f) f = this.foes.find(q => !q.dying && Math.abs(q.i - this.ci) + Math.abs(q.j - this.cj) === 1);
      if (f) { me.ry = yawTo(me, f); f.dying = true; f.clip = 'die'; f.ct = 0; this.left--; this.award(100, f); this.sfx('kill'); this.stop(T.killStopMs); this.shake(.3); this.fx('burst', f.x, 1, f.z, { c: '#ff8060', n: 20 }); }
    }
    const sp = g.c / (K.stepSec * 1.3), ry = me.ry; goTo(me, { x: g.wx(this.ci), z: g.wz(this.cj) }, sp, dt); me.ry = ry; if (me.speed) me.speed = 5;
    if (me.actLen) me.ct += dt; actStep(me, dt);
    if ((this.mt -= dt) <= 0) {
      this.mt = .7; const D = g.flow(this.ci, this.cj);
      for (const f of this.foes) {
        if (f.dying || this.quick) continue; const dd = D[f.j * g.W + f.i];
        if (dd === 1) { if (f.wind) { f.wind = 0; act(f, 'cross', .5); this.hurt(1, 'The dungeon dwellers wore you down. Strike first.'); } else { f.wind = 1; f.ry = yawTo(f, me); this.sfx('growl', .5); } continue; }
        f.wind = 0; let n;
        if (dd > 0 && dd < 5) n = g.down(D, f.i, f.j); else { const r = this.r.int(0, 3); n = [f.i + [1, -1, 0, 0][r], f.j + [0, 0, 1, -1][r]]; }
        if (g.open(n[0], n[1]) && !this.foeAt(n[0], n[1]) && !(n[0] === this.ci && n[1] === this.cj)) [f.i, f.j] = n;
      }
    }
    for (const f of this.foes) {
      if (f.dying) { f.ct += dt; if (f.ct > 2) f.dead = true; continue; }
      goTo(f, { x: g.wx(f.i), z: g.wz(f.j) }, 4, dt); actStep(f, dt); f.hide = dist(f, me) > 40;
      if (f.wind) { f.flash = .4; this.circle(f.x, .1, f.z, .9, '#ff4030', .08, 16); }
    }
    this.foes = this.foes.filter(f => !f.dead);
    this.circle(g.wx(this.ci + this.dir[0]), .08, g.wz(this.cj + this.dir[1]), .5, '#60c0ff', .05, 4);
    this.progress = 1 - this.left / this.goal;
    if (!this.left) { this.score += Math.max(0, Math.round(1000 - this.t * 5)); this.win(`Dungeon cleared in ${fmtTime(this.t)}.`, this.par(this.t, K.par)); }
  }
  hud() { return [['Enemy', this.left], ['Time', fmtTime(this.t)]]; }
  bot() {
    const g = this.g, D = g.flow(this.ci, this.cj); let f = null, bd = 1e9;
    for (const q of this.foes) if (!q.dying) { const d = D[q.j * g.W + q.i]; if (d >= 0 && d < bd) { bd = d; f = q; } }
    if (!f) return inp(); if (bd <= 1) return inp({ pa: this.cd <= 0 });
    const [a, b] = g.down(g.flow(f.i, f.j), this.ci, this.cj); return inp({ x: a - this.ci, y: this.cj - b });
  }
}

// ------------------------------------------------------------------ Maze
export function makeMaze(n, r) {
  const S = n * 2 + 1, m = Array.from({ length: S }, () => Array(S).fill('#')), st = [[1, 1]]; m[1][1] = '.';
  while (st.length) {
    const [i, j] = st[st.length - 1], o = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([a, b]) => m[j + b]?.[i + a] === '#');
    if (!o.length) { st.pop(); continue; }
    const [a, b] = r.pick(o); m[j + b / 2][i + a / 2] = m[j + b][i + a] = '.'; st.push([i + a, j + b]);
  }
  return m.map(r => r.join(''));
}
/** Maze.HC's depth-first solver: up, right, down, left. Returns the visited order. */
export function solveMaze(g, i, j, ti, tj) {
  const seen = new Set([j * g.W + i]), st = [[i, j, 0]], order = [], D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  while (st.length) {
    const c = st[st.length - 1]; if (c[0] === ti && c[1] === tj) return { order, path: st.map(q => [q[0], q[1]]) };
    if (c[2] > 3) { st.pop(); continue; }
    const [a, b] = D[c[2]++], x = c[0] + a, y = c[1] + b, k = y * g.W + x;
    if (g.open(x, y) && !seen.has(k)) { seen.add(k); st.push([x, y, 0]); order.push([x, y]); }
  }
  return { order, path: [] };
}
export class Maze extends Sim {
  constructor(o) {
    super(o); const n = this.n(G.maze.cells, 3), g = this.g = new Grid(makeMaze(n, this.r), 2.5);
    this.world = { env: 'golden', shadow: 45, ground: { flat: 'cobble', size: 400 }, envOver: { az: 60, el: 30 } };
    g.walls(this, 2.2, 'grass', { o: { color: 0x5a9a48, tile: 1.2, bump: 2.5, macro: true } });
    for (const [i, j] of g.cells((c, i, j) => c === '#' && (i + j) % 2 === 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => g.open(i + a, j + b)))) this.prop('bush', g.wx(i), g.wz(j), { y: 1.9, s: 1.3, sy: .5, ry: i * 3 + j, lod: 1, noShadow: true });
    this.box(0, -.6, 0, 400, 1, 400, 'grass', { o: { color: 0x6a9a50 } });
    dress(this, ['oak', 'oak2', 'bush'], 80, n * 2.5 * 1.5 + 6, 120);
    this.me = this.add({ p: 'pilgrim', x: g.wx(1), z: g.wz(1), s: 1.3 });
    this.exit = [g.W - 2, g.H - 2]; this.goalE = this.add({ m: 'gem', x: g.wx(this.exit[0]), y: 1.5, z: g.wz(this.exit[1]), s: 2, tint: '#ffc040', halo: { c: '#ffc040', s: 5 } });
    this.cam = { mode: 'follow', e: this.me, yaw: Math.PI, dist: 22, pitch: 1.1, h: 0, fov: 50 };
    this.ctl = { stick: true, a: 'Solve', b: 'Overview' }; this.peer = { p: 'pilgrim2', s: 1.3 }; this.used = 0; this.mini = { g };
    this.D = g.flow(...this.exit); this.d0 = this.D[g.W + 1];
    this.hint = 'Find the golden gem. Solve runs the original depth-first search to show the way.';
  }
  step(dt, I) {
    const g = this.g, me = this.me, x0 = me.x, z0 = me.z;
    walk(me, dt, I, { speed: 8, camYaw: Math.PI }); const dx = me.x - x0, dz = me.z - z0; me.x = x0; me.z = z0; g.move(me, dx, dz, .45);
    // corner assist keeps walking through doorways smooth
    const ci = g.ci(me.x), cj = g.cj(me.z);
    if (Math.abs(dx) > 1e-4 && Math.abs(dz) < 1e-4) me.z = damp(me.z, g.wz(cj), 6, dt); if (Math.abs(dz) > 1e-4 && Math.abs(dx) < 1e-4) me.x = damp(me.x, g.wx(ci), 6, dt);
    this.goalE.ry += dt * 2; this.goalE.y = 1.5 + Math.sin(this.t * 3) * .2;
    if (I.pa || I.rclick) { const [a, b] = I.rclick && g.free(I.gx, I.gz) ? [g.ci(I.gx), g.cj(I.gz)] : [ci, cj]; this.sol = solveMaze(g, a, b, ...this.exit); this.sk = 0; this.used++; this.sfx('chime'); }
    if (I.pb) { this.over = !this.over; this.cam = this.over ? topCam(g.W * g.c, g.H * g.c, 1.3) : { mode: 'follow', e: me, yaw: Math.PI, dist: 22, pitch: 1.1, h: 0, fov: 50 }; }
    if (this.sol) {
      this.sk += dt * 120; const S = this.sol;
      if (this.sk < S.order.length) for (let k = Math.max(0, this.sk - 150 | 0); k < this.sk; k++) { const [a, b] = S.order[k]; this.line([g.wx(a), .3, g.wz(b)], [g.wx(a), .6, g.wz(b)], '#60a0ff', .3); }
      else { if (!S.beep) { S.beep = 1; this.sfx('beep'); } for (let k = 1; k < S.path.length; k++) this.line([g.wx(S.path[k - 1][0]), .4, g.wz(S.path[k - 1][1])], [g.wx(S.path[k][0]), .4, g.wz(S.path[k][1])], '#ffc040', .15); if (this.sk > S.order.length + 900) this.sol = null; }
    }
    this.progress = clamp(1 - this.D[cj * g.W + ci] / this.d0, 0, 1);
    if (dist(me, this.goalE) < 1.5) { this.score = Math.max(100, Math.round(1500 - this.t * 10 - this.used * 200)); this.fx('burst', me.x, 1.5, me.z, { n: 30, s: 2 }); this.win(`Out of the maze in ${fmtTime(this.t)}.`, Math.max(1, this.par(this.t, G.maze.par) - (this.used ? 1 : 0))); }
  }
  hud() { return [['Time', fmtTime(this.t)], ['Hints', this.used]]; }
  bot() { const g = this.g, [a, b] = g.down(this.D, g.ci(this.me.x), g.cj(this.me.z)); return inp(steer(this.me, { x: g.wx(a), z: g.wz(b) }, Math.PI, 0)); }
}

// ------------------------------------------------------------------ RawHide
export class RawHide extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.rawhide, M = this.M = K.mapM / 2 * 1.4; this.song = 'rawhide';
    this.total = this.n(K.cattle, 6); this.goal = this.n(K.goal, 3);
    // the original 1000x1000 range with a 320x200 corral in the upper left
    const S = 2 * M / 1000; this.cx = -M + 320 * S * 1.1; this.cz = -M + 200 * S * 1.5; this.gate = [this.cx - 16, this.cx - 3];
    const ph = this.r() * 6; this.river = z => M * .45 + Math.sin(z * .06 + ph) * 8;
    const h = (x, z) => { const d = Math.abs(x - this.river(z)); return -1.6 * (1 - smooth((d - 2) / 5)) + .6 + smooth((Math.max(Math.abs(x), Math.abs(z)) - M - 5) / 100) * fbm(x * .01, z * .01) * 70; };
    this.world = { env: 'golden', shadow: 50, people: true, ground: { h, kind: 'dry', size: 600, mask: (x, z) => (x < this.cx && z < this.cz ? .8 : 0) }, water: { y: -.4, size: 400, scale: .5, flow: [0, 2] }, envOver: { az: 150, el: 22 } };
    const fence = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 3); for (let i = 0; i < n; i++) { const t = (i + .5) / n; this.prop('fence', x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, { ry: -Math.atan2(z1 - z0, x1 - x0) }); } };
    fence(this.cx, -M, this.cx, this.cz); fence(-M, this.cz, this.gate[0], this.cz); fence(this.gate[1], this.cz, this.cx, this.cz);
    fence(-M, -M, M, -M); fence(-M, M, M, M); fence(-M, -M, -M, M); fence(M, -M, M, M);
    for (const x of this.gate) this.prop('flag', x, this.cz, { tint: '#e04030', s: 1.3 });
    this.prop('barn', -M + 8, -M + 8, { ry: .6 }); this.add({ m: 'windmill', x: -M + 22, y: .6, z: -M + 4, spin: 1.5 }); this.prop('trough', -M + 14, -M + 16); this.prop('hay', -M + 4, -M + 18); this.prop('hay', -M + 5.5, -M + 19);
    // waterfall cliff where the river enters
    const rx = this.river(-M); for (let i = -3; i <= 3; i++) this.prop('boulder', rx + i * 5, -M - 8, { s: 3, y: 2 }); this.add({ x: rx, y: 8, z: -M - 3, emit: { k: 'spray', s: 4, rate: 50, vy: 0, vz: 3 } });
    dress(this, ['oak', 'acacia', 'bush', 'rock2', 'drytuft'], 200, M * 1.05, M * 3, { avoid: (x, z) => Math.max(Math.abs(x), Math.abs(z)) < M + 4 });
    dress(this, ['drytuft', 'flowers'], 300, 0, M * 1.3, { s0: 1, s1: 2 });
    this.herd = []; const groups = [[.1, .1], [.75, -.6], [.75, .6], [-.1, .75], [-.7, .6], [.2, -.6]].map(([x, z]) => this.quick ? { x: this.cx - 9, z: this.cz + 8 } : { x: (x + this.r.sym(.1)) * M, z: (z + this.r.sym(.1)) * M });
    for (let i = 0; i < this.total; i++) { const c = groups[i % 6]; this.herd.push(this.add({ m: i % 4 ? 'ox' : 'cow', noShadow: i % 2 === 1, x: clamp(c.x + this.r.sym(7), -M + 2, M - 2), z: clamp(c.z + this.r.sym(this.quick ? 2 : 7), -M + 2, M - 2), y: .6, vx: 0, vz: 0, ry: this.r() * 6, gait: 3, drive: 0, b: (i + 6) % this.total, ph: this.r() * 6 })); }
    this.me = this.add({ m: 'horse', x: this.quick ? this.cx - 9 : 0, z: this.quick ? this.cz + 22 : M * .6, y: .6, ry: Math.PI, gait: 2.2, parts: [{ p: 'peasant', x: 0, y: .72, z: -.05, over: 'ride', clip: 'idle' }] });
    this.inn = 0; this.cam = { mode: 'follow', e: this.me, yaw: Math.PI, dist: 26, pitch: .85, h: 0, fov: 50, k: 5 };
    this.ctl = { stick: true, a: 'Yee-haw' }; this.peer = { m: 'horse', gait: 2.2 }; this.whoop = 0;
    this.hint = 'Ride behind the herd to push it through the gate of the corral in the upper left.'; this.say('Corral the cattle. The corral is in the upper left.', 3.5);
  }
  inside(e) { return e.x < this.cx && e.z < this.cz; }
  fenceHit(e, ox, oz) {
    const inGate = e.x > this.gate[0] && e.x < this.gate[1];
    if ((oz < this.cz) !== (e.z < this.cz) && e.x < this.cx && !inGate) { e.z = oz; e.vz *= -.5; }
    if ((ox < this.cx) !== (e.x < this.cx) && e.z < this.cz) { e.x = ox; e.vx *= -.5; }
  }
  step(dt, I) {
    const me = this.me, M = this.M, ox = me.x, oz = me.z;
    let J = I; if (I.has && I.down && !I.x && !I.y) J = steer(me, { x: I.gx, z: I.gz }, Math.PI, 1.5);
    walk(me, dt, J, { speed: 15, camYaw: Math.PI, bounds: [-M + 1, M - 1, -M + 1, M - 1] }); this.fenceHit(me, ox, oz); me.y = Math.max(-.3, this.h(me.x, me.z));
    this.whoop -= dt; if (I.pa && this.whoop < -2) { this.whoop = 1; this.sfx('yeehaw'); this.fx('ring', me.x, 1, me.z, { s: 8 }); }
    const R = this.whoop > 0 ? 20 : 13; let inn = 0;
    const gx = (this.gate[0] + this.gate[1]) / 2;
    for (let i = 0; i < this.herd.length; i++) {
      const a = this.herd[i], b = this.herd[a.b];
      if (this.r() < dt / 5) a.b = ((i % 6) + 6 * this.r.int(0, Math.floor(this.herd.length / 6) - 1)) % this.herd.length;
      if (a.in) { inn++; a.vx = damp(a.vx, Math.sin(this.t * .3 + i) * .8, 2, dt); a.vz = damp(a.vz, Math.cos(this.t * .2 + i) * .8, 2, dt); }
      else {
        let dx = a.x - me.x, dz = a.z - me.z; const d = Math.hypot(dx, dz) || 1;
        if (d < R) { const f = (1 - d / R) * 30; a.vx += dx / d * f * dt; a.vz += dz / d * f * dt; if (d < R * .75) { a.drive = 6; if (!b.in && b.drive <= 0 && this.r() < dt * 2) b.drive = 3; } }
        // spooked cattle remember the way home for a while
        if ((a.drive -= dt) > 0 || (Math.abs(a.x - gx) < 10 && a.z - this.cz < 14)) {
          const wide = a.x > this.cx - 1 && a.z < this.cz + 6, tx = wide ? this.cx + 6 : gx, tz = wide ? this.cz + 10 : a.z > this.cz + 10 && Math.abs(a.x - gx) > 8 ? this.cz + 8 : this.cz - 6;
          const gd = Math.hypot(tx - a.x, tz - a.z) || 1; a.vx = damp(a.vx, (tx - a.x) / gd * 5.5, 2.5, dt); a.vz = damp(a.vz, (tz - a.z) / gd * 5.5, 2.5, dt);
        }
        if (!b.in && !(a.drive > 0)) { dx = b.x - a.x; dz = b.z - a.z; const e = Math.hypot(dx, dz) || 1, s = clamp((e - 6) * .08, -1, 1.5); a.vx += (dx / e * s + (b.vx - a.vx) * .8) * dt; a.vz += (dz / e * s + (b.vz - a.vz) * .8) * dt; }
        a.vx += this.r.sym(4) * dt; a.vz += this.r.sym(4) * dt;
        const wet = Math.abs(a.x - this.river(a.z)) < 4, max = wet ? 3.5 : 7, sp = Math.hypot(a.vx, a.vz); if (sp > max) { a.vx *= max / sp; a.vz *= max / sp; }
        a.vx *= 1 - .9 * dt; a.vz *= 1 - .9 * dt;
      }
      const px = a.x, pz = a.z; a.x += a.vx * dt; a.z += a.vz * dt;
      if (Math.abs(a.x) > M - 1.5) { a.x = px; a.vx *= -1; } if (Math.abs(a.z) > M - 1.5) { a.z = pz; a.vz *= -1; }
      if (a.in) { if (a.x > this.cx - 1.5 || a.z > this.cz - 1.5) { a.x = Math.min(a.x, this.cx - 1.5); a.z = Math.min(a.z, this.cz - 1.5); a.vx = -Math.abs(a.vx) - .5; a.vz = -Math.abs(a.vz) - .5; } }
      else { this.fenceHit(a, px, pz); if (this.inside(a) && a.z < this.cz - 1) { a.in = true; this.award(20); if (this.t - (this.mooT || 0) > .4) { this.mooT = this.t; this.sfx('moo'); } } }
      a.speed = Math.hypot(a.vx, a.vz); if (a.speed > .3) a.ry = turnTo(a.ry, Math.atan2(a.vx, a.vz), 5 * dt); a.y = Math.max(-.6, this.h(a.x, a.z));
    }
    this.inn = inn; this.progress = inn / this.goal; this.tag('Corral', gx, 6, this.cz, 'deed');
    if (inn >= this.goal) { this.score += Math.max(0, Math.round(1500 - this.t * 6)); this.win(`${inn} head in the corral after ${fmtTime(this.t)}.`, this.par(this.t, this.K.par)); }
  }
  hud() { return [['Corralled', `${this.inn}/${this.goal}`], ['Outside', this.total - this.inn], ['Time', fmtTime(this.t)]]; }
  bot() {
    const me = this.me, gate = { x: (this.gate[0] + this.gate[1]) / 2, z: this.cz - 6 };
    if (!this.mark || this.mark.in || this.t > this.markT || (this.mark.drive > 2 && this.t > this.markT - 4)) { this.mark = nearest(this.herd, me, a => !a.in && a.drive <= 0) || nearest(this.herd, me, a => !a.in); this.markT = this.t + 5; }
    const a = this.mark; if (!a) return inp();
    const d = dist(a, gate) || 1; let p = { x: clamp(a.x + (a.x - gate.x) / d * 5, -this.M + 2, this.M - 2), z: clamp(a.z + (a.z - gate.z) / d * 5, -this.M + 2, this.M - 2) };
    if (this.inside(me)) p = { x: gate.x, z: this.cz + 6 }; else if (me.x > this.cx && p.x < this.cx && me.z < this.cz + 2) p = { x: this.cx + 4, z: this.cz + 6 };
    return inp({ ...steer(me, p), pa: dist(me, a) < 15 });
  }
}

// ------------------------------------------------------------------ Wenceslas
export class Wenceslas extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.wenceslas; this.song = 'wenceslas'; this.goal = this.n(K.peasants, 1);
    const h = (x, z) => (fbm(x * .05, z * .05, 2, 8) - .5) * .8 + smooth((Math.hypot(x, z) - 40) / 80) * fbm(x * .01, z * .01) * 50;
    this.world = { env: 'snownight', shadow: 40, weather: 'snow', ground: { h, kind: 'snow', size: 400 }, lamps: [{ x: 0, y: 3, z: 5, I: 14, d: 20 }], carry: { I: 5, d: 12, c: 0xffd090 }, minLamps: 1 };
    this.prop('cabin', 0, 0, { s: 1.3 }); this.add({ x: 2.1, y: 7.3, z: -1, emit: { k: 'smoke', s: .6, rate: 4, dark: .4 } }); this.add({ x: 0, y: 2, z: 4, halo: { c: '#ffa040', s: 5, k: 1 } });
    this.door = { x: 0, z: 4.5 }; this.obs = [{ x: 0, z: 0, r: 3.8 }];
    dress(this, ['snowpine'], 160, 36, 110, { s0: 1, s1: 1.8, avoid: (x, z) => z > 25 && Math.abs(x) < 45 && z < 70 });
    const spot = (r0, r1) => { const a = this.r() * TAU, d = this.r.range(r0, r1); return { x: Math.sin(a) * d * 1.2, z: Math.cos(a) * d * .85 }; };
    this.trees = [];
    for (let i = 0; i < K.trees; i++) { const p = spot(14, 28); const t = this.add({ m: 'snowpine', ...p, y: h(p.x, p.z), s: .7, ry: i }); this.trees.push(t); this.obs.push({ ...p, r: 1 }); }
    this.folk = [];
    for (let i = 0; i < this.goal; i++) { const p = this.quick ? { x: 4, z: 12 } : spot(16, 30); this.folk.push(this.add({ p: i % 2 ? 'peasant2' : 'peasant', ...p, y: h(p.x, p.z), ry: this.r() * 6, over: 'shiver', lo: i > 4, follow: -1 })); }
    this.me = this.add({ p: 'king', x: 0, z: 7, y: h(0, 7) }); this.steps = []; this.saved = 0; this.last = { x: 0, z: 7 };
    this.cam = { mode: 'follow', e: this.me, yaw: Math.PI, dist: 20, pitch: .8, h: 0, fov: 50, k: 5 };
    this.ctl = { stick: true, a: 'Light tree' }; this.peer = { p: 'knight' };
    this.card = { text: '"Mark my footsteps, my good page; tread thou in them boldly."', ref: 'Good King Wenceslas' };
    this.hint = 'Walk near freezing peasants so they follow your warm footsteps home, or light a tree beside them.';
  }
  save(f, how) { f.safe = how; f.over = 'cheer'; f.speed = 0; this.saved++; this.award(100, f); this.sfx('chime'); this.fx('burst', f.x, 1.5, f.z, { c: '#ffb050', n: 20 }); if (how === 'home') this.after(1.2, () => { f.hide = true; }); }
  step(dt, I) {
    const me = this.me, K = this.K; if (this.t > 6) this.card = null;
    walk(me, dt, I, { speed: 7.5, camYaw: Math.PI, bounds: [-38, 38, -28, 28] }); collide(me, this.obs); me.y = this.h(me.x, me.z);
    if (dist(me, this.last) > .9) { this.steps.push({ x: me.x, z: me.z, y: me.y, t: this.t, n: this.sn = (this.sn || 0) + 1 }); this.last = { x: me.x, z: me.z }; this.fx('mark', me.x, me.y, me.z, { s: .5, c: 0x8090b0 }); }
    const life = K.stepSec * 1.5; this.steps = this.steps.filter(s => this.t - s.t < life);
    for (const s of this.steps) { const k = 1 - (this.t - s.t) / life; this.line([s.x - .15, s.y + .08, s.z], [s.x + .15, s.y + .08, s.z], k > .5 ? '#ffb040' : '#a05020', .12 * k + .04); }
    const tree = nearest(this.trees, me, t => !t.lit); this.prompt = tree && dist(tree, me) < 4 ? 'Light the tree' : '';
    if (I.pa) { if (this.prompt) { tree.lit = true; tree.m = 'deadtree'; this.add({ x: tree.x, y: tree.y + .5, z: tree.z, emit: { k: 'burn', s: 2.2, rate: 25 }, halo: { c: '#ff8030', s: 12, k: 1, y: 2 } }); this.sfx('fire'); this.fx('burst', tree.x, 2, tree.z, { c: '#ff8030', n: 30, s: 2 }); } else this.sfx('no'); }
    for (const f of this.folk) {
      if (f.safe) continue;
      const fire = this.trees.find(t => t.lit && dist(t, f) < 7);
      if (fire) { if (goTo(f, fire, 3, dt, 2.5) < 3.5) this.save(f, 'fire'); }
      else {
        if (f.follow < 0) { const s = this.steps.find(s => dist(s, f) < 3.5); if (s || dist(f, me) < 3.5) { f.follow = s ? s.n : this.sn || 0; f.over = undefined; this.sfx('pick'); } }
        if (f.follow >= 0) {
          let s = this.steps.find(s => s.n >= f.follow);
          if (!s && dist(f, me) > 12) { f.follow = -1; f.over = 'shiver'; }
          else { const tgt = s && dist(f, me) > 2.5 ? s : me; if (goTo(f, tgt, 6.5, dt, tgt === me ? 2 : 0) < .6 && s) f.follow = s.n + 1; }
        } else { f.ry += Math.sin(this.t * .5 + f.x) * dt * .5; f.x = clamp(f.x + Math.sin(f.ry) * .5 * dt, -38, 38); f.z = clamp(f.z + Math.cos(f.ry) * .5 * dt, -28, 28); f.speed = .5; }
        if (dist(f, this.door) < 4.5 || dist(f, { x: 0, z: 0 }) < 6.5) this.save(f, 'home');
      }
      collide(f, this.obs); f.y = this.h(f.x, f.z);
      if (!f.safe && f.follow < 0) this.tag('❄', f.x, 2.6, f.z, 'ally');
    }
    this.progress = this.saved / this.goal;
    if (this.saved >= this.goal) { this.score += Math.max(0, Math.round(1000 - this.t * 6)); this.win(`Every peasant is warm after ${fmtTime(this.t)}.`, this.par(this.t, K.par)); }
  }
  hud() { return [['Freezing peasants', this.goal - this.saved], ['Time', fmtTime(this.t)]]; }
  bot() {
    const me = this.me, lost = nearest(this.folk, me, f => !f.safe && f.follow < 0), tail = this.folk.filter(f => !f.safe && f.follow >= 0);
    if (lost && (tail.length < 3)) {
      const t = nearest(this.trees, lost, t => !t.lit);
      if (t && dist(t, lost) < 6 && !this.quick) return inp({ ...steer(me, t, Math.PI, 2), pa: dist(t, me) < 3.5 });
      return inp(steer(me, lost));
    }
    const far = tail.some(f => dist(f, me) > 14);
    if (far && dist(me, this.door) > 5) return inp();
    const p = me.z < 3 && Math.abs(me.x) < 8 ? { x: me.x < 0 ? -8 : 8, z: 6 } : { x: 0, z: 5.5 };
    return inp(steer(me, p, Math.PI, .5));
  }
}

// ------------------------------------------------------------------ ElephantWalk
export class Elephant extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.elephant; this.goal = this.n(K.fruit, 1); this.song = 'elephant';
    const h = (x, z) => (fbm(x * .03, z * .03, 3, 4) - .5) * 2 - 3 * (1 - smooth((Math.hypot(x - 18, z + 10) - 5) / 8)) + smooth((Math.hypot(x, z) - 50) / 100) * fbm(x * .01, z * .01) * 60;
    this.world = { env: 'warm', shadow: 35, ground: { h, kind: 'dry', size: 500 }, water: { y: -1.2, size: 60, x: 18, z: -10, follow: false, scale: .4 } };
    dress(this, ['acacia'], 40, 30, 110, { avoid: (x, z) => z > 15 && Math.abs(x) < 50 }); dress(this, ['drytuft', 'bush', 'rock1'], 300, 3, 60, { avoid: (x, z) => h(x, z) < -.8 });
    this.me = this.add({ m: 'elephant', x: 0, z: 10, ry: Math.PI, gait: 1.6 }); this.fruit = []; this.got = 0;
    for (let i = 0; i < this.goal; i++) {
      const a = i / this.goal * TAU + .4, d = 22 + (i % 2) * 10; let x = Math.sin(a) * d, z = Math.cos(a) * d; if (this.quick) { x = 0; z = 0; }
      if (h(x, z) < -.5) x -= 20;
      this.prop(i % 2 ? 'acacia' : 'olive', x + 2, z - 6, { s: .9 });
      this.fruit.push(this.add({ m: 'apple', x, y: h(x, z) + 1.6, z, s: 5, halo: { c: '#ff6040', s: 3, k: 1 } }));
    }
    this.cam = { mode: 'follow', e: this.me, yaw: Math.PI, dist: 14, pitch: .45, h: 2, fov: 55 }; this.ctl = { stick: true, a: 'Trumpet' }; this.peer = { m: 'elephant', gait: 1.6 };
    this.hint = 'Lumber around the savanna and gather the fruit.';
  }
  step(dt, I) {
    const me = this.me; walk(me, dt, I, { speed: 7, camYaw: Math.PI, bounds: [-45, 45, -45, 45] }); me.y = this.h(me.x, me.z);
    me.rz = Math.sin(8 * this.t) / 4 * .25 * clamp(me.speed / 4, .2, 1); // the original's rocking gait
    if (I.pa) { this.sfx('trumpet'); this.fx('ring', me.x, me.y + 3, me.z, { s: 3 }); this.shake(.15); }
    for (const f of this.fruit) {
      if (f.dead) continue; f.ry += dt * 2;
      if (dist(f, me) < 2 * T.pickupMul) { f.dead = true; this.got++; this.award(100, f); this.sfx('pick'); this.fx('burst', f.x, f.y, f.z, { c: '#ff7050', n: 20 }); if (this.got % 3 === 0) this.sfx('trumpet'); }
      else if (dist(f, me) > 15) this.tag('●', f.x, f.y + 2, f.z, 'foe');
    }
    this.progress = this.got / this.goal;
    if (this.got >= this.goal) { this.score += Math.max(0, Math.round(800 - this.t * 10)); this.win(`A well-fed elephant in ${fmtTime(this.t)}.`, this.par(this.t, this.K.par)); }
  }
  hud() { return [['Fruit', `${this.got}/${this.goal}`], ['Time', fmtTime(this.t)]]; }
  bot() { const f = nearest(this.fruit, this.me); return f ? inp(steer(this.me, f)) : inp(); }
}

// ------------------------------------------------------------------ CharDemo
export class CharDemo extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.chardemo; this.goal = this.n(K.gems, 1);
    // CharDemo.HC grows twenty islands by random walks, then forests them
    const W = this.W = 80, H = this.H = 60, m = this.map = new Uint8Array(W * H), r = this.r;
    const walkFill = (x, y, n, v) => { for (let k = 0; k < n; k++) { m[y * W + x] = v; x = clamp(x + r.int(-1, 1), 2, W - 3); y = clamp(y + r.int(-1, 1), 2, H - 3); } };
    for (let i = 0; i < 20; i++) walkFill(r.int(8, W - 8), r.int(8, H - 8), 500, 1);
    for (let i = 0; i < 60; i++) { let k; let t = 0; do k = r.int(0, W * H - 1); while (m[k] !== 1 && t++ < 100); walkFill(k % W, (k / W) | 0, 30, 2); }
    const C = this.C = 2, at = (x, z) => { const i = clamp((x / C + W / 2) | 0, 0, W - 1), j = clamp((z / C + H / 2) | 0, 0, H - 1); return m[j * W + i]; };
    // blurred height so the islands look natural in 3D
    const bl = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) s += m[clamp(j + b, 0, H - 1) * W + clamp(i + a, 0, W - 1)] ? 1 : 0; bl[j * W + i] = s / 25; }
    const h = (x, z) => { const u = clamp(x / C + W / 2 - .5, 0, W - 1.01), v = clamp(z / C + H / 2 - .5, 0, H - 1.01), i = u | 0, j = v | 0, fu = u - i, fv = v - j, q = (bl[j * W + i] * (1 - fu) + bl[j * W + i + 1] * fu) * (1 - fv) + (bl[(j + 1) * W + i] * (1 - fu) + bl[(j + 1) * W + i + 1] * fu) * fv; return q * 9 - 3; };
    this.world = { env: 'day', shadow: 50, ground: { h, kind: 'grass', size: 700, over: { sand: 1.5 } }, water: { y: 0 } };
    const P = (i, j) => ({ x: (i - W / 2 + .5) * C, z: (j - H / 2 + .5) * C });
    const land = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = m[j * W + i], p = P(i, j); if (v === 2 && r() < .3 && h(p.x, p.z) > .5) this.prop(r() < .6 ? 'palm' : 'pine', p.x, p.z, { s: r.range(.5, .8), ry: r() * 6, lod: 1 }); if (v && h(p.x, p.z) > 1) land.push(p); }
    for (const [x, z, w, d] of [[0, -H, W * C, 1], [0, H, W * C, 1], [-W, 0, 1, H * C], [W, 0, 1, H * C]]) this.box(x, .3, z, w, 1.2, d, '#a02020');
    this.me = this.add({ m: 'sailboat', x: 0, z: 0, s: .6, tint: '#f0e0c0' }); this.at = at;
    this.gems = []; for (let i = 0; i < this.goal; i++) { const p = this.quick ? { x: 10, z: 0 } : land.length ? r.pick(land) : { x: r.sym(60), z: r.sym(40) }; this.gems.push(this.add({ m: 'gem', x: p.x, z: p.z, y: Math.max(0, h(p.x, p.z)) + 3, s: 3, tint: ['#ff4060', '#40c0ff', '#60ff80', '#ffc040'][i % 4], halo: { c: '#ffffff', s: 6, k: .6 } })); }
    this.got = 0; this.ascii = !!o.ascii; this.cam = { mode: 'follow', e: this.me, yaw: Math.PI, dist: 40, pitch: .9, h: 0, fov: 50 };
    this.ctl = { stick: true, a: 'Text view' }; this.peer = { m: 'sailboat', s: .6 }; this.hint = 'Explore the random-walk islands. Switch to the original character view at any time.';
  }
  step(dt, I) {
    const me = this.me; if (I.pa) { this.ascii = !this.ascii; this.sfx('click'); }
    const land = this.h(me.x, me.z) > 0; walk(me, dt, I, { speed: land ? 12 : 20, camYaw: Math.PI, bounds: [-78, 78, -58, 58] });
    me.y = damp(me.y, Math.max(0, this.h(me.x, me.z)), 8, dt); me.emit = !land && me.speed > 3 ? { k: 'wake', s: 3, rate: 10, back: 2 } : null;
    for (const g of this.gems) { if (g.dead) continue; g.ry += dt * 2; if (dist(g, me) < 5) { g.dead = true; this.got++; this.award(100, g); this.sfx('pick'); this.fx('burst', g.x, g.y, g.z, { c: g.tint, n: 24, s: 2 }); } else this.tag('◆', g.x, g.y + 4, g.z, 'deed'); }
    this.progress = this.got / this.goal;
    if (this.got >= this.goal) { this.score += Math.max(0, Math.round(800 - this.t * 8)); this.win(`Charted every island in ${fmtTime(this.t)}.`, this.par(this.t, this.K.par)); }
  }
  /** The character-cell view, drawn by the overlay. */
  textView() {
    if (!this.ascii) return null;
    const ci = (this.me.x / this.C + this.W / 2) | 0, cj = (this.me.z / this.C + this.H / 2) | 0;
    return { w: this.W, h: this.H, map: this.map, cx: ci, cy: cj, frame: (this.t * 5) | 0, marks: this.gems.filter(g => !g.dead).map(g => [(g.x / this.C + this.W / 2) | 0, (g.z / this.C + this.H / 2) | 0]) };
  }
  hud() { return [['Gems', `${this.got}/${this.goal}`], ['Time', fmtTime(this.t)]]; }
  bot() { const g = nearest(this.gems, this.me); return g ? inp(steer(this.me, g)) : inp(); }
}
