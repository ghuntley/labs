// Path-traced sets. Each plate is a Cycles render with its depth, rebuilt as a
// mesh so live characters sit inside it, are hidden by it and shadow it.
import * as THREE from './three.js';
import { pack, tex, evict } from './assets.js';

const U = v => ({ value: v });
export const MAX_BLOBS = 6;

const FRAG = /* glsl */`
uniform sampler2D tPlate, tIns; uniform vec4 uIns; uniform vec4 uBlob[${MAX_BLOBS}]; uniform vec4 uAdj; // gain, shadow, saturation, time
uniform vec3 uMul; uniform vec3 uCalm; uniform vec4 uPool; uniform vec3 uPoolC; // moving pool of light
uniform mat4 uProj; uniform sampler2D tSoft; uniform vec4 uSoft; // focus, amount, range, on
void main(){
  // project per pixel: interpolating across triangles that straddle a depth edge would tear the image
  vec3 pp=(uProj*vec4(vP,1.)).xyz; vec2 puv=clamp(pp.xy/max(pp.z,1e-4)*.5+.5,0.,1.);
  vec3 c=unpackHdr(texture(tPlate,puv).rgb);
  if(uIns.z>0.){ vec2 q=(vec2(puv.x,1.-puv.y)-uIns.xy)/uIns.zw; vec2 e=min(q,1.-q); float k=smoothstep(0.,.12,min(e.x,e.y));
    if(k>0.) c=mix(c,unpackHdr(texture(tIns,vec2(q.x,1.-q.y)).rgb),k); }
  vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));
  float occ=1.;
  for(int i=0;i<${MAX_BLOBS};i++){ vec4 b=uBlob[i]; if(b.w<=0.) continue;
    vec3 d=vP-b.xyz; float r=length(d.xz)/b.w; float h=abs(d.y);
    occ*=1.-.6*(1.-smoothstep(.15,1.,r))*(1.-smoothstep(.1,.5,h)); }
  if(uAdj.y>0.){ float s=shadowAt(vP,n); occ*=mix(1.,s,uAdj.y); }
  c*=occ;
  if(uPool.w>0.){ vec3 d=vP-uPool.xyz; c+=c*uPoolC/(1.+dot(d,d)/uPool.w); }
  if(uAirF.a>0.) c=mix(c,uAirF.rgb/max(uAdj.x,.01),min(.16,1.-exp(-max(length(vP-cameraPosition)-uAirS,0.)*uAirF.a)));
  if(uCalm.x>0.){ // hold down glare in the distance behind a subject
    float far=smoothstep(uCalm.x,uCalm.x*1.6,pp.z)*(1.-smoothstep(.12,.25,abs(puv.x-.5))), pk=max(c.r,max(c.g,c.b)), over=max(pk-uCalm.y,0.);
    c*=mix(1.,(min(pk,uCalm.y)+over/(1.+over/uCalm.z))/max(pk,1e-4),far); }
  float l=luma(c); c=max(mix(vec3(l),c,uAdj.z),0.);
  // alpha of 2 and up marks the plate and carries its own, smoothed, defocus for the lens pass
  float a=uSoft.w<0.?1.:2.;
  if(uSoft.w>0.){ float z=exp(texture(tSoft,vec2(puv.x,1.-puv.y)).r*8.-2.); float d=(z-uSoft.x)/uSoft.x; d=max(abs(d)-uSoft.z,0.); a=2.+clamp(max(d*uSoft.y,min(uSoft.y,1.2)*.3),0.,1.); }
  o=vec4(c*uMul*uAdj.x,a);
}`;

export async function loadPlate(name) {
  const [m, t, e] = await Promise.all([pack('sets/' + name), tex(`sets/${name}.webp`, { srgb: false }), tex(`sets/${name}_e.webp`, { srgb: false })]);
  const i = m.insert ? await tex(`sets/${name}_i.webp`, { srgb: false }) : null;
  return { name, m, t, e, i };
}
export function evictPlates(keep) { evict('sets/', keep.flatMap(n => [`sets/${n}.webp`, `sets/${n}_e.webp`, `sets/${n}_i.webp`])); }

