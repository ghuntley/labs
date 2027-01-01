//! Energy attacks: bolts, barrages, bursts, hexes, beams and beam struggles.
use crate::combat::{has_flag, kind_of};
use crate::defs::*;
use crate::math::*;
use crate::world::*;

impl World {
    pub fn muzzle(&self, i: usize) -> V3 {
        let f = &self.f[i];
        f.p + f.fwd() * (self.radius(i) + 0.35) + UP * (self.half(i) * 0.35)
    }

    pub fn run_cast(&mut self, i: usize, dt: f32) {
        let f = self.f[i]; let m = self.mvd(f.mv);
        let t = f.target;
        if self.alive(t) { let at = self.f[t].p; self.face(i, at, 14.0, dt); }
        if f.t >= m.startup {
            match kind_of(&m) {
                kind::BLAST | kind::RAIN => {
                    let n = m.count.max(1.0) as u32;
                    let every = if n > 1 { m.active / n as f32 } else { 0.0 };
                    while self.f[i].fired < n && f.t >= m.startup + every * self.f[i].fired as f32 {
                        let k = self.f[i].fired; self.f[i].fired += 1;
                        self.fire(i, f.mv, t, k, n);
                    }
                }
                kind::BURST => if f.fired == 0 {
                    self.f[i].fired = 1;
                    self.emit(ev::BURST, i, NONE, f.p, UP, m.radius, m.fx, f.mv);
                    let dmg = m.damage * self.power(i);
                    for j in 0..MAX_FIGHTERS {
                        if !self.targetable(i, j) { continue; }
                        let d = self.f[j].p - f.p;
                        if d.len() <= m.radius + self.radius(j) { self.apply_hit(i, j, f.mv, dmg, d.norm_or(UP), 1.0, false); }
                    }
                    // Bursts also wipe out hostile bolts.
                    for p in &mut self.projs { if p.on && p.team != f.team && p.p.dist(f.p) < m.radius * 1.5 { p.on = false; } }
                    self.blast_props(f.p, m.radius, m.prop_dmg.max(m.damage * 2.0), i);
                    if m.crater > 0.0 && self.altitude(i) < 3.0 { self.crater(f.p, m.crater, m.crater * 0.15, i); }
                },
                kind::HEX => if f.fired == 0 {
                    self.f[i].fired = 1;
                    if self.alive(t) {
                        let at = self.f[t].p;
                        let hit = at.dist(f.p) <= m.range.max(10.0) && self.apply_hit(i, t, f.mv, m.damage * self.power(i), (at - f.p).norm_or(UP), 1.0, false);
                        self.emit(ev::HEX, i, t, at, (at - f.p).norm_or(UP), if hit { 1.0 } else { 0.0 }, m.fx, f.mv);
                    }
                },
                _ => {}
            }
        }
        if self.f[i].state == st::CAST && f.t >= f.dur {
            if f.ai() { self.finish_ai_move(i); } else { self.f[i].enter(st::FREE, 0.0); }
        }
    }

    pub fn spawn_proj(&mut self, i: usize, mv: usize, t: usize, p: V3, v: V3, delay: f32) -> usize {
        let m = self.moves[mv];
        let mut k = NONE; let mut old = -1.0;
        for (q, pr) in self.projs.iter().enumerate() { if !pr.on { k = q; break; } if pr.age > old { old = pr.age; k = q; } }
        self.projs[k] = Proj { on: true, p, v, owner: i, team: self.f[i].team, target: t, mv, age: 0.0, r: m.radius.max(0.2), dmg: m.damage * self.power(i), delay, ghost: false };
        k
    }

