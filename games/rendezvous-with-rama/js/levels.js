// Pure layout of every walkable set: where it sits in Rama, ground height, colliders, props and anchors.
// Local frame: y up, -z toward the south (or forward in rooms).
import { W, TAU, frame, toXYZ, domeZ, clamp, smooth } from './world.js';
import { rng } from './util.js';
import { clearance, beside, ways, works } from './layout.js';

export const NY_FLOOR = W.seaR - 15;
const town = id => W.towns.find(t => t.id === id);

// ---------------------------------------------------------------- shared layouts
export function newYorkLayout() {
  const R = rng(77), out = [], sector = [{ k: 'ny1', r: 0, t: 0, s: 2.2, ry: 0 }];
  const kinds = ['ny1', 'ny2', 'ny3', 'ny4', 'ny5', 'ny6', 'ny7', 'ny8'];
  for (let ring = 1; ring <= 6; ring++) {
    const r = ring * 210, n = Math.max(1, Math.round(r * 2.094 / 150));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n * TAU / 3;
      let k = kinds[1 + Math.floor(R() * 7)]; if ((ring === 2 || ring === 4) && i === 0) k = 'ny1';
      sector.push({ k, r: r + R.range(-20, 20), t, s: R.range(0.9, 1.5) * (1.5 - ring * 0.1), ry: R() * TAU });
    }
  }
  for (let c = -1; c <= 1; c++) for (let s = 0; s < 3; s++) for (const it of sector) {
    if (it.r === 0 && s) continue;
    const t = it.t + s * TAU / 3;
    out.push({ k: it.k, x: c * 3200 + Math.cos(t) * it.r, z: Math.sin(t) * it.r, s: it.s, ry: (it.ry || 0) - t, c, ring: Math.round(it.r / 210) });
  }
  return out;
}
export const FOOT = { ny1: 45, ny2: 60, ny3: 30, ny4: 38, ny5: 45, ny6: 20, ny7: 40, ny8: 26, silo: 16, pump: 16, block1: 0 };

// Southern chequerboard used on foot. Cells are compressed to 48 m so the walk is playable.
export const CELL = 48;
export const SOUTH_CELLS = {
  // key "i,j": i along x, j along -z (toward the sea is +j)
  '0,0': 'flat', '1,0': 'quartz', '-1,0': 'pipes', '1,1': 'wire', '-1,1': 'tiles', '0,1': 'grey', '1,2': 'sponge', '-1,2': 'furrows', '0,2': 'swirl',
  '2,0': 'black', '2,1': 'cage', '-2,1': 'swirl', '-2,0': 'tiles', '2,2': 'pipes', '-2,2': 'quartz', '0,3': 'grey', '1,3': 'tiles', '-1,3': 'wire',
  '0,-1': 'swirl', '1,-1': 'furrows', '-1,-1': 'grey', '2,-1': 'wire', '-2,-1': 'sponge', '-2,3': 'cage', '2,3': 'black',
};
export const cellAt = (x, z) => SOUTH_CELLS[`${Math.round(x / CELL)},${Math.round(-z / CELL)}`] || 'flat';
export const cellC = (i, j) => [i * CELL, -j * CELL];

// ---------------------------------------------------------------- builders
function level(o) {
  const L = { props: [], cols: [], anchors: {}, spots: [], ground: () => 0, surface: () => 'hard', bounds: { x0: -60, x1: 60, z0: -60, z1: 60 }, spawn: [0, 0, 0], yaw: 0, g: 5.5, ...o };
  L.add = (k, x, z, ry = 0, extra = {}) => { const p = { k, x, z, ry, y: extra.y ?? L.ground(x, z), ...extra }; L.props.push(p); if (extra.r) L.cols.push({ x, z, r: extra.r }); if (extra.b) L.cols.push({ x, z, hw: extra.b[0], hd: extra.b[1], ry }); return p; };
  L.at = (id, x, y, z, o2 = {}) => { L.anchors[id] = { x, y, z, ...o2 }; };
  return L;
}
const curveY = (r, x) => r - Math.sqrt(Math.max(0, r * r - x * x));

