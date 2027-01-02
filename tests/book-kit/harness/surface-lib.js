// Shared helpers for the surface harness scenes: metric geometry and stand-in lighting.
import * as THREE from '../runtime/three.js';
import { install } from '../runtime/surface/index.js';
import { boxUv } from '../runtime/surface/geometry.js';

export async function setup(engine, P, o = {}) {
  const base = P.get('base') ? 'surface/' : (await fetch('/lib/surface/manifest.bin', { method: 'GET' }).then(r => r.ok, () => false)) ? '/lib/surface/' : 'surface/';
  return install(engine, { base, hero: P.has('hero'), ...o });
}

// Box from min to max corner, UVs in metres.
export function box(x0, y0, z0, x1, y1, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return boxUv(g);
}
// Upright cylinder with wrapped metric UVs.
export function cyl(r, h, x = 0, y = 0, z = 0, seg = 48, tile = 0) {
  const g = new THREE.CylinderGeometry(r, r, h, seg, Math.max(1, Math.round(h / 0.5)));
  const uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position;
  let C = 2 * Math.PI * r; if (tile) C = Math.max(1, Math.round(C / tile)) * tile;
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, p.getX(i), p.getZ(i));
    else uv.setXY(i, uv.getX(i) * C, -(p.getY(i) + h / 2 + y));
  }
  return g.translate(x, y + h / 2, z);
}
export function ball(r, x, y, z, tile = 1) {
  const g = new THREE.SphereGeometry(r, 64, 32), uv = g.attributes.uv, C = Math.max(1, Math.round(2 * Math.PI * r / tile)) * tile;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * C, (1 - uv.getY(i)) * C / 2);
  return g.translate(x, y, z);
}
export function merge(list) {
  const gs = list.map(g => (g.index ? g.toNonIndexed() : g)), out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const n = gs.reduce((s, g) => s + g.attributes[k].array.length, 0), a = new Float32Array(n); let o = 0;
    for (const g of gs) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
    out.setAttribute(k, new THREE.BufferAttribute(a, gs[0].attributes[k].itemSize));
  }
  return out;
}

// Procedural sky used when no photographed one is at hand.
function skyData(sun, W = 512, H = 256) {
  const d = new Float32Array(W * H * 3);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const el = (0.5 - (j + 0.5) / H) * Math.PI, az = ((i + 0.5) / W - 0.5) * 2 * Math.PI;
    const x = Math.cos(el) * Math.cos(az), y = Math.sin(el), z = Math.cos(el) * Math.sin(az);
    const s = Math.max(0, x * sun.x + y * sun.y + z * sun.z), t = Math.pow(Math.max(y, 0), 0.5);
    let c = y >= 0 ? [0.75 - 0.55 * t, 0.85 - 0.5 * t, 1.0 - 0.25 * t] : [0.16, 0.14, 0.12];
    const glow = y >= 0 ? Math.pow(s, 8) * 0.8 + Math.pow(s, 64) * 2 : 0;
    const cl = y > 0.03 ? Math.max(0, Math.sin(x / (y + 0.1) * 2.1 + Math.sin(z / (y + 0.1) * 1.7) * 2) * Math.sin(z / (y + 0.1) * 2.9 + x * 3) - 0.2) : 0;
    c = c.map((v, k) => v * 0.75 + glow * [1, 0.85, 0.7][k] + cl * 0.5);
    d.set(c, (j * W + i) * 3);
  }
  return { w: W, h: H, d };
}

