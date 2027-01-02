// Autoplay with a report of unsaid lines, autopilot teleports and per-beat timing.
// node tests/the-matrix/betrayal/trace.mjs <chapter> [--pick n] [--diff n] [--skip]
import { autoplay } from '../../../games/the-matrix/core/headless.js';
import { Game } from '../../../games/the-matrix/core/game.js';
import { Actor } from '../../../games/the-matrix/core/actor.js';
const a = process.argv.slice(2), arg = (k, d) => (a.includes(k) ? +a[a.indexOf(k) + 1] : d);
const tele = [];
const bw = Game.prototype.botWalk;
Game.prototype.botWalk = function (t, task, run) {
  const before = [...this.player.pos]; bw.call(this, t, task, run);
  if (Math.hypot(before[0] - this.player.pos[0], before[2] - this.player.pos[2]) > 0.5) tele.push(`${this.chapter.beats[this.beat].id}@${this.setId} ${before.map(v => v.toFixed(1))} -> ${this.player.pos.map(v => v.toFixed(1))}`);
};
const nav = Actor.prototype.navigate;
Actor.prototype.navigate = function (dt) { const G = this.goal; if (G && !G.soft && G.t + dt > G.max) tele.push(`npc ${this.id} timed out in ${this.g.chapter.beats[this.g.beat].id}@${this.g.setId} ${this.pos.map(v => v.toFixed(1))}`); return nav.call(this, dt); };
const ch = Game.prototype.choose, pick = arg('--pick', -1);
if (pick >= 0) Game.prototype.choose = function (o, p = {}) { return ch.call(this, o, { ...p, auto: Math.min(pick, o.length - 1) }); };
const r = await autoplay(a[0], { difficulty: arg('--diff', 1), autoSkip: a.includes('--skip'), limit: 400 });
console.log(r.id, r.state, r.time.toFixed(0) + 's', r.beats.map(b => b.id + ':' + b.sec).join(' '), 'score', r.stats.score);
console.log('unsaid:', Object.keys(r.game.lines).filter(k => !r.said.includes(k)).join(' '));
if (tele.length) console.log('teleports:\n ' + tele.join('\n '));
if (r.warnings.length) console.log(r.warnings); if (r.error) console.log(r.error.stack); if (r.state !== 'done') { console.log(r.beat, r.reason, r.stuck); process.exit(1); }
