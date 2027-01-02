// Furniture arranged by purpose: each group is a set of things that belong together.
import { ART, bounds, mix } from './in-kit.js';
import * as S from './in-soft.js';

const PI = Math.PI;
/** Stands a piece with its back to the wall of frame f. Returns how far it reaches into the room. */
export function back(f, n, x, { gap = 0.12, s = 1, t, ry = 0, y = 0 } = {}) {
  const b = bounds(n), turned = Math.abs(Math.sin(ry)) > 0.7, z0 = turned ? b[0] : b[2], d = (turned ? b[3] : b[5]) * s;
  f.put(n, x, y, -z0 * s + gap, ry, s, t); return d + gap;
}

/** A hanging light on a chain from the ceiling. */
export function hang(room, n, x, y, z, ceil, s = 1, light) {
  const b = bounds(n), k = room.k; k.put(n, x, y, z, 0.3, s); const top = y + (b[1] + b[4]) * s - 0.05;
  if (ceil > top) k.tube('iron', [[x, top, z], [x, ceil, z]], 0.015 + 0.012 * s, '#ffffff', { n: 4 });
  if (light) room.lamp(k, x, y - 0.3, z, ...light, true);
}
export function sconce(room, f, x, y = 2.3, light, z = 0.06) { f.put('sconce', x, y, z, 0, 1.5); if (light) room.lamp(f, x, y + 0.3, 1.8, ...light, true); }
export function stand(room, f, x, z, light) { f.put('lampstand', x, 0, z); if (light) room.lamp(f, x, 2.1, z + 0.3, ...light, true); }
function hearthFire(room, f, x) { const [wx, wy, wz] = f.w(x, 0.35, 0.75); room.W.fires.push({ x: wx, y: wy, z: wz, s: 1.1 }); room.lamp(f, x, 1.2, 1.8, '#ff8030', 30, 16, true); }
const floorRug = (room, f, x, z, w, d, o = {}) => { const [wx, , wz] = f.w(x, 0, z); S.rug(room, wx, wz, w, d, { way: (room.G.way + 1) % 4, cell: room.o.rug2, ry: f.f.ry + PI / 2, ...o }); };
const PICS = { land: [...ART.land, ART.battle, ART.garden], port: [...ART.port, ART.king, ART.scholar] };
export const pic = (room, tall) => { const L = room.o.pics?.[tall ? 1 : 0] || (tall ? PICS.port : PICS.land); const used = (room.used ||= new Set()); let c = room.G.R.pick(L); for (let i = 0; i < 4 && used.has(c); i++) c = room.G.R.pick(L); used.add(c); return c; };
const alt = room => mix(room.G.cloth, '#8a7050', 0.6);

/** A chimney breast over a hearth, with a picture or a hanging. */
function breast(room, f, x, m = 'plaster', c = '#c8bca8') {
  const h = room.h + (room.W.room.vault ? 2 : 0); f.box(m, 2.5, h - 2.1, 0.45, x, 2.1, 0.225, c, { bevel: 0.03 });
  if (room.h > 3.9) S.painting(f, x, 2.55, Math.min(1.5, (room.h - 2.8) * 1.3), pic(room), { z: 0.45 });
}

/**
 * Groups. Each is [half width, build(room, f, x)]. `f` is a wall frame; x runs along it and z into the room.
 */
