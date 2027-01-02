// Trees, grass, buildings and props for one battlefield.
import * as THREE from './three.js';
import { std, FRAME, surfCode, pomCode, pomTier, glf } from './shade.js';
import { tex, cfg } from './assets.js';
import { hullMaterial, layer } from './models.js';
import { rng, clamp } from '../../core/util.js';

// ---------- geometry builder
class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.r = []; }
  v(p, n, u, v, c, r = 0) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(u, v); this.c.push(c[0], c[1], c[2]); this.r.push(r); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('rad', new THREE.Float32BufferAttribute(this.r, 1));
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const cellUV = (cell, u, v) => [((cell % 4) + 0.01 + u * 0.98) / 4, (Math.floor(cell / 4) + 0.01 + (1 - v) * 0.98) / 2];

function limb(g, pts, r0, r1, sides, col) {
  // tapered tube
  const base = g.p.length / 3; let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const t = i / (pts.length - 1), d = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
    const a = Math.abs(d.y) < 0.9 ? V(0, 1, 0).cross(d).normalize() : V(1, 0, 0).cross(d).normalize(), b = d.clone().cross(a);
    if (i) len += pts[i].distanceTo(pts[i - 1]);
    const r = r0 + (r1 - r0) * t;
    for (let s = 0; s <= sides; s++) {
      const an = s / sides * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an)), p = pts[i].clone().addScaledVector(n, r);
      const k = 0.55 + 0.45 * t;
      g.v([p.x, p.y, p.z], [n.x, n.y, n.z], s / sides * Math.max(1, Math.round(r0 * 6.28 / 2.2)) * 2.2, len, [col[0] * k, col[1] * k, col[2] * k], r);
      if (i && s < sides) { const q = base + (i - 1) * (sides + 1) + s; g.quad(q, q + 1, q + sides + 2, q + sides + 1); }
    }
  }
}
// A leaf card. `ctr` is the crown centre used to bend normals outward.
function card(g, c, right, up, w, h, cell, ctr, shade, anchor = 0.5, tint = [1, 1, 1]) {
  const ids = [];
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const p = c.clone().addScaledVector(right, (u - 0.5) * w).addScaledVector(up, (v - anchor) * h);
    const n = p.clone().sub(ctr); n.y = n.y * 0.8 + 0.6; n.normalize();
    const k = shade * (anchor === 0 ? 1.1 - 0.35 * v : 0.75 + 0.35 * v);
    const [s, t] = cellUV(cell, u, v);
    ids.push(g.v([p.x, p.y, p.z], [n.x, n.y, n.z], s, t, [k * tint[0], k * tint[1], k * tint[2]]));
  }
  g.quad(...ids);
}
function frond(g, o, dir, L, w, droop, cell, shade) {
  const side = V(0, 1, 0).cross(dir).normalize(); let prev = null; const N = 5;
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = o.clone().addScaledVector(dir, L * t); p.y -= droop * t * t * L;
    const n = V(dir.x * 0.3, 1, dir.z * 0.3).normalize(), k = shade * (0.6 + 0.5 * t), row = [];
    for (const u of [0, 0.5, 1]) { const q = p.clone().addScaledVector(side, (u - 0.5) * w); if (u !== 0.5) q.y -= w * 0.18; const [s, tt] = cellUV(cell, u, t); row.push(g.v([q.x, q.y, q.z], [n.x, n.y, n.z], s, tt, [k, k, k])); }
    if (prev) { g.quad(prev[0], prev[1], row[1], row[0]); g.quad(prev[1], prev[2], row[2], row[1]); }
    prev = row;
  }
}

function treeGeo(kind, seed, lod) {
  const r = rng(seed), bark = new Geo(), leaf = new Geo(), B = [0.9, 0.85, 0.8];
  const rnd = () => V(r() - 0.5, r() - 0.5, r() - 0.5);
  const crown = (ctr, R, n, size, cell, flat = 0.75, tint) => {
    for (let i = 0; i < n; i++) {
      const d = V(r() - 0.5, r() - 0.35, r() - 0.5).normalize(), p = ctr.clone().add(V(d.x * R, d.y * R * flat, d.z * R).multiplyScalar(0.45 + r() * 0.55));
      const f = d.clone().add(rnd().multiplyScalar(1.3)).normalize(), right = V(0, 1, 0).cross(f).normalize(); if (right.lengthSq() < 0.1) right.set(1, 0, 0);
      const up = f.clone().cross(right).normalize(), s = size * (0.75 + r() * 0.5);
      card(leaf, p, right, up, s, s, cell, ctr, 0.55 + 0.5 * clamp((p.y - ctr.y) / R * 0.5 + 0.6, 0, 1), 0.5, tint);
    }
  };
  const k = lod ? 0.4 : 1, ks = lod ? 1.45 : 1;
  if (kind === 'oak' || kind === 'swamp') {
    const H = kind === 'oak' ? 14 : 12, top = V(r.range(-0.6, 0.6), H * 0.38, r.range(-0.6, 0.6));
    limb(bark, [V(0, -1, 0), V(0, 0.6, 0), V(0.1, H * 0.15, 0), V(0, H * 0.25, 0), top, top.clone().add(V(0.5, H * 0.25, 0))], kind === 'swamp' ? 0.9 : 0.6, 0.18, lod ? 4 : 10, B);
    if (kind === 'oak' && !lod) for (let i = 0; i < 5; i++) { const a = i * 1.26 + r(); limb(bark, [V(0, 0.9, 0), V(Math.cos(a) * 0.7, 0.2, Math.sin(a) * 0.7), V(Math.cos(a) * 1.5, -0.5, Math.sin(a) * 1.5)], 0.28, 0.1, 5, B); }
    const nb = 5;
    for (let i = 0; i < nb; i++) {
      const a = i / nb * 6.283 + r(), e = V(Math.cos(a) * 3.8, H * r.range(0.55, 0.8), Math.sin(a) * 3.8);
      if (!lod) { const mid = top.clone().lerp(e, 0.5).add(V(0, 0.6, 0)); limb(bark, [top.clone().add(V(0, -1, 0)), mid, e], 0.25, 0.06, 5, B); limb(bark, [mid, e.clone().add(V(r.range(-2, 2), 1.5, r.range(-2, 2)))], 0.12, 0.03, 4, B); }
      crown(e, 3.4, Math.round(10 * k), 5.4 * ks, 0, 0.85, kind === 'swamp' ? [0.85, 0.9, 0.7] : [1, 1, 1]);
    }
    crown(V(0, H * 0.8, 0), 3.6, Math.round(12 * k), 5.8 * ks, 0);
    if (kind === 'swamp' && !lod) for (let i = 0; i < 5; i++) { const a = i * 1.26; limb(bark, [V(0, 2, 0), V(Math.cos(a) * 1.8, -1, Math.sin(a) * 1.8)], 0.3, 0.15, 4, B); }
  } else if (kind === 'jungle') {
    const H = seed % 2 ? 26 : 19, lean = V(r.range(-2, 2), 0, r.range(-2, 2)), top = V(lean.x, H * 0.75, lean.z);
    limb(bark, [V(0, -1, 0), V(lean.x * 0.3, H * 0.4, lean.z * 0.3), top], 1.0, 0.4, lod ? 5 : 8, [1.1, 1.05, 1.0]);
    if (!lod) for (let i = 0; i < 5; i++) { const a = i * 1.26 + r(); limb(bark, [V(0, 3.5, 0), V(Math.cos(a) * 2.6, -0.8, Math.sin(a) * 2.6)], 0.45, 0.2, 4, B); }
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 6.283 + r() * 0.5, e = top.clone().add(V(Math.cos(a) * 6, r.range(0, 4), Math.sin(a) * 6));
      if (!lod) limb(bark, [top.clone().add(V(0, -3, 0)), e], 0.4, 0.12, 4, B);
      crown(e, 5.5, Math.round(10 * k), 9 * ks, i % 3 ? 0 : 2, 0.6, [0.85, 1.05, 0.8]);
    }
    crown(top.clone().add(V(0, 4, 0)), 6, Math.round(12 * k), 10 * ks, 0, 0.6, [0.85, 1.05, 0.8]);
    crown(V(lean.x * 0.4 + 2, H * 0.42, lean.z * 0.4), 4, Math.round(8 * k), 6 * ks, 2, 0.7);
    if (!lod) for (let i = 0; i < 6; i++) { const a = i * 1.05; frond(leaf, V(0, 0.2, 0), V(Math.cos(a) * 0.75, 0.7, Math.sin(a) * 0.75), 6, 3.4, 0.6, i % 2 ? 3 : 7, 0.9); }
  } else if (kind === 'pine' || kind === 'snowpine') {
    const H = 19; limb(bark, [V(0, -1, 0), V(0, 4, 0), V(0, H, 0)], 0.5, 0.05, lod ? 4 : 9, B);
    if (!lod) for (let i = 0; i < 6; i++) { const a = r() * 6.28, y = r.range(1.5, 3.5); limb(bark, [V(0, y, 0), V(Math.cos(a) * 1.3, y - 0.3, Math.sin(a) * 1.3)], 0.07, 0.02, 3, B); }
    const tiers = lod ? 7 : 13, ctr = V(0, H * 0.45, 0);
    for (let t = 0; t < tiers; t++) {
      const f = t / tiers, y = 3 + f * (H - 3.5), L = (1 - f) * 5 + 1.2, n = lod ? 5 : 7;
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.283 + t * 1.7 + r() * 0.5, d = V(Math.cos(a), 0, Math.sin(a));
        const up = d.clone().multiplyScalar(1).add(V(0, -0.35 + f * 0.4, 0)).normalize(), right = V(-d.z, (r() - 0.5) * 0.9, d.x).normalize();
        const o = V(0, y + r() * 0.6, 0), len = L * (0.85 + r() * 0.3) * (lod ? 1.1 : 1.15);
        // bough texture hangs downward, so flip by pointing `up` inward
        const tip = o.clone().addScaledVector(up, len), tint = kind === 'snowpine' ? [1.5, 1.6, 1.9] : [1, 1, 1];
        card(leaf, tip, right, up.clone().negate(), len * (lod ? 1.4 : 1.15), len, 1, V(ctr.x, y - 1.5, ctr.z), 0.6 + f * 0.45, 0, tint);
      }
    }
  } else if (kind === 'palm') {
    const H = 12, lean = r.range(1.5, 3.5), pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(V(lean * t * t, H * t - 0.5, 0)); }
    limb(bark, pts, 0.38, 0.24, lod ? 4 : 7, [1.3, 1.2, 1.05]);
    const top = pts[6], n = lod ? 7 : 11;
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 * (lod ? 1 : 1) + r() * 0.4, e = r.range(0.1, 0.9); frond(leaf, top, V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), r.range(5, 6.5), 2.6, 0.55, 3, 1); }
  } else if (kind === 'bush') {
    crown(V(0, 1.0, 0), 1.5, lod ? 4 : 8, 2.8 * ks, 6, 0.7);
  } else if (kind === 'fern') {
    for (let i = 0; i < (lod ? 4 : 7); i++) { const a = i * 0.9 + r(); frond(leaf, V(0, 0, 0), V(Math.cos(a) * 0.7, 0.75, Math.sin(a) * 0.7), 3.2, 1.8, 0.6, i % 2 ? 7 : 3, 1); }
  }
  return { bark: bark.i.length ? bark.build() : null, leaf: leaf.build() };
}

