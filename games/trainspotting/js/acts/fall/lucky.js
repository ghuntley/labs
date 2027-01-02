// Chapter 15: a clean result, a full house, a visit to Tommy and the decision to leave.
import { chapter, scene, cam, move, angle, ots, track, cover, cycle, ask, press, errand, seatAll, quiet, out, table, N, S, W } from './kit.js';
import lines from './lines/lucky.js';

const clinic = scene({
  id: 'clinic', title: 'The result', place: 'The clinic', set: 'clinic', look: 'overcast', inside: 'clinical', ins: { exp: 1.0, lampI: 0.9 }, amb: 'hospital', music: null, grade: { drain: 0.3 },
  me: ['renton', 'start', 'nervous'], cast: { nurse: ['nurse', 'nurse', 'idle', { voice: 'woman' }], doctor: ['doctor', 'door', 'idle', { hidden: true, hold: 's_folder' }] },
  *run(g) {
    const me = g.me, nurse = g.who('nurse'), doc = g.who('doctor');
    yield cover(g, 'open', { '*': move([1.9, 2.3, 2.3], [1.6, 2.1, 2.0], [-0.2, 0.9, -1.2], 8, 60) });
    g.autoCam(); yield g.say('nurse');
    nurse.walk('door'); g.after(1.5, () => { nurse.hide(); g.sfx('door', 0.6); });
    yield errand(g, 'Take a seat', [
      { at: 'patient', label: 'Sit down', sfx: 'creak' },
      { at: 'poster', label: 'Read the poster', opt: true, over: 'poster.0', h: 1.7 }, { at: 'leaflets', label: 'Pick up a leaflet', opt: true, over: 'poster.1', sfx: 'paper', h: 1.2 },
    ]);
    yield quiet(g, 5);
    me.place('patient', 'sit'); me.fixed = true;
    const onMe = cam([0.75, 1.45, -1.55], [0.2, 1.25, -0.05], 34, { dof: 0.7, push: 0.08 }), onDoc = cam([-0.3, 1.45, 0.2], [0.3, 1.27, -1.8], 34, { dof: 0.7, push: 0.06 });
    const side = cam([-1.0, 1.5, -0.9], [0.3, 1.15, -0.9], 62);
    yield cover(g, 'wait', { '*': cam([0.2, 1.3, -0.2], [1.3, 2.8, 0.4], 62, { to: [0.2, 1.3, -0.2], atTo: [-0.4, 2.8, 1.3], dur: 6, dof: 0 }) });
    g.sfx('door'); doc.place('start', 'idle').show();
    g.cam(cam([-0.9, 1.7, -2.2], [1, 1.3, 1.5], 50));
    yield g.say('doc.0', { cam: false });
    yield g.cut(() => { doc.place('doc', 'sit'); doc.hold(null); doc.fixed = true; g.prop('s_folder', [0.3, 0.76, -1.15, 0.1]); g.cam(side); }, 0.25);
    const C = { doctor: onDoc, renton: onMe, '*': side };
    const pick = ids => { g.cam(onMe); return ask(g, '', ids, { cam: false, onPick: i => { if (g.ch.lines[ids[i] + 'r']) g.cam(onDoc); } }); };
    g.sfx('page'); yield cover(g, 'doc.1', C);
    yield pick(['docA', 'docB']);
    g.cam(onMe); for (let i = 0; i < 3; i++) { g.sfx('heartbeat', 0.8); yield 0.8; }
    yield press(g, 'Hear the result', { goal: 'Hear the result' });
    g.beat = 'result';
    yield cover(g, 'result', C);
    g.cam(onMe); g.sfx('breath'); g.grade({ drain: 0 }, 1); yield 1.5;
    yield pick(['resultA', 'resultB']);
    yield cover(g, 'advice', C);
    yield out(g, 0.6);
  },
});

