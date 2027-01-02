// What each room is finished in: floor, walls, ceiling, dado and joinery.
import { F } from './surfaces.js';

const W = { grime: 0.02, macro: 0.05, age: 0.2 };
const WORN = { grime: 0.1, macro: 0.14, age: 0.7, wear: 0.7 };
const t = (n, color, alb, o = {}) => F(n, { color, alb, ...W, ...o });
const SATIN = { parquet: 1.5, oakfloor: 1.4, veneer: 1.3, panels: 1.2, slab: 1.2, checker: 1.5 };
const n = (name, alb, o = {}) => F(name, { alb, ...W, ...(SATIN[name] ? { rough: SATIN[name] } : {}), ...o });
const ceil = (c = 0xfff6e8, a = 0.5) => t('paint', c, a, { bump: 0.5 });
const wood = (a = 0.08, o = {}) => n('veneer', a, o);
const white = (a = 0.5) => t('paint', 0xfff8ee, a, { rough: 0.6, matte: 0.3 });
const brass = () => t('brushed', 0xc8a878, 0.3, { metal: 0.85, rough: 1.25, wear: 0.2, macro: 0.15 });
const steel = (a = 0.3) => t('brushed', 0xd8e0e8, a);

// Shared finishes for furniture and fittings.
export const FIN = {
  walnut: () => wood(0.08, { desat: 0.3 }), ebony: () => wood(0.045, { desat: 0.3 }), oak: () => n('oak', 0.14, { rough: 1.2, desat: 0.25 }),
  marble: () => n('marble', 0.42, { rough: 1.6 }), darkmarble: () => n('darkmarble', 0.05),
  gilt: brass, steel, white,
  conc: (a = 0.2) => t('formed', 0xd8d4cc, a, { ...WORN, grime: 0.06 }),
  cloth: (c, a = 0.22) => t('linen', c, a, { scale: 0.6 }),
  velvet: (c, a = 0.12) => t('velvet', c, a, { scale: 0.6 }),
  hide: (c, a = 0.08) => t('hide', c, a),
  paint: (c, a = 0.4) => t('paint', c, a, { bump: 0.5 }),
};

const STUDY = {
  barracks: () => ({ wall: t('paint', 0xe8dcc0, 0.36), wains: t('boards', 0x6a7a68, 0.12), trim: wood(0.07) }),
  chattan: () => ({ wall: t('damask', 0x98a490, 0.2), wains: n('panels', 0.08), trim: wood(0.07), floor: n('parquet', 0.14) }),
  ultra: () => ({ wall: t('damask', 0xb07a68, 0.15), wains: n('panels', 0.08), trim: wood(0.07), floor: n('parquet', 0.13), ceil: t('coffer', 0xfff0dc, 0.45, { scale: 1.4 }), beams: 0 }),
  tobacconist: () => ({ wall: n('floral', 0.26, { age: 0.5 }), wains: t('boards', 0x8a6a50, 0.1), trim: wood(0.08), floor: n('oldfloor', 0.13) }),
  calagua: () => ({ wall: t('paint', 0xf0d8b0, 0.38), wains: n('panels', 0.1), trim: wood(0.1), floor: n('terracotta', 0.14) }),
  comstock: () => ({ wall: t('paint', 0xd8d0b0, 0.34), wains: n('panels', 0.1), trim: wood(0.09), floor: n('oakfloor', 0.12) }),
  pontifex: () => ({ wall: t('damask', 0x7088b0, 0.16), wains: n('panels', 0.07), trim: wood(0.06), floor: n('parquet', 0.12) }),
  briefing: () => ({ wall: t('paint', 0xc8d0b8, 0.32, WORN), wains: t('boards', 0x70785a, 0.12, WORN), trim: wood(0.08), floor: n('oldfloor', 0.13, WORN) }),
  qwghlm: () => ({ wall: n('panels', 0.1), wains: n('panels', 0.07), trim: wood(0.06), floor: n('parquet', 0.12) }),
  mansion: () => ({ wall: t('damask', 0x6a9070, 0.15), wains: n('panels', 0.08), trim: wood(0.07), floor: n('parquet', 0.13) }),
};

