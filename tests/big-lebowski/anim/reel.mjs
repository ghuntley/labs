// Motion strips for judging animation, played through the game's own stage.
//
//   node tests/big-lebowski/anim/reel.mjs OUT.jpg [list.mjs|list.json] [--only regex] [--root DIR] [--q medium] [--n 8] [--size 240x320] [--dir DIR]
//
// Each entry is one row of frames:
//   { name, who: 'walter', pose: 'sit', say: 'angry | note: Some words here.', act: 'shrug', hold: 'drink', v: {...},
//     with: 'dude' (a listener off to the side), hear: true (the other one speaks), yaw, dist, n, gap, from, table }
//   { name, ch, s, line, skip, n, gap }   a stretch of a real scene
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
const only = opt('only', ''), root = path.resolve(opt('root', path.join(here, '../../..'))), q = opt('q', 'medium'), N = +opt('n', 8), size = opt('size', '240x320'), keep = opt('dir', ''), info = opt('info', '');
const [out, file = path.join(here, 'reels.mjs')] = args;
let list = file.endsWith('.json') ? JSON.parse(fs.readFileSync(file, 'utf8')) : (await import(pathToFileURL(path.resolve(file)).href)).default;
if (only) list = list.filter(e => new RegExp(only).test(e.name));
const { open } = await import(pathToFileURL(path.join(root, 'tests/big-lebowski/tools/shot.mjs')).href);
const [w, h] = size.split('x').map(Number);
const { page, errors, close } = await open({ w, h, q });
const dir = keep || fs.mkdtempSync(path.join(os.tmpdir(), 'reel-')); fs.mkdirSync(dir, { recursive: true });

async function stage(e) {
  const T = window.__TRAILER__, THREE = T.THREE;
  const label = t => { let d = document.getElementById('lbl'); if (!d) { d = document.createElement('div'); d.id = 'lbl'; d.style.cssText = 'position:fixed;left:4px;top:2px;color:#fff;font:600 12px sans-serif;text-shadow:0 0 3px #000,0 0 3px #000;z-index:99'; document.body.append(d); } d.textContent = t; };
  window.lbl = label;
  if (e.ch) { await T.scene(e.ch, e.s || 0, { ...e, mute: true, skip: e.at ?? e.skip }); return; }
  const { SEAT } = await import('/games/big-lebowski/js/core/moves.js');
  const G = await import('/games/big-lebowski/js/gfx/materials.js');
  const { loadLayout } = await import('/games/big-lebowski/js/core/load.js');
  const set = e.set || 'lot', L = await loadLayout(set), st = L.a.start;
  const pose = e.pose || 'idle', other = e.with || (e.who === 'dude' ? 'walter' : 'dude');
  const role = e.hear ? other : e.who;
  const lines = e.say ? `#a\n${role} [${e.say.includes(':') ? e.say.replace(':', ']:') : e.say + ']: Well, that is the whole story, and I think we ought to settle it tonight.'}` : '';
  const bx = e.x ?? st[0], bz = e.z ?? 2;
  await T.scene({ lines, scenes: [{ set, look: e.look || 'day', inside: e.inside, me: null, need: e.hold ? [e.hold] : [],
    cast: { [e.who]: [[bx, bz, 0], pose, { hold: e.hold, mood: e.mood, look: e.look2 ?? (e.say || e.with ? other : undefined) }], ...(e.say || e.with ? { [other]: [[bx + 1.5, bz + 1.6, -2.4], 'idle', { look: e.who }] } : {}) },
    *run(g) {
      const a = g.a(e.who); Object.assign(a.v, e.v || {});
      yield 1.0;
      if (e.act) a.act(e.act, e.sec);
      if (e.say) yield g.talk('a');
      for (;;) yield 10;
    } }] }, 0, { warm: 0.9 });
  const g = T.game, a = g.a(e.who);
  if (T.stage.figs[other] && (e.say || e.with)) T.stage.figs[other].f.root.layers.set(5), T.stage.figs[other].f.root.traverse(m => m.layers.set(5));
  const sun = G.G.uSunDir.value, face = T.view.indoor ? 0 : Math.atan2(sun.x, sun.z) + 0.6;
  a.b.ry = face;
  const o = g.cast[other]; if (o) { const s = e.side ?? 0.7; o.b.x = a.x + Math.sin(face + s) * 2; o.b.z = a.z + Math.cos(face + s) * 2; }
  const mat = new THREE.MeshStandardMaterial({ color: 0xb0a090, roughness: 0.8, emissive: 0x302820 });
  const box = (bw, bh, bd, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat); m.position.set(a.x + x * Math.cos(face) + z * Math.sin(face), a.y + y, a.z - x * Math.sin(face) + z * Math.cos(face)); m.rotation.y = face; m.receiveShadow = true; T.stage.add(m); };
  const sh = e.v?.seat ?? SEAT[pose] ?? (/^sit(?!Ground)|^slump|^drive/.test(pose) ? 0.45 : 0);
  if (sh && !e.bare) box(0.5, sh, 0.46, 0, sh / 2, -0.04);
  if (e.table) box(0.9, 0.04, 0.6, 0, e.table - 0.02, 0.58);
  const low = /lie|Ground|kneel|recline/.test(pose), y = e.y ?? (low ? 0.45 : sh ? sh + 0.3 : 0.95), d = e.dist || (sh || low ? 3.3 : 4.0), c = face + (e.yaw ?? 0.45);
  T.camera({ pos: [a.x + Math.sin(c) * d, a.y + y + 0.25, a.z + Math.cos(c) * d], at: [a.x, a.y + y, a.z], fov: 32, dof: 0 });
  T.skip(0.1 + (e.from ?? (e.say ? 0.5 : e.act ? 0.1 : 0.5)));
}

