// Rocky, after the book: a pentagonal carapace of brown-black granite-like skin, a thick
// greenish-brown shirt with five armholes and an opening on top, a raised rocky pentagon
// with five radiator slits, and three triangular jointed fingers to a hand.
// Limbs run along +y with their outer side toward +z. Legs leave the body at 126° + 72° steps.
#include "sculpt.h"

Part PARTS[] = {
  {"body", {-0.32f, -0.17f, -0.32f}, {0.32f, 0.22f, 0.32f}, 0.0035f, 0.02f, 0.12f, 14000, 1},
  {"upper", {-0.12f, -0.1f, -0.12f}, {0.12f, 0.45f, 0.12f}, 0.0028f, 0.016f, 0.08f, 2600, 1},
  {"upper2", {-0.12f, -0.1f, -0.12f}, {0.12f, 0.45f, 0.12f}, 0.0028f, 0.016f, 0.08f, 2600, 0.8f},
  {"lower", {-0.1f, -0.09f, -0.1f}, {0.1f, 0.48f, 0.12f}, 0.0026f, 0.016f, 0.08f, 2600, 1},
  {"lower2", {-0.1f, -0.09f, -0.1f}, {0.1f, 0.48f, 0.12f}, 0.0026f, 0.016f, 0.08f, 2600, 0.8f},
  {"hand", {-0.07f, -0.05f, -0.07f}, {0.07f, 0.1f, 0.07f}, 0.0018f, 0.01f, 0.05f, 900, 1.2f},
  {"finger", {-0.035f, -0.03f, -0.035f}, {0.035f, 0.08f, 0.035f}, 0.0013f, 0.007f, 0.03f, 420, 1.4f},
  {"tip", {-0.03f, -0.025f, -0.035f}, {0.03f, 0.08f, 0.03f}, 0.0012f, 0.007f, 0.03f, 420, 1.4f},
  {"tip2", {-0.03f, -0.025f, -0.035f}, {0.03f, 0.08f, 0.05f}, 0.0012f, 0.007f, 0.03f, 500, 1.4f},
  {"cooler", {-0.2f, 0.05f, -0.2f}, {0.2f, 0.3f, 0.2f}, 0.003f, 0.012f, 0.08f, 2500, 0.7f},
};
int NPARTS = sizeof(PARTS) / sizeof(Part);
const float A0 = (90 + 36) * PI / 180;

// ---- stone
// Plates of crust, each tilted its own way, with grooves between.
static float crust(V p, float s, float amp, float seed) {
  V w = p * s + V(seed); w += V(noise(w * 0.7f), noise(w * 0.7f + V(5)), noise(w * 0.7f + V(9))) * 0.35f;
  Cell c = cells(w); float e = c.f2 - c.f1;
  V tilt(rnd(c.id) - 0.5f, rnd(hsh(c.id)) - 0.5f, rnd(hsh(c.id + 7)) - 0.5f);
  float h = rnd(hsh(c.id + 3)), open = 0.35f + 0.65f * ss(-0.2f, 0.3f, noise(w * 0.45f + V(3)));
  return amp * open * (ss(0.0f, 0.16f, e) * (0.5f + 0.5f * h) + dot(w - c.c, tilt) * 1.3f * ss(0, 0.2f, e) - 0.6f);
}
static float stone(V p, float k, bool fine, float seed) {
  V s(p.x, p.y * 0.75f, p.z);
  float d = fbm(p * (11 / k) + V(seed), 3) * 0.016f * k + crust(s, 17 / k, 0.0075f * k, seed);
  if (fine) d += crust(s, 55 / k, 0.0018f * k, seed + 3) + fbm(p * (150 / k), 3) * 0.0013f * k + (ridge(p * (40 / k) + V(seed), 3) - 0.45f) * 0.004f * k;
  return d;
}