const CALLS = [24, 7, 1, 11, 36, 88, 21, 59, 44, 90, 72, 66];
const bingo = scene({
  id: 'bingo', title: 'Full house', place: 'The social club', set: 'bingo', look: 'night', inside: 'pub', ins: { exp: 1.35, lampI: 1.5 }, amb: 'pub', music: null,
  me: ['renton', 't1', 'sit'], cast: { mum: ['mum', 't0', 'sit'], dad: ['dad', 't2', 'sit'], caller: ['man', 'caller', 'idle', { voice: 'caller', fixed: true }],
    regular: ['oldwoman', 't3', 'sit'], keeper: ['woman2', 'keeper', 'work', { extra: true }] },
  extra: ['oldman', 'oldwoman', 'woman', 'woman2', 'man2'],
  *run(g) {
    const me = g.me, mum = g.who('mum'), dad = g.who('dad'), T = table(g, ['t0', 't1', 't2', 't3']);
    seatAll(g, Array.from({ length: 12 }, (_, i) => 'p' + ((i * 7) % 30)), ['oldwoman', 'oldman', 'woman2', 'oldwoman', 'man2', 'woman'], ['sit', 'sitTable', 'sit']);
    for (const id of ['t0', 't1', 't2', 't3']) { const p = g.near(id, 0.62); g.prop('s_bingo', p, { dy: 0.745, s: 0.7 }); }
    const C = { mum: T.on(mum), dad: T.on(dad), renton: T.on(me), oldwoman: T.on('regular'), caller: cam([0.4, 2.0, -2.8], [-0.1, 2.05, -6], 36, { dof: 0.5 }), '*': T.wide };
    yield cover(g, 'bingoIn', { 0: move([3.5, 2.4, 6.5], [2.6, 2.0, 4.6], [0.4, 1.1, 0.5], 5, 55), 1: C.dad });
    yield cover(g, 'eyesDown', C);
    const lines_ = {}; CALLS.forEach((n, i) => { lines_[n] = `calls.${i}`; });
    yield g.play('bingo', { goal: 'Keep half an eye on your card', calls: CALLS, need: 7, every: 3.0, miss: [2, 5, 8], lines: lines_, rigged: 'Mum shouts for you', quiet: true, cam: cam([T.x + 2.4, 1.9, T.z + 2.2], [T.x, 1.0, T.z], 50),
      onCall: (n, i) => { if (i === 1) g.over('luckyVo.0'); if (i === 4) g.over('luckyVo.1'); if (i === 3) g.over('nudge.0'); if (i === 6) g.over('nudge.1'); if (i === 8) g.over('nudge.2'); } });
    g.hush();
    if (!g.heard.some(l => l.id === 'luckyVo.1')) yield cover(g, 'luckyVo.1', { '*': C.renton });
    yield cover(g, 'house', { ...C, 1: T.wide }, { 1: () => { mum.overlay = 'raise'; g.sfx('murmur'); }, 2: () => { mum.overlay = null; } });
    mum.overlay = null;
    yield cover(g, 'checked', C, { 0: () => { g.sfx('applause', 0.5); g.sfx('cash'); } });
    g.prop('s_notes', g.near('t1', 0.6), { dy: 0.76 });
    yield cover(g, 'cheer', C);
    g.grade({ drain: 0.6 }, 0.8); g.music('numb');
    yield cover(g, 'battle', { 0: { ...T.on(me, 0.2, 26), push: 0.2 }, 1: move([T.x + 0.3, 3.3, T.z + 0.6], [T.x - 0.3, 3.3, T.z + 0.5], [T.x, 0.7, T.z], 7, 55), 2: C.renton });
    g.ungrade(2);
    yield cover(g, 'winnings', C);
    yield T.choose(['winA', 'winB']);
    yield out(g, 0.8);
  },
});

