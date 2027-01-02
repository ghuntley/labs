// Runs in the page: gathers the built set's triangles, surface colours, lamps and sky for the baker.
const G = '/games/spaceballs/js/gfx/';
const THREE = await import(G + 'three.js');
const { ALBEDO } = await import(G + 'baked.js');
const { LIB, canon } = await import(G + 'library.js');
const { gainOf, mapsOf } = await import(G + 'materials.js');
const GI = await import(G + 'gi.js');

const srgb = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const LUT = Float32Array.from({ length: 256 }, (_, i) => srgb(i / 255));
const means = new Map();

// Mean linear colour of a texture.
function texMean(t) {
  if (!t?.image) return [1, 1, 1];
  if (means.has(t)) return means.get(t);
  let m = [1, 1, 1];
  try {
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(t.image, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data, s = [0, 0, 0]; let n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 60) continue; for (let k = 0; k < 3; k++) s[k] += t.colorSpace === THREE.SRGBColorSpace ? LUT[d[i + k]] : d[i + k] / 255; n++; }
    if (n) m = s.map(v => v / n);
  } catch { /* unreadable */ }
  means.set(t, m); return m;
}
const layerCache = new Map();
function layers(u) {
  const t = u.tA.value; if (layerCache.has(t)) return layerCache.get(t);
  const A = t.image, R = u.tR?.value?.image, out = [];
  const mean = (im, l, lin) => { const n = im.width * im.height, o = (im.depth > 1 ? l : 0) * n * 4, s = [0, 0, 0], st = Math.max(1, (n / 2048) | 0); let c = 0; for (let i = 0; i < n; i += st) { for (let k = 0; k < 3; k++) s[k] += lin ? LUT[im.data[o + i * 4 + k]] : im.data[o + i * 4 + k] / 255; c++; } return s.map(v => v / c); };
  u.uL.value.forEach((L, l) => out.push({ a: mean(A, l, true).map(v => v * L.x), mask: R && R.depth > 1 ? mean(R, l)[1] : 0.15 }));
  layerCache.set(t, out); return out;
}
const EMIT = { glow: 4, light: 1.3, neon: 3.5, blink: 1.2, screen: 0.6 };

// Per-vertex albedo, emission and metalness of one geometry under one material.
function surface(geo, mat, name, given) {
  if (given) return given;
  const A = geo.attributes, n = A.position.count, albedo = new Float32Array(n * 3), emit = new Float32Array(n * 3), metal = new Float32Array(n);
  const u = mat.userData.u, over = mat.userData.bake || {};
  if (A.aMat && A.aCol && A.aFx && u?.tA) {
    const M = layers(u), chan = u.uChan?.value, ek = u.uK?.value.w ?? 1, C = A.aCol, Mt = A.aMat, F = A.aFx;
    for (let i = 0; i < n; i++) {
      const L = M[Mt.getX(i)] || M[0], kind = F.getW(i), ch = F.getZ(i);
      const e = Mt.getW(i) / 255 * 8 * ek * (GI.LIVE_CH.has(ch) ? 0 : chan ? chan[ch] ?? 1 : 1);
      metal[i] = Mt.getZ(i) / 255;
      const c3 = [C.getX(i), C.getY(i), C.getZ(i)];
      for (let k = 0; k < 3; k++) {
        const c = c3[k] * c3[k] * (c3[k] * 0.3 + 0.7);
        if (kind >= 4 && kind <= 6) { albedo[i * 3 + k] = c * 0.08; emit[i * 3 + k] = c * e * (kind === 6 ? 1 : 0.6); }
        else { albedo[i * 3 + k] = kind >= 7 ? c : Math.min(1, c * L.a[k]); emit[i * 3 + k] = c * e * (kind === 2 ? L.mask * 1.2 : 1); }
      }
    }
  } else {
    let base = [1, 1, 1], em = [0, 0, 0], ek = 0, met = mat.metalness || 0;
    const col = mat.color ? [mat.color.r, mat.color.g, mat.color.b] : [1, 1, 1];
    const nm = name && canon(name);
    if (nm && EMIT[nm]) { ek = EMIT[nm]; base = [0.05, 0.05, 0.05]; }
    else if (nm && (ALBEDO[mapsOf(nm)] || ALBEDO[nm])) { const a = ALBEDO[mapsOf(nm)] || ALBEDO[nm], g = gainOf(nm); base = a.map((v, k) => v * g[k]); if (LIB[nm]?.emit) ek = LIB[nm].emit * 0.08; }
    else if (u?.uCA) { const c = u.uCA.value; base = [c.r, c.g, c.b]; }
    else {
      const t = texMean(mat.map); base = col.map((v, k) => v * t[k]);
      if (mat.isMeshBasicMaterial) { em = base; base = [0.05, 0.05, 0.05]; }
      else if (mat.emissive) { const t2 = texMean(mat.emissiveMap), k = mat.emissiveIntensity ?? 1; em = [mat.emissive.r * t2[0] * k, mat.emissive.g * t2[1] * k, mat.emissive.b * t2[2] * k]; }
    }
    const C = mat.vertexColors && A.color;
    for (let i = 0; i < n; i++) {
      const c = C ? [C.getX(i), C.getY(i), C.getZ(i)] : [1, 1, 1];
      for (let k = 0; k < 3; k++) {
        albedo[i * 3 + k] = Math.min(1, base[k] * (nm && EMIT[nm] ? 1 : c[k]));
        emit[i * 3 + k] = em[k] + (ek ? (nm && EMIT[nm] ? c[k] : base[k] * c[k]) * ek : 0);
      }
      metal[i] = met;
    }
  }
  if (over.albedo || over.emit) for (let i = 0; i < n * 3; i++) { if (over.albedo) albedo[i] = over.albedo[i % 3]; if (over.emit) emit[i] = over.emit[i % 3]; }
  return { albedo, emit, metal };
}

