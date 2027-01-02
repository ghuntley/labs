// Materials for creatures: fur with shells and tufts, eyes with lids, skin and plain vertex-coloured parts.
import * as THREE from '../../vendor/three.js';

const U = v => ({ value: v });
const VH = 'attribute vec4 _col; attribute vec4 _srf; varying vec4 vCol; varying vec4 vSrf;';
const FH = 'varying vec4 vCol; varying vec4 vSrf;';

// Tileable strand noise: r = strand height, g = tone, b = clumping.
let strands = null;
export function strandTex() {
  if (strands) return strands;
  const S = 256, d = new Uint8Array(S * S * 4); let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const clump = new Float32Array(S * S), C = 16, g = Float32Array.from({ length: C * C }, r);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = x / S * C, fy = y / S * C, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, at = (a, b) => g[(b % C) * C + (a % C)];
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    clump[y * S + x] = (at(i, j) * (1 - su) + at(i + 1, j) * su) * (1 - sv) + (at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su) * sv;
  }
  const H = new Float32Array(S * S), T = new Float32Array(S * S).fill(0.5);
  for (let k = 0; k < 9000; k++) {
    const cx = r() * S, cy = r() * S, ci = (Math.floor(cy) * S + Math.floor(cx)), h = 0.35 + 0.65 * r() * (0.6 + 0.6 * clump[ci]), tone = r(), rad = 1.6 + r() * 1.2;
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const px = Math.floor(cx) + x, py = Math.floor(cy) + y, dd = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) / rad; if (dd >= 1) continue;
      const i = ((py + S) % S) * S + ((px + S) % S), v = Math.min(1, h) * (1 - dd * dd * 0.8);
      if (v > H[i]) { H[i] = v; T[i] = tone; }
    }
  }
  for (let i = 0; i < S * S; i++) { d[i * 4] = H[i] * 255; d[i * 4 + 1] = T[i] * 255; d[i * 4 + 2] = clump[i] * 255; d[i * 4 + 3] = 255; }
  strands = new THREE.DataTexture(d, S, S); strands.wrapS = strands.wrapT = THREE.RepeatWrapping;
  strands.generateMipmaps = true; strands.minFilter = THREE.LinearMipmapLinearFilter; strands.magFilter = THREE.LinearFilter; strands.needsUpdate = true;
  return strands;
}

// light through fur takes the colour of the coat
const FURSSS = 'hgSSS *= mix(vec3(0.6), diffuseColor.rgb * 1.5, 0.7);';
const plain = (o = {}) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });

// Vertex-coloured hard parts: teeth, beaks, claws, buttons. _srf: rough, metal.
export function hardMat(M, o = {}) {
  return M.get('hard|' + (o.key || ''), () => {
    const m = plain({ side: o.double ? THREE.DoubleSide : THREE.FrontSide });
    if (!M.full) { m.vertexColors = true; return m; }
    return M.treat(m, { kind: 'character', rim: o.rim ?? 0.5, scatter: o.scatter || 0, trans: 0, scatterColor: o.scatterColor || '#ff6040',
      hook: { key: 'hard', vhead: VH, vmain: 'vCol = vec4(pow(_col.rgb, vec3(2.2)), _col.a); vSrf = _srf;', fhead: FH,
        sample: 'diffuseColor.rgb = vCol.rgb * mix(1.0, vCol.a, 0.4); sRough = vSrf.x; sMetal = vSrf.y; sOcc = vCol.a;' } });
  });
}

