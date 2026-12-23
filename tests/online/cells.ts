import { extract } from '@antithesishq/bombadil';

export const ui = extract(({ document: d }) => {
  const el = (id: string) => d.getElementById('labs-' + id);
  const text = (id: string) => el(id)?.textContent ?? '';
  const visible = (id: string) => !!el(id)?.getClientRects().length;
  const panel = el('panel');
  const focus = d.activeElement as HTMLButtonElement;
  return {
    ...d.body?.dataset, ...panel?.dataset,
    panel: visible('panel'), menu: visible('open'), results: visible('results'),
    resetMenu: d.querySelectorAll('#fighters .fighter:enabled').length === 1 ||
      (d.querySelector('#songs') && !d.querySelector('#songs .st small')) ||
      ['', '0', '0.0'].includes((d.querySelector('#menu-best, #menu #best')?.textContent ?? '-').trim()),
    board: visible('ranking'), progress: visible('checkpoints'),
    conflict: visible('conflict'), local: text('here'), remote: text('there'), current: text('current'),
    confirm: visible('confirm') ? text('confirm') : '', destination: text('destination'), info: text('detail'),
    focus: focus?.matches('#songs button:first-child') ? 'first-song' : focus?.matches('#labs-periods button') ? focus.value : focus?.id,
    feed: text('feed'), period: el('periods')?.querySelector('button[aria-pressed="true"]')?.getAttribute('value'),
    checked: (el('publish') as HTMLInputElement)?.checked,
    rank: Number(el('me')?.dataset.rank), receipt: text('receipt'),
    rows: Array.from(d.querySelectorAll<HTMLElement>('#labs-rows li'), row => ({ ...row.dataset })),
    targets: panel ? Array.from(panel.querySelectorAll('button, select, summary, label')).filter(b => b.getClientRects().length)
      .every(b => b.getBoundingClientRect().height >= 44 && b.getBoundingClientRect().width >= 44) : true,
  };
});
export const key = (code: number) => ({ PressKey: { code } });
export const activate = (id: string) => [key(ui.current.focus !== id ? 9 : id === 'labs-publish' ? 32 : 13)];
