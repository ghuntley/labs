// Chapter 17: Happily Ever After.
import lines from './lines/potion.js';
import { npc, chapter, cam, L, T, N, S, E, W, rel, pos, up, face, faceAll, clear, prop, banter, pals, gatherAt, settle, hop, bonk, cheer, shotOn, twoShot, extras, note, coinPath, coinRing, cutTo, offset, yawTo, mix, flatDist, clamp, lerp, damp } from './lib/kit.js';
import { charge, steady, roam, route, hazards } from './lib/games.js';
import { MUSHROOM } from './stages/farm.js';
import * as U from './lib/ui.js';

function glade(g, o = {}) {
  const shrek = g.hero('shrek', 'shrek', { control: 'none', held: { hand_r: 'potion' }, ...o });
  const donkey = npc(g, 'donkey', 'donkey'), puss = npc(g, 'puss', 'puss');
  return [shrek, donkey, puss];
}
const lowS = (g, s, o = {}) => cam(g, { pos: s.at(-1.3, 0.7, 3.0), look: up(s.eye, -0.25), fov: 45, ...o });
const highD = (g, d, o = {}) => cam(g, { pos: d.at(1.6, 2.5, 3.0), look: d.chest, fov: 42, ...o });
function thunder(g, at, big = 1) { g.flash(0.5 * big, [0.8, 0.85, 1]); g.fx('lightning', { pos: at, scale: big }); g.sound('thunder', { vol: 0.6 + 0.4 * big }); g.shake(0.2 * big); }

function parlour(g) {
  const a = prop(g, 'chair1', 'armchair', [-7.5, 0, -5.6, -1.2], { size: [1, 1.3, 1] }), b = prop(g, 'chair2', 'armchair', [-7.5, 0, -2.4, -1.9], { size: [1, 1.3, 1] });
  prop(g, 'teatable', 'sidetable', [-8.6, 0, -4, 0], { size: [0.6, 0.6, 0.6], data: { h: 0.6 } });
  const hal = g.spawn('harold', [-7.5, 0, -5.6, -1.2], { pose: 'sit', data: { seat: 0.5 } }), lil = g.spawn('lillian', [-7.5, 0, -2.4, -1.9], { pose: 'sit', data: { seat: 0.5 } });
  return [hal, lil];
}

