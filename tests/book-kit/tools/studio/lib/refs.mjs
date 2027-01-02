// Fetches store screenshots of reference games into /tmp for side-by-side viewing.
// These are copyrighted: they stay out of the repo and out of deliverables.
import fs from 'node:fs';
import path from 'node:path';
import { exists, mkdir, readJSON, writeJSON, slugify, log, fail, sleep } from './util.mjs';
import { mapLimit, listImages } from './image.mjs';

export const REFS = process.env.STUDIO_REFS || '/tmp/refs';

// A few well-regarded looks per genre, for `studio refs --genre <g>`.
export const GENRES = {
  fantasy: ['The Witcher 3: Wild Hunt', "Baldur's Gate 3", 'Kingdom Come: Deliverance II', 'A Plague Tale: Requiem'],
  scifi: ['Starfield', 'Mass Effect Legendary Edition', 'The Expanse: A Telltale Series', 'Dead Space'],
  cyberpunk: ['Cyberpunk 2077', 'Deus Ex: Mankind Divided', 'Observer: System Redux'],
  modern: ['The Last of Us Part I', 'Control Ultimate Edition', 'Max Payne 3', 'Mafia: Definitive Edition'],
  faces: ['Senua’s Saga: Hellblade II', "A Plague Tale: Requiem", 'The Last of Us Part I', 'Detroit: Become Human'],
  nature: ['Red Dead Redemption 2', 'Horizon Forbidden West Complete Edition', 'Ghost of Tsushima DIRECTOR\'S CUT'],
  horror: ['Resident Evil 4', 'SILENT HILL 2', 'Amnesia: The Bunker'],
  war: ['Hell Let Loose', 'Battlefield 1', 'Call of Duty: WWII'],
  space: ['Elite Dangerous', 'EVERSPACE 2', 'Homeworld 3'],
  postapoc: ['Metro Exodus', 'Fallout 4', 'S.T.A.L.K.E.R. 2: Heart of Chornobyl'],
  period: ['Assassin’s Creed Odyssey', 'Indiana Jones and the Great Circle', 'Dishonored 2'],
  strategy: ['Total War: WARHAMMER III', 'Manor Lords', 'Company of Heroes 3'],
  racing: ['Forza Horizon 5', 'Need for Speed Unbound'],
};

