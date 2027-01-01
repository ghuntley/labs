// The archipelago: collision grid, rooms, gates and everything placed in it.
// Shared by the browser and the hub. x grows east, z grows south, 1 cell = 1 m.

export const W = 300, H = 264;
export const VOID = 0, FLOOR = 1, SOLID = 2, LOW = 3, GHOST = 4, RAIL = 5; // RAIL: open water nobody can cross

export const REGIONS = [
  { id: 'cradle', name: 'Cradle Vault', code: 'V-00', sub: 'SUBLEVEL NURSERY' },
  { id: 'court', name: 'The Lantern Court', code: 'C-01', sub: 'SEAT OF THE PHAROS' },
  { id: 'salt', name: 'Saltworks Relay', code: 'W-17', sub: 'WESTERN BREAKWATER' },
  { id: 'garden', name: 'The Tape Gardens', code: 'E-42', sub: 'ROYAL ARCHIVE' },
  { id: 'throne', name: 'The Still Throne', code: 'N-99', sub: 'CARRIER DEPTH' },
];
// floor materials, interpreted by the renderer
export const MAT = { plate: 0, tile: 1, grate: 2, concrete: 3, plank: 4, moss: 5, marble: 6, hazard: 7, dark: 8, carpet: 9 };

// footprint (w, d) in metres for props that block; [w, d, tall]
const SOLIDPROPS = {
  pillar: [2, 2, 1], container: [6, 2, 1], containerZ: [2, 6, 1], crateStack: [2, 2, 1], tank: [3, 3, 1],
  rack: [3, 1, 1], rackZ: [1, 3, 1], console: [2, 1, 0], planter: [3, 2, 0], statue: [2, 2, 1], bollard: [1, 1, 0],
  machine: [3, 2, 1], reelstack: [2, 2, 1], obelisk: [2, 2, 1], cradle: [2, 3, 0], generator: [3, 2, 1],
  tree: [1, 1, 1], bench: [3, 1, 0],
};

