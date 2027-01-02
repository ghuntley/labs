// Compiles the chapter scripts in this folder into games/hitchhikers-guide/story/.
//   node tests/hitchhikers-guide/story/compile.mjs [lines.json]
//
// Script format, one statement per line:
//   # 1 | Chapter title | One-line summary
//   == id | Title of the scene
//   set <place> [look]          play <who>[=<model>] <mark> [pose]      cast <who>[=<model>] <mark> [pose]
//   music <name>                follow <who...>      lead <who> <mark...>      opt <json>
//   talk                        ... lines and commands ...      end
//   [<para>] [beat] <who>:<mood>[1-3][/<note>] | text
//       <para> is the paragraph of this chapter of the book the line draws on (12, 12-14, or 5:12 for
//       another chapter). Left out, it repeats the one before.
//       [beat] is the pause before the line:  >  cuts straight in,  ~  holds a beat,  ~~  a long one.
//       <mood> is a key of ../voice/moods.py; 1 is understated, 3 full force. <note> is the acting note.
//       Inside the text, // is a comic pause, [note] changes the delivery from there on,
//       *word* is stressed and {laugh} {sigh} {gasp} {chuckle} {scoff} {groan} {cough} {gulp} are sounds.
//   ! <command> args...
//   ? prompt
//   * choice label
//     ...lines
//   end?
//   explore <goal>   ...   end
//     need <mark> | label   /   see <mark> | label   /   go <mark> | label   /   then <mark> | label   /   bark   ... done
//   game <engine> <id> | title
//     cfg <json>   tip <text>   pages 12-14   cue <0..1> <line>   words a | b | c
//     ask <line>            a question or a challenge
//     + the right answer    - a wrong answer
//     = <line>              spoken after the answer above
//   end
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = new URL('./', import.meta.url);
const out = new URL('../../../games/hitchhikers-guide/story/', import.meta.url);

export const SPEAKERS = {
  narr: '', guide: 'The Guide', arthur: 'Arthur', think: 'Arthur', ford: 'Ford', zaphod: 'Zaphod', trillian: 'Trillian', tricia: 'Tricia',
  marvin: 'Marvin', eddie: 'Eddie', slarti: 'Slartibartfast', oldman: 'Old man', prosser: 'Mr Prosser', barman: 'Barman', punter: 'Regular',
  jeltz: 'Prostetnic Vogon Jeltz', captain: 'Vogon captain', guard: 'Vogon guard', door: 'Door', news: 'Sub-etha news', halfrunt: 'Gag Halfrunt',
  mother: 'Eddie', tape: 'Recorded voice', whale: 'Sperm whale', petunia: 'Bowl of petunias', deep: 'Deep Thought',
  lunkwill: 'Lunkwill', fook: 'Fook', majik: 'Majikthise', vroom: 'Vroomfondel', loon: 'Loonquawl', phouchg: 'Phouchg',
  compere: 'Compere', benji: 'Benji mouse', frankie: 'Frankie mouse', host: 'Host', cop1: 'Policeman', cop2: 'Second policeman',
  gag: 'Bystander', pa: 'Announcement', god: 'God', oolon: 'Oolon Colluphid', student: 'Student', prof: 'Professor', driver: 'Bulldozer driver',
  client: 'Wealthy client', broker: 'Magrathean broker', poet: 'Grunthos the Flatulent', yooden: 'Yooden Vranx', youngz: 'Young Zaphod',
  veet: 'Veet Voojagig', girl: 'Woman in the café', vogon: 'Vogon', alarm: 'Alarm', ggrunt: 'G’Gugvuntt commander', vlhurg: 'Vl’Hurg commander',
  crowd: 'Crowd', waiter: 'Waiter',
};
// Speakers who share a recorded voice.
export const VOICE = {
  think: 'arthur', tricia: 'trillian', oldman: 'slarti', captain: 'jeltz', oolon: 'loon', student: 'fook', prof: 'host', driver: 'punter',
  client: 'halfrunt', broker: 'tape', poet: 'guard', yooden: 'cop1', youngz: 'zaphod', veet: 'gag', girl: 'pa', vogon: 'guard', alarm: 'pa',
  ggrunt: 'majik', vlhurg: 'vroom', crowd: 'compere', waiter: 'host',
};
const MODEL = { oldman: 'slarti', tricia: 'trillian', captain: 'jeltz', youngz: 'zaphod' };

