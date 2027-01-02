// Movements added beyond those in cues.js. The owner of animation keeps this list.
const L = s => s.trim().split(/\s+/).filter(Boolean);
export const MORE = {
  anims: L(``),   // held poses and loops
  once: L(``),    // one-shots
  gaits: L(``),
};