function build() {
  const cell = new Uint8Array(W * H), mat = new Uint8Array(W * H), reg = new Uint8Array(W * H);
  const gateAt = new Int16Array(W * H).fill(-1);
  const w = {
    W, H, cell, mat, reg, gateAt,
    rooms: [], props: [], lights: [], gates: [], encs: [], keys: [], caches: [], memories: [], pads: [],
    switches: [], crystals: [], crates: [], hints: [], npcs: [], marks: [], secrets: [], spawns: [], inlays: [], under: new Uint8Array(W * H),
    start: { x: 150, z: 246 },
  };
  let R = 0, laying = false;
  const idx = (x, z) => z * W + x;
  const inb = (x, z) => x >= 0 && z >= 0 && x < W && z < H;
  const put = (x, z, c, m) => {
    if (!inb(x, z)) return;
    const i = idx(x, z);
    cell[i] = c;
    if (m !== undefined) { mat[i] = m; reg[i] = R; }
    if (!laying) w.under[i] = 0;
  };
  const rect = (x, z, ww, hh, m = MAT.plate, c = FLOOR) => {
    for (let j = z; j < z + hh; j++) for (let i = x; i < x + ww; i++) put(i, j, c, c === VOID ? undefined : m);
    return { x, z, w: ww, h: hh, cx: x + ww / 2, cz: z + hh / 2 };
  };
  const paint = (x, z, ww, hh, m) => {
    for (let j = z; j < z + hh; j++) for (let i = x; i < x + ww; i++) if (inb(i, j) && cell[idx(i, j)] === FLOOR) { mat[idx(i, j)] = m; if (m !== MAT.carpet) w.under[idx(i, j)] = 0; }
  };
  const cut = (x, z, ww, hh) => rect(x, z, ww, hh, 0, VOID);
  // chamfered rectangle centred on cx, cz
  const oct = (cx, cz, ww, hh, ch, m) => {
    const x0 = Math.round(cx - ww / 2), z0 = Math.round(cz - hh / 2);
    for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) {
      const a = Math.min(i, ww - 1 - i), b = Math.min(j, hh - 1 - j);
      if (a + b >= ch) put(x0 + i, z0 + j, FLOOR, m);
    }
    return { x: x0, z: z0, w: ww, h: hh, cx, cz };
  };
  const disc = (cx, cz, r, m, c = FLOOR) => {
    // a disc laid wholly on existing floor is an inlay; the renderer draws its true circle
    if (c === FLOOR && cell[idx(Math.floor(cx), Math.floor(cz))] === FLOOR && cell[idx(Math.floor(cx + r - 1), Math.floor(cz))] === FLOOR) {
      const base = mat[idx(Math.floor(cx), Math.floor(cz))], prev = w.inlays.find(q => q.cx === cx && q.cz === cz);
      w.inlays.push({ cx, cz, r, m, reg: R, base: prev ? prev.base : base });
      for (let j = Math.floor(cz - r); j <= cz + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++)
        if (Math.hypot(i + 0.5 - cx, j + 0.5 - cz) <= r) w.under[idx(i, j)] = w.inlays.length;
    }
    laying = c === FLOOR && w.inlays.length > 0 && w.inlays[w.inlays.length - 1].cx === cx && w.inlays[w.inlays.length - 1].cz === cz && w.inlays[w.inlays.length - 1].r === r;
    for (let j = Math.floor(cz - r); j <= cz + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++)
      if (Math.hypot(i + 0.5 - cx, j + 0.5 - cz) <= r) put(i, j, c, c === VOID ? undefined : m);
    laying = false;
    return { x: cx - r, z: cz - r, w: r * 2, h: r * 2, cx, cz };
  };
  const room = (name, r, extra = {}) => { const o = { name, reg: R, ...r, ...extra }; w.rooms.push(o); return o; };
  // walls along the north edge (and optionally sides) of existing floor inside a box
  const wallN = (x, z, ww, hh, depth = 1) => {
    const add = [], edge = (i, j) => cell[idx(i, j)] === FLOOR && cell[idx(i, j - 1)] === VOID;
    for (let i = x; i < x + ww; i++) for (let j = z; j < z + hh; j++) {
      // straight runs only; stepped corners stay open to the sea
      if (edge(i, j) && ((edge(i - 1, j) && edge(i + 1, j)) || (edge(i + 1, j) && edge(i + 2, j)) || (edge(i - 1, j) && edge(i - 2, j)))) for (let d = 1; d <= depth; d++) if (cell[idx(i, j - d)] === VOID) add.push([i, j - d]);
    }
    for (const [i, j] of add) put(i, j, SOLID, MAT.dark);
  };
  const block = (x, z, ww, hh, c = SOLID) => { for (let j = z; j < z + hh; j++) for (let i = x; i < x + ww; i++) if (cell[idx(i, j)] === FLOOR) cell[idx(i, j)] = c; };
  const prop = (kind, x, z, o = {}) => {
    const f = SOLIDPROPS[kind];
    const p = { kind, x, z, reg: R, rot: 0, s: 1, ...o };
    if (f && !o.ghost) {
      const [fw, fd, tall] = f;
      const x0 = Math.round(x - fw / 2), z0 = Math.round(z - fd / 2);
      p.x = x0 + fw / 2; p.z = z0 + fd / 2; p.fw = fw; p.fd = fd;
      block(x0, z0, fw, fd, tall ? SOLID : LOW);
    }
    w.props.push(p);
    return p;
  };
  const light = (x, z, color, r = 9, i = 1, y = 3.5, o = {}) => w.lights.push({ x, z, y, color, r, i, reg: R, ...o });
  const lamp = (x, z, color, r = 10, i = 1) => { prop('lamp', x, z, { color }); light(x, z + 0.6, color, r, i, 4); };
  const gate = (kind, x, z, ww, hh, o = {}) => {
    const g = { id: w.gates.length, kind, x, z, w: ww, h: hh, cx: x + ww / 2, cz: z + hh / 2, reg: R, ...o };
    for (let j = z; j < z + hh; j++) for (let i = x; i < x + ww; i++) {
      if (kind === 'bridge') put(i, j, FLOOR, MAT.grate);
      gateAt[idx(i, j)] = g.id;
    }
    w.gates.push(g);
    return g;
  };
  const enc = (r, waves, o = {}) => {
    const e = { id: w.encs.length, reg: R, x: r.x, z: r.z, w: r.w, h: r.h, cx: r.cx, cz: r.cz, waves, gates: [], inset: 3, ...o };
    w.encs.push(e);
    return e;
  };
  const seal = (e, x, z, ww, hh) => { const g = gate('seal', x, z, ww, hh, { enc: e.id }); e.gates.push(g.id); return g; };
  const key = (x, z, o = {}) => w.keys.push({ id: w.keys.length, x, z, reg: R, ...o });
  const cache = (x, z, n = 1, o = {}) => w.caches.push({ id: w.caches.length, x, z, n, reg: R, ...o });
  const memory = (x, z) => w.memories.push({ id: w.memories.length, x, z, reg: R });
  const pad = (name, x, z) => { w.pads.push({ id: w.pads.length, name, x, z, reg: R }); light(x, z, [0.5, 0.85, 1], 7, 0.8, 2); };
  const sw = (x, z, g, o = {}) => w.switches.push({ id: w.switches.length, x, z, gate: g.id, reg: R, ...o });
  const crystal = (x, z) => w.crystals.push({ id: w.crystals.length, x, z, reg: R });
  const crate = (x, z, kit = false) => w.crates.push({ id: w.crates.length, x, z, kit, reg: R });
  const hint = (id, x, z, r = 6) => w.hints.push({ id, x, z, r });
  const mark = (text, x, z, o = {}) => w.marks.push({ text, x, z, reg: R, ...o });
  const ghost = (x, z, ww, hh) => { rect(x, z, ww, hh, MAT.grate, GHOST); w.secrets.push({ x, z, w: ww, h: hh, reg: R }); };
  const roam = (kind, x, z) => w.spawns.push({ id: w.spawns.length, kind, x, z, reg: R });

  const COLD = [0.62, 0.78, 1.0], WARM = [1.0, 0.72, 0.38], RED = [1.0, 0.16, 0.12], TEAL = [0.3, 0.9, 0.85],
    SODIUM = [1.0, 0.55, 0.2], GREEN = [0.55, 1.0, 0.5], WHITE = [0.95, 0.95, 0.9], ROSE = [1.0, 0.35, 0.5];

  // ================================================================ CRADLE VAULT
  R = 0;
  {
    room('vault', oct(150, 245, 16, 14, 3, MAT.tile));
    paint(149, 238, 2, 14, MAT.carpet);
    prop('cradle', 150, 249.5);
    w.start = { x: 150, z: 246 };
    for (const [x, z] of [[144, 243], [144, 248], [156, 243], [156, 248]]) prop('cradle', x, z, { empty: true, broken: x > 150 });
    light(150, 246, COLD, 10, 1.1);
    light(143, 240, RED, 6, 0.8, 2.5, { flicker: 1 });
    light(157, 250, TEAL, 6, 0.5, 2);
    mark('09', 153.5, 240.5, { size: 1.4 });
    hint('move', 150, 246, 5);
    memory(153, 250.5);
    rect(148, 230, 4, 9, MAT.grate);
    // gap room
    room('gap', rect(143, 222, 14, 8, MAT.plate));
    rect(143, 211, 14, 8, MAT.plate);
    paint(143, 222, 14, 1, MAT.hazard); paint(143, 218, 14, 1, MAT.hazard);
    hint('dash', 150, 225, 6);
    light(150, 226, WHITE, 9, 0.8); light(150, 214, COLD, 9, 0.8);
    mark('03', 146, 227, { size: 2 });
    // secret east of gap room
    ghost(157, 224, 7, 2);
    rect(164, 222, 6, 6, MAT.tile);
    cache(167, 225, 1);
    light(167, 225, WARM, 6, 0.7, 2);
    prop('console', 167, 222.5);
    rect(148, 205, 4, 6, MAT.grate);
    // training hall
    room('drill', oct(150, 197, 22, 16, 3, MAT.plate));
    paint(144, 192, 12, 10, MAT.dark);
    hint('slash', 150, 201, 6);
    w.dummies = [{ x: 146, z: 196 }, { x: 150, z: 194 }, { x: 154, z: 196 }];
    crate(142, 200); crate(143.2, 200.4); crate(158, 201, true); crate(158.5, 193);
    prop('rack', 144, 190.5); prop('rack', 156, 190.5);
    light(150, 197, WARM, 12, 1.0, 5);
    light(141, 196, RED, 6, 0.6, 2.5);
    mark('DRILL', 150, 202.5, { size: 1.4 });
    // pistol + switch bridge. The hall's north leads west then north.
    rect(148, 183, 4, 7, MAT.grate);
    room('armory', rect(140, 175, 20, 8, MAT.tile));
    w.armory = { x: 150, z: 179 };
    hint('shoot', 150, 179, 6);
    light(150, 179, TEAL, 10, 1.0);
    crystal(143, 179); crystal(157, 179);
    prop('console', 145, 175.5); prop('console', 155, 175.5);
    const br = gate('bridge', 148, 167, 4, 8, { bit: 0 });
    rect(160, 166, 3, 3, MAT.dark, LOW); // islet with the switch, across water
    sw(161.5, 167.5, br, { shoot: true });
    light(161.5, 167.5, RED, 5, 0.8, 2);
    // first arena
    const a1 = room('a1', oct(150, 158, 22, 18, 4, MAT.plate));
    paint(149, 150, 2, 16, MAT.dark);
    const e1 = enc(a1, [[['mite', -5, -3], ['mite', 5, -3]], [['mite', -6, -4], ['mite', 6, -4], ['mite', 0, -6]]], { reward: 1 });
    seal(e1, 148, 166, 4, 1);
    rect(148, 143, 4, 6, MAT.grate);
    seal(e1, 148, 149, 4, 1);
    light(150, 158, COLD, 13, 0.9, 5);
    light(141, 158, RED, 7, 0.7, 3); light(159, 158, RED, 7, 0.7, 3);
    prop('pillar', 143, 158); prop('pillar', 157, 158);
    wallN(138, 188, 24, 20, 1); wallN(138, 210, 24, 5, 1); wallN(138, 236, 24, 20, 1);
    wallN(160, 220, 12, 10, 1);
  }

  // ================================================================ LANTERN COURT
  R = 1;
  {
    const hub = room('court', oct(150, 130, 36, 28, 8, MAT.tile));
    disc(150, 130, 8, MAT.marble);
    paint(148, 138, 4, 6, MAT.carpet);
    paint(132, 129, 10, 2, MAT.carpet); paint(158, 129, 10, 2, MAT.carpet); paint(148, 116, 4, 6, MAT.carpet);
    w.hub = hub;
    w.pharos = { x: 150, z: 128 };
    block(148, 126, 4, 4, SOLID);
    light(150, 131, WARM, 15, 0.85, 6, { pharos: true });
    pad('Lantern Court', 150, 139);
    w.npcs.push({ id: 'keeper', x: 141, z: 124, reg: R });
    prop('machine', 140.5, 122, { keeper: true });
    light(141, 124, SODIUM, 8, 1.0, 3);
    w.forge = { x: 160, z: 124 };
    prop('console', 160, 122.5, { forge: true });
    light(160, 124, TEAL, 8, 1.0, 3);
    hint('court', 150, 138, 7);
    for (const [x, z] of [[136, 122], [164, 122], [137, 138], [163, 138]]) { prop('statue', x, z); }
    lamp(144, 119, WARM, 9, 0.8); lamp(156, 119, WARM, 9, 0.8);
    lamp(134, 126, COLD, 8, 0.7); lamp(166, 126, GREEN, 8, 0.7);
    prop('bench', 142, 135.5); prop('bench', 158, 135.5);
    prop('planter', 139.5, 141); prop('planter', 160.5, 141);
    mark('W-17', 136, 133, { size: 1.2 }); mark('E-42', 164, 133, { size: 1.2 });
    // a quiet overlook to the south-east with a memory
    rect(166, 137, 8, 2, MAT.plank);
    disc(178, 138, 4.5, MAT.moss);
    memory(178, 138);
    prop('tree', 180, 136, {});
    light(178, 138, ROSE, 7, 0.7, 3);
    wallN(130, 114, 40, 8, 1);
  }

  // ================================================================ SALTWORKS (west)
  R = 2;
  {
    rect(112, 128, 21, 4, MAT.grate);
    lamp(124, 128, COLD, 8, 0.6);
    // landing
    room('s1', oct(102, 130, 20, 18, 3, MAT.concrete));
    pad('Salt Landing', 106, 130);
    paint(92, 129, 20, 2, MAT.dark);
    prop('container', 99, 123); prop('crateStack', 108, 137); prop('bollard', 95.5, 137.5);
    mark('W-17', 101, 135, { size: 2.4 });
    lamp(110, 125, SODIUM, 10, 0.9);
    crate(94, 124); crate(95, 123.2, true);
    rect(84, 128, 9, 4, MAT.plank);
    // junction: the pump square, with roaming foes
    room('s2', oct(72, 130, 26, 24, 5, MAT.concrete));
    paint(60, 129, 24, 2, MAT.dark);
    prop('tank', 66.5, 124.5); prop('container', 77, 137); prop('generator', 77.5, 122);
    light(72, 130, COLD, 14, 0.75, 6); lamp(62, 134, SODIUM, 9, 0.9); lamp(82, 125, SODIUM, 9, 0.8);
    roam('mite', 70, 132); roam('mite', 73, 135); roam('warden', 68, 129);
    mark('PUMP 2', 72, 139.5, { size: 1.3 });

    // --- north branch: customs hall arena -> key 0
    rect(70, 108, 4, 11, MAT.grate);
    const s3 = room('s3', oct(72, 98, 26, 22, 4, MAT.plate));
    paint(64, 92, 16, 12, MAT.concrete);
    prop('containerZ', 65, 98); prop('containerZ', 79, 98);
    const e3 = enc(s3, [
      [['mite', -3, -6], ['mite', 3, -6], ['mite', 0, -8], ['eye', 0, -3]],
      [['warden', 0, -6], ['mite', -10, 0], ['mite', 10, 0], ['eye', 9, -7]],
      [['warden', -3, -5], ['warden', 3, 5], ['eye', -10, -6], ['mite', 10, 5], ['mite', 0, 8]],
    ], { reward: 1 });
    seal(e3, 70, 108, 4, 1);
    light(72, 98, WHITE, 14, 0.85, 6); light(61, 90, RED, 7, 0.8, 3); light(83, 106, SODIUM, 8, 0.8, 3);
    rect(70, 80, 4, 8, MAT.grate);
    seal(e3, 70, 87, 4, 1);
    room('k0', oct(72, 75, 12, 10, 3, MAT.tile));
    key(72, 75, { enc: e3.id });
    light(72, 75, TEAL, 9, 1.0, 3);
    prop('console', 68, 72.5); prop('rack', 76, 71.5);
    wallN(58, 68, 28, 44, 1);
    // secret off the customs hall to the east: dash over broken piers
    rect(85, 97, 3, 3, MAT.plank);
    rect(91, 96, 4, 4, MAT.plank);
    rect(98, 94, 4, 4, MAT.plank);
    oct(110, 95, 10, 10, 2, MAT.concrete);
    cache(110, 96, 2); memory(112, 93);
    prop('crateStack', 108, 92);
    light(110, 95, SODIUM, 9, 0.9, 3); light(93, 98, RED, 5, 0.6, 2); light(100, 96, RED, 5, 0.6, 2);

    // --- south branch: the breakwater run -> key 1
    rect(70, 142, 4, 8, MAT.grate);
    room('s4', rect(64, 150, 16, 10, MAT.concrete));
    roam('eye', 72, 156); roam('mite', 68, 155); roam('mite', 76, 155);
    lamp(66, 151, SODIUM, 10, 0.9);
    prop('bollard', 78.5, 158.5);
    crate(78, 152, true);
    // stepping stones westward, 3 m gaps
    const stones = [[57, 153, 4, 5], [50, 155, 4, 5], [43, 157, 4, 5]];
    for (const [x, z, a, b] of stones) { rect(x, z, a, b, MAT.concrete); light(x + 2, z + 2, RED, 5, 0.55, 2); }
    hint('dash2', 65, 155, 4);
    const s5 = room('s5', oct(30, 162, 20, 18, 4, MAT.plate));
    const e5 = enc(s5, [
      [['buoy', -1, -6], ['buoy', 4, -5], ['eye', -6, 3]],
      [['bulwark', -4, 0], ['mite', 5, -5], ['mite', 5, 5], ['buoy', -2, 6]],
      [['warden', 0, -5], ['eye', 6, 0], ['eye', -6, 2], ['buoy', 2, 6], ['mite', 0, 3]],
    ], { reward: 1, inset: 3 });
    light(30, 162, COLD, 12, 0.85, 6); light(24, 168, SODIUM, 8, 0.8, 3);
    prop('pillar', 26, 158); prop('pillar', 34, 166);
    rect(28, 171, 4, 6, MAT.grate);
    seal(e5, 28, 171, 4, 1);
    room('k1', oct(30, 182, 12, 10, 3, MAT.tile));
    key(30, 182, { enc: e5.id });
    light(30, 182, TEAL, 9, 1.0, 3);
    crystal(26, 183);
    // shortcut back east from k1 to the landing: a long causeway with a switch-raised bridge
    rect(36, 181, 30, 3, MAT.plank);
    const sc = gate('bridge', 66, 181, 10, 3, { bit: 1 });
    rect(62, 178, 4, 3, MAT.plank);
    sw(64, 179.5, sc, { shoot: false });
    rect(76, 181, 28, 3, MAT.plank);
    rect(101, 139, 3, 42, MAT.plank);
    for (let z = 146; z < 180; z += 11) light(102.5, z, SODIUM, 7, 0.6, 3);
    light(50, 182, COLD, 8, 0.6, 3); light(88, 182, COLD, 8, 0.6, 3);
    oct(102, 162, 10, 10, 3, MAT.concrete);
    prop('crateStack', 105, 160); crate(99, 164, true);
    roam('heron', 90, 182); roam('warden', 102, 162); roam('mite', 100, 160);
    // hidden islet south of the causeway
    ghost(48, 184, 2, 7);
    disc(49, 195, 4.5, MAT.concrete);
    cache(49, 195, 2);
    light(49, 195, WARM, 7, 0.8, 2.5);

    // --- west branch: crane yard -> key 2, and the boss gate to the north-west
    rect(50, 128, 10, 4, MAT.grate);
    const s6 = room('s6', rect(30, 118, 20, 22, MAT.concrete));
    cut(30, 118, 3, 3); cut(47, 137, 3, 3);
    paint(30, 134, 20, 1, MAT.hazard);
    prop('container', 36, 123); prop('container', 43, 136); prop('crateStack', 34, 131);
    const e6 = enc(s6, [
      [['lancer', -7, -8], ['mite', 0, 0], ['mite', -3, 4], ['warden', 4, -4]],
      [['bulwark', -5, 0], ['eye', 6, -8], ['eye', -6, 8], ['heron', 3, 3]],
      [['heron', -6, -3], ['heron', 6, 2], ['lancer', 7, -9], ['warden', 0, 2], ['buoy', -7, 8], ['mite', 2, -8]],
    ], { reward: 2 });
    seal(e6, 50, 128, 1, 4);
    light(40, 128, SODIUM, 14, 0.85, 7); light(33, 137, COLD, 8, 0.7, 3);
    mark('YARD 6', 41, 126, { size: 1.5 });
    rect(20, 127, 10, 4, MAT.grate);
    seal(e6, 29, 127, 1, 4);
    room('k2', oct(14, 129, 12, 12, 3, MAT.tile));
    key(14, 129, { enc: e6.id });
    light(14, 129, TEAL, 9, 1.0, 3);
    cache(11, 132, 1);
    wallN(28, 116, 24, 6, 1);

    // boss approach branches west off the north corridor
    rect(52, 112, 18, 3, MAT.grate);
    rect(52, 100, 3, 12, MAT.grate);
    room('s7', oct(46, 94, 16, 12, 3, MAT.plate));
    rect(52, 97, 3, 4, MAT.grate);
    pad('Harbour Gate', 48, 95);
    crystal(41, 97); crate(52, 91, true);
    light(46, 93, RED, 10, 0.7, 4);
    rect(44, 80, 4, 9, MAT.grate);
    gate('keys', 44, 86, 4, 1, { need: 2, region: 2 });
    // boss arena
    const b1 = room('b1', oct(38, 62, 40, 36, 9, MAT.concrete), { boss: true });
    rect(44, 79, 4, 2, MAT.grate);
    disc(38, 62, 11, MAT.plate); disc(38, 62, 9.5, MAT.dark);
    const eb1 = enc(b1, [[['harbour', 0, -6]]], { boss: 'harbour', inset: 6, reward: 3 });
    seal(eb1, 44, 80, 4, 1);
    for (const [x, z] of [[24, 50], [52, 50], [24, 74], [52, 74]]) { light(x, z, SODIUM, 13, 0.8, 7); }
    light(38, 62, COLD, 18, 0.7, 9);
    w.beacons = [{ x: 38, z: 40, reg: 2 }];
    // after the boss, a bridge home from the arena east side to k0
    rect(54, 72, 4, 3, MAT.grate);
    gate('bridge', 58, 72, 8, 3, { boss: 0 });
    rect(66, 72, 3, 3, MAT.tile);
  }

  // ================================================================ TAPE GARDENS (east)
  R = 3;
  {
    rect(167, 128, 21, 4, MAT.grate);
    lamp(176, 128, GREEN, 8, 0.6);
    room('g1', disc(198, 130, 11, MAT.moss));
    disc(198, 130, 5, MAT.tile);
    pad('Garden Lock', 194, 130);
    prop('tree', 202, 123); prop('tree', 204, 136); prop('planter', 196.5, 138);
    light(198, 130, GREEN, 13, 0.7, 6); lamp(192, 124, WARM, 9, 0.9);
    crate(205, 128); crate(203, 139, true);
    mark('E-42', 198, 133, { size: 1.6 });

    rect(208, 128, 10, 4, MAT.plank);
    // the reading room: central junction
    room('g2', oct(232, 130, 28, 26, 6, MAT.tile));
    disc(232, 130, 7, MAT.moss);
    prop('reelstack', 232, 130);
    for (const [x, z] of [[223, 122], [241, 122], [223, 138], [241, 138]]) prop('tree', x, z);
    light(232, 130, WARM, 15, 0.85, 6); light(222, 130, GREEN, 8, 0.6, 3); light(242, 130, GREEN, 8, 0.6, 3);
    roam('heron', 236, 126); roam('mite', 228, 134); roam('mite', 236, 135); roam('eye', 238, 131);

    // --- south branch: flooded stacks, dash maze -> key 3
    rect(230, 143, 4, 7, MAT.plank);
    rect(226, 150, 12, 7, MAT.moss);
    light(232, 153, WARM, 9, 0.8, 4);
    roam('lancer', 232, 154);
    crystal(228, 152);
    const isl = [[226, 160, 5, 5], [218, 162, 5, 5], [218, 170, 5, 5], [226, 172, 5, 5], [234, 170, 5, 5], [242, 172, 3, 5]];
    isl.forEach(([x, z, a, b], i) => { rect(x, z, a, b, i % 2 ? MAT.moss : MAT.tile); light(x + a / 2, z + b / 2, i % 2 ? GREEN : WARM, 6, 0.6, 2.5); });
    roam('mite', 229, 155);
    // side islet with cache, harder 3m diagonal-free hop south of isl2
    rect(218, 178, 4, 4, MAT.moss); rect(217, 185, 6, 6, MAT.tile);
    cache(220, 188, 2); light(220, 188, ROSE, 7, 0.8, 2.5);
    rect(247, 172, 3, 5, MAT.moss);
    const g3 = room('g3', disc(258, 176, 11, MAT.moss));
    disc(258, 176, 5, MAT.marble);
    const e7 = enc(g3, [
      [['heron', -3, -5], ['heron', 4, 4], ['buoy', 6, -3]],
      [['lancer', 7, -5], ['lancer', 6, 6], ['warden', 0, 0], ['buoy', -1, 7], ['buoy', -4, -6]],
      [['bulwark', 3, 0], ['heron', -6, -2], ['eye', 2, -8], ['eye', 3, 8], ['mite', -7, 3]],
    ], { reward: 1, inset: 4 });
    light(258, 176, GREEN, 13, 0.8, 6); light(252, 170, WARM, 8, 0.7, 3);
    prop('tree', 253, 181); prop('tree', 263, 171);
    rect(269, 174, 6, 4, MAT.plank);
    seal(e7, 269, 174, 1, 4);
    room('k3', disc(280, 176, 5.5, MAT.tile));
    key(280, 176, { enc: e7.id });
    light(280, 176, TEAL, 9, 1, 3);
    // shortcut north from k3 back toward the east side
    rect(279, 150, 3, 22, MAT.plank);
    const sc2 = gate('bridge', 279, 140, 3, 10, { bit: 2 });
    rect(282, 150, 3, 3, MAT.plank);
    sw(283.5, 151.5, sc2, {});
    light(280, 160, WARM, 7, 0.6, 3);

    // --- east branch: cold storage -> key 4
    rect(246, 128, 8, 4, MAT.grate);
    const g4 = room('g4', rect(254, 118, 30, 22, MAT.plate));
    for (const [x, z] of [[260, 123], [260, 135], [270, 123], [270, 135], [278, 129]]) prop(x === 278 ? 'rackZ' : 'rack', x, z + 0.5);
    paint(254, 128, 30, 3, MAT.dark);
    const e8 = enc(g4, [
      [['warden', 0, 0], ['eye', 10, -8], ['eye', 10, 8], ['mite', 4, -2], ['mite', 4, 3]],
      [['bulwark', 6, 0], ['bulwark', -4, 1], ['lancer', 12, -8], ['heron', -6, -8]],
      [['warden', -5, 0], ['warden', 5, 1], ['heron', 11, 8], ['lancer', -12, 8], ['buoy', 0, -8], ['buoy', 5, 8]],
    ], { reward: 2 });
    seal(e8, 253, 128, 1, 4);
    seal(e8, 279, 139, 3, 1);
    for (const x of [259, 269, 279]) light(x, 129, COLD, 10, 0.8, 5);
    light(256, 120, RED, 6, 0.8, 3, { flicker: 1 });
    mark('COLD 4', 266, 130, { size: 1.4 });
    rect(266, 110, 4, 8, MAT.grate);
    seal(e8, 266, 117, 4, 1);
    room('k4', oct(268, 105, 12, 10, 3, MAT.tile));
    key(268, 105, { enc: e8.id });
    light(268, 105, TEAL, 9, 1, 3);
    wallN(252, 98, 34, 24, 1);
    // secret behind cold storage east wall gap
    ghost(284, 132, 6, 2);
    rect(290, 129, 7, 8, MAT.moss);
    memory(293.5, 133); cache(293.5, 135.5, 1);
    light(293, 133, ROSE, 7, 0.8, 2.5);

    // --- north-west branch from g2: overgrown cloister -> key 5
    rect(222, 108, 4, 10, MAT.plank);
    rect(222, 117, 4, 2, MAT.plank);
    const g5 = room('g5', oct(212, 98, 28, 20, 6, MAT.moss));
    disc(212, 98, 4, 0, VOID);
    paint(198, 97, 28, 2, MAT.tile);
    const e9 = enc(g5, [
      [['eye', -9, -4], ['eye', 9, 4], ['mite', 0, -7], ['mite', -2, 7], ['mite', 10, -1]],
      [['heron', -8, 0], ['warden', 8, 0], ['lancer', 0, -7], ['buoy', 6, 6]],
      [['bulwark', 7, -2], ['eye', -10, 3], ['lancer', -6, -7], ['mite', 3, 7], ['mite', 5, 7], ['heron', 0, -7]],
    ], { reward: 1 });
    seal(e9, 222, 108, 4, 1);
    light(212, 98, TEAL, 10, 0.7, 2); light(203, 92, WARM, 10, 0.8, 5); light(221, 104, WARM, 10, 0.8, 5);
    prop('statue', 204, 103); prop('statue', 219, 92);
    rect(192, 96, 6, 4, MAT.plank);
    seal(e9, 197, 96, 1, 4);
    room('k5', disc(188, 98, 5, MAT.tile));
    key(188, 98, { enc: e9.id });
    light(188, 98, TEAL, 9, 1, 3);
    // loop back down to the garden lock, opened from the key side
    rect(186, 102, 3, 8, MAT.plank);
    const sc3 = gate('bridge', 186, 110, 3, 9, { bit: 3 });
    rect(189, 106, 3, 3, MAT.plank);
    sw(190.5, 107.5, sc3, {});
    rect(186, 119, 3, 10, MAT.plank);

    // --- boss approach north from g2
    rect(236, 100, 4, 18, MAT.grate);
    room('g6', oct(240, 94, 16, 12, 3, MAT.tile));
    pad('Archive Gate', 240, 95);
    crystal(245, 97); crate(234, 92, true);
    light(240, 93, RED, 10, 0.7, 4);
    rect(238, 80, 4, 9, MAT.grate);
    gate('keys', 238, 86, 4, 1, { need: 2, region: 3 });
    const b2 = room('b2', disc(240, 62, 19, MAT.marble), { boss: true });
    rect(238, 79, 4, 2, MAT.grate);
    disc(240, 62, 13, MAT.dark); disc(240, 62, 5, MAT.moss);
    const eb2 = enc(b2, [[['reel', 0, -6]]], { boss: 'reel', inset: 7, reward: 3 });
    seal(eb2, 238, 81, 4, 1);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; light(240 + Math.cos(a) * 14, 62 + Math.sin(a) * 14, i % 2 ? GREEN : WARM, 12, 0.75, 6); }
    light(240, 62, ROSE, 14, 0.6, 8);
    w.beacons.push({ x: 240, z: 39, reg: 3 });
    // hidden grove south of the garden lock
    ghost(200, 141, 2, 8);
    disc(201, 153, 4.5, MAT.moss);
    cache(201, 153, 1); memory(199.5, 151.5);
    prop('tree', 203, 155);
    light(201, 153, WARM, 7, 0.8, 2.5);
  }

  // ================================================================ STILL THRONE (north)
  R = 4;
  {
    rect(148, 100, 4, 17, MAT.marble);
    paint(149, 100, 2, 17, MAT.carpet);
    gate('throne', 148, 112, 4, 1, {});
    light(150, 113, RED, 8, 0.9, 3);
    room('t1', oct(150, 94, 20, 12, 4, MAT.marble));
    paint(149, 88, 2, 12, MAT.carpet);
    pad('Processional', 150, 95);
    prop('obelisk', 143, 92); prop('obelisk', 157, 92);
    crystal(144, 97); crate(156, 97, true);
    // side chapel with the last memories
    rect(158, 96, 6, 3, MAT.dark);
    disc(167, 99, 4.5, MAT.dark);
    memory(167, 99);
    light(167, 99, ROSE, 8, 0.9, 3);
    ghost(136, 94, 4, 2);
    disc(132, 95, 4.5, MAT.dark);
    cache(132, 95, 3);
    light(132, 95, RED, 8, 0.9, 3);
    rect(148, 82, 4, 6, MAT.marble);
    const t2 = room('t2', oct(150, 72, 26, 20, 6, MAT.dark));
    paint(149, 62, 2, 20, MAT.carpet);
    const e10 = enc(t2, [
      [['warden', -6, -4], ['warden', 6, -4], ['lancer', 0, -7], ['mite', -8, 3], ['mite', 8, 3]],
      [['bulwark', 0, -5], ['heron', -7, 0], ['heron', 7, 0], ['eye', -5, -7], ['eye', 5, -7]],
      [['bulwark', -5, -3], ['warden', 5, -3], ['lancer', -9, -5], ['lancer', 9, -5], ['buoy', 0, 5], ['buoy', 0, -7]],
    ], { reward: 2 });
    seal(e10, 148, 82, 4, 1);
    prop('obelisk', 142, 66); prop('obelisk', 158, 66); prop('obelisk', 142, 78); prop('obelisk', 158, 78);
    light(150, 72, RED, 15, 0.8, 7); light(140, 72, WHITE, 8, 0.5, 4); light(160, 72, WHITE, 8, 0.5, 4);
    rect(148, 52, 4, 10, MAT.marble);
    paint(149, 52, 2, 10, MAT.carpet);
    seal(e10, 148, 61, 4, 1);
    rect(144, 53, 12, 6, MAT.marble);
    paint(149, 53, 2, 6, MAT.carpet);
    pad('Antechamber', 150, 56);
    crystal(145.5, 56); crate(154.5, 55, true); crate(154.5, 57.5, true);
    rect(148, 46, 4, 7, MAT.marble);
    const b3 = room('b3', disc(150, 28, 20, MAT.dark), { boss: true });
    disc(150, 28, 13, MAT.marble); disc(150, 28, 12, MAT.dark);
    paint(149, 8, 2, 40, MAT.carpet);
    const eb3 = enc(b3, [[['queen', 0, -8]]], { boss: 'queen', inset: 8, reward: 0 });
    seal(eb3, 148, 48, 4, 1);
    light(150, 28, [1, 0.8, 0.8], 20, 0.75, 10);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.39; light(150 + Math.cos(a) * 17, 28 + Math.sin(a) * 17, RED, 10, 0.9, 4); }
    w.beacons.push({ x: 150, z: 5, reg: 4 });
  }
  // Flank every gate with unseen rails so nobody dashes around its end.
  for (const g of w.gates) {
    const alongX = g.kind === 'bridge' ? g.w > g.h : g.w < g.h; // direction of travel
    const ext = g.kind === 'bridge' ? 3 : 7;
    const mark = (i, j) => { if (inb(i, j) && cell[idx(i, j)] === VOID) cell[idx(i, j)] = RAIL; };
    if (alongX) { for (let i = g.x; i < g.x + g.w; i++) for (let d = 1; d <= ext; d++) { mark(i, g.z - d); mark(i, g.z + g.h - 1 + d); } }
    else { for (let j = g.z; j < g.z + g.h; j++) for (let d = 1; d <= ext; d++) { mark(g.x - d, j); mark(g.x + g.w - 1 + d, j); } }
  }
  return w;
}

