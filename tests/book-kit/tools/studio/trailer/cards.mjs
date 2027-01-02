// Renders cards and captions to video through headless Chrome.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { HOME, mkdir, exists, hash, walk, fnSource, log } from '../lib/util.mjs';
import { serve } from '../lib/server.mjs';
import { launch } from '../lib/browser.mjs';
import { encoder } from '../lib/capture.mjs';

export const THEMES = ['cinematic', 'modern', 'tech', 'literary', 'bold', 'minimal'];

// Borrows the game's own typefaces and accent colour.
export function gameStyle(root, slug) {
  const g = root && slug ? path.join(root, 'games', slug) : null, out = {};
  if (!g || !exists(g)) return out;
  const files = walk(g).filter(f => !/\/(vendor|kit|node_modules)\//.test(f));
  const css = files.filter(f => /\.(css|html)$/.test(f) && fs.statSync(f).size < 600000).map(f => ({ f, s: fs.readFileSync(f, 'utf8') }));
  const faces = [];
  for (const { f, s } of css) for (const m of s.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const b = m[1], fam = /font-family\s*:\s*["']?([^;"']+)/.exec(b)?.[1]?.trim(), url = /url\(\s*["']?([^"')]+)/.exec(b)?.[1];
    if (!fam || !url || url.startsWith('data:') || /^https?:/.test(url)) continue;
    const file = path.resolve(path.dirname(f), url.split(/[?#]/)[0]);
    if (exists(file)) faces.push({ fam, file, weight: /font-weight\s*:\s*([\d ]+)/.exec(b)?.[1]?.trim(), italic: /font-style\s*:\s*italic/.test(b), adjust: /size-adjust\s*:\s*([\d.]+)%/.exec(b)?.[1] / 100 || undefined });
  }
  const all = css.map(c => c.s).join('\n');
  const upright = faces.filter(f => !f.italic);
  const fams = [...new Set(upright.map(f => f.fam))];
  const mono = f => /mono|code|courier|consol/i.test(f);
  // The display face is the one headings use.
  const head = fams.find(f => new RegExp(`(h1|h2|title|logo|display|head)[^{}]*\\{[^}]*${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(all)) || fams.find(f => new RegExp(`--[\\w-]*(display|title|head|serif)[\\w-]*\\s*:[^;]*${f}`, 'i').test(all)) || fams.find(f => !mono(f));
  const pickFace = fam => upright.filter(f => f.fam === fam).sort((a, b) => parseInt(b.weight || 400) - parseInt(a.weight || 400))[0];
  if (head) {
    const h = pickFace(head), body = fams.find(f => f !== head && !mono(f)) || fams.find(f => f !== head);
    out.font = h.file; if (h.adjust) out.adjust = h.adjust; if (h.weight && !h.weight.includes(' ')) out.weight = +h.weight;
    if (body) { const b = upright.filter(f => f.fam === body).sort((a, b) => Math.abs(parseInt(a.weight || 400) - 500) - Math.abs(parseInt(b.weight || 400) - 500))[0]; out.body = b.file; }
  }
  const acc = /--(?:accent|brand|primary|gold|highlight|amber|main|hot|glow)[\w-]*\s*:\s*(#[0-9a-fA-F]{6})\b/.exec(all);
  if (acc) out.accent = acc[1];
  return out;
}

const isFontFile = f => typeof f === 'string' && /\.(woff2?|ttf|otf)$/i.test(f);

export class CardPress {
  constructor(P, { w, h, fps, dir }) { Object.assign(this, { P, w, h, fps, dir: mkdir(dir) }); }
  async open() {
    if (this.page) return;
    this.srv = await serve({ files: { '/card.html': '<!doctype html><link rel="icon" href="data:,"><body style="margin:0;background:transparent"><canvas id="c"></canvas><script src="/__studio/page/cards.js"></script>' } });
    this.b = await launch({ plain: true });
    this.page = await this.b.newPage({ viewport: { width: 640, height: 360 } });
    this.page.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') log('  card: ' + m.text()); });
    await this.page.goto(this.srv.origin + '/card.html');
  }
  async close() { await this.b?.close(); await this.srv?.close(); this.b = this.page = this.srv = null; }
  expose(file) { const u = `/__asset/${hash(file, fs.statSync(file).mtimeMs)}${path.extname(file)}`; this.srv.files[u] = () => fs.readFileSync(file); return u; }

  style(extra) {
    const P = this.P, base = typeof P.doc.style === 'string' ? { theme: P.doc.style } : { ...(P.doc.style || {}) };
    this._auto ??= base.auto === false ? {} : gameStyle(P.root, P.slug);
    const auto = { ...this._auto };
    if (base.theme && base.theme !== 'cinematic' && base.auto !== true) { delete auto.font; delete auto.body; delete auto.weight; delete auto.adjust; }
    if (base.font) { delete auto.weight; delete auto.adjust; }
    return { ...auto, ...base, ...(typeof extra === 'string' ? { theme: extra } : extra || {}) };
  }
  resolve(card) {
    const P = this.P, c = { ...card }, st = this.style(c.style);
    c.style = st;
    if (c.kind === 'title' || c.kind === 'end') c.title ??= P.title;
    if (c.kind === 'end') { if (c.url === undefined) c.url = `labs.ghuntley.com/games/${P.slug}`; c.subtitle ??= P.doc.tagline; }
    return c;
  }
  async setup(c, dur, extra = {}) {
    await this.open();
    const st = { ...c.style }, fonts = [];
    for (const role of ['font', 'body']) if (isFontFile(st[role])) { fonts.push({ role, url: this.expose(this.P.find(st[role])) }); delete st[role]; }
    const { draw, html, ...rest } = c;
    const spec = { ...rest, style: st, fonts, w: this.w, h: this.h, dur, ...extra };
    if (extra.bgFile) spec.bgUrl = this.expose(extra.bgFile);
    if (c.logo) spec.logoUrl = this.expose(this.P.find(c.logo));
    if (draw) spec.draw = typeof draw === 'function' ? fnSource(draw) : draw;
    await this.page.evaluate(s => window.setup(s), JSON.parse(JSON.stringify(spec)));
  }

  // n frames starting `pre` frames before the card's own start.
  async card(card, { n, pre = 0, len, bgFile }) {
    const c = this.resolve(card), dur = (len ?? n) / this.fps;
    const file = path.join(this.dir, `card-${hash(c, n, pre, len, this.w, this.h, this.fps, bgFile && fs.statSync(bgFile).mtimeMs, fs.statSync(path.join(HOME, 'page/cards.js')).size)}.mp4`);
    if (exists(file)) return file;
    if (c.html) return this.html(c, { n, pre, dur, file });
    await this.setup(c, dur, { bgFile });
    const enc = encoder(file, { fps: this.fps, crf: this.w < 1000 ? 20 : 12, width: this.w, height: this.h });
    const sink = this.srv.sink(b => enc.write(b, { 'x-w': this.w, 'x-h': this.h }));
    try { await this.page.evaluate(o => window.run(o), { n, fps: this.fps, t0: -pre / this.fps, sink: sink.url }); await enc.end(); } catch (e) { enc.abort(); throw e; } finally { sink.close(); }
    return file;
  }
  // A custom HTML card: CSS and Web animations are scrubbed frame by frame; window.seek(t) is called if present.
  async html(c, { n, pre, dur, file }) {
    await this.open();
    const src = this.P.find(c.html), mount = `/__html${hash(src)}/`;
    this.srv.mounts[mount] = path.dirname(src);
    const p = await this.b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: this.w / 1920 });
    const enc = encoder(file, { fps: this.fps, crf: 12, width: this.w, height: this.h });
    try {
      await p.addInitScript(d => { window.CARD = d; }, JSON.parse(JSON.stringify({ ...c, dur })));
      await p.goto(this.srv.origin + mount + path.basename(src)); await p.evaluate(() => document.fonts.ready);
      for (let i = 0; i < n; i++) {
        await p.evaluate(async t => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = t * 1000; } await window.seek?.(t); }, Math.max(0, (i - pre) / this.fps));
        await enc.write(await p.screenshot({ type: 'jpeg', quality: 95 }), { 'x-jpeg': '1' });
      }
      await enc.end();
    } catch (e) { enc.abort(); throw e; } finally { await p.close(); }
    return file;
  }
  async still(card, t, dur, file, bgFile) {
    await this.setup(this.resolve(card), dur, { bgFile });
    const d = await this.page.evaluate(t => window.still(t), t);
    fs.writeFileSync(file, Buffer.from(d.split(',')[1], 'base64')); return file;
  }
  // Transparent caption clip.
  async overlay(o, n) {
    const c = { ...o, style: this.style(o.style), overlay: true };
    const file = path.join(this.dir, `ov-${hash(c, n, this.w, this.h, this.fps, fs.statSync(path.join(HOME, 'page/cards.js')).size)}.mov`);
    if (exists(file)) return file;
    await this.setup(c, n / this.fps);
    const tmp = file + '.part.mov';
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(this.fps), '-i', 'pipe:0', '-c:v', 'png', '-pix_fmt', 'rgba', tmp], { stdio: ['pipe', 'ignore', 'inherit'] });
    const done = new Promise((ok, no) => p.on('close', k => (k ? no(new Error('overlay encode failed')) : ok())));
    const sink = this.srv.sink(async b => { if (!p.stdin.write(b)) await new Promise(r => p.stdin.once('drain', r)); });
    try { await this.page.evaluate(o => window.run(o), { n, fps: this.fps, t0: 0, sink: sink.url, png: true }); p.stdin.end(); await done; fs.renameSync(tmp, file); } catch (e) { p.kill(); throw e; } finally { sink.close(); }
    return file;
  }
}
