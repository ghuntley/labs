import { smoke, wisp, sparks, light } from './common.js';
import { sprite, axial, distort, arr, add, mul, sub, norm, dot, len } from '../draw.js';
import { flicker } from '../util.js';

const R = {};

// radius = nozzle radius, length = plume length.
function thrust({ radius, length, color, color2, diamonds, flare, core, gain, smokeK = 0, sparksK = 0, power }) {
  return {
    loop: true, size: length, set: 'scifi', color, color2, aimed: true, localDir: [0, 0, -1], dir: [1, 0, 0], scaleByRadius: false, fadeIn: 0.2, fadeOut: 0.3,
    books: smokeK ? ['smoke_puff', 'smoke_wisp'] : [],
    build(e) {
      const r = (e.o.radius ?? radius * e.scale) / e.scale, L = (e.o.length ?? (e.o.radius ? e.o.radius * length / radius : length * e.scale)) / e.scale;
      e.dims = { r, L };
      const c = e.color, layers = [light({ color: c, intensity: power * (r / radius) ** 1.5, range: L * 3, offset: [0, L * 0.25, 0], flicker: 0.08, flickerRate: 2, radius: r })];
      if (sparksK) layers.push(sparks({ rate: sparksK, shape: 'disc', radius: r * 0.6, offset: [0, L * 0.3, 0], speed: [L * 2, L * 4], spread: 0.12, gravity: 0, drag: 1, life: [0.2, 0.5], size: [r * 0.12, r * 0.05], stretch: 0.02, inherit: 1 }));
      if (smokeK) {
        layers.push(smoke({ group: 'smoke', rate: 22 * smokeK, offset: [0, L * 0.6, 0], radius: r * 0.5, speed: [L * 1.5, L * 2.2], spread: 0.1, drag: 2.2, life: [1.5, 2.8], size: [r * 1.2, r * 5], color: [0.6, 0.58, 0.56], opacity: 0.5, tint: false, inherit: 0.6, fadeIn: 0.15 }));
        layers.push(wisp({ group: 'smoke', rate: 10 * smokeK, offset: [0, L * 0.5, 0], speed: [L * 1.5, L * 2], spread: 0.15, drag: 2.5, life: [0.4, 0.7], size: [r, r * 2.5], color: [0.5, 0.5, 0.5], opacity: 0.4, glow: 0.8, cool: 1.2, tint: false, inherit: 0.8 }));
      }
      return { layers };
    },
    draw(e, fx) {
      const th = (e.o.throttle ?? 1) * e.env; if (th <= 0.01) return;
      const { r, L } = e.dims, S = e.scale, p = arr(e.pos), d = arr(e.dir);
      const c2 = e.o.color != null && e.o.color2 == null ? mul(e.color, 0.7) : e.color2;
      const fl = 1 + 0.04 * flicker(e.age * 3, e.seed % 50), len_ = L * S * (0.25 + 0.75 * th) * fl, R0 = r * S;
      const g = gain * e.intensity, W = R0 * (2.2 + flare * 1.5);
      const end = add(p, d, len_);
      // seen end-on the axial card thins out, so a round glow takes over
      const toC = sub(fx.cam.pos, p), facing = Math.abs(dot(norm(toC), d)), side = 1 - facing ** 8;
      const cc2 = [...mul(c2, g * fx.light.emit), core];
      axial(fx, 'plume', p, end, W, mul(e.color, g), side * e.opacity, e.age, 0.4 + 0.6 * th, [e.seed % 10, diamonds, R0 / W, flare], cc2);
      sprite(fx, 'glow', add(p, d, R0 * 0.3), R0 * (1.6 + facing * 1.5), e.color, th, { gain: g * (0.6 + facing * 1.5), hot: 0.9 });
      sprite(fx, 'halo', add(p, d, len_ * 0.2), R0 * 5 + len_ * 0.3, c2, th * 0.7, { gain: 0.25 * g, hot: 0 });
      if (facing > 0.8) for (let i = 1; i < 5; i++) sprite(fx, 'glow', add(p, d, len_ * i / 6), R0 * (1.5 + i * 0.3), i < 2 ? e.color : c2, (facing - 0.8) * 5 * th, { gain: g * 0.5 / i, hot: 0.5 });
      distort(fx, 'haze', add(p, d, len(sub(end, p)) * 0.9), R0 * 3, 0.8 * th, 1, [e.seed % 10, 2, 1.5]);
    },
  };
}
R.thrust = thrust({ radius: 0.4, length: 4, color: [0.35, 0.6, 1], color2: [0.9, 0.4, 0.25], diamonds: 5, flare: 0.5, core: 1, gain: 2.2, sparksK: 10, power: 30 });
R.thrust_ion = thrust({ radius: 0.4, length: 3, color: [0.2, 0.5, 1], color2: [0.3, 0.2, 1], diamonds: 0, flare: 0.2, core: 0.8, gain: 1.8, power: 20 });
R.thrust_rocket = thrust({ radius: 0.5, length: 8, color: [1, 0.55, 0.2], color2: [1, 0.25, 0.05], diamonds: 4, flare: 1.2, core: 1.3, gain: 2.5, smokeK: 1, sparksK: 30, power: 120 });

export default R;