export const world = build();

// ---------------------------------------------------------------- queries
// `open` is a per-gate array: truthy when the gate lets bodies through.
export function cellAt(x, z) {
  const i = Math.floor(x), j = Math.floor(z);
  return i < 0 || j < 0 || i >= W || j >= H ? VOID : world.cell[j * W + i];
}
export function regionAt(x, z) {
  const i = Math.min(W - 1, Math.max(0, Math.floor(x))), j = Math.min(H - 1, Math.max(0, Math.floor(z)));
  return world.reg[j * W + i];
}
// 0 free floor, 1 void (dashable), 2 blocked
export function solidAt(i, j, open) {
  if (i < 0 || j < 0 || i >= W || j >= H) return 1;
  const k = j * W + i, g = world.gateAt[k];
  if (g >= 0 && !open[g]) return 2;
  const c = world.cell[k];
  return c === FLOOR || c === GHOST ? 0 : c === VOID ? 1 : 2;
}
export const walkable = (x, z, open) => solidAt(Math.floor(x), Math.floor(z), open) === 0;

// Does a shot stop here?
export function shotBlocked(x, z, open) {
  const i = Math.floor(x), j = Math.floor(z);
  if (i < 0 || j < 0 || i >= W || j >= H) return false;
  const k = j * W + i, g = world.gateAt[k];
  if (g >= 0 && !open[g] && world.gates[g].kind !== 'bridge') return true;
  return world.cell[k] === SOLID;
}
export function lineClear(ax, az, bx, bz, open) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.5);
  for (let s = 1; s < n; s++) { const t = s / n; if (shotBlocked(ax + (bx - ax) * t, az + (bz - az) * t, open)) return false; }
  return true;
}
export function pathClear(ax, az, bx, bz, open, r = 0.3) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.4);
  const nx = d ? (-(bz - az) / d) * r : 0, nz = d ? ((bx - ax) / d) * r : 0;
  for (let s = 1; s <= n; s++) {
    const t = s / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    if (!walkable(x, z, open) || !walkable(x + nx, z + nz, open) || !walkable(x - nx, z - nz, open)) return false;
  }
  return true;
}

