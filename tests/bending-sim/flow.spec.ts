import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&online=1&q=min. Bend by hand, lose, retry and win two
// valleys with the autopilot, then join live co-op, drop to a local valley,
// see it through to dawn and move on to the next.
const pilot = registerCustomAction('pilot', async (_d, w: any) => { w.ff.pilot(true); });
const concede = registerCustomAction('concede', async (_d, w: any) => { w.ff.b.temple.hp = 0; });
const unplug = registerCustomAction('unplug', async (_d, w: any) => {
  const s = w.ff.session, m = s.mirror; if (!m) return;
  s.drop(); s.stopped = true; s.goLocal(m);
});

export const lose_retry_win_then_defend_together = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => [a || 'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.screen === 'paused') return or(c.resume);
  if (u.dialog) return or(u.close);
  if (u.screen === 'title') return or(u.wins >= 2 ? c.coop : c.play);
  if (u.screen === 'result') {
    if (u.mode === 'coop') return or(c.next);
    return or(u.lost ? c.again : u.wins >= 2 ? c.home : c.next);
  }
  if (u.screen !== 'play' || u.over) return ['Wait'];
  if (u.mode === 'campaign') {
    if (u.runs === 0) {
      if (u.tech !== 'raise') return or(u.techs[2]);
      if (u.strokes === 0) return [{ MouseDrag: { from: { x: u.vw * 0.4, y: u.vh * 0.4 }, to: { x: u.vw * 0.45, y: u.vh * 0.6 }, steps: 8, delayMillis: 40 } }];
      return [concede()];
    }
    return u.auto ? ['Wait'] : [pilot()];
  }
  if (u.mode === 'coop') {
    if (u.live) return u.score > 0 || u.wave > 0 ? [unplug()] : ['Wait'];
    if (u.net === 'offline' && !u.auto) return [pilot()];
  }
  return ['Wait'];
});

export const a_stroke_by_hand_is_cast = eventually(() => ui.current.strokes > 0 && ui.current.tech === 'raise' && !ui.current.auto).within(20, 'seconds');
export const a_fallen_temple_offers_a_retry = eventually(() => ui.current.screen === 'result' && ui.current.lost && ui.current.canAgain && ui.current.stars === 0).within(30, 'seconds');
export const retry_frees_the_first_valley = eventually(() => ui.current.screen === 'result' && !ui.current.lost && ui.current.lvl === 0 && ui.current.stars > 0 && ui.current.final > 1000).within(50, 'seconds');
export const the_second_valley_follows = eventually(() => ui.current.screen === 'play' && ui.current.mode === 'campaign' && ui.current.lvl === 1 && ui.current.forges === 2).within(60, 'seconds');
export const the_second_valley_is_freed = eventually(() => ui.current.wins === 2 && ui.current.runs === 3).within(80, 'seconds');
export const joins_the_live_valley = eventually(() => ui.current.mode === 'coop' && ui.current.live && ui.current.net === 'open' && ui.current.peers === 1).within(90, 'seconds');
export const a_dropped_link_carries_on_locally = eventually(() => ui.current.mode === 'coop' && !ui.current.live && ui.current.net === 'offline' && ui.current.peers === 1).within(95, 'seconds');
export const coop_reaches_its_standings = eventually(() => ui.current.screen === 'result' && ui.current.mode === 'coop' && ui.current.resAllies === 2).within(112, 'seconds');
export const the_next_shared_valley_opens = eventually(() => ui.current.screen === 'play' && ui.current.mode === 'coop' && ui.current.runs === 4).within(118, 'seconds');
