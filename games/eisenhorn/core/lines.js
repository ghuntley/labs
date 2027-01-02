// Every piece of story text that is spoken aloud, in a stable order.
// Shared by the voice baker (tests/eisenhorn/voice) and the player.
import { steps } from './campaign.js';

// Returns [{ key, kind, who, text, beat }] for one beat.
// `who` is the named speaker of a dialogue line, or '' when the baker decides.
export function beatLines(b, i) {
  const out = [];
  const add = (key, kind, text, who = '', extra) => { if (text) out.push({ key: `${i}.${key}`, kind, who, text, beat: i, ...extra }); };
  for (const st of steps(b)) {
    if (st === 'pre' || st === 'mid' || st === 'post') b[st].forEach(([w, t], k) => add(`${st}${k}`, w ? 'say' : 'narr', t, w));
    else if (st === 'choice') { add('c', 'choice', b.choice.q); b.choice.o.forEach((o, k) => { add(`c${k}a`, 'option', o.a, '', { side: o.k }); add(`c${k}r`, 'outcome', o.r, '', { side: o.k }); }); }
    else if (st === 'deduce') b.qs.forEach((q, k) => { add(`q${k}`, 'ask', q.q); add(`q${k}w`, 'why', q.why); });
    else if (st === 'probe') b.levers.forEach((l, k) => { add(`l${k}a`, 'lever', l.a, '', { lever: l.k }); add(`l${k}r`, 'reply', l.r, '', { lever: l.k }); });
    else (b.clues || []).forEach((c, k) => add(`k${k}`, b.type === 'rite' ? 'rite' : 'clue', c.d, '', { title: c.t, prop: c.p }));
  }
  return out;
}
export const chapterLines = ch => ch.beats.flatMap(beatLines);

// A chapter's voice pack: u32 header length, JSON cues { key: [offset, bytes, seconds, marks?] }, then MP3 clips.
// marks: [[seconds, speaker], ...] for clips with more than one voice.
export function parseVoice(buf) {
  const n = new DataView(buf).getUint32(0, true);
  const cues = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  return { cues, clip: k => buf.slice(4 + n + cues[k][0], 4 + n + cues[k][0] + cues[k][1]) };
}
