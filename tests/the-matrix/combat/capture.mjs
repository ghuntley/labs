// Drives staged combat scenes through the deterministic capture mode and saves stills.
//   node tests/the-matrix/combat/capture.mjs [scene,scene|all] [--out /tmp/combat] [--q low] [--size 1280x720] [--root <repo>]
// Exits non-zero on page errors or failed checks.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { /* next */ } }
if (!pw) { console.error('playwright-core missing: npm i --prefix /tmp/pw playwright-core'); process.exit(1); }
const A = {}; const av = process.argv.slice(2); let which = 'all';
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[++i]; else which = av[i];
const { serve } = await import(pathToFileURL(resolve(A.root || resolve(import.meta.dirname, '../../..'), 'tests/the-matrix/tools/serve.mjs')));
const [w, h] = (A.size || '1280x720').split('x').map(Number), out = A.out || '/tmp/combat';
mkdirSync(out, { recursive: true });

// Each scene runs in the page. `S` holds helpers; return a list of [name, fn] steps.
const SCENES = {
  weapons: async S => {
    await S.stage('greybox', g => { g.hero('neo', [0, 0, -20, 0], { kit: 'hero' }); });
    S.eval((g, V) => {
      const ids = ['pistol', 'deagle', 'smg', 'rifle', 'shotgun', 'minigun', 'lightning_rifle'];
      const at = [[-0.9, 2.6], [-0.5, 2.6], [0.1, 2.6], [-0.6, 2.0], [0.7, 2.0], [-0.7, 1.3], [0.7, 1.3]];
      ids.forEach((id, i) => { const m = V.combat.weapon(id); if (!m.userData.muzzle?.isObject3D || !m.userData.state.parts.body) throw new Error('no model ' + id); m.position.set(at[i][0], at[i][1], -10); m.rotation.y = Math.PI / 2 - 0.25; V.scene.add(m); });
    });
    await S.cam([0, 2.1, -7.4], [0, 1.95, -10], 45); await S.shot('weapons');
  },
  held: async S => {
    await S.stage('greybox', g => { g.hero('neo', [0, 0, -20, 0], { kit: 'hero', weapon: 'rifle' }); g.spawn('s', 'soldier', [1.5, 0, -20, 0]); g.arm('s', 'deagle'); g.actor('s').pose('pistol_aim'); g.spawn('t', 'trinity', [-1.5, 0, -20, 0]); g.arm('t', 'dual_smg'); g.actor('t').pose('dual_aim'); });
    await S.eval(g => { g.input.press('aim'); }); await S.step(0.6);
    await S.cam([2.5, 1.7, -16.5], [0, 1.2, -20], 45); await S.shot('held');
  },
  melee: async S => {
    await S.stage('dojo', g => { g.hero('neo:dojo', 'neo', { kit: 'hero' }); g.player.invulnerable = true; g.fight({ foes: [{ type: 'thug', at: [0, 0, -1] }, { type: 'thug', at: [1.8, 0, -1.5] }, { type: 'cop_melee', at: [-2, 0, -4.5] }], until: () => false }); });
    await S.eval(g => { const [a, b, c] = g.combat.enc.list; for (const e of [a, b, c]) { e.f.t = 99; e.f.anchored = true; } g.combat.damage(a, 20, g.player, { quiet: true }); g.combat.command(a, 'cross'); g.combat.command(b, 'haymaker'); g.combat.command(c, 'cross'); g.combat.callout('Perfect parry', 'perfect'); g.combat.callout('Wall slam', 'slam'); });
    await S.step(0.2); await S.shot('melee');
    await S.eval(g => { const [a, b, c] = g.combat.enc.list; g.combat.interrupt(a); g.combat.interrupt(b); g.combat.interrupt(c); a.hp = 10; g.combat.lockOn(a); });
    await S.step(0.5); await S.shot('finisher');
  },
  duel: async S => {
    await S.stage('dojo', g => { g.hero('neo', 'neo', { kit: 'hero' }); g.player.invulnerable = true; g.fight({ foes: [{ type: 'boss_smith', at: 'morpheus', boss: true }] }); });
    await S.eval(g => { const e = g.combat.enc.list[0]; g.combat.damage(e, 400, g.player, { kind: 'melee', quiet: true }); });
    await S.step(2); await S.eval(g => { const e = g.combat.enc.list[0]; e.f.guard = 50; e.f.guardT = 0; e.place([0, 0, -0.8]); g.combat.command(e, 'grab'); });
    await S.step(0.3); await S.shot('duel');
  },
  guns: async S => {
    await S.stage('greybox', g => { g.hero('neo', 'start', { kit: 'hero', weapon: 'rifle', weapons: ['shotgun'] }); g.player.invulnerable = true; g.fight({ foes: [{ type: 'heavy', at: 'a', hold: true }, { type: 'soldier', at: 'c', hold: true }], pickups: [{ weapon: 'minigun', at: [-2, 0, -2], auto: true }] }); });
    await S.eval(g => { g.input.press('aim'); }); await S.step(0.5);
    await S.eval(g => { const e = g.combat.enc.list[0]; g.cam.yaw = Math.atan2(e.pos[0] - g.cam.pos[0], e.pos[2] - g.cam.pos[2]); g.cam.pitch = -0.03; g.input.press('attack'); });
    await S.step(0.35); await S.eval(g => g.input.release('attack')); await S.shot('guns-aim');
    await S.eval(g => { g.input.release('aim'); g.input.tap('reload'); }); await S.step(0.6); await S.shot('guns-reload');
  },
  grab: async S => {
    await S.stage('dojo', g => { g.hero('neo', 'neo', { kit: 'hero' }); g.fight({ foes: [{ type: 'master', at: [0, 0, -1.3] }], until: () => false }); });
    await S.eval(g => g.combat.command(g.combat.enc.list[0], 'grab')); await S.step(1.3); await S.eval(g => g.input.tap('attack')); await S.step(0.1); await S.shot('grab');
  },
};

