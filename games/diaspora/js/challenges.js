// What each challenge in the script asks of the player.
// Flight: path shape, speed, gates, obstacles (rock, bar, wall), slices of a hidden dimension, sideways push.
// Tune: rounds of alignment. drift moves the target; axes 3 adds a hidden dimension.
export const ENGINE = { flight: 'fly', tune: 'tune', orbit: 'orbit', bridge: 'bridge', tiles: 'tiles' };

export const CHALLENGES = {
  // ---------------------------------------------------------------- flight
  pursuit: { path: 'drift', speed: 55, gates: 10, slices: 2, from: 0.45, color: '#9cc4ff', noun: 'waymarks', tip: 'Follow the waymarks the Transmuters left behind.' },
  road: { path: 'drift', speed: 50, gates: 8, slices: 2, from: 0.2, color: '#9cc4ff', noun: 'waymarks', gentle: true },
  seed: { path: 'low', speed: 40, gates: 10, obs: 'rock', dens: 0.7, color: '#ffc060', noun: 'fields', hit: 'The grey peaks turned you back', tip: 'Keep to the ochre islands and steer clear of the grey peaks.' },
  womb: { path: 'wave', speed: 42, gates: 10, obs: 'bar', dens: 0.5, color: '#ff90c0', noun: 'waves', hit: 'The waves fell out of step', tip: 'Each ring lays down another wave.' },
  asteroid: { path: 'drift', speed: 50, gates: 10, obs: 'rock', dens: 0.8, color: '#ffd890', noun: 'points traced', hit: 'Debris knocked you off course', tip: 'Trace the path of the falling mountain.' },
  mines: { path: 'tunnel', speed: 42, gates: 11, obs: 'rock', dens: 0.8, color: '#50b0ff', noun: 'lemmas', hit: 'You lost the thread of the proof', tip: 'Follow the azure guide light between the crystals.' },
  art: { path: 'drift', speed: 40, gates: 11, push: 1, color: '#ffb0d0', noun: 'moments held', tip: 'The artwork pushes back. Steer against it.' },
  mindweb: { path: 'coaster', speed: 48, gates: 10, obs: 'bar', dens: 0.6, color: '#c090ff', noun: 'measures', hit: 'The measure slipped away', tip: 'Ride the curve around the living network.' },
  leave: { path: 'climb', speed: 45, gates: 8, color: '#a0b8ff', noun: 'stars', gentle: true, tip: 'Leave Konishi behind.' },
  splice: { path: 'straight', speed: 55, gates: 12, obs: 'bar', dens: 0.6, tight: 0.8, color: '#60e0ff', noun: 'splices', hit: 'Too many electrons flew wide', tip: 'Meet each oncoming electron head on.' },
  forge: { path: 'straight', speed: 70, gates: 12, obs: 'bar', dens: 0.9, color: '#ffb050', noun: 'crystals', hit: 'The beam scattered', tip: 'Race down the length of the Forge.' },
  canyon: { path: 'fall', speed: 45, gates: 9, color: '#80ffa0', noun: 'veils of mist', gentle: true, tip: 'Let go and fall.' },
  macro: { path: 'drift', speed: 50, gates: 11, slices: 2, from: 0.1, obs: 'wall', dens: 0.8, color: '#d0a0ff', noun: 'universes', hit: 'The wormhole collapsed around you', tip: 'Shift along the hidden dimension to pass each barrier.' },
  launch: { path: 'climb', speed: 60, gates: 10, color: '#a0d0ff', noun: 'beacons', gentle: true, tip: 'A thousand ships, a thousand stars.' },
  descent: { path: 'fall', speed: 50, gates: 10, obs: 'rock', dens: 0.5, color: '#70e0ff', noun: 'depths', hit: 'The probe broke apart', tip: 'Dive with the probes into the sea.' },
  tiles: { path: 'low', speed: 45, gates: 9, obs: 'bar', dens: 0.5, color: '#60ffc0', noun: 'rows', hit: 'You lost the growing edge', tip: 'Skim the growing edge of the carpet.' },
  swift: { path: 'low', speed: 55, gates: 11, obs: 'rock', dens: 0.9, color: '#ffd070', noun: 'oases', hit: 'The probe struck rock', tip: 'Skim low over the desert and survey each oasis.' },
  stair: { path: 'helix', speed: 45, gates: 11, obs: 'bar', dens: 0.7, color: '#ffc070', noun: 'turns', hit: 'The chain slipped from your grasp', tip: 'Descend the spiral inside the neutron.' },
  gate: { path: 'straight', speed: 60, gates: 7, slices: 2, from: 0, obs: 'wall', dens: 0.7, color: '#b0c0ff', noun: 'thresholds', hit: 'The gate turned you back', tip: 'Shift through the thresholds between universes.' },
  core: { path: 'drift', speed: 48, gates: 10, push: 0.8, obs: 'rock', dens: 0.5, color: '#ff9060', noun: 'moments', hit: 'The newborn space swept you away', tip: 'Hold your course as new space unfolds.' },
  gate2: { path: 'straight', speed: 62, gates: 8, slices: 2, from: 0, obs: 'wall', dens: 0.8, color: '#c0a0ff', noun: 'thresholds', hit: 'The gate turned you back', tip: 'Dive through the black gate.' },
  ruins: { path: 'low', speed: 50, gates: 10, obs: 'rock', dens: 0.8, color: '#ffc890', noun: 'spans', hit: 'You struck the ancient stone', tip: 'Fly the length of the causeways.' },
  ascent: { path: 'climb', speed: 70, gates: 16, slices: 2, from: 0.1, obs: 'wall', dens: 0.9, color: '#d8e0ff', noun: 'universes', hit: 'The chain of links broke', tip: 'Shift to pass each barrier between universes.' },
  mines2: { path: 'tunnel', speed: 42, gates: 10, color: '#50b0ff', noun: 'lemmas', gentle: true, tip: 'Home again, among the proofs.' },

  // ---------------------------------------------------------------- tuning
  torus: { rounds: 3, axes: 2, color: '#60e090', label: 'Turn', names: ['Turn the rings', 'Tilt into the fourth dimension'], tip: 'Turn the rings until every line runs straight.' },
  sphere: { rounds: 3, axes: 2, color: '#ffc060', label: 'Balance', names: ['Open the angles', 'Spread the net'], tip: 'Bring the angles of the net into balance.' },
  terago: { rounds: 3, axes: 2, color: '#ff8060', label: 'Fit', names: ['Period', 'Decay'], drift: 0.04, tip: 'Fit your curve to the falling signal.' },
  sky: { rounds: 3, axes: 2, color: '#a0b8ff', label: 'Gather', names: ['Draw in', 'Fold'], gentle: true, tip: 'Gather the sky into a single sphere.' },
  fiber: { rounds: 3, axes: 3, color: '#ffb060', label: 'Guide', names: ['Offset', 'Twist'], tip: 'Give each path its own place so none collide.' },
  spectrum: { rounds: 3, axes: 2, color: '#ff9070', label: 'Match', names: ['Shift', 'Stretch'], tip: 'Slide the lines until they match.' },
  phase: { rounds: 4, axes: 2, color: '#80c0ff', label: 'Read', names: ['Rotation', 'Phase'], tip: 'Rotate the neutron until its halves agree.' },
  starmap: { rounds: 3, axes: 2, color: '#e0e0e0', label: 'Fix', names: ['Time', 'Bearing'], tip: 'Wind the map forward until the flashes line up.' },
  fold: { rounds: 3, axes: 3, color: '#f0a0ff', label: 'Strike', names: ['Fold', 'Bend'], tip: 'Fold the wormhole into shape, then strike it.' },
  sweep: { rounds: 3, axes: 3, color: '#ff7050', label: 'Focus', names: ['Across', 'Up'], tip: 'Sweep your narrow view. Shift to search the hidden plane.' },
  spin: { rounds: 3, axes: 3, color: '#80e0ff', label: 'Turn', names: ['Spin', 'Tilt'], drift: 0.05, tip: 'Follow the spin as it turns out of sight.' },
  sculpture: { rounds: 4, axes: 3, color: '#d0dcff', label: 'Join', names: ['Turn', 'Stack'], gentle: true, tip: 'Bring every moment together into one figure.' },

  // ---------------------------------------------------------------- orbits
  binary: { mode: 'decay', power: 2, color: '#80b0ff', hit: 'The orbit tore you away', tip: 'Stay inside the band as the dead stars spiral in.' },
  well3: { mode: 'launch', power: 2, rounds: 2, color: '#80e0a0', tip: 'Aim and choose a speed, then launch.' },
  well5: { mode: 'doomed', power: 4, rounds: 3, color: '#ff9070', tip: 'Try to find an orbit that holds.' },
  well5b: { mode: 'hold', power: 4, color: '#ff7050', hit: 'Poincaré’s gravity threw you off', tip: 'Thrust inward and outward to hold the orbit.' },

  // ---------------------------------------------------------------- bridges
  chain: { rounds: 3, color: '#ffd070', noun: 'Message', tip: 'Hop between minds that understand each other. Pass through every marked mind.' },
  insight: { rounds: 3, color: '#ffb080', noun: 'Thought', fade: true, words: ['Isotope', 'Enduring', 'Obvious', 'Neutron'], tip: 'Link the symbols before the thought fades.' },
  clones: { rounds: 3, color: '#80ffb0', noun: 'Link', shift: true, tip: 'Each mind understands only its neighbours. Shift to reach the far side.' },

  carpet: { rounds: 3, color: '#60ffc0', tip: 'Choose the tile whose edges match its neighbours.' },
};
