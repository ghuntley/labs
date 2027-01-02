// How hands carry things. Grip names follow the shared items: upright, flat, point, swing, hang, tray, palm, wear.
import { clamp } from './rig.js';

// How each shared hand item is gripped, and its extent about the grip: [grip, radius, minX, minY, minZ, maxX, maxY, maxZ].
// Mirrors the props table so that hands are ready before an item arrives; an item's own userData.grip wins.
export const GRIPS = {
  phone: ['flat', 0.01, -0.032, -0.028, -0.005, 0.032, 0.088, 0.006],
  keys: ['hang', 0.01, -0.057, -0.068, -0.005, 0.024, 0.015, 0.014],
  wallet: ['flat', 0.015, -0.058, -0.025, -0.009, 0.058, 0.072, 0.01],
  cash: ['flat', 0.005, -0.088, -0.033, 0, 0.1, 0.142, 0.017],
  cash_stack: ['flat', 0.015, -0.034, -0.058, -0.007, 0.034, 0.098, 0.007],
  card: ['flat', 0.003, -0.043, -0.007, -0.001, 0.043, 0.047, 0.001],
  envelope: ['flat', 0.006, -0.109, -0.025, -0.005, 0.109, 0.085, 0.005],
  receipt: ['flat', 0.003, -0.037, -0.03, 0, 0.037, 0.17, 0.013],
  ticket: ['flat', 0.003, -0.04, -0.015, 0, 0.08, 0.045, 0.004],
  paper: ['flat', 0.003, -0.105, -0.04, 0.001, 0.105, 0.24, 0.047],
  clipboard: ['flat', 0.01, -0.115, -0.08, -0.003, 0.115, 0.26, 0.023],
  book: ['flat', 0.03, -0.087, -0.052, -0.018, 0.082, 0.172, 0.019],
  notepad: ['flat', 0.01, -0.065, -0.043, -0.008, 0.065, 0.148, 0.008],
  pen: ['point', 0.006, -0.005, -0.005, -0.07, 0.005, 0.007, 0.07],
  marker: ['point', 0.01, -0.011, -0.01, -0.075, 0.011, 0.01, 0.06],
  shades: ['wear', 0.01, -0.08, -0.026, -0.052, 0.08, 0.022, 0.104],
  camera: ['upright', 0.03, -0.043, -0.091, -0.013, 0.08, 0.044, 0.039],
  pager: ['flat', 0.015, -0.033, -0.015, -0.013, 0.033, 0.035, 0.012],
  bottle: ['upright', 0.04, -0.051, -0.092, -0.032, 0.051, 0.158, 0.032],
  beer: ['upright', 0.031, -0.031, -0.08, -0.03, 0.031, 0.157, 0.032],
  champagne: ['upright', 0.045, -0.045, -0.1, -0.045, 0.045, 0.218, 0.046],
  shot_glass: ['upright', 0.024, -0.026, -0.03, -0.025, 0.026, 0.035, 0.025],
  cocktail: ['upright', 0.008, -0.079, -0.07, -0.06, 0.058, 0.142, 0.058],
  coffee: ['upright', 0.04, -0.046, -0.06, -0.046, 0.046, 0.091, 0.046],
  mug: ['upright', 0.042, -0.042, -0.048, -0.011, 0.042, 0.048, 0.113],
  water: ['upright', 0.033, -0.034, -0.1, -0.034, 0.034, 0.116, 0.034],
  juice: ['upright', 0.035, -0.037, -0.06, -0.036, 0.061, 0.105, 0.036],
  soda: ['upright', 0.033, -0.033, -0.06, -0.033, 0.033, 0.062, 0.033],
  glass_wine: ['upright', 0.008, -0.042, -0.06, -0.042, 0.042, 0.15, 0.042],
  pizza: ['flat', 0.015, -0.08, -0.038, -0.012, 0.08, 0.146, 0.012],
  almonds: ['upright', 0.045, -0.046, -0.06, -0.046, 0.046, 0.088, 0.047],
  steak: ['flat', 0.02, -0.1, -0.002, -0.015, 0.105, 0.12, 0.021],
  tongs: ['point', 0.015, -0.016, -0.028, -0.095, 0.016, 0.028, 0.234],
  pepper: ['upright', 0.028, -0.032, -0.102, -0.031, 0.032, 0.15, 0.031],
  cake_slice: ['tray', 0.01, -0.046, 0, -0.026, 0.046, 0.1, 0.09],
  candy: ['flat', 0.01, -0.022, -0.035, -0.009, 0.022, 0.115, 0.009],
  gum: ['flat', 0.006, -0.011, -0.018, -0.006, 0.011, 0.075, 0.006],
  plate: ['tray', 0.01, -0.13, 0, -0.029, 0.13, 0.024, 0.229],
  tray: ['tray', 0.01, -0.195, 0.01, -0.144, 0.195, 0.227, 0.244],
  bottle_baby: ['upright', 0.03, -0.03, -0.06, -0.029, 0.03, 0.123, 0.03],
  ring: ['palm', 0.01, -0.021, -0.006, -0.007, 0.021, 0.048, 0.007],
  ringbox: ['palm', 0.03, -0.03, -0.015, -0.063, 0.03, 0.073, 0.03],
  tooth: ['palm', 0.006, -0.009, -0.009, -0.006, 0.009, 0.027, 0.006],
  cigar: ['point', 0.011, -0.011, -0.012, -0.05, 0.012, 0.012, 0.059],
  shoes: ['hang', 0.02, -0.099, -0.26, -0.051, 0.099, -0.004, 0.043],
  bracelet: ['palm', 0.03, -0.035, -0.016, -0.022, 0.035, 0.06, 0.021],
  photo: ['flat', 0.003, -0.075, -0.015, 0, 0.075, 0.085, 0.004],
  frame: ['flat', 0.02, -0.12, -0.045, -0.01, 0.12, 0.245, 0.01],
  cap: ['wear', 0.01, -0.105, 0.009, -0.115, 0.105, 0.157, 0.187],
  calendar: ['flat', 0.005, -0.14, -0.045, -0.006, 0.14, 0.332, 0.006],
  map: ['flat', 0.003, -0.2, -0.05, 0, 0.2, 0.25, 0.025],
  chips: ['palm', 0.02, -0.043, -0.01, -0.056, 0.043, 0.025, 0.026],
  chip: ['flat', 0.004, -0.026, -0.006, -0.002, 0.026, 0.046, 0.002],
  dice: ['palm', 0.015, -0.025, 0.002, -0.013, 0.027, 0.022, 0.021],
  cards: ['flat', 0.005, -0.079, -0.023, 0, 0.079, 0.089, 0.005],
  lighter: ['upright', 0.012, -0.013, -0.03, -0.006, 0.013, 0.049, 0.006],
  suitcase: ['hang', 0.015, -0.107, -0.405, -0.262, 0.107, 0.011, 0.262],
  duffel: ['hang', 0.018, -0.155, -0.393, -0.276, 0.155, 0.018, 0.276],
  money_bag: ['hang', 0.018, -0.145, -0.373, -0.251, 0.145, 0.018, 0.251],
  satchel: ['hang', 0.012, -0.172, -0.41, -0.045, 0.172, 0.018, 0.06],
  garment_bag: ['hang', 0.005, -0.29, -1.1, -0.045, 0.29, 0.03, 0.048],
  jacket: ['hang', 0.03, -0.213, -0.58, -0.059, 0.214, 0.027, 0.087],
  pillow: ['flat', 0.05, -0.3, -0.05, -0.08, 0.3, 0.35, 0.08],
  bouquet: ['upright', 0.025, -0.143, -0.141, -0.144, 0.143, 0.254, 0.144],
  teddy: ['upright', 0.05, -0.114, -0.16, -0.029, 0.114, 0.139, 0.116],
  rope: ['hang', 0.03, -0.128, -0.401, -0.048, 0.128, 0.048, 0.059],
  bat: ['swing', 0.016, -0.033, -0.121, -0.034, 0.034, 0.715, 0.034],
  crowbar: ['swing', 0.013, -0.015, -0.186, -0.024, 0.015, 0.63, 0.13],
  taser: ['point', 0.018, -0.02, -0.057, -0.045, 0.02, 0.102, 0.163],
  cuffs: ['hang', 0.01, -0.041, -0.161, -0.017, 0.046, 0.031, 0.027],
  radio: ['upright', 0.025, -0.033, -0.06, -0.017, 0.029, 0.17, 0.017],
  flashlight: ['point', 0.017, -0.026, -0.027, -0.1, 0.027, 0.027, 0.162],
  remote: ['point', 0.015, -0.025, -0.01, -0.055, 0.025, 0.01, 0.135],
  extinguisher: ['hang', 0.015, -0.071, -0.5, -0.101, 0.071, 0.033, 0.112],
};

