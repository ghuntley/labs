// Runs in the page. Collects the static geometry and lights of the loaded place for the baker.
import { signature, layout, SKIP } from '../../../games/the-hangover/js/bake/sign.js';

export async function grab(V, area) {
  const { THREE, R } = V, X = R.lighting(), root = X.root;
  root.updateMatrixWorld(true);

  // Average colour of a texture, in linear light.
  const cv = document.createElement('canvas'); cv.width = cv.height = 16;
  const cx = cv.getContext('2d', { willReadFrequently: true }), seen = new Map();
  const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  function mean(t) {
    if (!t?.image) return [1, 1, 1, 1];
    if (seen.has(t.source)) return seen.get(t.source);
    let out = [0.6, 0.6, 0.6, 1];
    try {
      const im = t.image; let d;
      if (im.data && im.width) {
        const ch = im.data.length / (im.width * im.height); d = [];
        if (ch >= 3 && (im.data instanceof Uint8Array || im.data instanceof Uint8ClampedArray)) for (let i = 0; i < 256; i++) { const o = Math.floor((i * 0.618 % 1) * im.width * im.height) * ch; d.push(im.data[o], im.data[o + 1], im.data[o + 2], ch > 3 ? im.data[o + 3] : 255); }
        else d = null;
      } else { cx.clearRect(0, 0, 16, 16); cx.drawImage(im, 0, 0, 16, 16); d = cx.getImageData(0, 0, 16, 16).data; }
      if (d) {
        const s = [0, 0, 0, 0], f = t.colorSpace === THREE.SRGBColorSpace ? lin : v => v;
        for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; for (let k = 0; k < 3; k++) s[k] += f(d[i + k] / 255) * a; s[3] += a; }
        out = s[3] > 0 ? [s[0] / s[3], s[1] / s[3], s[2] / s[3], s[3] / (d.length / 4)] : [0, 0, 0, 0];
      }
    } catch {}
    seen.set(t.source, out); return out;
  }

  const mats = new Map();
  function material(m) {
    if (mats.has(m)) return mats.get(m);
    let r = null;
    const u = m.userData || {};
    // Glazing lets daylight in and marks where a room ends.
    if (X.indoor && m.visible && m.isMeshStandardMaterial && (u.glass || /glass/.test(u.treat?.kind || '') || m.transmission > 0.5 || (m.transparent && m.opacity < 0.5 && m.roughness < 0.3 && m.blending !== THREE.AdditiveBlending))) {
      r = { c: [0, 0, 0], e: [0, 0, 0], a: 0, two: true, vc: false, pane: true }; mats.set(m, r); return r;
    }
    const skip = !m.visible || m.colorWrite === false || m.isShaderMaterial || m.isRawShaderMaterial || u.glass || m.blending === THREE.AdditiveBlending || m.blending === THREE.MultiplyBlending || m.blending === THREE.SubtractiveBlending || (m.polygonOffset && m.transparent);
    if (!skip && (m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) {
      let c, a = 1, e = [0, 0, 0];
      if (u.avg && u.surface) {
        c = [u.avg.r, u.avg.g, u.avg.b];
        if (m.alphaTest > 0) a = Math.max(0.3, mean(m.map)[3]);
      } else {
        const t = mean(m.map); c = [m.color.r * t[0], m.color.g * t[1], m.color.b * t[2]];
        if (m.alphaTest > 0 || m.transparent) a = t[3];
      }
      if (m.transparent) a *= m.opacity;
      if (m.isMeshBasicMaterial) { e = c; c = [0.05, 0.05, 0.05]; if (m.transparent) a = 0; }
      else if (m.emissive) {
        const t = m.emissiveMap ? mean(m.emissiveMap) : [1, 1, 1], k = m.emissiveIntensity ?? 1;
        e = [m.emissive.r * t[0] * k, m.emissive.g * t[1] * k, m.emissive.b * t[2] * k];
      }
      const metal = m.metalness || 0; c = c.map(v => Math.min(0.9, v * (1 - 0.4 * metal)));
      const kind = u.treat?.kind || u.surface || '';
      // Thin cloth and leaves let some light through.
      const pass = /curtain|linen|lampshade|foliage|leaf|leaves|plant|sheer/.test(kind) || (u.treat?.trans || 0) > 0.2 ? 0.3 : 0;
      if (a > 0.08) r = { c, e: e.map(v => Math.min(v, 6)), a: Math.min(1, a) * (1 - pass), two: m.side !== THREE.FrontSide, vc: !!m.vertexColors };
    }
    mats.set(m, r); return r;
  }

  const P = X.place, reach = X.indoor ? 12 : 60;
  const lo = [Math.min(area[0], X.indoor ? P.x0 : area[0]) - reach, -1e4, Math.min(area[2], X.indoor ? P.z0 : area[2]) - reach];
  const hi = [Math.max(area[3], X.indoor ? P.x1 : area[3]) + reach, 1e4, Math.max(area[5], X.indoor ? P.z1 : area[5]) + reach];

  let cap = 1 << 16, n = 0, pos = new Float32Array(cap * 9), att = new Float32Array(cap * 8);
  const grow = () => { cap *= 2; const p = new Float32Array(cap * 9); p.set(pos); pos = p; const a = new Float32Array(cap * 8); a.set(att); att = a; };
  const box = new THREE.Box3(), M = new THREE.Matrix4(), I = new THREE.Matrix4(), col = new THREE.Color();
  const inside = b => b.max.x > lo[0] && b.min.x < hi[0] && b.max.z > lo[2] && b.min.z < hi[2];
  let skipped = 0;

  function emit(g, m, M, start, count, tint, cast) {
    const A = g.attributes.position, C = m.vc ? g.attributes.color : null, idx = g.index, e = M.elements;
    const flip = M.determinant() < 0;
    const end = Math.min(start + count, idx ? idx.count : A.count);
    for (let i = start; i + 2 < end; i += 3) {
      if (n >= cap) grow();
      let cr = 0, cg = 0, cb = 0;
      for (let k = 0; k < 3; k++) {
        const j = idx ? idx.getX(i + (flip && k ? 3 - k : k)) : i + (flip && k ? 3 - k : k);
        const x = A.getX(j), y = A.getY(j), z = A.getZ(j), o = n * 9 + k * 3;
        pos[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        if (C) { cr += C.getX(j) / 3; cg += C.getY(j) / 3; cb += C.getZ(j) / 3; }
      }
      const o = n * 9;
      if (Math.max(pos[o], pos[o + 3], pos[o + 6]) < lo[0] || Math.min(pos[o], pos[o + 3], pos[o + 6]) > hi[0] || Math.max(pos[o + 2], pos[o + 5], pos[o + 8]) < lo[2] || Math.min(pos[o + 2], pos[o + 5], pos[o + 8]) > hi[2]) continue;
      if (!C) cr = cg = cb = 1;
      cr *= tint[0]; cg *= tint[1]; cb *= tint[2];
      const q = n * 8;
      att[q] = Math.min(0.92, m.c[0] * cr); att[q + 1] = Math.min(0.92, m.c[1] * cg); att[q + 2] = Math.min(0.92, m.c[2] * cb); att[q + 3] = m.a;
      att[q + 4] = m.e[0] * cr; att[q + 5] = m.e[1] * cg; att[q + 6] = m.e[2] * cb; att[q + 7] = (m.two ? 1 : 0) + (cast ? 0 : 2) + (m.pane ? 4 : 0);
      n++;
    }
  }

  const moving = new Set();
  for (const [t, b] of V.objs) if (b.obj && !b.obj.userData.fixed && (t.vehicle || /door|gate|lift/.test(t.id + t.model))) moving.add(b.obj);
  function walk(o) {
    if (!o.visible || o.userData.bake === false || moving.has(o) || SKIP.test(o.name)) return;
    if (o.isMesh && !o.isSkinnedMesh && !o.isBatchedMesh && o.geometry?.attributes.position && !o.geometry.isInstancedBufferGeometry) {
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
      const list = Array.isArray(o.material) ? g.groups.map(q => [o.material[q.materialIndex], q.start, q.count]) : [[o.material, g.drawRange.start, g.drawRange.count]];
      for (const [src, s, c] of list) {
        const m = src && material(src); if (!m) { skipped++; continue; }
        if (o.isInstancedMesh) {
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, I); M.multiplyMatrices(o.matrixWorld, I);
            if (!inside(box.copy(g.boundingBox).applyMatrix4(M))) continue;
            let tint = [1, 1, 1]; if (o.instanceColor) { o.getColorAt(i, col); tint = [col.r, col.g, col.b]; }
            emit(g, m, M, s, c, tint, o.castShadow);
          }
        } else if (inside(box.copy(g.boundingBox).applyMatrix4(o.matrixWorld))) emit(g, m, o.matrixWorld, s, c, [1, 1, 1], o.castShadow);
      }
    }
    for (const c of o.children) walk(c);
  }
  walk(root);

  const b64 = async f => { const b = new Blob([f]); return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1] || ''); fr.readAsDataURL(b); }); };
  const L = X.look;
  return {
    meta: {
      place: X.def.id, variant: X.def.variant || '', look: X.lookId, tris: n, skipped, indoor: X.indoor, night: X.night, box: P, area,
      bounds: X.def.bounds, sun: X.sun, ambient: X.ambient, ground: X.ground, sky: X.sky, bounce: L.bounce ?? 1,
      lamps: X.lamps.filter(l => l.fixed && l.on && l.bake && l.k > 0).map(({ lamp, ...l }) => l),
      windows: [].concat(X.env.windows || []).map(w => ({ p: w.pos || w, r: w.radius ?? 6, k: w.power ?? 1 })),
      probes: [].concat(X.env.probes || []).filter(p => p.color || p.power).map(p => { const c = new THREE.Color(p.color ?? 0xffffff); return { p: p.pos, c: [c.r, c.g, c.b], k: p.power ?? 1, r: p.radius ?? p.range ?? 5 }; }),
      bake: X.env.bake ?? null, sign: signature(root, THREE), plan: layout(X.def),
    },
    pos: await b64(pos.subarray(0, n * 9)), att: await b64(att.subarray(0, n * 8)),
  };
}
