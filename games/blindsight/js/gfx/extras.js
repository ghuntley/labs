// The singular pieces of each place: the drum and dome of Theseus, the gut of Rorschach, its crown, the herd, Firefall.
import * as THREE from './three.js';
import { instance } from './kit.js';
import { U, noiseTexture, hasRelief, wantsShape } from './materials.js';
import { NO_EDGE } from './shape.js';
import { paint, flipInside, primGeometry, glowMat, cu, VERT } from './scenery.js';
import { DRUM, drumSection } from '../places.js';
import { skin } from '../gut.js';
import { rng, damp, clamp, smooth } from '../util.js';
import { hub, reg } from './core/hub.js';

const crownModel = q => (q.relief >= 2 ? 'rorschach' : 'rorschachfar');
// What each piece needs loaded first.
export const NEEDS = {
  dome: () => ({ mat: ['hull', 'metal'] }),
  drum: () => ({ mat: ['deck', 'hull', 'greeble', 'metal', 'glow'] }),
  gut: e => ({ mat: [e.mat] }),
  body: e => ({ model: [e.m] }),
  herd: () => ({ model: ['skimmer'] }),
  crown: (e, q) => ({ model: [crownModel(q)] }),
  blister: () => ({ mat: ['padding', 'metal'] }),
  capsule: () => ({ mat: ['padding', 'hull', 'metal', 'glow', 'screen'] }),
  planet: e => ({ tex: [`tex/${e.tex}.webp`, ...(e.clouds ? ['tex/earthclouds.webp'] : [])] }),
};

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;

// A grid of quads from a function (i, j) -> [x, y, z, u, v].
function sheet(ni, nj, f, flip = false) {
  const P = [], T = [], I = [];
  for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) { const [x, y, z, u, v] = f(i / ni, j / nj, i, j); P.push(x, y, z); T.push(u, v); }
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) { const a = j * (ni + 1) + i, b = a + 1, c = a + ni + 1, d = c + 1; if (flip) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals();
  return g;
}
// Turn a sheet so that its faces look toward (or away from) a point.
function facing(g, c, inward = true) {
  const p = g.attributes.position, n = g.attributes.normal; let s = 0;
  for (let i = 0; i < p.count; i += 7) s += (c.x - p.getX(i)) * n.getX(i) + (c.y - p.getY(i)) * n.getY(i) + (c.z - p.getZ(i)) * n.getZ(i);
  if ((s < 0) === inward) flipInside(g);
  return g;
}
function merge(list) {
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const out = new THREE.BufferGeometry(), I = new Uint32Array(ni);
  for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 4]]) {
    const a = new Float32Array(nv * w); let o = 0; for (const g of list) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
    out.setAttribute(k, new THREE.BufferAttribute(a, w));
  }
  let ov = 0, oi = 0; for (const g of list) { const ix = g.index.array; for (let i = 0; i < ix.length; i++) I[oi + i] = ix[i] + ov; oi += ix.length; ov += g.attributes.position.count; g.dispose(); }
  out.setIndex(new THREE.BufferAttribute(I, 1)); return out;
}
const box = (m, x, y, z, w, h, d, tint, rz = 0, rx = 0, ry = 0) => { const g = primGeometry({ prim: 'box', m, x, y, z, w, h, d, tint, tile: 2 }); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z)); return g; };
const halo = (c, a) => glowMat('void main(){ float f=max(dot(normalize(vN),normalize(vV)),0.); gl_FragColor=vec4(uC*pow(f,3.)*uA,1.); }', cu(c, a), { side: THREE.FrontSide });
const shellGlow = (c, a) => glowMat('void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float n=texture2D(tNoise,vUv*vec2(4.,2.)+vec2(uTime*.03,0.)).r; gl_FragColor=vec4(uC*pow(f,2.5)*(.5+n)*uA,1.); }', cu(c, a), { side: THREE.FrontSide });

// Many small lights, each a soft point.
function points(P, color, size, a = 1) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...cu(color, a), uTime: U.uTime, uS: { value: size } },
    vertexShader: 'uniform float uTime,uS; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float s=fract(sin(dot(position,vec3(12.9,78.2,37.7)))*43758.5); vA=.55+.45*sin(uTime*(1.+s*3.)+s*40.); gl_PointSize=clamp(uS*(.5+s)/max(-mv.z,1.),1.5,40.); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uC; uniform float uA; varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uC*uA*vA*pow(max(1.-d,0.),2.),1.); }' }));
  m.userData.own = m.userData.ownMat = true; m.frustumCulled = false; return m;
}
// A soft disc that always faces the eye.
function sprite(color, size, frag, a = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...cu(color, a), uTime: U.uTime, tNoise: { value: noiseTexture() }, uS: { value: size } },
    vertexShader: 'uniform float uS; varying vec2 vP; void main(){ vP=position.xy; vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.); mv.xy+=position.xy*uS; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uC; uniform float uA,uTime; uniform sampler2D tNoise; varying vec2 vP;\n' + frag }));
  m.userData.own = m.userData.ownMat = true; m.frustumCulled = false; m.renderOrder = 6; return m;
}
const SOFT = 'void main(){ float r=length(vP); gl_FragColor=vec4(uC*pow(max(1.-r,0.),2.5)*uA,1.); }';

