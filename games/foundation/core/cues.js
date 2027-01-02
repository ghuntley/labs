// Splits Chronicle text into the pieces one voice speaks at a time.
// Shared by the voice builder (tests/foundation/voice) and the player.

import { PIECES } from './pieces.js';

const words = s => (s.match(/[A-Za-z0-9]+/g) || []).length;

// Returns [{ t, q, a, b, who? }]: t is the spoken text, q marks a quotation and
// [a, b) is its span in the source. `whole` keeps a character's line in one piece.
export function segments(src, whole = false) {
  if (whole || !src.includes('"')) return [{ t: src, q: whole, a: 0, b: src.length }];
  const out = [];
  let from = 0, who = '';
  const tag = /^([A-Z][A-Za-z' -]{1,20}): "/.exec(src);
  if (tag) { who = tag[1]; from = tag[0].length - 1; }
  const narr = (a, b) => { const t = src.slice(a, b); if (words(t)) out.push({ t: t.trim(), q: false, a, b }); };
  for (const m of src.matchAll(/"([^"]+)"/g)) {
    const inner = m[1], a = m.index, b = a + m[0].length;
    // A word or two quoted inside a sentence belongs to the narrator.
    if (a > 0 && words(inner) <= 2 && !/[.!?,]$/.test(inner)) continue;
    narr(from, a);
    out.push(who && !out.length ? { t: inner, q: true, a, b, who } : { t: inner, q: true, a, b });
    from = b;
  }
  narr(from, src.length);
  return out;
}

// Break a long line into captions of a couple of rows, at sentence ends where possible.
// Returns [{ t, end }] with `end` the share of the line spoken by the close of each.
export function captions(src, max = 120) {
  const bits = [];
  for (const s of src.trim().replace(/([.!?;:]["')]?)\s+(?=[^a-z])/g, '$1\n').split('\n')) {
    let rest = s;
    while (rest.length > max) {
      const n = Math.ceil(rest.length / max), aim = rest.length / n;
      let cut = -1, best = Infinity;
      for (let i = rest.indexOf(' '); i > 0 && i <= max; i = rest.indexOf(' ', i + 1)) {
        const d = Math.abs(i - aim) - (/[,;—]/.test(rest[i - 1]) ? aim * 0.35 : 0);
        if (d < best) { best = d; cut = i; }
      }
      if (cut < 0) break;
      bits.push(rest.slice(0, cut)); rest = rest.slice(cut + 1);
    }
    if (rest) bits.push(rest);
  }
  const out = [];
  for (const b of bits) { const l = out.at(-1); if (l && l.length + 1 + b.length <= max) out[out.length - 1] = l + ' ' + b; else out.push(b); }
  if (!out.length) out.push(src);
  const total = out.reduce((a, b) => a + b.length, 0) || 1;
  let at = 0;
  return out.map(t => ({ t, end: (at += t.length) / total }));
}
export const captionAt = (list, p) => (list.find(c => p < c.end) || list.at(-1)).t;

// Every voiced item of a beat, in reading order. Of a choice only its speech is voiced.
export function beatItems(beat) {
  const items = beat.lines.map((l, i) => ({ k: 'l' + i, src: l.t, who: l.who, segs: segments(l.t, !!l.who) }));
  if (beat.task) items.push({ k: 't', src: beat.task.text, segs: segments(beat.task.text) });
  if (beat.ask) items.push({ k: 'a', src: beat.ask, segs: segments(beat.ask) });
  beat.choices.forEach((c, i) => {
    const q = segments(c.t).filter(s => s.q);
    if (q.length) items.push({ k: 'c' + i, src: c.t, segs: q });
    items.push({ k: 'r' + i, src: c.r, segs: segments(c.r) });
  });
  return items;
}

// The examinable details of a beat, voiced when opened.
export const detailItems = beat => beat.details.map((d, i) => ({ k: 'd' + i, src: d.d, title: d.t, segs: segments(d.d) }));

// What the narrator says once a task is done.
export function taskLine(t, sectors, acts) {
  if (t.kind === 'play') return PIECES[t.piece].done;
  if (t.kind === 'guess') return `Seldon's figure is ${t.target}%.`;
  if (t.kind === 'proj') return t.note;
  if (t.kind === 'act') return ACT_DONE[acts[t.act].id] || `${acts[t.act].name}: ${sectors[t.ids[0]].name}. The currents of history shift.`;
  if (t.ids.length === 1) return `${sectors[t.ids[0]].name}. ${sectors[t.ids[0]].blurb}`;
  const n = t.ids.map(i => sectors[i].name);
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}.` : n[0] + '.';
}
const ACT_DONE = {
  enlighten: 'Word passes quietly from temple to temple. The priesthood of Anacreon is ready.',
  trade: 'The holds fill with tin, and the road to Askone lies open.',
  embargo: 'The trade ships turn for home. Korell is left to wait in the cold.',
};

export const EPILOGUE = {
  1: 'Seldon\'s exiles sail for Terminus. The Plan has begun, and a second Foundation waits unseen at Star\'s End.',
  2: 'The balance of power holds. Terminus survives its first crisis without a fleet of its own.',
  3: 'Spiritual power has mastered the temporal. Nine hundred and twenty years of the Plan remain.',
  4: 'Askone is open. Where priests could not go, traders will.',
  5: 'The most unfought war on record ends in Korell\'s surrender. The rest of the millennium is unwritten.',
};
export const VERDICTS = ['', 'The Plan bends, but holds. History will remember a rougher road.', 'A steady hand. Most of what you chose, history chose too.', 'You walked the narrow path Seldon foresaw.'];
export const blurb = part => part.blurb.replace(/^(c\. )?[\d,]+ [GF]\.E\. /, '');

// Lines the narrator speaks over the self-running Galaxy: [mood, text].
export const GALAXY_LINES = {
  open: ['epic', 'The exiles have landed on Terminus. Guide the Foundation through a thousand years of night.'],
  resume: ['calm', 'Welcome back, Speaker. History waited for you.'],
  beyond: ['wonder', 'The Chronicle ends here. From this year on, history is yours to guide.'],
  joined: ['warm', 'You take your seat in the Convocation, in a history already under way.'],
  again: ['grave', 'A new age. The exiles land on Terminus once more.'],
  anacreon: ['ominous', 'The governor of Anacreon crowns himself king.'],
  daribow: ['grave', 'Daribow breaks away. Terminus is cut off from the Empire.'],
  won0: ['triumph', 'The crisis is overcome.'],
  won1: ['triumph', 'The Plan holds. This crisis has passed.'],
  won2: ['warm', 'History bends our way. The crisis is behind us.'],
  lost0: ['sad', 'The Plan deviates. This crisis has gone against us.'],
  lost1: ['grave', 'We chose wrongly. The road ahead grows darker.'],
  sack: ['sad', 'The Great Sack of Trantor. Forty billion lives\' inheritance burns, and the metal world falls silent.'],
  empire: ['grave', 'The last province of the Galactic Empire goes dark.'],
  mutant: ['fear', 'An unforeseeable conqueror has risen. The Plan cannot see this mind.'],
  mutantEnd: ['calm', 'The conqueror is gone. The Union of Worlds splinters, and the Plan resumes.'],
  trantor: ['triumph', 'Trantor receives the Foundation. The centre and the rim are joined.'],
  second: ['triumph', 'The Second Galactic Empire is proclaimed. The long night is over.'],
  night: ['sad', 'The age closes, and the long night continues.'],
  renew: ['warm', 'A renewal of the Second Empire sweeps away six centuries of habit.'],
};
