// Staging for the look of `fall` and `london`: background crowds, composed close coverage, smoke that takes the room's light.
import { eyes, clamp } from './kit.js';
import { scrap, beforeDraw } from './fx.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
export const PUNTERS = ['man', 'man2', 'woman', 'woman2', 'man3', 'woman3', 'oldman', 'oldwoman'];

// Fills seats (anchor names or places) with a cheap seated crowd.
export function seated(g, seats, o = {}) {
  const R = seeded(o.seed || 11), anims = o.anims || ['sit', 'sit', 'sitThink'];
  const at = seats.map(a => { const p = g.pos(a); return [p.x, p.z, p.ry + (R() - 0.5) * (o.turn ?? 0.2), anims[Math.floor(R() * anims.length)], p.y + (o.dy || 0)]; });
  return g.throng(at.length, { at, models: PUNTERS, part: 0, vary: 0.8, ...o, dy: 0 });
}
// Anchor names `${pre}0`..`${pre}n` that exist in the set, less those in `skip`.
export function anchors(g, pre, skip = []) {
  const out = []; for (let i = 0; g.has(pre + i); i++) if (!skip.includes(pre + i)) out.push(pre + i); return out;
}

// Watches the stage in the browser. People put somewhere new take up their pose at once, so that a camera cut to in the
// same moment frames the pose they will hold; and cameras that ask for a lens height (`pinY`) get it whatever the head does.
export function watch(g) {
  if (g.draws.includes(g.watching)) return;
  const seen = new Map();
  g.watching = g.gfx(kit => {
    let st = null;
    const pin = C => {
      if (!C || C.pinY === undefined || !C.on?.b) return;
      const f = st.figs[C.on.id]; if (f) C.lift = C.pinY - f.head.y;
    };
    return { update() {
      if (!st) for (const id in g.cast) { const f = kit.figure(id); if (f?.stage?.figs) { st = f.stage; break; } }
      if (!st) return;
      for (const id in st.figs) {
        const G_ = st.figs[id], f = G_.f, was = seen.get(id); seen.set(id, G_.jumped);
        if (was !== undefined && was !== G_.jumped && f.fade < 1 && !G_.a.once) { f.fade = 1; f.update(0); st.readHead(G_); }
      }
      if (g.camN !== st.camN) pin(g.camState);
      if (st.cutFor?.cam) pin(st.cutFor.cam);
    } };
  });
}

const kindFor = size => size < 0.45 ? 'tight' : size < 0.66 ? 'close' : size < 1 ? 'mcu' : size < 1.8 ? 'mid' : 'full';
const fovFor = (size, d) => clamp(2 * Math.atan(size / 2 / d) * 180 / Math.PI, 8, 85);

// A composed single: the lens stands `d` metres off at `a` radians from the subject's facing (or `abs`), `h` above the eyes.
// `size` is the height of frame in metres at the subject. `off` moves the subject across the frame in metres, `drop` moves them up.
// The shared composer places it on the real head. `from` names roughly where the lens should stand.
export function single(g, who, { a = 0.4, abs, d = 1.8, h = 0, size = 0.75, drop, off, dof, from, ...o } = {}) {
  const p = g.who(who), e = eyes(g, p); let t = abs ?? p.ry + a; watch(g);
  if (from) { t = Math.atan2(from[0] - e[0], from[2] - e[2]); d = Math.hypot(from[0] - e[0], from[2] - e[2]); h = from[1] - e[1]; }
  const C = { mode: 'frame', on: p, kind: kindFor(size), abs: t, size, fov: fovFor(size, d), lift: h, drift: 0, push: 0.05, fixed: true, free: true, ...o };
  if (drop !== undefined) C.eye = drop / (size / 2);
  if (off !== undefined) C.x = off / (size / 2 * 16 / 9);
  if (dof !== undefined) C.dof = dof;
  return C;
}