function leafMat(map, nmap, snow) {
  return std({ map, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85 }, {
    key: 'leaf' + (snow ? 's' : ''), rim: 0.35, uniforms: { tLN: { value: nmap } }, fhead: 'uniform sampler2D tLN;' + FRAME,
    vbegin: `{ vec3 ip=vec3(0.);
      #ifdef USE_INSTANCING
      ip=instanceMatrix[3].xyz;
      #endif
      float sw=max(position.y,0.)*.012*uWind; float ph=uTime*1.3+ip.x*.05+ip.z*.07;
      transformed.x+=sin(ph)*sw+sin(uTime*4.+position.x*2.+position.z)*.03*uWind; transformed.z+=cos(ph*.8)*sw*.7; }`,
    fcolor: 'diffuseColor.a=min(1.,diffuseColor.a*(1.+min(length(vW-cameraPosition)/260.,1.3))); vec3 lnm=texture2D(tLN,vMapUv).rgb;' + (snow ? 'diffuseColor.rgb=mix(diffuseColor.rgb*.6,vec3(.75,.8,.88),smoothstep(.3,.8,normalize(vWN).y+texture2D(tNoise,vW.xz*.2).b*.4-.2)*.8); gSSS=vec4(.6,.7,.9,.4);' : 'gSSS=vec4(diffuseColor.rgb*vec3(1.5,1.7,.6),1.);'),
    frough: 'roughnessFactor=lnm.b*(1.-uWet*.4);',
    fnormal: cfg.lean ? 'normal=normalize(vNormal);' : '{ normal=normalize(vNormal); vec3 T,B; uvFrame(-vViewPosition,normal,vMapUv,T,B); vec2 d=lnm.xy*2.-1.; normal=bumpN(T,B,normal,vec2(d.x,-d.y)*.7); }',
  });
}

// Bark with curved-silhouette relief mapping around each limb.
function barkMat(detail) {
  const tier = pomTier(), pom = detail && cfg.pom > 1;
  return std({ vertexColors: true, roughness: 0.9 }, {
    key: 'bark' + (pom ? cfg.pom : 0), rim: 0.2,
    vhead: 'attribute float rad; varying vec2 vU; varying float vRad;', vbegin: 'vU=uv; vRad=rad*length(instanceMatrix[0].xyz);',
    fhead: `varying vec2 vU; varying float vRad; ${FRAME} ${surfCode()} ${pom ? pomCode('sA(uv).a', 'pom', 0.75) : ''}`,
    fcolor: `sL=${glf(layer('bark'))}; sK=1./2.2; sDx=dFdx(vU)*sK; sDy=dFdy(vU)*sK;
      vec3 vp=-vViewPosition, vn=normalize(vNormal), T,B; uvFrame(vp,vn,vU,T,B); vec2 p=vU;
      ${pom ? `float dist=length(vp); float depth=min(.09,vRad*.22)*(1.-smoothstep(${glf(tier.range * 0.3)},${glf(tier.range * 0.5)},dist));
      if(depth>.01){ vec3 V=-vp/dist; vec3 vt=vec3(dot(V,T),dot(V,B),dot(V,vn));
        vec2 sh=pomShift(vt,depth); float along=abs(sh.x)/max(length(sh),1e-4);
        vec4 hit=pomMarch(p,sh,vt.z,.5/max(vRad,.1)*depth*along*along);
        if(hit.w<.5) discard; p=hit.xy;
        vec3 L=(viewMatrix*vec4(uSunDir,0.)).xyz; gSun=pomShadow(hit.xyz,vec3(dot(L,T),dot(L,B),dot(L,vn)),depth); }` : ''}
      vec4 sa=sA(p), sn=sN(p);
      diffuseColor.rgb*=vec3(.124,.08,.05)*sAlb(sa);
      float grow=uMoss.a*smoothstep(.5,.8,texture2D(tNoise,vW.xz*.3+vW.y*.2).r+(1.-sa.a)*.3)*.6;
      diffuseColor.rgb=mix(diffuseColor.rgb,uMoss.rgb*.8,grow); gAO=.6+.4*sa.a;`,
    frough: 'roughnessFactor=sn.z;',
    fnormal: 'normal=bumpN(T,B,normal,(sn.xy*2.-1.)*1.3);',
  });
}

// ---------- instancing helper
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
function inst(geo, mat, list, shadow = true) {
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((o, i) => { _e.set(o.rx || 0, o.yaw || 0, o.rz || 0, 'YXZ'); _m.compose(_p.set(o.x, o.y, o.z), _q.setFromEuler(_e), _s.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1)); im.setMatrixAt(i, _m); if (o.col) im.setColorAt(i, o.col); o.im = im; o.ii = i; });
  im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere();
  return im;
}

