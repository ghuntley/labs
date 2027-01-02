// Builds the directed voice script: every spoken segment with its speaker and direction.
//   node tests/eisenhorn/voice/script.mjs [out.json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from '../compile.mjs';
import { beatLines } from '../../../games/eisenhorn/core/lines.js';
import { verdict } from '../../../games/eisenhorn/core/data.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const MOODS = {
  tell: 'measured, engaged storytelling', grave: 'grave and weighty', tense: 'taut, wary', urgent: 'urgent, pressing', dread: 'ominous, hushed dread',
  awe: 'awed wonder', sad: 'sorrowful', grief: 'deep grief', angry: 'angry', rage: 'furious, shouted', cmd: 'commanding', shout: 'shouted across a fight',
  cold: 'cold and controlled', menace: 'sinister menace', sly: 'sly, insinuating', joke: 'jokey, amused', wry: 'dry wit', scorn: 'contemptuous',
  warm: 'warm and kind', joy: 'delighted', eager: 'eager, excited', ask: 'inquiring', doubt: 'doubtful, suspicious', plead: 'pleading',
  fear: 'frightened', shock: 'startled', resolve: 'resolute', weary: 'weary', pain: 'in pain, strained', hush: 'hushed whisper',
  smug: 'smug, haughty', proud: 'proud', rite: 'ritual incantation', flat: 'deliberately flat', bitter: 'bitter', relief: 'relieved',
  tender: 'tender, intimate', daze: 'dazed, entranced', gloat: 'gloating', solemn: 'solemn, ceremonial',
};

// Chapters whose narration belongs to someone other than Eisenhorn.
const NARRATOR = { x00: 'Archivist', m00: 'Thysser', h20: 'Archivist' };

