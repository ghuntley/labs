// Per-character posture and per-mood body language. Angles in radians.
// lean: forward lean of the torso. slouch: rounding of the upper back. chest: chest lifted.
// head: head pitch (+ down). tilt: head roll. shoulders: raised. fwd: shoulders forward.
// armOut: arms away from the body. stance: feet apart (m). drop: knees softened (m).
export const POSTURES = {
  neutral: {},
  upright: { lean: -0.02, chest: 0.05, slouch: -0.03, head: -0.02 },
  proud: { lean: -0.05, chest: 0.1, slouch: -0.04, head: -0.08, fwd: -0.08, armOut: 0.05, stance: 0.03 },
  slouch: { lean: 0.03, slouch: 0.14, head: 0.06, fwd: 0.12, shoulders: -0.03 },
  tired: { lean: 0.05, slouch: 0.14, head: 0.14, fwd: 0.1, shoulders: -0.05, drop: 0.015, pace: 0.9, energy: 0.3 },
  old: { lean: 0.1, slouch: 0.2, head: -0.08, fwd: 0.12, drop: 0.03, pace: 0.85, energy: 0.35, breathRate: 1.1 },
  tense: { lean: 0.02, shoulders: 0.1, fwd: 0.04, armOut: -0.02, breathRate: 1.4, energy: 0.7 },
  timid: { lean: 0.04, slouch: 0.1, head: 0.12, shoulders: 0.07, fwd: 0.14, armOut: -0.04, stance: -0.02, energy: 0.35 },
  heavy: { lean: 0.03, armOut: 0.14, stance: 0.05, drop: 0.02, pace: 0.92, breath: 1.3 },
  teen: { slouch: 0.05, fwd: 0.05, head: 0.02, energy: 0.55, pace: 1.03 },
  child: { chest: 0.03, head: -0.05, breathRate: 1.3, energy: 0.65, pace: 1.08 },
};

export const STYLE0 = { lean: 0, slouch: 0, chest: 0, head: 0, tilt: 0, turn: 0, shoulders: 0, fwd: 0, armOut: 0, stance: 0, drop: 0, breath: 1, breathRate: 1, sway: 1, energy: 0.5, pace: 1, weight: 1 };

export function makeStyle(spec = {}, rand = null, jitter = 1, meta = {}) {
  if (typeof spec === 'string') spec = { posture: spec };
  const age = meta.age || 30;
  const auto = spec.posture || (age >= 68 ? 'old' : age < 13 ? 'child' : age < 18 ? 'teen' : meta.build === 'heavy' || meta.build === 'stout' ? 'heavy' : 'neutral');
  const s = { ...STYLE0, ...(POSTURES[auto] || {}) };
  if (rand && jitter > 0) {
    const j = a => (rand() * 2 - 1) * a * jitter;
    s.lean += j(0.015); s.slouch += j(0.03); s.head += j(0.03); s.tilt += j(0.03); s.turn += j(0.04);
    s.shoulders += j(0.025); s.armOut += j(0.025); s.stance += j(0.015);
    s.breathRate *= 1 + j(0.15); s.breath *= 1 + j(0.25); s.sway *= 1 + j(0.4); s.energy += j(0.12);
  }
  // broader bodies carry their arms further out
  const girth = meta.girth || meta.measures?.girth;
  if (girth && meta.height) s.armOut += Math.max(-0.03, Math.min(0.15, (girth / meta.height - 0.07) * 4));
  for (const k in spec) if (k !== 'posture') s[k === 'headTilt' ? 'tilt' : k] = spec[k];
  s.posture = auto;
  return s;
}

