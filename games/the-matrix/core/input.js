// Abstract input. Devices and the autopilot write here; gameplay reads actions only.
export const ACTIONS = ['jump', 'attack', 'heavy', 'aim', 'dodge', 'counter', 'interact', 'focus', 'special', 'sprint', 'crouch', 'reload', 'swap', 'skip', 'lock'];
// Default bindings, shown in prompts. KeyboardEvent.code values; mouse buttons as Mouse0..2.
export const BINDINGS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space'], attack: ['Mouse0', 'KeyJ'], heavy: ['KeyK', 'Mouse1'], aim: ['Mouse2'], dodge: ['KeyC', 'AltLeft'], counter: ['KeyF', 'KeyL'],
  interact: ['KeyE', 'Enter'], focus: ['KeyQ'], special: ['KeyR'], sprint: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyZ', 'ControlLeft'], reload: ['KeyX'], swap: ['KeyG', 'Tab'], skip: ['KeyV'], lock: ['KeyT'],
};
export const PAD = { jump: 0, dodge: 1, attack: 2, interact: 3, counter: 4, heavy: 5, aim: 6, focus: 7, sprint: 10, lock: 11, special: 12, reload: 13, crouch: 14, swap: 15, skip: 3 };
export const LABELS = { jump: 'Jump', attack: 'Strike / Fire', heavy: 'Heavy strike', aim: 'Aim', dodge: 'Dodge', counter: 'Counter', interact: 'Interact', focus: 'Bullet time', special: 'Special', sprint: 'Sprint', crouch: 'Crouch', reload: 'Reload', swap: 'Swap weapon', skip: 'Skip', lock: 'Lock on' };

export class Input {
  constructor() { this.mx = 0; this.my = 0; this.lookX = 0; this.lookY = 0; this.down = {}; this.hit = {}; this.up = {}; this.held = {}; this.choice = -1; this.device = 'keys'; this.any = false; this.ax = 0; this.ay = 0; }
  press(a) { if (!this.down[a]) { this.hit[a] = true; this.held[a] = 0; this.any = true; } this.down[a] = true; }
  release(a) { if (this.down[a]) this.up[a] = true; this.down[a] = false; }
  tap(a) { this.hit[a] = true; this.up[a] = true; this.any = true; }
  // Virtual cursor in -1..1 (x right, y up), driven by look or move input. Used by aiming activities.
  steer(dt, k = 1.6) { const c = v => Math.max(-1, Math.min(1, v)); this.ax = c(this.ax + this.lookX * 2 + this.mx * k * dt); this.ay = c(this.ay - this.lookY * 2 + this.my * k * dt); }
  // Called after each simulation step.
  endStep(dt) { for (const a in this.down) if (this.down[a]) this.held[a] = (this.held[a] || 0) + dt; this.hit = {}; this.up = {}; this.lookX = this.lookY = 0; this.choice = -1; this.any = false; }
  clear() { this.mx = this.my = this.lookX = this.lookY = 0; this.down = {}; this.hit = {}; this.up = {}; this.held = {}; this.choice = -1; this.any = false; this.ax = this.ay = 0; }
  // Name of the control bound to an action on the current device, for on-screen hints.
  label(a) { return this.namer?.(a) || (a === 'move' ? 'WASD' : (BINDINGS[a]?.[0] || a).replace(/^(Key|Digit)/, '')); }
  consume(a) { const h = !!this.hit[a]; this.hit[a] = false; return h; }
}