    fn fire(&mut self, i: usize, mv: usize, t: usize, k: u32, n: u32) {
        let m = self.moves[mv]; let f = self.f[i];
        let speed = m.speed.max(5.0);
        let mut aim = if self.alive(t) { self.f[t].p + self.f[t].v * (self.f[t].p.dist(f.p) / speed * 0.5).min(0.4) } else { f.p + f.fwd() * 50.0 };
        // The opening shot of an encounter sails wide as a warning.
        if f.ai() && f.first && self.alive(t) && self.f[t].hero() && f.ctrl == ctrl::CROWD {
            let side = (aim - f.p).cross(UP).norm_or(v3(1.0, 0.0, 0.0));
            aim += side * 3.0 + UP;
        }
        let miss = f.ai() && f.first && f.ctrl == ctrl::CROWD;
        if k + 1 == n { self.f[i].first = false; }
        if kind_of(&m) == kind::RAIN {
            let a = self.rng.range(0.0, 6.283); let rr = if k == 0 { 0.0 } else { self.rng.range(0.2, 1.0) * m.spread.max(4.0) };
            let g = aim + from_yaw(a) * rr;
            let gy = if self.alive(t) && self.f[t].flying { g.y } else { self.terrain.ground(g.x, g.z) };
            let goal = v3(g.x, gy, g.z);
            let from = goal + v3(self.rng.range(-6.0, 6.0), 45.0, self.rng.range(-6.0, 6.0));
            self.spawn_proj(i, mv, NONE, from, (goal - from).norm() * speed, 0.0);
            self.emit(ev::FIRE, i, t, goal, UP, m.radius, 1.0, mv);
            return;
        }
        let side = f.fwd().cross(UP).norm_or(v3(1.0, 0.0, 0.0));
        let o = self.muzzle(i) + side * (if k % 2 == 0 { 0.25 } else { -0.25 });
        let mut d = (aim - o).norm_or(f.fwd());
        if m.spread > 0.0 && n > 1 {
            let u = self.rng.unit();
            d = (d + (u - d * u.dot(d)) * m.spread.to_radians().tan()).norm();
        }
        self.spawn_proj(i, mv, if miss { NONE } else { t }, o, d * speed, 0.0);
        self.emit(ev::FIRE, i, t, o, d, m.radius, 0.0, mv);
        if f.flying { self.f[i].v -= d * 1.5; }
    }

    pub fn deflect(&mut self, i: usize) -> bool {
        let f = self.f[i];
        let mut any = false;
        for k in 0..MAX_PROJ {
            let p = self.projs[k];
            if !p.on || p.team == f.team { continue; }
            let to = f.p - p.p; let sp = p.v.len().max(1.0);
            let eta = to.len() / sp;
            if eta > 0.45 + self.rules.counter_grace || to.dot(p.v) <= 0.0 { continue; }
            let (miss, _) = seg_dist(f.p, p.p, p.p + p.v * 0.8);
            if miss > 3.0 + p.r { continue; }
            let back = if self.alive(p.owner) { (self.f[p.owner].p - p.p).norm() } else { -p.v.norm() };
            let q = &mut self.projs[k];
            q.ghost = false; q.team = f.team; q.target = p.owner; q.owner = i; q.v = back * sp * 1.3; q.age = 0.0; q.dmg = p.dmg * 1.5;
            self.emit(ev::DEFLECT, i, p.owner, p.p, back, p.r, 0.0, p.mv);
            any = true;
        }
        if any {
            self.f[i].counters += 1; self.f[i].score += self.rules.score_counter * 0.5;
            self.f[i].invuln = self.f[i].invuln.max(0.2);
            self.add_combo(i, 1, NONE);
            if matches!(self.f[i].state, st::FREE | st::CHARGE) { self.f[i].enter(st::GUARD, 0.18); }
        }
        any
    }

    pub fn step_projs(&mut self, dt: f32) {
        for k in 0..MAX_PROJ {
            if !self.projs[k].on { continue; }
            let mut p = self.projs[k];
            let m = self.moves[p.mv];
            if p.delay > 0.0 { self.projs[k].delay -= dt; continue; }
            p.age += dt;
            if p.age > m.life.max(0.5) { self.projs[k].on = false; continue; }
            if m.homing > 0.0 && self.alive(p.target) && self.f[p.target].state != st::EVADE {
                let sp = p.v.len();
                let want = (self.f[p.target].p - p.p).norm();
                let cur = p.v.norm();
                if cur.dot(want) > 0.3 { p.v = cur.lerp(want, damp(m.homing, dt)).norm_or(cur) * sp; }
            }
            let a = p.p; let b = p.p + p.v * dt;
            let mut done = false; let mut at = b; let mut victim = NONE;
            for j in 0..MAX_FIGHTERS {
                let o = &self.f[j];
                if !o.alive() || o.team == p.team || matches!(o.state, st::SPAWN | st::HELD) { continue; }
                let scale = if o.hero() { self.rules.hurt_scale } else { 1.15 };
                let rr = self.radius(j) * scale + p.r + 0.25;
                // Capsule-ish: test against the body's vertical axis.
                let h = self.half(j) * 0.6;
                let c = v3(o.p.x, clamp(b.y, o.p.y - h, o.p.y + h), o.p.z);
                let (d, s) = seg_dist(c, a, b);
                if d <= rr {
                    if o.invuln > 0.0 && o.state == st::EVADE { continue; }
                    victim = j; at = a.lerp(b, s); done = true; break;
                }
            }
            if !done {
                for q in 0..self.props.len() {
                    if let Some(s) = self.props[q].touch(b, p.r) {
                        self.damage_prop(q, s, m.prop_dmg.max(p.dmg), p.v.norm(), p.owner);
                        done = true; break;
                    }
                }
            }
            let mut ground = false;
            if !done {
                let g = self.terrain.ground(b.x, b.z);
                if b.y <= g { at = v3(b.x, g, b.z); done = true; ground = true; }
            }
            if done {
                self.projs[k].on = false;
                let d = p.v.norm_or(UP);
                let owner = if self.valid(p.owner) { p.owner } else { NONE };
                if victim != NONE && !p.ghost { self.apply_hit(owner, victim, p.mv, p.dmg, d, 1.0, false); }
                let splash = if has_flag(&m, flag::EXPLODE) { (p.r * 4.0).max(m.crater).max(3.0) } else { 0.0 };
                if splash > 0.0 {
                    for j in 0..MAX_FIGHTERS {
                        if p.ghost || j == victim || !self.f[j].alive() || self.f[j].team == p.team { continue; }
                        let off = self.f[j].p - at;
                        if off.len() < splash + self.radius(j) { self.apply_hit(owner, j, p.mv, p.dmg * 0.6, off.norm_or(UP), 1.0, false); }
                    }
                    self.blast_props(at, splash, m.prop_dmg.max(p.dmg), owner);
                }
                if ground && m.crater > 0.0 { self.crater(at, m.crater, m.crater * 0.25, owner); }
                self.emit(ev::EXPLODE, owner, victim, at, d, if splash > 0.0 { splash } else { p.r }, if ground { 1.0 } else { 0.0 }, p.mv);
                continue;
            }
            p.p = b;
            self.projs[k] = p;
        }
    }

