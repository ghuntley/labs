// Custom drawing for the last chapter: smoke in the pub, dawn through the curtains, police lights, and the river at sunrise.
// Only the bodies passed to g.gfx() touch the renderer.
import { veil, scrap, blocks } from '../fall/fx.js';
import { haloOf } from './fx.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// Takes charge of the lens for a scene. st: { dof, focus (m, or a function of the camera), wide (blur size), blur (0..1 whole-frame defocus),
// smoke (indoor haze density), smokeCol: [r,g,b], bloom, vol (scattered light) }
export function lens(g, st) {
  return g.gfx(kit => {
    const v = kit.view, post = v.post, { THREE } = kit; if (!post) return {};
    const own = Object.prototype.hasOwnProperty.call(v, 'render'), render = v.render;
    const u = post.u, h0 = u.uHaze.value, c0 = u.uHazeCol.value.clone(), b0 = u.uBloom.value, v0 = u.uVol.value;
    const base = () => 5 * Math.min(1.5, Math.max(0.5, Math.min(post.w || v.W, post.h || v.H) / 1080));
    // Smooths the few taps of a wide blur, keeping what is in focus out of what is not.
    const soft = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: null }, uD: { value: new THREE.Vector2() }, uAll: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tC; uniform vec2 uD; uniform float uAll;
        void main(){ vec4 c0 = texture2D(tC, vUv); float k = max(c0.a, uAll); vec3 acc = c0.rgb * (0.02 + k); float ws = 0.02 + k, a = 0.0, aw = 0.0;
          for (int i = -4; i <= 4; i++) { float f = float(i); vec4 s = texture2D(tC, vUv + uD * f * max(k, 0.3)); float w = exp(-f * f / 8.0), m = w * max(s.a, uAll);
            acc += s.rgb * m; ws += m; a += s.a * w; aw += w; }
          gl_FragColor = vec4(acc / ws, max(mix(c0.a, a / aw, 0.5 * step(0.5, c0.a)), uAll)); }` });
    let spread = 0;
    const pass = post.pass;
    post.pass = function (m, t) {
      pass.call(post, m, t);
      if (m !== post.dof || spread <= 0) return;
      const A = post.dofA, B = post.dofB, all = Math.min(1, (st.blur || 0) * 3), n = st.blur > 0.3 ? 3 : 2;
      soft.uniforms.uAll.value = all;
      for (let i = 0; i < n; i++) {
        const r = spread * (0.6 + i * 0.6);
        soft.uniforms.tC.value = B.texture; soft.uniforms.uD.value.set(r / B.width, 0); pass.call(post, soft, A);
        soft.uniforms.tC.value = A.texture; soft.uniforms.uD.value.set(0, r / B.height); pass.call(post, soft, B);
      }
    };
    v.render = function (dt) {
      const G = v.grade, k = st.blur || 0;
      if (st.dof !== undefined || k > 0) {
        const f = typeof st.focus === 'function' ? st.focus(v.cam.position) : st.focus ?? G.focus;
        G.dof = Math.max(st.dof ?? G.dof, k * 4); G.focus = k > 0 ? f + (f * 6 + 20) * k : f; G.dead = k > 0 ? 0 : 0.1; G.nearDof = 1;
      }
      u.uHaze.value = st.smoke ?? h0; if (st.smokeCol) u.uHazeCol.value.setRGB(...st.smokeCol);
      u.uBloom.value = b0 + (st.bloom || 0); u.uVol.value = st.vol ?? v0;
      const b = base(), wide = st.wide || 1;
      post.dof.uniforms.uMax.value = b * (Math.min(wide, 1.6) + k * 2);
      spread = (wide > 1 ? b * (wide - 1) * 0.9 : 0) + k * (post.h || 540) * 0.012;
      return render.call(v, dt);
    };
    return { dispose: () => { if (own) v.render = render; else delete v.render; delete post.pass; soft.dispose(); u.uHaze.value = h0; u.uHazeCol.value.copy(c0); u.uBloom.value = b0; u.uVol.value = v0; post.dof.uniforms.uMax.value = base(); } };
  });
}

// Layers of drifting smoke or mist. list: [{ x, y, z, w, h, ry, flat }]
function drifts(kit, list, { color = [0.6, 0.6, 0.6], alpha = 0.2, speed = 0.02, scale = 1, near = [1.5, 5], add = false } = {}) {
  const { THREE } = kit, R = seeded(17);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uT: kit.G.uTime, uN: kit.G.uNoise, uC: { value: new THREE.Color(...color) }, uA: { value: alpha }, uS: { value: speed }, uK: { value: scale }, uNear: { value: new THREE.Vector2(...near) } },
    vertexShader: `attribute vec3 seed; varying vec2 vUv; varying vec3 vSeed; varying float vD;
      void main(){ vUv = uv; vSeed = seed; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT, uA, uS, uK; uniform vec2 uNear; uniform vec3 uC; uniform sampler2D uN; varying vec2 vUv; varying vec3 vSeed; varying float vD;
      void main(){ vec2 p = vUv * vSeed.yz * uK + vSeed.x;
        float a = texture2D(uN, p + vec2(uT * uS, uT * uS * 0.2)).r, b = texture2D(uN, p * 2.3 - vec2(uT * uS * 1.4, 0.0) + 0.37).g;
        float e = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x) * smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.6, vUv.y);
        float k = smoothstep(0.25, 0.8, a * 0.65 + b * 0.45) * e * uA * smoothstep(uNear.x, uNear.y, vD);
        gl_FragColor = ${add ? 'vec4(uC * k, 1.0)' : 'vec4(uC, k)'}; }` });
  const pos = [], uv = [], seed = [], idx = [], q = new THREE.Vector3(), e = new THREE.Euler();
  list.forEach((d, i) => {
    e.set(d.flat ? -Math.PI / 2 : 0, d.ry || 0, 0, 'YXZ'); const s = R() * 10;
    [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].forEach(([x, y]) => { q.set(x * d.w, y * d.h, 0).applyEuler(e); pos.push(q.x + d.x, q.y + d.y, q.z + d.z); uv.push(x + 0.5, y + 0.5); seed.push(s, d.w, d.h); });
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 3)); geo.setIndex(idx);
  const m = kit.add(new THREE.Mesh(geo, mat)); m.renderOrder = 8; m.frustumCulled = false; return m;
}

// Cigarette smoke hanging in the `londonpub`, thickest in the light from the windows.
export function pubSmoke(g, k = 1) {
  return g.gfx(kit => {
    const R = seeded(5), n = kit.q.mat < 2 ? 8 : 16, list = [];
    for (let i = 0; i < n; i++) list.push({ x: -3 + R() * 8.5, y: 1.6 + R() * 1.2, z: -3 + R() * 7.5, w: 5 + R() * 3, h: 2.4, ry: i % 2 ? Math.PI / 2 + (R() - 0.5) : R() - 0.5 });
    for (let i = 0; i < 3; i++) list.push({ x: -2 + i * 3, y: 2.6 + i * 0.15, z: 1, w: 7, h: 7, flat: true });
    drifts(kit, list, { color: [0.55, 0.5, 0.45], alpha: 0.05 * k, speed: 0.012, scale: 0.16, near: [1.2, 4.5], add: true });
    return { dispose: () => scrap(kit) };
  });
}

// A wisp rising from a cigarette or an ashtray. at: [x,y,z] or a function returning one.
export function wisp(g, at, o = {}) {
  const st = { on: true };
  st.h = g.gfx(kit => {
    const { THREE } = kit, h = o.h || 0.7, w = o.w || 0.25;
    const m = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uT: kit.G.uTime, uN: kit.G.uNoise, uA: { value: o.a ?? 0.35 }, uP: { value: (o.seed || 0) * 3.1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.,0.,0.,1.); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uT, uA, uP; uniform sampler2D uN; varying vec2 vUv;
        void main(){ float y = vUv.y; float n = texture2D(uN, vec2(uP, y * 0.5 - uT * 0.12)).r - 0.5, n2 = texture2D(uN, vec2(vUv.x * 0.6 + uP, y * 0.8 - uT * 0.2)).g;
          float c = 0.5 + n * y * 0.9 + sin(y * 7.0 - uT * 1.5 + uP) * 0.06 * y; float w = 0.03 + y * 0.3;
          float a = exp(-pow((vUv.x - c) / w, 2.0)) * (0.4 + n2) * smoothstep(0.0, 0.08, y) * (1.0 - y * y) * smoothstep(0.5, 0.3, abs(vUv.x - 0.5));
          gl_FragColor = vec4(vec3(0.75, 0.75, 0.8), a * uA); }` })));
    m.frustumCulled = false; m.renderOrder = 9;
    return { update: () => { const p = typeof at === 'function' ? at(kit) : at; m.visible = st.on && !!p; if (p) m.position.set(p[0], p[1], p[2]); }, dispose: () => scrap(kit) };
  });
  return st;
}
// Smoke from whatever cigarette someone holds.
export function cigSmoke(g, who, o = {}) {
  const p = g.who(who), v = [0, 0, 0];
  return wisp(g, kit => { const f = kit.figure(p.id); if (!f || p.hidden || p.held !== 'cigarette') return null; const q = f.bonePos('handR'); v[0] = q.x; v[1] = q.y + 0.08; v[2] = q.z; return v; }, o);
}

