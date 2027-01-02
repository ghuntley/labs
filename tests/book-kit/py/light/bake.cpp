// Path-traced light baker on Embree 4. Grown out of tests/neuromancer/art/world/bake.cpp.
// Built by tools/light/setup.sh; driven by py/light/tracer.py.
//
// Units: irradiance E. A Lambertian surface of albedo a leaves with radiance a*E/pi.
#include <embree4/rtcore.h>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>
#include <algorithm>
#include <omp.h>
#include <unordered_map>

static const float PI = 3.14159265358979f;
static const float INF = 1e30f;
struct V { float x, y, z; };
static inline V v3(float x, float y, float z) { return {x, y, z}; }
static inline V v3(float s) { return {s, s, s}; }
static inline V ld(const float* p) { return {p[0], p[1], p[2]}; }
static inline void st(float* p, V a) { p[0] = a.x; p[1] = a.y; p[2] = a.z; }
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline V& operator+=(V& a, V b) { a.x += b.x; a.y += b.y; a.z += b.z; return a; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V norm(V a) { float l = len(a); return l > 1e-20f ? a * (1 / l) : v3(0, 1, 0); }
static inline float lum(V a) { return 0.2126f * a.x + 0.7152f * a.y + 0.0722f * a.z; }
static inline float mx(V a) { return std::max(a.x, std::max(a.y, a.z)); }
static inline float sat(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static inline float sstep(float a, float b, float x) { float t = sat((x - a) / std::max(b - a, 1e-6f)); return t * t * (3 - 2 * t); }
static inline V vmin(V a, float m) { return {std::min(a.x, m), std::min(a.y, m), std::min(a.z, m)}; }

struct Rng {
  uint64_t s;
  explicit Rng(uint64_t seed = 1) { s = seed * 0x9E3779B97F4A7C15ull + 0x1234567ull; next(); next(); }
  inline uint32_t next() { uint64_t o = s; s = o * 6364136223846793005ull + 1442695040888963407ull; uint32_t x = ((o >> 18u) ^ o) >> 27u; uint32_t r = o >> 59u; return (x >> r) | (x << ((-r) & 31)); }
  inline float f() { return (next() >> 8) * (1.0f / 16777216.0f); }
};
static thread_local Rng g_rng(77);

struct Frame {
  V t, b, n;
  explicit Frame(V N) : n(N) {
    float s = N.z >= 0 ? 1.f : -1.f, a = -1.f / (s + N.z), c = N.x * N.y * a;
    t = {1 + s * N.x * N.x * a, s * c, -s * N.x}; b = {c, s + N.y * N.y * a, -N.y};
  }
  V w(float x, float y, float z) const { return t * x + b * y + n * z; }
  V cosd(float u, float v) const { float r = sqrtf(u), p = 2 * PI * v; return w(r * cosf(p), r * sinf(p), sqrtf(std::max(0.f, 1 - u))); }
};
static inline V sphere(float u, float v) { float z = 1 - 2 * u, r = sqrtf(std::max(0.f, 1 - z * z)), p = 2 * PI * v; return {r * cosf(p), z, r * sinf(p)}; }
static inline float frac(float x) { return x - floorf(x); }

// ------------------------------------------------------------------ scene
enum { L_POINT = 0, L_SPOT = 1, L_RECT = 2, L_TUBE = 3, L_BEAM = 4 };
enum { LF_NOSHADOW = 1, LF_TWO = 2, LF_VISIBLE = 4, LF_MIXED = 8, LF_NOKEY = 16 };
struct Light {              // 28 floats
  float type, px, py, pz;
  float r, g, b, range;     // point/spot/tube: E at 1 m; rect: radiance
  float dx, dy, dz, radius; // direction the light travels; source radius
  float ux, uy, uz, cosOut; // rect/tube half axis u; spot outer cosine
  float vx, vy, vz, cosIn;  // rect half axis v; spot inner cosine
  float flags, soft, near_, bounce;
  float decay, clear, p0, p1; // clear: distance before the source that shadow rays ignore. beam: p0, p1 panes across and up
};
enum { M_TWO = 1, M_VISONLY = 2, M_NOSHADOW = 4, M_SKY = 8, M_INVIS = 16, M_CUT = 32 };
struct Mat {                // 16 floats
  float r, g, b, tex;
  float er, eg, eb, flags;
  float opacity, rough, metal, etex;  // etex: -1 none, -2 use albedo texture
  float cutoff, trans, p0, p1;
};
struct Tex { int w, h; std::vector<float> d; };
struct Portal { V c, u, v, n, gain; float area, reach; };

enum { G_OPAQUE = 1, G_ALPHA = 2, G_NOSHADOW = 4, G_INVIS = 8 };
static const unsigned MASK_LIGHT = G_OPAQUE | G_ALPHA | G_INVIS, MASK_CAM = G_OPAQUE | G_ALPHA | G_NOSHADOW, MASK_SOLID = G_OPAQUE | G_INVIS;

struct Scene {
  RTCDevice dev; RTCScene sc = nullptr;
  std::vector<float> P, N, UV, C; std::vector<int> I, M; std::vector<Mat> mats; std::vector<Light> lights; std::vector<Tex> texs;
  std::vector<Portal> portals;
  std::vector<std::vector<int>> maps; bool anyAlpha = false;
  V sunD{0, 1, 0}, sunC{0, 0, 0}; float sunAng = 0.01f; bool sun = false, sunBaked = false;
  int skyW = 0, skyH = 0; std::vector<float> sky; V skyC{0, 0, 0}; bool hasSky = false;
  float clampI = 50, bounceK = 1, eps = 2e-3f; int bounces = 4; V amb{0, 0, 0};
  V g0{0, 0, 0}; float gc = 4; int gx = 0, gy = 0, gz = 0; std::vector<int> gOff, gIdx;
  // radiance cache: irradiance arriving at scattered surface points, read by gather rays
  struct CP { V p, n, e; };
  std::vector<CP> cache; float cc = 0.25f; std::unordered_map<uint64_t, std::pair<int, int>> cells;
};

struct Hit { float t, u, v; int tri; V ng; };

static inline void uvAt(const Scene* S, int tri, float bu, float bv, float& u, float& v) {
  int a = S->I[tri * 3], b = S->I[tri * 3 + 1], c = S->I[tri * 3 + 2]; float w = 1 - bu - bv;
  u = S->UV[a * 2] * w + S->UV[b * 2] * bu + S->UV[c * 2] * bv; v = S->UV[a * 2 + 1] * w + S->UV[b * 2 + 1] * bu + S->UV[c * 2 + 1] * bv;
}
static inline const float* texel(const Tex& T, float u, float v) {
  u -= floorf(u); v -= floorf(v);
  int x = std::min(T.w - 1, (int)(u * T.w)), y = std::min(T.h - 1, (int)(v * T.h));
  return &T.d[(y * T.w + x) * 4];
}
static void texAt(const Scene* S, int t, int tri, float bu, float bv, float* out) {
  if (t < 0 || t >= (int)S->texs.size()) { out[0] = out[1] = out[2] = out[3] = 1; return; }
  float u, v; uvAt(S, tri, bu, bv, u, v); memcpy(out, texel(S->texs[t], u, v), 16);
}

static void alphaFilter(const RTCFilterFunctionNArguments* a) {
  Scene* S = (Scene*)a->geometryUserPtr;
  for (unsigned i = 0; i < a->N; i++) {
    if (a->valid[i] != -1) continue;
    int tri = S->maps[RTCHitN_geomID(a->hit, a->N, i)][RTCHitN_primID(a->hit, a->N, i)];
    const Mat& m = S->mats[S->M[tri]];
    float al = 1;
    if (m.tex >= 0) { float u, v; uvAt(S, tri, RTCHitN_u(a->hit, a->N, i), RTCHitN_v(a->hit, a->N, i), u, v); al = texel(S->texs[(int)m.tex], u, v)[3]; }
    if ((int)m.flags & M_CUT) { if (al < m.cutoff) { a->valid[i] = 0; continue; } al = 1; }
    float cov = m.opacity * al;
    if (cov < 0.999f && g_rng.f() >= cov) a->valid[i] = 0;
  }
}

static inline bool trace(const Scene* S, V o, V d, float tf, Hit& h, unsigned mask = MASK_LIGHT) {
  if (!S->sc) return false;
  RTCRayHit r; r.ray.org_x = o.x; r.ray.org_y = o.y; r.ray.org_z = o.z; r.ray.tnear = 0; r.ray.dir_x = d.x; r.ray.dir_y = d.y; r.ray.dir_z = d.z; r.ray.time = 0; r.ray.tfar = tf; r.ray.mask = mask; r.ray.id = 0; r.ray.flags = 0;
  r.hit.geomID = RTC_INVALID_GEOMETRY_ID; r.hit.instID[0] = RTC_INVALID_GEOMETRY_ID;
  rtcIntersect1(S->sc, &r);
  if (r.hit.geomID == RTC_INVALID_GEOMETRY_ID) return false;
  h.t = r.ray.tfar; h.u = r.hit.u; h.v = r.hit.v; h.tri = S->maps[r.hit.geomID][r.hit.primID]; h.ng = {r.hit.Ng_x, r.hit.Ng_y, r.hit.Ng_z}; return true;
}
static inline bool visible(const Scene* S, V o, V d, float tf, unsigned mask = MASK_LIGHT) {
  if (!S->sc) return true;
  RTCRay r; r.org_x = o.x; r.org_y = o.y; r.org_z = o.z; r.tnear = 0; r.dir_x = d.x; r.dir_y = d.y; r.dir_z = d.z; r.time = 0; r.tfar = tf; r.mask = mask; r.id = 0; r.flags = 0;
  rtcOccluded1(S->sc, &r); return r.tfar >= 0;
}

static V skyAt(const Scene* S, V d) {
  if (!S->skyW) return S->skyC;
  float u = atan2f(d.z, d.x) / (2 * PI) + 0.5f, v = acosf(std::max(-1.f, std::min(1.f, d.y))) / PI;
  float x = u * S->skyW - 0.5f, y = std::min((float)S->skyH - 1, std::max(0.f, v * S->skyH - 0.5f));
  int x0 = (int)floorf(x), y0 = (int)y; float fx = x - x0, fy = y - y0; int y1 = std::min(S->skyH - 1, y0 + 1);
  x0 = ((x0 % S->skyW) + S->skyW) % S->skyW; int x1 = (x0 + 1) % S->skyW;
  auto at = [&](int i, int j) { return ld(&S->sky[(j * S->skyW + i) * 3]); };
  return (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy;
}

// ------------------------------------------------------------------ lights
struct LS { V d; float dist; V e; }; // e: irradiance on a surface facing the light

static inline float window_(float d2, float range) { float r2 = range * range; if (d2 >= r2) return 0; float k = 1 - (d2 / r2) * (d2 / r2); return k * k; }
static inline float falloff(const Light& L, float d2) {
  float r2m = std::max(std::max(L.radius * L.radius, L.near_ * L.near_), 0.0025f);
  if (L.decay == 2 || L.decay <= 0) return 1 / (d2 + r2m);
  return 1 / powf(d2 + r2m, L.decay * 0.5f);
}

// Shaping of a rect light's emission. `out` points away from the light.
// soft: narrows the spread. p0: daylight through a window, brighter from above than from below.
static inline float rectShape(const Light& L, V out, float cs) {
  float k = 1;
  if (L.soft > 0) { float e = L.soft * 6; k *= powf(cs, e) * (1 + e * 0.5f); }
  if (L.p0 > 0) { float sky = std::max(0.08f, 1 - out.y * 1.6f); k *= 1 + (sky - 1) * L.p0; }
  return k;
}

static bool sampleLight(const Light& L, V p, float r1, float r2, LS& s) {
  V c = {L.px, L.py, L.pz}, col = {L.r, L.g, L.b};
  V dc = c - p; float d2c = dot(dc, dc);
  if (L.type == L_BEAM) {
    // parallel light through a rectangle: sunlight through a painted window
    V dir = {L.dx, L.dy, L.dz}, u = {L.ux, L.uy, L.uz}, v = {L.vx, L.vy, L.vz}, n = norm(cross(u, v));
    if (L.radius > 0) { Frame F(dir); float r = sqrtf(r1) * L.radius, a = r2 * 2 * PI; dir = norm(F.w(r * cosf(a), r * sinf(a), 1)); }
    float dn = dot(dir, n); if (fabsf(dn) < 1e-4f) return false;
    float t = dot(dc, n) / dn; if (t >= 0 || -t > L.range) return false;
    V q = p + dir * t - c; float a = dot(q, u) / dot(u, u), b = dot(q, v) / dot(v, v);
    if (fabsf(a) > 1 || fabsf(b) > 1) return false;
    if (L.p0 > 1 || L.p1 > 1) {
      float fa = (a * 0.5f + 0.5f) * std::max(L.p0, 1.f), fb = (b * 0.5f + 0.5f) * std::max(L.p1, 1.f);
      float ea = fabsf(fa - roundf(fa)) * 2 * len(u) / std::max(L.p0, 1.f), eb = fabsf(fb - roundf(fb)) * 2 * len(v) / std::max(L.p1, 1.f);
      if ((roundf(fa) > 0 && roundf(fa) < L.p0 && ea < 0.025f) || (roundf(fb) > 0 && roundf(fb) < L.p1 && eb < 0.025f)) return false;
    }
    s.d = dir * -1; s.dist = -t; s.e = col; return true;
  }
  if (L.type == L_RECT) {
    float w = window_(d2c, L.range); if (w <= 0) return false;
    V u = {L.ux, L.uy, L.uz}, v = {L.vx, L.vy, L.vz}; float A = 4 * len(cross(u, v));
    V q = c + u * (r1 * 2 - 1) + v * (r2 * 2 - 1); V d = q - p; float d2 = dot(d, d), dist = sqrtf(d2); d = d * (1 / std::max(dist, 1e-6f));
    float cs = -dot(d, {L.dx, L.dy, L.dz}); if ((int)L.flags & LF_TWO) cs = fabsf(cs); if (cs <= 0) return false;
    float k = rectShape(L, d * -1, cs);
    s.d = d; s.dist = dist; s.e = col * std::min(PI, cs * k * A * w / std::max(d2, A * 0.02f + 1e-4f)); return true;
  }
  V q = c; float pdfw = 1;
  if (L.type == L_TUBE) {
    V u = {L.ux, L.uy, L.uz}; q = c + u * (r1 * 2 - 1);
    float t = std::max(-1.f, std::min(1.f, dot(p - c, u) / std::max(dot(u, u), 1e-9f))); V dn = c + u * t - p; d2c = dot(dn, dn);
    float hl = len(u);
    if (hl > 1e-4f) { // equi-angular sampling along the tube
      V ax = u * (1 / hl); float s0 = dot(p - c, ax); V perp = (p - c) - ax * s0;
      float r2m = std::max(std::max(L.radius * L.radius, L.near_ * L.near_), 0.0025f), h = sqrtf(dot(perp, perp) + r2m);
      float a0 = atanf((-hl - s0) / h), a1 = atanf((hl - s0) / h), span = a1 - a0;
      if (span > 1e-3f) {
        float s1 = std::max(-hl, std::min(hl, s0 + h * tanf(a0 + span * r1)));
        q = c + ax * s1; pdfw = span * ((s1 - s0) * (s1 - s0) + h * h) / (h * 2 * hl);
      }
    }
    if (L.radius > 0) { Frame F(norm(u)); float a = r2 * 2 * PI; q = q + F.w(cosf(a) * L.radius, sinf(a) * L.radius, 0); }
  } else if (L.radius > 0) {
    Frame F(norm(dc)); float r = sqrtf(r1) * L.radius, a = r2 * 2 * PI; q = c + F.w(r * cosf(a), r * sinf(a), 0);
  }
  float w = window_(d2c, L.range); if (w <= 0) return false;
  V d = q - p; float d2 = dot(d, d), dist = sqrtf(d2); d = d * (1 / std::max(dist, 1e-6f));
  float k = 1;
  if (L.type == L_SPOT) { k = sstep(L.cosOut, L.cosIn, -dot(norm(dc), {L.dx, L.dy, L.dz})); if (k <= 0) return false; }
  if (L.type == L_TUBE && L.soft > 0) { float cs = -dot(d, {L.dx, L.dy, L.dz}); k = (1 - L.soft) + L.soft * std::max(0.f, cs) * 2; if (k <= 0) return false; }
  s.d = d; s.dist = dist; s.e = col * (k * w * pdfw * falloff(L, d2)); return true;
}

// Representative point of a light seen from p.
static V lightPoint(const Light& L, V p) {
  V c = {L.px, L.py, L.pz};
  if (L.type == L_TUBE || L.type == L_RECT) {
    V u = {L.ux, L.uy, L.uz}; float lim = L.type == L_RECT ? 0.7f : 1.f;
    V q = c + u * std::max(-lim, std::min(lim, dot(p - c, u) / std::max(dot(u, u), 1e-9f)));
    if (L.type == L_RECT) { V v = {L.vx, L.vy, L.vz}; q += v * std::max(-lim, std::min(lim, dot(p - c, v) / std::max(dot(v, v), 1e-9f))); }
    return q;
  }
  return c;
}

static float estimate(const Light& L, V p, const V* n) {
  V c = {L.px, L.py, L.pz};
  if (L.type == L_BEAM) {
    V dir = {L.dx, L.dy, L.dz}, u = {L.ux, L.uy, L.uz}, v = {L.vx, L.vy, L.vz}, nn = norm(cross(u, v));
    float dn = dot(dir, nn); if (fabsf(dn) < 1e-4f) return 0;
    float t = dot(c - p, nn) / dn; if (t >= 0 || -t > L.range) return 0;
    V q = p + dir * t - c; float m = -t * L.radius + 0.02f, lu = len(u), lv = len(v);
    if (fabsf(dot(q, u)) / lu > lu + m || fabsf(dot(q, v)) / lv > lv + m) return 0;
    return lum({L.r, L.g, L.b}) * (n ? sat(-dot(*n, dir) + 0.05f) : 1.f);
  }
  if (L.type == L_TUBE) {
    V u = {L.ux, L.uy, L.uz}; float hl = len(u);
    if (hl > 1e-4f) {
      V ax = u * (1 / hl); float s0 = dot(p - c, ax); V perp = (p - c) - ax * s0;
      V dn = c + ax * std::max(-hl, std::min(hl, s0)) - p; float w = window_(dot(dn, dn), L.range); if (w <= 0) return 0;
      float r2m = std::max(std::max(L.radius * L.radius, L.near_ * L.near_), 0.0025f), h = sqrtf(dot(perp, perp) + r2m);
      float a0 = atanf((-hl - s0) / h), a1 = atanf((hl - s0) / h), span = a1 - a0;
      V d = c + ax * (s0 + h * tanf(a0 + span * 0.5f)) - p; float dist = len(d); d = d * (1 / std::max(dist, 1e-5f));
      float k = span / (h * 2 * hl) * w;
      if (L.soft > 0) k *= (1 - L.soft) + L.soft * std::max(0.f, -dot(d, {L.dx, L.dy, L.dz})) * 2;
      if (n) k *= sat(dot(*n, d) + 0.05f + 0.3f * std::min(1.f, span));
      return lum({L.r, L.g, L.b}) * k;
    }
  }
  V d = c - p; float d2 = dot(d, d); float w = window_(d2, L.range); if (w <= 0) return 0;
  float dist = sqrtf(d2); d = d * (1 / std::max(dist, 1e-5f));
  float I = lum({L.r, L.g, L.b}), k = 1;
  if (L.type == L_SPOT) k = sstep(L.cosOut, L.cosIn, -dot(d, {L.dx, L.dy, L.dz}));
  if (L.type == L_RECT) {
    V u = {L.ux, L.uy, L.uz}, v = {L.vx, L.vy, L.vz}; float A = 4 * len(cross(u, v));
    float cs = -dot(d, {L.dx, L.dy, L.dz}); if ((int)L.flags & LF_TWO) cs = fabsf(cs);
    float ext = sqrtf(A);
    if (cs < -ext / (dist + ext)) return 0;
    I *= A * std::max(cs, 0.15f * sat(ext / (dist + 1e-3f)));
    if (n) k = sat(dot(*n, d) + ext / (dist + 1e-3f));
    return I * k * w / (d2 + A * 0.3f + 1e-3f);
  }
  if (n) k *= sat(dot(*n, d) + 0.05f + L.radius / (dist + 1e-3f));
  return I * k * w * falloff(L, d2);
}

static inline bool lit(const Scene* S, const Light& L, V o, const LS& s) {
  if ((int)L.flags & LF_NOSHADOW) return true;
  float tf = s.dist - std::max(std::max(0.01f, L.clear), L.type == L_RECT || L.type == L_BEAM ? 0.01f : L.radius); if (tf <= 0) return true;
  return visible(S, o, s.d, tf);
}
static void lightsAt(const Scene* S, V p, const int*& idx, int& n) {
  static const int none = 0;
  if (!S->gx) { idx = &none; n = 0; return; }
  int x = (int)floorf((p.x - S->g0.x) / S->gc), y = (int)floorf((p.y - S->g0.y) / S->gc), z = (int)floorf((p.z - S->g0.z) / S->gc);
  x = std::max(0, std::min(S->gx - 1, x)); y = std::max(0, std::min(S->gy - 1, y)); z = std::max(0, std::min(S->gz - 1, z));
  int c = (z * S->gy + y) * S->gx + x; idx = S->gIdx.data() + S->gOff[c]; n = S->gOff[c + 1] - S->gOff[c];
}

// One shadow ray chosen in proportion to the estimate, for bounce vertices.
static V directOne(const Scene* S, V p, V n, Rng& R) {
  const int* idx; int cnt; lightsAt(S, p, idx, cnt); if (!cnt) return v3(0);
  float tot = 0, pick = 0; int sel = -1;
  for (int i = 0; i < cnt; i++) { const Light& L = S->lights[idx[i]]; float e = estimate(L, p, &n) * L.bounce; if (e <= 0) continue; tot += e; if (R.f() * tot < e) { sel = idx[i]; pick = e; } }
  if (sel < 0) return v3(0);
  LS s; const Light& L = S->lights[sel]; if (!sampleLight(L, p, R.f(), R.f(), s)) return v3(0);
  float c = dot(n, s.d); if (c <= 0 || !lit(S, L, p, s)) return v3(0);
  return s.e * (c * tot / pick * L.bounce);
}
static float sunVis(const Scene* S, V p, float r1, float r2) {
  Frame F(S->sunD); float r = sqrtf(r1) * S->sunAng, a = r2 * 2 * PI; V d = norm(F.w(r * cosf(a), r * sinf(a), 1));
  return visible(S, p, d, INF) ? 1.f : 0.f;
}
static inline float sunVis(const Scene* S, V p, Rng& R) { float a = R.f(); return sunVis(S, p, a, R.f()); }

struct Surf { V p, n, ng, alb, em; bool back; int flags; const Mat* m; };
static void surf(const Scene* S, V o, V d, const Hit& h, Surf& s) {
  int a = S->I[h.tri * 3], b = S->I[h.tri * 3 + 1], c = S->I[h.tri * 3 + 2]; float w = 1 - h.u - h.v;
  const Mat& m = S->mats[S->M[h.tri]]; s.m = &m; s.flags = (int)m.flags;
  s.p = o + d * h.t; s.ng = norm(h.ng);
  s.n = norm(ld(&S->N[a * 3]) * w + ld(&S->N[b * 3]) * h.u + ld(&S->N[c * 3]) * h.v);
  if (dot(s.n, s.ng) < 0) s.n = (s.flags & M_TWO) || m.trans > 0 ? s.n : s.ng;
  s.back = dot(s.ng, d) > 0;
  if (s.back) { s.ng = s.ng * -1; if ((s.flags & M_TWO) || m.trans > 0) { if (dot(s.n, s.ng) < 0) s.n = s.n * -1; s.back = false; } }
  float t[4]; texAt(S, (int)m.tex, h.tri, h.u, h.v, t); V tc = {t[0], t[1], t[2]};
  s.alb = V{m.r, m.g, m.b} * tc;
  if (!S->C.empty()) s.alb = s.alb * (ld(&S->C[a * 3]) * w + ld(&S->C[b * 3]) * h.u + ld(&S->C[c * 3]) * h.v);
  s.em = {m.er, m.eg, m.eb};
  if (m.etex == -2) s.em = s.em * tc;
  else if (m.etex >= 0) { float e[4]; texAt(S, (int)m.etex, h.tri, h.u, h.v, e); s.em = s.em * V{e[0], e[1], e[2]}; }
}
static inline V offs(const Scene* S, const Surf& s) { return s.p + s.ng * S->eps; }

// ------------------------------------------------------------------ portals
static inline float portalWeight(const Portal& P, V p, const V* n) {
  V d = P.c - p; float side = -dot(d, P.n); if (side <= 1e-3f) return 0;
  float d2 = dot(d, d); if (d2 > P.reach * P.reach) return 0;
  float dist = sqrtf(d2); d = d * (1 / dist);
  float w = P.area * (side / dist) / (d2 + P.area * 0.3f);
  if (n) w *= sat(dot(*n, d) + sqrtf(P.area) / (dist + 1e-3f));
  return w;
}
// Distance along the ray to the portal, or -1.
static inline float portalHit(const Portal& P, V o, V d) {
  float dn = dot(d, P.n); if (dn > -1e-5f) return -1;
  float t = dot(P.c - o, P.n) / dn; if (t <= 0) return -1;
  V q = o + d * t - P.c;
  if (fabsf(dot(q, P.u)) > dot(P.u, P.u) || fabsf(dot(q, P.v)) > dot(P.v, P.v)) return -1;
  return t;
}
struct PortalSet { float w[32]; float tot; int n; };
static void portalSet(const Scene* S, V p, const V* n, PortalSet& ps) {
  ps.n = std::min<int>(32, S->portals.size()); ps.tot = 0;
  for (int i = 0; i < ps.n; i++) { ps.w[i] = portalWeight(S->portals[i], p, n); ps.tot += ps.w[i]; }
}
static V portalSample(const Scene* S, const PortalSet& ps, V p, float r0, float r1, float r2, float& pdf, int& which) {
  float x = r0 * ps.tot; int i = 0;
  for (; i < ps.n - 1; i++) { if (x < ps.w[i]) break; x -= ps.w[i]; }
  while (i > 0 && ps.w[i] <= 0) i--;
  const Portal& P = S->portals[i]; which = i;
  V d = P.c + P.u * (r1 * 2 - 1) + P.v * (r2 * 2 - 1) - p; float d2 = dot(d, d); d = d * (1 / sqrtf(d2));
  float cs = std::max(-dot(d, P.n), 1e-4f);
  pdf = ps.w[i] / ps.tot * d2 / (P.area * cs);
  return d;
}
static float portalPdf(const Scene* S, const PortalSet& ps, int i, float t, V d) {
  const Portal& P = S->portals[i];
  return ps.w[i] / ps.tot * t * t / (P.area * std::max(-dot(d, P.n), 1e-4f));
}

// ------------------------------------------------------------------ transport
struct First { bool back = false; float dist = INF; };

// One portal sample of the sky from a surface point, balanced against one cosine sample.
static V portalSky(const Scene* S, V p, V n, Rng& R, PortalSet& ps) {
  portalSet(S, p, &n, ps);
  if (ps.tot <= 0) return v3(0);
  float pdf; int i; float r0 = R.f(), r1 = R.f(); V d = portalSample(S, ps, p, r0, r1, R.f(), pdf, i);
  float c = dot(n, d); if (c <= 0 || pdf <= 0) return v3(0);
  if (!visible(S, p, d, INF)) return v3(0);
  return skyAt(S, d) * S->portals[i].gain * (c / (pdf + c / PI));
}
// Weight for sky found by the matching cosine sample.
static V skyWeight(const Scene* S, const PortalSet& ps, V o, V n, V d) {
  for (int i = 0; i < ps.n; i++) {
    if (ps.w[i] <= 0) continue;
    float t = portalHit(S->portals[i], o, d);
    if (t > 0) { float pc = std::max(dot(n, d), 1e-4f) / PI; return S->portals[i].gain * (pc / (pc + portalPdf(S, ps, i, t, d))); }
  }
  return v3(1);
}

static inline uint64_t ckey(int x, int y, int z) { return ((uint64_t)(x + (1 << 20)) << 42) | ((uint64_t)(y + (1 << 20)) << 21) | (uint64_t)(z + (1 << 20)); }
static bool cached(const Scene* S, V p, V n, V& out) {
  float c = S->cc; int x = (int)floorf(p.x / c), y = (int)floorf(p.y / c), z = (int)floorf(p.z / c);
  V acc = v3(0); float ws = 0, r2 = c * c;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    auto it = S->cells.find(ckey(x + i, y + j, z + k)); if (it == S->cells.end()) continue;
    for (int q = it->second.first; q < it->second.second; q++) {
      const Scene::CP& e = S->cache[q];
      float cs = dot(e.n, n); if (cs < 0.6f) continue;
      V d = e.p - p; float d2 = dot(d, d); if (d2 > r2) continue;
      float off = fabsf(dot(d, n)); if (off > c * 0.5f) continue;
      float w = (1 - d2 / r2); w = w * w * cs * cs * (1 - off / (c * 0.5f)) + 1e-6f;
      acc += e.e * w; ws += w;
    }
  }
  if (ws <= 0) return false;
  out = acc * (1 / ws); return true;
}

// Radiance arriving along a ray. `w0` weights sky found on the first segment.
static V radiance(const Scene* S, V o, V d, Rng& R, int depth, First* first = nullptr, V w0 = v3(1), bool useCache = false) {
  V acc = v3(0), thr = v3(1), sw = w0;
  for (int b = 0;; b++) {
    Hit h;
    if (!trace(S, o, d, INF, h)) { acc += thr * sw * skyAt(S, d); break; }
    Surf s; surf(S, o, d, h, s);
    if (!b && first) { first->back = s.back; first->dist = h.t; }
    if (s.flags & M_SKY) { acc += thr * s.em; break; }
    if (s.back) break;
    if (!(s.flags & M_VISONLY)) acc += thr * s.em;
    float metal = s.m->metal, tr = s.m->trans;
    V alb = vmin(s.alb * (1 - metal * 0.45f), 0.95f);
    V q = offs(S, s), n = s.n, ng = s.ng;
    if (tr > 0 && R.f() < tr) { n = n * -1; ng = ng * -1; q = s.p + ng * S->eps; }  // light through a thin surface
    if (useCache) {
      V E;
      if (cached(S, s.p, n, E)) { acc += thr * vmin(alb * S->bounceK, 0.98f) * (E + S->amb) * (1 / PI); break; }
    }
    V E = directOne(S, q, n, R) + S->amb;
    if (S->sun) { float c = dot(n, S->sunD); if (c > 0 && dot(ng, S->sunD) > -0.05f) E += S->sunC * (c * sunVis(S, q, R)); }
    acc += thr * alb * E * (1 / PI);
    if (b + 1 >= depth) break;
    thr = thr * vmin(alb * S->bounceK, 0.98f);
    PortalSet ps; ps.tot = 0; ps.n = 0;
    if (!S->portals.empty() && S->hasSky) acc += thr * portalSky(S, q, n, R, ps) * (1 / PI);
    if (b >= 1) { float pr = std::min(0.95f, mx(thr) * 1.5f); if (R.f() > pr) break; thr = thr * (1 / pr); }
    Frame F(n); float u1 = R.f(); d = F.cosd(u1, R.f()); if (dot(d, ng) <= 0) d = d - ng * (2 * dot(d, ng)); o = q;
    sw = ps.tot > 0 ? skyWeight(S, ps, q, n, d) : v3(1);
  }
  float l = mx(acc); if (l > S->clampI) acc = acc * (S->clampI / l);
  return acc;
}

// Gathers incident light at p with cosine (or uniform sphere when n is null) sampling plus portal sampling.
// Calls f(dir, L * solidAngleWeight, portalIndex or -1, First) where the weight integrates to E (surface) or fluence (probe).
template <class Fn> static void gather(const Scene* S, V p, const V* n, int spp, Rng& R, Fn f, bool useCache = false) {
  if (spp <= 0) return;
  Frame F(n ? *n : v3(0, 1, 0));
  PortalSet ps; ps.tot = 0; ps.n = 0;
  if (!S->portals.empty()) portalSet(S, p, n, ps);
  int np = 0;
  if (ps.tot > 0) np = std::max(4, (int)(spp * std::min(0.6f, 0.25f + ps.tot * 2)));
  int nc = std::max(4, spp - np); if (!np) nc = spp;
  float o1 = R.f(), o2 = R.f();
  auto basePdf = [&](V d) { return n ? std::max(dot(*n, d), 0.f) / PI : 0.25f / PI; };
  auto recv = [&](V d) { return n ? std::max(dot(*n, d), 0.f) : 1.f; };
  for (int j = 0; j < nc; j++) {
    float u = frac(o1 + (j + 0.5f) / nc), v = frac(o2 + j * 0.618034f + (R.f() - 0.5f) / nc);
    V d = n ? F.cosd(u, v) : sphere((j + o1) / nc, v);
    First fi; V L = radiance(S, p, d, R, S->bounces, &fi, v3(1), useCache);
    float w = (n ? PI : 4 * PI) / nc; int which = -1;
    for (int i = 0; i < ps.n; i++) {
      if (ps.w[i] <= 0) continue;
      float t = portalHit(S->portals[i], p, d);
      if (t > 0 && t < fi.dist) {
        float pc = std::max(basePdf(d), 1e-6f), pp = portalPdf(S, ps, i, t, d);
        w = recv(d) / (nc * pc + np * pp); L = L * S->portals[i].gain; which = i; break;
      }
    }
    f(d, L, w, which, fi, true, 1.f / nc);
  }
  for (int j = 0; j < np; j++) {
    float pdf; int i; float r0 = (j + R.f()) / np, r1 = frac(o1 + j * 0.7548777f), r2 = frac(o2 + j * 0.5698403f);
    V d = portalSample(S, ps, p, r0, r1, r2, pdf, i);
    float c = recv(d); if (c <= 0) continue;
    First fi; V L = radiance(S, p, d, R, S->bounces, &fi, v3(1), useCache);
    float t = portalHit(S->portals[i], p, d);
    // a sample on the very edge may miss its own rectangle
    bool through = t < 0 ? fi.dist > len(S->portals[i].c - p) * 0.5f : t < fi.dist;
    if (!through) continue;  // blocked before the portal: the base strategy owns that
    f(d, L * S->portals[i].gain, c / (nc * basePdf(d) + np * pdf), i, fi, false, 0.f);
  }
}

// Direct light at a point. The lights that matter most each get stratified samples; the rest share what is left.
template <class Fn> static void direct(const Scene* S, V p, const V* n, int spp, Rng& R, bool withMixed, Fn f) {
  const int* idx; int cnt; lightsAt(S, p, idx, cnt); if (!cnt) return;
  static thread_local std::vector<float> est; est.resize(cnt);
  float tot = 0;
  for (int i = 0; i < cnt; i++) { const Light& L = S->lights[idx[i]]; est[i] = (!withMixed && ((int)L.flags & LF_MIXED)) ? 0 : estimate(L, p, n); tot += est[i]; }
  if (tot <= 0) return;
  auto one = [&](int li, int k, float wgt) {
    const Light& L = S->lights[li];
    bool wide = L.type == L_RECT || L.type == L_TUBE;
    k = wide || L.radius > 0 ? std::max(1, std::min(k, spp)) : 1;
    float o1 = R.f(), o2 = R.f();
    if (wide) {
      V ext = {L.ux, L.uy, L.uz}; V dc = V{L.px, L.py, L.pz} - p; float e2 = dot(ext, ext) + (L.type == L_RECT ? dot({L.vx, L.vy, L.vz}, {L.vx, L.vy, L.vz}) : 0);
      int M = e2 > 0.04f * dot(dc, dc) ? std::max(k, std::min(16, k * 3)) : k;
      V U = v3(0), dir = v3(0); float vis = 0, all = 0; LS spare; bool have = false;
      for (int j = 0; j < M; j++) {
        LS s; if (!sampleLight(L, p, frac(o1 + (j + 0.5f) / M), frac(o2 + j * 0.618034f), s)) continue;
        float c = n ? dot(*n, s.d) : 1; if (c <= 0) continue;
        float w = lum(s.e) * c + 1e-12f; U += s.e * c; dir += s.d * w;
        if ((j * k) % M < k) { all += w; if (lit(S, L, p, s)) vis += w; }
        else if (!have) { spare = s; have = true; }
      }
      if (all <= 0 && have) { all = 1; vis = lit(S, L, p, spare) ? 1 : 0; }
      if (vis > 0) f(li, norm(dir), U * (wgt * (vis / all) / M));
      return;
    }
    for (int j = 0; j < k; j++) {
      LS s; if (!sampleLight(L, p, frac(o1 + (j + 0.5f) / k), frac(o2 + j * 0.618034f), s)) continue;
      float c = n ? dot(*n, s.d) : 1; if (c <= 0) continue;
      if (lit(S, L, p, s)) f(li, s.d, s.e * (c * wgt / k));
    }
  };
  float budget = spp * 2.f, cut = tot / budget, tail = 0;
  for (int i = 0; i < cnt; i++) {
    if (est[i] <= 0) continue;
    if (est[i] < cut) { tail += est[i]; continue; }
    one(idx[i], std::max(1, (int)(est[i] / tot * budget + 0.5f)), 1);
  }
  if (tail > 0) {
    int m = std::max(2, (int)(tail / tot * budget + 0.5f)); float step = tail / m, at = R.f() * step, acc = 0;
    for (int i = 0; i < cnt; i++) {
      if (est[i] <= 0 || est[i] >= cut) continue;
      acc += est[i]; int hits = 0;
      while (at < acc) { hits++; at += step; }
      if (hits) one(idx[i], 1, hits * step / est[i]);
    }
  }
}

struct SH {
  V c[4] = {{0, 0, 0}, {0, 0, 0}, {0, 0, 0}, {0, 0, 0}};
  // L1 fit of the clamped cosine: E(n) ~ E_i (1/4 + n.d/2)
  void add(V d, V e) { c[0] += e * 0.25f; c[1] += e * (0.5f * d.x); c[2] += e * (0.5f * d.y); c[3] += e * (0.5f * d.z); }
  void store(float* o) const { for (int i = 0; i < 4; i++) st(o + i * 3, c[i]); }
};

static const V AXES[6] = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}};

