// Builds a headless game with one open-ended beat for combat tests.
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { makeEnv } from '../../../games/the-matrix/core/headless.js';

export const FLAT = { id: 'flat', look: 'neutral', bounds: [-60, -10, -60, 60, 40, 60], floor: 0, colliders: [], anchors: { start: [0, 0, 0, 0], near: [0, 0, 1.5, Math.PI], mid: [0, 0, 5, Math.PI], far: [0, 0, 14, Math.PI] } };

export async function setup(o = {}) {
  const set = { ...FLAT, ...(o.set || {}), id: 'flat' };
  const g = new Game(makeEnv({ sets: { flat: set } }), { headless: true, quiet: true, seed: o.seed ?? 7, difficulty: o.difficulty ?? 1, auto: !!o.auto, quick: !!o.quick });
  const events = [];
  const ev = g.event.bind(g); g.event = (t, d) => { const e = ev(t, d); if (t !== 'sfx' && t !== 'fx' || o.all) events.push(e); return e; };
  let result;
  await g.start({ id: 'test', lines: {}, beats: [{ id: 'b', set: 'flat', async run(g) {
    g.hero(o.cast || 'neo', o.at || 'start', { kit: o.kit ?? 'hero', ...(o.hero || {}) });
    if (o.run) result = await o.run(g);
    if (o.fight) { result = await g.fight(o.fight); if (o.endAfter) return; }
    await g.until(() => false);
  } }] });
  await g.advance(1);
  const h = {
    g, c: g.combat, p: g.player, events, get result() { return result; },
    of: t => events.filter(e => e.type === t),
    async run(sec, each) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { each?.(i); g.step(1 / 60); await flush(); if (g.error) throw g.error; } },
    async until(fn, max = 10) { for (let i = 0; i < max * 60; i++) { if (fn()) return true; g.step(1 / 60); await flush(); if (g.error) throw g.error; } return !!fn(); },
    async tap(k, wait = 0) { g.input.tap(k); await h.run(1 / 60); if (wait) await h.run(wait); },
    foe(d = {}) { return g.combat.spawnFoe({ type: 'thug', at: [0, 0, 1.3], ...d }); },
    dummy(d = {}) { const e = h.foe({ hp: 500, ...d }); e.f.t = 1e9; e.f.anchored = true; return e; },
  };
  return h;
}

// An encounter that never ends on its own.
export const open = (o = {}) => ({ foes: [], until: () => false, ...o });