// ---- body
static float pentaR(V p, float r, float soft) { // rounded pentagon, corners toward the legs
  V q = rotY(p, -A0); float g = sdNgon(q.x, q.z, 5, r * 0.86f), c = len2(p.x, p.z) - r; return mix(g, c, soft);
}
static float core(V p) {
  float y = p.y, prof = y > 0 ? 1 - 0.42f * powf(sat(y / 0.15f), 2.2f) : 1 - 0.4f * powf(sat(-y / 0.13f), 2.0f);
  float d = extrude(pentaR(p, 0.255f * prof, 0.45f), y - 0.005f, 0.135f, 0.07f) * 0.8f;
  return d;
}
static float slits(V p) {
  V q = fold(p, 5, A0 + PI / 5); q.x -= 0.07f; q = rotZ(q - V(0, 0.17f, 0), 0.2f);
  float w = 0.012f * (1 - 0.6f * powf(sat(fabsf(q.x) / 0.045f), 2));
  return sdBox(q - V(0, 0.02f, 0), V(0.042f, 0.05f, w), 0.005f);
}
static float crown(V p, bool fine) {
  V q = rotY(p, -A0);
  float g = sdNgon(q.x, q.z, 5, 0.118f - max(0.f, p.y - 0.15f) * 0.9f);
  float d = extrude(g, p.y - 0.12f, 0.062f, 0.016f);
  d -= 0.012f * ss(0.13f, 0.0f, len2(p.x, p.z)) * ss(0.12f, 0.17f, p.y);
  // ridges running out to each leg
  V l = fold(p, 5, A0);
  V r = l; r.z *= 0.8f;
  float rg = sdCap(r, V(0.07f, 0.172f, 0), V(0.17f, 0.1f, 0), 0.014f, 0.02f);
  d = smin(d, rg, 0.03f);
  d = smin(d, sdEll(p - V(0, 0.185f, 0), V(0.03f, 0.016f, 0.03f)), 0.015f);
  d -= stone(p, 0.7f, fine, 1.3f) * 0.6f;
  d = max(d, 0.1f - p.y);
  if (fine) d += (0.5f + 0.5f * sinf(g * 420 + fbm(p * 20) * 6)) * 0.0012f;
  return smax(d, -slits(p), 0.006f);
}
static float bodyRock(V p, bool fine) {
  float d = core(p) + 0.012f;
  V l = fold(p, 5, A0);
  d = smin(d, sdEll(l - V(0.2f, 0, 0), V(0.06f, 0.07f, 0.075f)), 0.04f);
  d = smin(d, crown(p, fine), 0.015f);
  return d;
}
static float folds(V p, float a) {
  // cloth pulled between the armholes and gathered at the collar
  float r = len2(p.x, p.z), ph = (a - A0) * 5;
  float between = 0.5f - 0.5f * cosf(ph);
  float n = fbm(p * 7, 3);
  float f = sinf(p.y * 75 + n * 5 + between * 3) * between * ss(0.14f, 0.02f, fabsf(p.y + 0.01f));
  float g = sinf(ph * 5 + n * 4) * ss(0.26f, 0.17f, r) * ss(0.05f, 0.12f, p.y);
  float h = sinf(ph * 3 + p.y * 40 + n * 6) * ss(-0.02f, -0.1f, p.y);
  return f * 0.006f + g * 0.004f + h * 0.005f + n * 0.008f;
}
static float shirtCut(V p) { // negative where the shirt is open
  V q = rotY(p, -A0);
  float top = mix(sdNgon(q.x, q.z, 5, 0.15f), len2(p.x, p.z) - 0.168f, 0.5f); top = max(top, -p.y);
  V l = fold(p, 5, A0); float arm = max(len2(l.y, l.z) - 0.078f, 0.1f - l.x);
  return min(top, arm);
}
static float shirt(V p, bool fine) {
  float a = atan2f(p.z, p.x), cut = shirtCut(p);
  float d = core(p) - 0.016f - folds(p, a);
  // rolled hems
  d -= 0.009f * ss(0.03f, 0.008f, cut) ;
  // a stitched band and seams
  float band = ss(0.022f, 0.016f, fabsf(p.y + 0.075f));
  d -= band * 0.005f;
  if (fine) {
    V l = fold(p, 5, A0 + PI / 5); d += 0.0025f * ss(0.004f, 0.0f, fabsf(l.z)) * ss(0.0f, 0.05f, cut);
    d += 0.0015f * ss(0.003f, 0.0f, fabsf(cut - 0.03f));
    d -= fbm(p * 60, 2) * 0.0012f;
  }
  d = smax(d, -cut, 0.008f);
  // pouches between the arms
  int id; V m = fold(p, 5, A0 + PI / 5, &id);
  if (id == 1 || id == 3 || id == 4) {
    V c = rotZ(m - V(0.245f, -0.045f, 0.0f), 0.25f);
    float b = sdBox(c, V(0.022f, 0.045f, 0.05f), 0.016f) - fbm(c * 40, 2) * 0.003f;
    float flap = sdBox(c - V(0.006f, 0.028f, 0), V(0.022f, 0.022f, 0.054f), 0.012f);
    d = smin(d, min(b, flap), 0.006f);
  }
  return d;
}
static float bodyMetal(V p) {
  int id; V m = fold(p, 5, A0 + PI / 5, &id); float d = 1;
  if (id == 1 || id == 3 || id == 4) { V c = rotZ(m - V(0.245f, -0.045f, 0.0f), 0.25f); d = sdCyl(rotZ(c - V(0.03f, 0.012f, 0), PI / 2), 0.011f, 0.005f, 0.002f); }
  else { // a pair of tools in a loop
    V c = rotZ(m - V(0.25f, -0.04f, 0.0f), 0.2f);
    d = min(sdCap(c, V(0.005f, -0.07f, -0.018f), V(0.005f, 0.06f, -0.018f), 0.009f), sdCap(c, V(0.008f, -0.05f, 0.016f), V(0.008f, 0.075f, 0.02f), 0.012f, 0.008f));
    d = min(d, sdBox(c - V(0.008f, 0.08f, 0.02f), V(0.012f, 0.014f, 0.02f), 0.004f));
    d = min(d, sdCyl(c - V(0.005f, -0.03f, -0.018f), 0.014f, 0.03f, 0.004f));
  }
  return d;
}

