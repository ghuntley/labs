// Chapter 17: a letter from home, a knock at the door, and two lodgers too many.
import { chapter, scene, Play, K, cam, move, fnCam, angle, ots, eyes, track, cover, cycle, ask, press, errand, seatAll, quiet, out, black, group, street, orbit, handheld, rumble, locker, arrange, clamp, damp, lerp, TRAFFIC, HEAVY, FOLK, PI, N, S, E, W } from './kit.js';
import { lightshow, scrap } from './fx.js';
import { arms } from './finale.js';
import lines from './lines/guests.js';

const ROOM = { set: 'bedsit', place: "Renton's bedsit", amb: 'flat' };
const NIGHT = { ...ROOM, look: 'night', inside: 'night', ins: { exp: 1.15, lampI: 1.2 } };
const DAY = { ...ROOM, look: 'day', inside: 'dim', ins: { bakeI: 1.5, exp: 1.2, sun: 1 } };
const TV = { tv: ['s_tv', 'tv', { dy: 0.63 }] };
const roomCam = fnCam(() => ({ pos: [0.6, 2.7, 2.35], at: [-0.2, 0.4, -1.0], fov: 78 }), { yaw: Math.atan2(-0.8, -3.35) });
const wideRoom = cam([1.0, 2.3, 2.3], [-0.6, 0.8, -1.4], 68);

// ------------------------------------------------------------ the letter and the buzzer
const letter = scene({
  id: 'letter', title: 'News from home', ...NIGHT, music: 'wistful', props: TV,
  me: ['renton_bed', 'bed', 'recline', { dy: 0.45 }], cast: { begbie: ['begbie', 'front', 'proud', { hidden: true }] },
  *run(g) {
    const me = g.me, beg = g.who('begbie'); g.intensity = 0.2;
    g.prop('s_noodles', [-1.75, 0.55, -0.05, 0]);
    const L = g.light([0.9, 1.1, -2.1], '#80a0ff', 0.8, 4); g.every(() => { L.i = 0.6 + 0.3 * Math.sin(g.time * 7) * Math.sin(g.time * 2.3); });
    yield cover(g, 'open', { '*': move([1.2, 2.2, 1.8], [0.6, 1.9, 1.0], [-1.3, 0.8, -1.6], 7, 60) });
    g.cam(cam([-0.2, 1.6, -0.6], [-1.45, 1.1, -1.9], 45));
    yield press(g, "Read Mum's letter", { goal: "Read Mum's letter", sfx: 'paper' });
    me.hold('s_letter'); me.overlay = 'hands';
    const onMe = cam([-0.4, 1.6, -0.8], [-1.45, 1.2, -1.85], 42, { dof: 0.7, push: 0.1 });
    yield cover(g, 'letter', { 0: onMe, 1: cam([-0.9, 2.7, -1.3], [-1.4, 0.5, -1.6], 58), 2: move([0.6, 1.5, -0.8], [0.5, 1.5, -1.4], [0.5, 1.6, -3], 6, 50) });
    g.music(null);
    yield cover(g, 'letter2', { '*': cam([-0.7, 1.5, -1.1], [-1.45, 1.28, -1.88], 38, { dof: 0.8, push: 0.25 }) });
    yield 0.6; g.sfx('buzzer', 1); g.shake(0.2); yield 0.7; g.sfx('buzzer', 1);
    me.hold(null); me.overlay = null;
    yield cover(g, 'buzz', { '*': onMe });
    me.dy = 0; me.place([-0.5, -1.2, S], 'idle');
    yield errand(g, 'Answer the door', [{ at: 'hall', label: 'Open the door', sfx: 'lock' }]);
    g.music('comic');
    beg.hold('holdall');
    yield g.cut(() => { me.place([0.6, 4.3, S], 'idle'); beg.place([0.75, 6.0, N], 'cheer').show(); g.cam(cam([0.2, 1.5, 3.2], [0.75, 1.5, 6], 50)); }, 0.2);
    g.beat = 'door';
    const C = { begbie: cam([1.3, 1.75, 4.6], [0.75, 1.6, 6], 40, { dof: 0.6, push: 0.08 }), renton: cam([0.2, 1.7, 6.2], [0.6, 1.6, 4.3], 36, { dof: 0.6, push: 0.05 }) };
    yield cover(g, 'door', C, { 1: () => beg.pose('idle') });
    beg.hold(null);
    yield g.cut(() => { me.place([-0.5, 0.0, 2.4], 'idle'); beg.place([0.5, -1.4, -0.7], 'idle'); me.face(beg, true); beg.face(me, true); g.prop('holdall', [0.2, -2.2, 0.4]); }, 0.25);
    const G = group(g, ['renton', 'begbie'], { wide: wideRoom, dist: 1.5 });
    arms(g); beg.hold('s_toy'); beg.pose('idle'); beg.arms = 'pistol'; me.pose('cower'); g.sfx('sting');
    g.beat = 'toy';
    yield G.say('replica', { 0: cam([1.0, 1.5, 0.6], [0.1, 1.4, -0.9], 55), 1: cam([0.75, 1.6, 0.2], [0.35, 1.42, -1.25], 44, { dof: 0.6, push: 0.05 }) }, { 1: () => { beg.arms = 'showoff'; me.pose('nervous'); } });
    g.sfx('click', 1, 1.6); yield 0.4; g.sfx('click', 1, 1.8); yield 0.5;
    beg.arms = null; beg.hold(null); me.pose('idle');
    yield G.say('replica2');
    yield G.choose(['replicaA', 'replicaB']);
    beg.hold('s_rings'); beg.overlay = 'offer';
    yield G.say('rings', {}, { 1: () => { beg.overlay = null; beg.hold(null); } });
    beg.overlay = null; beg.hold(null);
    yield G.say('ringsR');
    yield out(g, 0.5);
  },
});

