// Sets for cinematics in orbit and for flight.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { Stage, ropes, glowMat, sprite } from './env.js';
import { planet, skyDome, face } from './sky.js';
import { T_, U, material, surface } from './materials.js';
import { T } from './tuning.js';
import { column, drift, overflight } from './dressing.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// The orbital web: a band of habitats strung around the planet.
export function orbitalWeb(st, c, r, n = 60, tilt = 0.25, s = 1) {
  const g = new THREE.Group(); g.position.copy(c); g.rotation.set(tilt, 0, 0.15); st.root.add(g);
  const pts = [], ms = [], M = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + st.rnd(-0.03, 0.03), rr = r * st.rnd(0.98, 1.04), p = V3(Math.cos(a) * rr, st.rnd(-0.08, 0.08) * r, Math.sin(a) * rr); pts.push(p);
    const k = s * st.rnd(0.6, 1.3); ms.push(M.compose(p, q.setFromEuler(new THREE.Euler(st.rnd(0, 3), st.rnd(0, 3), 0)), V3(k, k, k)).clone());
  }
  g.add(st.kit.inst('webnode', ms, { cast: false }));
  const segs = []; pts.forEach((p, i) => { for (const d of [1, 2, 3]) segs.push([p, pts[(i + d) % n]]); });
  const im = ropes(st, segs, r * 0.0012, st.keep(glowMat(0xc8d8d0, 0.9, { transparent: true, opacity: 0.55 }))); g.add(im);
  st.ticks.push(dt => g.rotation.y += dt * 0.004);
  return g;
}

function cloudLayer(st, y, { c = 0xffffff, dark = 0x8090a8, cover = 0.5, scale = 0.0006, a = 1 } = {}) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { noise: { value: st.S.noise }, time: U.time, c: { value: new THREE.Color(c) }, d: { value: new THREE.Color(dark) }, fogC: { value: st.scene.fog?.color ?? new THREE.Color() }, cover: { value: cover }, sc: { value: scale }, al: { value: a } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform sampler2D noise; uniform float time, cover, sc, al; uniform vec3 c, d, fogC;
      float f(vec2 p){ return texture2D(noise, p).r * 0.55 + texture2D(noise, p * 2.3 + 0.3).g * 0.3 + texture2D(noise, p * 6.1).b * 0.15; }
      void main(){ vec2 p = vW.xz * sc + vec2(time * 0.002, 0.); float n = f(p), n2 = f(p + 0.02);
        float k = smoothstep(0.6 - cover * 0.3, 0.72 - cover * 0.3, n); float dist = length(vW - cameraPosition);
        vec3 col = mix(d, c, clamp(0.6 + (n - n2) * 5. + (n - 0.5) * 1.5, 0., 1.)); col = mix(col, fogC, smoothstep(800., 4000., dist) * 0.8);
        gl_FragColor = vec4(col, k * al * (1. - smoothstep(2500., 4500., dist)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const o = st.mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), m, 0, y, 0, { recv: false });
  st.ticks.push((dt, t, cam) => { o.position.x = cam.position.x; o.position.z = cam.position.z; });
  return o;
}

function puffs(st, n, len, { c = 0xffffff, a = 0.5, s0 = 40, s1 = 120, spread = 300, y0 = -80, y1 = 80, clear = 40 } = {}) {
  const m = st.keep(new THREE.SpriteMaterial({ map: st.S.puff, color: c, transparent: true, opacity: a, depthWrite: false }));
  for (let i = st.n(n); i--;) {
    const s = new THREE.Sprite(m); let x = st.rnd(-spread, spread); if (Math.abs(x) < clear) x += Math.sign(x || 1) * clear;
    s.position.set(x, st.rnd(y0, y1), st.rnd(-len - 400, 100)); s.scale.setScalar(st.rnd(s0, s1)); st.root.add(s);
  }
}

function ground(st, y, tex, { tint = 0xffffff, rep = 0.01, amp = 20, len = 1500, clearW = 0 } = {}) {
  const g = new THREE.PlaneGeometry(3000, len + 3000, 120, 160).rotateX(-Math.PI / 2).translate(0, 0, -len / 2), P = g.attributes.position, uv = g.attributes.uv;
  const h = (x, z) => y + (Math.sin(x * 0.01) * Math.cos(z * 0.013) + 0.5 * Math.sin(x * 0.031 + z * 0.02)) * amp * Math.min(1, Math.max(0, (Math.abs(x) - clearW) / 200 + (clearW ? 0 : 1))) + Math.max(0, Math.abs(x) - 300) * 0.25;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, h(x, z)); uv.setXY(i, x * rep, z * rep); }
  g.computeVertexNormals();
  st.mesh(g, surface(tex, { color: tint, roughness: 1, look: { geo: false, depth: 0, anchored: false, scale: 0.05, rim: 0 } }));
  return h;
}

