// What each quality level affords, and the layers objects are drawn on.
// ao, contact, vol, dof: sample counts. lamps: lights that glow in the air. dofPlay: depth of field during play.
// look: parallax steps, parallax range (m), relief shadow steps, bevelled boxes, shading tier, dressing density
export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.3e6, msaa: 0, bloom: 0, ao: 0, rays: 0, vol: 0, lamps: 0, dof: 0, flare: 0, blur: 0, shadow: 0, refl: 0, fx: 0.3, detail: 0, maps: 0, aniso: 1, fxaa: false, lights: 1, crowd: 0.3, tex: 256, dens: 0.4, look: [0, 0, 0, 0, 0, 0.25] },
  low: { name: 'Low', scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, ao: 6, aoDiv: 3, contact: 0, gi: 0, rays: 0, vol: 0, lamps: 4, dof: 8, dofPlay: 0, flare: 0, blur: 0, shadow: 1024, refl: 0, fx: 0.5, detail: 0, maps: 256, aniso: 2, lights: 2, crowd: 0.5, tex: 512, dens: 0.6, look: [6, 10, 0, 300, 1, 0.5] },
  medium: { name: 'Medium', scale: 1, maxPx: 1.5e6, msaa: 0, bloom: 5, ao: 8, contact: 6, gi: 0, rays: 0, vol: 10, lamps: 8, dof: 12, dofPlay: 0, flare: 1, blur: 1, shadow: 2048, refl: 0.35, fx: 0.8, detail: 1, maps: 512, aniso: 4, lights: 4, crowd: 0.8, tex: 1024, dens: 0.85, look: [12, 18, 3, 1200, 2, 0.8] },
  high: { name: 'High', scale: 1, maxPx: 2.3e6, msaa: 4, bloom: 6, ao: 10, contact: 10, gi: 1, rays: 1, vol: 16, lamps: 12, dof: 20, dofPlay: 1, flare: 1, blur: 1, shadow: 2048, refl: 0.5, fx: 1, detail: 1, maps: 512, aniso: 8, lights: 6, crowd: 1, tex: 1024, dens: 1, look: [24, 35, 6, 4000, 3, 1] },
  ultra: { name: 'Ultra', scale: 1.25, maxPx: 4.2e6, msaa: 4, bloom: 6, ao: 14, contact: 14, gi: 1, rays: 1, vol: 24, lamps: 16, dof: 28, dofPlay: 1, flare: 1, blur: 1, shadow: 4096, refl: 0.7, fx: 1.3, detail: 1, maps: 512, aniso: 16, lights: 8, crowd: 1.3, tex: 1024, dens: 1.2, look: [32, 50, 10, 8000, 3, 1.3] },
};
export const LEVELS = Object.keys(QUALITY);
export const NOREFL = 1; // layer hidden from reflections
