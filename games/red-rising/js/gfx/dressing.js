// The small things that make a place look lived in: decals, scattered clutter,
// contact shadows under feet and props, and trim that breaks up plain boxes.
import * as THREE from './three.js';
import { patch, settings } from './materials.js';
import { SOLID } from '../world.js';
import { rng, clamp, noise } from '../util.js';

// ---------------------------------------------------------------- decal atlas
// Dark decals multiply what lies beneath; painted ones are lit like any surface.
const DARK = ['blob', 'stain', 'crack', 'scorch', 'streak', 'prints', 'ruts', 'oil'];
const PAINT = ['leaves', 'moss', 'hazard', 'sigil', 'scythe', 'straw', 'litter', 'petals'];
let atlas = null;

function makeAtlas() {
  if (atlas) return atlas;
  const S = 256, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 4;
  const c = cv.getContext('2d'), r = rng(77);
  const cell = (i, f) => { c.save(); c.translate((i % 4) * S, (i >> 2) * S); c.beginPath(); c.rect(6, 6, S - 12, S - 12); c.clip(); c.translate(S / 2, S / 2); f(); c.restore(); };
  const blot = (x, y, rad, a, col = '0,0,0') => { const g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.6, `rgba(${col},${a * 0.5})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
  const inDisc = R => { const a = r() * 6.283, d = Math.sqrt(r()) * R; return [Math.cos(a) * d, Math.sin(a) * d]; };
  const branch = (x, y, a, len, w, depth) => {
    c.lineWidth = w; c.beginPath(); c.moveTo(x, y);
    for (let i = 0; i < 8; i++) { a += r.range(-0.5, 0.5); x += Math.cos(a) * len / 8; y += Math.sin(a) * len / 8; c.lineTo(x, y); if (depth && r() < 0.25) { c.stroke(); branch(x, y, a + r.pick([-1, 1]) * 0.8, len * 0.5, w * 0.6, depth - 1); c.lineWidth = w; c.beginPath(); c.moveTo(x, y); } }
    c.stroke();
  };
  const D = {
    blob: () => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 118); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-128, -128, 256, 256); },
    stain: () => { for (let i = 0; i < 40; i++) blot(...inDisc(60), r.range(15, 50), 0.16); },
    crack: () => { c.strokeStyle = 'rgba(0,0,0,.85)'; c.lineCap = 'round'; for (let i = 0; i < 5; i++) branch(0, 0, i * 1.3 + r(), r.range(70, 110), 3.5, 2); blot(0, 0, 30, 0.3); },
    scorch: () => { blot(0, 0, 100, 0.9); blot(0, 0, 60, 0.8); for (let i = 0; i < 50; i++) { const a = r() * 6.283, d = r.range(40, 95); blot(Math.cos(a) * d, Math.sin(a) * d, r.range(8, 22), 0.35); } },
    streak: () => { for (let i = 0; i < 26; i++) { const x = r.range(-100, 100), w = r.range(3, 16), h = r.range(60, 220); const g = c.createLinearGradient(0, -118, 0, -118 + h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.08, `rgba(0,0,0,${r.range(0.15, 0.5)})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x, -118, w, h); } },
    prints: () => { for (let i = 0; i < 6; i++) { c.save(); c.translate((i % 2 ? 14 : -14) + r.range(-3, 3), -95 + i * 38); c.rotate(r.range(-0.15, 0.15)); c.scale(1, 1.8); blot(0, -3, 10, 0.8); blot(0, 7, 8, 0.7); c.restore(); } },
    ruts: () => { for (const s of [-1, 1]) for (let i = 0; i < 60; i++) { const y = -115 + i * 3.9, k = Math.sin(i / 60 * Math.PI); blot(s * 55 + Math.sin(i * 0.2) * 3, y, 16, 0.22 * k); } },
    oil: () => { for (let i = 0; i < 14; i++) blot(...inDisc(40), r.range(25, 55), 0.5); for (let i = 0; i < 30; i++) blot(...inDisc(100), r.range(3, 10), 0.6); },
  };
  const fleck = (n, R, cols, w, h) => { for (let i = 0; i < n; i++) { const [x, y] = inDisc(R * (0.6 + r() * 0.4)); c.save(); c.translate(x, y); c.rotate(r() * 6.283); c.fillStyle = r.pick(cols); c.beginPath(); c.ellipse(0, 0, w * r.range(0.6, 1.3), h * r.range(0.6, 1.3), 0, 0, 6.283); c.fill(); c.restore(); } };
  const wear = n => { c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) blot(r.range(-110, 110), r.range(-110, 110), r.range(4, 26), r.range(0.3, 0.9)); c.globalCompositeOperation = 'source-over'; };
  const P = {
    leaves: () => fleck(160, 105, ['#7a4a1c', '#9a6a24', '#5a3a1a', '#a8501c', '#6a5a24'], 7, 4),
    moss: () => { for (let i = 0; i < 90; i++) blot(...inDisc(75), r.range(10, 36), 0.5, r.pick(['60,80,30', '80,96,36', '46,64,28'])); wear(30); },
    hazard: () => { c.save(); c.beginPath(); c.rect(-115, -26, 230, 52); c.clip(); c.fillStyle = '#c89a20'; for (let i = -8; i < 8; i++) { c.beginPath(); c.moveTo(i * 36, -30); c.lineTo(i * 36 + 18, -30); c.lineTo(i * 36 + 48, 30); c.lineTo(i * 36 + 30, 30); c.fill(); } c.restore(); wear(40); },
    sigil: () => { c.strokeStyle = '#c8a048'; c.lineWidth = 7; c.beginPath(); c.moveTo(0, -80); c.lineTo(90, 70); c.lineTo(-90, 70); c.closePath(); for (const y of [-20, 25]) { const w = (y + 80) * 0.6; c.moveTo(-w, y); c.lineTo(w, y); } c.moveTo(0, -80); c.lineTo(0, 70); c.stroke(); c.lineWidth = 4; c.beginPath(); c.arc(0, 10, 108, 0, 6.283); c.stroke(); wear(25); },
    scythe: () => { c.strokeStyle = '#a01c14'; c.lineCap = 'round'; c.lineWidth = 14; c.beginPath(); c.moveTo(-30, 95); c.lineTo(-20, -30); c.bezierCurveTo(-15, -110, 90, -90, 80, -10); c.stroke(); for (let i = 0; i < 8; i++) { c.lineWidth = 4; const x = r.range(-10, 70); c.beginPath(); c.moveTo(x, -70); c.lineTo(x, -70 + r.range(20, 70)); c.stroke(); } wear(30); },
    straw: () => { c.lineWidth = 2; for (let i = 0; i < 260; i++) { const [x, y] = inDisc(100), a = r() * 6.283, l = r.range(8, 20); c.strokeStyle = r.pick(['#b89850', '#a08040', '#c8a860']); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } },
    litter: () => { for (let i = 0; i < 22; i++) { const [x, y] = inDisc(95); c.save(); c.translate(x, y); c.rotate(r() * 6.283); c.fillStyle = r.pick(['#a8a49c', '#8a8478', '#7a3a30', '#3a5a7a', '#b0a080']); c.fillRect(-8, -6, r.range(8, 18), r.range(6, 14)); c.restore(); } },
    petals: () => fleck(120, 100, ['#b02018', '#d03a24', '#8a1410'], 5, 3),
  };
  DARK.forEach((n, i) => cell(i, D[n])); PAINT.forEach((n, i) => cell(i + 8, P[n]));
  atlas = new THREE.CanvasTexture(cv); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4;
  return atlas;
}
const cellOf = n => { const i = DARK.indexOf(n); return i >= 0 ? i : 8 + PAINT.indexOf(n); };
const cellUv = (i, u, v) => [((i % 4) + 0.02 + u * 0.96) / 4, 1 - ((i >> 2) + 0.02 + (1 - v) * 0.96) / 4];

