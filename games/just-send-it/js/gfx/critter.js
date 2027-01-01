// The racers: chunky critters in stunt suits, built facing +Z.
import * as THREE from 'three';
import { RigDef } from './rig.js';
import { G, prism, starShape, shade, toon } from './kit.js';
import { SKINS } from '../content.js';
import { clamp, damp } from '../rng.js';
import { T } from '../tuning.js';

const defs = new Map();
let cm;
const capeMat = () => cm ??= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#221122' });
const INK = '#231a2e';
const STAR = starShape(5, 0.5, 0.24);

function def(i) {
  if (defs.has(i)) return defs.get(i);
  const S = SKINS[i], k = S.kind;
  const R = new RigDef();
  R.bone('hips', null, 0, 0.62, 0).bone('chest', 'hips', 0, 0.72, 0).bone('head', 'chest', 0, 1.18, 0)
    .bone('armL', 'chest', 0.36, 1.08, 0).bone('armR', 'chest', -0.36, 1.08, 0)
    .bone('legL', 'hips', 0.19, 0.6, 0).bone('legR', 'hips', -0.19, 0.6, 0)
    .bone('earL', 'head', 0.3, 1.86, -0.02).bone('earR', 'head', -0.3, 1.86, -0.02)
    .bone('tail', 'hips', 0, 0.66, -0.28)
    .bone('eyes', 'head', 0, 1.6, 0.36).bone('mouth', 'head', 0, 1.4, 0.44);

  // Body in a jumpsuit.
  R.on('hips', g => {
    g.ball(S.suit, 0, 0.66, 0, 0.66, 0.5, 0.56);
    g.cyl(INK, 0, 0.76, 0, 0.69, 0.1, 0.6, 1, 14);
    g.rbox(S.trim, 0, 0.76, 0.3, 0.16, 0.13, 0.06);
  });
  R.on('chest', g => {
    g.ball(S.suit, 0, 0.95, 0, 0.72, 0.68, 0.6, 0, 0, 0, shade(S.suit, 0.85));
    g.add(prism(STAR, 0.3, 0.05), S.trim, 0, 0.98, 0.29, 0.3, 0.3, 0.2);
    g.add(G.torus(0.11, Math.PI * 2, 6, 16), S.cape, 0, 1.2, 0, 0.56, 0.5, 0.7, Math.PI / 2);
  });
  for (const [n, s] of [['L', 1], ['R', -1]]) {
    R.on('arm' + n, g => {
      g.ball(S.suit, 0, -0.02, 0, 0.27);
      g.add(G.capsule(0.8), S.suit, s * 0.03, -0.17, 0, 0.21, 0.2, 0.21);
      g.cyl(S.trim, s * 0.03, -0.29, 0, 0.23, 0.07, 0.23);
      g.ball(k === 'penguin' ? S.fur : '#ffffff', s * 0.03, -0.4, 0.01, 0.25, 0.24, 0.25);
    }, true);
    R.on('leg' + n, g => {
      g.add(G.capsule(0.8), shade(S.suit, 0.9), 0, -0.2, 0, 0.27, 0.24, 0.27);
      g.rbox('#ffffff', 0, -0.5, 0.07, 0.32, 0.22, 0.48);
      g.rbox(S.trim, 0, -0.58, 0.07, 0.34, 0.09, 0.5);
      g.box(S.suit, 0, -0.47, 0.2, 0.33, 0.05, 0.08);
    }, true);
  }
  head(R, S, k);
  tail(R, S, k);
  R.done();
  defs.set(i, R);
  return R;
}

