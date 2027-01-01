// Runs story jobs step by step, plus the endless side fares.
import { STORY, CAST } from './story.js';
import { STOPS } from './places.js';
import { city, route, routeLength, nearestEdge, DISTRICTS } from './city.js';
import { clamp, dist } from './util.js';
import { makePerson, makeCow, POSE } from './folk.js';
import { makePilot, pilot } from './pilot.js';
import { T } from './tuning.js';

const FARE_LINES = ['Bhaiya, meter se chaloge? …Miracle!', 'Take the shortcut. No, the other shortcut.', 'My flight leaves in— just drive, just drive!', 'I have exact change today. Write this date down.', 'Is the radio always this good?', 'Left at the signal. The signal that used to work.', 'Please, no bumps. I’m carrying a three-tier cake.', 'You drive better than my son-in-law. Low bar, but still.'];

export class Missions {
  constructor(g) {
    this.g = g; this.cur = null; this.npcs = new Map(); this.fare = null; this.retry = null; this.retryPoint = null; this.fails = 0;
  }
  get active() { return !!this.cur; }
  get noCall() { return !!this.cur && ['lead', 'fight', 'talk'].includes(this.step_?.t); }
  done(i) { return !!(this.g.save.done & (1 << i)); }
  available() { return STORY.map((m, i) => i).filter((i) => !this.done(i) && (STORY[i].needs || []).every((n) => this.done(n))); }
  get finished() { return STORY.every((m, i) => this.done(i)); }

  // ------------------------------------------------------------ lifecycle
  start(i) {
    const g = this.g, m = STORY[i];
    if (this.cur || !m) return false;
    this.endFare(true);
    this.retry = null;
    this.cur = { i, m, si: -1, t: 0, cars: {}, bonus: 1, ents: [], group: 0 };
    g.street.suspend(true);
    g.noHeat = !!m.calm;
    for (const n of this.npcs.values()) this.drop(n);
    this.npcs.clear();
    g.emit('missionStart', { m, i });
    this.say(m.intro);
    this.next();
    return true;
  }
  say(lines) { if (lines) for (const [who, text] of lines) this.g.emit('say', { who, name: CAST[who].name, color: CAST[who].color, text }); }

  next() {
    const c = this.cur;
    c.si++;
    if (c.si >= c.m.steps.length) return this.pass();
    const s = (this.step_ = c.m.steps[c.si]);
    c.st = { t: 0, n: 0, limit: s.limit ? s.limit * (this.g.assist ? 1.5 : 1) + Math.min(30, this.fails * 10) : 0, care: 100 };
    this.enterStep(s, c, c.st);
    if (s.say) this.say(s.say);
    if (this.cur === c && c.si >= 0) this.g.emit('objective', { text: this.text });
  }
  cleanup() {
    const g = this.g, c = this.cur;
    if (!c) return;
    for (const e of c.ents) {
      if (e.kind === 'car') { e.mission = false; e.keep = false; e.locked = false; e.target = e.rival = false; if (e.mode === 'ai') { e.mode = 'loose'; e.driver = null; e.ai = null; if (!g.traffic.recover(Object.assign(e, { driver: 'npc' }))) e.driver = null; } }
      else if (e.kind === 'cow') { e.follow = null; if (e.temp) { e.hx = e.x; e.hz = e.z; e.home = true; e.sitT = 1; e.t = 30; } }
      else if (e.kind === 'foe') { if (e.hp > 0) e.gone = true; }
      else { e.keep = false; e.ghost = false; e.state = 'flee'; e.t = 3; e.idlePose = 0; }
    }
    g.foes = g.foes.filter((f) => !f.gone);
    g.noHeat = false; g.police.cap = 0;
    g.police.floor = 0; g.police.hold = 0; g.traffic.density = 1;
    this.cur = null; this.step_ = null;
    g.street.suspend(false);
  }
  pass() {
    const g = this.g, { m, i, bonus } = this.cur;
    const first = !this.done(i);
    const reward = Math.round((m.reward * bonus * (first ? 1 : 0.4)) / 10) * 10;
    this.cleanup();
    g.police.clear();
    g.save.done |= 1 << i; g.stats.missions++; this.fails = 0;
    g.earn(reward, true);
    g.player.cheerT = 2.5;
    this.say(m.outro);
    g.emit('missionPass', { m, i, reward, first, last: this.finished && first });
  }
  fail(why) {
    if (!this.cur) return;
    const { m, i } = this.cur;
    this.cleanup();
    this.g.police.clear();
    this.fails++;
    this.retry = { i, t: 0 };
    this.g.emit('missionFail', { m, i, why });
  }
  abandon() { if (this.cur) { this.fail('You walked away from the job.'); this.retry = null; } }
  restart() {
    if (!this.retry) return;
    const { i } = this.retry, m = STORY[i], g = this.g, p = g.player;
    this.retry = null;
    if (p.car && (p.car.wrecked || p.car.hp < p.car.spec.hp * 0.5)) { const c = p.car; g.exit(true); c.dead = true; }
    const n = nearestEdge(m.start.x, m.start.z);
    const a = Math.atan2(n.e.dx, n.e.dz);
    g.teleport(m.start.x, m.start.z, a);
    p.hp = T.footMaxHp;
    if (!p.car) { const c = g.spawnCar('hatch', m.start.x, m.start.z, a, 3); c.mine = true; g.enter(c, true); }
    this.start(i);
  }

