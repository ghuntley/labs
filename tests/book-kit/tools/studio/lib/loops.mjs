// Improvement loops: recapture, compare with the previous loop and the baseline, rank, log.
//
// Durable (e.g. <store>/games/<slug>/):  loops.md, loops/history.json, loops/NNN.jpg,
//   loops/frames-base.tar, loops/frames-NNN.tar (latest few only).
// Working copy: /tmp/studio/loops/<slug>/{base,cur,try,keep/NNN}.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { WORK, BASELINE, exists, mkdir, readJSON, writeJSON, writeAtomic, copyAtomic, log, fail, esc, round, fmtNum, fmtDur, findRepo, gitInfo, parseArgs, list, num, parseSize, median, hash, needFfmpeg } from './util.mjs';
import { resolveTarget, normalise, select, ADAPTER_DIRS } from './shots.mjs';
import { readSet, analyse, diffFiles, measureFile, saveReport } from './survey.mjs';
import { gap } from './metrics.mjs';
import { mapLimit } from './image.mjs';
import { resolveRef, refPool, refLabel } from './refs.mjs';

export const GAINS = ['large', 'medium', 'small'];
export const AREAS = ['places', 'characters', 'props', 'creatures', 'motion', 'effects', 'light'];
const AREA_RE = { characters: /^(faces?|cast|char\w*|people|person|portraits?|close-?ups?|crowds?|hair|cloth\w*|costumes?|npcs?|hero|actors?)$/i, creatures: /^(creatures?|beasts?|monsters?|animals?|aliens?|robots?|enem(y|ies)|boss(es)?)$/i, effects: /^(v?fx|s?fx|effects?|fire|smoke|explosions?|magic|weather|particles?|spells?)$/i, motion: /^(motion|anim\w*|walk\w*|run\w*|combat|fights?|action|movement|traversal)$/i, props: /^(props?|vehicles?|weapons?|items?|objects?|cars?|ships?|clutter|dressing)$/i, light: /^(light\w*|grad(e|ing)|shadows?|exposure|atmos\w*|sky|fog|post)$/i };
export const areaOf = s => s.area || Object.keys(AREA_RE).find(a => (s.tags || []).some(t => AREA_RE[a].test(t))) || Object.keys(AREA_RE).find(a => AREA_RE[a].test(s.group || '')) || 'places';
const pad = n => String(n).padStart(3, '0');
const STORE = '/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul';

// ------------------------------------------------------------------ pure logic
export const counted = h => h.loops.filter(l => !l.reverted && !l.uncounted);
export const changedEnough = d => !!d && (d.mae > 0.6 || d.ssim < 0.995);

// Weakest first. `seen` maps shot id -> { touched, captured } loop numbers.
export function rank(rows, { shots = new Map(), seen = {}, now = 0, marks = {} } = {}) {
  return rows.map(r => {
    const s = shots.get(r.id) || r, why = [];
    let score;
    if (r.failed) { score = 10; why.push('capture failed'); }
    else {
      const g = gap(r, { expect: s.expect, tags: s.tags || r.tags || [] });
      score = g.score;
      for (const [k, v] of Object.entries(g.parts).sort((a, b) => b[1] - a[1]).slice(0, 3)) if (v >= 0.15) why.push(k);
      const errs = (r.flags || []).filter(f => f.level === 'error'); if (errs.length) { score += 5; why.unshift(...errs.map(f => f.flag)); }
      if (r.diff && now > 0) { const still = Math.max(0, (r.diff.ssim - 0.8) / 0.2); score += still * 0.8; if (r.diff.ssim > 0.93) why.push('barely changed from baseline'); }
      const idle = now - (seen[r.id]?.touched || 0);
      if (now >= 3) { score += Math.min(1, idle / 10) * 0.6; if (idle >= 6) why.push(`untouched for ${idle} loops`); }
    }
    if (marks[r.id]) { score += marks[r.id].weight ?? 2; why.unshift(marks[r.id].note || 'marked weak'); }
    score *= s.weight ?? 1;
    return { id: r.id, label: s.label || r.id, area: areaOf(s), score: round(score, 2), why };
  }).sort((a, b) => b.score - a.score);
}

export function nextArea(h, ranked) {
  const present = [...new Set(ranked.map(r => r.area))];
  if (present.length < 2) return null;
  const done = counted(h);
  const last = a => { for (let i = done.length - 1; i >= 0; i--) if ((done[i].areas || []).includes(a)) return done.length - i; return done.length + 5; };
  const worst = a => Math.max(...ranked.filter(r => r.area === a).map(r => r.score));
  return present.map(a => ({ area: a, idle: last(a), v: Math.min(12, last(a)) * 0.25 + worst(a) })).sort((a, b) => b.v - a.v)[0];
}

// Whether the stopping rule allows finishing.
export function verdict(h, { min = 20, max = 100, run = 4 } = {}) {
  const done = counted(h), n = done.length;
  let streak = 0; for (let i = n - 1; i >= 0 && done[i].gain === 'small'; i--) streak++;
  const tally = Object.fromEntries(GAINS.map(g => [g, done.filter(l => l.gain === g).length]));
  const unrated = done.filter(l => !l.gain).map(l => l.n);
  let state, text;
  if (n >= max) { state = 'done'; text = `${n} loops: the ${max}-loop limit is reached.`; }
  else if (n < min) { state = 'continue'; text = `${n} of at least ${min} loops; ${min - n} more before stopping is allowed.`; }
  else if (streak >= run) { state = 'diminishing'; text = `${n} loops and the last ${streak} gave only small gains: stopping is allowed if no worthwhile problem remains.`; }
  else { state = 'continue'; text = `${n} loops; returns have not clearly diminished (${streak} small in a row, ${run} needed).`; }
  return { count: n, streak, tally, unrated, state, text };
}

