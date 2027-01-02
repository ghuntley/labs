// Chapter 18: Tommy's funeral, the story told under the eulogy, and the offer made the same afternoon.
import { chapter, scene, Play, K, cam, move, fnCam, angle, ots, eyes, track, cover, cycle, ask, round, parley, press, errand, seatAll, quiet, out, black, group, orbit, arrange, allLook, clamp, damp, lerp, PI, N, S, E, W } from './kit.js';
import { passing } from '../fall/fx.js';
import { mural } from './fx.js';
import lines from './lines/funeral.js';

// ------------------------------------------------------------ north again
const north = scene({
  id: 'north', title: 'Heading north', place: 'The road north', set: 'coach', look: 'overcast', inside: 'dim', ins: { bakeI: 1.6, exp: 1.2 }, amb: 'coach', music: 'elegy', grade: { drain: 0.4 },
  me: ['renton_funeral', [-1.02, 0.25, N], 'sit'],
  *run(g) {
    passing(g, { speed: 24, night: false, kind: 'motorway', left: -8, right: 12, ground: -1.3, sweep: 0.5, glass: 0.1, cabin: [1.32, 1.35, 12] });
    g.cam(cam([-0.2, 1.4, -0.55], [-1.05, 1.25, 0.35], 50, { to: [-0.3, 1.38, -0.45], dur: 7, dof: 0.5 }));
    yield 1.2; yield g.say('open', { cam: false }); yield 1; yield out(g, 0.8);
  },
});

// ------------------------------------------------------------ the service
// Lean in to hear Gav while the mourners in front are facing forward.
class Whisper extends Play {
  static seated = true;
  start() {
    this.controls = { move: false, act: 'Lean in' }; this.help = 'Hold to lean in and listen. Sit up straight when someone turns round.';
    this.v = 0; this.heat = 0; this.peak = 0; this.watch = 0; this.next = 1.6; this.lean = 0; this.n = 0;
    this.g.cam(this.o.cam); this.prompt = 'Lean in'; this.who = this.o.watchers.map(id => this.g.who(id));
  }
  tick(dt, inp) {
    const g = this.g, me = this.me; this.next -= dt;
    if (this.next <= 0) {
      if (this.watch === 0) { this.watch = 1; this.next = K.whisperWarnSec; this.w = this.who[this.n++ % this.who.length]; g.sfx('creak', 0.7); this.w.look(me); this.w.face(N + (this.w.x < me.x ? 1.1 : -1.1)); }
      else if (this.watch === 1) { this.watch = 2; this.next = K.whisperWatchSec; this.at = this.t; }
      else { this.watch = 0; this.next = K.whisperWatchEverySec * this.r(0.7, 1.3); this.w.look(null); this.w.face(N); }
    }
    const on = !!inp.held;
    if (on) { this.v += dt / this.harder(this.o.sec || K.whisperSec, 0.5); if (this.watch === 2 && this.t - this.at > K.whisperGraceSec) this.heat += dt * this.harder(K.whisperHeatPerSec); }
    if (!(on && this.watch === 2)) this.heat -= dt * K.whisperCoolPerSec;
    this.heat = clamp(this.heat, 0, 1); this.peak = Math.max(this.peak, this.heat);
    this.lean = damp(this.lean, on ? 1 : 0, 8, dt); me.roll = (this.o.side || 1) * 0.13 * this.lean; g.who(this.o.from).roll = -(this.o.side || 1) * 0.1 * (0.4 + 0.6 * this.lean);
    g.meter('hear', 'Hearing Gav', this.v); g.meter('heat', this.watch ? 'Eyes front!' : 'Disapproval', this.heat, { kind: this.watch ? 'bad' : 'warn' });
    this.prompt = this.watch ? '' : 'Lean in';
    if (this.heat >= 1) { g.over(`shush.${this.n % 2}`, { now: true }); g.sfx('bad', 0.5); this.heat = 0.3; this.v = Math.max(0, this.v - 0.25); this.caught = (this.caught || 0) + 1; this.watch = 0; this.w.look(null); this.w.face(N); this.next = 2.5; }
    if (this.v >= 1) { this.prompt = ''; this.finish(clamp(1 - (this.caught || 0) * 0.25 - this.peak * 0.3, 0.3, 1), {}, 0.2); }
  }
  auto() { return { held: !this.watch }; }
  end_() { this.me.roll = 0; this.g.who(this.o.from).roll = 0; for (const w of this.who) { w.look(null); w.face(N, true); } }
}
Whisper.id = 'whisper';

