// Compiles the chapter scripts in this folder into games/recursion/story/.
//   node tests/recursion/story/compile.mjs [lines.json]
//
// One statement per line:
//   # 1 | Title | Book One | One-line summary
//   == id | Scene title | November 2, 2018
//   set <place> [look]     play <who>[/<look>] <mark> [pose]     cast <who>[/<look>] <mark> [pose] [echo]
//   music <name>           follow <who...>                       opt <json>
//   talk ... end
//   <page>[-<page>] <who>[@fx]:<mood>[/<note>] | text
//       fx: phone, radio, tv, intercom, echo (a remembered voice), inner (a thought)
//       {laugh} {sigh} {gasp} {breath} {hm} {cough} {um} are heard and hidden from subtitles.
//   ! <command> args...   (go walks, put cuts straight to a mark, stay keeps a speaker at a distance,
//                          look turns the camera to the landmark of the set)
//   ? prompt   * label   ...   end?
//   explore <goal> ... end
//     need|see|go|then <mark>[@echo|@live] | label [| clue text]   ... done
//     bark ... done
//   game <engine> <id> | title ... end
//     cfg <json>   tip <text>   pages 12-14   cue <0..1> <line>
//     ask <line> | right | wrong | wrong          (deduce, sort)
//     bit <label> [| <line>]                       (a true fragment)
//     fake <label>                                 (an intrusion)
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = new URL('./', import.meta.url);
const out = new URL('../../../games/recursion/story/', import.meta.url);

export const SPEAKERS = {
  n: '', barry: 'Barry', helena: 'Helena', slade: 'Marcus Slade', stranger: 'The stranger', ann: 'Ann Voss Peters', dad: 'Dad',
  jee: 'Jee-woon', julia: 'Julia', gwen: 'Gwen', joe: 'Joe Behrman', franny: 'Franny Behrman', raj: 'Rajesh', sergei: 'Sergei',
  lenore: 'Lenore', rachel: 'Rachel', reed: 'Reed', wilson: 'Dr. Wilson', vince: 'Vince', tonya: 'Tonya', amor: 'Amor',
  meg: 'Meghan', megan: 'Meghan', dorothy: 'Dorothy', bmom: 'Barry’s mother', shaw: 'John Shaw', timoney: 'Timoney',
  albert: 'Albert Kinney', jessica: 'Jessica', alonzo: 'Alonzo', anchor: 'News anchor', comp: 'Computer', guard: 'Night watchman',
  cop: 'Officer', oldman: 'Conductor', guest: 'Hotel guest', carla: 'Carla', chief: 'Fire lieutenant', disp: 'Dispatch',
  expert: 'Expert on TV', clerk: 'Receptionist', man: 'Hotel guest', courier: 'Courier', soldier: 'Strike team', pilot: 'Pilot',
  alert: 'Emergency alert',
};
export const MOODS = JSON.parse(readFileSync(new URL('../voice/moods.json', here), 'utf8'));
export const SOUNDS = ['laugh', 'sigh', 'gasp', 'breath', 'hm', 'cough', 'um'];
export const FX = ['phone', 'radio', 'tv', 'intercom', 'echo', 'inner'];
export const ENGINES = ['deduce', 'map', 'run', 'sneak', 'hold', 'sort'];
const LINE = /^(\d+)(?:-(\d+))?\s+([a-z]+)(?:@([a-z]+))?:([a-z]+)(?:\/([^|]+?))?\s*\|\s*(.+)$/;
export const voiceId = (who, fx, text) => createHash('sha1').update(`${who}|${fx || ''}|${text}`).digest('hex').slice(0, 10);
export const clean = t => t.replace(/\{[a-z]+\}\s*/g, '').replace(/\s+/g, ' ').trim();
// Pages of the printed edition that carry story.
export const STORY_PAGES = [[3, 97], [101, 157], [161, 191], [195, 240], [243, 316], [319, 326]];

