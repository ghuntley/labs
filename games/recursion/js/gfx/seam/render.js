// The one place a renderer is made. The view and the courses use only what is listed here.
//
// state      canvas, tier, q (QUALITY entry), backend, cw, ch, cam (PerspectiveCamera), fx (post channels)
// frame      resize(w, h, dpr)  render(dt)  setScale(dyn)  fixScale(s)  setTime(t)  cut()  dispose()
// stage      add(object)  setLook(look)  setLamps(list)  carry(list)  setClip(near, far)  thicken(k)
//            focus(point)  trim()
// output     stats()  capture(type, quality)  portrait(actor, opens) -> [CanvasTexture]
import { Renderer, gpuName } from '../renderer.js';

// Name of the graphics device, or null when nothing can draw.
export { gpuName };

// o: { fixed } for frame-by-frame capture.
export async function createRenderer(canvas, tier, o = {}) {
  return new Renderer(canvas, tier, o);
}
