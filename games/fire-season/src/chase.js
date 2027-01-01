// Arcade pursuit through the neon back streets. Pure simulation, fixed step.
import { T } from './tuning.js';
import { rng, clamp, approach, damp } from './rng.js';

const K = T.chase;
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

const SHOPS = ['SERVO', 'MOTEL', 'BOTTLE-O', 'PIZZA', 'RSL', 'BOWLO', 'FISH & CHIPS', 'CINEMA', 'TAKEAWAY', 'MILK BAR', 'TYRES', 'DISCO', 'BAKERY', 'SUDS', 'VIDEO HITS', 'NOODLES'];
const NEON = ['#ff3fa4', '#29e7ff', '#ffb000', '#b46bff', '#3dffa8', '#ff6a3d'];

export function makeTown(seed) {
  const r = rng(seed ^ 0x7077);
  const nx = 7, ny = 6, road = 120;
  const xs = [0], ys = [0];
  for (let i = 1; i < nx; i++) xs.push(xs[i - 1] + r.int(380, 520));
  for (let j = 1; j < ny; j++) ys.push(ys[j - 1] + r.int(340, 460));
  const nodes = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) nodes.push({ id: nodes.length, i, j, x: xs[i], y: ys[j], links: [] });
  const at = (i, j) => (i >= 0 && j >= 0 && i < nx && j < ny ? nodes[j * nx + i] : null);
  const edges = [];
  const link = (a, b) => { a.links.push(b.id); b.links.push(a.id); edges.push([a.id, b.id]); };
  for (const n of nodes) { if (at(n.i + 1, n.j)) link(n, at(n.i + 1, n.j)); if (at(n.i, n.j + 1)) link(n, at(n.i, n.j + 1)); }
  const blocks = [], solids = [], props = [], palms = [];
  let shop = r.int(0, SHOPS.length - 1);
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const x = xs[i] + road / 2, y = ys[j] + road / 2, w = xs[i + 1] - xs[i] - road, h = ys[j + 1] - ys[j] - road;
    const centre = Math.hypot(i - (nx - 2) / 2, j - (ny - 2) / 2);
    const roll = r();
    const kind = centre < 1.8 ? (roll < 0.15 ? 'park' : roll < 0.3 ? 'lot' : 'shops') : roll < 0.2 ? 'park' : roll < 0.38 ? 'paddock' : roll < 0.48 ? 'lot' : 'homes';
    const b = { x, y, w, h, kind, i, j };
    blocks.push(b);
    const pad = 22;
    const solid = (sx, sy, sw, sh, o) => solids.push({ x: sx, y: sy, w: sw, h: sh, ...o });
    if (kind === 'shops') {
      const n = w > 330 ? 3 : 2, cw = (w - pad * 2) / n;
      for (let row = 0; row < 2; row++) for (let k = 0; k < n; k++) {
        const bh = (h - pad * 2) / 2 - 14;
        solid(x + pad + k * cw + 5, y + pad + row * (bh + 28), cw - 10, bh, { kind: 'shop', hgt: r.range(26, 60), name: SHOPS[shop++ % SHOPS.length], neon: r.pick(NEON), tone: r.int(0, 4), face: row ? 1 : -1 });
      }
    } else if (kind === 'homes') {
      const n = 3, cw = (w - pad * 2) / n;
      for (let row = 0; row < 2; row++) for (let k = 0; k < n; k++) {
        if (r() < 0.15) { palms.push({ x: x + pad + (k + 0.5) * cw, y: y + pad + row * (h / 2) + 40, s: 1 }); continue; }
        const bw = cw - 26, bh = Math.min(70, h / 2 - 50);
        solid(x + pad + k * cw + 13, row ? y + h - pad - bh - 6 : y + pad + 6, bw, bh, { kind: 'home', hgt: r.range(14, 22), tone: r.int(0, 4), pool: r() < 0.3 });
      }
    } else if (kind === 'park') {
      for (let k = 0; k < 7; k++) palms.push({ x: x + r.range(30, w - 30), y: y + r.range(30, h - 30), s: r.range(0.8, 1.3) });
      b.pond = { x: x + w / 2, y: y + h / 2, rx: w * 0.22, ry: h * 0.2 };
    } else if (kind === 'paddock') {
      for (let k = 0; k < 9; k++) props.push({ x: x + r.range(30, w - 30), y: y + r.range(30, h - 30), kind: 'hay' });
    } else if (kind === 'lot') {
      solid(x + w / 2 - 50, y + h / 2 - 26, 100, 52, { kind: 'shop', hgt: 24, name: r.pick(['SERVO', 'DRIVE-IN', 'CAR WASH']), neon: r.pick(NEON), tone: 1, face: 1 });
    }
    for (let k = 0; k < 3; k++) if (r() < 0.6) props.push({ x: x + r.range(20, w - 20), y: r() < 0.5 ? y + 8 : y + h - 8, kind: r.pick(['bin', 'bin', 'cone', 'sign']) });
    if (kind !== 'paddock') for (const [px, py] of [[x + 10, y + 10], [x + w - 10, y + h - 10]]) palms.push({ x: px, y: py, s: 0.9 });
  }
  // A few boost pickups on the roads.
  const pickups = r.shuffle(edges).slice(0, 9).map(([a, b]) => ({ x: (nodes[a].x + nodes[b].x) / 2, y: (nodes[a].y + nodes[b].y) / 2, t: 0 }));
  const bounds = { x0: -260, y0: -260, x1: xs[nx - 1] + 260, y1: ys[ny - 1] + 260 };
  return { xs, ys, nx, ny, road, nodes, edges, blocks, solids, props, palms, pickups, bounds };
}

