// A planar reflection for polished floors: the scene drawn once more from beneath the floor, at reduced size.
import * as THREE from './three.js';
import { MIRROR, U } from './materials.js';
import { fullscreen } from './post.js';
import { FSQ_VERT } from './glsl.js';

const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), up = new THREE.Vector3(0, 1, 0);
const at = new THREE.Vector3(), view = new THREE.Vector3(), rot = new THREE.Matrix4();

export class Mirror {
  constructor(R) { this.R = R; this.cam = new THREE.PerspectiveCamera(); this.rt = null; this.on = null; this.n = 0; }
  // o: { y, k, blur, hide: [meshes] }
  set(o) {
    this.on = o || null; this.n = 0;
    MIRROR.uMirror.value.x = 0;
    if (!o && this.rt) { this.rt.dispose(); this.raw.dispose(); this.rt = this.raw = null; MIRROR.tMirror.value = null; }
  }
  render() {
    const o = this.on, R = this.R, cam = R.cam, scale = R.q.mirror || 0;
    if (!o || !scale || !R.floatOK || cam.position.y <= o.y + 0.02 || R.dyn < 0.75) { MIRROR.uMirror.value.x = 0; return; }
    const w = Math.max(64, Math.round(R.w * scale)), h = Math.max(64, Math.round(R.h * scale));
    if (!this.rt) {
      this.raw = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      // one invalid pixel from any shader would spread through the whole mip chain
      if (!this.fs) {
        this.fs = fullscreen();
        this.fs.mesh.material = new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, uniforms: { tSrc: { value: null } }, depthTest: false, depthWrite: false,
          fragmentShader: 'uniform sampler2D tSrc; void main(){ vec3 c=texelFetch(tSrc,ivec2(gl_FragCoord.xy),0).rgb; uvec3 b=floatBitsToUint(c)&uvec3(0x7f800000u); if(any(equal(b,uvec3(0x7f800000u)))) c=vec3(0.); gl_FragColor=vec4(clamp(c,0.,12.),1.); }' });
      }
      this.fs.mesh.material.uniforms.tSrc.value = this.raw.texture;
      MIRROR.tMirror.value = this.rt.texture;
    } else if (this.rt.width !== w || this.rt.height !== h) { this.rt.setSize(w, h); this.raw.setSize(w, h); }
    const m = this.cam, y = o.y;
    view.setFromMatrixPosition(cam.matrixWorld);
    rot.extractRotation(cam.matrixWorld);
    m.position.set(view.x, 2 * y - view.y, view.z);
    at.set(0, 0, -1).applyMatrix4(rot).add(view); at.y = 2 * y - at.y;
    m.up.set(0, 1, 0).applyMatrix4(rot); m.up.y = -m.up.y;
    m.lookAt(at); m.near = cam.near; m.far = cam.far; m.updateMatrixWorld();
    m.projectionMatrix.copy(cam.projectionMatrix);
    MIRROR.uMirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    // oblique near plane, so nothing under the floor shows
    plane.set(up, -y + 0.01).applyMatrix4(m.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = m.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();

    const hidden = [];
    for (const x of o.hide || []) if (x.visible) { x.visible = false; hidden.push(x); }
    const r = R.r, auto = r.shadowMap.autoUpdate;
    if (R.sun.shadow.map) r.shadowMap.autoUpdate = false;
    U.uSunV.value.copy(R.sunDir).transformDirection(m.matrixWorldInverse);
    MIRROR.uMirror.value.x = 0;
    r.autoClear = true; r.setRenderTarget(this.raw); r.setClearColor(R.clear || 0, 1); r.clear();
    r.render(R.scene, m);
    r.autoClear = false; r.setRenderTarget(this.rt); r.render(this.fs.mesh, this.fs.cam);
    r.shadowMap.autoUpdate = auto;
    for (const x of hidden) x.visible = true;
    U.uSunV.value.copy(R.sunDir).transformDirection(cam.matrixWorldInverse);
    MIRROR.uMirror.value.set(o.k ?? 1, y, o.blur ?? 0.5, 0);
  }
}
