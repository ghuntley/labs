import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_the_story = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [or(u.close), or(c['o-muted']), 'Wait'];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.chapters), or(c.chapters), or(c.league), or(c['m-solo']), or(c['m-live']), or(c.settings), or(c.help)];
  if (u.screen === 'select') return c.scene ? [c.scene] : [or(c.ch0), or(c.ch1), or(c.ch1), or(c.ch2), or(c.ch3), or(c.back)];
  if (u.screen === 'paused') return [or(c.resume), or(c.resume), or(c.skipstep), or(c.skipstep), or(c.skipstep), or(c.restart), or(c.quit), or(c.tochapters), or(c.log)];
  if (u.screen === 'ending') return [or(c.ehome), or(c.eleague)];
  if (u.result) return [or(c.rgo), or(c.rgo), or(c.ralt), or(c.rquit)];
  if (u.doc) return [or(c.docclose)];
  if (u.asking) return [or(c.choice), or(c.choice2)];
  if (u.cue) return [or(c.cue), key(32), 'Wait'];
  if (u.ctl === 'talk') return [key(32), or(c.skip), 'Wait', 'Wait', key(27)];
  return [...[87, 87, 65, 83, 68, 32, 32, 69, 81].map(key), or(c.prompt), 'Wait', 'Wait', key(27)];
});
