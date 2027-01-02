// Optional size pass for exported GLBs. Folds flat-coloured materials into a few shared ones, drops UVs from
// untextured materials and stores normals as bytes.
// Positions stay float, so node transforms are untouched.
// Needs: npm i --prefix /tmp/gt @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// GLTF_TOOLS=/tmp/gt node pack.mjs file.glb
import { createRequire } from 'node:module';
import { statSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
const req = createRequire((process.env.GLTF_TOOLS || '/tmp/gt') + '/');
const { NodeIO, Logger } = req('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = req('@gltf-transform/extensions');
const { weld, prune, quantize, reorder, joinPrimitives } = req('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await import(req.resolve('meshoptimizer'));
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
// Materials that views look up by name stay separate.
const KEEP = /^(lib_|keep_|glow_(dome|candle|lens)|.*(exscreen|bugcore|bar_r|bar_b|club_|headlamp|taillamp))/;

function png(w, h, rgb) {
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)) >>> 0, 8 + d.length); return b; };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const strength = m => m.getExtension('KHR_materials_emissive_strength')?.getEmissiveStrength() ?? 1;
const glows = m => m.getEmissiveFactor().some(v => v > 0);
const flat = m => m && !KEEP.test(m.getName()) && !m.getBaseColorTexture() && !m.getEmissiveTexture() && !m.getNormalTexture() && m.getAlphaMode() === 'OPAQUE' && !Object.keys(m.getExtras()).length;

// One palette texture serves every folded material: base colour, roughness/metal and emission per swatch.
function fold(doc) {
  const root = doc.getRoot(), mats = root.listMaterials().filter(flat);
  if (mats.length < 4) return;
  const N = 16, C = 4, S = N * C, base = Buffer.alloc(S * S * 4), orm = Buffer.alloc(S * S * 4), em = Buffer.alloc(S * S * 4);
  const kmax = Math.max(1, ...mats.filter(glows).map(strength)), srgb = v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  const slot = new Map();
  mats.slice(0, N * N).forEach((m, i) => {
    const cx = i % N, cy = (i / N) | 0, b = m.getBaseColorFactor(), e = m.getEmissiveFactor().map(v => v * strength(m) / kmax);
    const B = [srgb(b[0]), srgb(b[1]), srgb(b[2]), 255], O = [255, Math.round(m.getRoughnessFactor() * 255), Math.round(m.getMetallicFactor() * 255), 255], E = [srgb(e[0]), srgb(e[1]), srgb(e[2]), 255];
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const o = ((cy * C + y) * S + cx * C + x) * 4; base.set(B, o); orm.set(O, o); em.set(E, o); }
    slot.set(m, [(cx + 0.5) / N, (cy + 0.5) / N]);
  });
  const tex = (n, d) => doc.createTexture(n).setImage(png(S, S, d)).setMimeType('image/png');
  const tb = tex('pal', base), to = tex('pal_orm', orm), te = tex('pal_em', em), shared = {};
  const pick = m => {
    const g = glows(m), d = m.getDoubleSided(), k = (g ? 'glow_pal' : 'pal') + (d ? '2' : '');
    if (!shared[k]) {
      const s = shared[k] = doc.createMaterial(k).setBaseColorTexture(tb).setMetallicRoughnessTexture(to).setRoughnessFactor(1).setMetallicFactor(1).setDoubleSided(d);
      s.getBaseColorTextureInfo().setMinFilter(9728).setMagFilter(9728); s.getMetallicRoughnessTextureInfo().setMinFilter(9728).setMagFilter(9728);
      if (g) { s.setEmissiveTexture(te).setEmissiveFactor([1, 1, 1]); s.getEmissiveTextureInfo().setMinFilter(9728).setMagFilter(9728); const ext = mats.map(x => x.getExtension('KHR_materials_emissive_strength')).find(Boolean); if (ext) s.setExtension('KHR_materials_emissive_strength', ext.clone().setEmissiveStrength(kmax)); }
    }
    return shared[k];
  };
  const buf = root.listBuffers()[0];
  for (const mesh of root.listMeshes()) {
    const groups = new Map();
    for (const p of mesh.listPrimitives()) {
      const m = p.getMaterial(), uv = slot.get(m); if (!uv) continue;
      const n = p.getAttribute('POSITION').getCount(), a = new Float32Array(n * 2); for (let i = 0; i < n; i++) a.set(uv, i * 2);
      for (const s of p.listSemantics()) if (s !== 'POSITION' && s !== 'NORMAL') p.setAttribute(s, null);
      p.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(a).setBuffer(buf));
      const s = pick(m); p.setMaterial(s); if (!groups.has(s)) groups.set(s, []); groups.get(s).push(p);
    }
    for (const list of groups.values()) if (list.length > 1) { const j = joinPrimitives(list); for (const p of list) { mesh.removePrimitive(p); p.dispose(); } mesh.addPrimitive(j); }
  }
}

for (const f of process.argv.slice(2)) {
  const before = statSync(f).size, doc = await io.read(f); doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  if (!process.env.NOFOLD) fold(doc);
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const m = p.getMaterial();
    if (m && !m.getName().startsWith('lib_') && !m.getBaseColorTexture() && !m.getEmissiveTexture() && !m.getExtras().surf) p.setAttribute('TEXCOORD_0', null);
    else { const uv = p.getAttribute('TEXCOORD_0'), q = /^(kit_|gear)/.test(m?.getExtras().surf || '') ? 4096 : 512; if (uv) { const a = uv.getArray(); for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * q) / q; } }
  }
  await doc.transform(prune({ keepLeaves: true, keepAttributes: true, keepExtras: true, keepSolidTextures: true }), weld(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^NORMAL$/, quantizeNormal: 8, cleanup: true }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(f, doc);
  console.log(`packed ${f.split('/').pop()} ${before >> 10} -> ${statSync(f).size >> 10} KiB`);
}
