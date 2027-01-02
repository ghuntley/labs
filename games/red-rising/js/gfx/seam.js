// The narrow interface between a game's view and whatever draws it.
// Nothing here belongs to one game: left-hand-of-darkness, time-enough-for-love and feed share
// this engine and can take this file unchanged. A backend is a plain object with five parts.
//
// renderer   prepare?(canvas, level, opts) -> Promise   async setup before create (kit engine, WebGPU)
//            create(canvas, level) -> Renderer
//   Renderer { canvas, scene, cam, q: { detail, fx, ... }, level, auto, dyn, fixed, time, engine?,
//              resize(w, h, dpr), setQuality(level), render(dt, focus),
//              screen(s)            per-frame post: { blur, hurt, flash, fade, shift, focus, dof, ...per game }
//              flashColor(c), faceKey(k), hasFaceKey, shadowed,
//              subject(pos), cutaway(x, y, z, k),
//              carry(color, i, range) -> Vector3 to move, flashLight(pos, color, i, range, life),
//              cut?()               the camera jumped }
//
// materials  get(name, baked) -> Promise<Material>, use(m) -> m
//            model(name) -> Promise<def>, instance(def, opts) -> Object3D
//            trim(keep, budget), forget(), stale(before, after) -> bool, sweep(keep)
//
// actors     loadClips(), loadBody(name) -> Promise<def>, trimBodies(keep, max) -> names
//            figure(def, o) -> Figure, hasPose(name), hasClip(name)
//            loadBeast?(name) -> Promise<def>, beast?(def, o) -> Beast
//   Figure   { root, height, female, init, glow, update(dt, s), hit(k), worldOf(bone, out),
//              hold(obj, slot, kind), reach?(side, target), dispose() }      slot: 'hand' | 'shield'
//   s        { speed, clip, clipT, pose, k, ph, act, actT, key, move, wind, combat, crouch, air, fists, lean,
//              talk, emo, voice (loudness), line, lineT (id of the spoken line and seconds into it),
//              look, pitch, shut, walk, far }
//   Beast    { root, height, ph, graze, update(dt, speed), seat(figure), dispose() }
//
// effects    create(renderer) -> FX, ring() -> Object3D (unit radius, facing +z)
//   FX       { k, clear(), update(dt), emit, burst, puff, glowAt, wave, beam, decal, emitter, setWeather, shaft, breath,
//              event?(e, game) }    sees each game event before the view turns it into the calls above
//
// world      ready() -> Promise, stage(renderer, fx) -> Stage, contacts(scene) -> { begin, add, end }
//   Stage    { look, tagged, build(L, mood) -> Promise<bool>, setLook(mood), update(), clear() }

export const PARTS = {
  renderer: ['create'],
  materials: ['get', 'use', 'model', 'instance', 'trim', 'forget', 'stale', 'sweep'],
  actors: ['loadClips', 'loadBody', 'trimBodies', 'figure', 'hasPose', 'hasClip'],
  effects: ['create', 'ring'],
  world: ['ready', 'stage', 'contacts'],
};

const backends = new Map();
let active = null;

// Later backends may supply only some parts; the rest come from `base`.
export function register(name, parts, base) {
  const b = { ...(base ? backends.get(base) : {}), name };
  for (const k of Object.keys(PARTS)) b[k] = { ...(b[k] || {}), ...(parts[k] || {}) };
  for (const [k, need] of Object.entries(PARTS)) for (const f of need) if (typeof b[k][f] !== 'function') throw new Error(`backend ${name} lacks ${k}.${f}`);
  backends.set(name, b); active ||= b;
  return b;
}
export const names = () => [...backends.keys()];
export function select(name) { if (backends.has(name)) active = backends.get(name); return active; }
export const backend = () => active;

// The calls the view makes. Each goes to the backend in use.
export const prepare = (canvas, level, opts) => active.renderer.prepare?.(canvas, level, opts);
export const createRenderer = (canvas, level) => active.renderer.create(canvas, level);
export const createEffects = R => active.effects.create(R);
export const createRing = () => active.effects.ring();
export const createFigure = (def, o) => active.actors.figure(def, o);
export const createBeast = (def, o) => active.actors.beast(def, o);
export const loadClips = () => active.actors.loadClips();
export const loadBody = n => active.actors.loadBody(n);
export const loadBeast = n => active.actors.loadBeast(n);
export const trimBodies = (keep, max) => active.actors.trimBodies(keep, max);
export const hasPose = n => active.actors.hasPose(n);
export const hasClip = n => active.actors.hasClip(n);
export const material = (n, baked) => active.materials.get(n, baked);
export const useMaterial = m => active.materials.use(m);
export const model = n => active.materials.model(n);
export const instance = (def, o) => active.materials.instance(def, o);
export const trimModels = (keep, budget) => active.materials.trim(keep, budget);
export const forgetModels = () => active.materials.forget();
export const staleModels = (a, b) => active.materials.stale(a, b);
export const sweep = keep => active.materials.sweep(keep);
export const ready = () => active.world.ready();
export const createStage = (R, fx) => active.world.stage(R, fx);
export const createContacts = scene => active.world.contacts(scene);