export function parse(src, file = '?') {
  const rows = src.split('\n').map((t, i) => ({ t: t.trim(), i: i + 1 })).filter(r => r.t && !r.t.startsWith('//'));
  let k = 0; const ch = { scenes: [] }; let sc = null;
  const die = (r, m) => { throw new Error(`${file}:${r?.i}: ${m}: ${r?.t}`); };
  const line = (r, t = r.t) => {
    const m = LINE.exec(t); if (!m) die(r, 'bad line');
    if (!(m[3] in SPEAKERS)) die(r, 'unknown speaker');
    if (m[4] && !FX.includes(m[4])) die(r, 'unknown fx');
    if (!(m[5] in MOODS)) die(r, 'unknown mood');
    const say = m[7].trim();
    for (const [, s] of say.matchAll(/\{([a-z]+)\}/g)) if (!SOUNDS.includes(s)) die(r, 'unknown sound');
    const o = { p: +m[1], w: m[3], m: m[5], t: clean(say), v: voiceId(m[3], m[4], say) };
    if (m[2]) o.q = +m[2];
    if (m[4]) o.fx = m[4];
    Object.defineProperty(o, 'dir', { value: { say, note: m[6]?.trim() || '' }, enumerable: false });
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
        const c = { ask: r.t.slice(1).trim(), opts: [] };
        while (rows[k]?.t.startsWith('*')) { const label = rows[k++].t.slice(1).trim(); c.opts.push({ label, body: block([/^\*/, 'end?']) }); }
        if (rows[k]?.t !== 'end?') die(rows[k] || r, 'unterminated choice');
        k++; body.push(c);
      } else body.push(line(r));
    }
    die(rows[rows.length - 1], 'unterminated block');
  }
  const who = s => { const [w, look] = s.split('/'); return { who: w, look: look || w }; };
  const cut = s => s.split('|').map(x => x.trim());
  while (k < rows.length) {
    const r = rows[k++]; const [w, ...a] = r.t.split(/\s+/); const rest = r.t.slice(w.length).trim();
    if (w === '#') { const [n, title, book, sub] = cut(rest); Object.assign(ch, { n: +n, title, book, sub }); }
    else if (w === '==') { const [id, title, date] = cut(rest); sc = { id, title, date: date || '', cast: [], steps: [], opt: {} }; ch.scenes.push(sc); }
    else if (!sc) die(r, 'outside a scene');
    else if (w === 'set') { sc.set = a[0]; sc.look = a[1] || 'default'; }
    else if (w === 'play') sc.play = { ...who(a[0]), at: a[1], pose: a[2] };
    else if (w === 'cast') sc.cast.push({ ...who(a[0]), at: a[1], pose: a[2] || 'idle', ...(a[3] ? { layer: a[3] } : {}) });
    else if (w === 'music') sc.music = a[0];
    else if (w === 'follow') sc.follow = a;
    else if (w === 'opt') Object.assign(sc.opt, JSON.parse(rest));
    else if (w === 'talk') { sc.steps.push({ k: 'talk', body: block(['end']) }); k++; }
    else if (w === 'explore') {
      const st = { k: 'explore', goal: rest, spots: [], barks: [] };
      for (;;) {
        const q = rows[k++]; if (!q) die(r, 'unterminated explore');
        if (q.t === 'end') break;
        const [kw] = q.t.split(/\s+/);
        if (kw === '!') { (st.pre ||= []).push(cmd(q)); continue; }
        if (kw === 'follow') { st.follow = q.t.split(/\s+/).slice(1); continue; }
        if (kw === 'bark') { st.barks.push(...block(['done'])); k++; continue; }
        if (!['need', 'see', 'go', 'then'].includes(kw)) die(q, 'bad spot');
        const [at, label, clue] = cut(q.t.slice(kw.length));
        const [mark, layer] = at.split('@');
        if (layer && !['echo', 'live'].includes(layer)) die(q, 'bad layer');
        st.spots.push({ kind: kw, at: mark, label, ...(layer ? { layer } : {}), ...(clue ? { clue } : {}), body: block(['done']) }); k++;
      }
      sc.steps.push(st);
    } else if (w === 'game') {
      const [head, title] = cut(rest); const [engine, id] = head.split(/\s+/);
      if (!ENGINES.includes(engine)) die(r, 'unknown engine');
      const st = { k: 'game', engine, id, title, cfg: {}, cues: [], asks: [], bits: [] };
      for (;;) {
        const q = rows[k++]; if (!q) die(r, 'unterminated game');
        if (q.t === 'end') break;
        const [kw, ...b] = q.t.split(/\s+/); const tail = q.t.slice(kw.length).trim();
        if (kw === 'cfg') Object.assign(st.cfg, JSON.parse(tail));
        else if (kw === 'tip') st.tip = tail;
        else if (kw === 'pages') st.pages = b[0].split('-').map(Number);
        else if (kw === 'cue') { const l = line(q, tail.slice(b[0].length).trim()); l.at = +b[0]; st.cues.push(l); }
        else if (kw === 'ask') {
          const [h, qq, ...ans] = cut(tail); if (ans.length < 2) die(q, 'ask needs answers');
          const l = line(q, `${h} | ${qq}`); l.a = ans; st.asks.push(l);
        } else if (kw === 'bit') { const i = tail.indexOf('|'); st.bits.push(i < 0 ? { label: tail } : { label: tail.slice(0, i).trim(), line: line(q, tail.slice(i + 1).trim()) }); }
        else if (kw === 'fake') st.bits.push({ label: tail, fake: 1 });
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
      yield* walk(st.barks, `${at} while exploring`);
      for (const s of st.spots) yield* walk(s.body, `${at} ${s.kind === 'see' ? 'optional' : 'objective'} “${s.label}”`);
    }
    if (st.k === 'game') yield* walk([...st.cues, ...st.asks, ...st.bits.filter(b => b.line).map(b => b.line)], `${at} during “${st.title}”`);
  }
}

