import lines from './lines/farewell.js';
import { chapter, pin, fly, react, idle, circle, prop, breakables, toss, pop, chat, hush, shot, move, frame, line, intro, fix, unfix, beat, mustQte, go, act, extra, trail, end, staged, take, pair, say, facing, N, S, W } from './lib/kit.js';
import { herd, flee, calls } from './lib/games.js';
import { SHIP_AWAY, SEA } from './sets/docks.js';

const DUSK = { variant: 'dusk' };
const aboard = (g, a, off, yaw = 0, base) => a.attach(g.prop('ship'), off, { yaw, base });
function friends(g, c = [-10, 0, -6]) {
  const at = (dx, dz) => facing([c[0] + dx, 0, c[2] + dz], [c[0] + 4, 0, c[2] + 1]);
  const F = { gingy: g.spawn('gingy', at(0.8, 0.6)), pin: g.spawn('pinocchio', at(0, -0.6)), pig1: g.spawn('pig1', 'pig:horst', at(-0.8, 1)), pig2: g.spawn('pig2', 'pig:dieter', at(-1.6, -0.2)), pig3: g.spawn('pig3', 'pig:heimie', at(-1.8, 1.8)), wolf: g.spawn('wolf', at(-1.5, -1.8)) };
  F.all = Object.values(F); return F;
}
const dronkeys = (g, spots) => ['coco', 'peanut', 'bananas', 'coco', 'peanut'].map((c, i) => fly(g, 'dr' + i, 'dronkey:' + c, spots[i], { name: ['Coco', 'Peanut', 'Bananas'][i % 3] }));

