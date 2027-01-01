// Builds the static kitchen and its moving parts from a level layout.
import * as THREE from 'three';
import { Kit, MAT, canvasTex, shade, cylGeo } from './kit.js';
import { ingredient } from './food.js';
import { ingIcon } from './icons.js';
import { DIRS, isWalkKind } from '../core/sim.js';
import { THEMES, scenery } from './scenery.js';
import { rng } from '../core/tuning.js';

export const TOP = 0.62;

function floorTex(th, seed) {
  const R = rng(seed);
  return canvasTex(512, 512, (c, W) => {
    const [a, b, line] = th.floor;
    c.fillStyle = a; c.fillRect(0, 0, W, W);
    const n = 4, s = W / n; // 4x4 tiles per texture
    if (th.floorKind === 'wood') {
      for (let r = 0; r < 8; r++) {
        const off = R() * 256;
        for (let j = -1; j < 2; j++) {
          const x = off + j * 256, w = 256, tone = (r * 7 + ((j + 2) % 2) * 3) % 5;
          c.fillStyle = tone % 2 ? a : b; c.fillRect(x, r * 64, w, 64);
          c.fillStyle = `rgba(60,30,10,${tone * 0.018})`; c.fillRect(x, r * 64, w, 64);
          c.strokeStyle = line; c.lineWidth = 3; c.strokeRect(x, r * 64, w, 64);
          c.strokeStyle = 'rgba(90,50,20,.1)'; c.lineWidth = 2;
          for (let i = 0; i < 3; i++) { const y = r * 64 + 14 + i * 17 + tone; c.beginPath(); c.moveTo(x + 10, y); c.bezierCurveTo(x + w * 0.3, y - 5, x + w * 0.6, y + 5, x + w - 10, y); c.stroke(); }
        }
      }
    } else if (th.floorKind === 'check') {
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = (i + j) % 2 ? a : b; c.fillRect(i * 64, j * 64, 64, 64); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(i * 64 + 4, j * 64 + 4, 56, 6); }
    } else if (th.floorKind === 'plate') {
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        c.fillStyle = (i + j) % 2 ? a : b; c.fillRect(i * s, j * s, s, s);
        c.strokeStyle = line; c.lineWidth = 4; c.strokeRect(i * s + 2, j * s + 2, s - 4, s - 4);
        c.fillStyle = line; for (const [u, v] of [[12, 12], [s - 12, 12], [12, s - 12], [s - 12, s - 12]]) { c.beginPath(); c.arc(i * s + u, j * s + v, 4, 0, 7); c.fill(); }
        c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 5;
        for (let q = 0; q < 6; q++) { const u = i * s + 30 + (q % 3) * 34, v = j * s + 44 + Math.floor(q / 3) * 40; c.beginPath(); c.moveTo(u - 8, v + 6); c.lineTo(u + 8, v - 6); c.stroke(); }
      }
    } else {
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        c.fillStyle = R() < 0.5 ? a : b; c.fillRect(i * 64, j * 64, 64, 64);
        c.fillStyle = `rgba(255,255,255,${R() * 0.08})`; c.fillRect(i * 64, j * 64, 64, 64);
        c.strokeStyle = line; c.lineWidth = 3; c.strokeRect(i * 64, j * 64, 64, 64);
      }
    }
    for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(0,0,0,${R() * 0.035})`; c.fillRect(R() * W, R() * W, 3, 3); }
  }, true);
}

let beltTexture, glowTexture, blobTexture;
export function beltTex() {
  return beltTexture ??= canvasTex(128, 128, c => {
    c.fillStyle = '#3b3f4a'; c.fillRect(0, 0, 128, 128);
    c.fillStyle = '#4a4f5c'; for (let i = 0; i < 4; i++) c.fillRect(i * 32, 0, 26, 128);
    c.strokeStyle = '#ffc21a'; c.lineWidth = 12; c.lineJoin = 'miter';
    for (const x of [20, 84]) { c.beginPath(); c.moveTo(x, 34); c.lineTo(x + 26, 64); c.lineTo(x, 94); c.stroke(); }
  }, true);
}
export function glowTex() {
  return glowTexture ??= canvasTex(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
}
export function blobTex() {
  return blobTexture ??= canvasTex(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.6, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
}

function signTex(text, bg, fg, w = 256, h = 96) {
  return canvasTex(w, h, c => {
    c.fillStyle = bg; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 22); c.fill();
    c.lineWidth = 7; c.strokeStyle = '#3a2230'; c.stroke();
    c.fillStyle = fg; c.font = `${h * 0.58}px Lilita, 'Arial Rounded MT Bold', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, w / 2, h / 2 + 4, w - 30);
  });
}
const iconMats = new Map();
function iconMat(g) {
  if (!iconMats.has(g)) {
    const t = canvasTex(128, 128, c => {
      c.fillStyle = '#fff6e4'; c.beginPath(); c.roundRect(6, 6, 116, 116, 26); c.fill();
      c.lineWidth = 8; c.strokeStyle = '#3a2230'; c.stroke();
      c.drawImage(ingIcon(g), 16, 16, 96, 96);
    });
    iconMats.set(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.3 }));
  }
  return iconMats.get(g);
}

