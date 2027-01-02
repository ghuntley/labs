// Renders the lost-night snapshots and the wedding photo in the engine.
//   node tests/the-hangover/morning/photos.mjs [--q high] [--only id] [--out dir]
// Rerun once the cast and props change.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';

const args = process.argv.slice(2), opt = (f, d) => { const i = args.indexOf('--' + f); return i < 0 ? d : args[i + 1]; };
const q = opt('q', 'high'), only = opt('only', ''), out = opt('out', fileURLToPath(new URL('../../../games/the-hangover/assets/morning/photos/', import.meta.url)));

// Each scene runs in the page. P(who, x, z, heading, { pose, clip, face, hold, y, seat, marks })
const SHOTS = [
  { id: 'strike', place: 'villa', variant: 'night', cam: [[1.9, 1.25, -1.3], [-0.6, 0.85, -3.3], 52, 0.05], run: ({ P, build }) => {
    P('phil', -1.6, -2.7, 1.4, { clip: 'throw', at: 0.6, face: 'determined' });
    P('doug', -1.0, -4.3, 0.7, { pose: 'write', hold: 'notepad', face: 'grin' });
    P('alan', -2.6, -3.9, 1.0, { pose: 'cheer', face: 'laugh' });
    build(k => {
      for (let i = 0; i < 10; i++) { const row = [0, 1, 1, 2, 2, 2, 3, 3, 3, 3][i], j = i - [0, 1, 3, 6][row]; k.piece('bottle2', 0.3 + row * 0.26, 0, -2.9 + (j - row / 2) * 0.28, i, { accent: k.c('#1e4a1a', 'gloss') }, 1.5); }
      k.ball(k.c('#d02070', 'gloss'), 0.12, -0.4, 0.12, -2.85, null, 16);
    });
  } },
  { id: 'emperor', place: 'villa', variant: 'night', cam: [[-3.1, 1.6, -2.0], [-6.0, 1.4, -1.6], 46, -0.05], run: ({ g, P, build }) => {
    g.thing('emperor').hide();
    P('alan', -5.9, -2.05, 1.5, { clip: 'reach_high', at: 0.6, face: 'grin' });
    build(k => { k.piece('emperor', -6.1, 0, -1.2, 1.9, {}, 0.95); k.cyl(k.c('#e83a8a', 'gloss'), 0.13, 0.32, -6.12, 1.9, -1.2, { r2: 0.005, seg: 14, rz: 0.15 }); k.ball(k.c('#f0d030'), 0.04, -6.17, 2.23, -1.2); for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28; k.ball(k.c(['#f04a6a', '#f0c030', '#f07a30'][i % 3], 'leaf'), 0.05, -6.1 + Math.sin(a) * 0.2, 1.55 - Math.max(0, Math.cos(a - 1.9)) * 0.15, -1.2 + Math.cos(a) * 0.2, null, 6); } });
  } },
  { id: 'dice', place: 'lobby', look: 'casino', cam: [[10, 1.9, 5.4], [10, 1.3, 2.5], 50, 0.04], run: ({ P, build, F }) => {
    P('doug', 10.0, 2.55, 0, { hold: 'dice', clip: 'kiss_blow', at: 0.5, face: 'determined' });
    P('phil', 10.85, 2.5, -0.3, { pose: 'cheer', face: 'grin' }); P('alan', 9.15, 2.5, 0.3, { pose: 'clap', face: 'awed' });
    P('stu', 11.7, 2.7, -0.5, { pose: 'hands_head', face: 'shocked' }); P('dealer', 8.3, 2.8, 0.6, { pose: 'deal' });
    P('man:gambler', 12.6, 1.8, -0.4, { pose: 'cheer', id: 'x1' }); P('woman:gambler', 7.6, 1.9, 0.4, { pose: 'clap', id: 'x2' });
    build(k => k.at(10, 0, 3.7, Math.PI / 2, () => {
      const w = k.m('wood_dark'), felt = k.m('felt', '#1e6a3a');
      k.box(w, 1.6, 0.85, 4, 0, 0, 0, 0.05); k.box(felt, 1.4, 0.02, 3.8, 0, 0.85, 0, 0);
      for (const s of [-1, 1]) { k.box(k.m('leather_black'), 0.14, 0.22, 4.1, s * 0.8, 0.8, 0, 0.05); k.box(k.m('leather_black'), 1.7, 0.22, 0.14, 0, 0.8, s * 2, 0.05); }
      for (let i = 0; i < 7; i++) k.floor(k.c('#e8e0c0'), -0.5, -1.5 + i * 0.5, 0.5, -1.48 + i * 0.5, 0.875);
      for (let i = 0; i < 10; i++) F.chips(k, k.rand.range(-0.5, 0.5), 0.87, k.rand.range(-1.6, 1.6), 5);
    }));
  } },
  { id: 'cannonball', place: 'forecourt', variant: 'night', cam: [[-12.2, 1.9, 17.8], [-15.0, 1.75, 19.6], 50, 0.07], run: ({ P }) => {
    P('alan', -15.1, 19.0, 2.1, { y: 0.7, clip: 'salute', at: 0.5, face: 'grin' });
    P('doug', -14.25, 20.9, 2.5, { y: 0.7, pose: 'cheer', face: 'laugh' });
  } },
  { id: 'salute', place: 'strip', variant: 'night', cam: [[9.5, 1.5, -14.6], [9.5, 1.25, -19.8], 50, -0.04], run: ({ g, P }) => {
    g.car('c', 'cruiser', [9.5, 0, -21.4, -1.5708]);
    ['phil', 'stu', 'alan', 'doug'].forEach((w, i) => P(w, 8.3 + i * 0.8, -19.7, 0, { clip: 'salute', at: 0.5, face: ['smug', 'grin', 'laugh', 'determined'][i], marks: i === 0 ? ['shades'] : [] }));
  } },
  { id: 'wheelchair', place: 'mor-hospital', cam: [[13.8, 1.3, 3.6], [11.2, 1.0, 5.0], 50, 0.1], run: ({ P, build }) => {
    P('phil', 11.6, 4.7, 1.75, { seat: 0.5, pose: 'sit_cheer', face: 'laugh', marks: ['bandage', 'bracelet'] });
    P('doug', 10.8, 4.85, 1.75, { pose: 'push', face: 'grin' });
    P('stu', 9.4, 5.9, 1.9, { pose: 'run_panic', face: 'shocked' });
    build(k => k.piece('wheelchair', 11.6, 0, 4.7, 1.75, { cloth: k.c('#2a3a5a', 'cloth') }, 1.05));
  } },
  { id: 'vows', place: 'mor-chapel', look: 'wedding_night', cam: [[0.6, 1.6, -2.5], [-0.3, 1.45, -5.3], 48, 0.05], run: ({ P, build }) => {
    P('doug', -1.0, -4.6, 0.5, { pose: 'cry', face: 'sad' });
    P('stu', 0.6, -5.5, -1.0, { face: 'grin' }); P('jade:glamour', -0.2, -5.5, 1.1, { hold: 'bouquet', face: 'smile' });
    P('eddie', 0.2, -6.0, 0, { pose: 'read', hold: 'book', face: 'smug' });
    build(k => k.box(k.c('#ffffff', 'matte'), 0.12, 0.12, 0.01, -0.9, 1.55, -4.42, { rz: 0.6, ry: 0.5, b: 0 }));
  } },
  { id: 'goat', place: 'mor-lot', look: 'vegas_night', cam: [[-16.3, 1.4, 3.4], [-19.3, 1.1, 2.2], 50, -0.05], run: ({ P, build }) => {
    P('alan', -19.3, 1.2, 0.9, { clip: 'show', at: 0.5, face: 'grin' });
    P('phil', -19.0, 3.3, 2.3, { pose: 'arms_crossed', face: 'confused' });
    build(k => { k.box(k.c('#c8a860', 'matte'), 1.0, 0.4, 0.55, -19.3, 0, 2.25, { ry: 1.2, b: 0.05 }); k.piece('goat', -19.3, 0.4, 2.25, 1.1, { fur: k.c('#eee6d8', 'matte'), accent: k.c('#e02050', 'gloss') }, 1.1); });
  } },
  // The evidence photo. Faces sit where the inspect spots in chapel.js expect them.
  { id: 'wedding', place: 'mor-chapel', look: 'wedding_night', size: [960, 640], cam: [[0, 1.55, -1.9], [0, 1.5, -5.5], 36, 0], spots: { groom: 'stu', face: 'jade', doug: 'doug' }, run: ({ P }) => {
    P('stu', 0.4, -5.3, -0.15, { face: 'grin', pose: 'idle' });
    P('jade:glamour', -0.2, -5.3, 0.15, { face: 'smile', hold: 'bouquet' });
    P('doug', -0.85, -5.5, 0.25, { face: 'grin', clip: 'thumbs_up', at: 0.5 });
    P('phil', 1.1, -5.6, -0.3, { face: 'laugh', pose: 'cheer' });
    P('alan', -1.45, -5.85, 0.35, { face: 'laugh', clip: 'horns', at: 0.5 });
  } },
];

