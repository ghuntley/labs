// The three worlds, drawn with their own sunlight, atmosphere and, for Druidia, the air shield.
import * as THREE from '../gfx/three.js';
import { tex } from '../app/assets.js';
import { SU, tier } from './surf.js';
import { F, ON, bank } from './feel.js';
import { models } from './index.js';

const R0 = 1000;
const VS = `varying vec3 vO, vN, vW; varying vec2 vUv;
void main(){ vO = normalize(position); vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const COMMON = `uniform vec3 uSun, uSunC, uAtm, uAtm2; uniform vec4 uK; uniform float sTime; varying vec3 vO, vN, vW; varying vec2 vUv;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

const WORLDS = {
  druidia: { atm: [0.25, 0.5, 1.0], atm2: [1.0, 0.5, 0.25], thick: 0.06, k: 1.0, kind: 0, bump: 1, spin: 2.2 },
  vega: { atm: [0.75, 0.6, 0.5], atm2: [0.9, 0.45, 0.3], thick: 0.025, k: 0.45, kind: 1, bump: 1.6, spin: 1 },
  spaceballWorld: { atm: [0.45, 0.5, 0.65], atm2: [0.6, 0.45, 0.5], thick: 0.03, k: 0.4, kind: 2, bump: 0.6, spin: 0.5 },
};

// uK: x air, y cloud offset, z lights, w detail
function ground(W, map, mask, u) {
  return new THREE.ShaderMaterial({
    uniforms: { ...u, tC: { value: map }, tM: { value: mask } }, vertexShader: VS,
    defines: { KIND: W.kind, DETAIL: tier().detail ? 1 : 0 },
    fragmentShader: `${COMMON} uniform sampler2D tC, tM;
    void main(){
      vec3 N = normalize(vN), V = normalize(cameraPosition - vW), L = uSun;
      vec3 c = texture2D(tC, vUv).rgb, m = texture2D(tM, vUv).rgb;
      vec2 px = vec2(1. / 2048., 1. / 1024.) * 1.5;
      float hx = texture2D(tM, vUv + vec2(px.x, 0.)).r - m.r, hy = texture2D(tM, vUv + vec2(0., px.y)).r - m.r;
      vec3 T = normalize(cross(vec3(0., 1., 0.), N) + 1e-5), B = cross(N, T);
      vec3 Nb = normalize(N - (T * hx + B * hy) * ${W.bump.toFixed(1)} * 6.);
      float det = .5;
      #if DETAIL
      det = n3(vO * 180.) * .6 + n3(vO * 520.) * .4;
      #endif
      float ndl = dot(N, L), day = smoothstep(-.12, .25, ndl), lam = max(dot(Nb, L), 0.);
      vec3 col;
      #if KIND == 0
        c *= mix(.8 + .4 * det, 1., m.b);
        float air = uK.x;
        // drained of air the land browns and the seas dull
        vec3 dry = vec3(dot(c, vec3(.3, .5, .2))) * vec3(1.3, 1., .7) * 1.6;
        c = mix(dry, c, .1 + .9 * air);
        vec2 cu = vUv + vec2(uK.y, 0.);
        float cl = texture2D(tM, cu).g * air, sh = texture2D(tM, cu + vec2(.004, .003)).g * air;
        col = c * (lam * 1.15 + .02) * (1. - sh * .45);
        vec3 H = normalize(L + V); col += vec3(1., .9, .75) * pow(max(dot(N, H), 0.), 60.) * .5 * m.b * air;
        col = mix(col, vec3(1.) * (max(ndl, 0.) * 1.1 + .03), min(cl * 1.25, .95));
        // a few lights on the night side
        float city = step(.93, n3(vO * 260.)) * (1. - m.b) * step(.05, m.r) * step(m.r, .3);
        col += vec3(1., .7, .35) * city * (1. - day) * .5 * (1. - cl);
      #elif KIND == 1
        c *= .8 + .4 * det;
        float cl = texture2D(tM, vUv + vec2(uK.y, 0.)).g;
        col = c * (lam * 1.2 + .02); col = mix(col, vec3(.9, .8, .7) * max(ndl, 0.), cl * .5);
      #else
        c *= .75 + .5 * det;
        col = c * (lam * 1.3 + .03);
        vec3 lc = mix(vec3(1., .75, .45), vec3(.5, .8, 1.), step(.6, n3(vO * 20.)));
        float sp = smoothstep(.55, .8, n3(vO * 700.)); col += lc * m.g * (.3 + sp * 1.4) * (.4 + 1.3 * (1. - day)) * uK.z;
      #endif
      col *= uSunC;
      float fr = pow(1. - max(dot(N, V), 0.), 2.5);
      vec3 sky = mix(uAtm2, uAtm, smoothstep(-.05, .35, ndl));
      col = mix(col, sky * (max(ndl, 0.) * .9 + .05) * uSunC, clamp((fr * .9 + .12) * uK.w * uK.x, 0., 1.) * day + fr * .1 * uK.x * uK.w);
      gl_FragColor = vec4(col, 1.);
    }`,
  });
}

