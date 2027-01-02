// Light shafts, planar mirrors and soft contact shadows under figures and vehicles.
import * as THREE from '../../vendor/three.js';
import { G, BLANK } from './shade.js';
import { color } from './materials.js';

// ------------------------------------------------------------------ shafts
const SHAFT_VS = `varying vec3 vL; varying vec3 vW; varying vec3 vN; uniform vec3 uScale;
void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
// The beam is a unit volume along -Y..+Y in local space (y 0 at the source, 1 at the end), radius 1.
const SHAFT_FS = `varying vec3 vL; varying vec3 vW; varying vec3 vN;
uniform vec3 uCol; uniform float uTime, uSpread, uBox, uFloor; uniform sampler2D tNoise; uniform mat4 uInv; uniform vec3 uCamL;
float density(vec3 p){
  float r = mix(uSpread, 1.0, p.y);
  vec2 q = p.xz / r; float e = uBox > 0.5 ? max(abs(q.x), abs(q.y)) : length(q);
  float edge = 1.0 - smoothstep(uBox > 0.5 ? 0.7 : 0.35, 1.0, e);
  float along = smoothstep(0.0, 0.08, p.y) * (1.0 - smoothstep(0.55, 1.0, p.y)) * (1.0 - p.y * 0.5);
  float n = texture2D(tNoise, q * 0.35 + vec2(uTime * 0.01, p.y * 0.2 - uTime * 0.015)).r;
  float n2 = texture2D(tNoise, q * 1.3 + 0.3).g;
  return edge * along * (0.45 + 0.8 * n) * (0.6 + 0.8 * n2);
}
void main(){
  // march through the volume in its own space, from the entry point (or the eye) to the exit
  vec3 ro = uCamL, rd = normalize(vL - uCamL);
  vec3 inv = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-5);
  vec3 a = (vec3(-1.0, 0.0, -1.0) - ro) * inv, b = (vec3(1.0) - ro) * inv;
  vec3 lo = min(a, b), hi = max(a, b);
  float t0 = max(max(lo.x, lo.y), max(lo.z, 0.0)), t1 = min(min(hi.x, hi.y), hi.z);
  t1 = min(t1, length(vL - ro));
  if (t1 <= t0) discard;
  float acc = 0.0, st = (t1 - t0) / STEPS_F;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < STEPS; i++) acc += density(ro + rd * (t0 + st * (float(i) + j)));
  acc *= st;
  gl_FragColor = vec4(uCol * acc, 1.0);
}`;

let shaftGeo;
export function makeShaft(d, q) {
  shaftGeo ||= new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0);
  const steps = q.detail >= 3 ? 14 : q.detail >= 2 ? 10 : 6;
  const from = new THREE.Vector3(...(d.from || d.pos || [0, 4, 0])), to = new THREE.Vector3(...(d.to || d.at || [from.x, 0, from.z]));
  const c = color(d.color, 0xfff0d8), size = d.size || (d.width ? [d.width, d.height || d.width] : null);
  const box = !!size || d.shape === 'box';
  const rad = d.radius ?? 1;
  const m = new THREE.ShaderMaterial({
    vertexShader: SHAFT_VS, fragmentShader: `#define STEPS ${steps}\n#define STEPS_F ${steps}.0\n` + SHAFT_FS,
    uniforms: { uCol: { value: new THREE.Vector3() }, uTime: G.hgTime, tNoise: G.hgNoise, uSpread: { value: d.spread ?? (box ? 0.9 : 0.25) }, uBox: { value: box ? 1 : 0 }, uFloor: { value: 0 }, uScale: { value: new THREE.Vector3() }, uInv: { value: new THREE.Matrix4() }, uCamL: { value: new THREE.Vector3() } },
    side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false,
  });
  const mesh = new THREE.Mesh(shaftGeo, m); mesh.name = 'shaft'; mesh.userData.hgIgnore = true; mesh.renderOrder = 10;
  let power = d.power ?? 1; const col = c.clone();
  const place = () => {
    const dir = to.clone().sub(from), len = dir.length() || 1; dir.normalize();
    mesh.position.copy(from); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    if (box) { // keep the width horizontal
      const x = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize();
      const z = new THREE.Vector3().crossVectors(x, dir); mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, dir, z));
      mesh.scale.set((size?.[0] ?? rad * 2) / 2, len, (size?.[1] ?? rad * 2) / 2);
    } else mesh.scale.set(rad, len, rad);
    mesh.updateMatrixWorld(true);
  };
  const paint = () => m.uniforms.uCol.value.set(col.r, col.g, col.b).multiplyScalar(power * 0.35);
  place(); paint();
  mesh.onBeforeRender = (r, s, cam) => { m.uniforms.uInv.value.copy(mesh.matrixWorld).invert(); m.uniforms.uCamL.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(m.uniforms.uInv.value); };
  return {
    obj: mesh,
    set(p) { if (p.power !== undefined) power = p.power; if (p.color !== undefined) col.copy(color(p.color)); if (p.from) from.set(...p.from); if (p.to) to.set(...p.to); place(); paint(); mesh.visible = power > 0; return this; },
    remove() { mesh.removeFromParent(); m.dispose(); },
  };
}

// ------------------------------------------------------------------ mirrors
export class Mirrors {
  constructor(renderer) { this.r = renderer; this.list = []; this.cam = new THREE.PerspectiveCamera(); this.rt = null; this.plane = new THREE.Plane(); this.clip = new THREE.Vector4(); this.qv = new THREE.Vector4(); }

