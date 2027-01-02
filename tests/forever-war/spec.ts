import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const some = (...a: any[]) => { const l = a.filter(Boolean); return l.length ? l : ['Wait']; };
export const serve_a_tour = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return some(u.close || key(27), c['o-muted'], c['o-autoTalk'], c.listen, 'Wait');
  if (u.screen === 'title') return some(c.play, c.play, c.play, c.chapters, c.chapters, c.settings, c.help, c.journal, c.online);
  if (u.screen === 'select') return some(c.first, c.chapter, c.selback);
  if (u.screen === 'paused') return some(c.resume, c.resume, c.skipobj, c.skipobj, c.skipobj, c.restart, c.quit, c.settings2);
  if (u.screen === 'dead') return some(c.retry, c.retry, c.deadskip, c.deadquit);
  if (u.screen === 'debrief') return some(c.dgo, c.dgo, c.dquit, c.djournal);
  if (u.screen !== 'play') return ['Wait'];
  if (u.layers.includes('card')) return some(c.knext, key(32));
  if (u.layers.includes('talk')) return u.choices ? some(c.choice, key(49), key(50), c.replay) : some(c.next, c.next, key(32), c.skiptalk, c.replay, c.autotalk);
  if (u.layers.includes('task')) return some(c.tact, c.taskkey, key(32), key(49), key(65), key(68), 'Wait', key(27));
  if (u.layers.includes('cmd')) return some(c.cmdfire, c.cmdint, c.cmdshield, 'Wait');
  if (['do', 'ride', 'transit'].includes(u.state)) return some(...[87, 87, 87, 65, 68, 83, 70, 70, 71, 69, 81, 32, 88, 67, 37, 39].map(key), 'Wait', 'Wait', 'Wait', key(27));
  return ['Wait'];
});
