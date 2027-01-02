// Cascaded sun shadows, rendered once per frame into one atlas and shared by surfaces, characters and haze.
import * as THREE from './three.js';
import { Fn, If, float, vec2, vec3, vec4, texture, mix, max, abs, dot, cos, sin, uniform, renderGroup, shadowPositionWorld, normalWorldGeometry, select } from '../vendor/three.tsl.js';
import { U1, U4, UA, dither } from './common.js';

const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _m = new THREE.Matrix4(), _eye = new THREE.Vector3();

class CascadeNode extends THREE.ShadowBaseNode {
  constructor(light, owner) { super(light); this.owner = owner; this.updateBeforeType = THREE.NodeUpdateType.NONE; }
  setup(builder) {
    return Fn(() => {
      this.setupShadowPosition(builder);
      let s = this.owner.sample(shadowPositionWorld, normalWorldGeometry, float(1));
      if (builder.material.receivedShadowNode) s = builder.material.receivedShadowNode(s);
      return s;
    })();
  }
}

function depthTarget(W, H, name) {
  const depth = new THREE.DepthTexture(W, H); depth.name = name;
  depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
  const rt = new THREE.RenderTarget(W, H, { count: 0, depthTexture: depth }); rt.depthTexture = depth;
  return { rt, depth };
}
let caster = null; const _state = {};
function drawDepth(r, scene, rt, views) {
  if (!caster) { caster = new THREE.NodeMaterial(); caster.colorNode = vec4(0, 0, 0, 1); caster.isShadowPassMaterial = true; caster.fog = false; caster.name = 'ShadowCaster'; caster.blending = THREE.NoBlending; }
  THREE.RendererUtils.resetRendererAndSceneState(r, scene, _state);
  const prevFn = r.getRenderObjectFunction(), auto = scene.matrixWorldAutoUpdate;
  scene.overrideMaterial = caster; scene.matrixWorldAutoUpdate = false;
  r.setRenderObjectFunction((object, sc, camera, geometry, material, group, lightsNode, clip, passId) => {
    if (object.castShadow === true) r.renderObject(object, sc, camera, geometry, material, group, lightsNode, clip, passId);
  });
  rt.scissorTest = false; rt.viewport.set(0, 0, rt.width, rt.height);
  if (views.length === 1 && views[0][3] === rt.width) { r.setRenderTarget(rt); r.render(scene, views[0][0]); }
  else {
    r.setRenderTarget(rt); r.clear(false, true, false); r.autoClear = false; rt.scissorTest = true;
    for (const [cam, x, y, s] of views) { rt.viewport.set(x, y, s, s); rt.scissor.copy(rt.viewport); r.setRenderTarget(rt); r.render(scene, cam); }
    rt.scissorTest = false; rt.viewport.set(0, 0, rt.width, rt.height);
  }
  scene.matrixWorldAutoUpdate = auto;
  r.setRenderObjectFunction(prevFn); THREE.RendererUtils.restoreRendererAndSceneState(r, scene, _state);
}

export class SunShadow {
  // bounds: Box3 of the geometry that matters. dir points toward the sun.
  constructor(G, q, dir, bounds, o = {}) {
    this.G = G; this.q = q; this.dir = dir.clone().normalize(); this.bounds = bounds;
    const size = bounds.getSize(new THREE.Vector3()), extent = Math.max(size.x, size.z);
    this.far = o.far || Math.min(140, Math.max(30, extent * 1.2));
    let n = Math.max(1, q.cascades);
    // A small set fits in one sharp map.
    this.whole = extent < (q.level >= 3 ? 26 : 18);
    if (this.whole) n = 1;
    this.n = n; this.res = q.shadow; this.soft = o.soft ?? 1;
    this.cols = n > 1 ? 2 : 1; this.rows = n > 2 ? 2 : 1;
    const W = this.res * this.cols, H = this.res * this.rows;
    ({ rt: this.rt, depth: this.depth } = depthTarget(W, H, 'sun shadow'));
    this.tex = texture(this.depth);
    // fixed splits in metres
    const splits = { 1: [Math.min(this.far, 22)], 2: [9, Math.min(this.far, 50)], 3: [7, 22, Math.min(this.far, 80)], 4: [5, 14, 36, this.far] }[n];
    this.splits = o.splits || splits;
    this.range = 0;
    const up = Math.abs(this.dir.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    this.rot = new THREE.Matrix4().lookAt(this.dir, new THREE.Vector3(), up); this.inv = this.rot.clone().invert();
    // extent of the bounds along the light
    let z0 = Infinity, z1 = -Infinity; const lb = new THREE.Box3();
    for (let i = 0; i < 8; i++) { _v.set(i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z).applyMatrix4(this.inv); lb.expandByPoint(_v); }
    z0 = lb.min.z; z1 = lb.max.z; this.lb = lb; this.z0 = z0 - 2; this.z1 = Math.min(z1 + 2, z0 + 400);
    this.C = [];
    for (let i = 0; i < n; i++) {
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.5, 100);
      cam.coordinateSystem = G.renderer.coordinateSystem;
      const col = i % this.cols, row = Math.floor(i / this.cols);
      this.C.push({ cam, col, row, M: uniform(new THREE.Matrix4()).setGroup(renderGroup), K: U4(), tile: [col / this.cols, row / this.rows] });
    }
    this.on = U1(1);
    this.state = {}; this.tick = 0; this.dirty = true;
    this.fit(G.camera);
  }

