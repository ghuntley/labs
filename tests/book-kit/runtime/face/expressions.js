// Authored facial expressions. Weights are for intensity 1 on a rig calibrated as described in README.md.
// A name without a side ('mouthSmile') sets both sides; 'mouthSmileL' overrides one side.
// L is the figure's left. Each performer may mirror the asymmetry, chosen by its seed.
//
// mood    the core/rig.js mood reported in figure.intent.mood
// on, off onset and release times in seconds
// settle  share of the peak that remains after the first moments (1 = holds)
// gaze    { avert: chance of looking away, yaw, pitch: where aversions go (rad, +pitch up), bias: resting pitch,
//           hold: scale on fixation length, sac: scale on saccade size }
// head    resting head offset { yaw, pitch, roll } in radians: +yaw toward the figure's left, +pitch up,
//         +roll tilts the crown toward the figure's right (a positive rotation about +z)
// blink   scale on blink rate; slow: scale on blink duration
// talk    { jaw, lips, beat, brow } scales on speech: jaw travel, lip shaping, head beats, brow accents (negative lowers brows)
// breath  { rate, depth } scales on breathing
// tremor  small unsteadiness of lips and chin
// unfocused  the eyes look through their target
// gesture a body gesture anim may play as a line in this mood begins
// w may also hold the controls pupil, tears, flush and pallor.
export const EXPRESSIONS = {
  neutral: { mood: 'neutral', w: {}, on: 0.5, off: 0.8, settle: 1, gaze: { avert: 0.3 }, head: {}, blink: 1, talk: {} },

  warm: { mood: 'warm', on: 0.45, off: 1.2, settle: 0.92,
    w: { mouthSmileL: 0.68, mouthSmileR: 0.6, cheekSquintL: 0.6, cheekSquintR: 0.52, eyeSquint: 0.32, browInnerUp: 0.15, browOuterUpL: 0.1, mouthDimple: 0.15 },
    gaze: { avert: 0.18, hold: 1.2 }, head: { roll: 0.045, pitch: -0.02 }, blink: 0.95, slow: 1.1, talk: { brow: 1 } },

  joy: { mood: 'joy', on: 0.25, off: 1.1, settle: 0.92,
    w: { flush: 0.12, mouthSmileL: 1, mouthSmileR: 0.95, cheekSquintL: 1, cheekSquintR: 0.92, eyeSquint: 0.7, browOuterUpL: 0.3, browOuterUpR: 0.25, mouthUpperUp: 0.25, mouthStretch: 0.15, jawOpen: 0.13, mouthDimple: 0.2 },
    gaze: { avert: 0.2, pitch: 0.08, hold: 0.85 }, head: { pitch: 0.04, roll: 0.03 }, blink: 1.1, talk: { jaw: 1.05, beat: 1.3, brow: 0.6 }, breath: { rate: 1.15 } },

  amused: { mood: 'amused', on: 0.3, off: 1.0, settle: 0.9,
    w: { mouthSmileL: 0.9, mouthSmileR: 0.72, cheekSquintL: 0.85, cheekSquintR: 0.7, eyeSquintL: 0.6, eyeSquintR: 0.5, browOuterUpL: 0.5, browOuterUpR: 0.2, mouthDimpleL: 0.4, mouthDimpleR: 0.2, mouthPressR: 0.15, mouthUpperUpL: 0.1 },
    gaze: { avert: 0.28, pitch: -0.05 }, head: { roll: 0.06, pitch: -0.03 }, blink: 1.05, talk: { beat: 1.15, brow: 1.2 } },

  smug: { mood: 'smug', on: 0.5, off: 1.2, settle: 0.9,
    w: { mouthSmileL: 0.8, mouthSmileR: 0.15, mouthDimpleL: 0.6, mouthPressR: 0.3, mouthLeft: 0.2, browOuterUpR: 0.85, browDownL: 0.4, eyeBlink: 0.14, eyeSquintL: 0.4, cheekSquintL: 0.45, mouthShrugLower: 0.12 },
    gaze: { avert: 0.15, hold: 1.4, sac: 0.7 }, head: { pitch: 0.08, roll: 0.04, yaw: 0.05 }, blink: 0.75, slow: 1.2, talk: { jaw: 0.9, beat: 0.8, brow: 1.1 } },

  sly: { mood: 'sly', on: 0.45, off: 1.1, settle: 0.9,
    w: { mouthSmileL: 0.68, mouthSmileR: 0.36, mouthDimpleL: 0.4, eyeSquintL: 0.8, eyeSquintR: 0.7, eyeBlink: 0.08, browDownL: 0.7, browDownR: 0.4, cheekSquintL: 0.5, cheekSquintR: 0.3, mouthPress: 0.15 },
    gaze: { avert: 0.35, yaw: 0.3, pitch: 0, hold: 1.1 }, head: { pitch: -0.07, yaw: 0.06, roll: 0.03 }, blink: 0.8, talk: { jaw: 0.85, beat: 0.8, brow: 0.8 } },

  cold: { mood: 'cold', on: 0.6, off: 1.3, settle: 1,
    w: { lipTighten: 0.5, browDownL: 0.3, browDownR: 0.25, eyeSquint: 0.35, eyeBlink: 0.2, mouthPressL: 0.6, mouthPressR: 0.55, mouthFrown: 0.25, mouthRollLower: 0.3, mouthRollUpper: 0.25 },
    gaze: { avert: 0.06, hold: 1.8, sac: 0.5 }, head: { pitch: 0.05 }, blink: 0.55, talk: { jaw: 0.8, lips: 0.9, beat: 0.4, brow: -0.4 }, breath: { rate: 0.85 } },

  stern: { mood: 'stern', on: 0.35, off: 1.0, settle: 0.95,
    w: { lipTighten: 0.3, browDownL: 0.85, browDownR: 0.8, eyeSquint: 0.5, mouthFrownL: 0.48, mouthFrownR: 0.42, mouthPress: 0.5, mouthShrugLower: 0.3, jawForward: 0.15, noseSneer: 0.15 },
    gaze: { avert: 0.08, hold: 1.6, sac: 0.6 }, head: { pitch: -0.04 }, blink: 0.7, talk: { jaw: 0.95, beat: 1.1, brow: -0.8 } },

  angry: { gesture: 'lean_in', mood: 'angry', on: 0.18, off: 1.2, settle: 0.92,
    w: { flush: 0.35, neckTension: 0.4, browDownL: 1, browDownR: 0.95, eyeWide: 0.6, eyeSquint: 0.3, noseSneerL: 0.75, noseSneerR: 0.65, mouthUpperUpL: 0.42, mouthUpperUpR: 0.34, mouthLowerDown: 0.25, mouthStretch: 0.35, mouthFrown: 0.3, jawOpen: 0.05, jawForward: 0.2, nostrilDilate: 0.7 },
    gaze: { avert: 0.08, hold: 1.5, sac: 0.7 }, head: { pitch: -0.08 }, blink: 0.9, talk: { jaw: 1.15, lips: 1.1, beat: 1.3, brow: -1 }, breath: { rate: 1.4, depth: 1.3 } },

  afraid: { gesture: 'recoil', mood: 'afraid', on: 0.15, off: 1.4, settle: 0.92,
    w: { pallor: 0.25, pupil: 0.4, neckTension: 0.4, browInnerUp: 0.85, browOuterUpL: 0.6, browOuterUpR: 0.55, browDownL: 0.4, browDownR: 0.35, eyeWideL: 1, eyeWideR: 0.95, mouthStretchL: 1, mouthStretchR: 0.92, mouthFrown: 0.12, mouthLowerDown: 0.4, jawOpen: 0.13, nostrilDilate: 0.5 },
    gaze: { avert: 0.45, yaw: 0.3, pitch: -0.04, hold: 0.55, sac: 1.4 }, head: { pitch: -0.03 }, blink: 1.3, slow: 0.85, talk: { jaw: 1, beat: 0.9, brow: 0.6 }, breath: { rate: 1.8, depth: 0.8 }, tremor: 0.5 },

  surprised: { gesture: 'startle', mood: 'surprised', on: 0.1, off: 0.9, settle: 0.65,
    w: { browInnerUp: 0.75, browOuterUpL: 1, browOuterUpR: 0.95, eyeWide: 0.85, jawOpen: 0.27, mouthFunnel: 0.4 },
    gaze: { avert: 0.05, hold: 1.6, sac: 0.6 }, head: { pitch: 0.05 }, blink: 0.7, talk: { jaw: 1.1, beat: 1.1, brow: 1.2 }, breath: { rate: 1.2 } },

  awe: { mood: 'awe', on: 0.6, off: 1.6, settle: 0.9,
    w: { pupil: 0.3, browInnerUp: 0.6, browOuterUpL: 0.75, browOuterUpR: 0.7, eyeWide: 0.55, jawOpen: 0.16, mouthSmileL: 0.35, mouthSmileR: 0.3, cheekSquint: 0.2, mouthFunnel: 0.25 },
    gaze: { avert: 0.2, pitch: 0.15, bias: 0.06, hold: 1.8, sac: 0.8 }, head: { pitch: 0.08 }, blink: 0.6, slow: 1.15, talk: { jaw: 0.9, beat: 0.6, brow: 0.9 }, breath: { rate: 0.8, depth: 1.2 } },

  sad: { mood: 'sad', on: 0.7, off: 1.8, settle: 0.95,
    w: { tears: 0.2, browInnerUp: 1, browDownL: 0.4, browDownR: 0.36, mouthFrownL: 0.75, mouthFrownR: 0.7, mouthShrugLower: 0.4, eyeBlink: 0.22, eyeSquint: 0.15 },
    gaze: { avert: 0.55, yaw: 0.18, pitch: -0.22, bias: -0.06, hold: 1.5, sac: 0.7 }, head: { pitch: -0.1, roll: 0.03 }, blink: 0.9, slow: 1.3, talk: { jaw: 0.8, lips: 0.85, beat: 0.6, brow: 0.3 }, breath: { rate: 0.8, depth: 1.15 } },

  grief: { gesture: 'cry', mood: 'grief', on: 0.5, off: 2.2, settle: 0.95,
    w: { tears: 0.8, flush: 0.25, browInnerUp: 1, browDownL: 0.62, browDownR: 0.56, mouthFrownL: 0.85, mouthFrownR: 0.8, mouthShrugLower: 0.3, eyeBlink: 0.3, eyeSquint: 0.75, cheekSquint: 0.6, mouthStretch: 0.7, mouthLowerDown: 0.35, mouthUpperUp: 0.15, noseSneer: 0.3, jawOpen: 0.06 },
    gaze: { avert: 0.6, yaw: 0.2, pitch: -0.25, bias: -0.08, hold: 1.3 }, head: { pitch: -0.14, roll: 0.04 }, blink: 1.4, slow: 1.35, talk: { jaw: 0.85, beat: 0.8, brow: 0.8 }, breath: { rate: 1.3, depth: 1.2 }, tremor: 1 },

  pain: { mood: 'pain', on: 0.1, off: 1.0, settle: 0.85,
    w: { neckTension: 0.4, flush: 0.2, browDownL: 1, browDownR: 0.8, browInnerUp: 0.6, eyeSquintL: 1, eyeSquintR: 0.85, eyeBlinkL: 0.5, eyeBlinkR: 0.3, cheekSquint: 0.8, noseSneerL: 0.8, noseSneerR: 0.55, mouthStretchL: 0.8, mouthStretchR: 0.6, mouthUpperUpL: 0.5, mouthUpperUpR: 0.3, mouthLowerDown: 0.4, mouthFrown: 0.3, jawOpen: 0.04 },
    gaze: { avert: 0.5, pitch: -0.18, hold: 0.8 }, head: { pitch: -0.08, roll: 0.07 }, blink: 1.3, slow: 1.3, talk: { jaw: 0.7, lips: 1.1, beat: 1, brow: -0.6 }, breath: { rate: 1.6 }, tremor: 0.6 },

  tired: { gesture: 'sigh', mood: 'tired', on: 0.9, off: 1.6, settle: 1,
    w: { eyeBlinkL: 0.38, eyeBlinkR: 0.35, browInnerUp: 0.3, mouthFrown: 0.3, jawOpen: 0.04, eyeSquint: 0.15 },
    gaze: { avert: 0.45, pitch: -0.18, bias: -0.05, hold: 1.7, sac: 0.7 }, head: { pitch: -0.09, roll: 0.05 }, blink: 1.1, slow: 1.7, talk: { jaw: 0.75, lips: 0.8, beat: 0.5, brow: 0.5 }, breath: { rate: 0.8, depth: 1.2 } },

  disgust: { gesture: 'recoil', mood: 'disgust', on: 0.25, off: 1.1, settle: 0.8,
    w: { noseSneerL: 1, noseSneerR: 0.85, mouthUpperUpL: 0.6, mouthUpperUpR: 0.4, browDown: 0.8, eyeSquintL: 0.72, eyeSquintR: 0.62, cheekSquint: 0.6, mouthFrown: 0.5, mouthShrugLower: 0.4 },
    gaze: { avert: 0.45, yaw: 0.3, pitch: -0.08 }, head: { pitch: 0.04, yaw: -0.1, roll: -0.03 }, blink: 1, talk: { jaw: 0.85, beat: 0.9, brow: -0.7 } },

  determined: { mood: 'determined', on: 0.35, off: 1.1, settle: 0.95,
    w: { lipTighten: 0.3, browDownL: 0.75, browDownR: 0.7, eyeSquint: 0.6, mouthPress: 0.7, mouthShrugLower: 0.35, jawForward: 0.4, mouthStretch: 0.25, nostrilDilate: 0.5 },
    gaze: { avert: 0.08, hold: 1.6, sac: 0.6 }, head: { pitch: -0.07 }, blink: 0.7, talk: { jaw: 1.05, lips: 1.1, beat: 1.25, brow: -0.6 }, breath: { depth: 1.15 } },

  urgent: { mood: 'urgent', on: 0.15, off: 0.9, settle: 0.9,
    w: { browInnerUp: 0.6, browDownL: 0.6, browDownR: 0.55, eyeWide: 0.6, mouthStretch: 0.4, mouthLowerDown: 0.12, jawOpen: 0.07, nostrilDilate: 0.4 },
    gaze: { avert: 0.2, hold: 0.7, sac: 1.1 }, head: { pitch: -0.03 }, blink: 1.2, slow: 0.9, talk: { jaw: 1.1, beat: 1.3, brow: 1 }, breath: { rate: 1.5 } },

  thinking: { gesture: 'think', mood: 'thinking', on: 0.5, off: 1.0, settle: 0.9,
    w: { browDownL: 0.7, browOuterUpR: 0.75, eyeSquintL: 0.6, eyeSquintR: 0.2, mouthLeft: 0.45, mouthPressL: 0.5, mouthPressR: 0.4, mouthPucker: 0.2, mouthRollLower: 0.2 },
    gaze: { avert: 0.75, yaw: 0.28, pitch: 0.16, hold: 1.5 }, head: { roll: 0.06, pitch: 0.03, yaw: 0.05 }, blink: 0.85, talk: { jaw: 0.9, beat: 0.7, brow: 0.8 } },

  // ---- finer expressions, each reported to anim as its nearest core mood
  tender: { mood: 'warm', on: 0.7, off: 1.6, settle: 0.9,
    w: { mouthSmileL: 0.5, mouthSmileR: 0.45, cheekSquint: 0.4, browInnerUp: 0.45, eyeBlink: 0.1, eyeSquint: 0.25 },
    gaze: { avert: 0.2, pitch: -0.1, hold: 1.5, sac: 0.7 }, head: { roll: 0.07, pitch: -0.04 }, blink: 0.9, slow: 1.3, talk: { jaw: 0.85, beat: 0.6, brow: 0.8 }, breath: { rate: 0.85 } },

  relieved: { mood: 'warm', on: 0.4, off: 1.5, settle: 0.7,
    w: { mouthSmile: 0.55, browInnerUp: 0.6, browOuterUp: 0.2, eyeBlink: 0.22, cheekSquint: 0.4, eyeSquint: 0.25, jawOpen: 0.06 },
    gaze: { avert: 0.3, pitch: -0.12, hold: 1.3 }, head: { pitch: 0.03, roll: 0.04 }, blink: 0.9, slow: 1.5, talk: { beat: 0.7 }, breath: { rate: 0.8, depth: 1.4 } },

  proud: { mood: 'determined', on: 0.45, off: 1.3, settle: 0.9,
    w: { mouthSmileL: 0.5, mouthSmileR: 0.45, mouthPress: 0.3, mouthShrugLower: 0.3, browOuterUp: 0.4, eyeBlink: 0.1, cheekSquint: 0.35 },
    gaze: { avert: 0.12, hold: 1.5, bias: 0.02 }, head: { pitch: 0.1 }, blink: 0.8, talk: { jaw: 1.1, beat: 1.2 }, breath: { depth: 1.3 } },

  wry: { mood: 'amused', on: 0.4, off: 1.0, settle: 0.85,
    w: { mouthSmileL: 0.62, mouthSmileR: 0.12, mouthDimpleL: 0.55, mouthPressR: 0.3, browOuterUpL: 0.7, eyeBlink: 0.1, eyeSquintL: 0.35, mouthShrugLower: 0.2 },
    gaze: { avert: 0.3, yaw: 0.25, pitch: 0.08 }, head: { roll: 0.05, yaw: 0.04 }, blink: 0.9, talk: { jaw: 0.9, beat: 0.8, brow: 1.1 } },

  skeptical: { mood: 'thinking', on: 0.35, off: 1.0, settle: 0.9,
    w: { browOuterUpR: 1, browDownL: 0.8, eyeSquintL: 0.7, eyeWideR: 0.25, mouthFrownL: 0.4, mouthPress: 0.4, mouthRight: 0.3, mouthShrugLower: 0.3 },
    gaze: { avert: 0.15, hold: 1.4 }, head: { roll: -0.06, yaw: 0.07, pitch: -0.03 }, blink: 0.8, talk: { jaw: 0.9, brow: 1 } },

  curious: { mood: 'thinking', on: 0.35, off: 1.0, settle: 0.85,
    w: { browOuterUpL: 0.8, browOuterUpR: 0.55, browInnerUp: 0.3, eyeWide: 0.3, mouthSmileL: 0.25, jawOpen: 0.04 },
    gaze: { avert: 0.15, hold: 1.1, sac: 1.2 }, head: { roll: 0.08, pitch: -0.02 }, blink: 0.9, talk: { brow: 1.3 } },

  confused: { mood: 'thinking', on: 0.35, off: 1.1, settle: 0.9,
    w: { browInnerUp: 0.55, browDownL: 0.85, browDownR: 0.3, browOuterUpR: 0.6, eyeSquintL: 0.65, mouthFrown: 0.35, mouthLeft: 0.3, jawOpen: 0.06, mouthStretchR: 0.3 },
    gaze: { avert: 0.45, yaw: 0.25, pitch: 0.1, hold: 0.8, sac: 1.3 }, head: { roll: 0.1, pitch: 0.02 }, blink: 1.3, talk: { jaw: 0.9, brow: 1.1 } },

  shy: { mood: 'warm', on: 0.5, off: 1.3, settle: 0.9,
    w: { flush: 0.3, mouthSmileL: 0.45, mouthSmileR: 0.38, mouthPress: 0.4, browInnerUp: 0.4, eyeBlink: 0.12, cheekSquint: 0.3, mouthRollLower: 0.2 },
    gaze: { avert: 0.7, yaw: 0.22, pitch: -0.2, bias: -0.05, hold: 0.8 }, head: { pitch: -0.1, roll: 0.05, yaw: 0.06 }, blink: 1.3, talk: { jaw: 0.8, lips: 0.85, beat: 0.6 } },

  worried: { mood: 'afraid', on: 0.4, off: 1.4, settle: 0.95,
    w: { browInnerUp: 0.85, browDown: 0.4, mouthFrownL: 0.45, mouthFrownR: 0.4, mouthPress: 0.35, mouthStretch: 0.3, eyeWide: 0.2, mouthShrugLower: 0.2 },
    gaze: { avert: 0.45, yaw: 0.25, pitch: -0.12, hold: 0.8, sac: 1.2 }, head: { pitch: -0.05, roll: 0.03 }, blink: 1.3, talk: { jaw: 0.9, brow: 1 }, breath: { rate: 1.25 } },

  pleading: { gesture: 'plead', mood: 'sad', on: 0.3, off: 1.3, settle: 0.9,
    w: { browInnerUp: 1, browDown: 0.3, browOuterUp: 0.2, eyeWide: 0.4, mouthFrown: 0.6, mouthShrugLower: 0.4, mouthStretch: 0.3 },
    gaze: { avert: 0.08, hold: 1.4, sac: 1.1 }, head: { pitch: -0.06, roll: 0.06 }, blink: 1.2, talk: { beat: 1.2, brow: 1.2 }, breath: { rate: 1.3 }, tremor: 0.3 },

  dread: { mood: 'afraid', on: 0.8, off: 1.8, settle: 1,
    w: { pallor: 0.2, browInnerUp: 0.7, browDown: 0.45, eyeWide: 0.55, mouthFrown: 0.4, mouthStretch: 0.4, jawOpen: 0.05 },
    gaze: { avert: 0.3, pitch: -0.1, hold: 1.6, sac: 0.8 }, head: { pitch: -0.05 }, blink: 0.7, talk: { jaw: 0.8, beat: 0.6, brow: 0.7 }, breath: { rate: 1.1, depth: 0.8 } },

  tense: { mood: 'urgent', on: 0.3, off: 1.2, settle: 1,
    w: { browDown: 0.6, browInnerUp: 0.4, eyeSquint: 0.3, eyeWide: 0.3, mouthPress: 0.6, mouthStretch: 0.4, mouthFrown: 0.25, nostrilDilate: 0.4 },
    gaze: { avert: 0.35, yaw: 0.3, hold: 0.8, sac: 1.2 }, head: { pitch: -0.04 }, blink: 1.1, talk: { jaw: 0.85, beat: 1, brow: -0.4 }, breath: { rate: 1.35, depth: 0.8 } },

  solemn: { mood: 'stern', on: 0.7, off: 1.6, settle: 1,
    w: { browDown: 0.4, browInnerUp: 0.35, mouthFrown: 0.38, mouthPress: 0.3, eyeBlink: 0.1, mouthShrugLower: 0.15 },
    gaze: { avert: 0.2, pitch: -0.12, hold: 1.7, sac: 0.6 }, head: { pitch: -0.04 }, blink: 0.75, slow: 1.25, talk: { jaw: 0.95, beat: 0.8, brow: 0.5 }, breath: { rate: 0.85 } },

  contempt: { gesture: 'dismiss', mood: 'disgust', on: 0.35, off: 1.2, settle: 0.9,
    w: { mouthSmileL: 0.45, mouthDimpleL: 0.7, noseSneerL: 0.6, mouthUpperUpL: 0.4, mouthFrownR: 0.35, browDownL: 0.5, browOuterUpR: 0.4, eyeBlink: 0.16, eyeSquintL: 0.5 },
    gaze: { avert: 0.35, yaw: 0.3, pitch: 0.1, hold: 1.2 }, head: { pitch: 0.09, yaw: -0.08, roll: -0.03 }, blink: 0.8, slow: 1.2, talk: { jaw: 0.85, brow: 0.8 } },

  rage: { gesture: 'lean_in', mood: 'angry', on: 0.12, off: 1.4, settle: 0.9,
    w: { flush: 0.6, neckTension: 0.8, browDown: 1, eyeWide: 0.7, eyeSquint: 0.3, noseSneerL: 1, noseSneerR: 0.92, mouthUpperUp: 0.7, mouthLowerDown: 0.6, mouthStretch: 0.6, cheekSquint: 0.4, jawOpen: 0.25, jawForward: 0.3, nostrilDilate: 0.9 },
    gaze: { avert: 0.04, hold: 1.5, sac: 0.7 }, head: { pitch: -0.1 }, blink: 0.8, talk: { jaw: 1.3, lips: 1.2, beat: 1.4, brow: -1.2 }, breath: { rate: 1.7, depth: 1.4 }, tremor: 0.4 },

  shocked: { gesture: 'startle', mood: 'surprised', on: 0.1, off: 1.3, settle: 0.8,
    w: { pallor: 0.3, browInnerUp: 1, browOuterUp: 0.7, browDown: 0.2, eyeWide: 1, jawOpen: 0.28, mouthStretch: 0.55, mouthFrown: 0.3, mouthLowerDown: 0.2 },
    gaze: { avert: 0.05, hold: 1.8, sac: 0.6 }, head: { pitch: 0.04 }, blink: 0.6, talk: { jaw: 1.05, brow: 1.1 }, breath: { rate: 1.5 }, tremor: 0.3 },

  deadpan: { mood: 'neutral', on: 0.5, off: 1.0, settle: 1,
    w: { eyeBlinkL: 0.2, eyeBlinkR: 0.18, browDown: 0.15, mouthFrown: 0.15, mouthPress: 0.25, lipTighten: 0.2 },
    gaze: { avert: 0.05, hold: 2, sac: 0.5 }, head: {}, blink: 0.6, slow: 1.2, talk: { jaw: 0.8, lips: 0.85, beat: 0.25, brow: 0.15 }, breath: { rate: 0.9 } },

  trance: { mood: 'neutral', on: 1.0, off: 1.5, settle: 1, unfocused: true,
    w: { eyeWide: 0.3, browInnerUp: 0.1, jawOpen: 0.06, mouthLowerDown: 0.08 },
    gaze: { avert: 0, hold: 4, sac: 0.2 }, head: { pitch: 0.02 }, blink: 0.15, slow: 1.6, talk: { jaw: 0.85, lips: 0.8, beat: 0.15, brow: 0.1 }, breath: { rate: 0.75 } },

  // ---- states a game sets directly
  focus: { mood: 'determined', on: 0.3, off: 0.8, settle: 1,
    w: { browDown: 0.65, eyeSquint: 0.6, mouthPress: 0.5, mouthFrown: 0.15, lipTighten: 0.2 }, gaze: { avert: 0.05, hold: 1.6, sac: 0.6 }, head: { pitch: -0.04 }, blink: 0.6, talk: { brow: -0.5 } },
  effort: { mood: 'pain', on: 0.12, off: 0.6, settle: 0.9,
    w: { neckTension: 0.8, flush: 0.4, browDown: 1, eyeSquint: 0.9, cheekSquint: 0.7, noseSneer: 0.7, mouthUpperUp: 0.6, mouthLowerDown: 0.55, mouthStretch: 0.65, jawOpen: 0.05, nostrilDilate: 0.7 },
    gaze: { avert: 0.1 }, head: { pitch: -0.05 }, blink: 0.8, talk: { jaw: 0.8, brow: -0.8 }, breath: { rate: 1.8, depth: 1.3 } },
  asleep: { mood: 'tired', on: 1.2, off: 0.8, settle: 1, still: true,
    w: { eyeBlink: 1, jawOpen: 0.04, browInnerUp: 0.05 }, gaze: { avert: 0 }, head: { pitch: -0.08, roll: 0.08 }, blink: 0, talk: {}, breath: { rate: 0.7, depth: 1.3 } },
  dead: { mood: 'neutral', on: 0.4, off: 0.5, settle: 1, still: true,
    w: { eyeBlink: 1, jawOpen: 0.14 }, gaze: { avert: 0 }, head: {}, blink: 0, talk: {}, breath: { rate: 0, depth: 0 } },
};