function car(x, y, a) {
  return { x, y, a, vx: 0, vy: 0, kx: 0, ky: 0, steer: 0, slip: 0, speed: 0, hit: 0, r: K.carRadius };
}

export class Chase {
  constructor({ seed = 1, stars = 1, assist = false } = {}) {
    this.r = rng(seed ^ 0xc0ffee);
    this.town = makeTown(seed);
    this.assist = assist;
    const { nodes, nx } = this.town;
    const start = nodes[(2 + this.r.int(0, 1)) * nx + 1 + this.r.int(0, 1)];
    const nxt = nodes[start.id + 1];
    this.p = car(start.x + 40, start.y - 26, 0);
    this.p.vx = 200;
    this.s = car(start.x + 330, start.y - 20, 0);
    this.s.from = start.id; this.s.to = nxt.id; this.s.vx = 380; this.s.corner = 0.75; this.s.surge = 0; this.s.surgeT = 5; this.s.wob = 0; this.s.stun = 0;
    if (this.s.x > nxt.x - 40) { this.s.from = nxt.id; this.s.to = nxt.id + 1; }
    this.props = this.town.props.map(p => ({ ...p, vx: 0, vy: 0, a: this.r() * 6, va: 0, hit: false }));
    this.pickups = this.town.pickups.map(p => ({ ...p }));
    this.traffic = [];
    for (let k = 0; k < 16; k++) this.addTraffic(k);
    this.time = 0;
    this.left = K.limitSec * (assist ? 1.4 : 1);
    this.limit = this.left;
    this.bust = 0;
    this.stars = stars;
    this.heat = 0;
    this.boost = 0.6;
    this.boosting = false;
    this.ramCool = 0;
    this.freeze = 0;
    this.slow = 0;
    this.away = 0;
    this.state = 'run';
    this.endT = 0;
    this.events = [];
    this.rams = 0;
    this.near = 0;
    this.smashed = 0;
    this.topSpeed = 0;
    this.input = { x: 0, gas: 0, brake: 0, drift: false, boost: false, dir: null };
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }

