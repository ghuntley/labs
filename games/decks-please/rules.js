// The printed memo, inspector and adjudicator share the same clauses. Numbers in
// a filing are in $M (valuation), $K/month (burn), or percentage points.
const late = round => /^Series [G-Z]$/.test(round);
const crypto = bio => /FTX|Alameda/.test(bio);
const bureau = d => d.diligence === 'FBI';

export const rules = [
  { week: 51, text: 'Pass on pre-idea or pre-product startups.', fields: ['stage'],
    fails: d => d.stage.startsWith('Pre-'), reason: 'Funded a company without a product.',
    excuse: 'The idea is behind an NDA. Nobody’s signed it, including us.' },
  { week: 51, text: 'Pass on loser rounds: Series G through Z in the SEC filing.', fields: ['secRound', 'round'],
    fails: d => late(d.secRound), reason: 'Funded a loser round.',
    excuse: 'We used up A through F testing fonts for the deck.' },
  { week: 51, text: 'FBI diligence waives rules 1 & 2. No other agency counts.', fields: ['diligence'],
    fails: () => false, excuse: 'They took every laptop. That’s a very hands-on investor.' },
  { week: 52, text: 'Cap table must add up to exactly 100%.', fields: ['cap'],
    fails: d => d.cap !== 100, reason: 'Accepted impossible equity math.',
    excuse: 'You said to give 110%. We put that in writing.' },
  { week: 52, text: 'Post-money must match the filing and be $50M or less.', fields: ['value', 'secValue'],
    fails: d => d.value !== d.secValue || d.secValue > 50, reason: 'Missed a bogus post-money valuation.',
    excuse: 'One number is in dollars. The other is in potential.' },
  { week: 53, text: 'Pedigree must match the employment check.', fields: ['pedigree', 'employment'],
    fails: d => d.pedigree !== d.employment, reason: 'Bought a fictional résumé.',
    excuse: 'I worked at Google. They had free Wi-Fi in the lobby.' },
  { week: 53, text: 'YC badge must match the registry, including batch.', fields: ['badge', 'registry'],
    fails: d => d.badge !== d.registry, reason: 'Missed a forged YC badge.',
    excuse: 'W25 means we Watched 25 of their videos.' },
  { week: 53, text: 'Ex-FTX or Alameda staff need FBI diligence.', fields: ['employment', 'pedigree', 'diligence'],
    fails: d => crypto(d.employment) && !bureau(d), reason: 'FTX alumni without FBI diligence.',
    excuse: 'The agent said he’d circle back with a warrant.' },
  { week: 54, text: 'Round must match the SEC filing, letter for letter.', fields: ['round', 'secRound'],
    fails: d => d.round !== d.secRound, reason: 'Ignored a switched round.',
    excuse: 'That’s our old round. We pivoted to a smaller alphabet.' },
  { week: 54, text: 'Burn must not exceed $250K a month.', fields: ['burn'],
    fails: d => d.burn > 250, reason: 'Financed a cash bonfire.',
    excuse: 'We can cut burn in half by paying salaries every other month.' },
  { week: 55, text: 'Decline all advisory share offers. Even a little bribe.', fields: ['offer'],
    fails: d => d.offer > 0, reason: 'Accepted a cap-table kickback.',
    excuse: 'It’s not a bribe. You have to like our launch post.' },
  { week: 55, text: 'A syndicate lead is required. You are not a lead.', fields: ['lead'],
    fails: d => ['None', 'You'].includes(d.lead), reason: 'Accidentally led the round.',
    excuse: 'Our lead is committed. To seeing who else commits.' },
].map((rule, i) => ({ ...rule, id: i + 1 }));

export function violations(deal, week) {
  return rules.filter(r => r.week <= week && r.fails(deal) && !(r.id <= 2 && bureau(deal)));
}

// Either order, even if one document is now under a different tab. A field
// cannot implicate a rule just because another field somewhere broke it.
export function compare(deal, week, a, b) {
  if (a === b) return { kind: 'unrelated' };
  const bad = violations(deal, week);
  const clause = rules.find(r => `r${r.id}` === a || `r${r.id}` === b);
  if (clause) {
    const field = a === `r${clause.id}` ? b : a;
    if (clause.week > week || !clause.fields.includes(field)) return { kind: 'unrelated' };
    if (clause.id === 3 && bureau(deal)) return { kind: 'verified', rule: clause };
    if (clause.id === 2 && !late(deal[field]) || clause.id === 8 && field !== 'diligence' && !crypto(deal[field])) {
      return { kind: 'match' };
    }
    return bad.includes(clause) ? { kind: 'clash', rule: clause } : { kind: 'match' };
  }
  const pairs = [
    ['value', 'secValue', 5], ['pedigree', 'employment', 6], ['badge', 'registry', 7],
    ['round', 'secRound', 9], ['employment', 'diligence', 8], ['pedigree', 'diligence', 8],
  ];
  const pair = pairs.find(([x, y]) => a === x && b === y || a === y && b === x);
  if (!pair) return { kind: 'unrelated' };
  const rule = bad.find(r => r.id === pair[2]);
  if (!rule || rule.id === 5 && deal.value === deal.secValue ||
    rule.id === 8 && pair[0] === 'pedigree' && !crypto(deal.pedigree)) return { kind: 'match' };
  return { kind: 'clash', rule };
}

