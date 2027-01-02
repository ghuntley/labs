// Water surfaces, planar mirrors and light volumes.
import * as THREE from '../vendor/three.module.min.js';
import { COMMON, FOG } from './glsl.js';
import { G, Q, FLATN } from './shade.js';
import { S, SKY_GLSL } from './sky.js';
import { makeWaves, waveHeight, STEEP } from './waves.js';
import { texture, track } from './tex.js';
import { rgb } from './looks.js';

const U = v => ({ value: v });
const col = c => new THREE.Color().setRGB(...rgb(c));
const tWaves = U(FLATN);
export const loadWaves = () => track(texture('assets/gfx/tex/waves.webp', { keep: true, cap: 512 }).then(t => { tWaves.value = t; }));
const fogU = () => ({ uFogC: G.uFogC, uFogS: G.uFogS, uSunD: G.uSunD, uFogP: G.uFogP, uFogStart: G.uFogStart });

export const WATER = {
  sea: { deep: '#0c3550', shallow: '#2a8a90', waves: 1, size: [4000, 4000], ripple: 0.4, scale: 0.07, foam: 0.35, alpha: 1, clarity: 4, sss: 1 },
  pond: { deep: '#16382e', shallow: '#4a6a48', waves: 0, size: [20, 20], ripple: 0.18, scale: 0.35, foam: 0, alpha: 0.82, clarity: 1.5, sss: 0.2 },
  swamp: { deep: '#1e2410', shallow: '#4a4a22', waves: 0, size: [60, 60], ripple: 0.12, scale: 0.25, foam: 0, alpha: 0.93, clarity: 0.6, sss: 0.1, scum: 0.6 },
  river: { deep: '#17403e', shallow: '#4f8a78', waves: 0, size: [12, 80], ripple: 0.45, scale: 0.3, foam: 0.35, alpha: 0.85, clarity: 1.5, sss: 0.3, flow: [0, 1.2] },
  fountain: { deep: '#1c5a78', shallow: '#5ab0c0', waves: 0, size: [4, 4], ripple: 0.5, scale: 0.9, foam: 0.15, alpha: 0.7, clarity: 1, sss: 0.2, rings: 1, round: true },
};

