// Live play. Filled in by the lead.
export const BOARDS = {};
export class Online {
  constructor(hooks) { this.hooks = hooks; this.status = 'off'; }
  setClient(c) { this.client = c; }
  join(g, info) {}
  leave() {}
  update(g, dt) {}
  event(e, g) {}
  extras(g) { return {}; }
  emote() {}
  get label() { return ''; }
  modes() { return []; }
}
