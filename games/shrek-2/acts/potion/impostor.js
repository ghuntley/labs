// Chapter 19: The Impostor.
import lines from './lines/impostor.js';
import { npc, chapter, cam, L, T, N, S, E, W, rel, pos, up, face, faceAll, clear, prop, banter, pals, gatherAt, settle, hop, bonk, poof, zap, cheer, shotOn, twoShot, extras, note, coinPath, coinRing, crowd, fairy, glide, perch, attach, brawl, take, cutTo, offset, yawTo, mix, flatDist, clamp, lerp, damp } from './lib/kit.js';
import { route, charge, resist } from './lib/games.js';
import * as U from './lib/ui.js';

const HERO = 'shrek:human', FI = 'fiona:human', STEED = 'donkey:stallion', FAKE = 'charming:disguise';

// Ground point near a palace-front mark, offset in world axes.
const near = (g, m, dx = 0, dz = 0, yaw) => { const p = g.mark(m); const q = clear(g, [p[0] + dx, p[1], p[2] + dz], 0.5, p[1]); q[3] = yaw ?? p[3]; return q; };

function furniture(g, live) {
  return [['f1', 'dresser'], ['f2', 'armchair'], ['f3', 'wardrobe'], ['f4', 'lamp']].map(([m, kind], i) => {
    const at = g.mark(m), p = prop(g, 'furn' + i, kind, at, { size: [1.2, 1.4, 0.8], data: { live: live ? 1 : 0 } });
    return { p, at, kind };
  });
}