const oneLine = s => String(s ?? '').replace(/\s*\n\s*/g, ' ').trim();
export function entryText(l) {
  const head = `## Loop ${l.n}${l.title ? `: ${oneLine(l.title)}` : ''}${l.reverted ? ' (reverted, not counted)' : l.uncounted ? ' (not counted)' : ''}`;
  const L = [`<!-- loop ${l.n} -->`, head, '', `- **Problem:** ${oneLine(l.problem)}`, `- **Change:** ${oneLine(l.fix)}`, `- **Gain:** ${l.gain || 'unrated'}`];
  if (l.areas?.length) L.push(`- **Area:** ${l.areas.join(', ')}`);
  if (l.shots) L.push(`- **Shots:** ${l.changed?.length ?? 0} of ${l.shots.length} changed${l.changed?.length ? ` (${l.changed.slice(0, 10).join(', ')}${l.changed.length > 10 ? ', …' : ''})` : ''}${l.stats ? `; ${l.stats}` : ''}`);
  if (l.note) L.push(`- **Note:** ${oneLine(l.note)}`);
  if (l.sheet) L.push(`- **Sheet:** [${path.basename(l.sheet)}](${l.sheet})`);
  L.push(`- **Deployed:** ${l.deployed ? `\`${l.deployed}\`` : 'not yet'}`);
  L.push(`<!-- /loop ${l.n} -->`);
  return L.join('\n');
}
// Inserts or replaces one entry and refreshes the summary, leaving hand-written text alone.
export function patchLog(text, h, l, { title, front } = {}) {
  let t = text || `${front ? front.trimEnd() + '\n\n' : ''}# ${title || h.game} improvement loops\n\n`;
  const v = verdict(h, h.rules);
  const lastDeploy = [...h.loops].reverse().find(x => x.deployed);
  const sum = `<!-- summary -->\n**Loops completed: ${v.count}** (${GAINS.map(g => `${v.tally[g]} ${g}`).join(', ')}${v.unrated.length ? `, ${v.unrated.length} unrated` : ''}). ${v.text}${lastDeploy ? ` Last deploy: \`${lastDeploy.deployed}\` at loop ${lastDeploy.n}.` : ''}\n<!-- /summary -->`;
  if (/<!-- summary -->[\s\S]*?<!-- \/summary -->/.test(t)) t = t.replace(/<!-- summary -->[\s\S]*?<!-- \/summary -->/, () => sum);
  else if (/^# .*$/m.test(t)) t = t.replace(/^# .*$/m, m => `${m}\n\n${sum}`);
  else t = t.trimEnd() + `\n\n${sum}\n`;
  for (const e of [].concat(l || [])) {
    const re = new RegExp(`<!-- loop ${e.n} -->[\\s\\S]*?<!-- /loop ${e.n} -->`);
    t = re.test(t) ? t.replace(re, () => entryText(e)) : t.trimEnd() + '\n\n' + entryText(e) + '\n';
  }
  return t;
}
// Loops logged by hand before this tool was used.
export function priorLoops(text) {
  if (!text || text.includes('<!-- summary -->')) return 0;
  const body = text.replace(/^---[\s\S]*?---/, '');
  const nums = [...body.matchAll(/^\s*(?:#{2,4}\s*)?(?:\*\*)?(?:loop\s*#?)?(\d{1,3})[.):]/gim)].map(m => +m[1]);
  const rows = [...body.matchAll(/^\|\s*(\d{1,3})\s*\|/gm)].map(m => +m[1]);
  return Math.max(0, ...nums, ...rows);
}

// ------------------------------------------------------------------ storage
function tarDir(dir, file) { const tmp = path.join(mkdir(WORK), `t${process.pid}.tar`); execFileSync('tar', ['-cf', tmp, '-C', dir, '.']); copyAtomic(tmp, file); fs.rmSync(tmp); }
function untar(file, dir) { fs.rmSync(dir, { recursive: true, force: true }); mkdir(dir); execFileSync('tar', ['-xf', file, '-C', dir]); }
const cloneDir = (a, b) => { fs.rmSync(b, { recursive: true, force: true }); mkdir(path.dirname(b)); if (exists(a)) fs.cpSync(a, b, { recursive: true, preserveTimestamps: true }); else mkdir(b); };

export function defaultDir(slug) {
  if (process.env.STUDIO_LOOPS) return path.resolve(process.env.STUDIO_LOOPS.replace('<slug>', slug));
  if (exists(path.join(STORE, 'games')) && slug !== 'kit-harness') return path.join(STORE, 'games', slug);
  return path.join(WORK, 'loops-store', slug);
}
function findList(arg, repo) {
  if (arg && exists(arg)) return arg;
  const slugs = arg ? [arg] : [];
  if (!arg) { const m = /tests\/([a-z0-9-]+)/.exec(process.cwd()); if (m) slugs.push(m[1]); }
  for (const s of slugs) for (const d of ADAPTER_DIRS(s)) for (const n of ['shots.json', 'shots.mjs', 'shots.js']) if (exists(path.join(repo, d, n))) return path.join(repo, d, n);
  if (arg) { const b = path.join(path.dirname(new URL(import.meta.url).pathname), '../adapters', arg, 'shots.json'); if (exists(b)) return b; }
  fail(arg ? `no shot list found for ${arg}` : 'name a shot list or a game: studio loop tests/<slug>/v2/shots.json ...');
}

class Book {
  constructor(dir, slug) {
    this.dir = dir; this.store = path.join(dir, 'loops'); this.md = path.join(dir, 'loops.md'); this.file = path.join(this.store, 'history.json');
    this.work = path.join(WORK, 'loops', `${slug}-${hash(path.resolve(dir)).slice(0, 6)}`);
    this.h = readJSON(this.file, null) || { game: slug, loops: [], seen: {}, marks: {}, config: {} };
    if (!this.h.loops.length) { const n = priorLoops(exists(this.md) ? fs.readFileSync(this.md, 'utf8') : ''); for (let i = 1; i <= n; i++) this.h.loops.push({ n: i, prior: true, problem: '(logged by hand)', fix: '' }); if (n) log(`continuing after ${n} hand-written loops in ${this.md}`); }
  }
  p(...a) { return path.join(this.work, ...a); }
  get next() { return (this.h.loops.at(-1)?.n || 0) + 1; }
  get(n) { const l = n === undefined ? this.h.loops.at(-1) : this.h.loops.find(l => l.n === +n); if (!l) fail(n === undefined ? 'no loops yet' : `no loop ${n}`); return l; }
  save(entries, o = {}) {
    mkdir(this.store); writeJSON(this.file, this.h);
    const front = process.env.STUDIO_FRONTMATTER || (o.agent ? `---\ncursor:\n  subagentId: "${o.agent}"\n---` : '');
    writeAtomic(this.md, patchLog(exists(this.md) ? fs.readFileSync(this.md, 'utf8') : '', this.h, entries, { title: this.h.title, front }));
  }
  // Brings the working copy in line with the durable one.
  sync() {
    mkdir(this.work);
    const mark = readJSON(this.p('sync.json'), {});
    if (this.h.baseRev && (mark.base !== this.h.baseRev || !exists(this.p('base/manifest.json')))) { untar(path.join(this.store, 'frames-base.tar'), this.p('base')); mark.base = this.h.baseRev; }
    if (this.h.head && (mark.head !== this.h.head || !exists(this.p('cur/manifest.json')))) {
      const keep = this.p('keep', this.h.head);
      if (exists(path.join(keep, 'manifest.json')) && mark.kept?.[this.h.head]) cloneDir(keep, this.p('cur')); else untar(path.join(this.store, `frames-${this.h.head}.tar`), this.p('cur'));
      mark.head = this.h.head;
    }
    writeJSON(this.p('sync.json'), mark); this.mark = mark;
  }
  pushBase() { this.h.baseRev = Date.now().toString(36); tarDir(this.p('base'), path.join(this.store, 'frames-base.tar')); this.mark.base = this.h.baseRev; writeJSON(this.p('sync.json'), this.mark); }
  pushHead(id, keep = 3) {
    cloneDir(this.p('cur'), this.p('keep', id));
    tarDir(this.p('cur'), path.join(this.store, `frames-${id}.tar`));
    this.h.head = id; this.h.kept = [...(this.h.kept || []).filter(k => k !== id), id];
    while (this.h.kept.length > keep) { const k = this.h.kept.shift(); fs.rmSync(path.join(this.store, `frames-${k}.tar`), { force: true }); fs.rmSync(this.p('keep', k), { recursive: true, force: true }); }
    this.mark.head = id; this.mark.kept = Object.fromEntries(this.h.kept.map(k => [k, 1])); writeJSON(this.p('sync.json'), this.mark);
  }
  restore(id) {
    const keep = this.p('keep', id);
    if (exists(path.join(keep, 'manifest.json'))) cloneDir(keep, this.p('cur')); else untar(path.join(this.store, `frames-${id}.tar`), this.p('cur'));
    this.h.head = id; this.mark.head = id; writeJSON(this.p('sync.json'), this.mark);
  }
}

// Copies chosen shots (or all) from one capture folder into another.
function merge(from, to, ids) {
  const A = readSet(from), mf = path.join(to, 'manifest.json'), B = readJSON(mf, { shots: [] });
  mkdir(to);
  const by = new Map(B.shots.map(s => [s.id, s]));
  for (const s of A.shots) {
    if (ids && !ids.includes(s.id)) continue;
    const { path: src, ...e } = s;
    if (src && exists(src)) { e.file = path.basename(src); fs.copyFileSync(src, path.join(to, e.file)); const st = fs.statSync(src); fs.utimesSync(path.join(to, e.file), st.atime, st.mtime); }
    else if (!e.failed) continue;
    if (e.failed && by.get(e.id)?.file) continue; // keep the last good frame
    for (const k of ['strip', 'video']) if (e.motion?.[k] && exists(path.join(A.dir, e.motion[k]))) fs.copyFileSync(path.join(A.dir, e.motion[k]), path.join(to, e.motion[k]));
    by.set(e.id, e);
  }
  const { shots: _, ...head } = A.manifest || {};
  writeJSON(mf, { ...B, ...head, shots: [...by.values()] });
}

// ------------------------------------------------------------------ sheet
async function loopSheet(items, out, o) {
  const { Press, page, img, statLine, chips, REVIEW_CSS } = await import('./sheet.mjs');
  const refs = items.some(i => i.ref), cols = ['base', ...(o.first ? [] : ['prev']), 'now', ...(refs ? ['ref'] : [])];
  const width = o.width || (refs ? 2200 : 1800);
  const names = { base: 'Baseline', prev: o.prevName || 'Previous', now: o.nowName || 'Now' };
  const css = REVIEW_CSS + `.grid{grid-template-columns:1fr;gap:14px}.sub{color:#b9b7b0;font-size:17px;margin:-6px 0 12px;max-width:1700px}.up{color:#8fd18f}.down{color:#f09080}.same{opacity:.55}.rank{margin-top:16px;font-size:16px;color:#c9c7c0;line-height:1.6}.rank b{color:#fff}`;
  const d = (a, b, k, f = v => v.toFixed(2), good = 1) => (a == null || b == null ? '' : Math.abs(b - a) < (Math.abs(a) * 0.03 + 1e-9) ? '' : ` <span class="${(b - a) * good > 0 ? 'up' : good ? 'down' : ''}">${k} ${f(a)}→${f(b)}</span>`);
  const body = `<header><h1>${esc(o.title)}</h1><p>${esc(o.right || '')}</p></header>${o.sub ? `<div class="sub">${esc(o.sub)}</div>` : ''}<div class="grid">${items.map(i => {
    const ar = Math.min(2.4, Math.max(1.3, i.aspect || 16 / 9)), fit = Math.abs(ar - (i.aspect || ar)) > 0.05 ? ' fit' : '';
    const cell = c => { const x = i[c]; return `<div><div class="cell${c === 'ref' ? '' : fit}" style="aspect-ratio:${ar}">${img(x?.path, x?.failed || (c === 'ref' ? '' : 'none'))}<div class="tag">${esc(c === 'ref' ? (x?.path ? refLabel(x.path) : 'ref') : names[c])}</div></div><div class="st" style="font-size:12px">${esc(statLine(x?.m))}</div></div>`; };
    const a = i.prev?.m, b = i.now?.m;
    const trend = a?.luma && b?.luma ? [d(a.detail, b.detail, 'detail'), d(a.sharpness, b.sharpness, 'sharp'), d(a.cost?.calls, b.cost?.calls, 'dc', Math.round, 0), d(a.cost?.tris, b.cost?.tris, 'tri', fmtNum, 0)].join('') : '';
    return `<section class="${i.same ? 'same' : ''}"><div class="cap">${esc(i.label)}${chips(b)}<em>${i.dPrev ? (i.same ? 'unchanged' : `Δ ${i.dPrev.mae.toFixed(1)}`) : 'new'}${trend}</em></div><div class="row" style="grid-template-columns:repeat(${cols.length},minmax(0,1fr))">${cols.map(cell).join('')}</div>${i.strip ? `<div class="cell" style="margin-top:4px">${img(i.strip)}</div>` : ''}</section>`;
  }).join('')}</div>${o.ranked?.length ? `<div class="rank"><b>Weakest now:</b> ${o.ranked.slice(0, 8).map(r => `${esc(r.id)} ${r.score}${r.why.length ? ` (${esc(r.why.slice(0, 2).join(', '))})` : ''}`).join(' · ')}</div>` : ''}`;
  const press = new Press();
  try { return await press.render(page(css, body, width), out, { width, maxBytes: (o.maxMB || 1.6) * 1e6, quality: 80 }); } finally { await press.close(); }
}

