// Tightrope: the delicate art of failing a job interview, and Spud's masterpiece.
import { chapter, scene } from '../../core/script.js';
import { Play } from '../../play/base.js';
import lines from './lines/interview.js';
import { N, PI, ask, over, cuts, cover, camAt, camOn, end, cast, clamp, damp, quiet, roam, Parley, label, dispose } from './kit.js';
import { forms } from './forms.js';
import { mural, beach, onBone } from './fx.js';

const OFFICE = { set: 'office', look: 'overcast', inside: 'clinical', amb: 'office', ins: { bake: [0.92, 1.0, 0.9], lamp: [0.95, 1.0, 0.88], bakeI: 1.15 }, lookMod: { sat: 0.95, con: 1.1 }, grade: { grain: 0.15 } };
const PANEL = { panel1: ['panel1', 'p1', 'sitTable'], panel2: ['panel2', 'p2', 'sitTable'], panel3: ['panel3', 'p3', 'sitTable'] };
const WORDS = ['SYNERGY!', 'INITIATIVE', 'LEISURE!', 'HOPEFUL', 'SQUASH!', 'TENNIS!', 'CONSULTANT', 'GOLD!', 'MONDAY!', 'VIBRATING', 'LOYALTY', 'NICE TIE'];

// Renton's interview: each question shifts the panel's opinion before he answers.
class Rope extends Parley {
  static id = 'talk';
  advance() {
    const r = this.o.rounds[this.i + 1];
    if (r?.drift) this.v = clamp(this.v + r.drift, -0.9, 0.9);
    super.advance(); if (!this.over) this.show();
  }
  show() {
    const r = this.o.rounds[this.i];
    this.g.show({ k: 'balance', v: this.v, zone: this.easier(this.o.zone || 0.5), label: r?.mood || this.o.meter, left: this.o.left, right: this.o.right });
  }
}