  // Finds the plane of a mesh: its thinnest axis unless a normal is given.
  add(mesh, p = {}) {
    mesh.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(mesh), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    let n;
    if (p.normal) n = new THREE.Vector3(...p.normal).normalize();
    else {
      n = new THREE.Vector3(0, 1, 0);
      let found = null; mesh.traverse(o => { if (!found && o.isMesh && o.geometry.attributes.normal) found = o; });
      if (found) {
        const g = found.geometry; g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3());
        const ax = s.x <= s.y && s.x <= s.z ? 0 : s.y <= s.z ? 1 : 2, na = g.attributes.normal; let sum = 0;
        for (let i = 0; i < na.count; i += Math.max(1, (na.count / 200) | 0)) sum += na.getComponent(i, ax);
        n.set(0, 0, 0).setComponent(ax, Math.abs(sum) < 1e-3 ? (ax === 1 ? 1 : 1) : Math.sign(sum)).transformDirection(found.matrixWorld);
        if (Math.abs(sum) < 1e-3 && ax !== 1) p = { ...p, either: true };
      }
    }
    const half = Math.abs(n.x) * size.x / 2 + Math.abs(n.y) * size.y / 2 + Math.abs(n.z) * size.z / 2;
    const e = { mesh, n, c, half, p, either: !!p.either, radius: size.length() / 2, strength: p.strength ?? 1 };
    this.list.push(e); return e;
  }
  clear() { this.list = []; this.off(); }
  off() { G.hgMirrorK.value.x = 0; G.hgMirror.value = BLANK; }

  render(scene, camera, q, w, h, before, hide = []) {
    this.off();
    if (!this.list.length || !q.mirror) return false;
    const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let best = null, bs = 0;
    for (const e of this.list) {
      if (!e.mesh.visible || !e.mesh.parent) continue;
      const d = e.n.dot(camera.position) - e.n.dot(e.c);
      if (d < 0 && !e.either) continue;
      if (!fr.intersectsSphere(new THREE.Sphere(e.c, e.radius))) continue;
      const s = (e.p.priority || 1) * e.radius / (1 + camera.position.distanceTo(e.c) * 0.2);
      if (s > bs) { bs = s; best = e; }
    }
    if (!best) return false;
    const n = best.n.clone(); if (n.dot(camera.position) - n.dot(best.c) < 0) n.negate();
    const pt = best.c.clone().addScaledVector(n, best.half);
    const W = Math.max(64, Math.round(w * q.mirror * (best.p.scale || 1))), H = Math.max(64, Math.round(h * q.mirror * (best.p.scale || 1)));
    if (!this.rt) this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    else if (this.rt.width !== W || this.rt.height !== H) this.rt.setSize(W, H);

    const cam = this.cam, cp = camera.position;
    const view = cp.clone().sub(pt).reflect(n).negate().add(pt);
    const look = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).add(cp);
    const target = look.sub(pt).reflect(n).negate().add(pt);
    cam.position.copy(view); cam.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(n); cam.lookAt(target);
    cam.near = camera.near; cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
    G.hgMirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // oblique near plane
    this.plane.setFromNormalAndCoplanarPoint(n, pt).applyMatrix4(cam.matrixWorldInverse);
    const cl = this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant), P = cam.projectionMatrix.elements;
    this.qv.set((Math.sign(cl.x) + P[8]) / P[0], (Math.sign(cl.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    cl.multiplyScalar(2 / cl.dot(this.qv)); P[2] = cl.x; P[6] = cl.y; P[10] = cl.z + 1 - 0.003; P[14] = cl.w;

    const hidden = [best.mesh, ...hide, ...this.list.filter(e => e !== best && Math.abs(e.n.dot(n)) > 0.99).map(e => e.mesh)].filter(o => o.visible);
    for (const o of hidden) o.visible = false;
    before?.(cam);
    const prev = this.r.getRenderTarget(), au = this.r.shadowMap.autoUpdate;
    this.r.shadowMap.autoUpdate = false;
    this.r.setRenderTarget(this.rt); this.r.clear(); this.r.render(scene, cam);
    this.r.setRenderTarget(prev); this.r.shadowMap.autoUpdate = au;
    for (const o of hidden) o.visible = true;
    G.hgMirror.value = this.rt.texture;
    G.hgMirrorP.value.set(n.x, n.y, n.z, -n.dot(pt));
    G.hgMirrorK.value.set(best.strength, best.p.gain ?? 1, best.p.distort ?? 0.3, 0);
    return true;
  }
  dispose() { this.rt?.dispose(); this.rt = null; }
}

// ------------------------------------------------------------------ contact blobs
export class Blobs {
  constructor(scene, max = 48) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); g.setAttribute('aK', this.alpha);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: 'attribute vec2 aK; varying vec2 vQ; varying vec2 vK; void main(){ vQ = position.xz * 2.0; vK = aK; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vQ; varying vec2 vK; void main(){
        vec2 q = abs(vQ); float round_ = length(vQ); vec2 b = max(q - 0.55, 0.0) / 0.45; float boxy = length(b);
        float d = mix(round_, boxy, vK.y); float a = (1.0 - smoothstep(0.0, 1.0, d)); a = a * a * (3.0 - 2.0 * a);
        gl_FragColor = vec4(0.0, 0.0, 0.0, a * vK.x); }`,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.InstancedMesh(g, this.mat, max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 1; this.mesh.name = 'contact'; this.mesh.userData.hgIgnore = true;
    this.max = max; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
    scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(x, y, z, w, l, heading, a, boxy = 0) {
    if (this.n >= this.max || a <= 0.01) return;
    this.m.compose(this.p.set(x, y + 0.012, z), this.q.setFromAxisAngle(this.up, heading), this.s.set(w, 1, l));
    this.mesh.setMatrixAt(this.n, this.m); this.alpha.setXY(this.n, a, boxy); this.n++;
  }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.alpha.needsUpdate = true; } }
}
