import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect(), point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/slaughterhouse-five/');
  const links = d.querySelectorAll('a[href="/games/slaughterhouse-five/"]');
  const body = ((here && d.body?.dataset) || {}) as DOMStringMap;
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'coop', 'm-live', 'm-solo', 'settings', 'help', 'back', 'chapgo', 'pause', 'resume', 'restart', 'skiptask', 'skipmoment', 'log', 'quit', 'tochapters', 'rgo', 'rquit', 'next', 'prompt', 'unstuck', 'emote', 'o-muted', 'o-assist', 'ehome', 'echapters']) clicks[id] = click(el(id));
    clicks.chapter = click(d.querySelector('[data-ch="4"]'));
    clicks.moment = click(d.querySelector('#momlist button'));
    clicks.whyme = click(d.querySelector('[data-m="whyme"]'));
    clicks.choice = click(d.querySelector('#choices button'));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.stack button, .seg button, #pause, [data-close], #prompt, #next')].filter(b => b.offsetWidth > 0 && (b.offsetHeight < 43 || b.offsetWidth < 43)).length : 0;
  // Text over the scene belongs along the edges.
  const W = w.innerWidth, H = w.innerHeight, middle: string[] = [];
  if (here && shown('hud') && !shown('result')) {
    const walk = d.createTreeWalker(el('hud')!, 4);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const p = n.parentElement; if (!n.textContent?.trim() || !p || !p.getClientRects().length || p.closest('#result')) continue;
      const r = d.createRange(); r.selectNodeContents(n);
      for (const b of r.getClientRects()) if (b.width && b.right > W * 0.3 && b.left < W * 0.7 && b.bottom > H * 0.38 && b.top < H * 0.58) { middle.push(n.textContent.slice(0, 40)); break; }
    }
  }
  return {
    middle,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Slaughterhouse-Five'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: body.screen ?? '',
    ready: here && !!body.screen && !['loading', 'error'].includes(body.screen),
    panels: ['title', 'select', 'pausemenu', 'ending'].filter(shown),
    hud: shown('hud'), result: shown('result'), sub: shown('sub'), coop: shown('clockbar'), choices: shown('choices') ? el('choices')!.children.length : 0,
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: el('chaplist')?.children.length ?? 0, picked: d.querySelectorAll('#chaplist [aria-current="true"]').length, moments: el('momlist')?.children.length ?? 0,
    company: d.querySelectorAll('.seg [aria-checked="true"]').length,
    score: Number(body.score ?? 0), shownScore: Number(text('hscore').replaceAll(',', '')),
    moment: body.moment ?? '', phase: body.phase ?? '', task: body.task ?? '', peers: Number(body.peers ?? 0),
    year: text('hyear'), place: text('hplace'), goal: text('goaltext'), net: text('net'), line: text('subtext'),
    final: Number(el('result')?.dataset.score ?? 0), kicker: text('rkicker'),
    runs: Number(body.runs ?? 0), cleared: Number(body.cleared ?? 0),
  };
});
