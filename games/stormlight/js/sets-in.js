// Interiors. See sets.js. The lowest tier keeps the plain builders in world.js.
import * as THREE from './three.js';
import * as A from './arch.js';
import * as Fu from './furnish.js';
import { rng, hash } from '../core/util.js';
import { DRESS } from '../core/dress.js';
import { groundMat } from './models.js';
import { loadSurfaces, mats, matOf, variant, ART, PROF, RUN, archPts, archY, opening, rect, spandrel, shade, mix, col, colourway, crop, lib } from './in-kit.js';
import { Room, windowBay, porthole, corbel, trim, panels, pier, column, grown, rib, vault, ceiling, door, niche, border, balustrade, circle, cut, pierced } from './in-arch.js';
import * as S from './in-soft.js';

Room.prototype.bay = function (...a) { return windowBay(this, ...a); };
Room.prototype.port = function (...a) { return porthole(this, ...a); };

const BASE = ['timber', 'marble', 'plaster', 'art', 'weave', 'views', 'gilt', 'bronze', 'glaze'];
const WAYS = ['#2c4c9a', '#8a2a2a', '#2f6a3a', '#6a2a50'];

/** Reads what kind of place this is from the chapter's name for it. */
function setting(W, L) {
  const [place = '', obj = ''] = (W.site.place || '').split('|'), key = place ? `${L.env}:${place}` : `${L.env}:${L.seed}:${W.site.kind || ''}`;
  const R = rng(key), tint = W.site.tint || R.pick(WAYS), way = colourway(tint);
  return { place, obj, R, tint: col(tint), way, cloth: mix(tint, '#6a5a50', 0.25), v: hash(key) % 3, is: re => re.test(place) };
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

/** Stands a model with its back to the wall. */
function against(f, name, x, gap = 0.1, s = 1, tint, y = 0) { const M = lib.P.models[name]; f.put(name, x, y, -M[6] * s + gap, 0, s, tint); return (M[9]) * s + gap; }

// ------------------------------------------------------------------ chambers
const CHAMBER = {
  manor: { h: 4.2, wall: 'plaster', wc: '#cdbfa8', floor: 'parquet', fc: '#b0a090', ground: 'planks', wood: '#8a6450', trimM: 'plaster', tc: '#d8ccb8', view: 1, win: { kind: 'round', mat: 'plaster', col: '#d8ccb8', bars: 'timber', bc: '#5a4030' } },
  tower: { h: 4.0, wall: 'strata', wc: '#cfc4b8', floor: 'flags', fc: '#c8b8a8', ground: 'ashlar', wood: '#7a5a48', trimM: 'strata', tc: '#d8ccc0', view: 0, win: { kind: 'round', mat: 'strata', col: '#e0d4c8', bars: 'bronze', splay: 0.25, depth: 0.7, prof: 'ogee', key: false } },
  barrack: { h: 3.6, wall: 'blocks', wc: '#c8c0b4', floor: 'flags', fc: '#a8a098', ground: 'blocks', wood: '#7a6048', trimM: 'blocks', tc: '#b0a898', view: 2, win: { kind: 'round', mat: 'blocks', col: '#c0b8a8', bars: 'iron', lead: 0, grille: true, lights: 1, transoms: 0, apron: false, prof: 'plain', splay: 0.2, depth: 0.6 } },
  infirmary: { h: 4.2, wall: 'plaster', wc: '#e8e8e0', floor: 'boards', fc: '#c8c0b8', ground: 'planks', wood: '#a08870', trimM: 'timber', tc: '#a08870', view: 3, win: { kind: 'round', mat: 'plaster', col: '#f0f0e8', bars: 'timber', bc: '#8a7868' } },
  cabin: { h: 3.4, wall: 'boards', wc: '#b09880', floor: 'boards', fc: '#a08870', ground: 'planks', wood: '#6a4c38', trimM: 'timber', tc: '#6a4c38', view: 3 },
  tent: { h: 3.6, wall: 'cloth', wc: '#8a7c68', floor: 'boards', fc: '#a08868', ground: 'planks', wood: '#6a5040', trimM: 'timber', tc: '#6a5040', view: 2 },
  spren: { h: 4.6, wall: 'marble', wc: '#a8b0c8', floor: 'inlay', fc: '#8088a0', ground: 'marble', wood: '#504858', trimM: 'marble', tc: '#c0c8e0', view: 0, win: { kind: 'point', mat: 'marble', col: '#c0c8e0', bars: 'gilt', tracery: true, lead: 0 } },
};

async function chamber(W, L, B, K, G) {
  const kind = W.site.kind || ['manor', 'tower', 'barrack'][L.seed % 3], tower = kind === 'tower' || (kind !== 'manor' && W.site.tower), C = { ...(CHAMBER[kind] || CHAMBER.manor) };
  if (tower && kind !== 'tower') Object.assign(C, { wall: 'strata', wc: '#d8d0c8', floor: 'flags', fc: '#b8a898', trimM: 'strata', tc: '#c8b8a8', view: 0, win: { ...C.win, mat: 'strata', col: '#d0c4b8' } });
  await loadSurfaces([...BASE, C.floor, ...(C.wall === 'blocks' ? ['blocks'] : []), ...(tower ? ['strata'] : []), 'boards']);
  const rich = kind === 'manor' || kind === 'tower' || kind === 'spren', R = G.R;
  const room = open(W, L, B, K, G, { ...C, vault: tower || kind === 'barrack' }), { X, Z, h, k, s } = room;
  const swap = { barrack: { bed: 'cot', shelf: 'weapon', desk: 'map' }, infirmary: { bed: 'cot' }, tent: { bed: 'cot', hearth: 'brazier', shelf: 'crates' }, cabin: { hearth: 'shelf' }, spren: { hearth: 'crystals' } }[kind] || {};

  // the furniture the layout fixes
  for (const o of L.solids) {
    const [side, x] = room.sideOf(o), f = room.wall(side), n = swap[o.model] || o.model, M = lib.P.models[n];
    const d = against(f, n, x, 0.15, 1, G.cloth); room.take(side, x, M[7] / 2 + 0.5);
    if (n === 'hearth') fire(room, f, x, 0.4, 0.9, { s: 1.3 });
    if (n === 'crystals') K_(room, f, x, 1.5, 1.2, '#80a0ff', 10, 14);
    if (n === 'table') for (const q of [-1, 1]) f.put('chair', x + q * 1.2, 0, 0.7, -q * 1.4);
    if (n === 'desk') f.put('chair', x - 0.2, 0, d + 0.4, Math.PI + 0.3);
    if (rich && (n === 'table' || n === 'desk')) S.painting(f, x, 1.9, 1.5, R.pick(ART.land), { z: 0.03 });
    if (rich && n === 'bed') S.tapestry(f, x, 1.7, 1.5, ART.tap[G.way], { h: 1.9 });
  }
  // door
  const dx = room.near(2, R.pick([-4, 0, 4]), 1.6) ?? 0;
  door(room, 2, dx, { w: rich ? 1.8 : 1.4, h: Math.min(3.1, h - 0.9), kind: kind === 'manor' || kind === 'cabin' || kind === 'infirmary' ? 'flat' : 'round', m: C.trimM === 'plaster' ? 'timber' : C.trimM, c: C.trimM === 'plaster' ? C.wood : C.tc, lc: C.wood, fit: rich ? 'gilt' : 'iron' });

  // structure
  const bays = [-Z / 2, 0, Z / 2];
  if (tower) {
    const rise = 1.6, top = vault(room, 'strata', '#a89c90', rise); W.box.h = h + 0.6;
    for (const z of bays) { rib(k.at(0, 0, z), 'strata', 0, h - 0.6, X * 2 - 0.8, rise + 0.6, 0.6, C.tc, { top, t: 0.3, prof: 'ogee' }); for (const sd of [0, 1]) { const f = room.wall(sd), x = room.lx(sd, z); grown(f, x, 0.1, 0.35, h - 0.5, 'strata', C.tc, { flare: 1.6, lobes: 5 }); room.take(sd, x, 0.6); } }
    trim(room, 'strata', C.tc, { skirt: [0.35, 0.12], cornice: [0.3, 0.2], cove: true, sides: [0, 1] }); trim(room, 'strata', C.tc, { skirt: [0.35, 0.12], cornice: null, sides: [2, 3] });
  } else if (kind === 'barrack') {
    const rise = 1.8, top = vault(room, 'blocks', '#a8a098', rise); W.box.h = h + 0.6;
    for (const z of [-7.5, -2.5, 2.5, 7.5]) { rib(k.at(0, 0, z), 'blocks', 0, h - 0.5, X * 2 - 0.8, rise + 0.5, 0.7, '#b8b0a0', { top, t: 0.25, prof: 'plain' }); for (const sd of [0, 1]) { const x = room.lx(sd, z); if (room.free(sd, x, 0.4)) { room.wall(sd).box('blocks', 0.7, h - 0.5, 0.45, x, 0, 0.22, '#b8b0a0', { bevel: 0.05 }); room.take(sd, x, 0.5); } else corbel(room.wall(sd), 'blocks', x, h - 0.5, 0.6, 0.6, 0.45, '#b8b0a0'); } }
  } else if (kind === 'spren') {
    ceiling(room, 'marble', '#9098b0', { coffer: [3.2, 3.2], bm: 'marble', bc: '#b8c0d8', along: ['gilt'] });
    trim(room, 'marble', C.tc, { cornice: [0.5, 0.4] });
  } else if (kind === 'tent') {
    vault(room, 'cloth', '#8a7c68', 2.2, { kind: 'point', n: 2 });
    for (let z = -Z + 0.2; z <= Z; z += (Z * 2 - 0.4) / 5) { for (const q of [-1, 1]) { k.tube('timber', [[q * (X - 0.15), 0, z], [q * (X - 0.15), h, z]], 0.09, C.wood); k.tube('timber', [[q * (X - 0.15), h, z], [0, h + 2.1, z]], 0.07, C.wood); } }
    k.tube('timber', [[0, h + 2.1, -Z], [0, h + 2.1, Z]], 0.1, C.wood);
  } else {
    const manor = kind === 'manor';
    ceiling(room, manor ? 'plaster' : 'boards', manor ? '#b8ac98' : '#907860', { coffer: manor ? [3.8, 3.6] : [0, kind === 'cabin' ? 1.8 : 3], bc: C.wood, bw: manor ? 0.4 : 0.28, bd: manor ? 0.4 : 0.32, along: manor ? ['plaster', '#e8dcc8'] : null });
    if (kind === 'cabin') for (let z = -Z + 1.8; z < Z - 1; z += 22 / 12) for (const q of [-1, 1]) k.tube('timber', [[q * (X - 0.1), h - 1.4, z], [q * (X - 0.2), h - 0.8, z], [q * (X - 0.6), h - 0.4, z], [q * (X - 1.3), h - 0.3, z]], 0.1, C.wood, { n: 6 });
  }

  // windows
  if (kind === 'cabin') { for (const sd of [0, 1]) for (const z of [-7, -2.5, 2.5, 7]) { const x = room.near(sd, z, 0.7, 2); if (x !== null) Fu.porthole(B, W.room, sd, room.lx(sd, x), 2.1, 0.4); } }
  else if (kind !== 'tent') {
    const small = kind === 'barrack', [ww, wh, wy] = small ? [1.1, 1.2, 1.9] : tower ? [2.0, 2.7, 1.0] : [1.6, 2.5, 1.1];
    for (const sd of [0, 1]) for (const z of [-Z * 0.5, Z * 0.5]) {
      const x = room.near(sd, z + (tower ? -Z / 4 * Math.sign(z) : 0), ww / 2 + (rich ? 1.0 : 0.5), 6); if (x === null) continue;
      room.window(A, sd, x, wy, ww, wh, kind === 'spren' ? '#90a8ff' : '#ffe8c8', { pad: rich ? 1.0 : 0.45 });
      if (rich) S.curtains(room.wall(sd), x, ww + 0.5, Math.min(h - 0.55, wy + wh + 0.45), G.cloth, { z: 0.35 });
    }
    if (tower) { const x = room.near(3, 0, 2.6, 6); if (x !== null) room.window(A, 3, x, 0.5, 3.6, 3.6, '#ffe8c8', { lights: 3, rise: 1.4, pad: 0.6, k: 0.03 }); }
  }
  if (kind === 'manor') { trim(room, 'plaster', C.tc, { skirt: null, cornice: [0.45, 0.4], rail: [1.15, 0.1, 0.12, 'timber', C.wood] }); panels(room, 'timber', C.wood, { h: 1.15 }); trim(room, 'timber', shade(C.wood, 0.8), { skirt: [0.25, 0.12], cornice: null });
    for (const sd of room.sides) for (const [a, b] of room.gaps(sd, 2.4, 0.8)) { const n = Math.floor((b - a) / 3) || 1; for (let i = 0; i < n; i++) { const w = (b - a) / n, x = a + (i + 0.5) * w; room.wall(sd).sweep('plaster', rect(x, 1.6, w - 0.6, 2.0), PROF.bead(0.07, 0.04), C.tc, { closed: true }); } } }
  if (kind === 'infirmary' && !tower) { panels(room, 'timber', C.wood, { h: 1.1 }); trim(room, 'timber', C.wood, { skirt: [0.25, 0.12], cornice: [0.3, 0.25], rail: [1.1, 0.08, 0.12] }); }
  if (kind === 'spren') panels(room, 'marble', C.tc, { h: 1.1, inset: 'marble', ic: '#707890' });

  // light
  for (const sd of [0, 1]) for (const z of [-3, 3]) { const f = room.wall(sd), x = room.near(sd, z, 0.3, 4); if (x !== null) { f.put('sconce', x, 2.5, 0.08, 0, 1.5); room.take(sd, x, 0.3); } K_(room, f, x ?? z, 2.9, 1.1, kind === 'spren' ? '#90a8ff' : '#ffc080', 20, 18); }
  if (rich) { k.put('chandelier', 0, h - 1.5 + (tower ? 0.6 : 0), 0, 0, 0.45); K_(room, k, 0, h - 1.6, 0, '#ffd0a0', 16, 18); } else K_(room, k, 0, h - 1.2, 2, '#ffc890', 14, 16);

  // floor
  if (rich) { rug(room, 0, -0.5, 6.4, 8.8); for (const o of L.solids) if (o.model === 'hearth' || o.model === 'desk') { const [sd, x] = room.sideOf(o), [wx, , wz] = room.wall(sd).w(x, 0, 3.2); S.rug(room, wx, wz, 1.8, 2.5, { way: (G.way + 1) % 4, ry: sd < 2 ? 0 : Math.PI / 2 }); } }
  else if (kind !== 'infirmary') { S.rug(room, 0, 0, 3.6, 4.6, { cell: ART.kilim }); if (kind === 'tent') for (const q of [-1, 1]) S.rug(room, q * 4.5, -2, 3.4, 4.6, { way: q > 0 ? 1 : 3 }); }
  if (tower) border(s, 'marble', 0, 0, X * 2 - 3, Z * 2 - 3, 0.4, '#8a7464');

  // walls
  let n = R.int(0, 5);
  for (const sd of [3, 0, 1, 2]) for (const [a, b] of room.gaps(sd, 2.2)) {
    const cnt = Math.max(1, Math.floor((b - a) / 3.6)), f = room.wall(sd);
    for (let i = 0; i < cnt; i++) {
      const x = a + ((i + 0.5) * (b - a)) / cnt, wa = room.lx(sd, x), t = n++ % 5;
      if (rich) {
        if (t === 0) S.tapestry(f, x, 1.4, 1.7, ART.tap[G.way], { h: 2.3 });
        else if (t === 1) { Fu.settle(B, W.room, sd, wa, G.cloth); S.painting(f, x, 1.9, 1.8, R.pick(ART.land), { z: 0.03 }); }
        else if (t === 2) Fu.cupboard(B, W.room, sd, wa);
        else if (t === 3) { S.painting(f, x - 0.6, 1.7, 1.4, R.pick(ART.port), { z: 0.03 }); S.painting(f, x + 0.7, 1.9, 1.0, R.pick(ART.port), { z: 0.03 }); f.put('planter', x, 0, 0.8, 0, 0.8); }
        else if (tower) { niche(f, x, 0.9, 1.6, 2.6, 'strata', C.tc, { cell: crop(n % 2 ? ART.fresco : ART.relief, 0.2, 0, 0.8, 1), d: 0.2 }); }
        else against(f, 'shelf', x);
      } else if (kind === 'barrack') { if (t < 2) Fu.bunk(B, W.room, sd, wa, R); else if (t === 2) { against(f, 'weapon', x); S.banner(f, x, 3.5, 1.0, 1.3, G.way, null, { z: 0.1 }); } else if (t === 3) f.put('crates', x - 0.5, 0, 0.8, 0, 0.9); else { against(f, 'bench', x, 0.3); S.painting(f, x, 1.5, 1.3, ART.map, { frame: 'timber', fc: C.wood }); } }
      else if (kind === 'infirmary') { if (t < 3) { Fu.cot(B, W.room, sd, wa - 0.3); Fu.screen(B, W.room, sd, wa + 1.2); } else if (t === 3) { Fu.worktable(B, W.room, sd, wa, R); Fu.jars(B, W.room, sd, wa, 1.6, 2.2, R); } else Fu.cupboard(B, W.room, sd, wa, 1.4, 2.1, '#b09878'); }
      else if (kind === 'cabin') { if (t < 2) f.put('barrels', x - 0.4, 0, 0.6, 0, 0.9); else if (t === 2) Fu.cupboard(B, W.room, sd, wa, 1.5, 2.1, '#907050'); else if (t === 3) { against(f, 'map', x, 0.2); S.painting(f, x, 1.4, 1.4, ART.map, { frame: 'timber', fc: C.wood }); } else Fu.jars(B, W.room, sd, wa, 1.1, 1.8, R, 2); }
      else { if (t === 0) f.put('crates', x - 0.5, 0, 0.9, 0, 0.9); else if (t < 3) S.tapestry(f, x, 0.8, 1.8, ART.tap[(G.way + t) % 4], { h: 2.4 }); else if (t === 3) f.put('bedroll', x, 0, 1.3); else against(f, 'weapon', x); }
    }
  }
  dressAs(W, rich ? { age: [0.2, 0.2, 0, 0.4], floor: ['stain', 'gouge'], n: 6, flat: [], pile: ['books', 'pot', 'basket'] } : { age: [0.5, 0.4, 0, 0.6] });
  W.skipDress = (x, z) => Math.abs(x) > X - 1.6 || Math.abs(z) > Z - 1.6;
  room.close();
}
const rug = (room, x, z, w, d, o) => S.rug(room, x, z, w, d, { way: room.G.way, ...o });

// ------------------------------------------------------------------ palace
async function palace(W, L, B, K, G) {
  const kind = W.site.kind || '', tw = kind === 'tower', R = G.R;
  await loadSurfaces([...BASE, 'inlay', 'medallion', ...(tw ? ['strata', 'flags'] : [])]);
  const P = { '': { wall: 'plaster', wc: '#c0b098', m: 'marble', c: '#cfc4b0', c2: '#5a4a40', fl: '#8c8278' }, azir: { wall: 'plaster', wc: '#d8b088', m: 'marble', c: '#d8b890', c2: '#5a3a28', fl: '#c0a888', band: 'bronze' }, spren: { wall: 'marble', wc: '#98a0c0', m: 'marble', c: '#c0c8e0', c2: '#404868', fl: '#9098b0' }, tower: { wall: 'strata', wc: '#e0d4c8', m: 'strata', c: '#d8cabc', c2: '#7a6454', fl: '#c0b0a0' } };
  const T = P[kind] || P[''], h = 12, spring = 8.2;
  const room = open(W, L, B, K, G, { h, grow: 2.5, wall: T.wall, wc: T.wc, floor: tw ? 'flags' : 'inlay', fc: T.fl, vault: true, view: tw ? 0 : 1, win: { kind: kind === 'spren' ? 'point' : 'round', mat: T.m, col: T.c, bars: T.m, bc: T.c, tracery: true, lights: 3, depth: 0.8, splay: 0.3, fw: 0.45, lead: 2.2, transoms: 1 } });
  const { X, Z, k, s } = room, px = L.hx * 0.68, rows = [-0.7, -0.7 / 3, 0.7 / 3, 0.7].map(q => q * L.hz), pitch = rows[1] - rows[0];
  const kindA = kind === 'spren' ? 'point' : 'round';
  // nave vault carried on the colonnade, lower vaults over the aisles
  const nw = px * 2, nrise = 6.5, head = archPts(nw, nrise, kindA, 32), top = x => h + archY(head, x);
  s.grid(T.wall, 32, 1, (i, j) => [head[i][0], h + head[i][1], j ? -Z : Z, j ? -Z : Z, tw ? -(h + head[i][1]) : head[i][0] * 1.2, 0.8 + 0.2 * Math.sin((i / 32) * Math.PI)], T.wc, { flip: true, lim: -10 });
  const aw = X - px, arise = 2.2, ah = h - 1.5;
  for (const q of [-1, 1]) {
    const cx = q * (px + aw / 2), hd = archPts(aw, arise, 'round', 12);
    s.grid(T.wall, 12, 1, (i, j) => [cx + hd[i][0], ah + hd[i][1], j ? -Z : Z, j ? -Z : Z, j ? -Z : Z, -(ah + hd[i][1]), 0.85], T.wc, { flip: true, lim: -10 });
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
  for (const sd of [0, 1]) for (const z of [-pitch, 0, pitch]) room.window(A, sd, room.lx(sd, z), 2.6, 3.4, 7.2, kind === 'spren' ? '#90a8ff' : '#ffe8d0', { beam: z <= 0, k: 0.04 });
  for (const sd of [0, 1]) for (const z of [-(Z + rows[3]) / 2, (Z + rows[3]) / 2]) { const f = room.wall(sd), x = room.lx(sd, z); niche(f, x, 2, 3.6, 6.5, T.m, T.c, { cell: z < 0 ? ART.fresco : ART.relief, d: 0.4, fw: 0.35, kind: kindA }); room.take(sd, x, 2.4); }
  trim(room, T.m, T.c, { skirt: [0.5, 0.16], cornice: [0.6, 0.5], top: ah, rail: [1.5, 0.14, 0.16], sides: [0, 1] });
  trim(room, T.m, T.c, { skirt: [0.5, 0.16], cornice: [0.6, 0.5], rail: [1.5, 0.14, 0.16], sides: [2, 3] });
  panels(room, T.m, T.c, { h: 1.5, pitch: 2, inset: 'marble', ic: T.c2 });

  // the throne end
  const nf = room.wall(3);
  if (!tw) {
    Fu.porthole(B, W.room, 3, 0, h + 3.1, 2.5, '#ffe8d0', { glass: stained(1.3), mat: T.m, col: T.c, depth: 0.5, fw: 0.5, fd: 0.3, n: 40 });
  }
  for (const q of [-1, 1]) { column(k, q * 5.2, -Z + 0.9, 0.5, 9, T.m, T.c); S.tapestry(nf, q * 7.4, 3, 2.6, ART.tap[G.way], { h: 5.5 }); niche(nf, q * (px + aw / 2), 2, 3.4, 6, T.m, T.c, { cell: ART.land[q > 0 ? 0 : 2], d: 0.4, fw: 0.3 }); }
  rib(k.at(0, 0, -Z + 0.9), T.m, 0, 9, 9.6, 2.6, 1.2, T.c, { top: 12, t: 0.4, kind: kindA });
  k.box(T.m, 12, 0.5, 1.8, 0, 12, -Z + 0.9, T.c);
  for (const q of [-1, 1]) k.box(T.m, 1.2, 3, 1.2, q * 5.4, 9, -Z + 0.9, T.c);
  S.hanging(nf, 0, 10.5, 9, 10.5, shade(G.cloth, 0.8), { z: 0.2, folds: 22, depth: 0.12 });
  for (let i = 0; i < 3; i++) k.box(T.m, 10 - i * 1.2, 0.2, 3.6 - i * 0.5, 0, i * 0.2, -Z + (3.6 - i * 0.5) / 2, i % 2 ? T.c : shade(T.c, 0.9));
  k.put('throne', 0, 0.6, -Z + 1.5, 0, 1.1, G.cloth);
  // entrance
  door(room, 2, 0, { w: 4, h: 6.5, kind: kindA, m: T.m, c: T.c, lc: '#6a4a38' });
  for (const q of [-1, 1]) { S.tapestry(room.wall(2), q * 6, 3, 3, ART.tap[G.way], { h: 5.5 }); column(k, q * 3.6, Z - 0.8, 0.45, 7.5, T.m, T.c); }
  k.box(T.m, 9, 0.7, 1.6, 0, 7.5, Z - 0.8, T.c);

  // floor
  s.ring('medallion', 0, 0.008, 0, 6, '#a89c90', { cell: ART.medallion, k: 0.975, n: 64 }); s.ring('marble', 0, 0.008, 0, 6.5, T.c2, { r0: 6, n: 64 }); W.rugs.push([0, 0, 6, 6]);
  for (const q of [-1, 1]) { s.floor('marble', q * px, 0.006, 0, 2.6, Z * 2, T.c2); s.floor('marble', q * (px - 1.5), 0.006, 0, 0.15, Z * 2, T.c); }
  border(s, 'marble', 0, 0, nw - 4, Z * 2 - 8, 0.5, T.c2);
  S.runner(room, 0, -Z + 3.6, -6.6, 3.4, G.way); S.runner(room, 0, 6.6, Z - 0.5, 3.4, G.way);

  for (const z of [-pitch, 0, pitch]) { k.put('chandelier', 0, 9, z, 0, 1.5); k.tube('iron', [[0, 14.5, z], [0, h + nrise, z]], 0.04); K_(room, k, 0, 8.5, z, '#ffd8a0', 60, 30); }
  for (const o of L.solids) {
    if (o.model === 'statue') k.put('statue', o.x, 0, o.z, o.ry);
    if (o.model === 'brazier') { k.put('brazier', o.x, 0, o.z); fire(room, k.at(o.x, 0, o.z), 0, 1.2, 0, { d: 16 }); }
  }
  if (kind === 'feast' || (!L.site && L.seed % 3 === 1)) for (const q of [-1, 1]) for (const z of [-pitch, 0, pitch]) { k.put('feast', q * (X - 1.6), 0, z, Math.PI / 2); if (z) S.swag(k, [q * px, spring + 1, z - pitch / 2], [-q * px, spring + 1, z - pitch / 2], 2, 1.2, G.cloth); }
  for (const q of [-1, 1]) for (const z of rows) k.put('planter', q * (X - 1.6), 0, z + 1.8, z, 1.1);
  dressAs(W, { floor: ['stain'], n: 4, pile: ['urn'] });
  W.skipDress = (x, z) => Math.abs(x) < px + 1.5;
  room.close();
}

// ------------------------------------------------------------------ Urithiru gallery
async function tower(W, L, B, K, G) {
  await loadSurfaces([...BASE, 'strata', 'flags', 'medallion', 'inlay']);
  const R = G.R, h = 12, c = '#d8cabc', wc = '#d0c4b8';
  const room = open(W, L, B, K, G, { h, wall: 'strata', wc, floor: 'flags', fc: '#b0a090', vault: true, open: true, view: 0, win: { kind: 'round', mat: 'strata', col: c, bars: 'bronze', prof: 'ogee', key: false, lead: 0, lights: 1, transoms: 0, splay: 0.3, depth: 0.8, apron: false } });
  const { X, Z, k, s } = room, px = L.hx * 0.68, rows = [-0.7, -0.7 / 3, 0.7 / 3, 0.7].map(q => q * L.hz), pitch = rows[1] - rows[0];
  const rise = 7, top = vault(room, 'strata', wc, rise, { n: 36 }); W.box.h = h + 3;
  for (const z of rows) {
    for (const q of [-1, 1]) {
      grown(k, q * px, z, 0.95, h + 0.4, 'strata', c, { flare: 2.6, lobes: 7, twist: 0.18 });
      k.lathe('bronze', [[1.08, 0], [1.14, 0.08], [1.14, 0.3], [1.08, 0.38]], q * px, 3.2, z, '#ffffff', { n: 28 });
      // garnet veins of light in the column
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + 0.3; k.box('glow', 0.07, 0.5, 0.07, q * px + Math.cos(a) * 1.14, 3.14, z + Math.sin(a) * 1.14, '#7a3a20'); }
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
    else if (t === 1) { niche(f, x, 1.2, 7, 7.5, 'strata', c, { cell: ART.fresco, d: 0.5, fw: 0.5 }); f.box('strata', 6, 0.5, 0.8, x, 0, 0.5, c, { bevel: 0.08 }); }
    else { for (const e of [-2.6, 0, 2.6]) room.window(A, sd, x + e, e ? 2.5 : 1.8, 1.2, e ? 5 : 6.4, '#ffe8c8', { beam: !e, k: 0.03, pad: 0.3 }); }
    if (i % 2) K_(room, f, x, 5, 2.5, '#ffc890', 40, 26);
    // upper gallery
    f.box('strata', pitch - 2, 0.5, 1.6, x, 9.4, 0.8, c, { bevel: 0.1 });
    for (const e of [-4, 0, 4]) corbel(f, 'strata', x + e, 9.4, 0.6, 1.0, 1.4, c);
    balustrade(f, x - pitch / 2 + 1, x + pitch / 2 - 1, 9.9, 1.4, 'marble', '#c0b0a0', { h: 1, pitch: 0.5 });
  });
  trim(room, 'strata', c, { skirt: [0.6, 0.25], cornice: [0.8, 0.7], cove: true });
  // the inner end
  door(room, 2, 0, { w: 6, h: 9, m: 'strata', c, open: true, depth: 1, beyond: { len: 24, glow: '#6a4a2a' } });
  for (const q of [-1, 1]) { const f = room.wall(2); niche(f, q * 8, 2, 4.5, 7, 'strata', c, { cell: crop(ART.fresco, 0.18, 0, 0.82, 1), d: 0.4, fw: 0.4 }); S.banner(f, q * 13.5, 9, 2.2, 6, G.way); }
  room.wall(2).disc('art', 0, h + 2.8, 0.03, 2.6, '#e0d8d0', { cell: ART.rose }); room.wall(2).sweep('bronze', circle(0, h + 2.8, 2.6, 40), PROF.bead(0.4, 0.3), '#ffffff', { closed: true });

  // floor
  for (const z of [-pitch, pitch]) { s.ring('medallion', 0, 0.008, z, 5.5, '#a89c90', { cell: ART.medallion, k: 0.975, n: 64 }); s.ring('marble', 0, 0.008, z, 6.1, '#6a5444', { r0: 5.5, n: 64 }); W.rugs.push([0, z, 5.5, 5.5]); }
  s.floor('inlay', 0, 0.005, 0, 5, Z * 2, '#8a7a6c');
  for (const q of [-1, 1]) { s.floor('marble', q * 2.7, 0.006, 0, 0.4, Z * 2, '#6a5444'); s.floor('marble', q * px, 0.006, 0, 3, Z * 2, '#7a6454'); }
  for (const o of L.solids) { if (o.model === 'planter') k.put('planter', o.x, 0, o.z, o.ry, 1.2); if (o.model === 'brazier') { k.put('brazier', o.x, 0, o.z); fire(room, k.at(o.x, 0, o.z), 0, 1.2, 0); } }
  for (const q of [-1, 1]) K_(room, k, q * 8, 6, 0, '#ffd0a0', 40, 30);

  const far = await groundMat('cliff', null, { far: true }); K.mountains(W, far, { r0: 150, h: 260, seed: 8, base: -160, color: '#a8a8b8' }); K.mist(W, -60, 3000, 0.9, 0.002);
  dressAs(W, { floor: ['crack2', 'stain'], n: 8, flat: [], pile: ['urn', 'box', 'sack'] });
  W.skipDress = (x, z) => Math.abs(x) < 12;
  room.close();
}

// ------------------------------------------------------------------ library
/** A run of shelving in frame f, from x0 to x1. */
function stacks(f, x0, x1, y, h, { m = 'timber', c = '#7a5a44', d = 0.45, bay = 1.6, row = 0.46, fill = 'books', R, empty = 0 } = {}) {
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
      const parts = f.fine ? 3 : 1;
      for (let p = 0; p < parts; p++) { const a = bx + (p * bw) / parts, b = a + bw / parts, z = d - 0.06 - R() * 0.07, hh = rh - 0.04;
        f.grid('books', 1, 1, (ii, jj) => [ii ? b : a, yy + jj * hh, z, u + ((ii ? b : a) - bx) * sc, (q + 1 - jj) / 4, jj ? 0.75 : 1], shade('#e0c8b0', R.range(0.6, 0.95)), { raw: true, lim: -0.03 }); }
    }
  }
}

