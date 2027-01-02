// GPU-side scene lighting state: packed lights, clusters, shadow views, probes, object samples and frame uniforms.
import * as THREE from '../three.gpu.js';
import { Fn, If, Loop, Break, int, uint, float, vec3, vec4, uniform, storage, instanceIndex, texture, texture3D, max, min, log, renderGroup } from '../tsl.js';
import { Vec4Buffer, u1, u2, u3, u4, um, solid, slot, tex3D, toHalf } from './gfx.js';
import { ShadowAtlas, VIEW_STRIDE, MAX_VIEWS } from './shadows.js';
import { EnvAtlas } from './env.js';
import { TUNE } from './tuning.js';
import { KIT_POINT, KIT_SPOT, KIT_AREA } from './tsl-kit.js';

export const MAX_LIGHTS = 256, LIGHT_STRIDE = 8, PROBE_STRIDE = 4, OBJ_STRIDE = 14, VOL_STRIDE = 6;
export const L_BASE = 0, V_BASE = L_BASE + MAX_LIGHTS * LIGHT_STRIDE, P_BASE = V_BASE + MAX_VIEWS * VIEW_STRIDE;
export const F_BASE = P_BASE + 8 * PROBE_STRIDE, O_BASE = F_BASE + 8 * VOL_STRIDE, TOTAL = O_BASE + (TUNE.maxObjectSamples + 1) * OBJ_STRIDE;

const _r = new THREE.Vector3(), _u = new THREE.Vector3();

export class SceneGPU {
  constructor(renderer, F) {
    this.r = renderer; this.F = F;
    this.variant = { shapes: false, objects: false };   // compile-time switches, enabled on first use
    this.buf = new Vec4Buffer(TOTAL, 'kitData');
    const ui = v => uniform(v, 'int').setGroup(renderGroup);
    this.u = {
      time: u1(0), frame: u1(0), exposure: u1(1), wind: u3(), weather: u4(),   // wet snow rain groundY
      camPos: u3(),
      sunDir: u3(0, 1, 0), sunColor: u3(), sun2Dir: u3(0, 1, 0), sun2Color: u3(),
      sunShadow: u4(0, 1, 1, 1),   // views, strength, softness, range
      splits: u4(), shadowTexel: u2(),
      sh: [u3(), u3(), u3(), u3()],
      lightCount: ui(0), probeCount: ui(0), volCount: ui(0),
      cView: um(), cProj: u4(1, 1, 0.5, 100), cParams: u4(),   // proj x,y scale, near, far | logScale, ortho, offsetX, offsetY
      volMin: u3(), volInv: u3(1, 1, 1), volDims: u3(1, 1, 1), volParams: u4(0, 1, 1, 0),   // on, intensity, fade, hasSun
      env: u4(1, 1, 1, 0),   // reflection intensity, normalize, sky ref lum, gi intensity
      fogColor: u4(), fog: u4(0, 0.02, 0, 0.95), fog2: u4(1, 1, 0, 0),   // height falloff start max | sun aerial density on
      fogSun: u3(),
      look: u4(0.3, 0.15, 1, 1),   // rim fill limit bounce
      mask: um(), maskK: u1(0),
      planar: um(), planarPlane: u4(0, 1, 0, 0), planarK: u4(0, 1, 0.15, 0),   // strength distortion tolerance on
      screen: u4(1, 1, 0.1, 1000), viewMode: u1(0),   // 0 main, 1 secondary
      debug: ui(0),
    };
    this.shadows = new ShadowAtlas(renderer, F, this.buf, V_BASE);
    this.shadowTex = texture(this.shadows.depth);
    this.u.shadowTexel.value.set(1 / this.shadows.W, 1 / this.shadows.H);
    this.envAtlas = new EnvAtlas(renderer, Math.max(1, (F.probes | 0) + 1), F.probes > 4 ? 256 : F.probes ? 128 : 64);
    this.black = solid(0, 0, 0, 0); this.white = solid(1, 1, 1, 1);
    this.volTex = tex3D(new Uint16Array(16), 1, 1, 4); this.volNode = texture3D(this.volTex); this.volNode.mergeable = false;
    this.maskNode = slot(this.white); this.planarNode = slot(this.black);
    this.sceneColor = slot(this.black); this.sceneDepth = slot(this.white);
    this.objSlots = new Map(); this.freeObj = []; for (let i = TUNE.maxObjectSamples; i > 0; i--) this.freeObj.push(i);
    this.objIndex = uniform(0, 'int').onObjectUpdate(({ object, material }) => this.slotOf(object, material));
    this.buildClusters();
  }
  at(i) { return this.buf.at(i); }

