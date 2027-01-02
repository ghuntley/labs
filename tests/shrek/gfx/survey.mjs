// Captures benchmark shots with the light data behind them, for fitting exposure and grade (fit.py).
// node tests/shrek/gfx/survey.mjs shots.json outdir [--size 384x216] [--only regex] [--part 1/2] [--args gfx=nofit] [--hdr]
// shots.json: [{ id, ch, scene, on, at, ref }] as the comparison bench uses. Writes <id>.jpg, <id>.json and with --hdr <id>.f16.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

const [list, out, ...av] = process.argv.slice(2), A = {};
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
let shots = JSON.parse(readFileSync(list, 'utf8')).filter(s => s.ch && (!A.only || new RegExp(A.only).test(s.id)));
if (A.part) { const [k, n] = A.part.split('/').map(Number); shots = shots.filter((_, i) => i % n === k - 1); }
const [width, height] = (A.size || '384x216').split('x').map(Number);
mkdirSync(out, { recursive: true });
const srv = await serve(0), browser = await launch();
let page, used = 0;
const open = async () => {
  await page?.close(); used = 0; page = await browser.newPage({ viewport: { width, height } });
  page.on('console', m => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 1500)); });
  page.on('pageerror', e => console.log('[pageerror]', e.stack || e));
  await page.goto(`http://127.0.0.1:${srv.address().port}/games/shrek/?trailer=1&q=high&${A.args || 'gfx=notaa'}`);
  await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });
};
await open();
for (const s of shots) {
  if (existsSync(`${out}/${s.id}.json`)) continue;
  if (used++ > 20) await open();
  try {
    const r = await page.evaluate(async ([s, hdr]) => {
      const T = window.__TRAILER__, V = T.V, R = V.R;
      const { loadChapter } = await import('/games/shrek/engine/registry.js');
      const ch = await loadChapter(s.ch), i = ch.scenes.findIndex(c => c.id === s.scene);
      await T.load(s.ch, i, { watch: true, plain: true, seed: 7, hud: false });
      const g = T.app.g;
      if (s.on && await T.reach(s.on, 300) < 0) throw new Error('never reached ' + s.on);
      const at = s.at ?? .8; if (at > 0) await T.skip(at, Math.min(at, .5));
      let dump = null;
      if (hdr) R.post.probe = P => {
        const rd = t => { const b = new Uint16Array(t.width * t.height * 4); R.renderer.readRenderTargetPixels(t, 0, 0, t.width, t.height, b); return b; };
        const fl = b => Array.from(b, v => R.THREE.DataUtils.fromHalfFloat(v));
        const u = P.uniforms, m = P.pass(`varying vec2 vUv; uniform sampler2D a, b, c; uniform vec4 k; void main(){ vec3 x = texture2D(a, vUv).rgb + texture2D(b, vUv).rgb * k.x + texture2D(c, vUv).rgb * k.y; gl_FragColor = vec4(x, 1.); }`, { a: u.tColor, b: u.tBloom, c: u.tRays, k: { value: new R.THREE.Vector4(u.uG.value.w, u.uP4.value.y, 0, 0) } });
        const t = P.rt(128, 72); P.draw(m, t); const px = rd(t); t.dispose(); m.dispose();
        let bin = ''; const by = new Uint8Array(px.buffer); for (let j = 0; j < by.length; j += 4096) bin += String.fromCharCode(...by.subarray(j, j + 4096));
        dump = { burst: P.burst, px: btoa(bin), exp: fl(rd(P.exp)), meter: fl(rd(P.meter)), g: u.uG.value.toArray(), gain: u.uGain.value.toArray(), lift: u.uLift.value.toArray(), vig: u.uP2.value.z };
        R.post.probe = null;
      };
      V.cuts = -1; await T.step(1 / 60, 1);
      const L = R.look, S = R.shotRig.active, heads = S ? S.at.distanceTo(R.camera.position) * 2 / R.camera.projectionMatrix.elements[5] / S.hs : 0;
      return { img: R.canvas.toDataURL('image/jpeg', .92), dump, meta: { id: s.id, ref: s.ref, film: ch.scenes[i].film, light: R.lightId, set: g.setId, variant: g.variant, cine: !!g.cine, bars: g.post.bars > .5, heads, [--args gfx=nofit]exposure: L.exposure, key: L.key, ev: [L.evLo, L.evHi], look: Object.fromEntries(Object.entries(L).filter(([k]) => k.startsWith('fit'))) } };
    }, [s, !!A.hdr]);
    writeFileSync(`${out}/${s.id}.jpg`, Buffer.from(r.img.split(',')[1], 'base64'));
    if (r.dump) { writeFileSync(`${out}/${s.id}.f16`, Buffer.from(r.dump.px, 'base64')); delete r.dump.px; Object.assign(r.meta, r.dump); }
    writeFileSync(`${out}/${s.id}.json`, JSON.stringify(r.meta));
    console.log(s.id, r.meta.light);
  } catch (e) { console.log('FAIL', s.id, String(e.message).slice(0, 300)); await open(); }
}
await browser.close(); srv.close();
