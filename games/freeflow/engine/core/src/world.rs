//! World state, spawning, queries and the fixed step.
use crate::defs::*;
use crate::math::*;
use crate::tables::*;
use crate::terrain::*;

pub const NONE: usize = usize::MAX;
fn s_dodged(s: u8) -> bool { s == st::STRIKE }

#[derive(Clone, Default)]
pub struct MoveSet { pub slots: [Vec<u16>; slot::COUNT] }

#[derive(Clone, Copy)]
pub struct Fighter {
    pub on: bool,
    pub uid: u32,
    pub def: usize,
    pub base_def: usize,
    pub team: u8,
    pub ctrl: u8,
    pub state: u8,
    pub t: f32,
    pub dur: f32,
    pub phase: u8,
    pub p: V3,
    pub v: V3,
    pub yaw: f32,
    pub pitch: f32,
    pub hp: f32,
    pub max_hp: f32,
    pub ki: f32,
    pub meter: f32,
    pub mv: usize,
    pub anim: f32,
    pub react: f32,
    pub serial: u32,
    pub target: usize,
    pub from: V3,
    pub goal: V3,
    pub dir: V3,
    pub grounded: bool,
    pub flying: bool,
    pub freeze: f32,
    pub flash: f32,
    pub invuln: f32,
    pub mercy: f32,
    // input
    pub inp: Input,
    pub queued: u32,
    pub queued_t: f32,
    pub queued_dir: V3,
    pub presses: u32,
    pub ki_hold: f32,
    pub ki_down: bool,
    // combo
    pub combo: u32,
    pub best: u32,
    pub combo_t: f32,
    pub chain: u32,
    pub credit: u32,
    pub variety: u32,
    pub crit: bool,
    pub last_target: usize,
    pub same_target: u32,
    pub score: f32,
    pub kos: u32,
    pub counters: u32,
    pub perfects: u32,
    pub crits: u32,
    pub finishers: u32,
    pub hits_taken: u32,
    pub dealt: f32,
    pub last_by: usize,
    pub last_mv: usize,
    // defence
    pub evade_cd: f32,
    pub evade_age: f32,
    pub stun_run: u32,
    pub poise: f32,
    pub guard_t: f32,
    pub armor_t: f32,
    pub parry_t: f32,
    // ai
    pub token: u8,
    pub ai_t: f32,
    pub ai_cd: f32,
    pub orbit: f32,
    pub orbit_dir: f32,
    pub alt: f32,
    pub seen: f32,
    pub ai_chain: u32,
    pub tele: f32,
    pub tele_kind: u8,
    pub countered: bool,
    pub cool: [f32; 8],
    pub cool_mv: [u16; 8],
    pub gap_t: f32,
    pub first: bool,
    // actions
    pub fired: u32,
    pub tick_t: f32,
    pub beam: usize,
    pub charge: f32,
    pub form: bool,
    pub form_t: f32,
    pub boost: f32,
    pub aura: f32,
    pub floor_hp: f32,
    pub hold_pose: f32,
    pub dmg_mult: f32,
    pub taken_mult: f32,
    pub partner: usize,
    pub launch_t: f32,
    pub dead_t: f32,
    pub respawn: f32,
    pub home: V3,
    pub auto_key: u32,
    pub threat: f32,
    pub air_t: f32,
    pub smash: bool,
    pub ext: bool,
    pub pressure: f32,
    pub retaliate: bool,
    pub juggle: u32,
    pub attack_id: u32,
    pub net_hold: f32,
    pub raw: bool,
    // choreography
    pub lead: f32,
    pub act: u32,
    pub travel: f32,
    pub turn: f32,
    pub yaw0: f32,
    pub hop: f32,
    pub recent: [u16; 6],
    pub press_at: f32,
    pub hit_at: f32,
    pub claim: usize,
    pub paired: u8,
    pub pair_mv: usize,
    pub pair_u: f32,
    pub pair_o: V3,
    pub pair_yaw: f32,
    pub pair_k: f32,
    pub pair_side: f32,
    pub pair2: usize,
    pub pair_key: usize,
    pub pair_hits: u32,
    pub pull: f32,
    pub tossing: bool,
    pub toss_from: V3,
    pub toss_to: V3,
    pub toss_dur: f32,
    pub toss_h: f32,
    pub toss_air: bool,
    pub toss_t: f32,
    pub dazed: bool,
    pub beat: u32,
    pub beat_on: usize,
    pub beat_t: f32,
    pub ring: f32,
    pub spot: V3,
    pub stepping: bool,
    pub shuffle_t: f32,
    pub duck: f32,
    pub last_stand: bool,
    pub ground_born: bool,
    pub closing: bool,
    pub mirror: bool,
    pub held_counter: bool,
    pub lifted: bool, // carried off the floor by a strike, not by choice
    pub last_in: [u16; slot::COUNT],
    pub puppet: bool, // a mirrored foe moved locally for a moment
}

impl Default for Fighter {
    fn default() -> Self {
        Fighter { on: false, uid: 0, def: 0, base_def: 0, team: 0, ctrl: 0, state: 0, t: 0.0, dur: 0.0, phase: 0,
            p: ZERO, v: ZERO, yaw: 0.0, pitch: 0.0, hp: 0.0, max_hp: 1.0, ki: 0.0, meter: 0.0, mv: NONE, anim: 0.0, react: 0.0,
            serial: 0, target: NONE, from: ZERO, goal: ZERO, dir: ZERO, grounded: false, flying: false, freeze: 0.0, flash: 0.0,
            invuln: 0.0, mercy: 0.0, inp: Input::default(), queued: 0, queued_t: 0.0, queued_dir: ZERO, presses: 0, ki_hold: 0.0,
            ki_down: false, combo: 0, best: 0, combo_t: 0.0, chain: 0, credit: 0, variety: 0, crit: false, last_target: NONE,
            same_target: 0, score: 0.0, kos: 0, counters: 0, perfects: 0, crits: 0, finishers: 0, hits_taken: 0, dealt: 0.0,
            last_by: NONE, last_mv: NONE, evade_cd: 0.0, evade_age: 9.0, stun_run: 0, poise: 0.0, guard_t: 0.0, armor_t: 0.0,
            parry_t: 0.0, token: 0, ai_t: 0.0, ai_cd: 0.0, orbit: 0.0, orbit_dir: 1.0, alt: 0.0, seen: 0.0, ai_chain: 0,
            tele: 0.0, tele_kind: 0, countered: false, cool: [0.0; 8], cool_mv: [u16::MAX; 8], gap_t: 0.0, first: true,
            fired: 0, tick_t: 0.0, beam: NONE, charge: 0.0, form: false, form_t: 0.0, boost: 0.0, aura: 0.0, floor_hp: 0.0,
            hold_pose: 0.0, dmg_mult: 1.0, taken_mult: 1.0, partner: NONE, launch_t: 0.0, dead_t: 0.0, respawn: 0.0, home: ZERO,
            auto_key: 0, threat: 0.0, air_t: 0.0, smash: false, ext: false, pressure: 0.0, retaliate: false, juggle: 0, attack_id: 0, net_hold: 0.0, raw: false,
            lead: 0.0, act: 0, travel: 0.0, turn: 0.0, yaw0: 0.0, hop: 0.0, recent: [u16::MAX; 6], press_at: -9.0, hit_at: -9.0, claim: NONE, paired: 0, pair_mv: NONE, pair_u: 0.0, pair_o: ZERO, pair_yaw: 0.0, pair_k: 1.0, pair_side: 1.0, pair2: NONE, pair_key: 0, pair_hits: 0, pull: 0.0, tossing: false, toss_from: ZERO, toss_to: ZERO, toss_dur: 0.5, toss_h: 0.4, toss_air: false, toss_t: 0.0, dazed: false, beat: 0, beat_on: NONE, beat_t: 0.0, ring: 0.0, spot: ZERO, stepping: false, shuffle_t: 0.0, duck: 0.0, last_stand: false, ground_born: false, closing: false, mirror: false, held_counter: false, lifted: false, last_in: [u16::MAX; slot::COUNT], puppet: false }
    }
}