  addTraffic(k) {
    const { nodes, edges } = this.town;
    for (let tries = 0; tries < 20; tries++) {
      let [a, b] = this.r.pick(edges);
      if (this.r() < 0.5) [a, b] = [b, a];
      const A = nodes[a], B = nodes[b], u = this.r.range(0.2, 0.8);
      const ang = Math.atan2(B.y - A.y, B.x - A.x);
      const x = A.x + (B.x - A.x) * u + Math.sin(ang) * 28, y = A.y + (B.y - A.y) * u - Math.cos(ang) * 28;
      if (Math.hypot(x - this.p.x, y - this.p.y) < 500) continue;
      const c = car(x, y, ang);
      Object.assign(c, { from: a, to: b, cruise: this.r.range(110, 170), tone: k % 6, kind: k % 5 === 0 ? 'van' : 'car', passed: false, stun: 0 });
      c.vx = Math.cos(ang) * c.cruise; c.vy = Math.sin(ang) * c.cruise;
      this.traffic.push(c);
      return;
    }
  }

  onRoad(x, y) {
    const { xs, ys, road } = this.town, h = road / 2 + 6;
    if (x < xs[0] - h || y < ys[0] - h || x > xs[xs.length - 1] + h || y > ys[ys.length - 1] + h) return false;
    return xs.some(v => Math.abs(v - x) < h) || ys.some(v => Math.abs(v - y) < h);
  }
  surface(x, y) {
    if (this.onRoad(x, y)) return 'road';
    for (const b of this.town.blocks) if (x > b.x && y > b.y && x < b.x + b.w && y < b.y + b.h) return b.kind === 'park' || b.kind === 'paddock' || b.kind === 'homes' ? (x < b.x + 18 || y < b.y + 18 || x > b.x + b.w - 18 || y > b.y + b.h - 18 ? 'road' : 'grass') : 'road';
    return 'grass';
  }

  // ---------- player ----------
  drivePlayer(dt) {
    const p = this.p, inp = this.input;
    let steer = inp.x, gas = inp.gas, brake = inp.brake;
    const fx = Math.cos(p.a), fy = Math.sin(p.a);
    let vf = p.vx * fx + p.vy * fy, vl = -p.vx * fy + p.vy * fx;
    if (inp.dir) {
      // Touch stick: point where you want to go and the ute drives itself.
      const mag = Math.hypot(inp.dir[0], inp.dir[1]);
      if (mag > 0.01) {
        const d = angDiff(p.a, Math.atan2(inp.dir[1], inp.dir[0]));
        steer = clamp(d * 2.6, -1, 1);
        gas = 0.6 + 0.4 * mag;
        // Ease off for hairpins so one thumb is enough.
        if (Math.abs(d) > 1.0 && vf > 260) { gas = 0; brake = Math.abs(d) > 1.6 ? 1 : 0.5; }
      } else gas = inp.auto ? 0.8 : 0;
    }
    if (this.state !== 'run') { gas = 0; brake = 0.6; steer = 0; }
    const wantBoost = inp.boost && this.state === 'run' && this.boost > (this.boosting ? 0.01 : 0.12);
    if (wantBoost && !this.boosting) this.emit('boost');
    this.boosting = wantBoost;
    if (this.boosting) { this.boost = Math.max(0, this.boost - K.boostDrainPerSec * dt); gas = 1; }
    else this.boost = Math.min(1, this.boost + K.boostFillPerSec * dt * (Math.abs(vl) > 80 ? 2.5 : 1));

    const grass = this.surface(p.x, p.y) === 'grass';
    p.grass = grass;
    let max = (this.boosting ? K.boostSpeed : K.maxSpeed) * (grass ? (this.boosting ? 0.85 : K.grassMax) : 1);
    // Tail assist on the touch stick only: don't sail past a suspect you're sitting behind.
    if (inp.dir && !this.boosting && this.state === 'run') {
      const s = this.s, d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < 90 && Math.abs(angDiff(p.a, s.a)) < 0.6) max = Math.min(max, Math.max(200, s.speed + 40));
    }
    if (gas > 0) {
      if (vf < -10) vf += K.brake * dt;
      else if (vf < max * gas || this.boosting) vf = Math.min(Math.max(vf, max * (this.boosting ? 1 : gas)), vf + (this.boosting ? K.boostAccel : K.accel * (1 - 0.55 * clamp(vf / max, 0, 1))) * gas * dt);
    }
    if (brake > 0) vf = vf > 10 ? Math.max(0, vf - K.brake * brake * dt) : Math.max(-170, vf - K.reverseAccel * dt * (this.state === 'run' ? 1 : 0));
    if (!gas && !brake) vf = approach(vf, 0, (K.rollDrag + Math.abs(vf) * K.drag) * dt);
    if (vf > max) vf = approach(vf, max, (grass ? 500 : 160) * dt);
    if (inp.drift) vf = approach(vf, 0, 90 * dt);

