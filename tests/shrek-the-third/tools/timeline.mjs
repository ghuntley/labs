// Maps the film onto playable scenes by playing every chapter. node tools/timeline.mjs [owner|chapter] [--json]
import { autoplay } from '../../../games/shrek-the-third/core/headless.js';
import { CHAPTERS } from '../../../games/shrek-the-third/core/chapters.js';
import { loadChapter } from '../../../games/shrek-the-third/core/registry.js';
import { args } from './lib.mjs';

const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const NAMES = { reach: 'explore', use: 'interact', choose: 'choice', qte: 'quick prompt', brawl: 'brawl' };

export async function survey(id) {
  const ch = await loadChapter(id), B = ch.beats.map(b => ({ id: b.id, title: b.title, film: b.film || [0, 0], sets: new Set(), heroes: new Set(), play: new Set(), goals: new Set(), lines: 0, watch: 0, longest: 0, run: 0, sec: 0, secret: false }));
  const r = await autoplay(ch, {
    limit: 900,
    tap(e, g) { const b = B[g.beat]; if (b && e.type === 'line') b.lines++; },
    each(g) {
      const b = B[g.beat]; if (!b || g.state !== 'play') return;
      b.sec += 1 / 30; if (g.setId) b.sets.add(g.setId); if (g.player) b.heroes.add(g.player.cast);
      if (g.cine) { b.watch += 1 / 30; b.run += 1 / 30; b.longest = Math.max(b.longest, b.run); } else b.run = 0;
      if (g.ui.objective) b.goals.add(g.ui.objective);
      if (g.ui.activity) b.play.add(g.ui.activity.kind);
      for (const t of g.tasks) if (NAMES[t.kind]) b.play.add(NAMES[t.kind]);
      if (!b.secret) for (const p of g.pickups.values()) if (p.kind === 'secret') b.secret = true;
    },
  });
  return { id, state: r.state, time: r.time, lines: Object.keys(ch.lines || {}).length, said: r.said.length, score: r.stats.score, beats: B.map(({ run, ...b }) => ({ ...b, sets: [...b.sets], heroes: [...b.heroes], play: [...b.play], goals: [...b.goals] })) };
}

if (process.argv[1]?.endsWith('timeline.mjs')) {
  const a = args(), want = a._[0], out = [];
  for (const c of CHAPTERS) if (!want || c.owner === want || c.id === want) out.push({ ...c, ...(await survey(c.id)) });
  if (a.json) console.log(JSON.stringify(out));
  else {
    const total = out.reduce((s, c) => s + c.time, 0), beats = out.reduce((s, c) => s + c.beats.length, 0);
    console.log(`# Shrek the Third: timeline\n\n${out.length} chapters, ${beats} scenes, ${Math.round(total / 60)} minutes on autopilot.\n`);
    for (const c of out) {
      console.log(`## ${CHAPTERS.findIndex(x => x.id === c.id) + 1}. ${c.title} (\`${c.id}\`)\n\nFilm ${clock(c.film[0])}–${clock(c.film[1])}, screenplay scenes ${c.script}. ${clock(c.time)} of play, ${c.said}/${c.lines} lines heard in one run${c.state === 'done' ? '' : `, ended ${c.state}`}.\n`);
      console.log('| Film | Scene | Place | Hero | Play | Goals | Length | Longest watch |\n| --- | --- | --- | --- | --- | --- | --- | --- |');
      for (const b of c.beats) console.log(`| ${clock(b.film[0])}–${clock(b.film[1])} | ${b.title}${b.secret ? ' (onion)' : ''} | ${b.sets.join(', ')} | ${b.heroes.join(', ')} | ${b.play.join(', ') || 'scene'} | ${b.goals.slice(0, 4).join('; ').replace(/\|/g, '/')} | ${Math.round(b.sec)} s | ${Math.round(b.longest)} s |`);
      console.log();
    }
  }
}
