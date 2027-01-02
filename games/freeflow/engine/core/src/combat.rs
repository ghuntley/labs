//! Free-flow combat: target selection, gap closing, strikes, counters,
//! evasion, combos and damage.
use crate::defs::*;
use crate::math::*;
use crate::tables::*;
use crate::world::*;

pub fn has_flag(m: &Move, f: u32) -> bool { (m.flags as u32) & f != 0 }
pub fn kind_of(m: &Move) -> u8 { m.kind as u8 }

impl World {
    // ---------- targeting ----------
    pub fn reach(&self, i: usize) -> f32 {
        let r = &self.rules; let f = &self.f[i]; let d = &self.defs[f.def];
        let mut reach = if f.combo > 0 && f.combo as f32 >= r.flow_at { r.reach_flow } else { r.reach_open };
        if f.flying { reach *= r.reach_air_mult; }
        if d.lunge_mult > 0.0 { reach *= d.lunge_mult; }
        reach
    }

    pub fn targetable(&self, i: usize, j: usize) -> bool {
        j != i && self.alive(j) && self.foes(i, j) && !matches!(self.f[j].state, st::VICTIM | st::HELD | st::SPAWN | st::TRANSFORM | st::FLEE)
    }

    /// Choose whom a strike in direction `dir` should reach.
    /// In the air the stick only gives a heading, so height differences are discounted.
    pub fn select(&self, i: usize, dir: V3, range: f32) -> usize {
        let f = &self.f[i]; let r = &self.rules;
        let aim = f.inp.aim as i32;
        let flat = dir.flat();
        let aimed = flat.len() > r.stick_dead;
        if aim >= 0 && self.targetable(i, aim as usize) && self.f[aim as usize].p.dist(f.p) <= range * 1.5 && !aimed { return aim as usize; }
        let heading = if aimed { flat.norm() } else { v3(f.inp.cx, 0.0, f.inp.cz).norm_or(f.fwd()) };
        let cos_cone = (r.cone_deg.to_radians()).cos();
        let mut best = NONE; let mut bs = f32::MAX;
        for j in 0..MAX_FIGHTERS {
            if !self.targetable(i, j) { continue; }
            let o = &self.f[j];
            let d = o.p - f.p;
            let weighted = v3(d.x, d.y * r.vert_weight, d.z).len();
            if weighted > range { continue; }
            let hd = d.flat();
            let c = if hd.len() < 0.6 { 1.0 } else { hd.norm().dot(heading) };
            let mut s;
            if aimed {
                if c < cos_cone && weighted > r.close_dist * 0.6 { continue; }
                s = (1.0 - c) * 6.0 + weighted / range * 2.2;
                if dir.y.abs() > 0.3 && d.y * dir.y < 0.0 { s += 1.0; }
            } else {
                s = weighted / range * 3.0 + (1.0 - c) * 0.8;
                // Work the crowd: a fresh foe beats the one just struck.
                if j == f.last_target { s += if self.brawler(j) { r.repeat_penalty } else { -0.6 }; }
            }
            if j == f.last_target && aimed && (f.same_target >= 3 || self.brawler(j)) { s += r.repeat_penalty; }
            if o.dazed && self.has(i, slot::BEATDOWN) && weighted < 4.0 { s -= if f.beat_on == j { 6.0 } else { 1.5 }; }
            if o.state == st::DOWN || o.state == st::GETUP { s += 4.0; }
            if o.state == st::LAUNCH { if o.tossing { s += 6.0; } else if o.launch_t < 0.15 { s += 1.5; } }
            if !f.flying && o.flying && self.brawler(j) && d.y > 2.0 { s += 2.0; }
            if o.invuln > 0.2 { s += 1.0; }
            if aim >= 0 && j == aim as usize { s -= 1.5; }
            if s < bs { bs = s; best = j; }
        }
        best
    }

    // ---------- combo ----------
    pub fn add_combo(&mut self, i: usize, n: u32, mv: usize) {
        let r = self.rules;
        let before = self.f[i].combo;
        let ready_before = self.finisher_ready(i);
        let f = &mut self.f[i];
        f.combo += n; f.combo_t = r.combo_timeout;
        let multi = mv != NONE && self.moves[mv].ticks > 1.0;
        let f = &mut self.f[i];
        if !multi || f.combo % 3 == 0 { f.credit += 1; }
        if f.combo > f.best { f.best = f.combo; }
        if mv != NONE { f.variety |= 1 << (mv % 32); }
        let after = f.combo;
        if (before as f32) < r.flow_at && after as f32 >= r.flow_at { self.ev(ev::FLOW, i, after as f32); }
        if !ready_before && self.finisher_ready(i) { self.ev(ev::READY, i, 0.0); }
    }
    pub fn break_combo(&mut self, i: usize, why: f32) {
        let c = self.f[i].combo;
        if c == 0 { return; }
        let bonus = self.f[i].variety.count_ones() as f32 * self.rules.variation_bonus * (c as f32).min(100.0) * 0.1;
        let f = &mut self.f[i];
        f.score += bonus; f.combo = 0; f.credit = 0; f.variety = 0; f.chain = 0; f.combo_t = 0.0; f.same_target = 0;
        let p = self.f[i].p;
        self.emit(ev::COMBO_BREAK, i, NONE, p, ZERO, c as f32, why, NONE);
    }
    pub fn finisher_ready(&self, i: usize) -> bool {
        let f = &self.f[i];
        (self.has(i, slot::FINISHER) && f.credit as f32 >= self.rules.finisher_at && f.combo > 0)
            || (self.has(i, slot::ULTIMATE) && f.meter >= 100.0 && !self.can_transform(i))
    }
    pub fn can_transform(&self, i: usize) -> bool {
        let f = &self.f[i]; let d = &self.defs[f.def];
        if f.form || d.transform_to < 0.0 { return false; }
        if self.dir.running && self.dir.stage < self.n_stages && (self.stages[self.dir.stage].flags as u32) & sflag::NO_TRANSFORM != 0 { return false; }
        f.meter >= d.transform_cost.max(1.0)
    }

    // ---------- player control ----------
    fn take(&mut self, i: usize) -> u32 { let q = self.f[i].queued; self.f[i].queued = 0; self.f[i].queued_t = 0.0; q }
    fn refuse(&mut self, i: usize, why: f32) { self.ev(ev::REFUSE, i, why); }

    /// The most urgent incoming attack on `i`.
    pub fn incoming(&self, i: usize, counterable: bool) -> usize {
        let mut best = NONE; let mut bt = f32::MAX;
        for j in 0..MAX_FIGHTERS {
            let o = &self.f[j];
            if !o.alive() || o.target != i || o.tele_kind == 0 || o.countered { continue; }
            if counterable && o.tele_kind != 1 { continue; }
            if o.tele < bt { bt = o.tele; best = j; }
        }
        best
    }

    pub fn control(&mut self, i: usize, dt: f32) {
        let r = self.rules; let d = self.def(i);
        let s = self.f[i].state;
        let threat = self.incoming(i, false);
        self.f[i].threat = if threat == NONE { 0.0 } else { self.f[threat].tele_kind as f32 };

        // Track the energy button: tap fires, hold charges a beam.
        let ki_held = self.f[i].held(btn::KI);
        if self.f[i].pressed(btn::KI) { self.f[i].ki_down = true; self.f[i].ki_hold = 0.0; }
        if self.f[i].ki_down && ki_held { self.f[i].ki_hold += dt; }

        if self.clash.on && (self.clash.a == i || self.clash.b == i) {
            let sign = if self.clash.a == i { 1.0 } else { -1.0 };
            let f = self.f[i];
            if f.pressed(btn::STRIKE) || f.pressed(btn::KI) || f.pressed(btn::SPECIAL) { self.clash.pos += sign * r.beam_clash_push; }
            if f.held(btn::STRIKE) || f.held(btn::KI) || f.held(btn::SPECIAL) { self.clash.pos += sign * r.beam_clash_hold * dt; }
            self.take(i); self.f[i].ki_down = false;
            return;
        }
        if matches!(s, st::HELD | st::TRANSFORM | st::FINISHER | st::VICTIM | st::SPAWN) {
            self.f[i].ki_down = false;
            return;
        }

        if r.auto_counter > 0.0 && threat != NONE && self.f[threat].tele < 0.25 && self.f[i].queued == 0 {
            self.f[i].queued = if self.f[threat].tele_kind == 1 { btn::COUNTER } else { btn::EVADE };
            self.f[i].queued_t = 0.1; self.f[i].queued_dir = ZERO;
        }

        let q = self.f[i].queued;
        let qd = self.f[i].queued_dir;
        let m = self.mvd(self.f[i].mv);

        // Defence cancels almost anything.
        let grappling = s == st::STRIKE && self.f[i].paired > 0 && self.f[i].phase == 1;
        // Credit is already spent on a takedown, so its approach is committed.
        let committed = s == st::LUNGE && self.f[i].phase == 3 && kind_of(&m) == kind::FINISHER;
        let can_defend = match s {
            st::STRIKE if grappling => false,
            st::LUNGE if committed => false,
            st::EVADE if self.f[i].phase == 2 => self.f[i].t > self.f[i].dur * 0.75,
            st::FREE | st::LUNGE | st::STRIKE | st::CAST | st::CHARGE | st::GUARD | st::WHIFF | st::GETUP => true,
            st::HITSTUN => self.f[i].t > 0.12 || q & btn::EVADE != 0,
            st::EVADE => self.f[i].t > r.evade_time * 0.6,
            st::BEAM_CHARGE => true,
            st::LAUNCH => self.f[i].launch_t > 0.45,
            st::STUN => q & btn::EVADE != 0 && self.f[i].t > 0.3,
            st::DOWN => self.f[i].t > 0.25,
            _ => false,
        };
        // A counter pressed while busy grappling or evading waits for a target
        // and is dropped quietly if none is left.
        if q & btn::COUNTER != 0 && !can_defend && (grappling || committed || s == st::EVADE) { self.f[i].held_counter = true; }
        if q & btn::COUNTER != 0 && can_defend && s != st::LAUNCH && s != st::DOWN {
            self.take(i);
            let waited = self.f[i].held_counter; self.f[i].held_counter = false;
            if waited && self.incoming(i, true) == NONE { return; }
            self.try_counter(i);
            return;
        }
        if q & btn::EVADE != 0 && can_defend {
            self.take(i);
            if self.f[i].evade_cd <= 0.0 || self.f[i].helpless() { self.start_evade(i, qd); return; }
            self.refuse(i, 1.0);
        }

        let open = match s {
            st::FREE | st::CHARGE | st::GUARD => true,
            st::STRIKE => self.f[i].phase >= 1 && !grappling && self.f[i].t >= self.chain_at(i),
            st::CAST => self.f[i].t >= m.startup + m.cancel,
            st::EVADE => self.f[i].t >= self.f[i].dur * if self.f[i].phase == 2 { 0.9 } else { 0.6 },
            st::WHIFF => self.f[i].t >= self.f[i].dur,
            st::GETUP => self.f[i].t > 0.15,
            _ => false,
        };
        // Keep a queued follow-up alive for the length of the current move.
        if !open && matches!(s, st::LUNGE | st::STRIKE | st::CAST | st::EVADE) && self.f[i].queued != 0 {
            self.f[i].queued_t = self.f[i].queued_t.max(dt * 2.0);
        }
        // Transforming answers a tap, even mid-recovery or while reeling.
        if (q & btn::CHARGE != 0 || self.f[i].held(btn::CHARGE)) && self.can_transform(i)
            && (open || matches!(s, st::STRIKE | st::CAST | st::EVADE | st::HITSTUN | st::WHIFF | st::GETUP)) {
            self.take(i); self.start_transform(i); return;
        }
        if q == btn::CHARGE { self.take(i); }
        if open {
            let q = self.f[i].queued;
            if q & btn::SPECIAL != 0 { self.take(i); if self.try_special(i, qd) { return; } }
            else if q & btn::HEAVY != 0 { self.take(i); self.start_attack(i, qd, true); return; }
            else if q & btn::STRIKE != 0 { self.take(i); self.start_attack(i, qd, false); return; }
            if self.f[i].ki_down {
                if ki_held && self.f[i].ki_hold >= r.beam_hold && self.has(i, slot::BEAM) {
                    self.f[i].ki_down = false; self.take(i);
                    let mv = self.pick(i, slot::BEAM, 0);
                    if self.f[i].ki >= self.moves[mv].cost { let t = self.aim_target(i, qd, self.moves[mv].range); self.start_move(i, mv, t); return; }
                    self.refuse(i, 2.0);
                } else if !ki_held || !self.has(i, slot::BEAM) {
                    self.f[i].ki_down = false; self.take(i);
                    let mv = self.pick(i, slot::BLAST, self.f[i].serial);
                    if mv == NONE { self.refuse(i, 3.0); }
                    else if self.f[i].ki >= self.moves[mv].cost { let t = self.aim_target(i, qd, self.moves[mv].range.max(60.0)); self.start_move(i, mv, t); return; }
                    else { self.refuse(i, 2.0); }
                }
            } else if q & btn::KI != 0 { self.take(i); }
        } else if self.f[i].ki_down && !ki_held && self.f[i].queued & btn::KI == 0 {
            self.f[i].ki_down = false;
        }

        let s = self.f[i].state;
        if self.f[i].held(btn::CHARGE) && matches!(s, st::FREE | st::CHARGE) {
            if s == st::FREE { self.f[i].enter(st::CHARGE, 0.0); self.f[i].mv = NONE; self.ev(ev::CHARGE, i, 1.0); }
        }

        // Movement cancels recovery.
        let stick = self.f[i].stick();
        if s == st::STRIKE && self.f[i].phase >= 1 && !grappling && self.f[i].t > self.chain_at(i) + 0.15 && stick.len() > 0.5 && self.f[i].queued == 0 && self.f[i].t > self.f[i].dur * 0.8 {
            self.f[i].enter(st::FREE, 0.0);
        }
        if self.f[i].state == st::FREE {
            let chasing = self.stage_kind() == stage::PURSUIT;
            let boosting = (chasing || self.f[i].held(btn::BOOST) || self.f[i].held(btn::EVADE)) && stick.len() > 0.3 && self.f[i].ki > 1.0;
            let f = &mut self.f[i];
            f.boost += ((if boosting { 1.0 } else { 0.0 }) - f.boost) * damp(if boosting { 6.0 } else { 4.0 }, dt);
            if boosting { f.ki = (f.ki - r.boost_cost * dt).max(0.0); }
            let base = if f.flying { d.fly_speed } else { d.speed };
            let sp = base * lerp(1.0, r.boost_mult, f.boost) * self.speed_mult(i);
            self.locomote(i, stick, sp, dt);
            // Face the nearest threat when close, otherwise the way we travel.
            let near = if self.valid(self.f[i].target) && self.alive(self.f[i].target) && self.f[i].p.dist(self.f[self.f[i].target].p) < 40.0 { self.f[i].target } else { self.nearest_foe(i) };
            let lock = self.f[i].inp.aim >= 0.0 && self.alive(self.f[i].inp.aim as usize);
            if lock { self.f[i].target = self.f[i].inp.aim as usize; }
            else if near != NONE { self.f[i].target = near; }
            let t = self.f[i].target;
            let moving = stick.flat().len() > 0.2;
            let settled = !moving && self.f[i].t < 0.6 && self.f[i].combo > 0 && !lock;
            if settled { }
            else if self.alive(t) && (lock && self.f[i].boost < 0.5 || (!moving) || (self.f[i].p.dist(self.f[t].p) < (if self.f[i].flying { 7.0 } else { 3.0 }) && self.f[i].boost < 0.3)) {
                let at = self.f[t].p; self.face(i, at, 12.0, dt);
            } else if moving {
                let at = self.f[i].p + stick; self.face(i, at, 14.0, dt);
            } else { self.f[i].pitch *= 1.0 - damp(5.0, dt); }
        } else {
            self.f[i].boost *= 1.0 - damp(5.0, dt);
        }
    }

