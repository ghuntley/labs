// Every adjustable number of the prop library, with units in the names.
export const TUNE = {
  // motion of doors, drawers and lids when `set` is given `over` or `ease`
  openSeconds: 0.6,
  closeSeconds: 0.45,
  lampFadeSeconds: 0.12,
  // treat set({ open: v, t: v }) as the stage's single value for a thing (see README)
  stageDrive: true,
  // idle life; scaled by R.settings.motion
  idle: true,
  idleScale: 1,
  // flicker of flames and failing bulbs; scaled by R.settings.flash
  flicker: true,
  flickerDepth: 0.18,
  flickerHz: 7,
  // surfaces
  relief: true,
  reliefScale: 1,
  silhouette: true,
  selfShadow: true,
  wearScale: 1,
  grimeScale: 1,
  aoStrength: 0.85,
  aoDirect: 0.35,
  glowScale: 1,
  rim: 0.12,
  // baked props
  baked: true,
  detailScale: 1,       // shared grain laid over baked maps up close
  bakedAO: 0.9,
  bakedAODirect: 0.3,
  recolor: 1,
  bakeScale: 1,         // multiplies the size of baked maps for models loaded from now on
  // how worn each variant looks
  age: { poor: 1.5, plain: 1, grand: 0.55 },
  varyTone: 0.06,
  // clutter
  clutterPerM2: 0.9,
  clutterMax: 60,
  clutterEdgeBias: 0.6,
  clutterEdgeM: 0.7,
  clutterScaleJitter: 0.12,
  // contact shadow under standing props
  contact: true,
  contactOpacity: 0.55,
  // ask the renderer for a live reflection in wall mirrors
  mirrors: true,
};
