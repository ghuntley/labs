import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d }) => {
  const el = (id: string) => d.getElementById(id);
  const text = (id: string) => el(id)?.textContent ?? '';
  const visible = (id: string) => !!el(id)?.getClientRects().length;
  const clicks = Object.fromEntries(Array.from(d.querySelectorAll<HTMLElement>(
    '#btn-help, #reduce-motion, #close-guide, #btn-play, #btn-go-pad, #btn-pump, #btn-launch, #btn-speed, #btn-steer-l, #btn-res-pad'
  )).flatMap(button => {
    const { x, y, width, height } = button.getBoundingClientRect();
    const point = { x: x + width / 2, y: y + height / 2 };
    if (!width || button.matches(':disabled') || !button.contains(d.elementFromPoint(point.x, point.y))) return [];
    return [[button.id, { Click: { fingerprint: getFingerprint(button), point } }]];
  }));
  const targets = d.querySelectorAll('#pad-ui [data-game-controls] button, #flight-ui [data-game-controls] button, #btn-stage');
  return {
    clicks, screen: d.body?.dataset.screen, focus: d.activeElement?.id,
    ready: !!d.querySelector('#labs-open, .labs-offline'), guide: visible('guide'),
    reduced: !!(el('reduce-motion') as HTMLInputElement)?.checked,
    still: d.body?.classList.contains('reduced-motion'), flash: Number(el('fx-flash')?.style.opacity),
    water: visible('pad-water-panel'), psi: parseInt(text('psi-val')),
    canLaunch: el('btn-launch')?.matches(':enabled'), green: el('psi-advice')?.classList.contains('ready'),
    flight: visible('flight-ui'), phase: text('f-phase'), warp: text('btn-speed'),
    held: d.querySelectorAll('.steering .held').length,
    map: el('trajectory')?.getAttribute('aria-label') ?? '',
    results: visible('results-modal'), peak: parseFloat(text('res-alt')),
    thumbSized: Array.from(targets).every(b => {
      const { width, height } = b.getBoundingClientRect();
      return !width || (width >= 44 && height >= 44);
    }),
  };
});
