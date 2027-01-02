// Shared pieces for the early sets' and scenes' runtime graphics.
import * as THREE from '../../../gfx/three.js';

export const hdrType = v => (v.post ? THREE.HalfFloatType : THREE.UnsignedByteType);

// A true planar mirror. The returned mesh faces +Z in its own frame. `over` is an optional canvas texture laid on top
// (rgb = ink, a = coverage); `tint` colours the reflection. Call update() after the camera has moved.
export function mirror(S, w, h, { over = null, tint = [0.85, 0.85, 0.85], res = 512, range = 7, blur = 0, every = 1 } = {}) {
  const v = S.v, live = v.q.mat > 0;
  const rt = live ? new THREE.WebGLRenderTarget(res, Math.round(res / Math.max(0.5, v.cam.aspect || 1.7)), { type: hdrType(v) }) : null;
  const cam = new THREE.PerspectiveCamera(), M = new THREE.Matrix4();
  const mat = new THREE.ShaderMaterial({
    uniforms: { tR: { value: rt?.texture || null }, tO: { value: over }, uM: { value: M }, uTint: { value: new THREE.Color(...tint) }, uLive: { value: 0 }, uOver: { value: over ? 1 : 0 }, uBlur: { value: blur }, uGain: { value: 1 }, uInk: { value: 1 } },
    vertexShader: 'uniform mat4 uM; varying vec4 vP; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = uM * w; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D tR, tO; uniform vec3 uTint; uniform float uLive, uOver, uBlur, uGain, uInk; varying vec4 vP; varying vec2 vUv;
      void main(){ vec3 c = mix(vec3(0.25, 0.24, 0.22), vec3(0.6, 0.58, 0.54), vUv.y) * uGain;
        if (uLive > 0.5) { vec2 q = vP.xy / vP.w; c = texture2D(tR, q).rgb;
          if (uBlur > 0.0) { for (int i = 0; i < 6; i++) { float a = float(i) * 1.047; c += texture2D(tR, q + vec2(cos(a), sin(a)) * uBlur).rgb; } c /= 7.0; } }
        c = min(c, vec3(12.0)) * uTint;
        if (uOver > 0.5) { vec4 o = texture2D(tO, vUv); c = mix(c, o.rgb * uInk, o.a); }
        gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  const P = new THREE.Vector3(), N = new THREE.Vector3(), E = new THREE.Vector3(), D = new THREE.Vector3(), U = new THREE.Vector3(), T = new THREE.Vector3(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  let n = 0;
  mesh.userData.u = mat.uniforms;
  mesh.userData.reflect = (hide = []) => {
    if (!live || !mesh.visible) return;
    mesh.updateMatrixWorld(); P.setFromMatrixPosition(mesh.matrixWorld); N.set(0, 0, 1).transformDirection(mesh.matrixWorld);
    E.copy(v.cam.position); const dist = E.distanceTo(P);
    if (dist > range || T.subVectors(E, P).dot(N) <= 0) return;
    if (n++ % every && mat.uniforms.uLive.value) return;
    const refl = (a, k) => a.addScaledVector(N, -2 * (a.dot(N) - k));
    const k = N.dot(P);
    cam.position.copy(refl(E.clone(), k));
    v.cam.getWorldDirection(D); T.copy(v.cam.position).add(D); refl(T, k);
    U.set(0, 1, 0).transformDirection(v.cam.matrixWorld); refl(U, 0);
    cam.up.copy(U); cam.lookAt(T); cam.near = v.cam.near; cam.far = 200; cam.updateMatrixWorld();
    cam.projectionMatrix.copy(v.cam.projectionMatrix);
    M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // oblique near plane on the mirror
    plane.setFromNormalAndCoplanarPoint(N, P).applyMatrix4(cam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const was = hide.map(o => o.visible); hide.forEach(o => (o.visible = false)); mesh.visible = false;
    const r = v.r, prev = r.getRenderTarget(), sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    r.setRenderTarget(rt); r.clear(); r.render(v.scene, cam); r.setRenderTarget(prev); r.shadowMap.autoUpdate = sh;
    mesh.visible = true; hide.forEach((o, i) => (o.visible = was[i]));
    mat.uniforms.uLive.value = 1;
  };
  mesh.userData.free = () => { rt?.dispose(); mat.dispose(); over?.dispose(); mesh.geometry.dispose(); mesh.removeFromParent(); };
  return mesh;
}

// Shows or hides one tagged dressing at once, without waiting for the next sync.
export function show(S, g, tag, on) {
  if (on) g.tags.add(tag); else g.tags.delete(tag);
  for (const o of S.v.set.tagged[tag] || []) o.visible = on;
  S.v.fx.tag(tag, on);
}

// Overrides the interior light of the set now standing.
export function relight(S, ins) {
  const v = S.v; if (!v.ins) return;
  Object.assign(v.ins, ins); v.applyLook(v.opts); v.capture();
}

// A soft round glow sprite.
let dot;
export function glowTex() {
  if (dot) return dot;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  return (dot = new THREE.CanvasTexture(c));
}
export function glow(color, size = 1, k = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(size); s.renderOrder = 7; return s;
}
export function rng(seed = 1) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