impl Fighter {
    pub fn alive(&self) -> bool { self.on && self.state != st::DEAD && self.hp > 0.0 }
    pub fn hero(&self) -> bool { self.ctrl == ctrl::PLAYER || self.ctrl == ctrl::AUTO }
    pub fn ai(&self) -> bool { self.ctrl == ctrl::CROWD || self.ctrl == ctrl::DUELIST }
    pub fn fwd(&self) -> V3 { from_yaw(self.yaw) }
    pub fn held(&self, b: u32) -> bool { (self.inp.held as u32) & b != 0 }
    pub fn pressed(&self, b: u32) -> bool { (self.inp.pressed as u32) & b != 0 }
    pub fn stick(&self) -> V3 { v3(self.inp.mx, self.inp.my, self.inp.mz) }
    pub fn helpless(&self) -> bool { matches!(self.state, st::HITSTUN | st::STUN | st::LAUNCH | st::DOWN | st::VICTIM) }
    pub fn enter(&mut self, s: u8, dur: f32) {
        self.state = s; self.t = 0.0; self.dur = dur; self.phase = 0; self.serial = self.serial.wrapping_add(1);
        self.fired = 0; self.tick_t = 0.0;
        if s != st::WINDUP && s != st::RUSH && s != st::LUNGE { self.tele = 0.0; self.tele_kind = 0; }
        if s != st::STUN { self.dazed = false; }
        if s != st::LAUNCH && s != st::DEAD { self.tossing = false; }
        if s != st::LUNGE && s != st::STRIKE { self.last_stand = false; }
        if s != st::FREE { self.stepping = false; }
        self.closing = false;
        if !matches!(s, st::STRIKE | st::FINISHER | st::VICTIM) { self.paired = 0; }
    }
    pub fn unpair(&mut self) { self.paired = 0; self.pair_mv = NONE; self.pair2 = NONE; self.pair_u = 0.0; self.claim = NONE; }
}

#[derive(Clone, Copy, Default)]
pub struct Proj { pub on: bool, pub p: V3, pub v: V3, pub owner: usize, pub team: u8, pub target: usize, pub mv: usize, pub age: f32, pub r: f32, pub dmg: f32, pub delay: f32, pub ghost: bool }

#[derive(Clone, Copy, Default)]
pub struct Beam { pub on: bool, pub owner: usize, pub team: u8, pub mv: usize, pub o: V3, pub d: V3, pub len: f32, pub max: f32, pub r: f32, pub t: f32, pub dur: f32, pub tick: f32, pub hit: bool, pub carve: f32, pub scripted: bool }

#[derive(Clone, Copy)]
pub struct Clash { pub on: bool, pub a: usize, pub b: usize, pub pos: f32, pub t: f32, pub finale: bool, pub at: V3 }

pub struct Director {
    pub stage: usize,
    pub t: f32,
    pub running: bool,
    pub spawned: Vec<u32>,
    pub spawn_t: f32,
    pub beat: u8,
    pub beat_t: f32,
    pub outcome: u8,
    pub end_t: f32,
    pub hero: usize,
    pub rival: usize,
    pub anchor: V3,
    pub braced: f32,
    pub gap: f32,
    pub wave: u32,
    pub clear_t: f32,
    pub slowmo: f32,
    pub intro: f32,
    pub path: f32,
}

pub struct World {
    pub rules: Rules,
    pub moves: Vec<Move>,
    pub n_moves: usize,
    pub defs: Vec<Def>,
    pub n_defs: usize,
    pub set: Vec<SetEntry>,
    pub sets: Vec<MoveSet>,
    pub prop_defs: Vec<PropDef>,
    pub n_props: usize,
    pub stages: Vec<Stage>,
    pub n_stages: usize,
    pub spawns: Vec<Spawn>,
    pub inputs: Vec<Input>,
    pub f: Vec<Fighter>,
    pub projs: Vec<Proj>,
    pub beams: Vec<Beam>,
    pub props: Vec<Prop>,
    pub rubble: Rubble,
    pub terrain: Terrain,
    pub clash: Clash,
    pub dir: Director,
    pub events: Vec<EventOut>,
    pub n_events: usize,
    pub rng: Rng,
    pub time: f32,
    pub tick: u32,
    pub uid: u32,
    pub destroyed: u32,
    pub craters: u32,
    pub out_f: Vec<FighterOut>,
    pub out_p: Vec<ProjOut>,
    pub out_b: Vec<BeamOut>,
    pub out_props: Vec<PropOut>,
    pub out_d: Vec<DebrisOut>,
    pub out_w: Vec<WorldOut>,
    pub scratch: Vec<f32>,
    pub keys: Vec<PathKey>,
}

impl World {
    pub fn new() -> World {
        World {
            rules: Rules::default(), moves: vec![Move::default(); MAX_MOVES], n_moves: 0,
            defs: vec![Def::default(); MAX_DEFS], n_defs: 0, set: vec![SetEntry::default(); MAX_SET],
            sets: vec![MoveSet::default(); MAX_DEFS], prop_defs: vec![PropDef::default(); MAX_PROPS], n_props: 0,
            stages: vec![Stage::default(); MAX_STAGES], n_stages: 0, spawns: vec![Spawn::default(); MAX_SPAWNS],
            inputs: vec![Input::default(); MAX_FIGHTERS], f: vec![Fighter::default(); MAX_FIGHTERS],
            projs: vec![Proj::default(); MAX_PROJ], beams: vec![Beam::default(); MAX_BEAMS],
            props: Vec::with_capacity(MAX_PROPS), rubble: Rubble::new(), terrain: Terrain::new(),
            clash: Clash { on: false, a: NONE, b: NONE, pos: 0.5, t: 0.0, finale: false, at: ZERO },
            dir: Director { stage: 0, t: 0.0, running: false, spawned: vec![0; MAX_SPAWNS], spawn_t: 0.0, beat: 0, beat_t: 0.0,
                outcome: 0, end_t: 0.0, hero: NONE, rival: NONE, anchor: ZERO, braced: 0.0, gap: 0.0, wave: 0, clear_t: 0.0, slowmo: 0.0, intro: 0.0, path: 0.0 },
            events: vec![EventOut::default(); MAX_EVENTS], n_events: 0, rng: Rng(0x9e3779b9), time: 0.0, tick: 0, uid: 0,
            destroyed: 0, craters: 0,
            out_f: vec![FighterOut::default(); MAX_FIGHTERS], out_p: vec![ProjOut::default(); MAX_PROJ],
            out_b: vec![BeamOut::default(); MAX_BEAMS], out_props: vec![PropOut::default(); MAX_PROPS],
            out_d: vec![DebrisOut::default(); MAX_DEBRIS], out_w: vec![WorldOut::default()], scratch: vec![0.0; 64], keys: vec![PathKey::default(); MAX_KEYS],
        }
    }

