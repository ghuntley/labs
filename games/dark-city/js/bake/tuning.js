// How baked light is applied. R.baker.tune is a live copy.
export const TUNE = {
  bounce: 1,            // multiplies all baked bounce light
  ambient: 0.55,        // share of the look's flat ambient kept on surfaces
  ambientShape: 0.85,   // how far that ambient follows occlusion and the open direction
  figureBounce: 1.15,   // bounce on figures
  figureAmbient: 0.7,   // share of flat ambient kept on figures
  volumeAO: 0.5,        // occlusion applied to bounce read from probes on surfaces
  directionality: 1.1,
  shadow: 1,            // strength of baked lamp shadows on surfaces
  figureShadow: 0.9,    // and on figures
  pool: 1,              // strength of the shaping that gathers lamp light into pools
  figurePool: 0.5,      // and on figures
  specAO: 0.6,          // baked occlusion passed on to specular
  specular: 0.8,        // how far reflections follow baked light and occlusion
  outdoorAmbient: 1, outdoorShape: 0.8,
  // matching
  lampTolM: 0.6,        // how far a lamp may have moved since the bake
  lampMoveM: 0.5,       // travel in play after which a lamp drops its baked shadow
  minLampMatch: 0.5,    // share of baked lamp power that must still be found
  minGeoMatch: 0.6,     // share of the set's surfaces that must still be where they were
  // following lamps switched in play
  followPerS: 6,        // how quickly bounce follows
  followStepS: 0.08,    // least time between recompositions
  followEps: 0.02,
  blendPerS: 3,
  debug: 0,             // 1 bounce, 2 occlusion, 3 lamp visibility, 4 direction, 5 coverage, 6 ambient, 7 shaping of lamp light
};

// Per tier, by R.q.level.
export const TIERS = [null,
  { surf: false, slabs: 1 },
  { surf: true, slabs: 2 },
  { surf: true, slabs: 2 },
  { surf: true, slabs: 2 }];
