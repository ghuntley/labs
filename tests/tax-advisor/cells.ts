import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (n?: Element | null) => !!n && n.getClientRects().length > 0;
  const click = (node?: Element | null, fx = 0.5, fy = 0.5) => {
    if (!node || !shown(node)) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width * fx, y: r.top + r.height * fy };
    if (node.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(node as HTMLElement) } };
    return undefined;
  };
  const ds = d.body?.dataset ?? {};
  const num = (k: string) => Number(ds[k] ?? 0);
  const links = d.querySelectorAll('a[href="/games/tax-advisor/"]');
  if (['/', '/games/'].includes(w.location.pathname)) links[0]?.scrollIntoView({ block: 'center' });
  const canvas = el('stage') as HTMLCanvasElement | null;
  const screens = ['title', 'clear', 'brief', 'end', 'pause'].filter(id => shown(el(id)));
  const buttons = Array.from(d.querySelectorAll<HTMLElement>('.screen:not([hidden]) button')).filter(shown);
  const sheet = d.querySelector('.screen.top:not([hidden]) .sheet, .screen:not([hidden]) .sheet');
  const box = sheet?.getBoundingClientRect();
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Filing Frenzy'),
    entry: click(links[0]),
    screen: ds.screen && ds.screen !== 'boot' ? ds.screen : '',
    screens,
    overlay: ds.overlay ?? '',
    panel: !!d.querySelector('dialog[open]'),
    phase: ds.phase ?? '',
    score: num('score'), hearts: num('hearts'), cards: num('cards'), shift: num('shift'),
    streak: num('streak'), judged: num('judged'), lookups: num('lookups'), mates: num('mates'),
    fix: ds.fix === 'true', answer: ds.answer ?? '', review: ds.review ?? '',
    seated: ds.seated === 'true', runs: num('runs'),
    locked: !!canvas && canvas.width > 0 && w.getComputedStyle(canvas).touchAction === 'none',
    disclaimer: (d.querySelector('.disclaimer')?.textContent ?? '').includes('not professional tax advice'),
    small: buttons.filter(b => b.offsetHeight < 40 || b.offsetWidth < 40).map(b => b.id || b.textContent),
    fits: !box || (box.left >= -1 && box.right <= w.innerWidth + 1 && box.top >= -1 && box.bottom <= w.innerHeight + 1),
    perks: d.querySelectorAll('#perks .perk').length,
    endTitle: el('endTitle')?.textContent ?? '',
    endScore: Number(el('endScore')?.dataset.value ?? -1),
    calm: d.body?.classList.contains('calm') ?? false,
    shake: Number((el('sShake') as HTMLInputElement | null)?.value ?? 0),
    shakeLocked: !!(el('sShake') as HTMLInputElement | null)?.disabled,
    width: w.innerWidth,
    table: click(canvas, 0.5, 0.4),
    left: click(canvas, 0.12, 0.88),
    right: click(canvas, 0.88, 0.88),
    perk: click(d.querySelector('#perks .perk')),
    clicks: Object.fromEntries(['play', 'start', 'again', 'home', 'resume', 'quit', 'openSettings', 'openBook', 'pauseSettings', 'sCalm'].map(id => [id, click(el(id))])),
  };
});
