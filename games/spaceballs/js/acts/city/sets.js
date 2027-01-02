// Sets used only in the third act.
const PI = Math.PI, E = PI / 2, W = -PI / 2, S = PI, N = 0;
const box = (x, z, w, d, h = 4, o = {}) => ({ box: [x, z, w, d], y0: -1, y1: h, ...o });
const many = (name, n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => [name + (i + 1), f(i)]));

// Dark Helmet's quarters. He sits facing the room, the door behind him.
const quarters = {
  look: { base: 'bridge', sun: 0xffe0c0, power: 0.9, exp: 1.5, shadowR: 8 }, amb: 'bridge', bounds: [-4, -4, 4, 4], room: [-4, 0.2, -4, 4, 3.4, 4], near: 0.03, cam: { dist: 3 },
  walls: [box(0, 0, 2.4, 1.2, 0.78, { cam: false }), box(-3.3, 1.5, 1.2, 2.4, 0.6, { cam: false }), box(3.6, -1, 0.7, 3, 2.4)],
  marks: { chair: [0, 0, 1.05, S], desk: [0, 0.78, 0.15, S], door: [2, 0, 3.5, S], doorIn: [1.9, 0, 2.4, S], mid: [0, 0, -2, N], shelf: [2.8, 0, -1, E], bunk: [-2.3, 0, 1.5, W] },
  props: { door: { at: [2, 0, 4, S], size: [1.6, 2.6, 0.2], st: { open: 0 } } },
  shots: { est: { pos: [-2.6, 2, -3.4], at: [0.3, 1, 0.8], fov: 50 }, desk: { pos: [0, 1.25, -1.5], at: [0, 1.05, 0.8], fov: 40 }, toys: { pos: [-0.05, 1.12, -0.8], at: [-0.15, 0.95, 0.2], fov: 42 } },
};

// The presidential washroom.
const washroom = {
  look: { base: 'studio', sun: 0xe8f0ff, power: 1.8, exp: 1.4, shadowR: 6 }, amb: 'office', bounds: [-3, -3, 3, 3], room: [-3, 0.2, -3, 3, 3.2, 3], cam: { dist: 2.6 },
  walls: [box(-2.6, 0, 0.8, 3, 1, { cam: false }), box(1.6, 1.6, 0.1, 2.8, 2.2), box(0, 2.6, 0.8, 0.8, 1, { cam: false })],
  marks: { stall: [0.2, 0, 1.7, N], sink: [-1.8, 0, 0, W], roll: [1.2, 0, 0.6, E], door: [0.5, 0, -2.6, N], mid: [0.3, 0, -0.6, N] },
  shots: { est: { pos: [-1.2, 1.8, -2.6], at: [0.4, 1.4, 2], fov: 55 }, feed: { pos: [-0.7, 1.7, -0.6], at: [0.3, 1.75, 3], fov: 45 }, roll: { pos: [0.6, 1.1, 0.5], at: [1.5, 0.95, 1.2], fov: 35 }, face: { pos: [1.1, 1.6, 2.75], at: [0.2, 1.45, 1.7], fov: 45 } },
};

// Outside the Prison Ball. The dome stands at +z.
const yard = {
  look: 'city', amb: 'city', bounds: [-24, -26, 24, 14], cam: { dist: 5.5 },
  walls: [box(-16, 16, 26, 6, 20), box(16, 16, 26, 6, 20), box(0, 19, 6, 2, 20), box(-9, 6, 0.8, 12, 0.6, { cam: false, soft: true }), box(9, 6, 0.8, 12, 0.6, { cam: false, soft: true })],
  marks: { door: [0, 0, 17, S], entry: [0, 0, 12, S], guard1: [1.2, 0, 11.5, S], guard2: [-1.2, 0, 11.5, S], sign: [-4, 0, 11, S], park: [0, 0, -8, E], mid: [0, 0, 2, N],
    ...many('foe', 8, i => [((i % 4) - 1.5) * 1.6 + (i > 3 ? 0.8 : 0), 0, 12 - (i >> 2) * 2, S]) },
  props: { door: { at: [0, 0, 17.8, S], size: [5, 4, 0.3], st: { open: 0 } } },
  shots: { est: { pos: [22, 16, -50], at: [0, 8, 20], fov: 50 }, guards: { pos: [-0.5, 1.6, 6.5], at: [-1, 1.3, 11.5], fov: 45 }, door: { pos: [1.5, 1.6, 5], at: [0, 1.8, 15], fov: 45 }, park: { pos: [9, 3, 4], at: [0, 1.5, -8], fov: 50 } },
};

