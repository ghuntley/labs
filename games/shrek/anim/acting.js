// Automatic acting: how each character stands about, how a mood sits in the body, and the
// gestures that land on the stressed word of a line. Authored in the vocabulary of poser.js.
import { K, sm, env, bump, mix, clamp } from './poser.js';

const S = Math.sin, C = Math.cos;
const o = (f, n, g = 0.2, x) => ({ f, n, g, ...x });
const up = (g = 0.15, x) => o([0.15, 0.1, 1], [0, 1, 0], g, x);
const down = (g = 0.15, x) => o([0, 0, 1], [0, -1, 0], g, x);
const inward = (g = 0.3, x) => o([0, 0.1, 1], [-1, 0, 0], g, x);
const stop = (g = 0.05, x) => o([0, 1, 0.15], [0, 0, 1], g, x);
const onBody = (g = 0.2, x) => o([-1, 0.2, 0], [0, 0, -1], g, x);

export const ACTING = {
  restSec: [6, 13], restFadeSec: 1.1, moodLingerSec: 9, bearingRate: 3.5,
  beatChance: 0.85, beatMinLineSec: 1.0, beatGapSec: 1.9, listenChance: 0.65, cueChance: 0.8,
  // Accents drawn from the sound of the line.
  nodRad: 0.11, pitchRad: 0.08, tiltRad: 0.06, leanRad: 0.05, shrugRad: 0.05, breathRad: 0.03, accentRate: 14,
  talkQuiet: 0.6, talkLoud: 1.15, phraseRate: 4, headLife: 0.6, gestureHead: 0.8, headMostRad: 0.16, toward: 0.5,
  glanceAwaySec: [3, 7], glanceAwayFor: [0.4, 1.0], glanceAwayRad: 0.3,
  faceBuildSec: 0.5, faceLingerSec: 1.6, faceAccent: 0.2, heardFace: 0.45,
  nodLagSec: 0.2, nodSec: 0.5, nodHeardRad: 0.14,
  seated: 0.7, walking: 0.75, lying: 0.9, lyingTurnRad: 0.7, afterActSec: 0.2,
};

// How each lead carries a conversation. size: scale of gestures. often: how readily they gesture.
export const MANNER = {
  shrek: { size: 1.05, often: 1, likes: ['brush', 'why', 'flat', 'jab', 'open'] },
  fiona: { size: 1.1, often: 1.1, likes: ['self', 'offer', 'explain', 'chop'] },
  farquaad: { size: 1.15, often: 1.15, likes: ['sweep', 'self', 'wag', 'jab', 'chinup'] },
  hood: { size: 1.2, often: 1.2, likes: ['spread', 'serenade', 'self'] },
  thelonius: { size: 0.8, often: 0.6 }, gingy: { size: 1.2, often: 1.2 },
};

// ------------------------------------------------------------------ resting hands
const akimbo = (p, s, w = 1) => p.trunk(s, mix(0.36, 0.34, p.g), 1.45, 0.05, o([-0.25, -0.75, 0.6], [-1, -0.15, -0.1], 0.35, { e: [1, -0.1, -0.5], w }));

