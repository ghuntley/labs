// 3. Achiever of the Year
import lines from './lines/achiever.js';
import { PI, act, aside, attach, cam, cover, cut, endure, facing, fadeIn, fadeOut, key, later, near, one, pause, pick, pose, rel, roam, roll, shot, talk, view } from './lib.js';

const gfx = () => import('./gfx/common.js');

// Where each exhibit hangs, and which way it faces.
const WALL = { award1: [-5.36, 1.65, -2.6, PI / 2], award2: [-5.37, 1.7, -4.8, PI / 2], award3: [-5.37, 1.65, -7.0, PI / 2], award4: [-4.3, 1.7, -10.97, 0] };
const frameOf = n => { const [x, y, z, ry] = WALL[n]; return { x, y, z, ry }; };

// Stand before an exhibit with Brandt at the elbow and hear about it.
function exhibit(g, at, label, line, plan = () => ({}), o = {}) {
  return { at, label, r: 1.4, opt: o.opt, line,
    pre() {
      const F = frameOf(at), me = g.me, br = g.a('brandt');
      const put = (dx, dz) => { const [x, , z] = g.up(F, dx, 0, dz); return { x, y: 0, z, ry: F.ry + PI }; };
      me.place(put(0.5, 1.3), 'idle'); br.stop(); br.place(put(-0.8, 1.5), 'idle'); br.face(me, true); me.face(br, true);
      g.jumped = true;
    },
    plan() {
      const F = frameOf(at), ins = rel(g, F, [0.08, 0.02, 1.25], [0, 0, 0], 38, { to: [0.03, 0, 1.0], sec: 6, dof: 0.5 });
      const C = cover(g, 'me', 'brandt', { swing: 0.6, d: 1.8 });
      const W = rel(g, F, [1.9, 0.0, 2.6], [-0.1, -0.15, 0.9], 46);
      return { by: C.by, 0: [ins, act('brandt', 'offerUp'), () => g.me.look([F.x, F.y, F.z, 0]), later(2.5, () => g.me.look(null), true)], ...plan(C, ins, W), end: () => { g.me.look(null); } };
    },
    do() { g.a('brandt').tag('me'); o.after?.(); },
  };
}

