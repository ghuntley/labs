import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { tuning } from '../../games/bunyip/js/tuning.js';
import { FLOOR, WALL, STAIRS, idx, makeMonster } from '../../games/bunyip/js/world.js';

// Drive the real turn, pause, floor and death paths with a manual clock. Only
// the canvas and DOM sinks are stubs. No sleeps, audio device or SDK required.
let nowSec = 0;
mock.method(performance, 'now', () => nowSec * 1000);
const noop = () => {};
const draws = [];
const context = {
  setTransform: noop, fillRect: noop, fillText: noop, translate: noop,
  strokeRect: () => draws.push('target'), createRadialGradient: () => ({ addColorStop: noop }),
};
const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, Object.assign(new EventTarget(), {
    dataset: {}, style: {}, getContext: () => context, setAttribute: noop, replaceChildren: noop,
  }));
  return elements.get(id);
}
const frames = [];
const win = new EventTarget();
const motionPreference = new EventTarget();
Object.assign(globalThis, {
  window: win, addEventListener: win.addEventListener.bind(win),
  document: Object.assign(new EventTarget(), {
    body: element('body'), getElementById: element, createElement: () => ({}), querySelectorAll: () => [],
  }),
  matchMedia: query => query.includes('reduce') ? motionPreference : new EventTarget(),
  innerWidth: 390, innerHeight: 844, devicePixelRatio: 1,
  requestAnimationFrame: f => frames.push(f),
});
await import('../../games/bunyip/js/main.js');
const game = win.__bunyip;
const draw = frames[0]; // The second initial callback attaches the optional SDK.
const tick = dt => { nowSec += dt; frames.length = 0; draws.length = 0; draw(); };
const key = (code, type = 'keydown', repeat = false) => win.dispatchEvent(Object.assign(new Event(type), { code, repeat }));
function start() {
  game.newRun();
  const r = game.run;
  Object.assign(r.p, { x: 10, y: 10, px: 10, py: 10 });
  r.level.m.fill(FLOOR);
  r.vis.fill(1);
  Object.assign(r.level, { monsters: [], items: [], stairs: { x: 20, y: 20 } });
  return r;
}

test('pause clears the queued turn, held keys and aim, freezes time and ignores OS repeats', () => {
  const r = start();
  key('KeyD');
  key('KeyW');
  key('KeyP');
  assert.equal(game.mode, 'paused');
  tick(30);
  key('KeyP');
  key('KeyW', 'keydown', true);
  tick(0.4);
  assert.deepEqual([r.p.x, r.p.y, r.turn], [11, 10, 1]);
  key('KeyF');
  assert.equal(r.throwAim, true);
  win.dispatchEvent(new Event('blur'));
  assert.equal(game.mode, 'paused');
  assert.equal(r.throwAim, false);
  key('KeyP');
  key('ArrowLeft');
  key('ArrowLeft', 'keyup');
  tick(1);
  assert.deepEqual([r.p.x, r.turn, r.p.rang], [10, 2, 1]);
});

test('a queued lethal turn ends once; no hold, delayed input or result leaks into a retry', () => {
  const r = start();
  key('Space');
  key('ArrowRight');
  r.p.hp = 0;
  tick(tuning.turnRecoverySec + 0.001);
  assert.ok(r.dead);
  assert.equal(r.turn, 2);
  key('KeyP');
  key('KeyA');
  tick(tuning.resultDelaySec - 0.001);
  assert.equal(game.mode, 'play');
  tick(0.002);
  assert.equal(game.mode, 'over');
  const retry = start();
  tick(2);
  assert.equal(r.turn, 2);
  assert.equal(retry.turn, 0);
  assert.equal(game.mode, 'play');
  key('KeyD');
  key('KeyW');
  const reset = start();
  tick(0.4);
  assert.equal(reset.turn, 0);
});

test('holding stops for loot, at the exit, and across a buffered descent', () => {
  const r = start();
  r.level.items.push({ kind: 'gold', x: 11, y: 10 });
  key('KeyD');
  tick(0.4);
  assert.ok(r.p.gold > 0);
  assert.equal(r.p.x, 11);
  r.level.stairs = { x: 12, y: 10 };
  r.level.m[idx(12, 10)] = STAIRS;
  key('ArrowRight');
  tick(0.4);
  assert.equal(r.p.x, 12);
  key('Space');
  key('Period');
  tick(0.1);
  assert.equal(r.depth, 2);
  tick(1);
  assert.equal(r.turn, 3);
  assert.deepEqual([r.p.x, r.p.y], [r.level.start.x, r.level.start.y]);
});

test('the guide, impact, and kill agree before monsters act; pause cannot deal another hit', () => {
  const r = start();
  const snake = makeMonster('snake', 11, 10);
  snake.stun = 1; // skip the setup wait only
  r.level.monsters.push(snake);
  key('Space');
  key('KeyF'); // free even during recovery
  tick(0.01);
  assert.deepEqual(draws, ['target']);
  key('ArrowRight');
  key('ArrowRight', 'keyup');
  const hp = r.p.hp;
  tick(0.09);
  assert.deepEqual([r.turn, r.p.rang, r.p.kills, r.score, r.p.hp], [2, 0, 1, 6, hp]);
  assert.equal(r.throwAim, false);
  assert.ok(snake.hp <= 0);
  assert.equal(r.pops.length, 1);
  key('KeyP');
  tick(10);
  assert.equal(r.pops.length, 1, 'popup clock freezes while paused');
  key('KeyP');
  tick(tuning.popDurationSec - 0.001);
  assert.equal(r.pops.length, 1);
  tick(0.002);
  assert.equal(r.pops.length, 0);
  assert.deepEqual([r.turn, r.p.kills, r.score], [2, 1, 6]);
});

test('switching off the guide and motion keeps combat but removes shake, flashes and flying effects', t => {
  motionPreference.matches = true;
  motionPreference.dispatchEvent(new Event('change'));
  tuning.throwGuideEnabled = false;
  t.after(() => {
    tuning.throwGuideEnabled = true;
    motionPreference.matches = false;
    motionPreference.dispatchEvent(new Event('change'));
  });
  const r = start();
  const bear = makeMonster('dropbear', 11, 10);
  const snake = makeMonster('snake', 8, 10);
  r.level.monsters.push(bear, snake);
  key('KeyF');
  tick(0.01);
  assert.deepEqual(draws, []);
  key('ArrowLeft');
  tick(0.01);
  assert.equal(r.p.kills, 1);
  assert.equal(bear.asleep, false);
  assert.equal(r.shakeUntilSec, 0);
  assert.equal(r.flashAtSec, -Infinity);
  assert.equal(snake.flash, -Infinity);
  assert.equal(r.fx.length, 0);
});

test('a blocked chuck costs nothing and waiting cancels a queued throw', () => {
  const r = start();
  r.level.m[idx(11, 10)] = WALL;
  key('KeyF');
  key('KeyD');
  assert.deepEqual([r.throwAim, r.turn, r.p.rang], [true, 0, 1]);
  key('Space');
  key('Space');
  key('KeyF');
  key('KeyA');
  key('Space');
  tick(0.5);
  assert.deepEqual([r.throwAim, r.turn, r.p.rang], [false, 1, 1]);
});