  node(light) { return this._node ||= new CascadeNode(light, this); }

  place(c, cx, cy, rad) {
    const cam = c.cam, depth = this.z1 - this.z0, texel = 2 * rad / this.res;
    cx = Math.round(cx / texel) * texel; cy = Math.round(cy / texel) * texel;
    Object.assign(cam, { left: -rad, right: rad, top: rad, bottom: -rad, near: 0.1, far: depth + 0.1 });
    cam.position.set(cx, cy, this.z1 + 0.1).applyMatrix4(this.rot); cam.quaternion.setFromRotationMatrix(this.rot);
    cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
    // world -> atlas uv (v down) and depth 0..1
    const gl = cam.coordinateSystem === THREE.WebGLCoordinateSystem;
    const sx = 0.5 / this.cols, sy = 0.5 / this.rows;
    _m.set(sx, 0, 0, c.tile[0] + sx, 0, -sy, 0, c.tile[1] + sy, 0, 0, gl ? 0.5 : 1, gl ? 0.5 : 0, 0, 0, 0, 1);
    c.M.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).premultiply(_m);
    // x: normal offset (m), y: depth bias, z: filter radius (uv), w: radius (m)
    const filt = Math.max(1.25, Math.min(4, 0.025 * this.soft / texel));
    c.K.value.set(texel * (1.2 + filt * 0.5), (texel * (1 + filt * 0.6) + 0.004) / depth, filt / (this.res * this.cols), rad);
    c.rad = rad;
  }

  fit(camera) {
    if (this.whole) {
      const c = this.lb.getCenter(_v), s = this.lb.getSize(_f);
      this.place(this.C[0], c.x, c.y, Math.max(s.x, s.y) / 2 + 0.5); return;
    }
    camera.updateMatrixWorld();
    const e = camera.projectionMatrix.elements, tx = 1 / e[0], ty = 1 / e[5], k2 = tx * tx + ty * ty;
    camera.getWorldDirection(_f); const eye = _eye.setFromMatrixPosition(camera.matrixWorld);
    let near = 0.1;
    this.C.forEach((c, i) => {
      const far = this.splits[i];
      // bounding sphere of the slice, so that turning the camera does not change the scale
      let d = 0.5 * (far + near) * (1 + k2), rad;
      if (d > far) { d = far; rad = far * Math.sqrt(k2); } else rad = Math.sqrt((far - d) ** 2 + far * far * k2);
      rad = Math.ceil(rad * 1.08 * 2) / 2;
      _v.copy(eye).addScaledVector(_f, d).applyMatrix4(this.inv);
      this.place(c, _v.x, _v.y, rad); near = far;
    });
  }

  render(scene, camera) {
    const r = this.G.renderer;
    if (!this.whole || this.dirty) this.fit(camera);
    drawDepth(r, scene, this.rt, this.C.map(c => [c.cam, c.col * this.res, c.row * this.res, this.res]));
    this.dirty = false; this.tick++;
  }

  // How far inside cascade i a coordinate lies: 1 well inside, 0 at the edge.
  inside(i, s) {
    const c = this.C[i], l = s.xy.sub(vec2(...c.tile)).mul(vec2(this.cols, this.rows));
    const e = max(abs(l.x.sub(0.5)), abs(l.y.sub(0.5))).mul(2);
    return e.smoothstep(0.82, 0.97).oneMinus().mul(select(s.z.lessThan(1), float(1), float(0)));
  }

  filter(i, s, phi, taps) {
    const c = this.C[i], z = s.z.sub(c.K.y), R = vec2(c.K.z, c.K.z.mul(this.cols / this.rows));
    let acc = float(0);
    for (let k = 0; k < taps; k++) {
      const rr = Math.sqrt((k + 0.5) / taps), a = k * 2.39996323, ox = Math.cos(a) * rr, oy = Math.sin(a) * rr;
      const o = vec2(phi.x.mul(ox).sub(phi.y.mul(oy)), phi.x.mul(oy).add(phi.y.mul(ox)));
      acc = acc.add(this.tex.sample(s.xy.add(o.mul(R))).compare(z));
    }
    return acc.mul(1 / taps);
  }

  // Visibility of the sun at P. Beyond the last cascade it falls back to `far` (the baked visibility).
  sample(P, N, far, taps = this.q.taps) {
    return Fn(() => {
      const a = dither(this.G).mul(6.2831853), phi = vec2(cos(a), sin(a)).toVar();
      const nl = dot(N, this.G.sunDir).saturate(), push = float(1.6).sub(nl).toVar();
      const out = float(far).toVar(), left = float(1).toVar(), acc = float(0).toVar();
      for (let i = 0; i < this.n; i++) {
        const c = this.C[i];
        const body = () => {
          const s = c.M.mul(vec4(P.add(N.mul(c.K.x.mul(push))), 1)).xyz.toVar();
          const w = (this.whole ? select(s.z.lessThan(1), float(1), float(0)) : this.inside(i, s)).mul(left).toVar();
          If(w.greaterThan(0.001), () => { acc.addAssign(this.filter(i, s, phi, i > 1 ? Math.max(4, taps >> 1) : taps).mul(w)); left.subAssign(w); });
        };
        if (i === 0) body(); else If(left.greaterThan(0.001), body);
      }
      out.assign(acc.add(out.mul(left)));
      return out;
    })();
  }

  // One tap, for haze.
  tap(P, far) {
    return Fn(() => {
      const out = float(far).toVar();
      let chain = null;
      for (let i = 0; i < this.n; i++) {
        const c = this.C[i], s = c.M.mul(vec4(P, 1)).xyz.toVar();
        const l = s.xy.sub(vec2(...c.tile)).mul(vec2(this.cols, this.rows));
        const ok = max(abs(l.x.sub(0.5)), abs(l.y.sub(0.5))).lessThan(0.49).and(s.z.lessThan(1));
        const body = () => { out.assign(this.tex.sample(s.xy).compare(s.z.sub(c.K.y))); };
        chain = chain ? chain.ElseIf(ok, body) : If(ok, body);
      }
      return out;
    })();
  }

  dispose() { this.rt.dispose(); this.depth.dispose(); }
}

