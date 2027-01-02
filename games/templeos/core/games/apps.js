// The working programs of ::/Apps, each turned into a short challenge.
import { Sim, inp, topCam, bar } from '../sim.js';
import { G } from '../tuning.js';
import { clamp, damp, TAU } from '../util.js';
import { QUIZ } from '../data/words.js';

const shuffle = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = r.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const study = (s, o = {}) => { s.world = { env: 'indoor', shadow: 14, people: true, ground: { flat: 'flag', size: 100 }, lamps: [{ x: -3, y: 4, z: 2, I: 40, d: 20 }, { x: 4, y: 4, z: -1, I: 30, d: 20 }], minLamps: 1, weather: 'motes', ...o }; s.box(0, 5, -6, 30, 10, .5, 'ashlar'); for (let i = -3; i <= 3; i++) s.prop('panel', i * 2.6, -5.7, { y: .5 }); };
const pick = I => I.cmd || (/^[1-9]$/.test(I.key) ? '#' + (+I.key - 1) : '');
const choose = (s, I) => { const c = pick(I); if (!c || !s.ui) return ''; const it = c[0] === '#' ? s.ui.items[+c.slice(1)] : s.ui.items.find(i => i.id === c); return it && !it.off ? it.id : ''; };

// ------------------------------------------------------------------ Vocabulary
export class Vocab extends Sim {
  constructor(o) {
    super(o); this.goal = this.n(G.vocab.goal, 1); study(this);
    this.prop('lectern', 0, 0, { s: 1.6 }); this.prop('menorah', -3, -2, { s: 1.3 }); this.prop('menorah', 3, -2, { s: 1.3 });
    this.cam = { mode: 'fixed', pos: [0, 2.6, 6], at: [0, 1.8, 0], fov: 50 }; this.ctl = { stick: false };
    this.deck = shuffle(QUIZ, this.r); this.right = 0; this.setHp(G.vocab.lives); this.gems = []; this.ask();
  }
  ask() {
    const q = this.q = this.deck.pop(), opts = shuffle([q, ...shuffle(this.deck, this.r).slice(0, 3)], this.r); this.opts = opts; this.lock = false;
    this.setUI({ kind: 'quiz', title: q[0], sub: `Word ${this.right + 1} of ${this.goal}`, items: opts.map((o, i) => ({ id: String(i), label: o[2], key: String(i + 1) })) });
  }
  step(dt, I) {
    this.gems.forEach((g, i) => { g.ry += dt; g.y = 3.2 + Math.sin(this.t * 2 + i) * .1; });
    if (this.lock) return; const c = choose(this, I); if (!c) return;
    const ok = this.opts[+c] === this.q; this.lock = true; this.hurtT = 0;
    this.setUI({ ...this.ui, items: this.ui.items.map((it, i) => ({ ...it, off: true, tone: this.opts[i] === this.q ? 'good' : i === +c ? 'bad' : '' })), text: ok ? 'Correct' : 'Incorrect' });
    if (ok) { this.right++; this.award(100 + this.streak * 10); this.sfx('confirm'); this.gems.push(this.add({ m: 'gem', x: (this.right - (this.goal + 1) / 2) * .7, y: 3.2, z: 0, s: .6, tint: '#60e090' })); this.fx('burst', 0, 2.2, 0, { c: '#60e090' }); }
    else this.hurt(1, `"${this.q[0]}" means: ${this.q[2]}`);
    this.progress = this.right / this.goal;
    if (this.right >= this.goal) this.win(this.right > 1 ? `${this.right} words defined.` : "Correct.", this.hp);
    else if (this.state === 'play') this.after(ok ? 1 : 2.6, () => this.ask());
  }
  hud() { return [['Correct', `${this.right}/${this.goal}`]]; }
  bot() { return !this.lock && (this.bt = (this.bt || 0) + 1) % (this.quick ? 5 : 90) === 0 ? inp({ cmd: String(this.opts.indexOf(this.q)) }) : inp(); }
}

