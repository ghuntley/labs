// The Construct armoury: two endless rows of racking packed with guns. Bays near the lens are real
// geometry, instanced per kind of gun; the rest are pictures of the same bays. While the rows rush in
// they smear along their length.
import { THREE, load, texture, rich, bare } from './kit.js';
import { BAY, fill, bays, hasShelf, hasBoard } from '../armoury.js';

const FAR = 70;   // bays each way
const meshOf = o => { let m = null; o?.traverse(c => { if (!m && c.isMesh) m = c; }); return m; };

// Everything needed to draw any bay.
async function prepare(R) {
  const [M, tex] = await Promise.all([load(R, 'racks'), texture(R, 'racks_c', true, true)]);
  const hi = rich(R), kinds = {};
  for (const n in M.parts) {
    const a = meshOf(M.parts[n]), c = meshOf(M.coarse[n]) || a; if (!a) continue;
    const mat = a.material.clone();
    if (/gloss/.test(mat.name)) mat.roughness *= 1.6;
    mat.userData.finish = false;
    kinds[n] = { hi: a.geometry, lo: c.geometry, mat };
  }
  return { kinds, tex, hi, lists: new Map() };
}

const _m = new THREE.Matrix4(), _t = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const bayMatrix = (b, out) => out.makeRotationY(-b.side * Math.PI / 2).setPosition(b.side * BAY.x, 0, b.z);
function contents(S, b) {
  const key = b.kind + ':' + b.seed; let L = S.lists.get(key);
  if (!L) {
    L = [{ n: 'frame', m: new THREE.Matrix4() }];
    if (hasShelf(b.kind)) L.push({ n: 'shelf', m: new THREE.Matrix4() });
    if (hasBoard(b.kind)) L.push({ n: 'board', m: new THREE.Matrix4() });
    for (const it of fill(b.kind, b.seed)) {
      const s = it.s || 1;
      L.push({ n: it.gun, back: !!it.back, m: new THREE.Matrix4().compose(_p.set(it.x, it.y, it.z), _q.setFromEuler(_e.set(it.tilt || 0, it.yaw, it.roll || 0, 'XZY')), _s.set(s, s, s)) });
    }
    S.lists.set(key, L);
  }
  return L;
}