    pub fn dt(&self) -> f32 { 1.0 / if self.rules.step_hz >= 10.0 { self.rules.step_hz } else { 60.0 } }

    /// Index the move sets after the host has filled the tables.
    pub fn compile(&mut self, n_moves: usize, n_defs: usize, n_props: usize, n_stages: usize) {
        self.n_moves = n_moves.min(MAX_MOVES); self.n_defs = n_defs.min(MAX_DEFS);
        self.n_props = n_props.min(MAX_PROPS); self.n_stages = n_stages.min(MAX_STAGES);
        for d in 0..self.n_defs {
            let def = self.defs[d];
            let mut ms = MoveSet::default();
            let s0 = def.set_start as usize; let s1 = (s0 + def.set_len as usize).min(MAX_SET);
            for e in &self.set[s0.min(MAX_SET)..s1] {
                let (s, m) = (e.slot as usize, e.mv as usize);
                if s < slot::COUNT && m < self.n_moves { ms.slots[s].push(m as u16); }
            }
            // Any fighter can be an opponent: without an explicit AI list, borrow the player's moves.
            if ms.slots[slot::AI as usize].is_empty() {
                let mut l = Vec::new();
                for s in [slot::LIGHT, slot::HEAVY, slot::SMASH, slot::BLAST, slot::BEAM, slot::BURST] {
                    let take = if s == slot::LIGHT { 4 } else if s == slot::HEAVY { 2 } else { 1 };
                    let ok = |m: &&u16| { let x = &self.moves[**m as usize]; x.pair_len <= 0.0 && x.versus as u8 != versus::BRAWL };
                    let before = l.len();
                    l.extend(ms.slots[s as usize].iter().filter(ok).take(take).copied());
                    if l.len() == before { l.extend(ms.slots[s as usize].iter().filter(|&&m| self.moves[m as usize].pair_len <= 0.0).take(take).copied()); }
                }
                ms.slots[slot::AI as usize] = l;
                // Borrowed kits fight like a duelist.
                let x = &mut self.defs[d];
                if x.ai_gap >= 1.5 { x.ai_gap = 0.6; }
                if x.chain <= 1.0 { x.chain = 3.0; }
                if x.breakout <= 0.0 { x.breakout = 5.0; }
                if x.tenacity <= 0.0 { x.tenacity = 0.7; }
                if x.guard_chance <= 0.0 { x.guard_chance = 0.2; }
                if x.evade_chance <= 0.0 { x.evade_chance = 0.1; }
            }
            self.sets[d] = ms;
        }
    }

    pub fn reset(&mut self, seed: u32) {
        self.rng = Rng(seed.wrapping_mul(2654435761) | 1);
        for _ in 0..4 { self.rng.next(); }
        for f in &mut self.f { *f = Fighter::default(); }
        for i in &mut self.inputs { *i = Input::default(); }
        for p in &mut self.projs { p.on = false; }
        for b in &mut self.beams { b.on = false; }
        self.rubble.clear();
        self.terrain.max_depth = if self.rules.max_crater > 0.0 { self.rules.max_crater } else { 14.0 };
        self.terrain.reset();
        self.props.clear();
        for i in 0..self.n_props { let d = self.prop_defs[i]; let g = self.terrain.height(d.x, d.z); self.props.push(Prop::new(d, g)); }
        self.clash.on = false;
        let mut spawned = core::mem::take(&mut self.dir.spawned);
        for s in &mut spawned { *s = 0; }
        self.dir = Director { stage: 0, t: 0.0, running: false, spawned, spawn_t: 0.0, beat: 0, beat_t: 0.0, outcome: 0, end_t: 0.0,
            hero: NONE, rival: NONE, anchor: ZERO, braced: 0.0, gap: self.rules.first_attack_delay, wave: 0, clear_t: 0.0, slowmo: 0.0, intro: 0.0, path: 0.0 };
        self.n_events = 0; self.time = 0.0; self.tick = 0; self.uid = 0; self.destroyed = 0; self.craters = 0;
    }

    // ---------- queries ----------
    pub fn def(&self, i: usize) -> Def { self.defs[self.f[i].def] }
    pub fn mvd(&self, m: usize) -> Move { if m < self.n_moves { self.moves[m] } else { Move::default() } }
    pub fn valid(&self, i: usize) -> bool { i < MAX_FIGHTERS && self.f[i].on }
    pub fn alive(&self, i: usize) -> bool { i < MAX_FIGHTERS && self.f[i].alive() }
    pub fn foes(&self, a: usize, b: usize) -> bool { self.f[a].team != self.f[b].team }
    pub fn half(&self, i: usize) -> f32 { self.defs[self.f[i].def].height * 0.5 }
    pub fn radius(&self, i: usize) -> f32 { self.defs[self.f[i].def].radius }
    pub fn altitude(&self, i: usize) -> f32 { let p = self.f[i].p; p.y - self.half(i) - self.terrain.ground(p.x, p.z) }
    pub fn count_alive(&self, team: u8) -> usize { self.f.iter().filter(|f| f.alive() && f.team == team).count() }
    pub fn count_foes(&self, team: u8) -> usize { self.f.iter().filter(|f| f.alive() && f.team != team).count() }
    pub fn has(&self, i: usize, s: u8) -> bool { !self.sets[self.f[i].def].slots[s as usize].is_empty() }
    pub fn pick(&self, i: usize, s: u8, n: u32) -> usize {
        let l = &self.sets[self.f[i].def].slots[s as usize];
        if l.is_empty() { NONE } else { l[n as usize % l.len()] as usize }
    }
    pub fn pick_or(&self, i: usize, s: u8, alt: u8, n: u32) -> usize { let m = self.pick(i, s, n); if m == NONE { self.pick(i, alt, n) } else { m } }
    pub fn nearest_foe(&self, i: usize) -> usize {
        let mut best = NONE; let mut bd = f32::MAX;
        for j in 0..MAX_FIGHTERS {
            if j == i || !self.f[j].alive() || !self.foes(i, j) { continue; }
            let d = self.f[j].p.dist(self.f[i].p);
            if d < bd { bd = d; best = j; }
        }
        best
    }
    pub fn power(&self, i: usize) -> f32 {
        let d = self.def(i);
        let mut k = d.power * self.f[i].dmg_mult;
        if self.f[i].form && d.form_power > 0.0 { k *= d.form_power; }
        if self.f[i].hero() && self.rules.pvp == 0.0 { k *= self.rules.dmg_dealt; }
        k
    }
    pub fn speed_mult(&self, i: usize) -> f32 { let d = self.def(i); if self.f[i].form && d.form_speed > 0.0 { d.form_speed } else { 1.0 } }

