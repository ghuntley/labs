// Who turns up in each kind of crowd and how they dress. Pure.
import { PEOPLE, HEADS } from './manifest.js';

export function rng(seed = 1) {
  let a = (seed * 2654435761) >>> 0 || 1;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (x, y) => x + (y - x) * r(); r.pick = l => l[Math.floor(r() * l.length)];
  return r;
}
export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
/** sRGB hex or number -> linear [r,g,b] */
export function lin(c) {
  if (Array.isArray(c)) return c;
  if (c && c.isColor) return [c.r, c.g, c.b];
  let n = typeof c === 'number' ? c : parseInt(String(c).replace('#', '').replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16);
  if (!Number.isFinite(n)) n = 0x404040;
  return [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
}
export const lumOf = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

const SUITS = ['#1c1d21', '#202227', '#232833', '#272b34', '#2b2e34', '#32353b', '#252e40', '#3a3d43', '#44474c', '#34322f', '#505256', '#1a1b1e'];
const COATS = ['#1c1d20', '#24272c', '#2e3034', '#3a3a38', '#6e6048', '#54493a', '#2a3038', '#8a7a5e'];
const SHIRTS = ['#b8bcb8', '#8e9eae', '#a8a290', '#9aa4a0', '#7c8894'];
const TIES = ['#1c2438', '#2a2c30', '#3a3e48', '#4a4636', '#26342c', '#5a5a60', '#1a1a1e', '#3c3444'];
const BLOUSES = ['#c4c8c4', '#a8b4c0', '#b8b2a4', '#8c949c', '#5a6068', '#2c2e32'];
const TROUSERS = ['#1c1d21', '#26282c', '#303236', '#3e3e3c', '#4a463f', '#222836'];
const MUTED = ['#2a2c30', '#3a3630', '#4a4c48', '#5a3030', '#2c3a4c', '#7a6e58', '#34443a', '#1c1c20', '#8a8478', '#4e4656', '#6a5038', '#56585a'];
const MARKET = ['#6a3a30', '#4a5e40', '#8a7650', '#34506a', '#a09a8a', '#5e4058', '#3e5a5a', '#8a6034', '#34343a', '#7a2e2a', '#2e4a6e', '#b0a080', '#5a5a50'];
const DENIM = ['#2a3444', '#34302a', '#4a463c', '#202226', '#6a6454', '#3a4250', '#26282c'];
const CLUB = ['#0e0e10', '#141418', '#1a1a20', '#3a0c12', '#10161c', '#22122c', '#2a2a30', '#0c0c0e'];
const DINNER = ['#1a1a1e', '#24222a', '#3a1c22', '#2a3038', '#4a4038', '#6a6258', '#1c2420', '#8a8070'];

// cast: [id, weight]. keep: chance a person wears the garment as photographed.
export const KINDS = {
  business: {
    anim: 'walk',
    cast: [['suit1', 5], ['fsuit1', 4], ['suit3', 5], ['fsuit4', 4], ['suit2', 4], ['fsuit2', 3], ['suit4', 4], ['fsuit3', 3], ['fblazer1', 2.5], ['vest1', 1.0], ['fblazer4', 2], ['shirt1', 1.6],
      ['fdress1', 1.5], ['fblazer2', 1.5], ['fblazer5', 1.5], ['fshirt1', 1.4], ['shirt3', 0.9], ['fblazer3', 1], ['coat1', 0.8], ['shirt2', 0.5]],
    top: SUITS, legs: TROUSERS, acc: TIES, coat: COATS, shirt: SHIRTS, match: 0.85, keep: 0.15, vary: 0.2, formal: true,
    props: { briefcase: 0.22, handbag: 0.3, phone: 0.07, cup: 0.05, folder: 0.06, newspaper: 0.04, shoulder: 0.03 },
    holds: { behind: 0.03 },
    idle: { idle: 5, look: 2, phone: 2, text: 1, think: 1, read: 0.6, drink: 0.6 },
    gait: { walk: 8, hurry: 2, stroll: 0.5 },
  },
  office: {
    anim: 'walk',
    cast: [['shirt1', 4], ['fsuit1', 3], ['shirt3', 4], ['fshirt1', 3], ['vest1', 3], ['fblazer2', 3], ['suit2', 2], ['fblazer3', 2.5], ['shirt2', 2], ['fsuit3', 2], ['suit1', 2], ['fblazer1', 2], ['shirt4', 1.5], ['fsuit4', 2], ['knit4', 1], ['fshirt2', 1.5]],
    top: SUITS, legs: TROUSERS, acc: TIES, coat: COATS, shirt: SHIRTS, match: 0.6, keep: 0.35, vary: 0.2, formal: true,
    props: { folder: 0.3, cup: 0.15, phone: 0.05, parcel: 0.03 },
    holds: { behind: 0.03 },
    idle: { idle: 3, read: 3, drink: 2, phone: 1.5, think: 1, look: 1 },
    gait: { walk: 8, hurry: 1, stroll: 1 },
  },
  city: {
    anim: 'walk',
    cast: [['jacket1', 3], ['fblazer5', 3], ['suit2', 2.5], ['fsuit4', 2], ['coat1', 2.5], ['fjacket1', 2.5], ['knit2', 2.5], ['fblazer1', 2], ['jacket3', 2], ['fshirt2', 2], ['suit1', 2], ['fdress1', 1.5],
      ['knit1', 2], ['fblazer2', 2], ['jacket2', 1.5], ['fvest1', 1.5], ['jacket4', 1.5], ['fblazer3', 1.5], ['knit4', 1], ['fhood1', 1], ['shirt4', 1], ['ftee1', 1]],
    top: MUTED, legs: DENIM, acc: TIES, coat: COATS, shirt: SHIRTS, match: 0.3, keep: 0.4, vary: 0.2, mute: 0.5,
    props: { handbag: 0.3, briefcase: 0.08, shoulder: 0.1, backpack: 0.07, shopping: 0.1, phone: 0.06, cup: 0.05, newspaper: 0.03, parcel: 0.03 },
    holds: { behind: 0.04 },
    idle: { idle: 5, look: 3, phone: 2, text: 1, think: 1, drink: 1 },
    gait: { walk: 8, hurry: 1.5, stroll: 1.5 },
  },
  market: {
    anim: 'walk',
    cast: [['tee3', 3], ['ftee1', 3], ['knit3', 2.5], ['fshirt2', 3], ['plaid1', 2], ['fvest1', 2.5], ['tee1', 2.5], ['fjacket1', 2], ['jacket3', 2.5], ['ftee2', 2], ['work1', 1.5], ['ftop1', 2],
      ['knit2', 2], ['fhood1', 2], ['shirt4', 2], ['fblazer3', 1.5], ['tee2', 2], ['chef1', 0.8], ['jacket4', 1.5], ['fdress1', 1.5], ['knit1', 1.5], ['jacket2', 1.5]],
    top: MARKET, legs: DENIM, acc: ['#7a3a2a', '#2a4a6a', '#a89870', '#3a3a3a', '#5a6a3a'], coat: MUTED, shirt: MARKET, match: 0, keep: 0.4, vary: 0.25, mute: 0.3,
    props: { shopping: 0.25, tote: 0.15, parcel: 0.06, backpack: 0.1, handbag: 0.15, shoulder: 0.1, cap: 0.1 },
    holds: { behind: 0.06 },
    idle: { browse: 8, idle: 2, look: 1.5, work: 1, think: 0.7 },
    gait: { walk: 6, stroll: 4, hurry: 0.5 },
  },
  club: {
    anim: 'dance',
    cast: [['ftop1', 4], ['tee3', 4], ['fparty1', 4], ['knit2', 3], ['fjacket1', 3], ['jacket1', 3], ['fdress1', 3], ['tee2', 3], ['fvest1', 2], ['knit3', 2], ['ftee2', 2], ['jacket2', 2], ['fblazer5', 2], ['shirt1', 1.5], ['fhood1', 1.5], ['fsuit4', 1]],
    top: CLUB, legs: ['#0c0c0e', '#121216', '#1a1a1e', '#201a1a'], acc: ['#4a0a12', '#3a3a44', '#1a2a30'], coat: CLUB, shirt: CLUB, match: 0.3, keep: 0, vary: 0.3, gloss: 0.5,
    light: { direct: 0.6, ambient: 0.5 }, // dancers read as silhouettes
    hair: ['#0e0c0c', '#15110e', '#8a7a60', '#5a1420', '#2a1c12', '#0e0c0c', '#2a3a5a'], hairChance: 0.25,
    props: { cup: 0.12 },
    idle: { talk: 3, listen: 3, drink: 2, idle: 1 },
    gait: { walk: 1 },
  },
  restaurant: {
    anim: 'dine',
    cast: [['suit1', 3], ['fdress1', 4], ['suit3', 3], ['fsuit3', 3], ['suit4', 2], ['fparty1', 2], ['vest1', 2], ['fsuit1', 2], ['suit2', 2], ['fblazer4', 2], ['knit2', 1.5], ['ftop1', 2], ['shirt1', 1], ['fblazer1', 1.5]],
    top: DINNER, legs: TROUSERS, acc: TIES, coat: COATS, shirt: SHIRTS, match: 0.7, keep: 0.2, vary: 0.2, gloss: 0.2, formal: true,
    props: {},
    idle: { idle: 3, talk: 2, listen: 2, drink: 1 },
    gait: { walk: 3, stroll: 1 },
  },
};
export const ALIAS = { street: 'city', suit: 'business', suits: 'business', dance: 'club', nightclub: 'club', casual: 'market', pedestrians: 'city', diner: 'restaurant', dinner: 'restaurant', work: 'office' };
export const kindOf = o => { const k = [o.style, o.kind, o.type].find(k => KINDS[k] || ALIAS[k]) || 'city'; return KINDS[k] ? k : ALIAS[k]; };

// Names of the first release's crowd figures, mapped to people here.
export const LEGACY = {
  suit_m: ['suit1', 'suit3', 'suit2'], suit_tall: ['suit3', 'suit1'], suit_bag: ['suit4', 'suit1'], suit_bag2: ['suit2', 'suit3'], suit_heavy: ['suit2', 'suit4'], suit_open: ['suit4', 'suit2'],
  suit_lean: ['suit3', 'suit1'], suit_old: ['vest1', 'suit2'], suit_hat: ['suit1', 'suit4'], shirt_m: ['shirt1', 'shirt3', 'shirt2'], vest_m: ['vest1'],
  suit_f: ['fsuit1', 'fsuit4'], suit_f2: ['fsuit2', 'fblazer1'], suit_f3: ['fsuit3'], suit_f4: ['fsuit4', 'fblazer4'], blouse_f: ['fshirt1', 'fshirt2'], dress_f: ['fdress1', 'fparty1'], dress_f2: ['fdress1', 'ftop1'],
  dress_f3: ['fdress1', 'fsuit3'], dress_f4: ['fsuit3', 'fdress1'], knit_f: ['fblazer2', 'fjacket1'], coat_m: ['coat1', 'suit2'], coat_m2: ['coat1', 'suit4'], coat_m3: ['suit3', 'coat1'], coat_long: ['coat1', 'suit1'],
  coat_f: ['fblazer1', 'fblazer2'], coat_f2: ['fblazer4', 'fblazer5'], casual_m: ['knit3', 'jacket3', 'knit1'], casual_m2: ['jacket1', 'knit2'], pack_m: ['jacket2', 'tee2'], casual_f: ['fshirt2', 'ftee1', 'fvest1'],
  vendor_m: ['plaid1', 'work1'], tank_m: ['tee1', 'tee3'], tank_m2: ['tee3', 'tee2'],
};

export function weighted(r, table) {
  const e = Array.isArray(table) ? table : Object.entries(table);
  let s = 0; for (const [, w] of e) s += w;
  let x = r() * s;
  for (const [k, w] of e) if ((x -= w) <= 0) return k;
  return e[e.length - 1][0];
}

/** The bodies a kind uses when at most `n` may be loaded. Ordered so that any prefix mixes men and women. */
export function roster(kind, n) { return KINDS[kind].cast.filter(([id]) => PEOPLE[id]).slice(0, Math.max(1, n)); }

// Faces each kind draws on, most fitting first. Men and women alternate.
const FORMAL_M = 'suit1 jacket3 hm1 suit3 shirt1 suit2 hm2 jacket1 knit4 suit4 hm5 knit2 shirt3 hm9 coat1 knit1 hm3 tee3 vest1 jacket4 knit3 hm7 tee2 shirt4 shirt2';
const FORMAL_F = 'fsuit1 fsuit2 fsuit3 fblazer4 fsuit4 hf1 fblazer1 fshirt2 fdress1 hf2 fblazer5 fshirt1 fblazer2 fvest1 fblazer3 ftop1 fjacket1 hf3 fhood1 ftee2';
const EASY_M = 'tee3 jacket3 hm4 knit3 shirt3 jacket1 hm1 knit2 plaid1 hm3 jacket2 knit4 hm7 tee2 jacket4 knit1 hm2 tee1 hm5 suit4 coat1 shirt4 hm9 suit1 shirt1 vest1';
const EASY_F = 'fshirt2 fvest1 hf1 ftop1 fjacket1 fhood1 hf2 fblazer3 fsuit1 ftee2 fblazer4 fdress1 fshirt1 hf3 fblazer5 fsuit3 fblazer2 fsuit4 fblazer1 fsuit2 fparty1';
const NIGHT_M = 'tee3 hm4 jacket3 knit2 hm1 jacket2 knit3 hm2 shirt3 hm3 jacket1 tee2 knit1 hm5 suit3';
const NIGHT_F = 'ftop1 fparty1 fdress1 fjacket1 hf1 fhood1 fshirt1 fvest1 hf2 fsuit3 fblazer4 ftee2 fsuit1 fblazer5';
const zip = (a, b) => { a = a.split(' '); b = b.split(' '); const o = []; for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i]) o.push(a[i]); if (b[i]) o.push(b[i]); } return o.filter(id => HEADS[id] && !HEADS[id].fixed); };
export const FACES = { business: zip(FORMAL_M, FORMAL_F), office: zip(FORMAL_M, FORMAL_F), restaurant: zip(FORMAL_M, FORMAL_F), city: zip(EASY_M, EASY_F), market: zip(EASY_M, EASY_F), club: zip(NIGHT_M, NIGHT_F) };

