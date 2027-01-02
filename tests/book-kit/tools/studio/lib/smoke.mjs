// Waits for a revision to reach the live site, then loads the game and checks it.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseArgs, num, parseSize, log, fail, sleep, sh, exists, mkdir, findRepo, writeJSON, fmtDur, WORK, KIT } from './util.mjs';
import { launch, chromePath, playwright } from './browser.mjs';

export const SITE = process.env.STUDIO_SITE || 'https://labs.ghuntley.com';
const NOISE = /cdn-cgi|cloudflareinsights|favicon\.ico|GPU stall due to ReadPixels|Automatic fallback to software WebGL|AudioContext was not allowed|The play\(\) request was interrupted/i;

const gitShow = (repo, rev, f) => { const r = spawnSync('git', ['-C', repo, 'show', `${rev}:${f}`], { maxBuffer: 1 << 28 }); return r.status === 0 ? r.stdout : null; };

// The edge injects a script before </body> and may rewrite some markup.
export function sameServed(served, local, file) {
  if (served.equals(local)) return true;
  if (!/\.html?$/.test(file)) return false;
  const a = served.toString(), b = local.toString();
  const strip = s => s.replace(/<script>\(function\(\)\{function c\(\)[\s\S]*?<\/script>/g, '').replace(/<script[^>]*cloudflareinsights[^>]*><\/script>/g, '').replace(/\r/g, '');
  if (strip(a).trim() === strip(b).trim()) return true;
  // Fall back to the cache-stamped references, which change with every release.
  const refs = s => [...s.matchAll(/(?:src|href)="([^"]+\?[^"]+)"|"(\.\/[^"]+\?v=[^"]+)"/g)].map(m => m[1] || m[2]).join('\n');
  const ra = refs(a), rb = refs(b);
  return !!rb && ra === rb;
}

// Files whose content tells this revision apart from what was live before.
export function witnesses(repo, slug, rev, since) {
  const dir = `games/${slug}/`;
  const last = since ? null : sh('git', ['-C', repo, 'log', '-1', '--format=%H', rev, '--', dir]);
  const from = since || (last && `${last}~1`);
  const changed = from ? (sh('git', ['-C', repo, 'diff', '--name-only', '--diff-filter=AM', from, rev, '--', dir]) || '').split('\n').filter(Boolean) : [];
  const rank = f => (f === dir + 'index.html' ? 0 : /\.m?js$/.test(f) ? 1 : /\.css$/.test(f) ? 2 : /\.(txt|json)$/.test(f) ? 3 : 4);
  const pick = changed.sort((a, b) => rank(a) - rank(b) || a.length - b.length).slice(0, 3);
  if (!pick.length) pick.push(dir + 'index.html');
  return pick.map(f => ({ file: f, body: gitShow(repo, rev, f) })).filter(w => w.body);
}

async function fetchBuf(url) {
  const r = await fetch(url, { headers: { 'cache-control': 'no-cache', 'user-agent': 'Mozilla/5.0 studio-smoke' }, signal: AbortSignal.timeout(30000), redirect: 'follow' });
  return { status: r.status, body: Buffer.from(await r.arrayBuffer()) };
}
export async function isLive(site, ws) {
  for (const w of ws) {
    const u = `${site}/${w.file.replace(/(^|\/)index\.html$/, '$1')}?studio=${Date.now()}`;
    try { const r = await fetchBuf(u); if (r.status !== 200 || !sameServed(r.body, w.body, w.file)) return { live: false, waiting: w.file, status: r.status }; }
    catch (e) { return { live: false, waiting: w.file, status: e.message }; }
  }
  return { live: true };
}
export async function waitLive(site, ws, { wait = 1500, every = 20 } = {}) {
  const t0 = Date.now(); let said = 0;
  for (;;) {
    const r = await isLive(site, ws);
    if (r.live) return { ...r, waited: (Date.now() - t0) / 1000 };
    const el = (Date.now() - t0) / 1000;
    if (el >= wait) return { ...r, waited: el };
    if (el - said > 60 || !said) { log(`waiting for ${r.waiting} (${r.status}) · ${fmtDur(el)}`); said = el || 0.001; }
    await sleep(Math.min(every, Math.max(1, wait - el)) * 1000);
  }
}

async function liveMode(repo, slug) {
  try { const { registry } = await import(pathToFileURL(path.join(repo, 'services/realtime/registry.mjs')).href); const g = registry.get(slug); return g ? { known: true, mode: Object.keys(g.liveModes || {})[0] || null } : { known: false }; } catch { return { known: null }; }
}

export async function smoke(slug, o = {}) {
  const site = (o.site || SITE).replace(/\/$/, ''), repo = o.root || findRepo();
  const out = path.resolve(o.out || path.join(WORK, 'smoke', `${slug}.jpg`)); mkdir(path.dirname(out));
  const R = { slug, url: `${site}/games/${slug}/`, ok: true, checks: [], errors: [], warnings: [] };
  const check = (name, ok, detail = '') => { R.checks.push({ name, ok, detail }); if (!ok) R.ok = false; log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`); return ok; };

  if (o.rev !== false && o.rev !== 'any') {
    const rev = sh('git', ['-C', repo, 'rev-parse', '--verify', '-q', `${o.rev || 'HEAD'}^{commit}`]) || fail(`unknown revision ${o.rev}`);
    R.rev = rev.slice(0, 10);
    const ws = witnesses(repo, slug, rev, o.since);
    const w = await waitLive(site, ws, { wait: o.wait ?? 1500, every: o.every ?? 20 });
    if (!check('revision live', w.live, w.live ? `${R.rev} after ${fmtDur(w.waited)}` : `${w.waiting} still differs (${w.status}) after ${fmtDur(w.waited)}`)) return R;
  }

  const [W, H] = o.size || [1280, 720];
  const q = new URLSearchParams(o.query || ''); if (o.tier) q.set('q', o.tier); if (o.gfx) q.set('gfx', o.gfx);
  const browser = await launch({ gfx: o.gfx === 'webgpu' ? 'webgpu' : 'webgl' });
  const ignore = o.ignore ? new RegExp(o.ignore) : null;
  const open = async (vp = { width: W, height: H }, extra = {}) => {
    const ctx = await browser.newContext({ viewport: vp, ...extra }), p = await ctx.newPage();
    const bad = m => { if (!NOISE.test(m) && !ignore?.test(m)) R.errors.push(m.slice(0, 400)); };
    p.on('pageerror', e => bad('pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error') bad(`console: ${m.text()} ${m.location()?.url || ''}`.trim()); else if (m.type() === 'warning' && R.warnings.length < 30) R.warnings.push(m.text().slice(0, 300)); });
    p.on('response', r => { if (r.status() >= 400 && r.url().startsWith(site)) { const u = new URL(r.url()).pathname; if (u.startsWith('/realtime/') && r.status() < 500) R.warnings.push(`${r.status()} ${u}`); else bad(`http ${r.status()} ${u}`); } });
    p.on('requestfailed', r => { const f = r.failure()?.errorText || ''; if (!/ERR_ABORTED/.test(f) && r.url().startsWith(site)) bad(`request failed ${f} ${r.url()}`); });
    p.on('crash', () => bad('page crashed'));
    return p;
  };
  try {
    const p = await open();
    const t0 = Date.now();
    const resp = await p.goto(R.url + (q.size ? '?' + q : ''), { waitUntil: 'load', timeout: 120000 }).catch(e => ({ status: () => 0, e }));
    if (!check('page loads', resp.status() === 200, resp.e ? resp.e.message.split('\n')[0] : `HTTP ${resp.status()} in ${fmtDur((Date.now() - t0) / 1000)}`)) return R;
    // Most games publish their screen on <body data-screen>.
    const ready = o.ready || `(() => { const s = document.body?.dataset.screen; return s ? !/^(load|loading|boot|)$/.test(s) : document.readyState === 'complete'; })()`;
    const up = await p.waitForFunction(ready, null, { timeout: (o.timeout || 120) * 1000, polling: 500 }).then(() => true, () => false);
    const screen = await p.evaluate(() => document.body?.dataset.screen || '');
    check('game starts', up && !/error|fail|nogl|unsupported/i.test(screen), screen ? `screen=${screen}` : up ? '' : 'timed out');
    await sleep((o.settle ?? 4) * 1000);
    for (const step of o.steps || []) {
      const [k, ...rest] = step.split(':'), v = rest.join(':');
      try {
        if (k === 'click') await p.click(v, { timeout: 30000 }); else if (k === 'key') await p.keyboard.press(v); else if (k === 'wait') await (/^\d+$/.test(v) ? sleep(+v) : p.waitForSelector(v, { timeout: 90000, state: 'attached' })); else if (k === 'eval') await p.evaluate(v); else throw new Error('unknown step');
      } catch (e) { check(`step ${step}`, false, e.message.split('\n')[0]); break; }
    }
    if (o.steps?.length) await sleep(2000);
    const fps = await p.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 1500) requestAnimationFrame(f); else r(n / ((performance.now() - t) / 1000)); }; requestAnimationFrame(f); setTimeout(() => r(n / 1.5), 8000); }));
    R.fps = +fps.toFixed(1);
    R.backend = await p.evaluate(() => (window.__KIT__ || window.KIT?.engine)?.backend || document.body.dataset.backend || document.documentElement.dataset.backend || document.body.dataset.gfx || null);
    if (o.gfx === 'webgpu' && R.backend) check('backend', /gpu/.test(R.backend), R.backend);
    const shot = await p.screenshot({ path: out, type: out.endsWith('.png') ? 'png' : 'jpeg', ...(out.endsWith('.png') ? {} : { quality: 88 }), timeout: 120000 });
    R.screenshot = out;
    try { const { decode } = await import('./image.mjs'); const { measure } = await import('./metrics.mjs'); const m = measure(await decode(shot, { max: 480 })); check('frame has content', m.contrast > 3 && m.luma.p99 > 12, `mean ${m.luma.mean}, contrast ${m.contrast}`); } catch {}

    if (o.phone) {
      const ph = await open({ width: 390, height: 844 }, { hasTouch: true, isMobile: true });
      await ph.goto(R.url + (q.size ? '?' + q : ''), { waitUntil: 'load', timeout: 120000 });
      const okp = await ph.waitForFunction(ready, null, { timeout: 120000, polling: 500 }).then(() => true, () => false);
      await sleep(3000); R.phone = out.replace(/(\.\w+)$/, '-phone$1'); await ph.screenshot({ path: R.phone, timeout: 120000 });
      check('phone loads', okp); await ph.context().close();
    }

    if (o.net !== false) {
      const h = await fetchBuf(`${site}/realtime/v1/health`).catch(e => ({ status: 0, body: Buffer.from(e.message) }));
      check('realtime healthy', h.status === 200, h.body.toString().slice(0, 80));
      if (o.live) {
        const { mode } = typeof o.live === 'string' ? { mode: o.live } : await liveMode(repo, slug);
        if (!mode) check('multiplayer', false, 'no live mode found; pass --live-mode <id> or --test "<command>"');
        else {
          // Two guests take seats in the public room and look for each other. Nothing is published.
          const join = (pg, game, mode) => pg.evaluate(async ([game, mode]) => {
            const { createLabs } = await import('/sdk/labs.js'); const c = createLabs({ game, slots: {} });
            const me = await c.connect(); window.__smoke = { id: me.playerId || c.playerId, seen: [] };
            window.__smoke.h = await c.joinLive(mode, { onView: v => { window.__smoke.room = v.roomId; window.__smoke.seen = v.members.filter(m => m.online).map(m => m.playerId); }, onClose() {} });
            return window.__smoke.id;
          }, [game, mode]);
          try {
            const blank = `${site}/realtime/v1/health`;
            const a = await (await browser.newContext()).newPage(), b = await (await browser.newContext()).newPage();
            await Promise.all([a.goto(blank), b.goto(blank)]);
            const ia = await join(a, slug, mode), ib = await join(b, slug, mode);
            const met = await a.waitForFunction(id => window.__smoke.seen.includes(id), ib, { timeout: 15000 }).then(() => true, () => false);
            const [ra, rb] = await Promise.all([a, b].map(x => x.evaluate(() => { const r = window.__smoke.room; window.__smoke.h.leave(); return r; })));
            // A busy room can split the pair across instances; both joining is still healthy.
            check('multiplayer', !!ia && !!ib && ia !== ib && (met || (ra && rb && ra !== rb)), met ? `two guests met in ${mode}` : ra !== rb ? `both joined ${mode} (separate instances)` : 'guests did not see each other');
            await sleep(500);
          } catch (e) { check('multiplayer', false, e.message.split('\n')[0]); }
        }
      }
    }
    R.errors = [...new Set(R.errors)];
    check('no errors', !R.errors.length, R.errors.slice(0, 5).join(' | '));
  } finally { await browser.close().catch(() => {}); }

  if (o.test) {
    const r = spawnSync('bash', ['-c', o.test], { cwd: repo, stdio: 'inherit', env: { ...process.env, ...testEnv(repo, slug, R.url, true) } });
    check('game smoke test', r.status === 0, o.test);
  }
  return R;
}

// Environment the per-game browser tests expect, discovered from their source.
export function testEnv(repo, slug, url, live = false) {
  playwright();
  const env = { CHROME: process.env.CHROME || chromePath() || '', NODE_PATH: [process.env.NODE_PATH, process.env.KIT_NODE, path.join(KIT, 'node_modules')].filter(Boolean).join(':'), GAME_URL: url, BASE_URL: url };
  const dir = path.join(repo, 'tests', slug);
  if (exists(dir)) for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.mjs'))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of src.matchAll(/process\.env\.([A-Z0-9_]+)\s*(?:\?\?|\|\|)\s*[`'"]https?:\/\/[^`'"]*?(\/games\/[^`'"]*)?[`'"]/g)) env[m[1]] = m[2] ? url : new URL(url).origin;
    if (live) for (const m of src.matchAll(/process\.env\.([A-Z0-9_]*SMOKE[A-Z0-9_]*)/g)) env[m[1]] = '1';
  }
  return env;
}

export async function main(argv) {
  const o = parseArgs(argv, { flags: ['live', 'phone', 'net', 'any', 'json'] });
  const slug = o._[0] || fail('usage: studio smoke <slug> [--rev sha | --any] [--wait 1500] [--out f.jpg] [--tier t] [--gfx g] [--query k=v] [--step "click:#play;wait:3000"] [--live] [--phone] [--test cmd] [--ignore regex]');
  const R = await smoke(slug, { site: o.site, rev: o.any ? false : o.rev, since: o.since, wait: num(o.wait), every: num(o.every), out: o.out, size: o.size && parseSize(o.size), tier: o.tier, gfx: o.gfx, query: o.query, ready: o.ready, timeout: num(o.timeout), settle: num(o.settle), steps: o.step ? o.step.split(/;(?=\s*(?:click|key|wait|eval):)/).map(s => s.trim()).filter(Boolean) : [], ignore: o.ignore, live: o.liveMode || o.live, phone: o.phone, net: o.net, test: o.test, root: o.root });
  const j = (R.screenshot || path.resolve(o.out || path.join(WORK, 'smoke', `${slug}.jpg`))).replace(/\.\w+$/, '.json'); writeJSON(j, R);
  console.log(o.json ? JSON.stringify(R, null, 1) : `${R.ok ? 'PASS' : 'FAIL'} ${R.url}${R.screenshot ? `  ${R.screenshot}` : ''}`);
  if (!R.ok) process.exitCode = 1;
}
