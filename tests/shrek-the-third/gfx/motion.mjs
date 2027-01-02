// Reviews temporal antialiasing in motion. Plays short scripted moves and saves the live frame (as a player
// would see it, without settling) beside a settled reference of the same moment, and prints the difference.
//   node tests/shrek-the-third/gfx/motion.mjs [names] [--q high] [--size 960x540] [--out /tmp/motion] [--args gfx=noblur] [--strip 4] [--frames 40]
import { mkdirSync, writeFileSync } from 'node:fs';
import { args, serve, browser, page } from '../tools/lib.mjs';

// Each scene: set, camera [x,y,z,lx,ly,lz], move of the camera per second, and what happens.
const SCENES = {
  pan: { set: 'q-academy', cam: [10, 3, -10, -24, 2, 10], turn: 0.25 },
  slow: { set: 'rodeo', cam: [3, 2.5, -35, -2, 5, 20], turn: 0.03 },
  dolly: { set: 'q-gardens', cam: [4, 5, 60, 0, 8, 10], push: 4 },
  run: { set: 'rodeo', cam: [0, 1.8, -40, 0, 1.2, -30], actor: [[-5, 0, -33], [6, 0, -33]], who: 'fiona' },
  chase: { set: 'c-courtyard', cam: [-20, 2.2, 18, -27, 1.5, 25], actor: [[-22, 0, 20], [-30, 0, 28]], who: 'shrek', follow: true },
  fx: { set: 'rodeo', cam: [0, 2, -40, 0, 1.5, -30], fx: [['fireworks', [0, 4, -28], 0.1], ['sparks', [-1.5, 1.5, -33], 0.6], ['magic_bolt', [-3, 1.5, -33], 0.6, [3, 1.8, -33]], ['clang', [1.5, 1.5, -34], 0.75]] },
  fight: { set: 'rodeo', cam: [0, 1.6, -38, 0, 1.2, -33], actor: [[0, 0, -34]], who: 'shrek', clip: 'spin_attack' },
  ghost: { set: 'rodeo', cam: [0, 1.4, -37, 0, 1.1, -34], actor: [[-1, 0, -34], [2, 0, -34]], who: 'fiona', effect: 'ghost', walk: true },
  fur: { set: 'rodeo', cam: [0, 1.3, -37, 0, 1.0, -34], actor: [[-1, 0, -34], [2, 0, -34]], who: 'donkey', walk: true },
};

const a = args(), out = a.out || '/tmp/motion'; mkdirSync(out, { recursive: true });
const srv = await serve(), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'high'}&gfx=nowarm${a.args ? ',' + a.args : ''}`, { size: a.size || '960x540' });
await p.waitForFunction(() => window.capture?.ready);
let code = 0;
for (const name of a._[0] ? a._[0].split(',') : Object.keys(SCENES)) {
  const r = await p.evaluate(async ([S, strip, frames]) => {
    const C = window.capture, R = C.V.R, src = R.renderer.domElement;
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d', { willReadFrequently: true });
    const take = () => { x.drawImage(src, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
    const url = () => c.toDataURL('image/png');
    await C.stage({ set: S.set, cast: S.who ? [S.who] : [], run: g => { if (S.actor) g.spawn('a', S.who, [...S.actor[0], 0], { seed: 3 }); } });
    const g = C.g, A = g.actor('a'), [px, py, pz, lx, ly, lz] = S.cam; let t = 0;
    g.cam.drive(cam => {
      const dx = lx - px, dz = lz - pz, an = (S.turn || 0) * t, l = Math.hypot(dx, dz), k = ((S.push || 0) * t) / l;
      let o = [px + dx * k, py, pz + dz * k], L = [o[0] + dx * Math.cos(an) - dz * Math.sin(an), ly, o[2] + dx * Math.sin(an) + dz * Math.cos(an)];
      if (S.follow && A) { L = [A.pos[0], A.pos[1] + 1.3, A.pos[2]]; o = [L[0] + 3, L[1] + 0.8, L[2] - 4]; }
      cam.pos = o; cam.look = L; cam.fov = 50;
    });
    C.direct((g, dt) => { t += dt; });
    if (S.effect) A.effect(S.effect, 1);
    await C.step(1 / 60); await R.ready();
    if (S.actor?.[1]) A.go(S.actor[1], { run: !S.walk, direct: true });
    const N = frames, shots = [], fired = new Set(); let prev = null, flick = 0, nf = 0;
    const diff = (m, n) => { let d = 0; for (let i = 0; i < m.length; i += 4) d += Math.abs(m[i] - n[i]) + Math.abs(m[i + 1] - n[i + 1]) + Math.abs(m[i + 2] - n[i + 2]); return d / (m.length / 4) / 3; };
    for (let i = 0; i < N; i++) {
      for (const [k, f] of (S.fx || []).entries()) if (!fired.has(k) && i / N >= f[2] / 0.83) { fired.add(k); g.fx(f[0], { pos: f[1], to: f[3] }); }
      if (S.clip && i === N - 20) A.anim(S.clip);
      await C.step(1 / 60);
      if (i >= N - 8) { const im = take(); if (prev) { flick += diff(im, prev); nf++; } prev = im; if (i >= N - strip) shots.push(url()); }
    }
    const st = R.stats();
    let err = null, ref = null;
    if (R.taa) { await C.grab(c); const im = x.getImageData(0, 0, c.width, c.height).data; err = diff(prev, im); ref = url(); }
    return { shots, ref, err, flick: flick / nf, st, faults: C.V.faults };
  }, [SCENES[name], +(a.strip || 1), +(a.frames || 40)]);
  const save = (f, u) => writeFileSync(`${out}/${f}.png`, Buffer.from(u.split(',')[1], 'base64'));
  r.shots.forEach((u, i) => save(i === r.shots.length - 1 ? name : `${name}.${i}`, u));
  if (r.ref) save(name + '-ref', r.ref);
  console.log(name.padEnd(8), `err ${r.err?.toFixed(2) ?? '-'}  frame-to-frame ${r.flick.toFixed(2)}  moving ${r.st.moving ?? '-'}  inner ${r.st.inner || r.st.size}`);
  if (r.faults.length) { console.log(r.faults); code = 1; }
}
if (p.errors.length) code = 1;
await b.close(); srv.close(); process.exit(code);
