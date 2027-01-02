// Walkable space, blockers and named marks for every set. The renderer builds
// its scenery around the same numbers. Marks are [x, z, yaw]; yaw 0 faces +z.
const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2; // N faces -z (into the set)

// areas: walkable [x0,z0,x1,z1]; blocks: solid [x0,z0,x1,z1] or [x,z,r]
const L = (o) => ({ blocks: [], ceil: 0, ...o, areas: o.areas || [o.area] });

export const LAYOUTS = {
  // ---------------------------------------------------------------- Chiba
  ninsei: L({ area: [-4.6, -62, 4.6, 14], street: true, crowd: 26,
    blocks: [[-3.9, -8, -2.9, -5.8], [2.9, -30, 3.9, -27.8], [-3.9, -44, -2.9, -41.8], [4.1, 2, 4.7, 3.2], [-4.7, -20, -4.1, -19]],
    marks: { start: [0, 10, N], chat: [3.6, 4.5, E], stall: [-2.4, -7, W], jarre: [3.6, -16, E], arcade: [-3.6, -26, W], shop: [3.6, -36, E],
      boutique: [-3.6, -36, W], shiga: [3.6, -48, E], deane: [-3.6, -54, W], namban: [3.6, -58, E], coffee: [-3.6, 0, W],
      mid: [0, -22, N], far: [0, -58, S], tail: [1.5, -40, N], a: [-1.5, -12, E], b: [1.8, -33, W], c: [-1, -46, S], d: [1, -2, W], bin: [-3.8, -14, W], vendor: [4.1, -37.2, -1.1] },
    path: [[0, -50], [-2, -40], [2, -32], [-3.4, -26]] }),
  chat: L({ area: [-6, -7, 6, 6], ceil: 3.2, crowd: 8, cam: 2.8,
    blocks: [[-6, -7, 6, -4.2], [-3.5, 0.5, 0.5], [3.5, -1, 0.5], [3.8, 3, 0.5], [-4, 3.6, 0.5], [-1, 2.6, 0.5]],
    marks: { start: [0.5, 5, N], bar: [-0.5, -3.6, N], keeper: [-0.5, -5.6, S], left: [0.6, -3.6, N], right: [-1.7, -3.6, N], keeper2: [3, -5.6, S], onbar: [3, -4.6, S],
      back: [-4.6, 3.6, E], back2: [-3.2, 3.6, W], door: [0.5, 5.2, N], door2: [1.5, 5, N], door3: [-0.5, 5, N], a: [2.6, -1, E], b: [4.4, 2.2, W], c: [-2.7, 0.5, W], d: [2, 1.5, W], e: [-4.5, -2.5, E] } }),
  jarre: L({ area: [-4, -5, 4, 5], ceil: 3, cam: 2.6,
    blocks: [[-4, -5, 4, -3.6], [-1.8, -0.5, 0.5], [1.8, 1.2, 0.5], [1.8, -1.8, 0.5], [-1.8, 2.6, 0.5]],
    marks: { start: [0, 4.3, N], seat: [-1.8, -1.35, S], seat2: [-1.8, 0.35, N], keeper: [0, -4.4, S], door: [0, 4.5, N], a: [0.3, -0.5, W], b: [2.8, 1.2, W], c: [0, -3, N], d: [-3.2, -2.8, E] } }),
  deane: L({ areas: [[-4, 1, 4, 8], [-1, -1, 1, 1.5], [-4.5, -9, 4.5, -0.5]], ceil: 3.6, cam: 2.8,
    blocks: [[-1.1, -6.6, 1.1, -5.5], [-3.9, 3, -2.6, 6], [1.2, 4, 2.4, 4.8], [-4.5, -9, -3.6, -2], [3.6, -9, 4.5, -2]],
    marks: { start: [0, 7.3, N], foyer: [0, 3, N], clock: [-2.2, 2.2, W], door: [0, 1.4, N], desk: [0, -7.2, S], guest: [0, -4.6, N], guest2: [0.9, -4.4, N - 0.6], a: [1.8, 2.5, W], b: [-1.8, 5.5, E], c: [2.5, -4, W], d: [-2.5, -3.5, E], modules: [3, 6.5, E] } }),
  arcade: L({ areas: [[-7, -12, 7, 8], [-1.3, -30, 1.3, -11.5], [-4.5, -29.5, -1, -26.5]], ceil: 4, crowd: 12,
    blocks: [[-5.2, -9, -4.2, 5], [4.2, -9, 5.2, 5], [-0.6, -6, 0.6, 2]],
    marks: { start: [0, 7.3, N], linda: [-3.6, -3, W], near: [-2.8, -2.4, W], sailor: [3.6, -5, E], hall: [0, -13, N], office: [1, -16, W], end: [0, -29, N],
      cell: [-3, -28, E], window: [-4.2, -28, W], a: [2.4, 3, E], b: [-2.4, 1, W], c: [2.5, -8, E], d: [-2.5, 4.5, W] } }),
  alley: L({ area: [-2.6, -30, 2.6, 10],
    blocks: [[1.4, -6, 2.6, -4], [-2.6, -18, -1.6, -16]],
    marks: { start: [0, 6, N], hide: [0.8, -5, W], window: [-2.2, -5, E], door: [2.2, -14, W], spot: [0.5, -14, W], far: [0, -28, S], a: [-1, -8, E], b: [1, 0, W], c: [-1.2, -22, E], d: [0, 2, N], e: [-1.2, -12, 2.4], f: [1.2, -11, -2.2], g: [-0.8, 3.5, 0.3], h: [0, -8.8, N] } }),
  coffin: L({ areas: [[-7, -7, 7, 7]], ceil: 9, cam: 3,
    blocks: [[0, 0, 1.3], [-7, -7, 7, -5.6], [-7, -7, -5.6, 7], [5.6, -7, 7, 7]],
    marks: { start: [0, 6.3, N], clerk: [0, -0.2, S], desk: [0, 2.2, N], ladder: [-4.8, -2, W], cell: [0, -4.8, N], inside: [0, -5.2, S], a: [3, 2, W], b: [-3, 3, E], c: [3.5, -3.5, N], d: [-3, -3.5, N] } }),
  capsule: L({ area: [-0.9, -2.2, 0.9, 2.2], ceil: 1.9, cam: 1.6, tight: true,
    marks: { start: [0, 1.6, N], far: [0, -1.6, S], mid: [0, 0, N], phone: [-0.7, 0.2, W], cooler: [0.6, -0.6, E], a: [0.3, -1, S], b: [-0.3, 0.8, N] } }),
  suite: L({ area: [-5, -4, 5, 4], ceil: 3, cam: 2.8,
    blocks: [[-4.6, -1.5, -2.3, 0.8], [1.5, 0.5, 2.7, 1.2], [2.6, 2.6, 4.6, 3.6], [4.3, -2.5, 5, -0.5]],
    marks: { start: [0, 3.5, N], window: [0, -3.3, N], window2: [1.6, -3.3, N], bed: [-1.8, -0.3, E], onbed: [-3.2, -0.3, E], table: [2.1, -0.2, S], sofa: [4.05, 3.05, N], sofa2: [3.15, 3.05, N],
      bar: [3.8, -1.5, E], door: [0, 3.6, N], screen: [-4.4, 2.6, W], a: [-0.5, 0.5, E], b: [1, -1.8, W], c: [-1.5, 2, E], d: [3.2, 0.2, W] } }),
  garden: L({ area: [-12, -16, 12, 12],
    blocks: [[-4, -4, 4, 1], [6, -8, 1.2], [-7, 5, 1], [7, 6, 1], [-8, -10, 1.3]],
    marks: { start: [0, 10, N], pond: [0, 2.2, N], pond2: [1.4, 2.4, N], rock: [-5.2, -1.5, E], gate: [0, -14.5, S], path: [5.5, -1, N], statue: [-6.3, -9, W], a: [-3, 5, E], b: [3, 6, W], c: [4, -11, S], d: [-2, -8, S], crab: [5, 1, W] } }),
  dome: L({ area: [-16, -16, 16, 16], round: 16, crowd: 30,
    blocks: [[0, 0, 4.5], [9, -9, 0.6], [-10, -6, 0.6], [-8, 9, 0.6], [10, 7, 0.6]],
    marks: { start: [0, 14.5, N], seats: [2, 7, N], seats2: [3.2, 6.8, N], ring: [0, 0.8, N], ring2: [0, -0.8, S], stalls: [0, -13.5, N], pillar: [-9.2, -6.8, E], dark: [-12, 2, E],
      a: [8, -4, W], b: [-6, -11, S], c: [11, 2, W], d: [-5, 8, E] },
    path: [[0, -12.5], [8, -11], [12.5, -3], [12, 5], [6, 11], [-3, 12], [-11, 6], [-12, -3], [-9.2, -7.5]] }),
  port: L({ area: [-10, -20, 10, 20],
    blocks: [[-9, -10, -6.5, -4], [-9, 4, -6.5, 10]],
    marks: { start: [-2, 16, N], fence: [8.5, 0, E], fence2: [8.5, 1.5, E], dock: [6, -16, E], a: [0, 5, N], b: [3, -6, E], c: [-4, -14, S], d: [-3, 10, E] } }),

  // ---------------------------------------------------------------- Sprawl
  loft: L({ area: [-7, -6, 7, 6], ceil: 4.5, cam: 3,
    blocks: [[-6, -4, -3.8, -1.8], [1, -5.6, 5.5, -4.6], [6, -2, 7, 2], [-1.5, 1, 0.5]],
    marks: { start: [-5.5, 4.5, E], door: [-6.3, 4.5, E], bed: [-3.2, -2.9, W], onbed: [-4.9, -2.9, E], desk: [3, -3.9, N], desk2: [4.6, -3.9, N], edge: [1.6, -4.2, S],
      center: [0.5, -1, S], phone: [5.5, 0, E], a: [2.5, 1.5, W], b: [-2.5, 1, E], c: [3, 3.5, N], d: [-1, -3.5, S], bags: [-3.3, -0.8, W], e: [-1.2, -0.8, 2.6] } }),
  sprawl: L({ area: [-7, -60, 7, 14], street: true, crowd: 22,
    blocks: [[0, -10, 2.6], [-6.8, -30, -5.6, -25], [5.6, 0, 6.8, 5], [5.6, -45, 6.8, -40]],
    marks: { start: [0, 11, N], fountain: [0, -6.6, N], fountain2: [1.3, -6.9, N], metro: [-6, -52, W], booth: [6, -22, E], booth7: [6, -34, E], ad: [-6, -18, W],
      dentist: [6, -52, E], mid: [0, -28, N], far: [0, -57, S], wall: [-6.2, -38, E], a: [-3, -14, E], b: [3, -20, W], c: [-2.5, -40, S], d: [3, 4, W] } }),
  finn: L({ areas: [[-1.4, 0, 1.4, 16], [-3.5, -7, 3.5, 0.5]], ceil: 3, cam: 2.6,
    blocks: [[-0.6, -4.1, 0.6, -2.9]],
    marks: { start: [0, 15, N], tunnel: [0, 8, N], blanket: [0, 1.2, N], host: [0, -4.8, S], seat: [-1.3, -3.5, E], seat2: [1.3, -3.5, W], scan: [-2.4, -1.2, E], a: [2.4, -1.2, W], b: [0, -1.8, N], c: [2.4, -5.8, W], d: [0.5, 11, N], e: [0.2, 5, S] } }),
  lobby: L({ area: [-14, -16, 14, 14], ceil: 12, crowd: 24,
    blocks: [[0, -8, 3.2], [-8, 2, -6, 3], [6, 2, 8, 3], [-9, -6, 0.8], [9, -6, 0.8], [-9, 8, 0.8], [9, 8, 0.8]],
    marks: { start: [0, 12.5, N], mirror: [-13, 0, W], desk: [0, -3.8, N], lift: [0, -15, N], lift2: [1.5, -14.5, S], planter: [-7, 3.8, N], exit: [0, 13.5, S],
      a: [5, -4, W], b: [-5, -10, E], c: [6, 8, W], d: [-4, 6, E], e: [10, -12, W] },
    path: [[0, -14], [6, -10], [5, 0], [-3, 6], [0, 13]] }),
  vaults: L({ areas: [[-1.8, -30, 1.8, 10], [-10, -46, 10, -29.5]], ceil: 3.2, cam: 2.8,
    blocks: [[-7, -43, -6.4, -33], [-3.5, -43, -2.9, -33], [2.9, -43, 3.5, -33], [6.4, -43, 7, -33], [-0.8, -45.5, 0.8, -44.5]],
    marks: { start: [0, 9, N], lift: [0, 9.5, N], hall: [0, -10, N], doors: [0, -28, N], vault: [0, -43.5, N], a: [0.8, -6, S], b: [-0.8, -14, S], c: [0.5, -22, S], d: [-4.9, -38, E], e: [5, -36, W] } }),
  train: L({ area: [-1.1, -9, 1.1, 9], ceil: 2.5, cam: 2,
    marks: { start: [0, 7, N], seat: [-0.8, 0, E], seat2: [0.8, 0.3, W], a: [0.6, -4, W], b: [-0.6, -5, E], c: [0.5, 4, W], d: [0, -8, S] } }),

  // ---------------------------------------------------------------- Istanbul
  bazaar: L({ area: [-5, -50, 5, 12], ceil: 9, street: true, crowd: 26,
    blocks: [[-5, -6, -3.8, -3], [3.8, -16, 5, -13], [-5, -26, -3.8, -23], [3.8, -36, 5, -33], [2.5, 4, 1.1]],
    marks: { start: [0, 10, N], horse: [0.8, 4, E], cafe: [-3.6, -40, W], cafe2: [-2.6, -41, W], exit: [0, -48, N], mid: [0, -20, N], a: [2.8, -14.5, E], b: [-2.8, -24.5, W], c: [2.8, -34.5, E], d: [-2.8, -4.5, W] } }),
  phones: L({ areas: [[-6, -2, 6, 10], [-1.5, -14, 1.5, -1.5]], ceil: 4, cam: 2.8,
    blocks: [[-3, 4, -1.5, 5.5], [3, 2, 6, 8]],
    marks: { start: [0, 9, N], chair: [-2.2, 3.4, N], chair2: [-2.2, 2.2, S], shop: [2.4, 5, E], shop2: [2.4, 3.4, E], phones: [-0.6, -8, W], vend: [0, -13.2, N], a: [0, 6, N], b: [-4, 0, E], c: [1, 0, S], d: [0, -4, N] } }),

  // ---------------------------------------------------------------- orbit
  zion: L({ area: [-9, -12, 9, 10], ceil: 6,
    blocks: [[-6, -6, -5.8, 0], [-2, 3, 2, 3.2], [5, -2, 5.2, 4], [0, -5, 0.5]],
    marks: { start: [0, 9, N], holo: [0, -3.2, N], holo2: [1.8, -5, W], holo3: [-1.8, -5, E], holo4: [0, -6.8, S], nest: [-7.5, -3, E], nest2: [7, 1, W], hatch: [0, -11, S],
      a: [3, 5, W], b: [-3.5, 5, E], c: [3, -9, S], d: [-3.5, -9, S], ring1: [-4, 1.5, W], ring2: [3.5, 1, E], ring3: [0, 0.5, N], e: [-7.2, -0.6, -2.6], f: [-7.6, 1.8, N] } }),
  founders: L({ area: [-6, -6, 6, 6], round: 6, ceil: 7, zeroG: true, cam: 3,
    marks: { start: [0, 4.5, N], f1: [-1.2, -2, S], f2: [1.2, -2, S], a: [1.5, 2, N], b: [-1.8, 2.5, N], c: [0, 1, N], d: [3, -1, W] } }),
  garvey: L({ area: [-1.0, -4, 1.0, 4], ceil: 2.6, zeroG: true, cam: 1.8, tight: true,
    marks: { start: [0, 3, N], pilot: [0, -3.2, N], web: [-0.4, 0.5, N], web2: [0.5, -1.5, N], deck: [0.6, -2.2, E], lock: [0, 3.6, S], a: [-0.5, -1.5, S], b: [0.4, 2, N], c: [0, -0.5, S], d: [-0.5, 1.5, E] } }),
  freeside: L({ area: [-7, -70, 7, 14], street: true, crowd: 26,
    blocks: [[-6.5, -12, -5.5, -10], [5.5, -30, 6.5, -28], [-6.5, -48, -5.5, -46], [0, -40, 1.5]],
    marks: { start: [0, 11, N], coffee: [-6, 4, W], furs: [6, -6, E], news: [-6, -20, W], bar: [6, -40, E], bar2: [-6, -34, W], stairs: [6, -58, E], hotel: [-6, -62, W],
      mid: [0, -26, N], far: [0, -66, S], bench: [-4.8, -11, W], lamp: [4.8, -29, E], a: [2, -10, W], b: [-2.5, -24, E], c: [2.5, -50, W], d: [-2, -2, E] } }),
  meadow: L({ areas: [[-14, -14, 14, 14], [-2, -40, 2, -13.5], [-10, -56, 10, -39.5]], crowd: 10,
    blocks: [[4, -2, 8, 6], [-7, -6, 0.8], [-6, 6, 0.8], [9, -9, 0.8], [-11, 0, 0.8], [2, -10, 0.8], [-5, -48, 0.8], [5, -50, 0.8]],
    marks: { start: [0, 12, N], table: [-5.6, -6, W], table2: [-7, -4.6, N], table3: [-8.4, -6, E], table4: [-7, -7.4, S], pool: [3, 2, E], pool2: [3, 3.4, E], rail: [-8, -13, N],
      bridge: [0, -16, N], span: [0, -24, N], across: [0, -44, N], tree: [-3.8, -48, N], end: [0, -54, N], a: [0, 4, N], b: [10, 10, W], c: [-10, 10, E], d: [6, -12, S] } }),
  resto: L({ areas: [[-8, -8, 8, 8], [-2, 7.5, 2, 14]], ceil: 6, crowd: 8,
    blocks: [[0, 0, 0.8], [-5, -2, 0.8], [5, -2, 0.8], [-5, 4, 0.8], [5, 4, 0.8], [-4, -8, 4, -5.5]],
    marks: { start: [0, 12, N], seat: [0, 1.4, N], seat2: [-1.4, 0, E], seat3: [1.4, 0, W], stage: [0, -6.5, S], deck: [0, 13, S], box: [6.5, -6.5, -0.6], a: [2.5, 5, N], b: [-2.5, -4, S], c: [3, -4, S], d: [-2.5, 6, E] } }),
  cells: L({ areas: [[-1.4, -24, 1.4, 6]], ceil: 2.8, cam: 2.4,
    marks: { start: [0, 5, N], desk: [0.9, 3, W], c35: [1.1, -8, E], c43: [-1.1, -20, W], in43: [-0.4, -21.5, S], a: [0, -18.5, N], b: [0, -12, N], c: [0, 0, N], d: [0, -23, S] } }),
  haniwa: L({ areas: [[-1.2, -6, 1.2, 10], [-4, -14, 4, -5.5]], ceil: 3, zeroG: true, cam: 2.6,
    blocks: [[-3, -11, -2, -10], [2, -9, 3, -8]],
    marks: { start: [0, 9, N], pilot: [0.6, -2, W], lounge: [0, -8, N], printer: [3.4, -12, E], hosaka: [-3.4, -12.5, W], bridge: [0, -13.4, N], a: [1.2, -12.8, N], b: [0, -4, N], c: [-1.5, -8, E], d: [0, 4, N] } }),

  // ---------------------------------------------------------------- Straylight
  stray: L({ areas: [[-2.2, -30, 2.2, 12], [-8, -46, 8, -29.5], [-2.2, -80, 2.2, -45.5], [2, -70, 8, -64], [-8, -20, -2, -14]], ceil: 4.5, cam: 3,
    blocks: [[0, -38, 2.2]],
    marks: { start: [0, 10, N], grate: [-1.6, 6, W], cases: [1.6, -6, E], console: [-1.6, -2, W], store: [-6.5, -17, W], store2: [-4.5, -16, W], hall: [0, -33, N], tree: [3.5, -38, W],
      door3: [-7.4, -40, W], fork: [0, -50, N], glass: [1.6, -58, E], crypt: [-1.6, -60, W], side: [6.5, -67, E], end: [0, -78, N], a: [0.8, -12, S], b: [-4, -34, E], c: [4, -43, W], d: [-0.8, -55, S], e: [0.5, -72, S], dock: [0.6, 6.5, S], dock2: [0.6, -4.5, S] },
    path: [[0, 8], [0, -30], [4, -38], [0, -46], [0, -76]] }),
  chamber: L({ area: [-6, -6, 6, 6], ceil: 4, cam: 3,
    blocks: [[-5.5, -5.5, -3, -2.5], [2.5, -3.5, 1], [5.2, -1, 6, 3], [-1, -6, 1.5, -5.2], [3.6, -2.2, 0.4]],
    marks: { start: [0, 5.3, N], throne: [2.5, -2.2, S], floor: [1.5, 0.2, N], bed: [-2.4, -3.5, W], quilt: [-3.8, -1.6, N], desk: [0.2, -4.5, N], a: [-1, 2, N], b: [4, 1, E], c: [-4, 2, E], d: [0, -2, S] } }),
  hangar: L({ area: [-12, -16, 12, 12], ceil: 14,
    blocks: [[-7, -6, 3], [6, -10, 2.5], [7, 4, 2.5]],
    marks: { start: [-9, 10, N], hide: [-10, 0, E], hide2: [-2, -2, N], ladder: [0, -15, N], a: [-3, -6, W], b: [3, -8, E], c: [0, 6, S], d: [10, -4, W], e: [-10, -12, E] } }),
  cave: L({ area: [-2.4, -50, 2.4, 8], ceil: 4, cam: 3,
    marks: { start: [0, 6, N], h1: [-1.4, -6, W], h2: [1.4, -6, E], h3: [0, -8, N], h4: [1.5, -20, E], h5: [-1.5, -32, W], plates: [1.6, 2, E], end: [0, -48, N], a: [0.8, -44, N], b: [-0.8, -26, N], c: [0, -14, N], d: [0, -38, N], e: [0.9, -41, -0.3] } }),
  pool: L({ area: [-16, -20, 16, 14], ceil: 6,
    blocks: [[-3, -8, 3, 2], [-10, -12, -7, -11.4], [7, -12, 10, -11.4], [-11, 0, -10.4, 4], [10.4, -2, 11, 2], [-8, -17, -5, -16.4], [6, -17, 9, -16.4], [12, 8, 14, 8.6], [-14, 8, -12, 8.6]],
    marks: { start: [0, 12.5, N], foot: [0, 7, N], board: [0, -9, S], chair: [4.5, -3, -0.9], chair2: [4.8, -1.2, -2.2], chair3: [-4.5, -4, E], near: [5.6, -1.9, -0.85], table: [5.5, -6, W], dark: [0, -18, S], dark2: [-12, -14, E],
      a: [6, 4, W], b: [-6, 4, E], c: [-6, -10, E], d: [8, -8, W], e: [13, -8, W], f: [-13, -4, E], bed: [-8, 8, E], bedside: [-6.2, 7.2, -1.2], g: [-1.6, 9.6, 0.5], h: [1.8, 10, -0.6], i: [0.4, 8.8, -0.1], j: [-2.6, 3.6, 0.6], k: [2.2, 3.4, -0.5], l: [3.8, 4.6, -1.0], m: [4.6, 5.8, -1.3] } }),
  stacks: L({ area: [-7, -9, 7, 8], ceil: 4.5, cam: 3,
    blocks: [[-5, -6, -4.6, 4], [-2.2, -6, -1.8, -1], [1.8, -6, 2.2, -1], [4.6, -6, 5, 4]],
    marks: { start: [0, 7, N], term: [0, -8, N], a: [1.2, -6.8, W], b: [-3.4, -2, W], c: [3.4, 2, E], d: [0, 2, N] } }),
  core: L({ area: [-3.5, -3.5, 3.5, 3.5], ceil: 5, zeroG: true, cam: 2.4,
    blocks: [[0, 0, 0.45]],
    marks: { start: [0, 3, N], head: [0, 1.2, N], behind: [0, -1.2, S], a: [1.8, -0.5, W], b: [2.3, 0.6, W], c: [-2, 0, E], d: [-1.6, 1.8, E] } }),

  // ---------------------------------------------------------------- the beach
  beach: L({ area: [-14, -150, 30, 20],
    blocks: [[16, -96, 22, -88]],
    marks: { start: [0, 12, N], surf: [-11, -20, W], surf2: [-11, -60, W], bunker: [14.5, -92, E], rocks: [24, -120, N], far: [0, -145, N], meet: [-10, -100, W], meet2: [-11.5, -101.5, E], meet3: [-10.5, -99, W],
      a: [4, -30, N], b: [6, -60, N], c: [10, -80, E], d: [-6, -90, W], e: [2, -125, S], out: [11.5, -94, -1.9] } }),
  bunker: L({ areas: [[-3.5, -3.5, 3.5, 3.5], [3, -1.5, 8, 2.5]], ceil: 2.6, cam: 2.2,
    blocks: [[-0.6, -3.5, 0.6, -2.8], [2, 1.5, 3.2, 3]],
    marks: { start: [0, 3, N], fire: [0, -2.1, N], nest: [-2.2, -1.5, E], nest2: [-1.4, -0.6, W], rations: [2.4, 0.9, S], store: [6.5, 0.5, E], door: [0, 3.1, S], a: [1.5, -1.5, W], b: [-2, 2, E] } }),
};