// The front hall of the prison, with alcoves to hide in.
export const ALCOVES = [[1, -14], [-1, -6], [1, 2], [-1, 10], [1, 18]];
const hallWalls = [];
for (const s of [-1, 1]) {
  let z = -26;
  for (const [side, a] of ALCOVES) if (side === s) { hallWalls.push(box(s * 4.5, (z + a - 1.6) / 2, 4, a - 1.6 - z)); z = a + 1.6; }
  hallWalls.push(box(s * 4.5, (z + 28) / 2, 4, 28 - z));
}
const fronthall = {
  look: { base: 'prison', power: 1.3, exp: 1.5 }, amb: 'prison', bounds: [-4.2, -26, 4.2, 28], room: [-4.2, 0.2, -26, 4.2, 3.6, 28], cam: { dist: 3.4, height: 1.6 },
  walls: hallWalls,
  marks: { start: [0, 0, -24, N], end: [0, 0, 26, N], mid: [0, 0, 0, N], ...Object.fromEntries(ALCOVES.map(([s, z], i) => ['nook' + (i + 1), [s * 3.6, 0, z, -s * E]])) },
  props: { door: { at: [0, 0, 28, S], size: [3, 3, 0.3], st: { open: 0 } } },
  shots: { est: { pos: [1.2, 2.2, -25.5], at: [0, 1.4, 0], fov: 55 } },
};

// Royal prisoners, maximum security. Cells line both sides; the last on the left is hers.
export const CELLS = [[1, -8], [-1, -8], [1, -2], [-1, -2], [1, 4], [-1, 4], [1, 10]];
export const ROYAL = [-1, 10];
const cellWalls = [];
for (const s of [-1, 1]) {
  cellWalls.push(box(s * 4.5, -12, 5, 4));
  for (const z of [-5, 1, 7]) cellWalls.push(box(s * 4.5, z, 5, 2));
  cellWalls.push(box(s * 4.5, 15, 5, 6));
  for (const [side, z] of CELLS) if (side === s) cellWalls.push(box(s * 2.2, z, 0.4, 4));
}
cellWalls.push(box(-2.1, 8.5, 0.3, 1), box(-2.1, 11.5, 0.3, 1), box(-5.9, 10, 0.8, 4, 0.45, { cam: false }));
const cellblock = {
  look: { base: 'prison', power: 1.2, exp: 1.5 }, amb: 'prison', bounds: [-6.5, -14, 6.5, 18], room: [-6.5, 0.2, -14, 6.5, 3.6, 18], cam: { dist: 3.2, height: 1.6 },
  walls: cellWalls,
  marks: { start: [0, 0, -12.5, N], sign: [0, 0, -10, N], mid: [0, 0, 0, N], end: [0, 0, 16, N], outside: [-1, 0, 10, W], inside: [-3.2, 0, 10, W], vespa: [-5.6, 0, 10.6, E], dot: [-5.6, 0, 9.3, E],
    ...Object.fromEntries(CELLS.map(([s, z], i) => ['cell' + (i + 1), [s * 1.3, 0, z, s * E]])) },
  props: { cell: { at: [-2.1, 0, 10, E], size: [2, 2.6, 0.2], st: { open: 0, slot: 0 } } },
  shots: { est: { pos: [0.8, 2.2, -13.5], at: [0, 1.6, 10], fov: 55 }, sign: { pos: [0, 2.4, -13.2], at: [0, 3.0, -10.4], fov: 40 }, slot: { pos: [-2.3, 1.5, 10], at: [-5.6, 1.0, 10], fov: 50 }, cell: { pos: [-2.6, 1.9, 8.4], at: [-5, 1, 10.4], fov: 60 } },
};