// Glow around the limb, drawn on the inside of a larger sphere.
function halo(W, u, thick, k) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...u, uH: { value: new THREE.Vector4(1 / (1 + thick), k, 0, 0) } }, vertexShader: VS, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    fragmentShader: `${COMMON} uniform vec4 uH; uniform vec3 uC; uniform float uR;
    void main(){
      vec3 V = normalize(vW - cameraPosition), oc = uC - cameraPosition; float t = dot(oc, V); vec3 q = cameraPosition + V * t - uC; float d = length(q) / uR;
      float x = clamp((d - 1.) / (1. / uH.x - 1.), 0., 1.);
      float g = pow(1. - x, 2.2) * step(.98, d);
      float l = dot(normalize(q), uSun);
      vec3 c = mix(uAtm2, uAtm, smoothstep(-.1, .4, l));
      gl_FragColor = vec4(c * g * smoothstep(-.35, .4, l) * uH.y * uK.x * uSunC, 1.);
    }`,
  });
  return m;
}

// Druidia's air shield: a deep blue shell with a square hatch.
function shield(u, dir) {
  const D = new THREE.Vector3(...dir).normalize(), T = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), D).normalize(), B = new THREE.Vector3().crossVectors(D, T);
  return new THREE.ShaderMaterial({
    uniforms: { ...u, uS: { value: new THREE.Vector4(1, 0, 0, 0) }, uD: { value: D }, uT: { value: T }, uB: { value: B } }, vertexShader: VS,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    fragmentShader: `${COMMON} uniform vec4 uS; uniform vec3 uD, uT, uB;
    void main(){
      vec3 N = normalize(vN), V = normalize(cameraPosition - vW), o = normalize(vO);
      float f = 1. - max(dot(N, V), 0.);
      float l = .7 + .3 * smoothstep(-.5, .6, dot(N, uSun));
      // hatch coordinates on the tangent plane
      float facing = dot(o, uD); vec2 q = vec2(dot(o, uT), dot(o, uB)) / max(facing, .1);
      float hs = .16, sq = max(abs(q.x), abs(q.y));
      float near = step(.5, facing);
      float frame = near * (1. - smoothstep(.004, .009, abs(sq - hs)));
      float inside = near * step(sq, hs);
      // the hatch slides aside
      float leaf = inside * step(q.x, hs - uS.y * hs * 2.);
      float hole = inside * (1. - leaf);
      float edge = near * inside * (1. - smoothstep(.0, .012, abs(q.x - (hs - uS.y * hs * 2.)))) * step(.01, uS.y);
      float rim = pow(f, 2.6) * 1.5 + smoothstep(.55, .95, f) * 1.6;
      float grid = 0.;
      vec2 g = abs(fract(vec2(atan(o.z, o.x) * 6., asin(o.y) * 6.)) - .5); grid = smoothstep(.47, .5, max(g.x, g.y)) * .08 * f;
      float shimmer = .92 + .08 * sin(o.y * 40. + sTime * 1.5 + n3(o * 6.) * 6.);
      vec3 blue = vec3(.04, .22, 1.8);
      vec3 c = (blue * (rim + .05 + grid) + vec3(.5, .8, 1.4) * pow(f, 14.) * 1.5) * l * shimmer;
      c += vec3(.2, .5, 1.5) * leaf * (.06 + uS.y * .5);
      float a = clamp(rim * .4 + .03, 0., .9);
      c *= 1. - hole; a *= 1. - hole;
      // dark gasket around the hatch
      c = mix(c, vec3(.02, .03, .05), frame * .85); a = max(a, frame * .85);
      c += vec3(.6, 1., 2.) * edge * 1.5;
      gl_FragColor = vec4(c * uS.x, a * uS.x);
    }`,
  });
}

// Domes of Spaceball City scattered over the globe.
function domes(u) {
  const n = tier().detail ? 4000 : 1200;
  const prof = [[0, -0.2], [0.8, -0.2], [1, 0.3], [0.95, 0.7], [0.6, 1.05], [0.25, 1.15], [0.12, 1.5], [0, 1.7]].map(p => new THREE.Vector2(...p));
  const g = new THREE.LatheGeometry(prof, tier().detail ? 10 : 6);
  const m = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `varying vec3 vN, vL; varying float vS; void main(){ vL = position; mat4 M = modelMatrix * instanceMatrix; vN = normalize(mat3(M) * normal); vS = fract(instanceMatrix[3].x * .37); gl_Position = projectionMatrix * viewMatrix * M * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 uSun, uSunC; uniform vec4 uK; varying vec3 vN, vL; varying float vS;
    void main(){ vec3 N = normalize(vN); float l = max(dot(N, uSun), 0.);
      vec3 c = vec3(.26, .28, .32) * (.8 + .4 * vS) * (l * 1.2 + .06) * uSunC;
      float band = step(abs(vL.y - .45), .07) * step(.3, fract(atan(vL.z, vL.x) * 3.));
      c += mix(vec3(.5, .75, 1.2), vec3(1.2, .85, .5), step(.75, vS)) * band * uK.z * .8;
      gl_FragColor = vec4(c, 1.); }`,
  });
  const im = new THREE.InstancedMesh(g, m, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let seed = 5; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const hubs = Array.from({ length: 40 }, () => new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.8, r() - 0.5).normalize());
  hubs[0].set(0, 0.55, 0.83).normalize(); hubs[1].set(0.3, 0.6, 0.74).normalize();
  for (let i = 0; i < n; i++) {
    const h = hubs[i < n * 0.3 ? i % 2 : i % hubs.length];
    const sp = i < n * 0.3 ? 0.36 : 0.4, g1 = () => (r() + r() - 1) * sp;
    p.set(h.x + g1(), h.y + g1(), h.z + g1()).normalize();
    const k = i % 80 === 0 ? 14 : 3 + r() ** 3 * 7;
    q.setFromUnitVectors(up, p); im.setMatrixAt(i, M.compose(p.clone().multiplyScalar(R0 - 1), q, s.setScalar(k)));
  }
  im.frustumCulled = false; return im;
}