const MOURNERS = ['oldman', 'oldwoman', 'man2', 'woman2', 'man', 'woman', 'mrsmurphy'];
const chapel = scene({
  id: 'chapel', title: 'The service', place: 'The crematorium', set: 'chapel', look: 'overcast', inside: 'dim', ins: { bakeI: 1.5, exp: 1.2 }, amb: 'quiet', music: 'elegy', grade: { drain: 0.35 }, extra: MOURNERS,
  me: ['renton_funeral', 'g1', 'sit', { fixed: true }],
  cast: { gav: ['gav_funeral', 'g0', 'sit', { fixed: true }], spud: ['spud_funeral', 'g2', 'sit', { fixed: true }], begbie: ['begbie_funeral', 'g4', 'sit', { fixed: true }], sickboy: ['sickboy_funeral', 'g5', 'sit', { fixed: true }],
    minister: ['vicar', 'minister', 'idle', { voice: 'panel1', fixed: true }], lizzy: ['lizzy_funeral', 'p4', 'sit', { fixed: true }],
    aunt: ['oldwoman', 'p20', 'sit', { fixed: true }], uncle: ['oldman', 'p21', 'sit', { fixed: true }] },
  props: { casket: ['s_casket', [0.6, 1.05, -6.2, 0]] },
  *run(g) {
    const me = g.me, gav = g.who('gav'), min = g.who('minister'); g.intensity = 0.3;
    const folk = seatAll(g, [1, 2, 5, 6, 9, 10, 12, 13, 17, 18, 25, 33, 41].map(i => 'p' + i), MOURNERS, ['sit', 'sit', 'sitThink']);
    const x = (me.x + gav.x) / 2, z = me.z;
    const two = cam([x + 0.1, 1.62, z - 1.15], [x, 1.2, z], 50, { dof: 0.7, push: 0.05 });
    const onG = cam([me.x + 0.2, 1.4, z - 1.0], [gav.x, 1.22, z + 0.05], 34, { dof: 0.8, push: 0.06 });
    const onR = cam([gav.x - 0.2, 1.4, z - 1.0], [me.x, 1.22, z + 0.05], 34, { dof: 0.8, push: 0.06 });
    const pulpit = cam([x - 0.3, 1.6, z + 1.0], [min.x, 1.8, min.z], 30, { dof: 0.5, push: 0.05 });
    const nave = cam([0.3, 1.9, 6.5], [0, 1.4, -6], 55, { to: [0.3, 1.8, 5], dur: 8 });
    const C = { gav: onG, renton: onR, panel1: pulpit, oldwoman: two, oldman: two, '*': two };
    const lean = on => { gav.look(on ? me : null); me.look(on ? gav : null); };
    const say = (ref, more, hooks) => cover(g, ref, { ...C, ...more }, hooks);
    const pick = (ids, o) => { g.cam(onR); return ask(g, '', ids, { cam: false, onPick: () => g.cam(onG), ...o }); };
    const listen = sec => g.play(Whisper, { goal: 'Listen to Gav without being caught', from: 'gav', watchers: ['aunt', 'uncle'], side: -1, sec, cam: cam([x + 0.2, 1.75, z + 1.6], [x - 0.2, 1.2, z - 2], 50), weight: 0.5, quiet: true });

    g.cam(nave); yield 2.5;
    const talk = rounds => parley(g, { goal: 'Get the story out of Gav quietly', meter: 'Discretion', start: g.flags.calm ?? 0.5, need: 0, quiet: true, weight: 0.5, limit: 10, cover: { ...C, ask: onR }, rounds, onPick: (i, c, T) => { g.flags.calm = T.v; } });
    const AB = { keys: ['A', 'B'] };
    lean(true);
    yield say('gav1', { 0: two }); yield say('gav2');
    yield talk([round(g, 'how', [0.15, -0.1], { ...AB, ask: 'gav3' })]);
    lean(false); yield say('eulogy1');
    yield listen(4);
    lean(true); yield say('story1.0');
    yield talk([round(g, 'guess', [0.15, 0.05], { ...AB, ask: 'story1.1' })]);
    yield say('story2');
    lean(false); yield say('eulogy2', { 0: cam([-1.0, 1.9, -3.6], [min.x, 1.85, min.z], 36, { dof: 0.6 }) });
    yield listen(5);
    lean(true); yield say('story3');
    lean(false); yield say('eulogy3', { 0: cam([0.6, 2.2, -4.2], [0.6, 1.5, -6.2], 45, { push: 0.1 }) });
    lean(true);
    yield talk([round(g, 'what', [0.15, -0.2], { ...AB, q: 'Under your breath' })]);
    g.who('uncle').look(me); g.who('aunt').look(me); g.who('uncle').b.ry = N - 1.2; g.who('aunt').b.ry = N + 1.2;
    yield say(g.used.has('whatBr.0') ? 'shush.0' : 'shush.1', { 0: cam([1.9, 1.45, -1.0], [1.7, 1.25, 0], 50) });
    for (const id of ['uncle', 'aunt']) { g.who(id).look(null); g.who(id).b.ry = N; }
    yield say('story4');
    lean(false); yield say('eulogy4', { 0: cam([3.3, 1.45, z - 1.05], [2.9, 1.22, z], 36, { dof: 0.7 }) });
    yield listen(5);
    lean(true); yield say('story5');
    yield out(g, 0.8);
  },
});