// How a listener tends to answer a speaker's expression, by stance.
export const ECHO = {
  warm: 'warm', joy: 'joy', amused: 'amused', smug: 'skeptical', sly: 'skeptical', cold: 'tense', stern: 'solemn', angry: 'tense',
  afraid: 'worried', surprised: 'surprised', awe: 'awe', sad: 'worried', grief: 'sad', pain: 'worried', tired: 'tender', disgust: 'disgust',
  determined: 'determined', urgent: 'tense', thinking: 'curious',
  tender: 'tender', relieved: 'relieved', proud: 'warm', wry: 'wry', skeptical: 'skeptical', curious: 'curious', confused: 'confused',
  shy: 'warm', worried: 'worried', pleading: 'worried', dread: 'dread', tense: 'tense', solemn: 'solemn', contempt: 'stern', rage: 'afraid', shocked: 'shocked', trance: 'worried',
};
export const FRIENDLY = { angry: 'worried', rage: 'worried', cold: 'worried', stern: 'worried', smug: 'amused', sly: 'amused', contempt: 'sad', skeptical: 'warm', determined: 'determined', proud: 'joy', disgust: 'disgust' };
export const HOSTILE = { warm: 'cold', joy: 'contempt', amused: 'stern', smug: 'angry', sly: 'skeptical', cold: 'cold', stern: 'stern', angry: 'angry', afraid: 'smug', surprised: 'smug',
  awe: 'skeptical', sad: 'cold', grief: 'cold', pain: 'cold', tired: 'cold', disgust: 'contempt', determined: 'stern', urgent: 'tense', thinking: 'skeptical' };
