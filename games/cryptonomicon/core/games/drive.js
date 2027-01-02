// Passages: driving, riding, running, flying and swimming along a course.
import { Mission, pct } from '../mission.js';
import { T } from '../tuning.js';
import { clamp, damp, approach } from '../util.js';

// land: scenery. ride: what the player controls. obs: things to avoid. soft: things worth smashing or collecting.
export const COURSES = {
  'truck:smash': { title: 'Down Kiukiang Road', land: 'shanghai', ride: 'truck', obs: ['cart', 'car40'], soft: 'moneybox', softName: 'money boxes', speed: 20, help: 'Dodge carts and cars. Plough through the money boxes.' },
  'truck:haul': { title: 'Through Algiers', land: 'desert', ride: 'truck', obs: ['cart', 'wbarrel', 'rock'], pick: 'flag', speed: 20, help: 'Keep the cargo safe. Steer through the markers.' },
  'bike:ride': { title: 'The long ride', land: 'country', ride: 'bicycle', obs: ['rock', 'stump', 'cart'], pick: 'flag', speed: 11, pack: 2, help: 'Ride with your companions and pass through the markers.' },
  'bike:ride62': { title: 'Sidecar south', land: 'tropic', ride: 'jeep', obs: ['cart', 'truck', 'rock'], pick: 'flag', speed: 18, help: 'Weave through the traffic heading south.' },
  'car:convoy': { title: 'Caravan', land: 'highway', ride: 'car90', obs: ['car90', 'truck'], lead: 'car90', speed: 28, help: 'Stay close behind the lead car without hitting traffic.' },
  'car:highway': { title: 'Over the Cascades', land: 'pass', ride: 'car90', obs: ['car90', 'truck', 'rock'], pick: 'flag', speed: 28, help: 'Cross the pass. Pass through the markers to keep your pace.' },
  'foot:carry': { title: 'Through the panic', land: 'manila', ride: 'foot', obs: ['cart', 'sandbags', 'wbarrel'], pick: 'flag', speed: 8, carry: true, help: 'Run for home. Dodge the wreckage in the street.' },
  'foot:carry79': { title: 'South by night', land: 'nightroad', ride: 'foot', obs: ['sandbags', 'truck', 'wire'], pick: 'flag', speed: 8, help: 'Slip past the roadblocks in the dark.' },
  'jeep:overtake': { title: 'The pig truck', land: 'tropic', ride: 'jeep', obs: ['cart', 'car90', 'truck'], chase: 'truck', speed: 22, help: 'Boost through the gaps and overtake the pig truck.' },
  'jeep:strafe': { title: 'Across the airfield', land: 'airfield', ride: 'jeep', obs: ['sandbags', 'mcrate', 'rubblepile'], strikes: true, speed: 20, help: 'Strafing runs walk across the strip. Steer out of the marked lanes.' },
  'plane:spotted': { title: 'Be seen', land: 'sky', ride: 'dakota', obs: [], pick: 'ring', air: true, speed: 45, need: 6, help: 'Fly through the rings low over the convoy so the lookouts see you.' },
  'plane:chute': { title: 'The drop', land: 'drop', ride: 'chute', obs: [], pick: 'ring', air: true, speed: 14, need: 5, help: 'Steer through the rings toward the red smoke on the fortress roof.' },
  'sub:shadow': { title: 'In the shadow', land: 'under', ride: 'uboat', obs: [], lead: 'shadow', speed: 12, help: 'Hold station inside the transport\'s shadow as it zigzags.' },
  'sub:escape': { title: 'Running deep', land: 'under', ride: 'uboat', obs: ['mine'], strikes: true, speed: 14, help: 'Evade the mines and the falling depth charges.' },
  'swim:fire': { title: 'Under the burning oil', land: 'oil', ride: 'swim', obs: ['fire', 'crate'], strikes: true, dive: 'Dive', speed: 6, help: 'Dive under burning oil and strafing fire.' },
  'swim:sharks': { title: 'South by the stars', land: 'nightsea', ride: 'swim', obs: ['crate'], sharks: true, dive: 'Float still', speed: 5, help: 'When a shark circles, stop swimming and float still until it passes.' },
  'swim:pamboat': { title: 'Up the Sulu Sea', land: 'sea', ride: 'pamboat', obs: ['rock', 'buoy'], pick: 'ring', speed: 14, help: 'Thread the reefs and follow the channel markers.' },
  'swim:rise': { title: 'Toward the light', land: 'rise', ride: 'swim', obs: ['debris'], pick: 'ring', air: true, speed: 6, need: 4, help: 'Rise toward the sunlight, slipping past the wreckage.' },
};
export const courseFor = d => COURSES[`${d.kind}:${d.arg}${d.ch}`] || COURSES[`${d.kind}:${d.arg}`];
const SIZE = { cart: 1.3, car40: 1.3, car90: 1.3, truck: 1.6, rock: 1.1, stump: 0.9, wbarrel: 0.7, sandbags: 1.6, wire: 1.6, mcrate: 0.9, rubblepile: 1.6, mine: 1.3, fire: 1.8, crate: 0.8, buoy: 1, debris: 1.2 };

