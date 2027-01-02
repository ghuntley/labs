// Negotiation. Each counterpart has an offer, a hidden limit, patience, trust and a visible stance.
import { Mission, meter } from './base.js';
import { T } from '../tuning.js';
import { clamp } from '../util.js';

// press/give/read/bluff multiply each move's effect; cost multiplies the patience a press costs.
export const STANCES = {
  calm: { name: 'Guarded', tip: 'Giving nothing away. Read them.', press: 1, cost: 1, give: 1, read: 1.5, bluff: 0.6 },
  eager: { name: 'Eager', tip: 'They want this. Press now.', press: 1.6, cost: 0.7, give: 0.6, read: 1, bluff: 0.8 },
  greedy: { name: 'Greedy', tip: 'Pressing will anger them. Concede or bluff.', press: 0.5, cost: 1.5, give: 1.5, read: 1, bluff: 0.7 },
  wary: { name: 'Wary', tip: 'They will see through a bluff. Concede to build trust.', press: 0.8, cost: 1.1, give: 1.4, read: 1.2, bluff: 0.25 },
  proud: { name: 'Proud', tip: 'Pressure insults them. Concede or flatter.', press: 0.6, cost: 1.8, give: 1.3, read: 1, bluff: 0.4 },
  pressed: { name: 'Under pressure', tip: 'Their own clock is running. Press or bluff.', press: 1.4, cost: 0.8, give: 0.7, read: 1, bluff: 0.9 },
};

