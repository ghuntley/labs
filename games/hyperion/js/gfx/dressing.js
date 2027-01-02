// Builds what clutter.js lays out: decals that follow the ground, small props, and contact shadows.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch, material, measured, settings, loadLayers } from './materials.js';
import { attach } from './kit.js';
import { chamferBox, measure } from '../relief.js';
import { DECALS } from '../clutter.js';
import { Contacts } from './contact.js';
import { rng } from '../util.js';

// ------------------------------------------------------------------ decals
// Marks that only darken what lies beneath them, and how dark they go.
const SHADE = { stain: 0.5, crack: 0.2, scorch: 0.28, drip: 0.4, prints: 0.5, grime: 0.4, scuff: 0.5, wallcrack: 0.12 };
const ROUGH = { puddle: 0.03, oil: 0.1, papers: 0.85, hazard: 0.7, leaves: 0.8 };

function decalGeometry(list, ground, land) {
  const P = [], N = [], T = [], C = [], I = [];
  for (const d of list) {
    const id = DECALS.indexOf(d.k), u0 = (id % 4) / 4, v0 = 1 - ((id >> 2) + 1) / 4, base = P.length / 3;
    const seg = land && !d.wall ? 5 : 1, c = Math.cos(d.ry), s = Math.sin(d.ry);
    const k0 = SHADE[d.k] ?? ROUGH[d.k] ?? 0.95, k1 = d.k === 'puddle' ? 1 : d.k === 'oil' ? 0.5 : 0;
    let nx = 0, ny = 1, nz = 0;
    if (d.wall) [nx, ny, nz] = [d.wall[0], 0, d.wall[1]];
    else if (land) { const e = d.w / 3; nx = ground(d.x - e, d.z) - ground(d.x + e, d.z); nz = ground(d.x, d.z - e) - ground(d.x, d.z + e); ny = 2 * e; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; }
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const a = i / seg, b = j / seg, lx = (a - 0.5) * d.w, ly = (b - 0.5) * d.h;
      if (d.wall) P.push(d.x + nz * lx + nx * 0.012, d.y + ly, d.z - nx * lx + nz * 0.012);
      else { const lz = -ly, x = d.x + lx * c + lz * s, z = d.z - lx * s + lz * c; P.push(x, ground(x, z) + (land ? 0.035 : 0.012), z); }
      N.push(nx, ny, nz); T.push(u0 + (0.01 + a * 0.98) / 4, v0 + (0.01 + b * 0.98) / 4); C.push(k0, k1, 1, d.a);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const k = base + j * (seg + 1) + i; I.push(k, k + 1, k + seg + 2, k, k + seg + 2, k + seg + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  return g;
}
const OVER = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };

async function decalMeshes(list, ground, land) {
  const [map] = await Promise.all([tex('tex/decals.webp', { repeat: false }), settings.maps ? loadLayers() : null]);
  const out = [], dark = list.filter(d => d.k in SHADE), lit = list.filter(d => !(d.k in SHADE));
  const add = (l, mat, order) => { const m = new THREE.Mesh(decalGeometry(l, ground, land), mat); m.renderOrder = order; m.userData.own = m.userData.ownMat = true; out.push(m); return m; };
  if (dark.length) add(dark, new THREE.ShaderMaterial({
    ...OVER, vertexColors: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { map: { value: map } },
    vertexShader: 'varying vec2 vUv; varying vec2 vK; varying float vD; void main(){ vUv=uv; vK=color.ra; vec4 mv=modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec2 vK; varying float vD;
      void main(){ vec4 t=texture2D(map,vUv); float a=clamp(t.a*1.5,0.,1.)*vK.y*(1.-smoothstep(45.,70.,vD));
        vec3 hue=t.rgb/max(max(t.r,max(t.g,t.b)),1e-3);
        gl_FragColor=vec4(mix(vec3(1.),mix(vec3(1.),hue,.5)*vK.x,a),1.); }`,
  }), 1);
  if (lit.length) {
    // vertex colour carries roughness, wetness and opacity
    const mat = patch(new THREE.MeshStandardMaterial({ ...OVER, map, vertexColors: true, roughness: 1 }), 'decal' + (settings.maps ? 'r' : ''), {
      bare: true, raw: true,
      fhead: settings.maps ? '\nuniform sampler2D uGrain;' : '',
      map: `vec4 dc = texture2D(map, vMapUv); float dRough = vColor.r, dWet = vColor.g;
        diffuseColor = vec4(dc.rgb * (dWet > .1 ? 1. : .7), saturate(dc.a * (dWet > .1 ? 1.8 : 1.2)) * vAO);
        diffuseColor.a *= 1. - smoothstep(45., 70., length(vViewPosition));
        if (diffuseColor.a < .01) discard;`,
      rough: 'roughnessFactor = dRough;',
      normal: settings.maps ? 'if (dWet < .1) { vec2 q = (texture2D(uGrain, vW.xz * .7 + vW.y * .7).xy * 2. - 1.) * .25; normal = normalize(normal + (viewMatrix * vec4(q.x, 0., q.y, 0.)).xyz); }' : '',
      light: 'if (dWet < .1) reflectedLight.indirectSpecular *= .4; else reflectedLight.indirectSpecular *= 1.6;',
      // standing water shows more of what it reflects than of itself
      out: 'if (dWet > .1) { float fr = .04 + .96 * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 5.); diffuseColor.a *= mix(.6, 1., fr); }',
    });
    add(lit, mat, 2).receiveShadow = true;
  }
  return out;
}

// ------------------------------------------------------------------ props
// Each prop is a few parts: [material, geometry, colour].
const lathe = (pts, n = 10) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), n);
const tube = (r0, r1, h, n = 8, y = 0) => new THREE.CylinderGeometry(r1, r0, h, n).translate(0, y + h / 2, 0);
function block(w, h, d, x = 0, y = 0, z = 0, bev = 0.01) {
  const b = chamferBox(w, h, d, bev, 1), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(b.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
  g.setIndex(new THREE.BufferAttribute(b.idx, 1)); attach(g, b);
  return g.translate(x, y + h / 2, z);
}
function lump(seed, sx, sy, sz, detail = 1, rough = 0.25, facets = false) {
  const g = new THREE.IcosahedronGeometry(1, detail), r = rng(seed), p = g.attributes.position, off = [r() * 9, r() * 9, r() * 9];
  // weld so it shades smoothly
  const map = new Map(), pos = [], idx = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    if (!map.has(key)) {
      const k = 1 + rough * (Math.sin(x * 3.1 + off[0]) * Math.sin(y * 2.7 + off[1]) + Math.sin(z * 4.3 + off[2] + x * 2)) * 0.7;
      map.set(key, pos.length / 3); pos.push(x * k * sx, Math.max(-0.3, y * k) * sy + sy * 0.25, z * k * sz);
    }
    idx.push(map.get(key));
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); o.computeVertexNormals();
  const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] * 1.5 + pos[i + 1] + seed, pos[i + 2] * 1.5 - pos[i + 1] * 0.7);
  o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (!facets) return o;
  const f = o.toNonIndexed(); f.computeVertexNormals(); f.setIndex([...Array(f.attributes.position.count).keys()]);
  return f;
}
function tuft(seed) {
  const r = rng(seed), pos = [], nrm = [], idx = [];
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.283, d = r() * 0.08, h = r.range(0.2, 0.4), lean = r.range(0.08, 0.22), w = 0.018, c = Math.cos(a), s = Math.sin(a), k = pos.length / 3;
    for (const [t, ww] of [[0, w], [0.55, w * 0.7], [1, 0.001]]) for (const e of [-1, 1]) {
      const o = d + lean * t * t; pos.push(c * o - s * ww * e, h * t, s * o + c * ww * e); nrm.push(c * 0.4, 1, s * 0.4);
    }
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4, k + 3, k + 5, k + 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx);
  return g;
}
const lying = (g, y) => g.rotateZ(Math.PI / 2).translate(0, y, 0);
const W = [1, 1, 1];

const BUILD = {
  pebble: () => [['rock', lump(1, 0.08, 0.06, 0.065, 0, 0.35, true), W]],
  stone: () => [['rock', lump(2, 0.2, 0.14, 0.16, 1, 0.35, true), W]],
  chunk: () => [['rock', lump(3, 0.16, 0.12, 0.12, 0, 0.5, true), W]],
  slab: () => [['rock', block(0.4, 0.08, 0.28, 0, 0, 0, 0.015).rotateX(0.12).rotateZ(0.08), W]],
  twig: () => [['plain', lying(tube(0.016, 0.008, 0.45, 5, -0.22), 0.012), [0.07, 0.05, 0.035]], ['plain', lying(tube(0.009, 0.005, 0.18, 4), 0.012).rotateY(0.7), [0.07, 0.05, 0.035]]],
  tuft: () => [['blade', tuft(4), [0.16, 0.2, 0.06]]],
  plank: () => [['planks', block(0.9, 0.035, 0.14, 0, 0, 0, 0.006), [0.9, 0.85, 0.8]]],
  scrap: () => [['rust', block(0.3, 0.015, 0.2, 0, 0.02, 0, 0.004).rotateX(0.2), W], ['steel', block(0.12, 0.03, 0.08, 0.18, 0, 0.1, 0.006), [0.18, 0.18, 0.19]]],
  pipe: () => [['steel', lying(tube(0.06, 0.06, 0.9, 10, -0.45), 0.06), [0.16, 0.15, 0.14]], ['rust', lying(tube(0.075, 0.075, 0.06, 10, 0.3), 0.06), W]],
  cable: () => [['plain', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.8, 0, 0], [-0.4, 0, 0.25], [0, 0, -0.1], [0.4, 0, 0.2], [0.8, 0, 0]].map(([x, , z]) => new THREE.Vector3(x, 0.022, z))), 16, 0.022, 5), [0.03, 0.03, 0.03]]],
  coil: () => [0, 1, 2].map(i => ['cloth', new THREE.TorusGeometry(0.22 - i * 0.012, 0.025, 5, 16).rotateX(Math.PI / 2).translate(0, 0.025 + i * 0.04, 0), [0.36, 0.29, 0.19]]),
  books: () => [[0.24, 0.06, 0.17, [0.25, 0.05, 0.04]], [0.22, 0.05, 0.16, [0.06, 0.12, 0.08]], [0.2, 0.07, 0.15, [0.08, 0.08, 0.18]], [0.18, 0.04, 0.13, [0.3, 0.22, 0.1]]]
    .reduce((a, [w, h, d, c], i) => { a.p.push(['plain', block(w, h, d, 0, a.y, 0, 0.006).rotateY(i * 0.25), c]); a.y += h; return a; }, { p: [], y: 0 }).p,
  paper: () => [['plain', block(0.21, 0.006, 0.29, 0, 0.004, 0, 0), [0.36, 0.34, 0.3]]],
  cup: () => [['plain', lathe([[0, 0], [0.035, 0], [0.045, 0.11], [0.04, 0.11], [0.032, 0.02], [0, 0.02]]), [0.5, 0.45, 0.38]]],
  bottle: () => [['gloss', lathe([[0, 0], [0.04, 0], [0.042, 0.18], [0.015, 0.24], [0.015, 0.3], [0, 0.3]], 8), [0.03, 0.1, 0.04]]],
  candle: () => [['plain', tube(0.03, 0.028, 0.2, 8), [0.55, 0.48, 0.36]], ['glow', lathe([[0, 0.2], [0.012, 0.22], [0, 0.26]], 6), [1, 0.5, 0.15]]],
  box: () => [['planks', block(0.45, 0.35, 0.35, 0, 0, 0, 0.012), [1.1, 1, 0.9]], ['wood', block(0.47, 0.05, 0.37, 0, 0.3, 0, 0.008), [1.5, 1.5, 1.5]]],
  canister: () => [['gloss', lathe([[0, 0], [0.11, 0], [0.12, 0.02], [0.12, 0.32], [0.08, 0.38], [0.03, 0.38], [0.03, 0.42], [0, 0.42]]), [0.2, 0.13, 0.05]], ['steel', tube(0.125, 0.125, 0.04, 10, 0.15), [0.3, 0.3, 0.3]]],
  sack: () => [['cloth', lathe([[0, 0], [0.16, 0], [0.22, 0.06], [0.23, 0.16], [0.18, 0.28], [0.07, 0.36], [0.05, 0.39], [0.09, 0.46], [0, 0.44]], 10).scale(1, 0.85, 0.8), [0.32, 0.26, 0.17]]],
  pot: () => [['plain', lathe([[0, 0], [0.1, 0], [0.17, 0.15], [0.16, 0.28], [0.08, 0.38], [0.1, 0.45], [0.08, 0.45], [0.06, 0.38], [0, 0.36]], 12), [0.36, 0.16, 0.08]]],
  bucket: () => [['planks', lathe([[0, 0], [0.12, 0], [0.16, 0.32], [0.145, 0.32], [0.11, 0.03], [0, 0.03]], 12), [1.4, 1.3, 1.2]], ['steel', tube(0.152, 0.156, 0.03, 12, 0.22), [0.2, 0.2, 0.2]]],
  urn: () => [['marble', lathe([[0, 0], [0.16, 0], [0.16, 0.05], [0.08, 0.12], [0.1, 0.2], [0.24, 0.42], [0.22, 0.58], [0.12, 0.7], [0.16, 0.8], [0.13, 0.8], [0, 0.68]], 14), W]],
  drum: () => [['rust', lathe([[0, 0], [0.28, 0], [0.29, 0.02], [0.29, 0.28], [0.305, 0.3], [0.29, 0.32], [0.29, 0.58], [0.305, 0.6], [0.29, 0.62], [0.29, 0.9], [0.27, 0.9], [0.27, 0.88], [0, 0.88]], 14), [1.3, 1.3, 1.3]]],
  vent: () => [['steel', block(0.7, 0.03, 0.5, 0, 0, 0, 0.008), [0.18, 0.18, 0.19]], ...[0, 1, 2, 3, 4].map(i => ['plain', block(0.6, 0.01, 0.04, 0, 0.028, -0.16 + i * 0.08, 0), [0.01, 0.01, 0.01]])],
  planter: () => [['plain', lathe([[0, 0], [0.16, 0], [0.24, 0.42], [0.26, 0.42], [0.26, 0.47], [0.22, 0.47], [0, 0.42]], 12), [0.3, 0.2, 0.14]],
    ['blade', tuft(6).scale(1.6, 1.5, 1.6).translate(0, 0.42, 0), [0.07, 0.16, 0.05]], ['blade', tuft(7).scale(1.2, 1.9, 1.2).translate(0, 0.42, 0), [0.1, 0.2, 0.06]]],
};

const shapes = new Map();
function partsOf(k) {
  if (!shapes.has(k)) shapes.set(k, BUILD[k]().map(([m, g, c]) => {
    const pos = g.attributes.position.array, nrm = g.attributes.normal.array, uv = g.attributes.uv.array, idx = g.index.array;
    const meas = g.attributes.aEdge ? { edge: g.attributes.aEdge.array, surf: g.attributes.aSurf.array } : measure(pos, nrm, uv, idx);
    return { m, pos, nrm, uv, idx, c, ...meas };
  }));
  return shapes.get(k);
}
let blade = null;
const bladeMat = () => (blade ||= patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), 'blade', {
  vbegin: 'transformed.x += sin(uTime * 2.1 + position.x * .7 + position.z * .5) * .03 * uWind * smoothstep(.6, 1., color.a);',
  normal: 'normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz + normalize(vNormal) * .5);',
  light: 'reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * .12 * pow(saturate(dot(normalize(vViewPosition), -uSunV)), 3.);',
}));

const EARTHY = new Set(['pebble', 'stone', 'chunk', 'slab']), TALL = new Set(['drum', 'urn', 'planter', 'box', 'pot', 'sack', 'bucket', 'canister']);
async function propMeshes(list, earth, shadows) {
  const cells = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), N3 = new THREE.Matrix3();
  for (const p of list) {
    const parts = partsOf(p.k);
    E.set(0, p.ry, p.lie ? Math.PI / 2 : 0, 'YXZ');
    const sink = EARTHY.has(p.k) ? -0.02 * p.s : 0;
    M.compose(V.set(p.x, p.y + sink + (p.lie ? (p.k === 'bottle' ? 0.04 : 0.12) * p.s : 0), p.z), Q.setFromEuler(E), S.setScalar(p.s)); N3.getNormalMatrix(M);
    const e = M.elements, f = N3.elements, vary = 0.75 + p.v * 0.5, tall = TALL.has(p.k) || (EARTHY.has(p.k) && p.s > 1.5);
    for (const q of parts) {
      const key = `${q.m}|${tall ? 1 : 0}|${Math.floor(p.x / 60)},${Math.floor(p.z / 60)}`;
      let c = cells.get(key); if (!c) cells.set(key, (c = { m: q.m, tall, P: [], N: [], T: [], C: [], E: [], S: [], I: [] }));
      const o = c.P.length / 3, n = q.pos.length / 3, tint = EARTHY.has(p.k) && earth ? earth : null;
      for (let i = 0; i < n; i++) {
        const x = q.pos[i * 3], y = q.pos[i * 3 + 1], z = q.pos[i * 3 + 2];
        c.P.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
        const a = q.nrm[i * 3], b = q.nrm[i * 3 + 1], d = q.nrm[i * 3 + 2];
        c.N.push(f[0] * a + f[3] * b + f[6] * d, f[1] * a + f[4] * b + f[7] * d, f[2] * a + f[5] * b + f[8] * d);
        c.T.push(q.uv[i * 2], q.uv[i * 2 + 1]);
        const k = q.m === 'glow' ? 1 : vary;
        c.C.push(q.c[0] * k * (tint ? tint.r : 1), q.c[1] * k * (tint ? tint.g : 1), q.c[2] * k * (tint ? tint.b : 1), 0.7 + 0.3 * Math.min(1, Math.max(0, y) / 0.12));
        for (let j = 0; j < 4; j++) c.E.push(q.edge[i * 4 + j] * p.s);
        c.S.push(q.surf[i * 4] / p.s, q.surf[i * 4 + 1] / p.s, q.surf[i * 4 + 2] * p.s, q.surf[i * 4 + 3] * p.s);
      }
      for (let i = 0; i < q.idx.length; i++) c.I.push(q.idx[i] + o);
    }
  }
  return Promise.all([...cells.values()].map(async c => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(c.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(c.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(c.T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c.C, 4)); g.setIndex(c.I);
    if (measured(c.m)) attach(g, { edge: new Float32Array(c.E), surf: new Float32Array(c.S) });
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, c.m === 'blade' ? bladeMat() : await material(c.m));
    mesh.castShadow = shadows && c.tall && c.m !== 'glow' && c.m !== 'blade'; mesh.receiveShadow = c.m !== 'glow';
    mesh.matrixAutoUpdate = false; mesh.userData.own = true; mesh.userData.cull = 70;
    return mesh;
  }));
}

// D: output of dress(). ground(x, z) is the drawn surface.
export async function buildDressing(D, ground, { earth, shadows, strength = 0.45 } = {}) {
  const out = [];
  const land = D.floor?.land;
  const jobs = [];
  if (D.decals.length) jobs.push(decalMeshes(D.decals, ground, land).then(m => out.push(...m)));
  if (D.props.length) jobs.push(propMeshes(D.props, earth, shadows).then(m => out.push(...m)));
  if (D.shade.length) {
    const c = new Contacts(D.shade.length, false);
    for (const s of D.shade) {
      const y = ground(s.x, s.z); let tx = 0, tz = 0;
      if (land) { tx = Math.max(-0.5, Math.min(0.5, (ground(s.x + 1, s.z) - ground(s.x - 1, s.z)) / 2)); tz = Math.max(-0.5, Math.min(0.5, (ground(s.x, s.z + 1) - ground(s.x, s.z - 1)) / 2)); }
      c.add(s.x, y + 0.04, s.z, s.rx, s.rz, s.ry, 1, s.box, tx, tz);
    }
    c.end(); c.strength = strength; c.mesh.userData.own = c.mesh.userData.ownMat = true; out.push(c.mesh);
  }
  await Promise.all(jobs);
  return out;
}
