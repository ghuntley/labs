// Turntable, line-up and motion strips for the cast, rendered through the game's own capture hook.
//
//   node tests/big-lebowski/cast/studio.mjs line dude,walter,donny out.jpg [--yaw 0.4] [--gap 0.9]
//   node tests/big-lebowski/cast/studio.mjs turn dude out.jpg
//   node tests/big-lebowski/cast/studio.mjs face dude,walter out.jpg [--moods calm,joy,angry] [--yaws 0,1.5,3.1]
//   node tests/big-lebowski/cast/studio.mjs grid dude,walter,... out.jpg [--cols 6]
//   node tests/big-lebowski/cast/studio.mjs poses dude sit,sitStool:seat=0.7,drink@walter out.jpg [--hold drink] [--at 0.5]
//   node tests/big-lebowski/cast/studio.mjs strip dude bowl,drink+beer@walter out.jpg [--n 8] [--yaw 1.2] [--over sit]
//   node tests/big-lebowski/cast/studio.mjs walk dude walk,run out.jpg
// A model written dude+mop or dude++goatee tries another hairstyle or beard.
//   node tests/big-lebowski/cast/studio.mjs props dude case,pistol:aim,sheet:sit:offer@walter out.jpg [--near 1]
// Common: --q high|low  --set lot  --look day  --inside lit  --size 480x640
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { open } from '../tools/shot.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
const o = { q: opt('q', 'high'), set: opt('set', 'lot'), look: opt('look', 'day'), inside: opt('inside', undefined), yaw: +opt('yaw', 0.5), gap: +opt('gap', 0.95), cols: +opt('cols', 0),
  n: +opt('n', 8), at: +opt('at', 0.5), hold: opt('hold', null), over: opt('over', null), moods: opt('moods', ''), size: opt('size', ''), params: JSON.parse(opt('params', '{}')),
  speed: +opt('speed', 1.5), zoom: +opt('zoom', 1), spot: opt('spot', 'start'), talk: !!opt('talk', ''), yaws: opt('yaws', ''), near: !!opt('near', ''), eval: opt('eval', '') };
const [mode, who, a3, a4] = args;
const out = ['line', 'turn', 'face', 'grid'].includes(mode) ? a3 : a4;
const list = who.split(','), moves = a3.split(',');
const DEF = { line: '1600x800', turn: '400x720', face: '400x400', grid: '320x560', poses: '360x480', strip: '360x480', walk: '320x480' };
DEF.props = '320x440';
const [w, h] = (o.size || DEF[mode]).split('x').map(Number);