// ---------- city blocks with relief-mapped facades
function cityGeo(list, r, detail) {
  const g = new Geo(), info = [], ext = [];
  // info: style, seed, top, half width.  ext: bottom, half depth
  const box = (cx, y0, cz, hw, h, hd, col, style, seed, top = true) => {
    const F = [[[1, 0, 0], [0, 0, -1], hd, hw], [[-1, 0, 0], [0, 0, 1], hd, hw], [[0, 0, 1], [1, 0, 0], hw, hd], [[0, 0, -1], [-1, 0, 0], hw, hd]];
    for (const [n, t, w, d] of F) {
      const c = (a, y) => [cx + n[0] * d + t[0] * a, y, cz + n[2] * d + t[2] * a];
      const ids = [[-w, y0], [w, y0], [w, y0 + h], [-w, y0 + h]].map(([a, y]) => { info.push(style, seed, y0 + h, w); ext.push(y0, Math.min(hw, hd)); return g.v(c(a, y), n, a + w, y, col); });
      g.quad(...ids);
    }
    if (!top) return;
    const y = y0 + h, ids = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]].map(([a, b]) => { info.push(-1, seed, y, hw); ext.push(y0, hd); return g.v([cx + a, y, cz + b], [0, 1, 0], a, b, col); });
    g.quad(...ids);
  };
  const PAL = [[0.36, 0.34, 0.31], [0.42, 0.38, 0.32], [0.28, 0.3, 0.33], [0.36, 0.24, 0.19], [0.46, 0.45, 0.42], [0.3, 0.25, 0.22]];
  const dim = (c, k) => c.map(v => v * k);
  // parapets, plant rooms, vents and masts break up the roofline
  const roofKit = (x, y, z, hw, hd, col, seed) => {
    const pc = dim(col, 0.85);
    box(x, y, z - hd + 0.25, hw, 1.1, 0.25, pc, 4, seed); box(x, y, z + hd - 0.25, hw, 1.1, 0.25, pc, 4, seed);
    box(x - hw + 0.25, y, z, 0.25, 1.1, hd - 0.5, pc, 4, seed); box(x + hw - 0.25, y, z, 0.25, 1.1, hd - 0.5, pc, 4, seed);
    const n = detail ? 6 : 3;
    for (let i = 0; i < n; i++) {
      const px = x + r.range(-0.65, 0.65) * hw, pz = z + r.range(-0.65, 0.65) * hd, k = r();
      if (k < 0.45) { const a = r.range(1, 2.6), h = r.range(1.2, 2.6); box(px, y, pz, a, h, a * 0.7, [0.32, 0.33, 0.34], 6, seed); if (detail) box(px, y + h, pz, a * 0.5, 0.4, a * 0.4, [0.15, 0.15, 0.16], 4, seed); }
      else if (k < 0.65) { box(px, y, pz, 0.3, 2, 0.3, [0.2, 0.2, 0.2], 4, seed); box(px, y + 2, pz, 1.8, 3.2, 1.8, [0.3, 0.24, 0.2], 6, seed); box(px, y + 5.2, pz, 1.2, 0.6, 1.2, [0.2, 0.18, 0.16], 4, seed); }
      else if (k < 0.85) box(px, y, pz, r.range(2.5, 4), r.range(3, 4.5), r.range(2.5, 4), pc, 4, seed);
      else { box(px, y, pz, 0.12, r.range(6, 14), 0.12, [0.2, 0.2, 0.2], 4, seed); box(px, y + 5, pz, 1.2, 0.1, 0.1, [0.2, 0.2, 0.2], 4, seed); }
    }
    if (detail) box(x, y, z + r.range(-0.5, 0.5) * hd, hw * 0.6, 0.7, 0.4, [0.35, 0.36, 0.37], 6, seed);
  };
  for (const o of list) {
    const col = r.pick(PAL).map(v => v * r.range(0.8, 1.15)), seed = Math.round(r() * 400) / 4, y0 = o.y - 3, near = !o.far;
    if (o.kind === 'factory') {
      const c2 = r.pick([[0.36, 0.3, 0.26], [0.3, 0.33, 0.35], [0.4, 0.38, 0.33]]);
      box(o.x, y0, o.z, o.hw, o.h + 3, o.hd, c2, 3, seed);
      const n = Math.floor(o.hw / 7); for (let i = 0; i < n; i++) box(o.x - o.hw + (i + 0.5) * (o.hw * 2 / n), o.y + o.h, o.z, o.hw / n * 0.6, 3, o.hd * 0.9, dim(c2, 0.8), 6, seed);
      box(o.x + o.hw * 0.5, o.y + o.h, o.z + o.hd * 0.4, 4, 10, 4, [0.3, 0.3, 0.3], 4, seed);
      for (let i = 0; i < 3; i++) box(o.x - o.hw - 1.5, o.y + 4 + i * 2.2, o.z, 0.7, 1.2, o.hd, [0.35, 0.22, 0.15], 6, seed);
      if (detail) for (let z = -o.hd + 3; z < o.hd; z += 6) for (const s of [-1, 1]) box(o.x + s * (o.hw + 0.3), y0, o.z + z, 0.35, o.h + 3.5, 0.4, dim(c2, 0.7), 4, seed);
      continue;
    }
    const style = o.h > 38 ? (r() < 0.6 ? 1 : 2) : r.int(0, 2) === 2 ? 2 : r() < 0.5 ? 0 : 5;
    if (o.h > 38) {
      box(o.x, y0, o.z, o.hw, 13, o.hd, col, 0, seed);
      const a = r.range(0.7, 0.85); box(o.x, o.y + 10, o.z, o.hw * a, o.h * 0.65, o.hd * a, col, style, seed);
      box(o.x, o.y + 10 + o.h * 0.65, o.z, o.hw * a * 0.7, o.h * 0.35 - 10, o.hd * a * 0.7, col, style, seed + 1);
      box(o.x, o.y + o.h, o.z, 3, 5, 3, [0.25, 0.25, 0.26], 4, seed); box(o.x + 1, o.y + o.h + 5, o.z, 0.3, 14, 0.3, [0.2, 0.2, 0.2], 4, seed);
      if (near && detail) {
        box(o.x, o.y + 10, o.z, o.hw + 0.3, 0.7, o.hd + 0.3, dim(col, 0.8), 4, seed);
        box(o.x, o.y + 10 + o.h * 0.65 - 0.6, o.z, o.hw * a + 0.4, 1.2, o.hd * a + 0.4, dim(col, 0.8), 4, seed);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(o.x + sx * o.hw * a, o.y + 10, o.z + sz * o.hd * a, 0.7, o.h * 0.65 + 2, 0.7, dim(col, 0.9), 4, seed);
        box(o.x - 4, o.y + o.h, o.z + 3, 2, 2.5, 2.5, [0.3, 0.3, 0.32], 6, seed);
      }
    } else {
      box(o.x, y0, o.z, o.hw, o.h + 3, o.hd, col, style, seed);
      box(o.x, o.y + o.h - 0.8, o.z, o.hw + 0.4, 0.8, o.hd + 0.4, dim(col, 0.8), 4, seed);
      if (near) {
        roofKit(o.x, o.y + o.h, o.z, o.hw, o.hd, col, seed);
        if (detail) { // string courses and a shopfront canopy
          for (let y = 7.2; y < o.h - 3; y += style === 2 ? 10.8 : 7.2) box(o.x, o.y + y - ((o.y + y) % 3.6 + 3.6) % 3.6, o.z, o.hw + 0.18, 0.3, o.hd + 0.18, dim(col, 0.9), 4, seed, false);
          if (r() < 0.6) box(o.x, o.y + 3.6, o.z + o.hd + 0.9, o.hw * 0.7, 0.3, 0.9, dim(col, 0.6), 6, seed);
        }
      }
    }
  }
  const geo = g.build(); geo.setAttribute('info', new THREE.Float32BufferAttribute(info, 4)); geo.setAttribute('ext', new THREE.Float32BufferAttribute(ext, 2)); return geo;
}

