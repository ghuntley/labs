import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_concent = actions(() => {
  const u = ui.current, c = u.clicks, w = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [w(u.close), key(27), w(c['o-muted']), w(c['o-subs']), w(u.tab), w(u.chapter), w(c['side-rhetor']), w(c['side-incanter']), w(c.offline), 'Wait'];
  if (u.screen === 'title') return [w(c.play), w(c.play), w(c.play), w(c.arena), w(c.chapters), w(c.codex), w(c.settings), w(c.help)];
  if (u.screen === 'play') {
    if (u.ph === 'done' || u.ph === 'result') return [w(c.dnext), w(c.dretry), w(c.dquit), 'Wait'];
    if (u.card) return [w(c.next), w(c.next), key(13), w(c['b-voice']), 'Wait', w(c['pick-rhetor']), w(c['pick-incanter'])];
    if (u.reader && u.mode === 'chapter') return [w(c.rnext), key(13), 'Wait'];
    if (u.ask) return [w(u.option), w(c.qnext), key(49), key(50), key(51), key(13), w(c.pw0), 'Wait'];
    return [w(c.prompt), ...[87, 87, 65, 68, 83, 69, 69, 32, 81, 82, 37, 39, 49, 50, 74, 86].map(key), 'Wait', 'Wait', 'Wait', 'Wait', 'Wait', key(27)];
  }
  if (u.screen === 'paused') return [w(c.resume), w(c.resume), w(c.resume), w(c.skip), w(c.restart), w(c.quit), w(c.settings2)];
  return ['Wait'];
});
