// A baked length of track repeated end to end along the course.
import * as THREE from '../three.js';
import { buildWorldSet } from '../world/set.js';
import { World } from '../world/world.js';
import { figureLight, makeLight } from '../world/light.js';
import { glows } from './fx.js';
import { PROBE_GLSL } from '../world/probes.js';
import { C, rgb, tex, shader, share } from './common.js';

const _p = new THREE.Vector3();

// y: height at which the track's origin sits in the course.
export async function buildTrack(cv, id, { y = 0, ahead, amb = 1, sun = 1, near = 60, back = 30 } = {}) {
  const { R, c, bag } = cv;
  const K = await buildWorldSet(R, id, '');
  const W = K.W, L = W.meta.wrap, far = ahead || W.meta.ahead || 200;
  const reach = R.q.lite ? far * 0.5 : R.tier === 'low' || R.tier === 'medium' ? far * 0.8 : far;
  if (reach < far) W.u.uFog.value.w *= far / reach;
  W.u.uWear.value.w += y; W.u.uFog2.value.y += y;
  if (K.look.refl !== null && K.look.refl !== undefined) K.look.refl += y;

  // copies of the static geometry
  const n = Math.ceil((reach + back) / L) + 1, segs = [W.static], sl = L / W.slices, detail = near * (R.tier === 'low' ? 0.6 : R.tier === 'medium' ? 0.8 : 1);
  for (const o of [...W.group.children]) {
    if (o.isSprite) o.removeFromParent();
    else if (o !== W.static && o !== K.skyMesh) W.static.add(o);
  }
  W.flick = null;
  const halos = (W.meta.fx || []).filter(f => f.k === 'halo');
  if (halos.length) W.static.add(glows(bag, halos.map(f => [...f.p, (f.s || 1) * 0.8, rgb(f.c || '#ffffff', (f.i || 1) * 1.5)]), { fog: W.u.uFog.value.w }));
  for (let i = 1; i < n; i++) { const g = W.static.clone(); W.group.add(g); segs.push(g); }
  W.group.position.y = y;
  const parts = segs.map(g => g.children.filter(m => m.userData.slice >= 0));
  // each piece is kept for as long as any of it is in view, including what reaches past its slice
  for (const p of parts) for (const m of p) {
    const u = m.userData, b = m.geometry.boundingBox;
    u.from = Math.min(u.slice * sl, -b.max.z); u.to = Math.max((u.slice + 1) * sl, -b.min.z);
  }
  let now = 0;
  const show = mirror => segs.forEach((g, i) => {
    const s0 = -g.position.z - now;
    for (const m of parts[i]) {
      const u = m.userData, on = s0 + u.to > -back && s0 + u.from < reach, close = !mirror && s0 + u.slice * sl < detail;
      m.visible = on && (u.near ? close : u.far ? !close : true);
    }
  });
  const place = s => { now = s; const k0 = Math.floor((s - back) / L); segs.forEach((g, i) => { g.position.z = -(k0 + i) * L; g.visible = (k0 + i) * L - s < reach; }); show(false); };
  W.mirror = show;
  place(0);
  // Whether every piece of track around the traveller is drawn, in one detail level or the other.
  cv.trackWhole = () => segs.every((g, i) => {
    const s0 = -g.position.z - now;
    return parts[i].every(m => {
      const b = m.geometry.boundingBox, u = m.userData;
      if (s0 - b.min.z <= -10 || s0 - b.max.z >= 50) return true;
      if (!g.visible) return false;
      return m.visible || ((u.near || u.far) && (s0 + u.slice * sl < detail) === !!u.far);
    });
  });

  // lights, probes and haze travel with the copies
  const keys = W.keys, vol = W.env.vol, vall = vol ? vol.all : [];
  if (vol) { vol.wrap = true; vol.lo = [vol.lo[0], vol.lo[1] + y, vol.lo[2]]; vol.hi = [vol.hi[0], vol.hi[1] + y, vol.hi[2]]; vol.base = (vol.base || 0) + y; }
  let at = null;
  const shift = k => {
    if (k === at) return; at = k; const out = [], vo = [];
    for (const j of [k - 1, k, k + 1]) {
      for (const q of keys) out.push({ ...q, p: [q.p[0], q.p[1] + y, q.p[2] - j * L] });
      for (const q of vall) vo.push({ ...q, p: [q.p[0], q.p[1] + y, q.p[2] - j * L, q.p[3]] });
    }
    W.keys = out; if (vol) vol.all = vo;
  };
  // each probe sits in the copy nearest the traveller
  const probes = z => (W.probeList || []).forEach((p, i) => {
    const dz = z === null ? 0 : Math.round((z - p.p[2]) / L) * L;
    W.probes.place(i, { p: [p.p[0], p.p[1] + y, p.p[2] + dz], box: p.box && [p.box[0], p.box[1] + y, p.box[2] + dz, p.box[3], p.box[4] + y, p.box[5] + dz] });
  });
  const local = z => -((((-z) % L) + L) % L);
  W.focus = p => { shift(Math.floor(-p.z / L)); probes(p.z); World.prototype.focus.call(W, _p.set(p.x, p.y, p.z - 6)); };

  await R.setLook(K.look); R.lamps = [];
  cv.world = W; cv.env = W.env; cv.track = K;
  cv.disposers.push(() => K.dispose());
  cv.late.push((t, dt) => { place(c.s); for (const f of K.ticks) f(t, dt, R.cam.position); });

  // the models moving through take their light from the bake
  const fl = makeLight(), LW = { vol: W.vol, look: W.look, u: W.u, keys, avg: W.avg };
  cv.capture = kit => {
    segs.forEach((g, i) => { g.position.z = -(i - 1) * L; g.visible = true; });
    for (const p of parts) for (const m of p) m.visible = !m.userData.far;
    probes(null); R.scene.add(W.group); W.capture(R.scene); cv.group.add(W.group); place(c.s);
    if (W.probes) { kit.useProbe(W.probes); }
    const f = W.u.uFog.value; kit.u.uFog.value.copy(f); kit.u.uFog2.value.copy(W.u.uFog2.value);
    W.casters = !!cv.d.ground;
  };
  cv.light = (dt, lights) => {
    const u = cv.kit.u, x = c.x, ly = c.y - y + (cv.d.ground ? 1.2 : 0), z = local(-c.s);
    figureLight(LW, x, ly, z, fl);
    // keep the craft readable in the dark stretches
    const lv = fl.sh[0] * 0.3 + fl.sh[1] * 0.6 + fl.sh[2] * 0.1, lift = Math.max(0, (cv.kitFloor ?? 0.5) - lv * amb);
    for (let i = 0; i < 4; i++) u.uSH.value[i].set(fl.sh[i * 3] * amb, fl.sh[i * 3 + 1] * amb, fl.sh[i * 3 + 2] * amb);
    u.uSH.value[0].addScalar(lift); u.uSH.value[2].addScalar(lift * 0.4);
    if (W.L.sun) { const v = (0.25 + 0.75 * fl.sun) * sun; u.uSunD.value.fromArray(W.L.sun.d); u.uSunC.value.fromArray(W.L.sun.c).multiplyScalar(v); }
    const k = fl.keys[0];
    if (k) { u.uKD.value.fromArray(k.dir); u.uKC.value.fromArray(k.col).multiplyScalar(amb); } else if (!cv.kitLight?.fill) u.uKC.value.set(0, 0, 0);
    cv.kit.lights(lights);
    R.extra = lights.slice(0, 2).map(l => ({ x: l.x, y: l.y, z: l.z, c: l.c, i: l.i, r: l.r / 1.5, real: l.i }));
    if (cv.d.ground) W.occluders([[c.x, 0, -c.s - 0.6, 0.8], [c.x, 0, -c.s + 0.6, 0.8], ...cv.occ]);
  };
  cv.disposers.push(() => { R.extra = []; });
  cv.figureAt = (x, yy, z, out) => { const keep = W.keys; W.keys = keys; const o = K.figure(x, yy - y, local(z), { L: out }); W.keys = keep; return o; };
  return K;
}

