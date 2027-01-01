import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick&auto&online: lose round one on purpose, retry, win the
// whole cup through every upgrade pick, then join live co-op, drop to a local
// arena and see a co-op round through to its standings.
const concede = registerCustomAction('concede', async (_d, w: any) => { const m = w.lc.m; if (m && !m.over) m.score[1] = m.target; });
const hurry = registerCustomAction('hurry', async (_d, w: any) => { const m = w.lc.m; if (m && !m.over) m.score[0] = Math.max(m.score[0], m.target); });
const unplug = registerCustomAction('unplug', async (_d, w: any) => {
  const crew = w.lc.crew;
  crew.stopped = true;
  const from = crew.m;
  crew.drop(); crew.stopped = true;
  crew.goLocal(from);
  w.lc.m.target = w.lc.m.baseTarget = 60; w.lc.m.rescale();
});

export const lose_retry_win_the_cup_then_coop = actions(() => {
  const u = ui.current, c = u.c, or = (a: any) => a ?? 'Wait';
  if (!u.ready) return ['Wait'];
  if (u.screen === 'paused') return [or(c.resume)];
  if (u.modal) return [or(u.done)];
  if (u.screen === 'title') return [!u.online ? 'Wait' : or(u.cups ? c.coop : c.play)];
  if (u.screen === 'result') return [or(u.cups ? c.home : c.next)];
  if (u.screen === 'perks') return [or(u.perk)];
  if (u.screen === 'podium') return ['Wait'];
  if (u.phase !== 'play') return ['Wait'];
  if (u.mode === 'solo') {
    if (u.rounds === 0) return u.t > 1 ? [concede()] : ['Wait'];
    return u.round > 0 && u.a > 0 ? [hurry()] : ['Wait'];
  }
  if (u.mode === 'coop') {
    if (u.hosted) return [unplug()];
    return u.net === 'offline' && u.a > 0 ? [hurry()] : ['Wait'];
  }
  return ['Wait'];
});

export const a_loss_offers_a_retry = eventually(() => ui.current.screen === 'result' && !ui.current.won && ui.current.total === 0).within(20, 'seconds');
export const retry_wins_round_one = eventually(() => ui.current.screen === 'result' && ui.current.won && ui.current.cleared === 1 && ui.current.total > 0).within(40, 'seconds');
export const upgrades_carry_into_round_two = eventually(() => ui.current.screen === 'play' && ui.current.round === 1 && ui.current.perks === 1).within(45, 'seconds');
export const the_cup_is_won = eventually(() => ui.current.cups === 1 && ui.current.cleared === 5).within(85, 'seconds');
export const joins_the_live_arena = eventually(() => ui.current.mode === 'coop' && ui.current.hosted && ui.current.crew === 2).within(100, 'seconds');
export const coop_reaches_the_standings = eventually(() => ui.current.screen === 'podium' && ui.current.rows === 2).within(115, 'seconds');
