// Orbital industry. Mirrors gather sunlight, collectors focus it into beams, beams melt
// asteroids, tugs haul the melt home. Sell the output or build with it.
import { Mission, meter, clock, num } from './base.js';
import { T } from '../tuning.js';
import { clamp } from '../util.js';

export const GOODS = {
  metal: { name: 'Metal', price: 2, icon: 'ingot' },
  pgm: { name: 'Platinum', price: 30, icon: 'gem' },
  fuel: { name: 'Volatiles', price: 3, icon: 'drop' },
  carbon: { name: 'Carbon', price: 4, icon: 'hex' },
};
export const BUILDS = {
  mirrors: { name: 'Mirror cluster', cost: { cr: 60, metal: 20 }, text: '+10 mirrors. Each adds light to the array.', grow: 1.12 },
  collector: { name: 'Collector', cost: { cr: 120, metal: 30, pgm: 2 }, text: '+1 beam. Focuses up to 10 mirrors.', grow: 1.15 },
  tug: { name: 'Tug', cost: { cr: 100, metal: 25 }, text: 'Hauls melt from a molten rock. Burns volatiles.', grow: 1.15 },
  refinery: { name: 'Refinery', cost: { cr: 250, metal: 60, pgm: 4 }, text: '+25% yield from every tug.', grow: 1.6, max: 3 },
  lens: { name: 'Sapphire lens', cost: { cr: 400, metal: 40, pgm: 10 }, text: '+30% beam power.', grow: 1.7, max: 3 },
  depot: { name: 'Trade office', cost: { cr: 200, metal: 30 }, text: '+15% on every sale.', grow: 1.8, max: 3 },
  guard: { name: 'Picket array', cost: { cr: 220, metal: 50, pgm: 4 }, text: 'Fires on raiders without taking a beam.', grow: 1.4, max: 4 },
};
const RES = ['cr', 'metal', 'pgm', 'fuel', 'carbon'];
export const costText = c => Object.entries(c).filter(([, v]) => v > 0).map(([k, v]) => (k === 'cr' ? `${num(v)} cr` : `${num(v)} ${GOODS[k].name.toLowerCase()}`)).join(' · ') || 'Free';

