// Chapter 14: locked in a childhood bedroom while it stretches, fills with visitors and turns into a quiz show.
import { chapter, scene, Play, cam, move, fnCam, angle, eyes, cover, cycle, ask, round, parley, press, errand, out, black, clamp, damp, lerp, halo, PI, N, S, E, W } from './kit.js';
import { surfaced, scrap, box, glowMat, veil, mood } from './fx.js';
import { K } from './tuning.js';
import lines from './lines/withdrawal.js';

// ------------------------------------------------------------ the door that backs away
// Walk toward the door. It creeps off, and now and then the room lurches longer: brace through the lurch.
class Stretch extends Play {
  start() {
    const g = this.g, me = this.mine(); this.st = this.o.st;
    this.controls = { move: true, moveLabel: 'Walk', act: 'Brace' }; this.help = 'Walk to the door. When the room lurches, hold Brace.';
    me.place([0, 1.0, N], 'idle'); me.gait = 'stagger'; this.st.z = me.z - K.stretchStartM; this.d0 = K.stretchStartM;
    this.next = 2.6; this.phase = 'calm'; this.lost = 0; this.n = 0; this.said = 0;
    this.view(() => ({ pos: [me.x * 0.5 + 0.5, 1.75, me.z + 2.3], at: [0, 1.25, me.z - 6], fov: 62 + this.st.pull * 22, roll: Math.sin(this.t * 1.1) * 0.05 + this.st.pull * 0.08 * Math.sin(this.t * 9) }), { yaw: PI });
  }
  tick(dt, inp) {
    const g = this.g, me = this.me, st = this.st, b = me.b;
    const tire = clamp(1 - this.t / this.easier(K.stretchTireSec, -0.5), 0.25, 1) * this.harder(1, 0.5);
    this.next -= dt;
    if (this.next <= 0) {
      if (this.phase === 'calm') { this.phase = 'warn'; this.next = this.easier(K.stretchWarnSec); g.sfx('creak', 1, 0.6); g.sfx('sting', 0.4, 0.6); }
      else if (this.phase === 'warn') { this.phase = 'surge'; this.next = K.stretchSurgeSec; g.sfx('whoosh', 1, 0.5); g.shake(0.35); this.n++; if (this.n === 1) g.over('stretch2.1', { now: true }); else this.bark('waves'); }
      else { this.phase = 'calm'; this.next = K.stretchSurgeEverySec * this.r(0.8, 1.2); }
    }
    const brace = !!inp.held, fwd = clamp(-(inp.mz || 0) || (inp.y || 0), -1, 1);
    let go = 0;
    if (brace) b.move(g.w, 0, 0, 2, dt, true); else { b.move(g.w, (inp.mx || 0) * 0.6, -fwd, K.stretchWalkMps, dt, true); }
    b.x = clamp(b.x, -1.1, 1.1); b.z = Math.min(1.3, b.z); if (b.speed < 0.2) b.ry = damp(b.ry, b.ry < 0 ? -PI : PI, 5, dt);
    me.pose(brace ? 'crouch' : 'idle');
    if (this.phase === 'surge') { go = K.stretchSurgeMps * tire * (brace ? K.stretchBraceK : 1); if (!brace) this.lost += dt; }
    else if (this.phase === 'calm') go = K.stretchCreepMps * tire * (fwd > 0.2 ? 1 : 0.4);
    st.z = Math.max(me.z - K.stretchMaxM, -31, st.z - go * dt);
    if (st.z <= -30.5) { st.z = -30.5; b.z += go * dt; } // out of corridor: the floor carries him back instead
    st.pull = damp(st.pull, this.phase === 'surge' ? 1 : this.phase === 'warn' ? 0.4 : 0.1, 5, dt); st.speed = 0.4 + go * 1.5;
    const d = me.z - st.z;
    this.prompt = this.phase === 'calm' ? '' : brace ? 'Hold fast' : 'Brace!';
    g.meter('door', 'To the door', 1 - d / K.stretchMaxM, { text: `${Math.max(0, d).toFixed(0)} m`, kind: this.phase === 'surge' ? 'bad' : 'good' });
    g.grade({ warp: 0.15 + st.pull * 0.6, fever: 0.2 + st.pull * 0.4 }, 5); g.intensity = 0.4 + st.pull * 0.6;
    if (d < K.stretchReachM) { me.pose('idle'); g.sfx('thud'); st.pull = 0; this.finish(clamp(1 - this.lost * 0.25, 0.4, 1), {}, 0.4); }
  }
  auto() { return this.phase === 'calm' ? { mz: -1, mx: 0, y: 1 } : { held: true }; }
}

