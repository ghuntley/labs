// Refinements to action timing: { name: { d, hit, down } }. Owned by anim.
// d: seconds the action lasts. hit: the moment it lands. down: the loop it leaves the body in.
const M = (d, hit, down) => (down ? { d, hit, down } : { d, hit });
export const META = {
  nod: M(0.8, 0.25), shake: M(1.0, 0.3), shrug: M(1.1, 0.35), wave: M(1.4, 0.4), point: M(1.1, 0.25), facepalm: M(1.6, 0.3),
  doubletake: M(1.5, 0.75), gasp: M(1.0, 0.15), recoil: M(0.8, 0.1), bow: M(1.6, 0.6), saluteOnce: M(1.2, 0.25), laugh: M(1.8, 0.3),
  slap: M(0.6, 0.24), punch: M(0.55, 0.22), kick: M(0.8, 0.28), shove: M(0.7, 0.25),
  hit: M(0.5, 0.06), knock: M(1.0, 0.45, 'faint'), fall: M(1.3, 0.6, 'faint'), trip: M(1.2, 0.55, 'lie'), getup: M(1.5, 0.9),
  jump: M(0.8, 0.4), roll: M(0.75, 0.35), dive: M(1.0, 0.6), dodge: M(0.5, 0.15),
  throw: M(0.8, 0.35), catch: M(0.6, 0.08), grab: M(0.6, 0.25), reach: M(0.9, 0.45), press: M(0.6, 0.25), pullLever: M(1.0, 0.5),
  pickup: M(1.2, 0.5), give: M(0.9, 0.45), drink: M(1.8, 0.8), spit: M(1.0, 0.3), yawn: M(2.2, 0.9), visor: M(0.6, 0.15),
  groin: M(2.2, 0.2), stomp: M(0.8, 0.35), tantrum: M(2.0, 0.4), spin: M(0.8, 0.4), bonk: M(1.4, 0.08),
  highfive: M(0.9, 0.35), handshake: M(1.6, 0.4), cast: M(0.8, 0.25),
  slash: M(0.6, 0.22), slash2: M(0.6, 0.22), slash3: M(0.85, 0.34), thrust: M(0.65, 0.24), parry: M(0.5, 0.1), shoot: M(0.35, 0.03),
  cheerOnce: M(1.3, 0.35), flex: M(1.6, 0.5), curtsy: M(1.5, 0.6), sniff: M(1.4, 0.5), howl: M(2.2, 0.5), scratch: M(1.5, 0.5),
  pinch: M(1.2, 0.4), spray: M(1.2, 0.35), land: M(0.6, 0.08), wake: M(1.6, 0.6), smooch: M(1.2, 0.5), toss: M(0.7, 0.12),
  wipe: M(1.2, 0.5), taunt: M(1.5, 0.5), twirl: M(1.1, 0.55), bump: M(0.8, 0.1), startle: M(0.8, 0.12),
  beckon: M(1.2, 0.4), present: M(1.4, 0.4), dismiss: M(1.0, 0.4), fistpump: M(0.9, 0.36), shush: M(1.2, 0.3), lick: M(1.2, 0.4), dizzy: M(1.8, 0.5), holdNose: M(1.2, 0.4),
};
// Ids added beyond core/vocab.js, e.g. { ACTS: [], LOOPS: [] }.
export const extra = { ACTS: ['beckon', 'present', 'dismiss', 'fistpump', 'shush', 'lick', 'dizzy', 'holdNose'], LOOPS: ['behind', 'pockets', 'clasp', 'lounge', 'march', 'sulk', 'ludicrous', 'sitGround', 'dogBeg'] };
// Distances in metres at which paired motions meet. See README.md.
export const PAIRS = { hug: 0.4, kiss: 0.42, handshake: 0.95, highfive: 0.8, smooch: 0.4, carry: [0, 0.9, 0.35, Math.PI / 2], seat: 0.45 };
