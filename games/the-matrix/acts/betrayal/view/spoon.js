// A bendable spoon whose bowl carries a live reflection.
//
// prop.state is the bend (1 is about a right angle). prop.data:
//   by      id of the actor pinching the handle
//   dir     direction of the bend around the handle: 0 toward the hollow, PI/2 toward +X
//   sway    sideways lean, -1..1;  shake  tremor while forced
//   see     actor id or world point the bowl mirrors (default: along the reflected ray)
//   stage   {cut, x, y, size, back, turn, tilt, roll, dist, bend:[x,y,z], base, max, hold, see, span, from, orbit, flip, spin, hide, gain, glint}
//           composes the spoon in front of the lens for one camera cut, as an insert shot would.
import { THREE, envMap, isFallback } from './core.js';

const L = 0.2, NECK = 0.122, MID = 0.16, HALF = 0.026, DEPTH = 0.0105, THICK = 0.0016;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Egg-shaped bowl, broadest a little below its middle.
const egg = v => (v < 0 ? v / 1.08 : v), girth = v => HALF * (1 - 0.1 * v);
function halfW(y) {
  // Handle: rounded end, narrowing to the neck.
  const t = y / NECK, end = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - y / 0.012) ** 2));
  const h = (0.0036 + 0.0055 * Math.pow(Math.max(0, 1 - t * 1.25), 1.6)) * end;
  const v = (y - MID) / (L - MID), e = egg(v);
  if (e <= -1.4) return Math.max(0.0006, h);
  const w = girth(v) * Math.sqrt(Math.max(0, 1 - e * e));
  if (v > 0) return Math.max(0.0004, w);
  // A long fillet carries the neck into the bowl.
  const flare = h + 0.006 * smooth(NECK - 0.015, NECK + 0.015, y);
  const k = 0.006, m = Math.max(k - Math.abs(w - flare), 0) / k;
  return Math.max(w, flare) + m * m * k * 0.25;
}
function dish(x, y) {
  const v = (y - MID) / (L - MID), e = v < 0 ? v / 1.25 : v, r2 = (x / girth(v)) ** 2 + e * e;
  return -DEPTH * Math.max(0, 1 - r2) ** 1.2;
}

