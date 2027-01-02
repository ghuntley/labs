// Background dome: the procedural sky of core/hdri.js evaluated per pixel, or a panorama.
import * as THREE from '../three.gpu.js';
import { Fn, If, Loop, int, float, vec2, vec3, vec4, mix, max, dot, smoothstep, uniform, positionLocal, equirectUV, cubeTexture, cos, sin, floor, fract, mat3, cameraViewMatrix, cameraProjectionMatrix, select } from '../tsl.js';
import { slot, solid } from './gfx.js';
import { kitHash, noise2 } from './tsl-kit.js';
import { isCubeTex } from './env.js';

const C = n => n.toConst(), V3 = () => uniform(new THREE.Vector3()), V4 = (x = 0, y = 0, z = 0, w = 0) => uniform(new THREE.Vector4(x, y, z, w));

export class SkyDome {
  constructor(G, level = 3) {
    const u = this.u = { Z: V3(), H: V3(), G: V3(), P: V4(1, 0, 1, 0), P2: V4(0, 0, 0, 0.01), fog: V4(), flat: V4(), flip: uniform(0) };   // gain cover glow stars | pano rotation disc radius
    this.tex = slot(solid(0, 0, 0, 1));
    const oct = level >= 2 ? 6 : 3;
    const fbm = Fn(([p0]) => {
      const p = vec2(p0).toVar(), s = float(0).toVar(), a = float(0.5).toVar();
      Loop({ start: int(0), end: int(oct), name: 'so' }, () => { s.addAssign(noise2(p).mul(a)); p.assign(vec2(p.x.mul(1.6).sub(p.y.mul(1.2)), p.x.mul(1.2).add(p.y.mul(1.6))).add(7.3)); a.mulAssign(0.5); });
      return s.div(1 - 0.5 ** oct);
    }, { p0: 'vec2', return: 'float' });
    const make = (fetch, cube) => {
      const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
      m.lights = false; m.name = 'kit sky'; m.depthFunc = THREE.LessEqualDepth;
      m.vertexNode = Fn(() => { const c = cameraProjectionMatrix.mul(vec4(mat3(cameraViewMatrix).mul(positionLocal), 1)).toConst(); return vec4(c.xy, c.w.mul(0.999999), c.w); })();
      m.colorNode = Fn(() => {
        const sd = G.u.sunDir, sc = G.u.sunColor, d = C(positionLocal.normalize()), mu = C(dot(d, sd)), c = vec3(0).toVar(), cloud = float(0).toVar();
        const pano = () => { const cs = cos(u.P2.y), sn = sin(u.P2.y); c.assign(fetch(vec3(d.x.mul(cs).sub(d.z.mul(sn)), d.y, d.x.mul(sn).add(d.z.mul(cs)))).mul(u.P.x)); };
        const proc = () => {
          const low = C(smoothstep(0.05, 0.6, sd.y).oneMinus());
          const toward = C(dot(d.xz, sd.xz).div(max(d.xz.length().mul(sd.xz.length()), 1e-4)).mul(0.5).add(0.5));
          const t = C(max(d.y, 0).oneMinus().pow(4).oneMinus()), warm = mix(float(1), toward.mul(toward).mul(0.9).add(0.35), low.mul(0.8));
          const m0 = C(max(mu, 0)), g = u.P.z.mul(m0.pow(6).mul(0.05).add(m0.pow(48).mul(0.25))).mul(low.add(1));
          const avg = C(u.H.x.add(u.H.y).add(u.H.z).div(3));
          const hz = mix(mix(u.H, vec3(0.8, 1.05, 1.3).mul(avg), low.mul(toward.oneMinus()).mul(0.6)), u.H, toward).mul(warm);
          c.assign(mix(hz, u.Z, t).add(sc.mul(g.mul(0.25))));
          If(u.P.w.greaterThan(0).and(d.y.greaterThan(0)), () => {
            const q = C(d.mul(220)), s = C(kitHash(floor(q)));
            If(s.greaterThan(0.985), () => { c.addAssign(vec3(0.8, 0.9, 1).mul(u.P.w).mul(smoothstep(0, 0.35, fract(q).sub(0.5).length()).oneMinus()).mul(s.sub(0.985).mul(60)).mul(smoothstep(0, 0.2, d.y))); });
          });
          If(u.P.y.greaterThan(0).and(d.y.greaterThan(0.01)), () => {
            const p = C(d.xz.div(d.y.add(0.12)).mul(1.3).add(vec2(3.1, 7.7)).add(G.u.wind.xz.mul(G.u.time).mul(0.004)));
            const n = C(fbm(p)), th = C(mix(float(0.72), float(0.25), u.P.y));
            cloud.assign(smoothstep(th, th.add(0.22), n).mul(smoothstep(0.01, 0.18, d.y)));
            If(cloud.greaterThan(0), () => {
              const lit = n.sub(fbm(p.add(sd.xz.mul(0.12)))).mul(5).add(0.55).saturate();
              const amb = mix(u.H, u.Z, 0.4).mul(0.9).add(avg.mul(0.24));
              const cl = select(u.P.y.greaterThan(0.85), mix(u.H, u.Z, t).mul(n.mul(0.4).add(0.8)), amb.add(sc.mul(lit.mul(0.2).add(0.06).add(m0.pow(8).mul(0.6)).mul(u.P.y.mul(0.5).oneMinus()))));
              c.assign(mix(c, cl, cloud.mul(0.9)));
            });
          });
          If(d.y.lessThan(0), () => { c.assign(mix(c, u.G, smoothstep(0, 0.08, d.y.negate()))); });
          c.mulAssign(u.P.x);
        };
        if (cube) pano(); else If(u.P2.x.greaterThan(0.5), pano).Else(proc);
        If(u.P2.z.greaterThan(0).and(G.u.viewMode.lessThan(1.5)), () => {
          const ang = mu.clamp(-1, 1).acos(), disc = smoothstep(u.P2.w.mul(0.85), u.P2.w.mul(1.15), ang).oneMinus();
          c.addAssign(sc.mul(disc.mul(u.P2.z).mul(cloud.oneMinus()).mul(smoothstep(-0.02, 0.01, d.y))));
        });
        c.assign(mix(c, u.fog.rgb, u.fog.a.mul(smoothstep(-0.05, 0.25, d.y).oneMinus())));
        return vec4(mix(c.min(vec3(256)), u.flat.rgb, u.flat.a), 1);
      })();
      return m;
    };
    this.flatMat = make(d => { const e = equirectUV(d); return this.tex.sample(vec2(e.x, mix(e.y, e.y.oneMinus(), u.flip))).level(0).rgb; });
    this.make = make;
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.flatMat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1e6; this.mesh.name = 'kit sky';
    this.mesh.userData.kit = { noGI: true, noShadow: true }; this.mesh.userData.kitInternal = true;
  }
  setTexture(t, flip = false) {
    this.u.flip.value = flip ? 1 : 0;
    if (t && isCubeTex(t)) {
      if (this.cube !== t) { this.cubeMat?.dispose(); this.cube = t; this.cubeMat = this.make(d => cubeTexture(t, d).level(0).rgb, true); }
      this.mesh.material = this.cubeMat;
    } else { if (t) this.tex.value = t; this.mesh.material = this.flatMat; }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.flatMat.dispose(); this.cubeMat?.dispose(); }
}
