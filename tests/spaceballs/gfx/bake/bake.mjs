// Bakes the light of sets: builds each in a headless browser, path traces it and writes assets/gfx/bake/.
//   node tests/spaceballs/gfx/bake/bake.mjs rv bridge:maid     some sets
//   node tests/spaceballs/gfx/bake/bake.mjs                    every set listed in sets.json
//   node tests/spaceballs/gfx/bake/bake.mjs all                every interior in the game
// Options: --spp 256  --cells 60000  --heroes 8  --draft  --preview  --reuse (trace the last capture again)  --capture (only capture)  --nocal (skip measuring the level)  --drop rv
// Needs g++, curl, python3 with numpy (BAKE_PY names the interpreter) and playwright-core.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../tools/serve.mjs';
import { launch } from '../browser.mjs';

const here = fileURLToPath(new URL('.', import.meta.url)), game = join(here, '../../../../games/spaceballs');
const OUT = join(game, 'assets/gfx/bake'), INDEX = join(game, 'js/gfx/bakes.js'), WORK = process.env.BAKE_WORK || '/tmp/sb-bake/work';
const SETS = JSON.parse(readFileSync(join(here, 'sets.json'), 'utf8'));
const av = process.argv.slice(2), A = {}, names = [];
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') && !['draft', 'preview', 'reuse', 'capture', 'nocal'].includes(av[i].slice(2)) ? av[++i] : true; else names.push(av[i]);
const file = k => k.replace(':', '-') + '.bin';

function index() {
  mkdirSync(OUT, { recursive: true });
  const old = existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8').match(/\{[\s\S]*\}/)[0]) : {};
  const map = {}; for (const [k, f] of Object.entries({ ...old, ...fresh })) if (existsSync(join(OUT, f))) map[k] = f;
  const body = Object.keys(map).sort().map(k => `  ${JSON.stringify(k)}: ${JSON.stringify(map[k])}`).join(',\n');
  writeFileSync(INDEX, `// Written by tests/spaceballs/gfx/bake/bake.mjs: the sets that have baked light.\nexport const BAKES = {\n${body}\n};\n`);
}
const fresh = {};
if (A.drop) { rmSync(join(OUT, file(A.drop)), { force: true }); index(); process.exit(0); }

let list = names.length ? names : Object.keys(SETS);
if (list[0] === 'all') {
  const { content } = await import(join(game, 'js/core/content.js'));
  const { BUILT } = await import(join(game, 'js/stage/built.js')).catch(() => ({ BUILT: new Set() }));
  list = [...new Set([...Object.keys(SETS), ...Object.entries(content.sets).filter(([id, s]) => s.room && id !== 'studio' && !BUILT.has(id)).map(([id]) => id)])];
}
execFileSync('sh', [join(here, 'setup.sh')], { stdio: 'inherit' });
const py = process.env.BAKE_PY || 'python3';
if (spawnSync(py, ['-c', 'import numpy']).status) { console.error('numpy is needed: pip install numpy, or set BAKE_PY'); process.exit(1); }

let srv, browser, page;
async function open() {
  srv = await serve(0); browser = await launch();
  page = await browser.newPage({ viewport: { width: 320, height: 180 } });
  page.on('pageerror', e => { console.log('PAGE ERROR', e.message); if (!page.up) process.exit(1); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/games/spaceballs/?capture=1&q=high&gfx=notaa,noshot`);
  await page.waitForFunction('window.__CAP__', null, { timeout: 180000 }); page.up = true;
}
let bad = 0;
try {
  for (const key of list) {
    const [set, variant] = key.split(':'), o = SETS[key] || {}, dir = join(WORK, key.replace(':', '-'));
    mkdirSync(dir, { recursive: true });
    if (!A.reuse || !existsSync(join(dir, 'meta.json'))) {
      if (!page) await open();
      const q = `set=${set}${variant ? '&variant=' + variant : ''}${o.look ? '&look=' + o.look : ''}`;
      const meta = await page.evaluate(async ([q, o]) => {
        const C = window.__CAP__; C.V.R.q.bake = 0; await C.open({ query: q });
        if (o.eval) await C.eval(o.eval);
        await C.frame(2, false); await C.frame(0.5, false); C.V.render(0.016);
        const cap = await import('/tests/spaceballs/gfx/bake/capture.js');
        const m = cap.capture(C.V, o);
        return { m, sizes: Object.fromEntries(Object.entries(window.__bake).map(([k, v]) => [k, v.byteLength])) };
      }, [q, o]);
      if (meta.m.own) { console.log(`${key}: carries its own baked light, which the renderer reads directly`); rmSync(join(OUT, file(key)), { force: true }); index(); continue; }
      for (const [n, size] of Object.entries(meta.sizes)) {
        const parts = [];
        for (let at = 0; at < size; at += 4e6) parts.push(Buffer.from(await page.evaluate(async a => (await import('/tests/spaceballs/gfx/bake/capture.js')).chunk(...a), [n, at, 4e6]), 'base64'));
        writeFileSync(join(dir, n + '.f32'), Buffer.concat(parts));
      }
      writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta.m));
    }
    const args = [join(here, 'trace.py'), dir, join(OUT, file(key)), '--opts', JSON.stringify(o), '--spp', String(A.spp || (A.draft ? 64 : o.spp || 256)), '--cells', String(A.cells || (A.draft ? 15000 : o.cells || 60000)), '--heroes', String(A.heroes ?? o.heroes ?? 8)];
    if (A.preview) args.push('--preview', join(dir, 'preview.png'));
    if (A.capture) continue;
    const r = spawnSync(py, args, { stdio: 'inherit' });
    if (r.status) { bad++; console.error(`${key}: bake failed`); continue; }
    if (!A.nocal && o.fit === undefined) {
      // measure the level against the live picture
      if (!page) await open();
      const q = `set=${set}${variant ? '&variant=' + variant : ''}${o.look ? '&look=' + o.look : ''}`;
      const fit = await page.evaluate(async ([q, o, b64]) => {
        const C = window.__CAP__; C.V.R.q.bake = 0; await C.open({ query: q });
        if (o.eval) await C.eval(o.eval);
        await C.frame(2, false); await C.frame(0.5, false); C.V.render(0.016);
        return (await import('/tests/spaceballs/gfx/bake/capture.js')).calibrate(C, b64);
      }, [q, o, readFileSync(join(OUT, file(key))).toString('base64')]);
      if (fit) { execFileSync(py, [join(here, 'trace.py'), dir, join(OUT, file(key)), '--refit', String(fit)], { stdio: 'inherit' }); console.log(`  measured fit ${fit.toFixed(2)}`); }
    }
    fresh[key] = file(key); for (const a of o.also || []) fresh[a] = file(key); index();
  }
} finally { await browser?.close(); srv?.close(); }
process.exit(bad ? 1 : 0);
