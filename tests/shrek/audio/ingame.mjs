// Plays the real game in Chrome and checks that sound follows it: title music, speech with lip sync, pause, and back to the menu.
// node tests/shrek/audio/ingame.mjs [chapter] [scene]
import assert from 'node:assert/strict';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

const [ch = 'onions', scene = '0'] = process.argv.slice(2), port = 8472;
const server = await serve(port), browser = await launch(), errors = [];
const page = await browser.newPage({ viewport: { width: 640, height: 360 } }); page.setDefaultTimeout(120000);
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (/^audio:/.test(m.text()) || (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text()))) errors.push(m.text()); });
await page.route(/\/(sdk|realtime)\//, r => r.abort());
const state = () => page.evaluate(() => { const { ctx, buses, ...d } = __SHREK__.audio.debug(); return { ...d, ctx: ctx?.state }; });
const until = (f, arg) => page.waitForFunction(f, arg, { polling: 100 });
const ok = (name, info = '') => console.log(`ok   ${name} ${info}`);

try {
  await page.goto(`http://127.0.0.1:${port}/games/shrek/?q=min`);
  await page.waitForSelector('body[data-screen=menu]', { state: 'attached' });
  await page.mouse.click(5, 5); await page.keyboard.press('Shift');
  await until(() => __SHREK__.audio.debug().music === 'title'); ok('title music after the first touch');

  await page.goto(`http://127.0.0.1:${port}/games/shrek/?q=min&ch=${ch}&scene=${scene}&auto=1`);
  await until(() => document.body.dataset.state === 'play');
  await page.mouse.click(5, 5); await page.keyboard.press('Shift');
  await until(() => __SHREK__.audio.debug().ctx?.state === 'running');
  await page.evaluate(() => {
    const seen = window.seen = { vis: new Set(), open: 0, words: 0, lines: new Set(), face: new Set(), shapes: new Set(), measured: false, drift: 0 };
    setInterval(() => { for (const a of __SHREK__.g?.actors.values() || []) if (a.line) { seen.lines.add(a.line.id); if (a.line.viseme) seen.vis.add(a.line.viseme); seen.open = Math.max(seen.open, a.mouth); if (a.line.speech?.measured) { seen.measured = true; seen.shapes.add(a.line.lips.shape); seen.drift = Math.max(seen.drift, Math.abs(a.line.heard - a.line.t)); } seen.words = Math.max(seen.words, a.line.words?.length || 0); const v = __SHREK__.V.figure(a)?.face?.viseme; if (v) seen.face.add(v); } }, 30);
  });
  await until(() => __SHREK__.audio.debug().said > 0 && window.seen.vis.size > 3 && window.seen.shapes.size > 3);
  const s = await page.evaluate(() => ({ vis: [...seen.vis], face: [...seen.face], open: seen.open, words: seen.words, lines: [...seen.lines], shapes: [...seen.shapes], measured: seen.measured, drift: seen.drift }));
  assert.ok(s.open > 0.3 && s.words > 0 && s.measured); ok('speech moves the mouth', JSON.stringify(s));
  await until(() => { const d = __SHREK__.audio.debug(); return d.music === (__SHREK__.g.musicId || 'none') && d.amb === (__SHREK__.g.ambId || 'none'); });
  let d = await state(); ok('music and ambience follow the scene', `${d.music} ${d.amb} ${d.space.kind}`);
  assert.ok(d.packs.includes(ch) && d.packs.includes('barks'));

  await until(() => __SHREK__.g.line && __SHREK__.g.line.dur - __SHREK__.g.line.t > 1);
  await page.keyboard.press('Escape'); await page.waitForSelector('body[data-screen=paused]', { state: 'attached' });
  d = await state(); assert.ok(d.duck <= -8); ok('pause lowers the music');
  await page.click('#resume'); await page.waitForSelector('body[data-screen=play]', { state: 'attached' });
  await page.waitForTimeout(6000);
  d = await state(); assert.deepEqual(d.missing, []); ok('nothing missing', `${d.said} lines, ${d.played} sounds, ${d.cacheMb.toFixed(1)} MB cached`);
  assert.deepEqual(await page.evaluate(() => __SHREK__.V.faults.filter(f => /audio|line|sound|music/.test(String(f?.what ?? f)))), []);

  await page.evaluate(() => __SHREK__.toMenu());
  await until(() => { const d = __SHREK__.audio.debug(); return d.music === 'title' && d.amb === 'none' && !d.talking.length && !d.loops.length; }); ok('leaving returns to the title music');
  assert.deepEqual(errors, []);
} catch (e) { console.error(await state().catch(() => null), errors); throw e; }
finally { await browser.close(); server.close(); }
