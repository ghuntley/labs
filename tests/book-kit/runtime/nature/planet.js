export const PLANETS = {};
export async function createPlanet(ctx, d) { return ctx.handle(d, 'planet'); }
export async function createAsteroids(ctx, d) { return ctx.handle(d, 'asteroids'); }
