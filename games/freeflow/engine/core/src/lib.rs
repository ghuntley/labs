//! Freeflow combat core.
//!
//! The host creates one WebAssembly instance per world, fills the content
//! tables through `ff_ptr`, calls `ff_compile` and `ff_reset`, then drives
//! `ff_step`. All shared records are flat f32 arrays described by `ff_layout`.
#![allow(clippy::too_many_arguments, clippy::needless_range_loop, clippy::new_without_default)]

#[macro_use]
pub mod tables;
pub mod ai;
pub mod combat;
pub mod defs;
pub mod director;
pub mod energy;
pub mod flow;
pub mod math;
pub mod terrain;
pub mod world;

use defs::*;
use math::*;
use tables::*;
use world::{World, NONE};

static mut WORLD: *mut World = core::ptr::null_mut();
static mut LAYOUT: *mut String = core::ptr::null_mut();

#[allow(static_mut_refs)]
fn w() -> &'static mut World {
    unsafe {
        if WORLD.is_null() { WORLD = Box::into_raw(Box::new(World::new())); }
        &mut *WORLD
    }
}

fn layout() -> &'static String {
    unsafe {
        if LAYOUT.is_null() {
            let parts = [("rules", RULES_NAMES), ("move", MOVE_NAMES), ("def", DEF_NAMES), ("set", SET_NAMES), ("prop", PROP_NAMES),
                ("stage", STAGE_NAMES), ("spawn", SPAWN_NAMES), ("input", INPUT_NAMES), ("fighter", FIGHTER_NAMES), ("proj", PROJ_NAMES),
                ("beam", BEAM_NAMES), ("propOut", PROP_NAMES_OUT), ("debris", DEBRIS_NAMES), ("event", EVENT_NAMES), ("world", WORLD_NAMES), ("key", KEY_NAMES)];
            let mut s = String::new();
            for (n, f) in parts { s.push_str(n); s.push(':'); s.push_str(f.trim_end_matches(',')); s.push(';'); }
            s.push_str(&format!("limits:{},{},{},{},{},{},{},{},{},{},{},{},{}", MAX_FIGHTERS, MAX_MOVES, MAX_DEFS, MAX_SET, MAX_PROPS, MAX_STAGES, MAX_SPAWNS, MAX_PROJ, MAX_BEAMS, MAX_DEBRIS, MAX_EVENTS, MAX_GRID, MAX_KEYS));
            LAYOUT = Box::into_raw(Box::new(s));
        }
        &*LAYOUT
    }
}

#[no_mangle] pub extern "C" fn ff_version() -> u32 { 2 }
#[no_mangle] pub extern "C" fn ff_layout() -> *const u8 { layout().as_ptr() }
#[no_mangle] pub extern "C" fn ff_layout_len() -> usize { layout().len() }

#[no_mangle]
pub extern "C" fn ff_ptr(id: u32) -> *mut f32 {
    let w = w();
    match id {
        0 => &mut w.rules as *mut Rules as *mut f32,
        1 => w.moves.as_mut_ptr() as *mut f32,
        2 => w.defs.as_mut_ptr() as *mut f32,
        3 => w.set.as_mut_ptr() as *mut f32,
        4 => w.prop_defs.as_mut_ptr() as *mut f32,
        5 => w.stages.as_mut_ptr() as *mut f32,
        6 => w.spawns.as_mut_ptr() as *mut f32,
        7 => w.inputs.as_mut_ptr() as *mut f32,
        8 => w.out_f.as_mut_ptr() as *mut f32,
        9 => w.out_p.as_mut_ptr() as *mut f32,
        10 => w.out_b.as_mut_ptr() as *mut f32,
        11 => w.out_props.as_mut_ptr() as *mut f32,
        12 => w.out_d.as_mut_ptr() as *mut f32,
        13 => w.events.as_mut_ptr() as *mut f32,
        14 => w.out_w.as_mut_ptr() as *mut f32,
        15 => w.terrain.base.as_mut_ptr(),
        16 => w.terrain.h.as_mut_ptr(),
        17 => w.terrain.scorch.as_mut_ptr(),
        19 => w.keys.as_mut_ptr() as *mut f32,
        _ => w.scratch.as_mut_ptr(),
    }
}

