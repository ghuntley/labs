// Lifetime records. The same validator guards the auto/1 slot on the hub.
// Looks and clippings unlock from these; no settings live here.
export const LIMITS = { best: 9999999, live: 9999999, cleared: 5, shows: 1000000, wins: 10000000, rounds: 10000000,
  gotchas: 100000000, streak: 100000, endings: 15, clips: 65535, stars: 1048575 };
export const blank = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export const validRecord = d => d !== null && typeof d === 'object' && !Array.isArray(d) &&
  Object.keys(d).length === Object.keys(LIMITS).length &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= max);

// Best rank per interview, four bits each: 0 none, 1 C .. 4 S.
export const starOf = (rec, i) => (rec.stars >> (i * 4)) & 15;
export const RANKS = ['', 'C', 'B', 'A', 'S'];

// Press clippings: feats worth framing.
export const CLIPS = [
  { name: 'Hello, Frank', how: 'Pin down Frank 1.0.', test: r => !r.live && r.won },
  { name: 'Sharp Elbows', how: 'Land 8 Gotchas in one interview.', test: r => r.st.gotchas >= 8 },
  { name: 'On a Roll', how: 'Reach a 15-hit streak.', test: r => r.st.best >= 15 },
  { name: 'Butterfingers', how: 'Catch 4 slips in one interview.', test: r => r.st.slips >= 4 },
  { name: 'Unjukable', how: 'Beat 3 swerves in one interview.', test: r => r.st.swerves >= 3 },
  { name: 'Good Listener', how: 'Let Frank talk twice in one interview.', test: r => r.st.baits >= 2 },
  { name: 'Pop-up Blocker', how: 'Swat 4 pop-ups in one interview.', test: r => r.st.swats >= 4 },
  { name: 'Full Stop', how: 'Break 2 run-on rants in one interview.', test: r => r.st.chains >= 2 },
  { name: 'Spot the Bot', how: 'Find the real Frank twice in one interview.', test: r => r.st.decoys >= 2 },
  { name: 'Mind Reader', how: 'Call 2 poker faces in one interview.', test: r => r.st.reads >= 2 },
  { name: 'Bullseye', how: 'Land a perfect pin.', test: r => r.st.pin === 2 },
  { name: 'Not a Scratch', how: 'Win an interview without a single mistake.', test: r => !r.live && r.won && r.st.misses === 0 && r.st.timeouts === 0 },
  { name: 'Second Wind', how: 'Win back a dropped streak.', test: r => r.st.rescued >= 1 },
  { name: 'Well Done', how: 'Fire up the Grill twice in one interview.', test: r => r.st.grills >= 2 },
  { name: 'Front Page', how: 'Finish the whole season.', test: r => !!r.show },
  { name: 'Press Pass', how: 'Pin Frank in a press conference.', test: r => !!r.live && r.won },
];

export function bank(rec, r) {
  const n = { ...blank(), ...rec };
  const st = r.st ?? {};
  n.rounds += 1;
  n.gotchas += st.gotchas ?? 0;
  n.streak = Math.max(n.streak, st.best ?? 0);
  if (r.won) n.wins += 1;
  if (r.live) n.live = Math.max(n.live, r.score ?? 0);
  else {
    if (r.won) {
      const i = r.round ?? 0;
      n.cleared = Math.max(n.cleared, i + 1);
      const rank = Math.max(starOf(n, i), RANKS.indexOf(r.rank ?? 'C'));
      n.stars = (n.stars & ~(15 << (i * 4))) | (Math.max(1, rank) << (i * 4));
    }
    if (r.show) n.shows += 1;
    if (r.total) n.best = Math.max(n.best, r.total);
  }
  if (r.st) CLIPS.forEach((c, i) => { if (c.test(r)) n.clips |= 1 << i; });
  for (const k in LIMITS) n[k] = Math.min(LIMITS[k], Math.max(0, Math.round(n[k])));
  return n;
}
export const withEnding = (rec, i, total = 0) => ({ ...rec, endings: rec.endings | (1 << i), best: Math.min(LIMITS.best, Math.max(rec.best, Math.round(total))) });
export const bits = v => { let c = 0; for (; v; v &= v - 1) c++; return c; };
export const describe = d => `Best ${d.best.toLocaleString('en-US')} · ${d.cleared}/5 pinned · ${bits(d.endings)}/4 endings · ${bits(d.clips)}/16 clippings`;
