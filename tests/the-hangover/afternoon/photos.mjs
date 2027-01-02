// Renders the lost-night snapshots in-engine with the `snapshot` look.
// Rerun once the final cast and props have landed.
// node tests/the-hangover/afternoon/photos.mjs [id,id|all] [tier]
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';
import { PHOTOS } from '../../../games/the-hangover/js/story/afternoon/photos.js';

const PI = Math.PI, N = PI, E = PI / 2;
// cam: [x, y, z, lookX, lookY, lookZ, fov, roll]
// who: [id, x, z, heading, pose, { hold, act, at, face, y, seat, hat, chest, ride }]
// props: [kind, x, y, z, heading]   models: [model, x, y, z, heading, pitch, roll]
const SHOTS = {
  veil: { place: 'hom-crash', cam: [-26.8, 1.3, -13.2, -27, 2.3, -18, 58, 0.04], who: [
    ['doug', -27, -17.2, 0.2, 'cheer', { hold: 'bouquet', face: 'laugh', hat: 'veil' }],
    ['phil', -28.1, -17.7, 0.7, 'laugh_loop', { face: 'laugh' }], ['stu', -25.9, -17.7, -0.4, 'clap', { face: 'grin' }]] },
  mugshot: { place: 'aft-station', cam: [-8, 1.4, 4.3, -8, 1.35, 0.5, 45], props: [['chart', -8, 0, 0.12, 0]], who:
    [['phil', 'idle_cool', 'smirk'], ['stu', 'idle', 'scared'], ['alan', 'idle', 'grin'], ['doug', 'idle', 'sheepish']].map(([w, p, face], i) => [w, -9.2 + i * 0.8, 0.7, 0, p, { face, chest: 'slate' }]) },
  loafers: { place: 'villa', variant: 'evening', cam: [0.6, 1.3, -0.5, 0, 1.15, -3.2, 48, -0.05], who: [
    ['alan', 0, -3.1, 0.2, 'dance_silly', { hold: 'shoes', act: 'show', at: 0.7, face: 'grin' }],
    ['phil', -1.2, -3.6, 0.8, 'laugh_loop', { face: 'laugh' }], ['chow:suit', 1.3, -3.5, -0.7, 'hands_hips', { face: 'angry' }]] },
  champfan: { place: 'aft-mansion', cam: [10.6, 1.6, -5.6, 10.2, 1.75, -0.4, 50, 0.04], who: [
    ['phil', 9.2, -1.6, 1.3, 'brawl_idle', { act: 'punch', at: 0.25, face: 'determined' }], ['alan', 11.3, -1.5, -2.6, 'flex', { face: 'awed' }]] },
  kitty: { place: 'villa', variant: 'evening', cam: [3.4, 1.5, -2.2, 7, 1.3, -2.6, 50], things: { bathdoor: 0 }, who: [
    ['stu', 6.0, -2.0, -1.0, 'idle_nervous', { hold: 'steak', act: 'show', at: 0.7, face: 'scared' }], ['alan', 6.1, -3.5, -1.2, 'laugh_loop', { face: 'laugh' }]] },
  splash: { place: 'aft-mansion', cam: [0.6, 2.6, 23.4, 0, 0.9, 19.8, 52, 0.05], fx: [['splash', [0.9, 0.7, 19.4]]], who: [
    ['alan', 0.1, 19.6, 1.3, 'lie', { y: 0.5, seat: 0.08, face: 'grin' }], ['phil', -1.5, 21.0, 0.5, 'cheer', { hold: 'champagne', face: 'laugh' }], ['doug', 1.6, 21.0, -0.3, 'clap', { face: 'laugh' }]] },
  dice: { place: 'casino', variant: 'flashback', cam: [-4.6, 1.65, -1.6, -6.6, 1.4, -3.9, 42, 0.05], who: [
    ['alan', -6.6, -3.4, 1.9, 'idle', { hold: 'dice', act: 'show', at: 0.7, face: 'awed' }], ['chow:suit', -6.5, -4.4, 0.3, 'idle', { act: 'kiss_blow', at: 0.6, face: 'smirk' }]] },
  bags: { place: 'casino', variant: 'flashback', cam: [-6.2, 1.75, -2.6, -7.8, 1.1, -4.2, 48, -0.04], bare: true,
    props: [['satchel', -7.6, 0.86, -3.8, 1.0], ['satchel', -7.6, 0.86, -4.3, 1.1]], who: [
    ['alan', -8.6, -6.4, 0.6, 'laugh_loop', { face: 'laugh' }], ['chow:suit', -9.4, -4.6, 1.2, 'cheer', { face: 'grin' }]] },
  tower: { place: 'casino', cam: [0.3, 1.8, 5.1, 0, 1.7, 3.0, 45], who: [
    ['doug', 0, 3.0, 0.1, 'idle_nervous', { hat: 'chiptower', face: 'determined' }], ['stu', -0.95, 2.6, 0.8, 'clap', { face: 'awed' }], ['phil', 0.95, 2.6, -0.6, 'laugh_loop', { face: 'laugh' }]] },
  twodougs: { place: 'casino', cam: [-3, 1.55, 7.0, -3, 1.4, 4.4, 45], who: [
    ['doug', -3.5, 4.4, 1.2, 'idle', { act: 'handshake', at: 0.8, face: 'grin' }], ['otherdoug:casual', -2.5, 4.4, -1.2, 'idle', { act: 'handshake', at: 0.8, face: 'grin' }],
    ['alan', -3, 3.2, 0, 'cheer', { face: 'laugh' }]] },
  mattress: { place: 'corridor', cam: [0.4, 1.8, -12.4, 0, 1.2, -15.8, 55, 0.05], models: [['mattress', 0, 0.75, -16, 0, 0.05, 0.08]], who: [
    ['phil', -0.95, -15.2, 0.2, 'carry', { face: 'pained' }], ['stu', 0.95, -15.6, -0.2, 'carry', { face: 'laugh' }], ['alan', 0.2, -17.3, 0, 'carry', { face: 'grin' }]] },
  joyride: { place: 'outskirts', variant: 'night', cam: [6.0, 2.2, -197.8, 5.5, 1.2, -200.7, 45, -0.06], car: [5.5, -200, 0], who:
    ['phil', 'stu', 'alan', 'doug'].map((w, i) => [w, 0, 0, 0, 'sit_cheer', { ride: i, face: i === 2 ? 'grin' : 'laugh', act: i % 2 ? 'horns' : 'fist_pump', at: 0.5 }]) },
  conga: { place: 'casino', cam: [0.6, 1.6, 8.0, 0.1, 1.3, 5.4, 52, 0.05], who:
    ['alan', 'doug', 'stu', 'phil'].map((w, i) => [w, 1.1 - i * 0.7, 6.0 - i * 0.4, 1.5, i % 2 ? 'dance' : 'dance_silly', { face: 'laugh' }]) },
  toast: { place: 'roof', variant: 'night', cam: [0, 1.6, -3.6, 0, 1.5, -7, 50], who:
    ['phil', 'stu', 'doug', 'alan'].map((w, i) => [w, -1.2 + i * 0.8, -7 + Math.abs(i - 1.5) * 0.3, (1.5 - i) * 0.25, 'idle', { hold: 'shot_glass', act: 'toast', at: 0.8, face: 'grin' }]) },
};

