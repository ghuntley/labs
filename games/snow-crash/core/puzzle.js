// Short set-piece puzzles. Each exposes plain state for the interface to draw.
import { T } from './tuning.js';
import { Sim } from './sim.js';
import { clamp, approach } from './util.js';

const JOBS = [['Deliver contracts to a franchisee', 0], ['First notice: one payment late', 1], ['Third notice on an overdue loan', 2], ['Courier a signed lease across town', 0], ['Fourth notice. He stopped answering', 2], ['Polite first reminder about dues', 1], ['Rush an envelope to Burbank', 0]];
const DESKS = ['Kourier', 'In person', 'Deadbeaters'];
const GALLEY = ['Gut', 'Scale', 'Chop', 'Boil'];
const CODE = ['ISOLATE', 'PAYLOAD', 'CHECKSUM', 'SNOWSCAN', 'ANTIVIRUS'];
const SELF = ['Yours Truly', 'RadiKS', 'Mom', 'Hiro', 'Fido', 'The plank'];
const NOISE = ['ba ma zu', 'na la amu', 'falabala', 'a gi a gi', 'lu re men', 'aria su su'];

export class Puzzle extends Sim {
  constructor(beat, o = {}) {
    super(beat, o);
    this.kind = this.p.kind || 'lock'; this.n = 0; this.miss = 0; this.cool = 0; this.sel = 0; this.nav = 0; this.msg = '';
    const q = this.quick, W = this.D.win * (1 + this.ease);
    this.W = W;
    switch (this.kind) {
      case 'lock': case 'push': case 'snowscan':
        this.type = 'timing'; this.goal = q ? 2 : { lock: 5, push: 5, snowscan: 7 }[this.kind];
        this.title = { lock: 'Slip the cuffs', push: 'Shove the tablet', snowscan: 'SnowScan' }[this.kind];
        this.help = { lock: 'Press when the pick crosses the bright zone.', push: 'Heave when the cabin lurches and the marker hits the zone.', snowscan: 'Fire the antidote as each viral block lines up.' }[this.kind];
        this.pos = 0; this.dir = 1; this.speed = this.kind === 'snowscan' ? 0.9 : 0.7; this.newZone(); break;
      case 'turfnet': case 'galley':
        this.type = 'sort'; this.goal = q ? 3 : this.kind === 'turfnet' ? 7 : 12;
        this.title = this.kind === 'turfnet' ? 'Turfnet' : 'Fish duty';
        this.opts = this.kind === 'turfnet' ? DESKS : GALLEY;
        this.help = this.kind === 'turfnet' ? 'Deliveries go to Kouriers, first notices in person, later ones to Deadbeaters.' : 'Work the line: do what the cook shouts before the order goes cold.';
        this.limit = this.kind === 'turfnet' ? 0 : 3.2 * W; this.deal(); break;
      case 'memo':
        this.type = 'memo'; this.goal = 1; this.title = 'NEW TP POOL REGULATIONS'; this.help = 'Marietta estimates 15.62 minutes. Finish between 14:00 and 15:36, and reread one page.';
        this.pages = 4; this.page = 0; this.seen = new Set([0]); this.reread = false; this.mins = q ? 12 : 0; this.lo = 14; this.hi = 15.6;
        this.rate = o.speech ? clamp(this.lo / o.speech, T.voiceMemoMinRate, 0.75) : 0.75; break;
      case 'polygraph': case 'resist':
        this.type = this.kind === 'polygraph' ? 'calm' : 'resist'; this.goal = q ? 3 : this.kind === 'polygraph' ? clamp(Math.round((o.speech || 0) * 0.85), 24, T.voiceCalmMaxS) : 8;
        this.title = this.kind === 'polygraph' ? 'Polygraph' : 'Hold on';
        this.help = this.kind === 'polygraph' ? 'Hold to breathe in, release to breathe out. Keep the needle inside the band.' : 'The chanting wears you down. Pick the one thing that is really yours.';
        this.v = 0.5; this.vel = 0; this.band = 0.5; this.stress = 0; this.trace = [];
        if (this.type === 'resist') { this.type = 'sort'; this.limit = 4 * W; this.deal(); }
        break;
      case 'hack':
        this.type = 'code'; this.goal = q ? 1 : 4; this.title = 'Flatland'; this.help = 'Type the highlighted command, or tap the matching keys.'; this.word(); break;
      case 'tablet':
        this.type = 'tiles'; this.size = 3; this.goal = 9; this.title = 'The nam-shub of Enki'; this.help = 'Turn each fragment until the wedge marks line up.';
        this.tiles = Array.from({ length: 9 }, () => this.R.int(1, 3)); if (q) this.tiles = this.tiles.map((t, i) => (i < 2 ? 3 : 0));
        this.cur = 0; this.count9(); break;
    }
  }
  verbs() {
    return { timing: [this.kind === 'push' ? 'Heave' : this.kind === 'lock' ? 'Pick' : 'Execute', '', ''], sort: ['Choose', '', ''], memo: ['Next page', 'Reread', 'Sign off'], calm: ['Breathe in', '', ''], code: ['Type', '', ''], tiles: ['Turn', 'Undo', ''] }[this.type];
  }
  good(label, pts = 100) { this.add(pts, label); this.emit('good', { n: this.n }); if (this.sayT <= 1) this.say(); }
  bad(why, dmg = 12) { this.miss++; this.mercy = 0; this.emit('bad', { why }); this.msg = why; this.hurt(dmg, why); }
  newZone() { do this.zone = this.R.range(0.15, 0.85); while (Math.abs(this.zone - this.pos) < 0.35); this.zw = T.timingWindow * this.W * (1 - this.n * 0.06); }
  deal() {
    if (this.kind === 'turfnet') { const j = JOBS[this.n % JOBS.length]; this.ask = j[0]; this.ans = j[1]; if (this.n === this.goal - 1 && !this.quick) { this.ask = 'PRIORITY: your records, to #4649 Compton'; this.ans = 1; this.final = true; } }
    else if (this.kind === 'galley') { let a; do a = this.R.int(0, 3); while (a === this.ans); this.ans = a; this.ask = GALLEY[a] + '!'; }
    else { const right = SELF[this.n % SELF.length]; this.opts = [0, 1, 2].map(i => NOISE[(this.n + i * 2) % NOISE.length]); this.ans = this.R.int(0, 2); this.opts[this.ans] = right; this.ask = 'Remember who you are'; }
    this.left = this.limit; this.sel = 0;
  }
  word() {
    this.target = this.n === this.goal - 1 ? 'SNOWSCAN' : CODE[this.n % 3]; this.typed = 0;
    this.rekey();
  }
  rekey() {
    const c = this.target[this.typed], set = new Set([c]); while (set.size < 4) set.add('ABCDEFGHIJKLMNOPRSTUVX'[this.R.int(0, 21)]);
    this.keys = [...set].sort(() => this.R() - 0.5); this.keys.sort(); this.sel = 0;
  }
  count9() { this.n = this.tiles.filter(t => t % 4 === 0).length; }

