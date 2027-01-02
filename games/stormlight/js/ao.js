// Ground-truth ambient occlusion and contact shadows from the depth buffer, the soft shade
// that bodies throw on whatever is near them, and the clean-up of both across edges and over time.
import * as THREE from './three.js';

const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const U = v => ({ value: v });
const mk = (frag, u) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: `varying vec2 vUv; ${frag}`, uniforms: u, depthTest: false, depthWrite: false });

/** radius in metres at mid range; power deepens it; onSun is how much reaches sunlit pixels;
 * body and cast scale the shade and the soft shadow bodies throw; lift gives back the exposure lost. */
export const AO = { radius: 1.6, power: 2.0, thick: 0.3, wide: 0.6, onSun: 0.35, contact: 0.85, body: 0.85, cast: 0.45, bodies: 6, lift: 1.08 };

// Capsules of a body: from bone, to bone, radius for a 1.8 m figure.
const LIMBS = [[0, 4, 0.17], [5, 5, 0.12], [14, 15, 0.1], [15, 16, 0.075], [18, 19, 0.1], [19, 20, 0.075], [16, 17, 0.07], [20, 21, 0.07]];
const PER = LIMBS.length, BODIES = AO.bodies;

const COMMON = `
uniform sampler2D tDepth; uniform mat4 uProjInv, uProj; uniform vec2 uRes; uniform float uPhase;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p + uPhase*5.588238, vec2(0.06711056, 0.00583715)))); }
vec3 vpos(vec2 uv){ float z = texture2D(tDepth, uv).x; vec4 p = uProjInv*vec4(uv*2.0-1.0, z*2.0-1.0, 1.0); return p.xyz/p.w; }
vec2 toUv(vec3 p){ vec4 c = uProj*vec4(p, 1.0); return c.xy/c.w*0.5 + 0.5; }
`;