export class Industry extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.res = { cr: 0, metal: 0, pgm: 0, fuel: 0, carbon: 0, ...def.res };
    this.res.cr = Math.round(this.res.cr * this.gain);
    this.n = { mirrors: 0, collector: 0, tug: 0, refinery: 0, lens: 0, depot: 0, guard: 0, ...def.have };
    this.built = {}; this.made = { cr: 0, metal: 0, pgm: 0, fuel: 0, carbon: 0 };
    this.price = {}; this.trend = {}; for (const g in GOODS) { this.price[g] = 1; this.trend[g] = this.r.range(0, 6); }
    this.goods = def.goods || ['metal', 'pgm', 'fuel'];
    this.rocks = def.rocks.map(([name, orbit, ang, mass, mix, known = true], i) => ({ i, name, orbit, ang, mass, max: mass, mix, known, heat: 0, beams: 0, tugs: 0, molten: false, w: 0.02 / orbit ** 1.5 }));
    this.projects = (def.projects || []).map((p, i) => ({ ...p, i, done: 0, active: false, beams: 0 }));
    this.raiders = []; this.raidT = def.raids ? def.raids.first : Infinity; this.wave = 0; this.hull = 100;
    this.contract = null; this.contractT = 25; this.tab = 'build'; this.sel = 'r0'; this.income = def.income || 0;
    this.allowed = def.builds || ['mirrors', 'collector', 'tug', 'refinery', 'depot'];
    this.goals = def.goals.map(g => ({ ...g, need: g.k === 'project' ? 1 : Math.round(g.need * (this.gain > 1 ? 1 / Math.sqrt(this.gain) : 1)) }));
    this.stats = { 'Credits earned': 0, 'Metal mined': 0 }; this.rid = 0; this.lowT = 0; this.score2 = 0;
    if (def.start) for (const [i, b, t] of def.start) { this.rocks[i].beams = b; this.rocks[i].tugs = t; }
    this.place();
  }
  // ---- derived
  get beams() { return Math.min(this.n.collector, Math.floor(this.n.mirrors / T.indMirrorsPerCollector)); }
  get usedBeams() { return this.rocks.reduce((s, r) => s + r.beams, 0) + this.projects.reduce((s, r) => s + r.beams, 0) + this.raiders.reduce((s, r) => s + r.beams, 0); }
  get freeBeams() { return this.beams - this.usedBeams; }
  get freeTugs() { return this.n.tug - this.rocks.reduce((s, r) => s + r.tugs, 0); }
  get power() { return (1 + this.n.lens * 0.3) * (this.def.sun || 1) * this.boost; }
  get yieldK() { return (1 + this.n.refinery * 0.25) * this.boost; }
  unit(g) { return GOODS[g].price * this.price[g] * (1 + this.n.depot * 0.15) * (this.def.prices?.[g] || 1); }
  cost(k) { const b = BUILDS[k], f = (b.grow || 1) ** (this.built[k] || 0), c = {}; for (const r in b.cost) c[r] = Math.ceil(b.cost[r] * f * (this.def.cheap?.[k] ?? 1)); if (this.def.free && !this.def.free.includes('pgm')) delete c.pgm; return c; }
  afford(c) { return Object.entries(c).every(([k, v]) => this.res[k] >= v - 1e-6); }
  pay(c) { for (const k in c) this.res[k] -= c[k]; }
  target(id = this.sel) { const i = +String(id).slice(1); return id[0] === 'r' ? this.rocks[i] : id[0] === 'p' ? this.projects[i] : id[0] === 'e' ? this.raiders.find(e => e.i === i) : null; }
  place() {
    for (const r of this.rocks) { r.x = Math.cos(r.ang) * r.orbit * 100; r.z = Math.sin(r.ang) * r.orbit * 100; }
    this.projects.forEach((p, i) => { const a = p.ang ?? 2 + i * 1.3, o = (p.orbit ?? 0.75) * 100; p.x = Math.cos(a) * o; p.z = Math.sin(a) * o; });
  }
  goalNow(g) {
    if (g.k === 'project') return this.projects[g.i].done >= 1 ? 1 : this.projects[g.i].done;
    if (g.k === 'have') return this.n[g.what];
    if (g.k === 'made') return this.made[g.what];
    if (g.k === 'hold') return this.res[g.what];
    if (g.k === 'beams') return this.beams;
    if (g.k === 'melt') return this.rocks[g.i].molten || this.rocks[g.i].mass <= 0 ? 1 : this.rocks[g.i].heat;
    return 0;
  }
  goalFrac(g) { return clamp(this.goalNow(g) / g.need, 0, 1); }

  // ---- commands
  select(id) { if (id === 'home') { this.sel = id; this.tab = 'build'; } else if (this.target(id)) { this.sel = id; this.tab = 'site'; } else return false; this.sfx('click'); }
  command(id, arg) {
    const t = this.target();
    switch (id) {
      case 'tab': this.tab = arg; if (arg === 'site' && this.sel === 'home') this.sel = 'r0'; this.sfx('click'); return;
      case 'build': {
        const b = BUILDS[arg]; if (!b || !this.allowed.includes(arg)) return false;
        if (b.max && this.n[arg] >= b.max) return this.deny('Fully upgraded.');
        const c = this.cost(arg); if (!this.afford(c)) { this.bark('ind.poor'); return this.deny(`Need ${costText(c)}.`); }
        this.pay(c); this.built[arg] = (this.built[arg] || 0) + 1; this.n[arg] += arg === 'mirrors' ? 10 : 1;
        this.sfx('build'); this.emit('built', { k: arg }); this.good(15);
        if (arg === 'mirrors' || arg === 'collector') this.bark('ind.build');
        return;
      }
      case 'beam': {
        if (!t) return false;
        if (arg > 0) {
          if (t.mass !== undefined && t.mass <= 0) return this.deny('Nothing left of that rock.');
          if (t.mass !== undefined && !t.known) return this.deny('Survey it first.');
          if (t.done !== undefined && !t.active) return this.deny('Fund the project first.');
          if (this.freeBeams <= 0 && !this.steal(t)) return this.deny('No spare beam. Build mirrors and collectors.');
          t.beams++;
        } else { if (!t.beams) return this.deny('No beams assigned here.'); t.beams--; }
        this.sfx('beamset'); return;
      }
      case 'tug': {
        if (!t || t.mass === undefined) return false;
        if (arg > 0) {
          if (t.mass <= 0) return this.deny('Nothing left of that rock.');
          if (!t.known) return this.deny('Survey it first.');
          if (this.freeTugs <= 0) { const o = this.rocks.filter(r => r !== t && r.tugs).sort((a, b) => b.tugs - a.tugs)[0]; if (!o) return this.deny('Build a tug first.'); o.tugs--; }
          t.tugs++; this.bark('ind.tug');
        } else { if (!t.tugs) return this.deny('No tugs here.'); t.tugs--; }
        this.sfx('move'); return;
      }
      case 'survey': {
        if (!t || t.known) return false;
        const c = { cr: 50, fuel: 10 }; if (!this.afford(c)) return this.deny(`A survey needs ${costText(c)}.`);
        this.pay(c); t.known = true; this.sfx('scan'); this.say(`${t.name}: ${this.mixText(t)}.`, 'good'); this.emit('survey', { i: t.i }); return;
      }
      case 'fund': {
        if (!t || t.active || t.done === undefined) return false;
        if (t.after !== undefined && this.projects[t.after].done < 1) return this.deny(`Finish ${this.projects[t.after].name} first.`);
        if (!this.afford(t.cost)) { this.bark('ind.poor'); return this.deny(`Need ${costText(t.cost)}.`); }
        this.pay(t.cost); t.active = true; this.sfx('build'); this.emit('funded', { i: t.i });
        if (t.beam && (this.freeBeams > 0 || this.steal(t))) t.beams = 1;
        return;
      }
      case 'sell': {
        const amt = Math.floor(Math.min(this.res[arg], arg === 'pgm' ? 5 : 50)); if (amt < 1) return this.deny(`No ${GOODS[arg].name.toLowerCase()} to sell.`);
        this.sell(arg, amt); return;
      }
      case 'buy': {
        const amt = arg === 'pgm' ? 5 : 50, c = Math.ceil(amt * GOODS[arg].price * this.price[arg] * 1.5);
        if (this.res.cr < c) return this.deny(`That costs ${num(c)} cr.`);
        this.res.cr -= c; this.res[arg] += amt; this.price[arg] = Math.min(2.2, this.price[arg] + 0.05); this.sfx('cash'); return;
      }
      case 'fill': {
        const c = this.contract; if (!c) return false;
        if (this.res[c.g] < c.amt) return this.deny(`The contract needs ${c.amt} ${GOODS[c.g].name.toLowerCase()}.`);
        this.res[c.g] -= c.amt; this.earn(c.pay); this.contract = null; this.contractT = 30; this.count('Contracts filled');
        this.sfx('cash'); this.say(`Contract filled for ${num(c.pay)} cr.`, 'good'); this.good(100); return;
      }
      default: return false;
    }
  }
  // Take a beam from wherever it matters least.
  steal(t) {
    const pool = [...this.rocks, ...this.projects].filter(o => o !== t && o.beams > 0).sort((a, b) => (b.molten ? 10 : 0) + b.beams - ((a.molten ? 10 : 0) + a.beams));
    if (!pool.length) return false; pool[0].beams--; return true;
  }
  earn(v) { this.res.cr += v; this.made.cr += v; this.stats['Credits earned'] = Math.round(this.made.cr); }
  sell(g, amt) {
    const v = amt * this.unit(g); this.res[g] -= amt; this.earn(v);
    this.price[g] = Math.max(0.4, this.price[g] - amt * T.indPriceImpact * (g === 'pgm' ? 3 : 0.5));
    this.sfx('cash'); this.bark('ind.sell'); this.emit('sold', { g, v });
  }
  mixText(r) { return Object.entries(r.mix).map(([g, f]) => `${Math.round(f * 100)}% ${GOODS[g].name.toLowerCase()}`).join(', '); }

  // ---- simulation
  tick(dt) {
    this.res.cr += this.income * dt;
    for (const g in GOODS) { this.trend[g] += dt * 0.05; const eq = 1 + Math.sin(this.trend[g]) * 0.3 + Math.sin(this.trend[g] * 2.3) * 0.1; this.price[g] += (eq - this.price[g]) * T.indPriceDriftPerS * dt; }
    let dry = false;
    for (const r of this.rocks) {
      r.ang += r.w * dt;
      if (r.mass <= 0) continue;
      const inertia = Math.sqrt(r.max / 400);
      r.heat = clamp(r.heat + (r.beams * T.indHeatPerBeamS * this.power / inertia - T.indCoolPerS * (r.molten ? 0.5 : 1)) * dt, 0, 1);
      if (!r.molten && r.heat >= 1) {
        r.molten = true; this.say(`${r.name} is molten. Send tugs to haul the melt.`, 'good'); this.bark('ind.melt'); this.sfx('melt'); this.emit('melt', { i: r.i }); this.good(50);
        if (r.beams > 1) r.beams = 1; // one beam keeps it liquid
      } else if (r.molten && r.heat < 0.6) { r.molten = false; this.say(`${r.name} has crusted over. Put a beam back on it.`, 'bad'); }
      if (r.molten && r.tugs) {
        const burn = r.tugs * T.indFuelPerTugS * dt * (0.6 + r.orbit * 0.4);
        let k = 1; if (this.res.fuel < burn) { k = 0.35; dry = true; }
        this.res.fuel = Math.max(0, this.res.fuel - burn);
        const out = Math.min(r.mass, r.tugs * T.indYieldPerTugS * this.yieldK * k * dt * (this.def.rate || 1));
        r.mass -= out;
        for (const g in r.mix) { const v = out * r.mix[g]; this.res[g] += v; this.made[g] += v; }
        if (r.mass <= 0) { r.mass = 0; r.beams = r.tugs = 0; r.molten = false; r.heat = 0; this.say(`${r.name} is mined out. Its tugs and beams are free.`); this.emit('mined', { i: r.i }); }
      }
    }
    this.stats['Metal mined'] = Math.round(this.made.metal);
    this.lowT -= dt; if (dry && this.lowT <= 0) { this.lowT = 25; this.bark('ind.fuel'); this.say('Out of volatiles. Tugs are crawling. Mine an icy rock or buy some.', 'bad'); }
    for (const p of this.projects) {
      if (!p.active || p.done >= 1) continue;
      const rate = p.beam ? p.beams * this.power : this.boost;
      p.done = Math.min(1, p.done + rate * dt / p.work);
      if (p.done >= 1) {
        p.beams = 0; p.active = false; this.say(`${p.name} complete.`, 'good'); this.sfx('fanfare'); this.emit('project', { i: p.i }); this.good(150);
        if (p.gives) for (const k in p.gives) { if (k === 'income') this.income += p.gives[k]; else if (k in this.n) this.n[k] += p.gives[k]; else p.flow = { ...p.flow, [k]: p.gives[k] }; }
      }
    }
    for (const p of this.projects) if (p.flow) for (const g in p.flow) { this.res[g] += p.flow[g] * dt; this.made[g] += p.flow[g] * dt; }
    this.place();
    this.raids(dt); if (this.over) return;
    this.contracts(dt);
    const f = this.goals.reduce((s, g) => s + this.goalFrac(g), 0) / this.goals.length;
    for (const g of this.goals) if (!g.hit && this.goalFrac(g) >= 1) { g.hit = true; if (this.goals.length > 1) { this.say(`Done: ${g.text}.`, 'good'); this.sfx('chime'); } }
    const done = this.goals.reduce((s, g) => s + (g.hit ? 1 : this.goalFrac(g)), 0) / this.goals.length;
    this.setProgress(Math.min(0.99, Math.max(f, done)));
    if (this.goals.every(g => g.hit)) { this.bark('ind.done'); this.win(clamp(1.6 - this.t / (this.def.par || 180), 0.2, 1) * 0.7 + this.hull / 100 * 0.3); }
  }
  raids(dt) {
    const R = this.def.raids; if (!R) return;
    this.raidT -= dt;
    if (this.raidT < T.indRaidWarnS && !this.warned) { this.warned = true; this.say('Raiders coming through the gate!', 'bad'); this.bark('ind.raid'); this.sfx('alarm'); }
    if (this.raidT <= 0) {
      this.warned = false; this.wave++; this.raidT = R.every * this.timeK;
      const n = Math.min(R.max || 4, (R.n || 1) + Math.floor(this.wave / 2));
      for (let i = 0; i < n; i++) { const a = (R.ang ?? -0.8) + (i - n / 2) * 0.25; const hp = (R.hp || 1) * (1 + this.wave * 0.12); this.raiders.push({ i: this.rid++, name: R.name || 'Horvath raider', a, d: 2.6 + i * 0.15, hp, max: hp, beams: 0, x: 0, z: 0 }); }
      this.emit('raid');
    }
    for (const e of this.raiders) {
      e.d -= T.indRaidSpeed * (R.speed || 1) * dt; e.x = Math.cos(e.a) * e.d * 100; e.z = Math.sin(e.a) * e.d * 100;
      e.hp -= (e.beams + this.n.guard * 0.6 / this.raiders.length) * T.indRaidBurnPerBeamS * this.power * dt;
      if (e.hp <= 0) { e.dead = true; this.emit('kill', { x: e.x, z: e.z }); this.sfx('boom'); this.count('Raiders destroyed'); this.earn(60); this.good(60); }
      else if (e.d <= 0.55) {
        e.dead = true; this.hull -= (R.dmg || 15) * this.hurt; this.emit('breach', { x: e.x, z: e.z }); this.sfx('boom');
        if (this.n.mirrors > 20) { this.n.mirrors -= 10; while (this.freeBeams < 0 && this.steal(null)); }
        this.say('Raiders hit the array! Mirrors lost.', 'bad');
      }
    }
    if (this.raiders.some(e => e.dead)) { this.raiders = this.raiders.filter(e => !e.dead); if (!this.target() && this.sel !== 'home') { this.sel = this.raiders[0] ? 'e' + this.raiders[0].i : 'r0'; } }
    if (this.hull <= 0) this.lose('Raiders wrecked the array. Put beams on them as soon as they arrive, or build pickets.');
  }
  contracts(dt) {
    if (this.def.noContracts) return;
    if (this.contract) { this.contract.t -= dt; if (this.contract.t <= 0) { this.contract = null; this.contractT = 20; } return; }
    if ((this.contractT -= dt) > 0) return;
    const g = this.r.pick(this.goods.filter(g => g !== 'fuel')), amt = g === 'pgm' ? this.r.int(4, 10) : this.r.int(6, 14) * 10;
    this.contract = { g, amt, pay: Math.round(amt * this.unit(g) * 1.8), t: 60, who: this.r.pick(this.def.buyers || ['Gorku Corp', 'Hurin Corp', 'Limaror Corp', 'Space Command']) };
    this.say(`${this.contract.who} offers ${num(this.contract.pay)} cr for ${amt} ${GOODS[g].name.toLowerCase()}.`); this.sfx('ping');
  }
  onAid(k) { this.res.cr += 100 * k; this.res.fuel += 30 * k; for (const e of this.raiders) e.hp -= 0.4 * k; }

  // ---- interface
  hud() {
    const tabs = [{ id: 'site', act: 'tab', label: 'Sites', on: this.tab === 'site' }, { id: 'build', act: 'tab', label: 'Build', on: this.tab === 'build' }, { id: 'trade', act: 'tab', label: 'Trade', sub: this.contract ? 'Contract!' : '', on: this.tab === 'trade' }];
    const A = [], M = []; let info;
    const t = this.target();
    if (this.tab === 'site' && t) {
      const beamBtns = () => A.push({ id: 'beam', arg: 1, label: '+ Beam', sub: `${t.beams} here · ${this.freeBeams} free`, group: 'b' }, { id: 'beam', arg: -1, label: '− Beam', off: !t.beams, group: 'b' });
      if (t.hp !== undefined) { info = { title: t.name, text: 'Inbound for the array. Assign beams to burn it down.' }; M.push(meter('Hull', t.hp / t.max, null, 'bad')); beamBtns(); }
      else if (t.mass !== undefined) {
        if (!t.known) { info = { title: t.name, text: 'Unsurveyed. It could be rich in platinum, or just rubble.' }; A.push({ id: 'survey', label: 'Survey', sub: costText({ cr: 50, fuel: 10 }), tone: 'main' }); }
        else if (t.mass <= 0) info = { title: t.name, text: 'Mined out.' };
        else {
          info = { title: t.name, text: `${this.mixText(t)}. ${num(t.mass)} kt left. ${t.molten ? 'Molten: tugs are hauling.' : 'Heat it with beams until molten.'}` };
          M.push(meter(t.molten ? 'Molten' : 'Heat', t.heat, null, t.molten ? 'gold' : 'bad'));
          beamBtns(); A.push({ id: 'tug', arg: 1, label: '+ Tug', sub: `${t.tugs} here · ${this.freeTugs} free`, group: 't' }, { id: 'tug', arg: -1, label: '− Tug', off: !t.tugs, group: 't' });
        }
      } else {
        info = { title: t.name, text: t.text + (t.beam ? ' Needs beams to build.' : '') };
        if (t.done >= 1) info.text = 'Complete. ' + t.text;
        else if (t.active) { M.push(meter('Construction', t.done, null, 'good')); if (t.beam) beamBtns(); }
        else A.push({ id: 'fund', label: 'Fund project', sub: t.after !== undefined && this.projects[t.after].done < 1 ? `After ${this.projects[t.after].name}` : costText(t.cost), off: !this.afford(t.cost) || (t.after !== undefined && this.projects[t.after].done < 1), tone: 'main' });
      }
      for (const e of this.raiders) if (e !== t) A.push({ id: 'go', arg: 'e' + e.i, label: '⚠ ' + e.name, sub: `${e.beams} beams on it`, tone: 'bad' });
      for (const p of this.projects) if (p !== t && p.done < 1) A.push({ id: 'go', arg: 'p' + p.i, label: p.name, sub: p.active ? `${Math.round(p.done * 100)}% built` : 'Project', group: 'go', tone: !p.active && this.afford(p.cost) ? 'card' : '' });
      for (const r of this.rocks) if (r !== t && r.mass > 0) A.push({ id: 'go', arg: 'r' + r.i, label: r.name, sub: !r.known ? 'Unsurveyed' : `${r.molten ? 'Molten' : Object.keys(r.mix).sort((a, b) => r.mix[b] * GOODS[b].price - r.mix[a] * GOODS[a].price).map(g => GOODS[g].name)[0]} · ${r.beams}B ${r.tugs}T`, group: 'go' });
    } else if (this.tab === 'trade') {
      info = { title: 'Exchange', text: 'Selling pushes a price down. Prices drift back over time.' };
      if (this.contract) { const c = this.contract; A.push({ id: 'fill', label: `${c.who} contract`, sub: `${c.amt} ${GOODS[c.g].name.toLowerCase()} → ${num(c.pay)} cr · ${clock(c.t)}`, off: this.res[c.g] < c.amt, tone: 'main' }); }
      for (const g of this.goods) {
        const q = g === 'pgm' ? 5 : 50, amt = Math.max(1, Math.min(q, Math.floor(this.res[g])));
        A.push({ id: 'sell', arg: g, label: `Sell ${amt} ${GOODS[g].name.toLowerCase()}`, sub: `+${num(amt * this.unit(g))} cr ${this.price[g] > 1.1 ? '▲ high' : this.price[g] < 0.9 ? '▼ low' : ''}`, off: this.res[g] < 1, group: g, tone: this.price[g] > 1.15 ? 'good' : '' });
        A.push({ id: 'buy', arg: g, label: `Buy ${q}`, sub: `−${num(Math.ceil(q * GOODS[g].price * this.price[g] * 1.5))} cr`, group: g });
      }
    } else {
      info = { title: this.def.home || 'Mirror array', text: `${this.n.mirrors} mirrors, ${this.n.collector} collectors → ${this.beams} beams. ${this.n.mirrors / 10 > this.n.collector ? 'Spare light: build a collector.' : this.n.mirrors / 10 < this.n.collector ? 'Spare collectors: build mirrors.' : 'Balanced.'}` };
      for (const p of this.projects) if (p.done < 1 && !p.active) A.push({ id: 'go', arg: 'p' + p.i, label: p.name, sub: costText(p.cost), tone: this.afford(p.cost) && (p.after === undefined || this.projects[p.after].done >= 1) ? 'card' : '' });
      for (const k of this.allowed) { const b = BUILDS[k], c = this.cost(k), max = b.max && this.n[k] >= b.max; A.push({ id: 'build', arg: k, label: b.name, sub: max ? 'Fully upgraded' : costText(c), tip: b.text, off: max || !this.afford(c) }); }
    }
    const goals = this.goals.map(g => meter(g.text, g.hit ? 1 : this.goalFrac(g), g.hit ? '✓' : g.need === 1 ? `${Math.round(this.goalFrac(g) * 100)}%` : `${num(Math.floor(this.goalNow(g)))}/${num(g.need)}`, g.hit ? 'good' : 'gold'));
    if (this.def.raids) goals.push(meter('Array integrity', this.hull / 100, null, this.hull < 50 ? 'bad' : 'cool'));
    const stats = [['Credits', num(this.res.cr)], ...this.goods.map(g => [GOODS[g].name, num(Math.floor(this.res[g]))]), ['Beams', `${this.freeBeams}/${this.beams} free`], ['Tugs', `${this.freeTugs}/${this.n.tug} free`]];
    if (this.limit) stats.push(['Time', clock(this.left)]);
    return { goal: this.def.goal, goals, tabs, info, meters: M, stats, actions: A };
  }
  act(id, arg) { if (id === 'go') return this.pick(arg); return super.act(id, arg); }
  marks() {
    const m = [{ id: 'home', x: this.home.x, y: 0, z: this.home.z, r: 12, icon: 'sun', tone: 'gold', on: this.sel === 'home' }];
    for (const r of this.rocks) if (r.mass > 0) m.push({ id: 'r' + r.i, x: r.x, y: 0, z: r.z, r: 10, icon: !r.known ? 'unknown' : r.molten ? 'fire' : GOODS[Object.keys(r.mix).sort((a, b) => r.mix[b] * GOODS[b].price - r.mix[a] * GOODS[a].price)[0]].icon, tone: r.molten ? 'gold' : r.known ? '' : 'dim', bar: r.known && r.heat > 0.02 ? r.heat : undefined, on: this.sel === 'r' + r.i, pips: r.tugs });
    for (const p of this.projects) m.push({ id: 'p' + p.i, x: p.x, y: 0, z: p.z, r: 12, icon: p.done >= 1 ? 'check' : 'build', tone: p.done >= 1 ? 'good' : 'cool', bar: p.active ? p.done : undefined, on: this.sel === 'p' + p.i });
    for (const e of this.raiders) m.push({ id: 'e' + e.i, x: e.x, y: 0, z: e.z, r: 10, icon: 'enemy', tone: 'bad', bar: e.hp / e.max, on: this.sel === 'e' + e.i });
    return m;
  }
  get home() { return { x: 30, z: 40 }; }
  pose() { const t = this.rocks.find(r => r.beams); return { x: t ? t.x : 0, y: 0, z: t ? t.z : 0, yaw: 0 }; }

  // ---- autopilot
  think(dt) {
    if (!this.ready(dt, 0.4)) return;
    const keep = [this.sel, this.tab], at = (s, id, arg) => { this.sel = s; return this.command(id, arg); };
    // what is wanted next
    const want = {}; const add = c => { for (const k in c) want[k] = (want[k] || 0) + c[k]; };
    const open = this.projects.filter(p => !p.active && p.done < 1 && (p.after === undefined || this.projects[p.after].done >= 1));
    if (open[0]) add(open[0].cost);
    for (const g of this.goals) if (g.k === 'hold' && !g.hit) add({ [g.what]: g.need });
    // defend
    for (const e of this.raiders) if (e.beams < 2) { for (const r of this.rocks) if (r.beams && this.freeBeams <= 0) r.beams--; if (this.freeBeams <= 0) { const p = this.projects.find(p => p.beams); if (p) p.beams--; } if (this.freeBeams > 0) e.beams++; }
    // fund
    for (const p of open) if (this.afford(p.cost)) at('p' + p.i, 'fund');
    for (const p of this.projects) if (p.active && p.beam && p.beams < 2 && (this.freeBeams > 0 || (p.beams < 1 && this.steal(p)))) p.beams++;
    // build
    const saving = open[0] && this.beams >= (this.def.botBeams || 5);
    const tryB = k => this.allowed.includes(k) && !(BUILDS[k].max && this.n[k] >= BUILDS[k].max) && this.afford(this.cost(k)) && at('home', 'build', k);
    const gb = this.goals.find(g => !g.hit && (g.k === 'beams' || g.k === 'have'));
    if (!saving || gb) {
      if (gb?.k === 'have') tryB(gb.what);
      if (this.n.mirrors / 10 < this.n.collector) tryB('mirrors');
      else if (this.n.mirrors / 10 > this.n.collector) tryB('collector');
      else if (this.n.tug < this.beams * 0.8) tryB('tug');
      else if (this.def.raids && this.n.guard < 2 && this.wave > 0 && tryB('guard'));
      else if (this.beams < (this.def.botBeams || 5) + 3 || gb) { if (!tryB('mirrors')) tryB('refinery'); }
      else tryB('lens') || tryB('refinery');
    }
    // trade
    if (this.contract && this.res[this.contract.g] >= this.contract.amt + (want[this.contract.g] || 0)) at('home', 'fill');
    const needCr = Math.max(want.cr || 0, 250);
    for (const g of this.goods) {
      const keepN = (want[g] || 0) + (g === 'fuel' ? 120 : g === 'pgm' ? 12 : 120);
      if (this.res[g] > keepN + (g === 'pgm' ? 5 : 50) && (this.res.cr < needCr + 300 || this.price[g] > 1.05 || this.goals.some(q => q.what === 'cr'))) this.sell(g, g === 'pgm' ? 5 : 50);
    }
    if (this.res.fuel < 15 && this.res.cr > 300) at('home', 'buy', 'fuel');
    for (const g of this.goods) if ((want[g] || 0) > this.res[g] && this.res.cr > (want.cr || 0) + 500 && saving) at('home', 'buy', g);
    // assign
    const val = r => {
      let v = 0; for (const g in r.mix) {
        let w = GOODS[g].price * this.price[g];
        if ((want[g] || 0) > this.res[g]) w *= 3;
        if (g === 'fuel') w *= this.res.fuel < 60 ? 8 : this.res.fuel > 250 ? 0.3 : 1;
        if (this.goals.some(q => !q.hit && q.what === g)) w *= 4;
        v += r.mix[g] * w;
      }
      if (this.goals.some(q => !q.hit && q.k === 'melt' && q.i === r.i)) v += 100;
      return v + (r.molten ? 3 : 0) + r.heat;
    };
    const unk = this.rocks.find(r => !r.known); if (unk && this.res.cr > 300 && this.res.fuel > 60) at('r' + unk.i, 'survey');
    const live = this.rocks.filter(r => r.known && r.mass > 0).sort((a, b) => val(b) - val(a));
    if (!this.raiders.length || this.freeBeams > 0) {
      const pool = this.freeBeams + this.rocks.reduce((s, r) => s + r.beams, 0);
      for (const r of this.rocks) { r.beams = 0; r.tugs = 0; }
      const sites = live.slice(0, Math.max(1, Math.min(live.length, Math.ceil(this.n.tug / 3), Math.max(1, pool - 1))));
      let b = pool, t = this.n.tug;
      for (const r of sites) if (r.molten && b > 0) { r.beams = 1; b--; }
      const cold = sites.filter(r => !r.molten);
      for (const r of cold) { const k = Math.min(b, Math.max(1, Math.ceil(b / cold.length))); r.beams = k; b -= k; }
      if (b > 0) { const p = this.projects.find(p => p.active && p.beam); if (p) p.beams += b; else if (sites[0]) sites[0].beams += b; }
      const hot = sites.filter(r => r.molten), to = hot.length ? hot : sites;
      for (let i = 0; t > 0 && to.length; i++, t--) to[i % to.length].tugs++;
    }
    [this.sel, this.tab] = keep;
    if (this.r() < 0.05 && live[0]) { this.sel = 'r' + live[0].i; this.tab = 'site'; }
  }
}
export { RES };
