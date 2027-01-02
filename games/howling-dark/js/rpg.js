// Growth over a long life: renown, ranks and the disciplines Hadrian learns.
import { T } from './tuning.js';

export const MAX_RANK = 16;
// Renown needed to reach each rank.
export const rankAt = r => (r <= 1 ? 0 : Math.round(700 * (r - 1) + 340 * (r - 1) ** 2));
export function rankOf(xp) { let r = 1; while (r < MAX_RANK && xp >= rankAt(r + 1)) r++; return r; }
export const TITLES = ['Exile', 'Myrmidon', 'Immunis', 'Commandant', 'Seeker', 'Suppliant', 'Captive', 'Envoy', 'Orator', 'Halfmortal'];
export const titleOf = r => TITLES[Math.min(TITLES.length - 1, Math.floor((r - 1) * TITLES.length / MAX_RANK))];

// Bit order is fixed: saves store learned talents as a mask.
export const TALENTS = [
  { id: 'poise', g: 'mercy', name: 'Fear is a poison', text: '+20 health.', tier: 0 },
  { id: 'breath', g: 'mercy', name: 'Measured breath', text: 'Health returns sooner and faster.', tier: 1 },
  { id: 'shield', g: 'mercy', name: 'Royse shield', text: 'Your shield belt holds 50% more and recharges sooner.', tier: 2 },
  { id: 'loyal', g: 'mercy', name: 'Loyal company', text: 'Companions strike 60% harder. Those you protect take less harm.', tier: 2 },
  { id: 'undying', g: 'mercy', name: 'Not this way', text: 'Once per fight, a killing blow leaves you standing with 40% health.', tier: 3 },

  { id: 'insight', g: 'guile', name: 'Read the room', text: 'Once per debate, strike out a weak argument.', tier: 0 },
  { id: 'timing', g: 'guile', name: 'Patient eye', text: 'Wider windows for parries and moments of focus.', tier: 1 },
  { id: 'shadow', g: 'guile', name: 'Soft step', text: 'Sentries notice you more slowly. Perfect dodges last longer.', tier: 2 },
  { id: 'arc', g: 'guile', name: 'Arcing stunner', text: 'The stunner leaps to a second foe and recharges faster.', tier: 2 },
  { id: 'foresight', g: 'guile', name: 'Foresight', text: 'Resolve builds 40% faster.', tier: 3 },

  { id: 'edge', g: 'valor', name: 'Honed edge', text: '+15% damage.', tier: 0 },
  { id: 'breaker', g: 'valor', name: 'Guard breaker', text: 'Heavy blows charge faster and hit 30% harder.', tier: 1 },
  { id: 'riposte', g: 'valor', name: 'Cruel riposte', text: 'Blows after a parry deal 50% more.', tier: 2 },
  { id: 'thirst', g: 'valor', name: 'Pit fighter', text: 'Each foe felled restores 8 health.', tier: 2 },
  { id: 'fury', g: 'valor', name: 'Always forward', text: '+30% damage while below half health.', tier: 3 },
];
TALENTS.forEach((t, i) => { t.bit = 1 << i; });
export const ALL_TALENTS = (1 << TALENTS.length) - 1;
export const SCHOOLS = {
  mercy: { name: 'The Scholiast', text: 'Endurance, composure and care for others.' },
  guile: { name: 'The Schemer', text: 'Timing, insight and misdirection.' },
  valor: { name: 'The Myrmidon', text: 'The pit fighter’s strength and fury.' },
};

// Arts spend a full measure of resolve.
export const ARTS = [
  { id: 'stillness', g: 'mercy', name: 'Stillness', text: 'Restore half your health, refill your shield and throw back nearby foes.' },
  { id: 'quiet', g: 'guile', name: 'Glimpse of the Quiet', text: 'Time crawls for your foes for five seconds.' },
  { id: 'tempest', g: 'valor', name: 'Tempest', text: 'A whirling cut that strikes every foe around you.' },
];

export const has = (mask, id) => !!(mask & TALENTS.find(t => t.id === id).bit);
export const spent = mask => TALENTS.reduce((n, t) => n + (mask & t.bit ? 1 : 0), 0);
export const points = (xp, mask) => Math.max(0, rankOf(xp) - 1 - spent(mask));
export const inSchool = (mask, g) => TALENTS.filter(t => t.g === g && mask & t.bit).length;
// Each tier asks for that many talents already learned in its school.
export const open = (mask, t) => inSchool(mask, t.g) >= t.tier;
export function learn(xp, mask, id) {
  const t = TALENTS.find(x => x.id === id);
  return t && !(mask & t.bit) && points(xp, mask) > 0 && open(mask, t) ? mask | t.bit : mask;
}
// A sensible build for anyone who would rather not choose, leaning on their leading virtue.
export function autoBuild(xp, mask, lead = 'valor') {
  const order = [lead, ...['valor', 'mercy', 'guile'].filter(g => g !== lead)];
  for (let n = points(xp, mask); n > 0; n--) {
    const want = order[spent(mask) % 3 === 2 ? 1 : 0];
    const t = [want, ...order].map(g => TALENTS.find(x => x.g === g && !(mask & x.bit) && open(mask, x))).find(Boolean);
    if (!t) break;
    mask |= t.bit;
  }
  return mask;
}

// Everything a build changes, resolved once per chapter.
export function perks(mask = 0, v = {}, rank = 1) {
  const h = id => has(mask, id), c = k => Math.min(T.virtueCap, v[k] || 0);
  return {
    hp: T.playerHp + c('mercy') * T.mercyHp + (rank - 1) * 2 + (h('poise') ? 20 : 0),
    regenDelay: T.regenDelayS * (h('breath') ? 0.6 : 1), regen: T.regenPerS * (h('breath') ? 1.6 : 1),
    shield: T.shieldHp * (h('shield') ? 1.5 : 1), shieldDelay: T.shieldDelayS * (h('shield') ? 0.6 : 1),
    ally: h('loyal') ? 1.6 : 1, ward: h('loyal') ? 0.65 : 1, undying: h('undying'),
    insight: h('insight') ? 1 : 0,
    window: c('guile') * T.guileWindowS + (h('timing') ? 0.06 : 0),
    stealth: h('shadow') ? 0.65 : 1, dodgeSlow: T.perfectSlowS * (h('shadow') ? 1.6 : 1),
    arc: h('arc'), stunCd: T.stunCooldownS * (h('arc') ? 0.7 : 1),
    resolve: h('foresight') ? 1.4 : 1,
    dmg: 1 + c('valor') * T.valorDamageK + (rank - 1) * 0.01 + (h('edge') ? 0.15 : 0),
    charge: T.chargeS * (h('breaker') ? 0.7 : 1), heavy: h('breaker') ? 1.3 : 1,
    riposte: h('riposte') ? 1.5 : 1, thirst: h('thirst') ? 8 : 0, fury: h('fury') ? 1.3 : 1,
  };
}
