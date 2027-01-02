// The white rabbit, inked into the skin itself. The figure's own skin shader mixes the ink into its albedo
// in bind space, so the tattoo bends with the shoulder and takes the same light, pores and scattering.
import { THREE, asset } from './kit.js';

const ANCHOR = 'diffuseColor.rgb = alb;';
const PARS = 'uniform sampler2D awkInk; uniform mat4 awkInkM; uniform float awkInkK;\n';
const BODY = `
{
  vec3 iq = (awkInkM * vec4(vRest, 1.0)).xyz;
  vec3 ink = texture2D(awkInk, clamp(iq.xy, 0.0, 1.0)).rgb;
  float on = step(abs(iq.z), 1.0) * step(max(abs(iq.x - 0.5), abs(iq.y - 0.5)), 0.5) * min(awkInkK, 1.0), boost = max(awkInkK - 1.0, 0.0);
  // Pores break the line up a little.
  float grain = 0.82 + 0.36 * fract(sin(dot(floor(vRest.xy * 2400.0), vec2(12.9898, 78.233))) * 43758.5453);
  float line = clamp(ink.r * grain * (1.0 + boost * 2.0) + ink.b * boost * 0.5, 0.0, 1.0) * on, pale = ink.g * on, halo = ink.b * on;
  vec3 sk = diffuseColor.rgb; float l = dot(sk, vec3(0.3, 0.59, 0.11));
  // Pale ink only lifts and cools the skin; dark ink absorbs red first, which is why healed black reads blue.
  sk = mix(sk, mix(sk, vec3(l), 0.5) * 1.22 + 0.012, min(1.0, pale * (0.8 + boost)));
  sk *= mix(vec3(1.0), vec3(0.82, 0.88, 0.95), halo * 0.6);
  sk *= mix(vec3(1.0), vec3(0.12, 0.16, 0.23), min(1.0, line * 1.15) * 0.95);
  diffuseColor.rgb = sk;
}
`;

export async function loadInk(R) {
  try { const t = await R.assets.texture(asset('tattoo.webp'), { aniso: 4 }); return t; } catch { return null; }
}

// Ink `fig` on the back of its left shoulder. Returns { mark, set(k), drop() } or null when the skin cannot take it.
export function inkSkin(fig, tex, o = {}) {
  const body = fig?.bodyMesh, mats = [body, fig?.headMesh].filter(m => m?.material?.userData?.kind && /^(body|skin)$/.test(m.material.userData.kind)).map(m => m.material);
  if (!tex || !body?.isSkinnedMesh || !mats.length) return null;
  const sk = body.skeleton, at = n => { const i = sk.bones.findIndex(b => b.name === n); return i < 0 ? null : { i, p: new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert()) }; };
  const arm = at('upperArmL'), chest = at('upperChest') || at('chest'); if (!arm || !chest) return null;
  const k = (fig.height || 1.7) / 1.68, size = (o.size ?? 0.105) * k;
  const c = new THREE.Vector3(arm.p.x - (o.in ?? 0.045) * k, arm.p.y - (o.down ?? 0.022) * k, 0);
  // Depth of the skin there.
  const P = body.geometry.attributes.position; let z = 1;
  for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i) - c.x) < 0.02 && Math.abs(P.getY(i) - c.y) < 0.02) z = Math.min(z, P.getZ(i));
  c.z = z < 0.5 ? z : arm.p.z - 0.07 * k;
  // Seen from behind, the image runs toward -X. It turns a little with the curve of the shoulder.
  const turn = o.turn ?? 0.3, roll = o.roll ?? -0.12;
  const n = new THREE.Vector3(Math.sin(turn), 0.12, -Math.cos(turn)).normalize();
  const up = new THREE.Vector3(0, 1, 0).applyAxisAngle(n, roll), right = new THREE.Vector3().crossVectors(up, n).normalize(); up.crossVectors(n, right);
  const basis = new THREE.Matrix4().makeBasis(right.multiplyScalar(size), up.multiplyScalar(size), n.clone().multiplyScalar(0.06 * k)).setPosition(c);
  const M = new THREE.Matrix4().makeTranslation(0.5, 0.5, 0).multiply(basis.clone().invert());
  const U = { awkInk: { value: tex }, awkInkM: { value: M }, awkInkK: { value: 1 } };
  const patch = sh => {
    if (!sh.fragmentShader.includes(ANCHOR) || !/vRest/.test(sh.fragmentShader)) return;
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, s => PARS + s).replace(ANCHOR, ANCHOR + BODY);
  };
  for (const m of mats) {
    // The renderer wraps every material's hooks. Slip in beneath that wrapper so the skin keeps its own lighting.
    const sym = Object.getOwnPropertySymbols(m).find(s => m[s]?.fn && m[s].fn === m.onBeforeCompile), h = sym && m[sym];
    if (h) {
      const prev = h.inner, key = h.innerKey, str = h.innerStr;
      h.inner = function (sh, r) { prev?.call(this, sh, r); patch(sh); };
      h.innerKey = function () { return (key ? key.call(this) : str) + '|awkInk'; };
    } else {
      const prev = m.onBeforeCompile, key = m.customProgramCacheKey;
      m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); patch(sh); };
      m.customProgramCacheKey = function () { return key.call(this) + '|awkInk'; };
    }
    m.needsUpdate = true;
  }
  // A marker the camera can frame.
  const mark = new THREE.Object3D(); mark.name = 'awkTattoo';
  mark.position.copy(c).applyMatrix4(sk.boneInverses[chest.i]); sk.bones[chest.i].add(mark);
  return { mark, set(v) { U.awkInkK.value = v; mark.visible = v > 0; }, drop() { U.awkInkK.value = 0; mark.removeFromParent(); } };
}
