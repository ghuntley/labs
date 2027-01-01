// Characters and movable props.
import { Builder, MAT, sphere, lathe, cyl, box, torus, tube } from './geo.js';
import { lin, mulc, mixc, asteroid } from './world.js';

const WHITE = lin(0xf4f1ea), DARK = lin(0x2a2c3c), GOLD = lin(0xffc94a), STEEL = lin(0xb8c0d0);

function make(fn) { const b = new Builder(); fn(b); return b.build(); }

export function ballModel() {
  return make(b => sphere(b, 1, [1, 1, 1], { seg: 16, rings: 10, mat: 9, e: 0.25 }));
}

// Golfer faces +x; the ball lies at local (16, 0) ... built in parts around joints.
// Local frame: origin at the feet, facing +y? We face +x toward... see render.
export function golferParts(color) {
  const C = lin(color), C2 = mulc(C, 0.55);
  // Body faces +x. Feet at z=0. Height ~46.
  const body = make(b => {
    for (const s of [-1, 1]) {
      b.at(2, s * 5, 2.5, 0, [1.5, 1, 0.7]); sphere(b, 4.2, DARK, { seg: 10, rings: 6 }); b.pop();
      b.at(0, s * 5, 3); cyl(b, 3.8, 4.2, 13, WHITE, { seg: 10 }); b.pop();
      b.at(0, s * 5, 9); cyl(b, 4.4, 4.4, 2.5, C, { seg: 10 }); b.pop();
    }
    b.at(0, 0, 13, 0, [0.85, 1.1, 1]);
    lathe(b, [[0, 0], [8, 1], [9.5, 6], [9.5, 13], [7, 18], [0, 19]], [WHITE, C, C, C, WHITE], { seg: 14 });
    // argyle diamonds on the vest
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.at(Math.cos(a) * 9.4, Math.sin(a) * 9.4, 9.5, a, [0.3, 1, 1.3], Math.PI / 4);
      box(b, 3, 3.6, 3.6, i % 2 ? GOLD : WHITE); b.pop();
    }
    lathe(b, [[9.7, 3], [9.9, 5]], DARK, { seg: 14 });
    b.pop();
    // life-support pack with a golf bag
    b.at(-10, 0, 23); box(b, 7, 13, 15, lin(0xd8d4cc), 0, MAT.metal); b.pop();
    b.at(-13.8, 0, 25); box(b, 1, 8, 3, C, 1.5, MAT.glow); b.pop();
    b.at(-11, 8, 14, 0, 1, -0.25, 0);
    cyl(b, 3.4, 3.8, 20, C2, { seg: 8 });
    for (let i = 0; i < 3; i++) { b.at((i - 1) * 1.8, (i % 2) - 0.5, 20); cyl(b, 0.5, 0.5, 6, STEEL, { seg: 4 }); b.at(0.8, 0, 6); box(b, 3, 2, 2, STEEL, 0, MAT.metal); b.pop(); b.pop(); }
    b.pop();
  });
  const head = make(b => {
    // helmet centred at origin, visor toward +x
    sphere(b, 12, WHITE, { seg: 18, rings: 12, mat: MAT.metal });
    b.at(3.2, 0, -0.5, 0, [0.85, 1, 0.78]); sphere(b, 10.6, lin(0x1a2340), { seg: 16, rings: 10, mat: 9 }); b.pop();
    b.at(10.6, -5.2, 2.6, -0.5, [0.3, 1, 0.55]); sphere(b, 1.8, [1, 1, 1], { seg: 8, rings: 5, e: 0.8, mat: MAT.glow }); b.pop();
    // glowing eyes behind the visor
    for (const s of [-1, 1]) { b.at(11.9, s * 3.6, -1, s * 0.3, [0.4, 0.8, 1.3]); sphere(b, 1.9, lin(0x9ff4ff), { seg: 8, rings: 5, e: 2.2, mat: MAT.glow }); b.pop(); }
    // flat cap
    b.at(-0.5, 0, 5.5, 0, [1.08, 1.05, 0.62], 0, 0.12);
    sphere(b, 12.2, (u, v, p) => mulc(C, (Math.floor(u * 12) % 2 ? 0.8 : 1.05)), { seg: 12, rings: 6, z0: 0, z1: 1 });
    b.pop();
    b.at(10.5, 0, 6.6, 0, [1, 1.2, 0.14], 0, 0.12); sphere(b, 7.5, C2, { seg: 14, rings: 6 }); b.pop();
    b.at(0, 0, 13.4); sphere(b, 2, GOLD, { seg: 8, rings: 5 }); b.pop();
    for (const s of [-1, 1]) { b.at(0, s * 12, 0, 0, 1, Math.PI / 2 * -s); cyl(b, 3.5, 3, 2, C, { seg: 10 }); b.pop(); }
  });
  // Arms + club pivot at the shoulders; hangs down -z, club extends further.
  const arms = make(b => {
    for (const s of [-1, 1]) {
      tube(b, [[0, s * 9, 0], [5, s * 7, -7], [9, s * 1.5, -12]], 3, WHITE, { seg: 8 });
      b.at(0, s * 9.5, 0); sphere(b, 4, C, { seg: 8, rings: 6 }); b.pop();
    }
    b.at(9.5, 0, -12.5); sphere(b, 3.6, WHITE, { seg: 8, rings: 6 }); b.pop();
    tube(b, [[9, 0, -10], [19, 0, -27]], 0.9, STEEL, { seg: 5, mat: MAT.metal });
    tube(b, [[9, 0, -10], [11, 0, -15]], 1.4, DARK, { seg: 5 });
    b.at(20, 0, -27, 0, [1.3, 0.8, 0.75]); sphere(b, 3.6, C, { seg: 10, rings: 6, e: 0.2, mat: MAT.metal }); b.pop();
    b.at(20, 2.6, -27); box(b, 7, 0.8, 3.6, GOLD, 0.8, MAT.glow); b.pop();
  });
  return { body, head, arms };
}