// name: { arms: which hands it takes (1 left, 2 right), keep: holds through speech, fn(p, t, c) }
export const REST = {
  free: { arms: 0, fn() {} },
  akimbo: { arms: 3, fn: p => { p.spine(-0.05); akimbo(p, 'L'); akimbo(p, 'R'); } },
  hipL: { arms: 1, keep: true, fn: p => { p.spine(-0.03, 0, 0.04); akimbo(p, 'L'); } },
  hipR: { arms: 2, keep: true, fn: p => { p.spine(-0.03, 0, -0.04); akimbo(p, 'R'); } },
  clasp: { arms: 3, fn: (p, t) => { const b = 0.01 * S(t * 1.3); p.both((s, d) => p.trunk(s, 0.22 + 0.03 * d + b, 0.12, 0.14, o([-0.8, -0.5, 0.2], [-0.3, 0, -1], 0.35, { e: [0.7, -1, -0.2] }))); } },
  wring: { arms: 3, keep: true, fn: (p, t) => { const b = S(t * 5) * 0.015; p.shrug(0.08); p.both((s, d) => p.trunk(s, 0.55 + b * d, 0.14, 0.22, o([-0.7, 0.5, 0.4], [-0.6, 0, -0.6], 0.45, { e: [0.5, -1, 0] }))); } },
  fold: { arms: 3, keep: true, fn: p => {
    p.spine(-0.06);
    p.mid('L', -0.6, -0.3, 0.2, o([-1, 0.15, -0.3], [0, 0, -1], 0.5, { e: [0.8, -1, 0.4] })); p.mid('R', -0.6, -0.4, 0.12, o([-1, 0.1, -0.3], [0, 0.3, -1], 0.5, { e: [0.8, -1, 0.4] }));
  } },
  behind: { arms: 3, fn: p => { p.spine(-0.08); p.both((s, d) => p.trunk(s, 0.25 + 0.04 * d, 2.75, 0.14, o([-1, -0.3, 0], [0, 0, -1], 0.4, { e: [1, -0.6, -0.4] }))); } },
  belt: { arms: 3, fn: p => p.both(s => p.trunk(s, 0.3, 0.75, 0.06, o([-0.5, -0.8, 0.2], [-0.4, 0, -1], 0.6, { e: [1, -0.5, -0.3] }))) },
  lapels: { arms: 3, fn: p => { p.spine(-0.08); p.both(s => p.trunk(s, 0.72, 0.55, 0.1, o([-0.2, 1, 0], [-0.3, 0, -1], 0.75, { e: [0.6, -1, 0] }))); } },
  belly: { arms: 3, fn: (p, t) => { const b = 0.01 * S(t * 1.5); p.spine(-0.06); p.both((s, d) => p.trunk(s, 0.36 + 0.04 * d + b, 0.2, 0.1, onBody(0.3, { e: [1, -0.7, 0] }))); } },
  fists: { arms: 3, fn: p => { p.spine(0.08).shrug(0.08); p.both(s => p.arm(s, 0.24 + p.g * 0.15, -0.88, 0.12, o([0.1, -1, 0.2], [-1, 0, -0.3], 1, { e: [1, -0.3, -0.6] }))); } },
  chin: { arms: 3, fn: p => { p.look(0.08, 0, 0.08); p.mid('L', -0.35, -0.42, 0.18, o([-1, 0.1, 0], [0, 1, -0.3], 0.4, { e: [0.8, -1, 0.3] })); p.lips('R', 0.15, -0.85, 0.3, o([-0.2, 1, -0.2], [0, 0, -1], 0.7, { e: [0.2, -1, 0.3] })); } },
  hug: { arms: 3, keep: true, fn: p => { p.spine(0.1).shrug(0.1); p.both((s, d) => p.trunk(s, 0.5 + 0.08 * d, -0.75, 0.16, o([-1, 0.25, -0.3], [0, 0, -1], 0.4, { e: [0.6, -1, 0.5] }))); } },
  heart: { arms: 2, keep: true, fn: p => p.trunk('R', 0.7, -0.25, 0.08, onBody(0.15, { f: [-1, 0.5, 0] })) },
  slump: { arms: 3, keep: true, fn: p => { p.spine(0.14).shrug(-0.04, 0.1); p.both(s => p.arm(s, 0.02 + p.g * 0.2, -0.93, 0.2, o([0, -1, 0.2], [-1, 0, -0.3], 0.25))); } },
  braced: { arms: 3, fn: p => { p.spine(0.08); p.both(s => p.arm(s, 0.26 + p.g * 0.15, -0.78, 0.3, o([0, -0.6, 0.8], [-1, 0, 0], 0.8, { e: [1, -0.5, -0.5] }))); } },
  cane: { arms: 2, keep: true, fn: p => p.arm('R', 0.2, -0.6, 0.45, o([0, -0.2, 1], [-1, 0, 0], 0.9)) },
  ready: { arms: 3, fn: (p, t) => p.both((s, d) => p.fore(s, 0.9, -0.45 + 0.02 * S(t * 2 + d), 0.35, inward(0.3))) },
};

