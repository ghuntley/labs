// Carries what core/engine.js `fallbackToGL` leaves out from a failed gpu engine to its gl successor,
// and records which systems came across in `next.fallback`.

const LIGHT_FIELDS = ['position', 'direction', 'color', 'world', 'worldDir', 'intensity', 'range', 'radius', 'angle', 'penumbra', 'enabled', 'shadow', 'priority', 'baked', 'specular', 'diffuse', 'volumetric', 'power', 'removed', 'desc', 'source'];
const ITEM_FIELDS = ['enabled', 'intensity', 'strength', 'density', 'priority'];

const nameOf = (s, services) => Object.keys(services).find(k => services[k] === s) || (typeof s.name === 'string' && s.name) || (s.constructor && s.constructor !== Object ? s.constructor.name : 'system');

// Makes an old handle drive its replacement.
function link(old, next, fields, state) {
  for (const f of fields) if (f in old && f in next) Object.defineProperty(old, f, { get: () => next[f], set: v => { next[f] = v; }, enumerable: true, configurable: true });
  for (const m of ['set', 'lookAt', 'refresh']) if (typeof next[m] === 'function') old[m] = (...a) => { next[m](...a); return old; };
  old.remove = old.dispose = () => { if (!state.teardown) next.remove?.(); };
}

// Call before core.fallbackToGL(). Returns the hooks to run around it.
export function prepareHandover(owner, engine, reason) {
  const services = { ...engine.services }, systems = [...engine.systems], items = [...engine.journal.items];
  const state = { teardown: false, map: new Map(), report: null };
  const moved = new Set(systems.filter(s => typeof s.rebuild === 'function'));
  engine.journal.items.clear();

  // Runs ahead of every system's rebuild.
  const first = {
    rebuild(next) {
      for (const { kind, desc, h } of items) {
        if (h.removed) continue;
        const n = next[kind](h.source || h.src || desc);
        if (kind === 'addLight') {
          n.position.copy(h.position); n.direction.copy(h.direction); n.color.copy(h.color);
          for (const f of ['intensity', 'range', 'radius', 'angle', 'penumbra', 'enabled', 'priority']) n[f] = h[f];
          link(h, n, LIGHT_FIELDS, state);
        } else {
          for (const f of ITEM_FIELDS) if (typeof h[f] !== 'object' && f in h && f in n) n[f] = h[f];
          link(h, n, ITEM_FIELDS, state);
        }
        state.map.set(h, n);
      }
      // A light provider of a module that stays behind would keep answering for the dead engine.
      if (next.light && next.light === engine.light && !moved.has(next.light) && (systems.includes(next.light) || Object.values(services).includes(next.light))) next.light = null;
      if (owner.focus) next.setFocus(owner.focus);
      if (owner.subjects.length) next.setSubject(owner.subjects, { weight: owner.subjectW, radius: owner.subjectR });
      if (owner.scale !== (engine.options.scale || 1)) next.impl.setScale?.(owner.scale);
      const report = state.report = next.fallback = {
        from: 'gpu', reason: String(reason), rebuilt: [], notRebuilt: [],
        // The replacement of a light, probe, volume or reflector handle taken before the fallback.
        handle: h => state.map.get(h) || h,
      };
      const sort = () => {
        report.rebuilt.length = report.notRebuilt.length = 0;
        const seen = new Set();
        for (const s of systems) {
          const name = nameOf(s, services); seen.add(name);
          (moved.has(s) || (name in services && next.services[name]) ? report.rebuilt : report.notRebuilt).push(name);
        }
        for (const name in services) if (name !== 'render' && name !== 'webgpu' && !seen.has(name)) (next.services[name] ? report.rebuilt : report.notRebuilt).push(name);
      };
      sort(); state.sort = sort;
    },
  };
  engine.systems.unshift(first);
  return {
    // After systems rebuilt and the 'fallback' event fired, before the host's onFallback.
    before() { engine.remove(first); state.sort?.(); },
    // A system that moved itself may still be disposed with the old engine; that must not remove its lights.
    after() {
      for (const s of engine.systems) {
        if (!moved.has(s) || typeof s.dispose !== 'function') continue;
        const d = s.dispose; s.dispose = function () { state.teardown = true; try { return d.call(this); } finally { state.teardown = false; } };
      }
    },
  };
}