export const pages = [
  [ ['Overview', 'business', 'stage', 'revenue'], ['Round', 'round', 'raise', 'value'], ['Team', 'founders', 'pedigree', 'badge'] ],
  [ ['SEC filing', 'secRound', 'secValue', 'cap'], ['Background', 'employment', 'burn', 'offer'], ['Checks', 'diligence', 'registry', 'lead'] ],
];
export const labels = {
  business: 'Thesis', stage: 'Stage', revenue: 'Revenue / mo', round: 'Round', raise: 'Raising', value: 'Post-money',
  founders: 'Founders', pedigree: 'Pedigree', badge: 'YC badge', secRound: 'SEC round', secValue: 'Post-money',
  cap: 'Cap table', employment: 'Employment', burn: 'Burn / mo', offer: 'Advisory offer', diligence: 'Diligence',
  registry: 'YC registry', lead: 'Syndicate lead',
};
export function fieldText(d, key) {
  switch (key) {
    case 'revenue': return d.revenue ? `$${d.revenue}K` : 'Pre-revenue';
    case 'burn': return `$${d.burn}K`;
    case 'cap': return `${d.cap}%`;
    case 'offer': return d.offer ? `${d.offer}% for you` : 'None';
    case 'value': case 'secValue': return `$${d[key]}M`;
    default: return d[key];
  }
}

export const CHECK = 5000, FINE = 750, RENT = 200, PODS = 50, BONUS = 250;
export const sizes = [3, 4, 5, 6, 7];
export const boardFor = (week, endless) => endless ? 'streak-v1' : `week-${week}-v1`;
export const target = size => Math.floor(size / 2) + 1;
export function adjudicate(d, week, wire, questioned = []) {
  const bad = violations(d, week);
  const correct = wire === (bad.length === 0);
  const verified = bureau(d);
  const reason = bad.length ? bad[0].reason : verified ? 'Passed on FBI-vetted alpha.' : 'Passed on a compliant deal.';
  const evidence = bad.filter(r => questioned.includes(r.id)).length + Number(verified && questioned.includes(3));
  const markup = correct && wire ? CHECK : 0;
  const fee = correct && !wire ? 250 : 0;
  const bonus = correct ? evidence * BONUS : 0;
  const fine = correct ? 0 : FINE;
  const carry = markup / 5;
  return { wire, correct, citation: correct ? null : reason, markup, carry, fee, bonus, fine,
    net: carry + fee + bonus - fine, clauses: bad.map(r => r.id) };
}

export function ledger(calls, streak = 0) {
  const sum = key => calls.reduce((n, c) => n + Number(c[key]), 0);
  let best = streak;
  for (const c of calls) {
    streak = c.correct ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  return { reviewed: calls.length, correct: sum('correct'), citations: calls.length - sum('correct'),
    wired: sum('wire'), fees: sum('fee'), bonus: sum('bonus'), fines: sum('fine'), markup: sum('markup'),
    carry: sum('carry'), net: sum('net') - RENT - PODS, streak, best };
}

// A run closes once, with the last impression. An abandoned desk isn't a run.
export function closeWeek(saved, week, endless, calls, streak = 0) {
  if (calls.length !== sizes[week - 51]) throw new Error('Incomplete ledger');
  const book = ledger(calls, endless ? streak : 0);
  const cleared = !endless && book.correct >= target(calls.length);
  const score = endless ? Math.min(999999, book.best) : Math.max(0, book.net);
  const data = {
    unlocked: cleared ? Math.max(saved.unlocked, Math.min(55, week + 1)) : saved.unlocked,
    completed: saved.completed || cleared && week === 55,
    bestCarry: Math.max(saved.bestCarry, book.net),
    bestStreak: endless ? Math.max(saved.bestStreak, score) : saved.bestStreak,
    reviewed: Math.min(1e9, saved.reviewed + book.reviewed),
    wired: Math.min(1e9, saved.wired + book.wired),
    citations: Math.min(1e9, saved.citations + book.citations),
  };
  return { book, cleared, data, score };
}
