// Device-independent input. Gameplay reads actions, never keys.
export const ACTIONS = ['use', 'jump', 'hit', 'heavy', 'grab', 'dodge', 'roar', 'run', 'sneak', 'skip'];
export const KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  use: ['KeyE', 'Enter'], jump: ['Space'], hit: ['Mouse0', 'KeyJ'], heavy: ['Mouse2', 'KeyK'], grab: ['KeyF', 'KeyL'],
  dodge: ['KeyC', 'KeyQ'], roar: ['KeyR'], run: ['ShiftLeft', 'ShiftRight'], sneak: ['KeyZ', 'ControlLeft'], skip: ['KeyX'],
};
export const PAD = { jump: 0, dodge: 1, hit: 2, use: 3, grab: 4, heavy: 5, sneak: 6, roar: 7, run: 10 };
export const NAMES = { up: 'Forward', down: 'Back', left: 'Left', right: 'Right', move: 'Move', use: 'Use', jump: 'Jump', hit: 'Hit', heavy: 'Big hit', grab: 'Grab / throw', dodge: 'Dodge', roar: 'Roar', run: 'Run', sneak: 'Sneak', skip: 'Skip' };

export class Input {
  constructor() { this.device = 'keys'; this.assist = true; this.clear(); }
  clear() { this.x = 0; this.y = 0; this.lookX = 0; this.lookY = 0; this.held = {}; this.hit = {}; this.up = {}; this.time = {}; this.pick = -1; this.cx = 0; this.cy = 0; this.any = false; }
  press(a) { if (!this.held[a]) { this.hit[a] = true; this.time[a] = 0; this.any = true; } this.held[a] = true; }
  release(a) { if (this.held[a]) this.up[a] = true; this.held[a] = false; }
  tap(a) { this.hit[a] = this.up[a] = this.any = true; }
  take(a) { const h = !!this.hit[a]; this.hit[a] = false; return h; }
  // Cursor in -1..1 (right, up) for aiming activities.
  steer(dt) { const c = v => Math.max(-1, Math.min(1, v)); this.cx = c(this.cx + this.lookX * 2 + this.x * 1.5 * dt); this.cy = c(this.cy - this.lookY * 2 + this.y * 1.5 * dt); }
  end(dt) { for (const a in this.held) if (this.held[a]) this.time[a] = (this.time[a] || 0) + dt; this.hit = {}; this.up = {}; this.lookX = this.lookY = 0; this.pick = -1; this.any = false; }
  label(a) { return this.namer?.(a) || (a === 'move' ? 'WASD' : (KEYS[a]?.[0] || a).replace(/^Key/, '').replace('Mouse0', 'Click').replace('Mouse2', 'Right click')); }
}