    // ---------- events ----------
    pub fn emit(&mut self, kind: u8, a: usize, b: usize, p: V3, d: V3, v: f32, w: f32, mv: usize) {
        if self.n_events >= MAX_EVENTS { return; }
        let ix = |i: usize| if i == NONE { -1.0 } else { i as f32 };
        self.events[self.n_events] = EventOut { kind: kind as f32, a: ix(a), b: ix(b), x: p.x, y: p.y, z: p.z, dx: d.x, dy: d.y, dz: d.z, v, w, mv: ix(mv) };
        self.n_events += 1;
    }
    pub fn ev(&mut self, kind: u8, a: usize, v: f32) { let p = if a < MAX_FIGHTERS { self.f[a].p } else { ZERO }; self.emit(kind, a, NONE, p, ZERO, v, 0.0, NONE); }

    // ---------- spawning ----------
    pub fn spawn(&mut self, def: usize, team: u8, c: u8, p: V3, yaw: f32) -> usize {
        if def >= self.n_defs { return NONE; }
        let mut slot_i = NONE;
        for i in 0..MAX_FIGHTERS { if !self.f[i].on { slot_i = i; break; } }
        if slot_i == NONE {
            // recycle the oldest corpse
            let mut oldest = -1.0;
            for i in 0..MAX_FIGHTERS { if self.f[i].state == st::DEAD && !self.f[i].hero() && self.f[i].ctrl != ctrl::REMOTE && self.f[i].dead_t > oldest { oldest = self.f[i].dead_t; slot_i = i; } }
            if slot_i == NONE { return NONE; }
            self.remove(slot_i);
        }
        let d = self.defs[def];
        self.uid += 1;
        let mut f = Fighter::default();
        f.on = true; f.uid = self.uid; f.def = def; f.base_def = def; f.team = team; f.ctrl = c;
        let g = self.terrain.ground(p.x, p.z) + d.height * 0.5;
        f.p = v3(p.x, p.y.max(g), p.z); f.home = f.p; f.yaw = yaw;
        f.grounded = f.p.y - g < 0.05;
        f.flying = !f.grounded && d.can_fly > 0.0;
        let hp = if f.hero() || self.rules.pvp > 0.0 || c == ctrl::REMOTE { d.hp } else { d.hp * self.rules.enemy_hp.max(0.05) };
        f.hp = hp; f.max_hp = hp; f.ki = d.ki * d.ki_start; f.poise = d.poise;
        f.orbit = self.rng.range(0.0, 6.283); f.orbit_dir = if self.rng.chance(0.5) { 1.0 } else { -1.0 };
        f.alt = self.rng.range(-1.0, 1.0); f.ai_cd = self.rng.range(0.4, 1.6); f.ai_t = self.rng.range(0.0, 1.0);
        f.inp.aim = -1.0;
        f.ring = self.rng.f(); f.shuffle_t = self.rng.range(1.0, 4.0); f.spot = f.p;
        self.f[slot_i] = f;
        self.inputs[slot_i] = Input { aim: -1.0, ..Input::default() };
        if f.hero() && !self.valid(self.dir.hero) { self.dir.hero = slot_i; }
        slot_i
    }

    pub fn remove(&mut self, i: usize) {
        if !self.valid(i) { return; }
        self.end_beam(i);
        self.f[i].on = false;
        for j in 0..MAX_FIGHTERS {
            if self.f[j].target == i { self.f[j].target = NONE; }
            if self.f[j].last_target == i { self.f[j].last_target = NONE; }
            if self.f[j].last_by == i { self.f[j].last_by = NONE; }
            if self.f[j].claim == i { self.f[j].claim = NONE; }
            if self.f[j].pair2 == i { self.f[j].pair2 = NONE; }
            if self.f[j].beat_on == i { self.f[j].beat_on = NONE; self.f[j].beat = 0; }
            if self.f[j].partner == i { self.f[j].partner = NONE; if self.f[j].state == st::VICTIM { self.f[j].enter(st::FREE, 0.0); } }
        }
        for p in &mut self.projs { if p.target == i { p.target = NONE; } if p.owner == i { p.owner = NONE; } }
        if self.dir.hero == i { self.dir.hero = NONE; }
        if self.dir.rival == i { self.dir.rival = NONE; }
    }

    // ---------- step ----------
    pub fn step(&mut self) {
        let dt = self.dt();
        self.time += dt; self.tick += 1;
        for i in 0..MAX_FIGHTERS {
            if !self.f[i].on { continue; }
            if self.f[i].ctrl == ctrl::PLAYER {
                let mut inp = self.inputs[i];
                if !(inp.mx.is_finite() && inp.my.is_finite() && inp.mz.is_finite()) { inp.mx = 0.0; inp.my = 0.0; inp.mz = 0.0; }
                self.f[i].inp = inp;
                self.inputs[i].pressed = 0.0;
            } else if self.f[i].ctrl == ctrl::AUTO {
                self.autopilot(i, dt);
            } else {
                self.f[i].inp.pressed = 0.0;
            }
        }
        self.direct(dt);
        for i in 0..MAX_FIGHTERS { if self.f[i].on { self.step_fighter(i, dt); } }
        self.separate(dt);
        self.step_clash(dt);
        self.step_beams(dt);
        self.step_projs(dt);
        for p in &mut self.props { if p.shake > 0.0 { p.shake = (p.shake - dt * 2.5).max(0.0); } }
        let (g, life) = (self.rules.gravity, self.rules.debris_life);
        self.rubble.step(&self.terrain, g, life, dt);
        self.dir.slowmo = (self.dir.slowmo - dt).max(0.0);
    }