export default chapter({
  id: 'impostor', lines, stages: ['city', 'palace-front', 'fiona-room', 'palace-hall', 'pot-chamber'],
  cast: [HERO, FI, STEED, 'puss', FAKE, 'godmother', 'harold', 'lillian', 'guard', 'townswoman', 'townsman', 'townswoman:commoner', 'townsman:commoner', 'servant'],
  fx: ['hearts', 'confetti', 'wand_bolt', 'magic_aura', 'conjure'],
  scenes: [
    { id: 'parade', title: 'Toast of the Town', film: [3383, 3419], stage: 'city', variant: 'day', async run(g) {
      const M = ['start', 'mid', 'crossing', 'upper', 'end'].map(m => g.mark(m));
      const dir = yawTo(M[0], M[4]), we = g.mark('walk_e'), side = clamp(Math.abs((we[0] - M[0][0]) * Math.cos(dir) - (we[2] - M[0][2]) * Math.sin(dir)) - 1, 5, 10);
      const donkey = g.spawn('donkey', STEED, M[0]); const shrek = g.hero(HERO, M[0], { kit: 'rider' }); shrek.ride(donkey, 'saddle');
      const puss = g.spawn('puss', M[0]); puss.ride(donkey, 'saddle2');
      g.music('triumph', { level: 0.8 }); g.ambience('crowd_cheer');
      const along = (t, s = 0) => offset(mix(M[0], M[4], t), dir, s, 0, 0);
      for (let k = 0; k < 4; k++) for (const sd of [-1, 1]) { const a = along(k / 4, sd * (side - 1)), b = along(k / 4 + 0.25, sd * (side + 1)); crowd(g, 45, { kind: 'town', area: [Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2])], y: a[1], mood: 'cheer', face: dir - sd * Math.PI / 2 }); }
      const fans = [];
      for (let i = 0; i < 12; i++) { const sd = i % 2 ? 1 : -1, p = along(0.12 + i * 0.075, sd * (side - 2.5)); const id = i === 1 ? 'w1' : i === 4 ? 't1' : 'fan' + i; fans.push(g.spawn(id, i === 4 ? 'townsman' : ['townswoman', 'townswoman:commoner', 'townsman:commoner', 'townswoman'][i % 4], [...p, dir - sd * Math.PI / 2], { pose: 'cheer_loop', face: 'love' })); }
      await g.cinema(async () => {
        donkey.go(along(0.2), { speed: 5 });
        cam(g, { attach: donkey, rel: [2.2, 2.3, 5], pos: donkey.at(2.2, 2.3, 5), look: donkey, track: true, trackUp: 1.8, fov: 45 });
        await g.say('parade.1', { vo: true }); await g.say('parade.2', { move: 'wave' });
      });
      coinPath(g, [along(0.1), along(0.3, 3), along(0.5, -3), along(0.7, 3), along(0.95)], 8);
      // Wave to the crowd while riding.
      const C = { v: 0.2, cool: 0, waves: 0 };
      g.hint('Press {act} to wave at your adoring public.', 5);
      const stop = g.every(dt => {
        C.cool -= dt; C.v = clamp(C.v - T.cheerDecayPerSec * dt);
        const fan = fans.find(f => !f.data.waved && f.distTo(donkey) < 16);
        if ((g.input.take('act') || g.input.take('use') || (g.auto && fan && C.cool <= 0)) && C.cool <= 0) {
          C.cool = T.cheerCoolSec; shrek.play(C.waves++ % 3 === 2 ? 'blow_kiss' : 'wave');
          if (fan) { fan.data.waved = true; C.v = clamp(C.v + T.cheerGain); g.score(50); g.fx(fan.char === 'townswoman' ? 'hearts' : 'confetti', { actor: fan }); g.sound('crowd_cheer', { vol: 0.5, rate: 1 + C.waves * 0.03 }); if (fan.char === 'townswoman' && C.waves % 2) fan.play('faint'); else fan.play('cheer'); }
        }
        g.meter('Adoration', C.v, { color: '#ff6c9a' });
      });
      const ov = g.overlay({ kind: 'fans', paint(c, w, h, s, g) { for (const f of fans) if (!f.data.waved && f.distTo(donkey) < 30) { const q = U.project(g, up(f.pos, 2.4), w, h); if (q[2] > 0) U.heart(c, q[0], q[1], f.distTo(donkey) < 16 ? 18 + Math.sin(g.clock * 10) * 4 : 9); } } });
      const B = banter(g); B.add(2, 'parade.3');
      shrek.idle('ride_gallop');
      await g.challenge('ride', { path: M.slice(1), mount: donkey, speed: 12, buttons: ['act', 'sprint'], labels: { act: 'Wave' }, text: 'Ride in triumph to the palace', onPoint: i => { if (i === 0) B.add('parade.4'); if (i === 2) B.add('parade.5'); g.fx('confetti', { pos: up(donkey.pos, 4), scale: 2 }); } });
      stop(); g.meter(null); if (g.ui.overlay === ov) g.overlay(null);
      g.feat(clamp(C.v * 1.4, 0.3, 1));
      if (C.v > 0.6) cheer(g, 250, 'The crowd adores you!');
      await B.flush(3);
    } },

    { id: 'gates', title: 'Sir Shrek Has Arrived', film: [3419, 3454], stage: 'palace-front', variant: 'quiet', async run(g) {
      const donkey = g.spawn('donkey', STEED, near(g, 'meet', 0, 6, N)); const shrek = g.hero(HERO, donkey.pos, { kit: 'rider', control: 'none' }); shrek.ride(donkey, 'saddle');
      const puss = g.spawn('puss', donkey.pos); puss.ride(donkey, 'saddle2');
      const g1 = g.spawn('g1', 'guard', near(g, 'steps', -1.5, 2, S), { held: { hand_r: 'halberd' } }), g2 = g.spawn('g2', 'guard', near(g, 'steps', 1.5, 2, S), { held: { hand_r: 'halberd' } });
      const halt = near(g, 'steps', 0, 6, N);
      g.music('triumph', { level: 0.5 });
      await g.cinema(async () => {
        cam(g, { pos: offset(halt, 2.5, 0, 2.5, 8), look: donkey, track: true, fov: 45 });
        await donkey.go(halt, { speed: 8, timeout: 3 }); donkey.place(halt);
        g1.play('point'); g.cam.frame(g1, 'medium', { from: shrek, angle: 0.7 }); await g.say('gates.1');
      }, { keepCamera: true });
      cam(g, { pos: donkey.at(1.8, 2.4, 3.6), look: up(shrek.pos, 0.6), fov: 42 });
      await g.use(null, 'Announce yourself');
      await g.cinema(async () => {
        await g.say('gates.2', { move: 'present' });
        await cam(g, { pos: up(halt, 3), look: up(g.mark('doors'), 8), fov: 50, to: { pos: up(mix(halt, g.mark('doors'), 0.8), 14), look: up(g.mark('doors'), 22) }, dur: 2.2, ease: 'in' });
        await cutTo(g, 'fiona-room', { variant: 'day' });
        const v = g.mark('vanity'), c = g.mark('center');
        const f = g.spawn('fiona', FI, clear(g, rel(g, v, 0, -0.5), 0.35, 0)); f.yaw = v[3]; f.effect('shadow', 0.9);
        g.music('mystery', { level: 0.5 });
        await cam(g, { pos: up(g.mark('balcony'), 2), look: f.chest, fov: 45, path: [up(g.mark('balcony'), 2), up(c, 1.9), up(mix(c, f.pos, 0.55), 1.7)], dur: 2.8 });
        f.effect('shadow', 0); f.turn(c, true); g.music('none', { fade: 0.1 });
        g.cam.frame(f, 'close'); f.play('gasp'); await g.wait(0.5); await g.say('gates.3');
        await cutTo(g, 'palace-front', { variant: 'quiet' });
      });
      const d2 = g.spawn('donkey', STEED, halt), s2 = g.hero(HERO, halt, { control: 'none' }); s2.ride(d2, 'saddle');
      g.spawn('puss', halt).ride(d2, 'saddle2');
      g.spawn('g1', 'guard', near(g, 'steps', -2.5, 2, S), { held: { hand_r: 'halberd' } }); g.spawn('g2', 'guard', near(g, 'steps', 2.5, 2, S), { held: { hand_r: 'halberd' } });
      g.music('chase', { level: 0.7 });
      await g.cinema(async () => {
        cam(g, { pos: d2.at(1.8, 2.4, 3.6), look: up(s2.pos, 0.6), fov: 42 }); await g.say('gates.4');
        await hop(g, s2, near(g, 'steps', 1.5, 5, N), { dur: 0.6 });
        g.say('gates.5', { vo: true, filter: 'far', wait: false });
      });
      g.setControl('free'); g.abilities('run');
      coinPath(g, [s2.pos, 'steps', 'landing'], 4);
      await g.reach('landing', { text: 'Run inside and find Fiona!', r: 3 });
    } },

    { id: 'miss', title: 'Ships in the Night', film: [3454, 3468], stage: 'palace-hall', variant: 'day', async run(g) {
      g.prop('front_doors').set({ state: 1 });
      const shrek = g.hero(HERO, 'start', { kit: 'run', cam: { dist: 4.5 } });
      g.music('chase', { level: 0.8 });
      const B = banter(g); B.add(0.5, 'miss.1', 0.5, 'miss.2');
      // Fiona crosses just out of reach each time.
      const fiona = g.spawn('fiona', FI, 'gallery_w', { visible: false });
      const glimpse = (from, path, speed = 7) => { fiona.place(from); fiona.show(); fiona.run(path, { speed }).then(ok => { if (ok) fiona.show(false); }); };
      coinPath(g, ['start', 'center', 'east', 'corridor1', 'corridor2'], 4);
      const off = extras(g, [['fire', 'Warm your hands by the royal fire', g => note(g, 'A note on the mantel', '"To whoever keeps roasting sausages in the grand hearth: stop it." Underneath, in smaller writing: "Or share."', 4), 'Sausages in the grand hearth']]);
      glimpse('gallery_w', ['gallery', 'gallery_e', 'salon'], 6);
      await g.reach('east', { text: 'Follow Fiona\'s voice', r: 3, keep: true }); off();
      glimpse([46, 0, 4], [[51, 0, 4]], 3);
      await g.reach('corridor2', { text: 'There she goes! Down the corridor', r: 3, keep: true });
      // Now play the other half of the near miss.
      await g.cinema(async () => {
        shrek.run('corridor_end'); cam(g, { pos: [14, 2.5, 4], look: [40, 1.5, 4], fov: 40 }); await g.wait(1.2);
      });
      shrek.place([48, 0, 4, E]);
      fiona.place('gallery_e'); fiona.show(); fiona.yaw = W;
      take(g, fiona, { kit: 'run' }); g.banner('Meanwhile, play as Fiona', '', 2);
      g.pickups = []; coinPath(g, ['gallery_e', 'stair_top', 'stairs', 'center', 'doors'], 4);
      g.after(2, () => { shrek.place('passage'); shrek.run(['west', [-5, 0, 0]], { speed: 5 }); });
      await route(g, ['stair_top', 'stairs', 'threshold'], 'Race outside to find Shrek', { r: 2.5 });
      await g.fadeOut(0.3);
      // Back to Shrek, at the end of the trail.
      await g.stage('pot-chamber');
      furniture(g, false);
      const s2 = g.hero(HERO, 'start', { cam: { dist: 3.6 } });
      const gm = g.spawn('godmother', 'godmother', 'figure', { fx: { shadow: 1 } });
      g.music('mystery', { level: 0.5 });
      await g.reach([0, 0, -1.5], { text: 'Someone is standing at the window', r: 1.8 });
      await g.cinema(async () => {
        s2.place([0.6, 0, -1.8, N]);
        cam(g, { pos: [1.6, 1.9, 0.2], look: gm.chest, fov: 42 }); await g.say('miss.3');
        gm.effect('shadow', 0); gm.place([0.3, 0.5, -4.6]); gm.mode = 'fly'; gm.idle('hover'); gm.hold('wand'); gm.turn(s2, true);
        g.fx('glitter', { actor: gm }); g.sound('sting_drama'); g.music('scheme', { level: 0.6 });
        g.cam.frame(gm, 'medium', { from: s2 }); await g.say('miss.4');
        g.cam.frame(s2, 'close', { from: gm }); s2.emote('shock'); await g.wait(1);
      });
    } },

    { id: 'outside', title: 'A Talking Stallion', film: [3468, 3498], stage: 'palace-front', variant: 'quiet', async run(g) {
      const dAt = near(g, 'steps', 2.2, 8, W), fAt = near(g, 'steps', -0.8, 8, E);
      const fiona = g.hero(FI, 'landing', { kit: 'run' });
      const donkey = g.spawn('donkey', STEED, dAt), puss = g.spawn('puss', dAt); puss.ride(donkey, 'saddle2');
      g.music('comedy', { level: 0.4 });
      g.say('outside.1', { wait: false });
      await g.reach(fAt, { text: 'Look for Shrek outside', r: 3 });
      await g.cinema(async () => {
        fiona.place(fAt); face(fiona, donkey);
        await g.talk(L('outside', 2, 6), { shots: ['medium', 'close', 'ots', 'close', 'two'] });
        g.cam.frame(fiona, 'close', { from: donkey, dur: 2 }); await g.wait(0.6); await g.say('outside.7');
        cam(g, { pos: offset(puss.pos, donkey.yaw, 1.3, 0.75, 0.5), look: up(puss.pos, 0.5), fov: 38 }); puss.emote('smirk'); await g.say('outside.8', { move: 'wink' });
        await g.talk(L('outside', 9, 11), { shots: ['close', 'close', 'medium'] });
      });
      g.music('chase', { level: 0.6 });
      coinPath(g, [fAt, 'steps', 'landing'], 5);
      const t0 = g.time;
      await g.reach('landing', { text: 'Hurry back inside!', r: 3 });
      g.feat(clamp(1.8 - (g.time - t0) / 6, 0.4, 1));
    } },

    { id: 'trapped', title: 'Furniture with Attitude', film: [3498, 3515], stage: 'pot-chamber', async run(g) {
      const F = furniture(g, false);
      const shrek = g.hero(HERO, [0.5, 0, -2, S], { cam: { dist: 4.2, pitch: -0.35 } }), gm = fairy(g, [0, 0.6, -4.6, S]);
      g.music('tension', { level: 0.6 });
      await g.cinema(async () => {
        shrek.turn('door', true); g.cam.frame(shrek, 'medium'); await g.say('trapped.1'); await g.say('trapped.2');
      });
      await g.reach([-1.5, 0, 1.5], { text: 'Get to the door!', r: 1.5 });
      const bodies = F.map((f, i) => { const a = g.spawn('furn' + i + 'b', 'servant', f.at, { visible: false, name: ['Dresser', 'Armchair', 'Wardrobe', 'Lamp'][i] }); f.a = a; f.p.data.live = 1; attach(g, f.p, a); return a; });
      await g.cinema(async () => {
        await zap(g, gm, up(F[0].p.pos, 1)); F.forEach(f => { g.fx('conjure', { pos: up(f.p.pos, 1) }); f.p.to({ state: 1 }, 0.4, 'back'); });
        g.sound('door_creak'); await g.arc(bodies[0], [-2.6, 0, 4], 0.6, { height: 0.8 }); bodies[0].turn(shrek, true);
        shrek.place([-1.2, 0, 1.8]); shrek.turn(bodies[0], true); cam(g, { pos: [-0.6, 0.9, 2.6], look: [-2.6, 0.75, 4], fov: 50 }); await g.say('trapped.3');
      });
      g.on('hit', e => { const f = F.find(f => f.a === e.target); if (f) { f.p.data.hit = (f.p.data.hit || 0) + 1; g.sound('impact_wood', { pos: f.p.pos, vol: 0.6 }); g.fx('splinters', { pos: up(f.p.pos, 1), scale: 0.4 }); } });
      g.on('ko', e => { const f = F.find(f => f.a === e.target); if (f) { f.p.data.live = 0; f.p.to({ state: 0 }, 0.5); g.fx('dispel', { pos: up(f.p.pos, 1) }); } });
      const foe = i => ({ type: 'furniture', actor: bodies[i], hp: [60, 45, 80, 35][i], name: bodies[i].name });
      await brawl(g, { text: 'Fend off the enchanted furniture', music: 'fight', kit: 'hero', keep: true, cap: 35, waves: [{ foes: [foe(0), foe(1)] }, { text: 'Even the wardrobe?!', foes: [foe(2), foe(3)] }] });
      F.forEach(f => { f.p.data.live = 0; f.p.state = 0; });
      g.abilities('walk');
      await g.reach([-2.6, 0, 3.8], { text: 'Now, to the door!', r: 1.6 });
      await g.cinema(async () => {
        gm.place([0, 0.7, 1.5]); gm.turn(shrek, true);
        await zap(g, gm, [-3, 1.5, 6]); await g.prop('door').to({ state: 0 }, 0.25, 'in'); g.sound('door_close'); g.sound('lock'); g.shake(0.3);
        g.emit('magic_aura', { pos: [-3, 1.5, 5.8], size: 2, color: '#ff80d0' });
        shrek.turn(gm, true); g.music('scheme', { level: 0.5 });
        g.cam.frame(gm, 'medium', { from: shrek }); await g.say('trapped.4', { move: 'present' });
      });
    } },

    { id: 'balcony', title: 'The Other Shrek', film: [3515, 3559], stage: 'palace-hall', variant: 'day', async run(g) {
      const fiona = g.hero(FI, 'gallery_e', { cam: { dist: 3.6 } });
      const ch = g.spawn('charming', FAKE, [22.8, 5, -13, E], { pose: 'idle_proud' });
      g.music('mystery', { level: 0.4 });
      await g.reach([19.5, 5, -13], { text: 'Someone is waiting on the balcony', r: 1.5 });
      await g.cinema(async () => {
        fiona.place([20.8, 5, -13, E]);
        cam(g, { pos: [20.9, 6.8, -11.2], look: ch.chest, fov: 45 }); await g.say('balcony.1');
        ch.turn(fiona); ch.idle('idle'); await g.wait(0.6);
        await g.talk(L('balcony', 2, 3), { shots: ['close', 'medium'] });
      }, { keepCamera: true });
      await g.choose([{ text: 'Question his voice', value: 1 }, { text: 'Step closer and look again', value: 2 }], { prompt: 'Is this really Shrek?' });
      await g.cinema(async () => {
        fiona.place([21.2, 5, -13, E]); g.music('romance', { level: 0.4 });
        await g.talk(['balcony.4', 'balcony.5'], { shots: ['ots', 'ots'] });
        const hal = g.spawn('harold', [17, 5, -12.2, E]), lil = g.spawn('lillian', [16.5, 5, -13.8, E]);
        cam(g, { pos: [23.6, 6.9, -15.6], look: [19.5, 6.3, -13], fov: 55 });
        hal.walk([19.6, 5, -12]); lil.walk([19.4, 5, -14]);
        await g.say('balcony.6', { move: 'point' });
        ch.place([22.4, 5, -12.3]); ch.turn(hal, true); fiona.place([22.4, 5, -13.8]); fiona.turn(ch, true);
        await g.talk(L('balcony', 7, 9), { shots: ['close', 'medium', 'medium'] });
        ch.place([22.4, 5, -12.9]); face(ch, fiona); ch.play('hug'); fiona.play('hug');
        cam(g, { pos: [20.6, 6.6, -11.4], look: mix(ch.eye, fiona.eye, 0.5), fov: 42 }); await g.wait(0.8);
        await g.say('balcony.10');
        await cam(g, { pos: [23, 6.7, -13], look: [30, 12, -30], fov: 45, to: { look: [26, 18, -34] }, dur: 1.5 });
      });
    } },

    { id: 'window', title: 'Let Her Go', film: [3559, 3618], stage: 'pot-chamber', async run(g) {
      g.prop('door').set({ state: 0 }); furniture(g, false);
      const shrek = g.hero(HERO, [0, 0, -2, N], { control: 'free', cam: { dist: 3.6 } }), gm = fairy(g, 'hover');
      [['far1', FAKE], ['far2', FI], ['far3', 'harold'], ['far4', 'lillian']].forEach(([m, r], i) => g.spawn('far' + i, r, m, { mode: 'fixed' }));
      g.music('heartbreak', { level: 0.4 });
      await g.reach('window', { text: 'Go to the window', r: 1.2 });
      shrek.place('window'); g.setControl('none'); shrek.idle('bang_door');
      const inside = () => cam(g, { pos: [-0.4, 2.0, -5.5], look: [5.4, -5.9, -24], fov: 26 });
      const outside = (o = {}) => cam(g, { pos: [0.1, 1.7, -8.0], look: [-0.2, 1.6, -5.2], fov: 40, ...o });
      outside();
      let bangs = 0; const stop = g.every((dt, r, t) => { if (g.input.pressed.act || Math.floor(t.t * 3) !== bangs) { bangs = Math.floor(t.t * 3); g.sound('impact_glass', { vol: 0.5, rate: 0.9 + g.rand() * 0.2 }); } });
      await g.timing({ kind: 'mash', label: 'Pound on the glass!', count: 10, window: 2.5, retry: false });
      stop(); shrek.idle('idle');
      await g.cinema(async () => {
        gm.place([-0.9, 0.3, -4.9]); gm.turn(N, true);
        outside(); await g.say('window.1', { move: 'wave' });
        inside(); await g.say('window.2');
        outside(); await g.say('window.3');
        shrek.place([0.5, 0, -3.5, W]); gm.place([-1.3, 0.4, -3.5]); face(shrek, gm);
        await g.talk(['window.4', 'window.5', 'window.6'], { shots: ['two', 'ots', 'close'] });
      }, { keepCamera: true });
      shrek.place('window'); outside({ dur: 6, to: { pos: [0.2, 1.7, -7.4] } });
      await charge(g, { text: 'Hold {act} to say what is in your heart', label: 'Speak', bar: 'Heart', color: '#ff6c8a', rate: 0.6, sound: 'heartbeat' });
      await g.cinema(async () => {
        await g.say('window.7'); await g.wait(0.8);
        gm.place([-0.9, 0.3, -4.9]); gm.turn(N, true);
        await g.say('window.8'); shrek.emote('grief'); g.grade({ desat: 0.4 }); await g.wait(1.5); await g.fadeOut(1);
      });
    } },

    { id: 'walkaway', title: 'Walking Away', film: [3618, 3646], stage: 'palace-front', variant: 'quiet', async run(g) {
      g.light('sunset');
      const shrek = g.hero(HERO, 'landing', { kit: 'stroll', face: 'sad' });
      const donkey = g.spawn('donkey', STEED, near(g, 'steps', 2.5, 3, N)), puss = g.spawn('puss', near(g, 'steps', 1, 2.5, N));
      g.music('lonely', { level: 0.5 });
      await g.reach('steps', { text: 'Walk away', r: 3 });
      const B = banter(g); B.add('walkaway.1', 'walkaway.2');
      donkey.follow(shrek, { gap: 3, speed: 2.5 }); puss.follow(shrek, { gap: 2, speed: 2.5 });
      await g.reach('meet', { text: 'Walk away', r: 3 });
      await B.flush(6);
      await g.cinema(async () => {
        await cutTo(g, 'palace-hall', { variant: 'day' }); 
        const c = g.spawn('charming', FAKE, [26, 0, 3.5, E]), f = g.spawn('fiona', FI, [26, 0, 4.5, E]);
        c.walk([45, 0, 3.5], { speed: 1.2 }); f.walk([45, 0, 4.5], { speed: 1.2 });
        const hal = g.spawn('harold', [18, 0, 3.4, E]), lil = g.spawn('lillian', [17.6, 0, 4.7, E]);
        cam(g, { pos: [15.5, 1.9, 4], look: [40, 1.5, 4], fov: 40 }); await g.wait(1.8);
        lil.lookAt(hal); cam(g, { pos: [21, 1.7, 4], look: [17.8, 1.55, 4], fov: 38, dur: 5, to: { pos: [20.4, 1.7, 4] } });
        await g.say('walkaway.3'); hal.emote('fear'); g.fx('sweat', { actor: hal }); await g.wait(1.5);
        await g.fadeOut(1.2);
      });
    } },
  ],
});