export class Drive extends Mission {
  constructor(d, o) {
    super(d, o); this.view = 'drive'; const C = this.C = courseFor(d); this.title = C.title; this.help = C.help;
    this.k = C.speed / T.driveMps; // everything scales with pace so courses last about as long
    this.len = C.speed * (o.short ? 12 : C.sharks ? T.driveLenS * 0.7 : T.driveLenS); this.half = (C.air ? 9 : C.ride === 'foot' || C.ride === 'swim' || C.ride === 'bicycle' ? 4.5 : T.laneHalfM);
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.s = 0; this.v = C.speed * 0.6; this.hits = this.easy ? T.driveHits + 3 : T.driveHits; this.maxHits = this.hits;
    this.mercy = 0; this.boost = 1; this.got = 0; this.things = []; this.strikes = []; this.uid = 1; this.under = 0; this.breath = 1; this.meter = 1; this.shark = null; this.sharkT = 6; this.strikeT = 4;
    this.build();
  }
  build() {
    const C = this.C, r = this.r, gap = C.speed * (this.easy ? 1.5 : 1.15); let i = 0;
    for (let s = C.speed * 3; s < this.len - C.speed; s += gap * r.range(0.8, 1.3), i++) {
      const lane = r.int(-1, 1), X = l => l * this.half * 0.62;
      if (C.obs.length) {
        const kind = r.pick(C.obs); this.add(kind, X(lane) + r.range(-0.5, 0.5), s, { y: C.air ? r.range(-3, 3) : 0 });
        if (!this.easy && i > 6 && r() < 0.3 && !C.air && this.half >= 6) this.add(r.pick(C.obs), X(lane === 0 ? r.pick([-1, 1]) : 0), s + 2);
      }
      const free = X(lane === 0 ? r.pick([-1, 1]) : -lane * (r() < 0.5 ? 1 : 0));
      if (C.soft) for (let j = 0; j < 3; j++) this.add(C.soft, free, s + gap * 0.4 + j * 3, { soft: true });
      if (C.pick) this.add(C.pick, C.obs.length ? free : r.range(-0.8, 0.8) * this.half, s + gap * 0.5, { pick: true, y: C.air ? r.range(-3.5, 3.5) : 0 });
    }
    // keep pickups clear of the second obstacle
    this.things = this.things.filter(t => !(t.pick || t.soft) || !this.things.some(o => !o.pick && !o.soft && Math.abs(o.s - t.s) < 6 && Math.abs(o.x - t.x) < 2.5));
    this.total = this.things.filter(t => t.pick || t.soft).length;
    this.need = C.need ? Math.min(this.total, Math.round(C.need * (this.easy ? 0.6 : 1) * (this.o.short ? 0.3 : 1))) : 0;
    if (C.lead) this.lead = { x: 0, s: C.speed * 1.2, ph: r() * 6 };
    if (C.chase) this.lead = { x: 0, s: C.speed * (this.o.short ? 0.8 : 3), ph: r() * 6 };
  }
  add(kind, x, s, o = {}) { this.things.push({ id: this.uid++, kind, x, s, y: 0, r: (SIZE[kind] || 1) * (this.half < 6 ? 0.75 : 1), ...o }); }
  get progress() { return this.status === 'won' ? 1 : pct(this.s, this.len); }

