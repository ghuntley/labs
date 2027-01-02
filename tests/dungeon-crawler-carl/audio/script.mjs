// Lists every line of text the game speaks, for perform.py.
// node script.mjs > script.json
import { CHAPTERS } from '../../../games/dungeon-crawler-carl/story/chapters.js';
import { FEATS, BOSSES } from '../../../games/dungeon-crawler-carl/core/data.js';
import { spokenChoice, bossLine } from '../../../games/dungeon-crawler-carl/core/spoken.js';

const out = [];
for (const c of CHAPTERS) c.beats.forEach((b, i) => {
  const add = (x, w) => {
    const at = { ch: c.n, b: i, w };
    if (x[0] === 'say') out.push({ ...at, who: x[1], text: x[2] });
    else if (x[0] === 'card') out.push({ ...at, who: 'card', title: x[1], text: x[2] });
    else if (x[0] === 'ach') out.push({ ...at, who: 'ach', title: x[1], text: x[2], tier: x[3]?.tier });
  };
  for (const x of b.start || []) add(x, 's');
  for (const x of b.pre || []) add(x, 'p');
  for (const t of b.tg || []) add(t[1], 't');
  for (const ch of b.ch || []) {
    const s = spokenChoice(ch);
    if (s) out.push({ ch: c.n, b: i, w: 'a', who: s[0], text: s[1], hype: ch[0] });
    add(ch[2], 'c');
  }
  if (b.t === 'boss' && BOSSES[b.a[0]]) out.push({ ch: c.n, b: i, w: 'b', who: 'boss', title: BOSSES[b.a[0]].name, rank: BOSSES[b.a[0]].rank.split(' · ')[0], text: bossLine(BOSSES[b.a[0]]) });
  for (const x of b.mid || []) add(x, 'm');
  for (const x of b.post || []) add(x, 'o');
});
for (const [id, f] of Object.entries(FEATS)) out.push({ ch: 0, b: 0, w: 'f', who: 'ach', id, title: f[0], text: f[1], tier: f[2] || undefined });
process.stdout.write(JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{'));
