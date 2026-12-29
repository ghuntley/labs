import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const house = extract(({ document: d, window: w }) => {
  const find = (s: string) => d.querySelector<HTMLElement>(s);
  const panel = find('.panel:not([hidden])')?.id;
  const room = find('#room')?.textContent;
  const names = (selector: string) => Array.from(d.querySelectorAll(selector), b => b.getAttribute('aria-label'));
  const click = (selector: string) => {
    const el = find(selector);
    if (!el) return 'Wait';
    const box = el.getBoundingClientRect();
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    return el.contains(d.elementFromPoint(point.x, point.y))
      ? { Click: { point, fingerprint: getFingerprint(el) } } : 'Wait';
  };
  const dusk = find('#light')?.getAttribute('aria-pressed') === 'true';
  const level = find('#level')?.textContent;
  const group = find('#picker .tabs [aria-pressed=true]')?.textContent;
  const map = find('#sheet .tabs [aria-pressed=true]')?.textContent;
  const ready = !!find('#hud:not([inert])');
  let target = 'a[href="/house/"]';
  if (ready) {
    if (!dusk) target = '#light';
    else if (panel === 'sheet') target = map === 'Level 1' ? '#pins [aria-label="Office"]' : '#sheet .tabs button:nth-child(2)';
    else if (panel === 'picker') target = group === 'Exterior' ? '#cards [aria-label="Garden"]' : '#picker .tabs button:last-child';
    else if (level === 'Level 1') target = '#places';
    else if (level === 'Exterior') target = '#home';
    else target = '#plans';
  }
  const marker = find('#person:not([hidden])');
  const dot = marker?.getBoundingClientRect();
  const plan = find('#drawing')?.getBoundingClientRect();
  return {
    ready, room, level, panel, dusk, map, group, target: click(target),
    failed: !!find('#retry:not([hidden])'),
    panels: d.querySelectorAll('.panel:not([hidden])').length,
    open: find('[aria-controls][aria-expanded=true]')?.getAttribute('aria-controls'),
    label: find('#light span')?.textContent,
    dot: !!marker,
    located: !!(dot && plan && dot.x >= plan.left && dot.x <= plan.right &&
      dot.y >= plan.top && dot.y <= plan.bottom && marker?.style.transform.startsWith('rotate(')),
    controlsLocked: ['#view', '#stick'].every(selector => {
      const el = find(selector);
      return el && w.getComputedStyle(el).touchAction === 'none' && w.getComputedStyle(el).userSelect === 'none';
    }),
    pins: names('#pins button'), legend: names('#legend button'),
    cards: names('#cards button'), images: d.querySelectorAll('#cards img[src$=".webp"]').length,
  };
});
