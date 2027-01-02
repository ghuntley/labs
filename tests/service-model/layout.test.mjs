import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { CLEAR, layoutFor, askShift, paginate, pageAt } from '../../games/service-model/js/layout.js';
import { CHAPTERS } from '../../games/service-model/js/story/index.js';
import { script } from '../../games/service-model/js/story/script.js';
import { Governor, autoQuality, lowerTier } from '../../games/service-model/js/gfx/quality.js';

const root = new URL('../../games/service-model/', import.meta.url);

test('every browser module parses and every element it names exists', () => {
  const html = readFileSync(new URL('index.html', root), 'utf8'), ids = new Set([...html.matchAll(/id="([\w-]+)"/g)].map(m => m[1]));
  const files = readdirSync(new URL('js/', root), { recursive: true }).filter(f => f.endsWith('.js'));
  for (const f of ['main.js', 'hud.js', 'ui.js', 'input.js', 'audio.js', 'view.js', 'trailer.js', 'worker.js', 'gfx/render.js', 'gfx/actors.js', 'gfx/signs.js', 'gfx/fx.js']) {
    assert.ok(files.includes(f), f);
    const src = readFileSync(new URL('js/' + f, root), 'utf8');
    const r = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: src, encoding: 'utf8' });
    assert.equal(r.status, 0, `${f}: ${r.stderr}`);
    for (const m of src.matchAll(/(?:\$|\bon)\('([\w-]+)'/g)) assert.ok(ids.has(m[1]), `${f}: no #${m[1]}`);
    if (f === 'hud.js') for (const m of src.match(/for \(const id of \[([^\]]+)\]/)[1].matchAll(/'([\w-]+)'/g)) assert.ok(ids.has(m[1]), m[1]);
  }
});

test('layouts suit phones, tablets and desktops', () => {
  assert.deepEqual(layoutFor(390, 844), { lay: 'tall', short: false });
  assert.deepEqual(layoutFor(844, 390), { lay: 'wide', short: true });
  assert.deepEqual(layoutFor(820, 1180), { lay: 'tall', short: false });
  assert.deepEqual(layoutFor(1180, 820), { lay: 'wide', short: false });
  assert.deepEqual(layoutFor(1920, 1080), { lay: 'wide', short: false });
  assert.ok(CLEAR.x1 - CLEAR.x0 >= 0.25 && CLEAR.y1 - CLEAR.y0 >= 0.25);
  assert.ok(askShift(layoutFor(1280, 720))[0] > 0);
});

test('long passages page without losing a word', () => {
  for (const c of CHAPTERS) for (const l of script(c)) for (const max of [60, 90, 140]) {
    const P = paginate(l.text, max);
    assert.equal(P.join(' '), l.text);
    for (const p of P) assert.ok(p.length > 0 && (p.length <= max || !p.includes(' ')), p);
    assert.equal(pageAt(P, 0), 0); assert.equal(pageAt(P, 1), P.length - 1);
  }
  assert.deepEqual(paginate('One sentence here. Another sentence there.', 30), ['One sentence here.', 'Another sentence there.']);
});

test('phones start on a lighter tier and a power-saving frame cap costs no sharpness', () => {
  assert.equal(autoQuality({ gpu: 'Apple GPU', mobile: true }), 'low');
  assert.equal(autoQuality({ gpu: 'Adreno (TM) 740', mobile: true }), 'low');
  assert.equal(autoQuality({ gpu: 'NVIDIA GeForce RTX', cores: 8 }), 'high');
  assert.equal(lowerTier('low'), 'low');
  const held = new Governor(true);
  for (let i = 0; i < 30 * 30; i++) assert.equal(held.sample(1 / 30), null);
  assert.equal(held.dyn, 1);
  const slow = new Governor(true); let lowered = false;
  for (let i = 0; i < 20 * 40; i++) if (slow.sample(0.05) === 'lower') lowered = true;
  assert.ok(lowered && slow.dyn < 1);
});
