// Shaping light inside one set. A rig adds its own GLSL to the shared batched material and to painted scenery:
// where the key light may fall, how much ambient reaches a place, and extra light from washes, bounce and lamps.
// It costs a few instructions per pixel and no light slots, so it holds on every tier.
import * as THREE from '../../../vendor/three.module.min.js';

const lin = c => (Array.isArray(c) ? new THREE.Vector3(...c) : (k => new THREE.Vector3(k.r, k.g, k.b))(new THREE.Color(c)));
export const glowOf = (c, k = 1) => lin(c).multiplyScalar(k);
export const f1 = v => (+v).toFixed(3);
export const v3 = a => `vec3(${a.map(f1).join(',')})`;

// Shared helpers. qPool: soft lamp with a wrapped falloff. qBox: 1 inside a box, fading out over `s` metres.
export const HELP = /* glsl */`
float qPool(vec3 p, vec3 n, vec3 c, float r){ vec3 d = c - p; float l = length(d); float a = clamp(1. - l / r, 0., 1.); return a * a * (.35 + .65 * clamp(dot(n, d / max(l, 1e-3)) * .7 + .3, 0., 1.)); }
float qBox(vec3 p, vec3 lo, vec3 hi, float s){ vec3 d = max(lo - p, p - hi); return 1. - smoothstep(-s * .5, s * .5, max(d.x, max(d.y, d.z))); }
float qOval(vec2 p, vec2 c, vec2 r, float s){ return 1. - smoothstep(1. - s, 1. + s, length((p - c) / r)); }
`;

// spec: { key, head, body, post, uniforms, lamps:[{pos, color, k, r}] }
// `body` may set qKey (multiplier on the key light), qAmb (on ambient) and qAdd (irradiance added), reading vW and qN.
// `post` runs once the final normal is known, reading qNn (world) and qVn (toward the eye), and may add to qAdd or reflectedLight.
export function rig(S, spec) {
  const u = { uQ: { value: new THREE.Vector4(1, 1, 1, 1), shared: true }, uQc: { value: new THREE.Vector3(1, 1, 1), shared: true } };
  for (const [k, v] of Object.entries(spec.uniforms || {})) u[k] = { value: v, shared: true };
  const lamps = (spec.lamps || []).map(l => { const c = glowOf(l.color || '#ffa850', l.k ?? 1); return `qAdd += ${v3([c.x, c.y, c.z])} * qPool(vW, qN, ${v3(l.pos)}, ${f1(l.r || 6)});`; }).join('\n');
  const head = `uniform vec4 uQ; uniform vec3 uQc;\n${HELP}\n${spec.head || ''}\nfloat qKey = 1., qAmb = 1.; vec3 qAdd = vec3(0.);\n`;
  const body = `{ vec3 qN = gWN; ${spec.body || ''}\n${lamps}\nqKey *= uQ.x; qAmb *= uQ.y; qAdd *= uQ.z * uQc; }`;
  const pre = 'gSun *= qKey;';
  const late = spec.post ? `{ vec3 qNn = transformDirectionByInverseViewMatrix(normal, viewMatrix); vec3 qVn = normalize(cameraPosition - vW); ${spec.post} }` : '';
  const post = `${late} reflectedLight.indirectDiffuse *= qAmb; reflectedLight.indirectSpecular *= qAmb; gAdd += material.diffuseColor * qAdd * gAO;`;
  const mats = new Map();
  const R = {
    u, head, body, pre, post, key: spec.key,
    // Levels: key, ambient and added light.
    set(k, a, add) { const v = u.uQ.value; if (k != null) v.x = k; if (a != null) v.y = a; if (add != null) v.z = add; },
    tint(c) { u.uQc.value.copy(lin(c)); },
    // The same shared material with the rig inside it. Uniforms stay shared with the original.
    wrap(m, any) {
      if (!m?.userData?.s3 || !(m.userData.kit || any) || m.userData.qrig || m.blending === THREE.AdditiveBlending) return m;
      let w = mats.get(m); if (w) return w;
      w = m.clone(); w.userData.qrig = true;
      // Chain onto the copy's own fresh hook, so whatever the renderer adds later is applied once.
      const own = w.u && w.u !== m.u, prev = own ? w.onBeforeCompile : m.onBeforeCompile, pk = own ? w.customProgramCacheKey : () => m.customProgramCacheKey();
      if (own) for (const k in m.u) w.u[k] = m.u[k]; else w.u = m.u;
      w.onBeforeCompile = function (sh, r) {
        prev.call(this, sh, r);
        let f = sh.fragmentShader; const a = '#include <alphamap_fragment>', b = 'reflectedLight.indirectDiffuse *= gAO;';
        if (!f.includes(a) || !f.includes(b) || !f.includes('gSun')) return; // an unfamiliar renderer keeps its own light
        Object.assign(sh.uniforms, u);
        f = f.replace('void main() {', () => `${head}\nvoid main() {`).replace(a, () => `${body}\n${pre}\n${a}`).replace(b, () => `${post}\n${b}`);
        sh.fragmentShader = f;
      };
      w.customProgramCacheKey = function () { return pk.call(this) + '|q' + spec.key; }; w.needsUpdate = true;
      mats.set(m, w); S.trash.push(w); return w;
    },
    apply(obj, any) { obj.traverse(n => { if (n.isMesh && !Array.isArray(n.material)) n.material = R.wrap(n.material, any); }); return obj; },
  };
  S.rig = R;
  return R;
}

// An unseen screen between the key light and the set, so characters fall into shade outside the lit ground.
// lit(x, z) says whether ground at height y receives the key. Only works where shadows are drawn.
export function screen(S, { bounds, y = 0, dir, lit, cell = 1, lift = 40 }) {
  if (!S.R.shadowOnly || !S.q.shadows) return null;
  const [x0, z0, x1, z1] = bounds, d = new THREE.Vector3(...dir).normalize(), P = [];
  const at = (x, z) => [x + d.x * lift, y + d.y * lift, z + d.z * lift];
  for (let z = z0; z < z1; z += cell) {
    let run = null;
    for (let x = x0; x <= x1 + cell; x += cell) {
      const dark = x < x1 && !lit(x + cell / 2, z + cell / 2);
      if (dark && run === null) run = x;
      else if (!dark && run !== null) { const a = at(run, z), b = at(x, z), c = at(x, z + cell), e = at(run, z + cell); P.push(...a, ...b, ...c, ...a, ...c, ...e); run = null; }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.castShadow = true; m.frustumCulled = false; m.userData.own = true;
  S.R.shadowOnly(m); S.root.add(m); S.owned.push(m); S.trash.push(m.material);
  return m;
}
// Direction toward the key light, as the renderer computes it.
export const toward = (el, az) => { const e = el * Math.PI / 180, a = az * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; };