// ------------------------------------------------------------ the empty flat
const empty = scene({
  id: 'empty', title: 'The kitten', place: "Tommy's flat", set: 'tommyruin', look: 'overcast', inside: 'squalid', ins: { bakeI: 1.1, exp: 1.3 }, amb: 'flat', music: 'grief', grade: { drain: 0.5 }, card: false,
  me: ['renton_funeral', 'door', 'idle', { hidden: true }], cast: { kitten: ['kitten', [0.0, -1.5, 0.5], 'idle', { fixed: true }] },
  props: { ball: ['g_flatball', [0.5, -1.6, 0], { s: 1.0 }], food: ['s_catfood', [-0.4, -1.6, 0.4]], tabby: ['s_kitten', [0.0, -1.5, 0.5], { hidden: true }] },
  *run(g) {
    const k = g.who('kitten');
    // Until the cast has a kitten of its own, a modelled tabby sits in for it.
    g.gfx(kit => { const f = kit.figure('kitten'); if (!f || f.hipY > 0.2) { k.hide(); g.props.tabby.hidden = false; } return {}; });
    yield cover(g, 'story6', { 0: move([2.0, 1.6, 2.6], [1.4, 1.3, 2.2], [-1.0, 0.5, -1.5], 7, 55), 1: cam([0.55, 0.3, -0.55], [0.05, 0.17, -1.5], 40, { dof: 0.8, push: 0.15 }) }, { 1: () => g.sfx('meow', 0.6) }, { gap: 0.8 });
    g.cam(cam([-0.6, 0.25, -0.7], [0.2, 0.15, -1.45], 45, { to: [-0.4, 0.25, -0.6], dur: 4, dof: 0.8 }));
    yield 3; yield out(g, 0.8);
  },
});

