// Runs the machines of the current set: the automatic swarm, shared lighting inputs, cleanup.
import { updateEnv } from './material.js';
import { FOG } from './fx.js';
import { trim, useAssets, loadModel, loadMaps, loadDetail } from './kit.js';
import { createSwarm, controls } from './swarm.js';
import { TUNE, budgetFor } from './tuning.js';
import { windowStage, WINDOWS } from './window.js';

const AUTO = new Set(['sewer']);

export function create(V) {
  const R = V.R; useAssets(R);
  let auto = null, gen = -1, manual = [], seen = null, seenGen = -1;
  const driven = new Map(); // directly created models -> the set they live in

  const drop = () => { auto?.dispose(); auto = null; for (const s of manual) s.dispose(); manual = []; };
  const ctl = g => {
    // g.swarm belongs to the beat that set it
    if (g.swarm !== seen) { seen = g.swarm; seenGen = g.gen; }
    if (g.swarm != null && seenGen !== g.gen) return g.fin && g.fin.gen === g.gen ? g.fin.swarm ?? null : null;
    return controls(g);
  };

  const api = {
    /** Start a swarm in the current set. See README.md. */
    swarm(o = {}) { const s = createSwarm(V, o); manual.push(s); return s; },
    get current() { return auto || manual[0] || null; },
    adopt(s) { s.owned = true; manual.push(s); },
    drive(f) { driven.set(f, V.root); },
    undrive(f) { driven.delete(f); },
    async preload(ch, sets) {
      if (!sets.some(s => s.id === 'sewer' || Object.values(s.props || {}).some(p => p.model === 'sentinel' || p.model === 'neb'))) return;
      const full = budgetFor(R.q).level < 2;
      await Promise.all([loadModel(R, 'sentinel'), loadMaps(R, 'sentinel_far', { needN: true }), loadModel(R, 'neb'), loadMaps(R, full ? 'neb' : 'neb_far', { needN: true }),
        ...(full ? [loadMaps(R, 'sentinel'), loadMaps(R, 'tent_a', { repeat: true }), loadDetail(R), loadDetail(R, 'plating')] : [])]);
    },
    async apply(ctx, S) {
      if (!WINDOWS[ctx.def.id]) return null;
      const { sentinels } = await import('./sentinel.js');
      return windowStage(ctx, S, sentinels);
    },
    event(e, g) {
      if (e.type === 'beatReset') { drop(); return; }
      const o = e.type === 'fx' && e.name === 'emp' ? e.o || {} : e.type === 'call' && e.name === 'emp' ? e.args || {} : null;
      if (o) for (const s of [auto, ...manual]) s?.kill(o.pos, { delay: o.charge ?? 0 });
    },
    update(dt, rdt, g) {
      updateEnv(R); FOG.value = R.fxLight?.fogDensity || 0;
      for (const [f, home] of driven) if (home === V.root) f(dt);
      if (g.gen !== gen) { gen = g.gen; auto?.dispose(); auto = null; }
      const c = ctl(g);
      if (c === false) { if (auto) { auto.dispose(); auto = null; } }
      else if (!auto) {
        let n = 0; if (AUTO.has(g.setId)) for (const p of g.props.values()) if (p.model === 'sentinel' && p.visible && p.data?.swarm !== false) n++;
        if (n >= TUNE.swarmMin || (c && typeof c === 'object' && (c.pos || c.target || c.path || c.on))) auto = createSwarm(V, c || {});
      } else if (c) auto.set(c);
      auto?.update(dt);
      for (const s of manual) if (!s.owned) s.update(dt);
    },
    clear() { drop(); gen = -1; },
    async settle() { await Promise.all([auto, ...manual].filter(Boolean).map(s => s.settle())); },
    trim() { trim(R.q.keep ?? 1); },
  };
  return api;
}