  // ---------- clusters ----------
  buildClusters() {
    const X = TUNE.clusterX, Y = TUNE.clusterY, Z = TUNE.clusterZ, K = Math.max(1, this.F.perCluster | 0), S = K + 1, n = X * Y * Z;
    this.grid = { X, Y, Z, K, S };
    this.clusterAttr = new THREE.StorageBufferAttribute(new Uint32Array(n * S), 1);
    const out = storage(this.clusterAttr, 'uint', n * S); this.clusterNode = storage(this.clusterAttr, 'uint', n * S).toReadOnly();
    const u = this.u;
    this.clusterKernel = Fn(() => {
      const id = int(instanceIndex).toConst(), cx = id.mod(X), cy = id.div(X).mod(Y), cz = id.div(X * Y);
      const near = u.cProj.z, far = u.cProj.w, ratio = far.div(near);
      const z0 = cz.equal(0).select(float(0), near.mul(ratio.pow(float(cz).div(Z)))).toConst();
      const z1 = cz.equal(Z - 1).select(float(1e5), near.mul(ratio.pow(float(cz.add(1)).div(Z)))).toConst();
      const zc = min(z1, far.mul(4));
      const nx0 = float(cx).div(X).mul(2).sub(1), nx1 = float(cx.add(1)).div(X).mul(2).sub(1), ny0 = float(cy).div(Y).mul(2).sub(1), ny1 = float(cy.add(1)).div(Y).mul(2).sub(1);
      const sx = u.cProj.x.reciprocal(), sy = u.cProj.y.reciprocal();
      const lo = vec3(min(nx0.mul(z0), nx0.mul(zc)).mul(sx), min(ny0.mul(z0), ny0.mul(zc)).mul(sy), z1.negate()).toVar();
      const hi = vec3(max(nx1.mul(z0), nx1.mul(zc)).mul(sx), max(ny1.mul(z0), ny1.mul(zc)).mul(sy), z0.negate()).toVar();
      If(u.cParams.y.greaterThan(0.5), () => { lo.assign(vec3(-1e6)); hi.assign(vec3(1e6)); });
      const base = id.mul(S).toConst(), count = int(0).toVar();
      Loop({ start: int(0), end: u.lightCount, name: 'li' }, ({ li }) => {
        If(count.greaterThanEqual(K), () => { Break(); });
        const b = this.at(li.mul(LIGHT_STRIDE).add(7)).toConst();
        const c = u.cView.mul(vec4(b.xyz, 1)).xyz.toConst(), d = c.sub(c.clamp(lo, hi));
        If(d.dot(d).lessThanEqual(b.w.mul(b.w)), () => { count.addAssign(1); out.element(base.add(count)).assign(uint(li)); });
      });
      out.element(base).assign(uint(count));
    })().compute(n);
  }
  // Returns the offset of P's cluster in the cluster buffer.
  clusterOf(P) {
    const { X, Y, Z, S } = this.grid, u = this.u;
    const v = u.cView.mul(vec4(P, 1)).xyz.toConst(), z = max(v.z.negate(), 1e-3).toConst();
    const cx = v.x.mul(u.cProj.x).div(z).mul(0.5).add(0.5).mul(X).floor().clamp(0, X - 1), cy = v.y.mul(u.cProj.y).div(z).mul(0.5).add(0.5).mul(Y).floor().clamp(0, Y - 1);
    const cz = log(max(z, u.cProj.z).div(u.cProj.z)).mul(u.cParams.x).floor().clamp(0, Z - 1);
    return int(cx).add(int(cy).mul(X)).add(int(cz).mul(X * Y)).mul(S);
  }
  clusterCount(c) { return int(this.clusterNode.element(c)); }
  clusterLight(c, i) { return int(this.clusterNode.element(c.add(i).add(1))); }

