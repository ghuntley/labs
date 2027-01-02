// 17. Pirate Ambush
import lines from './lines/pirates.js';
import * as Q from './play/lib.js';
import { dodge, crank, charge, rain } from './play/games.js';
const { talk, scene, shot, chat, span, thing, up } = Q;

const G = (x, z, yaw = 0) => [x, 16, z, yaw];
const AM = { variant: 'morning' };
const PIANO = G(0, -71, 0), EDGE = ['west', 'east', 'nw', 'ne', 'sw', 'se'];

function gang(g, at = G(0, -57, Q.N)) {
  const shrek = g.hero('shrek', at, { cam: { dist: 7 } });
  return { shrek, ...Q.party(g, shrek, { who: ['donkey', 'puss', 'artie'] }) };
}
// Hook at his piano, back to the clearing.
function piano(g) {
  const p = thing(g, 'wilds/piano', PIANO, { size: [1.7, 1.4, 0.6], solid: true, cam: false });
  const hook = g.spawn('hook', G(0, -70.1, Q.N)); Q.sit(hook, 0.55, 'play_piano'); hook.mode = 'fixed';
  return { p, hook };
}
const rise = hook => { Q.stand(hook); hook.place(G(0, -69.3, 0)); };

export default {
  id: 'pirates', lines, sets: ['q-wilds'], cast: ['shrek', 'artie', 'donkey', 'puss', 'merlin', 'hook', 'tree:ed', 'tree:steve', 'pirate:deckhand', 'pirate:pegleg', 'pirate:burly'], fx: ['explosion', 'cannon', 'leaves'],
  beats: [
    { id: 'wake', title: 'Suspiciously peaceful', film: [3139, 3162], set: 'q-wilds', stage: AM, async run(g) {
      const shrek = Q.lie(g.hero('shrek', G(-2, -58, 0.5)));
      const artie = Q.lie(g.spawn('artie', G(3, -60, -1))), donkey = Q.lie(g.spawn('donkey', G(-4, -62, 1))), puss = Q.lie(g.spawn('puss', G(1, -55, 2)));
      const ed = g.spawn('ed', 'tree:ed', G(-6, -66, Q.N), { name: 'Ed' }), steve = g.spawn('steve', 'tree:steve', G(7, -65, Q.N), { name: 'Steve' });
      const bird = g.spawn('bird', 'bird:bluebird', up(ed.pos, 3.2, 1, 0), { mode: 'fixed' });
      for (const a of [shrek, artie, donkey, puss]) a.emote('sleep');
      g.music('fairytale', { level: 0.4 });
      await Q.opening(g, 'intro.1', [3.6, 17.2, -51.8], [-1.2, 17.6, -62], [2.6, 17.1, -53.2], { fov: 42, look2: [-1.5, 17.2, -61], during: () => { g.sfx('tweet'); g.after(3, () => { ed.anim('shove'); g.fx('feathers', { pos: bird.pos }); g.sfx('tweet', { rate: 1.5 }); g.leap(bird, up(bird.pos, 8, 10, 5), 1, { arc: 2, stay: true }).then(() => bird.remove()); }); } });
      g.control('none'); shot(g, [1, 18, -54.5], up(shrek.pos, 0.6), { fov: 45 });
      await g.game('mash', { text: 'Wake yourself up', label: 'Stretch', count: 8, quiet: true, sfx: 'grunt' });
      Q.stand(shrek); shrek.emote('neutral'); shrek.anim('yawn'); g.control('walk'); Q.unfollow(g);
      chat(g, 'wake.1');
      g.secret('acorn', [15, -70]); g.coinRing(G(0, -60), 7, 10);
      Q.smashables(g, [[-10, -58], [10, -57], [-5, -51]], ['leafpile', 'barrel', 'leafpile']);
      Q.extra(g, [12, -62], 'Poke the stacked stones', async () => { g.sfx('knock'); g.fx('leaves', { pos: steve.top }); g.toast('The stones wobble. Somewhere, a tree coughs.', 2.5); });
      let n = 0;
      await g.useAll({ donkey: { at: donkey, label: 'Wake Donkey' }, puss: { at: puss, label: 'Wake Puss' }, artie: { at: artie, label: 'Wake Artie' } }, { text: 'Wake the others', count: 'Awake', r: 2.6, each: async k => {
        const a = g.actor(k); n++;
        // the trees creep closer whenever nobody looks
        for (const t of [ed, steve]) { const to = Q.mix3(t.pos, shrek.pos, 0.25); t.place([to[0], 16, to[2]]); }
        g.sfx('creak_tree', { vol: 0.6 });
        if (n === 1) chat(g, 'wake.2');
        Q.stand(a); a.emote('neutral'); a.anim(k === 'puss' ? 'yawn' : 'wake', { dur: 1 }); g.sfx(k === 'donkey' ? 'bray' : k === 'puss' ? 'meow' : 'grunt', { vol: 0.5 });
        if (k === 'artie') { await Q.spoken(g); chat(g, 'wake.3'); g.leap(a, a.at(0, 0, 1.5), 0.5, { arc: 0.8 }); }
        else a.follow(shrek);
      } });
      await scene(g, async () => {
        Q.gather(g, [donkey, puss, artie]);
        const c = shrek.pos; ed.place([Q.clamp(c[0] - 3, -10, 10), 16, Q.clamp(c[2] - 5, -72, -52)]); steve.place([Q.clamp(c[0] + 3.5, -10, 10), 16, Q.clamp(c[2] - 5.5, -72, -52)]);
        g.music('villain_comic'); g.sfx('creak_tree');
        ed.turn(shrek); steve.turn(shrek); Q.turnAll([shrek, artie, donkey, puss], ed);
        await talk(g, span(g, 'wake', 4), { 4: { cam: 'low', to: shrek, anim: 'wave' }, 5: { cam: 'medium', to: shrek, anim: 'taunt', react: [[donkey, 'startle', 'fear']] } });
      });
    } },

    { id: 'piano', title: "They've brought a piano", film: [3162, 3183], set: 'q-wilds', stage: AM, async run(g) {
      const { shrek, artie, donkey, puss } = gang(g);
      const { hook } = piano(g);
      const ed = g.spawn('ed', 'tree:ed', G(-1.6, -66, 0), { name: 'Ed' }), steve = g.spawn('steve', 'tree:steve', G(1.6, -66.5, 0), { name: 'Steve' });
      g.music('pirates', { level: 0.8 }); g.sfx('piano_sting');
      await scene(g, async () => {
        Q.gather(g, [donkey, puss, artie]);
        await talk(g, 'piano.1', { 1: { cam: 'full', front: true, anim: 'rear_up' } });
        shot(g, [0.6, 17.5, -62], [0, 17.2, -70.5], { fov: 40, to: [2.0, 17.5, -67.2], look2: [0, 17.1, -70.6], dur: 4 });
        ed.walk(G(-6, -67)); steve.walk(G(6, -67.5)); g.fx('music_notes', { pos: up(PIANO, 1.8) });
        await Q.pause(g, 2.2); g.sfx('piano_sting', { rate: 0.8 }); rise(hook);
        await talk(g, span(g, 'piano', 2, 5), { 2: { cam: 'medium', anim: 'point', to: shrek }, 3: { cam: 'close', to: shrek, push: 0.12 }, 4: { cam: 'close', to: hook }, 5: { cam: 'low', anim: 'draw', with: () => hook.hold('cutlass') } });
      });
      // Pirates swing in on ropes.
      Q.arrange(g, { shrek: G(0, -60, Q.N) }); Q.gather(g, [donkey, puss, artie]);
      for (const a of [donkey, puss, artie]) Q.run(a, G(a.pos[0] * 0.5 + (a === donkey ? -5 : 5), -55));
      shot(g, [0, 19.5, -52], [0, 17.5, -62], { fov: 55, aperture: 0 });
      await dodge(g, { text: 'Dodge the swinging pirates!', at: G(0, -60), yaw: Q.N, n: 7, gap: 2.8, warn: 1.3, warnSfx: 'rope',
        spawn: (g, h) => { const a = g.spawn('sw' + h.i, h.i % 2 ? 'pirate:burly' : 'pirate:deckhand', up(h.pos, 6, 0, -10), { mode: 'fixed', base: 'hang', held: 'cutlass' }); h.rope = Q.rope(g, up(h.pos, 12, 0, -4), a.id, { bo: [0, 2, 0], bs: 'handL', sag: 0 }); return a; },
        move: (g, h, u) => { const a = -1 + u * 1.0 + Math.max(0, h.t - h.warn) * 1.5; h.obj.pos = up(h.pos, 10 - Math.cos(a) * 10, 0, -Math.sin(a) * 10); },
        strike: (g, h, hit) => { if (hit) g.fx('hit', { pos: shrek.chest }); },
        clear: (g, h) => { h.obj.remove(); h.rope.remove(); } });
      const peg = g.spawn('pirate', 'pirate:pegleg', G(4, -64, 0), { held: 'cutlass' });
      await scene(g, async () => {
        peg.place(G(4, -63.5, -0.4)); g.fx('land_dust', { pos: peg.pos }); peg.pose('struggle');
        await talk(g, 'piano.6', { 6: { cam: 'full', front: true, zoom: 0.8 } });
      });
    } },

    { id: 'brawl', title: 'Have at them', film: [3183, 3205], set: 'q-wilds', stage: AM, async run(g) {
      const { shrek, artie, donkey, puss } = gang(g, G(0, -60, Q.N));
      const { hook } = piano(g);
      const merlin = g.spawn('merlin', G(0.6, -70.1, Q.N), { visible: false });
      Q.smashables(g, [[-8, -62], [8, -63], [-6, -54], [6, -55], [0, -52]], ['barrel', 'crate']);
      g.music('pirates', { level: 0.9 });
      // Team move: duck Artie under a blade, then lift him for the kick.
      const foe = g.spawn('raider', 'pirate:burly', G(1.5, -62, 0), { held: 'cutlass' });
      await scene(g, async () => {
        foe.place(G(5.2, -65, 0)); Q.arrange(g, { artie: G(5, -63.5, Q.N), shrek: G(3.5, -63.3, 2.4), donkey: G(-4, -58, 2), puss: G(-3, -56.5, 2) });
        shot(g, [9, 17.8, -61.5], [4.6, 17.4, -64], { fov: 48 });
        foe.anim('windup_heavy', { hold: true }); await g.say('fight.1');
        await Q.mustQte(g, 'Duck Artie!', { action: 'dodge' });
        shrek.anim('shove'); artie.pose('cower'); foe.anim('slash'); g.sfx('swish'); await Q.pause(g, 0.5);
        await Q.mustQte(g, 'Lift him up!', { action: 'grab' });
        shrek.pose('carry'); artie.attach(shrek, [0, 2.1, 0.3], { base: 'carried' }); shrek.turn(foe, true);
        artie.anim('kick_high'); await Q.pause(g, 0.25);
        await Q.fling(g, foe, G(6.5, -69)); foe.remove();
        Q.free(artie); artie.place(G(5, -63.5, -1.5)); shrek.pose('idle');
        await talk(g, 'fight.2', { 2: { cam: 'medium', to: shrek, anim: 'fist_pump' } });
      });
      await g.brawl({ text: 'Fend off the pirates', allies: ['donkey', 'puss', 'artie'], music: 'brawl', waves: [
        { foes: [{ type: 'pirate', at: EDGE, n: 5 }], start: () => chat(g, 'fight.4') },
        { title: 'More sea dogs', foes: [{ type: 'pirate', at: EDGE, n: 4 }, { type: 'archer', cast: 'pirate:deckhand', at: 'ne' }], start: () => chat(g, ['fight.3', 'fight.5']) },
        { title: 'A duet', foes: [{ type: 'brute', at: 'west' }, { type: 'pirate', at: EDGE, n: 3 }], start: () => { merlin.show(true); Q.sit(merlin, 0.55, 'play_piano'); merlin.mode = 'fixed'; hook.pos[0] = -0.5; chat(g, ['fight.6', 'fight.7'], { after: id => { if (id === 'fight.7') { hook.anim('shove'); Q.free(merlin); Q.fling(g, merlin, G(4, -73), { arc: 1 }); } } }); g.fx('music_notes', { pos: up(PIANO, 2) }); } },
      ] });
    } },

    { id: 'plank', title: 'Walk the plank', film: [3205, 3226], set: 'q-wilds', stage: AM, async run(g) {
      const { shrek, artie, donkey, puss } = gang(g, G(0, -60, Q.N));
      const { hook } = piano(g); rise(hook); hook.place(G(0, -66, 0)); hook.hold('cutlass');
      const ed = g.spawn('ed', 'tree:ed', G(-11, -66, 1), { name: 'Ed' }), steve = g.spawn('steve', 'tree:steve', G(11, -66, -1), { name: 'Steve' });
      await g.brawl({ text: 'Chop the evil trees down to size', music: 'brawl_big', allies: ['puss', 'donkey', 'artie'], foes: [{ type: 'tree', actor: ed, hp: 220, floor: 0.2, name: 'Ed' }, { type: 'tree', actor: steve, hp: 220, floor: 0.2, name: 'Steve' }, { type: 'pirate', at: EDGE, n: 3 }],
        until: (g, enc) => (ed.f && steve.f && ed.hp + steve.hp <= (ed.maxHp + steve.maxHp) * 0.25) || enc.t > 70 });
      for (const [t, at] of [[ed, G(-11, -68, 1)], [steve, G(11, -68, -1)]]) { Q.revive(g, t); t.run(at, { speed: 4 }); }
      g.play.heal(60);
      // Duel with Hook while the trees drop branches.
      const stop = rain(g, { every: 4, r: 2, dmg: 8, warnSfx: 'creak_tree', make: (g, h) => thing(g, 'firewood', up(h.pos, 10), { data: { s: 2.5 } }), move: (g, h, u) => { h.obj.pos[1] = h.pos[1] + 10 * (1 - u * u); h.obj.rot[0] = u * 5; },
        hit: (g, h) => { h.obj.remove(); g.fx('splinters', { pos: h.pos }); g.fx('leaves', { pos: h.pos }); g.sfx('wood_break'); } });
      await Q.duel(g, { type: 'boss_hook', actor: hook, hp: 320 }, 0.3, { text: 'Take on Captain Hook', music: 'boss', allies: ['puss', 'donkey'], limit: 75 });
      stop(); Q.revive(g, hook); Q.gather(g, [donkey, puss, artie]);

      // The plank over a stump, with a chest waiting at the end.
      const S0 = G(-4, -58);
      await scene(g, async () => {
        await Q.blink(g, () => {
          thing(g, 'stump', S0, { v: { r: 0.6, h: 0.8 } }); thing(g, 'plank', up(S0, 0.85), { v: { len: 6 } });
          thing(g, 'wilds/bigchest', [...up(S0, 0, 0, 4.2), Q.N], { id: 'chest' }); thing(g, 'wilds/biglid', up(S0, 1, 0, 4.85), { id: 'lid', rot: [-1.9, Q.N, 0] });
          Q.hold(shrek, [...up(S0, 0.9, 0, -1.5), Q.N], 'balance'); hook.place(G(-1, -63, -0.6));
          Q.arrange(g, { artie: G(5, -60), donkey: G(6.5, -61), puss: G(5.5, -62) }); ed.place(G(9.5, -62.5, -1.2)); steve.place(G(2.4, -63.5, 0.9));
        });
        await talk(g, 'plank.1', { 1: { cam: 'medium', anim: 'point' } });
      });
      const crew = g.extras('crew', ['pirate:deckhand', 'pirate:burly', 'pirate:pegleg'], [up(S0, 0, -1.2, -4.5), up(S0, 0, 1.2, -4.8), up(S0, 0, 0, -5.5)], { held: 'cutlass', base: 'fight_idle' });
      crew[0].data.voice = 'pirate';
      shot(g, up(S0, 3, 7, 1), up(S0, 1.6, 0, 0.5), { fov: 50 });
      chat(g, ['plank.2', 'plank.3']);
      await g.game('balance', { text: 'Keep your balance on the plank', label: 'Balance', dur: 7, drift: 0.9, quiet: true,
        onTick: (g, s) => { shrek.pos[2] = S0[2] - 1.5 + s.prog * 4.2; shrek.roll = (s.v - 0.5) * 0.7; }, onStep: (g, i, ok) => { if (!ok) { g.rand.pick(crew).anim('thrust'); g.sfx('swish'); } } });
      await Q.spoken(g);
      const lid = g.prop('lid');
      await scene(g, async () => {
        shrek.roll = 0; await g.leap(shrek, up(S0, 0.1, 0, 4.2), 0.6, { arc: 0.5, clip: 'fall', stay: true });
        shrek.pose('cower'); await lid.to({ rot: [-0.5, Q.N, 0] }, 0.3); g.sfx('door_slam'); g.shake(0.4);
        // friends netted
        const net = thing(g, 'net', G(5.8, -61), { id: 'net' });
        shot(g, [3.4, 18.0, -55.8], [5.8, 18.9, -61], { fov: 44 });
        [artie, donkey, puss].forEach((a, i) => a.attach(net, [(i - 1) * 0.6, 0.3, (i % 2) * 0.4], { base: 'struggle' }));
        g.sfx('rope'); await net.to({ pos: [5.8, 17.3, -61] }, 1);
        thing(g, 'wilds/cannon', G(5.8, -52, Q.N), { id: 'cannon' }); thing(g, 'wilds/cannonballs', G(7.2, -52));
        crew[1].place(G(4.4, -51.6, 2.6));
        await talk(g, span(g, 'chest', 1, 2), { 1: { cam: 'keep' }, 2: { shot: [[8.2, 17.8, -49.2], [5.6, 17.9, -58], { fov: 44 }], with: () => { g.emit('fuse', { pos: [5.8, 17.2, -51.2] }); g.sfx('fuse'); } } });
      });
      shot(g, up(S0, 2.6, 4.5, 0.5), up(S0, 1, 0, 4.2), { fov: 48 });
      crew.forEach((c, i) => i !== 1 && c.place(up(S0, 0, i ? 1.6 : -1.6, 4.2), i ? -Q.E : Q.E));
      await g.game('mash', { text: 'Burst out of the chest!', label: 'Push', count: 18, sfx: 'door_bash', onTick: (g, s) => { lid.rot[0] = -0.5 - s.v * 0.8 - s.kick * 0.15; } });
      await scene(g, async () => {
        Q.free(shrek); shrek.place([...up(S0, 0, 1.9, 4.6), 1.2]); lid.to({ rot: [-2, Q.N, 0] }, 0.2); g.fx('coins', { pos: up(S0, 1, 0, 4.2) }); g.shake(0.5);
        Q.fling(g, crew[0], up(S0, 0, -6, 6)); Q.fling(g, crew[2], up(S0, 0, 5, 8));
        await talk(g, 'chest.3', { 3: { shot: [up(S0, 1.2, 5.6, 6.2), up(S0, 1.7, 1.9, 4.6), { fov: 48 }], anim: 'roar' } });
      });
    } },

    { id: 'cannon', title: 'Point that somewhere else', film: [3226, 3266], set: 'q-wilds', stage: AM, async run(g) {
      const shrek = g.hero('shrek', G(-4, -55, Q.E));
      const { p, hook } = piano(g);
      const net = thing(g, 'net', [5.8, 17.3, -61]);
      const pals = ['artie', 'donkey', 'puss'].map((id, i) => g.spawn(id, G(5.8, -61)).attach(net, [(i - 1) * 0.6, 0.3, (i % 2) * 0.4], { base: 'struggle' }));
      const [artie, donkey, puss] = pals;
      const cannon = thing(g, 'wilds/cannon', G(5.8, -52, Q.N), { size: [1.2, 1.2, 2] });
      const fuse = g.emit('fuse', { pos: [5.8, 17.2, -51.2] });
      const ed = g.spawn('ed', 'tree:ed', G(9.5, -62.5, -1.2), { name: 'Ed' }), steve = g.spawn('steve', 'tree:steve', G(2.4, -63.5, 0.9), { name: 'Steve' });
      const crew = g.extras('crew', ['pirate:deckhand', 'pirate:burly', 'pirate:pegleg'], [G(7.5, -52, Q.N), G(3, -54), G(-2, -66)], { held: 'cutlass' });
      g.music('brawl_big', { level: 0.9 });
      await g.brawl({ text: 'Clear the way to the cannon', foes: [{ type: 'pirate', actor: crew[1] }, { type: 'pirate', actor: crew[0] }, { type: 'pirate', at: ['se', 'east'], n: 2 }] });
      crew[0].remove(); crew[1].remove();
      await Q.act(g, G(5.8, -50.6), 'Grab the cannon', { text: 'Reach the cannon before it fires!', anim: 'grab', r: 2.5 });
      chat(g, 'chest.4');
      shot(g, [9.5, 19.5, -46.5], [4.5, 16.6, -56], { fov: 50, aperture: 0, also: cannon });
      const aim = Q.yawTo(cannon.pos, PIANO), y0 = Q.N;
      shrek.pose('push');
      await crank(g, { text: 'Swing the cannon toward the piano', label: 'Heave', onTick: (g, s) => { const y = Q.lerp(y0, aim < 0 ? aim + Q.TAU : aim, Q.clamp(s.v)); cannon.rot[1] = cannon.yaw = y; shrek.pos = Q.local(cannon.pos, y, 0, 0, -1.8); shrek.yaw = y; } });
      await charge(g, { text: 'Fire!', label: 'Fire', good: 'BOOM!', quiet: true });
      shrek.pose('idle'); fuse.stop();
      await scene(g, async () => {
        const muzzle = Q.local(cannon.pos, cannon.yaw, 0, 1, 1.3);
        // clear the line of fire
        steve.place(G(3.6, -65.2, 0.5)); crew[2].place(G(-5, -68, 0.5));
        shot(g, Q.local(cannon.pos, cannon.yaw, 5, 1.7, -3.6), Q.local(cannon.pos, cannon.yaw, 0, 1.2, 0.4), { fov: 46, also: shrek });
        g.fx('cannon', { pos: muzzle, dir: Q.fwd(cannon.yaw) }); g.sfx('cannon'); g.shake(0.6);
        rise(hook); g.leap(hook, G(4, -68), 0.8, { arc: 1.5 });
        await Q.pause(g, 0.6);
        shot(g, [1.5, 17.8, -62.5], up(PIANO, 1.2, 1.2), { fov: 48 });
        await Q.lob(g, 'cannonball', muzzle, up(PIANO, 1), { dur: 0.7, arc: 1 });
        p.remove(); thing(g, 'wreckage', PIANO); g.fx('explosion', { pos: up(PIANO, 1), scale: 1.5 }); g.fx('splinters', { pos: up(PIANO, 1), scale: 3 }); g.fx('music_notes', { pos: up(PIANO, 2) });
        g.sfx('explosion'); g.sfx('piano_sting', { rate: 0.6 }); g.shake(0.8); g.flash(0.5);
        await talk(g, 'boom.1', { 1: { cam: 'medium', front: true, anim: 'tantrum' } });
        shot(g, [0, 19.5, -55], [4, 17.5, -66], { fov: 55 });
        await net.to({ pos: G(5.8, -61) }, 0.5); net.remove(); pals.forEach((a, i) => { Q.free(a); a.place(G(4.5 + i * 1.3, -60 + i, Q.N)); });
        for (const a of [ed, steve, crew[2]]) a.run(G(a.pos[0] * 2 + 20, -80), { speed: 6, direct: true });
        await talk(g, 'boom.2', { 2: { cam: 'keep', anim: 'fist_pump' } });
        await Q.run(shrek, Q.rel(g, hook, 0, 1.8)); Q.face(shrek, hook); g.music('villain', { level: 0.5 });
        await talk(g, 'grab', { 1: { cam: 'ots', anim: 'grab', pre: () => { hook.hold(null); } }, 2: { cam: 'close', anim: 'laugh' } });
        // Hook is snagged and hauled off.
        steve.place(hook.at(0, 0, -2)); steve.run(G(30, -85), { speed: 7, direct: true }); hook.attach(steve, [0, 2.5, -1], { base: 'hang' }); g.sfx('boing');
        await Q.pause(g, 1.2); hook.remove(); steve.remove(); ed.remove(); crew[2].remove();
        g.music('sorrow', { level: 0.5 });
        await Q.moveAll(g, { puss: Q.rel(g, shrek, 0.9, 2.4), donkey: Q.rel(g, shrek, -1.3, 2.8), artie: Q.rel(g, shrek, 0.1, 3.6) }, { run: true, timeout: 3 });
        Q.turnAll(pals, shrek, true);
        await talk(g, 'worry', { 1: { cam: 'medium', to: shrek }, 2: { cam: 'medium', to: shrek, side: -1 }, 3: { cam: 'close', to: artie, anim: 'sigh' }, 4: { cam: 'close', to: shrek, with: async () => { await g.wait(1.5); g.fx('idea', { pos: artie.top, actor: artie }); g.sfx('chime'); artie.turn('door'); } } });
        shot(g, artie.at(1, 2, -3), [0, 17.5, -80], { fov: 40, push: 0.2, dur: 3 }); await Q.pause(g, 1.5); await Q.outro(g);
      });
    } },
  ],
};