    pub fn aim_target(&self, i: usize, dir: V3, range: f32) -> usize {
        let f = &self.f[i];
        if f.inp.aim >= 0.0 && self.targetable(i, f.inp.aim as usize) { return f.inp.aim as usize; }
        let t = self.select(i, dir, range);
        if t != NONE { return t; }
        if self.targetable(i, f.target) && self.f[f.target].p.dist(f.p) < range { return f.target; }
        let n = self.nearest_foe(i);
        if n != NONE && self.targetable(i, n) && self.f[n].p.dist(f.p) < range { n } else { NONE }
    }

    // ---------- starting moves ----------
    pub fn start_attack(&mut self, i: usize, dir: V3, heavy: bool) {
        let r = self.rules;
        if self.stage_kind() == stage::PURSUIT { self.f[i].boost = 1.0; return; }
        let range = self.reach(i) * if heavy { 1.15 } else { 1.0 };
        let mut t = self.select(i, dir, range);
        let f = self.f[i];
        // A beatdown under way keeps its victim.
        if !heavy && f.beat > 0 && self.can_beat(i, f.beat_on) && self.f[f.beat_on].p.dist(f.p) < 4.0 { t = f.beat_on; }
        // Let a body hurled at the scenery arrive before following it.
        if t != NONE && self.f[t].state == st::LAUNCH && self.f[t].smash && self.f[t].launch_t < 0.7 {
            self.f[i].queued = if heavy { btn::HEAVY } else { btn::STRIKE }; self.f[i].queued_t = 0.3; self.f[i].queued_dir = dir;
            self.f[i].presses = 1;
            return;
        }
        // Only bodies in mid-flight or getting up are left: wait for them.
        if t != NONE && self.unready(t) {
            self.f[i].queued = if heavy { btn::HEAVY } else { btn::STRIKE }; self.f[i].queued_t = 0.3; self.f[i].queued_dir = dir;
            self.f[i].presses = 1;
            if f.state == st::FREE { self.f[i].v = ZERO; }
            return;
        }
        if t != NONE && !heavy && self.can_beat(i, t) && self.beatdown(i, t) { return; }
        self.f[i].beat = 0; self.f[i].beat_on = NONE;

        // One clean press per hit, in rhythm, earns a critical strike.
        let in_flow = f.combo > 0 && f.combo as f32 >= r.flow_at;
        let since = r.combo_timeout - f.combo_t;
        let late = self.time - f.hit_at;
        let early = f.press_at < f.hit_at - r.crit_early && f.hit_at > 0.0 && late < 2.0;
        let crit = in_flow && !heavy && f.presses <= 1 && !early && since <= r.crit_window && r.crit_mult > 1.0;
        self.f[i].presses = 0; self.f[i].press_at = self.time;
        self.f[i].crit = crit;
        if t == NONE && f.combo > 0 && r.chase_range > 0.0 && r.pvp <= 0.0 {
            // Nothing that way. If the only foes about are still falling or far
            // off, follow the nearest one instead of throwing the combo away.
            let n = self.select(i, ZERO, range);
            if n != NONE && matches!(self.f[n].state, st::LAUNCH | st::DOWN | st::GETUP) && self.brawler(n) {
                if self.f[n].tossing {
                    self.f[i].queued = if heavy { btn::HEAVY } else { btn::STRIKE }; self.f[i].queued_t = 0.3; self.f[i].queued_dir = ZERO; self.f[i].presses = 1;
                    return;
                }
                t = n;
            }
        }
        if t == NONE {
            let mv = self.pick_or(i, if heavy { slot::SMASH } else { slot::LIGHT }, slot::LIGHT, f.chain);
            if mv == NONE { return; }
            // A far target in a duel: dash toward it instead of swinging at air.
            let mut far = self.aim_target(i, dir, 400.0);
            let mut chase = far != NONE && (f.inp.aim >= 0.0 || self.def(far).boss > 0.0 || self.count_foes(f.team) == 1);
            if chase && self.unready(far) {
                self.f[i].queued = if heavy { btn::HEAVY } else { btn::STRIKE }; self.f[i].queued_t = 0.3; self.f[i].queued_dir = dir; self.f[i].presses = 1;
                return;
            }
            // Opening on a distant crowd, or reaching for a straggler: run in rather than swing at nothing.
            if !chase && f.ctrl == ctrl::PLAYER || !chase && f.ctrl == ctrl::AUTO && r.chase_range > 0.0 {
                let lim = if r.chase_range > 0.0 { r.chase_range * if f.flying { r.reach_air_mult } else { 1.0 } } else if f.combo == 0 { range.max(r.reach_flow) * 1.6 } else { 0.0 };
                let mut c = if lim > 0.0 { self.select(i, dir, lim) } else { NONE };
                if c == NONE && lim > 0.0 && f.combo > 0 && r.chase_range > 0.0 { let n = self.select(i, ZERO, lim); if n != NONE && self.brawler(n) { c = n; } }
                if c != NONE { far = c; chase = true; }
            }
            if chase && (self.def(i).can_fly > 0.0 || !self.airborne(far)) {
                self.f[i].crit = false; self.drop_partner(i);
                let closer = self.closing_blow(i, far) && self.has(i, slot::HEAVY);
                let mv = if self.f[far].p.dist(f.p) < 60.0 && !heavy { let g = self.choose_or(i, if closer { slot::HEAVY } else { slot::GAP }, slot::LIGHT, far); if g == NONE { mv } else { g } } else { mv };
                if self.f[far].p.dist(f.p) <= range * 2.2 || (!self.airborne(far) && !f.flying && self.f[far].p.dist(f.p) < 30.0) {
                    // Close enough to cover in one long leap.
                    self.f[i].chain += 1; self.f[i].last_target = far;
                    self.remember(i, mv);
                    self.start_move(i, mv, far);
                    if self.f[i].state == st::LUNGE {
                        let gap = self.f[i].travel;
                        let sp = if self.brawler(far) && !self.f[i].flying { r.lunge_speed * 1.2 } else { (r.lunge_speed * 1.3).max(r.chase_speed * 0.5) };
                        self.f[i].dur = self.f[i].dur.max((gap / sp.max(1.0)).min(0.9)); self.f[i].lead = self.f[i].dur;
                    }
                    return;
                }
                self.begin_lunge(i, mv, far, true);
                return;
            }
            self.drop_partner(i);
            if dir.flat().len() > r.stick_dead { self.f[i].yaw = yaw_of(dir); }
            self.f[i].act = self.f[i].act.wrapping_add(1); self.f[i].lead = self.moves[mv].startup; self.f[i].travel = 0.0; self.f[i].turn = 0.0; self.f[i].mirror = false;
            self.f[i].pair_mv = NONE;
            self.begin_strike(i, mv, NONE);
            return;
        }
        let dist = self.f[t].p.dist(f.p);
        let n = f.chain;
        let brawl = self.brawler(t);
        let o = self.f[t];
        let mv = if o.state == st::DOWN && self.has(i, slot::FLOOR) && self.grabbable(t) { self.choose_move(i, slot::FLOOR, t) }
            else if heavy {
                if brawl && self.has(i, slot::STUN) && !o.dazed { self.choose_move(i, slot::STUN, t) }
                else if brawl && o.dazed && self.has(i, slot::ENDER) { self.choose_move(i, slot::ENDER, t) }
                else { self.choose_or(i, slot::SMASH, slot::HEAVY, t) }
            }
            else if brawl && r.flow_heavy > 0.0 {
                // Opening blows are light; in flow every clean strike is a power strike.
                let power = (in_flow && (crit || self.rng.chance(r.flow_heavy))) || self.closing_blow(i, t);
                let air = f.flying || self.airborne(t);
                if power && self.has(i, slot::HEAVY) { self.choose_move(i, slot::HEAVY, t) }
                else if dist > r.close_dist && self.has(i, slot::GAP) { self.choose_move(i, slot::GAP, t) }
                else if air && self.has(i, slot::AIR) { self.choose_move(i, slot::AIR, t) }
                else { self.choose_move(i, slot::LIGHT, t) }
            }
            else if dist > r.close_dist * 1.6 && self.has(i, slot::GAP) { self.choose_move(i, slot::GAP, t) }
            else if (n % 5 == 4 || (crit && n % 5 == 2 && self.def(t).breakout <= 0.0)) && self.has(i, slot::HEAVY) { self.choose_move(i, slot::HEAVY, t) }
            else if (f.flying || self.f[t].flying) && self.has(i, slot::AIR) { self.choose_move(i, slot::AIR, t) }
            else { self.choose_move(i, slot::LIGHT, t) };
        let mv = if mv == NONE { self.choose_move(i, slot::LIGHT, t) } else { mv };
        if mv == NONE { return; }
        self.remember(i, mv);
        self.f[i].chain += 1;
        if t == f.last_target { self.f[i].same_target += 1; } else { self.f[i].same_target = 0; }
        self.f[i].last_target = t;
        self.start_move(i, mv, t);
    }

