// Background dome: sky texture or gradient, sun disc and stars.
import * as THREE from '../three.gpu.js';
import { Fn, If, float, vec2, vec3, vec4, mix, max, dot, smoothstep, uniform, positionLocal, equirectUV, cubeTexture, cos, sin, floor, fract, mat3, cameraViewMatrix, cameraProjectionMatrix } from '../tsl.js';
import { slot, solid } from './gfx.js';
import { kitHash } from './tsl-kit.js';

export class SkyDome {
  constructor(G) {
    this.u = { gain: uniform(1), rot: uniform(0), flip: uniform(0), disc: uniform(new THREE.Vector4(0, 0, 0, 0.9999)), stars: uniform(0), flat: uniform(new THREE.Vector4()), fogMix: uniform(0) };
    this.tex = slot(solid(0, 0, 0, 1));
    const u = this.u;
    const make = fetch => {
      const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
      m.lights = false; m.name = 'kit sky'; m.depthFunc = THREE.LessEqualDepth;
      m.vertexNode = Fn(() => { const c = cameraProjectionMatrix.mul(vec4(mat3(cameraViewMatrix).mul(positionLocal), 1)).toConst(); return vec4(c.xy, c.w.mul(0.999999), c.w); })();
      m.colorNode = Fn(() => {
        const d = positionLocal.normalize().toConst(), c = cos(u.rot), s = sin(u.rot);
        const rd = vec3(d.x.mul(c).sub(d.z.mul(s)), d.y, d.x.mul(s).add(d.z.mul(c)));
        const col = fetch(rd).mul(u.gain).toVar();
        If(u.stars.greaterThan(0).and(d.y.greaterThan(-0.1).or(u.stars.greaterThan(1.5))), () => {
          const q = d.mul(220), cell = floor(q), h = kitHash(cell);
          const p = fract(q).sub(0.5).length();
          col.addAssign(vec3(0.8, 0.9, 1).mul(smoothstep(0.985, 1, h)).mul(smoothstep(0.1, 0.45, p).oneMinus()).mul(u.stars.min(1)).mul(0.6));
        });
        const mu = dot(d, G.u.sunDir);
        col.addAssign(u.disc.rgb.mul(smoothstep(u.disc.w.sub(0.00004), u.disc.w, mu)));
        // blend the horizon into the fog so distant geometry and sky meet
        If(u.fogMix.greaterThan(0), () => { const f = G.lib._shared.fog(G.u.camPos.add(vec3(d.x, max(d.y, 0.0), d.z).normalize().mul(4000))).toConst(); col.assign(mix(col, f.rgb, f.a.mul(u.fogMix))); });
        return vec4(mix(col, u.flat.rgb, u.flat.a), 1);
      })();
      return m;
    };
    this.flatMat = make(d => { const e = equirectUV(d); return this.tex.sample(vec2(e.x, mix(e.y, e.y.oneMinus(), u.flip))).level(0).rgb; });
    this.make = make;
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.flatMat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1e6; this.mesh.name = 'kit sky';
    this.mesh.userData.kit = { noGI: true, noShadow: true, internal: true }; this.mesh.userData.kitInternal = true;
  }
  setTexture(t, { gain = 1, rotation = 0, flip = false } = {}) {
    this.u.gain.value = gain; this.u.rot.value = rotation; this.u.flip.value = flip ? 1 : 0;
    if (t.isCubeTexture) {
      if (this.cube !== t) { this.cubeMat?.dispose(); this.cube = t; this.cubeMat = this.make(d => cubeTexture(t, d).level(0).rgb); }
      this.mesh.material = this.cubeMat;
    } else { this.tex.value = t; this.mesh.material = this.flatMat; }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.flatMat.dispose(); this.cubeMat?.dispose(); }
}
