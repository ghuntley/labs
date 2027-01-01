// Shared scenery builders handed to each habitat.
import * as THREE from 'three';
import { Batch, V, mat4, sheet, merge, rbox, boxG, cylG, sphG, tube, lathe, rock, shared, scaleUV, tint, fbm3 } from './geo.js';
import { pbr, tex, noiseTex, waterNormal, softDot, canvas, ctex, once } from './tex.js';
import { G, patch, makeSky, bakeEnv } from './atmos.js';
import { floraAtlas } from './flora.js';
import { rng } from './tuning.js';
import { inside, inZone, HALF } from './layout.js';

export class Kit {
  constructor(L, renderer, q) {
    this.L = L; this.renderer = renderer; this.q = q;
    this.scene = new THREE.Group();
    this.b = new Batch();
    this.r = rng(4242 + L.index);
    this.updaters = [];
    this.mats = {};
    this.own = [];
    this.density = q.density;
  }
  n(k) { return Math.max(1, Math.round(k * this.density)); }
  rand(a = 0, b = 1) { return a + (b - a) * this.r(); }
  pick(a) { return a[Math.floor(this.r() * a.length)]; }
  // Cached per-habitat material.
  mat(key, make) { return (this.mats[key] ||= this.track(make())); }
  track(m) { this.own.push(m); return m; }
  pbr(name, o = {}, p = {}, u) {
    const m = pbr(name, o);
    if (this.q.lite) { m.normalMap = m.roughnessMap = m.aoMap = null; m.roughness = name === 'metal' ? 0.4 : 0.75; }
    return this.track(patch(m, p, u));
  }
  std(o = {}, p = {}, u) { return this.track(patch(new THREE.MeshStandardMaterial({ roughness: 0.6, ...o }), p, u)); }
  // Vertex-coloured workhorse materials.
  vc(key = 'matte', o = {}) { return this.mat('vc' + key, () => this.std({ vertexColors: true, roughness: 0.7, ...o })); }
  phys(o = {}, p = {}) {
    if (this.q.shadow < 2048) { const { clearcoat, clearcoatRoughness, iridescence, iridescenceIOR, sheen, sheenColor, sheenRoughness, transmission, thickness, ior, ...rest } = o; return this.std(rest, p); }
    return this.track(patch(new THREE.MeshPhysicalMaterial({ roughness: 0.4, ...o }), p));
  }
  glow(color, k = 3, o = {}) { return this.track(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), ...o })); }
  leafMat(o = {}) {
    return this.track(patch(new THREE.MeshStandardMaterial({ map: floraAtlas(), alphaTest: 0.45, alphaToCoverage: this.q.msaa > 0, side: THREE.DoubleSide, roughness: 0.62, vertexColors: true, ...(o.color ? { color: o.color } : {}) }),
      { wind: o.wind ?? 0.5, atlas: 1, flutter: o.flutter ?? 0.06, trans: o.trans ?? 0.5, soft: true, push: o.push, fade: o.fade ?? 5, cut: (o.fade ?? 5) > 1, ...(o.windH ? { windH: o.windH } : {}) }));
  }
  add(mat, g, m, color, o) { return this.b.add(mat, g, m, color, o); }
  mesh(g, m, x = 0, y = 0, z = 0, cast = true) {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; this.scene.add(o); return o;
  }
  // Instanced scatter. fn(i) -> {m: Matrix4, c?: Color}
  scatter(g, mat, count, fn, { cast = true, recv = true } = {}) {
    const im = new THREE.InstancedMesh(g, mat, count);
    let k = 0;
    for (let i = 0; i < count; i++) { const it = fn(i); if (!it) continue; im.setMatrixAt(k, it.m); if (it.c) im.setColorAt(k, it.c); k++; }
    im.count = k; im.castShadow = cast; im.receiveShadow = recv;
    im.computeBoundingSphere();
    this.scene.add(im); this.own.push(g);
    return im;
  }
  free(x, z, pad = 2) {
    const L = this.L;
    for (const s of L.solids) if (s.kind !== 'sidewalk' && s.y0 < 6 && inside(s, x, z, pad)) return false;
    for (const q of [...L.water, ...L.snares]) if (inZone(q, x, z, pad)) return false;
    return Math.hypot(x - L.nest.x, z - L.nest.z) > 12 && Math.hypot(x - L.exit.x, z - L.exit.z) > 12;
  }
  onUpdate(fn) { this.updaters.push(fn); }

  // Lighting + atmosphere.
  light(o) {
    this.env = o;
    const d = V(...o.dir).normalize();
    G.uSunDir.value.copy(d);
    G.uSkySun.value.copy(o.skyDir ? V(...o.skyDir).normalize() : d);
    G.uSunCol.value.set(o.sun).multiplyScalar(o.sunI * 0.35);
    G.uFogSun.value.set(o.fogSun ?? o.sun);
    G.uFogP.value.set(...(o.fogP ?? [0.02, 0, 0.5, 0]));
    G.uCaustic.value = o.caustic ?? 0;
    G.uWind.value = o.wind ?? 1;
    const sun = (this.sun = new THREE.DirectionalLight(o.sun, o.sunI));
    const S = (this.shadowSpan = o.span ?? 70);
    if (this.q.shadow) {
      sun.castShadow = true; sun.shadow.mapSize.set(this.q.shadow, this.q.shadow);
      Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 10, far: 900 });
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.12; sun.shadow.radius = 2;
    }
    this.scene.add(sun, sun.target);
    this.follow(V(0, 0, 0));
    if (o.hemi) this.scene.add(new THREE.HemisphereLight(o.hemi[0], o.hemi[1], o.hemi[2]));
    this.sky = makeSky(o.sky); this.scene.add(this.sky);
    this.envRT = bakeEnv(this.renderer, this.sky, o.envCards ? o.envCards() : []);
    this.fog = new THREE.FogExp2(new THREE.Color(o.fog).multiplyScalar(o.fogK ?? 1), o.fogD);
    return sun;
  }
  follow(p) {
    // Snap the shadow frustum to texels to avoid shimmering.
    const d = G.uSunDir.value, S = this.shadowSpan;
    const texel = (2 * S) / (this.q.shadow || 1024);
    const right = V().crossVectors(V(0, 1, 0), d).normalize(), up = V().crossVectors(d, right);
    const a = Math.round(p.dot(right) / texel) * texel, b = Math.round(p.dot(up) / texel) * texel, c = p.dot(d);
    const ctr = V().addScaledVector(right, a).addScaledVector(up, b).addScaledVector(d, c);
    this.sun.target.position.copy(ctr);
    this.sun.position.copy(ctr).addScaledVector(d, 400);
    this.sun.target.updateMatrixWorld();
  }

  // Ground plane with vertex tint and optional height.
  ground(mat, size, seg, tile, { h, color, cx = 0, cz = 0 } = {}) {
    const g = sheet(seg, seg, (u, v, p) => { const x = cx + (u - 0.5) * size, z = cz + (v - 0.5) * size; p.set(x, h ? h(x, z) : 0, z); },
      { flip: true, color: color ? (u, v, c, p) => color(p.x, p.z, c, p.y) : undefined });
    const uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / tile, pos.getZ(i) / tile);
    mat.vertexColors = !!color;
    const m = this.mesh(g, mat, 0, 0, 0, false);
    return m;
  }

  // Soft volumetric beam: a camera-facing-ish crossed quad stack.
  beams(list, color, k = 0.12, dir) {
    if (this.q.lite) return null;
    const mat = this.track(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: G.uTime, uNoise: { value: noiseTex() }, uCol: { value: new THREE.Color(color).multiplyScalar(k) } },
      vertexShader: `attribute float aSeed; varying vec2 vUv; varying float vSeed; varying float vF; varying vec3 vW;
        void main(){ vUv=uv; vSeed=aSeed; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec3 n=normalize(mat3(modelMatrix)*normal); vec3 v=normalize(cameraPosition-w.xyz);
        vF = pow(abs(dot(n,v)),1.5)*smoothstep(8.,40.,length(cameraPosition-w.xyz)); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uTime; uniform sampler2D uNoise; uniform vec3 uCol; varying vec2 vUv; varying float vSeed; varying float vF;
        void main(){ float x = vUv.x*2.-1.; float edge = (1.-x*x); edge*=edge;
        float along = smoothstep(0.,.35,vUv.y)*smoothstep(1.,.55,vUv.y);
        float n = texture2D(uNoise, vec2(vUv.x*.35+vSeed, vSeed*.7+uTime*.01)).r; float n2 = texture2D(uNoise, vec2(vUv.x*1.3+vSeed*3., uTime*.02+vSeed)).g;
        float a = edge*along*vF*smoothstep(.25,.75,n)*(.5+n2);
        gl_FragColor = vec4(uCol*a, 1.); }`,
    }));
    const P = [], N = [], U = [], S = [], I = [];
    const d = dir ? V(...dir).normalize() : G.uSunDir.value;
    list.forEach(([x, y, z, w, len], i) => {
      const base = V(x, y, z), top = base.clone().addScaledVector(d, len);
      const a1 = V().crossVectors(d, V(0, 1, 0)); if (a1.lengthSq() < 1e-3) a1.set(1, 0, 0); a1.normalize();
      const a2 = V().crossVectors(d, a1);
      for (let j = 0; j < 3; j++) {
        const an = (j / 3) * Math.PI + i, ax = a1.clone().multiplyScalar(Math.cos(an)).addScaledVector(a2, Math.sin(an)), nn = V().crossVectors(d, ax);
        const o = P.length / 3;
        for (const [c, s, t, ww] of [[base, -1, 0, 1], [base, 1, 0, 1], [top, -1, 1, 0.7], [top, 1, 1, 0.7]]) {
          P.push(c.x + ax.x * s * w * ww, c.y + ax.y * s * w * ww, c.z + ax.z * s * w * ww); N.push(nn.x, nn.y, nn.z); U.push(s * 0.5 + 0.5, t); S.push(i * 0.137 + j * 0.31);
        }
        I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 5; this.scene.add(m);
    return m;
  }

  // Invisible leaf mask overhead that dapples the sunlight.
  dapple(cover = 0.4, scale = 1, y = 160) {
    if (!this.q.shadow) return;
    const t = once('dapple' + cover, () => {
      const [c, g] = canvas(512), r = rng(77);
      g.fillStyle = '#fff';
      const blobs = Math.round(cover * 60);
      for (let i = 0; i < blobs; i++) {
        const bx = r() * 512, by = r() * 512, br = 30 + r() * 60;
        for (let j = 0; j < 70; j++) {
          const a = r() * 6.283, d = Math.sqrt(r()) * br, x = bx + Math.cos(a) * d, yy = by + Math.sin(a) * d, s = 5 + r() * 9, rot = r() * 3;
          for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { if (x + ox < -20 || x + ox > 532 || yy + oy < -20 || yy + oy > 532) continue; g.beginPath(); g.ellipse(x + ox, yy + oy, s, s * 0.5, rot, 0, 7); g.fill(); }
        }
      }
      return ctex(c, false, true);
    });
    const g = new THREE.PlaneGeometry(900, 900).rotateX(Math.PI / 2); scaleUV(g, 3.2 / scale);
    const m = new THREE.Mesh(g, this.track(new THREE.MeshBasicMaterial({ alphaMap: null, map: t, alphaTest: 0.5, colorWrite: false, depthWrite: false, side: THREE.DoubleSide })));
    const d = G.uSunDir.value; m.position.set((d.x / d.y) * y, y, (d.z / d.y) * y);
    m.castShadow = true; m.receiveShadow = false; this.scene.add(m);
    this.onUpdate((dt, tm) => { m.position.x = (d.x / d.y) * y + Math.sin(tm * 0.4) * 1.5; });
  }

  // Drifting motes wrapped around the camera.
  motes(count, { color = 0xffffff, k = 1, size = 0.25, box = 80, drift = [0.5, 0.2, 0.3], opacity = 0.6, add = true } = {}) {
    const P = new Float32Array(count * 3), S = new Float32Array(count);
    for (let i = 0; i < count; i++) { P.set([this.r() * box, this.r() * box, this.r() * box], i * 3); S[i] = this.r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 1));
    const mat = this.track(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTime: G.uTime, uBox: { value: box }, uDrift: { value: V(...drift) }, uCol: { value: new THREE.Color(color).multiplyScalar(k) }, uSize: { value: size }, uScale: { value: 800 }, uOp: { value: opacity } },
      vertexShader: `attribute float aS; uniform float uTime,uBox,uSize,uScale; uniform vec3 uDrift; varying float vA;
        void main(){ vec3 p = position + uDrift*uTime*(.5+aS) + vec3(sin(uTime*.5+aS*40.), sin(uTime*.4+aS*17.), cos(uTime*.6+aS*29.))*1.5;
        p = mod(p - cameraPosition + uBox*.5, uBox) - uBox*.5; vec3 w = cameraPosition+p;
        vec4 mv = viewMatrix*vec4(w,1.); gl_Position = projectionMatrix*mv;
        float d = length(p); vA = smoothstep(uBox*.5,uBox*.3,d)*smoothstep(1.,5.,d)*(.5+.5*sin(uTime*2.+aS*90.))*step(0.,w.y);
        gl_PointSize = clamp(uSize*(.5+aS)*uScale/-mv.z, 1., 24.); }`,
      fragmentShader: `uniform vec3 uCol; uniform float uOp; varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,0.,d); gl_FragColor=vec4(uCol, a*a*vA*uOp); }`,
    }));
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 6; this.scene.add(pts);
    (this.points ||= []).push(mat);
    return pts;
  }

  // Rising or drifting puffs emitted from fixed points: steam, bubbles, sparks.
  // pts: [[x,y,z],...]; each emits `per` particles.
  puffs(pts, { per = 20, color = 0xffffff, k = 1, size = 1, grow = 1, rise = 10, spread = 2, life = 3, opacity = 0.6, add = true, ring = false, wobble = 1, drift = [0, 0] } = {}) {
    const n = pts.length * per, P = new Float32Array(n * 3), S = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { P.set(pts[i % pts.length], i * 3); S.set([this.r(), this.r(), this.r(), this.r()], i * 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 4));
    const mat = this.track(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTime: G.uTime, uCol: { value: new THREE.Color(color).multiplyScalar(k) }, uScale: { value: 800 }, uOp: { value: opacity }, uP: { value: new THREE.Vector4(size, grow, rise, spread) }, uQ: { value: new THREE.Vector4(life, wobble, drift[0], drift[1]) } },
      vertexShader: `attribute vec4 aS; uniform float uTime,uScale; uniform vec4 uP,uQ; varying float vA;
        void main(){ float t = fract(uTime/uQ.x*(.7+.6*aS.y)+aS.x); float a = aS.z*6.283;
        vec3 p = position + vec3(cos(a),0.,sin(a))*uP.w*sqrt(aS.w)*(.4+t);
        p.y += uP.z*t; p.x += sin(uTime*2.+aS.x*50.)*uQ.y*t + uQ.z*t; p.z += cos(uTime*1.7+aS.y*50.)*uQ.y*t + uQ.w*t;
        vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
        vA = smoothstep(0.,.12,t)*smoothstep(1.,.6,t)*smoothstep(1.,6.,-mv.z);
        gl_PointSize = min(uP.x*mix(1.,uP.y,t)*(.6+.8*aS.w)*uScale/max(-mv.z,.1), 400.); }`,
      fragmentShader: `uniform vec3 uCol; uniform float uOp; varying float vA; void main(){ vec2 q=gl_PointCoord-.5; float d=length(q)*2.; if(d>1.) discard;
        ${ring ? 'float a = smoothstep(.55,.9,d)*smoothstep(1.,.9,d)*.8 + .08 + smoothstep(.25,0.,length(q-vec2(-.15,-.15)));' : 'float a=1.-d; a*=a;'}
        gl_FragColor=vec4(uCol, a*vA*uOp); }`,
    }));
    const o = new THREE.Points(g, mat); o.frustumCulled = false; o.renderOrder = 6; this.scene.add(o);
    (this.points ||= []).push(mat);
    return o;
  }

  // Soft blob decals (contact shadows, glows) on the ground.
  sprite(color, k, size, x, y, z, opacity = 1) {
    const m = this.track(new THREE.SpriteMaterial({ map: softDot(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity, fog: false }));
    const s = new THREE.Sprite(m); s.scale.setScalar(size); s.position.set(x, y, z); this.scene.add(s); return s;
  }

  water(rx, rz, x, y, z, o = {}) {
    const g = new THREE.CircleGeometry(1, 48); g.rotateX(-Math.PI / 2); g.scale(rx, 1, rz);
    const nt = waterNormal();
    const mat = this.track(patch(new THREE.MeshStandardMaterial({ color: o.color ?? 0x0c1a14, roughness: o.rough ?? 0.06, metalness: o.metal ?? 0.0, transparent: true, opacity: o.opacity ?? 0.86, normalMap: nt, normalScale: new THREE.Vector2(o.ns ?? 0.25, o.ns ?? 0.25), envMapIntensity: o.env ?? 1.2 }), { key: 'water' + (o.scale ?? 1), caustic: false }));
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = sh => {
      prev(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `
        vec2 wuv = vWPos.xz*${(0.03 * (o.scale ?? 1)).toFixed(4)};
        vec3 wn = texture2D(normalMap, wuv+vec2(uTime*.02,uTime*.013)).xyz*2.-1.;
        wn += texture2D(normalMap, wuv*1.7-vec2(uTime*.017,-uTime*.01)).xyz*2.-1.;
        wn.xy *= normalScale; normal = normalize((viewMatrix*vec4(normalize(vec3(wn.x, 1., wn.y)),0.)).xyz);`);
    };
    const m = this.mesh(g, mat, x, y, z, false); m.renderOrder = 1;
    return m;
  }

  // Irregular ground decal for zones (stains, puddle rims, snares).
  blob(rx, rz, seed = 1, wob = 0.15, rings = 4) {
    const g = sheet(rings, 40, (u, v, p) => {
      const a = v * Math.PI * 2, e = 1 + (fbm3(Math.cos(a) * 1.5 + seed, Math.sin(a) * 1.5, seed, 2) - 0.5) * 2 * wob * 1.5;
      p.set(Math.cos(a) * rx * u * e, 0, Math.sin(a) * rz * u * e);
    }, { flip: true });
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / rx * 0.5 + 0.5, pos.getZ(i) / rz * 0.5 + 0.5);
    return g;
  }

  finish() {
    this.b.build(this.scene);
    return this;
  }
  update(dt, t, cam, focus) {
    for (const f of this.updaters) f(dt, t, cam, focus);
  }
  dispose() {
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
    for (const m of this.own) m.dispose?.();
    this.envRT?.dispose(); this.sky?.material.dispose();
    this.sun?.shadow.map?.dispose();
  }
}

