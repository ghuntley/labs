// How each scanned surface ages and how its edges are made. Plain data, shared by the geometry builder and the shaders.
// wear: 0 none, 1 stone (pales and chips), 2 wood (rubs pale), 3 paint (chips to what lies beneath), 4 metal (polishes bright)
// seam: [width, height] of panels in metres; bevel: chamfer in metres; cut: relief deep enough to carve the silhouette
// gloss: how strongly smudges and scratches mark the roughness; sss: light carried through the surface
const F = {};
const def = (names, o) => { for (const n of names.split(' ')) F[n] = { wear: 0, wearK: 0, seam: null, bevel: 0.008, cut: false, gloss: 0.5, sss: 0, age: 1, ...o }; };

def('stone rock rubble debris cliff cavewall moonrock redrock', { wear: 1, wearK: 0.5, cut: true, bevel: 0, gloss: 0.2 });
def('brick whitebrick block sandstone brickroad cobble roof', { wear: 1, wearK: 0.6, cut: true, bevel: 0, gloss: 0.3 });
def('plasterdmg', { wear: 1, wearK: 0.5, cut: true, bevel: 0.01, gloss: 0.2 });
def('concrete', { wear: 1, wearK: 0.7, seam: [3, 3], seamK: 1, bevel: 0.012, gloss: 0.6 });
def('concwall', { wear: 1, wearK: 0.7, seam: [2.4, 1.2], seamK: 0.8, bevel: 0.012, gloss: 0.4 });
def('pavement', { wear: 1, wearK: 0.6, bevel: 0.012, gloss: 0.4 });
def('plaster plasterworn yellowplaster ceiling', { wear: 3, wearK: 0.6, bevel: 0.008, gloss: 0.35 });
def('planks plankwall darkplanks boards siding', { wear: 2, wearK: 0.7, cut: true, bevel: 0.006, gloss: 0.4 });
def('wood panels paneling floor oldfloor parquet', { wear: 2, wearK: 0.8, bevel: 0.006, gloss: 1 });
def('metal', { wear: 4, wearK: 0.7, seam: [1.2, 0.8], seamK: 1, bevel: 0.005, gloss: 0.9 });
def('rust', { wear: 4, wearK: 0.7, seam: [1.2, 1.2], seamK: 0.8, bevel: 0.005, gloss: 0.6 });
def('tiles floortiles checker marble lino oldlino', { wear: 1, wearK: 0.3, bevel: 0.005, gloss: 1.2, age: 0.6 });
def('floral damask stripe', { seam: [0.53, 0], seamK: 0.35, gloss: 0.3, age: 0.5 });
def('cloth wool velvet hessian check jacquard plaid', { gloss: 0.1, sss: 0.5, age: 0.4, bevel: 0.004 });
def('carpet', { gloss: 0.1, age: 0.6 });
def('snow snowroad', { gloss: 0.3, sss: 0.6, age: 0 });
def('asphalt gravel dirt mud grass drygrass forest sand tracks burnt straw bark aerial', { gloss: 0.3, bevel: 0.01 });

const PLAIN = { wear: 0, wearK: 0, seam: null, bevel: 0.008, cut: false, gloss: 0.5, sss: 0, age: 1 };
export const finishOf = name => F[name] || PLAIN;
export const FINISHES = F;

/** Painted or bare-metal joinery made from a flat colour. */
export const painted = metal => (metal > 0.3 ? { ...PLAIN, wear: 4, wearK: 0.7, gloss: 1.0, bevel: 0.004, seam: [1.0, 1.0], seamK: 0.8 } : { ...PLAIN, wear: 3, wearK: 0.7, gloss: 0.8, bevel: 0.006 });

/** Whether relief of this depth is worth marching on a tier. */
export const marches = (depth, q) => !!q.pom && depth >= (q.pomMin ?? 0.004);

/** The deepest relief a slab of this thickness can hold. */
export const reliefCap = thick => Math.max(0.001, Math.min(1, thick * 0.3));
