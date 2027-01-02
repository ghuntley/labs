// Reads a chapter's place name and says how its setting should look. Only the renderer listens.

const BLUE = '#2c4c9a', GREEN = '#2f6a3a', RED = '#8a2a2a', GOLD = '#a06a20', PLUM = '#6a2a50', TEAL = '#1f5a4a';

// For each environment, the first rule that matches the place wins.
const RULES = {
  chamber: [
    [/lasting integrity|shadesmar|celebrant/i, 'spren'],
    [/\bcabin\b|aboard|\bship\b|wandersail|wind.s pleasure/i, 'cabin'],
    [/surgery|clinic|hospital|infirmary|orphanage|sickroom/i, 'infirmary'],
    [/\btent\b|pavilion|wagon/i, 'tent'],
    [/quarters|chambers|manor|estate|mansion|conclave|palanaeum|sitting room/i, 'manor0'],
    [/barrack|bunker|warcenter|war center|war room|hideout|practice ground|prison|\bfort\b|fortress|\bkeep\b|stronghold|guard post|armou?ry|abandoned|cellar|basement|hideaway|safehouse|lumberyard|bridge four/i, 'barrack'],
    [/urithiru/i, 'tower'],
    [/palace|townhome|study|reserve|complex/i, 'manor'],
  ],
  warcamp: [
    [/caravan|tvlakv|macob|frostlands|unclaimed hills/i, 'caravan'],
    [/arena|training ground|practice ground/i, 'arena'],
    [/lumberyard/i, 'lumber'],
    [/expedition|herdaz|emul|laqqi|border|stormwagon|storm bunker|gavilar|occupied|coalition|\bfront\b/i, 'field'],
  ],
  wilds: [
    [/shinovar/i, 'meadow'],
    [/frozen|mountain|snow/i, 'snow'],
    [/nightwatcher|hexi|jungle|reshi/i, 'jungle'],
    [/woods|forest|clearing/i, 'forest'],
    [/frostlands|unclaimed hills|shattered plains|warcamp|canyon|quarry|everstorm|remote hills/i, 'barren'],
    [/urithiru/i, 'snow'],
  ],
  village: [[/listener|parshendi|narak/i, 'listener'], [/ruin|marat/i, 'ruin']],
  city: [[/kholinar/i, 'kholinar'], [/akinah|ruin/i, 'ruin'], [/kharbranth/i, 'kharbranth'], [/thaylen/i, 'thaylen'], [/azir|azimir|indicium|yeddaw/i, 'azir']],
  market: [[/shadesmar|celebrant/i, 'shadesmar'], [/urithiru|breakaway/i, 'tower'], [/kholinar/i, 'kholinar']],
  palace: [[/urithiru/i, 'tower'], [/lasting integrity|shadesmar/i, 'spren'], [/feast/i, 'feast'], [/azir|bronze|prime/i, 'azir']],
  library: [[/urithiru/i, 'tower']],
  tavern: [[/urithiru/i, 'tower']],
  prison: [[/urithiru/i, 'tower']],
  depths: [[/pillar/i, 'pillar'], [/urithiru/i, 'tower']],
  ship: [[/shadesmar|bead sea|celebrant|ico's|honor.s path|peakspren/i, 'shadesmar'], [/fourth bridge/i, 'airship'], [/akinah/i, 'akinah']],
  sky: [[/atrium|down the corridor|breakaway|reshi delegation/i, 'atrium'], [/shattered plains|narak|warcamp|chasm/i, 'plains'], [/urithiru|mountain/i, 'urithiru'], [/above (a |the )?(highstorm|clouds)/i, 'clouds'], [/purelake|marat|coast|sea\b/i, 'sea'], [/kholinar|revolar|village|town|hearthstone|alethkar|pinnacle|city/i, 'land']],
  shore: [[/purelake/i, 'lake'], [/akinah|aimia/i, 'akinah'], [/frostlands/i, 'barren']],
  battlefield: [[/^shattered plains/i, 'plains'], [/arena/i, 'arena'], [/shattered plains|narak/i, 'plains'], [/thaylen/i, 'thaylen'], [/rathalas|town|vedenar|keep|siege|besieged/i, 'siege']],
};

const COLOURS = [[/sadeas|amaram|ialai/i, GREEN], [/kholin|dalinar|elhokar|pinnacle|king|bridge four|gavilar/i, BLUE], [/davar|veden|jah keved|rathalas|hanavanar/i, RED], [/azir|bronze|prime|sebarial|indicium|yeddaw/i, GOLD], [/kharbranth|conclave|taravangian/i, PLUM], [/thaylen/i, TEAL], [/emul|ashno|herdaz/i, '#8a5a2a']];

// Obstacles that do not belong in a kind of place, and what stands there instead (null clears them away).
const SWAP = {
  'warcamp:arena': { pavilion: null, tent: null, lumber: null, cart: null, crates: null, cauldron: null, bedroll: null, fire: null, barrel: null, crate: null },
  'battlefield:arena': { boulder: null, ruinwall: null, ruin: null, body: null, bones: null, fire: null, rocks: null },
  'battlefield:plains': { ruinwall: 'boulder2', ruin: 'boulder' },
  'village:listener': { house: 'hut', well: 'fire', tree: 'boulder', fence: 'rocks', grass: 'rockbud' },
  'wilds:snow': { tree: 'boulder', tree2: 'boulder2', grass: 'rocks', frillbloom: 'rocks', shalebark: 'rock' },
  'wilds:barren': { tree2: 'boulder', frillbloom: 'rockbud' },
  'city:ruin': { statue: 'ruin', stall: 'boulder', well: 'boulder', planter: 'rocks', lamp: null, banner: null },
};
const RADIUS = { boulder: 1.6, boulder2: 2, hut: 3.2, fire: 0.8, ruin: 1.6 };

/** Gives a layout its site, exchanging obstacles that would look out of place there. */
export function settle(L, site) {
  L.site = site; const S = SWAP[`${L.env}:${site.kind}`]; if (!S) return L;
  const swap = o => (!(o.model in S) ? [o] : S[o.model] ? [{ ...o, model: S[o.model], ...(o.r ? { r: RADIUS[S[o.model]] || o.r } : {}) }] : []);
  L.solids = L.solids.flatMap(swap); L.decor = L.decor.flatMap(swap); return L;
}

/** { kind, tint } for an environment standing in for `place`. Either may be missing. */
export function siteFor(env, place = '', obj = '') {
  const rules = RULES[env] || [], find = s => rules.find(r => r[0].test(s))?.[1];
  // A chapter's name for its place describes its main setting best; elsewhere the objective may say more.
  let kind = (env === 'sky' && find(obj)) || find(place) || (env === 'chamber' ? find(obj) : undefined);
  if (env === 'warcamp' && !kind && /narak|battle of|expedition/i.test(place)) kind = 'field';
  if (env === 'chamber' && !kind && /arena|narak|battle of/i.test(place)) kind = 'barrack';
  if (kind === 'manor0') kind = /urithiru/i.test(place) ? 'tower' : 'manor';
  const tint = COLOURS.find(r => r[0].test(place))?.[1];
  const out = {}; if (kind) out.kind = kind; if (kind && env === 'chamber' && /urithiru/i.test(place)) out.tower = true; if (env === 'sky' && /kholinar/i.test(place)) out.city = true; if (kind === 'arena' && /arena/i.test(place)) out.crowd = true; if (tint) out.tint = tint;
  // interiors read the name itself, to furnish each place in its own way
  if (/^(chamber|palace|library|tower|tavern|prison)$/.test(env) && place) Object.defineProperty(out, 'place', { value: `${place}|${obj || ''}` });
  return out;
}
