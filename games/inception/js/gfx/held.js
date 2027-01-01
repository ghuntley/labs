// Things people carry: pistol, rifle, knife, riot shield, umbrella.
// Hand-held props point along +z with +y up and the grip at the origin.
import { Mesh, MAT } from './mesh.js';

// rows map prop axes into the right hand's bind frame (fingers -x, thumb +z)
const GRIP = [0, 0, -1, -1, 0, 0, 0, 1, 0];
const GRIP_OFF = [-0.085, -0.03, 0.0];

export function handProps() {
  const P = {}; let m;
  m = P.gun = new Mesh(200);
  m.set('#1c1d20', MAT.iron); m.bevel(-0.016, 0.03, -0.05, 0.016, 0.068, 0.17, 0.006);
  m.set('#141414', MAT.rubber); m.at(0, 0, 0, 0, 1, 0, 0.25); m.bevel(-0.015, -0.08, -0.03, 0.015, 0.04, 0.025, 0.006); m.pop();
  m.box(-0.006, 0.0, 0.02, 0.006, 0.008, 0.08);

  m = P.rifle = new Mesh(300);
  m.set('#a8acb2', MAT.matte); m.bevel(-0.025, 0.0, -0.1, 0.025, 0.09, 0.45, 0.01); m.bevel(-0.022, -0.06, -0.42, 0.022, 0.06, -0.1, 0.01);
  m.set('#2a2c30', MAT.iron); m.at(0, 0.05, 0.45, 0, 1, 0, Math.PI / 2); m.cyl(0, 0, 0, 0.014, 0.012, 0.4, 8); m.pop();
  m.at(0, 0.14, -0.08, 0, 1, 0, Math.PI / 2); m.set('#c4c8cc', MAT.matte); m.cyl(0, 0, 0, 0.024, 0.024, 0.3, 10, 2); m.cyl(0, 0.26, 0, 0.03, 0.034, 0.08, 10, 2); m.pop();
  m.set('#1c1d20', MAT.rubber); m.box(-0.015, -0.1, -0.03, 0.015, 0.0, 0.02); m.box(-0.015, -0.14, 0.12, 0.015, 0, 0.19);

  m = P.knife = new Mesh(100);
  m.set('#1a1414', MAT.leather); m.bevel(-0.014, -0.07, -0.018, 0.014, 0.06, 0.018, 0.006);
  m.set('#d8dce4', MAT.chrome); m.prism([[-0.02, 0.07], [0.02, 0.07], [0.018, 0.24], [0, 0.32], [-0.018, 0.24]], -0.003, 0.003);
  { // turn the blade to face sideways
    const k = new Mesh(100); k.at(0, 0, 0, Math.PI / 2); k.add(m); k.pop(); P.knife = k;
  }

  m = P.shield = new Mesh(300);
  m.set('#2b2f35', MAT.plate); m.bevel(-0.36, -0.7, -0.03, 0.36, 0.22, 0.03, 0.02); m.bevel(-0.36, 0.42, -0.03, 0.36, 0.6, 0.03, 0.02);
  m.bevel(-0.36, 0.2, -0.03, -0.24, 0.44, 0.03, 0.01); m.bevel(0.24, 0.2, -0.03, 0.36, 0.44, 0.03, 0.01);
  m.set('#39424c', MAT.clear); m.box(-0.24, 0.22, -0.01, 0.24, 0.42, 0.01);
  m.set('#9a9c9e', MAT.matte); m.box(-0.3, -0.12, 0.03, 0.3, -0.04, 0.034);
  m.set('#55595f', MAT.chrome); for (const x of [-0.3, 0.3]) for (const y of [-0.62, 0.52]) m.box(x - 0.015, y - 0.015, 0.03, x + 0.015, y + 0.015, 0.04);

  ['#16171b', '#3a1518', '#1a2436'].forEach((c, i) => {
    m = P['umbrella' + i] = new Mesh(400);
    m.set('#1a1a1a', MAT.iron); m.cyl(0, -0.12, 0, 0.01, 0.01, 1.25, 6, false);
    m.set('#2a1c14', MAT.wood); m.tube([[0, -0.1, 0], [0, -0.16, 0], [0.03, -0.19, 0], [0.06, -0.16, 0]], 0.016, 0.016, 6);
    // eight scalloped panels
    m.set(c, MAT.lacquer);
    const seg = 8, rings = [[0, 0.92], [0.18, 0.89], [0.36, 0.82], [0.5, 0.72], [0.58, 0.62]];
    for (let s = 0; s < seg; s++) {
      const a0 = s / seg * Math.PI * 2, a1 = (s + 1) / seg * Math.PI * 2, base = m.n;
      for (let r = 0; r < rings.length; r++) for (let q = 0; q <= 2; q++) {
        const a = a0 + (a1 - a0) * q / 2, sag = q === 1 ? 0.93 : 1, [rr, y] = rings[r], k = r / 4;
        const rad = rr * (1 - (1 - sag) * k), yy = y + (q === 1 ? 0.03 * k : 0);
        m.v(Math.cos(a) * rad, yy + 0.25, -Math.sin(a) * rad, Math.cos(a) * (0.2 + k * 0.7), 0.9 - k * 0.4, -Math.sin(a) * (0.2 + k * 0.7));
      }
      for (let r = 0; r < rings.length - 1; r++) for (let q = 0; q < 2; q++) { const a = base + r * 3 + q; m.idx.push(a, a + 3, a + 4, a, a + 4, a + 1, a, a + 4, a + 3, a, a + 1, a + 4); }
    }
  });
  return P;
}