export async function buildSpace(gfx, L, b, ch) {
  const st = new Stage(gfx, L, b, ch), shot = b.p.shot ?? 'pod';
  await st.load(['brin', 'pod', 'barrel', 'gilgamesh', 'webnode'], [], ['planet', 'planet_m']);
  st.shadowR = 80; await st.mood('space', { dir: [0.8, 0.35, 0.45] }); st.stars(); st.far = 12000; st.look.ao = 0;
  const pl = planet(st.S, { r: 1500, sun: st.sunDir, lights: ch.part >= 6 ? 0.8 : 0 }); pl.position.set(-500, -1500, -1600); face(pl, undefined, 1 + ch.part); st.root.add(pl);
  st.ticks.push(dt => pl.userData.body.rotation.y += dt * 0.004);
  const moon = planet(st.S, { kind: 'moon', r: 120, sun: st.sunDir, seg: 32 }); moon.position.set(1800, 700, -3500); st.root.add(moon);
  const spin = (o, v = 0.05) => { st.ticks.push(dt => o.rotateZ(dt * v)); return o; };
  st.shot = { r: 150, c: V3(0, 0, 0), a0: 0.9, a1: 1.8, h: 0.25 };
  if (shot === 'brin') { spin(st.put('brin', 0, 0, 0, 1, 0.3), 0.08); }
  else if (shot === 'barrel') {
    const pod = st.put('pod', 0, 0, 0, 1, 2.4); spin(pod, 0.03);
    const brin = st.put('brin', -160, 30, -260, 1, 1, { cast: false });
    const barrel = st.put('barrel', -120, -40, -200, 2.5, 0, { cast: false });
    st.shot = { r: 70, c: V3(-10, -5, -20), a0: 0.5, a1: 0.9, h: 0.2 };
    let boom = false, acc = 0;
    st.ticks.push((dt, t, cam, fx) => {
      if (!boom && t > 1) { boom = true; fx.explode(-160, 30, -260, 30); fx.explode(-130, 50, -250, 20); brin.visible = false; }
      if (boom && Math.random() < dt * 2) fx.explode(-160 + st.rnd(-50, 50), 30 + st.rnd(-30, 30), -260, 10);
      const u = (t % 40) / 40; barrel.position.set(-60 - u * 200, -30 - u * 160, -180 - u * 200); barrel.rotation.x += dt;
      acc += dt; while (acc > 0.03) { acc -= 0.03; const p = barrel.position; fx.flame(p.x, p.y, p.z, { n: 2, sp: 6, size: 22, life: 1.2, vx: 40, vy: 32, vz: 40 }); }
    });
  } else if (shot === 'pod') {
    spin(st.put('pod', 0, 0, 0, 1, 0.6), 0.03); st.shot = { r: 75, c: V3(0, 0, 0), a0: 1.2, a1: 2.0, h: 0.2 };
    if (ch.part >= 5) { const g = st.put('gilgamesh', -500, 120, -500, 0.8, 0.8, { cast: false }); const s = sprite(st, new THREE.Color(1.5, 2, 3), 120, 0, 0, 0, 0.8); g.add(s); s.position.set(0, 0, -170); st.ticks.push(dt => g.position.z += dt * 6); }
  } else if (shot === 'web') {
    pl.position.set(0, -200, -2600); pl.scale.setScalar(0.6);
    orbitalWeb(st, pl.position, 1100, 140, 0.3, 1.3);
    st.put('gilgamesh', 330, -150, -250, 0.8, 0, { cast: false }).lookAt(V3(-600, -200, -1500));
    st.shot = { r: 420, c: V3(60, -40, -250), a0: 0.25, a1: 0.05, h: 0.12 };
  } else if (shot === 'title') {
    pl.position.set(500, -700, -3200); pl.rotation.set(0.2, 2.2, 0.2); pl.userData.body.rotation.y = 0;
    orbitalWeb(st, pl.position, 1800, 120, 0.35, 1.5);
    const g = st.put('gilgamesh', 0, -10, 0, 0.5, -1.9); g.rotation.z = 0.2; st.ticks.push((dt, t) => { g.rotation.y = -1.9 + Math.sin(t * 0.05) * 0.15; });
  } else { spin(st.put('gilgamesh', 0, 0, 0, 1, 0.4), 0.01); st.shot = { r: 380, c: V3(0, 0, 0), a0: 0.8, a1: 1.4, h: 0.2 }; }
  if (shot !== 'web' && shot !== 'title') Object.assign(st.look, { ao: 0.6, aoR: st.shot.r / 25, contact: 0, gi: 0.6 });
  // Wreckage drifts where the Brin 2 was destroyed; an intact station and the far view of the web have none.
  if (shot === 'barrel') {
    const before = st.root.children.length; drift(st, 90, 20, 110, { c: V3(-160, 30, -260), s: 3 });
    const bits = st.root.children.slice(before); for (const o of bits) o.visible = false; st.ticks.push((dt, t) => { for (const o of bits) o.visible = t > 1; });
  } else if (shot !== 'web' && shot !== 'brin') drift(st, 50, st.shot.r * 0.45, st.shot.r * 1.1, { c: st.shot.c, s: st.shot.r / 180 });
  st.flush(); return st;
}