// Inner halls: a junction for the shootout and a long hexagonal run to the blast door.
export const COVER = [[-4, -6], [4, -4], [-3, 2], [3.5, 4], [0, -1]];
const innerhall = {
  look: { base: 'prison', power: 1.3, exp: 1.5 }, amb: 'prison', bounds: [-14, -16, 14, 90], room: [-14, 0.2, -16, 14, 4.4, 90], cam: { dist: 4.2, height: 1.6 },
  walls: [box(-8.5, -13, 11, 6), box(8.5, -13, 11, 6), box(-8.5, 51, 11, 78), box(8.5, 51, 11, 78), box(-12, -6.5, 4, 7), box(12, -6.5, 4, 7), box(-12, 7.5, 4, 9), box(12, 7.5, 4, 9),
    ...COVER.map(([x, z]) => box(x, z, 2.2, 0.8, 1.1, { cam: false }))],
  marks: { start: [0, 0, -14, N], mid: [0, 0, -8, N], pipes: [9.2, 0, -6, E], west: [-13, 0, 0, E], east: [13, 0, 0, W], north: [0, 0, 14, S], run: [0, 0, 12, N], blast: [0, 0, 80, N], beyond: [0, 0, 85, N],
    ...many('foe', 6, i => [[[-12, -1], [-12, 1.5], [12, -1], [12, 1.5], [-1.2, 16], [1.2, 17]][i][0], 0, [[-12, -1], [-12, 1.5], [12, -1], [12, 1.5], [-1.2, 16], [1.2, 17]][i][1], S]) },
  props: { blast: { at: [0, 0, 80, S], size: [6, 4, 0.4], st: { open: 1 } }, pipes: { at: [9.9, 0, -6, W], size: [1, 1.6, 0.5] } },
  shots: { est: { pos: [6, 3.6, -9], at: [-2, 1, 4], fov: 60 }, run: { pos: [0, 2, 10], at: [0, 1.8, 60], fov: 55 } },
  variants: { alarm: { look: { base: 'prison', iblTint: [1.3, 0.7, 0.7], sun: 0xffa090, power: 1.3, exp: 1.5 }, amb: 'alarm' } },
};

// The guard room beyond the blast door.
const guardroom = {
  look: { base: 'control', shadowR: 10 }, amb: 'prison', bounds: [-6, -6, 6, 6], room: [-6, 0.2, -6, 6, 3.8, 6], cam: { dist: 3.5 },
  walls: [box(-5.4, 0, 1, 6, 1.1, { cam: false }), box(5.4, 0, 1, 6, 1.1, { cam: false })],
  marks: { mid: [0, 0, 0, N], door: [0, 0, 5.5, S], captain: [0, 0, 3.4, S], ...many('dbl', 4, i => [(i - 1.5) * 1.3, 0, -1.5, S]), ...many('g', 6, i => [(i % 2 ? 1 : -1) * (3.6 - (i >> 1) * 0.6), 0, -2.5 + (i >> 1) * 2.4, i % 2 ? W : E]) },
  props: { door: { at: [0, 0, 6, S], size: [2.4, 3, 0.2], st: { open: 0 } } },
  shots: { est: { pos: [3.5, 2.8, 5], at: [0, 1, -1], fov: 60 }, lineup: { pos: [0, 1.6, 3.6], at: [0, 1.3, -1.5], fov: 55 } },
};

export const sets = { quarters, washroom, yard, fronthall, cellblock, innerhall, guardroom };