// Perspective shadow maps for a few real-time key lights, side by side in one atlas.
export class KeyShadows {
  constructor(G, lights, res = 1024) {
    this.G = G; this.lights = lights; this.n = lights.length; this.res = res;
    ({ rt: this.rt, depth: this.depth } = depthTarget(res * this.n, res, 'key shadows'));
    this.tex = texture(this.depth); this.M = UA(this.n, 'mat4');
    this.cams = lights.map(l => { const c = new THREE.PerspectiveCamera(90, 1, 0.15, l.range); c.coordinateSystem = G.renderer.coordinateSystem; return c; });
    this.fit();
  }
  fit() {
    this.lights.forEach((l, i) => {
      const c = this.cams[i], d = l.dir || _v.set(0, -1, 0);
      c.fov = l.dir ? Math.min(150, Math.acos(Math.max(-1, l.cosOut)) * 360 / Math.PI + 6) : 130; c.far = l.range;
      c.position.copy(l.pos); c.up.set(0, Math.abs(d.y) > 0.98 ? 0 : 1, Math.abs(d.y) > 0.98 ? 1 : 0); c.lookAt(_f.copy(l.pos).add(d));
      c.updateMatrixWorld(true); c.updateProjectionMatrix();
      const gl = c.coordinateSystem === THREE.WebGLCoordinateSystem, sx = 0.5 / this.n;
      _m.set(sx, 0, 0, i / this.n + sx, 0, -0.5, 0, 0.5, 0, 0, gl ? 0.5 : 1, gl ? 0.5 : 0, 0, 0, 0, 1);
      this.M.arr[i].multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).premultiply(_m);
    });
  }
  render(scene) { this.fit(); drawDepth(this.G.renderer, scene, this.rt, this.cams.map((c, i) => [c, i * this.res, 0, this.res])); }
  sample(slot, P) {
    return Fn(() => {
      const i = slot.add(0.5).toInt().toVar(), h = this.M.at(i).mul(vec4(P.add(normalWorldGeometry.mul(0.03)), 1)).toVar();
      const s = h.xyz.div(max(h.w, 1e-4)).toVar(), out = float(1).toVar();
      const x0 = float(i).div(this.n), lx = s.x.sub(x0).mul(this.n);
      If(h.w.greaterThan(0).and(max(abs(lx.sub(0.5)), abs(s.y.sub(0.5))).lessThan(0.495)).and(s.z.lessThan(1)), () => {
        const a = dither(this.G, 17, 5).mul(6.2831853), px = vec2(1.5 / (this.res * this.n), 1.5 / this.res), o = vec2(cos(a), sin(a)).mul(px), q = vec2(o.y.negate().div(this.n), o.x.mul(this.n));
        const z = s.z.sub(0.0004);
        out.assign(this.tex.sample(s.xy.add(o)).compare(z).add(this.tex.sample(s.xy.sub(o)).compare(z)).add(this.tex.sample(s.xy.add(q)).compare(z)).add(this.tex.sample(s.xy.sub(q)).compare(z)).mul(0.25));
      });
      return out;
    })();
  }
  dispose() { this.rt.dispose(); this.depth.dispose(); }
}
