// One frame of player intent, whatever the device.
// x right, y forward. lx, ly: look change in radians this step. ax, ay: pointer in -1..1 (ay up).
// Buttons: a act, b dodge/alt, c special, n next. pick: index chosen from a list, or -1.
export const BUTTONS = ['a', 'b', 'c', 'n'];
export class Input {
  constructor() { this.x = 0; this.y = 0; this.lx = 0; this.ly = 0; this.ax = 0; this.ay = 0; this.down = {}; this.hit = {}; this.up = {}; this.age = {}; this.pick = -1; this.tap = null; this.device = 'keys'; this.pointer = false; this.clear(); }
  clear() { this.x = this.y = this.lx = this.ly = 0; for (const b of BUTTONS) { this.down[b] = this.hit[b] = this.up[b] = false; this.age[b] = 9; } this.pick = -1; this.tap = null; this.drag = null; }
  // Feed raw state: { x, y, lx, ly, ax, ay, down:{a,b,c,n}, hit:{...}, pick, tap:{x,y} }
  feed(r, dt) {
    this.x = r.x || 0; this.y = r.y || 0; this.lx = r.lx || 0; this.ly = r.ly || 0;
    if (r.ax !== undefined) { this.ax = r.ax; this.ay = r.ay; }
    this.pointer = !!r.pointer; if (r.device) this.device = r.device;
    for (const b of BUTTONS) {
      const d = !!r.down?.[b], h = !!r.hit?.[b] || (d && !this.down[b]);
      this.up[b] = !d && this.down[b]; this.down[b] = d; this.hit[b] = h; this.age[b] = h ? 0 : this.age[b] + dt;
    }
    this.pick = r.pick ?? -1; this.tap = r.tap || null; this.drag = r.drag || null;
  }
  // Consume a press, allowing for one made slightly early.
  take(b = 'a', buffer = 0) { if (this.hit[b] || (buffer && this.age[b] <= buffer)) { this.hit[b] = false; this.age[b] = 9; return true; } return false; }
  get any() { return this.hit.a || this.hit.n; }
  // For bots.
  press(b = 'a') { this.hit[b] = true; this.age[b] = 0; }
}