// Fraction of rays from p that meet back faces; also the nearest back face.
static float inside(const Scene* S, V p, int k, V& push, float& pushT) {
  int back = 0; pushT = INF;
  for (int i = 0; i < k; i++) {
    V d = sphere((i + 0.5f) / k, frac(i * 0.618034f)); Hit h;
    if (trace(S, p, d, 50, h, MASK_SOLID) && dot(h.ng, d) > 0 && !((int)S->mats[S->M[h.tri]].flags & M_TWO)) {
      back++; if (h.t < pushT) { pushT = h.t; push = d; }
    }
  }
  return back / (float)k;
}

extern "C" {

void bk_threads(int n) { if (n > 0) omp_set_num_threads(n); }

void* bk_new() { Scene* S = new Scene; S->dev = rtcNewDevice(nullptr); return S; }
void bk_free(void* h) { Scene* S = (Scene*)h; if (S->sc) rtcReleaseScene(S->sc); rtcReleaseDevice(S->dev); delete S; }
int bk_tex(void* h, int w, int hh, const float* d) { Scene* S = (Scene*)h; Tex t; t.w = w; t.h = hh; t.d.assign(d, d + (size_t)w * hh * 4); S->texs.push_back(std::move(t)); return S->texs.size() - 1; }

void bk_geom(void* h, int nv, const float* P, const float* N, const float* UV, const float* C, int nt, const int* I, const int* M, int nm, const float* mats) {
  Scene* S = (Scene*)h;
  S->P.assign(P, P + nv * 3); S->N.assign(N, N + nv * 3); S->UV.assign(UV, UV + nv * 2); if (C) S->C.assign(C, C + nv * 3);
  S->I.assign(I, I + nt * 3); S->M.assign(M, M + nt);
  S->mats.resize(nm); if (nm) memcpy(S->mats.data(), mats, nm * sizeof(Mat));
  if (S->sc) rtcReleaseScene(S->sc);
  S->sc = nullptr; S->maps.clear();
  std::vector<int> part[4]; const unsigned masks[4] = {G_OPAQUE, G_ALPHA, G_NOSHADOW, G_INVIS};
  for (int i = 0; i < nt; i++) {
    const Mat& m = S->mats[M[i]]; int f = (int)m.flags;
    part[(f & M_NOSHADOW) ? 2 : (f & M_INVIS) ? 3 : ((f & M_CUT) || m.opacity < 0.999f) ? 1 : 0].push_back(i);
  }
  if (!nt) return;
  S->sc = rtcNewScene(S->dev);
  for (int k = 0; k < 4; k++) {
    if (part[k].empty()) continue;
    RTCGeometry g = rtcNewGeometry(S->dev, RTC_GEOMETRY_TYPE_TRIANGLE);
    float* vb = (float*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_VERTEX, 0, RTC_FORMAT_FLOAT3, 12, nv);
    memcpy(vb, S->P.data(), S->P.size() * 4);
    unsigned* ib = (unsigned*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_INDEX, 0, RTC_FORMAT_UINT3, 12, part[k].size());
    for (size_t i = 0; i < part[k].size(); i++) for (int j = 0; j < 3; j++) ib[i * 3 + j] = S->I[part[k][i] * 3 + j];
    rtcSetGeometryMask(g, masks[k]);
    if (k == 1) { rtcSetGeometryUserData(g, S); rtcSetGeometryIntersectFilterFunction(g, alphaFilter); rtcSetGeometryOccludedFilterFunction(g, alphaFilter); S->anyAlpha = true; }
    rtcCommitGeometry(g); unsigned id = rtcAttachGeometry(S->sc, g); rtcReleaseGeometry(g);
    if (S->maps.size() <= id) S->maps.resize(id + 1);
    S->maps[id] = std::move(part[k]);
  }
  rtcCommitScene(S->sc);
}

void bk_sun(void* h, const float* d, const float* c, float ang, int baked) { Scene* S = (Scene*)h; S->sunD = norm(ld(d)); S->sunC = ld(c); S->sunAng = ang; S->sun = mx(S->sunC) > 0; S->sunBaked = baked; }
void bk_sky(void* h, int w, int hh, const float* d) {
  Scene* S = (Scene*)h; S->hasSky = true;
  if (w <= 1) { S->skyW = 0; S->skyC = ld(d); S->hasSky = mx(S->skyC) > 0; return; }
  S->skyW = w; S->skyH = hh; S->sky.assign(d, d + w * hh * 3);
}
void bk_opts(void* h, int bounces, float clampI, float bounceK, const float* amb, float eps) { Scene* S = (Scene*)h; S->bounces = bounces; S->clampI = clampI; S->bounceK = bounceK; S->amb = ld(amb); S->eps = eps; }

// Irradiance cache. a: 9 floats per point (position, normal, irradiance). n = 0 clears it.
void bk_cache(void* h, int n, const float* a, float cell) {
  Scene* S = (Scene*)h; S->cache.clear(); S->cells.clear(); S->cc = cell;
  std::vector<std::pair<uint64_t, int>> k(n);
  for (int i = 0; i < n; i++) { const float* q = a + i * 9; k[i] = {ckey((int)floorf(q[0] / cell), (int)floorf(q[1] / cell), (int)floorf(q[2] / cell)), i}; }
  std::sort(k.begin(), k.end());
  for (int i = 0; i < n; i++) {
    const float* q = a + k[i].second * 9; S->cache.push_back({ld(q), ld(q + 3), ld(q + 6)});
    auto it = S->cells.find(k[i].first); if (it == S->cells.end()) S->cells[k[i].first] = {i, i + 1}; else it->second.second = i + 1;
  }
}

// 16 floats per portal: centre, half u, half v, normal, gain, reach
void bk_portals(void* h, int n, const float* a) {
  Scene* S = (Scene*)h; S->portals.clear();
  for (int i = 0; i < n; i++, a += 16) { Portal p; p.c = ld(a); p.u = ld(a + 3); p.v = ld(a + 6); p.n = norm(ld(a + 9)); p.gain = ld(a + 12); p.reach = a[15]; p.area = 4 * len(cross(p.u, p.v)); S->portals.push_back(p); }
}

void bk_lights(void* h, int n, const float* L, const float* box, float cell) {
  Scene* S = (Scene*)h; S->lights.resize(n); if (n) memcpy(S->lights.data(), L, n * sizeof(Light));
  S->g0 = ld(box); V g1 = ld(box + 3); V e = g1 - S->g0;
  while ((e.x / cell + 1) * (e.y / cell + 1) * (e.z / cell + 1) > 400000) cell *= 1.25f;
  S->gc = cell; S->gx = std::max(1, (int)ceilf(e.x / cell)); S->gy = std::max(1, (int)ceilf(e.y / cell)); S->gz = std::max(1, (int)ceilf(e.z / cell));
  std::vector<std::vector<int>> cells((size_t)S->gx * S->gy * S->gz);
  for (int i = 0; i < n; i++) {
    const Light& l = S->lights[i]; V c = {l.px, l.py, l.pz}; float r = l.range + (l.type == L_TUBE || l.type == L_BEAM ? len({l.ux, l.uy, l.uz}) + len({l.vx, l.vy, l.vz}) : 0);
    auto cl = [](float v, int m) { return std::max(0, std::min(m - 1, (int)floorf(v))); };
    int x0 = cl((c.x - r - S->g0.x) / cell, S->gx), x1 = cl((c.x + r - S->g0.x) / cell, S->gx), y0 = cl((c.y - r - S->g0.y) / cell, S->gy), y1 = cl((c.y + r - S->g0.y) / cell, S->gy), z0 = cl((c.z - r - S->g0.z) / cell, S->gz), z1 = cl((c.z + r - S->g0.z) / cell, S->gz);
    for (int z = z0; z <= z1; z++) for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      V lo = S->g0 + v3(x, y, z) * cell, hi = lo + v3(cell);
      V q = {std::max(lo.x, std::min(hi.x, c.x)), std::max(lo.y, std::min(hi.y, c.y)), std::max(lo.z, std::min(hi.z, c.z))};
      if (len(q - c) <= r) cells[(z * S->gy + y) * S->gx + x].push_back(i);
    }
  }
  S->gOff.assign(1, 0); S->gIdx.clear();
  for (auto& c : cells) { S->gIdx.insert(S->gIdx.end(), c.begin(), c.end()); S->gOff.push_back(S->gIdx.size()); }
}

