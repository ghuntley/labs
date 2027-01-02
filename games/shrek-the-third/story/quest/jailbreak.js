// 21. Jailbreak
import lines from './lines/jailbreak.js';
import * as Q from './play/lib.js';
import { charge, timing, crank } from './play/games.js';
import { at, open, shut, group } from './play/stage.js';
const { talk, scene, shot, chat, span, thing, up } = Q;

const GOWNS = ['lillian', 'snow', 'cinderella', 'beauty', 'doris'];
function cell(g, p = 'center') {
  const fiona = g.hero('fiona', p, { cam: { dist: 4.5 } });
  const c = group(g, GOWNS, ['lillian', 'snow', 'cindy', 'beauty', 'doris']);
  return { fiona, ...c };
}
const pair = (g, a = at(-1, 2.5, Q.N), b = at(1, 3, Q.N)) => ({ donkey: Q.swapped(g, 'donkey', a), puss: Q.swapped(g, 'puss', b) });
const broken = (g, ...ids) => { for (const id of ids) { g.world.enable(id, false); const p = g.prop(id); p.broken = true; } };
const nap = (g, b) => { b.place('beauty'); Q.lie(b, 'lie', 0); b.mode = 'fixed'; b.emote('sleep'); let t = 0; const stop = g.every(dt => { if ((t -= dt) <= 0) { t = 2.5; g.fx('zzz', { actor: b }); } }); return { stop }; };

