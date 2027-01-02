// Ground and distant scenery for the outdoor quest sets.
import * as THREE from '../../../vendor/three.module.min.js';
import { fbm2, noise2, rng, smooth, clamp } from '../../../core/math.js';
import { MATS } from './mats.js';
import { rgb } from './geo.js';

const lin = c => new THREE.Color(c);

// Terrain mesh blending up to four library surfaces by per-vertex weights.
// o: {bounds:[x0,z0,x1,z1], res, height(x,z), layers:[{id, tint, scale}], splat(x,z,y,slope)->[w0,w1,w2,w3], tint(x,z,y)->[r,g,b] multiplier, skirt}
export function terrain(S, o) {
  const R = S.R, [x0, z0, x1, z1] = o.bounds, H = o.height || S.def.terrain || (() => S.def.floor || 0);
  const n = Math.round((o.res || 128) * (S.lod < 0.4 ? 0.4 : S.lod < 0.8 ? 0.7 : 1));
  const layers = (o.layers || [{ id: 'grass' }]).slice(0, 4).map(l => (typeof l === 'string' ? { id: l } : l));
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, n, n); geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const P = geo.attributes.position, cnt = P.count;
  for (let i = 0; i < cnt; i++) {
    let x = P.getX(i), z = P.getZ(i);
    if (o.focus) { // denser toward the middle
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, f = (v, c, h) => { const t = (v - c) / h; return c + Math.sign(t) * (Math.abs(t) * (1 - o.focus) + Math.abs(t) ** 2.2 * o.focus) * h; };
      x = f(x, cx, (x1 - x0) / 2); z = f(z, cz, (z1 - z0) / 2); P.setX(i, x); P.setZ(i, z);
    }
    P.setY(i, H(x, z) ?? -50);
  }
  geo.computeVertexNormals();
  const N = geo.attributes.normal, W = new Float32Array(cnt * 4), C = new Float32Array(cnt * 3);
  for (let i = 0; i < cnt; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), slope = 1 - N.getY(i);
    const w = o.splat ? o.splat(x, z, y, slope) : [1, 0, 0, 0]; let s = 0; for (let k = 0; k < 4; k++) s += w[k] || 0;
    for (let k = 0; k < 4; k++) W[i * 4 + k] = (w[k] || 0) / (s || 1);
    const t = o.tint ? o.tint(x, z, y, slope) : null, m = 0.9 + 0.2 * (fbm2(x * 0.05, z * 0.05, 3, 9) + 0.5);
    C[i * 3] = (t ? t[0] : 1) * m; C[i * 3 + 1] = (t ? t[1] : 1) * m; C[i * 3 + 2] = (t ? t[2] : 1) * m;
  }
  geo.setAttribute('splat', new THREE.BufferAttribute(W, 4)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  let mat;
  if (R.patch && R.maps) {
    const U = {}, L = [0, 1, 2, 3].map(i => layers[i] || layers[0]);
    L.forEach((l, i) => {
      const d = MATS[l.id], mp = R.maps(d.id), mean = new THREE.Color().setRGB(...d.mean, THREE.SRGBColorSpace);
      U['tA' + i] = mp.a; U['tN' + i] = mp.n;
      const t = l.tint ? lin(l.tint) : mean; U['uL' + i] = { value: new THREE.Vector4(t.r / mean.r, t.g / mean.g, t.b / mean.b, 1 / (d.tile * (l.scale || 1.5))) };
    });
    U.uRough = { value: new THREE.Vector4(...L.map(l => l.rough ?? 0.92)) };
    const nl = layers.length, idx = [...Array(nl).keys()];
    mat = R.patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), {
      key: 'qland' + nl, uniforms: U,
      vHead: 'attribute vec4 splat; varying vec4 vSplat;', vBegin: 'vSplat = splat;',
      fHead: `varying vec4 vSplat; uniform vec4 uRough; ${idx.map(i => `uniform sampler2D tA${i}, tN${i}; uniform vec4 uL${i};`).join('\n')} vec3 qN; float qR;`,
      fMap: `{
        vec2 wp = vW.xz; float nz = texture2D(tNoise, wp * .11).r, nz2 = texture2D(tNoise, wp * .013).g;
        float far = smoothstep(15., 70., length(vW - cameraPosition));
        vec4 w = vSplat; vec3 acc = vec3(0.); vec3 nacc = vec3(0.); float racc = 0., tot = 0.;
        vec3 A[4]; vec3 Nn[4]; vec4 hh = vec4(0.);
        ${idx.map(i => `{ vec2 q = wp * uL${i}.w; ${layers[i].tri ? `vec2 q2 = (abs(gWN.x) > abs(gWN.z) ? vW.zy : vW.xy) * uL${i}.w; q = mix(q, q2, step(.5, 1. - gWN.y + .15));` : ''}
          A[${i}] = texture2D(tA${i}, q).rgb; Nn[${i}] = texture2D(tN${i}, q).rgb;
          #if S3Q > 0
          A[${i}] = mix(A[${i}], texture2D(tA${i}, q * .23 + .37).rgb, .25 + far * .5);
          #endif
          A[${i}] *= uL${i}.rgb; hh[${i}] = w[${i}] > .001 ? w[${i}] + Nn[${i}].b * .5 + (nz - .5) * .3 : -1.; }`).join('\n')}
        float top = max(max(hh.x, hh.y), max(${nl > 2 ? 'hh.z' : '-1.'}, ${nl > 3 ? 'hh.w' : '-1.'})) - .18;
        ${idx.map(i => `{ float k = max(hh[${i}] - top, 0.); acc += A[${i}] * k; nacc += Nn[${i}] * k; racc += uRough[${i}] * k; tot += k; }`).join('\n')}
        tot = max(tot, 1e-4); diffuseColor.rgb *= acc / tot * (.86 + .28 * nz2); qN = nacc / tot; qR = racc / tot;
        gAO = mix(.7, 1., smoothstep(.1, .6, qN.b)); gRim = 0.;
      }`,
      fRough: 'float roughnessFactor = clamp(qR - uWet * .45, .1, 1.); diffuseColor.rgb *= 1. - uWet * .3;',
      fNormal: `{ vec2 d = (qN.xy * 2. - 1.) * 1.1; vec3 wn = normalize(gWN + vec3(d.x, 0., -d.y)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`,
    });
  } else mat = new THREE.MeshStandardMaterial({ color: layers[0].tint || new THREE.Color().setRGB(...MATS[layers[0].id].mean, THREE.SRGBColorSpace), vertexColors: true, roughness: 1 });
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = !!o.shadow; m.userData.own = true; m.name = 'terrain';
  S.trash.push(mat); (o.parent || S.root).add(m); S.owned.push(m);
  return m;
}

