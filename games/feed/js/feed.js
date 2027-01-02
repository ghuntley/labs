// The feed in Titus's head: a consumer profile that learns from every choice,
// and the stream of offers, bulletins and chatter it pushes at him while he plays.
import { T } from './tuning.js';
import { clamp, rng } from './util.js';

export const CATS = ['style', 'tech', 'food', 'fun', 'home', 'odd'];
export const CAT_NAMES = { style: 'Style', tech: 'Tech', food: 'Food', fun: 'Fun', home: 'Home', odd: 'Unclassifiable', care: 'Self-care', news: 'News', crew: 'm-chat' };
// Product names for the voiced offers in script/c00.txt, in the same order.
export const GOODS = {
  style: [['Infrared knee bands', 60], ['Nodule shirt', 45], ['Hems, both lengths', 80], ['Glow kicks', 120], ['That jacket', 150]],
  tech: [['Wrist weather', 140], ['Feed Plus trial', 90], ['Laputa GT deposit', 200], ['Personal dream channel', 70]],
  food: [['Fizz Cola', 8], ['Moon Munchies', 12], ['Hug dinner', 25], ['Mega Barn pass', 40]],
  fun: [['Skull Canyon pass', 50], ['Oh? Wow! Thing! season', 30], ['Beefquake album', 20], ['Top Quark plush', 35]],
  home: [['Forest scent', 40], ['Self-fluffing sofa', 180], ['Lawn subscription', 60]],
  odd: [['More lard', 30], ['Tactical bagpipes', 110], ['Ergonomic stapler', 25], ['Artisanal gravel', 15]],
  care: [['Understanding candle', 25], ['Treat yourself box', 50], ['Gift card', 50], ['Cosmetic lesion', 160]],
};
// The pictogram for each product, and for anything else the feed shows.
export const GOODS_ICON = { style: [8, 11, 11, 0, 11], tech: [8, 13, 2, 4], food: [1, 9, 3, 3], fun: [7, 12, 10, 6], home: [14, 14, 14], odd: [3, 10, 13, 12], care: [6, 5, 5, 12] };
const ICON_WORDS = [[/sneaker|sock|kick|shoe/i, 0], [/pizza|dining|burger|food/i, 3], [/cola|fizz|crisp|drink|sting|brand/i, 1], [/laputa|financ|hover|car\b|lift/i, 2], [/jupiter|storm|moon|space/i, 4],
  [/single|rumble|music|song/i, 10], [/look|squeaky|spandex|wear/i, 11], [/slouch/i, 14], [/calculon|solution/i, 8], [/clone|nature/i, 13], [/book|library/i, 12], [/bundle|bonus|deal/i, 5]];
export function iconFor(text, i = 0) { for (const [re, k] of ICON_WORDS) if (re.test(text)) return k; return [15, 6, 5, 7][i % 4]; }
// What each kind of purchase does for you in the moment.
export const PERKS = { style: 'Style boost: wider timing', tech: 'Tech boost: refilled', food: 'Snack: patched up', fun: 'Fun boost: double points', home: 'Comfort: noise cleared', odd: 'The feed is confused', care: 'Comfort: patched up' };

export const blankProfile = () => ({ credit: T.startCredit, hype: 40, aware: 20, handle: 60, w: [3, 2, 2, 3, 1, 0], bought: 0, read: 0, skipped: 0, spent: 0, own: 0, sponsored: 0 });
export function cleanProfile(p) {
  const b = blankProfile(); if (!p || typeof p !== 'object') return b;
  for (const k in b) if (k !== 'w' && Number.isFinite(p[k])) b[k] = clamp(p[k], 0, k === 'credit' ? T.maxCredit : ['hype', 'aware', 'handle'].includes(k) ? 100 : 1e7);
  if (Array.isArray(p.w) && p.w.length === 6) b.w = p.w.map(v => (Number.isFinite(v) ? clamp(v, 0, 50) : 1));
  return b;
}
export function topCat(p) { let i = 0; p.w.forEach((v, k) => { if (v > p.w[i]) i = k; }); return CATS[i]; }
export function persona(p) {
  if (p.handle < 30) return 'Unclassifiable';
  const base = { style: 'Trend chaser', tech: 'Early adopter', food: 'Snack loyalist', fun: 'Thrill seeker', home: 'Nest builder', odd: 'Wildcard' }[topCat(p)];
  return p.aware > 65 ? `${base}, paying attention` : p.handle > 80 ? `Premium ${base.toLowerCase()}` : base;
}
export const newsTier = ch => (ch <= 5 ? 1 : ch <= 9 ? 2 : ch <= 13 ? 3 : 4);

