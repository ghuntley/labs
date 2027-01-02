// Writes clips in the format read by games/shrek-2/anim/motion.js.
import { MSIZE } from '../../../../games/shrek-2/anim/motion.js';

export function pack(clips) {
  const head = { clips: {} }, parts = []; let at = 0;
  for (const [name, c] of Object.entries(clips)) {
    const { fr, fps, ...meta } = c, n = fr.length, chunks = [];
    for (let ch = 0; ch < MSIZE; ch++) {
      let lo = Infinity, hi = -Infinity;
      for (const v of fr) { if (!Number.isFinite(v[ch])) throw new Error(`${name}: bad channel ${ch}`); lo = Math.min(lo, v[ch]); hi = Math.max(hi, v[ch]); }
      const h = Buffer.alloc(8);
      if (hi - lo < 0.004) { h.writeFloatLE((lo + hi) / 2, 0); h.writeFloatLE(0, 4); chunks.push(h); continue; }
      const sc = (hi - lo) / 255; h.writeFloatLE(lo, 0); h.writeFloatLE(sc, 4);
      const b = Buffer.alloc(n); let prev = 0;
      for (let i = 0; i < n; i++) { const q = Math.round((fr[i][ch] - lo) / sc); b[i] = (q - prev) & 255; prev = q; }
      chunks.push(h, b);
    }
    const buf = Buffer.concat(chunks); parts.push(buf);
    head.clips[name] = { ...meta, n, fps: +fps.toFixed(4), dur: +((meta.loop ? n : n - 1) / fps).toFixed(3), at };
    at += buf.length;
  }
  let js = Buffer.from(JSON.stringify(head)); if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 32)]);
  const pre = Buffer.alloc(8); pre.write('S2MO', 0, 'latin1'); pre.writeUInt32LE(js.length, 4);
  return Buffer.concat([pre, js, ...parts]);
}
