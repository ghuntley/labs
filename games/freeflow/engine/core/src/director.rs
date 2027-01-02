//! Encounters as a list of stages: waves to clear, duels gated on health,
//! and a few staged beats (opening clash, crater slam, standoff, pursuit,
//! decisive beam struggle) that content can arrange in any order.
use crate::defs::*;
use crate::math::*;
use crate::tables::*;
use crate::world::*;

/// How far a led fight may wander from its mark.
pub fn lead_radius(sg: &Stage) -> f32 { if sg.radius > 0.0 { sg.radius } else { 35.0 } }

impl World {
    pub fn start(&mut self, from: usize) {
        self.dir.running = self.n_stages > 0;
        self.dir.intro = self.rules.intro_time;
        if !self.valid(self.dir.hero) { self.dir.hero = (0..MAX_FIGHTERS).find(|&i| self.f[i].on && self.f[i].hero()).unwrap_or(NONE); }
        if self.dir.running {
            // Entering mid-way: bring along anything an earlier stage left standing.
            let from = from.min(self.n_stages - 1);
            for s in 0..from {
                let sg = self.stages[s];
                if (sg.flags as u32) & sflag::KEEP_RIVAL != 0 && self.dir.rival == NONE { self.spawn_all(s, true); }
            }
            self.enter_stage(from);
            let sg = self.stages[from];
            if from > 0 && sg.kind as u8 == stage::FIGHT && sg.place == 0.0 && (sg.ax != 0.0 || sg.ay != 0.0 || sg.az != 0.0 || sg.bx != 0.0 || sg.bz != 0.0) {
                let (h, r) = (self.dir.hero, self.dir.rival);
                if self.valid(h) { let p = self.anchor(sg.ax, sg.ay, sg.az, h); self.place(h, p); }
                if self.alive(r) {
                    let q = self.anchor(sg.bx, sg.by, sg.bz, r); self.place(r, q);
                    // Resume with the rival as hurt as the previous fight left them.
                    for s in (0..from).rev() { let o = self.stages[s]; if o.kind as u8 == stage::FIGHT && o.value > 0.0 && o.value <= 1.0 { self.f[r].hp = self.f[r].max_hp * o.value; break; } }
                    if self.valid(h) { let p = self.f[h].p; self.face(h, q, 0.0, 1.0); self.face(r, p, 0.0, 1.0); }
                }
            }
        }
    }

    fn spawn_range(&self, s: usize) -> (usize, usize) {
        let sg = self.stages[s]; let a = (sg.spawn_start as usize).min(MAX_SPAWNS);
        (a, (a + sg.spawn_len as usize).min(MAX_SPAWNS))
    }
    pub fn remaining(&self) -> u32 {
        if !self.dir.running || self.dir.stage >= self.n_stages { return 0; }
        let (a, b) = self.spawn_range(self.dir.stage);
        (a..b).map(|k| (self.spawns[k].count as u32).saturating_sub(self.dir.spawned[k])).sum()
    }
    fn spawn_one(&mut self, k: usize, instant: bool) -> usize {
        let sp = self.spawns[k];
        self.dir.spawned[k] += 1;
        let def = sp.def as usize;
        if def >= self.n_defs { return NONE; }
        let d = self.defs[def];
        let h = self.dir.hero;
        let center = if self.valid(h) { self.f[h].p } else { ZERO };
        let mut p;
        if sp.spread < 0.0 || (sp.x == 0.0 && sp.z == 0.0 && sp.spread > 0.0) {
            // Spread arrivals evenly around the hero.
            let a = self.uid as f32 * 2.4 + self.rng.range(-0.3, 0.3);
            let rr = sp.spread.abs() * self.rng.range(0.8, 1.1);
            p = center + from_yaw(a) * rr; p.y = if sp.y > 0.0 { center.y.max(self.terrain.ground(p.x, p.z)) + sp.y * self.rng.range(0.5, 1.2) } else if self.valid(h) && self.f[h].flying { center.y + self.rng.range(-2.0, 3.0) } else { self.terrain.ground(p.x, p.z) };
        } else {
            let a = self.rng.range(0.0, 6.283); let rr = sp.spread * self.rng.f();
            p = v3(sp.x, 0.0, sp.z) + from_yaw(a) * rr; p.y = self.terrain.ground(p.x, p.z) + sp.y;
        }
        let c = if sp.ctrl > 0.0 { sp.ctrl as u8 } else if d.boss > 1.0 { ctrl::DUELIST } else { ctrl::CROWD };
        let team = if sp.team > 0.0 { sp.team as u8 } else { 1 };
        let i = self.spawn(def, team, c, p, yaw_of(center - p));
        if i == NONE { return NONE; }
        let mut mult = if sp.hp_mult > 0.0 { sp.hp_mult } else { 1.0 };
        let heroes = self.f.iter().filter(|f| f.on && f.team == 0).count() as f32;
        if heroes > 1.0 { mult *= 1.0 + (heroes - 1.0) * self.rules.coop_scale; }
        mult *= 1.0 + self.dir.wave as f32 * 0.12;
        self.f[i].hp *= mult; self.f[i].max_hp *= mult;
        if d.boss > 0.0 && !self.alive(self.dir.rival) { self.dir.rival = i; }
        let goal = self.f[i].p;
        if !instant {
            self.f[i].first = d.boss <= 0.0;
            let out = (goal - center).flat().norm_or(v3(1.0, 0.0, 0.0));
            let from = if d.can_fly > 0.0 { goal + out * 25.0 + UP * 30.0 } else { goal + out * 6.0 };
            let f = &mut self.f[i]; f.enter(st::SPAWN, 0.9); f.from = from; f.goal = goal; f.p = from;
        }
        self.emit(ev::SPAWN, i, NONE, goal, UP, d.boss, 0.0, NONE);
        i
    }
    fn spawn_all(&mut self, s: usize, instant: bool) {
        let (a, b) = self.spawn_range(s);
        for k in a..b { while self.dir.spawned[k] < self.spawns[k].count as u32 { if self.spawn_one(k, instant) == NONE { break; } } }
    }