// ------------------------------------------------------------------ Logic
export const GATES = { AND: (a, b) => a & b, OR: (a, b) => a | b, NAND: (a, b) => 255 ^ (a & b), NOR: (a, b) => 255 ^ (a | b), XOR: (a, b) => a ^ b, NOT: a => 255 ^ a };
const IN = { A: 0xf0, B: 0xcc, C: 0xaa };
// [name, slots, solution]
const PUZZLES = [
  ['Either switch', 1, [['OR', 'A', 'B']]], ['Not both', 1, [['NAND', 'A', 'B']]], ['One but not both', 1, [['XOR', 'B', 'C']]],
  ['A and (B or C)', 2, [['OR', 'B', 'C'], ['AND', 'A', 'G1']]], ['Odd parity', 2, [['XOR', 'A', 'B'], ['XOR', 'G1', 'C']]],
  ['All three', 2, [['AND', 'A', 'B'], ['AND', 'G1', 'C']]], ['Neither, or C', 2, [['NOR', 'A', 'B'], ['OR', 'G1', 'C']]],
  ['Majority of three', 4, [['AND', 'A', 'B'], ['XOR', 'A', 'B'], ['AND', 'G2', 'C'], ['OR', 'G1', 'G3']]],
];
export function evalCircuit(g) { const v = { ...IN }; g.forEach(([op, a, b], i) => { v['G' + (i + 1)] = GATES[op](v[a] ?? 0, v[b] ?? 0) & 255; }); return v; }
const hex2 = v => '0x' + v.toString(16).toUpperCase().padStart(2, '0');
export class Logic extends Sim {
  constructor(o) {
    super(o); this.goal = this.n(G.logic.puzzles, 1);
    this.world = { env: 'studio', shadow: 16, ground: { flat: 'concrete', size: 100, mat: { color: 0x1c3a2c } } };
    this.list = [PUZZLES[0], this.r.pick(PUZZLES.slice(1, 3)), ...shuffle(PUZZLES.slice(3, 7), this.r).slice(0, 2)];
    this.k = 0; this.edits = 0; this.cam = topCam(21, 14, 1.1, [-1.5, 0, 0]); this.ctl = { stick: false };
    this.hint = 'Logic.HC searches for a circuit that matches a truth table. Here you are the search. A=0xF0, B=0xCC, C=0xAA.'; this.load();
  }
  load() {
    const [name, n, sol] = this.list[this.k]; this.name = name; this.sol = sol; this.want = evalCircuit(sol)['G' + n];
    this.g = Array.from({ length: n }, (_, i) => ['AND', i ? 'G' + i : 'A', 'A']); if (evalCircuit(this.g)['G' + n] === this.want) this.g[0][0] = 'OR';
    this.slot = 0; this.lock = false; this.draw();
  }
  srcs(i) { return ['A', 'B', 'C', ...Array.from({ length: i }, (_, k) => 'G' + (k + 1))]; }
  draw() {
    for (const e of this.ents) e.dead = true; const v = this.v = evalCircuit(this.g), out = v['G' + this.g.length];
    this.pos = { A: { x: -9, z: -4 }, B: { x: -9, z: 0 }, C: { x: -9, z: 4 } };
    const bits = (x, z, val, c) => { for (let b = 0; b < 8; b++) this.add({ m: 'cube', x: x - 1.4 + b * .4, z: z + 1.1, s: .32, sy: val >> (7 - b) & 1 ? 1.5 : .3, tint: val >> (7 - b) & 1 ? c : '#333333' }); };
    for (const k of 'ABC') { const p = this.pos[k]; this.add({ m: 'cube', x: p.x, z: p.z, sx: 1.4, sy: .6, sz: 1.2, tint: '#3060a0', label: `${k} ${hex2(v[k])}`, labelY: 1.2, mark: ['●', '▲', '■']['ABC'.indexOf(k)] }); bits(p.x, p.z, v[k], '#60a0ff'); }
    this.g.forEach(([op], i) => { const p = this.pos['G' + (i + 1)] = { x: -4 + i * (8 / Math.max(1, this.g.length)), z: this.g.length > 1 ? (i % 2 ? 2.5 : -2.5) : 0 }; this.add({ m: 'cube', x: p.x, z: p.z, sx: 2.4, sy: .8, sz: 1.4, tint: i === this.slot ? '#c89030' : '#505860', label: i === this.slot ? `G${i + 1} ${op}` : '', labelY: 1.4, labelK: 'deed' }); bits(p.x, p.z, v['G' + (i + 1)], '#ffc040'); });
    this.add({ m: 'core', x: 6, z: -1.5, tint: out === this.want ? '#40ff80' : '#ff5040', label: `Out ${hex2(out)}`, labelY: 2.4, labelK: out === this.want ? 'done' : 'foe', mark: out === this.want ? '✓' : '✕' }); bits(6, -1, out, '#ff8060');
    this.add({ x: 6, z: 3, label: `Want ${hex2(this.want)}`, labelY: 1, labelK: 'done', mark: '◎' }); bits(6, 2.5, this.want, '#60ff90');
    const g = this.g[this.slot], row = (r, val) => Array.from({ length: 8 }, (_, b) => (val >> (7 - b) & 1 ? '1' : '0')).join('');
    this.setUI({ kind: 'panel', title: `Circuit ${this.k + 1}: ${this.name}`, pre: `A    ${row(0, IN.A)}  ${hex2(IN.A)}\nB    ${row(0, IN.B)}  ${hex2(IN.B)}\nC    ${row(0, IN.C)}  ${hex2(IN.C)}\n` + this.g.map(([op, a, b], i) => `G${i + 1}   ${row(0, v['G' + (i + 1)])}  ${op === 'NOT' ? `NOT ${a}` : `${a} ${op} ${b}`}`).join('\n') + `\nWant ${row(0, this.want)}  ${hex2(this.want)}`,
      grid: true, items: [...(this.g.length > 1 ? this.g.map((_, i) => ({ id: 's' + i, label: 'G' + (i + 1), on: i === this.slot })) : []), ...Object.keys(GATES).map(op => ({ id: 'o' + op, label: op, on: g[0] === op })), { id: 'a', label: `In 1: ${g[1]}` }, ...(g[0] === 'NOT' ? [] : [{ id: 'b', label: `In 2: ${g[2]}` }]), { id: 'hint', label: 'Hint' }] });
  }
  step(dt, I) {
    this.g.forEach(([op, a, b], i) => { const p = this.pos['G' + (i + 1)]; for (const s of op === 'NOT' ? [a] : [a, b]) { const q = this.pos[s]; this.line([q.x, .5, q.z], [p.x, .5, p.z], '#e0b040', .06); } });
    const l = this.pos['G' + this.g.length]; this.line([l.x, .5, l.z], [6, .8, -1.5], '#ff8060', .08);
    if (this.lock || !I.cmd) return; const c = I.cmd, g = this.g[this.slot], S = this.srcs(this.slot);
    if (c[0] === 's') this.slot = +c[1]; else if (c[0] === 'o') { g[0] = c.slice(1); this.edits++; }
    else if (c === 'a') { g[1] = S[(S.indexOf(g[1]) + 1) % S.length]; this.edits++; } else if (c === 'b') { g[2] = S[(S.indexOf(g[2]) + 1) % S.length]; this.edits++; }
    else if (c === 'hint') { const i = this.g.findIndex((q, i) => q.join() !== this.sol[i].join()); if (i >= 0) { this.g[i] = [...this.sol[i]]; this.slot = i; this.hints = (this.hints || 0) + 1; } }
    else if (c === 'solve') this.g = this.sol.map(q => [...q]);
    this.sfx('click'); this.draw();
    if (this.v['G' + this.g.length] === this.want) {
      this.lock = true; this.k++; this.award(250); this.sfx('chime'); this.fx('burst', 6, 1.5, -1.5, { c: '#40ff80', n: 30, s: 2 }); this.say('Truth table matched!', 1.5); this.progress = this.k / this.goal;
      if (this.k >= this.goal) this.win(`${this.goal} circuit${this.goal > 1 ? 's' : ''} synthesised.`, !this.hints ? 3 : this.hints < 3 ? 2 : 1); else this.after(1.5, () => this.load());
    }
  }
  hud() { return [['Solved', `${this.k}/${this.goal}`], ['Edits', this.edits]]; }
  bot() { return !this.lock && (this.bt = (this.bt || 0) + 1) % (this.quick ? 5 : 60) === 0 ? inp({ cmd: 'hint' }) : inp(); }
}