function camp(o) {
  const L = level({ id: 'camp', F: frame(0, W.R, W.footZ + 60), bounds: { x0: -70, x1: 70, z0: -90, z1: 45 }, spawn: [0, 0, 22], outfit: 'field' });
  const has = p => (o.props || []).includes(p);
  L.at('wave', 0, 1.5, 34, { look: [0, 3000, 4000] }); L.at('stage', -14, 1.2, 30); L.at('listen', 22, 1.2, -20);
  L.spots = [[4, 26], [-4, 24], [6, 10], [-8, 6]];
  if (has('camp')) {
    L.spawn = [0, 0, 8]; L.yaw = 0;
    L.add('tent', -14, -6, 0.5, { b: [1.9, 2.6] }); L.add('tent', -16, 8, 1.4, { b: [1.9, 2.6] }); L.add('tent', 15, -12, -0.6, { b: [1.9, 2.6] });
    L.add('console', 0, -10, 0, { b: [0.9, 0.5] }); L.add('table', 6, -2, 0.3, { b: [0.9, 0.45] }); L.add('table', -6, -1, -0.4, { b: [0.9, 0.45] });
    for (const [x, z, r] of [[6.5, -0.8, 0.3], [5.2, -3.2, 3.4], [-5.5, 0.2, -0.4], [-7, -2.3, 2.7], [2, 3, 2.5]]) L.add('chair', x, z, r);
    for (let i = 0; i < 4; i++) L.add('cot', 9 + i * 1.6, 8 + (i % 2) * 0.3, 0.1 * i);
    L.add('generator', -4, -18, 0.2, { b: [0.8, 0.5] }); L.add('san', 20, 4, -1.5, { b: [0.6, 0.6] }); L.add('tank', 18, -2, 0, { r: 0.7 }); L.add('tank', 19.5, -3.5, 0, { r: 0.7 });
    for (const [x, z] of [[-9, -12], [10, -6], [-10, 12], [12, 14]]) L.add('mast', x, z, Math.atan2(-x, -z), { r: 0.4, lamp: 1 });
    for (const [x, z, r] of [[-22, -20, 0.3], [-20.5, -21, 1], [26, -22, 2], [3, -30, 0.7]]) L.add('crate', x, z, r, { r: 0.7 });
    for (const [x, z] of [[-3, -12], [-3.8, -12.5], [8, -4]]) L.add('case', x, z, x);
    for (const [x, z] of [[-24, 0], [28, 12], [-12, 26]]) L.add('barrel', x, z, 0, { r: 0.35 });
    L.add('sled', 30, -40, 0.8, { b: [0.9, 1.6] }); L.add('scope', -2, 16, 3, { r: 0.4 });
    L.at('stores', -21, 0.8, -20); L.at('power', -4, 1, -18); L.at('litter', 28, 0.8, 12); L.at('sled', 30, 1, -40); L.at('paris2', 6, 1, -2);
    L.at('bunk', 10.6, 0.6, 8); L.at('comms', 0, 1.3, -10); L.at('burn', 20, 1.2, 4);
    L.at('swarm', -30, 1.5, -40, { reach: 8 }); L.at('climb', 10, 2, 40, { reach: 6 });
    L.spots = [[3, -6], [-4, -5], [4, 4], [-9, 3]];
    L.seat = [1.5, 0, 1]; // where the crew watches the news
    if (has('can')) { L.add('can', 24, -48, 0, { glow: 1 }); L.at('can', 24, 0.2, -48); L.spawn = [4, 0, -14]; L.yaw = -0.5; }
  }
  return L;
}

function valley() {
  const zc = W.valleyN[0] + 120;
  // local x runs across the trench; the trench centre is x = 0.
  const D = W.valleyD, half = 50, run = D / Math.tan(Math.PI / 3);
  const L = level({ id: 'valley', F: frame(W.valleyA, W.R, zc), bounds: { x0: -20, x1: 110, z0: -100, z1: 100 }, spawn: [95, 0, 10], yaw: Math.PI / 2, outfit: 'field' });
  L.trench = { D, half, run };
  L.ground = (x, z) => { const d = Math.abs(x); const e = smooth((z + 120) / 30); return -D * e * clamp((half - d) / run, 0, 1); };
  L.surface = x => (Math.abs(x) < half - run ? 'crystal' : 'hard');
  L.noWalk = (x) => Math.abs(x) < half + 0.5 && Math.abs(x) > half - run - 0.5;
  L.at('rim', half + 2, 1, 0, { reach: 5 });
  L.at('rappel', half + 1, 0.5, -4, { reach: 5, move: [half - run - 3, -D, -4] });
  L.at('floor', 14, -D + 0.3, -10); L.at('peer', 6, -D + 0.3, -18); L.at('tap', 0, -D + 0.3, -26); L.at('walkon', -4, -D + 1, -44);
  L.spots = [[half + 3, 3], [half + 3, -7]]; L.stay = true;
  return L;
}

