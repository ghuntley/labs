// Plays chapters headlessly with the autopilot.
// node tests/dark-city/play.mjs [chapter...]
import { Game, botInput } from '../../games/dark-city/js/core/game.js';
import { sets, story } from '../../games/dark-city/js/story/content.js';
import { lines } from '../../games/dark-city/js/story/index.js';

export function play(id, { pick = 0, limit = 400, skip = true, from } = {}) {
  const heard = new Set();
  const g = new Game({ sets, lines, voice: { dur: () => 0.5, say: l => heard.add(l.group), stop() {} } });
  g.botPick = pick; g.botThorough = pick === 3; // also takes optional finds and tries one wrong answer
  g.start(story[id], from);
  let t = 0, stuck = 0, key = ''; const fails = [];
  const dt = 1 / 30;
  while (!g.ended) {
    const inp = botInput(g);
    g.update(dt, inp); t += dt; stuck += dt;
    for (const e of g.events) { if (e.type === 'fail') fails.push(`${g.scene.id}#${g.bi} ${e.why}`); }
    g.events.length = 0;
    const k = g.si + ':' + g.bi; if (k !== key) { key = k; stuck = 0; }
    if (stuck > limit || g.fails > 3) return { ok: false, g, t, heard, fails, where: `${id}/${g.scene.id}#${g.bi} ${g.task?.b.k} "${g.goal}" at ${g.me?.p.map(v => v.toFixed(1))}` };
  }
  return { ok: true, g, t, heard, fails };
}
if (process.argv[1]?.endsWith('play.mjs')) {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(story);
  let bad = 0;
  for (const id of ids) {
    try {
      const r = play(id), r2 = play(id, { pick: 1 }), r3 = play(id, { pick: 2 });
      const all = Object.keys(lines(id)), miss = all.filter(x => !r.heard.has(x) && !r2.heard.has(x) && !r3.heard.has(x));
      console.log(`${r.ok ? 'ok ' : 'BAD'} ${id} ${r.t.toFixed(0)}s ${r.where || r2.where || ''} ${r.g.warps ? 'warps ' + r.g.warps : ''} ${r.fails.length ? 'fails ' + r.fails : ''} ${miss.length ? 'unheard ' + miss : ''}`);
      if (!r.ok || !r2.ok) bad++;
      // resume from every beat
      if (r.ok) story[id].scenes.forEach((s, si) => s.beats.forEach((b, bi) => { const g = new Game({ sets, lines }); g.start(story[id], { scene: si, beat: bi }); g.update(1 / 30, botInput(g)); }));
    } catch (e) { bad++; console.log('ERR', id, e.stack.split('\n').slice(0, 4).join(' | ')); }
  }
  process.exitCode = bad ? 1 : 0;
}