// ------------------------------------------------------------------ Budget
const ACCTS = [['BANK', '#3060d0'], ['CASH', '#30a050'], ['CREDIT', '#d04040'], ['RENT', '#808080'], ['CAR', '#c08030'], ['UTILITIES', '#d0c040'], ['CHARITY', '#a060c0'], ['MISC', '#60b0b0']];
const BILLS = [['Pay the landlord', 'BANK', 'RENT', 900], ['Fill the tank', 'CASH', 'CAR', 45], ['Electric bill', 'BANK', 'UTILITIES', 80], ['Gift to the food bank', 'CASH', 'CHARITY', 25], ['Withdraw spending money', 'BANK', 'CASH', 200], ['Pay off the card', 'BANK', 'CREDIT', 150], ['New tyres, charged to the card', 'CREDIT', 'CAR', 300], ['Water bill', 'BANK', 'UTILITIES', 40], ['Birthday present', 'CASH', 'MISC', 30], ['Bus pass on the card', 'CREDIT', 'MISC', 60]];
export class Budget extends Sim {
  constructor(o) {
    super(o); this.goal = this.n(G.budget.months, 1); study(this);
    this.prop('desk', 0, 0, { s: 2 }); this.prop('scroll', 0, 0, { y: 1.82, s: 2 }); this.prop('scales', -4, -2, { y: 2.6 });
    this.bal = { JOB: 0, BANK: 1500, CASH: 300, CREDIT: 0, RENT: 0, CAR: 0, UTILITIES: 0, CHARITY: 0, MISC: 0 };
    this.stacks = ACCTS.map(([a, c], i) => this.add({ m: 'beam', x: (i - 3.5) * 1.1, z: 3, sx: .7, sz: .7, sy: .1, tint: c, labelY: 0, a }));
    this.list = shuffle(BILLS, this.r).slice(0, this.goal); this.k = 0; this.miss = 0; this.ledger = [];
    this.cam = { mode: 'fixed', pos: [0, 5, 13], at: [0, 1.5, 1], fov: 50 }; this.ctl = { stick: false };
    this.hint = 'Double-entry bookkeeping: credit the account money comes from, debit the one it goes to.'; this.post('JOB', 'BANK', 2000, 'Monthly pay (template)'); this.ask();
  }
  post(from, to, amt, d) { this.bal[from] -= amt; this.bal[to] += amt; this.ledger.unshift(`${from.padEnd(6)}→ ${to.padEnd(9)} ${String(amt).padStart(5)}  ${d}`); }
  ask() { this.from = null; this.lock = false; this.show(); }
  show() { const [d, , , amt] = this.list[this.k]; this.setUI({ kind: 'panel', title: `${d}: $${amt}`, text: this.from ? `From ${this.from}. Now pick where it goes (debit).` : 'Where does the money come from (credit)?', pre: this.ledger.slice(0, 5).join('\n'), grid: true, items: ACCTS.map(([a, c]) => ({ id: a, label: a, sub: '$' + this.bal[a], color: c, on: a === this.from })) }); }
  step(dt, I) {
    for (const s of this.stacks) { s.sy = damp(s.sy, .1 + Math.max(0, Math.abs(this.bal[s.a])) / 900, 5, dt); s.labelY = s.sy + .4; }
    if (this.lock) return; const c = choose(this, I); if (!c) return; this.sfx('click');
    if (!this.from) { this.from = c; return this.show(); }
    const [d, f, t, amt] = this.list[this.k];
    if (this.from === f && c === t) {
      this.post(f, t, amt, d); this.k++; this.award(150); this.sfx('coin'); this.lock = true; this.progress = this.k / this.goal;
      const s = this.stacks.find(s => s.a === t); this.fx('burst', s.x, s.sy, s.z, { c: '#ffd040' });
      if (this.k >= this.goal) return this.win('The books balance.', this.miss === 0 ? 3 : this.miss < 3 ? 2 : 1);
      this.say('Posted.', 1); this.after(.8, () => this.ask());
    } else { this.miss++; this.sfx('no'); this.say(this.miss > 1 ? `Try ${f} → ${t}` : 'That entry doesn\'t look right.', 2); this.ask(); }
  }
  hud() { return [['Posted', `${this.k}/${this.goal}`], ['Bank', '$' + this.bal.BANK], ['Slips', this.miss]]; }
  bot() { if (this.lock || (this.bt = (this.bt || 0) + 1) % (this.quick ? 5 : 50)) return inp(); return inp({ cmd: this.list[this.k][this.from ? 2 : 1] }); }
}