async function library(W, L, B, K, G) {
  const tw = W.site.kind === 'tower', R = G.R;
  await loadSurfaces([...BASE, 'books', tw ? 'strata' : 'parquet', ...(tw ? ['flags'] : [])]);
  const T = tw ? { wall: 'strata', wc: '#d0c4b8', floor: 'flags', fc: '#b0a090', m: 'strata', c: '#c8b8a8', wood: '#6a5040' } : { wall: 'plaster', wc: '#c8b8a0', floor: 'parquet', fc: '#a89888', m: 'timber', c: '#7a5a44', wood: '#7a5a44' };
  const h = 9.5, room = open(W, L, B, K, G, { h, wall: T.wall, wc: T.wc, floor: T.floor, fc: T.fc, ground: tw ? 'ashlar' : 'planks', vault: true, view: 3, win: { kind: 'round', mat: T.m, col: T.c, bars: 'timber', bc: '#4a3828', lights: 4, tracery: !tw, depth: 0.7, splay: 0.25, fw: 0.4 } });
  const { X, Z, k, s } = room, rise = 4.5, top = vault(room, T.wall, T.wc, rise), gy = 4.4; W.box.h = h + 1.5;
  const fill = tw ? 'drawers' : 'books', st = { m: tw ? 'strata' : 'timber', c: T.c, R, fill };
  const ribs = [-12, -4, 4, 12];
  for (const z of ribs) { rib(k.at(0, 0, z), T.m, 0, h, X * 2 - 0.4, rise - 0.2, 0.7, T.c, { top: x => top(x) + 0.1, t: 0.4 }); for (const sd of [0, 1]) pier(room.wall(sd), room.lx(sd, z), T.m, T.c, { w: 0.9, d: 0.8, h, flutes: !tw }); }
  if (!tw) for (const x of [-8, 0, 8]) s.box('timber', 0.3, 0.3, Z * 2, x, top(x) - 0.3, 0, T.c, { shell: false });
  // the great window, or in Urithiru a mural
  if (!tw) room.window(A, 3, 0, 1.0, 5, 7.6, '#c8d8ff', { k: 0.04, rise: 2.5 });
  else { niche(room.wall(3), 0, 1, 6, 7.5, 'strata', T.c, { cell: ART.fresco, d: 0.5, fw: 0.5 }); }
  door(room, 2, 0, { w: 2.6, h: 3.6, m: T.m, c: T.c, lc: T.wood });
  const edges = [-Z + 0.5, ...ribs, Z - 0.5];
  for (const sd of [0, 1]) {
    const f = room.wall(sd);
    for (let i = 0; i < edges.length - 1; i++) { const a = edges[i] + 0.6, b = edges[i + 1] - 0.6; stacks(f, a, b, 0, gy - 0.3, st); stacks(f, a, b, gy, h - gy - 0.6, { ...st, empty: tw ? 0 : 0.03 }); }
    gallery(f, -Z, Z, gy, T);
  }
  for (const sd of [2, 3]) { const f = room.wall(sd), g = sd === 3 ? 4.2 : 2.6; for (const q of [-1, 1]) { const [a, b] = q < 0 ? [-X + 2, -g] : [g, X - 2]; stacks(f, a, b, 0, gy - 0.3, st); stacks(f, a, b, gy, h - gy - 0.6, st); gallery(f, q < 0 ? -X + 1.8 : g, q < 0 ? -g : X - 1.8, gy, T); } }
  if (!tw) S.painting(room.wall(2), 0, 5.2, 3.6, ART.port[3], { crest: true });
  trim(room, T.m, T.c, { skirt: null, cornice: [0.5, 0.45] });
  // freestanding cases on the layout's solids
  for (const o of L.solids) {
    if (o.model === 'shelf') { for (const r of [0, Math.PI]) stacks(k.at(o.x, 0, o.z, o.ry + r), -1.3, 1.3, 0, 3, { ...st, fill: 'books', m: 'timber', c: T.wood, d: 0.4, bay: 1.3 }); W.feet.push({ x: o.x, z: o.z, hx: 0.45, hz: 1.3, k: 0.6 }); }
    else { k.put(o.model, o.x, 0, o.z, o.ry); k.at(o.x, 0, o.z, o.ry).put('chair', 0, 0, 0.9, Math.PI); }
  }
  for (const z of [-10, 0, 10]) { k.put('chandelier', 0, 6.8, z, 0, 1.1); k.tube('iron', [[0, 11, z], [0, h + rise, z]], 0.03); K_(room, k, 0, 6.3, z, '#ffd0a0', 40, 24); }
  rug(room, 0, 0, 5.5, 7.5, { way: tw ? 0 : 1 }); S.runner(room, 0, 5, Z - 1, 2.6, tw ? 0 : 1); S.runner(room, 0, -Z + 4, -5, 2.6, tw ? 0 : 1);
  dressAs(W, { floor: ['stain'], n: 5, pile: ['books', 'scrolls'] });
  W.skipDress = (x, z) => Math.abs(x) > X - 1.2 || Math.abs(z) > Z - 1.2;
  room.close();
}
function gallery(f, a, b, y, T) {
  const L = b - a, cx = (a + b) / 2; f.box(T.m, L, 0.3, 1.8, cx, y - 0.3, 0.9, T.c, { bevel: 0.03 });
  f.run(T.m, a, b, y - 0.5, RUN.cornice(0.5, 0.15), shade(T.c, 1.05), { z: 1.8 });
  for (let x = a + 1; x < b - 0.5; x += 3.4) corbel(f, T.m, x, y - 0.3, 0.25, 0.9, 1.5, T.c);
  balustrade(f, a, b, y, 1.65, 'timber', T.wood, { h: 1.05, pitch: 0.4 });
}

const wrap = fn => async (W, L, R, B, K, was) => {
  if (!W.q.detail) return was();
  W.inner = true; await was(); delete W.inner;
  await fn(W, L, B, K, setting(W, L));
};
export const SETS = {};
export const BUILD = { chamber: wrap(chamber), palace: wrap(palace), tower: wrap(tower), library: wrap(library) };
