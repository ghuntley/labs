// Tabletop programs: TicTacToe, TreeCheckers, ToTheFront.
import { Sim, inp, pips, topCam, clickAt, TEAM } from '../sim.js';
import { G } from '../tuning.js';
import { clamp, damp, fbm, wrap, TAU, lerp } from '../util.js';

const table = (s, w, d) => { s.world = { env: 'indoor', shadow: Math.max(w, d) * .7, ground: { flat: 'planks', size: 200, y: -3, mat: { color: 0x6a5040 } }, lamps: [{ x: 0, y: w * .6, z: d * .2, I: w * 4, d: w * 3, flicker: false }], minLamps: 1, envOver: { I: 1.8, look: { fog: [.004, 0, 0, 200] } } }; s.box(0, -.6, 0, w, 1, d, 'wood', { o: { color: 0x9a7050 } }); };

/** Keyboard cursor over a list of points. */
function hop(s, I, pts) {
  const k = Math.abs(I.x) > .5 ? [Math.sign(I.x), 0] : Math.abs(I.y) > .5 ? [0, -Math.sign(I.y)] : null;
  if (!k) { s.hk = false; return; } if (s.hk) return; s.hk = true; s.kbOn = true;
  const c = s.kc || pts[0]; let b = null, bs = 1e9;
  for (const p of pts) { const dx = p.x - c.x, dz = p.z - c.z, f = dx * k[0] + dz * k[1], o = Math.abs(dx * k[1] + dz * k[0]); if (f > .1 && f + o * 2 < bs) { bs = f + o * 2; b = p; } }
  s.kc = b || c; s.sfx('tick', .4);
}

