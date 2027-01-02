// Dumps every piece of text the game can voice, for script.py.
import { VERSES, COMICS, PASSAGES, WORDS } from '../../../games/templeos/core/data/words.js';
import { PROGRAMS, TOUR, CATS } from '../../../games/templeos/core/catalog.js';
import { DOCS } from '../../../games/templeos/core/docs.js';
import { DEMOS } from '../../../games/templeos/core/demos.js';
import * as L from '../../../games/templeos/core/lines.js';
console.log(JSON.stringify({
  verses: VERSES, passages: PASSAGES, comics: COMICS.map(([n, l]) => [n, L.comicLines(l).filter(x => x[0] !== '|')]),
  programs: PROGRAMS.map(({ id, title, cat, blurb }) => ({ id, title, cat, blurb })), tour: TOUR, cats: CATS,
  lore: L.LORE, hub: L.HUB, elders: L.ELDERS, intro: L.INTRO, disputes: L.DISPUTES.map((_, i) => [L.dispute(i, false), L.dispute(i, true)]),
  help: L.EGYPT_HELP, canaan: L.CANAAN, god: L.GOD, vocab: WORDS.split(' '), patterns: L.PATTERNS.map(p => p[1]),
  demos: DEMOS.map(d => [d.id, d.about]),
  docs: DOCS.map(d => ({ id: d.id, shelf: d.shelf, paras: L.docParas(d.body) })),
}));