const srv = await serve(0), port = srv.address().port;
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
const errs = [];
page.on('console', m => { if (m.type() === 'error' || /combat/.test(m.text())) { errs.push(m.text()); console.log(`[${m.type()}]`, m.text().slice(0, 600)); } });
page.on('pageerror', e => { errs.push(String(e)); console.log('[pageerror]', e.stack || e); });
await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?trailer=1&q=${A.q || 'low'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });

const S = {
  stage: (set, fn, o = {}) => page.evaluate(async ({ set, src, o }) => {
    const run = (0, eval)(`(${src})`);
    await window.__TRAILER__.load({ id: 'cap', lines: {}, sets: [set], cast: [], mode: true, beats: [{ id: 'b', set, async run(g) { await run(g); await g.until(() => false); } }] }, 0, { hud: true, auto: false, ...o });
  }, { set, src: fn.toString(), o }),
  mode: (id, beat = 0, o = {}) => page.evaluate(({ id, beat, o }) => window.__TRAILER__.load(id, beat, { hud: true, auto: true, ...o }), { id, beat, o }),
  eval: fn => page.evaluate(src => (0, eval)(`(${src})`)(window.__MX__.g, window.__MX__.V), fn.toString()),
  step: sec => page.evaluate(async sec => { const T = window.__TRAILER__; if (sec > 1) await T.skip(sec, 0.5); else await T.step(1 / 30, Math.round(sec * 30)); }, sec),
  cam: (pos, look, fov) => page.evaluate(([pos, look, fov]) => window.__TRAILER__.camera(pos, look, fov), [pos, look, fov]),
  shot: async name => {
    await page.evaluate(() => window.__TRAILER__.step(1 / 60, 1));
    const st = await page.evaluate(() => window.__TRAILER__.state());
    if (st.error) errs.push(st.error); if (st.warnings?.length) errs.push(...st.warnings);
    await page.screenshot({ path: `${out}/${name}.png`, timeout: 180000 }); console.log(`${out}/${name}.png`, JSON.stringify(st));
  },
};
for (const id of which === 'all' ? Object.keys(SCENES) : which.split(',')) {
  const [name, beat, ...times] = id.split(':');
  try {
    if (SCENES[name]) await SCENES[name](S);
    else { await S.mode(name, +beat || 0); let t = 0; for (const at of (times.length ? times : [4]).map(Number)) { await S.step(at - t); t = at; await S.shot(`${name}-${beat || 0}-${at}`); } }
  } catch (e) { errs.push(String(e)); console.log(name, e); }
}
await browser.close(); srv.close();
if (errs.length) { console.log(errs.join('\n')); process.exit(1); }
process.exit(0);
