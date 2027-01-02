// Compiles tests/three-body-problem/story/*.txt into games/three-body-problem/js/story.js.
//
//   = id | Title | part | chapters | blurb         chapter
//   @ id | Title | set | player | k=v k=v          scene
//   % 7:12-14                                      source chapter and paragraphs for what follows
//   who.emo[direction]: text                       spoken line (emo! = stronger)
//   !kind [arg] k=v flag | Objective               gameplay beat
//   * spot flags | Label | fact                    item of a !find / !sketch beat
//   ? Question            > Option                 timed choice (?@12 sets seconds, ?@0 untimed)
//   > [flag,heart+1] Label {Toast}                 option that sets flags and adjusts standing
//   >? [flag] Label                                option offered only when the condition holds (a second [flag] is set)
//   >...                                           what happens when the timer runs out
//   [flag] line   [!flag] line   [heart>=2] line   conditional line, card or direction
//   !deduce | Question    > right   >! wrong       deduction
//   .                                              closes a block
//   ~ command args                                 stage direction
//   + Title | text                                 archive card
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { VOICES } from '../../games/three-body-problem/js/cast.js';

const dir = new URL('./story/', import.meta.url);
const out = new URL('../../games/three-body-problem/js/story.js', import.meta.url);
const BLOCKS = new Set(['find', 'sketch', 'deduce']);
export const voiceOf = who => VOICES[who] ?? who;
export const lineId = (who, emo, text) => createHash('sha1').update(`${voiceOf(who)}|${emo}|${text}`).digest('hex').slice(0, 10);

function opts(str, o = {}) {
  for (const tok of str.trim().split(/\s+/).filter(Boolean)) {
    const i = tok.indexOf('=');
    if (i < 0) { if (o.arg === undefined) o.arg = tok; else (o.flags ??= []).push(tok); continue; }
    const k = tok.slice(0, i), v = tok.slice(i + 1);
    o[k] = /^-?\d+(\.\d+)?$/.test(v) ? +v : v.includes(',') ? v.split(',') : v;
  }
  return o;
}

export function compile() {
  const chapters = [], lines = [];
  for (const f of readdirSync(dir).filter(f => f.endsWith('.txt')).sort()) {
    let ch, sc, block, list, page = '';
    readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((raw, i) => {
      let s = raw.trim(); const where = `${f}:${i + 1}`;
      if (!s || s.startsWith('//')) return;
      let cond;
      const cm = s.match(/^\[([^\]]+)\]\s*(.*)$/);
      if (cm) { cond = cm[1]; s = cm[2]; }
      const push = b => { if (cond) b.if = cond; list.push(b); };
      const parts = t => t.split('|').map(x => x.trim());
      const fail = m => { throw new Error(`${where}: ${m}: ${s}`); };
      if (s[0] === '=') {
        const [id, title, part, pages, blurb] = parts(s.slice(1));
        ch = { id, title, part: +part, pages, blurb, scenes: [] }; chapters.push(ch); page = pages; return;
      }
      if (s[0] === '@') {
        if (block) fail('unclosed block');
        const [id, title, set, who, o = ''] = parts(s.slice(1));
        sc = { id, title, set, who, o: opts(o), beats: [], p: '' };
        if (typeof sc.o.cast === 'string') sc.o.cast = [sc.o.cast];
        ch.scenes.push(sc); list = sc.beats; return;
      }
      if (s[0] === '%') { page = s.slice(1).trim(); return; }
      if (!sc.p) sc.p = page;
      sc.q = page;
      if (s === '.') { if (block) { block = null; list = sc.beats; } return; }
      if (s[0] === '~') { const [c, ...a] = s.slice(1).trim().split(/\s+/); push({ c, a }); return; }
      if (s[0] === '+') { const [h, d] = parts(s.slice(1)); if (!d) fail('card'); push({ card: h, d, p: page }); return; }
      if (s[0] === '?') {
        if (block) fail('nested');
        const tm = s.match(/^\?(?:@(\d+))?\s*(.*)$/);
        block = { k: 'choice', g: tm[2], secs: tm[1] === undefined ? 14 : +tm[1], items: [] }; push(block); return;
      }
      if (s[0] === '!') {
        if (block) fail('nested');
        const [head, g] = parts(s.slice(1));
        const [k, ...rest] = head.split(/\s+/);
        const b = { k, g, ...opts(rest.join(' ')) };
        if (['keep', 'seated', 'any', 'slow', 'blocked', 'opt'].includes(b.arg)) { b[b.arg] = 1; delete b.arg; }
        for (const fl of b.flags ?? []) b[fl] = 1;
        delete b.flags;
        if (k === 'code' || k === 'morse') b.arg = String(b.arg);
        if (cond) b.if = cond;
        sc.beats.push(b);
        if (BLOCKS.has(k)) { b.items = []; block = b; }
        return;
      }
      if (s[0] === '*') {
        if (!block?.items) fail('stray item');
        const [head, label, fact] = parts(s.slice(1));
        const [at, ...fl] = head.split(/\s+/);
        const it = { at, label, fact: fact ?? '', beats: [] };
        if (fl.length) it.f = fl[0];
        block.items.push(it); list = it.beats; return;
      }
      if (s[0] === '>') {
        if (!block?.items) fail('stray option');
        const bad = s[1] === '!', gate = s[1] === '?', mute = s.startsWith('>...');
        let label = s.slice(mute ? 4 : bad || gate ? 2 : 1).trim();
        const it = { label: '', beats: [] };
        if (bad) it.bad = 1;
        if (mute) it.mute = 1;
        let mm;
        while ((mm = label.match(/^\[(\?)?([^\]]+)\]\s*/))) {
          if ((gate && !it.if) || mm[1]) it.if = mm[2]; else it.set = mm[2].split(',').map(x => x.trim());
          label = label.slice(mm[0].length);
        }
        if ((mm = label.match(/\s*\{([^}]*)\}$/))) { it.note = mm[1]; label = label.slice(0, mm.index); }
        it.label = label || '...';
        block.items.push(it); list = it.beats; return;
      }
      const m = s.match(/^([a-z][a-z0-9]*)\.([a-z]+)(!?)(?:\[([^\]]+)\])?:\s*(.+)$/);
      if (!m) fail('cannot parse');
      const [, who, emo, hot, d = '', t] = m;
      const id = lineId(who, emo, t);
      push(d.startsWith('thinking') ? { w: who, e: emo, t, id, th: 1 } : { w: who, e: emo, t, id });
      lines.push({ id, ch: ch.id, who, voice: voiceOf(who), emo, hot: !!hot, dir: d, text: t, p: page });
    });
    if (block) throw new Error(`${f}: unclosed block`);
  }
  return { chapters, lines };
}

export const source = () => '// Generated by tests/three-body-problem/compile.mjs from tests/three-body-problem/story. Do not edit.\nexport const CHAPTERS = [\n' +
  compile().chapters.map(({ scenes, ...c }) => JSON.stringify(c).slice(0, -1) + ',"scenes":[\n' + scenes.map(s => JSON.stringify(s)).join(',\n') + ']}').join(',\n') + '\n];\n';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--lines') { writeFileSync(process.argv[3], JSON.stringify(compile().lines)); }
  else { mkdirSync(new URL('.', out), { recursive: true }); writeFileSync(out, source()); console.log('wrote story.js'); }
}
