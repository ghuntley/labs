// Compiles the chapter scripts in this folder into games/wrinkle-in-time/story/.
//   node tests/wrinkle-in-time/story/compile.mjs
//
// Script format, one statement per line:
//   # 1 | Mrs. Whatsit | One-line summary
//   == id | Title of the scene
//   set <place> [look]          play <model> <mark> [yaw]       cast <who> <model> <mark> [pose] [yaw]
//   music <name>                follow <who...>                 opt <json>
//   talk                        ... lines and commands ...      end
//   <page> <who>:<mood>[/<note>] | text
//                               page may be 12-13. Every line is directed: <mood> is a key of
//                               ../voice/moods.json and <note> is the acting note for the voice.
//                               "calm, then angry" turns partway through; "then@Word" names the
//                               sentence where it turns. {laugh} {sigh} {gasp} {breath} {hm} {oh} {cough} are vocal
//                               sounds heard in the recording and hidden from subtitles.
//   ! <command> args...
//   ? prompt
//   * choice label
//     ...lines
//   end?
//   explore <goal>   ...   end
//     need <mark> | label   /   see <mark> | label   /   go <mark> | label   /   bark   ... done
//   game <engine> <id> | title
//     cfg <json>   tip <text>   pages 12-14   cue <0..1> <page> <who>:<mood> | text
//     ask <page> <who>:<mood> | question | right | wrong | wrong   end
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = new URL('./', import.meta.url);
const out = new URL('../../../games/wrinkle-in-time/story/', import.meta.url);

export const SPEAKERS = {
  n: '', meg: 'Meg', think: 'Meg', cw: 'Charles Wallace', cal: 'Calvin', mom: 'Mrs. Murry', dad: 'Mr. Murry',
  sandy: 'Sandy', dennys: 'Dennys', whatsit: 'Mrs. Whatsit', uriel: 'Mrs. Whatsit', who: 'Mrs. Who', which: 'Mrs. Which',
  medium: 'The Happy Medium', jenkins: 'Mr. Jenkins', porter: 'Miss Porter', girl: 'Classmate', red: 'The Man with Red Eyes',
  taken: 'Charles Wallace', it: 'IT', beast: 'Aunt Beast', tall: 'The Tallest Beast', mid: 'The Middle Beast', thin: 'A Thin Beast',
  matron: 'The Boy’s Mother', paperboy: 'The Paper Boy', clerk: 'The Man on the Bench', late: 'A Hurrying Man',
};

export const MOODS = JSON.parse(readFileSync(new URL('../voice/moods.json', here), 'utf8'));
export const SOUNDS = ['laugh', 'sigh', 'gasp', 'breath', 'hm', 'oh', 'cough', 'um'];
const LINE = /^(\d+)(?:-(\d+))?\s+([a-z]+):([a-z]+)(?:\/([^|]+?))?\s*\|\s*(.+)$/;
export const voiceId = (who, text) => createHash('sha1').update(who + '|' + text).digest('hex').slice(0, 10);
export const clean = t => t.replace(/\{[a-z]+\}\s*/g, '').replace(/\s+/g, ' ').trim();

