//! Opponents: a crowd held in a 3D shell around each hero and rationed by
//! attack tokens, a duelist that fights back one on one, and an autopilot
//! that plays the hero's side for attract mode and tests.
use crate::combat::{has_flag, kind_of};
use crate::defs::*;
use crate::math::*;
use crate::tables::*;
use crate::world::*;

fn ranged(m: &Move) -> bool { matches!(kind_of(m), kind::BLAST | kind::BEAM | kind::RAIN | kind::HEX) }

impl World {
    pub fn release_token(&mut self, i: usize) {
        self.f[i].token = 0; self.f[i].retaliate = false;
        self.f[i].tele = 0.0; self.f[i].tele_kind = 0; self.f[i].guard_t = 0.0;
    }
    fn tokens_on(&self, t: usize, kind: u8) -> f32 { self.f.iter().filter(|f| f.on && f.token == kind && f.target == t).count() as f32 }

    pub fn stage(&self) -> Stage { if self.dir.running && self.dir.stage < self.n_stages { self.stages[self.dir.stage] } else { Stage::default() } }
    pub fn stage_kind(&self) -> u8 { if self.dir.running { self.stage().kind as u8 } else { 255 } }

    fn aggression(&self, i: usize) -> f32 {
        let s = self.stage();
        let d = self.def(i);
        self.rules.aggression.max(0.1) * if d.aggression > 0.0 { d.aggression } else { 1.0 } * if s.aggression > 0.0 { s.aggression } else { 1.0 }
    }

