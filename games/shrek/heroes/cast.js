// Which model and performance each hero costume uses.
const BUILT = { shrek: ['vest', 'helmet', 'groom', 'bath'], fiona: ['gown', 'bride', 'ogre', 'ogrebride'], farquaad: ['royal', 'groom', 'crowned', 'nightshirt'] };
const pick = (id, look, def = {}) => {
  const have = BUILT[id]; if (!have.length) return null;
  return { model: `assets/heroes/${id}_${have.includes(look) ? look : have[0]}.glb`, ...def };
};
export const HEROES = {
  shrek: look => pick('shrek', look),
  fiona: look => pick('fiona', look),
  farquaad: look => pick('farquaad', look),
};