const OUT = { set: 'estate', place: 'The edge of town', look: 'overcast', lookMod: { sat: 0.7, fog: 0.008 }, amb: 'wind' };
const estate = scene({
  id: 'estate', title: 'Cairn House', ...OUT, music: 'numb', grade: { drain: 0.3 },
  me: ['renton', 'start'], cast: { nb: ['man2', 'neighbour', 'arms'], tommy: ['tommy_ill', 'tommy', 'sad', { hidden: true }] },
  *run(g) {
    const me = g.me, nb = g.who('nb'), tom = g.who('tommy');
    yield cover(g, 'estate', { '*': cam([6, 1.2, 24], [0, 30, -14], 55, { to: [5, 1.6, 23.5], atTo: [2, 2, -10], dur: 8, dof: 0 }) });
    yield g.goto([2, -3], "Find Tommy's block", { r: 3 });
    yield cover(g, 'graffiti', { '*': move([7, 1.6, -3.5], [8, 1.5, -4.5], [9, 1.2, -8.8], 6, 50) });
    me.place([3.8, -4.4, 1.9]); nb.face(me, true); me.face(nb, true);
    yield cover(g, 'neighbour', { '*': ots(g, me, nb, 1, 38) });
    g.cam(ots(g, nb, me, -1, 38)); yield ask(g, '', ['neighbourA', 'neighbourB'], { cam: false });
    nb.walk([16, -7], { speed: 1.2 });
    yield g.use('door', "Knock on Tommy's door", { goal: "Knock on Tommy's door", act: 'knock', sfx: 'knock' });
    me.place([-0.5, -10.3, N]);
    const c = cam([2.2, 1.6, -8.2], [0, 1.5, -11], 45);
    yield cover(g, 'knock', { '*': c }, { 0: () => { me.act('knock'); g.sfx('knock'); }, 1: () => { me.act('knock'); g.sfx('knock', 1, 0.9); g.shake(0.1); }, 2: () => me.act('knock') }, { gap: 0.8 });
    yield 1.2; g.sfx('lock'); g.sfx('creak');
    tom.place([0.6, -11.1, -0.6], 'sad').show(); me.place([-0.7, -10.0, 2.3]);
    yield cover(g, 'letIn', { '*': ots(g, me, tom, 1, 38) });
    yield out(g, 0.6);
  },
});

const flat = scene({
  id: 'flat', title: 'Tommy', place: "Tommy's flat", set: 'tommyruin', look: 'day', inside: 'squalid', ins: { bakeI: 1.0, sun: 1.0, exp: 1.3 }, amb: 'flat', music: null, grade: { drain: 0.35 },
  me: ['renton', 'start'], cast: { tommy: ['tommy_ill', 'chair', 'sit', { fixed: true, mood: 'weary' }] }, props: { ball: ['g_flatball', 'ball', { s: 1.2 }] },
  *run(g) {
    const me = g.me, tom = g.who('tommy'), ball = g.props.ball;
    yield cover(g, 'inside', { '*': move([2.2, 2.0, 2.9], [1.6, 1.8, 2.8], [-1.2, 0.8, -1.5], 7, 62) });
    yield errand(g, 'Look at what is left', [
      { at: 'wall', label: 'The poster', over: 'things.0', h: 1.9 }, { at: 'sink', label: 'The sink', over: 'things.1' }, { at: 'table', label: 'A sealed letter', over: 'things.2', sfx: 'paper', h: 0.8 },
    ], { need: 2 });
    yield quiet(g, 5);
    yield g.use('ball', 'Pick up the football', { goal: 'The old football', act: 'pick', sfx: 'bounce' });
    yield cover(g, 'ball', { '*': cam([1.2, 0.4, 0.2], [0.3, 0.15, -0.9], 40, { dof: 0.8 }) });
    ball.remove();
    yield g.cut(() => me.place([-0.3, 1.3, W], 'idle'), 0.25);
    yield g.play('keepy', { goal: 'Kick it about, for old times', wall: [-2.6, 1.3, W], flat: true, n: 5, drops: 4, soft: true, quiet: true, weight: 0.5 });
    yield cover(g, 'kick', { renton: angle(g, me, 0.6, 1.8, 0, 38), tommy: angle(g, tom, 0.3, 1.6, 0.1, 36) });
    g.prop('g_flatball', [-1.6, 1.6, 0.4], { s: 1.2 });
    yield g.cut(() => { me.place('chair2', 'sit'); me.fixed = true; }, 0.3);
    const onT = ots(g, me, tom, 1, 26, { back: 0.5, off: 0.45 }), onR = ots(g, tom, me, -1, 26, { back: 0.5, off: 0.45 });
    const cT = angle(g, tom, 0.45, 1.4, 0.05, 32), cR = cam([-0.15, 1.3, -0.35], [1.17, 1.2, -0.53], 34, { dof: 0.7, push: 0.06 }), wide = cam([0.2, 1.3, 2.6], [-0.2, 0.9, -1.1], 58);
    const C = { tommy: cycle(onT, cT), renton: cycle(onR, cR), '*': wide };
    const left = ['chat1', 'chat2', 'chat3'];
    for (let i = 0; i < 2; i++) { g.cam(cR); const k = yield ask(g, i ? 'Try something else' : 'Say something', left, { cam: false, onPick: j => g.cam(cT) }); left.splice(k, 1); }
    yield 1;
    yield cover(g, 'test', { tommy: cT, renton: cR }, {}, { gap: 0.7 });
    yield 1.2; yield cover(g, 'nice', { '*': cT });
    yield 1; yield cover(g, 'sorry', { '*': cR });
    yield cover(g, 'ask', C); yield cover(g, 'loan', { '*': cT });
    g.cam(cR); yield ask(g, '', ['loanA', 'loanB'], { cam: false });
    yield g.cut(() => { me.fixed = false; me.place(g.near(tom, 0.9, 0.7), 'idle'); me.face(tom, true); me.overlay = 'offer'; me.hold('s_notes'); g.cam(wide); }, 0.25);
    g.sfx('cash', 0.4); yield 1; me.hold(null); me.overlay = null; tom.hold('s_notes');
    g.music('grief');
    yield cover(g, 'loanVo', { '*': move([1.0, 1.5, -0.6], [0.6, 1.45, -0.7], [-1.3, 1.15, -1.3], 6, 50) });
    yield cover(g, 'thanks', { tommy: cT, renton: angle(g, me, 0, 1.5, 0, 34, { abs: me.ry - 0.6 }) });
    me.walk('door', { speed: 1.1 });
    yield cover(g, 'thanksVo', { '*': cam([1.8, 1.2, 2.4], [-1.5, 0.9, -1.5], 45, { push: 0.1 }) });
    g.sfx('door', 0.6); yield out(g, 1);
  },
});