    pub fn think(&mut self, i: usize, dt: f32) {
        let f = self.f[i];
        if f.state != st::FREE { return; }
        let d = self.def(i); let r = self.rules; let sg = self.stage();
        let sflags = sg.flags as u32;
        // Keep a target for a while so crowds split between heroes.
        let mut t = f.target;
        self.f[i].ai_t -= dt;
        if !self.alive(t) || !self.foes(i, t) || (self.f[i].ai_t <= 0.0 && f.ctrl == ctrl::CROWD) {
            self.f[i].ai_t = self.rng.range(2.0, 4.0);
            let mut best = NONE; let mut bs = f32::MAX;
            for j in 0..MAX_FIGHTERS {
                if !self.f[j].alive() || !self.foes(i, j) { continue; }
                let crowd = self.f.iter().filter(|o| o.on && o.ai() && o.target == j && o.alive()).count() as f32;
                let s = self.f[j].p.dist(f.p) + crowd * 6.0 - if j == t { 8.0 } else { 0.0 };
                if s < bs { bs = s; best = j; }
            }
            t = best; self.f[i].target = t;
        }
        if t == NONE || self.dir.outcome != 0 || sflags & sflag::PASSIVE != 0 {
            self.locomote(i, ZERO, d.speed, dt); return;
        }
        let o = self.f[t];
        let to = o.p - f.p; let dist = to.len();
        if f.ctrl == ctrl::CROWD && r.ring_max > 0.0 && d.boss < 2.0 { self.crowd(i, t, dt); return; }

        // Time spent inside the target's view.
        let cam = v3(o.inp.cx, o.inp.cy, o.inp.cz);
        let visible = cam.len2() < 0.1 || cam.norm().dot(-to.norm()) > 0.45;
        self.f[i].seen = if visible { f.seen + dt } else { 0.0 };

        let duel = f.ctrl == ctrl::DUELIST;
        let role = d.role as u8;
        let mut ring = if d.prefer_range > 0.0 { d.prefer_range } else { r.ring_radius };
        if !duel && (role == role::BLASTER) && d.prefer_range <= 0.0 { ring = r.ring_radius * 2.2; }
        if sflags & sflag::BARRAGE != 0 && duel { ring = ring.max(26.0); }
        if o.flying && !duel { ring *= 1.35; }

        // Drift around the shell.
        let cur = (-to).flat();
        let ang = if cur.len() > 0.5 { yaw_of(cur) } else { f.orbit };
        if self.rng.chance(dt * 0.4) { self.f[i].orbit_dir = -f.orbit_dir; self.f[i].alt = self.rng.range(-1.0, 1.0); }
        let lead = ang + f.orbit_dir * r.ring_spin * 1.5;
        let mut goal = o.p + from_yaw(lead) * ring;
        let can_fly = d.can_fly > 0.0;
        let target_alt = self.altitude(t);
        let mut want_air = can_fly && (o.flying || target_alt > 2.0);
        if can_fly && sflags & sflag::AIRBORNE != 0 { want_air = true; }
        if sflags & sflag::GROUNDED != 0 && target_alt < 6.0 { want_air = false; }
        let g = self.terrain.ground(goal.x, goal.z) + d.height * 0.5;
        if want_air {
            let spread = if duel { r.ring_height * 0.6 } else { r.ring_height };
            goal.y = o.p.y + f.alt * spread + d.prefer_alt;
            if sflags & sflag::AIRBORNE != 0 { goal.y = goal.y.max(g + 25.0); }
            goal.y = goal.y.max(g + r.hover_min);
        } else { goal.y = g; }
        if sflags & sflag::LEAD != 0 && i == self.dir.rival && can_fly {
            // Hold the fight around the stage's mark.
            let m = self.dir.anchor; let leash = crate::director::lead_radius(&sg);
            let off = (goal - m).flat();
            if off.len() > leash { let c = m + off.norm() * leash; goal.x = c.x; goal.z = c.z; }
            let gg = self.terrain.ground(goal.x, goal.z) + d.height * 0.5;
            if sg.by > 1.0 {
                goal.y = (gg + sg.by + f.alt * r.ring_height + clamp(o.p.y - gg - sg.by, -6.0, 6.0) * 0.5).max(gg + r.hover_min);
                want_air = true;
            } else { goal.y = gg; want_air = false; }
        }
        self.f[i].goal = goal;

        let mut mv = goal - f.p;
        if !want_air && f.flying { mv.y = (g - f.p.y).min(-1.0) - 2.0; }
        if want_air && !f.flying { self.f[i].flying = true; self.f[i].grounded = false; self.f[i].v.y = r.takeoff_speed; }
        if !self.f[i].flying { mv.y = 0.0; }
        let far = mv.len();
        let base = if self.f[i].flying { d.fly_speed } else { d.speed } * self.speed_mult(i);
        let urgency = clamp(far / 4.0, 0.0, 1.0);
        let sp = base * if far > 30.0 { r.boost_mult.max(1.0) * 1.2 } else if far > 8.0 { 1.3 } else { 0.6 };
        self.f[i].boost += ((if far > 30.0 { 1.0 } else { 0.0 }) - f.boost) * damp(4.0, dt);
        self.locomote(i, mv.norm() * urgency, sp, dt);
        self.face(i, o.p, 8.0, dt);

        // Very far stragglers blink back into the fight.
        if dist > 140.0 && can_fly && f.t > 1.0 {
            let from = f.p; self.f[i].p = o.p + (from - o.p).norm() * 40.0; self.confine(i);
            let np = self.f[i].p; self.emit(ev::VANISH, i, t, from, np - from, 0.0, 0.0, NONE);
            return;
        }

        if f.ai_cd > 0.0 || self.dir.intro > 0.0 { return; }
        if matches!(o.state, st::HELD | st::TRANSFORM | st::FINISHER | st::SPAWN | st::DOWN | st::DEAD) { return; }
        if self.clash.on { return; }

        // Duelists sometimes recharge when drained.
        if duel && f.ki < d.ki * 0.2 && dist > 15.0 && self.rng.chance(0.5) {
            self.f[i].enter(st::CHARGE, 1.4); self.f[i].ai_cd = 1.0; self.ev(ev::CHARGE, i, 1.0); return;
        }
        if duel && self.can_transform(i) { self.start_transform(i); return; }

        let mvid = self.choose(i, t, dist);
        if mvid == NONE { self.f[i].ai_cd = 0.3; self.f[i].retaliate = false; return; }
        let m = self.moves[mvid];
        let tk = if ranged(&m) { 2 } else { 1 };
        if !duel && !has_flag(&m, flag::NO_TOKEN) {
            if self.f[t].gap_t > 0.0 || self.dir.gap > 0.0 { return; }
            let mut cap = if tk == 1 { if sg.tokens > 0.0 { sg.tokens } else { r.melee_tokens } } else { r.ranged_tokens };
            if o.hp < o.max_hp * 0.3 { cap = (cap - r.low_hp_relief).max(1.0); }
            if self.tokens_on(t, tk) >= cap { return; }
            if self.f[i].seen < r.offscreen_delay && f.ai_cd > -1.2 { return; }
            self.f[i].token = tk;
            let gap = (r.attack_gap + self.rng.range(0.0, r.attack_gap_var)) / self.aggression(i);
            self.f[t].gap_t = gap;
        }
        self.f[i].ai_chain = if duel { (d.chain as u32).saturating_sub(1) } else { 0 };
        if duel && d.chain > 1.0 { self.f[i].ai_chain = 1 + self.rng.pick(d.chain as usize - 1) as u32; }
        self.windup(i, mvid, t, if f.retaliate { 0.9 } else { 1.0 });
    }