    // ---------- beams ----------
    pub fn run_beam_charge(&mut self, i: usize, dt: f32) {
        let f = self.f[i]; let m = self.mvd(f.mv);
        if self.alive(f.target) { let at = self.f[f.target].p; self.face(i, at, 10.0, dt); }
        self.f[i].charge = clamp(f.t / f.dur.max(0.01), 0.0, 1.0);
        // A rival may answer a charging beam with one of their own.
        if f.phase == 0 && f.t > f.dur * 0.3 {
            self.f[i].phase = 1;
            let t = f.target;
            if f.hero() && self.alive(t) && self.f[t].ctrl == ctrl::DUELIST && self.f[t].state == st::FREE && self.has(t, slot::BEAM) && self.rng.chance(0.55) {
                let mv = self.pick(t, slot::BEAM, 0);
                self.start_move(t, mv, i);
                self.f[t].dur = (f.dur - f.t).max(0.15);
            }
        }
        let holding = f.hero() && f.held(btn::KI) && f.t < f.dur + m.hold && !has_flag(&m, flag::ULTIMATE);
        if f.t >= f.dur && !holding { self.fire_beam(i, false); }
    }

    pub fn fire_beam(&mut self, i: usize, scripted: bool) {
        let f = self.f[i]; let m = self.mvd(f.mv);
        if f.mv >= self.n_moves { self.f[i].enter(st::FREE, 0.0); return; }
        let mut k = NONE;
        for q in 0..MAX_BEAMS { if !self.beams[q].on { k = q; break; } }
        if k == NONE { self.f[i].enter(st::FREE, 0.0); return; }
        let o = self.muzzle(i);
        let d = if self.alive(f.target) { (self.f[f.target].p - o).norm_or(f.fwd()) } else if f.dir.len2() > 0.5 && scripted { f.dir } else { f.fwd() };
        let extra = clamp((f.t - f.dur) / m.hold.max(0.01), 0.0, 1.0);
        let dur = m.active.max(0.3) * (1.0 + extra * 0.4);
        self.beams[k] = crate::world::Beam { on: true, owner: i, team: f.team, mv: f.mv, o, d, len: 0.0, max: m.range.max(40.0), r: m.radius.max(0.2) * (1.0 + extra * 0.3), t: 0.0, dur, tick: 0.0, hit: false, carve: 0.0, scripted };
        let x = &mut self.f[i];
        x.enter(st::BEAM, dur); x.beam = k; x.charge = 1.0; x.dir = d; x.v = ZERO;
        self.emit(ev::BEAM_FIRE, i, f.target, o, d, m.radius, m.fx, f.mv);
        // Meeting an opposing beam starts a struggle.
        if !self.clash.on && !scripted {
            for q in 0..MAX_BEAMS {
                let b = self.beams[q];
                if q == k || !b.on || b.team == f.team || b.scripted { continue; }
                if b.d.dot(d) < -0.6 && (self.f[b.owner].target == i || f.target == b.owner) { self.start_clash(b.owner, i, false); break; }
            }
            let t = f.target;
            if !self.clash.on && self.alive(t) && self.f[t].ctrl != ctrl::REMOTE && self.f[t].state == st::BEAM_CHARGE && self.f[t].target == i {
                self.fire_beam(t, true);
                let tb = self.f[t].beam;
                if tb != NONE { self.beams[tb].scripted = false; self.start_clash(i, t, false); }
            }
        }
    }

