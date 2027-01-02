// Interiors: swaps crude stand-ins for furnished pieces and dresses each place.
import { rng, hash } from '../../../core/util.js';
import { sweep } from './art.js';
import { placeOf } from './place.js';
import * as A from './pictures.js';
import { adopt, sweepSurfaces } from './surfaces.js';
import { scheme, vaultScheme } from './schemes.js';
import { fitOut } from './fitout.js';
import { FURNISH } from './furniture.js';
import { modelSize } from '../build.js';
import * as Gr from './grand.js';
import * as Cb from './cabins.js';
import { MACHINES } from './machines.js';
import * as Wk from './works.js';
import * as Hl from './hull.js';
import * as Un from './under.js';
import { HOARD } from './hoard.js';
import { jail } from './jail.js';
import * as Hm from './home.js';

export const INDOOR = new Set('study hut lab hotel house cabinwood office hospital hall tokyo church castle bar sub plane tunnel vault crypt jail hold'.split(' '));

// What each kind of room hangs, lays and pins up.
function taste(S) {
  const n = S.name, k = S.v.kind, p = S.place, modern = S.era === 90, pac = ['tobacconist', 'calagua', 'comstock', 'briefing'].includes(p) || k === 'hypo' || k === 'bureau' || n === 'lab';
  const t = { art: modern ? 'modern' : 'classic', style: modern ? 'thin' : 'gilt', rugs: modern ? 'rugs90' : 'rugs', maps: modern ? 'maps90' : pac ? 'mapsPac' : 'maps40', screens: 'screens', docs: null };
  if (n === 'study') Object.assign(t, { art: p === 'barracks' || p === 'chattan' ? 'sea' : p === 'calagua' ? 'tropic' : 'classic', style: p === 'pontifex' ? 'wood' : 'gilt', rugs: 'rugs' });
  if (p === 'briefing') t.maps = ['chalk2', 'luzon'];
  if (p === 'ultra') t.maps = ['med'];
  if (p === 'chattan') t.maps = ['atlantic'];
  if (p === 'qwghlm') t.art = ['wreck', 'gent2', 'gent3'];
  if (k === 'hypo') t.maps = ['chalk', 'pacific'];
  if (k === 'bureau') t.maps = ['pacific'];
  if (n === 'hut' && !k) t.maps = ['atlantic'];
  if (n === 'hut') t.docs = ['cipher', 'cipher', 'doc'];
  if (k === 'pages') t.docs = ['codebook'];
  if (n === 'lab') { t.maps = ['chalk3', 'chalk2']; t.docs = ['cipher', 'letter']; }
  if (n === 'hotel') Object.assign(t, { art: k === 'lobby' ? (p === 'tokyo' ? ['ink', 'maples'] : 'tropic') : ['tropic', 'palm', 'harbor', 'lilies'], style: k === 'lobby' ? 'gilt' : 'wood', rugs: ['swan', 'ushak', 'tekke'], maps: ['asia', 'cables', 'topo'] });
  if (k === 'phreak') t.screens = ['s_ghost', 's_term'];
  if (n === 'house') Object.assign(t, { art: k === 'rich' ? ['abstract', 'lilies', 'seine'] : modern ? 'modern' : 'home', style: modern ? (k === 'rich' ? 'thin' : 'wood') : 'wood' });
  if (k === 'hack') Object.assign(t, { screens: ['s_term', 's_gui', 's_net'], rugs: ['kilim'] });
  if (n === 'cabinwood') t.rugs = ['braid'];
  if (n === 'castle') Object.assign(t, { rugs: ['ushak'], maps: ['atlantic'] });
  if (n === 'office') t.maps = ['whiteboard', 'cables'];
  if (n === 'bar') Object.assign(t, { art: p === 'pirate' ? 'sea' : modern ? ['seine', 'abstract', 'river'] : 'land', style: 'wood' });
  if (k === 'cellar') t.maps = [p === 'plot' ? 'luzon' : 'chalk3'];
  if (n === 'crypt') t.screens = ['s_net', 's_term'];
  if (n === 'hall') t.docs = modern ? ['doc', 'printout'] : ['doc'];
  return t;
}

