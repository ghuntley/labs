// Interiors. See sets.js. The lowest tier keeps the plain builders in world.js.
import * as THREE from './three.js';
import * as A from './arch.js';
import * as Fu from './furnish.js';
import { rng, hash } from '../core/util.js';
import { DRESS } from '../core/dress.js';
import { groundMat } from './models.js';
import { loadFurniture, loadSurfaces, mats, ART, PROF, RUN, archPts, archY, shade, mix, col, colourway, crop } from './in-kit.js';
import { Room, windowBay, porthole, corbel, trim, panels, pier, column, grown, rib, vault, ceiling, door, niche, border, balustrade, circle, cut, pierced } from './in-arch.js';
import * as S from './in-soft.js';
import * as F from './in-rooms.js';
import { chamberTheme, palaceTheme } from './in-places.js';

Room.prototype.bay = function (...a) { return windowBay(this, ...a); };
Room.prototype.port = function (...a) { return porthole(this, ...a); };

const BASE = ['timber', 'marble', 'plaster', 'art', 'art2', 'weave', 'views', 'gilt', 'bronze', 'glaze'];
const WAYS = ['#2c4c9a', '#8a2a2a', '#2f6a3a', '#6a2a50'];

/** Reads what kind of place this is from the chapter's name for it. */
function setting(W, L) {
  const [place = '', obj = ''] = (W.site.place || '').split('|'), key = place ? `${L.env}:${place}` : `${L.env}:${L.seed}:${W.site.kind || ''}`;
  const R = rng(key), tint = W.site.tint || R.pick(WAYS), way = colourway(tint);
  return { place, obj, R, tint: col(tint), way, cloth: mix(tint, '#6a5a50', 0.25), v: hash(key) % 3, n: hash(key) >>> 3, is: re => re.test(place) };
}

function open(W, L, B, K, G, o) {
  const room = new Room(W, L, B, K, G.R, o); room.G = G;
  W.tint = G.tint.clone(); W.swap = {}; for (const s of [...L.solids, ...L.decor]) W.swap[s.model] = 'none';
  W.skipWall = () => true;
  return room;
}
const dressAs = (W, o) => { W.dressAs = { ...DRESS[W.L.env], wall: [], ...o }; };
function fire(room, f, x, y, z, { I = 30, d = 16, s = 1, c = '#ff8030' } = {}) { const [wx, wy, wz] = f.w(x, y, z); room.W.fires.push({ x: wx, y: wy, z: wz, s }); K_(room, f, x, y + 0.8, z + 0.6, c, I, d); }
const K_ = (room, f, x, y, z, c, I, d) => room.lamp(f, x, y, z, c, I, d, true);
/** Glowing stained glass for one scene. */
const stained = (k = 1.2) => { const m = new THREE.MeshBasicMaterial({ map: mats.art.map, vertexColors: true }); m.color.setScalar(k); return m; };

// ------------------------------------------------------------------ chambers
const CHAMBER = {
  manor: { h: 4.2, wall: 'plaster', wc: '#cdbfa8', floor: 'parquet', fc: '#b0a090', ground: 'planks', wood: '#8a6450', trimM: 'plaster', tc: '#d8ccb8', view: 1, win: { kind: 'round', mat: 'plaster', col: '#d8ccb8', bars: 'timber', bc: '#5a4030' } },
  tower: { h: 4.0, wall: 'strata', wc: '#cfc4b8', floor: 'flags', fc: '#c8b8a8', ground: 'ashlar', wood: '#7a5a48', trimM: 'strata', tc: '#d8ccc0', view: 0, win: { kind: 'round', mat: 'strata', col: '#e0d4c8', bars: 'bronze', splay: 0.25, depth: 0.7, prof: 'ogee', key: false } },
  barrack: { h: 3.6, wall: 'blocks', wc: '#c8c0b4', floor: 'flags', fc: '#a8a098', ground: 'blocks', wood: '#7a6048', trimM: 'blocks', tc: '#b0a898', view: 2, win: { kind: 'round', mat: 'blocks', col: '#c0b8a8', bars: 'iron', lead: 0, grille: true, lights: 1, transoms: 0, apron: false, prof: 'plain', splay: 0.2, depth: 0.6 } },
  infirmary: { h: 4.2, wall: 'plaster', wc: '#e8e8e0', floor: 'boards', fc: '#9a948e', ground: 'planks', wood: '#a08870', trimM: 'timber', tc: '#a08870', view: 3, win: { kind: 'round', mat: 'plaster', col: '#f0f0e8', bars: 'timber', bc: '#8a7868' } },
  cabin: { h: 3.4, wall: 'boards', wc: '#b09880', floor: 'boards', fc: '#a08870', ground: 'planks', wood: '#6a4c38', trimM: 'timber', tc: '#6a4c38', view: 3 },
  tent: { h: 3.6, wall: 'cloth', wc: '#8a7c68', floor: 'boards', fc: '#8a8078', ground: 'planks', wood: '#6a5040', trimM: 'timber', tc: '#6a5040', view: 2 },
  home: { h: 3.9, wall: 'plaster', wc: '#c8b498', floor: 'boards', fc: '#b0a090', ground: 'planks', wood: '#8a6a4c', trimM: 'timber', tc: '#8a6a4c', view: 2, win: { kind: 'flat', mat: 'timber', col: '#8a6a4c', bars: 'timber', bc: '#5a4030', shutters: '#6a5a48', apron: false } },
  spren: { h: 4.6, wall: 'marble', wc: '#7880a0', floor: 'inlay', fc: '#5c6278', ground: 'marble', wood: '#504858', trimM: 'marble', tc: '#98a0bc', view: 0, win: { kind: 'point', mat: 'marble', col: '#98a0bc', bars: 'gilt', tracery: true, lead: 0 } },
};