// Keep Spud's patter in the air: hold to talk, ease off before he boils over.
class Patter extends Play {
  static id = 'patter';
  static seated = true;
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: false, act: 'Hold to talk' }; this.help = 'Hold to keep talking. Ease off before he boils over.';
    this.v = 0.3; this.fill = 0; this.out = 0; this.sec = o.sec || N.patterSec; this.zone = this.easier(N.patterZone) * (o.tight || 1);
    this.cutT = 0; this.ci = o.cut || 0; this.wordT = 0; this.words = []; this.kick = 0; this.barkT = 0.4; this.bi = o.bark || 0; this.live = false; this.hot = 0; this.cold = 0; this.said = false;
    me.form = 'gabble';
    this.own({ remove: () => { me.form = null; me.formK = 0; } });
    this.view(() => { const c = o.cams[this.ci % o.cams.length], k = this.kick; return { pos: c.pos, at: c.at, fov: c.fov - k * 3 + (this.v - 0.5) * 6, roll: (c.roll || 0) + Math.sin(this.t * 11) * 0.012 * this.v }; });
    this.band(); this.hud();
  }
  band() { const c = 0.58 + Math.sin(this.t * 0.9 + (this.o.cut || 0)) * (this.o.drift ?? N.patterDrift); this.lo = clamp(c - this.zone / 2, 0.08, 0.95 - this.zone); this.hi = this.lo + this.zone; }
  hud() {
    const g = this.g, st = this.v < this.lo ? 'Losing the thread' : this.v > this.hi ? 'Boiling over!' : 'Flying';
    g.show({ k: 'power', v: this.v, lo: this.lo, hi: this.hi, label: st }); g.meter('p', 'Patter', this.fill);
  }
  tick(dt, inp) {
    const g = this.g, me = this.me;
    if (this.pressed()) { this.v += N.patterTap; this.kick = 1; this.live = true; g.sfx('tick', 0.5, 1 + this.v * 0.6); this.word(); }
    if (inp.held) { this.live = true; this.v += N.patterRisePerSec * dt; } else if (this.live) this.v -= this.harder(N.patterDrainPerSec, 0.5) * dt;
    if (!this.live && this.t > 2.5) this.live = true;
    this.v = clamp(this.v, 0, 1); this.band(); this.kick = damp(this.kick, 0, 8, dt);
    const ok = this.v >= this.lo && this.v <= this.hi;
    if (ok) { this.fill += dt / this.sec; if (!this.ok) g.sfx('good', 0.35, 1 + this.fill * 0.5); }
    else if (this.live && this.t > 1.5) this.out += dt;
    this.ok = ok;
    this.prompt = !this.live ? 'Start talking' : '';
    // Spud's body and the room follow the gauge
    me.form = this.v < this.lo * 0.6 ? 'despair' : 'gabble'; me.formK = this.v; me.rate = 0.6 + this.v;
    g.intensity = 0.4 + this.v * 0.6; g.grade({ warp: clamp((this.v - this.hi) * 2.5, 0, 0.6) }, 6);
    for (const p of this.o.panel || []) { const r = clamp((this.v - this.hi + 0.05) * 5, 0, 1); p.form = r > 0.05 ? 'recoil' : null; p.formK = r; }
    if (this.live && this.v > this.lo && (this.wordT -= dt) <= 0) { this.wordT = N.patterWordSec * (1.4 - this.v); this.word(); if (ok) g.sfx('tick', 0.25, 0.9 + this.fill * 0.8); }
    for (const w of this.words) w.t += dt; this.words = this.words.filter(w => w.t < 1.6);
    // what he says
    this.barkT -= dt; this.hot = this.v > this.hi ? this.hot + dt : 0; this.cold = this.live && this.v < this.lo ? this.cold + dt : 0;
    if (this.hot > 0.7 && !this.said) { this.said = true; g.over('patterMiss.1', { now: true }); g.shake(0.2); }
    else if (this.cold > 1.2 && !this.said) { this.said = true; g.over('patterMiss.0', { now: true }); }
    else if (ok && this.barkT <= 0 && !g.voice) { g.over(`patter.${this.bi++ % 5}`); this.barkT = N.patterBarkGapSec + 2.5; }
    if ((this.cutT += dt) > N.patterCutSec) { this.cutT = 0; this.ci++; g.camN++; }
    this.hud();
    if (this.fill >= 1) { g.sfx('perfect'); this.finish(clamp(1 - this.out / this.sec, 0.4, 1), {}, 0.4); }
    else if (this.out > this.easier(N.patterGraceSec)) this.lose(this.v > this.hi ? 'Spud boiled over' : 'Spud lost the thread');
  }
  word() { if (this.words.length < 4) { const n = this.n++; this.words.push({ i: (n + (this.o.cut || 0) * 3) % WORDS.length, t: 0, s: n % 2 ? 1 : -1, j: this.r(0, 0.06), u: [0.0, 0.3, -0.25, 0.15][(n >> 1) % 4] }); } }
  end_() { for (const p of this.o.panel || []) p.form = null; this.me.rate = 1; }
  auto() { const mid = (this.lo + this.hi) / 2; if (this.v < mid - 0.05) this.hold = true; else if (this.v > mid + 0.05) this.hold = false; return { held: !!this.hold, act: !!this.hold && !this.was ? (this.was = true) : (this.was = !!this.hold, false) }; }
  draw(kit) {
    const cols = ['#ffd23f', '#ff7a3d', '#7fe0ff', '#ff8ac0'];
    const cards = WORDS.map((w, i) => { const s = label(kit, w, { w: 0.6, h: 0.15, fg: cols[i % 4], font: 'italic 900', edge: 'rgba(20,10,10,0.85)', px: 384 }); s.mesh.visible = false; s.mesh.material.depthTest = false; return s.mesh; });
    // pinned toward the left and right edges of the frame, whatever the shot
    for (const c of cards) { c.frustumCulled = false; c.onBeforeRender = (r, s, cam) => {
      const w = c.userData.w; if (!w) return;
      const D = 1, hh = Math.tan(cam.fov * PI / 360) * D, hw = hh * cam.aspect, wide = Math.min(hw * 2 * N.patterWordWidth, hh), k = wide / 0.6;
      const u = w.t / 1.6, x = w.s * (hw - wide * 0.55 - hw * (0.04 + w.j) + wide * 0.06 * (u - 0.5));
      c.position.set(x, hh * (w.u + u * 0.15), -D).applyMatrix4(cam.matrixWorld); c.quaternion.copy(cam.quaternion); c.rotateZ(w.s * 0.1);
      c.scale.setScalar(k * Math.min(1, w.t * 6) * (0.85 + u * 0.15)); c.updateMatrixWorld(true);
    }; }
    return { update: () => {
      for (const c of cards) c.visible = false;
      for (const w of this.words) { const c = cards[w.i]; c.visible = true; c.userData.w = w; c.material.opacity = clamp((1 - w.t / 1.6) * 3, 0, 1); }
    }, dispose: () => dispose(kit) };
  }
}

