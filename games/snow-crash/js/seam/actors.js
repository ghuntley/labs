// The one way the game gets people. Nothing here knows this game's cast, so
// another game on the same rig can take this file and the actor behind it.
//
// An actor offers:
//   root                          Object3D on the floor, facing +z
//   name, o, def                  body id, the options it was made with, { leg, eye: [x, y, z], top, female }
//                                 Callers may hang their own fields on an actor (who, names, c, acc...).
//   set(clip, fade)               looping base clip
//   play(clip, { dur, hit, fade, hold, upper, next, from, speed }) -> act { c: { name, d, hit }, t, rate, hold }
//   release(lead, rate)           lets a held wind-up go, `lead` seconds before contact
//   stop(fade), clip(name) -> { name, d, hit }, act (the same object play returned), fade (0..1)
//   setPose(name, fade), pa       procedural pose and its parameters
//   speed, gait, over, rate       locomotion in m/s (negative backs up), a forced gait clip, an upper-body loop, playback rate
//   acc                           seconds not yet animated, kept for callers that skip frames
//   lookT, talkT, mouth           head turn in radians, speaking 0..1, loudness 0..1 or null
//   line                          { id, t } of the recorded line being spoken, t in seconds, or null
//   hold(obj, side, o), drop(side), attach(obj, bone, pos, rot), bone(name)
//   ikTo(limb, x, y, z, w, pole)  limb 'L' 'R' 'fL' 'fR', in root space; returns { w } to adjust later
//   flash                         a hit flash that decays by itself
//   warn(r, g, b)                 a held glow, for telegraphs
//   glitch, ghost, shown          surface states and whether the body is drawn
//   update(dt), dispose()
// Options: seed, idle, shadow, scale, tint, bw, ghost, glitch.
// Bone names are those of the 27-bone rig; callers use 'head', 'upper' and 'handL'.
import { Actor, LIB, loadBody, loadClips, trimBodies } from '../gfx/actors.js';

const legacy = {
  loadClips, loadBody, trimBodies,
  has: name => LIB.bodies.has(name),
  create: (name, o) => new Actor(name, o),
};
let backend = legacy;

// Swap in another implementation with the same five members. Returns the previous one.
export function useActors(next = legacy) { const prev = backend; backend = next; return prev; }

export const loadMotion = () => backend.loadClips();
export const loadActor = name => backend.loadBody(name);
export const hasActor = name => backend.has(name);
export const createActor = (name, o = {}) => backend.create(name, o);
// keep: Set of body ids still wanted.
export const trimActors = (keep, max) => backend.trimBodies(keep, max);
