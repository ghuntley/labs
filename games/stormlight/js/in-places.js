// What makes one named place differ from another of the same kind.
import { ART } from './in-kit.js';

const A = ART, L = A.land, P = A.port;
// [test on the place, test on the objective (or null), theme]. The first match wins.
const CHAMBERS = [
  [/crystal pillar|reservoir|caverns beneath/i, null, { set: 'maker', dark: true, wc: '#a89c98' }],
  [/model room/i, null, { set: 'modelroom' }],
  [/mraize|ghostblood/i, null, { set: 'collector', wc: '#8a7a80', silk: '#4a2a3a', wood: '#4a3428', pics: [[A.void, L[1]], [P[2], A.void]], rug: A.rug[3] }],
  [/gemstone reserve/i, null, { set: 'reserve', kind: 'manor', wall: 'blocks', wc: '#b0b0a8', floor: 'inlay', view: 3, bare: true }],
  [/temple|devotary|monastery|hermitage|retreat|oathgate/i, null, { set: 'temple', kind: 'manor', wall: 'blocks', wc: '#c8c0b0', floor: 'inlay', fc: '#8e8278', bare: true, icon: A.mosaic, icon2: A.fresco, medallion: true }],
  [/tailor|cobbler/i, null, { set: 'shop', kind: 'manor', wc: '#c8b8a0', floor: 'boards' }],
  [/market/i, null, { set: 'market', kind: 'home' }],
  [/listener|singer town|narak|reshi/i, null, { set: 'village', kind: 'barrack', wall: 'rock', wc: '#b0a090', floor: 'flags', fc: '#8a7c70', rug: A.rug2[1], dome: true }],
  [/hideout|abandoned|safehouse/i, null, { set: 'hideout', kind: 'barrack', dark: true }],
  [/warcenter|war room|council/i, null, { set: 'warroom', chart: A.plains }],
  [/bridge four|lumberyard/i, null, { set: 'bridge', rug: A.rug2[1] }],
  [/practice ground|arena/i, null, { set: 'drillhall' }],
  [/surgery|lirin/i, null, { set: 'surgery' }],
  [/shallan/i, null, { set: 'artist', pics: [[A.garden, L[2]], [A.sketch, P[1]]], rug: A.rug2[0] }],
  [/conclave|kharbranth|palanaeum|taravangian|rysn/i, null, { set: 'conclave', wc: '#cfc0b0', silk: '#6a4a5a', view: 3, floor: 'inlay', fc: '#8e8278', pics: [[L[3], L[1]], [A.king, A.scholar, P[3]]], bells: true }],
  [/sebarial|ialai/i, null, { set: 'opulent', wc: '#d8c0a0', silk: '#8a6a3a', rug: A.rug2[2], rug2: A.rug[3] }],
  [/dalinar|kholin warcamp|elhokar|pinnacle|amaram/i, null, { set: 'soldier', chart: A.plains, rug: A.rug2[3], rug2: A.rug2[3], pics: [[A.battle, L[0]], [P[0], P[3]]], stone: true, view: 2 }],
  [/davar/i, null, { set: 'manor', wc: '#c0b8a8', silk: '#6a4a44', wood: '#6a4c3c', rug: A.rug2[0], pics: [[A.garden, L[1]], [P[0], P[1], P[2]]], worn: true }],
  [/hearthstone|hornhollow|bornwater|countryside/i, null, { set: 'country', kind: 'home', wc: '#c8b498', floor: 'boards', wood: '#8a6a4c', rug: A.rug2[0], view: 2 }],
  [/azir|yeddaw|emul|laqqi/i, null, { set: 'opulent', kind: 'manor', wc: '#d0a880', silk: '#7a3a2a', floor: 'inlay', rug: A.rug2[2], way: 3, pointed: true }],
  [/thaylen/i, null, { view: 3, silk: '#3a5a58', pics: [[L[3], L[1]], [P[1], P[2]]] }],
  [/^(?!.*urithiru).*(caravan|expedition|camp|frostlands|shattered plains|plateau|march)/i, null, { kind: 'tent', chart: A.plains, rug: A.rug2[1] }],
  [/^(?!.*urithiru).*(ancient|vision|dream)/i, null, { set: 'temple', kind: 'manor', bare: true, icon: A.radiants, medallion: true }],
  [/urithiru/i, /sword|spear|spar|train|duel|zahel|fight|guard/i, { set: 'drillhall' }],
  [/urithiru/i, /fabrial|navani|engineer|device|machine/i, { set: 'maker' }],
  [/urithiru/i, /read|research|study|translat|jasnah|record|book|scholar/i, { set: 'scholar' }],
  [/urithiru/i, /council|meeting|plan|map|coalition|highprince|strateg/i, { set: 'warroom' }],
  [/urithiru/i, /draw|sketch|shallan|veil/i, { set: 'artist' }],
  [/kholinar/i, null, { view: 1, pics: [[L[0], A.battle, A.garden], [P[0], A.scholar, P[3]]] }],
];
// Rooms in Urithiru that the story does not name take one of these.
const TOWER = [{ set: 'tower' }, { set: 'scholar', rug: A.rug2[3] }, { set: 'tower', fill: ['lounge', 'wine', 'plants', 'gallery', 'sideboard'], rug: A.rug2[0] }, { set: 'warroom' }, { set: 'opulent', rug: A.rug2[2] }];
const MANOR = [{ set: 'manor' }, { set: 'manor', silk: '#4a5a6a', fill: ['wine', 'books', 'gallery', 'lounge', 'maps'] }, { set: 'opulent', silk: '#4a5a48', floor: 'inlay', fc: '#8e8278' }];

