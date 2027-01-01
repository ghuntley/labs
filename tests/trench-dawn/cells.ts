import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const click = (n: Element | null | undefined) => {
    if (!n || !n.getClientRects().length) return null;
    const r = n.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return n.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { fingerprint: getFingerprint(n), point } } : null;
  };
  const ds = d.body?.dataset ?? {};
  const num = (k: string) => Number(ds[k] ?? 0);
  const links = d.querySelectorAll('a[href="/games/trench-dawn/"]');
  const ids = ['play', 'solo', 'help', 'book', 'again', 'home', 'pause', 'resume', 'restart', 'quit', 'settings', 'mute', 'pauseHelp', 'pauseSettings', 'bReload', 'bFlare', 'bMask', 'bStance', 'bNotes'];
  const open = Array.from(d.querySelectorAll('dialog[open]')).pop();
  const stage = el('game'), canvas = el('view') as HTMLCanvasElement | null;
  const acts = Array.from(d.querySelectorAll<HTMLElement>('#acts button'));
  const faces = Array.from(d.querySelectorAll<HTMLElement>('#compass button'));
  const controls = Array.from(d.querySelectorAll<HTMLElement>('#bar button, #compass button, #kitRow button, #acts button, #moves button')).filter(b => b.getClientRects().length);
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' || (links.length === 1 && links[0].textContent === 'Until First Light'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: ds.screen ?? '',
    ready: w.location.pathname === '/games/trench-dawn/' && !!ds.screen && ds.screen !== 'loading' && ds.screen !== 'error',
    inWatch: ds.mode !== undefined,
    mode: ds.mode ?? '', net: ds.net ?? '', face: ds.face ?? '', voice: ds.voice ?? '', act: ds.act ?? '', gas: ds.gas ?? '', result: ds.result ?? '', clock: ds.clock ?? '',
    peers: num('peers'), min: num('min'), up: num('up'), hp: num('hp'), morale: num('morale'), officer: num('officer'), water: num('water'),
    ammo: num('ammo'), flares: num('flares'), mask: num('mask'), out: num('out'), raid: num('raid'), score: num('score'), clues: num('clues'), known: num('known'),
    best: num('best'), watches: num('watches'), runs: num('runs'),
    panels: ['title', 'over', 'hud'].filter(shown).join(','),
    pauseShown: shown('pause'),
    modal: open?.id ?? '',
    final: Number(el('finalScore')?.dataset.v ?? -1),
    paras: d.querySelectorAll('#story p').length,
    parts: d.querySelectorAll('#parts li').length,
    fates: d.querySelectorAll('#fates li').length,
    record: el('record')?.textContent ?? '',
    shownAmmo: Number(el('ammoN')?.textContent ?? -1),
    loaded: d.querySelectorAll('#mag svg:not(.spent)').length,
    current: faces.filter(b => b.getAttribute('aria-current') === 'true').map(b => b.dataset.face).join(','),
    posts: d.querySelectorAll('#flank .post:not(:empty)').length,
    acts: acts.length,
    subs: d.querySelectorAll('#subs .line:not(.out)').length,
    moving: shown('moves'), compass: shown('compass'),
    drawn: !!canvas && canvas.width > 50 && canvas.height > 50,
    locked: !!stage && w.getComputedStyle(stage).touchAction === 'none' && w.getComputedStyle(stage).userSelect === 'none',
    small: controls.filter(b => b.offsetWidth < 44 || b.offsetHeight < 44).length,
    online: !!el('labs-open'),
    c: Object.fromEntries(ids.map(id => [id, click(el(id))])),
    f: Object.fromEntries(faces.map(b => [b.dataset.face, click(b)])),
    first: click(acts.find(b => b.getAttribute('aria-disabled') === 'false')),
    talk: click(acts.find(b => b.dataset.id === 'talk')),
    done: click(open?.querySelector('[data-close], #labs-close')),
  };
});
