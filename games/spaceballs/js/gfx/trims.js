// Corrections laid over a look for one place, fitted against the film, and the quick grade trims shots may ask for.
import { FIT } from './fit.js';

// Per look: how the shot rig and the meter behave, and how the set's own light is balanced.
//   look, k       fields of the look replaced and multiplied
//   level         brightness of a normally lit face        meter   { key, adapt, range } or false
//   fill, grad, contrast, direct, fillTint   the fill lights and gradient that shared sets carry
//   face, faceRim, refl                      legacy fill, rim and studio reflections on bodies
//   lampSat, lampHue, lampRange              colour of lamps, reach of flickering ones
//   surf, surfSat                            tint and saturation of the set's own surfaces
//   fire, fireLight                          the ground's own fire glow, the light of burning effects
//   alarm, calm                              red alarm lamps of a shared set, alarm beacons
//   alarmDepth, alarmKeep                    how far that set tints itself in an alarm, how much baked light it keeps
//   gi, giTint, giFace, giDirect, giShadow   gain and tint of baked light, its gain on people, share given as direct light, body shadows

// Interiors: far less ambient and frontal fill, deeper blacks, lamps and the key doing the work.
const ROOM = { k: { amb: 0.5, hemi: 0.35, fill: 0.3, rim: 0.5, counter: 0.4, dens: 0.6, bounceK: 0.6, gi: 0.6, sat: 0.92 },
  look: { lift: [0.004, 0.004, 0.005], toe: 0.008, shoulder: 0.3, pivot: 0.3, con: 1.08, vig: 0.34, haze: 0.0014, halation: 0.3 },
  fill: 0.85, grad: 0.5, contrast: 0.7, refl: 0.9, meter: { key: 0.09, adapt: 0.5, range: [-0.6, 0.6] } };
const room = (o = {}) => ({ ...ROOM, ...o, k: { ...ROOM.k, ...o.k }, look: { ...ROOM.look, ...o.look }, meter: { ...ROOM.meter, ...o.meter } });

