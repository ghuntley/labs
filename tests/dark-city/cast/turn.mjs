// node tests/dark-city/cast/turn.mjs out_prefix 'query' 'js1' 'js2' ...   (SIZE=800x800)
// Loads the viewer once and takes a still after each snippet. `cam(yaw, el, zoom, dy, i, bone)` moves the camera about a figure's head or another bone; `near(bone, span, yaw, el, i, dy)` looks closer.
import { launch, serve, open } from '../tools/browser.mjs';
const [out, query, ...steps] = process.argv.slice(2);
const [w, h] = (process.env.SIZE || '800x800').split('x').map(Number);
const s = await serve(), b = await launch();
try {
  const p = await open(b, `${s.base}/tests/dark-city/cast/dev.html?shot&${query}`, { w, h });
  p.on('console', (m) => { if (/Shader Error/.test(m.text())) p.errors.push(m.text()); });
  await Promise.race([p.waitForFunction(() => window.ready, null, { timeout: 120000 }), new Promise((_, no) => p.on('pageerror', no))]);
  await p.evaluate(() => {
    window.cam = (yaw = 0.3, el = 0.08, zoom = 1, dy = 0, i = 0, bone = 'head') => {
      window.who = i; const f = figs[i], c = f.bone(bone), d = 0.75 * zoom, C = R.camera; c.y += dy - 0.03; C.fov = 30;
      C.position.set(c.x + Math.sin(yaw) * Math.cos(el) * d, c.y + Math.sin(el) * d, c.z + Math.cos(yaw) * Math.cos(el) * d); C.lookAt(c); C.updateProjectionMatrix();
    };
    // a close view through a long lens, `span` metres tall, of the eyes, the mouth or another point
    window.near = (bone = 'eyes', span = 0.08, yaw = 0.15, el = 0.03, i = 0, dy = 0) => {
      window.who = i; const f = figs[i], c = f.bone(bone), d = 0.8, C = R.camera; c.y += dy; C.fov = (2 * Math.atan(span / 2 / d) * 180) / Math.PI;
      C.position.set(c.x + Math.sin(yaw) * Math.cos(el) * d, c.y + Math.sin(el) * d, c.z + Math.cos(yaw) * Math.cos(el) * d); C.lookAt(c); C.updateProjectionMatrix();
    };
  });
  for (const [i, code] of steps.entries()) {
    const r = await p.evaluate(`(async () => { const r = await (async () => { ${code} })(); draw(); return r; })()`);
    if (r !== undefined) console.log(JSON.stringify(r));
    await p.screenshot({ path: `${out}${i}.png` });
  }
  if (p.errors.length) process.exitCode = 1;
} finally { await b.close(); s.stop(); }