function paris() {
  const t = town('paris'), L = level({ id: 'paris', F: frame(t.a, W.R, t.z), hideTown: 'paris', bounds: { x0: -110, x1: 110, z0: -130, z1: 120 }, spawn: [0, 0, 100], outfit: 'field' });
  const R = rng(3), dims = { block1: [24, 40], block2: [30, 30], block3: [18, 56] };
  L.grooves = [];
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
    const k = R.pick(['block1', 'block2', 'block3']), [w, d] = dims[k], x = i * 64 + 32, z = j * 80;
    if (R() < 0.12 && Math.abs(i) + Math.abs(j) > 2) continue;
    const near = Math.abs(x) < 200 && Math.abs(z) < 220;
    L.add(k, x, z, 0, { b: near ? [w / 2 + 0.8, d / 2 + 0.8] : null, far: !near, inst: 1 });
    if (near) L.grooves.push([i * 64, z, x - w / 2, z]);
  }
  for (let i = -3; i <= 3; i++) L.grooves.push([i * 64, -240, i * 64, 240]);
  L.props = L.props.filter(p => !(p.x === 32 && p.z === 0) && !(p.x === -32 && p.z === -80));
  L.cols = L.cols.filter(c => !(c.x === 32 && c.z === 0) && !(c.x === -32 && c.z === -80));
  L.add('block2', 32, 0, 0, { b: [15.8, 15.8], inst: 1 }); L.add('block1', -32, -80, 0, { b: [12.8, 20.8], inst: 1 });
  L.at('blocks', 0, 6, 60, { reach: 8 }); L.at('base', 16, 0.6, 8); L.at('groove', 6, 0.2, -40); L.at('door', -19, 1.5, -80); L.at('east', -60, 1.5, 40, { reach: 6 });
  L.grooves.push([0, -40, 20, -40]);
  L.spots = [[3, 96], [-3, 95]];
  return L;
}

function shore(o) {
  // Cliff edge at z = 0; the sea lies toward -z, 50 m down.
  const L = level({ id: 'shore', F: frame(0.02, W.R, W.sea0), bounds: { x0: -120, x1: 120, z0: 1, z1: 260 }, spawn: [0, 0, 220], outfit: 'field' });
  L.ground = (x, z) => (z < 0 ? -50 : 0);
  L.stairX = -60;
  L.at('edge', 0, 1.2, 4, { reach: 6 }); L.at('curve', 30, 1.5, 4, { reach: 8 }); L.at('newyork', 10, 1.5, 3, { reach: 8 }); L.at('steps', -60, 0.5, 2, { reach: 5 }); L.at('barnes', -30, 1.2, 20, { reach: 5 });
  L.spots = [[3, 222], [-3, 223]]; L.fast = 1.6;
  if (o.at === 'ice') {
    L.bounds = { x0: -110, x1: -10, z0: -80, z1: -3 }; L.spawn = [-60, -50, -8]; L.surface = () => 'ice';
    L.at('ice', -58, -49.7, -18); L.at('chip', -50, -49.7, -30); L.at('sniff', -44, -49, -36);
    L.spots = [[-62, 4], [-57, 5]]; L.stay = true; L.fast = 1;
  } else if ((o.props || []).includes('raft')) {
    L.bounds = { x0: -110, x1: -10, z0: -6, z1: -1 }; L.spawn = [-66, -49, -3]; L.yaw = -Math.PI / 2; L.fast = 1;
    L.ledge = { x0: -75, x1: -40, z0: -6, z1: 0, y: -49 };
    L.bounds = { x0: -74, x1: -41, z0: -5.5, z1: -0.8 };
    L.ground = () => -49;
    L.add('raft', -52, -9, Math.PI / 2, { y: -50 });
    L.at('drums', -54, -49.6, -7.5, { reach: 4 }); L.at('motor', -50, -49, -8.5, { reach: 4 }); L.at('jackets', -60, -48.5, -2); L.add('case', -60, -1.6, 0.3);
    L.at('camp', -70, -48, -3);
    L.spots = [[-46, -3], [-63, -2], [-68, -4], [-43, -4]]; L.stay = true;
  }
  return L;
}

