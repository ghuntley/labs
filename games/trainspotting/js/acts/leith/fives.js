// Five-a-side: each of the gang introduced in a freeze frame.
import { chapter, scene } from '../../core/script.js';
import { Football } from '../../play/football.js';
import { Play, ring, freeAll } from '../../play/base.js';
import lines from './lines/fives.js';
import { N, PI, ask, chatter, over, cuts, camAt, camOn, end, cast, clamp, lerp, damp } from './kit.js';

const LOOK = { set: 'pitch', look: 'floodlit', lookMod: { sunI: 1.5, env: 0.5, exp: 1.2, fog: 0.016, fogCol: [0.012, 0.014, 0.014], sat: 1.0, con: 1.15, tint: [1.0, 1.02, 0.94] }, amb: 'night' };
const team = (at = {}) => ({
  sickboy: ['sickboy_kit', at.sickboy || [-3, 6, PI], 'arms'], begbie: ['begbie_kit', at.begbie || [3, 7, PI], 'angry'],
  tommy: ['tommy_kit', at.tommy || [1, 5, PI], 'idle'], spud: ['spud_kit', at.spud || [0, 14, PI], 'nervous'],
  cap: ['rival', at.cap || [0, -6, 0], 'proud', { voice: 'man' }], six: ['rival2', at.six || [-4, -5, 0], 'idle', { voice: 'man2' }],
  nine: ['rival', at.nine || [4, -5, 0], 'idle', { voice: 'man3' }], r4: ['rival2', at.r4 || [-2, -9, 0], 'idle', { extra: true }], r5: ['rival', at.r5 || [0, -15, 0], 'idle', { extra: true }],
  lizzy: ['lizzy', 'fan0', 'arms'], gail: ['gail', 'fan1', 'idle'], allison: ['allison', 'fan2', 'arms'],
});
const RIVALS = ['r5', 'cap', 'six', 'nine', 'r4'];

// The match, announcing each friend's moment and blowing the whistle soon after the last.
class Match extends Football {
  static id = 'football';
  start() { super.start(); if (this.o.score) this.m.score = this.o.score.slice(); this.hud(); }
  call(fn, ...a) {
    const G = this; if (typeof fn !== 'function' || !this.moments.some(m => m.fn === fn)) return super.call(fn, ...a);
    return super.call(function* () {
      G.cine = true; G.g.timer(null); G.g.show(null); G.g.goal('');
      for (const p of G.who) { p.b.stop(); p.once = null; }
      yield fn(...a, G);
      for (const p of G.who) p.show(); G.cine = false; G.g.goal(G.o.goal);
    });
  }
  draw(kit) { const d = super.draw(kit); return { ...d, update: dt => { d.update(dt); kit.root.visible = !this.cine; } }; }
  begin(c) { if (c.intro) this.g.over(c.intro, { now: true }); super.begin(c); }
  story(dt) {
    super.story(dt);
    if (!this.cur && !this.busy && this.outro < 0 && this.moments.every(m => m.done) && this.m.phase === 'play') { this.tail = (this.tail ?? this.o.tail ?? 6) - dt; if (this.tail <= 0) this.over_(); }
  }
}

