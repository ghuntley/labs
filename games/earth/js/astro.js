// Low-precision solar and lunar ephemerides (Astronomical Almanac formulae).
import { DEG, dirFromLatLon, cross, dot, east } from './geo.js';

const rev = (x) => ((x % 360) + 360) % 360;

export function gmst(ms) {
  const d = ms / 86400000 + 2440587.5 - 2451545.0;
  return rev(280.46061837 + 360.98564736629 * d) * DEG;
}
function eclToEq(lon, lat, d) {
  const e = (23.439 - 0.0000004 * d) * DEG;
  const x = Math.cos(lat) * Math.cos(lon), y = Math.cos(lat) * Math.sin(lon), z = Math.sin(lat);
  const ye = y * Math.cos(e) - z * Math.sin(e), ze = y * Math.sin(e) + z * Math.cos(e);
  return { ra: Math.atan2(ye, x), dec: Math.asin(ze) };
}
const days = (ms) => ms / 86400000 + 2440587.5 - 2451545.0;

export function sunEcliptic(ms) {
  const d = days(ms), g = rev(357.528 + 0.9856003 * d) * DEG, L = rev(280.46 + 0.9856474 * d);
  return rev(L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
}
// Unit vector toward the sun in the Earth-fixed frame.
export function sunDir(ms) {
  const { ra, dec } = eclToEq(sunEcliptic(ms), 0, days(ms));
  return dirFromLatLon(dec, ra - gmst(ms));
}
export function moonDir(ms) {
  const d = days(ms);
  const L = rev(218.316 + 13.176396 * d), M = rev(134.963 + 13.064993 * d) * DEG, F = rev(93.272 + 13.22935 * d) * DEG;
  const lon = (L + 6.289 * Math.sin(M)) * DEG, lat = 5.128 * Math.sin(F) * DEG;
  const { ra, dec } = eclToEq(lon, lat, d);
  return dirFromLatLon(dec, ra - gmst(ms));
}
// Rotation taking Earth-fixed directions to the celestial frame (column-major mat3).
export function starRotation(ms) {
  const a = gmst(ms), c = Math.cos(a), s = Math.sin(a);
  // celestial: x toward RA 0, y north, z = -y_eq. lon_fixed = ra - gmst => ra = lon + gmst.
  // fixed (x, z) = (cos lon, -sin lon); celestial (x, z) = (cos ra, -sin ra)
  // cx = x c + z s ; cz = z c - x s
  return [c, 0, -s, 0, 1, 0, s, 0, c];
}

// A sun direction giving local solar elevation and azimuth at n, keeping the
// real declination when possible: returns the time on the same day.
export function timeForSun(ms, n, wantElevDeg, morning = true) {
  const day0 = Math.floor(ms / 86400000) * 86400000;
  let best = ms, bestErr = 1e9, noon = ms, maxE = -2;
  const samples = [];
  for (let i = 0; i < 288; i++) {
    const t = day0 + i * 300000, e = dot(sunDir(t), n);
    samples.push(e);
    if (e > maxE) { maxE = e; noon = i; }
  }
  const want = Math.min(Math.sin(wantElevDeg * DEG), maxE - 0.01);
  for (let k = 0; k < 144; k++) {
    const i = (((noon + (morning ? -k : k)) % 288) + 288) % 288;
    const err = Math.abs(samples[i] - want);
    if (err < bestErr) { bestErr = err; best = day0 + i * 300000; }
  }
  return best;
}

// Choose an hour when the sun rakes across a view from the side.
// heading: view direction in radians. Returns a timestamp.
export function scenicTime(ms, n, heading, wantElevDeg) {
  const year = new Date(ms).getUTCFullYear();
  const e = east(n), no = cross(n, e);
  let best = ms, bestScore = -1e9;
  const seasons = [ms, Date.UTC(year, n[1] > 0 ? 5 : 11, 21), Date.UTC(year, 2, 20)];
  for (let k = 0; k < seasons.length; k++) {
    const day0 = Math.floor(seasons[k] / 86400000) * 86400000;
    for (let i = 0; i < 144; i++) {
      const t = day0 + i * 600000, s = sunDir(t), el = Math.asin(dot(s, n)) / DEG;
      if (el < 4) continue;
      const az = Math.atan2(dot(s, e), dot(s, no));
      let rel = Math.abs(az - heading) % (2 * Math.PI); if (rel > Math.PI) rel = 2 * Math.PI - rel;
      rel /= DEG; // 0 = into the sun, 180 = sun behind the camera
      const sc = -Math.abs(el - wantElevDeg) * 1.0 - Math.abs(rel - 105) * 0.35 - (rel < 50 ? 30 : 0) - k * 6;
      if (sc > bestScore) { bestScore = sc; best = t; }
    }
    if (bestScore > -12) break;
  }
  return best;
}
