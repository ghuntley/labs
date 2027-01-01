// Cameras for the title and the shop, and the little scene behind the menu.
import { Game } from './sim.js';
import { Pilot, Angler } from './bot.js';
import { blankSave } from './save.js';
import * as I from './island.js';

const HOME = { x: -3, z: 20 };

export function attract(seed = 11) {
  const save = blankSave(); save.u = [2, 2, 2, 2, 2, 2]; save.g = 7; save.w = 2;
  const game = new Game({ seed, save, at: { ...HOME, yaw: 0 }, god: true, skipIntro: true, noTide: true });
  game.force = ['tang', 'parrot', 'tuna', 'puffer', 'mahi', 'lion', 'cuda', 'crab', 'snapper', 'eel'].map((id, i) => ({ id, hostile: i % 3 !== 2, golden: false, size: 1.1 }));
  game.rollHostile = () => game.R() < 0.65;
  const pilot = new Pilot({ shop: false, home: HOME, yaw: 0.1, charge: 0.6, skill: 0.6, turn: 5, help: false, still: true, noDodge: true });
  const npcs = [new Angler(game, 0, { passive: true }), new Angler(game, 1, { passive: true })];
  // start mid-reel so something happens soon
  for (let i = 0; i < 60 * 4; i++) { game.step(1 / 60, pilot.drive(game, 1 / 60)); npcs.forEach(n => n.step(1 / 60)); game.events.length = 0; }
  return { game, npcs, pilot };
}

// A slow drift along the waterline, looking back at the cove.
export function titleCam(t, aspect) {
  const a = Math.sin(t * 0.07) * 0.25;
  const cx = HOME.x, cz = HOME.z + 1, r = 9.5;
  const ang = 0.75 + a;
  const eye = [cx + Math.sin(ang) * r, 2.3 + Math.sin(t * 0.11) * 0.3, cz + Math.cos(ang) * r];
  // push the subject right of the menu on wide screens, above it on tall ones
  const wide = aspect > 1.1, side = wide ? 3.4 : 0;
  const rx = Math.cos(ang), rz = -Math.sin(ang);
  return { eye, at: [cx - rx * side, wide ? 1.9 : -2.6, cz - rz * side], fov: wide ? 55 : 70, shake: 0 };
}

export function shopCam(t, aspect) {
  const wide = aspect > 1.1, y = I.height(I.SHOP.x, I.SHOP.z);
  const sway = Math.sin(t * 0.4) * 0.12;
  // local +x is screen right when facing the counter
  const [ex, ez] = I.shopPt((wide ? 0.9 : 0) + sway, wide ? 4.3 : 4.6);
  const [ax, az] = I.shopPt(wide ? 1.75 : 0, 0.3);
  return { eye: [ex, y + 1.85, ez], at: [ax, y + (wide ? 1.55 : 0.2), az], fov: wide ? 50 : 62, shake: 0 };
}
