// Gameplay presentation: pickups, projectiles, ground telegraphs, sight cones, hazards and obstacles.
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from '../vendor/addons/geometries/RoundedBoxGeometry.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// Merge coloured parts into one vertex-coloured geometry.
function merge(parts) {
  const c = new THREE.Color();
  return mergeGeometries(parts.map(([geo, col, x = 0, y = 0, z = 0]) => {
    const g = geo.index ? geo.toNonIndexed() : geo; g.translate(x, y, z); g.deleteAttribute('uv');
    const n = g.attributes.position.count, a = new Float32Array(n * 3); c.set(col); for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  }));
}
const lathe = (pts, n = 16) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
function star(r = 0.3, depth = 0.08, n = 5, inner = 0.48) {
  const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r * inner : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: r * 0.12, bevelThickness: r * 0.12, bevelSegments: 2 }).translate(0, 0, -depth / 2);
}
const ball = (r, sx = 1, sy = 1, sz = 1, n = 12) => new THREE.SphereGeometry(r, n, Math.max(6, n * 0.7 | 0)).scale(sx, sy, sz);
const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
const box = (x, y, z, r = 0.03) => new RoundedBoxGeometry(x, y, z, 2, Math.min(r, x / 2.1, y / 2.1, z / 2.1));

const PICKUPS = {
  coin: () => [merge([[lathe([[0, -0.03], [0.17, -0.03], [0.19, -0.045], [0.23, -0.045], [0.25, -0.02], [0.25, 0.02], [0.23, 0.045], [0.19, 0.045], [0.17, 0.03], [0, 0.03]], 24).rotateX(Math.PI / 2), 0xffc83a], [star(0.11, 0.07), 0xffe080]]), { metalness: 1, roughness: 0.28, emissive: 0x6a4200 }],
  star: () => [merge([[star(0.3, 0.1), 0xffd040]]), { metalness: 0.6, roughness: 0.25, emissive: 0x8a5a00 }],
  gumdrop: () => [merge([[lathe([[0, -0.16], [0.2, -0.16], [0.23, -0.1], [0.2, 0.04], [0.13, 0.14], [0, 0.18]]), 0xff3a5a]]), { roughness: 0.35, emissive: 0x400810, clearcoat: 0.6 }],
  onion: () => [merge([[lathe([[0, -0.2], [0.12, -0.17], [0.21, -0.06], [0.2, 0.05], [0.1, 0.15], [0.03, 0.24], [0, 0.3]]), 0xd8a04a], [new THREE.ConeGeometry(0.03, 0.16, 6), 0x6aa030, 0, 0.34, 0]]), { roughness: 0.4, emissive: 0x2a1800 }],
  apple: () => [merge([[lathe([[0, -0.16], [0.1, -0.18], [0.19, -0.06], [0.2, 0.06], [0.13, 0.16], [0, 0.12]]), 0xd8202a], [cyl(0.015, 0.02, 0.12, 5), 0x5a3a1a, 0, 0.2, 0], [ball(0.07, 1, 0.25, 0.5, 8), 0x4a9a2a, 0.07, 0.22, 0]]), { roughness: 0.25, emissive: 0x400000, clearcoat: 1 }],
  heart: () => { const s = new THREE.Shape(); s.moveTo(0, -0.22); s.bezierCurveTo(-0.4, 0.05, -0.18, 0.32, 0, 0.12); s.bezierCurveTo(0.18, 0.32, 0.4, 0.05, 0, -0.22); return [merge([[new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3 }).translate(0, 0, -0.04), 0xff4a7a]]), { roughness: 0.3, emissive: 0x601020 }]; },
  gem: () => [merge([[new THREE.OctahedronGeometry(0.24).scale(1, 1.4, 1), 0x60c8ff]]), { metalness: 0.3, roughness: 0.1, emissive: 0x104080, flatShading: true }],
  cookie: () => [merge([[cyl(0.22, 0.22, 0.07, 18).rotateX(Math.PI / 2), 0xb06a30], ...[[0.08, 0.08], [-0.09, 0.03], [0.02, -0.1], [-0.05, 0.13]].map(([x, y]) => [ball(0.035, 1, 1, 1.3, 6), 0x3a1a0a, x, y, 0])]), { roughness: 0.8, emissive: 0x201000 }],
  muffin: () => [merge([[cyl(0.17, 0.12, 0.18, 14), 0xc88a50, 0, -0.1, 0], [ball(0.21, 1, 0.7, 1), 0x9a5a2a, 0, 0.03, 0], [ball(0.05), 0xd02030, 0, 0.18, 0]]), { roughness: 0.7, emissive: 0x201000 }],
  flower: () => [merge([[ball(0.08), 0xffc020], ...[0, 1, 2, 3, 4, 5].map(i => [ball(0.1, 1, 1, 0.4, 8), 0xff90c0, Math.cos(i * 1.047) * 0.15, Math.sin(i * 1.047) * 0.15, 0])]), { roughness: 0.5, emissive: 0x301020 }],
  key: () => [merge([[new THREE.TorusGeometry(0.1, 0.03, 8, 16), 0xffc83a, 0, 0.15, 0], [cyl(0.025, 0.025, 0.32), 0xffc83a, 0, -0.1, 0], [box(0.1, 0.04, 0.04, 0.01), 0xffc83a, 0.05, -0.22, 0], [box(0.08, 0.04, 0.04, 0.01), 0xffc83a, 0.04, -0.14, 0]]), { metalness: 1, roughness: 0.3, emissive: 0x6a4200 }],
  potion: () => [merge([[lathe([[0, -0.2], [0.14, -0.18], [0.18, -0.05], [0.06, 0.1], [0.06, 0.2], [0, 0.2]]), 0x60f0a0], [cyl(0.05, 0.045, 0.08), 0x8a5a30, 0, 0.24, 0]]), { roughness: 0.15, emissive: 0x106030 }],
  scroll: () => [merge([[cyl(0.07, 0.07, 0.4).rotateZ(1.2), 0xf0dcb0], [cyl(0.075, 0.075, 0.05).rotateZ(1.2), 0xc02030]]), { roughness: 0.7, emissive: 0x302010 }],
  egg: () => [merge([[ball(0.17, 1, 1.3, 1), 0xfff4e0]]), { roughness: 0.35, emissive: 0x302820 }],
  firefly: () => [merge([[cyl(0.13, 0.13, 0.3, 14), 0xd8ff90], [cyl(0.14, 0.14, 0.05, 14), 0x8a8a80, 0, 0.17, 0]]), { roughness: 0.2, emissive: 0x80a020 }],
};
const ALIAS = { candy: 'gumdrop', sweet: 'gumdrop', gold: 'coin', ring: 'coin', food: 'muffin', cake: 'muffin', bread: 'muffin', letter: 'scroll', page: 'scroll', map: 'scroll', crystal: 'gem', jewel: 'gem', orb: 'gem', rose: 'flower', jar: 'firefly', ingredient: 'potion' };