// A moving shot that keeps someone's real head in frame. The lens travels from `from` to `to` over `dur` seconds and the frame eases to `sizeTo`.
export function planted(g, who, from, { size = 0.75, drop, off = 0, dof = 0.85, push = 0.05, to, dur = 8, sizeTo, ...o } = {}) {
  const p = g.who(who), e = eyes(g, p), dn = drop ?? size * 0.12;
  let t = 0, last = -1, H = null;
  const aim = (pos, hd, sz) => {
    const dx = hd[0] - pos[0], dz = hd[2] - pos[2], l = Math.hypot(dx, dz) || 1, rx = -dz / l, rz = dx / l;
    return { pos, at: [hd[0] - rx * off, hd[1] - dn * sz / size, hd[2] - rz * off], fov: fovFor(sz, Math.hypot(dx, hd[1] - pos[1], dz)) };
  };
  const C = { mode: 'fn', ...aim(from, e, size), dof, focus: p, lens: { who: p }, ...o };
  C.fn = (dt, st) => {
    if (g.camN !== last) { last = g.camN; t = 0; H = null; }
    t += dt;
    const f = st?.figs?.[p.id]?.head, now = f && !p.hidden ? [f.x, f.y, f.z] : e;
    if (!H) H = now; else { const k = 1 - Math.exp(-(o.track ? 8 : 1.5) * dt); for (let i = 0; i < 3; i++) H[i] += (now[i] - H[i]) * k; }
    const m = st?.opts?.motion ?? 1, u0 = Math.min(1, t / dur), u = u0 * u0 * (3 - 2 * u0);
    let pos = from;
    if (to) pos = from.map((v, i) => v + (to[i] - v) * u);
    else if (push) { const k = push * u * m; pos = from.map((v, i) => v + (H[i] - v) * k); }
    return aim(pos, H, sizeTo ? size + (sizeTo - size) * u : size);
  };
  return C;
}

// Over the shoulder of `near` onto `far`.
export function shoulder(g, near, far, { side = 1, size = 0.8, ...o } = {}) {
  watch(g);
  return { mode: 'frame', on: g.who(far), kind: 'ots', over: g.who(near), line: side, size, drift: 0, ...o };
}

// Smoke hanging in a room, lit by the light baked there. box: [x0, y0, z0, x1, y1, z1].
export function haze(g, box, { n = 14, k = 1, size = 3.5, tint = [1, 1, 1], floor = 0.01, speed = 0.012, near = [1, 3.5], seed = 5 } = {}) {
  const st = { k: 1 };
  st.h = g.gfx(kit => {
    const { THREE } = kit; if (!kit.q.mat) return {};
    const R = seeded(seed), N = kit.q.mat < 2 ? Math.ceil(n / 2) : kit.q.mat < 3 ? Math.ceil(n * 0.7) : n;
    const pos = [], uv = [], colr = [], sd = [], idx = [];
    for (let i = 0; i < N; i++) {
      const x = box[0] + (box[3] - box[0]) * R(), y = box[1] + (box[4] - box[1]) * R(), z = box[2] + (box[5] - box[2]) * R(), s = size * (0.7 + R() * 0.6), q = R() * 10;
      const L = kit.fx.lightAt(x, y, z);
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(x, y, z); uv.push(u, v); colr.push(...L.map((c, j) => (c + floor) * tint[j])); sd.push(q, s); }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('lit', new THREE.Float32BufferAttribute(colr, 3)); geo.setAttribute('sd', new THREE.Float32BufferAttribute(sd, 2)); geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: kit.G.uTime, uN: kit.G.uNoise, uK: { value: 0.1 * k }, uS: { value: speed }, uNear: { value: new THREE.Vector2(...near) } },
      vertexShader: `attribute vec3 lit; attribute vec2 sd; varying vec2 vUv; varying vec3 vL; varying vec2 vS; varying float vD;
        void main(){ vUv = uv; vL = lit; vS = sd; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; mv.xy += (uv - 0.5) * vec2(sd.y * 1.6, sd.y * 0.8); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uT, uK, uS; uniform vec2 uNear; uniform sampler2D uN; varying vec2 vUv; varying vec3 vL; varying vec2 vS; varying float vD;
        void main(){ vec2 p = vUv * vec2(0.8, 0.5) + vS.x;
          float a = texture2D(uN, p + vec2(uT * uS, uT * uS * 0.3)).r, b = texture2D(uN, p * 2.1 - vec2(uT * uS * 1.3, -uT * uS * 0.5) + 0.4).g;
          vec2 c = vUv - 0.5; float e = 1.0 - smoothstep(0.1, 0.5, length(c));
          float m = smoothstep(0.3, 0.85, a * 0.65 + b * 0.5) * e * uK * smoothstep(uNear.x, uNear.y, vD);
          gl_FragColor = vec4(vL * m, 1.0); }` });
    const m = kit.add(new THREE.Mesh(geo, mat)); m.frustumCulled = false; m.renderOrder = 8;
    return { update: () => { mat.uniforms.uK.value = 0.1 * k * st.k; }, dispose: () => scrap(kit) };
  });
  return st;
}

