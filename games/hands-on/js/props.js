import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { rbox, lathe, smoothProfile, tube, slab, roundRect, mesh, merge, mat4 } from './geo.js';
import { MUG, MUG_HANDLE, BALL, PULL } from './shapes.js';
import { L } from './layout.js';
import * as TX from './textures.js';
import { rng } from './motion.js';

const std = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
let M, GEO = {};
const geo = (k, f) => (GEO[k] ??= f());

export function materials() {
  if (M) return M;
  const oak = TX.wood('oak'), walnut = TX.wood('walnut'), dark = TX.wood('dark');
  M = {
    brass: std(0xc9a063, 0.28, 1),
    darkMetal: std(0x2a2c30, 0.4, 0.8),
    chrome: std(0xd8dade, 0.18, 1),
    oak: std(0xd8c8b8, 0.6, 0, { map: oak.map }),
    walnut: std(0xffffff, 0.9, 0, { map: walnut.map, roughnessMap: walnut.rough }),
    dark: std(0x8a7a70, 0.5, 0, { map: dark.map }),
    cream: new THREE.MeshPhysicalMaterial({ color: 0xf1e9dc, roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
    cork: std(0xb08a62, 0.95, 0, { map: TX.felt() }),
    plastic: std(0x24262b, 0.45),
    rubber: std(0x18181a, 0.8),
    paper: std(0xf3ecdf, 0.9),
    felt: std(0x2f4a44, 1, 0, { map: TX.felt() }),
  };
  return M;
}

/** Box-projected UVs in metres so wood grain keeps its scale. */
export function boxUV(g, scale = 2, swap = false) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, (swap ? v : u) * scale + 0.31, (swap ? u : v) * scale + 0.17);
  }
  return g;
}
export const wbox = (w, h, d, r = 0.004, s = 1.6) => boxUV(rbox(w, h, d, r, 2), s);