const SHOTS = {
  arrow: () => [merge([[cyl(0.018, 0.018, 0.8, 6).rotateX(Math.PI / 2), 0x8a5a30], [new THREE.ConeGeometry(0.045, 0.14, 6).rotateX(Math.PI / 2), 0xc0c4cc, 0, 0, 0.45], [box(0.01, 0.12, 0.16, 0.004), 0xe04030, 0, 0, -0.34], [box(0.12, 0.01, 0.16, 0.004), 0xe04030, 0, 0, -0.34]]), { roughness: 0.6 }],
  bolt: () => [merge([[ball(0.16, 1, 1, 1.8), 0xffffff]]), { glow: 0x8cff6a }],
  star: () => [merge([[star(0.26, 0.08), 0xffffff]]), { glow: 0xff8ae0, spin: 12 }],
  fireball: () => [merge([[new THREE.IcosahedronGeometry(0.32, 1), 0xffffff]]), { glow: 0xff7a20, spin: 6 }],
  food: () => [merge([[ball(0.16, 1, 0.9, 1.2), 0xb0602a], [cyl(0.03, 0.03, 0.25, 6).rotateX(Math.PI / 2), 0xf0e8d8, 0, 0, -0.25], [ball(0.05), 0xf0e8d8, 0, 0, -0.38]]), { roughness: 0.5, spin: 10 }],
  pie: () => [merge([[cyl(0.26, 0.2, 0.1, 16), 0xc88a40], [ball(0.23, 1, 0.45, 1), 0xfff8ec, 0, 0.06, 0], [ball(0.05), 0xd02030, 0, 0.17, 0]]), { roughness: 0.5, spin: 8 }],
  rock: () => [merge([[new THREE.DodecahedronGeometry(0.3).scale(1, 0.8, 1.1), 0x7a746c]]), { roughness: 0.9, flatShading: true, spin: 7 }],
  tomato: () => [merge([[ball(0.15, 1, 0.85, 1), 0xe02a1a], [ball(0.06, 1, 0.3, 1, 6), 0x3a8a2a, 0, 0.12, 0]]), { roughness: 0.3, spin: 9 }],
  snowball: () => [merge([[new THREE.IcosahedronGeometry(0.16, 1), 0xf4f8ff]]), { roughness: 0.8, spin: 6 }],
  milk: () => [merge([[ball(0.25, 1, 1, 1.3), 0xfffaf0]]), { roughness: 0.2 }],
  mud: () => [merge([[new THREE.IcosahedronGeometry(0.18, 1), 0x5a3a20]]), { roughness: 0.4, spin: 6 }],
  gumdrop: () => [PICKUPS.gumdrop()[0], { roughness: 0.35, spin: 8 }],
  potion: () => [PICKUPS.potion()[0], { roughness: 0.2, emissive: 0x106030, spin: 10 }],
  onion: () => [PICKUPS.onion()[0], { roughness: 0.4, spin: 10 }],
};
const PARCELS = {
  sack: () => merge([[lathe([[0, 0], [0.25, 0.02], [0.32, 0.2], [0.26, 0.45], [0.08, 0.58], [0.14, 0.7], [0, 0.68]]), 0xb89a6a], [new THREE.TorusGeometry(0.09, 0.025, 6, 12).rotateX(Math.PI / 2), 0x6a4a2a, 0, 0.58, 0]]),
  crate: () => merge([[box(0.6, 0.6, 0.6), 0xa87848, 0, 0.3, 0], [box(0.64, 0.08, 0.64), 0x6a4424, 0, 0.1, 0], [box(0.64, 0.08, 0.64), 0x6a4424, 0, 0.5, 0]]),
  suitcase: () => merge([[box(0.7, 0.45, 0.25, 0.05), 0x7a4a2a, 0, 0.23, 0], [box(0.06, 0.47, 0.27, 0.01), 0x3a2010, 0.2, 0.23, 0], [box(0.06, 0.47, 0.27, 0.01), 0x3a2010, -0.2, 0.23, 0], [new THREE.TorusGeometry(0.08, 0.02, 6, 10, Math.PI), 0x3a2010, 0, 0.46, 0]]),
  gift: () => merge([[box(0.5, 0.45, 0.5), 0xd04060, 0, 0.23, 0], [box(0.52, 0.47, 0.1, 0.01), 0xffd040, 0, 0.23, 0], [box(0.1, 0.47, 0.52, 0.01), 0xffd040, 0, 0.23, 0], [ball(0.1), 0xffd040, 0, 0.5, 0]]),
  cake: () => merge([[cyl(0.3, 0.3, 0.25, 20), 0xf0c0d0, 0, 0.13, 0], [cyl(0.2, 0.2, 0.2, 20), 0xfff0f4, 0, 0.35, 0], [ball(0.05), 0xd02030, 0, 0.5, 0]]),
  barrel: () => merge([[lathe([[0, 0], [0.24, 0], [0.3, 0.35], [0.24, 0.7], [0, 0.7]]), 0x8a5a30], [new THREE.TorusGeometry(0.28, 0.02, 6, 16).rotateX(Math.PI / 2), 0x404044, 0, 0.18, 0], [new THREE.TorusGeometry(0.28, 0.02, 6, 16).rotateX(Math.PI / 2), 0x404044, 0, 0.52, 0]]),
  log: () => merge([[cyl(0.15, 0.15, 0.9).rotateZ(Math.PI / 2), 0x6a4a2a, 0, 0.15, 0], [cyl(0.13, 0.13, 0.85).rotateZ(Math.PI / 2), 0x7a5a3a, 0, 0.38, 0]]),
};
const OBST = {
  crate: w => merge([[box(w * 0.55, w * 0.55, w * 0.55, 0.05), 0xa87848, -w * 0.2, w * 0.275, 0], [box(w * 0.45, w * 0.45, w * 0.45, 0.05), 0x94683c, w * 0.28, w * 0.225, 0.1], [box(w * 0.35, w * 0.35, w * 0.35, 0.04), 0xb88858, -w * 0.15, w * 0.72, 0]]),
  rock: w => merge([[new THREE.DodecahedronGeometry(w * 0.5, 1).scale(1, 0.8, 0.9), 0x7c766e, 0, w * 0.3, 0], [new THREE.DodecahedronGeometry(w * 0.25, 0), 0x6a655e, w * 0.4, w * 0.15, 0.2]]),
  hay: w => merge([[cyl(w * 0.4, w * 0.4, w * 0.9, 16).rotateZ(Math.PI / 2), 0xd8b860, 0, w * 0.4, 0]]),
  snow: w => merge([[ball(w * 0.55, 1, 0.75, 1), 0xeef4ff, 0, w * 0.15, 0]]),
  barrel: w => merge([[lathe([[0, 0], [0.4, 0], [0.5, 0.6], [0.4, 1.2], [0, 1.2]]), 0x8a5a30, -0.4, 0, 0], [lathe([[0, 0], [0.4, 0], [0.5, 0.6], [0.4, 1.2], [0, 1.2]]), 0x7a4a28, 0.5, 0, 0.2]]),
  cactus: w => merge([[new THREE.CapsuleGeometry(0.25, 1.8, 4, 10), 0x4a8a40, 0, 1.1, 0], [new THREE.CapsuleGeometry(0.16, 0.6, 4, 8), 0x4a8a40, 0.55, 1.5, 0], [cyl(0.14, 0.14, 0.5).rotateZ(1.57), 0x4a8a40, 0.3, 1.15, 0]]),
};
const hurdle = (w, look) => {
  const col = look === 'rock' ? 0x7c766e : look === 'snow' ? 0xdde8f4 : look === 'hay' ? 0xd8b860 : 0x7a5232;
  if (look === 'log' || !look) return merge([[cyl(0.32, 0.36, w, 12).rotateZ(Math.PI / 2), col, 0, 0.34, 0], [cyl(0.26, 0.26, w + 0.02, 12).rotateZ(Math.PI / 2), 0xc8a070, 0, 0.34, 0]]);
  if (look === 'fence') { const parts = [[box(w, 0.14, 0.08), 0xe8dcc0, 0, 0.75, 0], [box(w, 0.14, 0.08), 0xe8dcc0, 0, 0.4, 0]]; for (let x = -w / 2; x <= w / 2 + 0.01; x += w / Math.ceil(w / 2.5)) parts.push([box(0.18, 1, 0.18), 0x8a6a48, x, 0.5, 0]); return merge(parts); }
  return merge([[box(w, 0.7, 0.8, 0.15), col, 0, 0.35, 0]]);
};

