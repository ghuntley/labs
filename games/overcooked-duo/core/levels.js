// Kitchen layouts. One character per tile.
//   .  floor        (space) void       X  solid prop      #  counter
//   C  chopping board                  P  pot on a stove  F  pan on a stove
//   Y  fryer        V  serving hatch   R  dirty plate return
//   W  sink         D  drying rack     B  bin
//   E  counter with extinguisher       Q  counter with a clean plate
//   1 2  spawns     a-z  ingredient crates (see menu.js)
//   > < ^ _  conveyor belts (right, left, up, down)
//   } {  moving walkways (right, left)   ] [  walkways (down, up)
//   :  road         =  bridge that comes and goes      @  portal
//   *  icy floor

export const LEVELS = [
  {
    key: 'garage', name: 'Garage Startup', theme: 'garage',
    blurb: 'Two founders, one garage, zero funding.',
    tip: 'Chop, plate and serve. Three onions in a pot make soup.',
    menu: ['salad', 'salad2', 'onionSoup'],
    first: ['salad', 'salad2', 'onionSoup'],
    sec: 150, stars: [60, 260, 480], gap: 22, max: 4,
    map: [
      '#lto#CC#PPE#',
      '#..........#',
      'Q..........V',
      'Q...1......V',
      '#...#C#....R',
      '#......2...#',
      '#..........#',
      '##B##WD#Q###',
    ],
    mats: [[4.6, 1.25, 2.8, 1.1], [4.6, 5.7, 2.8, 1.1]],
  },
  {
    key: 'office', name: 'Open Plan Office', theme: 'office',
    blurb: 'A counter splits the team. Pass everything across.',
    tip: 'Set ingredients on the middle counter, or throw them over.',
    menu: ['sashimi', 'sushi', 'sushi2', 'sashimi2'],
    first: ['sashimi', 'sushi', 'sashimi2'],
    sec: 165, stars: [80, 280, 520], gap: 20, max: 4, rack: 1,
    map: [
      '#rfpC##C#PPE#',
      '#....#......#',
      'C....#......V',
      'C..1.#...2..V',
      '#....#......R',
      'n....#..##..Q',
      'c....#......Q',
      '#B####BWD####',
    ],
    mats: [[1.5, 2, 3, 4], [6.6, 1.8, 4.5, 2.6]],
  },
  {
    key: 'factory', name: 'Gigafactory Line', theme: 'factory',
    blurb: 'The production line never stops. Neither should you.',
    tip: 'Grab ingredients off the belt. Walkways speed you up, or slow you down.',
    menu: ['burger', 'burger2', 'burger3'],
    first: ['burger', 'burger2', 'burger3'],
    sec: 165, stars: [100, 300, 540], gap: 20, max: 5, rack: 1,
    map: [
      '#m#b#CC#FF#E##',
      '#............#',
      'h..1...}}}}}.#',
      'C..X>>>>>>X..V',
      'C............V',
      'l..{{{{{{.2..R',
      't............Q',
      '#B#C##F#WD#Q##',
    ],
    feeds: [{ x: 4, z: 3, every: 2.2, ings: ['meat', 'bun', 'cheese', 'lettuce', 'tomato', 'meat'] }],
  },
  {
    key: 'street', name: 'Robotaxi Crossing', theme: 'street',
    blurb: 'The pantry is across the road. The taxis have right of way.',
    tip: 'Watch for flashing headlights, then dash across or throw over the road.',
    menu: ['tomatoSoup', 'mushSoup', 'fries'],
    first: ['fries', 'tomatoSoup', 'mushSoup'],
    sec: 180, stars: [80, 280, 500], gap: 22, max: 4, rack: 1,
    map: [
      '#tus##::#PP#E#',
      '#.....::.....P',
      'C.....::.....#',
      'C..1..::..2..V',
      '#.....::.....V',
      'C.....::.....R',
      '#.....::.....Q',
      '#B####::BYWDQ#',
    ],
    traffic: [{ x: 6, dir: 1, every: 5.4, at: 3 }, { x: 7, dir: -1, every: 6.3, at: 5.6 }],
  },
  {
    key: 'barge', name: 'Drone Ship Diner', theme: 'barge',
    blurb: 'Dinner service on two landing barges out at sea.',
    tip: 'Gangways pull back when their lights flash. Throw across the gap.',
    menu: ['marinara', 'bolognese', 'sashimi'],
    first: ['sashimi', 'marinara', 'bolognese'],
    sec: 180, stars: [80, 300, 560], gap: 22, max: 4, rack: 2,
    map: [
      '#atmC#  #PP#E#',
      '#....#  #....#',
      'C....====....V',
      '#..1.====..2.V',
      'f....#  #....R',
      '#....====....F',
      'C....====....F',
      '#B####  #BWDQ#',
    ],
    gates: [{ rows: [2, 3], on: 15, off: 8, at: 0 }, { rows: [5, 6], on: 15, off: 8, at: 11.5 }],
  },
  {
    key: 'mars', name: 'Mars Colony Canteen', theme: 'mars',
    blurb: 'The first restaurant on another planet. Mind the dust storms.',
    tip: 'Portals cross the canyon. Icy coolant is slippery, so brake early.',
    menu: ['meal', 'burger2', 'combo', 'fries'],
    first: ['fries', 'meal', 'burger2'],
    sec: 180, stars: [100, 320, 600], gap: 21, max: 5, rack: 2,
    map: [
      '#mb#C##  ##FFE#',
      '#....@#  #@...Y',
      'h.....#  #....Y',
      's..1..====.2..V',
      'k.....====....V',
      'C..**.#  #....R',
      '#..**.@  @....Q',
      '#BC####  ##BWD#',
    ],
    portals: [[5, 1, 9, 6], [6, 6, 10, 1]],
    gates: [{ rows: [3, 4], on: 14, off: 10, at: 2 }],
    gusts: { every: 28, at: 18, sec: 3 },
  },
];
