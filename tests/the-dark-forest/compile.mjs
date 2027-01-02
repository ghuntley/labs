// Compiles the chapter scripts in story/*.txt into games/the-dark-forest/js/story.js.
//   node tests/the-dark-forest/compile.mjs
//
//   ## Act | era line
//   # n | Title | Point of view | Blurb
//   @ mode set key=value ... | Goal
//   ; 1.3 1.4            scenes of the book this beat draws on (kept out of the game)
//   > {mood: direction} narration [turn] with a change of delivery
//   Speaker: {mood: direction} dialogue        Voice/Shown name: ... borrows a voice
//   ^ cue
//   ! id | label | lines joined by " // "      ? id | ... is optional
//   ~ 0.4 | lines                              spoken at that share of progress
//   * {mood} question   + right answer | reply   - wrong answer | reply
//   % Title | {mood: direction} archive note
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = new URL('./story/', import.meta.url);
const out = new URL('../../games/the-dark-forest/js/story.js', import.meta.url);

// `{mood: direction}` before a line directs the voice actor; it never reaches the subtitles.
const WHO = /^([A-Z][\w .'-]{0,24})(?:\/([A-Z][\w .'-]{0,28}))?:\s+(.*)$/;

export function compile(full = false) {
  const direct = (o, t, err) => {
    const m = /^\{([a-z]+)(?::\s*([^}]*))?\}\s*(.*)$/.exec(t);
    let body = t;
    if (m) { body = m[3]; o.m = m[1]; if (full && m[2]) o.d = m[2].trim(); } else if (t.startsWith('{')) err('bad direction');
    // `[turn]` inside a line marks a change of delivery from there on
    o.t = body.replace(/\s*\[[^\]]*\]\s*/g, ' ').trim();
    if (full && body.includes('[')) o.x = body;
    return o;
  };
  const acts = [], eras = [], chapters = [];
  let ch, beat, choice, phase;
  const push = l => (phase === 'intro' ? beat.intro : beat.outro).push(l);
  for (const f of readdirSync(dir).filter(f => /^act\d+\.txt$/.test(f)).sort()) {
    readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((raw, i) => {
      const s = raw.trim();
      if (!s) return;
      const err = m => { throw new Error(`${f}:${i + 1}: ${m}: ${s}`); };
      const line = s => {
        s = s.trim();
        if (s.startsWith('^')) return { fx: s.slice(1).trim() };
        if (s.startsWith('>')) return direct({}, s.slice(1).trim(), err);
        const m = WHO.exec(s);
        if (!m) return direct({}, s, err);
        return direct(m[2] ? { w: m[2], v0: m[1] } : { w: m[1] }, m[3], err);
      };
      const lines = s => (s ? s.split(' // ').map(line).filter(l => l.fx || l.t) : []);
      const val = v => (/^-?\d*\.?\d+$/.test(v) ? Number(v) : v.includes(',') ? v.split(',') : v);
      const parts = t => (t + ' ').split(' | ').map(x => x.trim());
      const c = s[0], rest = s.slice(1).trim();
      if (s.startsWith('## ')) { const [a, e] = parts(s.slice(3)); acts.push(a); eras.push(e || ''); return; }
      if (c === ';') { if (full) (beat.src ||= []).push(...rest.split(/\s+/)); return; }
      if (c === '#') {
        const [n, title, pov, blurb] = parts(rest);
        if (+n !== chapters.length + 1 || !blurb) err('chapter');
        ch = { n: +n, title, pov, blurb, act: acts.length - 1, beats: [], notes: [] };
        chapters.push(ch); beat = null; choice = null; return;
      }
      if (c === '@') {
        const [head, goal] = parts(rest);
        if (!goal) err('goal');
        const [mode, set, ...kv] = head.split(/\s+/);
        const o = {};
        for (const p of kv) { const [k, v] = p.split('='); if (v === undefined) err('bad option'); o[k] = val(v); }
        for (const k of ['cast', 'props']) if (typeof o[k] === 'string') o[k] = [o[k]];
        beat = { mode, set, o, goal, intro: [], tasks: [], radio: [], outro: [] };
        ch.beats.push(beat); phase = 'intro'; choice = null; return;
      }
      if (!beat) err('outside a beat');
      if (c === '%') {
        const [title, text] = parts(rest); if (!text) err('note');
        const d = direct({}, text, err); ch.notes.push({ title, text: d.t, b: ch.beats.length - 1, ...(full ? { m: d.m, d: d.d, x: d.x } : {}) }); return;
      }
      if (c === '!' || c === '?') {
        const [id, label, res] = parts(rest);
        if (!label) err('task');
        if (beat.outro.length) { // lines between tasks belong after the previous task
          const prev = beat.tasks.filter(t => !t.opt).at(-1);
          if (prev) prev.after.push(...beat.outro); else beat.intro.push(...beat.outro);
          beat.outro = [];
        }
        const t = { id, label, say: lines(res), after: [] };
        if (c === '?') t.opt = 1;
        beat.tasks.push(t); phase = 'play'; choice = null; return;
      }
      if (c === '~') { const [at, ...r] = parts(rest); beat.radio.push({ at: +at, say: lines(r.join(' | ')) }); return; }
      if (c === '*') {
        const m = WHO.exec(rest), d = direct({}, m ? m[3] : rest, err);
        choice = { ...(m ? (m[2] ? { w: m[2], v0: m[1] } : { w: m[1] }) : {}), q: d.t, a: [] };
        if (d.m) choice.m = d.m; if (d.d) choice.d = d.d; if (d.x) choice.x = d.x;
        push(choice); return;
      }
      if (c === '+' || c === '-') {
        if (!choice) err('answer without question');
        const [t, r] = parts(rest);
        choice.a.push(c === '+' ? { t, ok: 1, r: lines(r) } : { t, r: lines(r) });
        return;
      }
      choice = null;
      if (c === '>' || c === '^' || WHO.test(s)) { push(line(s)); return; }
      err('unparsed');
    });
  }
  for (const ch of chapters) for (const b of ch.beats) {
    for (const t of b.tasks) if (!t.after.length) delete t.after;
    if (!b.radio.length) delete b.radio;
  }
  return { acts, eras, chapters };
}

export const source = () => '// Generated by tests/the-dark-forest/compile.mjs from the chapter scripts.\n' +
  `const S = ${JSON.stringify(compile())};\nexport const ACTS = S.acts, ERAS = S.eras, CHAPTERS = S.chapters;\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(out, source()); console.log('wrote story.js'); }