// Dressing cheated in for particular shots, as on a film set: a prop that stands wherever the current camera wants it.
// Mark cameras with `cheat: [x, y, z, ry]`.
export function cheat(g, model) {
  const P = g.prop(model, [0, -50, 0], { hidden: true }), cut = g.cam;
  g.cam = C => {
    const c = C?.cheat; P.hidden = !c;
    if (c) [P.x, P.y, P.z, P.ry] = c;
    return cut.call(g, C);
  };
  return P;
}

// A low shot across a table at someone, through the glasses on it. T: { x, z, y (top), hw, hd } half extents of the top.
export function through(g, who, T, { k = 0, d = 2.0, up = 0.1, size = 0.8, drop, off = 0, reach = 1.0, ...o } = {}) {
  const p = g.who(who), e = eyes(g, p), t = Math.atan2(T.x - e[0], T.z - e[2]) + k, sx = Math.sin(t), sz = Math.cos(t);
  // keep the lens clear of the table top
  const over = r => Math.abs(e[0] + sx * r - T.x) < T.hw + 0.15 && Math.abs(e[2] + sz * r - T.z) < T.hd + 0.15;
  for (let i = 0; i < 12 && over(d); i++) d += 0.05;
  const pos = [e[0] + sx * d, T.y + up, e[2] + sz * d];
  const C = single(g, p, { from: pos, size, drop: drop ?? size * 0.22, off, dof: 1, push: 0.03, clear: true, pinY: pos[1], ...o });
  // stand the glasses on the line of sight, on the table
  for (let r = Math.max(0.8, Math.min(reach, d * 0.5)); r < d - 0.6; r += 0.05) {
    const x = pos[0] - sx * r, z = pos[2] - sz * r;
    if (Math.abs(x - T.x) < T.hw - 0.1 && Math.abs(z - T.z) < T.hd - 0.1) { C.cheat = [x, T.y, z, t + Math.PI]; break; }
  }
  return C;
}

// The social club where the family celebrates (sets/socialclub.py): its light and the family's table.
export const CLUB = { place: 'A social club, Leith', set: 'socialclub', need: ['s_glasses'], look: 'overcast', inside: 'pub',
  ins: { bake: [0.9, 0.94, 0.98], bakeI: 1.0, lampI: 0.8, lamp: [1, 0.78, 0.55], pane: [1.2, 1.25, 1.3], amb: 0.1, sun: 0.6, aim: -4.8, air: 1.2, sat: 1.05, rim: [0.08, 0.08, 0.09], rim2: [0.08, 0.06, 0.04], rig: { fill: 0.8 } } };
