import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&voice=1&ch=wok-011: listen, replay, toggle settings and answer aloud.
export const listen_and_answer = actions(() => {
  const u = ui.current, c = u.clicks, pick = (...ids: string[]) => ids.map(i => c[i]).filter(Boolean);
  const any = (a: any[]) => (a.length ? a : ['Wait']);
  if (!u.ready || u.loading) return ['Wait'];
  if (u.panel) return any([...pick('tab-sound', 'o-subs', 'o-autoVoice', 'o-voiceChoices', 'panel-close', 'panel-close')]);
  switch (u.screen) {
    case 'intro': return any(pick('i-go'));
    case 'play':
      if (u.dlg === 'lines') return any(['Wait', 'Wait', 'Wait', ...pick('d-next', 'd-again', 'd-auto', 'd-skip')]);
      if (u.dlg) return any(['Wait', ...pick('opt0', 'opt1', 'd-skip', 'd-again')]);
      return any(['Wait', 'Wait', ...pick('h-pause')]);
    case 'pause': return any(pick('p-skip', 'p-skip', 'p-resume', 'p-settings', 'p-restart'));
    case 'results': return any(pick('r-next'));
  }
  return ['Wait'];
});
export const lines_are_spoken = eventually(() => ui.current.voice === 'ready' && ui.current.spoken >= 2).within(45, 'seconds');