// Overrides for the options of room(), plus `dado` (a painted band) and `curtain`.
export function scheme(S) {
  const k = S.v.kind, p = S.place, old = S.era === 40;
  switch (S.name) {
    case 'study': return { floor: n('parquet', 0.14), wall: k === 'lib' ? n('panels', 0.1) : t('damask', 0xb0a888, 0.22), ceil: ceil(0xfff4e4, 0.42), wains: n('panels', 0.08), trim: wood(0.07), curtain: t('velvet', 0x7a4a40, 0.09), ...(STUDY[p]?.() || {}) };
    case 'hut':
      if (k === 'hypo' || k === 'bureau') return { floor: k === 'hypo' ? n('oldlino', 0.13, { ...WORN, desat: 0.5 }) : n('oldfloor', 0.13, WORN), wall: t('oldpaint', 0xe0dcc8, 0.3, { ...WORN, bump: 0.5 }), dado: t('oldpaint', k === 'hypo' ? 0x7088a0 : 0x80906a, 0.14, WORN), ceil: t('formed', 0xd8d4c8, 0.24, WORN), trim: t('paint', 0x8090a0, 0.16, WORN), beams: 0 };
      if (k === 'pages') return { floor: t('screed', 0xd0c8c0, 0.13, WORN), wall: t('brick', 0xe0d8c8, 0.26, WORN), ceil: n('oldfloor', 0.12, WORN), trim: wood(0.08, WORN) };
      return { floor: n('oldfloor', 0.13, WORN), wall: t('boards', 0xd8d0b0, 0.26, WORN), dado: t('boards', 0x6a8060, 0.12, WORN), ceil: t('boards', 0xe0d8c0, 0.24, WORN), trim: t('paint', 0x6a7860, 0.1, WORN), beams: 0 };
    case 'lab': return k === 'x' ? { floor: t('slabfloor', 0xc8c4bc, 0.13, WORN), wall: t('bunker', 0xc8c8c0, 0.2, WORN), ceil: t('formed', 0xc8c8c0, 0.18, WORN) }
      : k === 'base' ? { floor: t('screed', 0xc0b8a8, 0.13, WORN), wall: n('worn', 0.2, WORN), ceil: t('formed', 0xb0a898, 0.16, WORN) }
      : { floor: n('lino', 0.16, { desat: 0.5, age: 0.5 }), wall: t('block', 0xd8dcc8, 0.28, { age: 0.5 }), dado: t('block', 0x78908a, 0.14, { age: 0.5 }), ceil: t('formed', 0xd8d4cc, 0.22) };
    case 'hotel':
      if (k === 'lobby') return p === 'tokyo' ? { floor: n('slab', 0.4), wall: n('limestone', 0.36), ceil: t('coffer', 0xfff4e8, 0.45, { scale: 2 }), wains: n('darkmarble', 0.05), trim: wood(0.06) }
        : { floor: n('slab', 0.4), wall: t('paint', 0xf8e4c4, 0.4), ceil: t('coffer', 0xffe8c8, 0.42, { scale: 2 }), wains: n('panels', 0.1), trim: wood(0.1) };
      return { floor: p === 'foote' || k === 'night' || k === 'phreak' ? n('scroll', 0.09, { desat: 0.45, scale: 1.1 }) : t('hotelcarpet', 0xb8a088, 0.13), wall: k === 'maps' ? t('stripe', 0xe8d8b8, 0.36) : t('damask', p === 'foote' ? 0xd8b890 : 0xe8d0b0, 0.34), ceil: ceil(), trim: wood(0.08), curtain: t('velvet', p === 'foote' ? 0x8a3a30 : 0x9a7a50, 0.14) };
    case 'house':
      if (old) return { floor: n('oakfloor', 0.12, { age: 0.4 }), wall: p === 'bedroom' ? n('silk', 0.3, { desat: 0.4 }) : n('floral', 0.32), ceil: ceil(), wains: t('boards', 0xe8e0c8, 0.36), trim: white(0.42), curtain: t('velvet', 0xa87868, 0.18), frame: 0xc8c0a8 };
      if (k === 'hack') return { floor: n('oakfloor', 0.13), wall: n('cedar', 0.16), ceil: n('cedar', 0.14), trim: wood(0.08), beams: 2.6 };
      if (k === 'care') return { floor: t('carpet', 0xa0a8b8, 0.16), wall: t('stripe', 0xd0e0d0, 0.38), ceil: ceil(), trim: white(), curtain: t('linen', 0xa8c0b0, 0.3), frame: 0xd0d0c8 };
      if (k === 'rich') return { floor: n('slab', 0.4), wall: t('paint', 0xf0e8dc, 0.42), ceil: ceil(0xffffff, 0.45), trim: wood(0.07) };
      return { floor: n('oakfloor', 0.16), wall: t('paint', 0xe8e4dc, 0.42), ceil: ceil(0xffffff), trim: white(), frame: 0x404448 };
    case 'cabinwood': return p === 'bischoff' ? { floor: n('oldfloor', 0.13, WORN), wall: t('oldpaint', 0xe0d8c0, 0.3, WORN), ceil: t('boards', 0xc8b8a0, 0.2, WORN), wains: t('boards', 0x708090, 0.13, WORN), trim: wood(0.07, WORN) }
      : { floor: n('oldfloor', 0.13, WORN), wall: n('logs', 0.14, WORN), ceil: n('oldfloor', 0.12, WORN), trim: wood(0.07, WORN) };
    case 'office':
      if (k === 'flat') return { floor: n('terracotta', 0.15, { desat: 0.55 }), wall: t('paint', 0xe8e4d8, 0.38, { age: 0.4 }), ceil: ceil(0xffffff, 0.4), trim: wood(0.1) };
      if (k === 'gov') return { floor: t('hotelcarpet', 0x7080a0, 0.13), wall: n('panels', 0.13), ceil: n('ceiling', 0.45), trim: wood(0.08) };
      return { floor: n('offcarpet', 0.14), wall: t('paint', 0xe8e8e0, 0.44), ceil: n('ceiling', 0.45), trim: t('paint', 0x707070, 0.1) };
    case 'hospital': return { floor: old ? n('oldlino', 0.18, { desat: 0.6 }) : n('lino', 0.24), wall: t('paint', 0xd0e8d8, 0.42), ceil: old ? ceil() : n('ceiling', 0.45), wains: t('whitetile', 0xb0d0c0, 0.36), trim: white(0.45), frame: 0xc8ccc4 };
    case 'hall':
      if (k === 'air') return { floor: p === 'kinakuta' ? n('slab', 0.4, { scale: 3 }) : n('terrazzo', 0.34, { scale: 3 }), wall: p === 'naia' ? n('limestone', 0.34) : t('paint', 0xe0e4e8, 0.42), ceil: t('slats', 0xe8e8e8, 0.36, { scale: 3 }) };
      if (k === 'palace') return { floor: n('slab', 0.4, { scale: 3 }), wall: n('marble', 0.42, { scale: 3 }), ceil: t('coffer', 0xffe4b8, 0.42, { scale: 2.5 }), wains: n('iznik', 0.2), trim: brass() };
      return { floor: n('parquet', 0.16, { scale: 3 }), wall: old ? t('paint', 0xf0dcc0, 0.36) : t('damask', 0xe0c098, 0.3, { scale: 1.2 }), ceil: t('coffer', 0xfff0d8, 0.4, { scale: 2.5 }), wains: n('panels', 0.09), trim: brass() };
    case 'tokyo': return { floor: n('tatami', 0.16), wall: wood(0.07), ceil: n('cedar', 0.06, { desat: 0.4 }) };
    case 'church':
      if (k === 'grand') return { floor: n('checker', 0.14, { scale: 3.2, age: 0.6, rough: 1.6 }) };
      if (S.v.castle) return {};
      return { floor: n('oldfloor', 0.13), wall: t('oldpaint', 0xf0e8d8, 0.34, { age: 0.4 }), ceil: n('oldfloor', 0.12), trim: wood(0.07), beams: 2.2 };
    case 'castle': return { ceil: n('oldfloor', 0.08, WORN), trim: wood(0.06, WORN) };
    case 'bar':
      if (k === 'japan') return { floor: n('tatami', 0.16), wall: t('oldpaint', 0xe0c8a0, 0.32), ceil: n('cedar', 0.12), trim: wood(0.06) };
      if (k === 'pub') return { floor: n('oldfloor', 0.12, WORN), wall: t('oldpaint', 0xe0d0b0, 0.3, WORN), ceil: t('oldpaint', 0xd8c8a8, 0.26, WORN), wains: n('panels', 0.08, WORN), trim: wood(0.06, WORN) };
      return { floor: n('oldfloor', 0.13), wall: p === 'campus' ? ['brick', { desat: 0.3, alb: 0.13, grime: 0.05 }] : n('panels', 0.11), ceil: t('tin', 0xc8a878, 0.2), wains: n('panels', 0.08), trim: wood(0.07), beams: 0 };
    case 'plane': return k === 'train' ? { floor: n('scroll', 0.1, { desat: 0.4, scale: 1.1 }), wall: n('panels', 0.12), ceil: ceil(0xf0e0c0, 0.4), wains: wood(0.08), trim: wood(0.06) } : {};
    case 'jail':
      if (k === 'room' || k === 'visit') return { floor: n('lino', 0.16, { ...WORN, desat: 0.6 }), wall: t('block', 0xc8d0c0, 0.3, WORN), dado: t('block', 0x6a8070, 0.14, WORN), ceil: n('ceiling', 0.32, WORN) };
      return { floor: n('flags', 0.13, { ...WORN, desat: 0.5, scale: 6 }), wall: n('ashlar', 0.2, { ...WORN, desat: 0.5, grime: 0.18 }), ceil: t('bunker', 0xb8b0a0, 0.16, WORN) };
    case 'hold': return k === 'locker' ? { floor: n('lino', 0.16, { ...WORN, desat: 0.7 }), wall: t('subway', 0xe0e8f0, 0.38, WORN), ceil: t('boards', 0xd0d8e0, 0.3, WORN) } : {};
  }
  return {};
}

