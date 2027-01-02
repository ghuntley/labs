// Close-ups of the cast in real scenes, for judging faces. Reads shots.json (the format of ../bench/shots.json)
// and writes what ../tools/sheet.py reads.
//
//   node tests/big-lebowski/cast/look.mjs OUT [--only regex] [--q high] [--size 960x540] [--root DIR] [--list file] [--eval js]
//
// Extra fields of a shot:
//   on: 'walter'          frame this person closely
//   size: 0.42            metres of frame height at the face
//   a: 0.4                radians off the way the head faces; or keep: true to zoom in from where the scene's camera stands
//   d: 1.2, h: 0          distance and lift of the camera
//   glasses: false        toggle eyewear
//   strip: 6, every: 0.1  several frames side by side
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
const only = opt('only', ''), q = opt('q', 'high'), [w, h] = opt('size', '960x540').split('x').map(Number), list = opt('list', path.join(here, 'shots.json')), pre = opt('eval', '');
const root = path.resolve(opt('root', path.join(here, '../../..'))), out = path.resolve(args[0] || '/tmp/look');
fs.mkdirSync(out, { recursive: true });
const { open } = await import(pathToFileURL(path.join(root, 'tests/big-lebowski/tools/shot.mjs')).href);
let shots = JSON.parse(fs.readFileSync(list, 'utf8'));
if (only) shots = shots.filter(s => new RegExp(only).test(s.name));

const { page, errors, close } = await open({ w, h, q });
if (pre) await page.evaluate(async src => { await (0, eval)(`(async()=>{${src}})()`); }, pre);

async function take(o) {
  const T = window.__TRAILER__, THREE = T.THREE;
  const { on, size = 0.42, a = 0.35, d = 1.3, h: lift = 0, keep, glasses, strip, every, ...rest } = o;
  await T.scene(o.ch, o.s || 0, { ...rest, skip: o.at ?? o.skip, mute: true });
  const g = T.game, S = T.stage;
  for (const id in S.figs) { const F = S.figs[id].f?.fig?.face; if (F) { F.nextBlink = 99; F.blinkT = -1; } }
  if (on) {
    const who = g.a(on), F = S.figs[who.id], f = F.f;
    if (glasses !== undefined) f.fig.setGlasses(glasses);
    const from = S.pos.clone(); let fixed = null;
    const aim = () => {
      const head = F.head.clone(), e = f.bones.head.matrixWorld.elements, yaw = Math.atan2(e[8], e[10]) + a;
      const pos = keep ? from : new THREE.Vector3(head.x + Math.sin(yaw) * d, head.y + lift, head.z + Math.cos(yaw) * d);
      const dist = pos.distanceTo(head);
      return { pos: pos.toArray(), at: [head.x, head.y - size * 0.06, head.z], fov: 2 * Math.atan(size / 2 / dist) * 180 / Math.PI, dof: 0.5, focus: dist, subject: who };
    };
    const cam = Object.assign(() => fixed || aim(), { cam: true, isCam: true, keepFov: true, lens: true, subject: who });
    g.camera(cam); g.camera = () => {}; S.snap = true;
    T.skip(0.4); fixed = aim(); S.snap = true;
  } else T.skip(0.4);
  T.step();
  const A = await import('/games/big-lebowski/js/cast/actor.js'); await A.castKit()?.ready();
  T.step(); T.still();
  const I = T.view.r?.info; let cost = {};
  if (I) { I.autoReset = false; I.reset(); T.view.render(1 / 60); cost = { calls: I.render.calls, tris: I.render.triangles, tex: I.memory.textures }; I.autoReset = true; }
  return { ...T.state(), ...cost };
}

const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(out, f), 'utf8')); } catch { return d; } };
const stats = read('stats.json', {}), refs = read('refs.json', {}), all = new Map(read('shots.json', []).map(s => [s.name, s]));
for (const s of shots) {
  const t0 = Date.now(), { by, tags, ref, ...o } = s, file = path.join(out, s.name + '.jpg');
  try {
    stats[s.name] = { ...(await page.evaluate(take, o)), ms: Date.now() - t0 };
    if (o.strip) {
      const parts = [];
      for (let i = 0; i < o.strip; i++) {
        if (i) await page.evaluate(dt => { window.__TRAILER__.skip(dt); window.__TRAILER__.still(); }, o.every || 0.1);
        const p = path.join(out, `_${i}.jpg`); await page.screenshot({ path: p, type: 'jpeg', quality: 90, clip: { x: (w - h) / 2, y: 0, width: h, height: h } }); parts.push(p);
      }
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...parts.flatMap(p => ['-i', p]), '-filter_complex', `hstack=inputs=${parts.length}`, '-q:v', '3', file], { stdio: 'ignore' });
      for (const p of parts) fs.rmSync(p);
    } else await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
    refs[s.name] = ref; all.set(s.name, s);
    console.log(s.name, `${Date.now() - t0}ms`, stats[s.name].calls, stats[s.name].tris, (stats[s.name].line || '').slice(0, 50));
  } catch (e) { errors.push(String(e)); console.error(s.name, 'FAILED', e.message); }
}
await close();
fs.writeFileSync(path.join(out, 'shots.json'), JSON.stringify([...all.values()], null, 1));
fs.writeFileSync(path.join(out, 'refs.json'), JSON.stringify(refs));
fs.writeFileSync(path.join(out, 'stats.json'), JSON.stringify(stats, null, 1));
process.exit(errors.length ? 1 : 0);
