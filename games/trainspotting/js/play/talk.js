// Conversations played for keeps: interviews, sales patter, haggling, quizzes.
import { Game } from '../core/director.js';
import { clamp } from '../core/world.js';

// rounds: [{ ask: ref, opts: [{ say: ref | text, v: -1..1, reply: ref, flag }] }]
// mode 'score': v adds to the meter, reach `need`.  mode 'rope': v pushes a needle that must stay between two stools.
// { rounds, mode, meter, need, limit, left, right, start }
export class Talk extends Game {
  static seated = true;
  start() {
    const o = this.o; this.controls = {}; this.i = -1; this.rope = o.mode === 'rope'; this.v = o.start ?? (this.rope ? 0 : 0.4); this.busy = false;
    this.g.cam(o.cam || { mode: 'auto' }); this.show(); this.advance();
  }
  show() {
    const o = this.o;
    if (this.rope) this.g.show({ k: 'balance', v: this.v, zone: this.easier(o.zone || 0.5), label: o.meter || 'Tightrope', left: o.left, right: o.right });
    else this.g.meter('talk', o.meter || 'Nerve', this.v, { kind: this.v < 0.3 ? 'warn' : 'good' });
  }
  advance() {
    const o = this.o, g = this.g; this.i++;
    const r = o.rounds[this.i];
    if (!r) {
      const ok = this.rope ? Math.abs(this.v) <= this.easier(o.zone || 0.5) : this.v >= this.harder(o.need ?? 0.5, 0.6);
      if (ok) this.win(this.rope ? 1 - Math.abs(this.v) : this.v, { v: this.v }); else this.lose(o.why || 'That could have gone better');
      return;
    }
    let best = 0, bs = -9; r.opts.forEach((c, i) => { const s = this.rope ? -Math.abs(this.v + c.v) : c.v; if (s > bs) { bs = s; best = i; } });
    const self = this;
    this.task = this.own(g.fork((function* () {
      if (r.ask) yield g.say(r.ask, { cam: o.cam ? false : undefined });
      const i = yield g.choose(r.q || o.q || '', r.opts.map(c => ({ text: c.text, say: c.say, flag: c.flag })), { limit: r.limit ?? o.limit, best, fallback: r.fallback ?? (best + 1) % r.opts.length, cam: o.cam ? false : undefined });
      const c = r.opts[i]; self.v = clamp(self.v + c.v, self.rope ? -1 : 0, 1); self.show();
      const good = self.rope ? Math.abs(self.v) <= (o.zone || 0.5) : c.v > 0; g.sfx(good ? 'good' : 'bad', 0.6); o.onPick?.(self.i, c, self);
      if (c.reply) yield g.say(c.reply, { cam: o.cam ? false : undefined });
      if (self.rope && Math.abs(self.v) >= 1) return self.lose(o.why || 'You fell off the tightrope');
      self.advance();
    })()));
    this.task.remove = () => this.task.cancel();
  }
  pilot() { return {}; }
}