    /// A member of the crowd: holds a place in a loose ring around the hero,
    /// shuffles only when pushed out of it, and attacks when the director allows.
    fn crowd(&mut self, i: usize, t: usize, dt: f32) {
        let f = self.f[i]; let o = self.f[t];
        let d = self.def(i); let r = self.rules; let sg = self.stage();
        let sflags = sg.flags as u32;
        let to = o.p - f.p; let dist = to.len();
        let cam = v3(o.inp.cx, 0.0, o.inp.cz);
        let visible = cam.len2() < 0.1 || cam.norm().dot(-to.flat().norm()) > 0.2;
        self.f[i].seen = if visible { f.seen + dt } else { 0.0 };

        // Held in place by an incoming blow or a vault overhead.
        if self.claimed(i) || f.duck > 0.0 { self.locomote(i, ZERO, d.speed, dt); return; }
        self.f[i].claim = NONE;

        let can_fly = d.can_fly > 0.0;
        let target_alt = self.altitude(t);
        // Follow a hero who has really taken off; a hop is not enough.
        let hero_up = o.flying && !o.lifted && if f.flying { target_alt > 0.8 || o.v.y > 1.0 } else { target_alt > 2.5 };
        let mut want_air = can_fly && hero_up;
        if can_fly && sflags & sflag::AIRBORNE != 0 { want_air = true; }
        if sflags & sflag::GROUNDED != 0 && target_alt < 6.0 { want_air = false; }
        // A hero knocked briefly off the floor does not lift the whole crowd.
        if want_air && !f.flying && !o.flying && sflags & sflag::AIRBORNE == 0 { want_air = false; }

        let role = d.role as u8;
        let scale = if want_air { r.reach_air_mult.max(1.0) * 0.75 } else { 1.0 };
        let (mut lo, mut hi) = (r.ring_min * scale, r.ring_max * scale);
        if d.prefer_range > 0.0 { lo = d.prefer_range * 0.8; hi = d.prefer_range * 1.2; }
        else if role == role::BLASTER { lo = hi; hi *= 1.5; }
        // Give a takedown or a beatdown room.
        let show = (o.paired == 1 && o.state == st::FINISHER) || o.beat > 0;
        if show { lo = lo.max(r.ring_min * scale + 0.8); hi = hi.max(lo + 1.5); }
        // Bigger crowds stand deeper.
        let mates = self.f.iter().filter(|x| x.alive() && x.ctrl == ctrl::CROWD && x.target == t).count() as f32;
        hi += (mates - 6.0).max(0.0) * 0.12;
        let home = lerp(lo, hi, f.ring);

        let off = (-to).flat(); let hd = off.len();
        let out = off.norm_or(from_yaw(f.orbit));
        let g = self.terrain.ground(f.p.x, f.p.z) + d.height * 0.5;
        let mut want_y = g;
        if want_air {
            want_y = o.p.y + f.alt * r.crowd_air_spread + d.prefer_alt * 0.5;
            if sflags & sflag::AIRBORNE != 0 { want_y = want_y.max(g + 18.0); }
            want_y = want_y.max(g + r.hover_min);
        }
        if want_air && !f.flying { self.f[i].flying = true; self.f[i].grounded = false; self.f[i].v.y = r.takeoff_speed * 0.6; self.f[i].stepping = false; }

        // Neighbours standing too close make one of them move.
        let mut squeezed = false;
        for j in 0..MAX_FIGHTERS {
            if j == i || !self.f[j].alive() || self.f[j].team != f.team || matches!(self.f[j].state, st::DOWN | st::LAUNCH) { continue; }
            let sep = (f.p - self.f[j].p).flat(); let l = sep.len();
            let room = r.ring_spacing * scale + (self.radius(i) + self.radius(j) - 0.8).max(0.0);
            if l < room && (f.p.y - self.f[j].p.y).abs() < 2.5 {
                if l < room * 0.7 && (i > j || self.f[j].state != st::FREE) { squeezed = true; }
            }
        }

        self.f[i].shuffle_t -= dt;
        let outside = hd < lo - if show { 0.2 } else { r.ring_slack } || hd > hi + r.ring_slack;
        // Keep the wedge between the hero and the camera mostly clear.
        let camf = cam.flat().norm();
        let seen_by = o.ctrl == ctrl::PLAYER && cam.len2() > 0.1 && !want_air;
        let back = yaw_of(-camf);
        let wedge = if show { 0.9 } else { 0.5 };
        let blocking = seen_by && hd < 7.0 && wrap(yaw_of(out) - back).abs() < wedge * 0.8 && f.t > 0.8;
        let busy = matches!(o.state, st::LUNGE) && o.travel > 1.5;
        let stale = f.stepping && {
            let l = (f.spot - o.p).flat().len();
            l > hi + r.ring_slack * 2.0 || l < lo - if show { 0.2 } else { r.ring_slack }
        };
        let idle_shift = !f.stepping && self.f[i].shuffle_t <= 0.0 && r.shuffle_every > 0.0;
        if stale || (!f.stepping && ((outside && !(busy && hd < hi * 1.8)) || (squeezed && f.t > 0.4) || idle_shift || blocking)) {
            let mut ang = yaw_of(out);
            if idle_shift { ang += f.orbit_dir * r.ring_spin; if self.rng.chance(0.3) { self.f[i].orbit_dir = -f.orbit_dir; } }
            let rad = if outside || idle_shift || stale { home } else { clamp(hd, lo, hi) };
            let spot = self.ring_spot(i, t, ang, rad, hi, if seen_by { Some((back, wedge)) } else { None });
            self.f[i].spot = spot; self.f[i].stepping = true;
            self.f[i].shuffle_t = r.shuffle_every * self.rng.range(0.6, 1.6);
        }
        let mut goal = if self.f[i].stepping { self.f[i].spot } else { f.p };
        goal.y = if want_air { want_y } else { self.terrain.ground(goal.x, goal.z) + d.height * 0.5 };
        self.f[i].goal = goal;
        let mut mv = goal - f.p;
        let flat_far = mv.flat().len();
        if self.f[i].stepping && flat_far < 0.25 { self.f[i].stepping = false; mv.x = 0.0; mv.z = 0.0; }
        if !want_air && f.flying { mv.y = (g - f.p.y).min(-1.0) - 4.0; }
        if !self.f[i].flying { mv.y = 0.0; }
        else if (mv.y).abs() < 0.4 && want_air { mv.y = 0.0; }
        let far = mv.len();
        let base = if self.f[i].flying { d.fly_speed } else { d.speed } * self.speed_mult(i);
        let sp = if far > 30.0 { base * r.boost_mult.max(1.0) * 1.2 }
            else if far > 5.0 { base * if mates <= 3.0 { 1.6 } else { 1.25 } }
            else if self.f[i].flying && !want_air { base }
            else if far > 2.2 { base * 0.8 }
            else if hd > hi + r.ring_slack { (base * 0.55).max(r.shuffle_speed) }
            else { (r.shuffle_speed * if self.f[i].flying { 2.0 } else { 1.0 }).min(base) };
        self.f[i].boost += ((if far > 30.0 { 1.0 } else { 0.0 }) - f.boost) * damp(4.0, dt);
        self.locomote(i, mv.norm() * clamp(far / 0.6, 0.0, 1.0), sp, dt);
        self.face(i, o.p, 6.0, dt);

        if dist > 140.0 && can_fly && f.t > 1.0 {
            let from = f.p; self.f[i].p = o.p + (from - o.p).norm() * 40.0; self.confine(i);
            let np = self.f[i].p; self.emit(ev::VANISH, i, t, from, np - from, 0.0, 0.0, NONE);
            return;
        }

        // ---- attacking
        if f.ai_cd > 0.0 || self.dir.intro > 0.0 || self.clash.on { return; }
        if matches!(o.state, st::HELD | st::TRANSFORM | st::FINISHER | st::SPAWN | st::DOWN | st::DEAD) || o.paired == 1 { return; }
        if self.f[t].gap_t > 0.0 || self.dir.gap > 0.0 { return; }
        if self.f[i].seen < r.offscreen_delay && f.ai_cd > -1.5 { return; }
        let engage = r.engage_range * scale;
        let mvid = self.choose(i, t, dist);
        if mvid == NONE { self.f[i].ai_cd = 0.3; return; }
        let m = self.moves[mvid];
        let melee = kind_of(&m) == kind::MELEE && !has_flag(&m, flag::VANISH);
        if melee && engage > 0.0 && dist > engage.max(if d.prefer_range > 0.0 { 0.0 } else { hi + 1.0 }) { return; }
        let tk = if ranged(&m) { 2 } else { 1 };
        if !has_flag(&m, flag::NO_TOKEN) {
            let mut cap = if tk == 1 { if sg.tokens > 0.0 { sg.tokens } else { r.melee_tokens } } else { r.ranged_tokens };
            if o.hp < o.max_hp * 0.3 { cap = (cap - r.low_hp_relief).max(1.0); }
            if self.tokens_on(t, tk) >= cap { return; }
            // Spread the choice over the ring instead of always the lowest index.
            if self.rng.chance(0.8) && f.ai_cd > -3.0 { return; }
            self.f[i].token = tk;
            let mut gap = (r.attack_gap + self.rng.range(0.0, r.attack_gap_var)) / self.aggression(i);
            if o.combo == 0 && r.idle_pressure > 0.0 { gap *= r.idle_pressure; }
            self.f[t].gap_t = gap;
            // Now and then a second attacker comes from the other side.
            if melee && !has_flag(&m, flag::UNBLOCKABLE) && self.tokens_on(t, 1) < cap && self.rng.chance(r.pair_chance) {
                let mut best = NONE; let mut bs = 0.3;
                for j in 0..MAX_FIGHTERS {
                    let x = self.f[j];
                    if j == i || !x.alive() || x.ctrl != ctrl::CROWD || x.state != st::FREE || x.target != t || x.flying != self.f[i].flying || self.claimed(j) || self.def(j).boss > 0.0 { continue; }
                    let dj = x.p - o.p; if dj.len() > engage.max(hi + 1.0) { continue; }
                    let s = -dj.flat().norm().dot(out);
                    if s > bs { bs = s; best = j; }
                }
                if best != NONE {
                    let dj = self.f[best].p.dist(o.p);
                    let m2 = self.choose(best, t, dj);
                    if m2 != NONE && kind_of(&self.moves[m2]) == kind::MELEE && !has_flag(&self.moves[m2], flag::UNBLOCKABLE) && !has_flag(&self.moves[m2], flag::VANISH) {
                        self.f[best].token = 1; self.f[best].ai_chain = 0;
                        self.windup(i, mvid, t, 1.15);
                        self.windup(best, m2, t, 1.0);
                        let dur = self.f[i].dur; self.f[best].dur = dur; self.f[best].tele = self.f[i].tele;
                        self.f[i].ai_chain = 0;
                        return;
                    }
                }
            }
        }
        self.f[i].ai_chain = 0;
        self.windup(i, mvid, t, 1.0);
    }