    p.steer = approach(p.steer, steer, (steer ? 9 : 12) * dt);
    const grip = clamp(Math.abs(vf) / 120, 0, 1) * (1 - 0.3 * clamp(vf / K.boostSpeed, 0, 1));
    const turn = K.turnRate * grip * (inp.drift ? 1.35 : 1) * (inp.dir ? 1.3 : 1);
    p.a += p.steer * turn * dt * (vf < -5 ? -1 : 1);
    // Re-express momentum in the new frame so the tail steps out.
    const nfx = Math.cos(p.a), nfy = Math.sin(p.a);
    const wx = fx * vf - fy * vl, wy = fy * vf + fx * vl;
    let nf = wx * nfx + wy * nfy, nl = -wx * nfy + wy * nfx;
    const g = inp.drift ? K.driftGrip : grass ? K.grassGrip : K.grip * (Math.abs(nl) > 140 ? 0.6 : 1);
    const keep = Math.exp(-g * dt);
    const lost = nl * (1 - keep);
    nl *= keep;
    if (nf > 0) nf += Math.abs(lost) * 0.5;
    p.vx = nfx * nf - nfy * nl; p.vy = nfy * nf + nfx * nl;
    p.slip = Math.abs(nl); p.speed = nf;
    p.drifting = p.slip > 90 || (inp.drift && Math.abs(nf) > 120);
    this.topSpeed = Math.max(this.topSpeed, nf);
  }

  // ---------- AI ----------
  laneTarget(c, off) {
    const A = this.town.nodes[c.from], B = this.town.nodes[c.to];
    const ang = Math.atan2(B.y - A.y, B.x - A.x);
    return [B.x + Math.sin(ang) * off, B.y - Math.cos(ang) * off, ang];
  }
  steerTo(c, tx, ty, speed, dt, rate = 5, acc = 400) {
    const want = Math.atan2(ty - c.y, tx - c.x);
    const d = angDiff(c.a, want);
    c.a += clamp(d, -rate * dt, rate * dt);
    c.steer = clamp(d * 2, -1, 1);
    const cur = Math.hypot(c.vx, c.vy);
    const sp = approach(cur, speed * (Math.abs(d) > 0.6 ? (c.corner ?? 0.62) : 1), acc * dt);
    const hx = Math.cos(c.a) * sp, hy = Math.sin(c.a) * sp;
    const k = damp(c.stun > 0 ? 2 : 7, dt);
    c.vx += (hx - c.vx) * k; c.vy += (hy - c.vy) * k;
    c.slip = Math.abs(-c.vx * Math.sin(c.a) + c.vy * Math.cos(c.a));
    c.speed = sp;
  }
  nextNode(c, flee) {
    const N = this.town.nodes, here = N[c.to];
    let opts = here.links.filter(l => l !== c.from);
    if (!opts.length) opts = here.links;
    if (!flee) return this.r.pick(opts);
    const A = N[c.from];
    const hx = here.x - A.x, hy = here.y - A.y, hl = Math.hypot(hx, hy);
    let best = opts[0], bs = -1e9;
    const { x0, y0, x1, y1 } = this.town.bounds, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    for (const l of opts) {
      const n = N[l];
      const dx = n.x - here.x, dy = n.y - here.y, dl = Math.hypot(dx, dy);
      const straight = (dx * hx + dy * hy) / (dl * hl);
      let s = Math.hypot(n.x - this.p.x, n.y - this.p.y) / 400 + straight * 0.5 + this.r() * 1.3;
      s -= Math.hypot(n.x - mx, n.y - my) / 2500;
      if (s > bs) { bs = s; best = l; }
    }
    return best;
  }
  driveSuspect(dt) {
    const s = this.s, p = this.p;
    s.stun = Math.max(0, s.stun - dt);
    const dist = Math.hypot(s.x - p.x, s.y - p.y);
    let [tx, ty] = this.laneTarget(s, 18 + Math.sin(this.time * 1.7) * 16);
    if (Math.hypot(tx - s.x, ty - s.y) < 110) {
      const n = this.nextNode(s, true);
      s.from = s.to; s.to = n;
      [tx, ty] = this.laneTarget(s, 18);
    }
    let sp = K.suspectSpeed + K.suspectPerStar * (this.stars - 1);
    // Tasteful rubber band, fading out in the last stretch.
    const band = clamp((dist - 250) / 700, -0.6, 1.4);
    sp *= 1 - band * K.rubber * (this.left < 15 ? 1.4 : 1);
    // If you get in front, they jink and scrub speed rather than vanishing behind you.
    const ahead = ((p.x - s.x) * Math.cos(s.a) + (p.y - s.y) * Math.sin(s.a));
    if (ahead > 30 && dist < 220) sp *= 0.8;
    if (this.assist) sp *= 0.9;
    if (p.touch) sp *= 0.95;
    // Suspects boot it now and then to shake you off.
    s.surgeT -= dt;
    if (s.surgeT <= 0 && this.state === 'run') { s.surgeT = this.r.range(6, 9); s.surge = 1.6; if (dist < 260) this.emit('surge'); }
    if (s.surge > 0) { s.surge -= dt; if (s.stun <= 0) sp *= 1.22; }
    sp *= 1 - this.bust * 0.12;
    if (s.stun > 0) sp *= 0.6;
    if (this.state !== 'run') sp = this.state === 'caught' ? 0 : sp * 1.3;
    // aim at a point along the lane for smoother lines
    this.steerTo(s, tx, ty, sp, dt, 5, this.state === 'caught' ? 700 : 600);
  }
  driveTraffic(c, dt) {
    c.stun = Math.max(0, c.stun - dt);
    let [tx, ty] = this.laneTarget(c, 30);
    if (Math.hypot(tx - c.x, ty - c.y) < 50) { const n = this.nextNode(c, false); c.from = c.to; c.to = n; [tx, ty] = this.laneTarget(c, 30); }
    this.steerTo(c, tx, ty, c.stun > 0 ? 0 : c.cruise, dt, 3.5, 200);
  }

  // ---------- collision ----------
  collideWorld(c) {
    let impact = 0;
    const R = c.r;
    for (const b of this.town.solids) {
      if (c.x < b.x - R || c.x > b.x + b.w + R || c.y < b.y - R || c.y > b.y + b.h + R) continue;
      const qx = clamp(c.x, b.x, b.x + b.w), qy = clamp(c.y, b.y, b.y + b.h);
      let dx = c.x - qx, dy = c.y - qy, d = Math.hypot(dx, dy);
      if (d >= R) continue;
      if (d < 1e-4) { // centre inside: push out the shortest way
        const o = [[c.x - b.x, -1, 0], [b.x + b.w - c.x, 1, 0], [c.y - b.y, 0, -1], [b.y + b.h - c.y, 0, 1]].sort((m, n) => m[0] - n[0])[0];
        dx = o[1]; dy = o[2]; d = 1; c.x += dx * o[0]; c.y += dy * o[0];
        c.x += dx * R; c.y += dy * R;
      } else { dx /= d; dy /= d; c.x += dx * (R - d); c.y += dy * (R - d); }
      const vn = c.vx * dx + c.vy * dy;
      if (vn < 0) {
        impact = Math.max(impact, -vn);
        c.vx -= vn * dx * 1.25; c.vy -= vn * dy * 1.25;
        const fr = -vn > 200 ? K.wallSlide : 0.97;
        c.vx *= fr; c.vy *= fr;
        // Nudge the nose along the wall so glancing hits slide off.
        if (c === this.p && -vn < 260) {
          const along = Math.atan2(c.vy, c.vx);
          if (Math.hypot(c.vx, c.vy) > 60 && Math.abs(angDiff(c.a, along)) < 1.4) c.a += angDiff(c.a, along) * 0.3;
        }
      }
    }
    const B = this.town.bounds;
    if (c.x < B.x0 || c.x > B.x1) { impact = Math.max(impact, Math.abs(c.vx)); c.x = clamp(c.x, B.x0, B.x1); c.vx *= -0.4; }
    if (c.y < B.y0 || c.y > B.y1) { impact = Math.max(impact, Math.abs(c.vy)); c.y = clamp(c.y, B.y0, B.y1); c.vy *= -0.4; }
    return impact;
  }
  collideCars(a, b, ma = 1, mb = 1) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), R = a.r + b.r + 4;
    if (d >= R || d < 1e-4) return -1;
    const nx = dx / d, ny = dy / d, push = R - d, tot = ma + mb;
    a.x -= nx * push * (mb / tot); a.y -= ny * push * (mb / tot);
    b.x += nx * push * (ma / tot); b.y += ny * push * (ma / tot);
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel <= 0) return 0;
    const j = (rel * 1.4) / tot;
    a.vx -= nx * j * mb; a.vy -= ny * j * mb;
    b.vx += nx * j * ma; b.vy += ny * j * ma;
    return rel;
  }

  addHeat(v) {
    if (this.stars >= 5) return;
    this.heat += v;
    if (this.heat >= 1) { this.heat = 0; this.stars++; this.emit('star', { stars: this.stars }); }
  }

  step(dt = K.stepSec) {
    if (this.freeze > 0) { this.freeze -= dt; return; }
    if (this.slow > 0) { this.slow -= dt; dt *= K.slowMoScale; }
    const p = this.p, s = this.s;
    this.time += dt;
    p.hit = Math.max(0, p.hit - dt); s.hit = Math.max(0, s.hit - dt);
    this.ramCool -= dt;
    this.drivePlayer(dt);
    if (this.input.dir) p.touch = true;
    this.driveSuspect(dt);
    for (const c of this.traffic) { c.hit = Math.max(0, c.hit - dt); this.driveTraffic(c, dt); }
    for (const c of [p, s, ...this.traffic]) { c.x += c.vx * dt; c.y += c.vy * dt; }

    const wall = this.collideWorld(p);
    if (wall > 120) { p.hit = 0.12; this.emit('crash', { x: p.x, y: p.y, v: wall }); }
    this.collideWorld(s);

    // ramming the suspect
    const closing = Math.hypot(p.vx - s.vx, p.vy - s.vy);
    const hitS = this.collideCars(p, s, 1.6, 1);
    if (hitS >= 0 && this.state === 'run' && this.ramCool <= 0 && (hitS > K.ramMinSpeed * 0.5 || closing > K.ramMinSpeed * 0.6 || p.speed > 200)) {
      this.ramCool = K.ramCooldownSec;
      // A shunt from the rear quarter spins them out.
      const rx = p.x - s.x, ry = p.y - s.y;
      const side = Math.abs(-rx * Math.sin(s.a) + ry * Math.cos(s.a)), back = rx * Math.cos(s.a) + ry * Math.sin(s.a);
      const pit = side > 12 && back < 5;
      const gain = K.bustPerRam * (pit ? 1.5 : 1) * (this.boosting ? 1.3 : 1);
      this.bust = Math.min(1, this.bust + gain);
      this.rams++;
      s.stun = pit ? 0.9 : 0.45; s.hit = 0.15;
      s.a += (pit ? 0.9 : 0.3) * (this.r() < 0.5 ? -1 : 1);
      p.vx *= 0.92; p.vy *= 0.92;
      if (T.feel.hitStop) this.freeze = K.hitStopSec;
      this.addHeat(0.2);
      this.emit('ram', { x: (p.x + s.x) / 2, y: (p.y + s.y) / 2, pit, v: closing });
    }
    for (const c of this.traffic) {
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d < 400) {
        const v = this.collideCars(p, c, 1.5, 1);
        if (v > 60) { c.stun = 1.5; c.hit = 0.12; c.passed = true; p.hit = 0.1; this.emit('crash', { x: (p.x + c.x) / 2, y: (p.y + c.y) / 2, v, car: true }); if (T.feel.hitStop && v > 250) this.freeze = 0.04; }
        else if (v < 0 && d < 62 && !c.passed && p.speed > 300 && this.state === 'run') {
          c.passed = true; this.near++;
          this.boost = Math.min(1, this.boost + K.boostPerNearMiss);
          this.emit('near', { x: c.x, y: c.y });
        }
        if (d > 200) c.passed = false;
      }
      if (Math.hypot(c.x - s.x, c.y - s.y) < 60 && this.collideCars(s, c, 2, 1) > 80) { c.stun = 1.2; this.addHeat(0.15); this.emit('crash', { x: c.x, y: c.y, v: 150, far: true }); }
      if (c.stun > 0) this.collideWorld(c);
    }
    for (const o of this.props) {
      if (o.hit) {
        o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
        const k = Math.exp(-3 * dt); o.vx *= k; o.vy *= k; o.va *= k;
        continue;
      }
      for (const c of [p, s]) {
        if (Math.abs(o.x - c.x) < 26 && Math.abs(o.y - c.y) < 26 && Math.hypot(c.vx, c.vy) > 50) {
          o.hit = true; o.vx = c.vx * 1.2 + this.r.range(-120, 120); o.vy = c.vy * 1.2 + this.r.range(-120, 120); o.va = this.r.range(-15, 15);
          if (c === p) { this.smashed++; c.vx *= o.kind === 'hay' ? 0.93 : 0.98; c.vy *= o.kind === 'hay' ? 0.93 : 0.98; }
          this.emit('smash', { x: o.x, y: o.y, kind: o.kind, mine: c === p });
          break;
        }
      }
    }
    for (const k of this.pickups) {
      if (k.t > 0) { k.t -= dt; continue; }
      if (Math.hypot(k.x - p.x, k.y - p.y) < 46) { k.t = 15; this.boost = Math.min(1, this.boost + 0.5); this.emit('pickup', { x: k.x, y: k.y }); }
    }

    if (this.state !== 'run') { this.endT += dt; return; }
    const dist = Math.hypot(s.x - p.x, s.y - p.y);
    this.dist = dist;
    const R = K.bustRadius * (this.assist ? 1.3 : 1);
    this.close = dist < R;
    if (this.close) this.bust = Math.min(1, this.bust + K.bustFillPerSec * (1.25 - (dist / R) * 0.6) * dt * (this.assist ? 1.3 : 1));
    else if (dist > R * 2) this.bust = Math.max(0, this.bust - K.bustDrainPerSec * dt);
    this.addHeat(dt / K.starEverySec);
    this.left -= dt;
    this.away = dist > K.escapeDist ? this.away + dt : Math.max(0, this.away - dt * 2);
    if (this.bust >= 1) {
      this.state = 'caught';
      if (T.feel.hitStop) this.freeze = K.bustStopSec;
      if (T.feel.slowMo) this.slow = K.slowMoSec;
      this.emit('caught', { x: s.x, y: s.y });
    } else if (this.left <= 0 || this.away >= K.escapeSec) {
      this.left = Math.max(0, this.left);
      this.state = 'lost';
      this.why = this.away >= K.escapeSec ? 'They lost you in the back streets.' : 'They slipped over the shire line.';
      this.emit('escaped');
    }
  }
}

