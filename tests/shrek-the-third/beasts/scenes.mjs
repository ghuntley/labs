// Contact sheet of staged scenes in the real engine, with real held items, riders and carried actors.
//   node tests/shrek-the-third/beasts/scenes.mjs scenes.json|held|mounts out.jpg [--q low] [--cols 6] [--size 320x360]
// A scene: { cast, base, held, heldL, clip, u, yaw, zoom, y, speed, data, face, scale, label, fx, t, look, old (generated model), talk, frame: 'face', riders: [{ cast, off, socket, base, yaw, held, face, data }] }
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { args, serve, browser, page } from '../tools/lib.mjs';

const H = (cast, held, base = 'idle', o = {}) => ({ cast, held, base, ...o });
const PRESETS = {
  held: [
    H('charming', 'sword'), H('pirate', 'cutlass', 'fight_idle'), H('horseman', 'axe'), H('shrek', 'greatsword'), H('knight', 'halberd'), H('knight', 'halberd', 'fight_idle'),
    H('knight:evil', 'crossbow', 'fight_idle'), H('knight:evil', 'crossbow', 'fight_idle', { clip: 'shoot' }), H('witch', 'broom'), H('witch', 'broom', 'broom_ride', { y: 1, yaw: 1.2, zoom: 1.3 }), H('cinderella', 'mop', 'fight_idle'), H('fiona', 'torch'),
    H('mabel', 'mug'), H('stromboli', 'tankard', 'idle_angry'), H('townsman:noble', 'goblet'), H('townsman:waiter', 'tray'), H('evilqueen', 'cake'), H('artie', 'crown'),
    H('artie', 'book'), H('charming', 'script'), H('puss', 'scroll'), H('donkey:swapped', 'rapier', 'fight_idle'), H('principal', 'megaphone'), H('captain', 'horn', 'play_horn'),
    H('student:band', 'flute', 'play_horn'), H('student:band', 'tuba', 'play_horn'), H('student:band', 'drum', 'play_drum'), H('hook:conductor', 'baton', 'conduct'), H('dwarf:evil', 'hammer', 'hammer_work', { yaw: 1.2 }), H('dwarf:evil', 'paintbrush', 'scrub'),
    H('student:cheer', 'pompom', 'cheer', { heldL: 'pompom' }), H('fiddlesworth', 'scepter'), H('shrek', 'champagne'), H('shrek', 'flowers', 'idle_sad'), H('actor:stagehand', 'coconuts', 'play_drum'), H('knight', 'shield', 'idle', { heldL: 'shield', held: 'sword' }),
    H('horse', null, 'idle', { yaw: 1.2, zoom: 1.4, riders: [{ cast: 'lancelot', socket: 'seat', base: 'ride_gallop', held: 'lance' }] }), H('horse', null, 'idle', { yaw: 0.8, zoom: 1.3, riders: [{ cast: 'lancelot', socket: 'seat', base: 'ride', held: 'lance' }] }),
    H('charming', 'sword', 'fight_idle', { clip: 'slash' }), H('charming', 'sword', 'fight_idle', { clip: 'thrust' }), H('townsman', 'crate'), H('townsman', 'lantern'),
  ],
  mounts: [
    { cast: 'horse', yaw: 1.1, zoom: 1.3, riders: [{ cast: 'charming', socket: 'seat', base: 'ride' }] },
    { cast: 'horse', yaw: 0.6, zoom: 1.3, riders: [{ cast: 'shrek', socket: 'seat', base: 'ride_gallop' }] },
    { cast: 'dragon', scale: 0.75, base: 'fly', y: 3, yaw: 1.1, zoom: 1.2, riders: [{ cast: 'puss:swapped', off: [0, 3.2, 0.5], socket: 'seat', base: 'ride' }, { cast: 'donkey:swapped', off: [0, 3, -0.8], base: 'ride' }] },
    { cast: 'shrek', base: 'hold_baby', riders: [{ cast: 'baby', socket: 'carry', base: 'carried' }] },
    { cast: 'shrek', base: 'carry', yaw: 0.8, riders: [{ cast: 'donkey', off: [0, 1.3, 0.8], yaw: 1.57, base: 'carried' }] },
    { cast: 'shrek', yaw: 0.8, riders: [{ cast: 'puss', off: [0, 1.2, 0.8], base: 'carried' }] },
    { cast: 'doris', base: 'carry', riders: [{ cast: 'beauty', off: [0, 0.95, 0.55], yaw: 1.57, base: 'carried', face: 'sleep' }] },
    { cast: 'shrek', yaw: 0.8, zoom: 1.3, riders: [{ cast: 'lancelot', off: [0.45, 1.75, 0], yaw: Math.PI, base: 'carried' }] },
    { cast: 'shrek', base: 'carry', data: { overhead: true }, zoom: 1.5, riders: [{ cast: 'lancelot', off: [0, 2.25, 0.3], base: 'carried' }] },
    { cast: 'shrek', base: 'carry', zoom: 1.5, riders: [{ cast: 'artie', off: [0, 2.1, 0.3], base: 'carried' }] },
    { cast: 'cyclops', base: 'carry', yaw: 1.2, riders: [{ cast: 'cyclopskid', off: [0, 1.3, 0.7], yaw: Math.PI, base: 'carried' }] },
    { cast: 'shrek', speed: 2, zoom: 1.3, riders: [{ cast: 'donkey', off: [-0.8, 0.9, 0.1], base: 'carried' }, { cast: 'puss', off: [0.8, 1.0, 0.1], base: 'carried' }] },
  ],
};