const committal = scene({
  id: 'committal', title: 'Committal', place: 'The crematorium', set: 'chapel', look: 'overcast', inside: 'dim', ins: { bakeI: 1.5, exp: 1.2 }, amb: 'quiet', music: 'elegy', grade: { drain: 0.35 }, card: false, extra: MOURNERS,
  me: ['renton_funeral', 'g1', 'sit', { fixed: true }],
  cast: { gav: ['gav_funeral', 'g0', 'sit', { fixed: true }], spud: ['spud_funeral', 'g2', 'sit', { fixed: true }], minister: ['vicar', 'minister', 'idle', { voice: 'panel1', fixed: true }], lizzy: ['lizzy_funeral', 'p4', 'sit', { fixed: true }] },
  props: { casket: ['s_casket', [0.6, 1.05, -6.2, 0]], d1: ['s_drape', [-1.6, 0.3, -5.45, 0], { hidden: true }], d2: ['s_drape', [2.8, 0.3, -5.45, PI], { hidden: true }] },
  *run(g) {
    const me = g.me, gav = g.who('gav'), min = g.who('minister');
    const folk = seatAll(g, [1, 2, 6, 9, 10, 12, 13, 17, 18, 20, 21].map(i => 'p' + i), MOURNERS, ['sit']);
    yield cover(g, 'eulogy5', { '*': cam([-1.0, 1.9, -3.6], [min.x, 1.85, min.z], 36, { dof: 0.6 }) });
    gav.look(me);
    yield cover(g, 'kitten', { '*': cam([me.x + 0.2, 1.4, me.z - 1.0], [gav.x, 1.22, me.z + 0.05], 34, { dof: 0.8 }) });
    gav.look(null);
    yield cover(g, 'rise', { '*': cam([0.3, 1.8, 5.5], [0, 1.4, -6], 55) });
    yield press(g, 'Stand', { goal: 'Stand for the committal' });
    g.sfx('creak');
    for (const p of [me, gav, g.who('spud'), g.who('lizzy'), ...folk]) { p.place({ x: p.x, y: 0, z: p.z - 0.4, ry: N }, 'mourn'); }
    g.beat = 'curtains';
    g.cam(cam([0.4, 2.0, -2.2], [0.6, 1.6, -6], 50, { to: [0.5, 1.9, -2.8], dur: 7 }));
    // the curtains close from either side
    const { d1, d2 } = g.props;
    const st = { u: 0.05 };
    g.gfx(kit => {
      const a = kit.object(d1), b = kit.object(d2); if (!a || !b) return {};
      const A = kit.add(a.clone()), B = kit.add(b.clone()); A.visible = B.visible = true;
      return { update: () => { A.scale.set(st.u, 1, 1); B.scale.set(st.u, 1, 1); A.position.set(-1.6, 0.3, -5.45); B.position.set(2.8, 0.3, -5.45); B.rotation.y = PI; } };
    });
    g.sfx('rattle', 0.3, 0.6);
    yield g.tween(5, u => { st.u = 0.05 + u * 0.95; });
    g.props.casket.remove();
    g.cam(cam([1.7, 1.7, -4.6], [1.3, 1.6, -3], 36, { dof: 0.8 }));
    yield 2.5; yield out(g, 1.2);
  },
});

// ------------------------------------------------------------ among the mourners
const garden = scene({
  id: 'garden', title: 'Afterwards', place: 'The garden of remembrance', set: 'remembrance', look: 'overcast', lookMod: { sat: 0.75, fog: 0.012 }, amb: 'wind', music: 'elegy', grade: { drain: 0.3 }, extra: [...MOURNERS, 'gav_funeral'],
  me: ['renton_funeral', 'start', 'idle', { gait: 'walkSlow' }],
  cast: { aunt: ['oldwoman', 'aunt', 'mourn'], uncle: ['oldman', 'uncle', 'arms'], lizzy: ['lizzy_funeral', 'lizzy', 'sad'], spud: ['spud_funeral', 'spud', 'sad'], begbie: ['begbie_funeral', 'begbie', 'smoke'], sickboy: ['sickboy_funeral', 'sickboy', 'arms'] },
  *run(g) {
    const me = g.me; g.intensity = 0.2;
    ['m0', 'm1', 'm2', 'm4', 'm5', 'm7'].forEach((a, i) => g.add('x' + i, MOURNERS[(i + 2) % MOURNERS.length], a, { anim: i % 2 ? 'mourn' : 'talkSad', extra: true, fixed: true }));
    g.who('x0').face('aunt', true); g.who('x1').face('uncle', true);
    yield cover(g, 'walk', { '*': move([-6, 2.5, 12], [-4, 2.2, 10], [1, 1.5, -8], 8, 50, { dof: 0 }) });
    const meet = (id, label, body, o = {}) => ({ at: id, label, h: 2.0, r: 2.4, ...o, run: function* () {
      const p = g.who(id), was = p.anim, spot = g.w.free({ x: p.x + (me.x - p.x) / (me.dist(p) || 1) * 1.5, z: p.z + (me.z - p.z) / (me.dist(p) || 1) * 1.5 });
      me.place(spot, 'idle'); me.face(p, true); p.face(me, true); p.pose('idle');
      const G = group(g, ['renton', id], { cams: { [p.who]: ots(g, me, p, 1, 36), [id]: ots(g, me, p, 1, 36), renton: ots(g, p, me, -1, 36) } });
      yield body(G, p); p.pose(was); g.follow();
    } });
    yield errand(g, 'Pay your respects', [
      { at: 'flowers', label: 'The lilies', r: 2.6, run: function* () { yield cover(g, 'flowers', { '*': cam([6.4, 1.1, -4.2], [7.2, 0.2, -5.6], 45, { dof: 0.8, push: 0.1 }) }); g.follow(); } },
      { at: 'order', label: 'Order of service', opt: true, act: 'reach', sfx: 'paper', over: 'order' },
      meet('aunt', "Tommy's aunt", function* (G) { yield G.say('aunt'); }),
      meet('uncle', "Tommy's uncle", function* (G) { yield G.say('uncle'); yield G.choose(['uncleA', 'uncleB']); }, { opt: true }),
      meet('lizzy', 'Lizzy', function* (G) { yield G.say('lizzy'); yield G.choose(['lizzyA', 'lizzyB']); }),
      meet('spud', 'Spud', function* (G) { yield G.say('spudOut'); }),
      meet('begbie', 'Begbie', function* (G) { yield G.say('begOut'); }, { opt: true }),
      meet('sickboy', 'Sick Boy', function* (G) { yield G.say('sickOut'); }, { opt: true }),
    ], { need: 4, speed: 2.0, unit: 'seen' });
    const gav = g.add('gav', 'gav_funeral', g.w.free(g.near(me, 3, 1)));
    yield gav.walk(g.w.free(g.near(me, 1.5)), { face: me }); me.face(gav, true);
    yield cover(g, 'gavOut', { '*': ots(g, me, gav, 1, 36) });
    yield out(g, 0.8);
  },
});