// Textured coat or skin. nrm packs normal xy and roughness. _col.a = occlusion.
// o: { fur, len, scatter, trans, scatterColor, sheen, bump }
export function coatMat(M, key, map, nrm, o = {}) {
  return M.get('coat|' + key, () => {
    const rich = M.rich && M.q.detail >= 2 && o.sheen;
    const m = rich ? new THREE.MeshPhysicalMaterial({ map, roughness: 0.8, sheen: o.sheen, sheenRoughness: 0.5, sheenColor: new THREE.Color(1, 1, 1) }) : plain({ map });
    if (o.double) m.side = THREE.DoubleSide;
    if (!M.full) return m;
    const useN = !!nrm && M.rich;
    return M.treat(m, { kind: o.fur ? 'fur' : 'skin', scatter: o.scatter ?? 0.5, trans: o.trans ?? 0.1, scatterColor: o.scatterColor || '#ffb080', rim: o.rim ?? 1,
      hook: { key: 'coat' + (useN ? 'n' : '') + (o.fur ? 'f' : '') + (o.skin ? 's' : '') + (o.double ? 'd' : ''), pre: o.fur ? FURSSS : o.skin ? 'hgSSS *= vSrf.x; hgTrans *= vSrf.x;' : '', uniforms: { tN: U(nrm), uCoat: U(new THREE.Vector4(o.bump ?? 1, o.under ?? 1, o.spec ?? 0.5, o.rough ?? 1)) },
        vhead: VH, vmain: 'vCol = _col; vSrf = _srf;', fhead: FH + 'uniform sampler2D tN; uniform vec4 uCoat;',
        sample: `${useN ? 'vec3 cn = texture2D(tN, sUv).rgb; sMap = (cn.xy * 2.0 - 1.0) * uCoat.x; sRough = cn.z * uCoat.w;' : 'sRough = 0.75 * uCoat.w;'}
          sOcc = mix(0.25, 1.0, vCol.a); diffuseColor.rgb *= mix(1.0, vCol.a, 0.45);
          ${o.fur ? 'diffuseColor.rgb *= mix(1.0, uCoat.y, smoothstep(0.05, 0.3, vSrf.x));' : ''}`,
        normal: o.double ? 'if (!gl_FrontFacing) normal = -normal;' : '',
        phys: 'material.specularColor *= uCoat.z; material.specularF90 *= uCoat.z;' } });
  });
}

// Shell fur drawn as instances of a coat mesh. Returns { mesh, set(count, fade) }.
// Shells are blended from the inside out, so the outline stays soft.
export function furShells(M, src, map, o = {}) {
  const g = new THREE.InstancedBufferGeometry();
  for (const k in src.geometry.attributes) g.setAttribute(k, src.geometry.attributes[k]);
  g.setIndex(src.geometry.index); g.instanceCount = 1;
  const u = { uFur: U(new THREE.Vector4(o.len ?? 0.04, 8, o.density ?? 60, 1)), uComb: U(new THREE.Vector4(o.comb ?? 1.2, o.droop ?? 0.3, 0, 0)), tStrand: U(strandTex()) };
  const m = plain({ map, transparent: true, depthWrite: false });
  M.treat(m, { kind: 'fur', scatter: o.scatter ?? 0.4, trans: o.trans ?? 0.15, scatterColor: o.scatterColor || '#ffb080', rim: 1,
    hook: { key: 'shell', uniforms: u, pre: FURSSS,
      vhead: VH + 'uniform vec4 uFur; uniform vec4 uComb; varying float vLayer; varying vec3 vRestP; varying vec3 vRestN;',
      vbegin: `vLayer = (float(gl_InstanceID) + 0.7) / uFur.y; vRestP = position; vRestN = normal;
        { float L = _srf.x * uFur.x * uFur.w; vec3 comb = _col.rgb * 2.0 - 1.0;
          transformed += normal * L * vLayer + comb * L * uComb.x * vLayer * vLayer - vec3(0.0, 1.0, 0.0) * L * uComb.y * vLayer * vLayer; }`,
      vmain: 'vCol = _col; vSrf = _srf;',
      fhead: FH + 'uniform vec4 uFur; uniform sampler2D tStrand; varying float vLayer; varying vec3 vRestP; varying vec3 vRestN;',
      sample: `if (vSrf.x < 0.04) discard;
        vec3 an = abs(vRestN); vec2 fuv = (an.x > an.y && an.x > an.z ? vRestP.zy : an.y > an.z ? vRestP.xz : vRestP.xy) * uFur.z;
        vec3 st = texture2D(tStrand, fuv).rgb;
        // far away single strands vanish; keep the average cover
        float far = smoothstep(0.004, 0.02, sPx * uFur.z * 0.25);
        float hgt = st.r * (0.8 + 0.4 * st.b);
        float near = smoothstep(vLayer - 0.12, vLayer + 0.12, hgt);
        float avg = (1.0 - vLayer) * (0.75 + 0.5 * st.b) * clamp(6.0 / uFur.y, 0.5, 1.5);
        float cov = mix(near, avg, far) * smoothstep(0.04, 0.14, vSrf.x) * mix(1.0, 0.6, vLayer);
        if (cov < 0.03) discard;
        diffuseColor.a = cov;
        diffuseColor.rgb *= mix(0.86, 1.08, vLayer) * (0.94 + 0.12 * mix(st.g, 0.5, far));
        diffuseColor.rgb *= mix(1.0, vCol.a, 0.45);
        sRough = 0.85; sOcc = mix(0.25, 1.0, vCol.a) * mix(0.88, 1.0, vLayer);`,
      phys: 'material.specularColor *= 0.3; material.specularF90 *= 0.3;' } });
  const mesh = new THREE.SkinnedMesh(g, m);
  mesh.bind(src.skeleton, src.bindMatrix); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.renderOrder = 1;
  mesh.name = 'fur'; directOnly(mesh, M.R.camera);
  src.parent.add(mesh); mesh.position.copy(src.position); mesh.quaternion.copy(src.quaternion); mesh.scale.copy(src.scale);
  return { mesh, u, set(n, k) { mesh.visible = n > 0 && k > 0.02; g.instanceCount = Math.max(1, n); u.uFur.value.y = Math.max(1, n); u.uFur.value.w = k; }, dispose() { mesh.removeFromParent(); m.dispose(); for (const k in g.attributes) g.deleteAttribute(k); g.setIndex(null); g.dispose(); } };
}