    /// The nearest free place on the ring around `t`, so the crowd spreads
    /// out instead of bunching on one side.
    fn ring_spot(&self, i: usize, t: usize, ang: f32, rad: f32, hi: f32, wedge: Option<(f32, f32)>) -> V3 {
        let o = self.f[t].p; let team = self.f[i].team;
        let mut taken = [(0.0f32, 0.0f32); MAX_FIGHTERS]; let mut n = 0;
        for j in 0..MAX_FIGHTERS {
            let x = &self.f[j];
            if j == i || !x.alive() || x.team != team || matches!(x.state, st::DOWN | st::LAUNCH | st::GETUP | st::VICTIM) { continue; }
            let at = (if x.stepping { x.spot } else if x.state == st::SPAWN { x.goal } else { x.p }) - o;
            let l = at.flat().len();
            if l > hi * 1.8 { continue; }
            taken[n] = (yaw_of(at), l); n += 1;
        }
        let open = core::f32::consts::TAU - wedge.map_or(0.0, |w| w.1 * 2.0);
        let share = (open / (n as f32 + 1.0).max(4.0)).min(1.2) * 0.85;
        let mut best = ang; let mut bs = f32::MAX;
        for k in 0..17 {
            let step = ((k + 1) / 2) as f32 * 0.16 * if (k % 2 == 0) == (i % 2 == 0) { 1.0 } else { -1.0 };
            let a = ang + step;
            let mut s = step.abs() * 0.6;
            if let Some((back, w)) = wedge { let side = wrap(a - back).abs(); if side < w { s += 3.0 + (w - side) * 4.0; } }
            for &(b, l) in &taken[..n] {
                let da = wrap(a - b).abs();
                // Someone standing well behind or in front crowds less.
                let depth = 1.0 - clamp(((l - rad).abs() - 1.2) / 2.0, 0.0, 0.6);
                if da < share { s += (share - da) / share * 2.5 * depth; }
            }
            if s < bs { bs = s; best = a; }
        }
        o + from_yaw(best) * rad
    }

