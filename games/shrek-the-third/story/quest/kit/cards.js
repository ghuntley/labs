// Painted scenery from image files (assets/quest/art, packed by tests/shrek-the-third/quest/build/art.py).
// Cut-outs sharing an atlas draw in one call, take the set's light rig and can sway on their ropes.
import * as THREE from '../../../vendor/three.module.min.js';
import { ART } from './artmap.js';

const CAP = [512, 1024, 1024, 2048, 2048];
export async function image(S, name, o = {}) {
  const path = `assets/quest/art/${name}.webp`, cap = o.cap || CAP[S.q.detail ?? 3] || 1024;
  if (S.R.texture) return S.R.texture(path, { srgb: o.srgb !== false, clamp: !o.repeat, cap });
  const t = (await S.R.assets.texture(path, { srgb: o.srgb !== false, repeat: !!o.repeat })).clone(); t.flipY = false; t.needsUpdate = true; S.trash.push(t); return t;
}
const col = c => { if (c === undefined) return [1, 1, 1]; if (typeof c === 'number') return [c, c, c]; if (Array.isArray(c)) return c; const k = new THREE.Color(c); return [k.r, k.g, k.b]; };

// Material for painted canvas. o: {glow: share of self light, back: colour of the reverse, bump, rough, opaque, key, sway}
export function canvasMat(S, tex, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: o.rough ?? 0.82, side: o.side ?? THREE.DoubleSide, alphaTest: o.opaque ? 0 : 0.5 });
  S.trash.push(m); m.userData.qrig = true;
  if (!S.R.patch) { m.vertexColors = false; return m; }
  const rig = o.rig === false ? null : S.rig, back = col(o.back ?? '#6a5440');
  const u = { ...(rig?.u || {}), uCv: { value: new THREE.Vector4(o.glow ?? 0, o.bump ?? 0.6, o.keyK ?? 1, o.sat ?? 1) }, uCb: { value: new THREE.Vector3(...back) } };
  const sway = o.sway ? 's3w.xyz += vec3(sin(uTime * .9 + aW.y) * aW.x, cos(uTime * .7 + aW.y * 1.3) * aW.x * .35, 0.);' : '';
  return S.R.patch(m, {
    key: `qcard${rig ? rig.key : ''}${o.sway ? 's' : ''}${o.opaque ? 'o' : ''}${o.back ? 'b' : ''}${o.tag || ''}`, uniforms: { ...u, ...(o.uniforms || {}) },
    vHead: 'attribute vec4 aC; attribute vec2 aW; varying vec4 vCv; varying float aW2;', vWorld: `vCv = aC; aW2 = aW.x; ${sway.replace('aW.x', 'abs(aW.x)').replace('aW.x', 'abs(aW.x)')}`,
    fHead: `varying vec4 vCv; varying float aW2; uniform vec4 uCv; uniform vec3 uCb; ${rig?.head || ''} ${o.head || ''}`,
    fMap: `vec4 cvT = texture2D(map, vMapUv);
      vec3 cvA = cvT.rgb; cvA = mix(vec3(luma(cvA)), cvA, uCv.w);
      ${o.back ? 'if (!gl_FrontFacing) cvA = aW2 < 0. ? cvA * .8 : uCb * (.7 + .5 * texture2D(tNoise, vW.xy * vec2(2., .2)).r);' : ''}
      diffuseColor = vec4(diffuse * cvA * vCv.rgb, cvT.a);
      ${o.surf || ''}
      ${rig ? rig.body + rig.pre : ''}
      gSun *= uCv.z; gRim = .05;`,
    fNormalPost: `#if S3Q > 0
      if (uCv.y > 0.) { // brushwork and canvas tooth
        vec2 cw = abs(gWN.y) > .7 ? vW.xz : vec2(vW.x + vW.z * .7, vW.y);
        vec3 cn = texture2D(tNoise, cw * 1.7).rgb - .5;
        float ch = luma(cvT.rgb);
        vec3 dpx = dFdx(vW), dpy = dFdy(vW); vec3 r1 = cross(dpy, gWN), r2 = cross(gWN, dpx); float det = dot(dpx, r1);
        vec3 gr = sign(det) * (dFdx(ch) * r1 + dFdy(ch) * r2);
        vec3 bn = normalize(abs(det) * gWN - gr * .004 * uCv.y + cn * .12 * uCv.y);
        if (abs(det) > 1e-12) normal = normalize((viewMatrix * vec4(bn, 0.)).xyz);
      }
      #endif`,
    fEmit: `totalEmissiveRadiance += diffuseColor.rgb * (uCv.x + vCv.a)${rig ? ' * uQ.w' : ''};`,
    fPre: rig ? rig.post : '',
  });
}