// Fine detail that reflections can do without.
export function directOnly(mesh, camera) {
  if (!camera) return mesh;
  const g = mesh.geometry;
  mesh.onBeforeRender = (r, s, cam) => { g.drawRange.count = cam === camera ? Infinity : 0; };
  mesh.onAfterRender = () => { g.drawRange.count = Infinity; };
  return mesh;
}

// Turns a coarse mesh into one that only casts shadows.
export function shadowCaster(mesh) {
  const g = new THREE.BufferGeometry();
  for (const k in mesh.geometry.attributes) g.setAttribute(k, mesh.geometry.attributes[k]);
  g.setIndex(mesh.geometry.index); g.setDrawRange(0, 0);
  mesh.geometry = g; mesh.material = shadowMat ||= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  mesh.castShadow = true; mesh.receiveShadow = false;
  mesh.onBeforeShadow = () => { g.drawRange.count = Infinity; }; mesh.onAfterShadow = () => { g.drawRange.count = 0; };
  return () => { for (const k in g.attributes) g.deleteAttribute(k); g.setIndex(null); g.dispose(); };
}
let shadowMat = null;

// Hair cards coloured from the coat. _srf: along, across, seed.
export function tuftMat(M, key, map, o = {}) {
  return M.get('tuft|' + key, () => {
    const m = plain({ map, side: THREE.DoubleSide, transparent: true, depthWrite: false }); m.forceSinglePass = true;
    return M.treat(m, { kind: 'fur', scatter: o.scatter ?? 0.4, trans: o.trans ?? 0.2, scatterColor: o.scatterColor || '#ffb080', rim: o.rim ?? 1,
      hook: { key: 'tuft', pre: FURSSS, vhead: VH, vmain: 'vCol = _col; vSrf = _srf;', fhead: FH + 'float tH(float n){ return fract(sin(n * 91.345) * 47453.5453); }',
        sample: `float n = ${o.strands || 11}.0; float across = vSrf.y * 2.0 - 1.0;
          float cx = (across / (1.0 - 0.5 * vSrf.x) * 0.5 + 0.5) * n + sin(vSrf.x * 3.0 + vSrf.z * 20.0) * 0.5; float id = floor(cx) + floor(vSrf.z * 255.0) * 7.0;
          float len = (0.55 + 0.45 * tH(id)) * (1.0 - 0.45 * across * across); float w = clamp(1.0 - vSrf.x / len, 0.0, 1.0);
          float edge = abs(fract(cx) - 0.5) * 2.0;
          float strand = 1.0 - smoothstep(w * 0.6, w * 0.6 + 0.7, edge);
          float soft = (1.0 - smoothstep(0.3, 1.0, abs(across))) * (1.0 - smoothstep(0.2, 1.0, vSrf.x));
          float far = smoothstep(0.0015, 0.006, sPx);
          float cov = mix(strand * smoothstep(0.0, 0.6, w) * 0.85, soft * 0.6, 0.25 + far * 0.6) * smoothstep(1.0, 0.7, abs(across)) * smoothstep(0.0, 0.15, vSrf.x);
          if (cov < 0.04) discard;
          diffuseColor.a = cov * 0.9;
          diffuseColor.rgb *= mix(0.88, 1.02, vSrf.x) * (0.95 + 0.1 * tH(id + 3.0)) * mix(1.0, vCol.a, 0.45);
          sRough = 0.85; sOcc = mix(0.25, 1.0, vCol.a);`,
        normal: 'if (!gl_FrontFacing) normal = -normal;',
        phys: 'material.specularColor *= 0.3; material.specularF90 *= 0.3;' } });
  });
}