    /// Slip out of a long string and answer at once.
    pub fn break_out(&mut self, t: usize, a: usize) {
        self.release_token(t); self.end_beam(t);
        let d = self.def(t);
        {
            let x = &mut self.f[t];
            x.pressure = 0.0; x.juggle = 0; x.stun_run = 0; x.freeze = 0.0; x.enter(st::FREE, 0.0); x.v = ZERO; x.target = a; x.retaliate = true; x.invuln = 0.45; x.ai_cd = 0.0;
            if !x.grounded && d.can_fly > 0.0 { x.flying = true; }
        }
        let p = self.f[t].p;
        self.emit(ev::ESCAPE, t, a, p, UP, 1.0, 0.0, NONE);
        if d.can_fly > 0.0 || d.vanish_chance > 0.0 { self.vanish_behind(t, a); }
        let away = (self.f[a].p - self.f[t].p).norm_or(UP);
        if self.f[a].state == st::STRIKE || self.f[a].state == st::LUNGE { self.f[a].enter(st::FREE, 0.0); self.f[a].v = away * 6.0; self.f[a].queued = 0; }
    }

    fn choose(&mut self, i: usize, t: usize, dist: f32) -> usize {
        let f = self.f[i];
        let sflags = self.stage().flags as u32;
        let n = self.sets[f.def].slots[slot::AI as usize].len();
        let mut total = 0.0; let mut pick = NONE;
        for k in 0..n {
            let mv = self.sets[f.def].slots[slot::AI as usize][k] as usize;
            let m = self.moves[mv];
            if m.cost > f.ki || !self.cooldown_ready(i, mv) { continue; }
            let max = if m.max_range > 0.0 { m.max_range } else if ranged(&m) { 90.0 } else if kind_of(&m) == kind::BURST { m.radius } else { 22.0 };
            if dist > max || dist < m.min_range { continue; }
            if m.below_hp > 0.0 && f.hp / f.max_hp > m.below_hp { continue; }
            if kind_of(&m) == kind::BEAM && m.cooldown <= 0.0 && (dist < 12.0 || self.f[i].cool[7] > 0.0) { continue; }
            let retal = f.retaliate && f.ctrl == ctrl::DUELIST;
            if kind_of(&m) == kind::HEX && self.f[t].helpless() { continue; }
            let mut w = if m.weight > 0.0 { m.weight } else { 1.0 };
            if sflags & sflag::BARRAGE != 0 { w *= if ranged(&m) { 5.0 } else { 0.4 }; }
            if mv == f.mv { w *= 0.5; }
            // Breaking free of a string, a duelist often answers with something that must be dodged.
            if retal && (has_flag(&m, flag::UNBLOCKABLE) || kind_of(&m) == kind::BURST) { w *= 4.0; }
            total += w;
            if self.rng.f() * total < w { pick = mv; }
        }
        pick
    }

