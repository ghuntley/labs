// Walks through real chapter changes and checks that the rescue caches empty after the act.
//   node tests/the-matrix/rescue/memory.mjs [low]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
const srv = await serve(0), port = srv.address().port;
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' || /rescue:|missing part/.test(m.text())) errors.push(m.text().slice(0, 300)); });

await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?ch=plan&beat=0&q=${process.argv[2] || 'low'}`);
const ready = ch => page.waitForFunction(ch => window.__MX__?.screen === 'play' && window.__MX__.g?.state === 'play' && window.__MX__.g.chapter.id === ch && !window.__MX__.g.loading, ch, { timeout: 180000 });
const measure = () => page.evaluate(async () => {
  const K = await import('/games/the-matrix/acts/rescue/view/kit.js'), seen = new Set(); let bytes = 0;
  const tex = t => { const i = t?.image; if (i?.width && !seen.has(i)) { seen.add(i); bytes += i.width * i.height * 4; } };
  const geo = g => { if (!g?.attributes || seen.has(g)) return; seen.add(g); for (const a of [...Object.values(g.attributes), g.index]) { const b = a?.array || a?.data?.array; if (b && !seen.has(b.buffer)) { seen.add(b.buffer); bytes += b.buffer.byteLength; } } };
  for (const e of K.resident.entries.values()) { const v = e.value; if (v?.isTexture) tex(v); else if (v?.isObject3D) v.traverse(o => geo(o.geometry)); else { geo(v?.geo); tex(v?.tex); } }
  return { ...K.residency(), mb: +(bytes / 1e6).toFixed(1), keep: window.__MX__.V.R.q.keep ?? 1 };
});
const visit = async (ch, beat = 0) => {
  await page.evaluate(([ch, beat]) => { window.__MX__.play(ch, beat); }, [ch, beat]);
  await new Promise(r => setTimeout(r, 300)); await ready(ch); await new Promise(r => setTimeout(r, 1500));
  const m = await measure(); console.log(ch.padEnd(12), JSON.stringify(m)); return m;
};

await ready('plan'); await new Promise(r => setTimeout(r, 1500));
console.log('plan'.padEnd(12), JSON.stringify(await measure()));
await visit('lobby', 1); await visit('bullet-time'); const peak = await visit('helicopter');
assert.ok(peak.models > 0 && peak.mb > 0);
let end;
for (const ch of ['subway', 'chase', 'subway'].slice(0, peak.keep + 1)) end = await visit(ch);
assert.deepEqual([end.models, end.materials, end.textures, end.other], [0, 0, 0, 0]);
const back = await visit('lobby', 1);
assert.ok(back.models > 0, 'sets load again');
assert.deepEqual(errors, []);
console.log(`memory checks passed: ${peak.mb} MB held in the last chapter, released after the act`);
await browser.close(); srv.close(); process.exit(0);
