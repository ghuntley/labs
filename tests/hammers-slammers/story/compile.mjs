// Compiles the plain-text script in this folder into games/hammers-slammers/core/story.js.
//   node tests/hammers-slammers/story/compile.mjs
//
// # id | title | world | year | act
// : key=value ...                 mission settings
// @Name=voice                     a speaker for this chapter
// == brief | talk | after         a scene; combat waits while it plays
// >> kind args | objective        a combat phase; following lines play over it
// who (mood: direction) text      a spoken line.  "+8 who ..." starts 8 s into the phase.
// ? prompt   > option [flag]   <  a choice; lines under an option play when it is picked
// = event                         (barks) a group of interchangeable lines
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { voiceKey } from '../../../games/hammers-slammers/core/voicekey.js';

const here = dirname(fileURLToPath(import.meta.url));
export const NAMES = {
  narr: '', hammer: 'Col. Hammer', steuben: 'Joachim Steuben', pritchard: 'Danny Pritchard', margritte: 'Margritte DiManzo',
  jenne: 'Rob Jenne', slick: 'Slick Des Grieux', broglie: 'Lucas Broglie', ranson: 'Capt. June Ranson', tedeschi: 'Gen. Tedeschi',
  miezierk: 'Maj. Miezierk', schilling: 'Lt. Schilling', coke: 'Maj. Coke', lamartiere: 'Denis Lamartiere', anneke: 'Anneke Tromp',
  drummond: 'Floyd Drummond', rook: 'Sgt. Rook Calloway', ai: 'Booster AI', central: 'Central', brady: 'Lt. Brady',
  omalley: "Marshal O'Malley", hoster: 'Lt. Hoster', jacobs: 'Alice Jacobs', caitlin: 'Caitlin Jones',
  foe2: 'Enemy fighter', captain: 'Ship captain',
};
const LABEL = { Oosten: 'van Oosten', Barthe: 'Compagnie commander', Grace: 'His Grace', Remnant: 'Surrendering officer', Colonel: 'Local colonel',
  Depot: 'Depot commander', Garrison: 'Base commander', Barges: 'Barge skipper', Kung: 'Governor Kung', Brown: 'Gen. Amadeus Brown',
  Radescu: 'Gen. Radescu', Bradkopf: 'Marquis Bradkopf', Hetziman: 'Baron Hetziman', Tromp: 'Secretary Tromp', Cornelisz: 'Col. Cornelisz',
  Ike: 'Red Ike', Vagos: 'Ryl Vagos', Ellery: 'The Lieutenant', Warden: 'Allied officer', Gray: 'Lt. Gray', Reedy: 'Lt. Reedy', Kiley: 'Lt. Kiley',
  Worzer: 'Sgt. Worzer', Heth: 'Sgt. Heth', Curran: 'Sgt. Curran', Jonas: 'Sgt. Jonas', Horthy: 'Top Horthy', Franciscus: 'Col. Franciscus',
  Mulholland: 'Col. Mulholland', Malloy: 'Pvt. Malloy' };
const CREW = new Set(['narr', 'drummond', 'rook', 'ai']);

