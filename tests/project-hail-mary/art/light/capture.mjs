// Builds every indoor set in the browser and writes its geometry and lights for the baker.
//   node capture.mjs WORK [filter]        needs CHROME and playwright-core; PHM_URL points at the game.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { CHAPTERS } from '../../../../games/project-hail-mary/js/story/index.js';
import { walk } from '../../../../games/project-hail-mary/core/script.js';
const pw = createRequire(import.meta.url)('playwright-core');

const work = process.argv[2] || '/tmp/hm/light', filter = new RegExp(process.argv[3] || '.');
const ids = new Set(['tunnel+lock+laptops', 'school']);
for (const c of CHAPTERS) for (const b of walk(c.beats)) if (b.k === 'set') ids.add(b.args[0]);
mkdirSync(work, { recursive: true });

const browser = await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const p = await browser.newPage({ viewport: { width: 320, height: 180 } });
p.setDefaultTimeout(300000);
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto((process.env.PHM_URL ?? 'http://localhost:8766/games/project-hail-mary/') + '?trailer=1&q=high&nobake');
await p.waitForFunction(() => window.__TRAILER__);

async function capture(id) {
  const X = window.__TRAILER__, T = X.THREE, imp = f => import(new URL('js/gfx/' + f, location.href).href);
  const [{ Diorama, parseSet, SETS }, { meanCol }, { rigFor }] = await Promise.all([imp('scene.js'), imp('dress.js'), imp('rig.js')]);
  const def = SETS[parseSet(id).name];
  if (def.open || def.vista) return null;
  X.app.clear();
  const d = new Diorama(X.st, id); await d.init();
  const k = d.kit, st = X.st, m = st.mood, rig = rigFor(d.mood, k);
  if (!rig) { d.dispose(); return null; }
  const col = (c, s = 1) => { const q = new T.Color(c); return [q.r * s, q.g * s, q.b * s]; };

  // average colour of a texture, and a coarse copy for sampling
  const thumbs = new Map();
  const thumb = t => {
    if (thumbs.has(t)) return thumbs.get(t);
    let out = null;
    try {
      const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0, n, n);
      const px = g.getImageData(0, 0, n, n).data, f = new Float32Array(n * n * 3), mean = [0, 0, 0];
      for (let i = 0; i < n * n; i++) for (let j = 0; j < 3; j++) { const v = (px[i * 4 + j] / 255) ** 2.2; f[i * 3 + j] = v; mean[j] += v / (n * n); }
      out = { mean, at: (u, v) => { u -= Math.floor(u); v -= Math.floor(v); if (t.flipY) v = 1 - v; const i = (Math.min(n - 1, v * n | 0) * n + Math.min(n - 1, u * n | 0)) * 3; return [f[i], f[i + 1], f[i + 2]]; } };
    } catch { /* unreadable */ }
    thumbs.set(t, out); return out;
  };

  // the volume to fill
  const [cx, cz] = d.centre;
  let lo, hi;
  if (k.bakeBox) [lo, hi] = k.bakeBox;
  else if (k.round) { const r = k.round; lo = [-r, 0.08, -r]; hi = [r, (k.ceil || 3.2) - 0.08, r]; }
  else if (k.room) { const { w, d: dd, h } = k.room, hw = Math.min(w / 2, 8); lo = [-hw + 0.08, 0.08, -dd / 2 + 0.08]; hi = [hw - 0.08, Math.min(h, 7) - 0.08, dd / 2 + 2.5]; }
  else { const r = Math.min(def.r || 6, 9); lo = [cx - r, 0.08, cz - r]; hi = [cx + r, 4, cz + r * 0.6]; }
  const box = new T.Box3(new T.Vector3(...lo), new T.Vector3(...hi)).expandByScalar(6);

  const tris = [];
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3(), nn = new T.Vector3(), M = new T.Matrix4(), I4 = new T.Matrix4();
  k.root.updateMatrixWorld(true);
  const visit = o => {
    if (!o.visible || o.userData.loose || o.name === 'decals') return;
    for (const ch of o.children) visit(ch);
    const mat = o.material, g = o.geometry;
    if (!o.isMesh || !mat || Array.isArray(mat) || mat.isShaderMaterial || (mat.transparent && mat.opacity < 0.5)) return;
    const P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv, C = g.attributes.color, AC = g.attributes.aCol, AM = g.attributes.aMat, idx = g.index;
    const key = o.userData.key || '', kind = key.split(':')[0];
    if (kind === 'glass' || kind === 'field' || kind === 'water') return;
    const th = mat.map && kind !== '' && kind !== 'pic' ? null : mat.map ? thumb(mat.map) : null;
    let base = [mat.color?.r ?? 0.5, mat.color?.g ?? 0.5, mat.color?.b ?? 0.5], emi = [0, 0, 0];
    if (key && kind !== 'pic') base = meanCol(key).toArray();
    else if (th && kind === 'pic') base = base.map((v, i) => v * th.mean[i]);
    if (mat.emissive && mat.emissiveIntensity > 0 && !(mat.userData.sheet)) emi = mat.emissive.toArray().map((v, i) => v * mat.emissiveIntensity * (mat.emissiveMap && th ? th.mean[i] : 1));
    if (mat.isMeshBasicMaterial) { emi = base.map((v, i) => v * (th ? th.mean[i] : 1)); base = [0.05, 0.05, 0.05]; }
    const U = mat.userData.U, metal = mat.metalness > 0.6 && !mat.metalnessMap ? 0.6 : 1;
    const flags = (mat.side === T.DoubleSide || AC ? 1 : 0) | (o.castShadow ? 0 : 2);
    const count = Math.min(g.drawRange.count, (idx ? idx.count : P.count) - g.drawRange.start), s0 = g.drawRange.start;
    const copies = o.isInstancedMesh ? Math.min(o.count, 200) : 1;
    for (let q = 0; q < copies; q++) {
      M.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(q, I4); M.multiply(I4); }
      for (let i = s0; i + 2 < s0 + count; i += 3) {
        const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(P, ia).applyMatrix4(M); b.fromBufferAttribute(P, ib).applyMatrix4(M); c.fromBufferAttribute(P, ic).applyMatrix4(M);
        if (!box.containsPoint(a) && !box.containsPoint(b) && !box.containsPoint(c) && a.distanceTo(b) < 6) continue;
        e1.subVectors(b, a).cross(e2.subVectors(c, a));
        if (N && e1.dot(nn.fromBufferAttribute(N, ia).transformDirection(M)) < 0) { const t = b.clone(); b.copy(c); c.copy(t); }
        let al = base, em = emi;
        if (AC) {
          const tint = AC.getW(ia) > 0.5 ? U.uTintC.value : U.uAll.value, gl = AM.getZ(ia) * U.uGlow.value, mt = AM.getY(ia) > 0.5 ? 0.6 : 1;
          al = [AC.getX(ia) * tint.r, AC.getY(ia) * tint.g, AC.getZ(ia) * tint.b];
          if (gl > 0.05) { em = al.map(v => v * gl); al = [0.1, 0.1, 0.1]; } else al = al.map(v => v * mt);
        } else if (th && UV && kind !== 'pic' && !mat.isMeshBasicMaterial) al = th.at((UV.getX(ia) + UV.getX(ib) + UV.getX(ic)) / 3, (UV.getY(ia) + UV.getY(ib) + UV.getY(ic)) / 3);
        else if (C && mat.vertexColors) al = [al[0] * C.getX(ia), al[1] * C.getY(ia), al[2] * C.getZ(ia)];
        tris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, Math.min(0.85, al[0] * metal), Math.min(0.85, al[1] * metal), Math.min(0.85, al[2] * metal), em[0], em[1], em[2], flags);
      }
    }
  };
  visit(k.root);
  // close the open side of the set, so that light comes back from where the fourth wall would be
  const quad = (A, B, C2, D, al) => { for (const t of [[A, B, C2], [A, C2, D]]) tris.push(...t[0], ...t[1], ...t[2], ...al, 0, 0, 0, 1 | 2 | 4); };
  if (!k.land && !rig.skyOpen && rig.sky < 0.5) {
    const [x0, , z0] = lo, [x1, y1, z1] = hi, z = z1 + 2.5, al = [0.3, 0.3, 0.32];
    quad([x0 - 3, -0.5, z], [x1 + 3, -0.5, z], [x1 + 3, y1 + 1, z], [x0 - 3, y1 + 1, z], al);
    if (!k.room) {
      quad([x0 - 3, y1 + 0.3, z0 - 3], [x1 + 3, y1 + 0.3, z0 - 3], [x1 + 3, y1 + 0.3, z], [x0 - 3, y1 + 0.3, z], al);
      quad([x0 - 3, -0.05, z0 - 3], [x1 + 3, -0.05, z0 - 3], [x1 + 3, -0.05, z], [x0 - 3, -0.05, z], [0.2, 0.2, 0.2]);
    }
  }

  const lights = [];
  const light = (pos, c2, range, radius, dir = [0, -1, 0], cone = -2, share = 1) => lights.push(...pos, ...c2, range, radius, ...dir, cone, share, 0);
  for (const l of k.lamps) light([l.x, l.y, l.z], col(l.c, (l.i || 20) * rig.lamp), (l.d || 12) * 1.3, 0.25, [0, -1, 0], -2, 1 - rig.live);
  const az = (d.yaw * 180 / Math.PI + (k.sunSide ?? rig.side)) * Math.PI / 180, el = rig.el * Math.PI / 180;
  const inside = (p, e = 0.4) => p.map((v, i) => Math.min(hi[i] - e, Math.max(lo[i] + e, v)));
  // broad overhead fixtures over the acting area, drawn toward the camera side
  if (rig.fill > 0) {
    const top = Math.min(hi[1] - 0.15, 4.5), w = Math.min(hi[0] - lo[0], 8), mx = (lo[0] + hi[0]) / 2, mz = Math.max(lo[2] + 1, Math.min(hi[2] - 0.6, cz + 0.8));
    const n = w > 5 ? 2 : 1, tint = col(rig.fillC || m.sunC, 1), power = rig.fill * top * top * 0.9 / n * 1.6;
    for (let i = 0; i < n; i++) light([mx + (n > 1 ? (i - 0.5) * w * 0.45 : 0), top, mz], tint.map(v => v * power), 14, 0.6, [0, -1, 0], -0.5, 1);
  }
  // a wide soft source beside the camera, on the side of the key, so that faces have shape
  if (rig.front > 0) {
    const dist = 3.2, p = inside([cx + Math.sin(az) * dist, 2.1, cz + Math.cos(az) * dist]), to = new T.Vector3(cx - p[0], 1.3 - p[1], cz - p[2]), len = Math.max(1, to.length()); to.normalize();
    light(p, col(rig.fillC || m.sunC, rig.front * len ** 1.6 * 1.6), 12, 0.7, to.toArray(), -0.2, 1);
  }
  for (const f of k.fixtures || []) light(f.p, col(f.c, f.i), f.d || 10, f.r ?? 0.3, f.dir || [0, -1, 0], f.cone ?? -2, 1);

  const sunD = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
  const size = hi.map((v, i) => v - lo[i]);
  let cell = 0.3; while (size.reduce((s, v) => s * Math.ceil(v / cell), 1) > 7000) cell *= 1.08;
  const n = size.map(v => Math.max(3, Math.round(v / cell) + 1));
  const pano = k.pano || [Math.min(hi[0] - 0.5, Math.max(lo[0] + 0.5, cx)), 1.6, Math.min(hi[2] - 0.5, Math.max(lo[2] + 0.5, cz + 0.4))];
  const spots = Object.values(k.spots).map(s => [s.x, (s.y || 0) + 1.3, s.z]);
  const head = [tris.length / 16, lights.length / 14, 0, 3, ...lo, 0, ...hi, 0, ...n, 12, ...sunD, 0.15, ...col(m.sunC, m.sunI * rig.key), rig.emit, ...col(m.sky, rig.sky), rig.bounce, ...col(m.gnd, rig.sky), 0, ...pano, 128];
  const all = new Float32Array(head.length + tris.length + lights.length); all.set(head); all.set(tris, head.length); all.set(lights, head.length + tris.length);
  const u8 = new Uint8Array(all.buffer); let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
  d.dispose();
  return { data: btoa(s), meta: { id, mood: d.mood, lo, hi, n, pano, spots, level: rig.level, cast: rig.cast, centre: [cx, 1.3, cz] } };
}

for (const id of [...ids].sort()) {
  if (!filter.test(id)) continue;
  const r = await p.evaluate(capture, id);
  if (!r) continue;
  const f = `${work}/${id.replace(/\+/g, '-')}`;
  writeFileSync(f + '.in', Buffer.from(r.data, 'base64')); writeFileSync(f + '.json', JSON.stringify(r.meta));
  console.log(id, r.meta.mood, r.meta.n.join('x'));
}
await browser.close();
