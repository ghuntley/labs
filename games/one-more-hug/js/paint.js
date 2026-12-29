import { T } from './tuning.js';

export const ink = '#271d42';
export const cream = '#ffedc7';
export const gold = '#ffda70';
export const heart = 'M0 18C-38 -3 -12 -27 0 -12C12 -27 38 -3 0 18Z';
export const star = 'M-4 -16Q0 -24 4 -16L8 -9L16 -8Q25 -7 18 0L12 6L13 14Q15 23 7 18L0 14L-7 18Q-15 23 -13 14L-12 6L-18 0Q-25 -7 -16 -8L-8 -9Z';
export const glint = 'M0 -18Q2 -2 12 0Q2 2 0 18Q-2 2 -12 0Q-2 -2 0 -18Z';

// All coordinates are in illustration units. Only raster size depends on DPR.
export class Paint {
  constructor(canvas) { this.c = canvas.getContext('2d'); }
  size(w, h, x = 0, y = 0, scale = 1, limit = T.maxDpr) {
    const { c } = this;
    const dpr = Math.min(limit, devicePixelRatio, Math.sqrt(T.maxPixels / (w * h)));
    c.canvas.width = Math.round(w * dpr);
    c.canvas.height = Math.round(h * dpr);
    c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * x, dpr * y);
    c.lineCap = c.lineJoin = 'round';
  }
  clear() {
    const { c } = this;
    c.save(); c.resetTransform(); c.clearRect(0, 0, c.canvas.width, c.canvas.height); c.restore();
  }
  begin(x, y, angle = 0, sx = 1, sy = sx) {
    this.c.save(); this.c.translate(x, y); this.c.rotate(angle); this.c.scale(sx, sy);
  }
  end() { this.c.restore(); }
  grad(y1, y2, ...stops) {
    const g = this.c.createLinearGradient(0, y1, 0, y2);
    stops.forEach((v, i) => g.addColorStop(i / (stops.length - 1), v));
    return g;
  }
  glow(x, y, r, color) {
    const g = this.c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + '00');
    this.oval(x, y, r, r, g);
  }
  paint(path, fill, stroke, width) {
    const c = this.c;
    if (fill) { c.fillStyle = fill; c.fill(path); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(path); }
  }
  path(d, fill, stroke, width = 5) { this.paint(new Path2D(d), fill, stroke, width); }
  line(d, stroke, width = 5) { this.path(d, null, stroke, width); }
  oval(x, y, rx, ry, fill, stroke, width = 5, angle = 0) {
    const p = new Path2D(); p.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    this.paint(p, fill, stroke, width);
  }
  box(x, y, w, h, r, fill, stroke, width = 5) {
    const p = new Path2D(); p.roundRect(x, y, w, h, r);
    this.paint(p, fill, stroke, width);
  }
  stamp(d, x, y, scale, fill, angle = 0, stroke, width) {
    this.begin(x, y, angle, scale); this.path(d, fill, stroke, width); this.end();
  }
}