export class Deal extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.parties = def.parties.map((p, i) => ({
      i, who: p.who, name: p.name, offer: p.offer ?? 0.1, limit: (p.limit ?? 0.6) - 0.05 + (this.gain - 1) * 0.25,
      patience: T.dealPatience, max: T.dealPatience, trust: p.trust ?? 30, moods: p.moods || ['calm', 'eager', 'greedy', 'wary'],
      stance: p.first || (p.moods || ['calm'])[0], next: null, known: false, gone: false, hold: 1, voice: p.voice || p.who,
    }));
    for (const p of this.parties) p.next = this.r.pick(p.moods);
    this.cards = (def.cards || []).map((c, i) => ({ ...c, i, used: false }));
    this.lev = def.lev ?? 1; this.round = 0; this.streak = 0; this.walked = false; this.sel = 0;
    this.target = clamp(def.target - (this.gain - 1) * 0.3, 0.2, 0.9);
    this.need = def.need || 1; this.panel = !!def.need; this.log = def.open || '';
    this.stats = { Rounds: 0, 'Good reads': 0 };
  }
  get p() { return this.parties[this.sel]; }
  get live() { return this.parties.filter(p => !p.gone); }
  get best() { return this.live.reduce((a, b) => (b.offer > a.offer ? b : a), this.live[0]); }
  get votes() { return this.live.filter(p => p.offer >= this.target).length; }
  get canClose() { return this.panel ? this.votes >= this.need : !!this.best && this.best.offer >= this.target; }
  value(v) { const [a, b, fmt] = this.def.scale; return fmt(a + (b - a) * clamp(v, 0, 1)); }

  bluffOdds(p = this.p) { return clamp(STANCES[p.stance].bluff + (p.trust - 40) / 200 + (this.assist - 1) * 0.2, 0.1, 0.95); }
  walkOdds(p = this.p) { return clamp(T.dealWalkChance + (p.trust - 40) / 120 + (p.limit - p.offer) + (this.assist - 1) * 0.2 + (p.stance === 'eager' || p.stance === 'pressed' ? 0.15 : 0), 0.1, 0.95); }
  cardFits(c, p = this.p) { return !c.vs || c.vs.includes(p.stance); }
  cardOpen(c, p = this.p) { return !c.used && (!c.hidden || p.known) && (c.cost || 0) <= this.lev; }

  raise(p, g) {
    // Gains shrink as the offer nears the limit.
    const room = Math.max(0, p.limit - p.offer), d = Math.min(room, g * this.boost * (0.5 + Math.min(1, room * 2.5) * 0.6));
    p.offer += d; return d;
  }
  tire(p, c) { p.patience = clamp(p.patience - (c > 0 ? c * this.hurt : c), 0, p.max); }
  mood(p, s) { p.stance = s; p.hold = 1; }

  select(i) { const p = this.parties[i]; if (!p || p.gone) return false; this.sel = i; this.sfx('click'); }

  command(id, arg) {
    const p = this.p, S = STANCES[p.stance]; let fit = null, msg = '';
    switch (id) {
      case 'press': {
        const d = this.raise(p, T.dealPushGain * S.press * (1 + this.streak * 0.08));
        this.tire(p, T.dealPushCost * S.cost); p.trust = Math.max(0, p.trust - (S.cost > 1.2 ? 6 : 2));
        fit = S.press > 1.1 ? true : S.press < 0.9 ? false : null;
        msg = d < 0.02 ? `${p.name} won't budge. Find another way in.` : fit ? `${p.name} gives ground.` : fit === false ? `${p.name} bristles and barely moves.` : `${p.name} moves a little.`;
        if (fit === false) this.bark(`deal.angry.${p.voice}`); else { this.cue('push'); this.bark(`deal.push.${this.def.me}`); }
        break;
      }
      case 'give': {
        p.offer = Math.max(0, p.offer - T.dealSweetenGive * (S.give > 1.1 ? 0.6 : 1));
        this.tire(p, -T.dealSweetenGain * S.give); p.trust = Math.min(100, p.trust + 12 * S.give); p.limit = Math.min(1, p.limit + 0.025 * S.give);
        fit = S.give > 1.1 ? true : S.give < 0.8 ? false : null;
        msg = fit ? `${p.name} relaxes. Trust is building.` : `You give a little. ${p.name} cools off.`;
        if (fit) { this.mood(p, 'eager'); p.hold = 2; }
        this.bark(fit && this.round % 2 ? `deal.happy.${p.voice}` : `deal.soft.${this.def.me}`);
        break;
      }
      case 'read': {
        const first = !p.known; p.known = true;
        this.lev = Math.min(T.dealLeverageMax, this.lev + (S.read > 1.1 && first ? 2 : 1));
        this.tire(p, T.dealReadCost * (first ? 1 : 1.6)); fit = S.read > 1.1 ? true : null;
        msg = first ? `You size ${p.name} up. Their limit is about ${this.value(p.limit)}.` : `You watch ${p.name} and gather leverage.`;
        if (this.def.me === 'ty') this.bark('deal.read.ty');
        break;
      }
      case 'bluff': {
        if (this.lev < 2) return this.deny('A bluff needs 2 leverage. Read them first.');
        this.lev -= 2; const ok = this.r() < this.bluffOdds(p);
        if (ok) { p.limit = Math.min(1, p.limit + 0.08); this.raise(p, T.dealBluffGain); this.tire(p, 6); fit = true; msg = `${p.name} buys it and folds ground.`; this.mood(p, 'pressed'); p.hold = 2; }
        else { this.tire(p, T.dealBluffCost); p.offer = Math.max(0, p.offer - 0.05); p.trust = Math.max(0, p.trust - 12); fit = false; msg = `${p.name} calls your bluff.`; this.mood(p, 'wary'); p.hold = 2; }
        this.bark(ok ? `deal.bluff.${this.def.me}` : `deal.angry.${p.voice}`);
        break;
      }
      case 'card': {
        const c = this.cards[arg]; if (!c || !this.cardOpen(c, p)) return this.deny(c?.hidden && !p.known ? 'Read them first to find this opening.' : 'Not enough leverage.');
        c.used = true; this.lev -= c.cost || 0; fit = this.cardFits(c, p);
        const k = fit ? 1 : 0.4;
        for (const q of c.all ? this.live : [p]) {
          q.limit = Math.min(1, q.limit + (c.lift ?? 0.15) * 0.7 * k); this.raise(q, (c.gain ?? T.dealCardGain / 0.6) * 0.6 * k);
          if (c.calm) this.tire(q, -c.calm * k);
          if (c.trust) q.trust = clamp(q.trust + c.trust * k, 0, 100);
          if (c.set && fit) { this.mood(q, c.set); q.hold = 2; }
        }
        if (c.lev) this.lev = Math.min(T.dealLeverageMax, this.lev + c.lev);
        msg = fit ? c.hit : (c.miss || `${p.name} shrugs it off. Wrong moment.`);
        if (fit) this.good(100);
        break;
      }
      case 'rival': {
        const top = this.best; if (this.panel || top === p || top.offer <= p.offer + 0.03) return this.deny('You need a better offer from someone else first.');
        if (this.lev < 1) return this.deny('Playing them off costs 1 leverage.');
        this.lev--; p.limit = Math.min(1, Math.max(p.limit, top.offer) + 0.1);
        p.offer += (top.offer - p.offer) * 0.8; this.raise(p, 0.1); this.tire(p, 8); this.mood(p, 'pressed'); p.hold = 2;
        fit = true; msg = `${top.name} has offered more. ${p.name} scrambles to keep up.`;
        break;
      }
      case 'walk': {
        if (this.walked || this.panel) return this.deny('You only get to walk away once.');
        this.walked = true;
        if (this.r() < this.walkOdds(p)) { p.limit = Math.min(1, p.limit + 0.12); this.raise(p, 0.18); this.tire(p, -15); fit = true; msg = `${p.name} calls you back with a far better offer.`; this.good(150); }
        else { p.patience = 0; fit = false; msg = `${p.name} lets you go.`; }
        if (this.def.me === 'ty') this.bark('deal.walk.ty');
        break;
      }
      case 'close': {
        if (!this.canClose) return this.deny(this.panel ? `You need ${this.need} votes.` : `Not good enough yet. Reach ${this.value(this.target)}.`);
        const v = this.panel ? this.live.reduce((s, q) => s + q.offer, 0) / this.live.length : this.best.offer;
        const pat = this.live.reduce((s, q) => s + q.patience, 0) / this.live.length / 100;
        this.stats['Final terms'] = this.panel ? `${this.votes} of ${this.parties.length} votes` : this.value(v);
        this.sfx('deal'); this.win(this.panel ? 0.3 + (this.votes - this.need) * 0.4 + clamp((v - this.target) * 3, 0, 0.4) : clamp((v - this.target) / 0.2, 0, 1) * 0.8 + pat * 0.3);
        return true;
      }
      default: return false;
    }
    this.round++; this.stats.Rounds = this.round; this.log = msg;
    if (fit === true) { this.streak = Math.min(4, this.streak + 1); this.count('Good reads'); this.good(25); }
    else if (fit === false) this.streak = 0;
    this.emit('move', { id, fit, who: p.i, streak: this.streak });
    this.sfx(fit === true ? 'good' : fit === false ? 'bad' : 'move', 1, this.streak);
    this.after(p);
    return true;
  }

  after(p) {
    for (const q of this.live) {
      if (q.stance === 'pressed') this.tire(q, 3);
      if (q !== p) this.tire(q, 1.5);
      if (--q.hold <= 0) { q.stance = q.next; q.next = this.r.pick(q.moods.filter(m => m !== q.stance)); q.hold = this.r.int(1, 2); }
      if (q.patience <= 0) { q.gone = true; this.say(`${q.name} leaves the table.`, 'bad'); this.emit('gone', { who: q.i }); }
    }
    if (this.p.gone && this.live.length) this.sel = this.live[0].i;
    if (!this.live.length || (this.panel && this.live.length < this.need)) return this.lose(this.def.fail || 'Talks broke down. Watch their stance before you push.');
    const v = this.panel ? this.live.map(q => Math.min(1, q.offer / this.target)).sort((a, b) => b - a).slice(0, this.need).reduce((a, b) => a + b, 0) / this.need : this.best.offer / this.target;
    this.setProgress(Math.min(0.99, v));
    if (this.canClose && !this.told) { this.told = true; this.say(this.panel ? 'You have the votes. Call the vote, or win more support.' : 'Acceptable terms are on the table. Close, or push your luck.', 'good'); this.sfx('chime'); }
  }
  onAid(k) { for (const p of this.live) this.tire(p, -15 * k); this.lev = Math.min(T.dealLeverageMax, this.lev + 1); }

  hud() {
    const p = this.p, S = STANCES[p.stance], L = this.def.labels || {};
    const tag = k => (k > 1.1 ? 'good' : k < 0.9 ? 'bad' : '');
    const A = [
      { id: 'press', label: L.press || 'Press', sub: S.press > 1.1 ? 'Strong now' : S.press < 0.9 ? 'Risky now' : 'Ask for more', tone: tag(S.press) },
      { id: 'give', label: L.give || 'Concede', sub: S.give > 1.1 ? 'Strong now' : 'Patience and trust', tone: S.give > 1.1 ? 'good' : '' },
      { id: 'read', label: L.read || 'Read', sub: p.known ? '+1 leverage' : 'Reveal their limit', tone: S.read > 1.1 ? 'good' : '' },
      { id: 'bluff', label: L.bluff || 'Bluff', sub: `2 leverage · ${Math.round(this.bluffOdds(p) * 100)}%`, off: this.lev < 2, tone: this.bluffOdds(p) >= 0.75 ? 'good' : this.bluffOdds(p) < 0.45 ? 'bad' : '' },
    ];
    for (const c of this.cards) if (!c.used) {
      const open = this.cardOpen(c, p), hid = c.hidden && !p.known;
      A.push({ id: 'card', arg: c.i, label: hid ? 'Hidden opening' : c.label, sub: hid ? 'Read them to find it' : `${c.cost ? c.cost + ' leverage · ' : ''}${this.cardFits(c, p) ? 'Right moment' : 'When ' + c.vs.map(v => STANCES[v].name.toLowerCase()).join(' or ')}`, off: !open, tone: open && this.cardFits(c, p) ? 'card' : '' });
    }
    if (this.parties.length > 1 && !this.panel) A.push({ id: 'rival', label: 'Play off', sub: '1 leverage · cite a rival', off: this.lev < 1 || this.best === p || this.best.offer <= p.offer + 0.03 });
    if (!this.panel && !this.walked && this.def.walk !== false) A.push({ id: 'walk', label: 'Walk away', sub: `Once · ${Math.round(this.walkOdds(p) * 100)}%`, tone: 'bad' });
    A.push({ id: 'close', label: this.panel ? 'Call the vote' : L.close || 'Close the deal', sub: this.canClose ? (this.panel ? `${this.votes} votes` : this.value(this.best.offer)) : `Need ${this.panel ? this.need + ' votes' : this.value(this.target)}`, off: !this.canClose, tone: 'main' });
    const tabs = this.parties.length > 1 ? this.parties.map(q => ({ id: q.i, label: q.name, sub: q.gone ? 'Gone' : this.panel ? (q.offer >= this.target ? '✓ With you' : `${Math.round(q.offer / this.target * 100)}%`) : this.value(q.offer), on: q.i === this.sel, off: q.gone })) : null;
    return {
      goal: this.def.goal, tabs,
      info: { who: p.who, title: `${p.name} · ${S.name}`, text: S.tip + (p.known ? ` Next: ${STANCES[p.next].name.toLowerCase()}.` : ''), log: this.log },
      meters: [meter(L.offer || 'Their offer', p.offer, this.value(p.offer) + (p.known ? ` / ${this.value(p.limit)}` : ''), p.offer >= this.target ? 'good' : 'gold', this.target),
        meter('Patience', p.patience / p.max, null, p.patience < 30 ? 'bad' : ''), meter('Trust', p.trust / 100, null, 'cool')],
      stats: [['Leverage', '◆'.repeat(this.lev) + '◇'.repeat(T.dealLeverageMax - this.lev)], ...(this.streak > 1 ? [['Momentum', `×${this.streak}`]] : [])],
      actions: A,
    };
  }

  think(dt) {
    if (!this.ready(dt, T.dealBotS)) return;
    const goal = this.target + 0.12;
    if (this.panel) {
      if (this.canClose && (this.votes === this.parties.length || this.round > 34 || this.live.some(q => q.patience < 25))) return void this.act('close');
      const q = this.live.filter(q => q.offer < this.target).sort((a, b) => b.offer - a.offer)[0]; if (q) this.sel = q.i;
    } else {
      if (this.canClose && (this.best.offer >= goal || this.round > 30 || this.best.patience < 30)) return void this.act('close');
      if (this.parties.length > 1) {
        const low = this.live.filter(q => q !== this.best && this.best.offer > q.offer + 0.1 && q.patience > 30)[0];
        if (low && this.lev >= 1) { this.sel = low.i; return void this.act('rival'); }
        if (this.p.patience < 25) { const q = [...this.live].sort((a, b) => b.patience - a.patience)[0]; if (q.patience > this.p.patience + 20) this.sel = q.i; }
      }
    }
    const p = this.p, S = STANCES[p.stance];
    const c = this.cards.find(c => this.cardOpen(c, p) && this.cardFits(c, p));
    if (c) return void this.act('card', c.i);
    if (!p.known) return void this.act('read');
    const room = p.limit - p.offer;
    if (p.patience < 35 || S.give > 1.1 || room < 0.06) {
      if (room < 0.06 && this.lev >= 2 && this.bluffOdds(p) > 0.6) return void this.act('bluff');
      if (room < 0.06 && this.canClose) return void this.act('close');
      if (p.patience < 35 && this.canClose) return void this.act('close');
      return void this.act('give');
    }
    if (this.lev >= 2 && this.bluffOdds(p) >= 0.75) return void this.act('bluff');
    if (this.lev < 2 && p.patience > 60 && (S.read > 1.1 || this.cards.some(c => !c.used && c.cost > this.lev))) return void this.act('read');
    this.act('press');
  }
}