  // ------------------------------------------------------------ entity helpers
  car(key, x, z, a, v = 0, o = {}) {
    const c = this.g.spawnCar(key, x, z, a, v);
    Object.assign(c, { mission: true, keep: true, mine: true }, o);
    this.cur.ents.push(c); return c;
  }
  ai(key, x, z, a, v, o = {}) {
    const c = this.car(key, x, z, a, v, { mode: 'ai', driver: 'rival', ai: makePilot({ aggr: 0.8 }), locked: true, mine: false, ...o });
    return c;
  }
  person(who, x, z, o = {}) {
    const p = makePerson(x, z, { look: CAST[who]?.look || 'shirt', who, tint: 3 + (who.length * 5), keep: true, ghost: true, state: 'idle', pace: 3.5, ...o });
    this.g.crowd.list.push(p); this.cur?.ents.push(p); return p;
  }

  enterStep(s, c, st) {
    const g = this.g, p = g.player;
    if (s.setup === 'gauri') {
      const cow = makeCow(s.at.x, s.at.z + 4, 2.2, 1); cow.sit = cow.sitT = 1; cow.temp = true; cow.name = 'Gauri'; cow.maxMps = 5.5;
      g.cows = g.cows.filter((w) => !w.temp);
      g.cows.push(cow); c.cow = cow; c.ents.push(cow);
    }
    if (s.setup === 'lorry') {
      const y = city.spots.towyard;
      c.cars.lorry = this.car('truck', y.x + 4, y.z + 2, -Math.PI / 2, 0, { locked: true, tough: 0.45, pep: 1.15 });
      const f = c.m.steps[c.si + 1];
      this.spawnGroup(f, f.at, 'idle');
    }
    switch (s.t) {
      case 'car':
        if (s.spawn) {
          const q = s.spawn;
          // park the loaner just clear of the player
          let { x, z } = q; if (Math.hypot(x - p.x, z - p.z) < 5) { x += Math.sin(q.a) * 7; z += Math.cos(q.a) * 7; }
          c.cars.main = this.car(q.key, x, z, q.a, q.v, { wedding: !!q.wedding, tough: q.tough || 0.5 });
          st.car = c.cars.main;
        } else if (s.key) { st.car = c.cars[s.key]; st.car.locked = false; }
        break;
      case 'deliver': st.left = s.drops.slice(); break;
      case 'pickup': {
        const n = nearestEdge(s.at.x, s.at.z), dx = s.at.x - n.x, dz = s.at.z - n.z, l = Math.hypot(dx, dz) || 1, k = (n.e.w + 1.2) / l;
        st.ped = this.person(s.who, n.x + dx * k, n.z + dz * k, { idlePose: POSE.HALT, a: Math.atan2(-dx, -dz) });
        break;
      }
      case 'goto': st.d0 = Math.max(1, dist(p, s.at)); break;
      case 'lead': c.cow.follow = p; c.cow.hold = false; c.cow.trail = []; break;
      case 'fight': {
        if (c.cow) c.cow.hold = true;
        if (!s.pre) {
          let at = s.at;
          if (s.near === 'target') at = { x: c.target.x, z: c.target.z };
          this.spawnGroup(s, at, 'chase');
        } else for (const f of c.foes) { f.wake = 26; }
        break;
      }
      case 'heat': g.police.set(s.stars, 'Stolen from the impound'); g.police.hold = s.hold || 15; g.police.cap = s.stars; break;
      case 'jumps': st.left = s.ramps.slice(); g.traffic.density = 1; break;
      case 'style': g.traffic.density = 1.25; break;
      case 'race': {
        st.cp = 0; st.route = s.route.map(([x, z]) => ({ x, z }));
        const me = p.car;
        c.rivals = [];
        for (let k = 0; k < s.rivals; k++) {
          const ahead = 16 + k * 9, side = k ? 3 : -1;
          const r = this.ai(k ? 'hatch' : 'suv', me.x + Math.sin(me.a) * ahead + Math.cos(me.a) * side, me.z + Math.cos(me.a) * ahead - Math.sin(me.a) * side, me.a, k ? 2 : 1, { rival: true, cp: 0 });
          r.color = k ? 0x7c4dff : 0x4a148c; r.ai.cruise = 25; r.hp = 400;
          c.rivals.push(r);
        }
        break;
      }
      case 'chase': {
        st.route = s.route.map(([x, z]) => ({ x, z }));
        const a = Math.atan2(st.route[0].x - s.from.x, st.route[0].z - s.from.z);
        const t = (c.target = this.ai(s.key, s.from.x, s.from.z, a, 0, { target: true, armored: true, cp: 0, thp: s.hp }));
        t.color = 0x8e24aa; t.ai.cruise = 24; t.ai.aggr = 1;
        c.escorts = [];
        for (let k = 0; k < (s.escorts || 0); k++) {
          const e = this.ai('tow', s.from.x + Math.sin(a) * (14 + k * 12), s.from.z + (k ? 3 : -3), a, 0, { rival: true, escort: true });
          e.hp = 90; c.escorts.push(e);
        }
        st.said = 0;
        break;
      }
    }
  }
  spawnGroup(s, at, state) {
    const g = this.g, c = this.cur;
    c.group++; c.foes = [];
    const n = s.group.length;
    s.group.forEach((type, k) => {
      const a = (k / n) * 6.283 + 0.6, r = s.near ? 5 : 4;
      let x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r;
      if (state === 'chase' && !s.near) { const p = g.player, d = dist(p, at) || 1; x = at.x + ((at.x - p.x) / d) * 8 + Math.cos(a) * 3; z = at.z + ((at.z - p.z) / d) * 8 + Math.sin(a) * 3; }
      const f = g.addFoe(type, x, z, { group: 'm' + c.group, state, wake: 18 });
      if (this.fails > 1 || g.assist) f.hp = f.maxHp = f.hp * 0.75;
      c.foes.push(f); c.ents.push(f);
    });
  }

