import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });
export const wander_roshar = actions(() => {
  const u = ui.current, c = u.clicks, pick = (...ids: string[]) => ids.map(i => c[i]).filter(Boolean);
  const any = (a: any[]) => (a.length ? a : ['Wait']);
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || key(27)];
  if (u.panel) return any([...pick('panel-close', 'panel-close', 'tab-talents', 'tab-video', 'o-dof', 'tab-gear', 'sp0', 'auto'), key(27)]);
  switch (u.screen) {
    case 'title': return any(pick('m-play', 'm-play', 'm-continue', 'm-chapters', 'm-arena', 'm-sheet', 'm-codex', 'm-settings'));
    case 'select': return any(pick('s-go', 's-go', 'h-shallan', 'h-dalinar', 's-chapters', 's-back'));
    case 'chapters': return any(pick('c-go', 'c-go', 'b-ob', 'c-back'));
    case 'intro': return any(pick('i-go', 'i-go', 'i-go', 'i-back'));
    case 'play':
      if (u.dlg) return any([...pick('d-next', 'd-next', 'd-skip', 'd-again', 'opt0', 'opt1', 'g-press'), key(32), key(49)]);
      return [...[87, 87, 65, 68, 69, 69, 74, 74, 75, 32, 81, 49, 50, 51, 82, 71].map(key), 'Wait', 'Wait', ...pick('h-pause', 'h-sheet', 'h-journal')];
    case 'pause': return any(pick('p-resume', 'p-skip', 'p-skip', 'p-skip', 'p-sheet', 'p-restart', 'p-quit'));
    case 'failed': return any(pick('f-retry', 'f-skip', 'f-quit'));
    case 'results': return any(pick('r-next', 'r-next', 'r-sheet', 'r-menu'));
  }
  return ['Wait'];
});