// mood -> [lean, slouch, head, shoulders, chest, tilt] in units of TUNE.moodRad, plus clip choices.
export const MOODS = {
  neutral:    { p: [0, 0, 0, 0, 0, 0], talk: ['talk', 'talk_calm'], listen: ['listen'], idle: 'idle', e: 0.45 },
  warm:       { p: [0.3, 0, -0.2, -0.3, 0.3, 0.7], talk: ['talk_calm', 'talk'], listen: ['listen_calm', 'listen'], idle: 'idle', e: 0.45 },
  joy:        { p: [-0.3, -0.4, -0.8, 0.2, 0.8, 0.4], talk: ['talk_excited', 'talk'], listen: ['listen_excited', 'listen_calm'], idle: 'idle', e: 0.75 },
  amused:     { p: [-0.3, 0, -0.5, 0, 0.4, 0.8], talk: ['talk_calm', 'talk'], listen: ['listen_calm'], idle: 'idle', e: 0.55 },
  smug:       { p: [-0.7, -0.4, -1, -0.2, 0.9, 0.6], talk: ['talk_proud', 'talk_cool'], listen: ['listen_calm'], idle: 'idle_arms_folded', e: 0.45 },
  sly:        { p: [0.6, 0.4, 0.6, 0.3, 0, 0.7], talk: ['talk_cool', 'talk_calm'], listen: ['listen'], idle: 'idle', e: 0.4 },
  cold:       { p: [-0.3, -0.3, 0.2, -0.2, 0.3, 0], talk: ['talk_cool', 'talk_calm'], listen: ['listen'], idle: 'idle_arms_folded', e: 0.25 },
  stern:      { p: [0.3, -0.4, 0.5, 0, 0.6, 0], talk: ['talk_command', 'talk_proud'], listen: ['listen_angry', 'listen'], idle: 'idle_arms_folded', e: 0.5 },
  angry:      { p: [1.3, 0.2, 0.9, 1, 0.5, 0], talk: ['talk_angry'], listen: ['listen_angry'], idle: 'idle_angry', e: 0.9 },
  afraid:     { p: [-0.9, 1, 0.6, 1.6, -0.5, 0], talk: ['talk_nervous'], listen: ['listen_nervous'], idle: 'idle_nervous', e: 0.7 },
  surprised:  { p: [-1.1, -0.3, -0.8, 1, 0.3, 0], talk: ['talk_excited', 'talk'], listen: ['listen'], idle: 'idle', e: 0.7 },
  awe:        { p: [-0.6, -0.3, -1.2, 0, 0.6, 0.2], talk: ['talk_calm'], listen: ['listen'], idle: 'idle', e: 0.35 },
  sad:        { p: [0.5, 1.4, 1.6, -0.6, -0.6, 0.3], talk: ['talk_sad'], listen: ['listen_sad'], idle: 'idle_sad', e: 0.25 },
  grief:      { p: [0.9, 2, 2.2, 0.6, -0.8, 0.4], talk: ['talk_sad'], listen: ['listen_sad'], idle: 'idle_sad', e: 0.3 },
  pain:       { p: [1.4, 1.6, 1, 1.3, -0.6, 0.6], talk: ['talk_nervous', 'talk_sad'], listen: ['listen_sad'], idle: 'idle_hurt', e: 0.5 },
  tired:      { p: [0.5, 1.5, 1.3, -0.9, -0.5, 0.5], talk: ['talk_calm', 'talk_sad'], listen: ['listen_sad', 'listen'], idle: 'idle_tired', e: 0.2 },
  disgust:    { p: [-1.1, 0, -0.5, 0.6, 0, -0.6], talk: ['talk', 'talk_angry'], listen: ['listen_angry'], idle: 'idle', e: 0.5 },
  determined: { p: [0.6, -0.4, 0.3, 0, 0.8, 0], talk: ['talk_proud', 'talk_command'], listen: ['listen'], idle: 'idle', e: 0.65 },
  urgent:     { p: [1.1, 0.2, 0.2, 0.8, 0.2, 0], talk: ['talk_excited', 'talk_nervous'], listen: ['listen_nervous'], idle: 'idle_nervous', e: 0.85 },
  thinking:   { p: [0, 0.3, 0.5, 0, 0, 1.1], talk: ['talk_calm'], listen: ['listen'], idle: 'idle', e: 0.3 },
};