const MULTIPLY = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
const darkMat = (inst) => new THREE.ShaderMaterial({ ...MULTIPLY, side: THREE.DoubleSide, uniforms: { map: { value: makeAtlas() } },
  vertexShader: `varying vec2 vUv; varying vec4 vC; void main(){ vUv=uv; vC=color; vec4 p=vec4(position,1.);
    ${inst ? 'p=instanceMatrix*p; vC.a=instanceColor.r;' : ''} gl_Position=projectionMatrix*viewMatrix*modelMatrix*p; }`,
  fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying vec4 vC; void main(){ float a=texture2D(map,vUv).a*vC.a; gl_FragColor=vec4(mix(vec3(1.),vC.rgb,a),1.); }',
  vertexColors: true });

// Collects decals into one mesh per blend mode.
class Decals {
  constructor(height, lift = 0.03) { this.h = height; this.lift = lift; this.L = [0, 1].map(() => ({ P: [], T: [], C: [], N: [], I: [] })); }
  quad(kind, at, nrm, seg, col, a) {
    const i = cellOf(kind), b = this.L[i < 8 ? 0 : 1], o = b.P.length / 3, c = new THREE.Color(col);
    for (let j = 0; j <= seg; j++) for (let k = 0; k <= seg; k++) {
      const u = k / seg, v = j / seg; b.P.push(...at(u * 2 - 1, v * 2 - 1)); b.T.push(...cellUv(i, u, v)); b.C.push(c.r, c.g, c.b, a); b.N.push(...nrm);
    }
    for (let j = 0; j < seg; j++) for (let k = 0; k < seg; k++) { const q = o + j * (seg + 1) + k; b.I.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); }
  }
  // Lie flat on the ground, following its slope.
  ground(kind, x, z, w, d = w, rot = 0, a = 0.6, col = cellOf(kind) < 8 ? 0x000000 : 0xffffff, y) {
    const c = Math.cos(rot), s = Math.sin(rot), seg = y === undefined && Math.max(w, d) > 1.5 ? Math.min(6, Math.ceil(Math.max(w, d) / 1.2)) : 1;
    this.quad(kind, (u, v) => { const lx = u * w / 2, lz = -v * d / 2, px = x + lx * c + lz * s, pz = z - lx * s + lz * c; return [px, (y ?? this.h(px, pz)) + this.lift, pz]; }, [0, 1, 0], seg, col, a);
  }
  // Hang on a wall facing `rot`.
  wall(kind, x, y, z, w, h, rot, a = 0.6, col = cellOf(kind) < 8 ? 0x000000 : 0xffffff, lean = 0) {
    const c = Math.cos(rot), s = Math.sin(rot);
    this.quad(kind, (u, v) => { const lx = u * w / 2, out = -v * h / 2 * lean; return [x + lx * c + out * s, y + v * h / 2, z - lx * s + out * c]; }, [s, 0, c], 1, col, a);
  }
  build(parent, indoor) {
    this.L.forEach((b, i) => {
      if (!b.I.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.T, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.C, 4)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.N, 3)); g.setIndex(b.I);
      let m;
      if (!i) m = darkMat(false);
      else {
        m = new THREE.MeshStandardMaterial({ map: makeAtlas(), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
        patch(m, 'decal', { flat: true, alpha: true, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;' });
      }
      const mesh = new THREE.Mesh(g, m); mesh.renderOrder = i ? 1 : 2; mesh.receiveShadow = !!i && !indoor; mesh.userData.own = mesh.userData.ownMat = true;
      parent.add(mesh);
    });
  }
}

// Soft shadows pooled under everyone on foot. They ground figures indoors and on phones.
export class Contacts {
  constructor(parent, max = 64) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, ...cellUv(0, uv.getX(i), uv.getY(i)));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(16).fill(0), 4));
    this.mesh = new THREE.InstancedMesh(g, darkMat(true), max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
    this.mesh.setColorAt(0, new THREE.Color()); this.max = max; this.n = 0; this.m = new THREE.Matrix4(); this.c = new THREE.Color();
    parent.add(this.mesh);
  }
  begin(k) { this.n = 0; this.k = k; }
  add(x, y, z, w = 0.55, d = w, yaw = 0, a = 1) {
    if (this.n >= this.max) return;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.m.set(c * w, 0, s * d, x, 0, 1, 0, y + 0.04, -s * w, 0, c * d, z, 0, 0, 0, 1);
    this.mesh.setMatrixAt(this.n, this.m); this.mesh.setColorAt(this.n++, this.c.setScalar(this.k * a));
  }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
}