// A lighter flame, for lighting a cigarette. st: { on, at: [x,y,z], who, off }
export function flame(g, st) {
  const L = g.light(st.at, '#ffb060', 0, 1.2);
  const t = g.every(() => { L.p = [st.at[0], st.at[1] + 0.12, st.at[2]]; L.i = st.on ? 0.04 + Math.sin(g.time * 23) * 0.006 : 0; });
  const h = g.gfx(kit => {
    const { THREE } = kit;
    const m = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(0.024, 0.05).translate(0, 0.025, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: kit.G.uTime },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.,0.,0.,1.); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uT; varying vec2 vUv; void main(){ vec2 p = vUv; p.x -= 0.5 + sin(uT * 17.0) * 0.06 * p.y; float w = 0.4 * sin(3.14159 * pow(p.y, 0.6));
        float a = smoothstep(w, w * 0.3, abs(p.x)); vec3 c = mix(vec3(0.2, 0.3, 1.0), vec3(3.0, 1.6, 0.5), smoothstep(0.05, 0.4, p.y)); gl_FragColor = vec4(c * a, 1.0); }` })));
    m.frustumCulled = false; m.renderOrder = 9;
    const glow = kit.add(haloOf(kit, [0.6, 0.3, 0.1], 0.1));
    const body = kit.add(new THREE.Group());
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.065, 0.012), kit.mat({ color: 0x8a2a20, roughness: 0.4 })); shell.position.y = -0.045;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.012), kit.mat({ color: 0x999999, roughness: 0.3, metalness: 0.8 })); cap.position.y = -0.007; body.add(shell, cap);
    const q = new THREE.Vector3();
    return { update: () => { const f = st.who && kit.figure(st.who); if (f) { f.bonePos('handR', q); const p = g.who(st.who); st.at = [q.x + p.b.fx * 0.1 + st.off[0], q.y + 0.1 + st.off[1], q.z + p.b.fz * 0.1 + st.off[2]]; body.rotation.y = p.ry; }
      m.visible = glow.visible = !!st.on; body.visible = !st.hide; m.position.set(...st.at); glow.position.set(st.at[0], st.at[1] + 0.015, st.at[2]); body.position.set(...st.at); }, dispose: () => scrap(kit) };
  });
  st.remove = () => { t.remove(); h.remove(); L.remove(); };
  return st;
}

// The wet patch a spilled pint leaves on the carpet.
export function puddle(g, x, z, r = 0.45) {
  const t0 = g.time;
  return g.gfx(kit => {
    const { THREE } = kit;
    const m = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uN: kit.G.uNoise, uK: { value: 0 } }, vertexShader: VERT,
      fragmentShader: `uniform sampler2D uN; uniform float uK; varying vec2 vUv; void main(){ vec2 p = vUv - .5; float n = texture2D(uN, vUv * 0.8).r; float e = smoothstep(0.42, 0.3, length(p) + (n - 0.5) * 0.35);
        float f = smoothstep(0.7, 0.85, texture2D(uN, vUv * 5.0).g) * e; gl_FragColor = vec4(mix(vec3(0.04, 0.025, 0.01), vec3(0.4, 0.36, 0.3), f * 0.35), e * 0.65 * uK); }` })));
    m.position.set(x, 0.012, z); m.renderOrder = 4;
    return { update: () => { const u = Math.min(1, (g.time - t0) / 0.6); m.material.uniforms.uK.value = u; m.scale.setScalar(0.4 + 0.6 * u); }, dispose: () => scrap(kit) };
  });
}

// Dawn burning through the drawn gold curtains of the `hotel` room. st: { k }
export function curtains(g, st = { k: 1 }) {
  g.gfx(kit => {
    const { THREE } = kit;
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uK: { value: 1 }, uT: kit.G.uTime },
      vertexShader: VERT,
      fragmentShader: `uniform float uK, uT; varying vec2 vUv; void main(){
        float x = vUv.x, y = vUv.y; float fold = 0.55 + 0.45 * sin(x * 70.0 + sin(y * 3.0) * 0.6) ; fold = 0.35 + 0.65 * fold * fold;
        float win = smoothstep(0.12, 0.3, x) * smoothstep(0.88, 0.7, x) * smoothstep(0.18, 0.3, y) * smoothstep(0.98, 0.88, y);
        float gap = exp(-pow((x - 0.5) / 0.025, 2.0)) * win;
        float bar = 1.0 - 0.5 * exp(-pow((y - 0.58) / 0.012, 2.0));
        vec3 c = vec3(1.0, 0.5, 0.12) * (0.12 + win * 0.75) * fold * bar + vec3(2.2, 1.5, 0.8) * gap;
        gl_FragColor = vec4(c * uK * 0.55, 1.0); }` });
    for (const z of [-1.8, 1.8]) { const m = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 3.0), mat)); m.position.set(2.97, 1.55, z); m.rotation.y = -Math.PI / 2; m.renderOrder = 6; }
    return { update: () => { mat.uniforms.uK.value = st.k; }, dispose: () => scrap(kit) };
  });
  return st;
}

// Blue lamps sweeping in through the windows. st: { k }
export function blues(g, st = { k: 1 }, at = [[2.4, 2.0, -1.8], [2.4, 2.0, 1.8]]) {
  const L = at.map(p => g.light(p, '#3060ff', 0, 9));
  const t = g.every(() => { L.forEach((l, i) => { const ph = (g.time * 1.6 + i * 0.5) % 1; l.i = st.k * (ph < 0.12 || (ph > 0.2 && ph < 0.32) ? 1.6 : 0.1); }); });
  const h = g.gfx(kit => {
    const u = veil(kit, `float e = smoothstep(0.3, 1.0, vUv.x) * 0.8 + smoothstep(0.6, 1.0, vUv.y) * 0.3; c = vec4(vec3(0.05, 0.15, 0.9) * e * uK, 1.0);`, { uK: { value: 0 } }, { add: true });
    return { update: () => { const calm = kit.view.motion ?? 1; u.uK.value = (L[0].i * 0.12 * calm + 0.05 * (1 - calm) * st.k); }, dispose: () => scrap(kit) };
  });
  st.remove = () => { t.remove(); h.remove(); L.forEach(l => l.remove()); };
  return st;
}

// The edges of the frame close in. st: { k, c }
export function tunnel(g, st) {
  return g.gfx(kit => {
    const u = veil(kit, `vec2 p = (vUv - .5) * vec2(uA, 1.0); float e = smoothstep(0.85 - uK * 0.4, 1.25 - uK * 0.35, length(p)); c = vec4(uC, e * min(1.0, uK * 1.2));`, { uK: { value: 0 }, uC: { value: new kit.THREE.Color(...(st.c || [0, 0, 0])) } });
    return { update: () => { u.uK.value = st.k || 0; }, dispose: () => scrap(kit) };
  });
}

// ------------------------------------------------------------ the river at sunrise
// st: { k (0 grey dawn .. 1 full morning), pulse, white, far (0..1: thins the haze for the long view down the river), fill }
export function sunrise(g, st) {
  return g.gfx(kit => {
    const { THREE, view } = kit, low = kit.q.mat < 2, R = seeded(23), WY = -10, C = (r, gg, b) => new THREE.Color(r, gg, b);
    const fog = view.scene.fog, f0 = fog.density, fc0 = fog.color.clone(), sun0 = view.sun.intensity, sc0 = view.sun.color.clone(), env0 = view.scene.environmentIntensity;
    const S = view.sky.u, sky0 = S.uI.value, mix0 = S.uFogMix.value, sf0 = S.uFog.value.clone(), disc0 = S.uDisc.value;
    const fogCool = C(0.40, 0.38, 0.35), fogWarm = C(0.62, 0.47, 0.34), sunCool = C(1.0, 0.82, 0.66), sunWarm = C(1.0, 0.66, 0.38), tintCool = C(1.0, 0.97, 0.92), tintWarm = C(1.12, 0.98, 0.84);
    let water = null; view.world.traverse(o => { if (o.material?.uniforms?.uDeep) water = o.material.uniforms; });
    const hor0 = water?.uHor.value.clone(), zen0 = water?.uZen.value.clone();

    // mist lying on the water
    const list = [];
    for (let i = 0; i < (low ? 10 : 22); i++) { const side = i % 3 ? 1 : -1; list.push({ x: side * (30 + R() * 260), y: WY + 2.5 + R() * 2.5, z: (R() - 0.5) * 220, w: 70 + R() * 60, h: 7 + R() * 5, ry: Math.PI / 2 + (R() - 0.5) * 0.8 }); }
    for (let i = 0; i < (low ? 4 : 8); i++) list.push({ x: (i % 2 ? 1 : -1) * (40 + R() * 150), y: WY + 1 + R() * 2, z: (R() - 0.5) * 160, w: 90, h: 90, flat: true });
    const mist = drifts(kit, list, { color: [0.5, 0.5, 0.5], alpha: 0.2, speed: 0.004, scale: 0.012, near: [10, 50] });

    // the sun's disc and its glare, low over the City
    const sun = kit.add(haloOf(kit, [1, 0.7, 0.4], 520)); sun.renderOrder = 3;
    const core = kit.add(haloOf(kit, [3, 2.4, 1.6], 70));
    // glitter on the water under the sun
    const glit = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(120, 420).rotateX(-Math.PI / 2).translate(0, 0, 210), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: kit.G.uTime, uN: kit.G.uNoise, uK: { value: 1 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uT, uK; uniform sampler2D uN; varying vec2 vUv; varying vec3 vW;
        void main(){ float along = 1.0 - vUv.y; float w = 0.06 + along * 0.3; float band = exp(-pow((vUv.x - 0.5) / w, 2.0));
          vec2 p = vW.xz * vec2(0.05, 0.16); float a = texture2D(uN, p + vec2(uT * 0.02, uT * 0.01)).r, b = texture2D(uN, p * 1.7 - vec2(uT * 0.015, -uT * 0.02)).g;
          float s = smoothstep(0.5, 0.75, a * b * 1.9);
          gl_FragColor = vec4(vec3(1.6, 1.0, 0.5) * band * (0.1 + s * 0.9) * uK * smoothstep(0.0, 0.1, along) * (1.0 - along * 0.5), 1.0); }` })));
    glit.renderOrder = 4;

    // gulls wheeling over the river
    const n = low ? 8 : 18, gp = new Float32Array(n * 18), birds = [];
    for (let i = 0; i < n; i++) birds.push({ x: (i % 4 ? 1 : -1) * (18 + R() * 70), z: (R() - 0.5) * 160, y: -3 + R() * 14, r: 8 + R() * 16, a: R() * 6.28, w: (0.15 + R() * 0.2) * (R() < 0.5 ? -1 : 1), f: R() * 6, s: 0.5 + R() * 0.3 });
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3));
    const gulls = kit.add(new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.62, 0.6, 0.56), side: THREE.DoubleSide }))); gulls.frustumCulled = false;

    // a tug heading downstream, trailing a wake
    const tug = kit.add(new THREE.Group());
    const hullM = blocks(kit, [[5, 1.6, 16, 0, 0.6, 0, [0.08, 0.08, 0.1]], [5.1, 0.3, 16.1, 0, 1.3, 0, [0.5, 0.1, 0.08]], [3.4, 2.2, 6, 0, 2.5, 2, [0.8, 0.78, 0.72]], [3.5, 0.7, 5, 0, 3.0, 2.2, [0.1, 0.12, 0.15]], [2.6, 1.6, 3, 0, 4.4, 3, [0.8, 0.78, 0.72]], [1.2, 3, 1.2, 0, 4.6, -0.5, [0.6, 0.15, 0.1]], [1.25, 0.6, 1.25, 0, 6.2, -0.5, [0.05, 0.05, 0.05]]], kit.mat({ vertexColors: true }));
    if (!hullM.material.vertexColors) hullM.material.vertexColors = true;
    tug.add(hullM);
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(16, 60).rotateX(-Math.PI / 2).translate(0, 0.1, -38), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: kit.G.uTime, uN: kit.G.uNoise }, vertexShader: VERT,
      fragmentShader: `uniform float uT; uniform sampler2D uN; varying vec2 vUv; void main(){ float d = 1.0 - vUv.y; float x = abs(vUv.x - 0.5) * 2.0; float arm = exp(-pow((x - (0.25 + d * 0.7)) / 0.08, 2.0)); float mid = exp(-pow(x / 0.2, 2.0));
        float n = texture2D(uN, vec2(vUv.x * 2.0, vUv.y * 6.0 - uT * 0.3)).r; gl_FragColor = vec4(vec3(0.9, 0.88, 0.85), (arm * 0.6 + mid * 0.7) * (1.0 - d) * smoothstep(0.3, 0.7, n) * 0.7); }` }));
    wake.renderOrder = 4; tug.add(wake); tug.rotation.y = Math.PI / 2;

    // motes of gold drifting past the walker as the morning comes up
    const M = low ? 30 : 80, mp = new Float32Array(M * 3), ms = [];
    for (let i = 0; i < M; i++) ms.push([R() * 30, R() * 6, R() * 40, R() * 6]);
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    const motes = kit.add(new THREE.Points(mg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 }, uPx: { value: view.H || 540 } },
      vertexShader: 'uniform float uPx; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = clamp(uPx * 0.025 / -mv.z, 1.0, 10.0); vA = smoothstep(1.5, 4.0, -mv.z) * (1.0 - smoothstep(14.0, 22.0, -mv.z)); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uK; varying float vA; void main(){ float r = max(0.0, 1.0 - length(gl_PointCoord - .5) * 2.0); gl_FragColor = vec4(vec3(1.4, 0.95, 0.5) * r * r * uK * vA, 1.0); }' })));
    motes.frustumCulled = false; motes.renderOrder = 9;

    // a warm breath of light from the side the sun stands on
    const wash = veil(kit, `vec2 p = (vUv - .5) * vec2(uA, 1.0); float e = smoothstep(0.3, 1.2, length(p)); vec2 q = (vUv - uS.xy) * vec2(uA, 1.0); float glow = exp(-dot(q, q) * 2.2) * uG;
      c = vec4(vec3(1.0, 0.62, 0.3) * (glow * 0.16 + e * 0.04) * uK + vec3(1.0, 0.7, 0.4) * e * uP * 0.16 + vec3(1.0, 0.8, 0.6) * uW, 1.0);`, { uK: { value: 0 }, uP: { value: 0 }, uW: { value: 0 }, uG: { value: 0 }, uS: { value: new THREE.Vector3(0.8, 0.7, 0) } }, { add: true });

    const dir = new THREE.Vector3(), sp = new THREE.Vector3(), fwd = new THREE.Vector3();
    return {
      update: dt => {
        const k = st.k || 0, far = st.far || 0, t = view.time, cam = kit.camera.position, calm = view.motion ?? 1;
        fog.density = f0 * (1.2 - 0.4 * k) * (1 - 0.45 * far); fog.color.copy(fogCool).lerp(fogWarm, k);
        view.sun.intensity = sun0 * (0.6 + 0.7 * k); view.sun.color.copy(sunCool).lerp(sunWarm, k);
        view.scene.environmentIntensity = env0 * (1 - 0.45 * far);
        view.grade.exp = 1.12 - 0.22 * far; view.grade.sat = 0.85 + 0.25 * k;
        kit.G.uSunCol.value.copy(view.sun.color).multiplyScalar(view.sun.intensity);
        S.uFog.value.copy(fog.color); S.uFogMix.value = 0.75 - 0.25 * k; S.uTint.value.copy(tintCool).lerp(tintWarm, k); S.uI.value = sky0 * (0.9 + 0.15 * k);
        if (water) { water.uHor.value.copy(hor0).lerp(fog.color, 0.6); water.uZen.value.copy(zen0).multiply(S.uTint.value); }
        mist.material.uniforms.uA.value = (0.24 - 0.12 * k) * (1 - 0.6 * far); mist.material.uniforms.uC.value.copy(fog.color).multiplyScalar(1.2);
        dir.copy(view.sunDir); dir.y *= 0.6; dir.normalize();
        sun.position.copy(cam).addScaledVector(dir, 900); core.position.copy(cam).addScaledVector(dir, 880);
        sun.material.uniforms.uC.value.setRGB(0.25 + 0.6 * k, 0.18 + 0.32 * k, 0.12 + 0.1 * k);
        core.material.uniforms.uC.value.setRGB(1.5 + 4 * k, 1.2 + 2.6 * k, 0.9 + 1.2 * k);
        glit.position.set(cam.x, WY + 0.15, cam.z); glit.rotation.y = Math.atan2(dir.x, dir.z); glit.material.uniforms.uK.value = 0.3 + 0.9 * k;
        kit.camera.getWorldDirection(fwd); sp.copy(sun.position).project(kit.camera);
        wash.uS.value.set(Math.max(-0.3, Math.min(1.3, sp.x * 0.5 + 0.5)), Math.max(0, Math.min(1.2, sp.y * 0.5 + 0.5)), 0); wash.uG.value = Math.max(0, Math.min(1, fwd.dot(dir) * 1.5));
        birds.forEach((b, i) => {
          b.a += b.w * dt; const x = b.x + Math.cos(b.a) * b.r, z = b.z + Math.sin(b.a) * b.r, y = b.y + Math.sin(t * 0.5 + b.f) * 1.5;
          const h = b.a + (b.w > 0 ? Math.PI / 2 : -Math.PI / 2), fx = Math.cos(h), fz = Math.sin(h), rx = -fz, rz = fx;
          const glide = Math.sin(t * 0.4 + b.f) > 0 ? 0.15 : 1, fl = Math.sin(t * 9 + b.f) * 0.5 * glide + 0.15, s = b.s * 1.6;
          const o = i * 18, P = (j, a, u, f) => { gp[o + j * 3] = x + rx * a * s + fx * f * s; gp[o + j * 3 + 1] = y + u * s; gp[o + j * 3 + 2] = z + rz * a * s + fz * f * s; };
          P(0, 0, 0, 0.3); P(1, 0, 0, -0.3); P(2, 1, fl, -0.1); P(3, 0, 0, 0.3); P(4, 0, 0, -0.3); P(5, -1, fl, -0.1);
        });
        gg.attributes.position.needsUpdate = true;
        tug.position.set(-160 + ((g.time * 5 + 120) % 380), WY, 62);
        ms.forEach((m, i) => { mp[i * 3] = cam.x + ((m[0] + t * 0.6 - cam.x) % 30 + 30) % 30 - 15; mp[i * 3 + 1] = cam.y - 2 + (m[1] + Math.sin(t * 0.3 + m[3]) * 0.5); mp[i * 3 + 2] = cam.z + ((m[2] - cam.z) % 40 + 40) % 40 - 20; });
        mg.attributes.position.needsUpdate = true; motes.material.uniforms.uK.value = k * 0.6 * (st.motes ?? 1);
        wash.uK.value = k; wash.uP.value = (st.pulse || 0) * (0.3 + 0.7 * calm); wash.uW.value = st.white || 0;
      },
      dispose: () => {
        fog.density = f0; fog.color.copy(fc0); view.sun.intensity = sun0; view.sun.color.copy(sc0); view.scene.environmentIntensity = env0; view.grade.exp = 1; view.grade.sat = 1;
        S.uI.value = sky0; S.uFogMix.value = mix0; S.uFog.value.copy(sf0); S.uTint.value.setRGB(1, 1, 1); S.uDisc.value = disc0;
        if (water) { water.uHor.value.copy(hor0); water.uZen.value.copy(zen0); }
        gg.dispose(); mg.dispose(); motes.material.dispose(); scrap(kit);
      },
    };
  });
}

