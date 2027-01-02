// Dragonfly, the pedal-powered sky-bike, flying inside the spinning cylinder.
// Positions are in the Rama frame. Long legs are compressed for play.
import { Mode } from './base.js';
import { T } from '../tuning.js';
import { W, toXYZ, gAt, floorR } from '../world.js';
import { clamp, damp, noise1, smooth, wrap } from '../util.js';

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const rot = (v, ax, a) => { const c = Math.cos(a), s = Math.sin(a), x = cross(ax, v), d = dot(ax, v) * (1 - c); return [v[0] * c + x[0] * s + ax[0] * d, v[1] * c + x[1] * s + ax[1] * d, v[2] * c + x[2] * s + ax[2] * d]; };
export const V3 = { add, sub, dot, cross, len, norm, rot };

// Little Horn tips in the Rama frame (model x, z -> world x, -y).
export const hornTip = i => { const a = i * Math.PI / 3; return [3000 * Math.cos(a), -3000 * Math.sin(a), W.horn.tip + 6500 - 4200]; };
export const HORN6 = (() => { const t = hornTip(5); return [t[0] * 0.72, t[1] * 0.72, 47600]; })();

// gate: [position, radius, action] action: 'stop' hover, 'use' press, 'hold' hold still.
const ROUTES = {
  trial: { k: 4, start: [0, -60, 250], gates: { hover: [[0, -40, 700], 160, 'stop'], low: [toXYZ(0, 1500, 1600), 220], orbit: [toXYZ(0.25, 1600, 2600), 220], home: [[0, -300, 900], 200], dock: [[0, -60, 300], 120, 'stop'] }, via: { orbit: [toXYZ(0.12, 1700, 2200)], home: [toXYZ(0.15, 900, 1700)] } },
  cross: { k: 22, start: [0, -300, 3000], gates: { ny: [toXYZ(0, 1800, 24000), 700, 'hold'], cliff: [toXYZ(0, 1500, 30000), 900], pano: [toXYZ(0.3, 1200, 32000), 900, 'use'], rest: [toXYZ(0.2, 900, 35000), 900, 'stop'] }, via: { ny: [toXYZ(0, 800, 9000), toXYZ(0.4, 1400, 15000), toXYZ(0, 1600, 20000)] } },
  horns: { k: 8, start: toXYZ(0.2, 700, 39500), gates: { tip: [[0, -150, 43100], 300, 'stop'], stick: [[0, -120, 43300], 300, 'use'], tap: [[0, -120, 43300], 300, 'use'], scan: [HORN6, 450] }, via: { scan: [[HORN6[0] * 0.5, HORN6[1] * 0.5, 45500]] } },
  escape: { k: 7, start: HORN6, gates: { clear: [[HORN6[0] * 0.2, HORN6[1] * 0.2, 42500], 600] }, via: { clear: [[HORN6[0] * 0.6, HORN6[1] * 0.6, 45000]] } },
  storm: { k: 7, start: [0, -400, 41500], gates: { halt: [[0, -400, 42200], 500, 'stop'], flee: [[0, -700, 39000], 700], run: [toXYZ(0.1, 1500, 35000), 800] }, via: { run: [[300, -1100, 37000]] } },
  crash: { k: 6, start: toXYZ(0.1, 1500, 35000), gates: { land: [toXYZ(0.3, W.southR, 34200), 600] } },
};

// Where the Horns lie off the nose of the spiralling wreck: dead ahead while the crown of fire turns.
const spiralAt = u => { const x = 0.4 - u; return x * T.crashSpiralRad * (0.5 + Math.min(0.8, 2.5 * Math.abs(x))); };

// Twelve survey stations for the shared expedition.
export const SURVEY = [
  ['Stairway Beta', toXYZ(W.stairs[1], 2500, 3000)], ['Paris', toXYZ(-0.06, 5500, 12500)], ['Moscow', toXYZ(1.5, 5500, 13500)], ['Peking', toXYZ(3.3, 5000, 9500)],
  ['Tokyo', toXYZ(-2.6, 5500, 15500)], ['New York', toXYZ(0, 5500, 24500)], ['The far sea', toXYZ(3.1, 5000, 24000)], ['Southern cliff', toXYZ(1.6, 5000, 30000)],
  ['Copernicus', toXYZ(0.32, 5000, 33500)], ['Tycho', toXYZ(0.32 + 2.094, 5000, 36000)], ['Kepler', toXYZ(0.32 + 4.189, 5000, 34500)], ['Big Horn', [0, -900, 42000]],
];

