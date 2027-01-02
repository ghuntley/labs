//! Enumerations shared with the host. Mirrored in engine/js/consts.js.

pub const MAX_FIGHTERS: usize = 32;
pub const MAX_MOVES: usize = 384;
pub const MAX_DEFS: usize = 48;
pub const MAX_SET: usize = 1536;
pub const MAX_PROPS: usize = 320;
pub const MAX_STAGES: usize = 32;
pub const MAX_SPAWNS: usize = 256;
pub const MAX_PROJ: usize = 160;
pub const MAX_BEAMS: usize = 8;
pub const MAX_DEBRIS: usize = 320;
pub const MAX_EVENTS: usize = 512;
pub const MAX_GRID: usize = 257;
pub const MAX_KEYS: usize = 2048;

pub mod ctrl {
    pub const PLAYER: u8 = 0;
    pub const CROWD: u8 = 1;
    pub const DUELIST: u8 = 2;
    pub const REMOTE: u8 = 3;
    pub const AUTO: u8 = 4;
    pub const DUMMY: u8 = 5;
}

pub mod st {
    pub const FREE: u8 = 0;
    pub const LUNGE: u8 = 1;
    pub const STRIKE: u8 = 2;
    pub const WINDUP: u8 = 3;
    pub const HITSTUN: u8 = 4;
    pub const STUN: u8 = 5;
    pub const LAUNCH: u8 = 6;
    pub const DOWN: u8 = 7;
    pub const GETUP: u8 = 8;
    pub const EVADE: u8 = 9;
    pub const CAST: u8 = 10;
    pub const BEAM_CHARGE: u8 = 11;
    pub const BEAM: u8 = 12;
    pub const CHARGE: u8 = 13;
    pub const TRANSFORM: u8 = 14;
    pub const FINISHER: u8 = 15;
    pub const DEAD: u8 = 16;
    pub const HELD: u8 = 17;
    pub const GUARD: u8 = 18;
    pub const SPAWN: u8 = 19;
    pub const RUSH: u8 = 20;
    pub const VICTIM: u8 = 21;
    pub const WHIFF: u8 = 22;
    pub const FLEE: u8 = 23;
}

pub mod btn {
    pub const STRIKE: u32 = 1;
    pub const COUNTER: u32 = 2;
    pub const EVADE: u32 = 4;
    pub const KI: u32 = 8;
    pub const SPECIAL: u32 = 16;
    pub const CHARGE: u32 = 32;
    pub const BOOST: u32 = 64;
    pub const HEAVY: u32 = 128;
}

pub mod kind {
    pub const MELEE: u8 = 0;
    pub const COUNTER: u8 = 1;
    pub const BLAST: u8 = 2;
    pub const BEAM: u8 = 3;
    pub const BURST: u8 = 4;
    pub const FINISHER: u8 = 5;
    pub const RUSH: u8 = 6;
    pub const HEX: u8 = 7;
    pub const RAIN: u8 = 8;
}

pub mod flag {
    pub const UNBLOCKABLE: u32 = 1;   // red telegraph: evade only
    pub const GUARDBREAK: u32 = 2;    // ignores armor and guard
    pub const LAUNCH: u32 = 4;
    pub const SLAM: u32 = 8;          // drives the target into the ground
    pub const ARMOR: u32 = 16;        // user cannot be interrupted
    pub const VANISH: u32 = 32;       // appear behind the target
    pub const THROUGH: u32 = 64;      // launch aims at nearby props
    pub const EXPLODE: u32 = 128;     // projectile splash
    pub const NO_TOKEN: u32 = 256;
    pub const LIFT: u32 = 512;        // knocks upward
    pub const PIERCE: u32 = 1024;
    pub const DRAIN: u32 = 2048;      // steals ki
    pub const ULTIMATE: u32 = 4096;   // spends the meter
    pub const CHASE: u32 = 8192;      // attacker follows a launched target
    pub const DAZE: u32 = 16384;      // a stun that opens a beatdown
    pub const QUICK: u32 = 32768;     // exempt from the minimum gap between strikes
    pub const EXECUTE: u32 = 65536;   // knocks out an ordinary foe outright
}

pub mod slot {
    pub const LIGHT: u8 = 0;
    pub const HEAVY: u8 = 1;
    pub const GAP: u8 = 2;      // long-range opener
    pub const AIR: u8 = 3;
    pub const COUNTER: u8 = 4;
    pub const FINISHER: u8 = 5;
    pub const BLAST: u8 = 6;
    pub const BEAM: u8 = 7;
    pub const BURST: u8 = 8;
    pub const AI: u8 = 9;
    pub const SMASH: u8 = 10;   // heavy button
    pub const ULTIMATE: u8 = 11;
    pub const STUN: u8 = 12;    // heavy button against the crowd
    pub const BEATDOWN: u8 = 13; // rapid blows on a dazed foe
    pub const ENDER: u8 = 14;   // closes a beatdown
    pub const MULTI: u8 = 15;   // counters two attackers at once
    pub const FLOOR: u8 = 16;   // strikes a foe lying on the ground
    pub const COUNT: usize = 17;
}

