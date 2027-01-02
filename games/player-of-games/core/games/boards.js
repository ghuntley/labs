// Four-Colours, Deploy, Possession and Stricken.
import { geo } from '../azad.js';
import { rnd, ri, pick, shuffle, base, best, end, result } from './util.js';

// ================================================================== Four-Colours
const FC = 6, FC_COL = ['#d8322a', '#2fae55', '#3a6ae0', '#e8b82a'], FC_NAME = ['Red', 'Green', 'Blue', 'Gold'];
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const inG = (x, y, n) => x >= 0 && y >= 0 && x < n && y < n;

function fcLine(s, from, to) {
  const x0 = from % FC, y0 = (from / FC) | 0, x1 = to % FC, y1 = (to / FC) | 0, dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0), out = [];
  for (let x = x0 + dx, y = y0 + dy; ; x += dx, y += dy) { out.push(y * FC + x); if (x === x1 && y === y1) break; }
  return out;
}
export const fourColours = {
  id: 'fourcolours', name: 'Four-Colours', origin: 'Chiark', view: 'grid', seats: 2, cols: FC_COL,
  blurb: 'Tip point-hinged pyramids across the board until it wears your colour.',
  rules: ['You play Red. Choose one of your pyramids, then a square up to three steps away in a straight line.',
    'Every pyramid along the path clicks over to your colour. The path must end on a pyramid that is not yours.',
    'A sweep that turns three pyramids, two of them your rival\'s, earns a bonus point.',
    'After eight moves each, whoever shows more of their colour wins.'],
  create(o = {}) {
    const s = base(o); s.side = [0, o.foe ?? 1];
    s.g = shuffle(s, Array.from({ length: FC * FC }, (_, i) => i % 4)); s.bonus = [0, 0]; s.left = 16;
    return s;
  },
  legal(s) {
    if (s.over) return [];
    const me = s.side[s.turn], out = [];
    for (let c = 0; c < FC * FC; c++) {
      if (s.g[c] !== me) continue;
      for (const [dx, dy] of D8) for (let k = 1; k <= 3; k++) {
        const x = c % FC + dx * k, y = ((c / FC) | 0) + dy * k; if (!inG(x, y, FC)) break;
        if (s.g[y * FC + x] !== me) out.push({ from: c, to: y * FC + x });
      }
    }
    return out.length ? out : [{ btn: 'pass', label: 'Pass' }];
  },
  gain(s, a) { const me = s.side[s.turn], foe = s.side[1 - s.turn]; let v = 0, t = 0, f = 0; for (const c of fcLine(s, a.from, a.to)) { if (s.g[c] !== me) { t++; v += 1; } if (s.g[c] === foe) { f++; v += 1; } } return { v: v + (t === 3 && f >= 2 ? 1 : 0), t, f }; },
  act(s, a) {
    const me = s.side[s.turn];
    if (a.btn !== 'pass') {
      const { t, f } = this.gain(s, a), line = fcLine(s, a.from, a.to);
      for (const c of line) s.g[c] = me;
      s.ev.push({ e: 'flip', from: a.from, cells: line, o: s.turn });
      if (t === 3 && f >= 2) { s.bonus[s.turn]++; s.ev.push({ e: 'note', c: a.to, text: 'Sweep +1', good: 1 }); }
    }
    s.ply++; s.left--; s.turn = 1 - s.turn;
    if (s.left <= 0) { const sc = this.score(s); end(s, sc, `${FC_NAME[s.side[0]]} ${sc[0]}, ${FC_NAME[s.side[1]]} ${sc[1]}.`); }
  },
  score: s => s.side.map((c, i) => s.g.filter(x => x === c).length + s.bonus[i]),
  ai(s) {
    const acts = this.legal(s); if (acts[0].btn) return acts[0];
    if (s.skill < 0.5) return best(s, acts, a => this.gain(s, a).v, 4);
    // look one reply ahead on the most promising moves
    const top = acts.map(a => [a, this.gain(s, a).v + rnd(s)]).sort((a, b) => b[1] - a[1]).slice(0, 8);
    return best(s, top, ([a, v]) => {
      const t = { ...s, g: s.g.slice(), turn: 1 - s.turn }; for (const c of fcLine(s, a.from, a.to)) t.g[c] = s.side[s.turn];
      let r = 0; for (const b of this.legal(t)) if (!b.btn) r = Math.max(r, this.gain(t, b).v);
      return v - r * 0.8;
    }, 3)[0];
  },
  result,
  status(s) { const sc = this.score(s); return `${FC_NAME[s.side[0]]} ${sc[0]} · ${FC_NAME[s.side[1]]} ${sc[1]} · ${Math.ceil(s.left / 2)} moves left`; },
  board(s) {
    return { n: FC, cells: s.g.map((_, c) => ({ x: c % FC, y: 0, z: (c / FC) | 0 })), pieces: s.g.map((v, c) => ({ id: c, c, model: 'pyramid', col: FC_COL[v], face: v })) };
  },
};