// at: palm in chest space; f fingers, n palm (out, up, forward).
// ax: the item's up and forward in hand space, as [fingers, palm, thumb]. off: shift of the grip from the palm centre, likewise.
const curl = r => { const c = clamp(0.95 - r * 9, 0.45, 0.9); return [c * 0.85, c, c + 0.05, c + 0.08, -0.1]; };
const FIST = [[0, 0, 1], [1, 0, 0]];
const SHEET = [[1, 0, 0.3], [0, 1, 0]];       // lying along the palm, face up, rising past the fingers
const LEVEL = [[0, 1, 0], [1, 0, 0]];         // lying on the palm
const OVER = [[0, -1, 0], [1, 0, 0]];         // under a palm that faces down

const STYLE = {
  upright: (r, b) => ({ at: [0.17, -0.3, 0.3], f: [-0.3, 0, 1], n: [-1, 0, -0.2], g: curl(r), ax: FIST, off: [0.005, Math.max(0, r - 0.012), 0] }),
  swing: r => ({ at: [0.22, -0.42, 0.2], f: [0, -0.6, 1], n: [-1, 0, 0], g: 'fist', ax: FIST, off: [0.01, 0.005, 0] }),
  point: (r, b) => (b[4] - b[1] > 0.1
    ? { at: [0.18, -0.32, 0.3], f: [0, 0, 1], n: [-1, 0, 0], g: 'trigger', ax: FIST, off: [0, 0.005, 0] }
    : { at: [0.17, -0.32, 0.3], f: [-0.2, 0.05, 1], n: [-0.5, -1, 0], g: 'loose', ax: OVER, off: [0.02, 0, 0] }),
  flat: (r, b) => {
    const w = b[3] - b[0], h = b[4] - b[1];
    // broad things are held in both hands, facing their reader
    if (w > 0.25 || h > 0.3) return { both: true, at: [0, -0.3, 0.32], g: 'loose', ax: SHEET, off: [0.02, 0, 0] };
    return { at: [0.14, -0.3, 0.3], f: [-0.5, 0.4, 1], n: [-0.3, 1, -0.5], g: [0.55, 0.3, 0.38, 0.45, -0.1], ax: SHEET, off: [0.035, Math.max(0, r - 0.01) * 0.5, 0.01] };
  },
  tray: () => ({ at: [0.2, -0.25, 0.32], f: [-0.2, 0, 1], n: [0, 1, 0], g: 'flat', ax: LEVEL, off: [0.01, -0.005, 0] }),
  palm: () => ({ at: [0.16, -0.32, 0.28], f: [-0.3, 0, 1], n: [-0.3, 1, 0], g: 'cup', ax: LEVEL, off: [0.01, 0, 0] }),
  hang: (r, b) => {
    const wide = b[3] - b[0] > (b[5] - b[2]) * 1.5, half = (wide ? b[5] - b[2] : b[3] - b[0]) / 2;
    if (-b[1] < 0.2) return { at: [0.18, -0.3, 0.26], f: [-0.3, 0, 1], n: [-1, -0.3, 0], g: 'pinch', ax: null, off: [0.04, 0, 0.01], w: 0.85 };
    if (-b[1] > 0.8) return { at: [0.26, -0.12, 0.22], f: [0, 0.3, 1], n: [-1, 0, 0], g: 'hold', ax: null, off: [0, 0.005, 0], turn: wide }; // carried high, clear of the floor
    return { hang: true, g: 'hold', ax: null, off: [0.01, 0.005, 0], out: 0.08 + half, turn: wide };
  },
  wear: (r, b) => ({ at: [0.18, -0.34, 0.26], f: [-0.3, -0.1, 1], n: [-0.8, 0.5, 0], g: 'pinch', ax: LEVEL, off: [0.05, 0, 0], shift: [0, -(b[1] + b[4]) / 2, -b[2]], w: 0.85 }),
};

