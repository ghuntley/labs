// Terrain, water and wind-blown grass.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch, U, settings, noiseTexture } from './materials.js';
import { ALBEDO } from './baked.js';
import { RELIEF } from '../surfaces.js';
import { rng } from '../util.js';

const gain = n => { const a = ALBEDO[n], l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1; return Math.min(2.2, Math.max(0.8, Math.sqrt(0.22 / l))); };

// A grid that is dense near the focus path and sparse toward the horizon.
export async function terrain({ height, cx = 0, cz = 0, size = 1600, inner = 120, innerZ = inner, n = 160, a = 'grass', b = 'dirt', rock = 'rock', tintA, tintB, tintR, scale = 1, mask, snow = 0 }) {
  const det = settings.detail;
  const nm = s => tex(`tex/${s}_n.webp`, { srgb: false });
  const steps = settings.relief && RELIEF[a] && RELIEF[b] ? Math.min(20, settings.relief) : 0, hm = s => (steps ? tex(`tex/${s}_h.webp`, { srgb: false }) : null);
  const [ta, tb, tr, na, nb, nr, ha, hb] = await Promise.all([tex(`tex/${a}.webp`), tex(`tex/${b}.webp`), tex(`tex/${rock}.webp`), nm(a), nm(b), nm(rock), hm(a), hm(b)]);
  const N = det ? n : Math.round(n * 0.6);
  const warp = (t, inn) => { const s = Math.sign(t), u = Math.abs(t); return s * (u < 0.6 ? (u / 0.6) * inn : inn + ((u - 0.6) / 0.4) ** 2.2 * (size - inn)); };
  const cnt = (N + 1) * (N + 1), P = new Float32Array(cnt * 3), Mk = new Float32Array(cnt);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = cx + warp(i / N * 2 - 1, inner), z = cz + warp(j / N * 2 - 1, innerZ), k = j * (N + 1) + i;
    P[k * 3] = x; P[k * 3 + 1] = height(x, z); P[k * 3 + 2] = z; Mk[k] = mask ? mask(x, z) : -1;
  }
  const I = new Uint32Array(N * N * 6); let o = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; I.set([k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2], o); o += 6; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('mask', new THREE.BufferAttribute(Mk, 1)); g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeVertexNormals();
  const c = (t, nme) => new THREE.Color(t ?? 0xffffff).multiplyScalar(gain(nme));
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  patch(mat, 'terrain' + (det ? 'd' : '') + steps, {
    uniforms: { tA: { value: ta }, tB: { value: tb }, tR: { value: tr }, tNA: { value: na }, tNB: { value: nb }, tNR: { value: nr }, cA: { value: c(tintA, a) }, cB: { value: c(tintB, b) }, cR: { value: c(tintR, rock) }, uTS: { value: new THREE.Vector2(0.28 / scale, snow) },
      ...(steps ? { tHA: { value: ha }, tHB: { value: hb }, uTR: { value: new THREE.Vector3(RELIEF[a] * 1.3, RELIEF[b] * 1.3, settings.reach * 0.8) } } : {}) },
    vhead: 'attribute float mask; varying float vMask; varying vec3 vWN;',
    vbegin: 'vMask = mask; vWN = normal;',
    fhead: `uniform sampler2D tA,tB,tR,tNA,tNB,tNR; uniform vec3 cA,cB,cR; uniform vec2 uTS; varying float vMask; varying vec3 vWN; 
${det ? '#define TDET' : ''}
${steps ? `#define TREL ${steps}.
uniform sampler2D tHA, tHB; uniform vec3 uTR;
float tDepth(vec2 uv, vec2 gx, vec2 gy, float mk, float D){
  float a = mk < .99 ? (1. - textureGrad(tHA, uv, gx, gy).r) * uTR.x : 0., b = mk > .01 ? (1. - textureGrad(tHB, uv * 1.13, gx, gy).r) * uTR.y : 0.;
  return mix(a, b, mk) / D;
}` : ''}
      #ifndef TDET
      vec3 tap(sampler2D t, vec2 uv, float far){ return texture2D(t,uv).rgb; }
#else
vec3 tap(sampler2D t, vec2 uv, float far){ vec3 a=texture2D(t,uv).rgb; vec3 b=texture2D(t,uv*.173+.37).rgb; return mix(a*(.65+.7*b/ max(textureLod(t,uv,9.).rgb,.02)), b, far*.7); }
#endif
`,
    map: `
      vec3 wn = normalize(vWN); float dist = length(vW - cameraPosition); float far = smoothstep(20., 160., dist);
      vec2 uv = vW.xz * uTS.x;
      float nz = texture2D(uNoise, vW.xz*.011).r, nz2 = texture2D(uNoise, vW.xz*.09).g;
      float mk = vMask < -.5 ? smoothstep(.42,.62,nz) : vMask;
      mk = smoothstep(.3,.7, mk + (nz2-.5)*.5);
      float slope = smoothstep(.82,.62, wn.y + (nz2-.5)*.15);
      float tCav = 1., tShade = 1.;
      #ifdef TREL
      {
        vec2 gx = dFdx(uv), gy = dFdy(uv);
        float D = max(uTR.x, uTR.y), live = (1. - smoothstep(uTR.z * .5, uTR.z, dist)) * (1. - slope);
        if (live > .01) {
          // where two grounds meet, the higher stones of each show through
          if (mk > .01 && mk < .99) { float ha = textureGrad(tHA, uv, gx, gy).r, hb = textureGrad(tHB, uv * 1.13, gx, gy).r; mk = mix(mk, smoothstep(.35, .65, mk + (hb - ha) * .5), live); }
          vec3 V = (vW - cameraPosition) / dist; float c = max(-dot(V, wn), .2);
          vec2 dir = (V - wn * dot(V, wn)).xz / c * D * uTS.x * live;
          float n = floor(mix(TREL, TREL * .4, c)), dz = 1. / n, z = 0., prev = 0., gap = 0.;
          prev = -tDepth(uv, gx, gy, mk, D);
          if (prev < -.002) for (int i = 1; i <= 20; i++) {
            if (float(i) > n) break;
            z = dz * float(i); gap = z - tDepth(uv + dir * z, gx, gy, mk, D);
            if (gap >= 0.) { z -= dz * gap / max(gap - prev, 1e-5); break; }
            prev = gap;
          }
          uv += dir * z;
          tCav = 1. - .4 * z * live;
          ${steps > 12 ? `vec3 Lw = inverseTransformDirection(uSunV, viewMatrix); float lc = dot(Lw, wn);
          if (z > .05 && lc > .05) {
            vec2 ld = (Lw - wn * lc).xz / max(lc, .15) * D * uTS.x; float occ = 0.;
            for (int i = 1; i <= 6; i++) { float up = z * float(i) / 6.; occ = max(occ, ((z - up) - tDepth(uv + ld * up, gx * 2., gy * 2., mk, D)) * (1. - float(i) / 8.)); }
            tShade = 1. - .7 * smoothstep(0., .25, occ) * live;
          }` : ''}
        }
      }
      #endif
      vec3 gcol = mix(tap(tA,uv,far)*cA, tap(tB,uv*1.13,far)*cB, mk);
      vec2 ruv = (abs(wn.x) > abs(wn.z) ? vW.zy : vW.xy) * uTS.x * .35;
      if (slope > .01) gcol = mix(gcol, tap(tR,ruv,far)*cR, slope);
      gcol *= .8 + .4*texture2D(uNoise, vW.xz*.0023).b;
      if (uTS.y > 0.) gcol = mix(gcol, vec3(.85,.88,.95), smoothstep(uTS.y, uTS.y+60., vW.y + nz*80.) * smoothstep(.5,.8,wn.y));
      diffuseColor.rgb = gcol * (1.-uWet*.35);`,
    rough: `vec3 tn = mix(mix(texture2D(tNA,uv).xyz, texture2D(tNB,uv*1.13).xyz, mk), texture2D(tNR,ruv).xyz, slope); roughnessFactor = mix(.95, tn.b, .6); nT = tn;`,
    normal: `
      vec2 dn = (nT.xy*2.-1.) * (1.-far*.8);
      vec3 pw = slope > .5 ? (abs(wn.x)>abs(wn.z) ? vec3(0.,dn.y,dn.x) : vec3(dn.x,dn.y,0.)) : vec3(dn.x,0.,dn.y);
      normal = normalize((viewMatrix*vec4(normalize(wn+pw*.9),0.)).xyz);`,
    pre: 'gShade = tShade; gShadeDir = uSunV;',
    light: 'reflectedLight.indirectDiffuse *= tCav; reflectedLight.indirectSpecular *= tCav; reflectedLight.directDiffuse *= mix(1., tCav, .5);',
  });
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.userData.own = true; mesh.userData.ownMat = true;
  return mesh;
}

