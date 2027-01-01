// Rank, kit and the saved record of a collier's career.

export const RANKS = [
  { kg: 0, name: 'Trapper', note: 'You may work the Top Seam.' },
  { kg: 40, name: 'Hurrier', note: 'The Deputy will pass you into the Wet Level and Cannel Drift.' },
  { kg: 140, name: 'Putter', note: 'The Low Seam is open to you. Mind your head.' },
  { kg: 320, name: 'Hewer', note: 'The Deep Hard is open. Anthracite, and the long walk back.' },
  { kg: 650, name: 'Deputy', note: 'A title, a stick, and the same coal.' },
  { kg: 1000, name: 'Overman', note: 'One tonne, carried up by hand. The Company has noticed.' },
];
export const rankOf = (kg) => {
  let r = 0;
  while (r + 1 < RANKS.length && kg >= RANKS[r + 1].kg) r++;
  return r;
};

// Each line of kit. Level 0 is what you were issued.
export const KIT = {
  pick: {
    name: 'Pick',
    levels: [
      { name: 'Issued pick', cost: 0, text: 'Blunt when new. Blunter now.', power: 1, lift: 1, wear: 1 },
      { name: 'Reforged pick', cost: 45, text: '+25% bite. Holds an edge longer.', power: 1.25, lift: 0.95, wear: 0.75 },
      { name: 'Sheffield steel pick', cost: 160, text: '+55% bite, quicker lift.', power: 1.55, lift: 0.88, wear: 0.55 },
      { name: 'Gloaming head', cost: 420, text: '+90% bite. Rarely lodges.', power: 1.9, lift: 0.82, wear: 0.4 },
    ],
  },
  frame: {
    name: 'Frame',
    levels: [
      { name: 'Wicker corf', cost: 0, text: '21 cells.' },
      { name: 'Ash back-creel', cost: 60, text: '28 cells.' },
      { name: 'Iron-bound frame', cost: 200, text: '34 cells.' },
      { name: 'Pitwright’s yoke', cost: 480, text: '47 cells.' },
    ],
  },
  harness: {
    name: 'Harness',
    levels: [
      { name: 'Hemp straps', cost: 0, text: 'Comfortable to 26 kg. “Comfortable.”', kg: 26, steady: 1 },
      { name: 'Braced harness', cost: 50, text: 'Bears 34 kg. Steadier.', kg: 34, steady: 0.9 },
      { name: 'Padded yoke', cost: 170, text: 'Bears 44 kg. Much steadier.', kg: 44, steady: 0.82 },
      { name: 'Sprung carrier', cost: 400, text: 'Bears 56 kg. The load floats. Slightly.', kg: 56, steady: 0.75 },
    ],
  },
  boots: {
    name: 'Boots',
    levels: [
      { name: 'Clogs', cost: 0, text: 'Wooden soles. Every stone reported.', mud: 0, grip: 1, speed: 1 },
      { name: 'Hobnail boots', cost: 40, text: 'Fewer slips on rubble and mud.', mud: 0.35, grip: 0.85, speed: 1.04 },
      { name: 'Pit boots', cost: 150, text: 'Wade faster. +8% pace.', mud: 0.6, grip: 0.72, speed: 1.08 },
    ],
  },
  lamp: {
    name: 'Lamp',
    levels: [
      { name: 'Tallow dip', cost: 0, text: 'A rumour of light.', light: 1 },
      { name: 'Carbide lamp', cost: 35, text: 'Brighter, wider. Shows the cleat clearly.', light: 1.35 },
      { name: 'Electric cap lamp', cost: 140, text: 'Daylight, of a kind. Wider cleat.', light: 1.75 },
    ],
  },
  flask: {
    name: 'Flask',
    levels: [
      { name: 'Tin canteen', cost: 0, text: 'One brew per trip.', brews: 1, lungs: 1 },
      { name: 'Pint flask', cost: 40, text: 'Two brews. +15% recovery.', brews: 2, lungs: 1.15 },
      { name: 'Quart flask', cost: 130, text: 'Three brews. +30% recovery.', brews: 3, lungs: 1.3 },
    ],
  },
};
export const KIT_IDS = Object.keys(KIT);
export const kit = (save, id) => KIT[id].levels[save[id]] || KIT[id].levels[0];

export const LIMITS = { scrip: 9999999, kg: 9999999, best: 4000, loads: 999999, lumps: 9999999, falls: 9999999, swings: 99999999 };

export const fresh = () => ({ scrip: 0, kg: 0, best: 0, loads: 0, lumps: 0, falls: 0, swings: 0, pick: 0, frame: 0, harness: 0, boots: 0, lamp: 0, flask: 0 });
const int = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
export function validSave(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
  const keys = [...Object.keys(LIMITS), ...KIT_IDS];
  if (Object.keys(d).length !== keys.length || !keys.every((k) => Object.hasOwn(d, k))) return false;
  return Object.entries(LIMITS).every(([k, m]) => int(d[k], m)) && KIT_IDS.every((k) => int(d[k], KIT[k].levels.length - 1));
}
export const cap = (k, v) => Math.max(0, Math.min(LIMITS[k], Math.round(v)));

// `kg` is stored in whole kilograms, `best` in tenths.
export const records = {
  initial: fresh(),
  legacy: () => null,
  valid: validSave,
  describe: (d) => `${RANKS[rankOf(d.kg)].name} · ${d.kg} kg carried · ${d.scrip} scrip · heaviest ${(d.best / 10).toFixed(1)} kg`,
};

export function buy(save, id) {
  const line = KIT[id];
  if (!line) return false;
  const next = line.levels[save[id] + 1];
  if (!next || save.scrip < next.cost) return false;
  save.scrip -= next.cost;
  save[id]++;
  return true;
}