// ---- limbs
static float limb(V p, float L, float r0, float r1, float bulge, float seed, bool fine, float knob) {
  float t = sat(p.y / L), a = atan2f(p.z, p.x);
  float r = mix(r0, r1, t) * (1 + bulge * sinf(powf(t, 0.7f) * PI));
  r *= 1 + 0.13f * cosf(3 * (a - PI / 2)) + 0.04f * cosf(7 * a + t * 3);
  // growth segments, each overlapping the next
  float seg = fract(t * 3.5f + 0.3f + noise(p * 6 + V(seed)) * 0.25f + 0.12f * cosf(a - PI / 2));
  float env = ss(0.08f, 0.2f, t) * ss(0.97f, 0.85f, t);
  r *= 1 + (0.16f * (seg * seg) - 0.06f) * env - 0.08f * ss(0.12f, 0.0f, min(t, 1 - t));
  float bow = sinf(t * PI) * 0.012f;
  V q(p.x, p.y, (p.z - bow) * 0.92f);
  float d = max(len2(q.x, q.z) - r, max(-p.y, p.y - L)) * 0.85f;
  d = smin(d, sdSphere(p, r0 * knob), 0.02f);
  d = smin(d, sdSphere(p - V(0, L, 0), r1 * 0.95f), 0.02f);
  // a keel of knobs along the outside
  for (int i = 0; i < 3; i++) { float u = (L < 0.4f ? 0.36f + i * 0.22f : 0.25f + i * 0.26f) + (rnd(hsh(i + (int)(seed * 10))) - 0.5f) * 0.08f, rr = mix(r0, r1, u) * (1 + bulge * 0.8f);
    float sx = (rnd(hsh(i * 7 + (int)seed)) - 0.5f) * 1.2f; V o(sinf(sx), 0, cosf(sx));
    d = smin(d, sdCap(p, o * (rr * 0.8f) + V(0, u * L - 0.03f, 0), o * (rr * 1.25f) + V(0, u * L + 0.025f, 0), rr * 0.4f, rr * 0.14f), 0.012f); }
  return d - stone(p, 0.9f, fine, seed);
}
static float sleeve(V p, bool fine) {
  float a = atan2f(p.z, p.x), edge = 0.06f + 0.012f * sinf(a * 2 + 1);
  float r = 0.094f - p.y * 0.1f + 0.004f * sinf(p.y * 110 + noise(p * 12) * 3) + 0.003f * sinf(a * 7);
  float d = max(len2(p.x, p.z) - r, p.y - edge);
  d = smin(d, sdTorus(p - V(0, edge - 0.006f, 0), r - 0.004f, 0.011f), 0.006f);
  d = max(d, -p.y - 0.0f); d = smin(d, max(sdSphere(p, 0.09f), p.y), 0.01f);
  if (fine) d -= fbm(p * 60, 2) * 0.0012f;
  return d;
}
static float lowerRock(V p, float seed, bool fine) {
  float d = limb(p, 0.42f, 0.054f, 0.034f, 0.22f, seed, fine, 1.08f);
  // elbow cap
  float cap = sdEll(rotX(p - V(0, 0.0f, 0.035f), 0.5f), V(0.05f, 0.065f, 0.04f)) - stone(p, 0.6f, fine, seed + 4) * 0.7f;
  d = smin(d, cap, 0.012f);
  // wrist collar
  d = smin(d, sdTorus(p - V(0, 0.385f, 0), 0.033f, 0.009f), 0.01f);
  return d;
}
static float handRock(V p, bool fine) {
  float d = sdEll(p - V(0, 0.025f, 0), V(0.038f, 0.045f, 0.038f)); d = smin(d, sdSphere(p, 0.032f), 0.01f);
  V q = fold(p, 3, PI / 2);
  d = smin(d, sdCap(q, V(0.0f, 0.02f, 0), V(0.026f, 0.058f, 0), 0.024f, 0.021f), 0.012f);
  return d - stone(p, 0.5f, fine, 7.7f) * 0.7f;
}
static float triSec(V p, float r) { // rounded triangle, flat side inward (-z)
  float g = sdNgon(p.z, p.x, 3, r * 0.62f); return mix(g, len2(p.x, p.z) - r, 0.35f) - r * 0.1f;
}
static float fingerRock(V p, bool fine) {
  float t = sat(p.y / 0.052f), r = mix(0.021f, 0.018f, t) * (1 + 0.12f * sinf(t * PI));
  float d = extrude(triSec(p, r), p.y - 0.026f, 0.03f, 0.008f);
  d = smin(d, sdSphere(p, 0.019f), 0.008f); d = smin(d, sdSphere(p - V(0, 0.052f, 0), 0.016f), 0.008f);
  d = smin(d, sdEll(p - V(0, 0.03f, 0.012f), V(0.012f, 0.022f, 0.012f)), 0.006f);
  return d - stone(p, 0.4f, fine, 3.3f) * 0.5f;
}
static float tipRock(V p, bool fine, bool crag) {
  float t = sat(p.y / 0.062f); V q = p; q.z += t * t * 0.014f;
  float r = mix(0.018f, 0.004f, powf(t, 1.3f));
  float d = max(triSec(q, r), max(-p.y, p.y - 0.064f)) * 0.9f;
  d = smin(d, sdSphere(p, 0.0165f), 0.006f);
  if (crag) d = smin(d, sdCap(p, V(0.004f, 0.02f, 0.008f), V(0.008f, 0.034f, 0.026f), 0.01f, 0.005f), 0.006f);
  return d - stone(p, 0.4f, fine, crag ? 9.1f : 5.5f) * 0.45f;
}
// the life-support unit worn over the radiator inside the ball
static float cooler(V p, bool fine) {
  V q = rotY(p, -A0); float g = sdNgon(q.x, q.z, 5, 0.13f);
  float d = extrude(g, p.y - 0.2f, 0.035f, 0.012f);
  d = min(d, sdCyl(p - V(0, 0.245f, 0), 0.07f, 0.02f, 0.008f));
  d = min(d, sdCyl(p - V(0, 0.27f, 0), 0.035f, 0.012f, 0.005f));
  V l = fold(p, 5, A0);
  d = min(d, sdCap(l, V(0.06f, 0.245f, 0), V(0.13f, 0.225f, 0), 0.014f));
  d = min(d, sdCap(l, V(0.14f, 0.2f, 0), V(0.185f, 0.15f, 0), 0.012f));
  if (fine) d += 0.002f * ss(0.3f, 0.7f, sinf(len2(p.x, p.z) * 500)) * ss(0.07f, 0.08f, len2(p.x, p.z));
  return d;
}