export const LOOK_TRIMS = {
  // Spaceball One: dim, neutral grey, hard top light.
  bridge: room({ k: { amb: 0.4, sunK: 0.9, sat: 0.95 }, look: { iblTint: [1.02, 1, 0.98], sun: 0xfff4ea, hemiC: 0xa09c98, rimC: 0xd8dce8, shade: [1, 1, 1], high: [1.01, 1, 0.98] },
    meter: { key: 0.08 }, level: 0.95, shotLight: { angle: 56, range: [46, 72], elevation: 32, fill: 0.18, rim: 1 } }),
  bridgeRed: room({ look: { iblTint: [1.1, 0.97, 0.94], sun: 0xffe6da, hemiC: 0xa09890, fillC: 0xc0b0a8, fog: 0x0c0a0a, gainC: [1.02, 1, 0.99], lampTint: 0xff8060, lampTintK: 0.2, glowK: 1, sat: 0.8 },
    surfSat: 0.6, calm: 0.7, alarm: 0.5, meter: { key: 0.07 } }),
  // The motor home: low tungsten light.
  rv: room({ k: { amb: 0.45, sunK: 0.8, sat: 0.85 }, look: { iblTint: [1, 1, 1], sun: 0xffe8d0, high: [1, 1, 0.97], shade: [1, 1.01, 0.96], toe: 0, lift: [0.012, 0.011, 0.008] },
    fillTint: [0.94, 1, 1.12], meter: { key: 0.08 }, level: 0.95, shotLight: { angle: 48, range: [40, 60], elevation: 24, fill: 0.24, soft: 1.4, rim: 0.7, tint: 0.35 } }),
  car: room({ k: { amb: 0.6, sat: 1 }, look: { toe: 0, lift: [0.01, 0.01, 0.008] }, meter: { key: 0.11 }, shotLight: { preset: 'soft', fill: 0.26 } }),
  // White and gold, less yellow than before.
  chapel: room({ k: { amb: 0.5, sunK: 0.75, sat: 0.85 }, look: { iblTint: [0.95, 1, 1.08], sun: 0xf8f6f4, hemiC: 0xb4bcc8, bounce: 0x3c3a38, vol: 0.0015, high: [1, 1, 1] },
    fillTint: [0.9, 1, 1.15], surfSat: -0.7, lampSat: 0.6, meter: { key: 0.12 }, level: 1.1, shotLight: { preset: 'soft', fill: 0.26, soft: 1.6, tint: 0.3 } }),
  palace: room({ k: { amb: 0.5, sunK: 0.75 }, meter: { key: 0.09 }, shotLight: { preset: 'soft', fill: 0.26 } }),
  // Torchlit stone: olive-brown shadow, warm pools.
  temple: room({ k: { amb: 0.6, sunK: 0.8, dens: 0.5, sat: 0.85 }, look: { iblTint: [1, 1.02, 0.95], iblSat: 0.35, sun: 0xffe0c0, hemiC: 0x8c9088, bounce: 0x2c2a22, fog: 0x0a0a08, high: [1, 1, 0.97], shade: [0.97, 1.02, 0.98], vol: 0.0015 },
    lampSat: 0.5, surfSat: -0.45, surf: [0.92, 1.03, 0.95], meter: { key: 0.06 }, level: 0.9, shotLight: { angle: 58, range: [48, 74], elevation: 24, fill: 0.16, flicker: 0.4, rim: 1, tint: 0.4 } }),
  lair: room(),
  office: room({ k: { amb: 0.45, sat: 1.05 }, look: { iblTint: [0.92, 1, 1.1] }, meter: { key: 0.1 } }),
  control: room({ k: { amb: 0.55, sunK: 0.9 }, meter: { key: 0.14 }, level: 1.1, shotLight: { preset: 'soft', fill: 0.26 } }),
  prison: room({ k: { amb: 0.4, sat: 1 }, look: { iblTint: [1.1, 1, 0.88], sun: 0xffecd8, hemiC: 0xa49a8c, shade: [1.01, 1, 0.97] }, meter: { key: 0.065 }, level: 0.9, shotLight: { angle: 58, range: [48, 74], elevation: 34, fill: 0.16 } }),
  // The alarm in the film is a few red accents in an otherwise neutral room.
  alarm: room({ look: { iblTint: [1.1, 0.97, 0.94], sun: 0xffe4da, hemiC: 0xa49a94, fillC: 0xc0aaa0, fog: 0x100c0c, gainC: [1.02, 1, 0.99], shade: [1, 1, 1], lampTint: 0xff8068, lampTintK: 0.2, pulse: 0.1, glowK: 0.9, sat: 0.85 },
    calm: 0.8, alarm: 0.4, meter: { key: 0.075 }, shotLight: { rimColor: 0xff6048, rim: 1.3, tint: 0.25 } }),
  canal: room({ k: { amb: 0.4 }, look: { iblTint: [1.1, 1, 0.85], sun: 0xffead4, hemiC: 0xa49888, fog: 0x0c0b09 }, meter: { key: 0.06 }, level: 0.9 }),
  diner: room({ k: { amb: 0.4, sunK: 0.7, lampK: 0.75, sat: 1 }, look: { sun: 0xffe4c4, hemiC: 0xc0a890, toe: 0.02 }, meter: { key: 0.07 }, level: 0.95 }),
  studio: room({ k: { amb: 0.7, hemi: 0.6, fill: 0.5 }, meter: { key: 0.13 } }),
  hangar: room(), engine: room(), dark: room({ meter: { key: 0.05 } }),

  // Moonlight: cool and dim, with fire kept close to its source.
  night: { k: { amb: 0.9, hemi: 0.7, fill: 0.4, rim: 0.5, lampK: 0.3 }, look: { lift: [0.004, 0.005, 0.008], haze: 0.0008, high: [1.02, 1, 0.98], shade: [0.97, 1, 1.05], sun: 0xb4c4f0, rimC: 0xa0b4f0, toe: 0.004, pivot: 0.25 },
    fire: 0.1, fireLight: 0.4, lampRange: 0.55, lampSat: 0.8, refl: 0.6, meter: { key: 0.03, adapt: 0.4, range: [-0.4, 0.4] }, level: 0.75,
    shotLight: { preset: 'moon', key: 0.9, play: 0.4, wide: [2.6, 5], fire: { key: 1.15, angle: 70, range: [60, 88], elevation: 4, fill: 0.1, keep: 0.1, rim: 2.2, rimAngle: 120, color: 0xffbc88, second: 1 } } },
  city: { k: { amb: 0.6, hemi: 0.45, fill: 0.35, counter: 0.5, dens: 0.6, lampK: 0.8 }, look: { lift: [0.004, 0.004, 0.005], haze: 0.002, toe: 0.015, pivot: 0.3, shoulder: 0.25 }, refl: 0.7, meter: { key: 0.07, adapt: 0.45, range: [-0.5, 0.5] }, level: 0.9 },
  day: { look: { lift: [0.002, 0.002, 0.003], shoulder: 0.15 } },
  desert: { k: { amb: 0.85 }, look: { lift: [0.002, 0.002, 0.003], con: 1.1, shoulder: 0.15 } },
  desertHarsh: { k: { amb: 0.8 }, look: { lift: [0.002, 0.002, 0.003], shoulder: 0.2 } },
  beach: { k: { amb: 0.85 }, look: { lift: [0.002, 0.002, 0.003], con: 1.1, shoulder: 0.15 } },
};

