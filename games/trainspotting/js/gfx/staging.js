// Light and air staged for particular kinds of scene: floodlights over a pitch, a club's moving lamps,
// the water overhead when swimming, lamps going by outside a vehicle, and a room drawn out of shape.
import * as THREE from './three.js';
import { G, CAUSTIC, fogU } from './materials.js';
import { tex } from './assets.js';
import { figLight as actorLight } from './figlight.js';
import { R } from './tuning.js';
import { Passing } from './passing.js';
import { Contacts } from './clutter.js';
import { makeBeam, SPOT } from './beams.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), tmpC = new THREE.Color(), DOWN = V3(0, -1, 0), dir = V3();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const PALETTE = [[1.0, 0.12, 0.3], [0.15, 0.35, 1.0], [0.15, 1.0, 0.45], [1.0, 0.55, 0.1], [0.8, 0.15, 1.0]];
const NEON = [[0.05, 0.8, 1.0], [1.0, 0.1, 0.65]];
// Vehicle interiors that get passing lamplight without asking: [kind, speed m/s, ground height].
const CABINS = { taxi: ['street', 11, -0.42], coach: ['motorway', 26, -1.3] };

// A club lit up like a television studio keeps its house lights.
export const houseLights = I => !!I?.show && (I.bake[0] + I.bake[1] + I.bake[2]) / 3 * I.bakeI > 0.9;

function beamMesh(len, r0, r1) {
  const g = new THREE.CylinderGeometry(r0, r1, len, 16, 1, true).translate(0, -len / 2, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() }, uTime: G.uTime, uNoise: G.uNoise },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); float l = pow(vUv.y, 1.3) * (1.0 - smoothstep(0.96, 1.0, vUv.y));
        float n = texture2D(uNoise, vec2(vUv.x * 1.5 + uTime * 0.03, vUv.y * 0.8 - uTime * 0.08)).r;
        gl_FragColor = vec4(uC * f * l * (0.3 + n * 1.4) * smoothstep(0.8, 3.5, length(vV)), 1.0); }` });
  const o = new THREE.Mesh(g, m); o.renderOrder = 7; o.frustumCulled = false; return o;
}

// Specks hanging in the water round the camera.
function motes(n, box, col, size, rise) {
  const a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * box;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: G.uTime, uC: { value: new THREE.Color(...col) }, uS: { value: size }, uH: { value: 720 }, uTop: { value: 1e4 } },
    vertexShader: `uniform float uTime, uS, uH, uTop; varying float vA; const float B = ${box.toFixed(1)};
      void main(){ vec3 p = position + vec3(sin(uTime * 0.3 + position.y) * 0.4, uTime * ${rise.toFixed(2)} + sin(uTime * 0.2 + position.x) * 0.3, cos(uTime * 0.25 + position.x) * 0.4);
        p = mod(p - cameraPosition + B * 0.5, B) - B * 0.5 + cameraPosition; vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z;
        vA = smoothstep(B * 0.5, B * 0.15, d) * smoothstep(0.2, 1.0, d) * step(p.y, uTop) * (0.4 + 0.6 * fract(position.x * 7.31));
        gl_PointSize = clamp(uS * uH / max(d, 0.1), 1.0, 10.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ float r = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(uC * r * r * vA, 1.0); }' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; return o;
}

