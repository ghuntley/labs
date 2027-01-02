// Placeholder link to the live worlds.
export const MODE = 'crew-v1', LIVE = 'fives-v1';
export class Link {
  constructor(on = {}) { this.on = on; this.peers = new Map(); this.status = 'off'; this.live = false; this.client = null; }
  setClient(c) { this.client = c; }
  attach() {} leave() {} update() {} here() { return []; } deed() {} cleared() {} aid() { return false; }
}