async function chamber(W, L, B, K, G) {
  const was = W.site.kind || ['manor', 'tower', 'barrack'][L.seed % 3], th = chamberTheme(was, G, !!W.site.kind), kind = th.kind || was, tower = kind === 'tower' || (kind !== 'manor' && W.site.tower), C = { ...(CHAMBER[kind] || CHAMBER.manor) };
  if (th.stone && kind === 'manor') Object.assign(C, { wall: 'blocks', wc: '#c0b8a8', floor: 'flags', fc: '#a8a098', bare: true, win: { ...C.win, mat: 'blocks', col: '#b8b0a0' } });
  if (th.pointed) C.win = { ...C.win, kind: 'point', tracery: true };
  for (const q of ['wall', 'wc', 'floor', 'fc', 'wood', 'view']) if (th[q] !== undefined && !(tower && /wall|floor|wc|fc/.test(q) && !th.dark)) C[q] = th[q];
  if (th.way !== undefined) G.way = th.way;
  if (tower && kind !== 'tower') Object.assign(C, { wall: 'strata', wc: '#d8d0c8', floor: 'flags', fc: '#b8a898', trimM: 'strata', tc: '#c8b8a8', view: 0, win: { ...C.win, mat: 'strata', col: '#d0c4b8' } });
  await loadSurfaces([...BASE, ...(C.floor === 'inlay' ? ['inlay', 'medallion'] : [C.floor]), 'blocks', ...(tower ? ['strata'] : []), 'boards']);
  const rich = kind === 'manor' || kind === 'tower' || kind === 'spren', R = G.R, base = F.ROOMS[th.set] || F.ROOMS[kind] || F.ROOMS.manor, set = th.fill ? { ...base, fill: th.fill } : base;
  const room = open(W, L, B, K, G, { ...th, ...C, grow: 0.5, vault: tower || kind === 'barrack', breast: tower ? ['strata', C.tc] : kind === 'manor' ? ['plaster', C.wc] : ['blocks', '#a8a098'] }), { X, Z, h, k, s } = room;

  const spot = (side, x, half) => room.near(side, x, half, 7);
  // the furniture the layout fixes
  const fixed = [];
  for (const o of L.solids) {
    const [side, x0] = room.sideOf(o); let g = set.fixed[o.model] || set.fill[0]; if (tower && (g === 'hearth2' || g === 'hearth')) g = 'heater';
    const half = F.GROUP[g][0], len = side < 2 ? Z : X; let x = Math.max(-len + half + 0.3, Math.min(len - half - 0.3, x0));
    room.take(side, x, half * 0.9); fixed.push({ side, x, g });
  }
  const dx = spot(2, R.pick([-4, 0, 4]), 1.6) ?? 0;
  door(room, 2, dx, { w: rich ? 1.8 : 1.4, h: Math.min(3.0, h - 0.9), kind: th.pointed ? 'point' : kind === 'manor' || kind === 'home' || kind === 'cabin' || kind === 'infirmary' ? 'flat' : 'round', m: C.trimM === 'plaster' ? 'timber' : C.trimM, c: C.trimM === 'plaster' ? C.wood : C.tc, lc: C.wood, fit: rich ? 'gilt' : 'iron' });

  let ceil = h;
  if (tower) {
    const rise = 1.6, top = vault(room, 'strata', '#a89c90', rise); W.box.h = h + 0.6; ceil = h + rise;
    for (const z of [-Z / 2, 0, Z / 2]) { rib(k.at(0, 0, z), 'strata', 0, h - 0.6, X * 2 - 0.8, rise + 0.6, 0.6, C.tc, { top, t: 0.3, prof: 'ogee' }); for (const sd of [0, 1]) { const f = room.wall(sd), x = room.lx(sd, z); if (room.free(sd, x, 0.45)) { grown(f, x, 0.1, 0.35, h - 0.5, 'strata', C.tc, { flare: 1.6, lobes: 5 }); room.take(sd, x, 0.5); } else corbel(f, 'strata', x, h - 0.6, 0.6, 0.7, 0.45, C.tc); } }
    trim(room, 'strata', C.tc, { skirt: [0.35, 0.12], cornice: [0.3, 0.2], cove: true, sides: [0, 1] }); trim(room, 'strata', C.tc, { skirt: [0.35, 0.12], cornice: null, sides: [2, 3] });
  } else if (kind === 'barrack' || C.wall === 'blocks') {
    W.room.vault = true; const rise = th.dome ? 3 : 1.8, vm = th.dome ? 'rock' : 'blocks', top = vault(room, vm, '#a8a098', rise); W.box.h = h + 0.6; ceil = h + rise;
    if (!th.dome) for (const z of [-6.5, 0, 6.5]) { rib(k.at(0, 0, z), 'blocks', 0, h - 0.5, X * 2 - 0.8, rise + 0.5, 0.7, '#b8b0a0', { top, t: 0.25, prof: 'plain' }); for (const sd of [0, 1]) { const x = room.lx(sd, z); if (room.free(sd, x, 0.4)) { room.wall(sd).box('blocks', 0.7, h - 0.5, 0.45, x, 0, 0.22, '#b8b0a0', { bevel: 0.05 }); room.take(sd, x, 0.45); } else corbel(room.wall(sd), 'blocks', x, h - 0.5, 0.6, 0.6, 0.45, '#b8b0a0'); } }
  } else if (kind === 'spren') {
    ceiling(room, 'marble', '#6a7290', { coffer: [3.2, 3.2], bm: 'marble', bc: '#8890ac', along: ['gilt'] }); trim(room, 'marble', C.tc, { cornice: [0.5, 0.4] });
  } else if (kind === 'tent') {
    vault(room, 'cloth', '#8a7c68', 2.2, { kind: 'point', n: 2 }); ceil = h + 2.1;
    for (let z = -Z + 0.2; z <= Z; z += (Z * 2 - 0.4) / 5) { for (const q of [-1, 1]) { k.tube('timber', [[q * (X - 0.15), 0, z], [q * (X - 0.15), h, z]], 0.09, C.wood); k.tube('timber', [[q * (X - 0.15), h, z], [0, h + 2.1, z]], 0.07, C.wood); } }
    k.tube('timber', [[0, h + 2.1, -Z], [0, h + 2.1, Z]], 0.1, C.wood);
    // lined walls and swagged cloth under the roof
    for (const sd of room.sides) { const f = room.wall(sd), n = Math.round(f.len / 2.2), w = (f.len * 2) / n; for (let i = 0; i < n; i++) { const x = -f.len + (i + 0.5) * w; if (sd === 2 && Math.abs(x - dx) < w / 2 + 1) continue; S.hanging(f, x, h - 0.1, w, h - 0.1, i % 2 ? '#7a6a54' : mix(G.cloth, '#6a5a48', 0.5), { z: 0.04, depth: 0.025 }); } }
    for (let i = 0; i < 5; i++) { const z = -Z + 0.2 + ((i + 0.5) * (Z * 2 - 0.4)) / 5; for (const q of [-1, 1]) S.swag(k, [0, h + 2.0, z], [q * (X - 0.3), h - 0.1, z], 0.5, 2.4, mix(G.cloth, '#8a7a60', 0.4)); }
  } else if (kind === 'cabin') {
    ceiling(room, 'boards', '#907860', { coffer: [0, 1.8], bc: C.wood, bw: 0.28, bd: 0.32 });
    const n = Math.round((Z * 2) / 1.8); for (let i = 1; i < n; i++) { const z = -Z + (i * 2 * Z) / n; for (const q of [-1, 1]) k.tube('timber', [[q * (X - 0.1), h - 1.2, z], [q * (X - 0.2), h - 0.7, z], [q * (X - 0.6), h - 0.4, z], [q * (X - 1.3), h - 0.3, z]], 0.1, C.wood, { n: 6 }); }
  } else {
    const manor = kind === 'manor';
    ceiling(room, manor ? 'plaster' : 'boards', manor ? '#b8ac98' : '#907860', { coffer: manor ? [3.4, 3.4] : [0, 3], bc: C.wood, bw: manor ? 0.4 : 0.28, bd: manor ? 0.4 : 0.32, along: manor ? ['plaster', '#d8ccb8'] : null });
  }

  // windows
  const curtain = mix(G.cloth, '#4a4038', 0.35);
  if (kind === 'cabin') { for (const sd of [0, 1]) for (const z of [-7, -2.5, 2.5, 7]) { const x = room.near(sd, z, 0.7, 2); if (x !== null) Fu.porthole(B, W.room, sd, room.lx(sd, x), 2.0, 0.4); } }
  else if (kind !== 'tent' && !th.dark && !th.dome) {
    const small = kind === 'barrack', [ww, wh, wy] = small ? [1.2, 1.2, 1.8] : tower ? [2.0, 2.6, 1.0] : [1.6, 2.4, 1.05];
    if (tower) { const x = spot(3, 0, 2.3); if (x !== null) room.window(A, 3, x, 0.5, 3.4, 3.6, '#ffe8c8', { lights: 3, rise: 1.4, pad: 0.5, k: 0.03 }); }
    const wz = [[-0.4, 0.4], [-0.55, 0, 0.55], [0.1]][G.v].map(q => q * Z);
    for (const sd of [0, 1]) for (const z of wz) {
      const pad = rich ? 0.9 : 0.4, x = spot(sd, z, ww / 2 + pad + 0.15); if (x === null || room.wins.some(w => w.side === sd && Math.abs(w.x - x) < 5)) continue;
      room.window(A, sd, x, wy, ww, wh, kind === 'spren' ? '#90a8ff' : '#ffe8c8', { pad });
      const f = room.wall(sd);
      if (rich) { S.curtains(f, x, ww + 0.5, Math.min(h - 0.5, wy + wh + 0.35), curtain, { z: 0.32, cw: 0.7 }); f.put('chest', x, 0, 0.75, 0, 0.95); }
      else if (kind === 'infirmary') f.put('bench', x, 0, 0.6); else f.put('chest', x, 0, 0.6);
    }
  }
  if (kind === 'manor' && room.o.bare) trim(room, C.wall === 'blocks' ? 'blocks' : 'marble', '#b0a898', { skirt: [0.4, 0.12], cornice: C.wall === 'blocks' ? null : [0.4, 0.35] });
  else if (kind === 'manor') { trim(room, 'plaster', C.tc, { skirt: null, cornice: [0.45, 0.4], rail: [1.15, 0.1, 0.12, 'timber', C.wood] });
    // silk hung between timber stiles above the dado
    const silk = mix(th.silk || G.cloth, '#b0a088', 0.5);
    for (const sd of room.sides) { const f = room.wall(sd, true), n = Math.round((f.len * 2) / 1.6), w = (f.len * 2) / n; for (let i = 0; i < n; i++) { const x = -f.len + (i + 0.5) * w; if (room.holes[sd].some(q => x + w / 2 > q.x0 && x - w / 2 < q.x1)) continue; for (let j = 0; j < 2; j++) f.pic(ART.damask, x, 1.25 + j * 1.25, 0.01, w, 1.25, silk); } } panels(room, 'timber', C.wood, { h: 1.15 }); trim(room, 'timber', shade(C.wood, 0.8), { skirt: [0.25, 0.12], cornice: null }); }
  if (kind === 'home') { trim(room, 'timber', C.wood, { skirt: [0.25, 0.1], cornice: [0.25, 0.2] }); }
  if (kind === 'infirmary' && !tower) { panels(room, 'timber', C.wood, { h: 1.1 }); trim(room, 'timber', C.wood, { skirt: [0.25, 0.12], cornice: [0.3, 0.25], rail: [1.1, 0.08, 0.12] }); }
  if (kind === 'spren') panels(room, 'marble', C.tc, { h: 1.1, inset: 'marble', ic: '#707890' });

  // light, on the posts of the frame
  const lc = kind === 'spren' ? '#90a8ff' : '#ffc890';
  for (const sd of [0, 1]) for (const z of [-3.5, 3.5]) { const f = room.wall(sd), x = room.near(sd, z, 0.25, 5); if (x !== null) { F.sconce(room, f, x, 2.3, [lc, 16, 18], 0.08); room.take(sd, x, 0.25); } else K_(room, f, z, 2.9, 1.8, lc, 14, 16); }
  if (th.bells) for (const q of [-1, 1]) F.hang(room, 'bell', q * 4, 3.0, -Z + 4, ceil, 0.6);
  if (rich && !th.stone) F.hang(room, 'chandelier', 0, ceil > h ? 3.6 : 3.25, tower ? -Z / 4 : 0, ceil, 0.7, ['#ffd8b0', 16, 18]);
  else for (const z of [-4, 4]) F.hang(room, 'lantern', 0, 3.1, z, ceil, 1.4, ['#ffc890', 14, 16]);

  // floor and furniture
  if (th.medallion) { s.ring('medallion', 0, 0.008, 0, 4.2, '#b0a498', { cell: ART.medallion, k: 0.975 }); W.rugs.push([0, 0, 4, 4]); }
  else if (rich || th.rug) { const [w, x, z, ry] = [[7, 0, -0.5, 0], [6.4, 0, 0, Math.PI / 2], [5.6, 0, -2.5, 0]][G.v]; rug(room, x, z, w, w * 1.37, { cell: th.rug, ry }); if (G.v === 2) rug(room, 0, 5.6, 3.6, 4.9, { cell: th.rug2, way: (G.way + 2) % 4, ry: Math.PI / 2, y: 0.004 }); }
  else if (kind === 'home') S.rug(room, 0, 0, 4, 5.4, { cell: ART.rug2[1] });
  else if (kind !== 'infirmary') { S.rug(room, 0, 0, 4.4, 5.6, { cell: ART.kilim }); if (kind === 'tent') for (const q of [-1, 1]) S.rug(room, q * 4.8, -2, 3.4, 4.6, { way: q > 0 ? 1 : 3 }); }
  if ((tower || kind === 'barrack') && !th.dome) { border(s, 'flags', 0, 0, X * 2 - 7, Z * 2 - 7, 0.4, '#6a5c50', 0.003); border(s, 'flags', 0, 0, X * 2 - 8.3, Z * 2 - 8.3, 0.12, '#6a5c50', 0.003); }
  for (const q of fixed) F.GROUP[q.g][1](room, room.wall(q.side), q.x);
  if (rich) for (const sd of room.sides) { const len = sd < 2 ? Z : X; room.take(sd, len - 0.8, 0.8); room.take(sd, -len + 0.8, 0.8); }
  F.fill(room, set.fill, { space: (rich ? 0.5 : 0.3) + (k.fine ? 0 : 1.2) });
  if (rich) for (const q of [-1, 1]) for (const e of [-1, 1]) k.put(tower ? 'pot' : 'planter', q * (X - 0.9), 0, e * (Z - 0.9), q + e, tower ? 1.3 : 1);
  dressAs(W, rich && !th.worn ? { age: [0.2, 0.2, 0, 0.4], floor: ['stain', 'gouge'], n: 5, flat: [], pile: [] } : { age: [0.5, 0.4, 0, 0.6], pile: [] });
  W.skipDress = (x, z) => Math.abs(x) > X - 2 || Math.abs(z) > Z - 2;
  room.close();
}
const rug = (room, x, z, w, d, o) => S.rug(room, x, z, w, d, { way: room.G.way, ...o });

