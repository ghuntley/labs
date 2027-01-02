// Preview frame pipeline for when the render backend is absent: cascaded sun shadows, HDR target,
// screen-space occlusion, planar reflection, scene copies for water, bloom and ACES.
// Installed only on request (`install(engine, { standalone: true })`) and only without `impl.lit`.
import * as THREE from '../../three.gl.js';

const CFG = [
  { casc: 0, size: 0, range: 0, msaa: 0, ao: 0, bloom: 0, refl: 0, scene: 0 },
  { casc: 2, size: 1024, range: 70, msaa: 0, ao: 0, bloom: 0, refl: 0, scene: 0 },
  { casc: 3, size: 1536, range: 110, msaa: 4, ao: 8, bloom: 1, refl: 0.4, scene: 1 },
  { casc: 4, size: 2048, range: 180, msaa: 4, ao: 12, bloom: 1, refl: 0.5, scene: 1 },
  { casc: 4, size: 2048, range: 260, msaa: 4, ao: 16, bloom: 1, refl: 0.75, scene: 1 },
];

const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function installStandalone(engine, fb, opts = {}) {
  const r = engine.renderer, prev = engine.impl, C = { ...CFG[engine.q.level], ...opts };
  r.shadowMap.enabled = false; r.toneMapping = THREE.NoToneMapping; r.autoClear = false;
  fb.A[12].x = 1; fb.cascades = C.casc; fb.scene = !!C.scene; fb.planar = !!C.refl;

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), qscene = new THREE.Scene(); qscene.add(quad);
  const pass = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms, depthTest: false, depthWrite: false, ...extra });
  const draw = (m, t) => { quad.material = m; r.setRenderTarget(t); r.render(qscene, qcam); };
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });

  // shadows
  let shadowRT = null; const scam = new THREE.OrthographicCamera();
  if (C.casc) {
    const n = C.size * 2; shadowRT = new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat });
    const dt = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
    shadowRT.depthTexture = dt; fb.U.uKitShadow.value = dt; fb.A[11].set(0.5, 1 / n, C.casc, fb.A[11].w);
  }
  const plainDepth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });

  let W = 0, H = 0, main, copyC, copyD, aoRT, aoB, bloom = [], refl;
  const reflectors = [];
  const look = { bloom: 0.06, vignette: 0.22, saturation: 1.05, contrast: 1.04, ao: 1, ...(opts.look || {}) };

  const mCopy = pass('uniform sampler2D t; void main(){ gl_FragColor = vec4(min(texture2D(t, vUv).rgb, vec3(200.0)), 1.0); }', { t: { value: null } });
  const mCopyD = pass('uniform highp sampler2D t; void main(){ gl_FragDepth = texture2D(t, vUv).r; gl_FragColor = vec4(0.0); }', { t: { value: null } }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth, colorWrite: false });
  const DEPTH = `uniform highp sampler2D tD; uniform vec4 uProj; // tanx tany near far
float lin(vec2 uv){ float z = texture2D(tD, uv).r * 2.0 - 1.0; return 2.0 * uProj.z * uProj.w / (uProj.w + uProj.z - z * (uProj.w - uProj.z)); }
vec3 vpos(vec2 uv){ float z = lin(uv); return vec3((uv * 2.0 - 1.0) * uProj.xy * z, -z); }`;
  const mAO = pass(`${DEPTH}
uniform vec2 uPx;
void main(){
  vec3 p = vpos(vUv); if (-p.z > 600.0) { gl_FragColor = vec4(1.0); return; }
  vec3 a = vpos(vUv + vec2(uPx.x, 0.0)) - p, b = p - vpos(vUv - vec2(uPx.x, 0.0)), c = vpos(vUv + vec2(0.0, uPx.y)) - p, d = p - vpos(vUv - vec2(0.0, uPx.y));
  vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
  float R = clamp(-p.z * 0.06, 0.35, 6.0); vec2 rs = R / (-p.z * uProj.xy) * 0.5;
  float rot = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, occ = 0.0;
  for (int i = 0; i < ${Math.max(1, C.ao)}; i++) {
    float f = (float(i) + 0.5) / ${Math.max(1, C.ao)}.0, an = float(i) * 2.39996 + rot;
    vec3 v = vpos(vUv + vec2(cos(an), sin(an)) * rs * (f * f * 0.9 + 0.1)) - p; float l = length(v);
    occ += max(dot(v, n) / max(l, 1e-4) - 0.12, 0.0) * (1.0 - smoothstep(R * 0.6, R * 1.6, l));
  }
  gl_FragColor = vec4(clamp(1.0 - occ / ${Math.max(1, C.ao)}.0 * 1.8, 0.0, 1.0), -p.z, 0.0, 1.0);
}`, { tD: { value: null }, uProj: { value: new THREE.Vector4() }, uPx: { value: new THREE.Vector2() } });
  const mAOB = pass(`uniform sampler2D t; uniform vec2 uD; void main(){ vec2 c = texture2D(t, vUv).rg; float s = 0.0, w = 0.0;
for (int i = -3; i <= 3; i++) { vec2 q = texture2D(t, vUv + uD * float(i)).rg; float k = exp(-abs(q.g - c.g) / (c.g * 0.03 + 0.02)); s += q.r * k; w += k; } gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`, { t: { value: null }, uD: { value: new THREE.Vector2() } });
  const mDown = pass(`uniform sampler2D t; uniform vec2 uPx; uniform float uFirst; uniform float uExp;
void main(){ vec3 c = vec3(0.0); float w = 0.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)) * 2.0 - 1.0; vec3 s = min(texture2D(t, vUv + o * uPx).rgb, vec3(64.0)); float k = uFirst > 0.5 ? 1.0 / (1.0 + dot(s, vec3(0.33)) * uExp) : 1.0; c += s * k; w += k; } gl_FragColor = vec4(c / w, 1.0); }`,
    { t: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 }, uExp: { value: 1 } });
  const mUp = pass(`uniform sampler2D t; uniform vec2 uPx; void main(){ vec3 c = vec3(0.0); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(t, vUv + vec2(i, j) * uPx).rgb * float((2 - abs(i)) * (2 - abs(j))); gl_FragColor = vec4(c / 16.0, 1.0); }`,
    { t: { value: null }, uPx: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
  const mFinal = pass(`uniform sampler2D t; uniform sampler2D tB; uniform sampler2D tA; uniform vec4 uL; uniform float uExp; uniform float uAO; uniform float uAsp;
vec3 aces(vec3 c){ c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0); }
void main(){
  vec3 c = texture2D(t, vUv).rgb;
  if (uAO > 0.0) c *= mix(1.0, texture2D(tA, vUv).r, uAO);
  if (uL.x > 0.0) c = mix(c, texture2D(tB, vUv).rgb / 6.0, uL.x);
  vec2 q = (vUv - 0.5) * vec2(uAsp, 1.0); c *= 1.0 - uL.y * smoothstep(0.35, 1.15, length(q));
  c = aces(c * uExp / 0.6);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, uL.z), 0.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c = clamp((c - 0.5) * uL.w + 0.5, 0.0, 1.0);
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`, { t: { value: null }, tB: { value: null }, tA: { value: null }, uL: { value: new THREE.Vector4() }, uExp: { value: 1 }, uAO: { value: 0 }, uAsp: { value: 1 } });

  function resize(w, h, dpr = 1) {
    r.setPixelRatio(dpr); r.setSize(w, h, false);
    W = Math.round(w * dpr); H = Math.round(h * dpr);
    for (const t of [main, copyC, copyD, aoRT, aoB, refl, ...bloom]) t?.dispose();
    main = rt(W, H, { depthBuffer: true, samples: C.msaa }); main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    if (C.scene) { copyC = rt(W, H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); copyD = new THREE.WebGLRenderTarget(W, H, { format: THREE.RedFormat }); copyD.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); fb.U.uKitSceneC.value = copyC.texture; fb.U.uKitSceneD.value = copyD.depthTexture; }
    if (C.ao) { aoRT = rt(W >> 1, H >> 1); aoB = rt(W >> 1, H >> 1); }
    bloom = []; if (C.bloom) for (let i = 1; i <= 6; i++) bloom.push(rt(Math.max(1, W >> i), Math.max(1, H >> i)));
    if (C.refl) { refl = rt(Math.round(W * C.refl), Math.round(H * C.refl), { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); fb.U.uKitPlanar.value = refl.texture; }
    fb.A[10].x = W; fb.A[10].y = H;
  }

  const swapped = [], hidden = [];
  function swap(mode) {
    engine.scene.traverseVisible(o => {
      if (!o.isMesh) return;
      const m = o.material, spec = m.userData?.spec, k = o.userData.kit || {};
      let hide = false;
      if (mode === 'shadow') {
        if (!o.castShadow || k.noShadow || !m.userData?.depth && (m.isShaderMaterial || Array.isArray(m))) hide = true;
        else { swapped.push(o, m); o.material = m.userData?.depth || plainDepth; }
      } else if (mode === 'opaque') hide = !!spec?.scene;
      else if (mode === 'late') hide = !spec?.scene;
      else if (mode === 'refl') hide = !!spec?.scene || !!k.noReflect;
      if (hide) { hidden.push(o); o.visible = false; }
    });
  }
  function restore() { for (let i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1]; for (const o of hidden) o.visible = true; swapped.length = hidden.length = 0; }

  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const v3 = new THREE.Vector3(), fwd = new THREE.Vector3(), view = new THREE.Matrix4(), inv = new THREE.Matrix4();
  function shadows(cam) {
    const L = engine.env.sunDir, range = fb.desc?.sun?.range || C.range;
    const splits = C.casc === 2 ? [range * 0.2, range] : C.casc === 3 ? [12, 40, range] : [10, 30, 80, range];
    cam.getWorldDirection(fwd);
    const th = Math.tan(cam.fov * Math.PI / 360), tw = th * cam.aspect;
    view.lookAt(new THREE.Vector3(), v3.copy(L).negate(), Math.abs(L.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0));
    inv.copy(view).invert();
    swap('shadow');
    r.setRenderTarget(shadowRT); r.setScissorTest(false); r.clear(false, true, false);
    let n0 = cam.near;
    for (let i = 0; i < C.casc; i++) {
      const n1 = splits[i], k = tw * tw + th * th;
      // bounding sphere of the slice
      let zc = (n0 + n1) / 2 * (1 + k), rad;
      if (zc > n1) { zc = n1; rad = n1 * Math.sqrt(k); } else rad = Math.sqrt((n1 - zc) ** 2 + n1 * n1 * k);
      const c = cam.getWorldPosition(new THREE.Vector3()).addScaledVector(fwd, zc).applyMatrix4(inv);
      const texel = 2 * rad / C.size; c.x = Math.round(c.x / texel) * texel; c.y = Math.round(c.y / texel) * texel;
      const back = 400;
      scam.left = -rad; scam.right = rad; scam.top = rad; scam.bottom = -rad; scam.near = 0; scam.far = back + rad * 2; scam.updateProjectionMatrix();
      scam.position.set(c.x, c.y, c.z + rad + back).applyMatrix4(view); scam.quaternion.setFromRotationMatrix(view); scam.updateMatrixWorld(true);
      fb.U.uKitShadowM.value[i].multiplyMatrices(bias, scam.projectionMatrix).multiply(scam.matrixWorldInverse);
      fb.U.uKitShadowP.value[i].set(n1, n0, texel * 1.5, texel * 1.0 / scam.far);
      shadowRT.viewport.set((i & 1) * C.size, (i >> 1) * C.size, C.size, C.size); shadowRT.scissor.copy(shadowRT.viewport); shadowRT.scissorTest = true;
      r.setRenderTarget(shadowRT); r.render(engine.scene, scam);
      n0 = n1;
    }
    shadowRT.scissorTest = false; shadowRT.viewport.set(0, 0, C.size * 2, C.size * 2);
    restore();
  }

  const rcam = new THREE.PerspectiveCamera();
  function reflect(cam, y) {
    const p = cam.getWorldPosition(new THREE.Vector3()); if (p.y <= y) return;
    cam.getWorldDirection(fwd);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    rcam.position.set(p.x, 2 * y - p.y, p.z); rcam.up.set(up.x, -up.y, up.z);
    rcam.lookAt(rcam.position.x + fwd.x, rcam.position.y - fwd.y, rcam.position.z + fwd.z); rcam.updateMatrixWorld(true);
    rcam.projectionMatrix.copy(cam.projectionMatrix);
    fb.U.uKitPlanarM.value.multiplyMatrices(rcam.projectionMatrix, rcam.matrixWorldInverse);
    // oblique near plane
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + 0.05).applyMatrix4(rcam.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = rcam.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; rcam.projectionMatrixInverse.copy(rcam.projectionMatrix).invert();
    swap('refl'); r.setRenderTarget(refl); r.clear(); r.render(engine.scene, rcam); restore();
  }

  const stats = { calls: 0, tris: 0 };
  function render() {
    if (!main) resize(engine.width, engine.height);
    const cam = engine.camera; cam.updateMatrixWorld(true); fb.sync();
    const bg = engine.scene.background; engine.scene.background = null;
    r.setClearColor(engine.env.fogColor, 1);
    if (C.casc && engine.env.sunIntensity > 0) shadows(cam);
    if (C.refl && reflectors.length) reflect(cam, reflectors[0].y);
    r.setRenderTarget(main); r.clear();
    r.info.autoReset = false; r.info.reset();
    if (C.scene) swap('opaque');
    r.render(engine.scene, cam);
    if (C.scene) {
      restore();
      mCopy.uniforms.t.value = main.texture; draw(mCopy, copyC);
      mCopyD.uniforms.t.value = main.depthTexture; draw(mCopyD, copyD);
      swap('late'); r.setRenderTarget(main); r.render(engine.scene, cam); restore();
    }
    stats.calls = r.info.render.calls; stats.tris = r.info.render.triangles; r.info.autoReset = true;
    engine.scene.background = bg;
    if (C.ao) {
      const e = cam.projectionMatrix.elements;
      mAO.uniforms.tD.value = main.depthTexture; mAO.uniforms.uProj.value.set(1 / e[0], 1 / e[5], cam.near, cam.far); mAO.uniforms.uPx.value.set(2 / W, 2 / H);
      draw(mAO, aoRT);
      mAOB.uniforms.t.value = aoRT.texture; mAOB.uniforms.uD.value.set(2 / W, 0); draw(mAOB, aoB);
      mAOB.uniforms.t.value = aoB.texture; mAOB.uniforms.uD.value.set(0, 2 / H); draw(mAOB, aoRT);
    }
    if (C.bloom) {
      let src = main;
      bloom.forEach((b, i) => { mDown.uniforms.t.value = src.texture; mDown.uniforms.uPx.value.set(1 / src.width, 1 / src.height); mDown.uniforms.uFirst.value = i ? 0 : 1; mDown.uniforms.uExp.value = engine.env.exposure; draw(mDown, b); src = b; });
      for (let i = bloom.length - 1; i > 0; i--) { mUp.uniforms.t.value = bloom[i].texture; mUp.uniforms.uPx.value.set(1 / bloom[i].width, 1 / bloom[i].height); draw(mUp, bloom[i - 1]); }
    }
    const u = mFinal.uniforms; u.t.value = main.texture; u.tB.value = bloom[0]?.texture || main.texture; u.tA.value = aoRT?.texture || main.texture;
    u.uL.value.set(C.bloom ? look.bloom : 0, look.vignette, look.saturation, look.contrast); u.uExp.value = engine.env.exposure; u.uAO.value = C.ao ? look.ao : 0; u.uAsp.value = W / H;
    draw(mFinal, null);
  }

  fb.addReflector = d => { reflectors.push(d); return { remove() { const i = reflectors.indexOf(d); if (i >= 0) reflectors.splice(i, 1); } }; };
  fb.refresh();
  engine.impl = {
    standalone: true, look, resize, render, stats: () => ({ ...stats, width: W, height: H }),
    setEnvironment: d => fb.setEnvironment(d), updateEnvironment: d => fb.updateEnvironment(d), setSunMask: m => fb.setSunMask(m), addReflector: fb.addReflector,
    setLook: l => Object.assign(look, l),
    capture(type = 'image/jpeg') { render(); return r.domElement.toDataURL(type, 0.93); },
    dispose() { for (const t of [main, copyC, copyD, aoRT, aoB, refl, shadowRT, ...bloom]) t?.dispose(); prev?.dispose?.(); },
  };
  if (engine.width > 1) resize(engine.width, engine.height);
  return engine.impl;
}
