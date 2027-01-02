// Development head for the face harness. Stands in for a cast figure: applies figure.face and figure.gaze.
import * as THREE from '../runtime/three.gl.js';
import { Figure, mannequin } from '../runtime/core/figure.js';
import { BONE } from '../runtime/core/rig.js';

const EYE = ['eyeWide', 'eyeSquint', 'cheekSquint'];

export async function devHead(engine, name = 'm', base = '/lib/face/') {
  const A = engine.assets, p = s => `${base}${name}${s}`;
  const [pk, alb, nrm, msk, wr, eye, lash, hairT] = await Promise.all([A.pack(p('.bin')), A.texture(p('_a.webp'), { repeat: false }),
    A.texture(p('_n.webp'), { srgb: false, repeat: false }), A.texture(p('_m.webp'), { srgb: false, repeat: false }), A.texture(p('_w.webp'), { srgb: false, repeat: false }),
    A.texture(p('_e.webp'), { repeat: false }), A.texture(p('_l.webp'), { repeat: false }), A.texture(base + 'hair.webp', { repeat: false })]);
  const M = pk.meta, a = pk.arrays;
  const joints = Float32Array.from(mannequin().joints);
  ['neck', 'head', 'eyeL', 'eyeR'].forEach((b, i) => joints.set(M.joints[i], BONE[b] * 3));
  const f = new Figure({ id: 'dev-' + name, joints, meta: { sex: name, face: { kind: 'human', speech: 'shapes', lids: 'face', calRev: M.calRev || 1 } } });
  f.shapes = new Set(Object.keys(M.morphs).filter(k => !M.correctives[k]));

  // ---- geometry, morphed and skinned on the CPU
  const nv = M.nv, nr = a.src.length, src = a.src;
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3);
  const g = new THREE.BufferGeometry();
  const gp = new THREE.BufferAttribute(new Float32Array(nr * 3), 3).setUsage(THREE.DynamicDrawUsage), gn = new THREE.BufferAttribute(new Float32Array(nr * 3), 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', gp); g.setAttribute('normal', gn); g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2)); g.setIndex(new THREE.BufferAttribute(a.idx, 1));
  const gc = new Float32Array(nr * 3); for (let i = 0; i < nr; i++) gc.set(a.col.subarray(src[i] * 3, src[i] * 3 + 3), i * 3); g.setAttribute('color', new THREE.BufferAttribute(gc, 3));
  M.groups.forEach(([s, c], i) => g.addGroup(s, c, i));

  const U = { uWr: { value: new THREE.Vector3() }, tWr: { value: wr }, uFlush: { value: 0 } };
  const skinM = new THREE.MeshPhysicalMaterial({ map: alb, normalMap: nrm, roughnessMap: msk, aoMap: msk, roughness: 1, metalness: 0, aoMapIntensity: 0.9,
    sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.5, 0.4, 0.36), specularIntensity: 0.6, normalScale: new THREE.Vector2(0.8, -0.8) });
  skinM.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uWr; uniform sampler2D tWr; uniform float uFlush;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 wrk3 = texture2D(tWr, vMapUv).rgb; float wrk = clamp(dot(wrk3, uWr), 0.0, 1.0);
        diffuseColor.rgb *= 1.0 - vec3(0.08, 0.11, 0.11) * wrk;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(1.08, 0.86, 0.84), uFlush);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 dH = vec2(dFdx(wrk), dFdy(wrk)) * 0.6; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2); normal = normalize(abs(det) * normal - grad * 0.0012); }`)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
        `{ float ndl = dot( geometryNormal, directLight.direction );
           vec3 wrap = vec3(0.32, 0.12, 0.07);
           vec3 sc = clamp((vec3(ndl) + wrap) / (1.0 + wrap), 0.0, 1.0); sc = sc * sc * (3.0 - 2.0 * sc) * 0.5 + sc * 0.5;
           reflectedLight.directDiffuse += sc * directLight.color * diffuseBRDF * ( 1.0 - F ); }`));
  };
  const mouthM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, color: new THREE.Color(0.75, 0.72, 0.7), envMapIntensity: 0.3 });
  const lashM = new THREE.MeshStandardMaterial({ map: lash, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6, opacity: 0.9 });
  const mesh = new THREE.Mesh(g, [skinM, mouthM, lashM]); mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
  f.root.add(mesh);

  // ---- eyes
  const eyes = [], lidU = [];
  const eg = new THREE.SphereGeometry(M.eyeR, 48, 32); eg.rotateX(Math.PI / 2);
  { const pos = eg.attributes.position, uv = eg.attributes.uv, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).normalize(); const k = 0.25 / 0.415; let s = v.z > 0 ? 1 : 1 / Math.max(0.05, Math.hypot(v.x, v.y));
      uv.setXY(i, 0.5 + v.x * k * s, 0.5 - v.y * k * s); const r = Math.hypot(v.x, v.y); if (v.z > 0 && r < 0.5) { v.multiplyScalar(M.eyeR * (1 + 0.07 * Math.pow(1 - r / 0.5, 1.5))); pos.setXYZ(i, v.x, v.y, v.z); } }
    eg.computeVertexNormals(); }
  ['eyeL', 'eyeR'].forEach((b, i) => {
    const u = { uInv: { value: new THREE.Matrix3() }, uLid: { value: new THREE.Vector4(...M.lids[i]) }, uSide: { value: i ? -1 : 1 }, uShut: { value: 0 } };
    const m = new THREE.MeshPhysicalMaterial({ map: eye, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.04 });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE; uniform mat3 uInv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = uInv * normalize(position);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vE; uniform vec4 uLid; uniform float uSide, uShut;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { vec3 e = normalize(vE); float top = uLid.z, bot = uLid.w;
            float o = smoothstep(top + 0.12, top - 0.42, e.y) * 0.75 + 0.25; o *= 0.6 + 0.4 * smoothstep(bot - 0.1, bot + 0.18, e.y);
            float x = e.x * uSide; o *= 0.45 + 0.55 * smoothstep(uLid.x - 0.05, uLid.x + 0.4, x) * smoothstep(uLid.y + 0.05, uLid.y - 0.4, x);
            reflectedLight.directDiffuse *= o; reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= o; reflectedLight.directSpecular *= mix(0.4, 1.0, o); }`); };
    const e = new THREE.Mesh(eg, m); f.bone(b).add(e); eyes.push(e); lidU.push(u);
  });

  // ---- hair
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(a.hpos, 3)); hg.setAttribute('normal', new THREE.BufferAttribute(a.hnrm, 3)); hg.setAttribute('uv', new THREE.BufferAttribute(a.huv, 2));
  const hc = new Float32Array(a.hcol.length * 3); a.hcol.forEach((v, i) => hc.fill(v, i * 3, i * 3 + 3)); hg.setAttribute('color', new THREE.BufferAttribute(hc, 3));
  hg.setIndex(new THREE.BufferAttribute(a.hidx, 1)); hg.translate(-M.joints[1][0], -M.joints[1][1], -M.joints[1][2]);
  const hcol = new THREE.Color().setRGB(...M.hair, THREE.SRGBColorSpace).multiplyScalar(1.3);
  const hair = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ map: hairT, color: hcol, vertexColors: true, alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.25 }));
  hair.material.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
  hair.castShadow = true; f.bone('head').add(hair);

  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(a.spos, 3)); sg.setAttribute('normal', new THREE.BufferAttribute(a.snrm, 3)); sg.setIndex(new THREE.BufferAttribute(a.sidx, 1));
  const top = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x2e3440, roughness: 0.95, side: THREE.DoubleSide })); top.receiveShadow = true; f.root.add(top);

  const mN = new THREE.Matrix4(), mH = new THREE.Matrix4(), t4 = new THREE.Matrix4(), m3 = new THREE.Matrix3();
  const W = {};
  f.on('apply', () => {
    const cl = v => Math.min(1, Math.max(0, v || 0));
    for (const k in M.morphs) W[k] = Math.min(1.2, Math.max(0, f.face[k] || 0));
    let jaw = 0; for (const k in M.jaw) jaw += W[k] * M.jaw[k];
    W.mouthClose = Math.min(W.mouthClose, jaw);
    const round = Math.max(W.mouthPucker, W.mouthFunnel, W.U, W.O);
    for (const s of 'LR') {
      W['mouthSmile' + s] *= 1 - 0.5 * cl(round); W['mouthStretch' + s] *= 1 - 0.5 * cl(round);
      const b = cl(W['eyeBlink' + s]); for (const e of EYE) W[e + s] *= 1 - b * (e === 'cheekSquint' ? 0.6 : 1);
    }
    const open = 1 - cl(Math.min(W.eyeBlinkL, W.eyeBlinkR));
    for (const k of ['eyeLookUp', 'eyeLookDown', 'eyeLookLeft', 'eyeLookRight']) W[k] *= open;
    for (const k in M.correctives) { let c = 1; for (const d of M.correctives[k]) c *= cl(d === 'jawOpen' ? jaw : W[d]); W[k] = c; }
    P.set(a.pos); N.set(a.nrm);
    for (const k in M.morphs) {
      const w = W[k]; if (w < 0.002) continue;
      const [at, n, sc] = M.morphs[k], s = w * sc, q = w / 127;
      for (let i = at; i < at + n; i++) { const o = a.mi[i] * 3, j = i * 3; P[o] += a.md[j] * s; P[o + 1] += a.md[j + 1] * s; P[o + 2] += a.md[j + 2] * s; N[o] += a.mn[j] * q; N[o + 1] += a.mn[j + 1] * q; N[o + 2] += a.mn[j + 2] * q; }
    }
    // eyes
    const conv = f.gaze.dist > 0 ? Math.atan(0.031 / Math.max(0.2, f.gaze.dist)) : 0;
    eyes.forEach((e, i) => {
      const b = e.parent; b.rotation.set(-f.gaze.pitch, f.gaze.yaw + (i ? conv : -conv), 0, 'YXZ');
      lidU[i].uInv.value.setFromMatrix4(t4.makeRotationFromQuaternion(b.quaternion));
      const sh = W[i ? 'eyeBlinkR' : 'eyeBlinkL'], L = M.lids[i];
      lidU[i].uLid.value.z = L[2] - sh * (L[2] - L[3]) + 0.2 * W[i ? 'eyeWideR' : 'eyeWideL'] + f.gaze.pitch * 0.8;
      lidU[i].uLid.value.w = L[3] + 0.15 * W[i ? 'eyeSquintR' : 'eyeSquintL'];
      e.scale.setScalar(1 - 0.08 * Math.max(0, sh - 0.6) / 0.4);
    });
    f.root.updateMatrixWorld(true);
    const inv = t4.copy(f.root.matrixWorld).invert();
    mN.multiplyMatrices(inv, f.bone('neck').matrixWorld).multiply(new THREE.Matrix4().makeTranslation(-M.joints[0][0], -M.joints[0][1], -M.joints[0][2]));
    mH.multiplyMatrices(inv, f.bone('head').matrixWorld).multiply(new THREE.Matrix4().makeTranslation(-M.joints[1][0], -M.joints[1][1], -M.joints[1][2]));
    const A_ = mN.elements, B_ = mH.elements, e = new Float32Array(12);
    for (let v = 0; v < nv; v++) {
      const w = a.w[v], o = v * 3, x = P[o], y = P[o + 1], z = P[o + 2], nx = N[o], ny = N[o + 1], nz = N[o + 2];
      for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) e[c * 3 + r] = A_[c * 4 + r] + (B_[c * 4 + r] - A_[c * 4 + r]) * w;
      P[o] = e[0] * x + e[3] * y + e[6] * z + e[9]; P[o + 1] = e[1] * x + e[4] * y + e[7] * z + e[10]; P[o + 2] = e[2] * x + e[5] * y + e[8] * z + e[11];
      N[o] = e[0] * nx + e[3] * ny + e[6] * nz; N[o + 1] = e[1] * nx + e[4] * ny + e[7] * nz; N[o + 2] = e[2] * nx + e[5] * ny + e[8] * nz;
    }
    const G = gp.array, H = gn.array;
    for (let i = 0; i < nr; i++) { const o = src[i] * 3, j = i * 3; G[j] = P[o]; G[j + 1] = P[o + 1]; G[j + 2] = P[o + 2]; H[j] = N[o]; H[j + 1] = N[o + 1]; H[j + 2] = N[o + 2]; }
    gp.needsUpdate = gn.needsUpdate = true;
    const mx = k => Math.max(W[k + 'L'], W[k + 'R']), ag = M.age * 0.3;
    U.uWr.value.set(ag + 0.6 * Math.max(W.browInnerUp, mx('browInnerUp'), mx('browOuterUp')), ag + 0.6 * Math.max(mx('eyeSquint'), mx('cheekSquint')), ag + 0.6 * Math.max(mx('browDown') * 0.8, mx('mouthSmile'), mx('noseSneer')));
    U.uFlush.value = f.face.flush || 0;
  });
  f.eyeMid = new THREE.Vector3(0, M.joints[2][1], M.joints[2][2]);
  return f;
}
