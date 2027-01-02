// Captions for sounds that matter, shown when the player asks for them.
import { T } from './tuning.js';
import { wrap, yawTo, dist } from './util.js';

const SAY = {
  phone_ring: 'phone ringing', cell_ring: 'phone ringing', phone_pickup: 'phone picked up', phone_hangup: 'phone hung up', dial: 'dialling', modem: 'modem screeching',
  knock: 'knocking', door_open: 'door opens', door_close: 'door closes', door_kick: 'door kicked in', lock: 'lock clicks', elevator_ding: 'elevator chimes',
  metal_detector: 'metal detector beeps', alarm: 'alarm blaring', thunder: 'thunder', lever: 'lever pulled',
  explosion: 'explosion', explosion_big: 'massive explosion', rumble: 'rumbling', glass_break: 'glass shatters', wall_break: 'wall breaks', crash: 'crash', skid: 'tyres screech',
  pistol: 'gunfire', deagle: 'gunfire', smg: 'gunfire', rifle: 'gunfire', shotgun: 'shotgun blast', minigun: 'minigun roaring', dry_fire: 'empty click', cock: 'gun cocked', bullet_by: 'bullet whizzes past',
  emp: 'EMP blast', zap: 'electricity crackles', sentinel: 'Sentinel shrieks', sentinel_attack: 'Sentinel attacks', laser_cut: 'laser cutting', servo: 'servos whirring',
  train: 'train approaching', train_brake: 'train brakes squeal', heli: 'helicopter overhead', car_pass: 'car passes', car_door: 'car door', engine: 'engine running',
  flatline: 'monitor flatlines', heartbeat: 'heartbeat pounding', breath: 'heavy breathing', glitch: 'glitch', morph: 'reality warps', jack_in: 'jacking in', jack_out: 'jacking out',
  freeze: 'time stops', cable_snap: 'cable snaps', splash: 'splash', typing: 'typing', mirror: 'glass ripples', takeoff: 'sonic boom',
};

export class Captions {
  constructor() { this.reset(); }
  reset() { this.text = ''; this.t = 0; this.seen = {}; this.now = 0; }
  hear(g, name, o = {}) {
    const s = SAY[name]; if (!s || (o.vol ?? 1) < 0.3) return;
    if (this.now - (this.seen[s] ?? -99) < T.captionGapSec) return;
    let where = '';
    if (Array.isArray(o.pos)) {
      const from = g.player && !g.cine ? g.player.pos : g.cam.pos, d = dist(from, o.pos);
      if (d > T.captionRangeM * (/explosion|thunder|train|heli/.test(name) ? 4 : 1)) return;
      if (d < 1.5 && g.combat?.enc && /gunfire|shotgun|minigun|cocked|empty/.test(s)) return;   // the player's own gun
      if (d > 2.5) {
        const f = g.cam.forward, a = wrap(yawTo(from, o.pos) - Math.atan2(f[0], f[2]));
        where = Math.abs(a) > 2.3 ? ' behind' : a > 0.7 ? ' on the left' : a < -0.7 ? ' on the right' : '';
      }
    }
    this.seen[s] = this.now; this.text = `[${s}${where}]`; this.t = T.captionSec;
  }
  update(dt) { this.now += dt; if (this.t > 0 && (this.t -= dt) <= 0) this.text = ''; return this.text; }
}