    fn anchor(&self, x: f32, y: f32, z: f32, i: usize) -> V3 { v3(x, self.terrain.ground(x, z) + y + self.half(i), z) }

    pub fn place(&mut self, i: usize, p: V3) {
        if !self.valid(i) { return; }
        self.end_beam(i); self.release_token(i);
        let can_fly = self.def(i).can_fly > 0.0; let half = self.half(i);
        let g = self.terrain.ground(p.x, p.z) + half;
        let f = &mut self.f[i];
        f.p = v3(p.x, p.y.max(g), p.z); f.v = ZERO; f.flying = can_fly && f.p.y - g > 0.3; f.grounded = !f.flying;
        f.enter(st::FREE, 0.0); f.unpair(); f.beat = 0; f.ground_born = false; f.lifted = false; f.freeze = 0.0; f.partner = NONE; f.queued = 0; f.charge = 0.0; f.boost = 0.0; f.hold_pose = 0.0; f.smash = false; f.countered = false;
        self.confine(i);
    }
    fn hold(&mut self, i: usize, pose: f32) {
        if !self.valid(i) { return; }
        self.end_beam(i); self.release_token(i);
        let f = &mut self.f[i];
        if f.state != st::HELD || f.hold_pose != pose { f.enter(st::HELD, 0.0); }
        f.hold_pose = pose; f.v = ZERO; f.queued = 0; f.mv = NONE; f.partner = NONE; f.freeze = 0.0; f.unpair();
    }
    fn unhold(&mut self, i: usize) {
        if self.valid(i) && self.f[i].state == st::HELD { self.f[i].enter(st::FREE, 0.0); self.f[i].hold_pose = 0.0; self.f[i].queued = 0; }
    }
    fn beat(&mut self, b: u8) {
        self.dir.beat = b; self.dir.beat_t = 0.0;
        let (h, r) = (self.dir.hero, self.dir.rival);
        let p = self.dir.anchor;
        let k = self.stage_kind() as f32;
        self.emit(ev::BEAT, h, r, p, UP, k, b as f32, NONE);
    }