// ------------------------------------------------------------------ commands
const HELP = `studio loop <shots|slug> --problem "..." --fix "..." [--gain large|medium|small]
    Recapture, compare with the previous loop and the baseline, rank weak shots, log the loop.
    --only a,b*  --tag t  --area characters  --worst 6            choose shots
    --note "..."  --title "..."  --focus characters  --ref <refs>  --motion  --video  --max-rows 8
studio loop try <shots> [same selectors]      capture and compare without logging
studio loop rate <gain> [n] [--note ..]       rate the latest (or nth) loop
studio loop revert [n]                        the change was undone; it no longer counts
studio loop deployed <sha> [--loops 3,4]      record a deploy on every undeployed loop
studio loop mark <id> "why" [--clear]         pin a shot you judge weak
studio loop status | rank [--json]            count, stopping rule, weakest shots
studio loop init --from <dir>                 adopt an existing baseline capture
studio loop review <out.jpg>                  baseline/now review sheet from stored frames
Common: --list <shots> --dir <folder for loops.md> --tier --size --gfx --settle --keep 3`;

const SUBS = ['run', 'try', 'rate', 'revert', 'deployed', 'mark', 'status', 'rank', 'init', 'review', 'log', 'help'];

export async function main(argv) {
  const o = parseArgs(argv, { flags: ['json', 'motion', 'video', 'clear', 'dry', 'uncounted', 'allowSame', 'sheet', 'noRef', 'lock', 'keepMarks'] });
  let sub = SUBS.includes(o._[0]) ? o._.shift() : o.dry ? 'try' : 'run';
  if (sub === 'help' || o.help) { console.log(HELP); return; }
  if (sub === 'log') sub = 'run';
  const repo = o.root ? path.resolve(o.root) : findRepo();
  const lastFile = path.join(WORK, 'loops', 'last.json');
  let target = o.list;
  if (!target && ['run', 'try', 'init', 'status', 'rank'].includes(sub) && o._[0] && (exists(o._[0]) || exists(path.join(repo, 'games', o._[0])))) target = o._.shift();
  if (!o.dir) target ||= readJSON(lastFile, {}).list;
  if (!target && !o.dir) {
    // On a fresh machine, find the one game this branch touches.
    const { sh } = await import('./util.mjs');
    const touched = new Set([...(sh('git', ['-C', repo, 'status', '--porcelain']) || '').split('\n'), ...(sh('git', ['-C', repo, 'log', '-5', '--name-only', '--format=']) || '').split('\n')].map(l => /(?:tests|games)\/([a-z0-9-]+)\//.exec(l)?.[1]).filter(s => s && ADAPTER_DIRS(s).some(d => ['shots.json', 'shots.mjs'].some(n => exists(path.join(repo, d, n))))));
    if (touched.size === 1) target = [...touched][0];
  }
  if (!target && !o.dir) fail(HELP);
  const listFile = target ? path.resolve(findList(target, repo)) : null;
  const T = listFile ? await resolveTarget(listFile, repo, o) : { slug: o.game || path.basename(o.dir), doc: { shots: [] } };
  const conf = T.doc.loop || {};
  const book = new Book(path.resolve(o.dir || conf.dir || defaultDir(T.slug)), T.slug), h = book.h;
  if (listFile) writeJSON(lastFile, { list: listFile });
  h.title ||= T.doc.title || T.meta?.title || T.slug;
  if (conf.rules) h.rules = conf.rules;
  const shots = normalise(T.doc), byId = new Map(shots.map(s => [s.id, s]));
  const save = e => book.save(e, { agent: o.agent });
  const gainOf = g => { if (g === undefined) return undefined; const v = { l: 'large', big: 'large', m: 'medium', med: 'medium', s: 'small' }[g] || String(g).toLowerCase(); if (!GAINS.includes(v)) fail(`gain must be one of ${GAINS.join(', ')}`); return v; };

  // ---- bookkeeping only
  if (sub === 'rate') { const l = book.get(o._[1] ?? o.n); l.gain = gainOf(o._[0] ?? o.gain) || fail('studio loop rate <large|medium|small> [n]'); if (o.note) l.note = o.note; save(l); console.log(`loop ${l.n}: ${l.gain}. ${verdict(h, h.rules).text}`); return; }
  if (sub === 'deployed') {
    const sha = o._[0] || fail('studio loop deployed <sha>'); const pick = list(o.loops).map(Number);
    const hit = h.loops.filter(l => !l.prior && !l.reverted && (pick.length ? pick.includes(l.n) : !l.deployed));
    for (const l of hit) l.deployed = sha; save(hit); console.log(`recorded ${sha} on ${hit.length} loop(s)`); return;
  }
  if (sub === 'mark') { const id = o._[0] || fail('studio loop mark <id> "why"'); if (o.clear) delete h.marks[id]; else h.marks[id] = { note: o._.slice(1).join(' ') || o.note || '', weight: num(o.weight, 2) }; mkdir(book.store); writeJSON(book.file, h); console.log(o.clear ? `cleared ${id}` : `marked ${id}`); return; }
  if (sub === 'revert') {
    const l = book.get(o._[0] ?? o.n); l.reverted = true; if (o.note) l.note = o.note;
    book.sync();
    if (l.frames && h.head === l.frames) { if (l.before && h.kept?.includes(l.before)) book.restore(l.before); else if (!l.before && h.baseRev) { cloneDir(book.p('base'), book.p('cur')); book.pushHead('000', num(o.keep, 3)); } else log('earlier frames are gone; the next loop compares with the reverted ones'); }
    save(l); console.log(`loop ${l.n} reverted. ${verdict(h, h.rules).text}`); return;
  }

  needFfmpeg();
  book.sync();
  const cfg = h.config;
  for (const [k, v] of Object.entries({ tier: o.tier, size: o.size && parseSize(o.size), gfx: o.gfx, settle: num(o.settle), ref: o.ref, query: o.query })) if (v !== undefined) { if (cfg[k] !== undefined && JSON.stringify(cfg[k]) !== JSON.stringify(v) && ['tier', 'size'].includes(k) && h.baseRev) log(`note: ${k} changed from ${cfg[k]} to ${v}; comparisons mix settings`); cfg[k] = v; }
  for (const k of ['tier', 'size', 'gfx', 'settle', 'ref', 'query']) if (cfg[k] === undefined && conf[k] !== undefined) cfg[k] = k === 'size' ? parseSize(conf[k]) : conf[k];
  const capOpts = { tier: cfg.tier || 'high', size: cfg.size || [1280, 720], gfx: cfg.gfx, settle: cfg.settle, query: cfg.query, jobs: num(o.jobs), retries: num(o.retries, 1), timeout: num(o.timeout), reuse: num(o.reuse, conf.reuse), verbose: o.verbose, root: o.root, adapter: o.adapter, quality: 0.9 };
  const { capture } = await import('./capture.mjs');
  if (o.ref || o.tier || o.size || o.gfx || o.settle) { mkdir(book.store); writeJSON(book.file, h); }
  const rowsOf = async dir => (exists(path.join(dir, 'manifest.json')) ? analyse(readSet(dir), { baseline: exists(book.p('base/manifest.json')) && dir !== book.p('base') ? readSet(book.p('base')) : null }) : null);
  const curDir = () => (exists(book.p('cur/manifest.json')) ? book.p('cur') : book.p('base'));
  const rankNow = R => rank(R.shots.filter(r => !byId.size || byId.has(r.id)), { shots: byId, seen: h.seen, now: h.loops.at(-1)?.n || 0, marks: h.marks });
  const printRank = (R, n = 8) => {
    const rk = rankNow(R), na = nextArea(h, rk);
    console.log('weakest shots (a hint from image statistics; trust your eyes):');
    for (const r of rk.slice(0, n)) console.log(`  ${r.score.toFixed(2).padStart(5)}  ${r.id.padEnd(22)} ${r.area.padEnd(10)} ${r.why.join(', ')}`);
    if (na && counted(h).length) console.log(`consider next: ${na.area}`);
    return rk;
  };

  const ensureBase = async ids => {
    if (o.from) { merge(o.from, book.p('base')); const m = readSet(o.from).manifest; if (m?.size && !o.size && Array.isArray(m.size) && m.size[0]) cfg.size = capOpts.size = m.size; if (m?.tier && !o.tier) cfg.tier = capOpts.tier = m.tier; book.pushBase(); log(`adopted baseline from ${o.from}`); }
    else if (!h.baseRev && exists(path.join(book.dir, 'baseline'))) {
      const S = readSet(path.join(book.dir, 'baseline')), hit = S.shots.filter(s => byId.has(s.id)).length;
      if (hit >= Math.max(1, shots.length / 2)) { merge(S.dir, book.p('base'), S.shots.filter(s => byId.has(s.id)).map(s => s.id)); if (S.manifest?.size?.[0] && !cfg.size) cfg.size = capOpts.size = S.manifest.size; book.pushBase(); log(`adopted ${hit} baseline frames from ${S.dir}`); }
    }
    const have = new Set(exists(book.p('base/manifest.json')) ? readSet(book.p('base')).shots.map(s => s.id) : []);
    const missing = (ids || shots.map(s => s.id)).filter(id => !have.has(id) && byId.get(id)?.baseline !== false);
    if (!missing.length) return;
    log(`capturing ${missing.length} baseline shot(s)`);
    const rev = o.baseRev || conf.baseRev || BASELINE;
    const r = await capture(listFile, book.p('basecap'), { ...capOpts, gfx: 'webgl', rev, only: missing, shots: stillsOnly(T.doc.shots) });
    merge(r.out, book.p('base'), missing);
    const mf = book.p('base/manifest.json'), m = readJSON(mf); m.baseline = true; writeJSON(mf, m);
    book.pushBase();
  };
  // Motion strips cost several frames each; loops take them only on request.
  const stillsOnly = (arr, keep) => (keep ? arr : arr.map(s => ({ ...s, motion: null })));

  if (sub === 'init') {
    await ensureBase();
    if (o.current) { merge(o.current, book.p('cur')); book.pushHead(pad(h.loops.at(-1)?.n || 0)); }
    const R = await rowsOf(curDir()); saveReport(R, curDir()); save([]);
    console.log(`baseline ready: ${R.shots.length} shots. Log: ${book.md}`); printRank(R); return;
  }
  if (sub === 'status' || sub === 'rank') {
    const v = verdict(h, h.rules), R = exists(path.join(curDir(), 'manifest.json')) ? readJSON(path.join(curDir(), 'metrics.json'), null) || (await rowsOf(curDir())) : null;
    const rk = R ? rankNow(R) : [];
    if (o.json) { console.log(JSON.stringify({ ...v, log: book.md, frames: curDir(), baseline: book.p('base'), next: nextArea(h, rk), ranked: rk, loops: h.loops }, null, 1)); return; }
    if (sub === 'status') {
      console.log(v.text); console.log(GAINS.map(g => `${g} ${v.tally[g]}`).join(' · ') + (v.unrated.length ? ` · unrated: ${v.unrated.join(', ')}` : ''));
      const und = counted(h).filter(l => !l.deployed && !l.prior).length; console.log(`${und} loop(s) not deployed · ${book.md}\nframes: ${curDir()}`);
      for (const l of h.loops.slice(-5)) console.log(`  ${l.n}. [${l.reverted ? 'reverted' : l.gain || '?'}] ${oneLine(l.problem).slice(0, 90)}`);
    }
    if (R) printRank(R, sub === 'rank' ? 100 : 6);
    return;
  }
  if (sub === 'review') { const { compare } = await import('./sheet.mjs'); await compare(book.p('base'), curDir(), o._[0] || o.out || fail('studio loop review <out.jpg>'), { only: list(o.only), tag: list(o.tag), layout: o.layout, ref: o.ref ? list(o.ref) : null, sort: o.sort, perSheet: num(o.perSheet) }); return; }

  // ---- run / try
  if (!listFile) fail('a shot list is needed');
  const logging = sub === 'run';
  if (logging && (!o.problem || !(o.fix || o.change))) fail('say what this loop did: --problem "..." --fix "..." [--gain medium]. Use `studio loop try` to look without logging.');
  const gain = gainOf(o.gain);
  let chosen = select(shots, { only: list(o.only), skip: list(o.skip), tag: list(o.tag) });
  if (o.area) chosen = chosen.filter(s => list(o.area).includes(areaOf(s)));
  if (o.worst) {
    const R0 = readJSON(path.join(curDir(), 'metrics.json'), null) || (await rowsOf(curDir()));
    if (R0) { const top = new Set(rankNow(R0).filter(r => chosen.some(s => s.id === r.id)).slice(0, num(o.worst)).map(r => r.id)); const fresh = chosen.filter(s => !R0.shots.some(r => r.id === s.id)); chosen = [...chosen.filter(s => top.has(s.id)), ...fresh]; }
    else chosen = chosen.slice(0, num(o.worst));
  }
  if (!chosen.length) fail('no shots selected');
  const ids = chosen.map(s => s.id);
  const t0 = Date.now();
  await ensureBase(ids);

  const prevDir = curDir(), tryDir = book.p('try');
  const git = gitInfo(repo, T.slug);
  const withMotion = !!(o.motion || o.video || conf.motion);
  const lock = o.lock || conf.lock ? new Map(readSet(book.p('base')).shots.map(s => [s.id, s])) : null;
  // A `try` on the same tree is reused as is.
  const cap = await capture(listFile, tryDir, { ...capOpts, only: ids, force: o.force, lock, motion: !!((o.motion || o.video) && (o.only || o.tag || o.area || o.worst)), video: o.video, shots: stillsOnly(T.doc.shots, withMotion) });

  const P = new Map((exists(path.join(prevDir, 'manifest.json')) ? readSet(prevDir).shots : []).map(s => [s.id, s]));
  const B = new Map((exists(book.p('base/manifest.json')) ? readSet(book.p('base')).shots : []).map(s => [s.id, s]));
  const N = new Map(readSet(tryDir).shots.map(s => [s.id, s]));
  const items = await mapLimit(ids, 4, async id => {
    const n = N.get(id), p = P.get(id) || B.get(id), b = B.get(id), s = byId.get(id);
    const dPrev = n?.path && p?.path ? await diffFiles(p.path, n.path) : null;
    const [w, hh] = n?.path ? [n.width, n.height] : [16, 9];
    return { id, label: s.label, s, aspect: w / hh, dPrev, same: !!dPrev && !changedEnough(dPrev), base: b && { path: b.path }, prev: p && { path: p.path }, now: { path: n?.path, failed: n?.failed }, strip: n?.motion?.strip && withMotion ? path.join(tryDir, n.motion.strip) : null };
  });
  const changed = items.filter(i => i.now.path && !i.same).map(i => i.id);

  // The would-be current set.
  const nextDir = book.p('next');
  if (exists(path.join(prevDir, 'manifest.json'))) cloneDir(prevDir, nextDir); else { fs.rmSync(nextDir, { recursive: true, force: true }); mkdir(nextDir); }
  if (prevDir === book.p('base') && exists(path.join(nextDir, 'manifest.json'))) { const m = readJSON(path.join(nextDir, 'manifest.json')); delete m.baseline; writeJSON(path.join(nextDir, 'manifest.json'), m); }
  merge(tryDir, nextDir, ids);
  { const mf = path.join(nextDir, 'manifest.json'), m = readJSON(mf); const order = new Map(shots.map((s, i) => [s.id, i])); m.shots = m.shots.filter(s => order.has(s.id)).sort((a, b) => order.get(a.id) - order.get(b.id)); m.baseline = false; writeJSON(mf, m); }
  const R = await rowsOf(nextDir); saveReport(R, nextDir);
  const RB = exists(book.p('base/manifest.json')) ? await cached(book.p('base')) : { shots: [] };
  const RP = prevDir === book.p('base') ? RB : exists(path.join(prevDir, 'manifest.json')) ? await cached(prevDir) : { shots: [] };
  const idx = X => new Map(X.shots.map(r => [r.id, r])), mb = idx(RB), mp = idx(RP), mn = idx(R);
  for (const i of items) { if (i.base) i.base.m = mb.get(i.id); if (i.prev) i.prev.m = mp.get(i.id) || mb.get(i.id); i.now.m = i.now.path ? mn.get(i.id) : { flags: [{ flag: 'failed', level: 'error' }] }; }

  const n = book.next;
  const seen = structuredClone(h.seen);
  for (const id of ids) { seen[id] = { ...(seen[id] || {}), captured: n }; if (changed.includes(id)) seen[id].touched = n; }
  const ranked = rank(R.shots, { shots: byId, seen, now: n, marks: h.marks });

  // Numbers for the log.
  const both = items.filter(i => i.prev?.m?.luma && i.now.m?.luma);
  const g0 = median(both.map(i => gap(i.prev.m, i.s).score)), g1 = median(both.map(i => gap(i.now.m, i.s).score));
  const fl = k => both.reduce((a, i) => a + (i[k].m.flags || []).filter(f => f.level !== 'info' && f.flag !== 'unchanged').length, 0);
  const cm = (k, key) => median(both.map(i => i[k].m.cost?.[key]));
  const worse = both.filter(i => !i.same && gap(i.now.m, i.s).score - gap(i.prev.m, i.s).score > 0.5).map(i => i.id);
  const stats = both.length ? [`gap ${g0.toFixed(2)}→${g1.toFixed(2)}`, `flags ${fl('prev')}→${fl('now')}`, Number.isFinite(cm('now', 'calls')) && `${Math.round(cm('prev', 'calls')) || '?'}→${Math.round(cm('now', 'calls'))} calls, ${fmtNum(cm('prev', 'tris') || 0)}→${fmtNum(cm('now', 'tris') || 0)} tris`].filter(Boolean).join(', ') : '';

  // Sheet: failures and the most changed first.
  let sheetFile = null;
  if (o.sheet !== false) {
    const rows = [...items].sort((a, b) => (!!b.now.failed - !!a.now.failed) || ((b.dPrev?.mae ?? 50) - (a.dPrev?.mae ?? 50))).slice(0, num(o.maxRows, 8));
    if (!o.noRef) {
      const { assignRefs } = await import('./sheet.mjs');
      const base = path.dirname(listFile), tmp = rows.map(i => ({ i, m: i.now.m, ref: resolveRef(i.s.ref, { base }) }));
      if (cfg.ref) { let pool = refPool(list(cfg.ref), { base }); if (!pool.length) { try { const { refsCommand } = await import('./refs.mjs'); pool = (await refsCommand(list(cfg.ref), { n: 8 })).flatMap(g => g.files.map(f => path.join(g.dir, f))); } catch (e) { log(`references unavailable: ${e.message}`); } } await assignRefs(tmp, pool); }
      await mapLimit(tmp, 4, async t => { if (t.ref) t.i.ref = { path: t.ref, m: await measureFile(t.ref) }; });
    }
    sheetFile = book.p(logging ? `${pad(n)}.jpg` : 'try.jpg');
    await loopSheet(rows, sheetFile, { title: `${h.title} · ${logging ? `loop ${n}` : 'trial'}`, right: `${git.commit ? git.commit + (git.dirty ? '+' : '') + ' · ' : ''}${capOpts.tier} · ${changed.length}/${ids.length} changed · ${stats}`, sub: [o.problem, o.fix || o.change].filter(Boolean).join(' → '), prevName: h.head && h.head !== '000' ? `Loop ${+h.head}` : 'Previous', nowName: logging ? `Loop ${n}` : 'Trial', ranked, first: prevDir === book.p('base') || h.head === '000' });
  }

  const summary = () => {
    console.log(`\n${changed.length}/${ids.length} shots changed${stats ? ` · ${stats}` : ''} · ${fmtDur((Date.now() - t0) / 1000)}`);
    if (worse.length) console.log(`possibly worse: ${worse.join(', ')}`);
    for (const f of cap.failed) console.log(`FAILED ${f.id}: ${f.failed.split('\n')[0]}`);
    for (const i of items) { const f = (i.now.m?.flags || []).filter(f => f.level === 'error' && f.flag !== 'failed'); if (f.length) console.log(`!! ${i.id}: ${f.map(f => `${f.flag} (${f.why})`).join('; ')}`); }
  };
  if (!logging || (!changed.length && !o.allowSame)) {
    summary();
    console.log('weakest shots (a hint from image statistics; trust your eyes):');
    for (const r of ranked.slice(0, 8)) console.log(`  ${r.score.toFixed(2).padStart(5)}  ${r.id.padEnd(22)} ${r.area.padEnd(10)} ${r.why.join(', ')}`);
    if (sheetFile) console.log(`sheet: ${sheetFile}\nframes: ${tryDir}`);
    if (logging) { console.error('studio: nothing visibly changed in these shots, so the loop was not logged. Check the selection, or pass --allow-same.'); process.exitCode = 3; }
    else if (cap.failed.length) process.exitCode = 2;
    return;
  }

  const areas = o.focus ? list(o.focus) : o.area ? list(o.area) : topAreas(changed.map(id => areaOf(byId.get(id))));
  const entry = { n, at: new Date().toISOString(), title: o.title, problem: o.problem, fix: o.fix || o.change, gain, note: o.note, areas, shots: ids, changed, stats, gap: [round(g0, 2), round(g1, 2)], commit: git.commit, dirty: git.dirty || undefined, uncounted: o.uncounted || undefined, before: h.head, frames: pad(n), deployed: o.deployed };
  if (sheetFile) { entry.sheet = `loops/${pad(n)}.jpg`; copyAtomic(sheetFile, path.join(book.dir, entry.sheet)); }
  for (const id of changed) if (h.marks[id] && !o.keepMarks) delete h.marks[id];
  cloneDir(nextDir, book.p('cur'));
  // Video stays local; the durable copy keeps strips only.
  for (const f of fs.readdirSync(book.p('cur'))) if (f.endsWith('.mp4')) fs.rmSync(book.p('cur', f));
  h.seen = seen; h.loops.push(entry); h.ranked = ranked.slice(0, 10);
  book.pushHead(entry.frames, num(o.keep, conf.keep || 3));
  save(entry);
  summary(); printRank(R);
  const v = verdict(h, h.rules);
  console.log(`\nlogged loop ${n}${gain ? ` (${gain})` : ' (rate it: studio loop rate <large|medium|small>)'}. ${v.text}`);
  if (sheetFile) console.log(`sheet: ${path.join(book.dir, entry.sheet)}`);
  console.log(`log: ${book.md}\nframes: ${book.p('cur')}`);
  const every = conf.surveyEvery || 5; if (v.count && v.count % every === 0) console.log(`reminder: run a full sweep (studio survey ${path.relative(process.cwd(), T.adapter || listFile)} /tmp/survey-${n})`);
  if (cap.failed.length) process.exitCode = 2;
}
const topAreas = a => { const c = {}; for (const x of a) c[x] = (c[x] || 0) + 1; const s = Object.entries(c).sort((x, y) => y[1] - x[1]); return s.filter(([, k]) => k >= s[0][1] / 2).slice(0, 2).map(([x]) => x); };
async function cached(dir) { const { metricsFor } = await import('./sheet.mjs'); const R = await metricsFor(readSet(dir)); if (!exists(path.join(dir, 'metrics.json'))) saveReport(R, dir); return R; }