// A ring of distant hills or mountains around the set.
// o: {r, depth, h, seed, col, col2, snow, from, to, y, rough, gaps:[[angle,width]]}
export function range(g, o = {}) {
  const r = o.r || 400, D = o.depth || 150, h = o.h || 80, seed = o.seed || 1, a0 = o.from ?? 0, a1 = o.to ?? Math.PI * 2, y0 = o.y ?? -10;
  const nu = Math.round((o.seg || 160) * (a1 - a0) / (Math.PI * 2)), nv = 8, cx = o.x || 0, cz = o.z || 0;
  const c1 = new THREE.Color(o.col || '#5d7a4a'), c2 = new THREE.Color(o.col2 || '#8a8078'), c3 = new THREE.Color('#f4f4f8');
  const srgb = c => { const q = c.clone().convertLinearToSRGB(); return [q.r, q.g, q.b]; };
  const A = srgb(c1), B = srgb(c2), Cc = srgb(c3);
  g.with({ mat: o.mat || 'matte', flags: 8, uvK: 20 }, () => g.grid(g.seg(nu, 24), nv, (u, v) => {
    const a = a0 + (a1 - a0) * u, ca = Math.cos(a), sa = Math.sin(a);
    let k = 0.55 + fbm2(ca * 2.2 + seed, sa * 2.2, 4, seed) * 1.3;
    if (o.peaks) k = k * 0.6 + Math.max(0, 1 - Math.abs(noise2(ca * 5 + seed, sa * 5, seed + 3)) * 2.2) * o.peaks;
    if (o.from !== undefined) k *= smooth(Math.min(u, 1 - u) * 8);
    for (const [ga, gw] of o.gaps || []) { const d = Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))); k *= smooth(d / gw); }
    const prof = Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.5) ** (o.sharp || 1.3) * (v > 0.8 ? 1 - (v - 0.8) * 2 : 1);
    const rr = r + v * D + noise2(a * 9, v * 3, seed) * D * 0.12;
    const y = y0 + Math.max(0, k) * h * prof * (0.85 + 0.3 * noise2(ca * 14, sa * 14 + v * 4, seed + 1));
    const t = clamp((y - y0) / h * 1.4 - 0.3 + noise2(a * 20, v * 5, 2) * 0.3);
    let col = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
    if (o.snow && (y - y0) / h > o.snow + noise2(a * 30, v * 6, 5) * 0.15) col = Cc;
    return [cx + sa * rr, y, cz + ca * rr, 0.75 + 0.25 * v, col];
  }, { wrap: o.from === undefined, flip: true }));
}