// Push a circle out of blocked cells. mode 0: walking (void blocks). mode 1: dashing (void free).
export function collide(p, r, open, air = false) {
  let hit = false;
  for (let it = 0; it < 2; it++) {
    const i0 = Math.floor(p.x - r), i1 = Math.floor(p.x + r), j0 = Math.floor(p.z - r), j1 = Math.floor(p.z + r);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const s = solidAt(i, j, open);
      if (s === 0 || (air && s === 1)) continue;
      const cx = p.x < i ? i : p.x > i + 1 ? i + 1 : p.x, cz = p.z < j ? j : p.z > j + 1 ? j + 1 : p.z;
      let dx = p.x - cx, dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      hit = true;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2), push = r - d;
        p.x += (dx / d) * push; p.z += (dz / d) * push;
      } else {
        // centre inside the cell: leave by the nearest open side
        const opts = [[p.x - i, -1, 0], [i + 1 - p.x, 1, 0], [p.z - j, 0, -1], [j + 1 - p.z, 0, 1]].sort((a, b) => a[0] - b[0]);
        for (const [d, ox, oz] of opts) {
          const n = solidAt(i + ox, j + oz, open);
          if (n === 0 || (air && n === 1)) { p.x += ox * (d + r); p.z += oz * (d + r); break; }
        }
      }
    }
  }
  return hit;
}
// Move in substeps so fast bodies never tunnel.
export function moveBody(p, dx, dz, r, open, air = false) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
  let hit = false;
  for (let s = 0; s < n; s++) { p.x += dx / n; p.z += dz / n; if (collide(p, r, open, air)) hit = true; }
  return hit;
}

