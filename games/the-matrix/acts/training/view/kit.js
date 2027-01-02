// Shared runtime for the training set views.
// Everything a view creates lives under `root`, and all transient state is read each frame from
// props and the beat-scoped channel object (see ../lib.js `ch`), so views can be cached and resumed.
import * as THREE from '../../../vendor/three.module.min.js';
import { RoomEnvironment } from '../../../vendor/addons/environments/RoomEnvironment.js';
import * as TX from './tex.js';
import { peek } from '../lib.js';

let fallback = null;
// True while gfx/ is still the engine skeleton's stand-in renderer.
export function isFallback(R) {
  if (fallback === null) fallback = !R.stashSet && String(R.loadModel).includes('root.userData.gltf = g');
  return fallback;
}
export const fxFallback = V => !V.fx?.rubber;

let envTex = null;
function roomEnv(R) { if (!envTex) { const p = new THREE.PMREMGenerator(R.renderer); envTex = p.fromScene(new RoomEnvironment(), 0.04).texture; p.dispose(); } return envTex; }

export function screenMat(k = 1.3, tint) {
  const m = new THREE.MeshBasicMaterial({ map: TX.screenAtlas(tint), color: new THREE.Color(k, k, k) });
  m.userData.base = k; return m;
}

export async function stage(ctx, name, o = {}) {
  const { V, R, root, def, variant, q } = ctx;
  const fb = isFallback(R);
  const S = { V, R, root, def, variant, q, fb, g: ctx.g, t: 0, lights: [], emis: {}, mats: {}, nodes: {}, ups: [], resets: [], props: {}, own: [], dim: def.env?.dim ?? 1, power: 1 };
  S.ext = {};
  S.ch = () => { const c = peek(S.g); return S.hasExt ? Object.assign(S.mix ||= {}, S.ext, c) : c; };
  S.add = (obj, parent = root) => { parent.add(obj); return obj; };
  S.keep = x => { S.own.push(x); return x; };
  S.on = f => { S.ups.push(f); return f; };
  S.onReset = f => { S.resets.push(f); };

  S.load = async (n, parent = root) => {
    const path = `assets/training/${n}.glb`;
    const src = await V.assets.gltf(path);
    let model;
    if (fb) {
      model = src.scene.clone(true);
      model.traverse(c => { if (!c.isMesh) return; const m = c.material; if (m.name.startsWith('lib_')) c.material = TX.fallbackMaterial(m.name.slice(4).split('__')[0], m.userData); c.castShadow = !c.userData.noshadow && !c.parent?.userData.noshadow; c.receiveShadow = true; });
    } else model = await R.loadModel(path);
    model.traverse(c => {
      if (c.name) S.nodes[c.name] ||= c;
      if (!c.isMesh) return;
      const nm = c.material.name || '';
      if (nm.startsWith('rt_')) {
        const key = nm.slice(3).split('.')[0];
        S.mats[key] ||= S.keep(o.rt?.[key]?.(S) || (key === 'screen' ? screenMat() : key === 'plaque' ? new THREE.MeshStandardMaterial({ map: TX.plaqueTex(), roughness: .4, metalness: .6 }) : new THREE.MeshStandardMaterial({ color: 0x444444 })));
        c.material = S.mats[key]; c.castShadow = false;
      } else if (nm.startsWith('em_')) {
        const key = nm.slice(3).split('.')[0];
        if (!S.emis[key]) { const e = c.material, col = e.emissive.clone(), k = e.emissiveIntensity || 1; S.emis[key] = S.keep(new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(k) })); S.emis[key].userData = { col, k }; }
        c.material = S.emis[key]; c.castShadow = false;
      } else if (nm.startsWith('ds_')) c.material.side = THREE.DoubleSide;
    });
    if (parent) parent.add(model);
    return model;
  };
  S.node = n => S.nodes[n] || S.nodes[THREE.PropertyBinding.sanitizeNodeName(n)];
  S.glow = (key, f) => { const m = S.emis[key]; if (m) m.color.copy(m.userData.col).multiplyScalar(m.userData.k * f); };
  S.tintGlow = (key, col) => { const m = S.emis[key]; if (m) { m.userData.col.set(col); S.glow(key, 1); } };

  // Bind a prototype node to every prop of a kind.
  S.bind = (kind, proto, fn) => {
    const p = S.node(proto); if (!p) return;
    p.removeFromParent();
    for (const [id, d] of Object.entries(def.props || {})) if (d && d.kind === kind) { const c = p.clone(true); c.name = 'p_' + id; c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); root.add(c); S.props[id] = c; fn?.(c, id, d); }
    return p;
  };
  // Move a fixed node into a pivot at the prop's position.
  S.pivot = (id, nodeName = 'prop_' + id) => {
    const n = S.node(nodeName), d = def.props?.[id]; if (!n || !d) return null;
    const g = new THREE.Group(); g.position.fromArray(d.pos); g.rotation.y = d.yaw || 0; root.add(g); g.updateMatrixWorld(true); g.attach(n); S.props[id] = g; return g;
  };

  // ---------------------------------------------------------- lighting
  S.light = (pos, color = 0xffffff, intensity = 10, range = 12, x = {}) => {
    if (S.lights.length >= Math.max(2, q.lights || 4) && !x.force) return null;
    let l;
    if (fb) {
      l = x.target ? new THREE.SpotLight(color, intensity, range, x.angle ?? 0.7, x.penumbra ?? 0.6, 1.6) : new THREE.PointLight(color, intensity, range, 1.6);
      l.position.fromArray(pos); root.add(l);
      if (x.target) { l.target.position.fromArray(x.target); root.add(l.target); }
      if (x.shadow && q.shadows) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; l.shadow.normalBias = 0.03; }
    } else {
      l = R.addLight({ type: x.target ? 'spot' : 'point', pos, target: x.target, color, intensity, range, angle: x.angle ?? 0.7, shadow: !!x.shadow, parent: root });
      if (l?.isObject3D && !l.parent) root.add(l);
    }
    if (!l) return null;
    const e = { l, base: l.intensity ?? intensity, k: 1, ...x, set(k) { e.k = k; if ('intensity' in l) l.intensity = e.base * k; } };
    S.lights.push(e); return e;
  };
  // Ambient rig used only with the stand-in renderer; gfx lights sets from `env`.
  S.ambient = ({ sky = 0x8899aa, ground = 0x222222, hemi = 0.8, env = 0.4, sun = null, bg = null, fog = null } = {}) => {
    if (!fb) return;
    const apply = () => {
      for (const c of R.scene.children) if (c.isLight) { c.userData.tv ??= c.intensity; c.intensity = 0; c.userData.tvv ??= c.visible; c.visible = false; }
      R.scene.environment = roomEnv(R); R.scene.environmentIntensity = env * S.power;
      if (bg !== null) R.scene.background = new THREE.Color(bg);
      R.scene.fog = fog ? new THREE.FogExp2(fog[0], fog[1]) : null;
    };
    const h = new THREE.HemisphereLight(sky, ground, hemi); root.add(h); S.hemi = h; S.hemiBase = hemi;
    if (sun) {
      const d = new THREE.DirectionalLight(sun.color ?? 0xffffff, sun.i ?? 2), c = new THREE.Vector3(...(sun.at || [0, 0, 0])), r = sun.r ?? 14;
      d.position.copy(c).addScaledVector(new THREE.Vector3(...sun.dir).normalize(), r * 2); d.target.position.copy(c);
      Object.assign(d.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.5, far: r * 5 });
      if (q.shadows && sun.shadow !== false) { d.castShadow = true; d.shadow.mapSize.set(2048, 2048); d.shadow.bias = -0.0005; d.shadow.normalBias = 0.04; }
      root.add(d, d.target); S.sun = d;
    }
    apply(); S.reapply = apply;
    S.on(() => { if (R.scene.environment !== envTex || R.scene.children.some(c => c.isLight && c.visible)) apply(); });
    S.cleanup = () => { for (const c of R.scene.children) if (c.isLight && c.userData.tv !== undefined) { c.intensity = c.userData.tv; c.visible = c.userData.tvv; delete c.userData.tv; delete c.userData.tvv; } R.scene.environment = null; R.scene.fog = null; };
  };
  S.setPower = p => { S.power = p; for (const e of S.lights) if (!e.fixed) e.set(p); for (const k in S.emis) if (!S.emis[k].userData.fixed) S.glow(k, 0.08 + 0.92 * p); if (S.hemi) { S.hemi.intensity = S.hemiBase * (0.2 + 0.8 * p); R.scene.environmentIntensity = (S.envBase ??= R.scene.environmentIntensity) * (0.15 + 0.85 * p); } };

  // ---------------------------------------------------------- dressing helpers
  S.sprite = (pos, color, size, opacity = 0.5, parent = root) => {
    const m = S.keep(new THREE.SpriteMaterial({ map: TX.glowTex(), color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    const s = new THREE.Sprite(m); s.position.fromArray(pos); s.scale.setScalar(size); s.userData.o = opacity; parent.add(s); return s;
  };
  S.blob = (pos, sx, sz = sx, opacity = 0.6, parent = root, yaw = 0) => {
    const m = new THREE.Mesh(TX.once('plane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), TX.once('blobm' + opacity, () => new THREE.MeshBasicMaterial({ map: TX.blobTex(), transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    m.position.set(pos[0], pos[1] + 0.02, pos[2]); m.scale.set(sx, 1, sz); m.rotation.y = yaw; m.renderOrder = 1; parent.add(m); return m;
  };
  // Soft additive shaft from a to b.
  S.shaft = (a, b, w0, w1, color, opacity = 0.12, n = 3) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const g = new THREE.Group(); g.position.copy(A); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize());
    const geo = S.keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute([-w0 / 2, 0, 0, w0 / 2, 0, 0, w1 / 2, -L, 0, -w1 / 2, -L, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); geo.setIndex([0, 2, 1, 0, 3, 2]);
    const m = S.keep(new THREE.MeshBasicMaterial({ map: TX.beamTex(), color, opacity, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    for (let i = 0; i < n; i++) { const p = new THREE.Mesh(geo, m); p.rotation.y = i * Math.PI / n; g.add(p); }
    g.userData.mat = m; g.userData.o = opacity; root.add(g); return g;
  };
  S.motes = (center, size, n = 200, color = 0xffffff, sz = 0.02, opacity = 0.5) => {
    if (!fxFallback(V) && def.emitters?.some(e => e.fx === 'dust_motes')) return null;
    n = Math.round(n * (q.particles ?? 1)); if (!n) return null;
    const r = TX.rng(n), a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = center[i % 3] + (r() - .5) * size[i % 3];
    const geo = S.keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const p = new THREE.Points(geo, S.keep(new THREE.PointsMaterial({ map: TX.glowTex(), color, size: sz * 2, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    root.add(p); S.on(() => { p.position.set(Math.sin(S.t * .1) * .3, Math.sin(S.t * .13) * .2, Math.cos(S.t * .08) * .3); }); return p;
  };
  S.haze = (list, color, opacity = 0.1) => {
    if (!q.detail) return [];
    return list.map(([x, y, z, s], i) => { const m = S.keep(new THREE.SpriteMaterial({ map: TX.puffTex(), color, opacity, transparent: true, depthWrite: false, rotation: i })); const sp = new THREE.Sprite(m); sp.position.set(x, y, z); sp.scale.setScalar(s); root.add(sp); S.on(() => { m.rotation = i + S.t * 0.02; }); return sp; });
  };
  // Gradient sky dome with optional drifting cloud layer.
  S.sky = ({ top = 0x223344, mid = 0x667788, bottom = 0x111111, cloud = 0x000000, cover = 0, scale = 1, speed = 0.01, sunDir = [0, 1, 0], sunCol = 0x000000, r = 900 } = {}) => {
    const u = { top: { value: new THREE.Color(top) }, mid: { value: new THREE.Color(mid) }, bot: { value: new THREE.Color(bottom) }, cl: { value: new THREE.Color(cloud) }, cover: { value: cover }, sc: { value: scale }, t: { value: 0 }, flash: { value: 0 }, fdir: { value: new THREE.Vector3(0, .3, 1) }, fcol: { value: new THREE.Color(0x99bbff) }, sd: { value: new THREE.Vector3(...sunDir).normalize() }, scol: { value: new THREE.Color(sunCol) }, tex: { value: TX.cloudTex() } };
    const m = S.keep(new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `uniform vec3 top,mid,bot,cl,fdir,fcol,sd,scol; uniform float cover,sc,t,flash; uniform sampler2D tex; varying vec3 vD;
      void main(){ vec3 d=normalize(vD); float h=d.y; vec3 c=h>0.?mix(mid,top,pow(h,.55)):mix(mid,bot,pow(min(1.,-h*3.),.6));
        float s=max(dot(d,sd),0.); c+=scol*(pow(s,8.)*.4+pow(s,200.));
        if(cover>0.&&h>0.){ vec2 uv=d.xz/(h+.12)*sc*.25; float n=texture2D(tex,uv+vec2(t,t*.3)).r*.6+texture2D(tex,uv*2.7-vec2(t*1.7,0.)).r*.4;
          float a=smoothstep(1.-cover,1.35-cover,n)*smoothstep(0.,.18,h); float f=flash*pow(max(dot(d,normalize(fdir)),0.),6.);
          c=mix(c,cl*(.5+n)+fcol*f*(.4+n*1.5),a); c+=fcol*f*.25; }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    const mesh = new THREE.Mesh(S.keep(new THREE.SphereGeometry(r, 32, 16)), m); mesh.frustumCulled = false; mesh.renderOrder = -10; root.add(mesh);
    S.on(dt => { u.t.value += dt * speed; mesh.position.copy(R.camera.position); });
    return u;
  };

  if (name) S.model = await S.load(name);

  let gen = -1, last = {};
  const reset = () => { S.ext = {}; S.mix = {}; S.hasExt = false; last = {}; for (const f of S.resets) f(); };
  // A finished or failed beat keeps its look on screen until the next one starts.
  const held = g => g.state === 'done' || g.state === 'failed' || g.state === 'error';
  const sync = g => { S.g = g; if (g.gen !== gen && !held(g)) { gen = g.gen; reset(); } };
  S.done = (x = {}) => ({
    cache: true, noPlaceholders: true, props: S.props, S,
    update(dt, rdt, g) { S.t += dt; sync(g); const c = held(g) ? last : (last = S.ch()); for (const f of S.ups) f(dt, rdt, g, c); },
    resume(g) { S.g = g; gen = g.gen; S.reapply?.(); reset(); last = S.ch(); for (const f of S.ups) f(0, 0, g, last); },
    prop: p => S.makeProp?.(p) || (p.kind === 'none' ? new THREE.Group() : null),
    dispose() { S.cleanup?.(); for (const d of S.own) d.dispose?.(); },
    ...x,
    // Hook calls arrive before the frame's update, so drop the previous beat's state first.
    hooks: { set(a) { sync(V.g || S.g); if (a) { Object.assign(S.ext, a); S.hasExt = true; } else reset(); }, ...x.hooks },
  });
  return S;
}
export { THREE, TX };

// Instance a prototype node at many transforms: [{p:[x,y,z], yaw, s, rx, rz}]
export function instances(S, proto, list, o = {}) {
  const node = typeof proto === 'string' ? S.node(proto) : proto; if (!node) return new THREE.Group();
  node.removeFromParent(); node.position.set(0, 0, 0); node.updateMatrixWorld(true);
  const g = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const mats = list.map(t => { e.set(t.rx || 0, t.yaw || 0, t.rz || 0, 'YXZ'); q.setFromEuler(e); const k = t.s ?? 1; Array.isArray(k) ? s.fromArray(k) : s.setScalar(k); return new THREE.Matrix4().compose(p.fromArray(t.p), q, s); });
  node.traverse(c => {
    if (!c.isMesh) return;
    const im = new THREE.InstancedMesh(c.geometry, c.material, list.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m4.multiplyMatrices(m, c.matrixWorld)));
    im.castShadow = !!o.shadow; im.receiveShadow = o.receive ?? true; im.computeBoundingSphere();
    g.add(im); S.keep(im);
  });
  if (o.parent !== null) (o.parent || S.root).add(g);
  return g;
}

// Jagged lightning bolt that flashes when ch.bolt changes.
export function lightning(S, o = {}) {
  const geo = S.keep(new THREE.BufferGeometry()), N = 24, pos = new Float32Array(N * 6 * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = S.keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(o.color ?? 0xbfd8ff).multiplyScalar(4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; S.root.add(mesh);
  const light = o.light; let seen, t = 9; const fk = S.V.settings?.flash ?? 1;
  const strike = (x, y0, y1, z, w = 1.5) => {
    let px = x, pz = z;
    for (let i = 0; i < N; i++) {
      const ya = y0 + (y1 - y0) * i / N, yb = y0 + (y1 - y0) * (i + 1) / N, nx = px + (Math.random() - .5) * (y0 - y1) * 0.08, nz = pz + (Math.random() - .5) * w * 4;
      pos.set([px - w, ya, pz, px + w, ya, pz, nx + w, yb, nz, px - w, ya, pz, nx + w, yb, nz, nx - w, yb, nz], i * 18); px = nx; pz = nz;
    }
    geo.attributes.position.needsUpdate = true; t = 0;
    if (!fxFallback(S.V)) S.V.fx.spawn('lightning', { pos: [x, y0, z], to: [px, y1, pz], scale: 3, screen: false });
    if (o.sky) o.sky.fdir.value.set(x - S.R.camera.position.x, (y0 - S.R.camera.position.y) * 0.6, z - S.R.camera.position.z).normalize();
  };
  S.onReset(() => { t = 9; seen = undefined; });
  S.on((dt, rdt, g, c) => {
    if (c.bolt !== undefined && c.bolt !== seen) { seen = c.bolt; const b = o.where(c, S.R.camera.position); strike(...b); }
    t += dt; const k = t < 0.6 ? Math.max(0, 1 - t / 0.6) * (0.6 + 0.4 * Math.sin(t * 60)) : 0;
    mesh.visible = k > 0.05 && fxFallback(S.V); mat.opacity = k;
    if (o.sky) o.sky.flash.value = k * 1.5 * fk;
    if (light) light.set((o.base ?? 0) + k * fk);
  });
  return { strike };
}

// Animated liquid surface.
export function liquid(S, { w = 10, d = 10, seg = 32, color = 0x882244, glow = 0x000000, opacity = 0.85, amp = 0.03, freq = 3, circle = false, rough = 0.08 } = {}) {
  const geo = S.keep(circle ? new THREE.CircleGeometry(w / 2, seg) : new THREE.PlaneGeometry(w, d, seg, seg)); geo.rotateX(-Math.PI / 2);
  const u = { uT: { value: 0 }, uAmp: { value: amp }, uF: { value: freq } };
  const m = S.keep(new THREE.MeshStandardMaterial({ color, emissive: glow, roughness: rough, metalness: 0.2, transparent: opacity < 1, opacity, side: THREE.DoubleSide }));
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'uniform float uT,uAmp,uF;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += uAmp*(sin(position.x*uF+uT*1.7)+sin(position.z*uF*1.3-uT*1.3)+sin((position.x+position.z)*uF*2.1+uT*2.3)*.5);');
    sh.fragmentShader = 'uniform float uT,uF;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 wp=vViewPosition*uF*2.; normal=normalize(normal+vec3(sin(wp.x*3.+uT*2.+sin(wp.y*2.)),cos(wp.y*3.3-uT*1.6+sin(wp.x*1.7)),0.)*.12);');
  };
  m.customProgramCacheKey = () => 'tr-liquid';
  const mesh = new THREE.Mesh(geo, m); S.root.add(mesh); S.on(dt => { u.uT.value += dt; }); mesh.userData.u = u;
  return mesh;
}

// Storm sky of the machine world.
export const stormSky = (S, o = {}) => S.sky({ top: 0x26302c, mid: 0x4a5650, bottom: 0x1a2020, cloud: 0x10140f, cover: 0.95, scale: 1.0, speed: 0.02, sunDir: [0.3, 0.35, 1], sunCol: 0x283030, ...o });

// Drifting ash or embers around the camera.
export function drift(S, n = 500, color = 0x999999, size = 0.05, box = 30, vel = [1, -0.5, 0.3], add = false) {
  n = Math.round(n * (S.q.particles ?? 1)); if (!n) return;
  const r = TX.rng(n + 1), a = new Float32Array(n * 3).map(() => r() * box);
  const geo = S.keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const p = new THREE.Points(geo, S.keep(new THREE.PointsMaterial({ map: TX.glowTex(), color, size: size * 2, transparent: true, opacity: 0.7, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })));
  p.frustumCulled = false; S.root.add(p);
  S.on(dt => { const c = S.R.camera.position; p.position.set(c.x - box / 2, c.y - box / 2, c.z - box / 2); for (let i = 0; i < n * 3; i++) { const j = i % 3; a[i] = (a[i] + vel[j] * dt * (0.6 + (i % 7) / 7) + box) % box; } geo.attributes.position.needsUpdate = true; });
  return p;
}
export const daySky = S => S.sky({ top: 0x8fa8a4, mid: 0xd4dcd2, bottom: 0x8a948c, cloud: 0xe8ece4, cover: 0.6, scale: 0.8, speed: 0.004, sunDir: [-0.4, 0.6, 0.5], sunCol: 0x403c30, r: 1500 });