    pub fn contact_dist(&self, i: usize, t: usize, mv: usize) -> f32 { self.spacing(i, t, mv) }

    /// The next strike on `t` will end the fight.
    fn closing_blow(&self, i: usize, t: usize) -> bool {
        self.f[i].combo >= 2 && self.f[t].ai() && self.def(t).boss <= 0.0 && self.brawler(t) && self.is_last_foe(t)
    }
    /// A member of the crowd who cannot be struck just yet.
    fn unready(&mut self, t: usize) -> bool {
        let o = self.f[t];
        if o.tossing && o.state == st::LAUNCH { return true; }
        if !o.ai() || !self.brawler(t) || self.rules.toss_cap <= 0.0 { return false; }
        if o.state == st::GETUP || (o.state == st::FREE && o.invuln > 0.0 && o.invuln < 0.4 && !o.retaliate) { return true; }
        // The last foe is allowed up for a proper finish.
        if o.state == st::DOWN && self.is_last_foe(t) && self.def(t).boss <= 0.0 { self.f[t].dur = o.dur.min(o.t + 0.15); return true; }
        false
    }

    pub fn start_move(&mut self, i: usize, mv: usize, t: usize) {
        if mv >= self.n_moves { return; }
        let m = self.moves[mv];
        self.drop_partner(i);
        self.f[i].ki = (self.f[i].ki - m.cost).max(0.0);
        self.f[i].target = t;
        self.f[i].mv = mv; self.f[i].anim = m.anim; self.f[i].unpair();
        if has_flag(&m, flag::ULTIMATE) { self.f[i].meter = 0.0; }
        match kind_of(&m) {
            kind::MELEE | kind::COUNTER | kind::FINISHER => {
                if t != NONE && has_flag(&m, flag::VANISH) { self.vanish_behind(i, t); }
                if t != NONE && self.f[i].hero() { self.approach(i, mv, t); }
                else if t != NONE && self.f[i].p.dist(self.f[t].p) > self.contact_dist(i, t, mv) + 0.35 { self.begin_lunge(i, mv, t, false); }
                else { self.begin_strike(i, mv, t); }
            }
            kind::BLAST | kind::RAIN | kind::HEX | kind::BURST => {
                let dur = m.startup + m.active + m.recover;
                self.f[i].enter(st::CAST, dur); self.f[i].act = self.f[i].act.wrapping_add(1); self.f[i].lead = m.startup;
                if t != NONE { let at = self.f[t].p; self.face(i, at, 0.0, 0.016); }
                self.f[i].v = self.f[i].v * 0.3;
            }
            kind::BEAM => {
                self.f[i].enter(st::BEAM_CHARGE, m.startup.max(0.05));
                self.f[i].charge = 0.0; self.f[i].v = ZERO;
                if t != NONE { let at = self.f[t].p; self.face(i, at, 0.0, 0.016); }
                let p = self.f[i].p; self.emit(ev::BEAM_CHARGE, i, t, p, self.f[i].fwd(), m.startup, m.fx, mv);
            }
            kind::RUSH => {
                let d = if t != NONE { (self.f[t].p - self.f[i].p).norm_or(self.f[i].fwd()) } else { self.f[i].fwd() };
                let f = &mut self.f[i];
                f.enter(st::RUSH, m.active.max(0.2)); f.dir = d; f.from = f.p;
                if d.y.abs() > 0.2 && self.defs[f.def].can_fly > 0.0 { f.flying = true; f.grounded = false; }
                let p = f.p; self.emit(ev::LUNGE, i, t, p, d, 30.0, 1.0, mv);
            }
            _ => {}
        }
    }

    fn drop_partner(&mut self, i: usize) {
        let p = self.f[i].partner;
        if p != NONE { if self.valid(p) { self.f[p].countered = false; } self.f[i].partner = NONE; }
    }

    pub fn vanish_behind(&mut self, i: usize, t: usize) {
        let from = self.f[i].p;
        let back = (self.f[t].p - from).flat().norm_or(self.f[i].fwd());
        let mut to = self.f[t].p + back * (self.radius(i) + self.radius(t) + 0.7);
        if self.f[t].flying { to.y += 0.3; }
        self.f[i].p = to; self.f[i].v = ZERO;
        self.f[i].flying = self.f[t].flying && self.def(i).can_fly > 0.0; self.f[i].grounded = !self.f[i].flying;
        self.confine(i);
        let at = self.f[t].p; self.face(i, at, 0.0, 0.016);
        let to = self.f[i].p;
        self.emit(ev::VANISH, i, t, from, to - from, 1.0, 0.0, NONE);
    }

    pub fn begin_lunge(&mut self, i: usize, mv: usize, t: usize, chase: bool) {
        let r = self.rules;
        let dist = self.f[i].p.dist(self.f[t].p);
        let sp = r.lunge_speed * self.speed_mult(i);
        let fast = if r.chase_speed > 0.0 { r.chase_speed } else { sp * 1.6 };
        let dur = if chase { clamp(dist / fast, r.lunge_max, 1.1) } else { clamp(dist / (sp * 1.5), 0.08, 0.4) };
        let can_fly = self.def(i).can_fly > 0.0;
        let tf = self.airborne(t);
        let f = &mut self.f[i];
        let (tele, tk) = (f.tele, f.tele_kind);
        f.enter(st::LUNGE, dur); f.mv = mv; f.anim = self.moves[mv].anim; f.target = t; f.from = f.p;
        if chase || !f.ai() { f.act = f.act.wrapping_add(1); }
        f.lead = dur; f.travel = dist; f.turn = 0.0; f.mirror = false;
        f.tele = tele; f.tele_kind = tk;
        if chase { f.phase = 2; }
        if can_fly && tf { f.flying = true; f.grounded = false; }
        let d = (self.f[t].p - self.f[i].p).norm_or(self.f[i].fwd());
        self.f[i].dir = d;
        let p = self.f[i].p;
        if dist > 3.0 { self.emit(ev::LUNGE, i, t, p, d, dist, if chase { 2.0 } else { 0.0 }, mv); }
    }

    pub fn begin_strike(&mut self, i: usize, mv: usize, t: usize) {
        let m = self.moves[mv];
        if kind_of(&m) == kind::FINISHER && self.alive(t) { self.begin_finisher(i, mv, t); return; }
        let arrived = self.f[i].state == st::LUNGE && self.f[i].phase == 3;
        let mut dur = m.startup + m.active + m.recover;
        if self.f[i].hero() && !has_flag(&m, flag::QUICK) { dur = dur.max(m.startup + self.gap_for(t) / if self.rules.tempo > 0.0 { self.rules.tempo } else { 1.0 } + 0.05); }
        let f = &mut self.f[i];
        let (tele, tk) = (f.tele, f.tele_kind);
        f.enter(st::STRIKE, dur); f.yaw0 = if arrived { f.yaw0 } else { f.yaw };
        f.mv = mv; f.anim = m.anim; f.target = t; f.v = f.v * 0.2;
        if f.ai() { f.tele = tele; f.tele_kind = tk; }
        if has_flag(&m, flag::ARMOR) { f.armor_t = m.startup + m.active; }
        if t != NONE { let at = self.f[t].p; self.face(i, at, 0.0, 0.016); }
        let (p, d) = (self.f[i].p, self.f[i].fwd());
        if !arrived { self.emit(ev::SWING, i, t, p, d, m.damage, 0.0, mv); }
    }

    fn try_counter(&mut self, i: usize) {
        let r = self.rules;
        let a = self.incoming(i, true);
        if a != NONE {
            let perfect = self.f[a].tele <= r.perfect_window;
            self.do_counter(i, a, perfect);
            return;
        }
        // Deflect an incoming bolt.
        if self.deflect(i) { return; }
        if r.pvp > 0.0 || self.any_remote_foe(i) {
            // Against people a counter is a timed parry.
            self.f[i].enter(st::GUARD, 0.45); self.f[i].parry_t = 0.35; self.f[i].mv = NONE; self.f[i].v = ZERO;
            return;
        }
        if self.f[i].state == st::WHIFF { return; }
        self.f[i].enter(st::WHIFF, r.counter_whiff_time); self.f[i].mv = NONE; self.f[i].anim = -1.0;
        self.ev(ev::WHIFF, i, 1.0);
        if r.whiff_breaks > 0.0 && r.generous_counter <= 0.0 { self.break_combo(i, 2.0); }
    }
    fn any_remote_foe(&self, i: usize) -> bool { (0..MAX_FIGHTERS).any(|j| self.f[j].alive() && self.f[j].ctrl == ctrl::REMOTE && !self.f[j].ext && self.foes(i, j)) }

    pub fn do_counter(&mut self, i: usize, a: usize, perfect: bool) {
        let r = self.rules;
        let n = self.f[i].counters;
        let mut mv = self.choose_or(i, slot::COUNTER, slot::HEAVY, a);
        if mv == NONE { mv = self.pick(i, slot::LIGHT, n); }
        self.f[i].beat = 0; self.f[i].beat_on = NONE;
        let near = |w: &World, j: usize| w.f[j].p.dist(w.f[i].p) < 9.0 && w.grabbable(j) && (w.f[j].flying == w.f[i].flying || (w.f[i].p.y - w.f[j].p.y).abs() < 1.0);
        // Two attackers at once are taken together.
        let mut second = NONE;
        if r.multi_counter > 0.0 && self.has(i, slot::MULTI) && near(self, a) {
            for j in 0..MAX_FIGHTERS {
                if j != a && self.f[j].alive() && self.f[j].target == i && self.f[j].tele_kind == 1 && near(self, j) { second = j; break; }
            }
            if second != NONE { let mm = self.choose_move(i, slot::MULTI, a); if self.has_pair(mm) && self.moves[mm].pair_count >= 2.0 { mv = mm; } else { second = NONE; } }
        }
        // Everyone else mid-swing is knocked back too.
        let mut extra = if second != NONE { 1 } else { 0 };
        for j in 0..MAX_FIGHTERS {
            if j == a || j == second || !self.f[j].alive() || self.f[j].target != i || self.f[j].tele_kind != 1 { continue; }
            if (extra as f32) >= r.multi_counter { break; }
            extra += 1;
            self.release_token(j);
            let d = (self.f[j].p - self.f[i].p).norm_or(UP);
            let dmg = self.mvd(mv).damage * 0.6 * self.power(i);
            self.f[j].countered = true;
            self.apply_hit(i, j, mv, dmg, d, 1.0, true);
            self.f[j].countered = false;
        }
        let paired = self.has_pair(mv) && near(self, a);
        self.release_token(a);
        self.drop_partner(i);
        {
            let o = &mut self.f[a];
            o.countered = true; o.tele = 0.0; o.tele_kind = 0; o.armor_t = 0.0; o.poise = 0.0;
            if o.ctrl != ctrl::REMOTE { if !paired { o.enter(st::HITSTUN, 0.7); o.react = 3.0; } o.v = ZERO; o.ai_chain = 0; }
            else if paired { o.v = ZERO; }
            else { o.net_hold = 1.0; o.state = st::HITSTUN; o.t = 0.0; o.dur = 0.7; o.serial += 100000; o.react = 3.0; o.v = ZERO; }
        }
        let f = &mut self.f[i];
        f.counters += 1; f.invuln = f.invuln.max(0.5); f.crit = perfect; f.presses = 0; f.ki_down = false;
        f.score += r.score_counter * (1.0 + f.combo as f32 * 0.05);
        if perfect { f.perfects += 1; f.score += r.score_perfect; f.meter = (f.meter + 6.0).min(100.0); }
        f.last_target = a;
        let (p, q) = (self.f[i].p, self.f[a].p);
        self.emit(ev::COUNTER, i, a, p.lerp(q, 0.5), (q - p).norm_or(UP), if perfect { 1.0 } else { 0.0 }, extra as f32, mv);
        if mv == NONE { self.f[a].countered = false; return; }
        self.remember(i, mv);
        self.f[i].unpair();
        if paired { self.paired_counter(i, mv, a, second); return; }
        self.f[i].target = a; self.f[i].mv = mv; self.f[i].anim = self.moves[mv].anim;
        if p.dist(q) > 14.0 || has_flag(&self.moves[mv], flag::VANISH) { self.vanish_behind(i, a); }
        self.approach(i, mv, a);
        if self.f[i].state == st::LUNGE { self.f[i].dur = self.f[i].dur.min(0.25); self.f[i].lead = self.f[i].dur; }
        self.f[i].partner = a;
    }