// Surface samples. out per sample (20):
//  0 direct rgb | 3 indirect rgb | 6 dir xyz (sum of unit dirs * radiance) | 9 sum of weights | 10 sun visibility
//  11 backface fraction | 12 ao | 13 sky visibility | 14 bent normal | 17 fraction of rays blocked within 3 cm
// J (optional, 6 per sample): two half axes to jitter the origin over. G (optional): geometric normals.
void bk_surface(void* h, int n, const float* P, const float* N, const float* G, const float* J, int spp, int dspp, float aoR, int seed, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel
  {
    g_rng = Rng(seed * 31 + omp_get_thread_num() + 1);
#pragma omp for schedule(dynamic, 64)
    for (int i = 0; i < n; i++) {
      Rng R((uint64_t)i * 7919 + seed * 104729); V p = ld(P + i * 3), nn = norm(ld(N + i * 3)), ng = G ? norm(ld(G + i * 3)) : nn;
      V D = v3(0), Ind = v3(0), dir = v3(0), bent = v3(0); float W = 0, sv = 0, back = 0, ao = 0, sky = 0, shut = 0;
      V ju = J ? ld(J + i * 6) : v3(0), jv = J ? ld(J + i * 6 + 3) : v3(0);
      // a handful of origins spread over the texel, each kept on this side of nearby walls
      V org[8]; int no = 1; org[0] = p;
      if (J) {
        no = 8; float a0 = R.f(), b0 = R.f();
        for (int k = 0; k < 8; k++) {
          V o = ju * (frac(a0 + (k + 0.5f) / 8) * 2 - 1) + jv * (frac(b0 + k * 0.618034f) * 2 - 1); float l = len(o); org[k] = p;
          if (l < 1e-5f) continue;
          V d = o * (1 / l); Hit hh;
          if (trace(S, p, d, l + 0.01f, hh, MASK_SOLID)) l = std::max(0.f, hh.t - 0.01f) * 0.8f;
          org[k] = p + d * l;
        }
      }
      auto addD = [&](V d, V e) { D += e; float l = lum(e) / std::max(dot(nn, d), 0.15f); dir += d * l; W += l; };
      if (dspp > 0) {
        int groups = J ? 4 : 1;
        for (int g = 0; g < groups; g++) direct(S, org[(g * 2) % no], &nn, std::max(1, dspp / groups), R, false, [&](int, V d, V e) { addD(d, e * (1.f / groups)); });
      }
      if (S->sun && dspp > 0) {
        int k = std::max(8, dspp / 2); float o1 = R.f(), o2 = R.f();
        for (int j = 0; j < k; j++) sv += sunVis(S, org[j % no], frac(o1 + (j + 0.5f) / k), frac(o2 + j * 0.618034f));
        sv /= k;
        if (S->sunBaked) { float c = dot(nn, S->sunD); if (c > 0 && sv > 0) addD(S->sunD, S->sunC * (c * sv)); }
      }
      int groups = (J && spp >= 32) ? 4 : 1;
      for (int g = 0; g < groups; g++) {
        gather(S, org[(g * 2 + 1) % no], &nn, spp / groups, R, [&](V d, V L, float w, int, const First& fi, bool base, float bw) {
          V e = L * (w / groups); Ind += e;
          float c = std::max(dot(nn, d), 0.15f), l = lum(e) / c; dir += d * l; W += l;
          if (base) {
            float q = bw / groups, v = fi.dist >= aoR ? 1 : (fi.dist / aoR) * (fi.dist / aoR);
            if (fi.back) back += q;
            if (fi.dist < 0.03f) shut += q;
            ao += v * q; bent += d * (v * q);
            if (fi.dist >= INF) sky += q;
          }
        }, !S->cache.empty());
      }
      (void)ng;
      float* o = out + i * 20; st(o, D); st(o + 3, Ind + S->amb); st(o + 6, dir); o[9] = W; o[10] = sv; o[11] = back; o[12] = ao; o[13] = sky;
      st(o + 14, dot(bent, bent) > 1e-8f ? norm(bent) : nn); o[17] = shut; o[18] = o[19] = 0;
    }
  }
}