float field(int k, V p, bool fine) {
  switch (k) {
    case 0: { float s = shirt(p, fine), r = bodyRock(p, fine); return min(smin(s, r, 0.004f), bodyMetal(p)); }
    case 1: return smin(limb(p, 0.36f, 0.066f, 0.054f, 0.16f, 2.1f, fine, 1.05f), sleeve(p, fine), 0.004f);
    case 2: return smin(limb(p, 0.36f, 0.066f, 0.054f, 0.16f, 6.4f, fine, 1.05f), sleeve(p, fine), 0.004f);
    case 3: return lowerRock(p, 4.2f, fine);
    case 4: return lowerRock(p, 8.8f, fine);
    case 5: return handRock(p, fine);
    case 6: return fingerRock(p, fine);
    case 7: return tipRock(p, fine, false);
    case 8: return tipRock(p, fine, true);
    default: return cooler(p, fine);
  }
}

static V bumpFrom(int s, V p, V n, float sc, float k) {
  float e = 0.0015f; float h = tri(s, p, n, sc).h;
  V g(tri(s, p + V(e, 0, 0), n, sc).h - h, tri(s, p + V(0, e, 0), n, sc).h - h, tri(s, p + V(0, 0, e), n, sc).h - h);
  g = g - n * dot(g, n); return g * -k;
}
static Surf rockSurf(V p, V n, float ao, float cav, float sc) {
  Surf S; Texel t = tri(0, p, n, 5 * sc), u = tri(1, p, n, 3.1f * sc);
  float big = fbm(p * 6 * sc + V(3), 3), mid = fbm(p * 22 * sc, 3);
  Cell c = cells(p * 18 * sc + V(1.3f)); float tone = rnd(hsh(c.id + 11));
  V base = mix(hex(0x5a4636), hex(0x80664c), sat(0.5f + big * 1.2f));
  base = mix(base, hex(0x5e554c), sat(mid * 1.5f + 0.2f) * 0.45f);
  base = base * (0.85f + 0.3f * tone);
  float l = dot(t.c, V(0.33f)), l2 = dot(u.c, V(0.33f));
  V col = base * mix(V(1), mix(V(l), t.c, 0.3f), 0.6f) * (0.8f + 0.25f * l2);
  // granite speckle
  Cell g = cells(p * 420 * sc); float sp = rnd(g.id);
  col = col * (sp > 0.95f ? 1.5f : sp < 0.12f ? 0.7f : 1.0f);
  // pale worn edges, dark crevices
  col = mix(col, hex(0x9a8468), ss(0.85f, 1.0f, cav) * ss(0.55f, 0.9f, t.h) * 0.25f);
  col = col * mix(0.55f, 1.0f, ss(0.1f, 0.9f, cav));
  // veins of oxidised metal
  float vein = ss(0.035f, 0.0f, fabsf(fbm(p * 5 * sc + V(11), 4))) * ss(0.0f, 0.25f, fbm(p * 3 + V(20), 2));
  col = mix(col, hex(0x4f7a68) * (0.7f + 0.5f * l), vein * 0.8f);
  S.c = col; S.rough = clampf(0.78f - 0.25f * ss(0.6f, 1, cav) * t.h - vein * 0.3f + (sp - 0.5f) * 0.15f, 0.3f, 1);
  S.metal = vein * 0.4f + (sp > 0.97f ? 0.5f : 0);
  S.bump = bumpFrom(0, p, n, 5 * sc, 1.4f);
  return S;
}
static Surf clothSurf(V p, V n, float ao, float cav, float hem, float band) {
  Surf S; Texel t = tri(2, p, n, 7);
  float m = fbm(p * 8 + V(4), 4), m2 = fbm(p * 25, 3);
  V col = mix(hex(0x4e4634), hex(0x665a42), sat(0.5f + m * 1.6f));
  col = mix(col, hex(0x4c4c36), sat(m2 * 2) * 0.7f);
  col = mix(col, hex(0x4a4030), band * 0.8f); col = mix(col, hex(0x7a7050), hem * 0.5f);
  float l = dot(t.c, V(0.33f));
  S.c = col * (0.55f + 0.45f * l) * (0.8f + 0.4f * t.h) * mix(0.6f, 1.0f, cav);
  S.rough = 0.92f; S.mask = 0.3f; S.bump = bumpFrom(2, p, n, 7, 1.5f);
  return S;
}
static Surf metalSurf(V p, V n, float cav) {
  Surf S; float m = fbm(p * 40, 3); S.c = mix(hex(0x8a7458), hex(0xb09a78), sat(0.5f + m * 2)) * mix(0.5f, 1.f, cav); S.rough = 0.38f + m * 0.3f; S.metal = 0.85f; return S;
}

