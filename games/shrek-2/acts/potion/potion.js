// Chapter 17: Happily Ever After.
import lines from './lines/potion.js';
import { label, npc, chapter, cam, cover, strike, L, T, N, S, E, W, rel, up, face, clear, prop, banter, pals, extras, note, coinPath, cutTo, offset, yawTo, mix, clamp } from './lib/kit.js';
import { eyes } from './lib/director.js';
import { charge, steady, roam, route, hazards } from './lib/games.js';
import { MUSHROOM, STORM } from './stages/farm.js';
import { room, inBed } from './lib/room.js';

// Shrek and Donkey square up in the glade, both opened a little toward the camera on the east side.
function marks(g) {
  const s = g.mark('shrek'), d = g.mark('donkey'), y = yawTo(s, d);
  return { s: [s[0], s[1], s[2], y + 0.3], d: [d[0], d[1], d[2], y + Math.PI - 0.4], p: rel(g, 'puss', 0, 0, 0, yawTo(g.mark('puss'), s) - 0.2) };
}
function glade(g, o = {}) {
  const M = marks(g);
  const shrek = g.hero('shrek', M.s, { control: 'none', held: { hand_r: 'potion' }, ...o });
  const donkey = npc(g, 'donkey', M.d), puss = npc(g, 'puss', M.p);
  donkey.lookAt(shrek); puss.lookAt(shrek); shrek.lookAt(donkey);
  return [shrek, donkey, puss];
}
const lowS = (g, s, o = {}) => g.cam.frame(s, 'low', { angle: 0.2, zoom: 1.1, ...o });
const highD = (g, d, o = {}) => g.cam.frame(d, 'medium', { angle: -0.1, zoom: 1.2, ...o });
function thunder(g, at, big = 1) { g.flash(0.5 * big, [0.8, 0.85, 1]); g.fx('lightning', { pos: at, scale: big }); g.sound('thunder', { vol: 0.6 + 0.4 * big }); g.shake(0.2 * big); }

function parlour(g) {
  const A = [-8.6, 0, -5.2, 1.15], B = [-8.6, 0, -2.8, 2.0];
  prop(g, 'chair1', 'armchair', A, { size: [1, 1.3, 1] }); prop(g, 'chair2', 'armchair', B, { size: [1, 1.3, 1] });
  prop(g, 'teatable', 'sidetable', [-9.4, 0, -4, 0], { size: [0.6, 0.6, 0.6], data: { h: 0.6 } });
  const sit = (who, at) => g.spawn(who, rel(g, at, 0, 0.1), { pose: 'sit', data: { seat: 0.48 } });
  const hal = sit('harold', A), lil = sit('lillian', B);
  return [hal, lil];
}

