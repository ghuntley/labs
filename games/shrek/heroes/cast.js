// Which model and performance each hero costume uses.
const BUILT = { shrek: ['vest', 'helmet', 'groom', 'bath'], fiona: ['gown', 'bride', 'ogre', 'ogrebride'], farquaad: ['royal', 'groom', 'crowned', 'nightshirt'] };

// The leads act broadly. `gape` is their extra square opening of the mouth.
const BOLD = {
  smile: { smile: 0.9, cheek: 0.6, squint: 0.2 },
  grin: { smile: 1.1, jawOpen: 0.3, upperUp: 0.7, lowerDown: 0.5, stretch: 0.2 },
  laugh: { smile: 1.1, jawOpen: 0.75, gape: 0.2, upperUp: 0.7 },
  smirk: { smileL: 1.1, browUpL: 0.8, browDownR: 0.5 },
  smug: { smileL: 0.95, smileR: 0.6, browUpL: 0.8 },
  brow: { browUpL: 1.1, browDownR: 0.9, frownR: 0.5 },
  angry: { browDown: 1.15, browKnit: 1, sneer: 0.8, squint: 0.35, frown: 1.1, upperUp: 0.55, lowerDown: 0.45, stretch: 0.3 },
  shout: { browDown: 1.1, jawOpen: 1, gape: 0.6, upperUp: 0.7, lowerDown: 0.5, stretch: 0.3, frown: 0.5 },
  roar: { jawOpen: 1.15, gape: 1, upperUp: 0.8, lowerDown: 0.5, stretch: 0.3, browDown: 1.1, squint: 0.1 },
  fear: { browIn: 1.1, browUp: 0.8, jawOpen: 0.45, gape: 0.25, stretch: 1, lowerDown: 0.6, frown: 0.8 },
  shock: { browUp: 1.15, jawOpen: 1, gape: 0.3, funnel: 0.4 },
  surprise: { browUp: 1.1, jawOpen: 0.55 },
  sad: { browIn: 1.15, frown: 1.15, chinUp: 0.6, blink: 0.3, squint: 0 },
  cry: { browIn: 1.15, frown: 1.15, jawOpen: 0.35, gape: 0.2 },
  disgust: { frown: 1, sneerL: 1.1 },
  annoyed: { browDown: 0.9, frown: 0.8 },
  bored: { frown: 0.5 },
  worried: { browIn: 1.1, frown: 0.85 },
  confused: { browUpL: 1, browDownR: 0.9, frownR: 0.7, smileL: 0 },
  determined: { browDown: 0.9, frown: 0.3 },
  love: { smile: 0.9 },
  wink: { smileL: 1.1 },
  sly: { smileL: 1, smileR: 0.7 },
  pain: { frown: 0.9 },
  effort: { frown: 0.6 },
};
const mix = over => { const o = { ...BOLD }; for (const k in over) o[k] = { ...BOLD[k], ...over[k] }; return o; };

const SHREK = mix({ roar: { jawOpen: 1.1, gape: 1.0, upperUp: 0.8, lowerDown: 0.3, stretch: 0.5, frown: 0.3 }, shout: { gape: 0.7 }, laugh: { gape: 0.3 }, grin: { upperUp: 0.6, lowerDown: 0.35, stretch: 0.1, squint: 0.45 } });
const pick = (id, look, def = {}) => {
  const have = BUILT[id]; if (!have.length) return null;
  return { model: `assets/heroes/${id}_${have.includes(look) ? look : have[0]}.glb`, ...def };
};
export const HEROES = {
  shrek: look => pick('shrek', look, { faces: SHREK, skin: { fill: 0.8 } }),
  fiona: look => pick('fiona', look),
  farquaad: look => pick('farquaad', look),
};
