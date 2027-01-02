// Fixed portrait shots in the real renderer, one JPEG per shot, for comparing passes.
//   node tests/shrek-the-third/beasts/portrait.mjs shots.json outdir [--only regex] [--q high] [--size 960x540] [--old]
// Shot: { id, cast, look, yaw, pitch, key, span, dy, dx, face, w, base, clip, u, t, say, emo, at, shape, strip, gap, full, fx }
//   yaw: camera angle around the subject (rad). key: angle from the subject to the sun (rad, + toward the subject's left).
//   span: metres of height in frame. say: a line to speak, caught `at` seconds in. shape: hold one lip shape (A E I O U M F L S K R).
//   strip: number of frames, `gap` seconds apart, saved as id.N.jpg. Entries without `cast` are skipped.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { args, serve, browser, page } from '../tools/lib.mjs';

const a = args(), [src, out] = a._;
let shots = JSON.parse(readFileSync(src, 'utf8')).filter(s => s.cast);
if (a.only) shots = shots.filter(s => new RegExp(a.only).test(s.id));
mkdirSync(out, { recursive: true });
const srv = await serve(0), b = await browser();
const p = await page(b, `${srv.url}?trailer=1&q=${a.q || 'high'}`, { size: a.size || '960x540', verbose: !!a.v });
let code = 0;
try {
  await p.waitForFunction(() => window.capture?.ready);
  await p.evaluate(async ([cast, old, set]) => {
    globalThis.S3_HERO_PREVIEW = true;
    const C = window.capture; window.__lips = await import('/games/shrek-the-third/audio/lips.js');
    if (old && C.V.cast.beasts.sys?.heroes) C.V.cast.beasts.sys.heroes.on = false;
    await C.stage({ set, cast, plain: true, run(g) { for (const pr of [...g.props.values()]) pr.remove(); const M = g.setDef.marks || {}; window.__o = [...g.where(M.center ? 'center' : 'start').pos]; } });
    await C.seek(0.2);
  }, [[...new Set(shots.map(s => s.cast))], !!a.old, a.set || 'meadow']);
  const save = async f => {
    const img = await p.evaluate(async () => { const s = document.getElementById('scene'), c = document.createElement('canvas'); c.width = s.width; c.height = s.height; await window.capture.grab(c); return c.toDataURL('image/jpeg', 0.92); });
    writeFileSync(f, Buffer.from(img.split(',')[1], 'base64'));
  };
  for (const s of shots) {
    const info = await p.evaluate(async s => {
      const C = window.capture, g = C.g, V = C.V, o = window.__o, Lp = window.__lips;
      for (const x of [...g.actors.values()]) x.remove();
      const turn = 0; g.look(s.look || 'day', { wind: 0, sun: { az: (s.key ?? 0.8) * 180 / Math.PI, ...(s.el ? { el: s.el } : {}) } }); await C.step(1 / 30);
      const h = g.spawn('h', s.cast, [o[0], o[1], o[2], turn], { base: s.base, face: s.face, seed: 1, solid: false, data: { still: true, lod: 0, ...s.data } });
      if (s.face) h.emote(s.face, s.w ?? 1);
      if (s.fx) h.effect(s.fx, 1);
      h.mode = 'fixed'; h.ctrl = () => true;
      const yaw = turn + (s.yaw ?? 0.35), pit = s.pitch ?? 0.03, fov = 24, H = h.height;
      const span = s.span || (s.full ? H * 1.15 : H * 0.3), d = span / 2 / Math.tan(fov * Math.PI / 360);
      const cy = s.y ?? (s.full ? H * 0.5 : h.eye[1] - o[1] - span * 0.12), cz = s.z ?? (s.full ? 0 : H * 0.06);
      const at = [o[0] + Math.sin(turn) * cz + Math.cos(yaw) * (s.dx || 0), o[1] + cy + (s.dy || 0), o[2] + Math.cos(turn) * cz - Math.sin(yaw) * (s.dx || 0)];
      const pos = [at[0] + Math.sin(yaw) * Math.cos(pit) * d, at[1] + Math.sin(pit) * d, at[2] + Math.cos(yaw) * Math.cos(pit) * d];
      g.cam.shot({ pos, look: at, fov, aperture: 0, subject: h, kind: s.full ? 'full' : 'close' });
      if (s.gaze !== false && !s.full) { const gy = Math.max(-0.25, Math.min(0.25, yaw * 0.5)); h.look([at[0] + Math.sin(gy) * 4, at[1] + 0.1, at[2] + Math.cos(gy) * 4]); }
      await C.seek(s.t || 0.8, 0.8);
      window.__h = h;
      if (s.say || s.shape) {
        const L = { id: 'x', who: h.cast, text: s.say || 'a', emo: s.emo || 'neutral', int: s.int ?? 0.7, t: 0, dur: s.dur || 3, actorRef: h };
        if (s.shape) {
          const K = ['open', 'wide', 'round', 'press', 'tuck', 'tongue', 'teeth'], l = Lp.blankLips();
          K.forEach((k, i) => (l[k] = Lp.SHAPE[s.shape][i])); l.w[s.shape] = 1; l.t = 0.5; l.viseme = { L: 'E', S: 'I', K: 'E', R: 'U', rest: 'M' }[s.shape] || s.shape;
          L.track = { dur: 99, words: [], beats: [], at: () => l, aligned: true }; L.lips = l; L.viseme = l.viseme; L.t = 0.5; L.dur = 99;
          h.speaking = L; C.direct(() => { h.talk = l.open; }); await C.seek(0.5, 0.5);
        } else {
          h.speaking = L; C.direct((g, dt) => { L.t += dt; Lp.guessLips(L); L.viseme = L.lips.viseme; h.talk = L.lips.open; });
          await C.seek(s.at ?? 0.6, s.at ?? 0.6);
        }
      } else C.direct(null);
      if (s.clip) { const m = g.clip(s.clip); h.anim(s.clip, { hold: true }); const T = s.u !== undefined ? s.u * m.dur : m.hits[0] ?? m.dur / 2; await C.seek(T, T); }
      await C.step(1 / 30);
      const f = V.figs.get(h)?.fig, i = C.info();
      return { ...(f?.stats?.() || {}), err: i.error || (i.faults.length ? JSON.stringify(i.faults) : undefined) };
    }, s);
    await save(`${out}/${s.id}.jpg`);
    for (let k = 1; k < (s.strip || 0); k++) { await p.evaluate(async d => { await window.capture.seek(d, d); await window.capture.step(1 / 60); }, s.gap || 0.1); await save(`${out}/${s.id}.${k}.jpg`); }
    console.log(s.id, JSON.stringify(info)); if (info.err) code = 1;
  }
} catch (e) { console.error(e); code = 1; }
if (p.errors.length) code = 1;
await b.close(); srv.close(); process.exit(code);