export const GROUP = {
  // ---- noble quarters
  bed: [2.1, (r, f, x) => { const d = back(f, 'bed', x, { t: r.G.cloth, gap: 0.2 }); for (const s of [-1, 1]) back(f, 'nightstand', x + s * 1.45, { gap: 0.2 }); f.put('chest', x, 0, d + 0.35); floorRug(r, f, x, d - 0.4, 2.4, 3.6); }],
  hearth: [2.2, (r, f, x) => { back(f, 'hearth', x, { gap: 0.1 }); breast(r, f, x, r.o.breast?.[0], r.o.breast?.[1]); hearthFire(r, f, x); for (const s of [-1, 1]) f.put('easy', x + s * 1.55, 0, 2.3, -s * 1.9, 1, alt(r)); floorRug(r, f, x, 2.6, 2.2, 3.2); }],
  heater: [1.9, (r, f, x) => { f.put('heater', x, 0, 1.0); r.lamp(f, x, 1.4, 1.6, '#ff7040', 26, 16, true); for (const s of [-1, 1]) f.put('easy', x + s * 1.4, 0, 1.9, -s * 2.0, 1, alt(r)); S.tapestry(f, x, 1.95, 1.6, ART.tap[r.G.way], { h: 0.95 }); floorRug(r, f, x, 2.2, 2.2, 3.2); }],
  dining: [1.9, (r, f, x) => { f.put('dining', x, 0, 1.5, 0, 1, r.G.cloth); for (const s of [-1, 1]) { f.put('chair', x + s * 0.55, 0, 0.75, 0.1 * s, 1, r.G.cloth); f.put('armchair', x + s * 1.5, 0, 1.5, -s * PI / 2, 1, r.G.cloth); } f.put('chair', x - 0.5, 0, 2.3, PI + 0.25, 1, r.G.cloth); S.painting(f, x, 1.6, 1.6, pic(r), { z: 0.03 }); }],
  study: [1.6, (r, f, x) => { const d = back(f, 'desk', x, { gap: 0.15 }); f.put('armchair', x - 0.1, 0, d + 0.45, PI + 0.3, 1, r.G.cloth); f.put('books', x + 1.25, 0, 0.5, 0.4); sheets(f.at(0.6 + x, 0.02, d + 0.8), r.G.R, 4, 0.5); f.put('scrolls', x - 1.3, 0, 0.45); S.painting(f, x, 1.5, 1.3, r.o.chart || (r.G.R() < 0.5 ? ART.map : ART.sketch), { frame: 'timber', fc: '#6a5040', z: 0.03 }); }],
  books: [1.6, (r, f, x) => { back(f, 'bookcase', x, { s: 0.98 }); f.put('books', x + 1.3, 0, 0.6, 1); if (r.G.R() < 0.5) f.put('lectern', x - 0.5, 0, 1.4, 0.3); else f.put('armillary', x + 0.4, 0, 1.5); }],
  lounge: [1.9, (r, f, x) => { back(f, 'sofa', x, { t: r.G.cloth, gap: 0.2 }); for (const s of [-1, 1]) back(f, 'sidetable', x + s * 1.5, { gap: 0.3 }); f.put('lowtable', x, 0, 1.9); S.painting(f, x, 1.55, 1.7, pic(r), { z: 0.03 }); floorRug(r, f, x, 2.0, 2.4, 3.4, { way: r.G.way }); }],
  divan: [1.7, (r, f, x) => { back(f, 'divan', x, { t: r.G.cloth, gap: 0.2 }); S.tapestry(f, x, 1.2, 1.5, ART.tap[r.G.way], { h: 1.7 }); f.put('hassock', x + 0.5, 0.02, 1.8, 0.3, 1, alt(r)); stand(r, f, x - 1.4, 0.5); }],
  wardrobe: [1.6, (r, f, x) => { back(f, 'wardrobe', x - 0.4); f.put('screen', x + 1.0, 0, 0.9, -0.5, 0.9, alt(r)); }],
  sideboard: [1.5, (r, f, x) => { back(f, 'sideboard', x); S.painting(f, x, 1.6, 1.25, ART.port[2], { z: 0.03 }); f.put('pot', x + 1.35, 0, 0.5); }],
  drawers: [1.3, (r, f, x) => { back(f, 'drawers', x - 0.3); S.painting(f, x - 0.3, 1.7, 1.15, pic(r, true), { z: 0.03 }); back(f, 'chair', x + 0.85, { t: r.G.cloth, gap: 0.2 }); }],
  gallery: [1.6, (r, f, x) => { S.painting(f, x, 1.2, 1.6, pic(r, true), { z: 0.03 }); for (const s of [-1, 1]) { S.painting(f, x + s * 1.25, 1.95, 0.85, pic(r, true), { z: 0.03 }); f.put('urn', x + s * 1.25, 0, 0.55, 0, 0.85); } }],
  tapestry: [1.4, (r, f, x) => { S.tapestry(f, x, 0.9, 1.9, ART.tap[r.G.way], { h: 2.5 }); back(f, 'chest', x, { gap: 0.35 }); }],
  council: [1.9, (r, f, x) => { warTable(f, x, 1.5, r.o.chart); for (const s of [-1, 1]) f.put('armchair', x + s * 1.6, 0, 1.5, -s * PI / 2, 1, r.G.cloth); f.put('chair', x, 0, 0.55, 0, 1, r.G.cloth); S.banner(f, x, 3.5, 1.2, 2.0, r.G.way, null, { z: 0.15 }); }],
  armour: [1.3, (r, f, x) => { f.put('armour', x, 0, 0.6, 0, 1.1, r.G.cloth); S.banner(f, x, 2.95, 1.6, 2.2, r.G.way, null, { z: 0.1 }); for (const s of [-1, 1]) stand(r, f, x + s * 0.95, 0.5); }],
  plants: [1.2, (r, f, x) => { f.put('planter', x, 0, 0.8); f.put('pot', x + 0.85, 0, 0.6, 1); f.put('pot', x - 0.8, 0, 0.9, 2, 0.8); }],
  // ---- soldiers
  bunks: [1.3, (r, f, x) => { const d = back(f, 'bunk', x); f.put('chest', x - 0.4, 0, d + 0.4, 0, 0.85); }],
  cot: [1.3, (r, f, x) => { back(f, 'cot', x, { t: '#5a5448', ry: PI / 2, gap: 0.2 }); f.put('chest', x + 0.3, 0, 1.6, 0.1, 0.8); f.put('stool', x - 0.8, 0, 1.6); }],
  mess: [1.6, (r, f, x) => { f.put('mess', x, 0, 1.3); f.put('bench', x, 0, 0.6); f.put('bench', x + 0.1, 0, 2.0, 0.05); }],
  command: [1.7, (r, f, x) => { warTable(f, x, 1.3, r.o.chart); f.put('stool', x - 0.7, 0, 2.3); f.put('stoolchair', x + 0.6, 0, 0.45); S.painting(f, x, 1.45, 1.35, r.o.chart || ART.map, { frame: 'timber', fc: '#5a4434', z: 0.03 }); }],
  arms: [1.4, (r, f, x) => { back(f, 'rack', x - 0.3, { t: r.G.cloth, gap: 0.2 }); f.put('armour', x + 1.05, 0, 0.6, -0.3, 1, r.G.cloth); }],
  stores: [1.3, (r, f, x) => { f.put('supplies', x - 0.3, 0, 0.7); f.put('sacks', x + 0.9, 0, 1.3, 2, 0.8); }],
  colours: [1.3, (r, f, x) => { back(f, 'bench', x, { gap: 0.25 }); S.banner(f, x, 2.95, 1.3, 2.1, r.G.way, null, { z: 0.12 }); }],
  // ---- the sick
  ward: [1.4, (r, f, x) => { back(f, 'cot', x - 0.3, { t: '#7a8a8a', gap: 0.15 }); back(f, 'nightstand', x + 0.6); f.put('stool', x + 0.6, 0, 1.5); screenRun(f, x + 1.25, 2.1); }],
  surgery: [1.4, (r, f, x) => { back(f, 'surgery', x); S.painting(f, x, 1.6, 1.2, ART.sketch, { frame: 'timber', fc: '#7a6450', z: 0.03 }); f.put('stool', x + 0.5, 0, 1.5); }],
  apothecary: [1.3, (r, f, x) => { back(f, 'apothecary', x); f.put('scrolls', x + 1.2, 0, 0.5); }],
  wash: [1.0, (r, f, x) => { back(f, 'washstand', x); f.put('pot', x + 0.8, 0, 0.5, 0, 0.8); }],
  // ---- homes, ships, camps
  home: [1.5, (r, f, x) => { back(f, 'plainbed', x - 0.3, { t: r.G.cloth }); back(f, 'nightstand', x + 0.95); }],
  kitchen: [1.3, (r, f, x) => { back(f, 'dresser', x); f.put('sacks', x + 0.6, 0, 1.3, 1, 0.7); }],
  hearth2: [1.8, (r, f, x) => { back(f, 'hearth', x, { gap: 0.1, s: 0.9 }); breast(r, f, x, 'blocks', '#a8a098'); hearthFire(r, f, x); f.put('stoolchair', x + 1.3, 0, 2.0, -2.2); f.put('stool', x - 1.1, 0, 1.9); }],
  cabinbed: [1.4, (r, f, x) => { back(f, 'plainbed', x, { t: r.G.cloth, ry: PI / 2 }); f.put('chest', x, 0, 2.0, 0, 0.9); }],
  charts: [1.5, (r, f, x) => { back(f, 'desk', x); f.put('stoolchair', x, 0, 1.5, PI); S.painting(f, x, 1.5, 1.3, ART.map, { frame: 'timber', fc: '#5a4434', z: 0.03 }); f.put('armillary', x + 1.35, 0, 0.6, 0, 0.8); }],
  camp: [1.3, (r, f, x) => { f.put('bedroll', x - 0.5, 0, 1.3, 0.1, 1, r.G.cloth); f.put('bedroll', x + 0.6, 0, 1.4, -0.15, 1, alt(r)); }],
  fire: [1.4, (r, f, x) => { f.put('brazier', x, 0, 1.2); const [wx, wy, wz] = f.w(x, 1.1, 1.2); r.W.fires.push({ x: wx, y: wy, z: wz, s: 0.9 }); r.lamp(f, x, 1.8, 1.5, '#ff8030', 30, 16, true); f.put('cushions', x - 1.1, 0, 1.8, 0, 1, r.G.cloth); f.put('cushions', x + 0.8, 0, 2.0, 1, 1, alt(r)); }],
  // ---- scholars and makers
  workshop: [1.5, (r, f, x) => { back(f, 'workbench', x, { gap: 0.2 }); f.put('stool', x - 0.4, 0, 1.6); S.painting(f, x, 1.65, 1.15, ART.sketch, { frame: 'timber', fc: '#5a4434', z: 0.03 }); }],
  scrolls: [1.3, (r, f, x) => { back(f, 'scrollrack', x - 0.2); f.put('lectern', x + 0.9, 0, 1.3, -0.4); }],
  tailor: [1.5, (r, f, x) => { back(f, 'loom', x - 0.3, { gap: 0.3 }); f.put('mannequin', x + 1.15, 0, 1.0, 0.4, 1, r.G.cloth); }],
  artist: [1.3, (r, f, x) => { f.put('easel', x, 0, 1.2, 0.3); const g = f.at(x, 0, 1.2, 0.3); g.box('timber', 0.74, 0.94, 0.03, 0, 0.84, 0.1, '#6a5040'); g.pic(ART.sketch, 0, 0.87, 0.12, 0.68, 0.88); f.put('sidetable', x + 0.9, 0, 0.9); }],
  crystals: [1.5, (r, f, x) => { f.put('crystals', x, 0, 1.0, 0, 1.1); r.lamp(f, x, 1.6, 1.6, '#80a0ff', 14, 14, true); }],
};