  // ------------------------------------------------------------ per step
  get needCar() {
    const s = this.step_, c = this.cur;
    if (!s) return null;
    if (s.key) return c.cars[s.key];
    if (s.t === 'race' || s.t === 'chase' || ((s.t === 'style' || s.t === 'jumps' || s.t === 'goto') && c.cars.main)) return s.needCar || s.t === 'race' || s.t === 'chase' ? c.cars.main || 'any' : null;
    return s.needCar || s.t === 'deliver' || s.t === 'pickup' ? 'any' : null;
  }

  step(dt) {
    const g = this.g, p = g.player;
    if (this.retry) { this.retry.t += dt; if (this.retry.t > 14 && !p.down) this.retry = null; }
    this.stepFare(dt);
    if (!this.cur) { if (!g.spectator) this.stepGivers(dt); return; }
    if (p.down) return;
    const c = this.cur, s = this.step_, st = c.st;
    c.t += dt; st.t += dt;

    // mission vehicles must survive
    for (const k in c.cars) if (c.cars[k].wrecked || c.cars[k].dead) return this.fail(`The ${c.cars[k].spec.name} is scrap now.`);
    const need = this.needCar;
    const wrong = need && (!p.car || (need !== 'any' && p.car !== need));
    st.wrong = !!wrong && s.t !== 'car';
    if (st.limit) {
      st.limit -= dt;
      if (st.limit < 10 && Math.ceil(st.limit) !== st.tick) { st.tick = Math.ceil(st.limit); g.emit('tick', { n: st.tick }); }
      if (st.limit <= 0) return this.fail('Out of time.');
    }
    // rivals and targets keep driving whatever the player does
    if (s.t === 'race') this.stepRace(s, c, st, dt);
    if (s.t === 'chase') this.stepChase(s, c, st, dt);
    if (this.cur !== c || this.step_ !== s) return;
    if (st.wrong) { st.away = (st.away || 0) + dt; if (need !== 'any' && st.away > 25) this.fail('You abandoned the vehicle.'); return; }
    st.away = 0;
    const slow = !p.car || Math.abs(p.car.v) < 7;

    switch (s.t) {
      case 'car':
        if (p.car && (!st.car || p.car === st.car)) { if (s.seats && p.car.spec.seats < s.seats) break; this.next(); }
        break;
      case 'foot': if (!p.car && !p.ride) this.next(); break;
      case 'deliver': {
        const d = st.left[0];
        if (dist(p, d) < 8) {
          st.left.shift(); st.n++;
          g.emit('checkpoint', { x: d.x, z: d.z, n: st.n });
          this.say([d.say]);
          if (!st.left.length) { if (st.t < s.par) c.bonus += 0.25; this.next(); }
        }
        break;
      }
      case 'pickup': {
        const d = dist(p, s.at);
        if (!st.boarding && d < 11 && slow) { st.boarding = true; st.ped.state = 'goto'; st.ped.pace = 5; }
        if (st.boarding) {
          st.ped.gx = p.x; st.ped.gz = p.z; st.ped.state = 'goto';
          if (dist(st.ped, p) < 2.6 || (st.bt = (st.bt || 0) + dt) > 3) { this.drop(st.ped); g.emit('checkpoint', { x: p.x, z: p.z }); this.next(); }
        }
        break;
      }
      case 'goto': {
        const d = dist(p, s.at);
        if (s.midway && !st.mid && d < st.d0 * 0.5) { st.mid = true; this.say([s.midway]); }
        st.waiting = d < (s.r || 8) && s.stop && !slow;
        if (d < (s.r || 8) && (!s.stop || slow)) {
          if (s.care) c.bonus += st.care > 70 ? 0.3 : st.care > 40 ? 0.1 : 0;
          g.emit('checkpoint', { x: s.at.x, z: s.at.z }); this.next();
        }
        break;
      }
      case 'lead': {
        const cow = c.cow;
        if (p.car) { cow.hold = true; break; }
        cow.hold = false;
        const tr = cow.trail, lastT = tr[tr.length - 1];
        if (!lastT || dist(lastT, p) > 2.5) { tr.push({ x: p.x, z: p.z }); if (tr.length > 60) tr.shift(); }
        if (dist(cow, p) > 70) return this.fail('Gauri lost sight of you and wandered off.');
        if (dist(cow, s.to) < s.r + 2 || (dist(p, s.to) < s.r && dist(cow, p) < 9)) { g.emit('checkpoint', { x: s.to.x, z: s.to.z }); g.emit('moo', { x: cow.x, z: cow.z, happy: true }); this.next(); }
        break;
      }
      case 'fight':
        if (c.foes.every((f) => f.hp <= 0)) { st.end = (st.end || 0) + dt; if (st.end > 1.2) this.next(); }
        break;
      case 'heat': this.next(); break;
      case 'escape':
        // the longer it drags, the sloppier the pursuit
        g.police.slack = clamp((st.t - 18) / 25, 0, 0.8);
        if (st.t > 40 && !st.gaveUp) { st.gaveUp = true; this.say([['insp', 'Forget it, the paperwork looks forged anyway. All units, chai break.']]); }
        if (st.t > 48) g.police.clear(true);
        if (g.police.stars === 0 && st.t > 1) { g.police.slack = 0; g.noHeat = true; this.next(); }
        break;
      case 'style': if (st.n >= s.goal) this.next(); break;
      case 'jumps': if (!st.left.length) this.next(); break;
    }
  }
  drop(ped) { this.g.crowd.list = this.g.crowd.list.filter((q) => q !== ped); }