// Runs in the page.
async function stage(S) {
  const c = window.__capture, look = w => (w.includes(':') ? w : w + ':night');
  const prop = (g, id, kind, at) => g.thing(id, { model: 'aft-prop', at, size: [0.3, 0.3, 0.3], solid: false, data: { kind } });
  const items = [...new Set(S.who.map(w => w[5]?.hold).filter(Boolean))];
  await c.open({ id: 'snap', test: true, lines: {}, places: [S.place], cast: S.who.map(w => look(w[0])), props: ['classic', 'mattress', ...items],
    clips: [...new Set(S.who.flatMap(w => [w[4], w[5]?.act]).filter(Boolean))],
    scenes: [{ id: 's', place: S.place, with: { variant: S.variant || '' }, async run(g) {
      for (const [id, v] of Object.entries(S.things || {})) { const t = g.things.get(id); if (t) t.open = v; }
      const car = S.car && g.car('car', 'classic', [S.car[0], 0, S.car[1], S.car[2]], { state: 'topdown', lights: true });
      (S.props || []).forEach(([kind, ...at], i) => prop(g, 'p' + i, kind, at));
      (S.models || []).forEach(([model, x, y, z, h, pitch = 0, roll = 0], i) => g.thing('m' + i, { model, at: [x, y, z, h], solid: false }).set({ pitch, roll }));
      S.who.forEach(([w, x, z, h, pose, o = {}], i) => {
        const a = g.add('a' + i, look(w), [x, o.y || 0, z, h], { fixed: true, solid: false, hold: o.hold, seed: 11 + i, marks: w === 'alan' && !S.bare ? ['satchel'] : [] });
        if (car) car.seat(a, o.ride, pose); else { a.setPose(pose); if (o.seat !== undefined) a.seat = o.seat; }
        if (o.face) a.emote(o.face);
        if (o.hat) prop(g, 'h' + i, o.hat, [x, a.height, z, h]).mount(a, [0, a.height - 0.03, 0]);
        if (o.chest) prop(g, 'c' + i, o.chest, [x, 1, z, h]).mount(a, [0, 1.0, 0.32]);
        a.snap = o;
      });
      g.look('snapshot');
      await g.until(() => false);
    } }] }, { hud: false });
  if (c.g.error) throw c.g.error;
  const g = c.g, [x, y, z, lx, ly, lz, fov, roll = 0] = S.cam;
  const lock = { pos: [x, y, z], look: [lx, ly, lz], fov, roll, blur: 0.2, focus: Math.hypot(x - lx, y - ly, z - lz), jolt: [0, 0, 0] };
  c.camera(() => lock);
  await c.step(1 / 30, 2); await new Promise(r => setTimeout(r, 400)); await c.settle();
  for (const a of g.actors.values()) if (a.snap.act) a.play(a.snap.act, { from: a.snap.at || 0.5, rate: 0.001 });
  for (const [fx, pos] of S.fx || []) g.effect(fx, { pos, scale: 1.2 });
  g.fx.fade = 0;
  await c.step(1 / 20, 10);
  const src = document.getElementById('game'), out = document.createElement('canvas'); out.width = 480; out.height = 320;
  const x2 = out.getContext('2d'); x2.imageSmoothingQuality = 'high'; x2.drawImage(src, 0, 0, 480, 320);
  x2.font = 'bold 15px monospace'; x2.textAlign = 'right'; x2.fillStyle = 'rgba(255,150,50,.9)'; x2.shadowColor = '#f60'; x2.shadowBlur = 4; x2.fillText("'09 6 13", 462, 304);
  return { url: out.toDataURL('image/webp', 0.82), faults: [...c.view.faults.splice(0), ...g.warnings] };
}

const only = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : Object.keys(SHOTS), tier = process.argv[3] || 'high';
const server = await serve(0), browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 720, height: 480 } });
  page.on('pageerror', e => console.log('page error:', e.message));
  page.on('console', m => { if (m.type() === 'error') console.log('error:', m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=${tier}`);
  await page.waitForFunction(() => window.__capture?.ready, null, { timeout: 180000 });
  for (const id of only) {
    const r = await page.evaluate(stage, SHOTS[id]);
    const dir = fileURLToPath(new URL(`../../../games/the-hangover/assets/${PHOTOS[id][0]}/photos/`, import.meta.url)); mkdirSync(dir, { recursive: true });
    writeFileSync(dir + id + '.webp', Buffer.from(r.url.split(',')[1], 'base64'));
    console.log(id, r.faults.join('; '));
  }
} finally { await browser.close(); server.close(); }
