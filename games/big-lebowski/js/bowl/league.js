// League night: a mode outside the story, built as a one-scene chapter so it shares the stage, HUD and input.
// `league(ctx)` returns a chapter definition. ctx: { link, live, board: { start(), finish(score) }, best, seed }.
// The scene talks to the network through ctx.link (see app/live.js) and must work with no network at all.
import { bowl } from './index.js';
import { total } from './score.js';
import lines from './heckle.js';

export const LEAGUE = 'league-v1';

export function league(ctx) {
  const net = { g: 1, rolls: [], others: [] };
  const session = {
    mode: LEAGUE, hz: () => 2,
    state: () => ({ g: net.g, n: net.rolls.length, p: net.rolls[net.rolls.length - 1] || 0 }),
    on: {
      view(v, first, others) { net.names = Object.fromEntries(others.map(m => [m.seatId, m.name])); },
      world(w) { net.g = w.g; net.others = w.seats.filter(p => p.seatId !== ctx.link.seat && p.on); },
    },
  };
  return {
    id: 'league', title: 'League Night', lines, session: ctx.live ? session : null,
    scenes: [{
      id: 'league', title: 'League Night', set: 'alley', look: 'night', music: 'lounge', amb: 'alley', me: ['dude', 'lane0'],
      *run(g) {
        for (;;) {
          net.rolls = []; ctx.board?.start();
          const r = yield bowl(g, { frames: 10, goal: 'League night', onRoll: (g, x) => { net.rolls.push(x.pins); ctx.link?.flush(); g.hud.panel = { kind: 'table', title: 'League', rows: [['You', total(net.rolls)], ...net.others.map(p => [net.names?.[p.seatId] || 'Bowler', total(p.rolls)])] }; } });
          ctx.board?.finish(r.score);
          yield g.card(`${r.score} pins`, { sub: 'League night', sec: 4 });
        }
      },
    }],
  };
}