// The interview room and its fixed angles.
function room(g) {
  forms(g);
  mural(g, { x: -2.975, y: 1.7, z: 0.5, ry: PI / 2, w: 6, h: 2.4 }, beach, { px: 1536 });
  const me = g.me, [p1, p2, p3] = cast(g, 'panel1', 'panel2', 'panel3');
  const one = p => [camAt([p.x * 0.8 + (p.x ? -p.x * 0.3 : 0.25), 1.25, -2.0], [p.x, 1.12, -3.9], 30), camAt([p.x * 0.9 + 0.15, 1.2, -2.4], [p.x, 1.16, -3.9], 26)];
  const panel = camAt([0, 1.15, -0.9], [0, 1.0, -3.9], 40, { dof: 0.2 });
  const behind = camAt([0.25, 1.75, 4.0], [0, 0.9, -3.5], 48, { dof: 0.1 });
  const front = camAt([0, 1.15, -0.6], [0, 0.95, 2.4], 42, { dof: 0.3 });
  const cv = { panel1: one(p1), panel2: one(p2), panel3: one(p3), [me.who]: [camAt([0.5, 1.25, 0.6], [0, 1.12, 2.3], 34), camAt([-0.4, 1.2, 1.0], [0, 1.15, 2.3], 32)], vo: front };
  return { me, p1, p2, p3, all: [p1, p2, p3], cv, panel, behind, front };
}

const R = (n, order, o = {}) => ({ ask: `r${n}`, ...o, opts: order.map(k => ({ say: `r${n}${k}`, reply: `r${n}${k}R`, v: k === 'keen' ? N.ropeKeen : k === 'lazy' ? -N.ropeKeen : o.mid || 0 })) });

