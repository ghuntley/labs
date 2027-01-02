// How each kind of place is lit once its light has been baked (tests/project-hail-mary/art/light).
// The baker and the running game both read this, so that the key light and its bounce agree.
//
//   key    share of the mood's sun kept as the shadowed key light
//   side, el   where that key comes from, in degrees off the usual camera and above the floor
//   lamp   strength of the set's own lamps in the bake; live: share left to the running game
//   emit   how strongly glowing surfaces light their surroundings
//   fill   soft light from overhead fixtures the baker adds where a room has too few
//   front  soft light from beside the camera, on the side of the key
//   cast   how much of an overall colour cast is held back
//   sky    light from outside the set
//   level  irradiance the bake is brought to where the cast stands
//   env    strength of reflections
//   gain   runtime scale on the baked light; pin, face, rim: shares of the cast's own key, fill and rim light

const R = o => ({ key: 0.6, side: 48, el: 50, lamp: 1, live: 0.3, emit: 3, fill: 0.8, front: 1, cast: 0.3, sky: 0.12, level: 2.0, env: 1, bounce: 1.3, gain: 1.15, pin: 0.8, face: 0.8, rim: 0.8, ...o });
export const RIGS = {
  cabin: R({ key: 0.55, side: 45, el: 52, level: 1.9 }),
  lab: R({ key: 0.55, side: 45, el: 52, level: 2.0 }),
  cockpit: R({ gain: 1.3, cast: 0.2, key: 0.6, side: 40, el: 55, emit: 5, fill: 0.5, level: 1.5 }),
  alert: R({ gain: 1.25, cast: 0, front: 0.7, key: 0.6, emit: 4, fill: 0.6, level: 1.1 }),
  dark: R({ cast: 0.1, front: 0.6, key: 1, fill: 0.5, level: 0.3, live: 0.6 }),
  dim: R({ cast: 0.2, key: 0.7, emit: 4, fill: 0.6, level: 0.85 }),
  tunnel: R({ gain: 1.25, key: 0.6, side: 30, el: 45, fill: 0.5, level: 2.0, cast: 0.2, lamp: 1.3 }),
  erid: R({ gain: 1.3, key: 0.6, fill: 0.8, level: 2.3, sky: 0.3 }),
  office: R({ key: 0.65, emit: 3.5, fill: 0.8, level: 1.9 }),
  cafe: R({ key: 0.6, emit: 3.5, fill: 0.7, level: 2.0 }),
  room: R({ key: 0.7, emit: 3, fill: 0.6, level: 1.4 }),
  bar: R({ cast: 0.2, key: 0.6, emit: 4, fill: 0.3, level: 1.1, lamp: 1.2 }),
  hangar: R({ key: 0.6, fill: 0.8, level: 1.9 }),
  cell: R({ key: 0.65, fill: 0.8, level: 1.5 }),
  water: R({ cast: 0.1, key: 0.8, fill: 0, sky: 0.8, level: 1.8 }),
};
export const rigFor = (mood, k) => (RIGS[mood] && k.bake !== false ? { ...RIGS[mood], ...(k.rig || {}) } : null);
