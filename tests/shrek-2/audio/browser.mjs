// Exercises the audio runtime in Chrome, then checks that the real game makes sound.
//   node tests/shrek-2/audio/browser.mjs [chapter] [--no-game]
import assert from 'node:assert/strict';
import { playwright, open } from '../tools/browser.mjs';
import { serve } from '../tools/serve.mjs';

const ch = process.argv.slice(2).find(a => !a.startsWith('--')) || 'prologue';
const srv = await serve(0), base = `http://127.0.0.1:${srv.address().port}`;
const browser = await playwright().chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(), bad = [];
page.on('pageerror', e => bad.push(String(e))); page.on('console', m => { if (/error|warning/.test(m.type())) bad.push(m.text()); });
await page.route(base + '/blank', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>audio</title>' }));
await page.goto(base + '/blank');
const log = await page.evaluate(async ch => (await import('/tests/shrek-2/audio/harness.mjs')).run(ch), ch);
console.log(log.join('\n')); if (bad.length) console.log(bad.join('\n'));
await browser.close(); srv.close();
assert.ok(!log.some(l => l.startsWith('FAIL')) && !bad.length, 'harness failed');

if (!process.argv.includes('--no-game')) {
  const B = await open({ w: 640, h: 360, query: 'q=min&solo&auto=1' });
  try {
    const p = B.page; await p.waitForFunction(() => window.__S2__?.screen === 'title', null, { timeout: 90000 });
    await p.mouse.click(5, 5);
    await p.waitForFunction(() => window.__S2__.audio.debug().music?.cur?.id === 'title', null, { timeout: 20000 }); console.log('ok   title music in the game');
    await p.evaluate(ch => { window.__S2__.load(ch); }, ch);
    await p.waitForFunction(() => window.__S2__.audio.debug().stats.lines > 0, null, { timeout: 90000 });
    const r = await p.evaluate(async () => {
      const a = window.__S2__, d = a.audio.debug(), an = d.ctx.createAnalyser(); d.N.lim.connect(an); const b = new Float32Array(2048); let top = 0;
      for (let i = 0; i < 40; i++) { an.getFloatTimeDomainData(b); top = Math.max(top, Math.sqrt(b.reduce((s, v) => s + v * v, 0) / b.length)); await new Promise(r => setTimeout(r, 50)); }
      return { top, voiced: a.voiced(a.g), music: d.music.cur?.id, amb: d.amb?.id, room: d.room.kind, faults: [...a.V.faults].map(String).filter(f => /audio/.test(f)) };
    });
    console.log('ok   game', JSON.stringify(r)); assert.ok(r.top > 0.01); assert.deepEqual(r.faults, []);
    await p.evaluate(() => window.__S2__.pause()); assert.ok(await p.evaluate(() => window.__S2__.audio.debug().paused));
    await p.evaluate(() => { window.__S2__.settings.music = 0.2; window.__S2__.applySettings('music'); window.__S2__.resume(); });
    assert.equal(await p.evaluate(() => window.__S2__.audio.debug().vol.music), 0.2); console.log('ok   pause and settings');
  } finally { await B.close(); }
}