    pub fn start_evade(&mut self, i: usize, dir: V3) {
        let r = self.rules;
        let escaping = self.f[i].helpless();
        if escaping {
            if self.f[i].ki < r.escape_cost && self.f[i].state != st::DOWN { self.refuse(i, 2.0); return; }
            if self.f[i].state != st::DOWN { self.f[i].ki -= r.escape_cost; }
            self.f[i].stun_run = 0;
            self.ev(ev::ESCAPE, i, 0.0);
        } else { self.f[i].ki = (self.f[i].ki - r.evade_cost).max(0.0); }
        let threat = self.incoming(i, false);
        let mut d = dir;
        if !self.f[i].flying { d.y = 0.0; }
        let anchor = if threat != NONE { threat } else if self.alive(self.f[i].target) { self.f[i].target } else { NONE };
        if d.len() < r.stick_dead {
            // Neutral evade slips sideways around the attacker.
            let to = if anchor != NONE { (self.f[anchor].p - self.f[i].p).flat().norm_or(self.f[i].fwd()) } else { self.f[i].fwd() };
            let side = if self.f[i].serial % 2 == 0 { 1.0 } else { -1.0 };
            d = if anchor != NONE { (to.cross(UP) * side - to * 0.35).norm() } else { -to };
        }
        let d = d.norm_or(self.f[i].fwd());
        let perfect = threat != NONE && self.f[threat].tele <= r.perfect_window * 1.4;
        // Evading toward a nearby foe vaults over them.
        let steered = dir.flat().len() >= r.stick_dead;
        let over = if !escaping && steered { self.vault_target(i, d) } else { NONE };
        let vault = over != NONE;
        self.drop_partner(i); self.f[i].unpair(); self.f[i].beat = 0;
        {
            let f = &mut self.f[i];
            f.enter(st::EVADE, r.evade_time); f.dir = d; f.from = f.p; f.mv = NONE; f.anim = 0.0;
            f.invuln = f.invuln.max(r.evade_iframes); f.evade_cd = r.evade_cooldown; f.evade_age = 0.0; f.ki_down = false;
            f.v = d * (r.evade_dist / r.evade_time.max(0.05)) * 1.6;
            if f.combo > 0 { f.combo_t = f.combo_t.max(r.combo_timeout * 0.7); }
        }
        if vault { self.begin_vault(i, over); }
        else if escaping && anchor != NONE && self.def(i).can_fly > 0.0 && !self.brawler(anchor) {
            self.vanish_behind(i, anchor);
            self.f[i].v = ZERO; self.f[i].phase = 1; self.f[i].target = anchor;
            if self.f[anchor].ai() && self.f[anchor].state == st::FREE { self.f[anchor].ai_cd = self.f[anchor].ai_cd.max(0.5); }
        }
        // Attackers committed to this target lose their mark.
        for j in 0..MAX_FIGHTERS {
            if self.f[j].alive() && self.f[j].target == i && self.f[j].ai() && matches!(self.f[j].state, st::WINDUP | st::LUNGE | st::STRIKE) && (self.f[j].tele < 0.45 || j == over || (self.f[j].ctrl == ctrl::CROWD && self.f[j].tele < 0.7)) {
                self.f[j].countered = false; self.f[j].smash = false; self.f[j].dir = (self.f[i].from - self.f[j].p).norm_or(self.f[j].fwd());
                self.f[j].goal = self.f[i].from; self.f[j].guard_t = 1.0; // marks a dodged swing
                if self.f[j].ctrl == ctrl::CROWD { self.f[j].tele_kind = 0; }
            }
        }
        let p = self.f[i].p;
        self.emit(ev::EVADE, i, if vault { over } else { threat }, p, d, if vault { 1.0 } else { 0.0 }, 0.0, NONE);
        if perfect {
            let f = &mut self.f[i];
            f.perfects += 1; f.score += r.score_perfect; f.meter = (f.meter + 8.0).min(100.0); f.ki = (f.ki + 10.0).min(self.defs[f.def].ki);
            self.emit(ev::PERFECT, i, threat, p, d, 1.0, 0.0, NONE);
            self.add_combo(i, 1, NONE);
        }
    }

    fn try_special(&mut self, i: usize, dir: V3) -> bool {
        let r = self.rules;
        let f = self.f[i];
        if self.has(i, slot::ULTIMATE) && f.meter >= 100.0 && !self.can_transform(i) {
            let mv = self.pick(i, slot::ULTIMATE, 0);
            let t = self.aim_target(i, dir, self.moves[mv].range.max(80.0));
            self.f[i].meter = 0.0; self.f[i].finishers += 1;
            self.f[i].invuln = self.f[i].invuln.max(self.moves[mv].startup + 0.3);
            self.emit(ev::FINISHER, i, t, f.p, f.fwd(), 2.0, 0.0, mv);
            let cost = self.moves[mv].cost; self.f[i].ki += cost;
            self.start_move(i, mv, t);
            self.f[i].ki = self.f[i].ki.min(self.def(i).ki);
            return true;
        }
        if self.has(i, slot::FINISHER) && f.credit as f32 >= r.finisher_at && f.combo > 0 {
            let t = self.aim_target(i, dir, self.reach(i).max(r.reach_flow) * 1.5);
            if t == NONE { self.refuse(i, 4.0); return false; }
            if self.f[t].retaliate && self.f[t].ai() { self.refuse(i, 4.0); return false; }
            let mv = self.choose_move(i, slot::FINISHER, t);
            self.remember(i, mv);
            self.f[i].credit = self.f[i].credit.saturating_sub(r.finisher_cost.max(1.0) as u32);
            self.f[i].finishers += 1;
            self.f[i].invuln = 2.0;
            self.f[i].beat = 0; self.f[i].beat_on = NONE;
            self.emit(ev::FINISHER, i, t, f.p, f.fwd(), 1.0, 0.0, mv);
            self.start_move(i, mv, t);
            return true;
        }
        if self.can_transform(i) { self.start_transform(i); return true; }
        let mv = self.pick(i, slot::BURST, 0);
        if mv != NONE && self.cooldown_ready(i, mv) {
            if f.ki >= self.moves[mv].cost {
                let t = self.aim_target(i, dir, 60.0);
                self.set_cooldown(i, mv);
                self.start_move(i, mv, t);
                return true;
            }
            self.refuse(i, 2.0); return false;
        }
        self.refuse(i, 5.0);
        false
    }

    pub fn cooldown_ready(&self, i: usize, mv: usize) -> bool {
        let f = &self.f[i];
        !(0..8).any(|k| f.cool_mv[k] == mv as u16 && f.cool[k] > 0.0)
    }
    pub fn set_cooldown(&mut self, i: usize, mv: usize) {
        let cd = self.moves[mv].cooldown;
        if cd <= 0.0 { return; }
        let f = &mut self.f[i];
        let mut k = 0;
        for q in 0..8 { if f.cool_mv[q] == mv as u16 { k = q; break; } if f.cool[q] < f.cool[k] { k = q; } }
        f.cool_mv[k] = mv as u16; f.cool[k] = cd;
    }

    pub fn start_transform(&mut self, i: usize) {
        let d = self.def(i);
        let f = &mut self.f[i];
        f.enter(st::TRANSFORM, d.transform_time.max(0.3)); f.v = ZERO; f.mv = NONE; f.invuln = f.dur + 0.5; f.queued = 0; f.ki_down = false;
        self.ev(ev::TRANSFORM, i, d.transform_time);
    }
    pub fn apply_form(&mut self, i: usize) {
        let d = self.defs[self.f[i].base_def];
        if d.transform_to < 0.0 { return; }
        let to = d.transform_to as usize;
        let f = &mut self.f[i];
        f.form = true; f.form_t = 0.0;
        if to < self.n_defs && to != f.def {
            let nd = self.defs[to];
            let frac = f.hp / f.max_hp.max(1.0);
            let scale = f.max_hp / d.hp.max(1.0);
            f.def = to; f.max_hp = nd.hp * scale; f.hp = (frac * f.max_hp).max(1.0); f.ki = nd.ki;
        }
        if d.form_drain <= 0.0 && self.defs[f.def].form_drain <= 0.0 { f.meter = 0.0; }
    }
    pub fn revert(&mut self, i: usize) {
        let f = &mut self.f[i];
        if !f.form { return; }
        f.form = false;
        if f.def != f.base_def {
            let frac = f.hp / f.max_hp.max(1.0);
            let scale = f.max_hp / self.defs[f.def].hp.max(1.0);
            f.def = f.base_def; f.max_hp = self.defs[f.def].hp * scale; f.hp = frac * f.max_hp; f.ki = f.ki.min(self.defs[f.def].ki);
        }
        self.ev(ev::TRANSFORMED, i, 0.0);
    }

    fn begin_finisher(&mut self, i: usize, mv: usize, t: usize) {
        let m = self.moves[mv];
        if self.has_pair(mv) && self.grabbable(t) {
            let dir = (self.f[t].p - self.f[i].p).flat().norm_or(self.f[i].fwd());
            let o = self.f[i].p;
            self.begin_pair(i, mv, t, NONE, o, yaw_of(dir), 0.08);
            return;
        }
        let dur = m.startup + m.active + m.recover;
        let at = self.f[t].p; self.face(i, at, 0.0, 0.016);
        let dir = (at - self.f[i].p).flat().norm_or(self.f[i].fwd());
        {
            let f = &mut self.f[i];
            f.enter(st::FINISHER, dur); f.mv = mv; f.anim = m.anim; f.target = t; f.partner = t; f.dir = dir; f.v = ZERO; f.invuln = dur + 0.3; f.from = f.p;
        }
        self.release_token(t);
        self.end_beam(t);
        if self.f[t].ctrl != ctrl::REMOTE {
            let o = &mut self.f[t];
            o.enter(st::VICTIM, dur); o.partner = i; o.v = ZERO; o.react = m.react; o.yaw = yaw_of(-dir); o.from = o.p; o.armor_t = 0.0; o.poise = 0.0;
        }
        // The crowd waits while a finisher plays.
        for j in 0..MAX_FIGHTERS {
            if j != t && self.f[j].alive() && self.f[j].ai() && self.f[j].target == i && matches!(self.f[j].state, st::WINDUP | st::LUNGE) {
                self.release_token(j); self.f[j].enter(st::FREE, 0.0); self.f[j].ai_cd = dur + 0.4;
            }
        }
    }