// The far end of the long room, and trains running along its walls.
function farWall(g, st) {
  const door = g.prop('s_door', [-0.41, 0, st.z + 0.06, 0]);
  const L = g.light([0, 1.8, st.z + 1.5], '#ffd8a0', 0.7, 7);
  g.every(() => { door.z = st.z + 0.06; door.hidden = !!st.open || !!st.bare; L.p = [0, 2.0, st.z + 1.6]; });
  g.gfx(kit => {
    const { THREE } = kit, end = kit.add(new THREE.Group());
    const wall = surfaced(kit, 'trainpaper', new THREE.PlaneGeometry(3.2, 3.6), { tile: 1.4, color: [0.62, 0.58, 0.52] }); wall.position.y = 1.8; end.add(wall);
    const white = kit.mat({ color: 0xd8d0c0 });
    box(kit, 0.08, 2.1, 0.08, -0.46, 1.05, 0.04, white, end); box(kit, 0.08, 2.1, 0.08, 0.46, 1.05, 0.04, white, end); box(kit, 1.0, 0.08, 0.08, 0, 2.06, 0.04, white, end);
    box(kit, 3.2, 0.18, 0.03, 0, 0.09, 0.015, white, end);
    const gap = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 2.02), glowMat(kit, '#ffe8c0', 1.6)); gap.position.set(0, 1.01, 0.02); end.add(gap);
    const spill = halo(kit, [1, 0.8, 0.5], 3); spill.position.set(0, 1.2, 0.3); end.add(spill);
    // bands of wallpaper sliding past
    const bands = [];
    for (const sg of [-1, 1]) for (const y of [0.7, 2.7]) {
      const geo = new THREE.PlaneGeometry(36, 0.46); const m = surfaced(kit, 'trainpaper', geo, { tile: 1.4, color: [0.7, 0.64, 0.56] });
      m.rotation.y = -sg * PI / 2; m.position.set(sg * 1.585, y, -14); kit.add(m); bands.push({ uv: geo.attributes.uv, base: geo.attributes.uv.array.slice(), dir: (y > 1 ? 1 : -1) * sg });
    }
    let off = 0;
    return {
      update: dt => {
        end.position.z = st.z; gap.visible = spill.visible = !!st.open; off += dt * (st.speed || 0.3);
        for (const b of bands) { for (let i = 0; i < b.base.length; i += 2) b.uv.array[i] = b.base[i] + off * b.dir * 0.5; b.uv.needsUpdate = true; }
      },
      dispose: () => scrap(kit),
    };
  });
}

// ------------------------------------------------------------ shared staging in the bedroom
const ROOM = { set: 'bedroom', place: 'Your old room' };
const FEVER = { look: 'night', inside: 'fever', ins: { bake: [0.55, 0.8, 0.7], bakeI: 1.0, lampI: 1.0, lamp: [1, 0.55, 0.35], amb: 0.14, sun: 0, exp: 1.3 } };

function bedroom(g, { duvet = true, open = 0 } = {}) {
  const me = g.me, bed = g.pos('bed');
  const door = g.prop('s_door', 'hinge'); const shut = door.ry;
  const R = { me, bed, door, swing: (k, sec = 0.6) => { const a = (door.ry - shut) / 1.6; return g.tween(sec, u => { door.ry = shut + lerp(a, k, u) * 1.6; }); } };
  door.ry = shut + open * 1.6;
  if (duvet) R.duvet = g.prop('s_duvet', bed, { dy: 0.5 });
  R.lie = (anim = 'lie') => { me.place(bed, anim); me.dy = 0.48; me.fixed = true; };
  R.sitUp = () => { me.place({ x: bed.x, y: 0, z: bed.z - 0.35, ry: S }, 'recline'); me.dy = 0.42; me.fixed = true; if (R.duvet) R.duvet.z = bed.z + 0.35; };
  R.onMe = () => { const h = eyes(g, me); return /lie/.test(me.anim) ? cam([h[0] + 0.5, h[1] + 1.25, h[2] + 0.7], h, 40, { dof: 0.7, push: 0.08 }) : cam([h[0] + 0.35, h[1] + 0.1, h[2] + 1.4], [h[0], h[1] - 0.1, h[2]], 36, { dof: 0.7, push: 0.08 }); };
  R.fromBed = (who, fov = 40) => { const h = eyes(g, me), t = eyes(g, who); return cam([lerp(h[0], t[0], 0.1), Math.min(h[1] + 0.1, 1.4), lerp(h[2], t[2], 0.1) + 0.2], [t[0], t[1] - 0.12, t[2]], fov + 6, { dof: 0.6, push: 0.06 }); };
  R.wide = cam([0.9, 2.1, 2.2], [-0.6, 0.9, -1.4], 62);
  R.cams = () => ({ renton: () => R.onMe(), mum: () => R.fromBed('mum'), dad: () => R.fromBed('dad'), '*': R.wide });
  R.choose = function* (ids, o = {}) { g.cam(R.onMe()); return yield ask(g, o.q || '', ids, { cam: false, ...o, onPick: i => { const r = g.ch.lines[ids[i] + 'r']; if (r) g.cam(R.fromBed(r[0].who)); } }); };
  return R;
}