export function layout(id) { const l = LAYOUTS[id]; if (!l) throw new Error('no layout ' + id); return l; }

export function inside(l, x, z, r = 0) {
  if (l.round && Math.hypot(x, z) > l.round - r) return false;
  for (const a of l.areas) if (x >= a[0] + r && x <= a[2] - r && z >= a[1] + r && z <= a[3] - r) return true;
  // seams between areas
  if (r > 0) {
    const raw = (px, pz) => l.areas.some(a => px >= a[0] && px <= a[2] && pz >= a[1] && pz <= a[3]);
    return raw(x - r, z) && raw(x + r, z) && raw(x, z - r) && raw(x, z + r);
  }
  return false;
}
export function blocked(l, x, z, r) {
  for (const b of l.blocks) {
    if (b.length === 3) { if (Math.hypot(x - b[0], z - b[1]) < b[2] + r) return b; }
    else if (x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r) return b;
  }
  return null;
}
export const free = (l, x, z, r = 0.3) => inside(l, x, z, r) && !blocked(l, x, z, r);

// Slide along walls and around blockers.
export function moveBody(l, p, dx, dz, r = 0.3) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2)); dx /= n; dz /= n;
  for (let i = 0; i < n; i++) {
    if (free(l, p.x + dx, p.z + dz, r)) { p.x += dx; p.z += dz; continue; }
    if (!free(l, p.x, p.z, r)) { // started inside something: walk out freely
      if (inside(l, p.x + dx, p.z + dz, 0)) { p.x += dx; p.z += dz; } continue;
    }
    if (free(l, p.x + dx, p.z, r)) p.x += dx;
    else if (free(l, p.x, p.z + dz, r)) p.z += dz;
    else { // nudge around round blockers
      const b = blocked(l, p.x + dx, p.z + dz, r);
      if (b && b.length === 3) {
        let nx = p.x - b[0], nz = p.z - b[1]; const d = Math.hypot(nx, nz) || 1; nx /= d; nz /= d;
        let tx = -nz, tz = nx; if (tx * dx + tz * dz < 0) { tx = -tx; tz = -tz; }
        const s = Math.hypot(dx, dz); if (free(l, p.x + tx * s, p.z + tz * s, r)) { p.x += tx * s; p.z += tz * s; }
      }
    }
  }
}