// Nearest walkable point to (x, z) within maxR.
export function nearestFloor(x, z, open, maxR = 6, margin = 0.4) {
  if (walkable(x, z, open) && fits(x, z, open, margin)) return { x, z };
  for (let r = 0.25; r <= maxR; r += 0.25) {
    const n = Math.max(8, Math.ceil(r * 10));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (fits(px, pz, open, margin)) return { x: px, z: pz };
    }
  }
  return null;
}
export function fits(x, z, open, m = 0.4) {
  return walkable(x, z, open) && walkable(x - m, z - m, open) && walkable(x + m, z - m, open) && walkable(x - m, z + m, open) && walkable(x + m, z + m, open);
}

// Gate openness from shared progress.
export function keysIn(mask, region) {
  let n = 0;
  for (const k of world.keys) if (k.reg === region && mask & (1 << k.id)) n++;
  return n;
}
export function gateOpen(g, prog, active) {
  switch (g.kind) {
    case 'seal': return !(active && active.has(g.enc));
    case 'bridge': return g.boss !== undefined ? !!(prog.bosses & (1 << g.boss)) : !!(prog.sw & (1 << g.bit));
    case 'keys': return keysIn(prog.keys, g.region) >= g.need;
    case 'throne': return (prog.bosses & 3) === 3;
  }
  return true;
}
export function computeOpen(prog, active, out = new Uint8Array(world.gates.length)) {
  for (const g of world.gates) out[g.id] = gateOpen(g, prog, active) ? 1 : 0;
  return out;
}

