// Image-based lighting: a generated studio environment per look, replaced by a capture of the
// actual set once it is built. Captures can be box projected.
import * as THREE from '../vendor/three.module.min.js';
import { G } from './shaders.js';

const VERT = 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const FRAG = /* glsl */`
uniform vec3 top, bottom, wall, lamp, win; uniform vec4 k; varying vec3 vD;
float box(vec2 p, vec2 b){ vec2 d = abs(p) - b; return 1.0 - smoothstep(0.0, 0.03, max(d.x, d.y)); }
void main(){
  vec3 d = normalize(vD);
  // intersect a nominal room so panels read as rectangles
  vec3 b = vec3(4.0, 1.6, 5.0); vec3 t3 = b / max(abs(d), vec3(1e-4)); float t = min(min(t3.x, t3.y), t3.z); vec3 p = d * t;
  vec3 c;
  if (t == t3.y) {
    if (d.y > 0.0) { c = top; vec2 g = fract(p.xz / vec2(2.6, 3.2)) - 0.5; c += lamp * box(g, vec2(0.22, 0.07)) * k.x; }
    else c = bottom;
  } else {
    float u = t == t3.x ? p.z : p.x;
    c = wall * (0.7 + 0.3 * smoothstep(-1.6, 1.0, p.y));
    float side = t == t3.x ? step(0.0, d.x) : 0.0;
    vec2 w = vec2(fract(u / 2.5) - 0.5, p.y - 0.25);
    float mull = step(0.03, abs(w.x)) * step(0.04, abs(w.y));
    c += win * box(w * vec2(2.5, 1.0), vec2(0.9, 0.75)) * side * mull * k.y;
    c += lamp * 0.15 * box(vec2(u, p.y - 0.9), vec2(1.5, 0.05)) * (1.0 - side) * k.x;
  }
  gl_FragColor = vec4(c, 1.0);
}`;

