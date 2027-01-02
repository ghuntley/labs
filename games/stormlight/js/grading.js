// The deliberate look of each hour and place: exposure key, white balance, toning and local contrast.
import { gradeDefaults } from './grade.js';

const COOL = [0.96, 0.99, 1.05], WARM = [1.03, 1.0, 0.96], NONE = [1, 1, 1];
// key: metered brightness wanted. con: contrast. open/hold: local exposure. wb: white balance.
export const GRADES = {
  day: { key: 0.1, con: 1.12, shade: [0.95, 0.99, 1.06], high: [1.03, 1.0, 0.965], open: 0.3, hold: 0.4, clarity: 0.25, vibrance: 0.2 },
  dawn: { key: 0.08, con: 1.1, shade: [0.98, 0.96, 1.07], high: [1.04, 1.0, 0.95], open: 0.3, hold: 0.4, clarity: 0.2, vibrance: 0.15 },
  dusk: { key: 0.072, con: 1.12, shade: [0.96, 0.96, 1.08], high: [1.05, 1.0, 0.94], open: 0.3, hold: 0.4, clarity: 0.22, vibrance: 0.15 },
  night: { key: 0.036, con: 1.08, shade: [0.92, 0.98, 1.1], high: [1.03, 1.0, 0.97], open: 0.25, hold: 0.25, clarity: 0.15, vibrance: 0.1 },
  festive: { key: 0.045, con: 1.08, shade: [0.96, 0.96, 1.08], high: [1.04, 1.0, 0.95], open: 0.25, hold: 0.3, clarity: 0.15, vibrance: 0.15 },
  overcast: { key: 0.09, con: 1.14, shade: [0.97, 1.0, 1.04], high: [1.01, 1.0, 0.99], open: 0.2, hold: 0.3, clarity: 0.35, vibrance: 0.12 },
  rain: { key: 0.078, con: 1.14, shade: [0.95, 1.0, 1.06], high: [1.0, 1.0, 1.0], open: 0.15, hold: 0.3, clarity: 0.35, vibrance: 0.1 },
  highstorm: { key: 0.058, con: 1.16, shade: [0.94, 0.99, 1.08], high: [0.99, 1.0, 1.03], open: 0.2, hold: 0.3, clarity: 0.35, vibrance: 0.1 },
  everstorm: { key: 0.055, con: 1.14, shade: [1.0, 0.95, 1.05], high: [1.04, 0.99, 0.96], open: 0.25, hold: 0.3, clarity: 0.3, vibrance: 0.12 },
  fire: { key: 0.042, con: 1.12, shade: [0.98, 0.97, 1.04], high: [1.04, 1.0, 0.95], open: 0.25, hold: 0.3, clarity: 0.25, vibrance: 0.1 },
  gloom: { key: 0.06, con: 1.12, shade: [0.95, 0.99, 1.06], high: [1.01, 1.0, 0.99], open: 0.2, hold: 0.3, clarity: 0.3, vibrance: 0.1 },
  radiant: { key: 0.11, con: 1.08, shade: [0.98, 0.99, 1.04], high: [1.04, 1.01, 0.95], open: 0.3, hold: 0.4, clarity: 0.2, vibrance: 0.18 },
};
// Interiors: key by day, and how much of a colour cast the eye discounts.
const ROOMS = {
  palace: { key: 0.09, balance: 0.35, high: [1.02, 1.0, 0.98] }, tower: { key: 0.085, balance: 0.3, shade: [0.95, 0.99, 1.06], high: [1.01, 1.0, 0.99] },
  chamber: { key: 0.08, balance: 0.35 }, library: { key: 0.08, balance: 0.3 }, tavern: { key: 0.065, balance: 0.25, high: [1.04, 1.0, 0.95], dim: 0.9 },
  prison: { key: 0.04, balance: 0.4, shade: [0.94, 1.0, 1.07], high: NONE, dim: 1, sat: 0.85 }, depths: { key: 0.07, balance: 0.2, shade: [0.95, 0.98, 1.07], high: NONE, dim: 1 },
};
const DAY = { night: 0.72, festive: 0.85, gloom: 0.85, highstorm: 0.8, everstorm: 0.82, rain: 0.9, overcast: 0.95, fire: 0.9, dusk: 0.92, dawn: 0.92 };

export function gradeFor(g, W, mood) {
  const G = g.grade, S = W.style, env = W.L.env; let P = { adapt: 0.6, adaptLo: 0.7, adaptHi: 1.7, guard: 0.3, balance: 0, toe: 0.0, shoulder: 0.3, shade: COOL, high: WARM, wb: NONE, ...(GRADES[mood] || GRADES.day) };
  if (S.indoor) {
    const R = ROOMS[env] || ROOMS.chamber, d = R.dim ?? DAY[mood] ?? 1;
    P = { ...P, adapt: 0.75, adaptLo: 0.65, adaptHi: 2.0, con: 1.1, open: 0.3, hold: 0.35, clarity: 0.2, vibrance: 0.08, shade: COOL, high: WARM, ...R, key: R.key * d };
    if (mood === 'everstorm' || mood === 'fire') P.balance *= 0.4;
    if (R.sat) G.sat *= R.sat;
  } else if (S.mode === 1) P = { ...P, key: 0.048, adapt: 0.5, con: 1.1, shade: [0.97, 0.97, 1.07], high: [1, 1, 1.02], open: 0.25, hold: 0.3, clarity: 0.25 };
  else if (S.mode === 2) P = { ...P, key: 0.1, adapt: 0.4, con: 1.08, shade: NONE, high: NONE, open: 0.2, hold: 0.3, clarity: 0.2 };
  else {
    if (env === 'chasm') { P.key *= 0.85; P.open += 0.1; }
    if (env === 'sky') { P.key *= 1.15; P.adapt = 0.45; P.con += 0.06; P.open = 0.1; }
  }
  for (const k of Object.keys(gradeDefaults())) if (typeof P[k] === 'number') G[k] = P[k];
  G.shade.setRGB(...P.shade); G.high.setRGB(...P.high); G.wb.setRGB(...P.wb);
  G.contrast = P.con;
}