  stepRace(s, c, st, dt) {
    const g = this.g, p = g.player, R = st.route;
    const prog = (o, cp) => cp * 1000 - (R[cp] ? dist(o, R[cp]) : 0);
    if (!st.wrong && R[st.cp] && dist(p, R[st.cp]) < 16) {
      g.emit('checkpoint', { x: R[st.cp].x, z: R[st.cp].z, n: st.cp });
      st.cp++;
      for (const [k, who, text] of s.banter || []) if (k === st.cp) this.say([[who, text]]);
      if (st.cp >= R.length) { for (const r of c.rivals) { r.mode = 'loose'; r.driver = null; r.rival = false; } c.bonus += 0.2; return this.next(); }
    }
    const mine = prog(p, st.cp);
    let place = 1;
    for (const r of c.rivals) {
      const w = R[r.cp];
      if (dist(r, w) < 16) { r.cp++; if (r.cp >= R.length) return this.fail('Bhatia’s nephew reached the mandap first.'); }
      const theirs = prog(r, r.cp);
      if (theirs > mine) place++;
      // light rubber band, both ways
      const lead = (r.cp - st.cp) * 120 + (dist(p, R[st.cp]) - dist(r, R[r.cp]));
      r.power = clamp(0.78 - lead / 300, 0.6, 0.92) * (g.assist ? 0.9 : 1) * (1 - Math.min(0.1, this.fails * 0.04));
      const tw = R[r.cp];
      r.input = pilot(g, r, r.ai, tw.x, tw.z, dt, { boost: lead < -80, direct: 20 });
    }
    st.place = place;
  }

