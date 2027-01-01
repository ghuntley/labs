import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (e: Element | null) => !!e && e.getClientRects().length > 0;
  const clickAt = (e: Element, x: number, y: number) => {
    const hit = d.elementFromPoint(x, y);
    if (hit && (e === hit || e.contains(hit))) return { Click: { point: { x, y }, fingerprint: getFingerprint(e as HTMLElement) } };
  };
  const click = (e: Element | null) => {
    if (!e || !shown(e) || (e as HTMLButtonElement).disabled) return;
    const r = e.getBoundingClientRect();
    return clickAt(e, r.x + r.width / 2, r.y + r.height / 2);
  };
  const links = d.querySelectorAll('a[href="/games/rocket-factory/"]');
  links[0]?.scrollIntoView({ block: 'center' });
  const canvas = el('scene') as HTMLCanvasElement | null;
  const screen = d.body?.dataset.screen ?? '';
  const ds = { ...(el('hud')?.dataset ?? {}) } as Record<string, string>;
  const num = (k: string) => Number(ds[k] ?? 0);
  const probe = (w as any).rocketProbe;
  const ids = ['play', 'coop', 'new', 'open-settings', 'open-help', 'g-tool', 'g-auto', 'g-hint', 'g-next', 'g-close', 'g-skip', 'hint', 'boost', 'launch', 'skip',
    'keep', 'replay', 'again', 'btn-menu', 'btn-speed', 'btn-research', 'btn-codex', 'resume', 'm-quit', 'm-settings', 'panel-close', 's-reduced', 's-guide',
    'tool-select', 'tool-remove', 'tool-undo', 'tool-belt', 'tool-drill', 'tool-smelter', 'tool-assembler', 'power', 'yes', 'no'];
  const b: Record<string, any> = {};
  for (const id of ids) b[id] = click(el(id));

  let target: any;
  const ground: any[] = [];
  const lesson = screen === 'play' && probe ? probe.lesson() : null;
  const aim = (p: number[] | undefined, y: number) => {
    if (!p || !canvas) return;
    const s = probe.screen(p[0], p[1], y);
    return clickAt(canvas, s.x, s.y);
  };
  if (lesson) target = lesson.at ? aim(lesson.at, 0) : aim(lesson.to, 0.5);
  if (screen === 'play' && canvas) {
    for (const [fx, fy] of [[0.5, 0.5], [0.4, 0.6], [0.6, 0.45], [0.55, 0.7], [0.35, 0.4], [0.7, 0.6]]) {
      const c = clickAt(canvas, w.innerWidth * fx, w.innerHeight * fy);
      if (c) ground.push(c);
    }
    for (const m of probe?.machines().slice(0, 3) ?? []) { const c = aim([m.x, m.z], 0.5); if (c) ground.push(c); }
  }
  const goals = Array.from(d.querySelectorAll('#goal-list li')).map((li) => [Number(li.querySelector('b')?.textContent), Number(li.querySelector('small')?.textContent?.slice(1))]);
  const stock = Array.from(d.querySelectorAll('#stock .res span')).map((s) => s.textContent ?? '');
  const dialog = d.querySelector('dialog[open]') as HTMLElement | null;
  const small = screen === 'play' ? Array.from(d.querySelectorAll('#hud button')).filter((e) => shown(e)).filter((e) => {
    const r = (e as HTMLElement); return r.offsetWidth < 40 || r.offsetHeight < 40;
  }).map((e) => e.id || e.className) : [];
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Orbital Joyride'),
    entry: click(links[0] ?? null),
    screen,
    views: ['title', 'hud', 'cine', 'results'].filter((id) => shown(el(id))).join(),
    locked: !!canvas && w.getComputedStyle(canvas).touchAction === 'none' && canvas.width > 0,
    dialog: dialog ? dialog.dataset.kind || dialog.id : '',
    b, target, ground, goals, stock, small,
    lesson: lesson?.id ?? '',
    mode: ds.mode ?? '', tool: ds.tool ?? '',
    phase: num('phase'), machines: num('machines'), belts: num('belts'), plates: num('plates'), crew: num('crew'),
    ready: num('ready'), goal: num('goal'), power: num('power'), launches: num('launches'), speed: num('speed'), pending: num('pending'),
    launchShown: shown(el('launch')),
    pressed: d.querySelectorAll('#toolbar-wrap [aria-pressed=true]').length,
    playLabel: el('play-label')?.textContent ?? '',
    stats: d.querySelectorAll('#stats dd').length,
    reduced: !!d.body?.classList.contains('reduced'),
  };
});