    pub fn start_clash(&mut self, a: usize, b: usize, finale: bool) {
        // Keep the hero on side a when there is one.
        let (a, b) = if self.f[b].hero() && !self.f[a].hero() { (b, a) } else { (a, b) };
        self.clash = Clash { on: true, a, b, pos: 0.5, t: 0.0, finale, at: self.f[a].p.lerp(self.f[b].p, 0.5) };
        for i in [a, b] { let k = self.f[i].beam; if k != NONE { self.beams[k].dur = 30.0; self.beams[k].scripted = false; } self.f[i].dur = 30.0; }
        let at = self.clash.at;
        self.emit(ev::CLASH_START, a, b, at, UP, if finale { 1.0 } else { 0.0 }, 0.0, NONE);
    }

    pub fn step_clash(&mut self, dt: f32) {
        if !self.clash.on { return; }
        let Clash { a, b, .. } = self.clash;
        if !self.alive(a) || !self.alive(b) || self.f[a].beam == NONE || self.f[b].beam == NONE { self.clash.on = false; self.end_beam(a); self.end_beam(b); return; }
        self.clash.t += dt;
        let r = self.rules;
        let surge = 0.75 + 0.5 * (self.clash.t * 2.3).sin();
        if !self.f[b].hero() { self.clash.pos -= r.beam_clash_ai * r.aggression.max(0.4) * surge * dt; }
        if !self.f[a].hero() { self.clash.pos += r.beam_clash_ai * surge * dt; }
        if self.clash.finale {
            // The finale always resolves in the hero's favour in the end, faster with effort.
            self.clash.pos += 0.1 * dt + if self.clash.t > 7.0 { 0.25 * dt } else { 0.0 };
            self.clash.pos = self.clash.pos.max(0.25 + (self.clash.t * 0.03).min(0.3));
            // Hold the struggle open long enough to be felt.
            self.clash.pos = self.clash.pos.min(0.55 + (self.clash.t - 1.0).max(0.0) * 0.16);
        } else if self.clash.t > 7.0 { self.clash.pos = if self.clash.pos >= 0.5 { 1.0 } else { 0.0 }; }
        let (pa, pb) = (self.muzzle(a), self.muzzle(b));
        self.clash.at = pa.lerp(pb, clamp(self.clash.pos, 0.0, 1.0));
        if self.clash.pos >= 1.0 || self.clash.pos <= 0.0 {
            let (w, l) = if self.clash.pos >= 1.0 { (a, b) } else { (b, a) };
            let finale = self.clash.finale;
            self.clash.on = false;
            let at = self.f[l].p;
            self.emit(ev::CLASH_END, w, l, at, (at - self.f[w].p).norm_or(UP), if finale { 1.0 } else { 0.0 }, 0.0, NONE);
            self.end_beam(l);
            self.f[l].enter(st::HITSTUN, 0.6); self.f[l].invuln = 0.0; self.f[l].mercy = 0.0; self.f[l].armor_t = 0.0; self.f[l].poise = 0.0;
            let k = self.f[w].beam;
            self.beams[k].dur = self.beams[k].t + if finale { 3.0 } else { 1.0 };
            self.f[w].dur = self.beams[k].dur; self.f[w].target = l;
            if self.f[w].hero() { self.f[w].score += 1000.0; }
            if finale { self.dir.beat = 3; self.dir.beat_t = 0.0; self.f[l].floor_hp = 0.0; }
        }
    }

    pub fn end_beam(&mut self, i: usize) {
        if i >= MAX_FIGHTERS { return; }
        let k = self.f[i].beam;
        if k == NONE { return; }
        self.beams[k].on = false; self.f[i].beam = NONE; self.f[i].charge = 0.0;
        if self.clash.on && (self.clash.a == i || self.clash.b == i) {
            let other = if self.clash.a == i { self.clash.b } else { self.clash.a };
            self.clash.on = false;
            let ok = self.f[other].beam; if ok != NONE { self.beams[ok].dur = self.beams[ok].t + 0.6; }
        }
        let p = self.f[i].p;
        self.emit(ev::BEAM_END, i, NONE, p, ZERO, 0.0, 0.0, NONE);
    }