// A batch of cut-outs from one atlas.
export class Cards {
  constructor(S, name, tex, o = {}) { this.S = S; this.name = name; this.tex = tex; this.rects = ART[name] || { all: [0, 0, 1, 1] }; this.o = o; this.list = []; this.aspect = tex.image ? tex.image.width / tex.image.height : 1; (S.cards ||= []).push(this); }
  has(k) { return !!this.rects[k]; }
  // width / height of a painting
  ratio(k) { const r = this.rects[k]; if (!r) throw new Error(`no painting ${k} in ${this.name}`); return r[2] / r[3] * this.aspect; }
  get mat() { return (this._m ||= canvasMat(this.S, this.tex, this.o)); }
  // Stand a painting with its foot at (x, y, z), facing yaw. Give h or w.
  // o: {w, h, flip, tint, top, foot (multipliers at either end), glow, mid (centre instead of foot), bend, tilt, roll, sway, seg, sub}
  add(k, x, y, z, yaw = 0, o = {}) { this.list.push({ k, x, y, z, yaw, ...o }); return this; }
  // Same, in a Geo's current frame.
  on(g, k, x, y, z, o = {}) { const p = g.w(x, y, z), e = g.m.elements, s = Math.hypot(e[0], e[1], e[2]), [w, h] = this.size(k, o); return this.add(k, p[0], p[1], p[2], Math.atan2(e[8], e[10]) + (o.yaw || 0), { ...o, w: w * s, h: h * s, bend: (o.bend || 0) * s }); }
  size(k, o) { const r = this.ratio(k); const h = o.h ?? (o.w ? o.w / r : 1); return [o.w ?? h * r, h]; }
  geometry(list) {
    const P = [], N = [], U = [], C = [], W = [], I = [];
    for (const c of list) {
      const r = this.rects[c.k], [w, h] = this.size(c.k, c), nu = c.seg || (c.bend ? 8 : 1), nv = c.rows || (c.top !== undefined || c.foot !== undefined ? 3 : 1);
      const [s0, t0, s1, t1] = c.sub || [0, 0, 1, 1], tint = col(c.tint), y0 = c.mid ? -h / 2 : 0, b = P.length / 3;
      const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(c.tilt || 0, c.yaw, c.roll || 0, 'YXZ')).setPosition(c.x, c.y, c.z), v = new THREE.Vector3(), n = new THREE.Vector3();
      const ph = c.x * 1.7 + c.y * 0.9;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const s = i / nu, t = j / nv, q = s * 2 - 1, bend = c.bend || 0;
        v.set(q * w / 2, y0 + t * h, -bend * q * q).applyMatrix4(M); P.push(v.x, v.y, v.z);
        n.set(bend * 4 * q / w + (c.round || 0) * q, (c.round || 0) * (t * 2 - 1) + (c.up || 0), 1).normalize().transformDirection(M); N.push(n.x, n.y, n.z);
        const su = s0 + (c.flip ? 1 - s : s) * (s1 - s0), tv = t0 + (1 - t) * (t1 - t0); U.push(r[0] + su * r[2], r[1] + tv * r[3]);
        const k = (c.foot ?? 1) + ((c.top ?? 1) - (c.foot ?? 1)) * t; C.push(tint[0] * k, tint[1] * k, tint[2] * k, c.glow || 0);
        W.push(((c.sway || 0) * (c.hang ? 1 - t * 0.7 : t) + (c.both ? 0.001 : 0)) * (c.both ? -1 : 1), ph);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i; I.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I); g.computeBoundingSphere();
    this.S.trash.push(g); return g;
  }
  mesh(list, o = {}) { const m = new THREE.Mesh(this.geometry(list), o.mat || this.mat); m.receiveShadow = true; m.castShadow = !!(o.shadow ?? this.o.shadow); m.name = 'cards:' + this.name; return m; }
  // A standalone piece for moving props.
  piece(k, o = {}) { return this.mesh([{ k, x: 0, y: 0, z: 0, yaw: 0, ...o }], o); }
  build() { if (!this.list.length) return null; const m = this.mesh(this.list); this.S.root.add(m); this.list = []; return m; }
}
export async function cards(S, name, o) { return new Cards(S, name, await image(S, name), o); }

// A round inlay let into a floor, with relief. `n` holds normal x, y and height.
export async function inlay(S, name, x, y, z, r, o = {}) {
  const [tex, nrm] = await Promise.all([image(S, name), S.q.detail > 0 ? image(S, name + '-n', { srgb: false }) : null]);
  const rig = S.rig, m = new THREE.MeshStandardMaterial({ map: tex, roughness: o.rough ?? 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  S.trash.push(m); m.userData.qrig = true;
  if (S.R.patch) S.R.patch(m, {
    key: `qinlay${rig ? rig.key : ''}${nrm ? 'n' : ''}`, uniforms: { ...(rig?.u || {}), ...(nrm ? { tIn: { value: nrm } } : {}), uIn: { value: new THREE.Vector3(...col(o.tint)) } },
    fHead: `uniform vec3 uIn; ${nrm ? 'uniform sampler2D tIn;' : ''} ${rig?.head || ''}`,
    fMap: `vec4 inT = texture2D(map, vMapUv); float inR = length(vMapUv - .5) * 2.; if (inR > .995) discard;
      ${nrm ? 'vec3 inN = texture2D(tIn, vMapUv).rgb;' : 'vec3 inN = vec3(.5);'}
      float inW = texture2D(tNoise, vW.xz * .35).r, inS = texture2D(tWear, vW.xz * .8).g;
      diffuseColor.rgb = inT.rgb * uIn * (.85 + .3 * inW) * mix(.8, 1., smoothstep(.2, .5, inN.b)) * (1. - .4 * smoothstep(.97, .995, inR));
      gAO = mix(.8, 1., smoothstep(.25, .5, inN.b)); gRim = 0.;
      ${rig ? rig.body + rig.pre : ''}`,
    fRough: `float roughnessFactor = clamp(${(o.rough ?? 0.6).toFixed(2)} + (inW - .5) * .4 + inS * .2 + (.5 - inN.b) * .6, .2, 1.);`,
    fNormalPost: nrm ? '{ vec2 q = (inN.xy * 2. - 1.) * 1.2; normal = normalize((viewMatrix * vec4(normalize(vec3(q.x, 1., q.y)), 0.)).xyz); }' : '',
    fPre: rig ? rig.post : '',
  });
  const g = new THREE.CircleGeometry(r, 64).rotateX(-Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.receiveShadow = true; S.trash.push(g); S.root.add(mesh); return mesh;
}