const { page, errors, close } = await open({ w, h, q: o.q });
await page.evaluate(async o => {
  const T = window.__TRAILER__, THREE = T.THREE;
  await T.preview({ set: o.set, look: o.look, inside: o.inside, cast: {} });
  const C = await import('/games/big-lebowski/js/cast/index.js');
  const V = await import('/games/big-lebowski/js/gfx/view.js');
  const G = await import('/games/big-lebowski/js/gfx/materials.js');
  const { SEAT } = await import('/games/big-lebowski/js/core/moves.js');
  if (o.eval) await (0, eval)(`(async()=>{${o.eval}})()`);
  const base = T.game.pos(o.spot);
  // face the sun so that the figures are lit from the front
  const sun = G.G.uSunDir.value, face = T.view.indoor ? 0 : Math.atan2(sun.x, sun.z) + 0.5;
  const S = window.S = { figs: [], props: [] };
  const fwd = [Math.sin(face), Math.cos(face)], right = [Math.cos(face), -Math.sin(face)];
  const at = (x, z) => [base.x + right[0] * x + fwd[0] * z, base.y, base.z + right[1] * x + fwd[1] * z];
  S.clear = () => { for (const f of S.figs) { f.root.removeFromParent(); f.dispose(); } for (const p of S.props) p.removeFromParent(); S.figs = []; S.props = []; };
  const { ROSTER } = await import('/games/big-lebowski/js/cast/fig/roster.js');
  S.add = async (id, x = 0, yaw = 0) => {
    // id+hair or id++beard tries another hairstyle or beard
    if (id.includes('+')) {
      const [b, hr, bd] = id.split('+'), r = { ...ROSTER[b], id, key: id };
      if (hr) r.hair = hr === '-' ? null : 'h_' + hr; if (bd) r.beard = bd === '-' ? null : 'h_' + bd;
      if ((hr && hr !== '-') || (bd && bd !== '-')) r.strands = null;
      ROSTER[id] = r; const A = await import('/games/big-lebowski/js/cast/actor.js');
      const f = new A.Actor(await A.loadActor(id), b); return S.put(f, x, yaw);
    }
    return S.put(C.make(await C.load(id), id), x, yaw);
  };
  S.put = async (f, x, yaw) => { T.stage.add(f.root);
    f.root.position.set(...at(x, 0)); f.root.rotation.y = face + yaw; f.params = { ...o.params };
    if (f.fig) { f.fig.face.nextBlink = 99; f.fig.face.nextDart = 99; }
    if (o.hold && !f.animal) await S.hold(f, o.hold);
    S.figs.push(f); return f;
  };
  S.hold = async (f, n) => { await V.loadProps([n]); C.grip(f, n); f.setOverlay(f.gripOver); };
  S.seat = (f, name) => {
    const hgt = SEAT[name] ?? (/^sit(?!Ground)|^slump|^drive/.test(name) ? 0.45 : 0); if (!hgt) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.45, hgt, 0.45), new THREE.MeshStandardMaterial({ color: 0x55504a, roughness: 0.8 }));
    m.position.copy(f.root.position); m.position.y += hgt / 2; m.rotation.y = f.root.rotation.y; m.receiveShadow = true; T.stage.add(m); S.props.push(m);
  };
  S.pose = (f, name, u) => {
    if (f.animal) { f.play(name, 0, { restart: true }); f.t = u * f.cur.dur; f.update(0.001); return; }
    const r = C.resolve(name);
    if (o.over) { f.play(o.over, 0); f.update(0.02); f.setOverlay(r); f.update(0.001); f.an.overW = 1; f.an.overT = f.an.over.dur * u; f.update(0.001); S.seat(f, o.over); return; }
    f.play(r, 0, { restart: true });
    if (!f.cur.loop) f.setOverlay(null);
    f.t = f.cur.loop ? u * 4 : u * f.cur.dur; f.rate = 0;
    if (o.talk) f.talking = true;
    for (let i = 0; i < 12; i++) f.update(1 / 30);
    f.settleFace(); f.update(1 / 30);
    S.seat(f, r);
  };
  S.cam = (x, y, z, dist, yaw = 0, up = 0.1, fov = 30) => {
    const c = at(x, z), a = face + yaw;
    T.camera({ pos: [c[0] + Math.sin(a) * dist, c[1] + y + up, c[2] + Math.cos(a) * dist], at: [c[0], c[1] + y, c[2]], fov, dof: 0 });
    T.skip(0.05);
  };
  S.frame = (f, yaw = 0, zoom = 1) => {
    const p = f.animal ? f.root.position.clone().setY(f.root.position.y + 0.15) : f.bonePos('hips');
    const d = [p.x - base.x, p.z - base.z], x = d[0] * right[0] + d[1] * right[1], z = d[0] * fwd[0] + d[1] * fwd[1];
    const y = f.animal ? f.hip * 1.1 : Math.max(0.5, p.y - base.y) + Math.max(0, zoom - 1) * 0.6;
    S.cam(x, y, z, (f.animal ? 1.25 : 4.6) / zoom, yaw, f.animal ? 0.25 : 0.3);
  };
  S.near = (f, yaw = 0, zoom = 1) => {
    const p = f.held?.G.kind === 'worn' ? f.bonePos('head') : f.bonePos('handR').lerp(f.bonePos('head'), 0.35), d = [p.x - base.x, p.z - base.z];
    S.cam(d[0] * right[0] + d[1] * right[1], p.y - base.y, d[0] * fwd[0] + d[1] * fwd[1], 1.8 / zoom, yaw, 0.25);
  };
  S.close = (f, yaw = 0.3, zoom = 1) => {
    const p = f.bonePos('head'), d = [p.x - base.x, p.z - base.z];
    S.cam(d[0] * right[0] + d[1] * right[1], p.y - base.y + 0.07, d[0] * fwd[0] + d[1] * fwd[1], 0.85 / zoom, yaw, 0.03);
  };
  S.label = t => { let e = document.getElementById('lbl'); if (!e) { e = document.createElement('div'); e.id = 'lbl'; e.style.cssText = 'position:fixed;left:6px;top:4px;color:#fff;font:600 15px sans-serif;text-shadow:0 0 3px #000,0 0 3px #000;z-index:99'; document.body.append(e); } e.textContent = t; };
  S.draw = () => { T.step(0); T.step(0); };
}, o);

fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cast-'));
const files = [];
const shot = async (label, fn, arg) => {
  await page.evaluate(async ([fn, arg]) => { await (0, eval)(`(${fn})`)(window.S, arg); }, [fn.toString(), arg]);
  await page.evaluate(async l => { window.S.label(l); window.S.draw(); await (await import('/games/big-lebowski/js/cast/actor.js')).castKit()?.ready(); window.S.draw(); }, label);
  const f = path.join(dir, `${String(files.length).padStart(3, '0')}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 90 }); files.push(f);
};
const idle = async (S, [id, yaw, zoom]) => { S.clear(); const f = await S.add(id, 0, yaw); S.pose(f, 'idle', 0.3); S.frame(f, 0, zoom); f.update(0.03); };
let cols = o.cols;
if (mode === 'line') {
  await shot('', async (S, [list, o]) => {
    const n = list.length; for (let i = 0; i < n; i++) { const f = await S.add(list[i], (i - (n - 1) / 2) * o.gap, o.yaw * 0.5); S.pose(f, 'idle', 0.3); }
    const span = n * o.gap + 0.4; S.cam(0, 0.95, 0, Math.max(4.4, span / 2 / Math.tan(15 * Math.PI / 180) / (innerWidth / innerHeight)) / o.zoom, 0, 0.2);
    for (const f of S.figs) f.update(0.03);
  }, [list, o]);
} else if (mode === 'turn') {
  for (const id of list) for (const y of [0, 0.8, 1.57, 3.14]) await shot(id, idle, [id, y, o.zoom]);
  cols ||= 4;
} else if (mode === 'grid') {
  for (const id of list) await shot(id, idle, [id, o.yaw, o.zoom]);
  cols ||= Math.min(6, list.length);
} else if (mode === 'face') {
  const moods = o.moods ? o.moods.split(',') : ['calm'];
  const yaws = o.yaws ? o.yaws.split(',').map(Number) : [null];
  for (const id of list) for (const m of moods) for (const y of yaws) await shot(moods.length > 1 ? `${id} ${m}` : id, async (S, [id, m, o, y]) => {
    S.clear(); const f = await S.add(id, 0, y ?? 0); if (y !== null) o = { ...o, yaw: 0 };
    S.pose(f, 'idle', 0.3); S.close(f, o.yaw * 0.6, o.zoom);
    f.setMood(m, 1); if (y === null) f.look = window.__TRAILER__.view.cam.position.clone();
    if (o.talk) { f.talking = true; f.lips = { open: 0.8, round: 0.2, wide: 0.2, stress: 0.5 }; }
    for (let i = 0; i < 30; i++) f.update(0.05); f.settleFace(); f.update(0.02); S.close(f, o.yaw * 0.6, o.zoom);
  }, [id, m, o, y]);
  cols ||= o.yaws ? yaws.length : moods.length > 1 ? moods.length : Math.min(6, list.length);
} else if (mode === 'poses') {
  // each item is move[:k=0.5;m=2][@model]
  for (const m of moves) { const [spec, id = who] = m.split('@'), [mv, ps = ''] = spec.split(':'), v = Object.fromEntries(ps.split(';').filter(Boolean).map(s => s.split('=')).map(([a, b]) => [a, +b]));
    await shot(m, async (S, [id, m, v, o]) => {
    S.clear(); const f = await S.add(id, 0, o.yaw); Object.assign(f.params, v); S.frame(f, 0, o.zoom); S.pose(f, m, o.at); S.frame(f, 0, o.zoom); f.update(0.02);
  }, [id, mv, v, o]); }
  cols ||= Math.min(6, moves.length);
} else if (mode === 'strip') {
  // each item is move[+prop][@model]
  for (const item of moves) for (let i = 0; i < o.n; i++) { const [spec, id = who] = item.split('@'), [m, n] = spec.split('+'); await shot(`${m} ${i + 1}/${o.n}`, async (S, [id, m, n, u, o]) => {
    S.clear(); const f = await S.add(id, 0, o.yaw); if (n) await S.hold(f, n); S.frame(f, 0, o.zoom);
    S.pose(f, m, u);
    S.frame(f, 0, o.zoom); f.update(0.02);
  }, [id, m, n || null, i / (o.n - 1) * 0.98 + 0.01, o]); }
  cols ||= o.n;
} else if (mode === 'props') {
  // each item is prop[:move[:overlay[:k=0.5]]][@model]
  for (const m of moves) { const [spec, id = who] = m.split('@'), [n, mv = 'idle', ov, ps = ''] = spec.split(':'), v = Object.fromEntries(ps.split(';').filter(Boolean).map(s => s.split('=')).map(([a, b]) => [a, +b])); await shot(m, async (S, [id, n, mv, ov, v, o]) => {
    S.clear(); const f = await S.add(id, 0, o.yaw); Object.assign(f.params, v); await S.hold(f, n); if (ov) f.setOverlay(ov); S.frame(f, 0, o.zoom); S.pose(f, mv, o.at);
    if (o.near) S.near(f, 0, o.zoom); else S.frame(f, 0, o.zoom); f.update(0.02);
  }, [id, n, mv, ov || null, v, o]); }
  cols ||= Math.min(6, moves.length);
} else if (mode === 'walk') {
  for (const m of moves) for (let i = 0; i < o.n; i++) await shot(`${m} ${i + 1}`, async (S, [id, m, u, o]) => {
    S.clear(); const f = await S.add(id, 0, o.yaw); S.frame(f, 0, o.zoom);
    f.gait = m; f.speed = /run/.test(m) ? 4 : /jog/.test(m) ? 2.8 : o.speed;
    if (f.animal) { f.speed = /run/.test(m) ? 3.5 : Math.min(o.speed, f.an.K.runFrom * 0.8); f.update(0.03); f.an.phase = u; f.update(0.0001); }
    else { f.move(0); for (let k = 0; k < 10; k++) f.update(0.03); f.an.phase = u; f.update(0.0001); }
  }, [who, m, i / o.n, o]);
  cols ||= o.n;
}
await close();
if (files.length === 1) fs.copyFileSync(files[0], out);
else {
  const rows = Math.ceil(files.length / cols);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '1', '-i', path.join(dir, '%03d.jpg'), '-vf', `tile=${cols}x${rows}`, '-frames:v', '1', '-q:v', '3', out]);
}
fs.rmSync(dir, { recursive: true });
console.log(out);
process.exit(errors.length ? 1 : 0);
