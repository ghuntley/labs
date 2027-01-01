// Objective props, each built standing on the origin.
import { Mesh, MAT } from './mesh.js';

const BRASS = '#d0a048';
export function propMeshes() {
  const P = {};
  let m;
  // whisper: a lectern; the floating keepsake above it is separate
  m = P.whisper = new Mesh(300);
  m.set('#2a2622', MAT.marble); m.lathe(0, 0, 0, [[0.5, 0], [0.5, 0.12], [0.22, 0.25], [0.14, 0.9], [0.4, 1.05], [0.42, 1.12], [0, 1.12]], 12);
  m.set(BRASS, MAT.metal); m.cyl(0, 1.0, 0, 0.36, 0.43, 0.06, 12, false);
  m = P.whisperGem = new Mesh(300); // a little paper pinwheel, the kind of thing a mind keeps
  for (let i = 0; i < 4; i++) { m.at(0, 0, 0, 0, 1, i * Math.PI / 2); m.set(i % 2 ? '#ffc060' : '#ff8040', MAT.glow, 1.3); m.tri([0, 0, 0], [0.5, 0.05, 0.08], [0.12, 0.42, -0.05]); m.tri([0, 0, 0], [0.12, 0.42, -0.05], [0.5, 0.05, 0.08]); m.pop(); }
  m.set('#fff2d0', MAT.glow, 4); m.ball(0, 0, 0, 0.09);

  m = P.seam = new Mesh(200); // surveyor's tripod with a plumb light
  m.set('#2a2c30', MAT.metal); for (let i = 0; i < 3; i++) { const a = i * 2.094; m.beam([Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4], [0, 1.1, 0], 0.04); }
  m.set(BRASS, MAT.metal); m.cyl(0, 1.05, 0, 0.12, 0.12, 0.15, 8, 2);
  m = P.seamGem = new Mesh(100); m.set('#58c8ff', MAT.glow, 1.6); m.lathe(0, -0.3, 0, [[0, 0], [0.2, 0.3], [0, 0.6]], 4);

  m = P.cache = new Mesh(200);
  m.set('#5a1a20', MAT.wood); m.box(-0.4, 0, -0.28, 0.4, 0.45, 0.28); m.set(BRASS, MAT.metal); m.box(-0.42, 0.4, -0.3, 0.42, 0.5, 0.3); m.box(-0.06, 0.2, 0.28, 0.06, 0.36, 0.31);
  m = P.vial = new Mesh(100);
  m.set('#ffe9a0', MAT.glow, 2.5); m.cyl(0, -0.2, 0, 0.09, 0.09, 0.36, 8, 2); m.set('#c0c0c0', MAT.metal); m.cyl(0, 0.16, 0, 0.06, 0.06, 0.1, 8); m.cyl(0, -0.24, 0, 0.1, 0.1, 0.05, 8, 2);

  m = P.sabotage = new Mesh(200);
  m.set('#3c444c', MAT.metal); m.box(-0.5, 0, -0.3, 0.5, 1.5, 0.2); m.set('#20242a'); m.rect(-0.4, 0.7, 0.4, 1.4, 0.21);
  m.set('#ff5030', MAT.glow, 3); for (let i = 0; i < 3; i++) m.rect(-0.3 + i * 0.22, 1.2, -0.18 + i * 0.22, 1.3, 0.22);
  m.set('#e0b020'); m.rect(-0.4, 0.2, 0.4, 0.35, 0.21);
  m.set('#c02020', MAT.plain, 0.5); m.beam([-0.3, 0.8, 0.23], [0.3, 1.05, 0.23], 0.04); m.beam([-0.3, 1.05, 0.24], [0.3, 0.85, 0.24], 0.04);

  // the dreaming engine: a steel briefcase on a stand, lines running out to recliners
  m = P.drop = new Mesh(900);
  for (const s of [-1, 1]) {
    m.at(s * 1.9, 0, -1.3, s * -0.5);
    m.set('#5a3a2a', MAT.cloth); m.box(-0.4, 0.3, -0.5, 0.4, 0.5, 0.6); m.at(0, 0.45, -0.45, 0, 1, 0, -0.6); m.box(-0.4, 0, -0.1, 0.4, 1.0, 0.1); m.pop();
    m.box(-0.35, 0.3, 0.6, 0.35, 0.42, 1.2); m.set('#222', MAT.metal); m.box(-0.3, 0, -0.3, 0.3, 0.3, 0.4); m.pop();
  }
  m.set('#2a2c30', MAT.metal); m.box(-0.5, 0, -1.2, 0.5, 0.8, -0.6);
  m.set('#b8bcc4', MAT.metal); m.box(-0.45, 0.8, -1.15, 0.45, 1.0, -0.65); m.at(0, 1.0, -1.15, 0, 1, 0, -0.25); m.box(-0.45, 0, -0.04, 0.45, 0.5, 0.02); m.pop();
  m.set('#ffd890', MAT.glow, 3); for (let i = 0; i < 4; i++) m.box(-0.3 + i * 0.17, 1.0, -1.0, -0.22 + i * 0.17, 1.04, -0.8);
  m.set('#e8e0c0', MAT.plain, 0.6); for (const s of [-1, 1]) { m.beam([s * 0.45, 0.9, -0.9], [s * 1.0, 0.15, -0.9], 0.025); m.beam([s * 1.0, 0.15, -0.9], [s * 1.6, 0.55, -1.0], 0.025); }

  m = P.lift = new Mesh(200); // a lone door standing in the dream
  m.set('#3a2a20', MAT.wood); m.box(-0.9, 0, -1.6, -0.75, 2.8, -1.4); m.box(0.75, 0, -1.6, 0.9, 2.8, -1.4); m.box(-0.9, 2.8, -1.6, 0.9, 2.95, -1.4);
  m.set('#bcd8ff', MAT.glow, 1.3); m.rect(-0.75, 0, 0.75, 2.8, -1.55);

  m = P.rig = new Mesh(300);
  m.set('#33383e', MAT.metal); m.box(-0.6, 0, -1.4, 0.6, 1.0, -0.8); m.set('#c8a020'); m.box(-0.62, 0.9, -1.42, 0.62, 1.0, -0.78);
  m.set('#111'); for (const s of [-0.25, 0.25]) { m.at(s, 1.25, -1.1, 0, 1, Math.PI / 2); m.cyl(0, -0.06, 0, 0.16, 0.16, 0.12, 10, 2); m.pop(); }
  m.beam([-0.25, 1.3, -1.1], [0, 1.6, -1.1], 0.05); m.beam([0.25, 1.3, -1.1], [0, 1.6, -1.1], 0.05);
  m.set('#60e0ff', MAT.glow, 2.5); m.rect(-0.4, 0.5, 0.4, 0.75, -0.79);

  m = P.vault = new Mesh(600);
  m.set('#2a2d33', MAT.concrete); m.box(-1.3, 0, -2.4, 1.3, 0.3, -0.7);
  m.set('#3a3e45', MAT.plain); m.box(-1.05, 0.3, -2.2, 1.05, 2.7, -0.95);
  m.set('#555a63', MAT.metal); m.box(-0.88, 0.45, -0.95, 0.88, 2.55, -0.88);
  m.set('#25282d', MAT.plain); m.box(-0.7, 0.62, -0.88, 0.7, 2.38, -0.86);
  m.at(0, 1.5, -0.86, 0, 1, 0, Math.PI / 2); m.set(BRASS, MAT.metal); m.cyl(0, 0, 0, 0.42, 0.4, 0.08, 20); m.set('#1a1a1a', MAT.plain); m.cyl(0, 0.08, 0, 0.3, 0.3, 0.03, 20); m.set('#ffcf80', MAT.glow, 1.5); m.cyl(0, 0.11, 0, 0.08, 0.08, 0.02, 10); m.pop();
  m.set(BRASS, MAT.metal); for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; m.beam([Math.cos(a) * 0.4, 1.5 + Math.sin(a) * 0.4, -0.8], [Math.cos(a) * 0.62, 1.5 + Math.sin(a) * 0.62, -0.8], 0.07); }
  for (const y of [0.8, 2.2]) m.box(-0.98, y - 0.15, -0.9, -0.86, y + 0.15, -0.8);

  m = P.kick = new Mesh(200);
  m.set('#c83a20', MAT.metal); m.cyl(0, 0, -1.5, 0.12, 0.08, 4, 6); m.set('#ffcc66', MAT.glow, 4); m.ball(0, 4.2, -1.5, 0.3);

  // totems
  m = P.top = new Mesh(300); m.set('#c8ccd4', MAT.metal, 0.15);
  m.lathe(0, 0, 0, [[0, 0], [0.05, 0.08], [0.2, 0.2], [0.24, 0.25], [0.2, 0.29], [0.06, 0.34], [0.035, 0.5], [0.02, 0.56], [0, 0.57]], 16);
  m = P.slab = new Mesh(100); m.set('#6fe0d0', MAT.dream, 1.3); m.box(-3, -0.35, -1.2, 3, 0, 1.2);
  m = P.debris = new Mesh(100); m.set('#6a625a', MAT.stone); m.ball(0, 0, 0, 0.9, 0.7, 0.8, 6, 4, true);
  m = P.hand = new Mesh(20); m.set('#111'); m.box(-0.06, 0, -0.01, 0.06, 1, 0.01);
  return P;
}
