// A descent course: a scale-invariant curve from orbit down to a site.
// Progress is measured in l = ln(scale in metres), falling as you descend.
import { T } from './tuning.js';
import { DEG, lerp, smooth, sub, madd, cross, len, norm, surface, headingDir, travel, dirDeg, geodetic } from './geo.js';
import { rng } from './noise.js';
import { R } from './rules.js';

export function makeCourse(site, seed) {
  const rand = rng(seed);
  const n0 = dirDeg(site.lat, site.lon);
  const l1 = Math.log(site.range * T.courseEndRatio), l0 = Math.log(T.courseStartM);
  const spin = (rand() < 0.5 ? -1 : 1) * lerp(0.6, 1.3, rand());
  const phase = rand() * 6.283;
  const h1 = site.heading * DEG, span = l0 - l1, s1 = Math.exp(l1);
  // End on the site's own viewing line.
  const te = site.tilt * DEG;
  const endUp = Math.cos(te), endBack = Math.sin(te);

  const shape = (l) => {
    const u = (l0 - l) / span, s = Math.exp(l);
    const k = smooth(0.15, 1.0, u);
    // ratios of height and setback to scale
    const upR = lerp(T.courseUpRatio, endUp, k), backR = lerp(T.courseBackRatio, endBack, k);
    const rem = Math.max(0, 1 - u);
    const head = h1 + spin * rem * rem + 0.18 * Math.sin(u * 8 + phase) * rem * smooth(0, 0.3, u + 0.1);
    return { u, s, upR, backR, head };
  };
  const at = (l) => {
    const { s, upR, backR, head } = shape(l);
    const f = headingDir(n0, head);
    const n = travel(n0, f, -backR * s);
    const g = site.elev * (1 - smooth(Math.log(30000), Math.log(500000), l));
    return surface(n, g + upR * s);
  };
  // Orthonormal cross-section at l.
  const section = (l) => {
    const e = 0.03, p = at(l), sh = shape(l);
    const t = norm(sub(at(l - e), at(l + e)));
    const up = geodetic(p).n;
    const f = headingDir(up, sh.head);
    let r = cross(t, up);
    r = norm(len(r) < 0.05 ? cross(f, up) : r);
    return { p, t, r, u: cross(r, t), s: sh.s, up, f, head: sh.head };
  };

  const gates = [];
  let a = 0, b = 0, ang = rand() * 6.283;
  const first = l0 - T.courseLeadLog, last = l1 + T.courseTailLog;
  const gap = (first - last) / (R.gates - 1);
  // Longest hop a pilot can comfortably make between gates.
  const pace = span / T.diveCruiseSec;
  const reach = (T.steerPerSec * gap) / pace;
  for (let i = 0; i < R.gates; i++) {
    const k = i / (R.gates - 1), l = first - gap * i;
    const amp = T.gateSpreadRatio;
    const step = reach * (i === 0 ? 0.22 : lerp(0.3, 0.5, k) * lerp(0.85, 1.15, rand()));
    ang += (rand() < 0.5 ? -1 : 1) * lerp(0.9, 2.2, rand());
    let best = null;
    for (let tries = 0; tries < 12; tries++) {
      const an = ang + tries * 0.55;
      const na = a + Math.cos(an) * step, nb = b + Math.sin(an) * step * 0.8;
      const m = Math.hypot(na, nb / 0.72);
      if (!best || m < best[2]) best = [na, nb, m, an];
      if (m <= amp) { best = [na, nb, m, an]; break; }
    }
    [a, b, , ang] = best;
    const S = section(l);
    // keep low gates clear of the ground
    const floor = -Math.max(0.04, shape(l).upR * 0.3);
    if (b < floor) b = floor + (floor - b) * 0.5;
    const rad = S.s * T.gateRadiusRatio * lerp(1.3, 1, smooth(0, 0.6, k));
    gates.push({ i, l, a, b, rad, S, c: offset(S, a, b) });
  }
  return { site, seed, n: n0, l0, l1, s1, span, pace, gates, at, section, upR: (l) => shape(l).upR, target: surface(n0, site.elev) };
}
export const offset = (S, a, b) => madd(madd(S.p, S.r, a * S.s), S.u, b * S.s);

// Suggested line through the gates, for guides and AI pilots.
export function lineAt(course, l) {
  const G = course.gates;
  if (l >= G[0].l) { const k = smooth(course.l0, G[0].l, l); return [G[0].a * k, G[0].b * k]; }
  for (let i = 0; i < G.length - 1; i++) {
    if (l >= G[i + 1].l) {
      const k = (G[i].l - l) / (G[i].l - G[i + 1].l), e = k * k * (3 - 2 * k);
      return [lerp(G[i].a, G[i + 1].a, e), lerp(G[i].b, G[i + 1].b, e)];
    }
  }
  const L = G[G.length - 1], k = 1 - smooth(L.l, course.l1, l);
  return [L.a * k, L.b * k];
}