// Visual scale for each craft so all fit the same flight box.
export const CRAFT_VIEW = { drone: ['drone', 2.2], kite: ['kite', 1.8], airship: ['airship', 0.16], balloon: ['balloon', 0.45], elevator: ['capsule', 2], astro: [null, 3], voyager: ['voyager', 0.14], wreck: ['wreck', 1] };

export async function buildFlight(gfx, L, b, ch, S) {
  const st = new Stage(gfx, L, b, ch), env = L.env, len = S.len, shot = b.p.shot;
  const [cm] = CRAFT_VIEW[S.craft]; const base = cm ? [cm] : [];
  st.shadowR = 30; st.far = 9000; st.look.ao = 0;
  let rock = 'rocks0', rockK = 1;
  if (env === 'space') {
    await st.load([...base, 'gilgamesh', 'pod', 'webnode', 'hullbit', 'debris', 'rocks0', 'rocks1', 'drone', 'sensor'], ['hull', 'plate'], ['planet', 'planet_m']);
    await st.mood('space', { dir: [0.7, 0.5, 0.3] }); st.stars(); st.look.ao = 0;
    const pl = planet(st.S, { r: 2500, sun: st.sunDir, lights: ch.part >= 6 ? 0.8 : 0 }); pl.position.set(-600, -3100, -1500); face(pl, undefined, ch.part * 2); st.root.add(pl);
    st.ticks.push((dt, t, cam) => { pl.position.z = cam.position.z - 1500; });
    rock = 'debris'; rockK = 0.6;
    if (shot === 'web') { orbitalWeb(st, V3(0, -200, -len - 1500), 1300, 70, 1.2, 2); for (let i = 0; i < 18; i++) st.add('webnode', (i % 2 ? 1 : -1) * st.rnd(70, 300), st.rnd(-100, 120), -st.rnd(0, len + 500), st.rnd(0.8, 2), undefined, false); rock = 'webnode'; rockK = 0.07; }
    if (shot === 'gilgamesh') { const g = st.put('gilgamesh', 0, -20, -len - 330, 2.2, 0, { cast: false }); g.rotation.y = 0.5; g.position.x = -60; }
    if (shot === 'hull') {
      const hm = material('hull', {}, { geo: false, depth: 0, scale: 0.1, rim: 0 }); hm.vertexColors = false;
      const g = new THREE.CylinderGeometry(200, 200, len + 1200, 64, 1, true).rotateX(Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 30, uv.getY(i) * 60);
      st.mesh(g, hm, 0, -225, -len / 2);
      for (let i = 0; i < 120; i++) st.add(i % 4 ? 'hullbit' : 'sensor', st.rnd(-120, 120), -27, -st.rnd(-100, len + 500), st.rnd(1, 3.5), undefined, false);
      for (const m of st.batch['hullbit|n'].concat(st.batch['sensor|n'] ?? [])) { const x = m.elements[12]; m.elements[13] = -225 + Math.sqrt(200 * 200 - x * x) - 1; }
      pl.position.set(-2500, -1500, -3000); face(pl, undefined, 4);
    }
    if (b.p.foes === 'laser' && !shot) { st.laserSrc = st.put('pod', 150, 80, -500, 3, 0, { cast: false }); st.ticks.push((dt, t, cam) => { st.laserSrc.position.z = cam.position.z - 500; }); }
    if (S.goal === 'dodge') st.put('gilgamesh', -200, 60, 200, 1.5, 2.5, { cast: false });
    if (S.boss) { st.boss = st.put('pod', 0, 0, -90, 0.9, 0.5, { cast: false }); }
    Object.assign(st.look, { ao: 0.5, aoR: 1.5, contact: 0, gi: 0.5 });
    if (shot !== 'web') drift(st, 400, 32, 90, { len: Math.max(600, len + 200), s: 2.2 });
    if (shot === 'hull') overflight(st, 'hull', x => -225 + Math.sqrt(200 * 200 - x * x), len, 90);
    // drifting motes give a sense of speed
    const N = 1500, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) pos.set([st.rnd(-80, 80), st.rnd(-50, 50), -st.rnd(0, S.boss ? 6000 : len + 300)], i * 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    st.root.add(new THREE.Points(st.keep(pg), st.keep(new THREE.PointsMaterial({ color: 0x8899aa, size: 0.5, transparent: true, opacity: 0.7, depthWrite: false }))));
  } else if (env === 'sky' || env === 'edge') {
    await st.load([...base, 'webnode', 'airship', 'rocks0'], ['grass'], ['planet', 'planet_m']);
    const edge = env === 'edge', fall = S.craft === 'wreck';
    await st.mood('day', { env: 'env_sky', photo: 'bg_sky', envI: 0.6, fog: edge ? 0x4a78b8 : fall ? 0x7a7068 : 0x8fb0d8, fogD: edge ? 0.0004 : 0.0003, dir: [0.6, 0.55, 0.3], sunI: 2.8, top: 0x1f4f9a, look2: { ao: 0, rays: 0, exposure: 0.9, sat: 1.15 }, haze: null, air: { ground: -1e4, dustK: 0, bounceH: 1e5, age: 0.3 } });
    if (edge) {
      st.dome = skyDome({ top: 0x010208, hor: 0x2a5aa8, bot: 0x1a3050, sun: st.sunDir, sunCol: 0xfff4e0, stars: 1, noise: st.S.noise }); st.scene.add(st.dome);
      const pl = planet(st.S, { r: 4000, sun: V3(0.4, 0.8, -0.3) }); pl.position.set(0, -4600, -1500); face(pl, undefined, ch.part * 2); st.root.add(pl); st.ticks.push((dt, t, cam) => pl.position.z = cam.position.z - 1500);
      st.scene.fog = null;
      puffs(st, 30, len, { a: 0.15, y0: -260, y1: -120, s0: 100, s1: 250 });
      if (S.craft === 'elevator') {
        ropes(st, [[V3(0, -T.flyBoxY - 6, 200), V3(0, -T.flyBoxY - 6, -len - 3000), 3], [V3(30, -30, 200), V3(30, -30, -len - 3000)], [V3(-30, -30, 200), V3(-30, -30, -len - 3000)]], 0.4, st.keep(glowMat(0xd0e0e0, 1.2)));
        const segs = []; for (let z = 0; z > -len - 200; z -= 40) segs.push([V3(-30, -30, z), V3(0, -T.flyBoxY - 6, z - 20)], [V3(30, -30, z), V3(0, -T.flyBoxY - 6, z - 20)]); ropes(st, segs, 0.15);
        for (let i = 0; i < 20; i++) st.add('webnode', st.rnd(-400, 400), st.rnd(-100, 300), -len - st.rnd(200, 700), st.rnd(1.5, 3), undefined, false);
      }
      rock = 'cloud';
    } else {
      await st.sky({ mixK: 0.75, photoK: fall ? 0.5 : 0.9 });
      ground(st, -500, 'grass', { tint: 0x4f7a48, rep: 0.002, amp: 80, len });
      cloudLayer(st, -260, { cover: 0.3, scale: 0.0004, a: 0.9, c: 0xc8d0dc, dark: 0x60708c });
      cloudLayer(st, -160, { cover: 0.25, scale: 0.0007, c: fall ? 0x9a8c80 : 0xf0f2f6, dark: 0x7888a4 });
      puffs(st, 60, len, { c: fall ? 0x807870 : 0xe0e4ec, a: 0.35, clear: 70, y0: -120, y1: 40 });
      if (!fall) for (let i = 0; i < 4; i++) st.add('airship', (i % 2 ? 1 : -1) * st.rnd(120, 300), st.rnd(-40, 60), -st.rnd(200, len), 1, Math.PI + st.rnd(-0.5, 0.5), false);
      if (fall) drift(st, 200, 32, 90, { len: len + 200, s: 2.5 }); // wreckage falling alongside
      rock = 'cloud';
    }
  } else {
    // low flight over terrain
    const grey = env === 'grey', fire = b.p.fx === 'fire', night = b.p.time === 'night', forest = env === 'forest';
    const props = grey ? ['fungus', 'rocks0', 'rocks1'] : forest ? ['tree0', 'tree1', 'tree2', 'orbweb', 'rocks0', 'fern0'] : ['mound', 'deadtree', 'wartree', 'rocks0', 'rocks1', 'tent0', 'pillar', 'tree2'];
    await st.load([...base, ...props], [grey ? 'cliff' : forest ? 'ground' : 'mud']);
    await st.mood(fire ? 'fire' : night ? 'night' : 'day', grey ? { env: 'env_dusk', fog: 0x8c8c8a, fogD: 0.0022, top: 0x55585c, sun: 0xffffff, sunI: 2.2, photo: null, look2: { sat: 0.3, ao: 0.5, aoR: 2, contact: 0, rays: 0.3 }, haze: { density: 0.0012, height: 50, base: -40, canopy: 0.6, reach: 250, sun: 0.35, mist: 0.15 }, air: { ground: -40, grimeH: 10, bounceH: 40, dustK: 0.3 } } : { fogD: forest ? 0.006 : 0.003, look2: { ao: 0.5, aoR: 2, contact: 0 }, haze: { density: forest ? 0.0016 : 0.0012, height: 40, base: forest ? -22 : -40, canopy: 0.7, reach: 220, sun: forest ? 0.35 : 0.3, mist: 0.12 }, air: { ground: forest ? -22 : -40, grimeH: 8, bounceH: 30 } });
    await st.sky(grey ? { clouds: 0.7 } : { mixK: 0.6 });
    const y = forest ? -22 : -40;
    const h = ground(st, y, grey ? 'cliff' : forest ? 'ground' : 'mud', { tint: grey ? 0x999999 : forest ? 0x8a8a70 : 0xb0a090, rep: 0.03, amp: grey ? 25 : 8, len, clearW: 60 });
    const place = (n, c, x0, x1, s0, s1) => { for (let i = st.n(c); i--;) { const x = (i % 2 ? 1 : -1) * st.rnd(x0, x1), z = -st.rnd(-100, len + 400); st.add(n, x, h(x, z) - 1, z, st.rnd(s0, s1), undefined, false); } };
    if (grey) { place('fungus', 260, 45, 500, 2, 6); place('fungus', 60, 0, 45, 0.6, 1.2); place('rocks0', 80, 40, 300, 5, 15); rock = 'fungus'; rockK = 0.12; puffs(st, 40, len, { c: 0xaaaaaa, a: 0.25 }); }
    else if (forest) { place('tree0', 160, 42, 250, 2.2, 3.2); place('tree1', 120, 50, 300, 2.2, 3); place('tree2', 100, 36, 120, 2, 3); place('fern0', 300, 0, 60, 8, 16); place('tree2', 80, 0, 40, 0.25, 0.3); for (let i = 0; i < 20; i++) st.add('orbweb', (i % 2 ? 1 : -1) * st.rnd(35, 60), st.rnd(0, 30), -st.rnd(0, len), 3, undefined, false); rock = 'trunk';
      if (b.p.end === 'web') { const w = st.put('orbweb', 0, 0, -len - 15, 9, 0, { cast: false }); w.material = st.keep(new THREE.MeshStandardMaterial({ map: T_.web, emissiveMap: T_.web, emissive: 0x777777, roughness: 0.4, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); } }
    else {
      place('mound', 30, 80, 500, 1.5, 4); place(fire ? 'deadtree' : 'wartree', 150, 40, 300, fire ? 2 : 3, fire ? 3.5 : 5);
      if (fire) { place('pillar', 30, 50, 200, 3, 4); for (let i = 0; i < 40; i++) { const x = st.rnd(-250, 250), z = -st.rnd(0, len + 200); st.emitters.push({ kind: 'fire', x, y: h(x, z), z, s: 12 }); } puffs(st, 60, len, { c: 0x302018, a: 0.5 }); rock = 'cloud'; }
      else { st.put('mound', 0, -140, 120, 6, 0, { cast: false }); rock = 'spire'; }
    }
    overflight(st, fire ? 'battle' : env, h, len);
    if (forest) drift(st, 220, 30, 70, { len: len + 200, s: 3, kinds: { leaf: 1 } });
  }
  // obstacles from the simulation
  const cloudM = st.keep(new THREE.SpriteMaterial({ map: st.S.puff, color: b.p.fx === 'fire' ? 0x2a1a14 : env === 'edge' ? 0x8794b0 : 0x6a7488, transparent: true, opacity: 0.85, depthWrite: false }));
  for (const r of S.rocks) {
    let o;
    if (rock === 'cloud') { o = new THREE.Group(); for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(cloudM); s.position.set(st.rnd(-1, 1) * r.r * 0.5, st.rnd(-1, 1) * r.r * 0.5, st.rnd(-2, 2)); s.scale.setScalar(r.r * 3); o.add(s); } st.root.add(o); }
    else if (rock === 'trunk' || rock === 'spire') { const m = material(rock === 'trunk' ? 'bark' : 'soil'); m.vertexColors = false; o = st.mesh(column(r.r * 0.8, r.r * 0.55, 160, { seg: 20, rows: 32, tile: r.r * 1.6, rough: rock === 'trunk' ? 0.08 : 0.14, seed: r.k * 9 }), m); r.col = true; }
    else { o = st.put(rock, 0, 0, 0, r.r * rockK, r.k * 6, { cast: false }); o.userData.dy = rock === 'fungus' ? -r.r : 0; if (env === 'space') o.userData.spin = 0.2 + r.k; }
    o.position.set(r.x, r.y + (o.userData.dy ?? 0), r.z); r.obj = o;
  }
  st.ticks.push(dt => { for (const r of S.rocks) if (r.obj?.userData.spin) r.obj.rotation.x += dt * r.obj.userData.spin; });
  st.flush(); return st;
}
