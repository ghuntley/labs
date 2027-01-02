// Shared numbering between the generator and the shaders.

// Floats per piece instance (6 x vec4).
//  0 x y z yaw            origin in the building's reference frame
//  4 sx sy sz slot        size; building record
//  8 flags mat colA colB
// 12 q0 q1 q2 q3          meaning depends on kind; q0..q2 also drive parametric templates
// 16 r0 r1 r2 r3
// 20 seed order tilt key  key >= 0 ties the motion of several pieces together (see glsl.js)
export const STRIDE = 24;

// flags
export const V_SHAFT = 0, V_BASE = 1, V_TOP = 2, V_SPAN = 3, V_SPANB = 4, V_FILL = 5; // bits 0..2
export const F_SX = 8, F_SZ = 16;      // stretch local x / z with the footprint
export const F_LAYER = 32;             // belongs to the incoming style
export const F_RIGID = 64;             // turns as one body about its pivot
export const F_NOCLIP = 128;
export const F_SLIDE = 256;            // slides while the building works
export const F_SPROUT = 512;           // grows in with `order`
export const F_CORE = 1024;            // inner mass: swaps at once during morph
export const F_ATTACH = 2048;          // hangs on a wall: folds away when its storey is buried
export const F_SPIN = 4096;            // turns about its own axis while the machines work
export const F_PUSH = 8192;            // pushes out of the wall in sequence
export const F_LOOSE = 16384;          // may be knocked askew by damage
export const F_NOSKEW = 32768;
export const F_FLIP = 65536;           // mirror x
export const F_HINGE = 131072;         // unfolds about its x axis when sprouting
export const F_BIG = 262144;           // large piece: morph is resolved per pixel

// kinds
export const K_SOLID = 0, K_FACADE = 1, K_PANE = 2, K_SIGN = 3, K_GLOW = 4, K_MACHINE = 5, K_ROOF = 6, K_CLOTH = 7, K_CLOCK = 8,
  K_BULBS = 9, K_GRILLE = 10, K_PANEL = 11, K_POSTER = 12, K_GLASS = 13, K_DECAL = 14, K_WATER = 15, K_WORKS = 16;

// template material slots
export const SL_A = 0, SL_B = 1, SL_IRON = 2, SL_GLOW = 3, SL_PANE = 4, SL_WOOD = 5, SL_DARK = 6, SL_BRASS = 7, SL_STONE = 8, SL_ROOF = 9, SL_FRONT = 10, SL_GLOW2 = 11, SL_RUST = 12, SL_WHITE = 13, SL_RED = 14, SL_BLACKGLASS = 15;

export const M_FRONT = 16, M_ROOFED = 64; // c bits of packMat: kind on the front only; the top face is roof
export const packMat = (kind, a = 0, b = 0, c = 0) => kind + a * 32 + b * 1024 + c * 32768;

// Building record: texels per building.
export const REC = 20;

// Facade descriptor: texels.
export const FREC = 8;
export const F_WORKS = 1048576;        // machinery shown only while the building moves
export const F_HUNG = 2097152;         // based on the street storey but carried by the shaft: folds away when the roof drops below it
export const F_PARAM = 524288;         // q0..q2 drive a parametric template

// Facade descriptor fields are listed in Facades.get (builder.js).
// Window head shapes
export const SH_RECT = 0, SH_ARCH = 1, SH_POINT = 2, SH_ROUND = 3, SH_SEG = 4, SH_CHAMFER = 5;
