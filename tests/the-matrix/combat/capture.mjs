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
    await S.stage('greybox', g => { g.hero('neo', [0, 0, -20, 0], { kit: 'hero' }); g.player.show(false); }, { hud: false });
    S.eval((g, V) => {
      const ids = ['pistol', 'deagle', 'smg', 'rifle', 'shotgun', 'minigun', 'lightning_rifle'];
      const at = [[-0.9, 2.6], [-0.5, 2.6], [0.1, 2.6], [-0.6, 2.0], [0.7, 2.0], [-0.7, 1.3], [0.7, 1.3]];
      ids.forEach((id, i) => { const m = V.combat.weapon(id); if (!m.userData.muzzle?.isObject3D || !m.userData.state.parts.body) throw new Error('no model ' + id); m.position.set(at[i][0], at[i][1], -10); m.rotation.y = Math.PI / 2 - 0.25; V.scene.add(m); });
    });
    await S.cam([0, 2.1, -7.4], [0, 1.95, -10], 45); await S.shot('weapons');
  },
  held: async S => {
    await S.stage('greybox', g => { g.hero('neo', [0, 0, -20, 0], { kit: 'hero', weapon: 'rifle' }); g.spawn('s', 'soldier', [1.5, 0, -20, 0]); g.arm('s', 'deagle'); g.actor('s').pose('pistol_aim'); g.spawn('t', 'trinity', [-1.5, 0, -20, 0]); g.arm('t', 'dual_smg'); g.actor('t').pose('dual_aim'); }, { hud: false });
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
  pairs: async S => {
    for (const [name, times] of [['counter', [0.45]], ['throw', [0.6]], ['disarm', [0.2]], ['finish', [0.85]]]) {
      await S.stage('dojo', g => { g.hero('neo', [0, 0, -1, 0], { kit: 'hero' }); g.player.invulnerable = true; g.fight({ foes: [{ type: 'cop', at: [0, 0, 0.1], hp: 400 }, { type: 'thug', at: [-9, 0, 0] }], until: () => false, hints: false, barks: false, cineCam: false }); }, { hud: false });
      await S.eval(async (g, V, name) => {
        const ML = await import('./combat/melee.js'), [e, far] = g.combat.enc.list;
        for (const x of [e, far]) { x.f.t = 99; x.f.anchored = true; }
        if (name !== 'disarm') g.combat.arm(e, 'fists');
        g.cam.shot({ pos: [3.4, 1.4, -0.8], look: [0, 1.15, 0.3], fov: 50 });
        if (name === 'counter') ML.doCounter(g.combat, g.player, [e], false);
        if (name === 'throw') ML.startThrow(g.combat, g.player, e, [0, 0, 1]);
        if (name === 'disarm') ML.startDisarm(g.combat, g.player, e);
        if (name === 'finish') ML.startFinisher(g.combat, g.player, e, 'finisher_c');
      }, name);
      let t = 0; for (const at of times) { await S.step(at - t); t = at; await S.shot(`pair-${name}`); }
    }
  },
  moves: async S => {
    for (const [name, at, d] of [['flying_kick', 0.25, 6], ['uppercut', 0.8, 1.1], ['kick_side', 0.2, 1.2]]) {
      await S.stage('dojo', g => { g.hero('neo', [0, 0, -3, 0], { kit: 'hero' }); g.player.invulnerable = true; g.fight({ foes: [{ type: 'thug', at: [0, 0, 2], hp: 400 }], until: () => false, hints: false, barks: false, cineCam: false }); }, { hud: false });
      await S.eval((g, V, [name, d]) => { const e = g.combat.enc.list[0]; e.f.t = 99; e.f.anchored = true; g.player.place([0, 0, 2 - d, 0]); g.cam.shot({ pos: [5.5, 1.8, 0.5], look: [0, 1.5, 0.5], fov: 55 }); g.combat.perform(g.player, name, e); }, [name, d]);
      await S.step(at); await S.shot(`move-${name}`);
    }
  },
  dive: async S => {
    for (const [name, mx, my] of [['left', -1, 0], ['fwd', 0, 1]]) {
      await S.stage('construct', g => { g.hero('neo', [0, 0, -6, 0], { kit: 'hero', weapon: 'dual_smg' }); g.player.invulnerable = true; g.fight({ foes: [{ type: 'agent', at: [0, 0, 8], hold: true, style: 'gun', wait: 9 }], until: () => false, hints: false, barks: false }); }, { hud: false });
      await S.eval(g => { g.input.press('attack'); }); await S.step(0.2);
      await S.eval((g, V, [mx, my]) => { g.input.mx = mx; g.input.my = my; g.input.tap('dodge'); }, [mx, my]);
      await S.step(0.6);
      await S.eval(g => { const [x, , z] = g.player.pos; g.cam.shot({ pos: [x - 2.5, 1.6, z + 3], look: [x, 1.3, z], fov: 50 }); });
      await S.shot(`dive-${name}`);
    }
  },
  one: async S => {
    await S.stage('dojo', g => { g.hero('neo', [0, 0, -3, 0], { kit: 'one' }); g.fight({ foes: [{ type: 'agent', at: [-1.5, 0, 4], style: 'gun', hold: true, wait: 0 }, { type: 'soldier', at: [1.5, 0, 4.5], hold: true, wait: 0 }], until: () => false, hints: false, barks: false }); }, { hud: false });
    await S.step(3); await S.cam([3, 1.7, -5.5], [0, 1.3, -0.5], 55); await S.shot('one-stop');
    await S.stage('dojo', g => { g.hero('neo', [0, 0, 0, 0], { kit: 'one' }); g.fight({ foes: [{ type: 'agent', at: [0, 0, 1.2], weapon: 'fists' }], until: () => false, hints: false, barks: false, lock: false }); }, { hud: false });
    await S.eval(g => { const e = g.combat.enc.list[0]; e.f.t = 99; e.f.anchored = true; g.cam.shot({ pos: [3.2, 1.5, 0.8], look: [0, 1.2, 0.8], fov: 50 }); g.combat.perform(g.player, 'one_palm', e); });
    await S.step(0.18); await S.shot('one-palm');
  },
  bullettime: async S => {
    await S.stage('construct', g => { g.hero('neo', [0, 0, 0, 0], { kit: 'hero' }); g.spawn('j', 'jones', [0, 0, 9, Math.PI]); g.arm('j', 'deagle'); g.combat.bulletTime({ from: 'j', qte: false }); }, { hud: false });
    await S.step(2.2); await S.shot('bullettime');
  },
  arms: async S => {
    await S.stage('construct', g => {
      g.hero('neo', [0, 0, -20, 0], { kit: 'hero' });
      ['pistol', 'deagle', 'dual_pistol', 'smg', 'rifle', 'shotgun', 'lightning_rifle', 'minigun'].forEach((w, i) => { const a = g.spawn('s' + i, i === 1 ? 'smith' : 'soldier', [-4.9 + i * 1.4, 0, 0, 0]); g.arm(a, w); a.pose({ dual_pistol: 'dual_aim', smg: 'smg_aim', pistol: 'pistol_aim', deagle: 'aim_hold', minigun: 'minigun_fire' }[w] || 'rifle_aim'); });
    }, { hud: false });
    await S.step(0.5); await S.cam([-6.5, 1.8, 6.5], [0, 1.1, 0], 50); await S.shot('arms');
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
  eval: (fn, arg) => page.evaluate(([src, arg]) => (0, eval)(`(${src})`)(window.__MX__.g, window.__MX__.V, arg), [fn.toString(), arg]),
  // Advance without drawing; software rendering is slow.
  step: sec => page.evaluate(async sec => {
    const T = window.__TRAILER__; if (sec > 2) return T.skip(sec, 1.8);
    const g = window.__MX__.g, V = window.__MX__.V, n = Math.max(1, Math.round(sec * 30));
    for (let i = 0; i < n; i++) { await g.advance(1, 1 / 30); V.frame(g, g.dt ?? 1 / 30, 1 / 30, true); }
  }, sec),
  cam: (pos, look, fov) => page.evaluate(([pos, look, fov]) => window.__TRAILER__.camera(pos, look, fov), [pos, look, fov]),
  shot: async name => {
    await page.evaluate(() => window.__TRAILER__.step(1 / 60, 1));
    const st = await page.evaluate(() => window.__TRAILER__.state());
    if (st.error) errs.push(st.error); if (st.warnings?.length) errs.push(...st.warnings);
    await page.screenshot({ path: `${out}/${name}.png`, timeout: 180000 }); console.log(`${out}/${name}.png`, st.set, st.state, (st.t || 0).toFixed(2));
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
