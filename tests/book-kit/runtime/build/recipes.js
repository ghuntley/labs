// Dressing recipes. Plain data, so games can extend or replace them.
//
// groups[]: { id, at: 'wall'|'corner'|'center'|'free'|'window'|'along', main, n: [min,max] | per (one per N m2),
//             with: [{ q, rel: 'front'|'side'|'around'|'flank'|'beside'|'behind'|'under'|'above'|'on', gap, n, chance, face }],
//             clutter, need }
// A query `q` is an id, '#role', 'glob*', a list tried in order, or { role, tag, ... }.
// clutter: { set: [q...] }   sets used on tops.   wall, ceiling, floor, corner: [{ q, per, y, n }]

const G = (id, at, main, o = {}) => ({ id, at, main, ...o });
const W = (q, rel, o = {}) => ({ q, rel, ...o });

export const CLUTTER = {
  home: ['#book', '#vessel', '#clutter', '#paper', '#plant_small'],
  desk: ['#paper', '#book', '#stationery', ['#mug', '#cup', '#vessel'], '#device', '#paper'],
  shelf: ['#books', '#book', '#vessel', '#clutter', '#ornament'],
  kitchen: ['#vessel', '#food', '#cookware', '#clutter'],
  office: ['#paper', '#device', '#vessel', '#clutter'],
  lab: ['#glassware', '#device', '#paper', '#clutter'],
  medical: ['#medical', '#vessel', '#paper', '#clutter'],
  tavern: ['#vessel', '#bottle', '#food', '#candle'],
  sacred: ['#candle', '#vessel', '#book', '#offering'],
  royal: ['#candle', '#vessel', '#ornament', '#book'],
  military: ['#ammo', '#tool', '#vessel', '#clutter'],
  workshop: ['#tool', '#container_small', '#device', '#clutter'],
  market: ['#food', '#vessel', '#goods', '#container_small'],
  ship: ['#device', '#tool', '#container_small', '#vessel'],
  tomb: ['#offering', '#vessel', '#candle', '#bones'],
};

const lounge = G('lounge', 'wall', '#sofa', { need: 1, with: [W('#rug', 'under'), W('#coffee_table', 'front', { gap: 0.45 }), W('#side_table', 'flank', { n: 1, chance: 0.9 }), W(['#armchair', '#seat'], 'beside', { n: [1, 2], gap: 0.5 }), W('#lamp_floor', 'flank', { n: 1, chance: 0.8 }), W('#art', 'above', { chance: 0.8 })] });
const reading = G('reading', 'corner', ['#armchair', '#seat'], { with: [W('#side_table', 'flank', { n: 1 }), W('#lamp_floor', 'flank', { n: 1, chance: 0.7 }), W('#bookstack', 'side', { chance: 0.6 })] });
const study = G('study', 'window', '#desk', { with: [W(['#chair', '#seat'], 'front', { gap: 0.05, face: 'in' }), W('#lamp', 'on', { at: 'back' }), W('#art', 'above', { chance: 0.4 })], clutter: 'desk' });
const dining = G('dining', 'center', '#table', { with: [W(['#chair', '#seat'], 'around', { gap: 0.0 }), W('#lamp_ceiling', 'over')] });
const shelves = (n, clutter = 'shelf') => G('shelves', 'wall', '#shelf', { n, clutter });
const store = (q, per = 12) => G('store', 'wall', q, { per, with: [W(q, 'side', { n: [0, 2], chance: 0.8 })] });
const pile = (q, per = 20) => G('pile', 'corner', q, { per, with: [W(q, 'side', { n: [1, 3] })] });

