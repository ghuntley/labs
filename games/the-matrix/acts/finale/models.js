// Shared models: the Nebuchadnezzar exterior and the Sentinel.
import * as THREE from '../../vendor/three.module.min.js';
import { load, halos, autoAnimate, texMaterial, bare, envMap, sprite } from './view/kit.js';

// V.model passes the Prop itself when a model backs a prop; accept options on either.
const opts = p => ({ ...(p?.data || {}), ...(p || {}) });
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// The view calls userData.set(prop.data) once and userData.update(dt, prop.data, prop) every frame.
// Models created directly with V.model animate themselves until someone calls update.
function wire(V, root, st, tick, o, M) {
  // Shared models go with the set they were made for.
  root.userData.dispose = M.dispose; V.R.onDispose?.(M.dispose);
  const defaults = { ...st };
  let src = o.g && o.data ? o.data : null;
  const read = s => { if (s) for (const k in st) if (s[k] !== undefined) st[k] = s[k]; };
  const auto = autoAnimate(V, root, dt => { read(src); tick(dt); });
  read(o);
  root.userData.state = st;
  root.userData.set = s => {
    // A cached set hands the same model a fresh prop: start again from the defaults.
    if (src && s && s !== src) { Object.assign(st, defaults); src = s; read(s); tick(0); } else read(s);
    return root;
  };
  root.userData.update = (dt, s, prop) => { auto.manual(); if (prop?.data) src = prop.data; if (s) read(s); else read(src); tick(dt); };
  tick(0);
}

// ------------------------------------------------------------------ Nebuchadnezzar
export async function neb(V, p) {
  const o = opts(p), R = V.R, M = await load(R, 'neb');
  const root = new THREE.Group(); root.name = 'neb';
  const body = new THREE.Group(); root.add(body); body.add(M.root);
  if (o.origin === 'base') body.position.y = 6;
  if (o.scale) body.scale.setScalar(o.scale);
  if (R.q.handheld && R.q.detail < 3) M.node('fittings')?.removeFromParent();
  const pads = JSON.parse(M.extras.pads || '[]');
  const glowList = pads.map(([x, y, z, dx, dy, dz]) => [x + dx * 0.9, y + dy * 0.9, z + dz * 0.9, 8, [0.08, 0.42, 1.0]]);
  glowList.push([0, 0.1, -20.6, 5, [0.15, 0.5, 1]], [2.9, -1, 17, 3, [0.8, 0.9, 1]], [-2.9, -1, 17, 3, [0.8, 0.9, 1]], [0, 2.1, 15.4, 4, [0.5, 0.3, 0.12]]);
  const halo = halos(glowList, { k: 0.55 }); body.add(halo);
  const emp = M.marks.emp || [0, 5.4, -1];
  const charge = halos([[...emp, 14, [0.4, 0.65, 1]], [0, 3.6, -8, 6, [0.3, 0.5, 1]], [0, 3.6, 5, 6, [0.3, 0.5, 1]]], { k: 0 }); body.add(charge);
  const st = { power: 1, charge: 0, hover: o.hover ?? 1, lights: 1 };
  let pw = o.power ?? 1, ch = o.charge ?? 0, t = Math.random() * 10;
  const set = (k, v) => { const m = M.glow[k]; if (m) m.emissiveIntensity = m.userData.k * v; };
  const tick = dt => {
    t += dt; pw = dt ? damp(pw, st.power, 3, dt) : st.power; ch = dt ? damp(ch, st.charge, 4, dt) : st.charge;
    const fl = 0.92 + 0.08 * Math.sin(t * 23) * Math.sin(t * 7.1);
    set('pad', 0.03 + pw * fl); set('padcore', 0.03 + pw * fl); set('white', pw * st.lights); set('lamp', 0.25 + 0.75 * Math.max(pw, 0.5 * st.lights));
    set('cockpit', 0.5 + 0.5 * pw); set('red', (t % 1.6) < 0.25 ? 1.5 : 0.15);
    set('coil', 0.05 + ch * (1.5 + Math.sin(t * 40) * 0.5));
    halo.material.uniforms.k.value = 0.55 * pw * fl; charge.material.uniforms.k.value = ch * (1 + 0.3 * Math.sin(t * 31)); charge.visible = ch > 0.01;
    body.position.y = (o.origin === 'base' ? 6 : 0) + Math.sin(t * 0.7) * 0.25 * st.hover * pw; body.rotation.z = Math.sin(t * 0.45) * 0.008 * st.hover * pw;
  };
  wire(V, root, st, tick, o, M);
  root.userData.marks = M.marks; root.userData.pads = pads; root.userData.body = body;
  return root;
}

