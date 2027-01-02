// Abstract input. Devices and the autopilot write here; gameplay reads actions only.
export const ACTIONS = ['jump', 'attack', 'heavy', 'dodge', 'special', 'grab', 'use', 'sprint', 'sneak', 'skip'];
export const BINDINGS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space'], attack: ['KeyJ', 'Mouse0'], heavy: ['KeyK', 'Mouse2'], dodge: ['KeyC', 'KeyL'], special: ['KeyQ', 'KeyI'], grab: ['KeyF'],
  use: ['KeyE', 'Enter'], sprint: ['ShiftLeft', 'ShiftRight'], sneak: ['KeyZ'], skip: ['KeyX'],
};
export const PAD = { jump: 0, dodge: 1, attack: 2, use: 3, grab: 4, heavy: 5, special: 7, sprint: 10, sneak: 6, skip: 3 };
export const LABELS = { jump: 'Jump', attack: 'Attack', heavy: 'Heavy attack', dodge: 'Dodge', special: 'Special move', grab: 'Grab / throw', use: 'Use', sprint: 'Run', sneak: 'Sneak', skip: 'Skip scene' };
export const SHORT = { jump: 'Jump', attack: 'Hit', heavy: 'Smash', dodge: 'Dodge', special: 'Power', grab: 'Grab', use: 'Use', sprint: 'Run', sneak: 'Sneak', skip: 'Skip' };

export class Input {
  constructor() { this.clear(); this.device = 'keys'; this.assist = false; }
  clear() { this.mx = 0; this.my = 0; this.lookX = 0; this.lookY = 0; this.down = {}; this.hit = {}; this.up = {}; this.held = {}; this.choice = -1; this.any = false; this.ax = 0; this.ay = 0; this.pointing = false; }
  press(a) { if (!this.down[a]) { this.hit[a] = true; this.held[a] = 0; this.any = true; } this.down[a] = true; }
  release(a) { if (this.down[a]) this.up[a] = true; this.down[a] = false; }
  tap(a) { this.hit[a] = true; this.up[a] = true; this.any = true; }
  consume(a) { const h = !!this.hit[a]; this.hit[a] = false; return h; }
  // Virtual cursor ax, ay in -1..1 (right, up). A free mouse or a dragging finger sets it directly.
  steer(dt, k = 1.6) {
    const c = v => Math.max(-1, Math.min(1, v));
    if (!this.pointing) { this.ax += this.lookX * 2; this.ay -= this.lookY * 2; }
    this.ax = c(this.ax + this.mx * k * dt); this.ay = c(this.ay + this.my * k * dt);
  }
  endStep(dt) { for (const a in this.down) if (this.down[a]) this.held[a] = (this.held[a] || 0) + dt; this.hit = {}; this.up = {}; this.lookX = this.lookY = 0; this.choice = -1; this.any = false; }
  label(a) { return this.namer?.(a) || (a === 'move' ? 'WASD' : (BINDINGS[a]?.[0] || a).replace(/^(Key|Digit)/, '')); }
}