// Coarse grid path for followers, chasers and the autopilot.
const grids = new Map();
function grid(l) {
  if (grids.has(l)) return grids.get(l);
  const x0 = Math.min(...l.areas.map(a => a[0])), z0 = Math.min(...l.areas.map(a => a[1])), x1 = Math.max(...l.areas.map(a => a[2])), z1 = Math.max(...l.areas.map(a => a[3]));
  const c = Math.max(0.4, Math.max(x1 - x0, z1 - z0) / 220), w = Math.ceil((x1 - x0) / c) + 1, h = Math.ceil((z1 - z0) / c) + 1, ok = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) ok[j * w + i] = free(l, x0 + i * c, z0 + j * c, 0.36) ? 1 : 0;
  const g = { x0, z0, c, w, h, ok }; grids.set(l, g); return g;
}
export function clearLine(l, ax, az, bx, bz, r = 0.33) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.3);
  for (let i = 1; i < n; i++) { const t = i / n; if (!free(l, ax + (bx - ax) * t, az + (bz - az) * t, r)) return false; }
  return true;
}
export function findPath(l, ax, az, bx, bz) {
  if (clearLine(l, ax, az, bx, bz)) return [[bx, bz]];
  const g = grid(l), cell = (x, z) => {
    let i = Math.max(0, Math.min(g.w - 1, Math.round((x - g.x0) / g.c))), j = Math.max(0, Math.min(g.h - 1, Math.round((z - g.z0) / g.c)));
    if (g.ok[j * g.w + i]) return j * g.w + i;
    for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < g.w && b < g.h && g.ok[b * g.w + a]) return b * g.w + a;
    }
    return j * g.w + i;
  };
  const s = cell(ax, az), t = cell(bx, bz), prev = new Int32Array(g.w * g.h).fill(-1), q = [s]; prev[s] = s;
  for (let k = 0; k < q.length; k++) {
    const u = q[k]; if (u === t) break; const i = u % g.w, j = (u / g.w) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= g.w || b >= g.h) continue; const v = b * g.w + a;
      if (prev[v] >= 0 || !g.ok[v]) continue; prev[v] = u; q.push(v);
    }
  }
  if (prev[t] < 0) return [[bx, bz]];
  const pts = []; for (let u = t; u !== s; u = prev[u]) pts.push([g.x0 + (u % g.w) * g.c, g.z0 + ((u / g.w) | 0) * g.c]);
  pts.reverse();
  const out = []; let cx = ax, cz = az, k = 0;
  while (k < pts.length) {
    let m = Math.min(pts.length - 1, k + 40); while (m > k && !clearLine(l, cx, cz, pts[m][0], pts[m][1])) m--;
    out.push(pts[m]); [cx, cz] = pts[m]; k = m + 1;
  }
  out.push([bx, bz]); return out;
}
