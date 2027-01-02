// Regenerates core/chapters.js from the alignment file. node tools/chapters.mjs <alignment.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const A = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const ACTS = [['crown', 'Heavy Is the Crown'], ['heir', 'The Heir'], ['woods', 'Lost in the Woods'], ['revolt', 'Taking Back the Kingdom'], ['show', 'Showtime']];
const q = JSON.stringify;
const src = `// Campaign order. film = [start, end] in seconds of the 2007 film; script = screenplay scenes.
// owner names the folder under story/ that holds the chapter.
export const FILM_PROVISIONAL = ${!!A.provisional};
export const ACTS = [
${ACTS.map(([id, title]) => `  { id: ${q(id)}, title: ${q(title)} },`).join('\n')}
];
export const OWNERS = ['crown', 'quest'];
export const CHAPTERS = [
${A.chapters.map(c => `  { id: ${q(c.id)}, act: ${q(c.act)}, owner: ${q(c.owner)}, title: ${q(c.title)}, hero: ${q(c.hero)}, cast: ${q(c.cast)}, film: [${c.start}, ${c.end}], script: ${q(c.script)}, blurb: ${q(c.blurb)} },`).join('\n')}
];
export const chapterIndex = id => CHAPTERS.findIndex(c => c.id === id);
export const chapterInfo = id => CHAPTERS.find(c => c.id === id);
`;
writeFileSync(resolve(import.meta.dirname, '../../../games/shrek-the-third/core/chapters.js'), src);
