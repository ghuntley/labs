// Pedestrians and foot pursuers.
import { clamp, damp, dampAngle, approach } from './util.js';
import { T } from './tuning.js';
import { route } from './roads.js';

let pid = 1;
export function makePerson(x, z, o = {}) {
  return { id: pid++, x, z, y: 0, yaw: 0, speed: 0, state: 'idle', t: 0, seed: (pid * 7919) % 100000, r: 0.3, say: '', sayT: 0, ...o };
}

export const BARKS = {
  near: ['Oi!', 'Watch it!', 'Slow down!', 'Get a job!', 'Bloody skaters!', 'My hip!', 'Show-off!', 'In my day...'],
  hit: ['Oof!', 'You ratbag!', 'My groceries!', 'I\'ll call the cops!', 'Strewth!'],
  cheer: ['Go on!', 'Sick!', 'Choice!', 'Ripper!', 'Yeah, mate!', 'Do another one!'],
  cop: ['Stop right there!', 'Oi! You!', 'Pull over!', 'Get off that board!', 'We can do this all day!'],
  ranger: ['No skating!', 'That\'s a fine!', 'Council by-law 14!', 'Come back here!'],
  idle: ['Hot one today.', 'Seen the news?', 'Forty cents for a call now.', 'Did you tape it?'],
};

export class Crowd {
  constructor(city, r, count = 26) {
    this.city = city; this.w = city.world; this.r = r; this.peds = []; this.count = count; this.t = 0;
    this.walks = [];
    for (const w of city.walks) {
      const segs = w.line ? [w.line] : [[[w.x0, w.z0], [w.x1, w.z0]], [[w.x1, w.z0], [w.x1, w.z1]], [[w.x1, w.z1], [w.x0, w.z1]], [[w.x0, w.z1], [w.x0, w.z0]]];
      for (const [[ax, az], [bx, bz]] of segs) {
        const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 40));
        for (let i = 0; i < n; i++) this.walks.push({ ax: ax + (bx - ax) * i / n, az: az + (bz - az) * i / n, bx: ax + (bx - ax) * (i + 1) / n, bz: az + (bz - az) * (i + 1) / n });
      }
    }
  }
  populate(cx, cz, minD = 6) { for (let i = 0; i < this.count; i++) this.spawn(cx, cz, minD, 90); }
  spawn(cx, cz, minD, maxD) {
    const walks = this.walks.filter(w => Math.hypot((w.ax + w.bx) / 2 - cx, (w.az + w.bz) / 2 - cz) < maxD + 20);
    if (!walks.length) return null;
    for (let i = 0; i < 16; i++) {
      const w = this.r.pick(walks), k = this.r();
      const x = w.ax + (w.bx - w.ax) * k, z = w.az + (w.bz - w.az) * k, d = Math.hypot(x - cx, z - cz);
      if (d < minD || d > maxD) continue;
      if (this.w.blocked(x, this.w.base(x, z) + 0.3, z, 0.4)) continue;
      const dir = (this.r() < 0.5 ? -1 : 1), len = Math.hypot(w.bx - w.ax, w.bz - w.az);
      const p = makePerson(x, z, { walk: w, k, dir, len, state: 'walk', pace: this.r.range(1.1, 1.6), side: this.r.range(-0.5, 0.5) });
      p.yaw = Math.atan2((w.bx - w.ax) * dir, (w.bz - w.az) * dir);
      p.y = this.w.height(x, z, this.w.base(x, z) + 0.5);
      p.speed = p.pace;
      this.peds.push(p); return p;
    }
    return null;
  }
  clear() { this.peds.length = 0; }
  say(p, list, t = 1.8) { p.say = this.r.pick(list); p.sayT = t; }
  knock(p, vx, vz) {
    p.state = 'down'; p.t = 0; p.vx = vx * 0.5; p.vz = vz * 0.5; p.speed = 0;
    p.yaw = Math.atan2(-vx, -vz);
    this.say(p, BARKS.hit);
  }
  update(dt, focus) {
    this.t -= dt;
    if (this.t <= 0 && focus) {
      this.t = 0.4;
      this.peds = this.peds.filter(p => p.keep || Math.hypot(p.x - focus.x, p.z - focus.z) < 120);
      if (this.peds.length < this.count) this.spawn(focus.x, focus.z, 55, 110);
    }
    for (const p of this.peds) {
      p.t += dt; if (p.sayT > 0) p.sayT -= dt;
      if (p.state === 'walk') {
        p.speed = approach(p.speed, p.pace, 3 * dt);
        p.k += p.dir * p.speed * dt / p.len;
        if (p.k > 1 || p.k < 0) { p.k = clamp(p.k, 0, 1); p.dir = -p.dir; if (this.r() < 0.3) { p.state = 'idle'; p.t = 0; p.wait = this.r.range(2, 5); } }
        const w = p.walk, ux = (w.bx - w.ax) / p.len, uz = (w.bz - w.az) / p.len;
        const tx = w.ax + (w.bx - w.ax) * p.k + uz * p.side, tz = w.az + (w.bz - w.az) * p.k - ux * p.side;
        const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
        if (d > 0.6) { const s = Math.min(d, p.pace * dt); p.x += dx / d * s; p.z += dz / d * s; p.yaw = dampAngle(p.yaw, Math.atan2(dx, dz), 6, dt); }
        else { p.x = damp(p.x, tx, 8, dt); p.z = damp(p.z, tz, 8, dt); p.yaw = dampAngle(p.yaw, Math.atan2(ux * p.dir, uz * p.dir), 6, dt); }
      } else if (p.state === 'idle') {
        p.speed = approach(p.speed, 0, 4 * dt);
        if (p.walk && p.t > p.wait) { p.state = 'walk'; p.t = 0; }
      } else if (p.state === 'dodge' || p.state === 'cheer') {
        p.speed = 0;
        if (p.vx) { p.x += p.vx * dt; p.z += p.vz * dt; p.vx = damp(p.vx, 0, 6, dt); p.vz = damp(p.vz, 0, 6, dt); }
        if (p.look) p.yaw = dampAngle(p.yaw, Math.atan2(p.look.x - p.x, p.look.z - p.z), 8, dt);
        if (p.t > (p.state === 'dodge' ? 1.1 : 1.8)) { p.state = p.walk ? 'walk' : 'idle'; p.t = 0; p.vx = 0; p.wait = 1; }
      } else if (p.state === 'down') {
        p.x += p.vx * dt; p.z += p.vz * dt; p.vx = damp(p.vx, 0, 5, dt); p.vz = damp(p.vz, 0, 5, dt);
        this.w.collide(p, 0.3, 0.4);
        if (p.t > 2.6) { p.state = p.walk ? 'walk' : 'idle'; p.t = 0; p.vx = 0; p.wait = 1; }
      }
      p.y = damp(p.y, this.w.height(p.x, p.z, p.y + 0.45), 20, dt);
    }
  }
}