export function capture(V, opt = {}) {
  const R = V.R, B = V.B, def = B.def;
  B.root.updateMatrixWorld(true);
  const box = GI.boxOf(B, opt.box), pad = R.inside ? 3 : 30;
  const lo = [box[0] - pad, box[1] - pad, box[2] - pad], hi = [box[3] + pad, box[4] + pad, box[5] + pad];
  if (B.baked) { window.__bake = {}; return { set: B.id, variant: B.variant || '', own: true }; }
  // parts hidden for the lens are shown while capturing
  const shown = [];
  B.root.traverse(o => { if (!o.visible && (opt.keep || []).includes(o.name)) { o.visible = true; shown.push(o); } });
  const given = new Map();
  if (B.bake?.meshes) for (const m of B.bake.meshes()) given.set(m.geo, m.surf);

  const P = [], N = [], T = []; // T per triangle: albedo rgb, emit rgb, metal, flags, opacity
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3(), M = new THREE.Matrix4(), NM = new THREE.Matrix3(), ic = new THREE.Color();
  const T0 = R.trim || {}, sf = T0.surf || [1, 1, 1], ss = T0.surfSat ?? 1;
  let meshes = 0;
  const cache = new Map();
  const take = (o, geo, mat, W, start, count, tint) => {
    const key = geo.uuid + mat.uuid;
    let S = cache.get(key); if (!S) cache.set(key, (S = surface(geo, mat, o.userData.surf, given.get(geo))));
    const pos = geo.attributes.position, nor = geo.attributes.normal, idx = geo.index;
    const over = mat.userData.bake || {};
    const two = mat.side === THREE.DoubleSide, flip = W.determinant() < 0;
    const opacity = over.opacity ?? (mat.alphaTest > 0 ? 0.5 : 1);
    NM.getNormalMatrix(W);
    const end = Math.min(start + count, idx ? idx.count : pos.count);
    const at = i => (idx ? idx.getX(i) : i);
    for (let i = start; i + 2 < end; i += 3) {
      let i0 = at(i), i1 = at(i + 1), i2 = at(i + 2); if (flip) [i1, i2] = [i2, i1];
      a.fromBufferAttribute(pos, i0).applyMatrix4(W); b.fromBufferAttribute(pos, i1).applyMatrix4(W); c.fromBufferAttribute(pos, i2).applyMatrix4(W);
      if (Math.max(a.x, b.x, c.x) < lo[0] || Math.min(a.x, b.x, c.x) > hi[0] || Math.max(a.y, b.y, c.y) < lo[1] || Math.min(a.y, b.y, c.y) > hi[1] || Math.max(a.z, b.z, c.z) < lo[2] || Math.min(a.z, b.z, c.z) > hi[2]) continue;
      n.subVectors(b, a).cross(e.subVectors(c, a)); if (n.lengthSq() < 1e-12) continue;
      n.normalize();
      const live = S.ch && GI.LIVE_CH.has(S.ch[i0]);
      const al = [0, 1, 2].map(k => (S.albedo[i0 * 3 + k] + S.albedo[i1 * 3 + k] + S.albedo[i2 * 3 + k]) / 3 * (tint ? tint[k] : 1));
      const em = [0, 1, 2].map(k => (live ? 0 : (S.emit[i0 * 3 + k] + S.emit[i1 * 3 + k] + S.emit[i2 * 3 + k]) / 3));
      const y = al[0] * 0.2126 + al[1] * 0.7152 + al[2] * 0.0722;
      let sat = Math.abs(ss); if (ss < 0) { const t = Math.min(1, Math.max(0, (al[1] / Math.max(al[0], 1e-4) - 0.3) / 0.2)); sat = 1 + (sat - 1) * (al[2] <= al[1] ? t * t * (3 - 2 * t) : 0); }
      for (const [p, j] of [[a, i0], [b, i1], [c, i2]]) {
        P.push(p.x, p.y, p.z);
        if (nor) { e.fromBufferAttribute(nor, j).applyMatrix3(NM).normalize(); N.push(e.x, e.y, e.z); } else N.push(n.x, n.y, n.z);
      }
      for (let k = 0; k < 3; k++) T.push(Math.max(0, (y + (al[k] - y) * sat) * sf[k]));
      T.push(em[0], em[1], em[2], S.metal ? S.metal[i0] : 0, (two ? 1 : 0) | (o.userData.bake === 'occluder' ? 16 : 0), opacity);
    }
  };
  GI.eachStatic(B, o => {
    const geo = o.geometry, mats = Array.isArray(o.material) ? o.material : [o.material];
    const groups = Array.isArray(o.material) ? geo.groups : [{ start: geo.drawRange.start, count: geo.drawRange.count, materialIndex: 0 }];
    meshes++;
    for (const g of groups) {
      const mat = mats[g.materialIndex]; if (!GI.solid(mat)) continue;
      if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, M); M.premultiply(o.matrixWorld);
        let tint = null; if (o.instanceColor) { o.getColorAt(i, ic); tint = [ic.r, ic.g, ic.b]; }
        take(o, geo, mat, M, g.start, g.count, tint);
      } else take(o, geo, mat, o.matrixWorld, g.start, g.count, null);
    }
  });

  for (const o of shown) o.visible = false;
  // the level each lamp rests at in this variant
  const lights = GI.lampsOf(B, R).filter(l => !l.live).map(l => {
    let rest = 1;
    if (l.kind === 'stage' && l.src?.base) { const b = l.src.base, u = l.src.u, s = b.r + b.g + b.b; if (s > 0) rest = (u.x + u.y + u.z) / s; }
    return { ...l, rest, src: undefined, real: undefined };
  });
  const st = B.out?.stage?.U ? B.out.stage : null;
  const env = R.envMean, L = R.env.L, k = R.scene.environmentIntensity;
  const col = (c, s = 1) => [c.r * s, c.g * s, c.b * s];
  const hemi = R.hemi.intensity / Math.PI;
  const meta = {
    set: B.id, variant: B.variant || '', look: R.raw.id, inside: !!R.inside, box, floor: def.floor || 0, meshes, tris: T.length / 9,
    sig: GI.signature(B, box), lights,
    sun: { dir: R.sunDir.toArray(), color: col(R.sun.color, R.sunBase) },
    sky: env ? { up: col(env.up, k), side: col(env.side, k), down: col(env.down, k) } : { up: col(L.zen, k), side: col(L.hor, k), down: [0.1, 0.1, 0.1] },
    hemi: { up: col(R.hemi.color, hemi), down: col(R.hemi.groundColor, hemi) },
    counter: R.counterBase, exposure: R.exposure / (R.fitK || 1),
    stage: st ? { sky: col(st.U.uSky.value), gnd: col(st.U.uGnd.value), direct: st.U.uDirK.value.x, shape: st.U.uShape ? st.U.uShape.value.toArray() : [0.2, 1, 1, 1], amb: st.U.uK2?.value.y ?? 1, name: B.bake?.name || null,
      real: GI.lampsOf(B, R).filter(l => l.real).map(l => ({ pos: l.real.pos.toArray(), i: l.real.i * (R.lampK ?? 1), range: l.real.range })) } : null,
    trim: { fill: T0.fill ?? 1, grad: T0.grad ?? 1, direct: T0.direct ?? 1 },
    opts: typeof B.lit?.bake === 'object' ? B.lit.bake : {},
    marks: Object.values(def.marks || {}).map(m => (m.length === 2 ? [m[0], def.floor || 0, m[1]] : m.slice(0, 3))),
    shots: Object.values(def.shots || {}).filter(s => Array.isArray(s.pos) && Array.isArray(s.at)).slice(0, 3).map(s => ({ pos: s.pos, at: s.at, fov: s.fov || 50 })),
  };
  window.__bake = { P: Float32Array.from(P), N: Float32Array.from(N), T: Float32Array.from(T) };
  return meta;
}

