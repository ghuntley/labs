// Adjustments to the shared automatic dressing (`env.dress`, see dress/README.md). Its own table picks a
// theme for each set; these keep scripted spots clear and leave out things that don't belong.

const all = box => ({ box, what: 'all' });

export const DRESSING = {
  // The street moves past the car.
  'btr-drive': false,
  'btr-alley': {
    keepOut: [
      [8.6, -0.5, -4.3, 11.2, 2, -2.4],            // the bin Cypher drops his phone into
      all([-1.8, 1, -5.8, -0.2, 3.5, -3.8]),       // the service door
    ],
  },
  'btr-tenement': {
    keepOut: [
      all([-1.3, -0.5, -2, 1.3, 2.8, 1.0]),        // lift cars
      all([-1.3, 11.5, -2, 1.3, 14.8, 1.0]),
      all([-1.8, 11.5, 29.9, 0.8, 14.8, 33.2]),    // the Oracle's door and what lies behind it
    ],
  },
  'btr-oracle': {
    // Tables and counters are already laid, and a second vase would confuse the one that breaks.
    layers: { top: false }, avoid: ['umbrella_stand', 'vase', 'laundry_basket'],
    keepOut: [
      [-4.1, -0.5, 0.9, -1.6, 2.5, 3.1],           // the spoon boy's corner
      [1.0, -0.5, 0.6, 2.8, 2, 2.2],               // the floating blocks
      [1.0, -0.5, -7.8, 3.6, 2, -4.8],             // the Oracle's chair, the vase stand and Neo's mark
      all([2.1, 2.1, -5.0, 3.5, 2.7, -4.6]),       // the sign over the door
      all([-1.6, 1.2, -3.1, 1.6, 2.3, -2.7]),      // the relief and its sconces
    ],
  },
  'btr-stairs': {
    avoid: ['extinguisher', 'fire_ext'],
    keepOut: [
      [-2.7, 1.8, -8.4, 2.7, 5.5, -5.7],           // the cat's room is dressed by hand
      [-0.9, 1.8, -5.7, 0.9, 3.5, -4.0],           // and the view into it stays open
    ],
  },
  'btr-eighth': {
    keepOut: [
      all([-9.9, -0.5, 6.4, -8.8, 3.7, 9.6]),      // the bricked window behind the drape
      all([-14.3, -0.5, -12.8, -13.2, 1.8, -11.2]), // the way into the wall
      [-8.2, -0.5, -14.2, -6.2, 1, -12.2],         // discarded coats
    ],
  },
  'btr-walls': {
    avoid: ['suitcase', 'extinguisher', 'fire_ext'],
    // Nodes that the script hides, shows or moves.
    dynamic: ['cutaway', 'section', 'breach', 'lathmid', 'fg_pipes', 'fg_wall'],
    keepOut: [
      [-1.1, 4.6, -2.4, 0.7, 27.2, 2.4],           // climbers fill the shaft
      all([0.5, 13.9, -2.1, 1.1, 17.7, 2.1]),      // the plaster that breaks
      all([-7.4, -0.5, 4.6, -5.6, 1, 6.4]),        // the drain grate
    ],
  },
  'btr-streets': {
    keepOut: [
      all([0.8, -1, 0.5, 3.2, 1, 2.5]),            // the manhole
      [3.2, -1, 0.8, 4.8, 1, 2.4],                 // and the low camera in front of it
    ],
  },
  'btr-tvshop': {
    // Shelves and the pyramid are packed with sets already.
    layers: { top: false }, avoid: ['pc_tower', 'floppies', 'mug'],
    keepOut: [[-1.9, -0.5, 3.6, 1.9, 1.5, 5.1]],   // the counter with the phone
  },
};
