// Bot-flown wingmen sharing one local World. Used for deterministic capture.
import { Game } from './game.js';
import { Bot } from './bot.js';

export function addWingmen(game, n, names = ['Kestrel', 'Vega', 'Nomad']) {
  const w = game.world;
  w.coop = true;
  w.pilots.get(game.me).coat = 0;
  game.crew = [];
  for (let i = 0; i < n; i++) {
    const id = i + 2, mate = new Game({ seed: 50 + i, god: true });
    const a = (i / Math.max(1, n)) * Math.PI * 2 + 2.4;
    Object.assign(mate.p, { x: game.p.x + Math.cos(a) * 130, y: game.p.y + Math.sin(a) * 110, a: game.p.a, mercy: 0 });
    mate.p.px = mate.p.x; mate.p.py = mate.p.y;
    const led = w.addPilot(id, mate.p.x, mate.p.y);
    led.coat = i + 1;
    mate.attach(w, id);
    mate.lastEv = w.evSeq;
    const peer = { id, name: names[i % names.length], coat: i + 1, x: mate.p.x, y: mate.p.y, a: mate.p.a, flip: 1, bank: 0, alive: true, roll: 0, score: 0 };
    game.peers.set(id, peer);
    game.crew.push({ mate, peer, bot: new Bot(90 + i * 7, { greed: 0.6 + i * 0.3 }) });
  }
  return game.crew;
}

// Step wingmen against the shared world without advancing it twice.
export function stepWingmen(game, dt) {
  const w = game.world;
  for (const { mate, peer, bot } of game.crew || []) {
    const inp = { ...bot.think(mate, dt) };
    bot.input.roll = false;
    // Stay in frame with the lead.
    const dx = game.p.x - mate.p.x, dy = game.p.y - mate.p.y;
    const d = Math.hypot(dx / 1.5, dy);
    if (d > 230) mate.rejoin = true; else if (d < 120) mate.rejoin = false;
    if (mate.rejoin) inp.aim = Math.atan2(dy + game.p.vy * 0.5, dx + game.p.vx * 0.5);
    if (mate.slot) {
      // Hold a formation slot relative to the lead's heading.
      const c = Math.cos(game.p.a), s = Math.sin(game.p.a), [f, l] = mate.slot;
      const tx = game.p.x + c * f - s * l + c * 160, ty = game.p.y + s * f + c * l + s * 160;
      inp.aim = Math.atan2(ty - mate.p.y, tx - mate.p.x);
      if (mate.slotFire !== undefined) inp.fire = mate.slotFire;
      inp.roll = false;
    }
    if (mate.p.alive) mate.fly(dt, inp);
    mate.syncPilot();
    mate.stepBullets(dt);
    for (const b of mate.bullets) b.wing = peer.coat;
    if (mate.p.alive) mate.collide(dt);
    for (const e of w.events) if (e.n > mate.lastEv) { mate.lastEv = e.n; if (e.type === 'rescue' && e.by === peer.id) mate.p.over = 6; }
    mate.fx.length = 0;
    Object.assign(peer, { x: mate.p.x, y: mate.p.y, a: mate.p.a, flip: mate.p.flip, bank: mate.p.bank, alive: mate.p.alive, roll: mate.p.roll, over: mate.p.over > 0, score: w.pilots.get(peer.id).score });
  }
}
