// How particular people carry themselves: posture, favourite clips and walk.
import { clasp, onHips } from './standing.js';
import { wave, n1 } from './lib.js';

// slump: forward curl of the back. chin: head pitch. wide: extra stance. arms: how far the arms hang out.
// clips: substitutes for common moves. walk: default gait. stride: playback scale. hands: what idle hands do.
export const MANNER = {
  dude: { slump: 0.16, chin: -0.1, tilt: 0.05, sh: [-0.05, 0.12], arms: 0.02, walk: 'stroll', stride: 1.15, shuffle: 1, clips: { talk: 'talkRelaxed', talk2: 'talkCool', listen: 'listenRelaxed' }, rate: 0.85 },
  walter: { slump: -0.08, chin: 0.04, wide: 0.06, arms: 0.03, sh: [0.04, -0.05], walk: 'walkFast', stride: 1.0, march: 1, clips: { talk: 'talkExcited', talk2: 'proud', idle: 'idle' }, rate: 1.05 },
  donny: { slump: 0.04, chin: -0.06, tilt: 0.06, sh: [0.05, 0.06], clips: { talk: 'talk2', idle: 'idle2' }, walk: 'walk', stride: 1.1 },
  quintana: { slump: -0.1, chin: -0.12, arms: 0.1, sh: [0.02, -0.08], walk: 'swagger', sway: 1, clips: { talk: 'talkCool', talk2: 'proud', idle: 'proud' } },
  stranger: { slump: 0.02, chin: 0.05, wide: 0.05, walk: 'stroll', stride: 1.1, clips: { talk: 'talkRelaxed', talk2: 'talkRelaxed', listen: 'listenRelaxed' }, rate: 0.8 },
  lebowski: { slump: -0.1, chin: -0.12, sh: [0.03, -0.08], clips: { talk: 'proud' } },
  brandt: { slump: 0.12, chin: -0.08, tilt: 0.08, sh: [0.08, 0.12], hands: 'clasp', hover: 1, walk: 'walkFast', stride: 1.2, clips: { talk: 'talkNervous', talk2: 'talkExcited' } },
  maude: { slump: -0.08, chin: -0.1, sh: [0, -0.06], walk: 'proudwalk', clips: { talk: 'talkCool' } },
  bunny: { slump: -0.04, tilt: 0.1, clips: { talk: 'talkExcited' } },
  uli: { slump: -0.03, chin: 0.08, still: 1, clips: { idle: 'idle' }, rate: 0.7 },
  kiefer: { slump: 0.06, chin: 0.06, rate: 0.8 },
  franz: { slump: 0.08, chin: 0.06, arms: 0.05, rate: 0.7 },
  treehorn: { slump: -0.05, chin: -0.06, walk: 'stroll', stride: 1.1, clips: { talk: 'talkCool', talk2: 'talkRelaxed', listen: 'listenRelaxed' } },
  blond: { arms: 0.1, wide: 0.07, sh: [0.08, 0], chin: 0.06 },
  smokey: { slump: 0.14, chin: -0.05, sh: [0.08, 0.12], clips: { talk: 'talkNervous', idle: 'nervous' } },
  marty: { slump: 0.08, tilt: 0.08, sh: [0.06, 0.08], hands: 'clasp', clips: { talk: 'talkNervous' } },
  knox: { slump: -0.04, chin: -0.1, tilt: 0.1, clips: { talk: 'talkCool' } },
  dafino: { slump: 0.1, sh: [0.1, 0.1], clips: { talk: 'talkExcited' }, rate: 1.15 },
  chief: { slump: -0.06, chin: 0.08, wide: 0.06, arms: 0.06, hands: 'hips', clips: { idle: 'angry' } },
  larry: { slump: 0.18, chin: 0.12, sh: [0, 0.15], walk: 'stroll', stride: 1.15, rate: 0.7 },
  donnelly: { slump: 0.08, chin: 0.05, hands: 'clasp', rate: 0.8 },
  digby: { slump: 0.2, chin: -0.1 },
  shoeman: { slump: -0.06, chin: -0.1, hands: 'clasp' },
  houseman: { slump: -0.06, hands: 'clasp' },
  chauffeur: { arms: 0.08, wide: 0.06 },
};