  hit(why) {
    if (this.mercy > 0 || this.o.god) return;
    this.hits--; this.mercy = T.driveMercyS; this.v *= 0.55; this.mistakes++; this.emit('crash');
    if (this.hits <= 0) this.lose(why);
  }
  // input: mx steer, mz (negative = forward/boost), use/alt held = dive or hold still
  tick(dt, I) {
    const C = this.C, steer = clamp(I.mx || 0, -1, 1), climb = C.air ? clamp(-(I.mz || 0), -1, 1) : 0;
    this.mercy -= dt;
    const wantBoost = !C.air && ((I.mz || 0) < -0.4 || I.sprint) && this.boost > 0.05, brake = !C.air && (I.mz || 0) > 0.4;
    const hold = !!C.dive && !!(I.use || I.alt || I.fire) && this.breath > 0.02;
    this.holding = hold; this.breath = clamp(this.breath + (hold ? -dt / (C.sharks ? 8 : 4) : dt / 3), 0, 1);
    this.under = damp(this.under, hold ? 1 : 0, 8, dt);
    this.boost = clamp(this.boost + (wantBoost ? -0.3 : 0.12) * dt, 0, 1); this.boosting = wantBoost;
    let target = C.speed * (wantBoost ? T.driveBoost : brake ? 0.65 : 1); if (hold && C.sharks) target = 0;
    this.v = approach(this.v, target, C.speed * (hold ? 3 : 0.8) * dt);
    const lat = T.steerMps * clamp(this.half / 6, 0.7, 1.5) * (hold && C.sharks ? 0 : 1);
    this.vx = damp(this.vx, steer * lat, T.steerAccelPerS, dt); this.vy = damp(this.vy, climb * lat * 0.7, T.steerAccelPerS, dt);
    this.x = clamp(this.x + this.vx * dt, -this.half, this.half); this.y = clamp(this.y + this.vy * dt, -4.5, 4.5);
    const s0 = this.s; this.s += this.v * dt;
    const body = C.ride === 'foot' || C.ride === 'swim' || C.ride === 'bicycle' ? 0.4 : 0.9;

    for (const t of this.things) {
      if (t.gone || t.s > this.s + 1 || t.s < s0 - 1) continue;
      const dx = Math.abs(t.x - this.x), dy = C.air ? Math.abs(t.y - this.y) : 0, d = Math.hypot(dx, dy);
      if (t.pick || t.soft) { if (d < (C.air ? 3.2 : 1.8)) { t.gone = true; this.got++; this.bonus += t.soft ? 10 : 25; this.boost = Math.min(1, this.boost + 0.15); this.emit(t.soft ? 'smash' : 'pick', { id: t.id, x: t.x, y: t.y, s: t.s, n: this.got }); } continue; }
      if (t.kind === 'fire' && this.under > 0.5) continue;
      if (d < t.r * 0.8 + body) { t.gone = true; t.struck = true; this.hit({ swim: 'You were too battered to swim on.', uboat: 'A mine broke the hull.', foot: 'You were stopped short.', pamboat: 'The pamboat broke up on the reefs.' }[C.ride] || 'You crashed short of the destination.'); }
      else if (!t.near && t.s <= this.s) { t.near = true; if (d < t.r + body + T.nearMissM) { this.bonus += 15; this.emit('near'); } }
    }
    if (C.strikes) {
      this.strikeT -= dt;
      if (this.strikeT <= 0) { this.strikeT = this.r.range(2.5, 4) * (this.easy ? 1.4 : 1); const st = { x: clamp(this.x + this.r.range(-1, 1), -this.half, this.half), w: 1.8, t: 1.5, T: 1.5, id: this.uid++ }; this.strikes.push(st); this.emit('warn'); }
      for (const st of this.strikes) { st.t -= dt; if (st.t <= 0) { this.emit('strike', { x: st.x }); if (Math.abs(st.x - this.x) < st.w && !(C.dive && this.under > 0.5)) this.hit(C.ride === 'uboat' ? 'Depth charges broke the hull.' : 'You were caught in the open.'); } }
      this.strikes = this.strikes.filter(s => s.t > 0);
    }
    if (C.sharks) {
      if (!this.shark) { this.sharkT -= dt; if (this.sharkT <= 0) { this.shark = { t: 0, warn: 1.8, stay: 3 }; this.emit('shark'); } }
      else {
        const k = this.shark; k.t += dt;
        if (k.t > k.warn && this.v > C.speed * 0.3) { this.hit('Thrashing drew the sharks in.'); k.t = k.warn + k.stay; }
        if (k.t > k.warn + k.stay) { this.shark = null; this.sharkT = this.r.range(5, 8); this.emit('clear'); }
      }
    }
    if (this.lead) {
      const L = this.lead; L.x = Math.sin(this.t * 0.45 + L.ph) * this.half * 0.7;
      if (C.lead) {
        L.s = this.s + C.speed * 1.2; const inside = Math.abs(L.x - this.x) < (C.lead === 'shadow' ? 2.6 : 3);
        this.inside = inside; this.meter = clamp(this.meter + (inside ? 0.08 : -(this.easy ? 0.06 : 0.1)) * dt, 0, 1);
        if (inside) this.bonus += dt * 5;
        if (this.meter <= 0 && !this.o.god) this.lose(C.lead === 'shadow' ? 'U-691 slipped out of the shadow and was heard.' : 'You lost the caravan.');
      } else {
        L.s += C.speed * 0.93 * dt; if (Math.abs(L.s - this.s) < 3 && Math.abs(L.x - this.x) < 2.2) { this.s = Math.min(this.s, L.s - 3); this.v = Math.min(this.v, C.speed * 0.8); if (this.mercy <= 0) { this.emit('bump'); this.mercy = 1; } }
        if (this.s > L.s + 6 && !this.passed) { this.passed = true; this.bonus += 200; this.emit('passed'); this.win(); }
      }
    }
    if (this.need && this.got + this.things.filter(t => t.pick && !t.gone && t.s > this.s).length < this.need) this.lose('Too many markers missed.');
    if (this.s >= this.len && !this.over) {
      if (C.chase && !this.passed) return this.lose('The pig truck stayed ahead all the way.');
      this.bonus = Math.round(this.bonus + this.hits * 30); this.win();
    }
  }