    pub fn windup(&mut self, i: usize, mv: usize, t: usize, scale: f32) {
        let m = self.moves[mv]; let r = self.rules;
        self.set_cooldown(i, mv);
        if kind_of(&m) == kind::BEAM && m.cooldown <= 0.0 { self.f[i].cool_mv[7] = mv as u16; self.f[i].cool[7] = 8.0; }
        if has_flag(&m, flag::VANISH) { self.vanish_behind(i, t); }
        let base = if m.windup > 0.0 { m.windup } else { 0.6 };
        let mut dur = base * r.telegraph_scale.max(0.3) * scale;
        if r.generous_counter > 0.0 { dur *= 1.35; }
        let unblock = has_flag(&m, flag::UNBLOCKABLE) || matches!(kind_of(&m), kind::BEAM | kind::BURST | kind::HEX | kind::RAIN);
        let f = &mut self.f[i];
        f.enter(st::WINDUP, dur.max(0.2)); f.attack_id += 1; f.act = f.act.wrapping_add(1); f.lead = dur; f.travel = 0.0; f.turn = 0.0; f.mv = mv; f.anim = m.anim; f.target = t; f.countered = false; f.guard_t = 0.0;
        f.tele_kind = if unblock { 2 } else if ranged(&m) { 3 } else { 1 };
        f.tele = dur + m.startup; f.v = f.v * 0.2;
        let (p, tk, tele) = (f.p, f.tele_kind, f.tele);
        let d = (self.f[t].p - p).norm_or(UP);
        self.emit(ev::TELEGRAPH, i, t, p, d, tele, tk as f32, mv);
    }

    pub fn finish_ai_move(&mut self, i: usize) {
        let f = self.f[i]; let d = self.def(i);
        let m = self.mvd(f.mv);
        self.release_token(i); self.f[i].juggle = 0;
        self.f[i].enter(st::FREE, 0.0);
        let t = f.target;
        if f.ai_chain > 0 && kind_of(&m) == kind::MELEE && self.alive(t) && self.f[t].p.dist(f.p) < 8.0 && !matches!(self.f[t].state, st::LAUNCH | st::DOWN) {
            self.f[i].ai_chain -= 1;
            // Follow-ups come quicker; the last one is a launcher when available.
            let n = self.sets[f.def].slots[slot::AI as usize].len();
            let mut pick = NONE; let mut seen = 0.0;
            for k in 0..n {
                let mv = self.sets[f.def].slots[slot::AI as usize][k] as usize; let c = self.moves[mv];
                if kind_of(&c) != kind::MELEE || has_flag(&c, flag::VANISH) || c.cost > f.ki { continue; }
                let fin = has_flag(&c, flag::LAUNCH) || has_flag(&c, flag::SLAM);
                let w = if (self.f[i].ai_chain == 0) == fin { 3.0 } else { 0.5 };
                seen += w; if self.rng.f() * seen < w { pick = mv; }
            }
            if pick != NONE { self.f[i].retaliate = f.retaliate; self.windup(i, pick, t, 0.75); return; }
        }
        self.f[i].ai_chain = 0;
        let gap = if d.ai_gap > 0.0 { d.ai_gap } else { 1.5 };
        let ag = self.aggression(i);
        self.f[i].ai_cd = gap * self.rng.range(0.7, 1.3) / ag;
    }

    /// Returns true when the defender avoided the blow entirely.
    pub fn ai_defends(&mut self, t: usize, a: usize, m: &Move) -> bool {
        let o = self.f[t]; let d = self.def(t);
        if o.state != st::FREE && o.state != st::CHARGE { return false; }
        if has_flag(m, flag::DAZE) { return false; }
        if d.guard_chance + d.evade_chance + d.counter_chance + d.vanish_chance <= 0.0 { return false; }
        let ag = clamp(self.aggression(t), 0.5, 1.6);
        // Repeated pressure on the same foe invites an answer.
        let pressure = 1.0 + (self.f[a].same_target as f32 * 0.15).min(1.0);
        let roll = self.rng.f();
        let mut acc = d.counter_chance * ag;
        let dir = (o.p - self.f[a].p).norm_or(UP);
        if roll < acc && !has_flag(m, flag::UNBLOCKABLE) {
            let mv = self.pick_or(t, slot::COUNTER, slot::AI, o.serial);
            if mv != NONE && kind_of(&self.moves[mv]) != kind::BEAM {
                self.emit(ev::BLOCK, a, t, o.p, dir, 0.0, 1.0, NONE);
                self.f[a].enter(st::HITSTUN, 0.25); self.f[a].react = 3.0;
                self.windup(t, mv, a, 0.75);
                return true;
            }
        }
        acc += (d.evade_chance + d.vanish_chance) * ag * pressure;
        if roll < acc {
            if d.vanish_chance > 0.0 && self.rng.chance(d.vanish_chance / (d.vanish_chance + d.evade_chance)) {
                self.vanish_behind(t, a);
                self.f[t].invuln = 0.3; self.f[t].ai_cd = 0.0; self.f[t].target = a;
                self.f[a].enter(st::WHIFF, 0.2);
            } else {
                let side = dir.cross(UP).norm_or(v3(1.0, 0.0, 0.0)) * if self.rng.chance(0.5) { 1.0 } else { -1.0 };
                let r = self.rules;
                let x = &mut self.f[t]; x.enter(st::EVADE, r.evade_time); x.dir = side; x.invuln = r.evade_iframes; x.from = x.p; x.ai_cd = x.ai_cd.min(0.3);
                self.emit(ev::EVADE, t, a, o.p, side, 0.0, 0.0, NONE);
            }
            return true;
        }
        acc += d.guard_chance * pressure;
        if roll < acc && !has_flag(m, flag::GUARDBREAK) {
            let x = &mut self.f[t]; x.enter(st::GUARD, 0.5); x.yaw = yaw_of(-dir);
        }
        false
    }

