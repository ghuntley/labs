import { THREE } from './kit.js';
import { openShirt } from './shirt.js';

// A layer of cloth grown from a bare body's own skin, so it bends with the same skeleton. Used where the
// story needs clothing the wardrobe does not have: a shirt torn open, a tee pushed up over the ribs.
//   kind 'open'   white dress shirt pulled apart down the front
//   kind 'lifted' long-sleeved top bunched up under the chest
const KINDS = {
  open: { color: 0xc8ccc8, inner: 0xc8ccc8, lift: 0.016 },
  lifted: { color: 0x26282b, inner: 0x26282b, lift: 0.014 },
};
const ARM = /^(ua|fa|elbow|foreArm|upperArm|shoulderHalf)/, SKIP = /hand|thumb|index|middle|ring|pinky|neck|thTwist|hipHalf|thigh/;

export function garment(fig, kind, cast) {
  if (kind === 'open') { const m = openShirt(fig, cast); if (m) return m; }
  const src = fig?.bodyMesh || fig?.root?.getObjectByName('body'); if (!src?.isSkinnedMesh) return null;
  const K = KINDS[kind], g = src.geometry, P = g.attributes.position, N = g.attributes.normal, J = g.attributes.skinIndex;
  const idx = (fig.lods?.find(l => l.geo === g)?.idx[0] || g.index).array, names = src.skeleton.bones.map(b => b.name);
  const k = (fig.height || 1.8) / 1.85;
  // Signed distance inside the cloth, in bind space (metres, A-pose).
  const field = (x, y, z, arm) => {
    const ax = Math.abs(x) / k, Y = y / k, Z = z / k;
    if (arm) return 0.565 - ax;
    const collar = 1.535 - Math.max(0, Z) * 0.5 - Y;
    if (kind === 'lifted') return Math.min(collar, Y - (1.3 + 0.01 * Math.sin(x * 40) - Math.max(0, -Z) * 0.8 - Math.max(0, ax - 0.08) * 0.5));
    // Pulled wide at the belly, narrower toward the collar.
    const gap = 0.06 + Math.max(0, 1.5 - Y) * 0.16 + 0.006 * Math.sin(Y * 45);
    return Math.min(collar, Y - 1.02, Z > -0.03 ? ax - gap : 1);
  };
  const n = P.count, pos = new Float32Array(n * 3), f = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), b = names[J.getX(i)] || '', arm = ARM.test(b) || Math.abs(x) > 0.24 * k;
    const d = SKIP.test(b) ? -1 : field(x, y, z, arm);
    // Cloth bunches toward its cut edge and folds along the limbs.
    const edge = Math.exp(-Math.max(0, d) / (kind === 'lifted' && !arm ? 0.06 : 0.03));
    const fold = Math.sin((arm ? Math.abs(x) * 90 : y * 70) + Math.sin(z * 40 + x * 20) * 2) * 0.0025;
    const o = K.lift + fold + edge * (kind === 'lifted' ? (arm ? 0.004 : 0.03) : (arm ? 0.006 : 0.025));
    pos[i * 3] = x + N.getX(i) * o; pos[i * 3 + 1] = y + N.getY(i) * o; pos[i * 3 + 2] = z + N.getZ(i) * o;
    f[i * 2] = Math.max(-0.2, d); f[i * 2 + 1] = arm ? 1 : 0;
  }
  const out = [];
  for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (Math.max(f[a * 2], f[b * 2], f[c * 2]) > 0 && Math.min(f[a * 2], f[b * 2], f[c * 2]) > -0.19) out.push(a, b, c); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', N); geo.setAttribute('skinIndex', J); geo.setAttribute('skinWeight', g.attributes.skinWeight);
  geo.setAttribute('cloth', new THREE.BufferAttribute(f, 2)); geo.setIndex(out);
  const mat = new THREE.MeshStandardMaterial({ color: K.color, roughness: 0.85, side: THREE.DoubleSide });
  const inner = new THREE.Color(K.inner);
  mat.onBeforeCompile = s => {
    s.uniforms.awkInner = { value: inner };
    s.vertexShader = 'attribute vec2 cloth; varying vec2 vCloth; varying vec3 vBind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCloth = cloth; vBind = position;');
    s.fragmentShader = 'uniform vec3 awkInner; varying vec2 vCloth; varying vec3 vBind;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vCloth.x < 0.) discard;
      diffuseColor.rgb = mix(awkInner, diffuseColor.rgb, smoothstep(.03, .034, vCloth.x + vCloth.y));
      diffuseColor.rgb *= .8 + .2*sin(vCloth.x*150. + sin(vBind.x*40.+vBind.y*30.)*2.5)*exp(-max(vCloth.x,0.)*12.) + .2*(1.-exp(-max(vCloth.x,0.)*12.));`);
  };
  mat.customProgramCacheKey = () => 'awkGarment';
  const m = new THREE.SkinnedMesh(geo, mat); m.name = 'awkGarment';
  m.bind(src.skeleton, src.bindMatrix); m.boundingSphere = src.boundingSphere?.clone() || null; m.castShadow = true; m.userData.character = true; m.receiveShadow = true; m.frustumCulled = false;
  fig.root.add(m);
  return m;
}

// Keeps one garment on whichever figure currently wears `kind`. Call each frame.
export function dresser(cast) {
  let cur = null, on = null, was = null;
  const drop = () => { if (cur?.userData.drop) cur.userData.drop(); else if (cur) { cur.removeFromParent(); cur.geometry.dispose(); cur.material.dispose(); } cur = on = was = null; };
  return { set(fig, kind) { if (fig === on && kind === was) return; drop(); if (fig && kind) { cur = garment(fig, kind, cast); on = fig; was = kind; } }, drop };
}