export function parse(src, file = '?') {
  const rows = src.split('\n').map((t, i) => ({ t: t.trim(), i: i + 1 })).filter(r => r.t && !r.t.startsWith('//'));
  let k = 0; const ch = { scenes: [] }; let sc = null;
  const die = (r, m) => { throw new Error(`${file}:${r?.i}: ${m}: ${r?.t}`); };
  const line = (r, t = r.t) => {
    const m = LINE.exec(t); if (!m) die(r, 'bad line');
    if (!(m[3] in SPEAKERS)) die(r, 'unknown speaker');
    if (!(m[4] in MOODS)) die(r, 'unknown mood');
    const say = m[6].trim();
    for (const [, k] of say.matchAll(/\{([a-z]+)\}/g)) if (!SOUNDS.includes(k)) die(r, 'unknown sound');
    const o = { p: +m[1], w: m[3], m: m[4], t: clean(say), v: voiceId(m[3], say) };
    if (m[2]) o.q = +m[2];
    Object.defineProperty(o, 'dir', { value: { say, note: m[5]?.trim() || '' }, enumerable: false });
    return o;
  };
  const cmd = r => { const [c, ...a] = r.t.slice(1).trim().split(/\s+/); return { c, a }; };
  function block(stops) {
    const body = [];
    while (k < rows.length) {
      const r = rows[k];
      if (stops.some(s => (s instanceof RegExp ? s.test(r.t) : r.t === s))) return body;
      k++;
      if (r.t.startsWith('!')) body.push(cmd(r));
      else if (r.t.startsWith('?')) {
        const ch2 = { ask: r.t.slice(1).trim(), opts: [] };
        while (rows[k]?.t.startsWith('*')) {
          const label = rows[k++].t.slice(1).trim();
          ch2.opts.push({ label, body: block([/^\*/, 'end?']) });
        }
        if (rows[k]?.t !== 'end?') die(rows[k] || r, 'unterminated choice');
        k++; body.push(ch2);
      } else body.push(line(r));
    }
    die(rows[rows.length - 1], 'unterminated block');
  }
  while (k < rows.length) {
    const r = rows[k++]; const [w, ...a] = r.t.split(/\s+/); const rest = r.t.slice(w.length).trim();
    if (w === '#') { const [n, title, sub] = rest.split('|').map(s => s.trim()); Object.assign(ch, { n: +n, title, sub }); }
    else if (w === '==') { const [id, title] = rest.split('|').map(s => s.trim()); sc = { id, title, cast: [], steps: [], opt: {} }; ch.scenes.push(sc); }
    else if (!sc) die(r, 'outside a scene');
    else if (w === 'set') { sc.set = a[0]; sc.look = a[1] || 'default'; }
    else if (w === 'play') sc.play = { model: a[0], at: a[1], yaw: a[2] !== undefined ? +a[2] : undefined, pose: a[3] };
    else if (w === 'cast') sc.cast.push({ who: a[0], model: a[1], at: a[2], pose: a[3] || 'idle', yaw: a[4] !== undefined ? +a[4] : undefined });
    else if (w === 'music') sc.music = a[0];
    else if (w === 'follow') sc.follow = a;
    else if (w === 'lead') sc.lead = { who: a[0], path: a.slice(1) };
    else if (w === 'opt') Object.assign(sc.opt, JSON.parse(rest));
    else if (w === 'talk') sc.steps.push({ k: 'talk', body: block(['end']), ...(k++, {}) });
    else if (w === 'explore') {
      const st = { k: 'explore', goal: rest, spots: [], barks: [] };
      for (;;) {
        const q = rows[k++]; if (!q) die(r, 'unterminated explore');
        if (q.t === 'end') break;
        const [kw, ...b] = q.t.split(/\s+/);
        if (kw === 'bark') { st.barks.push(...block(['done'])); k++; continue; }
        if (!['need', 'see', 'go', 'then'].includes(kw)) die(q, 'bad spot');
        const [at, label] = b.join(' ').split('|').map(s => s.trim());
        st.spots.push({ kind: kw, at, label, body: block(['done']) }); k++;
      }
      sc.steps.push(st);
    } else if (w === 'game') {
      const [head, title] = rest.split('|').map(s => s.trim()); const [engine, id] = head.split(/\s+/);
      const st = { k: 'game', engine, id, title, cfg: {}, cues: [], asks: [] };
      for (;;) {
        const q = rows[k++]; if (!q) die(r, 'unterminated game');
        if (q.t === 'end') break;
        const [kw, ...b] = q.t.split(/\s+/); const tail = q.t.slice(kw.length).trim();
        if (kw === 'cfg') Object.assign(st.cfg, JSON.parse(tail));
        else if (kw === 'tip') st.tip = tail;
        else if (kw === 'pages') st.pages = b[0].split('-').map(Number);
        else if (kw === 'cue') { const l = line(q, tail.slice(b[0].length).trim()); l.at = +b[0]; st.cues.push(l); }
        else if (kw === 'ask') { const [h, qq, ...ans] = tail.split('|').map(s => s.trim()); if (ans.length < 2) die(q, 'ask needs answers'); const l = line(q, `${h} | ${qq}`); l.a = ans; st.asks.push(l); }
        else if (kw === 'words') (st.words ||= []).push(...tail.split('|').map(s => s.trim()));
        else die(q, 'bad game row');
      }
      sc.steps.push(st);
    } else die(r, 'unknown statement');
  }
  return ch;
}

export function* lines(ch) {
  function* walk(body, where) {
    for (const b of body) {
      if (b.t) yield { ...b, dir: b.dir, where };
      else if (b.opts) for (const o of b.opts) yield* walk(o.body, where + ' (choice)');
    }
  }
  for (const sc of ch.scenes) for (const st of sc.steps) {
    const at = `${ch.n}.${sc.id}`;
    if (st.k === 'talk') yield* walk(st.body, `${at} dialogue`);
    if (st.k === 'explore') {
      yield* walk(st.barks, `${at} overheard while exploring`);
      for (const s of st.spots) yield* walk(s.body, `${at} ${s.kind === 'see' ? 'optional' : 'objective'} “${s.label}”`);
    }
    if (st.k === 'game') yield* walk([...st.cues, ...st.asks], `${at} during “${st.title}”`);
  }
}

export function compileAll() {
  return readdirSync(here).filter(f => /^ch\d+\.txt$/.test(f)).sort().map(f => parse(readFileSync(new URL(f, here), 'utf8'), f));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = compileAll(); mkdirSync(out, { recursive: true });
  const head = '// Generated by tests/wrinkle-in-time/story/compile.mjs. Do not edit.\n';
  const seen = new Set(); let words = 0, count = 0; const voice = {};
  for (const ch of all) {
    writeFileSync(new URL(`ch${ch.n}.js`, out), `${head}export default ${JSON.stringify(ch)};\n`);
    const list = []; const ids = new Set();
    for (const l of lines(ch)) {
      for (let p = l.p; p <= (l.q || l.p); p++) seen.add(p);
      if (!ids.has(l.v)) { ids.add(l.v); list.push({ v: l.v, w: l.w, t: l.t, m: l.m, say: l.dir.say, note: l.dir.note }); words += l.t.split(/\s+/).length; count++; }
    }
    for (const sc of ch.scenes) for (const st of sc.steps) if (st.pages) for (let p = st.pages[0]; p <= (st.pages[1] || st.pages[0]); p++) seen.add(p);
    voice[ch.n] = list;
  }
  const index = all.map(c => ({ n: c.n, title: c.title, sub: c.sub, scenes: c.scenes.map(s => ({ id: s.id, title: s.title, set: s.set })) }));
  writeFileSync(new URL('index.js', out), `${head}export const SPEAKERS = ${JSON.stringify(SPEAKERS)};\nexport const CHAPTERS = ${JSON.stringify(index)};\n`);
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(voice));
  const missing = []; for (let p = 1; p <= 198; p++) if (!seen.has(p)) missing.push(p);
  console.log(`${all.length} chapters, ${count} lines, ${words} words (~${Math.round(words / 150)} min). Missing pages: ${missing.join(' ') || 'none'}`);
}