// ------------------------------------------------------------ locked in
const room = scene({
  id: 'room', title: 'Three bolts', ...ROOM, look: 'overcast', inside: 'dim', ins: { stretch: { dir: [0, 1], from: 0, reach: 4 } }, amb: 'room', music: 'numb', grade: { drain: 0.25 },
  me: ['renton_bed', [0.3, 0.6, S], 'idle'], cast: { mum: ['mum', 'hall', 'idle', { hidden: true }], dad: ['dad', 'hall2', 'arms', { hidden: true }] },
  *run(g) {
    const R = bedroom(g, { open: 1 }), me = g.me, mum = g.who('mum'), dad = g.who('dad');
    // from the hall: the door swings shut and the bolts go home
    dad.place([1.2, 3.4, -2.4], 'idle').show();
    g.cam(cam([-0.4, 1.6, 4.1], [0.5, 1.2, 2.6], 60));
    yield R.swing(0, 0.8); g.sfx('slam'); g.shake(0.2);
    const bolts = [0.6, 1.15, 1.7].map(y => g.prop('s_bolt', [0.2, y, 2.66, 0], { s: 1.3 }));
    g.cam(cam([0.6, 1.2, 3.9], [0.2, 1.15, 2.66], 62, { to: [0.5, 1.2, 3.6], dur: 4 }));
    dad.overlay = 'offer';
    g.fork(function* () { for (const b of bolts) { yield 0.7; g.sfx('bolt'); yield g.tween(0.2, u => { b.x = 0.2 - u * 0.1; }); } });
    yield g.say('bolts', { cam: false });
    dad.hide(); dad.overlay = null; bolts.forEach(b => b.remove());
    yield cover(g, 'open', { '*': move([0.9, 1.9, 2.2], [0.6, 1.7, 1.8], [-1, 1.1, -1.5], 7, 60) });
    yield errand(g, 'Look round your old room', [
      { at: 'rosette', label: 'The rosette', over: 'look.0', h: 1.6 }, { at: 'desk', label: 'School jotters', over: 'look.1', sfx: 'page', h: 1 },
      { at: 'records', label: 'Old records', over: 'look.2', h: 1 }, { at: [0.3, -1.8], label: 'The window', over: 'look.3', sfx: 'rattle', act: 'shove', h: 1.6 },
    ], { need: 3 });
    yield g.use('door', 'Try the door', { goal: 'Try the door', sfx: 'rattle', act: 'knock' });
    g.sfx('knock'); yield cover(g, 'rattle', { '*': cam([-0.6, 1.7, 0.6], [0.5, 1.5, 2.2], 45) });
    yield g.cut(() => { R.sitUp(); g.cam(cam([-0.7, 2.45, -1.2], [-0.75, 0.5, -1.4], 60)); });
    yield cover(g, 'limbo', { 0: move([-0.7, 2.45, -1.0], [-0.7, 2.45, -1.3], [-0.75, 0.5, -1.4], 6, 60), 1: R.onMe() });
    g.music('dread'); g.grade({ fever: 0.2 }, 0.5);
    yield cover(g, 'coming', { 0: move([0.9, 1.2, 1.8], [0.2, 1.1, 0.2], [-0.75, 0.9, -1.9], 6, 50), 1: R.onMe() });
    g.ungrade(2);

    // soup
    g.sfx('bolt'); g.sfx('bolt', 0.8, 1.1); yield 0.5; g.sfx('creak');
    mum.place('hall').show(); dad.place('hall2', 'arms').show();
    g.cam(cam([-0.9, 1.3, -1.6], [0.5, 1.2, 2.5], 50)); yield R.swing(1, 0.8);
    mum.overlay = 'hands'; const tray = g.prop('s_tray', mum, { dy: 1 });
    const carry = g.every(() => { tray.x = mum.x + mum.b.fx * 0.38; tray.z = mum.z + mum.b.fz * 0.38; tray.y = 1.0; tray.ry = mum.ry; });
    mum.walk([[0.5, 2.2], [0.2, -1.2]], { speed: 1.4 }); dad.walk([[0.5, 2.2], [0.5, -0.2]], { speed: 1.3 });
    yield g.until(() => !mum.walker && !dad.walker, 6);
    mum.place([0.3, -1.1, W - 0.4]); dad.place([0.6, -0.1, -2.3], 'arms'); carry.remove(); mum.overlay = null;
    Object.assign(tray, { x: R.bed.x, y: 0.8, z: R.bed.z + 0.2, ry: 0 });
    g.beat = 'soup';
    const both = cam([-1.3, 1.4, -1.7], [0.4, 1.45, -0.7], 55, { dof: 0.4, push: 0.05 });
    const C = { ...R.cams(), mum: cycle(both, () => R.fromBed('mum')) };
    yield cover(g, 'soup', C); yield cover(g, 'dad1', C);
    const pleas = ['pleaA', 'pleaB', 'pleaC', 'pleaD'];
    for (let i = 0; i < 3 && pleas.length; i++) {
      const k = yield R.choose(pleas, { q: i ? 'Try again' : 'Ask them' }); const [p] = pleas.splice(k, 1);
      g.grade({ fever: 0.15 * (i + 1), warp: 0.08 * (i + 1) }, 1);
      if (p === 'pleaD') break;
    }
    yield cover(g, 'beg', { 0: R.onMe(), 1: { ...R.onMe(), fov: 30, roll: 0.12 } }, { 1: () => { g.shake(0.4); g.sfx('thud'); } });
    tray.remove();
    g.cam(cam([-0.9, 1.4, -1.7], [0.5, 1.2, 2.5], 50));
    dad.walk([[0.5, 2.2], [0.9, 3.6]], { speed: 1.8 }); mum.walk([[0.5, 2.2], [0.2, 3.6]], { speed: 1.8 });
    yield 2.6; mum.hide(); dad.hide(); yield R.swing(0, 0.4); g.sfx('slam'); g.sfx('bolt'); g.after(0.4, () => g.sfx('bolt'));
    yield g.cut(() => { me.dy = 0; me.fixed = false; me.place('door', 'angry'); R.duvet.z = R.bed.z; g.cam(cam([-0.5, 1.5, 0.8], [0.5, 1.5, 2.3], 45)); }, 0.2);
    yield g.play('tug', { goal: 'Hammer on the door', verb: 'Hammer', sec: 3, sfx: 'knock', soft: true, quiet: true, weight: 0.5, cam: g.camState, onFill: v => { if (Math.floor(v * 6) !== R.k) { R.k = Math.floor(v * 6); g.sfx('knock'); me.act('knock', 0.4); g.shake(0.15); } } });
    g.cam(cam([-0.5, 1.5, 0.8], [0.5, 1.5, 2.3], 45)); yield g.say('shut', { cam: false });
    g.sfx('whoosh', 1, 0.4); g.grade({ warp: 0.35, fever: 0.5, stretch: 1 }, 0.9);
    // the door runs away from him down a lengthening room
    me.place([0.75, -0.1, S - 0.1], 'nervous');
    g.cam(cam([-0.3, 1.55, -2.1], [0.4, 1.25, 2.5], 64, { to: [-0.2, 1.5, -1.9], fovTo: 56, dur: 4 }));
    yield g.say('stretch', { cam: false });
    yield out(g, 0.4);
  },
});