    // ---------- autopilot ----------
    pub fn autopilot(&mut self, i: usize, dt: f32) {
        let f = self.f[i]; let r = self.rules; let d = self.def(i);
        let mut inp = Input { aim: -1.0, ..Input::default() };
        let mut press = 0u32; let mut held = 0u32;
        let skill = if r.auto_skill > 0.0 { r.auto_skill } else { 0.85 };
        self.f[i].ai_t -= dt;
        let mut t = if self.alive(f.target) && self.foes(i, f.target) { f.target } else { self.nearest_foe(i) };
        if t != NONE && !self.targetable(i, t) && f.state != st::FINISHER {
            let alt = self.select(i, ZERO, 200.0); if alt != NONE { t = alt; }
        }
        let sk = self.stage_kind();
        if t != NONE {
            let to = self.f[t].p - f.p; let dist = to.len(); let dn = to.norm_or(f.fwd());
            inp.cx = dn.x; inp.cy = dn.y; inp.cz = dn.z;
            if self.count_foes(f.team) == 1 { inp.aim = t as f32; }
            let mut mv = ZERO;
            if sk == stage::PURSUIT {
                inp.mx = dn.x; inp.my = dn.y; inp.mz = dn.z; inp.held = btn::BOOST as f32;
                self.f[i].inp = inp; return;
            }
            if self.clash.on && (self.clash.a == i || self.clash.b == i) {
                held |= btn::STRIKE;
                if self.tick % 8 == 0 { press |= btn::STRIKE; }
            } else if sk == stage::STANDOFF || sk == stage::CRATER {
                if sk == stage::STANDOFF && self.dir.beat >= 1 && self.dir.beat_t > 1.0 { held |= btn::CHARGE; }
                if sk == stage::CRATER && self.tick % 20 == 0 { press |= btn::COUNTER; }
            } else if f.alive() && (self.targetable(i, t) || f.state == st::BEAM_CHARGE) {
                let threat = self.incoming(i, false);
                let react = f.auto_key;
                if threat != NONE {
                    let o = self.f[threat];
                    let key = (o.uid << 16) ^ (o.attack_id & 0xffff) ^ 0x8000_0000;
                    if react != key && o.tele < 0.36 && !(f.paired == 1 && f.phase == 1) {
                        if o.state == st::WINDUP || o.state == st::LUNGE || o.state == st::RUSH || o.state == st::STRIKE {
                            self.f[i].auto_key = key;
                            if self.rng.chance(skill) {
                                press |= match o.tele_kind { 1 => btn::COUNTER, 3 => if self.rng.chance(0.5) { btn::EVADE } else { 0 }, _ => btn::EVADE };
                            }
                        }
                    }
                }
                // Sidestep bolts now and then.
                if press == 0 && f.state == st::FREE && self.tick % 10 == 0 {
                    for p in &self.projs { if p.on && p.team != f.team && p.target == i && p.p.dist(f.p) < 9.0 { if self.rng.chance(0.35) { press |= btn::EVADE; } break; } }
                }
                if f.helpless() && f.stun_run >= 3 && f.ki > r.escape_cost && self.tick % 15 == 0 { press |= btn::EVADE; }

                let reach = self.reach(i);
                if dist > reach * 0.9 {
                    mv = dn; if dist > 25.0 { held |= btn::BOOST; }
                    if !f.flying && d.can_fly > 0.0 && to.y > 3.0 { mv.y = 1.0; }
                }
                if f.ki_down || (f.charge > 0.0 && f.state == st::BEAM_CHARGE) { if f.ki_hold < r.beam_hold + 0.05 && f.state != st::BEAM_CHARGE { held |= btn::KI; } }
                let brawl = self.brawler(t) && r.flow_heavy > 0.0;
                let ready = match f.state { st::FREE => true, st::STRIKE => f.phase >= 1 && f.t >= self.chain_at(i) - 0.06, st::LUNGE => false, st::EVADE => f.t > f.dur * 0.8, _ => true };
                if brawl && dist <= reach * 0.9 { mv = ZERO; }
                if brawl && dist > reach * 0.9 && dist < r.chase_range * 0.9 && !self.f[t].tossing { mv = ZERO; }
                if brawl && f.beat > 0 && self.can_beat(i, f.beat_on) {
                    if press == 0 && ready && f.queued == 0 { press |= btn::STRIKE; mv = ZERO; self.f[i].ai_t = 0.1; }
                } else if self.f[i].ai_t <= 0.0 && press == 0 && (!brawl || (ready && f.queued == 0)) {
                    self.f[i].ai_t = if brawl { self.rng.range(0.1, 0.3) + (1.0 - skill) * 0.8 } else { self.rng.range(0.18, 0.34) * (1.6 - skill * 0.7) };
                    let beam = self.pick(i, slot::BEAM, 0);
                    let od = self.def(t);
                    if self.can_transform(i) && f.state == st::FREE { held |= btn::CHARGE; }
                    else if self.finisher_ready(i) && dist < (if brawl { reach } else { 40.0 }) && self.rng.chance(if brawl { 0.25 } else { 0.5 }) { press |= btn::SPECIAL; }
                    else if beam != NONE && f.ki >= self.moves[beam].cost + 10.0 && dist > 14.0 && dist < 90.0 && self.rng.chance(0.12) { press |= btn::KI; held |= btn::KI; }
                    else if od.armor > 0.0 && self.f[t].poise > 0.0 && (self.has(i, slot::SMASH) || self.has(i, slot::STUN)) && dist < reach { press |= btn::HEAVY; mv = dn; }
                    else if brawl {
                        // Work across the crowd, favouring a change of direction.
                        let mut pick = NONE; let mut bs = f32::MAX;
                        let lim = if dist < reach { reach } else { r.chase_range * 0.9 };
                        for j in 0..MAX_FIGHTERS {
                            if !self.targetable(i, j) { continue; }
                            let dj = self.f[j].p - f.p; let l = dj.len(); if l > lim { continue; }
                            let mut s = l * 0.25 + self.rng.f() * 2.0 + dj.flat().norm().dot(f.fwd()) * 0.8;
                            if matches!(self.f[j].state, st::DOWN | st::GETUP) { s += 5.0; }
                            if self.f[j].state == st::LAUNCH { s += 8.0; }
                            if j == f.last_target { s += 2.0; }
                            if self.f[j].dazed { s -= 5.0; }
                            if s < bs { bs = s; pick = j; }
                        }
                        if pick != NONE && !(self.f[pick].tossing) {
                            mv = (self.f[pick].p - f.p).norm_or(dn);
                            let roll = self.rng.f();
                            if self.has(i, slot::STUN) && f.combo >= 4 && roll < 0.07 && !self.f[pick].dazed { press |= btn::HEAVY; }
                            else if roll > 0.95 && self.f[pick].p.dist(f.p) < r.vault_range && f.state == st::FREE { press |= btn::EVADE; self.f[i].auto_key = 1; }
                            else { press |= btn::STRIKE; }
                        } else if pick == NONE && f.ki > 30.0 && self.rng.chance(0.2) && dist < 80.0 && dist > 20.0 { press |= btn::KI; }
                    }
                    else if dist < reach * 1.1 || (inp.aim >= 0.0 && dist < 120.0) {
                        // Wander between targets like a player working a crowd.
                        let mut pick = t;
                        if inp.aim < 0.0 && self.rng.chance(0.45) {
                            let a = self.rng.range(0.0, 6.283); let c = self.select(i, from_yaw(a), reach); if c != NONE { pick = c; }
                        }
                        mv = (self.f[pick].p - f.p).norm_or(dn);
                        press |= if self.has(i, slot::SMASH) && self.rng.chance(0.1) { btn::HEAVY } else { btn::STRIKE };
                    } else if f.ki > 30.0 && self.rng.chance(0.3) && dist < 80.0 { press |= btn::KI; }
                }
                if f.state == st::CHARGE && f.ki < d.ki * 0.8 && dist > 20.0 { held |= btn::CHARGE; }
                else if f.state == st::FREE && f.ki < 12.0 && dist > 30.0 && sk != stage::PURSUIT { held |= btn::CHARGE; mv = ZERO; }
                if held & btn::CHARGE != 0 { mv = ZERO; held &= !btn::BOOST; }
            }
            if press & btn::EVADE != 0 {
                if self.f[i].auto_key == 1 { self.f[i].auto_key = 0; }
                else { mv = dn.cross(UP).norm_or(v3(1.0, 0.0, 0.0)); }
            }
            if !f.flying && !(d.can_fly > 0.0 && mv.y > 0.3 && to.y > 3.0) { mv.y = 0.0; }
            inp.mx = mv.x; inp.my = mv.y; inp.mz = mv.z;
        }
        inp.pressed = press as f32; inp.held = held as f32;
        self.f[i].inp = inp;
    }
}