function cityMat(lit, dmg) {
  const tier = pomTier(), pom = tier.steps > 0, L = n => glf(layer(n));
  return std({ vertexColors: true, roughness: 0.85 }, {
    key: 'city' + cfg.pom, rim: 0.15,
    uniforms: { uLit: { value: lit }, uDmg: { value: dmg } },
    vhead: 'attribute vec4 info; attribute vec2 ext; varying vec4 vI; varying vec2 vF; varying vec2 vE;', vbegin: 'vI=info; vF=uv; vE=ext;',
    fhead: `uniform float uLit,uDmg; varying vec4 vI; varying vec2 vF; varying vec2 vE; ${FRAME} ${surfCode()}
      vec2 fCs=vec2(1.); vec4 fRc=vec4(0.); vec2 fLedge=vec2(0.); float fPil=1.;
      ${pom && cfg.pom > 1 ? pomCode('sA(uv).a', 'pom', 0.5) : ''}
      bool inWin(vec2 p){ vec2 f=fract(p/fCs); return f.x>fRc.x&&f.x<fRc.z&&f.y>fRc.y&&f.y<fRc.w&&min(p.x,vI.w*2.-p.x)>1.&&p.y<vI.z-1.5; }
      // Distance along one axis to the next protruding band [0,w) of each period, or 0 inside one.
      float toBand(float x, float d, float per, float w){
        if(w<=0.) return 1e5;
        float f=mod(x,per); if(f<w) return 0.;
        if(abs(d)<1e-5) return 1e5;
        return d>0.?(per-f)/d:(w-f)/d;
      }
      // Exact intersection of a ray p+s*z with the facade relief. z runs inward in metres.
      // Returns (xy, z, kind): 0 ledge face, 1 wall, 2 glass, 3 x-facing reveal, 4 y-facing reveal.
      vec4 traceFacade(vec2 p, vec2 s, float zw, float zd){
        float tx=toBand(p.x,s.x,fCs.x*fPil,fLedge.x), ty=toBand(p.y,s.y,fCs.y,fLedge.y);
        float tl=min(tx,ty);
        if(tl<=0.) return vec4(p,0.,0.);
        if(tl<zw) return vec4(p+s*tl,tl,tx<ty?3.:4.);
        vec2 q=p+s*zw;
        if(!inWin(q)) return vec4(q,zw,1.);
        vec2 o=floor(q/fCs)*fCs, lo=o+fRc.xy*fCs, hi=o+fRc.zw*fCs;
        vec2 sd=s+vec2(1e-6);
        vec2 tb=(mix(lo,hi,step(0.,sd))-q)/sd;
        float t=min(min(tb.x,tb.y),zd-zw);
        return vec4(q+s*t,zw+t,t>=zd-zw?2.:tb.x<tb.y?3.:4.);
      }`,
    fcolor: `
      float st=floor(vI.x+.5), sd0=floor(vI.y*4.+.5)*.25;
      vec3 gn=normalize(vWN); vec3 toC=cameraPosition-vW; float dist=length(toC); vec3 V=toC/dist;
      vec3 fT,fB; if(st<-.5){ fT=vec3(1.,0.,0.); fB=vec3(0.,0.,1.); } else faceFrame(gn,fT,fB);
      vec2 p=vF; vec2 gdx=dFdx(vF), gdy=dFdy(vF);
      float fw=length(abs(gdx)+abs(gdy));
      float lodk=smoothstep(.6,2.5,fw);
      bool brick=st>4.5&&st<5.5, metal=(st>2.5&&st<3.5)||st>5.5;
      sL=st<-.5?${L('asphalt')}:brick?${L('brick')}:metal?${L('sheet')}:(st<.5&&fract(sd0*.37)<.4)?${L('plaster')}:${L('concrete')};
      sK=1./(brick?4.:metal?6.:8.); sDx=gdx*sK; sDy=gdy*sK; sOff=vec2(fract(sd0*.71));
      float nz=textureGrad(tNoise,vF*.02+vI.y,gdx*.02,gdy*.02).r; float nz2=textureGrad(tNoise,vec2(vF.x*.15,vF.y*.01)+vI.y,gdx*.1,gdy*.1).b;
      float rgh=.88, met=0.; vec3 emi=vec3(0.); float win=0.; vec2 bn=vec2(0.); vec3 c;
      bool faced=st>-.5&&(st<3.5||brick);
      float side=0., fk=1.;
      vec3 vt=vec3(dot(V,fT),dot(V,fB),dot(V,gn));
      vec3 lt=vec3(dot(uSunDir,fT),dot(uSunDir,fB),dot(uSunDir,gn));
      if(faced){
        fCs = st<.5?vec2(3.6,3.6): st<1.5?vec2(2.4,3.8): st<2.5?vec2(5.,3.6): st<3.5?vec2(6.,7.):vec2(3.,3.4);
        fRc = st<.5?vec4(.22,.3,.78,.82): st<1.5?vec4(.08,.14,.92,.94): st<2.5?vec4(.04,.35,.96,.8): st<3.5?vec4(.12,.62,.9,.85):vec4(.3,.25,.7,.85);
        fLedge = st<.5?vec2(0.,.3): st<1.5?vec2(.16,.4): st<2.5?vec2(.5,.4): st<3.5?vec2(.5,0.):vec2(0.,.22);
        fPil = st>1.5&&st<2.5?2.:1.;
        fk=inWin(p)?2.:1.;
        ${pom ? `float k=1.-smoothstep(${glf(tier.range * 1.2)},${glf(tier.range * 2.2)},dist);
        if(k>.02){
          float zw=(st>.5&&st<1.5?.35:.28)*k, zd=zw+(st>.5&&st<1.5?.3:.55)*k;
          vec2 s=pomShift(vt,1.);
          vec4 hit=traceFacade(p,s,zw,zd);
          if(pomClip(hit.xy,vec2(0.,-1e4),vec2(vI.w*2.,vI.z))) discard; // silhouette
          p=hit.xy; fk=hit.w;
          if(fk>2.5){ side=1.; bn=fk<3.5?vec2(-sign(s.x)*4.,0.):vec2(0.,-sign(s.y)*4.); p-=s*.01; }
          gAO=1.-.45*hit.z/zd;
          if(hit.z>.001&&lt.z>0.){ // shadow cast by ledges and reveals
            vec2 ls=lt.xy/max(lt.z,.08);
            float sh=1.;
            if(hit.z>zw+.001){ vec2 o=floor(p/fCs)*fCs, lo=o+fRc.xy*fCs, hi=o+fRc.zw*fCs; vec2 e=p+ls*(hit.z-zw);
              vec2 out2=max(lo-e,e-hi); sh=1.-smoothstep(-.03,.03,max(out2.x,out2.y)); }
            float back=min(hit.z,zw); vec2 b0=p+ls*(hit.z-back);
            float tl=min(toBand(b0.x,ls.x,fCs.x*fPil,fLedge.x),toBand(b0.y,ls.y,fCs.y,fLedge.y));
            if(tl<back-.01) sh=0.;
            gSun=mix(1.,.15+.85*sh,k);
          }
          ${cfg.pom > 1 ? `if(fk==1.&&(brick||metal)&&dist<${glf(tier.range * 0.5)}){ float d2=.06*(1.-smoothstep(${glf(tier.range * 0.3)},${glf(tier.range * 0.5)},dist)); vec4 h2=pomMarch(p,pomShift(vt,d2),vt.z,0.); p=h2.xy; gSun*=pomShadow(h2.xyz,lt,d2); }` : ''}
        }` : ''}
      }
      vec4 sa=sA(p), sn=sN(p); vec3 tc=sAlb(sa);
      if(side<.5) bn=(sn.xy*2.-1.)*1.1;
      rgh=sn.z; if(metal) met=sn.a*.8;
      c=vColor*tc*(.75+.5*nz)*(.85+.3*nz2);
      if(st<-.5){ c=vec3(.16,.155,.15)*tc*(.7+.6*nz); }
      else if(faced){
        vec2 g=p/fCs; vec2 id=floor(g), f=fract(g);
        vec2 w=(f-fRc.xy)/(fRc.zw-fRc.xy);
        win=fk==2.?1.:0.;
        float mull=win*(1.-lodk)*max(step(abs(w.x-.5),.02),(st>1.5&&st<2.5)?step(fract(w.x*4.),.04):step(abs(w.y-.7),.018));
        float cover=(fRc.z-fRc.x)*(fRc.w-fRc.y);
        float h=h12(id+sd0*7.), h2=h12(id*1.7+sd0);
        // weathering streaks under each sill, worn arrises on ledges
        float under=step(fRc.x,f.x)*step(f.x,fRc.z)*step(f.y,fRc.y);
        c*=1.-under*.3*smoothstep(0.,fRc.y,f.y)*(.4+nz2);
        if(fk<.5){ float ey=min(mod(p.y,fCs.y),fLedge.y-mod(p.y,fCs.y)); c*=1.1+.35*(1.-smoothstep(0.,.06,abs(ey)+(nz2-.5)*.05)); }
        if(side>.5) c*=.7;
        // battle damage: blown-out bays and soot
        float hole=textureGrad(tNoise,p*.012+vI.y*.37,gdx*.012,gdy*.012).g; float dmg=smoothstep(.66,.7,hole+(h-.5)*.16+(nz2-.5)*.1)*uDmg;
        float broken=step(h,uDmg*.45);
        // rooms behind the glass
        vec2 rd=(-vt.xy/max(vt.z,.25))*.8+1e-3; vec2 ro=clamp(w,.02,.98)*2.-1.;
        vec2 tb=(sign(rd)-ro)/rd; float tz=1.4, tm=min(min(tb.x,tb.y),tz);
        float room=(tm>=tz?.55:tb.y<tb.x?(rd.y>0.?.8:.3):.42)*(1.-tm*.3);
        vec3 glassC=mix(vec3(.03,.04,.05),vec3(.10,.12,.14),h2)+room*.04;
        vec3 wc=mix(glassC,vec3(.01)+room*.025,broken);
        float on=step(1.-uLit*(.15+.5*h12(vec2(id.y,sd0))),h2)*(1.-broken);
        vec3 lc=mix(vec3(1.,.62,.3),vec3(.7,.85,1.),step(.7,h12(id+3.1)))*(.5+h)*(.4+room*1.6);
        win*=1.-mull;
        float wk=mix(win,cover*.8,lodk);
        c=mix(c,vec3(.06),mull);
        c=mix(c,wc,wk); rgh=mix(rgh,mix(.08+h*.1,.9,broken),wk); met=mix(met,.6*(1.-broken),wk);
        bn=mix(bn,(vec2(h,h2)-.5)*.06,wk);
        emi=lc*mix(on*win,uLit*.12*cover,lodk);
        c=mix(c,vec3(.03,.027,.024)*(.3+nz2*1.5)*(.6+.8*step(.12,f.y))*tc,dmg*.92); emi*=1.-dmg; rgh=mix(rgh,.95,dmg); met*=1.-dmg;
        c*=1.-.5*uDmg*smoothstep(.45,.65,hole);
        c*=.55+.45*smoothstep(-2.,10.,vF.y);
      } else { c*=.9; float e=min(min(vF.x,vI.w*2.-vF.x),min(vF.y-vE.x,vI.z-vF.y)); c*=1.+.3*(1.-smoothstep(0.,.12,e+(nz2-.5)*.1)); }
      diffuseColor.rgb=c;`,
    frough: 'roughnessFactor=rgh*(1.-uWet*.35);', fmetal: 'metalnessFactor=met;', femit: 'totalEmissiveRadiance=emi;',
    fnormal: '{ vec3 pn=bumpN(fT,fB,gn,bn); normal=normalize((viewMatrix*vec4(pn,0.)).xyz); }',
  });
}

