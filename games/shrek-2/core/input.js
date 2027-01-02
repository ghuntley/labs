// Device-independent input. Gameplay reads actions, never keys.
export const ACTIONS = ['jump', 'act', 'special', 'dodge', 'use', 'sprint', 'sneak', 'swap', 'skip'];
export const KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space'], act: ['Mouse0', 'KeyJ', 'KeyF'], special: ['KeyR', 'KeyK', 'Mouse2'], dodge: ['KeyC', 'KeyQ'], use: ['KeyE', 'Enter'],
  sprint: ['ShiftLeft', 'ShiftRight'], sneak: ['KeyZ', 'ControlLeft'], swap: ['Tab', 'KeyX'], skip: ['KeyV'],
  cheer: ['KeyG'], emote: ['KeyT'],
};
export const PAD = { jump: 0, dodge: 1, act: 2, use: 3, special: 5, sprint: 7, sneak: 6, swap: 4, skip: 3, cheer: 12, emote: 13 };
export const ACTION_NAMES = { jump: 'Jump', act: 'Action', special: 'Special', dodge: 'Dodge', use: 'Use', sprint: 'Run', sneak: 'Sneak', swap: 'Switch', skip: 'Skip', cheer: 'Cheer', emote: 'Wave' };

export class Input {
  constructor() { this.device = 'keys'; this.assist = false; this.clear(); }
  clear() { Object.assign(this, { x: 0, y: 0, lookX: 0, lookY: 0, aimX: 0, aimY: 0, down: {}, pressed: {}, released: {}, held: {}, choice: -1, any: false, pointer: null }); }
  press(a) { if (!this.down[a]) { this.pressed[a] = true; this.held[a] = 0; this.any = true; } this.down[a] = true; }
  release(a) { if (this.down[a]) this.released[a] = true; this.down[a] = false; }
  tap(a) { this.pressed[a] = true; this.released[a] = true; this.any = true; }
  take(a) { const p = !!this.pressed[a]; this.pressed[a] = false; return p; }
  // Virtual cursor in -1..1, x right and y up.
  steer(dt, rate = 1.6) { const c = v => Math.max(-1, Math.min(1, v)); this.aimX = c(this.aimX + this.lookX * 2 + this.x * rate * dt); this.aimY = c(this.aimY - this.lookY * 2 + this.y * rate * dt); }
  end(dt) { for (const a in this.down) if (this.down[a]) this.held[a] = (this.held[a] || 0) + dt; this.pressed = {}; this.released = {}; this.lookX = this.lookY = 0; this.choice = -1; this.any = false; }
  label(a) { return this.namer?.(a) || (a === 'move' ? 'WASD' : (KEYS[a]?.find(k => !k.startsWith('Mouse')) || a).replace(/^(Key|Digit)/, '').replace('Left', '')); }
}