/** The look and furnishing of a chamber. */
export function chamberTheme(kind, G, known) {
  let t = {};
  if (kind !== 'cabin' && kind !== 'spren' && kind !== 'tent') {
    const hit = CHAMBERS.find(([p, o]) => p.test(G.place) && (!o || o.test(G.obj)));
    if (hit) t = { ...hit[2] };
    // a place the story has already typed keeps its type unless the theme speaks to it
    if (known && t.kind && t.kind !== kind && !(kind === 'manor' && /home|manor/.test(t.kind))) { if (!/temple|reserve|shop|village/.test(t.set || '')) t = { chart: t.chart, view: t.view }; }
    if (kind === 'tower') { delete t.kind; delete t.bare; if (/oathgate/i.test(G.place) && t.set === 'temple') t = {}; }
    if (kind === 'infirmary' && t.set !== 'surgery') t = {};
    if (kind === 'barrack' && t.set && !/bridge|hideout|warroom|drillhall|village|maker/.test(t.set)) t = { chart: t.chart, set: t.set === 'soldier' ? 'warroom' : undefined };
    if (known && kind === 'manor' && t.kind === 'home') t.kind = 'manor';
  }
  if (!t.set) { const k = t.kind || kind; if (k === 'tower') t = { ...TOWER[G.n % TOWER.length], ...t }; else if (k === 'manor') t = { ...MANOR[G.n % MANOR.length], ...t }; }
  if (/shattered plains|warcamp/i.test(G.place)) { t.chart ||= A.plains; t.view ??= 2; }
  for (const k in t) if (t[k] === undefined) delete t[k];
  return t;
}

const PALACES = [
  [/gallery of maps/i, { use: 'maps', chart: A.plains }],
  [/conference|council|amphitheater/i, { use: 'council' }],
  [/temple|monastery|oathgate/i, { use: 'temple' }],
  [/catacomb|ruined|occupied|breach/i, { use: 'ruin', wc: '#8a8078', c: '#9a9088', fl: '#6a625c' }],
];
const COURTS = [
  [/pinnacle|shattered plains|warcamp|king's|feasting/i, { wall: 'blocks', wc: '#b8ac98', c: '#c4b8a4', c2: '#4a4038', fl: '#847a70', view: 2, chart: A.plains, art: [A.battle, A.plains] }],
  [/kharbranth|conclave|veil/i, { wc: '#b8a8a0', c: '#cfc4bc', c2: '#4a3040', fl: '#8a8080', view: 3, bells: true, art: [L[3], A.king] }],
  [/davar|veden|keved|roshone/i, { wc: '#b8a898', c: '#c8b8a8', c2: '#5a2a28', fl: '#80746c', pointed: true, art: [A.garden, A.battle] }],
  [/thaylen/i, { wc: '#a8b0a8', c: '#c8ccc4', c2: '#2e4a48', fl: '#7c8480', view: 3, art: [L[3], L[1]] }],
  [/emul|ashno/i, { wc: '#c8a078', c: '#c8a888', c2: '#5a3424', fl: '#8a7460', pointed: true, band: 'bronze' }],
];
export function palaceTheme(kind, G) {
  const t = { wall: 'plaster', wc: '#c0b098', m: 'marble', c: '#cfc4b0', c2: '#5a4a40', fl: '#8c8278', view: 1, art: [A.fresco, A.relief], chart: A.map };
  const own = { azir: { wc: '#c8a078', c: '#c8a880', c2: '#5a3a28', fl: '#8a7864', band: 'bronze', pointed: true, art: [A.mosaic, A.relief], way: 3 }, spren: { wall: 'marble', wc: '#8890b0', c: '#b0b8d0', c2: '#404868', fl: '#70788c', pointed: true, use: 'council' }, tower: { wall: 'strata', wc: '#d0c4b8', m: 'strata', c: '#c8bcae', c2: '#6a5444', fl: '#b0a090', view: 0, art: [A.radiants, A.mosaic], use: 'council' } }[kind];
  Object.assign(t, own || COURTS.find(c => c[0].test(G.place))?.[1] || {});
  const u = PALACES.find(c => c[0].test(G.place)); if (u && kind !== 'feast') Object.assign(t, u[1]);
  if (kind === 'feast') t.use = 'feast';
  if (!G.place && !kind) t.use = [undefined, 'council', 'maps'][G.v];
  return t;
}
