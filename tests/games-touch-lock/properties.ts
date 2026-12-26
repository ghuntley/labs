import { always, extract } from '@antithesishq/bombadil';

const styles = extract(({ document: d, window: w }) => {
  if (d.readyState === 'loading' || !/^\/games\/[^/]+\//.test(w.location.pathname)) return null;
  const every = (selector: string, check: (style: CSSStyleDeclaration) => boolean) =>
    Array.from(d.querySelectorAll(selector)).every(el => check(w.getComputedStyle(el)));
  return {
    locked: every('html, body, #game, canvas, [data-game-controls], [data-game-controls] button',
      s => s.touchAction === 'none' && s.overscrollBehavior === 'none'),
    tappable: every('button:not([data-game-controls], [data-game-controls] *), a, summary, dialog, .panel, .sheet, .overlay, .labs-scroll',
      s => s.touchAction === 'manipulation'),
    unselectable: every('html, body, #hud, canvas, button, a, dialog, .labs-scroll, output', s => s.userSelect === 'none'),
    editable: every('input, textarea, select, [contenteditable="true"]', s => s.userSelect === 'text'),
  };
});

export const play_surfaces_lock_touch = always(() => !styles.current || styles.current.locked);
export const menus_allow_taps_and_scroll = always(() => !styles.current || styles.current.tappable);
export const only_fields_allow_selection = always(() => !styles.current || styles.current.unselectable && styles.current.editable);
