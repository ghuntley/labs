import lines from './lines/royal-duties.js';
import { chapter, staged, sit, lie, stand, fly, react, idle, circle, prop, breakables, bonk, thud, chat, hush, shot, move, line, convo, intro, fix, unfix, beat, mustQte, go, extra, note, trail, end, easeIn, easeOut, N, S, E, W } from './lib/kit.js';
import { herd, timing, charge, calls } from './lib/games.js';

const DRONKS = ['coco', 'peanut', 'bananas', 'coco', 'peanut', 'bananas'];

export default chapter({
  id: 'royal-duties', lines, cast: ['shrek', 'shrek:nightshirt', 'fiona', 'fiona:nightgown', 'donkey', 'puss', 'dronkey', 'knight:squire', 'knight', 'townsman:old'],
  fx: ['flame_puff', 'explosion', 'splash'],
  beats: [
    { id: 'morning', title: 'Good Morning', film: [227, 270], set: 'c-bedroom', async run(g) {
      const sh = lie(g.hero('shrek:nightshirt', 'bedL', { cam: { dist: 4.6 } }), 0.8); sh.emote('sleep');
      const fi = lie(g.spawn('fiona:nightgown', 'bedR'), 0.8); fi.emote('sleep');
      g.music('fairytale', { level: 0.4 }); g.emit('dust_motes', { pos: [-4, 2, 0], size: [5, 3, 6] });
      await intro(g, 'intro.1', { pos: [-9.5, 2.6, -1], look: [-40, 5, -2], to: { pos: [-3, 2.6, -0.5], look: [0, 1.2, -4.5] }, fov: 55 }, { pad: 1.5 });
      await mustQte(g, 'Wake up', { action: 'use' });
      await g.scene(async () => {
        sh.emote('smile'); fi.emote('smile'); g.sfx('cloth');
        sh.pose('sit'); fi.pose('sit'); sh.data.seat = fi.data.seat = 0.55;
        shot(g, [0.4, 2.3, -1.2], [0, 1.5, -4.9], { fov: 42 });
        const two = (a, d = 0) => shot(g, [a.pos[0] * 0.2 + d, 2.0, -2.6], a.eye, { fov: 36 });
        two(sh, 0.6); await line(g, 'wake.1', null, { to: fi });
        g.fx('stink', { pos: sh.at(0, 1.5, 0.5) });
        two(fi, -0.6); await line(g, 'wake.2', null, { to: sh });
        shot(g, [0.3, 2.2, -1.6], [0, 1.5, -4.9], { fov: 40 }); await line(g, 'wake.3', null, { to: fi });
        g.sfx('door_slam'); g.prop('doors').to({ state: 1 }, 0.3, easeOut); g.music('mischief', { level: 0.7 });
      });
      const dk = g.spawn('donkey', 'outside');
      const ds = DRONKS.map((c, i) => fly(g, 'd' + i, 'dronkey:' + c, [10 + (i % 3), 1.5 + (i % 2), 1.5 + (i % 3) * 0.5, W], { base: 'fly' }));
      await g.scene(async () => {
        shot(g, [2, 2, 4.5], [7, 1.4, 2], { fov: 50 });
        dk.run([4, 0, 1.5], { speed: 5 });
        const stops = ds.map((d, i) => circle(g, d, [0, 0, -4.5], 1.6 + (i % 3) * 0.5, { up: 1.8 + (i % 2) * 0.6, speed: 2.2, phase: i }));
        g.sfx('wings'); g.sfx('roar_small');
        await g.say('raid.1');
        shot(g, [2.5, 2.8, -0.5], [0, 1.6, -4.8], { fov: 50 });
        sh.pose('cower'); sh.pos[1] = 0.8;
        await g.say('raid.2');
        stops.forEach(s => s());
      });
      stand(sh); sh.place([0, 0, -1.8, S]); g.cam.follow({ dist: 4.6, snap: true });
      const homes = [[-5, 1.3, -3], [5, 1.4, -4], [-4, 1.2, 3], [4.5, 1.5, 1], [0, 1.3, 4.5], [-6, 1.4, 0]];
      ds.forEach((d, i) => { d.mode = 'fly'; d.base = 'hover'; d.go(homes[i], { speed: 6 }).then(() => {}); });
      await beat(g, 0.8); ds.forEach((d, i) => d.place(homes[i]));
      chat(g, 'raid.3');
      breakables(g, [[-6.8, 0, 4.5], [6.8, 0, -1], [-1.5, 0, 6.2]], 'c-vase', { size: [0.5, 0.8, 0.5], mat: 'glass', breakSfx: 'pottery_break' });
      g.secret('corner', 'secret');
      await herd(g, { text: 'Shoo the Dronkeys out of the bedroom', hint: 'Get close and press {attack} to shoo', actors: ds, swat: 'Shoo', anim: 'shove', flee: 2.6, fleeR: 3.5, area: [-6.5, -5.5, 6.5, 5.5], count: 'Shooed', sfx: 'squeak', reach: 1.6,
        onGet(g, d, i) { d.base = 'fly'; g.fx('flame_puff', { pos: d.chest, scale: 0.6 }); g.fx('hearts', { pos: d.top, scale: 0.5 }); if (i === 2) g.toast('They think this is a game.'); d.go([[7, 2, 2], [13, 2.5, 2]], { speed: 9 }).then(() => d.remove()); } });
      sh.place([0.6, 0, 0.6, 1.1]); dk.place([3.2, 0, 1.4, -1.9]);
      await convo(g, ['raid.4', 'raid.5'], { kinds: ['medium'] });
    } },

    { id: 'schedule', title: 'The Royal Calendar', film: [270, 291], set: 'c-bedroom', async run(g) {
      g.prop('doors').set({ state: 1 });
      const sh = g.hero('shrek:nightshirt', [-1, 0, -1.5, 0.6]);
      const fi = sit(g.spawn('fiona:nightgown', 'bedR'), 0.55);
      const dk = g.spawn('donkey', [2.5, 0, 0.5, -2.2]);
      const pu = g.spawn('puss', [6, 0, 2, W], { held: 'scroll' });
      g.music('royal', { level: 0.4 });
      // little fires left behind
      const fires = [[-3, 0, -1], [3.5, 0, -2.5], [-2, 0, 3.5], [1.5, 0, 4.8], [-5.5, 0, 1.5]].map((p, i) => ({ p, o: prop(g, 'fire' + i, 'c-ember', p), e: g.emit('fire', { pos: [p[0], 0.02, p[2]], scale: 0.7, light: 0.5 }) }));
      await g.useAll(Object.fromEntries(fires.map((f, i) => ['f' + i, { at: f.p, label: 'Stamp out' }])), { text: 'Stamp out the Dronkeys\' little fires', count: 'Fires', each: async k => { const f = fires[+k[1]]; sh.anim('stomp'); await g.wait(0.35); g.sfx('thud'); g.fx('smoke_puff', { pos: f.p }); f.o.remove(); f.e.stop(); g.shake(0.15); } });
      await g.scene(async () => {
        sh.place([-0.7, 0, -4.6, S]); sit(sh, 0.55);
        await g.leap(pu, [0.2, 0.82, -3.4, N + 0.4], 0.7, { arc: 1, clip: 'jump', stay: true }); pu.turn(sh, true);
        shot(g, [2.8, 2.4, -1.5], [-0.3, 1.5, -4.2], { fov: 45 });
        note(g, 'Today\'s Royal Duties', '9:00 Knighting\n11:00 Ship launch\n1:00 Waving\n3:00 More waving\n8:00 Grand ball', 0);
        await g.say('plan.1'); g.screen(null);
        shot(g, [0.6, 2.0, -2.4], sh.eye, { fov: 36 }); await line(g, 'plan.2', null, { to: pu });
        lie(sh, 0.8); sh.emote('sleep'); g.sfx('snore'); g.fx('zzz', { pos: sh.eye });
        await dk.run([-2.7, 0, -3.8, E], { speed: 6 });
        shot(g, [-0.5, 2.2, -1.2], dk, { fov: 40 }); await line(g, 'plan.3', null, { to: sh });
      });
      sh.place([-0.7, 0, -4.6, S]); dk.place([-2.7, 0, -3.8, E]);
      fix(g, [-4.5, 3, 0], [-1.2, 1.2, -4.2]);
      await g.game('tug', { text: 'Keep hold of the blanket!', label: 'Hold on', rival: dk, pose: false, dur: 6, pull: 0.16, quiet: true, onStep(g, i, ok) { if (!ok || i % 6 === 0) g.sfx('cloth'); } });
      await g.scene(async () => {
        const bl = prop(g, 'blanket', 'c-blanket', [-0.7, 0.9, -4.4], { data: { color: '#d8a83a', w: 0.8, h: 0.25, d: 1 } });
        g.sfx('whoosh'); await g.leap(bl, [-4.5, 0, -1], 0.6, { arc: 1.5, spin: 1 });
        dk.place([-3.0, 0, -2.6, 2.2]); dk.anim('recoil'); dk.emote('disgust');
        shot(g, [-4.6, 1.7, -0.6], [-2.9, 1.25, -2.9], { fov: 42 }); await line(g, 'plan.4', null, { to: sh });
        sh.emote('bored'); shot(g, [-0.4, 2.6, -3.6], sh.eye, { fov: 38 }); await beat(g, 1.2);
        await g.fadeOut(0.5);
      });
    } },

    { id: 'knighting', title: 'Arise, Sir Knight', film: [291, 318], set: 'c-hall', async run(g) {
      const sh = g.hero('shrek', 'start', { walkOnly: false });
      const sq = g.spawn('squire', 'knight:squire', 'squire', { base: 'kneel', face: 'sheepish', name: 'Squire' });
      const fi = g.spawn('fiona', 'fiona'), dk = g.spawn('donkey', 'donkey'), pu = g.spawn('puss', 'puss', { held: 'sword' });
      const guards = g.extras('g', 'knight', [[-6, 0, -8, 0.4], [6, 0, -8, -0.4], [-3, 0, 20, 0.3], [3, 0, 20, -0.3]], { held: 'halberd' });
      g.music('pomp', { level: 0.7 }); g.sfx('fanfare');
      await g.scene(async () => {
        g.screen({ kind: 'card', text: 'Shrek the Third', sub: 'Royal duties, day one' });
        await move(g, [0, 9, -12], [0, 4, 22], [0, 10, -26], g.dur(5, 0.2), { look2: [0, 2, 0], fov: 55 });
        g.screen(null);
      });
      trail(g, [[0, 0, 15], [0, 0, -6]], 8);
      extra(g, guards[2], 'Nod regally', async () => { sh.anim('nod'); guards[2].anim('bow'); g.toast('Very kingly.'); });
      let bowed = 0;
      const wave = g.every(() => { if (g.free && sh.pos[2] < 10 - bowed * 7 && bowed < 3) { bowed++; g.sfx('applause', { vol: 0.4 }); g.call('crowd', 'cheer'); g.after(1.5, () => g.call('crowd', 'idle')); } });
      await go(g, [0, 0, 4], 'Walk down the aisle to the ceremony', { r: 2 });
      wave(); g.call('crowd', 'idle');
      // The royal wave, as rehearsed.
      sh.place([0, 0, 4, N]); g.toast('The court expects a royal wave.');
      fix(g, [2.6, 2.4, -0.6], [0, 1.5, 4], { fov: 48 });
      await calls(g, { text: 'Greet your adoring subjects', labels: { attack: 'Wave', jump: 'Bow', heavy: 'Smile' },
        calls: [{ a: 'attack', text: 'Wave to the left!', clip: 'wave' }, { a: 'jump', text: 'A gracious bow!', clip: 'bow' }, { a: 'heavy', text: 'Show them those teeth!', clip: 'pose_hero' }, { a: 'attack', text: 'Wave to the right!', clip: 'wave' }],
        onStep(g, i, ok, c) { if (ok) { sh.anim(c.clip); g.call('crowd', 'cheer'); g.sfx('applause', { vol: 0.5 }); g.after(1, () => g.call('crowd', 'idle')); } else { sh.anim(i % 2 ? 'burp' : 'shrug'); g.sfx(i % 2 ? 'burp' : 'gasp', { vol: 0.6 }); } } });
      unfix(g, { yaw: N });
      await go(g, 'knight', 'Climb the steps to the ceremony', { r: 1.2 });
      await g.scene(async () => {
        sh.place('knight');
        await line(g, 'knight.1', 'medium', { to: sh });
        pu.anim('slash'); await beat(g, 0.5);
        sh.hold('greatsword'); sh.anim('draw'); g.sfx('sword_draw');
        await line(g, 'knight.2', 'close', { to: sh });
      });
      fix(g, [4.8, 3.8, -15.6], [0, 2.7, -18.1], { fov: 45, keep: [sh, sq] });
      await staged(g, 'balance', { text: 'Steady the enormous sword', dur: 7, label: 'Sword control', drift: 0.7,
        onTick(g, s) { sh.roll = (s.v - 0.5) * 0.35; sq.emote(s.ok ? 'sheepish' : 'fear'); },
        onStep(g, i, ok) { if (!ok) { g.fx('sweat', { pos: sq.top }); g.sfx('gasp', { vol: 0.4 }); } } });
      sh.roll = 0;
      chat(g, 'knight.3');
      await timing(g, { text: 'Tap each shoulder. Gently.', rounds: 2, label: 'Gently does it', button: 'Tap', onStep(g, i, ok) { sh.anim('knight', { dur: 0.8 }); g.after(0.4, () => { g.sfx(ok ? 'clink' : 'clang'); g.fx('sparkle', { pos: sq.at(i ? 0.3 : -0.3, 1.1, 0) }); }); } });
      await hush(g);
      await g.scene(async () => {
        shot(g, [3.5, 3.2, -16], [0, 2.6, -18.3], { fov: 45 });
        sh.anim('overhead'); await g.wait(0.35);
        bonk(g, sq, { sfx: 'gong', shake: 0.5, clip: 'bonk' }); g.sfx('bonk'); g.fx('ko_stars', { pos: sq.top }); sq.effect('dizzy', 1);
        await g.say('knight.4');
        sq.anim('ko'); g.sfx('body_fall'); g.sfx('gasp'); g.music('none');
        react([fi, dk, pu], 'gasp', 'surprise'); pu.anim('facepalm');
        shot(g, [0, 3.5, -14], [0, 3, -19.5], { fov: 55 }); await beat(g, 1.2);
        sh.hold(null); sh.turn(0.4, true); await line(g, 'knight.5', 'medium', { anim: 'shrug', angle: 0.2 });
        g.sfx('cough', { vol: 0.5 }); await beat(g, 0.6);
      });
    } },

    { id: 'launch', title: 'Launching the Fleet', film: [318, 332], set: 'c-docks', async run(g) {
      const sh = g.hero('shrek', [0, 0, 12, S]);
      const ad = g.spawn('admiral', 'captain', 'admiral', { name: 'Admiral' });
      const fi = g.spawn('fiona', 'fiona'), dk = g.spawn('donkey', 'donkey'), pu = g.spawn('puss', 'puss');
      const ship = g.prop('ship');
      const crew = [0, 1, 2].map(i => { const a = g.spawn('sail' + i, 'townsman', [0, 0, 0]); a.attach(ship, [i - 1, 1.6, -11.5], { yaw: Math.PI, base: 'cheer' }); return a; });
      g.music('pomp'); g.call('crowd', 'cheer');
      trail(g, [[0, 0, 15], [0, 0, 30]], 6);
      breakables(g, [[-3, 0, 20], [3, 0, 24], [-5.5, 0, 30]], ['barrel', 'crate']);
      await go(g, [0, 0, 31], 'Join the christening at the end of the pier');
      g.call('crowd', 'idle');
      await g.scene(async () => {
        sh.place('launch'); move(g, [8, 3, 26], [5, 2.5, 29], [0, 3, 38], 4);
        await line(g, 'launch.1', 'medium', { to: sh });
        ad.anim('give'); sh.hold('champagne'); sh.anim('take');
      });
      // Warm-up throws at floating targets, then the real thing.
      const buoys = [[-8, 1, 44], [8, 2, 45], [-12, 4, 50], [12, 4, 49], [-9, 6, 47], [9, 6.5, 48]].map((p, i) => prop(g, 'buoy' + i, 'c-balloon', p, { scale: 2.2, size: [1.2, 1.5, 1.2], data: { color: ['#e83a3a', '#f0c030', '#3a8ae8', '#e86ab0'][i % 4] } }));
      sh.place([0, 0, 33, S]); ad.place([-4.5, 0, 30, 0.8]); fi.place([4.5, 0, 31, -0.8]); dk.place([5.5, 0, 29.5]); pu.place([-5.5, 0, 29]);
      await g.game('aim', { text: 'Warm up your throwing arm on the festival balloons', targets: buoys.map(b => ({ at: b, r: 0.09, move: [1, 0.6, 0] })), kind: 'apple', label: 'Toss', count: 'Popped', onStep(g, i, ok) { if (ok && buoys[i]) { g.sfx('pop'); g.fx('confetti', { pos: buoys[i].center }); buoys[i].remove(); } } });
      buoys.forEach(b => b.remove());
      await g.scene(async () => {
        sh.place([0, 0, 35.2, S]); shot(g, [7, 2.5, 31], [0, 1.8, 36.5], { fov: 50 });
        sh.anim('yawn');
        const l = g.say('launch.2'); await g.wait(1.2);
        sh.pose('push'); g.sfx('creak'); await l;
        crew.forEach(c => { c.base = 'hands_up'; });
        ship.to({ pos: [0, 0.8, 75] }, 5, easeIn); g.sfx('creak_tree'); g.fx('splash', { pos: [0, -2, 40], scale: 3 });
        sh.pose('idle'); sh.anim('stumble');
        await line(g, 'launch.3', 'medium');
      });
      fix(g, [3.6, 3.2, 28], [0, 2.6, 55], { fov: 55, keep: [sh, [0, 6, 62]], swing: false });
      const r = await charge(g, { text: 'Christen the ship from afar', label: 'Throwing power', button: 'Wind up', rounds: 2, sec: 1.6, onCharge(g, v) { sh.pitch = -v * 0.25; }, onStep(g, i) { if (i === 0) g.toast('Just a practice swing. Now for real!'); } });
      sh.pitch = 0;
      await g.scene(async () => {
        sh.anim('throw'); sh.hold(null); g.sfx('whoosh_heavy');
        const b = prop(g, 'champ', 'c-champagne', sh.at(0.3, 2, 0.5), { scale: 2 });
        const hitAt = [ship.pos[0], ship.pos[1] + 6, ship.pos[2] - 4];
        g.cam.shot({ pos: [6, 5, 30], look: b, fov: 50 });
        await g.leap(b, hitAt, r.won ? 1.1 : 1.5, { arc: 4, spin: 4 }); b.remove();
        g.sfx('glass_break'); g.fx('shatter', { pos: hitAt, scale: 2 }); await beat(g, 0.4);
        crew.forEach(c => { c.attach(null); c.mode = 'fixed'; g.leap(c, [c.pos[0] * 3 + 8, -2.5, c.pos[2]], 1.2, { arc: 4, stay: true }).then(() => { g.fx('splash', { pos: c.pos }); c.remove(); }); });
        shot(g, [30, 6, ship.pos[2] - 25], [0, 6, ship.pos[2]], { fov: 50 });
        g.sfx('explosion'); g.flash(0.5, [1, 0.7, 0.4]); g.shake(0.6);
        for (let i = 0; i < 4; i++) g.after(i * 0.25, () => g.fx('explosion', { pos: [g.rand.range(-3, 3), 4 + i * 4, ship.pos[2] + g.rand.range(-6, 8)], scale: 4 }));
        const fires = [[0, 2, 0], [0, 10, 2], [2, 3, -8], [-1, 8, 8]].map(o => g.emit('fire', { pos: [ship.pos[0] + o[0], ship.pos[1] + o[1], ship.pos[2] + o[2]], scale: 5, size: [5, 4, 5] }));
        const blazes = [[0, 1, 0], [1, 8, 2], [-1, 2, -9]].map((o, i) => prop(g, 'blaze' + i, 'c-blaze', [o[0], ship.pos[1] + o[1], ship.pos[2] + o[2]], { scale: 3.5 }));
        g.emit('smoke', { pos: [0, 14, ship.pos[2]], scale: 6 });
        await beat(g, 1.5);
        blazes.forEach(z => z.to({ pos: [z.pos[0], z.pos[1] - 12, z.pos[2]] }, 4)); fires.forEach(f => f.stop());
        g.sfx('splash_big'); ship.to({ pos: [0, -14, ship.pos[2] + 4], rot: [0.25, 0, 0.2] }, 5, easeIn);
        await beat(g, 2.5);
        g.music('none'); g.sfx('sad_trombone');
        fi.place([3.2, 0, 34.2, -0.6]); dk.place([2.6, 0, 31.2, -0.4]); sh.turn(dk, true);
        await line(g, 'launch.4', 'medium', { to: sh });
        g.call('crowd', 'hide');
        fi.anim('facepalm');
        await line(g, 'launch.5', 'close', { anim: 'shrug' });
        await end(g);
      });
    } },
  ],
});