// A coarse, blurred copy of the depth. The lens pass uses it so that hard depth
// edges in a flat photograph do not show up as blocky steps in the blur.
function softDepth(depth, dw, dh) {
  const W = 48, H = Math.max(8, Math.round(W * dh / dw));
  let a = new Float32Array(W * H), b = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let s = 0, n = 0;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { s += Math.log(Math.min(60, depth[Math.floor((j + (y + 0.5) / 4) / H * dh) * dw + Math.floor((i + (x + 0.5) / 4) / W * dw)])); n++; }
    a[j * W + i] = s / n;
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      let s = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) s += a[Math.min(H - 1, Math.max(0, j + y)) * W + Math.min(W - 1, Math.max(0, i + x))];
      b[j * W + i] = s / 9;
    }
    [a, b] = [b, a];
  }
  const px = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { px[i * 4] = Math.max(0, Math.min(255, (a[i] + 2) / 8 * 255)); px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, W, H); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// A coarse reading of the plate: its mean colour and the colour of its floor.
function survey(img) {
  const W = 48, H = 32, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, px = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) { for (let k = 0; k < 3; k++) { const v = (d[i * 4 + k] / 255) ** 2.2; px[i * 3 + k] = Math.min(8, v / Math.max(1 - v, 1 / 48)); } }
  const mean = (x0, y0, x1, y1) => { const s = [0, 0, 0]; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) for (let k = 0; k < 3; k++) s[k] += px[(j * W + i) * 3 + k] / ((x1 - x0) * (y1 - y0)); return s; };
  return { mean: mean(0, 0, W, H), floor: mean(8, H - 8, W - 8, H) };
}