// How each person acts a line and sits.
// amp: size of gestures. use: performances favoured in ordinary talk. pace: tempo. hand: favoured hand (0 left, 1 right).
// both: scales the chance of two-handed gestures. space: region mild gestures keep to. hit, hits: strokes of their own.
// spare: chance that a mild line goes by with no gesture. duty: share of a line spent gesturing. size: scale of gestures.
// nod: how readily they nod along. fidget: how often they fuss. sit: favoured ways of sitting (see seats.js). react: how much they show as listeners.
const ACT = {
  dude: { amp: 0.8, use: ['easy', 'cool'], pace: 0.88, nod: 0.5, fidget: 0.5, react: 0.7, sit: ['sprawl', 'slouch', 'drape', 'knee'], hand: 1, both: 0.3, space: 'loose', hit: ['flick', 'wave', 'offer'], hits: 0.35, spare: 0.15, size: 0.85, duty: 0.9 },
  walter: { amp: 1.2, use: ['proud', 'angry'], pace: 1.05, nod: 0.6, fidget: 0.4, react: 1.2, sit: ['wide', 'perch', 'perch1', 'knee'], hand: 1, both: 0.4, space: 'forth', hit: ['jab', 'chop', 'finger', 'chop', 'pound'], hits: 0.6 },
  donny: { amp: 0.8, use: ['calm', 'open'], pace: 1.05, nod: 1.3, fidget: 1.3, react: 1.2, sit: ['lean', 'perch1', 'knees', 'easy'], hand: 0, both: 0.7, size: 0.9 },
  quintana: { amp: 1.2, use: ['cool', 'proud'], pace: 0.95, nod: 0.4, fidget: 0.6, react: 0.9, sit: ['sprawl', 'drape', 'knee'] },
  stranger: { amp: 0.7, use: ['easy'], pace: 0.8, both: 0.3, space: 'loose', spare: 0.25, duty: 0.8, hit: ['flick', 'finger'], hits: 0.3, nod: 0.8, fidget: 0.3, react: 0.7, sit: ['drape', 'knee', 'slouch'] },
  lebowski: { amp: 1.2, use: ['proud', 'open'], pace: 0.95, both: 0.5, hit: ['jab', 'chop', 'pound', 'finger'], hits: 0.5, nod: 0.4, fidget: 0.2, react: 0.9 },
  brandt: { amp: 0.9, use: ['nervous', 'open'], pace: 1.1, nod: 1.6, fidget: 1.2, react: 1.3, sit: ['clasp', 'square', 'perch'] },
  maude: { amp: 0.6, use: ['cool', 'proud'], pace: 0.95, both: 0.3, spare: 0.3, duty: 0.7, nod: 0.3, fidget: 0.2, react: 0.6, sit: ['crossed', 'square', 'aside'] },
  bunny: { amp: 1.0, use: ['lively', 'cool'], pace: 1.05, nod: 0.6, fidget: 1.4, react: 1.0, sit: ['crossed', 'aside', 'drape'] },
  uli: { amp: 0.6, use: ['calm'], pace: 0.85, both: 0.2, spare: 0.4, duty: 0.6, nod: 0.2, fidget: 0.2, react: 0.5, sit: ['square', 'perch'] },
  kiefer: { amp: 0.6, use: ['calm'], pace: 0.85, nod: 0.3, fidget: 0.5, react: 0.6, sit: ['slouch', 'square'] },
  franz: { amp: 0.6, use: ['calm'], pace: 0.85, nod: 0.3, fidget: 0.5, react: 0.6, sit: ['wide', 'slouch'] },
  treehorn: { amp: 0.75, use: ['cool', 'easy'], pace: 0.88, both: 0.4, space: 'loose', nod: 0.5, fidget: 0.3, react: 0.6, sit: ['drape', 'knee', 'crossed'] },
  blond: { amp: 0.6, use: ['calm', 'proud'], pace: 0.9, nod: 0.3, fidget: 0.3, react: 0.6, sit: ['wide', 'square'] },
  smokey: { amp: 0.9, use: ['nervous', 'easy'], pace: 1.0, nod: 1.0, fidget: 1.3, react: 1.3, sit: ['slouch', 'knees'] },
  marty: { amp: 0.9, use: ['nervous', 'open'], pace: 1.05, nod: 1.4, fidget: 1.0, react: 1.2, sit: ['clasp', 'perch'] },
  knox: { amp: 0.8, use: ['cool'], pace: 0.95, nod: 0.4, fidget: 0.6, react: 0.7, sit: ['crossed', 'drape'] },
  dafino: { amp: 1.25, use: ['lively', 'open'], pace: 1.12, nod: 1.2, fidget: 1.2, react: 1.3, sit: ['perch', 'wide'] },
  chief: { amp: 0.9, use: ['proud', 'angry'], pace: 0.95, both: 0.4, space: 'forth', hit: ['jab', 'pound', 'chop'], hits: 0.5, nod: 0.3, fidget: 0.3, react: 0.8, sit: ['wide', 'perch'] },
  larry: { amp: 0.2, use: ['calm'], pace: 0.8, nod: 0.1, fidget: 0.2, react: 0.2, sit: ['square'] },
  donnelly: { amp: 0.6, use: ['calm'], pace: 0.85, nod: 0.9, fidget: 0.2, react: 0.6, sit: ['clasp', 'square'] },
  digby: { amp: 0.5, use: ['easy'], pace: 0.75, nod: 0.5, fidget: 0.3, react: 0.5, sit: ['slouch'] },
  woo: { amp: 1.1, use: ['lively', 'angry'], pace: 1.1, nod: 0.6, fidget: 0.8, react: 1.1 },
  gary: { amp: 0.7, use: ['easy', 'calm'], pace: 0.95 },
  cop: { amp: 0.7, use: ['calm', 'proud'], nod: 0.5, fidget: 0.4, react: 0.6, sit: ['perch', 'wide', 'square'] },
  cop2: { amp: 0.7, use: ['calm'], nod: 0.7, fidget: 0.5, react: 0.7, sit: ['square', 'perch'] },
  waitress: { amp: 0.7, use: ['calm'], nod: 0.6, react: 0.6 },
};
for (const k in ACT) MANNER[k] = { ...(MANNER[k] || {}), act: ACT[k] };
export const PLAIN = { amp: 0.9, use: [], pace: 1, nod: 0.8, fidget: 0.8, react: 0.9, both: 1, spare: 0.05, size: 1 };
export const actOf = role => ({ ...PLAIN, ...(MANNER[role]?.act || {}) });