export class Fly extends Mode {
  constructor(g) {
    super(g);
    this.survey = this.kind === 'survey';
    const R = this.R = this.survey ? { k: 30, start: toXYZ(g.R() * 6.28, 2500, 20000), gates: Object.fromEntries(SURVEY.map((s, i) => ['s' + i, [s[1], 900]])) } : ROUTES[this.kind];
    this.seq = !this.survey; this.shareable = this.survey;
    this.pos = R.start.slice(); this.k = R.k;
    for (const t of g.tasks) { const [q, r, act] = R.gates[t.id]; Object.assign(t, { q, x: q[0], y: q[1], z: q[2], r: r * (g.opts.assist ? 1.3 : 1), act: act || 'pass', via: (R.via?.[t.id] || []).map(v => ({ q: v, got: false })) }); }
    const first = this.survey ? [0, 0, 40000] : g.tasks[0].q;
    this.up = this.upAt(this.pos, [0, 1, 0]);
    this.dir = norm(sub(first, this.pos));
    if (this.kind === 'crash') { // falling away from the Horns in a flat spiral
      const south = norm(add([0, 0, 1], this.up, -this.up[2])), flat = rot(south, this.up, spiralAt(0));
      this.dir = norm(add(flat.map(v => v * Math.cos(T.crashGlideRad)), this.up, Math.sin(T.crashGlideRad)));
    }
    this.v = this.kind === 'crash' ? 30 : 8; this.stam = 1; this.strain = 0; this.bank = 0; this.pedal = 0; this.cad = 0; this.t = 0; this.gust = 0; this.field = 0;
    this.total = 0; let prev = this.pos; for (const t of g.tasks) { t.leg = len(sub(t.q, prev)); this.total += t.leg; prev = t.q; }
    this.sync();
  }
  upAt(p, fallback) { const r = Math.hypot(p[0], p[1]); if (r < 150) return fallback; const u = [-p[0] / r, -p[1] / r, 0]; return norm(add(fallback.map(v => v * (1 - smooth((r - 150) / 600))), u, smooth((r - 150) / 600) + 1e-3)); }
  get r() { return Math.hypot(this.pos[0], this.pos[1]); }
  get pad() { return { act: this.near ? 'Act' : null, alt: 'Brake', run: 'Sprint', move: true }; }
  get hint() { return { trial: 'Dragonfly cruises on her own. Near the axis you are weightless; further out, weight returns.', cross: 'Fly south along the axis. Rest when your legs tire.', horns: 'Approach the tip of Big Horn.', escape: 'Fly clear of the magnetic field.', storm: 'Fight the gusts. Sprinting in turbulence strains the wings.', crash: 'Glide down toward open ground and flare before you touch.', survey: 'Map all twelve stations with your crew. Every station anyone reaches counts for all.' }[this.kind]; }
  aid() { this.stam = 1; this.strain = 0; }
  get target() {
    if (!this.survey) { const t = this.g.next; if (!t) return null; const v = t.via.find(v => !v.got); return v ? { q: v.q, via: v, t } : { q: t.q, t }; }
    let best = null, bd = 1e9; for (const t of this.g.tasks) if (!t.done) { const d = len(sub(t.q, this.pos)); if (d < bd) { bd = d; best = t; } }
    return best && { q: best.q, t: best };
  }
  save() { return this.kind === 'crash' ? null : {}; }
  // Resume at the last gate passed.
  restore() {
    const last = this.g.tasks.filter(t => t.done).at(-1); if (!last) return;
    this.pos = last.q.slice(); this.up = this.upAt(this.pos, [0, 1, 0]);
    const t = this.target; if (t && len(sub(t.q, this.pos)) > 1) this.dir = norm(sub(t.q, this.pos));
    this.sync();
  }
  sync() { const p = this.p; [p.x, p.y, p.z] = this.pos; }
  progress() {
    if (this.survey) return this.g.tasks.filter(t => t.done).length / this.g.tasks.length;
    if (this.kind === 'crash') return clamp((this.r - 1500) / (W.southR - 1600), 0, 1);
    let d = 0; for (const t of this.g.tasks) { if (t.done) d += t.leg; else { d += clamp(t.leg - len(sub(t.q, this.pos)), 0, t.leg); break; } }
    return clamp(d / (this.total || 1), 0, 1);
  }
  idle(dt) { this.t += dt; this.bank = damp(this.bank, 0, 3, dt); if (this.kind !== 'crash') { this.v = damp(this.v, 0, 1, dt); this.pos = add(this.pos, this.dir, this.v * this.k * dt); this.sync(); } }