// ------------------------------------------------------------ the long room
const long = scene({
  id: 'long', title: 'The room grows', set: 'longroom', place: 'Your old room', ...FEVER, amb: 'drone', music: 'fever', grade: { fever: 0.2, warp: 0.15 },
  me: ['renton_bed', 'start', 'stagger'],
  *run(g) {
    const me = g.me, st = { z: -3, pull: 0, speed: 0.3 }; farWall(g, st);
    g.cam(fnCam(() => ({ pos: [0.6, 1.6, me.z + 2.2], at: [0, 1.3, st.z], fov: 50 + clamp((-st.z - 3) / 5, 0, 1) * 25 })));
    g.sfx('creak', 1, 0.5); g.tween(3.5, u => { st.z = lerp(-3, 1.2 - K.stretchStartM, u); st.speed = 3 * Math.sin(u * PI) + 0.3; });
    yield 1.5; yield g.say('stretch2.0', { cam: false });
    yield g.play('stretch', { goal: 'Reach the door', st, quiet: true });
    g.ungrade(3);
    // the door gives on to nothing; back in bed
    yield g.cut(() => { me.place('bed', 'lie'); me.dy = 0.48; st.z = -14; st.speed = 2.5; g.prop('s_duvet', 'bed', { dy: 0.5 }); g.cam(move([0.9, 1.3, 1.5], [0.6, 1.5, 0.5], [-1.6, 1.4, -4], 6, 60)); }, 0.4);
    yield g.say('trains', { cam: false });
    const h = eyes(g, me);
    yield g.play('endure', { goal: 'Ride out the fever', verb: 'Hold on', meter: 'Will', sec: 24, waves: 3, barks: 'waves', labels: ['The shivers', 'The sweats', 'The wanting'], quiet: true, soft: true,
      cam: fnCam(() => ({ pos: [h[0] + Math.sin(g.time * 0.3) * 0.5, 2.4, h[2] - 0.9], at: [h[0], h[1], h[2] - 0.3], fov: 55 + st.pull * 15 })),
      onTick: (v, p) => { st.pull = p; st.speed = 1 + p * 5; st.z = -10 - p * 8; } });
    g.sfx('static'); g.flash(0.4); yield out(g, 0.2);
  },
});