export function compile() {
  const chapters = [], barks = {}, voiced = [];
  for (const f of readdirSync(here).filter(f => f.endsWith('.txt')).sort()) {
    let ch, cast, step, list, group, scene;
    const err = m => { throw new Error(`${f}: ${m}`); };
    for (const raw of readFileSync(join(here, f), 'utf8').split('\n')) {
      const s = raw.trim();
      if (!s || s.startsWith('//')) continue;
      let m;
      if (s.startsWith('# ')) {
        const [id, title, world, year, act] = s.slice(2).split('|').map(x => x.trim());
        ch = { id, title, world, year, act: +act, cfg: {}, steps: [] }; cast = {}; step = list = null;
        if (id !== 'barks') chapters.push(ch);
      } else if (s.startsWith(': ')) {
        for (const kv of s.slice(2).match(/\w+=.*?(?= \w+=|$)/g)) { const i = kv.indexOf('='); ch.cfg[kv.slice(0, i)] = kv.slice(i + 1).replace(/_/g, ' '); }
      } else if ((m = s.match(/^@(\w+)=(\w+)$/))) cast[m[1]] = m[2];
      else if ((m = s.match(/^== (\w+)$/))) { scene = m[1]; step = { t: 'scene', k: m[1], lines: [] }; ch.steps.push(step); list = step.lines; }
      else if ((m = s.match(/^= (\w+)$/))) { group = m[1]; list = barks[group] = []; }
      else if ((m = s.match(/^>> (\w+)\s*([^|]*)\|\s*(.+)$/))) {
        scene = null; step = { t: 'fight', k: m[1], goal: m[3], foes: {}, lines: [] };
        for (const a of m[2].trim().split(/\s+/).filter(Boolean)) {
          const [k, n] = a.split('*');
          if (n) step.foes[k] = +n; else step.secs = +a;
        }
        ch.steps.push(step); list = step.lines;
      } else if (s.startsWith('? ')) {
        const q = s.slice(2), k = voiceKey('narr', q);
        step = { t: 'choice', q, say: { v: 'narr', n: '', x: q, k }, opts: [] }; ch.steps.push(step); list = null;
        voiced.push({ ch: ch.id, key: k, voice: 'narr', mood: 'tense', dir: 'measured, laying out a hard decision', text: q, body: q, fx: '' });
      }
      else if ((m = s.match(/^> (.+) \[(\w+)\]$/))) { const o = { label: m[1], flag: m[2], lines: [] }; step.opts.push(o); list = o.lines; }
      else if (s === '<') { list = null; if (scene) { step = { t: 'scene', k: scene, lines: [] }; ch.steps.push(step); list = step.lines; } }
      else if ((m = s.match(/^(?:\+(\d+) )?(\w+) \((\w+)(?:: ([^)]+))?\) (.+)$/))) {
        const [, at, who, mood, dir, body] = m;
        const voice = cast[who] || who;
        const name = cast[who] ? (LABEL[who] || who) : NAMES[who];
        if (name === undefined) err('unknown speaker ' + who);
        if (!list) err('line outside a block: ' + s);
        const text = body.replace(/\[\w+\]\s*/g, '');
        const key = voiceKey(voice, text);
        const line = { v: voice, n: name, x: text, k: key };
        if (at) line.at = +at;
        list.push(line);
        const fx = voice === 'ai' ? 'ai' : (step?.t === 'fight' || ch.id === 'barks') && !CREW.has(voice) && !['tr1', 'tr2'].includes(group) ? 'radio' : voice === 'central' ? 'radio' : '';
        voiced.push({ ch: ch.id, key, voice, mood, dir: dir || '', text, body, fx });
      } else err('cannot parse: ' + s);
    }
  }
  for (const c of chapters) c.steps = c.steps.filter(s => s.t !== 'scene' || s.lines.length);
  return { chapters, barks, voiced };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { chapters, barks, voiced } = compile();
  if (process.argv[2] === '--lines') console.log(JSON.stringify(voiced));
  else write(chapters, barks, voiced);
}
function write(chapters, barks, voiced) {
  const out = '// Generated by tests/hammers-slammers/story/compile.mjs. Edit the .txt sources there.\n' +
    `export const CHAPTERS = [\n${chapters.map(c => JSON.stringify(c)).join(',\n')},\n];\nexport const BARKS = ${JSON.stringify(barks)};\n`;
  writeFileSync(join(here, '../../../games/hammers-slammers/core/story.js'), out);
  const words = voiced.reduce((a, l) => a + l.text.split(/\s+/).length, 0);
  console.log(`${chapters.length} chapters, ${voiced.length} lines, ${words} words`);
  const moods = {}; for (const l of voiced) moods[l.mood] = (moods[l.mood] || 0) + 1;
  console.log(Object.entries(moods).sort((a, b) => b[1] - a[1]).map(e => e.join(':')).join(' '));
}
