// Captures the creature shots through a running probe (see probe.mjs), waiting for their assets.
//   node tests/stormlight/studio/beasts.mjs OUTDIR [prefix,...] [-r] [--seq name]
// --seq adds a strip of frames: walking, winding up, striking and falling. OLD=1 shows the light stand-in models.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const args = process.argv.slice(2), PORT = +(process.env.PORT || 9912);
const flag = f => { const i = args.indexOf(f); return i >= 0 && args.splice(i, 1).length; };
const si = args.indexOf('--seq'), seq = si >= 0 ? args.splice(si, 2)[1] : null, reload = flag('-r');
const [out, only] = args; mkdirSync(out, { recursive: true });
const call = async (code, shot, r) => {
  const t = await (await fetch(`http://127.0.0.1:${PORT}`, { method: 'POST', body: JSON.stringify({ code, shot: shot && resolve(shot), reload: r }) })).text();
  if (t.startsWith('ERROR')) throw new Error(t); return t.trim();
};
await call(`
const B = window.B = {};
${process.env.OLD ? "(await import(new URL('js/beasts.js', location.href).href)).BEASTS.length = 0;" : ''}
B.ready = async () => { await M.creaturesReady?.(); };
B.shot = async s => {
  const [, a, b, how] = s;
  if (how !== 'model') { const r = await S.shot(a, b, how, 0); await B.ready(); T.skip(s[4]); await B.ready(); return { ...r, ...S.draw() }; }
  await S.model(a, b); const c = S.held()[0]; await c.ready; c.t = b.t ?? 1; c.reset?.();
  if (b.hover) { const cam = c.root.rotation.y - b.yaw; c.root.position.y = b.hover; S.cam([Math.sin(cam) * b.d, b.hover + b.d * (b.up ?? 0.25), Math.cos(cam) * b.d], [0, b.hover, 0], 40, { dof: 0 }); }
  for (let i = 0; i < 40; i++) c.update(0.05, b.speed || 0, b.windup || 0, !!b.dead);
  return S.draw();
};
B.seq = async (name, o) => {
  await S.model(name, o); const c = B.c = S.held()[0]; await c.ready; c.t = 1; c.reset?.(); c.root.position.y = o.hover || 0; B.k = 0; B.o = o; B.home = c.root.position.clone();
};
// Each frame continues the same performance: walk, stop, wind up, strike, fall.
B.frame = async (i, n) => {
  const c = B.c, sp = B.o.speed, yaw = c.root.rotation.y, span = 6.4, to = (i / (n - 1)) * span;
  while (B.k < to) {
    const dt = 1 / 30, k = B.k, v = k < 2.4 ? sp : 0;
    c.root.position.x += Math.sin(yaw) * v * dt; c.root.position.z += Math.cos(yaw) * v * dt;
    c.update(dt, v, k > 2.6 && k < 3.8 ? 1 : 0, k > 5.0); B.k += dt;
  }
  const p = c.root.position, cam = yaw - B.o.yaw, d = B.o.d, y = c.height * 0.5 + (B.o.hover || 0);
  S.cam([p.x + Math.sin(cam) * d, y + d * 0.1, p.z + Math.cos(cam) * d], [p.x, y, p.z], 40, { dof: 0 });
  return S.draw();
};`, null, reload ? 1 : 0);
const list = JSON.parse(readFileSync(new URL('./beasts.json', import.meta.url)));
const stats = {};
if (seq) {
  const o = { ...list.find(s => s[0] === seq + '-w0')[2], yaw: 1.1 }, n = 16;
  await call(`await B.seq(${JSON.stringify(seq)}, ${JSON.stringify(o)})`);
  for (let i = 0; i < n; i++) { const k = `${seq}-seq${String(i).padStart(2, '0')}`; stats[k] = JSON.parse((await call(`return B.frame(${i}, ${n})`, `${out}/${k}.jpg`)).split('\n')[0]); }
} else for (const s of list) {
  if (only && !only.split(',').some(o => o && (o.endsWith('$') ? s[0] === o.slice(0, -1) : s[0].startsWith(o)))) continue;
  const r = await call(`return B.shot(${JSON.stringify(s)})`, `${out}/${s[0]}.jpg`); console.log(s[0], r); stats[s[0]] = JSON.parse(r.split('\n')[0]);
}
writeFileSync(`${out}/stats.json`, JSON.stringify(stats, null, 1));