    fn step_fighter(&mut self, i: usize, dt: f32) {
        {
            let f = &mut self.f[i];
            f.flash = (f.flash - dt).max(0.0);
            // Buffer presses even during hit stop so nothing is eaten.
            if f.hero() {
                let pr = f.inp.pressed as u32;
                if pr != 0 {
                    if pr & btn::STRIKE != 0 { f.presses += 1; if f.presses == 1 { f.press_at = self.time; } }
                    let b = pr & (btn::STRIKE | btn::COUNTER | btn::EVADE | btn::SPECIAL | btn::HEAVY | btn::KI | btn::CHARGE);
                    if b != 0 {
                        // Defensive presses outrank an already queued attack.
                        let keep = f.queued & (btn::COUNTER | btn::EVADE) != 0 && f.queued_t > 0.0 && b & (btn::COUNTER | btn::EVADE) == 0;
                        if !keep { f.held_counter = false; f.queued = b; f.queued_t = self.rules.buffer_time; f.queued_dir = v3(f.inp.mx, f.inp.my, f.inp.mz); }
                    }
                }
            }
            if f.freeze > 0.0 { f.freeze -= dt; return; }
            f.t += dt;
            f.invuln = (f.invuln - dt).max(0.0);
            f.mercy = (f.mercy - dt).max(0.0);
            f.evade_cd = (f.evade_cd - dt).max(0.0);
            f.evade_age += dt;
            f.armor_t = (f.armor_t - dt).max(0.0);
            f.parry_t = (f.parry_t - dt).max(0.0);
            f.ai_cd -= dt;
            f.duck = (f.duck - dt).max(0.0);
            if f.beat > 0 && !matches!(f.state, st::STRIKE | st::LUNGE) { f.beat_t -= dt; if f.beat_t <= 0.0 { f.beat = 0; f.beat_on = NONE; } }
            f.gap_t -= dt;
            for c in &mut f.cool { *c -= dt; }
            if f.queued_t > 0.0 { f.queued_t -= dt; if f.queued_t <= 0.0 { f.queued = 0; } }
        }
        if self.f[i].ctrl == ctrl::REMOTE { self.step_remote(i, dt); return; }

        let d = self.def(i);
        if self.f[i].alive() {
            let r = self.rules;
            let f = &mut self.f[i];
            if f.state != st::BEAM && f.state != st::BEAM_CHARGE { f.ki = (f.ki + (r.ki_regen + d.regen) * dt).min(d.ki); }
            if f.combo > 0 && !matches!(f.state, st::LUNGE | st::STRIKE | st::FINISHER | st::BEAM | st::BEAM_CHARGE | st::TRANSFORM | st::HELD | st::FLEE) {
                f.combo_t -= dt;
                if f.combo_t <= 0.0 { self.break_combo(i, 0.0); }
            }
            let f = &mut self.f[i];
            if f.form {
                f.form_t += dt;
                if d.form_drain > 0.0 { f.meter -= d.form_drain * dt; if f.meter <= 0.0 { f.meter = 0.0; self.revert(i); } }
            }
            let f = &mut self.f[i];
            if !f.helpless() && f.t > 0.6 { f.stun_run = 0; }
            if !f.helpless() && f.t > 1.5 { f.juggle = 0; }
            f.pressure = (f.pressure - dt * if f.helpless() { 0.25 } else { 1.0 }).max(0.0);
            if d.poise > 0.0 && f.state == st::FREE { f.poise = (f.poise + d.poise * 0.25 * dt).min(d.poise); }
        }

        if self.f[i].ai() && self.f[i].alive() { self.think(i, dt); }
        if self.f[i].hero() && self.f[i].alive() { self.control(i, dt); self.settle(i); }
        self.run_state(i, dt);
        self.integrate(i, dt);

        let f = &mut self.f[i];
        let want = match f.state {
            st::CHARGE => 1.0, st::TRANSFORM => 1.5, st::BEAM_CHARGE | st::BEAM => 1.0, st::FINISHER => if f.paired > 0 { 0.3 } else { 0.8 },
            st::DEAD | st::DOWN => 0.0,
            _ => (if f.form { 0.55 } else { 0.0f32 }).max(f.boost * 0.8).max(if f.combo as f32 >= self.rules.flow_at && f.combo > 0 { 0.3 } else { 0.0 }),
        };
        f.aura += (want - f.aura) * damp(8.0, dt);
    }

    fn step_remote(&mut self, i: usize, dt: f32) {
        if self.f[i].puppet {
            let f = self.f[i];
            if f.state == st::VICTIM && self.alive(f.partner) && self.f[f.partner].paired == 1 { return; }
            if f.tossing && f.state == st::LAUNCH { self.run_toss(i, dt); return; }
            self.f[i].puppet = false;
            if f.state == st::VICTIM { let x = &mut self.f[i]; x.unpair(); x.partner = NONE; x.enter(st::FREE, 0.0); }
        }
        let f = &mut self.f[i];
        if f.dazed && f.net_hold <= 0.0 && f.t > f.dur { f.dazed = false; }
        // Extrapolate briefly between network samples.
        if f.air_t < 0.25 { f.p += f.v * dt; f.air_t += dt; }
        f.net_hold = (f.net_hold - dt).max(0.0);
        if f.net_hold <= 0.0 { f.countered = false; }
        if f.tele_kind > 0 { f.tele = (f.tele - dt).max(0.001); }
        if f.state == st::BEAM_CHARGE || f.state == st::TRANSFORM || f.state == st::CHARGE { f.charge = clamp(f.t / f.dur.max(0.1), 0.0, 1.0); }
        // Rebuild choreography timing that the wire does not carry.
        let m = if f.mv < self.n_moves { self.moves[f.mv] } else { Move::default() };
        let f = &mut self.f[i];
        if f.paired > 0 {
            let since = f.t - m.startup;
            f.pair_u = if since < 0.0 { since } else if since <= m.active { since / m.active.max(0.05) } else { 1.0 + since - m.active };
        }
        if f.tossing { f.toss_t += dt; if f.toss_t > f.toss_dur + 0.3 { f.tossing = false; } }
    }

    pub fn face(&mut self, i: usize, at: V3, rate: f32, dt: f32) {
        let d = at - self.f[i].p;
        if d.x * d.x + d.z * d.z > 1e-4 { let y = yaw_of(d); self.f[i].yaw = if rate <= 0.0 { y } else { turn(self.f[i].yaw, y, rate * dt) }; }
        let h = d.flat().len().max(0.5);
        self.f[i].pitch += (clamp(d.y.atan2(h), -1.2, 1.2) - self.f[i].pitch) * damp(10.0, dt.max(0.016));
    }

    /// Locomotion toward a desired velocity.
    pub fn locomote(&mut self, i: usize, wish: V3, speed: f32, dt: f32) {
        let r = self.rules; let d = self.def(i);
        let f = &mut self.f[i];
        let mut wish = wish.clamp_len(1.0);
        if d.can_fly <= 0.0 { wish.y = 0.0; }
        else if !f.flying && wish.y > 0.3 {
            f.flying = true; f.grounded = false; f.v.y = f.v.y.max(r.takeoff_speed);
            let p = f.p; self.emit(ev::TAKEOFF, i, NONE, p, UP, 1.0, 0.0, NONE);
        }
        let f = &mut self.f[i];
        if !f.flying { wish.y = 0.0; }
        let target = wish * speed;
        let cur = if f.flying { f.v } else { f.v.flat() };
        let mut time = if target.len2() > cur.len2() { r.accel_time } else { r.stop_time };
        if f.flying { time = r.air_accel_time * if target.len2() >= cur.len2() * 0.8 { 1.0 } else { 1.3 }; }
        if cur.dot(target) < 0.0 { time /= r.turn_boost.max(1.0); }
        let mut nv = cur + (target - cur) * damp(3.0 / time.max(0.01), dt);
        // Speed earned above the cap bleeds off slowly.
        let sp = cur.len();
        if sp > speed * 1.05 && speed > 0.0 && target.len2() > 0.01 && cur.dot(target) > 0.0 {
            let keep = (sp - (sp - speed) * damp(1.0 / r.carry_decay.max(0.05), dt)).max(speed);
            nv = nv.norm_or(cur.norm()) * keep;
        }
        if f.flying { f.v = nv; } else { f.v.x = nv.x; f.v.z = nv.z; }
    }

