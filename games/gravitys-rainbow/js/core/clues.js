// What each end of a red thread is called.
export const CLUES = {
  london: { map: 'Your map of pins', car: 'The black car', frag: 'The unnumbered casing', memo: 'The unsigned memo' },
  visitation: { pinsA: 'Pins over Stepney', hitsA: 'Strikes in Stepney', pinsB: 'Pins over Greenwich', hitsB: 'Strikes in Greenwich', dates: 'The ledger of early dates' },
  riviera: { c1: 'A syllabus on plastics', c2: "The waiter's notes on you", c3: 'A hidden microphone', c4: 'A manifest for Nordhausen' },
  zurich: { note: 'The coded note', chalk: 'A chalk cipher on the wall', coin: 'An Argentine peso', flower: 'A pot of pampas grass' },
  berlin: { k1: "Pointsman's funding file", k2: "The cartel's ledger", k3: 'The blank manifest', k4: 'An order bearing your name', k5: 'Your old map of pins', k6: 'A plotted arc over the Heath' },
  heath: { k1: 'The Firm', k2: 'The Black Box', k3: 'The map', k4: 'The pins', k5: 'Tyrone', k6: 'Slothrop' },
};
// Songs: tempo and the rhythm under each sung line, in beats. Lanes 0..2.
export const SONGS = {
  banana: { bpm: 112, beats: 8, pat: [[0, 0], [1, 1], [2, 2], [3, 1], [4, 0], [5, 2], [6, 1]] },
  riviera: { bpm: 104, beats: 8, pat: [[0, 1], [1.5, 0], [2, 1], [3.5, 2], [4, 1], [6, 2]] },
  rocketman: { bpm: 116, beats: 8, pat: [[0, 0], [1, 0], [2, 1], [3, 2], [4, 2], [5, 1], [6, 0], [6.5, 1]] },
  byron: { bpm: 120, beats: 8, pat: [[0, 2], [1, 1], [1.5, 1], [2, 0], [4, 2], [5, 1], [5.5, 0], [6, 1]] },
  hymn: { bpm: 72, beats: 6, pat: [[0, 0], [2, 1], [3, 2], [4, 1]] },
};