    pub fn enter_stage(&mut self, s: usize) {
        self.dir.stage = s; self.dir.t = 0.0; self.dir.beat = 0; self.dir.beat_t = 0.0; self.dir.spawn_t = 0.0; self.dir.clear_t = 0.0; self.dir.braced = 0.0; self.dir.path = 0.0;
        let sg = self.stages[s]; let kind = sg.kind as u8; let fl = sg.flags as u32;
        let (a, b) = self.spawn_range(s);
        for k in a..b { self.dir.spawned[k] = 0; }
        if kind != stage::FIGHT || fl & sflag::KEEP_RIVAL != 0 { self.spawn_all(s, true); }
        let (h, r) = (self.dir.hero, self.dir.rival);
        for p in &mut self.projs { if kind != stage::FIGHT { p.on = false; } }
        if self.valid(h) {
            for i in 0..MAX_FIGHTERS {
                if !self.f[i].alive() || !self.f[i].hero() { continue; }
                let f = &mut self.f[i];
                f.floor_hp = sg.floor_a; f.hp = (f.hp + sg.heal * f.max_hp).min(f.max_hp);
                f.dmg_mult = if sg.dmg_mult > 0.0 { sg.dmg_mult } else { 1.0 };
                f.taken_mult = if sg.taken_mult > 0.0 { sg.taken_mult } else { 1.0 };
                f.meter = (f.meter + sg.give_meter).min(100.0);
                f.ki = (f.ki + sg.give_ki).min(self.defs[f.def].ki);
                if fl & sflag::FORM != 0 && !f.form { let m = f.meter; self.apply_form(i); self.f[i].meter = m; }
            }
            if sg.place > 0.0 {
                let p = self.anchor(sg.ax, sg.ay, sg.az, h);
                self.place(h, p);
                let mut n = 1.0;
                for i in 0..MAX_FIGHTERS { if i != h && self.f[i].alive() && self.f[i].hero() { self.place(i, p + v3(3.0 * n, 0.0, 2.0)); n += 1.0; } }
                if self.alive(r) && kind != stage::PURSUIT { let q = self.anchor(sg.bx, sg.by, sg.bz, r); self.place(r, q); }
            }
        }
        if self.alive(r) {
            self.f[r].floor_hp = sg.floor_b;
            if self.valid(h) { let (p, q) = (self.f[h].p, self.f[r].p); if sg.place > 0.0 { self.face(h, q, 0.0, 1.0); self.face(r, p, 0.0, 1.0); } self.f[r].target = h; self.f[h].target = r; }
            self.f[r].ai_cd = self.f[r].ai_cd.max(0.8);
        }
        self.dir.gap = self.dir.gap.max(self.rules.first_attack_delay * if s == 0 { 1.0 } else { 0.6 });
        self.emit(ev::STAGE, h, r, ZERO, UP, s as f32, sg.tag, NONE);
        if !(self.alive(h) && self.alive(r)) { return; }
        if kind == stage::FIGHT && fl & sflag::LEAD != 0 {
            self.dir.anchor = self.anchor(sg.bx, sg.by, sg.bz, r);
            if self.f[r].p.dist(self.dir.anchor) > lead_radius(&sg) { self.begin_lead(h, r, sg, true); }
        }
        match kind {
            stage::OPENING => { self.dir.anchor = self.f[h].p.lerp(self.f[r].p, 0.5); self.hold(h, 5.0); self.hold(r, 5.0); self.f[h].from = self.f[h].p; self.f[r].from = self.f[r].p; self.beat(0); }
            stage::CRATER => {
                let c = if sg.place > 0.0 || sg.ax != 0.0 || sg.ay != 0.0 || sg.az != 0.0 { v3(sg.ax, 0.0, sg.az) } else { self.f[h].p.flat().clamp_len(self.terrain.radius * 0.6) };
                self.dir.anchor = v3(c.x, self.terrain.ground(c.x, c.z), c.z);
                self.hold(h, 0.0); self.hold(r, 0.0);
                // Meet above the impact site.
                let lift = (sg.ay).max(18.0);
                let mid = self.dir.anchor + UP * lift;
                let side = (self.f[r].p - self.f[h].p).flat().norm_or(v3(0.0, 0.0, 1.0));
                self.f[h].from = self.f[h].p; self.f[h].goal = mid; self.f[h].dir = side;
                self.f[r].from = self.f[r].p; self.f[r].goal = mid + side * 1.6 + UP * 2.5;
                self.f[h].flying = true; self.f[h].grounded = false; self.f[r].flying = true; self.f[r].grounded = false;
                self.beat(0);
            }
            stage::STANDOFF => {
                self.dir.anchor = self.f[h].p;
                let g = self.terrain.ground(self.f[h].p.x, self.f[h].p.z);
                let hp = v3(self.f[h].p.x, g, self.f[h].p.z);
                self.place(h, hp);
                let away = (self.f[r].p - hp).flat().norm_or(v3(0.0, 0.0, 1.0));
                let dist = if sg.radius > 0.0 { sg.radius } else { 12.0 };
                let q = hp + away * dist; let q = v3(q.x, self.terrain.ground(q.x, q.z), q.z);
                self.place(r, q);
                self.face(h, q, 0.0, 1.0); self.face(r, hp, 0.0, 1.0);
                self.hold(h, 1.0); self.hold(r, 6.0);
                let life = self.rules.debris_life; self.rubble.sweep(hp, 60.0, life);
                self.beat(0);
            }
            stage::PURSUIT => {
                self.dir.anchor = self.anchor(sg.bx, sg.by, sg.bz, r);
                self.unhold(h); self.place(r, self.f[r].p);
                let f = &mut self.f[r]; f.enter(st::FLEE, 0.0); f.flying = true; f.grounded = false; f.from = f.p; f.invuln = 0.6;
                self.beat(0);
            }
            stage::FINALE => {
                self.dir.anchor = self.f[h].p.lerp(self.f[r].p, 0.5);
                self.hold(h, 0.0); self.hold(r, 0.0);
                self.f[h].from = self.f[h].p; self.f[r].from = self.f[r].p;
                self.f[h].goal = self.anchor(sg.ax, sg.ay, sg.az, h); self.f[r].goal = self.anchor(sg.bx, sg.by, sg.bz, r);
                for i in [h, r] { self.f[i].flying = true; self.f[i].grounded = false; }
                self.beat(0);
            }
            _ => {}
        }
    }