// An island or lone hill.
export function island(g, x, z, r, h, o = {}) {
  const seed = o.seed || Math.floor(x + z), y0 = o.y ?? -3;
  const c = rgb;
  const A = c(o.col || '#5f7f45'), B = c(o.col2 || '#9a8a78');
  g.with({ mat: o.mat || 'matte', flags: 8, uvK: 10 }, () => g.grid(g.seg(o.seg || 40, 16), 10, (u, v) => {
    const a = u * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), edge = 1 + fbm2(ca * 1.5 + seed, sa * 1.5, 3, seed) * 0.6;
    const t = 1 - v, rr = r * t * edge, px = sa * rr * (o.sx || 1), pz = ca * rr;
    const body = o.mesa ? smooth(v * 3) * 0.8 + v * 0.2 : Math.sin(v * Math.PI / 2) ** 1.5;
    const y = y0 - 2 + (h * body) * (0.8 + 0.5 * fbm2(px / r * 2 + seed, pz / r * 2, 3, seed));
    const k = o.mesa ? 1 - smooth((v - 0.25) * 6) : clamp(v * 1.6 - 0.5);
    return [x + px, y, z + pz, 0.8 + 0.2 * v, [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k]];
  }, { wrap: true }));
}

// Jagged sea stack or crag.
export function crag(g, x, y, z, r, h, o = {}) {
  const seed = o.seed ?? g.r() * 50, lean = o.lean ?? 0.15;
  g.use(o.mat || 'rock', o.col).with({ uvK: o.uvK || 1.5 }, () => g.grid(g.seg(o.seg || 14, 7), g.seg(10, 5), (u, v) => {
    const a = u * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const n = fbm2(ca * 1.3 + seed, sa * 1.3 + v * 2.5, 3, 4), ledge = 1 + 0.08 * Math.sin(v * 17 + seed);
    const rr = r * (1 - v ** (o.taper || 1.6) * 0.92) * (1 + n * 0.9) * ledge * (v < 0.1 ? 1.15 : 1);
    return [x + sa * rr + v * v * h * lean, y + v * h * (1 + n * 0.3), z + ca * rr, 0.6 + 0.4 * v];
  }, { wrap: true }));
}

// Cheap far-away castle silhouette: towers with conical roofs.
export function farCastle(g, x, y, z, s = 1, o = {}) {
  const r = rng(o.seed || 3), wall = o.wall || '#d8ccb8', roof = o.roof || '#5a6a9a';
  g.at(x, y, z, o.ry || 0, () => {
    g.with({ mat: 'trim', col: wall, uvK: 4, flags: 8 }, () => { g.box(40, 14, 24, 0, -4, 0, { bev: 0 }); g.box(16, 30, 14, 0, 0, 0, { bev: 0 }); });
    const T = [[0, 0, 6, 44], [-20, 10, 4, 24], [20, 10, 4, 26], [-20, -10, 4, 28], [20, -10, 3.5, 22], [-9, 6, 3, 36], [9, -4, 3.2, 38], [4, 12, 2.5, 20]];
    for (const [tx, tz, tr, th] of T) {
      const H = th * (0.9 + r() * 0.2);
      g.with({ mat: 'trim', col: wall, uvK: 4, flags: 8 }, () => g.lathe([[tr, -4], [tr, H], [tr * 1.2, H + 1], [tr * 1.2, H + 3]], tx, 0, tz, { seg: 10 }));
      g.with({ mat: 'plain', col: roof, uvK: 4 }, () => g.lathe([[tr * 1.35, H + 3], [tr * 0.6, H + 3 + tr * 1.6], [0, H + 3 + tr * 3.6]], tx, 0, tz, { seg: 10 }));
    }
  }, s);
}
