// Loading and normalising shot lists, and finding adapters.
import fs from 'node:fs';
import path from 'node:path';
import { HOME, DEVICES, TIERS, exists, fail, loadModule, parseSize, hash, slugify } from './util.mjs';

export const ADAPTER_DIRS = slug => [`tests/${slug}/v2`, `tests/${slug}/studio`, `tests/${slug}`];

export function builtinAdapter(slug) {
  for (const f of [`adapters/${slug}/adapter.mjs`, `adapters/${slug}.mjs`]) if (exists(path.join(HOME, f))) return path.join(HOME, f);
  return null;
}
export function findAdapter(slug, repo) {
  for (const d of ADAPTER_DIRS(slug)) for (const n of ['adapter.mjs', 'studio.mjs', 'studio-adapter.mjs', 'adapter.js']) { const f = path.join(repo, d, n); if (exists(f)) return f; }
  return builtinAdapter(slug);
}

// Reads static fields from an adapter without running it.
export function adapterMeta(file) {
  if (!file) return {};
  const src = fs.readFileSync(file, 'utf8'), str = k => new RegExp(`(?:^|[\\s,{])${k}\\s*:\\s*(['"\`])([^'"\`]*)\\1`, 'm').exec(src)?.[2];
  const meta = { slug: str('slug'), title: str('title'), query: str('query'), tierParam: str('tierParam'), gfxParam: str('gfxParam'), hook: str('hook'), path: str('path') };
  for (const k of ['tiers', 'gfxValues']) { const v = new RegExp(`(?:^|[\\s,{])${k}\\s*:\\s*(\\{[^}]*\\})`, 'm').exec(src)?.[1]; if (v) try { meta[k] = new Function(`return ${v}`)(); } catch {} }
  const reuse = /(?:^|[\s,{])reuse\s*:\s*(\d+)/m.exec(src.replace(/\/\/.*$/gm, ''))?.[1]; if (reuse) meta.reuse = +reuse;
  const clock = /(?:^|[\s,{])clock\s*:\s*true/m.test(src); if (clock) meta.clock = true;
  const dyn = /export\s+(?:const|function)\s+query\b/.test(src); if (dyn) meta.dynQuery = true;
  return meta;
}

export function guessSlug(file) {
  const m = /(?:^|\/)(?:tests|games|adapters)\/([a-z0-9-]+)\//.exec(path.resolve(file));
  return m && m[1] !== 'book-kit' ? m[1] : null;
}

// Accepts a slug, an adapter file or a shot list.
export async function resolveTarget(target, repo, o = {}) {
  let adapter = o.adapter ? path.resolve(o.adapter) : null, slug = o.game || null, listFile = null;
  if (target && exists(target) && fs.statSync(target).isFile()) {
    const f = path.resolve(target);
    if (/adapter[^/]*\.m?js$|studio\.m?js$/.test(path.basename(f)) && !/shots/.test(path.basename(f))) adapter ||= f; else listFile = f;
  } else if (target) slug ||= target;
  else if (!slug && !adapter) fail('name a game, an adapter or a shot list');
  let doc = null;
  if (listFile) {
    doc = await loadModule(listFile);
    if (Array.isArray(doc)) doc = { shots: doc };
    else if (!doc.shots && (doc.SHOTS || doc.shots === undefined)) doc = { ...doc, shots: doc.SHOTS || [] };
    slug ||= doc.game || doc.slug;
    if (!adapter && doc.adapter) { adapter = path.resolve(path.dirname(listFile), doc.adapter); if (!exists(adapter)) fail(`adapter not found: ${adapter}`); }
    if (!adapter) for (const n of ['adapter.mjs', 'adapter.js']) { const f = path.join(path.dirname(listFile), n); if (exists(f)) { adapter = f; break; } }
  }
  slug ||= adapterMeta(adapter).slug || (adapter && guessSlug(adapter)) || (listFile && guessSlug(listFile));
  if (!slug) fail('cannot tell which game this is; set "game" in the shot list or pass --game <slug>');
  adapter ||= findAdapter(slug, repo);
  return { slug, adapter, doc, listFile, meta: adapterMeta(adapter) };
}

const qs = q => (!q ? '' : typeof q === 'string' ? q.replace(/^[?&]/, '') : new URLSearchParams(q).toString());

export function normalise(doc, o = {}) {
  const seen = new Set(), defs = doc.defaults || {};
  return (doc.shots || []).map((raw, i) => {
    const s = { ...defs, ...raw };
    if (doc.demo !== undefined) s.demo ??= doc.demo;
    if (doc.query) s.query = [qs(doc.query), qs(s.query)].filter(Boolean).join('&');
    if (defs.opts || raw.opts) s.opts = { ...(defs.opts || {}), ...(raw.opts || {}) };
    s.id = String(raw.id ?? slugify(raw.label || `shot-${i + 1}`));
    if (!/^[\w.-]+$/.test(s.id)) fail(`shot id "${s.id}" may only use letters, digits, dot, dash and underscore`);
    if (seen.has(s.id)) fail(`duplicate shot id "${s.id}"`);
    seen.add(s.id);
    s.label ??= s.id; s.tags = [].concat(s.tags || []);
    if (s.cam?.face !== undefined && !s.tags.includes('face')) s.tags = [...s.tags, 'face'];
    if (o.hud !== undefined) s.hud = o.hud;
    s.hud = !!s.hud;
    if (s.seed === undefined) s.seed = 7;
    if (s.motion === true) s.motion = {};
    if (s.motion) s.motion = { dur: 2, frames: 6, ...s.motion };
    if (s.device && !DEVICES[s.device]) fail(`shot ${s.id}: unknown device ${s.device} (${Object.keys(DEVICES).join(', ')})`);
    if (s.tier && !TIERS.includes(s.tier) && !o.anyTier) fail(`shot ${s.id}: unknown tier ${s.tier}`);
    return s;
  });
}

export function select(shots, { only, tag, skip } = {}) {
  const match = (pats, s) => pats.some(p => (p.includes('*') ? new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(s.id) : p === s.id));
  let out = shots;
  if (only?.length) { out = out.filter(s => match(only, s)); if (!out.length) fail(`no shot matches ${only.join(',')}`); }
  if (skip?.length) out = out.filter(s => !match(skip, s));
  if (tag?.length) out = out.filter(s => tag.some(t => s.tags.includes(t) || s.group === t));
  return out;
}

// Viewport for one shot. Shots with their own size or device ignore --size; --scale applies to all.
export function viewportFor(s, o = {}) {
  const d = s.device ? DEVICES[s.device] : null;
  let [w, h] = s.size ? parseSize(s.size) : d ? d.size : o.size || [1280, 720];
  let dpr = s.dpr ?? d?.dpr ?? o.dpr ?? 1;
  if (o.scale && o.scale !== 1) { w = Math.max(16, Math.round((w * o.scale) / 2) * 2); h = Math.max(16, Math.round((h * o.scale) / 2) * 2); }
  return { w, h, dpr, touch: !!(s.touch ?? d?.touch) };
}

export const shotKey = (s, extra) => { const { label, tags, pick, ref, note, expect, group, ...rest } = s; return hash(rest, extra); };