    pub fn run_beam(&mut self, i: usize, dt: f32) {
        let f = self.f[i];
        if f.beam == NONE { self.f[i].enter(st::FREE, 0.0); return; }
        let b = self.beams[f.beam];
        let at = f.p + b.d * 10.0; self.face(i, at, 10.0, dt);
        if b.t >= b.dur {
            self.end_beam(i);
            if f.ai() { self.finish_ai_move(i); } else { self.f[i].enter(st::FREE, 0.0); }
        }
    }

    pub fn step_beams(&mut self, dt: f32) {
        for k in 0..MAX_BEAMS {
            if !self.beams[k].on { continue; }
            let mut b = self.beams[k];
            let i = b.owner;
            if !self.alive(i) || self.f[i].beam != k { self.beams[k].on = false; continue; }
            if self.f[i].state != st::BEAM && self.f[i].ctrl != ctrl::REMOTE { self.end_beam(i); continue; }
            if self.f[i].ctrl == ctrl::REMOTE && b.t > b.dur + 1.0 { self.end_beam(i); continue; }
            let m = self.moves[b.mv];
            b.t += dt;
            b.o = self.muzzle(i);
            let clashing = self.clash.on && (self.clash.a == i || self.clash.b == i);
            if clashing {
                let to = self.clash.at - b.o; b.len = to.len(); b.d = to.norm_or(b.d); b.hit = true;
                self.beams[k] = b; continue;
            }
            let t = self.f[i].target;
            if self.alive(t) && m.homing > 0.0 {
                let want = (self.f[t].p - b.o).norm_or(b.d);
                b.d = b.d.lerp(want, damp(m.homing, dt)).norm_or(b.d);
            }
            let grow = (b.len + m.speed.max(60.0) * dt).min(b.max);
            let mut len = grow; b.hit = false;
            let mut ground = false;
            if let Some(g) = self.terrain.raycast(b.o, b.d, grow) { len = g; ground = true; b.hit = true; }
            // Thick beams plough through props; thin ones stop unless they break them.
            let end = b.o + b.d * len; let full = len;
            for q in 0..self.props.len() {
                let pr = self.props[q];
                if pr.mask == 0 { continue; }
                let c = v3(pr.def.x, 0.0, pr.def.z);
                let (dh, s) = seg_dist(c, b.o.flat(), end.flat());
                if dh > pr.def.radius + b.r { continue; }
                let pt = b.o.lerp(end, s);
                if let Some(sg) = pr.touch(pt, b.r) {
                    let broke = self.damage_prop(q, sg, m.prop_dmg.max(m.damage) * dt * 4.0, b.d, i);
                    if !broke && s * full < len && !has_flag(&m, flag::PIERCE) { len = s * full; ground = false; b.hit = true; }
                }
            }
            let every = m.active.max(0.3) / m.ticks.max(1.0);
            b.tick -= dt;
            let tick = b.tick <= 0.0;
            if tick { b.tick += every; }
            let last = b.t + every >= b.dur;
            let end = b.o + b.d * len;
            for j in 0..MAX_FIGHTERS {
                if !self.f[j].alive() || self.f[j].team == b.team { continue; }
                let (d, s) = seg_dist(self.f[j].p, b.o, end);
                let scale = if self.f[j].hero() { self.rules.hurt_scale } else { 1.2 };
                if d > b.r + self.radius(j) * scale + 0.3 { continue; }
                if self.f[j].invuln > 0.0 { continue; }
                b.hit = true;
                if !has_flag(&m, flag::PIERCE) && b.r < 1.0 { len = len.min(s * len + 0.5); }
                if tick && self.f[i].ctrl != ctrl::REMOTE {
                    let dmg = m.damage * self.power(i) / m.ticks.max(1.0);
                    let finale = self.dir.beat == 3 && self.stage_kind() == stage::FINALE;
                    if finale { self.f[j].invuln = 0.0; }
                    let saved = self.f[i].crit; self.f[i].crit = false;
                    self.apply_hit(i, j, b.mv, dmg, b.d, if last { 1.0 } else { 0.0 }, finale);
                    self.f[i].crit = saved;
                    if self.alive(j) && !last && self.f[j].state == st::HITSTUN { self.f[j].v = b.d * m.knock.min(30.0) * 0.5; }
                }
            }
            b.len = len;
            b.carve -= dt;
            if ground && m.crater > 0.0 && b.carve <= 0.0 {
                b.carve = if b.scripted { 0.6 } else { 0.25 };
                let at = b.o + b.d * len;
                self.crater(at, m.crater, m.crater * 0.12, i);
            }
            if self.beams[k].on { self.beams[k] = b; }
        }
    }
}
