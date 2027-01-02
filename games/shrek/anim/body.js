// Simulation side of the animator: methods and per-step behaviour added to actors and props
// for contact and paired moves. Pure code, no rendering imports. Keep existing behaviour working.
export function extendActor(Actor) {}
export function extendProp(Prop, Actor) {}
// Called for every actor at the start of each step. Return true to skip the engine's own movement.
export function stepActor(actor, dt) { return false; }
