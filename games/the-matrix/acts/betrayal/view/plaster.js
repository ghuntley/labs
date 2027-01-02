// The lath wall between shaft and bathroom: splintered bullet holes with light falling through them, gaps
// in the lath through which the troopers behind are glimpsed, and the breach.
import { THREE, mesh, glowTex, puffTex, canvasTex, isFallback, sprite, maps, rich } from './core.js';
import { rng } from '../../../core/util.js';

const W = 4, H = 3.6, MAX = 96, TILE = 1.6, ROWS = 32;   // matches `cavity_lath` in the set

let lathMaps = null;
/** Fetch the wall's surface maps ahead of `plasterWall`, so its material is complete when first drawn. */
export async function loadPlaster(V) {
  lathMaps = null;
  if (!V.assets) return;
  try { lathMaps = await maps(V, 'cavity_lath', 'walls', { own: { finish: {}, pom: { depth: 0.015 } } }); } catch { lathMaps = null; }
}
export const dropPlaster = () => { lathMaps = null; };

const PARS = /* glsl */`
uniform sampler2D btrMask; uniform vec4 btrSee[3]; uniform vec4 btrSeeK; uniform float btrY0;
varying vec2 vBtrL;
float btrH(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float btrN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float n = i.x + i.y * 57.0; return mix(mix(btrH(n), btrH(n + 1.0), f.x), mix(btrH(n + 57.0), btrH(n + 58.0), f.x), f.y); }
`;
const CUT = /* glsl */`
{
  vec2 L = vBtrL;   // world z and height above the floor
  vec4 mk = texture2D(btrMask, vec2(L.x / ${W.toFixed(1)} + 0.5, L.y / ${H}));
  float row = floor((L.y + btrY0) * 20.0), v = fract((L.y + btrY0) * 20.0);
  float grain = btrN(vec2(L.x * 9.0, L.y * 160.0)), fine = btrN(vec2(L.x * 40.0, L.y * 300.0));
  // Holes tear along the grain of each strip.
  float tear = btrN(vec2(L.x * 14.0, L.y * 420.0));
  float cut = mk.r + ((grain - 0.5) * 0.5 + (tear - 0.5) * 0.4 + (btrH(row) - 0.5) * 0.3) * smoothstep(0.0, 0.2, mk.r);
  if (cut > 0.5) discard;
  // Where the plaster behind has fallen away the light comes through between the strips. In the middle of
  // each patch whole runs of lath have been knocked out, leaving splintered ends.
  float see = 0.0, gone = -1.0;
  float hr = btrH(row * 1.7), hr2 = btrH(row * 2.3 + 7.0), grp = btrH(floor(row / 3.0) * 5.1);
  for (int i = 0; i < 3; i++) {
    vec4 s = btrSee[i]; if (s.z <= 0.0) continue;
    vec2 q = (L - s.xy) / vec2(0.46, 0.66) / s.w;
    float k = (1.0 - smoothstep(0.45, 1.15, length(q) + (btrN(L * 3.0 + float(i) * 3.0) - 0.5) * 0.7)) * s.z;
    see = max(see, k);
    // Each strip snaps at its own length either side of the middle.
    float reach = (0.4 + 0.6 * mix(grp, hr, 0.6)) * sqrt(max(0.0, 1.0 - (q.y + 0.1) * (q.y + 0.1) * (1.5 + grp))) * s.z;
    float side = q.x < 0.0 ? hr2 : hr;
    float end = reach * (0.7 + 0.5 * side) - abs(q.x + (hr2 - 0.5) * 0.3);
    if (hr2 > 0.72) end = -1.0;   // the odd strip still bridges the gap
    gone = max(gone, end);
  }
  float splinter = 0.0;
  if (see > 0.0) {
    float fib = btrN(vec2(row * 3.7 + L.x * 2.0, L.y * 260.0));
    float brk = gone + (fib - 0.5) * 0.1 + (v - 0.5) * (hr - 0.5) * 0.3;
    if (brk > 0.0) discard;
    splinter = smoothstep(-0.12, 0.0, brk) * step(0.001, see) * (0.4 + fib);
    // Light between the strips, choked here and there with plaster.
    float edge = abs(v - 0.12); edge = min(edge, 1.0 - edge);
    float choke = smoothstep(0.35, 0.6, btrN(vec2(L.x * 5.0 + hr * 9.0, row * 0.71)) + see * 0.45 - 0.2);
    if (edge < (0.1 + 0.08 * hr) * choke * step(0.15, see)) discard;
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.16, 0.11) * (0.5 + fine), clamp(splinter, 0.0, 1.0) * 0.6);
  // Fresh wood splintered along the grain and plaster dust around each hole.
  float rim = mk.g * (0.2 + 1.5 * tear * tear * 1.6) * (0.4 + grain);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.135, 0.095) * (0.5 + fine), smoothstep(0.55, 1.0, rim) * 0.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.16, 0.15), mk.g * 0.15 * grain);
  diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.3, 0.5, cut);
}
`;