function head(R, S, k) {
  const F = S.fur, F2 = S.fur2, dark = shade(F, 0.82);
  let eyeY = 1.62, eyeZ = 0.37, eyeX = 0.17, mouthZ = 0.47, mouthY = 1.4;
  const H = fn => R.on('head', fn);
  const goggles = (y = 1.86, z = 0.27, tilt = -0.75) => H(g => {
    g.add(G.torus(0.06, Math.PI * 2, 6, 20), shade(S.cape, 0.9), 0, 1.79, -0.01, 0.8, 0.74, 1.3, Math.PI / 2 - 0.3);
    for (const s of [-1, 1]) {
      g.at(s * 0.15, y + 0.03, z + 0.07, s * 0.25, 0.9, tilt);
      g.cyl('#ffd23f', 0, 0, 0, 0.27, 0.1, 0.27, 1, 14, Math.PI / 2);
      g.cyl('#7fe8ff', 0, 0, 0.03, 0.2, 0.08, 0.2, 1, 14, Math.PI / 2, 0, 0, '#2a8fd8');
      g.lo('#ffffff', -0.04, 0.04, 0.075, 0.06, 0.06, 0.02);
      g.end();
    }
  });
  switch (k) {
    case 'dog':
      H(g => {
        g.ball(F, 0, 1.58, 0, 0.92, 0.82, 0.84, 0, 0, 0, dark);
        g.ball(F2, 0, 1.45, 0.3, 0.56, 0.38, 0.42);
        g.ball(F2, 0.2, 1.66, 0.31, 0.26, 0.3, 0.14);
        g.ball(INK, 0, 1.56, 0.51, 0.2, 0.14, 0.13);
        g.lo('#ffffff', 0.04, 1.59, 0.565, 0.05, 0.03, 0.02);
      });
      mouthZ = 0.47; mouthY = 1.39; eyeZ = 0.375; eyeY = 1.68;
      for (const [n, s] of [['earL', 1], ['earR', -1]]) R.on(n, g => { g.ball(shade(F, 0.72), s * 0.17, -0.24, 0, 0.2, 0.56, 0.36, 0, 0, s * 0.25); }, true);
      goggles(1.9, 0.25);
      break;
    case 'capy':
      H(g => {
        g.add(G.rbox(0.24), F, 0, 1.58, 0.08, 0.8, 0.72, 0.98, 0, 0, 0, dark);
        g.add(G.rbox(0.2), F2, 0, 1.49, 0.52, 0.62, 0.42, 0.3);
        for (const s of [-1, 1]) { g.lo(INK, s * 0.13, 1.6, 0.675, 0.08, 0.06, 0.04); g.lo('#ff9a8a', s * 0.36, 1.6, 0.5, 0.1, 0.08, 0.1); }
        // The obligatory orange, worn like a crown.
        g.ball('#ff9a1a', 0, 2.06, 0.02, 0.3, 0.27, 0.3);
        g.lo('#4caf50', 0.06, 2.21, 0.02, 0.14, 0.04, 0.08, 0, 0, 0.4);
      });
      eyeX = 0.25; eyeY = 1.8; eyeZ = 0.565; mouthZ = 0.675; mouthY = 1.42;
      for (const [n, s] of [['earL', 1], ['earR', -1]]) R.on(n, g => { g.ball(F2, s * 0.04, 0.08, -0.15, 0.2, 0.2, 0.12); }, true);
      break;
    case 'fox': case 'cat':
      H(g => {
        g.ball(F, 0, 1.58, 0, 0.94, 0.8, 0.82, 0, 0, 0, dark);
        for (const s of [-1, 1]) {
          g.ball(F2, s * 0.2, 1.45, 0.24, 0.46, 0.32, 0.36);
          if (k === 'fox') g.cone(F2, s * 0.46, 1.47, 0.05, 0.26, 0.3, 0.26, 8, 0, 0, -s * 1.75);
          else for (const d of [-1, 1]) g.box(INK, s * 0.42, 1.47 + d * 0.03, 0.3, 0.24, 0.015, 0.015, 0, -s * 0.3, s * d * 0.15);
        }
        g.ball(F2, 0, 1.47, 0.36, 0.34, 0.24, 0.26);
        g.ball(k === 'fox' ? INK : '#ff7aa0', 0, 1.55, 0.49, 0.13, 0.09, 0.09);
      });
      mouthZ = 0.455; mouthY = 1.41; eyeY = 1.66;
      for (const [n, s] of [['earL', 1], ['earR', -1]]) R.on(n, g => {
        const h = k === 'fox' ? 0.5 : 0.36;
        g.cone(F, 0, h / 2 - 0.06, 0, 0.36, h, 0.22, 8, 0, 0, -s * 0.3);
        g.cone(k === 'fox' ? INK : '#ffb3cf', s * -0.005, h / 2 - 0.1, 0.07, 0.2, h * 0.65, 0.12, 8, 0, 0, -s * 0.3);
      }, true);
      if (k === 'cat') H(g => { // space helmet collar and antenna
        g.add(G.torus(0.09, Math.PI * 2, 6, 18), '#d9dcef', 0, 1.24, 0, 0.8, 0.74, 1, Math.PI / 2);
        g.cyl('#d9dcef', 0.36, 2.0, -0.1, 0.03, 0.4, 0.03); g.lo('#ff7a00', 0.36, 2.22, -0.1, 0.12);
      });
      goggles(1.88, 0.27);
      break;
    case 'frog':
      H(g => {
        g.ball(F, 0, 1.52, 0.02, 1.08, 0.7, 0.86, 0, 0, 0, dark);
        g.ball(F2, 0, 1.36, 0.12, 0.86, 0.34, 0.62);
        for (const s of [-1, 1]) { g.ball(F, s * 0.25, 1.82, 0.12, 0.42); g.lo('#ff8fa0', s * 0.36, 1.5, 0.33, 0.16, 0.09, 0.08); }
      });
      eyeX = 0.25; eyeY = 1.84; eyeZ = 0.29; mouthZ = 0.44; mouthY = 1.5;
      H(g => { // sweatband
        g.cyl(S.suit, 0, 1.86, -0.12, 0.3, 0.3, 0.3, 0.2, 4, 0, 0.78); g.lo(S.cape, 0, 2.03, -0.12, 0.12);
      });
      break;
    case 'penguin':
      H(g => {
        g.ball(F, 0, 1.58, 0, 0.92, 0.84, 0.84, 0, 0, 0, dark);
        for (const s of [-1, 1]) g.ball(F2, s * 0.15, 1.56, 0.2, 0.5, 0.56, 0.44);
        g.cone('#ffa51a', 0, 1.52, 0.5, 0.24, 0.26, 0.16, 10, Math.PI / 2);
        // Aviator cap
        g.add(G.dome(14, 6), '#9a5a2e', 0, 1.7, -0.03, 0.98, 0.78, 0.92);
      });
      eyeZ = 0.405; eyeY = 1.63; mouthY = 1.4; mouthZ = 0.42;
      for (const [n, s] of [['earL', 1], ['earR', -1]]) R.on(n, g => g.ball('#9a5a2e', s * 0.15, -0.26, 0, 0.14, 0.36, 0.3), true);
      goggles(1.9, 0.3);
      break;
    case 'bunny':
      H(g => {
        g.ball(F, 0, 1.58, 0, 0.9, 0.8, 0.8, 0, 0, 0, '#d8cfe4');
        for (const s of [-1, 1]) { g.ball('#ffffff', s * 0.09, 1.46, 0.36, 0.24, 0.2, 0.18); g.lo(F2, s * 0.29, 1.5, 0.29, 0.16, 0.1, 0.08); }
        g.ball('#ff6f9c', 0, 1.55, 0.44, 0.12, 0.08, 0.08);
      });
      mouthZ = 0.41; mouthY = 1.37; eyeY = 1.66; eyeZ = 0.36;
      for (const [n, s] of [['earL', 1], ['earR', -1]]) R.on(n, g => {
        g.ball(F, -s * 0.08, 0.36, 0, 0.24, 0.8, 0.14, 0, 0, -s * 0.15, '#d8cfe4');
        g.ball(F2, -s * 0.08, 0.36, 0.05, 0.13, 0.6, 0.08, 0, 0, -s * 0.15);
      }, true);
      goggles(1.88, 0.27);
      break;
    case 'panda':
      H(g => {
        g.ball(F, 0, 1.58, 0, 0.98, 0.84, 0.84, 0, 0, 0, '#dcdcd4');
        for (const s of [-1, 1]) g.ball(F2, s * 0.19, 1.63, 0.33, 0.27, 0.33, 0.16, 0, s * 0.3, s * 0.5);
        g.ball(F, 0, 1.46, 0.36, 0.36, 0.24, 0.24);
        g.ball(INK, 0, 1.53, 0.48, 0.14, 0.09, 0.08);
      });
      eyeX = 0.18; eyeY = 1.64; eyeZ = 0.405; mouthZ = 0.455; mouthY = 1.41;
      for (const [n, s] of [['earL', 1], ['earR', -1]]) R.on(n, g => g.ball(F2, s * 0.05, 0.06, 0, 0.3, 0.3, 0.16), true);
      goggles(1.9, 0.27);
      break;
  }
  // Eyes: whites, pupils, sparkles. The frog and capybara carry theirs elsewhere,
  // so shift the shared eye bone content around its pivot.
  const eb = R.bones[R.find('eyes')]; eb.y = eyeY; eb.z = eyeZ;
  const mb = R.bones[R.find('mouth')]; mb.y = mouthY; mb.z = mouthZ;
  const big = k === 'frog' ? 1.35 : k === 'capy' ? 0.8 : 1;
  R.on('eyes', g => {
    for (const s of [-1, 1]) {
      g.ball('#ffffff', s * eyeX, 0, 0, 0.2 * big, 0.25 * big, 0.12, 0, 0, 0, '#e6e6f0');
      g.ball(INK, s * eyeX * 0.96, -0.01, 0.045, 0.13 * big, 0.18 * big, 0.08);
      g.lo('#ffffff', s * eyeX * 0.96 + 0.03, 0.04, 0.085, 0.055, 0.055, 0.03);
    }
  }, true);
  R.on('mouth', g => {
    const w = k === 'frog' ? 0.42 : 0.24;
    g.add(G.dome(12, 5), '#7a1830', 0, 0.03, 0, w, 0.26, 0.1, Math.PI);
    g.add(G.disc(12), '#7a1830', 0, 0.03, 0, w, 0.1, 1, -Math.PI / 2);
    g.lo('#ff7a8a', 0, -0.06, 0.035, w * 0.5, 0.06, 0.05);
    if (k === 'bunny' || k === 'capy') g.box('#ffffff', 0, 0.005, 0.05, 0.09, 0.06, 0.02);
  }, true);
}

