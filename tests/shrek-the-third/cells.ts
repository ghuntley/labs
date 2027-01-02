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
  const here = w.location.pathname.startsWith('/games/shrek-the-third/');
  const links = d.querySelectorAll('a[href="/games/shrek-the-third/"]');
  const body = ((here && d.body?.dataset) || {}) as DOMStringMap, h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'together', 'settings', 'help', 'credits', 'back', 'pause', 'resume', 'restart', 'skipscene', 'quit', 'retry', 'next', 'again', 'start-ch', 'resume-ch', 'brawl', 'rush', 'psettings', 'emote']) clicks[id] = click(el(id));
    clicks.card = click(d.querySelector('[data-ch="frog-king"]'));
    clicks.card1 = click(d.querySelector('[data-ch="dinner-theatre"]'));
    clicks.scene = click(d.querySelector('#panel .list button:last-child'));
    clicks.scene1 = click(d.querySelector('#panel .list button'));
    clicks.choice = click(d.querySelector('#choices button'));
    clicks.mode = click(d.querySelector('[data-mode="gallop"]'));
    clicks.hero = click(d.querySelector('.pick button:nth-child(2)'));
    clicks.tab = click(d.querySelector('.tabs button:nth-child(3)'));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('#panel button, #pause, #skip, #choices button')].filter(b => {
    return b.offsetWidth > 0 && (b.offsetHeight < 43 || b.offsetWidth < 43); // layout size, unaffected by entrance animations
  }).length : 0;
  // Words of play that stray into the middle of the screen.
  const W = w.innerWidth, H = w.innerHeight;
  const centred = here && body.screen === 'play' ? [...d.querySelectorAll('#hud .stack > *')].filter(e => {
    if (!e.getClientRects().length || !e.textContent) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.left < W * 0.62 && r.right > W * 0.38 && r.top < H * 0.62 && r.bottom > H * 0.38;
  }).length : 0;
  return {
    centred, small, clicks,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Shrek the Third'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: body.screen ?? '', ready: !!body.screen && body.screen !== 'boot' && body.screen !== 'loading' && body.screen !== 'error',
    menu: shown('menu'), hud: shown('hud'), loading: shown('loading'),
    dialog: !!dialog, close: click(dialog?.querySelector('[data-close], #labs-close')),
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    cards: d.querySelectorAll('#panel [data-ch]').length, now: d.querySelectorAll('#panel .card.now').length,
    heroes: d.querySelectorAll('.pick [aria-pressed="true"]').length, buttons: d.querySelectorAll('#panel button').length,
    ch: body.ch ?? '', beat: Number(body.beat ?? 0), ctrl: body.ctrl ?? '', task: body.task ?? '', act: body.act ?? '', net: body.net ?? '',
    peers: Number(body.peers ?? 0), seen: Number(body.seen ?? 0), stars: Number(body.stars ?? 0), done: body.done ?? '',
    faults: Number(body.faults ?? 0), figs: Number(body.figs ?? 0), lips: body.lips ? Number(body.lips) : 0,
    score: Number(h.score ?? 0), shownScore: Number(text('score').replaceAll(',', '')), hp: h.hp === undefined || h.hp === '' ? 100 : Number(h.hp),
    where: text('where'), sub: shown('sub'), line: el('sub')?.lastElementChild?.textContent ?? '', choices: shown('choices'), options: d.querySelectorAll('#choices button').length,
    prompt: shown('prompt'), qte: shown('qte'), heading: d.querySelector('#panel h1, #panel h2')?.textContent ?? '',
  };
});
