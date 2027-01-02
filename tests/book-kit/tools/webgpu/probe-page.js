// Page side of probe.mjs: runs one stock r188 WebGPU feature on a small room and measures it.
import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';

const A = p => import('three/addons/' + p);
const { pass, mrt, output, normalView, velocity, vec3, vec4, diffuseColor, metalness, roughness, screenUV } = T;

function room({ lights = 0, sun = 'dir', glass = false, dense = 0 } = {}) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0.3, 0.4, 0.6);
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 100); camera.position.set(0, 2.2, 7.5); camera.lookAt(0, 1.2, 0);
  const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
  const mat = (c, r = 0.8, m = 0) => new THREE.MeshStandardNodeMaterial({ color: c, roughness: r, metalness: m });
  add(new THREE.BoxGeometry(16, 0.2, 20), mat(0x555555, 0.15, 0.3), 0, -0.1, 0);
  add(new THREE.BoxGeometry(16, 6, 0.3), mat(0xbbbbbb), 0, 3, -6);
  add(new THREE.BoxGeometry(0.3, 6, 20), mat(0xaa3322), -6, 3, 0);
  add(new THREE.BoxGeometry(0.3, 2, 20), mat(0xbbbbbb), 6, 1, 0);
  add(new THREE.BoxGeometry(0.3, 1.5, 20), mat(0xbbbbbb), 6, 5.2, 0);
  for (let i = -2; i <= 2; i++) add(new THREE.BoxGeometry(0.3, 3, 1.2), mat(0xbbbbbb), 6, 3.2, i * 3);
  add(new THREE.BoxGeometry(12.5, 0.3, 20), mat(0xbbbbbb), 0, 6.1, 0);
  add(new THREE.BoxGeometry(1.4, 1.4, 1.4), mat(0xdddddd), -2, 0.7, -1).rotation.y = 0.5;
  add(new THREE.SphereGeometry(0.8, 48, 24), mat(0xccaa66, 0.25, 1), 1.5, 0.8, 0);
  add(new THREE.CylinderGeometry(0.3, 0.3, 6, 24), mat(0x999999), 0, 3, -3);
  for (let i = 0; i < 12; i++) add(new THREE.BoxGeometry(0.08, 1.5, 0.08), mat(0x333333), -4 + i * 0.7, 0.75, 2.5).rotation.z = 0.2 * i;
  if (glass) for (let i = 0; i < 3; i++) { const m = mat([0xff4444, 0x44ff44, 0x4444ff][i]); m.transparent = true; m.opacity = 0.5; m.side = THREE.DoubleSide; add(new THREE.PlaneGeometry(3, 3), m, 0, 2, 1).rotation.y = i; }
  if (dense) {
    const g = new THREE.IcosahedronGeometry(0.5, 24), m = mat(0x88aa88);
    for (let i = 0; i < dense; i++) add(g, m, -5 + (i % 10), 0.5 + Math.floor(i / 100), -5 + Math.floor(i / 10) % 10);
  }
  let light = null;
  if (sun === 'dir') {
    light = new THREE.DirectionalLight(0xfff0dd, 4); light.position.set(10, 8, 3); light.castShadow = true;
    Object.assign(light.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 }); light.shadow.mapSize.set(1024, 1024); light.shadow.normalBias = 0.03;
    scene.add(light, light.target);
  }
  scene.add(new THREE.HemisphereLight(0x8899bb, 0x332211, 0.6));
  for (let i = 0; i < lights; i++) { const l = new THREE.PointLight(new THREE.Color().setHSL(i / lights, 0.8, 0.5), 3, 4, 2); l.position.set(-5 + (i % 8) * 1.4, 0.6 + (i % 3) * 0.8, -5 + Math.floor(i / 8) * 1.5); scene.add(l); }
  return { scene, camera, light };
}

const gbuf = (scene, camera, extra = {}) => {
  const p = pass(scene, camera); p.setMRT(mrt({ output, normal: normalView, velocity, ...extra }));
  return { p, color: p.getTextureNode('output'), depth: p.getTextureNode('depth'), normal: p.getTextureNode('normal'), vel: p.getTextureNode('velocity') };
};