export default chapter({
  id: 'potion', lines, stages: ['pot-farm', 'pot-barn', 'palace-hall', 'fiona-room'], cast: ['shrek', 'donkey', 'puss', 'fiona', 'harold', 'lillian'], fx: ['sneeze', 'stink', 'lightning', 'rain', 'transform', 'magic_burst'],
  scenes: [
    { id: 'label', title: 'Read the Label', film: [2886, 2915], stage: 'pot-farm', async run(g) {
      const shrek = g.hero('shrek', 'start', { held: { hand_r: 'potion' } }); const [donkey, puss] = pals(g, shrek, ['donkey', 'puss']);
      g.music('adventure', { level: 0.3 });
      await g.cinema(() => cam(g, { pos: [14, 5, 16], look: [0, 1.5, 2], fov: 45, dur: 3, to: { pos: [10, 3, 12] }, blur: 0 }));
      coinPath(g, [[-1.5, 0, 10], [0.5, 0, 3]], 5);
      const off = extras(g, [['stump', 'Look inside the old stump', g => note(g, 'Carved inside the stump', 'A squirrel\'s hoard: forty acorns, one thimble and a tiny "Keep Out" sign.', 4), 'Squirrel hoard']]);
      await g.reach('center', { text: 'Find a quiet spot in the glade', r: 2.5 });
      off();
      await g.use(null, 'Read the label');
      await g.cinema(async () => {
        shrek.place('shrek'); donkey.leader = puss.leader = null; donkey.place('donkey'); puss.place('puss');
        const b = prop(g, 'bottle', 'potion', shrek.at(0.1, 1.45, 0.7).concat(shrek.yaw + Math.PI), { size: [0.25, 0.4, 0.25], data: { color: '#40a0ff', glow: 1.5, label: 1 } });
        shrek.hold(null);
        cam(g, { pos: b.at(0.1, 0.25, 0.75), look: up(b.pos, 0.18), fov: 35, dur: 4, to: { pos: b.at(0, 0.22, 0.6) } });
        g.overlay({ kind: 'note', title: 'Happily Ever After', text: 'One draught for two sweethearts. Beauty most divine, guaranteed.*' });
        await g.say('label.1'); g.overlay(null);
        b.remove(); shrek.hold('potion');
        lowS(g, shrek); await g.say('label.2');
        highD(g, donkey); await g.say('label.3'); lowS(g, shrek); await g.say('label.4');
        highD(g, donkey); donkey.play('shake_head'); await g.say('label.5');
        lowS(g, shrek); await g.say('label.6', { move: 'shrug' });
      });
    } },

    { id: 'taste', title: 'The Taste Test', film: [2915, 2962], stage: 'pot-farm', async run(g) {
      const [shrek, donkey, puss] = glade(g); g.music('comedy', { level: 0.3 });
      lowS(g, shrek);
      await g.use(null, 'Uncork and sniff');
      await g.cinema(async () => {
        g.sound('cork'); shrek.play('sniff'); await g.wait(1); shrek.play('sneeze'); await g.wait(0.6);
        g.fx('sneeze', { actor: shrek }); g.sound('sneeze'); g.shake(0.2); await g.wait(0.5);
        cam(g, { pos: [1.8, 0.6, 3.0], look: [-1.8, 0.9, 2.6], fov: 48 }); await g.say('taste.1');
        g.cam.frame(puss, 'medium', { from: shrek }); await g.say('taste.2', { move: 'bow' });
        highD(g, donkey); await g.say('taste.3');
      }, { keepCamera: true });
      donkey.place(shrek.at(0, 0, 1.9)); face(shrek, donkey); twoShot(g, shrek, donkey, { side: 1 });
      await steady(g, { text: 'Pour Donkey a sip. Keep it level with {move}', bar: 'Pour', goal: 'Sip', dur: 2.5, color: '#6ac8ff', slipSound: 'splash', onSlip: () => g.fx('potion_splash', { pos: donkey.eye, scale: 0.3, color: '#40a0ff' }) });
      await g.cinema(async () => {
        g.sound('gulp'); donkey.effect('wet', 0.4); await g.wait(1);
        await g.talk(['taste.4', 'taste.5', 'taste.6'], { shots: ['ots', 'close', 'medium'] });
        donkey.effect('wet', 0); donkey.walk('donkey');
        lowS(g, shrek, { dur: 3, to: { pos: shrek.at(-1.1, 0.8, 2.5) } }); g.music('tender', { level: 0.4 });
        await g.say('taste.7', { move: 'toast' });
      });
    } },

    { id: 'drink', title: 'No Going Back', film: [2962, 3000], stage: 'pot-farm', async run(g) {
      const [shrek, donkey, puss] = glade(g); g.music('tension', { level: 0.4 });
      await g.cinema(async () => {
        for (const [a, b] of [[1, 2], [3, 4], [5, 6]]) { highD(g, donkey); await g.say('drink.' + a, { gap: 0.05 }); lowS(g, shrek); await g.say('drink.' + b, { gap: 0.1 }); }
        g.music('sorrow', { level: 0.5 }); await g.wait(0.8);
        g.cam.frame(shrek, 'close', { dur: 3, push: 0.15 }); await g.say('drink.7');
      }, { keepCamera: true });
      lowS(g, shrek);
      let warned = false;
      await charge(g, { text: 'Hold {act} to drink the potion', label: 'Drink', bar: 'Happily Ever After', rate: 0.4, sound: 'heartbeat',
        update: v => { g.grade({ vignette: v * 0.6, magic: v * 0.3 }); if (v > 0.3 && !warned) { warned = true; g.say('drink.8', { wait: false }); } } });
      await g.cinema(async () => {
        g.grade({ vignette: 0, magic: 0 }); g.music('none', { fade: 0.3 });
        shrek.play('drink'); g.sound('gulp'); g.after(0.6, () => g.sound('gulp')); await g.wait(1.6); shrek.hold(null);
        // One drop falls on a mushroom.
        const m = [MUSHROOM[0], 0.35, MUSHROOM[1]];
        cam(g, { pos: [m[0] + 0.8, 0.3, m[2] + 0.9], look: m, fov: 35, blur: 0.7 });
        const d = prop(g, 'drop', 'gem', up(m, 1.5), { size: [0.05, 0.05, 0.05], scale: 0.15, data: { color: '#40a0ff' } });
        await d.to({ pos: m }, 0.7, 'in'); d.remove(); g.fx('potion_splash', { pos: m, scale: 0.2, color: '#40a0ff' }); g.sound('bubble_pop', { vol: 0.4 });
        await g.wait(0.6);
        g.cam.frame(shrek, 'close'); shrek.emote('focus'); await g.wait(1.5);
        lowS(g, shrek); await g.wait(0.6); g.sound('fart'); g.fx('stink', { pos: shrek.at(0, 0.8, -0.6) }); shrek.play('fart'); await g.wait(1.2);
        shrek.walk('away');
        cam(g, { pos: [-4, 0.6, 6], look: [1, 1, -2], fov: 45 }); await g.wait(1);
        highD(g, donkey); await g.say('drink.9'); g.cam.frame(puss, 'medium'); await g.say('drink.10', { move: 'shrug' });
      });
    } },

    { id: 'storm', title: 'Storm Warning', film: [3000, 3050], stage: 'pot-farm', async run(g) {
      const shrek = g.hero('shrek', [3, 0, -6, N], { control: 'none', face: 'sad' }), donkey = g.spawn('donkey', [1, 0, -1, 2.8]), puss = g.spawn('puss', [-0.5, 0, -1.5, 2.6]);
      g.music('sorrow', { level: 0.4 });
      await g.cinema(async () => {
        g.light('overcast', {}, 4); g.cam.frame(shrek, 'medium', { dur: 5, push: 0.1 }); await g.say('drink.11');
        g.light('storm', {}, 3); thunder(g, [30, 0, -60]); g.music('tension', { level: 0.7 });
        donkey.emote('fear'); g.cam.frame(donkey, 'medium'); await g.say('storm.1');
        g.emit('rain'); g.ambience('storm'); [shrek, donkey, puss].forEach(a => a.effect('wet', 1));
        donkey.idle('panic'); cam(g, { pos: [6, 2, 4], look: [1.5, 1, -3], fov: 48 }); await g.say('storm.2');
        shrek.turn(donkey, true); await g.talk(['storm.3', 'storm.4'], { shots: ['medium', 'close'] }); donkey.idle('idle'); donkey.emote('neutral');
        // Behind their backs.
        const m = g.prop('mushroom'), mp = up(m.pos, 0.3);
        cam(g, { pos: [mp[0] + 1.2, 0.5, mp[2] + 1.4], look: mp, fov: 38, blur: 0.6 });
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
      H.stop(); stop();
      await g.use('door', 'Force the barn door', { text: 'Get inside the old barn', r: 3 });
      await g.timing({ kind: 'mash', label: 'Heave!', count: 7, window: 2.5 });
      g.sound('door_creak'); await g.prop('barn_door').to({ state: 1 }, 0.8); await g.fadeOut(0.5);
    } },

    { id: 'barn', title: 'Shelter', film: [3050, 3102], stage: 'pot-barn', variant: 'storm', async run(g) {
      const shrek = g.hero('shrek', 'door', { control: 'none', fx: { wet: 1 }, cam: { dist: 3.6 } });
      const donkey = npc(g, 'donkey', 'donkey', { fx: { wet: 1 } }), puss = npc(g, 'puss', 'puss', { fx: { wet: 1 } });
      g.music('lonely', { level: 0.4 });
      await g.cinema(async () => {
        cam(g, { pos: [0.6, 2, 6.2], look: [-10, 6, 80], fov: 40, dur: 3, to: { pos: [0.2, 2, 6.6] } }); await g.wait(2.2);
        cam(g, { pos: [-0.6, 2.1, 9.2], look: shrek.eye, fov: 38 }); shrek.play('sigh'); await g.wait(1.2);
        shrek.turn(donkey, true); donkey.play('shake_off'); g.fx('splash', { pos: donkey.chest, scale: 0.6 });
        cam(g, { pos: [0.2, 3.2, 7.6], look: donkey.chest, fov: 45 });
        await g.talk(L('barn', 1, 3), { cam: false });
        cam(g, { pos: [-3, 1.6, 3], look: [1.5, 0.8, 2.4], fov: 48 });
        donkey.play('collapse'); g.sound('body_fall'); await g.wait(1.2); donkey.stopMove(); donkey.idle('sleep');
      });
      g.setControl('free'); g.abilities('stroll');
      await g.use(donkey, 'Check on Donkey', { text: 'Check on Donkey', r: 2.4 });
      await g.cinema(async () => {
        await g.talk(['barn.4'], { shots: ['high'] });
        g.cam.frame(puss, 'medium', { from: shrek }); await g.say('barn.5');
        puss.play('faint'); await g.wait(1.2); g.sound('thud', { vol: 0.4 });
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
        g.cam.frame(shrek, 'close'); await g.say('barn.6');
        cam(g, { pos: [3, 3.5, 5], look: shrek.chest, fov: 50 });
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
      await g.cinema(async () => {
        fiona.place([-6.6, 0, 0.8]); fiona.turn([-7.5, 0, -4], true);
        cam(g, { pos: [-3.6, 2.2, 0.5], look: [-8.5, 1.2, -4.5], fov: 48, dur: 4, to: { pos: [-4, 2.1, 0] } });
        hal.lookAt(fiona); lil.lookAt(fiona); await g.say('leave.1');
        fiona.walk([-5.6, 0, -3.6]);
        await g.say('leave.2'); fiona.place([-5.6, 0, -3.8]); fiona.turn([-8, 0, -4], true);
        const onF = () => cam(g, { pos: [-8.8, 1.7, -4], look: fiona.eye, fov: 36 });
        const onP = () => cam(g, { pos: [-4.6, 1.6, -4.6], look: [-7.5, 1.2, -4], fov: 55 });
        onF(); await g.say('leave.3'); onP(); await g.say('leave.4', { move: 'cheer' });
      }, { keepCamera: true });
      await g.choose([{ text: 'Tell them the truth', value: 1 }, { text: 'Take a breath, then tell them', value: 2 }], { prompt: 'This is your decision' });
      await g.cinema(async () => {
        cam(g, { pos: [-8.8, 1.7, -4], look: fiona.eye, fov: 36, dur: 6, to: { pos: [-8.2, 1.75, -4] } });
        await g.say('leave.5'); await g.say('leave.6');
        cam(g, { pos: [-4.6, 1.6, -4.6], look: [-7.5, 1.2, -4], fov: 55 }); hal.emote('shock'); lil.emote('shock'); await g.wait(1);
      });
    } },

    { id: 'faint', title: 'Lights in the Storm', film: [3131, 3181], stage: 'palace-hall', variant: 'storm', async run(g) {
      const fiona = g.hero('fiona', [-5, 0, 0, 0.4], { held: { hand_r: 'suitcase' }, speed: 0.7 });
      const hal = g.spawn('harold', [-6.5, 0, -4.5]), lil = g.spawn('lillian', [-6.5, 0, -2.5]);
      g.music('transformation', { level: 0.5 });
      hal.follow(fiona, { gap: 4, speed: 3 }); lil.follow(fiona, { gap: 4.5, speed: 3 });
      const B = banter(g); B.add('leave.7', 'leave.8');
      g.prop('front_doors').to({ state: 1 }, 2); g.sound('door_open'); thunder(g, [0, 0, 60]);
      g.emit('rain', { pos: [0, 0, 22], size: 12 });
      const stop = g.every(() => { const k = clamp((fiona.pos[2] - 2) / 12); g.grade({ dizzy: k * 0.6, vignette: k * 0.6 }); });
      await g.reach([0, 0, 12.5], { text: 'Leave the palace and find Shrek', r: 2 });
      stop(); await B.flush(4);
      await g.cinema(async () => {
        fiona.place([0, 0, 13, S]); hal.leader = lil.leader = null; hal.place([-1, 0, 8, S]); lil.place([1, 0, 7.5, S]);
        cam(g, { pos: [0.4, 1.9, 17], look: fiona.eye, fov: 40 });
        g.say('leave.9', { wait: false }); fiona.play('stagger'); await g.wait(1);
        fiona.hold(null); fiona.play('faint'); await g.wait(1.1); g.sound('body_fall');
        g.grade({ dizzy: 0, vignette: 0.3 });
        cam(g, { pos: [2.5, 7, 15], look: [0, 0, 12.5], fov: 45, dur: 3, to: { pos: [2, 6, 14.5] } });
        hal.run([-1, 0, 12.5]).then(() => hal.idle('kneel')); lil.run([1, 0, 12.5]).then(() => lil.idle('kneel'));
        await g.wait(2.5);
        await cutTo(g, 'pot-farm', { variant: 'storm' });
        cam(g, { pos: [8, 2.5, -35], look: [0, 4.5, -60], fov: 45, dur: 5, to: { pos: [7, 2.5, -38] }, blur: 0 });
        await g.wait(1); g.intensity(1); g.hook('glow', 1); g.sound('transform'); g.sound('riser');
        const aura = g.emit('magic_aura', { pos: [0, 3, -55], size: 8, color: '#b080ff' });
        for (let i = 0; i < 4; i++) { g.fx('magic_burst', { pos: [g.rand.range(-4, 4), g.rand.range(2, 7), -55.5], color: '#c0a0ff', scale: 2 }); g.flash(0.25, [0.7, 0.6, 1]); await g.wait(0.7); }
        aura.stop();
        await cutTo(g, 'fiona-room', { variant: 'night' });
        const bed = g.mark('bed_l'), c = g.mark('center'), bal = g.mark('balcony');
        g.spawn('fiona', bed, { mode: 'fixed', pose: 'sleep' });
        const k = g.spawn('harold', clear(g, g.mark('bed'), 0.4, 0)); k.turn(bed, true);
        const q = g.spawn('lillian', clear(g, rel(g, 'bed', 1.2, -0.3), 0.4, 0)); q.turn(bed, true);
        cam(g, { pos: up(c, 2.2), look: up(bed, 0.4), fov: 45, dur: 5, to: { pos: up(mix(c, bal, 0.8), 2.6), look: up(bed, 0.6) } });
        await g.wait(2); g.emit('magic_aura', { pos: up(bed, 0.5), size: 3, color: '#b080ff' }); g.sound('shimmer'); g.grade({ magic: 0.8 });
        await g.wait(2); g.fx('magic_burst', { pos: up(bed, 1), color: '#c0a0ff', scale: 2 });
        await g.fadeOut(1.2, [0.85, 0.8, 1]);
      });
    } },
  ],
});
