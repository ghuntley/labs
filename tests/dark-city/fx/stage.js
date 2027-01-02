// Test stage for the effects: wraps whatever renderer is present. With `hdr` and the
// placeholder renderer it adds a half-float target, bloom and an environment so that the
// path used by a full renderer is exercised too.
const G = '/games/dark-city/js/';

export async function makeStage(canvas, { q = 'high', hdr = false, msaa = 0, look = 'night', w = innerWidth, h = innerHeight, capture = true } = {}) {
  const [{ createRenderer }, { createFx }] = await Promise.all([import(G + 'gfx/index.js'), import(G + 'fx/index.js')]);
  const R = await createRenderer(canvas, { quality: q, capture, settings: { shake: 1, flash: 1, motion: 1 } });
  const T = R.THREE;
  R.resize(w, h);
  const placeholder = !R.geo && !R.batch;
  let post = null;
  if (hdr && placeholder) post = addPost(R, msaa);
  const fx = await createFx(R);
  const S = { R, T, fx, t: 0, post, placeholder, look, hooks: [] };
  S.setLook = (id, o) => { S.look = id; const p = R.setLook(id, o); post?.look(id); if (placeholder) fx.setEnv({ look: id }); return p; };
  S.step = (n = 1, dt = 1 / 30, draw = true) => {
    for (let i = 0; i < n; i++) { S.t += dt; for (const f of S.hooks) f(dt, S.t); fx.update(dt, R.camera); }
    if (draw) S.draw(dt);
    return fx.stats();
  };
  S.draw = dt => (post ? post.render() : R.render({ dt: dt || 1 / 30, time: S.t, post: {}, focus: S.focus || 6, aperture: 0, cut: S.cut }));
  S.cam = (p, at, fov = 50) => { R.camera.position.set(...p); R.camera.fov = fov; R.camera.near = 0.05; R.camera.far = 4000; R.camera.updateProjectionMatrix(); R.camera.lookAt(...at); R.camera.updateMatrixWorld(); };
  S.box = (w, h, d, x, y, z, mat = 'concrete', o) => { const m = R.box(w, h, d, typeof mat === 'string' ? R.material(mat, o) : mat); m.position.set(x, y, z); if (placeholder) m.castShadow = m.receiveShadow = true; m.userData.batch = true; R.world.add(m); if (post && typeof mat === 'string') post.dress(m, mat); return m; };
  S.cam = ((f) => (p, at, fov) => { S.focus = Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]); f(p, at, fov); })(S.cam);
  S.loose = (...a) => { const m = S.box(...a); m.userData.batch = false; m.userData.dynamic = true; return m; };
  S.reset = (id = 'night', interior = false, o = {}) => {
    fx.clear(); fx.setGround(null); S.hooks.length = 0; S.later = [];
    R.clearSet?.(); R.world.clear();
    R.beginSet?.({ id: 'fxtest', look: id, interior, bounds: interior ? [-6, -2, -6, 6, 6, 6] : [-40, -5, -40, 40, 40, 40], ...o });
    if (placeholder) S.setLook(id, o.lookOver); else S.look = id;
  };
  // run once the set is built and baked
  S.after = f => S.later.push(f);
  S.play = async (scene, t) => {
    const at = scene(S);
    R.batch?.(R.world); await R.ready?.(); await R.endSet?.();
    S.cut = true; S.step(1, 1 / 30, !placeholder); S.cut = false;
    for (const f of S.later) f();
    return S.step(Math.max(1, Math.round((t ?? at) * 30)));
  };
  return S;
}