// ------------------------------------------------------------------ palace
async function palace(W, L, B, K, G) {
  const kind = W.site.kind || '', tw = kind === 'tower';
  const T = palaceTheme(kind, G), h = 12, spring = 8.2, kindA = T.pointed ? 'point' : 'round'; if (T.way !== undefined) G.way = T.way;
  await loadSurfaces([...BASE, 'inlay', 'medallion', ...(T.wall === 'blocks' ? ['blocks'] : []), ...(tw ? ['strata', 'flags'] : [])]);
  const room = open(W, L, B, K, G, { h, grow: 2.5, wall: T.wall, wc: T.wc, floor: tw ? 'flags' : 'inlay', fc: T.fl, vault: true, view: T.view, chart: T.chart, win: { kind: kindA, mat: T.m, col: T.c, bars: T.m, bc: T.c, tracery: true, lights: 3, depth: 0.8, splay: 0.3, fw: 0.45, lead: 2.2, transoms: 1 } });
  const { X, Z, k, s } = room, px = L.hx * 0.68, rows = [-0.7, -0.7 / 3, 0.7 / 3, 0.7].map(q => q * L.hz), pitch = rows[1] - rows[0];
  // nave vault carried on the colonnade, lower vaults over the aisles
  const nw = px * 2, nrise = 6.5, head = archPts(nw, nrise, kindA, 32), top = x => h + archY(head, x);
  s.grid(T.wall, 32, 1, (i, j) => [head[i][0], h + head[i][1], j ? -Z : Z, j ? -Z : Z, tw ? -(h + head[i][1]) : head[i][0] * 1.2, 0.8 + 0.2 * Math.sin((i / 32) * Math.PI)], T.wc, { flip: true, lim: -10 });
  const aw = X - px, arise = 2.2, ah = h;
  for (const q of [-1, 1]) {
    const cx = q * (px + aw / 2), hd = archPts(aw, arise, 'round', 12);
    s.grid(T.wall, 12, 1, (i, j) => [cx + hd[i][0], ah + hd[i][1], j ? -Z : Z, j ? -Z : Z, j ? -Z : Z, -(ah + hd[i][1]), 0.85], T.wc, { flip: true, lim: -10 });
    for (const sd of [2, 3]) { const e = room.wall(sd, true), ex = room.lx(sd, cx); e.slab(T.wall, hd.map(p => [ex + p[0], ah + p[1]]), 0, 0, T.wc, { flat: true, lim: -10 }); }
    // arcade
    const f = k.at(q * px, 0, 0, -q * Math.PI / 2), stops = [-Z, ...rows, Z];
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i], b = stops[i + 1], mid = (a + b) / 2, w = b - a - 1.6, rise = Math.min(3.0, w / 2);
      rib(f, T.m, mid, spring, w, rise, 1.3, T.c, { kind: kindA, top: h, t: 0.45 });
      f.box(T.m, 1.6, h - spring, 1.3, a + (i ? 0 : 0.4), spring, 0, T.c);
      if (i === stops.length - 2) f.box(T.m, 1.6, h - spring, 1.3, b - 0.4, spring, 0, T.c);
      // carved roundels in the spandrels
      if (w > 6) for (const e of [-1, 1]) { f.disc(T.m, mid + e * (w / 2 - 0.6), h - 1.1, 0.67, 0.55, T.c2); f.sweep('gilt', circle(mid + e * (w / 2 - 0.6), h - 1.1, 0.55, 20), PROF.bead(0.1, 0.08), '#ffffff', { closed: true, z: 0.65 }); }
    }
    f.run(T.m, -Z, Z, h - 0.5, RUN.cornice(0.6, 0.5), T.c, { z: 0.65 });
    f.run('gilt', -Z, Z, h - 0.62, RUN.rail(0.08, 0.06), '#ffffff', { z: 0.65 });
    for (const z of rows) {
      if (tw) grown(k, q * px, z, 0.75, spring + 0.1, 'strata', T.c, { flare: 1.5 }); else column(k, q * px, z, 0.62, spring, T.m, T.c, { band: T.band || 'gilt' });
      const lz = q > 0 ? z : -z;
      // shafts carrying the vault ribs
      f.lathe(T.m, [[0.3, 0], [0.26, 0.3], [0.24, h - spring - 0.4], [0.4, h - spring]], lz, spring, 0.75, T.c, { n: 12 });
      // aisle arch and wall pier
      const g = k.at(cx, 0, z); rib(g, T.m, 0, spring, aw - 1.4, 1.8, 0.9, T.c, { top: x => ah + archY(hd, x) + 0.05, t: 0.3 });
      const sd = q < 0 ? 0 : 1, wf = room.wall(sd), wx = room.lx(sd, z); pier(wf, wx, T.m, T.c, { w: 1.1, d: 0.7, h: spring }); room.take(sd, wx, 0.9);
      S.banner(f, lz, spring - 0.6, 1.5, 4.2, G.way, null, { z: 1.25 });
      for (const e of [-1, 1]) f.box('bronze', 0.05, 0.05, 0.7, lz + e * 0.6, spring - 0.6, 0.9, '#ffffff', { bevel: 0 });
    }
  }
  for (const z of rows) rib(k.at(0, 0, z), T.m, 0, h, nw - 0.3, nrise - 0.15, 0.8, T.c, { kind: kindA, top: x => top(x) + 0.1, t: 0.5 });
  // longitudinal ribs
  for (const i of [8, 16, 24]) s.box(T.m, 0.35, 0.3, Z * 2, head[i][0], h + head[i][1] - 0.3, 0, T.c, { shell: false });
  // end walls above the springing
  for (const sd of [2, 3]) pierced(room.wall(sd, true), T.wall, head.map(p => [p[0], h + p[1]]), sd === 3 && !tw ? [circle(0, h + 3.1, 2.5, 40)] : [], T.wc);
  W.box.h = h + 2;

  // windows in each bay
  for (const sd of [0, 1]) for (const z of [-pitch, 0, pitch]) {
    const f = room.wall(sd), x = room.lx(sd, z);
    if (T.use === 'maps') { niche(f, x, 2.2, 6, 6.4, T.m, T.c, { cell: z ? ART.map : ART.plains, kind: 'flat', d: 0.3, fw: 0.4 }); continue; }
    if (T.use === 'ruin' && z) { niche(f, x, 2.2, 4, 7, T.m, T.c, { back: 'blocks', bc: '#706860', d: 0.5, fw: 0.4 }); continue; }
    room.window(A, sd, room.lx(sd, z), 2.6, 3.4, 7.2, kind === 'spren' ? '#90a8ff' : '#ffe8d0', { beam: z <= 0, k: 0.04 });
  }
  for (const sd of [0, 1]) for (const z of [-(Z + rows[3]) / 2, (Z + rows[3]) / 2]) { const f = room.wall(sd), x = room.lx(sd, z); niche(f, x, 2, 3.6, 6.5, T.m, T.c, { cell: crop(T.art[z < 0 ? 0 : 1], 0.22, 0, 0.78, 1), d: 0.4, fw: 0.35, kind: kindA }); room.take(sd, x, 2.4); }
  trim(room, T.m, T.c, { skirt: [0.5, 0.16], cornice: [0.6, 0.5], top: ah, rail: [1.5, 0.14, 0.16], sides: [0, 1] });
  trim(room, T.m, T.c, { skirt: [0.5, 0.16], cornice: [0.6, 0.5], rail: [1.5, 0.14, 0.16], sides: [2, 3] });
  panels(room, T.m, T.c, { h: 1.5, pitch: 2, inset: 'marble', ic: T.c2 });

  // the throne end
  const nf = room.wall(3);
  if (!tw) {
    Fu.porthole(B, W.room, 3, 0, h + 3.1, 2.5, '#ffe8d0', { glass: stained(1.3), mat: T.m, col: T.c, depth: 0.5, fw: 0.5, fd: 0.3, n: 40 });
  }
  for (const q of [-1, 1]) { column(k, q * 5.2, -Z + 0.9, 0.5, 9, T.m, T.c); S.tapestry(nf, q * 7.4, 3, 2.6, ART.tap[G.way], { h: 5.5 }); niche(nf, q * (px + aw / 2), 2, 3.4, 6, T.m, T.c, { cell: crop(ART.land[q > 0 ? 0 : 2], 0.28, 0, 0.72, 1), d: 0.4, fw: 0.3 }); }
  rib(k.at(0, 0, -Z + 0.9), T.m, 0, 9, 9.6, 2.6, 1.2, T.c, { top: 12, t: 0.4, kind: kindA });
  k.box(T.m, 12, 0.5, 1.8, 0, 12, -Z + 0.9, T.c);
  for (const q of [-1, 1]) k.box(T.m, 1.2, 3, 1.2, q * 5.4, 9, -Z + 0.9, T.c);
  S.hanging(nf, 0, 10.5, 9, 10.5, shade(mix(G.cloth, '#3a302a', 0.3), 0.8), { z: 0.2, folds: 22, depth: 0.12 });
  for (let i = 0; i < 3; i++) k.box(T.m, 10 - i * 1.2, 0.2, 3.6 - i * 0.5, 0, i * 0.2, -Z + (3.6 - i * 0.5) / 2, i % 2 ? T.c : shade(T.c, 0.9));
  if (T.use === 'maps') { F.warTable(k.at(0, 0.6, 0), 0, -Z + 1.7, T.chart, 1.5); }
  else if (T.use === 'temple') k.put('altar', 0, 0.6, -Z + 1.6, 0, 1.6, G.cloth);
  else if (T.use === 'council') for (let i = -2; i <= 2; i++) k.put(i ? 'armchair' : 'throne', i * 1.5, 0.6, -Z + 1.4 + Math.abs(i) * 0.2, -i * 0.15, i ? 1.3 : 1.2, G.cloth);
  else { k.put('throne', 0, 0.6, -Z + 1.6, 0, 1.5, G.cloth); for (const q of [-1, 1]) k.put('armchair', q * 2.4, 0.6, -Z + 1.5, -q * 0.2, 1.3, G.cloth); }
  for (const q of [-1, 1]) F.stand(room, k, q * 4.2, -Z + 3.2, ['#ffd8b0', 20, 14]);
  if (T.use === 'maps' || T.use === 'temple') S.painting(nf, 0, 4.2, 5, T.use === 'maps' ? T.chart : ART.mosaic, { z: 0.45, crest: true });
  if (T.bells) for (const q of [-1, 1]) for (const z of [-pitch, 0, pitch]) F.hang(room, 'bell', q * (px + aw / 2), 7.5, z, ah + arise, 1.4);
  // entrance
  door(room, 2, 0, { w: 4, h: 6.5, kind: kindA, m: T.m, c: T.c, lc: '#6a4a38' });
  for (const q of [-1, 1]) { S.tapestry(room.wall(2), q * 6, 3, 3, ART.tap[G.way], { h: 5.5 }); column(k, q * 3.6, Z - 0.8, 0.45, 7.5, T.m, T.c); }
  k.box(T.m, 9, 0.7, 1.6, 0, 7.5, Z - 0.8, T.c);

  // floor
  s.ring('medallion', 0, 0.008, 0, 6, '#a89c90', { cell: ART.medallion, k: 0.975, n: 64 }); s.ring('marble', 0, 0.008, 0, 6.5, T.c2, { r0: 6, n: 64 }); W.rugs.push([0, 0, 6, 6]);
  const inlaid = mix(T.c2, T.fl, 0.45);
  for (const q of [-1, 1]) { s.floor('marble', q * px, 0.006, 0, 2.4, Z * 2, inlaid); s.floor('marble', q * (px - 1.4), 0.006, 0, 0.12, Z * 2, T.c2); }
  border(s, 'marble', 0, 0, nw - 4, Z * 2 - 8, 0.3, inlaid); border(s, 'marble', 0, 0, nw - 5, Z * 2 - 9, 0.08, T.c2);
  for (const z of [-pitch * 1.5, pitch * 1.5]) for (const q of [-1, 1]) { s.ring('marble', q * 4.8, 0.007, z, 1.3, inlaid, { r0: 1.0 }); s.ring('marble', q * 4.8, 0.007, z, 0.6, inlaid); }
  S.runner(room, 0, -Z + 3.6, -6.6, 3.4, G.way); S.runner(room, 0, 6.6, Z - 0.5, 3.4, G.way);

  for (const z of [-pitch, 0, pitch]) F.hang(room, 'chandelier', 0, 9, z, h + nrise, 2.2, ['#ffd8a0', 60, 30]);
  for (const o of L.solids) {
    if (o.model === 'statue') k.put('statue', o.x, 0, o.z, o.ry);
    if (o.model === 'brazier') { k.put('brazier', o.x, 0, o.z, 0, 1.2); fire(room, k.at(o.x, 0, o.z), 0, 1.35, 0, { d: 16 }); }
  }
  const feast = T.use === 'feast' || (!L.site && L.seed % 3 === 1);
  for (const sd of [0, 1]) {
    const f = room.wall(sd);
    for (const z of [-pitch, 0, pitch]) {
      const x = room.lx(sd, z);
      if (feast && (k.fine || z)) { f.put('feast', x, 0, 2.2, 0, 1, G.cloth); for (let i = 0; i < 5; i += k.fine ? 1 : 2) f.put('chair', x - 1.8 + i * 0.9, 0, 1.2, 0, 1, G.cloth); }
      else if (T.use === 'maps') { F.warTable(f, x, 2.0, z ? ART.map : ART.plains, 1.2); for (const e of [-1, 1]) { f.put('scrolls', x + e * 2.2, 0, 1.2, e, 1.3); f.put('lectern', x + e * 2.4, 0, 2.6, -e * 0.5); } }
      else if (T.use === 'council') { F.warTable(f, x, 2.0, T.chart, 1.2); for (const e of [-1, 0, 1]) f.put('armchair', x + e * 1.1, 0, 0.8, 0, 1.1, G.cloth); }
      else if (T.use === 'temple') { f.put('altar', x, 0, 1.3, 0, 1.1, G.cloth); for (const e of [-1, 1]) f.put('stonebench', x + e * 1.3, 0, 3.0); }
      else if (T.use === 'ruin') { f.put('supplies', x - 1, 0, 1.2, 0.3, 1.2); f.put('sacks', x + 1.2, 0, 1.5); f.put('rocks', x + 0.5, 0, 2.8, z, 1.2); }
      else { f.put('sofa', x, 0, 1.0, 0, 1.15, G.cloth); for (const e of [-1, 1]) f.put('sidetable', x + e * 1.8, 0, 0.9, 0, 1.2); }
      for (const e of k.fine ? [-1, 1] : [1]) f.put(T.use === 'ruin' ? 'rocks' : T.use === 'maps' || T.use === 'council' ? 'armour' : 'planter', x + e * 3.6, 0, 1.0, e * 0.3, 1.3, G.cloth);
    }
    for (const z of [-(Z + rows[3]) / 2, (Z + rows[3]) / 2]) { const x = room.lx(sd, z); f.put('statue', x, 0, 1.4); if (k.fine) for (const e of [-1, 1]) f.put('urn', x + e * 2.4, 0, 0.9, 0, 1.2); }
  }
  // rills of water run beside the king's way
  if (feast) for (const q of [-1, 1]) for (const [a, b] of [[-Z + 4, -7], [7, Z - 1]]) { s.floor('marble', q * 2.6, 0.01, (a + b) / 2, 0.9, b - a, '#4a4440'); s.floor('glaze', q * 2.6, 0.014, (a + b) / 2, 0.6, b - a - 0.3, '#1e3a48'); }
  if (feast) for (const z of rows) S.swag(k, [-px, spring + 0.5, z], [px, spring + 0.5, z], 2.2, 1.4, G.cloth);
  for (const q of [-1, 1]) { k.put('statue', q * 7.4, 0, -Z + 1.6); k.put('planter', q * 6, 0, Z - 1.5, 0, 1.4); }
  dressAs(W, { floor: ['stain'], n: 4, pile: [] });
  W.skipDress = (x, z) => Math.abs(x) < px + 1.5;
  room.close();
}

