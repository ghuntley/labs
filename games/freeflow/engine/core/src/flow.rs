//! Choreography for free-flow brawling: choosing a move for the distance and
//! angle at hand, one continuous approach that ends exactly at contact,
//! paired moves that carry attacker and victim along a shared path, authored
//! knockdown arcs, vaults and beatdowns.
use crate::combat::{has_flag, kind_of};
use crate::defs::*;
use crate::math::*;
use crate::tables::*;
use crate::world::*;

const REF_HEIGHT: f32 = 1.8;
const PI: f32 = core::f32::consts::PI;

/// Rotate a frame-local offset (+x left, +z forward) into the world.
pub fn frame(o: V3, yaw: f32, x: f32, y: f32, z: f32) -> V3 {
    let (s, c) = (yaw.sin(), yaw.cos());
    v3(o.x + x * c + z * s, o.y + y, o.z - x * s + z * c)
}

impl World {
    pub fn brawler(&self, t: usize) -> bool {
        // Ordinary opposition that the brawl choreography applies to.
        let o = &self.f[t];
        self.rules.pvp <= 0.0 && !o.hero() && o.ctrl != ctrl::DUELIST && self.def(t).boss < 2.0 && !(o.ctrl == ctrl::REMOTE && !o.ext)
    }
    pub fn grabbable(&self, t: usize) -> bool {
        // A co-op foe steered elsewhere can still be taken hold of here.
        self.alive(t) && (self.f[t].ctrl != ctrl::REMOTE || self.f[t].ext) && !matches!(self.f[t].state, st::HELD | st::TRANSFORM | st::FLEE | st::FINISHER | st::SPAWN | st::VICTIM)
    }
    pub fn has_pair(&self, mv: usize) -> bool { mv < self.n_moves && self.moves[mv].pair_len >= 2.0 }
    pub fn engaged(&self, i: usize, j: usize) -> bool {
        let f = &self.f[i];
        f.state == st::STRIKE && f.target == j && f.hero() && (f.phase == 0 || f.t - self.mvd(f.mv).startup < 0.25 || self.mvd(f.mv).ticks > 1.0)
    }
    pub fn body_scale(&self, i: usize) -> f32 { self.def(i).height / REF_HEIGHT }

    /// Centre-to-centre distance at which `mv` lands.
    pub fn spacing(&self, i: usize, t: usize, mv: usize) -> f32 {
        let m = self.mvd(mv);
        if m.pair_len >= 2.0 {
            let k = self.key(mv, 0);
            return ((k.x - k.ax).powi(2) + (k.z - k.az).powi(2)).sqrt() * self.pair_scale(i, t);
        }
        if m.contact > 0.0 {
            // The attacker's limbs set the reach; a bulkier victim adds girth.
            let bulk = (self.radius(t) - 0.4 * self.body_scale(t)).max(-0.1) * 0.6 + (self.body_scale(t) - 1.0).max(0.0) * 0.15;
            return (m.contact * self.body_scale(i) + bulk).max(0.4);
        }
        (self.radius(i) + self.radius(t)) * 0.7 + m.reach.max(0.2) * 0.8
    }
    fn pair_scale(&self, i: usize, t: usize) -> f32 { clamp(self.body_scale(i) * 0.6 + self.body_scale(t) * 0.4, 0.6, 2.0) }

    // ---------- choosing ----------
    /// Pick the move in `s` that suits the distance, the turn needed and
    /// whether the fight is on the ground, avoiding what was used lately.
    pub fn choose_move(&mut self, i: usize, s: u8, t: usize) -> usize {
        let n = self.sets[self.f[i].def].slots[s as usize].len();
        if n == 0 { return NONE; }
        if n == 1 { return self.sets[self.f[i].def].slots[s as usize][0] as usize; }
        let f = self.f[i];
        let (dist, turn, air) = if self.valid(t) {
            let d = self.f[t].p - f.p;
            let air = (f.flying && !self.lands_on(i, t)) || self.airborne(t);
            (if air { d.len() } else { d.flat().len() }, wrap(yaw_of(d) - f.yaw).abs().to_degrees(), air)
        } else { (1.0, 0.0, f.flying) };
        let memory = (self.rules.move_memory as usize).min(6).min(n - 1);
        let can_pair = self.valid(t) && self.grabbable(t);
        // Armour and great size shrug off casual grabs.
        let heavyset = can_pair && (self.def(t).boss > 0.0 || (self.def(t).armor > 0.0 && self.f[t].poise > 0.0));
        let brawl = if self.valid(t) { self.brawler(t) } else { self.rules.pvp <= 0.0 };
        for pass in 0..3 {
            let mut total = 0.0; let mut pick = NONE;
            for k in 0..n {
                let mv = self.sets[f.def].slots[s as usize][k] as usize;
                let m = self.moves[mv];
                if pass < 2 && m.pair_len >= 2.0 && (!can_pair || (heavyset && !forced_pair(&m))) { continue; }
                let vs = m.versus as u8;
                if pass < 2 && ((vs == versus::BRAWL && !brawl) || (vs == versus::DUEL && brawl)) { continue; }
                let dom = m.domain as u8;
                if pass < 2 && ((dom == domain::GROUND && air) || (dom == domain::AIR && !air)) { continue; }
                let mut w = if m.weight > 0.0 { m.weight } else { 1.0 };
                let off = (m.min_range - dist).max(0.0) + if m.max_range > 0.0 { (dist - m.max_range).max(0.0) } else { 0.0 };
                let toff = (m.min_turn - turn).max(0.0) + if m.max_turn > 0.0 { (turn - m.max_turn).max(0.0) } else { 0.0 };
                if pass == 0 && (off > 0.0 || toff > 0.0) { continue; }
                if pass == 1 { w /= 1.0 + off * 4.0 + toff * 0.1; }
                // Counters and takedowns are far apart, so each slot also recalls its own last pick.
                if memory > 0 && f.last_in[s as usize] as usize == mv && matches!(s, slot::COUNTER | slot::MULTI | slot::FINISHER | slot::ENDER) { w *= 0.02; }
                if let Some(age) = f.recent[..memory].iter().position(|&r| r as usize == mv) {
                    w *= if age == 0 { 0.001 } else { self.rules.variety_weight.max(0.001) * (1.0 + age as f32 * 0.5) };
                }
                total += w;
                if self.rng.f() * total < w { pick = mv; }
            }
            if pick != NONE { self.f[i].last_in[s as usize] = pick as u16; return pick; }
        }
        NONE
    }
    pub fn choose_or(&mut self, i: usize, s: u8, alt: u8, t: usize) -> usize { let m = self.choose_move(i, s, t); if m == NONE { self.choose_move(i, alt, t) } else { m } }
    pub fn remember(&mut self, i: usize, mv: usize) {
        let r = &mut self.f[i].recent;
        r.copy_within(0..5, 1); r[0] = mv as u16;
    }

