// Objective props, each built standing on the origin.
import { Mesh, MAT } from './mesh.js';
import { shard } from './nature.js';

const BRASS = '#c09a50', STEEL = '#a8acb2', GUN = '#2c2f34', WALNUT = '#4a2c1c';

// a curved blade of folded paper
function blade(m, col) {
  m.set(col, MAT.matte, 0.35);
  const n = 6, base = m.n;
  for (let side = 0; side < 2; side++) for (let i = 0; i <= n; i++) {
    const t = i / n, a = t * 1.3;
    const o = [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.02 * t], inn = [Math.cos(a * 0.6) * 0.06 + t * 0.05, Math.sin(a) * 0.1 + t * 0.12, 0.16 * t];
    const s = side ? -1 : 1;
    m.v(...o, -0.3 * s * t, 0.2 * s, 0.9 * s); m.v(...inn, -0.5 * s, 0.3 * s, 0.8 * s);
  }
  for (let side = 0; side < 2; side++) for (let i = 0; i < n; i++) { const a = base + side * (n + 1) * 2 + i * 2; if (side) m.idx.push(a, a + 1, a + 3, a, a + 3, a + 2); else m.idx.push(a, a + 2, a + 3, a, a + 3, a + 1); }
}
function recliner(m) {
  m.set('#5a3420', MAT.leather);
  m.bevel(-0.38, 0.32, -0.45, 0.38, 0.48, 0.45, 0.07);
  m.at(0, 0.42, -0.42, 0, 1, 0, -0.75); m.bevel(-0.38, 0, -0.08, 0.38, 0.95, 0.08, 0.07); m.bevel(-0.25, 0.7, 0.06, 0.25, 0.95, 0.16, 0.05); m.pop();
  m.at(0, 0.4, 0.45, 0, 1, 0, 0.25); m.bevel(-0.34, -0.07, 0, 0.34, 0.06, 0.6, 0.05); m.pop();
  m.set(WALNUT, MAT.wood); m.bevel(-0.41, 0.26, -0.48, 0.41, 0.33, 0.48, 0.02);
  for (const s of [-0.44, 0.44]) { m.bevel(s - 0.05, 0.6, -0.4, s + 0.05, 0.65, 0.35, 0.02); }
  m.set(GUN, MAT.iron); for (const s of [-0.44, 0.44]) { m.beam([s, 0, 0.4], [s, 0.62, 0.2], 0.035); m.beam([s, 0, -0.45], [s, 0.62, -0.25], 0.035); m.beam([s, 0.3, -0.4], [s, 0.3, 0.35], 0.03); }
}

