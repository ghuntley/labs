import { atlas, surface, random } from './art.js';
import { breeze, cover, coverRider } from './forest.js';
import { Trail } from './trail.js';
import { effects, timing } from './tuning.js';

function grain() {
  const texture = surface(192, 192),
    c = texture.getContext('2d');
  const noise = c.createImageData(192, 192),
    r = random(2536);
  for (let i = 0; i < noise.data.length; i += 4) {
    noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = r() * 255;
    noise.data[i + 3] = 255;
  }
  c.putImageData(noise, 0, 0);
  document.getElementById('grain').style.backgroundImage = `url(${texture.toDataURL()})`;
}
export class Scene {
  constructor() {
    this.bg = document.getElementById('world').getContext('2d', { alpha: false });
    this.fg = document.getElementById('action').getContext('2d');
    this.atlas = atlas();
    grain();
    this.resize();
  }
  resolution(c, dpr) {
    c.canvas.width = Math.round(this.w * dpr);
    c.canvas.height = Math.round(this.h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize() {
    this.w = document.documentElement.clientWidth;
    this.h = document.documentElement.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(1850000 / (this.w * this.h)));
    this.resolution(this.fg, dpr);
    this.resolution(this.bg, dpr);
    this.trailDpr = dpr;
    this.slowSec = 0;
    this.cam = null;
    this.dpr = dpr;
    this.trail = null;
  }
  play(ride, time, dt = 0) {
    if (!this.trail) {
      this.trail = new Trail(this.atlas);
      this.trail.resize(this.w, this.h, this.dpr);
    }
    // Adapt only the moving scenery on high-DPI displays. The skater, steel
    // sparks, lettering and controls stay at their original resolution.
    if (ride.moving && this.trailDpr > 1) {
      this.slowSec = Math.max(0, this.slowSec + (dt > timing.slowDrawSec ? dt : -dt));
      if (this.slowSec >= timing.slowBudgetSec) {
        this.slowSec = 0;
        this.trailDpr = Math.max(1, this.trailDpr * timing.sceneryScaleRatio);
        this.resolution(this.bg, this.trailDpr);
      }
    }
    if (this.cam) this.resolution(this.bg, this.trailDpr);
    this.cam = null;
    this.trail.draw(this.bg, this.fg, ride, ride.rail, time);
  }
  title(time) {
    if (!this.cam) {
      this.resolution(this.bg, this.dpr);
      this.cam = cover(this.bg, this.w, this.h, this.atlas);
    }
    const c = this.fg;
    c.clearRect(0, 0, this.w, this.h);
    coverRider(c, this.cam, effects.reduced ? 0 : time);
    if (!effects.reduced) breeze(c, this.w, this.h, time);
  }
}