// Rocks take the biome's cliff texture, with curved-silhouette relief mapping.
function rockMat(t, tn, tr, tint) {
  const tier = pomTier(), pom = tier.steps > 0;
  return std({ vertexColors: true, roughness: 0.95 }, {
    key: 'rock' + cfg.pom, rim: 0.3, uniforms: { tR: { value: t }, tRN: { value: tn }, tRR: { value: tr }, uTint: { value: new THREE.Color(...tint) } },
    vhead: 'attribute vec3 surf; varying float vO; varying float vK;', vbegin: 'vO=surf.y; vK=length(instanceMatrix[0].xyz);',
    fhead: `uniform sampler2D tR,tRN,tRR; uniform vec3 uTint; varying float vO; varying float vK; ${FRAME}
      vec2 rDx,rDy; const float RS=.1111;
      ${pom ? pomCode('textureGrad(tRR,uv*RS,rDx,rDy).b') : ''}`,
    fcolor: `vec3 gn=normalize(vWN); vec3 an=pow(abs(gn),vec3(4.)); an/=an.x+an.y+an.z;
      vec3 toC=cameraPosition-vW; float dist=length(toC); vec3 V=toC/dist;
      // dominant projection carries the relief
      vec3 T,B; if(an.y>an.x&&an.y>an.z){T=vec3(1,0,0);B=vec3(0,0,1);}else if(an.x>an.z){T=vec3(0,0,1);B=vec3(0,1,0);}else{T=vec3(1,0,0);B=vec3(0,1,0);}
      vec3 wx=dFdx(vW), wy=dFdy(vW);
      vec2 p=vec2(dot(vW,T),dot(vW,B)); rDx=vec2(dot(wx,T),dot(wx,B))*RS; rDy=vec2(dot(wy,T),dot(wy,B))*RS; vec3 off=vec3(0.);
      ${pom ? `float depth=clamp(vK*.07,.15,.7)*(1.-smoothstep(${glf(tier.range * 0.6)},${glf(tier.range)},dist));
      if(depth>.02){ vec3 vt=vec3(dot(V,T),dot(V,B),dot(V,gn));
        float curv=1.2/max(vK,1.);
        vec4 hit=pomMarch(p,pomShift(vt,depth),vt.z,.5*curv*depth);
        if(hit.w<.5) discard;
        off=T*(hit.x-p.x)+B*(hit.y-p.y);
        gSun=pomShadow(hit.xyz,vec3(dot(uSunDir,T),dot(uSunDir,B),dot(uSunDir,gn)),depth); }` : ''}
      vec3 q=(vW+off)*RS; vec3 qx=wx*RS, qy=wy*RS;
      #define TRI(t) (textureGrad(t,q.zy,qx.zy,qy.zy).rgb*an.x+textureGrad(t,q.xz,qx.xz,qy.xz).rgb*an.y+textureGrad(t,q.xy,qx.xy,qy.xy).rgb*an.z)
      vec3 c=TRI(tR)*uTint; vec3 orm=TRI(tRR);
      vec2 nx=textureGrad(tRN,q.zy,qx.zy,qy.zy).xy*2.-1., ny=textureGrad(tRN,q.xz,qx.xz,qy.xz).xy*2.-1., nzz=textureGrad(tRN,q.xy,qx.xy,qy.xy).xy*2.-1.;
      vec3 pert=vec3(0.,nx.y,nx.x)*an.x+vec3(ny.x,0.,ny.y)*an.y+vec3(nzz.x,nzz.y,0.)*an.z;
      float grow=uMoss.a*smoothstep(.45,.8,gn.y+pert.y*.5+(texture2D(tNoise,vW.xz*.08).r-.5)*.6+(orm.b-.5)*.3);
      c=mix(c,uMoss.rgb*(.6+.8*orm.b),grow);
      gAO=vO*mix(.5,1.,orm.r);
      diffuseColor.rgb=c;`,
    frough: 'roughnessFactor=mix(orm.g,.9,grow)*(1.-uWet*.35);',
    fnormal: 'normal=normalize((viewMatrix*vec4(normalize(gn+pert*1.2),0.)).xyz);',
    flight: 'reflectedLight.directDiffuse*=mix(.6,1.,vO);',
  });
}

const _hide = new THREE.Matrix4().makeScale(0, 0, 0);