function newyork(o) {
  const zc = W.ny.z, L = level({ id: 'newyork', F: frame(0, NY_FLOOR, zc), outfit: 'field', fast: 1.5 });
  // island edge: ellipse. Local x = -island x, local z = -island z.
  const hw = W.ny.len / 2, hd = W.ny.wid / 2;
  const edge = x => hd * Math.sqrt(Math.max(0, 1 - (x / hw) ** 2));
  L.edge = edge;
  L.ground = (x, z) => { const e = edge(x) - Math.abs(z); return e < 10 ? 20 : e < 50 ? 20 * (1 - (e - 10) / 40) : 0; };
  // keep a clear avenue along x = 0 through the outer rings, and a plaza
  L.layout = newYorkLayout().map(it => ({ ...it, lx: -it.x, lz: -it.z })).filter(it => !(Math.abs(it.lx) < 70 && Math.abs(it.lz) > 500) && Math.hypot(it.lx - 90, it.lz - 900) > 110);
  for (const it of L.layout) if (Math.abs(it.lx) < 500) L.cols.push({ x: it.lx, z: it.lz, r: FOOT[it.k] * it.s * 0.8 });
  // smaller street-level machinery along the avenue
  const R = rng(11);
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1, z = 560 + (i >> 1) * 38 + R.range(-8, 8), x = side * R.range(22, 60);
    if (Math.hypot(x - 90, z - 900) < 120 && side > 0 && z > 800 && z < 1000) continue;
    const k = R.pick(['ny8', 'ny3', 'ny2', 'ny7', 'ny5', 'silo', 'pump']), s = k[0] === 'n' ? R.range(0.18, 0.3) : R.range(0.5, 0.7);
    L.add(k, x, z, R() * TAU, { s, r: FOOT[k] * s * 0.75, inst: 1 });
  }
  L.bounds = { x0: -160, x1: 200, z0: 560, z1: 1440 }; L.spawn = [0, 0, 1420];
  L.at('arcs', 0, 1.5, 1300, { reach: 6 }); L.at('listen', -14, 1.5, 1180, { reach: 6 }); L.at('towers', 0, 3, 700, { reach: 10 }); L.at('pad', 90, 1, 900, { reach: 12 }); L.at('pipes', -10, 0.5, 1000, { reach: 5 });
  L.cols = L.cols.filter(c => Object.values(L.anchors).every(a => Math.hypot(a.x - c.x, a.z - c.z) > c.r + 4));
  L.props = L.props.filter(p => L.cols.some(c => c.x === p.x && c.z === p.z));
  L.spots = [[3, 1424], [-3, 1425]];
  if (!o.at) works(L, { seed: 12, kinds: ['node', 'duct', 'vent', 'duct'], groups: 50, spread: 5, scale: [0.7, 1.5], around: R => [(R() < 0.5 ? -1 : 1) * R.range(12, 70), R.range(570, 1430)],
    ok: clearance(L, { pad: 6, paths: [[0, 1440, 0, 560, 9], ...ways(L, 6)], extra: [[90, 900, 62]] }) });
  if (o.at === 'landing') {
    // outer stair on the north wall, from the water (-15) up to the wall top (20)
    L.bounds = { x0: -40, x1: 40, z0: 1490, z1: 1504 };
    L.ground = (x, z) => (z > 1500 ? clamp(-15 + (x + 40) * 0.6, -14, 20) : 20);
    L.noWalk = (x, z) => z > 1500 && x > 20 || z <= 1500 && x < 16;
    L.spawn = [-38, -14, 1502]; L.yaw = -Math.PI / 2; L.fast = 1;
    L.at('meter', 12, 15.5, 1502, { reach: 5 }); L.at('top', 24, 21.5, 1494, { reach: 5 });
    L.add('raft', -46, 1510, 0.4, { y: -15 }); L.add('post', -42, 1503, 0, { y: -14 });
    L.spots = [[-36, 1502], [-39, 1502.5]]; L.follow = true;
  } else if (o.at === 'far') {
    L.bounds = { x0: -60, x1: 60, z0: -1499, z1: -1491 }; L.spawn = [-30, 20, -1495]; L.yaw = -1.2; L.fast = 1;
    L.at('cliff', 10, 21.5, -1498, { reach: 6, gaze: [10, 250, -5000] }); L.spots = [[-33, -1494], [-35, -1496]];
  }
  return L;
}