// ------------------------------------------------------------ errands
const errands = scene({
  id: 'errands', title: 'At your service', ...DAY, music: 'comic', props: TV,
  me: ['renton_work', [0, -0.6, N]], cast: { begbie: ['begbie_vest', 'bed', 'recline', { dy: 0.45, fixed: true }] },
  *run(g) {
    const me = g.me, beg = g.who('begbie');
    yield cover(g, 'settled', { '*': cam([0.4, 1.6, -0.4], [-1.45, 1.2, -1.9], 45, { push: 0.1 }) });
    const d = (at, i, label, o = {}) => ({ at, label, call: `errands.${i}`, over: 'errandR', every: 4.5, sfx: 'knock', ...o });
    yield g.play('juggle', { goal: 'Wait on Franco hand and foot', sec: 32, strikes: 4, patience: 8, soft: true, verb: 'Fetch', cam: roomCam, demands: [
      d('drawers', 0, 'Fetch his cigarettes', { prop: 's_fags', propAt: [-1.7, 1.2], dy: 0.9, okSfx: 'pickup' }),
      d('fridge', 1, 'Get him a can', { sfx: 'clink', okSfx: 'clink' }),
      d('watch', 2, 'Change the channel', { sfx: 'static', okSfx: 'click' }),
      d('kettle', 3, 'See to the kettle', { sfx: 'ding', okSfx: 'pour' }),
      d([0.9, -2.2], 4, 'Fry his breakfast', { sfx: 'rattle', okSfx: 'chips', every: 6 }),
    ] });
    g.hush();
    const pile = g.prop('s_pile', 'pile', { s: 0.2 });
    g.tween(4, u => { pile.s = 0.2 + u * 1.1; }, 'linear');
    yield cover(g, 'pile', { '*': cam([0.9, 0.7, 0.9], [1.6, 0.15, 1.5], 45, { dof: 0.8 }) });
    yield g.cut(() => { g.relight('night'); me.wear('renton_bed'); me.place([-1.25, -1.45, N], 'lie'); me.dy = 0.5; beg.place([-1.65, -1.6, S], 'lieSide'); beg.dy = 0.5; beg.eyes = true; }, 0.4);
    g.music(null); g.sfx('snore'); g.after(3, () => g.sfx('snore', 0.8, 0.9));
    g.beat = 'feet';
    yield cover(g, 'feet', { '*': cam([-0.3, 2.6, -1.5], [-1.45, 0.5, -1.5], 62) });
    yield cover(g, 'feet2', { '*': cam([-0.4, 1.3, -0.2], [-1.25, 0.7, -0.8], 45, { dof: 0.7, push: 0.1 }) });
    yield out(g, 0.6);
  },
});

// ------------------------------------------------------------ the bet
const bet = scene({
  id: 'bet', title: 'Bad Attitude', ...DAY, music: null, props: { ...TV, pile: ['s_pile', 'pile', { s: 1.3 }] }, card: false,
  me: ['renton', [-0.4, -0.8, -2.2]], cast: { begbie: ['begbie_vest', 'bedside', 'sit', { fixed: true }] },
  *run(g) {
    const me = g.me, beg = g.who('begbie'); me.place([0.0, -1.2, W]); me.face(beg, true);
    const G = group(g, ['renton', 'begbie'], { dist: 1.5 });
    beg.hold('s_slip'); beg.overlay = 'offer';
    yield G.say('bet'); yield G.say('bet2', {}, { 1: () => { beg.hold(null); beg.overlay = null; me.hold('s_slip'); g.sfx('paper'); } });
    beg.hold(null); beg.overlay = null;
    me.walk('start', { speed: 2 }); g.cam(wideRoom);
    yield g.over('bet3'); yield out(g, 0.3);
  },
});