// ------------------------------------------------------------------ Sentinel tentacles
// Each tentacle is a tube whose centreline is evaluated in the vertex shader from a few pose weights,
// so a whole swarm animates for free. Attribute `tent` = (t along, angle around, seed, length).
const POSE = { swim: [0, 0, 0, 0], open: [1, 0, 0, 0], attack: [0.3, 1, 0, 0], crawl: [0, 0, 1, 0], dead: [0, 0, 0, 1] };
const CURVE = /* glsl */`
uniform vec4 uPose; uniform float uTime; uniform float uAmp;
attribute vec4 tent; attribute vec3 root; attribute vec3 rdir;
vec3 tcurve(float t){
  float s = tent.z, L = tent.w, ph = s*6.2831;
  vec3 rad = normalize(vec3(rdir.xy, 0.0001));
  vec3 side = vec3(-rad.y, rad.x, 0.);
  float w1 = sin(t*5.0 - uTime*3.2 + ph), w2 = cos(t*3.7 - uTime*2.3 + ph*1.7);
  float a = t*t*uAmp;
  float j1 = fract(s*7.31), j2 = fract(s*3.77);
  // swim: a loose trailing bundle, each strand on its own wave
  float spread = 0.35 + 0.9*j1;
  vec3 swim = vec3(rad.xy*(spread*(1.-exp(-t*4.)) + 0.5*t) + rad.xy*w1*1.1*a + side.xy*w2*0.9*a, -L*t);
  swim.y -= 0.8*t*t*(0.5+j2);
  // open: a radial crown; each strand sweeps out, bows forward and hooks back
  float R = L*(0.26+0.08*j2);
  float ang = t*(2.4+0.9*j1);
  float ro = R*sin(ang)*1.15 + 0.3*t;
  float zo = -R*0.8*(1.-cos(ang))*0.6 + R*1.1*t*t*(0.6+j2*0.6) - 0.5*sin(t*3.1416);
  vec3 open = vec3(rad.xy*ro + side.xy*(sin(t*3.1416)*0.9*(j1-0.3) + w2*0.25*t), zo + w1*0.2*t);
  // attack: lash forward around the head
  float R2 = L*0.26;
  vec3 att = vec3(rad.xy*(R2*(0.2+1.1*sin(t*2.7))*(0.8+0.4*j1)), -0.9*sin(min(t*2.,1.)*1.5708) + L*0.7*t*t + 0.5*t);
  att.xy += (side.xy*w2 + rad.xy*w1)*0.5*t;
  // crawl: legs arch up and plant on the ground below
  float step_ = sin(uTime*2.2 + ph*2.);
  float reach = 2.2 + 1.6*j1;
  vec2 out2 = normalize(vec2((abs(rad.x)<0.3?(j1>0.5?0.6:-0.6):rad.x)*1.3, rad.y*0.9 - 0.75));
  float arch = 0.6 + 1.1*j2;
  vec3 crawl = vec3(out2.x*reach*t, arch*sin(t*3.1416) - (2.4+root.y)*smoothstep(0.3,1.,t) + max(0.,step_)*0.35*t, out2.y*reach*t + step_*0.3*t);
  // dead: limp, hanging
  vec3 dead = vec3(rad.x*(1.2*t) + side.x*0.5*sin(t*4.+ph), -L*0.7*t*t - 0.4*t, -L*0.5*t*(1.-0.5*t) + rad.y*0.8*t);
  float ws = max(0., 1.-uPose.x-uPose.y-uPose.z-uPose.w);
  float tot = ws+uPose.x+uPose.y+uPose.z+uPose.w;
  vec3 c = (swim*ws + open*uPose.x + att*uPose.y + crawl*uPose.z + dead*uPose.w)/tot;
  return root + mix(rdir*t*L, c, smoothstep(0.,0.25,t));
}`;

function tentGeometry(roots, n, seg, sides, len = 8) {
  const P = [], N = [], U = [], T = [], Rt = [], D = [], I = [];
  for (let i = 0; i < n; i++) {
    const r = roots[Math.floor(i * roots.length / n)], seed = ((i * 0.618034) % 1), L = len * (0.7 + 0.4 * ((i * 0.7548) % 1)) * (r[2] < -1.4 ? 1.1 : 0.95);
    const o = P.length / 3, thick = (r[2] < -1.4 ? 0.15 : 0.19) * (n < 10 ? 1.25 : 1);
    for (let j = 0; j <= seg; j++) {
      const t = j / seg;
      for (let k = 0; k <= sides; k++) {
        const a = k / sides * Math.PI * 2;
        P.push(r[0], r[1], r[2] - t * L); N.push(Math.cos(a), Math.sin(a), thick * (1 - 0.6 * t * t) * (t > 0.97 ? 0.4 : 1));
        U.push(k / sides, t * L * 1.1); T.push(t, a, seed, L); Rt.push(r[0], r[1], r[2]); D.push(r[3], r[4], r[5]);
      }
    }
    for (let j = 0; j < seg; j++) for (let k = 0; k < sides; k++) { const a = o + j * (sides + 1) + k, b = a + sides + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('tent', new THREE.Float32BufferAttribute(T, 4)); g.setAttribute('root', new THREE.Float32BufferAttribute(Rt, 3)); g.setAttribute('rdir', new THREE.Float32BufferAttribute(D, 3));
  g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -2), len + 2); return g;
}