export function contactShadow(r, opacity = 0.5) {
  const m = new THREE.Mesh(geo('blobq', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    new THREE.MeshBasicMaterial({ map: TX.blob(), transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.scale.set(r * 2, 1, r * 2); m.renderOrder = 1;
  return m;
}

// ------------------------------------------------------------------ mug
export function makeMug(color) {
  const m = materials(), g = new THREE.Group();
  const { r, h, wall } = MUG;
  const outer = geo('mugO', () => lathe([[0, 0.004], [r - 0.012, 0.004], [r - 0.010, 0], [r - 0.005, 0], [r - 0.001, 0.003], [r, 0.008], [r, h - 0.003], [r - 0.0006, h - 0.0008], [r - wall / 2, h]], 48));
  const inner = geo('mugI', () => lathe([[r - wall / 2, h], [r - wall + 0.0006, h - 0.0008], [r - wall, h - 0.003], [r - wall, 0.016], [r - wall - 0.004, 0.011], [0, 0.010]], 48));
  const handle = geo('mugH', () => {
    const t = tube(MUG_HANDLE.map(p => [p[0], p[1], 0]), 0.0062, 40, 12); t.scale(1, 1, 1.25); return t;
  });
  const glaze = new THREE.MeshPhysicalMaterial({ color, map: TX.speckle(), roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12 });
  mesh(outer, glaze, 0, 0, 0, g); mesh(inner, m.cream, 0, 0, 0, g); mesh(handle, glaze, 0, 0, 0, g);
  // a dipped band near the foot
  mesh(geo('mugB', () => new THREE.CylinderGeometry(r + 0.0003, r + 0.0003, 0.022, 48, 1, true)), std(0xd9c7ad, 0.85, 0, { map: TX.speckle() }), 0, 0.019, 0, g);
  const coffeeTex = geo('coffeeT', () => TX.canvas(128, 128, (c, w) => {
    const gr = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, '#3a1e0e'); gr.addColorStop(0.7, '#4a2812'); gr.addColorStop(0.92, '#8a5a30'); gr.addColorStop(1, '#b08050');
    c.fillStyle = gr; c.fillRect(0, 0, w, w);
  }));
  // The surface stays roughly level in the world: each vertex rides the inner wall.
  const ri = r - wall - 0.0004, SEG = 32;
  const cg = new THREE.CircleGeometry(ri, SEG).rotateX(-Math.PI / 2);
  const coffee = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ map: coffeeTex, roughness: 0.35, envMapIntensity: 0.25 }));
  coffee.frustumCulled = false; g.add(coffee);
  const cp = cg.attributes.position, cn = cg.attributes.normal, up = new THREE.Vector3(), qi = new THREE.Quaternion();
  let lastKey = '';
  return {
    group: g, coffee,
    set(level, sx, sz) {
      coffee.visible = level > 0.02;
      if (!coffee.visible) return;
      up.set(sx * 0.1, 1, sz * 0.1).normalize().applyQuaternion(qi.copy(g.quaternion).invert());
      const y0 = 0.02 + level * (h - 0.036), uy = Math.max(0.35, up.y);
      const key = `${y0.toFixed(4)},${up.x.toFixed(3)},${up.z.toFixed(3)}`;
      if (key === lastKey) return; lastKey = key;
      // limit the slope so the surface stays inside the cup
      let gx = -up.x / uy, gz = -up.z / uy; const gm = Math.hypot(gx, gz), lim = Math.max(0.2, (h - 0.004 - y0) / ri);
      if (gm > lim) { gx *= lim / gm; gz *= lim / gm; }
      cp.setXYZ(0, 0, y0, 0);
      for (let i = 0; i <= SEG; i++) {
        const a = (i / SEG) * Math.PI * 2, x = Math.cos(a) * ri, z = -Math.sin(a) * ri;
        cp.setXYZ(i + 1, x, Math.max(0.016, y0 + gx * x + gz * z), z);
      }
      const n = up.set(-gx, 1, -gz).normalize();
      for (let i = 0; i < cp.count; i++) cn.setXYZ(i, n.x, n.y, n.z);
      cp.needsUpdate = cn.needsUpdate = true;
    },
  };
}
export function makeCoaster() {
  const m = materials();
  return mesh(geo('coaster', () => lathe([[0, 0], [0.05, 0], [0.052, 0.002], [0.052, 0.004], [0.05, 0.006], [0, 0.006]], 40)), m.cork);
}

// ------------------------------------------------------------------ ball
export function makeBall(color) {
  const tex = geo('ballT' + color, () => TX.canvas(512, 256, (c, w, h) => {
    const base = new THREE.Color(color), css = k => '#' + base.clone().multiplyScalar(k).getHexString();
    // four-panel juggling ball
    const cols = [css(1), '#efe6d6', css(1), '#2b2f3a'];
    for (let i = 0; i < 4; i++) { c.fillStyle = cols[i]; c.fillRect(i * w / 4, 0, w / 4, h); }
    const r = rng(9);
    for (let i = 0; i < 5000; i++) { c.fillStyle = `rgba(0,0,0,${r() * 0.08})`; c.fillRect(r() * w, r() * h, 2, 2); }
    c.strokeStyle = 'rgba(40,30,25,.55)'; c.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * w / 4, 0); c.lineTo(i * w / 4, h); c.stroke(); }
    c.setLineDash([5, 6]); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) for (const o of [7, w / 4 - 7]) { c.beginPath(); c.moveTo(i * w / 4 + o, 10); c.lineTo(i * w / 4 + o, h - 10); c.stroke(); }
  }));
  const b = mesh(geo('ball', () => new THREE.SphereGeometry(BALL.r, 40, 24)), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, normalMap: TX.fabric().normal, normalScale: new THREE.Vector2(0.4, 0.4) }));
  b.rotation.set(0.6, 0.3, 1.2);
  const g = new THREE.Group(); g.add(b);
  return g;
}
export function makeDish() {
  const m = materials();
  return mesh(geo('dish', () => lathe(smoothProfile([[0, 0], [0.03, 0], [0.045, 0.006], [0.054, 0.02], [0.052, 0.023], [0.046, 0.018], [0.03, 0.009], [0, 0.008]], 24), 40)), m.walnut);
}

