// Headless check that every benchmark shot is still reached.
//   node tests/dark-city/bench/check.mjs [shots.json] [-v]
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Game, botInput } from '../../../games/dark-city/js/core/game.js';
import { lines } from '../../../games/dark-city/js/story/index.js';
import { story, sets } from '../../../games/dark-city/js/story/content.js';
import { parsePack } from '../../../games/dark-city/js/app/voice.js';
import { Rig } from '../../../games/dark-city/js/view/camera.js';
import { locate, trigger, drive, LIMIT } from './seek.mjs';

const packs = {};
const pack = ch => packs[ch] ||= (() => { const b = fs.readFileSync(new URL(`../../../games/dark-city/assets/voice/${ch}.bin`, import.meta.url)); return parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)).index; })();
export const load = f => JSON.parse(fs.readFileSync(f || new URL('./shots.json', import.meta.url), 'utf8'));

export function reach(s) {
  const ch = story[s.ch], { si, beat } = locate(ch, s), ix = pack(s.ch);
  const g = new Game({ sets, lines, voice: { dur: l => (ix[l.key]?.[2] || 0) / 100, say() {}, stop() {} }, seed: s.seed || 7, deft: true });
  g.botPick = s.pick || 0; g.start(ch, { scene: si, beat });
  const cond = trigger(s), rig = new Rig(), dt = 1 / 30;
  let t = 0;
  while (cond && !cond(g) && !g.leaving && t < LIMIT) { g.update(dt, drive(botInput, g, true)); g.events.length = 0; t += dt; }
  const ok = !cond || cond(g), ln = g.line;
  const at = s.line && ln ? Math.min(s.at ?? 1, ln.dur * 0.7) : s.at ?? 1;
  for (let u = 0; u < at && !g.leaving; u += dt) { g.update(dt, drive(botInput, g, false, s.idle)); g.events.length = 0; rig.update(g, dt, null, 16 / 9); }
  const a = ln?.a, d = a ? Math.hypot(...a.face().map((v, i) => v - rig.pos[i])) : 0;
  return { ok, beat, end: g.bi, kind: g.task?.b.k, t: +t.toFixed(1), mode: rig.mode, who: a?.model, inner: ln?.inner, over: ln?.over, vision: g.vision || undefined, left: !!g.leaving, span: a ? +(2 * d * Math.tan(rig.fov * Math.PI / 360)).toFixed(2) : undefined, set: g.setId, g };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), v = args.includes('-v'); let bad = 0;
  for (const s of load(args.find(a => !a.startsWith('-')))) {
    let r; try { r = reach(s); } catch (e) { r = { ok: false, err: e.message }; }
    delete r.g;
    if (!r.ok) bad++;
    if (!r.ok || v) console.log(r.ok ? 'ok  ' : 'FAIL', s.id, JSON.stringify(r));
  }
  console.log(bad ? `${bad} shots not reached` : 'every shot reached');
  process.exit(bad ? 1 : 0);
}