// Split mixed prose into narration and quoted speech.
export function segments(line) {
  const t = line.text;
  if (line.kind === 'say' || line.kind === 'ask' || line.kind === 'choice') return [{ q: false, t }];
  const out = [];
  const re = /(?:(?<=^|[.!?"] )(Voke|Endor|Aemos|Maxilla|Medea|Ravenor): )?"([^"]+)"|\+\+(.+?)\+\+/g;
  let at = 0, m;
  const prose = s => {
    s = s.trim();
    // attribution tags are redundant once the speaker is heard
    s = s.replace(/^(?:,\s*)?(?:(?:says|asks|shouts) (?:a )?[A-Za-z ]+?|I said|I realise|I lie|the Marine asks)([.,])\s*/, '').trim();
    s = s.replace(/^as (five hundred puppets close in)/, (_, x) => x[0].toUpperCase() + x.slice(1));
    if (/[A-Za-z]/.test(s)) out.push({ q: false, t: s });
  };
  while ((m = re.exec(t))) {
    const inner = m[2] ?? m[3];
    const after = t.slice(re.lastIndex);
    const quoted = m[3] || m[1] || /[.!?,—]$/.test(inner) || (/^[,.]/.test(after) && inner.split(' ').length > 1);
    if (!quoted) continue;
    prose(t.slice(at, m.index));
    out.push({ q: true, t: inner.replace(/,$/, '.'), who: m[1] });
    at = re.lastIndex;
    if (/^[,.]/.test(after)) at++;
  }
  prose(t.slice(at));
  if (line.kind === 'lever' || line.kind === 'option') return out.filter(s => s.q);
  if (line.kind === 'rite' && /^"[^"]+"$/.test(line.title)) out.unshift({ q: true, t: line.title.slice(1, -1), title: true });
  return out;
}

function parseDirections() {
  const dir = {};
  for (const f of fs.readdirSync(HERE).filter(f => /^direct.*\.txt$/.test(f)).sort()) {
    let ch = null;
    for (const raw of fs.readFileSync(path.join(HERE, f), 'utf8').split('\n')) {
      const s = raw.replace(/\/\/.*$/, '').trim();
      if (!s) continue;
      if (s[0] === '#') { ch = s.slice(1).trim(); continue; }
      const m = s.match(/^@(\d+)\s+(.*)$/);
      if (!m) throw new Error(`${f}: ${s}`);
      dir[`${ch}.${m[1]}`] = m[2].split(/\s+/);
    }
  }
  return dir;
}

export function script({ strict = true } = {}) {
  const dir = parseDirections(), out = [], errs = [];
  for (const bk of compile()) for (const ch of bk.chapters) {
    const narr = NARRATOR[ch.id] || 'Eisenhorn';
    ch.beats.forEach((b, i) => {
      const lines = beatLines(b, i).map(l => ({ ...l, segs: segments(l) })).filter(l => l.segs.length);
      const d = dir[`${ch.id}.${i}`] || [];
      if (d.length !== lines.length) { errs.push(`${ch.id}.${i}: ${d.length} directions for ${lines.length} lines\n` + lines.map((l, k) => `  ${d[k] || '?'} ${l.who || l.kind}: ${l.segs.map(s => (s.q ? `"${s.t}"` : s.t)).join(' / ')}`).join('\n')); return; }
      lines.forEach((l, k) => {
        // token: [Speaker:]mood[~fx][/...]   one per segment, or one for all
        const parts = d[k].split('/');
        if (parts.length !== 1 && parts.length !== l.segs.length) { errs.push(`${ch.id}.${l.key}: ${parts.length} parts for ${l.segs.length}: ${l.segs.map(s => s.t).join(' / ')}`); return; }
        const segs = l.segs.flatMap((seg, j) => {
          // a|b turns the delivery at an ellipsis (or the first sentence break)
          const turns = parts[parts.length === 1 ? 0 : j].split('|');
          let bits = [seg.t];
          if (turns.length > 1) {
            bits = seg.t.split(/\s*\.\.\.\s*/).filter(Boolean);
            if (bits.length !== turns.length) bits = seg.t.match(/^.+?[.!?](?= )|[\s\S]+/g).reduce((a, x, n) => (n < turns.length ? [...a, x.trim()] : [...a.slice(0, -1), a.at(-1) + ' ' + x.trim()]), []);
            if (bits.length !== turns.length) { errs.push(`${ch.id}.${l.key}: cannot split ${seg.t}`); return []; }
            bits = bits.map(x => (/[.!?,—]$/.test(x) ? x : x + '...'));
          }
          return turns.map((turn, n) => direct(turn, { ...seg, t: bits[n], turn: n > 0 }));
        });
        function direct(turn, s) {
          const m = turn.match(/^(?:([A-Za-z_]+):)?([a-z]+)([+-]?)(?:~([a-z]+))?$/);
          if (!m || !MOODS[m[2]]) { errs.push(`${ch.id}.${l.key}: bad direction ${d[k]}`); return null; }
          let who = m[1] && (parts.length > 1 || s.q || !l.segs.some(x => x.q)) ? m[1].replace('_', ' ') : null;
          if (who === 'E') who = 'Eisenhorn';
          if (who === 'N') who = narr;
          if (!who) who = l.kind === 'say' ? l.who : s.q ? (s.who || (l.kind === 'reply' ? b.who : 'Eisenhorn')) : narr;
          if (who === 'Glaw') who = 'Pontius';
          const role = l.kind === 'say' || s.q || m[1] && m[1] !== 'N' ? 'say' : 'narr';
          return { who, mood: m[2], k: m[3] === '+' ? 1.25 : m[3] === '-' ? 0.7 : 1, fx: m[4] || '', role, t: s.t, ...(s.turn ? { turn: 1 } : {}) };
        }
        out.push({ ch: ch.id, book: bk.id, key: l.key, kind: l.kind, text: l.text, env: b.env, segs });
      });
    });
  }
  // the closing verdicts
  const seen = new Set();
  for (const rad of [10, 50, 90]) for (const trust of [80, 20]) {
    const v = verdict({ rad, trust });
    for (const [key, text, mood] of [[`v.${v.stance}`, v.text, v.stance === 'radical' ? 'dread' : 'grave'], [`coda.${trust > 50 ? 1 : 0}`, v.coda, trust > 50 ? 'warm' : 'sad']]) {
      if (seen.has(key)) continue; seen.add(key);
      out.push({ ch: 'verdict', book: 'verdict', key, kind: 'verdict', text, env: '', segs: [{ who: 'Archivist', mood, k: 1, fx: '', role: 'narr', t: text }] });
    }
  }
  if (errs.length && strict) throw new Error(errs.join('\n'));
  return strict ? out : { out, errs };
}

// Speakers heard over vox or inside the mind, so the stage leaves them out.
export function afar(lines = script()) {
  const heard = {};
  for (const l of lines) {
    if (l.kind !== 'say') continue;
    const id = `${l.ch}.${l.key.split('.')[0]}`, who = l.segs[0].who, o = ((heard[id] ||= {})[who] ||= { far: 0, near: 0 });
    o[l.segs.every(s => ['vox', 'mind', 'ghost'].includes(s.fx)) ? 'far' : 'near']++;
  }
  const rows = Object.entries(heard).map(([id, o]) => [id, Object.keys(o).filter(w => o[w].far && !o[w].near)]).filter(r => r[1].length);
  return '// Generated by `node tests/eisenhorn/voice/script.mjs --afar`: speakers heard from afar in each scene.\nexport const AFAR = {\n' + rows.map(([id, w]) => `  '${id}': ${JSON.stringify(w).replace(/"/g, "'")},`).join('\n') + '\n};\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--afar') { fs.writeFileSync(path.join(HERE, '../../../games/eisenhorn/core/afar.js'), afar()); process.exit(0); }
  if (process.argv[2] === '--list') {
    for (const bk of compile()) for (const ch of bk.chapters) {
      console.log('# ' + ch.id);
      ch.beats.forEach((b, i) => {
        const lines = beatLines(b, i).map(l => ({ ...l, segs: segments(l) })).filter(l => l.segs.length);
        console.log(`@${i} [${lines.length}] ${b.type}${b.who ? ' ' + b.who : ''}`);
        for (const l of lines) console.log(`  ${l.who || l.kind}: ${l.segs.map(s => (s.q ? `<${s.who ? s.who + ':' : ''}${s.t}>` : s.t)).join(' / ')}`);
      });
    }
  } else {
    const s = script();
    if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(s));
    console.log(s.length, 'lines', s.reduce((n, l) => n + l.segs.length, 0), 'segments');
  }
}