// ------------------------------------------------------------ arms placed by hand
// person.arms = 'name' (and person.armsK 0..1) once arms(g) has run in the scene. Wrists are given from the upper chest,
// +X to the person's left: [wrist, elbow, fingers, palm, curl].
const S_ = Math.sin;
const ARMS = {
  // a bag slung over the right shoulder
  sling: t => ({ R: [[-0.17, 0.0 + S_(t * 2) * 0.003, 0.2], [-0.5, -1, 0.1], [0.3, 1, -0.15], [0.6, -0.1, -0.8], 1.35] }),
  // nursing a hurt hand against the chest
  clutch: t => ({ L: [[0.02, -0.2 + S_(t * 5) * 0.01, 0.27], [0.8, -1, 0], [-0.8, 0.2, 0.5], [0, 1, 0], 0.7], R: [[-0.08, -0.17 + S_(t * 5) * 0.01, 0.3], [-0.8, -1, 0], [0.8, 0.1, 0.5], [0.2, -1, 0], 0.6] }),
  // holding something out, trembling by k
  offer: (t, k) => { const a = 0.004 + k * 0.022; return { R: [[-0.08 + S_(t * 31) * a, 0.0 + S_(t * 27 + 1) * a, 0.46 + S_(t * 23) * a * 0.5], [-0.6, -1, -0.2], [0.1, 0.2, 1], [0.8, 0.6, 0], 0.6] }; },
  // a lighter held up to someone's cigarette, trembling by k
  lighter: (t, k) => { const a = 0.003 + k * 0.018; return { R: [[-0.04 + S_(t * 31) * a, 0.06 + S_(t * 27 + 1) * a, 0.42 + S_(t * 23) * a * 0.5], [-0.6, -1, -0.2], [0.2, 0.15, 1], [1, 0.1, -0.2], 1.2] }; },
  // a cigarette at the lips, waiting for a light
  light: () => ({ R: [[-0.1, 0.12, 0.17], [-0.8, -1, 0], [0.5, 0.8, 0.3], [0.3, 0, -0.9], 0.6] }),
  // splashing water on the face
  wash: t => { const u = 0.5 + 0.5 * S_(t * 6); const r = s => [[s * 0.08, -0.35 + u * 0.4, 0.4 - u * 0.16], [s, -1, 0], [-s * 0.3, 0.3 + u, 1 - u], [-s * 0.3, 1 - u, -u], 0.4]; return { L: r(1), R: r(-1) }; },
  // hands up, backing off
  calm: t => { const r = s => [[s * 0.26, -0.14 + S_(t * 4) * 0.02, 0.32], [s, -1, 0], [0, 1, 0.2], [0, 0, 1], 0.15]; return { L: r(1), R: r(-1) }; },
  // a toy pistol held out at arm's length
  pistol: t => ({ R: [[-0.16, 0.06 + S_(t * 3) * 0.006, 0.55], [-0.8, -1, 0], [0.1, 0.05, 1], [1, 0, 0], 1.3] }),
  // the same pistol lowered and waggled to show it off
  showoff: t => ({ R: [[-0.16, -0.08 + S_(t * 12) * 0.008, 0.42], [-0.8, -1, 0], [0.1, 0.3, 1], [1, 0, 0], 1.3] }),
  // pointing
  point: t => ({ R: [[-0.2, 0.04 + S_(t * 8) * 0.015, 0.52], [-0.8, -1, 0], [0.1, 0.05, 1], [0.6, -0.8, 0], 0.9] }),
  // a fist drawn back
  cock: () => ({ R: [[-0.3, 0.05, -0.05], [-1, -0.3, -0.5], [0.2, 0.3, 1], [1, 0, 0], 1.4], L: [[0.15, -0.05, 0.4], [0.8, -1, 0], [-0.2, 0.2, 1], [-1, 0, 0], 1.3] }),
  // reaching down and forward for something on the floor
  ease: (t, k) => ({ R: [[-0.12, -0.42, 0.5 - k * 0.15], [-0.8, -0.6, -0.3], [0.1, -0.6, 0.8], [0.3, -0.8, -0.4], 1.0], L: [[0.14, -0.36, 0.42], [0.8, -0.6, -0.3], [-0.1, -0.5, 0.8], [-0.2, -1, 0], 0.4] }),
  // a glass raised
  raise: (t, k) => ({ R: [[-0.14 + k * 0.1, -0.2 + k * 0.25, 0.3 + k * 0.3], [-0.7, -1, -0.3], [0.35, 0.05, 1], [1, 0, -0.35], 1.0] }),
};
const LEAN = { light: { spine: [0.08, 0, 0], head: [0.15, 0, 0] }, clutch: { spine: [0.15, 0, 0], head: [0.15, 0, 0] }, wash: { spine: [0.3, 0, 0], chest: [0.2, 0, 0] }, ease: { head: [-0.2, 0, 0] }, calm: { spine: [-0.08, 0, 0] } };

