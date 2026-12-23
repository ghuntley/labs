import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d }) => {
  const el = (id: string) => d.getElementById('labs-' + id);
  const text = (id: string) => el(id)?.textContent ?? '';
  const visible = (id: string) => !!el(id)?.getClientRects().length;
  const panel = el('panel');
  const focus = d.activeElement as HTMLButtonElement;
  const body = d.body?.dataset;
  const screen = d.getElementById('game')?.dataset.screen ?? body?.screen ?? body?.state;
  const fresh = {
    'grind-the-rail': d.getElementById('best')?.textContent === '0 FT' && d.getElementById('pipeStock')?.textContent === '40 FT',
    skycat: d.getElementById('m-best')?.textContent === '0' && d.getElementById('m-bucks')?.textContent?.startsWith('200'),
    surf: d.getElementById('demo-best')?.textContent?.endsWith(': 0'),
    'toward-the-sky': d.getElementById('t-cash')?.textContent === '$15' && d.getElementById('t-flights')?.textContent === '0',
    'trash-panda': d.getElementById('night-num')?.textContent === '1' && d.getElementById('best')?.textContent === '$0',
  };
  return {
    ...body, ...panel?.dataset,
    state: d.getElementById('results-modal')?.hidden === false ? 'results' : screen,
    category: (el('category') as HTMLSelectElement)?.value,
    runway: d.querySelector<HTMLButtonElement>('[data-id="runway"]')?.disabled,
    panel: visible('panel'), menu: visible('open'), results: visible('results'),
    resetMenu: fresh[body?.game] || d.querySelectorAll('#fighters .fighter:enabled').length === 1 ||
      (d.querySelector('#songs') && !d.querySelector('#songs .st small')) ||
      ['', '0', '0.0'].includes((d.querySelector('#menu-best, #menu #best')?.textContent ?? '-').trim()),
    board: visible('ranking'), progress: visible('checkpoints'),
    conflict: visible('conflict'), local: text('here'), remote: text('there'), current: text('current'),
    confirm: visible('confirm') ? text('confirm') : '', destination: text('destination'), info: text('detail'),
    focus: focus?.matches('#songs button:first-child') ? 'first-song' : focus?.matches('#labs-periods button') ? focus.value :
      focus?.id || focus?.dataset.id || focus?.dataset.action,
    feed: text('feed'), period: el('periods')?.querySelector('button[aria-pressed="true"]')?.getAttribute('value'),
    checked: (el('publish') as HTMLInputElement)?.checked,
    rank: Number(el('me')?.dataset.rank), receipt: text('receipt'),
    rows: Array.from(d.querySelectorAll<HTMLElement>('#labs-rows li'), row => ({ ...row.dataset })),
    targets: panel ? Array.from(d.querySelectorAll('.labs-open, #labs-panel :is(button, select, summary, label)')).filter(b => b.getClientRects().length)
      .every(b => b.getBoundingClientRect().height >= 44 && b.getBoundingClientRect().width >= 44) : true,
  };
});
// The 3D workshop has dozens of focusable parts before Launch. Exercise the
// visible phone controls directly rather than tabbing through the catalogue.
export const workshopButtons = extract(({ document: d }) => {
  if (d.body?.dataset.game !== 'toward-the-sky') return {};
  const buttons = d.querySelectorAll<HTMLButtonElement | HTMLInputElement>(
    'button[id^="btn-"]:enabled, .labs-open, #labs-panel button:enabled, #labs-publish');
  return Object.fromEntries(Array.from(buttons).flatMap(button => {
    const { x, y, width, height } = button.getBoundingClientRect();
    const point = { x: x + width / 2, y: y + height / 2 };
    if (!width || !button.contains(d.elementFromPoint(point.x, point.y))) return [];
    return [[button.id || button.value, { Click: { fingerprint: getFingerprint(button), point } }]];
  }));
});
export const key = (code: number) => ({ PressKey: { code } });
export const activate = (id: string) => [key(ui.current.focus !== id ? 9 : id === 'labs-publish' ? 32 : 13)];
