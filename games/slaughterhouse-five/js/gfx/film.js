// The late movie, run backwards. Bombers lift off tail first from an English airfield,
// fighters draw their bullets back, a burning city gives up its fires, and the
// formation comes home over the factories as colour returns.
import { THREE, tex } from './assets.js';
import { G, patch, pendingTex, kitMaterial } from './materials.js';
import { mesh, geometry } from './props.js';
import { FXU, glow, flames } from './fx.js';
import { clamp, lerp, smooth, rng } from '../../core/util.js';

const GROUND = -300, FIELD = 620, CITY = -400, WORKS = -1080;
const river = x => CITY - 150 + Math.sin(x * 0.004) * 70 + Math.sin(x * 0.011 + 1) * 18;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Where the lead bomber is at each point of the film.
function flight(p, out) {
  const z = lerp(FIELD + 120, WORKS + 150, p);
  const up = smooth((p - 0.03) / 0.24), down = smooth((p - 0.8) / 0.2);
  return out.set(Math.sin(p * 5) * 30, GROUND + 6 + up * 250 - down * 150, z);
}

/** Soft camera-facing cards whose place, size and strength are set each frame. */
class Puffs {
  constructor(n, add = false) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.C = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', this.A); g.setAttribute('aC', this.C); g.instanceCount = n; this.n = n; this.i = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uNoise: G.uNoise, uFogC: FXU.uFogC, uFogD: FXU.uFogD, uAdd: { value: add ? 1 : 0 } },
      vertexShader: `attribute vec4 aP, aC; uniform float uFogD; varying vec2 vU; varying vec4 vC; varying float vF, vS;
        void main(){ vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); float d = max(-mv.z, 0.1); vS = fract(aP.x * 0.013 + aP.z * 0.007);
          mv.xy += position.xy * aP.w; gl_Position = projectionMatrix * mv; vU = position.xy; vC = aC; vC.a *= smoothstep(aP.w * 0.3, aP.w * 1.5, d);
          vF = 1.0 - exp(-uFogD * uFogD * d * d); }`,
      fragmentShader: `uniform sampler2D uNoise; uniform vec3 uFogC; uniform float uAdd; varying vec2 vU; varying vec4 vC; varying float vF, vS;
        void main(){ float r = length(vU); vec2 q = vU * 0.22 + vS * 7.0; float n = texture2D(uNoise, q).r * 0.65 + texture2D(uNoise, q * 2.7).g * 0.35;
          float a = smoothstep(0.05, 0.9, (1.0 - r) * 1.3 + (n - 0.5) * 1.1) * smoothstep(1.0, 0.6, r) * vC.a;
          if (uAdd > 0.5) gl_FragColor = vec4(vC.rgb * a * (1.0 - vF * 0.6), 1.0);
          else gl_FragColor = vec4(mix(vC.rgb * (0.62 + 0.5 * (vU.y * 0.5 + 0.5) + (n - 0.5) * 0.7), uFogC, vF), a); }`,
    });
    this.obj = new THREE.Mesh(g, this.mat); this.obj.frustumCulled = false; this.obj.renderOrder = add ? 5 : 4;
  }
  put(x, y, z, s, r, g, b, a) { if (this.i >= this.n) return; this.A.setXYZW(this.i, x, y, z, s); this.C.setXYZW(this.i++, r, g, b, a); }
  end() { this.obj.geometry.instanceCount = this.i; this.A.needsUpdate = this.C.needsUpdate = true; this.i = 0; }
  dispose() { this.mat.dispose(); this.obj.geometry.dispose(); }
}

