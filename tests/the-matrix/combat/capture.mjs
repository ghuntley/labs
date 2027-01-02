// Drives staged combat scenes through the deterministic capture mode and saves stills.
//   node tests/the-matrix/combat/capture.mjs [scene,scene|all] [--out /tmp/combat] [--q low] [--size 1280x720] [--touch 1] [--root <repo>]
// Exits non-zero on page errors or failed checks.
import { createRequire } from 'node:module';
import { mkdirSync, existsSync } from 'node:fs';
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
      ids.forEach((id, i) => { const m = V.combat.weapon(id); if (!m.userData.muzzle?.isObject3D || !m.userData.state.parts.body) throw new Error('no model ' + id); m.position.set(at[i][0], at[i][1], -10); m.rotation.y = Math.PI / 2 - 0.25; V.root.add(m); });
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
    // a script may drop the boss between a simulation step and the draw
    await S.eval((g, V) => { const b = g.ui.boss; if (!g.combat.hud.boss) throw new Error('no boss bar'); g.ui.boss = null; V.frame(g, 0, 1 / 60); g.ui.boss = b; });
  },
  clash: async S => {
    await S.stage('dojo', g => { g.hero('neo', [0, 0, -3, 0], { kit: 'hero' }); g.fight({ foes: [{ type: 'boss_smith', at: [0, 0, 3], hp: 5000, boss: true }], until: () => false, hints: false, barks: false, cineCam: false }); }, { hud: false });
    await S.eval(async g => { const AI = await import('./combat/ai.js'), e = g.combat.enc.list[0]; e.f.target = g.player; AI.beginAttack(g.combat, e, g.player, 'clash'); g.cam.shot({ pos: [5.5, 1.8, 0], look: [0, 1.7, 0], fov: 55 }); });
    await S.step(0.2); await S.eval(g => g.input.tap('attack')); await S.step(0.3);
    if (!(await S.eval(g => g.combat.counts.clash || g.player.f.mv?.id === 'flying_kick'))) throw new Error('clash not met');
    await S.shot('clash'); await S.step(0.5); await S.shot('clash-after');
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
  reels: async S => {
    for (const [name, type, at] of [['reel', 'agent', 0.55], ['shoulder', 'thug', 0.62], ['side', 'thug', 0.62]]) {
      await S.stage('dojo', g => { g.hero('neo', [0, 0, -1, 0], { kit: 'hero' }); g.player.invulnerable = true; }, { hud: false });
      await S.eval((g, V, type) => { g.fight({ foes: [{ type, at: [0, 0, 0.1], hp: 900, weapon: 'fists', style: 'melee' }], until: () => false, hints: false, barks: false, cineCam: false, ring: false }); }, type);
      await S.step(0.1);
      const clip = await S.eval(async (g, V, name) => {
        const ML = await import('./combat/melee.js'), e = g.combat.enc.list[0];
        e.f.t = 99; e.f.anchored = true; g.combat.arm(e, 'fists');
        if (name === 'reel') { e.f.guard = e.f.guardMax = 300; g.player.f.ctrN = 1; g.cam.shot({ pos: [3.4, 1.4, -0.8], look: [0, 1.1, 0.1], fov: 50 }); ML.doCounter(g.combat, g.player, [e], false); }
        if (name === 'shoulder') { g.cam.shot({ pos: [4.2, 1.5, -1.2], look: [0, 1.1, -1.2], fov: 55 }); ML.startThrow(g.combat, g.player, e, [0, 0, -1]); }
        if (name === 'side') { g.cam.shot({ pos: [-0.8, 1.6, -5.4], look: [-0.8, 1.1, -0.4], fov: 55 }); ML.startThrow(g.combat, g.player, e, [-1, 0, 0]); }
        return g.env.clips.throw_hip?.throws ? e.act?.clip : 'skipped';
      }, name);
      const want = { reel: 'counter_c_up_v', shoulder: 'throw_shoulder_v', side: 'throw_side_v' }[name];
      if (clip !== 'skipped' && clip !== want) throw new Error(`${name}: ${clip}`);
      await S.step(at); await S.shot(`pair-${name}`);
    }
  },
  moves: async S => {
    for (const [name, at, d] of [['flying_kick', 0.25, 6], ['uppercut', 0.8, 1.1], ['kick_side', 0.2, 1.2]]) {
      await S.stage('dojo', g => { g.hero('neo', [0, 0, -3, 0], { kit: 'hero' }); g.player.invulnerable = true; g.fight({ foes: [{ type: 'thug', at: [0, 0, 2], hp: 400 }], until: () => false, hints: false, barks: false, cineCam: false }); }, { hud: false });
      await S.eval((g, V, [name, d]) => { const e = g.combat.enc.list[0]; e.f.t = 99; e.f.anchored = true; g.player.place([0, 0, 2 - d, 0]); g.cam.shot({ pos: [4.4, 1.6, -0.6], look: [0, 1.4, 1], fov: 55 }); g.combat.perform(g.player, name, e); }, [name, d]);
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
  pieces: async S => {
    await S.stage('construct', async g => {
      const A = await import('./combat/arena.js');
      g.hero('neo', [0, 0, -30, 0], { kit: 'hero' }); g.player.show(false); A.placeBounds(g, 19, { pylons: 0 });
      const row = (ids, z, gap) => ids.map((id, i) => [(i - (ids.length - 1) / 2) * gap, z, ...A.PIECES[id].size, 0, id]);
      A.placeCover(g, [...row(['counter', 'sofa', 'cases', 'console'], 0, 4), ...row(['column', 'wall', 'shoji', 'booth'], -8, 7)], { instant: true });
      A.placeCharge(g, 'c', [8.5, 0, 0]);
    }, { hud: false });
    await S.settle(); await S.step(1.5);
    await S.cam([3, 2.6, 10.5], [1.2, 0.8, 0], 70); await S.shot('pieces-low');
    await S.cam([4, 3.5, 9], [0, 2.4, -8], 75); await S.shot('pieces-tall');
  },
  layouts: async S => {
    for (const i of [0, 1, 2, 3, 4]) {
      await S.stage('construct', g => { g.hero('neo', [0, 0, 0, 0], { kit: 'hero', weapon: 'dual_pistol' }); }, { hud: false });
      await S.eval(async (g, V, i) => {
        const A = await import('./combat/arena.js');
        if (i === 4) (await import('./combat/siege.js')).setupSiege(g);
        else { A.placeBounds(g, 19); A.placeCover(g, A.LAYOUTS[i], { instant: true }); for (let k = 0; k < 3; k++) A.placeCharge(g, 'crate' + k, A.openSpot(A.LAYOUTS[i], (k * 3 + 1) * 2.39996, 9.5 + k * 1.5, 1.6)); }
        for (let k = 0; k < 5; k++) { const p = A.openSpot(i < 4 ? A.LAYOUTS[i] : A.SIEGE_LAYOUT, k * 0.5 - 1, 9 + k); g.spawn('f' + k, ['soldier', 'cop', 'smith', 'civilian:casual', 'guard'][k], [...p, Math.PI]).pose('fight_idle'); }
      }, i);
      await S.settle(); await S.step(1.6);
      await S.cam([14, 13, -20], [0, 0, 0], 60); await S.shot(`layout-${i}`);
      await S.cam([1.5, 2.1, -4], [0, 1.4, 8], 60); await S.shot(`layout-${i}-eye`);
    }
  },
  cover: async S => {
    await S.stage('construct', async g => {
      const A = await import('./combat/arena.js');
      A.placeBounds(g, 19); A.placeCover(g, [[0, 2, ...A.PIECES.counter.size, 0, 'counter'], [-7, 3, ...A.PIECES.wall.size, 0, 'wall']], { instant: true });
      g.hero('neo', [0, 0, 0, 0], { kit: 'hero', weapon: 'rifle' }); g.player.invulnerable = true;
      g.fight({ foes: [{ type: 'soldier', at: [1, 0, 13], hold: true, hp: 5000 }, { type: 'cop', at: [-2, 0, 14], hold: true, hp: 5000 }], until: () => false, hints: false, barks: false });
    });
    await S.settle(); await S.step(0.5); await S.shot('cover-prompt');
    await S.eval(g => g.input.tap('crouch')); await S.step(1.5);
    if (!(await S.eval(g => !!g.player.f.shelter))) throw new Error('cover not taken');
    await S.shot('cover-low');
    await S.eval(g => g.input.press('attack')); await S.step(0.4); await S.shot('cover-fire');
    await S.eval(g => { g.input.release('attack'); g.combat.interrupt(g.player); g.player.place([-4.6, 0, 1.8, 0]); g.cam.follow({ snap: true, yaw: 0 }); });
    await S.step(0.5); await S.eval(g => g.input.tap('crouch')); await S.step(1);
    await S.shot('cover-tall');
    await S.eval(g => g.input.press('aim')); await S.step(0.6); await S.shot('cover-lean');
  },
  ragdoll: async S => {
    await S.stage('construct', g => { g.hero('neo', [0, 0, -1, 0], { kit: 'hero' }); g.fight({ foes: [{ type: 'thug', at: [0, 0, 0.2], hp: 10 }, { type: 'thug', at: [9, 0, 9], hold: true }], until: () => false, hints: false, barks: false, cineCam: false }); }, { hud: false });
    await S.eval(g => { g.cam.shot({ pos: [6.5, 2, 2.5], look: [0, 0.7, 2.5], fov: 55 }); g.combat.perform(g.player, 'kick_side', g.combat.enc.list[0]); });
    await S.step(0.55); await S.shot('ragdoll-fly'); await S.step(2.5); await S.shot('ragdoll-rest');
  },
  loading: async S => {
    await S.stage('construct', g => { g.hero('neo', [0, 0, -2, 0], { kit: 'hero' }); }, { hud: false });
    await S.eval(async g => { const A = await import('./combat/arena.js'); A.placeBounds(g, 19); });
    await S.settle(); await S.cam([2, 3, -6], [0, 1.2, 8], 65);
    await S.eval(async g => { const A = await import('./combat/arena.js'); A.placeCover(g, A.LAYOUTS[0]); });
    await S.settle(); await S.step(0.7); await S.shot('loading');
  },
  // Gameplay framing and the cue layer, meant for every screen size.
  frame: async S => {
    const hold = (g, V, list) => { for (const e of g.combat.enc.list) { e.f.t = 99; e.f.anchored = true; } };
    await S.stage('dojo', g => { g.hero('neo:dojo', [-2.5, 0, -2, 0], { kit: 'hero' }); g.player.invulnerable = true; g.fight({ text: 'Defeat the brawlers', foes: [{ type: 'thug', at: [-2.1, 0, 0.6], hp: 300 }, { type: 'thug', at: [0.1, 0, 1.5], hp: 300 }, { type: 'cop_melee', at: [-4.9, 0, 2], hp: 300 }], until: () => false, hints: false, barks: false }); });
    await S.eval(hold); await S.step(1.2);
    await S.eval(g => { const [a, b, c] = g.combat.enc.list; g.combat.damage(c, 250, g.player, { quiet: true }); g.combat.command(a, 'cross'); g.combat.command(b, 'haymaker'); for (const e of [a, b]) { e.f.dur = 2; } g.combat.combo = g.player.f.combo = 7; g.player.f.comboT = 0; g.combat.callout('Perfect parry', 'perfect'); g.combat.callout('Wall slam', 'slam'); });
    await S.step(0.4); await S.shot('frame-crowd');
    await S.stage('dojo', g => { g.hero('neo', [0, 0, -2, 0], { kit: 'hero' }); g.player.invulnerable = true; g.fight({ text: 'Defeat Agent Smith', foes: [{ type: 'boss_smith', at: [0, 0, 0.5], boss: true, name: 'Agent Smith' }], until: () => false, hints: false, barks: false }); });
    await S.eval(hold); await S.step(1.6);
    await S.eval(async g => { const ML = await import('./combat/melee.js'); ML.guardBreak(g.combat, g.combat.enc.list[0], g.player); });
    await S.step(0.5); await S.shot('frame-duel');
    await S.stage('construct', async g => {
      const A = await import('./combat/arena.js'); A.placeBounds(g, 19); A.placeCover(g, A.LAYOUTS[0], { instant: true });
      g.hero('neo', [0, 0, 3, 0], { kit: 'hero', weapon: 'rifle', weapons: ['shotgun'] }); g.player.invulnerable = true;
      g.fight({ text: 'Wave 3 · 3 hostiles left', foes: [{ type: 'soldier', at: [2, 0, 14], hold: true, hp: 5000 }, { type: 'cop', at: [-3, 0, 13], hold: true, hp: 5000 }], pickups: [{ weapon: 'minigun', at: [-3, 0, 5], auto: true }], until: () => false, hints: false, barks: false });
    });
    await S.settle(); await S.step(1); await S.eval(g => { g.player.f.ammo = 5; g.input.tap('reload'); }); await S.step(0.5); await S.shot('frame-guns');
    await S.eval(g => g.player.place([0, 0, 6.2, 0])); await S.step(1.5);
    await S.eval(g => g.input.tap('crouch')); await S.step(0.8); await S.shot('frame-cover');
    await S.stage('dojo', g => { g.hero('neo', [0, 0, -2, 0], { kit: 'hero' }); g.fight({ foes: [{ type: 'master', at: [0, 0, -0.8] }], until: () => false, hints: false, barks: false }); });
    await S.eval(async g => { const ML = await import('./combat/melee.js'); ML.startGrab(g.combat, g.combat.enc.list[0], g.player); g.player.f.mash = 2; });
    await S.step(1); await S.shot('frame-grab');
    // the shell's own messages on screen at the same time
    await S.stage('dojo', g => { g.hero('neo', [0, 0, -2, 0], { kit: 'hero' }); g.player.invulnerable = true; g.fight({ text: 'Defeat Agent Smith', foes: [{ type: 'boss_smith', at: [0, 0, 0.5], boss: true, name: 'Agent Smith' }], until: () => false, hints: false, barks: false }); });
    await S.eval(hold); await S.step(1.2);
    await S.eval(async g => {
      const ML = await import('./combat/melee.js'), e = g.combat.enc.list[0]; ML.guardBreak(g.combat, e, g.player);
      g.ui.sub = { who: 'Morpheus', id: 'morpheus', text: 'Stop trying to hit him and hit him. There is no spoon in this dojo.' };
      g.hint('{counter} answers the amber chevron.', 9); g.toast('Bonus earned', 9); g.meter('Bonus: Land 3 perfect parries', 0.5);
      g.combat.combo = g.player.f.combo = 12; g.player.f.comboT = 0; g.combat.callout('Perfect parry', 'perfect');
    });
    await S.step(0.4); await S.shot('frame-busy');
    await S.eval(g => { g.ui.sub = null; g.hint(''); g.ui.toast = null; g.combat.enc.list[0].hp = 10; g.combat.enc.list[0].f.phases = null; });
    await S.step(0.3); await S.eval(g => g.input.tap('special')); await S.step(0.5); await S.shot('frame-insert');
  },
  // Close views for judging surfaces. --set and --at place the weapons; --cap 1024 shrinks the atlas as phones do.
  closeups: async S => {
    const set = S.opt.set || 'construct', ids = (S.opt.only || 'pistol,deagle,smg,rifle,shotgun,minigun,lightning_rifle').split(',');
    await S.stage(set, g => { g.hero('neo', 'start', { kit: 'hero' }); g.player.show(false); }, { hud: false });
    if (S.opt.at !== 'start') await S.eval((g, V, at) => g.player.place(at.split(':').map(Number)), S.opt.at || '0:0:0');
    await S.eval(async (g, V, cap) => {
      await V.combat.preload(); if (!cap) return;
      let m; V.combat.weapon('pistol').traverse(o => { if (o.material?.map) m = o.material; });
      for (const t of new Set([m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap])) {
        if (!t || t.image.width <= cap) continue;
        const c = document.createElement('canvas'); c.width = c.height = cap; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(t.image, 0, 0, cap, cap);
        t.dispose(); t.image = c; t.needsUpdate = true;
      }
    }, +S.opt.cap || 0); S.frames = 12;
    for (const id of ids) {
      const [c, L] = await S.eval((g, V, id) => {
        const T = V.THREE, p = g.player.pos, m = V.combat.weapon(id); if (!m.userData.state.parts.body) throw new Error('no model ' + id);
        if (window.__gun) window.__gun.removeFromParent(); window.__gun = m;
        m.position.set(p[0], p[1] + 1.5, p[2]); m.rotation.y = Math.PI / 2; V.root.add(m); m.updateMatrixWorld(true);
        const b = new T.Box3().setFromObject(m, true), s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3()).toArray();
        // long guns are framed on the receiver
        if (s.x > 0.5) { c[0] = p[0] + 0.18; c[1] = p[1] + 1.5 + m.userData.muzzle.position.y - 0.03; return [c, Math.max(0.42, s.y * 1.3)]; }
        return [c, Math.max(s.x, s.y * 1.5)];
      }, id);
      const d = Math.max(0.3, L * 1.2) * (+S.opt.zoom || 1);
      await S.cam([c[0] + d * 0.4, c[1] + d * 0.3, c[2] + d * 0.87], c, 40, { aperture: 0 }); await S.step(0.3); await S.shot(`close-${id}`);
    }
  },
  closearena: async S => {
    const ids = (S.opt.only || 'counter,sofa,cases,console,column,wall,shoji,booth,charge,pylon').split(',');
    await S.stage('construct', g => { g.hero('neo', [0, 0, -30, 0], { kit: 'hero' }); g.player.show(false); }, { hud: false });
    for (const id of ids) {
      const [sx, sy, sz] = await S.eval(async (g, V, id) => {
        const A = await import('./combat/arena.js'), size = A.PIECES[id].size; A.placeBounds(g, 19, { pylons: 0 }); A.clearArena(g);
        if (id === 'charge') A.placeCharge(g, 'cover0', [0, 0, 0]); else A.placeCover(g, [[0, 0, ...size, 0, id]], { instant: true });
        return size;
      }, id);
      await S.settle(); await S.step(id === 'charge' ? 2.5 : 0.5);
      const y = +S.opt.y || Math.min(sy * 0.6, 1.4), x = Math.min(sx * 0.28, 2.2), d = (0.7 + Math.min(sx, 2.4) * 0.35) * (+S.opt.zoom || 1);
      await S.cam([x + d * 0.6, y + d * 0.3, sz / 2 + d], [x, y, 0], 45, { aperture: 0 }); await S.step(0.3); await S.shot(`close-${id}`);
    }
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
// Mesa llvmpipe is several times faster than SwiftShader where it is installed.
const GL = !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'];
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', ...GL] });
const page = await browser.newPage({ viewport: { width: w, height: h }, ...(A.touch ? { hasTouch: true, isMobile: true } : {}) });
const errs = [];
page.on('console', m => { if (m.type() === 'error' || /combat/.test(m.text())) { errs.push(m.text()); console.log(`[${m.type()}]`, m.text().slice(0, 600)); } });
page.on('pageerror', e => { errs.push(String(e)); console.log('[pageerror]', e.stack || e); });
await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?trailer=1&q=${A.q || 'low'}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 120000 });

const S = {
  opt: A,
  stage: (set, fn, o = {}) => page.evaluate(async ({ set, src, o, touch }) => {
    const run = (0, eval)(`(${src})`);
    await window.__TRAILER__.load({ id: 'cap', lines: {}, sets: [set], cast: [], mode: true, beats: [{ id: 'b', set, async run(g) { await run(g); await g.until(() => false); } }] }, 0, { hud: true, auto: false, ...o });
    if (touch) { window.__TRAILER__.touch(true); window.__MX__.g.input.assist = true; }
  }, { set, src: fn.toString(), o, touch: !!A.touch }),
  mode: (id, beat = 0, o = {}) => page.evaluate(async ({ id, beat, o, touch }) => { await window.__TRAILER__.load(id, beat, { hud: true, auto: true, ...o }); if (touch) window.__TRAILER__.touch(true); }, { id, beat, o, touch: !!A.touch }),
  eval: (fn, arg) => page.evaluate(([src, arg]) => (0, eval)(`(${src})`)(window.__MX__.g, window.__MX__.V, arg), [fn.toString(), arg]),
  // Advance without drawing; software rendering is slow.
  step: sec => page.evaluate(async sec => {
    const T = window.__TRAILER__; if (sec > 2) return T.skip(sec, 1.8);
    const g = window.__MX__.g, V = window.__MX__.V, n = Math.max(1, Math.round(sec * 30));
    for (let i = 0; i < n; i++) { await g.advance(1, 1 / 30); V.frame(g, g.dt ?? 1 / 30, 1 / 30, true); }
  }, sec),
  // Wait until every prop has its model.
  settle: () => page.waitForFunction(() => { const { g, V } = window.__MX__; V.frame(g, 0, 0, true); return [...g.props.values()].every(p => V.props.get(p.id)?.pr === p); }, null, { timeout: 60000, polling: 100 }),
  cam: (pos, look, fov, o) => page.evaluate(([pos, look, fov, o]) => window.__TRAILER__.camera(pos, look, fov, o || {}), [pos, look, fov, o]),
  shot: async name => {
    await page.evaluate(n => window.__TRAILER__.step(1 / 60, n), S.frames || 3);
    // Every word the cue layer draws must keep to the edges and off the shell's HUD.
    const bad = await page.evaluate(async () => {
      const { g, V } = window.__MX__, cv = document.getElementById('combat-cues'); if (!cv || cv.style.visibility === 'hidden') return [];
      const { inClear } = await import('./core/layout.js'), c = cv.getContext('2d'), fill = c.fillText, out = [], w = innerWidth, h = innerHeight, k = cv.width / w;
      const shell = ['tl', 'tr', 'bl', 'br', 'boss', 'timer', 'banner', 'toast', 'sub', 'hint', 'prompt', 'qte'].map(id => [id, document.getElementById(id)]).filter(([, e]) => e && !e.hidden).map(([id, e]) => [id, e.getBoundingClientRect()]).filter(([, r]) => r.width && r.height);
      c.fillText = function (s, x, y, max) {
        const fs = parseFloat(/(\d+)px/.exec(c.font)[1]), tw = Math.min(c.measureText(s).width, max ?? 1e9), x0 = c.textAlign === 'center' ? x - tw / 2 : c.textAlign === 'right' ? x - tw : x, y0 = y - fs * 0.4, th = fs * 0.8;
        if (c.globalAlpha > 0.05) {
          if (inClear(w, h, x0, y0, tw, th, g.input.device === 'touch' && !g.cine, 2)) out.push(`"${s}" in the middle`);
          if (x0 < -2 || y0 < -2 || x0 + tw > w + 2 || y0 + th > h + 2) out.push(`"${s}" off screen`);
          if (fs < 12) out.push(`"${s}" at ${fs}px`);
          for (const [id, r] of shell) if (x0 < r.right - 2 && x0 + tw > r.left + 2 && y0 < r.bottom - 2 && y0 + th > r.top + 2) out.push(`"${s}" over #${id}`);
        }
        return fill.apply(c, arguments);
      };
      try { V.combat.cues.update(g, 0); } finally { delete c.fillText; }
      return k > 0 ? out : [];
    });
    for (const b of bad) { errs.push(`${name}: ${b}`); console.log(`  ${name}: ${b}`); }
    const st = await page.evaluate(() => window.__TRAILER__.state());
    if (st.error) errs.push(st.error); if (st.warnings?.length) errs.push(...st.warnings);
    await page.screenshot({ path: `${out}/${name}.png`, timeout: 180000 }); console.log(`${out}/${name}.png`, st.set, st.state, (st.t || 0).toFixed(2));
  },
};
for (const id of which === 'all' ? Object.keys(SCENES).filter(k => !k.startsWith('close')) : which.split(',')) {
  const [name, beat, ...times] = id.split(':');
  try {
    if (SCENES[name]) await SCENES[name](S);
    else { await S.mode(name, +beat || 0); let t = 0; for (const at of (times.length ? times : [4]).map(Number)) { await S.step(at - t); t = at; await S.shot(`${name}-${beat || 0}-${at}`); } }
  } catch (e) { errs.push(String(e)); console.log(name, e); }
}
await browser.close(); srv.close();
if (errs.length) { console.log(errs.join('\n')); process.exit(1); }
process.exit(0);