export function hoverPad(color) {
  const C = lin(color);
  return make(b => {
    lathe(b, [[0, -12], [8, -11], [20, -5], [24, -2], [23, 0], [0, 0]], [DARK, DARK, STEEL, WHITE, lin(0x3c4258)], { seg: 24, mat: MAT.metal });
    b.at(0, 0, -2.5); torus(b, 24, 1.3, C, { seg: 32, tube: 5, e: 2, mat: MAT.glow }); b.pop();
    b.at(0, 0, 0.3); torus(b, 13, 0.7, C, { seg: 24, tube: 4, e: 1.2, mat: MAT.glow }); b.pop();
    b.at(0, 0, -12); sphere(b, 5, C, { seg: 10, rings: 6, e: 2.5, mat: MAT.glow }); b.pop();
    for (let i = 0; i < 3; i++) { b.at(0, 0, -4, i * 2.094); b.at(25, 0, 0); box(b, 8, 5, 3, DARK, 0, MAT.metal); b.at(4, 0, 0); sphere(b, 2.2, C, { seg: 6, rings: 4, e: 2, mat: MAT.glow }); b.pop(); b.pop(); b.pop(); }
  });
}

export function flagModel(num) {
  const pole = make(b => {
    cyl(b, 1.3, 1.0, 78, WHITE, { seg: 8, mat: MAT.metal });
    for (let i = 0; i < 4; i++) { b.at(0, 0, 8 + i * 16); cyl(b, 1.45, 1.4, 7, lin(0xff4a3a), { seg: 8, open: true }); b.pop(); }
    b.at(0, 0, 79); sphere(b, 2.6, GOLD, { seg: 8, rings: 6, e: 0.8 }); b.pop();
  });
  const cloth = make(b => {
    const nx = 10, ny = 4, W = 38, H = 24, red = lin(0xff4030);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny;
      const taper = 1 - u * 0.25;
      b.vert(u * W, 0, 76 - H / 2 + (v - 0.5) * H * taper, 0, -1, 0, (i + j) % 2 && false ? WHITE : red, 0.45, MAT.cloth, u);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; b.quad(a, a + 1, a + nx + 2, a + nx + 1); }
    // emblem: a ring, both faces
    for (const s of [-1, 1]) for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * 6.283, a1 = ((i + 1) / 16) * 6.283;
      const P = (a, r) => { const x = 16 + Math.cos(a) * r; return b.vert(x, s * 0.4, 64 + Math.sin(a) * r, 0, s, 0, r < 5 && false ? red : [1, 0.95, 0.85], 0.6, MAT.cloth, x / W); };
      b.quad(P(a0, 4.5), P(a1, 4.5), P(a1, 7.5), P(a0, 7.5));
    }
  });
  const cup = make(b => {
    lathe(b, [[12.5, 0.6], [0, 0.6]], [0.004, 0.004, 0.006], { seg: 28 });
    lathe(b, [[12.5, 0.5], [12.5, 1.2], [11, 1.2]], WHITE, { seg: 28 });
    torus(b, 14, 1.1, [1, 0.9, 0.7], { seg: 32, tube: 5, e: 0.8, mat: MAT.glow });
  });
  return { pole, cloth, cup };
}