const dash = scene({
  id: 'dash', title: 'Six minutes to the off', place: 'Holloway Road', set: 'london', look: 'overcast', lookMod: { sat: 1.05 }, amb: 'street', music: 'chase', extra: FOLK, need: TRAFFIC,
  me: ['renton', [-8.6, 78, N], 'nervous'],
  *run(g) {
    street(g, { n: 2, speed: 6, z0: -62, z1: -8 });
    for (const [m, x, z, r] of [['cab', -4.8, 30, N], ['redbus', -1.6, 48, N], ['hatch', 1.6, 22, S], ['saloon2', 4.8, 60, S]]) g.prop(m, [x, z, r], { solid: [m === 'redbus' ? 1.2 : 0.9, m === 'redbus' ? 4.2 : 2.2, 1.5] });
    g.over('dash'); g.grade({ rush: 0.3 }, 2);
    yield g.play('dash', { goal: 'Grab the beers and reach the bookies before the off', via: [[-9.6, 34.7], [-7.5, 0], [7.5, 0]], to: 'bookies', crowd: 20, speed: 5.6, models: FOLK, barks: 'dashBark', meter: 'To the off', soft: true,
      onLeg: i => { if (i === 1) { g.sfx('till'); g.sfx('clink'); g.toast('Four cans. Now the bookies.', 'good'); } } });
    yield out(g, 0.3);
  },
});

// Cheer a hopeless horse home. It always wins in the end.
class Race extends Play {
  start() {
    this.controls = { move: false, act: 'Cheer' }; this.help = 'Keep cheering Bad Attitude on.'; this.v = 0.3; this.sum = 0; this.u = 0; this.said = 0;
    this.field = [0.1, 0.07, 0.05, 0.03, 0].map((o, i) => ({ o, x: 0, c: ['#e83a3a', '#3a8ae8', '#f0f0f0', '#40c060', '#c060e0'][i] })); this.mine_ = 0;
    this.g.cam(this.o.cam); this.g.over('race.0', { now: true }); this.prompt = 'Cheer';
  }
  tick(dt, inp) {
    const g = this.g; this.u = Math.min(1, this.t / K.raceSec);
    if (this.pressed()) { this.v = Math.min(1, this.v + K.racePerPress); g.sfx('tick', 0.4, 1 + this.v); if (this.rand() < 0.15) this.me.act('yes', 0.5); }
    this.v = Math.max(0, this.v - K.raceDrainPerSec * dt); this.sum += this.v * dt;
    const u = this.u; this.field.forEach((h, i) => { h.x = u * 0.9 + h.o * (1 - u * 0.6) * Math.min(1, u * 6) + Math.sin(this.t * 0.8 + i * 2) * 0.012; });
    const lead = Math.max(...this.field.map(h => h.x));
    const want = u * 0.9 - 0.06 * (1 - u) + (this.v - 0.4) * K.raceCatchUp * 0.5 + Math.max(0, u - 0.6) * 0.4;
    this.mine_ = damp(this.mine_, u > 0.85 ? Math.max(want, lead + 0.04) : Math.min(want, lead + 0.01), 3, dt);
    if (this.said === 0 && u > 0.22) { this.said = 1; g.over('cheerRace.0'); }
    if (this.said === 1 && u > 0.45) { this.said = 2; g.over('race.1', { now: true }); }
    if (this.said === 2 && u > 0.75) { this.said = 3; g.over('cheerRace.1', { now: true }); this.me.pose('cheer'); }
    g.meter('cheer', 'Encouragement', this.v, { kind: this.v > 0.5 ? 'good' : 'warn' }); g.intensity = 0.5 + u * 0.5;
    if (u >= 1) { this.prompt = ''; g.over('race.2', { now: true }); g.sfx('cheer'); g.burst('paper', this.me, 20, 1, 1.8); this.finish(clamp(0.4 + this.sum / K.raceSec, 0.4, 1), {}, 1.5); }
  }
  auto() { return { act: Math.floor(this.t * 5) !== Math.floor((this.t - 1 / 30) * 5) }; }
  draw(kit) {
    const S_ = kit.screen(1.04, 0.76, 256), x = S_.ctx, w = S_.canvas.width, h = S_.canvas.height; S_.mesh.position.set(-0.6, 2.2, -4.03); S_.mesh.material.color.setScalar(1.6);
    let acc = 1;
    const horse = (px, py, c, i, big) => {
      const k = big ? 1.3 : 1, ph = Math.sin(this.t * 16 + i * 1.7) * 5;
      x.strokeStyle = '#3a2414'; x.lineWidth = 3; x.beginPath(); for (const o of [-9, 9]) { x.moveTo(px + o * k, py); x.lineTo(px + (o + ph) * k, py + 12 * k); x.moveTo(px + o * k, py); x.lineTo(px + (o - ph) * k, py + 12 * k); } x.stroke();
      x.fillStyle = ['#6a3a1a', '#3a2414', '#8a5a2a'][i % 3]; x.beginPath(); x.ellipse(px, py - 2, 14 * k, 6 * k, 0, 0, 7); x.fill();
      x.beginPath(); x.moveTo(px + 8 * k, py - 6 * k); x.lineTo(px + 18 * k, py - 14 * k); x.lineTo(px + 22 * k, py - 9 * k); x.lineTo(px + 12 * k, py); x.fill();
      x.fillStyle = c; x.fillRect(px - 5 * k, py - 14 * k, 10 * k, 9 * k); x.beginPath(); x.arc(px + 4 * k, py - 16 * k, 3.5 * k, 0, 7); x.fill();
    };
    return {
      update: dt => {
        if ((acc += dt) < 0.05) return; acc = 0;
        x.fillStyle = '#8aa8c0'; x.fillRect(0, 0, w, 50); x.fillStyle = '#4a4a50'; x.fillRect(0, 36, w, 22);
        for (let i = 0; i < 60; i++) { x.fillStyle = ['#c8a080', '#e8e8e8', '#803030', '#304080'][i % 4]; x.fillRect(((i * 37 - this.t * 60) % w + w) % w, 38 + (i * 7) % 16, 3, 3); }
        x.fillStyle = '#3a7a30'; x.fillRect(0, 58, w, h); x.fillStyle = '#448a38'; for (let i = 0; i < 8; i++) x.fillRect(((i * 64 - this.t * 140) % (w + 64) + w + 64) % (w + 64) - 32, 58, 32, h);
        x.fillStyle = '#f0f0f0'; x.fillRect(0, 62, w, 3); for (let i = 0; i < 8; i++) x.fillRect(((i * 40 - this.t * 140) % w + w) % w, 62, 3, 12);
        const mid = this.field[0].x, X = v => 120 + (v - mid) * 900;
        if (this.u > 0.7) { x.fillStyle = '#fff'; x.fillRect(X(0.97), 50, 5, h); x.fillStyle = '#d02020'; x.beginPath(); x.arc(X(0.97) + 2, 48, 9, 0, 7); x.fill(); }
        this.field.forEach((f, i) => horse(X(f.x), 85 + i * 18, f.c, i));
        horse(X(this.mine_), 85 + 2.5 * 18, '#ffd020', 5, true);
        x.fillStyle = 'rgba(0,0,30,.7)'; x.fillRect(0, 0, w, 20); x.fillStyle = '#ffd020'; x.font = 'bold 13px sans-serif'; x.fillText('4.40 DONCASTER   BAD ATTITUDE 16/1', 8, 15);
        S_.tex.needsUpdate = true;
      },
      dispose: () => scrap(kit),
    };
  }
}
Race.id = 'race';

