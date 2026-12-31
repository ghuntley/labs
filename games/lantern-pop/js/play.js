import { T, clamp } from './tuning.js';
import { shoot, start } from './rules.js';

function solo(game = start(), seatId = 1, coat = 0, points = game.score) {
  return {
    game,
    active: seatId,
    turn: 1,
    until: 0,
    players: [{ seatId, coat, points, online: true }],
    left: [],
    earlier: game.score - points,
  };
}
export class Play {
  world = solo();
  me = 1;
  online = false;
  time = 0;
  angle = T.initialMrad;
  swap = false;
  switched = -1;
  effects = [];
  menu = false;
  pending = null;
  soloLog = [];
  flight = null;
  send = () => {};
  constructor(cue) {
    this.cue = cue;
  }
  get game() {
    return this.world.game;
  }
  get mine() {
    return this.world.active === this.me;
  }
  get here() {
    return this.world.players.filter(p => p.online);
  }
  get active() {
    return this.world.players.find(p => p.seatId === this.world.active);
  }
  get waiting() {
    return !!this.pending && !this.restoring;
  }
  get ready() {
    return this.mine && !this.menu && !this.flight && !this.waiting && !!this.game.lives;
  }
  get over() {
    return !this.game.lives && !this.flight;
  }
  get current() {
    return this.swap ? this.game.next : this.game.current;
  }
  get next() {
    return this.swap ? this.game.current : this.game.next;
  }
  packet() {
    if (this.pending) return this.pending;
    if (this.mine && this.game.lives)
      return { turn: this.world.turn, angle: this.angle, swap: this.swap, action: 'aim' };
  }
  offline() {
    if (!this.online) return;
    const self = this.world.players.find(p => p.seatId === this.me);
    const firing = this.pending?.action === 'shoot' && !this.restoring;
    const g = firing ? this.prediction : this.game;
    this.world = solo(g, this.me, self.coat, self.points + g.score - this.game.score);
    this.online = false;
    this.pending = null;
    this.restoring = false;
    this.buffer = null;
    if (firing) this.swap = false;
  }
  sync(w, me) {
    const first = !this.online,
      was = this.world,
      changed = w.turn !== was.turn;
    const opening = first && !w.game.shots && !was.game.shots && w.turn === 1 && w.players.length === 1;
    this.me = me;
    this.online = true;
    // Handshake can lose a race with the first shot. When returning to an
    // empty solo table, reconstruct the same run from *inputs*, never a board
    // upload. Stop at once on a hot join. No practice shots enter a co-op run.
    if (
      first &&
      w.players.length === 1 &&
      w.game.shots < this.game.shots &&
      this.soloLog.length === this.game.shots
    ) {
      this.restoring = true;
      this.world = solo(this.game, me, w.players[0].coat);
    }
    if (this.restoring && w.players.length === 1 && w.game.shots < this.soloLog.length && w.game.lives) {
      this.pending = { ...this.soloLog[w.game.shots], turn: w.turn };
      return;
    }
    const restore = this.restoring;
    this.restoring = false;
    if (w.players.length > 1) {
      this.soloLog = [];
      if (restore) this.clear();
    }
    const shot = !first && !restore && w.last && w.last.turn === was.turn && w.game.shots === was.game.shots + 1;
    const own = shot && w.last.seatId === me && this.pending?.action === 'shoot';
    if (shot && !own) {
      const player = was.players.find(p => p.seatId === w.last.seatId);
      if (player) this.launch(shoot(was.game, w.last.angle, w.last.swap), player, w.last.angle);
    } else if (
      !restore &&
      !opening &&
      (first || w.game.shots < was.game.shots || (changed && this.pending && !own))
    ) {
      this.clear();
    }
    this.world = w;
    if (first || changed || restore) {
      this.pending = null;
      this.buffer = null;
      if (!opening && !(restore && w.players.length === 1)) {
        if (!own || !this.mine) this.angle = w.angle;
        this.swap = w.swap;
      }
      if (!first && !restore && this.mine && was.active !== me && w.game.lives) this.cue('turn');
    }
    if (!this.mine) {
      this.angle = w.angle;
      if (this.swap !== w.swap) this.switched = this.time;
      this.swap = w.swap;
    }
  }
  clear() {
    this.flight = this.buffer = this.pending = null;
    this.effects = [];
    this.switched = -1;
    this.swap = false;
    this.angle = T.initialMrad;
  }
  retry() {
    if (!this.mine || !this.over || this.menu || this.pending) return;
    this.clear();
    this.soloLog = [];
    this.cue('turn');
    if (this.online) {
      this.pending = { angle: this.angle, turn: this.world.turn, swap: false, action: 'retry' };
      this.send();
    } else this.world = solo(start(), this.me, this.active.coat);
  }
  point(a) {
    if (!this.mine || this.menu || this.over) return;
    a = Math.round(clamp(a, -T.angleLimitMrad, T.angleLimitMrad));
    if (a === this.angle) return;
    this.angle = a;
    if (this.online && !this.pending && this.here.length > 1) this.send();
  }
  act(action) {
    if (!this.ready) {
      if (
        this.mine &&
        !this.menu &&
        this.game.lives &&
        this.flight &&
        this.flight.end - this.time <= T.bufferSec &&
        !this.waiting
      )
        this.buffer = { action, at: this.time, angle: this.angle };
      else this.cue('no');
      return;
    }
    if (action === 'swap') {
      this.swap = !this.swap;
      this.switched = this.time;
      this.cue('swap');
      if (this.online) this.send();
      return;
    }
    const msg = { turn: this.world.turn, angle: this.angle, swap: this.swap, action: 'shoot' };
    const result = shoot(this.game, this.angle, this.swap);
    this.launch(result, this.active, this.angle);
    if (this.here.length === 1 && this.soloLog.length === this.game.shots && this.soloLog.length < T.historyShots)
      this.soloLog.push(msg);
    this.swap = false;
    if (this.online && !this.restoring) {
      this.prediction = result.g;
      this.pending = msg;
      this.send();
    } else {
      this.world = solo(result.g, this.me, this.active.coat, this.active.points + result.points);
    }
  }
  launch(result, player, angle) {
    this.switched = -1;
    const hit = this.time + result.ray.duration;
    this.flight = {
      ...result,
      before: this.game,
      player,
      angle,
      at: this.time,
      hit,
      bounced: 0,
      end: hit + T.stopSec + (result.cleared ? T.stageSec : T.loadSec),
    };
    this.cue('launch');
  }
  step(dt) {
    this.time += dt;
    const f = this.flight;
    this.effects = this.effects.filter(e => this.time - e.hit < T.floatSec);
    if (!f) return;
    const path = f.ray.path;
    while (f.bounced < path.length - 2 && path[f.bounced + 1].at <= (this.time - f.at) * T.shotPxPerSec)
      this.cue('bounce', ++f.bounced);
    if (!f.impact && this.time >= f.hit) {
      f.impact = true;
      this.effects.push(f);
      if (f.points) this.cue('pop', f.popped.length, f.g.combo);
      else this.cue('miss');
      if (f.dropped.length) this.cue('drop', f.dropped.length);
      if (f.cleared) this.cue('clear');
      else if (f.g.lives === 1 && f.before.lives !== 1) this.cue('low');
    }
    if (this.time >= f.end) {
      this.flight = null;
      const b = this.buffer;
      this.buffer = null;
      if (b && this.ready && this.time - b.at <= T.bufferSec + dt) {
        this.point(b.angle);
        this.act(b.action);
      }
    }
  }
}

export class Clock {
  left = 0;
  advance(seconds, step) {
    this.left += clamp(seconds, 0, T.maxDtSec);
    while (this.left + 1e-10 >= T.stepSec) {
      this.left -= T.stepSec;
      step(T.stepSec);
    }
    return this.left;
  }
}