// ================================================================== Deploy
const DG = geo(3);
function deployOwner(s) { const o = new Array(DG.n).fill(null); for (const p of s.pc) o[p.c] = p; return o; }
export const deploy = {
  id: 'deploy', name: 'Deploy', origin: 'Chiark', view: 'hex', seats: 2,
  blurb: 'A quiet war of position on a hexagon board. Surround, secure, hold.',
  rules: ['Each turn, place a piece from your reserve on any empty hex in your half or beside one of your pieces, or move a placed piece one step.',
    'An enemy piece touched by two or more of yours, and by more of yours than of its own, is taken.',
    'You have one blocking piece. It never moves and can never be taken.',
    'When both reserves are spent and four more moves each are played, score one point per piece and per empty hex that only you touch.'],
  create(o = {}) {
    const s = base(o); s.pc = []; s.res = [o.reserve || 7, o.reserve || 7]; s.blk = [1, 1]; s.nid = 1; s.tail = o.tail || 8;
    if (o.handicap) s.res[0] -= o.handicap;
    const add = (w, c) => s.pc.push({ id: s.nid++, o: w, c, b: 0 });
    add(0, DG.find(0, 3)); add(1, DG.find(0, -3));
    return s;
  },
  legal(s) {
    if (s.over) return [];
    const occ = deployOwner(s), me = s.turn, out = [];
    for (let c = 0; c < DG.n; c++) {
      if (occ[c]) continue;
      const home = me === 0 ? DG.r[c] >= 1 : DG.r[c] <= -1;
      if (!home && !DG.nb[c].some(x => occ[x]?.o === me)) continue;
      if (s.res[me] > 0) out.push({ to: c });
      if (s.blk[me] > 0) out.push({ to: c, mode: 'block' });
    }
    for (const p of s.pc) if (p.o === me && !p.b) for (const x of DG.nb[p.c]) if (!occ[x]) out.push({ from: p.c, to: x });
    return out.length ? out : [{ btn: 'pass', label: 'Pass' }];
  },
  modes: s => (s.blk[s.turn] > 0 ? [{ id: 'block', label: 'Blocking piece' }] : []),
  captures(s, c, me) {
    const occ = deployOwner(s), out = [];
    for (const x of DG.nb[c]) {
      const q = occ[x]; if (!q || q.o === me || q.b) continue;
      let a = 0, d = 0; for (const y of DG.nb[x]) { const r = occ[y]; if (r) r.o === me ? a++ : d++; }
      if (a >= 2 && a > d) out.push(q);
    }
    return out;
  },
  apply(s, a) {
    const me = s.turn;
    if (a.btn) return [];
    if (a.from !== undefined) s.pc.find(p => p.c === a.from).c = a.to;
    else if (a.mode) { s.blk[me]--; s.pc.push({ id: s.nid++, o: me, c: a.to, b: 1 }); }
    else { s.res[me]--; s.pc.push({ id: s.nid++, o: me, c: a.to, b: 0 }); }
    const cap = this.captures(s, a.to, me); s.pc = s.pc.filter(p => !cap.includes(p)); return cap;
  },
  act(s, a) {
    const spent = s.res[0] + s.res[1] === 0;
    const cap = this.apply(s, a);
    if (!a.btn) s.ev.push({ e: a.from !== undefined ? 'move' : 'place', c: a.to, o: s.turn });
    for (const p of cap) s.ev.push({ e: 'take', c: p.c, o: p.o });
    if (spent || s.ply > 40) s.tail--;
    s.ply++; s.turn = 1 - s.turn;
    if (s.tail <= 0) { const sc = this.score(s); end(s, sc, `Ground held: ${sc[0]} to ${sc[1]}.`); }
  },
  owner(s) {
    const occ = deployOwner(s);
    return occ.map((p, c) => { if (p) return p.o; let m = 0; for (const x of DG.nb[c]) if (occ[x]) m |= 1 << occ[x].o; return m === 1 ? 0 : m === 2 ? 1 : -1; });
  },
  score(s) { const sc = [0, 0]; for (const o of this.owner(s)) if (o >= 0) sc[o]++; return sc; },
  ai(s) {
    const me = s.turn, acts = this.legal(s);
    return best(s, acts, a => {
      if (a.btn) return 0;
      const t = { ...s, pc: s.pc.map(p => ({ ...p })), res: s.res.slice(), blk: s.blk.slice() };
      const cap = this.apply(t, a), sc = this.score(t);
      let v = sc[me] - sc[1 - me] + cap.length * 2 + (a.from !== undefined ? 1.2 : 0) - (a.mode ? 0.8 : 0);
      // exposure of the moved piece
      const occ = deployOwner(t); let f = 0, e = 0; for (const x of DG.nb[a.to]) { const r = occ[x]; if (r) r.o === me ? f++ : e++; }
      if (!a.mode && e > f) v -= 1.5 * e;
      return v - DG.ring[a.to] * 0.15;
    }, 9);
  },
  result,
  status(s) { const sc = this.score(s); return `${sc[0]} · ${sc[1]} · reserve ${s.res[0]} / ${s.res[1]}${s.res[0] + s.res[1] === 0 ? ` · ${s.tail} moves left` : ''}`; },
  board(s) { return { R: 3, own: this.owner(s), pieces: s.pc.map(p => ({ id: p.id, c: p.c, o: p.o, model: p.b ? 'deploy_block' : 'deploy' })) }; },
};