const PUNTERS = ['punter', 'oldman', 'man2', 'hardman', 'man'];
const turf = scene({
  id: 'turf', title: 'Four forty at Doncaster', place: 'The bookies', set: 'turf', look: 'overcast', inside: 'dim', ins: { exp: 1.25, lampI: 1.2 }, amb: 'pub', music: 'tense', extra: PUNTERS,
  me: ['renton', 'start'], cast: { cashier: ['londoner2', 'clerk', 'idle', { fixed: true }] },
  *run(g) {
    const me = g.me;
    seatAll(g, ['seat0', 'seat2', 'seat3'], PUNTERS, ['sit', 'sitThink']);
    const folk = ['p0', 'p1', 'p2', 'p4'].map((a, i) => g.add('x' + i, PUNTERS[(i + 2) % 5], a, { anim: i % 2 ? 'arms' : 'idle', extra: true, fixed: true }));
    yield g.use('counter', 'Put the fiver on', { goal: 'Get the bet on', act: 'reach', sfx: 'stamp' });
    me.place('counter', 'idle');
    yield cover(g, 'place', { renton: cam([1.0, 1.75, 0.4], [1.7, 1.6, -1.06], 40), londoner2: cam([1.2, 1.7, -1.75], [3.2, 1.6, -1.06], 36, { dof: 0.5 }) });
    yield g.cut(() => me.place('watch', 'nervous'), 0.2);
    yield g.play(Race, { goal: 'Cheer Bad Attitude home', weight: 0.6, cam: fnCam(() => ({ pos: [0.1 + Math.sin(g.time * 0.5) * 0.15, 2.0, -0.9 - Math.min(1, g.camT / 16) * 1.0], at: [-0.6, 2.15, -4], fov: 40 })) });
    for (const f of folk) f.act('no', 1); g.sfx('groan');
    g.cam(angle(g, me, 0.5, 2.2, 0, 45)); me.pose('cheer2');
    yield quiet(g, 5); g.sfx('cash'); yield out(g, 0.4);
  },
});

