import { extract } from '@antithesishq/bombadil';

export const panel = extract(({ document: d }) => ({
  ready: !!d.querySelector('#labs-open'),
  open: !!d.querySelector('#labs-panel[open]'),
  progress: !!d.querySelector('#labs-checkpoints:not([hidden])'),
  devices: !!d.querySelector('#labs-devices[open]'),
  focus: d.activeElement?.matches('#labs-devices summary') ? 'summary' : d.activeElement?.id,
  length: d.querySelector<HTMLInputElement>('#labs-code')?.value.length ?? 0,
}));