const decide = scene({
  id: 'decide', title: 'Somewhere else', ...OUT, music: null, grade: { drain: 0.3 }, card: false,
  me: ['renton', [0, -8, S]], cast: { gav: ['gav', [3, 16, N], 'idle'] },
  *run(g) {
    const me = g.me, gav = g.who('gav');
    g.cam(track(g, me, [1.5, 1.5, 4], [0, 1.4, 0], 45)); me.gait = 'walkSlow'; me.walk([0.5, 6], { speed: 1.3 });
    gav.walk([1.2, 9], { speed: 1.6 }); yield 4; me.halt(); gav.halt(); me.gait = 'walk';
    me.place([0.2, 4, 0.2]); gav.place([0.6, 5.8, N + 0.2]);
    const C = { gav: ots(g, me, gav, 1, 36), renton: ots(g, gav, me, -1, 36) };
    yield cover(g, 'gav', { ...C, 0: cam([4, 1.5, 3], [0.4, 1.4, 5], 45) });
    yield cover(g, 'blunt', { 0: C.gav, 1: angle(g, gav, 0.4, 1.4, 0, 34) });
    yield cover(g, 'blunt2', { '*': cam([-4, 1.2, 6.5], [0.4, 1.6, 4.5], 50, { push: 0.1 }) });
    g.cam(C.renton); yield ask(g, '', ['bluntA', 'bluntB'], { cam: false, onPick: () => g.cam(C.gav) });
    gav.act('yes'); gav.walk([-20, 14], { speed: 1.4 });
    g.music('wistful'); g.grade({ drain: 0 }, 0.3);
    me.walk([3.5, 24], { speed: 1.3 });
    yield cover(g, 'decide', { 0: track(g, me, [1.2, 1.6, 3], [0, 1.5, 0], 42), 1: cam([8, 1.0, 22], [0, 8, -10], 55, { dof: 0 }), 2: track(g, me, [0.3, 1.65, 1.8], [0, 1.6, 0], 38) });
    yield out(g, 0.8);
  },
});

const bye = scene({
  id: 'bye', title: 'Goodbye', place: 'Home', set: 'home', look: 'day', inside: 'warm', amb: 'room', music: 'wistful', card: false,
  me: ['renton', 'mid2', 'idle', { hold: 'suitcase' }], cast: { mum: ['mum', 'mid', 'sad'] },
  *run(g) {
    const me = g.me, mum = g.who('mum'); mum.place(g.near(me, 1.1)); 
    yield cover(g, 'mumBye', { mum: ots(g, me, mum, 1, 38), renton: ots(g, mum, me, -1, 38) });
    yield out(g, 1.2);
  },
});

export default chapter({ id: 'lucky', lines, scenes: [clinic, bingo, estate, flat, decide, bye] });