function tail(R, S, k) {
  R.on('tail', g => {
    if (k === 'dog') g.ball(S.fur, 0, 0.12, -0.16, 0.16, 0.16, 0.42, 0.7);
    else if (k === 'fox') { g.ball(S.fur, 0, 0.1, -0.34, 0.36, 0.36, 0.7, 0.5); g.ball(S.fur2, 0, 0.27, -0.62, 0.24, 0.24, 0.3, 0.5); }
    else if (k === 'cat') { g.add(G.torus(0.08, Math.PI * 1.1, 6, 10), S.fur, 0, 0.25, -0.2, 0.6, 0.6, 0.8, 0, Math.PI / 2, Math.PI * 0.9); }
    else if (k === 'bunny' || k === 'panda') g.ball(k === 'panda' ? S.fur2 : '#ffffff', 0, 0, -0.06, 0.26);
    else if (k === 'penguin') g.cone(S.fur, 0, -0.05, -0.1, 0.3, 0.3, 0.14, 6, -2);
  }, true);
}

// ------------------------------------------------------------------ animation

const CH = ['lean', 'twist', 'roll', 'bob', 'headX', 'headY', 'headZ', 'aLx', 'aLz', 'aRx', 'aRz', 'lLx', 'lRx', 'lLz', 'spin', 'flip', 'jaw', 'cape', 'sq', 'ears'];
const blank = () => Object.fromEntries(CH.map(c => [c, 0]));