// r visibility, g sunlight left after contact shadows, b view depth
const GTAO = `${COMMON}
uniform vec3 uL; uniform vec4 uA; uniform sampler2D tSrc; uniform mat4 uCamW;
uniform vec4 uCapA[${PER * BODIES}]; uniform vec3 uCapB[${PER * BODIES}]; uniform vec4 uBody[${BODIES}]; uniform vec4 uBodyL[${BODIES}]; uniform float uBodies; uniform vec2 uBodyK2;
const float PI = 3.14159265;
float arc(float h1, float h2, float n, float cn){ return 0.25*(-cos(2.0*h1 - n) + cn + 2.0*h1*sin(n)) + 0.25*(-cos(2.0*h2 - n) + cn + 2.0*h2*sin(n)); }

// How much of the sky over w a capsule hides.
float capOcc(vec3 w, vec3 n, vec3 a, vec3 b, float r){
  vec3 ba = b - a, pa = w - a; float h = clamp(dot(pa, ba)/max(dot(ba, ba), 1e-6), 0.0, 1.0);
  vec3 d = a + ba*h - w; float l = max(length(d), r*0.7);
  // a limb hides more than the one sphere nearest the point
  float o = clamp(dot(n, d)/l*0.75 + 0.25, 0.0, 1.0)*(r*r)/(l*l)*(1.0 + min(length(ba)/l, 3.0)*0.8);
  return clamp(o*1.3, 0.0, 0.9)*(1.0 - smoothstep(1.5, 3.0, l));
}
// Soft shadow of a capsule toward a broad light.
float capShadow(vec3 w, vec3 L, vec3 a, vec3 b, float r){
  vec3 ba = b - a, oa = w - a; float oad = dot(oa, L), dba = dot(L, ba), baba = max(dot(ba, ba), 1e-6), oaba = dot(oa, ba);
  vec2 th = vec2(-oad*baba + dba*oaba, oaba - oad*dba)/max(0.0001, baba - dba*dba);
  th.x = max(th.x, 0.0001); th.y = clamp(th.y, 0.0, 1.0);
  vec3 p = a + ba*th.y, q = w + L*th.x; float d = length(p - q) - r;
  float s = clamp(d/(th.x*0.4 + 0.08) + 0.6, 0.0, 1.0); s = s*s*(3.0 - 2.0*s);
  return mix(s, 1.0, smoothstep(0.5, 3.5, th.x));
}

void main(){
  vec2 px = 1.0/uRes, uv = (floor(vUv*uRes) + 0.5)*px;
  float z = texture2D(tDepth, uv).x; if (z >= 0.99999) { gl_FragColor = vec4(1.0, 1.0, 4000.0, 1.0); return; }
  vec3 p = vpos(uv);
  vec3 r = vpos(uv+vec2(px.x,0.0))-p, l = p-vpos(uv-vec2(px.x,0.0)), t = vpos(uv+vec2(0.0,px.y))-p, b = p-vpos(uv-vec2(0.0,px.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
  float d = -p.z; vec3 V = normalize(-p);
  float tag = texture2D(tSrc, uv).a; bool body = tag < 0.0;
  // the reach grows with distance, so that far scenery keeps its weight; faces want a finer one
  float rad = uA.x*clamp(0.3 + d*0.1, 0.35, 3.0);
  if (body) rad = min(rad, 0.12 + d*0.04);
  vec2 sr = vec2(uProj[0][0], uProj[1][1])*0.5*rad/d; sr *= min(1.0, 0.18/sr.y);
  float rw = rad*3.5; vec2 sw = vec2(uProj[0][0], uProj[1][1])*0.5*rw/d; sw *= min(1.0, 0.4/sw.y); float wide = 0.0;
  float j = ign(gl_FragCoord.xy), j2 = ign(gl_FragCoord.yx + 17.0), vis = 0.0;
  for (int s = 0; s < SLICES; s++) {
    float phi = (float(s) + j)/float(SLICES)*PI; vec2 dir = vec2(cos(phi), sin(phi));
    vec3 dv = vec3(dir, 0.0), ortho = dv - dot(dv, V)*V, axis = normalize(cross(ortho, V));
    vec3 pn = n - axis*dot(n, axis); float pl = length(pn);
    float sn = sign(dot(ortho, pn)), cn = clamp(dot(pn, V)/max(pl, 1e-4), 0.0, 1.0), na = sn*acos(cn);
    vec2 lo = vec2(cos(na + PI*0.5), cos(na - PI*0.5)), hc = lo;
    for (int k = 0; k < STEPS; k++) {
      float f = (float(k) + j2)/float(STEPS); f = f*f;
      vec2 o = dir*(f*sr + px*1.5);
      for (int e = 0; e < 2; e++) {
        vec2 q = uv + (e == 0 ? o : -o);
        vec3 v = vpos(q) - p; float l2 = dot(v, v), il = inversesqrt(max(l2, 1e-8));
        float fall = clamp(1.0 - (l2*il - rad*0.4)/(rad*0.6), 0.0, 1.0), c = dot(v, V)*il;
        if (e == 0) { c = mix(lo.x, c, fall); hc.x = c > hc.x ? c : mix(hc.x, c, uA.z*0.1); }
        else { c = mix(lo.y, c, fall); hc.y = c > hc.y ? c : mix(hc.y, c, uA.z*0.1); }
      }
    }
    float h1 = -acos(clamp(hc.y, -1.0, 1.0)), h2 = acos(clamp(hc.x, -1.0, 1.0));
    h1 = na + max(h1 - na, -PI*0.5); h2 = na + min(h2 - na, PI*0.5);
    vis += pl*arc(h1, h2, na, cn);
    // a second, broader reach for the shade of whole walls, trees and boulders
    if (!body) {
      vec2 hw = lo;
      for (int k = 0; k < 3; k++) {
        float f = 0.25 + 0.75*(float(k) + j2)/3.0; vec2 o = dir*f*sw;
        for (int e = 0; e < 2; e++) {
          vec3 v = vpos(uv + (e == 0 ? o : -o)) - p; float l2 = dot(v, v), il = inversesqrt(max(l2, 1e-8));
          float fall = clamp(1.0 - (l2*il - rw*0.4)/(rw*0.6), 0.0, 1.0), c = dot(v, V)*il;
          if (e == 0) hw.x = max(hw.x, mix(lo.x, c, fall)); else hw.y = max(hw.y, mix(lo.y, c, fall));
        }
      }
      float w1 = na + max(-acos(clamp(hw.y, -1.0, 1.0)) - na, -PI*0.5), w2 = na + min(acos(clamp(hw.x, -1.0, 1.0)) - na, PI*0.5);
      wide += pl*arc(w1, w2, na, cn);
    }
  }
  vis = clamp(vis/float(SLICES), 0.0, 1.0);
  vis = pow(vis, body ? uA.y*0.65 : uA.y);
  if (!body) vis *= mix(1.0, clamp(wide/float(SLICES)*1.08, 0.0, 1.0), uA.w);
  vis = mix(vis, 1.0, smoothstep(70.0, 140.0, d));

  // bodies shade the ground and walls about them, and throw a soft shadow away from the light
  if (!body && uBodies > 0.0 && d < 45.0) {
    vec3 w = (uCamW*vec4(p, 1.0)).xyz, wn = mat3(uCamW)*n; float occ = 1.0, sh = 1.0;
    for (int i = 0; i < ${BODIES}; i++) {
      if (float(i) >= uBodies) break;
      vec3 o = w - uBody[i].xyz; float R = uBody[i].w; if (dot(o, o) > R*R) continue;
      vec4 Lb = uBodyL[i]; float face = clamp(dot(wn, Lb.xyz)*3.0, 0.0, 1.0)*Lb.w;
      for (int c = 0; c < ${PER}; c++) {
        vec4 A = uCapA[i*${PER} + c]; vec3 B = uCapB[i*${PER} + c];
        occ *= 1.0 - capOcc(w, wn, A.xyz, B, A.w);
        if (face > 0.0) sh = min(sh, mix(1.0, capShadow(w, Lb.xyz, A.xyz, B, A.w), face));
      }
    }
    float fade = 1.0 - smoothstep(30.0, 45.0, d);
    vis *= mix(1.0, max(occ, 0.3), uBodyK2.x*fade)*mix(1.0, sh, uBodyK2.y*fade);
  }

  float cs = 1.0;
  #if CONTACT > 0
  if (d < 40.0 && dot(n, uL) > 0.0 && (abs(tag) > 0.12)) {
    float len = body ? 0.06 + d*0.012 : 0.3 + d*0.025; vec3 o = p + n*(body ? 0.004 + d*0.001 : 0.012 + d*0.0015);
    for (int i = 0; i < CONTACT; i++) { float f = (float(i) + j)/float(CONTACT); f = f*(0.4 + 0.6*f); vec3 q = o + uL*(len*f + 0.004);
      vec2 w = toUv(q); if (w.x < 0.0 || w.y < 0.0 || w.x > 1.0 || w.y > 1.0) break;
      float dz = vpos(w).z - q.z; if (dz > (body ? 0.003 : 0.008) + d*0.001 && dz < (body ? 0.08 : 0.25) + d*0.02) { cs = smoothstep(0.6, 1.0, f); break; } }
    cs = mix(cs, 1.0, smoothstep(25.0, 40.0, d));
  }
  #endif
  gl_FragColor = vec4(vis, cs, d, 1.0);
}`;