  setView(camera) {
    const u = this.u, e = camera.projectionMatrix.elements, near = Math.max(TUNE.clusterNearM, camera.near), far = Math.max(near * 4, Math.min(TUNE.clusterFarM, camera.far));
    u.cView.value.copy(camera.matrixWorldInverse);
    u.cProj.value.set(Math.abs(e[0]), Math.abs(e[5]), near, far);
    // Mirrored projections (cube faces) are handled by ignoring x/y clustering.
    u.cParams.value.set(this.grid.Z / Math.log(far / near), camera.isOrthographicCamera || e[0] < 0 || e[5] < 0 || Math.abs(e[8]) > 0.01 || Math.abs(e[9]) > 0.01 ? 1 : 0, 0, 0);
    u.camPos.value.setFromMatrixPosition(camera.matrixWorld);
    if (u.lightCount.value > 0 || !this.clustersBuilt) { this.r.compute(this.clusterKernel); this.clustersBuilt = true; }
  }

  // ---------- lights ----------
  writeLights(list) {
    const b = this.buf, n = Math.min(MAX_LIGHTS, list.length);
    for (let i = 0; i < n; i++) {
      const h = list[i], d = h.desc, o = L_BASE + i * LIGHT_STRIDE, p = h.position, dir = h.direction, k = h.intensity * h.k;
      let type = KIT_POINT, co = -1, ci = 1, bound = h.range, ax = 0, ay = 0, az = 0, hx = 0, hy = 0, hz = 0, gain = k;
      if (h.type === 'spot') { type = KIT_SPOT; co = Math.cos(d.angle); ci = Math.cos(d.angle * (1 - d.penumbra)); }
      else if (h.type === 'tube') { const l = d.length / 2; ax = d.axis[0] * l; ay = d.axis[1] * l; az = d.axis[2] * l; bound += l; type = 5; }
      else if (h.type === 'area') {
        type = KIT_AREA; _u.fromArray(d.up || (Math.abs(dir.y) > 0.99 ? [0, 0, -1] : [0, 1, 0]));
        _r.crossVectors(dir, _u).normalize(); _u.crossVectors(_r, dir).normalize();
        _r.multiplyScalar(d.size[0] / 2); _u.multiplyScalar(d.size[1] / 2); ax = _r.x; ay = _r.y; az = _r.z; hx = _u.x; hy = _u.y; hz = _u.z;
        gain = k * d.size[0] * d.size[1]; bound += Math.hypot(d.size[0], d.size[1]) / 2; co = d.twoSided ? 1 : 0;
      }
      b.set(o, p.x, p.y, p.z, h.range); b.set(o + 1, h.color.r * gain, h.color.g * gain, h.color.b * gain, type);
      b.set(o + 2, dir.x, dir.y, dir.z, co); b.set(o + 3, ax, ay, az, ci);
      b.set(o + 4, d.diffuse, d.specular, Math.max(0.005, d.radius), h.shadowSlot);
      b.set(o + 5, d.baked ? 1 : 0, d.only === 'chars' ? 1 : d.only === 'world' ? 2 : 0, d.volumetric, d.decay);
      b.set(o + 6, hx, hy, hz, bound);
      // tighter bounding sphere for culling
      let cx = p.x, cy = p.y, cz = p.z, cr = bound;
      if (h.type === 'spot' && d.angle < 1.2) {
        const ca = Math.cos(d.angle), off = d.angle > Math.PI / 4 ? h.range * ca : h.range / (2 * ca);
        cr = d.angle > Math.PI / 4 ? h.range * Math.sin(d.angle) : off; cx += dir.x * off; cy += dir.y * off; cz += dir.z * off;
      }
      b.set(o + 7, cx, cy, cz, cr);
    }
    this.u.lightCount.value = n;
  }