// Spud in goal: shuffle across and fling yourself at the ball.
class Keeper extends Play {
  static id = 'keeper';
  start() {
    const g = this.g, me = this.mine(); this.controls = { move: 'x', moveLabel: 'Shuffle', act: 'Dive' }; this.help = 'Get across and dive as the ball comes.';
    me.place([0, 14.8, PI], 'guard'); this.k = this.cast(this.o.kicker || 'nine', [0, 6, 0]);
    this.ball = this.prop('g_ball', [0, 6.6], { s: 1.3 }); this.n = 0; this.saved = 0; this.reset();
    this.view(() => ({ pos: [me.x * 0.3 + 0.8, 2.9, 2.8], at: [0, 0.8, 14.5], fov: 40 }), { yaw: 0 });
  }
  reset() { this.st = 'wait'; this.w = 1.1; this.tx = (this.n % 2 ? 1 : -1) * this.r(0.7, 1.7); this.ty = this.r(0.3, 1.3); Object.assign(this.ball, { x: 0, y: 0.05, z: 6.6 }); this.k.place([0.6, 5, 0]); this.me.pose('guard'); this.g.count(this.saved, N.saveShots, 'saved'); }
  tick(dt, inp) {
    const g = this.g, me = this.me, b = this.ball;
    if (this.st !== 'after') { me.b.x = clamp(me.b.x - (inp.x || 0) * N.saveMps * dt, -2.2, 2.2); me.b.speed = Math.abs(inp.x || 0) * 3; }
    if (this.st === 'wait') {
      this.w -= dt; this.k.b.toward(g.w, { x: 0.1, z: 6.1 }, 1.6, dt, { ghost: true });
      if (this.w <= 0) { this.st = 'fly'; this.f = 0; this.k.b.stop(); this.k.act('kick', 0.5); g.sfx('kick'); this.dove = false; }
    } else if (this.st === 'fly') {
      this.f = Math.min(1, this.f + dt / this.easier(N.saveFlightSec)); b.x = lerp(0, this.tx, this.f); b.z = lerp(6.6, 14.6, this.f); b.y = 0.05 + this.ty * this.f + Math.sin(this.f * PI) * 0.4; b.rx += dt * 15;
      this.prompt = this.f > 0.4 && !this.dove ? 'Dive' : '';
      if (!this.dove && this.pressed()) { this.dove = true; this.doveAt = this.f; me.act('save', 0.7); g.sfx('whoosh'); }
      if (this.dove) me.b.x = damp(me.b.x, this.tx, Math.abs(this.tx - me.x) < 1.6 ? 9 : 2, dt);
      if (this.f >= 1) {
        this.prompt = ''; me.b.stop(); this.st = 'after'; this.w = 1.3; this.n++;
        const ok = Math.abs(me.x - this.tx) < this.easier(N.saveReachM) && (this.dove ? this.doveAt > 0.15 : Math.abs(me.x - this.tx) < 0.45);
        if (ok) { this.saved++; g.sfx('grab'); g.sfx('cheer', 0.7); g.hitstop(80); g.shake(0.3); g.toast('Saved!', 'good'); this.toss(b, this.r(-3, 3), 4, -6, { floor: 0.05, rest: 0 }); }
        else { g.sfx('net'); g.sfx('groan', 0.7); g.toast('In the net', 'bad'); b.z = 16.8; b.y = 0.05; }
        g.count(this.saved, N.saveShots, 'saved');
      }
    } else if ((this.w -= dt) <= 0) {
      this.flyers = [];
      if (this.n >= N.saveShots) return this.finish(0.4 + 0.6 * this.saved / N.saveShots, { saved: this.saved }, 0.1);
      this.reset();
    }
  }
  auto() { const d = this.tx - this.me.x; return { x: this.st === 'after' ? 0 : clamp(-d * 3, -1, 1), act: this.st === 'fly' && this.f > 0.6 }; }
  draw(kit) { const m = ring(kit, 0.5, [2, 0.6, 0.2]); return { update: () => { m.visible = this.st !== 'after'; m.position.set(this.tx, 0.05, 14.6); }, dispose: () => freeAll(kit) }; }
}

const match = (g, o) => g.play('match', { mates: ['sickboy', 'begbie', 'tommy'], keeper: 'spud', rivals: RIVALS, names: ['The lads', 'The suits'], sec: 90, skill: 0.85,
  onGoal: us => { g.bark(us ? 'scored' : 'conceded'); if (us) for (const f of cast(g, 'lizzy', 'gail')) { f.pose('cheer'); g.after(2.5, () => f.pose('arms')); } }, ...o });

// Bring someone over for a word after their moment.
function near(g, who, to, dx = 1.6, dz = 1) { const p = g.who(who), q = g.who(to); p.place([clamp(q.x + dx, -9, 9), clamp(q.z + dz, -15, 15), 0], 'idle'); p.face(q, true); return p; }
function* stamp(g, who, name, sub, ref, o = {}) {
  const c = camOn(g, who, { a: 0.45, d: 2.1, h: -0.2, ly: -0.2, fov: 40, ...o });
  // nobody stands between the lens and the star
  const hid = g.game.who.filter(p => p !== who && Math.hypot(p.x - c.pos[0], p.z - c.pos[2]) < 2.2);
  hid.forEach(p => p.hide()); g.cam(c);
  yield g.freeze(name, sub, { say: ref }); hid.forEach(p => p.show());
}
const floored = (p) => { p.place([clamp(p.x, -7, 7), clamp(p.z, -12, 12), 0], 'lie'); };