export default chapter({ id: 'interview', lines, games: { rope: Rope, patter: Patter }, scenes: [
  scene({ id: 'cafe', title: 'Tightrope', place: 'A cafe on Leith Walk', set: 'cafe', look: 'overcast', inside: 'dim', amb: 'room', music: 'swagger',
    ins: { bake: [1.0, 0.95, 0.85], lampI: 0.9 }, lookMod: { con: 1.1, sat: 1.0 }, grade: { grain: 0.15 },
    me: ['renton', [0.9, 3.3, -2.5]], need: ['n_shake', 'n_shake2'], cast: { spud: ['spud_suit', 'booth2', 'sit', { mood: 'anxious' }], woman: ['woman2', 'serve', 'arms', { voice: 'woman' }],
      c1: ['oldman', 'b2b', 'sitTable', { extra: true }], c2: ['man2', 'stool0', 'sitTable', { extra: true, dy: 0.3 }] },
    *run(g) {
      const me = g.me, [spud, w] = cast(g, 'spud', 'woman'); forms(g); g.intensity = 0.3;
      const s1 = g.prop('n_shake', [-2.2, 1.78], { y: 0.76 }), s2 = g.prop('n_shake2', [-2.4, 1.42], { y: 0.76 });
      g.prop('n_folder', [-2.65, 1.6, 0.3], { y: 0.76 });
      const h1 = { off: true, along: 0.07 }, h2 = { off: true, along: 0.07 };
      onBone(g, 'me', 'handR', [{ prop: 'n_shake', off: [0.03, -0.13, 0.02] }], h1); onBone(g, 'spud', 'handR', [{ prop: 'n_shake2', off: [0.03, -0.13, 0.02] }], h2);
      yield over(g, 'open', camAt([0.6, 2.2, 3.2], [-1.8, 0.9, 0.2], 55, { to: [0.3, 1.8, 2.9], dur: 7, dof: 0.1 }));
      yield roam(g, 'Join Spud in the booth', [
        { at: 'aisle', label: 'Sit down with Spud', r: 1.2 },
        { at: 'juke', label: 'Look at the jukebox', opt: true, r: 0.9, sfx: 'coin', run: function* () { yield over(g, 'cafeJuke', camAt([0.9, 1.5, 1.9], [2.7, 1.1, 2.9], 50, { push: 0.1 })); } },
        { at: 'counter', label: 'Talk to the waitress', opt: true, r: 1.2, run: function* () {
          me.place([0.8, -1.45, PI / 2], 'idle'); w.pose('idle'); w.face(me, true);
          yield cover(g, 'waitress', { woman: [camAt([0.5, 1.65, -2.0], [2.55, 1.5, -1.4], 36), camAt([1.2, 1.6, -1.7], [2.55, 1.55, -1.4], 32)], renton: camAt([2.3, 1.65, -0.9], [0.8, 1.55, -1.45], 36) }, { on: { 2: () => g.sfx('till', 0.6) } });
          w.pose('arms');
        } },
      ], { quiet: true, cam: { dist: 2.0, yaw: -2.4 } });

      yield g.cut(() => { me.place('booth1', 'sit'); h1.off = h2.off = false; s1.hidden = s2.hidden = true; me.form = spud.form = 'cheers'; me.formK = spud.formK = 0; g.cam(camAt([-0.2, 1.25, 1.6], [-2.4, 1.05, 1.6], 42)); }, 0.25);
      const two = camAt([-0.3, 1.25, 1.6], [-2.4, 1.05, 1.6], 42, { dof: 0.3 });
      const cv = {
        renton: [camAt([-1.75, 1.25, 1.15], [-2.33, 1.2, 2.3], 38), camAt([-2.0, 1.0, 1.3], [-2.35, 1.2, 2.3], 44)],
        spud: [camAt([-1.75, 1.25, 2.05], [-2.33, 1.2, 0.9], 38), camAt([-1.95, 1.22, 1.85], [-2.33, 1.22, 0.9], 34)],
      };
      const lift = (a, b, s) => g.tween(s, u => { me.formK = spud.formK = a + (b - a) * u; });
      yield cover(g, 'toast', cv, { at: { 0: two, 1: camAt([-1.2, 1.15, 1.75], [-2.35, 1.15, 1.55], 40) }, keep: true, on: { 0: () => lift(0, 1, 0.8), 1: () => g.after(0.6, () => { g.sfx('clink'); g.burst('glint', { x: -2.33, y: 1.3, z: 1.6 }, 6, 0.5); }) } });
      yield lift(1, 0, 0.5);
      h1.off = h2.off = true; me.form = spud.form = null; s1.hidden = s2.hidden = false;
      yield cover(g, 'rules.0-7', cv, { at: { 0: two, 5: cv.spud[1], 7: camOn(g, spud, { a: 0.25, d: 0.95, fov: 34, push: 0.15 }) }, keep: true, on: { 5: () => { spud.form = 'despair'; }, 6: () => { spud.form = null; } } });
      spud.form = null;
      yield over(g, 'rules.8', cv.renton[1], { keep: true });

      // show him what a tightrope feels like
      yield g.play('balance', { goal: 'Show Spud how to walk the tightrope', seated: true, sec: 6, left: 'Too lazy', right: 'Too keen', label: 'Tightrope', meter: 'Lesson', soft: true, weight: 0.5, cam: camAt([-1.95, 1.4, 2.15], [-2.33, 1.0, 0.9], 58),
        hint: 'Steer left and right to stay in the middle.', why: 'Spud fell off the rope',
        onLean: v => { spud.form = 'wobble'; spud.formK = v; } });
      spud.form = null; spud.formK = 0;
      spud.form = 'hunch';
      yield cover(g, 'nerves', cv, { at: { 0: camAt([-1.6, 1.15, 2.0], [-2.33, 1.05, 1.1], 38), 1: camAt([-1.9, 1.1, 1.95], [-2.33, 1.08, 1.1], 32, { push: 0.12 }) }, keep: true });
      yield ask(g, 'Spud has the jitters.', 'nerve', 'AB', { cover: cv, hold: cv.spud[0], keep: true, on: { 1: { 0: () => { spud.form = null; } } } });
      spud.form = null;
      yield cover(g, 'nerves2', cv, { keep: true });
      // whatever passes between them stays out of shot
      g.music(null);
      g.cam(camAt([-1.7, 0.95, 1.62], [-2.4, 0.93, 1.45], 36, { dof: 0.8 }));
      yield 1.2; g.sfx('gulp', 0.7); yield 0.8;
      yield over(g, 'shake', camAt([-1.75, 0.97, 1.72], [-2.4, 0.94, 1.42], 34, { to: [-1.85, 0.97, 1.68], dur: 5, dof: 0.8 }), { keep: true });
      yield end(g, 0.5);
    } }),

  scene({ id: 'renton', title: 'A craftsman at work', place: 'Leisure Services', ...OFFICE, music: 'comic', me: ['renton_suit', 'start'], cast: PANEL,
    *run(g) {
      const { me, all, cv, panel, behind } = room(g); g.intensity = 0.25;
      g.sfx('door');
      me.walk([0.8, 3.2], { speed: 1.0 });
      yield over(g, 'rIntro', camAt([0, 1.5, -2.6], [0.6, 1.3, 5], 40, { to: [0, 1.4, -2.0], dur: 4, dof: 0.2 }));
      yield g.use([0.6, 2.3], 'Take the chair', { goal: 'Take the lonely chair', quiet: true, h: 1.2 });
      yield g.cut(() => { me.place('chair', 'sit'); g.cam(behind); }, 0.2);
      yield 1.0;
      const r = yield g.play('rope', { goal: 'Keen enough to pass, never keen enough to hire', mode: 'rope', meter: 'Tightrope', left: 'Too lazy', right: 'Too keen', zone: N.ropeZone, soft: true, limit: N.ropeChoiceSec, q: 'Your answer?',
        cover: cv, hold: camAt([0.3, 1.5, -0.4], [0, 0.8, 2.4], 40), why: 'You fell off the tightrope',
        onPick: (i, c) => { const k = c.v > 0.2 ? 'yes' : c.v < -0.2 ? 'no' : null; if (k) all[i % 3].act(k, 1); },
        rounds: [
          R(1, ['keen', 'lazy', 'mid'], { at: { 0: panel } }),
          R(2, ['mid', 'keen', 'lazy'], { drift: -0.4, mood: 'They suspect a skiver' }),
          R(3, ['lazy', 'mid', 'keen'], { drift: 0.4, mood: 'They are warming to you' }),
          R(4, ['keen', 'mid', 'lazy'], { drift: -0.15, mid: 0.1, mood: 'Steady now' }),
        ] });
      yield cover(g, r.won ? 'rWon' : 'rLost', cv, { at: { 1: camAt([0.3, 1.25, 0.8], [0, 1.2, 2.35], 32, { push: 0.15 }) }, keep: true });
      me.place([0.5, 2.6, 0.3], 'idle'); me.gait = 'swagger'; me.walk('door');
      g.cam(camAt([0, 1.3, -1.5], [0.5, 1.1, 4], 40)); yield 1.6;
      yield end(g, 0.4);
    } }),

  scene({ id: 'spud', title: "Spud's turn", place: 'Leisure Services', ...OFFICE, music: 'spree', me: ['spud_suit', 'start', 'idle', { mood: 'joy' }],
    cast: { ...PANEL, renton: ['renton_suit', [-2.3, 1.0, 0], 'idle', { hidden: true }] },
    *run(g) {
      const { me, p1, p2, all, cv, panel, behind, front } = room(g), ren = g.who('renton');
      const C = (pos, at, fov, roll = 0) => camAt(pos, at, fov, { roll });
      const spud = [C([0.6, 1.2, 0.7], [0, 1.1, 2.2], 38, 0.05), C([-0.5, 0.8, 1.1], [0, 1.2, 2.2], 46, -0.07), C([1.6, 1.25, 1.7], [0, 1.1, 2.2], 36, 0.04), C([0.1, 1.25, 1.25], [0, 1.15, 2.2], 34, -0.04)];
      const S = { ...cv, spud };
      const cams = [C([0.4, 1.2, 0.3], [0, 1.0, 2.2], 44), C([1.3, 1.1, 0.9], [0, 1.1, 2.2], 42, 0.08), C([-1.2, 1.5, 0.6], [0, 1.0, 2.2], 44, -0.08), C([1.0, 1.0, 0.2], [0, 1.15, 2.2], 40, -0.05), C([0, 0.6, 0.9], [0, 1.2, 2.2], 50, 0.06), C([2.2, 1.3, 2.0], [0, 1.1, 2.2], 36)];
      // Spud's hands go whenever his mouth does
      const hands = g.every(() => { if (g.game) return; const sp = g.speaking; if (me.anim === 'sit') { me.form = sp?.by === me ? 'gabble' : null; me.formK = 0.5; } });

      g.sfx('door'); me.gait = 'walkFast'; me.walk([0.7, 2.6], { speed: 2.2 });
      yield over(g, 'sIntro', camAt([-0.4, 1.2, -2.2], [0.6, 1.3, 4], 36, { to: [-0.3, 1.2, -1.6], dur: 5, dof: 0.2 }));
      yield g.cut(() => { me.place('chair', 'sit'); g.cam(front); }, 0.2);

      const ask_ = (n, i) => (function* () {
        yield cover(g, `s${n}`, S, { keep: true, at: i === 0 ? { 0: panel } : undefined });
        g.cam(C([0.3, 1.5, -0.2], [0, 0.8, 2.4], 40));
        const k = yield g.choose('Let fly!', ['a', 'b'].map(c => ({ text: g.lines(`s${n}${c}`)[0].text })), { cam: false, limit: 10, best: i % 2 });
        yield over(g, `s${n}${'ab'[k]}`, spud[i % 4], { keep: true });
      })();
      const fly = (i, o) => g.play('patter', { goal: "Keep Spud's patter flying", panel: all, cams, cut: i * 2, bark: i * 2, weight: 0.4, soft: true, ...o });
      const back = n => (function* () { yield quiet(g, 2.5); yield cover(g, `s${n}r`, S, { keep: true }); })();

      yield ask_(1, 0); yield fly(0, { drift: 0.04, sec: 7 }); yield back(1);
      yield ask_(2, 1); yield back(2);
      yield ask_(3, 2); yield fly(1, { drift: 0.12 }); yield back(3);
      yield ask_(4, 3); yield back(4);
      yield ask_(5, 4); yield fly(2, { drift: 0.18, tight: 0.85, sec: 9 }); yield back(5);

      hands.remove(); me.form = 'wide'; g.music(null); g.intensity = 0.5;
      yield over(g, 'sEnd.0', front, { keep: true });
      me.form = null;
      yield over(g, 'sEnd.1', panel, { keep: true });
      me.place([0.4, 1.9, PI], 'cheer');
      const go = g.after(2.2, () => { me.walk([1.0, -2.4], { speed: 3.5, face: p2 }); me.form = 'wide'; });
      yield over(g, 'sEnd.2', C([1.2, 1.5, -0.6], [0.4, 1.5, 1.9], 42), { keep: true });
      go.remove();
      me.place([1.3, -2.4, PI - 0.3], 'idle'); me.form = 'wide'; p2.form = 'recoil'; p2.formK = 1; p1.form = 'recoil'; p1.formK = 0.6;
      g.sfx('sting', 0.6);
      g.cam(C([2.7, 1.6, -4.4], [1.3, 1.3, -2.4], 55));
      yield 0.6;
      yield g.freeze('MR MURPHY', 'Will be hearing from them.', { sec: 2.2 });
      me.place([1.9, -2.6, -2.2]);
      yield over(g, 'sEnd.3', C([0.6, 1.35, -2.3], [1.0, 1.15, -3.9], 38), { keep: true });
      yield g.fade(1, 0.4);

      // afterwards, in the same room
      for (const p of all) { p.form = null; p.pose('sitTable'); }
      me.form = null; me.place([1.0, -0.5, 0], 'idle'); me.gait = 'swagger';
      ren.show(); ren.place([-2.4, 1.6, 0], 'idle'); ren.walk([-2.4, 2.6], { speed: 0.25, direct: true });
      g.music('swagger');
      const prof = { mode: 'fn', fn: () => ({ pos: [-0.9, 1.6, ren.z + 0.1], at: [-2.4, 1.58, ren.z - 0.1], fov: 40 }) };
      g.cam(prof); g.fade(0, 0.4);
      yield cuts(g, 'proud', [prof, () => { ren.hide(); me.walk([1.0, 5.5], { speed: 0.8 }); g.cam(camAt([-0.2, 1.9, -2.6], [0.6, 1.0, 4], 45, { dof: 0.1 })); }], { keep: true });
      yield g.cut(() => { me.place([0.9, 4.6, -PI / 2], 'idle'); ren.show(); ren.place([-0.4, 4.6, PI / 2], 'idle'); }, 0.25);
      const cv2 = { spud: camOn(g, me, { a: -0.6, d: 1.5, fov: 38 }), renton: camOn(g, ren, { a: 0.6, d: 1.5, fov: 38 }) };
      yield cover(g, 'afterSpud', cv2, { keep: true });
      me.walk('door', { speed: 1.4 }); ren.walk([0.6, 5.9], { speed: 1.2 });
      g.cam(camAt([0, 1.6, -2.4], [0.5, 1.1, 5], 36, { dof: 0.1 }));
      yield 1.8; g.sfx('door');
      yield end(g, 0.6);
    } }),
] });