export const MOODS = [...readFileSync(new URL('../voice/moods.py', here), 'utf8').matchAll(/^ {4}'([a-z]+)':\s*M\(/gm)].map(m => m[1]);
export const SOUNDS = ['laugh', 'sigh', 'gasp', 'chuckle', 'scoff', 'groan', 'cough', 'gulp'];
export const BEATS = { '>': 0.04, '~': 0.9, '~~': 1.6 };
export const ENGINES = ['hold', 'rhythm', 'quiz', 'fly', 'arena', 'fold', 'mix', 'align'];
export const COMMANDS = ['go', 'move', 'follow', 'lead', 'put', 'show', 'hide', 'pose', 'act', 'wait', 'sfx', 'music', 'look', 'cam', 'gift', 'warp', 'fade', 'finale', 'fx', 'on', 'off', 'guide'];

const LINE = /^(?:(?:(\d+):)?(\d+)(?:-(\d+))?\s+)?(?:(>|~~|~)\s+)?([a-z0-9]+):([a-z]+)([123])?(?:\/([^|]+?))?\s*\|\s*(.+)$/;
export const voiceId = (who, text) => createHash('sha1').update(who + '|' + text).digest('hex').slice(0, 10);
export const clean = t => t.replace(/\{[a-z]+\}\s*/g, '').replace(/\[[^\]]*\]\s*/g, '').replace(/\s*\/\/\s*/g, ' ').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
const who = s => { const [w, m] = s.split('='); return [w, m || MODEL[w] || w]; };

export function parse(src, file = '?') {
  const rows = src.split('\n').map((t, i) => ({ t: t.trim(), i: i + 1 })).filter(r => r.t && !r.t.startsWith('//'));
  let k = 0; const ch = { scenes: [] }; let sc = null, last = null;
  const die = (r, m) => { throw new Error(`${file}:${r?.i}: ${m}: ${r?.t}`); };
  const line = (r, t = r.t) => {
    const pre = /^(>|~~|~)\s+(\d)/.exec(t);
    if (pre) t = t.slice(pre[1].length).trim();
    const m = LINE.exec(t); if (!m) die(r, 'bad line');
    const [, c, p, q, b2, w, mood, lvl, note, raw] = m, beat = pre ? pre[1] : b2;
    if (!(w in SPEAKERS)) die(r, 'unknown speaker');
    if (!MOODS.includes(mood)) die(r, 'unknown mood');
    if (p !== undefined) last = [c !== undefined ? +c : ch.n, +p, q !== undefined ? +q : +p];
    if (!last || last[2] < last[1]) die(r, 'bad paragraph');
    const say = raw.trim();
    for (const [, s] of say.matchAll(/\{([a-z]+)\}/g)) if (!SOUNDS.includes(s)) die(r, 'unknown sound');
    const o = { w, m: mood, t: clean(say), v: voiceId(w, `${mood}${lvl || 2}/${note || ''}|${say}`) };
    if (!o.t) die(r, 'empty line');
    if (beat) o.b = BEATS[beat];
    Object.defineProperty(o, 'dir', { value: { say, note: note?.trim() || '', k: +(lvl || 2), src: last, beat: beat || '' }, enumerable: false });
    return o;
  };
  const cmd = r => {
    const [c, ...a] = r.t.slice(1).trim().split(/\s+/);
    if (!COMMANDS.includes(c)) die(r, 'unknown command');
    if (c === 'show') { const [w, m] = who(a[0]); return { c, a: [w, m, ...a.slice(1)] }; }
    return { c, a };
  };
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
        if (rows[k]?.t !== 'end?' || ch2.opts.length < 2) die(rows[k] || r, 'unterminated choice');
        k++; body.push(ch2);
      } else body.push(line(r));
    }
    die(rows[rows.length - 1], 'unterminated block');
  }
  const json = (r, s) => { try { return JSON.parse(s); } catch { die(r, 'bad json'); } };
  while (k < rows.length) {
    const r = rows[k++]; const [w, ...a] = r.t.split(/\s+/); const rest = r.t.slice(w.length).trim();
    if (w === '#') { const [n, title, sub] = rest.split('|').map(s => s.trim()); Object.assign(ch, { n: +n, title, sub }); }
    else if (w === '==') { const [id, title] = rest.split('|').map(s => s.trim()); sc = { id, title, cast: [], steps: [], opt: {} }; ch.scenes.push(sc); }
    else if (!sc) die(r, 'outside a scene');
    else if (w === 'set') { sc.set = a[0]; sc.look = a[1] || 'default'; }
    else if (w === 'play') { const [id, model] = who(a[0]); sc.play = { who: id, model, at: a[1] || 'start', pose: a[2] }; }
    else if (w === 'cast') { const [id, model] = who(a[0]); sc.cast.push({ who: id, model, at: a[1] || id, pose: a[2] || 'idle' }); }
    else if (w === 'music') sc.music = a[0];
    else if (w === 'follow') sc.follow = a;
    else if (w === 'lead') sc.lead = { who: a[0], path: a.slice(1) };
    else if (w === 'opt') Object.assign(sc.opt, json(r, rest));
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
      if (st.spots.length > 10) die(r, 'too many spots');
      sc.steps.push(st);
    } else if (w === 'game') {
      const [head, title] = rest.split('|').map(s => s.trim()); const [engine, id] = head.split(/\s+/);
      if (!ENGINES.includes(engine)) die(r, 'unknown engine');
      const st = { k: 'game', engine, id, title, cfg: {}, cues: [], asks: [] };
      let ask = null, reply = null;
      for (;;) {
        const q = rows[k++]; if (!q) die(r, 'unterminated game');
        if (q.t === 'end') break;
        const [kw, ...b] = q.t.split(/\s+/); const tail = q.t.slice(kw.length).trim();
        if (kw === 'cfg') Object.assign(st.cfg, json(q, tail));
        else if (kw === 'tip') st.tip = tail;
        else if (kw === 'pages') { const [c, span] = b[0].includes(':') ? b[0].split(':') : [ch.n, b[0]]; const [p0, p1] = span.split('-').map(Number); Object.defineProperty(st, 'src', { value: [+c, p0, p1 ?? p0], enumerable: false }); last = [+c, p0, p0]; }
        else if (kw === 'cue') { const l = line(q, tail.slice(b[0].length).trim()); l.at = +b[0]; st.cues.push(l); }
        else if (kw === 'ask') { ask = line(q, tail); ask.a = []; ask.r = []; st.asks.push(ask); reply = null; }
        else if (kw === '+' || kw === '-') {
          if (!ask || (kw === '+') !== (ask.a.length === 0)) die(q, 'the right answer comes first');
          ask.a.push(tail); ask.r.push(reply = []);
        } else if (kw === '=') { if (!reply) die(q, 'stray reply'); reply.push(line(q, tail)); }
        else if (kw === 'words') (st.words ||= []).push(...tail.split('|').map(s => s.trim()));
        else die(q, 'bad game row');
      }
      if (!st.src) die(r, 'game without pages');
      if ((engine === 'quiz') !== st.asks.length > 0 || st.asks.some(x => x.a.length < 2)) die(r, 'bad questions');
      st.cues.sort((x, y) => x.at - y.at);
      sc.steps.push(st);
    } else die(r, 'unknown statement');
  }
  for (const s of ch.scenes) if (!s.set || !s.play || !s.steps.length || !s.music) throw new Error(`${file}: incomplete scene ${s.id}`);
  return ch;
}