const F = {
  async base(r) { const w = room(); return { w, out: pass(w.scene, w.camera) }; },
  async mrt(r) { const w = room(); const g = gbuf(w.scene, w.camera, { albedo: diffuseColor }); return { w, out: T.mix(g.color, vec4(g.normal.rgb.mul(0.5).add(0.5), 1), T.step(0.5, screenUV.x)) }; },
  async lights64(r) { const w = room({ lights: 64 }); return { w, out: pass(w.scene, w.camera) }; },
  async clustered(r) { const { ClusteredLighting } = await A('lighting/ClusteredLighting.js'); r.lighting = new ClusteredLighting(256, 32, 24, 32); const w = room({ lights: 64 }); return { w, out: pass(w.scene, w.camera) }; },
  async dynamic(r) { const { DynamicLighting } = await A('lighting/DynamicLighting.js'); r.lighting = new DynamicLighting({ maxPointLights: 64 }); const w = room({ lights: 64 }); return { w, out: pass(w.scene, w.camera) }; },
  async sunlight(r) {
    const { SunLight } = await A('lights/SunLight.js'), { SunLightNode } = await A('lights/SunLightNode.js'); SunLight.registerNode(SunLightNode);
    const w = room({ sun: 'none' }); const s = new SunLight(0xfff0dd, 4); s.position.set(10, 8, 3); s.castShadow = true; s.shadow.camera.far = 40; s.shadow.normalBias = 0.03; w.scene.add(s);
    return { w, out: pass(w.scene, w.camera) };
  },
  async csm(r) { const { CSMShadowNode } = await A('csm/CSMShadowNode.js'); const w = room(); w.light.shadow.shadowNode = new CSMShadowNode(w.light, { cascades: 3, maxFar: 40, mode: 'practical', lightMargin: 50 }); return { w, out: pass(w.scene, w.camera) }; },
  async traa(r) { const { traa } = await A('tsl/display/TRAANode.js'); const w = room(); const g = gbuf(w.scene, w.camera); return { w, out: traa(g.color, g.depth, g.vel, w.camera), frames: 12 }; },
  async taau(r) { const { taau } = await A('tsl/display/TAAUNode.js'); const w = room(); const g = gbuf(w.scene, w.camera); g.p.setResolutionScale(0.5); return { w, out: taau(g.color, g.depth, g.vel, w.camera), frames: 16 }; },
  async gtao(r) { const { ao } = await A('tsl/display/GTAONode.js'); const w = room(); const g = gbuf(w.scene, w.camera); const a = ao(g.depth, g.normal, w.camera); a.radius.value = 1; return { w, out: vec4(vec3(a.getTextureNode().r), 1), raw: true }; },
  async ssgi(r) { const { ssgi } = await A('tsl/display/SSGINode.js'); const w = room(); const g = gbuf(w.scene, w.camera, { albedo: diffuseColor }); const s = ssgi(g.color, g.depth, g.normal, w.camera); return { w, out: vec4(g.color.rgb.mul(s.getAONode().r).add(g.p.getTextureNode('albedo').rgb.mul(s.getGINode().rgb)), 1), frames: 6 }; },
  async vxgi(r) { const { vxgi } = await A('lighting/vxgi/VXGINode.js'); const w = room(); const g = gbuf(w.scene, w.camera, { albedo: diffuseColor }); const s = vxgi(g.depth, g.normal, w.scene, w.camera, 64); return { w, out: vec4(g.color.rgb.add(g.p.getTextureNode('albedo').rgb.mul(s.getGINode().rgb).mul(1 / Math.PI)), 1), frames: 4 }; },
  async probes(r) { const { LightProbeGrid } = await A('lighting/LightProbeGrid.js'); const w = room(); const g = new LightProbeGrid(11, 5, 12, 4, 2, 4); g.position.set(0, 3, 0); w.scene.add(g); r.render(w.scene, w.camera); g.bake(r, w.scene, { cubemapSize: 8, bounces: 1 }); return { w, out: pass(w.scene, w.camera) }; },
  async ssr(r) { const { ssr } = await A('tsl/display/SSRNode.js'); const w = room(); const g = gbuf(w.scene, w.camera, { mr: T.vec2(metalness, roughness) }); const mr = g.p.getTextureNode('mr'); const s = ssr(g.color, g.depth, g.normal, { metalnessNode: mr.r, roughnessNode: mr.g, reflectNonMetals: true, camera: w.camera }); s.maxDistance.value = 10; s.thickness.value = 0.3; return { w, out: vec4(g.color.rgb.add(s.rgb.mul(0.5)), 1) }; },
  async sss(r) { const { sss } = await A('tsl/display/SSSNode.js'); const w = room(); const g = gbuf(w.scene, w.camera); const s = sss(g.depth, w.camera, w.light); s.maxDistance.value = 0.5; s.thickness.value = 0.05; return { w, out: vec4(vec3(s.getTextureNode().r), 1), raw: true }; },
  async godrays(r) { const { godrays } = await A('tsl/display/GodraysNode.js'); const { depthAwareBlend } = await A('tsl/display/depthAwareBlend.js'); const w = room(); r.render(w.scene, w.camera); const g = gbuf(w.scene, w.camera); const s = godrays(g.depth, w.camera, w.light); return { w, out: depthAwareBlend(g.color, s.getTextureNode(), g.depth, w.camera, { blendColor: new THREE.Color(1, 0.9, 0.7) }) }; },
  async volume(r) {
    const w = room(); const m = new THREE.VolumeNodeMaterial(); m.steps = 16; m.scatteringNode = () => T.float(0.05);
    const v = new THREE.Mesh(new THREE.BoxGeometry(11, 6, 14), m); v.position.y = 3; v.receiveShadow = true; v.layers.disableAll(); v.layers.enable(10); w.scene.add(v); w.light.layers.enable(10);
    const p = pass(w.scene, w.camera), L = new THREE.Layers(); L.disableAll(); L.enable(10); const vp = pass(w.scene, w.camera); vp.setLayers(L); vp.setResolutionScale(0.5);
    return { w, out: p.add(vp) };
  },
  async dof(r) { const { dof } = await A('tsl/display/DepthOfFieldNode.js'); const w = room(); const p = pass(w.scene, w.camera); return { w, out: dof(p, p.getViewZNode(), 7, 2, 4) }; },
  async bloom(r) { const { bloom } = await A('tsl/display/BloomNode.js'); const w = room(); const p = pass(w.scene, w.camera); return { w, out: p.add(bloom(p, 0.5, 0.5, 0.5)) }; },
  async motionblur(r) { const { motionBlur } = await A('tsl/display/MotionBlur.js'); const w = room(); const g = gbuf(w.scene, w.camera); return { w, out: motionBlur(g.color, g.vel.mul(4)), tick: i => { w.camera.position.x += 0.1; } }; },
  async oit(r) { const { oitPass } = await A('tsl/display/OITPassNode.js'); const w = room({ glass: true }); return { w, out: oitPass(w.scene, w.camera) }; },
  async sharpen(r) { const { sharpen } = await A('tsl/display/SharpenNode.js'); const w = room(); return { w, out: sharpen(pass(w.scene, w.camera), 0.5) }; },
  async fxaa(r) { const { fxaa } = await A('tsl/display/FXAANode.js'); const w = room(); return { w, out: fxaa(pass(w.scene, w.camera)) }; },
  async denoise(r) { const { ssgi } = await A('tsl/display/SSGINode.js'); const { temporalDenoise } = await A('tsl/display/DenoiseNode.js'); const w = room(); const g = gbuf(w.scene, w.camera, { albedo: diffuseColor }); const s = ssgi(g.color, g.depth, g.normal, w.camera); const d = temporalDenoise(vec4(s.getGINode().rgb, s.getAONode().r), { depth: g.depth, normal: g.normal, camera: w.camera, velocity: g.vel, alpha: true }).getTextureNode(); return { w, out: vec4(g.color.rgb.mul(d.a).add(g.p.getTextureNode('albedo').rgb.mul(d.rgb)), 1), frames: 6 }; },
  async dense(r) { const w = room({ dense: 100 }); return { w, out: pass(w.scene, w.camera) }; },
  async meshlet(r) { const { MeshletDrawingPipeline } = await A('pipelines/MeshletDrawingPipeline.js'); r.drawingPipeline = new MeshletDrawingPipeline(); const w = room({ dense: 100 }); return { w, out: pass(w.scene, w.camera), frames: 8, wait: 200, info: () => r.drawingPipeline.info }; },
  async compute(r) {
    const w = room(); const n = 4000, pos = T.instancedArray(n, 'vec3');
    const init = T.Fn(() => { const i = T.instanceIndex; pos.element(i).assign(vec3(T.hash(i).sub(0.5).mul(10), T.hash(i.add(7)).mul(5), T.hash(i.add(13)).sub(0.5).mul(8))); })().compute(n);
    const upd = T.Fn(() => { pos.element(T.instanceIndex).addAssign(vec3(0, 0.05, 0)); })().compute(n);
    r.compute(init);
    const m = new THREE.PointsNodeMaterial({ color: new THREE.Color(4, 2, 1) }); m.positionNode = pos.toAttribute(); m.sizeNode = T.float(0.05);
    const s = new THREE.Sprite(m); s.count = n; s.frustumCulled = false; w.scene.add(s);
    return { w, out: pass(w.scene, w.camera), tick: () => r.compute(upd) };
  },
  async skin(r) {
    const w = room(); const g = new THREE.CylinderGeometry(0.2, 0.2, 2, 8, 8); const n = g.attributes.position.count, si = [], sw = [];
    for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i); si.push(0, 1, 0, 0); const k = Math.min(1, Math.max(0, y + 0.5)); sw.push(1 - k, k, 0, 0); }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const m = new THREE.MeshStandardNodeMaterial({ color: 0x4488cc }), bones = [];
    for (let i = 0; i < 40; i++) { const a = new THREE.Bone(), b = new THREE.Bone(); a.position.y = -1; b.position.y = 1; a.add(b); const s = new THREE.SkinnedMesh(g, m); s.add(a); s.bind(new THREE.Skeleton([a, b])); s.position.set(-4 + (i % 10) * 0.9, 1, -4 + Math.floor(i / 10) * 1.5); s.castShadow = true; w.scene.add(s); bones.push(b); }
    return { w, out: pass(w.scene, w.camera), tick: t => bones.forEach((b, i) => b.rotation.z = Math.sin(t * 0.3 + i)) };
  },
};