export default chapter({ id: 'fives', lines, games: { match: Match, keeper: Keeper }, scenes: [
  scene({ id: 'warmup', title: 'Five-a-side', place: 'Pilrig, Thursday night', ...LOOK, music: 'swagger',
    me: ['renton_kit', [11.5, 5.8, -PI / 2]], cast: team(), need: ['g_ball'],
    *run(g) {
      const [sick, beg, tom, spud, cap, six, nine, r4, r5] = cast(g, 'sickboy', 'begbie', 'tommy', 'spud', 'cap', 'six', 'nine', 'r4', 'r5');
      // the opposition line up for a photograph
      [[six, -1, -14.6], [cap, 0, -14.8], [nine, 1, -14.6]].forEach(([p, x, z]) => p.place([x, z, 0], 'proud'));
      r4.place([-0.6, -13.8, 0], 'crouch'); r5.place([0.6, -13.8, 0], 'crouch');
      const ball = g.prop('g_ball', [0, -12.6], { s: 1.2 });
      [[beg, -1.5, -6, PI], [sick, -0.4, -6.4, PI], [tom, 1.2, -5.5, PI], [spud, 2.4, -6, PI]].forEach(([p, x, z, r]) => p.place([x, z, r]));
      g.me.place([0.4, -4.6, PI]);
      yield cuts(g, 'open', [camAt([14, 9, 18], [0, 0, 0], 50, { to: [8, 6, 12], dur: 7, dof: 0 }), camAt([0, 0.5, -10.5], [0, 1.0, -14.5], 50, { to: [0, 0.6, -11.2], dur: 6 }), camAt([0.5, 1.3, -10], [0.5, 1.3, -5.5], 50)]);
      yield cuts(g, 'photo', [camAt([0.3, 1.0, -10.8], [0, 1.1, -14.5], 45), camOn(g, beg, { a: 0.5, d: 1.8 }), camOn(g, sick, { a: -0.5, d: 1.8 }), camOn(g, beg, { a: 0.3, d: 1.3, fov: 34 })],
        { on: { 0: () => g.after(1.8, () => { g.sfx('shutter'); g.flash(0.8); }) } });
      yield g.cut(() => {
        ball.remove();
        [[g.me, 0, 9.2], [tom, 0, 6.8], [beg, -1.2, 8], [sick, 1.2, 8], [spud, 0.9, 9.0]].forEach(([p, x, z]) => { p.place([x, z, Math.atan2(-x, 8 - z)], 'idle'); });
        [cap, six, nine, r4, r5].forEach((p, i) => p.place([-6 + i * 3, -8 - (i % 2) * 3, 0], i % 2 ? 'idle' : 'arms'));
      });
      yield g.say('huddle', { on: { 5: () => spud.pose('proud') } });
      // spread out to warm up
      sick.walk([-5, 4], { anim: 'arms', face: [0, 0] }); beg.walk([5, 3], { anim: 'angry', face: [0, -10] }); tom.walk([-1, 2], { anim: 'idle', face: [0, 8] }); spud.walk([0, 14], { anim: 'nervous', face: [0, 0] });
      cap.walk([2, -3], { anim: 'arms', face: [0, 5] });
      const chat = (id, label, ref) => ({ at: g.who(id), label, say: ref, r: ['lizzy', 'gail', 'allison'].includes(id) ? 3.4 : 2.4 });
      g.prop('g_ball', 'spot', { s: 1.3, id: 'ball' });
      yield g.tasks('Catch up with a couple of people', [
        chat('sickboy', 'Talk to Sick Boy', 'chatSick'), chat('tommy', 'Talk to Tommy', 'chatTommy'), chat('spud', 'Talk to Spud', 'chatSpud'), chat('begbie', 'Talk to Begbie', 'chatBegbie'),
        chat('lizzy', 'Talk to Lizzy', 'chatLizzy'), chat('gail', 'Talk to Gail', 'chatGail'), chat('allison', 'Talk to Allison', 'chatAllison'), chat('cap', 'Talk to their captain', 'chatCaptain'),
      ], { need: 2, unit: 'chats' });
      yield g.use('spot', 'Kick off', { sfx: 'whistle', h: 0.8, goal: 'Kick off from the centre spot' });
      g.props.ball.remove();
      yield g.say('kickoff');
    } }),

  scene({ id: 'first', title: 'First half', place: 'Pilrig', ...LOOK, music: 'swagger', me: ['renton_kit', 'start'], cast: team(), need: ['g_ball'],
    *run(g) {
      const [sick, beg, tom, cap, six] = cast(g, 'sickboy', 'begbie', 'tommy', 'cap', 'six');
      const ch = chatter(g, ['barks', 'fans'], 7, 12);
      g.over('litany.0');
      const r = yield match(g, { goal: 'Show the suits how it\'s done', moments: [
        { who: 'sickboy', kind: 'foul', foe: 1, at: 9, intro: ['sickIntro', 'sickPlay'], label: 'Trip him, discreetly', fn: function* () {
          floored(six); sick.place([six.x - 1.3, six.z + 0.6, 0], 'idle'); sick.face(six, true);
          yield over(g, 'sickFoul.0', camAt([six.x + 1.2, 1.8, six.z + 1.0], [six.x, 0.2, six.z - 0.4], 45));
          sick.act('shrug', 1.2); yield 0.35;
          yield stamp(g, sick, 'SICK BOY', 'Never touched him.', 'sickFreeze');
          g.autoCam(); yield g.say('sickFoul.1');
          yield ask(g, 'Deny it', 'sickDeny');
          six.pose('idle'); six.act('getup', 1); six.face(sick, true); yield g.say('sickAfter');
        } },
        { who: 'begbie', kind: 'foul', foe: 0, at: 24, intro: ['begIntro', 'begPlay'], label: 'Go through him', fn: function* () {
          floored(cap); beg.place([cap.x + 1.2, cap.z + 0.4, 0], 'angry'); beg.face(cap, true);
          yield over(g, 'begFoul.0', camAt([cap.x - 1.2, 1.9, cap.z + 1.0], [cap.x, 0.2, cap.z - 0.4], 45));
          yield stamp(g, beg, 'BEGBIE', 'Plays the man.', 'begFreeze', { h: -0.6, d: 1.9, fov: 48 });
          yield over(g, 'begFoul.1', camOn(g, beg, { a: 0.2, d: 1.4, h: -0.7, fov: 45 }));
          near(g, tom, beg, -2.6, 1.2); beg.face(tom, true); yield g.say('begAfter');
        } },
      ] });
      ch.cancel(); g.flags.score = [r.us || 0, r.them || 0];
    } }),

  scene({ id: 'second', title: 'Second half', place: 'Pilrig', ...LOOK, music: 'swagger', me: ['spud_kit', [0, 15.2, PI]], cast: { ...team(), renton: ['renton_kit', [6, 4, PI], 'arms'] }, need: ['g_ball'],
    *run(g) {
      const [spud, sick, beg, tom, nine, renton, lizzy, gail] = cast(g, 'me', 'sickboy', 'begbie', 'tommy', 'nine', 'renton', 'lizzy', 'gail');
      [[sick, -7, 2], [beg, 7, -2], [tom, -6, -4], [g.who('cap'), 6, -6], [g.who('six'), -7, -8], [g.who('r4'), 8, 8]].forEach(([p, x, z]) => { p.place([x, z, 0]); p.face([0, 12], true); });
      nine.place([0.6, 5, 0]);
      yield cuts(g, ['spudIntro', 'spudPlay'], [camAt([1.5, 1.2, 10], [0, 1.2, 15.2], 45, { to: [1, 1.3, 11.5], dur: 4 }), camOn(g, spud, { a: 0.3, d: 1.4, fov: 36 })]);
      const k = yield g.play('keeper', { goal: 'Keep them out, Spud', kicker: 'nine', weight: 0.6 });
      if (k.saved) { spud.pose('cheer'); gail.pose('cheer'); yield g.say('spudSave'); gail.pose('idle'); }
      spud.pose('idle'); g.control('renton');
      const ch = chatter(g, ['barks', 'fans'], 7, 12);
      yield match(g, { goal: 'Get something out of this', score: g.flags.score, moments: [
        { who: 'spud', kind: 'nutmeg', foe: 2, at: 6, label: 'Close your legs', fn: function* () {
          nine.face(spud, true); spud.place([0, 14.8, 0.4], 'look');
          yield over(g, 'spudFoul.0', camOn(g, nine, { a: 0.4, d: 2.4 }));
          yield stamp(g, spud, 'SPUD', 'In goal. Allegedly.', 'spudFreeze', { a: 2.6, d: 2.6, h: -0.6, ly: -0.5, fov: 45 });
          spud.face(nine, true); g.autoCam(); yield g.say('spudFoul.1');
          near(g, beg, spud, 1.5, -1.8); spud.face(beg, true); yield g.say('spudAfter');
        } },
        { who: 'tommy', kind: 'blast', at: 20, intro: ['tomIntro', 'tomPlay'], label: 'Leather it', fn: function* () {
          tom.pose('cheer'); yield 0.3;
          yield stamp(g, tom, 'TOMMY', 'The decent one.', 'tomFreeze', { d: 2.6, h: -0.4 });
          g.autoCam(); near(g, nine, tom, 2.5, -2); yield g.say('tomFoul');
          lizzy.pose('cheer'); yield over(g, 'tomAfter.0', camOn(g, lizzy, { a: 0.3, d: 2.4 })); lizzy.pose('arms');
          tom.pose('idle'); yield g.say('tomAfter.1');
        } },
      ] });
      ch.cancel();
    } }),

  scene({ id: 'wall', title: 'The wall', place: 'Pilrig', ...LOOK, music: null, amb: 'night', me: ['renton_kit', [0, 9, PI]], cast: team(), props: { ball: ['g_ball', [0, 2], { s: 1.2 }] },
    *run(g) {
      const [sick, beg, tom, spud, cap, six, nine] = cast(g, 'sickboy', 'begbie', 'tommy', 'spud', 'cap', 'six', 'nine'), ball = g.props.ball, me = g.me;
      [[sick, -0.7], [beg, 0.7], [tom, 1.4]].forEach(([p, x]) => { p.place([x, 9, PI], 'arms'); p.fixed = true; });
      me.fixed = true; me.pose('nervous'); spud.place([0.5, 15.3, PI], 'nervous');
      cap.place([0.4, 0.6, 0], 'proud'); six.place([-4, 4, 0.5]); nine.place([4.5, 5, -0.5]); g.who('r4').place([-6, 8, 1]); g.who('r5').place([0, -14, 0]);
      g.sfx('whistle');
      yield over(g, 'litany.1', camAt([0, 0.4, 3.2], [0.3, 1.3, 9], 40, { to: [0, 0.5, 4.5], dur: 6 }));
      yield cuts(g, 'wall', [camOn(g, cap, { a: 0.4, d: 2.4 }), camOn(g, sick, { a: -0.5, d: 1.5 }), camOn(g, me, { a: 0.2, d: 1.4 }), camOn(g, beg, { a: 0.5, d: 1.5 }), camAt([0.3, 1.5, 5], [0.3, 1.4, 9], 45)]);
      g.cam(camOn(g, me, { a: -0.2, d: 1.5 }));
      yield ask(g, 'Last words?', 'wall', 'ABC', { cam: false, limit: N.choiceSec });
      yield g.play('hold', { goal: 'Don\'t duck', verb: 'Brace', label: 'Hold your nerve', sec: N.braceSec, weight: 0.3, quiet: true, cam: camAt([0, 1.6, 8.6], [0.2, 0.8, 1.5], 40),
        onFill: (v, G) => { if (!G.hid) { G.hid = 1; me.hide(); } cap.b.z = 0.6 + v * 0.9; } });
      me.show();
      // the ball comes in, slowly
      cap.act('kick', 0.6); yield 0.2; g.sfx('kick');
      g.over('incoming', { now: true });
      g.cam({ mode: 'fn', fn: () => ({ pos: [ball.x + 0.5, ball.y + 0.25, ball.z - 1.1], at: [0, 1.6, 9], fov: 50 }) });
      yield g.tween(2.4, u => { ball.x = 0; ball.z = lerp(2, 8.6, u); ball.y = lerp(0.05, 1.5, u) + Math.sin(u * PI) * 0.3; ball.rx = u * 20; }, 'in');
      g.sfx('thud'); g.sfx('slap'); g.shake(0.9); g.hitstop(140); g.flash(0.6);
      g.cam(camOn(g, me, { a: 1.2, d: 1.8, fov: 40 }));
      yield g.freeze('RENTON', 'Didn\'t duck.', { sec: 1.6 });
      g.glide(ball, { x: 1.5, y: 0, z: 6 }, 0.8, { arc: 0.8, ease: 'out' });
      me.pose('fall'); g.sfx('fall'); yield 1.0;
      yield g.cut(() => {
        me.place([0, 10, 0], 'lie');
        spud.place([0.85, 9.5, -PI / 2], 'lean'); sick.place([-0.85, 9.4, PI / 2], 'lean'); beg.place([0.35, 8.55, 0], 'lean'); tom.place([-0.4, 10.4, 2.2], 'lean');
        for (const p of [spud, sick, beg, tom]) p.face([0, 9.3], true);
      }, 0.5);
      g.grade({ warp: 0.5, haze: 0.4 }, 0); g.grade({ warp: 0, haze: 0.1 }, 0.4);
      yield over(g, 'down', camAt([0, 0.45, 9.5], [0, 2.5, 9.45], 88, { dof: 0.2 }));
      g.music('drift');
      g.shot([0, 2.5, 9.6], [0, 0, 9.5], { fov: 45, to: [0, 7, 9.6], dur: 5 });
      yield g.say('why', { cam: false });
      yield end(g, 1.2);
    } }),
] });