const B = {
  // The observation dome: a cage of ribs under petals of shielding that fold away.
  dome(S, e, { own, solid, root }) {
    const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); root.add(g);
    const N = 12, R = e.r, ribs = [], gap = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.45;
    for (let i = 0; i < N; i++) {
      const a = (i + 0.5) / N * Math.PI * 2, pts = [];
      for (let k = gap(a) ? 5 : 0; k <= 12; k++) { const t = k / 12 * 1.45; pts.push(V3(Math.sin(a) * Math.cos(t) * R, Math.sin(t) * R, Math.cos(a) * Math.cos(t) * R)); }
      ribs.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.035, 6), 0x50565e));
    }
    for (const t of [0.62, 1.1]) ribs.push(paint(new THREE.TorusGeometry(Math.cos(t) * R, 0.03, 6, 64).rotateX(Math.PI / 2).translate(0, Math.sin(t) * R, 0), 0x50565e));
    ribs.push(paint(new THREE.TorusGeometry(R, 0.12, 8, 64, Math.PI * 2 - 0.9).rotateZ(-Math.PI / 2 + 0.45).rotateX(-Math.PI / 2).translate(0, 0.05, 0), 0x40444a));
    ribs.push(paint(new THREE.CylinderGeometry(0.6, 0.7, 0.2, 16).translate(0, R - 0.05, 0), 0x40444a));
    solid('metal', merge(ribs), g);
    const petals = [];
    for (let i = 0; i < N; i++) {
      const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2, mid = (a0 + a1) / 2, lo = gap(mid) ? 0.7 : 0;
      const geo = facing(sheet(4, 10, (u, v) => { const a = a0 + (a1 - a0) * u, t = lo + v * (1.57 - lo), r = R + 0.12; return [Math.sin(a) * Math.cos(t) * r, Math.sin(t) * r, Math.cos(a) * Math.cos(t) * r, u * 1, v * 2.5]; }), V3());
      const pivot = new THREE.Group(); g.add(pivot);
      const m = solid('hull', paint(geo, 0x6a7078), pivot);
      petals.push({ pivot, ax: V3(Math.cos(mid), 0, -Math.sin(mid)), m });
    }
    const glass = own(new THREE.SphereGeometry(R + 0.02, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), glowMat('void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float n=texture2D(tNoise,vUv*vec2(8.,3.)).r; gl_FragColor=vec4(uC*(pow(f,3.)*.5+.01*n)*uA,1.); }', cu(0x6080c0, 0.5), { side: THREE.BackSide }), g);
    glass.renderOrder = 5;
    const H = S.hooks.dome = { k: 0, want: 0 };
    const set = () => { for (const p of petals) { p.pivot.quaternion.setFromAxisAngle(p.ax, smooth(H.k) * 1.7); p.pivot.visible = H.k < 0.99; } };
    S.tick.push(dt => { H.k = dt ? clamp(H.k + Math.sign(H.want - H.k) * Math.min(Math.abs(H.want - H.k), dt / 2.6), 0, 1) : H.want; set(); });
  },

  // The spinning habitat.
  drum(S, e, { solid, root }) {
    const sec = drumSection(96), len = e.z1 - e.z0, tint = e.tint || [1, 1, 1];
    const arc = [0]; for (let i = 1; i <= 96; i++) arc.push(arc[i - 1] + Math.hypot(sec[i][0] - sec[i - 1][0], sec[i][1] - sec[i - 1][1]));
    const nrm = i => { const a = sec[(i + 95) % 96], b = sec[(i + 1) % 96], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty); return [-ty / l, tx / l]; };
    const col = (r, g, b) => [r * tint[0], g * tint[1], b * tint[2]];
    // a strip of the hull between two points of the section
    const strip = (i0, i1, z0, z1, tile, inset = 0) => {
      const n = i1 - i0, nz = Math.max(1, Math.round((z1 - z0) / 2));
      return facing(sheet(n, nz, (u, v, i) => { const k = (i0 + i + 96) % 96, [x, y] = sec[k], [nx, ny] = nrm(k), s = i0 + i < 0 ? arc[k] - arc[96] : arc[k], z = z0 + (z1 - z0) * v; return [x + nx * inset, y + ny * inset, z, z / tile, s / tile]; }), V3(0, DRUM.cy, (z0 + z1) / 2));
    };
    solid('deck', paint(strip(-8, 8, e.z0, e.z1, 2), col(0.42, 0.44, 0.48)), root);
    const hull = [], gree = [], metal = [], glow = [];
    for (let b = 0; b < 7; b++) {
      const z0 = e.z0 + b * 4, z1 = z0 + 4;
      for (let s = 0; s < 8; s++) {
        const i0 = 8 + s * 10, i1 = i0 + 10, odd = (b * 3 + s * 5) % 7;
        if (odd === 0) gree.push(paint(strip(i0, i1, z0, z1, 4), col(0.8, 0.8, 0.85)));
        else hull.push(paint(strip(i0, i1, z0, z1, 4), col(0.36 + odd * 0.02, 0.38 + odd * 0.02, 0.42 + odd * 0.02)));
      }
    }
    // hoops
    for (let b = 0; b <= 7; b++) {
      const z = clamp(e.z0 + b * 4, e.z0 + 0.2, e.z1 - 0.2);
      metal.push(paint(strip(7, 89, z - 0.18, z + 0.18, 2, 0.22), col(0.2, 0.21, 0.24)));
      for (const s of [-1, 1]) metal.push(paint(facing(sheet(82, 1, (u, v, i) => { const k = 7 + i, [x, y] = sec[k], [nx, ny] = nrm(k); return [x + nx * 0.22 * v, y + ny * 0.22 * v, z + s * 0.18, arc[k] / 2, v * 0.1]; }), V3(0, DRUM.cy, z + s * 10)), col(0.16, 0.17, 0.2)));
      if (b % 2) glow.push(paint(strip(12, 84, z - 0.04, z + 0.04, 2, 0.23), S.look === 'alarm' ? 0x701008 : S.look === 'night' ? 0x0c1428 : 0x2c3c50));
    }
    // stringers along the length
    for (const k of [8, 28, 48, 68, 88]) { const [x, y] = sec[k], [nx, ny] = nrm(k); metal.push(box('metal', x + nx * 0.08, y + ny * 0.08, (e.z0 + e.z1) / 2, 0.3, 0.16, len, col(0.22, 0.23, 0.26), Math.atan2(ny, nx) - Math.PI / 2)); }
    for (const k of [18, 78]) { const [x, y] = sec[k], [nx, ny] = nrm(k); glow.push(box('glow', x + nx * 0.03, y + ny * 0.03, 0, 0.08, 0.04, len - 1, S.look === 'alarm' ? 0x601008 : 0x24344a, Math.atan2(ny, nx) - Math.PI / 2)); }
    // end walls with a doorway
    for (const [z, s] of [[e.z0, 1], [e.z1, -1]]) {
      const sh = new THREE.Shape(sec.slice(0, 96).map(([x, y]) => new THREE.Vector2(x, y - 0.02)));
      const hole = new THREE.Path(); hole.moveTo(-1.3, 0); hole.lineTo(-1.3, 2.7); hole.lineTo(1.3, 2.7); hole.lineTo(1.3, 0); hole.lineTo(-1.3, 0); sh.holes.push(hole);
      const g = new THREE.ShapeGeometry(sh), p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 4, p.getY(i) / 4);
      if (s < 0) flipInside(g);
      g.translate(0, 0, z); hull.push(paint(g, col(0.3, 0.32, 0.36)));
      for (const r of [2.2, 4.6, 6.8]) metal.push(paint(new THREE.TorusGeometry(r, 0.12, 6, 64, r > 5 ? Math.PI * 1.5 : Math.PI * 2).rotateZ(r > 5 ? -Math.PI * 0.25 : 0).translate(0, DRUM.cy, z + s * 0.05), col(0.2, 0.21, 0.24)));
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.26; if (Math.sin(a) < -0.9) continue; metal.push(box('metal', Math.cos(a) * 4.6, DRUM.cy + Math.sin(a) * 4.6, z + s * 0.06, 5.6, 0.18, 0.14, col(0.2, 0.21, 0.24), a)); }
      metal.push(box('metal', 0, 3.1, z + s * 0.1, 3.8, 0.3, 0.3, col(0.2, 0.21, 0.24)));
      for (const q of [-1, 1]) metal.push(box('metal', q * 1.8, 1.5, z + s * 0.1, 0.25, 3.1, 0.3, col(0.2, 0.21, 0.24)));
      glow.push(paint(new THREE.TorusGeometry(1.6, 0.05, 4, 48).translate(0, DRUM.cy, z + s * 0.1), S.look === 'alarm' ? 0x801008 : 0x304860));
    }
    solid('hull', merge(hull), root); solid('greeble', merge(gree), root); solid('metal', merge(metal), root); solid('glow', merge(glow), root);
  },

  // The passages of Rorschach.
  gut(S, e, { MT, root }) {
    const G = S.L.net, q = S.R.q, cell = q.relief >= 2 ? 0.5 : 0.7, tile = 3.2, K = skin(G, cell, tile);
    const g = new THREE.BufferGeometry(), n = K.pos.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(K.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(K.nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(K.uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(K.col, 4)); g.setIndex(new THREE.BufferAttribute(K.idx, 1));
    if (wantsShape(e.mat)) {
      // each vertex knows the axis its mapping was laid along
      const T = new Float32Array(n * 4), Bt = new Float32Array(n * 4), C = new Float32Array(n * 4), E = new Float32Array(n * 4).fill(NO_EDGE), deep = hasRelief(e.mat) ? 0.16 : 0;
      for (let i = 0; i < n; i++) {
        const x = K.pos[i * 3], y = K.pos[i * 3 + 1], z = K.pos[i * 3 + 2], u = K.uv[i * 2] * tile, v = K.uv[i * 2 + 1] * tile;
        const ax = Math.abs(u - z) < 1e-3 && Math.abs(v - y) < 1e-3 ? 0 : Math.abs(u - x) < 1e-3 && Math.abs(v - z) < 1e-3 ? 1 : 2;
        T.set(ax === 0 ? [0, 0, 1, tile] : [1, 0, 0, tile], i * 4); Bt.set(ax === 1 ? [0, 0, 1, tile] : [0, 1, 0, tile], i * 4); C[i * 4 + 3] = deep;
      }
      [['aTan', T], ['aBit', Bt], ['aCurv', C], ['aEdge', E]].forEach(([k, a]) => g.setAttribute(k, new THREE.BufferAttribute(a, 4)));
    }
    const m = new THREE.Mesh(g, MT[e.mat]); m.userData.own = true; m.frustumCulled = false; m.matrixAutoUpdate = false; root.add(m);
    S.hooks.gut = m;
  },

  body(S, e, { K, root }) {
    const o = instance(K[e.m], { shadow: true }); o.position.set(e.x, e.y, e.z); o.scale.setScalar(e.s || 1); o.rotation.set(e.rx || 0, e.ry || 0, e.rz || 0, 'YXZ'); o.visible = !e.hidden; root.add(o);
    if (e.id) S.hooks[e.id] = o;
    if (e.m === 'theseus') { const h = sprite(0x6080ff, 14 * (e.s || 1), SOFT, 0.8); h.position.set(0, 0, -36); o.add(h); }
    S.tick.push((dt, t) => { if (e.spin) o.rotation.y += e.spin * dt; if (e.m === 'theseus' && !o.userData.held) { o.rotation.z = (e.rz || 0) + Math.sin(t * 0.2) * 0.03; o.position.y = e.y + Math.sin(t * 0.3) * 0.6; } });
  },

  coma(S, e, { root, own }) {
    const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); root.add(g); S.hooks.coma = g;
    g.add(sprite(0x80b0ff, e.r * 1.6, `void main(){ float r=length(vP); float a=atan(vP.y,vP.x); float n=texture2D(tNoise,vec2(a*.5,r*.6-uTime*.03)).r; gl_FragColor=vec4(uC*pow(max(1.-r,0.),2.5)*(.5+n)*uA,1.); }`, 0.3));
    // the tail streams away from the sun
    const dir = V3(0.8, 0.25, -0.5).normalize();
    for (let i = 0; i < 3; i++) {
      const L = e.r * (7 - i * 1.5), geo = new THREE.CylinderGeometry(e.r * (1.6 - i * 0.4), e.r * 0.3, L, 24, 1, true).translate(0, L / 2, 0);
      const m = own(geo, glowMat(`void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float n=texture2D(tNoise,vec2(vUv.x*6.,vUv.y*1.5-uTime*.05)).r; float n2=texture2D(tNoise,vec2(vUv.x*14.,vUv.y*3.-uTime*.08)).g;
        gl_FragColor=vec4(uC*pow(f,2.)*pow(1.-vUv.y,1.6)*smoothstep(0.,.06,vUv.y)*(.3+n*n2*2.4)*uA,1.); }`, cu([0x6080c0, 0x80a0e0, 0xc0d0ff][i], 0.18)), g);
      m.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.clone().add(V3(0, i * 0.06, 0)).normalize()); m.renderOrder = 5;
    }
  },

  // Four hundred thousand machines skimming the clouds.
  herd(S, e, { K, root }) {
    const r = rng(17), q = S.R.q, n = Math.max(3, Math.round(e.n * Math.min(1, q.density))), md = K.skimmer, list = [];
    const meshes = md.parts.map(p => { const im = new THREE.InstancedMesh(p.geo, p.mat, n); im.frustumCulled = false; root.add(im); return im; });
    for (let i = 0; i < n; i++) list.push({ a: r() * 6.28, r: e.r * r.range(0.3, 1), y: e.y + r.range(-0.15, 0.15) * e.r, w: r.range(0.04, 0.09), s: e.s * r.range(0.7, 1.4), ph: r() * 6 });
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = V3(), Sc = V3();
    const place = t => {
      list.forEach((h, i) => {
        const a = h.a + t * h.w; P.set(e.x + Math.cos(a) * h.r, h.y + Math.sin(t * 0.3 + h.ph) * 30, e.z + Math.sin(a) * h.r);
        E.set(-Math.cos(t * 0.3 + h.ph) * 0.15, -a, 0.5); Q.setFromEuler(E); M.compose(P, Q, Sc.setScalar(h.s));
        for (const im of meshes) im.setMatrixAt(i, M);
      });
      for (const im of meshes) im.instanceMatrix.needsUpdate = true;
    };
    place(0); S.tick.push((dt, t) => place(t));
    // and the countless others, no more than sparks
    const pts = []; for (let i = 0; i < 1500 * Math.max(0.3, q.fx); i++) { const a = r() * 6.28, d = e.r * (0.5 + r() * 2.2); pts.push(Math.cos(a) * d, r.range(-0.3, 0.1) * e.r, Math.sin(a) * d); }
    const far = points(pts, 0xff8040, 2500, 1.6); far.position.set(e.x, e.y - e.r * 0.2, e.z); root.add(far);
    S.tick.push(dt => { far.rotation.y -= dt * 0.02; });
  },

  // Rorschach seen whole.
  crown(S, e, { K, root, own }) {
    const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); root.add(g);
    const o = instance(K[crownModel(S.R.q)], { shadow: false }); o.scale.setScalar(e.s); o.rotation.set(0.55, 0.4, 0.15, 'ZXY'); g.add(o);
    const R = e.s * 8;
    const aura = sprite(0xff3020, R * 1.5, `void main(){ float r=length(vP); float n=texture2D(tNoise,vP*.6+uTime*.02).r; gl_FragColor=vec4(uC*pow(max(1.-r,0.),2.)*(.4+n)*uA,1.); }`, 0.22); g.add(aura);
    const cloak = own(new THREE.SphereGeometry(R * 1.25, 32, 20), shellGlow(0x8090ff, 0), g);
    const H = S.hooks.crown = { g, o, R, k: e.hidden ? 0 : 1, want: e.hidden ? 0 : 1, rage: 0, bolt: 0, twist: 0, hidden: !!e.hidden };
    H.at = (a = Math.random() * 6.28, k = 0.75) => o.localToWorld(V3(Math.cos(a) * 8 * k, rnd(1.5), Math.sin(a) * 8 * k));
    const set = () => { o.visible = H.k > 0.02; aura.material.uniforms.uA.value = (0.22 + H.rage * 0.5) * H.k; };
    set();
    S.tick.push((dt, t) => {
      if (!dt) H.k = H.want;
      else if (H.k < H.want) H.k = Math.min(H.want, H.k + dt / 2.4);
      set();
      const mid = H.k > 0 && H.k < 1;
      if (mid) o.visible = Math.random() < H.k * 1.1;
      cloak.visible = mid; cloak.material.uniforms.uA.value = mid ? Math.sin(H.k * Math.PI) * 1.5 : 0;
      o.rotation.y += dt * (0.012 + H.twist * 0.1);
      const w = 1 + Math.sin(t * 0.6) * 0.008 + H.twist * Math.sin(t * 9) * 0.03; o.scale.set(e.s * w, e.s * (2 - w), e.s * w);
      H.twist = Math.max(0, H.twist - dt * 0.5);
      H.bolt -= dt;
      if (H.k > 0.5 && H.bolt <= 0 && dt > 0) {
        H.bolt = (0.5 + Math.random() * 2.2) / (1 + H.rage * 4);
        const a = Math.random() * 6.28, p = H.at(a), q = H.at(a + 0.5 + Math.random() * 1.2, 0.6 + Math.random() * 0.6);
        S.fx.bolt(p, q, Math.random() < 0.5 ? 0xff6040 : 0xc080ff, R * 0.004, 0.18 + Math.random() * 0.2, 0.15);
        S.fx.glowAt(p, 0xff6040, R * 0.25, 0.3, 1.2);
      }
    });
  },

  // Heaven's visiting room.
  sphere(S, e, { own }) {
    const m = own(new THREE.SphereGeometry(e.r, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uTime: U.uTime, tNoise: { value: noiseTexture() }, uK: { value: e.abstract ? 1 : 0 } }, vertexShader: VERT,
      fragmentShader: `uniform float uTime,uK; uniform sampler2D tNoise; varying vec3 vP;
        void main(){ vec3 d=normalize(vP); float h=d.y;
          vec3 c=mix(vec3(.5,.46,.42),vec3(.95,.88,.8),smoothstep(-.5,.3,h)); c=mix(c,vec3(.55,.65,.85),smoothstep(.3,1.,h));
          float n=texture2D(tNoise,d.xz*.4+d.y*.3+uTime*.01).r; c*=.92+.16*n;
          c+=vec3(.3,.22,.14)*exp(-abs(h+.05)*8.); c+=vec3(.08,.07,.06)*(1.-smoothstep(0.,.02,abs(fract(h*6.+n*.8+uTime*.02)-.5)-.45));
          if(uK>.5){ vec2 p=vec2(atan(d.z,d.x)*.6,h*1.5); float a=texture2D(tNoise,p*.5+vec2(uTime*.02,0.)).r, b=texture2D(tNoise,p+vec2(-uTime*.03,uTime*.02)+a*.4).g;
            vec3 k=mix(vec3(.35,.2,.8),vec3(.2,.7,.8),smoothstep(.3,.7,b+a*.3-.15)); k=mix(k,vec3(.9,.4,.6),smoothstep(.55,.8,a)*.6);
            float lines=pow(.5+.5*sin((h*14.+a*8.+b*4.)-uTime*.6),6.);
            c=mix(vec3(.02,.015,.05),k*.22,smoothstep(.35,.8,a*b*1.8))+k*lines*.18; }
          gl_FragColor=vec4(c,1.); }` }));
    m.position.y = 2.5;
    if (!e.abstract) { // a faint disc underfoot
      const f = own(new THREE.CircleGeometry(5, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: VERT, fragmentShader: 'varying vec2 vUv; void main(){ float r=length(vUv-.5)*2.; gl_FragColor=vec4(.3,.27,.25,(1.-smoothstep(.2,1.,r))*.35); }' }));
      f.position.y = 0.01;
    } else {
      const r = rng(4), P = []; for (let i = 0; i < 300; i++) { const a = r() * 6.28, d = r.range(2, 8); P.push(Math.cos(a) * d, r.range(0, 7), Math.sin(a) * d); }
      const p = points(P, 0xd0a0ff, 60, 1.5); S.root.add(p); S.tick.push(dt => { p.rotation.y += dt * 0.08; });
    }
  },

  // Sixty-five thousand probes burning up in a perfect grid.
  firefall(S, e, { own }) {
    const N = S.R.q.fx < 0.6 ? 20 : 30, n = N * N, g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const C = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.set([(i % N) / (N - 1) * 2 - 1, Math.floor(i / N) / (N - 1) * 2 - 1, Math.random()], i * 3);
    g.setAttribute('c', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = n;
    const u = { uTime: U.uTime, uA: { value: 0 } };
    const m = own(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 c; uniform float uTime,uA; varying vec2 vQ; varying float vA;
        void main(){ vQ=position.xy; float ph=fract(uTime*.1+length(c.xy)*.35);
          // a lattice hung over the whole sky, every point falling the same way
          vec3 fall=normalize(vec3(.35,-1.,.2)); vec3 w=vec3(c.x*2600.,900.,c.y*2600.-600.)+fall*ph*500.;
          vec3 head=cameraPosition+w, tail=head-fall*160.;
          vec3 side=normalize(cross(fall,w))*7.;
          vec3 p=mix(head,tail,position.y)+side*position.x;
          vA=uA*smoothstep(0.,.2,ph)*(1.-smoothstep(.6,1.,ph)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying vec2 vQ; varying float vA; void main(){ float w=1.-abs(vQ.x); float t=1.-vQ.y; vec3 c=mix(vec3(1.,.3,.08),vec3(1.,.85,.6),t*t*t); gl_FragColor=vec4(c*w*w*(t*t*2.5+smoothstep(.9,1.,t)*5.)*vA,1.); }` }));
    m.frustumCulled = false; m.renderOrder = 7;
    const H = S.hooks.firefall = { k: 0, want: 0 };
    
    S.tick.push((dt, t) => { H.k = dt ? damp(H.k, H.want, 0.8, dt) : H.want; u.uA.value = H.k; m.visible = H.k > 0.01; });
  },

  // A window of ConSensus hanging in the air.
  screen(S, e, { own }) {
    const m = own(new THREE.PlaneGeometry(e.w, e.h), screenMat(e.color || 0x70c0ff, e.kind, e.x * 3.1 + e.z));
    m.position.set(e.x, e.y, e.z); m.rotation.y = e.ry; m.renderOrder = 9;
    (S.hooks.screens ||= {})[e.name] = m;
    S.tick.push((dt, t) => { m.position.y = e.y + Math.sin(t * 0.8 + e.x) * 0.015; });
  },

  aura(S, e, { own }) {
    const m = own(new THREE.PlaneGeometry(e.r * 2.4, e.r * 2.4), glowMat(`void main(){ vec2 p=vUv*2.-1.; float r=length(p), a=atan(p.y,p.x);
      float n=texture2D(tNoise,vec2(a*.3+uTime*.02,r*.5-uTime*.04)).r; float rings=pow(.5+.5*sin(r*22.-uTime*1.2+n*5.),4.);
      float pet=.5+.5*sin(a*8.+uTime*.3+r*4.); gl_FragColor=vec4(mix(uC,uC.gbr,pet*.5)*(rings*.5+n*.3)*(1.-smoothstep(.3,1.,r))*uA,1.); }`, cu(e.color, 0.5), { side: THREE.FrontSide }));
    m.position.set(e.x, e.y, e.z); S.hooks.aura = m;
  },

  // The inside of a crew blister.
  blister(S, e, { solid, root }) {
    const g = facing(sheet(48, 16, (u, v) => { const a = u * Math.PI * 2, t = v * 1.5707, k = 1 + 0.025 * Math.cos(a * 12) * (1 - v), r = e.r * Math.cos(t) * k; return [Math.cos(a) * r, Math.sin(t) * e.h, Math.sin(a) * r, u * 8, v * 2]; }), V3(0, 0.5, 0));
    solid('padding', paint(g, e.tint, (x, y) => 0.6 + 0.4 * Math.min(1, y / 1.2)), root, 0.05);
    const ribs = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.5, pts = []; for (let k = 0; k <= 10; k++) { const t = k / 10 * 1.5; pts.push(V3(Math.cos(a) * Math.cos(t) * e.r * 0.96, Math.sin(t) * e.h * 0.97, Math.sin(a) * Math.cos(t) * e.r * 0.96)); } ribs.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.03, 6), 0x40444a)); }
    ribs.push(paint(new THREE.TorusGeometry(e.r * 0.98, 0.06, 6, 48).rotateX(Math.PI / 2).translate(0, 0.05, 0), 0x40444a));
    solid('metal', merge(ribs), root);
  },

  field(S, e, { own }) {
    const m = own(new THREE.BoxGeometry(e.s, e.s, e.s), glowMat(`void main(){ vec2 p=vUv; float edge=1.-smoothstep(0.,.06,min(min(p.x,1.-p.x),min(p.y,1.-p.y)));
      float scan=pow(.5+.5*sin(p.y*60.+uTime*3.),8.)*.15; float sweep=exp(-abs(fract(uTime*.25)-p.y)*20.)*.4; float n=texture2D(tNoise,p*2.+uTime*.05).r;
      gl_FragColor=vec4(uC*(.02+edge*.25+scan*(.5+n)*.6+sweep*.6)*uA,1.); }`, cu(e.color, 0.35)));
    m.position.set(e.x, e.y, e.z); m.renderOrder = 8; (S.hooks.fields ||= []).push(m);
  },

  // Inside a mind: lattices of signal, or the recursive knots of something that has none.
  mind(S, e, { own, root }) {
    const r = rng(e.alien ? 9 : 3), g = new THREE.Group(); root.add(g);
    const c1 = e.alien ? 0xff5030 : 0x6090ff, c2 = e.alien ? 0xffb040 : 0xc080ff;
    const nodes = [], seg = [], N = Math.round(160 * Math.max(0.5, S.R.q.fx));
    for (let i = 0; i < N; i++) { const d = V3(r.range(-1, 1), r.range(-0.8, 0.8), r.range(-1, 1)).normalize().multiplyScalar(r.range(8, 26)); nodes.push(d); }
    for (let i = 0; i < N; i++) { const near = nodes.map((n, j) => [n.distanceTo(nodes[i]), j]).sort((a, b) => a[0] - b[0]); for (let k = 1; k < 3; k++) if (near[k][1] > i) seg.push(nodes[i], nodes[near[k][1]]); }
    const P = [], A = []; for (let i = 0; i < seg.length; i += 2) { const s = r(); P.push(...seg[i].toArray(), ...seg[i + 1].toArray()); A.push(0, s, 1, s); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('a', new THREE.Float32BufferAttribute(A, 2));
    const lines = new THREE.LineSegments(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...cu(c1, 1), uTime: U.uTime },
      vertexShader: 'attribute vec2 a; varying vec2 vA; void main(){ vA=a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 uC; uniform float uA,uTime; varying vec2 vA; void main(){ float p=fract(uTime*(.3+vA.y*.5)+vA.y*7.); float k=exp(-abs(vA.x-p)*8.); gl_FragColor=vec4(uC*(.12+k*2.5)*uA,1.); }' }));
    lines.userData.own = lines.userData.ownMat = true; g.add(lines);
    g.add(points(nodes.flatMap(n => n.toArray()), c2, 220, 2));
    const knots = [];
    for (let i = 0; i < (e.alien ? 7 : 4); i++) {
      const geo = e.alien ? new THREE.TorusKnotGeometry(1.4, 0.05, 160, 6, 3, 7) : new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.2, 1));
      let k;
      if (e.alien) k = own(geo, glowMat('void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float run=pow(.5+.5*sin(vUv.x*40.-uTime*4.),6.); gl_FragColor=vec4(uC*(.15+pow(f,2.)*.6+run*1.5)*uA,1.); }', cu(i % 2 ? c1 : c2, 0.7), { side: THREE.FrontSide }), g);
      else { k = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(i % 2 ? c1 : c2).multiplyScalar(1.5), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending })); k.userData.own = k.userData.ownMat = true; g.add(k); }
      const a = (i / (e.alien ? 7 : 4)) * 6.28 + 0.4; k.position.set(Math.sin(a) * 12, Math.sin(i * 2.3) * 4, -Math.cos(a) * 12); k.scale.setScalar(r.range(0.8, 1.6)); knots.push(k);
    }
    const core = sprite(c1, 14, `void main(){ float r=length(vP); float a=atan(vP.y,vP.x); float n=texture2D(tNoise,vec2(a*.4,r*.5-uTime*.05)).r; float ring=pow(.5+.5*sin(r*30.-uTime*2.+n*4.),5.); gl_FragColor=vec4(uC*(ring*.4+pow(max(1.-r,0.),3.)*.6)*(1.-smoothstep(.5,1.,r))*uA,1.); }`, 0.6);
    core.position.set(0, 0, -30); root.add(core); S.hooks.mind = { g, core };
    S.tick.push((dt, t) => { g.rotation.y += dt * 0.02; knots.forEach((k, i) => { k.rotation.x = t * 0.2 + i; k.rotation.y = t * 0.3 + i * 2; }); });
  },

  // Charybdis: a coffin with a window.
  capsule(S, e, { solid, own, root }) {
    const R = 1.5, cy = 1.2;
    const hull = facing(sheet(40, 12, (u, v) => { const a = u * Math.PI * 2, z = -1.6 + v * 3.6, r = R * (1 - 0.25 * smooth((v - 0.7) / 0.3)); return [Math.cos(a) * r, cy + Math.sin(a) * r * 0.95, z, u * 6, v * 2.5]; }), V3(0, cy, 0));
    solid('padding', paint(hull, 0x70767e), root, 0.05);
    // the nose narrows to a port
    const nose = facing(sheet(40, 6, (u, v) => { const a = u * Math.PI * 2, r = R + (0.75 - R) * v, z = -1.6 - v * 0.7; return [Math.cos(a) * r, cy + Math.sin(a) * r * (0.95 + 0.05 * v), z, u * 5, v]; }), V3(0, cy, 0));
    solid('hull', paint(nose, 0x80868e), root);
    const metal = [], glow = [];
    for (const z of [-1.6, -0.4, 0.8]) metal.push(paint(new THREE.TorusGeometry(R * 0.97, 0.06, 6, 40).scale(1, 0.95, 1).translate(0, cy, z), 0x50565e));
    metal.push(paint(new THREE.TorusGeometry(0.76, 0.07, 8, 40).translate(0, cy, -2.3), 0x60666e));
    glow.push(paint(new THREE.TorusGeometry(0.84, 0.012, 4, 40).translate(0, cy, -2.2), 0x203860));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.39; metal.push(box('metal', Math.cos(a) * 1.44, cy + Math.sin(a) * 1.37, -0.4, 0.08, 0.08, 2.4, 0x40444a, a)); }
    for (const s of [-1, 1]) { metal.push(box('metal', s * 1.05, 0.75, -0.9, 0.5, 0.5, 1.0, 0x40444a)); glow.push(box('glow', s * 1.2, 1.9, -0.2, 0.03, 0.03, 1.8, 0x603818)); }
    metal.push(paint(new THREE.CircleGeometry(1.3, 32).rotateY(Math.PI).translate(0, cy, 2.0), 0x40444a));
    solid('metal', merge(metal), root); solid('glow', merge(glow), root);
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(0.7, 0.45), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 0.5 + (s > 0 ? 0.5 : 0), uv.getY(i) * 0.5 + 0.5);
      g.rotateY(-s * 1.1).translate(s * 1.12, 1.35, -1.05); solid('screen', paint(g), root);
    }
    const glass = own(new THREE.CircleGeometry(0.75, 32), glowMat('void main(){ float r=length(vUv-.5)*2.; gl_FragColor=vec4(uC*(smoothstep(.6,1.,r)*.3+.02)*uA,1.); }', cu(0x6080c0, 0.6)));
    glass.position.set(0, cy, -2.3);
  },
};

// Procedural readouts: traces, bars, a sweep, columns of text.
export function screenMat(color, kind = 0, seed = 0) {
  const own = hub.level > 0 && hub.services.vfx?.screenMat?.(color, kind, seed); if (own) return own;
  return glowMat(`uniform float uKind, uSeed;
    float h(float n){ return fract(sin(n*91.345+uSeed)*43758.5453); }
    void main(){ vec2 p=vUv; float e=min(min(p.x,1.-p.x)*1.6,min(p.y,1.-p.y));
      float a=(1.-smoothstep(.004,.012,e))*.9+.06;
      a+=step(.9,p.y)*step(p.y,.97)*step(.03,p.x)*step(p.x,.4)*.5;
      a+=step(.92,p.y)*step(p.y,.95)*step(.7,p.x)*step(.5,fract(p.x*30.))*.4;
      vec2 q=(p-vec2(.05,.08))/vec2(.9,.78); float inq=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.); float c=0.;
      if(uKind<.5){ for(int i=0;i<3;i++){ float f=float(i); float y=.2+f*.3+(texture2D(tNoise,vec2(q.x*.4+uTime*.08+f*.3+uSeed,f*.2)).r-.5)*.5; c+=exp(-abs(q.y-y)*90.); } c+=step(.97,fract(q.x*10.))*.08+step(.96,fract(q.y*6.))*.08; }
      else if(uKind<1.5){ vec2 d=(q-vec2(.32,.5))*vec2(1.85,1.); float r=length(d), an=atan(d.y,d.x); c+=(1.-smoothstep(0.,.012,abs(fract(r*6.5)-.5)*.15))*step(r,.47)*.5;
        c+=pow(fract(an/6.2832-uTime*.3),8.)*step(r,.47)*.6; c+=step(.985,h(floor(d.x*30.)*7.+floor(d.y*30.)))*step(r,.45)*1.5;
        float row=floor(q.y*14.); c+=step(.64,q.x)*step(q.x,.64+h(row+floor(uTime*.5))*.34)*step(.4,fract(q.y*14.))*.5; }
      else if(uKind<2.5){ float i=floor(q.x*16.); float v=.15+.7*(.5+.5*sin(uTime*(.5+h(i))+i*1.7))*h(i+3.)+.1; c+=step(q.y,v)*step(.2,fract(q.x*16.))*(.35+.5*q.y); }
      else { float y=q.y*18.+uTime*1.5; float row=floor(y); float w=.2+h(row)*.75; c+=step(q.x,w)*step(.35,fract(y))*step(.25,h(floor(q.x*40.)+row*13.))*.55; }
      a+=c*inq; a*=.85+.15*sin(p.y*220.);
      gl_FragColor=vec4(uC*a*uA,1.); }`, { ...cu(color, 1.1), uKind: { value: kind % 4 }, uSeed: { value: seed } });
}

const over = k => { const x = reg.extras[k]; return x && hub.on(x.owner || '') && hub.level >= (x.minLevel ?? 1) ? x : null; };
export const overridden = k => !!over(k);
export const needsOf = (e, q) => { const x = over(e.k); return (x ? x.needs : NEEDS[e.k])?.(e, q) || {}; };
// Helpers the first builders use, offered to replacements.
export const KIT = { sheet, facing, merge, box, halo, shellGlow, points, sprite, SOFT, legacy: (S, e, ctx) => B[e.k]?.(S, e, ctx) };
export function build(S, e, ctx) { const x = over(e.k); if (x) return x.build(S, e, { ...ctx, kit: KIT }); B[e.k]?.(S, e, ctx); }
