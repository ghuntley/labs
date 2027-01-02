// League night for The Big Lebowski: up to four bowlers on neighbouring lanes.
// Stand-in rules; keep in step with games/big-lebowski/js/bowl/league.js.
export function league(exact, integer) {
  const guard = (fn, fb) => (w, ...r) => { try { return fn(w, ...r); } catch { return fb(w); } };
  // g game number, n rolls made, p pins on the latest roll
  const validate = (s, prev) => exact(s, 'g', 'n', 'p') && integer(s.g, 0, 1e6) && integer(s.n, 0, 21) && integer(s.p, 0, 10);
  const shared = {
    initial: () => ({ g: 1, end: 0, seats: [] }),
    presence: guard((w, seats) => {
      w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
      for (const { seatId, online } of seats) { const p = w.seats.find(q => q.seatId === seatId); if (p) p.on = online; else if (w.seats.length < 4) w.seats.push({ seatId, on: online, rolls: [], at: 0 }); }
    }, () => undefined),
    tick: guard((w, now) => { if (w.end && now >= w.end) { w.g++; w.end = 0; for (const p of w.seats) p.rolls = []; return true; } return false; }, () => false),
    reduce: guard((w, s, prev, { seatId, now }) => {
      const me = w.seats.find(p => p.seatId === seatId);
      if (!me || s.g !== w.g || s.n !== me.rolls.length + 1 || me.rolls.length >= 21) return w;
      me.rolls.push(s.p); me.at = now; if (!w.end) w.end = now + 300000; return w;
    }, w => w),
  };
  return { liveModes: { 'league-v1': { max: 4, validate, shared } }, boards: { 'league-v1': ({ score, stats }) => integer(score, 0, 300) && exact(stats) } };
}
