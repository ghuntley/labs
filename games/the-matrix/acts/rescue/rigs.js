// Light rigs as pure data. The renderer holds at most 8 overlapping lights on `medium` and 6 on `low`;
// past that it shortens every range, so these stay within that and fall off gently.

const W = { volumetric: 0, only: 'world', decay: 1, specular: 0.1, radius: 2, fxShare: 0 };
const C = { volumetric: 0, only: 'chars', decay: 1, radius: 2, fxShare: 0 };

// The office seen from the helicopter. Each entry: light descriptor and its level per camera place
// (`out` in the open air, `in` inside the office, `corr` in the corridor).
export const AIR_OFFICE = {
  // Daylight through the bay, washing the back wall so dark suits read against it.
  win: [{ ...W, type: 'area', pos: [0, 2.0, -12], target: [0, 1.8, 3], color: 0xe0ecf0, intensity: 60, range: 20, angle: 0.9, radius: 2.5, priority: 4 }, { out: 1, in: 0.22, corr: 0 }],
  back: [{ ...W, type: 'area', pos: [0, 3.0, -2.5], target: [0, 1.6, 3.2], color: 0xd8e6ec, intensity: 18, range: 11, angle: 1.0, priority: 2 }, { out: 1, in: 0.22, corr: 0 }],
  // Lights the window end for cameras inside.
  front: [{ ...W, type: 'area', pos: [0, 2.8, 1.5], target: [0, 1.2, -6], color: 0xd8e6ec, intensity: 14, range: 11, angle: 1.1, priority: 2 }, { out: 0, in: 0.4, corr: 0 }],
  key: [{ ...C, type: 'area', pos: [3, 3.4, -10], target: [0, 1.2, -1], color: 0xfff0e0, intensity: 42, range: 18, angle: 0.9, priority: 4 }, { out: 1, in: 0.2, corr: 0 }],
  rim: [{ ...C, type: 'area', pos: [-1.5, 3.2, 3.5], target: [0, 1.2, -4], color: 0xc0e4f0, intensity: 27, range: 12, angle: 1.2, radius: 1.5, priority: 3 }, { out: 1, in: 0.6, corr: 0 }],
  // Over the prisoner's chair.
  top: [{ ...C, type: 'spot', pos: [0.4, 3.3, -1.2], target: [0, 0.8, 0], color: 0xfff0e4, intensity: 9, range: 5, angle: 0.6, penumbra: 0.8, radius: 0.5, priority: 1 }, { out: 1, in: 0.6, corr: 0 }],
  ...Object.fromEntries([-3, 3, 9].map((z, i) => ['corr' + i, [{ type: 'spot', pos: [6, 2.8, z], target: [6, 0, z], color: 0xd0e6f0, intensity: 8, range: 8, angle: 1.1, penumbra: 0.9, radius: 0.6, decay: 1, volumetric: 0, fxShare: 0, priority: 2 }, { out: 0, in: i === 1 ? 1 : 0, corr: 1 }]])),
  hall: [{ ...C, type: 'area', pos: [6.4, 2.4, 2], target: [6, 1.4, 10], color: 0xe8f0f4, intensity: 8, range: 12, angle: 0.8, priority: 3 }, { out: 0, in: 0, corr: 1 }],
};

// When a tier holds fewer lights than the rig asks for, one is given up and a neighbour makes up for it.
const SPARE = { in: [{ drop: 'back', keep: 'win', gain: 1.4 }] };

// The level of each light for one camera place, with at most `most` of them on.
export function rigLevels(rig, place, most = Infinity) {
  const out = Object.fromEntries(Object.entries(rig).map(([k, [, at]]) => [k, at[place] || 0]));
  let n = Object.values(out).filter(v => v > 0).length;
  for (const { drop, keep, gain } of SPARE[place] || []) if (n > most && out[drop] > 0) { out[drop] = 0; out[keep] *= gain; n--; }
  return out;
}

// Where a camera stands relative to the office.
export function officePlace(O, x, y, z) {
  if (!(z > O.bay.z - 0.3 && z < O.corr.z1 && x > O.x0 - 0.5 && x < O.corr.x1 + 0.5 && Math.abs(y - 1.5) < 3)) return 'out';
  return x > O.x1 + 0.1 ? 'corr' : 'in';
}