export function club(g) {
  const c = { x: 0.8, z: -4.2, y: 0.72, hw: 0.75, hd: 0.42 };
  watch(g);
  seated(g, ['o0', 'o2', 'o1', 'o4', 'o6', 'o8'], { models: ['oldman', 'man2', 'oldwoman', 'man'], anims: ['sit', 'sitTalk', 'sitTable', 'sitThink'], seed: 8 });
  haze(g, [-4, 1.4, -4.5, 3, 2.8, 4.5], { n: 14, k: 0.7 });
  cheat(g, 's_glasses');
  // low across the glasses at each face
  c.on = (who, k = 0, size = 0.8, d = 2.0, o = {}) => through(g, who, c, { k, d, size, ...o });
  c.cams = { begbie: c.on('begbie', 0.02), sickboy: c.on('sickboy', 0.3, 0.8, 2.0, { off: 0.15 }), gav: c.on('gav', -0.36, 0.8, 2.0, { off: -0.12 }), mum: c.on('mum', -0.05, 0.78, 2.1, { up: 0.14 }), dad: c.on('dad', 0.25, 0.8, 1.7), renton: c.on(g.me, -0.25, 0.8, 1.7) };
  return c;
}

// Lets `fn` cameras name which way is up in the frame (`up: [x, y, z]`), for shots straight down or up,
// and lets people hold their mouths slack (`person.gape` 0..1).
export function steady(g) {
  if (g.draws.includes(g.steadied)) return;
  g.steadied = g.gfx(kit => {
    const { THREE } = kit, up = new THREE.Vector3(), held = new Map(); let st = null;
    const stop = beforeDraw(kit, () => {
      if (!st) for (const id in g.cast) { const f = kit.figure(id); if (f?.stage) { st = f.stage; break; } }
      const o = st?.fnOut; if (!o?.up || st.cine) return;
      const c = kit.camera; c.up.copy(up.set(...o.up)); c.lookAt(st.at); c.up.set(0, 1, 0);
      if (o.roll) c.rotateZ(o.roll * (st.opts.motion ?? 1));
      c.updateMatrixWorld();
    });
    return {
      update() {
        for (const id in g.cast) {
          const p = g.cast[id]; if (p.gape === undefined) continue; const f = kit.figure(id); if (!f?.showFace || held.has(f)) continue;
          const show = f.showFace.bind(f); held.set(f, show);
          f.showFace = W => { const k = g.cast[id]?.gape || 0; if (k > 0 && !f.speech) { const c = W.jawOpen !== undefined ? 'jawOpen' : 'talk'; W = { ...W, [c]: Math.max(W[c] || 0, k * (c === 'talk' ? 0.6 : 0.4)) }; } show(W); };
        }
      },
      dispose() { stop(); for (const f of held.keys()) delete f.showFace; },
    };
  });
}

// A photographed sky of our own (assets/tex/<name>.webp, made by `sky` in art/south/tk.py), which also lights the scene.
// `at` is the share across the picture to stand straight ahead along bearing `toward` (radians, as facings go).
// `fog` recolours the haze to sit with it. Call preloadSky(name) in an earlier scene to have it ready.
const skies = new Map();
export function preloadSky(name, max = 0) {
  if (typeof document === 'undefined') return Promise.resolve(null);
  const key = name + max;
  if (!skies.has(key)) skies.set(key, import('../../gfx/assets.js').then(A => A.tex(`tex/${name}.webp`, { srgb: false, flip: false, mips: false, pin: true, ...(max ? { max } : {}) })).catch(() => { skies.delete(key); return null; }));
  return skies.get(key);
}
export function sky(g, name, { at = 0.5, toward = Math.PI, range = 4, gain = 1, tint = [1, 1, 1], fog, haze = 0.3, avg, ground = [0.05, 0.05, 0.05] } = {}) {
  return g.gfx(kit => {
    const { THREE, view } = kit, S = view.sky, u = S.u, set = view.set; let gone = false, rt = null;
    const az = Math.atan2(Math.cos(toward), Math.sin(toward)) / (Math.PI * 2) + 0.5;
    preloadSky(name, kit.q.mat < 2 ? 1024 : 0).then(t => {
      if (!t || gone || view.set !== set) return;
      t.wrapS = THREE.RepeatWrapping;
      u.tSky.value = t; u.uRange.value = range * gain; u.uRot.value = at - az; u.uNight.value = 0; u.uFull.value = 0; u.uDisc.value = 0; u.uFogMix.value = haze;
      u.uTint.value.setRGB(...tint);
      if (fog) { u.uFog.value.setRGB(...fog); view.scene.fog.color.setRGB(...fog); }
      if (avg) view.skyAvg = avg;
      u.uEnv.value = 1; u.uGround.value.setRGB(...ground);
      const m = new THREE.Mesh(S.mesh.geometry, S.mat); m.frustumCulled = false; S.envScene.add(m);
      rt = S.pm.fromScene(S.envScene, 0.02, 0.1, 200); S.envScene.remove(m); u.uEnv.value = 0;
      view.scene.environment = view.env = rt.texture; view.lighting.fresh = true;
    });
    return { dispose() { gone = true; if (rt) { if (view.scene.environment === rt.texture) view.scene.environment = null; if (view.env === rt.texture) view.env = null; rt.dispose(); } } };
  });
}

