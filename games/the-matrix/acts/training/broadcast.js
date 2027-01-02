// What the Construct television shows. Pure data and timing; view/tv.js draws it.
// Channel 0 off, 1 city, 2 ruins, 3 static, 4 towers.
export const TV_ATLAS = 'assets/training/tv.webp';
export const TV_GRID = [2, 3];   // columns and rows of 4:3 tiles
export const TV_SWITCH_S = 0.22, TV_POWER_S = 0.35;

// Shots on each channel: [tile, seconds, pan x, pan y, zoom from, zoom to, look].
// Looks: 0 daylight, 2 storm, 3 machine world, 4 the city dissolving into code.
export const TV_CHANNELS = {
  1: [[0, 2.6, 0.5, 0, 1.08, 1.14, 0], [1, 2.4, -0.4, 0.1, 1.1, 1.18, 0], [2, 3.2, 0, -0.2, 1.08, 1.22, 4]],
  2: [[3, 8, 0.3, 0.1, 1.04, 1.2, 2]],
  4: [[4, 5, 0, -0.8, 1.12, 1.18, 3], [5, 5, 0.6, 0, 1.1, 1.16, 3]],
};

export const tvChannel = n => (n > 0 && n <= 4 ? Math.round(n) : n > 4 ? 3 : 0);

// The picture `age` seconds into a channel. `pin` holds one shot of it. Null for off and static.
export function tvFrame(chan, age, pin) {
  const list = TV_CHANNELS[chan]; if (!list) return null;
  age = Math.max(0, age);
  let i = 0, a = age;
  if (list[pin]) { i = pin; a = Math.min(age, list[i][1]); }
  else if (list.length > 1) { a = age % list.reduce((s, x) => s + x[1], 0); while (i < list.length - 1 && a >= list[i][1]) a -= list[i++][1]; }
  else a = Math.min(age, list[0][1]);
  const [tile, dur, px, py, z0, z1, look] = list[i], k = Math.min(1, a / dur), zoom = z0 + (z1 - z0) * k, room = (1 - 1 / zoom) / 2;
  const [cols, rows] = TV_GRID, f = (age + 1.3) % 2.6;
  return {
    shot: i, tile, age: a, zoom, look, x: px * room * (k * 2 - 1), y: py * room * (k * 2 - 1),
    rect: [(tile % cols) / cols, 1 - (Math.floor(tile / cols) + 1) / rows, 1 / cols, 1 / rows],
    // A double stroke of lightning every 2.6 s over the ruins.
    bolt: look === 2 ? (f < 0.08 ? 1 : f > 0.16 && f < 0.5 ? (0.5 - f) * 2.2 : 0) : 0,
  };
}