    fn next_stage(&mut self) {
        let sg = self.stage();
        let (h, r) = (self.dir.hero, self.dir.rival);
        self.unhold(h); self.unhold(r);
        for i in [r, h] { if self.valid(i) && self.f[i].state == st::FLEE { self.f[i].enter(st::FREE, 0.0); self.f[i].v = ZERO; } }
        if (sg.flags as u32) & sflag::CLEAR_ON_EXIT != 0 {
            for i in 0..MAX_FIGHTERS { if self.f[i].on && self.f[i].ai() && i != r { self.remove(i); } }
        }
        if self.dir.stage + 1 < self.n_stages { let n = self.dir.stage + 1; self.enter_stage(n); }
        else if (sg.flags as u32) & sflag::ENDLESS != 0 { self.dir.wave += 1; self.enter_stage(0); }
        else { self.finish(1); }
    }

    pub fn finish(&mut self, outcome: u8) {
        if self.dir.outcome != 0 { return; }
        self.dir.outcome = outcome; self.dir.end_t = 0.0;
        for i in 0..MAX_FIGHTERS {
            if self.f[i].on && self.f[i].hero() {
                self.break_combo(i, 0.0);
                if outcome == 1 { let bonus = 2000.0 * self.f[i].hp / self.f[i].max_hp.max(1.0); self.f[i].score += bonus; }
            }
            if self.f[i].on { self.f[i].floor_hp = 0.0; }
        }
        self.ev(ev::OUTCOME, self.dir.hero, outcome as f32);
    }

    pub fn direct(&mut self, dt: f32) {
        self.dir.gap -= dt; self.dir.intro -= dt;
        if self.dir.outcome != 0 { self.dir.end_t += dt; return; }
        if !self.dir.running { return; }
        self.dir.t += dt; self.dir.beat_t += dt;
        let (h, r) = (self.dir.hero, self.dir.rival);
        let heroes = self.f.iter().filter(|f| f.on && f.hero()).count();
        let up = self.f.iter().filter(|f| f.alive() && f.hero()).count();
        if heroes > 0 && up == 0 && self.rules.no_end <= 0.0 && self.rules.respawn_time <= 0.0 { self.finish(2); return; }
        let sg = self.stage(); let kind = sg.kind as u8;

        if kind != stage::FIGHT && kind != stage::REST {
            if !self.alive(h) || !self.valid(r) || (!self.alive(r) && kind != stage::FINALE) { self.next_stage(); return; }
            match kind {
                stage::OPENING => self.run_opening(h, r, dt),
                stage::CRATER => self.run_crater(h, r, sg, dt),
                stage::STANDOFF => self.run_standoff(h, r, sg),
                stage::PURSUIT => self.run_pursuit(h, r, sg, dt),
                stage::FINALE => self.run_finale(h, r, sg, dt),
                _ => self.next_stage(),
            }
            return;
        }

        if kind == stage::FIGHT && (sg.flags as u32) & sflag::LEAD != 0 && self.alive(h) && self.alive(r) { self.run_lead(h, r, sg, dt); }

        // Trickle in reinforcements.
        self.dir.spawn_t -= dt;
        if self.remaining() > 0 && self.dir.spawn_t <= 0.0 {
            let (a, b) = self.spawn_range(self.dir.stage);
            let cap = self.rules.max_alive.max(1.0) as usize;
            for k in a..b {
                let sp = self.spawns[k];
                if self.dir.spawned[k] >= sp.count as u32 || self.dir.t < sp.delay { continue; }
                if self.count_foes(0) >= cap { break; }
                self.spawn_one(k, false);
                self.dir.spawn_t = self.rules.spawn_gap;
                if self.rules.spawn_gap > 0.0 { break; }
            }
        }
        let frac = |w: &World, i: usize| if w.alive(i) { w.f[i].hp / w.f[i].max_hp.max(1.0) } else { 0.0 };
        let done = match sg.until as u8 {
            until::CLEARED => self.remaining() == 0 && self.count_foes(0) == 0,
            until::RIVAL_HP => frac(self, r) <= sg.value + 1e-3,
            until::TIME => self.dir.t >= sg.value,
            until::EITHER_HP => frac(self, r) <= sg.value + 1e-3 || frac(self, h) <= (sg.floor_a + 0.02).max(0.3),
            _ => false,
        } || (sg.time_max > 0.0 && self.dir.t >= sg.time_max);
        if done && self.dir.t >= sg.time_min {
            self.dir.clear_t += dt;
            let wait = if sg.until as u8 == until::CLEARED && self.dir.stage + 1 < self.n_stages { self.rules.wave_gap } else if sg.until as u8 == until::CLEARED { 0.3 } else { 0.5 };
            if self.dir.clear_t >= wait && !self.clash.on { self.next_stage(); }
        }
    }

