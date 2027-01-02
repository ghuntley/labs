// Exercises the whole engine API on either backend. ?env=golden ?indoor ?vol ?dof ?fx ?debug=ao ?noprep ?pano ?mb
import { makeVolume } from '../runtime/core/irradiance.js';
import { hemisphereSH, makeSample } from '../runtime/core/lighting.js';
import { makePano, dirOf } from '../runtime/core/hdri.js';

export default async (engine, P, { THREE }) => {
  const S = engine.scene, I = engine.impl, gpu = engine.backend === 'gpu', T = gpu ? await import('../runtime/tsl.js') : null;
  const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; S.add(o); return o; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const env = { preset: P.get('env') || 'golden', bounds: [-8, 0, -8, 8, 5, 8], volumetric: { density: 0.02 }, indoor: P.has('indoor') };
  if (P.has('pano') || P.has('panotex')) {
    // red toward +x, green up, blue toward -z, so orientation mistakes show
    const p = makePano(128, 64), d = [0, 0, 0];
    for (let j = 0; j < 64; j++) for (let i = 0; i < 128; i++) { dirOf((i + 0.5) / 128, (j + 0.5) / 64, d); p.rgb.set([Math.max(0, d[0]) + 0.1, Math.max(0, d[1]) + 0.1, Math.max(0, -d[2]) + 0.1], (j * 128 + i) * 3); }
    if (P.has('pano')) env.sky = { data: p, rotation: 0.5 };
    else {
      const a = new Uint16Array(128 * 64 * 4); for (let j = 0; j < 64; j++) for (let i = 0; i < 128; i++) for (let c = 0; c < 4; c++) a[((63 - j) * 128 + i) * 4 + c] = THREE.DataUtils.toHalfFloat(c < 3 ? p.rgb[(j * 128 + i) * 3 + c] : 1);
      const t = new THREE.DataTexture(a, 128, 64, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; t.magFilter = t.minFilter = THREE.LinearFilter; env.sky = { texture: t };
    }
    env.gi = false; env.volumetric = false;
  }
  engine.setEnvironment(env);
  const floor = add(box(16, 0.2, 16), engine.material('standard', { color: [0.3, 0.3, 0.3], roughness: 0.15 }), 0, -0.1, 0);
  add(box(16, 5, 0.3), new THREE.MeshStandardMaterial({ color: 0x998877 }), 0, 2.5, -6);
  add(box(0.3, 5, 6), new THREE.MeshLambertMaterial({ color: 0x887766 }), -6, 2.5, -3);
  add(box(4, 0.3, 8), new THREE.MeshPhongMaterial({ color: 0x666666 }), -4, 5, -2);
  for (let i = 0; i < 5; i++) {
    add(new THREE.SphereGeometry(0.4, 32, 16), engine.material('standard', { color: [0.9, 0.6, 0.3], metalness: 1, roughness: 0.1 + i * 0.2 }), -2 + i, 0.4, 0);
    add(new THREE.SphereGeometry(0.4, 32, 16), engine.material('standard', { color: [0.6, 0.1, 0.1], roughness: 0.1 + i * 0.2, clearcoat: i === 0 ? 1 : 0, sheen: i === 1 ? 1 : 0, translucency: i === 2 ? 0.6 : 0 }), -2 + i, 0.4, 1.2);
  }
  const hooked = gpu
    ? I.lit({ color: [0.2, 0.5, 0.3] }, { key: 'chk', uniforms: { uK: 1 }, params: { k: 'uK' },
      vertex(v, k) { v.position = v.position.add(T.vec3(T.sin(v.position.y.mul(4).add(k.kitTime())).mul(0.05), 0, 0)); v.out.u = v.uv.x; },
      world(v) { v.position = v.position.add(0); },
      surface(s) { s.albedo = s.albedo.mul(T.step(0.5, T.fract(s.vary.u.mul(8))).mul(0.4).mul(hooked.userData.kit.uniforms.uK).add(0.6)); },
      direct(s, l, acc, k) { k.kitBRDF(s, l, acc); }, indirect(s, i, acc, k) { k.kitAmbient(s, i, acc); }, output(s, o) { o.color = o.color.mul(1); }, shadow: () => T.uv().x.greaterThanEqual(0) })
    : I.lit({ color: [0.2, 0.5, 0.3] }, { key: 'chk', uniforms: { uK: { value: 1 } }, params: { k: 'uK' },
      vertex: 'transformed.x += sin(transformed.y * 4.0 + kitTime()) * 0.05;', world: 'worldPosition.y += 0.0;', pars: 'uniform float uK;',
      surface: 's.albedo *= 0.6 + 0.4 * step(0.5, fract(vKitUv.x * 8.0)) * uK;', direct: 'kitBRDF(s, l, diffuse, specular);', indirect: 'kitAmbient(s, i, diffuse, specular);',
      output: 'color *= 1.0;', shadow: 'if (vKitUv.x < 0.0) discard;' });
  hooked.userData.kit.set('k', 0.8);
  add(new THREE.CylinderGeometry(0.3, 0.3, 2, 16, 8), hooked, 3.5, 1, -1);
  const smp = makeSample(); hemisphereSH([0.2, 0.4, 2.0], [0.1, 0.1, 0.1], smp.sh); smp.keys = [{ dir: [1, 0.5, 0.5], col: [3, 1, 0.5] }]; smp.rim = [1, 1, 1];
  const ch = add(new THREE.CapsuleGeometry(0.3, 1, 8, 16), engine.material('standard', { color: [0.7, 0.6, 0.5], character: true }), -3.5, 0.8, 1);
  engine.lightObject(ch, { sample: smp });
  engine.lightObject(add(new THREE.CapsuleGeometry(0.25, 0.8, 8, 16), engine.material('standard', { color: [0.5, 0.6, 0.7], character: true }), 4.2, 0.65, 1.5));
  const g = new THREE.PlaneGeometry(2, 2, 4, 4), n = g.attributes.position.count, bl = new Float32Array(n * 4), bd = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { bl.set([2, 1.5, 1, 1], i * 4); bd.set([0, 0.5, 0.5], i * 3); }
  g.setAttribute('bakeLight', new THREE.BufferAttribute(bl, 4)); g.setAttribute('bakeDir', new THREE.BufferAttribute(bd, 3)); g.setAttribute('uv1', g.attributes.uv);
  add(g, engine.material('standard', { bake: { vertex: true, hasSun: true } }), -1.5, 2.5, -5.8);
  const lm = new THREE.DataTexture(new Uint8Array([200, 180, 160, 255]), 1, 1); lm.needsUpdate = true;
  const ld = new THREE.DataTexture(new Uint8Array([128, 200, 200, 255]), 1, 1); ld.needsUpdate = true;
  const baked = engine.material('standard', { bake: { map: lm, dirMap: ld, encoding: 'log', hasSun: true } }); baked.userData.kit.set('bakeIntensity', 0.8);
  add(g, baked, 1.5, 2.5, -5.8);
  add(box(1, 0.1, 0.1), engine.material('emissive', { color: [1, 0.5, 0.2], intensity: 8 }), 0, 4, -5.8);
  add(box(0.5, 0.5, 0.5), engine.material('unlit', { color: [0.2, 0.6, 1] }), 4, 3, -5);
  const vs = 'varying vec3 vP; varying vec3 vN; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }';
  const cs = I.kitShader(gpu ? { fog: false, fragment: (f, k) => k.kitFinish(k.kitShade(k.kitSurface(f.P, f.N, [0.5, 0.3, 0.6], 0.4, 0)), 1, f.P) }
    : { vertexShader: vs, fragmentShader: 'varying vec3 vP; varying vec3 vN; void main(){ KitSurface s = kitSurface(vP, normalize(vN), vec3(0.5,0.3,0.6), 0.4, 0.0); gl_FragColor = kitFinish(kitShade(s), 1.0, vP); }' });
  add(new THREE.TorusKnotGeometry(0.4, 0.12, 64, 8), cs, 0, 2, -2);
  const soft = I.kitShader({ scene: true, transparent: true, depthWrite: false, ...(gpu ? { fog: false, fragment: (f, k) => k.kitFinish(k.kitIrradiance(f.P, T.vec3(0, 1, 0)).add(k.kitLightSum(f.P)).mul(0.3).add(k.kitSceneColor(k.kitScreenUv(), 0).mul(0)), k.kitSceneDepth(k.kitScreenUv()).sub(k.kitViewDepth(f.P)).mul(2).saturate().mul(0.5), f.P) }
    : { vertexShader: vs, fragmentShader: 'varying vec3 vP; void main(){ float f = clamp((kitSceneDepth(kitScreenUv()) - kitViewDepth(vP)) * 2.0, 0.0, 1.0); gl_FragColor = kitFinish((kitIrradiance(vP, vec3(0,1,0)) + kitLightSum(vP)) * 0.3 + kitSceneColor(kitScreenUv(), 0.0)*0.0, f*0.5, vP); }' }) });
  add(new THREE.PlaneGeometry(2, 2), soft, 2.5, 0.3, 2).castShadow = false;
  add(box(0.6, 0.6, 0.6), I.lit({ color: [0.5, 0.5, 0.2] }, gpu ? { key: 'dep', depth: s => s.P.sub(s.V.mul(0.01)), dither: true, surface(s) { s.alpha = 0.7; } } : { key: 'dep', depth: 'P -= s.V * 0.01;', dither: true, surface: 's.alpha = 0.7;' }), 5, 0.3, 3);
  for (let i = 0; i < +(P.get('n') ?? 40); i++) engine.addLight({ pos: [-7 + (i % 10) * 1.5, 0.6 + (i % 3) * 0.8, -5 + Math.floor(i / 10) * 0.4], color: [0.5 + (i % 3) * 0.25, 0.4, 1 - (i % 4) * 0.2], intensity: 1.5, range: 3 });
  engine.addLight({ type: 'spot', pos: [2, 4.5, 2], target: [0, 0, 0], intensity: 40, angle: 0.5, shadow: true });
  engine.addLight({ type: 'point', pos: [-3, 2, 2], intensity: 8, shadow: true, temp: 2700 });
  engine.addLight({ type: 'tube', pos: [0, 3.5, -5.5], length: 2, intensity: 5 });
  engine.addLight({ type: 'area', pos: [4, 3, 3], dir: [-1, -0.5, -1], size: [1, 1], intensity: 6 });
  const nl = new THREE.PointLight(0x00ff88, 4, 5); nl.position.set(5, 1, 0); S.add(nl);
  if (!P.has('pano') && !P.has('bare')) {
    engine.addVolume({ type: 'fog', pos: [-4, 1, 3], radius: 2, density: 0.3 });
    engine.addVolume({ type: 'shaft', pos: [5, 5, -3], target: [4, 0, -1], size: [1, 1], intensity: 2 });
    engine.addReflector({ mesh: floor });
    engine.addProbe({ pos: [0, 1.5, 0], box: [-8, 0, -8, 8, 5, 8] });
  }
  if (P.has('vol')) engine.setIrradiance(makeVolume([-8, 0, -8], [8, 5, 8], [3, 2, 3], hemisphereSH([1, 1, 1], [0.2, 0.2, 0.2])));
  engine.camera.position.set(0, 2.6, 7); engine.camera.lookAt(0, 1.2, -1);
  if (P.has('pano') || P.has('panotex')) { engine.camera.position.set(0, 7, 9); engine.camera.lookAt(2, 8, -1); }
  if (P.has('dof')) { engine.setFocus({ distance: 6, aperture: 1.4 }); engine.setSubject([0, 0.5, 0]); }
  if (P.has('fx')) {
    Object.assign(engine.post, { damage: 0.5, letterbox: 0.5, frost: 0.3, wet: 0.5, blur: 0.2, tint: [0.8, 0.9, 1], tintAmount: 0.3 });
    engine.addPass({ glsl: 'vec3 kitPass(vec3 c, vec2 uv){ return c; }', tsl: ({ color }) => color });
    engine.addPass({ stage: 'ldr', uniforms: { k: 1 }, glsl: 'uniform float k; vec3 kitPass(vec3 c, vec2 uv){ return c * k; }', tsl: ({ color, u }) => color.mul(u.k) });
    engine.setLook({ motionBlur: 0.5, ssgi: 1 }); engine.flash([0, 1, 0], [1, 0.5, 0.2], 20); I.post({ heat: 0.3, waves: [{ pos: [0, 1, 0], radius: 1, strength: 1 }] });
  }
  if (gpu && P.has('extra')) {
    const fx = await import('../runtime/webgpu/effects.js');
    fx.curveWorld(engine, { radius: 60 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(80, 32, 16), fx.sky(engine, { clouds: 0.4, stars: 0.5 })); engine.scene.add(dome);
    add(box(0.5, 0.5, 0.5), engine.material('standard', { color: [1, 0, 0], reactive: 0.8 }), 0, 3.5, 0);
    const mask = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); mask.needsUpdate = true; I.setSunMask({ texture: mask, matrix: new THREE.Matrix4() });
    const sp = new THREE.Sprite(engine.material('glow', { sprite: true })); sp.count = 4; sp.position.set(0, 3, 1); S.add(sp);
  }
  if (P.get('fix')) engine.setLook(P.get('fix'));
  if (P.get('debug')) I.debug(P.get('debug'));
  const t0 = performance.now(); if (!P.has('noprep')) await engine.prepare(); window.prepMs = performance.now() - t0;
  return {
    update(dt) { if (P.has('mb')) { engine.camera.position.x += dt * 3; } },
    shot(name) { if (name.startsWith('d-')) I.debug(name.slice(2)); else if (name === 'off') I.debug(null); else if (name.startsWith('tier-')) engine.setTier(name.slice(5)); else engine.setLook(name); },
  };
};
