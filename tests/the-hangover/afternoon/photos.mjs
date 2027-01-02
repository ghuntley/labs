// Renders the lost-night snapshots in-engine with the `snapshot` look.
// Rerun when the cast, props or sets change.
// node tests/the-hangover/afternoon/photos.mjs [id,id|all] [tier]
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';
import { PHOTOS } from '../../../games/the-hangover/js/story/afternoon/photos.js';

// cam: [x, y, z, lookX, lookY, lookZ, fov, roll]
// who: [id, x, z, heading, pose, { hold, act, at (0..1 of the clip), face, y, seat, hat, chest, ride, look }]
// props: [kind, x, y, z, heading]   items: [item, x, y, z, heading, scale]   models: [model, x, y, z, heading, pitch, roll, scale]
// fill: strength of a soft light beside the camera.
const SHOTS = {
  veil: { place: 'hom-crash', cam: [-29.9, 1.15, -11.9, -30, 1.95, -15.0, 60, 0.04], fill: 10, who: [
    ['doug', -30, -14.4, 0.1, 'idle', { hold: 'bouquet', act: 'show', at: 0.5, face: 'laugh', hat: 'veil' }],
    ['phil', -31.0, -14.9, 0.6, 'laugh_loop', { face: 'laugh' }], ['stu', -29.0, -14.9, -0.5, 'clap', { face: 'grin' }]] },
  mugshot: { place: 'aft-station', cam: [-8, 1.45, 3.9, -8, 1.4, 0.5, 46], props: [['chart', -8, 0, 0.12, 0]], who:
    [['phil', 'smirk'], ['stu', 'scared'], ['alan', 'grin'], ['doug', 'sheepish']].map(([w, face], i) => [w, -9.2 + i * 0.8, 0.7, 0, 'carry', { face, chest: 'slate', look: [-8, 1.6, 3.9] }]) },
  loafers: { place: 'villa', variant: 'evening', cam: [0.3, 1.5, -0.9, 0, 1.35, -3.2, 48, -0.05], who: [
    ['alan', 0, -3.1, 0.15, 'idle', { hold: 'shoes', act: 'show', at: 0.5, face: 'grin' }],
    ['phil', -1.15, -3.6, 0.7, 'laugh_loop', { face: 'laugh' }], ['chow:suit', 1.15, -3.5, -0.7, 'hands_hips', { face: 'furious' }]] },
  champfan: { place: 'aft-mansion', cam: [13.6, 1.55, -8.3, 13.9, 1.8, -12, 54, 0.04], fill: 8, who: [
    ['phil', 12.9, -11.3, 1.75, 'brawl_idle', { act: 'punch', at: 0.4, face: 'determined' }], ['alan', 15.1, -11.1, -0.6, 'flex', { face: 'awed' }]] },
  kitty: { place: 'villa', variant: 'evening', cam: [3.9, 1.55, -1.4, 6.4, 1.35, -2.8, 50], things: { bathdoor: 0 }, fill: 5, who: [
    ['stu', 6.2, -2.4, -0.6, 'idle_nervous', { hold: 'steak', act: 'show', at: 0.5, face: 'scared', look: [3.9, 1.6, -1.4] }], ['alan', 5.7, -3.7, -1.0, 'laugh_loop', { face: 'laugh' }]] },
  splash: { place: 'aft-mansion', cam: [0.3, 2.6, 23.4, 0, 0.85, 19.9, 52, 0.05], fill: 14, fx: [['splash', [0.9, 0.65, 19.3]]], who: [
    ['alan', 0.2, 19.6, 1.45, 'lie', { y: 0.45, seat: 0.08, face: 'grin' }], ['phil', -1.35, 21.0, 0.4, 'cheer', { hold: 'champagne', face: 'laugh' }], ['doug', 1.45, 21.0, -0.4, 'clap', { face: 'laugh' }]] },
  dice: { place: 'casino', variant: 'flashback', cam: [-4.6, 1.7, -3.2, -6.6, 1.5, -3.8, 40, 0.05], fill: 8, who: [
    ['alan', -6.6, -3.4, 2.0, 'idle', { hold: 'dice', act: 'show', at: 0.5, face: 'awed' }], ['chow:suit', -6.6, -4.3, 1.2, 'idle', { act: 'kiss_blow', at: 0.45, face: 'smirk' }]] },
  bags: { place: 'casino', variant: 'flashback', cam: [-6.5, 1.7, -2.9, -8.4, 1.2, -4.6, 46, -0.04], bare: true, fill: 10,
    items: [['satchel', -7.7, 0.86, -4.4, 0.85, 1.1], ['satchel', -8.1, 0.86, -4.0, 0.75, 1.1]], who: [
    ['alan', -9.4, -5.3, 1.0, 'laugh_loop', { face: 'laugh' }], ['chow:suit', -9.4, -4.2, 1.2, 'cheer', { face: 'grin' }]] },
  tower: { place: 'casino', cam: [0.2, 1.75, 5.3, 0, 1.7, 3.0, 42], fill: 8, who: [
    ['doug', 0, 3.0, 0.1, 'idle', { hat: 'chiptower', face: 'determined' }], ['stu', -0.95, 2.7, 0.7, 'clap', { face: 'awed' }], ['phil', 0.95, 2.7, -0.6, 'laugh_loop', { face: 'laugh' }]] },
  twodougs: { place: 'casino', cam: [-3, 1.6, 6.7, -3, 1.4, 4.4, 44], fill: 8, who: [
    ['doug', -3.47, 4.4, 1.35, 'idle', { act: 'handshake', at: 0.5, face: 'grin', look: [-3, 1.6, 6.7] }], ['otherdoug:casual', -2.53, 4.4, -1.35, 'idle', { act: 'handshake', at: 0.5, face: 'grin', look: [-3, 1.6, 6.7] }],
    ['alan', -3, 3.3, 0, 'cheer', { face: 'laugh' }]] },
  mattress: { place: 'corridor', cam: [0.4, 2.0, -12.6, 0, 1.2, -15.8, 55, 0.05], models: [['mattress', 0, 1.0, -16.0, 0, 0.05, 0.06, 0.8]], who: [
    ['phil', -0.55, -14.95, 0.2, 'carry', { face: 'pained' }], ['stu', 0.6, -15.0, -0.2, 'carry', { face: 'laugh' }], ['alan', 0.1, -17.1, 0, 'carry', { face: 'grin' }]] },
  joyride: { place: 'outskirts', variant: 'night', cam: [6.3, 2.2, -197.8, 5.5, 1.2, -200.7, 42, -0.06], car: [5.5, -200, 0], fill: 8, who:
    ['phil', 'stu', 'alan', 'doug'].map((w, i) => [w, 0, 0, 0, i ? 'sit_cheer' : 'sit_drive', { ride: i, face: i === 2 ? 'grin' : 'laugh', ...(i ? { act: i % 2 ? 'horns' : 'fist_pump', at: 0.5 } : { act: 'thumbs_up', at: 0.5 }) }]) },
  conga: { place: 'casino', cam: [0.4, 1.6, 8.9, -0.2, 1.3, 5.8, 50, 0.05], fill: 8, who:
    ['alan', 'doug', 'stu', 'phil'].map((w, i) => [w, 1.0 - i * 0.8, 6.1 - i * 0.25, 1.4, i % 2 ? 'dance' : 'dance_silly', { face: 'laugh', look: [0.4, 1.6, 8.9] }]) },
  toast: { place: 'roof', variant: 'night', cam: [0, 1.65, -4.1, 0, 1.55, -7, 50], fill: 6, who:
    ['phil', 'stu', 'doug', 'alan'].map((w, i) => [w, -1.2 + i * 0.8, -7 + Math.abs(i - 1.5) * 0.3, (1.5 - i) * 0.25, 'idle', { hold: 'shot_glass', act: 'toast', at: 0.5, face: 'grin' }]) },
};

