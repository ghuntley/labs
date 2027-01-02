// Refreshes the scene index and the content hashes that keep browsers from
// serving stale scripts, styles and assets. Run after changing the game:
//   node tests/the-hangover/stamp.mjs
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CHAPTERS } from '../../games/the-hangover/js/core/chapters.js';
import { loadChapter } from '../../games/the-hangover/js/core/registry.js';
import { OWNERS } from './owners.mjs';
import { autoplay } from '../../games/the-hangover/js/core/autoplay.js';
import * as C from '../../games/the-hangover/js/core/catalog.js';

// Everyone and everything a chapter puts on stage, so it can be fetched up front.
const shared = new Set([...Object.keys(C.VEHICLES), ...C.MODELS, ...C.ITEMS, 'snapshot']);
function scout() {
  const cast = new Set(), props = new Set();
  const look = g => {
    for (const a of g.actors.values()) { cast.add(a.creature || `${a.who}:${a.look}`); for (const i of Object.values(a.hands)) if (shared.has(i)) props.add(i); }
    for (const t of g.things.values()) for (const m of [t.model, t.data.item]) if (shared.has(m)) props.add(m);
    if (shared.has(g.ui.game?.item)) props.add(g.ui.game.item);
  };
  return { look, cast, props };
}

const root = new URL('../../games/the-hangover/', import.meta.url);
const has = f => existsSync(new URL(f, root));
const read = f => readFileSync(new URL(f, root));
const list = d => (has(d) ? readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? list(d + e.name + '/') : [d + e.name])).sort() : []);
const hash = (...parts) => { const h = createHash('sha1'); for (const p of parts) h.update(p); return h.digest('hex').slice(0, 8); };

export async function index() {
  const out = {};
  for (const c of CHAPTERS) {
    const ch = await loadChapter(c.id);
    const s = scout();
    const r = await autoplay(ch, { quick: true, limit: 240, each: s.look });
    const par = Math.round(r.stats.score / 50) * 50;
    out[c.id] = {
      par, cast: [...s.cast].sort(), props: [...s.props].sort(),
      scenes: ch.scenes.map(s => s.title),
      clues: (ch.clues || []).map(({ id, title, text = '', time = '', scene = 0 }) => ({ id, title, text, time, scene })),
      photos: (ch.photos || []).slice(0, 4).map(({ id, title, text = '', art = '' }) => ({ id, title, text, art })),
    };
  }
  const credits = OWNERS.map(o => `assets/${o}/CREDITS.md`).filter(has);
  const thumbs = CHAPTERS.map(c => c.id).filter(id => has(`assets/ui/thumbs/${id}.webp`));
  return `// Written by tests/the-hangover/stamp.mjs.\nexport const INDEX = {\n${Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}\n};\nexport const CREDITS = ${JSON.stringify(credits)};\nexport const THUMBS = ${JSON.stringify(thumbs)};\nexport const BACKDROP = ${has('assets/ui/backdrop.webp')};\n`;
}

export async function stamped() {
  const next = { 'js/ui/index-data.js': await index() };
  const stamps = {};
  if (has('assets/')) for (const d of readdirSync(new URL('assets/', root), { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name).sort()) stamps[d] = hash(...list(`assets/${d}/`).flatMap(f => [f, read(f)]));
  next['js/ui/stamps.js'] = `// Written by tests/the-hangover/stamp.mjs.\nexport const STAMPS = ${JSON.stringify(stamps)};\n`;
  const v = f => `${f}?v=${hash(next[f] ?? read(f))}`;
  const mods = [...new Set([...list('js/'), ...list('vendor/'), 'js/ui/index-data.js'])].filter(f => /\.m?js$/.test(f)).sort();
  const map = `<script data-cfasync="false" type="importmap">{"imports":{\n${mods.map(f => `"./${f}":"./${v(f)}"`).join(',\n')}\n}}</script>\n`;
  let css = String(read('style.css')).replace(/url\((assets\/ui\/[^)?]+)(\?v=\w+)?\)/g, (m, f) => `url(${f}?v=${hash(read(f))})`);
  next['style.css'] = css;
  next['index.html'] = String(read('index.html')).replace(/<script data-cfasync="false" type="importmap">[\s\S]*?<\/script>\n/, '')
    .replace('<script data-cfasync="false" type="module" src="../touch-lock.js">', m => map + m)
    .replace(/href="style\.css[^"]*"/, `href="${v('style.css')}"`)
    .replace(/src="js\/ui\/main\.js[^"]*"/, `src="${v('js/ui/main.js')}"`);
  return Object.entries(next).map(([f, want]) => [f, has(f) ? String(read(f)) : '', want]);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [f, now, want] of await stamped()) if (now !== want) { writeFileSync(new URL(f, root), want); console.log('stamped', f); }