    /// The rival breaks off toward the stage's mark. `carry` sweeps the hero along.
    fn begin_lead(&mut self, h: usize, r: usize, sg: Stage, carry: bool) {
        if self.clash.on { return; }
        let mark = self.dir.anchor;
        let from = self.f[r].p;
        self.place(r, from);
        let f = &mut self.f[r];
        f.enter(st::FLEE, 0.0); f.flying = true; f.grounded = false; f.from = from; f.goal = mark; f.invuln = 0.5; f.pressure = 0.0; f.juggle = 0; f.ai_chain = 0;
        let dur = clamp(from.dist(mark) / 110.0, 0.5, 1.4);
        f.dur = dur;
        self.emit(ev::LUNGE, r, h, from, (mark - from).norm_or(UP), 40.0, 2.0, NONE);
        self.dir.beat = 1; self.dir.beat_t = 0.0;
        if carry && !matches!(self.f[h].state, st::TRANSFORM | st::FINISHER) {
            let hp = self.f[h].p;
            let to = self.anchor(sg.ax, sg.ay, sg.az, h);
            self.place(h, hp);
            let f = &mut self.f[h];
            f.enter(st::FLEE, dur); f.flying = true; f.grounded = false; f.from = hp; f.goal = to; f.invuln = dur + 0.3; f.target = r;
            self.dir.beat = 2;
        }
    }

    fn run_lead(&mut self, h: usize, r: usize, sg: Stage, dt: f32) {
        if self.dir.beat == 0 {
            let leash = lead_radius(&sg) * 1.8;
            if self.f[r].state == st::FREE && self.dir.beat_t > 3.0 && self.f[r].p.dist(self.dir.anchor) > leash { self.begin_lead(h, r, sg, true); }
            return;
        }
        let k = smooth(self.dir.beat_t / self.f[r].dur.max(0.1));
        let both = if self.dir.beat == 2 { 2 } else { 1 };
        for i in [r, h].into_iter().take(both) {
            if self.f[i].state != st::FLEE { continue; }
            self.glide(i, k, dt);
            self.f[i].boost = 1.0; self.f[i].invuln = self.f[i].invuln.max(0.2);
            let g = self.f[i].goal; self.face(i, g, 12.0, dt);
            if k >= 1.0 {
                let can = self.def(i).can_fly > 0.0; let air = self.altitude(i) > 0.5;
                let f = &mut self.f[i]; f.enter(st::FREE, 0.0); f.v = ZERO; f.boost = 0.0; f.flying = can && air; f.grounded = !air; f.invuln = 0.2;
            }
        }
        if k >= 1.0 {
            let (p, q) = (self.f[h].p, self.f[r].p);
            self.face(h, q, 0.0, 1.0); self.face(r, p, 0.0, 1.0);
            self.f[r].ai_cd = 0.6; self.f[h].combo_t = self.f[h].combo_t.max(self.rules.combo_timeout);
            self.dir.beat = 0; self.dir.beat_t = 0.0;
        }
    }

    fn glide(&mut self, i: usize, k: f32, dt: f32) {
        let f = &mut self.f[i];
        let np = f.from.lerp(f.goal, k);
        f.v = (np - f.p) * (1.0 / dt); f.p = np;
    }

    fn run_opening(&mut self, h: usize, r: usize, dt: f32) {
        let t = self.dir.beat_t;
        let (a, b) = (self.f[h].from, self.f[r].from);
        let mid = self.dir.anchor; let d = (b - a).norm_or(v3(0.0, 0.0, 1.0));
        match self.dir.beat {
            0 => { self.face(h, mid, 0.0, dt); self.face(r, mid, 0.0, dt); if t > 1.4 || (t > 0.3 && self.f[h].pressed(btn::STRIKE)) { self.hold(h, 4.0); self.hold(r, 4.0); self.beat(1); self.emit(ev::LUNGE, h, r, a, d, 40.0, 2.0, NONE); } }
            1 => {
                let k = clamp(t / 0.6, 0.0, 1.0); let k = k * k;
                self.f[h].goal = mid - d * 0.7; self.f[r].goal = mid + d * 0.7;
                self.glide(h, k, dt); self.glide(r, k, dt);
                if k >= 1.0 {
                    self.emit(ev::SHOCKWAVE, h, r, mid, d, 30.0, 0.0, NONE);
                    self.f[h].hold_pose = 7.0; self.f[r].hold_pose = 7.0; self.f[h].serial += 1; self.f[r].serial += 1;
                    self.f[h].v = ZERO; self.f[r].v = ZERO;
                    self.dir.slowmo = 0.3; self.beat(2);
                }
            }
            _ => {
                let k = ease_out(t / 0.6);
                self.f[h].p = mid - d * (0.7 + 7.0 * k); self.f[r].p = mid + d * (0.7 + 7.0 * k);
                if t > 0.15 && self.f[h].hold_pose == 7.0 { self.hold(h, 0.0); self.hold(r, 0.0); }
                if t > 0.7 { self.next_stage(); }
            }
        }
    }

