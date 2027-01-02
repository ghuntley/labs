// Names added by the `late` part of the production. Pure data: no imports.
// Each pose is defined in js/acts/late/gfx/moves.js (or poses.js); the fallback covers its absence.
export default {
  models: {},
  moves: {
    late_heave: 'windUp',      // two-handed overhead wind-up with a crowbar; params.k 0..1
    late_smash: 'windUp',      // the follow-through of that blow
    late_shield: 'shoo',       // arms flung wide to guard something
    late_modern: 'modern',     // earnest modern dance; params.m selects the figure
    sitDesk: 'slump',        // slumped forward over a desk
    kneelHammer: 'kneelReach', // kneeling and hammering; params.k 0..1 is the lift
    late_toss: 'handsUp',      // hoisting a blanket; params.k 0..1
    late_hold: 'aim',          // giant shears held out in front
    late_scatter: 'raise',     // tipping a can out over the sea
    sitStiff: 'sit',         // sitting perfectly still
    late_flung: 'float',       // thrown into the air off a blanket
    late_hair: 'cower',        // clutching one's hair in horror
    late_raise: 'hoist',       // lifting a bowling ball overhead; params.k 0..1
    late_partner: 'embrace',   // guiding a bowler from behind; params.k 0..1
    lieGlass: 'lieFront',      // sprawled face down on a glass table
    late_stir: 'stir',         // stirring a cup on the counter
    late_present: 'cradle',    // holding a small animal up
    bathFlail: 'bath',         // thrashing in the tub
    sitExam: 'sit',            // on an examination table; params.k kicks
    late_tap: 'feel',          // tapping a knee with a reflex hammer
    sitLame: 'sitTable',       // one foot stuck out from under the table
    late_haul: 'grab',         // hauling someone up under the arms
    late_dangle: 'dangle',     // held up, legs hanging
    lieHeap: 'lieSide',        // crumpled on the floor
    late_restrain: 'grab',     // holding someone back from behind
    late_hug: 'embrace',       // a long embrace
  },
  once: {},
  sfx: [],
};