/** A beam of light through a pinhole: soft across, fading along its length and broken up by drifting dust. */
function shaftMat(U) {
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
varying vec2 vQ; varying float vS; varying float vF;
void main(){
  vQ = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vS = fract(instanceMatrix[3].x * 7.1 + instanceMatrix[3].y * 3.3);
  vec3 ax = normalize(mat3(modelMatrix * instanceMatrix) * vec3(0.0, 0.0, -1.0));
  // Seen end on a card shows its edge; fade it there.
  vF = 1.0 - smoothstep(0.75, 0.98, abs(dot(ax, normalize(cameraPosition - w.xyz))));
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */`
uniform vec3 uCol; uniform float uT; varying vec2 vQ; varying float vS; varying float vF;
void main(){
  float x = vQ.x * 2.0 - 1.0, t = vQ.y;
  float a = exp(-x * x * 6.0) * pow(1.0 - t, 1.6) * smoothstep(0.0, 0.03, t);
  float dust = 0.65 + 0.35 * sin(t * 9.0 - uT * 0.7 + vS * 40.0) * sin(t * 23.0 + uT * 0.4 + vS * 17.0);
  gl_FragColor = vec4(uCol * a * dust * vF * (0.5 + vS), 1.0);
}`,
  });
  m.userData.atmosphere = false; m.userData.noMx = true; return m;
}