export function* lines(ch) {
  function* walk(body, where) {
    for (const b of body) {
      if (b.t) { yield { ...b, dir: b.dir, where }; if (b.r) for (const r of b.r) yield* walk(r, where); }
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
  const all = compileAll();
  const head = '// Generated by tests/hitchhikers-guide/story/compile.mjs. Do not edit.\n';
  const write = !process.argv.includes('--check');
  if (write) { mkdirSync(out, { recursive: true }); for (const f of readdirSync(out)) rmSync(new URL(f, out)); }
  let words = 0, count = 0; const voice = {}, per = [];
  for (const ch of all) {
    if (write) writeFileSync(new URL(`ch${ch.n}.js`, out), `${head}export default ${JSON.stringify(ch)};\n`);
    const list = []; const ids = new Set(); let n = 0;
    for (const l of lines(ch)) {
      if (ids.has(l.v)) continue;
      ids.add(l.v); list.push({ v: l.v, w: l.w, voice: VOICE[l.w] || l.w, t: l.t, m: l.m, ...l.dir, where: l.where });
      n += l.t.split(/\s+/).length; count++;
    }
    words += n; per.push(`${ch.n}:${n}`); voice[ch.n] = list;
  }
  const index = all.map(c => ({ n: c.n, title: c.title, sub: c.sub, scenes: c.scenes.map(s => ({ id: s.id, title: s.title, set: s.set })) }));
  if (write) writeFileSync(new URL('index.js', out), `${head}export const SPEAKERS = ${JSON.stringify(SPEAKERS)};\nexport const CHAPTERS = ${JSON.stringify(index)};\n`);
  const dest = process.argv.slice(2).find(a => !a.startsWith('--'));
  if (dest) writeFileSync(dest, JSON.stringify(voice));
  console.log(per.join(' '));
  console.log(`${all.length} chapters, ${all.reduce((s, c) => s + c.scenes.length, 0)} scenes, ${count} lines, ${words} words (~${Math.round(words / 150)} min)`);
}
