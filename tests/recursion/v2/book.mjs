// The record of improvement loops, in the same layout as the kit's `studio loop`, so either tool can
// continue it and `studio deploy` can stamp the commit: <dir>/loops.md, <dir>/loops/history.json,
// <dir>/loops/NNN.jpg and <dir>/loops/frames-NNN.tar. The count also goes on the "Loops:" line of status.md.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const GAINS = ['large', 'medium', 'small'];
export const AREAS = ['places', 'characters', 'props', 'creatures', 'motion', 'effects', 'light'];
const one = s => String(s ?? '').replace(/\s*\n\s*/g, ' ').trim();
export const pad = n => String(n).padStart(3, '0');
export const counted = loops => loops.filter(l => !l.reverted && !l.uncounted);

// Whether the stopping rule allows finishing: 100 loops, or at least 20 with several small gains in a row.
export function verdict(loops, { min = 20, max = 100, run = 4 } = {}) {
  const done = counted(loops), count = done.length;
  let streak = 0; for (let i = count - 1; i >= 0 && done[i].gain === 'small'; i--) streak++;
  const tally = Object.fromEntries(GAINS.map(g => [g, done.filter(l => l.gain === g).length]));
  const state = count >= max ? 'done' : count >= min && streak >= run ? 'diminishing' : 'continue';
  const text = state === 'done' ? `${count} loops: the ${max}-loop limit is reached.`
    : count < min ? `${count} of at least ${min} loops; ${min - count} more before stopping is allowed.`
    : state === 'diminishing' ? `${count} loops and the last ${streak} gave only small gains: stopping is allowed if no worthwhile problem remains.`
    : `${count} loops; returns have not clearly diminished (${streak} small in a row, ${run} needed).`;
  return { count, streak, tally, state, text };
}

// The area that has waited longest, among those the shots cover.
export function nextArea(loops, present) {
  const done = counted(loops), idle = a => { for (let i = done.length - 1; i >= 0; i--) if (done[i].areas?.includes(a)) return done.length - 1 - i; return Infinity; };
  return [...new Set(present)].filter(Boolean).sort((a, b) => idle(b) - idle(a))[0] || null;
}