function south(o) {
  const pit = W.pits[0], at = o.at || 'crash';
  const base = { id: 'south', site: at, outfit: 'civil', g: W.omega ** 2 * W.southR };
  if (at === 'crash') {
    const L = level({ ...base, F: frame(pit.a - 0.012, W.southR, pit.z + 700, true), bounds: { x0: -60, x1: 60, z0: -260, z1: 40 }, spawn: [0, 0, 6], fast: 1.2 });
    L.wreck = [0, 0, -2]; L.crabPath = [[1.2, 0.6], [1.2, 0.6]];
    // Jimmy comes to on his back, a few metres from the wreck
    L.spawn = [0, 0, 7]; L.yaw = 0.45; L.prone = true;
    L.at('look', 1.2, 0.6, 0.6, { reach: 12 }); L.at('back', -2.5, 0.8, 10.5, { reach: 2 }); L.at('radio', -3, 1.4, 12, { reach: 5 }); L.at('study', 4.5, 0.8, 3, { reach: 2.5 });
    if (!(o.props || []).includes('crabwalk')) L.cols.push({ x: 0, z: -1.5, r: 3 });
    else { L.prone = false; L.yaw = 0; L.crabPath = [[1.5, -2], [-20, -240]]; L.spawn = [2, 0, 8]; L.at('follow', 0, 1, 0, { on: 'crab', reach: 14, hold: 4 }); L.at('grab', 0, 0.9, 0, { on: 'crab', reach: 2.6 }); }
    return L;
  }
  if (at === 'pit') {
    const L = level({ ...base, F: frame(pit.a, W.southR, pit.z + W.pitR + 30, true), bounds: { x0: -80, x1: 80, z0: -60, z1: 80 }, spawn: [0, 0, 50] });
    L.pit = { x: 0, z: -(W.pitR + 30), r: W.pitR, d: 500 };
    L.cols.push({ x: 0, z: L.pit.z, r: W.pitR + 0.6 });
    L.crabPath = [[6, 20], [6, -28]];
    L.at('rim', -6, 1, -26, { reach: 6, gaze: [0, -300, -520], lip: [-6, -29] }); L.at('ramps', -14, 1, -26, { reach: 6, gaze: [80, -160, -500], lip: [-14, -29.3] }); L.at('dump', -2, 1, -22, { reach: 8 }); L.at('greet', -4, 1.2, -12, { reach: 10 }); L.at('peer', 4, 1, -27, { reach: 6, gaze: [0, -450, -450], lip: [4, -29] });
    return L;
  }
  if (at === 'fields') {
    const L = level({ ...base, F: frame(pit.a + 0.05, W.southR, pit.z - 1500, true), bounds: { x0: -120, x1: 120, z0: -168, z1: 70 }, spawn: [0, 0, 10], fast: 1.3 });
    L.cells = SOUTH_CELLS;
    L.surface = (x, z) => { const c = cellAt(x, z), lx = x - Math.round(x / CELL) * CELL, lz = z - Math.round(z / CELL) * CELL; if (Math.abs(lx) > 21 || Math.abs(lz) > 21) return 'hard'; return c === 'sponge' ? 'sponge' : c === 'grey' ? 'slick' : c === 'furrows' ? 'rough' : 'hard'; };
    for (const k in SOUTH_CELLS) { const [i, j] = k.split(',').map(Number), [x, z] = cellC(i, j); if (['pipes', 'cage'].includes(SOUTH_CELLS[k])) L.cols.push({ x, z, hw: 20, hd: 20, ry: 0 }); }
    const A = (id, i, j, dx = 0, dz = 0) => { const [x, z] = cellC(i, j); L.at(id, x + dx, 1, z + dz, { reach: 6 }); };
    A('quartz', 1, 0, -8); A('pipes', -1, 0, 23); A('wire', 1, 1, -6, 6); A('tiles', -1, 1, 6, 4); A('sponge', 1, 2, -10, 8); A('furrows', -1, 2, 8); A('cage', 2, 1, -23); A('black', 2, 0, -14);
    return L;
  }
  if (at === 'pen') {
    const L = level({ ...base, F: frame(pit.a + 0.08, W.southR, pit.z - 2200, true), bounds: { x0: -70, x1: 70, z0: -70, z1: 80 }, spawn: [0, 0, 70] });
    L.fences = [50, 44, 38]; L.pit = { x: 0, z: 0, r: 12, d: 50 }; L.cols.push({ x: 0, z: 0, r: 13 });
    L.at('fence', 0, 1.2, 52, { reach: 5, move: [0, 0, 34] }); L.at('hole', 0, 1, 15, { reach: 5, gaze: [0, -14, -8], lip: [0, 13.4] });
    return L;
  }
  if (at === 'farm') {
    const L = level({ ...base, F: frame(pit.a + 0.1, W.southR, W.sea1 + 900, true), bounds: { x0: -80, x1: 80, z0: -80, z1: 80 }, spawn: [-50, 0, 60], yaw: -0.6, fast: 1.2 });
    L.surface = () => 'soil'; L.lattice = { x: 20, z: -20, h: 12 };
    L.cols.push({ x: 20, z: -20, hw: 12, hd: 12, ry: 0 });
    L.at('soil', -30, 0.4, 36, { reach: 5 }); L.at('trellis', -10, 1.5, 6, { reach: 6 }); L.at('spot', 20, 1.5, -6, { reach: 5 });
    return L;
  }
  // edge of the southern cliff; the sea is 500 m below toward +z
  const L = level({ ...base, F: frame(0.05, W.southR, W.sea1), bounds: { x0: -60, x1: 60, z0: -80, z1: -1.5 }, spawn: [0, 0, -50], yaw: Math.PI });
  L.ground = (x, z) => (z > 0 ? -500 : 0);
  L.at('wave', 0, 1.2, -3, { reach: 5, gaze: [0, -500, 560], lip: [0, -1.5] }); L.at('toss', 6, 1.2, -3, { reach: 5 }); L.at('shirt', 10, 1.2, -6, { reach: 5 });
  L.add('raft', 0, 560, 0, { y: -500 }); // drawn further out so that it clears the lip
  return L;
}