// Volume probes. out per probe (40):
//  0 SH of indirect+sky | 12 SH of direct lights | 24 sun vis | 25 backface | 26 sky vis | 27 mean free distance
//  28..33 free distance toward +x -x +y -y +z -z | 34..36 relocation offset | 37 valid
// keys (optional) K*8 per probe: light index (or -1-portal), E rgb facing the light, dir xyz, 0.
void bk_probes(void* h, int n, const float* P, int spp, int dspp, const float* cell, int K, int seed, float* out, float* keys) {
  Scene* S = (Scene*)h;
  V cs = cell ? ld(cell) : v3(0);
  float cmin = std::min(cs.x, std::min(cs.y, cs.z));
#pragma omp parallel
  {
    g_rng = Rng(seed * 17 + omp_get_thread_num() + 5);
    struct Cand { int id; V e, d; float w; };
    std::vector<Cand> cand;
#pragma omp for schedule(dynamic, 8)
    for (int i = 0; i < n; i++) {
      Rng R((uint64_t)i * 104729 + seed * 7919); V p0 = ld(P + i * 3), p = p0;
      float valid = 1;
      if (cell) {
        V push = v3(0); float pt;
        float in = inside(S, p, 48, push, pt);
        if (in > 0.2f) {
          valid = 0;
          if (pt < cmin * 0.6f) {
            V q = p + push * (pt + std::max(0.03f, cmin * 0.1f)); V p2; float t2;
            if (inside(S, q, 48, p2, t2) < 0.15f) { p = q; valid = 1; }
          }
        } else {
          // keep a little clear of surfaces
          for (int a = 0; a < 6; a++) { Hit hh; float m = cmin * 0.15f; if (trace(S, p, AXES[a], m, hh, MASK_SOLID)) p = p - AXES[a] * (m - hh.t); }
        }
      }
      SH A, B; cand.clear();
      float back = 0, fr = 0, sv = 0, sky = 0;
      V pe[32]; V pd[32]; int npo = std::min<int>(32, S->portals.size());
      for (int k = 0; k < npo; k++) pe[k] = pd[k] = v3(0);
      auto addC = [&](int id, V d, V e) {
        for (auto& c : cand) if (c.id == id) { c.e += e; c.d += d * lum(e); c.w += lum(e); return; }
        cand.push_back({id, e, d * lum(e), lum(e)});
      };
      gather(S, p, nullptr, spp, R, [&](V d, V L, float w, int which, const First& fi, bool base, float bw) {
        V e = L * w;
        if (which >= 0 && K > 0) { pe[which] += e; pd[which] += d * lum(e); }
        else A.add(d, e);
        if (base) { if (fi.back) back += bw; fr += std::min(fi.dist, 20.f) * bw; if (fi.dist >= INF) sky += bw; }
      }, !S->cache.empty());
      for (int k = 0; k < npo; k++) if (lum(pe[k]) > 1e-6f) { B.add(norm(pd[k]), pe[k]); addC(-1 - k, norm(pd[k]), pe[k]); }
      A.c[0] += S->amb;
      if (dspp > 0) direct(S, p, nullptr, dspp, R, false, [&](int li, V d, V e) { B.add(d, e); if (K > 0 && !((int)S->lights[li].flags & LF_NOKEY)) addC(li, d, e); });
      if (S->sun) {
        for (int j = 0; j < 16; j++) sv += sunVis(S, p, (j + 0.5f) / 16, frac(j * 0.618034f));
        sv /= 16; if (S->sunBaked && sv > 0) B.add(S->sunD, S->sunC * sv);
      }
      float* o = out + i * 40; memset(o, 0, 160);
      A.store(o); B.store(o + 12);
      o[24] = sv; o[25] = back; o[26] = sky; o[27] = fr;
      if (cell) {
        float ext[3] = {cs.x, cs.y, cs.z};
        for (int a = 0; a < 6; a++) {
          float reach = ext[a / 2] * 2, s1 = ext[(a / 2 + 1) % 3] * 0.3f, s2 = ext[(a / 2 + 2) % 3] * 0.3f;
          V t1 = AXES[((a / 2 + 1) % 3) * 2], t2 = AXES[((a / 2 + 2) % 3) * 2]; float r[5];
          for (int k = 0; k < 5; k++) {
            V off = k == 0 ? v3(0) : k == 1 ? t1 * s1 : k == 2 ? t1 * -s1 : k == 3 ? t2 * s2 : t2 * -s2;
            V q = p; float ol = len(off);
            if (ol > 0 && !visible(S, p, off * (1 / ol), ol, MASK_SOLID)) { r[k] = -1; continue; }
            q = p + off; Hit hh; r[k] = trace(S, q, AXES[a], reach, hh, MASK_SOLID) ? hh.t : reach;
          }
          // the centre ray, unless most of the bundle sees further (a thin post in the way)
          float c0 = r[0]; std::sort(r, r + 5);
          float med = r[2] < 0 ? std::max(c0, r[3]) : r[2];
          float off0 = dot(p - p0, AXES[a]);
          o[28 + a] = std::max(0.f, std::max(c0, med) + off0);
        }
      }
      st(o + 34, p - p0); o[37] = valid;
      if (K > 0 && keys) {
        std::sort(cand.begin(), cand.end(), [](const Cand& a, const Cand& b) { return a.w > b.w; });
        for (int k = 0; k < K; k++) {
          float* q = keys + ((size_t)i * K + k) * 8; memset(q, 0, 32); q[7] = 0;
          if (k < (int)cand.size()) { q[0] = cand[k].id; st(q + 1, cand[k].e); st(q + 4, norm(cand[k].d)); q[7] = 1; }
        }
      }
    }
  }
}

// Total irradiance for filling the cache. out 4 per point: E rgb, backface fraction.
// depth < 0 reads the current cache; otherwise paths of that depth are traced.
void bk_fill(void* h, int n, const float* P, const float* N, int spp, int depth, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 32)
  for (int i = 0; i < n; i++) {
    Rng R((uint64_t)i * 31337 + 99 + depth); V p = ld(P + i * 3), nn = norm(ld(N + i * 3)); V E = v3(0); float back = 0;
    direct(S, p, &nn, 16, R, true, [&](int, V, V e) { E += e; });
    if (S->sun) { float c = dot(nn, S->sunD); if (c > 0) { float v = 0; for (int j = 0; j < 4; j++) v += sunVis(S, p, R); E += S->sunC * (c * v / 4); } }
    if (spp > 0) gather(S, p, &nn, spp, R, [&](V, V L, float w, int, const First& fi, bool base, float bw) { E += L * w; if (base && fi.back) back += bw; }, depth < 0);
    st(out + i * 4, E); out[i * 4 + 3] = back;
  }
}

// Ambient occlusion with bent normal. out 4 per sample.
void bk_ao(void* h, int n, const float* P, const float* N, int spp, float R0, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) {
    Rng R(i + 17); V p = ld(P + i * 3), nn = norm(ld(N + i * 3)); Frame F(nn); float ao = 0, o1 = R.f(), o2 = R.f(); V b = v3(0);
    for (int j = 0; j < spp; j++) {
      V d = F.cosd(frac(o1 + (j + 0.5f) / spp), frac(o2 + j * 0.618034f)); Hit hh;
      float v = 1; if (trace(S, p, d, R0, hh)) { float k = hh.t / R0; v = k * k; }
      ao += v; b += d * v;
    }
    out[i * 4] = ao / spp; st(out + i * 4 + 1, dot(b, b) > 1e-10f ? norm(b) : nn);
  }
}

