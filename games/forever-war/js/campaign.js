// Persistent campaign state: progress, the two clocks, back pay and standing.
import { T } from './tuning.js';
import { clamp } from './util.js';

export const MAX_CH = 32;
// ch: chapter to continue. done: bitmask of finished chapters (two 16-bit halves).
// drift: how far the player's journeys ran long (+) or short (-), in thousandths
// of an era's tolerance, offset by 5000. bond, trust, mercy: 0..100.
// spent: percent of savings spent. best: best chapter score.
export const fresh = () => ({ ch: 0, beat: 0, doneA: 0, doneB: 0, drift: 5000, bond: 50, trust: 50, mercy: 50, best: 0, score: 0, spent: 0, flags: 0, runs: 0 });
const LIM = { ch: MAX_CH - 1, beat: 63, doneA: 65535, doneB: 65535, drift: 10000, bond: 100, trust: 100, mercy: 100, best: 100000, score: 10000000, spent: 1000000, flags: 65535, runs: 1000000 };
export const validSave = d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === Object.keys(LIM).length &&
  Object.entries(LIM).every(([k, max]) => Object.hasOwn(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= max);

export const isDone = (s, i) => !!((i < 16 ? s.doneA : s.doneB) & (1 << (i & 15)));
export function markDone(s, i) { if (i < 16) s.doneA |= 1 << i; else s.doneB |= 1 << (i - 16); }
export const doneCount = s => { let n = 0; for (let i = 0; i < MAX_CH; i++) n += isDone(s, i); return n; };

export const drift = s => (s.drift - 5000) / 1000;
export const driftYears = (ch, s) => drift(s) * (ch.scale || 0);
export function addDrift(s, d) { s.drift = clamp(Math.round(s.drift + d * 1000), 3000, 7000); }
export function adjust(s, fx = {}) {
  for (const k of ['bond', 'trust', 'mercy']) if (fx[k]) s[k] = clamp(Math.round(s[k] + fx[k]), 0, 100);
  if (fx.flag !== undefined) s.flags |= 1 << fx.flag;
  if (fx.spend) s.spent = clamp(s.spent + fx.spend, 0, LIM.spent);
  if (fx.drift) addDrift(s, fx.drift);
}
// What a soldier's standing is worth in the field. 50 is neutral.
export function standing(s) {
  const k = v => (v - 50) / 50;
  return { ally: 1 + k(s.trust) * T.trustAllySwing, regen: 1 + k(s.bond) * T.bondRegenSwing, rally: 1 - k(s.mercy) * T.mercyRallySwing };
}
export const hasFlag = (s, f) => !!(s.flags & (1 << f));

// Lorentz factor.
export const gamma = beta => 1 / Math.sqrt(1 - Math.min(beta, 0.999999) ** 2);

// The clocks at the start of a chapter. `span` is how many years of drift that era can absorb.
export function clocks(ch, s) {
  const d = driftYears(ch, s);
  return { year: ch.year + d, age: 22 + ch.subj, served: Math.max(0, ch.year - 1997 + d), drift: d };
}

// Accumulated pay with compound interest, in the currency of the era.
// Anchors follow the novel: $400,000 gross by 2024 (taxed to $32,000) and
// $892,746,012 on Heaven in 2189. Later balances are capped by decree.
export function backPay(ch, s) {
  if (ch.year >= 3100) return 0; // Man uses no money
  const yrs = Math.max(0, ch.year - 1997 + driftYears(ch, s));
  let v = yrs <= 27 ? 400000 * ((1.045 ** yrs - 1) / (1.045 ** 27 - 1)) : 400000 * (892746012 / 400000) ** ((yrs - 27) / 165);
  if (ch.year >= 2023 && ch.year < 2030) v *= 0.08; // 92% bracket
  if (ch.year > 2300) v = 2e9 * (1 + (yrs - 300) / 400) * (1 + drift(s) * 0.1);
  return Math.max(0, Math.round(v * (1 - Math.min(0.9, s.spent / 100))));
}
export function money(ch, v) {
  if (ch.year >= 3100) return 'worthless';
  const unit = ch.year >= 2023 && ch.year < 2030 ? ' K' : '';
  const n = unit ? v * 93.75 : v, pre = unit ? '' : '$';
  const f = n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : Math.round(n).toLocaleString('en-US');
  return pre + f + unit;
}

// How far the enemy's technology has run ahead. Drift is measured against the
// length of the era's journeys, so five years in 2007 weigh like fifty in 2400.
export function techGap(ch, s) {
  return clamp((ch.gap || 0) + (ch.scale ? drift(s) * 0.2 : 0), -0.2, T.gapMax);
}
// Alienation on returning: prices and the strangeness of speech.
export const alienation = (ch, s) => clamp((ch.alien || 0) + (ch.scale ? drift(s) * 0.25 : 0), 0, 1);

// Marygay ages one month for every ten years aboard the shuttle.
export const marygayAge = (ch, s) => 28 + driftYears(ch, s) / 120;

export function chapterScore({ time, par, deaths, kills, bonus, hp }) {
  const speed = clamp(1.5 - time / Math.max(par, 1) * 0.5, 0.5, 1.5);
  return clamp(Math.round((1000 + kills * 20 + bonus + hp * 3) * speed - deaths * 150), 100, 20000);
}