  stepChase(s, c, st, dt) {
    const g = this.g, p = g.player, t = c.target, R = st.route;
    const d = dist(t, p);
    if (t.thp <= 0) {
      t.input = { gas: 0, steer: 0.6, hand: true };
      st.end = (st.end || 0) + dt;
      if (st.end > 0.1 && !st.stopped) {
        st.stopped = true; t.siren = false; g.slowMo = T.on.slowMo ? 1.2 : 0;
        g.emit('wreck', { car: t, x: t.x, z: t.z, soft: true });
        for (const e of c.escorts) if (!e.wrecked) { e.mode = 'loose'; e.driver = null; e.rival = false; e.escort = false; }
      }
      for (const e of c.escorts) e.input = null;
      if (st.end > 2.5) { t.mode = 'parked'; t.driver = null; t.vx = t.vz = t.v = 0; t.target = false; this.next(); }
      return;
    }
    let w = R[t.cp % R.length];
    if (dist(t, w) < 18) { t.cp++; w = R[t.cp % R.length]; }
    // stay catchable: ease off when far ahead, dig in when pressed
    const base = d > 160 ? 0.3 : d > 110 ? 0.45 : d > 60 ? 0.6 : d > 25 ? 0.7 : 0.78;
    t.power = base * (0.85 + 0.15 * (t.thp / s.hp));
    t.input = st.t < 1.5 && d > 60 ? { gas: 0.3, steer: 0 } : pilot(g, t, t.ai, w.x, w.z, dt, { direct: 25, boost: d < 12 && (st.t % 6) < 1.5 });
    if (Math.abs(t.v) < 2 && st.t > 4) { st.stuck = (st.stuck || 0) + dt; } else st.stuck = 0;
    if (st.stuck > 5 && d > 50) { const n = nearestEdge(t.x, t.z); Object.assign(t, { x: n.x, z: n.z, a: Math.atan2(w.x - n.x, w.z - n.z), vx: 0, vz: 0 }); st.stuck = 0; }
    for (const e of c.escorts) {
      if (e.wrecked) { if (e.mode === 'ai') { e.mode = 'loose'; e.driver = null; } continue; }
      if (e.mode !== 'ai') continue;
      const de = dist(e, p);
      // escorts take turns harassing, with breathers in between
      const k = c.escorts.indexOf(e), phase = (st.t + k * 6) % 12;
      e.power = 0.95;
      e.input = st.t > 6 && phase < 6 && de < 70 && p.car ? pilot(g, e, e.ai, p.x, p.z, dt, { ram: true, ignore: p.car, direct: 30 }) : pilot(g, e, e.ai, t.x, t.z, dt, { stop: 12 });
    }
    s.banter.forEach(([k, who, text], b) => { if (t.thp / s.hp <= k && !(st.said & (1 << b))) { st.said |= 1 << b; this.say([[who, text]]); } });
    if (d > 330) { st.lost = (st.lost || 0) + dt; if (st.lost > 8) this.fail('Bhatia slipped away.'); } else st.lost = 0;
  }

