// Halves the pictures whose fine detail nobody sees (roughness, glow, far scenery) and packs them tighter.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readGlb } from './kit.mjs';
import { jpeg } from '../engine/art/jpeg.mjs';
const [from, to] = process.argv.slice(2);
const size = (b) => { let o = 2; while (o < b.length) { const m = b[o + 1], l = b.readUInt16BE(o + 2); if (m >= 0xc0 && m <= 0xc2) return [b.readUInt16BE(o + 7), b.readUInt16BE(o + 5)]; o += 2 + l; } };
const hero = /^(g_chest|g_head|g_forearm|g_pauldron|k_|floor_c|floor_m)/;
for (const f of fs.readdirSync(from)) {
  const g = readGlb(`${from}/${f}`), d = g.doc;
  if (d.images) for (const m of d.materials) {
    const role = {};
    const set = (t, r) => { if (t) role[d.textures[t.index].source] = r; };
    set(m.pbrMetallicRoughness.baseColorTexture, 'C'); set(m.pbrMetallicRoughness.metallicRoughnessTexture, 'R'); set(m.normalTexture, 'N'); set(m.emissiveTexture, 'E');
    d.images.forEach((im, i) => {
      const b = g.views[im.bufferView], [w, h] = size(b), r = role[i];
      let k = 1;
      if (r === 'R') k = 0.5;
      if (r === 'E') k = /^g_(chest|head)/.test(f) ? 0.75 : 0.5;
      if ((r === 'C' || r === 'N') && !hero.test(f) && Math.max(w, h) >= 768) k = 0.75;
      if ((r === 'C' || r === 'N') && /^(drum|rubble|brazier|g_foot|g_thigh|g_upperarm)/.test(f)) k = 0.75;
      if (/^floor_o/.test(f) && r === 'C') k = 1;
      const W = Math.round(w * k / 8) * 8, H = Math.round(h * k / 8) * 8;
      const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', 'pipe:0', '-vf', `scale=${W}:${H}:flags=lanczos`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { input: b, maxBuffer: 1 << 26 });
      const q = { C: 86, N: 84, R: 80, E: 85 }[r];
      const out = Buffer.from(jpeg(raw, W, H, q));
      if (k < 1 || out.length < b.length * 0.9) g.views[im.bufferView] = out;
    });
  }
  g.save(`${to}/${f}`);
}
