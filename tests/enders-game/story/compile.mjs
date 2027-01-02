// Compiles the chapter scripts in this folder into games/enders-game/story/.
//   node tests/enders-game/story/compile.mjs [lines.json]
//
// Script format, one statement per line:
//   # 1 | Third | One-line summary
//   == id | Title of the scene
//   set <place> [look]          play <who>[:<model>] <mark> [pose]      cast <who>[:<model>] <mark> [pose] ...
//   music <name>                follow <who...>                         opt <json>
//   talk                        ... lines and commands ...              end
//   <who>:<mood>[*]/<acting note> | text
//                               <mood> is a key of ../voice/moods.py. A * marks a key line that gets extra takes.
//                               "calm, then angry" turns partway through. {laugh} {sigh} {gasp} {breath} {scoff} {sob}
//                               are heard in the recording and hidden from subtitles.
//   ! <command> args...
//   ? prompt
//   * choice label
//     ...lines
//   end?
//   explore <goal>   ...   end
//     need|see|go|then <mark> | label   /   bark   ... done
//   game <engine> <id> | title
//     cfg <json>   tip <text>   cue <0..1> <line>   on <event> <line>   ask <line> | right | wrong | wrong   end
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = new URL('./', import.meta.url);
const out = new URL('../../../games/enders-game/story/', import.meta.url);

const CAST = JSON.parse(readFileSync(new URL('../voice/cast.json', here), 'utf8'));
export const SPEAKERS = Object.fromEntries(Object.entries(CAST).map(([k, c]) => [k, c.name]));
Object.assign(SPEAKERS, {
  think: 'Ender', vthink: 'Valentine', old: 'The old man', levy: 'General Levy', official: 'Official', monitor: 'Monitor attendant',
  radio: 'Radio', game: 'The Mind Game',
});
// Speakers heard over a headset or radio in the command simulations.
for (const k of ['alai', 'bean', 'petra', 'dink', 'tom', 'shen', 'soup', 'fly']) SPEAKERS['r' + k] = CAST[k].name;

export const MOODS = new Set([...readFileSync(new URL('../voice/moods.py', here), 'utf8').matchAll(/^\s*'(\w+)':/gm)].map(m => m[1]));
export const SOUNDS = ['laugh', 'sigh', 'gasp', 'breath', 'scoff', 'sob', 'chuckle'];
const LINE = /^([a-z]+):([a-z]+)(\*)?(?:\/([^|]+?))?\s*\|\s*(.+)$/;
export const voiceId = (who, text) => createHash('sha1').update(who + '|' + text).digest('hex').slice(0, 10);
export const clean = t => t.replace(/\{[a-z]+\}\s*/g, '').replace(/\s+/g, ' ').trim();

export function parse(src, file = '?') {
  const rows = src.split('\n').map((t, i) => ({ t: t.trim(), i: i + 1 })).filter(r => r.t && !r.t.startsWith('//'));
  let k = 0; const ch = { scenes: [] }; let sc = null;
  const die = (r, m) => { throw new Error(`${file}:${r?.i}: ${m}: ${r?.t}`); };
  const line = (r, t = r.t) => {
    const m = LINE.exec(t); if (!m) die(r, 'bad line');
    if (!(m[1] in SPEAKERS)) die(r, 'unknown speaker');
    if (!MOODS.has(m[2])) die(r, 'unknown mood');
    const say = m[5].trim();
    for (const [, s] of say.matchAll(/\{([a-z]+)\}/g)) if (!SOUNDS.includes(s)) die(r, 'unknown sound');
    const o = { w: m[1], m: m[2], t: clean(say), v: voiceId(m[1], say) };
    Object.defineProperty(o, 'dir', { value: { say, note: m[4]?.trim() || '', star: !!m[3] }, enumerable: false });
    return o;
  };
  const cmd = r => { const [c, ...a] = r.t.slice(1).trim().split(/\s+/); return { c, a }; };
  const who = s => { const [w, model] = s.split(':'); return { who: w, model: model || w }; };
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
    else if (w === 'play') sc.play = { ...who(a[0]), at: a[1] || 'a', pose: a[2] };
    else if (w === 'cast') for (const part of rest.split(',')) { const [p, at, pose] = part.trim().split(/\s+/); sc.cast.push({ ...who(p), at: at || 'b', pose: pose || 'idle' }); }
    else if (w === 'music') sc.music = a[0];
    else if (w === 'follow') sc.follow = a;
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
      const st = { k: 'game', engine, id, title, cfg: {}, cues: [], asks: [], on: {} };
      for (;;) {
        const q = rows[k++]; if (!q) die(r, 'unterminated game');
        if (q.t === 'end') break;
        const [kw, ...b] = q.t.split(/\s+/); const tail = q.t.slice(kw.length).trim();
        if (kw === 'cfg') { try { Object.assign(st.cfg, JSON.parse(tail)); } catch { die(q, 'bad json'); } }
        else if (kw === 'tip') st.tip = tail;
        else if (kw === 'cue') { const l = line(q, tail.slice(b[0].length).trim()); l.at = +b[0]; st.cues.push(l); }
        else if (kw === 'on') (st.on[b[0]] ||= []).push(line(q, tail.slice(b[0].length).trim()));
        else if (kw === 'ask') { const [h, qq, ...ans] = tail.split('|').map(s => s.trim()); if (ans.length < 2) die(q, 'ask needs answers'); const l = line(q, `${h} | ${qq}`); l.a = ans; st.asks.push(l); }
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
    if (st.k === 'game') yield* walk([...st.cues, ...st.asks, ...Object.values(st.on).flat()], `${at} during “${st.title}”`);
  }
}

export function compileAll() {
  return readdirSync(here).filter(f => /^ch\d+\.txt$/.test(f)).sort().map(f => parse(readFileSync(new URL(f, here), 'utf8'), f));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = compileAll(); mkdirSync(out, { recursive: true });
  const head = '// Generated by tests/enders-game/story/compile.mjs. Do not edit.\n';
  let words = 0, count = 0; const voice = {}; const per = [];
  for (const ch of all) {
    writeFileSync(new URL(`ch${ch.n}.js`, out), `${head}export default ${JSON.stringify(ch)};\n`);
    const list = []; const ids = new Set(); let w = 0;
    for (const l of lines(ch)) {
      if (!ids.has(l.v)) { ids.add(l.v); list.push({ v: l.v, w: l.w, t: l.t, m: l.m, say: l.dir.say, note: l.dir.note, star: l.dir.star, s: l.where.split(' ')[0] }); w += l.t.split(/\s+/).length; count++; }
    }
    words += w; per.push(`${ch.n}:${w}`);
    voice[ch.n] = list;
  }
  const index = all.map(c => ({ n: c.n, title: c.title, sub: c.sub, scenes: c.scenes.map(s => ({ id: s.id, title: s.title, set: s.set })) }));
  writeFileSync(new URL('index.js', out), `${head}export const SPEAKERS = ${JSON.stringify(SPEAKERS)};\nexport const CHAPTERS = ${JSON.stringify(index)};\n`);
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(voice));
  console.log(`${all.length} chapters, ${index.reduce((n, c) => n + c.scenes.length, 0)} scenes, ${count} lines, ${words} words (~${Math.round(words / 150)} min)\n${per.join(' ')}`);
}