// A chaser on foot (or on a board). Uses direct steering with wall sliding and a road fallback.
export function chase(p, target, dt, w, top = T.copFootSpeed) {
  p.t += dt; if (p.sayT > 0) p.sayT -= dt;
  if (p.state === 'down') {
    p.x += p.vx * dt; p.z += p.vz * dt; p.vx = damp(p.vx, 0, 5, dt); p.vz = damp(p.vz, 0, 5, dt);
    w.collide(p, 0.3, 0.4);
    if (p.t > (p.downFor || 2.2)) { p.state = 'run'; p.t = 0; }
    return;
  }
  if (p.state === 'windup') { p.speed = approach(p.speed, 0, 20 * dt); p.yaw = dampAngle(p.yaw, Math.atan2(target.x - p.x, target.z - p.z), 10, dt); return; }
  if (p.state === 'lunge') {
    p.x += Math.sin(p.yaw) * 9 * dt; p.z += Math.cos(p.yaw) * 9 * dt; w.collide(p, 0.3, 0.4);
    if (p.t > 0.35) { p.state = 'down'; p.t = 0; p.vx = Math.sin(p.yaw) * 4; p.vz = Math.cos(p.yaw) * 4; p.downFor = 1.3; p.face = true; }
    return;
  }
  p.face = false;
  p.navT = (p.navT || 0) - dt;
  const dx0 = target.x - p.x, dz0 = target.z - p.z, dist = Math.hypot(dx0, dz0);
  if (p.navT <= 0) {
    p.navT = 0.5;
    p.direct = dist < 70 && w.clear(p.x, p.z, target.x, target.z, 1.2);
    if (!p.direct) { p.route = route(p.x, p.z, target.x, target.z); p.ri = p.route.length > 2 ? 2 : 1; if (p.route.length > 3 && !w.clear(p.x, p.z, p.route[2][0], p.route[2][1], 1.2)) p.ri = 1; }
  }
  let tx = target.x + (target.vx || 0) * Math.min(0.6, dist / 12), tz = target.z + (target.vz || 0) * Math.min(0.6, dist / 12);
  if (!p.direct && p.route) {
    while (p.ri < p.route.length - 1 && Math.hypot(p.route[p.ri][0] - p.x, p.route[p.ri][1] - p.z) < 4) p.ri++;
    [tx, tz] = p.route[p.ri];
  }
  let want = top;
  if (p.hold && dist < p.hold) want = 0;
  if (p.flee) { tx = p.x - dx0; tz = p.z - dz0; }
  const desired = Math.atan2(tx - p.x, tz - p.z) + (p.bias || 0);
  p.bias = damp(p.bias || 0, 0, 1.2, dt);
  p.yaw = dampAngle(p.yaw, desired, 7, dt);
  p.speed = approach(p.speed, want, 14 * dt);
  p.x += Math.sin(p.yaw) * p.speed * dt; p.z += Math.cos(p.yaw) * p.speed * dt;
  const hit = w.collide(p, 0.32, 0.5);
  if (hit) {
    // slide along the wall toward the target side
    const side = (hit.nx * Math.cos(desired) - hit.nz * Math.sin(desired)) > 0 ? 1 : -1;
    p.bias = clamp((p.bias || 0) + side * 4 * dt, -1.3, 1.3);
    p.stuck = (p.stuck || 0) + dt;
  } else p.stuck = Math.max(0, (p.stuck || 0) - dt);
  p.y = damp(p.y, w.height(p.x, p.z, p.y + 0.55), 14, dt);
}
