// Fixed strips from real scenes (see reel.mjs). `ref` is the film second each is compared with.
// Entries without `on` look through the game's own camera.
export default [
  // seated in the alley
  { name: 'walter-rant', ref: 490, ch: 'tied', s: 1, line: "You're missing the larger picture", on: 'walter', yaw: 0.45, dist: 2.2, size: 1.6, y: 0.85 },
  { name: 'walter-jab', ref: 500, ch: 'tied', s: 1, line: "Here's where it's headed", on: 'walter', yaw: 0.45, dist: 2.2, size: 1.6, y: 0.85 },
  { name: 'dude-slump', ref: 1640, ch: 'tied', s: 1, line: 'That was a cherished rug', from: 1.5, on: 'me', yaw: -0.6, dist: 1.8, up: 0.4, size: 1.6, y: 0.8 },
  { name: 'dude-easy', ref: 1660, ch: 'quintana', s: 1, line: "Anyway, it's easy cash", from: 0.6, on: 'me', yaw: -0.6, dist: 2.2, size: 1.6, y: 0.8 },
  { name: 'donny-lean', ref: 520, ch: 'quintana', s: 1, line: 'Is Walter okay?', on: 'donny', yaw: -0.3, dist: 2, up: 0.5, size: 1.6, y: 0.8, gap: 0.3 },
  { name: 'rant-game', ref: 490, ch: 'tied', s: 1, line: "You're missing the larger picture" },
  { name: 'lecture-game', ref: 500, ch: 'tied', s: 1, line: 'Exactly. So you' },
  { name: 'dude-game', ref: 1660, ch: 'quintana', s: 1, line: "Anyway, it's easy cash", from: 0.6 },
  { name: 'wide-game', ref: 520, ch: 'tied', s: 1, line: "Yeah, Walter. Where's it headed?" },
  { name: 'pair-game', ref: 1640, ch: 'quintana', s: 1, line: 'These pampered millionaires' },
  // tables, counters, other seats
  { name: 'bar-game', ref: 3478, shot: 'bar' },
  { name: 'diner-side', ref: 3175, shot: 'diner', on: ['me', 'walter'], yaw: 0.6, size: 1.3, y: 0.95 },
  { name: 'score-side', ref: 6003, shot: 'scoring', on: ['me', 'walter'], yaw: 0.6, size: 1.6, y: 0.85 },
  { name: 'armchair-side', ref: 2470, shot: 'armchair', on: 'me', yaw: 0.7, dist: 2.2, size: 1.6 },
  { name: 'sofa-side', ref: 4230, shot: 'goodcop', on: ['me', 'walter'], yaw: -0.4, size: 1.6 },
  { name: 'car-game', ref: 1990, shot: 'walter-car' },
];
