// Dressing chosen for each existing set. `env.dress` on a set or its variant overrides this.
// false leaves a set alone. `variants` adjusts one variant.

export const SETS = {
  // core
  void: false,
  greybox: false,

  // awakening
  'awk-code': false,
  'awk-interrogation': false,
  lafayette: { theme: 'hotel', density: 0.6, clutter: 0.5, avoid: ['wet_floor', 'mop_bucket', 'suitcase', 'sign_exit', 'sprinkler', 'plant_tall', 'fire_ext', 'extinguisher', 'folding_chair'] },
  'awk-street': { theme: 'street', density: 0.9, variants: { day: { theme: 'plaza', density: 1 } } },
  'awk-roofs': { theme: 'roof', density: 0.8, reach: 14 },
  'awk-booth': { theme: 'street', density: 1.1 },
  'awk-apartment': { theme: 'den', density: 0.8 },
  'awk-club': { theme: 'club', density: 0.8 },
  'awk-office': { theme: 'office', density: 0.8, area: [-21, -1, -13, 21, 4, 13] },
  'awk-bridge': { theme: 'alley', density: 0.8, avoid: ['mattress', 'shopping_cart', 'dumpster'] },

  // training
  construct: false,
  dojo: false,
  'tr-pods': false,
  'tr-drain': false,
  'tr-fields': false,
  'tr-infirmary': { theme: 'ship', density: 0.6, clutter: 0.5 },
  'tr-desert': { theme: 'waste', density: 0.8 },
  'tr-jump': { theme: 'deck', density: 0.8 },
  'tr-street': { theme: 'plaza', density: 1 },
  'tr-restaurant': { theme: 'fine', density: 0.6 },
  'neb-mess': { theme: 'ship', density: 0.7, clutter: 0.6 },
  'neb-core': { theme: 'ship', density: 0.7, clutter: 0.6, variants: { wrecked: { density: 1, add: { litter: 'scrap_parts*3 rubble_s', 'decals.floor': 'soot1*3' } } } },
  'neb-quarters': { theme: 'ship', density: 0.8 },
  'neb-cockpit': { theme: 'ship', density: 0.6, clutter: 0.4 },

  // betrayal
  'btr-drive': false,
  'btr-alley': { theme: 'alley', density: 1 },
  'btr-tenement': { theme: 'tenement', density: 0.9 },
  'btr-oracle': { theme: 'tidy', density: 0.6, clutter: 0.5 },
  'btr-stairs': { theme: 'hotel', density: 0.8, clutter: 0.4, avoid: ['wet_floor', 'mop_bucket', 'suitcase', 'sign_exit', 'sprinkler', 'plant_tall'] },
  'btr-eighth': { theme: 'hotel', density: 0.9, clutter: 0.6, avoid: ['wet_floor', 'sign_exit', 'sprinkler', 'plant_tall', 'fire_ext'] },
  'btr-walls': { theme: 'cavity', density: 0.8, clutter: 0.6 },
  'btr-streets': { theme: 'street', density: 1 },
  'btr-tvshop': { theme: 'workshop', density: 0.8 },

  // rescue
  'gov-shaft': false,
  'gov-office': { theme: 'office', density: 0.5, clutter: 0.4, decals: 0.6 },
  'gov-lobby': { theme: 'lobby', density: 0.6, clutter: 0.5, variants: { wrecked: { theme: 'ruin', density: 0.5, clutter: 0.5, avoid: ['weeds', 'leaves', 'moss', 'tag', 'puddle', 'drum_rust', 'drum_down'] } } },
  'gov-roof': { theme: 'deck', density: 0.8 },
  'gov-air': { theme: 'deck', density: 0.6, clutter: 0.5 },

  // finale
  'fin-city': false,
  sewer: false,
  'fin-street': { theme: 'street', density: 1 },
  'fin-subway': { theme: 'subway', density: 1 },
  'fin-tenement': { theme: 'tenement', density: 0.9 },
  hotel: { theme: 'hotel', density: 0.9, clutter: 0.6, avoid: ['wet_floor', 'sign_exit', 'sprinkler', 'plant_tall'] },
};

// Guess for sets this table does not know.
export function guessTheme(def = {}) {
  const env = def.env || {}, look = def.look || '', id = `${def.id || ''} ${def.ambience || ''}`.toLowerCase();
  if (env.void || env.infinite || /^(construct|code|interrogation|dojo|pod)$/.test(look)) return null;
  if (!def.view) return null;
  const by = [[/alley|yard|backlot/, 'alley'], [/subway|metro|station|tunnel/, 'subway'], [/roof/, 'roof'], [/office|cubicle/, 'office'], [/hotel|motel|corridor|hall/, 'hotel'],
    [/ship|neb|deck|engine/, 'ship'], [/ruin|wreck|rubble/, 'ruin'], [/warehouse|factory|garage|industrial|plant|basement|sewer/, 'industrial'],
    [/apartment|flat|home|house|kitchen|bedroom|room/, 'home'], [/street|city|road|plaza/, 'street']];
  for (const [re, t] of by) if (re.test(id)) return t;
  const look2 = { rooftop: 'roof', office: 'office', lobby: 'lobby', subway: 'subway', 'real-world': 'ship', wasteland: 'waste', club: 'club', oracle: 'tidy', 'warm-interior': 'tidy', 'matrix-interior': 'home', 'matrix-noir': 'hotel', alarm: 'industrial' }[look];
  if (look2) return look2;
  return env.interior ? 'industrial' : 'street';
}