#[no_mangle] pub extern "C" fn ff_compile(moves: u32, defs: u32, props: u32, stages: u32) { w().compile(moves as usize, defs as usize, props as usize, stages as usize); }
#[no_mangle]
pub extern "C" fn ff_terrain(n: u32, size: f32, radius: f32, ceiling: f32, floor: f32) {
    let t = &mut w().terrain; t.n = (n as usize).min(MAX_GRID); t.size = size.max(10.0); t.radius = radius.max(5.0); t.ceiling = ceiling; t.floor = floor;
}
#[no_mangle] pub extern "C" fn ff_reset(seed: u32) { let w = w(); w.reset(seed); w.publish(); }
#[no_mangle] pub extern "C" fn ff_start(stage: u32) { let w = w(); w.start(stage as usize); w.publish(); }
#[no_mangle]
pub extern "C" fn ff_spawn(def: u32, team: u32, c: u32, x: f32, y: f32, z: f32, yaw: f32) -> i32 {
    let i = w().spawn(def as usize, team as u8, c as u8, v3(x, y, z), yaw);
    if i == NONE { -1 } else { i as i32 }
}
#[no_mangle] pub extern "C" fn ff_step(n: u32) -> u32 { let w = w(); for _ in 0..n.min(600) { w.step(); } w.publish(); w.n_events as u32 }
#[no_mangle] pub extern "C" fn ff_publish() -> u32 { let w = w(); w.publish(); w.n_events as u32 }
#[no_mangle] pub extern "C" fn ff_clear_events() { w().n_events = 0; }
#[no_mangle] pub extern "C" fn ff_height(x: f32, z: f32) -> f32 { w().terrain.height(x, z) }

fn idx(i: i32) -> usize { if i < 0 { NONE } else { i as usize } }