const won = scene({
  id: 'won', title: 'Sixteen to one', ...DAY, music: 'spree', props: { ...TV, pile: ['s_pile', 'pile', { s: 1.3 }] }, card: false,
  me: ['renton', [0.2, -0.6, -2.4], 'idle', { hold: 's_notes' }], cast: { begbie: ['begbie_vest', [-0.3, -1.8, 0.5], 'cheer'] },
  *run(g) {
    const me = g.me, beg = g.who('begbie');
    g.burst('notes', [beg.x - 0.3, 1.5, beg.z - 0.3], 14, 0.6);
    yield cover(g, 'won', { '*': angle(g, beg, 0.3, 1.8, -0.2, 45) });
    yield cover(g, 'wonVo', { '*': wideRoom });
    yield out(g, 0.4);
  },
});

// ------------------------------------------------------------ the club
const CLUBBERS = ['clubber', 'clubber2', 'clubber3', 'clubber4'];
const club = scene({
  id: 'club', title: 'Something shifting', place: 'The Orbit, London', set: 'rave', look: 'night', inside: 'club', ins: { exp: 1.5 }, amb: 'club', music: 'rave', loud: true, extra: CLUBBERS,
  me: ['renton', 'start'], cast: { begbie: ['begbie', [-4.2, 6.6, N], 'proud'], girl: ['clubber2', 'ask', 'idle', { voice: 'londoner2' }], lad: ['clubber3', [-1.4, -2.2, -1.8], 'dance2', { voice: 'londoner' }],
    dj: ['clubber', 'dj', 'work', { extra: true, fixed: true }], barman: ['man3', 'keeper', 'work', { extra: true }] },
  *run(g) {
    const me = g.me, beg = g.who('begbie'), girl = g.who('girl'), lad = g.who('lad');
    const st = lightshow(g, { k: 1, hue: 0 });
    const crowd = [...g.crowd(12, [-4.8, -4.6, 4.8, -2.2], { models: CLUBBERS, anims: ['dance', 'dance2', 'dance3', 'cheer'], gap: 1.1 }), ...g.crowd(10, [-4.8, 0.6, 4.5, 3], { models: CLUBBERS, anims: ['dance', 'dance2', 'dance3'], gap: 1.2 }),
      ...g.crowd(6, [-4.8, -1.8, -2, 0.6], { models: CLUBBERS, anims: ['dance', 'dance3'], gap: 1.1 }), ...g.crowd(5, [2, -1.8, 4.8, 0.6], { models: CLUBBERS, anims: ['dance2', 'dance'], gap: 1.1 })];
    for (const c of crowd) { c.fixed = true; if (c.dist(beg) < 1 || c.dist('beg') < 1.3 || c.dist(lad) < 1) c.remove(); }
    girl.hide();
    g.cam(move([-1.5, 1.4, 4.5], [-1, 2.4, 4.2], [-2, 1.6, -4], 6, 65));
    beg.walk('beg', { speed: 1.8, anim: 'dance3' });
    yield g.say('club', { cam: false });
    yield g.goto('ask', 'Find somewhere to sit', { r: 1.5 });
    yield g.cut(() => { me.place('stool', 'sit'); me.fixed = true; beg.place('beg', 'dance3'); }, 0.3);
    const seat = cam([5.4, 1.4, 5.4], [7.55, 1.25, 5.1], 40, { dof: 0.7, push: 0.1 });
    g.cam(seat); yield 1.5;
    girl.place([5.9, 4.3, 2.0], 'idle').show(); girl.face(me, true);
    yield cover(g, 'clubber', { '*': cam([7.3, 1.5, 6.0], [5.9, 1.55, 4.3], 45, { dof: 0.5 }) });
    g.cam(seat); yield press(g, 'Get up and dance', { goal: 'Get up and dance' });
    yield g.cut(() => { me.fixed = false; me.place([0, -0.6, N], 'idle'); girl.place([0, -1.9, S], 'dance'); }, 0.25);
    let n = 0;
    g.over('change.0');
    yield g.play('dance', { goal: 'Dance', bpm: 136, n: 32, partner: 'girl', style: 'loose', soft: true, pass: 0.35,
      onHit: h => { if (h === 8 && !n) { n = 1; g.over('change.1'); } if (h % 8 === 0) st.hue++; } });
    yield quiet(g, 8);
    if (!n) yield cover(g, 'change.1', { '*': orbit(g, [0, 1.4, -1], 4, 0.8, 0.5, 0.2, 60) });
    me.pose('dance'); girl.pose('dance2');
    yield cover(g, 'change2', { '*': cam([-1, 3.4, 4.5], [0, 1, -2], 65, { to: [2.5, 3.2, 4], dur: 8 }) });
    g.beat = 'flare';
    for (const c of crowd) if (g.cast[c.id] && c.dist(beg) < 2.2) c.remove();
    yield cover(g, 'change3', { '*': angle(g, beg, 0.4, 2.6, 0, 45) });
    yield g.cut(() => { beg.place([-2.5, 1.0, E], 'idle'); lad.place([-1.5, 1.0, W], 'laugh'); me.place([-1.6, 2.4, N], 'nervous'); for (const c of crowd) if (g.cast[c.id] && c.dist(lad) < 2.6) c.remove(); girl.hide(); }, 0.2);
    const G = group(g, ['renton', 'begbie', 'lad'], { dist: 1.7, wide: cam([-0.5, 1.8, 4.5], [-2, 1.4, 1], 55) });
    yield G.say('joke'); g.intensity = 0.2;
    yield G.say('flare', { 1: angle(g, beg, 0.4, 1.1, 0, 34, { push: 0.2 }) }, { 0: () => { lad.pose('nervous'); beg.pose('angry'); } });
    yield G.choose(['flareA', 'flareB'], { reply: 'flareR', limit: 6 });
    g.cam(cam([-1.4, 1.9, 4.2], [-1.5, 0.9, 1], 55)); me.place([-3.4, 2.2, 1.2]);
    beg.act('headbutt', 0.7); slideIn(g, beg, lad);
    yield 0.3; g.sfx('thud', 1); g.sfx('punch'); g.shake(0.6); g.hitstop(120); lad.pose('fall'); beg.pose('angry');
    yield 0.7; st.k = 0.6;
    yield g.freeze('FRANCO', 'Ambassador for Scotland', { say: 'flareVo' });
    yield out(g, 0.5);
  },
});
function slideIn(g, a, b) { const x = a.x, z = a.z; g.tween(0.25, u => { a.b.x = lerp(x, lerp(x, b.x, 0.45), u); a.b.z = lerp(z, lerp(z, b.z, 0.45), u); }, 'out'); }