  navStep(I) {
    const d = I.x > 0.5 ? 1 : I.x < -0.5 ? -1 : I.y < -0.5 ? 2 : I.y > 0.5 ? -2 : 0, fresh = d && d !== this.nav; this.nav = d;
    return fresh ? d : 0;
  }

  step(dt, I) {
    this.cool -= dt;
    const nav = this.navStep(I);
    switch (this.type) {
      case 'timing': {
        this.pos += this.dir * this.speed * dt * (this.D.tele > 1 ? 0.8 : 1);
        if (this.pos > 1) { this.pos = 1; this.dir = -1; } if (this.pos < 0) { this.pos = 0; this.dir = 1; }
        if ((this.take('a') || I.pick >= 0) && this.cool <= 0) {
          const e = Math.abs(this.pos - this.zone); this.cool = 0.45;
          if (e < this.zw / 2 + 0.01) { this.n++; this.speed += 0.08; const perfect = e < T.perfectWindow; this.good(perfect ? 'Perfect' : 'Got it', perfect ? 200 : 100); this.msg = ''; this.newZone(); }
          else this.bad(this.kind === 'lock' ? 'The cuffs held' : this.kind === 'push' ? 'The tablet wouldn’t budge' : 'SnowScan missed the payload', 15);
        }
        break;
      }
      case 'sort': {
        const N = this.opts.length;
        if (nav) { this.sel = (this.sel + Math.sign(nav) + N) % N; this.emit('move'); }
        let pick = I.pick >= 0 && I.pick < N ? I.pick : this.take('a') ? this.sel : -1;
        if (this.limit) { this.left -= dt; if (this.left <= 0 && pick < 0) { this.bad(this.kind === 'galley' ? 'Thrown off the line' : 'Lost in the chanting', 15); this.deal(); break; } }
        if (pick < 0 || this.cool > 0) break;
        this.cool = 0.15;
        if (pick === this.ans) { this.n++; this.msg = this.final ? 'No punk on a skateboard is carrying this.' : ''; this.good(this.final ? 'I’ll drive it myself' : 'Right', 80); if (this.n < this.goal) this.deal(); }
        else { this.bad(this.kind === 'turfnet' ? 'Turfnet flagged your franchise' : this.kind === 'galley' ? 'Thrown off the line' : 'Lost in the chanting', 12); if (this.kind !== 'turfnet') this.deal(); }
        break;
      }
      case 'memo': {
        this.mins += dt * (this.quick ? 3 : this.rate);
        if (this.take('a') || nav === 1 || I.pick === 0) { if (this.page < this.pages - 1) { this.page++; this.seen.add(this.page); this.emit('move'); } else this.emit('deny'); }
        if (this.take('b') || nav === -1 || I.pick === 1) { if (this.page > 0) { this.page--; this.reread = true; this.emit('move'); this.msg = 'Rereading noted. Approved.'; } else this.emit('deny'); }
        if (this.take('c') || I.pick === 2) {
          if (this.seen.size < this.pages) { this.msg = 'You haven’t read every page.'; this.emit('deny'); }
          else if (this.mins < 10) { this.msg = 'Under ten minutes: attitude counseling.'; this.bad('Sent to attitude counseling', 25); }
          else if (this.mins < this.lo) { this.msg = 'Too fast. Skimming is suspicious.'; this.bad('Flagged for skimming', 20); }
          else { this.n = 1; this.good(this.reread ? 'Efficient' : 'Acceptable', this.reread ? 500 : 250); }
        }
        if (this.mins > this.hi + 0.02 && !this.n) { if (this.seen.size === this.pages) { this.n = 1; this.good('A little slow, but compliant', 100); } else { this.bad('Reading comprehension review', 40); this.mins = 10; } }
        this.progress = Math.min(0.99, this.mins / this.lo);
        break;
      }
      case 'calm': {
        this.take('a');
        const up = I.a || I.y > 0.3 || I.pick >= 0;
        this.band = 0.5 + Math.sin(this.t * 0.7) * 0.22 + Math.sin(this.t * 1.9) * 0.05;
        this.bw = 0.17 * this.W;
        if ((this.joltT = (this.joltT ?? 4) - dt) <= 0) { this.joltT = this.R.range(3, 5); this.vel += (this.R() < 0.5 ? -1 : 1) * 0.5; this.emit('jolt'); this.say(); }
        this.vel = approach(this.vel, up ? 0.45 : -0.4, 1.8 * dt); this.v = clamp(this.v + this.vel * dt, 0, 1);
        this.inside = Math.abs(this.v - this.band) < this.bw;
        if (this.inside) { this.n += dt; this.stress = Math.max(0, this.stress - dt * 0.2); } else if (this.t > 2) this.stress += dt * 0.22;
        if (this.stress >= 1) { this.stress = 0.3; this.bad('They saw you thinking', 25); }
        if ((this.trT = (this.trT || 0) - dt) <= 0) { this.trT = 0.05; this.trace.push(this.v); if (this.trace.length > 80) this.trace.shift(); }
        break;
      }
      case 'code': {
        if (nav) { this.sel = (this.sel + Math.sign(nav) + 4) % 4; this.emit('move'); }
        let ch = I.key || (I.pick >= 0 ? this.keys[I.pick] : null);
        if (!ch && this.take('a')) ch = I.typed ? null : this.keys[this.sel];
        if (!ch) break;
        if (ch.toUpperCase() === this.target[this.typed]) {
          this.typed++; this.emit('key'); this.add(10);
          if (this.typed >= this.target.length) { this.n++; this.good(this.target + ' compiled', 150); if (this.n < this.goal) this.word(); } else this.rekey();
        } else { this.emit('bad', { why: 'Syntax error' }); this.miss++; if (this.miss % 4 === 0) this.bad('Segmentation fault', 10); }
        break;
      }
      case 'tiles': {
        if (nav) { const c = this.cur % 3, r = (this.cur / 3) | 0; this.cur = Math.abs(nav) === 1 ? r * 3 + (c + nav + 3) % 3 : ((r + nav / 2 + 3) % 3) * 3 + c; this.emit('move'); }
        this.undo ||= [];
        if (this.take('b') && this.undo.length) { const i = this.undo.pop(); this.tiles[i] = (this.tiles[i] + 3) % 4; this.emit('move'); }
        const i = I.pick >= 0 && I.pick < 9 ? I.pick : this.take('a') ? this.cur : -1;
        if (i >= 0) { this.cur = i; this.tiles[i] = (this.tiles[i] + 1) % 4; this.undo.push(i); this.emit('turn'); if (this.tiles[i] === 0) this.good('', 50); }
        this.count9(); break;
      }
    }
    this.take('a'); this.take('b'); this.take('c');
    if (this.type !== 'memo') this.progress = Math.min(0.99, this.n / this.goal);
    if (this.n >= this.goal && !this.over) { this.add(300 + this.hp * 2); this.win(); }
  }
  hud() {
    const clock = m => `${Math.floor(m)}:${String(Math.floor((m % 1) * 60)).padStart(2, '0')}`;
    return { meters: this.type === 'tiles' ? [] : [{ id: 'hp', label: this.kind === 'polygraph' || this.kind === 'resist' ? 'Composure' : 'Chances', v: this.hp / 100 }],
      info: this.type === 'memo' ? `Reading time ${clock(this.mins)}` : this.type === 'calm' ? `${Math.floor(this.n / this.goal * 100)}%` : `${this.n}/${this.goal}`, prompt: '' };
  }
}