pub mod role {
    pub const BRAWLER: u8 = 0;
    pub const BRUTE: u8 = 1;
    pub const BLASTER: u8 = 2;
    pub const DASHER: u8 = 3;
    pub const TRICKSTER: u8 = 4;
    pub const ELITE: u8 = 5;
}

pub mod stage {
    pub const FIGHT: u8 = 0;
    pub const OPENING: u8 = 1;   // both rush together and clash
    pub const CRATER: u8 = 2;    // rival drives the hero down and fires from above
    pub const STANDOFF: u8 = 3;  // quiet beat until the hero transforms
    pub const PURSUIT: u8 = 4;   // rival flees toward anchor b
    pub const FINALE: u8 = 5;    // decisive beam struggle
    pub const REST: u8 = 6;
}

pub mod until {
    pub const CLEARED: u8 = 0;
    pub const RIVAL_HP: u8 = 1;
    pub const TIME: u8 = 2;
    pub const EITHER_HP: u8 = 3;
    pub const NEVER: u8 = 4;
}

pub mod sflag {
    pub const KEEP_RIVAL: u32 = 1;
    pub const GROUNDED: u32 = 2;     // rival prefers the ground
    pub const AIRBORNE: u32 = 4;     // rival prefers the air
    pub const BARRAGE: u32 = 8;      // rival favours ranged moves
    pub const CHECKPOINT: u32 = 16;
    pub const NO_TRANSFORM: u32 = 32;
    pub const FORM: u32 = 64;        // hero enters transformed
    pub const ENDLESS: u32 = 128;
    pub const PASSIVE: u32 = 256;
    pub const CLEAR_ON_EXIT: u32 = 512;
    pub const LEAD: u32 = 1024;      // rival carries the fight to anchor b and keeps it there
}

pub mod ev {
    pub const SWING: u8 = 1;
    pub const HIT: u8 = 2;
    pub const KO: u8 = 3;
    pub const COUNTER: u8 = 4;
    pub const TELEGRAPH: u8 = 5;
    pub const EVADE: u8 = 6;
    pub const PERFECT: u8 = 7;
    pub const WHIFF: u8 = 8;
    pub const COMBO_BREAK: u8 = 9;
    pub const FIRE: u8 = 10;
    pub const EXPLODE: u8 = 11;
    pub const BEAM_CHARGE: u8 = 12;
    pub const BEAM_FIRE: u8 = 13;
    pub const CLASH_START: u8 = 14;
    pub const CLASH_END: u8 = 15;
    pub const BREAK: u8 = 16;
    pub const CRATER: u8 = 17;
    pub const CRASH: u8 = 18;
    pub const LUNGE: u8 = 19;
    pub const VANISH: u8 = 20;
    pub const BLOCK: u8 = 21;
    pub const STUN: u8 = 22;
    pub const FINISHER: u8 = 23;
    pub const TRANSFORM: u8 = 24;
    pub const TRANSFORMED: u8 = 25;
    pub const STAGE: u8 = 26;
    pub const SPAWN: u8 = 27;
    pub const REFUSE: u8 = 28;
    pub const BURST: u8 = 29;
    pub const LAND: u8 = 30;
    pub const TAKEOFF: u8 = 31;
    pub const SHOCKWAVE: u8 = 32;
    pub const BEAT: u8 = 33;
    pub const OUTCOME: u8 = 34;
    pub const DEFLECT: u8 = 35;
    pub const REMOTE_HIT: u8 = 36;
    pub const CHARGE: u8 = 37;
    pub const HEX: u8 = 38;
    pub const FLOW: u8 = 39;
    pub const READY: u8 = 40;
    pub const FINAL_BLOW: u8 = 41;
    pub const BEAM_END: u8 = 42;
    pub const ESCAPE: u8 = 43;
    pub const LAUNCHED: u8 = 44;
    pub const RESPAWN: u8 = 45;
    pub const ARMOR: u8 = 46;
    pub const GRAB: u8 = 47;      // a paired move takes hold
    pub const THUD: u8 = 48;      // a tossed body hits the floor
    pub const BEATDOWN: u8 = 49;
    pub const LAST_STAND: u8 = 50; // the blow that will end the fight is on its way
}

/// How a paired move leaves its victim.
pub mod release {
    pub const TOSS: u8 = 0;
    pub const DOWN: u8 = 1;
    pub const STAND: u8 = 2;
}

/// Where a move may be chosen.
pub mod domain {
    pub const ANY: u8 = 0;
    pub const GROUND: u8 = 1;
    pub const AIR: u8 = 2;
}

/// Whom a move may be chosen against.
pub mod versus {
    pub const ANY: u8 = 0;
    pub const BRAWL: u8 = 1;
    pub const DUEL: u8 = 2;
}
