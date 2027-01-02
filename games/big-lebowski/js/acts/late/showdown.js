// 21. Where's the Money
import lines from './lines/showdown.js';
import { K } from './tuning.js';
import { roam, talk, pick, act, pose, look, single, pair, rel, named, cam, bed, fadeIn, fadeOut, cutaway, clamp, damp, lerp, PI, game, help, bar, panel, extra, driving, key, seatCam, near, mid, toward, dist2, attach } from './lib.js';
import * as art from './art.js';

const gfx = () => import('./gfx/showdown.js');

const STEPS = [
  { q: 'Why hire a screwup like me?', a: 'tears', opts: ['car', 'tears', 'ferret'], say: 'd1' },
  { q: 'Whose fortune is it, anyway?', a: 'money', opts: ['money', 'toe', 'hire'], say: 'd2' },
  { q: 'What has the old man never done?', a: 'ask', opts: ['allow', 'ferret', 'ask'], say: 'd3' },
  { q: 'So what was in the case?', a: 'empty', opts: ['toe', 'empty', 'car'], say: 'd4' },
];
const NOTES = ['The grief was an act', 'The money was his late wife’s', 'He never asked for the case back', 'The case was empty'];

function board(done) {
  return panel(`case${done}`, 'The case', (c, w, h) => {
    c.fillStyle = '#6a4a30'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.15)'; for (let i = 0; i < 200; i++) c.fillRect((i * 97) % w, (i * 61) % h, 3, 3);
    const P = [[120, 80], [360, 80], [120, 230], [360, 230]];
    c.strokeStyle = '#d02020'; c.lineWidth = 4; c.beginPath(); for (let i = 0; i < done; i++) c[i ? 'lineTo' : 'moveTo'](...P[i]); c.stroke();
    P.forEach(([x, y], i) => {
      const on = i < done; c.save(); c.translate(x, y); c.rotate((i % 2 ? 1 : -1) * 0.04);
      c.fillStyle = on ? '#f4ecd8' : 'rgba(244,236,216,.25)'; c.fillRect(-100, -58, 200, 116);
      if (on) { const k = STEPS[i].a; c.fillStyle = art.CLUES[k][1]; c.fillRect(-90, -48, 60, 60); art.clueIcon(c, k, -60, -18, 0.8); c.fillStyle = '#2a2018'; c.font = 'bold 17px Georgia, serif'; c.textAlign = 'left'; wrapText(c, NOTES[i], -22, -28, 115, 21); }
      else { c.fillStyle = 'rgba(255,255,255,.6)'; c.font = 'bold 48px Georgia, serif'; c.textAlign = 'center'; c.fillText('?', 0, 16); }
      c.fillStyle = '#d02020'; c.beginPath(); c.arc(0, -54, 7, 0, 7); c.fill(); c.restore();
    });
  });
}
function wrapText(c, s, x, y, w, lh) { let l = ''; for (const word of s.split(' ')) { if (c.measureText(l + word).width > w && l) { c.fillText(l, x, y); l = ''; y += lh; } l += word + ' '; } c.fillText(l, x, y); }