    /// A hero lifted off the floor to reach one foe comes back down, unless
    /// they choose to fly on or the fight has moved high.
    pub fn settle(&mut self, i: usize) {
        if !self.f[i].lifted { return; }
        let alt = self.altitude(i);
        let staged = (self.stage().flags as u32) & sflag::AIRBORNE != 0;
        let f = &mut self.f[i];
        if !f.flying || f.inp.my > 0.3 || staged { f.lifted = false; return; }
        if f.state == st::FREE && f.t > 0.2 && alt < 14.0 { f.lifted = false; f.flying = false; f.grounded = false; f.ground_born = true; f.v = f.v * 0.3; }
    }

    fn lands_on(&self, i: usize, t: usize) -> bool {
        self.f[i].flying && self.rules.ring_max > 0.0 && self.brawler(t) && !self.airborne(t) && self.f[t].ctrl != ctrl::REMOTE
    }

    /// True when reaching `t` means leaving the ground.
    pub fn airborne(&self, t: usize) -> bool {
        let o = &self.f[t];
        if o.flying { return true; }
        if o.grounded || o.ground_born { return false; }
        self.altitude(t) > 1.0
    }

    // ---------- approach ----------
    /// Seconds from the start of a move to contact over `gap` metres.
    pub fn lead_time(&self, i: usize, mv: usize, gap: f32, air: bool, duel: bool) -> f32 {
        let r = &self.rules; let m = self.mvd(mv);
        let sp = (r.lunge_speed * if air { r.lunge_air_mult.max(0.1) } else { 1.0 } * if duel && r.duel_speed > 0.0 { r.duel_speed } else { 1.0 } * self.speed_mult(i)).max(1.0);
        let tempo = if r.tempo > 0.0 { r.tempo } else { 1.0 };
        let travel = (r.lunge_base + gap / sp) / tempo;
        let cap = r.lunge_max.max(m.startup);
        clamp(travel, m.startup.max(r.lunge_min), cap)
    }

    /// Start a hero's strike as one motion that arrives on the contact frame.
    pub fn approach(&mut self, i: usize, mv: usize, t: usize) {
        let r = self.rules; let m = self.moves[mv];
        let can_fly = self.def(i).can_fly > 0.0;
        // Diving at a foe on the floor ends the approach on foot.
        let dive = self.lands_on(i, t);
        if dive { let f = &mut self.f[i]; f.flying = false; f.grounded = false; f.ground_born = true; f.lifted = false; f.pitch = 0.0; }
        let up = can_fly && (self.f[i].flying || self.airborne(t));
        let mut d = self.f[t].p - self.f[i].p;
        if !up { d.y = 0.0; }
        let dist = d.len();
        let cd = self.spacing(i, t, mv);
        let drop = if dive { (self.f[i].p.y - self.f[t].p.y).max(0.0) } else { 0.0 };
        let gap = (dist - cd).max(0.0).max(drop);
        let lead = self.lead_time(i, mv, gap, up || drop > 3.0, !self.brawler(t));
        let turn = wrap(yaw_of(d) - self.f[i].yaw);
        let lethal = self.will_finish(i, t, mv);
        {
            let f = &mut self.f[i];
            f.act = f.act.wrapping_add(1); f.lead = lead; f.travel = gap; f.turn = turn; f.yaw0 = f.yaw;
            // Swing through the turn already under way; otherwise alternate sides.
            f.mirror = m.alt > 0.0 && if turn.abs() > 0.6 { turn < 0.0 } else { f.act % 2 == 1 };
            f.hop = if up || dive { 0.0 } else if m.hop > 0.0 { m.hop * smooth((gap - 0.8) / 2.0) } else { (gap * r.lunge_hop).min(0.7) * smooth((gap - 1.2) / 1.5) };
        }
        self.claim(i, t);
        if up && !self.f[i].flying { self.f[i].lifted = self.brawler(t) && self.rules.ring_max > 0.0; self.f[i].flying = true; self.f[i].grounded = false; }
        if gap > 0.3 {
            let dn = d.norm_or(self.f[i].fwd());
            let f = &mut self.f[i];
            f.enter(st::LUNGE, lead); f.mv = mv; f.anim = m.anim; f.target = t; f.from = f.p; f.dir = dn;
            f.phase = 3; // a flowing approach: contact lands on arrival
            let p = f.p;
            if dist > 2.5 { self.emit(ev::LUNGE, i, t, p, dn, dist, 0.0, mv); }
            self.emit(ev::SWING, i, t, p, dn, m.damage, lead, mv);
        } else {
            self.begin_strike(i, mv, t);
            self.f[i].lead = m.startup; self.f[i].from = self.f[i].p; self.f[i].travel = 0.0;
            self.f[i].yaw = self.f[i].yaw0;
        }
        if has_flag(&m, flag::ARMOR) { self.f[i].armor_t = lead + m.active; }
        if lethal {
            self.f[i].last_stand = true;
            let p = self.f[t].p; let dn = d.norm_or(UP);
            self.emit(ev::LAST_STAND, i, t, p, dn, lead + if self.has_pair(mv) { m.active } else { 0.0 }, 0.0, mv);
        }
    }