// ================================================================== Possession
const PN = 8, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const pAt = (s, c) => s.pc.find(p => p.c === c);
const pxy = c => [c % PN, (c / PN) | 0];
const pdist = (a, b) => Math.abs(a % PN - b % PN) + Math.abs(((a / PN) | 0) - ((b / PN) | 0));
export const possession = {
  id: 'possession', name: 'Possession', origin: 'Chiark', view: 'grid', seats: 2,
  blurb: 'Guard your Heart, hunt theirs, and mind what lies hidden on the grid.',
  rules: ['Move one piece each turn: guards up to three squares in a straight line, the Heart one square in any direction. Land on an enemy to take it.',
    'Take the enemy Heart to win. Each Heart carries one ward: the first strike against it only breaks the ward and spends the attacker.',
    'Each side has three hidden mines. A guard that crosses one is lost; a Heart only loses its ward. Your own mines are safe for you.',
    'Each side has one hidden piece sealed on a wafer. Reveal it instead of moving. It must appear two thirds of the way through.',
    'At the move limit: two points per guard left, one more for each guard in the enemy half, one for an unbroken ward.'],
  create(o = {}) {
    const s = base(o); s.pc = []; s.nid = 1; s.mines = [[], []]; s.hid = [0, 0]; s.limit = o.limit || 60; s.ward = [1, 1];
    const add = (w, x, y, h = 0) => s.pc.push({ id: s.nid++, o: w, c: (w ? PN - 1 - y : y) * PN + (w ? PN - 1 - x : x), h });
    for (const w of [0, 1]) { add(w, 3, 7, 1); add(w, 2, 6); add(w, 3, 6); add(w, 4, 6); add(w, 0, 5); add(w, 7, 5); }
    if (o.lead) for (let i = 0; i < Math.min(3, o.lead); i++) add(1, [1, 6, 5][i], [5, 5, 6][i]);
    const free = () => { for (;;) { const c = ri(s, PN * PN); if (!pAt(s, c) && !s.mines[0].includes(c) && !s.mines[1].includes(c) && !s.hid.includes(c)) return c; } };
    s.hid = [-1, -1];
    const mid = () => { for (;;) { const c = free(), y = (c / PN) | 0; if (y >= 2 && y <= 5) return c; } };
    for (const w of [0, 1]) { for (let i = 0; i < 3; i++) s.mines[w].push(mid()); s.hid[w] = free(); }
    if (s.v === 'doomed') { s.doomed = 1; s.limit = 24; }
    return s;
  },
  legal(s) {
    if (s.over) return [];
    const me = s.turn, out = [];
    if (s.hid[me] >= 0 && s.ply >= Math.round(s.limit * 2 / 3)) return [{ btn: 'reveal', label: 'Reveal hidden piece' }];
    for (const p of s.pc) {
      if (p.o !== me) continue;
      const [x, y] = pxy(p.c);
      for (const [dx, dy] of p.h ? D8 : D4) for (let k = 1; k <= (p.h ? 1 : 3); k++) {
        const X = x + dx * k, Y = y + dy * k; if (!inG(X, Y, PN)) break;
        const c = Y * PN + X, q = pAt(s, c);
        if (q && q.o === me) break;
        out.push({ from: p.c, to: c }); if (q) break;
      }
    }
    if (s.hid[me] >= 0) out.push({ btn: 'reveal', label: 'Reveal hidden piece' });
    return out.length ? out : [{ btn: 'pass', label: 'Pass' }];
  },
  act(s, a) {
    const me = s.turn, foe = 1 - me;
    if (a.btn === 'reveal') {
      let c = s.hid[me]; s.hid[me] = -1;
      if (s.doomed && me === 0) c = s.pc.find(p => p.o === 0 && p.h).c;
      const q = pAt(s, c);
      if (q) {
        s.pc = s.pc.filter(p => p !== q); s.ev.push({ e: 'boom', c, text: 'Collision!' });
        if (q.h) return end(s, q.o === 0 ? [0, 1] : [1, 0], 'The hidden piece surfaced on the Heart itself. Both are lost.');
      } else { s.pc.push({ id: s.nid++, o: me, c, h: 0 }); s.ev.push({ e: 'place', c, o: me, text: 'Revealed' }); }
    } else if (!a.btn) {
      const p = pAt(s, a.from), [x0, y0] = pxy(a.from), [x1, y1] = pxy(a.to), dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
      let x = x0, y = y0, dead = false;
      while (x !== x1 || y !== y1) {
        x += dx; y += dy; const c = y * PN + x, mi = s.mines[foe].indexOf(c);
        if (mi >= 0 && p.h) { s.mines[foe].splice(mi, 1); s.ward[me] = 0; s.ev.push({ e: 'boom', c, text: 'Mine!' }); }
        else if (mi >= 0) { s.mines[foe].splice(mi, 1); s.pc = s.pc.filter(q => q !== p); s.ev.push({ e: 'boom', c, text: 'Mine!' }); dead = true; break; }
      }
      if (!dead) {
        const q = pAt(s, a.to);
        if (q && q.h && s.ward[q.o] && !p.h) { s.ward[q.o] = 0; s.pc = s.pc.filter(r => r !== p); s.ev.push({ e: 'boom', c: a.to, text: 'Ward broken' }); }
        else {
        if (q) { s.pc = s.pc.filter(r => r !== q); s.ev.push({ e: 'take', c: a.to, o: q.o }); if (q.h) { p.c = a.to; return end(s, me ? [0, 1] : [1, 0], me ? 'Your Heart has been taken.' : 'You take possession of the Heart.'); } }
        p.c = a.to; s.ev.push({ e: 'move', c: a.to, o: me });
        }
      }
    }
    s.ply++; s.turn = foe;
    if (s.ply >= s.limit) {
      const sc = this.score(s); let txt = `The move limit. The count is ${sc[0]} to ${sc[1]}.`;
      if (sc[0] === sc[1]) { // the side pressing closer to the enemy Heart prevails
        const press = w => { const E = s.pc.find(p => p.o !== w && p.h); return Math.min(99, ...s.pc.filter(p => p.o === w && !p.h).map(p => pdist(p.c, E.c))); };
        const w = press(0) <= press(1) ? 0 : 1; sc[w]++; txt += ' Level, so the bolder advance decides it.';
      }
      end(s, sc, txt);
    }
  },
  score: s => [0, 1].map(w => s.ward[w] + s.pc.filter(p => p.o === w && !p.h).reduce((a, p) => a + 2 + ((((p.c / PN) | 0) < 4) === (w === 0) ? 1 : 0), 0)),
  threat(s, c, by) { // can `by` capture on c next move?
    for (const p of s.pc) {
      if (p.o !== by) continue;
      const [x, y] = pxy(p.c), [X, Y] = pxy(c), dx = X - x, dy = Y - y, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (!d) continue;
      if (p.h) { if (d === 1) return true; continue; }
      if ((dx && dy) || d > 3) continue;
      let ok = true; for (let k = 1; k < d; k++) if (pAt(s, (y + Math.sign(dy) * k) * PN + x + Math.sign(dx) * k)) { ok = false; break; }
      if (ok) return true;
    }
    return false;
  },
  ai(s) {
    const me = s.turn, acts = this.legal(s), H = s.pc.find(p => p.o === me && p.h), E = s.pc.find(p => p.o !== me && p.h);
    return best(s, acts, a => {
      if (a.btn === 'reveal') return pAt(s, s.hid[me]) ? -50 : (s.doomed && me === 0 ? -50 : 1.5 + (pdist(s.hid[me], E.c) < 4 ? 2 : 0));
      if (a.btn) return 0;
      const p = pAt(s, a.from), q = pAt(s, a.to);
      if (q?.h) return s.ward[q.o] && !p.h ? 14 : p.h && this.threat(s, a.to, 1 - me) ? -5 : 1000;
      let v = q ? 10 : 0;
      const save = s.pc; s.pc = s.pc.filter(r => r !== q); const from = p.c; p.c = a.to;
      if (this.threat(s, H.c, 1 - me)) v -= s.ward[me] ? 9 : 60;
      if (this.threat(s, a.to, 1 - me)) v -= p.h ? 0 : (this.threat(s, a.to, me) ? 3 : 8);
      if (!p.h && this.threat(s, E.c, me)) v += 4;
      p.c = from; s.pc = save;
      if (!p.h) { v += (pdist(from, E.c) - pdist(a.to, E.c)) * 1.0; if (this.threat(s, from, 1 - me)) v += 4; } else v -= 2;
      return v;
    }, 14);
  },
  result,
  status(s) { const sc = this.score(s); return `${sc[0]} · ${sc[1]} · wards ${s.ward[0]}/${s.ward[1]} · move ${Math.min(s.limit / 2, Math.floor(s.ply / 2) + 1)}/${s.limit / 2}`; },
  board(s) {
    const marks = s.mines[0].map(c => ({ c, model: 'mine' }));
    if (s.hid[0] >= 0 && !s.doomed) marks.push({ c: s.hid[0], model: 'wafer' });
    return { n: PN, cells: Array.from({ length: PN * PN }, (_, c) => ({ x: c % PN, y: 0, z: (c / PN) | 0 })), marks, pieces: s.pc.map(p => ({ id: p.id, c: p.c, o: p.o, model: p.h ? 'heart' : 'stone' })) };
  },
};

