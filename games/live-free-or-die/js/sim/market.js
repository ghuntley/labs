// Three markets: an auction floor, a station hungry for syrup, and a quiet land grab.
import { Mission, meter, clock, num } from './base.js';
import { clamp } from '../util.js';

// ------------------------------------------------------------------ auction
// Split the stock into lots. Small lots keep prices high but burn the morning;
// big lots clear stock but glut the room. Hype lifts bids until bidders tire of it.
export class Auction extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.stock = def.stock; this.total = 0; this.goal = def.goal / Math.sqrt(this.gain);
    this.heat = 1; this.hype = 3; this.lots = def.lots; this.lot = null; this.size = 3; this.reserve = 1;
    this.bidders = def.bidders.map((b, i) => ({ i, name: b[0], cash: b[1], want: b[2], got: 0, out: false, flash: 0 }));
    this.stats = { 'Lots sold': 0, 'Best price per case': 0 };
    this.sizes = [1, 3, 6]; this.reserves = [['Open', 0.5], ['Firm', 0.9], ['Steep', 1.25]];
  }
  get unit() { return this.def.unit * this.heat; }
  select(i) { if (this.bidders[i]) { this.sel = i; this.sfx('click'); } }
  command(id, arg) {
    if (id === 'size' && !this.lot) { this.size = arg; this.sfx('click'); return; }
    if (id === 'reserve' && !this.lot) { this.reserve = arg; this.sfx('click'); return; }
    if (id === 'open' && !this.lot) {
      const n = Math.min(this.size, this.stock), floor = this.def.unit * this.reserves[this.reserve][1] * n;
      for (const b of this.bidders) {
        // Each bidder values a case by appetite, how much they already hold and the room's mood.
        const per = this.unit * b.want * (1 - b.got * 0.07) * (1 - (n - 1) * 0.045) * this.r.range(0.85, 1.2);
        b.cap = Math.min(b.cash, per * n); b.out = b.cap < floor;
      }
      this.lot = { n, price: floor, lead: null, t: 0, quiet: 0, hyped: 0 };
      this.lots--; this.sfx('gavel'); this.emit('open');
      if (this.bidders.every(b => b.out)) { this.say('No takers at that reserve.', 'bad'); this.lot = null; this.heat *= 0.95; this.check(); }
      return;
    }
    if (id === 'hype' && this.lot) {
      if (this.hype <= 0) return this.deny('The room has heard enough sales talk.');
      this.hype--; this.lot.hyped++;
      const k = this.lot.hyped > 1 ? 0.08 : 0.22;
      for (const b of this.bidders) if (!b.out) b.cap = Math.min(b.cash, b.cap * (1 + k));
      this.lot.quiet = 0; this.say(this.lot.hyped > 1 ? 'Laying it on thick. The room is less impressed.' : 'You talk up the lot. Bids climb.', 'good'); this.sfx('good');
      return;
    }
    if (id === 'hammer' && this.lot) { if (this.lot.lead === null) return this.deny('Nobody has bid yet.'); this.sell(); return; }
    return false;
  }
  tick(dt) {
    for (const b of this.bidders) b.flash = Math.max(0, b.flash - dt * 2);
    const L = this.lot; if (!L) return;
    L.t += dt; L.quiet += dt;
    if (L.t > 0.45) {
      L.t = 0;
      const next = L.lead === null ? L.price : L.price * 1.08;
      const can = this.bidders.filter(b => !b.out && b.i !== L.lead && b.cap >= next);
      for (const b of this.bidders) if (b.i !== L.lead && b.cap < next) b.out = true;
      if (can.length) { const b = this.r.pick(can); L.lead = b.i; L.price = next; L.quiet = 0; b.flash = 1; this.sfx('bid', 1, Math.min(8, Math.round(L.price / (this.def.unit * L.n) * 4))); this.emit('bid', { i: b.i }); }
    }
    if (L.quiet > 2.2) this.sell();
  }
  sell() {
    const L = this.lot, b = this.bidders[L.lead]; this.lot = null;
    b.cash -= L.price; b.got += L.n; this.stock -= L.n; this.total += L.price;
    const per = L.price / L.n;
    this.count('Lots sold'); this.stats['Best price per case'] = Math.max(this.stats['Best price per case'], Math.round(per));
    // Scarcity and excitement feed the next lot; a glut cools it.
    this.heat = clamp(this.heat * (1.1 - L.n * 0.035) + (per / this.def.unit - 1) * 0.05, 0.6, 1.8);
    if (L.n === 1) this.hype = Math.min(4, this.hype + 1);
    this.say(`${b.name} takes ${L.n} case${L.n > 1 ? 's' : ''} for $${num(L.price)}M.`, 'good'); this.sfx('cash'); this.good(40);
    this.emit('sold', { i: b.i }); this.setProgress(Math.min(0.99, this.total / this.goal)); this.check();
  }
  check() {
    if (this.stock > 0 && this.lots > 0 && this.bidders.some(b => b.cash > this.def.unit * 0.5)) return;
    this.stats['Total raised'] = `$${num(this.total)}M`; this.stats['Best price per case'] = `$${this.stats['Best price per case']}M`;
    if (this.total >= this.goal) this.win((this.total - this.goal) / (this.goal * 0.35) + 0.2);
    else this.lose(`Only $${num(this.total)}M raised. Mix small lots to build excitement with larger ones to clear stock.`);
  }
  onAid() { this.hype++; this.heat += 0.05; }
  hud() {
    const L = this.lot, A = [];
    if (L) {
      A.push({ id: 'hype', label: 'Talk it up', sub: `${this.hype} left`, off: !this.hype }, { id: 'hammer', label: 'Sold!', sub: L.lead === null ? 'Waiting for a bid' : `$${num(L.price)}M`, off: L.lead === null, tone: 'main' });
    } else {
      for (const s of this.sizes) A.push({ id: 'size', arg: s, label: `${s} case${s > 1 ? 's' : ''}`, sub: s === 1 ? 'Builds excitement' : s === 3 ? 'Balanced' : 'Clears stock, cools room', on: this.size === s, group: 'size' });
      this.reserves.forEach(([n, k], i) => A.push({ id: 'reserve', arg: i, label: `${n} reserve`, sub: `$${num(this.def.unit * k)}M each`, on: this.reserve === i, group: 'res' }));
      A.push({ id: 'open', label: 'Open bidding', sub: `${Math.min(this.size, this.stock)} cases`, tone: 'main' });
    }
    const b = this.bidders[L?.lead ?? this.sel];
    return {
      goal: this.def.goalText,
      info: L ? { title: L.lead === null ? `Lot of ${L.n}: opening at $${num(L.price)}M` : `$${num(L.price)}M from ${b.name}`, text: `${this.bidders.filter(x => !x.out).length} bidders still in. ${L.quiet > 1 ? 'Going once… going twice…' : 'Bidding is live.'}` }
        : b ? { title: b.name, text: `About $${num(b.cash)}M left. Appetite ${b.want > 1.1 ? 'keen' : b.want > 0.95 ? 'steady' : 'cautious'}. Holds ${b.got} cases.` }
          : { title: 'Choose the next lot', text: `Small lots warm the room and earn more sales talk. You have ${this.lots} lots before the buyers leave.` },
      meters: [meter('Raised', this.total / (this.goal * 1.4), `$${num(this.total)}M of $${num(this.goal)}M`, this.total >= this.goal ? 'good' : 'gold', 1 / 1.4), meter('Room excitement', (this.heat - 0.5) / 1.3, `×${this.heat.toFixed(2)}`, 'cool')],
      stats: [['Cases left', this.stock], ['Lots left', this.lots]], actions: A,
    };
  }
  marks() { return this.bidders.map(b => ({ id: b.i, ...this.spot(b.i), r: 1, icon: 'person', tone: b.out && this.lot ? 'dim' : this.lot?.lead === b.i ? 'gold' : '', on: this.sel === b.i, bar: clamp(b.cash / this.def.bidders[b.i][1], 0, 1) })); }
  spot(i) { const a = (i / (this.bidders.length - 1) - 0.5) * 2.4; return { x: Math.sin(a) * 9, y: 0, z: -Math.cos(a) * 9 + 4 }; }
  think(dt) {
    if (!this.ready(dt, 0.6)) return;
    const L = this.lot;
    if (L) { if (this.hype > 0 && !L.hyped && L.n >= 3 && L.lead !== null) this.act('hype'); else if (L.quiet > 1.5 && L.lead !== null) this.act('hammer'); return; }
    const per = this.stock / this.lots;
    this.act('size', per > 3 ? 6 : per > 1.6 || this.heat > 1.25 ? 3 : 1); this.act('reserve', this.heat > 1.2 ? 1 : 0); this.act('open');
  }
}