// ------------------------------------------------------------ visitors
const guests = scene({
  id: 'guests', title: 'Visitors', ...ROOM, ...FEVER, amb: 'drone', music: 'dread', grade: { fever: 0.25, warp: 0.12 }, card: false,
  me: ['renton_bed', 'bed', 'lie', { dy: 0.48, fixed: true }],
  cast: { begbie: ['begbie_vest', 'bed2', 'lie', { dy: 0.48, fixed: true }], sickboy: ['sickboy', 'guest', 'idle', { hidden: true }], mum: ['mum', 'guest2', 'idle', { hidden: true }] },
  *run(g) {
    const R = bedroom(g), me = g.me, fb = g.who('begbie'), sb = g.who('sickboy'), mum = g.who('mum');
    // two heads on one pillow
    me.b.x = R.bed.x - 0.24; fb.b.x = R.bed.x + 0.26; R.duvet.x = R.bed.x;
    const d2 = g.prop('s_duvet', { x: R.bed.x + 0.3, y: 0, z: R.bed.z + 0.05, ry: 0 }, { dy: 0.49 }); R.duvet.x -= 0.15;
    const top = cam([R.bed.x, 2.3, R.bed.z - 0.45], [R.bed.x, 0.6, R.bed.z - 0.62], 50, { dof: 0.3 });
    const onB = cam([R.bed.x - 0.1, 1.6, R.bed.z - 0.2], [fb.x, 0.68, R.bed.z - 0.65], 36, { dof: 0.6, push: 0.1 }), onR = cam([R.bed.x + 0.1, 1.6, R.bed.z - 0.2], [me.x, 0.68, R.bed.z - 0.65], 36, { dof: 0.6 });
    g.beat = 'begbie'; g.sfx('sting', 0.6);
    yield cover(g, 'begbie', { begbie: top, renton: onR });
    yield cover(g, 'begbie2', { 0: onB, 1: { ...onB, fov: 28 } });
    g.cam(onR); yield ask(g, '', ['begbieA', 'begbieB'], { cam: false, limit: 8, onPick: () => g.cam(onB) });
    g.flash(0.5); g.sfx('whoosh'); fb.hide(); d2.remove(); R.duvet.x = R.bed.x; R.sitUp();

    // Sick Boy takes tea
    g.beat = 'sickboy';
    sb.place([0.45, -0.9, -2.0], 'idle').show(); mum.place([0.6, 0.1, -2.6], 'idle').show(); sb.face(mum, true); mum.face(sb, true);
    sb.hold('s_teacup'); sb.overlay = 'offer'; mum.overlay = 'hands';
    const plate = g.prop('s_biscuits', g.near(mum, 0.38), { dy: 1.05 });
    g.sfx('clink');
    const C = { sickboy: cycle(() => angle(g, sb, 0.5, 1.5, 0, 38), () => R.fromBed(sb)), mum: () => angle(g, mum, -0.5, 1.5, 0, 38), renton: () => R.onMe() };
    yield cover(g, 'sickboy', { 0: cam([-1.3, 1.5, -2.1], [0.5, 1.35, -0.4], 55), 1: angle(g, sb, 0.5, 1.4, 0, 36) });
    yield cover(g, 'sickboy2', C);
    g.cam(R.onMe()); yield ask(g, '', ['sickboyA', 'sickboyB'], { cam: false, onPick: i => g.cam(i ? angle(g, mum, -0.5, 1.5, 0, 38) : angle(g, sb, 0.5, 1.4, 0, 36)) });
    plate.remove();
    // the telly comes on by itself
    sb.hide(); mum.hide(); g.sfx('switch'); g.sfx('static');
    const tv = g.pos('tv'), f = g.near(tv, 1.0), sc = [tv.x + Math.sin(tv.ry) * 0.2, 0.92, tv.z + Math.cos(tv.ry) * 0.2];
    g.light([f.x, 1.2, f.z], '#c080ff', 1.2, 5); g.music('gameshow');
    g.cam(cam([f.x + Math.sin(tv.ry) * 0.6, 1.3, f.z + Math.cos(tv.ry) * 0.6], sc, 50, { to: [sc[0] + Math.sin(tv.ry) * 0.45, 0.95, sc[2] + Math.cos(tv.ry) * 0.45], dur: 2.2, ease: 'in' }));
    yield 2.2; g.flash(0.8);
  },
});