const CALM = /^(idle|idle2|listen|look)$/;

/** Lays a person's bearing over the pose. k scales it; standing says whether the feet are free. */
export function bearing(P, M, t, k, { standing, walking, name, phase, free, hover }) {
  if (!M || k <= 0.01) return;
  const sl = (M.slump || 0) * k;
  if (standing && (M.wide || M.drop)) { P.keepFeet(); P.shift(0, -(M.drop || 0) * k, 0); P.putFeet((M.wide || 0) * k); }
  if (M.hover && (standing || hover)) P.spine(0.03 * wave(t, 0.5) * k, 0.05 * n1(t * 0.6) * k);
  // the curl sits high in the back, with the neck carried forward
  if (sl) { P.rot('chest', sl * 0.4); P.rot('upperChest', sl * 0.6); P.rot('neck', sl * 0.6); P.rot('head', -sl * 1.1); }
  if (M.chin || M.tilt) P.head((M.chin || 0) * k, 0, (M.tilt || 0) * k);
  if (M.sh) P.shoulders(M.sh[0] * k, M.sh[1] * k);
  if (walking) {
    const s = Math.sin(phase * Math.PI * 2);
    if (M.shuffle) { P.turn('hips', 0, 0, s * 0.04); P.spine(0.04, 0, -s * 0.05); P.head(0, 0, s * 0.04); }
    if (M.march) { P.spine(-0.04, s * 0.06); for (let i = 0; i < 2; i++) { P.turn(i ? 'upperArmR' : 'upperArmL', s * (i ? -0.25 : 0.25)); P.fingers(i, 'loose', 0.7); } }
    if (M.sway) { P.turn('hips', 0, s * 0.08, s * 0.06); P.spine(-0.05, -s * 0.16, -s * 0.1); P.head(-0.05, s * 0.08); }
  }
  if (standing && free && M.hands && CALM.test(name)) (M.hands === 'clasp' ? clasp : onHips)(P, k * +free);
}
