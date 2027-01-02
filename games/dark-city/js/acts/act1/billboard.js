// The roof of a derelict warehouse and the Shell Beach sign on its timber scaffold.
import { define, N, S, E, W, motion, dim, THREE } from './set.js';
import { C, crate, PR } from './arch.js';
import { ART, text, paper, lines, age, vgrad, blob } from './art.js';
import { cog, halos, cones } from './pieces.js';
import { CUT, TIMBER, TIMBER_DARK, IRON, RUST, LAMPS, LAMP_Y, LAMP_Z, signFiles, board, frame, lampGlows, wavingArm } from './sign.js';
import { T } from './tune.js';
import { rng, clamp, damp } from '../../core/util.js';

const Y = 30, D = 33, SZ = -5.3, SY = D + 0.8;
const PIV = [CUT.pivot[0], SY + CUT.pivot[1], SZ + 0.28];
const Z1 = 4; // front edge of the deck
export const ROOF = { Y, D, SZ, SY, piv: PIV, p1: [-4.5, 0.5], p2: [4.5, 0.5], mid: [0, -2.6], hand: [-3.6, -2.6], quick: [0.6, -4.2], me: [-3.2, -1.6], clips: [0.25, -2.05], land: [-7.5, 4.9] };

const look = { lampCast: 0.35, lampCol: [1, 0.9, 0.62], olive: 0.55, mid: [1.0, 1.08, 0.86], shadow: [0.9, 1.1, 1.0], high: [1.02, 1.04, 0.94], sat: 1.0, exp: 1.4, meter: 0.014,
  fog: 0.006, fogCol: [0.02, 0.028, 0.022], skyGlow: [0.05, 0.046, 0.02], rim: [0.09, 0.12, 0.1], fill: [0.07, 0.075, 0.065], haze: 1.1, vol: 1 };

const DECK = ['wood', { color: 0x6a5c4a, grime: 1.5, wear: 1.5 }];
const BRICK = ['brickDark', { color: 0x4a3a30 }];

// Planks running along X over a rectangle whose top is at y.
function decking(b, x0, z0, x1, z1, y, o = {}) {
  const r = b.r, w = b.level > 1 ? 0.25 : b.level ? 0.5 : z1 - z0, n = Math.max(1, Math.round((z1 - z0) / w)), pw = (z1 - z0) / n;
  b.use(o.mat || DECK);
  for (let i = 0; i < n; i++) {
    const z = z0 + (i + 0.5) * pw;
    let x = x0;
    while (x < x1 - 0.01) {
      let L = b.level > 1 ? r.range(2, 4.5) : x1 - x0; if (x1 - x - L < 1.2) L = x1 - x;
      b.box(x + L / 2, y - 0.07 - r() * 0.008, z, L - 0.012, 0.07, pw - 0.018, { grain: true, k: r.range(0.7, 1.15), bev: b.level > 2 ? 0.006 : 0 });
      x += L;
    }
  }
}