const tmp = () => new Float32Array(16);
export function drawHeld(R, H, f, o) {
  const M = f.heldM ||= tmp(), p = f.L.prop, st = f.lastSt;
  const opt = o.alpha < 1 ? { alpha: o.alpha } : null;
  if (p === 'gun') R.draw(H.gun, f.attach('handR', GRIP_OFF, GRIP, M), opt);
  else if (p === 'rifle') {
    if (st === 'dead' || st === 'down' || st === 'stun' || st === 'held') return;
    // shouldered along the line of aim; carried muzzle-down otherwise
    const a = f.joint('handR'), R0 = f.root, s0 = Math.hypot(R0[1], R0[5], R0[9]) || 1;
    const aiming = st === 'wind' || st === 'act' || st === 'rec', p = aiming ? (f.aimUp || 0) : -0.45, cp = Math.cos(p), sp = Math.sin(p);
    const z = [0, 4, 8].map(i => (R0[i + 2] * cp + R0[i + 1] * sp) / s0);
    const up = [R0[1], R0[5], R0[9]], sc = Math.hypot(...up);
    let x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]; const lx = Math.hypot(...x) || 1; x = x.map(v => v / lx);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    for (let i = 0; i < 3; i++) { M[i] = x[i] * sc; M[4 + i] = y[i] * sc; M[8 + i] = z[i] * sc; M[12 + i] = a[i] + z[i] * 0.06 + y[i] * 0.02; }
    M[3] = M[7] = M[11] = 0; M[15] = 1;
    R.draw(H.rifle, M, opt);
  }
  else if (p === 'knife') R.draw(H.knife, f.attach('handR', GRIP_OFF, GRIP, M), opt);
  else if (p === 'shield') {
    if (st === 'dead' || st === 'down') return;
    const h = f.local('handL'), c = f.local('chest2'), down = st === 'stun' || f.guardDown;
    if (down) f.place(h[0] + 0.15, Math.max(0.75, h[1]), h[2] + 0.1, M, 0.5); else f.place(0.08, c[1] - 0.12, Math.max(h[2], c[2] + 0.3) + 0.14, M, -0.05);
    for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) M[i] *= 0.85;
    R.draw(H.shield, M, opt);
  } else if (p === 'umbrella' && f.umb) {
    const h = f.local('handL');
    f.place(h[0] - 0.02, h[1] + 0.02, h[2] + 0.06, M, 0.12);
    // lean the canopy back over the head
    for (let r = 0; r < 3; r++) M[4 + r] -= M[r] * 0.22;
    R.draw(H['umbrella' + ((f.L.tint || 0) % 3 === 1 ? 1 : (f.L.tint || 0) > 2 ? 2 : 0)], M, opt);
  }
}
