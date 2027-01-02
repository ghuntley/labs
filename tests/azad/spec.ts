import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
const any = (...a: any[]) => { const l = a.filter(Boolean); return l.length ? l : ['Wait']; };
export const wander_the_halls = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.busy) return ['Wait'];
  if (u.dialog) return any(u.close, 'Wait');
  switch (u.screen) {
    case 'title': return any(c['m-continue'], c['m-free'], c['m-free'], c['m-story'], c['m-puzzles'], c['m-lesser'], c['m-live'], c['m-codex'], c['m-settings']);
    case 'chapters': return any(c.ch0, c.ch0, c.ch2, c.back);
    case 'free': return any(c['f-go'], c['f-go'], c['f-go'], c.opt, c.back);
    case 'puzzles': return any(c.pz, c.pz, c.back);
    case 'lessers': return any(c.lg, c.lg, c.back);
    case 'codex': case 'settings': case 'live': case 'lobby': return any(c.tab, c.opt, c.back, c['lb-leave']);
    case 'scene': return any(c['t-next'], c['t-next'], c['t-skip'], c['t-ask'], c['t-auto'], 'Wait');
    case 'lesser': return any(c['l-begin'], c.move, c.move, c.move, c['l-done'], c['l-skip'], 'Wait');
    case 'brief': return any(c.go, c.go, c['brief-menu']);
    case 'result': return any(c['r-next'], c['r-again'], c['r-menu']);
    case 'paused': return any(c['p-resume'], c['p-resume'], c['p-skip'], c['p-restart'], c['p-concede'], c['p-quit']);
    case 'play':
      if (u.turn !== 'me') return any('Wait', 'Wait', 'Wait', c['b-fast'], c['b-view']);
      return any(c['b-next'], c['b-next'], c['b-hint'], c['b-view'], c['b-undo'], c['b-threat'], c['b-pact'], c.card, c['p-play'], c['p-strike'], c['p-close'], c['b-end'], c['b-end'], key(87), key(81), key(32), c['b-menu']);
    default: return ['Wait'];
  }
});