function london(o) {
  const t = town('london'), L = level({ id: 'london', F: frame(t.a, W.R, t.z - 200), hideTown: 'london', bounds: { x0: -90, x1: 90, z0: -120, z1: 330 }, spawn: [0, 0, 40], outfit: 'field' });
  const R = rng(21);
  L.add('silo', 0, -24, Math.PI / 6, { r: 15.5, hero: 1 });
  for (let i = -4; i <= 4; i++) for (let j = -5; j <= 1; j++) {
    if (!i && !j) continue; if (Math.abs(i) === 0 && j > 0) continue;
    const x = i * 75 + R.range(-8, 8), z = j * 75 - 20 + R.range(-8, 8); if (Math.abs(x) < 40 && z > 0) continue;
    const k = R() < 0.65 ? 'silo' : 'pump'; if (R() < 0.15) continue;
    L.add(k, x, z, R() * TAU, { r: FOOT[k] * 0.85, s: R.range(0.8, 1.2), inst: 1 });
    if (R() < 0.4) L.add('pipes', x + 37, z + 30, 0, { inst: 1 });
  }
  L.add('laser', 0, -1, 0, { r: 0.5 });
  L.add('case', 2.2, -0.5, 0.4); L.add('crate', -3, 0.5, 1.1, { r: 0.7 }); L.add('o2', 3, 0.6, 2);
  L.at('run1', 8, 1.5, 130, { reach: 10 }); L.at('run2', -6, 1.5, 230, { reach: 10 }); L.at('beta', 0, 1.5, 320, { reach: 12 });
  L.spots = [[3, 6], [-3, 7], [5, 9]];
  if ((o.props || []).includes('cut')) {
    // the way out to Stairway Beta, marked by beacons left on the way in
    L.spawn = [0, 0, 6]; L.yaw = Math.PI; L.fast = 1.5; L.foot = 345; L.F = frame(W.stairs[1], W.R, W.footZ + 345);
    L.spots = [[-3, 11], [3.5, 13], [-1, 16]];
    for (let i = 0; i < 9; i++) { const z = 40 + i * 34, x = (i % 2 ? 1 : -1) * 7; L.add('beacon', x, z, 0, { beacon: 1 }); }
    L.add('crate', 9, 150, 0.4, { r: 0.7 }); L.add('crate', 10.2, 151.5, 1.2, { r: 0.7 }); L.add('sled', -12, 250, 0.6, { b: [0.9, 1.6] }); L.add('tent', 16, 300, -0.5, { b: [1.9, 2.6] }); L.add('mast', -10, 318, 0, { r: 0.4 });
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, k = i % 3 ? 'silo' : 'pump'; L.add(k, s * R.range(55, 130), 110 + i * 22, R() * TAU, { s: R.range(0.5, 0.9), inst: 1 }); }
  }
  const hubs = L.props.filter(p => p.inst && p.k !== 'pipes' && Math.abs(p.x) < (L.foot ? 200 : 110) && (L.foot || p.z > -140)).map(p => [p.x, p.z]);
  const free = clearance(L, { paths: [[0, -10, 0, 340, 16]], extra: [[0, -24, 26], [6, 12, 8]] });
  // the biots stream past either side of the way out
  works(L, { seed: 9, groups: 22, spread: 6, scale: [0.8, 1.6], around: beside(hubs, 20, 32), ok: (x, z, r) => free(x, z, r) && !(L.foot && z > 10 && Math.abs(x) < 64) });
  return L;
}

function temple(o) {
  const L = level({ id: 'temple', indoor: true, bounds: { x0: -16, x1: 16, z0: -110, z1: 4 }, spawn: [0, 0, 2], outfit: 'field' });
  L.pillars = [];
  for (let j = 0; j < 26; j++) for (let i = -4; i <= 4; i++) {
    const z = -6 - j * 4.2, r = 0.5 + 0.6 * smooth(j / 22); if (j > 12 && (i + j) % 2) continue;
    const x = i * 3.6 + (j % 2) * 0.0; L.pillars.push({ x, z, r }); L.cols.push({ x, z, r: r + 0.1 });
  }
  const P = (id, i, j, ang, k) => { const p = L.pillars.find(p => Math.abs(p.x - i * 3.6) < 0.1 && Math.abs(p.z - (-6 - j * 4.2)) < 0.1) || L.pillars.reduce((a, b) => (Math.hypot(b.x - i * 3.6, b.z + 6 + j * 4.2) < Math.hypot(a.x - i * 3.6, a.z + 6 + j * 4.2) ? b : a)); p.relic = k; p.ang = ang; L.at(id, p.x, 1.6, p.z, { reach: 4.5, ang, relic: k }); };
  P('first', 0, 1, 0, null); L.anchors.first.ang = undefined;
  P('tool', 1, 3, 2.2, 'relic0'); P('keys', -2, 5, -1.2, 'relic1'); P('plates', 2, 8, 0.6, 'relic2'); P('harness', 0, 22, Math.PI, 'harness');
  const R = rng(8); for (const p of L.pillars) if (p.relic === undefined && R() < 0.3) { p.relic = 'relic' + R.int(0, 3); p.ang = R() * TAU; }
  L.spots = [[1.8, 0], [-1.8, 0.5], [1.8, 2]];
  if (o.at === 'deep') { L.spawn = [1.8, 0, -70]; L.spots = [[1.8, -95], [-1.8, -95], [2, -101]]; L.stay = true; }
  return L;
}