function land(own) {
  const g = new THREE.PlaneGeometry(9000, 9000); g.rotateX(-Math.PI / 2);
  const u = { tA: { value: G.uNoise.value }, uBurn: { value: 1 } };
  pendingTex.push(tex('t_aerial').then(t => { u.tA.value = t; }).catch(() => {}));
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
    key: 'filmland', uniforms: u,
    fhead: `uniform sampler2D tA; uniform float uBurn;
      float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
    albedo: `{ vec2 p = vWPos.xz; float n = texture2D(uNoise, p * 0.0007).r, n2 = texture2D(uNoise, p * 0.006).g;
      float det = dot(texture2D(tA, p / 90.0).rgb, vec3(0.33)) * 0.6 + dot(texture2D(tA, p / 410.0).rgb, vec3(0.33)) * 0.4;
      // hedged fields, each district turned its own way
      vec2 dist = floor((p + n * 300.0) / 520.0); float an = fh(dist) * 3.0; mat2 R = mat2(cos(an), -sin(an), sin(an), cos(an));
      vec2 q = R * p / vec2(95.0, 140.0); q.x += fh(vec2(floor(q.y), 3.0)) * 3.0; vec2 id = floor(q), f = fract(q); float h = fh(id + dist);
      vec3 c = mix(vec3(0.10, 0.17, 0.05), vec3(0.36, 0.30, 0.13), smoothstep(0.35, 0.8, h)); c = mix(c, vec3(0.20, 0.14, 0.09), step(0.86, h));
      c *= 0.85 + 0.3 * fh(id * 1.7) + 0.06 * sin((h > 0.5 ? q.x : q.y) * 90.0);
      vec2 e = min(f, 1.0 - f) * vec2(95.0, 140.0); c = mix(vec3(0.04, 0.07, 0.03), c, smoothstep(1.5, 5.0, min(e.x, e.y)));
      float wood = smoothstep(0.6, 0.64, texture2D(uNoise, p * 0.0011 + 0.3).g); c = mix(c, vec3(0.035, 0.07, 0.03) * (0.6 + n2), wood);
      c *= 0.55 + det * 2.2;
      // airfield
      vec2 a = p - vec2(0.0, ${FIELD}.0); float af = 1.0 - smoothstep(230.0, 260.0, length(a * vec2(1.3, 0.7)));
      c = mix(c, vec3(0.16, 0.2, 0.08) * (0.6 + det * 2.0), af);
      float rw = max(step(abs(a.x), 24.0) * step(abs(a.y), 330.0), step(abs(a.x * 0.8 + a.y * 0.6), 18.0) * step(length(a), 280.0));
      c = mix(c, vec3(0.42, 0.41, 0.39) * (0.8 + det), rw);
      // city and works
      float cd = length((p - vec2(0.0, ${CITY}.0)) * vec2(0.8, 1.1)) + n2 * 120.0; float city = 1.0 - smoothstep(330.0, 400.0, cd);
      vec2 st = abs(fract(p / 64.0) - 0.5); vec3 cc = mix(vec3(0.16, 0.15, 0.14), vec3(0.3, 0.29, 0.27), step(0.42, max(st.x, st.y))) * (0.7 + det * 1.5);
      c = mix(c, cc, city);
      float wd = length(p - vec2(0.0, ${WORKS}.0)) + n2 * 80.0; c = mix(c, cc, 1.0 - smoothstep(200.0, 260.0, wd));
      // the river
      float rz = ${CITY - 150}.0 + sin(p.x * 0.004) * 70.0 + sin(p.x * 0.011 + 1.0) * 18.0; float rv = 1.0 - smoothstep(26.0, 32.0, abs(p.y - rz));
      c = mix(c, vec3(0.05, 0.09, 0.12), rv); gRough = mix(0.95, 0.15, rv);
      // cloud shadows
      c *= 0.62 + 0.38 * smoothstep(0.4, 0.6, texture2D(uNoise, p * 0.0005 + uTime * 0.002).r);
      float burn = uBurn * city * smoothstep(0.45, 0.7, texture2D(uNoise, p * 0.004).r);
      c *= 1.0 - burn * 0.6; gEmit += vec3(1.8, 0.55, 0.12) * burn * (0.6 + 0.4 * sin(uTime * 7.0 + n2 * 40.0));
      diffuseColor.rgb = c; }`,
  });
  own.push(g, m);
  const me = new THREE.Mesh(g, m); me.position.y = GROUND; me.receiveShadow = true; me.userData.u = u; return me;
}

// A house with a pitched roof, one unit wide and deep.
function house() {
  const P = [], C = [];
  const tri = (a, b, c, k) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(k, k, k); };
  const quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k); };
  const w = 0.5, h = 0.7, t = 1;
  quad([-w, 0, w], [w, 0, w], [w, h, w], [-w, h, w], 1); quad([w, 0, -w], [-w, 0, -w], [-w, h, -w], [w, h, -w], 1);
  quad([w, 0, w], [w, 0, -w], [w, h, -w], [w, h, w], 1); quad([-w, 0, -w], [-w, 0, w], [-w, h, w], [-w, h, -w], 1);
  tri([w, h, w], [w, h, -w], [w, t, 0], 1); tri([-w, h, -w], [-w, h, w], [-w, t, 0], 1);
  quad([-w, h, w], [w, h, w], [w, t, 0], [-w, t, 0], 0.42); quad([w, h, -w], [-w, h, -w], [-w, t, 0], [w, t, 0], 0.42);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}

export class Film {
  constructor(layer, own, q) {
    this.p = 0; this.t = 0; this.base = V(); this.shot = -1; this.cut = false; this.layer = layer;
    const r = rng(44), add = o => (layer.add(o), o);
    this.land = add(land(own));
    const put = (m, x, z, s = 1, ry = 0, y = 0) => { const o = add(mesh(m, { cast: false })); o.position.set(x, GROUND + y, z); o.scale.setScalar(s); o.rotation.y = ry; return o; };

    // the airfield in England
    for (let i = 0; i < 4; i++) put('hangar', -150, FIELD - 150 + i * 90, 1.3, Math.PI / 2);
    for (let i = 0; i < 6; i++) put('bomber', 110 + (i % 2) * 50, FIELD - 200 + i * 70, 1, -Math.PI / 2);
    put('watertower', -210, FIELD + 220, 1.5);

    // the city
    put('frauenkirche', 40, CITY - 40, 1.1, 0.3); put('spire', -110, CITY + 30, 1.1, 0.6); put('spire', 170, CITY + 90, 0.9, -0.4); put('opera', -60, CITY - 95, 1.2, 0.2);
    for (const x of [-160, 60, 260]) put('bridge', x, river(x), 0.5, Math.PI / 2, 1);
    const hg = house(), hm = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), {
      key: 'filmhouse', albedo: `if (abs(vWNrm.y) < 0.3) { vec2 w = vec2(vWPos.x + vWPos.z, vWPos.y) / vec2(3.2, 3.6); vec2 f = fract(w); diffuseColor.rgb *= mix(1.0, 0.45, step(0.3, f.x) * step(f.x, 0.7) * step(0.3, f.y) * step(f.y, 0.75)); }`,
    });
    own.push(hg, hm);
    const N = Math.round(1500 * Math.max(0.4, q.density)), im = new THREE.InstancedMesh(hg, hm, N), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), col = new THREE.Color(), Y = V(0, 1, 0);
    let n = 0;
    const place = (x, z, w, h, d, ry, c) => { if (n >= N) return; im.setMatrixAt(n, M.compose(V(x, GROUND, z), Q.setFromAxisAngle(Y, ry), V(w, h, d))); im.setColorAt(n++, col.set(c).multiplyScalar(r.range(0.75, 1.15))); };
    const walls = ['#c8b8a0', '#b0a898', '#d8c8b0', '#a89888', '#c0a890'];
    for (let gx = -9; gx <= 9; gx++) for (let gz = -7; gz <= 7; gz++) {
      const cx = gx * 64, cz = Math.round(CITY / 64) * 64 + gz * 64, d = Math.hypot(cx * 0.8, (cz - CITY) * 1.1);
      if (d > 400 || Math.abs(cz - river(cx)) < 60 || Math.hypot(cx - 40, cz - CITY + 40) < 50 || Math.hypot(cx + 60, cz - CITY + 95) < 50) continue;
      const tall = 1.3 - d / 500;
      for (let s = 0; s < 4; s++) for (let k = -1; k <= 1; k++) {
        if (r() > 0.85 * Math.max(0.5, q.density)) continue;
        const a = s * Math.PI / 2, ox = Math.cos(a) * k * 15 - Math.sin(a) * 19, oz = Math.sin(a) * k * 15 + Math.cos(a) * 19;
        place(cx + ox, cz + oz, 14, r.range(14, 24) * tall, 11, -a, r.pick(walls));
      }
    }
    // factories and their town
    for (let i = 0; i < 6; i++) for (let k = 0; k < 5; k++) place(-150 + (i % 3) * 130 + k * 16 - 30, WORKS - 60 + Math.floor(i / 3) * 110, 64, 16 + (i % 2) * 5, 16, Math.PI / 2, '#8a6454');
    for (let i = 0; i < 260; i++) { const a = r() * 6.28, d = r.range(190, 420); place(Math.cos(a) * d, WORKS + Math.sin(a) * d * 0.8, r.range(9, 14), r.range(8, 12), 8, Math.round(a / 0.8) * 0.8, r.pick(walls)); }
    for (let i = 0; i < 120; i++) { const x = r.range(-900, 900), z = r.range(-800, 900); if (Math.abs(z - river(x)) > 50 && Math.hypot(x, z - FIELD) > 350 && Math.hypot(x, z - CITY) > 450) place(x, z, 14, 10, 9, r() * 3, '#b0a090'); }
    im.count = n; im.receiveShadow = true; add(im); own.push(im);
    const chim = new THREE.CylinderGeometry(2.2, 4, 70, 10); chim.translate(0, 35, 0);
    const cm = patch(new THREE.MeshStandardMaterial({ color: '#7a4a3a', roughness: 0.9 }), { key: 'filmchim' }); own.push(chim, cm);
    this.stacks = [];
    for (let i = 0; i < 6; i++) { const c = add(new THREE.Mesh(chim, cm)); c.position.set(-110 + (i % 3) * 130, GROUND, WORKS - 110 + Math.floor(i / 3) * 210); this.stacks.push(c.position); }

    // aircraft
    const km = kitMaterial({ weather: false }), bg = geometry('bomber'), fg = geometry('fighter'), mg = geometry('bomb');
    const craft = g => add(new THREE.Mesh(g, km));
    this.planes = [];
    for (let i = 0; i < 9; i++) { const k = Math.ceil(i / 2), s = i % 2 ? 1 : -1; this.planes.push({ m: craft(bg), o: V(s * k * 36, (k % 2) * 9 + (i % 2) * 3, k * 30), i }); }
    this.fighters = Array.from({ length: 5 }, (_, i) => ({ m: craft(fg), ph: i * 1.3, pl: [1, 2, 3, 4, 0][i] }));
    this.bombs = Array.from({ length: 36 }, (_, i) => { const m = craft(mg); m.scale.setScalar(6); return { m, pl: i % 9, d: Math.floor(i / 9) * 0.03 + (i % 3) * 0.012, o: V(r.range(-40, 40), 0, r.range(-30, 30)) }; });
    const tg = new THREE.BoxGeometry(0.35, 0.35, 7), tm = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 6, 3), fog: false }); own.push(tg, tm);
    this.tracers = Array.from({ length: 30 }, (_, i) => ({ m: add(new THREE.Mesh(tg, tm)), f: i % 5, d: r() }));

    this.fires = Array.from({ length: 16 }, (_, i) => {
      const a = i * 2.4, d = 60 + (i / 16) * 280, x = Math.cos(a) * d * 1.1, z = CITY + 40 + Math.sin(a) * d * 0.8;
      const f = add(flames(60, 70, 0.9)); f.position.set(x, GROUND + 8, z); own.push(f.material, f.geometry);
      const s = add(glow('#ff8a40', 150, 0.7)); s.position.set(x, GROUND + 40, z); own.push(s.material);
      return { f, s, x, z, at: 0.58 + (i / 16) * 0.13, seed: r() };
    });
    this.clouds = Array.from({ length: Math.round(70 * Math.max(0.5, q.parts)) }, () => {
      const side = r() < 0.5 ? -1 : 1, x = side * r.range(380, 1500), z = r.range(-2000, 1500), y = r.range(-170, 40), s = r.range(70, 160);
      return Array.from({ length: 6 }, (_, k) => [x + (k - 2.5) * s * 0.55, y + Math.sin(k / 5 * 3.14) * s * 0.35 + r() * 20, z + r.range(-50, 50), s * r.range(0.6, 1.0)]);
    }).flat();
    this.flak = Array.from({ length: 26 }, () => [r.range(-220, 220), r.range(-110, 60), r.range(-900, 200), r.range(0.25, 0.7)]);
    this.smoke = new Puffs(this.clouds.length + 16 * 16 + 26 + 72 + 84); this.fire = new Puffs(80, true);
    add(this.smoke.obj); add(this.fire.obj); own.push(this.smoke, this.fire);
    this.tmp = V(); this.tmp2 = V();
  }

  update(dt, p, rate) {
    this.p = p; this.t += dt * rate; const T = this.t, b = flight(p, this.base);
    const spread = 0.55 + 0.45 * smooth((p - 0.05) / 0.2), climb = smooth((p - 0.03) / 0.05) * (1 - smooth((p - 0.2) / 0.07));
    for (const pl of this.planes) {
      const k = pl.i; pl.m.position.set(b.x + pl.o.x * spread, b.y + pl.o.y * smooth(p / 0.25) + Math.sin(T * 0.8 + k) * 1.2 * spread + (k % 3) * 0, b.z + pl.o.z * (1.6 - 0.6 * spread));
      pl.m.position.y = Math.max(pl.m.position.y, GROUND + 2.4);
      pl.m.rotation.set(climb * 0.12 + Math.sin(T * 0.6 + k) * 0.02, 0, Math.sin(T * 0.5 + k * 2) * 0.05);
    }
    // fighters circle and draw their fire back in
    const fight = smooth((p - 0.25) / 0.05) * (1 - smooth((p - 0.5) / 0.05));
    for (const f of this.fighters) {
      const tgt = this.planes[f.pl].m.position, a = T * 0.7 + f.ph, R = 48 + (1 - fight) * 400;
      const at = (a, o) => o.set(tgt.x + Math.cos(a) * R, tgt.y + 12 + Math.sin(a * 1.3) * 14, tgt.z + 20 + Math.sin(a) * R * 0.8);
      f.m.visible = fight > 0.01; at(a, f.m.position); f.m.lookAt(at(a - 0.1, this.tmp)); f.m.rotateZ(0.9);
    }
    for (const tr of this.tracers) {
      tr.m.visible = fight > 0.6; if (!tr.m.visible) continue; const f = this.fighters[tr.f];
      tr.m.position.lerpVectors(this.planes[f.pl].m.position, f.m.position, (T * 1.8 + tr.d) % 1); tr.m.lookAt(f.m.position);
    }
    // bombs climb home
    for (const o of this.bombs) {
      const u = (p - 0.55 - o.d) / 0.1, pl = this.planes[o.pl].m.position; o.m.visible = u > 0 && u < 1; if (!o.m.visible) continue;
      const e = u * u; o.m.position.set(lerp(pl.x + o.o.x, pl.x, e), lerp(GROUND + 20, pl.y - 2, e), lerp(pl.z + 60 + o.o.z, pl.z, e)); o.m.rotation.x = Math.PI * 0.9 - u * 1.2;
    }
    const S = this.smoke, F = this.fire;
    for (const c of this.clouds) S.put(c[0], c[1], c[2], c[3], 1.25, 1.25, 1.3, 0.6);
    let burn = 0;
    for (const f of this.fires) {
      const k = 1 - smooth((p - f.at) / 0.06); burn += k / this.fires.length;
      f.f.visible = f.s.visible = k > 0.02; f.f.scale.set(k, k * (0.9 + Math.sin(T * 5 + f.seed * 9) * 0.1), 1); f.s.scale.setScalar(120 * k);
      if (k > 0.02) for (let i = 0; i < 16; i++) { // smoke sinks back into the flames
        const u = (((i / 16 - T * 0.05 + f.seed) % 1) + 1) % 1;
        S.put(f.x + u * u * 160, GROUND + 40 + u * 230 * (0.4 + 0.6 * k), f.z + u * 40, (30 + u * 70) * (0.5 + 0.5 * k), 0.07 + u * 0.12, 0.065 + u * 0.12, 0.06 + u * 0.12, 0.7 * k * Math.min(1, u * 6) * (1 - u * u));
      }
    }
    this.land.userData.u.uBurn.value = burn;
    for (const [x, y, z, at] of this.flak) { // bursts shrink away
      const u = (at - p) / 0.08; if (u < 0 || u > 1) continue; const s = 4 + 14 * Math.sqrt(u);
      S.put(x, y, z, s, 0.08, 0.08, 0.08, 0.85 * (1 - u * 0.6)); if (u < 0.12) F.put(x, y, z, 14 * (1 - u / 0.12) + 4, 6, 3, 1, 1);
    }
    // damaged engines heal as the fighters pass
    const hurt = 1 - smooth((p - 0.32) / 0.15);
    if (hurt > 0.02) for (const i of [1, 2, 4]) { const pl = this.planes[i].m.position;
      for (let j = 0; j < 24; j++) { const u = (((j / 24 + T * 0.8) % 1) + 1) % 1; S.put(pl.x + 7, pl.y + u * 4, pl.z - 4 - u * 80, 2.5 + u * 10, 0.1, 0.1, 0.1, 0.5 * hurt * (1 - u)); } }
    for (const c of this.stacks) for (let i = 0; i < 14; i++) { const u = (((i / 14 - T * 0.08 + c.x) % 1) + 1) % 1; S.put(c.x + u * 60, c.y + 72 + u * 60, c.z, 7 + u * 26, 1.1, 1.1, 1.1, 0.35 * (1 - u)); }
    S.end(); F.end();
  }

  /** How much colour has come back. */
  get colour() { return smooth((this.p - 0.8) / 0.18); }

  /** Four set-ups, one for each passage of the narration. */
  camera(turn, pos, at) {
    const p = this.p, b = this.base, s = p < 0.27 ? 0 : p < 0.53 ? 1 : p < 0.79 ? 2 : 3;
    this.cut = s !== this.shot; this.shot = s;
    const u = clamp((p - [0, 0.27, 0.53, 0.79][s]) / [0.27, 0.26, 0.26, 0.21][s], 0, 1);
    let a, d, h, ly, lz;
    if (s === 0) { a = lerp(2.5, 2.0, u); d = lerp(75, 120, u); h = lerp(12, 24, u); ly = 2; lz = lerp(30, 50, u); }
    else if (s === 1) { a = lerp(0.45, 0.95, u); d = 135; h = lerp(24, 10, u); ly = 0; lz = 50; }
    else if (s === 2) { a = lerp(1.7, 2.2, u); d = 190; h = lerp(55, 70, u); ly = -62; lz = 55; }
    else { a = lerp(0.25, -0.2, u); d = lerp(190, 230, u); h = lerp(30, 55, u); ly = -30; lz = 20; }
    a += turn;
    pos.set(b.x + Math.sin(a) * d, Math.max(GROUND + 6, b.y + h), b.z + lz + Math.cos(a) * d);
    at.set(b.x, b.y + ly, b.z + lz);
    return s === 2 ? 62 : 50;
  }
}
