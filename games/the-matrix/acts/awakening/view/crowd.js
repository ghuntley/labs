import { mergeGeometries } from '../../../vendor/addons/utils/BufferGeometryUtils.js';
import { THREE, rng } from './kit.js';

// Instanced background people animated in the vertex shader. mode: 'dance' or 'walk'.
// Each vertex carries a part id: 0 torso, 1 head, 2/3 arms, 4/5 legs.
function limb(r0, r1, len, x, y, z, part, seg = 7, sz = 1) {
  const prof = seg < 7 ? [new THREE.Vector2(0.001, -len - r1 * 0.5), new THREE.Vector2(r1, -len), new THREE.Vector2(r0, 0), new THREE.Vector2(0.001, r0 * 0.7)]
    : [new THREE.Vector2(0.001, -len - r1 * 0.6), new THREE.Vector2(r1 * 0.8, -len - r1 * 0.3), new THREE.Vector2(r1, -len), new THREE.Vector2((r0 + r1) * 0.55, -len * 0.5), new THREE.Vector2(r0, 0), new THREE.Vector2(r0 * 0.75, r0 * 0.6), new THREE.Vector2(0.001, r0 * 0.8)];
  const g = new THREE.LatheGeometry(prof, seg); g.scale(1, 1, sz); g.translate(x, y, z);
  g.deleteAttribute('uv'); g.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1)); return g;
}
function body(cheap) {
  const s = cheap ? 5 : 7;
  const t = new THREE.LatheGeometry((cheap ? [[0.001, 0.86], [0.17, 0.98], [0.145, 1.12], [0.2, 1.4], [0.15, 1.47], [0.05, 1.5], [0.001, 1.58]] : [[0.001, 0.86], [0.13, 0.88], [0.17, 0.98], [0.145, 1.12], [0.17, 1.28], [0.2, 1.4], [0.15, 1.47], [0.05, 1.5], [0.045, 1.58], [0.001, 1.58]]).map(p => new THREE.Vector2(...p)), cheap ? 7 : 10);
  t.scale(1, 1, 0.62); t.deleteAttribute('uv'); t.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(t.attributes.position.count), 1));
  const h = new THREE.SphereGeometry(0.105, cheap ? 7 : 10, cheap ? 5 : 8); h.scale(0.88, 1.12, 1); h.translate(0, 1.65, 0.01); h.deleteAttribute('uv'); h.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(h.attributes.position.count).fill(1), 1));
  return mergeGeometries([t, h, limb(0.055, 0.042, 0.28, 0.23, 1.41, 0, 2, s), limb(0.055, 0.042, 0.28, -0.23, 1.41, 0, 3, s), limb(0.042, 0.03, 0.3, 0.23, 1.13, 0, 6, s), limb(0.042, 0.03, 0.3, -0.23, 1.13, 0, 7, s), limb(0.085, 0.05, 0.88, 0.095, 0.93, 0, 4, s), limb(0.085, 0.05, 0.88, -0.095, 0.93, 0, 5, s)]);
}

const GLSL = `
attribute float part; attribute vec4 seed; uniform float uT; uniform float uE; uniform float uWalk;
mat3 rx(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 rz(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
void pose(inout vec3 p, inout vec3 n){
  float ph = uT*(uWalk>0.5 ? 5.5 : 6.6)*(0.95+seed.y*0.1) + seed.x*6.283;
  float side = (part==2.||part==4.||part==6.) ? 1. : -1.; bool arm = (part>1.5 && part<3.5) || part>5.5;
  mat3 R = mat3(1.); vec3 piv = vec3(0.);
  if (uWalk > 0.5) {
    float sw = sin(ph);
    if (arm) { piv=vec3(side*.23,1.41,0.); R = rx(sw*side*.4)*rz(side*.08); }
    if (part>3.5 && part<5.5) { piv=vec3(side*.095,.93,0.); R = rx(-sw*side*.45); }
    p = R*(p-piv)+piv; n = R*n; p.y += abs(cos(ph))*.03; return;
  }
  float b = sin(ph), c = cos(ph*.5);
  mat3 F = mat3(1.);
  if (arm) {
    piv=vec3(side*.23,1.41,0.);
    float up = step(.6, seed.z) * (seed.w>.6 && side<0. ? 0. : 1.);
    if (part>5.5) { vec3 el=vec3(side*.23,1.13,0.); F = rx(-mix(1.5+b*.3, .5+c*.3, up)); p = F*(p-el)+el; n = F*n; }
    float lift = mix(.45+b*.2, 2.3+c*.25*side, up);
    R = rz(side*(.2+up*.5+c*.12*side))*rx(-lift*(.6+.4*uE));
  }
  if (part>3.5 && part<5.5) { piv=vec3(side*.095,.93,0.); R = rz(side*.1)*rx(-max(0.,b*side)*.18*uE); }
  if (part>.5 && part<1.5) { piv=vec3(0.,1.55,0.); R = rx(b*.18*uE); }
  p = R*(p-piv)+piv; n = R*n;
  float k = smoothstep(.0,1.5,p.y);
  p.x += c*.07*k*uE; p.z += b*.02*k*uE; p.y -= (b*.5+.5)*.06*k*uE;
}`;

export function people(list, o = {}) {
  const n = list.length, geo = body(o.cheap), r = rng(o.seed || 17);
  const seeds = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) seeds[i] = r();
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  const U = { uT: { value: 0 }, uE: { value: 1 }, uWalk: { value: o.mode === 'walk' ? 1 : 0 }, uRim: { value: new THREE.Color(o.rim ?? 0x000000) } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: o.rough ?? 0.45, metalness: 0 });
  mat.userData.finish = false;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = GLSL + 'varying float vPart; varying float vSkin;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(normal); vec3 awkP = position; pose(awkP, objectNormal); vPart = (part>.5&&part<1.5&&position.y>1.7) ? 0. : part; vSkin = seed.w;')
      .replace('#include <begin_vertex>', 'vec3 transformed = awkP;');
    s.fragmentShader = 'uniform vec3 uRim; varying float vPart; varying float vSkin;\n' + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n if (vPart>.5&&vPart<1.5) diffuseColor.rgb = mix(vec3(.08,.05,.04), vec3(.3,.2,.15), vSkin);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uRim*pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),3.);');
  };
  mat.customProgramCacheKey = () => 'awkPeople';
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = n; m.frustumCulled = false;
  const pal = o.colors || [0x0c0c0e, 0x15110f, 0x2a0c0c, 0x101820, 0x1c1c1c, 0x3a3a40], col = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  list.forEach((p, i) => { p.s ||= 0.92 + r() * 0.16; p.w ||= 0.9 + r() * 0.2; p.ox = p.oz = 0; m.setColorAt(i, col.set(pal[(r() * pal.length) | 0])); });
  const put = (i, x, y, z, yaw, k = 1) => { const p = list[i]; M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, yaw), S.set(p.w * k, p.s * k, p.w * k)); m.setMatrixAt(i, M); };
  list.forEach((p, i) => put(i, p.x, p.y || 0, p.z, p.yaw));
  m.userData = { U, list, put, tick(t, e = 1) { U.uT.value = t; U.uE.value = e; }, flush() { m.instanceMatrix.needsUpdate = true; } };
  return m;
}