export default chapter({
  id: 'farewell', lines, cast: ['shrek', 'fiona', 'donkey', 'puss', 'dragon', 'dronkey', 'cat:white', 'cat:grey', 'cat:calico', 'mouse', 'gingy', 'pinocchio', 'pig', 'wolf', 'lillian', 'captain', 'bird:gull'],
  beats: [
    { id: 'cats', title: 'Too Many Admirers', film: [1075, 1109], set: 'c-docks', stage: DUSK, async run(g) {
      const pu = g.hero('puss', [-24, 0, 7.5, S], { noFall: true });
      const cats = ['white', 'grey', 'calico', 'white', 'grey', 'calico', 'grey'].map((c, i) => g.spawn('cat' + i, 'cat:' + c, i === 0 ? [-24, 0, 8.4, N] : i < 4 ? [-26.5 + i * 0.3, 0, 10, 2.4] : [-21.5 - (i % 3) * 0.4, 0, 4, 2.2]));
      cats.slice(1).forEach(c => c.show(false));
      const mice = g.extras('m', 'mouse', [[0, 2.6, -23.9, S], [0.4, 3.3, -25, S], [-0.3, 4.0, -26.1, S]], { mode: 'fixed' });
      friends(g); g.spawn('dragon', 'dragon');
      g.music('farewell', { level: 0.5 });
      await intro(g, 'intro.1', { pos: [-5, 22, 40], look: [-24, 12, 14], to: { pos: [6, 8, 10], look: [-5, 2, -10] } });
      await g.scene(async () => {
        shot(g, [1.0, 3.6, -22.2], [0, 3.1, -24.6], { fov: 45 });
        await line(g, 'intro.2');
        mice.forEach((m, i) => g.after(i * 0.2, () => g.leap(m, [m.pos[0], 0, -18.5 - i * 0.4], 0.8, { arc: 0.5, spin: 2 })));
        g.sfx('slide_down'); shot(g, [3, 2, -16], [0, 1, -20], { fov: 45 }); await beat(g, 1.3); g.sfx('squeak');
        mice.forEach(m => m.remove());
        g.music('mischief', { level: 0.5 });
        shot(g, [-22.4, 0.7, 7.9], [-24, 0.45, 7.95], { fov: 40 });
        await line(g, 'cats.1', null, { to: cats[0], anim: 'bow' });
        for (let i = 1; i < cats.length; i++) { const a = -2.6 + i * 0.62, to = [-24 + Math.sin(a) * 1.2, 0, 7.5 + Math.cos(a) * 1.2]; cats[i].show(true); g.sfx('meow', { rate: 0.9 + i * 0.07, vol: 0.6 }); cats[i].walk([...to, a + Math.PI], { speed: 3 }); await beat(g, 0.25); }
        pu.turn(2.4, true); shot(g, [-22.2, 1.3, 5.4], [-24, 0.35, 7.6], { fov: 50 });
        await line(g, 'cats.2', null, { anim: 'look_around' });
        g.sfx('hiss'); cats[1].anim('hiss'); cats[2].anim('hiss');
        await line(g, 'cats.3', 'close', { from: cats[0] });
      });
      mice.forEach(m => m.remove()); cats.forEach((c, i) => { c.show(true); c.place([-26 + i * 0.6, 0, 9.3]); c.solid = false; });
      pu.place([-24, 0, 5, N]); g.cam.follow({ snap: true });
      g.secret('lighthouse', [-31, 0, -16]);
      trail(g, [[-24, 0, 3], [-26, 0, -8], [-14, 0, -11], [-6, 0, -1], [0, 0, 5], [0, 0, 16]], 5);
      await flee(g, { text: 'Escape your admirers and reach the ship', via: [[-26, 0, -8], [-14, 0, -11], [-6, 0, -1], [0, 0, 5]], goal: [2, 0, 18], chasers: cats, speed: 5.2, sfx: 'hiss', label: 'Admirers closing in', onCatch() { g.fx('hearts', { pos: pu.top }); g.toast('Smothered in affection!'); } });
      await g.scene(async () => {
        shot(g, [-3, 3, 13], [5, 1.5, 18], { fov: 50 });
        await g.leap(pu, [7, 0.8, 18], 0.7, { arc: 1.2, stay: true }); pu.anim('blow_kiss');
        cats.forEach(c => c.walk([3, 0, 16 + g.rand() * 4], { speed: 4 })); g.sfx('meow'); await beat(g, 1.2);
      });
    } },

    { id: 'family', title: 'Donkey\'s Farewell', film: [1109, 1138], set: 'c-docks', stage: DUSK, async run(g) {
      const dk = g.hero('donkey', 'family', { noFall: true });
      const dr = pin(g.spawn('dragon', 'dragon', { face: 'sad' }));
      const kids = dronkeys(g, [[8, 1.4, -12], [22, 1.5, -1], [26, 1.3, -14], [6, 1.4, -2], [12, 1.6, -15]]);
      friends(g);
      g.music('tender', { level: 0.5 });
      await g.scene(async () => {
        shot(g, [7, 3, 2], [17, 3.5, -8], { fov: 55 }); g.sfx('dragon_roar', { vol: 0.3, rate: 1.3 }); await beat(g, 1);
        await line(g, 'family.1', 'medium', { to: dr });
        dk.anim('blow_kiss'); g.fx('hearts', { pos: dk.top }); await toss(g, 'c-heart', dk.eye, dr.eye, 1, { arc: 1, spin: 0, scale: 0.8 }); dr.emote('love'); g.fx('hearts', { pos: dr.eye, scale: 2 });
      });
      await herd(g, { text: 'Round up the Dronkeys for a goodbye', actors: kids, flee: 2.5, fleeR: 4, area: [4, -17, 30, 0], count: 'Dronkeys', sfx: 'giggle', reach: 1.8,
        onGet(g, d, i) { g.fx('hearts', { pos: d.top, scale: 0.6 }); circle(g, d, () => (g.cine ? dk.pos : dk.at(0, 0, 2.5)), g.cine ? 1.8 : 1.4, { up: 2.2 + (i % 3) * 0.5, speed: 1.5, phase: i * 1.3 }); d.base = 'fly'; if (i === 1) chat(g, 'family.2'); if (i === 2) { g.fx('flame_puff', { pos: d.chest }); g.sfx('sneeze'); g.toast('Bananas sneezes. Again.'); } } });
      await hush(g);
      await g.scene(async () => {
        dk.place('family'); shot(g, [8, 2.4, 1.5], [14, 2.4, -6], { fov: 55 });
        await line(g, 'family.3', null, { anim: 'rear_up' });
        g.fx('hearts', { pos: dk.top, scale: 2 }); g.sfx('aww'); await beat(g, 1.5);
      });
    } },

    { id: 'goodbyes', title: 'Goodbyes', film: [1138, 1188], set: 'c-docks', stage: DUSK, async run(g) {
      const sh = g.hero('shrek', 'start', { noFall: true });
      const F = friends(g), qu = g.spawn('lillian', 'queen'), fi = g.spawn('fiona', [0.5, 0, 8, N], { face: 'sheepish' });
      pin(g.spawn('dragon', 'dragon'));
      const cap = aboard(g, g.spawn('captain', [0, 0, 0]), [0, 1.6, -9], -1.57);
      aboard(g, g.spawn('donkey', [0, 0, 0]), [2.5, 0, -1], -1.57); aboard(g, g.spawn('puss', [0, 0, 0]), [2.8, 0, 1], -1.57);
      g.music('farewell', { level: 0.5 });
      breakables(g, [[-3, 0, -14], [5, 0, -12], [-16, 0, -3], [8, 0, -8]], ['barrel', 'crate']);
      extra(g, F.wolf, 'Shake paws', async () => { F.wolf.anim('handshake'); g.toast('The Wolf lends you a travel bonnet. You decline.'); });
      extra(g, [-8, 0, -14.5], 'Sniff the fish', async () => { sh.anim('sniff'); g.fx('stink', { pos: [-8, 1.2, -16] }); g.toast('Perfectly ripe.'); });
      idle(g, F.all, ['wave', 'nod', 'laugh']);
      await g.useAll({ f: { at: F.gingy, label: 'Say goodbye to your friends' }, q: { at: qu, label: 'Say goodbye to the Queen' } }, { text: 'Say your goodbyes', count: 'Goodbyes', r: 2.6, each: k => g.scene(async () => {
        if (k === 'f') { sh.place(facing([-7.4, 0, -6.6], [-10, 0, -6])); shot(g, [-7.8, 1.3, -2.6], [-10.4, 0.7, -5.8], { fov: 45 }); react(F.all, 'cheer_once'); await line(g, 'friends.1', null, { to: sh }); }
        else { sh.place(facing([-4.2, 0, -8.4], qu.pos)); qu.turn(sh, true); await line(g, 'friends.2', 'medium', { to: sh }); sh.anim('bow'); await beat(g, 0.8); }
      }) });
      trail(g, [[-1, 0, -1], [0.5, 0, 5]], 4);
      await go(g, fi, 'Find Fiona on the pier', { r: 2.5 });
      await g.scene(async () => {
        sh.place([1, 0, 9.5, N]); fi.place([1, 0, 7.6, S]); g.music('tender', { level: 0.5 });
        await say(g, ['fiona.1', 'fiona.2'], { side: 1 });
      });
      sh.place([1, 0, 9.5, N]); fi.place([1, 0, 7.6, S]);
      fix(g, [-2.8, 2.1, 8.5], [1, 1.6, 8.5], { fov: 50, keep: [sh, fi] });
      await calls(g, { text: 'Show Fiona your diplomatic skills', labels: { attack: 'Persuasion', heavy: 'Reason' }, calls: [{ a: 'attack', text: 'Raise your right fist: Persuasion', clip: 'jab' }, { a: 'heavy', text: 'Raise your left fist: Reason', clip: 'jab2' }], onStep(g, i, ok, c) { sh.anim(c.clip); g.sfx('whoosh'); fi.emote('bored'); } });
      await g.scene(async () => {
        await line(g, 'fiona.3', 'medium', { to: fi, anim: 'laugh' });
        fi.emote('sad'); await line(g, 'fiona.4', 'close', { to: fi });
        await line(g, 'fiona.5', 'close', { to: sh });
        g.sfx('foghorn'); shot(g, [-2, 3, 4], cap, { fov: 40 }); await g.say('fiona.6');
        await line(g, 'fiona.7', 'close', { to: fi });
        pair(g, sh, fi, { yaw: W, min: 4.5 }); sh.anim('kiss'); fi.anim('kiss'); g.sfx('kiss'); await beat(g, 1.5);
      });
      trail(g, [[1, 0, 11], [2.5, 0, 17]], 4);
      await act(g, 'gangway', 'Board the ship', 'Board the ship');
      await g.fadeOut(0.5);
    } },

    { id: 'castoff', title: 'Anchors Aweigh', film: [1188, 1200], set: 'ship', stage: { variant: 'harbour' }, async run(g) {
      const sh = g.hero('shrek', 'start', { cam: { dist: 4.5 } });
      const cap = g.spawn('captain', 'captain', { held: 'horn' }), dk = g.spawn('donkey', [-1.8, 0, -3, 0.5]), pu = g.spawn('puss', [2, 0, -2, -0.5]);
      const capstan = prop(g, 'capstan', 'c-capstan', [0, 0, 7.5]);
      const ropes = [[3, 0, 4], [-3, 0, -1]].map((p, i) => prop(g, 'rope' + i, 'c-rope', p, { scale: 1.4 }));
      g.music('voyage', { level: 0.6 }); g.sfx('bell');
      trail(g, [[0.5, 0, -2], [2, 0, 3]], 4);
      await g.useAll({
        a: { at: ropes[0], label: 'Cast off the bow line' }, b: { at: ropes[1], label: 'Cast off the stern line' }, c: { at: [0, 0, 6], label: 'Raise the anchor' }, d: { at: [1.2, 0, 1], label: 'Unfurl the mainsail' },
      }, { text: 'Get the ship under way', count: 'Chores', each: async k => {
        if (k === 'a' || k === 'b') { const r = ropes[k === 'a' ? 0 : 1]; sh.anim('throw'); g.sfx('rope'); await g.leap(r, [r.pos[0] * 3, -3, r.pos[2]], 0.6, { arc: 1.5 }); g.fx('splash', { pos: r.pos }); g.sfx('splash'); r.remove(); return; }
        if (k === 'c') { sh.place([0, 0, 6, S]); fix(g, [3.0, 1.9, 3.6], [0, 1.1, 6.6], { fov: 55, keep: [sh, capstan] }); }
        else { sh.place([1.3, 0, 1.2, W]); fix(g, [2.6, 2.0, -2.6], [0.8, 1.3, 1.4], { fov: 55 }); }
        if (k === 'c') { sh.pose('push'); await g.game('mash', { text: 'Heave up the anchor', label: 'Heave!', count: 14, sfx: 'chain', quiet: true, onStep(g, i) { capstan.state = i / 14; } }); sh.pose('idle'); }
        else { sh.pose('tug'); await g.game('sequence', { text: 'Work the rigging', steps: ['attack', 'jump', 'attack', 'heavy', 'jump'], labels: { attack: 'Haul', jump: 'Hoist', heavy: 'Tie off' }, quiet: true, onStep(g, i, ok) { g.sfx(ok ? 'rope' : 'creak'); sh.boing(0.3); if (ok) g.fx('dust', { pos: [0, 3 + i, 2] }); } }); sh.pose('idle'); g.sfx('wind_gust'); }
        unfix(g);
      } });
      await g.scene(async () => {
        cap.pose('play_horn'); g.sfx('foghorn');
        move(g, [22, 6, 24], [26, 10, 10], [0, 6, 0], 4, { fov: 50 });
        const sky = prop(g, 'sky', 'c-skywriting', [90, 36, -20, -Math.PI / 2], { scale: 1.3, visible: false });
        const kids = dronkeys(g, [0, 1, 2, 3, 4].map(i => [70, 30 + i, -40 + i * 2]));
        kids.forEach((d, i) => { d.base = 'fly'; d.go([75, 36 + i, -5 + i * 2], { speed: 10 }); g.emit('trail', { actor: d, color: '#fff0e0' }); });
        await beat(g, 1.5);
        shot(g, [40, 20, -20], [90, 40, -20], { fov: 50, fit: 38, aperture: 0 }); pop(g, sky, 1.5); g.sfx('aww'); await beat(g, 2.5);
      });
    } },

    { id: 'news', title: 'One Last Thing', film: [1200, 1267], set: 'c-docks', stage: { variant: 'away' }, async run(g) {
      const fi = g.hero('fiona', [0, 0, 4, S], { noFall: true });
      const sh = pin(g.spawn('shrek', 'deck')), dk = pin(g.spawn('donkey', 'deckL')), pu = pin(g.spawn('puss', 'deckR'));
      const [X, Y, Z] = SHIP_AWAY, D = Y + 1.6;
      const cap = pin(g.spawn('captain', [X - 1.8, D, Z - 9.5, N], { held: 'horn' }));
      const F = friends(g, [-3.5, 0, 31]); const qu = g.spawn('lillian', [4.5, 0, 30.5, -0.5]);
      F.all.forEach(a => a.turn(S, true));
      prop(g, 'plate', 'c-nameplate', [X, Y - 0.6, Z - 13.5, N], { scale: 0.8 });
      g.music('voyage', { level: 0.5 });
      await g.scene(async () => {
        shot(g, [-2.5, 1.5, 35], [-4.5, 0.8, 31.5], { fov: 45 }); react(F.all, 'wave', 'love');
        await line(g, 'sail.1');
        shot(g, dk.at(1, 1.8, 3.5), dk, { fov: 40 }); await line(g, 'sail.2', null, { anim: 'wave' });
        frame(g, fi, 'close'); fi.emote('determined'); await beat(g, 0.8);
      });
      trail(g, [[0, 0, 8], [0, 0, 30]], 10);
      await go(g, [0, 0, 34], 'Run after the ship!', { r: 2 });
      const onF = () => shot(g, [1.2, 1.9, 39.5], fi, { fov: 38 }), onS = () => shot(g, [X + 1.2, D + 2.2, Z - 16], sh, { fov: 38 }), wide = () => shot(g, [-6, 5, 26], [X, 5, Z - 8], { fov: 50 });
      await g.scene(async () => {
        fi.place([0, 0, 35, S]);
        wide(); await line(g, 'news.1', null, { anim: 'wave' });
        onS(); await line(g, 'news.2', null, { anim: 'wave' });
      });
      fi.place([0, 0, 35, S]);
      fix(g, [2.5, 2.6, 30.5], [X, 4, Z - 12], { fov: 50 });
      await mustQte(g, 'Take a deep breath and shout', { kind: 'hold', holdSec: 1 });
      await g.scene(async () => {
        onF(); const l = g.say('news.3'); await g.wait(g.quick ? 0.05 : g.lineDur(g.lineDef('news.3')) * 0.8);
        cap.pose('play_horn'); g.sfx('foghorn'); g.shake(0.2); await l; cap.pose('idle');
        onS(); await line(g, 'news.4', null, { anim: 'laugh' });
        onF(); fi.anim('facepalm'); await beat(g, 1);
      });
      take(g, sh); sh.mode = 'fixed';
      cap.pose('play_horn'); fix(g, [X + 2.5, D + 2.6, Z - 16.5], [X - 1, D + 1.4, Z - 10.5], { fov: 50, keep: [sh, cap] });
      await mustQte(g, 'Confiscate that horn!', { action: 'attack' });
      await g.scene(async () => {
        shot(g, [X + 3, D + 3, Z - 17], [X - 1, D + 1.5, Z - 11], { fov: 50 });
        cap.pose('idle'); cap.hold(null); sh.anim('throw'); cap.anim('gasp');
        await toss(g, 'c-horn', sh.at(0, 2, 0), [X - 9, SEA, Z - 16], 0.9, { arc: 3, spin: 3, scale: 1.5 }); g.fx('splash', { pos: [X - 9, SEA, Z - 16] }); g.sfx('splash');
        onS(); await line(g, 'news.5');
        g.music('none');
        onF(); await line(g, 'news.6', null, { anim: 'cheer_once' });
        g.sfx('cheer'); g.music('triumph', { level: 0.6 }); react(F.all, 'celebrate', 'grin'); F.all.forEach(a => a.pose('cheer')); qu.pose('clap');
        g.fx('confetti', { pos: [0, 3, 32], scale: 2 });
        onS(); sh.emote('surprise'); await beat(g, 1); await line(g, 'news.7');
        onF(); await line(g, 'news.8', null, { anim: 'wave' });
        onS(); await line(g, 'news.9', null, { anim: 'thumbs_up' });
        qu.place([1.3, 0, 34.6, -0.6]); shot(g, [2.5, 2, 40], [0.6, 1.5, 35], { fov: 40 }); fi.emote('love'); await beat(g, 1.5);
      });
      sh.emote('fear');
      fix(g, [X + 0.8, D + 2.4, Z - 15.2], [X, D + 1.75, Z - 11.8], { fov: 42 });
      await staged(g, 'balance', { text: 'Keep smiling. Just keep smiling.', label: 'Forced smile', dur: 5, drift: 0.7, quiet: true, onTick(g, s) { sh.roll = (s.v - 0.5) * 0.3; sh.emote(s.ok ? 'grin' : 'fear'); }, onStep(g, i, ok) { if (!ok) g.fx('sweat', { pos: sh.top }); } });
      await g.scene(async () => {
        sh.emote('dizzy');
        await g.leap(dk, [X + 1.8, D + 1.0, Z - 12.6, N], 0.5, { arc: 0.6, stay: true });
        shot(g, [X + 3, D + 2.6, Z - 16.5], dk, { fov: 42 }); dk.pose('cheer'); await line(g, 'news.10');
        await g.leap(pu, [X - 1.4, D + 1.0, Z - 12.7, N], 0.5, { arc: 0.6, stay: true });
        shot(g, [X - 1.8, D + 1.8, Z - 14.6], pu, { fov: 38 });
        const l = g.say('news.11'); await g.wait(g.quick ? 0.05 : g.lineDur(g.lineDef('news.11')) * 0.85);
        g.sfx('foghorn', { vol: 1 }); g.shake(0.3); await l;
        shot(g, [0, 6, 30], [X, 8, Z], { fov: 50, to: { pos: [0, 10, 26] }, dur: 4 });
        g.emit('fog', { pos: [X, 4, Z], size: [60, 10, 40] }); await beat(g, 2);
        await end(g, 1.2);
      });
    } },
  ],
});