// ------------------------------------------------------------------ TimeClock
const JOBS = ['Write a sprite editor', 'Tune the compiler', 'Compose a hymn', 'Fix the mouse driver', 'Document DolDoc'];
const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
export class TimeClock extends Sim {
  constructor(o) {
    super(o); this.goal = this.n(G.timeclock.shifts, 1); study(this);
    this.prop('disc', 0, -5.5, { y: 5, s: 3, sy: 2, rx: Math.PI / 2, tint: '#e8e0c8' }); this.prop('ring', 0, -5.2, { y: 5, s: 3, rx: Math.PI / 2, tint: '#c8a040' });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; this.prop('cube', Math.sin(a) * 2.6, -5.25, { y: 5 + Math.cos(a) * 2.6 - .1, s: i % 3 ? .15 : .3, tint: '#302820' }); }
    this.worker = this.add({ p: 'civ3', x: -5, z: 0, ry: .6, clip: 'work' });
    this.cam = { mode: 'fixed', pos: [-1, 4, 11], at: [-1, 3.6, -3], fov: 50 }; this.ctl = { stick: false, a: 'Punch' };
    this.now = 8 * 60; this.k = 0; this.total = 0; this.err = 0; this.rep = []; this.jobs = shuffle(JOBS, this.r); this.rate = this.quick ? 600 : 70;
    this.hint = 'PunchIn when the shift starts and PunchOut when it ends. Then read the TimeRep.'; this.next();
  }
  next() { this.start = Math.ceil((this.now + (this.quick ? 20 : 60)) / 30) * 30; this.stop = this.start + (this.quick ? 60 : this.r.pick([90, 120, 150, 180])); this.inAt = null; this.ui2(); }
  ui2() { this.setUI({ kind: 'panel', title: this.jobs[this.k % 5], text: `Scheduled ${hm(this.start)} to ${hm(this.stop)}.`, pre: this.rep.slice(-6).join('\n') || 'No entries yet.', items: [{ id: 'in', label: 'PunchIn;', off: this.inAt !== null }, { id: 'out', label: 'PunchOut;', off: this.inAt === null }] }); }
  step(dt, I) {
    this.now += dt * this.rate; const c = I.cmd || (I.pa ? (this.inAt === null ? 'in' : 'out') : '');
    if (c === 'in') { if (this.inAt !== null) this.say('Already Punched-In'); else { this.inAt = this.now; this.err += Math.abs(this.now - this.start); this.rep.push(`IN  ${hm(this.now)}  ${this.jobs[this.k % 5]}`); this.sfx('clunk'); this.ui2(); } }
    if (c === 'out' || (this.inAt !== null && this.now > this.stop + 120)) {
      if (this.inAt === null) this.say('Already Punched-Out');
      else { const e = Math.abs(this.now - this.stop); this.err += e; this.total += this.now - this.inAt; this.rep.push(`OUT ${hm(this.now)}`); this.award(Math.max(20, 200 - Math.round(e * 4))); this.sfx('chime'); this.k++; this.progress = this.k / this.goal;
        if (this.k >= this.goal) { this.rep.push(`Week Total: ${hm(this.total)}`); return this.win(`TimeRep week total ${hm(this.total)}, off schedule by ${Math.round(this.err)} minutes.`, this.err < 30 ? 3 : this.err < 90 ? 2 : 1); } this.next(); }
    }
    if (this.inAt === null && this.now > this.start + 90) { this.err += 90; this.say('You missed the start. Rescheduled.'); this.next(); }
    this.worker.clip = this.inAt !== null ? 'work' : 'idle2';
    const hand = (a, L, w, col) => this.line([0, 5, -5], [Math.sin(a) * L, 5 + Math.cos(a) * L, -5], col, w, true);
    hand(this.now / 720 * TAU, 1.6, .1, '#202020'); hand(this.now / 60 * TAU, 2.5, .06, '#202020');
    const tgt = this.inAt === null ? this.start : this.stop, a = tgt / 60 * TAU; this.line([Math.sin(a) * 2.6, 5 + Math.cos(a) * 2.6, -4.9], [Math.sin(a) * 3.4, 5 + Math.cos(a) * 3.4, -4.9], this.inAt === null ? '#40ff80' : '#ff5040', .15);
  }
  hud() { return [['Now', hm(this.now)], [this.inAt === null ? 'Start' : 'Stop', hm(this.inAt === null ? this.start : this.stop)], ['Worked', hm(this.total)]]; }
  bot() { return this.now >= (this.inAt === null ? this.start : this.stop) ? inp({ pa: true }) : inp(); }
}