export function rockModel(r, seed, T) { return make(b => { b.at(0, 0, 0, 0, 1 / 30); asteroid(b, 30 * r, seed, T, 1); b.pop(); }); }

export function bumperModel(r) {
  const P = lin(0xff4fd8);
  return make(b => {
    lathe(b, [[0, -r * 0.7], [r * 0.6, -r * 0.5], [r, -6], [r, 8], [r * 0.8, 14], [0, 16]], [DARK, DARK, P, WHITE, lin(0x6a3aa0)], { seg: 24, e: [0, 0, 2.2, 0.1, 0.2], mat: MAT.metal });
    b.at(0, 0, 15); torus(b, r * 0.5, 2, P, { seg: 20, tube: 5, e: 2, mat: MAT.glow }); b.pop();
    b.at(0, 0, 16); sphere(b, r * 0.25, GOLD, { seg: 10, rings: 6, e: 1.5, mat: MAT.glow }); b.pop();
  });
}

export function planetModel(r, look, T) {
  const pals = [[0xc98a5a, 0x8899aa], [0x6a8ac8, 0], [0xb0a090, 0], [0x9a6ac0, 0], [0x70b0a0, 0]];
  const col = lin(pals[look % pals.length][0]);
  return make(b => {
    sphere(b, r, col, { seg: 40, rings: 24, mat: MAT.planet });
    if (look % 2 === 0) {
      b.at(0, 0, 0, 0.5, 1, 0.35, 0.2);
      const rc = mixc(col, [1, 1, 1], 0.4);
      for (const [a, c] of [[1.35, 1.55], [1.62, 1.9]]) {
        lathe(b, [[r * c, 0], [r * a, 0]], mulc(rc, a > 1.5 ? 0.6 : 0.9), { seg: 48, e: 0.15 });
      }
      b.pop();
    }
  });
}

export function starModel(r, kind) {
  const col = kind === 'white' ? [0.8, 0.9, 1.0] : kind === 'pulsar' ? [0.6, 0.75, 1.0] : [1.0, 0.62, 0.2];
  return make(b => {
    sphere(b, r, (u, v, p) => mulc(col, 0.8 + 0.2 * Math.sin(p[3] * 9 + p[5] * 7)), { seg: 32, rings: 20, e: kind === 'white' ? 1.1 : 1.6, mat: MAT.glow });
  });
}

export function moteModel() {
  return make(b => {
    lathe(b, [[0, -15], [10, 2], [6, 8], [0, 8]], [lin(0x20b8f0), lin(0x60e0ff), lin(0xb0f4ff)], { seg: 6, smooth: false, e: [0.55, 0.8, 1.0], mat: MAT.crystal });
  });
}
export function cometModel() {
  return make(b => {
    // five-point star, extruded
    const pts = [];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 10 : 24; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    for (let i = 0; i < 10; i++) {
      const p = pts[i], q = pts[(i + 1) % 10];
      b.flat([0, 0, 9], [p[0], p[1], 0], [q[0], q[1], 0], i % 2 ? GOLD : lin(0xffe9a0), 1.6, MAT.glow);
      b.flat([0, 0, -9], [q[0], q[1], 0], [p[0], p[1], 0], mulc(GOLD, 0.8), 1.2, MAT.glow);
    }
  });
}
export function gateModel(r) {
  const C = lin(0x40ffc0);
  return make(b => {
    torus(b, r, 3.2, C, { seg: 40, tube: 6, e: 1.8, mat: MAT.glow });
    for (let i = 0; i < 6; i++) { b.at(0, 0, 0, (i / 6) * 6.283); b.at(r, 0, 0); box(b, 9, 9, 12, WHITE, 0.1, MAT.metal); b.pop(); b.pop(); }
  });
}
export function portalModel(r, col) {
  const C = lin(col);
  return make(b => {
    torus(b, r + 3, 4.5, lin(0x3a3c55), { seg: 40, tube: 8, mat: MAT.metal });
    torus(b, r - 0.5, 1.8, C, { seg: 40, tube: 5, e: 2.5, mat: MAT.glow });
    for (let i = 0; i < 8; i++) { b.at(0, 0, 0, (i / 8) * 6.283); b.at(r + 5, 0, 0); box(b, 8, 7, 11, STEEL, 0, MAT.metal); b.at(0, 0, 6); box(b, 4, 4, 2, C, 2, MAT.glow); b.pop(); b.pop(); b.pop(); }
  });
}