// ------------------------------------------------------------------ planar reflection
class Mirror {
  constructor(R, res) {
    this.R = R; this.cam = new THREE.PerspectiveCamera();
    this.rt = new THREE.WebGLRenderTarget(res, res, { type: R.floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType });
    this.matrix = new THREE.Matrix4(); this.plane = new THREE.Plane(); this.clip = new THREE.Vector4(); this.q = new THREE.Vector4();
  }
  render(point, normal, hide) {
    const { renderer, scene, camera } = this.R, cam = this.cam;
    const cp = camera.position, view = new THREE.Vector3().subVectors(point, cp);
    if (view.dot(normal) > 0) return false;
    view.reflect(normal).negate().add(point);
    const look = camera.getWorldDirection(new THREE.Vector3()).add(cp);
    const target = new THREE.Vector3().subVectors(point, look).reflect(normal).negate().add(point);
    cam.position.copy(view); cam.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(normal); cam.lookAt(target);
    cam.near = camera.near; cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // oblique near plane (Lengyel)
    const pl = this.plane.setFromNormalAndCoplanarPoint(normal, point).applyMatrix4(cam.matrixWorldInverse), c = this.clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = cam.projectionMatrix.elements, q = this.q;
    q.set((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
    const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
    const prev = renderer.getRenderTarget(), au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, cam);
    renderer.setRenderTarget(prev); renderer.shadowMap.autoUpdate = au; hide.forEach((o, i) => { o.visible = vis[i]; });
    return true;
  }
  dispose() { this.rt.dispose(); }
}

// ------------------------------------------------------------------ water
function seaGrid(n, R) {
  // rings that grow outward from the centre, so detail stays near the camera
  const pos = [], idx = [], seg = Math.max(24, n), rings = Math.max(12, n >> 1);
  pos.push(0, 0, 0);
  for (let j = 1; j <= rings; j++) { const r = 1.5 * (Math.pow(R / 1.5, j / rings)) - 1.5 + j * 0.05; for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
  for (let j = 1; j < rings; j++) for (let i = 0; i < seg; i++) { const a = 1 + (j - 1) * seg + i, b = 1 + (j - 1) * seg + ((i + 1) % seg), c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

function depthMap(fn, cx, cz, ext, n = 128) {
  const d = new Uint16Array(n * n), hs = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let h = fn(cx - ext + (i + 0.5) / n * ext * 2, cz - ext + (j + 0.5) / n * ext * 2); if (h == null || !Number.isFinite(h)) h = -1000; hs[j * n + i] = h; }
  return { hs, n, cx, cz, ext, bake(y) { for (let k = 0; k < n * n; k++) d[k] = THREE.DataUtils.toHalfFloat(Math.max(-10, Math.min(60, y - hs[k])));
    const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; } };
}

export function createWater(R, d = {}, home) {
  loadWaves();
  const kind = WATER[d.kind] ? d.kind : d.size && Math.max(...[].concat(d.size)) < 200 ? 'pond' : 'sea', K = { ...WATER[kind] };
  const size = typeof d.size === 'number' ? [d.size, d.size] : d.radius ? [d.radius * 2, d.radius * 2] : d.size || K.size;
  const y = d.y ?? (d.pos?.length > 2 ? d.pos[1] : 0), cx = d.pos?.[0] || 0, cz = d.pos?.[d.pos.length === 2 ? 1 : 2] || 0;
  const infinite = kind === 'sea' && !d.size;
  const round = d.round ?? (d.shape ? d.shape === 'circle' : !!d.radius || !!K.round);
  const waveK = typeof d.waves === 'number' ? d.waves : d.waves === false ? 0 : K.waves;
  const waves = makeWaves(1, d.heading || 0, d.waveSize || (infinite || size[0] > 300 ? 1 : 0.4));
  let geo;
  if (d.geometry) geo = d.geometry;
  else if (infinite) geo = seaGrid(R.q.water, 2400);
  else {
    const n = waveK > 0 ? Math.min(R.q.water, 96) : 1;
    geo = round ? new THREE.CircleGeometry(0.5, 48) : new THREE.PlaneGeometry(1, 1, n, n);
    geo.rotateX(-Math.PI / 2); geo.scale(size[0], 1, size[1]);
  }
  const terrain = d.ground || d.height || R.def?.terrain;
  let dm = null, dtex = null, ext = 0;
  if (terrain && Q.level > 0) {
    const b = R.def?.bounds; ext = infinite ? Math.min(400, b ? Math.max(b[3] - b[0], b[5] - b[2]) * 0.75 + 20 : 150) : Math.max(size[0], size[1]) / 2;
    const mx = infinite && b ? (b[0] + b[3]) / 2 : cx, mz = infinite && b ? (b[2] + b[5]) / 2 : cz;
    dm = depthMap(terrain, mx, mz, ext, Q.level > 1 ? 128 : 64); dtex = dm.bake(y);
  }
  const deep = col(d.color || K.deep), shallow = d.shallow ? col(d.shallow) : d.color ? col(d.color).multiplyScalar(2.2).lerp(new THREE.Color(0.3, 0.5, 0.45), 0.25) : col(K.shallow);
  const flow = d.flow || K.flow || [0.05, 0.03];
  const u = { ...S, ...fogU(), uTime: G.uTime, uSunC: G.uSunC, uAmb: G.uAmb, tNoise: G.tNoise, tWaves, uLN: G.uLN, uLP: G.uLP, uLC: G.uLC,
    uW: U(waves.map(w => new THREE.Vector4(w.x, w.z, w.a, w.k))), uGain: U(waveK), uDeep: U(deep), uShal: U(shallow),
    uP: U(new THREE.Vector4(d.ripple ?? K.ripple, K.scale * (d.scale ? 1 / d.scale : 1), d.foam ?? K.foam, d.opacity ?? K.alpha)),
    uP2: U(new THREE.Vector4(K.clarity, K.sss, d.scum ?? K.scum ?? 0, K.rings || 0)), uFlow: U(new THREE.Vector2(flow[0], flow[flow.length - 1])),
    uC: U(new THREE.Vector4(cx, cz, size[0] / 2, size[1] / 2)), tDepth: U(dtex), uDM: U(new THREE.Vector4(dm ? dm.cx : 0, dm ? dm.cz : 0, ext || 1, 0)),
    tRefl: U(null), uReflM: U(new THREE.Matrix4()), uRefl: U(0), uGale: U(new THREE.Vector4(0, 1, 0.8, 0.6)), uEdge: U(d.edge ?? (round || d.soft ? 1 : 0)) };
  const defs = { NL: Math.min(4, Q.lights) }; if (waveK > 0 || d.waves !== undefined) defs.WAVES = 1; if (dtex) defs.DEPTHMAP = 1; if (Q.level > 0) defs.RICH = 1; if (round) defs.ROUND = 1;
  const transparent = !infinite && (u.uP.value.w < 1 || !!dtex || u.uEdge.value > 0);
  const mat = new THREE.ShaderMaterial({ uniforms: u, defines: defs, transparent, depthWrite: !transparent || kind === 'sea', side: THREE.FrontSide,
    vertexShader: `uniform float uTime, uGain; uniform vec4 uW[5]; varying vec3 vW; varying vec3 vN; varying float vH;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vec3 n = vec3(0, 1, 0); vH = 0.;
        #ifdef WAVES
        vec2 p = w.xz; float fade = 1. - smoothstep(250., 900., length(p - cameraPosition.xz)); vec3 o = vec3(0.);
        for (int i = 0; i < 5; i++) { vec4 W = uW[i]; float a = W.z * uGain * fade, ph = W.w * dot(W.xy, p) - sqrt(9.81 * W.w) * uTime;
          float s = sin(ph), c = cos(ph); o.xz += W.xy * c * a * ${STEEP.toFixed(2)}; o.y += s * a; n.xz -= W.xy * W.w * a * c; n.y -= W.w * a * ${STEEP.toFixed(2)} * s; }
        w.xyz += o; vH = o.y;
        #endif
        vW = w.xyz; vN = n; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + FOG + SKY_GLSL + `
      uniform float uTime, uGain, uRefl, uEdge; uniform vec3 uSunC, uAmb, uDeep, uShal; uniform vec4 uP, uP2, uC, uDM, uGale; uniform vec2 uFlow;
      uniform sampler2D tWaves, tNoise, tDepth, tRefl; uniform mat4 uReflM; uniform int uLN; uniform vec4 uLP[${Q.lights}]; uniform vec4 uLC[${Q.lights}];
      varying vec3 vW; varying vec3 vN; varying float vH;
      void main(){
        vec3 toC = cameraPosition - vW; float dist = length(toC); vec3 V = toC / dist;
        vec2 p = vW.xz * uP.y; vec2 fl = uFlow * uTime * uP.y;
        vec3 a = texture2D(tWaves, p - fl + vec2(uTime * .011, uTime * .007)).xyz;
        vec3 b = texture2D(tWaves, p * 2.3 - fl * 1.7 + vec2(-uTime * .013, uTime * .017)).xyz;
        vec2 rip = (a.xy * 2. - 1.) + (b.xy * 2. - 1.) * .7;
        #ifdef RICH
        rip += (texture2D(tWaves, p * .31 + uTime * .004).xy * 2. - 1.) * .8;
        #endif
        vec2 rel = (vW.xz - uC.xy) / max(uC.zw, vec2(.01));
        if (uP2.w > 0.) { float r = length(vW.xz - uC.xy); rip += normalize(vW.xz - uC.xy + 1e-4) * sin(r * 14. - uTime * 6.) * .5 * exp(-r * .6); }
        float rk = uP.x * mix(1., .25, smoothstep(30., 400., dist));
        vec3 N = normalize(normalize(vN) + vec3(rip.x, 0., -rip.y) * rk);
        float depth = 10.;
        #ifdef DEPTHMAP
        vec2 duv = (vW.xz - uDM.xy) / (uDM.z * 2.) + .5;
        if (duv.x > 0. && duv.x < 1. && duv.y > 0. && duv.y < 1.) { depth = texture2D(tDepth, duv).r + vH; }
        #else
        depth = uP.w < .99 ? uP2.x * .8 : 10.;
        #endif
        float ndv = sat(dot(N, V)); float F = .02 + .98 * pow(1. - ndv, 5.);
        vec3 Rf = reflect(-V, N); Rf.y = abs(Rf.y);
        vec3 refl = skyGrad(Rf);
        if (uSkyP.z > .5) refl = mix(refl, uAmb * 1.5, .7);
        if (uRefl > 0.) { vec4 rc = uReflM * vec4(vW.x, vW.y - vH, vW.z, 1.); vec2 ruv = rc.xy / rc.w + N.xz * .04; refl = mix(refl, texture2D(tRefl, ruv).rgb, uRefl); }
        float body = 1. - exp(-max(depth, 0.) / uP2.x);
        vec3 lightIn = uAmb * .6 + uSunC * (.08 + .17 * sat(uSunD.y));
        vec3 c = mix(uShal, uDeep, body) * lightIn;
        float gale = uGale.x, rough = smoothstep(1.3, 2.4, uGain);
        if (gale > 0.) { // churned, slate-coloured water that mirrors less of the sky
          vec3 gN2 = normalize(vN);
          c = mix(c, vec3(.018, .034, .036) * lightIn * 2.2, gale * .8);
          F *= 1. - .45 * gale; refl *= 1. - .25 * gale;
          c *= 1. + gale * (dot(gN2, uSunD) - uSunD.y) * 4.;
        }
        // light through the crests
        float crest = sat(vH / max(uGain * .5, .05) * .5 + .5);
        c += uShal * uSunC * pow(sat(dot(V, -normalize(vec3(uSunD.x, .2, uSunD.z)))), 3.) * crest * .25 * uP2.y * step(.01, uGain);
        c += vec3(.03, .09, .08) * lightIn * crest * crest * gale * 1.5;
        c = mix(c, refl, F);
        vec3 H = normalize(V + uSunD); float sp = pow(sat(dot(N, H)), 600.) * 30. + pow(sat(dot(N, H)), 80.) * .4;
        c += uSunC * sp * uGale.y;
        #ifdef RICH
        for (int i = 0; i < NL; i++) { if (i >= uLN) break; vec3 l = uLP[i].xyz - vW; float dl = length(l); if (dl > uLP[i].w * 1.5) continue; l /= dl;
          float att = (1. - smoothstep(uLP[i].w * .5, uLP[i].w * 1.5, dl)) / (1. + dl * dl * .15);
          c += uLC[i].rgb * att * (pow(sat(dot(N, normalize(V + l))), 200.) * 3. + .02); c += uDeep * uLC[i].rgb * att * .3; }
        #endif
        float alpha = mix(uP.w * .45, min(1., uP.w * 1.1), body); alpha = max(alpha, F * uP.w + (uP.w > .99 ? 1. : 0.));
        if (uP2.z > 0.) { // duckweed and scum
          float s = texture2D(tNoise, vW.xz * .08 + uTime * .002).r * .7 + texture2D(tNoise, vW.xz * .9).g * .3;
          float m = smoothstep(.62 - uP2.z * .25, .7 - uP2.z * .25, s);
          c = mix(c, vec3(.09, .13, .025) * (.6 + .8 * b.z) * lightIn * 1.6, m * .85); alpha = max(alpha, m);
        }
        float foamN = a.z * .6 + b.z * .6;
        float foam = smoothstep(.85, 1.15, crest + (uGain - 1.) * .12) * smoothstep(.55, .95, foamN) * uP.z * sat(uGain * .8) * 1.4;
        if (rough > 0.) { // whitecaps on the crests and streaks drawn out along the wind
          vec2 wd = uGale.zw, wq = vec2(dot(vW.xz, wd), dot(vW.xz, vec2(-wd.y, wd.x)));
          float far = smoothstep(60., 300., dist);
          float cap = texture2D(tNoise, wq * vec2(.06, .1) - vec2(uTime * .03, 0.)).r;
          float streak = texture2D(tNoise, wq * vec2(.012, .11) - vec2(uTime * .02, 0.) + rip * .02).g;
          float lace = smoothstep(.35, .9, foamN + (texture2D(tWaves, p * 4.1 + fl).z - .5) * .5);
          float top = smoothstep(.84, 1.12, crest + (cap - .46) * .9 + (foamN - .65) * .3);
          float f2 = top * (.15 + .85 * lace) + smoothstep(.68, .9, streak + (crest - .5) * .3) * lace * .3;
          foam = mix(foam, mix(f2, top * .3, far) * uP.z * 1.8, rough);
        }
        if (uGain < .01) foam = smoothstep(.7, 1., foamN) * uP.z;
        #ifdef DEPTHMAP
        float shore = 1. - smoothstep(0., .08 + .5 * uGain, depth);
        foam = max(foam, shore * smoothstep(.35, .8, foamN + .25 * sin(depth * 14. - uTime * 2.)) * (.15 + uP.z * 1.2));
        alpha *= smoothstep(-.02, .3, depth);
        #endif
        c = mix(c, vec3(.9) * (uAmb + uSunC * .3), sat(foam)); alpha = max(alpha, sat(foam) * step(0., depth));
        if (uEdge > 0.) {
          #ifdef ROUND
          alpha *= 1. - smoothstep(.9, 1., length(rel)) * (uP2.w > 0. ? 0. : 1.);
          #else
          alpha *= 1. - smoothstep(.85, 1., max(abs(rel.x), abs(rel.y)));
          #endif
        }
        gl_FragColor = vec4(applyFog(c, vW), ${transparent ? 'sat(alpha)' : '1.'});
      }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.position.set(cx, y, cz); mesh.name = 'water:' + kind;
  if (d.yaw) mesh.rotation.y = d.yaw;
  mesh.frustumCulled = !infinite; mesh.renderOrder = transparent ? -5 : 0; mesh.userData.s3skip = true; mat.userData.reactive = false; mesh.receiveShadow = false;
  (d.parent || home).add(mesh);
  let mirror = null;
  const wantRefl = d.reflect ?? (kind === 'pond' || kind === 'river' || (kind === 'sea' && R.q.detail >= 3));
  if (wantRefl && R.q.reflect) { mirror = new Mirror(R, R.q.reflect); u.tRefl.value = mirror.rt.texture; u.uReflM.value = mirror.matrix; }
  // Distance to the nearest water in view, or Infinity when none shows.
  let wet = null, wetY = NaN; const box = new THREE.Box3();
  function reach(frustum, eye) {
    mesh.updateWorldMatrix(true, false); const e = mesh.matrixWorld.elements, wy = e[13];
    if (eye.y < wy) return Infinity;
    if (dm) {
      if (wetY !== wy) { // coarse cells that hold water
        wetY = wy; wet = []; const n = 16, per = dm.n / n, ts = (dm.ext * 2) / dm.n, pad = 0.3 + u.uGain.value * 0.5;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          let x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1;
          for (let b = j * per; b < (j + 1) * per; b++) for (let a = i * per; a < (i + 1) * per; a++) if (dm.hs[b * dm.n + a] < wy + 0.1) { if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < z0) z0 = b; z1 = b; }
          if (x1 >= 0) wet.push(new THREE.Box3(new THREE.Vector3(dm.cx - dm.ext + x0 * ts, wy - pad, dm.cz - dm.ext + z0 * ts), new THREE.Vector3(dm.cx - dm.ext + (x1 + 1) * ts, wy + pad, dm.cz - dm.ext + (z1 + 1) * ts)));
        }
      }
      if (infinite && (!wet.length || Math.abs(eye.x - dm.cx) > dm.ext || Math.abs(eye.z - dm.cz) > dm.ext)) return eye.y - wy;
      let best = Infinity;
      for (const b of wet) { const dd = b.distanceToPoint(eye); if (dd < best && frustum.intersectsBox(b)) best = dd; }
      return best;
    }
    if (infinite) return eye.y - wy;
    if (!geo.boundingBox) geo.computeBoundingBox();
    box.copy(geo.boundingBox).applyMatrix4(mesh.matrixWorld); box.min.y -= 1; box.max.y += 1;
    return frustum.intersectsBox(box) ? box.distanceToPoint(eye) : Infinity;
  }
  const W = {
    object: mesh, kind, uniforms: u, mirror, base: waveK, reach, userWaves: typeof d.waves === 'number' || d.waves === false,
    heightAt(x, z) { const g = u.uGain.value; return mesh.position.y + (g > 0 ? waveHeight(waves, x, z, G.uTime.value, g) : 0); },
    set(o = {}) {
      if (o.y !== undefined) { mesh.position.y = o.y; }
      if (o.waves !== undefined) { W.base = +o.waves; W.userWaves = true; u.uGain.value = +o.waves; }
      if (o.color) u.uDeep.value.copy(col(o.color)); if (o.shallow) u.uShal.value.copy(col(o.shallow));
      if (o.foam !== undefined) u.uP.value.z = o.foam; if (o.ripple !== undefined) u.uP.value.x = o.ripple; if (o.opacity !== undefined) u.uP.value.w = o.opacity;
      if (o.flow) u.uFlow.value.set(o.flow[0], o.flow[o.flow.length - 1]);
      if (o.visible !== undefined) mesh.visible = o.visible;
      return W;
    },
    update(look) {
      if (infinite) { mesh.position.x = Math.round(R.camera.position.x / 4) * 4; mesh.position.z = Math.round(R.camera.position.z / 4) * 4; }
      if (!W.userWaves && kind === 'sea') u.uGain.value = W.base * (look?.waves ?? 1);
      if (look && kind === 'sea') u.uGale.value.set(d.color ? 0 : look.gale || 0, look.gale > 0 ? 1 - 0.85 * look.gale : 1, look.windDir[0], look.windDir[1]);
    },
    remove() { mesh.removeFromParent(); if (!d.geometry) geo.dispose(); mat.dispose(); dtex?.dispose(); mirror?.dispose(); R._drop?.(W); },
  };
  return W;
}

// ------------------------------------------------------------------ mirrors
// d: mesh | { object | pos, size:[w,h], normal | yaw, strength, tint, distort, round }
export function createReflector(R, d = {}, home) {
  if (d.isObject3D) d = { object: d };
  let obj = d.object || d.mesh, own = false;
  const n = new THREE.Vector3(0, 0, 1), p = new THREE.Vector3();
  if (!obj) {
    const [w, h] = typeof d.size === 'number' ? [d.size, d.size] : d.size || [1, 1.5];
    const g = d.round || d.shape === 'circle' || d.shape === 'ellipse' ? new THREE.CircleGeometry(0.5, 48).scale(w, h, 1) : new THREE.PlaneGeometry(w, h);
    obj = new THREE.Mesh(g); own = true; obj.position.fromArray(d.pos || [0, 1, 0]);
    if (d.normal) obj.quaternion.setFromUnitVectors(n, new THREE.Vector3(...d.normal).normalize()); else obj.rotation.y = d.yaw || 0;
  (d.parent || home).add(obj);
  }
  const strength = d.strength ?? (own ? 1 : 0.5), tint = col(d.tint || d.color || '#e8eef0');
  const prevMat = obj.material;
  let mirror = null, mat;
  const frame = () => { obj.updateWorldMatrix(true, false); p.setFromMatrixPosition(obj.matrixWorld);
    if (d.normal) n.set(...d.normal).normalize(); else if (own) n.set(0, 0, 1).transformDirection(obj.matrixWorld);
    else { const na = obj.geometry?.attributes.normal; if (d.floor || !na) n.set(0, 1, 0); else n.fromBufferAttribute(na, 0).transformDirection(obj.matrixWorld); if (d.y !== undefined) p.y = d.y; } };
  if (R.q.reflect) {
    loadWaves();
    mirror = new Mirror(R, Math.min(R.q.reflect, d.res || R.q.reflect));
    mat = new THREE.ShaderMaterial({ transparent: !own, depthWrite: own, polygonOffset: !own, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      uniforms: { ...fogU(), tRefl: U(mirror.rt.texture), uM: U(mirror.matrix), uTint: U(tint), uK: U(new THREE.Vector3(strength, d.distort || 0, own ? 0 : 1)), tNoise: G.tNoise, tWear: G.tWear, uN: U(n) },
      vertexShader: 'varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: COMMON + FOG + `uniform sampler2D tRefl, tNoise, tWear; uniform mat4 uM; uniform vec3 uTint, uK, uN; varying vec3 vW; varying vec2 vUv;
        void main(){ vec4 c = uM * vec4(vW, 1.); vec2 q = vW.xz + vW.y; vec2 o = (texture2D(tNoise, q * .8).rg - .5) * uK.y * .05;
          vec3 r = texture2D(tRefl, c.xy / c.w + o).rgb * uTint; float sm = texture2D(tWear, q * .7).r;
          float F = uK.z > .5 ? mix(.25, 1., pow(1. - sat(dot(normalize(cameraPosition - vW), uN)), 3.)) : 1.;
          gl_FragColor = vec4(applyFog(r * (.94 + .08 * sm), vW), uK.z > .5 ? sat(uK.x * F * (.8 + .4 * sm)) : 1.); }` });
  } else if (own) mat = R.material('mirror', { tint: d.tint });
  let overlay = null;
  if (mat?.isShaderMaterial) mat.userData.reactive = false;
  if (mat) { if (own) obj.material = mat; else { overlay = new THREE.Mesh(obj.geometry, mat); overlay.renderOrder = 1; overlay.userData.s3skip = true; obj.add(overlay); } }
  obj.userData.s3skip = own || obj.userData.s3skip;
  const H = { object: obj, mirror, p, n, frame, hide: overlay || obj,
    set(o) { if (o.strength !== undefined && mat?.uniforms) mat.uniforms.uK.value.x = o.strength; if (o.visible !== undefined) (overlay || obj).visible = o.visible; return H; },
    remove() { if (own) { obj.removeFromParent(); obj.geometry.dispose(); } else { overlay?.removeFromParent(); obj.material = prevMat; } if (mirror) { mat.dispose(); mirror.dispose(); } R._drop?.(H); } };
  return H;
}

// ------------------------------------------------------------------ light volumes
// Shafts, cones and fog banks drawn as soft additive or blended shells, so they work on every tier.
// d: { type:'shaft'|'beam'|'cone'|'fog'|'glow'|'box'|'sphere', pos, to | dir, length, radius | size, color, intensity, density }
export function createVolume(R, d = {}, home) {
  const type = d.type || d.kind || (d.to || d.dir ? 'shaft' : 'fog');
  const beam = /shaft|beam|cone|spot|ray|god/.test(type);
  const pos = new THREE.Vector3().fromArray(d.pos || d.from || [0, 0, 0]);
  const color = col(d.color || (beam ? '#ffe2b0' : '#c8d0e0'));
  const u = { ...fogU(), uTime: G.uTime, tNoise: G.tNoise, uCol: U(color), uI: U(d.intensity ?? d.density ?? 1), uSeed: U((pos.x * 0.37 + pos.z * 0.71) % 1) };
  let geo, mat; const obj = new THREE.Group(); obj.position.copy(pos); obj.name = 'volume:' + type;
  let len = d.length || 8;
  const aim = () => {
    const dir = new THREE.Vector3(0, -1, 0);
    if (d.to || d.target) { dir.fromArray(d.to || d.target).sub(obj.position); len = dir.length() || 1; } else if (d.dir) dir.fromArray(d.dir);
    dir.normalize(); obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  };
  if (beam) {
    aim();
    const r1 = d.radius ?? (d.angle ? Math.tan(d.angle) * len : Array.isArray(d.size) ? d.size[0] / 2 : d.size ?? 1.5), r0 = d.radius0 ?? d.top ?? (type === 'shaft' || type === 'god' || type === 'ray' || type === 'godrays' ? r1 * 0.7 : Math.min(0.15, r1 * 0.2));
    // A closed shell a little larger than the beam. Each pixel measures how near its view ray passes the axis,
    // so the glow stays soft from every side, from inside, and where the floor cuts the shell.
    const k0 = Math.max(0.02, r0 / r1);
    geo = new THREE.CylinderGeometry(k0 * 1.08, 1.08, 1, 20, 1, false); geo.translate(0, -0.5, 0);
    u.uK0 = U(k0);
    mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vW, vL, vE; varying vec2 vSc;
        void main(){ vL = position; vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; vSc = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
          vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: COMMON + FOG + `uniform vec3 uCol; uniform float uI, uTime, uSeed, uK0; uniform sampler2D tNoise; varying vec3 vW, vL, vE; varying vec2 vSc;
        float rad(float t){ return mix(uK0, 1., t); }
        void main(){
          // work in metres along the beam's own axes
          vec3 sc = vec3(vSc.x, vSc.y, vSc.x), E = vE * sc, P = vL * sc, rd = P - E; float dist = length(rd); rd /= max(dist, 1e-4);
          float et = clamp(-vE.y, 0., 1.), inE = 1. - smoothstep(.9, 1.6, length(vE.xz) / rad(et));
          inE *= 1. - smoothstep(0., .15, max(vE.y, -1. - vE.y));
          // seen from outside only the near wall is drawn, from inside only the far wall
          float inside = step(length(vE.xz), rad(et) * 1.1) * step(-1.01, vE.y) * step(vE.y, 0.01);
          if ((inside > .5) == gl_FrontFacing) discard;
          // closest approach between the view ray and the axis
          float a2 = dot(rd.xz, rd.xz), s = a2 > 1e-5 ? -dot(E.xz, rd.xz) / a2 : dist * .5;
          s = clamp(s, 0., gl_FrontFacing ? 1e5 : dist);
          vec3 Q = E + rd * s; float t = -Q.y / sc.y;
          if (t < 0. || t > 1.) { float tc = clamp(t, 0., 1.); if (abs(rd.y) > 1e-4) s = max((-tc * sc.y - E.y) / rd.y, 0.); Q = E + rd * s; t = clamp(-Q.y / sc.y, 0., 1.); }
          float R0 = max(rad(t) * sc.x, 1e-3), x = sat(length(Q.xz) / R0);
          float f = 1. - x * x; f *= f;
          // looking straight down the beam, and standing in it, thin it out
          float along = abs(rd.y);
          f *= mix(1., .45, smoothstep(.75, 1., along)) * mix(1., .25, inE);
          vec2 q = Q.xz / max(R0, .3) * .35;
          float st = texture2D(tNoise, q + vec2(uSeed, t * .15 - uTime * .02)).r;
          vec3 W = cameraPosition + normalize(vW - cameraPosition) * s;
          float dust = texture2D(tNoise, W.xy * .15 + W.z * .1 + uTime * .015).g;
          float k = f * smoothstep(0., .12, t) * (1. - smoothstep(.55, 1., t)) * (.45 + .9 * st) * (.7 + .6 * dust) * smoothstep(.3, 3., s);
          gl_FragColor = vec4(uCol * k * uI * .26 * (1. - fogAmt(W) * .7), 1.); }` });
    const m = new THREE.Mesh(geo, mat); m.scale.set(r1, len, r1 * (d.flatten || 1)); m.renderOrder = 5; obj.add(m);
    if (Array.isArray(d.size) && d.size.length === 3 && !d.radius) m.scale.z = d.size[2] / 2;
  } else {
    const s = typeof d.size === 'number' ? [d.size, d.size, d.size] : d.size || (d.radius ? [d.radius * 2, d.radius * 2, d.radius * 2] : [10, 3, 10]);
    const glow = type === 'glow';
    // a few stacked soft cards that face the camera, filling the box
    const n = glow ? 1 : Q.level > 1 ? 10 : 5, r = (i => () => ((i = (i * 16807) % 2147483647) / 2147483647))(7 + Math.floor(Math.abs(pos.x * 13 + pos.z * 7)));
    geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set(glow ? [0, 0, 0, s[0] / 2] : [(r() - 0.5) * s[0] * 0.7, (r() - 0.5) * s[1] * 0.4, (r() - 0.5) * s[2] * 0.7, Math.max(s[0], s[2]) * (0.25 + r() * 0.15)], i * 4);
    geo.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 4)); geo.instanceCount = n;
    u.uAsp = U(glow ? 1 : Math.min(1, (s[1] / Math.max(s[0], s[2])) * 1.6 + 0.15)); u.uAmb = G.uAmb; u.uSunC = G.uSunC; u.uMist = G.uMist;
    mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 aI; uniform float uAsp, uTime; varying vec2 vUv; varying vec3 vW; varying float vS;
        void main(){ vUv = position.xy; vS = aI.x * .13 + aI.z * .07; vec3 c = (modelMatrix * vec4(aI.xyz, 1.)).xyz; c.x += sin(uTime * .1 + vS * 9.) * aI.w * .1;
          vec3 rt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = ${glow ? 'vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])' : 'vec3(0, 1, 0)'};
          vW = c + rt * position.x * aI.w + up * position.y * aI.w * uAsp; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      fragmentShader: COMMON + FOG + `uniform vec3 uCol, uAmb, uSunC, uMist; uniform float uI, uTime; uniform sampler2D tNoise; varying vec2 vUv; varying vec3 vW; varying float vS;
        void main(){ float r = length(vUv); float m = 1. - smoothstep(.1, 1., r);
          ${glow ? 'gl_FragColor = vec4(uCol * m * m * m * uI * .5, 1.);' : `float n = texture2D(tNoise, vUv * .35 + vS + vec2(uTime * .01, 0.)).r * .65 + texture2D(tNoise, vUv * .9 - vS - uTime * .013).g * .35;
          float near = smoothstep(1., 6., length(cameraPosition - vW));
          vec3 c = uCol * (uAmb * 1.2 + uSunC * .12 + uFogC * .5) * uMist.y;
          gl_FragColor = vec4(applyFog(c, vW), sat(m * smoothstep(.25, .75, n) * .35 * uI * uMist.x) * near);`} }` });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 4; obj.add(m);
  }
  mat.userData.reactive = !!d.reactive;
  (d.parent || home).add(obj);
  const H = { object: obj, type,
    get intensity() { return u.uI.value; }, set intensity(v) { u.uI.value = v; },
    set(o = {}) { Object.assign(d, o); if (o.intensity !== undefined || o.density !== undefined) u.uI.value = o.intensity ?? o.density; if (o.color) color.copy(col(o.color)); if (o.pos) obj.position.fromArray(o.pos);
      if (beam && (o.to || o.target || o.dir || o.pos)) { aim(); obj.children[0].scale.y = len; } if (o.visible !== undefined) obj.visible = o.visible; return H; },
    remove() { obj.removeFromParent(); geo.dispose(); mat.dispose(); R._drop?.(H); } };
  return H;
}
