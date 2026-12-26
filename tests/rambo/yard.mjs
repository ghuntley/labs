import { Game } from '../../games/rambo/js/engine.js';
import { SAW } from '../../games/rambo/js/rules.js';
import { PerspectiveCamera, Vector3 } from '../../games/rambo/vendor/three-0.170.0.module.min.js';
import { formats } from '../../games/progress.js';

const none = () => {};
const anchored = { getWorldPosition: () => new Vector3() };
export const rig = () => ({
  root: { visible: true }, pose: none, reset() { this.root.visible = true; },
  flame: anchored, exhaust: anchored, ember: anchored,
});
export const idle = { x: 0, z: 0, dx: 0, dy: 0, shoot: false };

// Drive the real control, damage and replication code without a GPU. Only
// presentation and the transport are replaced, not the combat rules.
export function yard(seat = 1) {
  const log = { events: [], feed: [], sweeps: [], sparks: [], gibs: [], waves: [], send: [] };
  const camera = new PerspectiveCamera();
  camera.position.set(0, 1.3, 2);
  const game = new Game({
    running: true, seat, walls: [], peers: new Map(), time: 0, stride: 0, trauma: 0, smokeTimer: 0, red: 0,
    player: { rig: rig(), w: SAW, k: 0, d: 0, score: 0, f: 0, p: 0, death: null },
    record: { ...formats.rambo.initial }, npcs: { roster: [], update: none },
    input: { sample: () => idle, sampleAim: () => idle, clear: none }, audio: { shot: none, rack: none, splat: none },
    fx: {
      update: none, smoke: none, exhaust: none, eject: none, impact: none,
      spark: (pos, shield) => log.sparks.push(shield), grind: pos => log.sweeps.push(pos),
      wave: a => log.waves.push(a), burst: (...args) => log.gibs.push(args),
    },
    hud: { live: none, mark: none, event: none, feed: msg => log.feed.push(msg) },
    net: { emit: e => log.events.push(e), send: s => log.send.push(s) },
    camera, lamp: { intensity: 0, position: new Vector3() }, follow: none, draw: none,
    lifeStart: none, lifeEnd: none, checkpoint: none,
  });
  game.spawn();
  Object.assign(game.player, { x: 0, z: 0, yaw: 0 });
  return { game, p: game.player, log };
}