// ------------------------------------------------------------ the quiz
function studio(g) {
  const st = { flash: 0, col: [1, 0.8, 0.3], dim: 0, score: 0, text: 'KNOW YOUR FAMILY', sub: '' };
  const lights = ['#ff40a0', '#40c0ff', '#ffd040'].map((c, i) => g.light([i * 3 - 3, 4, 0], c, 1.2, 10));
  g.every(() => { st.flash = Math.max(0, st.flash - 0.03); lights.forEach((l, i) => { const a = g.time * 1.3 + i * 2.1; l.p = [Math.sin(a) * 4, 3.5, -1 + Math.cos(a * 0.7) * 2]; l.i = (0.8 + 0.6 * Math.sin(g.time * 6.9 + i * 2)) * (1 - st.dim * 0.8) + st.flash * 2; }); });
  g.gfx(kit => {
    const { THREE } = kit;
    // a broadcast look: scanlines, a curved vignette, and a burst of colour on each answer
    const u = veil(kit, `vec2 p = vUv - .5; float scan = 0.5 + 0.5 * sin(vUv.y * 900.0); float roll = smoothstep(0.0, 0.08, abs(fract(vUv.y * 0.7 - uT * 0.12) - 0.5));
      float vig = smoothstep(0.35, 0.75, length(p * vec2(1.0, 1.1)));
      float n = fract(sin(dot(floor(vUv * 300.0) + floor(uT * 24.0), vec2(12.9898, 78.233))) * 43758.5453);
      vec3 col = mix(vec3(0.0), uC, uF); float a = 0.07 * scan + vig * 0.7 + (1.0 - roll) * 0.06 + n * 0.05 + uD * vig * 0.6;
      c = vec4(col * uF, clamp(a + uF * 0.35, 0.0, 0.95));`, { uF: { value: 0 }, uD: { value: 0 }, uC: { value: new THREE.Color() } });
    // chasing bulbs round the stage and sweeping beams
    const n = 48, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), n); kit.add(bulbs);
    const M = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2; M.makeTranslation(Math.sin(a) * 5.2, 0.06, -1.5 + Math.cos(a) * 5.2); bulbs.setMatrixAt(i, M); bulbs.setColorAt(i, col.set(1, 1, 1)); }
    bulbs.frustumCulled = false;
    const beams = [0, 1, 2, 3].map(i => {
      const geo = new THREE.CylinderGeometry(0.1, 1.1, 7, 20, 1, true); geo.translate(0, -3.5, 0);
      const m = kit.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(['#ff40a0', '#40c0ff', '#ffd040', '#a060ff'][i]) }, uK: { value: 0.25 } },
        vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4(position,1.); vF = abs(dot(normalize(normalMatrix*normal), normalize(-mv.xyz))); gl_Position = projectionMatrix*mv; }',
        fragmentShader: 'uniform vec3 uC; uniform float uK; varying vec2 vU; varying float vF; void main(){ gl_FragColor = vec4(uC * uK * vF * vF * vU.y, 1.0); }' })));
      m.position.set(-4.5 + i * 3, 6.2, 0.5); return m;
    });
    // the scoreboard
    const scr = kit.screen(2.6, 1.3, 512); scr.mesh.position.set(0, 4.0, -4.6); scr.mesh.scale.setScalar(0.85); scr.mesh.material.color.setScalar(1.3);
    let key = '';
    const paint = () => {
      const c = scr.ctx, w = scr.canvas.width, h = scr.canvas.height, gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3a1a8a'); gr.addColorStop(1, '#c02a8a');
      c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd040'; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#fff'; c.font = 'bold 34px sans-serif'; c.fillText(st.text, w / 2, 60, w - 50); c.fillStyle = '#ffd040'; c.font = 'bold 110px sans-serif'; c.fillText(st.sub || String(st.score), w / 2, 160, w - 50); scr.tex.needsUpdate = true;
    };
    return {
      update: () => {
        const t = g.time; u.uF.value = st.flash * (kit.view.motion ?? 1); u.uD.value = st.dim; u.uC.value.setRGB(...st.col);
        for (let i = 0; i < n; i++) { const on = (i + Math.floor(t * 10)) % 4 === 0; col.setHSL((i / n + t * 0.1) % 1, 0.9, on ? 0.6 : 0.12).multiplyScalar((on ? 4 : 1) * (1 - st.dim)); bulbs.setColorAt(i, col); }
        bulbs.instanceColor.needsUpdate = true;
        beams.forEach((b, i) => { b.rotation.set(-0.4 + Math.sin(t * 0.9 + i) * 0.3, 0, Math.sin(t * 1.2 + i * 1.7) * 0.5); b.material.uniforms.uK.value = 0.3 * (1 - st.dim) + st.flash * 0.4; });
        const k = st.text + st.score + st.sub; if (k !== key) { key = k; paint(); }
      },
      dispose: () => { bulbs.dispose(); scrap(kit); },
    };
  });
  const host = g.who('host'), mum = g.who('mum'), dad = g.who('dad');
  const pair = cam([-1.9, 1.6, 1.0], [-3.65, 1.4, -2.6], 40, { dof: 0.4, push: 0.05 });
  const C = {
    wide: cam([0, 2.6, 4.3], [0, 2.0, -3], 62, { dof: 0 }), pair,
    host: () => angle(g, host, 0.25, 2.0, 0, 38), close: () => angle(g, host, 0.1, 1.1, 0, 34, { push: 0.15 }),
    mum: () => angle(g, mum, 0.3, 1.7, 0.05, 34), dad: () => angle(g, dad, -0.3, 1.7, 0.05, 34), me: () => angle(g, g.me, 0.3, 2.0, 0.2, 38),
  };
  st.C = C;
  st.cams = { host: cycle(C.host, C.close, C.wide), mum: C.mum, dad: C.dad, ask: pair, '*': C.wide };
  st.pick = (i, c) => {
    const good = c.v > 0; st.flash = 1; st.col = good ? [1, 0.8, 0.2] : [1, 0.1, 0.1];
    if (good) { st.score += 10; g.sfx('ding'); g.sfx('applause', 0.7); g.burst('confetti', [-3.6, 2.2, -2.4], 30, 1.0); g.who('hostess')?.act('yes'); } else { g.sfx('buzzerwrong'); g.sfx('groan', 0.6); g.shake(0.25); }
    st.text = good ? 'CORRECT!' : 'WRONG!';
  };
  st.round = (id, i) => { const r = round(g, id, [0.3, -0.15, -0.15]); for (const o of r.opts) if (!o.reply) o.reply = `wrong.${(i + (o.say.endsWith('c') ? 1 : 0)) % 2}`; return r; };
  for (let i = 0; i < Math.round(10 * (g.crowdK ?? 1)); i++) g.add('aud' + i, ['man', 'woman', 'oldman', 'woman2', 'man3', 'oldwoman'][i % 6], 'a' + i, { anim: 'sit', extra: true, fixed: true });
  return st;
}
const STUDIO = { set: 'studio', place: 'Live on air', look: 'night', inside: 'club', ins: { bake: [1, 0.85, 1.1], bakeI: 1.3, lampI: 1.2, lamp: [1, 0.75, 0.95], amb: 0.2, exp: 1.15 }, amb: 'crowd', music: 'gameshow', lookMod: { sat: 1.25 }, grade: { vhs: 0.35 },
  me: ['renton_bed', 'booth', 'sit', { fixed: true }],
  cast: { host: ['host', 'host', 'proud', { hold: 's_mic', fixed: true }], mum: ['mum', 'mum', 'idle', { fixed: true }], dad: ['dad', 'dad', 'idle', { fixed: true }], hostess: ['hostess', 'hostess', 'idle', { fixed: true }] } };