async function get(url, json = true, tries = 3) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Mozilla/5.0 studio-refs' } });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return json ? await r.json() : Buffer.from(await r.arrayBuffer());
    } catch (e) { if (i >= tries - 1) throw e; await sleep(800 * (i + 1)); }
  }
}
const normName = s => s.toLowerCase().replace(/[™®©]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export async function findApp(q) {
  const m = /^(?:steam:)?(\d{3,8})$|store\.steampowered\.com\/app\/(\d+)/.exec(String(q).trim());
  if (m) return { id: +(m[1] || m[2]) };
  let items = [];
  // Drop trailing words until the store finds something.
  for (let w = String(q).trim().split(/\s+/); w.length && !items.length; w = w.length > 1 ? w.slice(0, -1) : []) {
    const r = await get(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(w.join(' '))}&l=english&cc=US`);
    items = (r.items || []).filter(i => i.type === 'app' || !i.type);
    if (w.length < String(q).trim().split(/\s+/).length - 2) break;
  }
  if (!items.length) throw new Error(`no store result for "${q}"`);
  const n = normName(q), junk = /soundtrack|artbook|art book|demo|upgrade|dlc|season pass|supporter|costume|pack\b/i;
  const score = (it, i) => { const t = normName(it.name); return (t === n ? 100 : t.startsWith(n) ? 50 : t.includes(n) ? 25 : 0) - (junk.test(it.name) && !junk.test(q) ? 60 : 0) + (it.metascore ? 5 : 0) - i; };
  return items.map((it, i) => ({ it, s: score(it, i) })).sort((a, b) => b.s - a.s)[0].it;
}

export async function fetchRefs(q, { n = 8, out = REFS, force } = {}) {
  const index = path.join(out, 'index.json'), idx = readJSON(index, {});
  const hit = idx[normName(String(q))];
  if (hit && !force && exists(path.join(out, hit, 'info.json'))) { const info = readJSON(path.join(out, hit, 'info.json')); if (info.files.length >= Math.min(n, info.available)) return { ...info, dir: path.join(out, hit) }; }
  const app = await findApp(q);
  const d = (await get(`https://store.steampowered.com/api/appdetails?appids=${app.id}&l=english`))[app.id];
  if (!d?.success) throw new Error(`no store details for ${q}`);
  const shots = d.data.screenshots || [];
  if (!shots.length) throw new Error(`${d.data.name} has no screenshots`);
  const slug = slugify(normName(d.data.name)), dir = mkdir(path.join(out, slug));
  // Spread the choice across the whole gallery.
  const k = Math.min(n, shots.length), chosen = Array.from({ length: k }, (_, i) => shots[k === shots.length ? i : Math.floor((i * shots.length) / k)]);
  const files = await mapLimit(chosen, 4, async (s, i) => {
    const f = `${String(i + 1).padStart(2, '0')}.jpg`, p = path.join(dir, f);
    if (force || !exists(p)) fs.writeFileSync(p, await get(s.path_full, false));
    return f;
  });
  const info = { slug, name: d.data.name.replace(/[™®]/g, ''), appid: app.id, url: `https://store.steampowered.com/app/${app.id}/`, available: shots.length, files };
  writeJSON(path.join(dir, 'info.json'), info);
  const cur = readJSON(index, {}); cur[normName(String(q))] = slug; cur[normName(info.name)] = slug; writeJSON(index, cur);
  return { ...info, dir };
}

// Resolves "cyberpunk-2077/03", "cyberpunk-2077", a path, or a path relative to the shot list.
export function resolveRef(ref, { base = process.cwd(), out = REFS } = {}) {
  if (!ref) return null;
  for (const f of [path.resolve(base, ref), path.resolve(ref), path.join(out, ref), path.join(out, ref + '.jpg')]) if (exists(f) && fs.statSync(f).isFile()) return f;
  const [g, n] = String(ref).split(/[/#:]/);
  if (!exists(out)) return null;
  const dirs = fs.readdirSync(out).filter(d => fs.statSync(path.join(out, d)).isDirectory());
  const d = dirs.find(d => d === slugify(g)) || dirs.find(d => d.startsWith(slugify(g))) || dirs.find(d => d.includes(slugify(g)));
  if (!d) return null;
  const imgs = listImages(path.join(out, d)).filter(f => !/sheet/.test(path.basename(f)));
  return imgs[n ? Math.max(0, (parseInt(n, 10) || 1) - 1) % imgs.length : 0] || null;
}
export function refPool(spec, o = {}) {
  const out = o.out || REFS, res = [];
  for (const s of [].concat(spec)) {
    const d = [path.resolve(s), path.join(out, s)].find(f => exists(f) && fs.statSync(f).isDirectory());
    if (d) {
      const imgs = listImages(d).filter(f => !/^_?sheet/.test(path.basename(f)));
      if (imgs.length) res.push(...imgs); else for (const sub of fs.readdirSync(d)) if (fs.statSync(path.join(d, sub)).isDirectory()) res.push(...refPool(path.join(d, sub), o));
    } else { const f = resolveRef(s, o); if (f) res.push(f); }
  }
  return res;
}
export function refLabel(file) { const i = readJSON(path.join(path.dirname(file), 'info.json'), null); return i ? i.name : path.basename(path.dirname(file)); }

export async function refsCommand(names, o) {
  const qs = [...names];
  for (const g of o.genres || []) { if (!GENRES[g]) fail(`unknown genre ${g}; try ${Object.keys(GENRES).join(', ')}`); qs.push(...GENRES[g]); }
  if (!qs.length) fail(`usage: studio refs "<game>" ["<game>"...] [--n 8] [--genre ${Object.keys(GENRES).slice(0, 4).join('|')}|...]`);
  const got = [];
  for (const q of qs) {
    try { const r = await fetchRefs(q, o); got.push(r); log(`${r.name}: ${r.files.length} images in ${r.dir}`); }
    catch (e) { log(`skipped ${q}: ${e.message}`); }
  }
  if (!got.length) fail('no reference images fetched');
  return got;
}
