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
  maude: { slump: -0.08, chin: -0.1, sh: [0, -0.06], walk: 'proudwalk', clips: { talk: 'talkCool', idle: 'proud' } },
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

const CALM = /^(idle|idle2|listen|look)$/;

/** Lays a person's bearing over the pose. k scales it; standing says whether the feet are free. */
export function bearing(P, M, t, k, { standing, walking, name, phase, free }) {
  if (!M || k <= 0.01) return;
  const sl = (M.slump || 0) * k;
  if (standing && (M.wide || M.drop)) { P.keepFeet(); P.shift(0, -(M.drop || 0) * k, 0); P.putFeet((M.wide || 0) * k); }
  if (M.hover && standing) P.spine(0.03 * wave(t, 0.5) * k, 0.05 * n1(t * 0.6) * k);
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
  if (standing && free && M.hands && CALM.test(name)) (M.hands === 'clasp' ? clasp : onHips)(P, k);
}