export async function buildScenery(W, lib, q, look, vehLib) {
  const group = new THREE.Group(), r = rng(W.seed + 99), B = W.B, own = [];
  const keep = x => (own.push(x), x);
  const rk = `tex/${B.urban ? 'rubble' : B.mesa ? 'cliff' : 'rock'}`;
  const [leafT, leafN, rockT, rockN, rockR, decT] = await Promise.all([tex('tex/foliage.webp', { data: true, repeat: false }), tex('tex/foliage_n.webp', { srgb: false, data: true, repeat: false }), tex(rk + '.webp'), tex(rk + '_n.webp', { srgb: false }), tex(rk + '_r.webp', { srgb: false }), tex('tex/decals.webp', { srgb: false, data: true, repeat: false })]);
  const lm = keep(leafMat(leafT, leafN, W.biome === 'frost')), bm = keep(barkMat(true)), bmLo = keep(barkMat(false));
  const pm = keep(hullMaterial('standard', { dust: '#5a5040', seed: 0.3, prop: true }));
  const tintR = { desert: [1.3, 1.5, 1.7], frost: [0.9, 1.5, 2.6], mountain: [0.8, 1.25, 2.1], mesa: [0.9, 1.1, 1.4] }[W.biome] || [0.8, 1.2, 1.9];
  const rm = keep(rockMat(rockT, rockN, rockR, tintR));

  // ---- trees, bucketed so that near cells draw full detail
  const big = W.decor.filter(d => d.kind === 'shrine' || d.kind === 'ship');
  const trees = W.trees.filter((t, i) => (i * 0.618) % 1 < q.trees && !big.some(d => Math.hypot(d.x - t.x, d.z - t.z) < 120));
  const cells = new Map(), kind = B.trees[0];
  const variants = {};
  const variant = k => variants[k] ||= [0, 1].map(v => [treeGeo(k, 11 + v * 7, false), treeGeo(k, 11 + v * 7, true)]);
  const extra = [];
  if (!B.urban && !['desert', 'mesa', 'frost'].includes(W.biome)) {
    const n = Math.round((kind === 'jungle' ? 1400 : kind === 'pine' ? 700 : 600) * q.trees), k2 = W.biome === 'jungle' || W.biome === 'coast' ? 'fern' : 'bush';
    for (let i = 0; i < n * 2 && extra.length < n; i++) { const t = W.trees[Math.floor(r() * W.trees.length)]; const p = t && r() < 0.5 ? { x: t.x + r.range(-25, 25), z: t.z + r.range(-25, 25) } : W.at(r() * W.length); const x = p.x + r.range(-40, 40), z = p.z + r.range(-40, 40); if (W.roadDist(x, z) < 14 || W.depth(x, z) > -0.3 || W.stops.some(s => Math.hypot(s.x - x, s.z - z) < 40)) continue; extra.push({ x, z, y: W.hRaw(x, z) - 0.2, s: r.range(0.7, kind === 'jungle' ? 2.6 : 1.8), v: r(), kind: k2, small: true }); }
  }
  const placeTree = t => {
    const key = `${t.kind}|${Math.floor(t.x / 300)}|${Math.floor(t.z / 300)}|${t.v < 0.5 ? 0 : 1}`;
    let c = cells.get(key); if (!c) cells.set(key, c = { kind: t.kind, v: t.v < 0.5 ? 0 : 1, list: [], x: (Math.floor(t.x / 300) + 0.5) * 300, z: (Math.floor(t.z / 300) + 0.5) * 300, small: t.small });
    const tint = r.range(0.75, 1.15); const o = { x: t.x, y: t.y, z: t.z, s: t.s * (t.small ? 1 : t.kind === 'jungle' ? 1.15 : 1.35), yaw: r() * 6.28, col: new THREE.Color(tint * r.range(0.9, 1.1), tint, tint * r.range(0.85, 1.05)), t };
    c.list.push(o); t.inst = o;
  };
  if (kind === 'dead') {
    const im = inst(lib.geo.deadtree, pm, trees.map(t => { const o = { x: t.x, y: t.y, z: t.z, s: t.s, yaw: t.v * 6.28 }; t.inst = o; return o; })); group.add(im);
  } else trees.forEach(placeTree);
  extra.forEach(placeTree);
  for (const c of cells.values()) {
    const [hi, lo] = variant(c.kind)[c.v];
    c.meshes = [hi, lo].map((gv, l) => { const ms = []; const L2 = c.list.map(o => ({ ...o })); for (const [g, m] of [[gv.bark, l ? bmLo : bm], [gv.leaf, lm]]) if (g) { const im = inst(g, m, L2, l === 0 || q.detail > 0); if (l && c.small) continue; group.add(im); ms.push(im); } return ms; });
    c.list.forEach((o, i) => { o.t.inst = { all: c.meshes.flat(), ii: i }; });
  }

  // ---- props
  const buckets = {}; const add = (name, o, mat = 'p') => ((buckets[mat + ':' + name] ||= []).push(o), o);
  const fit = (name, o, extra = {}) => { const bb = lib.geo[name].boundingBox, sx = o.hw * 2 / (bb.max.x - bb.min.x), sz = o.hd * 2 / (bb.max.z - bb.min.z); return { x: o.x, y: o.y, z: o.z, yaw: o.yaw, sx, sy: extra.sy ?? o.h / bb.max.y, sz, ...extra }; };
  const blocks = [], solids = new Map();
  const wrecks = [];
  for (const o of W.solids) {
    if (!o.alive) continue; let it;
    switch (o.kind) {
      case 'block': case 'factory': blocks.push(o); break;
      case 'rock': { const n = 'rock' + Math.floor(o.v * 3); it = add(n, fit(n, o, { sy: o.h / lib.geo[n].boundingBox.max.y * 1.05 }), 'r'); it.sx *= 1.25; it.sz *= 1.3; it.y -= o.h * 0.12; break; }
      case 'house': { const n = 'house' + Math.floor(o.v * 3); it = add(n, fit(n, o)); it.sy = (it.sx + it.sz) / 2 * 1.1; break; }
      case 'ruin': it = add('ruin', fit('ruin', o)); break;
      case 'wreck': wrecks.push({ x: o.x, y: o.y, z: o.z, yaw: o.yaw + Math.PI / 2 }); break;
      case 'container': it = add('container', { ...fit('container', o), col: new THREE.Color().setHSL(r.pick([0.02, 0.08, 0.33, 0.58, 0.1]), 0.45, r.range(0.35, 0.6)) }, 'c'); break;
      case 'castle': it = add('castle', { x: o.x, y: o.y, z: o.z, yaw: o.yaw, s: 1.05 }); break;
      case 'tower': it = add('tower', { x: o.x, y: o.y, z: o.z, yaw: o.yaw, s: 0.9 }); break;
      case 'spire': it = add('spire', { x: o.x, y: o.y, z: o.z, yaw: o.v * 6, s: o.h / 38 }); break;
      default: if (lib.geo[o.kind]) it = add(o.kind, fit(o.kind, o));
    }
    if (it) solids.set(o.id, it);
  }
  if (look.crystal) for (let i = 0; i < 60; i++) { const p = W.at(r() * W.length), a = r() * 6.28, d = r.range(40, 200), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (W.roadDist(x, z) > 25) add('crystal', { x, y: W.hRaw(x, z), z, s: r.range(0.6, 1.8), yaw: a }); }
  const fires = [];
  for (const d of W.decor) {
    const y = W.hRaw(d.x, d.z);
    if (d.kind === 'wreck') { wrecks.push({ x: d.x, y, z: d.z, yaw: d.yaw }); if (d.burn) fires.push({ x: d.x, y: y + 2, z: d.z }); continue; }
    if (['shrine', 'fortress', 'arcology', 'ship'].includes(d.kind)) {
      const o = { x: d.x, y: Math.max(y, 0) - 4, z: d.z, yaw: d.yaw ?? r() * 3, s: d.s };
      if (d.kind === 'ship') { o.y = Math.max(y, W.water); if (W.opts.drop) { o.z = Math.min(d.z, 760); o.y = W.surf(o.x, o.z) - 1; o.s = 0.8; } }
      if (d.kind === 'fortress') { o.z = -1250; o.y = 60; }
      if (d.kind === 'arcology') o.y = -10;
      const m = new THREE.Mesh(lib.geo[d.kind], keep(hullMaterial('standard', { dust: '#5a5040', seed: 0.3, prop: true, tile: d.kind === 'ship' ? 6 : 10 }))); m.position.set(o.x, o.y, o.z); m.rotation.y = o.yaw; m.scale.setScalar(o.s); m.castShadow = d.kind === 'ship'; m.receiveShadow = true; group.add(m); continue;
    }
    add(d.kind, { x: d.x, y, z: d.z, yaw: d.yaw, s: d.s });
  }
  for (const b of W.bridges) { const m = new THREE.Mesh(lib.geo.bridge, pm); m.position.set(b.x, b.y, b.z); m.rotation.y = b.yaw; m.receiveShadow = m.castShadow = true; group.add(m); }
  scatterClutter(W, r, q, add);
  const cm = keep(hullMaterial('urban', { dust: '#4a4038', seed: 0.6 })); cm.userData.u.uC0.value.set('#b0b0b0'); cm.userData.u.uC1.value.set('#a0a0a0'); cm.userData.u.uC2.value.set('#b8b8b8');
  for (const [k, list] of Object.entries(buckets)) { const [m, n] = k.split(':'); if (lib.geo[n]) group.add(inst(lib.geo[n], m === 'r' ? rm : m === 'c' ? cm : pm, list, n !== 'debris' && !(m === 'r' && list[0].small) && (q.detail || !list[0].small))); }
  // burnt-out vehicles
  if (wrecks.length && vehLib) {
    const wm = keep(hullMaterial('foeA', { seed: 0.2 })); wm.userData.u.uState.value.set(0, 0.85, 0.15, 0.2);
    ['t11', 'apc', 'truck'].forEach((n, i) => { const R = vehLib.rigs[n], L = wrecks.filter((_, j) => j % 3 === i); if (!L.length) return;
      group.add(inst(vehLib.geo[R.hull], wm, L.map(o => ({ x: o.x, y: o.y - 0.2, z: o.z, yaw: o.yaw, rz: 0.06 }))));
      if (R.turret) group.add(inst(vehLib.geo[R.turret], wm, L.map(o => ({ x: o.x + Math.sin(o.yaw) * R.tp[2], y: o.y + R.tp[1] - 0.2, z: o.z + Math.cos(o.yaw) * R.tp[2], yaw: o.yaw + 0.8, rx: 0.12 })))); });
  }
  if (B.urban) {
    // skyline beyond the edge and smoke columns
    for (let i = 0; i < 90; i++) { const a = r() * 6.283, d = r.range(950, 1700); blocks.push({ kind: 'block', far: true, x: Math.cos(a) * d, z: Math.sin(a) * d, y: 0, hw: r.range(20, 45), hd: r.range(20, 45), h: r.range(30, 160) }); }
    for (let i = 0; i < 9; i++) { const o = r.pick(W.solids); fires.push({ x: o.x, y: o.y + o.h, z: o.z, big: true }); }
  } else for (let i = 0; i < 4; i++) { const a = r() * 6.283, d = r.range(500, 800); const x = Math.cos(a) * d, z = Math.sin(a) * d; if (W.depth(x, z) < 0) fires.push({ x, y: W.hRaw(x, z), z, big: true, far: true }); }
  if (blocks.length) { const m = new THREE.Mesh(keep(cityGeo(blocks, r, q.detail)), keep(cityMat(look.night ? 0.5 : look.glow ? 0.25 : 0.04, look.dmg ?? 0.8))); m.castShadow = m.receiveShadow = true; group.add(m); }
  if (!B.water && !cfg.lean) { const dm = groundDecals(W, r, q, decT, look); keep(dm.geometry); keep(dm.material); group.add(dm); }

  const grass = q.grass > 0 && !B.urban && !['desert', 'mesa', 'frost', 'starport'].includes(W.biome) ? makeGrass(W, leafT, leafN, q) : null;
  if (grass) group.add(grass.mesh);

  const near = q.detail ? 330 : 200;
  return {
    group, fires,
    update(cam) {
      for (const c of cells.values()) { const d = Math.hypot(c.x - cam.x, c.z - cam.z), hi = d < near + 100; for (const m of c.meshes[0]) m.visible = hi; for (const m of c.meshes[1]) m.visible = !hi; }
      grass?.update(cam);
    },
    removeSolid(o) { const it = solids.get(o.id); if (it?.im) { it.im.setMatrixAt(it.ii, _hide); it.im.instanceMatrix.needsUpdate = true; } },
    fell(x, z, rad) { // flatten trees; returns those knocked down
      const out = [];
      for (const t of trees) { if (!t.alive || Math.abs(t.x - x) > rad || Math.abs(t.z - z) > rad) continue; if (Math.hypot(t.x - x, t.z - z) < rad) { t.alive = false; out.push(t); const i = t.inst; for (const m of i.all || [i.im]) { m.setMatrixAt(i.ii, _hide); m.instanceMatrix.needsUpdate = true; } } }
      return out;
    },
    dispose() { for (const v of Object.values(variants)) for (const pair of v) for (const g of pair) { g.bark?.dispose(); g.leaf.dispose(); } own.forEach(o => o.dispose()); grass?.dispose(); group.traverse(o => o.isInstancedMesh && o.dispose()); group.removeFromParent(); for (const t of W.trees) { t.alive = true; t.inst = null; } },
  };
}