export default {
  id: 'jailbreak', lines, sets: ['q-prison'],
  cast: ['fiona', 'fiona:battle', ...GOWNS, ...GOWNS.map(c => c + ':battle'), 'puss:swapped', 'donkey:swapped', 'knight:evil', 'critter:squirrel'],
  beats: [
    { id: 'cell', title: 'Waiting', film: [3831, 3856], set: 'q-prison', async run(g) {
      const c = cell(g, 'window'), { fiona, snow, cinderella: cin, beauty, lillian, doris } = c;
      const zz = nap(g, beauty); cin.pose('scrub'); thing(g, 'bucket', at(3.3, 2));
      Q.sit(doris, 0.47); doris.place(at(-3.5, 4.8, 2.6)); lillian.pose('arms_crossed');
      g.music('princess', { level: 0.4 });
      await Q.opening(g, 'intro.1', [5.5, 3.4, 4.5], [0, 1.8, -5], [2.5, 2.4, 0]);
      await scene(g, async () => {
        snow.walk(at(-1.5, -2.5), { speed: 1.2 });
        await talk(g, span(g, 'cell', 1, 4), { 1: { cam: 'medium', to: fiona, anim: 'shrug' }, 2: { shot: [cin.at(0.8, 1.3, 2.2), cin.at(0, 0.8, 0), { fov: 42 }] }, 3: { cam: 'close', to: cin, turn: true }, 4: { shot: [cin.at(-0.8, 1.2, 2), cin.at(0, 0.8, 0), { fov: 42 }] } });
      });
      g.secret('tally', at(-6, 5));
      g.coinRing(at(0, 0), 3, 8);
      Q.smashables(g, [[6, 3.5], [-5.5, -0.3], [2, 5.2]], ['pot', 'stool', 'crate']);
      Q.extra(g, at(-5.5, 5), 'Count the tally marks', async () => { g.sfx('scribble'); g.toast('Four hundred marks. Underneath: "Days since room service."', 3); });
      // Look for a way out while they bicker.
      const tries = { door: ['Rattle the door', at(0, 5.4), 'Locked tight. Obviously.', 'chain'], bunk: ['Check under the bunk', at(-5, -3), 'Nothing but dust and one very old sock.', 'cloth'], wall: ['Knock on the wall', at(6.3, 0), 'This patch sounds hollow...', 'knock'] };
      await g.useAll(Object.fromEntries(Object.entries(tries).map(([k, [label, p]]) => [k, { at: p, label }])), { text: 'Look for a way out of the cell', count: 'Checked', r: 2, each: async k => {
        const [, p, t, s] = tries[k]; fiona.turn(p, true); fiona.anim('use'); g.sfx(s);
        if (k === 'door') { fiona.place(at(0, 4.6, 0)); fiona.pose('tug'); shot(g, [3, 2.2, 1.5], [0, 1.4, 5.5], { fov: 50 }); await g.game('tug', { text: 'Wrench the cell door open', label: 'Pull', dur: 5, pull: 0.35, quiet: true, pass: 0, onStep: (g, i, ok) => { if (ok && i % 4 === 0) g.sfx('chain', { vol: 0.5 }); } }); fiona.pose('idle'); fiona.anim('stumble'); Q.unfollow(g); }
        if (k === 'bunk') { shot(g, [-2.5, 1.6, -0.5], [-6, 0.6, -3], { fov: 50 }); fiona.place(at(-4.8, -3, Q.W)); fiona.pose('scrub'); await crank(g, { text: 'Rummage under the bunk', label: 'Rummage', sfx: 'cloth', per: 0.12, quiet: true, onStep: (g, i) => { if (i % 3 === 0) g.fx('dust', { pos: [-6, 0.2, -3] }); } }); fiona.pose('idle'); g.spill([-5.5, 0.5, -3], 5); Q.unfollow(g); }
        g.toast(t, 2.4);
        if (k === 'wall') { g.fx('dust', { pos: [6.9, 1.5, 0] }); lillian.look([7, 1.5, 0]); lillian.emote('smirk'); }
        await Q.pause(g, 0.8);
      } });
      await scene(g, async () => {
        Q.arrange(g, { fiona: at(0.5, -2.5, -0.6), snow: at(-1.5, -0.5, 2.4) }); lillian.look(null);
        await talk(g, span(g, 'cell', 5), { 5: { cam: 'medium', to: fiona, anim: 'shrug' }, 6: { cam: 'close', to: snow, push: 0.12, pre: () => Q.go(fiona, at(-0.3, -1.6), { timeout: 2 }) } });
      });
      zz.stop();
    } },

    { id: 'arrive', title: 'New arrivals', film: [3856, 3900], set: 'q-prison', async run(g) {
      const { fiona, snow, cinderella: cin, beauty, lillian, doris, all } = cell(g, at(0, -1.5, 0));
      const zz = nap(g, beauty);
      const { donkey, puss } = pair(g, at(-0.5, 8, Q.N), at(0.5, 9, Q.N));
      const guard = g.spawn('guard', 'knight:evil', at(0, 11, Q.N), { held: 'halberd' });
      g.music('mischief', { level: 0.5 });
      await scene(g, async () => {
        shot(g, [3.5, 2.2, -2], [0, 1.2, 5], { fov: 50 });
        await open(g, 'celldoor', { sfx: 'gate', dur: 0.4 });
        guard.anim('shove');
        await g.all(g.leap(donkey, [-0.8, 0, 2.5], 0.7, { arc: 1, clip: 'roll' }), g.leap(puss, [1, 0, 3], 0.8, { arc: 0.8, spin: 1 }));
        g.sfx('body_fall'); shut(g, 'celldoor'); guard.remove();
        donkey.turn(0, true); Q.turnAll([fiona, snow, cin, lillian, doris], donkey);
        await talk(g, span(g, 'arrive', 1, 4), {
          1: { cam: 'medium', front: true, anim: 'tantrum', look: false },
          2: { cam: 'medium', to: donkey, pre: () => { donkey.turn(fiona, true); puss.turn(fiona, true); } },
          3: { cam: 'medium', to: fiona, anim: 'hiss' },
          4: { cam: 'close', to: fiona, anim: 'cheer_once' },
        });
      });
      await g.use(donkey, 'Hear the long story', { text: 'Ask Donkey what happened', r: 2.5 });
      // Donkey tells it at top speed; keep up.
      Q.arrange(g, { donkey: at(-0.6, 1.5, Q.N), puss: at(1.6, 2.6, -2.6) }); fiona.place(at(-2.2, 0.2, 0.9));
      fiona.place(at(-2.4, 1.8, 1.7)); shot(g, [-0.8, 1.4, -1.6], [-1.2, 0.8, 1.6], { fov: 50 });
      chat(g, 'arrive.5', { anim: 'cheer_once' });
      const mime = ['jump', 'flip', 'spin_attack', 'cast_spell'];
      await g.game('sequence', { text: 'Keep up with the long story', steps: ['attack', 'jump', 'heavy', 'special'], labels: { attack: 'School', jump: 'Shipwreck', heavy: 'Wizard', special: 'Abracadabra' }, actor: donkey, anims: { attack: mime[0], jump: mime[1], heavy: mime[2], special: mime[3] }, quiet: true,
        onStep: (g, i, ok) => { if (ok) g.fx(['confetti', 'splash', 'sparkle', 'magic_burst'][i] || 'sparkle', { pos: donkey.top, scale: 0.6 }); } });
      await scene(g, async () => {
        Q.arrange(g, { fiona: at(0, -0.5, 0), donkey: at(-0.6, 1.5, Q.N), puss: at(1, 2, -2.6), doris: at(-2.6, 2.4, 1.9), snow: at(-3.5, -2, 1.3), cinderella: at(3, 0.5, -1.6), lillian: at(-4, 0, 1.6) });
        await talk(g, span(g, 'arrive', 6), { 6: { cam: 'medium', to: donkey, anim: 'plead' }, 7: { cam: 'medium', front: true, pre: () => { zz.stop(); Q.stand(beauty); beauty.place(at(4.5, -4, -0.8)); beauty.emote('confused'); beauty.anim('yawn'); } } });
        g.music('sorrow', { level: 0.4 });
        await talk(g, 'news', { 1: { cam: 'close', to: donkey }, 2: { cam: 'close', to: fiona }, 3: { cam: 'medium', to: snow, anim: 'fist_pump', turn: true, with: () => { g.music('heroic', { level: 0.5 }); Q.react(all, 'nod'); } } });
      });
    } },

    { id: 'wall', title: 'Granny coming through', film: [3900, 3962], set: 'q-prison', async run(g) {
      const { fiona, snow, cinderella: cin, beauty, lillian, doris, all } = cell(g, at(-1, -2, 0.8));
      const { donkey, puss } = pair(g, at(-3, 0, 1.2), at(-3.5, 2.5, 1.2));
      g.music('mischief', { level: 0.5 });
      await scene(g, async () => {
        await talk(g, 'pose.1', { 1: { cam: 'medium', front: true, anim: 'point' } });
        shot(g, [-3, 3.5, 4.5], [2.5, 0.6, -1.5], { fov: 55 });
        snow.place(at(1.5, -1, -1.2)); Q.lie(snow, 'swoon'); cin.place(at(3.5, 1.5, -1.8)); Q.sit(cin, 0, 'sit_floor'); beauty.place(at(3, -3.5, -1)); Q.lie(beauty, 'swoon');
        g.sfx('harp'); await Q.pause(g, 1.2);
        await talk(g, span(g, 'pose', 2), { 2: { cam: 'medium', to: snow }, 3: { shot: [[1.5, 2.6, -2], [3, 0.3, -3.8], { fov: 45 }], look: false }, 4: { cam: 'close', to: snow, anim: 'facepalm' },
          5: { cam: 'medium', to: fiona, anim: 'shrug', pre: () => { for (const a of [snow, cin, beauty]) { Q.stand(a); a.turn(fiona, true); } } } });
      });
      // Haul the swooning princesses back to their feet.
      for (const a of [snow, cin, beauty]) Q.lie(a, 'swoon');
      await g.useAll({ snow: { at: snow, label: 'Get Snow White up' }, cin: { at: cin, label: 'Get Cinderella up' }, beauty: { at: beauty, label: 'Get Beauty up' } }, { text: 'Get the princesses off the floor', count: 'Upright', r: 2.4, each: async k => {
        const a = { snow, cin, beauty }[k]; fiona.anim('lift', { dur: 0.6 }); await Q.pause(g, 0.3); Q.stand(a); a.anim('get_up', { dur: 0.7 }); a.emote('angry'); g.sfx('boing', { vol: 0.4 }); await Q.pause(g, 0.4);
        if (k === 'beauty') g.toast('She was enjoying that.', 1.8);
      } });
      await scene(g, async () => {
        Q.arrange(g, { fiona: at(0, -2, 0.6), lillian: at(0.5, 0.6, Q.E), cinderella: at(1, 4.2, -2.6) });
        await talk(g, 'wall.1', { 1: { shot: [[6.4, 1.6, -0.9], lillian, { fov: 40, to: [6.5, 1.6, -1.2] }], to: fiona, anim: 'wave', with: () => lillian.walk(at(4, 0, Q.E), { speed: 1.8 }) } });
      });
      lillian.place(at(4, 0, Q.E));
      await Q.become(g, lillian, { sub: 'Show them how it is done', cam: { dist: 4.5 }, follow: false });
      const smash = async (id, x, line) => {
        await g.use(at(x - 1, 0), 'Size up the wall', { text: id === 'wall1' ? 'Headbutt your way out' : 'Deal with the second wall', r: 2.5 });
        lillian.place(at(x - 2.2, 0, Q.E));
        shot(g, [x - 4.2, 2.6, 2.4], [x - 1.2, 1.3, 0], { fov: 55 });
        await g.say(line, { anim: 'roar' });
        const w = g.prop(id);
        await g.game('mash', { text: 'Headbutt through the wall!', label: 'Headbutt', count: 14, anim: 'headbutt', sfx: 'door_bash', onTick: (g, s) => { w.state = s.v; }, onStep: (g, i) => { if (i % 3 === 0) { g.fx('debris', { pos: [x - 0.3, 1.5, 0] }); g.shake(0.2); } } });
        await g.leap(lillian, [x - 0.8, 0, 0], 0.25, { arc: 0.1, clip: 'headbutt' });
        g.world.enable(id, false); w.destroy({ dir: [1, 0, 0], force: 2 }); g.fx('crumble', { pos: [x, 1.5, 0], scale: 2 }); g.fx('dust', { pos: [x, 1, 0], scale: 3 });
        g.sfx('wall_crash'); g.shake(0.8); g.slowmo(0.4, 0.4);
        await g.leap(lillian, [x + 1.6, 0, 0], 0.5, { arc: 0.3 });
      };
      await smash('wall1', 7.3, 'wall.2');
      await scene(g, async () => {
        Q.startle(g, [snow, cin, beauty, doris, donkey, puss]); g.sfx('gasp');
        lillian.place(at(5.6, -0.6, -1.9)); fiona.place(at(3.8, 0.4, 1.2)); Q.face(lillian, fiona); Q.arrange(g, { snow: at(-1, -3, 1.2), cinderella: at(-2, 2, 1.4), beauty: at(0, -4.5, 0.8) });
        await talk(g, span(g, 'wall', 3), { 3: { cam: 'close', to: lillian }, 4: { cam: 'medium', to: fiona, anim: 'hair_flip' } });
        await Q.blink(g, () => { Q.arrange(g, { lillian: at(11.5, 0, Q.E), fiona: at(10, 1.4, Q.E), snow: at(10.5, -1.3, Q.E), cinderella: at(8.8, 0.5, Q.E), beauty: at(9, -1.5, Q.E), doris: at(8.3, 1.8, Q.E), donkey: at(9.5, -0.3, Q.E), puss: at(6.5, 0, Q.E) }); });
        await talk(g, 'wall2.1', { 1: { shot: [[13.8, 1.9, 0.3], [10.5, 1.4, -0.8], { fov: 50 }], to: lillian, anim: 'point' } });
      });
      g.coinLine(at(11, 0), at(13, 0), 3);
      await smash('wall2', 15.3, 'wall2.2');
      await scene(g, async () => {
        lillian.place(at(18, 0, Q.W)); fiona.place(at(16.5, 1.2, 2)); lillian.pose('dizzy'); lillian.effect('dizzy', 1); g.fx('ko_stars', { actor: lillian }); g.fx('music_notes', { actor: lillian });
        await talk(g, span(g, 'wall2', 3), { 3: { cam: 'medium', front: true, look: false }, 4: { cam: 'medium', to: lillian } });
      });
    } },

    { id: 'rally', title: 'We rescue ourselves', film: [3962, 3975], set: 'q-prison', async run(g) {
      broken(g, 'wall1', 'wall2');
      const fiona = g.hero('fiona', at(18, 0, Q.E), { cam: { dist: 5 } });
      const c = group(g, GOWNS, [at(25, -5, -1.5), at(21, -4, 0.5), at(24, 3, -2), at(20, 5, -2.6), at(26, 0, Q.W)]);
      const { donkey, puss } = pair(g, at(17.5, -2, Q.E), at(17.5, 2.5, Q.E));
      Q.sit(c.lillian, 0, 'sit_floor'); c.lillian.effect('dizzy', 0.6);
      Q.lie(c.beauty, 'swoon');
      g.music('heroic', { level: 0.5 }); g.look('dusk', { sun: { el: 12, az: 120 } }, 0);
      await scene(g, async () => { await talk(g, 'rally', { 1: { shot: [[21.5, 1.3, 1.2], [18, 1.7, 0], { fov: 45 }], anim: 'fist_pump', look: false } }); });
      thing(g, 'birdhouse', at(22.5, -5.5)); thing(g, 'whetstone', at(25.5, 4, -2)); thing(g, 'punchbag', at(27.5, -1, Q.W)); thing(g, 'pillow', at(20.6, 5.6));
      g.coinLine(at(9, 0), at(15, 0), 4);
      Q.extra(g, c.lillian, 'Check on Mum', async () => { g.fx('music_notes', { actor: c.lillian }); g.sfx('harp'); g.toast('She is humming. She will be fine. Probably.', 2.5); });

      const jobs = {
        snow: ['Rally Snow White', 'snow.1', async () => { await g.game('rhythm', { text: 'Whistle up the woodland creatures', bpm: 110, beats: 8, label: 'Whistle', actor: c.snow, anim: 'cheer_once', onStep: (g, i, ok) => { if (ok) { g.sfx('tweet', { vol: 0.5 }); if (i % 3 === 0) { const s = g.spawn('sq' + i, 'critter:squirrel', c.snow.at(3, 0, -3)); s.run(c.snow.at(0.8 - i * 0.2, 0, 0.8)); } } } }); g.fx('birds_burst', { pos: c.snow.top }); }],
        cinderella: ['Rally Cinderella', 'cindy.1', async () => { c.cinderella.hold('slipper'); await timing(g, { text: 'Sharpen the glass slipper', label: 'Sharpen', rounds: 3, sfx: 'sword_draw', good: 'Razor sharp!', onStep: (g, i, ok) => { c.cinderella.anim('slash'); if (ok) g.fx('sparks', { pos: [25.5, 1, 4] }); } }); }],
        beauty: ['Wake Sleeping Beauty', 'beauty.1', async () => { await g.game('mash', { text: 'Shake Sleeping Beauty awake', label: 'Shake', count: 16, sfx: 'snore', anim: 'shove', onStep: () => c.beauty.boing(0.5) }); Q.stand(c.beauty); c.beauty.anim('yawn'); }],
        doris: ['Rally Doris', 'doris.1', async () => { await charge(g, { text: 'Help Doris warm up on the punchbag', label: 'Punch', rounds: 2, good: 'Pow!', onStep: (g, i, ok) => { c.doris.anim(ok ? 'hook' : 'jab'); if (ok) { g.sfx('punch_heavy'); g.fx('hit_heavy', { pos: [27.5, 1.4, -1] }); g.shake(0.3); } } }); }],
      };
      await g.useAll(Object.fromEntries(Object.entries(jobs).map(([k, [label]]) => [k, { at: c[k], label }])), { text: 'Get the princesses ready for battle', count: 'Ready', r: 2.6, each: async k => {
        const a = c[k]; fiona.turn(a, true); if (k !== 'beauty') a.turn(fiona, true);
        const mid = Q.mix3(a.pos, fiona.pos, 0.5), y = Q.yawTo(mid, [21, 0, 0]);
        shot(g, Q.local(mid, y, 0, 2.2, 4.5), up(mid, 1), { fov: 50 });
        await jobs[k][2]();
        await scene(g, async () => {
          g.fx('poof', { pos: a.chest }); g.sfx('rip'); a.wear('battle'); a.turn(fiona, true);
          await talk(g, jobs[k][1], { 1: { cam: 'medium', to: fiona, anim: k === 'doris' ? 'taunt' : 'fist_pump' } });
          a.stopAnim();
        });
      } });
      // Guards come to investigate the noise.
      await Q.blink(g, () => { Q.stand(c.lillian); c.lillian.effect('dizzy', 0); c.lillian.wear('battle'); fiona.wear('battle'); fiona.place(at(24, 0, Q.W)); [c.snow, c.cinderella, c.beauty, c.doris, c.lillian, donkey, puss].forEach((a, i) => { a.hold(null); a.place(at(26 + (i % 2) * 1.5, -5 + i * 1.6, Q.W)); }); });
      g.sfx('horn'); g.toast('The guards heard the walls come down!', 2.5);
      await g.brawl({ text: 'Try out your new moves on the guards', allies: ['doris', 'cinderella', 'snow'], music: 'brawl', follow: false, noFail: true, waves: [
        { foes: [{ type: 'guard', cast: 'knight:evil', at: [at(17, -1), at(17, 1), at(18, 0)], n: 3 }] },
        { title: 'Reinforcements', foes: [{ type: 'guard', cast: 'knight:evil', at: [at(17, 0)], n: 2 }, { type: 'knight', at: at(17.5, 0.5) }] },
      ] });
      await scene(g, async () => {
        await Q.blink(g, () => {
          Q.stand(c.lillian); c.lillian.effect('dizzy', 0); c.lillian.wear('battle'); fiona.wear('battle');
          const team = [fiona, ...c.all, donkey, puss];
          team.forEach((a, i) => { const t = i / team.length * Q.TAU; a.hold(null); a.place(at(22 + Math.sin(t) * 1.5, Math.cos(t) * 1.5, t + Math.PI)); });
        });
        g.music('heroic', { level: 0.9 });
        g.cam.orbit(at(22, 0), { radius: 5, height: 4, heightTo: 1.5, from: 0, to: 1.5, dur: 4, up: 1 });
        [fiona, ...c.all, donkey, puss].forEach((a, i) => g.after(i * 0.25, () => { a.anim('reach', { hold: true }); g.sfx('cloth', { vol: 0.5 }); }));
        await Q.pause(g, 2.6); g.sfx('cheer'); g.fx('sparkle', { pos: [22, 1.5, 0], scale: 2 });
        for (const a of [fiona, ...c.all, donkey, puss]) a.anim('cheer_once');
        await Q.pause(g, 1.2); await Q.outro(g, 0.8);
      });
    } },
  ],
};
