// What each scene asks of the player, and how well scenes cover the film.
// node tests/shrek/tools/survey.mjs [chapter|realm|all] [--json out.json]
import { writeFileSync } from 'node:fs';
import { autoplay } from '../../../games/shrek/engine/autoplay.js';
import { CHAPTERS } from '../../../games/shrek/engine/chapters.js';
import { loadChapter } from '../../../games/shrek/engine/registry.js';

export async function survey(c) {
  const ch = await loadChapter(c.id), rows = ch.scenes.map(s => ({ id: s.id, title: s.title, film: s.film, set: s.set, sec: 0, cine: 0, idle: 0, hero: new Set(), does: new Set(), goals: new Set(), lines: 0, secrets: 0, extras: 0, cast: new Set(), music: new Set() }));
  const dt = 1 / 20;
  const r = await autoplay(ch, { dt, limit: 900, before(g) {
    {
      const wrap = (o, k, f) => { const fn = o[k].bind(o); o[k] = (...a) => { f(rows[g.index], ...a); return fn(...a); }; };
      for (const k of Object.keys(g.games)) wrap(g.games, k, R => R.does.add(k));
      wrap(g, 'secret', R => R.secrets++); wrap(g, 'extra', R => R.extras++);
      wrap(g, 'say', R => R.lines++); wrap(g, 'music', (R, m) => R.music.add(m));
      wrap(g, 'prompt', (R, o = {}) => R.does.add('prompt:' + (o.kind || 'press')));
      wrap(g, 'tasks', R => R.does.add('tasks'));
      wrap(g, 'add', (R, w) => R.cast.add(String(w).split(':')[0]));
    }
  }, each(g) {
    const R = rows[g.index];
    R.sec += dt; if (g.player) R.hero.add(g.player.who);
    if (g.ui.goal) R.goals.add(g.ui.goal);
    if (g.ui.game) R.does.add(g.ui.game.kind);
    let busy = false;
    for (const j of g.jobs) if (j.bot) { busy = true; if (!/minigame|prompt/.test(j.kind)) R.does.add(j.kind); }
    if (g.cine && !busy) R.cine += dt; else if (!busy) R.idle += dt;
  } });
  const gaps = []; let at = c.film[0];
  for (const s of [...ch.scenes].sort((a, b) => a.film[0] - b.film[0])) { if (s.film[0] - at > 3) gaps.push([at, s.film[0]]); at = Math.max(at, s.film[1]); }
  if (c.film[1] - at > 3) gaps.push([at, c.film[1]]);
  return { id: c.id, title: c.title, film: c.film, state: r.state, warnings: r.warnings, gaps, total: Object.keys(ch.lines || {}).length, said: r.said.length,
    scenes: rows.map(R => Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v instanceof Set ? [...v] : typeof v === 'number' ? Math.round(v) : v]))) };
}

if (process.argv[1] === import.meta.filename) {
  const a = process.argv.slice(2), opt = k => (a.includes(k) ? a[a.indexOf(k) + 1] : null), sel = a[0] && !a[0].startsWith('--') ? a[0] : 'all';
  const out = [];
  for (const c of CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.realm === sel)) {
    const s = await survey(c); out.push(s);
    const sum = k => s.scenes.reduce((n, r) => n + r[k], 0);
    console.log(`${s.id} ${s.state} ${sum('sec')}s (film ${c.film[1] - c.film[0]}s) cutscene ${Math.round(100 * sum('cine') / Math.max(1, sum('sec')))}% idle ${sum('idle')}s lines ${s.said}/${s.total} secrets ${sum('secrets')} extras ${sum('extras')}${s.gaps.length ? ' GAPS ' + s.gaps.map(g => g.join('-')).join(',') : ''}`);
    for (const r of s.scenes) console.log(`  ${r.id.padEnd(16)} ${r.film.join('-').padEnd(10)} ${String(r.sec).padStart(4)}s c${String(r.cine).padStart(3)} i${String(r.idle).padStart(3)} ${r.hero.join('+').padEnd(8)} ${r.set} | ${r.does.join(' ')} | ${r.goals.slice(0, 3).join(' / ')}`);
    for (const w of s.warnings) console.log('  warning:', w);
  }
  if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify(out, null, 1));
}
