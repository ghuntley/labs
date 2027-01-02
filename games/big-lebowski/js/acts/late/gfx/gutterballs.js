// The dream: stars, titles, the chorus, giant pins and giant shears.
import { bag, rnd, glow, softTex, instances, puff, V3 } from './common.js';
import { Chorus, formation, OVERHEAD, fanGeometry } from './chorus.js';
import { loadPoses } from './poses.js';
import { actorLight } from '../../../cast/actor.js';
import { fogU } from '../../../gfx/materials.js';

const SKY_V = `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;
const SKY_F = `uniform float uT; uniform float uK; uniform vec3 uNeb; uniform vec3 uMoon; uniform float uMoonK; varying vec3 vD;
float h(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
float stars(vec3 d, float s){ vec3 p = d * s, i = floor(p), f = fract(p) - .5; float r = h(i); if (r < .94) return 0.;
  vec3 o = vec3(h(i + 1.), h(i + 2.), h(i + 3.)) - .5; float l = length(f - o * .5); return smoothstep(.16, 0., l) * (.65 + .35 * sin(uT * 2. + r * 90.)) * (r - .92) * 12.; }
float fbm(vec3 p){ return n3(p) * .5 + n3(p * 2.1) * .27 + n3(p * 4.3) * .15 + n3(p * 8.7) * .08; }
void main(){ vec3 d = normalize(vD);
  float c = stars(d, 110.) + stars(d, 190.) * .6;
  vec3 col = vec3(c) * 1.5 + uNeb * smoothstep(.4, .9, fbm(d * 3. + uT * .01));
  if (uMoonK > 0.) {
    // a painted night sky: deep blue, drifting cloud, a full moon
    float m = dot(d, uMoon);
    vec3 sky = mix(vec3(.008, .013, .03), vec3(.003, .005, .014), smoothstep(0., .8, d.y)) + vec3(.015, .025, .05) * pow(max(m, 0.), 10.);
    vec3 q = vec3(d.x * 2.2 + uT * .01, d.y * 5., d.z * 2.2);
    float cl = smoothstep(.45, .75, fbm(q + 3.));
    float disc = smoothstep(.9978, .998, m);
    vec3 moon = vec3(.5, .54, .64) * (.6 + .5 * fbm(d * 70.));
    vec3 night = mix(sky + col * .3, moon, disc) + vec3(.03, .04, .07) * pow(max(m, 0.), 120.);
    night = mix(night, vec3(.02, .028, .05) + vec3(.06, .075, .11) * pow(max(m, 0.), 20.) * (.5 + fbm(q * 2.)), cl * .85);
    col = mix(col, night * smoothstep(-.15, .05, d.y), uMoonK);
  }
  gl_FragColor = vec4(col * uK, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Darkens the floor away from a centre and lays a coloured pool of light in the middle.
const POOL_V = `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const POOL_F = `uniform vec4 uC; uniform vec3 uCol; uniform float uDim; uniform float uT; uniform float uRays; varying vec3 vW;
void main(){ vec2 p = vW.xz - uC.xy; float r = length(p);
  float dark = max(uDim, smoothstep(uC.z, uC.w, r));
  float a = atan(p.y, p.x); float rays = .5 + .5 * cos(a * 12. + uT); rays = mix(1., .4 + rays, uRays);
  vec3 glow = uCol * (1. - smoothstep(0., uC.z * 1.1, r)) * rays;
  gl_FragColor = vec4(glow, dark); }`;

// Light for each island: key strength and colour, ambient, fog, stars.
const LIGHT = {
  titles: { key: 3, col: [1, 0.95, 0.9], amb: 0.35, fog: 0, sky: 0, neb: [0, 0, 0], dir: [0.5, 0.6, 0.6] },
  hall: { key: 2.4, col: [0.85, 0.88, 1], amb: 0.08, fog: 0.012, sky: 0, neb: [0, 0, 0], dir: [0.55, 0.6, -0.55] },
  shoes: { key: 3.0, col: [0.95, 0.96, 1], amb: 0.35, fog: 0, sky: 1, neb: [0, 0, 0], dir: [0.2, 0.5, 0.85], moon: 1 },
  stair: { key: 2.8, col: [1, 0.97, 0.95], amb: 0.3, fog: 0.006, sky: 1, neb: [0.02, 0.02, 0.05], dir: [0.3, 0.85, 0.45] },
  stage: { key: 2.8, col: [1, 0.94, 0.86], amb: 0.32, fog: 0.006, sky: 0.8, neb: [0.03, 0.02, 0.05], dir: [0.3, 0.85, 0.45] },
  lane: { key: 2.8, col: [1, 0.92, 0.82], amb: 0.35, fog: 0.014, sky: 0.9, neb: [0.02, 0.03, 0.07], dir: [0.3, 0.9, -0.3] },
  void: { key: 2.6, col: [0.85, 0.88, 1], amb: 0.22, fog: 0.022, sky: 0.25, neb: [0.05, 0, 0.01], dir: [0.4, 0.75, -0.5] },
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
  for (let i = 0; i < 500; i++) c.fillRect(x - w / 2 + r() * w * 1.05, y - size / 2 + r() * size, 1 + r() * 5, 1 + r() * 2);
  c.globalCompositeOperation = 'source-over';
}
const ease = u => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };

export default function (S, g) {
  const { THREE, lit, canvasTex, propMesh, loadProps } = S.kit, B = bag(S), v = S.v, hi = v.q.mat > 1;
  let sky, isle = null, chorus = null, T = null, lane = null, chase = null, pulse = 0, floor = null, dim = 0, fans = null, blobs = null;
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V3(), Sc = V3(), C = new THREE.Color();
  const put = (x, y, z, s = 1, rx = 0, ry = 0, rz = 0) => M4.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), Sc.setScalar(s));
  const lights = [];
  const many = (geo, mat, n) => { const m = B.add(new THREE.InstancedMesh(geo, mat, n)); m.frustumCulled = false; m.count = 0; return m; };
  const done = (m, n) => { m.count = n; m.instanceMatrix.needsUpdate = true; };
  const starGeo = r => { const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, k = i % 2 ? r * 0.45 : r; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); } return new THREE.ExtrudeGeometry(sh, { depth: r * 0.3, bevelEnabled: false }).center(); };
  const poolMat = () => new THREE.ShaderMaterial({ vertexShader: POOL_V, fragmentShader: POOL_F, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uC: { value: new THREE.Vector4() }, uCol: { value: new THREE.Color() }, uDim: { value: 0 }, uT: { value: 0 }, uRays: { value: 0 } } });
  const blobMat = () => new THREE.MeshBasicMaterial({ map: softTex(), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false });

  function light(name) {
    const L = LIGHT[name]; isle = name;
    v.sunDir.set(...L.dir).normalize(); v.sun.color.setRGB(...L.col); v.sun.intensity = L.key;
    S.kit.G.uSunDir.value.copy(v.sunDir); S.kit.G.uSunCol.value.setRGB(...L.col).multiplyScalar(L.key);
    v.scene.environmentIntensity = L.amb * 1.6;
    if (v.q.mat === 0) { v.hemi.intensity = 1.5; v.hemi.color.setRGB(1, 1, 1); }
    actorLight?.uFill?.value.setRGB(0.16, 0.15, 0.16).multiplyScalar(Math.max(0.5, L.amb * 2.5)); actorLight?.uRim?.value.setRGB(0.25, 0.22, 0.3).multiplyScalar(Math.max(0.6, L.amb * 2.5));
    v.scene.fog.color.setRGB(0, 0, 0); v.scene.fog.density = L.fog; fogU.fogX.value.set(0, 0.0001, 0, 1); fogU.fogSun.value.setRGB(0, 0, 0);
    if (v.post) { v.post.ao.uniforms.uContact.value = 0.4; v.post.vol.uniforms.uSunCol.value.setRGB(0, 0, 0); }
    const U = sky.material.uniforms; U.uK.value = L.sky; U.uNeb.value.setRGB(...L.neb); U.uMoonK.value = L.moon || 0;
    for (const l of lights.splice(0)) v.removeLight(l);
    const add = (p, c, i, r) => { const l = v.addLight(p, c, i, r, 'fill'); lights.push(l); return l; };
    if (name === 'hall') add([0, 4, -30], '#c8d0ff', 3, 20);
    if (name === 'shoes') { add([200, 3.2, 3.2], '#fff4e8', 1.6, 10); add([201, 4, 5.5], '#c8d4ff', 2, 12); }
    if (name === 'stage') { add([600, 6, 4], '#ffd8c0', 2.5, 16); add([600, 5, -6], '#ffc070', 2, 12); }
    if (name === 'stair' || name === 'lane') add([0, 3, 0], '#ffe0c8', 1.5, 12);
    if (name === 'void') { add([0, 3, 0], '#ffd8c8', 2.2, 14); add([0, 3, 0], '#ff3020', 3, 14); }
  }

  // ---------------------------------------------------------------- titles
  // One ball, a rack of pins, and letters that jump out of the pins as they fall.
  function titles() {
    const grp = B.add(new THREE.Group()); grp.position.set(1200, 0, 0);
    const ink = t => new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: new THREE.Color(1.6, 1.6, 1.6) });
    const word = (text, w, size, seed) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), ink(canvasTex(1024, 256, (c, W, H) => scrawl(c, text, W / 2, H / 2, size, seed)))); grp.add(m); return m; };
    const mkPin = s => { const pin = propMesh('late_pin'); pin.scale.setScalar(s); const piv = new THREE.Group(); pin.position.y = -0.19 * s; piv.add(pin); grp.add(piv); return piv; };
    const piv = mkPin(6.5);
    const b = propMesh('late_ball'); b.scale.setScalar(6); const ball = new THREE.Group(); b.position.y = -0.65; ball.add(b); grp.add(ball);
    const rack = [];
    for (let r = 0; r < 3; r++) for (let i = 0; i <= r; i++) rack.push({ o: mkPin(3.4), x: 0.8 + r * 0.75 + (i - r / 2) * 0.42, z: 0.6 - r * 0.5 + (i - r / 2) * 0.5, t: -1, v: [1 + Math.random() * 2, 2 + Math.random() * 2, rnd(1.5)], w: rnd(8) });
    const letters = [...'GUTTERBALLS'].map((ch, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), ink(canvasTex(128, 160, (c, W, H) => scrawl(c, ch, W / 2, H / 2, 130, i + 3)))); m.userData.t = -1; grp.add(m); return m; });
    return { grp, a: word('JACKIE TREEHORN', 4.2, 110, 5), b: word('PRESENTS', 2.2, 150, 9), piv, ball, rack, letters, kick: 0 };
  }
  function drawTitles(dt) {
    const st = g.vars.title || 0, u = g.vars.tu || 0, t = g.time; T.grp.visible = st > 0; if (!st) return;
    T.kick = Math.max(0, T.kick - dt * 2.2);
    const knocks = g.vars.knocks || 0;
    T.a.visible = T.b.visible = st === 1; T.a.position.set(0, 1.3, 0); T.b.position.set(0, 0.8, 0); T.a.material.opacity = Math.min(1, u * 2); T.b.material.opacity = Math.min(1, Math.max(0, u * 2 - 0.8));
    T.piv.visible = st === 1;
    if (st === 1) { T.piv.position.set((1 - u) * -6, -0.6, 0); T.piv.rotation.set(0, 0, -Math.PI / 2 + (1 - u) * 6); }
    T.ball.visible = st >= 2;
    const lunge = Math.sin(Math.min(1, (1 - T.kick) * 1.6) * Math.PI) * (T.kick > 0 ? 1 : 0);
    if (st === 2) { T.ball.position.set(-2.1 - (1 - u) * 5 + lunge * 2.2, -0.95, 0.2); T.ball.rotation.set(0.3, 0, -t * 0.8 - lunge * 4); }
    if (st === 3) { T.ball.position.set(-2.1 + u * 2.1, -0.95 + u * 0.25, 0.2); T.ball.rotation.set(0.3, t * 0.8, -u * 4); }
    T.rack.forEach((p, i) => {
      if (st === 3 || (st === 2 && i < knocks)) { if (p.t < 0) p.t = 0; p.t += dt; }
      p.o.visible = st === 2 && p.t < 2;
      const k = Math.max(0, p.t), wob = T.kick * Math.sin(t * 30 + i) * 0.08;
      p.o.position.set(p.x + (st === 2 ? (1 - u) * 5 : 0) + p.v[0] * k, -0.92 + p.v[1] * k - 5 * k * k, p.z + p.v[2] * k);
      p.o.rotation.set(p.w * k, 0, wob - k * 7);
    });
    T.letters.forEach((m, i) => {
      const on = st === 3 || (st === 2 && i < knocks * 2); m.visible = on; if (!on) return;
      if (m.userData.t < 0) m.userData.t = 0; m.userData.t += dt;
      const a = (i / 10 - 0.5) * 2.3, jit = Math.floor(t * 8) + i, e = ease(m.userData.t * 2.5);
      const row = [(i - 5) * 0.5, 1.25 + Math.sin(jit) * 0.03];
      const arc = [Math.sin(a) * 2.7, Math.cos(a) * 1.9 - 0.75 + Math.sin(jit) * 0.02];
      if (st === 3) { m.position.set(row[0] + (arc[0] - row[0]) * u, row[1] + (arc[1] - row[1]) * u, 1); m.rotation.z = -a * 0.6 * u + Math.sin(jit * 3) * 0.06; m.scale.setScalar(0.9 + u * 0.25); }
      else { m.position.set(1.6 + (row[0] - 1.6) * e, -0.6 + (row[1] + 0.6) * e + Math.sin(e * Math.PI) * 0.6, 1); m.rotation.z = Math.sin(jit * 3) * 0.1 + (1 - e) * 4; m.scale.setScalar(0.3 + 0.6 * e); }
    });
  }

  // ---------------------------------------------------------------- the lane
  function laneSet() {
    const L = g.x.lane, n = hi ? 64 : 32;
    const ch = new Chorus(S, n, hi); B.add(ch.mesh); ch.u.uFog.value = 0.016; ch.u.uKey.value.set(0.3, 0.9, 0.3).normalize();
    const rack = B.add(instances(S, 'late_pin', 10, { shadow: true }));
    const pins = []; let k = 0;
    for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) pins.push({ x: (i - r / 2) * 1.5, z: -L.len - r * 1.3, v: [rnd(2.5) + (i - r / 2) * 2.2, 4 + Math.random() * 4, -2 - Math.random() * 3], w: [rnd(6), rnd(6)], i: k++ });
    const stars = many(starGeo(0.28), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.1, 0.5) }), 80);
    const obst = B.add(instances(S, 'late_pin', 16));
    const hoops = many(new THREE.TorusGeometry(1.6, 0.06, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2, 3) }), 6);
    // bulbs chasing along the edges of the lane
    const bulbs = many(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), 120);
    for (let i = 0; i < 120; i++) bulbs.setColorAt(i, C.setRGB(1, 1, 1));
    // a dark pit and a lit masking board behind the pins
    const pit = B.add(new THREE.Group()); pit.position.set(L.x, 0, -L.len - 12);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), new THREE.MeshBasicMaterial({ color: 0x050304 })); back.position.y = 6; pit.add(back);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), new THREE.MeshBasicMaterial({ map: canvasTex(512, 96, (c, w, h) => { c.fillStyle = '#1a0c30'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { c.fillStyle = ['#e8a030', '#d03050', '#40a0d0'][i % 3]; c.beginPath(); const x = 30 + i * 56; for (let j = 0; j < 10; j++) { const a = j / 10 * 6.283, r = j % 2 ? 9 : 22; c.lineTo(x + Math.cos(a) * r, 48 + Math.sin(a) * r); } c.fill(); } }), color: new THREE.Color(1.3, 1.3, 1.3) }));
    board.position.set(0, 6.5, 4); pit.add(board);
    return { L, ch, rack, pins, stars, obst, hoops, bulbs, t: 0 };
  }
  function drawLane(dt, beat) {
    const { L, ch } = lane, z = g.me.z, gap = hi ? 3.2 : 5, first = Math.floor((-z - 14) / gap);
    for (let i = 0; i < ch.n; i++) {
      // pairs lean in over the lane and join hands overhead
      const side = i % 2 ? 1 : -1, k = first + (i >> 1), zz = -k * gap, on = zz < -8 && zz > -L.len + 14;
      const arch = ((k % 4) + 4) % 4 < 2, sway = Math.sin(beat * Math.PI * 0.5 + k * 0.6);
      if (arch) ch.set(i, L.x + side * 2.6, 0, zz, -side * Math.PI / 2, k * 0.25, 4, 0.5 + sway * 0.06, on ? 1.7 : 0, 0.2);
      else ch.set(i, L.x + side * 3.4, 0, zz, -side * (Math.PI / 2 - 0.5), k * 0.25, 0, 0.05, on ? 1.3 : 0);
    }
    ch.u.uBeat.value = beat; ch.flush();
    let ns = 0, no = 0, nh = 0;
    for (const it of g.vars.items || []) {
      const d = -it.d; if (d < z - 90 || (it.done && (it.k !== 'pin' || d > z + 5))) continue;
      if (it.k === 'star' && ns < 80) lane.stars.setMatrixAt(ns++, put(L.x + it.x, 0.55 + Math.sin(g.time * 3 + it.d) * 0.08, d, 1, 0, g.time * 3 + it.d));
      if (it.k === 'pin' && no < 16) lane.obst.userData.set(no++, put(L.x + it.x, it.hit ? 0.2 : 0, d, 3.2, it.hit ? -1.45 : 0));
      if (it.k === 'hoop' && nh < 6) lane.hoops.setMatrixAt(nh++, put(L.x, 1.4, d, 1 + Math.sin(beat * Math.PI) * 0.05));
    }
    done(lane.stars, ns); lane.obst.userData.flush(no); done(lane.hoops, nh);
    const b0 = Math.floor((-z - 10) / 1.5);
    for (let i = 0; i < 120; i++) {
      const k = b0 + (i >> 1), zz = -k * 1.5, on = zz < -6 && zz > -L.len - 6;
      lane.bulbs.setMatrixAt(i, put(L.x + (i % 2 ? 1 : -1) * (L.half + 0.68), 0.06, zz, on ? 1 : 0));
      const w = Math.max(0, Math.sin(k * 0.5 - beat * 3));
      lane.bulbs.setColorAt(i, C.setHSL(0.08 + 0.85 * (((Math.floor(k / 8) % 3) + 3) % 3) / 2.5, 0.9, 0.55).multiplyScalar(0.5 + w * w * 3));
    }
    done(lane.bulbs, 120); lane.bulbs.instanceColor.needsUpdate = true;
    if (g.vars.struck) lane.t += dt;
    for (const p of lane.pins) {
      const t = lane.t, y = Math.max(0, p.v[1] * t - 5 * t * t), tt = Math.min(t, 1.6);
      lane.rack.userData.set(p.i, put(L.x + p.x + p.v[0] * tt, y + (t > 0 ? 0.3 : 0), p.z + p.v[2] * tt, 9, p.w[0] * tt, 0, p.w[1] * tt));
    }
    lane.rack.userData.flush();
    // barrel roll about the body's long axis
    const F = S.figs.me; if (F) { const s = g.vars.spin || 0; F.f.root.rotation.z = s; F.f.root.position.x += Math.sin(s) * 0.3; F.f.root.position.y += (1 - Math.cos(s)) * 0.3; }
    if (lights[0]) lights[0].p = [g.me.x + 1, 3, z - 1.5];
  }

  // ---------------------------------------------------------------- the chase
  function chaseSet() {
    const shears = ['uli', 'kiefer', 'franz'].map(id => {
      const grp = B.add(new THREE.Group()), a = propMesh('late_shearblade'), b = propMesh('late_shearblade'); b.scale.x = -1; a.position.z = 0.012;
      const inner = new THREE.Group(); inner.add(a, b); inner.scale.setScalar(0.8); grp.add(inner); return { id, grp, inner, a, b };
    });
    const pins = B.add(instances(S, 'late_pin', 24, { shadow: true }));
    const bars = many(new THREE.CylinderGeometry(0.07, 0.07, 10, 8).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.35, 0.25) }), 12);
    const posts = many(new THREE.BoxGeometry(0.2, 0.7, 0.2), lit('#888890', { metalness: 0.6, roughness: 0.4 }), 24);
    const stars = many(starGeo(0.45), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 0.6) }), 16);
    // faint marks on the floor give a sense of speed
    const marks = many(new THREE.PlaneGeometry(0.12, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.12, 0.12) }), 120);
    for (let i = 0; i < 120; i++) marks.setMatrixAt(i, put(g.x.void.x + (i % 2 ? 5.2 : -5.2), 0, 10 + Math.floor(i / 2) * 4));
    done(marks, 120);
    const pool = B.add(new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), poolMat()));
    const lamps = [-1, 1].map(s => { const l = B.add(glow('#fff4dc', 6, 4)); l.visible = false; l.userData.s = s; return l; });
    return { shears, pins, bars, posts, stars, lamps, pool, marks };
  }
  const hand = V3(), hand2 = V3(), UP = V3(0, 1, 0);
  function drawChase() {
    const X = g.x.void.x, z = g.me.z, running = !!g.vars.obs;
    for (const s of chase.shears) {
      const a = g.cast[s.id]; s.grp.visible = !a.hidden; if (a.hidden) continue;
      const F = S.figs[s.id];
      if (F?.posed) { F.f.bonePos('handL', hand); F.f.bonePos('handR', hand2); hand.lerp(hand2, 0.5); } else hand.set(...g.up(a, 0, 1.2, 0.45));
      // held up beside the face, blades opening toward the camera
      const tilt = running ? 0.8 : 0.55, lean = running ? 0.2 : 0.45;
      s.inner.rotation.set(tilt, 0, lean, 'XZY'); s.grp.rotation.y = a.ry;
      hand2.set(0, 0.3, 0).applyEuler(s.inner.rotation).applyAxisAngle(UP, a.ry);
      s.grp.position.copy(hand).add(hand2);
      const o = 0.04 + (a.v.k || 0) * 0.38; s.a.rotation.z = -o; s.b.rotation.z = o;
    }
    let np = 0, nb = 0, ns = 0;
    for (const o of g.vars.obs || []) {
      if (o.d > z + 70 || o.d < z - 10) continue;
      if (o.k === 'pin') for (let j = -1; j <= 1; j++) if (np < 24) chase.pins.userData.set(np++, put(X + o.x + j * 0.6, o.hit ? 0.25 : 0, o.d + Math.abs(j) * 0.5, 4.5, o.hit ? 1.45 : 0));
      if (o.k === 'bar' && nb < 12) { chase.bars.setMatrixAt(nb, put(X, 0.55, o.d)); chase.posts.setMatrixAt(nb * 2, put(X - 5, 0.35, o.d)); chase.posts.setMatrixAt(nb * 2 + 1, put(X + 5, 0.35, o.d)); nb++; }
      if (o.k === 'star' && !o.done && ns < 16) chase.stars.setMatrixAt(ns++, put(X + o.x, 1.1, o.d, 1, 0, g.time * 4));
    }
    chase.pins.userData.flush(np); done(chase.bars, nb); done(chase.posts, nb * 2); done(chase.stars, ns);
    chase.marks.visible = running;
    const U = chase.pool.material.uniforms; chase.pool.position.set(g.me.x, 0.01, z + 10);
    U.uC.value.set(g.me.x, running ? z + 10 : z - 3, running ? 12 : 6, running ? 28 : 16); U.uCol.value.setRGB(0.03, 0.03, 0.05);
    const cam = S.pos;
    if (lights[0]) { lights[0].p = running ? [g.me.x + 2, 5, z + 6] : [cam.x + 1, cam.y + 1.2, cam.z]; lights[0].i = running ? 4 : 1.6; lights[0].r = running ? 22 : 10; }
    if (lights[1]) { lights[1].p = running ? [g.me.x - 1, 3.5, z - 1] : [X - 2, 3, -9]; lights[1].i = running ? 2 : 3; }
    const k = g.vars.lights || 0;
    for (const l of chase.lamps) { l.visible = k > 0; if (k) { l.position.set(X + l.userData.s * 1.1, 1.3, z + 16 - k * 2.5); l.scale.setScalar(2.5 + k * 2.5); } }
  }

  // ---------------------------------------------------------------- the stage
  function drawStage(dt, beat) {
    const X = g.x.stage.x, f = g.vars.form || 'ranks', over = OVERHEAD.has(f), k = chorus.ready ? 1 - Math.exp(-dt * 3) : 1; chorus.ready = true;
    const cam = v.cam.position;
    chorus.list.forEach((d, i) => {
      const [x, z, r, l, st, ph, tilt] = formation(f, i, chorus.n, beat);
      d.x += (x - d.x) * k; d.z += (z - d.z) * k; d.lean += (l - d.lean) * k; d.tilt += (tilt - d.tilt) * k;
      let dr = (r - d.ry) % (Math.PI * 2); if (dr > Math.PI) dr -= Math.PI * 2; if (dr < -Math.PI) dr += Math.PI * 2; d.ry += dr * k;
      // nobody crowds the lens
      const near = Math.hypot(X + d.x - cam.x, d.z - cam.z) < 1.3 && cam.y < 3;
      chorus.set(i, X + d.x, 0, d.z, d.ry, ph, st, d.lean, near ? 0 : 1 + dim * 0.25, d.tilt);
      blobs.setMatrixAt(i, put(X + d.x, 0.03, d.z, 1.3));
    });
    done(blobs, chorus.n);
    chorus.u.uBeat.value = beat; chorus.u.uAmp.value += ((f === 'ranks' ? 0.55 : 1) - chorus.u.uAmp.value) * Math.min(1, dt * 3); chorus.flush();
    chorus.u.uPool.value.set(X, -3, 22, 0);
    dim += ((over ? 1 : 0) - dim) * Math.min(1, dt * 6);
    const c = Math.min(1, (g.vars.combo || 0) / 10), U = floor.material.uniforms;
    U.uC.value.set(X, -3 * (1 - dim), 8 + 2 * (1 - dim), 15 + 7 * (1 - dim)); U.uDim.value = 0.2 + dim * 0.4; U.uT.value = beat * 0.2; U.uRays.value = dim;
    U.uCol.value.setHSL([0.95, 0.08, 0.6, 0.8][Math.floor(beat / 8) % 4], 0.8, 0.5).multiplyScalar(0.02 + c * 0.04 + pulse * 0.03 * S.opts.flash + (g.vars.raise || 0) * 0.05);
    if (lights[0]) { lights[0].c = f === 'ranks' ? '#ffd8c0' : ['#ffd0e0', '#d0e0ff', '#ffe8b0', '#e0d0ff'][Math.floor(beat / 8) % 4]; lights[0].i = 2.5 - dim * 2; lights[1].i = 2 * (1 - dim); }
    v.sunDir.set(0.3 + dim * 0.6, 0.85 - dim * 0.3, 0.45).normalize(); v.sun.intensity = 2.8 - dim * 0.6;
    // the real dancers in front wear the same great fans
    for (const id in fans.at) {
      const F = S.figs[id], m = fans.at[id]; m.visible = !!F && !F.a.hidden; if (!m.visible) continue;
      const a = F.a; m.position.set(F.head.x - Math.sin(a.ry) * 0.16, F.head.y - 0.05, F.head.z - Math.cos(a.ry) * 0.16); m.rotation.set(-0.12, a.ry, 0, 'YXZ');
    }
  }

  return {
    async load() {
      await Promise.all([loadProps(['late_pin', 'late_ball', 'late_shearblade']), loadPoses(S)]);
      const moon = g.x.moon || [200, 35, -15], from = g.x.cams?.pyramid?.pos || [200, 2, 52];
      sky = B.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, uniforms: { uT: { value: 0 }, uK: { value: 1 }, uNeb: { value: new THREE.Color() }, uMoon: { value: V3(moon[0] - from[0], moon[1] + 1.5 - from[1], moon[2] - from[2]).normalize() }, uMoonK: { value: 0 } } })));
      sky.frustumCulled = false; sky.renderOrder = -10;
      v.sky.mesh.visible = false; B.undo(() => { v.sky.mesh.visible = true; });
      const id = g.sc.id;
      if (id === 'titles') T = titles();
      if (id === 'number') {
        chorus = new Chorus(S, hi ? 72 : 44, hi); B.add(chorus.mesh);
        floor = B.add(new THREE.Mesh(new THREE.CircleGeometry(31, 48).rotateX(-Math.PI / 2), poolMat())); floor.position.set(g.x.stage.x, 0.02, 0);
        blobs = many(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat(), chorus.n);
        const geo = B.own(fanGeometry(hi)), mat = B.own(lit('#ffffff', { vertexColors: true, roughness: 0.35, side: THREE.DoubleSide }));
        fans = { at: {} };
        for (const k in g.cast) if (/^dancer/.test(g.cast[k].model)) { const m = new THREE.Mesh(geo, mat); m.userData.keep = true; m.castShadow = true; fans.at[k] = B.add(m); }
      }
      if (id === 'glide') lane = laneSet();
      if (id === 'chase') chase = chaseSet();
      light(g.vars.isle);
    },
    cue(name, d) {
      if (name === 'step' && d.q) { pulse = 1; if (T) T.kick = 1; }
      if (name === 'strike') for (let i = 0; i < 50; i++) puff(S, [g.x.lane.x + rnd(3), 1 + Math.random() * 3, -g.x.lane.len], [rnd(8), Math.random() * 8, rnd(6)], { add: true, c: [4, 2.5 + Math.random() * 2, 1 + Math.random() * 3], s: 0.3, s2: 0, a: 1, life: 2, g: 4 });
    },
    update(dt) {
      if (g.vars.isle !== isle) light(g.vars.isle);
      for (const k in g.x.isles || {}) for (const o of v.set.tagged[k] || []) o.visible = k === isle;
      const beat = g.vars.beat || g.time * 1.87; sky.material.uniforms.uT.value = g.time; pulse = Math.max(0, pulse - dt * 3);
      if (T) drawTitles(dt);
      if (isle === 'stair' && lights[0]) lights[0].p = [g.me.x + 1.5, g.me.y + 3, g.me.z + 2.5];
      if (chorus) {
        const on = isle === 'stage'; chorus.mesh.visible = floor.visible = blobs.visible = on;
        if (on) { if (!chorus.ready) { dim = OVERHEAD.has(g.vars.form) ? 1 : 0; } drawStage(dt, beat); }
        else for (const k in fans.at) fans.at[k].visible = false;
      }
      if (lane) drawLane(dt, beat);
      if (chase) drawChase();
    },
    after() {
      // keep the shadow frustum on the action, however high the stair climbs
      if (isle === 'stair' || isle === 'titles') v.focus.copy(S.at);
      if (T) { const a = v.cam.aspect; T.grp.scale.setScalar(a < 1.4 ? Math.max(0.45, a / 1.6) : 1); }
    },
    dispose() { B.free(); },
  };
}
