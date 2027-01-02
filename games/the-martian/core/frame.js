// Layout arithmetic shared by the HUD and the camera.

// wide: desktop and landscape tablets. short: landscape phones. tall: anything upright.
export const shapeOf = (w, h) => (h > w * 1.05 ? 'tall' : h < 560 || w < 760 ? 'short' : 'wide');

// Where to put the subject so that it sits in the free rectangle [l, t, r, b].
// x and y are offsets from the centre in fractions of the screen; k < 1 moves only part of the way.
export function framing(W, H, [l, t, r, b], k = 1) {
  const fw = Math.max(1, r - l), fh = Math.max(1, b - t);
  const x = ((l + r) / 2 / W - 0.5) * k, y = ((t + b) / 2 / H - 0.5) * k;
  // ease back a little when a panel leaves a narrow window
  const room = Math.min(fw / W, fh / H);
  return { x, y, zoom: k === 1 && room < 0.75 ? Math.min(1, Math.max(0.78, 0.78 + (room - 0.4) * 0.63)) : 1 };
}
