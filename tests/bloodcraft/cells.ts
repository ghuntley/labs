import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const click = (node?: HTMLElement | null) => {
    if (!node?.getClientRects().length || node.matches(':disabled')) return;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (node.contains(d.elementFromPoint(point.x, point.y)))
      return { Click: { point, fingerprint: getFingerprint(node) } };
  };
  const links = d.querySelectorAll<HTMLElement>('a[href="/games/bloodcraft/"]');
  const ds = d.body?.dataset ?? {};
  const buttons = [...d.querySelectorAll<HTMLElement>('button, select')].filter(b => b.getClientRects().length);
  return {
    listed:
      !['/', '/games/'].includes(w.location.pathname) ||
      (links.length === 1 && links[0].textContent === 'World of Bloodcraft'),
    entry: click(links[0]),
    play: click(el('play')),
    screen: ds.screen,
    ready: ds.ready === 'true',
    live: ds.live === 'true',
    hp: Number(ds.hp),
    level: Number(ds.level),
    quest: Number(ds.quest),
    target: Number(ds.target),
    width: w.innerWidth,
    paused: !!(el('menu') as HTMLDialogElement)?.open,
    locked: w.getComputedStyle(d.body).touchAction !== 'auto',
    targets: buttons.length >= 1 && buttons.every(b => b.offsetWidth >= 24 && b.offsetHeight >= 24),
    shake: Number((el('shake') as HTMLInputElement)?.value ?? 0),
    flash: Number((el('flash') as HTMLInputElement)?.value ?? 0),
    clicks: Object.fromEntries(['play', 'tab', 'use', 'ab0', 'ab1', 'resume', 'mute'].map(id => [id, click(el(id))])),
  };
});
