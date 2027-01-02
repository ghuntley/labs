// Chapter 12: Ambush in the Woods.
import lines from './lines/ambush.js';
import { chapter, cam, cover, L, T, N, S, E, W, rel, pos, up, face, clear, prop, banter, pals, gatherAt, settle, hop, bonk, cheer, twoShot, extras, note, coinPath, coinRing, take, brawl, dampAngle, offset, yawTo, mix, flatDist, clamp, damp, lerp } from './lib/kit.js';
import { wiggle, roam } from './lib/games.js';
import { ease, harm } from './lib/tuning.js';
import * as U from './lib/ui.js';

const HEDGE = [-25.5, 0, 18, E];
const CLAWS = [[-10, 0, 39.5, 0.4], [-20.5, 0, 34, 1.2]];

function landmarks(g) {
  prop(g, 'hedge', 'topiary', HEDGE, { size: [1.6, 2.6, 1.6], solid: true, surface: 'grass' });
  CLAWS.forEach((p, i) => prop(g, 'claw' + i, 'clawtree', p, { size: [0.8, 5, 0.8], solid: true }));
  prop(g, 'sign', 'sign', [4.2, 0, 40, -2.4], { size: [1, 1.8, 0.2], data: { text: 'HUNT →' } });
}
const duo = (g, at, o = {}) => { const shrek = g.hero('shrek', at, o); const [donkey] = pals(g, shrek, ['donkey']); return [shrek, donkey]; };

