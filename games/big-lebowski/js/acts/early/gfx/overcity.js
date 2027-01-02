// Los Angeles at night from a few hundred feet up. The flier stays near the origin and the grid slides beneath.
// g.vars.fly = { d: metres flown, alt: height over the streets, x: sideways drift, glow: 0..1, wind: 0..2 }
import * as THREE from '../../../gfx/three.js';
import { G } from '../../../gfx/materials.js';
import { Scenery, K, sceneryMaterial, sparkMaterial } from '../../../gfx/scenery.js';
import { actorLight } from '../../../cast/actor.js';
import { rng } from './util.js';

const SQUEEZE = `vec4 squeeze(vec4 mv){ vec4 p = projectionMatrix * mv; float d = -mv.z; if (d > 900.0) { float e = 900.0 + 500.0 * (1.0 - exp(-(d - 900.0) / 1500.0)); vec4 q = projectionMatrix * vec4(0.0, 0.0, -e, 1.0); p.z = q.z / q.w * p.w; } return p; }`;

const CITY = `uniform vec2 uOff; uniform float uTime, uGlow; uniform vec3 uHaze; uniform sampler2D uNoise; varying vec3 vW;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 lampc(float r){ return r < 0.35 ? vec3(1.0, 0.6, 0.25) : r < 0.55 ? vec3(1.0, 0.85, 0.6) : r < 0.8 ? vec3(0.65, 0.85, 1.0) : r < 0.93 ? vec3(0.4, 0.6, 1.0) : r < 0.97 ? vec3(0.4, 1.0, 0.7) : vec3(1.0, 0.35, 0.5); }
// One row of lamps along a street. a: across, b: along, in metres.
vec3 row(float a, float b, float gap, float id, vec2 fw, vec3 col, float k){
  float cell = floor(b / gap); float r = h21(vec2(cell, id));
  vec2 q = vec2(a, (fract(b / gap) - 0.5) * gap);
  vec2 rad = max(vec2(0.7), fw * 0.75);
  vec2 e = q / rad; float core = exp(-dot(e, e) * 1.5);
  float keep = clamp(1.6 / (rad.x * rad.y), 0.0, 1.0);
  float tw = 0.8 + 0.2 * sin(uTime * (1.5 + r * 3.0) + r * 90.0);
  vec3 near = col * core * tw * k * (0.3 + 0.7 * keep) * (0.5 + 0.8 * r) * step(0.12, r);
  // far off the row melts into a thread of light
  float far = smoothstep(gap * 0.25, gap * 0.9, fw.y);
  float w = max(1.2, fw.x); float thread = exp(-a * a / (w * w)) * (1.2 / w) * 3.0 / gap;
  return mix(near, col * thread * k * 0.8, far);
}
// Headlights and tail lights crawling along a road.
vec3 flow(float a, float b, float id, vec2 fw, float dens){
  float side = a < 0.0 ? -1.0 : 1.0; float lane = floor(abs(a) / 3.2);
  float r0 = h21(vec2(id, lane * side)); float gap = 14.0 + r0 * 16.0;
  float bb = b + side * uTime * (9.0 + r0 * 6.0) + r0 * 100.0; float cell = floor(bb / gap); float r = h21(vec2(cell, id + lane));
  vec2 q = vec2((fract(abs(a) / 3.2) - 0.5) * 3.2, (fract(bb / gap) - 0.5) * gap);
  vec2 rad = max(vec2(0.7, 1.2), fw * 0.8); vec2 e = q / rad;
  vec3 col = side < 0.0 ? vec3(1.0, 0.92, 0.75) : vec3(1.0, 0.12, 0.06);
  float far = smoothstep(gap * 0.2, gap * 0.8, fw.y);
  return col * mix(exp(-dot(e, e) * 1.5) * step(r, dens) * 3.0 * clamp(2.0 / (rad.x * rad.y), 0.15, 1.0), 0.12 * dens, far);
}
void main(){
  vec2 p = vW.xz + uOff; vec2 fw = max(fwidth(p), vec2(0.05));
  float dist = length(vW - cameraPosition);
  vec2 blk = vec2(120.0, 200.0);
  vec2 g = p / blk; vec2 id = floor(g + 0.5); vec2 d = (g - id) * blk;   // offset from the nearest crossing lines
  vec2 bid = floor(g); vec2 f = fract(g) * blk;
  float majX = 1.0 - step(0.5, mod(id.x, 5.0)), majZ = 1.0 - step(0.5, mod(id.y, 3.0));
  float n = texture2D(uNoise, p * 0.0006).r, n2 = texture2D(uNoise, p * 0.004).g;
  float dens = 0.45 + 0.9 * n;
  float park = step(0.93, h21(bid + 3.0));
  // ground: roofs and yards barely lit
  vec2 lot = floor(p / vec2(15.0, 20.0)); float lr = h21(lot);
  float lod = smoothstep(5.0, 20.0, max(fw.x, fw.y));
  vec3 c = vec3(0.003, 0.005, 0.012) * mix(0.4 + lr, 1.0, lod);
  vec2 st = 1.0 - smoothstep(vec2(6.0), vec2(6.0) + fw, abs(d));
  c += vec3(0.006, 0.006, 0.01) * max(st.x, st.y);
  // pools of sodium under the lamps
  vec3 L = vec3(0.0);
  vec3 sod = vec3(1.0, 0.6, 0.25), wht = vec3(0.85, 0.9, 1.0);
  L += vec3(1.0, 0.5, 0.18) * (exp(-d.x * d.x / 80.0) * (0.008 + 0.02 * majX) + exp(-d.y * d.y / 80.0) * (0.008 + 0.02 * majZ));
  L += row(d.x - 6.0, p.y, 26.0, id.x, fw, sod, 3.0) + row(d.x + 6.0, p.y + 13.0, 26.0, id.x + 50.0, fw, sod, 2.5);
  L += row(d.y - 6.0, p.x, 30.0, id.y + 90.0, fw.yx, mix(sod, wht, 0.5), 2.5);
  if (majX > 0.5) { L += row(d.x - 12.0, p.y, 14.0, id.x + 7.0, fw, wht, 3.0) + row(d.x + 12.0, p.y + 7.0, 14.0, id.x + 9.0, fw, wht, 3.0); if (abs(d.x) < 6.4) L += flow(d.x, p.y, id.x, fw, 0.45); }
  if (majZ > 0.5) { L += row(d.y + 11.0, p.x, 14.0, id.y + 5.0, fw.yx, wht, 3.0); if (abs(d.y) < 6.4) L += flow(d.y, p.x, id.y + 40.0, fw.yx, 0.5); }
  // windows, porches and the odd swimming pool
  vec2 cs = vec2(9.0, 11.0); vec2 ci = floor(p / cs); float r = h21(ci + 17.0);
  vec2 o = (fract(p / cs) - 0.5 - (vec2(h21(ci + 1.0), h21(ci + 2.0)) - 0.5) * 0.5) * cs;
  vec2 rad = max(vec2(0.6), fw * 0.7); vec2 e = o / rad;
  float inside = step(14.0, min(abs(d.x), abs(d.y)));
  float on = step(r, 0.22 * dens) * inside * (1.0 - park);
  float tw = 0.7 + 0.3 * sin(uTime * (1.0 + r * 5.0) + r * 300.0);
  vec3 dots = lampc(fract(r * 37.0)) * exp(-dot(e, e) * 1.5) * on * tw * 3.0 * clamp(1.2 / (rad.x * rad.y), 0.2, 1.0);
  vec3 avg = vec3(0.9, 0.75, 0.6) * 0.025 * dens * (0.4 + 1.2 * n2) * (1.0 - park * 0.8);
  L += mix(dots, avg, smoothstep(3.0, 9.0, max(fw.x, fw.y)));
  float pool = step(0.985, lr) * inside * (1.0 - lod);
  vec2 pf = abs(fract(p / vec2(15.0, 20.0)) - 0.5) * vec2(15.0, 20.0);
  L += vec3(0.1, 0.7, 1.0) * pool * (1.0 - smoothstep(2.0, 2.6, pf.x)) * (1.0 - smoothstep(4.0, 4.6, pf.y)) * 0.8;
  // a freeway sweeping across the grid
  float fx = p.x - 420.0 - 260.0 * sin(p.y * 0.0011) - p.y * 0.25;
  if (abs(fx) < 40.0) {
    c = mix(c, vec3(0.02, 0.018, 0.02), 1.0 - smoothstep(16.0, 18.0, abs(fx)));
    L = mix(L, vec3(0.0), 1.0 - smoothstep(16.0, 18.0, abs(fx)));
    if (abs(fx) < 16.0) L += flow(fx, p.y, 77.0, fw, 0.8) * 1.3;
    L += row(fx, p.y, 30.0, 3.0, fw, sod, 4.0) + vec3(1.0, 0.5, 0.2) * exp(-fx * fx / 300.0) * 0.04;
  }
  vec3 o3 = c + L * uGlow;
  float fog = 1.0 - exp(-dist / 2600.0);
  o3 = mix(o3, uHaze + vec3(0.03, 0.02, 0.015) * uGlow, fog * 0.9);
  gl_FragColor = vec4(o3, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export default function (S, g) {
  const V = S.v, low = V.q.mat <= 1, R = rng(91);
  const root = new THREE.Group(), far = new THREE.Group(), near = new THREE.Group();
  const haze = new THREE.Color(0.02, 0.035, 0.1);
  let mat, smat, smat2, city, motes, t = 0;
  const F = () => g.vars.fly || { d: 0, alt: 110, glow: 1 };
  const SEG = 800;
  const flow = { at: [0, 0, 0], within: [-1600, -1e4, -2000, 1600, 1e4, 1200], still: [0, 0, 0, 0, 0, 0] };

  return {
    async load() {
      if (V.land) V.land.mesh.visible = false;
      V.scene.fog.density = 0;
      if (V.post) { V.post.u.uVol.value = 0; V.post.u.uBloom.value = 0.22; }
      actorLight.uFill.value.setRGB(0.16, 0.17, 0.24); actorLight.uRim.value.setRGB(0.25, 0.3, 0.5);
      // the carpet of lights, on rings that grow with distance
      const pos = [], idx = [], rings = 24, seg = 48;
      for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) { const r = i === 0 ? 0 : 20 * 1.3 ** i, a = j / seg * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
      for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
      city = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false,
        uniforms: { uOff: { value: new THREE.Vector2() }, uTime: G.uTime, uGlow: { value: 1 }, uHaze: { value: haze }, uNoise: G.uNoise },
        vertexShader: SQUEEZE + 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = squeeze(viewMatrix * w); }', fragmentShader: CITY }));
      city.frustumCulled = false; root.add(city, far, near);

      const light = { sun: V.sunDir.clone(), sunC: new THREE.Color(0.03, 0.04, 0.08), amb: new THREE.Color(0.012, 0.016, 0.035), haze, zen: new THREE.Color(0.02, 0.03, 0.1), night: 1, fogD: 2600 };
      mat = await sceneryMaterial(light, { glow: 1.2, lit: 0.3 }); smat = sparkMaterial(light, (V.H || 720) * 1.2); smat2 = sparkMaterial(light, (V.H || 720) * 1.2);
      // downtown and the hills, fixed on the horizon
      const H = new Scenery(5);
      H.skyline(-700, 0, -2600, low ? 12 : 22, 260, 300); H.skyline(1100, 0, -2400, 7, 120, 140);
      H.hills(0, 0, 0, 3400, 4800, 380, '#3a3a48', a => 0.25 + 0.75 * Math.max(0, -Math.sin(a)), 96, 5, 4);
      const hm = H.mesh(mat); hm.frustumCulled = false; far.add(hm); const hs = H.sparks(smat); if (hs) far.add(hs);
      // mid-rise blocks and glitter sliding past
      const N = new Scenery(8);
      for (let i = 0; i < (low ? 5 : 10); i++) {
        const side = i % 2 ? 1 : -1, bx = side * (5 + Math.floor(N.rnd(0, 4))) * 120, bz = Math.floor(N.rnd(0, 4)) * 200;
        const x = bx + 60, z = bz + N.rnd(50, 150), w = N.rnd(24, 36), h = N.rnd(30, 70);
        N.box(x, 0, z, w, h, w, '#3a4050', K.TOWER, '#101420');
        N.spark(x, h + 2, z, '#ff2010', 5, 1.2);
      }
      for (let i = 0; i < (low ? 300 : 800); i++) {
        const onX = R() < 0.5, k = Math.floor(R() * 14 - 7), u = R() * SEG;
        const x = onX ? k * 120 + (R() - 0.5) * 16 : (R() - 0.5) * 1600, z = onX ? u : Math.floor(R() * 4) * 200 + (R() - 0.5) * 14;
        N.spark(x, 6, z, ['#ffa040', '#ffc070', '#fff0d0', '#a0c0ff', '#c0e0ff'][(R() * 5) | 0], 3 + R() * 3, 0.4 + R() * 0.6);
      }
      const proto = new THREE.Group(); const nm = N.mesh(mat); nm.frustumCulled = false; proto.add(nm, N.sparks(smat2));
      for (let i = 0; i < 3; i++) near.add(i ? proto.clone() : proto);
      for (const o of [city, near]) o.traverse(c => { c.userData.velocity = false; if (c.isPoints) c.userData.reactive = false; });
      V.flow = flow;

      // motes of air rushing past
      const n = low ? 120 : 300, mp = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) mp[i] = R();
      const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
      motes = new THREE.Points(mg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uD: { value: 0 }, uK: { value: 1 }, uS: { value: (V.H || 720) * 0.12 } },
        vertexShader: `uniform float uD, uS; varying float vA; void main(){ vec3 B = vec3(70.0, 36.0, 120.0); vec3 p = position * B; p.z += uD; p = mod(p - cameraPosition + B * 0.5, B) - B * 0.5 + cameraPosition;
          vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z; vA = smoothstep(60.0, 30.0, d) * smoothstep(2.0, 8.0, d); gl_PointSize = clamp(uS / max(d, 1.0), 1.0, 6.0); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: 'uniform float uK; varying float vA; void main(){ float a = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(vec3(0.8, 0.85, 1.0) * a * vA * uK, 1.0); }' }));
      motes.frustumCulled = false; S.add(motes); S.add(root);
      this.update(0);
    },
    update(dt) {
      t += dt; const f = F(), d = f.d || 0, alt = f.alt ?? 110, glow = f.glow ?? 1;
      root.position.y = -alt; flow.at[1] = -alt; flow.at[2] = d; { const b = g.me, s = flow.still; s[0] = b.x - 25; s[1] = b.y - 15; s[2] = b.z - 60; s[3] = b.x + 25; s[4] = b.y + 25; s[5] = b.z + 25; }
      city.material.uniforms.uOff.value.set(180, -d); city.material.uniforms.uGlow.value = glow;
      smat.uniforms.uK.value = smat2.uniforms.uK.value = glow; mat.uniforms.uGlow.value = 1.2 * glow;
      near.children.forEach((o, i) => { o.position.z = ((d + i * SEG) % (SEG * 3)) - SEG * 2.4; });
      motes.material.uniforms.uD.value = d; motes.material.uniforms.uK.value = (f.wind ?? 0.6) * 0.5;
      V.focus.set(g.me.x, g.me.y, g.me.z);
    },
    after() { V.focus.set(g.me.x, g.me.y, g.me.z); city.position.set(V.cam.position.x, 0, V.cam.position.z); },
    dispose() {
      if (V.flow === flow) V.flow = null;
      root.traverse(o => o.geometry?.dispose()); motes?.geometry.dispose(); motes?.material.dispose(); city?.material.dispose();
      mat?.dispose(); smat?.dispose(); smat2?.dispose(); root.removeFromParent();
    },
  };
}