// ------------------------------------------------------------------ Urithiru gallery
async function tower(W, L, B, K, G) {
  await loadSurfaces([...BASE, 'strata', 'flags', 'medallion', 'inlay']);
  const R = G.R, h = 12;
  // what part of the tower this is
  const use = G.is(/breakaway|market|jez/i) ? 'market' : G.is(/occup|invasion|invad/i) ? 'held' : G.is(/basement|beneath|depths|lower|library/i) ? 'deep' : G.is(/oathgate/i) ? 'gate' : G.is(/infirmary|laundry/i) ? 'ward' : ['hall', 'market', 'garden', 'hall'][G.n % 4];
  const [c, wc, fc, vein] = { held: ['#b8a8a4', '#a89898', '#908480', '#a02818'], deep: ['#b0a498', '#a89c90', '#948878', '#8a5a20'], gate: ['#d8d0c8', '#d0c8c0', '#b0a498', '#3a78b0'] }[use] || [['#d8cabc', '#d0c4b8', '#b0a090', '#7a3a20'], ['#c8c0b0', '#c0b8a8', '#a49a8c', '#8a6020'], ['#d8c0b0', '#ccb4a4', '#ac9a8c', '#7a3a20']][G.v];
  const room = open(W, L, B, K, G, { h, wall: 'strata', wc, floor: 'flags', fc, vault: true, open: true, view: 0, win: { kind: 'round', mat: 'strata', col: c, bars: 'bronze', prof: 'ogee', key: false, lead: 0, lights: 1, transoms: 0, splay: 0.3, depth: 0.8, apron: false } });
  const { X, Z, k, s } = room, px = L.hx * 0.68, rows = [-0.7, -0.7 / 3, 0.7 / 3, 0.7].map(q => q * L.hz), pitch = rows[1] - rows[0];
  const rise = 7, top = vault(room, 'strata', wc, rise, { n: 36 }); W.box.h = h + 3;
  for (const z of rows) {
    for (const q of [-1, 1]) {
      grown(k, q * px, z, 0.95, h + 0.4, 'strata', c, { flare: 2.6, lobes: 7, twist: 0.18 });
      k.lathe('bronze', [[1.08, 0], [1.14, 0.08], [1.14, 0.3], [1.08, 0.38]], q * px, 3.2, z, '#ffffff', { n: 28 });
      // garnet veins of light in the column
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + 0.3; k.box('glow', 0.07, 0.5, 0.07, q * px + Math.cos(a) * 1.14, 3.14, z + Math.sin(a) * 1.14, vein); }
      const g = k.at(q * (px + (X - px) / 2), 0, z); rib(g, 'strata', 0, h - 3, X - px - 1.6, 2.6, 1.2, c, { top: x => top(x + q * (px + (X - px) / 2)) + 0.2, t: 0.5, prof: 'ogee' });
      const sd = q < 0 ? 0 : 1; grown(room.wall(sd), room.lx(sd, z), 0.2, 0.8, h, 'strata', c, { flare: 1.8 });
    }
    rib(k.at(0, 0, z), 'strata', 0, h, px * 2 - 2, rise - 0.8, 1.4, c, { top: x => top(x) + 0.2, t: 0.6, prof: 'ogee' });
  }
  // the open end: a screen of tall arches
  const ef = k.at(0, 0, -Z), nA = 5, aw = (X * 2) / nA;
  for (let i = 0; i <= nA; i++) { const x = -X + i * aw; grown(k, x, -Z, 0.8, h - 2.5, 'strata', c, { flare: 1.5 }); k.box('strata', 1.8, top(Math.max(-X + 0.9, Math.min(X - 0.9, x))) - h + 3.6, 1.6, x, h - 2.6, -Z, c); }
  for (let i = 0; i < nA; i++) rib(ef, 'strata', -X + (i + 0.5) * aw, h - 2.6, aw - 1.8, 3.4, 1.6, c, { top: x => top(x) + 1, t: 0.5, prof: 'ogee' });
  balustrade(ef, -X, X, 0, 0.3, 'marble', '#c8b8a8', { h: 1.1 });
  s.floor('flags', 0, -0.02, -Z - 3, X * 2, 6, '#a89888');
  for (let i = 0; i < 3; i++) { const x = (i - 1) * 9; K.beamOf(W, [x + 3, 10, -Z], [x - 1, 0, -Z + 16], 2.2, 4, '#ffe0b8', 0.008); }

  // bays along the walls: passages, murals and tall slits in turn
  const mids = [-pitch * 2, -pitch, 0, pitch, pitch * 2].map(z => Math.max(-Z + 4.5, Math.min(Z - 4.5, z)));
  for (const sd of [0, 1]) mids.forEach((z, i) => {
    const f = room.wall(sd), x = room.lx(sd, z), t = (i + sd + G.v) % 3, edge = i === 0 || i === 4;
    if (edge) { niche(f, x, 1.5, 3, 6, 'strata', c, { cell: crop(ART.relief, 0.25, 0, 0.75, 1), bc: '#d8c8b8', d: 0.4, fw: 0.4 }); return; }
    if (t === 0) { door(room, sd, x, { w: 3.6, h: 5.5, m: 'strata', c, open: true, depth: 0.8, beyond: { len: 14, bend: 3, glow: '#5a3a20' } }); for (const e of [-1, 1]) S.banner(f, x + e * 3.8, 7.5, 1.6, 4.5, G.way, null, { z: 0.3 }); }
    else if (t === 1) { niche(f, x, 1.2, 7, 7.5, 'strata', c, { cell: [ART.radiants, ART.fresco, ART.mosaic][(i + sd) % 3], bc: '#d8d0c8', d: 0.5, fw: 0.5 }); if (use === 'hall') f.box('strata', 6, 0.5, 0.8, x, 0, 0.5, c, { bevel: 0.08 }); }
    else if (use === 'deep') { for (const e of [-3, 0, 3]) { niche(f, x + e, 1.5, 1.6, 5, 'strata', c, { cell: crop(ART.drawers, 0.33, 0, 0.67, 1), d: 0.4, fw: 0.3 }); } }
    else { for (const e of [-2.6, 0, 2.6]) room.window(A, sd, x + e, e ? 2.5 : 1.8, 1.2, e ? 5 : 6.4, '#ffe8c8', { beam: !e, k: 0.03, pad: 0.3 }); }
    if (i % 2) K_(room, f, x, 5, 2.5, use === 'held' ? '#ff9070' : '#ffc890', 40, 26);
    // upper gallery
    f.box('strata', pitch - 2, 0.5, 1.6, x, 9.4, 0.8, c, { bevel: 0.1 });
    for (const e of [-4, 0, 4]) corbel(f, 'strata', x + e, 9.4, 0.6, 1.0, 1.4, c);
    balustrade(f, x - pitch / 2 + 1, x + pitch / 2 - 1, 9.9, 1.4, 'marble', '#c0b0a0', { h: 1, pitch: 0.5 });
  });
  trim(room, 'strata', c, { skirt: [0.6, 0.25], cornice: [0.8, 0.7], cove: true });
  // the inner end
  door(room, 2, 0, { w: 6, h: 9, m: 'strata', c, open: true, depth: 1, beyond: { len: 24, glow: '#6a4a2a' } });
  for (const q of [-1, 1]) { const f = room.wall(2); niche(f, q * 8, 2, 4.5, 7, 'strata', c, { cell: crop(q > 0 ? ART.radiants : ART.fresco, 0.18, 0, 0.82, 1), d: 0.4, fw: 0.4 }); S.banner(f, q * 13.5, 9, 2.2, 6, G.way); }
  room.wall(2).disc('art', 0, h + 2.8, 0.03, 2.6, '#e0d8d0', { cell: ART.rose }); room.wall(2).sweep('bronze', circle(0, h + 2.8, 2.6, 40), PROF.bead(0.4, 0.3), '#ffffff', { closed: true });

  // floor
  for (const z of [-pitch, pitch]) { s.ring('medallion', 0, 0.008, z, 5.5, '#a89c90', { cell: ART.medallion, k: 0.975, n: 64 }); s.ring('marble', 0, 0.008, z, 6.1, '#6a5444', { r0: 5.5, n: 64 }); W.rugs.push([0, z, 5.5, 5.5]); }
  s.floor('inlay', 0, 0.005, 0, 5, Z * 2, '#8a7a6c');
  for (const q of [-1, 1]) { s.floor('marble', q * 2.7, 0.006, 0, 0.4, Z * 2, '#6a5444'); s.floor('flags', q * px, 0.006, 0, 3, Z * 2, '#6e6054'); for (const e of [-1.7, 1.7]) s.floor('marble', q * px + e, 0.006, 0, 0.12, Z * 2, '#5a4a3e'); }
  for (const o of L.solids) { if (o.model === 'planter') k.put('planter', o.x, 0, o.z, o.ry, 1.4); if (o.model === 'brazier') { k.put('brazier', o.x, 0, o.z, 0, 1.2); fire(room, k.at(o.x, 0, o.z), 0, 1.35, 0); } }
  // the tower is being settled again: stores, lamps and places to rest along the walls
  for (const sd of [0, 1]) mids.forEach((z, i) => {
    if (i === 0 || i === 4) return; const f = room.wall(sd), x = room.lx(sd, z), t = (i + sd + G.v) % 3;
    for (const e of [-1, 1]) F.stand(room, f, x + e * 5.2, 0.8);
    const at = (n, dx, dz, ry = 0, sc = 1, tint) => f.put(n, x + dx, 0, dz, ry, sc, tint), flanks = t === 0 ? [-3.8, 3.8] : [-2.6, 2.6];
    if (use === 'market') { flanks.forEach((e, j) => at('stall', e, 1.3, 0, 1.1, ['#8a4a3a', '#4a6a7a', '#8a7a4a', '#5a6a4a'][(i + j + sd) % 4])); if (t) at('kegs', 0, 1.2); }
    else if (use === 'held') { flanks.forEach(e => at('rack', e, 1.0, 0, 1.2, '#6a2a20')); if (t) { at('supplies', 0, 1.3, 0, 1.2); } else at('crystals', 0, -3, 0, 1.5, '#ff5040'); }
    else if (use === 'ward') { if (t) for (const e of [-3, -1, 1, 3]) at('cot', e, 1.9, 0, 1.1, '#7a8a8a'); else flanks.forEach(e => at('apothecary', e, 0.8)); }
    else if (use === 'deep') { flanks.forEach(e => at('supplies', e, 1.2, e)); if (t) at('workbench', 0, 1.4); }
    else if (use === 'garden') { for (const e of t ? [-3.5, 0, 3.5] : flanks) { at('planter', e, 1.3, e, 1.5); at('pot', e + 1.2, 1.0, e, 1.2); } }
    else if (use === 'gate') { flanks.forEach(e => at('statue', e, 1.3, 0, 1.2)); }
    else if (t === 0) { at('supplies', 3.8, 1.0); at('sacks', -3.9, 0.9, 0.5); }
    else if (t === 1) { for (const e of [-1, 1]) at('planter', e * 4.2, 1.0, e, 1.3); }
    else { at('stonebench', -1.3, 1.0); at('stonebench', 1.3, 1.0); }
  });
  if (use === 'market') for (const z of [-pitch, 0, pitch]) for (const e of [-3, 3]) S.swag(k, [-px, 10, z + e], [px, 10, z + e], 2.5, 1.6, R.pick(['#8a4a3a', '#4a6a7a', '#8a7a4a']));
  if (use === 'held') for (const z of rows) for (const q of [-1, 1]) S.banner(k.at(q * px, 0, z, -q * Math.PI / 2), 0, 9.5, 1.8, 4.5, 1, '#a08080', { z: 1.5 });
  if (use === 'gate') { s.ring('crystal', 0, 0.012, -pitch, 6.3, '#4080c0', { r0: 6.15, n: 64 }); K_(room, k, 0, 4, -pitch, '#80b0ff', 50, 26); }
  for (const q of [-1, 1]) K_(room, k, q * 8, 6, 0, '#ffd0a0', 40, 30);

  const far = await groundMat('cliff', null, { far: true }); K.mountains(W, far, { r0: 150, h: 260, seed: 8, base: -160, color: '#a8a8b8' }); K.mist(W, -60, 3000, 0.9, 0.002);
  dressAs(W, { floor: ['crack2', 'stain'], n: 8, flat: [], pile: [] });
  W.skipDress = (x, z) => Math.abs(x) < 12;
  room.close();
}