// First the cat is far too quick: bait his pounce, sidestep, and swat him while he is dizzy.
// Then the gloves come off in a proper brawl.
async function duel(g, shrek, puss, donkey) {
  const B = banter(g), D = { phase: 'circle', t: 1.5, t0: 1.5, from: null, to: null, dodges: 0, round: 0, swats: 0, cool: 0 };
  const need = 3;
  const arena = p => { const d = Math.hypot(p[0], p[2]); if (d > 9) { p[0] *= 9 / d; p[2] *= 9 / d; } p[1] = 0; return p; };
  const away = () => { for (let i = 0; i < 6; i++) { const a = yawTo(shrek.pos, puss.pos) + g.rand.range(1.3, 2.4) * (i % 2 ? 1 : -1), p = arena(offset(shrek.pos, a, 0, 0, T.catEvadeM)); if (flatDist(p, shrek.pos) > 3) return p; } return [0, 0, 0]; };
  const set = (ph, t) => { D.phase = ph; D.t = D.t0 = t; };
  const blink = () => { g.fx('smoke_puff', { pos: puss.chest, scale: 0.5 }); puss.place(away()); puss.turn(shrek, true); g.fx('smoke_puff', { pos: puss.chest, scale: 0.5 }); };
  let stars = null, bruises = 0;
  g.abilities(['dodge', 'sprint']); g.music('swashbuckle', { level: 1 }); puss.idle('fence_idle'); puss.mode = 'fixed';
  g.hint('He is too quick. Bait a pounce, sidestep with {dodge}, then swat with {act}.', 6);
  await g.minigame({ kind: 'duel', control: 'free', buttons: ['act', 'dodge'], labels: { act: 'Swat', dodge: 'Dodge' },
    update(s, dt, g, i) {
      if (g.quick && s.t > 1) return { won: true, score: 1 };
      g.counter('Swats', D.swats, need); g.goal(D.phase === 'open' ? 'Swat him now! {act}' : 'Bait the pounce and sidestep');
      D.t -= dt; D.cool -= dt; const d = puss.distTo(shrek);
      D.buf = i.take('act') || i.take('use') ? T.bufferSec : (D.buf || 0) - dt;
      if (D.buf > 0 && D.cool <= 0) {
        D.cool = 0.4; D.buf = 0; shrek.play(D.swats % 2 ? 'hook' : 'punch', { dur: 0.4 }); g.sound('whoosh', { vol: 0.6 }); if (d < 5) shrek.yaw = yawTo(shrek.pos, puss.pos);
        if (D.phase === 'open' && d < 3.6) {
          D.swats++; stars?.stop(); bonk(g, puss, { fx: 'hit_heavy', sound: 'punch_heavy', shake: T.shakeHeavy, stop: 0.1 }); g.fx('stars', { actor: puss }); g.score(150);
          puss.idle('idle'); puss.play('hit_heavy'); const to = arena(offset(puss.pos, yawTo(shrek.pos, puss.pos), 0, 0, 3));
          D.from = [...puss.pos]; D.to = to; set('fly', 0.45);
          if (D.swats >= need) { g.slowmo(0.35, 0.4); }
        } else if (D.phase === 'circle' && d < 4) {
          D.dodges++; g.sound('whoosh', { at: puss, rate: 1.5 }); blink(); puss.play('taunt', { dur: 0.8 });
          B.now(D.dodges % 2 ? 'duel.4' : 'duel.5'); set('circle', 0.8);
        }
      }
      if (D.phase === 'circle') {
        puss.yaw = yawTo(puss.pos, shrek.pos);
        const want = arena(offset(shrek.pos, yawTo(shrek.pos, puss.pos) + 0.9, 0, 0, 4.5));
        puss.pos = mix(puss.pos, want, Math.min(1, dt * 1.6)); puss.speed = 3;
        if (D.t <= 0) {
          puss.speed = 0; D.from = [...puss.pos]; D.to = arena(offset(shrek.pos, yawTo(puss.pos, shrek.pos), 0, 0, 1.8));
          set('wind', T.catWindupSec * ease(g) + 0.2); puss.play('windup_heavy', { dur: D.t }); g.sound('hiss', { at: puss }); g.sound('sword_draw', { at: puss, vol: 0.6 });
          if (D.round === 0) g.hint('Sidestep! {dodge}', 1.5);
        }
      } else if (D.phase === 'wind') {
        if (D.t <= 0) { set('dash', Math.max(0.25, flatDist(D.from, D.to) / T.catDashMps)); D.struck = false; puss.play('lunge', { dur: D.t + 0.2 }); g.sound('sword_swing', { at: puss }); }
      } else if (D.phase === 'dash') {
        puss.pos = mix(D.from, D.to, clamp(1 - D.t / D.t0)); puss.speed = T.catDashMps;
        if (!D.struck && puss.distTo(shrek) < T.catHitR * 0.8 && !(shrek.f?.inv > 0)) {
          D.struck = true; bruises++; g.fx('slash', { pos: shrek.chest }); g.sound('sword_stab', { vol: 0.6 }); g.shake(0.3); g.post.hurt = 0.5; g.postGoal.hurt = 0; shrek.play('hit', { upper: true });
          if (bruises >= [99, 6, 4][g.difficulty]) g.fail('Out-fenced by a cat. Sidestep when the red line appears.');
        }
        if (D.t <= 0) {
          D.round++; puss.speed = 0; set('open', T.catOpenSec * ease(g) + (D.struck ? -0.6 : 0.4)); puss.idle('dizzy'); stars = g.emit('dizzy_stars', { actor: puss });
          g.sound('dizzy', { at: puss, vol: 0.6 }); g.fx('dust', { pos: puss.pos }); if (!D.struck) { g.score(50); g.toast('Nice footwork!', 1.2); }
          if (D.round === 2) B.now('duel.6');
        }
      } else if (D.phase === 'open') {
        if (D.t <= 0) { stars?.stop(); puss.idle('fence_idle'); blink(); set('circle', T.catGapSec); }
      } else if (D.phase === 'fly') {
        const u = clamp(1 - D.t / D.t0); puss.pos = mix(D.from, D.to, u); puss.pos[1] = Math.sin(u * Math.PI) * 1.2;
        if (D.t <= 0) { puss.pos[1] = 0; if (D.swats >= need) return { won: true, score: clamp(1 - bruises * 0.2, 0.3, 1) }; puss.idle('fence_idle'); set('circle', T.catGapSec); if (D.swats === 1) B.now('duel.5'); }
      }
      // Keep the cat in view.
      if (g.cam.mode === 'follow' && g.cam.idleLook > 0.8) g.cam.yaw = dampAngle(g.cam.yaw, yawTo(shrek.pos, puss.pos), 2.5, dt);
    },
    bot(s, i) {
      const dx = puss.pos[0] - shrek.pos[0], dz = puss.pos[2] - shrek.pos[2], l = Math.hypot(dx, dz) || 1;
      if (D.phase === 'wind' || D.phase === 'dash') g.steerTo(-dz / l, dx / l);
      else if (D.phase === 'open') { if (l > 2) g.steerTo(dx / l, dz / l); else i.tap('act'); }
      else if (D.phase === 'circle' && !D.dodges) { if (l > 3.5) g.steerTo(dx / l, dz / l); else i.tap('act'); }
    },
    draw(c, w, h, s, g) {
      if (D.phase === 'wind') {
        const u = 1 - D.t / D.t0, a = U.project(g, up(D.from, 0.05), w, h), b = U.project(g, up(D.to, 0.05), w, h);
        if (a[2] > 0 && b[2] > 0) { c.lineCap = 'round'; c.strokeStyle = 'rgba(255,70,40,0.4)'; c.lineWidth = 24; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.strokeStyle = '#ffe0b0'; c.lineWidth = 5; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(lerp(a[0], b[0], u), lerp(a[1], b[1], u)); c.stroke(); }
        U.groundRing(c, g, w, h, D.to, T.catHitR, '#ff5a3c', 'rgba(255,70,40,0.3)');
      }
      if (D.phase === 'open') { U.groundRing(c, g, w, h, puss.pos, 1.1, '#9cff60', 'rgba(140,255,90,0.25)'); U.beacon(c, g, w, h, up(puss.pos, 1.4), s.t, '#9cff60'); }
      else U.beacon(c, g, w, h, up(puss.pos, 1.3), s.t, D.phase === 'wind' ? '#ff5a3c' : U.GOLD);
    },
    end() { stars?.stop(); g.counter(null); g.goal(''); } });
  puss.mode = 'ground'; puss.pos[1] = 0; puss.speed = 0; puss.stopMove(); B.drop();
  g.banner('Now he is rattled!', 'Finish the duel', 2);
  await brawl(g, { text: 'Finish the duel with Puss', music: 'fight', kit: 'ogre', keep: true, cap: 45,
    foes: [{ type: 'puss_boss', actor: puss, boss: true, hp: 220, floor: 0.25, name: 'Puss in Boots' }],
    until: (g, F) => puss.hp <= puss.maxHp * 0.3 || F.t > 45 });
  puss.driver = null; puss.idle('idle'); puss.team = 'none'; puss.hpFloor = 0;
}