// Open water seen from the air, in place of the baked sheet: layered swell, a broad path of
// glints under the sun or moon, and optionally surf running in toward a shoreline.
// shore: GLSL expression for the x of the waterline at z (water lies on the -x side).
export async function openWater(cv, { x0 = -2500, x1 = 2500, c = '#101820', k = 1, scale = 60, amp = 0.12, glint = 1, rough = 0.12, flow = [0.6, 0.2], shore = null, foam = 0, refl = 1 } = {}) {
  const { R, bag, world: W } = cv, u = W.u, map = await tex('waves');
  W.group.traverse(o => { if (o.userData.kind === 'water') { o.visible = false; o.userData.slice = -1; } });
  const V = W.vol, sh = new Float32Array(12); V.at(V.ind, 0, 20, -W.meta.wrap / 2, sh);
  const sunC = W.L.sun?.c || [0, 0, 0], sunD = W.L.sun?.d || [0, 1, 0];
  const E = [0, 1, 2].map(i => (Math.max(0, sh[i] + sh[6 + i]) + sunC[i] * Math.max(0, sunD[i])) / Math.PI);
  const body = C(c, k).multiply(new THREE.Color(...E));
  const S = o => Object.fromEntries(Object.entries(o).map(([n, v]) => [n, share(v)]));
  const m = bag.own(shader(`varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    `${PROBE_GLSL} uniform sampler2D tW, tRefl; uniform mat4 uReflM; uniform vec4 uReflK, uFog, uFog2, uA, uB; uniform vec3 uBody, uE, uSunD, uSunC; varying vec3 vW;
    vec3 wv(vec2 p){ return texture2D(tW,p).xyz-0.5; }
    void main(){ vec3 V = cameraPosition-vW; float d = length(V); V/=d; vec2 p = vW.xz; float t = uTime;
      float big = texture2D(uNoise, p*0.0011+t*0.002).r;
      vec3 a = wv(p/uA.x + uB.xy*t*0.02), b = wv(rot(1.1)*p/(uA.x*0.37) - uB.yx*t*0.035), c = wv(rot(2.3)*p/(uA.x*0.11) + uB.xy*t*0.07);
      vec2 o = (a.xy + rot(-1.1)*b.xy*0.8 + rot(-2.3)*c.xy*0.5)*uA.y*(0.6+0.8*big);
      float h = a.z+b.z*0.5;
      float f = 0.0;
      ${shore ? `float sd = (${shore})-p.x;
      float lace = texture2D(uNoise, p*vec2(0.05,0.03)+vec2(-t*0.01,0.0)).r*0.6+texture2D(uNoise, p*0.21+t*0.01).g*0.4;
      float ph = fract(sd/22.0+t*0.12+big*1.5+lace*0.25);
      float brk = smoothstep(0.0,0.06,ph)*exp(-ph*5.0)*(1.0-smoothstep(20.0,90.0,sd));
      float wash = exp(-max(sd,0.0)/5.0);
      f = sat((brk*1.3+wash*1.2)*(smoothstep(0.3,0.7,lace+brk*0.3+wash*0.3)))*uB.z;
      o.x += (1.0-smoothstep(20.0,120.0,sd))*cos(ph*6.2832)*0.06;` : ''}
      f = max(f, smoothstep(0.32,0.5,h+texture2D(uNoise,p*0.08).g*0.3-0.15)*uB.w);
      vec3 N = normalize(vec3(-o.x,1.0,-o.y));
      float nv = sat(dot(N,V)); float fr = 0.02+0.98*pow(1.0-nv,5.0);
      vec3 Rf = reflect(-V,N); Rf.y = abs(Rf.y)+0.01; Rf = normalize(Rf);
      float rg = uA.w+sat(d/900.0)*0.15;
      vec3 env = uProbeA.w>0.5 ? probeAt(0,Rf,rg*1.5) : uFog.rgb*1.2;
      ${R.q.refl ? `if (uReflK.x>0.0){ vec4 rc = uReflM*vec4(vW,1.0); vec3 rr = min(textureLod(tRefl, rc.xy/rc.w+o*vec2(0.15,0.3), 1.5+rg*8.0).rgb, vec3(8.0)); env = mix(env, rr, ${refl.toFixed(2)}); }` : ''}
      vec3 col = mix(uBody*(1.0+h*1.2), env, fr*(1.0-rg*0.8));
      // glints: a GGX lobe that widens with distance
      vec3 H = normalize(V+uSunD); float nh = sat(dot(N,H)), a2 = rg*rg; a2*=a2; float q = nh*nh*(a2-1.0)+1.0;
      col += uSunC*min(a2/(PI*q*q)*0.25*(0.04+0.96*pow(1.0-sat(dot(V,H)),5.0)), 12.0)*uA.z;
      col = mix(col, uE*0.75, f*0.85);
      gl_FragColor = vec4(mix(col, uFog.rgb, min(1.0-exp(-uFog.w*d), uFog2.z)),1.0); }`,
    { ...S({ tProbe: u.tProbe, uProbeL: u.uProbeL, uProbeA: u.uProbeA, uProbeP: u.uProbeP, uProbeLo: u.uProbeLo, uProbeHi: u.uProbeHi, tRefl: u.tRefl, uReflM: u.uReflM, uReflK: u.uReflK, uFog: u.uFog, uFog2: u.uFog2, uSunD: u.uSunD, uSunC: u.uSunC }),
      tW: map, uBody: body, uE: new THREE.Vector3(...E), uA: new THREE.Vector4(scale, amp, glint, rough), uB: new THREE.Vector4(flow[0], flow[1], foam, foam * 0.25) }));
  const g = bag.own(new THREE.PlaneGeometry(x1 - x0, 5000).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, -2000));
  const o = cv.follow(cv.mesh(g, m, 0, W.group.position.y, 0)); o.frustumCulled = false; o.userData.noRefl = true;
  return o;
}
