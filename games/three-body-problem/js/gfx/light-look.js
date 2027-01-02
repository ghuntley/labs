// How each mood and place is lit and graded. Kept apart from the sets and the sky so that either can change freely.
//
// Interiors  lamp: gain on practical lights   fill: shadow fill   bounce: gain on traced light   sat: colour kept in bounce
//            beam: strength of light falling through panes   pane: soft light from panes   sky: daylight through openings
//            face, ratio: brightness and key-to-fill ratio on faces   body, bodyFill, bodyCap: fill on people and the limit on lamps near them
//            portal: soft daylight through real windows   level: working level of the room   sunAt: [az, el] of the light indoors
//            tame: colour taken out of lamps   each(o, src): adjusts single lamps
//            key: strength of the key on faces   tint: colour of the fill   add: extra lamps [x,y,z,colour,power,range,{to,cone}]
// Exposure   ev: stops added after metering   meter: how far metering may pull (0..1)   target: metered middle grey
// Grade      con: contrast in stops   satur, vib: saturation and vibrance   wb: share of a colour cast taken out
//            sh, hi: tints of shadows and highlights   black: black point   toe: lift in the deep shadows   vig, bloom
// Outdoors   sun, amb, env: gains on the lights   fog, fogK: density and brightness of fog   air, rays: gains on lit air

const BASE = { lamp: 1.6, fill: 0.05, bounce: 1.5, sat: 0.8, beam: 1, pane: 1, sky: 1, key: 1, ev: 0, meter: 0.7, target: 0.1, con: 1.06, satur: 1, vib: 0.1, wb: 0.15, black: 0.005, toe: 0.12, vig: 0.3, bloom: 1, fog: 1, fogK: 1, air: 1, rays: 1, sun: 1, amb: 1, env: 1, refl: 1 };

export const MOOD_LOOK = {
  // interiors
  warm: { wb: 0.2, lamp: 1.7, fill: 0.045, bounce: 1.6, target: 0.13, tint: '#8090b0', sh: [0.95, 0.99, 1.06], hi: [1.05, 1.0, 0.94] },
  cold: { lamp: 1.7, fill: 0.05, bounce: 1.6, target: 0.122, tint: '#8aa0c0', sh: [0.93, 1.0, 1.08], hi: [1.02, 1.0, 0.98] },
  dim: { lamp: 2.0, fill: 0.028, bounce: 1.8, target: 0.087, tint: '#7890b8', sh: [0.92, 0.99, 1.1], hi: [1.05, 1.0, 0.94], vig: 0.36 },
  dark: { lamp: 2.2, fill: 0.016, bounce: 1.8, target: 0.06, tint: '#6880b8', sh: [0.9, 0.98, 1.14], hi: [1.03, 1.0, 0.97], vig: 0.4 },
  bright: { lamp: 1.5, fill: 0.16, bounce: 1.5, target: 0.174, tint: '#d0dcec' },
  alarm: { lamp: 1.8, fill: 0.03, bounce: 1.6, target: 0.087 },
  memory: { lamp: 1.5, fill: 0.1, bounce: 1.5, target: 0.147, vig: 0.45 },
  ember: { lamp: 2.2, fill: 0.03, bounce: 2.0, sat: 0.55, tame: 0.3, target: 0.087, tint: '#7088b8', sh: [0.9, 0.98, 1.12], hi: [1.06, 1.0, 0.92], satur: 0.95 },
  alien: { lamp: 2.0, fill: 0.04, bounce: 1.8, target: 0.095, tint: '#6080b0', sh: [0.92, 1.0, 1.1], hi: [1.02, 1.0, 0.99] },
  office: { lamp: 0.9, fill: 0.1, con: 1.1, bounce: 2.2, sky: 2.6, target: 0.17, ev: 0.2, toe: 0.4, black: 0, refl: 0.8, tint: '#c0d0e8' },
  // outdoors: the metered target follows how much light the mood really has (see lookFor)
  day: { con: 1.08, vib: 0.15 }, tropic: { con: 1.08, vib: 0.15 },
  golden: { con: 1.1, wb: 0.12, sh: [0.93, 0.99, 1.08], hi: [1.05, 1.0, 0.93] },
  dawn: { con: 1.1, wb: 0.25 }, reddawn: { con: 1.1, wb: 0.35, satur: 0.92, sh: [0.9, 0.97, 1.12], hi: [1.06, 0.99, 0.93] },
  overcast: { con: 1.14, vib: 0.2, ev: 0.1 }, rain: { con: 1.12 }, gloom: { con: 1.1 },
  night: { con: 1.08, wb: 0.15 }, sunset: { con: 1.1, wb: 0.15, sh: [0.92, 0.97, 1.1], hi: [1.07, 0.99, 0.9] },
  haze: { con: 1.14, wb: 0.2, vib: 0.2 },
  starry: { con: 1.08, wb: 0.25 }, frost: { con: 1.1, wb: 0.2 },
  scorch: { con: 1.08, wb: 0.3, satur: 0.92, sh: [0.95, 0.97, 1.06] }, inferno: { con: 1.08, wb: 0.25, satur: 0.92, sh: [0.96, 0.96, 1.06] },
  ash: { con: 1.12 }, dusk: { con: 1.1, wb: 0.3 },
  cmb: { meter: 0.2, wb: 0 }, ruin: { wb: 0.25 }, crater: { con: 1.12 }, void: { meter: 0.25, wb: 0 }, ideatic: { meter: 0.2, wb: 0, target: 0.062 },
};