// ------------------------------------------------------------------ library
/** A run of shelving in frame f, from x0 to x1. */
function stacks(f, x0, x1, y, h, { m = 'timber', c = '#7a5a44', d = 0.45, bay = 1.6, row = 0.46, fill = 'books', R, empty = 0, coarse } = {}) {
  const L = x1 - x0, n = Math.max(1, Math.round(L / bay)), w = L / n, cx = (x0 + x1) / 2, rows = Math.max(1, Math.floor((h - 0.4) / row)), rh = (h - 0.4) / rows;
  f.face(m, cx, y, 0.03, L, h, shade(c, 0.5));
  f.box(m, L, 0.22, d + 0.04, cx, y, (d + 0.04) / 2, shade(c, 0.85));
  f.box(m, L + 0.1, 0.18, d + 0.1, cx, y + h - 0.18, (d + 0.1) / 2, c, { bevel: 0.03 });
  for (let i = 0; i <= n; i++) f.box(m, 0.09, h - 0.4, d, Math.min(x1 - 0.045, Math.max(x0 + 0.045, x0 + i * w)), y + 0.22, d / 2, c, { bevel: 0.012 });
  if (fill === 'drawers') { const t = Math.max(1, Math.round((h - 0.4) / w)); for (let i = 0; i < n; i++) for (let j = 0; j < t; j++) f.pic(ART.drawers, x0 + (i + 0.5) * w, y + 0.22 + (j * (h - 0.4)) / t, d - 0.08, w - 0.09, (h - 0.4) / t, '#d0c8c0'); return; }
  for (let r = 0; r < rows; r++) {
    const yy = y + 0.22 + r * rh; if (r) f.box(m, L, 0.04, d - 0.02, cx, yy - 0.04, d / 2, c, { bevel: 0 });
    for (let i = 0; i < n; i++) {
      if (empty && R() < empty) continue;
      const bx = x0 + i * w + 0.045, bw = w - 0.09, q = Math.floor(R() * 4), u = R() * 3, sc = 1 / (rh * 4.2);
      // books stand in runs of differing depth
      const parts = f.fine && !coarse ? 3 : 1;
      for (let p = 0; p < parts; p++) { const a = bx + (p * bw) / parts, b = a + bw / parts, z = d - 0.06 - R() * 0.07, hh = rh - 0.04;
        f.grid('books', 1, 1, (ii, jj) => [ii ? b : a, yy + jj * hh, z, u + ((ii ? b : a) - bx) * sc, (q + 1 - jj) / 4, jj ? 0.75 : 1], shade('#e0c8b0', R.range(0.6, 0.95)), { raw: true, lim: -0.03 }); }
    }
  }
}