// Baked contact occlusion under and around colliders, for ground vertex colours.
export function occlusion(L, x, z, y = 0) {
  let ao = 1;
  for (const s of L.solids) {
    if (s.kind === 'sidewalk' || s.kind === 'pad' || s.y1 <= y + 0.5) continue;
    let d;
    if (s.shape === 'cyl') d = Math.hypot(x - s.x, z - s.z) - s.r;
    else { const dx = Math.max(Math.abs(x - s.x) - s.hw, 0), dz = Math.max(Math.abs(z - s.z) - s.hd, 0); d = Math.hypot(dx, dz); if (inside(s, x, z)) d = -1; }
    const lift = s.y0 - y;
    const reach = Math.min(10, 3 + (s.y1 - s.y0) * 0.5);
    if (lift > 1) { if (d < 4) ao *= 1 - 0.4 * (1 - Math.max(0, d) / 4) * Math.max(0.3, 1 - lift / 30); continue; }
    if (d < reach) ao *= 0.45 + 0.55 * Math.min(1, Math.max(0, d) / reach) ** 0.6;
  }
  return Math.max(0.3, ao);
}
export { THREE, V, mat4, sheet, merge, rbox, boxG, cylG, sphG, tube, lathe, rock, shared, scaleUV, tint, fbm3, tex, canvas, ctex, once, noiseTex, G, patch, HALF };