export const SET_LOOK = {
  heli: { rig: false },
  transmit: { refl: 0.7, lamp: 1.3, fill: 0.05, sky: 2.2, beam: 1.0, wb: 0.25, target: 0.122, tint: '#8090b8' },
  transmitdawn: { refl: 0.7, lamp: 1.3, fill: 0.05, sky: 2.2, beam: 1.2, target: 0.122, tint: '#8090b8' },
  pyramid: { lamp: 2.2, fill: 0.06, bounce: 2.2, fillMix: 0.2, target: 0.095 },
  qinhall: { lamp: 2.2, fill: 0.06, bounce: 2.2, fillMix: 0.2, target: 0.095 },
  gothic: { lamp: 2.4, fill: 0.07, bounce: 2.2, beam: 0.8, pane: 0.8, paneTame: 0.4, target: 0.095, toe: 0.6, ev: 0.25, bodyFill: 0.08, each: o => { if (o.src.fl) { o.soft = 2; o.pow *= 0.75; } } },
  palace: { toe: 0.5, black: 0, lamp: 3, fill: 0.1, bounce: 2.5, target: 0.104 },
  canteen: { lamp: 2.2, fill: 0.05, pane: 1.8, beam: 1.3, toe: 0.6, ev: 0.3, level: 28, body: 1.8, bodyFill: 0.3,
    add: [[0, 6.6, -2, 0xffe0b0, 90, 14, { to: [0, 0, -2], cone: 0.9 }], [4, 5.5, 13, 0xb0c0e0, 260, 26, { soft: 3 }]] },
  interrog: { lamp: 1.8, fill: 0.03, toe: 0.5, knee: 0.5, each: o => { o.soft = Math.max(o.soft, 1.3); } },
  monitor: { tame: 0.4, sat: 0.6, refl: 0.75 },
  monitornight: { tame: 0.4, sat: 0.6, toe: 0.7, black: 0, fill: 0.04, ev: 0.3, refl: 0.6, knee: 0.6, each: o => { o.soft = Math.max(o.soft, 1.2); } },
  cafe: { each: o => { o.soft = Math.max(o.soft, 1.1); }, fill: 0.06 },
  yeflat: { toe: 0.5 },
  dingflat: { sunAt: [160, 24], sun: 1.3, shaft: 0.5, portal: 0.8, level: 10, ev: 0.2, con: 1.12, satur: 1.12, vib: 0.25, sh: [0.95, 0.99, 1.06], hi: [1.07, 1.0, 0.91] },
  wangnight: { toe: 0.8, black: 0, fill: 0.045, beam: 0.8, paneTame: 0.55, ev: 0.15 },
  yeeve: { knee: 0.55, toe: 0.45, wb: 0.25, each: o => { if (o.y < 2) o.soft = Math.max(o.soft, 1.5); } },
  crime: { toe: 0.6, black: 0, ev: 0.35, level: 28, fill: 0.04 },
  cell: { toe: 0.5, ev: 0.25, bodyFill: 0.1 },
  hut: { toe: 0.5, ev: 0.25, wb: 0.25 },
  miyunlab: { tame: 0.45, sat: 0.6, toe: 0.45 },
  reunion: { toe: 0.5, fill: 0.06 },
  ruan: { toe: 0.4, wb: 0.25 },
  rcoffice: { toe: 0.4, wb: 0.25 },
  eto: { knee: 0.6, each: o => { o.soft = Math.max(o.soft, 1.2); } },
  command: { knee: 0.7 },
  rclibrary: { con: 1.1, level: 11 },
  // outdoors
  forest: { fog: 0.55, fogK: 0.85, air: 0.9, rays: 0.7, amb: 0.85, env: 0.9, con: 1.12, wb: 0.12, ev: -0.05, toe: 0.3, black: 0.008, hi: [1.08, 1.0, 0.9] },
  village: { fog: 0.6, fogK: 0.85, air: 0.6, rays: 0.6, con: 1.18, wb: 0.18, ev: 0.3, toe: 0.15, black: 0.03, hi: [1.07, 1.0, 0.91] },
  qin1: { fog: 0.6, fogK: 0.9, amb: 0.85, env: 0.85, sun: 1.2, con: 1.14, vib: 0.25, ev: -0.35, toe: 0.3, black: 0.01 },
  monument3: { sun: 1.5, amb: 1.2, ev: 0.5, toe: 0.3 },
  stage: { fog: 0.7, con: 1.1, amb: 0.9, ev: -0.2 },
  campus: { fog: 0.7, con: 1.1, amb: 0.9, ev: -0.2 },
};
SET_LOOK.canteen2 = SET_LOOK.canteen3 = SET_LOOK.canteen;

const OUT = { fog: 0.85, fogK: 0.92, air: 0.8, rays: 0.8, amb: 0.85, env: 0.92, meter: 0.6 };

// M: the mood as lit. Outdoors a bright day is metered brighter than a night, whatever the mood is called.
export function lookFor(mood, set, inside, M) {
  const L = MOOD_LOOK[mood] || {};
  const K = { ...BASE, ...(inside ? { toe: 0.25, black: 0.002, ...(L.fill ? {} : MOOD_LOOK.warm) } : OUT), ...L, ...(SET_LOOK[set] || {}) };
  if (!inside && M && !L.target && !SET_LOOK[set]?.target) {
    const light = M.sunK / 3 + (M.amb || 0) * 0.3 - (M.night ?? 0) * 0.25, t = Math.min(1, Math.max(0, (light - 0.1) / 0.9));
    K.target = 0.05 + 0.065 * t * t * (3 - 2 * t);
  }
  return K;
}