// Route over the street grid from the player to the suspect, as a list of points.
export function route(ch) {
  const p = ch.p, s = ch.s, N = ch.town.nodes;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const onLine = (a, b) => Math.abs(a.x - b.x) < 75 || Math.abs(a.y - b.y) < 75;
  if (onLine(p, s) || dist(p, s) < 200) return [[p.x, p.y], [s.x, s.y]];
  // Dijkstra over ~40 nodes.
  const D = new Map(), prev = new Map(), open = new Set(N.map(n => n.id));
  for (const n of N) D.set(n.id, Infinity);
  for (const id of [s.from, s.to]) { D.set(id, dist(N[id], s)); prev.set(id, -1); }
  while (open.size) {
    let u = -1, bu = Infinity;
    for (const id of open) if (D.get(id) < bu) { bu = D.get(id); u = id; }
    if (u < 0) break;
    open.delete(u);
    for (const l of N[u].links) { const nd = bu + dist(N[u], N[l]); if (nd < D.get(l)) { D.set(l, nd); prev.set(l, u); } }
  }
  let best = null, bc = Infinity;
  for (const n of N) {
    const d = dist(n, p);
    if (d > 600) continue;
    const c = D.get(n.id) + d * (onLine(n, p) ? 1 : 2.5);
    if (c < bc) { bc = c; best = n.id; }
  }
  if (best === null) best = N.reduce((a, b) => (dist(a, p) < dist(b, p) ? a : b)).id;
  const pts = [[p.x, p.y]];
  for (let id = best; id >= 0 && id !== undefined; id = prev.get(id)) pts.push([N[id].x, N[id].y]);
  pts.push([s.x, s.y]);
  // skip a first waypoint that doubles back
  if (pts.length > 3) {
    const [a, b, c] = pts;
    if ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0 || Math.hypot(b[0] - a[0], b[1] - a[1]) < 60) pts.splice(1, 1);
  }
  return pts;
}