// Per set, then per 'set:variant'. These correct values the first release's sets carry and step aside when a set
// says `fresh: true`. `only` limits an entry to some looks; `looks` adds more for one look.
// Rebuilt shared sets balance their own fill, so the general correction of that fill steps aside.
const BUILT = { fill: 1, grad: 1, contrast: 0, fillTint: [1, 1, 1], shotLight: { play: 0.35 } };
export const SET_TRIMS = {
  rv: { ...BUILT, k: { expK: 1.12, sat: 0.8 }, look: { shade: [1, 1.01, 0.97], high: [1, 1, 0.98], gainC: [0.95, 1.01, 1.03], lift: [0.014, 0.013, 0.01] }, giTint: [0.97, 1.01, 1.05], meter: { key: 0.09 }, level: 1 },
  'rv:desert': { k: { expK: 1.05 }, gi: 0.9, giFace: 0.85, level: 0.9 },
  'rv:day': { k: { expK: 1.05 }, gi: 0.9, giFace: 0.85, level: 0.9 },
  bridge: { ...BUILT, look: { toe: 0, lift: [0.012, 0.012, 0.013], gainC: [0.98, 1, 1.03] }, gi: 1.08, giTint: [0.93, 1, 1.12], fillTint: [0.93, 1, 1.12], giFace: 0.9,
    looks: { alarm: { alarm: 0.08, alarmDepth: 0.12, alarmKeep: 1, calm: 0.95, look: { sat: 0.8, lampTintK: 0, gainC: [0.97, 1, 1.01], iblTint: [1, 1, 1], sun: 0xfff4ee }, meter: { key: 0.085 }, shotLight: { rimColor: 0xff9080, rim: 1, tint: 0.1 } } } },
  temple: { look: { iblTint: [1, 1.02, 0.95], sun: 0xffe0c0, hemiC: 0x8c9088 } },
  'temple:night': { look: { iblTint: [0.95, 1, 1.05], sun: 0xffd8b8, hemiC: 0x70788a } },
  shop: { look: { iblTint: [1, 1, 0.98], sun: 0xffe6cc, hemiC: 0x989890, power: 1.2, exp: 1.3 } },
  quarters: { look: { sun: 0xffe8d0, hemiC: 0xa89880, iblTint: [1.12, 1, 0.85], exp: 1.1 }, k: { lampK: 0.7 }, meter: { key: 0.045 }, level: 0.85, shotLight: { preset: 'low', fill: 0.14 } },
  washroom: { k: { amb: 0.5, hemi: 0.35 }, look: { exp: 1.2, power: 1.3 } },
  bedroom: { look: { sun: 0xf4f0f0, toe: 0.03 }, meter: { key: 0.1 } },
  vault: { only: ['bridge'], look: { sun: 0xffe8d0, iblTint: [1.12, 1, 0.86], exp: 1.2 }, lampSat: 0.5, meter: { key: 0.07 }, level: 0.95, shotLight: { play: 0.5 } },
  bay: { look: { iblTint: [1.08, 1, 0.9] }, lampSat: 0.4, meter: { key: 0.06 } },
  guardroom: { meter: { key: 0.11 } },
  canal: { look: { exp: 1.3 } },
  corridor: { look: { exp: 1.3 } }, fronthall: { look: { exp: 1.3 } }, cellblock: { look: { exp: 1.3 } }, innerhall: { look: { exp: 1.3 } },
  'innerhall:alarm': { look: { iblTint: [1.15, 0.95, 0.92], sun: 0xffe0d4 } },
  podbay: { look: { exp: 1.3 } },
};

// Sets that carry their own baked light (js/stage). `*` applies to all of them; entries per set follow.
// What such a set writes into its own look stands as written.
export const OWN_TRIMS = {
  '*': { shotLight: { play: 0.9 }, meter: { adapt: 0.4, range: [-0.4, 0.4] } },
  vault: { only: ['bridge'], giFace: 1.25, giTint: [1.05, 1, 0.92], look: { gainC: [1.02, 1, 0.97] } },
};

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
function over(a, b) {
  if (!b) return a;
  const o = { ...a };
  for (const k in b) o[k] = isObj(b[k]) && isObj(a[k]) ? { ...a[k], ...b[k] } : b[k];
  return o;
}