// Ground decals drawn by one small shader: ring, arc, lane and sight cone, each with a filling edge.
const DECAL_V = 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }';
const DECAL_F = `uniform vec3 col; uniform float u, kind, arc, asp, alpha, time; varying vec2 vP;
void main(){
  float edge, fillv, inside = 1.;
  if (kind < 1.5) { // 0 ring, 1 arc (opening toward +z)
    float r = length(vP); if (r > 1.) discard; edge = smoothstep(.9, .97, r); fillv = r;
    if (kind > .5) { float a = abs(atan(vP.x, vP.y)); if (a > arc) discard; edge = max(edge, smoothstep(arc - .08, arc - .01, a)); }
  } else { // lane along +z
    if (vP.y < 0.) discard; float s = abs(vP.x); edge = max(smoothstep(1. - .12 * asp, 1., s), smoothstep(.97, 1., vP.y)); fillv = vP.y;
  }
  float f = step(fillv, u), lip = smoothstep(.08, 0., abs(fillv - u)) * step(.01, u);
  float stripe = .5 + .5 * sin((vP.x + vP.y) * 18. - time * 6.);
  float a = (.12 + .06 * stripe) + f * .32 + edge * .7 + lip * .5;
  gl_FragColor = vec4(col * (1. + edge * .6 + lip), clamp(a, 0., 1.) * alpha * inside);
}`;

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export async function createPlayView(V) {
  const R = V.R, root = new THREE.Group(); root.name = 'play'; V.scene.add(root);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = V3(), s3 = V3(), look = V3(), Z = V3(0, 0, 1), col = new THREE.Color();
  const mat = (o = {}) => { const { glow, spin, clearcoat, ...rest } = o; const M = glow ? new THREE.MeshStandardMaterial({ vertexColors: true, emissive: glow, emissiveIntensity: 3, roughness: 0.4 }) : new (clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ vertexColors: true, roughness: 0.6, ...rest, ...(clearcoat ? { clearcoat } : {}) }); return M; };
  const tex = glowTex();

  // ---- instanced pools
  const pools = new Map();
  const pool = (key, make, max = 64) => {
    let P = pools.get(key); if (P) return P;
    const [geo, o] = make(), mesh = new THREE.InstancedMesh(geo, mat(o), max); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = !o.glow && R.q.level > 1; root.add(mesh);
    P = { mesh, o, n: 0, max }; pools.set(key, P); return P;
  };
  const put = (P, x, y, z, k = 1) => { if (P.n >= P.max) return; m4.compose(p.set(x, y, z), q, s3.setScalar(k)); P.mesh.setMatrixAt(P.n++, m4); };
  const halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 256);
  halos.count = 0; halos.frustumCulled = false; halos.setColorAt(0, col.set(0xffffff)); root.add(halos); let nh = 0;
  const halo = (x, y, z, k, c, a = 0.5) => { if (nh >= 256) return; m4.compose(p.set(x, y, z), V.camera.quaternion, s3.setScalar(k)); halos.setMatrixAt(nh, m4); halos.setColorAt(nh++, col.set(c).multiplyScalar(a)); };

  // ---- decals
  const dgeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), decals = []; let nd = 0;
  const decal = (kind, pos, yaw, sx, sz, u, color, o = {}) => {
    let d = decals[nd];
    if (!d) { d = new THREE.Mesh(dgeo, new THREE.ShaderMaterial({ vertexShader: DECAL_V, fragmentShader: DECAL_F, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide,
      uniforms: { col: { value: new THREE.Color() }, u: { value: 0 }, kind: { value: 0 }, arc: { value: 1 }, asp: { value: 1 }, alpha: { value: 1 }, time: { value: 0 } } })); d.renderOrder = 5; d.frustumCulled = false; root.add(d); decals.push(d); }
    nd++; d.visible = true; d.position.set(pos[0], pos[1] + 0.06 + nd * 0.002, pos[2]); d.rotation.y = yaw; d.scale.set(sx, 1, sz);
    const U = d.material.uniforms; U.col.value.set(color); U.u.value = u; U.kind.value = kind; U.arc.value = o.arc ?? 1; U.asp.value = Math.min(4, 1 / Math.max(0.3, sx)); U.alpha.value = o.alpha ?? 1; U.time.value = time;
  };
  // ---- one-off objects keyed by their simulation record
  const objs = new Map(), shared = mat({ roughness: 0.75 }), geos = new Map();
  const cached = (k, make) => geos.get(k) || geos.set(k, make()).get(k);
  let seen = new Set(), time = 0;
  const obj = (key, make) => { let o = objs.get(key); if (!o) { o = make(); root.add(o); objs.set(key, o); } seen.add(key); return o; };
  const mesh = geo => { const m = new THREE.Mesh(geo, shared); m.castShadow = m.receiveShadow = true; return m; };
  const beamGeo = new THREE.CylinderGeometry(0.3, 1, 1, 24, 1, true).translate(0, 0.5, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

  const shotPool = (kind, color) => { const k = SHOTS[kind] ? kind : 'rock'; return pool(`s:${k}:${color || ''}`, () => { const [g, o] = SHOTS[k](); return [g, o.glow && color ? { ...o, glow: color } : o]; }, 48); };
  const drawShot = (kind, color, pos, vel, t, k = 1) => {
    const P = shotPool(kind, color);
    if (P.o.spin) q.setFromEuler(e.set(t * P.o.spin, t * P.o.spin * 0.7, 0)); else q.setFromUnitVectors(Z, look.set(vel[0], vel[1], vel[2]).normalize());
    put(P, pos[0], pos[1], pos[2], k);
    if (P.o.glow) { halo(pos[0], pos[1], pos[2], 1.5 * k, P.o.glow, 0.8); const l = Math.hypot(...vel) || 1; for (let i = 1; i < 5; i++) halo(pos[0] - (vel[0] / l) * i * 0.3 * k, pos[1] - (vel[1] / l) * i * 0.3 * k, pos[2] - (vel[2] / l) * i * 0.3 * k, (1.1 - i * 0.2) * k, P.o.glow, 0.5 - i * 0.1); }
  };
  const HAZ = { fireball: 'fireball', rock: 'rock', milk: 'milk', magic: 'star', pie: 'pie' };

  function clear() { for (const P of pools.values()) P.mesh.count = 0; halos.count = 0; for (const d of decals) d.visible = false; for (const o of objs.values()) o.removeFromParent(); objs.clear(); }

  return {
    root,
    async preload() {},
    event(ev, g) {
      if (ev.type === 'hit' && ev.heavy && !ev.quiet && R.q.level > 0 && ev.target?.chest) R.flash?.(ev.target.chest, 0xffc070, 6, 0.12, 6);
    },
    update(g, dt) {
      const S = g.play; time = g.time; seen = new Set(); nd = nh = 0; for (const P of pools.values()) P.n = 0;
      const k = Math.max(0.35, Math.min(6, g.player?.k || 1));
      g.pickups.forEach((c, i) => {
        const kind = PICKUPS[c.kind] ? c.kind : ALIAS[c.kind] || 'gem', P = pool('p:' + kind, PICKUPS[kind], 200), y = c.pos[1] + Math.sin(time * 3 + i) * 0.08 * k;
        q.setFromEuler(e.set(0, time * 2.6 + i * 0.7, 0)); put(P, c.pos[0], y, c.pos[2], k * (c.scale || 1.15));
        halo(c.pos[0], y, c.pos[2], 1.1 * k, kind === 'apple' || kind === 'heart' ? 0xff5040 : kind === 'gem' ? 0x60b0ff : kind === 'potion' ? 0x60ff90 : 0xffc040, 0.28);
      });
      if (S) {
        for (const s of S.shots) drawShot(s.kind, s.color, s.pos, s.vel, s.t, s.scale || 1);
        for (const T of S.telegraphs || []) {
          const c = T.color || (T.heavy ? 0xff3020 : 0xff8a20);
          if (T.shape === 'ring') for (const at of [T.pos, ...(T.more || [])]) decal(0, at, 0, T.r, T.r, T.u, c);
          else if (T.shape === 'arc') decal(1, T.pos, T.yaw, T.r, T.r, T.u, c, { arc: T.arc, alpha: 0.8 });
          else if (T.shape === 'line') decal(2, T.pos, T.yaw, T.w / 2 + 0.2, T.len, T.u, c);
          else if (T.shape === 'aim') { const dx = T.to[0] - T.pos[0], dz = T.to[2] - T.pos[2], gy = g.world.ground(T.pos[0], T.pos[1], T.pos[2])?.y ?? T.pos[1] - 1; decal(2, [T.pos[0], gy, T.pos[2]], Math.atan2(dx, dz), 0.12, Math.hypot(dx, dz), T.u, c, { alpha: 0.7 }); halo(T.pos[0], T.pos[1] + 0.2, T.pos[2], 0.6 + T.u, c, 0.8); }
        }
        const tg = S.target; if (S.fight && tg?.alive && !tg.gone && !g.cine) decal(0, [tg.pos[0], g.world.ground(tg.pos[0], tg.pos[1] + 0.5, tg.pos[2])?.y ?? tg.pos[1], tg.pos[2]], 0, tg.radius + 0.35, tg.radius + 0.35, 0, 0xfff0c0, { alpha: 0.55 });
        for (const h of S.hazards || []) {
          if (h.t < 0) continue; const u = Math.min(1, h.t / h.dur); decal(0, h.pos, 0, h.r, h.r, u, h.color || 0xff4020);
          const from = h.from || [h.pos[0] + 3, h.pos[1] + 16 * Math.max(0.5, k), h.pos[2] - 3], f = u * u * 0.6 + u * 0.4, at = from.map((v, i) => v + (h.pos[i] - v) * f);
          if (h.from) at[1] += Math.sin(u * Math.PI) * 3;
          drawShot(HAZ[h.kind] || h.kind, h.color, at, h.pos.map((v, i) => v - from[i]), h.t, Math.max(1, h.r * 0.8));
        }
        if (S.watch) {
          for (const w of S.watch.watchers) if (!w.a.gone && !w.off && w.cone !== false) decal(1, w.a.pos, w.a.yaw, w.range, w.range, 0, w.alert > 0.1 ? 0xff4020 : 0xffe080, { arc: w.fov / 2, alpha: 0.45 + w.alert * 0.5 });
          for (const l of S.watch.lights) { decal(0, l.pos, 0, l.r, l.r, 1, l.on ? 0xff4020 : 0xfff0b0, { alpha: 0.9 }); if (l.beam !== false) { const b = obj(l, () => new THREE.Mesh(beamGeo, beamMat)); b.position.fromArray(l.pos); b.scale.set(l.r, 18, l.r); } }
        }
        for (const b of S.obstacles || []) {
          if (b.prop) continue;
          const o = obj(b, () => mesh(b.kind === 'hurdle' ? cached(`h${b.look}${b.w.toFixed(1)}`, () => hurdle(b.w, b.look)) : cached(`o${b.look}${b.w.toFixed(1)}`, () => (OBST[b.look] || OBST.crate)(b.w))));
          o.position.fromArray(b.pos); o.rotation.y = b.yaw; o.visible = !(b.hit && b.kind !== 'hurdle');
        }
        for (const c of S.parcels || []) { const o = obj(c, () => mesh(cached('c' + c.look, PARCELS[c.look] || PARCELS.sack))); o.position.fromArray(c.pos); o.scale.setScalar(k); if (S.carrying && g.player && Math.hypot(c.pos[0] - g.player.pos[0], c.pos[2] - g.player.pos[2]) < 1.5 * k) { o.rotation.y = g.player.yaw; o.position.y -= 0.25 * k; } }
        if (S.toss) { const T = S.toss, o = obj(T, () => { const m = V.held(T.item) || new THREE.Group(); const w = new THREE.Group(); w.add(m); return w; }), to = T.to.chest;
          o.position.set(T.from[0] + (to[0] - T.from[0]) * T.t, T.from[1] + (to[1] - T.from[1]) * T.t + Math.sin(T.t * Math.PI) * 1.2, T.from[2] + (to[2] - T.from[2]) * T.t); o.rotation.set(T.t * 12, 0, T.t * 5); halo(o.position.x, o.position.y, o.position.z, 1.2, 0xffd0ff, 0.7); }
      }
      for (const P of pools.values()) { P.mesh.count = P.n; P.mesh.visible = P.n > 0; if (P.n) P.mesh.instanceMatrix.needsUpdate = true; }
      halos.count = nh; halos.visible = nh > 0; if (nh) { halos.instanceMatrix.needsUpdate = true; halos.instanceColor.needsUpdate = true; }
      for (let i = nd; i < decals.length; i++) decals[i].visible = false;
      for (const [key, o] of objs) if (!seen.has(key)) { o.removeFromParent(); objs.delete(key); }
    },
    clear,
  };
}
