// How a speaker carries each kind of line. The codes come from the voice index
// (tests/service-model/audio/pack.py); the same direction drives voice and body.
// [gestures, head pitch (+ down), lean (+ forward), talk energy, extra pause after]
export const ACTS = {
  n: [[null, 'offer', null, 'explain'], 0, 0, 0.8, 0],
  f: [[], 0, 0, 0.15, 0.1],                                   // flat
  p: [['nod', 'offer', null], 0.04, 0.03, 0.6, 0],            // polite
  w: [['offer', 'nod', null], 0.03, 0.05, 0.7, 0.1],          // warm
  j: [['shrug', 'open', 'hips', null], -0.06, -0.03, 1, 0.25], // amused
  e: [['open', 'raise', 'explain'], -0.1, 0.06, 1, 0.1],      // elated
  g: [['spread', 'raise', 'point'], -0.1, -0.05, 1, 0.25],    // grand
  s: [[null, 'shrug'], -0.1, -0.1, 0.8, 0.2],               // surprised
  c: [['think', 'explain', 'shrug'], 0, 0.06, 0.7, 0],             // curious
  u: [['clasp', 'shrug', null], 0.08, 0.02, 0.5, 0.1],        // uneasy
  x: [['open', 'reach', 'explain'], -0.04, 0.1, 1, 0],       // alarmed
  d: [['slump', 'clasp', null], 0.25, 0.08, 0.35, 0.4],       // sad
  a: [['point', 'point', 'open'], 0.06, 0.14, 1, 0.15],     // angry
  m: [['fold', 'hips', 'explain'], 0.02, 0.06, 0.7, 0.1],       // firm
  k: [['fold', 'hips', 'steeple'], -0.08, -0.06, 0.6, 0.2],   // scornful
};
const NAMED = { angry: 'a', defiant: 'a', loud: 'a', sad: 'd', grief: 'd', grave: 'd', tired: 'd', pain: 'd', happy: 'e', excited: 'e', joke: 'j', tease: 'j', wry: 'j', dry: 'k', smug: 'k', scorn: 'k', prim: 'k', grand: 'g', proud: 'g', awe: 's', surprise: 's', realize: 's', panic: 'x', urgent: 'x', desperate: 'x', strain: 'x', worried: 'u', nervous: 'u', uneasy: 'u', hesitant: 'u', confused: 'u', wary: 'u', tense: 'm', firm: 'm', stern: 'm', menace: 'm', warm: 'w', soft: 'w', hope: 'w', plead: 'w', polite: 'p', curious: 'c', think: 'c', flat: 'f' };
export const actOf = (code, em) => (ACTS[code] ? code : NAMED[em] || 'n');

const ARMED = new Set(['trooper', 'soldier', 'soldier2', 'prince']);

export function perform(a, code, dur, seed, me) {
  const [G, pitch, lean, energy] = ACTS[code] || ACTS.n;
  a.act = { pitch: me ? pitch * 0.6 : pitch, lean: me ? lean * 0.5 : lean, energy: me ? energy * 0.6 : energy };
  if (a.gesture || a.pose || a.clip || a.hold || !G.length || dur < 1) return;
  let g = G[seed % G.length];
  // captured people talk with their own recorded movement most of the time
  if (g && a.K?.body?.startsWith('h:') && !['nod', 'point', 'think', 'fold', 'hips'].includes(g)) return;
  if (!g || (me && !['nod', 'offer', 'shrug', 'clasp', 'point', 'think'].includes(g))) return;
  // a weapon in the right hand leaves only the left free
  if (ARMED.has(a.K?.body) || a.wear?.includes('staff') || a.wear?.includes('baton')) g = g === 'nod' ? g : g === 'point' || g === 'raise' ? 'pointL' : 'offerL';
  a.gesture = g; a.gT = Math.min(dur * 0.7, g === 'nod' ? 1.1 : 2.2);
}