export class Critter {
  constructor(skin = 0) {
    this.skin = skin;
    this.rig = def(skin).make(toon());
    this.root = new THREE.Group();
    this.pivot = new THREE.Group(); // rotates about the middle for flips
    this.pivot.position.y = 1;
    this.rig.root.position.y = -1;
    this.rig.root.rotation.y = Math.PI;
    this.pivot.add(this.rig.root);
    this.makeCape(SKINS[skin]);
    this.root.add(this.pivot);
    this.p = blank(); this.goal = blank();
    this.phase = Math.random() * 6; this.time = Math.random() * 10;
    this.squash = 0; this.squashV = 0; this.flipA = 0; this.flipV = 0; this.spinA = 0; this.spinLeft = 0; this.flipLeft = 0;
    this.blink = 2; this.earV = 0; this.earA = 0;
  }
  // A soft cape: a small grid reshaped every frame, in model space.
  makeCape(S) {
    const geo = new THREE.PlaneGeometry(1, 1, 4, 6), n = geo.attributes.position.count, col = [];
    const a = new THREE.Color(S.cape), b = new THREE.Color(S.trim), uv = geo.attributes.uv;
    for (let i = 0; i < n; i++) { const c = uv.getY(i) < 0.1 ? b : a.clone().multiplyScalar(0.75 + uv.getY(i) * 0.3); col.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.cape = new THREE.Mesh(geo, capeMat());
    this.cape.frustumCulled = false;
    this.rig.b.chest.add(this.cape);
    this.cape.position.set(0, 0.46, -0.24);
  }
  cloth(lift, turn) {
    const pos = this.cape.geometry.attributes.position, uv = this.cape.geometry.attributes.uv, t = this.time;
    const L = Math.min(lift, 1.3), len = 0.82;
    for (let i = 0; i < pos.count; i++) {
      const u = uv.getX(i) * 2 - 1, v = 1 - uv.getY(i);
      // Integrate along a bending spine so the cloth keeps its length.
      let y = 0, z = 0;
      const N = 6, steps = Math.round(v * N);
      for (let k = 0; k < steps; k++) {
        const w = (k + 0.5) / N;
        const ang = 0.18 + L * (0.55 + w * 0.55) + Math.sin(t * (7 + L * 9) - w * 5 + u) * (0.1 + L * 0.22) * w;
        y -= Math.cos(ang) * len / N; z -= Math.sin(ang) * len / N;
      }
      const half = 0.24 + v * 0.26, curl = u * u * (0.16 - v * 0.06);
      pos.setXYZ(i, u * half + turn * v * 0.25, y + Math.abs(u) * 0.03 * v, z + curl - (1 - Math.abs(u)) * 0.04);
    }
    pos.needsUpdate = true;
    this.cape.geometry.computeVertexNormals();
  }
  kick(a) { if (T.feel.squash) this.squashV += a; }
  flip(n = 1) { this.flipLeft += Math.PI * 2 * n; }
  spin(n = 1) { this.spinLeft += Math.PI * 2 * n; }

  // pose: one of POSES plus 'idle', 'cheer', 'wave'. o: {speed, turn, vy, t}
  update(dt, pose, o = {}) {
    this.time += dt;
    const t = this.time, g = this.goal, sp = o.speed ?? 0;
    for (const c of CH) g[c] = 0;
    g.jaw = 0.5; g.cape = 0.15;
    this.phase += dt * (pose === 'run' ? 6 + sp * 0.42 : 4);
    const ph = this.phase, sn = Math.sin(ph), cs = Math.cos(ph);
    let rate = 18;
    switch (pose) {
      case 'run': {
        const a = clamp(sp / 20, 0.3, 1.3);
        g.lean = 0.22 + a * 0.12; g.bob = Math.abs(cs) * 0.12; g.lLx = sn * 1.05 * a; g.lRx = -sn * 1.05 * a;
        g.aLx = -sn * 1.1 * a; g.aRx = sn * 1.1 * a; g.aLz = g.aRz = 0.18; g.twist = sn * 0.16; g.headX = -0.2; g.cape = 1.0 + a * 0.25; g.jaw = 0.7; g.ears = 0.6;
        if (sp > 27) { g.aLx = g.aRx = 1.0; g.aLz = g.aRz = 0.5; g.lean = 0.5; }
        rate = 30; break;
      }
      case 'ready':
        g.lean = 0.55; g.bob = -0.12 + Math.sin(t * 9) * 0.015; g.lLx = -0.9; g.lRx = 0.7; g.aLx = 0.8; g.aRx = -0.9; g.headX = -0.45; g.jaw = 0.4; g.cape = 0.3; break;
      case 'hop':
        g.lean = 0.15; g.lLx = -1.0; g.lRx = 0.5; g.aLx = g.aRx = -0.5; g.aLz = g.aRz = 2.2; g.cape = 0.9; g.jaw = 1; g.ears = -0.3; break;
      case 'fly': case 'soar': {
        const w = Math.sin(t * 10) * 0.12;
        if (pose === 'soar') { // superhero
          g.lean = 1.25; g.headX = -1.0; g.aRx = -2.9; g.aRz = 0.45; g.aLx = 0.25; g.aLz = 0.35; g.lLx = 0.1 + w; g.lRx = -0.15 - w; g.lLz = 0.12;
        } else { // starfish
          g.lean = 0.5; g.headX = -0.5; g.aLx = g.aRx = -0.3; g.aLz = g.aRz = 2.0 + w; g.lLx = -0.5 + w; g.lRx = 0.4 - w; g.lLz = 0.5;
        }
        g.cape = pose === 'soar' ? 0.25 : 1.1; g.jaw = 1.2; g.ears = 1; rate = 10; break;
      }
      case 'charge':
        g.lean = 0.9; g.headX = -0.7; g.aLx = g.aRx = 1.2; g.aLz = g.aRz = 0.4; g.lLx = -1.1; g.lRx = 0.8; g.cape = 1.4; g.jaw = 1.1; g.ears = 1; rate = 30; break;
      case 'barge':
        g.lean = 0.75; g.twist = 0.7; g.headX = -0.5; g.headY = -0.6; g.aRx = -1.5; g.aRz = -0.3; g.aLx = 0.9; g.aLz = 0.5; g.lLx = -0.8; g.lRx = 0.9; g.cape = 1.5; g.jaw = 1; g.bob = 0.1; rate = 30; break;
      case 'ride':
        g.lean = 0.1; g.bob = -0.18; g.lLx = g.lRx = -1.45; g.lLz = 0.25; g.aLx = -1.3; g.aRx = -0.4; g.aRz = 2.3 + Math.sin(t * 14) * 0.3; g.cape = 1.4; g.jaw = 1.2; g.ears = 1; break;
      case 'stall': // fretting: hand to chin, shuffle
        g.lean = -0.05; g.headX = 0.25; g.headZ = Math.sin(t * 3) * 0.18; g.headY = Math.sin(t * 1.7) * 0.4;
        g.aRx = -2.0; g.aRz = -0.55; g.aLx = -1.0; g.aLz = -0.5; g.bob = -0.04 + Math.sin(t * 30) * 0.012; g.lLx = Math.sin(t * 8) * 0.15; g.jaw = 0.1; g.cape = 0.05; g.ears = -0.6; rate = 12; break;
      case 'fumble':
        g.lean = 0.1; g.lLx = sn * 0.5; g.lRx = -sn * 0.5; g.aLx = g.aRx = -1.2; g.headX = 0.35; g.jaw = 0.1; g.ears = -0.6; g.bob = -0.05; break;
      case 'flop':
        g.lean = 1.4; g.aLz = g.aRz = 1.4; g.aLx = Math.sin(t * 25) * 0.8 - 1; g.aRx = -Math.sin(t * 25) * 0.8 - 1; g.lLx = Math.sin(t * 22); g.lRx = -g.lLx; g.lLz = 0.5; g.headX = -0.8; g.jaw = 1.3; g.cape = 0.4; break;
      case 'tumble':
        g.lean = -0.5; g.roll = Math.sin(t * 20) * 0.4; g.aLz = g.aRz = 1.6; g.aLx = -1 + Math.sin(t * 30); g.aRx = -1 - Math.sin(t * 30); g.lLx = -1; g.lRx = -0.3; g.lLz = 0.4; g.jaw = 1.3; g.headX = -0.3; g.cape = 0.6; rate = 25; break;
      case 'held':
        g.sq = -0.6; break;
      case 'done': case 'cheer': {
        const j = Math.abs(Math.sin(t * 6));
        g.bob = j * 0.45; g.aLx = g.aRx = -0.3; g.aLz = g.aRz = 2.3 + Math.sin(t * 12) * 0.25; g.lLz = 0.15 + j * 0.25; g.lLx = -j * 0.5; g.jaw = 1.2; g.headX = -0.15; g.cape = 0.3 + j * 0.4; g.ears = j; break;
      }
      case 'wave':
        g.bob = Math.abs(Math.sin(t * 3)) * 0.06; g.aRx = -0.3; g.aRz = 2.2 + Math.sin(t * 10) * 0.35; g.aLz = 0.5; g.aLx = 0.2; g.headZ = Math.sin(t * 3) * 0.08; g.jaw = 1; g.lLz = 0.1; g.cape = 0.35; break;
      case 'slump':
        g.lean = 0.35; g.headX = 0.5; g.bob = -0.08; g.aLz = g.aRz = 0.05; g.jaw = 0.05; g.ears = -0.8; g.cape = 0; rate = 6; break;
      default: // idle hero stance
        g.bob = Math.sin(t * 2.6) * 0.025; g.aLz = g.aRz = 0.75; g.aLx = g.aRx = 0.35; g.lLz = 0.16; g.lean = -0.06; g.headX = -0.08; g.headY = Math.sin(t * 0.7) * 0.3; g.jaw = 0.75; g.cape = 0.35 + Math.sin(t * 1.3) * 0.1;
    }
    g.roll += -(o.turn ?? 0) * 0.32;
    if (o.look) g.headY = o.look;
    const p = this.p;
    for (const c of CH) p[c] = damp(p[c], g[c], rate, dt);

    // Springs
    const k = 260, c = 16;
    this.squashV += (-k * this.squash - c * this.squashV) * Math.min(dt, 0.033);
    this.squash = clamp(this.squash + this.squashV * Math.min(dt, 0.033), -0.45, 0.45);
    const stepA = (left, key) => { if (this[left] > 0) { const d = Math.min(this[left], dt * 15); this[left] -= d; this[key] += d; if (this[left] <= 1e-4) { this[left] = 0; this[key] = 0; } } };
    stepA('flipLeft', 'flipA'); stepA('spinLeft', 'spinA');

    const b = this.rig.b;
    const sq = this.squash + p.sq;
    this.root.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5).multiplyScalar(this.size ?? 1);
    // Model faces +Z inside a root turned around, so pitch sign flips with it.
    this.pivot.rotation.set(-(p.lean + this.flipA), this.spinA + p.twist * 0.5, -p.roll, 'YXZ');
    this.pivot.position.y = 1 + p.bob;
    b.chest.rotation.y = p.twist;
    b.head.rotation.set(p.headX, p.headY, p.headZ);
    b.armL.rotation.set(p.aLx, 0, p.aLz, 'ZXY'); b.armR.rotation.set(p.aRx, 0, -p.aRz, 'ZXY');
    b.legL.rotation.set(p.lLx, 0, p.lLz); b.legR.rotation.set(p.lRx, 0, -p.lLz);
    // Ears lag on a spring.
    this.earV += ((p.ears - this.earA) * 120 - this.earV * 9) * Math.min(dt, 0.033);
    this.earA += this.earV * Math.min(dt, 0.033);
    const kind = SKINS[this.skin].kind, floppy = kind === 'dog' ? 1 : kind === 'bunny' ? -0.8 : -0.25;
    const flap = Math.sin(t * 13) * 0.08 * (0.3 + Math.abs(p.cape));
    if (kind === 'dog') { b.earL.rotation.set(this.earA * 0.9, 0, 0.15 + Math.max(0, this.earA) * 0.9 + flap + Math.max(0, -sq)); b.earR.rotation.set(this.earA * 0.9, 0, -(0.15 + Math.max(0, this.earA) * 0.9 + flap)); }
    else { b.earL.rotation.set(this.earA * floppy + flap, 0, 0); b.earR.rotation.set(this.earA * floppy - flap, 0, 0); }
    b.tail.rotation.set(Math.sin(t * 9) * 0.2, Math.sin(t * 14) * 0.5, 0);
    this.cloth(p.cape, o.turn ?? 0);
    b.mouth.scale.set(1, 0.25 + p.jaw * 0.85, 1);
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3;
    b.eyes.scale.y = this.blink < 0 ? 0.1 : pose === 'stall' ? 0.7 : 1;
  }
}

