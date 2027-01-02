// Acoustic spaces: which one a set has, and a synthetic impulse response for each.
// [decay seconds, wet, predelay seconds, damping Hz, early reflections]
export const SPACES = {
  none: [0, 0, 0, 8000, 0], outdoor: [0.5, 0.06, 0.02, 3000, 2], forest: [1.1, 0.12, 0.03, 2600, 6], canyon: [2.2, 0.2, 0.09, 2500, 5],
  street: [0.9, 0.13, 0.03, 4000, 6], arena: [1.5, 0.16, 0.05, 3500, 6], room: [0.55, 0.14, 0.008, 4500, 8], cottage: [0.45, 0.13, 0.006, 3200, 8],
  barn: [1.0, 0.18, 0.015, 3000, 8], hall: [2.0, 0.22, 0.025, 4200, 10], cathedral: [3.6, 0.3, 0.04, 3800, 10], cave: [2.8, 0.28, 0.035, 2400, 10],
  dungeon: [1.4, 0.24, 0.015, 3000, 10], magic: [2.6, 0.3, 0.02, 7000, 6],
};
const BY_AMB = { swamp_day: 'forest', swamp_night: 'forest', forest_day: 'forest', forest_night: 'forest', cottage: 'cottage', interior: 'room', village: 'street', crowd_small: 'street',
  crowd_arena: 'arena', crowd_hush: 'cathedral', dungeon: 'dungeon', castle_hall: 'hall', cathedral: 'cathedral', volcano: 'canyon', lava: 'canyon', keep: 'cave', windmill: 'barn', magic: 'magic', sky: 'none', party: 'outdoor' };
const BY_LIGHT = { hearth: 'cottage', dungeon: 'dungeon', bedchamber: 'room', cathedral: 'cathedral', cathedral_dusk: 'cathedral', keep_dark: 'cave', tower_room: 'room', lair: 'cave', windmill_night: 'barn', magic: 'magic' };
const ALIAS = { outside: 'outdoor', open: 'outdoor', field: 'outdoor', valley: 'canyon', castle: 'hall', church: 'cathedral', cavern: 'cave', keep: 'cave', cellar: 'dungeon', windmill: 'barn', interior: 'room', small: 'room', large: 'hall', off: 'none', dry: 'none' };

export function spaceFor(set, amb, light) {
  const env = set?.env || {}, r = env.reverb;
  let kind = BY_LIGHT[light] && (env.interior || !BY_AMB[amb] || /room|cottage|hall|cathedral|cave|dungeon|barn/.test(BY_AMB[amb])) ? BY_LIGHT[light] : BY_AMB[amb] || (env.interior ? 'room' : 'outdoor');
  if (env.interior && /outdoor|forest|street|canyon/.test(kind)) kind = 'room';
  if (env.interior === false && /room|cottage|hall|cathedral|dungeon|barn/.test(kind) && !BY_AMB[amb]) kind = 'outdoor';
  let wet = null;
  const name = typeof r === 'string' ? r : r?.kind;
  if (name) kind = SPACES[name] ? name : ALIAS[name] || kind;
  if (r === false) kind = 'none';
  if (typeof r === 'number') { wet = Math.max(0, Math.min(1, r)) * 0.4; if (!r) kind = 'none'; else if (r > 0.6 && SPACES[kind][0] < 1.5) kind = 'hall'; }
  if (typeof r?.wet === 'number') wet = Math.max(0, Math.min(1, r.wet));
  return { kind, wet: wet ?? SPACES[kind][1] };
}

export function impulse(kind, sr, most = 4) {
  const [decay, , pre, damp, early] = SPACES[kind] || SPACES.room, len = Math.min(decay, most), n = Math.max(1, Math.floor(sr * (len + pre)));
  let s = 12345 + kind.length * 977; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2147483648 - 1);
  const out = [new Float32Array(n), new Float32Array(n)], p0 = Math.floor(pre * sr);
  for (const ch of out) {
    let lp = 0, e = 0;
    for (let i = p0; i < n; i++) {
      const u = (i - p0) / (n - p0), k = Math.min(1, (damp * (1 - 0.8 * u) * 6.28) / sr);
      lp += (rnd() - lp) * k; ch[i] = lp * Math.pow(10, -3 * u) * Math.min(1, (i - p0) / (sr * 0.01));
    }
    for (let j = 0; j < early; j++) { const i = p0 + Math.floor(sr * (0.004 + Math.abs(rnd()) * Math.min(0.08, len * 0.1))); if (i < n) ch[i] += rnd() * 1.5; }
    for (let i = 0; i < n; i++) e += ch[i] * ch[i];
    const g = 1 / Math.sqrt(e || 1); for (let i = 0; i < n; i++) ch[i] *= g;
  }
  return out;
}