// ------------------------------------------------------------------ hype market
// Seed districts with free samples. Word of mouth spreads to neighbours.
// Selling earns credits but saturates a district. A debt falls due partway.
export class Hype extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.stock = def.stock; this.cash = 0; this.goal = def.goal / Math.sqrt(this.gain); this.debt = def.debt; this.due = def.due * this.timeK;
    this.d = def.districts.map(([name, x, z, wealth, links], i) => ({ i, name, x, z, wealth, links, hype: i === 0 ? 0.5 : 0.05, glut: 0, cd: 0 }));
    this.sel = 0; this.samples = 0; this.stats = { 'Gallons sold': 0, 'Samples given': 0 };
  }
  price(d) { return this.def.base * d.wealth * (0.3 + d.hype * 2.2) * (1 - d.glut * 0.7); }
  select(i) { this.sel = i; this.sfx('click'); }
  command(id) {
    const d = this.d[this.sel];
    if (this.stock <= 0) return this.deny('The hold is empty.');
    if (id === 'sample') {
      this.stock -= 1; d.hype = Math.min(1, d.hype + 0.28); this.count('Samples given'); this.sfx('pour'); this.emit('sample', { i: d.i });
    } else if (id === 'sell' || id === 'dump') {
      const n = Math.min(this.stock, id === 'sell' ? 5 : 15); let got = 0;
      for (let k = 0; k < n; k++) { got += this.price(d); d.glut = Math.min(0.95, d.glut + 0.035); }
      this.stock -= n; this.cash += got; this.count('Gallons sold', n); this.sfx('cash'); this.good(20); this.emit('sold', { i: d.i });
      this.say(`${n} gallons in ${d.name} for ${num(got)} credits.`, 'good');
    } else if (id === 'party') {
      if (this.cash < this.def.party) return this.deny(`A tasting party costs ${num(this.def.party)} credits.`);
      this.cash -= this.def.party; for (const j of [d.i, ...d.links]) this.d[j].hype = Math.min(1, this.d[j].hype + 0.3);
      this.sfx('cheer'); this.emit('sample', { i: d.i });
    } else return false;
    this.setProgress(Math.min(0.99, this.cash / this.goal));
    if (this.stock <= 0) this.end();
  }
  tick(dt) {
    const add = this.d.map(() => 0);
    for (const d of this.d) {
      for (const j of d.links) add[j] += Math.max(0, d.hype - this.d[j].hype) * 0.05 * dt;
      d.glut = Math.max(0, d.glut - 0.03 * dt);
    }
    this.d.forEach((d, i) => { d.hype = clamp(d.hype + add[i] * this.boost + (d.hype > 0.4 ? 0.006 : -0.004) * dt, 0, 1); });
    if (this.debt && this.t >= this.due) {
      if (this.cash < this.debt) return this.lose('The bank seized the ship. Sell some early to cover the debt.');
      this.cash -= this.debt; this.debt = 0; this.say('Debt paid. The ship is yours again.', 'good'); this.sfx('chime'); this.setProgress(Math.min(0.99, this.cash / this.goal));
    }
    if (this.cash >= this.goal * 1.5 && !this.debt) this.end();
  }
  timeout() { this.end(); }
  end() {
    if (this.debt) { if (this.cash < this.debt) return this.lose('The bank seized the ship.'); this.cash -= this.debt; this.debt = 0; }
    this.stats.Credits = num(this.cash);
    if (this.cash >= this.goal) this.win((this.cash - this.goal) / (this.goal * 0.5) + 0.2); else this.lose(`Only ${num(this.cash)} credits. Build demand with samples before you sell, and spread sales around.`);
  }
  onAid() { for (const d of this.d) d.hype = Math.min(1, d.hype + 0.1); }
  hud() {
    const d = this.d[this.sel];
    return {
      goal: this.def.goalText, tabs: this.d.map(q => ({ id: q.i, label: q.name, sub: `${num(this.price(q))} cr`, on: q.i === this.sel })),
      info: { title: d.name, text: `${num(this.price(d))} credits a gallon. ${d.wealth > 1.3 ? 'Wealthy buyers.' : d.wealth < 0.9 ? 'Working docks.' : 'Middling crowd.'} Word spreads to ${d.links.map(j => this.d[j].name).join(', ')}.` },
      meters: [meter('Credits', this.cash / (this.goal * 1.5), `${num(this.cash)} / ${num(this.goal)}`, this.cash >= this.goal ? 'good' : 'gold', 1 / 1.5), meter('Demand here', d.hype, null, 'cool'), meter('Saturation', d.glut, null, 'bad')],
      stats: [['Gallons', this.stock], ['Time', clock(this.left)], ...(this.debt ? [[`Debt due ${clock(this.due - this.t)}`, num(this.debt)]] : [])],
      actions: [{ id: 'sample', label: 'Free samples', sub: '1 gallon · raises demand' }, { id: 'sell', label: 'Sell 5', sub: 'Steady sales' }, { id: 'dump', label: 'Sell 15', sub: 'Floods this district' },
        { id: 'party', label: 'Tasting party', sub: `${num(this.def.party)} cr · lifts neighbours`, off: this.cash < this.def.party }, { id: 'done', label: 'Bank it', sub: 'Finish now', off: this.cash - this.debt < this.goal, tone: 'main' }],
    };
  }
  act(id, arg) { if (id === 'done' && !this.over) { if (this.cash - this.debt < this.goal) return this.deny('Not enough yet.'); this.end(); return true; } return super.act(id, arg); }
  marks() { return this.d.map(d => ({ id: d.i, x: d.x, y: 0, z: d.z, r: 1, icon: 'cup', tone: d.glut > 0.4 ? 'bad' : d.hype > 0.6 ? 'gold' : '', on: d.i === this.sel, bar: d.hype })); }
  think(dt) {
    if (!this.ready(dt, 0.7)) return;
    const top = [...this.d].sort((a, b) => this.price(b) - this.price(a))[0];
    if (this.debt && this.cash < this.debt && this.due - this.t < 14) { this.sel = top.i; return void this.act('sell'); }
    const seed = [...this.d].sort((a, b) => (b.wealth * (1 - b.hype)) - (a.wealth * (1 - a.hype)))[0];
    if (this.t < 30 && this.stats['Samples given'] < 22 && seed.hype < 0.8) { this.sel = seed.i; return void this.act('sample'); }
    if (this.cash > this.def.party * 3 && !this.debt && top.hype < 0.6 && this.stock > 40) { this.sel = top.i; return void this.act('party'); }
    if (top.glut < 0.25 || this.left < 25) { this.sel = top.i; this.act(this.left < 25 ? 'dump' : 'sell'); }
  }
}