    pub fn integrate(&mut self, i: usize, dt: f32) {
        let r = self.rules; let d = self.def(i);
        let s = self.f[i].state;
        if matches!(s, st::LUNGE | st::HELD | st::VICTIM | st::FINISHER | st::SPAWN) { self.confine(i); return; }
        if (s == st::EVADE && self.f[i].phase == 2) || (s == st::STRIKE && self.f[i].paired > 0) { self.confine(i); return; }
        if self.f[i].tossing && (s == st::LAUNCH || s == st::DEAD) { self.run_toss(i, dt); return; }
        if s == st::WINDUP && self.f[i].closing {
            if !self.f[i].flying { let p = self.f[i].p; self.f[i].p.y = self.terrain.ground(p.x, p.z) + d.height * 0.5; self.f[i].grounded = true; }
            self.confine(i); return;
        }
        let half = d.height * 0.5;
        {
            let f = &mut self.f[i];
            let ballistic = matches!(s, st::LAUNCH) || (s == st::DEAD && !f.grounded);
            if ballistic {
                f.launch_t += dt;
                let gk = if s == st::LAUNCH { r.launch_gravity * smooth(f.launch_t / 0.9).max(0.15) } else { 1.0 };
                f.v.y -= r.gravity * gk * dt;
                if s == st::LAUNCH { let k = 1.0 - damp(r.knock_drag * 0.35, dt); f.v.x *= k; f.v.z *= k; if f.v.y > 0.0 || f.launch_t < 0.5 { f.v.y *= 1.0 - damp(r.knock_drag * 0.3, dt); } }
            } else if !f.flying && !f.grounded {
                f.v.y = (f.v.y - r.gravity * dt).max(-60.0);
            }
            if !matches!(s, st::FREE | st::LAUNCH | st::EVADE | st::RUSH | st::FLEE | st::DEAD | st::SPAWN) {
                let k = 1.0 - damp(r.knock_drag, dt);
                f.v.x *= k; f.v.z *= k;
                if f.flying { f.v.y *= k; }
            }
        }
        // Sub-step fast movers so they cannot tunnel through props.
        let v = self.f[i].v;
        let n = ((v.len() * dt / 1.0).ceil() as usize).clamp(1, 8);
        let h = dt / n as f32;
        for _ in 0..n {
            let prev = self.f[i].p;
            let step = self.f[i].v * h; self.f[i].p += step;
            self.collide_props(i, prev);
        }
        let p = self.f[i].p;
        let g = self.terrain.ground(p.x, p.z) + half;
        let f = &mut self.f[i];
        if p.y <= g {
            let impact = -f.v.y;
            let was_air = !f.grounded;
            f.p.y = g;
            if f.v.y < 0.0 { f.v.y = 0.0; }
            match s {
                st::LAUNCH => self.crash(i, impact, v),
                st::DEAD => {
                    f.grounded = true; f.flying = false; f.v = f.v * 0.3;
                    if was_air && impact > 8.0 { self.ground_hit(i, impact); }
                }
                _ => {
                    if f.flying {
                        let down = f.inp.my < -0.2 || (f.ai() && f.v.y <= 0.0 && f.goal.y <= g + 0.5);
                        if down || d.can_fly <= 0.0 {
                            f.flying = false; f.grounded = true;
                            let q = f.p; self.emit(ev::LAND, i, NONE, q, UP, impact, 0.0, NONE);
                        }
                    } else {
                        f.grounded = true; f.ground_born = false;
                        if was_air && impact > 6.0 { let q = f.p; self.emit(ev::LAND, i, NONE, q, UP, impact, 0.0, NONE); }
                    }
                }
            }
        } else if f.grounded {
            if p.y - g < r.snap_dist + f.v.flat().len() * dt * 1.5 && f.v.y <= 0.0 && s != st::LAUNCH { f.p.y = g; }
            else { f.grounded = false; if d.can_fly > 0.0 && s != st::LAUNCH && s != st::DEAD && p.y - g > 1.5 { f.flying = true; } }
        } else if !f.flying && d.can_fly > 0.0 && s == st::FREE && p.y - g > 2.0 && !f.ground_born {
            f.flying = true;
        }
        self.confine(i);
    }

    pub fn confine(&mut self, i: usize) {
        let half = self.half(i);
        let rad = self.terrain.radius; let ceil = self.terrain.ceiling;
        let f = &mut self.f[i];
        if !f.p.finite() { f.p = f.home; f.v = ZERO; }
        if !f.v.finite() { f.v = ZERO; }
        let fl = f.p.flat(); let l = fl.len();
        if l > rad {
            let n = fl * (1.0 / l);
            f.p.x = n.x * rad; f.p.z = n.z * rad;
            let out = f.v.dot(n); if out > 0.0 { f.v -= n * out; }
        }
        if f.p.y > ceil { f.p.y = ceil; if f.v.y > 0.0 { f.v.y = 0.0; } }
        let g = self.terrain.ground(f.p.x, f.p.z) + half;
        if f.p.y < g { f.p.y = g; }
    }

    fn separate(&mut self, dt: f32) {
        for i in 0..MAX_FIGHTERS {
            if !self.f[i].alive() || matches!(self.f[i].state, st::LUNGE | st::VICTIM | st::FINISHER | st::HELD | st::LAUNCH | st::EVADE | st::RUSH | st::DOWN) { continue; }
            for j in i + 1..MAX_FIGHTERS {
                if !self.f[j].alive() || matches!(self.f[j].state, st::LUNGE | st::VICTIM | st::FINISHER | st::HELD | st::LAUNCH | st::EVADE | st::RUSH | st::DOWN) { continue; }
                // A striker and the foe they are striking keep the distance the move asks for.
                if self.engaged(i, j) || self.engaged(j, i) { continue; }
                let min = (self.radius(i) + self.radius(j)) * 1.15;
                let mut d = self.f[j].p - self.f[i].p;
                if d.y.abs() > self.half(i) + self.half(j) { continue; }
                if self.f[i].grounded || self.f[j].grounded { d.y = 0.0; }
                let l = d.len();
                if l >= min { continue; }
                let n = if l > 1e-4 { d * (1.0 / l) } else { from_yaw(i as f32 * 2.4) };
                let push = n * ((min - l) * damp(18.0, dt));
                let (mi, mj) = (self.def(i).mass.max(0.1), self.def(j).mass.max(0.1));
                let (mut wi, mut wj) = (mj / (mi + mj), mi / (mi + mj));
                if self.f[i].paired > 0 || (self.f[i].state == st::STRIKE && self.f[j].state == st::FREE) { wi = 0.0; wj = 1.0; }
                if self.f[j].paired > 0 || (self.f[j].state == st::STRIKE && self.f[i].state == st::FREE) { wj = 0.0; wi = 1.0; }
                if self.f[i].ctrl == ctrl::REMOTE { wi = 0.0; wj = 1.0; }
                if self.f[j].ctrl == ctrl::REMOTE { wj = 0.0; wi = 1.0; }
                self.f[i].p -= push * wi; self.f[j].p += push * wj;
            }
        }
    }