  // ------------------------------------------------------------ hooks from the game
  onNearMiss() { if (this.fare?.stage === 1) this.fare.tip += 10; }
  onStyle(n) { if (this.step_?.t === 'style' && !this.cur.st.wrong) this.cur.st.n += n; }
  onJump(r) {
    if (this.step_?.t !== 'jumps') return;
    const st = this.cur.st, i = st.left.indexOf(r);
    if (i >= 0) { st.left.splice(i, 1); this.g.emit('checkpoint', { x: r.x, z: r.z }); this.g.slowMo = T.on.slowMo ? 0.5 : 0; }
  }
  onCrash(imp) {
    if (imp < 6) return;
    const s = this.step_;
    if (this.fare?.stage === 1) this.fare.tip = Math.max(0, this.fare.tip - 10);
    if (!s?.care) return;
    const st = this.cur.st;
    if (imp < 8) return;
    st.care = Math.max(0, st.care - (imp - 4) * 0.7);
    if (s.bumps && this.g.time - (st.bumpT || -9) > 5) { st.bumpT = this.g.time; this.say([['iyer', s.bumps[(st.nb = (st.nb || 0) + 1) % s.bumps.length]]]); }
    if (st.care <= 0) this.fail('Mr. Iyer got out and took the bus.');
  }
  onRam(car, imp) {
    if (!this.cur || !car.target || this.step_.t !== 'chase' || imp < 3) return;
    if (this.g.time - (car.ramT || 0) < 0.5) return;
    car.ramT = this.g.time;
    car.thp = Math.max(0, car.thp - clamp(imp * 1.1, 7, 18) * (this.g.assist ? 1.4 : 1));
    car.flash = 0.15;
    this.g.emit('targetHit', { x: car.x, z: car.z, k: imp });
  }
  onWreck(c) { if (c.escort) this.g.addStyle(400, 'Escort flattened', 0.3); }
  onDown(kind) {
    this.endFare(true);
    if (!this.cur) return;
    const m = this.cur.m;
    this.fail(kind === 'busted' ? 'The traffic police caught up with you.' : 'You got knocked flat.');
    const n = nearestEdge(m.start.x, m.start.z);
    this.retryPoint = { x: m.start.x, z: m.start.z, a: Math.atan2(n.e.dx, n.e.dz), car: 'hatch' };
  }
  tossTarget(r) { const t = this.cur?.target; return t && t.target && t.thp > 0 && dist(t, this.g.player) < r ? t : null; }

  // ------------------------------------------------------------ givers in the world
  stepGivers(dt) {
    const g = this.g, p = g.player;
    const av = this.available();
    for (const [i, n] of this.npcs) if (!av.includes(i) || dist(n, p) > 160) { this.drop(n); this.npcs.delete(i); }
    for (const i of av) {
      const m = STORY[i], d = dist(m.start, p);
      let n = this.npcs.get(i);
      if (!n && d < 140) { n = this.person(m.giver, m.npc.x, m.npc.z, { a: Math.atan2(m.start.x - m.npc.x, m.start.z - m.npc.z) }); this.npcs.set(i, n); }
      if (n) { n.idlePose = d < 30 ? POSE.HALT : 0; if (d < 30) n.a = Math.atan2(p.x - n.x, p.z - n.z); }
    }
  }

  context() {
    const g = this.g, p = g.player;
    if (this.cur) {
      const s = this.step_, c = this.cur;
      if (s.t === 'talk' && !p.car && dist(p, c.cow) < 4.5) return { label: s.label, short: 'Feed', fn: () => { c.cow.sitT = 0; c.cow.mood = 1; g.emit('moo', { x: c.cow.x, z: c.cow.z, happy: true }); this.next(); } };
      return null;
    }
    if (p.ride) return null;
    if (this.retry && this.retry.t > 1) return { label: `Retry “${STORY[this.retry.i].title}”`, short: 'Retry', fn: () => this.restart() };
    for (const i of this.available()) {
      const m = STORY[i];
      if (dist(p, m.start) < (p.car ? 9 : 6)) {
        if (g.police.stars) return { label: 'Lose the police first', short: 'Busy', fn: () => g.emit('deny', { why: 'Lose the police before starting a job' }) };
        return { label: `Start “${m.title}”`, short: 'Start', job: i, fn: () => this.start(i) };
      }
    }
    if (p.car && !this.fare && ['auto', 'taxi', 'classic', 'hatch'].includes(p.car.spec.key) && !g.police.stars && this.done(0))
      return { label: 'Pick up a fare', short: 'Fare', minor: true, fn: () => this.startFare() };
    if (this.fare && this.fare.stage === 0) return { label: 'Cancel fare', short: 'Cancel', minor: true, fn: () => this.endFare() };
    return null;
  }

