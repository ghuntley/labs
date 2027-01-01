import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const vis = (e: Element | null) => !!e && e.getClientRects().length > 0;
  const click = (e: Element | null) => {
    if (!e || !vis(e) || (e as HTMLButtonElement).disabled) return undefined;
    const r = e.getBoundingClientRect(), point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    if (point.x < 0 || point.y < 0 || point.x > w.innerWidth || point.y > w.innerHeight) return undefined;
    if (e.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(e as HTMLElement) } };
    return undefined;
  };
  const links = d.querySelectorAll('a[href="/games/bloodcraft/"]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const ready = canvas?.dataset.engine === 'webgl2';
  const s = el('hud')?.dataset || {};
  const n = (k: string) => Number(s[k] ?? 0);
  const ids = ['play', 'cls0', 'cls1', 'cls2', 'cls3', 'reroll', 'openSettings', 'resume', 'quit', 'dlgOk', 'dlgAlt', 'btnChar', 'btnParty', 'btnPause', 'mapBtn', 'muster', 'leaveParty', 'inf1', 'inf2', 'prompt', 'o-captions', 'slot0', 'rise'];
  const sheet = el('sheet');
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'World of Bloodcraft'),
    entry: click(links[0] ?? null),
    onGame: w.location.pathname.startsWith('/games/bloodcraft'),
    ready, error: vis(el('error')),
    screen: d.body?.dataset.screen || '',
    title: vis(el('title')), hud: vis(el('hud')),
    modal: !!(el('pause') as HTMLDialogElement | null)?.open,
    dialog: vis(el('dialog')), dialogTitle: el('dialog')?.querySelector('h3')?.textContent || '',
    panel: vis(sheet) ? sheet!.dataset.panel || '' : '',
    close: click(sheet?.querySelector('.x') ?? null),
    slots: d.querySelectorAll('#bar .slot').length,
    b: Object.fromEntries(ids.map((i) => [i, click(el(i))])),
    cls: n('cls'), lvl: n('lvl'), xp: n('xp'), hp: n('hp'), maxhp: n('maxhp'), ess: n('ess'), ichor: n('ichor'),
    x: n('x'), z: n('z'), target: n('target'), quests: n('quests'), done: n('done'), party: n('party'), peers: n('peers'),
    alive: n('alive'), casts: n('casts'), kills: n('kills'), jumps: n('jumps'), dodges: n('dodges'), accepted: n('accepted'),
    turned: n('turned'), infused: n('infused'), pacts: n('pacts'), looted: n('looted'),
    frames: d.querySelectorAll('#party .pm').length,
    boss: vis(el('bossBar')),
  };
});