// Finishes for vaulted spaces.
export function vaultScheme(S) {
  const k = S.v.kind;
  if (S.name === 'sub') return k === 'wreck' ? { wall: n('chipped', 0.1, { ...WORN, color: 0x90a090, desat: 0.5, scale: 3 }), floor: n('plating', 0.1, WORN) } : { wall: t('riveted', 0xc8ccb8, 0.22, WORN), floor: n('deckplate', 0.12, WORN) };
  if (S.name === 'plane') {
    if (k === 'air' || k === 'first') return { wall: n('lining', 0.45, { age: 0.05, macro: 0.02 }), floor: k === 'first' ? n('scroll', 0.1, { desat: 0.4, scale: 1.1 }) : n('aircarpet', 0.13) };
    if (k === 'tube') return { wall: t('hull', 0xe0d0a8, 0.26, { ...WORN, seam: 1.2 }), floor: n('oldfloor', 0.12, WORN) };
    return { wall: t('riveted', 0x98a080, 0.15, { ...WORN, metal: 0.3 }), floor: n('deckplate', 0.12, WORN) };
  }
  if (S.name === 'crypt') return { wall: n('cavern', 0.16, { desat: 0.8, color: 0xb0c0d8, scale: 9, grime: 0.1, macro: 0.25 }), floor: k === 'built' ? t('raised', 0xc0c8d0, 0.11, { scale: 1.2 }) : t('slabfloor', 0xb0c0d0, 0.14, { ...WORN, rough: 0.8, scale: 6 }) };
  if (S.name === 'vault') return { wall: t('shuttered', 0xc8b8a0, 0.16, { ...WORN, grime: 0.2, macro: 0.25, scale: 6 }), floor: t('slabfloor', 0xc0b0a0, 0.12, { ...WORN, grime: 0.2, macro: 0.2, scale: 5 }) };
  if (S.name === 'tunnel') return k === 'burnt' ? { wall: t('bunker', 0x8a8078, 0.1, { ...WORN, grime: 0.25 }) } : { wall: n('cavern', 0.15, { desat: 0.3, grime: 0.1, macro: 0.25 }) };
  if (S.name === 'hold' && k === 'cellar') return { wall: n('ashlar', 0.17, { ...WORN, desat: 0.4 }), floor: n('flags', 0.13, { ...WORN, scale: 5 }) };
  return {};
}