// Resting habits of each character. The first is the likeliest.
const HABITS = {
  shrek: 'free hipR akimbo belt free fold', fiona: 'clasp hipL free clasp akimbo', farquaad: 'behind akimbo lapels hipR',
  hood: 'akimbo hipL heart', merryman: 'akimbo free fold hipR', thelonius: 'fists free clasp', captain: 'behind akimbo fold',
  guard: 'free behind fists', knight: 'free akimbo fold hipR fists', villager: 'free belt hipR free fold', villagerf: 'clasp free akimbo hipL',
  oldwoman: 'akimbo fold', geppetto: 'clasp free behind', mascot: 'ready akimbo', bishop: 'clasp', crier: 'behind free',
  peterpan: 'akimbo hipL', cinderella: 'clasp', snowwhite: 'clasp', witch: 'wring akimbo chin', piper: 'hipR free',
  gingy: 'fists akimbo free', pinocchio: 'free clasp', pig: 'belly free clasp', wolf: 'fold free', mouse: 'cane', dwarf: 'belt akimbo fold',
  bear: 'free belly akimbo', fairy: 'clasp hipL',
};
const BY_STYLE = { m: 'free hipR fold', f: 'clasp free hipL', ogre: 'free akimbo', short: 'free akimbo', stiff: 'free behind' };
export const habitsOf = (who, style) => (HABITS[who] || BY_STYLE[style] || BY_STYLE.m).split(' ');

