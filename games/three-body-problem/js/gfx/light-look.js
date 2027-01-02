// How each mood and place is lit and graded. Kept apart from the sets and the sky so that either can change freely.
//
// Interiors  lamp: gain on practical lights   fill: shadow fill   bounce: gain on traced light   sat: colour kept in bounce
//            beam: strength of light falling through panes   pane: soft light from panes   sky: daylight through openings
//            key: strength of the key on faces   tint: colour of the fill   add: extra lamps [x,y,z,colour,power,range,{to,cone}]
// Exposure   ev: stops added after metering   meter: how far metering may pull (0..1)   target: metered middle grey
// Grade      con, satur, vib, warm, sh, hi, black, vig, bloom

const BASE = { lamp: 1.6, fill: 0.05, bounce: 1.5, sat: 0.8, beam: 1, pane: 1, sky: 1, key: 1, ev: 0, meter: 0.7, target: 0.1, con: 1.06, satur: 1, vib: 0.1, black: 0.004, vig: 0.3, bloom: 1, fog: 1, sun: 1, amb: 1, env: 1, refl: 1 };

export const MOOD_LOOK = {
  // interiors
  warm: { lamp: 1.7, fill: 0.045, bounce: 1.6, target: 0.13, tint: '#8090b0', sh: [0.95, 0.99, 1.06], hi: [1.05, 1.0, 0.94] },
  cold: { lamp: 1.7, fill: 0.05, bounce: 1.6, target: 0.122, tint: '#8aa0c0', sh: [0.93, 1.0, 1.08], hi: [1.02, 1.0, 0.98] },
  dim: { lamp: 2.0, fill: 0.028, bounce: 1.8, target: 0.087, tint: '#7890b8', sh: [0.92, 0.99, 1.1], hi: [1.05, 1.0, 0.94], vig: 0.36 },
  dark: { lamp: 2.2, fill: 0.016, bounce: 1.8, target: 0.06, tint: '#6880b8', sh: [0.9, 0.98, 1.14], hi: [1.03, 1.0, 0.97], vig: 0.4 },
  bright: { lamp: 1.5, fill: 0.16, bounce: 1.5, target: 0.174, tint: '#d0dcec' },
  alarm: { lamp: 1.8, fill: 0.03, bounce: 1.6, target: 0.087 },
  memory: { lamp: 1.5, fill: 0.1, bounce: 1.5, target: 0.147, vig: 0.45 },
  ember: { lamp: 2.2, fill: 0.03, bounce: 2.0, sat: 0.55, tame: 0.3, target: 0.087, tint: '#7088b8', sh: [0.9, 0.98, 1.12], hi: [1.06, 1.0, 0.92], satur: 0.95 },
  alien: { lamp: 2.0, fill: 0.04, bounce: 1.8, target: 0.095, tint: '#6080b0', sh: [0.92, 1.0, 1.1], hi: [1.02, 1.0, 0.99] },
  office: { lamp: 0.8, fill: 0.09, bounce: 1.8, sky: 2.0, target: 0.157, tint: '#c0d0e8' },
  // outdoors
  day: { target: 0.124, meter: 0.6 }, tropic: { target: 0.124, meter: 0.6 }, golden: { target: 0.105, meter: 0.7 }, dawn: { target: 0.093 }, reddawn: { target: 0.081 },
  overcast: { target: 0.099 }, rain: { target: 0.081 }, gloom: { target: 0.062 }, night: { target: 0.046 }, sunset: { target: 0.093 }, haze: { target: 0.112 },
  starry: { target: 0.043 }, frost: { target: 0.074 }, scorch: { target: 0.099 }, inferno: { target: 0.093 }, ash: { target: 0.074 }, dusk: { target: 0.068 },
  cmb: { target: 0.05, meter: 0.3 }, ruin: { target: 0.068 }, crater: { target: 0.099 }, void: { target: 0.043, meter: 0.3 }, ideatic: { target: 0.062, meter: 0.25 },
};

export const SET_LOOK = {
  heli: { rig: false },
  transmit: { lamp: 1.3, fill: 0.04, sky: 2.2, beam: 1.2, target: 0.122, tint: '#8090b8' },
  transmitdawn: { lamp: 1.3, fill: 0.05, sky: 2.2, beam: 1.2, target: 0.122, tint: '#8090b8' },
  pyramid: { lamp: 2.4, fill: 0.07, bounce: 2.2, tame: 0.4, fillMix: 0.1, target: 0.095, add: [[0, 11, -4, 0x8aa0d0, 420, 34, { to: [0, 0, -11], cone: 0.8 }]] },
  qinhall: { lamp: 2.4, fill: 0.07, bounce: 2.2, tame: 0.4, fillMix: 0.1, target: 0.095, add: [[0, 11, -4, 0x8aa0d0, 420, 34, { to: [0, 0, -11], cone: 0.8 }]] },
  gothic: { lamp: 2.6, fill: 0.05, bounce: 2.2, beam: 1.4, target: 0.095 },
  palace: { lamp: 3.5, fill: 0.08, bounce: 2.5, target: 0.104, add: [[0, 20, -8, 0xffa040, 900, 40, { to: [0, 0, -10], cone: 0.93 }]] },
  canteen: { lamp: 2.2, fill: 0.03, beam: 1.6, ev: -0.1, add: [[0, 6.6, -2, 0xffe0b0, 90, 14, { to: [0, 0, -2], cone: 0.9 }]] },
  interrog: { lamp: 2.2, fill: 0.02 },
};
SET_LOOK.canteen2 = SET_LOOK.canteen3 = SET_LOOK.canteen;

export function lookFor(mood, set, inside) {
  const M = MOOD_LOOK[mood] || {};
  return { ...BASE, ...(inside && !MOOD_LOOK[mood]?.fill ? MOOD_LOOK.warm : {}), ...M, ...(SET_LOOK[set] || {}) };
}