    // ---------- per-state behaviour ----------
    pub fn run_state(&mut self, i: usize, dt: f32) {
        let r = self.rules;
        let f = self.f[i];
        let m = self.mvd(f.mv);
        match f.state {
            st::FREE => { if f.ctrl == ctrl::DUMMY { self.locomote(i, ZERO, 0.0, dt); } }
            st::SPAWN => {
                let k = ease_out(f.t / f.dur.max(0.01));
                self.f[i].p = f.from.lerp(f.goal, k);
                self.f[i].v = (f.goal - f.from) * ((1.0 - k) * 2.0 / f.dur.max(0.01));
                if f.t >= f.dur { self.f[i].v = ZERO; self.f[i].enter(st::FREE, 0.0); }
            }
            st::LUNGE if f.phase == 3 => self.run_approach(i, dt),
            st::STRIKE | st::FINISHER if f.paired == 1 => self.run_pair(i),
            st::EVADE if f.phase == 2 => self.run_vault(i, dt),
            st::LUNGE => {
                let t = f.target;
                if !self.alive(t) { self.release_token(i); self.f[i].enter(st::FREE, 0.0); return; }
                let cd = self.contact_dist(i, t, f.mv);
                let mut tp = self.f[t].p;
                if f.guard_t > 0.0 && f.ai() { tp = f.goal; }
                let mut d = tp - f.from;
                if !f.flying { d.y = 0.0; }
                let dn = d.norm_or(f.fwd());
                let mut goal = tp - dn * cd;
                if !f.flying { goal.y = f.p.y; }
                let k = clamp(f.t / f.dur.max(0.01), 0.0, 1.0);
                let e = k * k * (3.0 - 2.0 * k) * 0.5 + k * 0.5;
                let mut np = f.from.lerp(goal, e);
                // Long ground lunges arc like a leap.
                let len = f.from.dist(goal);
                if !f.flying && len > 4.0 { np.y += (k * core::f32::consts::PI).sin() * (len * 0.06).min(1.2); }
                self.f[i].v = (np - f.p) * (1.0 / dt);
                self.f[i].p = np; self.f[i].dir = dn;
                if f.ai() { self.f[i].tele = (f.dur - f.t).max(0.0) + m.startup; }
                self.face(i, tp, 30.0, dt);
                if k >= 1.0 {
                    self.f[i].v = dn * 2.0;
                    if !self.f[i].flying { self.f[i].grounded = self.altitude(i) < 0.3; }
                    self.begin_strike(i, f.mv, t);
                    // Arrive already swinging.
                    if f.hero() && self.f[i].state == st::STRIKE { self.f[i].t = m.startup * 0.5; }
                }
            }
            st::STRIKE => {
                let t = f.target;
                if f.phase == 0 {
                    if f.ai() && f.tele_kind > 0 { self.f[i].tele = (m.startup - f.t).max(0.001); }
                    if self.alive(t) && f.hero() { self.align(i, t, dt); }
                    else if self.alive(t) && !(f.ai() && f.guard_t > 0.0) {
                        let at = self.f[t].p; self.face(i, at, 20.0, dt);
                        // Stay glued to the contact point through the wind-up.
                        let cd = self.contact_dist(i, t, f.mv);
                        let mut d = at - f.p; if !f.flying { d.y = 0.0; }
                        let l = d.len();
                        if l < cd + 3.0 && l > 1e-3 { let goal = at - d * (cd / l); let mut g = f.p.lerp(goal, damp(25.0, dt)); if !f.flying { g.y = f.p.y; } self.f[i].p = g; }
                    }
                    if f.t >= m.startup {
                        self.f[i].phase = 1; self.f[i].tele = 0.0; self.f[i].tele_kind = 0;
                        if f.hero() { self.land_blow(i, t, f.mv); return; }
                        self.contact(i, t, f.mv);
                    }
                } else if m.ticks > 1.0 && !self.has_pair(f.mv) && (f.fired as f32) < m.ticks - 1.0 {
                    self.f[i].tick_t += dt;
                    let every = m.active / m.ticks;
                    if self.f[i].tick_t >= every { self.f[i].tick_t = 0.0; self.f[i].fired += 1; self.contact(i, t, f.mv); }
                }
                if self.f[i].state == st::STRIKE && self.f[i].t >= f.dur {
                    self.f[i].guard_t = 0.0; self.f[i].crit = false; self.f[i].partner = NONE;
                    if f.ai() { self.finish_ai_move(i); } else { self.f[i].enter(st::FREE, 0.0); }
                }
            }
            st::WINDUP => {
                let t = f.target;
                if !self.alive(t) { self.release_token(i); self.f[i].enter(st::FREE, 0.0); return; }
                let at = self.f[t].p;
                if f.duck <= 0.0 { self.face(i, at, 10.0, dt); }
                let left = (f.dur - f.t).max(0.0);
                let melee = matches!(kind_of(&m), kind::MELEE | kind::COUNTER | kind::FINISHER);
                let dist = at.dist(f.p);
                // Crowd attackers close the distance while the warning shows.
                let closing = melee && r.approach_speed > 0.0 && f.ctrl == ctrl::CROWD && !has_flag(&m, flag::VANISH);
                let mut dist = dist;
                self.f[i].closing = closing;
                if closing {
                    let goal = if f.guard_t > 0.0 { f.goal } else { at };
                    let cd = self.contact_dist(i, t, f.mv);
                    let mut d = goal - f.p; if !f.flying { d.y = 0.0; }
                    let gap = d.len() - cd;
                    if f.duck > 0.0 { self.f[i].v = ZERO; } // held under a vault
                    else if gap > 0.02 {
                        // Hold for a beat, then run in to arrive as the warning ends.
                        let sp = (gap / left.max(dt)).min(r.approach_speed * if f.flying { 1.8 } else { 1.0 });
                        let step = (sp * dt).min(gap);
                        self.f[i].p += d.norm() * step;
                        self.f[i].v = d.norm() * sp;
                        dist = self.f[i].p.dist(at);
                    } else { self.f[i].v = ZERO; }
                    if !f.flying && self.airborne(t) && self.def(i).can_fly > 0.0 { self.f[i].flying = true; self.f[i].grounded = false; }
                }
                let travel = if closing { m.startup } else if melee { clamp(dist / (r.lunge_speed * 1.2), 0.0, 0.4) + m.startup } else if kind_of(&m) == kind::RUSH { dist / m.speed.max(10.0) } else { m.startup };
                self.f[i].tele = (left + travel).max(0.001);
                if f.t >= f.dur {
                    let tk = f.tele_kind;
                    if f.guard_t > 0.0 && melee {
                        // Dodged during the wind-up: swing where the target was.
                        let goal = f.goal;
                        self.begin_strike(i, f.mv, t); self.f[i].goal = goal; self.f[i].tele_kind = 0;
                        self.f[i].v = (goal - f.p).norm() * if f.duck > 0.0 { 2.5 } else if closing { 5.0 } else { 10.0 };
                    } else {
                        self.start_move(i, f.mv, t);
                        if self.f[i].state == st::LUNGE { self.f[i].dur = (self.f[i].dur * 1.25).max(0.12); self.f[i].tele_kind = tk; self.f[i].tele = self.f[i].dur; }
                        if self.f[i].state == st::STRIKE { self.f[i].tele_kind = tk; self.f[i].tele = m.startup.max(0.01); }
                        if self.f[i].state == st::RUSH { self.f[i].tele_kind = tk; self.f[i].tele = travel.max(0.05); }
                    }
                }
            }
            st::RUSH => {
                let t = f.target;
                let mut d = f.dir;
                if self.alive(t) && f.phase == 0 && f.t < f.dur * 0.5 {
                    let want = (self.f[t].p - f.p).norm_or(d);
                    d = d.lerp(want, damp(m.homing.max(0.0) * 3.0, dt)).norm_or(d);
                    self.f[i].tele = (self.f[t].p.dist(f.p) / m.speed.max(5.0)).max(0.01);
                }
                if !f.flying { d.y = 0.0; d = d.norm_or(f.fwd()); }
                self.f[i].dir = d; self.f[i].v = d * m.speed.max(5.0);
                let at = f.p + d; self.face(i, at, 20.0, dt);
                if f.phase == 0 {
                    for j in 0..MAX_FIGHTERS {
                        if !self.targetable(i, j) { continue; }
                        let (dist, _) = seg_dist(self.f[j].p, f.p, f.p + d * (m.speed * dt + 0.5));
                        if dist < self.radius(i) + self.radius(j) + m.radius.max(0.4) {
                            if self.f[j].invuln > 0.0 { continue; }
                            let dmg = m.damage * self.power(i);
                            self.apply_hit(i, j, f.mv, dmg, d, 1.0, false);
                            if j == t || !has_flag(&m, flag::PIERCE) { self.f[i].phase = 1; self.f[i].tele = 0.0; self.f[i].tele_kind = 0; self.f[i].dur = f.t + 0.15; break; }
                        }
                    }
                }
                if self.f[i].state == st::RUSH && self.f[i].t >= self.f[i].dur {
                    self.f[i].v = self.f[i].v * 0.2;
                    if f.ai() { self.finish_ai_move(i); } else { self.f[i].enter(st::FREE, 0.0); }
                }
            }
            st::HITSTUN | st::STUN => {
                if f.t >= f.dur && !(f.state == st::STUN && self.claimed(i) && f.t < f.dur + 0.6) {
                    self.f[i].countered = false; self.f[i].enter(st::FREE, 0.0);
                    if f.ai() { self.f[i].ai_cd = self.f[i].ai_cd.max(0.35); }
                    if f.state == st::STUN { self.f[i].poise = self.def(i).poise; }
                }
            }
            st::LAUNCH => {
                // Fliers catch themselves in mid-air.
                let d = self.def(i);
                let rec = if f.hero() { 0.7 } else { f.dur.max(0.5) };
                if d.can_fly > 0.0 && f.launch_t > rec && !has_flag(&self.mvd(f.last_mv), flag::SLAM) && self.altitude(i) > 2.5 {
                    let o = &mut self.f[i]; o.enter(st::FREE, 0.0); o.flying = true; o.grounded = false; o.v = o.v * 0.3; o.smash = false;
                    o.invuln = o.invuln.max(0.25); o.ai_cd = o.ai_cd.max(0.4);
                    if f.hero() { o.mercy = r.mercy_time; }
                    if d.breakout > 0.0 && o.ai() { o.ai_cd = 0.1; o.retaliate = true; o.invuln = 0.5; o.pressure = 0.0; }
                } else if f.launch_t > 4.0 { let o = &mut self.f[i]; o.enter(st::FREE, 0.0); o.flying = d.can_fly > 0.0; o.smash = false; }
            }
            st::DOWN => {
                if f.t >= f.dur { self.f[i].enter(st::GETUP, r.getup_time); self.f[i].invuln = r.getup_time + 0.2; }
            }
            st::GETUP => { if f.t >= f.dur { self.f[i].enter(st::FREE, 0.0); self.f[i].poise = self.def(i).poise; if f.ai() && self.def(i).breakout > 0.0 { self.f[i].ai_cd = 0.1; self.f[i].retaliate = true; self.f[i].invuln = 0.5; } } }
            st::EVADE => {
                if f.phase == 0 { let k = 1.0 - clamp(f.t / f.dur, 0.0, 1.0); self.f[i].v = f.dir * (r.evade_dist / r.evade_time.max(0.05)) * (0.3 + 1.4 * k); }
                else { self.f[i].v = ZERO; }
                if f.phase == 0 && !f.flying && f.hero() { let at = f.p + f.dir; self.face(i, at, 25.0, dt); }
                else if self.alive(f.target) { let at = self.f[f.target].p; self.face(i, at, 15.0, dt); }
                if f.t >= f.dur { self.f[i].v = self.f[i].v * 0.3; self.f[i].enter(st::FREE, 0.0); }
            }
            st::WHIFF | st::GUARD => { if f.t >= f.dur { self.f[i].enter(st::FREE, 0.0); } }
            st::CHARGE => {
                let o = &mut self.f[i];
                let max = self.defs[o.def].ki;
                o.ki = (o.ki + r.charge_rate * dt).min(max);
                o.meter = (o.meter + r.charge_rate * 0.12 * dt).min(100.0);
                o.charge = clamp(o.t / 0.5, 0.0, 1.0);
                if f.hero() && !f.held(btn::CHARGE) { o.charge = 0.0; o.enter(st::FREE, 0.0); }
                else if !f.hero() && f.t >= f.dur { o.charge = 0.0; o.enter(st::FREE, 0.0); }
            }
            st::TRANSFORM => {
                self.f[i].charge = clamp(f.t / f.dur, 0.0, 1.0);
                if f.phase == 0 && f.t >= f.dur * 0.6 {
                    self.f[i].phase = 1;
                    self.apply_form(i);
                    let p = self.f[i].p;
                    self.emit(ev::TRANSFORMED, i, NONE, p, UP, 1.0, 0.0, NONE);
                    self.emit(ev::SHOCKWAVE, i, NONE, p, UP, 18.0, 1.0, NONE);
                    for j in 0..MAX_FIGHTERS {
                        if self.targetable(i, j) && self.f[j].p.dist(p) < 16.0 && self.f[j].ctrl != ctrl::REMOTE {
                            let d = (self.f[j].p - p).norm_or(UP);
                            self.release_token(j); self.end_beam(j);
                            if self.rooted(j) { self.f[j].react = 3.0; self.toss(j, d, r.toss_cap * 1.2 * r.toss_scale, 0.0, i); }
                            else { self.launch(j, d * 22.0 + UP * 5.0, 0.8, i); }
                        }
                    }
                    if self.altitude(i) < 4.0 { self.crater(p, 7.0, 0.8, i); }
                    self.blast_props(p, 10.0, 200.0, i);
                }
                if f.t >= f.dur { self.f[i].charge = 0.0; self.f[i].enter(st::FREE, 0.0); }
            }
            st::CAST => self.run_cast(i, dt),
            st::BEAM_CHARGE => self.run_beam_charge(i, dt),
            st::BEAM => self.run_beam(i, dt),
            st::FINISHER => self.run_finisher(i),
            st::VICTIM => {
                let held = self.alive(f.partner) && (self.f[f.partner].state == st::FINISHER || (f.paired == 2 && self.f[f.partner].state == st::STRIKE && self.f[f.partner].paired == 1));
                if !held { self.f[i].partner = NONE; self.f[i].unpair(); self.f[i].enter(st::FREE, 0.0); if !self.f[i].flying { self.f[i].grounded = false; } }
            }
            st::DEAD => {
                self.f[i].dead_t += dt;
                if f.grounded { self.f[i].v = f.v * (1.0 - damp(8.0, dt)); }
                if f.respawn > 0.0 && self.f[i].dead_t >= f.respawn { self.revive(i); }
                else if !f.hero() && f.respawn <= 0.0 && self.f[i].dead_t > (if r.corpse_time > 0.0 { r.corpse_time } else { 6.0 }) && i != self.dir.rival && !f.ext { self.remove(i); }
            }
            _ => {}
        }
    }