async function library(W, L, B, K, G) {
  const tw = W.site.kind === 'tower', R = G.R;
  const use = tw ? (G.is(/navani|laborator|scholar/i) ? 'lab' : G.is(/empty/i) ? 'empty' : 'archive') : G.is(/veil|kharbranth|palanaeum|conclave/i) ? 'veil' : G.is(/indicium|yeddaw|azir/i) ? 'indicium' : G.is(/command|camp|plateau/i) ? 'command' : G.is(/catacomb/i) ? 'veil' : 'house';
  const deep = use === 'veil', stone = tw || deep;
  await loadSurfaces([...BASE, 'books', 'medallion', ...(tw ? ['strata', 'flags'] : deep ? ['blocks', 'inlay'] : use === 'indicium' ? ['inlay'] : ['parquet'])]);
  const T = tw ? { wall: 'strata', wc: '#c8bcae', floor: 'flags', fc: '#a89a8a', m: 'strata', c: '#c0b0a0', wood: '#6a5040', way: 0 }
    : deep ? { wall: 'blocks', wc: '#a89c90', floor: 'inlay', fc: '#80766e', m: 'marble', c: '#b0a498', wood: '#5a4034', way: 3 }
    : use === 'indicium' ? { wall: 'plaster', wc: '#c8a888', floor: 'inlay', fc: '#8a7a68', m: 'timber', c: '#6a4632', wood: '#6a4632', way: 3 }
    : { wall: 'plaster', wc: '#c0b098', floor: 'parquet', fc: '#a89888', m: 'timber', c: '#7a5a44', wood: '#7a5a44', way: G.place ? G.way : 1 };
  const tiers = deep ? (W.q.detail > 1 ? 4 : 3) : 2, gy = 4.4, h = deep ? gy * tiers + 0.6 : 9.5;
  const room = open(W, L, B, K, G, { h, grow: 1.6, wall: T.wall, wc: T.wc, floor: T.floor, fc: T.fc, ground: stone ? 'ashlar' : 'planks', vault: true, view: use === 'command' ? 2 : 3, chart: use === 'command' ? ART.plains : ART.map, win: { kind: use === 'indicium' ? 'point' : 'round', mat: T.m, col: T.c, bars: 'timber', bc: '#4a3828', lights: 4, tracery: !tw, depth: 0.7, splay: 0.25, fw: 0.4 } });
  const { X, Z, k, s } = room, rise = 4.5, top = vault(room, T.wall, T.wc, rise); W.box.h = Math.min(h + 1.5, 12);
  const fill = tw ? 'drawers' : 'books', st = { m: stone ? 'timber' : T.m, c: tw ? T.c : T.wood, R, fill, empty: use === 'empty' ? 0.9 : 0.02 }; if (tw) st.m = 'strata';
  const ribs = [-12, -4, 4, 12], lv = i => [i * gy, i === tiers - 1 ? h - i * gy - 0.6 : gy - 0.3];
  for (const z of ribs) { rib(k.at(0, 0, z), T.m, 0, h, X * 2 - 0.4, rise - 0.2, 0.7, T.c, { top: x => top(x) + 0.1, t: 0.4 }); for (const sd of [0, 1]) pier(room.wall(sd), room.lx(sd, z), T.m, T.c, { w: 0.9, d: 0.8, h, flutes: !stone }); }
  if (!stone) for (const x of [-8, 0, 8]) s.box('timber', 0.3, 0.3, Z * 2, x, top(x) - 0.3, 0, T.c, { shell: false });
  // the great window; underground, a door or a mural
  const nf = room.wall(3);
  if (deep) { door(room, 3, 0, { w: 4.4, h: 7, m: 'marble', c: T.c, leaf: 'iron', lc: '#b0b0b0', depth: 0.6 }); for (let i = 2; i < tiers; i++) niche(nf, 0, i * gy + 0.4, 5, 3.4, 'marble', T.c, { kind: 'flat', cell: crop(i % 2 ? ART.fresco : ART.radiants, 0, 0.15, 1, 0.83), d: 0.3, fw: 0.3 }); }
  else if (!tw) room.window(A, 3, 0, 1.0, 5, 7.6, '#c8d8ff', { k: 0.04, rise: 2.5 });
  else niche(nf, 0, 1, 6.4, 7.2, 'strata', T.c, { cell: crop(use === 'lab' ? ART.mosaic : ART.radiants, 0.06, 0, 0.94, 1), d: 0.5, fw: 0.5 });
  door(room, 2, 0, { w: 2.6, h: 3.6, m: T.m, c: T.c, lc: T.wood });
  const edges = [-Z + 0.5, ...ribs, Z - 0.5];
  for (const sd of [0, 1]) {
    const f = room.wall(sd);
    for (let t = 0; t < tiers; t++) { const [y, hh] = lv(t); for (let i = 0; i < edges.length - 1; i++) stacks(f, edges[i] + 0.6, edges[i + 1] - 0.6, y, hh, t > (k.fine ? 1 : 0) ? { ...st, coarse: true } : st); if (t) gallery(f, -Z, Z, y, T, t > (k.fine ? 1 : 0)); }
  }
  for (const sd of [2, 3]) { const f = room.wall(sd), g = sd === 3 ? 4.2 : 2.6; for (const q of [-1, 1]) { const [a, b] = q < 0 ? [-X + 2, -g] : [g, X - 2]; for (let t = 0; t < tiers; t++) { const [y, hh] = lv(t); stacks(f, a, b, y, hh, t > 1 ? { ...st, coarse: true } : st); if (t) gallery(f, q < 0 ? -X + 1.8 : g, q < 0 ? -g : X - 1.8, y, T, t > 1); } } }
  S.painting(room.wall(2), 0, 5.2, 3.4, tw ? ART.land[2] : deep ? ART.king : use === 'indicium' ? ART.mosaic : ART.port[3], { crest: !tw });
  trim(room, T.m, T.c, { skirt: null, cornice: [0.5, 0.45] });
  // freestanding cases on the layout's solids
  const lab = use === 'lab';
  L.solids.forEach((o, i) => {
    const f = k.at(o.x, 0, o.z, o.ry);
    if (o.model === 'shelf') {
      if (lab && i % 3 === 0) { f.put('engine', 0, 0, 0, 0, 1.1); K_(room, f, 0, 3, 1.5, '#ff9070', 20, 14); return; }
      if (use === 'command' && i % 2) { F.warTable(f, 0, 0, ART.plains); f.put('scrolls', 1.6, 0, 0); return; }
      for (const r of [0, Math.PI]) stacks(f.at(0, 0, 0, r), -1.3, 1.3, 0, 3, { ...st, fill: use === 'empty' ? 'books' : tw && i % 2 ? 'drawers' : 'books', m: 'timber', c: T.wood, d: 0.4, bay: 1.3 });
      for (const e of [-1, 1]) f.box('timber', 0.12, 3.1, 0.95, e * 1.33, 0, 0, T.wood, { bevel: 0.02 });
      f.box('timber', 2.9, 0.12, 1.05, 0, 3.05, 0, T.wood, { bevel: 0.03 });
      W.feet.push({ x: o.x, z: o.z, hx: 0.45, hz: 1.3, k: 0.6 });
      if (use !== 'empty') { f.put(R() < 0.5 ? 'books' : 'scrolls', 1.8, 0, 0.1, R() * 3); if (R() < 0.5) f.put('lectern', -1.95, 0, 0.3, 0.4); }
    } else { f.put(o.model === 'desk' ? (lab ? 'workbench' : 'desk') : 'reading', 0, 0, 0, 0, 1.1); f.put('chair', -0.2, 0, 1.0, Math.PI + 0.2, 1, G.cloth); f.put('chair', 0.5, 0, -1.0, 0.1, 1, G.cloth); f.put('books', 1.5, 0, 0.2, 0.5); f.put('folio', -1.6, 0, 0.6, 1); }
  });
  for (const sd of [0, 1]) {
    const f = room.wall(sd);
    for (const z of [-8, 0, 8]) {
      const x = room.lx(sd, z);
      if (deep) { // reading alcoves of the Veil
        f.put('reading', x, 0, 1.8); for (const e of [-1, 1]) { f.put('chair', x + e * 1.7, 0, 1.8, -e * Math.PI / 2, 1, G.cloth); S.hanging(f, x + e * 3.0, gy - 0.5, 0.9, gy - 0.6, '#5a3a4a', { z: 1.7 }); }
        continue;
      }
      if (!tw) f.put('ladder', x + 1.8, 0, 0.45);
      if (use === 'command') F.warTable(f, x - 0.8, 1.9, ART.plains); else f.put(lab ? 'workbench' : 'desk', x - 1, 0, 1.8);
      f.put('chair', x - 1, 0, 2.75, Math.PI, 1, G.cloth); if (use !== 'empty') f.put('books', x - 2.7, 0, 1.0, z);
    }
    for (const z of ribs) F.stand(room, f, room.lx(sd, z), 1.4, Math.abs(z) < 5 ? ['#ffd0a0', 18, 14] : null);
  }
  for (const q of [-1, 1]) { k.put(lab ? 'engine' : deep ? 'statue' : 'armillary', q * 3.6, 0, -Z + 1.6, 0, lab ? 1 : deep ? 1.1 : 1.4); if (!deep) k.put('scrolls', q * 5.4, 0, -Z + 1.2, 0, 1.2); }
  for (const z of [-10, 0, 10]) F.hang(room, 'chandelier', 0, 6.8, z, h + rise, 1.5, ['#ffd0a0', 40, 24]);
  if (deep) for (const z of [-10, 10]) K_(room, k, 0, 14, z, '#ffd0a0', 60, 30);
  if (stone) { s.ring('medallion', 0, 0.008, 0, 4.5, '#a89c90', { cell: ART.medallion, k: 0.975 }); W.rugs.push([0, 0, 4.5, 4.5]); border(s, 'marble', 0, 0, 13, Z * 2 - 8, 0.3, '#3e342c'); }
  else { rug(room, 0, 0, 6, 8.2, { way: T.way, cell: use === 'indicium' ? ART.rug2[2] : undefined }); S.runner(room, 0, 5, Z - 1, 2.6, T.way); S.runner(room, 0, -Z + 4, -5, 2.6, T.way); }
  dressAs(W, { floor: ['stain'], n: 5, pile: use === 'empty' ? [] : ['books'] });
  W.skipDress = (x, z) => Math.abs(x) > X - 1.2 || Math.abs(z) > Z - 1.2;
  room.close();
}
function gallery(f, a, b, y, T, coarse) {
  const L = b - a, cx = (a + b) / 2; f.box(T.m, L, 0.3, 1.8, cx, y - 0.3, 0.9, T.c, { bevel: 0.03 });
  f.run(T.m, a, b, y - 0.5, RUN.cornice(0.5, 0.15), shade(T.c, 1.05), { z: 1.8 });
  if (coarse) { f.box('timber', L, 0.1, 0.2, cx, y + 0.95, 1.65, T.wood, { bevel: 0 }); for (let x = a; x <= b; x += 1.2) f.box('timber', 0.08, 0.95, 0.08, x, y, 1.65, T.wood, { bevel: 0 }); return; }
  for (let x = a + 1; x < b - 0.5; x += 3.4) corbel(f, T.m, x, y - 0.3, 0.25, 0.9, 1.5, T.c);
  balustrade(f, a, b, y, 1.65, 'timber', T.wood, { h: 1.05, pitch: 0.4 });
}

