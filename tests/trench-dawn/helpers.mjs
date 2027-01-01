import { Watch } from '../../games/trench-dawn/js/sim.js';
import { Bot } from '../../games/trench-dawn/js/bot.js';
import { Link } from '../../games/trench-dawn/js/link.js';

export const DT = 1 / 30;

// An empty night with the sentry on the fire step.
export function quiet(o = {}) {
  const w = new Watch({ seed: 7, calm: true, ...o });
  w.p.up = true; w.p.stance = 1; w.phantomT = 1e9;
  for (const m of Object.values(w.men)) m.fireT = 1e9;
  return w;
}

export function run(w, sec, each) {
  const seen = [];
  for (let i = 0, n = Math.round(sec / DT); i < n && !w.over; i++) {
    each?.(w);
    w.step(DT);
    if (w.events.length) seen.push(...w.events.splice(0));
  }
  return seen;
}

// Turn, then carry an action through.
export function perform(w, face, id) {
  w.cmd('face', face);
  run(w, 0.6);
  const a = w.actions().find(a => a.id === id);
  if (!a || !w.cmd('act', id)) return false;
  for (let i = 0; i < 600 && w.p.act?.id === id && isFinite(a.hold); i++) w.step(DT);
  return true;
}

export const aimAt = t => ({ dir: Watch.dirTo(t.x, t.y, t.z) });

export function raider(w, { x = 0, z = -15, state = 'rush', resolve = 1, n = 1 } = {}) {
  const raid = w.spawnRaid({ n, resolve, near: true });
  const list = w.raiders.filter(e => e.raid === raid);
  list.forEach((e, i) => Object.assign(e, { x: x + i * 3, z, tx: x + i * 3, state, t: 5, bomber: false }));
  return list[0];
}

export function playNight(seed, o = {}, watch = {}) {
  const w = new Watch({ seed, ...watch }), b = new Bot(w, { seed, ...o }), l = new Link(w);
  const types = new Map();
  while (!w.over) {
    b.update(DT); w.step(DT); l.step(DT);
    for (const e of w.events) types.set(e.type, (types.get(e.type) ?? 0) + 1);
    w.events.length = 0;
    o.each?.(w);
  }
  return { w, types };
}