// Choose the piece of evidence that answers the question.
function deduce(g, i) {
  const S = STEPS[i];
  return game(g, {
    kind: 'deduce', mode: 'move', buttons: { act: 'Connect' }, goal: S.q,
    help: help('A / D to weigh the evidence, Space to connect it', 'Swipe to weigh the evidence, tap Connect', 'Stick to weigh the evidence, A to connect'),
    start(g, G) { G.sel = 1; G.out = new Set(); G.tries = 0; G.shake = 0; g.hud.panel = board(i); },
    update(dt, inp, g, G) {
      const d = inp.dir === 'left' || inp.dir === 'up' ? -1 : inp.dir === 'right' || inp.dir === 'down' ? 1 : 0;
      if (d) { G.sel = (G.sel + d + 3) % 3; g.sfx('paper', 0.5, 1.2); }
      G.shake = Math.max(0, G.shake - dt * 3);
      if (inp.press && G.t > 0.3) {
        const k = S.opts[G.sel];
        if (k === S.a) { G.hit(G.tries ? 1 : 2, G.tries ? 'There it is' : 'It all fits'); g.sfx('reveal', 0.5); return G.result(); }
        if (!G.out.has(k)) {
          G.out.add(k); G.tries++; G.shake = 1; G.miss('Doesn’t track');
          g.say(G.tries === 1 ? 'wrong1' : 'wrong2', { now: true });
          if (G.tries >= K.deduceTries) G.sel = S.opts.indexOf(S.a);
        } else g.sfx('deny', 0.4);
      }
      const k = S.opts[G.sel];
      g.hud.track = { label: art.CLUES[k][0], pips: [i, 4], draw(c, w, h, C) {
        const cw = w / 3;
        S.opts.forEach((o, j) => {
          const on = j === G.sel, x = j * cw + (on ? Math.sin(G.shake * 30) * 5 * G.shake : 0), dead = G.out.has(o);
          bar(c, x + 4, 2, cw - 8, h - 4, dead ? C.dim : art.CLUES[o][1], 8);
          if (on) { c.strokeStyle = C.cream; c.lineWidth = 3; c.strokeRect(x + 5, 3, cw - 10, h - 6); }
          c.globalAlpha = dead ? 0.3 : 1; art.clueIcon(c, o, x + cw / 2, h / 2, h / 80); c.globalAlpha = 1;
          if (dead) { c.strokeStyle = C.rust; c.lineWidth = 3; c.beginPath(); c.moveTo(x + cw / 2 - 16, 8); c.lineTo(x + cw / 2 + 16, h - 8); c.stroke(); }
        });
      } };
    },
    auto: (g, G) => (G.t < 1.2 ? {} : S.opts[G.sel] === S.a ? { press: true } : Math.floor(G.t * 4) !== G.l ? ((G.l = Math.floor(G.t * 4)), { dir: 'right' }) : {}),
  });
}
function* reason(g, from, to) {
  for (let i = from; i < to; i++) {
    g.camera(seatCam('me'));
    yield deduce(g, i);
    g.hud.panel = board(i + 1); g.grade.mem = 0.35;
    yield talk(g, STEPS[i].say, { 0: [seatCam('me', true), act('me', i === 3 ? 'fist' : 'point')] });
    g.grade.mem = 0; g.hud.panel = null;
  }
  g.block('wrong1'); g.block('wrong2');
}

// Hold Walter back.
function restrain(g, walter, from, to) {
  const me = g.me;
  return game(g, {
    kind: 'restrain', mode: 'hold', buttons: { act: 'Hold back' }, goal: 'Hold Walter back',
    help: help('Hold or keep pressing Space to hold him back', 'Hold or keep tapping', 'Hold or keep pressing A'),
    start(g, G) { G.v = 0.3; G.surge = 1; G.u = 0.2; },
    update(dt, inp, g, G) {
      G.v += K.holdBackPushPerSec / g.ease * dt;
      if ((G.surge -= dt) <= 0) { G.surge = 1.1 + g.rand() * 0.6; G.v += 0.25 / g.ease; g.sfx('jab', 0.5); g.shake(0.2); walter.act('fist', 0.8); }
      if (inp.press) { G.v -= K.holdBackPerPress * g.ease; G.u -= 0.05; }
      if (inp.held) G.v -= K.holdBackPushPerSec * 1.25 * dt;
      G.v = clamp(G.v, 0, 1);
      if (G.v >= 1) { G.miss('He’s getting loose'); G.v = 0.6; }
      G.u = damp(G.u, G.v * 0.7, 10, dt);
      walter.b.x = lerp(from.x, to.x, G.u); walter.b.z = lerp(from.z, to.z, G.u); walter.tilt[0] = 0.06 + G.v * 0.12;
      const [x, , z] = g.up(walter, 0.1, 0, -0.36); me.b.x = x; me.b.z = z; me.b.ry = walter.ry; me.v.k = G.v;
      g.hud.track = { label: 'Walter’s restraint', draw(c, w, h, C) { bar(c, 0, h * 0.3, w, h * 0.4, C.dim); bar(c, 0, h * 0.3, w * G.v, h * 0.4, G.v > 0.7 ? C.rust : C.mustard); bar(c, 0, h - 6, w * G.t / K.holdBackSec, 5, C.teal, 2); } };
      if (G.t > K.holdBackSec) { G.hit(G.misses ? 1 : 2, 'Easy, Walter'); return G.result(); }
    },
    auto: (g, G) => ({ held: true, press: G.v > 0.4 && Math.floor(G.t * 8) % 2 === 0 }),
    end() { walter.tilt[0] = 0; },
  });
}