  step(dt, inp) {
    const g = this.g; this.t += dt;
    const r = this.r, gr = gAt(r), crash = this.kind === 'crash';
    // keep "up" toward the axis
    const want = this.upAt(this.pos, this.up);
    this.up = norm(add(this.up, sub(want, this.up), 1 - Math.exp(-2 * dt)));
    let right = norm(cross(this.dir, this.up));
    let turn = clamp(inp.mx + inp.lx * 20, -1, 1), climb = clamp(inp.my + inp.ly * 20, -1, 1);
    if (crash) {
      // Left alone, the wreck spirals down and swings past the Horns while they burn.
      const u = this.progress(), free = 1 - Math.min(1, Math.abs(turn) * 2), err = wrap(this.aim([0, 0, 45000]).yaw - spiralAt(u));
      turn += clamp(err * 2, -1, 1) * (T.crashPullRadS / T.flyTurnRadS) * free * (1 - smooth((u - 0.7) / 0.15));
      if (Math.abs(climb) < 0.1) climb = clamp((T.crashGlideRad - Math.asin(clamp(dot(this.dir, this.up), -1, 1))) * 2, -0.5, 0.5);
    }
    this.dir = rot(this.dir, this.up, -turn * T.flyTurnRadS * dt);
    right = norm(cross(this.dir, this.up));
    const pitch = Math.asin(clamp(dot(this.dir, this.up), -1, 1));
    const lim = crash ? [-0.9, -0.1] : [-1.2, 1.2];
    const np = clamp(pitch + climb * T.flyPitchRadS * dt, lim[0], lim[1]);
    this.dir = norm(rot(this.dir, right, np - pitch));
    this.bank = damp(this.bank, -turn * 0.6, 4, dt);

    const tgt = this.target;
    const pedal = !crash && !inp.alt && !inp.coast;
    const sprint = pedal && inp.run && this.stam > 0.05;
    if (crash) {
      this.v = damp(this.v, 26 - np * 20, 1, dt);
      this.pos = add(this.pos, this.up, -T.crashSinkMs * this.k * dt * (0.8 + 0.5 * this.progress()) * g.pace);
      this.dir = norm(add(this.dir, right, noise1(this.t, 2) * 0.12 * dt));
      this.cad = damp(this.cad, 5, 3, dt); // the propeller still bites
      // it must come down on land
      if (this.pos[2] < W.sea1 + 1500 || this.pos[2] > W.domeZ - 1500) this.pos[2] = clamp(this.pos[2], W.sea1 + 1500, W.domeZ - 1500);
    } else {
      const top = pedal ? T.flyMaxMs * (sprint ? 1.4 : 0.8) * (this.stam < 0.05 ? 0.6 : 1) * (g.boost > 0 ? 1.3 : 1) : 0;
      this.v += (top - this.v) * (1 - Math.exp(-(inp.alt ? 2.5 : pedal ? 0.9 : T.flyDrag) * dt));
      this.stam = clamp(this.stam + (sprint ? -T.flySprintDrain / g.ease : pedal ? -T.flyStaminaDrain * 0.25 * (0.3 + gr * 4) : T.flyRegen) * dt, 0, 1);
      this.cad = damp(this.cad, pedal ? (sprint ? 11 : 7) : 0, 4, dt); this.pedal += this.cad * dt;
      // weight returns away from the axis
      this.pos = add(this.pos, this.up, -gr * T.flySinkPerG * 0.15 * this.k * dt * (this.v < 5 ? 0.3 : 1));
    }
    this.pos = add(this.pos, this.dir, this.v * this.k * (sprint ? 1 : g.pace) * dt);

    // weather
    this.warn = '';
    if (this.kind === 'storm' && g.tasks[0].done) {
      this.gust = Math.max(0, noise1(this.t * 0.5, 7)) * 1.6;
      const side = noise1(this.t * 0.7, 9);
      this.pos = add(this.pos, right, side * T.flyGustAccel * 6 * dt * this.k * 0.5);
      this.pos = add(this.pos, this.up, this.gust * T.flyGustAccel * 2 * dt * this.k * 0.5);
      const hurt = this.gust > 0.6 && sprint;
      this.strain = clamp(this.strain + (hurt ? T.flyStrainPerS / g.ease : -T.flyStrainHeal) * dt, 0, 1);
      if (this.gust > 0.6) { this.warn = 'Gust! Ease off the pedals.'; if (!this.gusting) g.emit('gust'); }
      this.gusting = this.gust > 0.6;
      if (this.strain >= 1) { g.fail('The main spar gave way in the turbulence.'); return; }
    }
    if (this.kind === 'escape') { this.field = clamp(1 - len(sub(this.pos, HORN6)) / 3500, 0, 1); if (this.field > 0.3) this.warn = 'Magnetic interference'; }

    // keep clear of the shell and Big Horn
    const rr = this.r, fl = floorR(clamp(this.pos[2], 0, W.len - 1)) - (crash ? 0 : 250);
    if (!crash && rr > fl) { const k = Math.max(0, fl) / rr; this.pos[0] *= k; this.pos[1] *= k; }
    this.pos[2] = clamp(this.pos[2], 150, 48200);
    if (this.pos[2] > W.horn.tip) { const hr = 700 * ((this.pos[2] - W.horn.tip) / 6500) ** 1.15 + 120; if (rr < hr) { const k = hr / (rr || 1); this.pos[0] = (this.pos[0] || 1) * k; this.pos[1] *= k; } }
    this.sync();

    const alt = floorR(this.pos[2]) - this.r;
    this.meters = [{ id: 'g', label: 'Gravity', v: gr / 0.6, text: `${gr.toFixed(2)} g` }, { id: 'h', label: 'Altitude', v: clamp(alt / 8000, 0, 1), text: `${(Math.max(0, alt) / 1000).toFixed(1)} km` }];
    if (!crash) this.meters.push({ id: 'stam', label: 'Stamina', v: this.stam, warn: this.stam < 0.2 });
    if (this.kind === 'storm') this.meters.push({ id: 'strain', label: 'Wing strain', v: this.strain, warn: this.strain > 0.5 });

    this.near = null; this.prompt = '';
    if (crash) {
      const t = g.tasks[0];
      if (alt < 500) { this.near = t; this.prompt = t.label; if (g.takeBuf() || inp.alt) { g.complete(t, { perfect: alt < 250 }); return; } }
      if (alt <= 20) g.complete(t);
      return;
    }
    if (!tgt) return;
    if (this.survey) { for (const t of g.tasks) if (!t.done && len(sub(t.q, this.pos)) < t.r) g.complete(t); return; }
    const d = len(sub(tgt.q, this.pos)), t = tgt.t;
    if (tgt.via) {
      if (d < t.r * 1.2) { tgt.via.got = true; g.stats.perfect++; g.add(T.ptsPerfect, 'On course'); g.emit('gate'); }
      else if (len(sub(t.q, this.pos)) < len(sub(t.q, tgt.q)) - t.r) tgt.via.got = true; // bypassed
      return;
    }
    if (d > t.r) { t.k = 0; return; }
    if (t.act === 'pass') g.complete(t);
    else if (t.act === 'use') { this.near = t; this.prompt = t.label; if (g.takeBuf()) g.complete(t); }
    else {
      this.near = t; this.prompt = t.act === 'stop' ? 'Brake to a stop' : 'Hold steady for the camera';
      if (inp.alt || inp.act || this.v < 6) { this.v = damp(this.v, 0, 4, dt); t.k += dt / 1.2; if (t.k >= 1) g.complete(t); }
    }
  }
  // Steering error toward a point, in the bike's frame.
  aim(q) {
    const to = norm(sub(q, this.pos)), right = norm(cross(this.dir, this.up));
    const flat = norm(add(this.dir, this.up, -dot(this.dir, this.up))), tf = norm(add(to, this.up, -dot(to, this.up)));
    const yaw = Math.atan2(dot(tf, right), dot(tf, flat));
    const pitch = Math.asin(clamp(dot(to, this.up), -1, 1)) - Math.asin(clamp(dot(this.dir, this.up), -1, 1));
    return { yaw, pitch };
  }
  bot() {
    const tgt = this.target; if (!tgt) return {};
    const { yaw, pitch } = this.aim(tgt.q);
    if (this.kind === 'crash') return this.progress() < 0.7 ? {} : { mx: clamp(yaw * 2, -1, 1), my: -0.3, actP: !!this.near };
    if (this.near) return tgt.t.act === 'use' ? { actP: true } : { alt: true };
    return { mx: clamp(yaw * 3, -1, 1), my: clamp(pitch * 3, -1, 1), run: this.stam > 0.5 && this.gust < 0.4 && Math.abs(yaw) < 0.5 };
  }
}
