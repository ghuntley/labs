//! Every record shared with the host is a flat run of f32 fields.
//! The field names are exported so the JavaScript side never hard-codes offsets.

#[macro_export]
macro_rules! table {
    ($name:ident, $names:ident { $($f:ident),* $(,)? }) => {
        #[repr(C)]
        #[derive(Clone, Copy, Default, Debug)]
        pub struct $name { $(pub $f: f32),* }
        pub const $names: &str = concat!($(stringify!($f), ","),*);
        impl $name {
            #[allow(dead_code)]
            pub const LEN: usize = [$(stringify!($f)),*].len();
        }
    };
}

// Global combat rules. Host fills these from the tuning file and the pack.
table!(Rules, RULES_NAMES {
    gravity, step_hz,
    // movement
    accel_time, stop_time, turn_boost, air_accel_time, carry_decay,
    boost_mult, boost_cost, takeoff_speed, snap_dist, hover_min,
    // targeting and lunging
    reach_open, reach_flow, reach_air_mult, cone_deg, vert_weight, lunge_speed, lunge_min, lunge_max,
    close_dist, repeat_penalty, stick_dead,
    // combo
    flow_at, combo_timeout, crit_window, crit_mult, crit_combo, buffer_time, whiff_breaks, finisher_at,
    finisher_cost, variation_bonus, score_hit, score_ko, score_counter, score_perfect,
    // defence
    counter_grace, perfect_window, counter_whiff_time, multi_counter, evade_iframes, evade_time, evade_dist,
    evade_cost, evade_cooldown, mercy_time, hurt_scale, last_stand, escape_after, escape_cost,
    // impact
    hitstop_scale, ko_hitstop, knock_drag, launch_gravity, down_time, getup_time, crash_speed, crash_damage,
    // energy
    ki_regen, charge_rate, beam_hold, beam_clash_push, beam_clash_hold, beam_clash_ai,
    // director
    melee_tokens, ranged_tokens, attack_gap, attack_gap_var, ring_radius, ring_height, ring_spin,
    offscreen_delay, low_hp_relief, first_attack_delay, max_alive, spawn_gap, wave_gap,
    // difficulty and assists
    dmg_taken, dmg_dealt, telegraph_scale, aggression, enemy_hp, auto_counter, generous_counter, auto_skill,
    // destruction
    crater_scale, debris_life, prop_damage, max_crater,
    // match
    respawn_time, intro_time, pvp, no_end, coop_scale,
});

// One move. `kind` selects behaviour; flags modify it.
table!(Move, MOVE_NAMES {
    kind, flags, anim, react, fx,
    startup, active, recover, cancel, hold,
    damage, knock, lift, hitstun, hitstop, stun, reach,
    cost, gain, meter, score, weight, cooldown, windup, below_hp, max_range, min_range,
    // projectiles, beams, bursts
    speed, radius, count, spread, homing, life, ticks, range, crater, prop_dmg, shake,
});

// One fighter archetype.
table!(Def, DEF_NAMES {
    hp, ki, ki_start, speed, fly_speed, radius, height, mass, power, defense, armor, poise,
    can_fly, role, aggression, prefer_range, prefer_alt, guard_chance, evade_chance, counter_chance,
    score, boss, transform_to, transform_cost, transform_time, form_power, form_speed, form_drain,
    lunge_mult, regen, set_start, set_len, ai_gap, vanish_chance, chain, breakout, tenacity,
});

// Entry in a fighter's move set: which slot the move fills.
table!(SetEntry, SET_NAMES { slot, mv });

// Destructible prop: a vertical stack of segments.
table!(PropDef, PROP_NAMES { x, y, z, radius, height, segs, hp, kind, taper, yaw, solid });

// Encounter stage.
table!(Stage, STAGE_NAMES {
    kind, until, value, time_max, time_min, spawn_start, spawn_len,
    ax, ay, az, bx, by, bz, place, floor_a, floor_b, heal, aggression, tokens, dmg_mult, taken_mult,
    flags, beat_move, radius, tag, give_meter, give_ki,
});
table!(Spawn, SPAWN_NAMES { def, count, team, x, y, z, spread, delay, hp_mult, ctrl });

// Per-fighter input written by the host each step.
table!(Input, INPUT_NAMES { mx, my, mz, cx, cy, cz, pressed, held, aim });

// Per-fighter output.
table!(FighterOut, FIGHTER_NAMES {
    active, uid, def, base_def, team, ctrl, state, t, dur, phase,
    x, y, z, vx, vy, vz, yaw, pitch, hp, max_hp, ki, max_ki, meter,
    mv, anim, react, serial, target, combo, best_combo, score, kos,
    telegraph, tele_kind, grounded, flying, frozen, flash, invuln, charge, form, form_t,
    guard, stunned, boost, aura, flow, crit_ready, finisher_ready, threat, last_hit_by,
    counters, perfects, crits, finishers, hits_taken, variety, dmg_dealt, hold_pose, speed01, clash,
    look_x, look_y, look_z, combo_t, flags,
});

table!(ProjOut, PROJ_NAMES { active, x, y, z, vx, vy, vz, radius, fx, team, owner, age, mv });
table!(BeamOut, BEAM_NAMES { active, owner, x, y, z, ex, ey, ez, radius, fx, t, power, clash, team, mv, hit });
table!(PropOut, PROP_NAMES_OUT { alive_mask, hp, segs, shake, version });
table!(DebrisOut, DEBRIS_NAMES { active, x, y, z, rx, ry, rz, size, kind, age });
table!(EventOut, EVENT_NAMES { kind, a, b, x, y, z, dx, dy, dz, v, w, mv });
table!(WorldOut, WORLD_NAMES {
    time, tick, outcome, stage, stage_kind, stage_t, stage_tag, stages, alive_enemies, remaining,
    tokens_used, clash_active, clash_pos, clash_x, clash_y, clash_z, clash_a, clash_b,
    terrain_version, dirty_x0, dirty_z0, dirty_x1, dirty_z1, destroyed, craters, beat, beat_t, slowmo,
    end_t, wave_clear, props_broken,
});