// ------------------------------------------------------------------ GrModels
const POSES = [['Arms up', { sh: 150, el: 10, hip: 10, knee: 0 }], ['Star jump', { sh: 120, el: 0, hip: 30, knee: 0 }], ['Hands on hips', { sh: 50, el: -100, hip: 8, knee: 0 }], ['T-pose', { sh: 90, el: 0, hip: 5, knee: 0 }], ['Squat', { sh: 80, el: 20, hip: 45, knee: -80 }], ['Flex', { sh: 90, el: 90, hip: 12, knee: 0 }]];
const JOINTS = [['sh', 'Shoulder', 0, 170], ['el', 'Elbow', -120, 120], ['hip', 'Hip', 0, 50], ['knee', 'Knee', -90, 30]];
export class Models extends Sim {
  constructor(o) {
    super(o); this.goal = this.n(G.models.goal, 1);
    this.world = { env: 'studio', shadow: 8, ground: { flat: 'concrete', size: 100, mat: { color: 0x606870 } } };
    this.prop('disc', -1.2, 0, { s: 1.1, sy: 1, tint: '#404850' }); this.prop('disc', 1.4, 0, { s: 1.1, sy: 1, tint: '#404850' });
    this.list = shuffle(POSES, this.r); this.k = 0; this.shirt = '#c03030'; this.cam = { mode: 'fixed', pos: [.1, 1.6, 6], at: [.1, 1.2, 0], fov: 45 }; this.ctl = { stick: false };
    this.hint = 'ManGen builds a figure from joint angles. Match the golden model.'; this.load();
  }
  load() { this.want = this.list[this.k]; this.p = { sh: 20, el: 0, hip: 5, knee: 0 }; if (this.quick) this.p = { ...this.want[1], sh: this.want[1].sh - 10 }; this.cur = { ...this.p }; this.lock = false; this.ui2(); }
  ui2() { this.setUI({ kind: 'panel', title: `Pose: ${this.want[0]}`, text: `Match ${Math.round(this.fit() * 100)}%`, grid: true, items: [...JOINTS.flatMap(([k, n]) => [{ id: k + '-', label: `${n} −` }, { id: k + '+', label: `${n} + ${this.p[k]}°` }]), { id: 'col', label: 'Shirt colour' }, { id: 'ball', label: this.ball ? 'Hide ball' : 'BallGen' }] }); }
  fit() { return clamp(1 - JOINTS.reduce((s, [k]) => s + Math.abs(this.p[k] - this.want[1][k]), 0) / 300, 0, 1); }
  fig(x, p, shirt, pants, skin) {
    const R = d => d * Math.PI / 180, L = (a, b, w, c) => this.line([x + a[0], a[1], 0], [x + b[0], b[1], 0], c, w, true);
    const leg = s => { const h = [s * .1, 0], k = [h[0] + s * Math.sin(R(p.hip)) * .45, -Math.cos(R(p.hip)) * .45], f = [k[0] + s * Math.sin(R(p.hip + p.knee)) * .45, k[1] - Math.cos(R(p.hip + p.knee)) * .45]; return [h, k, f]; };
    const drop = -Math.min(leg(1)[2][1], 0) + .15, up = q => [q[0], q[1] + drop];
    L(up([0, 0]), up([0, .55]), .17, shirt);
    for (const s of [1, -1]) {
      const [h, k, f] = leg(s); L(up(h), up(k), .08, pants); L(up(k), up(f), .065, pants); L(up(f), up([f[0] + s * .12, f[1]]), .05, '#202020');
      const a = [s * .2, .52], e = [a[0] + s * Math.sin(R(p.sh)) * .3, a[1] - Math.cos(R(p.sh)) * .3], w = [e[0] + s * Math.sin(R(p.sh + p.el)) * .28, e[1] - Math.cos(R(p.sh + p.el)) * .28];
      L(up([0, .52]), up(a), .07, shirt); L(up(a), up(e), .055, shirt); L(up(e), up(w), .045, skin);
    }
    return drop + .78;
  }
  step(dt, I) {
    this.heads ||= [this.add({ m: 'orb', s: .28, tint: '#d8a888' }), this.add({ m: 'orb', s: .28, tint: '#d8b040' }), this.add({ m: 'basketball', s: 2.5, hide: true })];
    for (const [k] of JOINTS) this.cur[k] = damp(this.cur[k], this.p[k], 12, dt);
    Object.assign(this.heads[0], { x: -1.2, y: this.fig(-1.2, this.cur, this.shirt, '#304080', '#d8a888') });
    Object.assign(this.heads[1], { x: 1.4, y: this.fig(1.4, this.want[1], '#d8b040', '#b08830', '#d8b040') });
    Object.assign(this.heads[2], { hide: !this.ball, x: .1, y: .4 + Math.abs(Math.sin(this.t * 3)) * 1.5, rx: this.t * 3 });
    if (this.lock || !I.cmd) return; const c = I.cmd;
    if (c === 'col') this.shirt = this.r.pick(['#c03030', '#30a050', '#e0a020', '#9040c0', '#20a0b0']);
    else if (c === 'ball') this.ball = !this.ball;
    else { const j = JOINTS.find(j => j[0] === c.slice(0, -1)); if (!j) return; this.p[j[0]] = clamp(this.p[j[0]] + (c.endsWith('+') ? 10 : -10) * (j[0] === 'hip' ? .5 : 1), j[2], j[3]); }
    this.sfx('tick'); this.ui2();
    if (JOINTS.every(([k]) => Math.abs(this.p[k] - this.want[1][k]) <= 10)) {
      this.lock = true; this.k++; this.award(400); this.sfx('chime'); this.fx('burst', -1.2, 1.2, 0, { n: 30 }); this.say('A match!', 1.2); this.progress = this.k / this.goal;
      if (this.k >= this.goal) this.win('Your figures match the models.', this.par(this.t, 90)); else this.after(1.3, () => this.load());
    }
  }
  hud() { return [['Poses', `${this.k}/${this.goal}`], bar('Match', this.fit(), '#e0b040')]; }
  bot() { if (this.lock || (this.bt = (this.bt || 0) + 1) % 6) return inp(); const j = JOINTS.find(([k]) => Math.abs(this.p[k] - this.want[1][k]) > 5); return j ? inp({ cmd: j[0] + (this.p[j[0]] < this.want[1][j[0]] ? '+' : '-') }) : inp(); }
}
