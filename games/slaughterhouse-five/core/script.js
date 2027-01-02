// Parser for the story script. Each chapter is plain text:
//   # 3 | Chapter title
//   == id | set | year | place | title | source paragraphs | key=value ...
//   + who@anchor:pose ...      place actors
//   ~mood Narration            spoken by the narrator
//   who~mood Dialogue
//   > verb args | objective    an activity; following lines play when it ends
//   * anchor | title | who~mood text     optional detail
//   ? ~mood Choice             a choice; indented lines follow it
//   @target                    lines for one target of the activity above
//   @end                       back to the main flow
//   ! cmd args                 staging
//   // note                    coverage note (not shipped)
import { hash } from './util.js';

export const MOODS = ['tell', 'wry', 'joke', 'warm', 'calm', 'flat', 'sad', 'grief', 'angry', 'shout', 'fear', 'awe', 'joy', 'weary', 'cold', 'menace',
  'proud', 'plead', 'confused', 'whisper', 'solemn', 'tender', 'excited', 'smug', 'disgust', 'dazed', 'urgent', 'dreamy', 'nervous', 'bitter', 'curious', 'firm'];
export const VERBS = ['go', 'use', 'all', 'follow', 'beat', 'hold', 'focus', 'power', 'mash', 'dodge', 'sneak', 'glide', 'drive', 'rewind', 'gather', 'wait', 'search', 'look', 'pipe', 'clock', 'still', 'climb', 'dance', 'choose', 'memory', 'hide'];
export const CMDS = ['sfx', 'show', 'hide', 'light', 'move', 'warp', 'pose', 'gone', 'add', 'me', 'fx', 'cam', 'music', 'swarm', 'face', 'hold', 'look', 'pause', 'follow', 'stop', 'dress', 'rise', 'crowd', 'amb', 'title'];

export const lineKey = (who, mood, text) => hash(`${who}|${mood}|${text}`).toString(36) + hash(`${text}|${mood}|${who}#`).toString(36).slice(0, 3);

function opts(s) {
  const o = {};
  for (const t of (s || '').trim().split(/\s+/).filter(Boolean)) { const [k, v = '1'] = t.split('='); o[k] = /^-?\d+(\.\d+)?$/.test(v) ? +v : v; }
  return o;
}
function actor(t) {
  const m = /^([\w.]+)@([\w.+-]+)(?::(\w+))?$/.exec(t); if (!m) throw new Error('bad actor ' + t);
  return { who: m[1], at: m[2], pose: m[3] || null };
}
function say(s, where) {
  const m = /^([\w.]*)~(\w+)\s+(.+)$/.exec(s); if (!m) throw new Error(`${where}: cannot read "${s}"`);
  if (!MOODS.includes(m[2])) throw new Error(`${where}: unknown mood ${m[2]}`);
  const who = m[1] || 'n', text = m[3].trim();
  return { t: 'say', who, mood: m[2], text, k: lineKey(who, m[2], text) };
}

export function parseScript(src) {
  const chapters = []; let ch = null, mo = null, stack = null, choice = null, act = null;
  src.split('\n').forEach((raw, i) => {
    const where = `line ${i + 1}`, s = raw.trim();
    if (!s) return;
    if (s.startsWith('//')) { if (mo) mo.notes.push(s.slice(2).trim()); return; }
    if (s.startsWith('# ')) { const [n, title] = s.slice(2).split('|').map(x => x.trim()); ch = { n: +n, title, moments: [] }; chapters.push(ch); mo = null; return; }
    if (s.startsWith('== ')) {
      const f = s.slice(3).split('|').map(x => x.trim());
      if (f.length < 6) throw new Error(`${where}: short header`);
      const [a, b = a] = f[5].split('-').map(Number);
      mo = { id: f[0], ch: ch.n, set: f[1], year: f[2], place: f[3], title: f[4], src: [a, b], o: opts(f[6]), cast: [], steps: [], details: [], notes: [] };
      ch.moments.push(mo); stack = mo.steps; choice = null; act = null; return;
    }
    if (!mo) throw new Error(`${where}: outside a moment`);
    const indented = /^\s/.test(raw);
    if (s.startsWith('@')) {
      const key = s.slice(1).trim(); choice = null;
      if (key === 'end') { stack = mo.steps; act = null; return; }
      if (!act) throw new Error(`${where}: @ without an activity`);
      act.on = act.on || {}; stack = act.on[key] = []; return;
    }
    if (!indented && !s.startsWith('?') && choice) { stack = mo.steps; choice = null; }
    if (s.startsWith('+ ')) { mo.cast.push(...s.slice(2).trim().split(/\s+/).map(actor)); return; }
    if (s.startsWith('? ')) {
      if (!choice) { choice = { t: 'choose', opts: [] }; mo.steps.push(choice); }
      const l = say(s.slice(2).trim(), where); if (l.who === 'n') { l.who = mo.o.me || 'billy'; l.k = lineKey(l.who, l.mood, l.text); }
      const o = { line: l, steps: [] }; choice.opts.push(o); stack = o.steps; return;
    }
    if (s.startsWith('> ')) {
      const [head, ...rest] = s.slice(2).split('|'); const [verb, ...args] = head.trim().split(/\s+/);
      if (!VERBS.includes(verb)) throw new Error(`${where}: unknown verb ${verb}`);
      const pos = [], o = {};
      for (const a of args) { if (a.includes('=')) Object.assign(o, opts(a)); else pos.push(a); }
      const st = { t: 'do', verb, args: pos, o, goal: rest.join('|').trim() }; stack.push(st); if (stack === mo.steps) act = st; return;
    }
    if (s.startsWith('* ')) {
      const f = s.slice(2).split('|').map(x => x.trim());
      if (f.length < 3) throw new Error(`${where}: bad detail`);
      mo.details.push({ at: f[0], title: f[1], line: say(f.slice(2).join('|'), where) }); return;
    }
    if (s.startsWith('! ')) {
      const [cmd, ...args] = s.slice(2).trim().split(/\s+/);
      if (!CMDS.includes(cmd)) throw new Error(`${where}: unknown command ${cmd}`);
      stack.push({ t: 'cmd', cmd, args }); return;
    }
    stack.push(say(s, where));
  });
  return chapters;
}

/** Every spoken line of a moment, in order. */
export function linesOf(mo) {
  const out = [];
  const walk = steps => { for (const s of steps) { if (s.t === 'say') out.push(s); else if (s.t === 'do' && s.on) Object.values(s.on).forEach(walk); else if (s.t === 'choose') for (const o of s.opts) { out.push(o.line); walk(o.steps); } } };
  walk(mo.steps); for (const d of mo.details) out.push(d.line);
  return out;
}
