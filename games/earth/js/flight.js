// Van Wijk & Nuij, "Smooth and efficient zooming and panning" (2003).
// Produces the rise, cruise and descent arc between two views.
import { clamp } from './geo.js';

export function zoomPath(w0, w1, u1, rho = 1.4) {
  const r2 = rho * rho, r4 = r2 * r2;
  if (u1 < 1e-6 * Math.min(w0, w1) || u1 < 1e-3) {
    const S = Math.abs(Math.log(w1 / w0)) / rho;
    return { S, at: (t) => ({ u: u1 * t, w: w0 * Math.exp(Math.log(w1 / w0) * t) }) };
  }
  const b0 = (w1 * w1 - w0 * w0 + r4 * u1 * u1) / (2 * w0 * r2 * u1);
  const b1 = (w1 * w1 - w0 * w0 - r4 * u1 * u1) / (2 * w1 * r2 * u1);
  // asinh(-b) is the stable form of log(-b + sqrt(b*b+1))
  const q0 = Math.asinh(-b0), q1 = Math.asinh(-b1);
  const S = (q1 - q0) / rho;
  const c0 = Math.cosh(q0), s0 = Math.sinh(q0);
  return {
    S,
    at(t) {
      if (t <= 0) return { u: 0, w: w0 };
      if (t >= 1) return { u: u1, w: w1 };
      const s = rho * S * t;
      // w0*cosh(q0)/cosh(s+q0), arranged to avoid overflow
      const w = w0 * Math.exp(logCosh(q0) - logCosh(s + q0));
      const u = (w0 / r2) * (c0 * Math.tanh(s + q0) - s0);
      return { u: clamp(u, 0, u1), w };
    },
  };
}
const logCosh = (x) => { const a = Math.abs(x); return a + Math.log1p(Math.exp(-2 * a)) - Math.LN2; };

// Trapezoidal velocity profile with smooth ramps: zero speed at both ends.
export function flightEase(t, ramp = 0.22) {
  t = clamp(t, 0, 1);
  const v = 1 / (1 - ramp);
  const f = (x) => { const k = x / ramp; return v * ramp * (k * k * k - 0.5 * k * k * k * k); }; // integral of smoothstep
  if (t < ramp) return f(t);
  if (t > 1 - ramp) return 1 - f(1 - t);
  return v * (t - ramp / 2);
}
export function smootherstep(t) { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }
