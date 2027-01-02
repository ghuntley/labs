// Rocky's celebration outfit: rigid plates on a smooth underlayment, a ring of big rough gems
// round the vents, braided cords between the shoulders, ornamented cuffs halfway down the arms.
#include "sculpt.h"
Part PARTS[] = {
  {"dress", {-0.36f, -0.18f, -0.36f}, {0.36f, 0.24f, 0.36f}, 0.003f, 0.015f, 0.1f, 9000, 1},
  {"cuff", {-0.13f, -0.11f, -0.13f}, {0.13f, 0.24f, 0.13f}, 0.0025f, 0.012f, 0.06f, 1800, 1},
};
int NPARTS = 2;
const float A0 = (90 + 36) * PI / 180;
static float pentaR(V p, float r, float soft) { V q = rotY(p, -A0); return mix(sdNgon(q.x, q.z, 5, r * 0.86f), len2(p.x, p.z) - r, soft); }
static float core(V p) {
  float y = p.y, prof = y > 0 ? 1 - 0.42f * powf(sat(y / 0.15f), 2.2f) : 1 - 0.4f * powf(sat(-y / 0.13f), 2.0f);
  return extrude(pentaR(p, 0.255f * prof, 0.45f), y - 0.005f, 0.135f, 0.07f) * 0.8f;
}
static float gem(V p, float r, int seed) {
  float d = len(p) - r * 1.15f;
  for (int i = 0; i < 9; i++) { uint32_t h = hsh(seed * 31 + i); V n = norm(V(rnd(h) - 0.5f, rnd(hsh(h)) - 0.3f, rnd(hsh(h + 5)) - 0.5f)); d = max(d, dot(p, n) - r * (0.75f + 0.2f * rnd(hsh(h + 9)))); }
  return max(d, -p.y - r * 0.5f);
}
static float under(V p, bool fine) {
  V q = rotY(p, -A0); float top = max(mix(sdNgon(q.x, q.z, 5, 0.145f), len2(p.x, p.z) - 0.162f, 0.5f), -p.y);
  V l = fold(p, 5, A0); float arm = max(len2(l.y, l.z) - 0.08f, 0.1f - l.x);
  float d = core(p) - 0.03f - fbm(p * 6, 2) * 0.004f;
  if (fine) d -= 0.0004f * sinf(atan2f(p.z, p.x) * 120);
  return smax(d, -min(top, arm), 0.01f);
}
static float plates(V p, bool fine) {
  V m = fold(p, 5, A0 + PI / 5);
  V c = rotZ(m - V(0.262f, 0.0f, 0), 0.1f);
  float d = extrude(sdNgon(c.y * 0.8f, c.z, 6, 0.052f), c.x, 0.012f, 0.006f) - 0.01f * ss(0.06f, 0.0f, len2(c.y, c.z));
  V u = rotZ(m - V(0.225f, 0.115f, 0), -0.8f);
  d = min(d, extrude(sdNgon(u.y, u.z * 0.8f, 4, 0.03f), u.x, 0.01f, 0.005f));
  V w = rotZ(m - V(0.235f, -0.1f, 0), 0.6f);
  d = min(d, extrude(sdNgon(w.y, w.z * 0.7f, 4, 0.026f), w.x, 0.01f, 0.005f));
  if (fine) d += 0.0025f * ss(0.004f, 0.0f, fabsf(sdNgon(c.y * 0.8f, c.z, 6, 0.034f))) * ss(0.03f, 0.02f, fabsf(c.x));
  return d;
}
static float gems(V p, int* id) {
  int k; V g = fold(p, 15, A0, &k); if (id) *id = k;
  float r = k % 3 == 0 ? 0.03f : 0.021f;
  float d = gem(rotY(g - V(0.172f, 0.165f, 0), k * 1.7f), r, k);
  int j; V m = fold(p, 5, A0 + PI / 5, &j); V c = rotZ(m - V(0.285f, 0.0f, 0), PI / 2);
  float e = gem(c, 0.024f, j + 40); if (e < d) { d = e; if (id) *id = j + 20; }
  return d;
}
static float cords(V p) {
  int k; V m = fold(p, 5, A0 + PI / 5, &k); float a = atan2f(m.z, m.x), t = a / (PI / 5); // -1..1 between shoulders
  float y = 0.1f - 0.05f * (1 - t * t); V s(m.x, y, m.z);
  float rad = core(s) - 0.045f, dy = m.y - y, tw = a * 60;
  float d = 1; for (int i = 0; i < 3; i++) { float b = tw + i * 2.094f; d = min(d, len2(rad - 0.006f * cosf(b), dy - 0.006f * sinf(b)) - 0.0065f); }
  return d * 0.8f;
}
static float cuffCloth(V p, bool fine) {
  float a = atan2f(p.z, p.x), r = 0.098f - p.y * 0.07f + 0.003f * sinf(p.y * 90 + noise(p * 10) * 3);
  float d = max(len2(p.x, p.z) - r, max(p.y - 0.19f, -p.y)); d = smin(d, max(sdSphere(p, 0.096f), p.y), 0.01f);
  d = smin(d, sdTorus(p - V(0, 0.185f, 0), r - 0.003f, 0.012f), 0.005f);
  if (fine) d -= 0.001f * sinf(a * 60);
  return d;
}
static float cuffGem(V p, int* id) { int k; V g = fold(p, 6, 0, &k); if (id) *id = k + 50; return min(gem(rotZ(g - V(0.095f, 0.165f, 0), PI / 2), 0.017f, k), 9.f); }
static float cuffBand(V p) { return sdCyl(p - V(0, 0.165f, 0), 0.094f, 0.014f, 0.004f); }

float field(int k, V p, bool fine) {
  if (k == 0) return min(min(under(p, fine), plates(p, fine)), min(gems(p, nullptr), cords(p)));
  return min(min(cuffCloth(p, fine), cuffBand(p)), cuffGem(p, nullptr));
}
static Surf gemS(V p, int id) {
  static const uint32_t C[] = {0x7a3a40, 0x3e6e62, 0x9a7434, 0x4a5a80, 0x6e5078, 0x6a7448};
  Surf S; float b = fbm(p * 60 + V(id), 4); S.c = mix(hex(C[hsh(id) % 6]), hex(0x8a8070), ss(-0.1f, 0.4f, b) * 0.6f) * (0.7f + 0.6f * sat(fbm(p * 150, 2) + 0.5f));
  S.rough = 0.12f + 0.3f * ss(0.1f, 0.4f, b); S.mask = 1; return S;
}
static Surf plateS(V p, float cav) { Surf S; float g = 0.5f + 0.5f * sinf(p.y * 300 + fbm(p * 20) * 8); S.c = mix(hex(0xc8b490), hex(0xa89068), g * 0.5f) * mix(0.5f, 1.f, cav); S.rough = 0.35f; return S; }
static Surf clothS(V p) { Surf S; S.c = mix(hex(0x4a2c2c), hex(0x5c3a32), sat(fbm(p * 10) + 0.5f)); S.rough = 0.55f; S.mask = 0.3f; return S; }
Surf shade(int k, V p, V n, float ao, float cav) {
  int id;
  if (k == 0) {
    float u = under(p, true), pl = plates(p, true), g = gems(p, &id), c = cords(p), m = min(min(u, pl), min(g, c));
    if (m == g) return gemS(p, id); if (m == pl) return plateS(p, cav);
    if (m == c) { Surf S; S.c = hex(0xb08a40) * mix(0.5f, 1.f, cav); S.rough = 0.6f; S.metal = 0.3f; return S; }
    return clothS(p);
  }
  float u = cuffCloth(p, true), b = cuffBand(p), g = cuffGem(p, &id);
  return g < u && g < b ? gemS(p, id) : b < u ? plateS(p, cav) : clothS(p);
}
