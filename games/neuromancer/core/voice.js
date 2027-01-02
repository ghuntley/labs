// Voice packs: one file per chapter holding every spoken line as its own clip.
// Layout: 'NMV1', u32 header length, JSON header { key: [offset, bytes, ms] }, then the clips.
import { hashStr } from './util.js';
import { walk } from './script.js';
import { T } from './tuning.js';

export const VOICE_MAGIC = 0x31564d4e;

// Identity of a spoken step. The same words said by the same voice in one chapter share a clip.
export function voiceKey(s) {
  const kind = s.kind === 'choose' || s.t === 'choose' ? 'c' : s.title !== undefined ? 'n' : 's';
  const id = `${kind}${s.rep || ''}|${s.who || ''}|${s.title || ''}|${s.text}`;
  return hashStr(id).toString(36) + '.' + hashStr(id.length + id.slice(id.length >> 1) + id).toString(36);
}

// Every step of a chapter that has a voice, in reading order.
export function spokenSteps(ch) {
  const out = [];
  for (const sc of ch.scenes) {
    for (const l of sc.looks) out.push({ kind: 'look', sc: sc.id, who: '', title: l.title, text: l.text });
    const run = new Set();
    walk(sc.steps, st => {
      if (st.t === 'run') for (const l of st.lines) run.add(l);
      if (st.t === 'say') out.push({ kind: 'say', sc: sc.id, who: st.who, text: st.text, run: run.has(st), ...(st.rep ? { rep: st.rep } : {}) });
      else if (st.t === 'note') out.push({ kind: 'note', sc: sc.id, who: '', title: st.title, text: st.text });
      else if (st.t === 'choose' && st.text) out.push({ kind: 'choose', sc: sc.id, who: '', text: st.text });
    });
  }
  return out;
}

export function parseVoicePack(buf) {
  const dv = new DataView(buf);
  if (buf.byteLength < 8 || dv.getUint32(0, true) !== VOICE_MAGIC) throw new Error('bad voice pack');
  const n = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), base = 8 + n;
  const clips = new Map();
  for (const k in head) { const [o, len, ms] = head[k]; clips.set(k, { at: base + o, len, sec: ms / 1000 }); }
  const bytes = k => { const c = clips.get(k); return c && buf.slice(c.at, c.at + c.len); };
  return { clips, bytes, when: k => Promise.resolve(bytes(k)) };
}

// Reads a pack as it arrives, so that early lines can be heard before the rest is in.
// push(Uint8Array) returns the pack once its header is complete; end() settles whatever never came.
export function streamVoicePack() {
  let buf = new Uint8Array(65536), got = 0, pack = null, over = false; const waiting = new Map();
  const grow = n => { if (n <= buf.length) return; const b = new Uint8Array(Math.max(n, buf.length * 2)); b.set(buf.subarray(0, got)); buf = b; };
  const has = c => c && c.at + c.len <= got;
  const bytes = k => { const c = pack.clips.get(k); return has(c) ? buf.buffer.slice(c.at, c.at + c.len) : undefined; };
  const settle = () => { for (const [k, list] of waiting) if (over || has(pack.clips.get(k))) { waiting.delete(k); for (const f of list) f(bytes(k)); } };
  return {
    push(chunk) {
      grow(got + chunk.length); buf.set(chunk, got); got += chunk.length;
      if (!pack && got >= 8) {
        const dv = new DataView(buf.buffer);
        if (dv.getUint32(0, true) !== VOICE_MAGIC) throw new Error('bad voice pack');
        const n = dv.getUint32(4, true);
        if (got >= 8 + n) {
          const { clips } = parseVoicePack(buf.buffer.slice(0, 8 + n));
          let size = 8 + n; for (const c of clips.values()) size = Math.max(size, c.at + c.len);
          grow(size);
          pack = { clips, bytes, when: k => has(clips.get(k)) || over || !clips.has(k) ? Promise.resolve(bytes(k)) : new Promise(r => { if (!waiting.has(k)) waiting.set(k, []); waiting.get(k).push(r); }) };
        }
      }
      if (pack) settle();
      return pack;
    },
    end() { over = true; if (pack) settle(); return pack; },
    get complete() { return !!pack && [...pack.clips.values()].every(has); },
  };
}

// Where along a course each line starts, so that spoken lines follow one another.
// Returns the seconds the course should last and a start fraction per line.
export function paceLines(secs, courseSec) {
  const gap = T.voiceRunGapSec, lead = T.voiceRunLeadSec;
  const need = secs.reduce((a, s) => a + (s ? s + gap : 0), 0);
  const total = Math.max(courseSec, Math.min(courseSec * T.voiceRunStretch, lead + need + 0.5));
  const slack = Math.max(0, total - lead - need - 0.5), count = secs.filter(Boolean).length || 1;
  const spread = Math.min(slack / count, 6);
  let t = lead + Math.min(1, spread / 2);
  const at = secs.map(s => { const f = Math.min(0.97, t / total); if (s) t += s + gap + spread; return f; });
  return { total, at };
}

// Seconds a line stays up before moving on by itself.
export function holdFor(line, voiced) {
  if (voiced === undefined || voiced === null) return T.autoDelaySec + line.text.length / 22;
  return Math.max(T.voiceMinSec, voiced + T.voiceGapSec);
}

// Mouth movement for a clip: per frame, how far the jaw opens and how wide the lips spread, both 0..1.
export const MOUTH_HZ = 50;
export function mouthTrack(pcm, rate) {
  const n = Math.max(1, Math.round(rate / MOUTH_HZ)), len = Math.ceil(pcm.length / n), open = new Float32Array(len), wide = new Float32Array(len);
  for (let f = 0; f < len; f++) {
    let e = 0, d = 0; const a = f * n, b = Math.min(pcm.length, a + n);
    for (let i = a + 1; i < b; i++) { const x = pcm[i], y = x - pcm[i - 1]; e += x * x; d += y * y; }
    open[f] = Math.sqrt(e / n); wide[f] = e > 1e-9 ? Math.min(1, Math.sqrt(d / e) * rate / 24000) : 0;
  }
  const sorted = Float32Array.from(open).sort(), top = sorted[Math.floor((len - 1) * 0.92)] || 1;
  for (let f = 0; f < len; f++) {
    const v = Math.max(0, (open[f] / top - 0.12) / 0.88);
    // hissing consonants keep the teeth close
    open[f] = Math.min(1, v) ** 0.8 * (1 - 0.5 * Math.max(0, wide[f] - 0.5) * 2);
  }
  return { open, wide };
}
export function mouthAt(track, t, out = { open: 0, wide: 0 }) {
  const x = t * MOUTH_HZ, i = Math.floor(x);
  if (!track || i < 0 || i >= track.open.length) { out.open = out.wide = 0; return out; }
  const j = Math.min(track.open.length - 1, i + 1), k = x - i;
  out.open = track.open[i] + (track.open[j] - track.open[i]) * k; out.wide = track.wide[i] + (track.wide[j] - track.wide[i]) * k;
  return out;
}