// The body of water in every direction, and its underside overhead: a bright window straight up, a dark mirror beyond it.
const SEA_FRAG = `uniform float uTime, uTop, uK; uniform vec3 uDeep, uMid, uSun; uniform sampler2D tN, uNoise; uniform vec3 uMouth; varying vec3 vD;
${CAUSTIC}
void main(){
  vec3 d = normalize(vD); float h = d.y, depth = max(uTop - cameraPosition.y, 0.0);
  vec3 c = mix(uDeep, uMid, smoothstep(-0.6, 0.05, h)); c = mix(c, uMid * 2.4 + vec3(0.02, 0.08, 0.1), smoothstep(0.05, 0.9, h));
  c += uMid * 1.5 * pow(max(dot(d, uSun), 0.0), 6.0);
  if (h > 0.02) {
    float t = depth / h; vec2 p = cameraPosition.xz + d.xz * t;
    vec2 a = texture2D(tN, p * 0.06 + vec2(uTime * 0.02, uTime * 0.013)).xy - 0.5, b = texture2D(tN, p * 0.17 - vec2(uTime * 0.03, -uTime * 0.02)).xy - 0.5;
    vec3 N = normalize(vec3((a.x + b.x * 0.6) * 0.45, -1.0, (a.y + b.y * 0.6) * 0.45));
    vec3 T = refract(d, N, 1.33); if (dot(T, T) == 0.0) T = normalize(vec3(d.x, 0.05, d.z));
    float cs = clamp(dot(d, -N), 0.0, 1.0); float win = smoothstep(0.6, 0.76, cs);
    vec3 sky = mix(vec3(0.4, 0.8, 1.0), vec3(0.25, 0.6, 0.95), clamp(T.y, 0.0, 1.0)) * 1.3 + vec3(3.0, 3.0, 2.8) * pow(max(dot(T, uSun), 0.0), 40.0);
    float k = caustic(p * 0.35, uTime);
    vec3 under = mix(uMid * (0.8 + k * 1.2) + uDeep, sky * (0.85 + 0.3 * k), win);
    if (uMouth.z > 0.0) under += vec3(0.8, 1.3, 1.5) * exp(-length(p - uMouth.xy) / uMouth.z) * (0.7 + k);
    c = mix(c, under, exp(-t * 0.028));
  }
  gl_FragColor = vec4(c * uK, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export class Staging {
  constructor(view) { this.v = view; this.group = new THREE.Group(); view.scene.add(this.group); this.reset(); }
  reset() {
    this.passing?.dispose(); this.passing = null;
    for (const o of [...this.group.children]) { o.traverse(c => { c.geometry?.dispose(); c.material?.dispose?.(); }); o.removeFromParent(); }
    G.uRig.value.set(0, 0, 0, 0); G.uRigB.value.set(0, 0, 0, 0); G.uPull.value.set(0, -1, 0, 1); G.uPullB.value.set(0, 0, 0, 0);
    if (this.shade) this.shade.mesh.dispose();
    this.shade = null; this.uneasy = 1;
    if (this.show?.air) this.v.fx.beams = this.v.fx.beams.filter(b => !this.show.air.includes(b));
    if (this.sea?.own) this.v.sky.mesh.visible = true;
    this.mode = null; this.sea = this.v.sea = null; this.show = null; this.pull = null; this.ride = null; this.t = 0; this.frames = 0; this.watch = new Map();
    if (this.v.post) { this.v.post.u.uShaft.value = 0; }
  }
  add(o) { this.group.add(o); return o; }

  // Called once a set is lit.
  setup() {
    this.reset();
    const v = this.v, L = v.look, I = v.ins, d = v.set.d, b = d.bounds || [-10, -10, 10, 10];
    this.box = b; this.H = d.H || 3;
    if (!I && L.flood) this.flood(L.flood);
    if (I) {
      const show = v.opts.ins?.show ?? (houseLights(I) ? 0 : I.show || 0);
      if (show) this.club(show, !!I.neon);
      const cab = CABINS[v.set.name], want = I.passing;
      if (want || cab && want !== false && want !== 0) {
        const o = typeof want === 'string' ? { kind: want } : typeof want === 'object' ? { ...want } : {};
        if (cab) { o.kind ||= cab[0]; o.speed ??= cab[1]; o.ground ??= cab[2]; }
        this.travel(o, !!want);
      }
      if (I.stretch) this.stretch(typeof I.stretch === 'object' ? I.stretch : {});
    }
    if (!I && L.sea) this.dive(typeof L.sea === 'object' ? L.sea : { top: L.sea === true || L.sea === 1 ? 30 : L.sea });
  }

  // ------------------------------------------------------------ floodlights
  flood(k) {
    const v = this.v, b = this.box;
    let masts = v.set.d.lights.filter(l => l.p[1] > 6 && l.r >= 15).sort((p, q) => q.i - p.i).slice(0, 4);
    const cx = masts.length >= 2 ? masts.reduce((s, l) => s + l.p[0], 0) / masts.length : (b[0] + b[2]) / 2, cz = masts.length >= 2 ? masts.reduce((s, l) => s + l.p[2], 0) / masts.length : (b[1] + b[3]) / 2;
    let hx = (b[2] - b[0]) / 2, hz = (b[3] - b[1]) / 2;
    if (masts.length >= 2) { hx = Math.max(6, ...masts.map(l => Math.abs(l.p[0] - cx))) * 1.15; hz = Math.max(8, ...masts.map(l => Math.abs(l.p[2] - cz))) * 1.7; }
    else masts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => ({ p: [cx + x * hx, 10, cz + z * hz * 0.6], c: '#f0f4ff', i: 2.5 }));
    this.masts = new Set(masts);
    G.uRig.value.set(1, k * R.floodGain, 0, 0); G.uRigA.value.set(cx, cz, hx, hz); G.uRigC.value.setRGB(0.2, 0.23, 0.26);
    G.uRigB.value.set(R.floodPlayers, R.floodBands, 0, 0); G.uRigD.value.setRGB(1.0, 0.98, 0.95).multiplyScalar(R.floodKey);
    if (v.q.mat > 0) { this.shade = new Contacts(64); this.add(this.shade.mesh); }
    else actorLight.uFill.value.setRGB(0.4, 0.42, 0.45); // plainly shaded figures take no staged light
    for (let i = 0; i < 4; i++) {
      const l = masts[i]; if (!l) { G.uRigP.value[i].set(0, 10, 0, 0); continue; }
      // the lamps stand further out than the set's own fill lights
      G.uRigP.value[i].set(cx + (l.p[0] - cx) * 1.3, l.p[1] + 2, cz + (l.p[2] - cz) * 1.2, 2.2);
      G.uRigK.value[i].set(l.c).lerp(tmpC.setRGB(0.85, 0.95, 1.0), 0.6);
    }
    this.mode = 'flood';
  }
  // Each mast throws its own soft shadow off everyone on the pitch.
  runFlood() {
    const C = this.shade; if (!C) return;
    const A = G.uRigA.value; C.begin();
    for (const o of this.v.dyn.children) {
      if (!o.userData.actor || !o.visible) continue;
      const p = o.position, y = this.v.land ? this.v.land.h(p.x, p.z) : 0;
      if (p.y - y > 0.6 || Math.abs(p.x - A.x) > A.z || Math.abs(p.z - A.y) > A.w) continue;
      for (const M of G.uRigP.value) {
        if (!M.w) continue;
        const dx = p.x - M.x, dz = p.z - M.z, d = Math.hypot(dx, dz) || 1, len = Math.min(3.2, 1.7 * d / Math.max(4, M.y - y));
        C.add(p.x + dx / d * len * 0.5, y + 0.03, p.z + dz / d * len * 0.5, 0.9, len * 1.3, Math.atan2(dx, dz), R.floodShadow);
      }
    }
    C.end();
  }

  // ------------------------------------------------------------ club
  club(k, neon) {
    const b = this.box, d = this.v.set.d;
    // the dance floor lies under the set's motes, or in the middle of the room
    const m = d.fx.find(f => f.k === 'motes'), cx = m ? m.p[0] : (b[0] + b[2]) / 2, cz = m ? m.p[2] : (b[1] + b[3]) / 2;
    const rx = Math.min(5, (b[2] - b[0]) * 0.28), rz = Math.min(5, (b[3] - b[1]) * 0.25), top = Math.min(this.H - 0.4, 4.2);
    this.show = { k, neon, cx, cz, rx, rz, top, e: 1, speed: 1, beams: [], cols: [0, 1, 2, 3].map(i => new THREE.Color(...(neon ? NEON : PALETTE)[i % (neon ? 2 : 5)])) };
    G.uRig.value.set(2, k, 0, 0); G.uRigA.value.set(cx, cz, rx * 0.8, rz * 0.8); G.uRigB.value.set(cx, top - 0.5, cz, neon ? 0 : R.clubFlecks);
    G.uRigD.value.setRGB(1.0, 0.95, 0.9);
    for (let i = 0; i < 4; i++) G.uRigP.value[i].set(cx + (i & 1 ? 1 : -1) * rx * 0.8, top, cz + (i & 2 ? 1 : -1) * rz * 0.8, neon ? R.clubSpot * 0.4 : R.clubSpot);
    this.mode = 'club';
  }
  // What the scene's own moving lights are doing, if it brought any.
  follow(dt) {
    let n = 0, sum = 0; const cols = [];
    for (const l of this.v.extraLights) {
      if (l.off || l.k === 'fill') continue;
      let w = this.watch.get(l); if (!w) this.watch.set(l, w = { p: l.p.slice(), c: l.c, moved: 0, peak: l.i });
      if (w.c !== l.c || Math.abs(w.p[0] - l.p[0]) + Math.abs(w.p[2] - l.p[2]) > 0.01) { w.moved = 1; w.p = l.p.slice(); w.c = l.c; }
      w.peak = Math.max(w.peak, l.i);
      if (w.moved) { n++; sum += l.i / Math.max(w.peak, 0.3); cols.push(l.c); }
    }
    return n ? { e: Math.min(1.2, sum / n * 1.3), cols } : null;
  }
  runClub(dt) {
    const S = this.show, v = this.v, calm = Math.min(v.motion ?? 1, v.flashK ?? 1);
    const own = this.follow(dt);
    if (own && !S.guest) { S.guest = true; G.uRigB.value.w *= 0.4; }
    if (this.frames === 20 && !S.guest && !S.neon && v.q.mat > 0) for (let i = 0; i < 4; i++) {
      const P = G.uRigP.value[i];
      if (v.post) { const b = makeBeam({ p: [P.x, P.y, P.z], d: [0, -1, 0], len: S.top * 1.5, w: 1, kind: SPOT, c: 0 }); (S.air ||= []).push(b); v.fx.beams.push(b); continue; }
      const o = this.add(beamMesh(S.top * 1.5, 0.08, S.top * 0.36)); o.position.set(P.x, P.y, P.z); S.beams.push(o); }
    if (S.guest) { for (const o of S.beams) o.visible = false; for (const b of S.air || []) b.on = false; }
    S.e = damp(S.e, own ? 0.35 + 0.65 * own.e : 1, 3, dt);
    this.t += dt * (0.35 + 0.65 * (v.motion ?? 1)) * (S.neon ? 0.3 : 1);
    const t = this.t, beat = t * R.clubBpm / 60, bar = Math.floor(beat / 8), pulse = S.neon || S.guest ? 0 : Math.exp(-(beat % 1) * 3) * calm * R.clubPulse;
    const pal = S.neon ? NEON : PALETTE;
    for (let i = 0; i < 4; i++) {
      if (own) tmpC.set(own.cols[i % own.cols.length]); else tmpC.setRGB(...pal[(bar + i) % pal.length]);
      S.cols[i].lerp(tmpC, 1 - Math.exp(-(2 + 6 * calm) * dt));
      G.uRigK.value[i].copy(S.cols[i]).multiplyScalar(0.75 + pulse);
      const A0 = S.air?.[i];
      if (A0?.on) {
        const P = G.uRigP.value[i], A = G.uRigA.value;
        dir.set(A.x + Math.sin(t * (0.7 + i * 0.13) + i * 2.1) * A.z - P.x, -P.y, A.y + Math.cos(t * (0.55 + i * 0.11) + i * 1.3) * A.w - P.z);
        const len = dir.length() * 1.25;
        Object.assign(A0, makeBeam({ p: [P.x, P.y, P.z], d: dir.toArray(), len, w: 1, hw: 0.08, spread: len * 0.16 / 0.08, kind: SPOT, c: tmpC.copy(S.cols[i]).multiplyScalar((1 + 1.5 * pulse) * S.k * R.clubBeam * v.fx.level), seed: t * 0.25 + i }));
      }
      const o = S.beams[i];
      if (o?.visible) { // the same path the shader follows
        const P = G.uRigP.value[i], A = G.uRigA.value;
        dir.set(A.x + Math.sin(t * (0.7 + i * 0.13) + i * 2.1) * A.z - P.x, -P.y, A.y + Math.cos(t * (0.55 + i * 0.11) + i * 1.3) * A.w - P.z).normalize();
        o.quaternion.setFromUnitVectors(DOWN, dir); o.material.uniforms.uC.value.copy(S.cols[i]).multiplyScalar((0.16 + 0.3 * pulse) * S.k);
      }
    }
    const wash = R.clubWash * (S.neon ? 2.5 : 1);
    G.uRigC.value.copy(S.cols[0]).multiplyScalar(wash); G.uRigE.value.copy(S.cols[1]).multiplyScalar(wash);
    G.uRig.value.y = S.k * S.e * (S.guest ? R.clubGuest : 1); G.uRig.value.z = t;
    actorLight.uRim.value.copy(S.cols[0]).multiplyScalar(0.3 * S.e); actorLight.uRim2.value.copy(S.cols[1]).multiplyScalar(0.3 * S.e);
    if (!S.guest && v.post) v.post.u.uHazeCol.value.copy(S.cols[0]).lerp(S.cols[1], 0.5).multiplyScalar(0.05 * S.k);
  }

  // ------------------------------------------------------------ under water
  // `own` is false when the scene has drawn water of its own; then only light is added to it.
  dive({ top = 30, mouth = null, k = 1, own = true } = {}) {
    if (this.sea) return this.sea;
    const v = this.v, L = v.look;
    const sun = V3(v.sunDir.x * 0.5, 1, v.sunDir.z * 0.5).normalize();
    this.sea = v.sea = { top, k, own, sun, mouth };
    G.uRig.value.set(3, 1, 0, 0); G.uRigA.value.set(top, 0.7, sun.x / sun.y, sun.z / sun.y); G.uRigB.value.set(0.015, R.seaWeb * (v.q.mat ? 1 : 0.6), 0, 0);
    G.uRigC.value.setRGB(0.35, 0.85, 1.0).multiplyScalar(R.seaCaustics * (own ? 1 : 0.7)); G.uRigD.value.setRGB(0.01, 0.07, 0.13).multiplyScalar(own ? 1.5 : 0.4);
    this.sea.lit = { rim: actorLight.uRim.value.clone(), rim2: actorLight.uRim2.value.clone(), vol: v.post?.vol.uniforms.uSunCol.value.clone(), glow: v.glowK };
    actorLight.uRim.value.setRGB(0.08, 0.25, 0.35); actorLight.uRim2.value.setRGB(0.04, 0.15, 0.25);
    if (v.post) {
      const u = v.post.shafts.uniforms; u.uSea.value.set(top, 0.06, R.seaShafts * (own ? 1 : 0.6), 0); u.uSeaCol.value.setRGB(0.3, 0.8, 1.0); u.uSeaDir.value.copy(sun);
      v.post.u.uShaft.value = 1; v.post.u.uMirror.value = 0;
      v.post.vol.uniforms.uSunCol.value.multiplyScalar(0.25); v.glowK *= 0.4;
    }
    const n = Math.round(900 * v.q.fx * (own ? 1 : 0.5));
    const m = this.sea.motes = this.add(motes(n, 16, [0.5, 0.8, 0.9], 0.03, 0.08)); m.material.uniforms.uTop.value = top;
    if (own) {
      const fog = v.scene.fog; this.sea.was = { c: fog.color.clone(), d: fog.density, x: fogU.fogX.value.clone(), s: fogU.fogSun.value.clone() };
      const deep = new THREE.Color(0.003, 0.04, 0.09), mid = new THREE.Color(...(L.sea ? L.fogCol : [0.01, 0.16, 0.27]));
      fog.color.copy(mid); fog.density = 0.03; fogU.fogX.value.set(0, 0.0001, 0, 1); fogU.fogSun.value.setRGB(0.02, 0.1, 0.14);
      v.sky.mesh.visible = false;
      const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, fragmentShader: SEA_FRAG,
        vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
        uniforms: { uTime: G.uTime, uNoise: G.uNoise, tN: { value: G.uNoise.value }, uTop: { value: top }, uK: { value: 1 }, uDeep: { value: deep }, uMid: { value: mid }, uSun: { value: sun },
          uMouth: { value: mouth ? V3(mouth[0], mouth[1], mouth[2] || 3) : V3() } } });
      tex('tex/water_n.webp', { srgb: false, repeat: true }).then(t => { mat.uniforms.tN.value = t; });
      const dome = this.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat)); dome.frustumCulled = false; dome.renderOrder = -9; this.sea.dome = dome;
      if (v.q.mat === 0) for (let i = 0; i < 6; i++) { const o = this.add(beamMesh(top, 0.8, 4)); o.position.set(Math.sin(i * 2.4) * 10, top, Math.cos(i * 2.4) * 10); o.material.uniforms.uC.value.setRGB(0.04, 0.12, 0.15); }
    }
    this.mode = 'sea';
    return this.sea;
  }
  surface() {
    const S = this.sea; if (!S) return;
    const v = this.v;
    if (S.own) { const fog = v.scene.fog; fog.color.copy(S.was.c); fog.density = S.was.d; fogU.fogX.value.copy(S.was.x); fogU.fogSun.value.copy(S.was.s); }
    actorLight.uRim.value.copy(S.lit.rim); actorLight.uRim2.value.copy(S.lit.rim2); v.glowK = S.lit.glow;
    if (v.post) { v.post.vol.uniforms.uSunCol.value.copy(S.lit.vol); v.mirrorK(); }
    const keep = this.pull; this.reset(); this.pull = keep;
  }

  // ------------------------------------------------------------ travelling
  travel(o, full) {
    const v = this.v, d = v.set.d, vol = d.vol, night = o.night ?? (!!v.look.night || v.lookName === 'dusk');
    const lo = vol ? vol.lo : [this.box[0], 0, this.box[1]], sz = vol ? vol.size : [this.box[2] - this.box[0], this.H, this.box[3] - this.box[1]];
    const speed = o.speed ?? (o.kind === 'street' || !o.kind ? 11 : 26);
    this.passing?.dispose(); this.passing = null; this.watch.clear();
    this.ride = { speed, z: 0, night, k: o.sweep ?? 1, o, full, e: 1 };
    G.uRig.value.set(4, 1, 0, 0);
    G.uRigA.value.set(o.dir === 1 ? -1 : 1, lo[0] + sz[0] / 2, speed > 18 ? 16 : 11, 0);
    G.uRigB.value.set(sz[0] / 2 + 0.05, sz[1] + 0.05, lo[2] - 0.05, lo[2] + sz[2] + 0.05);
    if (night) { G.uRigC.value.set(o.lamp || '#ffa860').multiplyScalar(R.rideSweep); G.uRigD.value.setRGB(0.7, 0.8, 1.0).multiplyScalar(R.rideSweep * 0.8); }
    else { G.uRigC.value.setRGB(1.0, 0.95, 0.85).multiplyScalar(R.rideSweep * 0.5); G.uRigD.value.copy(G.uRigC.value); }
    this.mode = 'ride';
    if (full) this.passing = new Passing(v, this.group, { ...o, speed, night });
    return this.ride;
  }

  // ------------------------------------------------------------ stretching
  // dir: which way the room runs away; from: where along it the stretching starts; k: how many times longer.
  stretch(o = {}) {
    const b = this.box, d = o.dir || [0, -1], l = Math.hypot(d[0], d[1]) || 1, dx = d[0] / l, dz = d[1] / l;
    const cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2;
    this.pull = { dx, dz, from: o.from ?? cx * dx + cz * dz, k: o.k ?? 1, reach: o.reach ?? R.stretchReach, squeeze: o.squeeze ?? 0.25, breathe: o.breathe ?? 0.03, mid: -dz * cx + dx * cz, auto: !!o.auto };
    return this.pull;
  }

  update(dt) {
    const v = this.v, f = v.grade.fx || {}; this.frames++;
    if (!v.set) return;
    // swimming without a look of its own
    const under = f.underwater || 0;
    if (!v.indoor && !this.mode) {
      if (under > 0.5 && !v.look.sea) this.dive({ top: Math.max(30, v.cam.position.y + 3), own: v.sky.mesh.visible });
    } else if (this.sea && !v.look.sea && under < 0.05 && !this.sea.held) this.surface();
    if (this.mode === 'club') this.runClub(dt);
    else if (this.mode === 'flood') this.runFlood();
    else if (this.mode === 'sea') {
      const S = this.sea, k = (v.look.sea || S.held ? 1 : under) * S.k; this.t += dt * (0.4 + 0.6 * (v.motion ?? 1));
      G.uRig.value.y = k; G.uRig.value.z = this.t;
      if (v.post) v.post.u.uShaft.value = k;
      S.motes.material.uniforms.uH.value = v.H || 720;
      if (S.dome) S.dome.material.uniforms.uK.value = k;
    } else if (this.mode === 'ride') {
      const S = this.ride, sp = S.speed * (0.5 + 0.5 * (v.motion ?? 1));
      // lamps slide by more slowly than the road does, which reads better and spares the eyes
      S.z += Math.min(sp, R.rideSweepMps) * dt;
      // where the scene sweeps a lamp of its own through the cabin, ours only fills in
      if (!S.full && !S.guest && this.follow(dt)) S.guest = true;
      S.e = damp(S.e, S.guest ? R.rideGuest : 1, 4, dt);
      G.uRig.value.w = -S.z; G.uRig.value.y = S.k * S.e * (0.4 + 0.6 * (v.flashK ?? 1)) * Math.min(1, S.speed / 4);
      if (this.passing) { this.passing.speed = S.speed; this.passing.update(dt); }
    }
    // a feverish room's lamps will not hold steady
    if (v.ins?.uneasy) {
      const t = v.time, m = (v.flashK ?? 1) * v.ins.uneasy;
      this.uneasy = 1 + m * (0.12 * Math.sin(t * 0.9) + 0.06 * Math.sin(t * 2.3 + 1));
    } else this.uneasy = 1;
    // stretching
    const g = f.stretch || 0;
    if (g > 0.001 && !this.pull && v.indoor) { // away from the camera, along the nearest wall
      v.cam.getWorldDirection(dir); const ax = Math.abs(dir.x) > Math.abs(dir.z);
      const d = ax ? [Math.sign(dir.x), 0] : [0, Math.sign(dir.z) || -1], c = v.cam.position;
      this.stretch({ dir: d, from: c.x * d[0] + c.z * d[1] + R.stretchFromM, auto: true });
    }
    if (this.pull) {
      const P = this.pull, k = Math.max(0.3, P.k * (1 + g * (P.reach - 1)));
      G.uPull.value.set(P.dx, P.dz, P.from, Math.abs(k - 1) < 1e-3 ? 1 : k);
      G.uPullB.value.set(P.mid, P.squeeze, P.breathe * (v.motion ?? 1), v.time);
      if (P.auto && g < 0.001) { this.pull = null; G.uPull.value.w = 1; }
    }
  }
}