// ------------------------------------------------------------ the wake
const wake = scene({
  id: 'wake', title: 'The wake', place: 'The back room', set: 'wake', look: 'overcast', inside: 'pub', ins: { exp: 1.35, lampI: 1.3, bakeI: 1.2 }, amb: 'pub', music: null, grade: { drain: 0.25 },
  me: ['renton_funeral', 'b3', 'sit', { fixed: true }],
  cast: { spud: ['spud_funeral', 'b4', 'sit', { fixed: true }], begbie: ['begbie_funeral', 'b1', 'sit', { fixed: true }], sickboy: ['sickboy_funeral', 'b5', 'sit', { fixed: true }], gav: ['gav_funeral', 'b2', 'sit', { fixed: true }], lizzy: ['lizzy_funeral', 'b6', 'sit', { fixed: true, extra: true }] },
  *run(g) {
    const me = g.me, spud = g.who('spud');
    const front = cam([0, 1.4, 2.2], [0, 1.05, -2.8], 62, { push: 0.05 });
    const on = id => { const p = g.who(id); return cam([p.x * 0.85, 1.35, -1.0], [p.x, 1.2, -2.85], 34, { dof: 0.7, push: 0.06 }); };
    const G = group(g, ['renton', 'spud', 'begbie'], { wide: front, cams: { renton: on('renton'), spud: on('spud'), begbie: on('begbie') } });
    yield cover(g, 'wake', { '*': move([-2, 1.5, 1.5], [1.5, 1.5, 1.5], [0, 1.0, -2.8], 7, 55) });
    spud.look(me); me.look(spud);
    yield G.say('remember');
    yield G.choose(['rememberA', 'rememberB']);
    spud.look(null); me.look(null);
    g.amb('quiet');
    yield G.say('intro');
    yield g.cut(() => { spud.fixed = false; spud.place('sing', 'idle'); spud.hold('g_pint'); allLook(g, ['renton', 'begbie', 'sickboy', 'gav', 'lizzy'], spud); }, 0.3);
    g.beat = 'song'; g.music('wistful'); g.intensity = 0.1;
    const s1 = cam([0.45, 1.6, -1.75], [0, 1.6, -0.9], 42, { dof: 0.8, push: 0.1 }), s2 = cam([-1.3, 1.55, -1.6], [0, 1.5, -0.9], 40, { dof: 0.6, push: 0.1 });
    yield cover(g, 'song', { 0: s1, 1: s2, 2: on('renton'), 3: s1, 4: on('begbie'), 5: move([2.6, 1.6, 0.6], [3.0, 1.7, 1.0], [0, 1.2, -1.8], 6, 55) }, {}, { gap: 0.3 });
    yield 1;
    yield G.say('applause', { 0: on('begbie') });
    yield out(g, 1);
  },
});