const BOOTH = {
  set: 'diner', look: 'night', inside: 'night', music: 'techno', amb: 'diner', gfx,
  opts: { ins: { lampI: 0.8, lamp: [0.85, 0.9, 1.0], bake: [0.35, 0.45, 0.8], bakeI: 0.6, exp: 1.1, sat: 1.1, con: 1.1 } },
  cams: {
    booth: { pos: [-0.2, 1.55, 1.5], at: [-0.75, 1.0, 3.8], fov: 46, dof: 0.2 },
    boothL: { pos: [-0.15, 1.3, 2.75], at: [-1.45, 1.12, 3.7], fov: 34, dof: 0.5 },
    boothR: { pos: [-1.25, 1.3, 2.75], at: [0.05, 1.12, 3.7], fov: 34, dof: 0.5 },
  },
};
// Franziska's bandaged foot, stuck out from under the table.
const FOOT = ['late_bandage', [-0.95, 0, 2.9, 1.0], { s: 0.95 }];
const VAN = { set: 'cabin', look: 'night', music: 'noir', amb: 'car', tags: ['van'], me: ['dude', 'rider', 'sitCar'], cast: { walter: ['driver', 'drive'] } };

export default {
  lines,
  scenes: [
    {
      ...BOOTH, id: 'pancakes', title: 'Lingonberry pancakes', me: null,
      cast: { franziska: ['booth1', 'sitLame', { hold: 'menu' }], uli: ['booth2', 'sit', { hold: 'menu' }], franz: ['booth3', 'sit'], kiefer: ['booth4', 'slump', { eyes: true }], waitress: [[-1.6, 2.45, 1.0], 'write', { hold: 'pencil' }], x1: extra('patron', 'stool4', 'sit') },
      props: { foot: FOOT },
      *run(g) {
        const uli = g.a('uli'), ki = g.a('kiefer'), wt = g.a('waitress');
        key(g, 0.2, '#e8e4ff');
        g.camera(named(g, 'booth', { push: 0.15, sec: 6 })); fadeIn(g, 1); yield 1.5;
        g.mark('order');
        const B = g.block('order').filter(e => e.k === 'say');
        yield talk(g, B.slice(0, 3), { 0: cam([-0.5, 1.25, 3.6], [-1.6, 1.5, 2.45], 40, { dof: 0.5 }), 1: [() => { wt.place([0.4, 2.4, -1.0]); uli.hold(null).act('offerUp'); }, 'boothL'], 2: [() => { wt.place([-1.7, 2.3, 1.2]); }, 'boothR', act('franz', 'shove')] });
        g.camera('boothR');
        yield g.press('Nudge Kieffer awake', { goal: 'Wake Kieffer' });
        ki.shut(false).pose('sit').act('flinch', 0.8); g.sfx('bump', 0.5);
        yield talk(g, B.slice(3), { 0: 'boothR', 1: [single('franz', { from: 'waitress', a: 0.2, d: 1.5, fov: 32, free: true })] });
        // tilt down to the bandaged foot
        g.camera(cam([-0.35, 1.25, 2.2], [-1.45, 1.15, 3.4], 36, { at2: [-1.0, 0.2, 2.95], to: [-0.3, 0.75, 2.2], sec: 3.2, dof: 0.6 }));
        wt.hide();
        yield 4; yield fadeOut(g, 0.4);
      },
    },
    {
      ...VAN, id: 'van', title: 'Putting it together',
      *run(g) {
        driving(g, 15, 'city');
        g.camera('front'); fadeIn(g, 0.6);
        yield talk(g, 'van', { 0: [seatCam('me'), act('me', 'point')], 1: seatCam('walter'), 2: [seatCam('me', true), act('me', 'shrug')] });
        g.mark('deduce');
        yield reason(g, 0, 2);
        yield fadeOut(g, 0.3);
      },
    },
    {
      ...BOOTH, id: 'booth', title: 'Blueberry', me: null,
      cast: { franziska: ['booth1', 'sitLame', { hold: 'menu' }], uli: ['booth2', 'sit'], franz: ['booth3', 'sitTable'], kiefer: ['booth4', 'sitTable'], waitress: [[-1.7, 2.3, 1.2], 'write', { hold: 'pencil' }] },
      props: { p1: ['pancakes', [-0.45, 0.76, 3.35, 0]], p2: ['pancakes', [-0.45, 0.76, 3.95, 1]], foot: FOOT },
      *run(g) {
        key(g, 0.2, '#e8e4ff');
        g.camera('booth');
        yield talk(g, 'order2', { 0: ['boothL', act('franziska', 'point')], 1: single('uli', { from: 'waitress', a: -0.2, d: 1.6, fov: 32 }) });
        g.a('franziska').hold(null).act('headshake'); g.a('waitress').hide();
        g.mark('butter');
        g.camera(cam([-1.15, 1.4, 2.7], [-0.25, 1.0, 3.4], 42, { dof: 0.5 }));
        g.vars.syrup = 0;
        yield g.charge({ goal: 'Drown Franz’s pancakes in syrup', verb: 'Pour', sec: 1.5, band: [0.55, 0.95], sfx: 'pour', over: 'Swimming in it', onFill(g, v, on) { g.vars.syrup = Math.max(g.vars.syrup, v); if (on) g.vars.pouring = g.time; } });
        g.vars.syrup = Math.max(g.vars.syrup, 0.6); 
        g.a('franz').act('eat', 1.4); g.sfx('munch', 0.5); yield 1.2;
        yield talk(g, 'order3', { 0: 'boothR' });
        yield fadeOut(g, 0.3);
      },
    },
    {
      ...VAN, id: 'shabbos', title: 'An empty case',
      *run(g) {
        const w = g.a('walter');
        driving(g, 15, 'city');
        g.mark('deduce');
        yield reason(g, 2, 4);
        g.mark('shabbos');
        g.setMusic(null);
        const D = () => seatCam('me'), W = () => seatCam('walter');
        yield talk(g, 'shabbos', { 0: W(), 1: [D(), act('me', 'shrug')], 2: [seatCam('walter', true), act('walter', 'fist')], 3: [D(), act('me', 'point')], 4: 'front' });
        g.camera('road');
        yield g.press('Point out the driveway', { goal: 'There’s the turn' });
        yield talk(g, 'turn', { 0: [D(), act('me', 'point')], 1: [W(), () => { g.sfx('skid', 0.7); g.shake(0.5); driving(g, 10, 'suburb', { traffic: 0, sway: 2 }); g.over(1.5, u => { w.v.steer = Math.sin(u * PI); g.vars.drive.lane = Math.sin(u * PI) * 1.5; }); }] });
        driving(g, 12, 'suburb', { sway: 1, lane: 0 }); w.v.steer = 0;
        g.mark('past');
        yield talk(g, 'past', { 0: D(), 1: [() => g.setMusic('pomp'), seatCam('walter', true), act('walter', 'fist', 2)] });
        g.setMusic(null); yield fadeOut(g, 0.5);
      },
    },
    {
      id: 'fountain', title: 'The roadster in the fountain', set: 'grounds', look: 'night', amb: 'night', tags: ['crash'], gfx,
      me: ['dude', 'driveside2', 'sitCar', { seat: ['van', 1] }], cast: { walter: ['driveside', 'drive', { seat: ['van', 0] }] },
      props: { van: ['wvan', 'drive'] },
      *run(g) {
        const me = g.me, w = g.a('walter'), van = g.p('van'), F = g.pos('fountain'), dr = g.pos('drive');
        key(g, 0.3, '#ffd8b0', { r: 9, dist: 3 });
        // how wide the fountain is, and where the wreck lies across its rim
        const X = g.x.fountain, L = dist2(dr, F) || 1;
        const R = X?.r || clamp(L - g.w.ray(dr.x, dr.z, (F.x - dr.x) / L, (F.z - dr.z) / L, L, 0.2), 3, 9);
        const rim = { ...F, ry: toward(F, dr) }, W = g.has('wreck') ? g.rel(rim, 0, R - 0.6) : F, look = [W.x, F.y + 0.9, W.z];
        const edge = g.has('wreck') ? g.pos('wreck') : near(g, F, dr, R + 1.2);
        const gate = g.pos('gate'), tracks = g.w.free(g.rel({ ...F, ry: toward(F, gate) }, 0, R + 6));
        if (!X) { g.effect('glowF', 'light', [F.x, F.y + 3, F.z], { c: '#c8e0ff', i: 1.2, r: 12 }); g.effect('steam', 'steam', [F.x, F.y + 1, F.z], { s: 1.5 }); }
        g.effect('rim', 'light', g.up(rim, 3, 3.5, R + 4), { c: '#c8d8ff', i: 0.8, r: 12, kind: 'fill' });
        const route = g.route('road'), s1 = route.project(dr).s, s0 = Math.max(0, s1 - 30);
        const view = g.has('wreck') ? g.camNamed('fountain') : cam(g.up(near(g, F, dr, R + 7, 3), 0, 2.2, 0), look, 45);
        g.camera({ ...view, dof: 0 });
        bed(g, 'engine', 0.3);
        g.over(3.5, u => { const q = route.at(lerp(s0, s1, u)); Object.assign(van, { x: q.x, z: q.z, ry: q.ry, y: g.w.height(q.x, q.z), v: 8 * (1 - u) }); }, 'out');
        fadeIn(g, 0.8); yield 3; g.sfx('brake', 0.6); bed(g, 'engine', 0);
        yield talk(g, 'crash', { 0: rel(g, van, [-0.3, 2.0, 4.6], [0, 1.65, 1.2], { fov: 30, dof: 0.3 }) });
        g.sfx('cardoor');
        const a = g.w.free(g.rel(van, -1.8, 0.8)), b = g.w.free(g.rel(van, -1.9, -1.4));
        me.stand(a); w.stand(b); me.face(W, true); w.face(W, true);
        g.mark('look');
        const post = g.w.free(g.rel({ ...edge, ry: toward(edge, W) }, 2.2, -0.6));
        w.walk(post, { speed: 1.6, face: W });
        yield roam(g, [
          { at: edge, label: 'Look at the wreck', r: 3 },
          { at: tracks, label: 'Follow the tyre tracks', say: 'find1', opt: true, r: 3.5 },
          { at: '$walter', label: 'Ask Walter’s opinion', say: 'find2', opt: true, r: 2.5 },
        ], { goal: 'See what’s in the fountain' });
        const side = { ...W, ry: toward(W, edge) };
        me.hide();
        g.camera(cam(g.up(side, 3.2, 1.8, 5), look, 42, { to: g.up(side, 2.2, 1.6, 4.2), sec: 4, dof: 0.2 }));
        g.sfx('sizzle', 0.5); g.burst('splash', look, { n: 20 }); yield 2.5;
        me.show(); w.tag('me');
        yield g.go('front', 'Head inside', { r: 3 });
        yield fadeOut(g, 0.6);
      },
    },
    {
      id: 'manor', title: 'Where’s the money', set: 'manor', look: 'night', amb: 'hall', tags: ['fire', 'trail'], gfx,
      me: ['dude', 'start'],
      cast: { walter: ['start@-0.9,-0.4'], brandt: ['trail', 'search', { hold: 'late_shopbag' }], lebowski: ['fire', 'sitChair', { model: 'lebowski_robe' }], bunny: ['french', 'idle', { model: 'bunny_dress', hidden: true, extra: true }] },
      props: { chair: ['powerchair', 'fire'] }, need: ['late_shopbag', 'late_shopbag2'],
      *run(g) {
        const me = g.me, w = g.a('walter'), br = g.a('brandt'), leb = g.a('lebowski'), chair = g.p('chair'), bunny = g.a('bunny');
        const built = g.has('foyer');
        if (!built) { g.setInside('night'); g.prop('bag1', 'late_shopbag2', g.rel('trail', 0.7, 0.6, 0.5)); g.prop('bag2', 'late_shopbag', g.rel('trail', -0.6, 1.4, 2)); }
        key(g, 0.2, '#ffc890');
        // down the hall, Brandt fussing over the shopping
        const tr = g.pos('trail'), hall = { ...tr, ry: toward(tr, g.pos('studydoor')) };
        const H = (dx, dz, dry = 0) => g.w.free(g.rel(hall, dx, dz, dry));
        const m0 = H(0.45, -2.0), w0 = H(-0.45, -2.4);
        me.place(H(0.45, -5)); w.place(H(-0.45, -5.4));
        g.camera(g.camNamed('back') ? named(g, 'back', { fov: [52, 44], sec: 6 }) : 'hall');
        me.walk(m0, { speed: 1.8 }); w.walk(w0, { speed: 1.8 });
        fadeIn(g, 0.5); yield 1.6;
        g.mark('hall');
        me.place(m0); w.place(w0); br.pose('idle').face(me, true); me.face(br, true); w.face(br, true);
        const S1 = (who, from, a = 0.45, o = {}) => single(who, { from, a, ...o });
        yield talk(g, 'hall', {
          0: rel(g, hall, [-1.3, 1.6, 1.6], [0.1, 1.45, -1.4], { fov: 46, safe: true }), 1: [S1('brandt', 'me'), act('brandt', 'laughOnce')], 2: [S1('walter', 'brandt', -0.45), act('walter', 'doubletake')],
          3: [() => br.face(w), S1('brandt', 'walter')], 4: [S1('walter', 'brandt', -0.45), pose('walter', 'proud')],
          5: [() => { me.walk('studydoor', { speed: 2.2 }); w.walk('studydoor@-0.5,-1', { speed: 2.2 }); br.face('studydoor'); }, S1('brandt', 'studydoor', 0.6, { d: 2.2 }), act('brandt', 'wave')],
        });
        // into the firelit study. Everything is laid out in the frame of Lebowski's chair, which faces into the room.
        const fire = g.pos('fire'), f2 = g.pos('fire2'), f3 = g.pos('fire3');
        const fl = dist2(g.pos('floor'), fire) < 6 ? g.pos('floor') : g.w.free(g.rel(mid(g, f2, f3), 0, -1));
        const seat = { ...fire, ry: toward(fire, built ? fl : mid(g, f2, f3)) };
        const back = { ...g.rel(seat, 0, -0.4), ry: seat.ry };
        const at = (dx, dz, dry = PI) => ({ ...g.rel(seat, dx, dz, dry), y: seat.y });
        const C = (eye, look, fov = 40, o = {}) => rel(g, seat, eye, look, { fov, dof: 0.5, safe: true, ...o });
        const d0 = at(0.45, 2.3, PI - 0.15), w0s = at(-0.45, 2.3, PI + 0.15);
        const onChair = attach(g, chair, leb);
        yield cutaway(g, () => {
          br.hide(); me.place(d0); w.place(w0s, 'idle');
          leb.place(g.w.blocked(back.x, back.z, 0.3) ? seat : back, 'sitChair');
          g.setInside({ bake: [0.5, 0.5, 0.7], bakeI: 0.35, lampI: 1.3, lamp: [1.0, 0.66, 0.38], amb: 0.08, sun: 0, exp: 1.25, lampsOn: 1, con: 1.12 });
          g.setMusic('tension'); bed(g, 'fire', 0.3);
          g.camera(C([-2.2, 1.5, 4.2], [0, 1.2, 1.2], 48, { dof: 0.2 }));
        }, 0.5);
        g.mark('study');
        const L = (o = {}) => single('lebowski', { a: 0.5, d: 1.7, h: 0.2, fov: 34, free: true, ...o });
        const D = (o = {}) => single('me', { from: 'lebowski', a: 0.15, d: 1.7, h: -0.2, fov: 34, free: true, ...o });
        const W = (o = {}) => single('walter', { from: 'lebowski', a: -0.15, d: 1.8, h: -0.2, fov: 34, free: true, ...o });
        const two = (o = {}) => C([0.15, 1.3, 0.55], [0, 1.45, 2.3], 44, o);
        const wide = () => C([-2.4, 1.4, 2.6], [0, 1.1, 1.1], 48, { dof: 0.2 });
        yield talk(g, 'study', {
          0: two(),
          1: [() => { g.sfx('beep', 0.3); leb.move(seat, { sec: 1.5 }); }, L()],
          2: [D({ d: 1.4, fov: 30 }), act('me', 'point')],
          3: [W(), pose('walter', 'angry')], 4: [L({ a: -0.45 }), look('lebowski', 'walter')],
          5: [W({ d: 1.5, fov: 32 }), act('walter', 'fist')],
        });
        leb.look(null);
        g.mark('restrain');
        const from = at(-0.3, 2.1), to = at(-0.1, 1.0);
        w.place(from, 'angry'); me.place(g.rel(from, 0.1, -0.36), 'late_restrain');
        g.camera(C([2.3, 1.5, 0.9], [0, 1.25, 1.6], 50, { dof: 0.2 }));
        yield restrain(g, w, from, to);
        me.pose('idle'); w.walk(w0s, { speed: 1.5, face: w0s.ry }); me.walk(d0, { speed: 1.5, face: d0.ry }); yield 0.8;
        w.place(w0s, 'angry'); me.place(d0);
        yield talk(g, 'accuse', { 0: [D(), act('me', 'point')], 1: L(), 2: [W(), act('walter', 'shrug')] });
        g.camera(L());
        yield pick(g, [['case1', 2, { 0: D(), 1: [two(), act('me', 'shrug')] }], ['case2', 1, { 0: [D(), act('me', 'clap')] }]], { who: 'lebowski' });
        g.mark('sap');
        yield talk(g, 'sap', { 0: D({ d: 1.5, fov: 32, push: 0.3 }), 1: L({ d: 1.3, fov: 30 }), 2: [D({ d: 1.5, fov: 32 }), act('me', 'shrug')] });
        // Bunny drifts past the window
        const fr = g.pos('french');
        if (dist2(fr, seat) < 14) {
          bunny.place(g.rel(fr, -3, 0, PI / 2)).show(); bunny.walk(g.rel(fr, 3, 0), { speed: 1.8, direct: true });
          g.effect('terrace', 'light', g.up(fr, 0.5, 2.6, 1.0), { c: '#ffd8b0', i: 0.8, r: 8, kind: 'fill' });
          g.camera(g.camNamed('french') ? named(g, 'french', { fov: 38 }) : rel(g, fr, [0.5, 1.6, 4], [0, 1.3, 0], { fov: 45, safe: true }));
          yield 2.8; bunny.hide(); g.effect('terrace', null);
        }
        g.mark('leave');
        const close = at(0, 1.05);
        yield talk(g, 'leave', {
          0: [L(), act('lebowski', 'point')], 1: [W(), act('walter', 'point')],
          2: [() => { w.walk(at(-0.2, 1.6), { speed: 0.8, face: seat }); }, W({ d: 1.6, fov: 32, push: 0.3 })],
          3: [L({ d: 1.4, fov: 32 }), act('lebowski', 'recoil')],
          4: [() => { w.walk(close, { speed: 2, face: seat }); me.walk(at(0.9, 1.9), { speed: 2, face: seat }); }, wide()],
        });
        // the lift and the fall
        g.mark('lift');
        g.setMusic(null);
        onChair(); chair.place(seat);
        const lift = at(-0.3, 1.2, PI / 2), held = g.rel(lift, 0, 0.52, PI);
        w.place(lift, 'late_haul'); leb.place({ ...held, y: seat.y }, 'late_dangle');
        me.place(at(0.6, 2.6), 'plead').face(lift, true);
        const lc = (eye, look, fov = 40, o = {}) => rel(g, lift, eye, look, { fov, dof: 0.4, ...o });
        yield talk(g, 'lift', {
          0: lc([-2.5, 1.5, 0.3], [0, 1.3, 0.3], 46),
          1: lc([-1.0, 1.8, -0.5], [0, 1.75, 0.5], 38),
          2: C([-0.2, 1.6, 1.6], [0.6, 1.55, 2.6], 40),
        });
        const down = { ...g.w.free(at(0.5, 1.9), 0.6), ry: seat.ry + 1.2 };
        g.camera(lc([-2.8, 1.6, 0.5], [-0.3, 0.9, 0.6], 50)); me.place(at(1.6, 2.4)).face(down, true);
        w.pose('idle'); leb.pose('fall');
        yield leb.move(down, { sec: 0.55, ease: 'in' });
        leb.place(down, 'lieHeap'); g.sfx('thud', 0.8); g.shake(0.25); leb.feel('grief');
        const top = Math.min(down.y + 3.8, g.w.ceil - 0.3);
        const over = fov => cam([down.x + 0.5, top, down.z + 0.9], [down.x, down.y, down.z], fov, { dof: 0 });
        w.place(at(-0.9, 1.2), 'idle').face(down, true).feel('guilty'); me.place(at(1.6, 1.2)).face(down, true).feel('sad');
        g.camera(over(50));
        yield 3.5;
        g.camera(single('walter', { from: down, a: 0.3, d: 1.8, h: -0.3 })); yield 2.2;
        g.camera(single('me', { from: down, a: -0.3, d: 1.8, h: -0.3 }));
        yield talk(g, 'help');
        g.mark('help');
        me.place({ ...g.rel(down, 0.85, 0.1, -PI / 2) }, 'kneelReach'); w.place({ ...g.rel(down, -0.85, -0.3, PI / 2) }, 'kneelReach');
        g.camera(over(46));
        yield g.mash({ goal: 'Help him back into his chair', verb: 'Lift gently', sec: 2.5, done: 'Easy does it' });
        yield fadeOut(g, 1.5);
      },
    },
  ],
};