// ---------- procedural clutter: small dressing gathered around buildings, cover and roadsides
const CLUTTER = {
  farm: ['bale', 'bale', 'crates', 'fence', 'drums', 'log'], village: ['crates', 'drums', 'fence', 'log', 'scrap'],
  camp: ['crates', 'drums', 'sandbags', 'scrap', 'hedgehog'], port: ['crates', 'drums', 'drums', 'scrap'], huts: ['log', 'crates'],
  city: ['scrap', 'hedgehog', 'sandbags', 'debris', 'drums', 'crates'], industry: ['drums', 'drums', 'scrap', 'crates', 'debris'],
};
export function scatterClutter(W, r, q, add) {
  const B = W.B, set = CLUTTER[B.props] || CLUTTER.camp, k = q.detail ? 1 : q.grass ? 0.5 : 0.2;
  const woody = ['forest', 'jungle', 'delta', 'mountain'].includes(W.biome), barren = ['desert', 'mesa', 'frost'].includes(W.biome);
  const free = (x, z, m) => !W.near(x, z).some(o => { const dx = x - o.x, dz = z - o.z; return Math.abs(dx * o.c - dz * o.s) < o.hw + m && Math.abs(dx * o.s + dz * o.c) < o.hd + m; });
  const ok = (x, z, m = 2) => Math.abs(x) < 860 && Math.abs(z) < 860 && W.depth(x, z) < -0.5 && W.slope(x, z) < 0.5 && free(x, z, m) && !W.onBridge(x, z);
  const put = (n, x, z, o = {}) => add(n, { x, z, y: W.hRaw(x, z) - 0.05, yaw: r() * 6.28, s: r.range(0.9, 1.3), small: true, ...o });
  const beside = (s, off) => { const p = W.at(s); return { x: p.x - p.dz * off, z: p.z + p.dx * off, yaw: Math.atan2(-p.dx, -p.dz), back: Math.atan2(-p.dz * Math.sign(off), p.dx * Math.sign(off)) }; };
  // around structures
  for (const o of W.solids) {
    if (W.roadDist(o.x, o.z) > 260 || r() > (B.urban ? 0.5 : 0.9) * k + 0.1) continue;
    const R = Math.max(o.hw, o.hd);
    if (o.kind === 'rock') { for (let i = 0; i < 3 * k; i++) { const a = r() * 6.28, d = R * r.range(1.1, 1.8), x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d, s = r.range(0.5, 1.8); if (ok(x, z, 0.5)) add('rock' + (i % 3), { x, z, y: W.hRaw(x, z) - s * 0.3, yaw: a, s, small: true }, 'r'); } continue; }
    const n = Math.ceil(r.range(1, 4) * k);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, ca = Math.cos(a), sa = Math.sin(a), e = 1 / Math.max(Math.abs(ca) / (o.hw + 3), Math.abs(sa) / (o.hd + 3)) + r() * 4;
      const lx = ca * e, lz = sa * e, x = o.x + lx * o.c + lz * o.s, z = o.z - lx * o.s + lz * o.c; if (!ok(x, z, 1.5) || (!B.urban && W.roadDist(x, z) < 12)) continue;
      const kind = o.kind === 'barrier' || o.kind === 'wreck' ? r.pick(['sandbags', 'scrap', 'hedgehog', 'crates']) : o.kind === 'tent' || o.kind === 'container' ? r.pick(CLUTTER.camp) : r.pick(set);
      put(kind, x, z);
    }
  }
  // roadside
  for (let s = 30; s < W.length; s += r.range(25, 60) / k) {
    const side = r() < 0.5 ? -1 : 1, p = beside(s, side * (B.urban ? r.range(13, 17) : r.range(14, 40)));
    if (!ok(p.x, p.z)) continue;
    const kind = woody && r() < 0.5 ? 'log' : barren && r() < 0.4 ? 'stones' : r.pick(B.urban ? set : ['scrap', 'sandbags', 'hedgehog', 'drums', 'stones', ...set]);
    put(kind, p.x, p.z, kind === 'sandbags' ? { yaw: p.yaw + r.range(-1, 1) } : {});
    if (r() < 0.5) { const x = p.x + r.range(-4, 4), z = p.z + r.range(-4, 4); if (ok(x, z)) put(r() < 0.5 ? kind : 'stones', x, z); }
  }
  // lines of poles, lamps and fences
  if (B.urban) for (let s = 20; s < W.length; s += 45 / Math.max(k, 0.5)) for (const side of [-1, 1]) { const p = beside(s + side * 10, side * 17); if (ok(p.x, p.z, 1) && r() < 0.8) put('lamp', p.x, p.z, { yaw: p.back, s: 1, rz: r() < 0.2 ? 0.25 : 0 }); }
  if (B.props === 'farm' || B.props === 'village' || B.props === 'port') {
    for (let s = 10; s < W.length; s += 48) { const p = beside(s, 24); if (ok(p.x, p.z)) put('pole', p.x, p.z, { yaw: p.yaw, s: 1.1, rz: r.range(-0.05, 0.05) }); }
    if (B.props !== 'port') for (let i = 0; i < 14 * k; i++) { const s0 = r() * W.length, side = r() < 0.5 ? -1 : 1; for (let j = 0; j < 6; j++) { const p = beside(s0 + j * 8.2, side * 16); if (ok(p.x, p.z) && r() < 0.85) put('fence', p.x, p.z, { yaw: p.yaw + 1.5708, s: 1 }); } }
  }
  // loose stones
  if (!B.urban && !B.water) for (let i = 0; i < (barren || W.biome === 'mountain' ? 320 : 120) * k; i++) {
    const p = beside(r() * W.length, r.range(-120, 120)); if (W.roadDist(p.x, p.z) < 9 || !ok(p.x, p.z, 1)) continue;
    const s = r.range(0.3, 1.1) * (r() < 0.1 ? 2 : 1); add('rock' + (i % 3), { x: p.x, z: p.z, y: W.hRaw(p.x, p.z) - s * 0.35, yaw: r() * 6.28, s, sy: s * 1.3, small: true }, 'r');
  }
}