// ------------------------------------------------------------ the proposal
const offer = scene({
  id: 'offer', title: 'The proposal', place: 'An empty room in Leith', set: 'lockup', look: 'overcast', inside: 'dim', ins: { bakeI: 1.6, exp: 1.3, lampI: 1.1 }, amb: 'flat', music: null, grade: { drain: 0.25 },
  me: ['renton_funeral', [0.6, 0.9, N + 0.4], 'idle'],
  cast: { sickboy: ['sickboy_funeral', [-1.2, -1.3, 0.8], 'idle'], begbie: ['begbie_funeral', [1.5, -1.4, -0.4], 'idle'], spud: ['spud_funeral', [-0.6, 0.2, 1.2], 'idle'] },
  *run(g) {
    const me = g.me, sb = g.who('sickboy'), beg = g.who('begbie'), spud = g.who('spud'), all = ['renton', 'sickboy', 'begbie', 'spud'];
    mural(g);
    spud.place([-0.9, 1.3, 1.6]); for (const id of all) g.who(id).face([0, -0.3], true);
    me.place('start', 'idle');
    yield errand(g, 'Join the others', [{ at: [0.6, 0.9], label: 'Raise a toast', sfx: 'clink' }]);
    me.place([0.6, 0.9], 'idle'); me.face([0, -0.3], true);
    const wide = cam([3.2, 1.9, 3.4], [-0.3, 1.2, -0.6], 58, { push: 0.05 });
    const G = group(g, all, { wide, dist: 1.6 });
    me.overlay = 'offer';
    yield G.say('toast', { 0: wide }, { 1: () => { spud.overlay = 'offer'; }, 2: () => { beg.overlay = 'offer'; sb.overlay = 'offer'; } });
    for (const id of all) g.who(id).overlay = null;
    g.sfx('clink', 0.5);
    sb.face(beg); yield G.say('told', {}, { 2: () => { sb.face(me); beg.face(me); me.face(sb); } });
    sb.face(me, true); beg.face(me, true); me.face(sb, true); spud.face(sb);
    g.music('tense'); g.intensity = 0.2;
    yield G.say('pitch1'); yield G.say('pitch2');
    sb.walk([-0.4, -1.8], { speed: 1, face: me });
    yield G.say('pitch3', { 0: cam([1.2, 1.5, 0.2], [-0.8, 1.6, -1.6], 45), 1: () => G.shot(sb) });
    sb.place([-0.4, -1.8]); sb.face(me, true); me.face(sb, true);
    yield G.say('pitch4');
    yield G.choose(['soA', 'soB']);
    yield G.say('pitch5'); yield G.say('disgust', { 1: angle(g, beg, 0.3, 1.3, 0, 32) });
    yield G.say('price');
    yield G.choose(['shortA', 'shortB']);
    yield G.say('savings');
    beg.walk(g.near(me, 1.3, -0.9), { speed: 1.4, face: me });
    yield 1.2; beg.place(g.near(me, 1.3, -0.9)); beg.face(me, true);
    g.intensity = 0.6; g.sfx('sting', 0.6);
    yield G.say('balance', { 0: angle(g, beg, 0.3, 1.2, -0.1, 34, { push: 0.2 }) });
    yield G.choose(['balanceA', 'balanceB']);
    yield G.say('balance2');
    // under pressure. Giving in earns nothing.
    g.beat = 'press';
    const P = [['press1', 'press1A', 'press1B', 'press1R', sb], ['press2', 'press2A', 'press2B', 'press2R', beg], ['press3', 'press3A', 'press3B', 'press3R', spud]];
    let i = 0;
    for (const [q, a, b, r, who] of P) {
      i++; me.face(who, true); who.face(me, true); g.intensity = 0.5 + i * 0.15; g.grade({ warp: i * 0.06, fever: i * 0.05 }, 1); g.sfx('heartbeat', 0.6);
      const c = angle(g, who, 0.35, 1.5 - i * 0.15, -0.05, 36, { roll: (i % 2 ? 1 : -1) * 0.04 * i });
      yield cover(g, q, { '*': c });
      yield G.choose([a, b], { reply: r, limit: 8 });
    }
    yield G.say('shut');
    g.ungrade(1); g.music(null);
    yield G.choose(['yieldA', 'yieldB'], { reply: 'yieldR' });
    g.music('dread');
    yield cover(g, 'end', { '*': cam([me.x + me.b.fx * 1.1, 1.65, me.z + me.b.fz * 1.1], [me.x, 1.62, me.z], 32, { dof: 0.8, push: 0.25 }) });
    yield out(g, 1.2);
  },
});

export default chapter({ id: 'funeral', lines, scenes: [north, chapel, empty, committal, garden, wake, offer] });