    // ---------- destruction ----------
    pub fn collide_props(&mut self, i: usize, prev: V3) {
        let r = self.radius(i);
        let p = self.f[i].p;
        for k in 0..self.props.len() {
            let Some(s) = self.props[k].touch(p, r) else { continue };
            let sp = self.f[i].v.len();
            let state = self.f[i].state;
            let smashing = (state == st::LAUNCH || state == st::DEAD || state == st::RUSH || (state == st::FLEE) || self.f[i].smash) && sp > self.rules.crash_speed;
            if smashing && self.props[k].def.solid < 2.0 {
                let dmg = sp * self.rules.prop_damage * self.def(i).mass.max(0.5) * 2.0;
                let dir = self.f[i].v.norm();
                let broke = self.damage_prop(k, s, dmg, dir, i);
                if broke {
                    self.f[i].v = self.f[i].v * 0.86; self.f[i].smash = false;
                    if state == st::LAUNCH {
                        let by = self.f[i].last_by;
                        let extra = self.rules.crash_damage;
                        self.emit(ev::CRASH, i, by, p, dir, sp, 1.0, NONE);
                        self.chip(by, i, extra);
                    }
                    continue;
                } else if state == st::LAUNCH {
                    self.f[i].p = prev;
                    let n = (prev - v3(self.props[k].def.x, prev.y, self.props[k].def.z)).norm_or(-dir);
                    self.f[i].v = n * 4.0 + UP * 2.0;
                    let by = self.f[i].last_by;
                    self.emit(ev::CRASH, i, by, p, n, sp, 2.0, NONE);
                    let extra = self.rules.crash_damage;
                    self.chip(by, i, extra);
                    continue;
                }
            }
            if self.props[k].def.solid <= 0.0 { continue; }
            let pr = self.props[k];
            let mut n = v3(p.x - pr.def.x, 0.0, p.z - pr.def.z);
            let l = n.len();
            n = if l > 1e-4 { n * (1.0 / l) } else { v3(1.0, 0.0, 0.0) };
            let rr = pr.radius_at(p.y) + r;
            self.f[i].p.x = pr.def.x + n.x * rr; self.f[i].p.z = pr.def.z + n.z * rr;
            let into = self.f[i].v.dot(n);
            if into < 0.0 { self.f[i].v -= n * into; }
        }
    }

    /// Damage one segment; everything above a broken segment comes down too.
    pub fn damage_prop(&mut self, k: usize, s: usize, dmg: f32, dir: V3, by: usize) -> bool {
        if k >= self.props.len() || !self.props[k].alive(s) { return false; }
        if self.props[k].def.solid >= 2.0 { return false; }
        self.props[k].hp[s] -= dmg;
        self.props[k].shake = 1.0;
        if self.props[k].hp[s] > 0.0 { return false; }
        let pr = self.props[k];
        let mut count = 0;
        for q in s..pr.segs {
            if !self.props[k].alive(q) { continue; }
            self.props[k].mask &= !(1 << q);
            count += 1;
            let c = pr.center(q);
            let rr = pr.radius_at(c.y);
            let pieces = ((rr * 1.6) as usize + 3).min(9);
            for _ in 0..pieces {
                let o = self.rng.unit();
                let at = c + v3(o.x * rr * 0.7, o.y * pr.seg_h() * 0.45, o.z * rr * 0.7);
                let push = if q == s { 16.0 } else { 5.0 };
                let vel = dir * self.rng.range(0.3, 1.0) * push + o * self.rng.range(2.0, 8.0) + UP * self.rng.range(0.0, 6.0);
                let size = clamp(rr * self.rng.range(0.2, 0.45), 0.2, 2.4);
                self.rubble.spawn(&mut self.rng, at, vel, size, pr.def.kind);
            }
        }
        self.props[k].version += 1;
        self.destroyed += count;
        let c = pr.center(s);
        self.emit(ev::BREAK, by, k, c, dir, pr.radius_at(c.y), count as f32, NONE);
        true
    }

    pub fn blast_props(&mut self, at: V3, r: f32, dmg: f32, by: usize) {
        for k in 0..self.props.len() {
            let pr = self.props[k];
            if pr.mask == 0 { continue; }
            let dx = at.x - pr.def.x; let dz = at.z - pr.def.z;
            let lim = r + pr.def.radius;
            if dx * dx + dz * dz > lim * lim { continue; }
            for s in 0..pr.segs {
                if !pr.alive(s) { continue; }
                let c = pr.center(s);
                let dy = ((at.y - c.y).abs() - pr.seg_h() * 0.5).max(0.0);
                let dh = ((dx * dx + dz * dz).sqrt() - pr.radius_at(c.y)).max(0.0);
                if (dh * dh + dy * dy) <= r * r {
                    if self.damage_prop(k, s, dmg, (c - at).norm_or(UP), by) { break; }
                }
            }
        }
    }

    pub fn crater(&mut self, at: V3, r: f32, depth: f32, by: usize) {
        let k = self.rules.crater_scale;
        if k <= 0.0 || r <= 0.0 { return; }
        let g = self.terrain.height(at.x, at.z);
        if g < self.terrain.floor - 0.5 { self.emit(ev::CRATER, by, NONE, v3(at.x, self.terrain.floor, at.z), UP, r, -1.0, NONE); return; }
        if self.terrain.crater(at.x, at.z, r * k, depth * k) {
            self.craters += 1;
            let c = v3(at.x, g, at.z);
            self.emit(ev::CRATER, by, NONE, c, UP, r * k, depth * k, NONE);
            let n = if depth * k < r * k * 0.15 { 2 } else { ((r * 1.0) as usize).clamp(2, 14) };
            for _ in 0..n {
                let a = self.rng.range(0.0, 6.283);
                let o = from_yaw(a);
                let vel = o * self.rng.range(5.0, 13.0) * (0.6 + r * 0.1) + UP * self.rng.range(6.0, 16.0);
                let size = clamp(r * self.rng.range(0.03, 0.08), 0.12, 0.9);
                self.rubble.spawn(&mut self.rng, c + o * (r * 0.6) + UP, vel, size, 0.0);
            }
            // Props standing in a fresh crater lose their footing.
            if depth * k > 1.0 { self.blast_props(c, r * 0.6, 60.0 * depth, by); }
        }
    }