// A section of rotten planks that rattles under strain and then gives way. One mesh, moved vertex by vertex.
const trapdoor = (s, w, d, seed) => c => {
  const r = rng(seed), P = [], n = c.R.q.level > 1 ? 10 : 6, pw = d / n;
  return s.piece(b => {
    b.use(['wood', { color: 0x7a6650, grime: 1.5, wear: 1.5 }]);
    for (let i = 0; i < n; i++) {
      const cut = r.range(-0.5, 0.5), z = -d / 2 + (i + 0.5) * pw;
      for (const half of [-1, 1]) {
        const a = half < 0 ? -w / 2 : cut, e = half < 0 ? cut : w / 2, L = e - a, i0 = b.buf.k;
        b.box((a + e) / 2, -0.07, z, L - 0.02, 0.07, pw - 0.025, { grain: true, k: r.range(0.75, 1.2), bev: 0 });
        if (b.level) for (let j = 0; j < 3; j++) b.box(half < 0 ? e : a, -0.06, z + (j - 1) * pw * 0.3, 0.12 + r() * 0.15, 0.04, pw * 0.18, { bev: 0 });
        P.push({ i0, i1: b.buf.k, x: (a + e) / 2, z, half, delay: r() * 0.25 + Math.abs(z) * 0.05, spin: r.range(-1, 1), tip: r.range(0.6, 1.3), rest: r.range(-0.15, 0.15), lift: r() * 0.25, ph: r() * 6, hang: r() < 0.12 });
      }
    }
  }, { dyn: true, then: g => {
    const geo = g.children[0].geometry, pos = geo.attributes.position, nor = geo.attributes.normal, p0 = pos.array.slice(), n0 = nor.array.slice();
    geo.boundingSphere.radius += 5; geo.boundingBox.min.y -= 4;
    const M = new THREE.Matrix4(), Eu = new THREE.Euler(), V = new THREE.Vector3();
    let t = -1, first = true, still = false;
    const drop = D - Y - 0.1;
    const lay = (strain, time) => {
      for (const q of P) {
        let x = q.x, y = 0, z = q.z;
        if (t < 0) { const j = strain * T.strainJitterM * 6 * (0.3 + 0.7 * motion(c)); y = Math.abs(Math.sin(time * T.strainHz + q.ph)) * j; Eu.set(Math.sin(time * 17 + q.ph) * j, 0, Math.sin(time * 13 + q.ph) * j * 0.5); }
        else {
          const u = clamp((t - q.delay) / T.plankFallSec, 0, 1), f = u * u;
          if (q.hang) { // one end stays nailed and the plank swings down
            const a = Math.min(1.45, f * 1.6), hx = q.half * w / 2, L = Math.abs(hx - q.x);
            x = hx - q.half * L * Math.cos(a); y = -L * Math.sin(a); Eu.set(0, 0, a * q.half);
          } else { x -= q.half * 0.3 * u; y = -drop * f + q.lift * u; z += q.spin * 0.3 * u; Eu.set(q.spin * 0.8 * Math.sin(u * Math.PI) + q.rest * u, q.spin * 0.4 * u, q.half * (q.tip * Math.sin(u * Math.PI * 0.9) * 0.8 + q.rest)); }
        }
        M.makeRotationFromEuler(Eu);
        for (let i = q.i0 * 3; i < q.i1 * 3; i += 3) {
          V.set(p0[i] - q.x, p0[i + 1], p0[i + 2] - q.z).applyMatrix4(M); pos.array[i] = V.x + x; pos.array[i + 1] = V.y + y; pos.array[i + 2] = V.z + z;
          V.set(n0[i], n0[i + 1], n0[i + 2]).applyMatrix4(M); nor.array[i] = V.x; nor.array[i + 1] = V.y; nor.array[i + 2] = V.z;
        }
      }
      pos.needsUpdate = nor.needsUpdate = true;
    };
    return { update(dt, time) {
      const th = c.thing, trap = c.game.task?.traps?.find(x => x.at === th.name), strain = Math.max(th.v * 2.2, trap ? trap.v : 0);
      if (th.v >= 0.5) { if (t < 0) t = first ? 9 : 0; else if (t < 5) t += dt; else { first = false; return; } } else { t = -1; if (strain <= 0 && still) { first = false; return; } }
      still = t < 0 && strain <= 0; first = false;
      lay(strain, time);
    } };
  } })(c);
};

