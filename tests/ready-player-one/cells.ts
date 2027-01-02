import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/ready-player-one/');
  const links = d.querySelectorAll('a[href="/games/ready-player-one/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'solo', 'chapters', 'settings', 'help', 'pause', 'resume', 'quit', 'skipstep', 'unstuck', 'settings2', 'o-muted', 'o-auto', 't-next', 't-skip', 't-auto', 'cgo', 'croam', 'ago', 'askip', 'aleave', 'pclose', 'qgo', 'prompt', 'net']) clicks[id] = click(el(id));
  const all = (s: string) => (here ? [...d.querySelectorAll(s)].map(click).filter(Boolean) : []);
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #quick button, .icon, #talkctl button, #askopts button, #card button, #aover button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  const open = ['talk', 'ask', 'card', 'arcade', 'panel'].filter(shown);
  // HUD text and dialogue belong along the edges, never across the middle of the view.
  const W = w.innerWidth, H = w.innerHeight;
  const centred = here && shown('hud') ? ['hero', 'quest', 'topright', 'boss', 'focus', 'banner', 'death', 'caption', 'hint', 'warn', 'channel', 'prompt', 'actionbar', 'extras', 'toasts', 'talkbox', 'talkctl'].filter(id => {
    const e = el(id); if (!e || !e.getClientRects().length || !e.textContent?.trim() && id !== 'actionbar') return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.right > W * 0.4 && r.left < W * 0.6 && r.bottom > H * 0.42 && r.top < H * 0.58;
  }) : [];
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Ready Player One'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    playing: h.zone !== undefined,
    panels: ['title', 'pausemenu'].filter(shown),
    hud: shown('hud'), open, modal: h.modal ?? '',
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small, centred,
    chapters: all('#chlist [data-do]').slice(0, 5), visit: body.visit === '1', quitLabel: text('quit'),
    showAll: click(here && d.querySelector('#chall[aria-pressed=false]')), goVisit: all('#chlist [data-do=visit]')[0],
    chapterTag: text('qch'), pauseNote: text('pausenote'), playLabel: text('playlabel'),
    answers: all('#askopts button'), right: click(here && d.querySelector('#askopts [data-ok]')),
    tabs: all('#ptabs button'), items: all('#pbody [data-do]').slice(0, 6), perks: all('#cperklist button'), quick: all('#quick button'), menu: all('[data-open]'),
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    zone: h.zone ?? '', seen: (h.seen ?? '').split(' '), ch: n('ch'), st: n('st'), done: n('done'), lvl: n('lvl'), shownLvl: Number(text('lvl')),
    hp: n('hp'), maxhp: n('maxhp'), shownHp: text('hpv'), cr: n('cr'), score: n('score'), peers: n('peers'), kills: n('kills'), x: n('x'), z: n('z'),
    line: text('line'), who: el('talk')?.dataset.who ?? '', ask: text('askq'), opts: el('askopts')?.children.length ?? 0,
    card: Number(el('card')?.dataset.ch ?? -1), phase: el('arcade')?.dataset.phase ?? '', panel: el('panel')?.dataset.id ?? '', panelRows: el('pbody')?.children.length ?? 0,
    quest: text('qtitle'), goal: text('qtext'), net: text('net'), record: text('record'),
    runs: Number(body.runs ?? 0),
  };
});