/** Whether head h can be worn on body b. */
export function fits(b, h) {
  const B = PEOPLE[b], H = HEADS[h];
  if (!B || !H || B.sex !== H.sex) return false;
  if (b === h) return true;
  if (B.fixed || H.fixed) return false;
  // bare arms and legs only take a nearby tone
  return B.bare < 0.12 || Math.abs(Math.log(lumOf(H.skin) / lumOf(B.skin))) < 0.45;
}

/** The heads a crowd of these bodies may use, at most n. */
export function faces(kind, bodies, n) {
  const out = new Set(bodies.filter(b => PEOPLE[b]?.fixed));
  const sexes = new Set(bodies.filter(b => PEOPLE[b] && !PEOPLE[b].fixed).map(b => PEOPLE[b].sex));
  const list = (FACES[kind] || FACES.city).filter(h => sexes.has(HEADS[h].sex));
  for (const h of list) { if (out.size >= n) break; out.add(h); }
  // every body needs at least one face that suits it
  for (const b of bodies) if (PEOPLE[b] && ![...out].some(h => fits(b, h))) out.add(b);
  return [...out];
}

const HAIRS = ['#1a1410', '#2a1c14', '#3a281c', '#4a3424', '#5e4630', '#151210', '#6a625c'];
const FIX = { coat1: '#5e5a55' };
/** Per-person differences laid over a shared head: tone of skin, colour of hair, shape of face. */
export function likeness(r, h, o = {}) {
  const H = HEADS[h], bell = () => (r() + r() + r() - 1.5) / 1.5, k = o.vary ?? 1;
  const l = lumOf(H.skin), t = 1 + bell() * 0.16 * k - (l > 0.3 ? 0.06 * k : 0), warm = bell() * 0.06 * k;
  // the photographs run warm; ease that a little
  const tint = [t * (1 + warm) * 0.99, t * 1.0, t * (1 - warm) * 1.02];
  let hair = null;
  if (H.has.includes('h') && k > 0 && r() < 0.45) {
    const hl = lumOf(H.hair), c = lin(r.pick(HAIRS)), cl = lumOf(c);
    // stay within reach of the photographed colour
    if (cl / hl < 3 && cl / hl > 0.3 && !(l < 0.15 && cl > 0.04)) hair = [...c, r.range(0.4, 0.8)];
  }
  // some photographs carry odd hair colours
  if (FIX[h]) hair = [...lin(FIX[h]), 0.9];
  const m = H.sex === 'm' ? 1 : 0.7;
  const shape = [bell() * 0.1 * m * k, bell() * 0.07 * k, bell() * 0.007 * k, bell() * 0.007 * m * k];
  return { tint, hair, shape };
}