// ------------------------------------------------------------ Sick Boy
const three = scene({
  id: 'three', title: 'And then there were three', ...NIGHT, music: 'swagger', props: { pile: ['s_pile', 'pile', { s: 1.4 }] },
  me: ['renton_work', 'c2', 'sit', { fixed: true }], cast: { sickboy: ['sickboy', 'c1', 'sit', { fixed: true }], begbie: ['begbie', 'c0', 'sit', { fixed: true }] },
  *run(g) {
    const me = g.me, sb = g.who('sickboy'), beg = g.who('begbie'); g.intensity = 0.2;
    for (const c of ['c0', 'c1', 'c2']) g.prop('s_chips', g.near(c, 0.58), { y: 0.72, s: 1.8 });
    g.prop('s_can', [0.3, 0.72, 1.05, 0]); g.prop('s_can', [0.15, 0.72, 1.2, 1]);
    const front = cam([0.3, 1.35, 2.35], [0.3, 1.05, 0.4], 62, { push: 0.06 });
    const on = p => { const h = eyes(g, p), a = p.ry + (p.x < 0 ? 0.25 : p.x > 0.6 ? -0.25 : -0.4); return cam([h[0] + Math.sin(a) * 1.15, h[1] + 0.02, h[2] + Math.cos(a) * 1.15], [h[0], h[1] - 0.1, h[2]], 34, { dof: 0.7, push: 0.06 }); };
    const G = group(g, ['renton', 'sickboy', 'begbie'], { wide: front, cams: { renton: on(me), sickboy: on(sb), begbie: on(beg) } });
    yield cover(g, 'three', { 0: cam([0.2, 1.3, -0.8], [0.9, 0.7, -2.55], 50, { push: 0.15 }), 1: on(sb) });
    yield cover(g, 'three2', { '*': front });
    g.music(null);
    yield G.say('chips'); yield G.say('tv');
    yield G.say('tv2', { 0: front });
    yield G.say('passport'); yield G.say('passport2');
    yield G.choose(['passA', 'passB'], { reply: 'passR' });
    yield out(g, 0.6);
  },
});