// edge-stopping blur along one axis
const BLUR = `uniform sampler2D tSrc; uniform vec2 uDir;
void main(){ vec4 c = texture2D(tSrc, vUv); vec2 s = c.rg; float w = 1.0;
  for (int i = 1; i <= 3; i++) for (int e = -1; e <= 1; e += 2) {
    vec4 q = texture2D(tSrc, vUv + uDir*float(i*e));
    float k = exp(-float(i*i)*0.18)*exp(-abs(q.b - c.b)/max(c.b*0.03, 0.01));
    s += q.rg*k; w += k; }
  gl_FragColor = vec4(s/w, c.b, 1.0); }`;

// fold into last frame's result
const ACCUM = `${COMMON}
uniform sampler2D tSrc, tHist; uniform mat4 uInvVP, uPrevVP; uniform float uKeep;
void main(){ vec4 c = texture2D(tSrc, vUv);
  if (uKeep <= 0.0 || c.b > 3000.0) { gl_FragColor = c; return; }
  float z = texture2D(tDepth, vUv).x; vec4 w = uInvVP*vec4(vUv*2.0 - 1.0, z*2.0 - 1.0, 1.0); vec4 pc = uPrevVP*vec4(w.xyz/w.w, 1.0);
  vec2 uv = pc.xy/pc.w*0.5 + 0.5;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) { gl_FragColor = c; return; }
  vec4 h = texture2D(tHist, uv);
  float k = uKeep*(1.0 - smoothstep(0.03, 0.08, abs(h.b - pc.w)/max(pc.w, 0.1)));
  vec2 px = 2.0/uRes; vec2 lo = c.rg, hi = c.rg;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0)*px*1.5; vec2 q = texture2D(tSrc, vUv + o).rg; lo = min(lo, q); hi = max(hi, q); }
  gl_FragColor = vec4(clamp(mix(c.rg, clamp(h.rg, lo - 0.04, hi + 0.04), k), 0.0, 1.0), c.b, 1.0); }`;

