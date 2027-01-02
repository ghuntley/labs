// Writes a shot list covering every scene, for shots.mjs. node scenes.mjs [chapter,...] > list.json
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';
import { loadChapter } from '../../../games/the-hangover/js/core/registry.js';
import { autoplay } from '../../../games/the-hangover/js/core/autoplay.js';

const ids = process.argv[2] ? process.argv[2].split(',') : CHAPTERS.filter(c => c.act === 'afternoon' || c.act === 'homecoming').map(c => c.id);
const at = (process.argv[3] || '0.3,0.7').split(',').map(Number), out = [];
for (const id of ids) {
  const ch = await loadChapter(id), r = await autoplay(ch, { dt: 1 / 20 }), n = String(CHAPTERS.findIndex(c => c.id === id) + 1).padStart(2, '0');
  ch.scenes.forEach((s, i) => at.forEach((u, j) => out.push({ name: `${n}-${id}-${i}-${s.id}-${j}`, ch: id, scene: i, at: Math.max(1.2, (r.scenes[i]?.sec || 10) * u) })));
}
console.log(JSON.stringify(out));
