// The narrow interfaces between a game and whatever draws it. Nothing here knows about three.js
// or about one particular game, so the same file serves every game built on this engine.
//
// A backend is { name, prepare(canvas, o), renderer(canvas, level), actors(R), effects(R), scenery(R, fx), materials }.
// Colours are sRGB integers (0xffcc88) or THREE.Color. Distances are metres, times seconds.

export const SEAMS = {
  // One per canvas. `render` may be replaced by capture tools to step without drawing.
  renderer: {
    fields: ['canvas', 'scene', 'cam', 'q', 'level', 'auto', 'dyn', 'fixed', 'screen', 'backend'],
    // q: { fx, density, dof, detail }. screen: see makeScreen().
    calls: ['setQuality', 'resize', 'setScale', 'setComfort', 'render', 'cut', 'pulse', 'player', 'sky', 'flashLight', 'stats', 'capture', 'onLost'],
  },
  // Loads bodies ahead of time, then makes actors at once.
  actors: { fields: [], calls: ['load', 'has', 'create'] },
  // o: { scale, width, tint, ghost, aura, idle, walk, seed, shadow }
  // s: { speed, pose, seat, talk, mouth, line, face, mood, look, lookUp, lookAt, beat, pulse, asleep, fly, flap }
  //    line: { id, t, text, mood } while this actor speaks. lookAt: world point the head turns to.
  actor: { fields: ['root', 'eyeH', 'height', 'ready'], calls: ['update', 'act', 'set', 'mark', 'headPos', 'reset', 'dispose'] },
  materials: { fields: [], calls: ['surface', 'prop', 'instance', 'glow', 'plain', 'rope', 'release'] },
  effects: { fields: ['k'], calls: ['setQuality', 'emit', 'burst', 'puff', 'glowAt', 'wave', 'explode', 'beam', 'bolt', 'decal', 'emitter', 'setWeather', 'shape', 'alpha', 'spin', 'contact', 'release', 'clear', 'update'] },
  // Named parts of a place (a lift, a doorway, the colour of a room) are driven through set().
  scenery: { fields: ['env', 'flock', 'ready'], calls: ['build', 'setLook', 'show', 'update', 'dispose', 'has', 'set', 'get', 'rebase', 'lightning', 'outdoors'] },
};

// Members an object lacks for its seam.
export function missing(kind, o) {
  const S = SEAMS[kind]; if (!S) return [kind];
  return [...S.fields.filter(f => !(f in o)), ...S.calls.filter(c => typeof o[c] !== 'function')];
}

// Full-screen effects, written by the game each frame and read when the frame is drawn.
// Amounts are 0..1. Colours are linear [r, g, b]. Games add their own named channels in `extra`.
export function makeScreen(extra = []) {
  const s = {
    blur: 0, damage: 0, flash: 0, fade: 0, frost: 0, warp: 0, flat: 0, warm: 0,
    damageColor: [0.5, 0.02, 0.01], flashColor: [1, 1, 1],
    focus: { distance: 10, strength: 0, far: 0 }, // far: softening of the distance during play
  };
  for (const k of extra) s[k] = 0;
  return s;
}

// Lets another source answer for some names before the default one does.
// use((name, ...args) => value | undefined) returns a function that removes it. The newest answers first.
export function overrides(fallback) {
  const list = [];
  const get = (name, ...args) => {
    for (let i = list.length - 1; i >= 0; i--) { const v = list[i](name, ...args); if (v !== undefined) return v; }
    return fallback(name, ...args);
  };
  get.use = f => { list.push(f); return () => { const i = list.indexOf(f); if (i >= 0) list.splice(i, 1); }; };
  return get;
}

// Which line is being spoken and how far into it. The audio clock wins while that line is audible;
// otherwise the clock of the simulation, or one kept here.
export class Speech {
  constructor() { this.line = null; this.t = 0; this.out = { id: '', t: 0, text: '', mood: '', who: '' }; }
  // line: { v, t, m, w } or null. heard: { id, t } from the audio. known: seconds from the simulation.
  track(line, dt, heard, known) {
    if (!line) { this.line = null; this.t = 0; return null; }
    if (line !== this.line) { this.line = line; this.t = 0; } else this.t += dt;
    const o = this.out;
    o.id = line.v; o.text = line.t; o.mood = line.m; o.who = line.w;
    o.t = heard && heard.id === line.v ? Math.max(0, heard.t) : known ?? this.t;
    return o;
  }
}