// Plain ray casts. out 5 per ray: t, tri, nx, ny, nz. mask: 0 solid, 1 everything that blocks light, 2 what a camera sees.
void bk_cast(void* h, int n, const float* O, const float* D, float tf, int mask, float* out) {
  Scene* S = (Scene*)h; unsigned m = mask == 0 ? MASK_SOLID : mask == 1 ? MASK_LIGHT : MASK_CAM;
#pragma omp parallel for schedule(static)
  for (int i = 0; i < n; i++) {
    Hit hh; float* o = out + i * 5;
    if (trace(S, ld(O + i * 3), ld(D + i * 3), tf, hh, m)) { o[0] = hh.t; o[1] = hh.tri; st(o + 2, norm(hh.ng)); } else { o[0] = tf; o[1] = -1; o[2] = o[3] = o[4] = 0; }
  }
}
}

static V shadeCam(Scene* S, V o, V d, Rng& R, int dspp, bool withSun, V* alb, V* nrm) {
  Hit h; V glow = v3(0);
  bool hit = trace(S, o, d, INF, h, MASK_CAM); float tf = hit ? h.t : INF;
  for (const Light& L : S->lights) if (((int)L.flags & LF_VISIBLE) && L.type == L_RECT) {
    V nn = {L.dx, L.dy, L.dz}; float dn = dot(nn, d); if (dn > -1e-4f) continue; V c = {L.px, L.py, L.pz}; float t = dot(c - o, nn) / dn; if (t <= 0 || t > tf) continue;
    V q = o + d * t - c, u = {L.ux, L.uy, L.uz}, v = {L.vx, L.vy, L.vz}; if (fabsf(dot(q, u)) <= dot(u, u) && fabsf(dot(q, v)) <= dot(v, v)) glow += V{L.r, L.g, L.b};
  }
  if (!hit) { V c = skyAt(S, d) + glow; if (alb) { *alb = vmin(c, 1); *nrm = d * -1; } return c; }
  Surf s; surf(S, o, d, h, s);
  if (alb) { *alb = vmin(s.alb, 1); *nrm = s.n; }
  if (s.flags & M_SKY) return s.em + glow;
  if (s.back) s.n = s.ng;
  V q = offs(S, s), E = S->amb;
  direct(S, q, &s.n, dspp, R, true, [&](int, V, V e) { E += e; });
  if (S->sun && (withSun || S->sunBaked)) { float c = dot(s.n, S->sunD); if (c > 0) E += S->sunC * (c * sunVis(S, q, R)); }
  if (s.m->trans > 0 && S->sun) { float c = -dot(s.n, S->sunD); if (c > 0) E += S->sunC * (c * s.m->trans * sunVis(S, s.p - s.ng * S->eps, R)); }
  Frame F(s.n); float u1 = R.f(); V g = F.cosd(u1, R.f()); if (dot(g, s.ng) < 0) g = g - s.ng * (2 * dot(g, s.ng));
  V w0 = v3(1);
  if (!S->portals.empty() && S->hasSky) { PortalSet ps; E += portalSky(S, q, s.n, R, ps); if (ps.tot > 0) w0 = skyWeight(S, ps, q, s.n, g); }
  E += radiance(S, q, g, R, S->bounces, nullptr, w0) * PI;
  V a = s.alb * (1 - s.m->metal * 0.5f);
  return s.em + a * E * (1 / PI) + glow;
}