// Lights the scene. Uses the engine's environment when it has one.
export async function light(engine, o = {}) {
  const sun = new THREE.Vector3(...(o.sun || [0.5, 0.5, 0.6])).normalize();
  let env = null;
  if (o.hdri) try {
    const r = await fetch(`/lib/sfenv/${o.hdri}.json`);
    if (r.ok) {
      const m = await r.json(), b = new Uint16Array(await (await fetch(`/lib/sfenv/${o.hdri}.bin`)).arrayBuffer());
      const d = new Float32Array(b.length);
      for (let j = 0; j < m.h; j++) for (let i = 0, s = (m.h - 1 - j) * m.w * 3, t = j * m.w * 3; i < m.w * 3; i++) d[t + i] = THREE.DataUtils.fromHalfFloat(b[s + i]);
      // turn the sky so its sun stands where we want it
      const rot = Math.atan2(sun.z, sun.x) - Math.atan2(m.dir[2], m.dir[0]), sh = Math.round(rot / (2 * Math.PI) * m.w), e = new Float32Array(d.length);
      for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) { const s = (((i - sh) % m.w) + m.w) % m.w; for (let c = 0; c < 3; c++) e[(j * m.w + i) * 3 + c] = d[(j * m.w + s) * 3 + c] * (o.sky ?? 1); }
      env = { w: m.w, h: m.h, d: e };
    }
  } catch (e) { env = null; }
  env ||= skyData(sun);
  const I = o.intensity ?? 3.2, col = o.color || [1, 0.95, 0.88];
  const kitLit = !!(engine.impl.setEnvironment && engine.impl.lit) && engine.impl.kitContext?.mode !== 'host';
  if (kitLit) {
    engine.impl.setEnvironment({ preset: o.preset || 'day', sun: I > 0 ? { dir: sun.toArray(), color: col, intensity: I, range: 30 } : false,
      sky: { data: { width: env.w, height: env.h, rgb: env.d } }, fog: false, bounds: o.bounds || [-8, 0, -8, 8, 5, 8], groundY: 0, ...(o.env || {}) });
    engine.impl.setLook?.(o.look || { preset: 'neutral', exposure: { auto: false, fixed: o.exposure ?? 1 }, vignette: 0, grain: 0, dof: { enabled: false } });
    return { kit: true };
  }
  const px = new Uint16Array(env.w * env.h * 4);
  for (let j = 0; j < env.h; j++) for (let i = 0; i < env.w; i++) {
    const s = ((env.h - 1 - j) * env.w + i) * 3, t = (j * env.w + i) * 4;
    for (let c = 0; c < 3; c++) px[t + c] = THREE.DataUtils.toHalfFloat(env.d[s + c]);
    px[t + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const tex = new THREE.DataTexture(px, env.w, env.h, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  engine.scene.environment = tex; engine.scene.background = tex;
  engine.scene.environmentIntensity = o.envI ?? 1;
  engine.env.sunDir.copy(sun); engine.env.sunColor.setRGB(...col); engine.env.sunIntensity = I;
  engine.env.sky = [0, 0, 0]; engine.env.ground = [0, 0, 0]; engine.env.exposure = o.exposure ?? 1;
  const L = engine.scene.children.find(c => c.isDirectionalLight);
  if (L) {
    const R = o.range || 9, c = L.shadow.camera;
    c.left = c.bottom = -R; c.right = c.top = R; c.near = 20; c.far = 80; c.updateProjectionMatrix();
    L.shadow.mapSize.set(2048, 2048); L.shadow.bias = -0.0004; L.shadow.normalBias = 0.02; L.shadow.radius = 2;
    if (o.center) { L.target.position.set(...o.center); }
    if (engine.embedded) { L.position.copy(sun).multiplyScalar(50); L.color.setRGB(...col); L.intensity = I; }
  }
  if (engine.embedded) engine.scene.children.forEach(c => { if (c.isHemisphereLight) c.intensity = 0; });
  engine.renderer.shadowMap.type = THREE.PCFShadowMap;
  return { kit: false, tex };
}

// Planar mirror for the stand-in lighting, so puddles have something to reflect.
export function mirror(engine, surface, hide, y = 0) {
  if (engine.impl.addReflector && engine.impl.lit && engine.impl.kitContext?.mode !== 'host') { engine.impl.addReflector({ y, strength: 1 }); hide.forEach(h => (h.userData.noReflect = true)); return () => {}; }
  const be = surface._ctx.backend; if (!be.reflector || engine.q.level < 2) return () => {};
  const rt = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.PerspectiveCamera(), M = new THREE.Matrix4();
  return () => {
    const c = engine.camera; c.updateMatrixWorld();
    const p = c.position.clone(), f = c.getWorldDirection(new THREE.Vector3()), u = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion);
    cam.copy(c); cam.position.set(p.x, 2 * y - p.y, p.z); cam.up.set(u.x, -u.y, u.z);
    cam.lookAt(cam.position.x + f.x, cam.position.y - f.y, cam.position.z + f.z); cam.updateMatrixWorld();
    M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    hide.forEach(h => (h.visible = false)); be.reflector(null);
    const r = engine.renderer; r.setRenderTarget(rt); r.clear(); r.render(engine.scene, cam); r.setRenderTarget(null);
    hide.forEach(h => (h.visible = true));
    be.reflector({ texture: rt.texture, matrix: M, y, strength: 1 });
  };
}

export function look(engine, pos, at, fov = 50) {
  const c = engine.camera; c.position.set(...pos); c.fov = fov; c.near = 0.05; c.far = 500; c.updateProjectionMatrix(); c.lookAt(...at); c.updateMatrixWorld();
  engine.impl.cut?.();
}

// Vertical prism over a convex or concave footprint [[x,z],...], with UVs that run on around its corners.
export function prism(pts, y0, y1, { u0 = 0, caps = true, shift = 0 } = {}) {
  let area = 0; for (let i = 0; i < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length]; area += ax * bz - bx * az; }
  if (area > 0) pts = [...pts].reverse();   // counter-clockwise seen from above
  const P = [], N = [], U = [];
  const tri = (a, b, c, n, ua, ub, uc) => { P.push(...a, ...b, ...c); N.push(...n, ...n, ...n); U.push(...ua, ...ub, ...uc); };
  let u = u0 + shift;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], l = Math.hypot(bx - ax, bz - az);
    const n = [-(bz - az) / l, 0, (bx - ax) / l];
    const A = [ax, y0, az], B = [bx, y0, bz], C = [bx, y1, bz], D = [ax, y1, az];
    tri(A, B, C, n, [u, -y0], [u + l, -y0], [u + l, -y1]); tri(A, C, D, n, [u, -y0], [u + l, -y1], [u, -y1]);
    u += l;
  }
  if (caps) {
    const faces = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []);
    for (const f of faces) {
      let [a, b, c] = f.map(i => pts[i]);
      const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cr > 0) [b, c] = [c, b];
      tri([a[0], y1, a[1]], [b[0], y1, b[1]], [c[0], y1, c[1]], [0, 1, 0], a, b, c);
      tri([a[0], y0, a[1]], [c[0], y0, c[1]], [b[0], y0, b[1]], [0, -1, 0], a, c, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}
export const rect = (x0, z0, x1, z1, c = 0) => c ? [[x0 + c, z0], [x1 - c, z0], [x1, z0 + c], [x1, z1 - c], [x1 - c, z1], [x0 + c, z1], [x0, z1 - c], [x0, z0 + c]] : [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
// I-section centred on x,z.
export function ibeam(x, z, w, d, t, f) {
  const a = w / 2, b = d / 2, s = t / 2;
  return [[-a, -b], [a, -b], [a, -b + f], [s, -b + f], [s, b - f], [a, b - f], [a, b], [-a, b], [-a, b - f], [-s, b - f], [-s, -b + f], [-a, -b + f]].map(p => [p[0] + x, p[1] + z]);
}