export function plasterWall(V, p) {
  const q0 = V.q || { detail: 2 }, lo = q0.detail < 2, fine = rich(q0), fb = isFallback(V.R), g = new THREE.Group();
  const cw = lo ? 512 : 1024, ch = Math.round(cw * H / W), px = cw / W;   // pixels per metre
  const mask = canvasTex(cw, ch, () => {}, { flip: true }); mask.colorSpace = THREE.NoColorSpace; mask.generateMipmaps = false; mask.minFilter = THREE.LinearFilter;
  const c = mask.image.getContext('2d');
  const X = z => (0.5 + z / W) * cw, Y = y => (1 - y / H) * ch;
  // With the prop yawed +90°, local +X points to world -Z and local -Z into the shaft.
  const lx = z => -z;
  const y0 = p.pos?.[1] ?? 14;
  const geo = new THREE.PlaneGeometry(W, H).rotateY(Math.PI);   // face the shaft (-Z local); u runs with world +Z
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, -pos.getX(i) / TILE, -(pos.getY(i) + H / 2 + y0) / TILE);
  const T = lathMaps || {};
  const mat = new THREE.MeshStandardMaterial({ map: T.map || null, normalMap: T.normalMap || null, roughnessMap: T.orm || null, aoMap: T.orm || null, color: T.map ? 0xa8a090 : 0x4a3c2c, side: THREE.DoubleSide, roughness: T.orm ? 1 : 0.9 });
  mat.name = 'lath.wall'; mat.userData.finish = { kind: 'wood' };
  if (T.normalMap) { mat.normalScale.set(1, -1); if (!fb) mat.userData.pom = { depth: 0.015, silhouette: false }; }
  const U = { btrMask: { value: mask }, btrSee: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 1)) }, btrSeeK: { value: new THREE.Vector4() }, btrY0: { value: y0 } };
  mat.userData.hook = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec2 vBtrL;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvBtrL = vec2(-position.x, position.y + ${(H / 2).toFixed(2)});`);
    sh.fragmentShader = PARS + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + CUT);
  };
  mat.onBeforeCompile = mat.userData.hook; mat.customProgramCacheKey = () => 'btr-lath';
  const wall = mesh(geo, mat, 0, H / 2, 0, g); wall.receiveShadow = true; wall.userData.damp = true;

  const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color(1, 1, 1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }), MAX);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([-0.02, 0, 0, 0.02, 0, 0, 0.09, 0, -1.6, -0.09, 0, -1.6, 0, -0.02, 0, 0, 0.02, 0, 0, 0.09, -1.6, 0, -0.09, -1.6], 3));
  sg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2)); sg.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const SU = { uCol: { value: new THREE.Color() }, uT: { value: 0 } };
  const shafts = new THREE.InstancedMesh(sg, shaftMat(SU), MAX);
  const back = mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.25, 1.1), side: THREE.DoubleSide }), 0, H / 2, 0.06, g);

  // The light of the room behind each trooper, which throws him into silhouette, and the glare of his torch.
  const halo = canvasTex(256, 256, (x, w) => {
    // Haze hanging in the room beyond, brighter above, with the dim shapes of piers and fittings in it.
    const rr = rng(5), gr = x.createRadialGradient(128, 110, 6, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(225,225,225,.9)'); gr.addColorStop(0.8, 'rgba(150,150,150,.5)'); gr.addColorStop(1, 'rgba(120,120,120,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, w);
    x.globalCompositeOperation = 'source-atop'; x.filter = 'blur(7px)';
    for (let i = 0; i < 7; i++) { x.fillStyle = `rgba(40,40,40,${0.2 + rr() * 0.35})`; x.fillRect(rr() * w, 0, 8 + rr() * 26, w); }
    for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(40,40,40,.3)'; x.fillRect(0, 60 + rr() * 160, w, 6 + rr() * 14); }
    for (let i = 0; i < 18; i++) { x.fillStyle = `rgba(255,255,255,${rr() * 0.4})`; x.beginPath(); x.arc(rr() * w, rr() * w, 10 + rr() * 30, 0, 7); x.fill(); }
    const dn = x.createLinearGradient(0, 100, 0, 256); dn.addColorStop(0, 'rgba(0,0,0,0)'); dn.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = dn; x.fillRect(0, 0, w, w);
  });
  const streak = canvasTex(256, 32, (x, w, h) => { const d = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = i / w * 2 - 1, v = j / h * 2 - 1; d.data.set([255, 255, 255, 255 * Math.exp(-v * v * 12) * (1 - u * u) ** 3], (j * w + i) * 4); } x.putImageData(d, 0, 0); });
  const add = map => new THREE.MeshBasicMaterial({ map, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const quad = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI);
  const seen = [0, 1, 2].map(() => {
    const o = { halo: mesh(quad, new THREE.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), 0, 0, 0, g), f: mesh(quad, add(glowTex()), 0, 0, 0, g), s: mesh(quad, add(streak), 0, 0, 0, g) };
    o.f.renderOrder = o.s.renderOrder = 6; o.f.material.depthTest = o.s.material.depthTest = false;
    for (const m of Object.values(o)) { m.visible = false; m.userData.noGI = true; }
    return o;
  });

  // Splinters: some left standing out of each hole, others thrown into the shaft.
  const NS = q0.detail < 1 ? 0 : fine ? 260 : 80;
  const chipG = new THREE.BufferGeometry();
  chipG.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.1, 0, 1, 0.02, 0, 0, 0.1, 0, 0, 0.1, 0, 1, 0.02, 0, 0, 0, 0.06, 0, 0, 0.06, 1, 0.02, 0, 0, -0.1, 0], 3)); chipG.computeVertexNormals();
  const chipM = new THREE.MeshStandardMaterial({ color: 0x9a8060, roughness: 0.8, side: THREE.DoubleSide }); chipM.userData.finish = false;
  const chips = NS ? new THREE.InstancedMesh(chipG, chipM, NS) : null, C = [];
  if (chips) { chips.count = 0; chips.frustumCulled = false; chips.userData.noGI = true; g.add(chips); }
  let nc = 0; const r = rng(23);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), X1 = new THREE.Vector3(1, 0, 0), col = new THREE.Color();
  const chip = (z, y, live) => {
    const i = nc++ % NS, k = C[i] ||= { p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), w: new THREE.Vector3() };
    const a = (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.7, L = 0.02 + r() * 0.06;
    k.p.set(lx(z) + Math.cos(a) * 0.035, y + Math.sin(a) * 0.03, -0.003); k.live = live; k.t = 0;
    k.q.setFromUnitVectors(X1, v.set(-Math.cos(a) * 0.6, Math.sin(a) * 0.4, -0.2 - r() * 0.6).normalize());
    if (r() < 0.3) { k.s.set(L * 0.4, L * 1.6, L * 3); col.set(0x8a8478); } else { k.s.set(L, L * (0.6 + r()), L * 1.5); col.set(0xa89880).multiplyScalar(0.5 + r() * 0.5); }
    k.v.set((r() - 0.5) * 1.6, (r() - 0.2) * 1.6, -0.6 - r() * 2.2); k.w.set(r() * 20, r() * 20, 0);
    chips.setMatrixAt(i, m4.compose(k.p, k.q, k.s)); chips.setColorAt(i, col);
    chips.count = Math.min(nc, NS); chips.instanceMatrix.needsUpdate = chips.instanceColor.needsUpdate = true;
  };
  // Small puffs of plaster dust for the first-person fight.
  const puffs = Array.from({ length: 10 }, () => { const s = sprite(g, [0, 0, 0], 0x8a8478, 0.2, 0, puffTex(), false); s.visible = false; s.userData.t = 9; return s; });
  let pi = 0;
  for (const o of [glow, shafts]) { o.count = 0; o.frustumCulled = false; g.add(o); }
  wall.userData.noGI = back.userData.noGI = true;
  let stage = -1, ref = null, t = 0, drawn = -1, stood = 0;
  const blob = (cx, cy, rx, ry, seed, fill) => { const rr = rng(seed); c.fillStyle = fill; c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283, k = 0.8 + rr() * 0.3; c.lineTo(X(cx) + Math.cos(a) * rx * px * k, Y(cy) + Math.sin(a) * ry * px * k); } c.fill(); };
  const soft = (x, y, R, sx, fill) => { c.save(); c.translate(x, y); c.scale(sx, 1); const gr = c.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, fill); gr.addColorStop(0.3, fill); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(-R, -R, R * 2, R * 2); c.restore(); };
  function redraw(holes, st) {
    c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, cw, ch);
    c.globalCompositeOperation = 'lighter';
    for (const [z, y] of holes) { const k = 0.7 + ((Math.abs(z * 13.7 + y * 7.3)) % 1) * 0.7; soft(X(z), Y(y), 0.05 * px * k, 2.4, 'rgb(0,255,0)'); }
    for (const [z, y] of holes) { const k = 0.7 + ((Math.abs(z * 13.7 + y * 7.3)) % 1) * 0.7; soft(X(z), Y(y), 0.03 * px * k, 1.8, 'rgb(255,0,0)'); }
    if (st === 1) { soft(X(0), Y(1.5), 0.55 * px, 1, 'rgb(0,255,0)'); blob(0, 1.5, 0.3, 0.32, 1, 'rgb(255,0,0)'); }
    if (st === 2) blob(0.1, 1.5, 1.9, 1.75, 2, 'rgb(255,0,0)');
    mask.needsUpdate = true;
    const n = st === 2 ? 0 : Math.min(MAX, holes.length);
    for (let i = 0; i < n; i++) {
      const [z, y] = holes[i]; v.set(lx(z), y, -0.01); m4.compose(v, q.identity(), one.setScalar(0.07 + (i % 4) * 0.02)); glow.setMatrixAt(i, m4);
      // Light from the window beyond falls in nearly parallel shafts.
      q.setFromEuler(e.set(-0.22 - (i % 5) * 0.015, 0.25 + ((i * 7) % 9 - 4) * 0.02, 0)); m4.compose(v, q, one.set(0.6 + (i % 3) * 0.4, 0.6 + (i % 3) * 0.4, 0.7 + (i % 4) * 0.15)); shafts.setMatrixAt(i, m4);
    }
    glow.count = shafts.count = n; glow.instanceMatrix.needsUpdate = shafts.instanceMatrix.needsUpdate = true;
    if (chips) {
      if (st === 2 || holes.length < stood) { nc = stood = 0; chips.count = 0; }
      if (st < 2) for (; stood < holes.length; stood++) for (let j = 0; j < (fine ? 3 : 1); j++) chip(holes[stood][0], holes[stood][1], false);
    }
  }
  const at = new THREE.Vector3();
  g.userData.update = (dt, d, p) => {
    t += dt; const holes = d.holes || [], st = p.state > 0.8 ? 2 : p.state > 0.2 ? 1 : 0;
    const rev = holes.length + (d.rev || 0) * 1000;
    if (holes !== ref && chips) { nc = stood = 0; chips.count = 0; }
    if (rev !== drawn || st !== stage || holes !== ref) { redraw(holes, st); drawn = rev; stage = st; ref = holes; }
    const ex = fb ? 1 : 1 / Math.max(0.2, V.R.steadyExposure || V.R.exposure || 1);
    back.visible = st === 0 && glow.count > 0 && !d.gun;
    back.material.color.setRGB(1.6 * ex, 1.6 * ex, 1.4 * ex);
    const S = d.shadows || [];
    seen.forEach((o, i) => {
      const s = S[i], u = U.btrSee.value[i];
      for (const m of Object.values(o)) m.visible = !!s;
      if (!s) { u.z = 0; return; }
      const sz = s.size || 1, k = s.k, hit = s.hit || 0, on = Math.min(1, (s.t ?? 1) * 3);
      u.set(s.z, s.y, on, sz);
      // The trooper stands on the line of sight through the target; the light is behind him.
      const a = s.at || [1.6, y0, s.z], cam = d.eye || [-0.3, y0 + 1.55, 0];
      const f = (a[0] + 0.9 - cam[0]) / (0.7 - cam[0]);
      o.halo.position.set(lx(cam[2] + (s.z - cam[2]) * f), cam[1] - y0 + (s.y + y0 - cam[1]) * f, a[0] + 0.9 - 0.78);
      o.halo.scale.set(1.9 * f * sz, 2.4 * f * sz, 1);
      const gain = (fb ? 0.8 : 0.42 * ex) * on;
      o.halo.material.color.setRGB(gain * (0.8 + k * 0.7 + hit), gain * (1.0 - k * 0.45 + hit), gain * (0.9 - k * 0.55 + hit));
      // His torch glares through the slats, hotter as he takes aim.
      const side = s.flip ? 1 : -1;
      at.set(lx(s.z + side * 0.13 * sz), s.y - 0.02, -0.12);
      o.f.position.copy(at); o.s.position.copy(at);
      const fl = (0.5 + k * 1.6) * on * (0.9 + 0.1 * Math.sin(t * 30 + i)), fe = fb ? 1 : ex * 0.8;
      o.f.scale.setScalar(0.16 + k * 0.4); o.s.scale.set(0.5 + k * 1.3, 0.05 + k * 0.05, 1);
      o.f.material.color.setRGB(fe * fl * (0.8 + k), fe * fl * (1 - k * 0.5), fe * fl * (0.9 - k * 0.7)); o.s.material.color.copy(o.f.material.color).multiplyScalar(0.6);
    });
    if (d.puffs?.length) for (const [z, y] of d.puffs.splice(0)) {
      const s = puffs[pi++ % puffs.length]; s.userData.t = 0; s.position.set(lx(z), y, -0.05); s.material.rotation = t * 3;
      if (chips) for (let j = 0; j < (fine ? 7 : 3); j++) chip(z, y, true);
    }
    for (const s of puffs) { const u = (s.userData.t += dt) / 1.1; s.visible = u < 1; if (u < 1) { s.scale.setScalar(0.1 + Math.sqrt(u) * 0.4); s.position.z = -0.05 - Math.sqrt(u) * 0.25; s.position.y -= dt * 0.08; s.material.opacity = 0.4 * (1 - u); } }
    if (chips && dt) {
      let any = false;
      for (let i = 0; i < chips.count; i++) {
        const k = C[i]; if (!k.live) continue; any = true; k.t += dt;
        k.v.y -= 9.8 * dt; k.p.addScaledVector(k.v, dt); if (k.p.z < -1.3) { k.p.z = -1.3; k.v.z *= -0.3; }
        k.q.multiply(q.setFromEuler(e.set(k.w.x * dt, k.w.y * dt, 0)));
        if (k.t > 1.2) { k.live = false; k.s.setScalar(0); }
        chips.setMatrixAt(i, m4.compose(k.p, k.q, k.s));
      }
      if (any) chips.instanceMatrix.needsUpdate = true;
    }
    // Seen end-on in first person the shafts only smear the view.
    shafts.visible = !d.gun; SU.uT.value = t; SU.uCol.value.setRGB(0.85, 1.0, 0.92).multiplyScalar((shafts.count > 20 ? 0.16 : 0.26) * ex);
    glow.visible = !d.gun; glow.material.color.setRGB(0.5, 0.6, 0.55).multiplyScalar(ex);
    if (T.map) mat.color.setHex(d.gun ? 0x6a7068 : 0xa8a090);
    if (T.orm) mat.roughness = d.gun ? 1.3 : 1;
  };
  g.userData.dispose = () => { for (const t of [mask, halo, streak]) { t.dispose(); t.image.width = t.image.height = 1; } glow.dispose(); shafts.dispose(); chips?.dispose(); chipG.dispose(); chipM.dispose(); g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); };
  return g;
}
