// Canonical humanoid rig and face channels, shared by cast, attire, face and anim.
// Model space: metres, +y up, the figure faces +z, its left is +x. Bind pose is a T-pose with
// identity bone rotations, so a bone's local rotation equals its rotation away from the T-pose.
// The first TRACKED bones match the rig used by Neuromancer and several other games.
// `fing` is the middle finger. Garment, hair and prop bones are appended per asset after these.
export const BONES = ["hips", "spine", "chest", "chest2", "neck", "head", "clavL", "uaL", "faL", "handL", "fingL", "fing2L", "clavR", "uaR", "faR", "handR", "fingR", "fing2R", "thL", "shL", "ftL", "toeL", "thR", "shR", "ftR", "toeR", "thumbL", "thumb2L", "thumb3L", "idxL", "idx2L", "idx3L", "ringL", "ring2L", "ring3L", "pinkyL", "pinky2L", "pinky3L", "fing3L", "twistL", "uatwistL", "thtwistL", "thumbR", "thumb2R", "thumb3R", "idxR", "idx2R", "idx3R", "ringR", "ring2R", "ring3R", "pinkyR", "pinky2R", "pinky3R", "fing3R", "twistR", "uatwistR", "thtwistR", "eyeL", "eyeR", "jaw"];
export const PARENTS = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 3, 12, 13, 14, 15, 16, 0, 18, 19, 20, 0, 22, 23, 24, 9, 26, 27, 9, 29, 30, 9, 32, 33, 9, 35, 36, 11, 8, 7, 18, 15, 42, 43, 15, 45, 46, 15, 48, 49, 15, 51, 52, 17, 14, 13, 22, 5, 5, 5];
export const TRACKED = 26;
export const BONE = Object.fromEntries(BONES.map((n, i) => [n, i]));

// Oculus visemes. 'sil' has no shape.
export const VISEMES = ["sil", "PP", "FF", "TH", "DD", "kk", "CH", "SS", "nn", "RR", "aa", "E", "I", "O", "U"];
// ARKit-style expression shapes. Assets may carry a subset; missing shapes are ignored.
export const SHAPES = ["eyeBlinkL", "eyeBlinkR", "eyeWideL", "eyeWideR", "eyeSquintL", "eyeSquintR", "eyeLookUp", "eyeLookDown", "browDownL", "browDownR", "browInnerUp", "browOuterUpL", "browOuterUpR", "cheekPuff", "cheekSquintL", "cheekSquintR", "noseSneerL", "noseSneerR", "jawOpen", "jawLeft", "jawRight", "jawForward", "mouthClose", "mouthFunnel", "mouthPucker", "mouthLeft", "mouthRight", "mouthSmileL", "mouthSmileR", "mouthFrownL", "mouthFrownR", "mouthDimpleL", "mouthDimpleR", "mouthStretchL", "mouthStretchR", "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper", "mouthPressL", "mouthPressR", "mouthLowerDownL", "mouthLowerDownR", "mouthUpperUpL", "mouthUpperUpR"];
export const MOODS = ["neutral", "warm", "joy", "amused", "smug", "sly", "cold", "stern", "angry", "afraid", "surprised", "awe", "sad", "grief", "pain", "tired", "disgust", "determined", "urgent", "thinking"];

// A pose: local quaternions xyzw per bone, and the displacement of the hips from their bind
// position divided by the bind hip height (multiply by a figure's hip height to get metres).
export function makePose(n = BONES.length) {
  const q = new Float32Array(n * 4); for (let i = 0; i < n; i++) q[i * 4 + 3] = 1;
  return { q, hips: new Float32Array(3) };
}

// Further channels cast understands. Assets may omit them.
export const EXTRA_SHAPES = ["eyeLookLeft", "eyeLookRight", "browInnerUpL", "browInnerUpR", "cheekSuck", "nostrilDilate", "lipTighten", "neckTension", "tongueOut", "tongueUp"];
// Non-geometric controls accepted in figure.face.
export const FACE_CONTROLS = ["pupil", "tears", "flush", "pallor"];

// Body regions used to hide skin under clothing.
export const REGIONS_CENTRE = ["scalp", "face", "ears", "neck", "chest", "upperBack", "belly", "lowerBack", "pelvis", "glutes"];
export const REGIONS_SIDED = ["shoulder", "upperArm", "elbow", "forearm", "wrist", "hand", "fingers", "thigh", "knee", "shin", "ankle", "foot", "toes"];
export const REGIONS = [...REGIONS_CENTRE, ...['L', 'R'].flatMap(s => REGIONS_SIDED.map(r => r + s))];
const both = (...r) => r.flatMap(x => [x + 'L', x + 'R']);
export const REGION_GROUPS = {
  head: ['scalp', 'face', 'ears'], torso: ['chest', 'upperBack', 'belly', 'lowerBack', 'pelvis', 'glutes'],
  arms: both('shoulder', 'upperArm', 'elbow', 'forearm', 'wrist'), hands: both('hand', 'fingers'),
  legs: both('thigh', 'knee', 'shin', 'ankle'), feet: both('foot', 'toes'), all: REGIONS,
};
REGION_GROUPS.upper = ['chest', 'upperBack', 'belly', 'lowerBack', ...REGION_GROUPS.arms];
REGION_GROUPS.lower = ['pelvis', 'glutes', ...REGION_GROUPS.legs];
export function expandRegions(names) {
  const out = [];
  for (const n of typeof names === 'string' ? [names] : names || []) {
    if (REGION_GROUPS[n]) out.push(...REGION_GROUPS[n]);
    else if (REGIONS_SIDED.includes(n)) out.push(n + 'L', n + 'R');
    else if (REGIONS.includes(n)) out.push(n);
  }
  return out;
}