// The trim in force for a look in a set.
export function trimFor(look, set, variant, lit = {}, fit = FIT) {
  // interior looks borrowed for flights through open space keep their old balance
  if (set === 'space') return {};
  let t = over({}, LOOK_TRIMS[look.id]);
  const fresh = !!(look.fresh || lit.fresh);
  if (fresh) {
    const own = new Set(look.own || []);
    if (t.look) t.look = Object.fromEntries(Object.entries(t.look).filter(([k]) => !own.has(k)));
    if (t.k) t.k = Object.fromEntries(Object.entries(t.k).filter(([k]) => !own.has(k)));
    if (lit.own) {
      // the set's bake decides the colour of the room, alarms included
      for (const k of ['calm', 'alarm', 'surf', 'surfSat', 'lampSat', 'fillTint']) delete t[k];
      if (look.id === 'alarm' || look.id === 'bridgeRed') { t.look = { ...ROOM.look }; t.shotLight = { tint: 0.8 }; t.k = { ...t.k, sat: 1 }; }
      for (const key of ['*', set, variant && `${set}:${variant}`]) {
        const s = key && OWN_TRIMS[key]; if (!s) continue;
        if (s.only && !s.only.includes(look.id)) continue;
        t = over(t, s);
        if (s.looks?.[look.id]) t = over(t, s.looks[look.id]);
      }
    }
  }
  if (set && !fresh) {
    for (const key of [set, variant && `${set}:${variant}`]) {
      const s = key && SET_TRIMS[key]; if (!s) continue;
      if (s.only && !s.only.includes(look.id)) continue;
      t = over(t, s);
      if (s.looks?.[look.id]) t = over(t, s.looks[look.id]);
    }
  }
  const F = set && (!fresh || lit.own) && (fit[`${set}${variant ? ':' + variant : ''}|${look.id}`] || fit[`${set}|${look.id}`]);
  if (F) { // fitted exposure, white balance, saturation and black point
    const [e, r, b, sat, toe] = F, g0 = t.look?.gainC || look.gainC || [1, 1, 1];
    t = over(t, { k: { expK: (t.k?.expK ?? 1) * e, ...(sat !== undefined && sat !== null ? { sat: (t.k?.sat ?? 1) * sat } : {}) }, look: { gainC: [g0[0] * r, g0[1], g0[2] * b], ...(toe ? { toe: (t.look?.toe ?? look.toe ?? 0) + toe } : {}) } });
  }
  for (const src of [look, lit]) for (const k of ['meter', 'shotLight', 'gradeTrim', 'level', 'fill', 'grad', 'contrast', 'direct', 'fillTint', 'surf', 'surfSat', 'lampSat', 'gi', 'giTint', 'giFace', 'giDirect', 'giShadow']) {
    if (src === look && (k === 'fill')) continue; // a look's `fill` is the light kept for faces
    if (src[k] !== undefined) t[k] = k === 'shotLight' ? [...[].concat(t.shotLight ?? []), src[k]] : k === 'meter' && isObj(src[k]) && isObj(t[k]) ? { ...t[k], ...src[k] } : src[k];
  }
  return t;
}
// The look with its trim applied.
export function trimmed(look, t) {
  if (!t.look && !t.k) return look;
  const o = { ...look, ...t.look };
  const D = { exp: 1, sunK: 1, amb: 1, hemi: 0.3, lampK: 1, fill: 0.12, rim: 0.25, glowK: 1, sat: 1.05, con: 1.06, dens: 0.004, bounceK: 0.9, expK: 1, counter: 0.35, gi: 0.9 };
  for (const k in t.k || {}) o[k] = (o[k] ?? D[k] ?? 1) * t.k[k];
  return o;
}

// ---------------------------------------------------------------- grade trims
export function normGrade(g) {
  if (g === undefined || g === null || g === false) return null;
  if (typeof g === 'number') return Number.isFinite(g) ? { ev: g } : null;
  return isObj(g) ? g : null;
}
const tintOf = c => {
  if (Array.isArray(c)) return c;
  if (c?.isColor) return [c.r, c.g, c.b];
  const n = typeof c === 'string' ? parseInt(c.replace('#', ''), 16) : c;
  return Number.isFinite(n) ? [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255] : [1, 1, 1];
};
// Several trims combined: stops and offsets add, factors multiply.
export function mixGrade(list, out = { gain: [1, 1, 1], contrast: 1, sat: 1, black: 0, vignette: 1, bloom: 1, ev: 0 }) {
  out.gain[0] = out.gain[1] = out.gain[2] = 1; out.contrast = out.sat = out.vignette = out.bloom = 1; out.black = out.ev = 0;
  for (const x of list) {
    const g = normGrade(x); if (!g) continue;
    out.ev += g.ev || 0; out.black += g.black || 0;
    for (const k of ['contrast', 'sat', 'vignette', 'bloom']) if (g[k] !== undefined) out[k] *= g[k];
    if (g.warm) { out.gain[0] *= 1 + 0.18 * g.warm; out.gain[2] *= 1 - 0.2 * g.warm; }
    if (g.tint !== undefined) { const c = tintOf(g.tint); for (let i = 0; i < 3; i++) out.gain[i] *= c[i]; }
  }
  const e = 2 ** out.ev; for (let i = 0; i < 3; i++) out.gain[i] *= e;
  return out;
}