// ------------------------------------------------------------------ land grab
// Buy parcels through shell companies. Haste in one county raises prices and suspicion.
export class Land extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.cash = def.cash * this.gain; this.heat = 0; this.shells = 3; this.goal = def.goal;
    this.p = [];
    const kinds = [['listed', 0.45], ['corp', 0.3], ['family', 0.25]];
    let i = 0;
    for (let gz = 0; gz < 5; gz++) for (let gx = 0; gx < 7; gx++) {
      const roll = this.r(); const kind = roll < kinds[0][1] ? 'listed' : roll < 0.78 ? 'corp' : 'family';
      const acres = kind === 'corp' ? this.r.int(30, 50) : this.r.int(10, 28);
      this.p.push({ i: i++, gx, gz, x: (gx - 3) * 10 + (gz % 2) * 5 - 2.5, z: (gz - 2) * 8.7, kind, acres, base: acres * (kind === 'corp' ? 0.8 : kind === 'family' ? 1.6 : 1) * this.r.range(0.8, 1.25), bump: 0, own: false });
    }
    const c = this.p[17]; Object.assign(c, { kind: 'cranshaw', acres: 40, base: 70 });
    this.all = this.p.reduce((s, p) => s + p.acres, 0); this.mine = 0; this.sel = 16; this.stats = { 'Parcels bought': 0, 'Family farms spared': this.p.filter(p => p.kind === 'family').length };
  }
  near(p) { return this.p.filter(q => q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 11); }
  price(p) { const adj = this.near(p).filter(q => q.own).length; return p.base * (1 + p.bump) * (p.kind === 'cranshaw' ? Math.max(0.35, 1.6 - adj * 0.25) : 1 - adj * 0.06); }
  get share() { return this.mine / this.all; }
  select(i) { this.sel = i; this.sfx('click'); }
  command(id) {
    const p = this.p[this.sel];
    if (id === 'wait') { this.heat = Math.max(0, this.heat - 0.2); for (const q of this.p) q.bump = Math.max(0, q.bump - 0.1); this.limit = Math.max(this.t + 0.01, this.limit - 6); this.sfx('page'); return; }
    if (id === 'shell') { if (this.cash < 40) return this.deny('A new shell company costs $40k.'); this.cash -= 40; this.shells++; this.sfx('page'); this.say('Another shell company muddies the trail.'); return; }
    if (id === 'next') {
      // The cheapest remaining parcel per acre, moving on through the list with each press.
      const L = this.p.filter(q => !q.own).sort((a, b) => (a.kind === 'family') - (b.kind === 'family') || this.price(a) / a.acres - this.price(b) / b.acres);
      if (!L.length) return false; this.sel = L[(L.findIndex(q => q.i === this.sel) + 1) % L.length].i; this.sfx('click'); return;
    }
    if (id !== 'buy' && id !== 'rush') return false;
    if (p.own) return this.deny('Already yours.');
    const cost = this.price(p) * (id === 'rush' ? 1.3 : 1);
    if (cost > this.cash) return this.deny('Not enough cash for that parcel.');
    this.cash -= cost; p.own = true; this.mine += p.acres; this.count('Parcels bought');
    const noise = ({ listed: 0.07, corp: 0.13, family: 0.25, cranshaw: 0.1 }[p.kind]) * (id === 'rush' ? 0.5 : 1) * (3 / this.shells) ** 0.6;
    this.heat += noise * this.hurt;
    if (p.kind === 'family') { this.count('Family farms spared', -1); this.say('The old families talk. Suspicion jumps.', 'bad'); }
    for (const q of this.p) q.bump += 0.02 + (Math.hypot(q.x - p.x, q.z - p.z) < 11 ? 0.08 : 0);
    this.sfx('stamp'); this.good(20); this.emit('bought', { i: p.i });
    if (this.r() < 0.2) this.bark('ops.good');
    this.setProgress(Math.min(0.99, this.share / this.goal));
    if (this.heat >= 1) return this.lose('The buying spree made the papers. Spread purchases out and use more shell companies.');
    if (this.share >= this.goal) { this.stats['Cash left'] = `$${num(this.cash)}k`; this.win(0.3 + (1 - this.heat) * 0.4 + Math.min(0.3, this.cash / this.def.cash) + (this.p[17].own ? 0.15 : 0) - (this.p.filter(q => q.own && q.kind === 'family').length) * 0.15); }
    else if (!this.p.some(q => !q.own && this.price(q) <= this.cash)) this.lose('The money ran out. Buy the cheaper corporate land first.');
  }
  tick(dt) { this.heat = Math.max(0, this.heat - 0.012 * dt); for (const q of this.p) q.bump = Math.max(0, q.bump - 0.004 * dt); }
  onAid() { this.heat = Math.max(0, this.heat - 0.2); this.cash += 60; }
  hud() {
    const p = this.p[this.sel], K = { listed: ['Listed woodland', 'Quietly for sale.'], corp: ['Timber company holding', 'Big and cheap, but a noticeable deal.'], family: ['Old family sugar bush', 'Expensive, and the neighbours will talk.'], cranshaw: ['Cranshaw estate', 'Her price falls with every neighbour you buy.'] }[p.kind];
    const c = this.price(p);
    return {
      goal: this.def.goalText, info: { title: K[0], text: `${p.acres * 100} acres. ${p.own ? 'Owned by one of your companies.' : K[1]}` },
      meters: [meter('Maple land held', this.share, `${Math.round(this.share * 100)}% of ${Math.round(this.goal * 100)}%`, 'gold', this.goal), meter('Suspicion', this.heat, null, this.heat > 0.7 ? 'bad' : 'cool')],
      stats: [['Cash', `$${num(this.cash)}k`], ['Shells', this.shells], ['Season', clock(this.left)]],
      actions: [{ id: 'buy', label: 'Buy quietly', sub: `$${num(c)}k`, off: p.own || c > this.cash, tone: 'main' }, { id: 'rush', label: 'Overpay for silence', sub: `$${num(c * 1.3)}k · half the notice`, off: p.own || c * 1.3 > this.cash },
        { id: 'shell', label: 'New shell company', sub: '$40k · less suspicion', off: this.cash < 40 }, { id: 'wait', label: 'Lie low', sub: 'Cools suspicion, costs time', group: 'w' }, { id: 'next', label: 'Next parcel', sub: 'Cheapest first', group: 'w' }],
    };
  }
  marks() { return this.p.map(p => ({ id: p.i, x: p.x, y: 0, z: p.z, r: 4, icon: p.own ? 'check' : { listed: 'tree', corp: 'mill', family: 'home', cranshaw: 'crown' }[p.kind], tone: p.own ? 'good' : p.kind === 'family' ? 'dim' : p.kind === 'cranshaw' ? 'gold' : '', on: p.i === this.sel })); }
  think(dt) {
    if (!this.ready(dt, 0.5)) return;
    if (this.shells < 5) return void this.act('shell');
    if (this.heat > 0.7) return void this.act('wait');
    const c = this.p.filter(p => !p.own && p.kind !== 'family' && this.price(p) <= this.cash).sort((a, b) => this.price(a) / a.acres - this.price(b) / b.acres)[0] || this.p.find(p => !p.own && this.price(p) <= this.cash);
    if (c) { this.sel = c.i; this.act('buy'); }
  }
}