    fn will_finish(&self, i: usize, t: usize, mv: usize) -> bool {
        let m = self.mvd(mv); let o = &self.f[t]; let d = self.def(t);
        if !self.f[i].hero() || !o.ai() || d.boss > 0.0 || o.ext || !self.is_last_foe(t) { return false; }
        if o.invuln > 0.0 || (d.armor > 0.0 && o.poise > 0.0 && !has_flag(&m, flag::GUARDBREAK)) { return false; }
        if has_flag(&m, flag::DAZE) || has_flag(&m, flag::QUICK) || m.ticks > 1.0 && !self.has_pair(mv) { return false; }
        if self.f[i].combo >= 2 || kind_of(&m) == kind::FINISHER || has_flag(&m, flag::EXECUTE) { return true; }
        m.damage * self.power(i) >= o.hp
    }

    /// The foe about to be struck stops and squares up.
    pub fn claim(&mut self, i: usize, t: usize) {
        if !self.brawler(t) || self.f[t].ctrl == ctrl::REMOTE { return; }
        self.f[t].claim = i;
    }
    pub fn claimed(&self, t: usize) -> bool {
        let c = self.f[t].claim;
        if !self.alive(c) { return false; }
        let f = &self.f[c];
        f.target == t && (f.state == st::LUNGE || (f.state == st::STRIKE && f.phase == 0))
    }

    pub fn run_approach(&mut self, i: usize, dt: f32) {
        let f = self.f[i]; let t = f.target; let m = self.mvd(f.mv);
        if !self.alive(t) || self.f[t].state == st::VICTIM && self.f[t].partner != i { self.f[i].enter(st::FREE, 0.0); self.f[i].partner = NONE; return; }
        let cd = self.spacing(i, t, f.mv);
        let tp = self.f[t].p;
        let mut d = tp - f.from;
        if !f.flying { d.y = 0.0; }
        let dn = d.norm_or(f.dir);
        let mut goal = tp - dn * cd;
        if !f.flying { goal.y = self.terrain.ground(goal.x, goal.z) + self.half(i); }
        let k = clamp(f.t / f.dur.max(0.01), 0.0, 1.0);
        // Push off hard, carry speed through the middle, arrive moving.
        let e = k * (1.35 - 0.35 * k) * 0.6 + smooth(k) * 0.4;
        let mut np = f.from.lerp(goal, e);
        if !f.flying {
            let g = self.terrain.ground(np.x, np.z) + self.half(i);
            np.y = g.max(np.y) + (k * PI).sin().max(0.0) * f.hop;
        }
        self.f[i].v = (np - f.p) * (1.0 / dt);
        self.f[i].p = np; self.f[i].dir = dn;
        let want = yaw_of(dn);
        self.f[i].yaw = wrap(f.yaw0 + wrap(want - f.yaw0) * ease_out(k / 0.45));
        self.f[i].pitch = if f.flying { dn.y.asin() } else { 0.0 };
        self.square_up(i, t, dt);
        if k >= 1.0 {
            let stand = f.last_stand;
            self.f[i].v = ZERO; self.f[i].yaw = want;
            if !self.f[i].flying { self.f[i].grounded = true; self.f[i].p.y = goal.y; }
            self.begin_strike(i, f.mv, t);
            if self.f[i].state == st::STRIKE {
                self.f[i].last_stand = stand;
                self.f[i].t = m.startup;
                self.f[i].phase = 1;
                self.land_blow(i, t, f.mv);
            }
        }
    }

    fn square_up(&mut self, i: usize, t: usize, dt: f32) {
        if self.f[t].claim != i || !matches!(self.f[t].state, st::FREE | st::HITSTUN | st::STUN | st::GUARD) { return; }
        let at = self.f[i].p;
        self.face(t, at, 14.0, dt);
        if self.f[t].state == st::FREE { let o = &mut self.f[t]; o.v = o.v * (1.0 - damp(20.0, dt)); }
    }

    /// Hold exact spacing through the wind-up of a close strike.
    pub fn align(&mut self, i: usize, t: usize, dt: f32) {
        let f = self.f[i]; let m = self.mvd(f.mv);
        let cd = self.spacing(i, t, f.mv);
        let at = self.f[t].p;
        let mut d = at - f.p; if !f.flying { d.y = 0.0; }
        let l = d.len();
        if l < 1e-3 || l > cd + 3.0 { return; }
        let k = clamp(f.t / m.startup.max(0.01), 0.0, 1.0);
        let want = yaw_of(d);
        self.f[i].yaw = if k >= 1.0 { want } else { wrap(f.yaw0 + wrap(want - f.yaw0) * ease_out(k / 0.7)) };
        let mut goal = at - d * (cd / l);
        if !f.flying { goal.y = if f.ground_born { self.terrain.ground(goal.x, goal.z) + self.half(i) } else { f.p.y }; }
        let left = (m.startup - f.t).max(0.0);
        let w = if left <= 0.0 { 1.0 } else { (dt / (left + dt)).min(1.0) };
        self.f[i].p = f.p.lerp(goal, w);
        self.f[i].v = ZERO;
        self.square_up(i, t, dt);
    }

    /// Contact, or the start of a paired move.
    pub fn land_blow(&mut self, i: usize, t: usize, mv: usize) {
        if self.has_pair(mv) && self.f[i].hero() && self.grabbable(t) && self.f[i].state == st::STRIKE {
            let m = self.moves[mv];
            if self.brawler(t) || forced_pair(&m) {
                let dir = (self.f[t].p - self.f[i].p).flat().norm_or(self.f[i].fwd());
                let o = self.f[i].p;
                self.begin_pair(i, mv, t, NONE, o, yaw_of(dir), 0.0);
                return;
            }
        }
        self.f[i].hit_at = self.time;
        self.contact(i, t, mv);
        if self.valid(t) && self.f[t].claim == i { self.f[t].claim = NONE; }
    }

    /// Seconds after contact before the next action may start.
    pub fn chain_at(&self, i: usize) -> f32 {
        let f = &self.f[i]; let m = self.mvd(f.mv); let r = &self.rules;
        let tempo = if r.tempo > 0.0 { r.tempo } else { 1.0 };
        if f.pair_mv == f.mv && f.pair_mv != NONE && f.phase >= 1 { return m.startup + m.active + m.cancel; }
        let gap = if has_flag(&m, flag::QUICK) || !f.hero() { m.cancel } else { m.cancel.max(self.gap_for(f.target) / tempo) };
        m.startup + gap
    }
    /// One-on-one duels keep a quicker beat than a brawl.
    pub fn gap_for(&self, t: usize) -> f32 {
        let r = &self.rules;
        let duel = r.pvp > 0.0 || (self.valid(t) && !self.brawler(t));
        if duel && r.duel_gap > 0.0 { r.duel_gap.min(r.chain_gap) } else { r.chain_gap }
    }

