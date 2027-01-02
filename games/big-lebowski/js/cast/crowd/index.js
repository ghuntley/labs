// Background crowds: many cheap, varied people drawn together.
// The stage loads this for every scene as a graphics module (see app/stage.js), before the set's and the scene's own.
// Scenes ask for crowds with `crowd: [...]` on the scene or `g.x.crowd` on the set, and may change `g.vars.crowd`.
// Scene modules may also call make(S, spec) themselves.
//
// spec: { kind: 'alley' | 'party' | 'audience' | 'diner' | 'shoppers' | 'street' | 'chorus', n, area: [x0, z0, x1, z1],
//         at: [places], path: [places], models: [...], moves: [...], seed, ... }

// Returns { root, update(dt), set(params), dispose() } or null when crowds are unavailable.
export async function make(S, spec) { return null; }

export default function crowdView(S, g) {
  const list = [];
  return {
    list,
    get(id) { return list.find(c => c.id === id) || null; },
    async load() { for (const spec of [].concat(g.sc.crowd ?? g.x.crowd ?? []).filter(Boolean)) { const c = await make(S, spec); if (c) list.push(c); } },
    update(dt) { for (const c of list) c.update?.(dt, S, g); },
    dispose() { for (const c of list) c.dispose?.(); list.length = 0; },
  };
}
