// Ways of sitting, as data. Written with the featured side on the left (+X); seats.js mirrors them as a whole.
//
// tilt: pelvis tipped back. pitch: net lean of the chest (+ forward). curl: rounding of the back into a C.
// arc: in place of curl, the shares of the bend from pelvis to chest taken low, midway and high in the back.
// roll: lean toward the featured side. rise: knees lifted (m). yaw: turn toward it. fwd: hips forward. sink: how deep into the cushion.
// legs: [out, ahead, splay, toes] per leg (splay in radians the knee falls outward), or a named arrangement.
// arms: where each hand rests (see ARM in seats.js).
// prop: lean in until the forearms reach the thighs ('thigh') or the table ('table'), no further than `most`.
// need: what the seat must offer. roomy: needs space to the side. life: captured motion beneath.
// mood: +1 drawn in, -1 laid back. sh: shoulders raised. round: shoulders rolled forward. chin, cock: head pitch and roll.
export const WAYS = {
  // ------------------------------------------------------------ chairs, sofas, settees
  square: { tilt: 0.12, pitch: 0.05, curl: 0.05, roll: 0.04, yaw: 0.06, legs: [[0.19, 0.46, 0.3, 0.25], [0.15, 0.38, 0.2, 0.15]], arms: ['lap', 'lap2'], life: 'life.calm' },
  easy: { tilt: 0.34, pitch: 0.02, arc: [0.1, 0.32, 0.58], roll: 0.1, yaw: 0.12, fwd: 0.06, legs: [[0.22, 0.5, 0.5, 0.4], [0.15, 0.4, 0.25, 0.15]], arms: ['rest', 'lapLow'], life: 'life.easy', mood: -0.4, round: 0.06 },
  wide: { tilt: 0.06, pitch: 0.22, curl: 0.12, roll: 0.05, yaw: 0.08, fwd: 0.04, prop: 'knees', rise: 0.03, legs: [[0.27, 0.36, 0.6, 0.5], [0.24, 0.34, 0.55, 0.4]], arms: ['knee', 'knee2'], life: 'life.calm', roomy: 1 },
  perch: { tilt: -0.2, pitch: 0.44, curl: 0.16, fwd: 0.04, prop: 'thigh', rise: 0.06, legs: [[0.24, 0.36, 0.4, 0.35], [0.22, 0.34, 0.38, 0.3]], arms: ['hang', 'hang2'], life: 'life.restless', mood: 1 },
  perch1: { tilt: -0.15, pitch: 0.42, curl: 0.14, fwd: 0.04, roll: 0.16, yaw: 0.2, prop: 'thigh1', rise: 0.05, legs: [[0.24, 0.38, 0.5, 0.35], [0.18, 0.42, 0.35, 0.2]], arms: ['hang', 'knee2'], life: 'life.calm', mood: 0.8 },
  // Donny: folded over toward company, one elbow on a knee
  lean: { tilt: -0.1, pitch: 0.34, curl: 0.14, fwd: 0.04, roll: 0.18, yaw: 0.3, prop: 'thigh1', most: 0.46, rise: 0.05, legs: [[0.22, 0.37, 0.45, 0.35], [0.14, 0.4, 0.2, 0.1]], arms: ['hang', 'lap'], life: 'life.restless', mood: 0.7, cock: 0.08 },
  knees: { tilt: 0.04, pitch: 0.2, curl: 0.16, roll: 0.06, legs: [[0.1, 0.4, 0.0, 0.1], [0.1, 0.44, 0.05, 0.05]], arms: ['between', 'between'], life: 'life.nervous', mood: 0.4 },
  clasp: { tilt: 0.1, pitch: 0.12, curl: 0.08, roll: 0.04, yaw: 0.06, legs: [[0.14, 0.43, 0.15, 0.15], [0.12, 0.38, 0.1, 0.1]], arms: ['clasp', 'clasp'], life: 'life.calm', mood: 0.2 },
  // the Dude: sunk back, legs apart, elbows out
  sprawl: { tilt: 0.55, pitch: 0.06, arc: [0.08, 0.3, 0.62], fwd: 0.14, roll: 0.12, yaw: 0.08, sink: 0.025, legs: [[0.3, 0.57, 0.7, 0.5], [0.22, 0.43, 0.55, 0.35]], arms: ['rest', 'belly'], life: 'life.easy', need: 'back', roomy: 1, mood: -1, sh: 0.02, round: 0.14, chin: 0.06, cock: 0.08 },
  slouch: { tilt: 0.54, pitch: 0.1, arc: [0.08, 0.3, 0.62], fwd: 0.13, roll: 0.12, yaw: -0.1, sink: 0.025, legs: [[0.26, 0.56, 0.55, 0.4], [0.19, 0.42, 0.4, 0.25]], arms: ['lapLow', 'rest'], life: 'life.easy', mood: -1, sh: 0.03, round: 0.16, chin: 0.1, cock: 0.1 },
  lounge2: { tilt: 0.52, pitch: 0.06, arc: [0.08, 0.3, 0.62], fwd: 0.12, roll: -0.08, yaw: 0.12, sink: 0.02, legs: [[0.27, 0.45, 0.6, 0.45], [0.21, 0.57, 0.5, 0.4]], arms: ['belly', 'knee2'], life: 'life.easy', need: 'back', mood: -0.7, round: 0.14, chin: 0.07 },
  drape: { tilt: 0.46, pitch: 0.0, arc: [0.08, 0.3, 0.62], fwd: 0.1, roll: 0.12, yaw: -0.22, legs: [[0.27, 0.54, 0.6, 0.45], [0.19, 0.42, 0.4, 0.25]], arms: ['drape', 'lapLow'], life: 'life.easy', need: 'drape', mood: -0.8, chin: 0.04 },
  knee: { tilt: 0.3, pitch: -0.02, curl: 0.16, fwd: 0.08, roll: 0.06, yaw: 0.1, legs: 'four', arms: ['ankle', 'shin'], life: 'life.easy', need: 'open', roomy: 1, mood: -0.6 },
  crossed: { tilt: 0.2, pitch: -0.04, curl: 0.06, yaw: 0.14, roll: -0.05, legs: 'cross', arms: ['over', 'over2'], life: 'life.calm', need: 'open', mood: -0.3 },
  aside: { tilt: 0.18, pitch: 0.02, curl: 0.06, yaw: 0.18, roll: -0.1, legs: 'aside', arms: ['lap', 'rest'], life: 'life.calm', mood: -0.2 },
  ankles: { tilt: 0.46, pitch: 0.04, arc: [0.08, 0.3, 0.62], fwd: 0.1, roll: 0.08, legs: 'ankles', arms: ['belly', 'rest'], life: 'life.easy', need: 'open', mood: -0.7, round: 0.1, chin: 0.06 },
  folded: { tilt: 0.3, pitch: -0.1, curl: 0.12, fwd: 0.06, roll: 0.06, yaw: 0.08, legs: [[0.27, 0.52, 0.6, 0.4], [0.22, 0.44, 0.5, 0.3]], arms: ['fold', 'fold'], life: 'life.calm', mood: -0.3 },
  tense: { tilt: -0.12, pitch: 0.36, curl: 0.1, fwd: 0.06, roll: 0.05, yaw: 0.1, prop: 'knees', most: 0.46, legs: [[0.26, 0.38, 0.6, 0.35], [0.24, 0.42, 0.55, 0.3]], arms: ['knee', 'knee2'], life: 'life.restless', mood: 1, sh: 0.08 },
  merry: { tilt: 0.26, pitch: -0.14, curl: 0.08, legs: [[0.24, 0.5, 0.55, 0.35], [0.2, 0.44, 0.45, 0.25]], arms: ['knee2', 'belly'], life: 'life.restless' },
  muse: { tilt: -0.08, pitch: 0.34, curl: 0.14, roll: -0.06, fwd: 0.05, legs: [[0.2, 0.44, 0.4, 0.2], [0.16, 0.4, 0.3, 0.2]], arms: ['lap', 'chin'], life: 'life.calm' },
  read: { tilt: 0.14, pitch: 0.08, curl: 0.08, legs: [[0.18, 0.46, 0.3, 0.2], [0.15, 0.4, 0.25, 0.15]], arms: ['lap', 'lap'], life: 'life.calm' },
  call: { tilt: 0.24, pitch: -0.04, curl: 0.12, roll: 0.08, fwd: 0.04, legs: [[0.22, 0.52, 0.45, 0.35], [0.16, 0.42, 0.3, 0.2]], arms: ['lap', 'lap'], life: 'life.calm' },
  // a ball in the lap
  cradle: { tilt: 0.06, pitch: 0.16, curl: 0.12, legs: [[0.22, 0.44, 0.4, 0.25], [0.2, 0.4, 0.35, 0.2]], arms: ['lap', 'lap'], life: 'life.calm' },
  polish: { tilt: 0.02, pitch: 0.2, curl: 0.12, legs: [[0.25, 0.45, 0.55, 0.3], [0.22, 0.4, 0.5, 0.25]], arms: ['lap', 'lap'], life: 'life.calm' },
  // ------------------------------------------------------------ at a table
  forearms: { tilt: -0.02, pitch: 0.26, curl: 0.14, roll: 0.04, yaw: 0.06, prop: 'table', legs: [[0.2, 0.44, 0.4, 0.25], [0.17, 0.38, 0.3, 0.15]], arms: ['fore', 'fore2'], life: 'life.table', table: 1, mood: 0.6 },
  folded2: { tilt: -0.04, pitch: 0.32, curl: 0.18, roll: 0.05, yaw: -0.06, prop: 'table', legs: [[0.22, 0.42, 0.45, 0.25], [0.18, 0.46, 0.35, 0.2]], arms: ['stack', 'stack'], life: 'life.table', table: 1, mood: 0.5 },
  oneArm: { tilt: 0.02, pitch: 0.22, curl: 0.14, yaw: -0.22, roll: 0.08, prop: 'table1', legs: [[0.2, 0.44, 0.45, 0.3], [0.16, 0.38, 0.35, 0.25]], arms: ['fore', 'lap'], life: 'life.table', table: 1 },
  laced: { tilt: 0.0, pitch: 0.24, curl: 0.12, prop: 'table', legs: [[0.17, 0.4, 0.3, 0.2], [0.16, 0.44, 0.3, 0.2]], arms: ['lace', 'lace'], life: 'life.table', table: 1, mood: 0.6 },
  edge: { tilt: 0.24, pitch: -0.06, curl: 0.14, roll: 0.08, yaw: -0.1, legs: [[0.2, 0.48, 0.45, 0.3], [0.16, 0.42, 0.3, 0.2]], arms: ['edge', 'lapLow'], life: 'life.table', table: 1, mood: -0.4 },
  fists: { tilt: -0.08, pitch: 0.34, curl: 0.1, prop: 'table', legs: [[0.22, 0.4, 0.5, 0.25], [0.22, 0.44, 0.5, 0.25]], arms: ['fist', 'fist'], life: 'life.fidgety', table: 1, mood: 1, sh: 0.08 },
  // ------------------------------------------------------------ on a bar stool
  bar: { tilt: 0.0, pitch: 0.22, curl: 0.14, roll: 0.04, yaw: 0.06, prop: 'table', legs: 'rung', arms: ['fore', 'fore2'], life: 'life.table', table: 1 },
  barTurn: { tilt: 0.06, pitch: 0.12, curl: 0.1, yaw: -0.4, roll: 0.14, prop: 'table1', legs: 'rung', arms: ['fore', 'lap'], life: 'life.table', table: 1, mood: -0.3 },
  barStack: { tilt: -0.02, pitch: 0.3, curl: 0.18, roll: 0.06, yaw: -0.08, prop: 'table', legs: 'rung2', arms: ['stack', 'stack'], life: 'life.table', table: 1, mood: 0.4 },
  barLace: { tilt: 0.0, pitch: 0.22, curl: 0.12, roll: -0.05, yaw: -0.1, prop: 'table', legs: 'rung2', arms: ['lace', 'lace'], life: 'life.table', table: 1, mood: 0.5 },
  barBack: { tilt: 0.16, pitch: -0.02, curl: 0.1, yaw: -0.25, roll: 0.06, legs: 'rung', arms: ['edge', 'lap'], life: 'life.table', table: 1, mood: -0.5 },
  barHunch: { tilt: -0.02, pitch: 0.34, curl: 0.22, roll: 0.05, prop: 'table', legs: 'rung', arms: ['fore', 'fore2'], life: 'life.table', table: 1, sh: 0.06 },
  barDespair: { tilt: -0.1, pitch: 0.5, curl: 0.25, prop: 'table', legs: 'rung', arms: ['brow', 'fore2'], life: 'life.table', table: 1 },
  barSide: { tilt: 0.04, pitch: 0.12, curl: 0.1, yaw: -0.4, roll: 0.12, prop: 'table1', legs: 'rung', arms: ['fore', 'lap'], life: 'life.table', table: 1 },
  barCall: { tilt: 0.0, pitch: 0.2, curl: 0.12, prop: 'table1', legs: 'rung', arms: ['fore', 'fore2'], life: 'life.table', table: 1 },
  // ------------------------------------------------------------ the powered chair
  throne: { tilt: 0.1, pitch: -0.05, legs: [[0.12, 0.44, 0.2, 0.15], [0.12, 0.44, 0.2, 0.15]], arms: ['rest', 'stick'], life: 'life.calm' },
  throne1: { tilt: 0.06, pitch: 0.08, roll: 0.1, yaw: 0.1, legs: [[0.12, 0.44, 0.2, 0.15], [0.12, 0.44, 0.2, 0.15]], arms: ['rest', 'lap2'], life: 'life.calm', mood: 0.6 },
  throne2: { tilt: 0.04, pitch: 0.14, legs: [[0.12, 0.44, 0.2, 0.15], [0.12, 0.44, 0.2, 0.15]], arms: ['steeple', 'steeple'], life: 'life.calm', mood: 1 },
  throne3: { tilt: 0.18, pitch: -0.1, roll: 0.07, legs: [[0.12, 0.44, 0.2, 0.15], [0.12, 0.44, 0.2, 0.15]], arms: ['rest', 'rest'], life: 'life.easy', mood: -0.6 },
  // ------------------------------------------------------------ riding
  ride: { tilt: 0.32, pitch: -0.08, curl: 0.12, roll: 0.06, yaw: 0.1, legs: [[0.18, 0.62, 0.45, 0.25], [0.14, 0.58, 0.3, 0.15]], arms: ['lap', 'lapLow'], life: 'life.calm' },
  rideTurn: { tilt: 0.26, pitch: 0.02, curl: 0.08, yaw: 0.38, roll: -0.08, legs: [[0.18, 0.6, 0.5, 0.3], [0.1, 0.6, 0.1, 0.1]], arms: ['knee', 'lap2'], life: 'life.calm', mood: 0.5 },
  rideFold: { tilt: 0.34, pitch: -0.1, curl: 0.1, roll: 0.05, legs: [[0.18, 0.62, 0.4, 0.2], [0.16, 0.6, 0.4, 0.2]], arms: ['fold', 'fold'], life: 'life.calm' },
  rideFwd: { tilt: 0.12, pitch: 0.2, curl: 0.1, yaw: 0.2, legs: [[0.18, 0.6, 0.45, 0.2], [0.16, 0.58, 0.4, 0.2]], arms: ['knee', 'knee2'], life: 'life.restless', mood: 1 },
  rideBack: { tilt: 0.32, pitch: -0.08, curl: 0.1, yaw: -0.3, roll: 0.08, legs: [[0.18, 0.62, 0.5, 0.3], [0.12, 0.58, 0.3, 0.15]], arms: ['drape', 'lap'], life: 'life.easy', need: 'drape', mood: -0.4 },
  rideSlump: { tilt: 0.44, pitch: 0.0, arc: [0.15, 0.4, 0.45], roll: 0.1, yaw: 0.12, legs: [[0.2, 0.6, 0.55, 0.3], [0.15, 0.56, 0.4, 0.2]], arms: ['belly', 'lapLow'], life: 'life.easy', mood: -0.8, cock: 0.1, round: 0.1 },
  rideCall: { tilt: 0.24, pitch: -0.02, curl: 0.08, yaw: -0.1, legs: [[0.17, 0.62, 0.4, 0.2], [0.15, 0.6, 0.35, 0.15]], arms: ['lap', 'lap'], life: 'life.calm' },
  // ------------------------------------------------------------ at the wheel
  wheel: { tilt: 0.28, pitch: -0.04, curl: 0.06, legs: [[0.18, 0.62, 0.4, 0.2], [0.1, 0.64, 0.3, 0.1]], arms: ['w10', 'w10'], life: 'life.calm' },
  wheel1: { tilt: 0.36, pitch: -0.1, curl: 0.14, roll: 0.07, legs: [[0.2, 0.6, 0.55, 0.3], [0.1, 0.64, 0.3, 0.1]], arms: ['w12', 'lapLow'], life: 'life.easy', mood: -0.5 },
  wheel3: { tilt: 0.16, pitch: 0.14, curl: 0.08, legs: [[0.18, 0.62, 0.4, 0.2], [0.1, 0.64, 0.3, 0.1]], arms: ['w10', 'w10'], life: 'life.restless', mood: 1 },
};

