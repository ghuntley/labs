// Renders the lost-night snapshots and the wedding photo in the engine.
//   node tests/the-hangover/morning/photos.mjs [--q high] [--only id] [--out dir]
// Rerun once the cast and props change.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';

const args = process.argv.slice(2), opt = (f, d) => { const i = args.indexOf('--' + f); return i < 0 ? d : args[i + 1]; };
const q = opt('q', 'high'), only = opt('only', ''), out = opt('out', fileURLToPath(new URL('../../../games/the-hangover/assets/morning/photos/', import.meta.url)));

// Each scene runs in the page. P(who, x, z, heading, { pose, clip, at, face, hold, y, seat, marks, look })
// prop(model, x, y, z, heading) places a shared model; lamp(pos, power) adds a fill light.
const SHOTS = [
  { id: 'strike', place: 'villa', variant: 'night', cam: [[0.9, 1.2, -1.2], [-1.2, 0.8, -3.2], 54, 0.05], run: ({ g, P, build, prop, lamp }) => {
    g.thing('pins').hide();
    P('phil', -1.2, -2.9, 1.75, { clip: 'feed', at: 0.45, face: 'determined', look: [0.1, 0.2, -2.8] });
    P('doug', -1.5, -4.2, 1.0, { pose: 'write', hold: 'notepad', face: 'grin' });
    P('alan', -2.5, -3.6, 1.1, { pose: 'cheer', face: 'laugh' });
    prop('bottle_pins', 0.0, 0, -2.8, -1.4, { data: { size: 1.3 } });
    build(k => k.ball(k.c('#d02070', 'gloss'), 0.11, -0.5, 0.11, -2.85, null, 16));
    lamp([0.8, 2.2, -2.0], 14);
  } },
  { id: 'emperor', place: 'villa', variant: 'night', cam: [[-3.3, 1.55, -2.3], [-6.0, 1.4, -1.75], 46, -0.05], run: ({ g, P, build, lamp }) => {
    g.thing('emperor').hide();
    P('alan', -5.8, -2.05, 1.45, { clip: 'reach_high', at: 0.5, face: 'grin' });
    build(k => { k.piece('emperor', -6.1, 0, -1.3, 1.9, {}, 0.95); k.cyl(k.c('#e83a8a', 'gloss'), 0.12, 0.3, -6.11, 1.86, -1.3, { r2: 0.005, seg: 14, rz: 0.15 }); k.ball(k.c('#f0d030'), 0.04, -6.16, 2.17, -1.3); for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28; k.ball(k.c(['#f04a6a', '#f0c030', '#f07a30'][i % 3], 'leaf'), 0.05, -6.1 + Math.sin(a) * 0.2, 1.55 - Math.max(0, Math.cos(a - 1.9)) * 0.15, -1.3 + Math.cos(a) * 0.2, null, 6); } });
    lamp([-4.2, 2.4, -2.4], 10);
  } },
  { id: 'dice', place: 'lobby', look: 'casino', cam: [[10, 1.85, 5.0], [10, 1.35, 2.5], 50, 0.04], run: ({ P, build, F }) => {
    P('doug', 10.0, 2.55, 0, { hold: 'dice', clip: 'kiss_blow', at: 0.3, face: 'determined' });
    P('phil', 10.85, 2.5, -0.3, { pose: 'cheer', face: 'grin' }); P('alan', 9.15, 2.5, 0.3, { pose: 'clap', face: 'awed' });
    P('stu', 11.55, 2.6, -0.5, { pose: 'hands_head', face: 'shocked' }); P('dealer', 8.45, 2.7, 0.6, { pose: 'deal' });
    P('man:gambler', 12.6, 1.8, -0.4, { pose: 'cheer', id: 'x1' }); P('woman:gambler', 7.6, 1.9, 0.4, { pose: 'clap', id: 'x2' });
    build(k => k.at(10, 0, 3.7, Math.PI / 2, () => {
      const w = k.m('wood_dark'), felt = k.m('felt', '#1e6a3a');
      k.box(w, 1.6, 0.85, 4, 0, 0, 0, 0.05); k.box(felt, 1.4, 0.02, 3.8, 0, 0.85, 0, 0);
      for (const s of [-1, 1]) { k.box(k.m('leather_black'), 0.14, 0.22, 4.1, s * 0.8, 0.8, 0, 0.05); k.box(k.m('leather_black'), 1.7, 0.22, 0.14, 0, 0.8, s * 2, 0.05); }
      for (let i = 0; i < 7; i++) k.floor(k.c('#e8e0c0'), -0.5, -1.5 + i * 0.5, 0.5, -1.48 + i * 0.5, 0.875);
      for (let i = 0; i < 10; i++) F.chips(k, k.rand.range(-0.5, 0.5), 0.87, k.rand.range(-1.6, 1.6), 5);
    }));
  } },
  { id: 'cannonball', place: 'forecourt', variant: 'night', cam: [[-12.0, 1.9, 17.4], [-14.9, 1.8, 19.3], 48, 0.07], run: ({ P, lamp }) => {
    P('alan', -15.3, 18.6, 2.2, { y: 0.7, clip: 'salute', at: 0.5, face: 'grin' });
    P('doug', -14.55, 19.95, 2.5, { y: 0.7, pose: 'cheer', face: 'laugh' });
    lamp([-12.6, 3, 17.6], 40);
  } },
  { id: 'salute', place: 'strip', variant: 'night', cam: [[9.5, 1.5, -16.2], [9.5, 1.35, -19.8], 46, -0.04], run: ({ g, P, lamp }) => {
    g.car('c', 'cruiser', [9.5, 0, -21.4, -1.5708], { siren: true, lights: true });
    ['phil', 'stu', 'alan', 'doug'].forEach((w, i) => P(w, 8.3 + i * 0.8, -19.7, (1.5 - i) * 0.1, { clip: 'salute', at: 0.5, face: ['smug', 'grin', 'laugh', 'determined'][i], marks: i === 0 ? ['shades'] : [] }));
    lamp([9.5, 2.6, -16.8], 30);
  } },
  { id: 'wheelchair', place: 'mor-hospital', cam: [[6.6, 1.4, 6.0], [4.3, 1.0, 4.7], 56, 0.08], run: ({ P, build }) => {
    P('phil', 4.7, 4.9, 1.5708, { seat: 0.5, pose: 'sit_cheer', face: 'laugh', marks: ['bandage', 'bracelet'] });
    P('doug', 3.85, 4.9, 1.5708, { pose: 'push', face: 'grin' });
    P('stu', 2.6, 4.2, 1.7, { pose: 'panic', face: 'shocked' });
    build(k => k.piece('wheelchair', 4.7, 0, 4.9, 1.5708, { cloth: k.c('#2a3a5a', 'cloth') }, 1.05));
  } },
  { id: 'vows', place: 'mor-chapel', look: 'wedding_night', cam: [[0.4, 1.6, -2.6], [-0.3, 1.45, -5.3], 46, 0.05], run: ({ P }) => {
    P('doug', -1.0, -4.6, 0.6, { clip: 'facepalm', at: 0.5, face: 'sad' });
    P('stu', 0.6, -5.5, -1.0, { face: 'grin' }); P('jade:glamour', -0.2, -5.5, 1.1, { hold: 'bouquet', face: 'smile' });
    P('eddie', 0.2, -6.0, 0, { pose: 'read', hold: 'book', face: 'smug' });
  } },
  { id: 'goat', place: 'mor-lot', look: 'vegas_night', cam: [[-15.6, 1.5, 2.6], [-19.3, 1.35, 2.1], 52, -0.05], run: ({ P, build, lamp }) => {
    P('alan', -19.2, 1.15, 1.1, { clip: 'show', at: 0.5, face: 'grin', look: [-19.0, 1.2, 2.2] });
    P('phil', -19.0, 3.25, 2.3, { pose: 'arms_crossed', face: 'confused', look: [-19.0, 1.2, 2.2] });
    build(k => { k.box(k.c('#c8a860', 'matte'), 0.55, 0.4, 1.1, -19.2, 0, 2.2, { ry: 0.9, b: 0.05 }); k.piece('goat', -19.2, 0.4, 2.2, 0.9, { fur: k.c('#eee6d8', 'matte'), accent: k.c('#e02050', 'gloss') }, 1.0); });
    lamp([-16.2, 2.6, 3.2], 30);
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
      await c.open({ id: 'sandbox', test: true, lines: {}, places: [s.place], cast: cast.split(','), props: ['cruiser', 'bottle_pins', 'dice', 'bouquet', 'notepad', 'cocktail', 'book'],
        scenes: [{ id: 'snap', title: s.id, place: s.place, with: { variant: s.variant || '', look: s.look }, async run(g) { await g.until(() => false); } }] }, { hud: false });
      const g = c.g, k = c.view.place.api.kit, held = [];
      k.pieces = await loadKit(c.view.assets, KIT);
      const P = (who, x, z, h, o = {}) => {
        const id = o.id || who.split(':')[0], a = g.add(id, who.includes(':') || !/phil|stu|alan|doug/.test(who) ? who : who + ':night', [x, o.y || 0, z, h], { fixed: true, pose: o.pose, hold: o.hold, marks: o.marks, seed: id.length * 7 });
        if (o.seat) a.sit([x, 0, z, h], { seat: o.seat, pose: o.pose });
        a.emote(o.face || 'smile'); if (id === 'alan') a.mark('satchel');
        a.watch(o.look || s.cam[0]);
        if (o.clip) held.push([a, o.clip, o.at ?? 0.5]);
        return a;
      };
      const build = fn => { k.noAO = true; k.add(k.object(() => fn(k))); };
      let n = 0; const prop = (model, x, y, z, h = 0, o = {}) => g.thing('p' + n++, { model, at: [x, y, z, h], solid: false, ...o });
      const lamps = []; const lamp = (pos, power) => lamps.push(c.view.R.light({ type: 'point', pos, color: '#fff4e8', power, range: 12, glow: 0, priority: 6 }));
      new Function('return ' + src)()({ g, P, build, F, k, prop, lamp });
      g.look('snapshot', s.over || {});
      const [pos, look, fov, roll] = s.cam;
      c.camera(() => ({ pos, look, fov, roll, blur: 0.2, focus: Math.hypot(pos[0] - look[0], pos[1] - look[1], pos[2] - look[2]), jolt: [0, 0, 0] }));
      const warm = c.warm ? s => c.warm(s) : s => c.step(1 / 30, Math.ceil(s * 30));
      await warm(0.05); await c.settle(); await warm(0.8);
      // start each gesture from its beginning, then hold it at the chosen moment
      for (const [a, clip] of held) a.play(clip, { hold: true });
      await warm(0.05);
      for (const [a, , at] of held) { a.act.t = a.act.sec * at; a.act.rate = 0; }
      await warm(0.5);
      await c.step(1 / 30, 4);
      window.lamps = lamps;
    }, { s: { ...s, run: undefined }, src: s.run.toString() });
    const png = (await page.screenshot({ type: 'png', timeout: 180000 })).toString('base64');
    const res = await page.evaluate(async ({ png, s }) => {
      const c = window.__capture, [w, h] = s.size || [480, 320], img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
      const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = cv.getContext('2d');
      x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
      const spots = {};
      for (const [id, who] of Object.entries(s.spots || {})) { const v = new c.view.THREE.Vector3(...c.g.find(who).eye).project(c.view.R.camera); spots[id] = [+((v.x + 1) / 2).toFixed(2), +((1 - v.y) / 2).toFixed(2)]; }
      for (const l of window.lamps) l.remove();
      return { data: cv.toDataURL('image/webp', 0.82).split(',')[1], spots, warn: [...c.g.warnings, ...c.view.faults] };
    }, { png, s: { ...s, run: undefined } });
    writeFileSync(`${out}/${s.id}.webp`, Buffer.from(res.data, 'base64'));
    console.log(s.id, s.spots ? JSON.stringify(res.spots) : '', res.warn.join('; '));
  }
} finally { await browser.close(); server.close(); }
process.exit(0);
