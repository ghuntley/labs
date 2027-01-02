// Plays the dojo lessons with simulated players of different skill and reports how long each takes.
//   node tests/the-matrix/training/spar.mjs [bot|novice|masher|idle] [difficulty] [touch]
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { makeEnv } from '../../../games/the-matrix/core/headless.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { rng } from '../../../games/the-matrix/core/util.js';

// A stand-in for a human: reads the objective, reacts late and sometimes wrongly.
export function human(kind, seed = 1) {
  const r = rng(seed); let cd = 0, seen = null, plan = null, holdT = 0;
  return (g, dt) => {
    const inp = g.input, p = g.player, enc = g.combat.enc; inp.mx = inp.my = 0;
    if (!enc || !p?.f || kind === 'idle') { inp.down.counter = false; return; }
    const e = enc.list[0], text = enc.spec.text, want = /Block/.test(text) ? 'block' : /Dodge/.test(text) ? 'dodge' : /Counter/.test(text) ? 'counter' : /Break free/.test(text) ? 'grab' : /heavy|decisive/i.test(text) ? 'heavy' : 'light';
    cd -= dt; holdT -= dt; if (holdT <= 0) inp.release('counter');
    const d = p.distTo(e); if (d > 1.8) g.setMove((e.pos[0] - p.pos[0]) / d, (e.pos[2] - p.pos[2]) / d);
    if (p.f.state === 'grabbed') { if (cd <= 0) { inp.tap('attack'); cd = 0.18; } return; }
    if (kind === 'masher') { if (cd <= 0) { inp.tap('attack'); cd = 0.15; } return; }
    const t = e.f?.tele;
    if (t && t !== seen) { seen = t; const ok = r() < 0.6; plan = { at: g.time + r.range(0.25, 0.6), k: !ok ? null : t.unblockable ? 'dodge' : want === 'block' ? 'block' : want === 'dodge' ? 'dodge' : 'counter' }; }
    if (plan && g.time >= plan.at) { if (plan.k === 'block') { inp.press('counter'); holdT = 0.8; } else if (plan.k) inp.tap(plan.k); plan = null; }
    if (['light', 'heavy'].includes(want) && cd <= 0) { inp.tap(want === 'heavy' && r() < 0.6 ? 'heavy' : r() < 0.15 ? 'heavy' : 'attack'); cd = r.range(0.2, 0.5); }
  };
}

export async function spar(kind = 'bot', difficulty = 1, seed = 1, device = 'keys') {
  const ch = await loadChapter('dojo'), g = new Game(makeEnv(), { headless: true, quiet: true, auto: true, autoSkip: true, difficulty, seed });
  const out = [], drive = human(kind, seed), dt = 1 / 30;
  g.tap = e => { if (e.type === 'fightEnd') out.push({ text: e.enc.spec.text, sec: +e.t.toFixed(1), meter: g.ui.meter?.label, done: (g.ui.meter?.v ?? 0) >= 1, taken: Math.round(e.taken) }); };
  g.input.device = device; g.input.assist = device !== 'keys';
  await g.start(ch, ch.beats.findIndex(b => b.id === 'strike'));
  while (g.state === 'play' && g.beat < 7 && g.realTime < 900) {
    if (kind !== 'bot') { g.auto = !g.combat.enc; if (!g.auto) drive(g, dt); }
    g.step(dt); await flush();
  }
  if (g.error) throw g.error;
  return out;
}
if (process.argv[1] === import.meta.filename) console.table(await spar(process.argv[2] || 'bot', +(process.argv[3] ?? 1), 1, process.argv[4] || 'keys'));