window.features = Object.keys(F);
window.run = async (name, W, H, forceWebGL) => {
  const errors = [];
  THREE.setConsoleFunction((type, msg, ...rest) => { if (type === 'error') errors.push(String(msg).slice(0, 600)); else console[type === 'warn' ? 'warn' : 'log'](msg, ...rest); });
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL });
  r.onError = e => errors.push(String(e.message).slice(0, 600));
  await r.init(); r.frameAutoUpdate = false; r.setSize(W, H, false); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping;
  const rt = new THREE.RenderTarget(W, H, { type: THREE.UnsignedByteType, depthBuffer: false }); r.setOutputRenderTarget(rt);
  const sync = async () => { if (r.backend.device) await r.backend.device.queue.onSubmittedWorkDone(); else await r.readRenderTargetPixelsAsync(rt, 0, 0, 1, 1); };
  const t0 = performance.now();
  const f = await F[name](r); f.w.camera.aspect = W / H; f.w.camera.updateProjectionMatrix();
  if (f.raw) r.toneMapping = THREE.NoToneMapping;
  const pipe = new THREE.RenderPipeline(r, f.out);
  let i = 0; const frame = () => { f.tick?.(i++); r.updateFrame(1 / 60); pipe.render(); };
  frame(); await sync(); const first = performance.now() - t0;
  const n = f.frames || 4; let cpu = 0, total = 0;
  for (let k = 0; k < n; k++) { if (f.wait) await new Promise(s => setTimeout(s, f.wait)); const a = performance.now(); frame(); cpu += performance.now() - a; await sync(); total += performance.now() - a; }
  const px = await r.readRenderTargetPixelsAsync(rt, 0, 0, W, H);
  const img = new ImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((forceWebGL ? H - 1 - y : y) * W * 4, ((forceWebGL ? H - 1 - y : y) + 1) * W * 4), y * W * 4);
  let sum = 0, sq = 0; for (let k = 0; k < px.length; k += 4) { const l = (px[k] + px[k + 1] + px[k + 2]) / 3; sum += l; sq += l * l; img.data[k + 3] = 255; }
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(img, 0, 0);
  const mean = sum / (W * H);
  const res = { name, firstMs: Math.round(first), cpuMs: +(cpu / n).toFixed(2), frameMs: +(total / n).toFixed(1), calls: r.info.render.drawCalls, tris: r.info.render.triangles, memMB: +(r.info.memory.total / 1048576).toFixed(1), programs: r.info.memory.programs, mean: +mean.toFixed(1), sd: +Math.sqrt(Math.max(0, sq / (W * H) - mean * mean)).toFixed(1), errors: errors.slice(0, 4), info: f.info?.(), png: c.toDataURL('image/jpeg', 0.9) };
  pipe.dispose(); await r.dispose();
  return res;
};