mkdirSync(out, { recursive: true });
const server = await serve(0), browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
  page.on('pageerror', e => console.log('page error:', e.message));
  page.on('console', m => { if (m.type() === 'error') console.log('error:', m.text().slice(0, 500)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=${q}`);
  await page.waitForFunction(() => window.__capture?.ready, null, { timeout: 180000 });
  for (const s of SHOTS) {
    if (only && !new RegExp(only).test(s.id)) continue;
    await page.evaluate(async ({ s, src }) => {
      const c = window.__capture, base = '/games/the-hangover/js/story/morning/arch/';
      const F = await import(base + 'furn.js'), { loadKit, KIT } = await import(base + 'kit.js');
      c.frozen = false; c.camera(null);
      const cast = 'phil:night,stu:night,alan:night,doug:night,jade:glamour,eddie,dealer,man:gambler,woman:gambler';
      await c.open({ id: 'sandbox', test: true, lines: {}, places: [s.place], cast: cast.split(','), props: ['cruiser', 'dice', 'bouquet', 'notepad', 'cocktail', 'book'],
        scenes: [{ id: 'snap', title: s.id, place: s.place, with: { variant: s.variant || '', look: s.look }, async run(g) { await g.until(() => false); } }] }, { hud: false });
      const g = c.g, k = c.view.place.api.kit, held = [];
      k.pieces = await loadKit(c.view.assets, KIT);
      const P = (who, x, z, h, o = {}) => {
        const id = o.id || who.split(':')[0], a = g.add(id, who.includes(':') || !/phil|stu|alan|doug/.test(who) ? who : who + ':night', [x, o.y || 0, z, h], { fixed: true, pose: o.pose, hold: o.hold, marks: o.marks, seed: id.length * 7 });
        if (o.seat) a.sit([x, 0, z, h], { seat: o.seat, pose: o.pose });
        a.emote(o.face || 'smile'); if (id === 'alan') a.mark('satchel');
        if (o.clip) held.push([a, o.clip, o.at ?? 0.5]);
        return a;
      };
      const build = fn => { k.noAO = true; k.add(k.object(() => fn(k))); };
      new Function('return ' + src)()({ g, P, build, F, k });
      g.look('snapshot', s.over || {});
      const [pos, look, fov, roll] = s.cam;
      c.camera(() => ({ pos, look, fov, roll, blur: 0.2, focus: Math.hypot(pos[0] - look[0], pos[1] - look[1], pos[2] - look[2]), jolt: [0, 0, 0] }));
      await c.step(1 / 30, 1); await c.settle(); await c.skipTo(1.2);
      for (const [a, clip, at] of held) { a.play(clip, { hold: true }); a.act.t = a.act.sec * at; a.act.rate = 0; }
      await c.step(1 / 30, 6);
    }, { s: { ...s, run: undefined }, src: s.run.toString() });
    const png = (await page.screenshot({ type: 'png', timeout: 180000 })).toString('base64');
    const res = await page.evaluate(async ({ png, s }) => {
      const c = window.__capture, [w, h] = s.size || [480, 320], img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
      const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = cv.getContext('2d');
      x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
      const spots = {};
      for (const [id, who] of Object.entries(s.spots || {})) { const v = new c.view.THREE.Vector3(...c.g.find(who).eye).project(c.view.R.camera); spots[id] = [+((v.x + 1) / 2).toFixed(2), +((1 - v.y) / 2).toFixed(2)]; }
      return { data: cv.toDataURL('image/webp', 0.82).split(',')[1], spots, warn: [...c.g.warnings, ...c.view.faults] };
    }, { png, s: { ...s, run: undefined } });
    writeFileSync(`${out}/${s.id}.webp`, Buffer.from(res.data, 'base64'));
    console.log(s.id, s.spots ? JSON.stringify(res.spots) : '', res.warn.join('; '));
  }
} finally { await browser.close(); server.close(); }
process.exit(0);