// Measures the gain at which the baked room looks as bright as the live one, over the set's own shots.
export async function calibrate(C, b64) {
  const V = C.V, R = V.R, B = V.B, { inflate, decode } = await import('/games/spaceballs/js/core/pack.js');
  const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), got = GI.unpack(decode(await inflate(raw.buffer)));
  const m = got.m; if (!m.inside) return null;
  let shots = Object.values(B.def.shots || {}).filter(s => Array.isArray(s.pos) && Array.isArray(s.at));
  shots = shots.filter((_, i) => i % Math.ceil(shots.length / 8) === 0);
  if (!shots.length) { const c = [0, 1, 2].map(i => (m.lo[i] + m.hi[i]) / 2); shots = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => ({ pos: [c[0] - x, 1.6, c[2] - z], at: [c[0] + x, 1.4, c[2] + z] })); }
  const T = R.post.scene, buf = new Uint16Array(T.width * T.height * 4), half = THREE.DataUtils.fromHalfFloat;
  const keep = V.stage.visible; V.stage.visible = false;
  const look = () => shots.map(s => {
    C.cam([...s.pos, ...s.at, s.fov || 50]); V.camera(0); R.render(0, V.focus); R.render(0, V.focus);
    R.r.readRenderTargetPixels(T, 0, 0, T.width, T.height, buf);
    const v = []; for (let i = 0; i < buf.length; i += 4 * 7) v.push(0.2126 * half(buf[i]) + 0.7152 * half(buf[i + 1]) + 0.0722 * half(buf[i + 2]));
    v.sort((a, b) => a - b);
    // the body of the picture, without black windows or bare lamps
    let sum = 0, n = 0; for (let i = Math.floor(v.length * 0.3); i < v.length * 0.9; i++) { sum += Math.log(v[i] + 0.004); n++; }
    return sum / n;
  });
  const trim = R.trim; R.trim = { ...trim, gi: 1, giTint: [1, 1, 1] };
  R.gi.leave(); R.applyGi();
  const live = look();
  m.fit = 1; m.k = 1; m.target = null;
  await R.gi.enter(B, got); R.applyGi();
  let out = null;
  if (R.gi.on) {
    let k = 1;
    for (let it = 0; it < 3; it++) {
      R.gi.gain = k / R.gi.level; R.gi.update();
      const now = look(), d = now.map((v, i) => live[i] - v).sort((a, b) => a - b);
      k = Math.min(6, Math.max(0.2, k * Math.exp(d[d.length >> 1] * 1.1)));
    }
    out = k;
  }
  R.gi.leave(); R.trim = trim; R.applyGi(); V.stage.visible = keep; C.cam(null);
  return out;
}

export function chunk(name, from, len) {
  const a = new Uint8Array(window.__bake[name].buffer), s = a.subarray(from, from + len); let o = '';
  for (let i = 0; i < s.length; i += 32768) o += String.fromCharCode.apply(null, s.subarray(i, i + 32768));
  return btoa(o);
}
