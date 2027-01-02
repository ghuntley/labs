// 5. What Makes a Man
import lines from './lines/ransom.js';
import { BAR, PI, act, attach, bed, cam, cover, cut, endure, fadeIn, fadeOut, heard, key, look, near, one, part, pick, pose, pour, rel, roam, roll, say, sip,
  talk, toward, shot, two, view } from './lib.js';
import * as art from './art.js';

const gfx = () => import('./gfx/common.js');

export default {
  lines,
  scenes: [
    {
      id: 'messages', title: 'Messages', set: 'bungalow', look: 'day', inside: 'day', music: 'mellow', amb: 'room', gfx,
      me: ['dude_robe', 'rugside'], cast: { marty: ['outside', 'idle', { hidden: true }] },
      props: { rug: ['rug2', 'rug'], glass: ['@tumbler', [-1.05, 1.05, -2.97, 3.14], { s: 1.25 }] }, need: BAR,
      *run(g) {
        const me = g.me, marty = g.a('marty'), rug = g.pos('rug');
        me.place([1.55, -0.2, -1.9]);
        g.camera(cam([rug.x - 0.4, 2.7, rug.z + 0.5], [rug.x - 0.4, 0, rug.z + 0.2], 55, { to: [-1.2, 1.3, 2.4], at2: [1.0, 0.9, 0.0], sec: 5 }));
        fadeIn(g, 1); me.look('rug');
        yield 1; yield talk(g, 'admire', { 0: act('me', 'nod'), keep: true });
        me.look(null); g.camera(null);
        g.mark('rug');
        yield roam(g, [
          { at: 'machine', label: 'Play your messages', r: 1.3 },
          { at: 'poster', label: 'Admire the poster', opt: true, r: 1.1, line: 'poster', pre: () => { me.place('poster'); g.camera(cam([-0.9, 1.7, -1.6], [-1.6, 1.9, -3.4], 50)); }, do: () => g.camera(null) },
          { at: 'plant', label: 'Check on the plant', opt: true, r: 1.1, line: 'plant', plan: { 0: [one('me', { a: 1.2, d: 1.8 }), act('me', 'headshake')] } },
        ], { goal: 'The answering machine is blinking' });
        me.place('machine'); me.act('pick', 0.8); g.sfx('beep', 0.6); g.sfx('tape', 0.5); g.setMusic(null);
        g.camera(cam([0.3, 1.25, -2.3], [-0.33, 0.86, -3.15], 40, { dof: 0.7 }));
        say(g, 'smokey'); yield 2.5;
        g.mark('mix');
        me.place('bar');
        const gl = g.pos('glass');
        yield pour(g, 'glass', { goal: 'Mix a White Russian while the messages play', side: -1 });
        g.camera(one('me', { a: 1.0, d: 2.0, fov: 40 }));
        yield heard(g, 12);
        g.sfx('beep', 0.5); sip('me')(g);
        yield talk(g, 'brandt1', { 0: [one('me', { a: -0.9, d: 1.8 }), look('me', 'machine')], keep: true });
        me.look(null); g.sfx('beep', 0.5);
        me.walk('mid', { speed: 0.9 });
        const lg = say(g, 'league');
        g.camera(view(g, 'wide', 0.1, 10));
        yield g.till(() => lg.done, 9);
        g.sfx('knock', 0.9); yield 0.5; g.sfx('knock', 0.7);
        g.quiet(); g.camera(null); me.stop();
        g.mark('marty');
        yield g.use('door', 'See who’s at the door', { goal: 'Someone’s knocking' });
        g.sfx('door'); marty.show(); me.place('door@0,0.5,3.14').face(marty, true);
        const M = one('marty', { from: 'me', a: 0.5, d: 1.8 }), D = one('me', { from: 'marty', a: -0.5, d: 1.7 });
        yield talk(g, 'marty', { by: { marty: M, dude: D }, 0: [view(g, 'stoop'), act('marty', 'wave')], 1: act('me', 'nod'), 2: act('marty', 'offerUp'), keep: true });
        yield g.read('Marty’s recital', 'A dance cycle in five movements. Tuesday night, the little theatre on Fountain Street.', { art: art.flyer, kind: 'hand' });
        yield pick(g, [['there', 2, { 0: [D, act('me', 'toast')], keep: true }], ['maybe', 1, { by: { marty: M, dude: D }, 0: act('me', 'shrug'), keep: true }]], { who: 'marty' });
        yield talk(g, 'rent', { by: { marty: M, dude: D }, 1: [one('me', { from: 'marty', a: -0.4, d: 1.3, fov: 30 }), () => g.after(1.2, () => me.act('doubletake'))], 2: [view(g, 'stoop'), act('marty', 'wave')] });
        marty.walk([0.5, 4.3], { speed: 1.2, direct: true }); yield 1; marty.hide(); g.sfx('door', 0.7);
        g.mark('again');
        g.sfx('phone', 0.6); me.face('machine'); yield 1.2; g.sfx('beep', 0.5);
        yield talk(g, 'brandt2', { 0: [one('me', { a: 0.6, d: 2.2, push: 0.25, sec: 8 }), () => g.after(4, () => sip('me')(g))], keep: true });
        yield fadeOut(g, 1);
      },
    },
    {
      id: 'west', title: 'The west wing', set: 'manor', look: 'dusk', music: 'manor', amb: 'hall', tags: ['fire'], gfx,
      me: ['dude_raglan', 'foyer'], cast: { brandt: ['foyer@0.9,0.8', 'idle'], lebowski: ['fire', 'sitChair', { model: 'lebowski_robe', fixed: true }] },
      props: { chair: ['powerchair', 'fire'], seat: ['early_clubchair', [1.75, -2.35, 2.05]] }, need: ['sheet'],
      *run(g) {
        const me = g.me, br = g.a('brandt'), leb = g.a('lebowski');
        attach(g, 'chair', leb); key(g, 0.18, '#ffc890');
        const seat = g.pos('seat');
        // seen from the gallery, hurrying through the house
        br.place([0.5, 21, PI]); me.place([-0.5, 21.8, PI]);
        g.camera(cam([-3.4, 5.6, 15.4], g => [g.me.x, 1.0, g.me.z - 0.4], 50));
        fadeIn(g, 1.2); br.walk([0.5, 12], { speed: 1.9, direct: true }); me.walk([-0.5, 12.8], { speed: 1.9, direct: true });
        yield 3.4;
        br.place([0.5, 11.5, PI]); me.place([-0.4, 12.3, PI]);
        g.camera(shot((dt, g) => ({ pos: [0.6, 1.55, Math.max(-0.8, br.z - 4)], at: [0, 1.4, br.z + 0.4], fov: 45 })));
        br.walk('studydoor@-0.5,-1.6', { speed: 1.5, direct: true }); me.walk('studydoor@0.4,-2.4', { speed: 1.5, direct: true });
        const fire = g.pos('fire');
        const byFire = { ...g.rel(fire, 0, -0.3), ry: fire.ry };
        leb.place(byFire);
        yield talk(g, 'west', {
          doors: function* () {
            yield cut(g, () => { me.place('study@0.4,0.5'); br.place('study@-0.6,0'); me.face(leb, true); br.face(leb, true); g.camera(view(g, 'fire', 0.12, 8)); bed(g, 'fire', 0.35); g.setAmb('fire'); }, 0.4);
          },
          1: [view(g, 'study', 0.1, 6), act('brandt', 'offerUp')], keep: true,
        });
        br.walk(['studydoor', 'cabinet']); g.after(2.5, () => { br.hide(); g.sfx('door', 0.6); });
        g.setMusic(null);
        g.mark('man');
        g.camera(null);
        yield g.go([1.6, -2.2], 'Join Mr. Lebowski', { r: 1.5 });
        yield cut(g, () => { me.sit(seat, 'sitSlouch'); g.camera(view(g, 'fire')); });
        const face = toward(leb, me) - 0.25;
        const C = cover(g, 'me', 'lebowski', { side: -1, swing: 0.6, d: 2.0, W: { d: 1.3, a: 1.45 } });
        const by = C.by, L = C.B, D = C.A, W = C.w;
        const swivel = ry => () => { g.spawn(roll(g, leb, [], 1, ry)); };
        yield talk(g, 'man', { by, 0: rel(g, leb, [1.2, 1.35, -1.3], [0.2, 1.0, 1.2], 45, { to: [0.9, 1.3, -0.9], sec: 8 }), 1: [L({ push: 0.2 }), swivel(face)], 2: C.ta, keep: true });
        yield pick(g, [['beard', 2, { by, 0: act('me', 'shrug'), 1: act('lebowski', 'headshake'), keep: true }], ['dunno', 1, { by, 0: act('me', 'shrug'), keep: true }]], { who: 'lebowski', prompt: 'What makes a man?' });
        yield talk(g, 'right', { by, 0: [L({ h: -0.3, d: 2.1 }), act('lebowski', 'point')], 1: C.ta, 2: [W, act('lebowski', 'nod')], keep: true });
        g.mark('tears');
        yield talk(g, part(g, 'tears', 0, 5), { by, 0: act('me', 'shrug'), 1: [L({ d: 1.6, push: 0.2 }), swivel(fire.ry + 0.3), () => leb.feel('grief')], 2: [C.ca, pose('me', 'sitForward')], 3: [L({ d: 1.5, fov: 30 }), swivel(face)], 4: C.ta, keep: true });
        g.camera(C.W({ push: 0.2, sec: 8 }));
        yield endure(g, part(g, 'tears', 5), { 0: pose('lebowski', 'sitCry') }, { goal: 'Let the man grieve. Don’t squirm.', how: 'breathe and sit still', good: 'Respectful silence', ok: 'A little fidgety' });
        leb.pose('sitChair').feel(null);
        g.mark('fax');
        yield talk(g, 'fax', { 0: [W, act('lebowski', 'offerUp')], keep: true });
        me.act('pick', 0.8); yield 0.4; me.hold('sheet').pose('sitRead');
        yield g.read('Ransom demand', 'A fax pasted together from cut-out letters. They have Bunny Lebowski and want a million dollars in unmarked bills. No police.', { art: art.ransom, kind: 'fax' });
        g.spawn(roll(g, leb, [], 1, fire.ry));
        yield talk(g, 'cowards', { 0: [rel(g, byFire, [-1.6, 1.25, -0.7], [0, 1.1, 0.8], 40), act('lebowski', 'fist')], 1: one('lebowski', { a: 1.1, d: 1.5, fov: 30 }), keep: true });
        yield talk(g, 'bummer', { by, 0: [C.ca, pose('me', 'sit')], 1: swivel(face), 2: act('me', 'shrug'), 3: [W, swivel(fire.ry)], keep: true });
        me.hold(null);
        yield fadeOut(g, 1);
      },
    },
    {
      id: 'courier', title: 'The courier', set: 'manor', look: 'dusk', amb: 'hall', tags: ['library'], gfx,
      me: ['dude_raglan', 'hallend'], cast: { brandt: ['cabinet', 'idle'] },
      *run(g) {
        const me = g.me, br = g.a('brandt'); key(g, 0.2, '#ffc890');
        me.place('studydoor@0,0.8,3.14');
        g.camera(view(g, 'cabinet', 0.1, 6)); fadeIn(g, 0.6);
        br.walk(near(g, me, 'hall', 1.5), { speed: 1.6, face: me }); yield 1.8;
        br.place(near(g, me, 'hall', 1.4)); me.face(br, true); br.face(me, true);
        g.mark('offer');
        const B = one('brandt', { from: 'me', a: 0.5 }), D = one('me', { from: 'brandt', a: -0.5 });
        yield talk(g, 'courier', { by: { brandt: B, dude: D }, 0: two('me', 'brandt'), 1: act('me', 'doubletake'), 3: [one('me', { from: 'brandt', a: -0.4, d: 1.4, fov: 30 }), act('me', 'point')], 4: [two('me', 'brandt', { side: -1 }), act('brandt', 'shrug')], keep: true });
        g.setMusic('noir');
        yield g.press('Take the job', { goal: 'Twenty thousand dollars to carry a briefcase' });
        me.act('nod'); g.sfx('dun', 0.5); yield 1.5;
        yield fadeOut(g, 1);
      },
    },
  ],
};