/** Lays occlusion and contact shadow over a pixel. `tag` is what the surface wrote in alpha. */
export const OCCLUDE = `
uniform vec2 uOcc;
vec3 occlude(vec3 c, vec2 ao, float tag, float contact){
  float l = dot(c, vec3(0.299, 0.587, 0.114)), keep = 1.0 - smoothstep(1.5, 4.0, l), t = abs(tag);
  float sun = t > 0.95 ? -1.0 : clamp((t - 0.1)/0.8, 0.0, 1.0);
  float v = mix(1.0, ao.r, keep);
  // light bouncing inside a crease keeps some of the surface's colour
  vec3 alb = clamp(c/max(max(c.r, max(c.g, c.b)), 1e-4)*0.5, 0.0, 1.0);
  vec3 A = 2.0404*alb - 0.3324, B = -4.7951*alb + 0.6417, C = 2.7552*alb + 0.6903;
  vec3 amb = max(vec3(v), ((v*A + B)*v + C)*v);
  if (sun < 0.0) return c*mix(vec3(1.0), amb, 0.85)*mix(1.0, ao.g, contact*0.6*keep);
  vec3 lit = mix(vec3(1.0), amb, uOcc.x)*(1.0 - (1.0 - ao.g)*uOcc.y*contact);
  return c*mix(amb, lit, sun);
}`;

const va = new THREE.Vector3(), vb = new THREE.Vector3(), fr = new THREE.Frustum(), sph = new THREE.Sphere(), m4 = new THREE.Matrix4();
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** The direction most of the light at a point comes from, and how one-sided it is (0..1). */
export function dominant(g, x, y, z, out = [0, 1, 0, 0]) {
  let dx = 0, dy = 0, dz = 0, all = 0;
  const P = g.world?.probes;
  if (P) {
    const at = (a, b, c) => lum(P.at(x, y, z, a, b, c));
    const m = at(0, 0, 0); dx = (at(1, 0, 0) - m); dy = (at(0, 1, 0) - m); dz = (at(0, 0, 1) - m); all = m;
  } else { dy = 0.5; all = 1; }
  for (let i = 0; i < g.q.lights; i++) {
    const L = g.lights[i]; if (L.intensity <= 0) continue;
    const ox = L.position.x - x, oy = L.position.y - y, oz = L.position.z - z, d = Math.hypot(ox, oy, oz) || 1; if (d > L.distance) continue;
    const e = (L.intensity / Math.max(d, 0.5) ** 1.6) * (1 - (d / L.distance) ** 4) ** 2 * 0.5;
    dx += (ox / d) * e; dy += (oy / d) * e; dz += (oz / d) * e; all += e;
  }
  // light from below throws no shadow on the floor
  dy = Math.max(dy, 0);
  const l = Math.hypot(dx, dy, dz), k = all > 1e-5 ? Math.min(1, l / all) : 0;
  if (l < 1e-6) { out[0] = 0; out[1] = 1; out[2] = 0; out[3] = 0; return out; }
  dx /= l; dy /= l; dz /= l;
  // keep shadows from stretching without end
  const h = Math.hypot(dx, dz); if (dy < 0.45 && h > 1e-4) { const s = Math.sqrt(1 - 0.45 * 0.45) / h; dx *= s; dz *= s; dy = 0.45; }
  out[0] = dx; out[1] = dy; out[2] = dz; out[3] = Math.min(1, k * 1.6);
  return out;
}

export class Occlusion {
  constructor(g) {
    this.g = g; this.i = 0; this.fresh = true; this.prev = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.list = []; this.dom = [0, 1, 0, 0];
    const C = () => ({ tDepth: U(null), uProjInv: U(new THREE.Matrix4()), uProj: U(new THREE.Matrix4()), uRes: U(new THREE.Vector2()), uPhase: U(0) });
    const many = (n, T) => U(Array.from({ length: n }, () => new T()));
    this.mAO = mk(GTAO, { ...C(), uL: U(new THREE.Vector3()), uA: U(new THREE.Vector4()), tSrc: U(null), uCamW: U(new THREE.Matrix4()),
      uCapA: many(PER * BODIES, THREE.Vector4), uCapB: many(PER * BODIES, THREE.Vector3), uBody: many(BODIES, THREE.Vector4), uBodyL: many(BODIES, THREE.Vector4), uBodies: U(0), uBodyK2: U(new THREE.Vector2()) });
    this.mBlur = mk(BLUR, { tSrc: U(null), uDir: U(new THREE.Vector2()) });
    this.mAcc = mk(ACCUM, { ...C(), tSrc: U(null), tHist: U(null), uInvVP: U(new THREE.Matrix4()), uPrevVP: U(this.prev), uKeep: U(0) });
  }
  dispose() { for (const t of this.rts || []) t.dispose(); this.rts = null; }

