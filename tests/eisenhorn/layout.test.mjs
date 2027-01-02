import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickQuality, QUALITY } from '../../games/eisenhorn/js/gfx/quality.js';

const read = f => fs.readFileSync(new URL(`../../games/eisenhorn/${f}`, import.meta.url), 'utf8');

test('the overlay over the action draws shapes, never text', () => {
  for (const f of ['js/hud.js', 'js/view.js', 'js/main.js', 'js/ui.js']) assert.doesNotMatch(read(f), /fillText|strokeText/, f);
});

test('every readout sits in an edge band', () => {
  const html = read('index.html'), hud = html.slice(html.indexOf('<div id="hud"'), html.indexOf('<section id="card"'));
  const top = hud.slice(hud.indexOf('<div id="top">'), hud.indexOf('<div id="bot">')), bot = hud.slice(hud.indexOf('<div id="bot">'), hud.indexOf('<div id="touch"'));
  for (const id of ['tl', 'tr', 'boss', 'banner', 'callout', 'caption', 'toasts', 'leave', 'stance']) assert.ok(top.includes(`id="${id}"`), id);
  for (const id of ['vitals', 'hint', 'prompt']) assert.ok(bot.includes(`id="${id}"`), id);
  assert.doesNotMatch(read('style.css'), /#panel\.center/);
});

test('phones and tablets get a sensible starting quality', () => {
  assert.equal(pickQuality('Apple GPU', true), 'medium');
  assert.equal(pickQuality('Mali-G78', true), 'low');
  assert.equal(pickQuality('Adreno (TM) 740', true, 8), 'medium');
  assert.equal(pickQuality('Adreno (TM) 740', true, 4), 'low');
  assert.ok(QUALITY.low.shadow > 0 && QUALITY.low.bloom > 0);
});

test('the quality governor respects a display capped at 30 fps', async () => {
  const { Governor } = await import('../../games/eisenhorn/js/gfx/quality.js');
  const run = (g, f, sec = 40) => { for (let t = 0, i = 0; t < sec; i++) { const dt = f(i); t += dt; g.sample(dt); } return g.dyn; };
  assert.equal(run(new Governor(), () => 1 / 30), 1);
  assert.equal(run(new Governor(), i => (i % 2 ? 1 / 20 : 1 / 45)), 0.6);
  assert.equal(run(new Governor(), () => 1 / 60), 1);
});