// ------------------------------------------------------------------ moods
// Families of moods. Each: talk clips, bearing [lean, shrug, tilt, twist, head], resting hands, beats.
const FAM = {
  plain: { say: ['say', 'say2'], b: [0.02, 0, 0, 0, 0], beats: 'offer beat open explain' },
  warm: { say: ['sayCalm', 'say'], b: [0.04, 0, 0.1, 0, 0], rest: 'clasp free', beats: 'offer self open explain' },
  tender: { say: ['sayCalm'], b: [0.06, 0, 0.14, 0, 0.03], rest: 'heart clasp', beats: 'self offer reach' },
  joy: { say: ['sayExcited', 'sayExcited2'], b: [-0.06, 0.06, 0.05, 0, -0.05], rest: 'free ready', beats: 'spread raise pump open' },
  play: { say: ['sayCool', 'say2'], b: [0.04, 0, 0.12, 0.12, 0], rest: 'hipL free', beats: 'wag offer nudge explain' },
  smug: { say: ['sayProud'], b: [-0.1, 0, 0.06, 0.15, -0.08], rest: 'akimbo behind fold', beats: 'self sweep wag chinup explain' },
  dry: { say: ['sayCool'], b: [-0.05, 0, 0.1, 0.12, 0], rest: 'fold hipR', beats: 'brush flat shrug nudge' },
  cross: { say: ['sayAngry', 'say'], b: [0.08, 0.05, 0, 0, 0.03], rest: 'fold akimbo hipR', beats: 'brush why chop jab explain' },
  rage: { say: ['sayAngry', 'sayAngry2'], b: [0.16, 0.14, 0, 0, 0], rest: 'fists braced', beats: 'jab chop slam spread shake why' },
  menace: { say: ['sayCool', 'sayProud'], b: [0.12, 0.08, 0.08, 0.1, 0.06], rest: 'wring behind', beats: 'wag jab creep' },
  fear: { say: ['sayNervous'], b: [-0.08, 0.22, 0, 0, 0.05], rest: 'wring hug', beats: 'halt shake clutch' },
  shy: { say: ['sayNervous', 'sayCalm'], b: [0.06, 0.12, 0.12, 0.15, 0.08], rest: 'wring clasp', beats: 'nape fidget offer shrug' },
  shock: { say: ['sayExcited'], b: [-0.12, 0.15, 0, 0, -0.06], rest: 'ready free', beats: 'halt gape' },
  puzzle: { say: ['say', 'say2'], b: [0, 0.05, 0.2, 0, 0], rest: 'chin free', beats: 'shrug why scratch' },
  ick: { say: ['sayAngry'], b: [-0.16, 0.12, 0.1, -0.2, 0], rest: 'fold', beats: 'halt brush' },
  sad: { say: ['saySad'], b: [0.16, -0.03, 0.06, 0, 0.16], rest: 'slump hug', beats: 'drop self offer' },
  weary: { say: ['saySad', 'sayCool'], b: [0.1, -0.04, 0.08, 0, 0.06], rest: 'slump free hipR', beats: 'drop brush why shrug' },
  firm: { say: ['sayProud', 'say2'], b: [0.08, 0.03, 0, 0, 0.02], rest: 'akimbo fists hipR', beats: 'chop pump jab beat explain' },
  beg: { say: ['sayNervous', 'sayCalm'], b: [0.12, 0.14, 0.12, 0, -0.06], rest: 'wring', beats: 'plead beg reach' },
  show: { say: ['host', 'host2'], b: [-0.1, 0.05, 0.08, 0.1, -0.05], rest: 'akimbo ready', beats: 'sweep spread raise' },
  hush: { say: ['sayCalm'], b: [0.16, 0.1, 0.08, 0.1, 0], rest: 'free', beats: 'hush creep' },
  sing: { say: ['host', 'sayExcited'], b: [-0.1, 0.04, 0.1, 0, -0.1], rest: 'free', beats: 'serenade spread serenade' },
};
const MOODS = {
  plain: 'neutral', warm: 'warm hopeful', tender: 'tender dreamy', joy: 'joyful excited giddy triumphant', play: 'playful cheeky', smug: 'smug proud pompous',
  dry: 'sarcastic deadpan bored', cross: 'annoyed grumpy', rage: 'angry furious shouting', menace: 'menacing sinister sly', fear: 'afraid panicked',
  shy: 'nervous awkward embarrassed guilty', shock: 'surprised amazed', puzzle: 'confused', ick: 'disgusted', sad: 'sad heartbroken lonely', weary: 'weary',
  firm: 'determined', beg: 'pleading', show: 'showman', hush: 'whisper', sing: 'singing',
};
export const MOOD = {};
for (const k in FAM) { FAM[k].id = k; FAM[k].beats = FAM[k].beats.split(' '); FAM[k].rest = FAM[k].rest?.split(' '); for (const m of MOODS[k].split(' ')) MOOD[m] = FAM[k]; }
// Faces held by a script imply a mood too.
export const FACE_MOOD = { angry: FAM.rage, shout: FAM.rage, annoyed: FAM.cross, fear: FAM.fear, worried: FAM.shy, sheepish: FAM.shy, sad: FAM.sad, cry: FAM.sad,
  smug: FAM.smug, bored: FAM.weary, confused: FAM.puzzle, determined: FAM.firm, disgust: FAM.ick, shock: FAM.shock, love: FAM.tender, dreamy: FAM.tender, sly: FAM.menace };

