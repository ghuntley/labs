// Stages single effects, markers, telegraphs and crowds for comparison.
//   node tests/stormlight/studio/fx-shots.mjs OUTDIR [name,name,...]     (Q, W, LIST optional)
// Entries in fx.json: [name, kind, opts]. Kinds are the keys of STAGE_FX below.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { serve, STAGE } from './serve.mjs';

/** Runs in the page. */
export function install() {
  const { S, T, V, G, M } = window, fx = V.fx;
  const bare = async (env = 'plains', mood = 'day', site = {}, keep = false) => {
    await T.scene(env, mood, 1, site, keep ? undefined : L => { L.solids = []; L.decor = []; });
    await fx.ready?.();
  };
  const cam = (d = 10, h = 3.2, ly = 1.2, a = 0.6, fov = 50, x = 0, z = 0, y = 0) => S.cam([x + Math.sin(a) * d, y + h, z + Math.cos(a) * d], [x, y + ly, z], fov, { dof: 0 });
  const hero = (x = 0, z = 0, yaw = 0.6, anim = 'guard') => T.extra('Kaladin', x, z, { yaw, anim, fight: true });
  const run = (t, each) => { for (let s = 0; s < t - 1e-6; s += 1 / 30) { each?.(s); T.skip(1 / 30); } };
  // A real mission held still, so markers and telegraphs go through the view's own code.
  const held = async (o = {}) => {
    await T.chapter(o.id || 'wor-002', o.beat ?? 0, { seed: 3, mood: o.mood, auto: false, layout: o.keep ? undefined : L => { L.solids = []; L.decor = []; } });
    await fx.ready?.();
    const m = T.m; T.until(() => m.phase === 'play', 20);
    m.step = () => {}; m.g.marks = []; m.g.items = null; m.g.landmark = null; m.g.prop = null; m.g.safe = m.g.greeted = m.g.runner = null; m.details = []; m.w.zones.length = 0;
    const p = m.w.p; p.x = o.px ?? 3; p.z = o.pz ?? 2; p.yaw = -2; V.crowd?.forEach(b => b.dispose()); V.crowd = [];
    return m;
  };
  const K = {
    async fire(o) {
      await bare(o.env || 'warcamp', o.mood || 'night', {}, true);
      const f = V.W.fires[o.i || 0], a = Math.atan2(-f.x, -f.z) + (o.a ?? 0.3);
      cam(o.d || 5, o.h ?? 1.6, o.ly ?? 1.2, a, 50, f.x, f.z, f.y); run(o.t || 6);
    },
    async weather(o) { await bare(o.env || 'plains', o.mood, {}, true); hero(); cam(o.d || 8, o.h ?? 2.6, o.ly ?? 1.4, o.a ?? 0.6); fx.boltT = 99; run(o.t || 2); },
    async cast(o) {
      await bare(o.env || 'plains', o.mood || 'day');
      const A = M.ABILITIES[o.ab] || {}, c = o.c || A.color, r = o.r || A.r || 6, kind = o.kind || A.kind;
      cam(o.d || Math.max(8, r * 1.7), o.h ?? Math.max(3, r * 0.6), o.ly ?? 1, o.a ?? 0.6); run(0.1);
      if (kind === 'cone') { hero(-r * 0.5, 0, Math.PI / 2, 'cast'); fx.cone(-r * 0.5, 0, Math.PI / 2, r, c); }
      else if (kind === 'wall') { hero(-r * 0.5, 0, Math.PI / 2, 'cast'); fx.wall(-r * 0.5, 0, Math.PI / 2, r, c); }
      else {
        hero(0, 0, 0.6, 'cast');
        if (kind === 'aura') fx.aura({ x: 0, z: 0 }, c); else if (kind === 'oath') fx.oath({ x: 0, z: 0 }, c); else if (kind === 'blink') fx.blink(0, 0, c);
        else if (kind === 'beam') { T.extra('x', 6, 0, { foe: 'soldier', yaw: -1.57 }); fx.beam({ x: -3, y: 0, z: 0 }, { x: 6, y: 0, z: 0 }, c); }
        else fx.nova(0, 0, r, c, !!o.big, kind);
      }
      run(o.t ?? 0.25);
    },
    async blast(o) { await bare(o.env || 'plains', o.mood || 'day'); hero(4, 1, -1.5); cam(o.d || 11, o.h ?? 4, o.ly ?? 2); run(0.1); fx.blast(0, 0, o.r || 2.6, o.c, o.kind); run(o.t ?? 0.2); },
    async hit(o) {
      await bare('plains', o.mood || 'day'); hero(-1, 0, 1.57, 'slash1'); T.extra('x', 0.8, 0, { foe: 'soldier', yaw: -1.57, anim: 'guard' });
      cam(5, 1.8, 1.2, 0.3); run(0.3); fx.arc(-1, 1.1, 0, 1.57, '#7cc4ff', 2.5, 0.3); fx.sparks(0.4, 1.3, 0, '#ffd9a0', 18, 9, 0.6, 0); fx.flash(0.4, 1.3, 0, '#ffd9a0', 2.2); run(o.t ?? 0.07);
    },
    async mark(o) {
      const m = await held(o), k = o.kind || 'goal';
      if (k === 'clue') m.g.items = [{ k: 0, x: 0, z: 0, prop: 'book' }, { k: 1, x: -2.5, z: -1, prop: 'crate' }];
      else if (k === 'via') { m.g.route = [{ x: 0, z: 0 }, { x: -6, z: -10 }]; m.g.legN = 0; m.g.marks = [{ x: 0, z: 0, kind: k }]; }
      else { if (o.go) m.phase = 'go'; if (o.soft) m.g.safe = true; m.g.marks = [{ x: 0, z: 0, kind: k }]; }
      cam(o.d || 10, o.h ?? 3.4, o.ly ?? 1.6, o.a ?? 0.2); run(1.5);
    },
    async zone(o) {
      const m = await held({ ...o, px: 0, pz: 3.5 });
      const Z = [[-3.2, 0, 2.8, 0.3, o.c || '#ff5030', o.kind || 'quake'], [3, -0.5, 2.6, 0.75, o.c2 || '#b060ff', o.kind2 || 'voidlight'], [0, -5, 2.2, 0.95, '#ff3040', 'lightning']];
      for (const [x, z, r, t, color, kind] of Z) m.w.zones.push({ x, z, r, t, warn: 1, team: 1, color, kind });
      cam(o.d || 12, o.h ?? 5.5, 0.5, 0); run(0.8);
    },
    async crowd(o) {
      await T.chapter(o.id, o.beat ?? 0, { seed: 3, auto: false }); await fx.ready?.();
      const m = T.m; T.until(() => m.phase === 'play', 20); run(o.t || 4);
      if (o.d) cam(o.d, o.h ?? 5, 1, o.a ?? 0.4);
    },
    async stands(o) { await bare('warcamp', o.mood || 'day', { kind: 'arena', crowd: true }, true); cam(o.d || 20, o.h ?? 3, o.ly ?? 4, o.a ?? 2.6, o.fov || 45); run(1); },
    async game(o) { await fx.ready?.(); return S.shot(o.id, o.beat, o.how, o.t); },
  };
  S.fx = async ([, kind, o = {}]) => {
    const t0 = performance.now(), r = (await K[kind](o)) || { env: V.W.L.env, mood: o.mood || T.m?.mood || '' };
    const t1 = performance.now(); const d = S.draw(); G.r.getContext().finish();
    return { ...r, ...d, ms: Math.round(performance.now() - t1), load: Math.round(t1 - t0) };
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pw = createRequire(import.meta.url)('playwright-core');
  const [out = '/tmp/fx', only] = process.argv.slice(2), W = +(process.env.W || 960);
  const srv = await serve(); mkdirSync(out, { recursive: true });
  const b = process.env.CHROME ? await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }) : await pw.webkit.launch();
  const p = await b.newPage({ viewport: { width: W, height: Math.round((W * 9) / 16) } }); p.setDefaultTimeout(300000);
  let bad = 0;
  p.on('pageerror', e => { bad++; console.log('pageerror', e.message); }); p.on('console', m => { if (m.type() === 'error') { bad++; console.log('console', m.text().slice(0, 2000)); } });
  await p.goto(`${srv.url}?trailer=1&q=${process.env.Q || 'high'}`); await p.waitForFunction(() => window.__TRAILER__, null, { timeout: 90000 });
  await p.addScriptTag({ content: STAGE }); await p.evaluate(() => window.READY); await p.evaluate(`(${install})()`);
  const list = JSON.parse(readFileSync(process.env.LIST || new URL('./fx.json', import.meta.url), 'utf8')).filter(s => !only || only.split(',').some(o => s[0].startsWith(o)));
  const stats = {};
  for (const s of list) {
    try {
      const r = await p.evaluate(s => window.S.fx(s), s);
      writeFileSync(`${out}/${s[0]}.jpg`, Buffer.from(await p.evaluate(() => window.G.canvas.toDataURL('image/jpeg', 0.9).slice(23)), 'base64'));
      stats[s[0]] = r; console.log(s[0], JSON.stringify(r));
    } catch (e) { bad++; console.log(s[0], 'FAILED', e.message); }
  }
  writeFileSync(`${out}/stats.json`, JSON.stringify(stats, null, 1));
  await b.close(); srv.close(); process.exitCode = bad ? 1 : 0;
}