    fn run_crater(&mut self, h: usize, r: usize, sg: Stage, dt: f32) {
        let t = self.dir.beat_t;
        let c = self.dir.anchor; let side = self.f[h].dir;
        let rad = if sg.radius > 0.0 { sg.radius } else { 16.0 };
        // Bracing during the fall softens the landing.
        if self.dir.beat <= 2 && (self.f[h].pressed(btn::COUNTER) || self.f[h].pressed(btn::EVADE)) && self.dir.braced == 0.0 {
            self.dir.braced = 1.0; let p = self.f[h].p; self.emit(ev::BLOCK, r, h, p, UP, 0.0, 2.0, NONE);
        }
        match self.dir.beat {
            0 => {
                let k = smooth(t / 0.7); self.glide(h, k, dt); self.glide(r, k, dt);
                let (p, q) = (self.f[h].p, self.f[r].p); self.face(h, q, 10.0, dt); self.face(r, p, 10.0, dt);
                if t >= 0.7 { self.hold(r, 7.0); self.hold(h, 8.0); self.beat(1); }
            }
            1 => if t >= 0.4 {
                let p = self.f[h].p;
                self.emit(ev::HIT, r, h, p, -UP, 40.0, 2.0, NONE);
                self.emit(ev::SHOCKWAVE, r, h, p, -UP, 12.0, 2.0, NONE);
                self.f[h].from = p; self.f[h].goal = c + UP * self.half(h); self.f[h].flash = 0.15;
                self.dir.slowmo = 0.15; self.beat(2);
            },
            2 => {
                let k = clamp(t / 0.4, 0.0, 1.0); self.glide(h, k * k, dt);
                if k >= 1.0 {
                    self.crater(c, rad, rad * 0.3, r);
                    self.blast_props(c, rad * 1.3, 9999.0, r);
                    let g = self.terrain.ground(c.x, c.z);
                    self.dir.anchor = v3(c.x, g, c.z);
                    self.f[h].p = v3(c.x, g + self.half(h), c.z); self.f[h].flying = false; self.f[h].grounded = true;
                    self.hold(h, 3.0);
                    self.emit(ev::CRASH, h, r, c, UP, 60.0, 0.0, NONE);
                    self.scripted_damage(h, r, sg.value * 0.5);
                    self.f[r].from = self.f[r].p; self.f[r].goal = c + UP * (sg.by.max(22.0)) + side * 3.0;
                    self.hold(r, 0.0);
                    self.beat(3);
                }
            }
            3 => {
                self.glide(r, smooth(t / 0.8), dt);
                if t >= 0.9 {
                    let mv = if sg.beat_move >= 0.0 && (sg.beat_move as usize) < self.n_moves { sg.beat_move as usize } else { self.pick(r, slot::BEAM, 0) };
                    if mv == NONE { self.beat(5); return; }
                    self.f[r].hold_pose = 0.0; self.f[r].mv = mv; self.f[r].anim = self.moves[mv].anim; self.f[r].target = h;
                    self.f[r].enter(st::BEAM_CHARGE, 0.7);
                    let p = self.f[r].p; self.emit(ev::BEAM_CHARGE, r, h, p, -UP, 0.7, self.moves[mv].fx, mv);
                    self.beat(4);
                }
            }
            4 => {
                let k = self.f[r].beam;
                if k != NONE {
                    self.beams[k].scripted = true;
                    if self.f[r].fired == 0 && self.beams[k].hit { self.f[r].fired = 1; self.scripted_damage(h, r, sg.value * 0.5); let p = self.f[h].p; self.emit(ev::EXPLODE, r, h, p, UP, rad, 1.0, self.beams[k].mv); self.f[h].flash = 0.2; }
                    self.f[h].flash = self.f[h].flash.max(0.03);
                }
                let g = self.terrain.ground(self.f[h].p.x, self.f[h].p.z) + self.half(h); self.f[h].p.y = g;
                if (self.f[r].state == st::FREE && t > 0.2) || t > 5.0 { self.hold(r, 0.0); self.beat(5); }
            }
            _ => if t > 0.8 { self.next_stage(); },
        }
    }
    fn scripted_damage(&mut self, h: usize, r: usize, frac: f32) {
        let k = if self.dir.braced > 0.0 { 0.5 } else { 1.0 };
        let f = &mut self.f[h];
        let floor = (f.floor_hp.max(0.05) * f.max_hp).min(f.hp);
        f.hp = (f.hp - frac * f.max_hp * k).max(floor); f.last_by = r; f.hits_taken += 1;
    }