const rows = [];
for (const [r, e] of list.entries()) {
  const n = e.n || N, gap = e.gap ?? (e.act ? (e.sec || 1.4) / n : e.say || e.ch ? 0.45 : 1.2);
  try { await page.evaluate(stage, e); } catch (err) { console.error(e.name, err.message); errors.push(e.name); continue; }
  const files = [];
  for (let i = 0; i < n; i++) {
    await page.evaluate(([t, gap, i]) => { const T = window.__TRAILER__; if (i) T.skip(gap); window.lbl(i ? `${(i * gap).toFixed(1)}s` : t); T.step(0); }, [e.name, gap, i]);
    if (info) console.log(await page.evaluate(who => { const F = window.__TRAILER__.stage.figs, f = (F[who] || Object.values(F)[0])?.f, a = f?.an?.act; if (!a) return ''; return JSON.stringify({ n: f.name, s: f.perf.state, t: +f.perf.t.toFixed(2), e: f.perf.line?.energy, R: a.R?.name, amp: +a.amp.toFixed(2), v: a.voice.c?.name, vt: +a.voice.t.toFixed(2), w: +a.w.toFixed(2), bed: a.bed.c?.name, x: a.acc.c?.name, arm: a.arm.map(v => +v.toFixed(2)), seat: f.an.seat?.style, env: f.an.seat?.env }); }, e.who));
    const f = path.join(dir, `${e.name}-${String(i).padStart(2, '0')}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 88 }); files.push(f);
  }
  rows.push(files); console.log(e.name);
}
await close();
const py = ['/tmp/bl/env/bin/python', 'python3'].find(p => !p.includes('/') || fs.existsSync(p));
execFileSync(py, ['-c', `
import sys, json
from PIL import Image
rows = json.loads(sys.argv[2]); ims = [[Image.open(f) for f in r] for r in rows]
w, h = ims[0][0].size; o = Image.new('RGB', (w * max(map(len, ims)), h * len(ims)))
for j, r in enumerate(ims):
    for i, im in enumerate(r): o.paste(im, (i * w, j * h))
o.save(sys.argv[1], quality=86)`, out, JSON.stringify(rows)]);
if (!keep) fs.rmSync(dir, { recursive: true });
console.log(out);
process.exit(errors.length ? 1 : 0);
