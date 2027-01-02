// Gameplay layout of every set. Metres, +y up. A yaw of 0 faces +z and yaw PI/2 faces +x.
//   walk:    [[x0, z0, x1, z1], ...]   union of walkable rectangles, floor at y = 0
//   block:   [[x0, z0, x1, z1, h], ...] solid boxes standing on the floor (h >= 1.2 hides the player from watchers)
//   marks:   { name: [x, y, z, yaw] }  spawns and cast stand on y; items sit at y
//   patrols: [[[x, z], ...], ...]      watcher routes for sneak tasks
//   arena:   [x0, z0, x1, z1]          open ground for dodge and lure tasks
// A built set may override any of these in its own data (see js/sets/).

const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;
const r = v => Math.round(v * 1000) / 1000;
const m = (x, y, z, yaw = 0) => [x, y, z, r(yaw)];

export const LAYOUTS = {
  // Chelsea maisonette roof at dawn. Glasshouse to the west, open roof and parapet to the east (+x),
  // a roof kitchen/breakfast room to the south.
  roof: {
    walk: [[-9, -5, 9, 5], [-6, 5, 6, 12]],
    block: [[-8.6, -4.6, -7.4, 3.5, 1], [-4.2, -4.6, -3, -1, 1], [-4.2, 1.5, -3, 4.6, 1], [-2, 7.6, 2, 8.8, 0.8], [-5.8, 10.8, -2.5, 11.8, 1], [3.5, 11, 5.8, 11.8, 1.1], [4, -4.8, 5.2, -3.6, 2.4]],
    marks: {
      start: m(1, 0, 3, -2.2), glass: m(-5.8, 0, 0, W),
      b1: m(-7.6, 1.7, -3), b2: m(-7.6, 1.6, 1.8), b3: m(-4, 1.7, -2.8), b4: m(-4, 1.8, 3),
      trail: m(400, 90, -60), kitchen: m(0.5, 0, 5.8, S), table: m(-1, 0, 9.5, N), side: m(3.2, 0, 8.5, W),
      phone: m(4.6, 1.25, 11.3), stove: m(-4, 1, 11.2), stage: m(0, 1.1, 8.2),
    },
  },
  // A bombed London street running along z, with the ACHTUNG office off its east side.
  london: {
    walk: [[-6, -34, 6, 22], [-16, -30, -6, -14], [6, 10, 8, 12.5], [8, 6, 16, 16]],
    block: [[-15.5, -29.5, -12, -26, 1.5], [-11, -22, -9.5, -20.5, 1.1], [3.6, -6, 5.6, -1.5, 1.5], [10, 7.5, 11.8, 8.4, 0.8], [12.4, 7.5, 13.3, 9.3, 0.8], [14.8, 12, 15.8, 15, 1.8], [-5.8, 14, -4.6, 17, 1.2]],
    marks: {
      start: m(1, 0, -8, -2.6), cordon: m(-4.5, 0, -15, 0.9),
      f1: m(-8, 0.5, -18), f2: m(-12.5, 0.6, -24.5), f3: m(-8.5, 0.4, -27),
      street: m(-1, 0, -10, S), p1: m(-5, 1, -3), p2: m(5.6, 0.8, 4), p3: m(-3.5, 1.5, 19, N),
      office: m(9.5, 0, 11.5, 2.4), desk2: m(14, 0, 8.6, W),
      desk: m(10.9, 0.9, 8), uke: m(9, 1, 6.3), memo: m(11.6, 0.95, 8.2), map: m(15.9, 1.7, 10.5),
      car: m(8.2, 1.5, 14.5), frag: m(10.3, 0.9, 8.1), far: m(-150, 0, -260),
    },
    arena: [-5, -28, 5, -14],
  },
  // Three rooms of the White Visitation along a corridor: map room, laboratory, séance parlour.
  visitation: {
    walk: [[-6, -5, 6, 5], [6, -1.2, 10, 1.2], [10, -5, 22, 5], [22, -1.2, 26, 1.2], [26, -4.5, 35, 4.5]],
    block: [[-1.5, -1, 1.5, 1, 0.9], [-5.8, -4.8, -3, -4, 2], [13, -4.8, 19, -3.9, 1], [20.6, 1.8, 21.8, 4.6, 1.8], [14.5, 0.5, 17, 1.5, 0.95], [29.6, -0.9, 31.4, 0.9, 0.8]],
    marks: {
      start: m(0, 0, 3.8, N), window: m(3, 0, -3.6, -0.6), grid: m(0, 0.95, 0),
      lab: m(11.5, 0, 0, E), bench: m(16, 0, -3, S),
      pinsA: m(10.2, 1.9, -3.6), pinsB: m(10.2, 1.3, -2.6), hitsA: m(12, 1.9, -4.9), hitsB: m(12.8, 1.3, -4.9), dates: m(13.8, 1.05, -4.2),
      book: m(15.7, 1.05, 1), tank: m(21, 1.3, 3.2), reel: m(18, 1.1, -4.3),
      parlour: m(27.6, 0, 0.4, E), medium: m(32.2, 0, 0, W), chair: m(30.5, 0, -1.7, S), seance: m(30.5, 1.1, 0),
    },
  },
  // Beach along the south (+z is the sea), casino terrace to the north, gardens leading east to the harbour gate.
  riviera: {
    walk: [[-16, 4, 16, 20], [-3, 0, 3, 4], [-12, -12, 12, 0], [12, -10, 40, -2], [34, -2, 40, 8]],
    block: [[-8, -8, -6, -6, 0.8], [3, -9, 6, -7, 0.9], [-11.8, -11.8, -7, -10.8, 1.1], [8, 8, 10, 10, 1.6], [16, -10, 18, -6.5, 2], [22, -5.5, 24, -2, 2], [28, -10, 30, -6.5, 2], [33, -6, 35, -4.5, 2], [-1, -5, 1, -4, 0.8]],
    marks: {
      start: m(-4, 0, 9, 0.3), shade: m(-6.5, 0, 11, 1.2), rocks: m(7, 0, 11.5, -1.2),
      octopus: m(0, 0, 19, N), sea: m(0, 0, 30), stage: m(-5, 1, 10.5),
      terrace: m(0, 0, -1, N), chess: m(0, 0, -5.8, S),
      c1: m(0.5, 0.9, -4.5), c2: m(-9, 1.2, -11), c3: m(4.5, 0.7, -7), c4: m(-7, 0.9, -7),
      bar: m(-6, 0, -10.5, 1.2), exit: m(37, 0, 6.5, S),
    },
    arena: [-12, 8, 12, 20],
    patrols: [[[14, -4], [20, -4], [20, -8]], [[26, -8.5], [26, -3.5]], [[31.5, -4], [31.5, -8.5], [37, -8.5]], [[36, -1], [38.5, 2]]],
  },
  // Zürich old town at night: lanes, a fountain square, a quay and bridge, a café.
  zurich: {
    walk: [[-3, 0, 3, 30], [-12, -14, 12, 0], [12, -9, 34, -4], [28, -30, 34, -9], [-20, -10, -12, -6], [-28, -13, -20, -3], [3, 14, 20, 18], [16, -4, 20, 14]],
    block: [[-1.5, -8.5, 1.5, -5.5, 1.3], [-25, -9, -23.5, -7.5, 0.8], [6, -13.5, 9, -11.5, 2.2], [-9, -3, -6.5, -1, 2.2], [22, -9, 23.5, -7.5, 2], [28, -20, 29.8, -18, 2.2], [-27.8, -12.8, -26.8, -6, 1.1]],
    marks: {
      start: m(0, 0, 27, N), w1: m(2.2, 0, 12, W), w2: m(3, 0, -7, -1.2), w3: m(18, 0, -6.5, W),
      cafe: m(-21.5, 0, -8, W), table: m(-25.8, 0, -8.2, E),
      drop: m(31, 0, -27, N), note: m(29.5, 1.1, -29.6), chalk: m(33.8, 1.5, -27.5), coin: m(32.5, 0.9, -29.6), flower: m(28.3, 1.2, -26),
    },
    patrols: [[[-4, -1.5], [5, -2.5]], [[-10, -11.5], [4, -11.5]], [[10, -2], [10, -10]], [[13.5, -8], [21, -8]], [[29, -11], [33, -16]], [[18, 0], [18, 12]]],
  },
  // Mittelwerk: entrance, a long gallery along -z, cross passages. The ride runs on beyond z = -60.
  tunnels: {
    walk: [[-5, -60, 5, 6], [-16, -22, -5, -15], [5, -34, 16, -27], [-16, -46, -5, -39]],
    block: [[-15.5, -21.5, -12, -19.5, 1.6], [12, -29, 15.5, -27.5, 1], [-15.5, -45.5, -13, -43, 1.2]],
    marks: {
      start: m(0, 0, 4, N), entry: m(2.5, 0, -1, -2.4), gallery: m(0, 0, -26, N), gallery2: m(3, 0, -29, -1.8),
      s1: m(-13.5, 1.2, -19.4), s2: m(15.9, 1.7, -31.5), s3: m(-14, 1.25, -43), arch: m(-4.5, 0, -40.5, 0.6),
      cart: m(0, 0, -58, N),
    },
  },
  // The rail-cart escape: one straight 60 m length of tunnel from z = 0 to z = -60 that tiles end to end.
  // The cart runs toward -z in three lanes. Keep x in [-4.5, 4.5] and y < 3.2 clear.
  ride: {
    walk: [[-5, -60, 5, 0]], block: [], fixed: true,
    marks: { cart: m(0, 0, -2, N) },
    ride: { tile: 60, length: 900, lanes: [-3, 0, 3] },
  },
  // In the balloon basket at the origin; the land lies far below.
  sky: {
    walk: [[-0.5, -0.5, 0.5, 0.5]], block: [], fixed: true,
    marks: { basket: m(0.35, 0, 0.3, N), pilot: m(-0.45, 0, -0.35, 2.2), v1: m(-900, -150, -1400), v2: m(500, -420, -500) },
    ground: -420,
  },
  // Säure's cellar bar, then a ruined Berlin street running north to a lime tree by a villa.
  berlin: {
    walk: [[-6, 0, 6, 9], [-1.2, -4, 1.2, 0], [-8, -50, 8, -4], [8, -30, 16, -22], [-14, -64, 14, -50]],
    block: [[-5.8, 1, -4.6, 7, 1.1], [4.6, 6.5, 5.8, 8.6, 1.3], [-0.8, 3.6, 0.8, 5, 0.8], [-8, -14, -2, -12.5, 2], [1, -24, 7, -22, 2.2], [-7, -36, -1, -34, 2], [2, -44, 8, -42.5, 2], [-1, -59, 1, -57, 4], [8, -62, 13, -58, 3]],
    marks: {
      cellar: m(2.5, 0, 7.5, -2.3), bar: m(-3.8, 0, 4, E), piano: m(3.9, 0, 7.5, -1.9),
      k1: m(-0.5, 0.85, 3.9), k2: m(0.5, 0.85, 4.7), k3: m(-4.9, 1.15, 2), k4: m(-4.9, 1.15, 6), k5: m(-2.5, 1.7, 8.9), k6: m(1.5, 1.7, 0.1),
      stage: m(0, 1.2, 4.3), street: m(0, 0, -6, N), tree: m(0, 0, -55.5, N), parcel: m(0, 0.2, -56.7),
    },
    arena: [-7, -50, 7, -6],
    patrols: [[[0, -10], [6, -17]], [[-6, -20], [-5, -29]], [[2, -31], [6, -38]], [[-6, -40], [-3, -48]]],
  },
  // Byron's world: a bulb factory hall whose sockets hang in the air.
  grid: {
    walk: [[-14, -14, 14, 14]], block: [], fixed: true,
    marks: { start: m(0, 0, 12, N), depot: m(0, 0, 12, N), stage: m(0, 4.5, 0) },
    sockets: [[-9, 3, 4], [-5, 5, -2], [-1, 2.5, 5], [3, 4.5, 0], [7, 3, 5], [10, 5.5, -3], [5, 6.5, -8], [-2, 6, -9], [-8, 6.5, -7], [-11, 4, -2], [0, 8, -3], [11, 3.5, 1]],
  },
  // Crossroads on the Lüneburg Heath.
  heath: {
    walk: [[-18, -18, 18, 18]],
    block: [[1.8, -2.2, 2.2, -1.8, 3], [-12, 6, -9, 9, 2.5], [10, 8, 12, 10, 1.5]],
    marks: {
      start: m(0, 0, 14, N), h1: m(2, 2.4, -2), h2: m(-13, 0.2, -8), h3: m(10, 0.6, 9),
      k1: m(-6, 1.6, -3), k2: m(6, 1.8, -6), k3: m(-4, 1.5, 6), k4: m(7, 1.7, 3), k5: m(-1, 2.2, -10), k6: m(1, 1.4, 10),
      bow: m(0, 160, -500),
    },
  },
  // The Orpheus Theatre. The audience sits facing -z.
  theatre: {
    walk: [[-1, -6, 1, 8]], block: [], fixed: true,
    marks: { seat: m(2.2, -0.45, 4, N), aisle: m(0, 0, -3, 0.4), screen: m(0, 5, -16), projector: m(0, 7, 16), stage: m(0, 5, -16) },
  },
};
export const SETS = Object.keys(LAYOUTS);
