// Names added by the `late` part of the production. Pure data: no imports.
// Each pose is defined in js/acts/late/gfx/poses.js through kit.POSES; the fallback covers its absence.
export default {
  models: {},
  moves: {
    late_heave: 'windUp',      // two-handed overhead wind-up with a crowbar; params.k 0..1
    late_smash: 'windUp',      // the follow-through of that blow
    late_shield: 'shoo',       // arms flung wide to guard something
    late_modern: 'modern',     // earnest modern dance; params.k selects the figure
    sitDesk: 'slump',        // slumped forward over a desk
    kneelHammer: 'kneelReach', // kneeling and hammering; params.k 0..1 is the lift
    late_toss: 'handsUp',      // hoisting a blanket; params.k 0..1
    late_hold: 'aim',          // giant shears held out in front
    late_scatter: 'raise',     // tipping a can out over the sea
    sitStiff: 'sit',         // sitting perfectly still
  },
  once: {},
  sfx: [],
};