    pub fn revive(&mut self, i: usize) {
        let home = self.f[i].home;
        let f = &mut self.f[i];
        f.hp = f.max_hp; f.ki = self.defs[f.def].ki * self.defs[f.def].ki_start; f.p = home; f.v = ZERO; f.dead_t = 0.0;
        f.enter(st::FREE, 0.0); f.invuln = 2.0; f.combo = 0; f.queued = 0;
        f.flying = self.defs[f.def].can_fly > 0.0 && home.y - self.terrain.ground(home.x, home.z) > self.defs[f.def].height;
        f.grounded = !f.flying;
        self.ev(ev::RESPAWN, i, 0.0);
    }

    fn run_finisher(&mut self, i: usize) {
        let f = self.f[i]; let m = self.mvd(f.mv); let t = f.partner;
        if !self.valid(t) || (!self.f[t].alive() && f.phase == 0) { self.f[i].enter(st::FREE, 0.0); self.f[i].partner = NONE; return; }
        let hits = m.ticks.max(1.0);
        let cd = self.contact_dist(i, t, f.mv);
        if f.phase == 0 {
            let k = clamp((f.t - m.startup) / m.active.max(0.05), 0.0, 1.0);
            // Carry the pair upward through the flurry.
            let rise = if self.def(i).can_fly > 0.0 { m.lift.max(0.0) } else { 0.0 };
            let base = f.from + UP * (rise * 0.25 * ease_out(k)) + f.dir * (k * 1.5);
            self.f[i].p = base;
            if rise > 0.0 { self.f[i].flying = true; self.f[i].grounded = false; }
            let remote = self.f[t].ctrl == ctrl::REMOTE;
            if !remote { self.f[t].p = base + f.dir * cd; if rise > 0.0 { self.f[t].flying = true; self.f[t].grounded = false; } }
            let due = if f.t < m.startup { 0 } else { ((k * hits) as u32 + 1).min(hits as u32) };
            while self.f[i].fired < due {
                self.f[i].fired += 1;
                let last = self.f[i].fired as f32 >= hits;
                let boss = self.def(t).boss > 0.0 || self.f[t].hero() || remote || self.rules.pvp > 0.0;
                let share = m.damage * self.power(i) / hits;
                if !last {
                    let dmg = if boss { share } else { share.min((self.f[t].hp - 1.0).max(0.0)) };
                    self.chip(i, t, dmg);
                    self.f[t].flash = 0.08; self.f[t].serial += 1; self.f[t].react = (self.f[i].fired % 3) as f32;
                    let at = self.f[i].p.lerp(self.f[t].p, 0.6);
                    if remote { self.emit(ev::REMOTE_HIT, i, t, at, f.dir, dmg, 0.0, f.mv); }
                    self.emit(ev::HIT, i, t, at, f.dir, dmg.max(5.0), 0.0, f.mv);
                    self.add_combo(i, 1, f.mv); self.f[i].credit = self.f[i].credit.saturating_sub(1);
                } else {
                    self.f[i].phase = 1;
                    let dmg = if boss { share * 2.0 } else { self.f[t].hp + share };
                    if !remote { self.f[t].state = st::HITSTUN; self.f[t].partner = NONE; self.f[t].invuln = 0.0; self.f[t].mercy = 0.0; }
                    let d = if has_flag(&m, flag::SLAM) { (f.dir + UP * -1.2).norm() } else { f.dir };
                    self.f[i].crit = true;
                    let c0 = self.f[i].credit;
                    self.apply_hit(i, t, f.mv, dmg, d, 1.6, true);
                    self.f[i].credit = c0; self.f[i].crit = false; self.f[t].juggle = 1; self.f[t].pressure = 0.0;
                }
            }
        }
        if f.t >= f.dur { self.f[i].partner = NONE; self.f[i].enter(st::FREE, 0.0); }
    }

    /// The moment a melee move lands.
    pub fn contact(&mut self, i: usize, t: usize, mv: usize) {
        let m = self.moves[mv]; let f = self.f[i]; let r = self.rules;
        let dodged = f.ai() && f.guard_t > 0.0;
        let ok = self.alive(t) && !dodged && {
            let cd = self.contact_dist(i, t, mv);
            let slack = if f.hero() { if self.f[t].ctrl == ctrl::REMOTE || !self.brawler(t) { 2.5 } else { 1.0 } } else { 1.2 * r.hurt_scale.max(0.3) + 0.4 };
            self.f[t].p.dist(f.p) <= cd + slack + if f.partner == t { 6.0 } else { 0.0 }
        };
        if !ok {
            if f.hero() && f.fired == 0 {
                self.ev(ev::WHIFF, i, 0.0);
                if r.whiff_breaks > 0.0 && t == NONE { self.break_combo(i, 1.0); }
            }
            if self.valid(t) && f.partner == t { self.f[t].countered = false; }
            return;
        }
        let mut d = (self.f[t].p - f.p).norm_or(f.fwd());
        if !self.f[t].flying && !f.flying { d = d.flat().norm_or(f.fwd()); }
        if m.toss_angle != 0.0 && !self.has_pair(mv) && self.brawler(t) { d = from_yaw(yaw_of(d) + (m.toss_angle * if f.mirror { -1.0 } else { 1.0 }).to_radians()) + UP * d.y; }
        let ticks = if self.has_pair(mv) { 1.0 } else { m.ticks.max(1.0) };
        let last = ticks <= 1.0 || f.fired as f32 >= ticks - 1.0;
        let mut dmg = m.damage * self.power(i) / ticks;
        if f.crit { dmg *= r.crit_mult; }
        let fodder = f.hero() && self.def(t).boss <= 0.0 && self.brawler(t);
        if fodder && has_flag(&m, flag::QUICK) && self.f[t].dazed { dmg = dmg.min((self.f[t].hp - 1.0).max(0.0) / self.def(t).defense.max(0.05)); }
        if fodder && last && has_flag(&m, flag::EXECUTE) { dmg = dmg.max(self.f[t].hp / self.def(t).defense.max(0.05) + 1.0); }
        let forced = f.partner == t;
        if forced { self.f[t].countered = false; self.f[t].invuln = 0.0; if last { self.f[i].partner = NONE; } }
        // The last foe of a fight drops in one blow once a combo is rolling.
        if f.hero() && last && f.combo >= 2 && !has_flag(&m, flag::DAZE) && !has_flag(&m, flag::QUICK) && self.def(t).boss <= 0.0 && !self.f[t].hero() && self.f[t].ai() && self.is_last_foe(t) {
            dmg = dmg.max(self.f[t].hp / self.def(t).defense.max(0.05) + 1.0);
        }
        let scale = if last { 1.0 } else { 0.0 };
        self.apply_hit(i, t, mv, dmg, d, scale, forced);
        if last && has_flag(&m, flag::CHASE) && self.alive(t) && self.f[t].state == st::LAUNCH && f.hero() {
            self.f[i].combo_t = r.combo_timeout + 0.5;
        }
    }

    pub fn is_last_foe(&self, t: usize) -> bool {
        self.dir.running && self.rules.pvp <= 0.0 && self.dir.stage + 1 >= self.n_stages && self.remaining() == 0
            && self.count_alive(self.f[t].team) == 1 && (self.stages[self.dir.stage].flags as u32) & sflag::ENDLESS == 0
            && self.stages[self.dir.stage].until as u8 == until::CLEARED
    }

    /// Damage without a reaction.
    pub fn chip(&mut self, a: usize, t: usize, dmg: f32) {
        if !self.alive(t) || dmg <= 0.0 { return; }
        let dmg = self.scale_taken(t, dmg);
        if self.f[t].ctrl == ctrl::REMOTE || self.f[t].ext {
            if self.f[t].ext && self.valid(a) { let p = self.f[t].p; self.emit(ev::REMOTE_HIT, a, t, p, UP, dmg, 0.0, NONE); }
            return;
        }
        let floor = self.f[t].floor_hp * self.f[t].max_hp;
        let before = self.f[t].hp;
        self.f[t].hp = (before - dmg).max(floor.min(before));
        if self.valid(a) { self.f[a].dealt += before - self.f[t].hp; self.f[t].last_by = a; }
        if self.f[t].hp <= 0.0 { let d = self.f[t].v.norm_or(UP); self.knock_out(a, t, d, 12.0); }
    }

    fn scale_taken(&self, t: usize, dmg: f32) -> f32 {
        let d = self.def(t);
        let mut k = self.f[t].taken_mult * if d.defense > 0.0 { d.defense } else { 1.0 };
        if self.f[t].hero() && self.rules.pvp <= 0.0 {
            k *= self.rules.dmg_taken;
            // The bottom of the bar is quietly tougher.
            if self.rules.last_stand > 0.0 && self.f[t].hp < self.f[t].max_hp * 0.2 { k *= 1.0 - self.rules.last_stand; }
        }
        dmg * k
    }