// Particular ways of carrying particular things.
const OWN = {
  clipboard: { at: [0.12, -0.34, 0.3], f: [-0.45, 0.6, 1], n: [-0.3, 1, -0.6], off: [0.03, 0, 0.01] },
  book: { at: [0.12, -0.32, 0.3], f: [-0.5, 0.5, 1], n: [-0.3, 1, -0.5], g: 'loose' },
  phone: { at: [0.12, -0.27, 0.3], f: [-0.5, 0.5, 1], n: [-0.3, 1, -0.6], ax: [[1, 0, 0.15], [0, 1, 0]], off: [0.02, 0, 0] },
  paper: { at: [0.08, -0.32, 0.32], f: [-0.35, 0.8, 1], n: [-0.2, 0.8, -0.7], flutter: 1 },
  receipt: { flutter: 0.6 },
  pizza: { f: [-0.3, 0.5, 1], n: [-0.5, 1, -0.3] },
  steak: { f: [-0.3, 0.1, 1], n: [-0.3, 1, -0.1], ax: [[1, 0, 0.2], [0, 1, 0]] },
  bouquet: { both: true, up: true, at: [0, -0.36, 0.28] },
  mug: { ax: [[0, 0, 1], [0.3, 1, 0]] },
  teddy: { both: true, up: true, at: [0, -0.32, 0.3] },
  camera: { at: [0.15, -0.28, 0.3] },
  glass_wine: { g: 'pinch', off: [0.03, 0, 0.005] }, cocktail: { g: 'pinch', off: [0.03, 0, 0.005] },
  shot_glass: { g: [0.6, 0.6, 0.7, 0.75, -0.1], off: [0.025, 0.01, 0] }, lighter: { g: 'pinch', off: [0.03, 0, 0] },
  pen: { g: 'pen', ax: [[0, -1, 0], [1, 0.5, 0.3]], off: [0.04, 0, 0.015] }, marker: { g: 'pen', ax: [[0, -1, 0], [1, 0.5, 0.3]], off: [0.04, 0, 0.015] },
  cigar: { g: 'two', f: [-0.3, 0.3, 1], n: [-1, 0, 0], ax: [[0, 0, 1], [0.3, 1, 0]], off: [0.06, -0.01, 0.02] },
  flashlight: { f: [0, 0, 1], n: [-1, 0, 0], g: 'hold', ax: FIST, off: [0.01, 0.005, 0] },
  tongs: { f: [0, 0, 1], n: [-1, 0, 0], g: 'hold', ax: FIST, off: [0.01, 0.005, 0] },
  ring: { g: 'pinch', f: [-0.3, 0.3, 1], n: [-0.8, 0.5, -0.2], ax: SHEET, off: [0.06, 0, 0.015] },
  tooth: { g: 'pinch', off: [0.05, 0, 0.01] },
  tray: { at: [0.24, -0.12, 0.3], e: [0.6, -1, 0] },
  pillow: { face: 1 },
};

function make(id, grip, r, b) {
  const S = STYLE[grip] || STYLE.palm;
  const H = { id, grip: STYLE[grip] ? grip : 'palm', r, b, ...S(r, b) };
  if (GRIPS[id]?.[0] === grip && OWN[id]) Object.assign(H, OWN[id]);
  H.lift = clamp(-b[1] + 0.005, 0.03, 0.16); // height of the grip over a table it rests on
  return H;
}
export const HOLDS = {};
for (const id in GRIPS) { const [g, r, ...b] = GRIPS[id]; HOLDS[id] = make(id, g, r, b); }
const OTHER = make('', 'palm', 0.02, [-0.03, 0, -0.03, 0.03, 0.04, 0.03]);
export const holdOf = id => HOLDS[id] || OTHER;

// Takes the grip an item declares when it differs from what was expected.
export function learnGrip(id, grip, r, b) {
  if (!STYLE[grip]) return holdOf(id);
  const H = HOLDS[id];
  if (H && H.grip === grip) return H;
  return (HOLDS[id] = make(id, grip, r ?? H?.r ?? 0.02, b || H?.b || OTHER.b));
}