export default {
  lines,
  scenes: [
    {
      id: 'tour', title: 'The tour', set: 'manor', look: 'day', tags: ['bright'], music: 'pomp', amb: 'hall', gfx,
      me: ['dude', 'plaque'], cast: { brandt: ['guide', 'clasped', { gap: 1.6 }] },
      *run(g) {
        const me = g.me, br = g.a('brandt'), [px, py, pz] = g.x.plaque;
        // open on the reflection in the polished plaque
        me.place([px + 1.05, pz + 0.42, -PI / 2 - 0.4]); br.place([px + 1.25, pz - 0.5, -PI / 2 + 0.4]);
        g.vars.unhide = ['me'];
        g.camera(cam([px + 0.75, py + 0.02, pz - 0.02], [px, py, pz + 0.02], 40, { to: [px + 0.62, py, pz], sec: 5, dof: 0 }));
        fadeIn(g, 1.2);
        yield 1.5;
        const C = cover(g, 'me', 'brandt');
        yield talk(g, 'enter', { 0: [null, act('brandt', 'offerUp'), later(3.2, () => { g.vars.unhide = null; g.camera(view(g, 'awards', 0.1, 8)); })],
          1: [one('me', { a: 0.9, d: 1.8 }), () => { g.vars.unhide = null; me.look([px, py, pz - 2, 0]); }], 2: [C.cb, act('brandt', 'offerUp'), () => me.look(null)] });
        g.vars.unhide = null;
        g.mark('awards');
        br.tag('me');
        yield roam(g, [
          exhibit(g, 'award1', 'The key to the city', 'key', (C, ins, W) => ({ 0: [ins, later(3, () => g.camera(C.cb))] })),
          exhibit(g, 'award2', 'Businessman of the Year', 'award', (C, ins, W) => ({ 0: [ins, later(2.6, () => g.camera(C.tb))] })),
          exhibit(g, 'award3', 'A framed photograph', 'photo', (C, ins, W) => ({ 2: [C.ta, act('me', 'point')], 3: act('brandt', 'nod') })),
          exhibit(g, 'award4', 'A group photograph', 'kids', (C, ins, W) => ({ 1: [C.cb, act('brandt', 'laughOnce'), later(5, () => g.camera(ins))], 2: C.ca })),
          { at: 'mirror', label: 'Admire yourself on the cover', opt: true, r: 1.2, line: 'mirror',
            pre() { const [x, y, z] = g.x.mirror; me.place([x + 0.12, z + 0.85, PI + 0.1]); br.stop(); br.place([x + 1.4, z + 1.6, PI]); g.vars.unhide = ['me']; g.camera(cam([x - 0.16, y + 0.02, z + 0.95], [x, y - 0.02, z], 42, { dof: 0 })); },
            do() { g.vars.unhide = null; g.camera(null); br.tag('me'); } },
          { at: 'bust', label: 'Study the bust', opt: true, r: 1.1, *do() { me.place('bust'); g.camera(rel(g, 'bust', [0.5, 1.6, 0.2], [0, 1.45, 1.0], 40)); me.hide(); g.sfx('knock', 0.5, 1.4); g.toast('Solid marble. It frowns exactly like its owner.'); yield 2.2; me.show(); g.camera(null); } },
        ], { goal: 'Browse the awards' });
        {
          const D = cover(g, 'me', 'brandt');
          br.stop(); br.place(near(g, me, 'mid', 1.4)); me.face(br, true);
          yield talk(g, 'college', { by: D.by, 0: act('brandt', 'laughOnce'), 1: [D.A({ push: 0.2, sec: 8 }), act('me', 'shrug')] });
        }
        br.stop();
        yield fadeOut(g, 0.6);
      },
    },
    {
      id: 'interview', title: 'The interview', set: 'manor', look: 'day', tags: ['bright'], amb: 'room', gfx,
      me: ['dude', 'mid'], cast: { brandt: ['mid@-1,-0.5', 'clasped'], lebowski: ['arrive', 'sitChair', { fixed: true }] },
      props: { chair: ['powerchair', 'arrive'] },
      *run(g) {
        const me = g.me, br = g.a('brandt'), leb = g.a('lebowski');
        attach(g, 'chair', leb); key(g, 0.12, '#fff0dc');
        leb.place([0.3, -0.6, PI]); me.place([-1.6, -4.4, 0.4]); br.place([-2.4, -3.8, 0.8]);
        g.camera(cam([0.9, 1.25, -4.6], [0.3, 1.1, -1], 42));
        fadeIn(g, 0.6); g.sfx('door', 0.6);
        g.spawn(roll(g, leb, [[0.2, -2.6], [0.1, -4.6], [0.0, -8.4], 'desk'], 1.3, 0));
        yield talk(g, 'arrive', { 0: [null, () => { me.look('lebowski'); br.look('lebowski'); }, later(3.5, () => g.camera(view(g, 'study', 0.08, 6)))] });
        me.look(null); br.look(null);
        g.mark('seat');
        yield g.use('guest', 'Take a seat', { goal: 'Take a seat across from Mr. Lebowski', r: 1.6 });
        yield cut(g, () => { me.sit('guest', 'sitSlouch'); leb.rolls = (leb.rolls || 0) + 1; leb.place('desk'); br.place('aide'); g.camera('desk'); });
        const L = (o = {}) => cam([1.95 + (o.x || 0), 1.35 + (o.h || 0), -6.75 - (o.in || 0)], [1.7, 1.2, -8.55], o.fov || 34, { dof: 0.6, ...(o.push ? { to: [1.9, 1.33, -7.3], sec: 7 } : {}) });
        const D = (o = {}) => cam([2.25 + (o.x || 0), 1.3 + (o.h || 0), -8.25 + (o.in || 0)], [1.15, 1.12, -5.85], o.fov || 34, { dof: 0.6, ...(o.push ? { to: [2.0, 1.28, -7.6], sec: 7 } : {}) });
        const W = cam([-1.6, 1.5, -6.6], [1.5, 1.05, -7.2], 48);
        const Lc = L({ fov: 24 }), Dc = D({ fov: 25 });
        const by = { lebowski: L(), dude: D(), brandt: one('brandt', { a: 0.3 }) };
        yield talk(g, 'pitch', { by, 0: [W, act('me', 'shrug')], 1: act('lebowski', 'headshake'), keep: true });
        yield pick(g, [['meant', 2, { by, 0: [D(), pose('me', 'sitForward')], keep: true }], ['meant2', 1, { by, 0: act('me', 'nod'), keep: true }]], { who: 'lebowski' });
        yield talk(g, 'didI', { by, 0: L({ push: 1 }), 1: [Dc, pose('me', 'sitSlouch')], 2: act('lebowski', 'shrug'), keep: true });
        yield talk(g, 'name', { by, 0: [W, act('lebowski', 'no')], 1: [D(), pose('me', 'sitForward'), act('me', 'point')], 2: [Dc, pose('me', 'sitSlouch'), later(2, act('me', 'shrug'))], keep: true });
        g.mark('job');
        yield talk(g, 'job', { by, 0: Lc, 1: [W, act('lebowski', 'point')], 2: [D(), () => me.look([2.2, 2, -11, 0]), later(0.5, () => g.camera(Dc))], end: () => me.look(null), keep: true });
        yield talk(g, 'stand', { by, 0: () => leb.look([1.7, -0.4, -7.6, 0]), 1: [Dc, pose('me', 'sitForward'), () => leb.look(null), act('me', 'fist')], keep: true });
        g.mark('tirade');
        g.camera(L({ h: -0.25, fov: 36 }));
        const shots = [L({ h: -0.25, fov: 36 }), Dc, W, Lc];
        yield endure(g, 'tirade', { slam: () => { leb.act('slam', 1); g.sfx('thud', 1); g.shake(0.35); g.rumble(0.5); }, 1: [W, act('lebowski', 'shrug')], 2: [L({ push: 1, fov: 28 }), act('lebowski', 'fist')] },
          { goal: 'Sit through the tirade', how: 'stay mellow', label: 'Mellow', good: 'Water off a duck', ok: 'Mildly ruffled', onJab: (g, i) => { g.shake(0.12); if (i === 1) g.camera(shots[1]); if (i === 2) g.camera(shots[0]); } });
        yield talk(g, 'forget', { by, 0: [D(), later(1.6, () => { me.stand('guest@-0.8,-0.3'); me.face(leb, true); })], 1: [Lc, act('lebowski', 'point')], keep: true });
        // out through the doors with the old man bellowing after
        me.stand([-0.2, -5.2, 0]); me.walk([[-0.2, -2], [0, 2.2]], { speed: 1.5 });
        br.walk([[3.3, -6.5], [3.2, -5]], { speed: 1.4 });
        g.camera(cam([0.5, 1.6, -0.5], g => [g.me.x, 1.45, g.me.z], 40));
        yield talk(g, 'bums', { 0: [null, act('lebowski', 'fist'), later(2.6, () => g.camera(L({ fov: 30, h: -0.2 })))],
          1: [cam([0.8, 1.6, 5.5], [0, 1.5, 1.5], 45), () => { me.place([0, 1.6, 0]); me.walk([0, 3.2, 0], { speed: 1.2, direct: true }); g.sfx('slam', 0.8); }] });
        yield 0.3;
        g.mark('hall');
        me.place([0, 3.4, 0]); br.place([0.9, 6.5, PI]); br.walk([0.5, 4.8], { speed: 2, face: me });
        g.camera(cam([-1.3, 1.6, 6.8], [0.2, 1.5, 4], 42));
        yield 1; br.place(facing(g, [0.5, 4.8], me)); me.face(br, true);
        const H = cover(g, 'me', 'brandt', { side: -1 });
        yield talk(g, 'hall', { by: H.by, 0: [H.w, act('brandt', 'clap')], 1: [H.ta, act('me', 'nod')], end: [H.tb, pause(0.8)], keep: true });
        yield fadeOut(g, 0.7);
      },
    },
    {
      id: 'pool', title: 'By the pool', set: 'grounds', look: 'day', music: 'exotica', amb: 'pool', gfx,
      me: ['dude', 'start'],
      cast: { brandt: ['start@1,0.3', 'idle', { gap: 1.5 }], bunny: ['lounge', 'lounge', { fixed: true }], uli: ['float', 'float', { model: 'uli_pool', fixed: true, look: 'none' }], man2: [[-0.6, -1.2, PI], 'idle', { model: 'houseman', extra: true, hold: 'rugroll' }] },
      props: { float: ['early_float', 'float', { dy: 0.27 }], drink: ['early_cocktail', 'drink'] },
      *run(g) {
        const me = g.me, br = g.a('brandt'), bun = g.a('bunny'), uli = g.a('uli'), fl = g.p('float'), f0 = g.pos('float');
        me.v.glasses = true;
        const drift = () => { const t = g.time; fl.x = f0.x + Math.sin(t * 0.13) * 0.5; fl.z = f0.z + Math.cos(t * 0.1) * 0.7; fl.ry = f0.ry + Math.sin(t * 0.07) * 0.5; fl.y = f0.y + 0.27 + Math.sin(t * 1.3) * 0.015; g.vars.ripple = [fl.x, fl.z, 0.6]; };
        drift(); uli.mount('float', 0, -0.27, 0.05, 0, 'float'); g.tick(drift);
        g.a('man2').tag('me'); g.a('man2').o.gap = 3.2;

        g.camera(view(g, 'terrace', 0.1, 6)); fadeIn(g, 0.8);
        me.walk([0.2, -9, PI], { speed: 1.3 }); br.walk([1.3, -9.3, PI], { speed: 1.3 });
        yield 2;
        yield talk(g, 'walk', { 0: [one('brandt', { a: 0.5, d: 2.6, fov: 40, follow: true }), act('brandt', 'offerUp')],
          1: [one('me', { a: -0.5, d: 2.4, fov: 40, follow: true }), later(1.5, () => { me.look('bunny'); }), later(3, () => g.camera(view(g, 'pool', 0.15, 6)))] });
        me.look(null);
        g.mark('walk');
        br.tag('me');
        yield roam(g, [
          { at: 'loungeside', label: 'Say hello', r: 2.2 },
          { at: [7.8, -17], label: 'Peer into the pool', opt: true, r: 1.8, *do() { g.camera(cam([8.2, 1.8, -16], [12.5, -0.5, -20], 50)); g.sfx('drip', 0.6); g.toast('Heated. Obviously.'); yield 2; g.camera(null); } },
        ], { goal: 'Stroll over to the pool' });
        const mine = facing(g, [6.3, -21.6], [4.5, -22.5]), his = facing(g, [6.6, -20.4], [4.6, -22.5]);
        yield cut(g, () => { br.stop(); me.place(mine); br.place(his); g.a('man2').stop().place([7.6, -17.5, PI]); g.camera('lounge'); });
        const B = (o = {}) => one('bunny', { from: 'me', a: -0.45, d: 2.1, h: 0.3, fov: 36, ...o });
        const D = (o = {}) => one('me', { from: 'bunny', a: 0.4, d: 2.0, h: -0.35, fov: 36, ...o });
        const R = (o = {}) => one('brandt', { from: 'bunny', a: 0.6, d: 2.0, h: -0.2, ...o });
        const by = { bunny: B(), dude: D(), brandt: R() };
        const toes = cam([5.25, 0.95, -23.75], [4.62, 0.66, -23.45], 36, { dof: 0.7 });
        yield talk(g, 'bunny', { by, 0: [toes, later(1.6, () => g.camera(B())), act('bunny', 'point')], 1: [D(), () => me.look('drink')], end: () => me.look(null), keep: true });
        g.mark('drink');
        // fetch the drink from the far side of the lounger
        const dr = g.p('drink'), fetch = facing(g, [5.25, -23.7], dr);
        yield g.press('Pass her the drink', { goal: 'Her nails are still wet', cam: cam([6.4, 1.5, -24.6], [4.7, 0.7, -23.3], 45) });
        g.camera(cam([7.6, 1.7, -25.2], [5, 0.9, -22.8], 48));
        yield me.walk([[6.4, -23.4], fetch], { speed: 1.6 }); me.face(dr, true);
        me.act('pick', 0.8); yield 0.35; dr.hide(); me.hold('early_cocktail');
        yield g.balance({ verb: 'Steady now', goal: 'Hand over the drink without spilling', sec: 2.5, drift: 0.8, slip: 'Slosh!', onMove: (g, p) => { me.tilt[1] = -p * 0.08; }, onMiss: () => { g.sfx('splash', 0.3, 1.4); g.burst('splash', g.up(me, -0.2, 1.1, 0.4), { n: 6, s: 0.3 }); } });
        me.tilt[1] = 0; me.face(bun, true); me.act('offerUp', 1); yield 0.5; me.hold(null); bun.hold('early_cocktail'); g.sfx('clink', 0.5);
        bun.act('drink', 1.5); g.after(0.6, () => g.sfx('sip', 0.5));
        yield me.walk([[6.2, -23.6], mine], { speed: 1.6 }); me.face(bun, true);
        const U = () => shot((dt, g) => ({ pos: [fl.x - 2.6, 2.4, fl.z + 1.6], at: [fl.x, 0, fl.z], fov: 40, dof: 0.3 }));
        yield talk(g, 'uli', { by, 0: [D(), () => me.look('uli'), later(1.8, () => g.camera(U()))], 1: [B(), () => me.look(null), act('bunny', 'shrug')], 2: [D({ d: 1.6, fov: 30 }), act('me', 'headshake')], keep: true });
        g.mark('offer');
        yield talk(g, 'offer', { by,
          0: [R(), aside(() => br.walk(facing(g, [6.9, -21.0], bun), { speed: 1.2 }))],
          1: [D({ d: 1.6, fov: 30 }), act('me', 'doubletake')],
          2: [B({ push: 0.2 }), later(2.2, () => { g.camera(cam([8.6, 2.2, -25.5], [12, -1, -29.5], 45, { to: [9.2, 1.8, -26.5], sec: 4 })); g.burst('glint', [12, -0.1, -29.5], { n: 16, s: 2 }); }), later(4.4, () => g.camera(B()))],
          3: [R({ d: 1.6, fov: 32 }), act('brandt', 'laughOnce')], 4: [B({ d: 1.7, fov: 30 }), act('bunny', 'toast')], keep: true });
        yield g.choose([{ text: 'Consider the thousand dollars', q: 1, label: 'Tempting' }, { text: 'Let Brandt steer you away', q: 2, label: 'Above your pay grade' }], { who: 'bunny', prompt: 'A thousand dollars for a pair of sunglasses' });
        me.walk([[7.2, -18], [6.8, -14]], { speed: 1.3 }); br.walk([[7.8, -18.5], [7.6, -14.5]], { speed: 1.3 }); g.a('man2').walk([6.5, -12], { speed: 1.3 });
        g.camera(cam([3.6, 1.5, -24.5], g => [g.me.x, 1.3, g.me.z], 40));
        yield 0.8;
        yield talk(g, 'atm', { 0: [null, () => me.look('bunny'), act('me', 'wave')], keep: true });
        yield 0.8;
        yield fadeOut(g, 1);
      },
    },
  ],
};
