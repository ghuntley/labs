import { act, battle, view } from './battle.js';
import { cells, single } from './sudoku.js';
import { feel, rules } from './tuning.js';

// The CPU sees precisely its own view. Solve a forced single, prioritise sonar
// contacts, otherwise take a blind shot. Telegraph before spending the charge.
export class Solo {
  elapsedS = 0;
  aiming = null;
  nextAttackS = 0;
  constructor(speed, random = Math.random) {
    this.random = random;
    const seed = () => Math.floor(random() * 2 ** 32);
    this.round = battle(['you', 'cpu'], seed(), [seed(), seed()]);
    this.delayS = this.nextMoveS = feel.aiMoveS[speed];
  }
  now() { return this.elapsedS * 1000; }
  read() { return view(this.round, 'you'); }
  send(cmd) { act(this.round, 'you', cmd, this.now()); }
  pick(list) { return list[Math.floor(this.random() * list.length)]; }
  tick(dt) {
    if (this.round.winner !== null) return false;
    this.elapsedS += dt;
    if (this.aiming) {
      if (this.elapsedS < this.aiming.atS) return false;
      act(this.round, 'cpu', this.aiming.cmd, this.now());
      this.aiming = null;
      this.nextAttackS = this.elapsedS + feel.aiRestS;
      return true;
    }
    if (this.elapsedS < this.nextMoveS) return false;
    this.nextMoveS += this.delayS + (this.random() * 2 - 1) * feel.aiJitterS;
    const cpu = view(this.round, 'cpu'), grid = Array.from(cpu.grid, Number);
    const cell = this.pick(cells.filter(i => !grid[i] && single(grid, i) > 0));
    act(this.round, 'cpu', { kind: 'place', cell, digit: single(grid, cell) }, this.now());
    const { charge, players } = view(this.round, 'cpu');
    if (charge >= rules.shot && this.elapsedS >= this.nextAttackS && this.round.winner === null) {
      const map = players[0].radar, known = cells.filter(i => map[i] === '!');
      const target = this.pick(known.length ? known : cells.filter(i => map[i] === '?'));
      const kind = charge >= rules.splash && !known.length ? 'splash' : 'shot';
      this.aiming = { atS: this.elapsedS + feel.aiAimS, cmd: { kind, target: 0, cell: target } };
    }
    return true;
  }
}
