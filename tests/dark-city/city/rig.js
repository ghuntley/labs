// Stand-in night lighting and bloom for judging the city while the real renderer is absent.
// Used only by this test page, and only when js/gfx is still the placeholder.
export function rig(R, look = 'night') {
  const { THREE, renderer, scene, camera } = R;
  for (const c of scene.children) if (c.isLight) c.visible = false;
  const day = look === 'day' || look === 'dawn';
  const hemi = new THREE.HemisphereLight(day ? 0xbfd4ff : 0x5a7078, day ? 0x6a5a48 : 0x1a1610, day ? 1.6 : 0.55);
  const key = new THREE.DirectionalLight(day ? 0xffe2b8 : 0x8aa4b0, day ? 3.2 : 0.9);
  key.castShadow = R.q.shadows > 0;
  if (key.castShadow) { key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 }); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.05; }
  scene.add(hemi, key, key.target);
  const fogC = new THREE.Color(day ? 0xb8c4cc : 0x0c1213);
  scene.background = fogC.clone(); scene.fog = new THREE.FogExp2(fogC, day ? 0.0012 : 0.0045);

  // pooled lamps
  const pool = [], decl = [];
  for (let i = 0; i < (R.q.lights || 2) + 4; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); scene.add(l); pool.push(l); }
  R.light = o => { const d = { color: 0xffc890, intensity: 10, range: 12, ...o, pos: [...o.pos] }; decl.push(d);
    return { obj: null, set(p) { Object.assign(d, p); }, remove() { const i = decl.indexOf(d); if (i >= 0) decl.splice(i, 1); } }; };

  const size = renderer.getSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const mk = k => new THREE.WebGLRenderTarget(Math.max(1, size.x >> k), Math.max(1, size.y >> k), { type: THREE.HalfFloatType, depthBuffer: false });
  const mips = [1, 2, 3, 4, 5].map(k => [mk(k), mk(k)]);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const sm = (fs, u) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform vec2 px;' + fs, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, ...u }, depthTest: false, depthWrite: false });
  const down = sm('uniform float th; void main(){ vec3 c = texture2D(t, vUv).rgb; c = min(c, vec3(30.0)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * max(l - th, 0.0) / max(l, 1e-4), 1.0); }', { th: { value: 0 } });
  const blur = sm('void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227; c += (texture2D(t, vUv + px * 1.385).rgb + texture2D(t, vUv - px * 1.385).rgb) * 0.316; c += (texture2D(t, vUv + px * 3.23).rgb + texture2D(t, vUv - px * 3.23).rgb) * 0.07; gl_FragColor = vec4(c, 1.0); }');
  const fin = sm(`uniform sampler2D b0, b1, b2, b3, b4; uniform float ex;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main(){ vec3 c = texture2D(t, vUv).rgb; vec3 b = texture2D(b0, vUv).rgb * 0.5 + texture2D(b1, vUv).rgb * 0.6 + texture2D(b2, vUv).rgb * 0.7 + texture2D(b3, vUv).rgb * 0.8 + texture2D(b4, vUv).rgb;
      c = aces((c + b * 0.09) * ex); vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.7; gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0); }`,
    { b0: { value: mips[0][0].texture }, b1: { value: mips[1][0].texture }, b2: { value: mips[2][0].texture }, b3: { value: mips[3][0].texture }, b4: { value: mips[4][0].texture }, ex: { value: day ? 0.8 : 1.5 } });
  const pass = (m, src, dst) => { quad.material = m; m.uniforms.t.value = src; renderer.setRenderTarget(dst); renderer.render(qs, qc); };
  const dir = new THREE.Vector3(-0.5, 0.8, 0.35).normalize(), f = new THREE.Vector3();
  const api = { hemi, key, fin, exposure: v => { fin.uniforms.ex.value = v; }, calls: 0, tris: 0 };
  R.render = fr => {
    R.shared.uTime.value = fr.time;
    camera.getWorldDirection(f); f.multiplyScalar(40).add(camera.position); f.y = Math.max(0, f.y * 0.5);
    key.target.position.copy(f); key.position.copy(f).addScaledVector(dir, 200);
    const near = decl.map(d => [Math.hypot(d.pos[0] - camera.position.x, d.pos[1] - camera.position.y, d.pos[2] - camera.position.z) / (d.range || 10) - (d.priority || 0), d]).sort((a, b) => a[0] - b[0]);
    pool.forEach((l, i) => { const d = near[i]?.[1]; if (!d || day) { l.intensity = 0; return; } l.position.set(...d.pos); l.color.set(d.color); l.intensity = d.intensity; l.distance = d.range; });
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    api.calls = renderer.info.render.calls; api.tris = renderer.info.render.triangles;
    let src = rt.texture;
    mips.forEach(([a, b], i) => { down.uniforms.th.value = i ? 0 : 0.9; pass(down, src, a);
      blur.uniforms.px.value.set(1 / a.width, 0); pass(blur, a.texture, b); blur.uniforms.px.value.set(0, 1 / a.height); pass(blur, b.texture, a); src = a.texture; });
    pass(fin, rt.texture, null);
  };
  R.stats = () => ({ calls: api.calls, tris: api.tris });
  return api;
}