// The glow of lamps carried by a vehicle: `lamps` is [[x, y, z, colour, size, strength, { dir, flash }]] in its own frame.
// Lamps with a `dir` shine that way; `flash` (0 or 1) alternates them, held steady when flashes are turned down.
export function lamps(g, P, list) {
  const st = { k: 1 };
  st.h = g.gfx(kit => {
    const { THREE, view } = kit, n = list.length, pos = new Float32Array(n * 12), col = new Float32Array(n * 12), sz = new Float32Array(n * 4), uv = [], idx = [];
    for (let i = 0; i < n; i++) { uv.push(-1, -1, 1, -1, 1, 1, -1, 1); idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('lc', new THREE.BufferAttribute(col, 3)); geo.setAttribute('sz', new THREE.BufferAttribute(sz, 1));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 lc; attribute float sz; varying vec2 vUv; varying vec3 vC;
        void main(){ vUv = uv; vC = lc; vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = -mv.z; mv.xyz *= max(0.0, 1.0 - 0.4 / max(d, 0.5)); mv.xy += uv * max(sz, d * 0.006); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vC; void main(){ float r = length(vUv); float a = exp(-r * 9.0) * 1.5 + exp(-r * 3.5) * 0.12; gl_FragColor = vec4(vC * a * (1.0 - smoothstep(0.7, 1.0, r)), 1.0); }` });
    const m = kit.add(new THREE.Mesh(geo, mat)); m.frustumCulled = false; m.renderOrder = 9;
    const C = list.map(l => new THREE.Color(l[3]));
    const stop = beforeDraw(kit, () => {
      m.visible = st.k > 0 && !!g.props[P.id] && !P.hidden; if (!m.visible) return;
      const c = Math.cos(P.ry), s = Math.sin(P.ry), cam = kit.camera.position, calm = view.flashK ?? 1;
      list.forEach(([x, y, z, , size, k, o = {}], i) => {
        const wx = P.x + x * c + z * s, wy = P.y + y, wz = P.z - x * s + z * c; let a = k * st.k;
        if (o.dir) { const dx = o.dir[0] * c + o.dir[1] * s, dz = -o.dir[0] * s + o.dir[1] * c, ex = cam.x - wx, ez = cam.z - wz, l = Math.hypot(ex, ez) || 1; a *= 0.08 + 0.92 * Math.pow(Math.max(0, (dx * ex + dz * ez) / l), 3); }
        if (o.flash !== undefined) { const ph = (g.time * 1.3 + o.flash * 0.5) % 1, on = ph < 0.1 || (ph > 0.18 && ph < 0.28) ? 1 : 0; a *= 0.3 + (on - 0.3) * calm; }
        for (let j = 0; j < 4; j++) { const q = i * 4 + j; pos[q * 3] = wx; pos[q * 3 + 1] = wy; pos[q * 3 + 2] = wz; col[q * 3] = C[i].r * a; col[q * 3 + 1] = C[i].g * a; col[q * 3 + 2] = C[i].b * a; sz[q] = size; }
      });
      geo.attributes.position.needsUpdate = geo.attributes.lc.needsUpdate = geo.attributes.sz.needsUpdate = true;
    });
    return { dispose: () => { stop(); scrap(kit); } };
  });
  return st;
}