export const loadWorld = id => Promise.all([tex(`fleet/${id}.webp`, { clampV: true }), tex(`fleet/${id}_m.webp`, { srgb: false, clampV: true })]);

export async function planet(id, V, p) {
  const W = WORLDS[id], [map, mask] = await loadWorld(id);
  const u = { sTime: SU.sTime, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1.9, 1.85, 1.8) }, uAtm: { value: new THREE.Color(...W.atm) }, uAtm2: { value: new THREE.Color(...W.atm2) },
    uK: { value: new THREE.Vector4(1, 0, 1, W.k) }, uC: { value: new THREE.Vector3() }, uR: { value: R0 } };
  const seg_ = tier().detail ? 128 : 64;
  const root = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group(); root.add(tilt); tilt.add(body);
  tilt.rotation.z = id === 'druidia' ? 0.25 : 0.1; body.rotation.y = W.spin;
  const trash = [];
  const add = (parent, g, m, order = 0) => { const me = new THREE.Mesh(g, m); me.renderOrder = order; parent.add(me); trash.push(g, m); return me; };
  add(body, new THREE.SphereGeometry(R0, seg_, seg_ / 2), ground(W, map, mask, u));
  const glowH = add(root, new THREE.SphereGeometry(R0 * (1 + W.thick), 64, 32), halo(W, u, W.thick, 1.4 * W.k + 0.2), 3);
  let sh = null, shHalo = null, dm = null;
  if (id === 'druidia') {
    const k = models.druidia.shieldR;
    sh = add(root, new THREE.SphereGeometry(R0 * k, seg_, seg_ / 2), shield(u, models.druidia.marks.hatch), 5);
    const u2 = { ...u, uAtm: { value: new THREE.Color(0.05, 0.25, 1.5) }, uAtm2: { value: new THREE.Color(0.05, 0.2, 1.2) }, uK: { value: new THREE.Vector4(1, 0, 0, 0) }, uR: { value: R0 * k } };
    shHalo = add(root, new THREE.SphereGeometry(R0 * k * 1.07, 64, 32), halo(W, u2, 0.07, 1.6), 4);
  }
  if (id === 'spaceballWorld' && tier().maps) { dm = domes(u); body.add(dm); trash.push(dm.geometry, dm.material, dm); }
  const S = bank({ shield: 1.5, open: 2, air: 2, lights: 0.5 });
  const ws = new THREE.Vector3(), toCam = new THREE.Vector3();
  return {
    root,
    update(dt, p, V) {
      S.step({ shield: 1, air: 1, lights: 1, ...p.st }, dt);
      if (V?.R?.sunDir) {
        // keep most of the visible face lit, as a matte painting would be
        u.uSun.value.copy(V.R.sunDir);
        if (!p.o?.trueSun) { root.getWorldPosition(ws); toCam.subVectors(V.R.cam.position, ws).normalize(); const d = u.uSun.value.dot(toCam); if (d < 0.45) u.uSun.value.addScaledVector(toCam, (0.45 - d) * 1.3).normalize(); }
      }
      if (ON.idle) { body.rotation.y += dt * F.planetSpinRadS; u.uK.value.y = (u.uK.value.y + dt * (F.cloudSpinRadS - F.planetSpinRadS) / 6.283) % 1; }
      u.uK.value.x = id === 'druidia' ? S.air : 1; u.uK.value.z = S.lights;
      root.updateWorldMatrix(true, false); root.getWorldPosition(u.uC.value); root.getWorldScale(ws); u.uR.value = R0 * ws.x;
      if (sh) {
        sh.visible = shHalo.visible = S.shield > 0.01; sh.material.uniforms.uS.value.set(S.shield, S.open, 0, 0);
        shHalo.material.uniforms.uK.value.x = S.shield; glowH.material.uniforms.uH.value.y = 1.6 * (1 - S.shield * 0.8); shHalo.material.uniforms.uR.value = u.uR.value * models.druidia.shieldR;
      }
      if (dm && V?.R) dm.visible = V.R.cam.position.distanceTo(u.uC.value) < u.uR.value * 5;
    },
    dispose() { for (const t of trash) t.dispose(); },
  };
}
