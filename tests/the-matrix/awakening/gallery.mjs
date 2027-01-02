// Every act 1 painter in a representative state, for checks and for looking at layouts.
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { begin } from '../../../games/the-matrix/acts/awakening/lib.js';
import * as play from '../../../games/the-matrix/acts/awakening/play.js';
import { DRAW } from '../../../games/the-matrix/acts/awakening/hud.js';

export async function stage() {
  const g = new Game({ sets: { box: { id: 'box', bounds: [-50, -50, -50, 50, 50, 50], floor: 0, colliders: [], anchors: {} } } }, { headless: true, quiet: true });
  await g.start({ id: 'box', lines: {}, beats: [{ id: 'b', set: 'box', run: () => new Promise(() => {}) }] });
  await g.advance(2); begin(g);
  g.cam.drive(c => { c.pos = [0, 1.6, 0]; c.look = [0, 1.6, 5]; c.fov = 50; });
  await g.advance(2);
  return g;
}
const eye = [0, 1.6, 0];
// name: [start(g), tweak(state), subtitle?]
export const CASES = {
  trace: [g => play.trace(g), s => Object.assign(s, { locked: 4, lock: 0.5, zoom: 0.4, camX: 4 })],
  keys: [g => play.possessed(g, 'Go after the white rabbit.'), s => { s.n = 20; }],
  hold: [g => play.holdFill(g, { label: 'Hold {interact} to check that your mouth is still there', sec: 3 }), s => { s.v = 0.4; }],
  steady: [g => play.steady(g, { label: 'Left and right: hold his stare' }), s => { s.p = 0.5; }, true],
  climb: [g => play.climb(g, g.spawn('x', 'trinity', [0, 0, 0]), [0, 6, 0]), s => { s.v = 0.3; }],
  look: [g => play.lookAround(g, eye, 0, [{ at: [0, 1.6, 5], label: 'A man in a suit, standing perfectly still' }], { dwell: 5 })],
  sign: [g => play.sign(g)],
  ledge: [g => play.ledge(g, { onMove() {} })],
  gust: [g => play.ledge(g, { onMove() {} }), s => { s.warn = 1; s.sway = 0.5; }],
  hunt: [g => play.extract(g), s => { s.p = 0.4; }, true],
  shock: [g => play.extract(g), s => Object.assign(s, { phase: 1, t1: 0, p: 1, label: 'Press {interact} when the needle hits the red' })],
  lock: [g => play.signalLock(g), s => Object.assign(s, { stage: 1, p: 0.5 }), true],
  pills: [g => play.pills(g), s => Object.assign(s, { sel: 1, p: 0.5 })],
  breathe: [g => play.breathe(g), s => { s.p = 0.4; }],
  tap: [g => play.tap(g, 'Kill the alarm')],
  swipe: [g => play.swipe(g, { label: 'Push up to raise your hands', dir: [0, 1] })],
  swipe2: [g => play.swipe(g, { label: 'Push left to open the hollowed book', dir: [-1, 0] })],
  attend: [g => play.attend(g, { eye, at: [0, 1.6, 5], lines: [5], label: 'Size up the lieutenant and his men', spots: [{ at: [1, 1.6, 5], label: 'x' }, { at: [-5, 1.6, 0], label: 'y' }] }), null, true],
  noted: [g => play.attend(g, { eye, at: [0, 1.6, 5], lines: [5], spots: [] }), s => Object.assign(s, { note: 'Twenty years on the force between them. None of it will help.', noteT: s.t - 1 }), true],
  focus: [g => play.focus(g, { eye, at: [0, 1.6, 5], label: 'Tune out the club. Keep your focus steady' }), s => { s.ox = 0.15; s.p = 0.4; }],
  timing: [g => play.timing(g, { label: 'Isolate his signal. Press {interact} in the window', n: 3 })],
  timed: [g => play.timing(g, { label: 'x', n: 3 }), s => Object.assign(s, { fb: 'PERFECT', fbT: s.t - 0.1, hits: 1 })],
  struggle: [g => play.struggle(g, { label: 'Force yourself up. Alternate left and right, or tap' }), s => { s.v = 0.4; }],
  rhythm: [g => play.rhythm(g, { label: 'Move with the beat. Press {interact} in time' })],
  spots: [g => play.spots(g, { label: 'Search the wreckage. Select with {interact}', style: 'box', spots: [{ at: [0, 1.6, 5], label: 'Crushed housing' }, { at: [0.8, 1.2, 5], label: 'Payphone' }] })],
  chase: [g => g.activity({ kind: 'chase', control: 'run', state: { draw: play.painter(DRAW.chase), danger: 0.5, gap: 0.6, gapLabel: 'Truck distance', aim: 0.5, prompt: '{attack} Fire back · {dodge} Evade' }, update() {} })],
  stealth: [g => g.activity({ kind: 'stealth', control: 'sneak', state: { draw: play.painter(DRAW.stealth), det: 0.4, dir: 1, go: 'WAIT', crouch: true, label: 'Stay low behind the partitions. {crouch} toggles stance.' }, update() {} }), null, true],
};
export const OVERLAYS = {
  title: { text: 'THE MATRIX' }, term: { lines: ['inbound call logged  02-19-98 13:24:18  [rec]', 'trace daemon: active'], cps: 0, x: 0.06, y: 0.17 },
  card: { text: 'The road you know', sub: 'Some choices only lead back.' }, search: {}, zero: { dur: 6 }, mirror: {},
  dossier: { title: 'ANDERSON, THOMAS A.', lines: ['Occupation: programmer', 'Employer: Metacortex', 'Taxes: filed, on time', 'Record: none', 'Notes: assists landlady'], stamp: 'COVER' },
};
export async function show(name, touch = false) {
  const g = await stage(); g.input.device = touch ? 'touch' : 'keys';
  if (OVERLAYS[name]) { g.cine = name !== 'dossier' && name !== 'mirror'; if (name === 'dossier') g.ui.sub = { text: 'x' }; const s = play.overlay(g, name, OVERLAYS[name]); g.realTime += 2.3; return { g, draw: (c, w, h) => s.paint(c, w, h, s, g) }; }
  const [start, tweak, sub] = CASES[name]; start(g); await flush(); await g.advance(20);
  const s = g.ui.activity; tweak?.(s); if (sub) g.ui.sub = { text: 'x' };
  return { g, s, draw: (c, w, h) => s.draw(c, w, h, s, g) };
}