const stash = scene({
  id: 'stash', title: 'Salvage', ...NIGHT, ins: { exp: 1.3, lampI: 0.7, bakeI: 0.9 }, music: 'sneaky', props: { pile: ['s_pile', 'pile', { s: 1.5 }], mess: ['s_mess', [0.3, -1.2, 0.5]] },
  me: ['renton', 'start', 'sneakIdle'], cast: { begbie: ['begbie_vest', 'bed', 'lieSide', { dy: 0.5, eyes: true, fixed: true }], sickboy: ['sickboy', [0.6, -1.5, 1.2], 'lie', { eyes: true, fixed: true }] },
  *run(g) {
    g.sfx('snore', 0.7);
    yield cover(g, 'rid', { '*': move([1.0, 2.4, 2.3], [0.6, 2.5, 1.8], [-0.5, 0.4, -1.4], 7, 68) });
    yield g.play('sneak', { goal: 'Rescue your things without waking them', exit: [0.7, 2.0], exitGoal: 'Slip out of the room', noise: 0.6, take: 0.9, verb: 'Take', barks: { huh: 'sneakBark', caught: 'sneakBark' },
      cam: fnCam(() => (g.me.z < 2.4 ? { pos: [0.6, 2.7, 2.35], at: [-0.2, 0.4, -1.0], fov: 78 } : { pos: [0.7, 2.6, 2.7], at: [0.7, 0.6, 5.5], fov: 75 }), { yaw: N }),
      guards: [{ id: 'begbie', sleep: true }, { id: 'sickboy', sleep: true }],
      items: [
        { at: [-0.7, -0.9], propAt: [-1.0, -0.8], dy: 0.5, prop: 's_bankbook', label: 'Savings book', over: 'stash.0', sfx: 'paper' },
        { at: 'drawers', propAt: [-1.7, 0.8], dy: 0.9, prop: 's_letter', label: "Mum's letters", over: 'stash.1', sfx: 'paper' },
        { at: 'fridge', propAt: [1.6, -0.5], dy: 0.88, prop: 's_passport', label: 'Passport', over: 'stash.2', sfx: 'pickup' },
      ] });
    g.cam(cam([0.6, 2.6, -1.6], [0.7, 0.9, 2.6], 62, { dof: 0.3 })); g.me.walk([0.7, 4.5], { speed: 1.4, direct: true });
    yield quiet(g, 4); g.sfx('door', 0.5); yield out(g, 0.5);
  },
});

const lock = scene({
  id: 'lock', title: 'Locker 309', place: 'Left luggage', set: 'lockers', look: 'night', inside: 'clinical', ins: { exp: 1.0 }, amb: 'train', music: null, card: false,
  me: ['renton', 'start', 'idle', { hold: 's_passport' }],
  *run(g) {
    const me = g.me, L = locker(g);
    yield g.use('locker', 'Open locker 309', { goal: 'Hide the passport in locker 309', sfx: 'coin' });
    me.place([-1.25, -0.55, -1.0], 'idle');
    g.cam(cam([-0.5, 1.55, 0.9], [-2.0, 1.25, -0.1], 50, { dof: 0.5 }));
    yield L.open(); me.hold(null); me.act('reach', 0.8);
    const P = g.prop('s_passport', { x: -1.5, y: 1.2, z: -0.3 }); yield g.glide(P, L.inside(), 0.6);
    yield cover(g, 'locker', { '*': cam([-1.3, 1.25, 0.1], [-2.2, 1.0, 0], 45, { dof: 0.6, push: 0.2 }) });
    g.cam(cam([-0.3, 1.6, 1.3], [-1.8, 1.3, -0.2], 50)); yield L.close(); yield 0.5;
    yield out(g, 0.5);
  },
});

const FLAT = { set: 'a1flat', place: 'The Archway flat', look: 'overcast', inside: 'dim', ins: { bakeI: 1.5, exp: 1.2 }, amb: 'traffic', need: HEAVY, also: [rumble] };
const worst = scene({
  id: 'worst', title: 'Alternative accommodation', ...FLAT, music: 'comic',
  me: ['renton_work', 'agent', 'proud'], cast: { sickboy: ['sickboy', 'c1', 'arms'], begbie: ['begbie', 'c2', 'look'] },
  *run(g) {
    const me = g.me, sb = g.who('sickboy'), beg = g.who('begbie'), R = rumble(g);
    sb.hold('sportsbag'); beg.hold('holdall'); sb.pose('idle'); beg.pose('idle');
    const G = group(g, ['renton', 'sickboy', 'begbie'], { wide: cam([2.6, 1.8, 3.9], [-0.6, 1.2, 1.0], 60) });
    yield cover(g, 'worst', { '*': move([2.6, 1.8, 3.9], [2.0, 1.9, 3.6], [-0.6, 1.4, 1.0], 6, 60) });
    me.overlay = 'offer';
    yield G.say('keysHandover', { 2: handheld(g, [-0.6, 1.5, 1.2], [-8, 0.8, 2.2], 60, 0.06) }, { 1: () => { me.hold(null); me.overlay = null; g.sfx('keys'); R.big(); } });
    yield out(g, 0.5);
  },
});
const alone = scene({
  id: 'alone', title: 'Diagonally', ...NIGHT, music: 'wistful', card: false,
  me: ['renton_bed', [-1.4, -1.5, 0.3], 'lie', { dy: 0.5 }],
  *run(g) { yield cover(g, 'alone', { '*': cam([-0.3, 2.6, -1.5], [-1.45, 0.5, -1.5], 62) }); yield 0.8; yield out(g, 0.6); },
});