// Runs in the page.
async function stage(S) {
  const c = window.__capture, V = c.view, look = w => (w.includes(':') ? w : w + ':night');
  for (const l of window.lamps || []) l.remove(); window.lamps = [];
  const items = [...new Set([...S.who.map(w => w[5]?.hold), ...(S.items || []).map(i => i[0])].filter(Boolean))];
  await c.open({ id: 'snap', test: true, lines: {}, places: [S.place], cast: S.who.map(w => look(w[0])), props: ['classic', 'mattress', ...items],
    clips: [...new Set(S.who.flatMap(w => [w[4], w[5]?.act]).filter(Boolean))],
    scenes: [{ id: 's', place: S.place, with: { variant: S.variant || '' }, async run(g) {
      for (const [id, v] of Object.entries(S.things || {})) { const t = g.things.get(id); if (t) t.open = v; }
      const car = S.car && g.car('car', 'classic', [S.car[0], 0, S.car[1], S.car[2]], { state: 'topdown', lights: true });
      (S.props || []).forEach(([kind, ...at], i) => g.thing('p' + i, { model: 'aft-prop', at, size: [0.3, 0.3, 0.3], solid: false, data: { kind } }));
      (S.items || []).forEach(([item, x, y, z, h, scale = 1], i) => g.thing('i' + i, { model: 'aft-item', at: [x, y, z, h], size: [0.3, 0.3, 0.3], solid: false, data: { item, scale, lie: false } }));
      (S.models || []).forEach(([model, x, y, z, h, pitch = 0, roll = 0, size], i) => g.thing('m' + i, { model, at: [x, y, z, h], solid: false, data: size ? { size } : {} }).set({ pitch, roll }));
      S.who.forEach(([w, x, z, h, pose, o = {}], i) => {
        const a = g.add('a' + i, look(w), [x, o.y || 0, z, h], { fixed: true, solid: false, hold: o.hold, seed: 11 + i, marks: w === 'alan' && !S.bare ? ['satchel'] : [] });
        if (car) car.seat(a, o.ride, pose); else { a.setPose(pose); if (o.seat !== undefined) a.seat = o.seat; }
        if (o.face) a.emote(o.face);
        if (o.look) a.watch(o.look);
        a.snap = o;
      });
      g.look('snapshot');
      await g.until(() => false);
    } }] }, { hud: false });
  if (c.g.error) throw c.g.error;
  const g = c.g, [x, y, z, lx, ly, lz, fov, roll = 0] = S.cam;
  const lock = { pos: [x, y, z], look: [lx, ly, lz], fov, roll, blur: 0.2, focus: Math.hypot(x - lx, y - ly, z - lz), jolt: [0, 0, 0] };
  c.camera(() => lock);
  if (S.fill) window.lamps.push(V.R.light({ type: 'point', pos: [x + (lx - x) * 0.3 + 0.4, y + 0.8, z + (lz - z) * 0.3], color: '#fff4e8', power: S.fill, range: 12, glow: 0, priority: 20, bake: false }));
  await c.warm(0.05); await c.settle(); await c.warm(0.6);
  // Hats and slates ride on the body.
  for (const a of g.actors.values()) {
    const fig = V.figs.get(a)?.fig; if (!fig) continue;
    for (const [kind, sock, off] of [[a.snap.hat, 'head', [0, 0.12, 0]], [a.snap.chest, 'chest', [0, 0.06, 0.14]]]) {
      if (!kind) continue;
      const o = await V.model('aft-prop', { data: { kind } }); o.position.set(...off); fig.socket(sock).add(o);
    }
  }
  const held = [...g.actors.values()].filter(a => a.snap.act);
  for (const a of held) a.play(a.snap.act, { hold: true });
  await c.warm(0.05);
  for (const a of held) if (a.act) { a.act.t = a.act.sec * (a.snap.at ?? 0.5); a.act.rate = 0; }
  await c.warm(0.5);
  for (const [fx, pos] of S.fx || []) g.effect(fx, { pos, scale: 1.2 });
  g.fx.fade = 0;
  if (S.fx) await c.warm(0.3);
  await c.step(1 / 30, 4);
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