const SWAP = {
  painting(S, b, o, s) { const t = S.taste; A.framed(b, o.art || S.deal(t.art), 0, 0, -0.04, 0, 1.25, { style: o.style || t.style, light: t.style === 'gilt' && s > 1 }); },
  mapboard(S, b, o) { A.board(b, o.art || S.deal(S.taste.maps), o); },
  papers(S, b) { A.papers(b, S.rr, S.era === 90, { docs: S.taste.docs }); },
  deck(S, b) { A.cards(b, S.rr, 5); },
  shelfbooks(S, b) { A.bookcase(b, S.rr, { modern: S.era === 90 && S.name !== 'study' }); },
  globe(S, b) { A.globe(b, S.rr); },
  crt(S, b, o) { A.crt(b, S.rr, o.art || S.deal(S.taste.screens)); },
  servers(S, b) { A.servers(b, S.rr); },
  gauges(S, b, o) { A.panel(b, o.art || (S.name === 'sub' ? 'm_sub' : 'm_radio')); },
};
Object.assign(SWAP, FURNISH, MACHINES, HOARD, Un.WORKS);
export const SWAPS = SWAP;

export function prepare(S) {
  sweep(); sweepSurfaces();
  adopt(S.b); adopt(S.far);
  if (!INDOOR.has(S.name)) return;
  S.place = placeOf(S); S.rr = rng(hash(`rooms${S.seed}${S.name}${S.v.kind || ''}`)); S.deal = A.dealer(S.rr); S.taste = taste(S);
  S.scheme = scheme(S); S.vaultScheme = vaultScheme(S);
  const room = S.room.bind(S);
  S.room = (w, d, h, o = {}) => room(w, d, h, { ...o, ...S.scheme });
  const b = S.b, put = b.put.bind(b);
  b.raw = put;
  b.put = (name, x = 0, y = 0, z = 0, ry = 0, s = 1, o = {}) => {
    if (name === 'rug') { const n = o.art || S.deal(S.taste.rugs); A.rug(S, n, x, z, ry, n === 'braid' ? 3 * s : 2.8 * s, 3.8 * s); return b; }
    const f = !o.raw && SWAP[name];
    if (!f) return put(name, x, y, z, ry, s, o);
    if (name === 'roses' && S.lastTop) y = S.lastTop;
    b.push(x, y, z, ry, o.rx || 0, o.rz || 0, s);
    const e = b.M.elements, w = [e[12], e[13], e[14], Math.atan2(e[8], e[10])];
    const r = f(S, b, o, s);
    b.pop();
    if (r === false) return put(name, x, y, z, ry, s, o);
    A.mark(S, name, w[0], w[1], w[2], w[3], r || SIZE[name] || modelSize(name), typeof s === 'number' ? s : s[0]);
    return b;
  };
}
export const SIZE = { painting: [1.3, 1, 0.07], mapboard: [2.5, 2.25, 0.11], papers: [0.3, 0.04, 0.37], deck: [0.32, 0.02, 0.11], shelfbooks: [1.66, 2.4, 0.41], globe: [0.65, 1.38, 0.56], crt: [0.45, 0.49, 0.74], servers: [0.7, 2.1, 1.03], gauges: [1.6, 2, 0.2] };

export const DRESS = {
  hotel: S => (S.v.kind === 'lobby' ? Gr.lobby : Hm.hotel)(S),
  study: Hm.study, house: Hm.house, cabinwood: Hm.cabinwood, office: Hm.office, hospital: Hm.hospital, bar: Hm.bar, tokyo: Hm.tokyo,
  hall: S => (S.v.kind === 'air' ? Gr.airport : S.v.kind === 'palace' ? Gr.palace : Gr.ballroom)(S),
  church: Gr.church, castle: Gr.castle,
  plane: S => { const k = S.v.kind; if (k === 'air' || k === 'first') Cb.airliner(S); else if (k === 'tube') Cb.tube(S); else if (k !== 'train') Cb.transport(S); },
  hut: Wk.hut, lab: Wk.lab, sub: Hl.sub,
  vault: Un.vault, tunnel: Un.tunnel, crypt: Un.crypt, hold: Un.hold, jail,
};
export function build(S) { if (!S.rr) return; if (S.ownTrim !== undefined) S.ornate = S.ownTrim; fitOut(S); DRESS[S.name]?.(S); }