// Rooms: marks mirror tests/rendezvous-with-rama/art/rooms.py.
const ROOMS = {
  bridge: { eye: [0.3, 1.65, 3.2], look: [0, 1.7, -5], spots: [[1.5, -1.6], [-1.6, -2.6], [2.6, 0.6]], b: [3.2, 4] },
  cabin: { eye: [-0.2, 1.6, 1.6], look: [0.3, 1.45, -2], spots: [[0.5, -1.3], [-0.6, -1.8]], b: [1.3, 2.4], a: { desk: [-2.0, 0.9, -1.2], port: [0.6, 1.6, -3], chart: [-2.4, 1.55, 1.3], cook: [-1.2, 1.75, -2.9] } },
  cabin2: { eye: [0, 1.6, 3], look: [0, 1.3, -3], spots: [[-0.6, -0.8]], b: [2.0, 3.3], a: { goldie: [0.85, 1.1, -1.6], red: [-1.6, 1.3, -3.8], study: [2.5, 1.1, -1.5] }, cols: [{ x: 0.8, z: -1.5, r: 0.9 }] },
  lab: { eye: [1.3, 1.75, 1.3], look: [0, 1.0, -0.5], spots: [[-1.1, -0.6]], b: [2, 3] },
  scope: { eye: [1.2, 1.6, 1.8], look: [0, 1.8, -5], spots: [], b: [3, 2] },
};
function room(id, o) {
  if (id === 'council') {
    const L = level({ id, indoor: true, room: id, g: 1.62, bounds: { r: 12.5 }, spawn: [0, 0, 9], outfit: 'civil', slow: 0.7 });
    L.cols.push({ x: 0, z: 0, r: 4.2 });
    const order = [6, 5, 7, 4, 8, 3, 9, 2, 10, 1, 11, 0];
    L.spots = order.map(i => { const a = (i * 30 + 15) * Math.PI / 180; return [Math.sin(a) * 4.7, Math.cos(a) * 4.7]; });
    L.stay = true; L.face = [0, 0];
    L.at('window', 0, 2.5, -12, { reach: 5 }); L.at('mars', 1.5, 1.2, 6.5, { reach: 3 });
    L.eye = [0, 1.65, 8.5]; L.look = [0, 1.6, 0];
    return L;
  }
  const R = ROOMS[id], L = level({ id, indoor: true, room: id, g: 3, bounds: { x0: -R.b[0], x1: R.b[0], z0: -R.b[1], z1: R.b[1] }, spawn: [R.eye[0], 0, R.eye[2]], outfit: 'civil', slow: 0.5 });
  L.eye = R.eye; L.look = R.look; L.spots = R.spots; L.stay = true; L.cols.push(...(R.cols || []));
  for (const k in R.a || {}) L.at(k, ...R.a[k], { reach: 2.6 });
  return L;
}

// Zero-g sets.
export const POLE = { ring: 75, boxes: [0, 1, 2].map(i => { const a = i * TAU / 3 + 0.5; return [Math.cos(a) * 75, Math.sin(a) * 75]; }) };
POLE.ship = [Math.cos(0.5 + TAU / 6) * 62, 19.1, Math.sin(0.5 + TAU / 6) * 62];
function pole() {
  const [bx, bz] = POLE.boxes[0];
  // pillbox rotated so its hatch (+z) faces the ship side
  const ry = Math.atan2(POLE.ship[0] - bx, POLE.ship[2] - bz) + 0.9;
  const rot = (x, y, z) => [bx + x * Math.cos(ry) + z * Math.sin(ry), y, bz - x * Math.sin(ry) + z * Math.cos(ry)];
  const L = level({ id: 'pole', eva: true, outfit: 'eva', box: { x: bx, z: bz, ry }, bounds: { r: 160, y0: 1.2, y1: 60 } });
  const w = rot(5.3 * Math.cos(2.356), 1.7, 5.3 * Math.sin(2.356));
  L.spawn = rot(-6, 3, 22); L.lookAt = [bx, 2, bz];
  L.at('hull', ...rot(-9, 6, 14), { reach: 6 }); L.at('wheel', ...w, { reach: 4 }); L.at('pull', ...w, { reach: 4 });
  L.at('disc', 0, 2, 0, { reach: 10 }); L.at('rope', ...rot(10, 2, 8), { reach: 5 });
  for (const [x, z] of POLE.boxes) L.cols.push({ x, z, r: 5.6, h: 4.5 });
  L.wheel = w; L.hatch = rot(0, 1.8, 5.2);
  return L;
}
function lock() {
  const L = level({ id: 'lock', eva: true, indoor: true, room: 'lock', outfit: 'eva', bounds: { tube: 1.5, z0: -112, z1: 4 }, spawn: [0, 0, 2], lookAt: [0, 0, -10] });
  L.gates = [-10, -22, -34, -108];
  L.at('lock1', 0, 0, -7.5, { gate: 0 }); L.at('lock2', 0, 0, -19.5, { gate: 1, gate2: 2 }); L.at('corridor', 0, 0, -55, { reach: 5 }); L.at('slots', 1.9, 0.2, -75, { reach: 4 }); L.at('inner', 0, 0, -105, { gate: 3 });
  return L;
}
function hub() {
  // Hub frame: the axis points along -z; the floor of the hub is the plane z = 0.
  const L = level({ id: 'hub', eva: true, F: frame(0, 0, 0), outfit: 'eva', bounds: { r: 60, z0: -80, z1: -1.5 }, spawn: [0, -55, -2], lookAt: [0, -55, -50] });
  L.at('enter', 0, -50, -40, { reach: 6 }); L.at('behind', 0, -55, -3, { reach: 60, aim: 1 }); L.at('others', 48, 27, -3, { reach: 200, aim: 1 });
  L.bounds = { x0: -80, x1: 80, y0: -110, y1: 80, z0: -90, z1: -2 };
  return L;
}
export const BOMB = { plate: [1.7, 0.3, 3.2], cable1: [-2.0, 1.3, -4.2], cable2: [2.0, 1.3, -4.2], feed: [0, 3.6, 3.1], grapple: [0, 1.8, -3], rcs: [1.35, 1.35, 6], cam0: [0, -1.8, -1.9], cam1: [0, -1.8, 7.2], dish: [0, 5, 3.5] };
function bomb() {
  const L = level({ id: 'bomb', eva: true, outfit: 'eva', bounds: { r: 30 }, spawn: [-9, 5, 11], lookAt: [0, 0, 0] });
  for (const k of ['plate', 'cable1', 'cable2', 'feed']) L.at(k, ...BOMB[k], { reach: 3.2 });
  L.at('hold', 3, 2.5, -1, { reach: 4 });
  L.cols.push({ x: 0, z: 2.5, hw: 1.6, hd: 4.5, ry: 0, y0: -1.6, y1: 1.6 }, { x: 0, z: -6, hw: 5, hd: 1.5, ry: 0, y0: -1.5, y1: 1.5 });
  return L;
}