// ---------------------------------------------------------------- clutter
function shape(kind) {
  const r = rng(kind.length * 31);
  let g;
  if (kind === 'pebble' || kind === 'chunk') {
    g = new THREE.IcosahedronGeometry(1, kind === 'chunk' ? 1 : 0); const p = g.attributes.position, seen = new Map();
    for (let i = 0; i < p.count; i++) { const k = p.getX(i).toFixed(2) + p.getY(i).toFixed(2) + p.getZ(i).toFixed(2); if (!seen.has(k)) seen.set(k, r.range(0.7, 1.25)); const s = seen.get(k); p.setXYZ(i, p.getX(i) * s * 1.2, Math.max(-0.3, p.getY(i) * s * 0.65), p.getZ(i) * s); }
    g.computeVertexNormals();
  } else if (kind === 'twig') g = new THREE.CylinderGeometry(0.6, 1, 1, 5, 1, true).rotateZ(Math.PI / 2).scale(1, 0.035, 0.035).translate(0, 0.03, 0);
  else if (kind === 'plank') g = new THREE.BoxGeometry(1, 0.04, 0.18).translate(0, 0.02, 0);
  else if (kind === 'can') g = new THREE.CylinderGeometry(0.3, 0.3, 1, 8).rotateZ(Math.PI / 2).translate(0, 0.3, 0);
  else if (kind === 'scrap') { g = new THREE.BoxGeometry(1, 0.06, 0.6, 2, 1, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.abs(p.getX(i)) * 0.3 + 0.03); g.computeVertexNormals(); }
  else if (kind === 'spike') g = new THREE.ConeGeometry(1, 1, 7, 2).translate(0, 0.5, 0);
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count, col = new Float32Array(n * 4), uv = new Float32Array(n * 2), p = g.attributes.position;
  for (let i = 0; i < n; i++) { col.set([1, 1, 1, p.getY(i) < 0.01 ? 0.6 : 1], i * 4); uv[i * 2] = p.getX(i) + p.getY(i); uv[i * 2 + 1] = p.getZ(i) + p.getY(i) * 0.7; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
const shapes = {}, mats = {};
function clutterMat(kind) {
  const k = kind + settings.detail;
  if (mats[k]) return mats[k];
  const metal = kind === 'scrap' || kind === 'can';
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: metal ? 0.45 : 0.85, metalness: metal ? 0.7 : 0 });
  return (mats[k] = patch(m, 'clutter', { color: 'diffuseColor.rgb *= .7 + .6*texture2D(uNoise, vW.xz*2.3+vW.y*1.7).b; if (uSnow > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82,.86,.92), smoothstep(.6,.9,normalize(vWN).y)*uSnow);',
    light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;' }));
}

// What each kind of place collects.
const THEMES = {
  wild: { dark: ['stain', 'prints'], paint: ['leaves', 'moss'], bits: [['pebble', 0x7a746c, 0.05, 0.16], ['chunk', 0x6e6a64, 0.12, 0.3], ['twig', 0x4a3828, 0.4, 1]] },
  wood: { dark: ['stain'], paint: ['leaves', 'leaves', 'moss'], bits: [['twig', 0x4a3828, 0.5, 1.4], ['twig', 0x3a2c20, 0.4, 1], ['pebble', 0x6a665e, 0.06, 0.2], ['chunk', 0x5e5c54, 0.15, 0.35]] },
  field: { dark: ['stain', 'ruts', 'prints'], paint: ['straw'], bits: [['pebble', 0x80766a, 0.05, 0.14], ['twig', 0x8a7040, 0.3, 0.6]] },
  war: { dark: ['stain', 'scorch', 'prints', 'ruts'], paint: ['straw', 'leaves'], bits: [['pebble', 0x706a62, 0.06, 0.18], ['plank', 0x5a4430, 0.5, 1.2], ['twig', 0x4a3828, 0.8, 1.3], ['chunk', 0x6a645c, 0.15, 0.35]] },
  yard: { dark: ['stain', 'crack', 'prints', 'ruts'], paint: ['straw', 'straw', 'leaves'], bits: [['pebble', 0x7a746c, 0.04, 0.12], ['plank', 0x5a4430, 0.5, 1], ['chunk', 0x77716a, 0.1, 0.25]], props: ['barrels', 'crates', 'sacks', 'woodpile', 'lumber'] },
  snow: { dark: ['prints', 'prints', 'ruts'], tint: 0x8090b0, paint: [], bits: [['chunk', 0x5a5c62, 0.1, 0.3], ['twig', 0x3a302a, 0.5, 1.2], ['pebble', 0x606268, 0.06, 0.15]] },
  under: { dark: ['stain', 'oil', 'crack', 'prints'], paint: ['litter'], bits: [['pebble', 0x7a5040, 0.05, 0.18], ['chunk', 0x6a4436, 0.15, 0.45], ['scrap', 0x6a5a50, 0.2, 0.5], ['can', 0x8a6a50, 0.12, 0.16]], props: ['barrels', 'crates', 'sacks', 'drums'] },
  works: { dark: ['oil', 'stain', 'crack'], paint: ['hazard', 'litter'], bits: [['scrap', 0x70747a, 0.2, 0.5], ['can', 0x8a8078, 0.12, 0.16], ['plank', 0x6a5440, 0.5, 1], ['pebble', 0x6a6460, 0.05, 0.12]], props: ['drums', 'crates'] },
  city: { dark: ['oil', 'stain', 'crack'], paint: ['litter', 'hazard', 'scythe'], bits: [['can', 0x9098a0, 0.12, 0.16], ['scrap', 0x60646a, 0.2, 0.4], ['plank', 0x5a4a40, 0.4, 0.8]] },
  marble: { dark: ['crack', 'stain'], paint: ['petals'], faint: 0.4, bits: [] },
  room: { dark: ['stain', 'crack'], paint: [], faint: 0.6, bits: [['pebble', 0x6a5a50, 0.03, 0.08]] },
  clean: { dark: ['stain'], paint: [], faint: 0.25, bits: [] },
};
function themeOf(L) {
  const id = L.course?.id || L.id;
  if (L.indoor) return /mine|grave|cave/.test(id) ? { ...THEMES.under, props: null, paint: [], bits: THEMES.under.bits.slice(0, 2) } : /hideout|cell|hall|home/.test(id) ? THEMES.room : THEMES.clean;
  if (L.course?.C.sim || L.air || (L.course && L.course.axis !== 'ground')) return null;
  if (id === 'institute' || id === 'olympus' || id === 'penthouse') return THEMES.marble;
  if (/yorkton|bazaar/.test(id)) return THEMES.city;
  if (id === 'staging' || id === 'webbery') return THEMES.works;
  if (L.under) return THEMES.under;
  if (L.high) return { ...THEMES.room, bits: [] };
  if (L.snowy) return THEMES.snow;
  if (/minerva|yard/.test(id) || L.ground?.a === 'cobble') return THEMES.yard;
  if (/gate|field|siege|coop/.test(id)) return THEMES.war;
  if (L.wood || L.ground?.a === 'forest') return THEMES.wood;
  if (id === 'plains') return THEMES.field;
  return THEMES.wild;
}

// Props gathered in small groups along the edges of a place. Returned before models load.
export function clutterProps(L, density) {
  const T = themeOf(L); if (!T?.props || L.course) return [];
  const r = rng(L.seed * 7 + 3), b = L.bounds, out = [], n = Math.round(7 * density);
  for (let i = 0, k = 0; i < 60 && k < n; i++) {
    const side = r.int(0, 3), u = r();
    const x = side < 2 ? (side ? b.x1 - 0.5 : b.x0 + 0.5) : b.x0 + u * (b.x1 - b.x0), z = side < 2 ? b.z0 + u * (b.z1 - b.z0) : side === 2 ? b.z0 + 0.5 : b.z1 - 0.5;
    if (!L.free(x, z, 1.5) || out.some(o => Math.hypot(o.x - x, o.z - z) < 5)) continue;
    if (L.sneak && L.sneak.routes.some(rt => rt.some(([px, pz]) => Math.hypot(px - x, pz - z) < 4))) continue;
    k++;
    for (let j = 0; j < r.int(1, 3); j++) out.push({ m: r.pick(T.props), x: x + (side < 2 ? 0 : j * 1.7), y: L.height(x, z), z: z + (side < 2 ? j * 1.7 : 0), ry: r() * 6.28, s: r.range(0.8, 1.1) });
  }
  return out;
}

const WALLS = { wallMars: 12, wallMinerva: 11, wallCeres: 10, wallJupiter: 14 };

export function dressUp(L, parent, q) {
  const T = themeOf(L), r = rng(L.seed * 13 + 1), K = L.course;
  const H = (x, z) => (L.indoor || !K ? L.floorAt(x, z) : L.height(x, z));
  const D = new Decals(H, L.indoor || L.high ? 0.02 : 0.06), dens = Math.min(1.2, q.density);
  const near = (x, z, R = 70) => (K ? Math.abs(x - K.cx(clamp(-z, 0, K.len))) < K.w + 20 : Math.hypot(x - L.cx, z - L.cz) < R);
  const dry = (x, z) => !L.water || H(x, z) > L.water.y + 0.1;
  const flat = (x, z) => Math.abs(H(x + 1, z) - H(x - 1, z)) + Math.abs(H(x, z + 1) - H(x, z - 1)) < 0.8;

  // contact shadows where things meet the ground
  if (!(K && K.axis !== 'ground') && !L.air) {
    let n = 0;
    for (const it of L.items) {
      if (it.prim || it.room || n > 260 || !near(it.x, it.z)) continue;
      const sol = SOLID[it.m]; if (!sol || Math.abs(it.y - H(it.x, it.z)) > 1) continue;
      const tree = /fir|spruce|pine|oak|olive|autumn|bare|godtree/.test(it.m);
      if (typeof sol === 'number') { const s = sol * it.s * (tree ? 3.5 : 2.8); D.ground('blob', it.x, it.z, s, s, 0, 0.55); }
      else D.ground('blob', it.x, it.z, sol[0] * it.s * 2.5 + 1, sol[1] * it.s * 2.5 + 1.2, it.ry, 0.5);
      n++;
    }
    if (L.indoor) for (const s of L.solids) if (s.hw) D.ground('blob', s.x, s.z, s.hw * 2 + 1.2, s.hd * 2 + 1.2, Math.atan2(s.s, s.c), 0.45);
    for (const it of L.items) if (it.m === 'ashRing') for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; D.ground('scorch', it.x + Math.cos(a) * 7 * it.s, it.z + Math.sin(a) * 7 * it.s, 1.8 * it.s, 2.6 * it.s, -a, 0.8); }
    for (const e of L.fx) if (e.kind === 'fire' && e.y - H(e.x, e.z) < 1.5) D.ground('scorch', e.x, e.z, 3.5 * Math.min(2, e.s), undefined, r() * 6, 0.75);
  }

  // streaks and moss on masonry
  for (const it of L.items) {
    const h = WALLS[it.m]; if (!h || !near(it.x, it.z, 90)) continue;
    const c = Math.cos(it.ry), s = Math.sin(it.ry), lean = 0.5 / (h + 6);
    for (let i = 0; i < 4; i++) {
      const lx = -7.5 + i * 5 + r.range(-1, 1), y = h - 4.5, out = (4 - (y + 6) / (h + 6)) / 2 + 0.06;
      D.wall('streak', it.x + lx * c + out * s, it.y + y, it.z - lx * s + out * c, 4, 6, it.ry, 0.6, 0x000000, lean);
      if (!L.snowy && i % 2) { const o2 = (4 - 7 / (h + 6)) / 2 + 0.06; D.wall('moss', it.x + lx * c + o2 * s, it.y + 1, it.z - lx * s + o2 * c, 4, 2.4, it.ry, 0.7, 0xffffff, lean); }
    }
  }

  if (T) {
    const b = L.bounds, area = K ? K.len * K.w * 2 : (b.x1 - b.x0) * (b.z1 - b.z0);
    const spot = (edge = 0) => {
      if (K) { const d = r.range(-15, K.len + 20), off = edge ? r.pick([-1, 1]) * (K.w + r.range(-2, 8)) : r.range(-K.w, K.w); return [K.cx(clamp(d, 0, K.len)) + off, -d]; }
      if (edge && r() < edge) { const u = r(), sd = r.int(0, 3), inset = r() ** 2 * 3; return sd < 2 ? [sd ? b.x1 - inset : b.x0 + inset, b.z0 + u * (b.z1 - b.z0)] : [b.x0 + u * (b.x1 - b.x0), sd === 2 ? b.z0 + inset : b.z1 - inset]; }
      const pad = L.indoor ? 0 : 6; return [r.range(b.x0 - pad, b.x1 + pad), r.range(b.z0 - pad, b.z1 + pad)];
    };
    const faint = T.faint ?? 1, nD = Math.round(clamp(area / 110, 5, K ? 120 : 36) * dens);
    for (let i = 0; i < nD; i++) {
      const [x, z] = spot(L.indoor ? 0.5 : 0.3); if (!dry(x, z) || !flat(x, z)) continue;
      const painted = T.paint.length && r() < 0.4, kind = r.pick(painted ? T.paint : T.dark);
      const long = kind === 'prints' || kind === 'ruts', sc = L.indoor ? 0.5 : 1;
      const w = kind === 'prints' ? 1.4 : kind === 'ruts' ? 2.8 : r.range(1.5, 4) * sc;
      D.ground(kind, x, z, w, long ? w * (kind === 'prints' ? 2.6 : 3) : w, long && K ? r.range(-0.2, 0.2) : r() * 6.28, (painted ? 0.75 : kind === 'prints' ? 0.3 : kind === 'crack' ? 0.5 : 0.3) * faint, painted ? 0xffffff : T.tint ?? 0x000000);
    }
    if (L.id === 'institute' || L.id === 'olympus') D.ground('sigil', 0, L.id === 'olympus' ? 20 : 0, 10, 10, 0, 0.8);
    if (L.id === 'staging') for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; D.ground('hazard', Math.cos(a) * 7, -16 + Math.sin(a) * 7, 5, 5, -a + Math.PI / 2, 0.8); }
    if (L.id === 'lykos') for (let i = 0; i < 3; i++) D.ground('scythe', r.range(-8, 8), r.range(-30, 10), 3, 3, r() * 6, 0.7);

    // clutter gathers in drifts
    if (T.bits.length) {
      const total = Math.round(clamp(area / (L.indoor ? 3 : 5), 20, K ? 1400 : 500) * dens * (q.detail ? 1 : 0.5));
      const lists = T.bits.map(() => []);
      for (let i = 0; i < total;) {
        const [cx, cz] = spot(L.indoor ? 0.9 : 0.55), bi = r.int(0, T.bits.length - 1), cnt = r.int(3, 9);
        for (let j = 0; j < cnt; j++, i++) {
          const x = cx + r.range(-1.5, 1.5), z = cz + r.range(-1.5, 1.5);
          if (!dry(x, z) || noise(x * 0.15, z * 0.15, 5) < 0.3) continue;
          if (!K && Object.values(L.marks).some(m => Math.abs(m.x - x) < 0.8 && Math.abs(m.z - z) < 0.8)) continue;
          lists[r() < 0.7 ? bi : r.int(0, T.bits.length - 1)].push([x, z]);
        }
      }
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
      T.bits.forEach(([kind, col, s0, s1], i) => {
        if (!lists[i].length) return;
        const im = new THREE.InstancedMesh(shapes[kind] ||= shape(kind), clutterMat(kind), lists[i].length);
        lists[i].forEach(([x, z], j) => {
          let s = r.range(s0, s1) * (L.indoor ? 0.6 : 1); if (K && Math.abs(x - K.cx(clamp(-z, 0, K.len))) < K.w && kind === 'chunk') s *= 0.5;
          M.compose(P.set(x, H(x, z), z), Q.setFromEuler(E.set(r.range(-0.1, 0.1), r() * 6.28, r.range(-0.1, 0.1))), S.setScalar(s));
          im.setMatrixAt(j, M); im.setColorAt(j, C.set(col).multiplyScalar(r.range(0.7, 1.3)));
        });
        im.receiveShadow = true; im.castShadow = false; im.computeBoundingSphere(); parent.add(im);
      });
    }
  }
  D.build(parent, L.indoor);
}

// Trim for plain boxes: cornices, plinths, ribs and pipes that give them an outline.
export function trim(it, L) {
  const out = [], add = (m, x, y, z, w, h, d, tint = it.tint, tile = it.tile) => out.push({ prim: 1, m, x, y, z, w, h, d, ry: it.ry, tint, tile });
  const top = it.y + it.h / 2, bot = it.y - it.h / 2, long = Math.max(it.w, it.d), alongX = it.w >= it.d;
  if (/glow|lava|grid|carpet|snow/.test(it.m) || it.h < 0.5 || long < 3) return out;
  const c = Math.cos(it.ry), s = Math.sin(it.ry);
  const at = (u, v) => { const lx = alongX ? u : v, lz = alongX ? v : u; return [it.x + lx * c + lz * s, it.z - lx * s + lz * c]; };
  const piece = (m, u, y, v, len, h, th, tint, tile) => { const [x, z] = at(u, v); add(m, x, y, z, alongX ? len : th, h, alongX ? th : len, tint, tile); };
  const th = Math.min(it.w, it.d);
  if (it.m === 'concrete' && it.h > 6) {
    // an industrial hall: steel ribs, a skirting and runs of pipe on the inner face
    const inward = alongX ? -Math.sign(it.z) : -Math.sign(it.x), f = inward * (th / 2);
    for (let u = -long / 2 + 3; u < long / 2; u += 6) piece('metal', u, bot + it.h / 2, f + inward * 0.25, 0.6, it.h, 0.6, 0x8a8a90, 2);
    piece('iron', 0, bot + 0.5, f + inward * 0.1, long, 1, 0.3, 0x808080, 2.5);
    for (const [y, k] of [[7.5, 0.35], [8.3, 0.2], [11, 0.5]]) piece(k > 0.4 ? 'rust' : 'iron', 0, y, f + inward * 0.7, long, k, k, 0xa0a0a0, 2);
    for (let u = -long / 2 + 6; u < long / 2 - 3; u += 12) piece('glow', u, 10, f + inward * 0.08, 2.4, 0.15, 0.1, 0xc0d0e8);
  } else if (it.m === 'metal' && it.h <= 1.5) {
    for (let u = -long / 2 + 3; u < long / 2; u += 6) piece('iron', u, bot - 0.4, 0, 0.5, 0.8, th, 0x808080, 2.5);
  } else if (it.m === 'marble' && it.h > 1) {
    add('marble', it.x, top - 0.2, it.z, it.w + 0.5, 0.3, it.d + 0.5);
    add('steel', it.x, top - 0.6, it.z, it.w + 0.3, 0.12, it.d + 0.3, 0xd4a64a);
  } else if (/castle|rubble/.test(it.m) && it.h > 6 && th > 2) {
    add(it.m, it.x, top - 0.5, it.z, it.w + 0.6, 0.6, it.d + 0.6);
    for (const sd of [-1, 1]) {
      for (let u = -long / 2 + 1; u < long / 2; u += 1.6) piece(it.m, u, top - 1.2, sd * (th / 2 + 0.12), 0.5, 0.8, 0.4);
      if (L.course?.axis !== 'up') for (let u = -long / 2 + 5; u < long / 2; u += 10) piece(it.m, u, bot + it.h * 0.4, sd * (th / 2 + 0.5), 2, it.h * 0.8, 1.2);
    }
  } else if (/castle|rubble/.test(it.m) && long > 10) {
    add(it.m, it.x, top, it.z, it.w + 0.15, 0.15, it.d + 0.15);
    for (let u = -long / 2 + 4; u < long / 2; u += 8) piece(it.m, u, bot + it.h / 2, 0, 0.5, it.h + 0.3, th + 0.3);
  }
  return out;
}