export function warTable(f, x, z, chart = ART.map, s = 1) { f.put('wartable', x, 0, z, 0, s); f.floor(chart.m, x, 0.906 * s, z, 2.1 * s, 1.1 * s, '#d8d0c0', { cell: chart }); }
/** A curtain on a rail standing out from the wall. */
function screenRun(f, x, len, c = '#b8b4a4') {
  const g = f.at(x, 0, len / 2 + 0.1, PI / 2); S.hanging(g, 0, 2.1, len, 1.8, c, { z: 0, depth: 0.05 });
  f.tube('iron', [[x, 2.12, 0.05], [x, 2.12, len + 0.1], [x, 0, len + 0.1]], 0.02, '#ffffff', { n: 5 });
}

/** What each kind of room holds: stand-ins for the layout's fixed pieces, then groups to fill the walls. */
export const ROOMS = {
  manor: { fixed: { bed: 'bed', hearth: 'hearth', table: 'dining', desk: 'study', shelf: 'books' }, fill: ['lounge', 'sideboard', 'gallery', 'wardrobe', 'tapestry', 'drawers', 'divan', 'plants'] },
  tower: { fixed: { bed: 'bed', hearth: 'heater', table: 'council', desk: 'study', shelf: 'books' }, fill: ['divan', 'armour', 'tapestry', 'lounge', 'wardrobe', 'workshop', 'sideboard'] },
  spren: { fixed: { bed: 'bed', hearth: 'crystals', table: 'dining', desk: 'study', shelf: 'scrolls' }, fill: ['gallery', 'divan', 'crystals', 'tapestry', 'lounge'] },
  barrack: { fixed: { bed: 'bunks', hearth: 'hearth2', table: 'mess', desk: 'command', shelf: 'arms' }, fill: ['bunks', 'bunks', 'stores', 'bunks', 'colours', 'arms', 'cot'] },
  infirmary: { fixed: { bed: 'ward', hearth: 'hearth2', table: 'surgery', desk: 'study', shelf: 'apothecary' }, fill: ['ward', 'ward', 'wash', 'ward', 'apothecary', 'ward'] },
  cabin: { fixed: { bed: 'cabinbed', hearth: 'stores', table: 'mess', desk: 'charts', shelf: 'books' }, fill: ['stores', 'wardrobe', 'drawers', 'kegs', 'charts'] },
  tent: { fixed: { bed: 'camp', hearth: 'fire', table: 'mess', desk: 'command', shelf: 'stores' }, fill: ['camp', 'tapestry', 'stores', 'arms', 'divan'] },
  home: { fixed: { bed: 'home', hearth: 'hearth2', table: 'mess', desk: 'study', shelf: 'kitchen' }, fill: ['kitchen', 'drawers', 'stores', 'wash', 'wardrobe', 'plants'] },
};
Object.assign(GROUP, {
  kegs: [1.2, (r, f, x) => back(f, 'kegs', x, { gap: 0.2 })],
  curios: [1.4, (r, f, x) => { back(f, 'curios', x); f.put('urn', x + 1.3, 0, 0.5, 0, 0.8); }],
  gems: [1.4, (r, f, x) => { back(f, 'gemcase', x); f.put('chest', x + 0.4, 0, 1.4, 0.2, 0.9); }],
  engine: [1.6, (r, f, x) => { f.put('engine', x, 0, 1.3, 0, 0.9); r.lamp(f, x, 2.2, 2.2, '#ff9070', 18, 14, true); }],
  model: [1.6, (r, f, x) => { f.put('model', x, 0, 1.6); S.painting(f, x, 2.3, 1.3, ART.land[2], { z: 0.03 }); }],
  altar: [1.8, (r, f, x) => { back(f, 'altar', x, { t: r.G.cloth, gap: 0.3 }); S.painting(f, x, 1.9, 1.7, r.o.icon || ART.mosaic, { z: 0.03 }); r.lamp(f, x, 2, 2, '#ffb070', 18, 14, true); }],
  idol: [1.2, (r, f, x) => { f.put('statue', x, 0, 0.9, 0, 0.95); for (const s of [-1, 1]) stand(r, f, x + s * 1.0, 0.6); }],
  pew: [1.4, (r, f, x) => { back(f, 'stonebench', x, { gap: 0.3 }); S.painting(f, x, 1.3, 1.8, r.o.icon2 || ART.fresco, { frame: 'marble', fc: '#b8b0a0', z: 0.03 }); }],
  stall: [1.6, (r, f, x) => f.put('stall', x, 0, 1.0, 0, 1, r.G.R.pick(['#8a4a3a', '#4a6a7a', '#8a7a4a', '#5a6a4a']))],
  stew: [1.6, (r, f, x) => { f.put('cookfire', x, 0, 1.4); const [wx, wy, wz] = f.w(x, 0.2, 1.4); r.W.fires.push({ x: wx, y: wy, z: wz, s: 0.8 }); r.lamp(f, x, 1.4, 2.0, '#ff8030', 28, 16, true); for (const s of [-1, 1]) f.put('stool', x + s * 1.2, 0, 1.6); }],
  drill: [1.4, (r, f, x) => { f.put('dummy', x - 0.6, 0, 1.0, 0.3, 1, '#8a7a60'); f.put('dummy', x + 0.7, 0, 1.3, -0.4, 1, '#7a6a58'); }],
  herbs: [1.2, (r, f, x) => { back(f, 'washstand', x); f.put('herbs', x, 2.6, 0.3); f.tube('iron', [[x - 0.9, 2.6, 0], [x - 0.9, 2.6, 0.3]], 0.015); f.tube('iron', [[x + 0.9, 2.6, 0], [x + 0.9, 2.6, 0.3]], 0.015); }],
  reading: [1.7, (r, f, x) => { f.put('reading', x, 0, 1.4); for (const s of [-1, 1]) f.put('chair', x + s * 0.6, 0, 0.65, 0, 1, r.G.cloth); f.put('folio', x + 1.0, 0, 2.4, 1); S.painting(f, x, 1.6, 1.6, pic(r), { z: 0.03 }); }],
  wine: [1.4, (r, f, x) => { f.put('winetable', x, 0, 1.4); for (const s of [-1, 1]) f.put('easy', x + s * 1.05, 0, 1.4, -s * PI / 2, 0.95, r.G.cloth); S.painting(f, x, 1.7, 1.4, pic(r), { z: 0.03 }); }],
  sketches: [1.4, (r, f, x) => { back(f, 'drawers', x); for (let i = 0; i < 6; i++) f.pic(i % 3 ? ART.sketch : ART.map, x - 0.9 + (i % 3) * 0.9 + r.G.R.range(-0.1, 0.1), 1.75 + Math.floor(i / 3) * 0.75 + r.G.R.range(-0.08, 0.08), 0.03 + i * 0.003, 0.6, 0.6); f.put('folio', x - 0.8, 0, 1.3); }],
  maps: [1.5, (r, f, x) => { S.painting(f, x, 1.3, 1.8, (r.maps = (r.maps || 0) + 1) % 2 ? r.o.chart || ART.plains : ART.map, { frame: 'timber', fc: '#5a4434', z: 0.03 }); f.put('scrolls', x - 1.2, 0, 0.5); f.put('lectern', x + 0.9, 0, 1.1, -0.3); }],
  sparse: [1.2, (r, f, x) => { back(f, 'chest', x, { gap: 0.25 }); S.banner(f, x, 3.3, 1.0, 2.2, r.G.way, null, { z: 0.12 }); }],
});
const T = (fixed, fill) => ({ fixed: { ...ROOMS.manor.fixed, ...fixed }, fill });
Object.assign(ROOMS, {
  conclave: T({ table: 'reading' }, ['books', 'scrolls', 'lounge', 'gallery', 'sideboard', 'maps', 'plants']),
  soldier: T({ bed: 'home', table: 'council' }, ['armour', 'maps', 'sparse', 'arms', 'drawers', 'wardrobe']),
  opulent: T({ table: 'wine' }, ['lounge', 'curios', 'divan', 'sideboard', 'gallery', 'plants', 'tapestry']),
  artist: T({ table: 'reading' }, ['artist', 'sketches', 'books', 'lounge', 'wardrobe', 'divan']),
  collector: T({ table: 'curios', shelf: 'curios' }, ['curios', 'gems', 'gallery', 'lounge', 'scrolls', 'tapestry']),
  temple: T({ bed: 'pew', hearth: 'altar', table: 'idol', desk: 'scrolls', shelf: 'pew' }, ['idol', 'pew', 'tapestry', 'pew', 'plants']),
  reserve: T({ bed: 'gems', table: 'reading', shelf: 'gems' }, ['gems', 'scrolls', 'gems', 'maps', 'stores']),
  shop: T({ bed: 'tailor', table: 'tailor', shelf: 'wardrobe' }, ['tailor', 'drawers', 'tailor', 'stores', 'lounge']),
  market: T({ bed: 'stall', table: 'stall', desk: 'stores', shelf: 'stall', hearth: 'stew' }, ['stall', 'stores', 'stall', 'kegs']),
  country: T({ table: 'dining' }, ['kitchen', 'drawers', 'lounge', 'wardrobe', 'gallery', 'plants']),
  scholar: T({ table: 'reading', hearth: 'heater' }, ['books', 'workshop', 'scrolls', 'maps', 'books', 'divan']),
  maker: T({ table: 'workshop', hearth: 'engine', shelf: 'workshop' }, ['workshop', 'books', 'engine', 'stores', 'scrolls']),
  modelroom: T({ table: 'model', hearth: 'heater' }, ['maps', 'books', 'council', 'scrolls']),
  drillhall: T({ bed: 'drill', table: 'arms', desk: 'command', shelf: 'arms', hearth: 'heater' }, ['arms', 'drill', 'armour', 'colours', 'drill']),
  warroom: T({ bed: 'maps', table: 'council', desk: 'command', shelf: 'arms', hearth: 'hearth2' }, ['maps', 'armour', 'colours', 'arms', 'scrolls', 'stores', 'books', 'sparse']),
  bridge: T({ bed: 'bunks', hearth: 'stew', table: 'mess', desk: 'command', shelf: 'arms' }, ['bunks', 'camp', 'bunks', 'stores', 'arms', 'colours', 'cot']),
  hideout: T({ bed: 'camp', hearth: 'fire', table: 'stores', desk: 'surgery', shelf: 'stores' }, ['stores', 'camp', 'arms', 'kegs']),
  surgery: T({ bed: 'ward', hearth: 'hearth2', table: 'surgery', desk: 'study', shelf: 'apothecary' }, ['herbs', 'ward', 'apothecary', 'kitchen', 'books']),
  village: T({ bed: 'camp', hearth: 'stew', table: 'mess', desk: 'workshop', shelf: 'kitchen' }, ['camp', 'stores', 'herbs', 'arms', 'kegs']),
});