// Coarse flow field toward a target, for enemies and the autopilot. Bounded Dijkstra on the grid.
export function flowField(tx, tz, open, radius = 40, allowDash = 0) {
  const N = W * H, dist = new Float32Array(N).fill(Infinity);
  const ti = Math.floor(tx), tj = Math.floor(tz);
  if (ti < 0 || tj < 0 || ti >= W || tj >= H) return dist;
  // bucketed BFS (Dial) with integer costs
  const buckets = [[tj * W + ti]];
  dist[tj * W + ti] = 0;
  const i0 = Math.max(0, ti - radius), i1 = Math.min(W - 1, ti + radius), j0 = Math.max(0, tj - radius), j1 = Math.min(H - 1, tj + radius);
  const D = [[1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 3], [1, -1, 3], [-1, 1, 3], [-1, -1, 3]];
  for (let c = 0; c < buckets.length; c++) {
    const b = buckets[c];
    if (!b) continue;
    for (let q = 0; q < b.length; q++) {
      const k = b[q];
      if (dist[k] !== c) continue;
      const i = k % W, j = (k / W) | 0;
      for (let d = 0; d < 8; d++) {
        const [ox, oz, cost] = D[d], ni = i + ox, nj = j + oz;
        if (ni < i0 || ni > i1 || nj < j0 || nj > j1) continue;
        const s = solidAt(ni, nj, open);
        if (s === 0) {
          if (d >= 4 && (solidAt(i + ox, j, open) || solidAt(i, j + oz, open))) continue;
          const nk = nj * W + ni, nc = c + cost;
          if (nc < dist[nk]) { dist[nk] = nc; (buckets[nc] ||= []).push(nk); }
        } else if (s === 1 && allowDash && d < 4) {
          for (let g = 2; g <= allowDash + 1; g++) {
            const fi = i + ox * g, fj = j + oz * g;
            if (fi < i0 || fi > i1 || fj < j0 || fj > j1) break;
            const f = solidAt(fi, fj, open);
            if (f === 2) break;
            if (f === 0) {
              const nk = fj * W + fi, nc = c + cost * g + 4;
              if (nc < dist[nk]) { dist[nk] = nc; (buckets[nc] ||= []).push(nk); }
              break;
            }
          }
        }
      }
    }
  }
  return dist;
}