// Which ways suit each move: [open seat, at a table].
export const FOR = {
  sit: [null, ['forearms', 'oneArm', 'laced', 'folded2', 'edge']],
  sitTalk: [['easy', 'perch1', 'square', 'wide'], ['forearms', 'oneArm', 'edge']],
  sitForward: [['perch', 'perch1', 'lean'], ['forearms', 'laced', 'folded2']],
  sitSlouch: [['slouch', 'sprawl', 'drape', 'ankles', 'knee'], ['edge', 'oneArm', 'slouch']],
  sitAngry: [['tense'], ['fists']],
  sitLaugh: [['merry']], sitThink: [['muse']], sitRead: [['read']], sitPhone: [['call']],
  sitTable: [['forearms'], ['forearms', 'laced', 'oneArm', 'folded2']],
  sitStool: [['bar'], ['bar', 'barTurn', 'barStack', 'barLace', 'barBack']],
  sitChair: [['throne', 'throne1', 'throne2', 'throne3']],
  sitCar: [['ride', 'rideTurn', 'rideFold', 'rideFwd', 'rideBack', 'rideSlump']],
  drive: [['wheel', 'wheel1', 'wheel3']],
  // moves that scenes brought with them
  sitArms: [['folded']], sitBall: [['cradle']], sitPolish: [['polish']], sitSprawl: [['sprawl']],
  sitHunch: [['barHunch'], ['barHunch']], sitDespair: [['barDespair'], ['barDespair']], sitTurned: [['barSide'], ['barSide']], sitStoolPhone: [['barCall'], ['barCall']],
  sitCarPhone: [['rideCall']],
};
export const ANY = { m: ['easy', 'wide', 'perch1', 'knee', 'folded', 'square', 'drape', 'clasp'], f: ['crossed', 'aside', 'clasp', 'easy', 'folded', 'square'] };

