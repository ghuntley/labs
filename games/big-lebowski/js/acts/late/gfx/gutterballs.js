// The dream: stars, titles, the chorus, giant pins and giant shears.
import { bag, rnd, glow, softTex, instances, puff, V3 } from './common.js';
import { Chorus, formation } from './chorus.js';
import { poses } from './poses.js';
import { actorLight } from '../../../cast/actor.js';
import { fogU } from '../../../gfx/materials.js';

const SKY_V = `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;
const SKY_F = `uniform float uT; uniform float uK; uniform vec3 uNeb; uniform vec3 uMoon; uniform float uMoonK; varying vec3 vD;
float h(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
float stars(vec3 d, float s){ vec3 p = d * s, i = floor(p), f = fract(p) - .5; float r = h(i); if (r < .93) return 0.;
  vec3 o = vec3(h(i + 1.), h(i + 2.), h(i + 3.)) - .5; float l = length(f - o * .5); return smoothstep(.18, 0., l) * (.6 + .4 * sin(uT * 2. + r * 90.)) * (r - .9) * 10.; }
void main(){ vec3 d = normalize(vD);
  float c = stars(d, 90.) + stars(d, 160.) * .6;
  float nb = n3(d * 3. + uT * .02) * .6 + n3(d * 7.) * .3 + n3(d * 15.) * .1;
  vec3 col = vec3(c) * 1.6 + uNeb * smoothstep(.45, .95, nb);
  float m = dot(d, uMoon);
  if (uMoonK > 0.) { float disc = smoothstep(.9975, .9978, m); col += uMoonK * (vec3(1.5, 1.5, 1.6) * disc * (.7 + .4 * n3(d * 60.)) + vec3(.25, .3, .5) * pow(max(m, 0.), 60.)); }
  gl_FragColor = vec4(col * uK, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Light for each island: key strength and colour, ambient, fog, stars.
const LIGHT = {
  titles: { key: 3, col: [1, 0.95, 0.9], amb: 0.3, fog: 0, sky: 0, neb: [0, 0, 0], dir: [0.5, 0.6, 0.6] },
  hall: { key: 1.6, col: [0.8, 0.85, 1], amb: 0.12, fog: 0.02, sky: 0, neb: [0, 0, 0], dir: [0.2, 0.8, -0.6] },
  shoes: { key: 2.6, col: [0.95, 0.95, 1], amb: 0.35, fog: 0, sky: 1, neb: [0.05, 0.07, 0.16], dir: [0.3, 0.7, 0.7], moon: 1 },
  stair: { key: 2.8, col: [1, 0.97, 0.95], amb: 0.35, fog: 0.006, sky: 1, neb: [0.08, 0.04, 0.14], dir: [0.4, 0.8, 0.5] },
  stage: { key: 3.0, col: [1, 0.95, 0.9], amb: 0.4, fog: 0.004, sky: 1, neb: [0.14, 0.04, 0.12], dir: [0.35, 0.85, 0.45] },
  lane: { key: 2.8, col: [1, 0.93, 0.85], amb: 0.4, fog: 0.012, sky: 1, neb: [0.05, 0.08, 0.16], dir: [0.3, 0.9, 0.3] },
  void: { key: 1.5, col: [0.75, 0.8, 1], amb: 0.1, fog: 0.035, sky: 0.15, neb: [0.08, 0, 0.01], dir: [-0.4, 0.8, 0.4] },
};

function scrawl(c, text, x, y, size, seed = 1) {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  c.font = `900 ${size}px "Arial Black", Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(text).width; let px = x - w / 2; c.textAlign = 'left';
  for (const ch of text) {
    const cw = c.measureText(ch).width; c.save(); c.translate(px + cw / 2, y + (r() - 0.5) * size * 0.12); c.rotate((r() - 0.5) * 0.16);
    c.fillStyle = '#fff'; c.fillText(ch, -cw / 2, 0); c.restore(); px += cw * 1.04;
  }
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 500; i++) { c.fillRect(x - w / 2 + r() * w * 1.05, y - size / 2 + r() * size, 1 + r() * 5, 1 + r() * 2); }
  c.globalCompositeOperation = 'source-over';
}

export default function (S, g) {
  const { THREE, lit, canvasTex, propMesh, loadProps } = S.kit, B = bag(S), v = S.v, hi = v.q.mat > 1;
  poses(S);
  let sky, isle = null, chorus = null, T = null, lane = null, chase = null, pulse = 0, floor = null;
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V3(), Sc = V3();
  const put = (x, y, z, s = 1, rx = 0, ry = 0, rz = 0) => M4.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), Sc.setScalar(s));
  const lights = [];

  function light(name) {
    const L = LIGHT[name]; isle = name;
    v.sunDir.set(...L.dir).normalize(); v.sun.color.setRGB(...L.col); v.sun.intensity = L.key;
    S.kit.G.uSunDir.value.copy(v.sunDir); S.kit.G.uSunCol.value.setRGB(...L.col).multiplyScalar(L.key);
    v.scene.environmentIntensity = L.amb * 1.6;
    if (v.q.mat === 0) { v.hemi.intensity = 1.5; v.hemi.color.setRGB(1, 1, 1); }
    actorLight?.uFill?.value.setRGB(0.16, 0.15, 0.18).multiplyScalar(L.amb * 2.5); actorLight?.uRim?.value.setRGB(0.25, 0.22, 0.35).multiplyScalar(L.amb * 2.5);
    v.scene.fog.color.setRGB(0, 0, 0); v.scene.fog.density = L.fog; fogU.fogX.value.set(0, 0.0001, 0, 1); fogU.fogSun.value.setRGB(0, 0, 0);
    if (v.post) { v.post.ao.uniforms.uContact.value = 0.4; v.post.vol.uniforms.uSunCol.value.setRGB(0, 0, 0); }
    sky.material.uniforms.uK.value = L.sky; sky.material.uniforms.uNeb.value.setRGB(...L.neb); sky.material.uniforms.uMoonK.value = L.moon || 0;
    for (const l of lights.splice(0)) v.removeLight(l);
    const add = (p, c, i, r) => { const l = v.addLight(p, c, i, r, 'fill'); lights.push(l); return l; };
    if (name === 'hall') add([0, 4, -34], '#c8d0ff', 6, 30);
    if (name === 'shoes') add([201, 3.5, 6], '#fff0e0', 1.2, 10);
    if (name === 'stage') { add([600, 6, 4], '#ffd8c0', 3, 16); add([600, 5, -6], '#ffc070', 2, 12); }
    if (name === 'stair' || name === 'lane' || name === 'void') add([0, 3, 0], name === 'void' ? '#ff5040' : '#ffe0c8', name === 'void' ? 1.2 : 1.5, 12);
  }

  // ---------------------------------------------------------------- titles
  function titles() {
    const grp = B.add(new THREE.Group()); grp.position.set(1200, 0, 0);
    const word = (text, w, size, seed) => { const t = canvasTex(1024, 256, (c, W, H) => scrawl(c, text, W / 2, H / 2, size, seed)); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: new THREE.Color(1.6, 1.6, 1.6) })); grp.add(m); return m; };
    const pin = propMesh('late_pin'); pin.scale.setScalar(7); const piv = new THREE.Group(); pin.position.y = -1.33; piv.add(pin); grp.add(piv);
    const balls = [-1, 1].map(s => { const b = propMesh('late_ball'); b.scale.setScalar(8); const q = new THREE.Group(); b.position.y = -0.86; q.add(b); grp.add(q); q.userData.s = s; return q; });
    const letters = [...'GUTTERBALLS'].map((ch, i) => { const t = canvasTex(128, 160, (c, W, H) => scrawl(c, ch, W / 2, H / 2, 130, i + 3)); const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: new THREE.Color(1.8, 1.8, 1.8) })); grp.add(m); return m; });
    return { grp, a: word('JACKIE TREEHORN', 4.2, 110, 5), b: word('PRESENTS', 2.2, 150, 9), piv, balls, letters, kick: 0 };
  }
  function drawTitles(dt) {
    const st = g.vars.title || 0, u = g.vars.tu || 0, t = g.time; T.grp.visible = st > 0; if (!st) return;
    T.kick = Math.max(0, T.kick - dt * 3);
    T.a.visible = T.b.visible = st === 1; T.a.position.set(0, 1.35, 0); T.b.position.set(0, 0.85, 0); T.a.material.opacity = Math.min(1, u * 2); T.b.material.opacity = Math.min(1, Math.max(0, u * 2 - 0.8));
    T.piv.visible = st < 3;
    if (st === 1) { T.piv.position.set((1 - u) * -6, -0.6, 0); T.piv.rotation.set(0, 0, -Math.PI / 2 + (1 - u) * 6); }
    if (st === 2) { T.piv.position.set(0, -0.5 + T.kick * 0.3, 0.3); T.piv.rotation.set(0, t, -Math.PI / 2 * (1 - u) + T.kick * 0.4); }
    T.balls.forEach((b, i) => { b.visible = st >= 2; const s = b.userData.s, e = st === 2 ? u : 1; b.position.set(s * (1.25 + (1 - e) * 5 + T.kick * 0.15), st === 3 ? -0.7 - u * 0.3 : -0.9, -0.3); b.rotation.set(0, t * s * 1.5 + T.kick, 0); });
    T.letters.forEach((m, i) => {
      m.visible = st === 3 || (st === 2 && i < (g.vars.knocks || 0) * 2);
      const a = (i / 10 - 0.5) * 2.2, jit = Math.floor(t * 8) + i;
      if (st === 3) { m.position.set(Math.sin(a) * 2.6 * (0.3 + 0.7 * u), Math.cos(a) * 1.6 - 0.4 + Math.sin(jit) * 0.02, 1); m.rotation.z = -a * 0.6 + Math.sin(jit * 3) * 0.06; m.scale.setScalar(0.4 + u * 0.8); }
      else { m.position.set((i - 5) * 0.5, 1.5 + Math.sin(jit) * 0.03, 0.5); m.rotation.z = Math.sin(jit * 3) * 0.1; m.scale.setScalar(0.9); }
    });
  }

  // ---------------------------------------------------------------- the lane
  function laneSet() {
    const L = g.x.lane, n = hi ? 120 : 56;
    const ch = new Chorus(S, n, hi); B.add(ch.mesh); ch.u.uFog.value = 0.012;
    const rack = instances(S, 'late_pin', 10, { shadow: true }); B.add(rack);
    const pins = []; let k = 0;
    for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) pins.push({ x: (i - r / 2) * 1.9, z: -L.len - r * 1.65, v: [rnd(5) + (i - r / 2) * 3, 5 + Math.random() * 6, -6 - Math.random() * 8], w: [rnd(6), rnd(6)], p: null, i: k++ });
    const star = new THREE.OctahedronGeometry(0.22); star.scale(1, 1.4, 0.5);
    const stars = B.add(new THREE.InstancedMesh(star, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 0.6) }), 80)); stars.frustumCulled = false; stars.count = 0;
    const obst = B.add(instances(S, 'late_pin', 16));
    const hoops = B.add(new THREE.InstancedMesh(new THREE.TorusGeometry(1.5, 0.07, 8, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 3) }), 6)); hoops.frustumCulled = false; hoops.count = 0;
    // arches of light over the lane
    const arches = B.add(new THREE.InstancedMesh(new THREE.TorusGeometry(4.2, 0.06, 6, 32, Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1) }), 24)); arches.frustumCulled = false;
    for (let i = 0; i < 24; i++) { arches.setMatrixAt(i, put(L.x, 0, 10 - i * 15)); arches.setColorAt(i, new THREE.Color(1, 1, 1)); }
    // the lane runs on behind the start
    const back = B.add(new THREE.Mesh(new THREE.PlaneGeometry(L.half * 2, 60).rotateX(-Math.PI / 2), lit('#3a3a40', { roughness: 0.3 }))); back.position.set(L.x, -0.01, 50);
    return { L, ch, rack, pins, stars, obst, hoops, arches, t: 0 };
  }
  function drawLane(dt, beat) {
    const { L, ch } = lane, z = g.me.z, gap = hi ? 2.2 : 4, first = Math.floor((-z - 12) / gap);
    for (let i = 0; i < ch.n; i++) {
      const side = i % 2 ? 1 : -1, k = first + (i >> 1), zz = -k * gap, row = ((k % 2) + 2) % 2;
      const on = zz < 15 && zz > -L.len + 12;
      ch.set(i, L.x + side * (3.6 + row * 1.1), 0, zz, -side * Math.PI / 2 + side * 0.3, k * 0.25, row ? 1 : 2, 0.25 + 0.15 * Math.sin(beat * 1.5 + k * 0.5), on ? 1 : 0);
    }
    ch.u.uBeat.value = beat; ch.flush();
    let ns = 0, no = 0, nh = 0;
    for (const it of g.vars.items || []) {
      const d = -it.d; if (d < z - 90 || (it.done && (it.k !== 'pin' || d > z + 5)) || (it.k === 'hoop' && it.done)) continue;
      if (it.k === 'star' && ns < 80) lane.stars.setMatrixAt(ns++, put(L.x + it.x, 0.6 + Math.sin(g.time * 3 + it.d) * 0.08, d, 1, 0, g.time * 3 + it.d));
      if (it.k === 'pin' && no < 16) lane.obst.userData.set(no++, put(L.x + it.x, 0, d, 3.2, it.hit ? -1.4 : 0));
      if (it.k === 'hoop' && nh < 6) lane.hoops.setMatrixAt(nh++, put(L.x, 1.3, d, 1 + Math.sin(beat * Math.PI) * 0.05));
    }
    lane.stars.count = ns; lane.stars.instanceMatrix.needsUpdate = true; lane.obst.userData.flush(no); lane.hoops.count = nh; lane.hoops.instanceMatrix.needsUpdate = true;
    const C = new THREE.Color();
    for (let i = 0; i < 24; i++) { const k = 0.6 + 1.8 * Math.max(0, Math.sin(beat * Math.PI * 0.5 - i * 0.8)); lane.arches.setColorAt(i, C.setHSL((i * 0.08 + beat * 0.02) % 1, 0.8, 0.5).multiplyScalar(k)); }
    lane.arches.instanceColor.needsUpdate = true;
    if (g.vars.struck) lane.t += dt;
    for (const p of lane.pins) {
      const t = lane.t; lane.rack.userData.set(p.i, put(L.x + p.x + p.v[0] * t, Math.max(0, p.v[1] * t - 4 * t * t), p.z + p.v[2] * t, 8, p.w[0] * t, 0, p.w[1] * t));
    }
    lane.rack.userData.flush();
    // barrel roll about the body's long axis
    const F = S.figs.me; if (F) { F.f.root.rotation.z = g.vars.spin || 0; const s = g.vars.spin || 0; F.f.root.position.x += Math.sin(s) * 0.3; F.f.root.position.y += (1 - Math.cos(s)) * 0.3; }
    if (lights[0]) lights[0].p = [g.me.x + 1, 3, z + 1];
  }

  // ---------------------------------------------------------------- the chase
  function chaseSet() {
    const shears = ['uli', 'kiefer', 'franz'].map(id => {
      const grp = B.add(new THREE.Group()), a = propMesh('late_shearblade'), b = propMesh('late_shearblade'); b.scale.x = -1; a.position.z = 0.012;
      const inner = new THREE.Group(); inner.add(a, b); inner.rotation.x = Math.PI / 2 - 0.25; inner.scale.setScalar(1.1); grp.add(inner); return { id, grp, a, b };
    });
    const pins = B.add(instances(S, 'late_pin', 24));
    const bars = B.add(new THREE.InstancedMesh(new THREE.BoxGeometry(11, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.3, 0.3) }), 12)); bars.frustumCulled = false; bars.count = 0;
    const stars = B.add(new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 0.6) }), 16)); stars.frustumCulled = false; stars.count = 0;
    // faint marks on the floor give a sense of speed
    const marks = B.add(new THREE.InstancedMesh(new THREE.PlaneGeometry(0.15, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.08, 0.1) }), 120)); marks.frustumCulled = false;
    for (let i = 0; i < 120; i++) marks.setMatrixAt(i, put(g.x.void.x + (i % 2 ? 5.5 : -5.5), 0, 20 - 20 + Math.floor(i / 2) * 5));
    const lamps = [-1, 1].map(s => { const l = B.add(glow('#fff4dc', 6, 4)); l.visible = false; l.userData.s = s; return l; });
    return { shears, pins, bars, stars, lamps };
  }
  function drawChase() {
    const X = g.x.void.x, z = g.me.z;
    for (const s of chase.shears) {
      const a = g.cast[s.id]; s.grp.visible = !a.hidden; if (a.hidden) continue;
      const [x, y, zz] = g.up(a, 0, 1.25, 0.75); s.grp.position.set(x, y, zz); s.grp.rotation.y = a.ry;
      const o = 0.05 + (a.v.k || 0) * 0.4; s.a.rotation.z = -o; s.b.rotation.z = o;
    }
    let np = 0, nb = 0, ns = 0;
    for (const o of g.vars.obs || []) {
      if (o.d > z + 80 || o.d < z - 10) continue;
      if (o.k === 'pin') for (let j = -1; j <= 1; j++) if (np < 24) chase.pins.userData.set(np++, put(X + o.x + j * 0.6, 0, o.d + Math.abs(j) * 0.5, 4.5, o.hit ? 1.4 : 0));
      if (o.k === 'bar' && nb < 12) chase.bars.setMatrixAt(nb++, put(X, 0.5, o.d));
      if (o.k === 'star' && !o.done && ns < 16) chase.stars.setMatrixAt(ns++, put(X + o.x, 1.1, o.d, 1, 0, g.time * 4));
    }
    chase.pins.userData.flush(np); chase.bars.count = nb; chase.bars.instanceMatrix.needsUpdate = true; chase.stars.count = ns; chase.stars.instanceMatrix.needsUpdate = true;
    if (lights[0]) lights[0].p = g.game ? [g.me.x, 3.5, z - 3] : [X + 1.5, 3, -1.5];
    for (const l of chase.lamps) { const k = g.vars.lights || 0; l.visible = k > 0; if (k) { l.position.set(X + l.userData.s * 1.2, 1.0, z - 8 + k); l.scale.setScalar(3 + k * 4); } }
  }

  return {
    async load() {
      await loadProps(['late_pin', 'late_ball', 'late_shearblade']);
      sky = B.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, uniforms: { uT: { value: 0 }, uK: { value: 1 }, uNeb: { value: new THREE.Color() }, uMoon: { value: V3(0, 0.36, -1).normalize() }, uMoonK: { value: 0 } } })));
      sky.frustumCulled = false; sky.renderOrder = -10;
      v.sky.mesh.visible = false; B.undo(() => { v.sky.mesh.visible = true; });
      const id = g.sc.id;
      if (id === 'titles') T = titles();
      if (id === 'number') {
        chorus = new Chorus(S, hi ? 72 : 40, hi); B.add(chorus.mesh);
        // a soft pool of coloured light that follows the music
        floor = B.add(new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0x000000 })));
        floor.position.set(g.x.stage.x, 0.03, 0);
      }
      if (id === 'glide') lane = laneSet();
      if (id === 'chase') chase = chaseSet();
      light(g.vars.isle);
    },
    cue(name, d) {
      if (name === 'step' && d.q) { pulse = 1; if (T) T.kick = 1; }
      if (name === 'strike') for (let i = 0; i < 40; i++) puff(S, [g.x.lane.x + rnd(3), 1 + Math.random() * 3, -g.x.lane.len], [rnd(8), Math.random() * 8, rnd(6)], { add: true, c: [4, 2.5 + Math.random() * 2, 1 + Math.random() * 3], s: 0.3, s2: 0, a: 1, life: 2, g: 4 });
    },
    update(dt) {
      if (g.vars.isle !== isle) light(g.vars.isle);
      const beat = g.vars.beat || g.time * 1.87; sky.material.uniforms.uT.value = g.time; pulse = Math.max(0, pulse - dt * 3);
      if (T) drawTitles(dt);
      if (isle === 'stair' && lights[0]) lights[0].p = [g.me.x + 1.5, g.me.y + 3, g.me.z + 2];
      if (chorus) {
        chorus.mesh.visible = floor.visible = isle === 'stage';
        if (isle === 'stage') {
          const X = g.x.stage.x, f = g.vars.form || 'ranks', k = chorus.ready ? 1 - Math.exp(-dt * 2.5) : 1; chorus.ready = true;
          chorus.list.forEach((d, i) => {
            const [x, z, r, l, st, ph] = formation(f, i, chorus.n, beat);
            d.x += (x - d.x) * k; d.z += (z - d.z) * k; d.lean += (l - d.lean) * k;
            let dr = (r - d.ry) % (Math.PI * 2); if (dr > Math.PI) dr -= Math.PI * 2; if (dr < -Math.PI) dr += Math.PI * 2; d.ry += dr * k;
            chorus.set(i, X + d.x, 0, d.z, d.ry, ph, st, d.lean, 1);
          });
          chorus.u.uBeat.value = beat; chorus.u.uAmp.value = f === 'ranks' ? 0.5 : 1; chorus.flush();
          const c = Math.min(1, (g.vars.combo || 0) / 10);
          floor.material.color.setHSL((beat * 0.03) % 1, 0.8, 0.5).multiplyScalar((0.12 + c * 0.2 + pulse * 0.15 * S.opts.flash + (g.vars.raise || 0) * 0.2));
          if (lights[0]) lights[0].c = f === 'ranks' ? '#ffd8c0' : ['#ffd0e0', '#d0e0ff', '#ffe8b0', '#e0d0ff'][Math.floor(beat / 8) % 4];
        }
      }
      if (lane) drawLane(dt, beat);
      if (chase) drawChase();
    },
    dispose() { B.free(); },
  };
}