export const RECIPES = {
  living_room: { theme: 'domestic', era: ['modern', 'midcentury', 'period'], clutter: 'home',
    groups: [lounge, shelves([1, 2]), G('cabinet', 'wall', ['#cabinet', '#sideboard'], { n: [1, 1], with: [W('#lamp', 'on', { at: 'side' }), W(['#art', '#mirror'], 'above', { chance: 0.8 })] }), { ...study, chance: 0.6 }, reading],
    wall: [{ q: '#art', per: 14 }, { q: ['#clock', '#mirror'], n: [0, 1] }], corner: [{ q: '#plant', per: 12 }, { q: ['#basket', '#bookstack'], per: 20 }],
    floor: [{ q: ['#bookstack', '#bag', '#basket'], per: 16 }], ceiling: [{ q: '#lamp_ceiling', per: 30 }] },
  bedroom: { theme: 'domestic', era: ['modern', 'midcentury', 'period'], clutter: 'home',
    groups: [G('bed', 'wall', '#bed', { need: 1, with: [W('#rug', 'under'), W(['#nightstand', '#side_table'], 'flank', { n: 2, clutter: 'home', lamp: true }), W('#art', 'above', { chance: 0.7 })] }),
      G('wardrobe', 'wall', ['#wardrobe', '#cabinet']), G('drawers', 'wall', ['#drawers', '#cabinet'], { with: [W('#mirror', 'above', { chance: 0.6 })] }), study, reading],
    wall: [{ q: '#art', per: 16 }], corner: [{ q: '#plant', per: 16 }], floor: [{ q: ['#bag', '#basket', '#bookstack'], per: 12 }], ceiling: [{ q: '#lamp_ceiling', per: 30 }] },
  study: { theme: ['domestic', 'library'], era: ['period', 'midcentury', 'modern'], clutter: 'desk',
    groups: [{ ...study, need: 1 }, shelves([2, 4]), reading, G('cabinet', 'wall', '#cabinet', { chance: 0.7 }), G('rug', 'center', '#rug')],
    wall: [{ q: '#art', per: 12 }], corner: [{ q: ['#plant', '#bookstack'], per: 10 }], floor: [{ q: '#bookstack', per: 8 }], ceiling: [{ q: '#lamp_ceiling', per: 30 }] },
  kitchen: { theme: 'domestic', era: ['modern', 'midcentury'], clutter: 'kitchen',
    groups: [G('run', 'wall', '#counter', { need: 1, with: [W('#counter', 'side', { n: [1, 3], gap: 0 })] }), G('fridge', 'wall', ['#fridge', '#cabinet']), dining],
    wall: [{ q: ['#clock', '#art'], per: 16 }], corner: [{ q: ['#bin', '#plant'], per: 14 }], ceiling: [{ q: '#lamp_ceiling', per: 20 }] },
  office: { theme: 'office', era: ['modern', 'midcentury'], clutter: 'office',
    groups: [G('desk', 'wall', '#desk', { per: 10, with: [W('#chair', 'front', { gap: 0.1, face: 'in' }), W(['#computer', '#device'], 'on', { at: 'back' })] }), store(['#filing', '#cabinet'], 14), shelves([0, 2])],
    wall: [{ q: ['#board', '#art', '#clock'], per: 14 }], corner: [{ q: ['#plant', '#bin'], per: 14 }], ceiling: [{ q: '#lamp_ceiling', per: 10, grid: true }] },
  lab: { theme: 'lab', era: ['modern', 'scifi'], clutter: 'lab',
    groups: [G('bench', 'wall', ['#workbench', '#counter', '#desk'], { per: 10, with: [W(['#stool', '#chair'], 'front', { gap: 0.1, face: 'in' })] }), G('island', 'center', ['#workbench', '#table'], { chance: 0.7 }), store(['#equipment', '#cabinet', '#shelf'], 12)],
    wall: [{ q: ['#board', '#fixture', '#sign'], per: 14 }], corner: [{ q: ['#bin', '#container'], per: 16 }], ceiling: [{ q: '#lamp_ceiling', per: 10, grid: true }] },
  ward: { theme: 'medical', era: ['modern', 'midcentury'], clutter: 'medical',
    groups: [G('bed', 'wall', '#bed', { per: 9, with: [W(['#nightstand', '#side_table'], 'flank', { n: 1 }), W(['#iv', '#equipment'], 'flank', { n: 1 })] }), store(['#cabinet', '#cart', '#shelf'], 16)],
    wall: [{ q: ['#fixture', '#sign', '#clock'], per: 16 }], corner: [{ q: '#bin', per: 20 }], ceiling: [{ q: '#lamp_ceiling', per: 10, grid: true }] },
  library: { theme: ['library', 'domestic'], era: ['period', 'medieval', 'classical'], clutter: 'shelf',
    groups: [shelves([3, 8]), { ...dining, clutter: 'desk' }, reading, study],
    wall: [{ q: '#art', per: 20 }], corner: [{ q: ['#statue', '#bookstack'], per: 16 }], floor: [{ q: '#bookstack', per: 10 }], ceiling: [{ q: '#lamp_ceiling', per: 30 }] },
  tavern: { theme: 'tavern', era: ['medieval', 'period'], clutter: 'tavern',
    groups: [G('bar', 'wall', '#counter', { need: 1, with: [W('#stool', 'front', { n: [2, 4], gap: 0.2, face: 'in' })] }), G('hearth', 'wall', '#hearth', { chance: 0.8 }),
      G('table', 'free', '#table', { per: 10, with: [W(['#stool', '#bench', '#chair'], 'around', { gap: 0.05 }), W('#candle', 'on', { at: 'center' })] }), pile(['#barrel', '#crate', '#container'], 14), shelves([1, 2], 'tavern')],
    wall: [{ q: '#lamp_wall', per: 12, y: 1.9 }, { q: ['#trophy', '#art', '#sign'], per: 20 }], floor: [{ q: ['#sack', '#bucket', '#container_small'], per: 14 }], ceiling: [{ q: '#lamp_ceiling', per: 25 }] },
  throne_room: { theme: 'throne', era: ['medieval', 'classical', 'period'], clutter: 'royal', symmetric: true,
    groups: [G('throne', 'end', '#throne', { need: 1, with: [W(['#brazier', '#candelabra'], 'flank', { n: 2, gap: 0.8 }), W('#runner', 'front', { gap: 0.3 })] }),
      G('guard', 'along', ['#statue', '#candelabra', '#brazier'], { per: 25 }), G('side', 'wall', ['#cabinet', '#bench', '#table'], { per: 40, with: [W('#candle', 'on', { at: 'side' })] })],
    wall: [{ q: ['#banner', '#tapestry', '#art'], per: 25, y: 3.2 }, { q: '#lamp_wall', per: 30, y: 2.4 }], corner: [{ q: ['#urn', '#statue', '#plant'], per: 40 }], ceiling: [{ q: '#lamp_ceiling', per: 60 }] },
  chapel: { theme: ['temple', 'throne'], era: ['medieval', 'classical', 'period'], clutter: 'sacred', symmetric: true,
    groups: [G('altar', 'end', ['#altar', '#table'], { need: 1, gap: 1.0, with: [W('#candle', 'on', { at: 'ends' }), W(['#candelabra', '#brazier'], 'flank', { n: 2, gap: 0.6 }), W('#runner', 'front', { gap: 0.4 }), W(['#lectern', '#table'], 'beside', { n: 1, gap: 1.2 })] }),
      G('pews', 'rows', ['#pew', '#bench'], { per: 8, face: 'altar' }), G('shrine', 'along', ['#statue', '#candelabra', '#brazier'], { per: 22 }),
      G('side', 'wall', ['#cabinet', '#chest', '#table'], { per: 45, with: [W('#candle', 'on', { at: 'side' })] })],
    wall: [{ q: ['#banner', '#tapestry'], per: 30, y: 3.4 }, { q: '#lamp_wall', per: 25, y: 2.4 }], corner: [{ q: ['#urn', '#candles', '#statue'], per: 30 }],
    floor: [{ q: ['#candles', '#offering'], per: 30 }], ceiling: [{ q: '#lamp_ceiling', per: 50 }] },
  barracks: { theme: 'military', era: ['modern', 'midcentury', 'scifi', 'medieval'], clutter: 'military',
    groups: [G('bunk', 'along', ['#bunk', '#bed'], { per: 8, with: [W(['#footlocker', '#chest', '#container'], 'front', { gap: 0.1 })] }), store(['#locker', '#rack', '#cabinet'], 14), pile(['#crate', '#container'], 20)],
    wall: [{ q: ['#sign', '#board', '#fixture'], per: 18 }], floor: [{ q: ['#bag', '#ammo'], per: 16 }], ceiling: [{ q: '#lamp_ceiling', per: 16, grid: true }] },
  warehouse: { theme: 'industrial', era: ['modern', 'midcentury', 'scifi'], clutter: 'workshop',
    groups: [shelves([2, 6], 'workshop'), pile(['#crate', '#pallet', '#container'], 12), store(['#barrel', '#drum', '#container'], 14), G('stack', 'free', ['#pallet', '#crate'], { per: 30, with: [W('#crate', 'side', { n: [1, 2] })] })],
    wall: [{ q: ['#fixture', '#sign'], per: 20 }], floor: [{ q: ['#debris', '#litter', '#tool'], per: 14 }], ceiling: [{ q: '#lamp_ceiling', per: 20, grid: true }] },
  workshop: { theme: 'industrial', era: ['modern', 'midcentury', 'period'], clutter: 'workshop',
    groups: [G('bench', 'wall', ['#workbench', '#table', '#desk'], { per: 14, with: [W('#stool', 'front', { gap: 0.1, chance: 0.6 })] }), shelves([1, 3], 'workshop'), store(['#machine', '#toolchest', '#cabinet'], 14), pile(['#barrel', '#crate'], 20)],
    wall: [{ q: ['#toolwall', '#fixture', '#board'], per: 14 }], floor: [{ q: ['#tool', '#container_small', '#debris'], per: 12 }], ceiling: [{ q: '#lamp_ceiling', per: 16 }] },
  street: { theme: 'street', era: ['modern', 'midcentury', 'period'], clutter: 'market', outdoor: true,
    groups: [G('lamps', 'along', '#streetlight', { per: 80 }), store(['#bench', '#bin', '#planter'], 50), pile(['#crate', '#bag', '#container'], 80)],
    wall: [{ q: ['#sign', '#fixture', '#poster'], per: 40, y: 2.2 }], floor: [{ q: ['#litter', '#debris'], per: 15 }] },
  alley: { theme: ['street', 'industrial'], era: ['modern', 'midcentury'], clutter: 'workshop', outdoor: true,
    groups: [store(['#dumpster', '#bin', '#crate'], 12), pile(['#bag', '#crate', '#pallet'], 12)],
    wall: [{ q: ['#fixture', '#poster', '#lamp_wall'], per: 12, y: 2 }], floor: [{ q: ['#litter', '#debris'], per: 5 }] },
  market: { theme: 'market', era: ['medieval', 'ancient', 'period', 'modern'], clutter: 'market', outdoor: true,
    groups: [G('stall', 'along', '#stall', { per: 25, with: [W(['#crate', '#basket', '#sack'], 'side', { n: [1, 3] })] }), pile(['#crate', '#barrel', '#sack', '#basket'], 20)],
    floor: [{ q: ['#basket', '#sack', '#litter'], per: 12 }] },
  bridge: { theme: 'spacecraft', era: ['scifi'], clutter: 'ship', symmetric: true,
    groups: [G('command', 'center', ['#command_chair', '#seat']), G('consoles', 'along', '#console', { per: 10, with: [W(['#chair', '#seat'], 'front', { gap: 0.15, face: 'in' })] })],
    wall: [{ q: ['#panel', '#screen', '#fixture'], per: 10, y: 1.5 }], ceiling: [{ q: '#lamp_ceiling', per: 12, grid: true }] },
  ship_corridor: { theme: 'spacecraft', era: ['scifi'], clutter: 'ship',
    groups: [G('console', 'wall', ['#console', '#terminal'], { per: 30 }), store(['#locker', '#rack', '#cabinet'], 25), pile(['#crate', '#canister', '#container'], 18), store(['#crate', '#canister', '#equipment'], 25)],
    wall: [{ q: ['#panel', '#fixture', '#extinguisher', '#medkit'], per: 8, y: 1.4, mix: true }, { q: '#sign', per: 20, y: 1.8 }],
    floor: [{ q: ['#container_small', '#tool', '#debris'], per: 20 }], ceiling: [{ q: '#lamp_ceiling', per: 12 }] },
  quarters: { theme: 'spacecraft', era: ['scifi'], clutter: 'ship',
    groups: [G('bunk', 'wall', ['#bunk', '#bed'], { need: 1 }), store(['#locker', '#cabinet'], 10), { ...study, clutter: 'ship' }, pile(['#crate', '#container'], 16)],
    wall: [{ q: ['#panel', '#screen', '#art'], per: 10, y: 1.5 }], ceiling: [{ q: '#lamp_ceiling', per: 16 }] },
  cell: { theme: 'dungeon', era: ['medieval', 'ancient'], clutter: 'tomb',
    groups: [G('cot', 'wall', ['#cot', '#bed', '#bench']), pile(['#bucket', '#crate', '#barrel', '#bones'], 8)],
    wall: [{ q: ['#chains', '#lamp_wall'], per: 8, y: 1.8, mix: true }], floor: [{ q: ['#bones', '#debris', '#straw'], per: 5 }] },
  tomb: { theme: ['dungeon', 'temple'], era: ['ancient', 'medieval'], clutter: 'tomb', symmetric: true,
    groups: [G('sarcophagus', 'center', ['#sarcophagus', '#altar'], { need: 1, with: [W(['#brazier', '#candelabra'], 'flank', { n: 2, gap: 1 })] }), G('guard', 'along', ['#statue', '#urn'], { per: 20 }), pile(['#urn', '#vessel', '#chest'], 16)],
    wall: [{ q: '#lamp_wall', per: 20, y: 2.2 }], floor: [{ q: ['#bones', '#debris', '#offering'], per: 8 }] },
  temple: { theme: 'temple', era: ['ancient', 'classical'], clutter: 'sacred', symmetric: true,
    groups: [G('altar', 'end', ['#altar', '#statue'], { need: 1, gap: 1.2, with: [W('#brazier', 'flank', { n: 2, gap: 1 })] }), G('guard', 'along', ['#statue', '#brazier', '#urn'], { per: 25 })],
    corner: [{ q: '#urn', per: 25 }], floor: [{ q: ['#offering', '#debris'], per: 20 }] },
};

export const THEME_RECIPE = { domestic: 'living_room', office: 'office', lab: 'lab', medical: 'ward', library: 'library', tavern: 'tavern', throne: 'throne_room',
  military: 'barracks', industrial: 'warehouse', street: 'street', market: 'market', spacecraft: 'ship_corridor', dungeon: 'cell', temple: 'temple' };
