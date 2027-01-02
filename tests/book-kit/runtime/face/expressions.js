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
export const EXPRESSIONS = {
  neutral: { mood: 'neutral', w: {}, on: 0.5, off: 0.8, settle: 1, gaze: { avert: 0.3 }, head: {}, blink: 1, talk: {} },

  warm: { mood: 'warm', on: 0.45, off: 1.2, settle: 0.85,
    w: { mouthSmileL: 0.46, mouthSmileR: 0.4, cheekSquintL: 0.32, cheekSquintR: 0.28, eyeSquint: 0.14, browInnerUp: 0.14, browOuterUpL: 0.06, mouthDimple: 0.1 },
    gaze: { avert: 0.18, hold: 1.2 }, head: { roll: 0.045, pitch: -0.02 }, blink: 0.95, slow: 1.1, talk: { brow: 1 } },

  joy: { mood: 'joy', on: 0.25, off: 1.1, settle: 0.8,
    w: { mouthSmileL: 0.78, mouthSmileR: 0.72, cheekSquintL: 0.62, cheekSquintR: 0.56, eyeSquint: 0.3, browInnerUp: 0.22, browOuterUpL: 0.3, browOuterUpR: 0.24, mouthUpperUp: 0.2, mouthLowerDown: 0.14, jawOpen: 0.07, mouthDimple: 0.15 },
    gaze: { avert: 0.2, pitch: 0.08, hold: 0.85 }, head: { pitch: 0.04, roll: 0.03 }, blink: 1.1, talk: { jaw: 1.1, beat: 1.3, brow: 1.3 }, breath: { rate: 1.15 } },

  amused: { mood: 'amused', on: 0.3, off: 1.0, settle: 0.8,
    w: { mouthSmileL: 0.62, mouthSmileR: 0.48, cheekSquintL: 0.5, cheekSquintR: 0.4, eyeSquintL: 0.3, eyeSquintR: 0.24, browOuterUpL: 0.3, browOuterUpR: 0.12, browInnerUp: 0.08, mouthDimpleL: 0.3, mouthDimpleR: 0.15, mouthPressR: 0.12 },
    gaze: { avert: 0.28, pitch: -0.05 }, head: { roll: 0.06, pitch: -0.03 }, blink: 1.05, talk: { beat: 1.15, brow: 1.2 } },

  smug: { mood: 'smug', on: 0.5, off: 1.2, settle: 0.9,
    w: { mouthSmileL: 0.5, mouthSmileR: 0.16, mouthDimpleL: 0.45, mouthPressR: 0.25, mouthLeft: 0.12, browOuterUpR: 0.5, browDownL: 0.18, eyeBlink: 0.14, eyeSquintL: 0.2, cheekSquintL: 0.25, mouthShrugLower: 0.12 },
    gaze: { avert: 0.15, hold: 1.4, sac: 0.7 }, head: { pitch: 0.08, roll: 0.04, yaw: 0.05 }, blink: 0.75, slow: 1.2, talk: { jaw: 0.9, beat: 0.8, brow: 1.1 } },

  sly: { mood: 'sly', on: 0.45, off: 1.1, settle: 0.9,
    w: { mouthSmileL: 0.42, mouthSmileR: 0.24, mouthDimpleL: 0.35, eyeSquintL: 0.45, eyeSquintR: 0.38, eyeBlink: 0.12, browDownL: 0.35, browDownR: 0.15, browOuterUpR: 0.25, cheekSquintL: 0.3, cheekSquintR: 0.15, mouthPress: 0.15 },
    gaze: { avert: 0.35, yaw: 0.3, pitch: 0, hold: 1.1 }, head: { pitch: -0.07, yaw: 0.06, roll: 0.03 }, blink: 0.8, talk: { jaw: 0.85, beat: 0.8, brow: 0.8 } },

  cold: { mood: 'cold', on: 0.6, off: 1.3, settle: 1,
    w: { browDownL: 0.3, browDownR: 0.26, eyeSquint: 0.28, eyeBlink: 0.1, mouthPressL: 0.4, mouthPressR: 0.35, mouthFrown: 0.15, mouthRollLower: 0.12, mouthStretch: 0.08 },
    gaze: { avert: 0.06, hold: 1.8, sac: 0.5 }, head: { pitch: 0.02 }, blink: 0.55, talk: { jaw: 0.8, lips: 0.9, beat: 0.4, brow: -0.4 }, breath: { rate: 0.85 } },

  stern: { mood: 'stern', on: 0.35, off: 1.0, settle: 0.95,
    w: { browDownL: 0.55, browDownR: 0.5, eyeSquint: 0.25, mouthFrownL: 0.3, mouthFrownR: 0.26, mouthPress: 0.4, mouthShrugLower: 0.25, jawForward: 0.1, noseSneer: 0.06 },
    gaze: { avert: 0.08, hold: 1.6, sac: 0.6 }, head: { pitch: -0.04 }, blink: 0.7, talk: { jaw: 0.95, beat: 1.1, brow: -0.8 } },

  angry: { mood: 'angry', on: 0.18, off: 1.2, settle: 0.85,
    w: { browDownL: 0.9, browDownR: 0.82, eyeWide: 0.3, eyeSquint: 0.3, noseSneerL: 0.35, noseSneerR: 0.28, mouthUpperUpL: 0.28, mouthUpperUpR: 0.2, mouthFrown: 0.3, mouthPress: 0.35, mouthLowerDown: 0.15, jawForward: 0.15, nostrilDilate: 0.6 },
    gaze: { avert: 0.08, hold: 1.5, sac: 0.7 }, head: { pitch: -0.08 }, blink: 0.9, talk: { jaw: 1.2, lips: 1.15, beat: 1.5, brow: -1 }, breath: { rate: 1.4, depth: 1.3 } },

  afraid: { mood: 'afraid', on: 0.15, off: 1.4, settle: 0.85,
    w: { browInnerUp: 0.85, browDownL: 0.3, browDownR: 0.25, browOuterUp: 0.2, eyeWideL: 0.7, eyeWideR: 0.64, mouthStretchL: 0.45, mouthStretchR: 0.4, mouthFrown: 0.2, mouthLowerDown: 0.2, jawOpen: 0.08, nostrilDilate: 0.4 },
    gaze: { avert: 0.45, yaw: 0.3, pitch: -0.04, hold: 0.55, sac: 1.4 }, head: { pitch: -0.05 }, blink: 1.6, slow: 0.85, talk: { jaw: 0.95, beat: 0.9, brow: 1.1 }, breath: { rate: 1.8, depth: 0.8 }, tremor: 0.5 },

  surprised: { mood: 'surprised', on: 0.1, off: 0.9, settle: 0.55,
    w: { browInnerUp: 0.65, browOuterUpL: 0.8, browOuterUpR: 0.74, eyeWide: 0.7, jawOpen: 0.2, mouthFunnel: 0.18, mouthLowerDown: 0.1 },
    gaze: { avert: 0.05, hold: 1.6, sac: 0.6 }, head: { pitch: 0.05 }, blink: 0.7, talk: { jaw: 1.1, beat: 1.1, brow: 1.2 }, breath: { rate: 1.2 } },

  awe: { mood: 'awe', on: 0.6, off: 1.6, settle: 0.9,
    w: { browInnerUp: 0.55, browOuterUpL: 0.42, browOuterUpR: 0.38, eyeWide: 0.4, jawOpen: 0.12, mouthSmileL: 0.16, mouthSmileR: 0.13, mouthFunnel: 0.08 },
    gaze: { avert: 0.2, pitch: 0.15, bias: 0.06, hold: 1.8, sac: 0.8 }, head: { pitch: 0.08 }, blink: 0.6, slow: 1.15, talk: { jaw: 0.9, beat: 0.6, brow: 0.9 }, breath: { rate: 0.8, depth: 1.2 } },

  sad: { mood: 'sad', on: 0.7, off: 1.8, settle: 0.95,
    w: { browInnerUp: 0.75, browDownL: 0.2, browDownR: 0.16, mouthFrownL: 0.5, mouthFrownR: 0.45, mouthShrugLower: 0.35, eyeBlink: 0.16, eyeSquint: 0.1, mouthPress: 0.1 },
    gaze: { avert: 0.55, yaw: 0.18, pitch: -0.22, bias: -0.06, hold: 1.5, sac: 0.7 }, head: { pitch: -0.1, roll: 0.03 }, blink: 0.9, slow: 1.3, talk: { jaw: 0.8, lips: 0.85, beat: 0.6, brow: 0.6 }, breath: { rate: 0.8, depth: 1.15 } },

  grief: { mood: 'grief', on: 0.5, off: 2.2, settle: 0.95,
    w: { browInnerUp: 0.95, browDownL: 0.45, browDownR: 0.4, mouthFrownL: 0.7, mouthFrownR: 0.64, mouthShrugLower: 0.5, mouthShrugUpper: 0.2, eyeBlink: 0.25, eyeSquint: 0.45, cheekSquint: 0.4, mouthStretch: 0.35, mouthLowerDown: 0.15, noseSneer: 0.15, jawOpen: 0.05 },
    gaze: { avert: 0.6, yaw: 0.2, pitch: -0.25, bias: -0.08, hold: 1.3 }, head: { pitch: -0.14, roll: 0.04 }, blink: 1.4, slow: 1.35, talk: { jaw: 0.85, beat: 0.8, brow: 0.8 }, breath: { rate: 1.3, depth: 1.2 }, tremor: 1 },

  pain: { mood: 'pain', on: 0.1, off: 1.0, settle: 0.75,
    w: { browDownL: 0.7, browDownR: 0.6, browInnerUp: 0.45, eyeSquintL: 0.8, eyeSquintR: 0.7, eyeBlinkL: 0.35, eyeBlinkR: 0.28, cheekSquint: 0.55, noseSneerL: 0.45, noseSneerR: 0.35, mouthStretch: 0.5, mouthUpperUp: 0.4, mouthLowerDown: 0.4, jawOpen: 0.05 },
    gaze: { avert: 0.5, pitch: -0.18, hold: 0.8 }, head: { pitch: -0.08, roll: 0.07 }, blink: 1.3, slow: 1.3, talk: { jaw: 0.7, lips: 1.1, beat: 1, brow: -0.6 }, breath: { rate: 1.6 }, tremor: 0.6 },

  tired: { mood: 'tired', on: 0.9, off: 1.6, settle: 1,
    w: { eyeBlinkL: 0.32, eyeBlinkR: 0.3, browInnerUp: 0.2, browDown: 0.1, mouthFrown: 0.2, jawOpen: 0.03, eyeSquint: 0.1 },
    gaze: { avert: 0.45, pitch: -0.18, bias: -0.05, hold: 1.7, sac: 0.7 }, head: { pitch: -0.09, roll: 0.05 }, blink: 1.1, slow: 1.7, talk: { jaw: 0.75, lips: 0.8, beat: 0.5, brow: 0.5 }, breath: { rate: 0.8, depth: 1.2 } },

  disgust: { mood: 'disgust', on: 0.25, off: 1.1, settle: 0.8,
    w: { noseSneerL: 0.75, noseSneerR: 0.6, mouthUpperUpL: 0.5, mouthUpperUpR: 0.35, browDown: 0.5, eyeSquintL: 0.45, eyeSquintR: 0.38, cheekSquint: 0.4, mouthFrown: 0.35, mouthShrugLower: 0.3, mouthShrugUpper: 0.2 },
    gaze: { avert: 0.45, yaw: 0.3, pitch: -0.08 }, head: { pitch: 0.04, yaw: -0.1, roll: -0.03 }, blink: 1, talk: { jaw: 0.85, beat: 0.9, brow: -0.7 } },

  determined: { mood: 'determined', on: 0.35, off: 1.1, settle: 0.95,
    w: { browDownL: 0.45, browDownR: 0.4, eyeSquint: 0.3, mouthPress: 0.4, mouthShrugLower: 0.2, jawForward: 0.15, mouthStretch: 0.1, nostrilDilate: 0.25 },
    gaze: { avert: 0.08, hold: 1.6, sac: 0.6 }, head: { pitch: -0.04 }, blink: 0.7, talk: { jaw: 1.05, lips: 1.1, beat: 1.25, brow: -0.6 }, breath: { depth: 1.15 } },

  urgent: { mood: 'urgent', on: 0.15, off: 0.9, settle: 0.9,
    w: { browInnerUp: 0.4, browDownL: 0.4, browDownR: 0.35, eyeWide: 0.4, mouthStretch: 0.2, jawOpen: 0.05, nostrilDilate: 0.3 },
    gaze: { avert: 0.2, hold: 0.7, sac: 1.1 }, head: { pitch: -0.03 }, blink: 1.2, slow: 0.9, talk: { jaw: 1.1, beat: 1.5, brow: 1.2 }, breath: { rate: 1.5 } },

  thinking: { mood: 'thinking', on: 0.5, off: 1.0, settle: 0.9,
    w: { browDownL: 0.4, browOuterUpR: 0.35, browInnerUp: 0.1, eyeSquintL: 0.3, eyeSquintR: 0.15, mouthLeft: 0.2, mouthPressL: 0.3, mouthPressR: 0.2, mouthPucker: 0.12, mouthRollLower: 0.15 },
    gaze: { avert: 0.75, yaw: 0.28, pitch: 0.16, hold: 1.5 }, head: { roll: 0.06, pitch: 0.03, yaw: 0.05 }, blink: 0.85, talk: { jaw: 0.9, beat: 0.7, brow: 0.8 } },

  // ---- finer expressions, each reported to anim as its nearest core mood
  tender: { mood: 'warm', on: 0.7, off: 1.6, settle: 0.9,
    w: { mouthSmileL: 0.3, mouthSmileR: 0.27, cheekSquint: 0.2, browInnerUp: 0.35, eyeBlink: 0.1, eyeSquint: 0.12 },
    gaze: { avert: 0.2, pitch: -0.1, hold: 1.5, sac: 0.7 }, head: { roll: 0.07, pitch: -0.04 }, blink: 0.9, slow: 1.3, talk: { jaw: 0.85, beat: 0.6, brow: 0.8 }, breath: { rate: 0.85 } },

  relieved: { mood: 'warm', on: 0.4, off: 1.5, settle: 0.7,
    w: { mouthSmile: 0.32, browInnerUp: 0.45, browOuterUp: 0.15, eyeBlink: 0.18, cheekSquint: 0.2, jawOpen: 0.05 },
    gaze: { avert: 0.3, pitch: -0.12, hold: 1.3 }, head: { pitch: 0.03, roll: 0.04 }, blink: 0.9, slow: 1.5, talk: { beat: 0.7 }, breath: { rate: 0.8, depth: 1.4 } },

  proud: { mood: 'determined', on: 0.45, off: 1.3, settle: 0.9,
    w: { mouthSmileL: 0.3, mouthSmileR: 0.26, mouthPress: 0.2, mouthShrugLower: 0.2, browOuterUp: 0.2, eyeBlink: 0.08, cheekSquint: 0.18 },
    gaze: { avert: 0.12, hold: 1.5, bias: 0.02 }, head: { pitch: 0.1 }, blink: 0.8, talk: { jaw: 1.1, beat: 1.2 }, breath: { depth: 1.3 } },

  wry: { mood: 'amused', on: 0.4, off: 1.0, settle: 0.85,
    w: { mouthSmileL: 0.36, mouthSmileR: 0.08, mouthDimpleL: 0.35, mouthPressR: 0.2, browOuterUpL: 0.4, eyeBlink: 0.1, eyeSquintL: 0.18, mouthShrugLower: 0.15 },
    gaze: { avert: 0.3, yaw: 0.25, pitch: 0.08 }, head: { roll: 0.05, yaw: 0.04 }, blink: 0.9, talk: { jaw: 0.9, beat: 0.8, brow: 1.1 } },

  skeptical: { mood: 'thinking', on: 0.35, off: 1.0, settle: 0.9,
    w: { browOuterUpR: 0.6, browDownL: 0.45, eyeSquintL: 0.4, eyeWideR: 0.15, mouthFrownL: 0.25, mouthPress: 0.25, mouthRight: 0.15, mouthShrugLower: 0.25 },
    gaze: { avert: 0.15, hold: 1.4 }, head: { roll: -0.06, yaw: 0.07, pitch: -0.03 }, blink: 0.8, talk: { jaw: 0.9, brow: 1 } },

  curious: { mood: 'thinking', on: 0.35, off: 1.0, settle: 0.85,
    w: { browOuterUpL: 0.45, browOuterUpR: 0.3, browInnerUp: 0.25, eyeWide: 0.2, mouthSmileL: 0.12, jawOpen: 0.03 },
    gaze: { avert: 0.15, hold: 1.1, sac: 1.2 }, head: { roll: 0.08, pitch: -0.02 }, blink: 0.9, talk: { brow: 1.3 } },

  confused: { mood: 'thinking', on: 0.35, off: 1.1, settle: 0.9,
    w: { browInnerUp: 0.4, browDownL: 0.5, browDownR: 0.2, browOuterUpR: 0.3, eyeSquintL: 0.35, mouthFrown: 0.2, mouthLeft: 0.15, jawOpen: 0.05, mouthStretchR: 0.15 },
    gaze: { avert: 0.45, yaw: 0.25, pitch: 0.1, hold: 0.8, sac: 1.3 }, head: { roll: 0.1, pitch: 0.02 }, blink: 1.3, talk: { jaw: 0.9, brow: 1.1 } },

  shy: { mood: 'warm', on: 0.5, off: 1.3, settle: 0.9,
    w: { mouthSmileL: 0.25, mouthSmileR: 0.2, mouthPress: 0.3, browInnerUp: 0.3, eyeBlink: 0.12, cheekSquint: 0.15, mouthRollLower: 0.15 },
    gaze: { avert: 0.7, yaw: 0.22, pitch: -0.2, bias: -0.05, hold: 0.8 }, head: { pitch: -0.1, roll: 0.05, yaw: 0.06 }, blink: 1.3, talk: { jaw: 0.8, lips: 0.85, beat: 0.6 } },

  worried: { mood: 'afraid', on: 0.4, off: 1.4, settle: 0.95,
    w: { browInnerUp: 0.6, browDown: 0.25, mouthFrownL: 0.28, mouthFrownR: 0.24, mouthPress: 0.25, mouthStretch: 0.15, eyeWide: 0.15, mouthShrugLower: 0.15 },
    gaze: { avert: 0.45, yaw: 0.25, pitch: -0.12, hold: 0.8, sac: 1.2 }, head: { pitch: -0.05, roll: 0.03 }, blink: 1.3, talk: { jaw: 0.9, brow: 1 }, breath: { rate: 1.25 } },

  pleading: { mood: 'sad', on: 0.3, off: 1.3, settle: 0.9,
    w: { browInnerUp: 0.9, browDown: 0.2, browOuterUp: 0.15, eyeWide: 0.3, mouthFrown: 0.4, mouthShrugLower: 0.3, mouthStretch: 0.2 },
    gaze: { avert: 0.08, hold: 1.4, sac: 1.1 }, head: { pitch: -0.06, roll: 0.06 }, blink: 1.2, talk: { beat: 1.2, brow: 1.2 }, breath: { rate: 1.3 }, tremor: 0.3 },

  dread: { mood: 'afraid', on: 0.8, off: 1.8, settle: 1,
    w: { browInnerUp: 0.5, browDown: 0.3, eyeWide: 0.35, mouthFrown: 0.25, mouthStretch: 0.2, jawOpen: 0.04 },
    gaze: { avert: 0.3, pitch: -0.1, hold: 1.6, sac: 0.8 }, head: { pitch: -0.05 }, blink: 0.7, talk: { jaw: 0.8, beat: 0.6, brow: 0.7 }, breath: { rate: 1.1, depth: 0.8 } },

  tense: { mood: 'urgent', on: 0.3, off: 1.2, settle: 1,
    w: { browDown: 0.35, browInnerUp: 0.2, eyeSquint: 0.2, eyeWide: 0.15, mouthPress: 0.4, mouthStretch: 0.2, nostrilDilate: 0.3 },
    gaze: { avert: 0.35, yaw: 0.3, hold: 0.8, sac: 1.2 }, head: { pitch: -0.04 }, blink: 1.1, talk: { jaw: 0.85, beat: 1, brow: -0.4 }, breath: { rate: 1.35, depth: 0.8 } },

  solemn: { mood: 'stern', on: 0.7, off: 1.6, settle: 1,
    w: { browDown: 0.22, browInnerUp: 0.22, mouthFrown: 0.22, mouthPress: 0.2, eyeBlink: 0.08, mouthShrugLower: 0.12 },
    gaze: { avert: 0.2, pitch: -0.12, hold: 1.7, sac: 0.6 }, head: { pitch: -0.04 }, blink: 0.75, slow: 1.25, talk: { jaw: 0.95, beat: 0.8, brow: 0.5 }, breath: { rate: 0.85 } },

  contempt: { mood: 'disgust', on: 0.35, off: 1.2, settle: 0.9,
    w: { mouthSmileL: 0.3, mouthDimpleL: 0.5, noseSneerL: 0.3, mouthUpperUpL: 0.25, mouthFrownR: 0.2, browDownL: 0.25, browOuterUpR: 0.2, eyeBlink: 0.14, eyeSquintL: 0.25 },
    gaze: { avert: 0.35, yaw: 0.3, pitch: 0.1, hold: 1.2 }, head: { pitch: 0.09, yaw: -0.08, roll: -0.03 }, blink: 0.8, slow: 1.2, talk: { jaw: 0.85, brow: 0.8 } },

  rage: { mood: 'angry', on: 0.12, off: 1.4, settle: 0.9,
    w: { browDown: 1, eyeWide: 0.45, eyeSquint: 0.35, noseSneerL: 0.65, noseSneerR: 0.58, mouthUpperUp: 0.55, mouthLowerDown: 0.5, mouthStretch: 0.35, cheekSquint: 0.35, jawOpen: 0.22, jawForward: 0.2, nostrilDilate: 0.9 },
    gaze: { avert: 0.04, hold: 1.5, sac: 0.7 }, head: { pitch: -0.1 }, blink: 0.8, talk: { jaw: 1.35, lips: 1.25, beat: 1.7, brow: -1.2 }, breath: { rate: 1.7, depth: 1.4 }, tremor: 0.4 },

  shocked: { mood: 'surprised', on: 0.1, off: 1.3, settle: 0.7,
    w: { browInnerUp: 0.85, browOuterUp: 0.5, browDown: 0.15, eyeWide: 0.85, jawOpen: 0.22, mouthStretch: 0.35, mouthFrown: 0.2, mouthLowerDown: 0.15 },
    gaze: { avert: 0.05, hold: 1.8, sac: 0.6 }, head: { pitch: 0.04 }, blink: 0.6, talk: { jaw: 1.05, brow: 1.1 }, breath: { rate: 1.5 }, tremor: 0.3 },

  // ---- states a game sets directly
  focus: { mood: 'determined', on: 0.3, off: 0.8, settle: 1,
    w: { browDown: 0.4, eyeSquint: 0.35, mouthPress: 0.3 }, gaze: { avert: 0.05, hold: 1.6, sac: 0.6 }, head: { pitch: -0.04 }, blink: 0.6, talk: { brow: -0.5 } },
  effort: { mood: 'pain', on: 0.12, off: 0.6, settle: 0.9,
    w: { browDown: 0.75, eyeSquint: 0.6, cheekSquint: 0.5, noseSneer: 0.4, mouthUpperUp: 0.5, mouthLowerDown: 0.45, mouthStretch: 0.45, jawOpen: 0.05, nostrilDilate: 0.6 },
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
  shy: 'warm', worried: 'worried', pleading: 'worried', dread: 'dread', tense: 'tense', solemn: 'solemn', contempt: 'stern', rage: 'afraid', shocked: 'shocked',
};
