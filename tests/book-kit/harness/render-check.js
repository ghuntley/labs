// Exercises the public render API. Used by tools/render/check.mjs.
import { lit, kitShader } from '../runtime/render/gl/lighting.js';
import { makeVolume } from '../runtime/core/irradiance.js';
import { hemisphereSH, makeSample } from '../runtime/core/lighting.js';

export default async (engine, P, { THREE }) => {
  if (P.has('compat')) (await import('../runtime/render/compat.js')).installCompat();
  const S = engine.scene, add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; S.add(o); return o; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  engine.setEnvironment({ preset: P.get('env') || 'golden', bounds: [-8, 0, -8, 8, 5, 8], sun: { dir: [-0.7, 0.45, 0.3] }, volumetric: { density: 0.006 }, indoor: P.has('indoor') });
  const floor = add(box(16, 0.2, 16), engine.material('standard', { color: [0.22, 0.22, 0.22], roughness: 0.3 }), 0, -0.1, 0);
  add(box(16, 5, 0.3), new THREE.MeshStandardMaterial({ color: 0x776a5c, roughness: 0.8 }), 0, 2.5, -6);
  add(box(0.3, 5, 6), new THREE.MeshLambertMaterial({ color: 0x887766 }), -6, 2.5, -3);
  add(box(4, 0.3, 8), new THREE.MeshPhongMaterial({ color: 0x666666 }), -4, 5, -2);
  for (let i = 0; i < 5; i++) {
    add(new THREE.SphereGeometry(0.4, 32, 16), engine.material('standard', { color: [0.9, 0.6, 0.3], metalness: 1, roughness: 0.1 + i * 0.2 }), -2 + i, 0.4, 0);
    add(new THREE.SphereGeometry(0.4, 32, 16), engine.material('standard', { color: [0.6, 0.1, 0.1], roughness: 0.1 + i * 0.2, clearcoat: i === 0 ? 1 : 0, sheen: i === 1 ? 1 : 0, translucency: i === 2 ? 0.6 : 0 }), -2 + i, 0.4, 1.2);
  }
  const hooked = lit(engine, { color: [0.2, 0.5, 0.3] }, { key: 'chk', uniforms: { uK: { value: 1 } }, params: { k: 'uK' },
    vertex: 'transformed.x += sin(transformed.y * 4.0 + kitTime()) * 0.05;', world: 'worldPosition.y += 0.0;', pars: 'uniform float uK;',
    surface: 's.albedo *= 0.6 + 0.4 * step(0.5, fract(vKitUv.x * 8.0)) * uK;', direct: 'kitBRDF(s, l, diffuse, specular);', indirect: 'kitAmbient(s, i, diffuse, specular);',
    output: 'color *= 1.0;', shadow: 'if (vKitUv.x < 0.0) discard;' });
  hooked.userData.kit.set('k', 0.8);
  add(new THREE.CylinderGeometry(0.3, 0.3, 2, 16, 8), hooked, 3.5, 1, -1);
  const smp = makeSample(); hemisphereSH([0.2, 0.4, 2.0], [0.1, 0.1, 0.1], smp.sh); smp.keys = [{ dir: [1, 0.5, 0.5], col: [3, 1, 0.5] }]; smp.rim = [1, 1, 1];
  const ch = add(new THREE.CapsuleGeometry(0.3, 1, 8, 16), engine.material('standard', { color: [0.7, 0.6, 0.5], character: true }), -3.5, 0.8, 1);
  engine.lightObject(ch, { sample: smp });
  // baked
  const g = new THREE.PlaneGeometry(2, 2, 4, 4), n = g.attributes.position.count, bl = new Float32Array(n * 4), bd = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { bl.set([0.6, 0.45, 0.3, 0.3], i * 4); bd.set([0, 0.5, 0.5], i * 3); }
  g.setAttribute('bakeLight', new THREE.BufferAttribute(bl, 4)); g.setAttribute('bakeDir', new THREE.BufferAttribute(bd, 3)); g.setAttribute('uv1', g.attributes.uv);
  add(g, engine.material('standard', { bake: { vertex: true, hasSun: true } }), -1.5, 2.5, -5.8);
  const lm = new THREE.DataTexture(new Uint8Array([150, 140, 130, 255]), 1, 1); lm.needsUpdate = true;
  const ld = new THREE.DataTexture(new Uint8Array([128, 200, 200, 255]), 1, 1); ld.needsUpdate = true;
  add(g, engine.material('standard', { bake: { map: lm, dirMap: ld, encoding: 'log', scale: 0.08, hasSun: true } }), 1.5, 2.5, -5.8);
  add(box(1, 0.1, 0.1), engine.material('emissive', { color: [1, 0.5, 0.2], intensity: 8 }), 0, 4, -5.8);
  add(box(0.5, 0.5, 0.5), engine.material('unlit', { color: [0.2, 0.6, 1] }), 4, 3, -5);
  const cs = kitShader(engine, { vertexShader: 'varying vec3 vP; varying vec3 vN; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'varying vec3 vP; varying vec3 vN; void main(){ KitSurface s = kitSurface(vP, normalize(vN), vec3(0.5,0.3,0.6), 0.4, 0.0); gl_FragColor = kitFinish(kitShade(s), 1.0, vP); }' });
  add(new THREE.TorusKnotGeometry(0.4, 0.12, 64, 8), cs, 0, 2, -2);
  const soft = kitShader(engine, { scene: true, transparent: true, depthWrite: false, vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'varying vec3 vP; void main(){ float f = clamp((kitSceneDepth(kitScreenUv()) - kitViewDepth(vP)) * 2.0, 0.0, 1.0); gl_FragColor = kitFinish((kitIrradiance(vP, vec3(0,1,0)) + kitLightSum(vP)) * 0.15 + kitSceneColor(kitScreenUv(), 0.0)*0.0, f*0.25, vP); }' });
  add(new THREE.PlaneGeometry(1.2, 1.2), soft, 3.6, 0.3, 2.4).castShadow = false;
  const legacy = new THREE.MeshStandardMaterial({ color: 0x557799 });
  legacy.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance += vec3(0.1);'); };
  add(box(0.6, 0.6, 0.6), legacy, -5, 0.3, 3);
  add(box(0.6, 0.6, 0.6), lit(engine, { color: [0.5, 0.5, 0.2] }, { key: 'dep', depth: 'P -= s.V * 0.01;', dither: true, surface: 's.alpha = 0.7;' }), 5, 0.3, 3);
  for (let i = 0; i < 40; i++) engine.addLight({ pos: [-7 + (i % 10) * 1.5, 0.6 + (i % 3) * 0.8, -5 + Math.floor(i / 10) * 0.4], color: [0.5 + (i % 3) * 0.25, 0.4, 1 - (i % 4) * 0.2], intensity: 1.5, range: 3 });
  engine.addLight({ type: 'spot', pos: [2, 4.5, 2], target: [0, 0, 0], intensity: 40, angle: 0.5, shadow: true });
  engine.addLight({ type: 'point', pos: [-3, 2, 2], intensity: 8, shadow: true, temp: 2700 });
  engine.addLight({ type: 'tube', pos: [0, 3.8, -4.8], length: 2, intensity: 3 });
  engine.addLight({ type: 'area', pos: [4, 3, 3], dir: [-1, -0.5, -1], size: [1, 1], intensity: 6 });
  const nl = new THREE.PointLight(0x00ff88, 4, 5); nl.position.set(5, 1, 0); S.add(nl);
  engine.addVolume({ type: 'fog', pos: [-4, 1, 3], radius: 2, density: 0.12 });
  engine.addVolume({ type: 'shaft', pos: [5, 5, -3], target: [4, 0, -1], size: [1, 1], intensity: 2 });
  engine.addReflector({ mesh: floor });
  engine.addProbe({ pos: [0, 1.5, 0], box: [-8, 0, -8, 8, 5, 8] });
  if (P.has('vol')) engine.setIrradiance(makeVolume([-8, 0, -8], [8, 5, 8], [3, 2, 3], hemisphereSH([1, 1, 1], [0.2, 0.2, 0.2])));
  engine.camera.position.set(0, 2.6, 7); engine.camera.lookAt(0, 1.2, -1);
  if (P.has('dof')) { engine.setFocus({ distance: 6, aperture: 1.4 }); engine.setSubject([0, 0.5, 0]); }
  if (P.has('fx')) { engine.post.damage = 0.5; engine.post.letterbox = 0.5; engine.addPass({ glsl: 'vec3 kitPass(vec3 c, vec2 uv){ return c; }' }); engine.addPass({ stage: 'ldr', glsl: 'vec3 kitPass(vec3 c, vec2 uv){ return c; }' }); engine.setLook({ motionBlur: 0.5, ssgi: 1 }); engine.flash([0, 1, 0], [1, 0.5, 0.2], 20); engine.impl.post({ heat: 0.3, waves: [{ pos: [0, 1, 0], radius: 1, strength: 1 }] }); }
  if (P.get('debug')) engine.impl.debug(P.get('debug'));
  const t0 = performance.now(); if (!P.has('noprep')) await engine.prepare(); window.prepMs = performance.now() - t0;
  return { shot(name) { if (name.startsWith('d-')) engine.impl.debug(name.slice(2)); else if (name === 'off') engine.impl.debug(null); else engine.setLook(name); } };
};