extern "C" {
// Equirectangular panorama: u = atan2(z,x)/2pi+0.5, row 0 up.
void bk_pano(void* h, const float* P, int w, int hh, int spp, int withSun, float* out) {
  Scene* S = (Scene*)h; V o = ld(P);
#pragma omp parallel for schedule(dynamic, 1)
  for (int y = 0; y < hh; y++) { Rng R(y + 5); for (int x = 0; x < w; x++) {
    V acc = v3(0);
    for (int s = 0; s < spp; s++) { float u = (x + R.f()) / w, v = (y + R.f()) / hh, ph = (u - 0.5f) * 2 * PI, th = v * PI;
      V c = shadeCam(S, o, {sinf(th) * cosf(ph), cosf(th), sinf(th) * sinf(ph)}, R, 4, withSun, nullptr, nullptr); float l = mx(c); if (l > S->clampI * 4) c = c * (S->clampI * 4 / l); acc += c; }
    st(out + (y * w + x) * 3, acc * (1.f / spp)); } }
}
// Perspective view with albedo and normal guides for the denoiser.
void bk_view(void* h, const float* P, const float* T, float fov, int w, int hh, int spp, float* out, float* alb, float* nrm) {
  Scene* S = (Scene*)h; V o = ld(P), f = norm(ld(T) - o), r = norm(cross(f, fabsf(f.y) > 0.999f ? v3(0, 0, 1) : v3(0, 1, 0))), u = cross(r, f); float k = tanf(fov * PI / 360);
#pragma omp parallel for schedule(dynamic, 1)
  for (int y = 0; y < hh; y++) { Rng R(y + 5); g_rng = Rng(y + 1000); for (int x = 0; x < w; x++) {
    V acc = v3(0), A = v3(0), N = v3(0);
    for (int s = 0; s < spp; s++) { float sx = ((x + R.f()) / w * 2 - 1) * k * w / hh, sy = (1 - (y + R.f()) / hh * 2) * k; V a, n;
      V c = shadeCam(S, o, norm(f + r * sx + u * sy), R, 6, true, &a, &n); float l = mx(c); if (l > S->clampI * 4) c = c * (S->clampI * 4 / l); acc += c; A += a; N += n; }
    size_t i = ((size_t)y * w + x) * 3; st(out + i, acc * (1.f / spp));
    if (alb) st(alb + i, A * (1.f / spp)); if (nrm) st(nrm + i, N * (1.f / spp)); } }
}
}
