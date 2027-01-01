import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (e: Element | null) => !!e && e.getClientRects().length > 0;
  const text = (id: string) => el(id)?.textContent ?? '';
  const clickAt = (e: Element, x: number, y: number) => {
    const hit = d.elementFromPoint(x, y);
    if (hit && (e === hit || e.contains(hit))) return { Click: { point: { x, y }, fingerprint: getFingerprint(e as HTMLElement) } };
  };
  const click = (e: Element | null | undefined) => {
    if (!e || !shown(e) || (e as HTMLButtonElement).disabled) return;
    const r = e.getBoundingClientRect();
    return clickAt(e, r.x + r.width / 2, r.y + r.height / 2);
  };
  const here = w.location.pathname.startsWith('/games/asi-factory/');
  const links = d.querySelectorAll('a[href="/games/asi-factory/"]');
  const ds = (here ? { ...d.body?.dataset } : {}) as Record<string, string>;
  const n = (k: string) => Number(ds[k] ?? 0);
  const canvas = here ? (el('game') as HTMLCanvasElement | null) : null;
  const app = here ? (w as any).__asi : undefined;
  const playing = ds.screen === 'play';

  const b: Record<string, any> = {};
  if (here) {
    for (const id of ['b-play', 'b-new', 'b-help', 'b-settings', 'b-goal', 'goal-head', 'm-power', 'm-research', 'b-surge', 'b-galaxy', 'b-concord', 'b-speed', 'b-menu',
      'b-strike', 'b-undo', 'b-rot', 'b-done', 'b-leave', 'b-skip', 'i-link', 'i-rot', 'i-del', 'm-close', 'm-resume', 'm-quit', 'm-codex', 'm-settings', 'm-yes',
      'm-keep', 'm-again', 'tech-photonics', 'doc-legion', 'g-launch', 'g-all', 'g-lance', 'g-recall', 'c-strike', 'tool-miner', 'tool-smelter', 'tool-fab', 'tool-lab', 'tool-pylon']) b[id] = click(el(id));
    for (const t of ['select', 'belt', 'remove']) b[t] = click(d.querySelector(`[data-tool=${t}]`));
    b.aid = click(d.querySelector('[data-a=aid]'));
    b.anyTech = click(d.querySelector('.tech.open'));
    b.labs = click(d.querySelector('#labs-panel[open] #labs-close'));
  }

  const ground: any[] = [];
  let target: any, free: any, hint = '', settled = true, aiming = false;
  if (playing && canvas && app) {
    const v = app.view, aim = (x: number, y: number) => { const [sx, sy] = v.toScreen(x, y); return clickAt(canvas, sx, sy); };
    const on = (m: any) => {
      for (let j = 0; j < m.s; j++) for (let i = 0; i < m.s; i++) {
        const c = aim(m.x + ((i + (m.s >> 1)) % m.s) + 0.5, m.y + ((j + (m.s >> 1)) % m.s) + 0.5);
        if (c) return c;
      }
    };
    settled = Math.hypot(v.cam.x - v.goal.x, v.cam.y - v.goal.y) < 0.1 && Math.abs(v.cam.z - v.goal.z) < 0.01;
    aiming = !!app.ctl.beltFrom;
    const h = app.hint;
    if (h && h.k !== undefined) { hint = 'place'; target = aim(h.x + 1, h.y + 1); }
    else if (h && h.cells) { hint = 'belt'; target = on(aiming ? h.to || app.sim.core : h.from); }
    for (const [fx, fy] of [[0.5, 0.5], [0.4, 0.6], [0.65, 0.4], [0.55, 0.7], [0.75, 0.55], [0.3, 0.65]]) { const c = clickAt(canvas, w.innerWidth * fx, w.innerHeight * fy); if (c) ground.push(c); }
    if (app.mode === 'factory') {
      for (const m of app.sim.list.slice(0, 4)) { const c = on(m); if (c) ground.push(c); }
      if (typeof app.ctl.tool === 'number' && !h) {
        search: for (let r = 4; r < 11; r++) for (let a = 0; a < 24; a++) {
          const x = Math.round(31 + Math.cos(a / 3.8) * r), y = Math.round(31 + Math.sin(a / 3.8) * r);
          if (!app.sim.check(app.ctl.tool, x, y) && app.sim.covered(x, y, 2) && (free = aim(x + 1, y + 1))) break search;
        }
      }
    } else for (let i = 0; i < 16; i += 2) { const [x, y] = app.gview.pos(i); const c = clickAt(canvas, x, y); if (c) ground.push(c); }
  }
  const small = playing ? Array.from(d.querySelectorAll<HTMLElement>('#sys button, #dock button, #meters button, #b-goal, #place-btns button, #g-panel button'))
    .filter((e) => shown(e) && (e.offsetHeight < 40 || e.offsetWidth < 40)).map((e) => e.id || e.className) : [];
  const card = d.querySelector('#labs-panel[open]');
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Mindforge'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    ready: ds.ready === '1',
    failed: here && /went wrong/.test(text('boot')),
    screen: ds.screen ?? '',
    views: here ? ['title', 'hud', 'galaxy', 'cine'].filter((id) => el(id) && !el(id)!.hidden).join() : '',
    locked: !!canvas && canvas.width > 0 && w.getComputedStyle(canvas).touchAction === 'none',
    modal: card ? 'labs' : ds.modal ?? '',
    modalShown: here && !!el('modal') && !el('modal')!.hidden,
    b, ground, target, free, hint, settled, aiming, small,
    mode: ds.mode ?? '', tool: ds.tool ?? '', sel: ds.sel ?? '', step: ds.step ?? '', research: ds.research ?? '', siege: ds.siege ?? '',
    era: n('era'), techs: n('techs'), built: n('built'), belts: n('belts'), held: n('held'), plate: n('plate'), fleets: n('fleets'),
    speed: n('speed'), won: n('won'), power: n('power'), peers: n('peers'), allies: n('allies'), aidout: n('aidout'), min: n('mins'),
    live: ds.live === 'true',
    placing: here && !el('placing')?.hidden, inspecting: here && !el('inspect')?.hidden, siegeShown: here && !el('siege')?.hidden,
    pressed: d.querySelectorAll('#dock button.sel').length,
    tools: el('build')?.children.length ?? 0,
    stock: Array.from(d.querySelectorAll('#stock b')).map((s) => s.textContent ?? ''),
    gcount: text('g-count'), speedText: text('speed-txt'), goal: text('goal-title'), res: text('res-txt'),
    playLabel: text('play-label'), career: text('career'),
    stats: d.querySelectorAll('#card .stats > div').length,
    techCards: d.querySelectorAll('#card .tech').length,
    peerRows: d.querySelectorAll('#card .peer').length,
    toasts: el('toasts')?.children.length ?? 0,
  };
});
