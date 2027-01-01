// Hand-built strips of course for exercising one rule at a time.
import { Course, LOOP, VEHICLES } from '../../games/frog-crossing/src/course.js';
import { World } from '../../games/frog-crossing/src/sim.js';
import { T } from '../../games/frog-crossing/src/tuning.js';

export const grass = (extra = {}) => ({ type: 'grass', blocks: [], items: [], speed: 0, dir: 0, ...extra });
// `at` is where each item's centre sits at t = 0.
const off = x => (((x + LOOP / 2) % LOOP) + LOOP) % LOOP;
export const road = (cars = [], { speed = 2, dir = 1 } = {}) => ({
  type: 'road', style: 'mixed', dir, speed, pulse: null,
  items: cars.map(([kind, at], i) => ({ kind, len: VEHICLES[kind].len, tall: VEHICLES[kind].tall, off: off(at), i, tint: 0 })),
});
export const river = (logs = [], { speed = 1, dir = 1 } = {}) => ({
  type: 'river', style: 'logs', dir, speed, pulse: null,
  items: logs.map(([len, at, extra], i) => ({ kind: 'log', len, off: off(at), i, tint: 0, dive: null, ...extra })),
});
export const pond = (xs = [], sink = false) => ({
  type: 'pond', items: [], speed: 0, dir: 0, pads: xs.map((x, i) => ({ kind: 'pad', x, len: 1, i, sink, tint: 0 })),
});
export const rail = (extra = {}) => ({ type: 'rail', dir: 1, cars: 3, carLen: 3.2, len: 9.6, period: 8, phase: 0, speed: 34, items: [], ...extra });

export function strip(rows, { x = 0, row = 1, heron = false, t = 0 } = {}) {
  const course = new Course(1);
  const lanes = [];
  for (let i = 0; i < 400; i++) {
    const src = rows[i] ?? grass();
    const lane = { flies: [], anchor: null, ...src, row: i, stage: Math.floor(i / T.stageRows), biome: 0, seed: i };
    lane.flies = lane.flies.map((f, k) => ({ kind: 'fly', ...f, row: i, id: i * 8 + k }));
    if (lane.anchor) lane.anchor = { row: i, ...lane.anchor };
    lanes.push(lane);
  }
  const real = course.row.bind(course);
  course.row = i => (i < 0 ? real(i) : lanes[i]);
  const events = [];
  const world = new World(course, { t, onEvent: e => events.push(e) });
  const frog = world.add({ x, row, heron });
  const run = (sec, dt = T.stepSec) => { for (let n = Math.round(sec / dt); n > 0; n--) world.step(dt); };
  const of = type => events.filter(e => e.type === type && e.frog === frog);
  return { course, world, frog, run, events, of, lanes };
}