/** Builds one group and claims its stretch of wall. */
export function place(room, side, x, name) {
  const [half, fn] = GROUP[name]; fn(room, room.wall(side), x); room.take(side, x, half * 0.8);
}
/** Fills what is left of the walls. */
export function fill(room, list, { sides = [3, 0, 1, 2], space = 0.5, max = 99 } = {}) {
  let n = room.G.R.int(0, list.length - 1), done = 0;
  for (const side of sides) for (const [a, b] of room.gaps(side, 2.0)) {
    // choose as many groups as fit, then spread them evenly
    const pick = []; let used = 0;
    for (let tries = 0; tries < list.length && done + pick.length < max; tries++) { const g = list[n++ % list.length], w = GROUP[g][0] * 2; if (used + w <= b - a) { pick.push(g); used += w + space; tries = -1; } }
    const spare = (b - a - used + (pick.length ? space : 0)) / (pick.length + 1); let x = a + spare;
    for (const g of pick) { const half = GROUP[g][0]; place(room, side, x + half, g); x += half * 2 + space + spare; done++; }
  }
}

export function sheets(f, R, n, r = 0.8) { for (let i = 0; i < n; i++) f.at(R.range(-r, r), 0.004 + i * 0.002, R.range(-r, r), R() * 6).floor('paper', 0, 0, 0, 0.21, 0.28, '#cfc4ac'); }
