// Resting shape of a rope bridge. Pure maths, safe to import from simulation code
// so that walkers stand exactly where fx.bridge() draws the planks.
//   const S = span({ from, to, sag, width });
//   S.heightAt(u)        deck height at u 0..1
//   S.pointAt(u, side)   [x, y, z], side in metres to the left of travel
//   S.project(pos)       { u, side } for a world point
//   S.colliders()        ramp colliders that follow the deck
export function span(o) {
  const a = o.from, b = o.to, dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz) || 1e-3;
  const fx = dx / len, fz = dz / len, sag = o.sag ?? len * .06, width = o.width || 2;
  const heightAt = u => a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u);
  const pointAt = (u, side = 0) => [a[0] + dx * u + fz * side, heightAt(u), a[2] + dz * u - fx * side];
  const project = p => { const x = p[0] - a[0], z = p[p.length - 1] - a[2]; return { u: (x * fx + z * fz) / len, side: x * fz - z * fx }; };
  const yaw = Math.atan2(fx, fz);
  function colliders(n = Math.max(4, Math.ceil(len / 2)), extra = {}) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n, y0 = heightAt(u0), y1 = heightAt(u1), c = pointAt((u0 + u1) / 2), rise = Math.abs(y1 - y0), l = len / n + .05;
      out.push(rise < .01 ? { box: [c[0], y0 - .1, c[2], width, .2, l], yaw, surface: 'wood', nocam: true, ...extra }
        : { ramp: [c[0], Math.min(y0, y1), c[2], width, rise, l], yaw: y1 > y0 ? yaw : yaw + Math.PI, surface: 'wood', nocam: true, ...extra });
    }
    return out;
  }
  return { from: a, to: b, len, sag, width, dir: [fx, 0, fz], left: [fz, 0, -fx], yaw, heightAt, pointAt, project, colliders };
}
// Share of a heave centred on `c` felt at `u`; `w` is its reach as a share of the span.
export const heaveK = (u, c, w) => { const d = (u - c) / w; return Math.exp(-d * d) * Math.min(1, 12 * u * (1 - u)); };