  auto() {
    const C = this.C, I = { mx: 0, mz: 0 };
    let tx = this.x * 0.98, ty = 0;
    const ahead = this.things.filter(t => !t.gone && t.s > this.s - 1 && t.s < this.s + C.speed * 1.6);
    const obs = ahead.filter(t => !t.pick && !t.soft), pick = ahead.find(t => t.pick || t.soft);
    if (pick) { tx = pick.x; ty = pick.y; }
    if (this.lead) tx = C.chase ? (this.lead.x > 0 ? this.lead.x - 4 : this.lead.x + 4) : this.lead.x;
    // score candidate lanes
    let best = tx, bs = 1e9;
    for (let x = -this.half; x <= this.half + 0.01; x += this.half / 8) {
      let sc = Math.abs(x - tx) + Math.abs(x - this.x) * 0.3;
      for (const o of obs) { const gapT = Math.max(0, (o.s - this.s) / C.speed); if (C.air && Math.abs(o.y - ty) > 3) continue; const clear = o.r * 0.8 + 1.5; if (Math.abs(o.x - x) < clear) sc += 60 / (0.2 + gapT); else if (gapT < 0.5 && (o.x - this.x) * (o.x - x) < 0) sc += 40; }
      for (const st of this.strikes) if (Math.abs(st.x - x) < st.w + 1) sc += 40;
      if (C.chase && Math.abs(this.lead.s - this.s) < 15 && Math.abs(this.lead.x - x) < 3.2) sc += 20;
      if (sc < bs) { bs = sc; best = x; }
    }
    I.mx = clamp((best - this.x) * 1.2 - this.vx * 0.05, -1, 1);
    if (C.air) I.mz = -clamp((ty - this.y) * 0.8, -1, 1); else if (C.chase || (!obs.length && this.boost > 0.5)) I.mz = this.boost > 0.2 || (this.boosting && this.boost > 0.05) ? -1 : 0;
    if (this.shark) I.use = true; else if (C.dive && this.strikes.some(s => s.t < 0.5)) I.use = true;
    return I;
  }
}