Surf shade(int k, V p, V n, float ao, float cav) {
  if (k == 0) {
    float s = shirt(p, true), r = bodyRock(p, true), m = bodyMetal(p);
    if (m < s && m < r) return metalSurf(p, n, cav);
    if (s < r) {
      float cut = shirtCut(p); int id; V q = fold(p, 5, A0 + PI / 5, &id);
      bool pouch = (id == 1 || id == 3 || id == 4) && q.x > 0.245f && fabsf(q.z) < 0.056f && fabsf(q.y + 0.045f) < 0.06f;
      Surf S = clothSurf(p, n, ao, cav, ss(0.03f, 0.02f, cut), max(ss(0.022f, 0.017f, fabsf(p.y + 0.075f)), pouch ? 0.6f : 0.f));
      // stitches along the hem
      float st = ss(0.0025f, 0.001f, fabsf(cut - 0.036f)) * (fract((atan2f(p.z, p.x) * 0.2f + p.y) * 90) > 0.4f ? 1.f : 0.f);
      S.c = mix(S.c, hex(0x7c7054), st * 0.45f); return S;
    }
    Surf S = rockSurf(p, n, ao, cav, 1);
    float sl = slits(p), depth = ss(0.006f, -0.002f, sl) * ss(0.8f, 0.35f, ao);
    float fins = 0.6f + 0.4f * sinf(len2(p.x, p.z) * 900);
    if (depth > 0.02f) { S.c = mix(S.c, hex(0x2a140c), depth); S.mask = 0.5f + 0.5f * depth * fins; S.rough = 0.5f; }
    // the crown is harder and a little smoother
    float cr = ss(0.13f, 0.16f, p.y) * ss(0.16f, 0.12f, len2(p.x, p.z));
    S.c = mix(S.c, S.c * V(1.15f, 1.05f, 0.95f), cr); S.rough -= cr * 0.12f;
    return S;
  }
  if (k == 1 || k == 2) {
    float s = sleeve(p, true), r = limb(p, 0.36f, 0.066f, 0.054f, 0.16f, k == 1 ? 2.1f : 6.4f, true, 1.05f);
    if (s < r) return clothSurf(p, n, ao, cav, ss(0.04f, 0.05f, p.y), 0);
    return rockSurf(p + V(k * 3.1f), n, ao, cav, 1);
  }
  if (k == 9) { Surf S = metalSurf(p, n, cav); float r = len2(p.x, p.z); if (r < 0.072f && p.y > 0.25f) { S.c = hex(0x18181a); S.metal = 0.2f; S.rough = 0.3f; } return S; }
  Surf S = rockSurf(p + V(k * 3.1f), n, ao, cav, k >= 5 ? 1.6f : 1);
  if (k == 7 || k == 8) { float w = ss(0.03f, 0.06f, p.y); S.c = mix(S.c, hex(0x8a7a68), w * 0.4f); S.rough -= w * 0.25f; }
  return S;
}
