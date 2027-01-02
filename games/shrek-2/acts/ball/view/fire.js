// Living fire for hearths, ovens and braziers: layered tongues that turn to the camera, and glowing beds of coals.
import { THREE } from './base.js';

const RAMP = /* glsl */`
vec3 fireRamp(float t){
  t = clamp(t, 0., 1.);
  return mix(mix(vec3(.6, .05, .0), vec3(1., .26, .02), smoothstep(0., .45, t)), mix(vec3(1., .5, .08), vec3(1., .78, .35), smoothstep(.75, 1., t)), smoothstep(.4, .8, t));
}`;

// list: [[x, y, z, width, height], ...]. One draw call. userData.k scales brightness and height.
export function flames(R, list, o = {}) {
  const n = list.length, pos = new Float32Array(n * 12), cor = new Float32Array(n * 8), sz = new Float32Array(n * 12), idx = [];
  list.forEach(([x, y, z, w, h], i) => {
    for (let j = 0; j < 4; j++) { pos.set([x, y, z], (i * 4 + j) * 3); cor.set([j & 1 ? 1 : -1, j >> 1], (i * 4 + j) * 2); sz.set([w, h, (i * 0.618) % 1], (i * 4 + j) * 3); }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('cor', new THREE.BufferAttribute(cor, 2)); g.setAttribute('sz', new THREE.BufferAttribute(sz, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...R.fx.uniforms, uK: { value: o.k ?? 1 }, uGrow: { value: 1 }, uSpeed: { value: o.speed ?? 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 cor; attribute vec3 sz; uniform float uGrow; varying vec3 vU; varying vec4 vW;
      void main(){ vU = vec3(cor, sz.z); vec4 w = modelMatrix * vec4(position, 1.);
        vec3 toC = cameraPosition - w.xyz; vec3 rt = normalize(vec3(toC.z, 0., -toC.x) + vec3(1e-4, 0., 0.));
        w.xyz += rt * cor.x * sz.x * .5 + vec3(0., cor.y * sz.y * uGrow, 0.);
        vec4 mv = viewMatrix * w; vW = vec4(w.xyz, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${R.fx.glsl} uniform float uK, uSpeed; varying vec3 vU; varying vec4 vW; ${RAMP}
      void main(){
        float t = s2Time * uSpeed + vU.z * 17., y = vU.y;
        vec2 p = vec2(vU.x * .22 + vU.z * 3.1, y * .35);
        float n1 = texture2D(s2Noise, p + vec2(0., -t * .32)).r, n2 = texture2D(s2Noise, p * 2.3 + vec2(.3, -t * .7)).g, n3 = texture2D(s2Noise, p * 5. + vec2(.7, -t * 1.3)).b;
        float x = vU.x + (n1 - .5) * 1.3 * y + (n2 - .5) * .5 * y;
        float body = 1. - abs(x) / max(1. - y * .85, .05);
        float f = body * 1.1 - y * .9 + (n1 - .5) * 1.2 + (n2 - .5) * .9 + (n3 - .5) * .4;
        f *= smoothstep(0., .12, y) * (1. - smoothstep(.75, 1., y)) * (1. - smoothstep(.8, 1., abs(vU.x)));
        float a = smoothstep(.05, .6, f) * s2Soft(vW.w, .4) * (1. - s2FogAt(vW.xyz).a);
        gl_FragColor = vec4(fireRamp(f * .8) * a * uK * .8, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.userData.gfx = true; mesh.userData.own = true; R.fx.layer(mesh);
  mesh.userData.set = (k, grow = 1) => { m.uniforms.uK.value = k; m.uniforms.uGrow.value = grow; mesh.visible = k > 0.01; };
  return mesh;
}

// Replaces a baked lamp material with breathing heat: vertex colour gives the temperature, noise breaks it into coals and draughts.
export function embers(R, gain = 2, o = {}) {
  const u = { value: new THREE.Vector4(gain, o.scale ?? 0.5, o.speed ?? 1, o.contrast ?? 1) }, tint = { value: new THREE.Color(1, 1, 1) };
  const m = new THREE.ShaderMaterial({
    uniforms: { ...R.uniforms, uL: u, uT: tint }, vertexColors: true, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vC; varying vec3 vW; void main(){ vC = color.rgb; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${R.glsl.uniforms}${R.glsl.common} uniform vec4 uL; uniform vec3 uT; varying vec3 vC; varying vec3 vW; ${RAMP}
      void main(){
        float t = s2Time * uL.z; vec2 p = vec2(vW.x + vW.z * .7, vW.y + vW.z * .3) * uL.y;
        float a = texture2D(s2Noise, p * .5 + vec2(0., -t * .08)).r, b = texture2D(s2Noise, p * 1.7 + vec2(a * .3, -t * .25)).g, c = texture2D(s2Noise, p * 4.).b;
        float heat = clamp(vC.r * .55 + vC.g * 1.1, 0., 1.2);
        float f = heat * mix(1., .35 + 1.3 * (a * .5 + b * .35 + c * .15), uL.w) * (.9 + .1 * sin(t * 3. + a * 9.));
        gl_FragColor = vec4(fireRamp(f) * uT * (f * uL.x * 1.1 * s2Misc.y) + vec3(.02, .008, .004), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  m.userData = { gfx: true, u: u.value, tint: tint.value, base: gain, reactive: 0.3 };
  return m;
}

// Lights every fire, and swaps in every bed of coals, that a builder noted (fort.fire). Returns the air sprites for them.
export function kindle(S, o = {}) {
  const { R, M } = S, list = S.x.fires || [], air = [];
  const old = S.lamps.coals;
  if (old) { const m = embers(R, o.coals ?? 1.6, { scale: 1.6, contrast: 1.3 }); M.root.traverse(n => { if (n.material === old) n.material = m; }); S.lamps.coals = m; old.dispose(); }
  const F = [];
  for (const [x, y, z, w, h] of list) {
    F.push([x, y, z, w, h]);
    if (S.level > 1 && w > 1) for (const s of [-1, 1]) F.push([x + s * w * 0.22, y, z + s * w * 0.15, w * 0.7, h * 0.7]);
    air.push({ pos: [x, y + h * 0.4, z], color: '#ff8030', size: h * 2.2, k: o.halo ?? 0.35 });
    if (w > 1) air.push({ kind: 'ember', pos: [x, y + h * 0.5, z], color: '#ff9040', size: 0.03 * h + 0.02, k: 3, n: 6, rise: h * 2.5, spread: w * 0.5, speed: 0.5 });
  }
  if (F.length) S.add(flames(R, F, { k: o.k ?? 1.3, speed: 1.2 }));
  for (const [x, y, z, c, i, r] of S.x.lights || []) S.light([x, y, z], c, i * (o.light ?? 1), r, { flicker: 0.3, priority: 1.2 + i / 100, haze: o.haze ?? 0.5 });
  return air;
}