    // ---------- paired moves ----------
    fn key(&self, mv: usize, k: usize) -> PathKey {
        let m = &self.moves[mv];
        self.keys[((m.pair_start as usize) + k.min((m.pair_len as usize).saturating_sub(1))).min(MAX_KEYS - 1)]
    }
    fn sample_path(&self, mv: usize, u: f32) -> PathKey {
        let n = self.moves[mv].pair_len as usize;
        let mut a = self.key(mv, 0);
        if u <= a.u { return a; }
        for k in 1..n {
            let b = self.key(mv, k);
            if u <= b.u {
                let w = smooth((u - a.u) / (b.u - a.u).max(1e-4));
                let l = |x: f32, y: f32| lerp(x, y, w);
                return PathKey { u, x: l(a.x, b.x), y: l(a.y, b.y), z: l(a.z, b.z), yaw: l(a.yaw, b.yaw), ax: l(a.ax, b.ax), ay: l(a.ay, b.ay), az: l(a.az, b.az), ayaw: l(a.ayaw, b.ayaw), hit: 0.0 };
            }
            a = b;
        }
        a
    }
    fn pair_points(&self, i: usize, t: usize, k: &PathKey, side: f32) -> (V3, f32) {
        let f = &self.f[i]; let s = f.pair_k;
        let mut p = frame(f.pair_o, f.pair_yaw, k.x * side * s, k.y * s, k.z * s);
        p.y += self.half(t);
        (p, wrap(f.pair_yaw + (k.yaw * side).to_radians()))
    }

    /// Lock attacker and one or two victims into a shared path. `pull` seconds
    /// are spent drawing everyone onto the first key.
    pub fn begin_pair(&mut self, i: usize, mv: usize, t: usize, t2: usize, origin: V3, yaw: f32, pull: f32) {
        let m = self.moves[mv];
        let fin = kind_of(&m) == kind::FINISHER;
        let s = self.pair_scale(i, t);
        let k0 = self.key(mv, 0);
        let mut o = origin - UP * self.half(i);
        o = frame(o, yaw, -k0.ax * s, 0.0, -k0.az * s);
        let air = self.f[i].flying;
        if !air { o.y = self.terrain.ground(o.x, o.z); }
        let n = m.pair_len as usize;
        // Every marked key before the end is a blow; the release is the last.
        let mut hits = 1; for k in 0..n { let key = self.key(mv, k); if key.hit > 0.0 && key.u < 0.999 { hits += 1; } }
        let stand = self.f[i].last_stand;
        let dur = m.startup + m.active + m.recover;
        {
            let f = &mut self.f[i];
            f.enter(if fin { st::FINISHER } else { st::STRIKE }, dur);
            f.t = m.startup - pull; f.pull = pull; f.phase = 1;
            f.mv = mv; f.anim = m.anim; f.target = t; f.partner = t; f.v = ZERO; f.from = f.p; f.dir = from_yaw(yaw);
            f.mirror = false; f.paired = 1; f.pair_mv = mv; f.pair_u = 0.0; f.pair_o = o; f.pair_yaw = yaw; f.pair_k = s; f.pair_side = 1.0;
            f.pair2 = t2; f.pair_key = 0; f.pair_hits = hits.max(1); f.yaw0 = f.yaw; f.last_stand = stand;
            f.invuln = f.invuln.max(pull + m.active + 0.25);
            f.queued = 0;
        }
        for (v, side) in [(t, 1.0), (t2, -1.0)] {
            if v == NONE { continue; }
            self.release_token(v); self.end_beam(v);
            let x = &mut self.f[v];
            x.enter(st::VICTIM, dur + pull); x.partner = i; x.v = ZERO; x.from = x.p; x.yaw0 = x.yaw; x.react = m.react;
            x.paired = 2; x.pair_mv = mv; x.pair_u = 0.0; x.pair_o = o; x.pair_yaw = yaw; x.pair_k = s; x.pair_side = side;
            x.armor_t = 0.0; x.poise = 0.0; x.ai_chain = 0; x.countered = false; x.claim = NONE; x.invuln = 0.0; x.mercy = 0.0;
            x.flying = air; x.grounded = !air; x.mv = mv; x.last_mv = mv;
            if x.ctrl == ctrl::REMOTE { x.puppet = true; x.serial += 100000; x.tele = 0.0; x.tele_kind = 0; }
        }
        // Bystanders give the pair room.
        for j in 0..MAX_FIGHTERS {
            if j == t || j == t2 || !self.f[j].alive() || !self.f[j].ai() || self.f[j].target != i { continue; }
            if matches!(self.f[j].state, st::WINDUP | st::LUNGE) && self.f[j].ctrl == ctrl::CROWD {
                self.release_token(j); self.f[j].enter(st::FREE, 0.0); self.f[j].ai_cd = m.active + 0.5;
            }
        }
        self.f[i].gap_t = self.f[i].gap_t.max(pull + m.active + 0.6);
        let p = self.f[i].p.lerp(self.f[t].p, 0.5);
        self.emit(ev::GRAB, i, t, p, from_yaw(yaw), m.active, if t2 != NONE { 1.0 } else { 0.0 }, mv);
        self.run_pair(i);
    }

