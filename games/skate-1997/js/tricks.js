// Trick catalogue. Ids on the wire are indices into TRICKS.
export const TRICKS = [
  { id: 'ollie', name: 'Ollie', kind: 'air', pts: 50 },
  { id: 'kickflip', name: 'Kickflip', kind: 'flip', pts: 150, dur: 1 },
  { id: 'heelflip', name: 'Heelflip', kind: 'flip', pts: 150, dur: 1 },
  { id: 'shoveit', name: 'Pop Shove-It', kind: 'flip', pts: 120, dur: 0.9 },
  { id: 'varial', name: 'Varial Flip', kind: 'flip', pts: 220, dur: 1.1 },
  { id: 'treflip', name: '360 Flip', kind: 'flip', pts: 350, dur: 1.3 },
  { id: 'hardflip', name: 'Hardflip', kind: 'flip', pts: 320, dur: 1.25 },
  { id: 'impossible', name: 'Impossible', kind: 'flip', pts: 300, dur: 1.25 },
  { id: 'laser', name: 'Laser Flip', kind: 'flip', pts: 450, dur: 1.4 },
  { id: 'doubleflip', name: 'Double Kickflip', kind: 'flip', pts: 400, dur: 1.4 },
  { id: 'indy', name: 'Indy', kind: 'grab', pts: 150 },
  { id: 'melon', name: 'Melon', kind: 'grab', pts: 150 },
  { id: 'nosegrab', name: 'Nosegrab', kind: 'grab', pts: 180 },
  { id: 'tailgrab', name: 'Tailgrab', kind: 'grab', pts: 180 },
  { id: 'method', name: 'Method', kind: 'grab', pts: 300 },
  { id: 'stalefish', name: 'Stalefish', kind: 'grab', pts: 280 },
  { id: 'judo', name: 'Judo Air', kind: 'grab', pts: 350 },
  { id: 'fifty', name: '50-50', kind: 'grind', pts: 100 },
  { id: 'boardslide', name: 'Boardslide', kind: 'grind', pts: 150 },
  { id: 'nosegrind', name: 'Nosegrind', kind: 'grind', pts: 160 },
  { id: 'five0', name: '5-0', kind: 'grind', pts: 160 },
  { id: 'smith', name: 'Smith Grind', kind: 'grind', pts: 220 },
  { id: 'manual', name: 'Manual', kind: 'manual', pts: 100 },
  { id: 'nosemanual', name: 'Nose Manual', kind: 'manual', pts: 120 },
  { id: 'skitch', name: 'Skitching', kind: 'skitch', pts: 150 },
  { id: 'spin', name: 'Spin', kind: 'bonus', pts: 100 },
  { id: 'gap', name: 'Gap', kind: 'bonus', pts: 500 },
  { id: 'nearmiss', name: 'Near Miss', kind: 'bonus', pts: 100 },
  { id: 'carhop', name: 'Car Hop', kind: 'bonus', pts: 400 },
  { id: 'pose', name: 'The Pose', kind: 'bonus', pts: 500 },
  { id: 'smash', name: 'Smash', kind: 'bonus', pts: 100 },
  { id: 'bigair', name: 'Big Air', kind: 'bonus', pts: 250 },
  { id: 'perfect', name: 'Clean Landing', kind: 'bonus', pts: 100 },
  { id: 'sync', name: 'Crew Sync', kind: 'bonus', pts: 300 },
  { id: 'drop', name: 'Big Drop', kind: 'bonus', pts: 250 },
];
export const TRICK = Object.fromEntries(TRICKS.map((t, i) => [t.id, Object.assign(t, { i })]));

// dir: x -1 left .. 1 right, y -1 back .. 1 forward
export function pickFlip(x, y, n, big) {
  const ax = Math.abs(x), ay = Math.abs(y);
  // Forward is held most of the time, so it counts as neutral.
  if (big && n % 3 === 2) return ax > 0.4 ? (x < 0 ? 'laser' : 'doubleflip') : 'treflip';
  if (ax < 0.4 && y > -0.4) return ['kickflip', 'heelflip', 'shoveit', 'varial', 'kickflip', 'impossible'][n % 6];
  if (ay >= ax) return n % 2 ? 'hardflip' : (big ? 'treflip' : 'shoveit');
  return x < 0 ? (n % 3 === 2 ? 'varial' : 'kickflip') : (n % 3 === 2 ? 'doubleflip' : 'heelflip');
}
export function pickGrab(x, y, n, big) {
  const ax = Math.abs(x), ay = Math.abs(y);
  if (ax < 0.4 && y > -0.4) return (big ? ['method', 'judo', 'nosegrab', 'stalefish'] : ['indy', 'melon', 'nosegrab', 'stalefish'])[n % 4];
  if (ay >= ax) return 'tailgrab';
  return x < 0 ? (big ? 'method' : 'melon') : (big ? 'judo' : 'indy');
}
export function pickGrind(x, y, angle, n = 0) {
  if (angle > 0.75) return 'boardslide';
  if (y < -0.4) return 'five0';
  if (Math.abs(x) > 0.5) return x < 0 ? 'smith' : 'boardslide';
  return n % 3 === 2 ? 'nosegrind' : 'fifty';
}