// Water is a smooth dielectric lit like everything else. Where the scene's light comes from a
// stand-in room, or the place names a sky of its own, it mirrors that sky's gradient instead.
export function water({ y = 0, size = 6000, color = 0x0a2a30, shallow = 0x1a6a70, wave = 0.3, chop = 1, flow = [0, 0], x = 0, z = 0, w, d, opacity = 1, sky, R }) {
  const L = R.env.L, o = R.env.o, graded = sky !== undefined || !!o.ibl || !!o.noSky;
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.08, metalness: 0, ior: 1.33, specularIntensity: 0.6, transparent: opacity < 1, depthWrite: opacity >= 1, opacity });
  const uni = { uDeep: { value: new THREE.Color(color) }, uShal: { value: new THREE.Color(shallow) },
    uHor: { value: new THREE.Color(sky ?? o.fog ?? L.hor) }, uZen: { value: L.zen.clone().multiplyScalar(1.2) },
    uP: { value: new THREE.Vector4(wave, chop, flow[0], flow[1]) } };
  patch(mat, 'water' + (graded ? 'g' : ''), {
    uniforms: uni,
    vhead: `uniform vec4 uP;
      float wv(vec2 p){ return sin(p.x*.11+uTime*1.1)*.5+sin(p.y*.17+p.x*.05+uTime*1.4)*.35+sin((p.x-p.y)*.31+uTime*2.1)*.15; }`,
    vbegin: `{ vec2 wp = (modelMatrix * vec4(position, 1.)).xz; transformed.y += wv(wp) * uP.x * (1. - smoothstep(200., 900., length(wp - cameraPosition.xz))); }`,
    fhead: `uniform vec3 uDeep, uShal, uHor, uZen; uniform vec4 uP;
      float wh(vec2 p){ vec2 f=uP.zw*uTime; return texture2D(uNoise,p*.021+f*.021+uTime*.006).r + texture2D(uNoise,p*.067-f*.05+vec2(-uTime*.011,uTime*.008)).g*.6 + texture2D(uNoise,p*.23+f*.2+uTime*.02).b*.3; }`,
    map: `float wd = length(cameraPosition - vW), we = .35 + wd * .01; vec2 wq = vW.xz;
      float wc = wh(wq); vec2 wg = vec2(wh(wq + vec2(we, 0.)) - wc, wh(wq + vec2(0., we)) - wc) / we;
      float wk = uP.y * 2.2 / (1. + wd * .012);
      vec3 wn = normalize(vec3(-wg.x * wk, 1., -wg.y * wk));
      float foam = smoothstep(1.45, 1.9, wc + vW.y * .1) * step(1., uP.x);
      diffuseColor.rgb = mix(mix(uDeep, uShal, clamp(wc * .6 - .2 + vW.y * .1, 0., 1.)) * 1.6, vec3(.6), foam * .5);`,
    rough: 'roughnessFactor = mix(.07, .22, smoothstep(30., 800., wd)) + foam * .4;',
    normal: 'normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);',
    light: `// deep water swallows most of what falls on it
      reflectedLight.directSpecular = reflectedLight.directSpecular / (1. + reflectedLight.directSpecular * .6) * .7;
      reflectedLight.indirectSpecular *= .55;
      reflectedLight.directDiffuse *= .35; reflectedLight.indirectDiffuse *= .7;
      ${graded ? 'reflectedLight.indirectDiffuse = diffuseColor.rgb * (dot(uHor, vec3(.33)) * .75 + .02);' : ''}
      diffuseColor.a = mix(opacity, 1., .02 + .98 * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 5.));`,
  });
  if (graded) {
    const inner = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      inner(sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', `{ vec3 wr = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
        radiance += mix(uHor, uZen, pow(clamp(abs(wr.y), 0., 1.), .5)); }`);
    };
  }
  const seg = wave > 0.5 ? 160 : 1;
  const g = new THREE.PlaneGeometry(w || size, d || size, seg, seg).rotateX(-Math.PI / 2);
  if (seg > 1) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * (Math.abs(v) / (size / 2)) ** 2.5 * size / 2; p.setX(i, f(p.getX(i))); p.setZ(i, f(p.getZ(i))); } }
  const mesh = new THREE.Mesh(g, mat); mesh.position.set(x, y, z); mesh.userData.own = mesh.userData.ownMat = true; mesh.frustumCulled = false;
  mesh.userData.follow = seg > 1; mesh.receiveShadow = true;
  return mesh;
}

// Instanced blades wrapped around the camera on the GPU. `heightTex` lets them sit on the terrain.
export function grass({ density = 1, height, cx = 0, cz = 0, span = 256, spanZ = span, color = 0x4a6a20, tip = 0xa0a050, tall = 0.6, radius = 30, mask, wind = 1 }) {
  const count = Math.floor(90000 * density);
  if (!count) return null;
  const HW = 128, HD = Math.min(512, Math.round(128 * spanZ / span));
  const data = new Float32Array(HW * HD * 2);
  for (let j = 0; j < HD; j++) for (let i = 0; i < HW; i++) {
    const x = cx + (i / (HW - 1) - 0.5) * span, z = cz + (j / (HD - 1) - 0.5) * spanZ;
    data[(j * HW + i) * 2] = height(x, z); data[(j * HW + i) * 2 + 1] = mask ? mask(x, z) : 1;
  }
  const half = new Uint16Array(data.length); for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const ht = new THREE.DataTexture(half, HW, HD, THREE.RGFormat, THREE.HalfFloatType); ht.magFilter = ht.minFilter = THREE.LinearFilter; ht.needsUpdate = true;
  const base = new THREE.InstancedBufferGeometry();
  const w = 0.022;
  base.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, -w * 0.7, 0.5, 0, w * 0.7, 0.5, 0, 0, 1, 0], 3));
  base.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0.3, 0, 1, 0.3, 0, 1, 0.3, 0, 1, 0.3, 0, 1, 0.3], 3));
  base.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const r = rng(7), off = new Float32Array(count * 4);
  for (let i = 0; i < count * 4; i++) off[i] = r();
  base.setAttribute('off', new THREE.InstancedBufferAttribute(off, 4)); base.instanceCount = count;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
  const uni = { tH: { value: ht }, uBox: { value: new THREE.Vector4(cx, cz, span, spanZ) }, uG: { value: new THREE.Vector4(radius, tall, wind, 0) }, uC1: { value: new THREE.Color(color) }, uC2: { value: new THREE.Color(tip) }, uCam: { value: new THREE.Vector3() } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 off; uniform sampler2D tH, uNoise; uniform vec4 uBox, uG; uniform vec3 uC1,uC2,uCam,uPlayer; uniform float uTime; varying vec3 vG;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.,1.,0.);')
      .replace('#include <begin_vertex>', `
        float R2=uG.x*2.; vec2 cell=off.xy*R2; vec2 wp=uCam.xz+mod(cell-uCam.xz+uG.x,R2)-uG.x;
        vec2 huv=(wp-uBox.xy)/uBox.zw+.5; vec2 hm=texture2D(tH,huv).rg;
        float inside=step(0.,huv.x)*step(huv.x,1.)*step(0.,huv.y)*step(huv.y,1.);
        float d=length(wp-uCam.xz); float fade=(1.-smoothstep(uG.x*.6,uG.x,d))*inside*hm.y;
        float nz=texture2D(uNoise,wp*.02).r;
        float H=uG.y*(.5+off.w*.9)*(.6+nz*.8)*fade;
        float a=off.z*6.283; vec2 dir=vec2(cos(a),sin(a));
        float t=position.y;
        float gust=sin(uTime*1.7+wp.x*.15+wp.y*.11)*.5+.5; gust=gust*gust*.6+sin(uTime*3.1+off.z*40.)*.12+.15;
        vec2 bend=(vec2(.8,.5)*gust*uG.z+dir*.35)*t*t*H;
        vec2 away=wp-uPlayer.xz; float push=1.-smoothstep(.2,1.1,length(away)); bend+=normalize(away+1e-3)*push*t*H*.8;
        vec3 transformed=vec3(wp.x+dir.x*position.x*(1.+d*.05)*(.8+uG.y*.5)+bend.x, hm.x-.05+t*H*(1.-push*.4), wp.y+dir.y*position.x*(1.+d*.05)*(.8+uG.y*.5)+bend.y);
        vG=mix(uC1*.25,mix(uC1,uC2,off.w*.8+gust*.3),t)*(.7+.6*nz);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; uniform vec3 uSunV, uSunC;')
      // sunlight shining through the blades
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directDiffuse += vG * uSunC * pow(saturate(dot(-normalize(vViewPosition), uSunV)), 4.) * .12;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);');
  };
  mat.customProgramCacheKey = () => 'grass';
  const mesh = new THREE.Mesh(base, mat); mesh.frustumCulled = false; mesh.receiveShadow = true;
  mesh.userData.own = mesh.userData.ownMat = true; mesh.userData.tex = ht;
  mesh.onBeforeRender = (r_, s, cam) => { uni.uCam.value.setFromMatrixPosition(cam.matrixWorld); };
  return mesh;
}