export function arms(g) {
  return g.gfx(kit => {
    const { THREE } = kit, hooked = new Set(), p3 = new THREE.Vector3(), q = new THREE.Quaternion(), d = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), M = new THREE.Matrix4();
    const hook = (f, id) => {
      const base = f.update.bind(f), reach = f.reach.bind(f), qi = new THREE.Quaternion(), qb = new THREE.Quaternion(), v = new THREE.Vector3(); let mine = null;
      // targets are upright in the body's frame, however the chest leans
      f.reach = (r, w) => {
        if (!mine || r !== f.reachOver || mine === 'sling') return reach(r, w);
        qi.identity(); for (let b = 0; b <= 3; b++) qi.multiply(qb.fromArray(f.pose, b * 4)); qi.invert();
        const rot = a => v.set(a[0], a[1], a[2]).applyQuaternion(qi).toArray(), o = {};
        for (const s in r) { const [to, pole, hand, palm, curl] = r[s]; o[s] = [rot(to), rot(pole), rot(hand), rot(palm), curl]; }
        return reach(o, w);
      };
      f.update = dt => {
        const p = g.cast[id], A = p?.arms && ARMS[p.arms];
        if (f.grip && (f.grip.o.name === 's_slung' || f.grip.o.name === 's_toy')) f.grip.kind = 'sling';
        if (A) { f.reachOver = A(f.time, p.armsK || 0); f.overlay = LEAN[p.arms] || null; f.overClip = null; f.overOn = true; f.overName = 'arms'; if (mine === null && f.fresh) f.overW = 1; mine = p.arms; }
        else if (mine) { mine = null; f.setOverlay(p?.overlay || null); }
        base(dt);
        if (mine === 'sling' && f.grip && f.grip.o.name === 's_slung') {
          f.fk('upperChest', p3, q); f.grip.o.position.copy(p3); f.grip.o.quaternion.copy(q); f.grip.o.scale.setScalar(1);
        } else if (f.grip && f.grip.o.name === 's_toy') {
          // the grip sits in the fist and the barrel runs on along the fingers
          f.fk('handR', p3, q); d.set(-1, 0, 0).applyQuaternion(q); up.set(0, 0, 1).applyQuaternion(q); if (up.y < 0) up.negate();
          side.crossVectors(up, d).normalize(); up.crossVectors(d, side); M.makeBasis(side, up, d);
          const o = f.grip.o; o.quaternion.setFromRotationMatrix(M); o.scale.setScalar(1.15);
          p3.addScaledVector(d, 0.08); o.position.set(0, -0.06, 0.06).applyQuaternion(o.quaternion).add(p3);
        }
      };
      hooked.add(f);
    };
    return {
      update() { for (const id in g.cast) { const p = g.cast[id]; if (!p.arms || p.animal) continue; const f = kit.figure(id); if (f?.bones && !hooked.has(f)) { hook(f, id); f.fresh = true; f.update(0.016); f.fresh = false; f.root.updateMatrixWorld(true); } } },
      dispose() { hooked.clear(); },
    };
  });
}