const DEFORM = /* glsl */`
  vec3 tc0 = tcurve(tent.x); vec3 tc1 = tcurve(tent.x + 0.02);
  vec3 tT = normalize(tc1 - tc0 + vec3(0.,0.,-1e-4));
  vec3 tA = normalize(cross(tT, vec3(0.31, 0.93, 0.17))); vec3 tB = cross(tT, tA);
  vec3 tN = tA*normal.x + tB*normal.y;
  vec3 tP = tc0 + tN*normal.z;`;

function tentMaterial(base, U) {
  const m = base.clone(); m.vertexColors = false; m.side = THREE.DoubleSide;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = CURVE + "\n" + sh.vertexShader.replace('#include <beginnormal_vertex>', DEFORM + 'vec3 objectNormal = tN;').replace('#include <begin_vertex>', 'vec3 transformed = tP;');
  };
  m.customProgramCacheKey = () => 'finale-tentacle';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  d.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = CURVE + "\n" + sh.vertexShader.replace('#include <begin_vertex>', DEFORM + 'vec3 transformed = tP;'); };
  d.customProgramCacheKey = () => 'finale-tentacle-d';
  return [m, d];
}

const geoCache = {};
const _q = new THREE.Quaternion(), _e = new THREE.Euler();

export async function sentinel(V, p) {
  const o = opts(p), R = V.R, lod = o.lod ?? (R.q.detail === 0 ? 1 : 0);
  const M = await load(R, 'sentinel', { instance: false });
  const roots = JSON.parse(M.extras.roots), eyes = JSON.parse(M.extras.eyes);
  const root = new THREE.Group(); root.name = 'sentinel';
  const body = new THREE.Group(); root.add(body); body.scale.setScalar(o.scale || 1);
  const take = n => { const x = M.node(n); x.removeFromParent(); return x; };
  const head = take(lod ? 'head_lo' : 'head'); body.add(head);
  if (lod) head.traverse(n => { n.castShadow = false; });
  const fit = M.node('fittings');
  if (fit && !lod && !(R.q.handheld && R.q.detail < 3)) { head.add(fit); fit.traverse(n => { n.castShadow = false; }); }
  const key = lod ? 'lo' : 'hi';
  geoCache[key] ||= lod ? tentGeometry(roots, 8, 14, 4) : tentGeometry(roots, 14, 32, 7);
  const seed = o.seed ?? Math.random() * 100;
  const U = { uPose: { value: new THREE.Vector4() }, uTime: { value: seed }, uAmp: { value: 1 } };
  const base = M.hold(await texMaterial(R, 'tent', { emit_k: 3, gain: 0.6 }, false));
  if (bare(R)) { base.envMap = envMap(R); base.envMapIntensity = 0.7; }
  const [tm, td] = tentMaterial(base, U);
  tm.userData.finish = { kind: 'metal', wear: 0, weather: 0.3 };
  const tent = new THREE.Mesh(geoCache[key], tm); tent.customDepthMaterial = td; tent.castShadow = !lod && R.q.detail > 1; tent.frustumCulled = false; tent.name = 'tentacles';
  // The strands are shaped in the vertex shader, so relief cannot read their outline; distant ones skip it.
  if (lod || R.q.detail < 3) tent.userData.pom = false;
  body.add(tent);
  const halo = halos(eyes.filter((e, i) => !lod || e[3] > 0.09).map(e => [e[0], e[1], e[2] + 0.1, e[3] * 6, [1, 0.03, 0.04]]), { k: 0.6 }); body.add(halo);

  // grabber arms
  const arms = [];
  if (!lod) {
    const a0 = take('arm0'), a1 = take('arm1'), fg = take('finger'), dish = take('dish');
    [[1, -0.35, 0.2, 0], [-1, -0.35, 0.2, 0], [0.8, -0.7, -0.4, 1], [-0.8, -0.7, -0.4, 2]].forEach(([x, y, z, kind], i) => {
      const s = Math.sign(x), sh = new THREE.Group(); sh.position.set(x, y, z); body.add(sh);
      sh.add(a0.clone()); const el = new THREE.Group(); el.position.z = 1.4; sh.add(el); el.add(a1.clone());
      const wr = new THREE.Group(); wr.position.z = 1.4; el.add(wr); const fingers = [];
      if (kind === 1) { const d = dish.clone(); d.position.z = 0.1; d.scale.setScalar(0.7); wr.add(d); }
      else for (let f = 0; f < 4; f++) { const h = new THREE.Group(); h.rotation.z = f * Math.PI / 2 + 0.4; const j = fg.clone(); h.add(j); wr.add(h); fingers.push(j); }
      arms.push({ sh, el, wr, fingers, s, kind, i });
    });
  }
  for (const a of arms) a.wr.traverse(n => { n.castShadow = false; });
  // cutting laser
  const lp = M.marks.laser || [0, -1.6, 0.4];
  const laser = new THREE.Group(); laser.position.fromArray(lp); body.add(laser); laser.visible = false;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1, 6, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.6, 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite(), color: new THREE.Color(4, 1.2, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  flare.scale.setScalar(1.6); laser.add(beam, flare);

  const st = { mode: 'swim', speed: 1, eyes: 1, laser: 0, reach: 1.2 };
  const cur = new THREE.Vector4(...(POSE[o.mode] || POSE.swim)); let ey = o.eyes ?? 1, t = seed;
  const tick = dt => {
    const tgt = POSE[st.mode] || POSE.swim, k = dt ? 1 - Math.exp(-(st.mode === 'dead' ? 2.5 : 2.2) * dt) : 1;
    cur.set(cur.x + (tgt[0] - cur.x) * k, cur.y + (tgt[1] - cur.y) * k, cur.z + (tgt[2] - cur.z) * k, cur.w + (tgt[3] - cur.w) * k);
    t += dt * (0.4 + 0.6 * st.speed) * (1 - cur.w) * (1 + cur.y * 0.8);
    U.uPose.value.copy(cur); U.uTime.value = t; U.uAmp.value = 0.6 + 0.5 * Math.min(2, st.speed);
    const want = st.mode === 'dead' ? 0 : st.eyes; ey = dt ? damp(ey, want, st.mode === 'dead' ? 3 : 8, dt) : want;
    const fl = ey * (0.9 + 0.1 * Math.sin(t * 9));
    if (M.glow.eye) M.glow.eye.emissiveIntensity = M.glow.eye.userData.k * fl;
    if (M.glow.laser) M.glow.laser.emissiveIntensity = M.glow.laser.userData.k * fl * (0.3 + st.laser);
    tm.emissiveIntensity = 1.6 * fl * (0.7 + 0.3 * Math.sin(t * 2));
    halo.material.uniforms.k.value = 0.6 * fl;
    body.position.y = Math.sin(t * 1.3) * 0.08 * (1 - cur.w) * (o.scale || 1);
    for (const a of arms) {
      const w = Math.sin(t * 1.7 + a.i * 1.9), w2 = Math.sin(t * 2.9 + a.i);
      const up = a.kind ? -1.4 : 0.6, act = Math.max(cur.x, cur.y);
      // folded back while swimming, spread when open, reaching in attack, planted when crawling
      let yaw = 2.75, pitch = 0.35, bend = 0.35, grip = 0.5;
      yaw += (1.25 - yaw) * cur.x; pitch += (-0.5 * up - pitch) * cur.x; bend += (1.3 - bend) * cur.x;
      yaw += (0.55 + w * 0.25 - yaw) * cur.y; pitch += (-0.3 * up + w2 * 0.2 - pitch) * cur.y; bend += (0.7 + w2 * 0.4 - bend) * cur.y;
      yaw += (1.1 - yaw) * cur.z; pitch += (-0.75 - pitch) * cur.z; bend += (0 - bend) * cur.z;
      yaw += (1.4 - yaw) * cur.w; pitch += (0.9 - pitch) * cur.w;
      grip = 0.2 + act * (0.5 + 0.4 * w2);
      a.sh.rotation.set(pitch + w * 0.06, a.s * yaw, 0, 'YXZ');
      a.el.rotation.set(cur.z * 2.0 + cur.w * 0.4, -a.s * bend, 0, 'YXZ');
      a.wr.rotation.y = -a.s * 0.3 * act;
      for (const f of a.fingers) f.rotation.x = -grip * 0.7;
    }
    laser.visible = st.laser > 0.01 && ey > 0.1;
    if (laser.visible) { beam.scale.set(1 + Math.sin(t * 60) * 0.3, st.reach, 1); flare.position.y = -st.reach; flare.scale.setScalar(1.4 + Math.random() * 0.8); laser.rotation.z = Math.sin(t * 1.5) * 0.15; }
  };
  wire(V, root, st, tick, o, M);
  root.userData.body = body; root.userData.laserTip = flare;
  return root;
}
