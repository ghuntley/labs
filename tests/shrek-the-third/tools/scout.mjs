// Lists when each line, activity and brawl begins inside every scene, for choosing shots.
//   node tools/scout.mjs [chapter|owner|all] > scout.json
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { autoplay } from '../../../games/shrek-the-third/core/headless.js';
import { CHAPTERS } from '../../../games/shrek-the-third/core/chapters.js';
import { loadChapter } from '../../../games/shrek-the-third/core/registry.js';
import { GAME, args } from './lib.mjs';

const idx = {};
const voice = (c, id) => { if (!(c in idx)) { const f = join(GAME, `assets/audio/voice/${c}.json`); idx[c] = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}; } return idx[c][id]?.[2] || 0; };
const want = args()._[0] || 'all', out = [];
for (const c of CHAPTERS) {
  if (want !== 'all' && c.id !== want && c.owner !== want) continue;
  const ch = await loadChapter(c.id);
  for (let b = 0; b < ch.beats.length; b++) {
    let act = null, t0 = null; const now = g => +(g.realTime - (t0 ??= g.realTime)).toFixed(2);
    const r = await autoplay(ch, { beat: b, single: true, limit: 400, env: { voice },
      tap(e, g) { if (e.type === 'line') out.push({ ch: c.id, b, t: now(g), line: e.line.id, who: e.line.who, text: e.line.text, dur: e.line.dur, cine: g.cine, seen: !!e.line.actorRef }); },
      each(g) { const t = now(g), k = g.ui.activity?.kind || (g.play?.enc ? 'brawl' : null); if (k && k !== act) out.push({ ch: c.id, b, t, act: k, goal: g.ui.objective, set: g.setId, hero: g.player?.cast }); act = k; } });
    out.push({ ch: c.id, b, t: +r.time.toFixed(1), end: ch.beats[b].id });
  }
}
console.log(JSON.stringify(out).replace(/\},\{/g, '},\n{'));
