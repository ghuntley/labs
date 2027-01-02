// Charts for the rhythm scenes. Each note: [beats after the previous note, lane 0-3, ...midi pitches].
export const SONGS = {
  // Rachmaninoff, Prelude in C-sharp minor, Op. 3 No. 2 (1892, public domain): the bell motif and the chorale.
  prelude: {
    voice: 'piano', beatS: 0.85, labels: ['I', 'II', 'III', 'IV'],
    notes: [
      [0, 3, 45, 57, 69], [1.5, 2, 44, 56, 68], [1.5, 0, 25, 37, 49],
      [2, 1, 56, 61, 64], [1, 2, 57, 61, 66], [1, 1, 56, 61, 64], [1, 0, 54, 60, 63],
      [1.5, 1, 56, 61, 64], [1, 3, 61, 64, 69], [1, 2, 60, 63, 68], [1, 1, 57, 61, 66],
      [1.5, 2, 56, 61, 64, 68], [1, 3, 57, 63, 66, 69], [1.5, 3, 45, 57, 69], [1.5, 2, 44, 56, 68], [1.5, 0, 25, 37, 49, 56, 61, 64],
    ],
  },
  // The dredge rhythm of Heaven's Gate: each clean strike wins back a word.
  mud: {
    voice: 'drum', beatS: 0.7, labels: ['Mud', 'Ash', 'Rust', 'Sky'],
    words: ['mud', 'rain', 'hand', 'stone', 'fire', 'hunger', 'rose', 'sulphur', 'night', 'lamp', 'river', 'mother', 'beauty', 'truth', 'titan', 'sun', 'word', 'Hyperion'],
    notes: [[0, 0, 45], [1, 1, 48], [1, 0, 45], [1, 2, 52], [1.5, 1, 48], [1, 2, 52], [1, 3, 57], [1.5, 0, 45], [1, 0, 45], [0.75, 1, 48], [1, 2, 52], [1, 3, 57], [1.5, 2, 52], [0.75, 3, 57], [1, 1, 48], [0.75, 2, 52], [1, 3, 60], [1.5, 3, 57, 64, 69]],
  },
  // An original folk air in A minor for the balalaika.
  balalaika: {
    voice: 'pluck', beatS: 0.6, labels: ['E', 'E', 'A', 'D'],
    notes: [[0, 0, 69], [1, 1, 72], [1, 2, 76], [1.5, 1, 74], [1, 1, 72], [1, 0, 71], [1.5, 0, 69], [1, 1, 72], [1, 2, 76], [1, 3, 81], [1.5, 2, 79], [1, 2, 76], [1, 1, 77], [1, 1, 74], [1.5, 2, 76], [1, 1, 72], [1, 0, 71], [1, 0, 68], [1, 1, 71], [1.5, 0, 57, 64, 69]],
  },
};
