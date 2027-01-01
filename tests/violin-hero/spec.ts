import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const or = (a: any) => a ?? 'Wait';
export const wander_the_stage = actions(() => {
  const u = ui.current, c = u.c;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.modal === 'learnMenu') return [or(c.skipLesson), or(c.startLesson), or(u.done)];
  if (u.modal === 'pauseMenu') return [or(c.resume), or(c.resume), or(c.restart), or(c.swapStyle), or(c.quit), or(c.pauseSettings)];
  if (u.modal) return [or(u.done), key(27), ...u.looks];
  if (u.screen === 'title') return [or(c.play), or(c.play), or(c.live), or(c.learn), or(c.roster), or(c.settings)];
  if (u.screen === 'setlist') return [...Array(8).fill(or(c.go)), ...u.songs, ...u.levels, ...u.styles, key(40), key(39)];
  if (u.screen === 'play') return [key(65), key(83), key(68), key(70), key(74), key(75), key(32), key(13), ...Array(10).fill('Wait'), key(27)];
  if (u.screen === 'results') return [or(c.again), or(c.nextSong), or(c.toSet), 'Wait'];
  return ['Wait'];
});