    pub fn run_pair(&mut self, i: usize) {
        let f = self.f[i]; let mv = f.pair_mv; let m = self.mvd(mv);
        let victims = [(f.partner, 1.0f32), (f.pair2, -1.0f32)];
        let held = |w: &World, v: usize| w.alive(v) && w.f[v].state == st::VICTIM && w.f[v].partner == i;
        if f.phase == 1 {
            if !held(self, f.partner) && !held(self, f.pair2) { self.f[i].phase = 2; self.f[i].t = self.f[i].t.max(m.startup + m.active); }
            else {
                let since = f.t - m.startup;
                let u = clamp(since / m.active.max(0.05), 0.0, 1.0);
                let k = self.sample_path(mv, u);
                let s = f.pair_k;
                let mut ap = frame(f.pair_o, f.pair_yaw, k.ax * s, k.ay * s, k.az * s) + UP * self.half(i);
                let mut ay = wrap(f.pair_yaw + k.ayaw.to_radians());
                let w = if since < 0.0 { smooth(1.0 + since / f.pull.max(0.01)) } else { 1.0 };
                if w < 1.0 { ap = f.from.lerp(ap, w); ay = wrap(f.yaw0 + wrap(ay - f.yaw0) * w); }
                self.f[i].p = ap; self.f[i].yaw = ay; self.f[i].pair_u = if since < 0.0 { since } else { u }; self.f[i].v = ZERO;
                for (v, side) in victims {
                    if !held(self, v) { continue; }
                    let (mut p, mut y) = self.pair_points(i, v, &k, side);
                    if w < 1.0 { p = self.f[v].from.lerp(p, w); y = wrap(self.f[v].yaw0 + wrap(y - self.f[v].yaw0) * w); }
                    let x = &mut self.f[v]; x.p = p; x.yaw = y; x.pair_u = if since < 0.0 { since } else { u };
                }
                if since >= 0.0 {
                    let n = m.pair_len as usize;
                    while self.f[i].pair_key < n {
                        let key = self.key(mv, self.f[i].pair_key);
                        if key.u > u { break; }
                        self.f[i].pair_key += 1;
                        if key.hit > 0.0 && key.u < 0.999 && self.f[i].fired + 1 < f.pair_hits {
                            self.f[i].fired += 1;
                            for (v, _) in victims {
                                if !held(self, v) { continue; }
                                let share = m.damage * self.power(i) / f.pair_hits as f32;
                                let dmg = share.min((self.f[v].hp - 1.0).max(0.0));
                                if self.f[v].ctrl == ctrl::REMOTE { if dmg > 0.0 { let at = self.f[v].p; self.emit(ev::REMOTE_HIT, i, v, at, f.dir, dmg, 0.0, mv); } }
                                else { self.chip(i, v, dmg); }
                                self.f[v].flash = 0.06;
                                let at = self.f[v].p + UP * 0.2;
                                self.emit(ev::HIT, i, v, at, f.dir, dmg.max(4.0), 0.0, mv);
                            }
                        }
                    }
                    if u >= 1.0 { self.release_pair(i); }
                }
            }
        } else {
            // Settle back to the floor after release.
            if !f.flying {
                let g = self.terrain.ground(f.p.x, f.p.z) + self.half(i);
                self.f[i].p.y += (g - f.p.y) * damp(18.0, self.dt());
                if (self.f[i].p.y - g).abs() < 0.02 { self.f[i].p.y = g; }
            }
            self.f[i].pair_u = 1.0 + (f.t - m.startup - m.active).max(0.0);
        }
        if self.f[i].t >= f.dur {
            let x = &mut self.f[i];
            x.enter(st::FREE, 0.0); x.partner = NONE; x.crit = false; x.unpair();
            if !x.flying { x.grounded = false; }
        }
    }

    fn release_pair(&mut self, i: usize) {
        let f = self.f[i]; let mv = f.pair_mv; let m = self.mvd(mv);
        self.f[i].phase = 2; self.f[i].hit_at = self.time;
        let fin = kind_of(&m) == kind::FINISHER;
        let n = m.pair_len as usize;
        let (a, b) = (self.key(mv, n.saturating_sub(2)), self.key(mv, n - 1));
        let credit = f.credit;
        for (v, side) in [(f.partner, 1.0f32), (f.pair2, -1.0f32)] {
            if !(self.alive(v) && self.f[v].state == st::VICTIM && self.f[v].partner == i) { continue; }
            let td = self.def(v);
            let tough = td.boss > 0.0 || self.f[v].hero() || self.rules.pvp > 0.0;
            let mut dmg = m.damage * self.power(i) / f.pair_hits as f32;
            if fin && tough { dmg *= 2.0; }
            if !tough && (fin || has_flag(&m, flag::EXECUTE) || (f.combo >= 2 && self.f[v].ai() && self.is_last_foe(v))) {
                dmg = dmg.max(self.f[v].hp / td.defense.max(0.05) + 1.0);
            }
            if f.crit && !fin { dmg *= self.rules.crit_mult; }
            let (pa, _) = self.pair_points(i, v, &a, side);
            let (pb, _) = self.pair_points(i, v, &b, side);
            let out = (pb - f.p).flat().norm_or(f.dir);
            let mut dir = (pb - pa).flat().norm_or(out);
            if m.toss_angle != 0.0 { dir = from_yaw(f.pair_yaw + (m.toss_angle * side).to_radians()); }
            let yaw = self.f[v].yaw;
            {
                let x = &mut self.f[v];
                x.state = st::HITSTUN; x.partner = NONE; x.paired = 0; x.invuln = 0.0; x.mercy = 0.0; x.countered = false;
                x.ground_born = !f.flying;
                if !f.flying { x.grounded = true; }
            }
            self.f[i].fired = 0;
            if self.f[v].ctrl == ctrl::REMOTE {
                self.f[v].puppet = false; self.f[v].countered = true;
                self.apply_hit(i, v, mv, dmg, dir, 1.0, true);
                if fin { self.f[i].credit = credit; }
                let x = &mut self.f[v];
                x.net_hold = x.net_hold.max(0.6);
                if m.release as u8 == release::DOWN && !f.flying {
                    let g = self.terrain.ground(self.f[v].p.x, self.f[v].p.z) + self.half(v);
                    let x = &mut self.f[v]; x.p.y = g; x.v = ZERO; x.yaw = yaw; x.tossing = false; x.puppet = false; x.grounded = true;
                    x.state = st::DOWN; x.t = 0.0; x.dur = 1.0; x.net_hold = 1.0;
                    let p = x.p; self.emit(ev::THUD, v, i, p, UP, 1.5, 0.0, mv);
                }
                continue;
            }
            self.apply_hit(i, v, mv, dmg, dir, 1.0, true);
            if fin { self.f[i].credit = credit; self.f[v].juggle = 1; self.f[v].pressure = 0.0; }
            if m.release as u8 == release::DOWN && !f.flying && self.valid(v) {
                let g = self.terrain.ground(self.f[v].p.x, self.f[v].p.z) + self.half(v);
                let down = self.down_for(v);
                let x = &mut self.f[v];
                x.p.y = g; x.v = ZERO; x.grounded = true; x.flying = false; x.tossing = false; x.yaw = yaw; x.react = m.react;
                if x.state != st::DEAD { x.enter(st::DOWN, down); }
                let p = x.p;
                self.emit(ev::THUD, v, i, p, UP, 1.5, 0.0, mv);
                if m.crater > 0.0 { self.crater(p, m.crater, m.crater * 0.15, i); }
            }
        }
        self.f[i].partner = NONE; self.f[i].pair2 = NONE; self.f[i].crit = false;
    }

