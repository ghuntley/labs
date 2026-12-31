import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const click = (el: HTMLElement | null) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    if (el.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(el) } };
  };
  const lantern = !!d.getElementById('mute');
  const button = d.getElementById(lantern ? 'mute' : 'sound');
  const pressed = button?.getAttribute('aria-pressed');
  const muted = pressed === String(lantern);
  const track = d.getElementById('track');
  const music = track?.getAttribute('aria-pressed') === 'true';
  const settings = d.getElementById('set-sound');
  const screen = d.body?.dataset.screen;
  return {
    ready: !!(lantern ? screen : d.querySelector('#scene[data-engine], #sound svg.icon')),
    modal: !!d.querySelector('dialog[open]'),
    screen, lantern, muted, music, width: w.innerWidth,
    playing: d.body?.dataset.audio === 'true',
    labelled: (pressed === 'true' || pressed === 'false') && button?.ariaLabel === (muted ? 'Unmute sound' : 'Mute sound'),
    synced: (!settings || settings.getAttribute('aria-pressed') === pressed) &&
      (!lantern || music === d.querySelector<HTMLInputElement>('#music')?.checked),
    toggle: click(button), track: click(track), start: click(d.getElementById('solo') ?? d.getElementById('play')),
  };
});