  /** Fits capsules to the nearest figures in view. */
  bodies(most) {
    const g = this.g, u = this.mAO.uniforms, root = g.hideForCapture?.[0], L = this.list; L.length = 0;
    if (root?.visible) {
      fr.setFromProjectionMatrix(m4.multiplyMatrices(g.cam.projectionMatrix, g.cam.matrixWorldInverse));
      for (const o of root.children) {
        const b = o.userData.body; if (!b?.fig || b.small || !o.visible || !b.fig.root.visible || b.fig.u.uFade.value < 0.5) continue;
        if (b.blob) { b.blob.visible = false; for (const s of b.soles || []) s.o.visible = false; }
        const d = o.position.distanceTo(g.cam.position); if (d > 45) continue;
        sph.center.setFromMatrixPosition(b.fig.bones[0].matrixWorld); sph.radius = 3.5;
        if (fr.intersectsSphere(sph)) L.push({ b, d });
      }
    }
    L.sort((a, b) => a.d - b.d); const n = Math.min(most, BODIES, L.length);
    for (let i = 0; i < n; i++) {
      const f = L[i].b.fig, k = f.height / 1.8, wide = f.look.bulk || 1, skirt = (f.skirted ??= f.look.parts.some(p => /gown|robe|skirt|dress|havah/.test(Array.isArray(p) ? p[0] : p)));
      LIMBS.forEach(([a, b, r], c) => {
        va.setFromMatrixPosition(f.bones[a].matrixWorld); vb.setFromMatrixPosition(f.bones[b].matrixWorld);
        if (c === 1) { va.y += 0.06 * k; vb.y += 0.1 * k; }
        if (c >= 6) { va.y -= 0.03 * k; vb.y -= 0.01 * k; }
        const rr = r * k * (c === 1 ? 1 : wide) * (skirt && c >= 2 && c < 6 ? 1.3 : 1);
        u.uCapA.value[i * PER + c].set(va.x, va.y, va.z, rr); u.uCapB.value[i * PER + c].copy(vb);
      });
      va.setFromMatrixPosition(f.bones[0].matrixWorld);
      u.uBody.value[i].set(va.x, va.y, va.z, 4.5 * k);
      const D = dominant(g, va.x, va.y + 0.4 * k, va.z, this.dom);
      u.uBodyL.value[i].set(D[0], D[1], D[2], D[3]);
    }
    u.uBodies.value = n; u.uBodyK2.value.set(AO.body, AO.cast);
    return n;
  }

  run(L, phase, temporal, cut) {
    const g = this.g, q = g.q, W = Math.max(1, g.W >> 1), H = Math.max(1, g.H >> 1);
    if (!this.rts) {
      this.rts = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false }));
      const n = q.ao; this.mAO.defines = { SLICES: n >= 16 ? 3 : 2, STEPS: n >= 12 ? 6 : 4, CONTACT: q.contact }; this.mAO.needsUpdate = true; this.fresh = true;
    }
    const set = u => { u.tDepth.value = g.rt.depthTexture; u.uProjInv.value.copy(g.cam.projectionMatrixInverse); u.uProj.value.copy(g.cam.projectionMatrix); u.uRes.value.set(g.W, g.H); u.uPhase.value = phase; return u; };
    const u = set(this.mAO.uniforms); u.uL.value.copy(L).transformDirection(g.cam.matrixWorldInverse); u.uA.value.set(AO.radius, AO.power, AO.thick, AO.wide);
    u.tSrc.value = g.rt.texture; u.uCamW.value.copy(g.cam.matrixWorld);
    this.bodies(q.ao >= 12 ? BODIES : 3);
    const [a, b] = this.rts; g.pass(this.mAO, a);
    const B = this.mBlur.uniforms; B.tSrc.value = a.texture; B.uDir.value.set(1 / W, 0); g.pass(this.mBlur, b); B.tSrc.value = b.texture; B.uDir.value.set(0, 1 / H); g.pass(this.mBlur, a);
    if (!temporal) return a.texture;
    const A = set(this.mAcc.uniforms), from = this.rts[2 + this.i], to = this.rts[2 + (this.i ^= 1)];
    this.vp.multiplyMatrices(g.cam.projectionMatrix, g.cam.matrixWorldInverse); A.uInvVP.value.copy(this.vp).invert();
    A.tSrc.value = a.texture; A.tHist.value = from.texture; A.uKeep.value = cut || this.fresh ? 0 : 0.85; this.fresh = false;
    g.pass(this.mAcc, to); this.prev.copy(this.vp);
    return to.texture;
  }
}