    pub fn down_for(&self, i: usize) -> f32 {
        let r = &self.rules;
        if self.f[i].hero() || self.def(i).breakout > 0.0 { return r.down_time * 0.4; }
        // When much of the crowd is floored the next to fall rise sooner, so the ring stays manned.
        let (mut down, mut all) = (0.0f32, 0.0f32);
        for x in self.f.iter() {
            if !x.alive() || x.team != self.f[i].team || x.ctrl != ctrl::CROWD { continue; }
            all += 1.0;
            if matches!(x.state, st::DOWN | st::LAUNCH) { down += 1.0; }
        }
        if self.f[i].ctrl == ctrl::CROWD && all >= 3.0 { r.down_time * lerp(1.0, 0.4, smooth((down / all - 0.2) / 0.3)) } else { r.down_time }
    }

    // ---------- counters ----------
    /// Meet one or two attackers and take hold of them.
    pub fn paired_counter(&mut self, i: usize, mv: usize, a: usize, b: usize) {
        let r = self.rules;
        let me = self.f[i].p; let pa = self.f[a].p;
        let s = self.pair_scale(i, a);
        let k0 = self.key(mv, 0);
        let reach = ((k0.x - k0.ax).powi(2) + (k0.z - k0.az).powi(2)).sqrt() * s;
        self.f[i].act = self.f[i].act.wrapping_add(1); self.f[i].mirror = false;
        if b != NONE {
            // Stand between them with one on each side.
            let pb = self.f[b].p;
            let mid = pa.lerp(pb, 0.5);
            let mut axis = (pa - pb).flat().norm_or(v3(1.0, 0.0, 0.0));
            let mut yaw = yaw_of(axis) - PI * 0.5; // +x of the frame points at `a`
            let cam = v3(self.f[i].inp.cx, 0.0, self.f[i].inp.cz);
            if self.f[i].ctrl == ctrl::PLAYER && cam.len2() > 0.1 {
                // Lay the pair across the view, facing the lens, so both are seen.
                let across = yaw_of(cam) + PI * 0.5;
                let mut off = wrap(yaw_of(axis) - across);
                if off.abs() > PI * 0.5 { off = wrap(off + PI); }
                axis = from_yaw(across + off * 0.4);
                yaw = wrap(yaw_of(axis) - PI * 0.5);
                if from_yaw(yaw).dot(cam) > 0.0 { axis = -axis; yaw = wrap(yaw + PI); }
            } else if wrap(yaw - self.f[i].yaw).abs() > PI * 0.5 { axis = -axis; yaw = wrap(yaw + PI); }
            let (left, right) = if (pa - pb).dot(axis) >= 0.0 { (a, b) } else { (b, a) };
            let mut o = me.lerp(mid, 0.5);
            if !self.f[i].flying { o.y = me.y; }
            let pull = clamp(r.pair_pull + (pa.dist(pb) - reach * 2.0).max(0.0) / 14.0, r.pair_pull, r.pair_pull + 0.2);
            self.f[i].lead = pull; self.f[i].turn = wrap(yaw - self.f[i].yaw); self.f[i].travel = 0.0;
            self.begin_pair(i, mv, left, right, o, yaw, pull);
            return;
        }
        let d = (pa - me).flat(); let dist = d.len(); let dn = d.norm_or(self.f[i].fwd());
        let gap = (dist - reach).max(0.0);
        // The attacker keeps coming; the hero steps in only for what is left.
        let step = (gap - r.pair_reach).max(0.0) + gap.min(r.pair_reach) * 0.25;
        let mut o = me + dn * step;
        if self.f[i].flying { o.y = lerp(me.y, pa.y, 0.5); }
        let pull = clamp(r.pair_pull * 0.6 + gap / 12.0, r.pair_pull * 0.5, r.pair_pull + 0.25);
        self.f[i].lead = pull; self.f[i].turn = wrap(yaw_of(dn) - self.f[i].yaw); self.f[i].travel = step;
        if self.will_finish(i, a, mv) {
            self.emit(ev::LAST_STAND, i, a, pa, dn, pull + self.moves[mv].active, 0.0, mv);
        }
        self.begin_pair(i, mv, a, NONE, o, yaw_of(dn), pull);
    }

    // ---------- knockdowns ----------
    /// Metres a blow from `mv` throws `t`, or 0 to use ballistic physics.
    pub fn toss_for(&self, a: usize, t: usize, m: &Move, force: f32) -> f32 {
        let r = &self.rules;
        if force <= 0.0 || r.toss_scale <= 0.0 { return 0.0; }
        if m.toss > 0.0 {
            if !self.brawler(t) && r.duel_launch > 0.0 && self.def(t).boss >= 2.0 { return 0.0; }
            return m.toss * r.toss_scale * force.min(1.3);
        }
        let launches = has_flag(m, flag::LAUNCH) || has_flag(m, flag::LIFT) || has_flag(m, flag::SLAM);
        if launches && r.toss_cap > 0.0 && self.valid(a) && self.f[a].hero() && self.brawler(t) && matches!(kind_of(m), kind::MELEE | kind::COUNTER | kind::FINISHER) {
            return clamp(m.knock.max(m.lift) * 0.12, 1.5, r.toss_cap) * r.toss_scale;
        }
        0.0
    }