const a = args(), [src, out] = a._;
const scenes = PRESETS[src] || JSON.parse(existsSync(src) ? readFileSync(src, 'utf8') : src);
const size = a.size || '320x360';
const srv = await serve(0), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'low'}`, { size });
let code = 0;
try {
  await p.waitForFunction(() => window.capture?.ready);
  await p.evaluate(() => { globalThis.S3_HERO_PREVIEW = true; });
  const cast = [...new Set(scenes.flatMap(s => [s.cast, ...(s.riders || []).map(r => r.cast)]))];
  await p.evaluate(async ([cast, set]) => {
    await window.capture.stage({ set, cast, run(g) { for (const pr of [...g.props.values()]) pr.remove(); const M = g.setDef.marks || {}; window.__o = [...g.where(M.center ? 'center' : 'start').pos]; } });
    await window.capture.seek(0.2);
  }, [cast, a.set || 'meadow']);
  const shots = [];
  for (const s of scenes) {
    await p.evaluate(async s => {
      const C = window.capture, g = C.g, o = window.__o;
      for (const x of [...g.actors.values()]) x.remove();
      const heroes = C.V.cast.beasts.sys?.heroes; if (heroes) heroes.on = !s.old;
      const mk = (id, d, at) => {
        const x = g.spawn(id, d.cast, at, { base: d.base, face: d.face, scale: d.scale, seed: d.seed || 1, solid: false, data: { still: true, ...d.data } });
        if (d.held) x.hold(d.held); if (d.heldL) x.hold(d.heldL, 'handL'); if (d.fx) x.effect(d.fx, 1); return x;
      };
      const h = mk('h', s, [o[0], o[1] + (s.y || 0), o[2], 0]);
      h.mode = 'fixed'; h.pos[1] = o[1] + (s.y || 0); h.ctrl = () => true;
      if (s.speed) { h.speed = s.speed; h.moveDir = [0, 0, 1]; }
      if (s.talk) { h.speaking = { t: 0.6, dur: 99, emo: s.talk, int: 0.9, text: 'What are you doing in my swamp?', viseme: 'A' }; h.talk = 0.9; }
      (s.riders || []).forEach((r, i) => { const x = mk('r' + i, r, h.pos); x.attach(h, r.off || [0, h.height * 0.7, 0], { socket: r.socket, base: r.base, yaw: r.yaw }); });
      const H = h.height, yaw = s.yaw ?? 0.5, face = s.frame === 'face', d = H * (face ? 1.15 : 3.3) * (s.zoom || 1), look = [o[0], h.pos[1] + H * (s.look ?? (face ? 0.86 : s.riders ? 0.75 : 0.55)), o[2] + (s.fwd || 0) * H];
      g.cam.shot({ pos: [look[0] + Math.sin(yaw) * d, look[1] + H * 0.25, look[2] + Math.cos(yaw) * d], look, fov: 30, aperture: 0 });
      await C.seek(s.t || 1, 1);
      if (s.clip) { const m = g.clip(s.clip); h.anim(s.clip, { hold: true }); await C.seek(s.u !== undefined ? s.u * m.dur : m.hits[0] ?? m.dur / 2, 2); }
      await C.step(1 / 30); await C.step(1 / 30);
    }, s);
    shots.push({ img: (await p.screenshot({ type: 'jpeg', quality: 85 })).toString('base64'), label: s.label || [s.old ? 'before' : '', s.cast, s.held, s.clip || s.base, ...(s.riders || []).map(r => '+' + r.cast)].filter(Boolean).join(' ') });
  }
  const info = await p.evaluate(() => window.capture.info());
  if (info.error || info.faults.length) { console.error(JSON.stringify(info)); code = 1; }
  const [w, h] = size.split('x').map(Number);
  const sheet = await p.evaluate(async ([shots, cols, w, h]) => {
    const c = document.createElement('canvas'); c.width = cols * w; c.height = Math.ceil(shots.length / cols) * h; const x = c.getContext('2d'); x.font = '13px sans-serif';
    for (const [i, s] of shots.entries()) { const im = new Image(); im.src = 'data:image/jpeg;base64,' + s.img; await im.decode(); const X = (i % cols) * w, Y = Math.floor(i / cols) * h; x.drawImage(im, X, Y); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(X, Y, x.measureText(s.label).width + 8, 18); x.fillStyle = '#fff'; x.fillText(s.label, X + 4, Y + 13); }
    return c.toDataURL('image/jpeg', 0.88).split(',')[1];
  }, [shots, +a.cols || 6, w, h]);
  writeFileSync(out, Buffer.from(sheet, 'base64')); console.log(out);
} catch (e) { console.error(e); code = 1; }
if (p.errors.length) code = 1;
await b.close(); srv.close(); process.exit(code);