export function dealer(r, list) {
  let deck = [], last;
  return () => {
    if (!deck.length) { deck = list.slice(); for (let j = deck.length - 1; j > 0; j--) { const q = Math.floor(r() * (j + 1)); [deck[j], deck[q]] = [deck[q], deck[j]]; } if (deck.length > 1 && deck[deck.length - 1] === last) deck.unshift(deck.pop()); }
    return (last = deck.pop());
  };
}

const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
// Wool is never quite black; below this the folds in the photograph vanish.
const wool = (c, lo = 0.014) => { const l = lumOf(c); return l >= lo ? c : l < 1e-4 ? [lo, lo, lo] : scale(c, lo / l); };
const desat = (c, k) => { const l = lumOf(c); return c.map(v => v + (l - v) * k); };

/**
 * Dress one person. Returns {id, top, legs, acc, hair} where each of top/legs/acc/hair is
 * [r,g,b,strength] in linear light or null to keep the photograph.
 */
export function outfit(r, kind, id, o = {}) {
  const K = KINDS[kind], P = PEOPLE[id], has = t => P.tags.includes(t);
  const jit = c => scale(c, 1 + (r() - 0.5) * 2 * K.vary);
  const shirt = has('shirt') && !has('casual'), coat = has('coat') || o.coat;
  const out = { id, top: null, legs: null, acc: null, hair: null, gloss: 0 };
  // clothes photographed far from the look of a formal crowd are always redyed
  const odd = K.formal && (has('casual') || (!has('dark') && !shirt && kind === 'business'));
  const keep = !o.colors && r() < K.keep && !odd;
  if (keep) {
    if (K.mute) {
      // loud garments are toned down further
      const hi = Math.max(...P.top), lo = Math.min(...P.top), loud = hi > 0.08 ? Math.max(0, (hi - lo) / hi - 0.6) * 1.5 : 0;
      out.top = [...scale(desat(P.top, Math.min(0.75, K.mute + loud)), 1 - loud * 0.4), 0.85]; if (P.has.includes('l')) out.legs = [...desat(P.legs, K.mute * 0.7), 0.8]; }
  } else {
    let pal = o.colors || (shirt ? K.shirt : coat ? K.coat : K.top);
    if (o.colors && shirt && kind !== 'club' && !o.exactColors) { const c = lin(r.pick(o.colors)); if (lumOf(c) < 0.1 && kind === 'business') pal = K.shirt; }
    let top = jit(lin(r.pick(pal)));
    if (kind !== 'club') top = wool(top);
    out.top = [...top, 1];
    const suited = has('suit') && !has('blazer') || (has('blazer') && has('suit'));
    const match = suited ? Math.max(K.match, 0.6) : K.match;
    const legs = r() < match && !shirt ? scale(top, 0.92) : jit(lin(r.pick(K.legs)));
    out.legs = [...(kind !== 'club' ? wool(legs, 0.012) : legs), 1];
  }
  if (P.has.includes('a') && (o.colors || !keep || has('suit'))) {
    // on a suit a pale accent is the shirt showing beneath the jacket, a darker one the tie
    const under = has('suit') && lumOf(P.acc) > 0.18;
    if (under) { if (kind === 'club') out.acc = [...jit(lin(r.pick(K.top))), 1]; else if (P.sex === 'f' && r() < 0.6) out.acc = [...jit(lin(r.pick(BLOUSES))), 1]; }
    else out.acc = [...jit(lin(r.pick(K.acc))), has('suit') || has('shirt') || has('vest') ? 0.9 : 0.6];
  }
  if (K.hair && r() < K.hairChance) out.hair = [...lin(r.pick(K.hair)), 0.85];
  if (K.gloss) out.gloss = r() < K.gloss ? r.range(0.5, 1) : 0.15;
  if (o.top) out.top = [...lin(o.top), 1];
  if (o.legs) out.legs = [...lin(o.legs), 1];
  if (o.acc) out.acc = [...lin(o.acc), 1];
  if (o.hair) out.hair = [...lin(o.hair), 1];
  return out;
}