function addPost(R, msaa) {
  const T = R.THREE, r = R.renderer, size = r.getDrawingBufferSize(new T.Vector2());
  const W = size.x, H = size.y;
  r.toneMapping = T.NoToneMapping; r.shadowMap.type = T.PCFSoftShadowMap;
  const rt = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, samples: msaa, depthTexture: new T.DepthTexture(W, H, T.UnsignedIntType) });
  const mk = k => new T.WebGLRenderTarget(W >> k, H >> k, { type: T.HalfFloatType, depthBuffer: false });
  const mips = [1, 2, 3, 4, 5].map(mk);
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)), sc = new T.Scene(); sc.add(quad); quad.frustumCulled = false;
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const M = (fs, u, add) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform vec2 px;' + fs, uniforms: { t: { value: null }, px: { value: new T.Vector2() }, ...u }, depthTest: false, depthWrite: false, blending: add ? T.AdditiveBlending : T.NoBlending, transparent: !!add });
  const down = M('uniform float thr; void main(){ vec3 c = (texture2D(t, vUv + px*vec2(-1,-1)).rgb + texture2D(t, vUv + px*vec2(1,-1)).rgb + texture2D(t, vUv + px*vec2(-1,1)).rgb + texture2D(t, vUv + px*vec2(1,1)).rgb)*.25; c = min(c, vec3(40.)); if (thr>0.) c *= max(0., max(c.r,max(c.g,c.b)) - thr) / max(max(c.r,max(c.g,c.b)), 1e-3); gl_FragColor = vec4(c,1.); }', { thr: { value: 0 } });
  const up = M('void main(){ vec3 c = vec3(0.); for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) c += texture2D(t, vUv + px*vec2(i,j)).rgb; gl_FragColor = vec4(c/9.,1.); }', {}, true);
  const comp = M(`uniform sampler2D b; uniform float ex;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec3 c = texture2D(t,vUv).rgb + texture2D(b,vUv).rgb*.06; c = aces(c*ex); vec2 q=vUv-.5; c *= 1.-dot(q,q)*.6; gl_FragColor = vec4(pow(c, vec3(1./2.2)),1.); }`, { b: { value: mips[0].texture }, ex: { value: 1 } });
  const pass = (m, src, dst) => { quad.material = m; m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); r.setRenderTarget(dst); r.render(sc, cam); };

  // sky dome and matching environment
  const skyU = { top: { value: new T.Color() }, hor: { value: new T.Color() }, sun: { value: new T.Vector3(0, 1, 0) }, sunC: { value: new T.Color() }, cl: { value: 0 } };
  const skyM = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 top, hor, sun, sunC; uniform float cl; varying vec3 vD;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.); vec3 c = mix(hor, top, pow(y, .5));
 float s = max(dot(d, sun), 0.); c += sunC*(pow(s, 12.)*.2 + pow(s, 2000.)*30.);
 if (d.y > 0.) { vec2 p = d.xz/(d.y+.08)*1.5; float f = n(p)*.5+n(p*2.3)*.3+n(p*5.1)*.2; c = mix(c, mix(hor, sunC*.5+hor, .5), smoothstep(.5,.8,f)*cl*smoothstep(0.,.15,d.y)); }
 if (d.y < 0.) c = hor*.3; gl_FragColor = vec4(c,1.); }` });
  const sky = new T.Mesh(new T.SphereGeometry(3000, 32, 16), skyM); sky.renderOrder = -100; sky.frustumCulled = false; R.scene.add(sky);
  const pm = new T.PMREMGenerator(r);
  let key, hemi; R.scene.traverse(o => { if (o.isDirectionalLight) key = o; if (o.isHemisphereLight) hemi = o; });
  const LOOK = {
    night: { top: [0.008, 0.012, 0.018], hor: [0.035, 0.045, 0.045], sun: [0.3, 0.6, -0.5], sc: [0.5, 0.65, 0.8], ki: 0.35, fog: 0.015, ex: 1.3, env: 1.5 },
    underworld: { top: [0.0, 0.02, 0.03], hor: [0.02, 0.08, 0.1], sun: [0.2, 0.9, 0.3], sc: [0.3, 0.7, 0.9], ki: 0.8, fog: 0.015, ex: 1.5, env: 1 },
    interior: { top: [0.12, 0.1, 0.08], hor: [0.08, 0.07, 0.05], sun: [0.5, 0.8, 0.4], sc: [1, 0.85, 0.65], ki: 1.2, fog: 0.004, ex: 1.4, env: 1.5 },
    bath: { top: [0.2, 0.24, 0.22], hor: [0.08, 0.1, 0.09], sun: [0.3, 0.9, 0.3], sc: [0.9, 1, 0.95], ki: 0.8, fog: 0.004, ex: 1.0, env: 1.0 },
    dawn: { top: [0.06, 0.16, 0.42], hor: [0.85, 0.5, 0.3], sun: [-0.25, 0.14, -1], sc: [1, 0.62, 0.35], ki: 3, fog: 0.0005, ex: 0.8, env: 0.8, cl: 0.6 },
    day: { top: [0.1, 0.28, 0.7], hor: [0.6, 0.75, 0.9], sun: [0.3, 0.5, -0.8], sc: [1, 0.95, 0.85], ki: 3.2, fog: 0.0004, ex: 0.9, env: 1, cl: 0.8 },
  };
  const cache = {};
  const texCache = {};
  function pattern(kind) {
    if (texCache[kind]) return texCache[kind];
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    let s = 7; const rn = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.fillStyle = '#bbb'; g.fillRect(0, 0, 256, 256);
    const rows = /brick/.test(kind) ? 16 : /tile|checker/.test(kind) ? 8 : /wood|floor/.test(kind) ? 8 : 4, cols = /brick/.test(kind) ? 6 : /tile|checker/.test(kind) ? 8 : /wood|floor/.test(kind) ? 1 : 4;
    for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) {
      const v = 150 + rn() * 90 | 0; g.fillStyle = `rgb(${v},${v},${v})`;
      const off = /brick|cobble/.test(kind) && j % 2 ? 0.5 : 0;
      g.fillRect((i + off) * 256 / cols + 1.5, j * 256 / rows + 1.5, 256 / cols - 3, 256 / rows - 3);
    }
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${rn() * 0.12})`; g.fillRect(rn() * 256, rn() * 256, 3, 3); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return (texCache[kind] = t);
  }
  const api = {
    rt, sunOff: new T.Vector3(),
    look(id) {
      const L = LOOK[id] || LOOK.night;
      skyU.top.value.setRGB(...L.top); skyU.hor.value.setRGB(...L.hor); skyU.sun.value.set(...L.sun).normalize(); skyU.sunC.value.setRGB(...L.sc).multiplyScalar(L.ki * 0.5); skyU.cl.value = L.cl || 0;
      R.scene.background = null; R.scene.fog = new T.FogExp2(new T.Color().setRGB(...L.hor), L.fog);
      key.color.setRGB(...L.sc); key.intensity = L.ki; hemi.intensity = 0.3; api.sunOff.copy(skyU.sun.value).multiplyScalar(60);
      if (!cache[id]) { const s2 = new T.Scene(), m2 = new T.Mesh(sky.geometry, skyM); s2.add(m2); cache[id] = pm.fromScene(s2, 0.02, 1, 5000).texture; }
      R.scene.environment = cache[id]; R.scene.environmentIntensity = L.env; comp.uniforms.ex.value = L.ex; R.exposure = L.ex;
    },
    dress(m, kind) {
      if (/glass|iron|steel|brass|chrome|porcelain|sand/.test(kind)) return;
      const g = m.geometry, p = g.parameters; if (!p || !g.attributes.uv) return;
      const mat = m.material.clone(); mat.map = pattern(kind); mat.color.lerp(new T.Color(0.2, 0.2, 0.2), 0.35).multiplyScalar(1.3); m.material = mat;
      const uv = g.attributes.uv, dims = [[p.depth, p.height], [p.depth, p.height], [p.width, p.depth], [p.width, p.depth], [p.width, p.height], [p.width, p.height]];
      if (uv.count === 24) for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) uv.setXY(f * 4 + i, uv.getX(f * 4 + i) * dims[f][0] / 1.5, uv.getY(f * 4 + i) * dims[f][1] / 1.5);
    },
    render() {
      const c = R.camera.position; sky.position.copy(c);
      key.target.position.set(c.x, 0, c.z); key.position.copy(key.target.position).add(api.sunOff);
      r.setRenderTarget(rt); r.clear(); r.render(R.scene, R.camera);
      let src = rt; mips.forEach((m, i) => { down.uniforms.thr.value = i ? 0 : 1.0; pass(down, src, m); src = m; });
      r.autoClear = false; for (let i = mips.length - 1; i > 0; i--) pass(up, mips[i], mips[i - 1]); r.autoClear = true;
      pass(comp, rt, null);
    },
  };
  return api;
}
