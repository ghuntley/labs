// Lists every scene with the set and variant it plays in.
//   node tests/dark-city/bake/scenes.mjs > scenes.json
import { Game } from '../../../games/dark-city/js/core/game.js';
import { sets, story } from '../../../games/dark-city/js/story/content.js';
import { lines } from '../../../games/dark-city/js/story/index.js';
import { variantKey } from '../../../games/dark-city/js/bake/codec.js';

const out = [];
for (const ch in story) story[ch].scenes.forEach((s, si) => {
  try {
    const g = new Game({ sets, lines, voice: { dur: () => 1, say() {}, stop() {} }, seed: 7, deft: true });
    g.start(story[ch], { scene: si, beat: 0 });
    const k = g.kit, env = typeof k.def.env === 'object' && k.def.env ? k.def.env : {};
    out.push({ ch, sc: s.id, set: g.setId, opts: s.opts || {}, key: variantKey(s.opts), interior: !!k.interior, look: g.look, bounds: k.bounds, off: env.bake === false });
  } catch (e) { console.error(`${ch}/${s.id}: ${e.message}`); }
});
console.log(JSON.stringify(out));