function build() {
  const rows = 72, cols = 20, pos = [], uv = [], idx = [];
  const ys = Array.from({ length: rows + 1 }, (_, j) => { const t = j / rows; return t < 0.4 ? t / 0.4 * 0.1 : 0.1 + (t - 0.4) / 0.6 * (L - 0.1); });
  const n = (rows + 1) * (cols + 1);
  for (const side of [1, -1]) for (const y of ys) {
    const w = halfW(y);
    for (let i = 0; i <= cols; i++) {
      const s = i / cols * 2 - 1, u = Math.sin(s * Math.PI / 2) * 0.6 + s * 0.4, x = u * w;
      // The shell thins to a rounded rim.
      const rim = Math.sqrt(Math.max(0, 1 - u ** 8)) * Math.min(1, (L - y) / 0.004, y / 0.004);
      const z = dish(x, y) + (y < NECK ? 0.0008 * (1 - u * u) : 0) - THICK / 2 + side * THICK * (y < NECK ? 0.8 : 0.5) * rim;
      pos.push(x, y, z); uv.push(x / HALF, (y - MID) / (L - MID), side, u);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    idx.push(a, b, d, a, d, c, a + n, d + n, b + n, a + n, c + n, d + n);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('bowl', new THREE.Float32BufferAttribute(uv, 4));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const VERT = /* glsl */`
attribute vec4 bowl;
varying vec4 vB; varying vec3 vN; varying vec3 vP;
void main() { vB = bowl; vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`;
const FRAG = /* glsl */`
uniform sampler2D map; uniform vec4 look; uniform vec4 wave; uniform vec3 tint; uniform float glint;
varying vec4 vB; varying vec3 vN; varying vec3 vP;
// Polished steel: cooler and harder than the room it mirrors.
vec3 steel(vec3 c) {
  c /= glint;
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(l), c, wave.z);
  c = 0.18 * pow(max(c, 0.0) / 0.18, vec3(1.18));
  return c / (1.0 + c * 0.4);
}
void main() {
  vec3 N = normalize(vN), V = normalize(-vP);
  if (dot(N, V) < 0.0) N = -N;
  // Bowl coordinates turned upright on screen, so the mirrored face stays level however the spoon leans.
  vec2 q = vec2(vB.x * look.w, vB.y);
  q = vec2(q.x * look.x - q.y * look.y, q.x * look.y + q.y * look.x);
  float r = length(vB.xy);
  vec2 w = q * (0.72 + 0.22 * r * r);
  w += wave.x * vec2(sin(q.y * 4.0 + wave.y), cos(q.x * 3.5 + wave.y * 1.3));
  w += N.xy * 0.05;
  vec3 c = steel(texture2D(map, 0.5 + 0.5 * clamp(vec2(-w.x, w.y) * look.z, -0.98, 0.98)).rgb) * tint;
  float inBowl = smoothstep(-1.2, -0.9, vB.y);
  c *= 1.0 - 0.55 * smoothstep(0.6, 1.05, r);
  // The handle mirrors a stretched slice of the same view, with a bright line down one side.
  vec3 R = reflect(-V, N);
  vec3 h = steel(texture2D(map, 0.5 + 0.45 * clamp(vec2(vB.w * 0.9, R.y + vB.y * 0.1), -1.0, 1.0)).rgb) * tint * 0.6;
  h += 0.5 * (1.0 - smoothstep(0.0, 0.35, abs(vB.w - 0.35)));
  c = mix(h, c, inBowl);
  // A window caught near the rim, and light along the edge.
  vec2 gq = q - vec2(0.38, 0.66); gq = mat2(0.8, 0.6, -0.6, 0.8) * gq * vec2(1.0, 2.4);
  float spec = (1.0 - smoothstep(0.04, 0.28, length(gq))) * inBowl * wave.w;
  float edge = smoothstep(0.9, 1.0, r) * inBowl * (0.25 + 0.75 * smoothstep(-0.6, 0.8, q.y + q.x * 0.5));
  c += (spec * 1.1 + edge * 0.35) * vec3(0.9, 0.97, 1.0);
  gl_FragColor = vec4(c * glint, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function spoon(V) {
  const root = new THREE.Group(), q = V.q, fb = isFallback(V.R);
  const geo = build(), rest = Float32Array.from(geo.attributes.position.array), restN = Float32Array.from(geo.attributes.normal.array);
  const ext = V.R.renderer.extensions, live = q.detail > 0 && !!(ext?.has('EXT_color_buffer_float') || ext?.has('EXT_color_buffer_half_float'));
  const size = q.detail > 1 && !q.handheld ? 512 : 256;
  const rt = live ? new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: false }) : null;
  const eye = live ? new THREE.PerspectiveCamera(60, 1, 0.04, 30) : null;
  const U = { map: { value: rt?.texture }, look: { value: new THREE.Vector4(1, 0, 1, 1) }, wave: { value: new THREE.Vector4() }, tint: { value: new THREE.Color(1, 1, 1) }, glint: { value: 0.5 } };
  const plain = new THREE.MeshStandardMaterial({ color: 0xe8ecee, metalness: 1, roughness: 0.12, envMap: fb ? envMap(V.R) : null, envMapIntensity: fb ? 1.3 : 2.2 });
  if (!fb) plain.userData.exactEnv = true;
  const mirror = live ? new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG }) : null;
  const m = new THREE.Mesh(geo, plain); m.frustumCulled = false; m.userData.noGI = true; m.userData.noAO = true; m.matrixAutoUpdate = false; root.add(m);

  // ------------------------------------------------------------ bending
  const SEG = 64, C = new Float32Array((SEG + 1) * 3), A = new Float32Array(SEG + 1);
  const axis = new THREE.Vector3(), tmp = new THREE.Vector3(), bowlAt = new THREE.Vector3(0, MID, 0), bowlUp = new THREE.Vector3(0, 1, 0), bowlN = new THREE.Vector3(0, 0, 1);
  const turn = (v, a) => v.applyAxisAngle(axis, a);
  const point = (x, y, z, out, sway, jit) => {
    const f = Math.min(SEG - 1e-4, Math.max(0, y / L * SEG)), k = f | 0, u = f - k, a = A[k] + (A[k + 1] - A[k]) * u, s = y / L;
    turn(out.set(x, 0, z), a);
    out.x += C[k * 3] + (C[k * 3 + 3] - C[k * 3]) * u + sway * 0.028 * s * s + jit * s;
    out.y += C[k * 3 + 1] + (C[k * 3 + 4] - C[k * 3 + 1]) * u;
    out.z += C[k * 3 + 2] + (C[k * 3 + 5] - C[k * 3 + 2]) * u;
    return out;
  };
  let last = '';
  const deform = (ang, dir, sway, jit) => {
    const key = `${ang.toFixed(4)}|${dir.toFixed(3)}|${sway.toFixed(3)}|${jit.toFixed(5)}`;
    if (key === last) return; last = key;
    // Rotating +Y about (cos dir, 0, -sin dir) leans the tip toward (sin dir, 0, cos dir).
    axis.set(Math.cos(dir), 0, -Math.sin(dir));
    const step = L / SEG; let a = 0; const d = new THREE.Vector3();
    for (let i = 1; i <= SEG; i++) {
      const y = (i - 0.5) * step, k = Math.exp(-(((y - 0.098) / 0.026) ** 2));
      a += ang * k * step / (0.026 * 1.7725); A[i] = a;
      turn(d.set(0, step, 0), a);
      C[i * 3] = C[i * 3 - 3] + d.x; C[i * 3 + 1] = C[i * 3 - 2] + d.y; C[i * 3 + 2] = C[i * 3 - 1] + d.z;
    }
    const P = geo.attributes.position.array, N = geo.attributes.normal.array;
    for (let i = 0; i < P.length; i += 3) {
      const y = rest[i + 1];
      point(rest[i], y, rest[i + 2], tmp, sway, jit).toArray(P, i);
      turn(tmp.set(restN[i], restN[i + 1], restN[i + 2]), A[Math.min(SEG, Math.round(y / L * SEG))]).toArray(N, i);
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
    point(0, MID, 0, bowlAt, sway, jit); turn(bowlUp.set(0, 1, 0), a); turn(bowlN.set(0, 0, 1), a);
  };

  // ------------------------------------------------------------ placement
  const W = new THREE.Matrix4(), inv = new THREE.Matrix4(), quat = new THREE.Quaternion(), qi = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'ZXY');
  const at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), target = new THREE.Vector3();
  const figOf = id => { const a = id && V.g?.actors.get(id); return a ? V.figure(a) : null; };
  const faceOf = (f, out) => { const B = f.bones; if (B?.eyeL && B.eyeR) { B.eyeL.getWorldPosition(out).lerp(B.eyeR.getWorldPosition(v2), 0.5); out.y -= 0.03; return out; } return f.socket('head').getWorldPosition(out); };
  let data = {}, st = null, bendNow = 0, t = 0, n = 0, due = true, lastCut = -1, hidden = null;
  const show = () => { if (hidden) { hidden.visible = hidden.userData.btrShown ?? true; delete hidden.userData.btrShown; hidden = null; } };

  root.userData.update = (dt, d, pr) => {
    data = d || {}; bendNow = pr.state; t += dt;
    const cam = V.R.camera, g = V.g;
    st = data.stage && g && data.stage.cut === g.cam.cuts ? data.stage : null;
    const sway = data.sway || 0, jit = data.shake ? Math.sin(t * 70) * 0.003 : 0;
    root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
    if (st) {
      // Orientation in view space: +Z toward the lens, +Y up the screen.
      eul.set(st.tilt || 0, (st.back ? Math.PI : 0) + (st.turn || 0), st.roll || 0, 'ZXY');
      quat.setFromEuler(eul);
      const b = st.bend || [1, 0, 0]; v1.set(b[0], b[1] || 0, b[2]).applyQuaternion(qi.copy(quat).invert());
      const dir = Math.atan2(v1.x, v1.z);
      deform((st.base || 0) + bendNow * (st.max ?? 1.6), dir, st.back ? -sway : sway, jit);
      const th = Math.tan(cam.fov * Math.PI / 360), dist = st.dist || 0.4, k = (st.size || 0.5) * th * dist / (L - MID);
      at.set((st.x || 0) * th * cam.aspect * dist, (st.y || 0) * th * dist, -dist);
      // `hold` 0 pins the bowl where it is now; 1 pins the handle so the bowl travels as it bends.
      const hold = st.hold ?? 0.5; v1.set(0, MID, 0).lerp(bowlAt, 1 - hold).applyQuaternion(quat);
      at.addScaledVector(v1, -k);
      W.compose(at, quat, one.setScalar(k)).premultiply(cam.matrixWorld);
    } else {
      deform(bendNow * 1.7, data.dir || 0, sway, jit);
      at.setFromMatrixPosition(root.matrixWorld); root.getWorldQuaternion(quat);
      const f = figOf(data.by), B = f?.bones;
      if (B?.thumb3R && B.index3R) {
        B.thumb3R.getWorldPosition(v1).lerp(B.index3R.getWorldPosition(v2), 0.5);
        if (v1.distanceTo(at) < 0.25) at.copy(v1);
        at.y -= 0.045;
      } else if (f) { f.socket('handR').getWorldPosition(v1); if (v1.distanceTo(at) < 0.25) at.set(v1.x, v1.y - 0.03, v1.z); }
      W.compose(at, quat, one.setScalar(1));
    }
    m.matrix.multiplyMatrices(inv, W); m.matrixWorldNeedsUpdate = true;
    if (!root.visible) { due = true; show(); }
  };

  // ------------------------------------------------------------ reflection
  const every = q.detail > 2 ? 1 : q.detail > 1 && !q.handheld ? 2 : 4;
  const capture = cam => {
    const see = st?.see ?? data.see, f = typeof see === 'string' ? figOf(see) : null;
    const c = v1.copy(bowlAt).applyMatrix4(W), nrm = bowlN.clone().transformDirection(W), toCam = cam.position.clone().sub(c).normalize();
    const front = nrm.dot(toCam) > 0; if (!front) nrm.negate();
    let span = st?.span ?? data.span;
    if (f) {
      faceOf(f, target);
      // Stand off from the face along the line to the bowl, far enough to take in head and shoulders.
      const D = st?.from ?? 0.7, away = c.clone().sub(target); away.y = Math.max(-0.15, Math.min(0.15, away.y)); away.normalize();
      if (st?.orbit) away.applyAxisAngle(THREE.Object3D.DEFAULT_UP, st.orbit);
      eye.position.copy(target).addScaledVector(away, D); eye.near = D - 0.3; span ??= 0.4;
      eye.fov = 2 * Math.atan(span / 2 / D) * 180 / Math.PI;
    } else {
      eye.position.copy(c); eye.near = 0.08;
      if (Array.isArray(see)) target.fromArray(see); else target.copy(toCam).negate().reflect(nrm).multiplyScalar(3).add(c);
      eye.fov = span ?? 75;
    }
    eye.up.set(0, 1, 0); eye.lookAt(target); eye.updateProjectionMatrix(); eye.updateMatrixWorld();
    m.visible = false;
    const R = V.R.renderer, prev = R.getRenderTarget(), sh = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false;
    if (!fb && V.R.auxRender) V.R.auxRender(eye, rt, 0);
    else { const tm = R.toneMapping; R.toneMapping = THREE.NoToneMapping; R.setRenderTarget(rt); R.clear(); R.render(V.scene, eye); R.toneMapping = tm; }
    R.setRenderTarget(prev); R.shadowMap.autoUpdate = sh; m.visible = true;
    if (m.material !== mirror) m.material = mirror;
    due = false;
  };
  const before = cam => {
    show();
    if (!root.visible || !root.parent) return;
    const cut = V.g?.cam.cuts;
    if (live && (due || cut !== lastCut || ++n % every === 0)) capture(cam);
    lastCut = cut;
    if (live) {
      const c = v1.copy(bowlAt).applyMatrix4(W), nrm = bowlN.clone().transformDirection(W), front = nrm.dot(tmp.copy(cam.position).sub(c)) > 0;
      const up = bowlUp.clone().transformDirection(W).transformDirection(cam.matrixWorldInverse);
      const ang = Math.atan2(up.x, up.y) * -1 + (st?.spin || 0);
      // A hollow mirror turns the world over; the back of the spoon mirrors it left to right.
      const flip = st?.flip ?? data.flip ?? front;
      U.look.value.set(Math.cos(ang), Math.sin(ang), flip ? -1 : 1, front ? 1 : -1);
      const face = typeof (st?.see ?? data.see) === 'string', gain = st?.gain ?? data.gain ?? (face ? 1.25 : 0.8);
      U.tint.value.setRGB(0.84 * gain, 0.95 * gain, 1.04 * gain);
      U.glint.value = fb ? 1 : 1 / (V.R.exposure || 1);
      U.wave.value.set(0.006 + Math.min(1, bendNow) * 0.014 + (data.shake ? 0.04 : 0), t * 2.2, face ? 0.7 : 0.45, st?.glint ?? (face ? 0.6 : 1));
    }
    const h = st?.hide && figOf(st.hide)?.root;
    if (h && h.visible) { hidden = h; h.userData.btrShown = true; h.visible = false; }
  };
  const hooked = !fb ? V.R.onBeforeRender((r, s, cam) => before(cam), { set: true }) : null;
  if (fb) { const up = root.userData.update; root.userData.update = (dt, d, pr) => { show(); up(dt, d, pr); before(V.R.camera); }; }
  root.userData.dispose = () => { show(); hooked?.(); geo.dispose(); plain.dispose(); mirror?.dispose(); rt?.dispose(); };
  return root;
}
