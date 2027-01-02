// Which lines are voiced, and how a line finds its recording.
import { walk } from './script.js';
import { MATCHES, ENCOUNTERS } from './campaign.js';
import { SALUTES } from './net.js';

/** Speakers named in the middle of a game. */
export const IN_PLAY = { 'Limiting Factor': 'ship', Gurgeh: 'gurgeh', Nicosar: 'nicosar', Yay: 'yay', Za: 'za', 'Flere-Imsaho': 'flere', Yomonul: 'yomonul', Bermoiya: 'bermoiya', Tounse: 'tounse', Ram: 'ram', Krowo: 'krowo', Traff: 'traff', Minister: 'minister', 'Vice-Admiral': 'admiral' };

/** FNV-1a over speaker and text. */
export function lineKey(who, text) {
  let h = 0x811c9dc5; const s = `${who || 'read'}|${text}`;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/** A quoted answer is spoken by Gurgeh when picked, unless he says it in the reply anyway. */
export function spokenChoice(o) {
  const m = /^"(.+)"$/.exec(o.text);
  return m && !o.then.some(b => b.k === 'say' && b.who === 'gurgeh') ? m[1] : null;
}

/** Every voiced line of a chapter: [speaker, text]. */
export function chapterLines(c) {
  const out = [], asks = [];
  for (const b of walk(c.beats)) {
    if (b.k === 'say') out.push([b.who || 'read', b.text]);
    else if (b.k === 'play' && b.kind === 'azad') for (const s of MATCHES[b.id].script || []) { if (s.say) out.push([IN_PLAY[s.who], s.say]); }
    else if (b.k === 'play' && b.kind === 'tac') for (const [w, t] of Object.values(ENCOUNTERS[b.id]?.lines || {})) out.push([IN_PLAY[w], t]);
    else if (b.k === 'choice') { asks.push(['read', b.text]); for (const o of b.opts) { const t = spokenChoice(o); if (t) asks.push(['gurgeh', t]); } }
  }
  return { lines: out, asks };
}
export const tableLines = () => SALUTES.map(t => ['table', t]);

/** Loudness envelope of a clip at `hz` frames a second, scaled to 0..1. */
export function envelope(pcm, sr, hz = 30) {
  const n = Math.max(1, Math.round(sr / hz)), out = new Float32Array(Math.ceil(pcm.length / n));
  let peak = 1e-4;
  for (let i = 0; i < out.length; i++) {
    let s = 0, c = 0; const end = Math.min(pcm.length, (i + 1) * n);
    for (let j = i * n; j < end; j += 4) { s += pcm[j] * pcm[j]; c++; }
    out[i] = Math.sqrt(s / Math.max(1, c)); if (out[i] > peak) peak = out[i];
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, out[i] / (peak * 0.7));
  return out;
}
