// Gapless streaming of long audio. Only a few seconds ahead of the playhead are held as PCM;
// chunks of every layer are scheduled back to back on the audio clock.
import { RATE, resampler } from './codec.js';

const blank = (ch, n) => { const o = []; for (let c = 0; c < ch; c++) o.push(new Float32Array(n)); return o; };

export function toBuffer(ctx, chans, rate = RATE) {
  const b = ctx.createBuffer(chans.length, Math.max(1, chans[0].length), rate);
  chans.forEach((d, c) => { if (b.copyToChannel) b.copyToChannel(d, c); else b.getChannelData(c).set(d); });
  return b;
}

const SEAM = 960;   // 20 ms crossfade over the loop point, hiding the codec's small mismatch between the two ends

// Reads [start, start+len) of a stream forever (or once), beginning `offset` samples in.
// Loops are stored with audio past their end, which is blended into the restart.
export function reader(codec, S, start, len, offset = 0, loop = true) {
  let pos = Math.max(0, Math.min(len - 1, offset)), cur = codec.cursor(S, start + pos), ended = false, tail = null, tw = 0;
  const xf = loop && len > SEAM * 8 && (S.length == null || start + len + SEAM <= S.length) ? SEAM : 0;
  const pull = n => {
    const out = blank(S.ch, n); let w = 0;
    while (w < n && !ended) {
      const k = Math.min(n - w, len - pos), got = cur.read(out, w, k);
      if (tail) {
        const m = Math.min(got, xf - tw);
        for (let c = 0; c < S.ch; c++) for (let i = 0; i < m; i++) { const a = (tw + i) / xf; out[c][w + i] = tail[c][tw + i] * (1 - a) + out[c][w + i] * a; }
        if ((tw += m) >= xf) tail = null;
      }
      w += k; pos += k;
      if (pos >= len || got < k) {
        if (!loop || (!got && pos === k)) { ended = true; break; }
        if (xf && got === k) { tail = blank(S.ch, xf); tw = 0; if (cur.read(tail, 0, xf) < xf) tail = null; }
        cur.close(); pos = 0; cur = codec.cursor(S, start);
      }
    }
    return out;
  };
  pull.close = () => { ended = true; cur.close(); };
  return pull;
}

// o: {layers: [startSec], len, offset, loop, dest: [AudioNode per layer], at, chunk, ahead, slice}
export function createStream(ctx, codec, S, o) {
  const rate = ctx.sampleRate, len = Math.round(o.len * RATE), loop = o.loop !== false;
  const off = Math.round((o.offset || 0) * RATE) % len;
  const chunk = Math.round((o.chunk || 1) * rate), ahead = o.ahead || 3, slice = Math.round((o.slice || 0.25) * rate);
  const total = loop ? Infinity : Math.floor((len - off) * rate / RATE);
  const readers = o.layers.map(s => reader(codec, S, Math.round(s * RATE), len, off, loop));
  const next = readers.map(r => resampler(r, S.ch, RATE, rate));
  let last = ctx.currentTime, t0 = o.at ?? ctx.currentTime + 0.03, sent = 0, fill = null, filled = 0, stopAt = Infinity, dead = false;
  const live = new Set();

  function emit() {
    const when = t0 + sent / rate;
    fill.forEach((ch, i) => {
      const s = ctx.createBufferSource(); s.buffer = toBuffer(ctx, ch, rate); s.connect(o.dest[i]);
      s.onended = () => { live.delete(s); s.disconnect(); };
      s.start(when); live.add(s);
    });
    sent += filled; fill = null; filled = 0;
  }
  const st = {
    get t0() { return t0 - off / RATE; },
    get done() { return dead || (sent >= total && ctx.currentTime >= t0 + sent / rate); },
    get bytes() { return (live.size * chunk + (fill ? fill.length * chunk : 0)) * S.ch * 4; },
    // Decode a little more. Returns true while the stream is alive.
    pump(all) {
      if (dead) return false;
      const now = ctx.currentTime;
      if (now > stopAt) { st.kill(); return false; }
      let when = t0 + sent / rate;
      if (when < now && sent > 0 && sent < total) { t0 += now + 0.05 - when; when = now + 0.05; st.late++; }   // stalled: carry on from here
      // Work in proportion to the time passed, so throttled timers still keep up.
      let budget = all || when - now < 0.5 ? Infinity : Math.max(slice, (now - last) * 2 * rate); last = now;
      while (budget > 0 && sent < total && when - now < ahead && when < stopAt) {
        const n = Math.min(chunk, total - sent);
        if (!fill) fill = next.map(() => blank(S.ch, n));
        const k = Math.min(n - filled, slice);
        next.forEach((f, i) => f(k).forEach((d, c) => fill[i][c].set(d, filled)));
        filled += k; budget -= k;
        if (filled >= n) { emit(); when = t0 + sent / rate; }
        if (!all && when - now >= 1 && budget === Infinity) break;
      }
      return true;
    },
    stop(fade = 0) { stopAt = Math.min(stopAt, ctx.currentTime + fade + 0.05); if (fade <= 0) st.kill(); },
    kill() {
      if (dead) return; dead = true; fill = null;
      for (const s of live) { s.onended = null; try { s.stop(); } catch { /* not started */ } s.disconnect(); }
      live.clear(); readers.forEach(r => r.close());
    },
    late: 0,
  };
  return st;
}
