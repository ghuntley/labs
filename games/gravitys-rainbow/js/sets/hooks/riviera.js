// Optional behaviour for this set: moving parts, custom meshes, reactions to story events.
export default async function hook(engine, set) { return { update(dt, t) {}, event(name, ...args) {}, dispose() {} }; }