// Cards for every bay, with a second, dimmer rank behind so that the rows read as deep. `smear` blurs them along the row.
function cards(S, list, gain) {
  const pos = [], uv = [], cell = [], idx = [], h = BAY.w / 2.4; let i = 0;
  for (const b of list) for (const rank of [1, 0]) {
    const k = rank ? (b.kind + 1) % 2 : b.kind, cx = (k % 2) * 0.5, cy = (k >> 1) * 0.5, x = b.side * (BAY.x + (rank ? 0.9 : 0.05));
    for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(x, v * 2.4, b.z + (rank ? 0.7 : 0) + u * b.side * BAY.w / 2); uv.push(u * 0.5 + 0.5, v); cell.push(cx, cy, rank); }
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3); i += 4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('cell', new THREE.Float32BufferAttribute(cell, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: S.tex }, smear: { value: 0 }, gain: { value: gain }, span: { value: h }, hole: { value: new THREE.Vector2(1, 0) }, fogK: { value: 0.01 }, front: { value: -1e4 } },
    vertexShader: `attribute vec3 cell; varying vec2 vU; varying vec3 vC; varying vec3 vP; varying float vD;
      void main(){ vU = uv; vC = cell; vP = position; vec4 mv = modelViewMatrix*vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; uniform float smear, gain, span, fogK, front; uniform vec2 hole; varying vec2 vU; varying vec3 vC; varying vec3 vP; varying float vD;
      vec4 tap(float u, float bias){ return texture2D(map, vC.xy + vec2(0.25 + (fract(u)-0.5)*span*0.5, (1.-vU.y)*0.498+0.001), bias); }
      float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
      float n1(float x, float s){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(h1(i+s*17.3), h1(i+1.+s*17.3), f); }
      float n2(vec2 p){ float i = floor(p.y), f = fract(p.y); f = f*f*(3.-2.*f); return mix(n1(p.x, i), n1(p.x, i+1.), f); }
      float sq(float v){ return v*v; }
      void main(){
        if (vP.z < front) discard;
        if (vC.z > 0.5 && (smear > 0. || front > -1e3)) discard;
        if (smear <= 0. && vC.z < 0.5 && vP.z > hole.x && vP.z < hole.y) discard;
        vec4 c;
        if (smear > 0. && front < -1e3) {
          // Rushing past the lens: ranks of guns drawn out into streaks, ghosts of the uprights, light through the gaps.
          float z = vP.z, y = vP.y, L = 0.1 + smear*1.0;
          float post = abs(fract(z/1.8+0.5)-0.5)*1.8;
          float ghost = exp(-post*post/(0.002+L*L*0.04));
          float band = smoothstep(0.05, 0.15, y)*(1.-smoothstep(2.25, 2.32, y));
          // ranks of guns, each rank with its own rhythm along the row
          float tier = floor(y/0.55), ty = fract(y/0.55);
          float guns = n1(z/(0.07+L*0.25), tier*3.1);
          float clump = n1(z/(0.25+L*0.6)+5., tier*7.7);
          float prof = smoothstep(0.0, 0.1, ty)*(1.-smoothstep(0.75, 1.0, ty));
          float row = floor(y*220.);
          float fine = n2(vec2(z/(L*1.4), y*260.))*0.5 + n1(z/(L*(0.5+h1(row)*2.)), row+40.)*0.5;
          float mid = n2(vec2(z/(L*1.1)+3., y*70.));
          float rail = exp(-sq((ty-0.06)/0.03));
          float dens = guns*0.4 + clump*0.5 + mid*0.3 + prof*0.3 + rail*0.5 + ghost*0.6 + (fine-0.5)*0.3;
          float cover = smoothstep(0.42, 0.8, dens);
          float glint = smoothstep(0.62, 0.95, fine*0.65+mid*0.5);
          float body = 0.004 + 0.02*mid*guns + 0.2*glint*(0.3+guns) + 0.06*rail*fine + 0.03*ghost*fine;
          c = vec4(vec3(body*0.95, body, body*1.05)/gain, band*(0.72+0.28*cover));
        }
        else if (smear > 0.) { c = vec4(0.); float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453);
          for (int i = 0; i < 16; i++) { float w = 1. - abs((float(i)+0.5)/8.-1.)*0.8; vec4 t = tap(vU.x + ((float(i)+j)/16.-0.5)*smear, 0.5); c += vec4(t.rgb*t.a, t.a)*w; }
          c /= 9.6; c.rgb /= max(c.a, 1e-3); if (c.a < 0.02) discard; }
        else { c = tap(clamp(vU.x, 0.001, 0.999), 0.); if (c.a < 0.4) discard; c.a = 1.; }
        float f = 1. - exp(-max(vD-20., 0.)*fogK);
        vec3 col = c.rgb*gain*(vC.z > 0.5 ? 1.6 : 1.);
        if (vC.z > 0.5) f = max(f, 0.06);
        gl_FragColor = vec4(mix(col, vec3(2.5), f), c.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide, transparent: true, depthWrite: true,
  });
  m.userData.atmosphere = false;
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.noAO = true; mesh.userData.reactive = false;
  return mesh;
}

export async function armoury(V) {
  const R = V.R, q = R.q, S = await prepare(R), g = new THREE.Group();
  const all = [...bays(-1, -FAR, FAR), ...bays(1, -FAR, FAR)];
  const gain = bare(R) ? 1 : 1.5;
  const far = { '-1': cards(S, all.filter(b => b.side < 0), gain), 1: cards(S, all.filter(b => b.side > 0), gain) };
  g.add(far[-1], far[1]);

  // Real bays around the lens, refilled when it moves on.
  const reach = S.hi ? 4 : [1, 2, 3, 3, 4][q.detail] ?? 3, fine = 1, deep = S.hi ? 2 : q.detail > 1 ? 1 : -1;
  const pools = {}, solid = new THREE.Group(); g.add(solid);
  const pool = (n, lod) => {
    const k = n + lod; if (pools[k]) return pools[k];
    const K = S.kinds[n]; if (!K) return null;
    const cap = (reach * 2 + 1) * 2 * (/frame|shelf|board/.test(n) ? 1 : 40);
    const im = new THREE.InstancedMesh(K[lod], K.mat, cap); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = false;
    solid.add(im); return (pools[k] = im);
  };
  let at = null, only = 0;
  function refill(c) {
    at = c;
    for (const k in pools) pools[k].count = 0;
    for (const b of all) {
      const d = Math.abs(b.i - c); if (d > reach || (only && b.side !== only)) continue;
      bayMatrix(b, _m);
      for (const it of contents(S, b)) {
        if (it.back && d > deep) continue;
        const im = pool(it.n, S.hi && d <= fine && !it.back ? 'hi' : 'lo'); if (!im || im.count >= im.instanceMatrix.count) continue;
        im.setMatrixAt(im.count++, _t.multiplyMatrices(_m, it.m));
      }
    }
    for (const k in pools) { pools[k].instanceMatrix.needsUpdate = true; pools[k].visible = pools[k].count > 0; }
    for (const s of [-1, 1]) far[s].material.uniforms.hole.value.set((c - reach) * BAY.w, (c + reach + 1) * BAY.w);
  }

  let lastZ = null, speed = 0;
  g.userData.update = (dt, d, pr) => {
    const z = pr ? pr.pos[2] : 0;
    if (lastZ !== null && dt > 0) { const v = Math.min(120, Math.abs(z - lastZ) / dt); speed += (v - speed) * Math.min(1, dt * 12); }
    if (pr?.state > 0.5) speed = 0;
    lastZ = z;
    const rush = !(pr?.state > 0.5);
    // `only` keeps one row for a shot taken from outside the aisle.
    const o = d?.only || 0; if (o !== only) { only = o; at = null; }
    solid.visible = !rush;
    for (const s of [-1, 1]) {
      const u = far[s].material.uniforms; far[s].visible = !o || o === s;
      u.smear.value = rush ? Math.min(d?.front ? 0.12 : 0.3, Math.max(0.01, speed * 0.008)) : 0; u.front.value = d?.front ? 0 : -1e4; u.fogK.value = d?.front ? 0.002 : 0.01;
    }
    if (!rush) {
      const c = Math.max(-FAR + reach, Math.min(FAR - reach - 1, Math.floor((V.camera.position.z - z) / BAY.w)));
      if (at !== c) refill(c);
    }
  };
  return g;
}
