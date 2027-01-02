// Plays every scene once and keeps several moments through the game's own cameras.
//   node tests/the-hangover/afternoon/review.mjs <chapters|all> outdir [moments=4] [tier=medium] [WxH] [scenes]
// Writes outdir/<nn>-<chapter>-<i>-<scene>-<k>-<what>.jpg and prints cost and faults.
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';
import { loadChapter } from '../../../games/the-hangover/js/core/registry.js';
import { autoplay } from '../../../games/the-hangover/js/core/autoplay.js';

const [what = 'all', out = '/tmp/review', n = '4', q = 'medium', size = '800x450', only] = process.argv.slice(2);
const ids = CHAPTERS.filter(c => (what === 'all' ? /afternoon|homecoming/.test(c.act) : what.split(',').some(w => w === c.id || w === c.act))).map(c => c.id);
const [w, h] = size.split('x').map(Number); mkdirSync(out, { recursive: true });

// Moments worth a look in each scene: every kind of play once, then lines spread over the rest.
async function moments(ch, N) {
  const per = ch.scenes.map(() => ({ play: [], talk: [], len: 0 })); let last = null;
  await autoplay(ch, { dt: 1 / 20, each(g) {
    const M = per[g.index]; if (!M || g.state !== 'play') return; M.len = g.sceneT;
    const j = g.jobs.find(j => /^(menu|use|reach|react|game)$/.test(j.kind));
    if (j && j !== last && j.t > (j.kind === 'game' ? 1 : j.kind === 'reach' || j.kind === 'use' ? 0.6 : 0)) {
      last = j; const key = g.ui.game?.kind || j.kind;
      if (!M.play.some(m => m.key === key && g.sceneT - m.t < 25) && key !== 'inspect') M.play.push({ key, t: g.sceneT, play: true });
    }
    if (g.line && g.line.t > 0.5 && !M.talk.some(m => m.key === g.line.id)) M.talk.push({ key: g.line.id, t: g.sceneT });
  } });
  return per.map(M => {
    const spread = (l, n) => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor((i + 0.5) * l.length / n)]));
    const play = spread(M.play, Math.ceil(N / 2)), talk = spread(M.talk.filter(t => !play.some(p => Math.abs(p.t - t.t) < 1.5)), N - play.length);
    const all = [...play, ...talk].sort((x, y) => x.t - y.t);
    return all.length ? all : [{ key: 'idle', t: Math.min(1.5, M.len / 2) }];
  });
}

// In the page: run on to a moment.
async function next({ id, scene, fresh, m }) {
  const c = window.__capture; c.camera(null); c.frozen = false;
  if (fresh) await c.open(id, { scene, hud: false, seed: 7 });
  const g = c.g, gone = () => g.index !== scene || g.state !== 'play';
  const job = () => g.jobs.find(j => /^(menu|use|reach|react|game)$/.test(j.kind));
  const here = () => { if (g.sceneT < m.t - 4) return false; if (!m.play) return m.key === 'idle' ? g.sceneT >= m.t : g.line?.id === m.key && g.line.t > 0.5; const j = job(); return !!j && (g.ui.game?.kind || j.kind) === m.key && j.t >= (j.kind === 'game' ? 0.9 : j.kind === 'reach' || j.kind === 'use' ? 0.5 : 0); };
  await c.skipTo(Math.max(0, m.t - g.sceneT) + 8, () => gone() || here());
  if (gone()) return { end: true };
  const tag = m.play ? g.ui.game?.kind || job()?.kind || g.line?.id || 'idle' : g.line?.id || g.ui.game?.kind || 'idle';
  c.frozen = true;
  await c.warm(0.1); await c.settle(); await c.warm(0.5);
  const st = await c.step(1 / 30, 3);
  c.frozen = false;
  const url = document.getElementById('game').toDataURL('image/jpeg', 0.85);
  return { url, tag, t: g.sceneT, mode: g.director?.mode || g.cam.mode, stats: st.stats, figs: c.view.figs.size, faults: [...st.faults.splice(0), ...st.warnings.splice(0)], error: st.error };
}

const server = await serve(0), browser = await launch(); let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', e => { console.log('page error:', e.message); bad++; });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type() + ':', m.text().slice(0, 500)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=${q}`);
  await page.waitForFunction(() => window.__capture?.ready, null, { timeout: 180000 });
  for (const id of ids) {
    const ch = await loadChapter(id), plan = await moments(ch, +n), nn = String(CHAPTERS.findIndex(c => c.id === id) + 1).padStart(2, '0');
    for (const [i, s] of ch.scenes.entries()) {
      if (only && !only.split(',').some(o => o === String(i) || o === s.id)) continue;
      for (const [k, at] of plan[i].entries()) {
        const t1 = Date.now(), name = `${nn}-${id}-${i}-${s.id}-${k}`;
        try {
          const m = await page.evaluate(next, { id, scene: i, fresh: k === 0, m: at });
          if (m.end) break;
          writeFileSync(`${out}/${name}-${String(m.tag).replace(/[^\w.-]/g, '')}.jpg`, Buffer.from(m.url.split(',')[1], 'base64'));
          console.log(name, m.tag, `@${m.t.toFixed(0)}`, m.mode, `calls=${m.stats.calls} tris=${Math.round(m.stats.tris / 1000)}k figs=${m.figs}`, `${((Date.now() - t1) / 1000).toFixed(1)}s`, m.error || '', m.faults.join(';'));
          if (m.error || m.faults.length) bad++;
        } catch (e) { console.log(name, 'FAILED', e.message.slice(0, 400)); bad++; break; }
      }
    }
  }
} finally { await browser.close(); server.close(); }
process.exit(bad ? 1 : 0);
