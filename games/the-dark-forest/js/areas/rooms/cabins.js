// Light for the weightless interiors.
export function sphere(L, o, b, base) {
  base();
  const R = L.shellR, p = o.props || [];
  if (p.includes('stars')) return;
  const big = R > 20, dim = p.includes('dim');
  L.lights.length = 0;
  // the crown overhead is the key; the coves and screens fill from the sides
  L.light(R * 0.25, R * 0.72, R * 0.2, dim ? 0xffc890 : 0xf0f4ff, big ? 1400 : dim ? 22 : 60, R * 2.6, { at: [0, 0, 0], angle: 1.0 });
  L.light(-R * 0.6, -R * 0.25, -R * 0.3, dim ? 0x8060c0 : 0x70a8ff, big ? 500 : 14, R * 1.8, { shadow: false });
  if (!big) L.light(R * 0.55, -R * 0.1, -R * 0.45, dim ? 0xc08060 : 0x90c0ff, 10, R * 1.5, { shadow: false });
  L.field = { keyK0: 0.5, base: 0.2, top: 1.0, level: dim ? 0.4 : 0.5 };
}
export const looks = {
  sphere: { power: 1.2, az: 0.7, el: 1.1, exp: 0.9, amb: 0.8, hemi: 0.7, con: 1.12, vig: 0.5, dens: 0.002, fog: 0x30363e, zen: [0.8, 0.82, 0.86], hor: [0.55, 0.56, 0.58], ground: [0.2, 0.22, 0.26], bounce: 0x50586a, meter: [0.26, 0.6, -1, 1], bloom: 0.12 },
  'sphere.dim': { exp: 1.6, meter: [0.06, 0.6, -1, 1], sat: 0.95 },
  'sphere.assembly': { meter: [0.16, 0.6, -1, 1], dens: 0.006, fog: 0x2a3444 },
};