  // ---------- object samples ----------
  slotOf(object, material) {
    const m = material?._kit?.objSlot || material?.userData?._kitSlot; if (m) return m;
    for (let o = object; o; o = o.parent) if (o._kitSlot) return o._kitSlot;
    return 0;
  }
  allocObj() { return this.freeObj.pop() || 0; }
  freeObjSlot(i) { if (i) { this.buf.data.fill(0, (O_BASE + i * OBJ_STRIDE) * 4, (O_BASE + (i + 1) * OBJ_STRIDE) * 4); this.freeObj.push(i); } }
  writeObj(i, s, character = false) {
    if (!i) return; const b = this.buf, o = O_BASE + i * OBJ_STRIDE, sh = s.sh, keys = s.live ? [] : (s.keys || []).slice(0, 4);
    b.set(o, sh[0], sh[1], sh[2], s.sun ?? 1); b.set(o + 1, sh[3], sh[4], sh[5], s.spec ?? 1); b.set(o + 2, sh[6], sh[7], sh[8], keys.length);
    b.set(o + 3, sh[9], sh[10], sh[11], s.live ? 2 : 1);
    const rim = s.rim; b.set(o + 4, rim ? rim[0] : 0, rim ? rim[1] : 0, rim ? rim[2] : 0, rim ? 1 : 0);
    b.set(o + 5, character ? 1 : 0, s.sky ?? 1, 0, 0);
    keys.forEach((k, j) => { b.set(o + 6 + j * 2, k.dir[0], k.dir[1], k.dir[2], k.dist || 3); b.set(o + 7 + j * 2, k.col[0], k.col[1], k.col[2], 0); });
  }

  // ---------- irradiance volume ----------
  setVolume(v) {
    const u = this.u;
    if (!v) { u.volParams.value.x = 0; this.volume = null; return; }
    this.volume = v; const [nx, ny, nz] = v.dims, D = nz + 2, data = new Uint16Array(nx * ny * D * 4 * 4);
    // Four slabs stacked along z, each padded by one repeated slice.
    for (let s = 0; s < 4; s++) for (let z = -1; z <= nz; z++) {
      const zz = Math.min(nz - 1, Math.max(0, z));
      for (let i = 0; i < nx * ny; i++) {
        const src = i + nx * ny * zz, dst = (i + nx * ny * (s * D + z + 1)) * 4;
        data[dst] = toHalf(v.sh[src * 12 + s * 3]); data[dst + 1] = toHalf(v.sh[src * 12 + s * 3 + 1]); data[dst + 2] = toHalf(v.sh[src * 12 + s * 3 + 2]);
        data[dst + 3] = toHalf(s === 0 ? (v.vis ? v.vis[src] : 1) : s === 1 ? (v.sun ? v.sun[src] : 1) : 1);
      }
    }
    const old = this.volTex; this.volTex = tex3D(data, nx, ny, D * 4); this.volNode.value = this.volTex; old.dispose();
    u.volMin.value.fromArray(v.min); u.volInv.value.set(1 / v.step[0], 1 / v.step[1], 1 / v.step[2]); u.volDims.value.set(nx, ny, nz);
    u.volParams.value.set(1, v.intensity ?? 1, Math.max(0.01, v.fade ?? 1), v.sun ? 1 : 0);
  }
  dispose() { this.shadows.dispose(); this.envAtlas.dispose(); this.volTex.dispose(); this.buf.dispose(); this.clusterKernel.dispose(); this.black.dispose(); this.white.dispose(); }
}