export function createProbes(R, globals) {
  let pmrem = new THREE.PMREMGenerator(R.renderer);
  const U = { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, wall: { value: new THREE.Color() }, lamp: { value: new THREE.Color() }, win: { value: new THREE.Color() }, k: { value: new THREE.Vector4(1, 1, 0, 0) } };
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false })));
  const open = new THREE.Scene();
  let cubeRT = null, cubeCam = null;

  const P = {
    rt: null, list: [], current: null, mean: 0.2,
    use(rt, mean) {
      const old = P.rt; P.rt = rt; R.scene.environment = rt.texture; P.mean = mean;
      if (old && old !== rt && !P.list.some(p => p.rt === old)) old.dispose();
    },
    // Generated environment. o: {interior, top, bottom, wall, lamp, win, sky}
    generate(o) {
      const size = R.q.probe; // same size as captures, so swapping never recompiles
      let rt;
      if (o.interior) {
        for (const k of ['top', 'bottom', 'wall', 'lamp', 'win']) U[k].value.copy(o[k]);
        U.k.value.set(o.lamps ?? 1, o.windows ?? 1, 0, 0);
        rt = pmrem.fromScene(room, 0.02, 0.1, 50, { size });
      } else {
        const sky = o.sky, parent = sky.parent; open.add(sky);
        const vis = sky.visible; sky.visible = true;
        rt = pmrem.fromScene(open, 0, 0.1, 50, { size });
        sky.visible = vis; if (parent) parent.add(sky); else open.remove(sky);
      }
      globals.set(G.BOX0, 0, 0, 0, 0); globals.set(G.BOX1, 0, 0, 0, 0); globals.set(G.BOX2, 0, 0, 0, o.mean || 0.2);
      P.use(rt, o.mean || 0.2); P.current = null;
      return rt;
    },
    add(desc = {}) {
      const p = { pos: new THREE.Vector3().fromArray(desc.pos || [0, 1.6, 0]), box: null, intensity: desc.intensity ?? 1, rt: null, mean: desc.mean, radius: desc.radius ?? 0, normalize: desc.normalize, auto: !!desc.auto };
      const b = desc.box || desc.bounds;
      if (b) p.box = b.isBox3 ? b.clone() : Array.isArray(b) ? new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])) : new THREE.Box3(new THREE.Vector3().fromArray(b.min), new THREE.Vector3().fromArray(b.max));
      else if (desc.size) { const s = new THREE.Vector3().fromArray(desc.size), c = desc.center ? new THREE.Vector3().fromArray(desc.center) : p.pos; p.box = new THREE.Box3().setFromCenterAndSize(c, s); }
      p.remove = () => { p.dead = true; const i = P.list.indexOf(p); if (i >= 0) P.list.splice(i, 1); if (p.rt && p.rt !== P.rt) p.rt.dispose(); };
      p.refresh = () => { P.capture(p); if (P.current === p) P.select(p); };
      P.list.push(p); return p;
    },
    capture(p) {
      if (R.q.env === false || R.contextLost) return p;
      const size = R.q.probe;
      if (!cubeRT || cubeRT.width !== size) { cubeRT?.dispose(); cubeRT = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false }); cubeCam = new THREE.CubeCamera(0.1, 1500, cubeRT); }
      cubeCam.position.copy(p.pos); cubeCam.updateMatrixWorld(true);
      P.capturing = p.pos;
      R.captureScope(() => {
        if (cubeCam.coordinateSystem !== R.renderer.coordinateSystem) { cubeCam.coordinateSystem = R.renderer.coordinateSystem; cubeCam.updateCoordinateSystem(); }
        cubeCam.updateMatrixWorld(true);
        for (let i = 0; i < 6; i++) R.auxRender(cubeCam.children[i], cubeRT, i);
      });
      P.capturing = null;
      if (P.measure) p.measured = P.measure(cubeRT.texture);
      if (p.rt && p.rt.width !== 3 * Math.max(size, 112)) { if (p.rt === P.rt) P.rt = null; p.rt.dispose(); p.rt = null; }
      p.rt = pmrem.fromCubemap(cubeRT.texture, p.rt);
      return p;
    },
    select(p) {
      if (!p?.rt) return;
      P.use(p.rt, p.mean || P.mean); P.current = p;
      const norm = p.normalize ?? (p.box ? 0.8 : 0.5);
      if (p.box) { globals.set(G.BOX0, p.box.min.x, p.box.min.y, p.box.min.z, 1); globals.set(G.BOX1, p.box.max.x, p.box.max.y, p.box.max.z, norm); }
      else { globals.set(G.BOX0, 0, 0, 0, 0); globals.set(G.BOX1, 0, 0, 0, norm); }
      globals.set(G.BOX2, p.pos.x, p.pos.y, p.pos.z, Math.max(1e-3, p.mean || P.mean));
    },
    // Pick the probe whose box holds the point, else the nearest.
    update(at) {
      if (P.list.length < 2) return;
      let best = null, bd = Infinity;
      for (const p of P.list) {
        if (!p.rt) continue;
        let d = p.pos.distanceTo(at); if (p.box && p.box.containsPoint(at)) d *= 0.25; if (p === P.current) d *= 0.8;
        if (d < bd) { bd = d; best = p; }
      }
      if (best && best !== P.current) P.select(best);
    },
    release() { if (P.rt && !P.list.some(p => p.rt === P.rt)) P.rt.dispose(); P.rt = null; P.current = null; R.scene.environment = null; globals.set(G.BOX0, 0, 0, 0, 0); globals.set(G.BOX1, 0, 0, 0, 0); },
    stash() { const s = { list: P.list, current: P.current, rt: P.rt, mean: P.mean }; P.list = []; P.current = null; P.rt = null; return s; },
    unstash(s) {
      P.clear(); const old = P.rt; P.list = s.list; P.rt = s.rt; P.mean = s.mean; P.current = null;
      if (old && old !== s.rt) old.dispose();
      if (s.current?.rt) P.select(s.current); else { R.scene.environment = s.rt ? s.rt.texture : null; globals.set(G.BOX0, 0, 0, 0, 0); globals.set(G.BOX1, 0, 0, 0, 0); }
    },
    drop(s) { if (!s) return; const all = new Set(s.list.map(p => p.rt)); all.add(s.rt); for (const t of all) t?.dispose(); },
    clear() { for (const p of P.list) if (p.rt && p.rt !== P.rt) p.rt.dispose(); P.list.length = 0; P.current = null; },
    // Free the scratch targets captures need.
    trim() { cubeRT?.dispose(); cubeRT = null; cubeCam = null; },
    dispose() { P.clear(); P.release(); P.trim(); pmrem.dispose(); for (const c of room.children) { c.geometry.dispose(); c.material.dispose(); } },
    reset() { pmrem = new THREE.PMREMGenerator(R.renderer); cubeRT = null; R.scene.environment = null; P.rt = null; for (const p of P.list) p.rt = null; P.current = null; },
  };
  return P;
}