// Which way a station faces: toward open floor.
function facing(K, t) {
  let best = 1, bs = -1;
  DIRS.forEach(([dx, dz], i) => {
    const n = K.at(t.x + dx, t.z + dz);
    if (!n || !isWalkKind(n.k)) return;
    const s = (n.k === 'portal' || n.k === 'gate' ? 0 : 2) + (i === 1 ? 1 : 0);
    if (s > bs) { bs = s; best = i; }
  });
  return best;
}
const yawOf = d => [Math.PI / 2, 0, -Math.PI / 2, Math.PI][d];

export function buildWorld(K, quality = 2) {
  const th = THEMES[K.L.theme];
  const root = new THREE.Group();
  const k = new Kit(), glow = new Kit();
  k.ao = y => 0.72 + 0.28 * Math.min(1, Math.max(0, y / 0.5));
  const W = { K, root, th, anim: [], gates: [], stoves: new Map(), disposables: [], signs: [] };
  const own = o => { W.disposables.push(o); return o; };
  const R = rng(K.li * 31 + 7);

  // ---- floor
  const fpos = [], fuv = [], fcol = [], fidx = [];
  const isFloor = t => t && t.k !== 'void' && t.k !== 'gate' && t.k !== 'road';
  for (const t of K.tiles) {
    if (!isFloor(t)) continue;
    const b = fpos.length / 3;
    for (const [u, v] of [[0, 0], [0, 1], [1, 1], [1, 0]]) {
      const x = t.x + u, z = t.z + v;
      fpos.push(x, 0, z); fuv.push(x / 4, z / 4);
      // contact shading near counters
      let occ = 0;
      for (const [ox, oz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (K.solid(K.at(x + ox, z + oz))) occ++;
      const s = 1 - occ * 0.09;
      fcol.push(s, s, s);
    }
    fidx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const fg = own(new THREE.BufferGeometry());
  fg.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3));
  fg.setAttribute('normal', new THREE.Float32BufferAttribute(fpos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  fg.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2));
  fg.setAttribute('color', new THREE.Float32BufferAttribute(fcol, 3));
  fg.setIndex(fidx);
  const floor = new THREE.Mesh(fg, own(new THREE.MeshLambertMaterial({ map: own(floorTex(th, K.li + 3)), vertexColors: true })));
  floor.receiveShadow = true;
  root.add(floor);

  // ---- foundation slabs under each island
  const seen = new Set();
  W.islands = [];
  for (const t of K.tiles) {
    if (!isFloor(t) || seen.has(t.i)) continue;
    let x0 = t.x, x1 = t.x, z0 = t.z, z1 = t.z;
    const q = [t]; seen.add(t.i);
    while (q.length) {
      const a = q.pop();
      x0 = Math.min(x0, a.x); x1 = Math.max(x1, a.x); z0 = Math.min(z0, a.z); z1 = Math.max(z1, a.z);
      for (const [dx, dz] of DIRS) { const n = K.at(a.x + dx, a.z + dz); if (isFloor(n) && !seen.has(n.i)) { seen.add(n.i); q.push(n); } }
    }
    W.islands.push({ x0, x1: x1 + 1, z0, z1: z1 + 1 });
  }

  const base = (t, body = th.body, top = th.top, h = TOP) => {
    k.box(0.96, h - 0.1, 0.96, 0, 0, 0, shade(body, 0.75), 0.03);
    k.box(0.98, h - 0.2, 0.98, 0, 0.1, 0, body, 0.04);
    if (top !== null) k.box(1.0, 0.12, 1.0, 0, h - 0.12, 0, top, 0.04);
  };
  const door = (col = th.door) => {
    k.box(0.74, 0.32, 0.04, 0, 0.15, 0.49, col, 0.02);
    k.box(0.26, 0.05, 0.05, 0, 0.38, 0.52, th.handle, 0.02);
  };

  const serves = K.serves;
  for (const t of K.tiles) {
    const cx = t.x + 0.5, cz = t.z + 0.5, f = facing(K, t), yaw = yawOf(f);
    if (t.k === 'floor') continue;
    k.push(cx, 0, cz, yaw); glow.push(cx, 0, cz, yaw);
    switch (t.k) {
      case 'counter': base(t); door(); break;
      case 'board':
        base(t); door();
        k.box(0.78, 0.06, 0.6, -0.04, TOP, 0.02, 0xe8b878, 0.03);
        k.box(0.7, 0.005, 0.02, -0.04, TOP + 0.06, -0.1, 0xd09a5a, 0);
        k.box(0.7, 0.005, 0.02, -0.04, TOP + 0.06, 0.12, 0xd09a5a, 0);
        k.push(0.4, TOP + 0.02, 0, 0.1);
        k.box(0.05, 0.04, 0.16, 0, 0, 0.2, 0x4a2a1a, 0.015);
        k.box(0.09, 0.02, 0.32, -0.01, 0.005, -0.04, 0xe8eef6, 0.008);
        k.pop();
        break;
      case 'crate': {
        k.box(0.94, 0.5, 0.94, 0, 0, 0, 0xb87a40, 0.04);
        for (const y of [0.08, 0.28]) k.box(0.98, 0.14, 0.98, 0, y, 0, 0xd89a58, 0.03);
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.12, 0.66, 0.12, sx * 0.43, 0, sz * 0.43, 0xa86a34, 0.03);
        for (const s of [-1, 1]) { k.box(0.98, 0.14, 0.08, 0, 0.5, s * 0.45, 0xe0a868, 0.03); k.box(0.08, 0.14, 0.98, s * 0.45, 0.5, 0, 0xe0a868, 0.03); }
        k.box(0.84, 0.04, 0.84, 0, 0.5, 0, 0x6a4020, 0);
        const spots = [[-0.2, -0.18], [0.2, -0.2], [0, 0.02], [-0.2, 0.2], [0.21, 0.19]];
        spots.forEach(([x, z], i) => { k.push(x, 0.5 + (i === 2 ? 0.1 : 0), z, R() * 6, 0.95); ingredient(k, t.ing, false); k.pop(); });
        // label on the front lip, tilted to the camera
        const lab = new THREE.Mesh(own(new THREE.PlaneGeometry(0.5, 0.5)), iconMat(t.ing));
        lab.userData.home = [cx, cz];
        root.add(lab); W.signs.push(lab);
        break;
      }
      case 'stove': {
        if (t.ware === 2) {
          base(t, 0xa8b0bc, 0xc8d0da);
          k.box(0.7, 0.3, 0.04, 0, 0.14, 0.49, 0x8a92a0, 0.02);
          k.box(0.7, 0.03, 0.66, 0, TOP - 0.01, 0, 0x3a3a40, 0.01);
          glow.box(0.6, 0.02, 0.56, 0, TOP + 0.012, 0, 0xd89a20, 0);
          for (const s of [-1, 1]) k.box(0.1, 0.06, 0.04, s * 0.2, 0.36, 0.52, s > 0 ? 0xff4a3a : 0x3ad07a, 0.02);
        } else {
          base(t, 0xe8e4dc, 0x4a4e5a);
          k.box(0.72, 0.3, 0.04, 0, 0.12, 0.49, 0x3a3e4a, 0.03);
          k.box(0.5, 0.14, 0.05, 0, 0.17, 0.5, 0x6a7080, 0.02);
          k.box(0.6, 0.04, 0.06, 0, 0.37, 0.54, 0xc8d0da, 0.015);
          for (let i = -1; i <= 1; i++) k.rod(0.04, 0.05, i * 0.22, 0.47, 0.51, 0xe8452c, { rx: Math.PI / 2, seg: 8 });
          k.cyl(0.3, 0.32, 0.03, 0, TOP, 0, 0x2a2c34, { seg: 16 });
          for (let i = 0; i < 4; i++) k.cbox(0.7, 0.03, 0.04, 0, TOP + 0.04, 0, 0x1e2026, 0.01, { ry: i * Math.PI / 4 });
        }
        const ring = new THREE.Mesh(own(new THREE.RingGeometry(0.2, 0.36, 20).rotateX(-Math.PI / 2)), own(new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })));
        ring.position.set(cx, TOP + 0.05, cz); root.add(ring);
        W.stoves.set(t.i, ring);
        break;
      }
      case 'serve': {
        base(t, th.serveBody ?? 0x8a5a3a, 0xf4f0e8);
        k.box(0.8, 0.34, 0.04, 0, 0.14, 0.49, th.accent, 0.03);
        k.box(0.96, 0.03, 0.8, 0, TOP, 0, 0x4a4e5a, 0.01);
        for (let i = 0; i < 5; i++) k.rod(0.05, 0.7, -0.36 + i * 0.18, TOP + 0.05, 0, 0xc8d0da, { rx: Math.PI / 2, seg: 8 });
        glow.box(0.96, 0.05, 0.06, 0, TOP, 0.45, 0xffd23a, 0.01);
        break;
      }
      case 'ret':
        base(t, 0x7a8494, 0xa8b0bc);
        k.box(0.8, 0.03, 0.8, 0, TOP, 0, 0x5a6270, 0.02);
        for (let i = -2; i <= 2; i++) k.box(0.04, 0.03, 0.7, i * 0.14, TOP + 0.02, 0, 0x8a92a0, 0.01);
        k.box(0.7, 0.2, 0.04, 0, 0.2, 0.49, 0xc88a5a, 0.03);
        break;
      case 'sink':
        base(t, th.body, null);
        k.box(1, 0.12, 0.14, 0, TOP - 0.12, 0.43, 0xdfe6ee, 0.03); k.box(1, 0.12, 0.16, 0, TOP - 0.12, -0.42, 0xdfe6ee, 0.03);
        for (const s of [-1, 1]) k.box(0.12, 0.12, 1, s * 0.44, TOP - 0.12, 0, 0xdfe6ee, 0.03);
        k.box(0.8, 0.02, 0.74, 0, TOP - 0.1, 0, 0x5ab8f0, 0);
        door();
        k.cyl(0.04, 0.05, 0.3, 0, TOP, -0.42, 0xb8c0cc, { seg: 8 });
        k.tube([[0, TOP + 0.28, -0.42], [0, TOP + 0.4, -0.36], [0, TOP + 0.34, -0.2]], 0.035, 0xb8c0cc);
        for (const s of [-1, 1]) k.ball(0.05, s * 0.16, TOP + 0.04, -0.42, s < 0 ? 0xff5a4a : 0x3a8aff);
        k.box(0.16, 0.07, 0.1, 0.3, TOP, 0.42, 0xffd23a, 0.02); k.box(0.16, 0.025, 0.1, 0.3, TOP + 0.07, 0.42, 0x4fae3a, 0.01);
        break;
      case 'rack':
        base(t);
        door();
        k.box(0.8, 0.04, 0.8, 0, TOP, 0, 0x7ac8e8, 0.02);
        for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) k.box(0.03, 0.12, 0.03, s * 0.36, TOP, i * 0.15, 0xe8eef6, 0.01);
        break;
      case 'bin':
        k.cyl(0.42, 0.34, 0.66, 0, 0, 0, 0x4a8a6a, { seg: 16, c2: 0x5aa87a });
        k.ring(0.42, 0.05, 0, 0.66, 0, 0x3a6a52, { ts: 18 });
        k.cyl(0.38, 0.38, 0.02, 0, 0.655, 0, 0x1e2a26, { seg: 16 });
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.cbox(0.04, 0.5, 0.04, Math.cos(a) * 0.385, 0.33, Math.sin(a) * 0.385, 0x3a7a5a, 0.01, { ry: -a, rz: -0.12 }); }
        break;
      case 'wall':
        th.prop(k, glow, t, R);
        break;
    }
    k.pop(); glow.pop();

    if (t.k === 'belt' || t.k === 'walk') {
      const [dx, dz] = DIRS[t.dir], ry = Math.atan2(-dz, dx);
      const y = t.k === 'belt' ? TOP : 0.02;
      k.push(cx, 0, cz, ry);
      if (t.k === 'belt') {
        k.box(1, TOP - 0.06, 0.9, 0, 0, 0, 0x5a6070, 0.03);
        for (const s of [-1, 1]) k.box(1, 0.1, 0.08, 0, TOP - 0.04, s * 0.46, 0xffc21a, 0.02);
        for (const s of [-0.3, 0.3]) k.box(0.08, TOP - 0.1, 0.96, s, 0, 0, 0x3a3f4a, 0.02);
      } else for (const s of [-1, 1]) k.box(1, 0.04, 0.06, 0, 0, s * 0.48, 0xffc21a, 0.01);
      k.pop();
      (W.beltTiles ??= []).push({ cx, cz, y, ry, kind: t.k });
    }
    if (t.k === 'ice') {
      k.cyl(0.78, 0.8, 0.012, cx, 0, cz, 0x7cc8f0, { seg: 18, noao: true });
      k.cyl(0.66, 0.66, 0.02, cx, 0, cz, 0xbfeaff, { seg: 18, noao: true });
      for (let i = 0; i < 3; i++) k.cyl(0.2 + R() * 0.15, 0.3, 0.016, cx + (R() - 0.5) * 1.1, 0, cz + (R() - 0.5) * 1.1, 0x9ad8f8, { seg: 10, noao: true });
      k.cbox(0.5, 0.01, 0.06, cx - 0.1, 0.03, cz - 0.15, 0xffffff, 0, { ry: 0.6, noao: true });
      k.cbox(0.25, 0.01, 0.05, cx + 0.15, 0.03, cz + 0.1, 0xffffff, 0, { ry: 0.6, noao: true });
    }
    if (t.k === 'portal') {
      const pi = (K.L.portals.findIndex(p => (p[0] === t.x && p[1] === t.z) || (p[2] === t.x && p[3] === t.z)));
      const colr = [0xb45aff, 0x2ae0c0, 0xffa02a][pi % 3];
      k.cyl(0.48, 0.5, 0.06, cx, 0, cz, 0x4a4e60, { seg: 20, noao: true });
      glow.ring(0.42, 0.04, cx, 0.07, cz, colr, { ts: 24 });
      const tex = own(canvasTex(128, 128, c => {
        c.translate(64, 64);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 64); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#' + colr.toString(16).padStart(6, '0')); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(-64, -64, 128, 128);
        c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 6;
        for (let i = 0; i < 3; i++) { c.rotate(2.09); c.beginPath(); c.arc(10, 0, 30, 0, 2.5); c.stroke(); }
      }));
      const disc = new THREE.Mesh(own(new THREE.CircleGeometry(0.4, 24).rotateX(-Math.PI / 2)), own(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })));
      disc.position.set(cx, 0.08, cz); root.add(disc);
      const beam = new THREE.Mesh(cylGeo(0.8, 1, 20, true), own(new THREE.MeshBasicMaterial({ color: colr, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
      beam.scale.set(0.4, 1.2, 0.4); beam.position.set(cx, 0.65, cz); root.add(beam);
      W.anim.push((tm, dt) => { disc.rotation.y -= dt * 3; beam.material.opacity = 0.14 + Math.sin(tm * 4 + pi) * 0.05; });
    }
  }

  // belts as one scrolling mesh per kind
  for (const kind of ['belt', 'walk']) {
    const list = (W.beltTiles ?? []).filter(b => b.kind === kind);
    if (!list.length) continue;
    const pos = [], uv = [], idx = [];
    for (const b of list) {
      const o = pos.length / 3, cs = Math.cos(b.ry), sn = Math.sin(b.ry);
      for (const [u, v] of [[-0.5, -0.44], [-0.5, 0.44], [0.5, 0.44], [0.5, -0.44]]) { pos.push(b.cx + u * cs + v * sn, b.y, b.cz - u * sn + v * cs); uv.push(u + 0.5, v + 0.5); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const g = own(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const tex = own(beltTex().clone()); tex.needsUpdate = true;
    const m = new THREE.Mesh(g, own(new THREE.MeshLambertMaterial({ map: tex, color: kind === 'walk' ? 0x9aa0b0 : 0xffffff })));
    m.receiveShadow = true; root.add(m);
    W.anim.push((tm, dt) => { tex.offset.x -= dt * (kind === 'belt' ? 0.7 : 1.6); });
  }

  // serving hatch frame and sign
  if (serves.length) {
    const xs = serves.map(s => s.x), zs = serves.map(s => s.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, z0 = Math.min(...zs), z1 = Math.max(...zs) + 1;
    const f = facing(K, serves[0]), [dx, dz] = DIRS[f];
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, len = dx ? z1 - z0 : x1 - x0;
    // The arch is its own mesh so portrait views can fold it out of the way.
    const fk = new Kit();
    fk.push(mx, 0, mz, yawOf(f));
    for (const s of [-1, 1]) { fk.box(0.14, 1.25, 0.14, s * (len / 2 - 0.07), TOP, -0.42, th.accent, 0.04); fk.ball(0.11, s * (len / 2 - 0.07), TOP + 1.32, -0.42, 0xffe08a); }
    const n = Math.round(len * 5);
    fk.box(len, 0.1, 0.14, 0, TOP + 1.1, -0.42, th.accent, 0.03);
    for (let i = 0; i < n; i++) {
      const px = -len / 2 + (i + 0.5) * len / n;
      fk.slab([[-0.09, 0], [0.09, 0], [0, -0.2]], 0.02, px, TOP + 1.1, -0.42, [0xffd23a, 0xffffff, 0xff6a5a, 0x5ac8ff][i % 4], { bev: 0 });
    }
    fk.pop();
    W.arch = fk.mesh(MAT.main, true, false); own(W.arch.geometry); root.add(W.arch);
    // bell
    k.push(mx, 0, mz, yawOf(f));
    k.cyl(0.1, 0.11, 0.03, len / 2 - 0.25, TOP + 0.02, 0.3, 0x5a3a2a, { seg: 10 });
    k.dome(0.09, len / 2 - 0.25, TOP + 0.05, 0.3, 0xffc21a, { ws: 10, hs: 5 });
    k.pop();
    const sign = new THREE.Mesh(own(new THREE.PlaneGeometry(1.5, 0.56)), own(new THREE.MeshBasicMaterial({ map: own(signTex('ORDER UP', '#ffd23a', '#3a2230')), transparent: true })));
    sign.position.set(mx - dx * 0.45, TOP + 1.75, mz - dz * 0.45); sign.rotation.x = -0.6; sign.scale.setScalar(0.85);
    root.add(sign); W.serveSign = sign;
    W.serveAt = new THREE.Vector3(mx, TOP, mz); W.serveDir = [dx, dz];
  }

  // gates
  K.gates.forEach((g, gi) => {
    const tiles = K.tiles.filter(t => t.gate === gi);
    if (!tiles.length) return;
    const x0 = Math.min(...tiles.map(t => t.x)), x1 = Math.max(...tiles.map(t => t.x)) + 1, z0 = Math.min(...tiles.map(t => t.z)), z1 = Math.max(...tiles.map(t => t.z)) + 1;
    const w = x1 - x0, d = z1 - z0, halves = [];
    for (const s of [-1, 1]) {
      const gk = new Kit();
      const hw = w / 2;
      gk.box(hw, 0.12, d - 0.1, -s * hw / 2, -0.12, 0, th.gate ?? 0x8a8f9a, 0.03);
      for (let i = 0; i < hw * 4; i++) gk.box(0.08, 0.02, d - 0.3, -s * (0.12 + i * 0.25), 0, 0, shade(th.gate ?? 0x8a8f9a, 0.8), 0);
      for (const e of [-1, 1]) gk.box(hw, 0.08, 0.1, -s * hw / 2, 0, e * (d / 2 - 0.1), 0xffc21a, 0.02);
      const m = gk.mesh(); own(m.geometry);
      m.position.set(s < 0 ? x0 : x1, 0, (z0 + z1) / 2);
      root.add(m); halves.push(m);
    }
    const lampMat = own(new THREE.MeshBasicMaterial({ color: 0x3aff8a }));
    for (const x of [x0, x1]) for (const z of [z0 + 0.08, z1 - 0.08]) {
      k.box(0.14, 0.3, 0.14, x + (x === x0 ? -0.02 : 0.02), -0.1, z, 0x3a3e4a, 0.03);
      const l = new THREE.Mesh(own(new THREE.SphereGeometry(0.1, 10, 8)), lampMat); l.position.set(x, 0.26, z); root.add(l);
    }
    // warning stripes on the deck edges
    for (const x of [x0 - 0.12, x1 + 0.12]) for (let i = 0; i < d * 4; i++) k.box(0.2, 0.015, 0.25, x, 0, z0 + 0.125 + i * 0.25, i % 2 ? 0x2a2a30 : 0xffc21a, 0, { noao: true });
    W.gates.push({ g: gi, halves, lampMat, open: 1 });
  });

  k.ao = null;
  scenery(K, W, k, glow, R, quality, own);

  // Floor dressing: a soft mat in each open area.
  W.orient = portrait => {
    for (const s of W.signs) {
      const [x, z] = s.userData.home;
      if (portrait) { s.position.set(x + 0.42, TOP + 0.2, z); s.rotation.set(-0.85, Math.PI / 2, 0, 'YXZ'); }
      else { s.position.set(x, TOP + 0.2, z + 0.42); s.rotation.set(-0.85, 0, 0, 'YXZ'); }
    }
    if (W.serveSign) {
      const [dx, dz] = W.serveDir, at = W.serveAt, fold = portrait && dx !== 0;
      W.arch.visible = !fold;
      if (fold) { W.serveSign.position.set(at.x - dx * 0.75, TOP + 0.1, at.z); W.serveSign.rotation.set(-1.0, Math.PI / 2, 0, 'YXZ'); }
      else { W.serveSign.position.set(at.x - dx * 0.45, TOP + 1.75, at.z - dz * 0.45); W.serveSign.rotation.set(-0.6, portrait ? Math.PI / 2 : 0, 0, 'YXZ'); }
    }
  };
  W.orient(false);
  if (th.mat) for (const [x, z, w, d] of K.L.mats ?? []) {
    const tex = own(canvasTex(256, Math.round(256 * d / w), (c, W2, H2) => {
      const hex = v => '#' + v.toString(16).padStart(6, '0');
      c.fillStyle = hex(th.mat[0]); c.beginPath(); c.roundRect(0, 0, W2, H2, 30); c.fill();
      c.fillStyle = hex(th.mat[1]); c.beginPath(); c.roundRect(12, 12, W2 - 24, H2 - 24, 20); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 4; c.setLineDash([10, 8]); c.beginPath(); c.roundRect(24, 24, W2 - 48, H2 - 48, 12); c.stroke();
    }));
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2)), own(new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0.75, depthWrite: false })));
    m.position.set(x + w / 2, 0.012, z + d / 2); m.receiveShadow = true; root.add(m);
  }

  const stat = k.mesh(MAT.main, true, true); own(stat.geometry); root.add(stat);
  if (glow.n) { const gm = glow.mesh(MAT.glow, false, false); own(gm.geometry); root.add(gm); }

  W.update = (tm, dt) => {
    for (const a of W.anim) a(tm, dt);
    for (const G of W.gates) {
      const g = W.K.gates[G.g];
      G.open += ((g.open ? 1 : 0) - G.open) * (1 - Math.exp(-(g.open ? 6 : 10) * dt));
      for (const h of G.halves) { h.scale.x = Math.max(0.02, G.open); h.visible = G.open > 0.03; h.position.y = g.warn ? Math.sin(tm * 50) * 0.012 : 0; }
      G.lampMat.color.setHex(!g.open ? 0xff3a3a : g.warn ? (Math.sin(tm * 18) > 0 ? 0xffb020 : 0x553300) : 0x3aff8a);
    }
  };
  W.dispose = () => { for (const d of W.disposables) d.dispose(); };
  return W;
}
