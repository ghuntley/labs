// The one way the game gets a renderer. Everything outside js/gfx/ uses only
// the members listed here, so another renderer can take this one's place.
//
//   canvas, scene, cam                     the drawing surface, scene graph and camera
//   level, auto, q                         quality level in use, the level picked for this device,
//                                          and its budget { detail, dens, crowd, fx, ao, lamps }
//   setQuality(level), resize(w, h, dpr)
//   cssW, cssH, h                          size in CSS pixels and drawing height
//   dyn, fixed                             resolution scale, and a forced scale for capture
//   time                                   seconds, advanced by render(dt); settable
//   setMood(name, over), mood              sky, key light, fog and grade; mood.inside marks interiors
//   setBounce(color)                       tint of light returned by the ground
//   lightStage({ lights, bounds, haze, water, reflY, shadowR, group })
//                                          installs one set's static lights { x, y, z, c, r, k, p, fl, real }
//   makeWater({ amp, y, deep, shallow })   -> Object3D with userData.follow(cam)
//   extra                                  lights for this frame only, same shape
//   focus                                  point the shadows and nearest lights gather around
//   lens                                   { dist, depth, aperture, play }
//   fx                                     { blur, hurt, flash, fade, glitch, snow, mono, thermal, warp }
//   render(dt), onLost(fn)
import { Renderer } from '../gfx/renderer.js';

export { LEVELS } from '../gfx/quality.js';

// Resolves to a renderer, or rejects when the device cannot draw the game.
export async function createRenderer(canvas, level) {
  return new Renderer(canvas, level);
}