export const compileAll = () => readdirSync(here).filter(f => /^ch\d+\.txt$/.test(f)).sort().map(f => parse(readFileSync(new URL(f, here), 'utf8'), f));
export const compileSide = () => parse(readFileSync(new URL('side.txt', here), 'utf8'), 'side.txt');

export function coverage(all) {
  const seen = new Set();
  for (const ch of all) {
    for (const l of lines(ch)) for (let p = l.p; p <= (l.q || l.p); p++) seen.add(p);
    for (const sc of ch.scenes) for (const st of sc.steps) if (st.pages) for (let p = st.pages[0]; p <= (st.pages[1] || st.pages[0]); p++) seen.add(p);
  }
  return seen;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = compileAll(); mkdirSync(out, { recursive: true });
  const head = '// Generated by tests/recursion/story/compile.mjs. Do not edit.\n';
  let words = 0, count = 0; const voice = {}; const all_ids = new Set();
  for (const ch of [compileSide(), ...all]) {
    writeFileSync(new URL(`ch${ch.n}.js`, out), `${head}export default ${JSON.stringify(ch)};\n`);
    const list = []; const ids = new Set();
    for (const l of lines(ch)) {
      if (ids.has(l.v)) continue; ids.add(l.v);
      list.push({ v: l.v, w: l.w, t: l.t, m: l.m, say: l.dir.say, note: l.dir.note, ...(l.fx ? { fx: l.fx } : {}) });
      if (!all_ids.has(l.v)) { all_ids.add(l.v); words += l.t.split(/\s+/).length; count++; }
    }
    voice[ch.n] = list;
  }
  const index = all.map(c => ({ n: c.n, title: c.title, book: c.book, sub: c.sub, who: c.scenes[0]?.play?.who, scenes: c.scenes.map(s => ({ id: s.id, title: s.title, date: s.date, set: s.set })) }));
  writeFileSync(new URL('index.js', out), `${head}export const SPEAKERS = ${JSON.stringify(SPEAKERS)};\nexport const CHAPTERS = ${JSON.stringify(index)};\n`);
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(voice));
  const seen = coverage(all), missing = [];
  for (const [a, b] of STORY_PAGES) for (let p = a; p <= b; p++) if (!seen.has(p)) missing.push(p);
  console.log(`${all.length} chapters, ${count} lines, ${words} words (~${Math.round(words / 150)} min). Missing pages: ${missing.join(' ') || 'none'}`);
}
