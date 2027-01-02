// Prints a map of every scene against the film, with what the player does in it.
//   node tests/the-hangover/tools/coverage.mjs [chapter|act|all]
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';
import { autoplay } from '../../../games/the-hangover/js/core/autoplay.js';
import { loadChapter } from '../../../games/the-hangover/js/core/registry.js';

const clock = s => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const what = process.argv[2] || 'all';
let scenes = 0, total = 0;
for (const c of CHAPTERS.filter(c => what === 'all' || what === c.id || what === c.act)) {
  const ch = await loadChapter(c.id), acts = ch.scenes.map(() => []), goals = ch.scenes.map(() => new Set());
  const add = (g, k) => { const a = acts[g.index]; if (a && a.at(-1) !== k) a.push(k); };
  let inside = 0;
  const r = await autoplay(ch, {
    spy(e, g) {
      if (e.type === 'piece') { inside += e.on ? 1 : -1; if (e.on) add(g, e.kind); }
      else if (e.type === 'scene') inside = 0;
      else if (!inside && e.type === 'game' && e.on) add(g, e.kind);
      else if (!inside && e.type === 'menu') add(g, 'choice');
      else if (e.type === 'goal' && goals[g.index]) goals[g.index].add(e.text.replace(/\s*\(\d+\/\d+\)$/, ''));
    },
    each(g) { if (!inside) for (const j of g.jobs) if (j.kind === 'react') add(g, 'prompt'); else if (j.kind === 'use') add(g, 'interact'); else if (j.kind === 'reach') add(g, 'walk'); },
  });
  scenes += ch.scenes.length; total += r.time;
  console.log(`\n### ${CHAPTERS.indexOf(c) + 1}. ${c.title} (\`${c.id}\`)\n\nFilm ${clock(c.film[0])}–${clock(c.film[1])}, about ${Math.round(r.time / 60 * 10) / 10} min of play, ${count(Object.keys(ch.lines || {}).length, 'line')}, ${count((ch.clues || []).length, 'clue')}, ${count((ch.photos || []).length, 'photo')}.\n`);
  console.log('| Scene | Film | Place | Play | Goals |\n| --- | --- | --- | --- | --- |');
  ch.scenes.forEach((s, i) => console.log(`| ${s.title} | ${s.film ? `${clock(s.film[0])}–${clock(s.film[1])}` : `lines ${s.script?.join('–')}`} | ${s.place || ''} | ${[...new Set(acts[i])].join(', ') || 'watch'} | ${[...goals[i]].slice(0, 4).join('; ').replace(/\|/g, '/')} |`));
}
console.log(`\n${scenes} scenes, about ${Math.round(total / 60)} minutes on autopilot.`);