// ---------- ground decals draped over the terrain: oil, cracks, ruts, old craters, puddles, blast marks
function groundDecals(W, r, q, map, look) {
  const B = W.B, g = new Geo(), n = Math.round(q.detail ? 420 : 160), G3 = 3;
  const dry = ['desert', 'mesa', 'frost'].includes(W.biome);
  const road = B.urban || B.flat ? [0, 1, 1, 5, 6, 7, 7, 3] : [2, 2, 2, 3, 6, 0];
  const wild = B.urban ? [1, 3, 5, 6, 0] : dry ? [3, 5, 6, 1, 2] : [3, 5, 6, 2, 3];
  if (look.wet) { road.push(4, 4, 4); wild.push(4, 4); }
  const tint = B.urban ? [0.3, 0.29, 0.28] : dry ? [0.32, 0.24, 0.16] : [0.2, 0.15, 0.1];
  for (let i = 0; i < n; i++) {
    const onRoad = r() < 0.55, p = W.at(r() * W.length), off = onRoad ? r.range(-5, 5) : r.range(-110, 110);
    let cell = r.pick(onRoad ? road : wild); if (cell === 7 && !B.urban) cell = 1;
    const x = p.x - p.dz * (cell === 7 ? 0 : off), z = p.z + p.dx * (cell === 7 ? 0 : off);
    if (W.depth(x, z) > -0.5 || W.onBridge(x, z) || W.slope(x, z) > 0.4) continue;
    const along = cell === 2 || cell === 7, a = along ? Math.atan2(p.dx, p.dz) + (cell === 2 ? r.range(-0.15, 0.15) : 0) : r() * 6.28;
    const hw = cell === 2 ? 3.2 : cell === 7 ? 2 : cell === 3 || cell === 5 ? r.range(4, 9) : r.range(2.5, 6), hl = cell === 2 ? r.range(8, 16) : cell === 7 ? 8 : hw;
    const c = Math.cos(a), s = Math.sin(a), base = g.p.length / 3, seg = along ? 6 : G3, col = cell === 7 ? [0.6, 0.55, 0.4] : tint;
    for (let j = 0; j <= seg; j++) for (let ii = 0; ii <= G3; ii++) {
      const u = ii / G3, v = j / seg, lx = (u - 0.5) * 2 * hw, lz = (v - 0.5) * 2 * hl, px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
      g.v([px, W.hRaw(px, pz) + 0.12, pz], [0, 1, 0], ((cell % 4) + 0.01 + u * 0.98) / 4, (Math.floor(cell / 4) + 0.01 + v * 0.98) / 2, col);
      if (ii < G3 && j < seg) { const b = base + j * (G3 + 1) + ii; g.quad(b, b + G3 + 1, b + G3 + 2, b + 1); }
    }
  }
  const mat = std({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, {
    key: 'gdecal', bounce: 0.3, uniforms: { tDec: { value: map } }, vhead: 'varying vec2 vU;', vbegin: 'vU=uv;', fhead: 'uniform sampler2D tDec; varying vec2 vU;',
    fcolor: `vec3 dc=texture2D(tDec,vU).rgb; float fade=1.-smoothstep(150.,260.,length(vW-cameraPosition));
      diffuseColor=vec4(vColor*dc.g*1.6+.008,dc.r*.85*fade); if(diffuseColor.a<.01) discard;
      vec2 e=vec2(1./1024.,1./512.); vec2 gr=vec2(texture2D(tDec,vU+vec2(e.x*2.,0.)).g-dc.g,texture2D(tDec,vU+vec2(0.,e.y*2.)).g-dc.g);`,
    frough: 'roughnessFactor=mix(.92-uWet*.3,.08,dc.b);',
    fnormal: 'normal=normalize((viewMatrix*vec4(normalize(vec3(-gr.x*3.,1.,-gr.y*3.)),0.)).xyz);',
  });
  const m = new THREE.Mesh(g.build(), mat); m.receiveShadow = true; m.renderOrder = 1; m.frustumCulled = false;
  return m;
}

// Grass tufts recycled in a window around the camera.
function makeGrass(W, map, nmap, q) {
  const g = new Geo(), cell = W.B.water ? 5 : 4;
  for (let i = 0; i < 2; i++) { const a = i * 1.571, rt = V(Math.cos(a), 0, Math.sin(a)); const ids = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { const [s, t] = cellUV(cell, u, v); const k = 0.62 + v * 0.4; return g.v([rt.x * (u - 0.5) * 2.6, v * 0.85 - 0.12, rt.z * (u - 0.5) * 2.6], [0, 1, 0], s, t, [k, k, k]); }); g.quad(...ids); }
  const R = 70, n = Math.round(9000 * q.grass);
  const mat = std({ map, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 }, {
    key: 'grass', uniforms: { tLN: { value: nmap } }, fhead: 'uniform sampler2D tLN;', bounce: 0.5,
    fcolor: 'vec3 lnm=texture2D(tLN,vMapUv).rgb; gSSS=vec4(diffuseColor.rgb*vec3(1.4,1.5,.6),.7);', frough: 'roughnessFactor=max(lnm.b,.7);',
    vbegin: `vec3 ip=instanceMatrix[3].xyz; float dd=length(ip.xz-cameraPosition.xz); float fade=1.-smoothstep(${(R * 0.6).toFixed(1)},${(R * 0.95).toFixed(1)},dd); transformed*=fade;
      transformed.x+=sin(uTime*2.+ip.x*.3+ip.z*.2)*.12*uWind*max(position.y,0.);`,
    fnormal: 'normal=normalize((viewMatrix*vec4(normalize(vec3((lnm.x-.5)*.8,1.,(lnm.y-.5)*.8)),0.)).xyz);',
  });
  const mesh = new THREE.InstancedMesh(g.build(), mat, n); mesh.frustumCulled = false; mesh.receiveShadow = true;
  const r = rng(5), pts = Array.from({ length: n }, () => [r() * 2 * R, r() * 2 * R, r.range(0.6, 1.5), r() * 6.28]);
  const col = new THREE.Color(); for (let i = 0; i < n; i++) mesh.setColorAt(i, col.setRGB(r.range(0.8, 1.2), r.range(0.85, 1.1), r.range(0.7, 1)));
  let lx = 1e9, lz = 1e9; const arr = mesh.instanceMatrix.array;
  return {
    mesh,
    update(cam) {
      if (Math.hypot(cam.x - lx, cam.z - lz) < 12) return; lx = cam.x; lz = cam.z;
      for (let i = 0; i < n; i++) {
        const [ox, oz, s, a] = pts[i], D = 2 * R;
        const x = ox + Math.round((cam.x - ox) / D) * D, z = oz + Math.round((cam.z - oz) / D) * D;
        let y = W.hRaw(x, z), k = s * (cell === 5 ? 1.5 : 1);
        const patchy = W.noise(x * 0.05, z * 0.05);
        if (W.roadDist(x, z) < 9 || patchy < 0.22 || W.depth(x, z) > (W.B.water ? 0.8 : -0.5) || W.slope(x, z) > 0.6 || (W.B.coast && y < 5)) k = 0;
        if (y < W.water) y = Math.max(y, W.water - 0.3);
        const c = Math.cos(a) * k, sn = Math.sin(a) * k, o = i * 16;
        arr[o] = c; arr[o + 2] = -sn; arr[o + 5] = k * (0.7 + patchy); arr[o + 8] = sn; arr[o + 10] = c; arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z;
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { mesh.geometry.dispose(); mat.dispose(); },
  };
}
