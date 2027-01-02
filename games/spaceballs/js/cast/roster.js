// Which body each character and costume wears.
//   b: body file in assets/cast.  style: manner from anim/styles.js.  dye: colour for dyed cloth.  tint: over the whole body.
//   h: scale on the character's height.  gold, ghost, holo: a standing effect.  mix: one of these, chosen by the actor's seed.
import { CAST } from '../core/vocab.js';

const one = (b, o) => ({ b, ...o });
const mix = (...l) => ({ b: l[0].b, mix: l });
const dyed = (b, ...cols) => mix(...cols.map((dye, i) => ({ b, dye, h: [1, 0.97, 1.03, 0.99][i % 4] })));

export const ROSTER = {};
for (const k in CAST) ROSTER[k] = Object.fromEntries(CAST[k].c.map(c => [c, one(c ? `${k}_${c}` : k)]));

const guards = mix(one('trooper'), one('trooper3', { h: 0.98 }));
Object.assign(ROSTER.trooper, { '': guards, black: guards, crew: mix(one('crew'), one('crew2', { h: 0.98 })), desert: mix(one('trooper_desert'), one('trooper_desert', { h: 0.97, tint: 0xf0e8dc })) });
ROSTER.officer.corporal = one('corporal');
ROSTER.yogurt.spirit = one('yogurt', { gold: 1 });
ROSTER.dink[''] = mix(one('dink'), one('dink', { h: 0.94, tint: 0xffe4d0 }), one('dink', { h: 1.05, tint: 0xe8d8d0 }), one('dink', { h: 0.98, tint: 0xfff0d8 }));

// the court in many colours
ROSTER.guest = { '': dyed('guest', 0x7a1c28, 0x1f3a6a, 0x2c5a3a, 0x5a2a6a, 0x8a5a1c), b: dyed('guest_b', 0x24485a, 0x6a3a1c, 0x4a1c3a, 0x3a4a24, 0x8a2a20) };
ROSTER.guestf = { '': dyed('guestf', 0xa83a6a, 0x3a6aa8, 0xc8902a, 0x3a8a6a, 0x7a4aa8), b: dyed('guestf_b', 0xb85a3a, 0x5a4a9a, 0x2a7a8a, 0xa82a3a, 0x8a8a3a) };
// Courtiers would look odd at a truck stop, so guests there dress for the road.
const ROAD = [0x9a3a2a, 0x3a5a8a, 0x5a6a3a, 0x8a6a3a, 0x6a6a70];
export const LOCAL = { diner: { guest: dyed('regular', ...ROAD), guestf: dyed('regularf', 0x4a7a8a, 0xa85a3a, 0x7a8a5a, 0x8a5a7a) } };

// other players, each in a colour of their own
const TEAM = [0x2a7ad0, 0xd03a2a, 0x2aa04a, 0xe08a1a, 0x9a3ac0];
ROSTER.extra = { '': dyed('extra', ...TEAM), b: dyed('extra_b', ...TEAM) };

export function pick(kind, c, seed = 0, set) {
  const r = ROSTER[kind] || ROSTER.extra; let e = LOCAL[set]?.[kind] || (r[c] ?? r['']);
  if (e.mix) e = { ...e, ...e.mix[Math.floor(seed * 9970.5) % e.mix.length] };
  return e;
}
