// Crowds drawn in numbers. See tests/dark-city/ACTS.md.
// `createCrowds(R, { cast, props, perform })` may return any of:
//   cap            most figures a staged crowd may hold (becomes cast.crowdCap)
//   crowd(n, o, plain)   a crowd for `k.crowd`; same shape as cast.crowd. `plain(n, o)` is cast's own. Return null to leave it to cast.
//   ranks(list, o) hundreds of Strangers: list [[x, y, z, yaw, far?]], o { glow, k, scene }.
//                  Returns at once { u: { value }, glow, show(on) } or null to keep the set's own figures.
//   load(info)     awaited before a set is built
//   update(dt, g, stage)
export async function createCrowds() { return null; }