export class Plate {
  constructor(R, data) {
    this.name = data.name; const m = this.m = data.m; this.env = data.e;
    this.survey = data.survey ||= survey(data.t.image);
    this.cam = new THREE.Vector3(...m.cam);
    this.fwd = new THREE.Vector3(...m.fwd).normalize();
    this.right = new THREE.Vector3().crossVectors(this.fwd, new THREE.Vector3(0, 1, 0)).normalize();
    this.up = new THREE.Vector3().crossVectors(this.right, this.fwd);
    this.tx = Math.tan(THREE.MathUtils.degToRad(m.hfov) / 2); this.ty = this.tx / m.aspect;
    this.basis = new THREE.Matrix4().makeBasis(this.right, this.up, this.fwd.clone().negate());
    this.quat = new THREE.Quaternion().setFromRotationMatrix(this.basis);
    this.inv = this.quat.clone().invert();

    const { dw, dh } = m, ln = Math.log(m.near), span = Math.log(m.far) - ln;
    this.depth = new Float32Array(dw * dh);
    for (let i = 0; i < dw * dh; i++) this.depth[i] = Math.exp(ln + m.d[i] / 4095 * span);

    const gw = Math.min(dw, R.q.grid), gh = Math.round(gw / m.aspect);
    const E = 0.25; // skirt beyond the frame
    const W = gw + 3, H = gh + 3, pos = new Float32Array(W * H * 3), uv = new Float32Array(W * H * 2);
    const coord = (i, n) => i === 0 ? -E : i === n + 2 ? 1 + E : (i - 1) / n;
    const v = new THREE.Vector3();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = coord(i, gw), w = coord(j, gh), k = j * W + i;
      const cu = Math.min(1, Math.max(0, u)), cw = Math.min(1, Math.max(0, w));
      // take the farthest depth in the cell so silhouettes stay behind live actors
      const d = this.cellDepth(cu, cw, 0.5 / gw, 0.5 / gh);
      this.point(u, w, d, v);
      pos.set([v.x, v.y, v.z], k * 3); uv.set([cu, 1 - cw], k * 2);
    }
    const idx = new Uint32Array((W - 1) * (H - 1) * 6); let q = 0;
    for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(W * H * 3).fill(0.5), 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const proj = new THREE.Matrix4().set(this.right.x / this.tx, this.right.y / this.tx, this.right.z / this.tx, -this.right.dot(this.cam) / this.tx,
      this.up.x / this.ty, this.up.y / this.ty, this.up.z / this.ty, -this.up.dot(this.cam) / this.ty,
      this.fwd.x, this.fwd.y, this.fwd.z, -this.fwd.dot(this.cam), 0, 0, 0, 1);
    this.soft = softDepth(this.depth, dw, dh);
    this.u = { uProj: U(proj), tSoft: U(this.soft), uSoft: U(new THREE.Vector4(4, 0, 0.1, 0)), tPlate: U(data.t), tIns: U(data.i || R.blank), uIns: U(new THREE.Vector4(...(data.i ? m.insert : [0, 0, 0, 0]))), uBlob: U(Array.from({ length: MAX_BLOBS }, () => new THREE.Vector4())), uAdj: U(new THREE.Vector4(1, 0.35, 1, 0)),
      uMul: U(new THREE.Vector3(1, 1, 1)), uCalm: U(new THREE.Vector3()), uPool: U(new THREE.Vector4()), uPoolC: U(new THREE.Vector3()) };
    this.mesh = new THREE.Mesh(g, R.material(FRAG, this.u, { side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.marks = {};
    for (const [k, mk] of Object.entries(m.marks)) this.marks[k] = { ...mk, pos: new THREE.Vector3(...mk.p) };
  }
  depthAt(u, w) {
    const { dw, dh } = this.m;
    const x = Math.min(dw - 1, Math.max(0, Math.floor(u * dw))), y = Math.min(dh - 1, Math.max(0, Math.floor(w * dh)));
    return this.depth[y * dw + x];
  }
  cellDepth(u, w, ru, rw) {
    const c = this.depthAt(u, w);
    const a = this.depthAt(u - ru, w), b = this.depthAt(u + ru, w), d = this.depthAt(u, w - rw), e = this.depthAt(u, w + rw);
    const hi = Math.max(a, b, c, d, e), lo = Math.min(a, b, c, d, e);
    return hi > lo * 1.15 ? hi : c;
  }
  point(u, w, d, out = new THREE.Vector3()) {
    return out.copy(this.cam).addScaledVector(this.fwd, d).addScaledVector(this.right, (u * 2 - 1) * this.tx * d).addScaledVector(this.up, (1 - w * 2) * this.ty * d);
  }
  // plate uv and depth of a world point
  project(p) {
    const v = p.clone().sub(this.cam), d = v.dot(this.fwd);
    return { u: (v.dot(this.right) / d / this.tx + 1) / 2, w: (1 - v.dot(this.up) / d / this.ty) / 2, d };
  }
  // Where a ray from the plate camera meets the set.
  hit(dir) {
    const d = dir.dot(this.fwd); if (d <= 0.01) return null;
    const u = (dir.dot(this.right) / d / this.tx + 1) / 2, w = (1 - dir.dot(this.up) / d / this.ty) / 2;
    return this.point(u, w, this.depthAt(u, w));
  }
  mark(name) { return this.marks[name]; }

  apply(R, o = {}) {
    const m = this.m, k = o.light ?? 1;
    R.setLights(m.lights.map(l => ({ ...l, k: l.k * k })));
    R.setSH(m.sh, o.amb ?? 1); R.setEnv(this.env, o.amb ?? 1);
    const F = m.fog;
    if (F && F.start < 10) R.setFog(F.col, F.density * 0.8, F.height, F.base, F.maxf); else R.setFog();
    R.cam.far = Math.max(200, m.far * 2.5); R.cam.updateProjectionMatrix();
  }
  dispose() { this.soft.dispose(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
