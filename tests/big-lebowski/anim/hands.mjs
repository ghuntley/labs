// Close-ups of finger poses, for judging hands.
//   node tests/big-lebowski/anim/hands.mjs OUT.jpg [relaxed,fist,point,...] [--who walter] [--views palm,back,side] [--root DIR] [--q high]
// A pose is a key of HAND_POSES or seven numbers joined by ':'. Each row is one pose seen from each side.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
const who = opt('who', 'walter'), views = opt('views', 'palm,thumb,back,quarter').split(','), root = path.resolve(opt('root', path.join(here, '../../..'))), q = opt('q', 'high'), size = +opt('size', 280);
const [out, list = 'relaxed,open,fist,point,loose,grip'] = args;
const { open } = await import(pathToFileURL(path.join(root, 'tests/big-lebowski/tools/shot.mjs')).href);
const { page, close } = await open({ w: size, h: size, q });
await page.evaluate(async who => {
  const T = window.__TRAILER__, THREE = T.THREE, M = p => import('/games/big-lebowski/js/' + p);
  await T.preview({ set: 'lot', look: 'day', cast: {} });
  const C = await M('cast/index.js'), G = await M('gfx/materials.js'), H = await M('cast/anim/hands.js');
  const f = C.make(await C.load(who), who); T.stage.add(f.root);
  const base = T.game.pos('start'), sun = G.G.uSunDir.value, face = Math.atan2(sun.x, sun.z) + 0.4;
  f.root.position.set(base.x, base.y, base.z); f.root.rotation.y = face; f.params = { still: true };
  f.play('idle', 0);
  const lbl = document.createElement('div'); lbl.style.cssText = 'position:fixed;left:4px;top:2px;color:#fff;font:600 12px sans-serif;text-shadow:0 0 3px #000,0 0 3px #000;z-index:99'; document.body.append(lbl);
  // directions in the frame of the left hand: x along the fingers, y out of the back, z toward the thumb
  const V = { palm: [0.1, -1, 0.1], back: [0.1, 1, 0.1], thumb: [0.1, -0.15, 1], pinky: [0.1, -0.15, -1], quarter: [0.5, -0.7, 0.6], top: [0.6, 0.7, 0.5] };
  window.show = (name, view) => {
    const c = name.includes(':') ? name.split(':').map(Number) : H.HAND_POSES[name];
    f.update(0.02);
    const P = f.an.P; P.pose = f.an.pose; P.dirty = true;
    // hold the hand out with the side looked at turned to the light
    const v = V[view] || V.palm, to = [0.25, 1.25, 0.45];
    const up = new THREE.Vector3(0, 1, 0), look = new THREE.Vector3(0.3, 0.25, 1).normalize();
    // build the hand frame so that `v` faces the camera and the fingers run up the picture
    const n = new THREE.Vector3(...v).normalize(), x = new THREE.Vector3(1, 0, 0), a = x.clone().addScaledVector(n, -x.dot(n)).normalize(), b = n.clone().cross(a);
    const A = up.clone().addScaledVector(look, -up.dot(look)).normalize(), Bq = look.clone().cross(A);
    const L = new THREE.Matrix4().makeBasis(n, a, b).invert(), W = new THREE.Matrix4().makeBasis(look, A, Bq).multiply(L);
    const F = new THREE.Vector3(1, 0, 0).applyMatrix4(W), N = new THREE.Vector3(0, -1, 0).applyMatrix4(W);
    P.hand(0, to, { f: F.toArray(), p: N.toArray(), e: [0.5, -1, -0.3], g: c, wrist: true });
    for (let i = 6; i < 10; i++) f.list[i].quaternion.fromArray(P.pose.q, i * 4);
    const o = new Float32Array(60); H.fingerPose(o, c, 0, 0, 1); f.fingers[0].forEach((bn, i) => bn.quaternion.fromArray(o, i * 4));
    f.fig.update(0.02, f.ctx); f.root.updateMatrixWorld(true);
    const at = f.root.localToWorld(new THREE.Vector3(...to).addScaledVector(F, 0.1)), pos = at.clone().add(look.clone().transformDirection(f.root.matrixWorld).multiplyScalar(0.9));
    T.camera({ pos: pos.toArray(), at: at.toArray(), fov: 17, dof: 0 });
    lbl.textContent = `${name} ${view}`; T.step(0); T.step(0);
  };
}, who);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hands-')), rows = [];
for (const n of list.split(',')) {
  const r = [];
  for (const v of views) { await page.evaluate(([n, v]) => window.show(n, v), [n, v]); const f = path.join(dir, `${rows.length}-${v}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 90 }); r.push(f); }
  rows.push(r);
}
await close();
const py = ['/tmp/bl/env/bin/python', 'python3'].find(p => !p.includes('/') || fs.existsSync(p));
execFileSync(py, ['-c', `
import sys, json
from PIL import Image
rows = json.loads(sys.argv[2]); ims = [[Image.open(f) for f in r] for r in rows]
w, h = ims[0][0].size; o = Image.new('RGB', (w * len(ims[0]), h * len(ims)))
for j, r in enumerate(ims):
    for i, im in enumerate(r): o.paste(im, (i * w, j * h))
o.save(sys.argv[1], quality=88)`, out, JSON.stringify(rows)]);
fs.rmSync(dir, { recursive: true });
console.log(out);