// What particular people prefer when a move leaves a choice.
export const TASTE = {
  dude: { sit: ['sprawl', 'slouch', 'lounge2', 'drape', 'knee'], sitSlouch: ['sprawl', 'drape', 'slouch', 'lounge2', 'knee'], sitForward: ['perch1', 'perch'], like: ['oneArm', 'folded2', 'edge', 'barTurn', 'barStack', 'wheel1', 'rideSlump'] },
  walter: { sit: ['wide', 'perch1', 'knee', 'perch'], sitForward: ['perch', 'perch1'], sitSlouch: ['knee', 'sprawl'], like: ['forearms', 'folded2', 'laced', 'bar', 'barLace', 'rideFold', 'rideTurn', 'wheel', 'wheel3'] },
  donny: { sit: ['lean', 'perch1', 'knees', 'easy'], sitForward: ['lean', 'perch1', 'perch'], sitSlouch: ['slouch', 'ankles'], like: ['laced', 'oneArm', 'forearms', 'barLace', 'bar', 'ride', 'rideTurn'] },
  stranger: { like: ['barTurn', 'barBack', 'oneArm', 'rideSlump'] },
  quintana: { sitSlouch: ['drape', 'sprawl', 'knee'] },
  lebowski: { sit: ['square', 'clasp'] },
  uli: { like: ['laced', 'forearms'] }, franz: { like: ['folded2', 'forearms'] }, chief: { like: ['forearms', 'laced', 'wheel3'] },
};