// Puts London helmets on policemen modelled in Scottish caps. List 's_helmet' in the scene's `need`.
export function helmets(g, ids) {
  return g.gfx(kit => {
    const done = [];
    const fit = f => {
      const hi = f.bones.findIndex(b => b.name === 'head'), h = f.rest[hi], ey = h.y + f.eye[1];
      const cap = f.meshes.find(m => m.userData.kind === 'kit');
      if (cap) {
        const geo = cap.geometry.clone(), P = geo.attributes.position, I = geo.index.array, keep = [];
        for (let i = 0; i < I.length; i += 3) if (P.getY(I[i]) < ey + 0.03) keep.push(I[i], I[i + 1], I[i + 2]);
        geo.setIndex(keep); done.push({ cap, was: cap.geometry, geo }); cap.geometry = geo;
      }
      const o = kit.prop('s_helmet'); o.userData.keep = true; o.traverse(c => { c.userData.keep = true; });
      o.position.set(0, f.eye[1] + 0.05, 0.012); o.rotation.x = -0.06; f.bones[hi].add(o); done.push({ o });
    };
    const seen = new Set();
    return { update() { for (const id of ids) { const f = kit.figure(id); if (f?.bones && !seen.has(f)) { seen.add(f); fit(f); } } },
      dispose() { for (const d of done) { if (d.o) d.o.removeFromParent(); else { d.cap.geometry = d.was; d.geo.dispose(); } } } };
  });
}