// ================================================================== Stricken
// A web of 3 x 3 x 3 nodes linked along the axes.
const WN = 27, wxyz = c => [c % 3, ((c / 3) | 0) % 3, (c / 9) | 0]; // x, layer, z
const WNB = Array.from({ length: WN }, (_, c) => { const [x, y, z] = wxyz(c), o = []; for (const [a, b, d] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const X = x + a, Y = y + b, Z = z + d; if (X >= 0 && Y >= 0 && Z >= 0 && X < 3 && Y < 3 && Z < 3) o.push(X + Y * 3 + Z * 9); } return o; });
const WD = new Uint8Array(WN * WN); for (let i = 0; i < WN; i++) for (let j = 0; j < WN; j++) { const a = wxyz(i), b = wxyz(j); WD[i * WN + j] = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); }
const PRIME = [4, 10, 12, 13, 14, 16, 22];
const wAt = (s, c) => s.pc.find(p => p.c === c);
export const stricken = {
  id: 'stricken', name: 'Stricken', origin: 'GSV Cargo Cult', view: 'web', seats: 2,
  blurb: 'Hidden beads in hollow globes, hung in a three-dimensional web.',
  rules: ['Each globe hides a bead worth 1 to 5. You see only your own. First place six globes each, then move them along the strands.',
    'Move into an enemy globe to strike. The higher bead wins a point and is shown. Win by one and the loser is only driven back and weakened; win by more and it is removed. A winning bead tires by 1. Equal beads both fall.',
    'Every point belongs to the side whose globe is nearest along the strands. The seven prime points, at the centre and the face centres, count double.',
    'Once per game, seal a Foretell. For your next two moves your strikes count +1, and winning one earns 3 points.',
    'When the moves run out the higher score wins. Hold 22 of the 27 points at once, six of them prime, and the rest of the web falls to you: a Full Web.'],
  create(o = {}) {
    const s = base(o); s.pc = []; s.nid = 1; s.bag = [0, 1].map(() => shuffle(s, [1, 2, 3, 4, 5, 2 + ri(s, 3)]));
    s.left = o.moves ? o.moves * 2 : 28; s.fore = [1, 1]; s.foreT = [0, 0]; s.bonus = [0, 0]; s.peek = s.v === 'cheat' ? 1 : 0; s.full = -1;
    return s;
  },
  legal(s) {
    if (s.over) return [];
    const me = s.turn, out = [];
    if (s.bag[me].length) { for (let c = 0; c < WN; c++) if (!wAt(s, c)) out.push({ to: c }); return out; }
    for (const p of s.pc) if (p.o === me) for (const x of WNB[p.c]) { const q = wAt(s, x); if (!q || q.o !== me) out.push({ from: p.c, to: x }); }
    if (s.fore[me] && out.length) out.push({ btn: 'foretell', label: 'Seal a Foretell' });
    return out.length ? out : [{ btn: 'pass', label: 'Pass' }];
  },
  owner(s) {
    const out = new Array(WN);
    for (let c = 0; c < WN; c++) {
      let a = 99, b = 99;
      for (const p of s.pc) { const d = WD[c * WN + p.c]; if (p.o) { if (d < b) b = d; } else if (d < a) a = d; }
      out[c] = a < b ? 0 : b < a ? 1 : -1;
    }
    return out;
  },
  score(s) { const sc = s.bonus.slice(); this.owner(s).forEach((o, c) => { if (o >= 0) sc[o] += PRIME.includes(c) ? 2 : 1; }); return sc; },
  act(s, a) {
    const me = s.turn;
    if (a.btn === 'foretell') { s.fore[me] = 0; s.foreT[me] = 2; s.ev.push({ e: 'note', c: 13, text: 'Foretell sealed', o: me }); return; }
    if (s.bag[me].length) { s.pc.push({ id: s.nid++, o: me, c: a.to, v: s.bag[me].pop(), shown: 0 }); s.ev.push({ e: 'place', c: a.to, o: me }); }
    else {
      if (!a.btn) {
        const p = wAt(s, a.from), q = wAt(s, a.to);
        if (!q) { p.c = a.to; s.ev.push({ e: 'move', c: a.to, o: me }); }
        else {
          const pv = p.v + (s.foreT[me] ? 1 : 0);
          s.ev.push({ e: 'clash', c: a.to, text: `${pv} : ${q.v}`, o: me });
          const d = pv - q.v, lose = (r, back) => {
            if (Math.abs(d) === 1 && r.v > 1) { const to = back ?? WNB[r.c].find(x => !wAt(s, x)); if (to !== undefined) { r.c = to; r.v--; r.shown = 1; return; } }
            s.pc = s.pc.filter(x => x !== r); s.ev.push({ e: 'take', c: r.c, o: r.o });
          };
          if (d === 0) { lose(q); lose(p); } else if (d > 0) lose(q); else lose(p, a.from);
          if (pv > q.v) { p.c = a.to; p.shown = 1; p.v = Math.max(1, p.v - 1); s.bonus[me] += 1; if (s.foreT[me]) { s.bonus[me] += 3; s.foreT[me] = 0; s.ev.push({ e: 'note', c: a.to, text: 'Foretold +3', good: 1 }); } }
          if (pv < q.v) { q.shown = 1; q.v = Math.max(1, q.v - 1); s.bonus[q.o] += 1; }
        }
      }
      if (s.foreT[me]) s.foreT[me]--;
      s.left--;
      const own = this.owner(s), cnt = [0, 1].map(w => s.pc.filter(p => p.o === w).length);
      for (const w of [0, 1]) if (own.filter(o => o === w).length >= 22 && PRIME.filter(c => own[c] === w).length >= 6) { s.full = w; const sc = this.score(s); sc[w] += 50; return end(s, sc, 'A Full Web: every point in the game-space held at once.'); }
      if (s.left <= 0 || !cnt[0] || !cnt[1]) { const sc = this.score(s); return end(s, sc, `The web is counted: ${sc[0]} to ${sc[1]}.`); }
    }
    s.ply++; s.turn = 1 - me;
  },
  ai(s) {
    const me = s.turn, acts = this.legal(s), sees = q => q.shown || (me === 0 && s.peek);
    const guess = q => (sees(q) ? q.v : 3);
    if (s.bag[me].length) return best(s, acts, a => (PRIME.includes(a.to) ? 2 : 0) + WNB[a.to].length * 0.5 - WNB[a.to].filter(x => wAt(s, x)?.o === me).length * 1.5 + WNB[a.to].filter(x => wAt(s, x) && wAt(s, x).o !== me).length * (s.bag[me][s.bag[me].length - 1] - 3), 3);
    const sc0 = this.score(s), now = sc0[me] - sc0[1 - me];
    const val = a => {
      if (a.btn) return -9;
      const p = wAt(s, a.from), q = wAt(s, a.to), pv = p.v + (s.foreT[me] ? 1 : 0);
      if (q) { const d = pv - guess(q); return (sees(q) ? (d > 1 ? 9 : d > 0 ? 4 : d === 0 ? -1 : -8) : d * 3 - 0.5) + (s.foreT[me] && d > 0 ? 3 : 0); }
      const from = p.c; p.c = a.to; const sc = this.score(s); let v = (sc[me] - sc[1 - me] - now) * 0.6;
      for (const x of WNB[a.to]) { const r = wAt(s, x); if (r && r.o !== me) v += (p.v - guess(r)) * 1.2 - 0.5; }
      p.c = from; return v;
    };
    const b = best(s, acts.filter(a => a.btn !== 'foretell'), val, 10);
    if (s.fore[me] && b.to !== undefined) { const q = wAt(s, b.to), p = wAt(s, b.from); if (q && p.v + 1 > guess(q) && rnd(s) < 0.6) return acts.find(a => a.btn === 'foretell'); }
    return b;
  },
  result,
  status(s) { const sc = this.score(s); return s.bag[0].length || s.bag[1].length ? `Placing globes · next bead ${s.bag[0][s.bag[0].length - 1] ?? '–'}` : `${sc[0]} · ${sc[1]} · ${Math.ceil(s.left / 2)} moves left`; },
  board(s) {
    return { cells: Array.from({ length: WN }, (_, c) => { const [x, y, z] = wxyz(c); return { x, y, z }; }), edges: WNB.flatMap((l, c) => l.filter(x => x > c).map(x => [c, x])), own: this.owner(s), prime: PRIME,
      pieces: s.pc.map(p => ({ id: p.id, c: p.c, o: p.o, model: 'globe', label: p.o === 0 || p.shown || s.peek || s.over ? String(p.v) : '?' })) };
  },
};