const quiz = scene({
  id: 'quiz', title: 'Know Your Family', ...STUDIO,
  *run(g) {
    const st = studio(g), C = st.C; g.sfx('applause'); g.sfx('fanfare', 0.6);
    yield cover(g, 'quizOpen', { 0: move([0, 4.5, 4.3], [0, 2.2, 3.6], [0, 2.2, -3], 5, 62, { dof: 0 }), 1: C.host() }, { 1: () => g.who('host').act('wave', 1.2) });
    g.sfx('applause', 0.8); g.who('mum').act('wave', 1.2);
    yield cover(g, 'quizMum', { '*': C.pair });
    st.text = 'THE RENTONS';
    yield parley(g, { goal: 'Answer for your parents', meter: 'Points', start: 0.4, need: 0.3, soft: true, limit: 12, q: 'Buzz in', rounds: [st.round('q1', 0), st.round('q2', 1)], cover: st.cams, onPick: st.pick });
    g.flags.quiz = st.score;
    g.cam(C.me()); g.grade({ warp: 0.6 }, 3); g.sfx('static'); yield 1.2; yield out(g, 0.2);
  },
});

// ------------------------------------------------------------ chains, a cot, an old friend
const ghosts = scene({
  id: 'ghosts', title: 'More visitors', set: 'longroom', place: 'Your old room', ...FEVER, amb: 'drone', music: 'dread', grade: { fever: 0.25, warp: 0.12 }, card: false,
  me: ['renton_bed', 'bed', 'lie', { dy: 0.48, fixed: true }],
  cast: { spud: ['spud_con', 'start', 'sit', { fixed: true, free: true }], tommy: ['tommy_ill', 'start', 'idle', { hidden: true, fixed: true }] },
  *run(g) {
    const me = g.me, spud = g.who('spud'), tom = g.who('tommy'), st = { z: -6, pull: 0, speed: 0.6 }; farWall(g, st);
    me.place({ x: 0, y: 0, z: 3.35, ry: N }, 'recline'); me.dy = 0.42; g.prop('s_duvet', [0, 2.65, N], { dy: 0.5 });
    const onMe = cam([0.45, 1.4, 2.2], [0, 1.22, 3.63], 38, { dof: 0.7, push: 0.08 });
    // Spud perched on top of a door that stands on its own
    const door = g.prop('s_door', [-0.41, 0, -0.5, 0]);
    spud.place({ x: 0, y: 1.56, z: -0.5, ry: 0.15 }, 'sit');
    g.sfx('chain');
    const onS = cam([0.7, 2.5, 1.4], [0, 2.65, -0.5], 42, { dof: 0.6, push: 0.08 });
    g.beat = 'spud';
    yield cover(g, 'spud', { 0: cam([0.8, 1.0, 2.6], [0, 1.9, -0.5], 55), 1: onS });
    g.cam(onMe); yield ask(g, '', ['spudA', 'spudB'], { cam: false, onPick: () => { g.cam(onS); g.sfx('chain', 0.6); } });
    yield out(g, 0.8);
    spud.hide(); door.remove();

    // the empty cot. Nothing is in it and nothing moves but the mobile.
    g.music('grief'); g.amb('quiet'); g.grade({ fever: 0, warp: 0, drain: 0.7 }, 0); st.speed = 0; st.z = -1.6; st.bare = true;
    const mh = mood(g, { k: 0.4, lamp: [0.6, 0.7, 1.0] });
    const a = 0.5, cx = -0.7, cz = -0.6;
    const cot = g.prop('s_cot', [cx, cz, a]), mob = g.prop('s_mobile', [cx - Math.sin(a) * 0.1, 1.85, cz - Math.cos(a) * 0.1, 0]);
    const spin = g.every(dt => { mob.ry += dt * 0.5; });
    const cl = g.light([cx + 0.4, 2.6, cz + 0.6], '#b8c8ff', 1.0, 5);
    g.cam(move([0.5, 1.5, 2.6], [0.3, 1.5, 1.8], [cx, 1.0, cz], 8, 45, { dof: 0.5 }));
    g.beat = 'cot'; yield g.fade(0, 1.5);
    let n = 0, k = 0; const lull = g.every(dt => { n -= dt; if (n <= 0) { n = 1.3; g.sfx('ding', 0.12, [1.5, 1.68, 2, 1.68, 1.5, 1.26][k++ % 6]); } });
    yield cover(g, 'cot', { 1: cam([mob.x + 0.5, 1.7, mob.z + 0.9], [mob.x, 1.5, mob.z], 40, { dof: 0.8 }) });
    yield cover(g, 'cot2', { '*': onMe });
    yield 1.5; yield out(g, 1.2);
    lull.remove(); spin.remove(); cot.remove(); mob.remove(); cl.remove(); mh.remove();
    g.ungrade(0); g.music('dread'); g.amb('drone'); st.z = -8; st.speed = 0.8; st.bare = false;

    // Tommy slides down the wall
    tom.place([-1.3, 0.6, E - 0.3], 'sad').show(); tom.look(me);
    const onT = cam([0.9, 1.4, 1.8], [-1.3, 1.3, 0.6], 45, { dof: 0.5 });
    g.cam(onT); yield g.fade(0, 0.6); g.beat = 'tommy';
    yield cover(g, 'tommy', { 0: onT, 1: cam([0.1, 1.55, 1.2], [-1.3, 1.55, 0.6], 36, { dof: 0.7 }) });
    tom.pose('sitGround'); tom.b.x = -1.25; g.sfx('creak', 0.4, 0.6);
    const low = cam([0.2, 0.95, 1.3], [-1.25, 0.8, 0.6], 40, { dof: 0.7, push: 0.08 });
    yield cover(g, 'tommy2', { '*': low });
    g.cam(onMe); yield ask(g, '', ['tommyA', 'tommyB'], { cam: false, onPick: () => g.cam(low) });
    g.sfx('static'); g.flash(0.6); yield out(g, 0.2);
  },
});