// ------------------------------------------------------------------ beats
// fn(p, u, t, c): u runs 0..1 and the stroke lands near 0.3. One-handed beats use the right hand.
const hit = u => sm(0.12, 0.32, u);
const pulse = (u, n = 2) => Math.max(0, S((u - 0.25) * Math.PI * 2 * n)) * sm(0.2, 0.3, u);
export const BEATS = {
  offer: (p, u) => { const k = hit(u); p.fore('R', 0.8 + 0.3 * k, -0.5 + 0.12 * k, 0.4 + 0.3 * k, up(0.15)); },
  beat: (p, u) => { const k = pulse(u); p.fore('R', 0.7, -0.3 - 0.14 * k, 0.55, inward(0.5)); },
  explain: (p, u) => { const a = u * 9; p.fore('R', 0.8 + 0.2 * C(a), -0.35 + 0.08 * S(a), 0.6, up(0.2)); p.fore('L', 0.8, -0.45 - 0.06 * S(a), 0.5, up(0.2)); },
  open: (p, u) => { const k = hit(u); p.both(s => p.fore(s, 0.6 + 0.9 * k, -0.45 + 0.08 * k, 0.55, up(0.1))); },
  self: (p, u) => { const k = hit(u); p.trunk('R', 0.68, 0.1 + 0.3 * (1 - k), 0.08 + 0.25 * (1 - k), onBody(0.15)); },
  reach: (p, u) => { const k = hit(u); p.spine(0.06 * k); p.fore('R', 0.5, -0.4 + 0.1 * k, 0.45 + 0.4 * k, up(0.1)); },
  spread: (p, u) => { const k = hit(u); p.spine(-0.08 * k); p.both(s => p.arm(s, 0.3 + 0.4 * k, -0.45 + 0.35 * k, 0.55 - 0.1 * k, o([0.6, 0.5, 0.5], [0, 0.6, 0.8], 0.05))); },
  raise: (p, u) => { const k = hit(u); p.both(s => p.arm(s, 0.45, -0.2 + 0.7 * k, 0.35, o([0.3, 1, 0.2], [-0.3, 0, 1], 0.1, { e: [1, -0.5, 0] }))); },
  pump: (p, u) => { const k = hit(u), b = pulse(u); p.fore('R', 0.9, -0.5 + 0.4 * k - 0.1 * b, 0.5, o([0, 1, 0.3], [-1, 0, 0], 1)); },
  wag: (p, u, t) => { p.fore('R', 0.6 + 0.12 * S(t * 14), -0.12, 0.55, o([0, 1, 0.3], [-0.6, 0, 0.8], 1, { i: 0 })); },
  nudge: (p, u) => { const k = hit(u); p.spine(0.05 * k, -0.15 * k); p.fore('R', 1.0, -0.5, 0.35 + 0.25 * k, o([-0.3, 0.2, 1], [0, -1, 0], 0.9, { i: 0.1 })); },
  sweep: (p, u) => { const k = hit(u); p.spine(-0.05 * k, -0.12 * k); p.arm('R', -0.1 + 0.75 * k, -0.4 + 0.2 * k, 0.7 - 0.25 * k, o([0.3 + 0.6 * k, 0.15, 0.8], [0, 1, 0.2], 0.05)); },
  chinup: (p, u) => { const k = hit(u); p.spine(-0.1 * k).look(-0.15 * k, 0.2 * k); p.trunk('R', 0.7, 0.5, 0.1, o([-0.2, 1, 0], [-0.3, 0, -1], 0.75)); },
  brush: (p, u) => { const k = sm(0.2, 0.42, u); p.fore('R', 0.3 + 1.1 * k, -0.25 - 0.15 * k, 0.55 - 0.1 * k, o([k, 0.6 - k, 0.6], [0.4 * k, -k, 1 - k], 0.2)); },
  flat: (p, u) => { const k = hit(u); p.fore('R', 0.5 + 0.7 * k, -0.42, 0.55, down(0.1)); },
  shrug: (p, u) => { const k = hit(u); p.shrug(0.25 * k).look(0, 0, 0.12 * k); p.both(s => p.arm(s, 0.3 + 0.25 * k, -0.6 + 0.12 * k, 0.4, up(0.1, { e: [0.2, -1, -0.3] }))); },
  why: (p, u) => { const k = hit(u), b = pulse(u); p.spine(0.06 * k); p.both(s => p.fore(s, 1.0 + 0.6 * k, -0.4 - 0.08 * b, 0.6, up(0.25))); },
  chop: (p, u) => { const k = hit(u), b = pulse(u); p.fore('R', 0.6, -0.15 - 0.25 * k - 0.08 * b, 0.6, inward(0.1)); },
  jab: (p, u, t, c) => { const k = hit(u), b = pulse(u, 2.5); p.spine(0.06 * k, 0.15 * k); if (c.gaze && k > 0.5) p.pointAt('R', c.gaze); else p.arm('R', 0.1, -0.3 + 0.25 * k, 0.6 + 0.3 * k + 0.08 * b, o([0, 0, 1], [-0.5, -1, 0], 1, { i: 0 })); },
  slam: (p, u) => { const k = hit(u); p.spine(0.1 * k); p.both(s => p.fore(s, 0.9, -0.1 - 0.45 * k, 0.55, o([0, 0.3, 1], [-1, 0, 0], 1))); },
  shake: (p, u, t) => { const j = S(t * 30) * 0.04; p.both((s, d) => p.fore(s, 1.1, -0.15 + j * d, 0.5, o([0, 1, 0.4], [-0.5, 0, 0.8], 0.6, { e: [1, -1, 0] }))); },
  creep: (p, u) => { const k = hit(u); p.spine(0.08 * k); p.fore('R', 0.5, -0.3, 0.5 + 0.15 * k, o([-0.3, 0.5, 0.8], [-0.5, -0.6, 0.3], 0.5)); },
  halt: (p, u) => { const k = hit(u); p.spine(-0.08 * k); p.both(s => p.fore(s, 1.0, -0.3 + 0.12 * k, 0.4 + 0.2 * k, stop())); },
  gape: (p, u) => { const k = hit(u); p.spine(-0.1 * k).shrug(0.15 * k); p.both(s => p.arm(s, 0.35 + 0.2 * k, -0.6 + 0.3 * k, 0.4, o([0.4, 0.6, 0.6], [-0.3, 0.3, 1], 0.1))); },
  clutch: (p, u, t) => { p.shrug(0.15); p.both((s, d) => p.trunk(s, 0.65 + 0.04 * d + 0.02 * S(t * 20), 0.12, 0.16, inward(0.9))); },
  nape: (p, u, t) => { p.look(0.1, 0, -0.1); p.head('R', 0.85, -0.6 + 0.1 * S(t * 12), -0.4, o([-0.6, 0.6, -0.4], [-0.6, 0, 0.6], 0.3, { e: [1, 0.2, 0.5] })); },
  scratch: (p, u, t) => { p.look(0.05, 0, -0.12); p.head('R', 0.95, 0.6 + 0.1 * S(t * 20), 0, o([-0.6, 0.8, 0], [-1, -0.3, 0], 0.5, { e: [1, 0, 0.2] })); },
  fidget: (p, u, t) => { p.both((s, d) => p.trunk(s, 0.45 + 0.04 * S(t * 9) * d, 0.12, 0.2, o([-0.7, 0.4, 0.5], [-0.6, 0, -0.6], 0.45))); },
  drop: (p, u) => { const k = K(u, 0, 0, 0.3, 1, 0.6, 0); p.shrug(0.1 * k - 0.04).look(0.08); p.fore('R', 0.8, -0.75 + 0.3 * k, 0.25 + 0.25 * k, up(0.2)); },
  plead: (p, u, t) => { p.spine(0.08).shrug(0.1); p.both(s => p.trunk(s, 0.72 + 0.05 * S(t * 8), 0.08, 0.35, o([0, 1, 0.3], [-1, 0, 0], 0.3))); },
  beg: (p, u) => { const k = hit(u); p.spine(0.1 * k); p.both(s => p.fore(s, 0.7, -0.5 + 0.1 * k, 0.45 + 0.3 * k, up(0.3))); },
  hush: (p, u) => { const k = hit(u); p.spine(0.08 * k); p.lips('R', 0.6, -0.3, 0.6, o([-0.3, 1, 0.3], [-1, 0, -0.3], 0.2)); },
  serenade: (p, u, t) => { const k = hit(u); p.trunk('L', 0.68, 0.1, 0.08, onBody(0.1)); p.arm('R', 0.3 + 0.45 * k, -0.3 + 0.4 * k + 0.05 * S(t * 3), 0.6 - 0.1 * k, o([0.5, 0.4, 0.7], [0, 1, 0.3], 0.05)); },
  // listener reactions
  flinch: (p, u) => { const k = bump(u, 0, 1); p.spine(-0.14 * k).shrug(0.18 * k); },
  lean: (p, u) => { p.spine(0.1 * bump(u, 0, 1)); },
  tilt: (p, u) => { p.look(0, 0, 0.18 * bump(u, 0, 1)); },
  nodd: (p, u) => { p.look(0.22 * Math.max(0, S(u * Math.PI * 4)) * env(u)); },
  nay: (p, u) => { p.look(0.05, 0.3 * S(u * Math.PI * 5) * env(u)); },
  chuckle: (p, u, t) => { const k = bump(u, 0, 1); p.spine(0.08 * k).shrug(0.1 * Math.abs(S(t * 18)) * k).look(-0.1 * k); },
};
export const ONE_HAND = new Set('offer beat self reach pump wag nudge sweep chinup brush flat chop jab creep nape scratch drop hush'.split(' '));
// What a listener does on hearing each family.
export const REACT = { rage: ['flinch', 'flinch', 'lean'], shock: ['flinch', 'tilt'], joy: ['chuckle', 'nodd'], play: ['chuckle', 'tilt', 'nay'], smug: ['nay', 'tilt'], dry: ['tilt', 'nay'],
  cross: ['flinch', 'nay'], menace: ['flinch'], fear: ['lean', 'tilt'], shy: ['nodd', 'tilt'], puzzle: ['tilt'], ick: ['flinch'], sad: ['lean', 'nodd'], tender: ['tilt', 'lean'],
  warm: ['nodd', 'tilt'], weary: ['nodd'], firm: ['nodd', 'lean'], beg: ['lean', 'tilt'], show: ['tilt', 'chuckle'], hush: ['lean'], sing: ['tilt', 'chuckle'], plain: ['nodd', 'tilt'] };