// bank: { style: [line...], ..., news1: [...], crew: [...], thanks: [...] }
export function bankFrom(ch) { const b = {}; for (const s of ch?.scenes || []) b[s.title] = s.steps.filter(l => l.t === 'say'); return b; }

export class Feed {
  constructor(g, profile, bank = {}, state = 'on') {
    this.g = g; this.p = profile || blankProfile(); this.bank = bank; this.state = state;
    this.r = rng((g.seed || 1) * 7 + 3); this.cards = []; this.next = T.adFirstS; this.noise = 0; this.uid = 1; this.n = 0; this.turn = [0, 0, 1, 3][(g.seed >>> 3) % 4]; this.perk = null; this.perkT = 0; this.trend = null;
  }
  get on() { return this.state === 'on'; }
  set(s) { this.state = s; if (s !== 'on') { this.cards = []; this.noise = 0; } else this.next = 1.5; this.g.emit('feedState', { s }); }
  bump(k, v) { this.p[k] = clamp(this.p[k] + v, 0, k === 'credit' ? T.maxCredit : 100); }

  pickCat() {
    const p = this.p, r = this.r;
    if (this.g.scene.music === 'sad' && r() < 0.5) return 'care';
    // a profile the feed cannot read gets stranger offers
    if (r() < (1 - p.handle / 100) * 0.7 - 0.2) return 'odd';
    if (this.trend && CATS.includes(this.trend) && r() < 0.3) return this.trend;
    const w = p.w.slice(0, 5).map(v => 1 + v * (0.4 + p.handle / 60)); let x = r() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < 5; i++) { x -= w[i]; if (x <= 0) return CATS[i]; }
    return 'style';
  }
  make(kind) {
    const r = this.r, n = this.n++;
    const slot = (n + this.turn) % 4; kind ||= slot === 1 ? 'news' : slot === 3 ? 'crew' : 'ad';
    const c = { id: this.uid++, n, kind, t: 0, life: T.adLifeS * (this.g.diff?.win || 1) };
    if (kind === 'news') {
      const L = this.bank['news' + newsTier(this.g.ch)] || []; c.cat = 'news'; c.l = L.length ? r.pick(L) : null;
      c.title = 'Bulletin'; c.text = c.l?.x || 'Officials say everything is under control.'; c.yes = 'Read'; c.no = 'Skip';
    } else if (kind === 'crew') {
      // Violet only writes while she still can, and friends only once they are around
      const L = (this.bank.crew || []).filter(l => l.w !== 'violet' || (this.g.ch >= 6 && this.g.ch <= 15));
      c.cat = 'crew'; c.l = L.length ? r.pick(L) : null; c.who = c.l?.w || 'link';
      c.title = c.who[0].toUpperCase() + c.who.slice(1); c.text = c.l?.x || 'Unit, where are you?'; c.yes = 'Reply'; c.no = 'Ignore';
    } else {
      const cat = c.cat = this.pickCat(), G = GOODS[cat], i = r.int(0, G.length - 1);
      c.icon = GOODS_ICON[cat][i]; c.l = this.bank[cat]?.[i] || null; c.title = G[i][0]; c.text = c.l?.x || PERKS[cat];
      c.hot = cat === this.trend;
      c.price = Math.max(5, Math.round(G[i][1] * (1.25 - this.p.handle / 200) * (c.hot ? 0.7 : 1) / 5) * 5);
      c.yes = `Buy $${c.price}`; c.no = 'Dismiss'; c.perk = PERKS[cat];
    }
    return c;
  }
  push(kind) {
    if (!this.on) return null;
    if (this.cards.length >= T.adMax) this.expire(this.cards[0]);
    const c = this.make(kind); this.cards.push(c); this.g.emit('card', { c }); return c;
  }
  drop(c) { this.cards = this.cards.filter(x => x !== c); }
  expire(c) { this.drop(c); this.noise = clamp(this.noise + T.noiseExpire * 0.5, 0, 1); this.g.emit('cardGone', { c }); }

  // How much the feed crowds the view right now.
  get crowd() { return this.on ? clamp(this.noise + this.cards.length * T.noisePerCard * 0.6, 0, 1) : 0; }

  accept(id) {
    const c = id === undefined ? this.cards[0] : this.cards.find(x => x.id === id); if (!c) return false;
    const g = this.g, p = this.p;
    if (c.kind === 'ad') {
      if (p.credit < c.price) { g.emit('deny', { why: 'Not enough credit' }); return false; }
      this.drop(c); p.credit -= c.price; p.spent += c.price; p.bought++;
      const i = CATS.indexOf(c.cat);
      if (i >= 0) p.w[i] = Math.min(50, p.w[i] + 1);
      this.bump('hype', T.buyHype * (c.hot ? 1.5 : 1)); this.bump('handle', c.cat === 'odd' ? T.oddHandle : T.buyHandle);
      this.noise = c.cat === 'home' ? 0 : clamp(this.noise - T.noiseClear, 0, 1);
      this.perk = c.cat; this.perkT = T.perkS;
      g.stats.bought++; g.add(T.scoreBuy);
      g.mode?.perk?.(c.cat);
      const th = this.bank.thanks || [];
      g.emit('buy', { c, cat: c.cat, l: th.length ? (c.cat === 'odd' ? th[3] || th[0] : th[[0, 1, 2, 4][p.bought % 4]] || th[0]) : null });
    } else if (c.kind === 'news') {
      this.drop(c); p.read++; this.bump('aware', T.newsAware); this.bump('hype', T.newsHype); this.bump('handle', -1);
      this.noise = clamp(this.noise - T.noiseClear, 0, 1); g.stats.read++; g.add(T.scoreNews, 'Paying attention');
      g.emit('news', { c });
    } else {
      this.drop(c); this.bump('hype', T.chatHype); this.bump('aware', c.who === 'violet' ? T.chatAware * 3 : T.chatAware);
      this.noise = clamp(this.noise - T.noiseClear, 0, 1); g.add(T.scorePick, 'Replied');
      g.emit('reply', { c });
    }
    return true;
  }
  dismiss(id) {
    const c = id === undefined ? this.cards[0] : this.cards.find(x => x.id === id); if (!c) return false;
    this.drop(c); this.p.skipped++;
    if (c.kind === 'ad') { this.bump('handle', T.dismissHandle); this.g.stats.resisted++; }
    this.noise = clamp(this.noise - T.noiseClear * 1.5, 0, 1);
    this.g.emit('dismiss', { c });
    return true;
  }
  // Spend hype on a burst of help.
  spend(n = T.boostCost) { if (!this.on || this.p.hype < n) return false; this.p.hype -= n; return true; }

  step(dt, active) {
    if (this.perkT > 0 && (this.perkT -= dt) <= 0) this.perk = null;
    if (!this.on) return;
    this.noise = Math.max(0, this.noise - T.noiseDecayPerS * dt);
    if (!active) return;
    this.bump('credit', T.creditPerS * dt); this.bump('hype', -T.hypeDecayPerS * dt);
    // left alone, the feed works its way back in and attention wanders
    if (this.p.handle < 60) this.bump('handle', T.driftPerS * dt); if (this.p.aware > 20) this.bump('aware', -T.driftPerS * dt);
    for (const c of this.cards.slice()) { c.t += dt; if (c.t > c.life) this.expire(c); }
    if ((this.next -= dt) <= 0) {
      // the better it knows you, the more often it calls
      this.next = (T.adEveryS + this.r.range(-1, 1) * T.adJitterS) * (1.4 - this.p.handle / 150) * (this.rate || 1);
      if (this.cards.length < T.adMax) this.push();
    }
  }
}
