// Extra hands posted at the machinery of busy workplaces, beyond the crowd a scene asks for.
// Stations come from the tagged solids of the stage; the offsets keep clear of scenery that has no collision.

// job: what is done there (see JOBS). lane: [x0, z0, x1, z1] walked back and forth.
export const JOBS = {
  ladle: { prop: 'ladle' }, sweep: { prop: 'broom' }, hammer: { prop: 'mallet' }, flask: { prop: 'flask', acts: 'taste' },
  work: { acts: 'work' }, gauge: { acts: 'gauge' }, carry: { carry: true }, chat: { acts: 'chat' }, listen: { acts: 'listen' },
};

const PLANS = {
  'pot-factory': {
    // things drawn but not solid: [x, z, r]
    avoid: [[-5.9, -25, 1.6], [-5.9, 27, 1.6], [-9.5, 32, 1.6], [10.5, 15.5, 1.6], [10.8, -10, 1.6], [12.1, 8, 0.6], [12.1, -14, 0.6], [13, -20, 1.8]],
    lanes: [[-15, 14, -8.4, 14, 4], [-15, -2, -8.4, -2, 4], [-15, -18.2, -8.4, -18.2, 4], [-15, -32.5, -8.5, -32.5, 3], [-14.5, 27.8, -9, 29.5, 3], [11.8, 17.5, 11.8, 26, 3], [12.6, -8, 12.6, 6, 3], [2.2, -26, 2.2, 24, 5], [-2.4, -24, -2.4, 24, 4]],
    knots: [[-11.5, 16.6], [-12.5, -21], [-13, 0.6], [10.8, 0.5], [-14.2, 11.4], [-13.8, -4.8], [-14, -15.4], [-10, -35.8], [9.8, 18.6]],
    sweepers: [[-10.4, 11.6, 2.2], [-10.6, -4.6, -0.6], [-10.5, -15.8, 2.8], [-12, -35.5, 1], [10.2, -7.6, 0.4]],
    // west wall workbenches under the catwalk
    walls: [7, -17, -29].map(z => [-23.8, z, -Math.PI / 2]),
    keep: (x, z) => x > -24.5 && x < 13.2 && z > -37 && z < 31,
    // where the player sneaks past, only the far side of the hall is staffed
    quiet: { heist: (x, z) => x < -8 },
  },
};

// Returns { posts: [{ x, z, yaw, job, lane }], avoid } or null.
export function crewFor(stage, world, area, y0 = 0, chapter = '') {
  const P = PLANS[stage]; if (!P || !world?.solids) return null;
  const posts = [], avoid = P.avoid.slice();
  const post = (x, z, yaw, job) => { if (P.keep(x, z)) posts.push({ x, z, yaw, job }); };
  const around = (s, a, gap, job) => { const r = s.r + gap, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r; post(x, z, Math.atan2(s.x - x, s.z - z), job); };
  let n = 0;
  for (const s of world.solids) {
    if (s.off || Math.abs(s.y0 - y0) > 0.5) continue;
    if (s.tag === 'vat' && s.kind === 'cyl') {
      if (s.r > 2) {
        // frame posts stand north and south of the great vats
        for (const k of [-1, 1]) avoid.push([s.x + s.r * 0.3, s.z + k * (s.r + 0.4), 0.5]);
        const jobs = [[1.3, 'ladle'], [-0.7, 'ladle'], [2.3, 'flask'], [-1.6, 'work'], [0.85, 'gauge'], [-2.5, 'flask'], [3.7, 'ladle'], [1.85, 'work'], [-1.15, 'flask'], [-2.05, 'ladle'], [-0.25, 'work']];
        jobs.forEach(([a, job], i) => { if ((i + n) % 5 !== 4) around(s, a, job === 'ladle' ? 1.0 : 0.65, job); });
      } else {
        for (const k of [-1, 1]) avoid.push([s.x + k * (s.r + 0.15), s.z, 0.4]);
        around(s, 0.5, 0.9, 'ladle'); around(s, 2.5, 0.9, 'ladle'); around(s, -0.6, 0.55, 'flask');
      }
      n++;
    } else if (s.tag === 'still' && s.kind === 'cyl' && s.x < 0) {
      avoid.push([s.x, s.z + s.r + 1.4, 0.5]);
      around(s, 1.2, 0.75, 'gauge'); if (n++ % 2) around(s, 2.1, 0.6, 'hammer');
    } else if (s.tag === 'bench' && s.kind === 'box') {
      // the open side of a bench faces east when it runs north-south
      if (s.hz > s.hx) for (const [d, job] of [[-1, 'work'], [0.1, 'flask'], [1.1, 'work']]) post(s.x + s.hx + 0.4, s.z + d, -Math.PI / 2, job);
    }
  }
  for (const [x, z, yaw] of P.walls) { post(x, z - 0.7, yaw, 'work'); post(x, z + 0.7, yaw, 'hammer'); }
  for (const [x, z, yaw] of P.sweepers) post(x, z, yaw, 'sweep');
  for (const [x, z] of P.knots) { post(x - 0.45, z, Math.PI / 2, 'chat'); post(x + 0.45, z + 0.1, -Math.PI / 2, 'listen'); post(x, z - 0.6, 0, 'listen'); }
  for (const [x0, z0, x1, z1, k] of P.lanes) for (let i = 0; i < k; i++) {
    const u = (i + 0.5) / k, dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), side = i % 2 ? 0.4 : -0.4;
    const ox = dz / L * side, oz = -dx / L * side;
    posts.push({ x: x0 + dx * u + ox, z: z0 + dz * u + oz, yaw: Math.atan2(dx, dz) + (i % 2 ? Math.PI : 0), job: 'carry', lane: [x0 + ox, z0 + oz, x1 + ox, z1 + oz], u });
  }
  // nobody doubles up on the crowd that was asked for
  const inside = p => p.x > area[0] - 0.3 && p.x < area[2] + 0.3 && p.z > area[1] - 0.3 && p.z < area[3] + 0.3;
  const ok = P.quiet?.[chapter] || (() => true);
  return { posts: posts.filter(p => !inside(p) && ok(p.x, p.z)), avoid };
}