// Eyeballs with a painted iris and lids. uv spans the front of the ball, +u outward.
// Returns a material per creature; u.uEye = (gaze x, gaze y, lid closure, pupil).
export function eyeMat(M, o = {}) {
  const c = h => { const k = new THREE.Color(h); return U(new THREE.Vector3(k.r, k.g, k.b)); };
  const u = { uEye: U(new THREE.Vector4(0, 0, 0, 0.4)), uIris: c(o.iris || '#c8902a'), uIris2: c(o.iris2 || '#6a4010'), uWhite: c(o.white || '#b8a890'), uLid: c(o.lid || '#3a2a20'), uLid2: c(o.lid2 || '#120c08'),
    uShape: U(new THREE.Vector4(o.size ?? 0.62, o.open ?? 0.6, o.glow ?? 0, o.glint ?? 0.5)) };
  const m = plain({ color: M.full ? 0xffffff : o.iris || '#c8902a', roughness: 0.08 });
  if (M.full) M.treat(m, { kind: 'character', rim: 0,
    hook: { key: 'eye', uniforms: u, vhead: VH, vmain: 'vCol = _col; vSrf = _srf;',
      fhead: FH + 'uniform vec4 uEye, uShape; uniform vec3 uIris, uIris2, uWhite, uLid, uLid2;',
      sample: `vec2 e = sUv * 2.0 - 1.0; vec2 gz = vec2(uEye.x * (vSrf.x * 2.0 - 1.0), uEye.y);
        vec2 p = (e - gz * 0.45) / uShape.x; float r = length(p); float an = atan(p.y, p.x);
        float fib = 0.5 + 0.5 * sin(an * 23.0 + sin(an * 7.0) * 2.0) * sin(an * 41.0 + r * 6.0);
        vec3 ir = mix(uIris * 1.25, uIris2, smoothstep(0.3, 1.0, r)) * (0.8 + 0.35 * fib);
        ir = mix(ir, uIris2 * 0.25, smoothstep(0.82, 1.0, r));
        float pr = mix(0.18, 0.62, uEye.w);
        ir = mix(vec3(0.005), ir, smoothstep(pr - 0.04, pr + 0.04, r));
        vec3 ec = mix(ir, uWhite * (1.0 - 0.4 * smoothstep(1.0, 1.8, r)), smoothstep(0.98, 1.04, r));
        // lids
        float cl = uEye.z; float arc = sqrt(max(0.0, 1.0 - e.x * e.x * 0.8));
        float top = mix(uShape.y, -uShape.y * 0.55, cl) * arc + (1.0 - arc) * -0.1, bot = mix(-uShape.y, -uShape.y * 0.5, cl) * arc;
        float lid = max(smoothstep(top - 0.03, top + 0.03, e.y), 1.0 - smoothstep(bot - 0.03, bot + 0.03, e.y));
        float shade = smoothstep(top, top - 0.3, e.y);
        ec *= mix(0.55, 1.0, shade);
        float rimL = 1.0 - smoothstep(0.0, 0.14, min(abs(e.y - top), abs(e.y - bot)));
        diffuseColor.rgb = mix(ec, mix(uLid, uLid2, rimL), lid);
        sRough = mix(0.06, 0.7, lid); sOcc = mix(0.8, 1.0, lid);
        float eGlow = (1.0 - lid) * (1.0 - smoothstep(0.8, 1.0, r)) * uShape.z;`,
      emit: 'totalEmissiveRadiance += diffuseColor.rgb * eGlow * (hgEnvK * 0.5 + hgCharFill * 0.3 + 0.05) + (1.0 - lid) * uShape.w * smoothstep(0.14, 0.07, length(e - vec2(0.22 * (vSrf.x * 2.0 - 1.0), 0.2))) * (hgEnvK * 0.25 + hgCharFill * 0.2 + 0.02);' } });
  m.userData.u = u; return m;
}
