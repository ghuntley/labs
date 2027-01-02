// Fixed comparison shots of the places players see most, faces in conversation and action.
//   CHROME=... OUT=/tmp/shots Q=high ONLY=regex node tests/cryptonomicon/shots.mjs
// LIST=file.mjs shoots the `SHOTS` exported there instead. A fifth entry is a camera for T.camera,
// or the source of a function (T) => camera that runs once the scene is staged.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

// [name, setup, line to stage, close-up]
export const SHOTS = [
  ['01-shanghai', { ch: 0, step: 0 }],
  ['02-wiley', { ch: 0, step: 0, talk: true }, 1],
  ['03-jungle', { ch: 48, step: 0 }],
  ['04-hotel', { ch: 4, step: 0 }],
  ['05-study', { ch: 12, step: 4, talk: true }, 2],
  ['06-palace', { ch: 36, step: 0, talk: true }, 2],
  ['07-jail', { ch: 84, step: 0, talk: true }, 1],
  ['08-house', { ch: 18, step: 1, talk: true }, 1],
  ['09-sub', { ch: 33, step: 0 }],
  ['10-amy', { ch: 10, step: 6, talk: true }, 1, 1],
  ['11-deck', { ch: 3, step: 6, talk: true }, 2],
  ['12-hut', { ch: 5, step: 4, talk: true }, 1],
  ['13-vault', { ch: 73, step: 3 }],
  ['14-tunnel', { ch: 75, step: 0, talk: true }, 1],
  ['15-bar', { ch: 3, step: 5, talk: true }, 1, 1],
  ['16-glory', { ch: 3, step: 10, talk: true }, 2, 1],
  ['17-ruins', { ch: 83, step: 6 }],
  ['18-hold', { ch: 15, step: 1 }],
  ['19-fight', { op: 115, skip: 5 }],
  ['20-drive', { op: 0, skip: 5 }],
  ['21-night', { op: 14, skip: 5 }],
  ['22-dig', { dig: true, seed: 11, skip: 4 }],
  ['23-crypt', { ch: 23, step: 3, talk: true }, 1],
  ['24-cabin', { ch: 60, step: 4, talk: true }, 1],
];

export async function stage([, setup, line, close, cam]) {
  const T = window.__TRAILER__, { G, W } = T;
  await T.setup(setup);
  if (line != null) {
    G.ex.voiced = true; if (G.ex.shot) G.ex.shot.on = null;
    T.line(line); W.cut = true; T.skip(0.8); W.cut = true; T.skip(0.25);
    const a = G.ex.speaker;
    if (close && a) {
      const e = a.eyes ? a.eyes() : { x: a.x, y: a.y + 1.62 * (a.look.h || 1), z: a.z }, y = e.y, ang = a.yaw + 0.35, d = 0.95;
      T.camera({ from: [e.x + Math.sin(ang) * d, y + 0.02, e.z + Math.cos(ang) * d], at: [e.x, y - 0.06, e.z], fov: 32, dof: 0.6, focus: d, hide: a !== G.ex.me });
    }
  } else T.skip(0.5);
  let still = false;
  if (cam) { const c = typeof cam === 'string' ? await (0, eval)(`(${cam})`)(T) : cam; if (c) T.camera(c); W.cut = true; T.skip(c?.hold ?? 0.1); still = !!c?.still; }
  for (let i = 0; i < 6; i++) T.step(1 / 60, still ? 0.02 : 1); // `still` holds a fleeting effect in place
  const info = W.R.r.info.render; let ev = 0;
  if (W.R.rtA0 && W.R.q.post) { const b = new Uint16Array(4); W.R.r.readRenderTargetPixels(W.R.rtA0, 0, 0, 1, 1, b); ev = T.X.THREE.DataUtils.fromHalfFloat(b[0]); }
  return { url: W.R.canvas.toDataURL('image/jpeg', 0.9), errs: W.R.shaderErrors, calls: W.R.calls ?? info.calls, ev, look: W.set?.look };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { chromium } = createRequire(import.meta.url)('playwright-core');
  const out = process.env.OUT || '/tmp/shots', q = process.env.Q || 'high', [w, h] = (process.env.SIZE || '960x540').split('x').map(Number);
  mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
  const p = await b.newPage({ viewport: { width: w, height: h } }); p.setDefaultTimeout(180000);
  p.on('pageerror', e => console.log('ERR', e.message, e.stack));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 1500)); });
  await p.goto((process.env.CRYPTO_URL ?? 'http://localhost:8766/games/cryptonomicon/') + `?trailer=1&q=${q}`);
  await p.waitForFunction(() => window.__TRAILER__);
  let bad = 0;
  for (const s of process.env.LIST ? (await import(pathToFileURL(resolve(process.env.LIST)).href)).SHOTS : SHOTS) {
    if (process.env.ONLY && !new RegExp(process.env.ONLY).test(s[0])) continue;
    const t = Date.now();
    try {
      const r = await p.evaluate(stage, s);
      if (r.errs) bad++;
      writeFileSync(`${out}/${s[0]}.jpg`, Buffer.from(r.url.split(',')[1], 'base64'));
      console.log(s[0], Date.now() - t, 'ms', r.errs ? `SHADER ERRORS ${r.errs}` : process.env.INFO ? `${r.look} calls=${r.calls} ev=${r.ev.toFixed(2)}` : '');
    } catch (e) { bad++; console.log('FAIL', s[0], e.message.slice(0, 600)); }
  }
  await b.close();
  if (bad) process.exitCode = 1;
}
