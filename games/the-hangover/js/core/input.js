// Device-free input. Keyboard, pad, touch and the autopilot all write here.
//   use   interact, confirm, advance dialogue
//   alt   second action (hit in blackjack, horn while driving, ...)
//   back  third action or cancel (stand, handbrake, dodge)
//   swap  take over the next friend
//   clue  use the current friend's knack
//   run   hurry
//   board open the case board
//   cheer back up friends online
export const ACTIONS = ['use', 'alt', 'back', 'swap', 'clue', 'run', 'board', 'skip', 'cheer'];
export const KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  use: ['KeyE', 'Space', 'Enter'], alt: ['KeyF'], back: ['KeyC', 'KeyX'], swap: ['KeyQ', 'Tab'], clue: ['KeyR'],
  run: ['ShiftLeft', 'ShiftRight'], board: ['KeyB', 'KeyJ'], skip: ['KeyV'], cheer: ['KeyG'], turnL: ['KeyZ'], turnR: ['KeyN'],
};
export const PAD = { use: 0, back: 1, alt: 2, swap: 3, clue: 4, run: 7, board: 8, skip: 5, cheer: 6 };
export const ACTION_NAMES = { up: 'Forward', down: 'Back', left: 'Left', right: 'Right', use: 'Use', alt: 'Second action', back: 'Third action', swap: 'Switch friend', clue: 'Knack', run: 'Hurry', board: 'Case board', skip: 'Skip scene', cheer: 'Back up friends', turnL: 'Turn camera left', turnR: 'Turn camera right' };

export class Input {
  constructor() { this.device = 'keys'; this.namer = null; this.clear(); }
  clear() {
    this.x = 0; this.y = 0;             // move: x right, y forward, -1..1
    this.lookX = 0; this.lookY = 0;     // camera turn this step, radians
    this.held = {}; this.hit = {}; this.up = {}; this.heldFor = {};
    this.pick = -1;                     // index chosen from a list
    this.point = null;                  // {x, y} in -1..1 (y up) where the player tapped or clicked this step
    this.aim = { x: 0, y: 0, on: false }; // pointer position while it is over the view
  }
  press(a) { if (!this.held[a]) { this.hit[a] = true; this.heldFor[a] = 0; } this.held[a] = true; }
  release(a) { if (this.held[a]) this.up[a] = true; this.held[a] = false; }
  tap(a) { this.hit[a] = true; this.up[a] = true; }
  take(a) { const h = !!this.hit[a]; this.hit[a] = false; return h; }
  end(dt) {
    for (const a in this.held) if (this.held[a]) this.heldFor[a] = (this.heldFor[a] || 0) + dt;
    this.hit = {}; this.up = {}; this.lookX = this.lookY = 0; this.pick = -1; this.point = null;
  }
  // What to call a control on screen.
  label(a) {
    const n = this.namer?.(a); if (n) return n;
    if (a === 'move') return 'WASD';
    return (KEYS[a]?.[0] || a).replace(/^(Key|Digit)/, '').replace('ShiftLeft', 'Shift');
  }
}
