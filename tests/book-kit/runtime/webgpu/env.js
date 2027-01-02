// Prefiltered environment atlas: the sky and every reflection probe share one texture.
// Each slot is a row of equirect tiles, one per roughness level, halving in size.
import * as THREE from '../three.gpu.js';
import { Fn, Loop, If, float, vec2, vec3, vec4, uniform, texture, cubeTexture, equirectUV, mix, max, cos, sin, exp2, uv } from '../tsl.js';
import { equirect, equirectDir } from './tsl-kit.js';
import { slot, fromHalf } from './gfx.js';

export const ENV_LEVELS = 6;
export const isCubeTex = t => !!(t.isCubeTexture || t.mapping === THREE.CubeReflectionMapping || t.mapping === THREE.CubeRefractionMapping);
const PAD = 2;   // wrapped texels on each side of a tile

export class EnvAtlas {
  constructor(renderer, slots = 8, H = 128) {
    this.r = renderer; this.slots = slots; this.H = H; this.W = H * 4; this.totalH = H * slots;
    this.rt = new THREE.RenderTarget(this.W, this.totalH, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false });
    this.rt.texture.name = 'kit env atlas'; this.node = texture(this.rt.texture);
    this.cubeRT = new THREE.CubeRenderTarget(H, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cubeCam = new THREE.CubeCamera(0.05, 500, this.cubeRT);
    this.uRough = uniform(0); this.uTile = uniform(new THREE.Vector2(1, 1)); this.uRot = uniform(0); this.uGain = uniform(new THREE.Vector3(1, 1, 1)); this.uLod = uniform(0); this.uFlip = uniform(0);
    this.src = slot(new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType)); this.src.value.needsUpdate = true;
    this.cubeSrc = cubeTexture(this.cubeRT.texture); this.cubeSrc.mergeable = false;
    const cube = (d, l) => this.cubeSrc.sample(d).level(l).rgb;
    const flat = (d, l) => { const e = equirectUV(d); return this.src.sample(vec2(e.x, mix(e.y, e.y.oneMinus(), this.uFlip))).level(l).rgb; };
    this.fromCube = this.makePass(cube); this.fromFlat = this.makePass(flat);
    this.quad = new THREE.QuadMesh(this.fromCube);
    this.sample = Fn(([s, d, rough]) => {
      const e = equirect(d).toConst(), lv = rough.saturate().mul(ENV_LEVELS - 1).toConst(), l0 = lv.floor().toConst(), l1 = l0.add(1).min(ENV_LEVELS - 1);
      return mix(this.tap(s, e, l0), this.tap(s, e, l1), lv.sub(l0));
    }, { s: 'float', d: 'vec3', rough: 'float', return: 'vec3' });
  }
  tap(s, e, l) {
    const H = this.H, k = exp2(l.negate()), w = k.mul(2 * H), h = k.mul(H), x0 = k.oneMinus().mul(4 * H);
    const px = x0.add(PAD).add(e.x.mul(w.sub(2 * PAD))), py = s.mul(H).add(e.y.mul(h).clamp(0.5, h.sub(0.5)));
    return this.node.sample(vec2(px.div(this.W), py.div(this.totalH))).level(0).rgb;
  }
  makePass(fetch) {
    const m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false; m.name = 'kit env filter';
    m.fragmentNode = Fn(() => {
      const t = uv(), u = t.x.mul(this.uTile.x).sub(PAD).div(this.uTile.x.sub(2 * PAD)).fract();
      const N0 = equirectDir(vec2(u, t.y)), c = cos(this.uRot), s = sin(this.uRot);
      const N = vec3(N0.x.mul(c).sub(N0.z.mul(s)), N0.y, N0.x.mul(s).add(N0.z.mul(c))).toConst();
      const out = vec3(0).toVar();
      If(this.uRough.lessThan(0.01), () => { out.assign(fetch(N, this.uLod).min(vec3(2000)).max(vec3(0))); }).Else(() => {
        const up = N.y.abs().lessThan(0.99).select(vec3(0, 1, 0), vec3(1, 0, 0)), T = up.cross(N).normalize().toConst(), B = N.cross(T).toConst();
        const a = this.uRough.mul(this.uRough).toConst(), n = 48, wsum = float(0).toVar();
        Loop(n, ({ i }) => {
          const fi = float(i), x = fi.add(0.5).div(n), y = fi.mul(0.618034).fract();
          const phi = y.mul(Math.PI * 2), ct = x.oneMinus().div(a.mul(a).sub(1).mul(x).add(1)).sqrt(), st = ct.mul(ct).oneMinus().max(0).sqrt();
          const Hh = T.mul(cos(phi).mul(st)).add(B.mul(sin(phi).mul(st))).add(N.mul(ct)), L = Hh.mul(N.dot(Hh).mul(2)).sub(N).toConst(), nl = N.dot(L);
          If(nl.greaterThan(0), () => { out.addAssign(fetch(L, this.uLod).min(vec3(200)).max(vec3(0)).mul(nl)); wsum.addAssign(nl); });
        });
        out.assign(out.div(max(wsum, 1e-4)));
      });
      return vec4(out.mul(this.uGain), 1);
    })();
    return m;
  }
  // Fills slot i from a cube or equirect source.
  fill(i, source, { rotation = 0, gain = 1, tint = [1, 1, 1], flip = false } = {}) {
    const r = this.r, prev = r.getRenderTarget(), ac = r.autoClear, mrt = r.getMRT(), H = this.H;
    const isCube = isCubeTex(source); let srcH;
    if (isCube) { this.cubeSrc.value = source; srcH = (source.image?.[0]?.width || source.image?.width || H) * 2; this.quad.material = this.fromCube; }
    else { this.src.value = source; srcH = source.image?.height || H; this.quad.material = this.fromFlat; }
    const mips = source.generateMipmaps || source.mipmaps?.length > 1;
    this.uRot.value = rotation; this.uGain.value.set(tint[0] * gain, tint[1] * gain, tint[2] * gain); this.uFlip.value = flip ? 1 : 0;
    r.setMRT(null); r.autoClear = false;
    for (let l = 0; l < ENV_LEVELS; l++) {
      const k = 0.5 ** l, w = 2 * H * k, h = H * k, x = (1 - k) * 4 * H, rough = l / (ENV_LEVELS - 1);
      this.uRough.value = rough; this.uTile.value.set(w, h);
      this.uLod.value = mips ? Math.max(0, Math.log2(srcH / h) + (l ? 0.5 + rough : 0)) : 0;
      this.rt.viewport.set(x, i * H, w, h); this.rt.scissor.set(x, i * H, w, h); this.rt.scissorTest = true;
      r.setRenderTarget(this.rt); this.quad.render(r);
    }
    this.rt.scissorTest = false; this.rt.viewport.set(0, 0, this.W, this.totalH);
    r.setRenderTarget(prev); r.autoClear = ac; r.setMRT(mrt);
  }
  // Renders the six faces around pos. draw(camera, target, face) renders one.
  capture(pos, far, draw) {
    const cc = this.cubeCam; if (cc.coordinateSystem !== this.r.coordinateSystem) { cc.coordinateSystem = this.r.coordinateSystem; cc.updateCoordinateSystem(); }
    cc.position.copy(pos); cc.updateMatrixWorld(true);
    cc.children.forEach((c, f) => { c.far = far; c.coordinateSystem = THREE.WebGPUCoordinateSystem; c.updateProjectionMatrix(); c.updateMatrixWorld(true); this.cubeRT.texture.mipmapsAutoUpdate = f === 5; draw(c, this.cubeRT, f); });
    return this.cubeRT.texture;
  }
  // Small readback of a slot's coarsest useful level, for probe normalisation.
  async measure(i) {
    const H = this.H, l = Math.max(1, Math.min(ENV_LEVELS - 1, Math.round(Math.log2(H / 16)))), k = 0.5 ** l, w = 2 * H * k, h = H * k, x = (1 - k) * 4 * H;
    const px = await this.r.readRenderTargetPixelsAsync(this.rt, x, i * H, w, h), get = px instanceof Uint16Array ? fromHalf : v => v;
    let sum = 0, ws = 0;
    for (let j = 0; j < h; j++) { const wt = Math.sin((j + 0.5) / h * Math.PI); for (let q = PAD; q < w - PAD; q++) { const o = (j * w + q) * 4; sum += (0.2126 * get(px[o]) + 0.7152 * get(px[o + 1]) + 0.0722 * get(px[o + 2])) * wt; ws += wt; } }
    return sum / ws;
  }
  bytes() { return this.W * this.totalH * 8 + this.H * this.H * 8 * 8; }
  dispose() { this.rt.dispose(); this.cubeRT.dispose(); this.fromCube.dispose(); this.fromFlat.dispose(); }
}