// ------------------------------------------------------------------ caddy + drawer
export function makeCaddy(accent) {
  const m = materials(), { w, h, d, drawerY } = L.caddy, g = new THREE.Group(), t = 0.012;
  const shell = geo('caddy', () => merge([
    { geo: wbox(w, t, d), m: mat4(0, h - t / 2, 0) },
    { geo: wbox(w, t, d), m: mat4(0, t / 2, 0) },
    { geo: wbox(t, h - 2 * t + 0.002, d), m: mat4(-w / 2 + t / 2, h / 2, 0) },
    { geo: wbox(t, h - 2 * t + 0.002, d), m: mat4(w / 2 - t / 2, h / 2, 0) },
    { geo: wbox(w - 2 * t, h - 2 * t, t), m: mat4(0, h / 2, -d / 2 + t / 2) },
  ]));
  mesh(shell, m.oak, 0, 0, 0, g);
  const inner = mesh(new THREE.BoxGeometry(w - 2 * t - 0.001, h - 2 * t - 0.001, 0.002), std(0x1a120c, 1), 0, h / 2, -d / 2 + t + 0.001, g); inner.castShadow = false;

  // drawer, origin at the pull centre
  const dr = new THREE.Group(); g.add(dr);
  const fw = w - 2 * t - 0.004, fh = h - 2 * t - 0.004, fd = d - t - 0.006, z0 = -PULL.gap;
  const front = mesh(geo('dfront', () => wbox(fw, fh, 0.014, 0.003)), m.walnut, 0, 0, z0 - 0.007, dr); void front;
  const tray = geo('dtray', () => {
    const bh = fh * 0.72, y = -fh / 2 + bh / 2 + 0.002, zc = z0 - 0.014 - (fd - 0.014) / 2, len = fd - 0.014;
    return merge([
      { geo: wbox(fw - 0.006, 0.006, len, 0.001), m: mat4(0, -fh / 2 + 0.005, zc) },
      { geo: wbox(0.007, bh, len, 0.001), m: mat4(-fw / 2 + 0.007, y, zc) },
      { geo: wbox(0.007, bh, len, 0.001), m: mat4(fw / 2 - 0.007, y, zc) },
      { geo: wbox(fw - 0.006, bh, 0.007, 0.001), m: mat4(0, y, z0 - fd + 0.004) },
    ]);
  });
  mesh(tray, m.oak, 0, 0, 0, dr);
  mesh(new THREE.BoxGeometry(fw - 0.022, 0.002, fd - 0.024), m.felt, 0, -fh / 2 + 0.009, z0 - 0.014 - (fd - 0.02) / 2, dr);
  const pull = geo('pull', () => merge([
    { geo: new THREE.CapsuleGeometry(PULL.r, PULL.half * 2, 6, 16), m: mat4(0, 0, 0, 0, 0, Math.PI / 2) },
    ...[-1, 1].flatMap(s => [
      { geo: new THREE.CylinderGeometry(0.0055, 0.0055, PULL.gap, 12), m: mat4(s * PULL.post, 0, -PULL.gap / 2, Math.PI / 2) },
      { geo: new THREE.CylinderGeometry(0.009, 0.01, 0.004, 16), m: mat4(s * PULL.post, 0, -PULL.gap + 0.002, Math.PI / 2) },
    ]),
  ]));
  mesh(pull, m.brass, 0, 0, 0, dr);

  // contents
  const fy = -fh / 2 + 0.010, zc = z0 - 0.075;
  const items = new THREE.Group(); items.position.set(0, fy, zc); dr.add(items);
  const nb = mesh(rbox(0.06, 0.012, 0.085, 0.002), std(accent, 0.7), -0.04, 0.006, 0, items); nb.rotation.y = 0.12;
  mesh(new THREE.BoxGeometry(0.056, 0.008, 0.087), m.paper, 0.003, 0, 0, nb);
  const pencil = new THREE.Group(); pencil.position.set(0.012, 0.004, 0.0); pencil.rotation.y = 0.25; items.add(pencil);
  mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.09, 6).rotateX(Math.PI / 2), std(0xe0a526, 0.4), 0, 0, 0, pencil);
  mesh(new THREE.ConeGeometry(0.0035, 0.012, 6).rotateX(Math.PI / 2), std(0xd8b48a, 0.8), 0, 0, 0.051, pencil);
  mesh(new THREE.CylinderGeometry(0.0036, 0.0036, 0.008, 8).rotateX(Math.PI / 2), std(0xd77a7a, 0.8), 0, 0, -0.049, pencil);
  const dieTex = geo('dieT', () => TX.canvas(64, 64, (c) => { c.fillStyle = '#f4efe6'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#222'; for (const [x, y] of [[18, 18], [46, 46], [32, 32], [46, 18], [18, 46]]) { c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); } }));
  const dieM = geo('dieM', () => std(0xffffff, 0.35, 0, { map: dieTex }));
  [[0.045, 0.025, 0.4], [0.05, -0.005, 1.1]].forEach(([x, z, r]) => { const die = mesh(geo('die', () => rbox(0.016, 0.016, 0.016, 0.003, 2)), dieM, x, 0.008, z, items); die.rotation.y = r; });
  // the keepsake: a small brass star token that glints when revealed
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? 0.008 : 0.018; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
  const tokenMat = new THREE.MeshStandardMaterial({ color: 0xffc860, metalness: 1, roughness: 0.25, emissive: 0xffa020, emissiveIntensity: 0 });
  const token = mesh(geo('star', () => slab(star, 0.005, 0.0015, 2).rotateX(-Math.PI / 2)), tokenMat, 0.035, 0.004, -0.035, items);
  return { group: g, drawer: dr, token, tokenMat, set(open) { dr.position.set(0, drawerY, d / 2 + PULL.gap + open); } };
}

// ------------------------------------------------------------------ lamp + switch
export function makeLamp(color) {
  const m = materials(), g = new THREE.Group(), { tilt, h } = L.sw;
  // wedge plinth carrying the rocker; sloped top faces +z
  const s = Math.tan(tilt), yB = h + 0.032 * s;
  const base = geo('lampBase', () => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.04, 0); sh.lineTo(0.036, 0); sh.lineTo(0.036, Math.max(0.006, h - 0.036 * s)); sh.lineTo(-0.032, yB); sh.lineTo(-0.04, yB); sh.closePath();
    const gg = slab(sh, 0.056, 0.004, 4); gg.rotateY(-Math.PI / 2); return gg;
  });
  const enamel = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  mesh(base, enamel, 0, 0, 0, g);
  const plate = new THREE.Group(); plate.position.set(0, h, 0); plate.rotation.x = tilt; g.add(plate);
  mesh(geo('plate', () => rbox(0.04, 0.006, 0.056, 0.002, 2)), std(0xb9ae9c, 0.5), 0, 0.001, 0, plate);
  mesh(geo('plateIn', () => rbox(0.024, 0.004, 0.042, 0.001, 1)), m.rubber, 0, 0.0025, 0, plate);
  const rocker = new THREE.Group(); rocker.position.y = 0.002; plate.add(rocker);
  mesh(geo('rocker', () => rbox(0.02, 0.008, 0.038, 0.002, 2)), std(0xd8cfbf, 0.45), 0, 0.001, 0, rocker);
  mesh(geo('rk1', () => new THREE.BoxGeometry(0.002, 0.0006, 0.007)), m.rubber, 0, 0.0052, -0.011, rocker);
  mesh(geo('rk0', () => new THREE.TorusGeometry(0.003, 0.0008, 6, 16).rotateX(Math.PI / 2)), m.rubber, 0, 0.0052, 0.011, rocker);

  // mushroom lamp beside the switch
  const [lx, lz] = L.sw.lampAt;
  const lamp = new THREE.Group(); lamp.position.set(lx, 0, lz); g.add(lamp);
  mesh(geo('lfoot', () => lathe(smoothProfile([[0, 0], [0.034, 0], [0.036, 0.006], [0.03, 0.014], [0.012, 0.03], [0.008, 0.06], [0.007, 0.1]], 20), 32)), enamel, 0, 0, 0, lamp);
  mesh(geo('lstem', () => new THREE.CylinderGeometry(0.006, 0.006, 0.05, 12)), m.brass, 0, 0.115, 0, lamp);
  mesh(geo('cord', () => tube([[-0.026, 0.006, -0.02], [(lx) * 0.5 - 0.01, 0.004, lz * 0.5 - 0.03], [lx + 0.02, 0.006, lz]], 0.0025, 12, 6)), m.rubber, 0, 0, 0, g);
  const shade = new THREE.Group(); shade.position.y = 0.118; shade.scale.setScalar(0.78); lamp.add(shade);
  const domeG = geo('dome', () => lathe(smoothProfile([[0.068, 0], [0.066, 0.012], [0.056, 0.034], [0.036, 0.052], [0.012, 0.06], [0, 0.061]], 16), 48));
  // opal glass: lit from inside when on
  const domeM = new THREE.MeshStandardMaterial({ color: 0xd9cbb6, roughness: 0.35, emissive: 0xffb066, emissiveIntensity: 0, side: THREE.DoubleSide });
  domeM.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= mix(1.25, 0.55, smoothstep(0.0, 0.06, vH));');
  };
  domeM.customProgramCacheKey = () => 'dome';
  mesh(domeG, domeM, 0, 0, 0, shade);
  mesh(geo('domeRim', () => new THREE.TorusGeometry(0.068, 0.0025, 8, 48).rotateX(Math.PI / 2)), m.brass, 0, 0, 0, shade);
  mesh(geo('finial', () => new THREE.SphereGeometry(0.007, 12, 8)), m.brass, 0, 0.063, 0, shade);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x777066, toneMapped: false });
  const bulb = new THREE.Mesh(geo('bulb', () => new THREE.SphereGeometry(0.018, 16, 12)), bulbMat); bulb.position.y = 0.012; shade.add(bulb);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glowDot(), color: 0xffb866, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
  halo.scale.setScalar(0.32); halo.position.y = 0.02; shade.add(halo);
  const off = new THREE.Color(0x8a847a), on = new THREE.Color(4, 2.8, 1.6);
  return {
    group: g, shade, bulb,
    set(level, rock) {
      rocker.rotation.x = (rock - 0.5) * -0.36;
      domeM.emissiveIntensity = level * 1.5; bulbMat.color.lerpColors(off, on, level); halo.material.opacity = level * 0.35;
    },
  };
}