// Seconds into a line at which its stressed word falls.
export function stressAt(L) {
  const text = L.text || '', dur = L.dur || 2, want = String(L.stress || '').toLowerCase().split(/[\s,]+/).filter(Boolean)[0]?.replace(/[^\p{L}\p{N}']/gu, '');
  const B = L.speech?.beats;
  if (want && L.words?.length) for (const [t, w] of L.words) if (String(w).toLowerCase().replace(/[^\p{L}\p{N}']/gu, '') === want) {
    const b = B?.find(q => q[0] >= t - 0.02 && q[0] < t + 0.3); return b ? b[0] : t;
  }
  if (B?.length) return B.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  const i = want ? text.toLowerCase().indexOf(want) : -1;
  return (i >= 0 ? i / Math.max(1, text.length) : 0.3) * Math.max(0.5, dur - 0.2);
}

// Words that ask for a particular gesture. Common little words ask less often.
const CUES = [
  [/^(me|mine|myself)$/, 'self', /warm|tender|smug|plain|sad|beg|firm|show|shy/],
  [/^(i|my|i'm|i've|i'll)$/, 'self', /warm|tender|smug|plain|sad|beg|firm|show|shy/, 0.35],
  [/^(you|your|you're|you'll|him|her|them)$/, 'jab', /rage|cross|firm|menace/, 0.4],
  [/^(there|that|those)$/, 'jab', /rage|cross|firm/, 0.5],
  [/^(you|your|you're)$/, 'offer', /plain|warm|play|tender/, 0.4],
  [/^(stop|wait|enough|hold|whoa|easy|halt)$/, 'halt', /fear|shock|cross|firm|plain|shy|ick|dry|weary/],
  [/^(no|never|don't)$/, 'halt', /fear|shock|shy|ick|plain/, 0.6],
  [/^(stop|enough|no|never|out|now|must|will)$/, 'chop', /rage|firm|cross/, 0.6],
  [/^(all|every|everyone|everything|whole|world|everywhere|huge|big|entire|welcome|kingdom)$/, 'spread', /joy|show|smug|sing|plain|warm/],
  [/^(why|what|how|who|where)$/, 'why', /cross|puzzle|plain|weary|shock|rage/, 0.7],
  [/^(please|sorry|help|beg|forgive)$/, 'plead', /beg|shy|fear|sad|warm|tender/],
  [/^(whatever|anyway|fine|nothing|forget|nonsense)$/, 'brush', /dry|cross|weary|smug|plain/],
  [/^(yes|won|win|great|finally|victory)$/, 'pump', /joy|firm|show/],
  [/^(maybe|perhaps|guess|suppose|dunno|whatever)$/, 'shrug', /.*/],
  [/^(look|behold|here|see|present|observe)$/, 'sweep', /show|smug|joy|warm|plain|firm/],
  [/^(quiet|listen|secret|shh)$/, 'hush', /hush|menace|shy|play/],
  [/^(careful|warning|warn|should|better)$/, 'wag', /menace|smug|play|cross|firm/],
  [/^(because|first|then|actually|simply)$/, 'explain', /plain|warm|play|smug|firm/],
];
function cued(L, fam, t, rand) {
  const W = L.speech?.words; if (!W) return null;
  let best = null, bd = 0.4;
  for (const w of W) {
    const d = t >= w.t0 && t <= w.t1 ? 0 : Math.min(Math.abs(w.t0 - t), Math.abs(w.t1 - t)); if (d > bd) continue;
    const word = String(w.word).toLowerCase().replace(/[^a-z']/g, '');
    for (const [re, name, fams, k = 1] of CUES) if (re.test(word) && fams.test(fam.id)) { if (rand() < k * ACTING.cueChance) { best = name; bd = d; } break; }
  }
  return best;
}

// Plan the beats of one line: [{ name, t0, dur, h, w, flip, n }]. Each stroke lands at h (0..1) on a stressed syllable.
// `after`: leave the line alone until then, for a scripted act.
const HIGH = new Set(['nape', 'scratch', 'raise']);
export function planBeats(L, fam, rand, last, stubby = false, own = null, after = 0) {
  const out = [], dur = L.dur || 2, power = L.power ?? 0.6, text = L.text || '';
  if (L.bark || dur - after < ACTING.beatMinLineSec || rand() > ACTING.beatChance * (0.6 + 0.6 * power) * (own?.often ?? 1)) return out;
  let pool = stubby ? fam.beats.filter(b => !HIGH.has(b)) : fam.beats; if (!pool.length) pool = ['open'];
  if (own?.likes) pool = [...pool, ...own.likes.filter(b => pool.includes(b))];
  const pick = t => {
    const q = cued(L, fam, t, rand); if (q && q !== last && !(stubby && HIGH.has(q))) return (last = q);
    const l = pool.length > 1 ? pool.filter(b => b !== last) : pool; return (last = l[Math.floor(rand() * l.length) % l.length]);
  };
  const len = clamp((dur - after) * 0.7, 1.1, 2.2), w = clamp((0.7 + 0.4 * power) * (own?.size ?? 1), 0.6, 1);
  const more = L.speech?.beats?.filter(b => b[0] >= after + (after ? 0.25 : 0)).sort((a, b) => b[1] - a[1]);
  let at = stressAt(L);
  if (after && at < after + 0.25) at = more?.length ? more[0][0] : after + Math.min(0.6, (dur - after) * 0.4);
  // Prepare for about a third of the gesture, less when the stress comes early.
  const put = (name, t, d, k, flip) => {
    const lead = clamp(t - after, Math.min(0.2, d * 0.3), d * 0.3), t0 = Math.max(after, t - lead);
    out.push({ name, t0, dur: d, h: clamp((t - t0) / d, 0.12, 0.5), w: k, flip: rand() < flip, n: Math.floor(rand() * 12) });
  };
  let name = pick(at);
  if (/\?\s*$/.test(text) && /plain|warm|cross|weary|firm/.test(fam.id) && rand() < 0.5) name = rand() < 0.5 ? 'why' : 'shrug';
  put(name, at, len, w, 0.35);
  if (more?.length) {
    // Further gestures on other strong syllables, spaced out.
    for (const [t, k] of more) {
      if (k < 0.5 || t < 0.3 || t > dur - 0.4 || out.some(b => Math.abs(b.t0 + b.dur * b.h - t) < ACTING.beatGapSec)) continue;
      if (rand() > 0.5 + 0.5 * power) continue;
      put(pick(t), t, 1.5, w * (0.8 + 0.2 * k), 0.4);
    }
    return out.sort((a, b) => a.t0 - b.t0);
  }
  const t0 = out[0].t0;
  for (let t = t0 + len + 0.5; t + 1.2 < dur; t += ACTING.beatGapSec + rand()) put(pick(t), t + 0.48, 1.6, w * 0.9, 0.4);
  if (t0 - after > 2.4) put(pick(after + 0.6), after + 0.68, 1.6, w * 0.85, 0.4);
  return out.sort((a, b) => a.t0 - b.t0);
}
export { akimbo };