export function entry(l) {
  const L = [`<!-- loop ${l.n} -->`, `## Loop ${l.n}${l.title ? `: ${one(l.title)}` : ''}${l.reverted ? ' (reverted, not counted)' : l.uncounted ? ' (not counted)' : ''}`, '',
    `- **Problem:** ${one(l.problem)}`, `- **Change:** ${one(l.fix)}`, `- **Gain:** ${l.gain || 'unrated'}`];
  if (l.areas?.length) L.push(`- **Area:** ${l.areas.join(', ')}`);
  if (l.shots) L.push(`- **Shots:** ${l.changed?.length ?? 0} of ${l.shots.length} changed${l.changed?.length ? ` (${l.changed.slice(0, 10).join(', ')}${l.changed.length > 10 ? ', …' : ''})` : ''}${l.stats ? `; ${l.stats}` : ''}`);
  if (l.note) L.push(`- **Note:** ${one(l.note)}`);
  if (l.sheet) L.push(`- **Sheet:** [${path.basename(l.sheet)}](${l.sheet})`);
  L.push(`- **Deployed:** ${l.deployed ? `\`${l.deployed}\`` : 'not yet'}`, `<!-- /loop ${l.n} -->`);
  return L.join('\n');
}

// Inserts or replaces entries and refreshes the summary, leaving other text alone.
export function patchLog(text, h, entries) {
  let t = text || `# ${h.title || h.game} improvement loops\n\n`;
  const v = verdict(h.loops, h.rules), last = [...h.loops].reverse().find(l => l.deployed), unrated = counted(h.loops).filter(l => !l.gain).length;
  const sum = `<!-- summary -->\n**Loops completed: ${v.count}** (${GAINS.map(g => `${v.tally[g]} ${g}`).join(', ')}${unrated ? `, ${unrated} unrated` : ''}). ${v.text}${last ? ` Last deploy: \`${last.deployed}\` at loop ${last.n}.` : ''}\n<!-- /summary -->`;
  const S = /<!-- summary -->[\s\S]*?<!-- \/summary -->/;
  t = S.test(t) ? t.replace(S, () => sum) : /^# .*$/m.test(t) ? t.replace(/^# .*$/m, m => `${m}\n\n${sum}`) : `${t.trimEnd()}\n\n${sum}\n`;
  for (const e of entries) {
    const re = new RegExp(`<!-- loop ${e.n} -->[\\s\\S]*?<!-- /loop ${e.n} -->`);
    t = re.test(t) ? t.replace(re, () => entry(e)) : `${t.trimEnd()}\n\n${entry(e)}\n`;
  }
  return t;
}

export class Book {
  constructor(dir, { game = 'recursion', title = 'Recursion', keep = 3 } = {}) {
    this.dir = dir; this.keep = keep; this.store = path.join(dir, 'loops'); this.md = path.join(dir, 'loops.md'); this.file = path.join(this.store, 'history.json');
    this.h = fs.existsSync(this.file) ? JSON.parse(fs.readFileSync(this.file, 'utf8')) : { game, loops: [], seen: {}, marks: {}, config: {} };
    this.h.title ||= title;
  }
  get loops() { return this.h.loops; }
  get next() { return (this.loops.at(-1)?.n || 0) + 1; }
  get count() { return counted(this.loops).length; }
  get verdict() { return verdict(this.loops, this.h.rules); }
  // The latest loop still standing.
  get head() { return counted(this.loops).at(-1) || null; }

  tar(id) { return path.join(this.store, `frames-${id}.tar`); }
  pack(id, dir) {
    const tmp = path.join(os.tmpdir(), `rc-frames-${process.pid}.tar`);
    execFileSync('tar', ['-cf', tmp, '-C', dir, '.']); fs.mkdirSync(this.store, { recursive: true }); fs.copyFileSync(tmp, this.tar(id)); fs.rmSync(tmp);
  }
  // Unpacks the frames the next loop compares with. False when that is the baseline.
  unpack(dir) {
    const id = this.h.head; if (!id || id === '000' || !fs.existsSync(this.tar(id))) return false;
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    execFileSync('tar', ['-xf', this.tar(id), '-C', dir]); return true;
  }
  push(id, dir) {
    this.pack(id, dir);
    const h = this.h; h.head = id; h.kept = [...(h.kept || []).filter(k => k !== id), id];
    while (h.kept.length > this.keep) fs.rmSync(this.tar(h.kept.shift()), { force: true });
  }

  // l: { problem, fix, gain, areas, shots, changed, stats, note, sheet, commit, deployed }; frames: a folder to keep.
  add(l, { frames, baseline } = {}) {
    if (!l.problem || !l.fix) throw new Error('say what was wrong and what changed');
    if (!GAINS.includes(l.gain)) throw new Error(`gain must be one of ${GAINS.join(', ')}`);
    const h = this.h, n = this.next, e = { n, at: new Date().toISOString(), ...l, before: h.head };
    if (baseline && !h.baseRev) { this.pack('base', baseline); h.baseRev = Date.now().toString(36); }
    if (frames) { e.frames = pad(n); this.push(e.frames, frames); }
    for (const id of l.shots || []) { h.seen[id] = { ...h.seen[id], captured: n }; if (l.changed?.includes(id)) { h.seen[id].touched = n; delete h.marks[id]; } }
    h.loops.push(e); this.save([e]); return e;
  }
  revert(note, baseline) {
    const l = this.head, h = this.h; if (!l) throw new Error('no loop to revert');
    l.reverted = true; if (note) l.note = note;
    if (l.frames && h.head === l.frames) {
      if (l.before && h.kept?.includes(l.before)) h.head = l.before;
      else if (!l.before && baseline) this.push('000', baseline);
    }
    this.save([l]); return l;
  }
  deploy(sha) {
    const hit = this.loops.filter(l => !l.prior && !l.reverted && !l.deployed);
    for (const l of hit) l.deployed = sha;
    this.save(hit); return hit;
  }
  save(entries = []) {
    fs.mkdirSync(this.store, { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.h, null, 1) + '\n');
    fs.writeFileSync(this.md, patchLog(fs.existsSync(this.md) ? fs.readFileSync(this.md, 'utf8') : '', this.h, entries));
    const f = path.join(this.dir, 'status.md');
    if (fs.existsSync(f)) { const s = fs.readFileSync(f, 'utf8'), t = s.replace(/^((?:- )?Loops: )\d+/m, `$1${this.count}`); if (t !== s) fs.writeFileSync(f, t); }
  }
}