    // ---------- output ----------
    pub fn publish(&mut self) {
        let ix = |i: usize| if i == NONE { -1.0 } else { i as f32 };
        for i in 0..MAX_FIGHTERS {
            let f = self.f[i];
            if !f.on { self.out_f[i].active = 0.0; continue; }
            let d = self.defs[f.def];
            let look = if self.valid(f.target) { self.f[f.target].p } else { f.p + f.fwd() * 5.0 };
            let b = |x: bool| if x { 1.0 } else { 0.0 };
            let mut flags = 0u32;
            if f.hero() && self.can_transform(i) { flags |= 1; }
            if d.boss > 0.0 { flags |= 2; }
            if f.armor_t > 0.0 || (d.armor > 0.0 && f.poise > 0.0) { flags |= 4; }
            if f.crit { flags |= 8; }
            if self.clash.on && (self.clash.a == i || self.clash.b == i) { flags |= 16; }
            if f.mercy > 0.0 { flags |= 32; }
            if f.countered { flags |= 64; }
            if f.ext { flags |= 128; }
            if f.duck > 0.0 { flags |= 256; }
            if f.last_stand { flags |= 512; }
            if f.tossing && f.toss_air { flags |= 1024; }
            if f.ai() && f.guard_t > 0.0 && s_dodged(f.state) { flags |= 2048; }
            if f.puppet { flags |= 4096; }
            let m = self.mvd(f.mv);
            let clock = match f.state {
                st::LUNGE => f.t - f.dur,
                st::STRIKE | st::FINISHER | st::CAST => f.t - m.startup,
                st::WINDUP => -f.tele,
                _ => f.t,
            };
            let paired = f.paired > 0 && matches!(f.state, st::STRIKE | st::FINISHER | st::VICTIM);
            self.out_f[i] = FighterOut {
                active: 1.0, uid: f.uid as f32, def: f.def as f32, base_def: f.base_def as f32, team: f.team as f32, ctrl: f.ctrl as f32,
                state: f.state as f32, t: f.t, dur: f.dur, phase: f.phase as f32,
                x: f.p.x, y: f.p.y, z: f.p.z, vx: f.v.x, vy: f.v.y, vz: f.v.z, yaw: f.yaw, pitch: f.pitch,
                hp: f.hp.max(0.0), max_hp: f.max_hp, ki: f.ki, max_ki: d.ki, meter: f.meter,
                mv: ix(f.mv), anim: f.anim, react: f.react, serial: (f.serial % 100000) as f32, target: ix(f.target),
                combo: f.combo as f32, best_combo: f.best as f32, score: f.score.floor(), kos: f.kos as f32,
                telegraph: f.tele, tele_kind: f.tele_kind as f32, grounded: b(f.grounded), flying: b(f.flying), frozen: b(f.freeze > 0.0),
                flash: f.flash, invuln: f.invuln, charge: f.charge, form: b(f.form), form_t: f.form_t,
                guard: b(f.state == st::GUARD), stunned: b(f.state == st::STUN), boost: f.boost, aura: f.aura,
                flow: b(f.combo > 0 && f.combo as f32 >= self.rules.flow_at), crit_ready: b(f.crit),
                finisher_ready: b(f.hero() && self.finisher_ready(i)), threat: f.threat, last_hit_by: ix(f.last_by),
                counters: f.counters as f32, perfects: f.perfects as f32, crits: f.crits as f32, finishers: f.finishers as f32,
                hits_taken: f.hits_taken as f32, variety: f.variety.count_ones() as f32, dmg_dealt: f.dealt, hold_pose: f.hold_pose,
                speed01: f.v.len() / d.fly_speed.max(d.speed).max(1.0),
                clash: if flags & 16 != 0 { if self.clash.a == i { self.clash.pos } else { 1.0 - self.clash.pos } } else { -1.0 },
                look_x: look.x, look_y: look.y, look_z: look.z, combo_t: (f.combo_t / self.rules.combo_timeout.max(0.01)).max(0.0),
                flags: flags as f32,
                clock, lead: f.lead, act: (f.act % 100000) as f32, travel: f.travel, turn: f.turn, partner: ix(f.partner),
                pair: if paired { f.paired as f32 } else { 0.0 }, pair_u: f.pair_u, pair_mv: if paired { ix(f.pair_mv) } else { -1.0 },
                pair_side: f.pair_side, pair_yaw: f.pair_yaw,
                toss: if f.tossing { clamp(f.toss_t / f.toss_dur.max(0.01), 0.0, 1.0) } else { -1.0 },
                beat: f.beat as f32, dazed: b(f.dazed), mark: ix(f.claim), mirror: b(f.mirror), hit_mv: ix(f.last_mv),
            };
        }
        for i in 0..MAX_PROJ {
            let p = self.projs[i];
            if !p.on || p.delay > 0.0 { self.out_p[i].active = 0.0; continue; }
            self.out_p[i] = ProjOut { active: 1.0, x: p.p.x, y: p.p.y, z: p.p.z, vx: p.v.x, vy: p.v.y, vz: p.v.z, radius: p.r, fx: self.moves[p.mv].fx, team: p.team as f32, owner: ix(p.owner), age: p.age, mv: p.mv as f32 };
        }
        for i in 0..MAX_BEAMS {
            let bm = self.beams[i];
            if !bm.on { self.out_b[i].active = 0.0; continue; }
            let e = bm.o + bm.d * bm.len;
            let cl = self.clash.on && (self.clash.a == bm.owner || self.clash.b == bm.owner);
            self.out_b[i] = BeamOut { active: 1.0, owner: ix(bm.owner), x: bm.o.x, y: bm.o.y, z: bm.o.z, ex: e.x, ey: e.y, ez: e.z, radius: bm.r,
                fx: self.moves[bm.mv].fx, t: bm.t, power: clamp(bm.t / 0.12, 0.0, 1.0) * clamp((bm.dur - bm.t) / 0.25, 0.0, 1.0), clash: if cl { 1.0 } else { 0.0 },
                team: bm.team as f32, mv: bm.mv as f32, hit: if bm.hit { 1.0 } else { 0.0 } };
        }
        for (i, p) in self.props.iter().enumerate() {
            self.out_props[i] = PropOut { alive_mask: p.mask as f32, hp: p.hp[0], segs: p.segs as f32, shake: p.shake, version: p.version as f32 };
        }
        for i in 0..MAX_DEBRIS {
            let d = self.rubble.items[i];
            if !d.on { self.out_d[i].active = 0.0; continue; }
            self.out_d[i] = DebrisOut { active: 1.0, x: d.p.x, y: d.p.y, z: d.p.z, rx: d.r.x, ry: d.r.y, rz: d.r.z, size: d.size, kind: d.kind, age: d.age };
        }
        let sg = if self.dir.stage < self.n_stages { self.stages[self.dir.stage] } else { Stage::default() };
        let team = if self.valid(self.dir.hero) { self.f[self.dir.hero].team } else { 0 };
        let dirty = if self.terrain.dirty[0] > self.terrain.dirty[2] { [-1.0; 4] } else { self.terrain.dirty.map(|v| v as f32) };
        self.out_w[0] = WorldOut {
            time: self.time, tick: self.tick as f32, outcome: self.dir.outcome as f32, stage: self.dir.stage as f32, stage_kind: sg.kind,
            stage_t: self.dir.t, stage_tag: sg.tag, stages: self.n_stages as f32, alive_enemies: self.count_foes(team) as f32,
            remaining: self.remaining() as f32, tokens_used: self.f.iter().filter(|f| f.on && f.token > 0).count() as f32,
            clash_active: if self.clash.on { if self.clash.finale { 2.0 } else { 1.0 } } else { 0.0 }, clash_pos: self.clash.pos,
            clash_x: self.clash.at.x, clash_y: self.clash.at.y, clash_z: self.clash.at.z, clash_a: ix(self.clash.a), clash_b: ix(self.clash.b),
            terrain_version: self.terrain.version as f32, dirty_x0: dirty[0], dirty_z0: dirty[1], dirty_x1: dirty[2], dirty_z1: dirty[3],
            destroyed: self.destroyed as f32, craters: self.craters as f32, beat: self.dir.beat as f32, beat_t: self.dir.beat_t,
            slowmo: self.dir.slowmo, end_t: self.dir.end_t, wave_clear: self.dir.wave as f32, props_broken: self.props.iter().filter(|p| p.version > 0).count() as f32,
        };
    }
}