export default chapter({
  id: 'ambush', lines, stages: ['forest'], cast: ['shrek', 'shrek:torn', 'donkey', 'puss:cape', 'puss'], fx: ['claw_marks', 'slash', 'stars', 'smoke_puff', 'dizzy_stars'],
  scenes: [
    { id: 'lost', title: 'The King\'s Directions', film: [1959, 1989], stage: 'forest', variant: 'day', async run(g) {
      landmarks(g);
      const [shrek, donkey] = duo(g, [0, 0, 48, N]);
      g.music('forest', { level: 0.4 });
      await g.cinema(async () => {
        shrek.walk([1, 0, 40]); donkey.leader = null; donkey.place([-1.6, 0, 49, N]); donkey.walk([-0.8, 0, 41]);
        await cam(g, { pos: [3.2, 11, 37], look: [-1, 13, 50], fov: 46, to: { pos: [4.2, 1.7, 33.5], look: [0, 1.4, 42] }, dur: 4.5, blur: 0.1 });
        shrek.place([1.4, 0, 40.5]); donkey.place([-1.5, 0, 41]); face(shrek, donkey);
        await g.talk(L('lost', 1, 2));
      });
      donkey.follow(shrek, { side: -1.4, gap: 1.6 });
      const B = banter(g);
      coinPath(g, [[1, 0, 38], [2, 0, 34], 'loop1', [-18, 0, 31], 'loop2', 'loop3', [-9, 0, 12], [-2, 0, 13]], 3);
      const off = extras(g, [[[4.2, 0, 40], 'Read the signpost', g => note(g, 'Royal Hunting Grounds', '"Perfectly safe. No ambushes whatsoever." — Management', 4), 'Perfectly safe']]);
      B.add(L('lost', 3, 4));
      await g.reach('loop1', { text: 'Follow the king\'s directions', r: 3, keep: true });
      B.add(L('lost', 5, 6));
      await g.reach([-19, 0, 29], { text: 'Pass the claw-shaped trees', r: 3.5, keep: true });
      await B.flush(5);
      await g.reach([-21.5, 0, 19], { text: 'Find the hedge shaped like Mother Hubbard', r: 3 });
      await g.cinema(async () => {
        donkey.leader = null; shrek.place([-21.6, 0, 20.6]); donkey.place([-22.6, 0, 15.8, 0.5]); shrek.turn(HEDGE, true);
        cam(g, { pos: [-18.2, 2.0, 18.6], look: g.aspect < 1 ? mix(up(HEDGE, 1.4), up(donkey.pos, 1.3), 0.6) : up(HEDGE, 1.4), fov: 50, dur: 3, to: { pos: [-19.4, 1.9, 18.4] } });
        await g.say('lost.7', { move: 'present' });
        shrek.turn(donkey, true); cover(g, shrek, 'close', { from: donkey }); await g.say('lost.8', { move: 'facepalm' });
      });
      off();
      // One more lap, for luck.
      donkey.follow(shrek, { side: -1.4, gap: 1.6 });
      g.toast('Lap five. Surely this time.');
      coinPath(g, [[-18, 0, 14], [-9, 0, 12], [-2, 0, 14], [3, 0, 28]], 4);
      await g.reach([-9, 0, 12], { text: 'Try the other way round', r: 3, keep: true });
      await g.reach([0.5, 0, 20], { text: 'Try the other way round', r: 3 });
    } },

    { id: 'sorry', title: 'Making Up', film: [1989, 2006], stage: 'forest', variant: 'day', async run(g) {
      landmarks(g);
      const [shrek, donkey] = duo(g, [1, 0, 20, N], { control: 'none' });
      donkey.leader = null; donkey.place([-1.9, 0, 19.5]); face(shrek, donkey); g.music('comedy', { level: 0.3 });
      await g.cinema(async () => {
        await g.talk(L('sorry', 1, 2), { shots: ['close', 'ots'] });
        g.music('tender', { level: 0.3 }); donkey.emote('sad');
        await g.talk(['sorry.3'], { shots: ['close'] });
        await g.choose([{ text: 'Apologise', value: 'sorry' }, { text: 'Grumble, then apologise', value: 'grumble' }], { prompt: 'Donkey looks hurt' }).then(async v => { if (v === 'grumble') { shrek.play('huff'); await g.wait(1); } });
        await g.talk(['sorry.4', 'sorry.5'], { shots: ['two', 'close'] });
        donkey.emote('smile'); await g.talk(['sorry.6'], { shots: ['medium'] });
      });
      g.setControl('free'); donkey.follow(shrek, { side: 1.5, gap: 1.5 });
      g.abilities('stroll');
      coinPath(g, [[0, 0, 18], [-1.5, 0, 12]], 5);
      await g.reach([-1.5, 0, 11], { text: 'Walk on together', r: 2.5 });
    } },

    { id: 'purr', title: 'Something Purring', film: [2006, 2040], stage: 'forest', variant: 'day', async run(g) {
      const [shrek, donkey] = duo(g, [-1.5, 0, 13, N], { kit: 'stroll' });
      const puss = g.spawn('puss', 'puss:cape', 'perch', { mode: 'fixed', pose: 'crouch', fx: { shadow: 0.8 } });
      g.music('tension', { level: 0.3 });
      await g.cinema(async () => {
        donkey.leader = null; donkey.place([0.3, 0, 13.5, N]); shrek.walk([-0.8, 0, 8]); donkey.walk([1, 0, 8.5]);
        cam(g, { pos: [8.3, 6.9, -6.2], look: shrek, fov: 34, track: true, dur: 3.5, to: { pos: [8.0, 6.8, -5.9], fov: 30 } });
        g.sound('purr'); await g.wait(3);
      });
      donkey.follow(shrek, { side: 1.6, gap: 1.2 });
      const B = banter(g); B.add(L('purr', 1, 4));
      let pt = 0; const stop = g.every(dt => { if ((pt -= dt) <= 0) { pt = 2.5; g.sound('purr', { vol: 0.5 }); } });
      await g.reach([0, 0, 3], { text: 'Keep walking', r: 2.5 });
      await B.flush(14); stop(); B.stop();
      const drop = [1.5, 0, -1.5];
      await g.cinema(async () => {
        donkey.leader = null;
        shrek.place([-0.6, 0, 2.5, N]); donkey.place([1.8, 0, 3.4, N]);
        g.music('none', { fade: 0.1 });
        cam(g, { pos: [0.6, 0.35, -4.2], look: [0.6, 1.3, 2.5], fov: 50 });
        puss.effect('shadow', 0); puss.idle('idle'); g.sound('whoosh_heavy');
        await g.arc(puss, drop, 0.6, { height: 1.5, land: true }); puss.turn(shrek, true); puss.play('land_hard');
        g.fx('land_dust', { pos: puss.pos }); g.sound('land_hard'); g.shake(0.3); g.music('swashbuckle', { level: 0.6 });
        shrek.play('startle'); donkey.play('startle'); face(shrek, puss); donkey.turn(puss);
        cam(g, { pos: puss.at(0.5, 0.4, 1.7), look: puss.at(0, 0.42, 0), fov: 40, on: puss });
        await g.say('purr.5');
        await g.talk(['purr.6'], { shots: ['close'] });
        g.cam.frame(puss, 'full', { from: shrek, dur: 2.5, zoom: 1.25 }); puss.play('flourish'); g.sound('cloth');
        await g.wait(0.4); puss.wear('boots'); g.fx('smoke_puff', { pos: puss.chest, scale: 0.4 }); puss.hold('rapier'); g.sound('sword_draw'); await g.wait(1);
        await g.talk(['purr.7'], { shots: ['close'] });
        shrek.place(mix(shrek.pos, puss.pos, 0.3)); shrek.turn(puss, true); await g.talk(['purr.8'], { shots: ['low'] });
      });
    } },

    { id: 'claws', title: 'Claws!', film: [2040, 2065], stage: 'forest', variant: 'day', async run(g) {
      const shrek = g.hero('shrek', [0, 0, 1, N], { control: 'none' }), donkey = g.spawn('donkey', [3, 0, 3.5, N]), puss = g.spawn('puss', [0.3, 0, -1.5, S]);
      g.music('fight', { level: 0.8 });
      cam(g, { pos: [4.2, 1.5, -1.2], look: [0.3, 1.3, 0.6], fov: 40 });
      // Spots on Shrek's body, each facing inward: [r, u, f, yaw].
      const spots = [[0, 0.95, 0.62, Math.PI], [-0.5, 1.5, 0.0, -Math.PI / 2], [0, 2.05, -0.05, 0], [0.5, 1.5, 0.0, Math.PI / 2], [0, 1.05, -0.48, 0]];
      const cling = s => { puss.mount.seat = s.slice(0, 3); puss.mount.yaw = s[3]; puss.data.climb = 1; };
      await hop(g, puss, shrek.at(0, 0.95, 0.62), { move: 'pounce', dur: 0.45, height: 0.6, stay: true, sound: 'hiss' });
      puss.ride(shrek, spots[0].slice(0, 3), { pose: 'climb', yaw: Math.PI }); puss.data.climb = 1;
      shrek.idle('panic'); shrek.emote('pain'); g.fx('claw_marks', { pos: shrek.chest }); g.sound('claw'); g.shake(0.4);
      const B = banter(g); B.add('claws.1');
      g.cam.drive((c, dt) => { const a = 2.2 + g.time * 0.25; c.pos = [shrek.pos[0] + Math.sin(a) * 4.2, 1.9, shrek.pos[2] + Math.cos(a) * 4.2]; c.look = up(shrek.pos, 1.45); c.fov = 45; });
      await wiggle(g, { text: 'Shake him off! Wiggle {move}', bar: 'Shake', sound: 'whoosh', onShake: (s, n) => {
        cling(spots[n % spots.length]); puss.idle(n % spots.length === 2 ? 'crouch' : 'climb'); shrek.yaw += s * 0.5;
        if (n % 3 === 0) { g.fx('claw_marks', { pos: puss.pos }); g.sound('claw', { vol: 0.6, rate: 0.9 + (n % 4) * 0.1 }); g.shake(0.15); }
      } });
      shrek.wear('torn'); g.sound('cloth'); puss.show(false); B.add('claws.2');
      await g.timing({ kind: 'mash', label: 'Get it out of your shirt!', count: 10, window: 3, onMiss: () => g.sound('meow') });
      await B.flush(3);
      // Now Donkey lends a hoof.
      puss.show(); cling([0, 0.75, 0.62, Math.PI]); puss.idle('climb');
      shrek.place([0, 0, 0, S]); donkey.place([5, 0, 6]); donkey.turn(shrek, true);
      take(g, donkey, { kit: 'walk', speed: 0.6 }); g.banner('Play as Donkey', 'Lend a hoof', 2);
      B.add('claws.3');
      await g.reach([0, 0, 1.8], { text: 'Help Shrek!', r: 1.6 });
      donkey.place([0, 0, 1.75, S]);
      cam(g, { pos: [4.4, 1.5, 1.6], look: [0, 1.15, 0.9], fov: 45 });
      await g.timing({ action: 'act', label: 'Kick the cat!', window: 2.2, slow: 0.4 });
      await g.cinema(async () => {
        delete puss.data.climb; puss.dismount([2, 0, -2]); hop(g, puss, [3, 0, -3], { move: 'flip', dur: 0.6, height: 1.5 });
        donkey.play('buck'); await g.wait(0.35);
        bonk(g, shrek, { fx: 'hit_heavy', sound: 'kick_heavy', shake: 0.6, stop: 0.12 }); g.music('none', { fade: 0.1 });
        shrek.idle('idle'); shrek.play('hit_gut', { dur: 1.2 }); donkey.place([1.6, 0, 2.4]); donkey.turn(shrek, true); cover(g, shrek, 'medium', { angle: 0.5 }); await g.say('claws.4');
        shrek.play('collapse'); g.sound('body_fall'); await g.wait(1);
        donkey.place([2.2, 0, 2.6]); donkey.turn(shrek, true); await g.talk(['claws.5'], { shots: ['close'] });
        g.cam.frame(shrek, 'close', { zoom: 1.3 }); await g.say('claws.6');
      });
    } },

    { id: 'duel', title: 'Puss in Boots', film: [2065, 2079], stage: 'forest', variant: 'day', async run(g) {
      const shrek = g.hero('shrek:torn', [-1, 0, 1, 2.4], { control: 'none', cam: { dist: 6, pitch: -0.3 } }), donkey = g.spawn('donkey', [-6, 0, 7, 2.4]), puss = g.spawn('puss', [3, 0, -2, 2.4], { held: { hand_r: 'rapier' } });
      g.music('swashbuckle', { level: 0.6 });
      const bark = [7.75, 1.3, -7.75], carveAt = [7.2, 0, -7.2];
      await g.cinema(async () => {
        cam(g, { pos: [1, 1.2, -6], look: puss, fov: 45, track: true });
        g.say('duel.1', { wait: false });
        await hop(g, puss, carveAt, { move: 'flip', dur: 0.9, height: 2 });
        // He springs up the trunk to carve at eye level.
        const air = [7.3, 1.15, -7.3]; puss.turn(bark, true);
        cam(g, { pos: [7.9, 1.6, -4.9], look: [7.5, 1.55, -7.5], fov: 45 });
        puss.play('jump', { dur: 0.3 }); await g.arc(puss, air, 0.3, { height: 0.3, stay: true, face: false }); puss.mode = 'fixed'; puss.play('carve', { dur: 0.9 });
        for (let i = 0; i < 3; i++) { g.sound('sword_swing', { rate: 1.2 + i * 0.1 }); g.fx('splinters', { pos: up(bark, 0.3), scale: 0.4 }); await g.wait(0.3); }
        prop(g, 'carve', 'carving', [...bark, yawTo([9, 0, -9], [0, 0, 0])], { size: [0.6, 0.8, 0.05] });
        await g.arc(puss, [6.6, 0, -6.6], 0.3, { height: 0.2, land: true }); puss.mode = 'ground';
        await g.wait(0.5);
        puss.place([4, 0, -3.5]); face(shrek, puss);
        g.cam.frame(puss, 'low', { from: shrek }); puss.play('pose_hero'); await g.say('duel.2'); puss.stopMove();
        g.cam.frame(shrek, 'low', { from: puss, zoom: 1.3 }); await g.say('duel.3', { move: 'roar' });
      });
      if (!g.thing('carve')) prop(g, 'carve', 'carving', [...bark, yawTo([9, 0, -9], [0, 0, 0])], { size: [0.6, 0.8, 0.05] });
      donkey.turn(shrek); donkey.idle('cheer_loop');
      coinRing(g, [0, 0, 0], 7, 10);
      g.setControl('free');
      await duel(g, shrek, puss, donkey);
      g.slowmo(0.3, 0.6); g.sound('slow_in'); cheer(g, 300);
      await g.wait(0.8);
    } },

    { id: 'hairball', title: 'The Final Blow', film: [2079, 2101], stage: 'forest', variant: 'day', async run(g) {
      const shrek = g.hero('shrek:torn', [0, 0, 2.5, N], { control: 'none' }), donkey = g.spawn('donkey', [-2, 0, 3, N]), puss = g.spawn('puss', [0, 0, -1.5, S], { held: { hand_r: 'rapier' } });
      prop(g, 'carve', 'carving', [7.75, 1.3, -7.75, yawTo([9, 0, -9], [0, 0, 0])], { size: [0.6, 0.8, 0.05] });
      shrek.idle('fight_idle'); g.music('swashbuckle', { level: 1 });
      await g.cinema(async () => {
        cam(g, { pos: [0.5, 0.35, 0.5], look: up(puss.pos, 0.42), fov: 42, dur: 2, to: { pos: [0.4, 0.35, 0.1] } });
        puss.play('windup_heavy', { dur: 1.5, hold: true }); await g.say('hairball.1');
        g.music('none', { fade: 0.05 }); g.sound('record_scratch'); puss.stopMove(); puss.hold(null);
      });
      cam(g, { pos: [1.1, 0.6, 0.1], look: up(puss.pos, 0.4), fov: 40 });
      // The audience winces along.
      for (let i = 0; i < 3; i++) {
        puss.play('hairball', { dur: 1.6 }); g.sound('hairball', { at: puss, rate: 1 + i * 0.08 });
        if (i === 0) g.say('hairball.2', { wait: false });
        await g.timing({ action: 'act', label: ['Wince', 'Look away', 'Try not to gag'][i], window: 1.8, retry: false });
        shrek.emote('disgust'); donkey.emote('disgust'); shrek.play('recoil');
      }
      await g.cinema(async () => {
        const f = prop(g, 'furball', 'furball', puss.at(0, 0.3, 0.3), { size: [0.15, 0.12, 0.15] });
        await g.arc(f, puss.at(0, 0, 0.7), 0.4, { height: 0.2 }); g.sound('splat'); g.fx('dust', { pos: f.pos, scale: 0.3 });
        await g.wait(0.8); g.cam.frame(puss, 'close', { from: shrek }); await g.say('hairball.3');
        cam(g, { pos: [0.6, 1.5, -2.2], look: [-1, 1.4, 2.7], fov: 38, on: [shrek, donkey] }); await g.say('hairball.4');
        g.music('comedy', { level: 0.4 }); await g.wait(0.6);
      });
    } },
  ],
});
