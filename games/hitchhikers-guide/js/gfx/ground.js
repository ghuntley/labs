// Terrain, water and wind-blown grass.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch, U, settings, noiseTexture, reliefOf, gainFor as gain } from './materials.js';
import { ALBEDO } from './baked.js';
import { rng } from '../util.js';


// A grid that is dense near the focus path and sparse toward the horizon.
// `far` is an aerial texture that takes over in the distance; `forest` darkens far slopes into canopy.
export async function terrain({ height, cx = 0, cz = 0, size = 1600, inner = 120, innerZ = inner, n = 160, a = 'grass', b = 'soil', rock = 'rock', far = 'aerial', tintA, tintB, tintR, scale = 1, mask, snow = 0, forest = 0, forestC = [0.05, 0.09, 0.03], slope: sl = 0.8, farAt = 1, metal = 0, gloss = 0, relief = 1 }) {
  const det = settings.detail, tier = settings.pom, nm = det || tier > 0, ha = reliefOf(a), hb = reliefOf(b);
  const march = tier > 0 && ha > 0 && relief > 0, steps = [0, 6, 10, 20, 28][tier], reach = [0, 8, 14, 26, 36][tier];
  const [ha_, hb_] = march ? await Promise.all([tex(`tex/${a}_h.webp`, { srgb: false }), tex(`tex/${hb ? b : a}_h.webp`, { srgb: false })]) : [];
  const [ta, tb, tr, tf, na, nr] = await Promise.all([tex(`tex/${a}.webp`), tex(`tex/${b}.webp`), tex(`tex/${rock}.webp`), tex(`tex/${far}.webp`), nm ? tex(`tex/${a}_n.webp`, { srgb: false }) : null, nm ? tex(`tex/${rock}_n.webp`, { srgb: false }) : null]);
  const N = det ? n : Math.round(n * 0.6);
  const warp = (t, inn) => { const s = Math.sign(t), u = Math.abs(t); return s * (u < 0.6 ? (u / 0.6) * inn : inn + ((u - 0.6) / 0.4) ** 2.2 * (size - inn)); };
  const cnt = (N + 1) * (N + 1), P = new Float32Array(cnt * 3), Mk = new Float32Array(cnt * 2);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = cx + warp(i / N * 2 - 1, inner), z = cz + warp(j / N * 2 - 1, innerZ), k = j * (N + 1) + i;
    P[k * 3] = x; P[k * 3 + 1] = height(x, z); P[k * 3 + 2] = z; Mk[k * 2] = mask ? mask(x, z) : -1;
  }
  // hollows hold shadow, crests catch light
  const H = (i, j) => P[(Math.min(N, Math.max(0, j)) * (N + 1) + Math.min(N, Math.max(0, i))) * 3 + 1];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const k = j * (N + 1) + i, step = Math.abs(warp(Math.min(1, (i + 1) / N * 2 - 1), inner) - warp(i / N * 2 - 1, inner)) || 1;
    let c = 0; for (const r of [2, 6]) c += ((H(i - r, j) + H(i + r, j) + H(i, j - r) + H(i, j + r)) / 4 - P[k * 3 + 1]) / (step * r);
    Mk[k * 2 + 1] = Math.min(1.15, Math.max(0.55, 1 - c * 1.6));
  }
  const I = new Uint32Array(N * N * 6); let o = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; I.set([k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2], o); o += 6; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('mask', new THREE.BufferAttribute(Mk, 2)); g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeVertexNormals();
  const c = (t, nme) => (Array.isArray(t) ? new THREE.Color(...t) : new THREE.Color(t ?? 0xffffff)).multiplyScalar(gain(nme));
  const avg = nme => new THREE.Vector3(...ALBEDO[nme]);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: metal });
  patch(mat, 'terrain' + (det ? 'd' : nm ? 'n' : '') + (march ? steps : ''), {
    uniforms: { tHA: { value: ha_ || null }, tHB: { value: hb_ || null }, uRel: { value: new THREE.Vector3((ha || 0) * 1.6 * relief, (hb || ha || 0) * 1.6 * relief, gloss) }, tA: { value: ta }, tB: { value: tb }, tR: { value: tr }, tF: { value: tf }, tNA: { value: na }, tNR: { value: nr }, cA: { value: c(tintA, a) }, cB: { value: c(tintB, b) }, cR: { value: c(tintR, rock) },
      mA: { value: avg(a) }, mB: { value: avg(b) }, mR: { value: avg(rock) }, mF: { value: avg(far) }, cF: { value: new THREE.Color(...forestC) },
      uTS: { value: new THREE.Vector4(0.28 / scale, snow, forest, sl) }, uFar: { value: farAt } },
    vhead: 'attribute vec2 mask; varying vec2 vMask; varying vec3 vWN;',
    vbegin: 'vMask = mask; vWN = normal;',
    fhead: `uniform sampler2D tA,tB,tR,tF,tNA,tNR; uniform vec3 cA,cB,cR,cF,mA,mB,mR,mF; uniform vec4 uTS; uniform float uFar; varying vec2 vMask; varying vec3 vWN; uniform sampler2D tHA, tHB; uniform vec3 uRel;
${det ? '#define TDET' : ''}
${nm ? '#define TNM' : ''}
${march ? `#define TPOM ${steps}` : ''}
      float lum(vec3 c){ return dot(c, vec3(.3,.6,.1)); }
      #ifndef TDET
      vec3 tap(sampler2D t, vec2 uv, vec3 m){ return texture2D(t,uv).rgb; }
      #else
      vec3 tap(sampler2D t, vec2 uv, vec3 m){ vec3 a=texture2D(t,uv).rgb; vec3 b=texture2D(t,mat2(.8,.6,-.6,.8)*uv*.23+.37).rgb; return a*mix(vec3(1.), b/max(m,.02), .45); }
      #endif
`,
    map: `
      vec3 wn = normalize(vWN); float dist = length(vW - cameraPosition); float far = smoothstep(25.*uFar, 180.*uFar, dist);
      vec2 uv = vW.xz * uTS.x;
      float nz = texture2D(uNoise, vW.xz*.011).r, nz2 = texture2D(uNoise, vW.xz*.09).g, big = texture2D(uNoise, vW.xz*.0017+.3).r;
      float mk = vMask.x < -.5 ? smoothstep(.42,.62,nz) : vMask.x;
      mk = smoothstep(.3,.7, mk + (nz2-.5)*.5);
      vec2 tdx = dFdx(uv), tdy = dFdy(uv); float tcav = 1., tsh = 1.;
      #ifdef TPOM
      float tk = (1.-smoothstep(${(reach * 0.6).toFixed(1)}, ${reach.toFixed(1)}, dist)) * smoothstep(.7, .9, wn.y);
      if (tk > .01) {
        vec3 V = (cameraPosition - vW) / dist; float dep = mix(uRel.x, uRel.y, mk) * tk;
        float lod = max(0., log2(max(length(tdx), length(tdy))*512.));
        vec2 dir = -V.xz / max(V.y, .15) * dep; float n = mix(float(TPOM), 4., V.y); float st = 1./n, d = 0., pg = 1., g = 0.;
        for (int i = 0; i <= TPOM; i++) {
          if (float(i) > n) break; d = st*float(i); vec2 q = uv + dir*d;
          float h = mix(textureLod(tHA, q, lod).r, textureLod(tHB, q*1.13, lod).r, mk);
          g = 1.-h-d; if (g <= 0.) break; pg = g;
        }
        if (d > 0.) d -= st*(1.-pg/max(pg-g, 1e-4));
        uv += dir*d;
        float h0 = mix(textureLod(tHA, uv, lod).r, textureLod(tHB, uv*1.13, lod).r, mk);
        tcav = mix(1., .65+.35*smoothstep(0.,.8,h0), tk);
        #if TPOM > 12
        vec3 Lw = inverseTransformDirection(uSunV, viewMatrix);
        if (Lw.y > .05) { vec2 ld = Lw.xz/max(Lw.y,.2)*dep; float o = 0.;
          for (int i = 1; i <= 6; i++) { float t = float(i)/6.*d; o = max(o, (textureLod(tHA, uv+ld*t, lod+1.).r - (h0+t))*5.); }
          tsh = 1.-saturate(o)*.6*tk; }
        #endif
      }
      #endif
      float slope = (1.-smoothstep(uTS.w-.16, uTS.w+.04, wn.y + (nz2-.5)*.15 + (nz-.5)*.12));
      // aerial detail, as a ratio around the mean colour
      float aer = lum(texture2D(tF, vW.xz*.012).rgb)/lum(mF)*.6 + lum(texture2D(tF, vW.xz*.0021+.5).rgb)/lum(mF)*.4;
      aer = clamp(mix(1., aer, .75), .4, 1.8);
      vec3 gcol = mix(tap(tA,uv,mA)*cA, tap(tB,uv*1.13,mB)*cB, mk);
      gcol = mix(gcol, mix(mA*cA, mB*cB, mk)*aer*mix(vec3(1.08,1.,.85), vec3(.85,1.05,.95), big), far*.85);
      float canopy = uTS.z*smoothstep(.45,.6, texture2D(uNoise, vW.xz*.0031+.7).g + (nz-.5)*.3)*far;
      if (canopy > .01) gcol = mix(gcol, cF*(.5+aer*.5)*(.6+.8*texture2D(uNoise, vW.xz*.05).b), canopy);
      vec2 bw = pow(abs(wn.xz)+1e-3, vec2(4.)); bw /= bw.x+bw.y;
      float rs = uTS.x*mix(.35,.06,far);
      vec2 ruv = (bw.x > bw.y ? vW.zy : vW.xy) * uTS.x*.35;
      if (slope > .01) {
        vec3 rc = texture2D(tR, vW.zy*rs).rgb*bw.x + texture2D(tR, vW.xy*rs+.3).rgb*bw.y;
        #ifdef TDET
        rc *= mix(vec3(1.), (texture2D(tR, vW.zy*rs*.21).rgb*bw.x + texture2D(tR, vW.xy*rs*.21).rgb*bw.y)/max(mR,.02), .6);
        #endif
        rc *= .85+.3*texture2D(uNoise, vec2(vW.x*.004+vW.z*.004, vW.y*.02)).g;
        gcol = mix(gcol, rc*cR, slope);
      }
      gcol *= (.85 + .3*texture2D(uNoise, vW.xz*.0023).b) * vMask.y;
      if (uTS.y > 0.) gcol = mix(gcol, vec3(.85,.88,.95)*(.8+.2*aer), smoothstep(uTS.y, uTS.y+60., vW.y + nz*80. + (aer-1.)*60.) * smoothstep(.45,.75,wn.y));
      diffuseColor.rgb = gcol * (1.-uWet*.35);`,
    rough: `#ifdef TNM
      vec3 tn = mix(texture2D(tNA,uv).xyz, texture2D(tNR,ruv).xyz, slope); roughnessFactor = mix(.95, tn.b, .6); nT = tn;
      #endif
      roughnessFactor = mix(roughnessFactor, .25 + .2*nz2, uRel.z);`,
    light: 'reflectedLight.directDiffuse *= tsh*mix(1.,tcav,.5); reflectedLight.directSpecular *= tsh; reflectedLight.indirectDiffuse *= tcav;',
    normal: `#ifdef TNM
      vec2 dn = (nT.xy*2.-1.) * (1.-far*.8);
      vec2 e = vec2(.004,0.); vec2 q = vW.xz*.006;
      vec2 relief = vec2(texture2D(uNoise,q+e.xy).r-texture2D(uNoise,q-e.xy).r, texture2D(uNoise,q+e.yx).r-texture2D(uNoise,q-e.yx).r)*far*(1.5+slope*3.);
      vec3 pw = slope > .5 ? (bw.x>bw.y ? vec3(0.,dn.y,dn.x) : vec3(dn.x,dn.y,0.)) : vec3(dn.x,0.,-dn.y);
      normal = normalize((viewMatrix*vec4(normalize(wn+pw*.9-vec3(relief.x,0.,relief.y)),0.)).xyz);
      #endif`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.userData.own = true; mesh.userData.ownMat = true;
  return mesh;
}

export function water({ y = 0, size = 6000, color = 0x0a2a30, shallow = 0x1a6a70, wave = 0.3, chop = 1, flow = [0, 0], x = 0, z = 0, w, d, opacity = 1, sky, R }) {
  const L = R.env.L, o = R.env.o;
  const mat = new THREE.ShaderMaterial({
    transparent: opacity < 1, depthWrite: opacity >= 1,
    uniforms: {
      uTime: U.uTime, tNoise: { value: noiseTexture() }, uDeep: { value: new THREE.Color(color) }, uShal: { value: new THREE.Color(shallow) },
      uSunD: { value: R.sunDir }, uSunC: { value: L.sun.clone().multiplyScalar(R.sun.intensity) },
      uHor: { value: new THREE.Color(sky ?? o.fog ?? L.hor) }, uZen: { value: L.zen.clone().multiplyScalar(1.2) },
      uP: { value: new THREE.Vector4(wave, chop, flow[0], flow[1]) }, uOp: { value: opacity },
    },
    vertexShader: `varying vec3 vW; uniform float uTime; uniform vec4 uP;
      float wv(vec2 p){ return sin(p.x*.11+uTime*1.1)*.5+sin(p.y*.17+p.x*.05+uTime*1.4)*.35+sin((p.x-p.y)*.31+uTime*2.1)*.15; }
      void main(){ vec4 w=modelMatrix*vec4(position,1.); float f=1.-smoothstep(200.,900.,length(w.xz-cameraPosition.xz)); w.y+=wv(w.xz)*uP.x*f; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; uniform float uTime,uOp; uniform sampler2D tNoise; uniform vec3 uDeep,uShal,uSunD,uSunC,uHor,uZen; uniform vec4 uP;
      float h(vec2 p){ vec2 f=uP.zw*uTime; return texture2D(tNoise,p*.021+f*.021+uTime*.006).r + texture2D(tNoise,p*.067-f*.05+vec2(-uTime*.011,uTime*.008)).g*.6 + texture2D(tNoise,p*.23+f*.2+uTime*.02).b*.3; }
      void main(){
        vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
        float e=.35+dist*.01; vec2 p=vW.xz;
        float c=h(p); vec2 g=vec2(h(p+vec2(e,0.))-c, h(p+vec2(0.,e))-c)/e;
        float k=uP.y*2.2/(1.+dist*.012);
        vec3 n=normalize(vec3(-g.x*k,1.,-g.y*k));
        float fr=.02+.98*pow(1.-clamp(dot(n,V),0.,1.),5.);
        vec3 R=reflect(-V,n); R.y=abs(R.y);
        vec3 refl=mix(uHor,uZen,pow(clamp(R.y,0.,1.),.5));
        float amb=dot(uHor,vec3(.33))*1.2+.03;
        vec3 body=mix(uDeep,uShal,clamp(c*.6-.2+ (vW.y)*.1,0.,1.))*(amb+uSunC*.12*max(uSunD.y,0.));
        float sp=pow(max(dot(R,uSunD),0.),mix(600.,120.,clamp(dist/800.,0.,1.)));
        vec3 col=mix(body,refl,fr)+uSunC*min(sp*8.,30.);
        col+=vec3(.8)*smoothstep(1.45,1.9,c+vW.y*.1)*step(1.,uP.x)*amb*.35;
        gl_FragColor=vec4(col,mix(uOp,1.,fr));
      }`,
  });
  const seg = wave > 0.5 ? 160 : 1;
  const g = new THREE.PlaneGeometry(w || size, d || size, seg, seg).rotateX(-Math.PI / 2);
  if (seg > 1) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * (Math.abs(v) / (size / 2)) ** 2.5 * size / 2; p.setX(i, f(p.getX(i))); p.setZ(i, f(p.getZ(i))); } }
  const mesh = new THREE.Mesh(g, mat); mesh.position.set(x, y, z); mesh.userData.own = mesh.userData.ownMat = true; mesh.frustumCulled = false;
  mesh.userData.follow = seg > 1;
  return mesh;
}

// Instanced blades wrapped around the camera on the GPU. `heightTex` lets them sit on the terrain.
export function grass({ density = 1, height, cx = 0, cz = 0, span = 256, spanZ = span, color = 0x4a6a20, tip = 0xa0a050, tall = 0.6, radius = 30, mask, wind = 1, root = 0.25 }) {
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
  const uni = { tH: { value: ht }, uBox: { value: new THREE.Vector4(cx, cz, span, spanZ) }, uG: { value: new THREE.Vector4(radius, tall, wind, root) }, uC1: { value: new THREE.Color(color) }, uC2: { value: new THREE.Color(tip) }, uCam: { value: new THREE.Vector3() } };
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
        vG=mix(uC1*uG.w,mix(uC1,uC2,off.w*.8+gust*.3),t)*(.7+.6*nz);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);');
  };
  mat.customProgramCacheKey = () => 'grass';
  const mesh = new THREE.Mesh(base, mat); mesh.frustumCulled = false; mesh.receiveShadow = true;
  mesh.userData.own = mesh.userData.ownMat = true; mesh.userData.tex = ht;
  mesh.onBeforeRender = (r_, s, cam) => { uni.uCam.value.setFromMatrixPosition(cam.matrixWorld); };
  return mesh;
}