export function buildLevel(set, o = {}) {
  switch (set) {
    case 'camp': return camp(o); case 'valley': return valley(); case 'paris': return paris(); case 'shore': return shore(o);
    case 'newyork': return newyork(o); case 'south': return south(o); case 'london': return london(o); case 'temple': return temple(o);
    case 'pole': return pole(); case 'lock': return lock(); case 'hub': return hub(); case 'bomb': return bomb();
    default: return ROOMS[set] || set === 'council' ? room(set, o) : null;
  }
}

// Push a circle out of colliders. Returns true if anything was hit.
export function collide(L, p, rad, y3 = false) {
  let hit = false;
  for (const c of L.cols) {
    if (y3 && c.h !== undefined && p.y > c.h + rad) continue;
    if (y3 && c.y0 !== undefined && (p.y < c.y0 - rad || p.y > c.y1 + rad)) continue;
    const dx = p.x - c.x, dz = p.z - c.z;
    if (c.r) {
      const d = Math.hypot(dx, dz), m = c.r + rad;
      if (d < m) { const k = d > 1e-6 ? m / d : 1; p.x = c.x + (d > 1e-6 ? dx * k : m); p.z = c.z + dz * k; hit = true; }
    } else {
      const cs = Math.cos(c.ry || 0), sn = Math.sin(c.ry || 0), lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      const ox = c.hw + rad - Math.abs(lx), oz = c.hd + rad - Math.abs(lz);
      if (ox > 0 && oz > 0) {
        let nx = lx, nz = lz;
        if (y3 && c.y0 !== undefined) { const oy = Math.min(p.y - (c.y0 - rad), c.y1 + rad - p.y); if (oy < ox && oy < oz) { p.y = p.y > (c.y0 + c.y1) / 2 ? c.y1 + rad : c.y0 - rad; hit = true; continue; } }
        if (ox < oz) nx = Math.sign(lx || 1) * (c.hw + rad); else nz = Math.sign(lz || 1) * (c.hd + rad);
        p.x = c.x + nx * cs + nz * sn; p.z = c.z - nx * sn + nz * cs; hit = true;
      }
    }
  }
  const b = L.bounds;
  if (b.r) { const d = Math.hypot(p.x, p.z); if (d > b.r) { p.x *= b.r / d; p.z *= b.r / d; hit = true; } }
  if (b.tube) { const d = Math.hypot(p.x, p.y); if (d > b.tube) { p.x *= b.tube / d; p.y *= b.tube / d; hit = true; } }
  if (b.x0 !== undefined) { p.x = clamp(p.x, b.x0, b.x1); }
  if (b.z0 !== undefined) p.z = clamp(p.z, b.z0, b.z1);
  if (y3 && b.y0 !== undefined) p.y = clamp(p.y, b.y0, b.y1);
  return hit;
}
export { curveY, toXYZ, domeZ };