// ------------------------------------------------------------ the ambush
const ambush = scene({
  id: 'ambush', title: 'Sitting tenants', ...FLAT, music: 'sneaky',
  me: ['sickboy', [0.2, 1.5, S], 'nervous'], cast: { begbie: ['begbie', [-1.0, 1.0, 0.5], 'angry'], boss: ['boss', 'door', 'idle', { hidden: true }], c1: ['londoner', 'door', 'idle', { hidden: true, extra: true }], c2: ['londoner2', 'door', 'idle', { hidden: true, extra: true }] },
  *run(g) {
    const me = g.me, beg = g.who('begbie'), boss = g.who('boss'), R = rumble(g); R.k = 0.5;
    yield cover(g, 'ambushVo', { '*': move([2.6, 2.0, 3.9], [2.0, 2.0, 3.5], [-0.6, 1.0, 1.0], 8, 62) });
    g.sfx('keys'); g.sfx('lock');
    const G = group(g, ['sickboy', 'begbie'], { dist: 1.5 });
    me.face(beg, true); beg.face(me, true);
    yield G.say('hideVo');
    yield g.cut(() => { arrange(g, { sickboy: [-1.8, 0.2], begbie: ['hide2', 'angry'], boss: 'start', c1: [2.2, 3.6, N], c2: [1.0, 3.8, N] }); g.sfx('door'); }, 0.25);
    g.over('viewing');
    yield g.play('sneak', { goal: 'Clear your gear before the boss sees it', verb: 'Grab', exit: 'hide', exitGoal: 'Hide in the box room', take: 0.8, lures: 1, unit: 'hidden',
      cam: fnCam(() => ({ pos: [me.x * 0.5, 2.5, Math.min(4.0, me.z + 3.2)], at: [me.x * 0.7, 0.5, me.z - 1.2], fov: 72 }), { yaw: N }),
      guards: [{ id: 'boss', route: [[1.4, 3.2], [0.9, 1.0], [-0.6, 1.6], [-1.2, 3.0]], sight: 5, speed: 0.9 }],
      items: [{ at: [1.7, 1.6], dy: 0.43, prop: 's_fourpack', label: 'The cans', sfx: 'clink' }, { at: [0, -0.7], dy: 0.8, prop: 'holdall', label: 'The holdall', sfx: 'zip' }, { at: [0.05, -2.6], dy: 0.75, prop: 's_fryup', label: 'The dirty plates', sfx: 'clink' }, { at: [-1.0, 3.9], dy: 0.75, prop: 's_fags', label: "Franco's smokes" }] });
    g.hush();
    yield g.cut(() => { arrange(g, { sickboy: [[-1.9, -1.8, S], 'sneakIdle'], begbie: [[1.9, -1.8, S], 'angry'], boss: [[0.2, 0.6, S], 'proud'], c1: [[-1.6, 2.6, 2.4], 'look'], c2: [[1.4, 2.8, -2.6], 'arms'] }); }, 0.25);
    g.cam(cam([0.4, 1.6, 3.8], [0.2, 1.4, 0], 62));
    yield 0.8; g.music(null);
    beg.run([0.9, 0.5], { speed: 4 }); me.walk([-1.2, 0.2], { speed: 3 });
    yield 0.6; beg.face(boss, true); boss.face(beg, true);
    g.beat = 'pounce';
    yield cover(g, 'pounce', { '*': handheld(g, [-0.2, 1.7, 2.0], [0.6, 1.5, 0.5], 55, 0.05) }, { 1: () => { beg.act('shove', 0.8); boss.act('stumble', 1); g.sfx('shove'); g.sfx('thud'); g.shake(0.5); } });
    g.who('c1').run('door'); g.who('c2').run('door'); g.sfx('gasp');
    black(g); g.sfx('slam'); g.amb('quiet');
    yield 0.5; yield g.say('end', { cam: false }); yield 0.8;
  },
});

export default chapter({ id: 'guests', lines, scenes: [letter, errands, bet, dash, turf, won, club, three, stash, lock, worst, alone, ambush] });