    /// A member of the crowd standing in a ground fight. Whatever throws them,
    /// they come back down to the floor.
    pub fn rooted(&self, t: usize) -> bool {
        let o = &self.f[t]; let r = &self.rules;
        r.toss_cap > 0.0 && r.toss_scale > 0.0 && o.ctrl == ctrl::CROWD && self.brawler(t) && !o.flying && (o.grounded || o.ground_born)
            && (self.stage().flags as u32) & sflag::AIRBORNE == 0
    }

    pub fn toss(&mut self, t: usize, dir: V3, dist: f32, dur: f32, by: usize) {
        let r = self.rules;
        let d = dir.flat().norm_or(-self.f[t].fwd());
        let o = self.f[t];
        let air = (o.flying || (!o.ground_born && !o.grounded && self.altitude(t) > 2.0)) && self.def(t).can_fly > 0.0;
        let dist = dist * if air { r.air_toss.max(0.1) } else { 1.0 } / self.def(t).mass.max(0.5).sqrt().max(0.8).min(1.6);
        let dur = if dur > 0.0 { dur } else { r.toss_time.max(0.15) * (0.75 + dist * 0.08) };
        let mut to = o.p + d * dist;
        let half = self.half(t);
        if air { to.y = o.p.y + dir.y.clamp(-0.4, 0.25) * dist * 0.4; } else { to.y = self.terrain.ground(to.x, to.z) + half; }
        let dead = o.state == st::DEAD;
        let x = &mut self.f[t];
        if !dead { x.enter(st::LAUNCH, dur); }
        x.tossing = true; x.toss_from = o.p; x.toss_to = to; x.toss_dur = dur; x.toss_t = 0.0; x.toss_air = air;
        x.toss_h = r.toss_height * (0.6 + dist * 0.15) * if air { 0.5 } else { 1.0 };
        x.launch_t = 0.0; x.grounded = false; x.flying = false; x.last_by = by; x.boost = 0.0; x.smash = false; x.ground_born = !air;
        x.v = (to - o.p) * (1.0 / dur); x.yaw = yaw_of(-d); x.dir = d;
    }

    pub fn run_toss(&mut self, i: usize, dt: f32) {
        let f = self.f[i]; let r = self.rules;
        let tt = f.toss_t + dt;
        // The body gives way a moment after contact, so the blow is seen landing.
        let lag = (0.035 / f.toss_dur.max(0.05)).min(0.1);
        let k = clamp((tt / f.toss_dur.max(0.05) - lag) / (1.0 - lag), 0.0, 1.0);
        let e = if f.toss_air { 1.0 - (1.0 - k) * (1.0 - k) } else { k * (1.3 - 0.3 * k) };
        let mut np = f.toss_from.lerp(f.toss_to, e);
        np.y = lerp(f.toss_from.y, f.toss_to.y, k) + 4.0 * f.toss_h * k * (1.0 - k);
        self.f[i].toss_t = tt; self.f[i].launch_t = tt;
        self.f[i].v = (np - f.p) * (1.0 / dt);
        self.f[i].p = np;
        self.collide_props(i, f.p);
        self.confine(i);
        // A body thrown through the crowd bowls others over.
        if r.bowl_over > 0.0 && !f.puppet && k > 0.15 && k < 0.9 && self.valid(f.last_by) && self.f[f.last_by].hero() && f.toss_from.dist(f.toss_to) > 2.4 {
            for j in 0..MAX_FIGHTERS {
                if j == i || !self.f[j].alive() || self.f[j].team != f.team || self.f[j].state != st::FREE || self.f[j].ctrl != ctrl::CROWD || self.def(j).boss > 0.0 || self.f[j].duck > 0.0 || self.claimed(j) { continue; }
                if self.f[j].p.dist(self.f[i].p) < self.radius(i) + self.radius(j) + 0.1 {
                    let side = (self.f[j].p - f.p).flat().norm_or(f.dir);
                    let d = (f.dir + side * 0.6).norm_or(f.dir);
                    self.f[j].react = 3.0; self.f[j].last_mv = NONE;
                    self.toss(j, d, r.bowl_over, 0.0, f.last_by);
                    let p = self.f[j].p;
                    self.emit(ev::THUD, j, f.last_by, p, d, 0.8, 1.0, NONE);
                }
            }
        }
        if k < 1.0 { return; }
        let by = f.last_by;
        let sp = f.toss_from.dist(f.toss_to) / f.toss_dur.max(0.05);
        let down = self.down_for(i);
        let p = self.f[i].p;
        let g = self.terrain.ground(p.x, p.z) + self.half(i);
        let x = &mut self.f[i];
        x.tossing = false;
        if f.state == st::DEAD {
            x.v = f.dir * (sp * r.toss_slide);
            if !f.toss_air { x.p.y = g; x.grounded = true; self.emit(ev::THUD, i, by, p, UP, 1.0, 0.0, NONE); }
            return;
        }
        if f.toss_air && x.ctrl == ctrl::REMOTE { x.puppet = false; x.state = st::FREE; x.t = 0.0; x.flying = true; x.v = ZERO; return; }
        if f.toss_air {
            x.enter(st::FREE, 0.0); x.flying = true; x.grounded = false; x.v = f.dir * 1.5;
            x.ai_cd = x.ai_cd.max(0.8);
            if x.hero() { x.mercy = r.mercy_time; x.invuln = x.invuln.max(0.25); }
            if self.defs[x.def].breakout > 0.0 && x.ai() { x.ai_cd = 0.1; x.retaliate = true; x.invuln = 0.5; x.pressure = 0.0; }
            return;
        }
        x.p.y = g; x.grounded = true; x.flying = false; x.ground_born = false;
        x.v = f.dir * (sp * r.toss_slide);
        if x.ctrl == ctrl::REMOTE { x.puppet = false; x.v = ZERO; x.state = st::DOWN; x.t = 0.0; x.dur = down; x.net_hold = x.net_hold.max(0.5); self.emit(ev::THUD, i, by, p, UP, 1.0, 0.0, NONE); return; }
        x.enter(st::DOWN, down);
        if x.hero() { x.invuln = down + 0.3; }
        self.emit(ev::THUD, i, by, p, UP, 1.0, 0.0, NONE);
    }