    /// Resolve a hit. `force` scales knockback; 0 keeps the target in place (mid-flurry).
    pub fn apply_hit(&mut self, a: usize, t: usize, mv: usize, dmg: f32, dir: V3, force: f32, forced: bool) -> bool {
        if !self.alive(t) { return false; }
        let r = self.rules; let m = self.mvd(mv); let td = self.def(t);
        let o = self.f[t];
        let at = if self.valid(a) { o.p.lerp(self.f[a].p, clamp(0.35 / o.p.dist(self.f[a].p).max(0.35), 0.0, 0.5)) } else { o.p } + UP * 0.25;
        let attacker_hero = self.valid(a) && self.f[a].hero();
        let melee = matches!(kind_of(&m), kind::MELEE | kind::COUNTER | kind::FINISHER | kind::RUSH);

        if !forced {
            if o.invuln > 0.0 || matches!(o.state, st::HELD | st::TRANSFORM | st::FINISHER | st::SPAWN) { return false; }
            if o.mercy > 0.0 && o.hero() { return false; }
            if self.clash.on && (self.clash.a == t || self.clash.b == t) { return false; }
            // Timed parry against another player.
            if o.parry_t > 0.0 && melee && self.valid(a) {
                self.f[t].parry_t = 0.0; self.f[t].counters += 1;
                self.emit(ev::COUNTER, t, a, at, -dir, 1.0, 0.0, mv);
                if self.f[a].ctrl != ctrl::REMOTE { self.release_token(a); let x = &mut self.f[a]; x.enter(st::STUN, 0.8); x.v = -dir * 4.0; x.react = 3.0; }
                else { self.emit(ev::REMOTE_HIT, t, a, at, -dir, 0.0, 9.0, mv); }
                self.f[t].enter(st::FREE, 0.0);
                return false;
            }
            // Duelists and elites defend themselves.
            if o.ai() && attacker_hero && melee && self.ai_defends(t, a, &m) { return false; }
        }

        let raw = self.f[t].raw;
        let mut dmg = if raw { dmg } else { self.scale_taken(t, dmg) };
        let mut blocked = false;
        if o.state == st::GUARD && !forced && !raw && !has_flag(&m, flag::GUARDBREAK) { dmg *= 0.2; blocked = true; }

        if o.ctrl == ctrl::REMOTE {
            // A mirrored player caught mid-parry turns the blow around on the spot.
            if !forced && melee && o.state == st::GUARD && self.valid(a) && r.pvp > 0.0 {
                self.emit(ev::COUNTER, t, a, at, -dir, 1.0, 0.0, mv);
                self.emit(ev::REMOTE_HIT, a, t, at, -dir, 0.0, 9.0, mv);
                let x = &mut self.f[a]; x.enter(st::STUN, 0.8); x.v = -dir * 4.0; x.react = 3.0; x.partner = NONE;
                self.break_combo(a, 3.0);
                return false;
            }
            self.emit(ev::REMOTE_HIT, a, t, at, dir, dmg, if forced { force + 4.0 } else { force }, mv);
            self.f[t].flash = 0.1;
            if melee && self.valid(a) && self.f[a].state != st::FINISHER { self.f[a].freeze = m.hitstop * r.hitstop_scale * if force <= 0.0 { 0.4 } else { 1.0 }; }
            if o.puppet { self.reward(a, t, mv, dmg, at, dir, &m); return true; }
            if !matches!(o.state, st::LAUNCH | st::DOWN | st::TRANSFORM) && (m.hitstun > 0.0 || m.stun > 0.0) && !(td.armor > 0.0 && !forced && !has_flag(&m, flag::GUARDBREAK)) {
                // Show the reaction now; the owner's next samples confirm it.
                let brawl = self.brawler(t);
                let toss = if brawl && melee { self.toss_for(a, t, &m, force) } else { 0.0 };
                let side = self.valid(a) && self.f[a].mirror;
                let x = &mut self.f[t]; x.react = m.react; x.serial += 100000; x.tele_kind = 0; x.tele = 0.0; x.mirror = side; x.last_mv = mv;
                if brawl && has_flag(&m, flag::DAZE) && m.stun > 0.0 && force > 0.0 {
                    x.state = st::STUN; x.t = 0.0; x.dur = m.stun; x.dazed = true; x.net_hold = x.net_hold.max(0.6);
                } else if o.dazed && has_flag(&m, flag::QUICK) {
                    x.state = st::STUN; x.dur = x.dur.max(x.t + r.beatdown_grace + 0.3); x.net_hold = x.net_hold.max(0.5);
                } else {
                    x.state = st::HITSTUN; x.t = 0.0; x.dur = m.hitstun.max(0.3); x.dazed = false;
                    x.net_hold = x.net_hold.max(0.35);
                    if toss > 0.0 {
                        x.ground_born = o.ground_born || o.grounded;
                        self.toss(t, dir, toss, m.toss_time, a);
                        let x = &mut self.f[t]; x.puppet = true; x.serial += 100000; x.net_hold = x.toss_dur + 0.4;
                    }
                }
            }
            self.reward(a, t, mv, dmg, at, dir, &m);
            return true;
        }

        // Armor soaks light hits until poise runs out.
        let armored = !forced && !raw && !has_flag(&m, flag::GUARDBREAK) &&
            ((td.armor > 0.0 && o.poise > 0.0 && o.state != st::STUN) || o.armor_t > 0.0 || (o.state == st::WINDUP && has_flag(&self.mvd(o.mv), flag::ARMOR)));

        if o.ext {
            if !raw { self.emit(ev::REMOTE_HIT, a, t, at, dir, dmg, force, mv); }
        } else {
            let floor = (o.floor_hp * o.max_hp).min(o.hp);
            let mut nh = (o.hp - dmg).max(floor);
            // One blow never fells a healthy hero outside duels between people.
            if nh <= 0.0 && o.hero() && r.last_stand > 0.0 && r.pvp <= 0.0 && o.hp > o.max_hp * 0.25 { nh = 1.0; }
            self.f[t].hp = nh;
            if self.valid(a) { self.f[a].dealt += o.hp - nh; }
        }
        self.f[t].last_by = a; self.f[t].last_mv = mv; self.f[t].flash = 0.1;

        if has_flag(&m, flag::DRAIN) && self.valid(a) {
            let s = (self.f[t].ki).min(15.0); self.f[t].ki -= s; let mx = self.def(a).ki; self.f[a].ki = (self.f[a].ki + s).min(mx);
        }

        if blocked {
            self.f[t].v = dir * 5.0; self.f[t].freeze = 0.04;
            self.emit(ev::BLOCK, a, t, at, dir, dmg, 0.0, mv);
            return true;
        }

        let stop = m.hitstop * r.hitstop_scale * if force <= 0.0 { 0.4 } else { 1.0 } * if self.valid(a) && self.f[a].crit { 1.4 } else { 1.0 };
        if melee && self.valid(a) && self.f[a].state != st::FINISHER { self.f[a].freeze = stop; }
        self.f[t].freeze = stop;

        if self.f[t].hp <= 0.0 {
            self.reward(a, t, mv, dmg, at, dir, &m);
            self.f[t].freeze = stop * r.ko_hitstop;
            if melee && self.valid(a) { self.f[a].freeze = (stop * r.ko_hitstop).min(0.22); }
            let toss = if melee && kind_of(&m) != kind::RUSH { self.toss_for(a, t, &m, 1.0) } else { 0.0 };
            let soft = melee && kind_of(&m) != kind::RUSH && r.toss_cap > 0.0 && self.brawler(t);
            self.f[t].react = m.react; self.f[t].mirror = self.valid(a) && self.f[a].mirror;
            self.knock_out(a, t, dir, m.knock.max(14.0));
            if soft && o.state == st::DOWN && o.grounded {
                let x = &mut self.f[t]; x.p = o.p; x.v = ZERO; x.grounded = true; x.yaw = o.yaw;
                return true;
            }
            if (toss > 0.0 || soft) && self.f[t].state == st::DEAD {
                self.f[t].p = o.p; self.f[t].flying = o.flying; self.f[t].grounded = o.grounded; self.f[t].ground_born = o.ground_born || (!o.flying && self.altitude(t) < 2.0);
                if o.flying && self.f[t].ground_born { self.f[t].ground_born = false; }
                self.toss(t, dir, if toss > 0.0 { toss } else { 2.2 * r.toss_scale.max(0.3) }, m.toss_time, a);
                if o.flying { self.f[t].toss_air = true; }
            }
            return true;
        }

        if armored {
            self.f[t].poise -= dmg.max(4.0);
            if td.armor > 0.0 && self.f[t].poise <= 0.0 && o.poise > 0.0 {
                self.release_token(t); self.end_beam(t);
                let daze = self.valid(a) && self.has(a, slot::BEATDOWN) && self.brawler(t);
                let x = &mut self.f[t]; x.enter(st::STUN, if daze { 2.4 } else { 1.6 }); x.armor_t = 0.0; x.v = dir * 3.0; x.react = m.react; x.dazed = daze;
                self.emit(ev::STUN, a, t, at, dir, 1.0, 0.0, mv);
                self.reward(a, t, mv, dmg, at, dir, &m);
            } else {
                self.f[t].freeze = stop * 0.5;
                self.emit(ev::ARMOR, a, t, at, dir, dmg, 0.0, mv);
                if attacker_hero { self.add_combo(a, 1, mv); self.f[a].score += r.score_hit * 0.5; self.gain(a, &m, 0.5); }
            }
            return true;
        }

        if !(raw && o.ext) { self.reward(a, t, mv, dmg, at, dir, &m); }
        if has_flag(&m, flag::GUARDBREAK) { self.f[t].poise = 0.0; }

        // Light chip from bolts does not interrupt everything.
        let mut toss = if melee { self.toss_for(a, t, &m, force) } else { 0.0 };
        if toss <= 0.0 && force > 0.0 && (has_flag(&m, flag::LAUNCH) || has_flag(&m, flag::LIFT) || has_flag(&m, flag::SLAM)) && self.rooted(t) {
            toss = clamp(m.knock.max(m.lift) * 0.15, 2.0, r.toss_cap * 1.25) * r.toss_scale;
        }
        let hurl = m.toss > 0.0 && toss <= 0.0 && force > 0.0 && r.duel_launch > 0.0 && melee;
        let flinch = m.hitstun > 0.0 || m.stun > 0.0 || force > 0.0 && (has_flag(&m, flag::LAUNCH) || has_flag(&m, flag::SLAM) || m.toss > 0.0);
        if !flinch { return true; }
        if o.ai() {
            let beating = o.dazed && has_flag(&m, flag::QUICK);
            self.f[t].pressure += if beating { 0.3 } else if force > 0.0 { 1.0 } else { 0.4 } + if forced { 1.5 } else { 0.0 };
            // Tenacious foes push through light hits once committed to an attack.
            let committed = matches!(o.state, st::WINDUP | st::LUNGE | st::RUSH | st::BEAM_CHARGE) || (o.state == st::STRIKE && o.phase == 0);
            let heavy = has_flag(&m, flag::LAUNCH) || has_flag(&m, flag::SLAM) || has_flag(&m, flag::LIFT) || has_flag(&m, flag::GUARDBREAK) || m.toss > 0.0;
            if committed && !forced && td.tenacity > 0.0 && (!heavy || o.retaliate) && m.stun <= 0.0 && (o.retaliate || self.rng.chance(td.tenacity)) {
                self.f[t].freeze = stop * 0.5;
                return true;
            }
            if td.breakout > 0.0 && !beating && (self.f[t].pressure >= td.breakout || self.f[t].juggle > 1 || (self.f[t].juggle == 1 && o.state == st::LAUNCH && heavy && o.ctrl == ctrl::DUELIST)) && !forced && self.valid(a) && kind_of(&m) != kind::BEAM {
                self.break_out(t, a);
                return true;
            }
        }
        if o.state == st::VICTIM && !forced { return true; }
        // A hero gathering or firing a beam shrugs off light blows from the crowd.
        if o.hero() && r.pvp <= 0.0 && !forced && matches!(o.state, st::BEAM_CHARGE | st::BEAM) && m.stun <= 0.0
            && !(has_flag(&m, flag::LAUNCH) || has_flag(&m, flag::SLAM) || has_flag(&m, flag::LIFT) || has_flag(&m, flag::UNBLOCKABLE)) { return true; }

        self.release_token(t); self.end_beam(t);
        let side = self.valid(a) && self.f[a].mirror;
        {
            let x = &mut self.f[t];
            x.mirror = side;
            x.hits_taken += 1; x.stun_run += 1; x.react = m.react; x.charge = 0.0; x.guard_t = 0.0; x.ai_chain = 0; x.ki_down = false; x.countered = false;
            x.tele = 0.0; x.tele_kind = 0;
            if x.hero() { x.queued = 0; x.presses = 0; }
        }
        if o.hero() || o.combo > 0 { self.break_combo(t, 3.0); }
        if melee && dir.flat().len() > 0.1 { self.f[t].yaw = yaw_of(-dir); }

        let mass = td.mass.max(0.3);
        let crit = self.valid(a) && self.f[a].crit;
        let mut launch = force > 0.0 && (has_flag(&m, flag::LAUNCH) || has_flag(&m, flag::SLAM) || has_flag(&m, flag::LIFT) || toss > 0.0 || hurl);
        // A long string on one hero ends by throwing them clear.
        let limit = r.escape_after as u32;
        let capped = limit > 0 && (o.hero() || (td.boss > 0.0 && td.breakout <= 0.0)) && self.f[t].stun_run >= limit && force > 0.0;
        // Between players a long string ends the same way on both screens.
        if r.pvp > 0.0 && o.hero() && force <= 0.0 && self.f[t].stun_run > limit + 6 { self.f[t].stun_run = 0; self.f[t].invuln = 0.4; return true; }
        if capped { launch = true; }
        if m.stun > 0.0 && force > 0.0 && !launch {
            let daze = has_flag(&m, flag::DAZE) && self.brawler(t);
            // A stun buys a moment to start the beatdown.
            if daze && attacker_hero && melee && r.beatdown_hold > 0.0 { self.f[a].gap_t = self.f[a].gap_t.max(r.beatdown_hold); }
            let x = &mut self.f[t]; x.enter(st::STUN, m.stun * if td.boss > 0.0 { if daze { 0.8 } else { 0.6 } } else { 1.0 }); x.v = dir * (m.knock / mass); x.poise = 0.0;
            x.dazed = daze; if x.grounded { x.v.y = 0.0; }
            self.emit(ev::STUN, a, t, at, dir, 0.0, if daze { 1.0 } else { 0.0 }, mv);
            return true;
        }
        if launch && toss > 0.0 {
            if m.release as u8 == release::DOWN && forced && !o.flying && self.mvd(mv).pair_len >= 2.0 { return true; }
            self.f[t].ground_born = o.ground_born || o.grounded;
            self.toss(t, dir, toss, m.toss_time, a);
            self.f[t].juggle += 1; self.f[t].react = m.react;
            if capped { self.f[t].stun_run = 0; self.f[t].invuln = 0.5; }
            self.emit(ev::LAUNCHED, a, t, at, dir, toss * 3.0, 1.0, mv);
            return true;
        }
        if launch {
            let base = if hurl { m.toss * r.duel_launch } else { m.knock };
            let mut k = base.max(if capped { 16.0 } else { 0.0 }) * force.min(1.2) / mass.sqrt();
            if crit { k *= 1.15; }
            k = k.min(70.0);
            let mut d = dir;
            let mut v;
            let mut seek = false;
            if has_flag(&m, flag::SLAM) {
                d = (dir.flat().norm_or(o.fwd()) * 0.45 - UP).norm();
                v = d * k.max(30.0);
            } else {
                let led = t == self.dir.rival && self.dir.running && (self.stage().flags as u32) & sflag::LEAD != 0 && self.stage().by > 1.0 && !has_flag(&m, flag::LIFT);
                if led {
                    // In a fight staged among scenery every launch finds a rock.
                    let (aim, far) = self.find_prop(o.p, d, 60.0, -0.2);
                    if far > 0.0 { d = aim; k = k.max((far * 2.6 + 18.0).min(75.0)); v = d * k; seek = true; }
                    else { v = d * k + UP * m.lift; }
                } else {
                    if has_flag(&m, flag::THROUGH) || (force > 0.0 && k > 18.0) { d = self.aim_at_prop(o.p, d, k); }
                    v = d * k + UP * m.lift;
                }
                if o.grounded && v.y < 3.0 { v.y = 3.0 + k * 0.12; }
            }
            self.launch(t, v, 0.6 + k * 0.015, a);
            self.f[t].ground_born = false;
            self.f[t].smash = seek;
            self.f[t].juggle += 1;
            self.f[t].react = m.react;
            if capped { self.f[t].stun_run = 0; self.f[t].invuln = 0.5; }
            self.emit(ev::LAUNCHED, a, t, at, v.norm_or(UP), k, 0.0, mv);
        } else {
            let x = &mut self.f[t];
            let keep_stun = x.state == st::STUN;
            let left = x.dur - x.t;
            if keep_stun && (left > m.hitstun || x.dazed) { x.serial += 1; if x.dazed { x.dur = x.dur.max(x.t + r.beatdown_grace + 0.3); } }
            else if o.state == st::DOWN && o.grounded && melee { x.serial += 1; }
            else { x.enter(st::HITSTUN, m.hitstun.max(0.1) * if o.hero() { 0.8 } else { 1.0 }); }
            let push = if force > 0.0 { m.knock } else { m.knock.min(1.5) };
            x.v = dir * (push / mass);
            if x.grounded { x.v.y = 0.0; }
            if o.hero() && r.mercy_time > 0.0 && !melee { x.mercy = r.mercy_time * 0.5; }
            if o.hero() && self.valid(a) && self.f[a].ctrl == ctrl::CROWD { self.f[t].mercy = r.mercy_time; }
        }
        true
    }