/// Out-of-band commands for staging, networking and tools.
#[no_mangle]
pub extern "C" fn ff_cmd(op: u32, a: i32, b: i32, x: f32, y: f32, z: f32, k: f32) -> f32 {
    let w = w();
    let (i, j) = (idx(a), idx(b));
    let ok = w.valid(i);
    let p = v3(x, y, z);
    if !(p.finite() && k.is_finite()) { return 0.0; }
    match op {
        0 => { if ok { w.place(i, p); w.f[i].yaw = k; } }
        1 => { if ok { w.f[i].hp = clamp(x, 0.0, w.f[i].max_hp); if y >= 0.0 { w.f[i].ki = y; } if z >= 0.0 { w.f[i].meter = clamp(z, 0.0, 100.0); } } }
        2 => { if ok { w.remove(i); } }
        3 => { // force a move
            if ok && w.alive(i) && (b as usize) < w.n_moves && b >= 0 {
                let t = idx(k as i32); let t = if w.alive(t) { t } else { NONE };
                w.end_beam(i); w.release_token(i);
                if x > 0.0 && t != NONE { w.windup(i, j, t, x); } else { w.f[i].ki += w.moves[j].cost; w.start_move(i, j, t); let mx = w.def(i).ki; w.f[i].ki = w.f[i].ki.min(mx); }
            }
        }
        4 => { if ok { w.apply_form(i); } }
        5 => { w.crater(p, k, k * 0.25, NONE); }
        6 => { if a >= 0 && (a as usize) < w.props.len() { w.damage_prop(a as usize, (b.max(0) as usize).min(7), 1e9, p, NONE); } }
        7 => { if ok { w.f[i].ctrl = b as u8; w.release_token(i); w.f[i].inp = Input { aim: -1.0, ..Input::default() }; } }
        8 => { // remote pose; velocity and the rest ride in scratch
            if ok {
                let mut s = [0.0f32; 20]; s.copy_from_slice(&w.scratch[..20]);
                if !s.iter().all(|v| v.is_finite()) { return 0.0; }
                let fl = s[8] as u32;
                let want = fl & 2 != 0;
                if want != w.f[i].form { if want { w.apply_form(i); } else { w.revert(i); } }
                let mv = if s[6] >= 0.0 && (s[6] as usize) < w.n_moves { s[6] as usize } else { NONE };
                let m = w.mvd(mv);
                let g = w.terrain.ground(p.x, p.z) + w.half(i);
                let vault = w.rules.vault_time; let pvp = w.rules.pvp > 0.0;
                let f = &mut w.f[i];
                f.p = p; f.yaw = k; f.v = v3(s[0], s[1], s[2]); f.air_t = 0.0;
                let ns = (s[3] as u8).min(st::FLEE);
                let serial = (s[5].max(0.0) as u32) % 100000;
                let changed = ns != f.state || serial != f.serial;
                let (was, was_mv) = (f.state, f.mv);
                // A locally predicted reaction outlives stale samples for a moment.
                if f.puppet { f.hp = clamp(s[7], 0.0, 1.0) * f.max_hp; return 0.0; }
                let keep = f.net_hold > 0.0 && (!matches!(ns, st::HITSTUN | st::STUN | st::LAUNCH | st::DOWN | st::DEAD | st::VICTIM) || (f.dazed && ns == st::HITSTUN) || (f.state == st::DOWN && ns == st::LAUNCH));
                if !keep {
                    if changed { f.t = s[15].max(0.0); }
                    f.state = ns; f.serial = serial; f.mv = mv; f.anim = m.anim; f.react = s[9];
                    f.dur = if s[14] > 0.0 { s[14] } else if mv != NONE { m.startup + m.active + m.recover } else { 0.5 };
                    if changed {
                        let follow = matches!(was, st::LUNGE | st::WINDUP) && matches!(ns, st::STRIKE | st::FINISHER) && was_mv == mv;
                        if !follow { f.act = f.act.wrapping_add(1); f.lead = if matches!(ns, st::LUNGE | st::WINDUP) { f.dur } else { m.startup }; f.travel = if ns == st::LUNGE { f.dur * 10.0 } else { 0.0 }; f.turn = 0.0; }
                        f.paired = 0; f.pair_mv = NONE; f.tossing = false; f.mirror = false; f.pair_side = 1.0;
                        if m.pair_len >= 2.0 && !pvp && matches!(ns, st::STRIKE | st::FINISHER) { f.paired = 1; f.pair_mv = mv; f.pair_yaw = k; }
                        if m.pair_len >= 2.0 && ns == st::VICTIM { f.paired = 2; f.pair_mv = mv; f.t = f.t.max(m.startup); }
                        if ns == st::LAUNCH && (m.toss > 0.0 || m.pair_len >= 2.0) && f.dur < 1.2 && f.dur > 0.0 { f.tossing = true; f.toss_dur = f.dur; f.toss_t = f.t; f.toss_air = p.y - g > 2.5; }
                        let was_dazed = f.dazed && was == st::STUN;
                        f.dazed = ns == st::STUN && (was_dazed || (m.flags as u32) & (flag::DAZE | flag::QUICK) != 0);
                        if ns == st::EVADE { f.phase = if vault > 0.0 && (f.dur - vault).abs() < 0.01 { 2 } else { 0 }; }
                    }
                    if mv != NONE && matches!(ns, st::HITSTUN | st::STUN | st::LAUNCH | st::DOWN | st::VICTIM) && s[9] == 0.0 { f.react = m.react; }
                    f.tele_kind = (s[12] as u8).min(3); f.tele = s[13].max(0.0);
                    if f.tele_kind > 0 { f.attack_id = serial; }
                    if ns != st::EVADE { f.phase = s[16] as u8; }
                    if ns == st::STRIKE && f.t >= m.startup { f.phase = 1; }
                    if f.paired == 2 { f.partner = idx(s[11] as i32); if f.partner >= MAX_FIGHTERS { f.partner = NONE; } }
                    if f.paired == 1 { f.partner = idx(s[11] as i32); if f.partner >= MAX_FIGHTERS { f.partner = NONE; } }
                    if ns != st::BEAM_CHARGE && ns != st::TRANSFORM && ns != st::CHARGE { f.charge = 0.0; }
                }
                f.hp = clamp(s[7], 0.0, 1.0) * f.max_hp;
                f.flying = fl & 1 != 0; f.grounded = !f.flying && (ns != st::LAUNCH) && (ns != st::DEAD || p.y - g < 0.4);
                f.boost = if fl & 4 != 0 { 1.0 } else { 0.0 };
                f.aura = if fl & 8 != 0 { 1.0 } else if fl & 2 != 0 { 0.55f32.max(f.boost * 0.8) } else { f.boost * 0.8 };
                f.invuln = if fl & 16 != 0 { 0.2 } else { 0.0 };
                f.pitch = s[10];
                f.target = idx(s[11] as i32); if f.target != NONE && f.target >= MAX_FIGHTERS { f.target = NONE; }
            }
        }
        9 => { // damage arriving from the network: a = attacker, b = victim
            // scratch: move, force, mode (0 judged here, 1 forced, 2 already scaled and final)
            if w.alive(j) {
                let mv = w.scratch[0] as i32; let mv = if mv >= 0 && (mv as usize) < w.n_moves { mv as usize } else { NONE };
                let force = clamp(w.scratch[1], 0.0, 3.0); let mode = w.scratch[2];
                let src = if ok { i } else { NONE };
                if mode > 1.5 {
                    w.f[j].raw = true;
                    let busy = matches!(w.f[j].state, st::FINISHER | st::TRANSFORM | st::HELD);
                    let hit = if busy {
                        if !w.f[j].ext { let fl = (w.f[j].floor_hp * w.f[j].max_hp).min(w.f[j].hp); w.f[j].hp = (w.f[j].hp - k.max(0.0)).max(fl); }
                        true
                    } else { w.apply_hit(src, j, mv, k.max(0.0), p.norm_or(UP), force, true) };
                    w.f[j].raw = false;
                    if w.f[j].hp <= 0.0 && w.f[j].state != st::DEAD { w.knock_out(src, j, p.norm_or(UP), 20.0); }
                    return if hit { 1.0 } else { 0.0 };
                }
                if w.f[j].ext { return 0.0; }
                return if w.apply_hit(src, j, mv, k, p.norm_or(UP), force, mode > 0.0) { 1.0 } else { 0.0 };
            }
        }
        10 => { if ok { w.f[i].ext = b != 0; } }
        11 => {
            if w.alive(i) {
                w.f[i].ext = false; w.f[i].floor_hp = 0.0; let by = if w.valid(j) { j } else { NONE };
                let o = w.f[i]; let soft = w.rules.toss_cap > 0.0 && w.brawler(i) && !o.flying && w.altitude(i) < 2.5;
                w.knock_out(by, i, p.norm_or(UP), k.max(10.0));
                if soft {
                    w.f[i].p = o.p; w.f[i].ground_born = true; w.f[i].react = o.react;
                    if o.state == st::DOWN { let x = &mut w.f[i]; x.v = ZERO; x.grounded = true; x.yaw = o.yaw; }
                    else if o.tossing { let x = &mut w.f[i]; x.tossing = true; x.toss_from = o.toss_from; x.toss_to = o.toss_to; x.toss_dur = o.toss_dur; x.toss_t = o.toss_t; x.toss_h = o.toss_h; x.toss_air = false; x.yaw = o.yaw; x.dir = o.dir; x.v = o.v; }
                    else { w.toss(i, p, 2.2, 0.0, by); }
                }
            }
        }
        12 => { if ok { w.f[i].enter(st::HELD, 0.0); w.f[i].hold_pose = x; w.f[i].v = ZERO; } }
        13 => { if ok { w.f[i].enter(st::FREE, 0.0); w.f[i].hold_pose = 0.0; } }
        14 => { if (a as usize) < w.n_stages && a >= 0 { w.dir.running = true; w.dir.outcome = 0; w.enter_stage(a as usize); } }
        15 => { if ok { w.f[i].combo = x.max(0.0) as u32; w.f[i].credit = w.f[i].combo; w.f[i].combo_t = w.rules.combo_timeout; w.f[i].best = w.f[i].best.max(w.f[i].combo); } }
        16 => { w.terrain.clean(); }
        17 => { if ok { w.f[i].queued = 0; w.f[i].queued_t = 0.0; w.f[i].ki_down = false; w.f[i].presses = 0; w.inputs[i].pressed = 0.0; w.inputs[i].held = 0.0; } }
        18 => { if ok { w.f[i].max_hp = x.max(1.0); w.f[i].hp = w.f[i].max_hp * clamp(y, 0.0, 1.0); } }
        19 => { if ok { w.launch(i, p, k.max(0.3), NONE); } }
        20 => { // cosmetic bolt from a remote fighter
            if ok && b >= 0 && (b as usize) < w.n_moves { let t = idx(k as i32); let t = if w.alive(t) { t } else { NONE }; let o = w.muzzle(i); let sp = w.moves[j].speed.max(5.0); let d = p.norm_or(UP); let q = w.spawn_proj(i, j, t, o, d * sp, 0.0); w.projs[q].ghost = true; let r = w.moves[j].radius; w.emit(ev::FIRE, i, t, o, d, r, 0.0, j); }
        }
        21 => { if ok { w.f[i].respawn = x; if w.f[i].state == st::DEAD && y > 0.0 { w.revive(i); } } }
        22 => { if ok { w.f[i].floor_hp = x; w.f[i].invuln = w.f[i].invuln.max(y); } }
        23 => { w.finish(a as u8); }
        24 => { if ok { w.dir.rival = i; } }
        25 => { if !ok { return -1.0; } let t = w.select(i, p, w.reach(i)); return if t == NONE { -1.0 } else { t as f32 }; }
        26 => { if ok { w.f[i].ai_cd = x; } }
        27 => { if ok { w.f[i].home = p; } }
        28 => { // stun from a remote parry
            if w.alive(i) { w.end_beam(i); w.f[i].enter(st::STUN, x.clamp(0.1, 3.0)); w.f[i].react = 3.0; w.break_combo(i, 3.0); }
        }
        29 => { if ok { w.f[i].v = p; } }
        30 => { if ok { w.f[i].score = x; w.f[i].kos = y as u32; } }
        31 => { if ok { w.start_transform(i); } }
        32 => { // remote beam, cosmetic
            if ok {
                if b >= 0 && (b as usize) < w.n_moves {
                    if w.f[i].beam == NONE { let t = idx(k as i32); w.f[i].mv = j; w.f[i].target = if w.alive(t) { t } else { NONE }; w.f[i].dir = p; w.fire_beam(i, true); }
                } else { w.end_beam(i); }
            }
        }
        33 => { if ok { w.f[i].team = b as u8; } }
        34 => { if ok { w.f[i].dmg_mult = x; w.f[i].taken_mult = y; } }
        35 => { // hand a mirrored fighter to local control, or take it away
            if ok {
                w.end_beam(i); w.release_token(i);
                let f = &mut w.f[i]; f.ctrl = b as u8; f.inp = Input { aim: -1.0, ..Input::default() }; f.net_hold = 0.0; f.countered = false; f.partner = NONE; f.v = ZERO; f.unpair(); f.tossing = false; f.puppet = false;
                if f.state != st::DEAD { f.enter(st::FREE, 0.0); f.grounded = !f.flying; f.ai_cd = 0.8; }
                f.serial %= 100000;
            }
        }
        36 => { // a remote player countered this fighter, or holds it for `x` seconds
            if w.alive(i) && w.f[i].ai() && w.f[i].state != st::VICTIM { w.release_token(i); w.end_beam(i); let f = &mut w.f[i]; f.enter(st::HITSTUN, if x > 0.0 { x.clamp(0.2, 4.0) } else { 0.7 }); f.react = 3.0; f.v = ZERO; f.ai_chain = 0; f.armor_t = 0.0; f.poise = 0.0; }
        }
        37 => { if ok { w.f[i].flash = x; } }
        38 => { // clear the field of bolts and beams
            for q in &mut w.projs { q.on = false; }
            for q in 0..MAX_FIGHTERS { w.end_beam(q); }
        }
        39 => { if ok { w.f[i].invuln = x; } }
        40 => { // daze a fighter as a stun would
            if w.alive(i) { w.release_token(i); w.end_beam(i); let f = &mut w.f[i]; f.enter(st::STUN, x.clamp(0.1, 10.0)); f.dazed = true; f.poise = 0.0; f.v = ZERO; }
        }
        _ => {}
    }
    0.0
}
