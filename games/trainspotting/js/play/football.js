// Five-a-side on screen. The rules are in fives-rules.js; a live match arrives through o.net.
import { Play, P, clamp, damp, dampAngle, lerp, dist2, ring, blob, freeAll } from './base.js';
import * as R from './fives-rules.js';
import { nameOf, GANG } from '../core/roster.js';

const ACT = { kick: ['kick', 0.45], tackle: ['tackle', 0.6], stumble: ['stumble', 0.7], save: ['save', 0.7], cheer: ['cheer', 2] };
const MOMENT = { foul: 'Take him out', miss: 'Blaze it over', blast: 'Leather it', nutmeg: 'Keep it out', score: 'Put it away', pass: 'Lay it off' };

// football: { mates, rivals, keeper, sec, need, skill, onGoal, onFoul, moments: [{ who, kind, at, fn, label }], names, lock }
export class Football extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: true, act: 'Shoot', alt: 'Pass', run: true };
    this.help = 'Hold Shoot for power. Without the ball the same button tackles.';
    this.net = o.net || null; this.id = 1;
    const c = g.has('spot') ? g.pos('spot') : { x: 0, y: 0, z: 0 }; this.ox = o.at ? g.pos(o.at).x : c.x; this.oz = o.at ? g.pos(o.at).z : c.z; this.oy = g.w.height(this.ox, this.oz);
    const keeper = o.keeper || (me.who === 'spud' ? 'renton' : 'spud');
    const mates = (o.mates || GANG.filter(m => m !== me.who && m !== keeper).map(m => g.who(m) ? m : m + '_kit')).filter(m => g.who(m) !== me && g.who(m) !== g.who(keeper) || !g.who(m)).slice(0, 3);
    const rivals = o.rivals || ['rival', 'rival2', 'rival', 'rival2', 'skinhead'];
    this.sec = o.sec || P.fivesSec;
    this.m = R.createMatch({ seed: Math.floor(this.rand() * 1e6) + 1, seconds: this.sec, endless: !!o.live, skill: [1, this.harder(o.skill ?? 1, 0.6)] });
    const home = [typeof keeper === 'string' && !g.who(keeper) && GANG.includes(keeper) ? keeper + '_kit' : keeper, ...mates];
    while (home.length < 4) home.push(['man', 'man2', 'man3', 'punter'][home.length]);
    home.push(me);
    this.who = this.m.players.map((p, i) => {
      const id = p.team ? rivals[p.i % rivals.length] : home[p.i];
      const a = id === me ? me : this.cast(id, this.W(p), { model: 'rival', fresh: !!p.team && !(typeof id === 'string' && g.cast[id]) });
      a.fixed = true; a.seen = 0; return a;
    });
    this.slot = R.join(this.m, this.id, 0); R.kickoff(this.m, 0);
    this.ball = this.prop(o.ball || 'g_ball', this.W(this.m.ball), { s: 1.35 });
    this.charge = -1; this.swT = 0; this.slide = 0; this.camX = 0; this.camZ = 0;
    this.moments = (o.moments || []).map((m, i, L) => ({ ...m, at: m.at ?? (i + 0.6) / (L.length + 0.4) * this.sec * 0.85 }));
    this.need = o.need ?? (o.moments ? 0 : 1);
    this.names = o.names || ['Us', 'Them'];
    this.view(dt => this.camera(dt), { yaw: Math.PI });
    this.sync(0, true); g.sfx('whistle');
    this.hud();
  }
  W(p) { return { x: p.x + this.ox, y: this.oy, z: p.z + this.oz, ry: p.ry || 0 }; }
  get P() { return R.slotOf(this.m, this.id); }
  get team() { return this.P?.team ?? 0; }
  camera(dt) {
    const b = this.m.ball, p = this.P || b, dir = R.dirOf(this.team);
    const tx = clamp(lerp(p.x, b.x, 0.4) * 0.75, -6, 6), tz = clamp(lerp(p.z, b.z, 0.4) + dir * 3, -12, 12);
    if (!this.camSet) { this.camX = tx; this.camZ = tz; this.camSet = true; }
    this.camX = damp(this.camX, tx, 3, dt); this.camZ = damp(this.camZ, tz, 3, dt);
    const x = this.camX + this.ox, z = this.camZ + this.oz;
    return { pos: [x, this.oy + P.fivesCamUpM, z - dir * P.fivesCamBackM], at: [x, this.oy, z + dir * 1.5], fov: 50 };
  }
  setTeamCam() { this.g.camState.yaw = this.team ? 0 : Math.PI; this.g.camYaw = this.g.camState.yaw; this.camSet = false; }

  // Swap between the local match and the hub's.
  link() {
    const n = this.net; if (!n) return;
    const live = n.live && n.match && R.slotOf(n.match, n.seat);
    if (live && !this.online) { this.online = true; this.m = n.match; this.id = n.seat; this.adopt(); }
    else if (!live && this.online) {
      this.online = false; const old = this.m; this.m = R.createMatch({ seed: 99, seconds: this.sec, endless: true }); this.id = 1;
      this.m.score = old.score.slice(); this.m.left = Math.max(20, old.left); R.join(this.m, 1, 0); this.adopt();
    } else if (live) this.m = n.match;
  }
  adopt() { const p = this.P; this.slot = p.slot; this.warp = p.warp; this.take(this.who[p.slot]); this.setTeamCam(); this.round = this.m.round; this.sync(0, true); }

  send(c) {
    const b = this.me.b, cmd = { x: b.x - this.ox, z: b.z - this.oz, ry: b.ry, speed: b.speed, warp: this.warp, ...c };
    if (this.online) this.net.cmd(cmd); else R.input(this.m, this.id, cmd);
  }

  tick(dt, inp) {
    const g = this.g; this.link();
    const m = this.m; let p = this.P; if (!p) return;
    if (p.slot !== this.slot) { this.slot = p.slot; this.take(this.who[p.slot]); }
    const b = this.me.b, has = m.ball.owner === p.slot;
    if (this.warp !== p.warp) { this.warp = p.warp; b.place(this.W(p)); this.slide = 0; this.charge = -1; }
    this.controls.act = has ? 'Shoot' : 'Tackle'; this.controls.alt = has ? 'Pass' : this.online || this.o.lock || this.cur ? '' : 'Switch';

    // legs
    let mx = inp.mx || 0, mz = inp.mz || 0; const ml = Math.hypot(mx, mz);
    if (m.phase !== 'play' || p.down > 0) { b.move(g.w, 0, 0, 4, dt, true); }
    else if (this.slide > 0) { this.slide -= dt; b.vx = this.sx * R.F.tackleMps; b.vz = this.sz * R.F.tackleMps; b.x += b.vx * dt; b.z += b.vz * dt; b.speed = R.F.tackleMps; }
    else {
      let sp = has ? R.F.dribbleMps - 0.3 + (inp.run ? 0.6 : 0) : inp.run ? R.F.sprintMps : R.F.runMps; if (this.charge >= 0) sp *= 0.7;
      // drift onto a loose ball that is close
      const bx = m.ball.x + this.ox - b.x, bz = m.ball.z + this.oz - b.z, bd = Math.hypot(bx, bz);
      if (m.ball.owner < 0 && bd < 2.5 && bd > 0.2 && (ml < 0.1 ? m.ball.to === p.slot : (bx * mx + bz * mz) / (bd * ml) > 0.5)) { mx = lerp(mx, bx / bd, 0.6); mz = lerp(mz, bz / bd, 0.6); }
      b.move(g.w, mx, mz, sp, dt, true);
    }
    b.x = clamp(b.x, this.ox - R.PITCH.hx + 0.3, this.ox + R.PITCH.hx - 0.3); b.z = clamp(b.z, this.oz - R.PITCH.hz + 0.3, this.oz + R.PITCH.hz - 0.3); b.y = this.oy;
    const kx = ml > 0.2 ? mx / ml : b.fx, kz = ml > 0.2 ? mz / ml : b.fz;

    // boots
    if (m.phase === 'play' && p.down <= 0) {
      if (this.cur && this.cur.ready && (inp.act || inp.alt) && this.cur.kind !== 'score' && this.cur.kind !== 'pass') { this.buf.clear(); this.buf2.clear(); this.perform(); }
      else if (has) {
        if (this.charge < 0 && this.pressed()) this.charge = 0;
        if (this.charge >= 0) {
          this.charge += dt / P.fivesChargeSec;
          if (!inp.held || this.charge >= 1.25) { this.send({ kick: true, kx, kz, power: clamp(0.35 + this.charge * 0.65, 0, 1) }); this.charge = -1; if (this.online) this.me.act('kick', 0.45); }
        } else if (this.pressed2()) { this.send({ pass: true, kx, kz }); if (this.online) this.me.act('kick', 0.45); else if (!this.o.lock && !this.cur && m.ball.to >= 0) this.give(m.players[m.ball.to]); }
      } else {
        this.charge = -1;
        if (this.pressed()) {
          const o = m.ball.owner >= 0 ? m.players[m.ball.owner] : m.ball, dx = o.x + this.ox - b.x, dz = o.z + this.oz - b.z, d = Math.hypot(dx, dz) || 1;
          if ((this.cool || 0) <= this.t) {
            this.cool = this.t + R.F.tackleCoolSec; const near = d < R.F.tackleM * 1.8; this.sx = near ? dx / d : kx; this.sz = near ? dz / d : kz; b.ry = Math.atan2(this.sx, this.sz);
            this.send({ tackle: true, kx: this.sx, kz: this.sz }); this.slide = m.ball.owner === p.slot ? 0 : R.F.tackleSec * 0.8;
            if (this.online) { this.me.act('tackle', 0.6); g.sfx('skid', 0.7); }
          }
        } else if (this.pressed2() && !this.online && !this.o.lock && !this.cur) this.give(R.switchTo(m, this.id, true));
      }
    } else this.charge = -1;
    if (this.charge >= 0) g.meter('pow', 'Power', this.charge, { kind: 'warn' }); else g.meter('pow', null);
    this.send({});

    let ev;
    if (this.online) ev = this.net.drain();
    else {
      ev = this.cur?.stage ? this.staged(dt) : R.step(m, dt);
      // follow the play
      p = this.P; this.swT -= dt;
      if (!this.o.lock && !this.cur && m.phase === 'play') {
        const o = m.players[m.ball.owner];
        if (o && o !== p && o.team === p.team && !o.keeper) this.give(R.swap(m, this.id, o));
        else if (this.swT <= 0 && (!o || o.team !== p.team) && m.ball.to !== p.slot) { this.swT = P.fivesSwitchSec; this.give(R.switchTo(m, this.id)); }
      }
    }
    for (const e of ev) this.react(e);
    this.sync(dt);
    if (!this.online && !this.o.live) this.story(dt);
    this.hud();
  }
  give(q) { if (!q || q.slot === this.slot) return; this.slot = q.slot; this.warp = q.warp; this.slide = 0; this.charge = -1; this.take(this.who[q.slot]); this.swT = P.fivesSwitchSec; }

  react(e) {
    const g = this.g, m = this.m, p = m.players[e.slot], at = { x: e.x + this.ox, y: this.oy + 0.2, z: e.z + this.oz }, mine = e.slot === this.slot;
    switch (e.k) {
      case 'shot': g.sfx('kick', 1); if (mine) { g.shake(0.2); g.hitstop(this.online ? 0 : 40); } g.burst('dust', at, 5, 0.6); break;
      case 'pass': g.sfx('kick', 0.5, 1.2); break;
      case 'tackle': if (!(mine && this.online)) g.sfx('skid', 0.6); g.burst('dust', at, 6, 0.7); break;
      case 'steal': g.sfx('thud', 0.7); if (mine) { g.shake(0.3); if (!this.online) g.hitstop(P.lightStopMs); this.slide = 0; } if (p && !this.cur) this.call(this.o.onFoul, this.who[e.slot]); break;
      case 'save': g.sfx('grab'); g.sfx('groan', 0.5); break;
      case 'post': g.sfx('post'); g.sfx('groan', 0.6); break;
      case 'board': g.sfx('bounce', 0.6); break;
      case 'start': g.sfx('whistle'); break;
      case 'goal': {
        const us = e.team === this.team; g.sfx('net'); g.sfx(us ? 'cheer' : 'groan'); g.toast(us ? `Goal!${p && p.team === e.team && nameOf(this.who[e.slot].who) ? ' ' + nameOf(this.who[e.slot].who) : ''}` : 'They score', us ? 'good' : 'bad');
        if (us) { g.shake(0.35); g.burst('confetti', { ...at, y: at.y + 2 }, 30); if (!this.online) g.slowmo(P.slowScale, P.slowSec); }
        this.who.forEach((a, i) => { const q = m.players[i]; if (q.team === e.team && !q.keeper) a.pose(i % 2 ? 'cheer' : 'cheer2'); else if (!q.keeper) a.pose('sad'); });
        this.after(R.F.goalPauseSec - 0.2, () => this.who.forEach(a => a.pose('idle')));
        if (this.cur && (this.cur.kind === 'score' || this.cur.kind === 'pass')) this.done();
        else this.call(this.o.onGoal, us, p ? this.who[e.slot] : null);
        break;
      }
      case 'over': {
        g.sfx('whistle'); const sc = e.score || m.score, t = e.team ?? this.team, a = sc[t], c = sc[1 - t];
        if (this.o.live) { const pts = e.points ?? R.points(m, this.id); g.card(a > c ? 'Full time: you win' : a === c ? 'Full time: a draw' : 'Full time: beaten', `${a} – ${c} · ${pts} points`, 5); g.emit('round', { points: pts, won: a > c }); }
        break;
      }
    }
  }

  sync(dt, snap) {
    const m = this.m, me = this.me;
    m.players.forEach((p, i) => {
      const a = this.who[i], b = a.b, x = p.x + this.ox, z = p.z + this.oz;
      if (a !== me || snap || this.cur?.stage) {
        if (snap || Math.hypot(x - b.x, z - b.z) > 5) { b.place({ x, y: this.oy, z, ry: p.ry }); a.jumped = (a.jumped || 0) + 1; }
        else { const k = this.online ? 12 : 30; b.x = damp(b.x, x, k, dt); b.z = damp(b.z, z, k, dt); b.ry = dampAngle(b.ry, p.ry, 12, dt); }
        b.speed = p.speed; b.y = this.oy;
      }
      if (p.actN !== a.seen) { a.seen = p.actN; const A = ACT[p.act]; if (A && !snap && !(this.online && a === me && (p.act === 'kick' || p.act === 'tackle'))) { if (p.act === 'cheer') a.pose('cheer'); else a.act(A[0], A[1]); } }
    });
    if (snap) this.warp = this.P?.warp;
    const B = m.ball, o = this.ball; let x = B.x + this.ox, y = B.y + this.oy + 0.04, z = B.z + this.oz;
    if (this.online && B.owner === this.slot) { x = me.x + me.b.fx * 0.55; z = me.z + me.b.fz * 0.55; }
    const d = Math.hypot(x - o.x, z - o.z);
    if (snap || d > 6) { o.x = x; o.y = y; o.z = z; }
    else { const k = this.online ? 14 : 40; o.x = damp(o.x, x, k, dt); o.y = damp(o.y, y, k, dt); o.z = damp(o.z, z, k, dt); o.rx += d / 0.14; if (d > 0.001) o.ry = Math.atan2(x - o.x, z - o.z) || o.ry; }
  }

  // ---- story
  story(dt) {
    const m = this.m, o = this.o, el = this.sec - m.left;
    if (this.cur) {
      const c = this.cur; c.t += dt;
      if (!c.stage) { // free-play moments: keep the ball coming, and force the issue if it drags
        if (c.t > P.fivesMomentSec && m.phase === 'play') { c.kind = 'blast'; this.stage(c); }
        else if (m.phase === 'play' && m.ball.owner !== this.slot && (c.again = (c.again || 0) + dt) > 2.5) { c.again = 0; R.take(m, this.P); m.ball.lock = 1; }
        else if (c.kind === 'pass' && m.ball.by === this.slot && m.ball.owner < 0 && m.ball.to >= 0) this.done();
      } else if (c.ready && c.t > 6) this.perform();
      return;
    }
    if (this.busy || m.phase !== 'play') return;
    const next = this.moments.find(q => !q.done);
    if (next && el >= next.at) return this.begin(next);
    if (!next && o.stop !== false && (o.need ? m.score[0] >= o.need : !o.sec && !o.moments && m.score[0] >= (o.first || 3))) return this.over_();
    if (next && m.left < 2) m.left = 2;
  }
  update(dt, inp) {
    super.update(dt, inp);
    if (!this.o.live && this.m.phase === 'over' && this.outro < 0 && !this.over) {
      if (this.moments.some(q => !q.done)) { this.m.left = 3; R.kickoff(this.m, 0); return; }
      this.over_();
    }
  }
  over_() {
    const [a, b] = this.m.score;
    if (a < this.need) return this.fail(this.need > 1 ? `You needed ${this.need} goals` : 'You never got on the scoresheet');
    this.m.phase = 'over'; this.g.sfx('whistle');
    this.finish(clamp(0.5 + (a - b) * 0.15 + a * 0.1, 0.3, 1), { us: a, them: b }, 1.2);
  }
  find(who) { const i = this.who.findIndex(a => a === who || a.id === who || a.who === who); return this.m.players[i] || this.P; }
  begin(c) {
    this.cur = c; c.t = 0; const m = this.m, p = c.p = this.find(c.who);
    this.goal0 = this.g.goalText; this.g.goal(c.label || MOMENT[c.kind] || 'Your moment');
    if (c.kind === 'score' || c.kind === 'pass') { if (p.keeper) { c.kind = 'nutmeg'; } else { this.give(R.swap(m, this.id, p)); R.take(m, p); m.ball.lock = 1.5; return; } }
    this.stage(c);
  }
  // Set the pieces for a scripted beat.
  stage(c) {
    const m = this.m, p = c.p, foes = m.players.filter(q => q.team === 1 && !q.keeper), f = c.f = foes[c.foe ?? Math.floor(this.rand() * foes.length)];
    c.stage = true; c.t = 0; c.ready = false; m.hold = true;
    for (const q of m.players) { q.down = 0; q.slide = 0; q.act = ''; }
    const put = (q, x, z, ry) => Object.assign(q, { x, z, ry, speed: 0, vx: 0, vz: 0 });
    if (c.kind === 'foul') { put(f, 1, -2, 0); put(p, -1.5, 3, Math.PI); R.take(m, f); }
    else if (c.kind === 'nutmeg') { put(p, 0, 14.6, Math.PI); put(f, 0.8, 5, 0); R.take(m, f); }
    else { put(p, this.r(-3, 3), -3, Math.PI); R.take(m, p); }
    // everyone else stands clear
    m.players.forEach((q, i) => { if (q !== p && q !== f && !q.keeper) put(q, (i % 2 ? 1 : -1) * (5 + (i % 3)), -6 + i * 1.6, 0); });
    if (p.keeper) { const was = this.P; was.human = 0; p.human = this.id; c.lentKeeper = was; }
    else R.swap(m, this.id, p);
    this.slot = p.slot; this.take(this.who[p.slot]); this.sync(0, true); this.camSet = false;
    this.g.flash(0.15);
  }
  staged(dt) {
    const m = this.m, c = this.cur, p = c.p, f = c.f, b = m.ball; m.ev = []; m.t += dt;
    const run = (q, x, z, sp) => { const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d < 0.1) { q.speed = 0; return true; } const s = Math.min(d, sp * dt); q.x += dx / d * s; q.z += dz / d * s; q.ry = Math.atan2(dx, dz); q.speed = sp; return false; };
    for (const q of m.players) { if ((q.actT -= dt) <= 0) q.act = ''; if (q !== p && q !== f) q.speed = 0; }
    if (!c.go) {
      if (c.kind === 'foul') { run(f, 0.5, 8, 3.2); if (run(p, f.x - 1.2, f.z + 1.6, 6) || c.t > 1.2) c.ready = true; if (f.z > 7) f.z = 7; }
      else if (c.kind === 'nutmeg') { run(f, 0.3, 9, 3.5); if (c.t > 1) c.ready = true; }
      else { run(p, p.x * 0.9, -8, 4); if (c.t > 0.9) c.ready = true; }
      this.prompt = c.ready ? c.label || MOMENT[c.kind] : '';
    } else {
      c.g += dt;
      if (c.kind === 'foul') { if (!run(p, f.x, f.z, 11) && c.g < 0.4) return m.ev; if (!c.hit) { c.hit = true; R.win(m, p, f); f.down = 3; this.who[f.slot].pose('fall'); this.g.hitstop(P.heavyStopMs); this.g.shake(0.5); this.g.sfx('whistle'); this.after(0.7, () => this.done()); } p.speed = 0; }
      else {
        p.speed = f.speed = 0;
        b.x += b.vx * dt; b.y = Math.max(0.11, b.y + b.vy * dt); b.z += b.vz * dt; b.vy -= R.F.gravity * dt;
        if (!c.hit && (Math.abs(b.z) > R.PITCH.hz || c.g > 1.5)) {
          c.hit = true; b.vx = b.vy = b.vz = 0;
          if (c.kind === 'blast') { m.score[0]++; m.last = 0; this.g.sfx('net'); this.g.sfx('cheer'); this.g.shake(0.5); this.who[p.slot].pose('cheer'); }
          else if (c.kind === 'nutmeg') { m.score[1]++; m.last = 1; this.g.sfx('net'); this.g.sfx('groan'); }
          else this.g.sfx('groan');
          this.after(0.6, () => this.done());
        }
      }
    }
    const o = m.players[b.owner]; if (o) { b.x = o.x + Math.sin(o.ry) * 0.55; b.z = o.z + Math.cos(o.ry) * 0.55; b.y = 0.11; }
    return m.ev;
  }
  perform() {
    const c = this.cur, m = this.m, p = c.p, f = c.f; if (c.go) return; c.go = true; c.g = 0; c.ready = false; this.prompt = '';
    const aim = (q, x, y, z, sp) => { const d = Math.hypot(x - q.x, z - q.z), t = d / sp; R.launch(m, q, x - q.x, z - q.z, sp, (y - 0.11 + 0.5 * R.F.gravity * t * t) / t); this.g.sfx('kick'); };
    if (c.kind === 'foul') { R.act(p, 'tackle', 0.6); this.g.sfx('skid'); }
    else if (c.kind === 'nutmeg') { aim(f, p.x, 0.11, R.PITCH.hz + 0.5, 14); m.ball.vy = 0.5; this.after(0.35, () => R.act(p, 'save', 0.8)); }
    else if (c.kind === 'miss') aim(p, 3.5, 3.6, -R.PITCH.hz - 1, 20);
    else { aim(p, 1.5, 1.5, -R.PITCH.hz - 0.5, 28); const k = m.players.find(q => q.team === 1 && q.keeper); R.act(k, 'save', 0.8); this.g.shake(0.3); this.g.slowmo(0.5, 0.4); }
  }
  done() {
    const c = this.cur; if (!c) return; const m = this.m; c.done = true; this.cur = null; this.prompt = ''; m.hold = false;
    this.g.goal(this.o.goal || this.goal0 || '');
    const reset = () => { this.who.forEach(a => a.pose('idle')); if (c.lentKeeper) { c.p.human = 0; c.lentKeeper.human = this.id; this.give(c.lentKeeper); } if (c.stage) { R.kickoff(m, c.kind === 'blast' ? 1 : 0); this.sync(0, true); } };
    const held = this.call(c.fn || c.say, this.who[c.p.slot]);
    if (held) { this.own(this.g.fork((function* (s) { yield () => !s.busy; reset(); })(this))); } else reset();
  }

  hud() {
    const m = this.m, t = this.team; this.g.show({ k: 'score', a: m.score[t], b: m.score[1 - t], an: this.names[0], bn: this.names[1] }); this.g.timer(m.left);
  }
  auto() {
    const m = this.m, p = this.P; if (!p || m.phase !== 'play') return {};
    if (this.cur?.stage) return { act: this.cur.ready && this.cur.t > 1.6 };
    const b = m.ball, dir = R.dirOf(p.team), to = (x, z) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1; return { mx: dx / d, mz: dz / d, y: 1, run: true }; };
    if (b.owner === p.slot) {
      const gz = dir * R.PITCH.hz, d = Math.hypot(p.x, gz - p.z), i = to(p.x * 0.5, gz);
      if (this.cur?.kind === 'pass') return { ...i, alt: this.cur.t > 1 };
      if (d < 11) { if (this.charge < 0) i.act = i.held = true; else i.held = this.charge < 0.8; }
      return i;
    }
    const i = to(b.x + b.vx * 0.2, b.z + b.vz * 0.2);
    if (b.owner >= 0 && m.players[b.owner].team !== p.team && dist2(p, b) < 2.4) i.act = true;
    return i;
  }
  draw(kit) {
    const me = ring(kit, 0.6), sh = blob(kit, 0.16, 0.45), others = this.who.map(() => ring(kit, 0.55, [0.4, 1.2, 2.4], 0.07, 0.8));
    const { THREE } = kit, tip = kit.add(new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.1, 0.3) })));
    return {
      update: () => {
        for (const o of [me, sh, tip]) o.visible = !this.busy;
        const a = this.me; me.position.set(a.x, a.y + 0.04, a.z); tip.position.set(a.x, a.y + 2.25 + Math.sin(this.t * 5) * 0.06, a.z); tip.rotation.y = this.t * 2;
        sh.position.set(this.ball.x, this.oy + 0.03, this.ball.z);
        this.m.players.forEach((p, i) => { const r = others[i], w = this.who[i]; r.visible = !!p.human && p.human !== this.id; if (r.visible) r.position.set(w.x, w.y + 0.04, w.z); });
      }, dispose: () => freeAll(kit),
    };
  }
}