    // ---------- vaults ----------
    pub fn vault_target(&self, i: usize, d: V3) -> usize {
        let r = &self.rules; let f = &self.f[i];
        if r.vault_time <= 0.0 { return NONE; }
        let mut best = NONE; let mut bs = f32::MAX;
        for j in 0..MAX_FIGHTERS {
            if !self.targetable(i, j) || matches!(self.f[j].state, st::DOWN | st::LAUNCH | st::GETUP) { continue; }
            let mut to = self.f[j].p - f.p; if !f.flying { to.y = 0.0; }
            let l = to.len();
            if l > r.vault_range || l < 0.3 { continue; }
            let c = to.dot(d) / l;
            if c < 0.75 { continue; }
            let s = l + (1.0 - c) * 8.0;
            if s < bs { bs = s; best = j; }
        }
        best
    }

    pub fn begin_vault(&mut self, i: usize, t: usize) {
        let r = self.rules;
        let over = self.f[t].p;
        let d = (over - self.f[i].p).flat().norm_or(self.f[i].fwd());
        let mut to = over + d * (r.vault_beyond + (self.radius(t) - 0.4).max(0.0));
        if !self.f[i].flying { to.y = self.terrain.ground(to.x, to.z) + self.half(i); }
        let apex = self.def(t).height * 0.5 + r.vault_height;
        // From further off the run-up takes a little longer.
        let a = (over - self.f[i].p).flat().len(); let b = (to - over).flat().len();
        let mid = clamp(0.5 + (a / (a + b).max(0.01) - 0.5) * 0.5, 0.42, 0.6);
        let f = &mut self.f[i];
        f.enter(st::EVADE, r.vault_time); f.phase = 2; f.from = f.p; f.goal = to; f.dir = d; f.target = t; f.v = ZERO;
        f.toss_to = over; f.hop = apex; f.yaw0 = f.yaw; f.travel = f.from.dist(to); f.ground_born = !f.flying; f.turn = mid;
        f.invuln = f.invuln.max(r.vault_time); f.act = f.act.wrapping_add(1);
        if self.f[t].ctrl != ctrl::REMOTE {
            self.f[t].duck = r.vault_time;
            if self.f[t].ai() && self.f[t].state == st::FREE { self.f[t].ai_cd = self.f[t].ai_cd.max(r.vault_time + 0.4); self.f[t].v = ZERO; self.f[t].stepping = false; }
        }
    }

    pub fn run_vault(&mut self, i: usize, dt: f32) {
        let f = self.f[i];
        let k = clamp(f.t / f.dur.max(0.05), 0.0, 1.0);
        // Two legs of the arc meet over the foe's head at `mid`.
        let over = f.toss_to;
        let mid = clamp(f.turn, 0.3, 0.7);
        let q = if k < mid { k / mid * 0.5 } else { 0.5 + (k - mid) / (1.0 - mid) * 0.5 };
        let e = q * 0.75 + smooth(q) * 0.25;
        let mut np = if q < 0.5 { f.from.lerp(over, q * 2.0) } else { over.lerp(f.goal, q * 2.0 - 1.0) };
        np.y = lerp(f.from.y, f.goal.y, e) + (q * PI).sin().max(0.0).powf(0.85) * f.hop;
        self.f[i].v = (np - f.p) * (1.0 / dt);
        self.f[i].p = np;
        self.f[i].yaw = wrap(f.yaw0 + wrap(yaw_of(f.dir) - f.yaw0) * ease_out(k / 0.25));
        if k >= 1.0 {
            let x = &mut self.f[i]; x.p = f.goal; x.v = ZERO; x.enter(st::FREE, 0.0); x.ground_born = false; x.turn = 0.0;
            if !x.flying { x.grounded = true; }
            if !x.flying { self.emit(ev::LAND, i, NONE, f.goal, UP, 6.0, 0.0, NONE); }
        }
    }

    // ---------- beatdowns ----------
    pub fn can_beat(&self, i: usize, t: usize) -> bool {
        self.rules.beatdown_hits > 0.0 && self.has(i, slot::BEATDOWN) && self.alive(t) && self.f[t].dazed && self.f[t].state == st::STUN
    }

    pub fn beatdown(&mut self, i: usize, t: usize) -> bool {
        let r = self.rules;
        if self.f[i].beat_on != t { self.f[i].beat = 0; self.f[i].beat_on = t; }
        let n = self.f[i].beat;
        let last = n as f32 >= r.beatdown_hits || (n >= 3 && self.f[t].hp <= 1.5 && self.def(t).boss <= 0.0);
        let mv = if last { self.choose_or(i, slot::ENDER, slot::HEAVY, t) } else { self.pick(i, slot::BEATDOWN, n) };
        if mv == NONE { return false; }
        let (p, q) = (self.f[i].p, self.f[t].p);
        if n == 0 { self.emit(ev::BEATDOWN, i, t, q, (q - p).norm_or(UP), r.beatdown_hits, 0.0, mv); }
        self.f[i].crit = false; self.f[i].presses = 0; self.f[i].last_target = t;
        // Keep the victim reeling for as long as the blows keep coming.
        let o = &mut self.f[t];
        o.dur = o.dur.max(o.t + r.beatdown_grace + 0.4);
        self.f[i].gap_t = self.f[i].gap_t.max(r.beatdown_hold);
        if last {
            self.emit(ev::BEATDOWN, i, t, q, (q - p).norm_or(UP), n as f32, 1.0, mv);
            self.remember(i, mv);
            self.start_move(i, mv, t);
            self.f[i].beat = 0; self.f[i].beat_on = NONE;
            self.f[i].invuln = self.f[i].invuln.max(0.5);
        } else {
            self.f[i].beat = n + 1; self.f[i].beat_t = r.beatdown_grace;
            self.start_move(i, mv, t);
        }
        true
    }
}

fn forced_pair(m: &Move) -> bool { kind_of(m) == kind::COUNTER || kind_of(m) == kind::FINISHER }
