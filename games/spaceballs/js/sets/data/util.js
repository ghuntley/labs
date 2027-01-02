export const PI = Math.PI, E = PI / 2, W = -PI / 2, S = PI, N = 0;
export const box = (x, z, w, d, h = 3, o = {}) => ({ box: [x, z, w, d], y0: -1, y1: h, ...o });
export const cyl = (x, z, r, h = 3, o = {}) => ({ cyl: [x, z, r], y0: -1, y1: h, ...o });
// Low furniture: blocks bodies, lets the camera through.
export const low = (x, z, w, d, h = 1, o = {}) => box(x, z, w, d, h, { cam: false, ...o });
export const seatc = (x, z, r = 0.3) => cyl(x, z, r, 0.9, { cam: false, soft: true });
export const many = (name, n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => [name + (i + 1), f(i)]));
export const shot = (pos, at, fov = 45, o) => ({ pos, at, fov, ...o });
// Yaw that faces from a to b.
export const toward = (x, z, tx, tz) => +Math.atan2(tx - x, tz - z).toFixed(3);
