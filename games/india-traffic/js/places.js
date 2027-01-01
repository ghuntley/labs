// Fixed addresses around Kesarabad. Headings: 0 faces south (+z), PI faces north.
import { city } from './city.js';
import { rng } from './util.js';

const S = city.spots, N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2;
export const PLACES = {
  ...S,
  home: { x: -115.2, z: 84, a: N },
  thana: { x: 229.5, z: 150, a: 0, name: 'the traffic chowki' },
  hospital: { x: -218.5, z: 30, a: 0, name: 'City Hospital' },
};
export const GARAGES = [{ x: -222, z: 262 }, { x: 60, z: -212 }, { x: 280, z: 108 }];
export const CHAI = [[-119.5, 60], [-40, -111.5], [60, 222], [125.5, -150], [-342, -60], [-342, 150], [234.5, 270], [-150, -220], [325, 40], [-20, 331], [60, -10.5], [-160, 115.5]].map(([x, z]) => ({ x, z }));

// Twenty lost kites tucked into courtyards, galis and landmarks.
export const KITES = (() => {
  const R = rng(2024);
  const out = [[S.fort.x - 34, S.fort.z + 26], [S.maidan.x - 30, S.maidan.z - 28], [S.park.x + 18, S.park.z - 22], [S.towers.x, S.towers.z - 20],
    [S.works.x + 50, S.works.z - 10], [S.gaushala.x - 30, S.gaushala.z - 14], [S.dhaba.x + 30, S.dhaba.z + 6], [S.wedding.x - 20, S.wedding.z - 14],
    [S.market.x - 22, S.market.z - 10], [S.haveli.x + 30, S.haveli.z + 50]].map(([x, z]) => ({ x, z }));
  const yards = city.blocks.filter((b) => b.yard);
  for (let i = 0; out.length < 20; i++) { const y = yards[(i * 7) % yards.length].yard; if (!out.some((o) => o.x === y.x && o.z === y.z)) out.push({ x: y.x, z: y.z }); }
  return out.map((k, i) => ({ ...k, id: i, hue: R.int(0, 5) }));
})();

export const STOPS = [];
for (const e of city.edges) {
  if (e.a.chowk || e.b.chowk) continue;
  for (const side of [1, -1]) {
    const t = (side > 0 ? 0.38 : 0.62) * e.len, at = (o) => [e.a.x + e.dx * t + e.dz * o * side, e.a.z + e.dz * t - e.dx * o * side];
    const [x, z] = at(e.w - 2), [kx, kz] = at(e.w + 1.3);
    if (city.ramps.some((r) => Math.hypot(r.x - x, r.z - z) < 16)) continue;
    STOPS.push({ x, z, kx, kz, district: e.district, a: Math.atan2(e.dx * side, e.dz * side) });
  }
}
export const HEAD = { N, E, W, S: 0 };