  // ------------------------------------------------------------ side fares
  startFare() {
    const g = this.g, p = g.player;
    const opts = STOPS.filter((s) => { const d = dist(s, p); return d > 50 && d < 160; });
    const s = g.R.pick(opts.length ? opts : STOPS);
    const ped = makePerson(s.kx, s.kz, { look: g.R.pick(['shirt', 'saree', 'kurta', 'salwar']), tint: g.R.int(0, 999), keep: true, ghost: true, state: 'idle', idlePose: POSE.HALT, pace: 5, a: Math.atan2(s.x - s.kx, s.z - s.kz) });
    g.crowd.list.push(ped);
    this.fare = { stage: 0, s, ped, tip: 30, t: 0, car: p.car };
    g.emit('fare', { stage: 0 });
  }
  endFare(quiet) {
    if (!this.fare) return;
    this.drop(this.fare.ped); this.fare = null;
    if (!quiet) this.g.emit('fare', { stage: -1 });
  }
  stepFare(dt) {
    const f = this.fare, g = this.g, p = g.player;
    if (!f) return;
    f.t += dt;
    if (p.car !== f.car) { f.off = (f.off || 0) + dt; if (f.off > 6 || f.car.wrecked) { g.emit('toast', { text: 'Your passenger found another ride.' }); this.endFare(); } return; }
    f.off = 0;
    const slow = Math.abs(p.car.v) < 7;
    if (f.stage === 0) {
      if (dist(p, f.s) < 11 && slow) {
        this.drop(f.ped);
        const opts = STOPS.filter((s) => { const d = dist(s, p); return d > 220 && d < 420; });
        f.s = g.R.pick(opts.length ? opts : STOPS); f.stage = 1;
        f.len = routeLength(p.x, p.z, route(p.x, p.z, f.s.x, f.s.z));
        f.limit = f.par = Math.round(f.len / 9 + 20);
        g.emit('say', { who: 'fare', name: 'Passenger', color: '#ffe082', text: g.R.pick(FARE_LINES) });
        g.emit('fare', { stage: 1 }); g.emit('checkpoint', { x: p.x, z: p.z });
      }
    } else {
      f.limit -= dt;
      if (f.limit < -20) { g.emit('toast', { text: 'Too slow. Your passenger hopped into another auto.' }); return this.endFare(); }
      if (dist(p, f.s) < 11 && slow) {
        const pay = Math.round((f.len * 0.6 + (f.limit > 0 ? f.tip + f.limit * 3 : 0)) / 5) * 5;
        g.save.fares++; g.earn(pay);
        g.emit('fare', { stage: 2, pay });
        this.fare = null;
        const q = g.crowd.bail(p.x + 2, p.z, p.x, p.z, false); q.state = 'flee'; q.t = 3.4;
      }
    }
  }