const jackpot = scene({
  id: 'jackpot', title: 'The jackpot question', ...STUDIO, card: false,
  *run(g) {
    const st = studio(g), C = st.C, host = g.who('host'), mum = g.who('mum'); st.score = g.flags.quiz ?? 10; st.text = 'THE RENTONS';
    g.sfx('applause', 0.6);
    yield parley(g, { goal: 'The quick-fire round', meter: 'Points', start: 0.4, need: 0.3, soft: true, limit: 9, q: 'Buzz in', rounds: [st.round('q3', 0), st.round('q4', 1)], cover: st.cams, onPick: st.pick });
    g.music(null); g.amb('quiet'); st.text = 'JACKPOT'; st.sub = '?';
    g.tween(2, u => { st.dim = u; }); mood(g, st.md = { k: 1 }); g.every(() => { st.md.k = 1 - st.dim * 0.6; });
    host.place([-1.9, -1.5, -2.0], 'idle');
    g.light([-3.0, 3, -1.2], '#fff0e0', 1.2, 6);
    g.beat = 'verdict';
    yield cover(g, 'verdict', { '*': C.close() });
    g.cam(C.me()); for (let i = 0; i < 4; i++) { g.sfx('tick'); yield 0.7; }
    yield cover(g, 'verdictWait', { '*': angle(g, host, 0.5, 1.5, 0, 36) });
    g.cam(C.mum()); yield 1.2;
    yield press(g, 'Answer', { goal: 'Guilty, or not guilty?' });
    yield cover(g, 'son', { '*': angle(g, mum, 0.2, 1.2, 0, 32, { push: 0.12 }) });
    yield 1.0; st.sub = 'OUR SON'; st.text = 'CORRECT';
    yield cover(g, 'sonR', { '*': C.close() });
    g.music('wistful'); yield out(g, 1.5);
  },
});

// ------------------------------------------------------------ morning
const morning = scene({
  id: 'morning', title: 'Morning', ...ROOM, look: 'dawn', inside: 'warm', amb: 'room', music: 'wistful', card: false,
  me: ['renton_bed', 'bed', 'lie', { dy: 0.48, fixed: true, eyes: true }],
  cast: { mum: ['mum', [0.2, -1.3, W - 0.3], 'idle'], dad: ['dad', [0.55, -0.3, -2.2], 'idle'] },
  *run(g) {
    const R = bedroom(g, { open: 1 }), me = g.me; black(g);
    g.cam(R.onMe()); yield 0.8;
    yield g.say('morning.0', { cam: false });
    g.fade(0, 2); me.eyes = false;
    yield cover(g, 'morning.1', R.cams());
    yield g.cut(() => { R.sitUp(); g.cam(R.wide); }, 0.4);
    yield cover(g, 'morning2', { '*': move([0.9, 2.0, 2.2], [0.7, 1.7, 1.7], [-0.5, 1.0, -1.3], 6, 60) });
    yield cover(g, 'todo', R.cams());
    yield R.choose(['todoA', 'todoB']);
    g.cam(R.onMe()); yield 1.5; yield out(g, 1.2);
  },
});

export default chapter({ id: 'withdrawal', lines, games: { stretch: Stretch }, scenes: [room, long, guests, quiz, ghosts, jackpot, morning] });
