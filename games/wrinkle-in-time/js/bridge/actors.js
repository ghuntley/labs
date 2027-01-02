// The actor seam over the game's own skinned cast.
import { loadBody, loadClips, Figure } from '../gfx/actors.js';

// One person or creature. The game may keep its own notes on this object.
export class LegacyActor {
  constructor(f) { this.host = f; this.root = f.root; this.eyeH = f.eyeH; this.height = f.height; }
  get ready() { return this.host.init; }
  update(dt, s) { this.host.update(dt, s); }
  act(clip) { this.host.act(clip); }
  // ghost, taken, aura, dissolve, pulse: 0..1. auraColor: a colour.
  set(state, v) {
    const f = this.host;
    if (state === 'auraColor') { f.u.uAura.value.set(v); }
    else if (state === 'ghost' || state === 'taken' || state === 'aura' || state === 'dissolve' || state === 'pulse') f[state] = v;
  }
  // A named point on the body in its own space, such as `seat`.
  mark(name) { return this.host.def.marks?.[name]; }
  headPos(out) { return this.host.headPos(out); }
  // Snap to the next pose after a cut or a teleport.
  reset() { this.host.init = false; }
  dispose() { this.host.dispose(); }
}

export class LegacyActors {
  constructor() { this.bodies = {}; }
  async load(names) { await Promise.all([loadClips(), ...[...names].map(async n => { this.bodies[n] = await loadBody(n); })]); }
  has(name) { return !!this.bodies[name]; }
  create(name, o = {}) { const d = this.bodies[name]; return d ? new LegacyActor(new Figure(d, o)) : null; }
}