    fn gain(&mut self, a: usize, m: &Move, k: f32) {
        let mx = self.def(a).ki;
        let ticks = m.ticks.max(1.0);
        let f = &mut self.f[a];
        f.ki = (f.ki + m.gain * k / ticks).min(mx);
        if !has_flag(m, flag::ULTIMATE) { f.meter = (f.meter + m.meter * k / ticks).min(100.0); }
    }

    fn reward(&mut self, a: usize, t: usize, mv: usize, dmg: f32, at: V3, dir: V3, m: &Move) {
        let crit = self.valid(a) && self.f[a].crit;
        let heavy = has_flag(m, flag::LAUNCH) || has_flag(m, flag::SLAM) || has_flag(m, flag::LIFT) || m.toss > 0.0 || m.pair_len >= 2.0;
        let w = (if crit { 1.0 } else { 0.0 }) + (if heavy { 2.0 } else { 0.0 });
        self.emit(ev::HIT, a, t, at, dir, dmg, w, mv);
        if !self.valid(a) { return; }
        self.gain(a, m, if crit { 1.5 } else { 1.0 });
        if self.f[a].hero() {
            let r = self.rules;
            let n = if crit && m.ticks <= 1.0 { r.crit_combo.max(1.0) as u32 } else { 1 };
            if has_flag(m, flag::DAZE) && self.f[a].combo == 0 { return; }
            self.add_combo(a, n, mv);
            if crit && self.f[a].fired == 0 { self.f[a].crits += 1; }
            let c = self.f[a].combo as f32;
            self.f[a].score += (r.score_hit + m.score) * (1.0 + c.min(100.0) * 0.1) * if crit { 1.5 } else { 1.0 } / if kind_of(m) == kind::BEAM { 3.0 } else { 1.0 };
        }
        if self.f[t].hero() { self.f[t].meter = (self.f[t].meter + dmg / self.f[t].max_hp.max(1.0) * 60.0).min(100.0); }
    }

    /// Bend a launch toward a breakable prop so bodies go through scenery.
    fn aim_at_prop(&self, p: V3, d: V3, k: f32) -> V3 { self.find_prop(p, d, (k * 1.3).min(60.0), 0.72).0 }
    fn find_prop(&self, p: V3, d: V3, reach: f32, cone: f32) -> (V3, f32) {
        let mut best = d; let mut bc = cone; let mut far = 0.0;
        for pr in &self.props {
            if pr.mask == 0 || pr.def.solid >= 2.0 { continue; }
            if cone < 0.5 && pr.top() - pr.base < 8.0 { continue; }
            let top = pr.top();
            let y = clamp(p.y + d.y * 10.0, pr.base + 1.5, (top - 1.0).max(pr.base + 1.5));
            let c = v3(pr.def.x, y, pr.def.z);
            let to = c - p; let l = to.len();
            if l > reach || l < 2.0 { continue; }
            let n = to * (1.0 / l);
            let mut cs = n.dot(d);
            if cone < 0.5 { cs -= l / reach * 0.5; }
            if cs > bc { bc = cs; best = n; far = l; }
        }
        (best, far)
    }

    pub fn launch(&mut self, t: usize, v: V3, rec: f32, by: usize) {
        let x = &mut self.f[t];
        x.tossing = false; x.ground_born = false;
        x.enter(st::LAUNCH, rec); x.v = v; x.launch_t = 0.0; x.grounded = false; x.flying = false; x.last_by = by; x.boost = 0.0;
        x.p.y += 0.05;
    }

    pub fn knock_out(&mut self, a: usize, t: usize, dir: V3, k: f32) {
        let r = self.rules; let td = self.def(t);
        self.release_token(t); self.end_beam(t);
        // Health is usually spent already; count this fighter as the one falling.
        let hp = self.f[t].hp; if hp <= 0.0 { self.f[t].hp = 1.0; }
        let last = self.is_last_foe(t) || (td.boss > 0.0 && self.dir.running && self.dir.stage + 1 >= self.n_stages && self.remaining() == 0 && self.count_alive(self.f[t].team) <= 1);
        self.f[t].hp = hp;
        let p = self.f[t].p;
        let d = self.aim_at_prop(p, dir, k.max(20.0));
        {
            let x = &mut self.f[t];
            x.hp = 0.0; x.tossing = false; x.partner = NONE; x.enter(st::DEAD, 0.0); x.dead_t = 0.0; x.queued = 0; x.combo = 0; x.launch_t = 0.0; x.charge = 0.0; x.boost = 0.0;
            x.v = d * (k.clamp(10.0, 45.0) / td.mass.max(0.5).sqrt()) + UP * 6.0; x.grounded = false; x.flying = false; x.p.y += 0.1;
            x.tele = 0.0; x.tele_kind = 0; x.aura = 0.0;
            if r.respawn_time > 0.0 && (x.hero() || r.pvp > 0.0) { x.respawn = r.respawn_time; }
        }
        if self.valid(a) && a != t {
            let c = self.f[a].combo as f32;
            self.f[a].kos += 1;
            self.f[a].score += (r.score_ko + td.score) * (1.0 + c.min(100.0) * 0.05);
            self.f[a].meter = (self.f[a].meter + 2.0).min(100.0);
        }
        self.emit(ev::KO, a, t, p, d, k, if last { 1.0 } else { 0.0 }, NONE);
        if last { self.emit(ev::FINAL_BLOW, a, t, p, d, k, 0.0, NONE); }
    }

    pub fn crash(&mut self, i: usize, impact: f32, v: V3) {
        let r = self.rules;
        let sp = v.len().max(impact);
        let m = self.mvd(self.f[i].last_mv);
        let slam = has_flag(&m, flag::SLAM);
        let by = self.f[i].last_by;
        {
            let x = &mut self.f[i];
            x.grounded = true; x.flying = false; x.smash = false;
            x.v = v.flat() * 0.25;
            let down = if x.hero() || self.defs[x.def].breakout > 0.0 { r.down_time * 0.5 } else { r.down_time };
            x.enter(st::DOWN, down);
            if x.hero() { x.invuln = down + 0.3; }
        }
        if slam || sp > r.crash_speed {
            let p = self.f[i].p;
            self.emit(ev::CRASH, i, by, p, UP, sp, 0.0, NONE);
            let rad = if slam { m.crater.max(4.0) } else { (sp * 0.09).min(5.0) };
            self.crater(p, rad, rad * 0.22, by);
            if slam { self.chip(by, i, r.crash_damage); }
        }
    }
    pub fn ground_hit(&mut self, i: usize, impact: f32) {
        let p = self.f[i].p;
        self.emit(ev::CRASH, i, NONE, p, UP, impact, 3.0, NONE);
        if impact > 25.0 { self.crater(p, 3.0, 0.5, NONE); }
    }
}