// Simple driver for attract mode, tests and the trailer.
export function autopilot(ch, { careful = 1 } = {}) {
  const p = ch.p, s = ch.s;
  const dist = Math.hypot(s.x - p.x, s.y - p.y);
  const pts = route(ch);
  let [tx, ty] = pts[1];
  let sharp = 0;
  if (pts.length === 2) { tx = s.x + s.vx * 0.2; ty = s.y + s.vy * 0.2; }
  else {
    const dw = Math.hypot(tx - p.x, ty - p.y);
    const [nx, ny] = pts[2];
    sharp = Math.abs(angDiff(Math.atan2(ty - p.y, tx - p.x), Math.atan2(ny - ty, nx - tx)));
    if (dw < 90) { tx = nx; ty = ny; sharp = 0; }
    else if (dw > 260) sharp = 0;
  }
  const d = angDiff(p.a, Math.atan2(ty - p.y, tx - p.x));
  if (Math.abs(p.speed) < 30 && ch.time > 2) ch.stuck = (ch.stuck || 0) + K.stepSec; else if (!ch.rev) ch.stuck = 0;
  if (ch.stuck > 0.8 && !ch.rev) ch.rev = 0.7;
  if (ch.rev > 0) {
    ch.rev -= K.stepSec;
    if (ch.rev <= 0) { ch.rev = 0; ch.stuck = 0; }
    Object.assign(ch.input, { x: -Math.sign(d) || 1, gas: 0, brake: 1, boost: false, drift: false, dir: null });
    return;
  }
  let cap = 9999;
  if (sharp > 0.8) cap = 270;
  if (Math.abs(d) > 0.7) cap = Math.min(cap, 260);
  if (dist < 110 && careful) cap = Math.min(cap, Math.max(220, s.speed + (ch.ramCool > 0 ? 10 : 120)));
  if (ch.input.boost ? ch.boost < 0.05 || dist < 220 || Math.abs(d) > 0.3 : false) ch.wantB = false;
  else if (!ch.input.boost) ch.wantB = Math.abs(d) < 0.12 && dist > 320 && ch.boost > 0.5 && cap > 600;
  Object.assign(ch.input, { dir: null, x: clamp(d * 3, -1, 1), gas: p.speed > cap ? 0 : 1, brake: p.speed > cap + 60 ? 1 : 0,
    drift: Math.abs(d) > 1.0 && p.speed > 220, boost: !!ch.wantB });
}
