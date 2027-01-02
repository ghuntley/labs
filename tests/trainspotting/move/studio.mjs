// Films performances on a bare stage, many in one sitting.
//   node tests/trainspotting/move/studio.mjs jobs.json outdir [--repo DIR] [--q medium] [--size 480x360] [--only regex] [--settle N]
// jobs.json: { set, look, inside, at: [x, z], ch, items: [{ id, cast: { a: [model, x, z, ry, anim, opts] }, do, at, n, gap, cam, say, each }] }
//   An item may name its own `ch`. `times` lists the moments to film instead of `n` and `gap`; `labels` names them.
//   `open` holds blinks off. `pre` seconds pass before `do` and `say`.
//   `do` and `each` are JS over (g, c, f, api, t): c holds the people, f their figures. `say` is a line of chapter `ch` (id or text).
//   cam: { a, d, h, y, fov, on, x, z } orbits the middle of the cast; { face: 'a', a, d, fov } frames a head.
// Frames land in outdir/<id>-<i>.jpg; tests/trainspotting/move/strips.py lays them out.
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
let PW; for (const p of [process.env.PLAYWRIGHT, '/tmp/pw/node_modules/playwright-core/index.mjs', 'playwright-core'].filter(Boolean)) { try { PW = await import(p); break; } catch { /* next */ } }
const chromium = PW.chromium || PW.default.chromium;
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const [file, out] = args, [w, h] = opt('size', '480x360').split('x').map(Number);
const J = JSON.parse(fs.readFileSync(file, 'utf8'));
let items = J.items; if (opt('only')) items = items.filter(i => new RegExp(opt('only')).test(i.id));
fs.mkdirSync(out, { recursive: true });
const { serve } = await import(pathToFileURL(path.resolve(opt('repo', '.'), 'tests/trainspotting/serve.mjs')).href);
const exe = [process.env.CHROME, '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
const srv = await serve(0);
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await b.newPage({ viewport: { width: w, height: h } }); page.setDefaultTimeout(600000);
const errs = new Set(); const err = m => { if (!errs.has(m)) { errs.add(m); console.log('ERR', m.slice(0, 1500)); } };
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall|GL Driver|swiftshader|Automatic fallback|status of 404/i.test(m.text())) err(m.text()); });
page.on('pageerror', e => err(e.stack || e.message));
await page.goto(`http://localhost:${srv.address().port}/games/trainspotting/?trailer=1&q=${opt('q', 'medium')}&size=${w}x${h}`);
await page.waitForFunction(() => window.trailer?.ready);
await page.evaluate(async J => {
  const T = window.trailer, A = T.api, { chapter, scene } = await import('./js/core/script.js'), { parseLine } = await import('./js/core/lines.js');
  const [X, Z] = J.at || [0, 0];
  const models = [...new Set(J.items.flatMap(i => Object.values(i.cast).map(c => c[0])))];
  const need = [...new Set(J.items.flatMap(i => [...Object.values(i.cast).map(c => c[5]?.hold), ...(i.need || [])]).filter(Boolean))];
  const lines = {};
  for (const id of new Set([J.ch, ...J.items.map(i => i.ch)].filter(Boolean))) lines[id] = (await A.CHAPTERS.find(c => c.id === id).load()).default.lines;
  let g = null, now = null;
  const enter = async id => {
    if (g && id === now) return;
    now = id;
    const ch = chapter({ id, lines: {}, scenes: [scene({ id: 'studio', set: J.set || 'leith', look: J.look || 'overcast', inside: J.inside, ins: J.ins, me: ['man', [X, Z - 30, 0]], extra: models, need, *run() { yield () => false; } })] });
    ch.lines = lines[id] || {};
    const src = A.CHAPTERS.find(c => c.id === id), load = async () => ({ default: ch });
    if (src) src.load = load; else A.CHAPTERS.push({ id, load });
    g = await T.load(ch.id, 0, { skip: 0, hud: false, seed: 7 });
    g.auto = false; g.me.hide(); A.stage.noBars = true; A.stage.opts.shake = 0;
    T.script = () => ({});
  };
  const V = A.view.cam.position.constructor;
  const run = s => { T.dry = true; const n = Math.max(1, Math.round(s * 30)); for (let i = 0; i < n && s > 1e-6; i++) T.frame(s / n); T.dry = false; };
  const S = window.STUDIO = {
    async set(it) {
      await enter(it.ch || J.ch || 'studio');
      g.endTalk(); g.hush(); for (const id in g.cast) if (g.cast[id] !== g.me) g.drop(id); for (const id in g.props) g.props[id].remove();
      g.draws.length = 0; T.each = null; run(1 / 30);
      const c = {}, f = {};
      for (const id in it.cast) { const [m, x = 0, z = 0, ry = 0, anim = 'idle', o = {}] = it.cast[id]; c[id] = g.add(id, m, [X + x, Z + z, ry], { anim, ...o }); c[id].who = o.voice || c[id].who; }
      run(1 / 30);
      for (const id in c) {
        f[id] = A.stage.figs[id]?.f;
        if (it.open && f[id]) { const q = f[id]; q.blinkT = 99; q.blink = -1; if (q.perf) { q.perf.blinkT = 99; q.perf.blink = -1; q.perf.sinceBlink = -99; } }
      }
      if (it.pre) run(it.pre);
      const fn = s => new Function('g', 'c', 'f', 'api', 't', 'X', 'Z', s);
      S.each = it.each ? fn(it.each) : null; S.c = c; S.f = f; S.t = 0;
      T.each = S.each ? (g, dt) => { S.t += dt; S.each(g, c, f, A, S.t, X, Z); } : null;
      if (it.do) fn(it.do)(g, c, f, A, 0, X, Z);
      if (it.say) {
        let l;
        if (/^[a-z0-9]+(![a-z]+)?: /.test(it.say)) { l = parseLine(it.say); l.id = 'x.0'; }
        else l = Object.values(g.ch.lines).flat().find(l => l.id === it.say || l.text.includes(it.say));
        await T.say(l, { talk: true });
      }
      const k = it.cam || {}; let seen = null;
      const P = Object.values(c), mx = P.reduce((s, p) => s + p.x, 0) / P.length + (k.x || 0), mz = P.reduce((s, p) => s + p.z, 0) / P.length + (k.z || 0);
      T.camera(() => {
        if (k.face) {
          const p = c[k.face], q = f[k.face], d = k.d ?? 0.8;
          let hd = A.stage.headOf(p), base = k.abs ? 0 : p.ry;
          if (q?.eye) { // from where the face points, steadied
            const r = q.bones.find(b => b.name === 'head').getWorldQuaternion(q.root.quaternion.clone());
            hd = q.bonePos('head').add(new V(0, q.eye[1] - 0.03, q.eye[2] - 0.04).applyQuaternion(r));
            const fw = new V(0, 0, 1).applyQuaternion(r); if (!k.abs) base = Math.atan2(fw.x, fw.z);
            if (seen && !k.track) { base = seen.base; hd.lerp(seen.hd, 0.5); }
            seen = { base, hd: hd.clone() };
          }
          const a = base + (k.a ?? 0.3);
          return { pos: new V(hd.x + Math.sin(a) * d, hd.y + (k.h ?? 0.02), hd.z + Math.cos(a) * d), at: new V(hd.x, hd.y + (k.y ?? 0), hd.z), fov: k.fov || 26 };
        }
        const o = k.on ? c[k.on] : { x: mx, z: mz, y: 0 }, a = k.a ?? 0.6, d = k.d ?? 3.6;
        return { pos: new V(o.x + Math.sin(a) * d, k.h ?? 1.4, o.z + Math.cos(a) * d), at: new V(o.x, k.y ?? 1.0, o.z), fov: k.fov || 38 };
      });
      S.clock = it.times ? it.times[0] : it.at ?? 1; run(S.clock);
      seen = null; A.stage.snap = true; A.stage.cine = T.cam; A.stage.update(0);
    },
    shot([gap, n]) {
      if (gap) run(gap);
      const Vw = A.view, k = n || Vw.settle || 1; Vw.grade.dof = 0;
      for (let i = 0; i < k; i++) { if (Vw.settle) Vw.still?.(i, k); A.draw(1 / 60); }
      return Object.values(S.f).map(f => f?.perf?.line ? f.perf.m.phone : '').filter(Boolean).join(' ');
    },
  };
}, { ...J, items });
const notes = {};
for (const it of items) {
  const t0 = Date.now();
  try {
    await page.evaluate(it => STUDIO.set(it), it);
    for (let i = 0; i < (it.times?.length || it.n || 1); i++) {
      const gap = !i ? 0 : it.times ? it.times[i] - it.times[i - 1] : it.gap ?? 0.2;
      notes[`${it.id}-${i}`] = await page.evaluate(g => STUDIO.shot(g), [gap, +opt('settle', 0)]);
      if (it.labels) notes[`${it.id}-${i}`] = it.labels[i];
      await page.screenshot({ path: `${out}/${it.id}-${i}.jpg`, type: 'jpeg', quality: 85 });
    }
    console.log(it.id, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  } catch (e) { console.log('ERR', it.id, e.message); }
}
fs.writeFileSync(`${out}/notes.json`, JSON.stringify(notes));
await b.close(); srv.close();