// ------------------------------------------------------------------ tavern
async function tavern(W, L, B, K, G) {
  const tw = W.site.kind === 'tower', fine = G.is(/winehouse|wine/i), R = G.R;
  await loadSurfaces([...BASE, 'boards', 'blocks', ...(tw ? ['strata', 'flags'] : []), ...(fine ? ['parquet'] : [])]);
  const wood = fine ? '#6a4a38' : '#7a5c44', wall = tw ? 'strata' : fine ? 'plaster' : 'blocks', wc = tw ? '#c8bcae' : fine ? '#b8a48c' : '#b0a494';
  const room = open(W, L, B, K, G, { h: 5, grow: 0.8, wall, wc, floor: tw ? 'flags' : fine ? 'parquet' : 'boards', fc: fine || tw ? '#a89888' : '#8c847e', ground: 'planks', view: 2, breast: [tw ? 'strata' : 'blocks', '#a89c90'], win: { kind: fine ? 'round' : 'flat', mat: 'timber', col: wood, bars: 'timber', bc: '#4a3828', shutters: fine ? null : '#5a4a3c', apron: false } });
  const { X, Z, h, k, s } = room;
  for (const o of L.solids) {
    const [side, x0] = room.sideOf(o), f = room.wall(side), len = side < 2 ? Z : X;
    if (o.model === 'bar') { const x = Math.max(-len + 3, Math.min(len - 3, x0)); F.back(f, 'bar', x); for (let i = -2; i <= 2; i++) f.put('stool', x + i * 1.0, 0, 3.0); room.take(side, x, 2.9); K_(room, f, x, 3, 3, '#ffb070', 20, 14); }
    else if (o.model === 'hearth') { F.GROUP[tw ? 'heater' : 'hearth2'][1](room, f, x0); room.take(side, x0, 1.9); }
    else if (o.model === 'barrels') F.place(room, side, x0, 'kegs');
    else {
      const x = x0; f.put(fine ? 'winetable' : 'taverntable', x, 0, 1.6, R() * 3, 1.15);
      for (const a of fine ? [-1.6, 0, 1.6] : [-1.6, 1.6, 2.5]) f.put(fine ? 'armchair' : a > 2 ? 'stool' : 'stoolchair', x + Math.sin(a) * 1.2, 0, 1.6 - Math.cos(a) * 1.2, -a, 1, G.cloth);
      if (fine) S.painting(f, x, 1.8, 1.6, F.pic(room), { z: 0.03 }); else F.back(f, 'bench', x, { gap: 0.15 });
      room.take(side, x, 1.7);
    }
  }
  const dx = room.near(2, 3, 1.6, 10) ?? 0; door(room, 2, dx, { w: 1.8, h: 3, kind: 'round', m: tw ? 'strata' : 'blocks', c: '#b0a494', lc: wood, fit: 'iron' });
  let ceil = h;
  if (tw) { const top = vault(room, 'strata', '#a89c90', 2.2); ceil = h + 2.2; for (const z of [-8, 0, 8]) rib(k.at(0, 0, z), 'strata', 0, h - 0.8, X * 2 - 1, 3, 0.8, wc, { top, t: 0.35, prof: 'ogee' }); W.room.vault = true; }
  else {
    ceiling(room, 'boards', '#70645a', { coffer: [4.5, 3.2], bc: wood, bw: 0.4, bd: 0.45 });
    for (const sd of [0, 1]) for (let z = -Z + 3.2; z < Z - 2; z += 3.2) { const x = room.lx(sd, z), f = room.wall(sd); corbel(f, 'timber', x, h - 0.45, 0.3, 0.9, 0.9, wood); if (room.free(sd, x, 0.25)) { f.box('timber', 0.4, h, 0.3, x, 0, 0.15, wood); room.take(sd, x, 0.3); } }
  }
  if (!tw) for (const sd of [0, 1]) for (const z of [-8, 0, 8]) { const w = fine ? 2.6 : 1.5, x = room.near(sd, z, w / 2 + (fine ? 0.6 : 1.3), 5); if (x !== null) room.window(A, sd, x, fine ? 0.9 : 1.6, w, fine ? 3.2 : 1.8, '#ffd8a8', { pad: fine ? 0.5 : 1.1, beam: z === 0 }); }
  if (!tw) { panels(room, 'timber', wood, { h: 1.2 }); trim(room, 'timber', wood, { skirt: [0.25, 0.12], cornice: null, rail: [1.2, 0.1, 0.13] }); }
  for (let i = 0; i < 4; i++) F.hang(room, fine || tw ? 'chandelier' : 'wheel', i % 2 ? 5 : -5, 3.6, i < 2 ? -6 : 6, ceil, fine || tw ? 0.9 : 1.2, ['#ffb070', 35, 20]);
  F.fill(room, fine ? ['wine', 'lounge', 'sideboard', 'divan', 'gallery', 'plants'] : ['kegs', 'mess', 'kitchen', 'stores', 'colours', 'kegs'], { space: 0.6 });
  if (fine) { rug(room, 0, 0, 7, 9.6); for (const q of [-1, 1]) rug(room, q * 7, q * 5, 3.4, 4.6, { way: (G.way + 1) % 4, y: 0.004 }); }
  else { S.rug(room, 0, -3, 4.5, 6, { cell: ART.rug2[1], c: '#8a8078' }); S.rug(room, 3, 6, 3.5, 4.5, { cell: ART.kilim, ry: 1.4, c: '#8a8078' }); }
  dressAs(W, fine ? { age: [0.3, 0.3, 0, 0.5], floor: ['stain'], n: 5, flat: [], pile: [] } : { pile: ['sack', 'keg'] });
  W.skipDress = (x, z) => Math.abs(x) > X - 3 || Math.abs(z) > Z - 3;
  room.close();
}

