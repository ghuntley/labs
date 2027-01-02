// A packed mass of distant spectators, about sixty triangles each, drawn in one call behind the nearer crowd.
import * as THREE from '../../../vendor/three.module.min.js';
import { rng } from '../../../core/math.js';

// One seated (or standing) figure facing +Z. aPart: 0 cloth, 1 skin, 2 hair, 3 arms.
function figure(seated) {
  const P = [], N = [], K = [], I = [];
  const add = (g, part, x, y, z) => {
    g.translate(x, y, z); const b = P.length / 3, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); K.push(part); }
    for (const i of g.index.array) I.push(b + i);
  };
  const y = seated ? 0.45 : 0.85;
  add(new THREE.CylinderGeometry(0.2, 0.17, 0.55, 6, 1, true).scale(1, 1, 0.65), 0, 0, y + 0.27, 0);
  add(new THREE.SphereGeometry(0.2, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.1, 0.5, 0.65), 0, 0, y + 0.54, 0);
  add(new THREE.SphereGeometry(0.12, 6, 4).scale(0.9, 1.1, 1), 1, 0, y + 0.76, 0.01);
  add(new THREE.SphereGeometry(0.135, 6, 2, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateX(-0.35), 2, 0, y + 0.78, -0.01);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.045, 0.45, 4, 1, true).translate(0, -0.22, 0), 3, s * 0.25, y + 0.52, 0);
  if (!seated) add(new THREE.CylinderGeometry(0.17, 0.2, 0.85, 6, 1, true).scale(1, 1, 0.65), 0, 0, 0.42, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
  return { g, y: y + 0.52 };
}

// spots: [[x, y, z, yaw]]. Returns { object, excite(0..1) }.
export function mass(S, spots, o = {}) {
  const { g, y } = figure(o.seated !== false), n = spots.length, r = rng(o.seed || 5);
  const A = new Float32Array(n * 4), C = new Float32Array(n * 4), H = new Float32Array(n * 4);
  const cloth = (o.cloth || ['#6a4a3a', '#4a5a6a', '#7a3a3a', '#5a5a3a', '#6a4a5a', '#8a6a40']).map(c => new THREE.Color(c)), hair = (o.hair || ['#2a1c14', '#4a3020', '#6a4a2a', '#8a6a40', '#6a6460', '#1a1410']).map(c => new THREE.Color(c));
  spots.forEach(([x, yy, z, yaw = 0], i) => {
    const c = r.pick(cloth), h = r.pick(hair), k = r.range(0.7, 1.1) * (o.k ?? 1);
    A.set([x, yy, z, yaw], i * 4); C.set([c.r * k, c.g * k, c.b * k, r()], i * 4); H.set([h.r * k, h.g * k, h.b * k, r.range(0.9, 1.1)], i * 4);
  });
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 4)); g.setAttribute('iH', new THREE.InstancedBufferAttribute(H, 4)); g.instanceCount = n;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9 }), u = { uEx: { value: 0 }, uMk: { value: o.k ?? 1 } };
  if (S.R.patch) {
    const rig = S.rig;
    S.R.patch(m, {
      key: 'qmass' + (rig?.key || '') + (o.seated === false ? 's' : ''), uniforms: { ...u, ...(rig?.u || {}) },
      vHead: 'attribute float aPart; attribute vec4 iA, iC, iH; uniform float uEx, uMk; varying vec3 vMc;',
      vBegin: `{ float ph = iC.w * 40.; float ex = uEx * step(.25, fract(iC.w * 7.));
        vec3 p = transformed;
        if (aPart > 2.5) { float s = sign(p.x); vec3 sh = vec3(s * .25, ${y.toFixed(2)}, 0.); vec3 q = p - sh; float a = ex * (2.5 + .3 * sin(uTime * 9. + ph)) + .25;
          q.xy = mat2(cos(a * s), sin(a * s), -sin(a * s), cos(a * s)) * q.xy; p = sh + q; }
        p.y += ex * abs(sin(uTime * 7. + ph)) * .12; p.x += sin(uTime * 1.3 + ph) * .02 * p.y;
        p *= iH.w; float c = cos(iA.w), s = sin(iA.w);
        transformed = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z) + iA.xyz;
        vNormal = normalize(normalMatrix * vec3(c * normal.x + s * normal.z, normal.y, -s * normal.x + c * normal.z));
        vec3 skin = mix(vec3(.62, .4, .28), vec3(.3, .17, .1), step(.8, fract(iC.w * 13.))) * uMk;
        vMc = aPart < .5 || aPart > 2.5 ? iC.rgb : aPart < 1.5 ? skin : iH.rgb; }`,
      fHead: `varying vec3 vMc; ${rig?.head || ''}`,
      fMap: `diffuseColor.rgb = vMc; gRim = .3; ${rig ? rig.body + rig.pre : ''}`,
      fPre: rig ? rig.post : '',
    });
  }
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'mass';
  S.root.add(mesh); S.trash.push(g, m);
  let to = 0; S.tick(dt => { u.uEx.value += (to - u.uEx.value) * Math.min(1, dt * 5); });
  return { object: mesh, excite(v) { to = v; } };
}

// Quiet the palest hair and cloth of a shared crowd so single heads do not glare out of a dim house.
export function mellow(c, k = 1) {
  c?.object?.traverse(n => {
    const A = n.geometry?.attributes; if (!A?.aT4 || !A.aT1) return;
    if (A.aCCol && A.aPart && n.parent === c.object) { // fixed pale trims such as ruffs
      const src = A.aCCol, d = new Float32Array(src.count * 3);
      for (let i = 0; i < src.count; i++) { const r = src.getX(i), g = src.getY(i), b = src.getZ(i), l = Math.max(r, g, b), f = A.aPart.getY(i) < 0.5 && l > 0.3 ? 0.3 / l : 1; d[i * 3] = r * f; d[i * 3 + 1] = g * f * (f < 1 ? 0.92 : 1); d[i * 3 + 2] = b * f * (f < 1 ? 0.8 : 1); }
      n.geometry.setAttribute('aCCol', new THREE.BufferAttribute(d, 3));
    }
    for (const [a, cap] of [[A.aT4, 0.16], [A.aT1, 0.3], [A.aT2, 0.25]]) {
      if (!a) continue;
      for (let i = 0; i < a.count; i++) { const o = i * a.itemSize, d = a.array, l = Math.max(d[o], d[o + 1], d[o + 2]), f = (l > cap ? (cap + (l - cap) * 0.25) / l : 1) * k; d[o] *= f; d[o + 1] *= f; d[o + 2] *= f; }
      a.needsUpdate = true;
    }
  });
  return c;
}