// ------------------------------------------------------------------ TicTacToe
export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const winner = b => { for (const l of LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return l; return null; };
function minimax(b, p, me) {
  const w = winner(b); if (w) return b[w[0]] === me ? 1 : -1; if (b.every(Boolean)) return 0;
  let best = p === me ? -2 : 2; for (let i = 0; i < 9; i++) if (!b[i]) { b[i] = p; const v = minimax(b, 3 - p, me); b[i] = 0; best = p === me ? Math.max(best, v) : Math.min(best, v); } return best;
}
export function bestMove(b, p) { let bi = -1, bv = -9; for (const i of [4, 0, 2, 6, 8, 1, 3, 5, 7]) if (!b[i]) { b[i] = p; const v = minimax(b, 3 - p, p); b[i] = 0; if (v > bv) { bv = v; bi = i; } } return bi; }

export class TicTacToe extends Sim {
  constructor(o) {
    super(o); table(this, 14, 14);
    this.box(0, 0, 0, 10, .3, 10, 'marble');
    for (const k of [-1.5, 1.5]) { this.box(k, .2, 0, .2, .15, 9, '#c8a040', { metal: 1, rough: .3 }); this.box(0, .2, k, 9, .15, .2, '#c8a040', { metal: 1, rough: .3 }); }
    this.cells = Array.from({ length: 9 }, (_, i) => ({ i, x: (i % 3 - 1) * 3, z: ((i / 3 | 0) - 1) * 3 })); this.kc = this.cells[4]; this.pickPlane = { at: .15 };
    this.cam = topCam(13, 12, 1.05); this.ctl = { stick: true, a: 'Place', pointer: true }; this.tally = [0, 0, 0]; this.round = 0; this.draws = 0;
    this.hint = 'Three in a row. Win a round, or hold the house to three draws. With a friend here you can play each other.';
    this.pvp = !!o.pvp; this.reset();
  }
  tools() { this.setUI({ kind: 'tools', items: [{ id: 'cpu', label: 'Vs computer', on: !this.pvp && !this.duo }, { id: 'duo', label: 'Two at one screen', on: !!this.duo }, ...(this.net ? [{ id: 'pvp', label: 'Live table', on: this.pvp }] : [])] }); }
  reset() { for (const e of this.ents) e.dead = true; this.b = Array(9).fill(0); this.turn = 1; this.over = null; this.wait = 0; this.round++; this.first = this.round % 2 ? 1 : 2; if (!this.duo && !this.pvp && !this.quick) this.turn = this.first; this.tools(); }
  put(i, p) { this.b[i] = p; const c = this.cells[i]; this.add({ m: p === 1 ? 'xpiece' : 'opiece', x: c.x, y: 3, z: c.z, s: 2, tint: TEAM[p - 1], drop: 1 }); this.sfx('place'); this.turn = 3 - p; this.wait = this.quick ? .05 : .5; this.check(); }
  check() {
    const w = winner(this.b); if (!w && !this.b.every(Boolean)) return;
    this.over = { w, p: w ? this.b[w[0]] : 0, t: 0 }; this.tally[this.over.p]++;
    const mine = this.pvp ? this.side || 1 : 1;
    if (this.over.p === mine || (this.duo && w)) { this.award(300); this.sfx('chime'); } else if (!w) { this.draws++; this.award(100); this.sfx('tick'); } else this.sfx('lose');
    this.say(!w ? 'A draw.' : this.duo ? `${this.over.p === 1 ? 'X' : 'O'} wins!` : this.over.p === mine ? 'You win the round!' : 'They take the round.', 1.6);
  }
  /** live table state from the room: {b:[9], side} */
  sync(st) {
    if (!this.pvp || !st) return; this.side = st.side; this.waiting = !st.full;
    if (st.b.every(v => !v) && this.b.some(Boolean)) { this.reset(); return; }
    st.b.forEach((v, i) => { if (v && !this.b[i]) this.put(i, v); });
  }
  step(dt, I) {
    if (I.cmd) { this.pvp = I.cmd === 'pvp'; this.duo = I.cmd === 'duo'; this.net?.(this.pvp ? 'join' : 'leave'); this.tally = [0, 0, 0]; this.draws = 0; this.reset(); return; }
    for (const e of this.ents) if (e.drop) { e.y = damp(e.y, .15, 14, dt); if (e.y < .17) { e.y = .15; e.drop = 0; } }
    if (this.over) {
      this.over.t += dt; const w = this.over.w; if (w) { const a = this.cells[w[0]], c = this.cells[w[2]]; this.line([a.x, 1, a.z], [c.x, 1, c.z], '#ffe080', .15); }
      if (this.over.t > (this.quick ? .1 : 1.8)) {
        const mine = this.pvp ? this.side || 1 : 1;
        if (this.tally[mine] || (this.duo && this.tally[2])) this.win(this.duo ? 'A fine game between friends.' : 'Three in a row!', this.tally[3 - mine] ? 1 : this.draws ? 2 : 3);
        else if (this.draws >= 3) this.win('Three draws against a careful opponent. Nobody beat you.', 1);
        else if (this.pvp) { if (this.over.t > 4) this.net?.('reset'); }
        else this.reset();
      }
      return;
    }
    hop(this, I, this.cells); this.wait -= dt;
    const human = this.duo || (this.pvp ? this.turn === this.side && !this.waiting : this.turn === 1);
    if (human) {
      let i = -1; if (I.click) { this.kbOn = false; const c = this.cells.find(c => Math.abs(c.x - I.gx) < 1.5 && Math.abs(c.z - I.gz) < 1.5); if (c) i = c.i; } else if (I.pa) i = this.kc.i; else if (/^[1-9]$/.test(I.key)) i = +I.key - 1;
      if (i >= 0) { if (this.b[i]) this.sfx('no'); else if (this.pvp) this.net?.('move', i); else this.put(i, this.turn); }
      if (this.kbOn) this.circle(this.kc.x, .3, this.kc.z, 1.2, '#ffe080', .06, 4);
    } else if (!this.pvp && this.wait <= 0) {
      const free = this.b.map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
      this.put(this.quick ? free[free.length - 1] : this.r() < (this.assist ? .6 : .35) ? this.r.pick(free) : bestMove(this.b, 2), 2);
    }
    this.progress = this.draws / 3;
  }
  hud() { return [['X', this.tally[1]], ['O', this.tally[2]], ['Draws', this.tally[0]], ['Turn', this.pvp && this.waiting ? 'Waiting for a rival' : this.duo ? (this.turn === 1 ? 'X' : 'O') : this.turn === (this.pvp ? this.side : 1) ? 'Yours' : 'Theirs']]; }
  bot() { if (this.turn !== 1 || this.over || this.wait > .3) return inp(); const c = this.cells[bestMove(this.b, 1)]; return clickAt(c.x, c.z); }
}

// ------------------------------------------------------------------ hex grid
const SQ3 = Math.sqrt(3);
export const hexPos = (q, r, s = 1) => ({ x: SQ3 * (q + r / 2) * s, z: 1.5 * r * s });
export const hexDist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
function hexBoard(W, H, s) {
  const cells = [], at = new Map();
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const q = c - (r >> 1), p = hexPos(q, r, s), cell = { q, r, c, x: p.x - SQ3 * s * (W - .5) / 2, z: p.z - 1.5 * s * (H - 1) / 2 }; cells.push(cell); at.set(q + ',' + r, cell); }
  return { cells, get: (q, r) => at.get(q + ',' + r), nb: h => DIRS.map(([a, b]) => at.get(h.q + a + ',' + (h.r + b))).filter(Boolean), pick: (x, z) => { let b = null, bd = s * s; for (const h of cells) { const d = (h.x - x) ** 2 + (h.z - z) ** 2; if (d < bd) { bd = d; b = h; } } return b; } };
}