export default chapter({
  id: 'potion', lines, stages: ['pot-farm', 'pot-barn', 'palace-hall', 'fiona-room'], cast: ['shrek', 'donkey', 'puss', 'fiona', 'harold', 'lillian'], fx: ['sneeze', 'stink', 'lightning', 'rain', 'transform', 'magic_burst'],
  scenes: [
    { id: 'label', title: 'Read the Label', film: [2886, 2915], stage: 'pot-farm', async run(g) {
      const shrek = g.hero('shrek', 'start', { held: { hand_r: 'potion' } }); const [donkey, puss] = pals(g, shrek, ['donkey', 'puss']);
      g.music('adventure', { level: 0.3 });
      await g.cinema(async () => { shrek.walk([-0.5, 0, 7]); await cam(g, { pos: [12, 5, 18], look: [-1, 1.5, 8], fov: 45, dur: 3, to: { pos: [8, 3, 15] }, blur: 0 }); shrek.halt(); });
      coinPath(g, [[-1.5, 0, 10], [0.5, 0, 3]], 5);
      const off = extras(g, [['stump', 'Look inside the old stump', g => note(g, 'Carved inside the stump', 'A squirrel\'s hoard: forty acorns, one thimble and a tiny "Keep Out" sign.', 4), 'Squirrel hoard']]);
      await g.reach('center', { text: 'Find a quiet spot in the glade', r: 2.5 });
      off();
      await g.use(null, 'Read the label');
      await g.cinema(async () => {
        const M = marks(g); shrek.place(M.s); donkey.leader = puss.leader = null; donkey.place(M.d); puss.place(M.p);
        donkey.lookAt(shrek); puss.lookAt(shrek);
        // Shrek lifts the bottle to read it.
        shrek.play('present', { hold: true, fade: 0 }); shrek.lookAt(shrek.at(0.3, 1.4, 0.8));
        cam(g, { pos: shrek.at(1.0, 2.0, 3.3), look: shrek.at(0.1, g.aspect > 1 ? 1.95 : 1.7, 0.4), fov: 50, dur: 4, to: { fov: 47 }, blur: 0.6 });
        label(g, 'Happily Ever After', 'One draught for two sweethearts. Beauty most divine, guaranteed.*');
        await g.say('label.1'); g.overlay(null);
        shrek.stopMove(); shrek.lookAt(donkey);
        lowS(g, shrek); await g.say('label.2');
        highD(g, donkey); await g.say('label.3'); lowS(g, shrek); await g.say('label.4', { move: 'present' });
        highD(g, donkey); donkey.play('shake_head'); await g.say('label.5');
        lowS(g, shrek); await g.say('label.6', { move: 'shrug' });
        for (const a of [shrek, donkey, puss]) a.lookAt(null);
      });
    } },

    { id: 'taste', title: 'The Taste Test', film: [2915, 2962], stage: 'pot-farm', async run(g) {
      const [shrek, donkey, puss] = glade(g); g.music('comedy', { level: 0.3 });
      lowS(g, shrek);
      await g.use(null, 'Uncork and sniff');
      await g.cinema(async () => {
        g.sound('cork'); shrek.play('sniff'); await g.wait(1); shrek.play('sneeze'); await g.wait(0.6);
        g.fx('sneeze', { actor: shrek }); g.sound('sneeze'); g.shake(0.2); await g.wait(0.5);
        g.cam.frame(donkey, 'low', { from: shrek }); await g.say('taste.1');
        shrek.lookAt(puss); g.cam.frame(puss, 'medium', { from: shrek }); await g.say('taste.2', { move: 'bow' }); shrek.lookAt(donkey);
        highD(g, donkey); await g.say('taste.3');
      }, { keepCamera: true });
      // Both volunteers lunge for the bottle.
      for (const a of [shrek, donkey, puss]) a.lookAt(null);
      puss.place([-2.6, 0, 2.6]); donkey.place([-1.2, 0, 5.2]); shrek.place([1.8, 0, 1.6]);
      cam(g, { pos: [0.8, 2.8, 8.4], look: [-0.4, 1.0, 2.8], fov: 50, blur: 0 });
      await g.challenge('keepaway', { friends: [shrek, puss], holder: shrek, grabber: donkey, item: 'potion', passes: 4, label: 'Toss the bottle!', label2: 'Passes', text: 'Keep the bottle away from Donkey!', onPass: () => g.sound('bray', { at: donkey, vol: 0.4 }) });
      const M = marks(g);
      puss.hold(null); shrek.hold('potion'); puss.place(M.p); shrek.place(M.s); shrek.turn(M.d, true);
      // Donkey's muzzle meets the bottle in Shrek's outstretched hand.
      donkey.place(shrek.at(0.3, 0, 1.85)); donkey.turn(shrek.yaw + Math.PI, true); puss.turn(donkey, true);
      strike(shrek, 'give', 0.4); donkey.play('eat', { loop: true });
      cam(g, g.aspect < 1 ? { pos: shrek.at(-2.6, 2.0, 4.2), look: shrek.at(0.2, 1.2, 1.0), fov: 48 } : { pos: shrek.at(-4.2, 1.8, 1.3), look: shrek.at(0.2, 0.95, 1.1), fov: 52 });
      await steady(g, { text: 'Pour Donkey a sip. Keep it level with {move}', bar: 'Pour', goal: 'Sip', dur: 2.5, color: '#6ac8ff', slipSound: 'splash', onSlip: () => g.fx('potion_splash', { pos: shrek.at(0.3, 1.1, 0.8), scale: 0.3, color: '#40a0ff' }) });
      await g.cinema(async () => {
        g.sound('gulp'); donkey.effect('wet', 0.4); await g.wait(0.8);
        shrek.stopMove(); donkey.stopMove(); donkey.place(M.d); face(shrek, donkey);
        await g.talk(['taste.4', 'taste.5', 'taste.6'], { shots: ['ots', 'close', 'medium'] });
        donkey.effect('wet', 0); donkey.walk(M.d); shrek.turn(M.s[3], true);
        lowS(g, shrek, { dur: 3, push: 0.12 }); g.music('tender', { level: 0.4 });
        await g.say('taste.7', { move: 'toast' });
      });
    } },

    { id: 'drink', title: 'No Going Back', film: [2962, 3000], stage: 'pot-farm', async run(g) {
      const [shrek, donkey, puss] = glade(g); g.music('tension', { level: 0.4 });
      await g.cinema(async () => {
        for (const [a, b] of [[1, 2], [3, 4], [5, 6]]) { highD(g, donkey); await g.say('drink.' + a, { gap: 0.05 }); lowS(g, shrek); await g.say('drink.' + b, { gap: 0.1 }); }
        g.music('sorrow', { level: 0.5 }); await g.wait(0.8);
        shrek.lookAt(null); cover(g, shrek, 'close', { angle: 0.2, dur: 3, push: 0.12 }); await g.say('drink.7');
      }, { keepCamera: true });
      lowS(g, shrek, { zoom: 1.3 });
      let warned = false; strike(shrek, 'drink', 0.05);
      await charge(g, { text: 'Hold {act} to drink the potion', label: 'Drink', bar: 'Happily Ever After', rate: 0.4, sound: 'heartbeat',
        update: v => { if (shrek.move) shrek.move.t = shrek.move.dur * (0.05 + v * 0.2); g.grade({ vignette: v * 0.6, magic: v * 0.3 }); if (v > 0.3 && !warned) { warned = true; g.say('drink.8', { wait: false }); } } });
      await g.cinema(async () => {
        g.grade({ vignette: 0, magic: 0 }); g.music('none', { fade: 0.3 });
        shrek.play('drink', { from: shrek.move?.t || 0 }); g.sound('gulp'); g.after(0.6, () => g.sound('gulp')); await g.wait(1.6); shrek.hold(null);
        // One drop falls on a mushroom.
        const m = [MUSHROOM[0], 0.35, MUSHROOM[1]];
        cam(g, { pos: [m[0] + 0.8, 0.3, m[2] + 0.9], look: m, fov: 35, blur: 0.7 });
        const d = prop(g, 'drop', 'gem', up(m, 1.5), { size: [0.05, 0.05, 0.05], scale: 0.15, data: { color: '#40a0ff' } });
        await d.to({ pos: m }, 0.7, 'in'); d.remove(); g.fx('potion_splash', { pos: m, scale: 0.2, color: '#40a0ff' }); g.sound('bubble_pop', { vol: 0.4 });
        await g.wait(0.6);
        cover(g, shrek, 'close', { angle: 0.2 }); shrek.emote('focus'); await g.wait(1.5);
        lowS(g, shrek); await g.wait(0.6); g.sound('fart'); g.fx('stink', { pos: shrek.at(0, 0.8, -0.6) }); shrek.play('fart'); await g.wait(1.2);
        shrek.walk([[0.2, 0, -3], 'away']);
        cam(g, { pos: [-3.5, 0.9, 6.5], look: [0.5, 1.2, -1], fov: 45 }); await g.wait(1.2);
        highD(g, donkey); await g.say('drink.9'); face(donkey, puss); donkey.lookAt(puss); puss.lookAt(donkey);
        g.cam.frame(puss, 'medium', { from: donkey }); await g.say('drink.10', { move: 'shrug' });
      });
    } },

    { id: 'storm', title: 'Storm Warning', film: [3000, 3050], stage: 'pot-farm', async run(g) {
      const shrek = g.hero('shrek', [3.6, 0, -6.2, 2.4], { control: 'none', face: 'sad' }), donkey = g.spawn('donkey', [0.6, 0, -4.6, 2.2]), puss = g.spawn('puss', [-0.6, 0, -6.4, 2.0]);
      g.music('sorrow', { level: 0.4 });
      await g.cinema(async () => {
        g.light('overcast', {}, 4); g.cam.frame(shrek, 'medium', { dur: 5, push: 0.1 }); await g.say('drink.11');
        g.light('storm', STORM, 3); thunder(g, [30, 0, -60]); g.music('tension', { level: 0.7 });
        donkey.emote('fear'); g.cam.frame(donkey, 'medium'); await g.say('storm.1');
        g.emit('rain'); g.ambience('storm'); [shrek, donkey, puss].forEach(a => a.effect('wet', 1));
        donkey.idle('panic'); cam(g, { pos: [2.2, 1.7, -10.2], look: [1.8, 1.3, -5.6], fov: 50 }); await g.say('storm.2');
        shrek.turn(donkey, true); await g.talk(['storm.3', 'storm.4'], { shots: ['medium', 'close'] }); donkey.idle('idle'); donkey.emote('neutral');
        // Behind their backs.
        const m = g.prop('mushroom'), mp = up(m.pos, 0.35);
        cam(g, { pos: [mp[0] + 1.3, 0.6, mp[2] + 1.5], look: mp, fov: 40, blur: 0.6 });
        g.fx('transform', { pos: mp, scale: 0.4, color: '#a080ff' }); g.sound('transform', { vol: 0.7 });
        await g.tween(1.2, u => { m.rot[1] = u * 25; m.state = u * 0.5; });
        g.flash(0.7, [0.7, 0.6, 1]); m.set({ state: 1 }); g.fx('magic_burst', { pos: mp, color: '#ff60c0', scale: 0.5 }); await g.wait(1.6);
      });
      shrek.emote('neutral'); g.setControl('free'); g.abilities('run');
      donkey.follow(shrek, { gap: 2.2 }); puss.follow(shrek, { gap: 1.6 });
      coinPath(g, [[3, 0, -10], 'track1', 'track2', 'yard', 'door'], 5);
      // Falling branches in the gale.
      const H = hazards(g, { gap: 1.8, r: 1.6, warn: 1.2, lives: 5, lead: 0.9, showLives: false, color: '#ffd040', fill: 'rgba(255,200,60,0.3)',
        onWarn: h => { h.b = prop(g, 'br' + H.n, 'branch', up(h.pos, 12), { size: [2.5, 0.4, 0.6] }); g.sound('wood_break', { pos: h.pos, vol: 0.4 }); },
        onFly: (h, u) => { h.b.pos = up(h.pos, 12 * (1 - u * u)); h.b.rot[2] = u * 3; },
        onLand: (h, hit) => { h.b.pos = [...h.pos]; h.b.rot[2] = 0; g.fx('splinters', { pos: h.pos }); g.fx('leaves', { pos: h.pos }); g.sound(hit ? 'bonk' : 'impact_wood', { pos: h.pos }); if (hit) g.score(-50); },
        onOut: H => { H.lives = 5; } });
      let tt = 3; const stop = g.every(dt => { if ((tt -= dt) <= 0) { tt = g.rand.range(4, 7); thunder(g, [g.rand.range(-60, 60), 0, -110], 0.7); } });
      await route(g, ['track1', 'track2', 'yard'], 'Find shelter from the storm', { r: 4 });
      H.stop(); stop(); g.feat(1 - (H.hits || 0) * 0.25);
      await g.use('door', 'Force the barn door', { text: 'Get inside the old barn', r: 3 });
      shrek.place(rel(g, 'door', 0, 0.45)); shrek.idle('push'); g.setControl('none');
      cam(g, { pos: shrek.at(3.2, 1.8, -2.6), look: shrek.at(0, 1.5, 0.6), fov: 50 });
      await g.timing({ kind: 'mash', label: 'Heave!', count: 7, window: 2.5 });
      shrek.idle('idle'); shrek.play('shove');
      g.sound('door_creak'); await g.prop('barn_door').to({ state: 1 }, 0.8); await g.fadeOut(0.5);
    } },

    { id: 'barn', title: 'Shelter', film: [3050, 3102], stage: 'pot-barn', variant: 'storm', async run(g) {
      const shrek = g.hero('shrek', 'door', { control: 'none', fx: { wet: 1 }, cam: { dist: 3.6 } });
      const donkey = npc(g, 'donkey', 'donkey', { fx: { wet: 1 } }), puss = npc(g, 'puss', 'puss', { fx: { wet: 1 } });
      g.music('lonely', { level: 0.4 });
      await g.cinema(async () => {
        cam(g, { pos: [-0.5, 2.1, 5.6], look: [-10, 6, 80], fov: 40, dur: 3, to: { pos: [-0.6, 2.1, 6.2] } }); await g.wait(2.2);
        cam(g, { pos: [-0.3, 2.0, 10.4], look: up(eyes(shrek), -0.2), fov: 38, on: shrek }); shrek.play('sigh'); await g.wait(1.2);
        shrek.place([0.4, 0, 6.0]); donkey.place([1.2, 0, 2.8]); face(shrek, donkey); puss.turn(shrek, true); donkey.play('shake_off'); g.fx('splash', { pos: donkey.chest, scale: 0.6 });
        cover(g, donkey, 'medium', { from: shrek, side: -1, zoom: 1.15 });
        await g.say('barn.1'); await g.talk(L('barn', 2, 3), { shots: ['medium', 'close'] });
        cam(g, { pos: [-2.4, 1.7, 4.6], look: up(donkey.pos, 0.7), fov: 48 });
        donkey.play('collapse'); await g.wait(0.6); g.sound('body_fall'); await g.wait(0.8); donkey.stopMove(); donkey.idle('sleep');
      });
      g.setControl('free'); g.abilities('stroll');
      await g.use(donkey, 'Check on Donkey', { text: 'Check on Donkey', r: 2.4 });
      await g.cinema(async () => {
        shrek.place([-0.7, 0, 3.8]); shrek.turn(donkey, true); shrek.lookAt(up(donkey.pos, 0.3));
        puss.place([0.9, 0, 1.2]); puss.turn(shrek, true);
        cam(g, { pos: [2.8, 2.8, 4.4], look: mix(eyes(shrek), donkey.pos, 0.5), fov: 60 }); await g.say('barn.4');
        shrek.lookAt(null); g.cam.frame(puss, 'medium', { from: shrek }); await g.say('barn.5');
        g.cam.frame(puss, 'full', { from: shrek, zoom: 1.3 }); puss.play('faint'); await g.wait(1.0); g.sound('thud', { vol: 0.4 }); await g.wait(0.4);
      });
      // The potion takes hold.
      g.abilities('walk', { speed: 0.5, noJump: true }); g.cam.sway = 3; g.sound('heartbeat');
      await roam(g, { kind: 'dizzy', text: 'Everything is spinning... reach the hay', target: 'bed',
        update(s, dt, g) {
          const k = clamp(s.t / 6); g.grade({ dizzy: 0.3 + k * 0.7, blur: k * 0.5, vignette: k * 0.8 });
          const sway = Math.sin(s.t * T.dizzyRate) * T.dizzySway * dt; shrek.pos[0] += sway; g.world.push(shrek.pos, shrek.radius, 1.8);
          if (Math.floor(s.t / 1.2) !== s.k) { s.k = Math.floor(s.t / 1.2); g.sound('heartbeat', { vol: 0.7 }); }
          return g.near('bed', 1.6) || s.t > 12;
        }, bot: (s, i, g, t) => g.botWalk('bed', t) });
      await g.cinema(async () => {
        shrek.place([-1.0, 0, -0.6, 0.5]);
        cover(g, shrek, 'close'); await g.say('barn.6');
        cam(g, { pos: [2.4, 2.8, 3.6], look: up(shrek.pos, 0.8), fov: 50 });
        shrek.play('collapse'); await g.wait(1); g.sound('body_fall'); g.shake(0.5); g.fx('dust', { pos: shrek.pos });
        g.cam.sway = 0; await g.fadeOut(1);
      });
    } },

    { id: 'leave', title: 'Setting Things Right', film: [3102, 3131], stage: 'palace-hall', variant: 'storm', async run(g) {
      const [hal, lil] = parlour(g);
      const fiona = g.hero('fiona', [-5, 0, 8, N], { kit: 'stroll', held: { hand_r: 'suitcase' }, cam: { dist: 3.6 } });
      g.music('sorrow', { level: 0.35 });
      const off = extras(g, [[[-10, 0, 10], 'Look at the family portrait', g => note(g, 'Family portrait', 'King, queen and a little princess pulling a face. The painter kept the face.', 4), 'The royal raspberry']]);
      await g.reach([-5.5, 0, 1], { text: 'Go and tell your parents', r: 2 });
      off();
      const onF = (o = {}) => cam(g, { pos: [-8.3, 1.6, -3.9], look: up(eyes(fiona), -0.22), fov: 34, on: fiona, ...o });
      const onP = () => g.aspect < 1 ? cover(g, hal, 'medium', { from: fiona }) : cam(g, { pos: [-6.4, 1.6, -4], look: [-8.6, 1.15, -4], fov: 64, on: [hal, lil] });
      await g.cinema(async () => {
        fiona.place([-5.8, 0, -0.6]); fiona.turn([-8.6, 0, -4], true);
        cam(g, { pos: [-4.0, 2.1, -2.6], look: [-8.5, 1.1, -4.2], fov: 50, dur: 4, to: { pos: [-4.5, 2.0, -2.8] } });
        hal.lookAt(fiona); lil.lookAt(fiona); await g.say('leave.1');
        fiona.place([-5.9, 0, -4, W]);
        g.cam.frame(lil, 'medium', { from: fiona }); await g.say('leave.2');
        onF(); await g.say('leave.3'); onP(); await g.say('leave.4', { move: 'cheer' });
      }, { keepCamera: true });
      await g.choose([{ text: 'Tell them the truth', value: 1 }, { text: 'Take a breath, then tell them', value: 2 }], { prompt: 'This is your decision' });
      await g.cinema(async () => {
        onF({ dur: 6, to: { fov: 25 } });
        await g.say('leave.5'); await g.say('leave.6');
        onP(); hal.emote('shock'); lil.emote('shock'); await g.wait(1.2);
      });
    } },

    { id: 'faint', title: 'Lights in the Storm', film: [3131, 3181], stage: 'palace-hall', variant: 'storm', async run(g) {
      parlour(g).forEach(a => a.remove());
      const fiona = g.hero('fiona', [-5, 0, 0, 0.4], { held: { hand_r: 'suitcase' }, speed: 0.7 });
      const hal = g.spawn('harold', [-7.4, 0, -4.9]), lil = g.spawn('lillian', [-7.4, 0, -3.1]);
      g.music('transformation', { level: 0.5 });
      hal.follow(fiona, { gap: 4, speed: 3 }); lil.follow(fiona, { gap: 4.5, speed: 3 });
      const B = banter(g); B.add('leave.7', 'leave.8');
      g.prop('front_doors').to({ state: 1 }, 2); g.sound('door_open'); thunder(g, [0, 0, 60]);
      g.emit('rain', { pos: [0, 0, 22], size: 12 });
      const stop = g.every(() => { const k = clamp((fiona.pos[2] - 2) / 12); g.grade({ dizzy: k * 0.6, vignette: k * 0.6 }); });
      await g.reach([0, 0, 12.5], { text: 'Leave the palace and find Shrek', r: 2 });
      stop(); await B.flush(4);
      await g.cinema(async () => {
        fiona.place([0, 0, 13, S]); hal.leader = lil.leader = null; hal.place([-1.4, 0, 9.5, S]); lil.place([1.3, 0, 9.2, S]);
        cam(g, { pos: [0.5, 1.8, 17.5], look: up(eyes(fiona), -0.25), fov: 44 });
        g.say('leave.9', { wait: false }); fiona.play('stagger'); await g.wait(1);
        fiona.hold(null); fiona.play('faint'); await g.wait(1.1); g.sound('body_fall');
        g.grade({ dizzy: 0, vignette: 0.3 });
        cam(g, { pos: [1.2, 4.8, 17.5], look: [0, 0.3, 12.6], fov: 45, dur: 3, to: { pos: [1.0, 4.4, 17] } });
        hal.run([-1.0, 0, 12.6, E]).then(() => hal.idle('kneel')); lil.run([1.0, 0, 12.6, W]).then(() => lil.idle('kneel'));
        await g.wait(2.5);
        await cutTo(g, 'pot-farm', { variant: 'storm' });
        cam(g, { pos: [8, 2.5, -35], look: [0, 4.5, -60], fov: 45, dur: 5, to: { pos: [7, 2.5, -38] }, blur: 0 });
        await g.wait(1); g.intensity(1); g.hook('glow', 1); g.sound('transform'); g.sound('riser');
        const aura = g.emit('magic_aura', { pos: [0, 3, -55], size: 8, color: '#b080ff' });
        for (let i = 0; i < 4; i++) { g.fx('magic_burst', { pos: [g.rand.range(-4, 4), g.rand.range(2, 7), -55.5], color: '#c0a0ff', scale: 2 }); g.flash(0.25, [0.7, 0.6, 1]); await g.wait(0.7); }
        aura.stop();
        await cutTo(g, 'fiona-room', { variant: 'night' });
        const R = room(g), bed = R.bed_l;
        inBed(g.spawn('fiona', bed, { mode: 'fixed', pose: 'sleep', face: 'sleep' }), bed, { cover: { h: 0.5, top: -0.42 } });
        const beside = (r, f) => clear(g, offset([R.bedMid[0], 0, R.bedMid[2]], R.bedMid[3], r, 0, f), 0.4, 0);
        const k = g.spawn('harold', beside(R.bedSide * 2.0, 0.0)); k.turn(bed, true); k.emote('sad');
        const q = g.spawn('lillian', beside(R.bedSide * 2.0, 1.0)); q.turn(bed, true); q.emote('sad');
        cam(g, { pos: offset(R.bedMid, R.bedMid[3], -R.bedSide * 0.6, 1.6, 3.8), look: offset(R.bedMid, R.bedMid[3], R.bedSide * 0.5, 0.4, 0), fov: 48, dur: 5, to: { pos: offset(R.bedMid, R.bedMid[3], -R.bedSide * 0.4, 2.2, 7), look: up(R.bedMid, 0.6) } });
        await g.wait(2); g.emit('magic_aura', { pos: up(bed, 0.5), size: 3, color: '#b080ff' }); g.sound('shimmer'); g.grade({ magic: 0.8 });
        await g.wait(2); g.fx('magic_burst', { pos: up(bed, 1), color: '#c0a0ff', scale: 2 });
        await g.fadeOut(1.2, [0.85, 0.8, 1]);
      });
    } },
  ],
});
