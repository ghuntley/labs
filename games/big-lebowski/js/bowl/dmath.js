// Arithmetic that gives the same bits in every JavaScript engine, so a throw replays identically anywhere.
// Only + - * / and Math.sqrt are used; the built-in sin, cos, atan2, exp and hypot may differ between engines.
export const PI = 3.141592653589793;
export const DEG = PI / 180;
export const len2 = (x, y) => Math.sqrt(x * x + y * y);
export const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export const cl = (v, a, b) => (v < a ? a : v > b ? b : v);

export function dsin(a) {
  const k = Math.round(a / (2 * PI)); let x = a - k * 2 * PI;
  if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
  const s = x * x;
  return x * (1 + s * (-1 / 6 + s * (1 / 120 + s * (-1 / 5040 + s * (1 / 362880 + s * (-1 / 39916800 + s / 6227020800))))));
}
export const dcos = a => dsin(a + PI / 2);
// atan for any real, accurate to about 1e-6.
export function datan(x) {
  const neg = x < 0; if (neg) x = -x;
  const inv = x > 1; if (inv) x = 1 / x;
  // halve the angle twice: tan(a/2) = x / (1 + sqrt(1 + x^2))
  x = x / (1 + Math.sqrt(1 + x * x)); x = x / (1 + Math.sqrt(1 + x * x));
  const s = x * x;
  let r = 4 * x * (1 + s * (-1 / 3 + s * (1 / 5 + s * (-1 / 7 + s * (1 / 9 + s * (-1 / 11 + s / 13))))));
  if (inv) r = PI / 2 - r;
  return neg ? -r : r;
}
export function datan2(y, x) {
  if (x > 0) return datan(y / x);
  if (x < 0) return y >= 0 ? datan(y / x) + PI : datan(y / x) - PI;
  return y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0;
}