// ------------------------------------------------------------------ TreeCheckers
export class TreeCheckers extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.treecheckers; table(this, 30, 22);
    const B = this.B = hexBoard(13, 10, 1.1); this.n0 = this.quick ? 2 : K.units;
    for (const h of B.cells) this.prop('hex', h.x, h.z, { y: -.1, s: 1.05, sy: .3, tint: (h.q - h.r + 30) % 3 ? '#5a4a3a' : '#6a5844' });
    this.units = []; const used = new Set();
    const mine = [];
    for (let i = 0; i < this.n0; i++) {
      let h, par = -1;
      if (this.quick) { h = B.cells[4 * 13 + (i ? 5 : 1)]; par = i ? 0 : -1; }
      else if (!i) h = B.cells[this.r.int(3, 6) * 13];
      else for (let t = 0; ; t++) { // grow a bushy tree of short links
        par = this.r.int(0, i - 1); if (mine.filter(q => q.par === par).length >= (par ? 2 : 3) && t < 200) continue;
        const opts = B.cells.filter(c => c.c <= 4 && c.c >= mine[par].h.c && hexDist(c, mine[par].h) >= 2 && hexDist(c, mine[par].h) <= 3 && !mine.some(q => hexDist(q.h, c) < 2));
        if (opts.length) { h = this.r.pick(opts); break; }
        if (t > 400) { h = B.cells.find(c => c.c < 6 && !used.has(c)); break; }
      }
      used.add(h); mine.push({ h, par });
      const mir = this.quick ? B.cells[4 * 13 + (i ? 7 : 10)] : B.cells[(9 - h.r) * 13 + 12 - h.c];
      [h, mir].forEach((cell, side) => this.units.push(this.add({ m: i ? 'piece' : 'kingpiece', side, king: !i, h: cell, x: cell.x, y: .2, z: cell.z, s: 1.7, tint: i ? TEAM[side] : side ? '#ff90f0' : '#90f0ff', k: i, link: par >= 0 ? this.units[par * 2 + side] : null })));
    }
    this.turn = 0; this.sel = null; this.moves = 0; this.pickPlane = { at: .2 }; this.kc = this.units[2].h;
    this.cam = topCam(27, 19, 1.05); this.ctl = { stick: true, a: 'Select', b: 'Pass', pointer: true };
    this.undos = 3; this.setUI({ kind: 'tools', items: [{ id: 'undo', label: 'Undo' }, { id: 'pass', label: 'Pass turn' }] });
    this.hint = 'Move a piece up to 3 cells. Land on the midpoint of an enemy link to cut it; everything beyond that link falls.'; this.say('Step on the link midpoints.', 3);
  }
  occ(h) { return this.units.find(u => !u.dead && u.h === h); }
  mid(u, h = u.h, lh = u.link.h) { // the free cell nearest the link's midpoint
    const key = h.q + ',' + h.r + ',' + lh.q + ',' + lh.r; this.mc ||= new Map(); let m = this.mc.get(key);
    if (!m) { const x = (h.x + lh.x) / 2, z = (h.z + lh.z) / 2; let bd = 1e9; for (const c of this.B.cells) { if (c === h || c === lh) continue; const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < bd) { bd = d; m = c; } } this.mc.set(key, m); }
    return m; }
  cut(side, h) { // units of the other side lost if `side` lands on h
    const dead = new Set(); for (const u of this.units) if (!u.dead && u.side !== side && !u.king) { if (this.mid(u) === h) dead.add(u); }
    for (let ch = true; ch;) { ch = false; for (const u of this.units) if (!u.dead && !u.king && u.side !== side && !dead.has(u) && dead.has(u.link)) { dead.add(u); ch = true; } }
    return [...dead];
  }
  below(u) { let n = 0; for (const v of this.units) if (!v.dead && v.link === u) n += 1 + this.below(v); return n; }
  reach(u) { return this.B.cells.filter(h => h !== u.h && hexDist(h, u.h) <= this.K.move && !this.occ(h)); }
  move(u, h) {
    u.h = h; this.moves++; this.sfx('place'); const lost = this.cut(u.side, h);
    lost.forEach((v, i) => { v.dead = true; this.fx('burst', v.x, .8, v.z, { c: TEAM[v.side], n: 20 }); if (!u.side) this.award(100, v); });
    if (lost.length) { this.sfx(u.side ? 'hurt' : 'kill'); this.say(`${lost.length} ${u.side ? 'of yours' : 'enemy'} cut off!`, 1.5); this.shake(.2); }
    this.end();
  }
  alive(s) { return this.units.filter(u => !u.dead && u.side === s && !u.king).length; }
  end() {
    this.sel = null; this.turn ^= 1; this.wait = .7; this.progress = 1 - this.alive(1) / (this.n0 - 1);
    if (!this.alive(1)) { this.score += this.alive(0) * 100; this.win(`Their tree is felled with ${this.alive(0)} of your branches left.`, this.alive(0) > this.n0 / 2 ? 3 : this.alive(0) > 2 ? 2 : 1); }
    else if (!this.alive(0)) this.lose('Your tree was cut down to the king. Keep your links short.');
    else if (this.moves > 60) this.alive(0) >= this.alive(1) ? this.win('Time. Your tree stands taller.', 1) : this.lose('Time. Their tree stands taller.');
  }
  choose(side, noise = 0) {
    let best = null, bs = -1e9; const foes = this.units.filter(u => !u.dead && u.side !== side), mids = foes.filter(u => !u.king).map(u => this.mid(u));
    for (const u of this.units) if (!u.dead && u.side === side) for (const h of this.reach(u)) {
      const k = this.cut(side, h).length; let s = k * 10 + this.r() * noise;
      let near = 99; for (const m of mids) near = Math.min(near, Math.hypot(m.x - h.x, m.z - h.z)); s -= near * 1.2;
      if (!u.king) { const L = hexDist(h, u.link.h); s -= Math.max(0, L - 3) * 1.5; const m = this.mid(u, h); if (foes.some(f => hexDist(f.h, m) <= this.K.move)) s -= 4 + 6 * this.below(u); } else s -= 4;
      if (s > bs) { bs = s; best = { u, h }; }
    }
    return best;
  }
  step(dt, I) {
    for (const u of this.units) { if (u.dead) continue; const d = Math.hypot(u.h.x - u.x, u.h.z - u.z); u.x = damp(u.x, u.h.x, 10, dt); u.z = damp(u.z, u.h.z, 10, dt); u.y = .2 + Math.min(1, d * .4) + (u === this.sel ? .4 : 0); }
    for (const u of this.units) if (!u.dead && u.link) { this.line([u.x, .5, u.z], [u.link.x, .5, u.link.z], TEAM[u.side], .06); const m = this.mid(u); this.line([(u.x + u.link.x) / 2, .5, (u.z + u.link.z) / 2], [m.x, .3, m.z], TEAM[u.side], .03); this.circle(m.x, .3, m.z, .4, u.side ? '#ffd0f8' : '#d0f8ff', .07, 8); }
    if (this.turn === 1) { if ((this.wait -= dt) <= 0) { const c = this.choose(1, this.r() < (this.assist ? .7 : .35) ? 30 : 10); c ? this.move(c.u, c.h) : this.end(); } return; }
    if (I.cmd === 'undo' || I.key === 'u') { if (this.snap && this.undos > 0) { this.undos--; this.snap.forEach(([u, h, d]) => { u.h = h; if (u.dead && !d) { u.dead = false; this.ents.push(u); } }); this.moves -= 2; this.snap = null; this.sel = null; this.sfx('click'); } else this.sfx('no'); return; }
    if (I.pb || I.cmd === 'pass') { this.snap = null; return this.end(); }
    hop(this, I, this.B.cells); let h = null;
    if (I.click) { this.kbOn = false; h = this.B.pick(I.gx, I.gz); } else if (I.pa) h = this.kc;
    if (h) { const u = this.occ(h); if (u && !u.side) { this.sel = u === this.sel ? null : u; this.sfx('click'); } else if (this.sel && !u && hexDist(h, this.sel.h) <= this.K.move) { this.snap = this.units.map(v => [v, v.h, !!v.dead]); this.move(this.sel, h); } else { this.sel = null; this.sfx('no', .5); } }
    if (this.sel) for (const c of this.reach(this.sel)) { const k = this.cut(0, c).length; this.circle(c.x, .25, c.z, k ? .8 : .5, k ? '#ff5040' : '#e0e0e0', k ? .12 : .04, 6); if (k) this.tag('✕'.repeat(Math.min(k, 5)), c.x, 1, c.z, 'foe'); }
    if (this.kbOn) this.circle(this.kc.x, .3, this.kc.z, 1, '#ffe080', .08, 6);
  }
  hud() { return [['Yours', this.alive(0)], ['Theirs', this.alive(1)], ['Turn', this.turn ? 'Theirs' : 'Yours'], ['Undos', this.undos]]; }
  bot() { if (this.turn || (this.bt = (this.bt || 0) + 1) % 10) return inp(); if (this.sel && this.plan) return clickAt(this.plan.h.x, this.plan.h.z); this.plan = this.choose(0); return this.plan ? clickAt(this.plan.u.h.x, this.plan.u.h.z) : inp({ pb: true }); }
}