    fn run_standoff(&mut self, h: usize, r: usize, sg: Stage) {
        let t = self.dir.beat_t;
        match self.dir.beat {
            0 => if t > sg.time_min.max(1.2) || (t > 0.6 && self.f[h].pressed(btn::STRIKE | btn::CHARGE | btn::SPECIAL)) {
                self.hold(h, 2.0);
                let cost = self.def(h).transform_cost.max(1.0);
                self.f[h].meter = self.f[h].meter.max(cost);
                self.beat(1);
            },
            1 => {
                let go = self.f[h].held(btn::CHARGE) || self.f[h].pressed(btn::CHARGE | btn::SPECIAL | btn::STRIKE);
                let auto = sg.time_max > 0.0 && t > sg.time_max;
                if (go && t > 0.3) || auto {
                    if self.can_transform(h) { self.f[h].hold_pose = 0.0; self.start_transform(h); self.beat(2); }
                    else { self.beat(3); }
                }
            }
            2 => if self.f[h].state != st::TRANSFORM { self.hold(h, 2.0); self.beat(3); },
            _ => if t > 0.6 { self.unhold(r); self.next_stage(); },
        }
    }

    fn run_pursuit(&mut self, h: usize, r: usize, sg: Stage, dt: f32) {
        let t = self.dir.beat_t;
        let goal = self.dir.anchor;
        if self.f[r].state != st::FLEE { self.f[r].enter(st::FLEE, 0.0); self.f[r].flying = true; self.f[r].grounded = false; }
        let fl = sg.flags as u32; let low = fl & sflag::GROUNDED != 0; let heavy_fire = fl & sflag::BARRAGE != 0;
        let mut to = goal - self.f[r].p; let mut left = to.len();
        // Reaching the mark early, the fugitive keeps running around the arena.
        if left < 12.0 && t < sg.time_min + 1.0 {
            let a = yaw_of(goal) + 1.3; let rad = goal.flat().len().max(80.0).min(self.terrain.radius * 0.8);
            let q = from_yaw(a) * rad; let g = self.terrain.ground(q.x, q.z);
            self.dir.anchor = v3(q.x, if low { g + sg.by.max(3.0) } else { goal.y.max(g + 40.0) }, q.z);
            to = self.dir.anchor - self.f[r].p; left = to.len();
        }
        let gap = self.f[h].p.dist(self.f[r].p);
        let hs = self.def(h).fly_speed * self.speed_mult(h) * self.rules.boost_mult.max(1.0);
        // Rubber-band so the chase stays close but can be won.
        let pace = if t < sg.time_min { if gap < 22.0 { 1.15 } else { 0.85 } } else if gap > 45.0 { 0.5 } else { 0.7 };
        let sp = hs * pace * if t < 0.8 { 1.5 } else { 1.0 };
        let dn = to.norm_or(UP);
        let side = dn.cross(UP).norm_or(v3(1.0, 0.0, 0.0));
        let weave = side * ((t * 1.7).sin() * 0.35);
        let mut v = if left > 3.0 { (dn + weave).norm() * sp.min(left / dt) } else { side * ((t * 2.0).sin() * 6.0) };
        if low && left > 3.0 {
            let p = self.f[r].p; let ahead = p + v * 0.3;
            let want = self.terrain.ground(ahead.x, ahead.z).max(self.terrain.ground(p.x, p.z)) + sg.by.max(3.0);
            v.y = clamp((want - p.y) * 3.0, -60.0, 60.0);
        }
        self.f[r].v = v; self.f[r].boost = 1.0; self.f[r].invuln = self.f[r].invuln.max(0.05);
        self.f[h].target = r;
        let at = self.f[r].p + if left > 3.0 { v } else { self.f[h].p - self.f[r].p }; self.face(r, at, 6.0, dt);
        // Harassment fire over the shoulder.
        self.dir.path -= dt;
        let mv = if sg.beat_move >= 0.0 { sg.beat_move as usize } else { self.pick(r, slot::BLAST, 0) };
        if self.dir.path <= 0.0 && mv < self.n_moves && t > 1.0 && gap > 15.0 {
            self.dir.path = if heavy_fire { 0.22 } else { 0.5 };
            let m = self.moves[mv]; let o = self.f[r].p;
            if heavy_fire && self.rng.chance(0.7) {
                // Most of a barrage bursts in the chaser's path.
                let hp = self.f[h].p + self.f[h].v * 0.45;
                let off = side * (self.rng.range(3.0, 12.0) * if self.rng.chance(0.5) { 1.0 } else { -1.0 });
                let mut at = hp + off + dn * self.rng.range(-4.0, 10.0);
                at.y = if low { self.terrain.ground(at.x, at.z) } else { at.y + self.rng.range(-6.0, 6.0) };
                let d = (at - o).norm_or(-dn);
                let q = self.spawn_proj(r, mv, NONE, o, d * m.speed.max(60.0) * 1.4, 0.0);
                self.projs[q].dmg *= 0.5;
                self.emit(ev::FIRE, r, h, o, d, m.radius, 0.0, mv);
            } else {
                let d = ((self.f[h].p - o).norm() + self.rng.unit() * 0.08).norm();
                self.spawn_proj(r, mv, h, o, d * m.speed.max(20.0), 0.0);
                self.emit(ev::FIRE, r, h, o, d, m.radius, 0.0, mv);
            }
        }
        // The hero's boost is free while chasing.
        let mx = self.def(h).ki; self.f[h].ki = (self.f[h].ki + 20.0 * dt).min(mx);
        let caught = gap < (if sg.radius > 0.0 { sg.radius } else { 7.0 }) && t > sg.time_min.max(1.5);
        if caught || (sg.time_max > 0.0 && t > sg.time_max) {
            self.f[r].invuln = 0.0; self.f[r].boost = 0.0; self.f[r].enter(st::FREE, 0.0); self.f[r].v = ZERO;
            if caught { self.f[h].score += 500.0; let p = self.f[r].p; self.emit(ev::SHOCKWAVE, h, r, p, dn, 10.0, 2.0, NONE); }
            self.next_stage();
        }
    }