// ------------------------------------------------------------------ drone + dock
export function makeDock(color) {
  const m = materials(), g = new THREE.Group();
  mesh(geo('dock', () => lathe([[0, 0], [0.062, 0], [0.064, 0.003], [0.06, 0.008], [0.05, 0.008], [0.048, 0.006], [0, 0.006]], 48)), m.plastic, 0, 0, 0, g);
  const ringM = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const ring = new THREE.Mesh(geo('dockR', () => new THREE.RingGeometry(0.052, 0.056, 48).rotateX(-Math.PI / 2)), ringM); ring.position.y = 0.0085; g.add(ring);
  const c = new THREE.Color(color);
  return { group: g, set(k) { ringM.color.copy(c).multiplyScalar(0.25 + k * 1.8); } };
}

export function makeDrone(color) {
  const m = materials(), g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const shellM = new THREE.MeshPhysicalMaterial({ color: 0xe8e8ea, roughness: 0.3, clearcoat: 0.6 });
  const accM = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.5 });
  mesh(geo('dBody', () => new THREE.SphereGeometry(1, 24, 16).scale(0.017, 0.011, 0.026)), shellM, 0, 0, 0, body);
  mesh(geo('dTop', () => new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.012, 0.008, 0.018)), accM, 0, 0.006, 0.002, body);
  mesh(geo('dCam', () => new THREE.SphereGeometry(0.0065, 12, 10)), std(0x050608, 0.05, 0.5), 0, -0.002, -0.025, body);
  const arms = geo('dArms', () => merge([0, 1, 2, 3].flatMap(i => {
    const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a) * 0.036, z = Math.sin(a) * 0.036;
    return [
      { geo: new THREE.BoxGeometry(0.036, 0.004, 0.006), m: mat4(x / 2, 0, z / 2, 0, -a, 0) },
      { geo: new THREE.CylinderGeometry(0.005, 0.005, 0.009, 12), m: mat4(x, 0.002, z) },
      { geo: new THREE.TorusGeometry(0.019, 0.0018, 6, 28), m: mat4(x, 0.006, z, Math.PI / 2) },
      { geo: new THREE.CylinderGeometry(0.0015, 0.0015, 0.014, 6), m: mat4(x * 0.8, -0.008, z * 0.8) },
    ];
  })));
  mesh(arms, m.plastic, 0, 0, 0, body);
  const bladeG = geo('blade', () => new THREE.BoxGeometry(0.034, 0.0008, 0.005));
  const discG = geo('disc', () => new THREE.CircleGeometry(0.017, 24).rotateX(-Math.PI / 2));
  const discM = new THREE.MeshBasicMaterial({ color: 0xbfc4cc, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const ledM = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const rotors = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a) * 0.036, z = Math.sin(a) * 0.036;
    const r = new THREE.Mesh(bladeG, m.rubber); r.position.set(x, 0.0075, z); body.add(r); rotors.push(r);
    const d = new THREE.Mesh(discG, discM); d.position.set(x, 0.0078, z); body.add(d);
    const led = new THREE.Mesh(geo('led', () => new THREE.SphereGeometry(0.0028, 8, 6)), ledM); led.position.set(x, -0.004, z); body.add(led);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glowDot(), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
  halo.scale.setScalar(0.12); g.add(halo);
  // tractor beam
  const beamG = geo('beam', () => new THREE.CylinderGeometry(0.05, 0.006, 1, 20, 1, true).translate(0, 0.5, 0));
  const beamM = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec2 vU; varying vec3 vN; varying vec3 vV; void main(){vU=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform vec3 c; uniform float k,t; varying vec2 vU; varying vec3 vN; varying vec3 vV; void main(){float f=abs(dot(normalize(vN),normalize(vV))); float a=(1.-vU.y)*f*f*(0.6+0.4*sin(vU.y*30.+t*18.)); gl_FragColor=vec4(c*a*k*1.5,1.);}',
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(beamG, beamM); beam.visible = false;
  const c = new THREE.Color(color), up = new THREE.Vector3(0, 1, 0), e = new THREE.Euler();
  return {
    group: g, beam,
    set(d, range) {
      g.position.copy(d.pos);
      g.position.y += Math.sin(d.time * 3.1) * 0.004 * d.power - 0.001;
      g.quaternion.setFromEuler(e.set(d.tiltX, 0, d.tiltZ));
      const tr = d.flip > 0 ? smoothFlip(d.flip) * Math.PI * 2 : 0, kind = d.trickKind;
      body.rotation.set(kind === 2 ? -tr : 0, d.yaw + (kind === 0 ? tr : 0), kind === 3 ? tr : 0, 'YXZ');
      rotors.forEach((r, i) => { r.rotation.y = d.spin * (i % 2 ? 1 : -1) + i; r.visible = d.power < 0.6; });
      discM.opacity = d.power * 0.22;
      ledM.color.copy(c).multiplyScalar(0.3 + d.power * 3);
      halo.material.opacity = d.power * 0.35;
      beam.visible = d.beamOn > 0.02;
      if (beam.visible) { beam.position.copy(g.position); beam.quaternion.setFromUnitVectors(up, d.beam); beam.scale.set(1, range, 1); beamM.uniforms.k.value = d.beamOn; beamM.uniforms.t.value = d.time; }
    },
  };
}
const smoothFlip = t => t * t * (3 - 2 * t);