// ------------------------------------------------------------------ prison
async function prison(W, L, B, K, G) {
  const tw = W.site.kind === 'tower', m = tw ? 'strata' : 'blocks', c = tw ? '#a89c94' : '#8a847c';
  await loadSurfaces([...BASE, 'blocks', 'flags', ...(tw ? ['strata'] : [])]);
  const room = open(W, L, B, K, G, { h: 5, grow: 0.6, wall: m, wc: c, floor: 'flags', fc: '#7a746c', ground: 'blocks', vault: true, view: 2, win: { kind: 'round', mat: m, col: c, bars: 'iron', lead: 0, grille: true, lights: 1, transoms: 0, apron: false, prof: 'plain', splay: 0.2, depth: 0.6, key: false } });
  const { X, Z, h, k, s } = room, rise = 3, top = vault(room, m, c, rise), d = 2.6, n = 7, w = (Z * 2) / n;
  // cells are cut back into the walls, so the corridor keeps its width
  for (const sd of [0, 1]) for (let i = 0; i < n; i++) {
    const f = room.wall(sd), g = room.wall(sd, true), x = -Z + (i + 0.5) * w, cw = w - 1.0;
    const { inner } = cut(room, sd, x, 0, cw, 2.6, 1.2, 'round', d, m, shade(c, 0.85));
    g.slab(m, inner, -d, -d, shade(c, 0.7), { flat: true }); g.floor('flags', x, 0.001, -d / 2, cw, d, '#6a645c');
    f.sweep(m, inner, PROF.step(0.4, 0.3), shade(c, 1.1));
    if (i) { f.box(m, 0.9, h, 0.9, x - w / 2, 0, 0.45, c, { bevel: 0.06 }); f.box(m, 1.1, 0.5, 1.05, x - w / 2, 0, 0.52, shade(c, 0.9), { bevel: 0.05 }); }
    // grating
    const head = archPts(cw, 1.2, 'round', 14), step = f.fine ? 0.22 : 0.4;
    for (let b = -cw / 2 + step / 2; b < cw / 2; b += step) f.box('iron', 0.04, 2.6 + archY(head, b), 0.04, x + b, 0, -0.15, '#a09890', { bevel: 0 });
    for (const y of [0.15, 1.3, 2.55]) f.box('iron', cw, 0.07, 0.07, x, y, -0.15, '#a09890', { bevel: 0 });
    f.box('iron', 0.25, 0.3, 0.12, x + 0.6, 1.15, -0.12, '#c0b0a0');
    const t = (i + sd * 2) % 4;
    if (t !== 3) f.put('pallet', x - 1, 0, -d + 0.7, Math.PI / 2 + 0.1);
    if (t === 1 || t === 3) f.put('chains', x + 0.8, 2.0, -d + 0.04, 0, 1.3);
    if (t === 2) f.put('stool', x + 1, 0, -1.4);
    if (t === 0) { A.windowBay(B, W.room, sd, room.lx(sd, x), 2.2, 0.8, 1.0, '#90a8e0', { inset: d }); K.beamOf(W, f.w(x, 2.6, -d + 0.2), f.w(x + 0.6, 0, 3), 0.35, 1.2, '#90a8e0', 0.06); }
    if (i) { const px = x - w / 2; if ((i + sd) % 2) F.sconce(room, f, px, 2.4, ['#ff9040', 26, 16], 0.92); else f.put('chains', px, 2.2, 0.94, 0, 0.8); }
  }
  for (let i = 1; i < n; i++) rib(k.at(0, 0, -Z + i * w), m, 0, h, X * 2 - 1.8, rise - 0.3, 0.8, c, { top: x => top(x) + 0.1, t: 0.3, prof: 'plain' });
  door(room, 3, 0, { w: 2.4, h: 3.4, m, c, leaf: 'timber', lc: '#5a4636', fit: 'iron' }); door(room, 2, 0, { w: 2.4, h: 3.4, m, c, leaf: 'iron', lc: '#908880', fit: 'iron' });
  for (const q of [-1, 1]) { room.wall(3).put('rack', q * 5, 0, 0.6, 0, 1, G.cloth); room.wall(2).put('supplies', q * 5, 0, 0.9); }
  for (const o of L.solids) {
    if (o.model === 'pillar') { k.box(m, 1.5, 0.5, 1.5, o.x, 0, o.z, c, { bevel: 0.06 }); k.lathe(m, [[0.62, 0], [0.6, top(o.x)]], o.x, 0.4, o.z, c, { n: 8 }); k.box(m, 1.5, 0.4, 1.5, o.x, h - 0.4, o.z, c, { bevel: 0.06 }); k.lathe('iron', [[0.66, 0], [0.66, 0.15]], o.x, 1.6, o.z, '#ffffff', { n: 8 }); }
    else if (o.model === 'cage') k.put('cage', o.x, 0, o.z, o.ry, 1.2);
    else k.put('supplies', o.x, 0, o.z, o.ry);
  }
  for (let z = -12; z <= 12; z += 12) for (let i = -3; i <= 3; i++) s.box('iron', 0.05, 0.02, 0.9, i * 0.13, 0, z, '#606060', 0, { shell: true });
  for (const z of [-9, 0, 9]) F.hang(room, 'lantern', 0, 4.0, z, h + rise, 1.8, ['#ff9040', 22, 16]);
  W.box.x = X - 1.2;
  dressAs(W, { floor: ['stain', 'puddle', 'crack', 'gouge'], pile: ['rubble', 'pot'] });
  room.close();
}

const wrap = fn => async (W, L, R, B, K, was) => {
  if (!W.q.detail) return was();
  W.inner = true; await was(); delete W.inner;
  await loadFurniture();
  await fn(W, L, B, K, setting(W, L));
};
export const SETS = {};
export const BUILD = { chamber: wrap(chamber), palace: wrap(palace), tower: wrap(tower), library: wrap(library), tavern: wrap(tavern), prison: wrap(prison) };