  // ------------------------------------------------------------ what the HUD shows
  get text() {
    const g = this.g, p = g.player;
    if (this.cur) {
      const s = this.step_, st = this.cur.st, c = this.cur;
      if (st.wrong) { const n = this.needCar; return n === 'any' ? 'Get back in a vehicle' : `Get back in the ${n.spec.name}`; }
      switch (s.t) {
        case 'car': return s.hint;
        case 'deliver': return `${s.text} to ${DISTRICTS[nearestEdge(st.left[0].x, st.left[0].z).e.district].name}`;
        case 'goto': case 'pickup': return (s.t === 'pickup' ? dist(p, s.at) < 14 : st.waiting) && p.car && Math.abs(p.car.v) >= 7 ? 'Slow down and stop' : s.text;
        case 'lead': return p.car ? 'Get out. Gauri won’t follow a car' : dist(c.cow, p) > 16 ? 'Wait for Gauri' : s.text;
        case 'jumps': { const r = st.left[0]; if (!r) return s.text; return (p.x - r.x) * r.fx + (p.z - r.z) * r.fz > -22 && dist(p, r) < 120 ? `Line up at the blue run-up for the ${r.name}` : `Hit the ${r.name} ramp at full speed`; }
        case 'chase': return c.target.thp <= 0 ? 'Bhatia is finished!' : s.text;
        default: return s.text || '';
      }
    }
    if (this.fare) return this.fare.stage === 0 ? 'Pick up your passenger' : `Drive to ${DISTRICTS[this.fare.s.district].name}`;
    return '';
  }
  get title() { return this.cur ? this.cur.m.title : this.fare ? 'Side fare' : ''; }
  /** [{label, value, frac, warn}] */
  meters() {
    const out = [];
    const clock = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
    if (this.cur) {
      const s = this.step_, st = this.cur.st, c = this.cur;
      if (s.t === 'deliver') out.push({ label: s.label, value: `${st.n}/${s.drops.length}` });
      if (s.t === 'style') out.push({ label: 'Footage', value: `${Math.min(s.goal, Math.floor(st.n))}/${s.goal}`, frac: Math.min(1, st.n / s.goal) });
      if (s.t === 'jumps') out.push({ label: 'Jumps', value: `${s.ramps.length - st.left.length}/${s.ramps.length}` });
      if (s.t === 'fight') out.push({ label: 'Crew left', value: `${c.foes.filter((f) => f.hp > 0).length}` });
      if (s.t === 'race') out.push({ label: 'Position', value: `${st.place || 1}/${s.rivals + 1}` }, { label: 'Gate', value: `${st.cp}/${s.route.length}` });
      if (s.t === 'chase') out.push({ label: 'Bhatia’s car', frac: c.target.thp / s.hp, bad: true });
      if (s.care) out.push({ label: s.care, frac: st.care / 100 });
      if (s.limit) out.push({ label: 'Time', value: clock(Math.ceil(st.limit)), warn: st.limit < 15 });
    } else if (this.fare?.stage === 1) out.push({ label: 'Time', value: clock(Math.ceil(this.fare.limit)), warn: this.fare.limit < 10 }, { label: 'Tip', value: `₹${this.fare.tip}` });
    return out;
  }
  /** World markers: {x, z, kind, r, color, y} ; the first with gps is the route target. */
  markers() {
    const g = this.g, p = g.player, out = [];
    if (this.cur) {
      const s = this.step_, st = this.cur.st, c = this.cur, need = this.needCar;
      const gold = '#ffc928';
      if (st.wrong) { if (need !== 'any') out.push({ x: need.x, z: need.z, kind: 'car', color: '#4fc3ff', gps: true, y: need.spec.hgt + 1.5 }); return out; }
      switch (s.t) {
        case 'car': if (st.car) out.push({ x: st.car.x, z: st.car.z, kind: 'car', color: '#4fc3ff', gps: true, y: st.car.spec.hgt + 1.5 }); break;
        case 'deliver': { const d = st.left[0]; if (d) out.push({ x: d.x, z: d.z, kind: 'zone', r: 6, color: gold, gps: true, item: 'tiffin' }); break; }
        case 'pickup': out.push({ x: s.at.x, z: s.at.z, kind: 'zone', r: 6, color: '#4fc3ff', gps: true }); break;
        case 'goto': case 'lead': out.push({ x: s.to?.x ?? s.at.x, z: s.to?.z ?? s.at.z, kind: 'zone', r: Math.min(8, s.r || 8), color: gold, gps: true });
          if (s.t === 'lead') out.push({ x: c.cow.x, z: c.cow.z, kind: 'car', color: '#9cff8a', y: 3 }); break;
        case 'talk': out.push({ x: c.cow.x, z: c.cow.z, kind: 'car', color: '#9cff8a', gps: true, y: 3, item: 'fodder' }); break;
        case 'fight': for (const f of c.foes) if (f.hp > 0) out.push({ x: f.x, z: f.z, kind: 'foe', color: '#ff4d4d', y: 2.5 }); if (out[0] && dist(out[0], p) > 40) out[0].gps = true; break;
        case 'jumps': st.left.forEach((r, i) => {
          out.push({ x: r.x, z: r.z, kind: 'zone', r: 5, color: i ? '#ff9d5c' : gold, gps: !i, ax: r.x - r.fx * 30, az: r.z - r.fz * 30 });
          // a run-up marker shows which way to take the ramp
          if (!i && (p.x - r.x) * r.fx + (p.z - r.z) * r.fz > -22) { out[out.length - 1].gps = false; out.push({ x: r.x - r.fx * 30, z: r.z - r.fz * 30, kind: 'gate', r: 5, color: '#4fc3ff', gps: true, runup: true }); }
        }); break;
        case 'race': {
          const a = st.route[st.cp], b = st.route[st.cp + 1];
          if (a) out.push({ x: a.x, z: a.z, kind: 'gate', r: 9, color: b ? gold : '#7CFC00', gps: true });
          if (b) out.push({ x: b.x, z: b.z, kind: 'gate', r: 6, color: gold, faint: true });
          for (const r of c.rivals) out.push({ x: r.x, z: r.z, kind: 'foe', color: '#d08bff', y: 3.4 });
          break;
        }
        case 'chase': if (c.target.thp > 0) out.push({ x: c.target.x, z: c.target.z, kind: 'car', color: '#ff4d4d', gps: true, y: 3.2, chase: true }); break;
      }
      return out;
    }
    if (this.fare) { out.push({ x: this.fare.s.x, z: this.fare.s.z, kind: 'zone', r: 6, color: this.fare.stage ? '#ffc928' : '#4fc3ff', gps: true }); return out; }
    for (const i of this.available()) { const m = STORY[i]; out.push({ x: m.start.x, z: m.start.z, kind: 'giver', r: 4, color: CAST[m.giver].color, tag: CAST[m.giver].tag, i }); }
    return out;
  }
}