    fn run_finale(&mut self, h: usize, r: usize, sg: Stage, dt: f32) {
        let t = self.dir.beat_t;
        match self.dir.beat {
            0 => {
                let k = smooth(t / 1.0); self.glide(h, k, dt); self.glide(r, k, dt);
                let (p, q) = (self.f[h].p, self.f[r].p); self.face(h, q, 8.0, dt); self.face(r, p, 8.0, dt);
                if t >= 1.0 {
                    let beam_of = |w: &World, i: usize| { let u = w.pick(i, slot::ULTIMATE, 0); if u != NONE && w.moves[u].kind as u8 == kind::BEAM { u } else { w.pick(i, slot::BEAM, 0) } };
                    let hm = if sg.beat_move >= 0.0 && (sg.beat_move as usize) < self.n_moves { sg.beat_move as usize } else { beam_of(self, h) };
                    let rm = beam_of(self, r);
                    if hm == NONE || rm == NONE { self.f[r].floor_hp = 0.0; self.knock_out(h, r, -UP, 30.0); self.beat(4); return; }
                    for (i, o, mv) in [(h, r, hm), (r, h, rm)] {
                        let f = &mut self.f[i]; f.hold_pose = 0.0; f.mv = mv; f.anim = self.moves[mv].anim; f.target = o; f.v = ZERO;
                        f.enter(st::BEAM_CHARGE, 1.8); f.phase = 1;
                        let p = f.p; self.emit(ev::BEAM_CHARGE, i, o, p, UP, 1.8, self.moves[mv].fx, mv);
                    }
                    self.beat(1);
                }
            }
            1 => {
                // Hold both charges until released together.
                for i in [h, r] { if self.f[i].state == st::BEAM_CHARGE { self.f[i].dur = self.f[i].dur.max(self.f[i].t + 0.05); self.f[i].charge = clamp(t / 1.8, 0.0, 1.0); } }
                if t >= 1.8 || (t > 1.0 && self.f[h].pressed(btn::KI | btn::STRIKE | btn::SPECIAL)) {
                    self.fire_beam(h, true); self.fire_beam(r, true);
                    if self.f[h].beam != NONE && self.f[r].beam != NONE { self.start_clash(h, r, true); self.beat(2); }
                    else { self.f[r].floor_hp = 0.0; self.knock_out(h, r, -UP, 30.0); self.beat(4); }
                }
            }
            2 => { if !self.clash.on { self.beat(3); } }
            3 => {
                // Drive the loser into the ground and carve a trench.
                let k = self.f[h].beam;
                if self.alive(r) {
                    let d = if k != NONE { self.beams[k].d } else { (self.f[r].p - self.f[h].p).norm_or(-UP) };
                    self.f[r].floor_hp = 0.02; self.f[r].invuln = 0.0;
                    if self.f[r].state != st::HITSTUN { self.f[r].enter(st::HITSTUN, 1.0); }
                    self.f[r].dur = self.f[r].t + 1.0; self.f[r].flying = true; self.f[r].grounded = false;
                    self.f[r].p += (d + v3(0.0, -0.6, 0.0)).norm() * (70.0 * dt);
                    self.f[r].freeze = 0.0;
                    if self.altitude(r) < 1.0 || t > 1.6 {
                        let p = self.f[r].p;
                        self.f[r].floor_hp = 0.0;
                        let along = d.flat().norm_or(v3(0.0, 0.0, 1.0));
                        for s in 0..8 { let q = p + along * (s as f32 * 9.0 - 10.0); self.crater(q, 11.0, 5.0, h); }
                        self.blast_props(p, 60.0, 99999.0, h);
                        self.emit(ev::SHOCKWAVE, h, r, p, along, 80.0, 3.0, NONE);
                        self.knock_out(h, r, d, 30.0);
                        self.dir.anchor = p;
                        self.beat(4);
                    }
                } else { self.beat(4); }
            }
            _ => {
                if t > 1.2 && self.f[h].beam != NONE { self.end_beam(h); self.f[h].enter(st::FREE, 0.0); }
                if t > sg.time_max.max(2.0) { self.next_stage(); }
            }
        }
    }
}