// ------------------------------------------------------------------ ToTheFront
// TTFInit.HC's unit table; ranges and movement rescaled for a smaller board
export const UNITS = {
  inf: { name: 'Infantry', m: 'u_inf', armor: 0, aa: 15, ua: 180, acc: 45, range: 3, mv: 2 },
  art: { name: 'Artillery', m: 'u_art', armor: 0, aa: 60, ua: 180, acc: 25, range: 9, mv: 1, ind: true },
  lt: { name: 'Light tank', m: 'u_lt', armor: 30, aa: 40, ua: 60, acc: 25, range: 4, mv: 5 },
  md: { name: 'Medium tank', m: 'u_md', armor: 60, aa: 60, ua: 80, acc: 25, range: 5, mv: 4 },
};
const PHASES = ['Artillery', 'Move', 'Fire'];
export class ToTheFront extends Sim {
  constructor(o) {
    super(o); table(this, 34, 24); const B = this.B = hexBoard(14, 10, 1.2), s = this.seed;
    for (const h of B.cells) {
      const n = fbm(h.c * .25, h.r * .3, 3, s), edge = h.c < 2 || h.c > 11;
      h.t = h.r === 5 ? 3 : !edge && n > .62 ? 2 : n < .42 && !edge ? 1 : 0; h.y = [.3, .35, 1.1, .3][h.t];
      this.prop('hex', h.x, h.z, { y: -.1, s: 1.17, sy: h.y + .1, tint: ['#6f9a48', '#3f6a34', '#7a7670', '#a08a68'][h.t] });
      if (h.t === 1) for (let i = 0; i < 3; i++) this.prop('pinefar', h.x + Math.cos(i * 2.1) * .6, h.z + Math.sin(i * 2.1) * .6, { y: h.y, s: .13 });
      if (h.t === 2) this.prop('rock3', h.x + .5, h.z - .4, { y: h.y, s: .35 });
    }
    const army = this.quick ? ['md', 'lt'] : ['lt', 'lt', 'md', 'md', 'md', 'inf', 'inf', 'inf', 'inf', 'art'];
    this.units = [];
    for (const side of [0, 1]) army.forEach((k, i) => {
      let h; do { const c = this.quick ? 5 : k === 'art' ? 0 : this.r.int(1, 3); h = B.cells[(this.quick ? 4 + i : this.r.int(0, 9)) * 14 + (side ? 13 - c : c)]; } while (this.occ(h));
      this.units.push(this.add({ ...UNITS[k], k, side, h, x: h.x, y: h.y, z: h.z, s: 1.25, life: this.quick && side ? 5 : 100, ry: side ? -Math.PI / 2 : Math.PI / 2, tint: TEAM[side] }));
    });
    this.n0 = army.length; this.turn = 1; this.phase = this.quick ? 2 : 0; this.side = 0; this.log = []; this.queue = []; this.pickPlane = { at: .3 }; this.kc = this.units[0].h;
    this.cam = topCam(31, 21, 1.0); this.ctl = { stick: true, a: 'Select', b: 'End phase', c: 'Auto', pointer: true };
    this.setUI({ kind: 'tools', items: [{ id: 'end', label: 'End phase ▶', main: true }, { id: 'auto', label: 'Auto-play phase' }] });
    this.hint = 'Each turn: plot artillery, move, then fire. Trees give cover, hills give a bonus, and rear shots pierce armour.'; this.begin();
  }
  occ(h) { return this.units.find(u => !u.dead && u.h === h); }
  live(s) { return this.units.filter(u => !u.dead && u.side === s); }
  note(t) { this.log.unshift(t); this.log.length = Math.min(this.log.length, 4); this.card = { log: this.log }; }
  begin() {
    for (const u of this.units) u.done = false; this.sel = null;
    if (!this.side && this.phase === 0 && !this.live(0).some(u => u.ind)) { this.phase = 1; }
    if (!this.side) this.say(`Turn ${this.turn} · ${PHASES[this.phase]}`, 1.5);
    else { this.queue = this.live(1).map(u => () => this.auto(u)); this.queue.push(() => this.next()); this.wait = .3; }
  }
  next() {
    if (this.state !== 'play') return;
    // P0 artillery, P1 artillery, P0 move, P1 move, P0 fire, P1 fire
    if (this.side === 0) this.side = 1; else { this.side = 0; if (++this.phase > 2) { this.phase = 0; this.turn++; } }
    if (this.turn > G.tothefront.turns) { const a = this.live(0).length, b = this.live(1).length; return a > b ? this.win(`The front holds, ${a} units to ${b}.`, 1) : this.lose(`Out of time with ${a} units against ${b}.`); }
    this.begin();
  }
  canAct(u) { return !u.done && !u.dead && (this.phase === 0 ? u.ind : this.phase === 1 ? u.mv > 0 : !u.ind); }
  below(u) { let n = 0; for (const v of this.units) if (!v.dead && v.link === u) n += 1 + this.below(v); return n; }
  reach(u) {
    const cost = new Map([[u.h, 0]]), q = [u.h];
    while (q.length) { q.sort((a, b) => cost.get(a) - cost.get(b)); const h = q.shift(); for (const n of this.B.nb(h)) { if (this.occ(n)) continue; const c = cost.get(h) + (n.t === 3 ? .5 : !u.armor ? 1 : [1, 2, 3][n.t]); if (c <= u.mv && c < (cost.get(n) ?? 99)) { cost.set(n, c); q.push(n); } } }
    cost.delete(u.h); return [...cost.keys()];
  }
  targets(u) { return this.live(1 - u.side).filter(f => hexDist(u.h, f.h) <= u.range); }
  odds(u, f) { const rf = hexDist(u.h, f.h) / (u.range + 1); return clamp((u.acc + 100 - 100 * rf - (f.h.t === 1 ? 30 : 0) + (u.h.t === 2 && f.h.t !== 2 ? 30 : 0) + 20) / 100, .05, .95); }
  fire(u, f) {
    u.done = true; const d = hexDist(u.h, f.h), rf = d / (u.range + 1), p = this.odds(u, f); u.ry = Math.atan2(f.x - u.x, f.z - u.z);
    const who = u.side ? '◆' : '●'; this.fx('beam', 0, 0, 0, { a: [u.x, u.y + .8, u.z], b: [f.x, f.y + .6, f.z], c: TEAM[u.side], w: .1, life: .3 }); this.sfx(u.armor || u.ind ? 'cannon2' : 'shoot', .6);
    if (this.r() > p && !(this.quick && !u.side)) { this.note(`${who} ${u.name} → ${f.name}: miss (${Math.round(p * 100)}%)`); this.fx('dust', f.x + 1, f.y, f.z); return; }
    // facing: 0 front .. 3 rear
    const face = Math.round(Math.abs(wrap(Math.atan2(u.x - f.x, u.z - f.z) - f.ry)) / (Math.PI / 3));
    let dmg = 40 + 80 * this.r();
    if (f.armor) dmg *= (u.aa / 100) / (f.armor / 100 * (5 - face) / 5) * .8; else dmg *= u.ua / 100 * (1 - rf * .6);
    if (d === 1) dmg *= u.armor && !f.armor ? 2 : !u.armor && f.armor ? 3 : 1; // overrun and close assault
    dmg = Math.round(this.quick && !u.side ? 200 : dmg * (u.side ? (this.assist ? .5 : .8) : 1)); f.life -= dmg; f.flash = 1;
    this.fx('spark', f.x, f.y + .8, f.z, { n: 12 }); this.fx('pts', f.x, f.y + 1.5, f.z, { v: -dmg });
    const how = d === 1 ? (u.armor && !f.armor ? ' overrun' : !u.armor && f.armor ? ' close assault' : '') : f.armor && face >= 2 ? ' (rear)' : '';
    if (f.life <= 0) { f.dead = true; this.fx('boom', f.x, f.y + .5, f.z, { s: .6, mark: false }); this.sfx('boom', .6); if (f.side) this.award(150); this.note(`${who} ${u.name}${how} destroyed ${f.name}`); }
    else this.note(`${who} ${u.name}${how} hit ${f.name} for ${dmg}`);
    this.check();
  }
  check() {
    const a = this.live(0).length, b = this.live(1).length; this.progress = 1 - b / this.n0;
    if (!b) { this.score += a * 100; this.win(`Victory on turn ${this.turn} with ${a} units standing.`, a >= this.n0 * .6 ? 3 : a >= this.n0 * .3 ? 2 : 1); } else if (!a) this.lose('Your army is gone. Use the trees and strike tanks from the side.');
  }
  go(u, h) { u.ry = Math.atan2(h.x - u.x, h.z - u.z); u.h = h; u.done = true; this.sfx('step', .6); }
  auto(u) {
    if (!this.canAct(u) || this.state !== 'play') return;
    const foes = this.live(1 - u.side); if (!foes.length) return;
    if (this.phase === 1) {
      const near = h => Math.min(...foes.map(f => hexDist(h, f.h))), want = u.ind ? 6 : Math.max(1, u.range - 1);
      const val = h => -Math.abs(near(h) - want) * 2 + (h.t === 1 ? 1.5 : h.t === 2 ? 1.5 : 0) + this.r() * .5;
      let b = u.h; for (const h of this.reach(u)) if (val(h) > val(b)) b = h; if (b !== u.h) this.go(u, b); else u.done = true;
    } else { const t = this.targets(u).sort((a, b) => (this.odds(u, b) * 100 - b.life * .5) - (this.odds(u, a) * 100 - a.life * .5))[0]; if (t) this.fire(u, t); else u.done = true; }
  }
  step(dt, I) {
    for (const u of this.units) if (!u.dead) { u.x = damp(u.x, u.h.x, 8, dt); u.z = damp(u.z, u.h.z, 8, dt); u.y = damp(u.y, u.h.y, 8, dt); if (u.life < 100) this.line([u.x - .7, u.y + 1.6, u.z], [u.x - .7 + 1.4 * u.life / 100, u.y + 1.6, u.z], u.life > 50 ? '#60e060' : '#ff6040', .08); }
    if (this.queue.length) { if ((this.wait -= dt) <= 0) { const n = this.log[0]; this.queue.shift()(); this.wait = this.quick ? 0 : this.log[0] !== n ? .35 : .08; } return; }
    if (this.side) return;
    if (I.pb || I.cmd === 'end') { this.sfx('click'); return this.next(); }
    if (I.pc || I.cmd === 'auto') { this.sel = null; this.queue = this.live(0).map(u => () => this.auto(u)); this.queue.push(() => this.next()); this.wait = 0; return; }
    hop(this, I, this.B.cells); let h = null;
    if (I.click) { this.kbOn = false; h = this.B.pick(I.gx, I.gz); } else if (I.pa) h = this.kc;
    if (h) {
      const u = this.occ(h);
      if (u && !u.side && this.canAct(u)) { this.sel = u; this.rc = this.phase === 1 ? this.reach(u) : []; this.sfx('click'); }
      else if (this.sel && this.phase === 1 && this.rc.includes(h)) { this.go(this.sel, h); this.sel = null; }
      else if (this.sel && this.phase !== 1 && u && u.side && hexDist(u.h, this.sel.h) <= this.sel.range) { this.fire(this.sel, u); this.sel = null; }
      else { this.sel = null; this.sfx('no', .4); }
      if (this.state === 'play' && !this.live(0).some(u => this.canAct(u) && (this.phase === 1 || this.targets(u).length))) { this.queue = [() => this.next()]; this.wait = .5; }
    }
    for (const u of this.live(0)) if (this.canAct(u) && (this.phase === 1 || this.targets(u).length)) this.circle(u.x, u.y + .1, u.z, 1, u === this.sel ? '#ffe080' : '#60e0ff', u === this.sel ? .12 : .05, 6);
    if (this.sel) {
      this.tag(`${this.sel.name} · ${this.sel.life}`, this.sel.x, this.sel.y + 2.4, this.sel.z, 'ally');
      if (this.phase === 1) for (const c of this.rc) this.circle(c.x, c.y + .1, c.z, .6, '#e0e0e0', .05, 6);
      else for (const f of this.targets(this.sel)) { this.circle(f.x, f.y + .1, f.z, 1, '#ff5040', .1, 6); const o = this.odds(this.sel, f); this.tag(`${f.name} ${Math.round(o * 100)}%`, f.x, f.y + 2.2, f.z, 'foe', pips(o)); }
    }
    if (this.kbOn) this.circle(this.kc.x, this.kc.y + .15, this.kc.z, 1.1, '#ffffff', .08, 6);
  }
  hud() { return [['Turn', `${this.turn}/${G.tothefront.turns}`], ['Phase', (this.side ? 'Enemy ' : '') + PHASES[this.phase]], ['● You', this.live(0).length], ['◆ Them', this.live(1).length]]; }
  bot() { return !this.side && !this.queue.length ? inp({ cmd: 'auto' }) : inp(); }
}