export function propMeshes() {
  const P = {};
  let m;
  // whisper: a museum plinth; the keepsake above it is separate
  m = P.whisper = new Mesh(600);
  m.set('#26221f', MAT.dark); m.bevel(-0.36, 0, -0.36, 0.36, 0.1, 0.36, 0.02); m.bevel(-0.26, 0.1, -0.26, 0.26, 1.05, 0.26, 0.02); m.bevel(-0.32, 1.05, -0.32, 0.32, 1.12, 0.32, 0.02);
  m.set(BRASS, MAT.brass); m.box(-0.27, 0.98, -0.27, 0.27, 1.01, 0.27); m.box(-0.12, 0.7, 0.26, 0.12, 0.8, 0.27);
  m.set('#5a1c1c', MAT.velvet); m.bevel(-0.22, 1.12, -0.22, 0.22, 1.17, 0.22, 0.02);
  m = P.whisperGem = new Mesh(400); // a paper pinwheel, the kind of thing a mind keeps
  for (let i = 0; i < 4; i++) { m.at(0, 0, 0, 0, 1, i * Math.PI / 2); blade(m, i % 2 ? '#e8b860' : '#d8743c'); m.pop(); }
  m.set(BRASS, MAT.brass); m.ball(0, 0, 0.08, 0.05, 0.05, 0.05, 10, 8);

  m = P.seam = new Mesh(500); // surveyor's tripod and theodolite
  m.set('#8a6a40', MAT.wood); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; m.tube([[Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], [Math.cos(a) * 0.06, 1.15, Math.sin(a) * 0.06]], 0.02, 0.03, 6); }
  m.set(GUN, MAT.iron); m.cyl(0, 1.12, 0, 0.12, 0.1, 0.06, 12, 2);
  m.set(BRASS, MAT.brass); m.cyl(0, 1.18, 0, 0.08, 0.08, 0.05, 12); m.box(-0.08, 1.23, -0.03, -0.05, 1.38, 0.03); m.box(0.05, 1.23, -0.03, 0.08, 1.38, 0.03);
  m.at(-0.12, 1.33, 0, 0, 1, -Math.PI / 2 + 0.2); m.cyl(0, 0, 0, 0.035, 0.045, 0.26, 10, 2); m.pop();
  m = P.seamGem = new Mesh(200); // a wire octahedron of light
  m.set('#7cc8ff', MAT.glow, 1.4);
  const V = [[0, 0.32, 0], [0, -0.32, 0], [0.2, 0, 0], [0, 0, 0.2], [-0.2, 0, 0], [0, 0, -0.2]];
  for (let i = 0; i < 4; i++) { const a = V[2 + i], b = V[2 + (i + 1) % 4]; m.beam(V[0], a, 0.018); m.beam(V[1], a, 0.018); m.beam(a, b, 0.018); }
  m.set('#bfe4ff', MAT.glow, 2.5); m.ball(0, 0, 0, 0.05, 0.05, 0.05, 8, 6);

  m = P.cache = new Mesh(300); // keepsake box
  m.set('#5a3420', MAT.wood); m.bevel(-0.36, 0, -0.24, 0.36, 0.3, 0.24, 0.02); m.bevel(-0.37, 0.31, -0.25, 0.37, 0.42, 0.25, 0.03);
  m.set(BRASS, MAT.brass); for (const x of [-0.37, 0.31]) for (const z of [-0.25, 0.19]) m.box(x - 0.005, 0, z - 0.005, x + 0.065, 0.06, z + 0.065);
  m.box(-0.05, 0.22, 0.24, 0.05, 0.36, 0.265); m.box(-0.375, 0.3, -0.255, 0.375, 0.315, 0.255);
  m = P.vial = new Mesh(200);
  m.set('#f0c060', MAT.glow, 1.3); m.lathe(0, -0.2, 0, [[0, 0], [0.08, 0.01], [0.09, 0.04], [0.09, 0.28], [0.05, 0.34], [0.05, 0.38]], 12);
  m.set(STEEL, MAT.chrome); m.cyl(0, 0.17, 0, 0.06, 0.06, 0.08, 12, 2);
  m.set('#e8e4d8', MAT.matte); m.cyl(0, -0.1, 0, 0.093, 0.093, 0.1, 12, false);

  m = P.sabotage = new Mesh(400);
  m.set('#4a5058', MAT.metal); m.bevel(-0.45, 0, -0.25, 0.45, 1.5, 0.15, 0.03);
  m.set('#1c1f23', MAT.matte); m.rect(-0.36, 0.65, 0.36, 1.4, 0.155);
  m.set('#ff5030', MAT.glow, 3); for (let i = 0; i < 3; i++) m.box(-0.28 + i * 0.2, 1.22, 0.15, -0.18 + i * 0.2, 1.3, 0.17);
  m.set('#b08a20', MAT.matte); for (let i = 0; i < 5; i++) m.prism([[-0.4 + i * 0.16, 0.2], [-0.32 + i * 0.16, 0.2], [-0.24 + i * 0.16, 0.36], [-0.32 + i * 0.16, 0.36]], 0.15, 0.155, 'f');
  ['#a02020', '#c0a020', '#2050a0'].forEach((c, i) => { m.set(c, MAT.rubber); m.tube([[-0.3, 0.75 + i * 0.1, 0.17], [0, 0.95 - i * 0.05, 0.2], [0.3, 0.8 + i * 0.12, 0.17]], 0.015, 0.015, 5); });
  m.set(GUN, MAT.iron); m.tube([[0.2, 1.5, -0.1], [0.2, 2.4, -0.1]], 0.04, 0.04, 6);

  // the dreaming engine: a steel briefcase on a stand, lines running out to recliners
  m = P.drop = new Mesh(2000);
  for (const s of [-1, 1]) { m.at(s * 1.9, 0, -1.3, s * -0.5); recliner(m); m.pop(); }
  m.set(GUN, MAT.iron); for (const x of [-0.45, 0.45]) for (const z of [-1.15, -0.65]) m.box(x - 0.02, 0, z - 0.02, x + 0.02, 0.78, z + 0.02);
  m.set('#3a3d42', MAT.metal); m.bevel(-0.52, 0.76, -1.22, 0.52, 0.8, -0.58, 0.01);
  m.set(STEEL, MAT.metal); m.bevel(-0.42, 0.8, -1.15, 0.42, 0.95, -0.65, 0.02);
  m.set('#1a1c20', MAT.matte); m.top(-0.38, -1.11, 0.38, -0.69, 0.955);
  m.set(STEEL, MAT.metal); m.at(0, 0.95, -1.15, 0, 1, 0, -0.2); m.bevel(-0.42, 0, -0.05, 0.42, 0.48, 0.02, 0.02); m.set('#1a1c20', MAT.matte); m.rect(-0.38, 0.04, 0.38, 0.44, 0.025); m.pop();
  m.set('#f0c060', MAT.glow, 2); for (let i = 0; i < 4; i++) { m.at(-0.27 + i * 0.13, 0.98, -1.05, 0, 1, 0, Math.PI / 2); m.cyl(0, 0, 0, 0.025, 0.025, 0.25, 8); m.pop(); }
  m.set('#e8e8e8', MAT.glow, 1); m.cyl(0.27, 0.955, -0.9, 0.07, 0.07, 0.02, 12);
  m.set('#c8c0a8', MAT.rubber, 0.15); for (const s of [-1, 1]) m.tube([[s * 0.42, 0.88, -0.9], [s * 0.7, 0.5, -0.9], [s * 1.0, 0.05, -0.95], [s * 1.3, 0.1, -1.0], [s * 1.6, 0.6, -1.1]], 0.012, 0.012, 5);

  m = P.lift = new Mesh(400); // a lone door standing ajar in the dream
  m.set(WALNUT, MAT.wood); m.bevel(-0.85, 0, -1.62, -0.7, 2.7, -1.4, 0.02); m.bevel(0.7, 0, -1.62, 0.85, 2.7, -1.4, 0.02); m.bevel(-0.9, 2.7, -1.64, 0.9, 2.88, -1.38, 0.02);
  m.set('#c8d8f0', MAT.glow, 0.9); m.rect(-0.7, 0, 0.7, 2.7, -1.56);
  m.at(-0.7, 0, -1.5, -1.0); m.set('#5e3a24', MAT.wood); m.bevel(0, 0.02, -0.03, 1.38, 2.68, 0.03, 0.01);
  m.set('#4e2e1c', MAT.wood); m.bevel(0.2, 0.3, 0.03, 1.18, 1.2, 0.05, 0.01); m.bevel(0.2, 1.45, 0.03, 1.18, 2.4, 0.05, 0.01);
  m.set(BRASS, MAT.brass); m.ball(1.25, 1.3, 0.08, 0.04); m.pop();

  m = P.rig = new Mesh(600); // headphones and a cue deck on a flight case
  m.set('#2a2c30', MAT.leather); m.bevel(-0.55, 0, -1.4, 0.55, 0.9, -0.8, 0.02);
  m.set(STEEL, MAT.chrome); for (const y of [0, 0.86]) m.box(-0.56, y, -1.41, 0.56, y + 0.04, -0.79); for (const x of [-0.56, 0.52]) m.box(x, 0, -0.83, x + 0.04, 0.9, -0.79);
  m.set('#60d0f0', MAT.glow, 1.8); m.rect(-0.3, 0.55, 0.3, 0.7, -0.795);
  m.set('#3a3d42', MAT.metal); m.bevel(-0.4, 0.9, -1.3, 0.4, 1.0, -0.9, 0.01);
  m.set('#151515', MAT.leather); for (const s of [-0.2, 0.2]) { m.at(s, 1.2, -1.1, 0, 1, Math.PI / 2); m.cyl(0, -0.05, 0, 0.13, 0.13, 0.1, 14, 2); m.pop(); }
  const arc = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI; arc.push([Math.cos(a) * 0.22, 1.25 + Math.sin(a) * 0.28, -1.1]); } m.tube(arc, 0.025, 0.025, 6);

  m = P.vault = new Mesh(1500);
  m.set('#1c1e22', MAT.dark); m.bevel(-1.3, 0, -2.4, 1.3, 0.25, -0.7, 0.03);
  m.set('#34373d', MAT.metal); m.bevel(-1.05, 0.25, -2.2, 1.05, 2.7, -0.95, 0.06);
  m.set('#5a5e66', MAT.metal); m.bevel(-0.9, 0.4, -0.97, 0.9, 2.55, -0.88, 0.03);
  m.set('#2a2c31', MAT.metal); m.bevel(-0.75, 0.55, -0.9, 0.75, 2.4, -0.86, 0.02);
  m.at(0, 1.5, -0.86, 0, 1, 0, Math.PI / 2); m.set(BRASS, MAT.brass); m.lathe(0, 0, 0, [[0.45, 0], [0.45, 0.05], [0.4, 0.08], [0, 0.08]], 32); m.set('#1a1a1a', MAT.matte); m.cyl(0, 0.08, 0, 0.32, 0.32, 0.02, 32); m.set('#ffcf80', MAT.glow, 1.5); m.cyl(0, 0.1, 0, 0.07, 0.07, 0.02, 16); m.pop();
  m.set(STEEL, MAT.chrome);
  const ring = []; for (let i = 0; i <= 32; i++) { const a = i / 32 * Math.PI * 2; ring.push([Math.cos(a) * 0.55, 1.5 + Math.sin(a) * 0.55, -0.7]); } m.tube(ring, 0.03, 0.03, 6);
  for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; m.tube([[0, 1.5, -0.7], [Math.cos(a) * 0.62, 1.5 + Math.sin(a) * 0.62, -0.7]], 0.025, 0.025, 6); }
  m.tube([[0, 1.5, -0.8], [0, 1.5, -0.68]], 0.05, 0.05, 8);
  for (const y of [0.8, 2.2]) m.cyl(-0.95, y - 0.15, -0.86, 0.06, 0.06, 0.3, 10, 2);

  m = P.kick = new Mesh(300);
  m.set('#b03a24', MAT.paint); m.cyl(0, 0, -1.5, 0.08, 0.06, 4, 10);
  m.set('#d8d8d8', MAT.paint); for (let i = 0; i < 3; i++) m.cyl(0, 0.8 + i * 1.0, -1.5, 0.08, 0.078, 0.4, 10, false);
  m.set(GUN, MAT.iron); m.cyl(0, 0, -1.5, 0.3, 0.2, 0.2, 12); m.cyl(0, 3.95, -1.5, 0.2, 0.2, 0.08, 12, 2);
  m.set('#ffcc66', MAT.glow, 4); m.ball(0, 4.2, -1.5, 0.2, 0.22, 0.2, 12, 8);

  // totems
  m = P.top = new Mesh(600); m.set('#b8bcc4', MAT.chrome, 0.08);
  m.lathe(0, 0, 0, [[0, 0], [0.03, 0.06], [0.1, 0.14], [0.2, 0.21], [0.235, 0.25], [0.2, 0.28], [0.1, 0.31], [0.05, 0.35], [0.035, 0.5], [0.025, 0.56], [0, 0.57]], 28);
  m = P.slab = new Mesh(100); m.set('#6fe0d0', MAT.dream, 1.0); m.bevel(-3, -0.35, -1.2, 3, 0, 1.2, 0.04);
  m = P.debris = new Mesh(1500); m.set('#6a6660', MAT.rock); shard(m, 0, 0, 0, 0.85, 0.65, 0.75, 4, { n: 6, depth: 0.4, jit: 0.12, smooth: 0.4 });
  m = P.hand = new Mesh(20); m.set('#111', MAT.matte); m.prism([[-0.06, -0.15], [0.06, -0.15], [0.02, 1], [-0.02, 1]], -0.01, 0.01);
  return P;
}