export default define({ look: 'rooftop', lookOpts: look, mats: ['wood', 'iron', 'rust', 'brickDark', 'roof'] }, (s, k) => {
  // ---------------------------------------------------------------- the city around
  const r = rng(31), B = [{ id: 'base', x: 0, z: 0, w: 24, d: 20, h: Y, style: 'warehouse', fixed: true, walk: true, lit: 0.06, damage: 0.25, crown: 'none', form: 'building' }];
  const pitch = 44, roads = [];
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 4; j++) {
    if (!i && !j) continue;
    const cx = i * pitch, cz = j * pitch, far = Math.hypot(cx, cz);
    if (far > 150) continue;
    const front = j > 0 && Math.abs(i) <= 1;
    for (let q = 0; q < 2; q++) {
      const w = 13.5, d = 28, x = cx + (q ? 7.2 : -7.2);
      // low roofs in front so the view runs on; towers behind and beside
      let h = front ? r.range(12, 24) + j * 5 : r.range(20, 55) + far * 0.25;
      if (j < 0 && Math.abs(i) <= 1) h = j === -1 ? r.range(22, 32) : r.range(45, 90);
      if (j === 0 && Math.abs(i) === 1) h = i < 0 ? 40.8 : 23.8;
      h = Math.round(h / 3.4) * 3.4;
      const style = h > 60 ? r.pick(['deco', 'gothic', 'spire', 'office']) : r.pick(['tenement', 'warehouse', 'hotel', 'office', 'victorian', 'industrial']);
      const crown = front ? r.pick(['tank', 'clutter', 'chimneys', 'penthouse', 'mansard']) : j === -1 && !i ? 'clutter' : '';
      B.push({ id: `k${i}_${j}_${q}`, x, z: cz, w, d, h, yaw: j > 0 ? N : 0, style, crown, seed: r.int(1, 1e6), solid: false, lit: r.range(0.2, 0.45), sign: r() < 0.3 ? r.pick(['HOTEL', 'BAR', 'ROOMS', 'CAFE', 'DRUGS']) : '' });
    }
  }
  for (let i = -3; i < 3; i++) { const a = (i + 0.5) * pitch; roads.push({ from: [a, -150], to: [a, 200], width: 12 }, { from: [-150, a], to: [150, a], width: 12 }); }
  k.city({ seed: 31, ground: 0, buildings: B, view: { streets: { roads, props: { density: 0.4 } }, traffic: { density: 0.5, parked: false }, skyline: { inner: 170 } } });
  k.world.ground = 0; k.y = Y;

  // ---------------------------------------------------------------- pictures
  signFiles(s, { lit: 0.07, color: 0xc8c0b0 });
  const clip = (head, sub) => (g, w, h, rr) => {
    paper(g, w, h, rr, '#d6ccb0', 1.1);
    head.split('\n').forEach((l, i) => text(g, l, w / 2, 40 + i * 40, 40, { font: 'serif', max: w - 24, color: '#1a1612' }));
    text(g, sub, w / 2, 124, 17, { font: 'serif', style: 'italic', max: w - 30 });
    g.fillStyle = '#222'; g.fillRect(14, 140, w - 28, 2);
    lines(g, 14, 152, w / 2 - 20, h - 165, rr, { step: 8 }); lines(g, w / 2 + 6, 152, w / 2 - 20, h - 165, rr, { step: 8 });
    g.fillStyle = 'rgba(80,60,30,.2)'; g.fillRect(0, h / 2, w, 3);
  };
  s.pic('c1', 256, 340, clip('KILLER\nSTRIKES AGAIN', 'Sixth victim found in hotel room'));
  s.pic('c2', 256, 340, clip('KILLER STALKS\nTHE CITY', 'Police baffled by strange markings'));
  s.pic('c3', 256, 340, clip('MANHUNT\nWIDENS', 'Suspect still at large'));
  s.pic('c4', 256, 340, clip('NO CLUES IN\nSLAYINGS', 'Inspector vows to press on'));
  s.pic('danger', 256, 128, ART.label('DANGER\nKEEP OFF', { bg: '#b8a878', fg: '#7a1a12', font: 'cond', weight: '', age: 1.6, border: '#7a1a12' }));
  s.pic('works', 384, 96, ART.label('MERIDIAN SIGN CO.', { bg: '#2a2a26', fg: '#b8a878', font: 'cond', weight: '', age: 1.4 }));
  s.pic('win', 128, 192, (g, w, h, rr) => { vgrad(g, 0, 0, w, h, '#e8d8a0', '#a89860'); blob(g, w / 2, h * 0.4, 80, 'rgba(255,250,220,.6)'); g.fillStyle = '#1a1814'; g.fillRect(w / 2 - 3, 0, 6, h); for (let i = 1; i < 4; i++) g.fillRect(0, i * h / 4 - 3, w, 6); age(g, w, h, rr, 1); }, 'lit');
  s.sheetOpts = { lit: { k: 1.1 } };

  // ---------------------------------------------------------------- the roof
  s.g(b => {
    b.use(['roof', { color: 0x2e2c2a }]); b.flat(0, Y + 0.02, 0, 23.4, 19.4);
    // parapet
    b.use(BRICK);
    for (const [x, z, w, d] of [[0, 9.8, 24, 0.4], [0, -9.8, 24, 0.4], [11.8, 0, 0.4, 20], [-11.8, 0, 0.4, 20]]) b.box(x, Y - 0.2, z, w, 1.1, d, { bev: 0 });
    b.use(['concrete', { color: 0x5a5850 }]);
    for (const [x, z, w, d] of [[0, 9.8, 24.1, 0.52], [0, -9.8, 24.1, 0.52], [11.8, 0, 0.52, 20.1], [-11.8, 0, 0.52, 20.1]]) b.box(x, Y + 0.9, z, w, 0.12, d);
  });
  for (const [x, z, sz] of [[3, 7.5, 3], [-5, 8, 2.4], [8, 6.5, 2], [-10, 0, 2.5], [10.5, -3, 2]]) s.decal('puddle', x, Y + 0.03, z, sz, { rot: x });

  // the stair hut John comes out of
  const HX = 5.5, HZ = 7.2;
  s.solid(HX + 1.3, Y, HZ, 2.6, 3, 2.6);
  s.g(b => b.at(HX, Y, HZ, W, () => {
    b.use(BRICK); b.box(0, 0, -1.3, 2.6, 2.9, 2.6, { bev: 0.02 });
    b.use(['concrete', { color: 0x5a5850 }]); b.box(0, 2.9, -1.3, 2.9, 0.16, 2.9);
    b.use('rubber'); b.face(0, 1.05, 0.005, 1.1, 2.1);
    b.use(IRON); b.frame(PR.plain(0.1, 0.06), 0, 1.05, 0, 1.1, 2.1, { open: true });
    b.at(-0.55, 0, 0.03, -1.9, () => { b.use(['painted', { color: 0x3c4a40, wear: 1.5 }]); b.box(0.54, 0.02, 0, 1.08, 2.06, 0.05); });
    b.use(IRON); b.box(0, 2.4, 0.1, 0.16, 0.1, 0.2);
    b.glow(0xffd890, 6); b.ball(0, 2.33, 0.16, 0.06, { seg: 8 });
    b.use(IRON); for (let i = 0; i < 4; i++) b.at(0, 2.33, 0.16, i * 0.8, () => b.ring(0, 0, 0, 0.09, 0.006, { seg: 10, m: 3 }));
    b.card('win', 0.15, 1.5, 0.008, 0.5, 0.8, { k: 0.08 });
    // chimney stack beside it
    b.pop(); b.push(-10.6, Y, -6.5);
    b.use(BRICK); b.box(0, 0, 0, 1.0, 4.2, 1.4); b.use(['concrete', { color: 0x5a5850 }]); b.box(0, 4.2, 0, 1.2, 0.15, 1.6);
    b.use(['brick', { color: 0x6a4030 }]); for (const q of [-0.35, 0.35]) b.cyl(0, 4.35, q, 0.18, 0.5, { r2: 0.14, seg: 10 });
  }));
  s.solid(-10.6, Y, -6.5, 1.0, 4, 1.4);
  s.light(HX - 0.8, Y + 2.2, HZ, 14, 0xffc880, 11);
  s.light(-3, Y + 3.5, 8, 14, 0xc8d8a0, 10);
  s.light(HX - 0.3, Y + 1.4, HZ, 3, 0xc8d8b0, 4);

  // ---------------------------------------------------------------- the deck
  const [ax, az] = ROOF.p1, [bx, bz] = ROOF.p2, HW = 2, HD = 1.5;
  const parts = [[-9, -5, 9, az - HD], [-9, az + HD, 9, Z1], [-9, az - HD, ax - HW, az + HD], [ax + HW, az - HD, bx - HW, az + HD], [bx + HW, az - HD, 9, az + HD], [-8.3, Z1, -6.7, 5.8]];
  for (const p of parts) s.slab(p[0], p[1], p[2], p[3], D, 0.15);
  k.thing('planks1', { at: [ax, D - 0.15, az], solid: [4, 0.15, 3], solidWhen: 'off', lift: 0.2, size: 2 }, t => t.draw(c => { c.root.position.y = 0.15; return trapdoor(s, 4, 3, 5)(c); }));
  k.thing('planks2', { at: [bx, D - 0.15, bz], solid: [4, 0.15, 3], solidWhen: 'off', lift: 0.2, size: 2 }, t => t.draw(c => { c.root.position.y = 0.15; return trapdoor(s, 4, 3, 9)(c); }));
  k.stairs(-2.5, Y, 5, 1.6, 4.2, 3, W, null);
  for (const [x, z, w, d] of [[9.1, -0.5, 0.2, 9], [-9.1, -0.5, 0.2, 9], [1.15, Z1 + 0.1, 15.7, 0.2], [-8.65, Z1 + 0.1, 0.7, 0.2], [-7.5, 5.9, 1.6, 0.2], [-8.4, 4.9, 0.2, 1.8]]) k.block(x, D, z, w, 1.5, d);
  k.block(0, Y, -0.6, 18, 2.6, 9); // nobody wanders under the scaffold
  k.box(0, Y, SZ - 0.2, 18.4, 12, 0.4, null, { solid: true, cam: true });

  s.g(b => {
    for (const p of parts) decking(b, p[0], p[1], p[2], p[3], D);
    // joists and posts
    b.use(TIMBER_DARK);
    for (const z of [-4.9, az - HD - 0.08, az + HD + 0.08, Z1 - 0.1]) b.box(0, D - 0.35, z, 18.2, 0.28, 0.16, { grain: true });
    for (const x of [-8.9, ax - HW - 0.08, ax + HW + 0.08, 0, bx - HW - 0.08, bx + HW + 0.08, 8.9]) b.box(x, D - 0.33, -0.5, 0.16, 0.26, 9, { grain: true });
    const PX = [-8.9, -6.6, -2.4, 0, 2.4, 6.6, 8.9], PZ = [-4.9, az - HD - 0.08, az + HD + 0.08, Z1 - 0.1];
    for (const x of PX) for (const z of PZ) b.box(x, Y, z, 0.2, 3, 0.2, { grain: true });
    for (const [x, z] of [[-8.2, 5.7], [-6.8, 5.7]]) b.box(x, Y, z, 0.18, 3, 0.18, { grain: true });
    for (let i = 0; i < PX.length - 1; i++) {
      const a = PX[i], c = PX[i + 1];
      b.beam([a, Y + 0.2, Z1], [c, D - 0.4, Z1], 0.12, 0.06, { bev: 0 }); b.beam([c, Y + 0.2, Z1 + 0.06], [a, D - 0.4, Z1 + 0.06], 0.12, 0.06, { bev: 0 });
      if (b.level) b.beam([a, Y + 0.2, -4.9], [c, D - 0.4, -4.9], 0.12, 0.06, { bev: 0 });
    }
    for (const x of [-9.02, 9.02]) for (let i = 0; i < PZ.length - 1; i++) { b.beam([x, Y + 0.2, PZ[i]], [x, D - 0.4, PZ[i + 1]], 0.06, 0.12, { bev: 0 }); b.beam([x, Y + 0.2, PZ[i + 1]], [x, D - 0.4, PZ[i]], 0.06, 0.12, { bev: 0 }); }
    b.box(0, Y + 0.1, Z1 - 0.1, 18.2, 0.16, 0.16, { grain: true });
    // broken stubs around the holes
    b.use(DECK);
    for (const [cx, cz] of [ROOF.p1, ROOF.p2]) for (let i = 0; i < b.n(14); i++) { const sg = i % 2 ? 1 : -1; b.box(cx + sg * (HW - 0.1), D - 0.075, cz + b.r.range(-1.4, 1.4), b.r.range(0.2, 0.5), 0.06, 0.2, { bev: 0, k: 0.8 }); }

    // stairs
    b.use(TIMBER_DARK);
    for (const z of [4.25, 5.75]) b.beam([-2.4, Y - 0.05, z], [-6.75, D - 0.1, z], 0.08, 0.28);
    b.use(DECK);
    for (let i = 0; i < 15; i++) b.box(-2.5 - (i + 0.5) * 0.28, Y + (i + 1) * 0.2 - 0.06, 5, 0.3, 0.06, 1.56, { grain: true, k: b.r.range(0.75, 1.1) });
    b.use(TIMBER_DARK); b.box(-4.6, Y, 5.75, 0.14, 1.5, 0.14); b.box(-4.6, Y, 4.25, 0.14, 1.5, 0.14);

    // iron railing
    b.use(IRON);
    const rail = (x0, z0, y0, x1, z1, y1) => {
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.8));
      for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t; b.rod([x, y - 0.1, z], [x, y + 1.05, z], 0.025, { seg: 6 }); }
      b.rod([x0, y0 + 1.05, z0], [x1, y1 + 1.05, z1], 0.028, { seg: 6 }); b.rod([x0, y0 + 0.55, z0], [x1, y1 + 0.55, z1], 0.016, { seg: 5 });
    };
    rail(-6.7, Z1, D, 9, Z1, D); rail(9, Z1, D, 9, -5, D); rail(-9, -5, D, -9, Z1, D); rail(-9, Z1, D, -8.3, Z1, D);
    rail(-8.3, Z1, D, -8.3, 5.8, D); rail(-8.3, 5.8, D, -6.7, 5.8, D); rail(-6.7, 5.8, D, -2.5, 5.8, Y);
    // toe board
    b.use(TIMBER); b.box(1.15, D, Z1 - 0.03, 15.7, 0.14, 0.04, { grain: true, bev: 0 });
    b.at(-1.2, D + 0.62, Z1 + 0.04, 0, () => { b.use(TIMBER); b.box(0, -0.01, -0.012, 0.72, 0.37, 0.02, { bev: 0 }); b.card('danger', 0, 0.175, 0, 0.7, 0.35); }, 0, 0.05);
  });

  // ---------------------------------------------------------------- the sign
  s.g(b => b.at(0, SY, SZ, 0, () => {
    board(b); frame(b, SY - Y, { back: 3.6 });
    // a skirt of boards closes the gap under the sign
    b.use(TIMBER_DARK); for (let i = 0; i < 4; i++) b.box(0, -0.8 + i * 0.2 - 0.02, -0.1, 18, 0.18, 0.05, { grain: true, bev: 0, k: 0.8 + (i % 2) * 0.2 });
  }));
  k.thing('arm', { at: PIV, size: 2, lift: 1.5 }, t => t.draw(wavingArm(s, { strike: 'strike' })));
  k.thing('strike', { at: PIV, size: 0.1 }); k.thing('gloom', { at: PIV, size: 0.1 });

  // the works: gears behind the opening and under the deck, driven by a motor on the roof
  const [px, py] = PIV;
  const gears = [[px, py, SZ - 0.75, 0.9, 1], [px - 1.35, py + 0.75, SZ - 0.75, 0.75, -1.2], [px - 2.6, py + 1.75, SZ - 0.75, 0.95, 0.95], [px - 3.9, py + 2.5, SZ - 0.8, 0.6, -1.5],
    [px, Y + 1.5, SZ - 0.75, 1.1, -0.8], [ax - 0.6, Y + 1.4, az - 1.2, 1.15, 0.8], [ax + 1.0, Y + 1.1, az - 1.2, 0.7, -1.3], [bx + 0.5, Y + 1.4, bz - 1.2, 1.15, -0.8], [bx - 1.1, Y + 1.1, bz - 1.2, 0.7, 1.3], [0, Y + 1.5, 3.4, 1.2, 0.7], [-4.5, Y + 1.5, 3.4, 1.0, -0.85], [4.5, Y + 1.5, 3.4, 1.0, -0.85]];
  k.draw(async c => {
    const G = [];
    await Promise.all(gears.filter((g, i) => c.R.q.level || i < 4).map(([x, y, z, R, sp]) => s.piece(b => { b.use(RUST); cog(b, R, Math.round(R * 16) + 6, 0.14, 5); }, { at: [x, y, z], dyn: true, then: g => { G.push({ g, sp }); } })(c)));
    let k2 = 1;
    return { update(dt) { const v = c.game.things.arm?.v || 0; k2 = damp(k2, c.game.frozen ? 0 : 1 + v * 7, 3, dt); for (const q of G) q.g.rotation.z += q.sp * T.gearRadPerSec * k2 * dt; } };
  });
  s.g(b => {
    b.use(IRON);
    for (const [x, y, z] of gears) b.rod([x, y, z - 0.5], [x, y, z + 0.25], 0.06, { seg: 6 });
    for (const [x, y, z] of gears.slice(5)) { b.box(x, Y, z - 0.45, 0.14, y - Y, 0.14, { bev: 0 }); }
    b.rod([-9, Y + 1.5, 3.0], [9, Y + 1.5, 3.0], 0.06, { seg: 6 });
    // drive chain up to the axle
    for (const q of [-0.5, 0.5]) b.rod([px + q * 1.9, Y + 1.5, SZ - 0.95], [px + q * 1.5, py, SZ - 0.95], 0.03, { seg: 4 });
    // motor
    b.use(['painted', { color: 0x34443a, wear: 1.5 }]); b.box(px + 2, Y, SZ - 1.2, 1.4, 1.1, 1.0, { bev: 0.04 });
    b.at(px + 2, Y + 1.5, SZ - 1.2, 0, () => b.cyl(0, -0.6, 0, 0.4, 1.2, { seg: 14 }), 0, Math.PI / 2);
    b.card('works', px + 2, Y + 0.7, SZ - 0.69, 1.2, 0.3);
    // switch box at the end of the deck
    b.use(IRON); b.box(8.6, D + 1.0, -4.95, 0.5, 0.7, 0.2); b.pipe([[8.6, D + 1.7, -5.0], [8.6, SY + 2, -5.6]], 0.03);
  });
  // ropes and cables strung through the frame
  s.some(b => {
    C.cloth(b, 0x7a6a50);
    for (let i = 0; i < 9; i++) { const x = -8.5 + i * 2.1 + b.r() * 0.5; b.tube([[x, D - 0.3, Z1 + 0.15], [x + 0.1, Y + 1.4, Z1 + 0.25], [x - 0.05, Y + 0.3 + b.r(), Z1 + 0.2]], 0.025, { n: 6, seg: 5 }); }
    for (let i = 0; i < 6; i++) { const x = -8 + i * 3.2; b.cable([x, SY + 6.5, SZ - 0.6], [x + 1.5, Y + 0.2, -9.4], 0.4, 0.025); }
    b.use('rubber');
    for (let i = 0; i < 5; i++) b.cable([-9, D - 0.5 - i * 0.12, Z1 + 0.2 + i * 0.03], [9, D - 0.6 - i * 0.1, Z1 + 0.2], 0.5 + i * 0.25, 0.018, 14);
    b.cable([-8.6, SY + 4.5, SZ - 0.3], [-29, Y + 6, -4], 2, 0.03, 12);
  });

  // ---------------------------------------------------------------- light
  const WARM = 0xffdcae;
  // three real lights stand in for the row of six lamps
  [[-5.7, 0], [0, 1], [5.7, 2]].forEach(([x, i]) => s.lamp('sign' + i, x, SY + LAMP_Y - 0.4, SZ + 3.6, { target: [x, SY + 3, SZ], color: WARM, intensity: 110, range: 22, angle: 0.85, penumbra: 0.8, shadow: i === 1, priority: 3, cast: false }));
  // spill from the board onto the people in front of it
  s.lamp('spill0', -3, D + 3.2, -3.6, { color: 0xffe0b8, intensity: 16, range: 11, priority: 2, cast: false });
  s.lamp('spill1', 4, D + 3.2, -3.2, { color: 0xffe0b8, intensity: 14, range: 11, priority: 2, cast: false });
  s.light(0, D + 7, 7, 40, 0x88a8b0, 24, { cast: false });
  s.light(-8, D + 2.5, 2, 8, 0xa8c0a0, 9);
  // work lamps glowing up through the boards
  s.light(ax, Y + 1.6, az + 0.8, 22, 0xd8e070, 7); s.light(bx, Y + 1.6, bz + 0.8, 22, 0xd8e070, 7); s.light(0, Y + 1.5, 2.5, 16, 0xd8d070, 10);
  s.light(px - 2.5, py + 1.5, SZ - 2.2, 14, 0xc8d890, 7);
  s.g(b => { for (const [x, y, z] of [[ax, Y + 2.3, az + 1.3], [bx, Y + 2.3, bz + 1.3], [1.2, Y + 2.3, 3.6], [-5.5, Y + 2.3, 3.6], [5.5, Y + 2.3, 3.6]]) { b.glow(0xe8e890, 6); b.ball(x, y, z, 0.07, { seg: 8 }); b.use('rubber'); b.cyl(x, y, z, 0.01, 0.4, { seg: 4, open: true }); } });
  s.hook(c => {
    const h = halos(c, lampGlows(0, SY, SZ), { k: 0.16 });
    const cn = cones(c, LAMPS.map(x => [[x, SY + LAMP_Y, SZ + LAMP_Z], [x, SY + 3.5, SZ + 0.3], 0.3, 2.2, WARM, 1]), { k: 0.035 });
    const mats = [s.fileMat.shellsign, s.fileMat.shellarm].filter(Boolean), base = mats[0]?.emissiveIntensity || 0;
    let v = 1;
    return { update(dt, t) {
      cn.update(dt, t);
      const th = c.game.things.arm, strain = th ? th.v : 0, fl = c.R.settings?.flash ?? 1;
      const want = (1 - 0.6 * (c.game.things.gloom?.v || 0)) * (1 - strain * 0.35 * fl * (0.5 + 0.5 * Math.sin(t * 15)));
      v = damp(v, want, 12, dt);
      h.set(v); cn.set(v);
      for (const n of ['sign0', 'sign1', 'sign2']) dim(s.live[n], v);
      for (const n of ['spill0', 'spill1']) dim(s.live[n], 0.4 + 0.6 * v);
      for (const m of mats) m.emissiveIntensity = base * v;
    } };
  });
  s.emit('motes', 0, D + 2.5, -2.5, [14, 4, 4]);
  s.emit('smoke', -10.6, Y + 4.9, -6.5, 0.8, { rate: 0.5 });

  // ---------------------------------------------------------------- odds and ends
  s.thing('clips', { at: [ROOF.clips[0], D, ROOF.clips[1]], yaw: 0.3, show: false, lift: 0.05, size: 0.4, piece: { shadow: false } }, b => {
    [['c1', 0, 0, 0.1], ['c2', 0.22, 0.08, -0.5], ['c3', -0.2, 0.12, 0.7], ['c4', 0.05, -0.22, 2.6], ['c1', -0.35, -0.15, 1.9], ['c2', 0.4, -0.2, 1.2]].forEach(([n, x, z, a], i) => b.lie(n, x, 0.012 + i * 0.004, z, 0.2, 0.27, a, { k: 0.9 }));
  });
  s.g(b => {
    // paint tins and a ladder left by the signwriters
    b.at(8.3, D, -4.4, 0.4, () => { crate(b, 0, 0, 0, 0.7, 0.5, 0.5, 0, TIMBER); for (const [x, z, c] of [[-0.15, 0, 0x8a3028], [0.15, 0.05, 0x3a6a8a]]) { C.metal(b, 0x8a8a84); b.cyl(x, 0.5, z, 0.1, 0.22, { seg: 10 }); C.paint(b, c); b.disc(x, 0.722, z, 0.09, { up: true, seg: 10 }); } });
    b.use(TIMBER); b.at(-8.5, D, -4.3, 0.5, () => { for (const q of [-0.25, 0.25]) b.beam([q, 0, 0.5], [q, 3.2, -0.5], 0.05, 0.08, { bev: 0 }); for (let i = 1; i < 10; i++) b.box(0, i * 0.32, 0.5 - i * 0.1, 0.5, 0.04, 0.05, { bev: 0 }); });
    // spare planks
    b.use(DECK); for (let i = 0; i < 5; i++) b.box(8.5 + (i % 2) * 0.05, D + i * 0.06, 1.5 + i * 0.07, 0.25, 0.06, 2.6, { yaw: i * 0.04, grain: true, bev: 0 });
    // vents on the roof
    b.use(IRON); for (const [x, z] of [[-10.5, -3], [-10.4, 6.5], [10.6, 1]]) { b.cyl(x, Y, z, 0.25, 1.3, { seg: 12 }); b.lathe(x, Y + 1.3, z, [[0.25, 0], [0.45, 0.05], [0.1, 0.35], [0, 0.36]], { seg: 12 }); }
  });
  k.block(8.3, D, -4.4, 0.7, 0.6, 0.6); k.block(-8.5, D, -4.4, 0.8, 2, 0.8);
  s.scatter('derelict', -10, 6.2, 4.5, 9.3, { y: Y, count: 10 });
  for (const [id, x, z, a] of [['coil', -8.3, 1.0, 0], ['tin', 7.6, -4.5, 1], ['bucket', -7.6, -4.5, 0], ['cable', 8.4, -2, 2]]) s.bit(id, x, D, z, a);

  // ---------------------------------------------------------------- places
  k.y = D; k.area(-11.5, -9.5, 11.5, 9.5); k.bounds = [-12, Y, -10, 12, D + 12, 10];
  const [mx, mz] = ROOF.mid;
  s.marks([['start', 3.6, 6.6, W - 0.3, Y], ['land', ROOF.land[0], ROOF.land[1], N], ['deck', -7.5, 3, E], ['view', -1, 3.2, S], ['mid', mx, mz, S],
    ['h1', ROOF.hand[0], ROOF.hand[1], E], ['h2', -7.6, -2.2, E], ['h3', 7.2, -2.8, W], ['h4', -8, 2.8, E],
    ['p1', ax, az, E], ['p2', bx, bz, W], ['underArm', ROOF.quick[0], ROOF.quick[1], -1.0], ['east', 7.5, 2.5, W], ['flee', -7.5, 3.6, S]]);
  k.shot('main', [-9, Y + 1.2, 22], [0, SY + 3.2, SZ], { to: [-5, D + 1.5, 17], at2: [0.5, SY + 3.6, SZ], dur: 7, fov: 50 });
  k.shot('city', [-2.0, D + 1.9, 1.2], [-6, D - 2, 80], { to: [-1.8, D + 2.3, 1.8], at2: [2, D, 80], dur: 8, fov: 55 });
  s.inherit();
});
