// Offline light baker for Blindsight sets: path-traced irradiance with Embree. Built by setup.sh.
// Adapted from tests/neuromancer/art/world/bake.cpp.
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

static const float PI = 3.14159265358979f;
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
static inline float sstep(float a, float b, float x) { float t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }

struct Rng {
  uint64_t s;
  explicit Rng(uint64_t seed) { s = seed * 0x9E3779B97F4A7C15ull + 0x1234567ull; next(); next(); }
  inline uint32_t next() { uint64_t o = s; s = o * 6364136223846793005ull + 1442695040888963407ull; uint32_t x = ((o >> 18u) ^ o) >> 27u; uint32_t r = o >> 59u; return (x >> r) | (x << ((-r) & 31)); }
  inline float f() { return (next() >> 8) * (1.0f / 16777216.0f); }
};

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

// ------------------------------------------------------------------ scene
enum { L_POINT = 0, L_SPOT = 1, L_RECT = 2, L_TUBE = 3 };
struct Light {           // 28 floats
  float type, px, py, pz;   // position (centre)
  float r, g, b, range;     // point/spot/tube: intensity (E at 1 m); rect: radiance
  float dx, dy, dz, radius; // direction the light faces; source radius
  float ux, uy, uz, cosOut; // rect/tube half axis u; spot outer cosine
  float vx, vy, vz, cosIn;  // rect half axis v; spot inner cosine
  float flags, soft, clear, pad; // flags: 1 no shadow, 2 two sided rect, 4 visible in renders, 8 indirect only, 16 never a key
  float group, keyw, p2, p3;     // group 1..3: animated share; keyw: weight when choosing keys
};
enum { M_TWO = 1, M_VISONLY = 2, M_NOSHADOW = 4, M_SKY = 8, M_INVIS = 16 };
struct Mat {             // 12 floats
  float r, g, b, tex;
  float er, eg, eb, flags;
  float opacity, rough, metal, etex; // etex: emission multiplied by texture when > 0
};
struct Tex { int w, h; const float* d; }; // rgba linear

struct Scene {
  RTCDevice dev; RTCScene sc, scT, scN; // opaque, partial, no-shadow
  std::vector<float> P, N, UV, C; std::vector<int> I, M; std::vector<Mat> mats; std::vector<Light> lights; std::vector<Tex> texs;
  std::vector<int> map[3];
  V sunD{0, 1, 0}, sunC{0, 0, 0}; float sunAng = 0.01f; bool sun = false;
  int skyW = 0, skyH = 0; std::vector<float> sky; V skyC{0, 0, 0};
  float clampI = 50, bounceK = 1; int bounces = 3; V amb{0, 0, 0};
  // light grid
  V g0{0, 0, 0}; float gc = 4; int gx = 0, gy = 0, gz = 0; std::vector<int> gOff, gIdx;
};

struct Hit { float t, u, v; int tri; V ng; };

static void build(Scene* S, RTCScene& sc, std::vector<int>& map) {
  sc = nullptr; if (map.empty()) return;
  sc = rtcNewScene(S->dev);
  RTCGeometry g = rtcNewGeometry(S->dev, RTC_GEOMETRY_TYPE_TRIANGLE);
  float* vb = (float*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_VERTEX, 0, RTC_FORMAT_FLOAT3, 12, S->P.size() / 3);
  memcpy(vb, S->P.data(), S->P.size() * 4);
  unsigned* ib = (unsigned*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_INDEX, 0, RTC_FORMAT_UINT3, 12, map.size());
  for (size_t i = 0; i < map.size(); i++) for (int k = 0; k < 3; k++) ib[i * 3 + k] = S->I[map[i] * 3 + k];
  rtcCommitGeometry(g); rtcAttachGeometry(sc, g); rtcReleaseGeometry(g); rtcCommitScene(sc);
}
static inline bool trace1(RTCScene sc, const std::vector<int>& map, V o, V d, float tf, Hit& h) {
  if (!sc) return false;
  RTCRayHit r; r.ray.org_x = o.x; r.ray.org_y = o.y; r.ray.org_z = o.z; r.ray.tnear = 0; r.ray.dir_x = d.x; r.ray.dir_y = d.y; r.ray.dir_z = d.z; r.ray.time = 0; r.ray.tfar = tf; r.ray.mask = -1; r.ray.id = 0; r.ray.flags = 0;
  r.hit.geomID = RTC_INVALID_GEOMETRY_ID; r.hit.instID[0] = RTC_INVALID_GEOMETRY_ID;
  rtcIntersect1(sc, &r);
  if (r.hit.geomID == RTC_INVALID_GEOMETRY_ID) return false;
  h.t = r.ray.tfar; h.u = r.hit.u; h.v = r.hit.v; h.tri = map[r.hit.primID]; h.ng = {r.hit.Ng_x, r.hit.Ng_y, r.hit.Ng_z}; return true;
}
static inline bool occ1(RTCScene sc, V o, V d, float tf) {
  if (!sc) return false;
  RTCRay r; r.org_x = o.x; r.org_y = o.y; r.org_z = o.z; r.tnear = 0; r.dir_x = d.x; r.dir_y = d.y; r.dir_z = d.z; r.time = 0; r.tfar = tf; r.mask = -1; r.id = 0; r.flags = 0;
  rtcOccluded1(sc, &r); return r.tfar < 0;
}
static void texAt(const Scene* S, int tri, float bu, float bv, float* out) {
  const Mat& m = S->mats[S->M[tri]];
  if (m.tex < 0) { out[0] = out[1] = out[2] = out[3] = 1; return; }
  const Tex& T = S->texs[(int)m.tex];
  int a = S->I[tri * 3], b = S->I[tri * 3 + 1], c = S->I[tri * 3 + 2]; float w = 1 - bu - bv;
  float u = S->UV[a * 2] * w + S->UV[b * 2] * bu + S->UV[c * 2] * bv, v = S->UV[a * 2 + 1] * w + S->UV[b * 2 + 1] * bu + S->UV[c * 2 + 1] * bv;
  u -= floorf(u); v -= floorf(v);
  int x = std::min(T.w - 1, (int)(u * T.w)), y = std::min(T.h - 1, (int)(v * T.h));
  const float* p = T.d + (y * T.w + x) * 4; out[0] = p[0]; out[1] = p[1]; out[2] = p[2]; out[3] = p[3];
}
static inline float cover(const Scene* S, const Hit& h) { float t[4]; texAt(S, h.tri, h.u, h.v, t); return S->mats[S->M[h.tri]].opacity * t[3]; }

static bool visible(const Scene* S, V o, V d, float tf, Rng& R) {
  if (occ1(S->sc, o, d, tf)) return false;
  if (S->scT) for (int i = 0; i < 6; i++) {
    Hit h; if (!trace1(S->scT, S->map[1], o, d, tf, h)) return true;
    if (R.f() < cover(S, h)) return false;
    float s = h.t + 1e-3f; o = o + d * s; tf -= s; if (tf <= 0) return true;
  }
  return true;
}
static bool trace(const Scene* S, V o, V d, float tf, Hit& h, Rng& R, bool cam = false) {
  bool hit = trace1(S->sc, S->map[0], o, d, tf, h); if (hit) tf = h.t;
  if (cam && S->scN) { Hit g; if (trace1(S->scN, S->map[2], o, d, tf, g)) { h = g; tf = g.t; hit = true; } }
  if (S->scT) {
    float adv = 0; V oo = o;
    for (int i = 0; i < 8; i++) {
      Hit g; if (!trace1(S->scT, S->map[1], oo, d, tf - adv, g)) break;
      if (R.f() < cover(S, g)) { h = g; h.t += adv; return true; }
      float s = g.t + 1e-3f; oo = oo + d * s; adv += s; if (adv >= tf) break;
    }
  }
  return hit;
}

static V skyAt(const Scene* S, V d) {
  if (!S->skyW) return S->skyC;
  float u = atan2f(d.z, d.x) / (2 * PI) + 0.5f, v = acosf(std::max(-1.f, std::min(1.f, d.y))) / PI;
  float x = u * S->skyW - 0.5f, y = std::min((float)S->skyH - 1, std::max(0.f, v * S->skyH - 0.5f));
  int x0 = (int)floorf(x), y0 = (int)y; float fx = x - x0, fy = y - y0; int y1 = std::min(S->skyH - 1, y0 + 1);
  x0 = (x0 + S->skyW) % S->skyW; int x1 = (x0 + 1) % S->skyW;
  auto at = [&](int i, int j) { return ld(&S->sky[(j * S->skyW + i) * 3]); };
  return (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy;
}

// ------------------------------------------------------------------ lights
struct LS { V d; float dist; V e; }; // e: irradiance on a surface facing the light

static inline float window_(float d2, float range) { float r2 = range * range; if (d2 >= r2) return 0; float k = 1 - (d2 / r2) * (d2 / r2); return k * k; }

static bool sampleLight(const Light& L, V p, float r1, float r2, LS& s) {
  V c = {L.px, L.py, L.pz}, col = {L.r, L.g, L.b};
  V dc = c - p; float d2c = dot(dc, dc);
  if (L.type == L_RECT) {
    float w = window_(d2c, L.range); if (w <= 0) return false;
    V u = {L.ux, L.uy, L.uz}, v = {L.vx, L.vy, L.vz}; float A = 4 * len(cross(u, v));
    V q = c + u * (r1 * 2 - 1) + v * (r2 * 2 - 1); V d = q - p; float d2 = dot(d, d), dist = sqrtf(d2); d = d * (1 / std::max(dist, 1e-6f));
    float cs = -dot(d, {L.dx, L.dy, L.dz}); if ((int)L.flags & 2) cs = fabsf(cs); if (cs <= 0) return false;
    s.d = d; s.dist = dist; s.e = col * (cs * A * w / std::max(d2, A * 0.02f + 1e-4f)); return true;
  }
  V q = c; float pdfw = 1;
  if (L.type == L_TUBE) {
    V u = {L.ux, L.uy, L.uz}; q = c + u * (r1 * 2 - 1);
    float t = std::max(-1.f, std::min(1.f, dot(p - c, u) / std::max(dot(u, u), 1e-9f))); V dn = c + u * t - p; d2c = dot(dn, dn);
    // equi-angular sampling: points near the receiver are chosen in proportion to the light they give
    float hl = len(u);
    if (hl > 1e-4f) {
      V ax = u * (1 / hl); float s0 = dot(p - c, ax); V perp = (p - c) - ax * s0;
      float r2m = std::max(std::max(L.radius * L.radius, L.pad * L.pad), 0.01f), h = sqrtf(dot(perp, perp) + r2m);
      float a0 = atanf((-hl - s0) / h), a1 = atanf((hl - s0) / h), span = a1 - a0;
      if (span > 1e-3f) {
        float s = std::max(-hl, std::min(hl, s0 + h * tanf(a0 + span * r1)));
        q = c + ax * s; pdfw = span * ((s - s0) * (s - s0) + h * h) / (h * 2 * hl);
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
  if (L.type == L_POINT && L.soft > 0) k = 1 - L.soft * (1 - sstep(-0.5f, 0.6f, -dot(d, {L.dx, L.dy, L.dz})));
  if (L.type == L_TUBE && L.soft > 0) { // directional tube: emission weighted toward d
    float cs = -dot(d, {L.dx, L.dy, L.dz}); k = (1 - L.soft) + L.soft * std::max(0.f, cs) * 2; if (k <= 0) return false;
  }
  float r2m = std::max(std::max(L.radius * L.radius, L.pad * L.pad), 0.01f);
  s.d = d; s.dist = dist; s.e = col * (k * w * pdfw / (d2 + r2m)); return true;
}
// Unshadowed estimate used for choosing lights.
static float estimate(const Light& L, V p, const V* n) {
  V c = {L.px, L.py, L.pz};
  if (L.type == L_TUBE) {
    V u = {L.ux, L.uy, L.uz}; float hl = len(u);
    if (hl > 1e-4f) {
      V ax = u * (1 / hl); float s0 = dot(p - c, ax); V perp = (p - c) - ax * s0;
      V dn = c + ax * std::max(-hl, std::min(hl, s0)) - p; float w = window_(dot(dn, dn), L.range); if (w <= 0) return 0;
      float r2m = std::max(std::max(L.radius * L.radius, L.pad * L.pad), 0.01f), h = sqrtf(dot(perp, perp) + r2m);
      float a0 = atanf((-hl - s0) / h), a1 = atanf((hl - s0) / h), span = a1 - a0;
      // the integral along the tube, judged at the middle of the angle it subtends
      V d = c + ax * (s0 + h * tanf(a0 + span * 0.5f)) - p; float dist = len(d); d = d * (1 / std::max(dist, 1e-5f));
      float k = span / (h * 2 * hl) * w;
      if (L.soft > 0) k *= (1 - L.soft) + L.soft * std::max(0.f, -dot(d, {L.dx, L.dy, L.dz})) * 2;
      if (n) k *= sat(dot(*n, d) + 0.05f + 0.3f * std::min(1.f, span));
      return lum({L.r, L.g, L.b}) * k;
    }
  }
  V d = c - p; float d2 = dot(d, d); float w = window_(d2, L.range); if (w <= 0) return 0;
  float dist = sqrtf(d2); d = d * (1 / std::max(dist, 1e-5f));
  float I = lum({L.r, L.g, L.b});
  float k = 1;
  if (L.type == L_SPOT) k = sstep(L.cosOut, L.cosIn, -dot(d, {L.dx, L.dy, L.dz}));
  if (L.type == L_POINT && L.soft > 0) k = 1 - L.soft * (1 - sstep(-0.5f, 0.6f, -dot(d, {L.dx, L.dy, L.dz})));
  if (L.type == L_RECT) {
    V u = {L.ux, L.uy, L.uz}, v = {L.vx, L.vy, L.vz}; float A = 4 * len(cross(u, v));
    float cs = -dot(d, {L.dx, L.dy, L.dz}); if ((int)L.flags & 2) cs = fabsf(cs);
    float ext = sqrtf(A);
    if (cs < -ext / (dist + ext)) return 0;
    I *= A * std::max(cs, 0.15f * sat(ext / (dist + 1e-3f)));
    if (n) k = sat(dot(*n, d) + ext / (dist + 1e-3f));
    return I * k * w / (d2 + A * 0.3f + 1e-3f);
  }
  if (n) k *= sat(dot(*n, d) + 0.05f + L.radius / (dist + 1e-3f));
  return I * k * w / std::max(d2, L.radius * L.radius + 1e-4f);
}

static inline bool lit(const Scene* S, const Light& L, V o, const LS& s, Rng& R) {
  if ((int)L.flags & 1) return true;
  float tf = s.dist - std::max(L.clear, std::max(0.01f, L.type == L_RECT ? 0.01f : L.radius)); if (tf <= 0) return true;
  return visible(S, o, s.d, tf, R);
}
static void lightsAt(const Scene* S, V p, const int*& idx, int& n) {
  static const int none = 0;
  if (!S->gx) { idx = &none; n = 0; return; }
  int x = (int)floorf((p.x - S->g0.x) / S->gc), y = (int)floorf((p.y - S->g0.y) / S->gc), z = (int)floorf((p.z - S->g0.z) / S->gc);
  x = std::max(0, std::min(S->gx - 1, x)); y = std::max(0, std::min(S->gy - 1, y)); z = std::max(0, std::min(S->gz - 1, z));
  int c = (z * S->gy + y) * S->gx + x; idx = S->gIdx.data() + S->gOff[c]; n = S->gOff[c + 1] - S->gOff[c];
}

// One shadow ray chosen in proportion to the estimate.
static V directOne(const Scene* S, V p, V n, Rng& R) {
  const int* idx; int cnt; lightsAt(S, p, idx, cnt); if (!cnt) return v3(0);
  float tot = 0, pick = 0; int sel = -1;
  for (int i = 0; i < cnt; i++) { float e = estimate(S->lights[idx[i]], p, &n); if (e <= 0) continue; tot += e; if (R.f() * tot < e) { sel = idx[i]; pick = e; } }
  if (sel < 0) return v3(0);
  LS s; const Light& L = S->lights[sel]; if (!sampleLight(L, p, R.f(), R.f(), s)) return v3(0);
  float c = dot(n, s.d); if (c <= 0 || !lit(S, L, p, s, R)) return v3(0);
  return s.e * (c * tot / pick);
}
static float sunVis(const Scene* S, V p, Rng& R, V* out = nullptr) {
  Frame F(S->sunD); float r = sqrtf(R.f()) * S->sunAng, a = R.f() * 2 * PI; V d = norm(F.w(r * cosf(a), r * sinf(a), 1));
  if (out) *out = d; return visible(S, p, d, 1e30f, R) ? 1.f : 0.f;
}

struct Surf { V p, n, ng, alb, em; bool back; int flags; const Mat* m; };
static void surf(const Scene* S, V o, V d, const Hit& h, Surf& s) {
  int a = S->I[h.tri * 3], b = S->I[h.tri * 3 + 1], c = S->I[h.tri * 3 + 2]; float w = 1 - h.u - h.v;
  const Mat& m = S->mats[S->M[h.tri]]; s.m = &m; s.flags = (int)m.flags;
  s.p = o + d * h.t; s.ng = norm(h.ng);
  s.n = norm(ld(&S->N[a * 3]) * w + ld(&S->N[b * 3]) * h.u + ld(&S->N[c * 3]) * h.v);
  s.back = dot(s.ng, d) > 0;
  if (s.back) { s.ng = s.ng * -1; if (s.flags & M_TWO) { s.n = s.n * -1; s.back = false; } }
  if (dot(s.n, s.ng) < 0) s.n = s.ng;
  float t[4]; texAt(S, h.tri, h.u, h.v, t); V tc = {t[0], t[1], t[2]};
  s.alb = V{m.r, m.g, m.b} * tc; s.em = {m.er, m.eg, m.eb}; if (m.etex > 0) s.em = s.em * tc;
  if (!S->C.empty()) { V vc = ld(&S->C[a * 3]) * w + ld(&S->C[b * 3]) * h.u + ld(&S->C[c * 3]) * h.v; s.alb = s.alb * vc; if (m.etex > 1.5f) s.em = s.em * vc; }
}
static inline V offs(const Surf& s) { return s.p + s.ng * 2e-3f; }

// Radiance arriving along a ray. `back` reports a first hit on a back face.
static V radiance(const Scene* S, V o, V d, Rng& R, int depth, bool cam, bool* back = nullptr, float* dist = nullptr) {
  V acc = v3(0), thr = v3(1);
  for (int b = 0;; b++) {
    Hit h;
    if (!trace(S, o, d, 1e30f, h, R, cam && b == 0)) { acc += thr * skyAt(S, d); if (dist && !b) *dist = 1e30f; break; }
    Surf s; surf(S, o, d, h, s);
    if (!b) { if (back) *back = s.back; if (dist) *dist = h.t; }
    if (s.flags & M_SKY) { acc += thr * s.em; break; }
    if (s.back) break;
    if (!(s.flags & M_VISONLY) || (cam && !b)) acc += thr * s.em;
    V q = offs(s); V E = directOne(S, q, s.n, R) + S->amb;
    if (S->sun) { float c = dot(s.n, S->sunD); if (c > 0 && dot(s.ng, S->sunD) > 0) E += S->sunC * (c * sunVis(S, q, R)); }
    V a = s.alb * ((1 - s.m->metal * 0.5f) / PI);
    acc += thr * a * E;
    if (b + 1 >= depth) break;
    thr = thr * s.alb * (S->bounceK * (1 - s.m->metal * 0.3f));
    if (b >= 1) { float pr = std::min(0.95f, mx(thr) * 1.5f); if (R.f() > pr) break; thr = thr * (1 / pr); }
    Frame F(s.n); d = F.cosd(R.f(), R.f()); if (dot(d, s.ng) <= 0) d = d - s.ng * (2 * dot(d, s.ng)); o = q;
  }
  float l = mx(acc); if (!cam && l > S->clampI) acc = acc * (S->clampI / l);
  return acc;
}

// Direct light at a point. The lights that matter most each get their own stratified samples;
// the rest share what is left through systematic sampling. Calls f(dir, E) with the cosine applied.
static thread_local const Light* curL = nullptr;
template <class Fn> static void direct(const Scene* S, V p, const V* n, int spp, Rng& R, Fn f, bool cam = false) {
  const int* idx; int cnt; lightsAt(S, p, idx, cnt); if (!cnt) return;
  float tot = 0; std::vector<float> est(cnt);
  for (int i = 0; i < cnt; i++) { const Light& L = S->lights[idx[i]]; est[i] = (!cam && ((int)L.flags & 8)) ? 0 : estimate(L, p, n); tot += est[i]; }
  if (tot <= 0) return;
  auto one = [&](const Light& L, int k, float wgt) {
    curL = &L;
    bool wide = L.type == L_RECT || L.type == L_TUBE;
    k = wide || L.radius > 0 ? std::min(k, spp) : 1;
    float o1 = R.f(), o2 = R.f();
    if (wide) {
      // unshadowed light from several cheap points, scaled by the visibility that fewer rays find
      V ext = {L.ux, L.uy, L.uz}; V dc = V{L.px, L.py, L.pz} - p; float e2 = dot(ext, ext) + (L.type == L_RECT ? dot({L.vx, L.vy, L.vz}, {L.vx, L.vy, L.vz}) : 0);
      int M = e2 > 0.04f * dot(dc, dc) ? std::max(k, std::min(12, k * 3)) : k;
      V U = v3(0), dir = v3(0); float vis = 0, all = 0; LS spare; bool have = false;
      for (int j = 0; j < M; j++) {
        LS s; if (!sampleLight(L, p, fmodf(o1 + (j + 0.5f) / M, 1.f), fmodf(o2 + j * 0.618034f, 1.f), s)) continue;
        float c = n ? dot(*n, s.d) : 1; if (c <= 0) continue;
        float w = lum(s.e) * c + 1e-12f; U += s.e * c; dir += s.d * w;
        if ((j * k) % M < k) { all += w; if (lit(S, L, p, s, R)) vis += w; }
        else if (!have) { spare = s; have = true; }
      }
      if (all <= 0 && have) { all = 1; vis = lit(S, L, p, spare, R) ? 1 : 0; }
      if (vis > 0) f(norm(dir), U * (wgt * (vis / all) / M));
      return;
    }
    for (int j = 0; j < k; j++) {
      LS s; if (!sampleLight(L, p, fmodf(o1 + (j + 0.5f) / k, 1.f), fmodf(o2 + j * 0.618034f, 1.f), s)) continue;
      float c = n ? dot(*n, s.d) : 1; if (c <= 0) continue;
      if (lit(S, L, p, s, R)) f(s.d, s.e * (c * wgt / k));
    }
  };
  float budget = spp * 2.f, cut = tot / budget, tail = 0;
  for (int i = 0; i < cnt; i++) {
    if (est[i] <= 0) continue;
    if (est[i] < cut) { tail += est[i]; continue; }
    one(S->lights[idx[i]], std::max(1, (int)(est[i] / tot * budget + 0.5f)), 1);
  }
  if (tail > 0) {
    int m = std::max(2, (int)(tail / tot * budget + 0.5f)); float step = tail / m, at = R.f() * step, acc = 0;
    for (int i = 0; i < cnt; i++) {
      if (est[i] <= 0 || est[i] >= cut) continue;
      acc += est[i]; int hits = 0;
      while (at < acc) { hits++; at += step; }
      if (hits) one(S->lights[idx[i]], 1, hits * step / est[i]);
    }
  }
}

extern "C" {

void* bk_new(int nv, const float* P, const float* N, const float* UV, int nt, const int* I, const int* M, int nm, const float* mats) {
  Scene* S = new Scene; S->dev = rtcNewDevice(nullptr);
  S->P.assign(P, P + nv * 3); S->N.assign(N, N + nv * 3); S->UV.assign(UV, UV + nv * 2); S->I.assign(I, I + nt * 3); S->M.assign(M, M + nt);
  S->mats.resize(nm); memcpy(S->mats.data(), mats, nm * sizeof(Mat));
  for (int i = 0; i < nt; i++) { const Mat& m = S->mats[M[i]]; int f = (int)m.flags; S->map[(f & M_NOSHADOW) ? 2 : m.opacity < 0.999f ? 1 : 0].push_back(i); }
  build(S, S->sc, S->map[0]); build(S, S->scT, S->map[1]); build(S, S->scN, S->map[2]);
  return S;
}
void bk_free(void* h) { Scene* S = (Scene*)h; for (auto s : {S->sc, S->scT, S->scN}) if (s) rtcReleaseScene(s); rtcReleaseDevice(S->dev); delete S; }
void bk_colors(void* h, const float* C) { Scene* S = (Scene*)h; S->C.assign(C, C + S->P.size()); }
void bk_tex(void* h, int w, int hh, const float* d) { ((Scene*)h)->texs.push_back({w, hh, d}); }
void bk_sun(void* h, const float* d, const float* c, float ang) { Scene* S = (Scene*)h; S->sunD = norm(ld(d)); S->sunC = ld(c); S->sunAng = ang; S->sun = mx(S->sunC) > 0; }
void bk_sky(void* h, int w, int hh, const float* d) { Scene* S = (Scene*)h; if (w <= 1) { S->skyW = 0; S->skyC = ld(d); return; } S->skyW = w; S->skyH = hh; S->sky.assign(d, d + w * hh * 3); }
void bk_opts(void* h, int bounces, float clampI, float bounceK, const float* amb) { Scene* S = (Scene*)h; S->bounces = bounces; S->clampI = clampI; S->bounceK = bounceK; S->amb = ld(amb); }

void bk_lights(void* h, int n, const float* L, const float* box, float cell) {
  Scene* S = (Scene*)h; S->lights.resize(n); memcpy(S->lights.data(), L, n * sizeof(Light));
  S->g0 = ld(box); V g1 = ld(box + 3); V e = g1 - S->g0;
  while ((e.x / cell) * (e.y / cell) * (e.z / cell) > 400000) cell *= 1.25f;
  S->gc = cell; S->gx = std::max(1, (int)ceilf(e.x / cell)); S->gy = std::max(1, (int)ceilf(e.y / cell)); S->gz = std::max(1, (int)ceilf(e.z / cell));
  std::vector<std::vector<int>> cells(S->gx * S->gy * S->gz);
  for (int i = 0; i < n; i++) {
    const Light& l = S->lights[i]; V c = {l.px, l.py, l.pz}; float r = l.range + (l.type == L_TUBE ? len({l.ux, l.uy, l.uz}) : 0);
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

// Surface samples. out per sample (16): direct rgb, indirect rgb, dir xyz (luminance-weighted sum of unit dirs),
// sum of weights, sun visibility, backface fraction, ao, sky visibility, luminance of groups 1..3, luminance of all direct (20).
// J (optional, 6 per sample): two half-axes to jitter the origin over.
void bk_surface(void* h, int n, const float* P, const float* N, const float* J, int spp, int dspp, float aoR, int seed, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) {
    Rng R((uint64_t)i * 7919 + seed * 104729); V p = ld(P + i * 3), nn = norm(ld(N + i * 3)); Frame F(nn);
    V D = v3(0), Ind = v3(0), dir = v3(0); float W = 0, sv = 0, back = 0, ao = 0, sky = 0, G[4] = {0, 0, 0, 0};
    V ju = J ? ld(J + i * 6) : v3(0), jv = J ? ld(J + i * 6 + 3) : v3(0);
    auto at = [&]() {
      if (!J) return p;
      V o = ju * (R.f() * 2 - 1) + jv * (R.f() * 2 - 1); float l = len(o); if (l < 1e-5f) return p;
      V d = o * (1 / l); Hit h;
      if (trace1(S->sc, S->map[0], p, d, l + 0.01f, h)) l = std::max(0.f, h.t - 0.01f) * 0.8f;  // stay on this side of walls
      return p + d * l; };
    if (dspp > 0) {
      int groups = J ? 4 : 1;
      for (int g = 0; g < groups; g++) direct(S, at(), &nn, std::max(1, dspp / groups), R, [&](V d, V e) {
        V E = e * (1.f / groups); D += E; G[(int)curL->group & 3] += lum(E); float l = lum(e) / std::max(dot(nn, d), 0.1f) / groups; dir += d * l; W += l; });
      if (S->sun && dot(nn, S->sunD) > -0.2f) { int k = std::max(4, dspp / 2); for (int j = 0; j < k; j++) sv += sunVis(S, at(), R); sv /= k; }
    }
    float o1 = R.f(), o2 = R.f(), W2 = 0; V dir2 = v3(0);
    for (int j = 0; j < spp; j++) {
      float u = fmodf(o1 + (j + 0.5f) / spp, 1.f), v = fmodf(o2 + j * 0.618034f + (R.f() - 0.5f) / spp + 1, 1.f);
      V d = F.cosd(u, v); bool bk = false; float t = 0;
      V L = radiance(S, at(), d, R, S->bounces, false, &bk, &t);
      if (bk) back += 1;
      ao += t >= aoR ? 1 : (t / aoR) * (t / aoR) * 0.5f;
      if (t > 1e29f) sky += 1;
      Ind += L; float l = lum(L) * PI / std::max(dot(nn, d), 0.1f); dir2 += d * l; W2 += l;
    }
    if (spp) { Ind = Ind * (PI / spp); dir += dir2 * (1.f / spp); W += W2 / spp; back /= spp; ao /= spp; sky /= spp; }
    // the direct part was added unscaled above; fix by keeping them consistent
    float* o = out + i * 20; st(o, D); st(o + 3, Ind + S->amb); st(o + 6, dir); o[9] = W; o[10] = sv; o[11] = back; o[12] = ao; o[13] = sky; o[14] = G[1]; o[15] = G[2]; o[16] = G[3]; o[17] = G[0] + G[1] + G[2] + G[3]; o[18] = o[19] = 0;
  }
}

// Volume probes. out per probe (32): SH of indirect+sky (12: c0, cx, cy, cz rgb) as irradiance,
// SH of direct lights (12), sun visibility, backface fraction, mean free distance, 0, dominant direct dir (3), 0.
// irradiance(n) = c0 + cx n.x + cy n.y + cz n.z
void bk_probes(void* h, int n, const float* P, int spp, int dspp, int withSun, int seed, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 16)
  for (int i = 0; i < n; i++) {
    Rng R((uint64_t)i * 104729 + seed * 7919); V p = ld(P + i * 3);
    V a0 = v3(0), ax = v3(0), ay = v3(0), az = v3(0), b0 = v3(0), bx = v3(0), by = v3(0), bz = v3(0), dd = v3(0);
    float back = 0, fr = 0, sv = 0, o1 = R.f(), o2 = R.f();
    // L1 fit of clamped cosine: E(n) ~ sum_i E_i (1/4 + n.d_i/2)
    auto add = [](V& c0, V& cx, V& cy, V& cz, V d, V e) { c0 += e * 0.25f; cx += e * (0.5f * d.x); cy += e * (0.5f * d.y); cz += e * (0.5f * d.z); };
    for (int j = 0; j < spp; j++) {
      float u = (j + o1) / spp, v = fmodf(o2 + j * 0.618034f, 1.f); V d = sphere(u, v); bool bk = false; float t = 0;
      V L = radiance(S, p, d, R, S->bounces, false, &bk, &t); if (bk) back++; fr += std::min(t, 20.f);
      add(a0, ax, ay, az, d, L * (4 * PI / spp));
    }
    a0 += S->amb;
    float G[4] = {0, 0, 0, 0};
    if (dspp > 0) direct(S, p, nullptr, dspp, R, [&](V d, V e) { add(b0, bx, by, bz, d, e); dd += d * lum(e); G[(int)curL->group & 3] += lum(e) * 0.25f; });
    if (S->sun) { for (int j = 0; j < 8; j++) sv += sunVis(S, p, R); sv /= 8; if (withSun) add(b0, bx, by, bz, S->sunD, S->sunC * sv); }
    float* o = out + i * 32; memset(o, 0, 128);
    st(o, a0); st(o + 3, ax); st(o + 6, ay); st(o + 9, az); st(o + 12, b0); st(o + 15, bx); st(o + 18, by); st(o + 21, bz);
    o[24] = sv; o[25] = spp ? back / spp : 0; o[26] = spp ? fr / spp : 0; o[27] = G[1]; o[28] = G[2]; o[29] = G[3]; o[30] = G[0] + G[1] + G[2] + G[3];
  }
}

// Ambient occlusion only, with bent normal. out 4 per sample.
void bk_ao(void* h, int n, const float* P, const float* N, int spp, float R0, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) {
    Rng R(i + 17); V p = ld(P + i * 3), nn = norm(ld(N + i * 3)); Frame F(nn); float ao = 0, o1 = R.f(), o2 = R.f(); V b = v3(0);
    for (int j = 0; j < spp; j++) {
      V d = F.cosd(fmodf(o1 + (j + 0.5f) / spp, 1.f), fmodf(o2 + j * 0.618034f, 1.f)); Hit hh;
      float v = 1; if (trace(S, p, d, R0, hh, R)) { float k = hh.t / R0; v = k * k; }
      ao += v; b += d * v;
    }
    out[i * 4] = ao / spp; st(out + i * 4 + 1, mx(v3(fabsf(b.x), fabsf(b.y), fabsf(b.z))) > 1e-6f ? norm(b) : nn);
  }
}

// Visibility of each listed light from each point: out[i*k+j] = unshadowed-or-shadowed irradiance facing the light (rgb) .
void bk_lightvis(void* h, int n, const float* P, int k, const int* which, int spp, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 16)
  for (int i = 0; i < n; i++) {
    Rng R(i + 99); V p = ld(P + i * 3);
    for (int j = 0; j < k; j++) {
      const Light& L = S->lights[which[j]]; V acc = v3(0);
      if (estimate(L, p, nullptr) > 0) for (int s = 0; s < spp; s++) { LS l; if (sampleLight(L, p, (s + R.f()) / spp, R.f(), l) && lit(S, L, p, l, R)) acc += l.e; }
      st(out + (i * k + j) * 3, acc * (1.f / spp));
    }
  }
}

// The four strongest lights seen from each point. out per probe 4 x (light index or -1, visibility 0..1).
static float analytic(const Light& L, V p) {
  V c = {L.px, L.py, L.pz}; float I = lum({L.r, L.g, L.b});
  if (L.type == L_TUBE) {
    V u = {L.ux, L.uy, L.uz}; float hl = len(u);
    if (hl > 1e-4f) {
      V ax = u * (1 / hl); float s0 = dot(p - c, ax); V perp = (p - c) - ax * s0;
      V dn = c + ax * std::max(-hl, std::min(hl, s0)) - p; float w = window_(dot(dn, dn), L.range); if (w <= 0) return 0;
      float r2m = std::max(std::max(L.radius * L.radius, L.pad * L.pad), 0.01f), h = sqrtf(dot(perp, perp) + r2m);
      float a0 = atanf((-hl - s0) / h), a1 = atanf((hl - s0) / h), k = (a1 - a0) / (h * 2 * hl) * w;
      if (L.soft > 0) { V d = norm(c + ax * (s0 + h * tanf((a0 + a1) * 0.5f)) - p); k *= (1 - L.soft) + L.soft * std::max(0.f, -dot(d, {L.dx, L.dy, L.dz})) * 2; }
      return I * k;
    }
  }
  V d = c - p; float d2 = dot(d, d); float w = window_(d2, L.range); if (w <= 0) return 0;
  d = d * (1 / std::max(sqrtf(d2), 1e-5f)); float cs = -dot(d, {L.dx, L.dy, L.dz});
  if (L.type == L_RECT) { float A = 4 * len(cross({L.ux, L.uy, L.uz}, {L.vx, L.vy, L.vz})); if ((int)L.flags & 2) cs = fabsf(cs); return I * A * std::max(cs, 0.f) * w / (d2 + A * 0.3f + 1e-3f); }
  float k = L.type == L_SPOT ? sstep(L.cosOut, L.cosIn, cs) : 1;
  if (L.type == L_POINT && L.soft > 0) k = 1 - L.soft * (1 - sstep(-0.5f, 0.6f, cs));
  return I * k * w / (d2 + std::max(std::max(L.radius * L.radius, L.pad * L.pad), 0.01f));
}
void bk_keys(void* h, int n, const float* P, int spp, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 16)
  for (int i = 0; i < n; i++) {
    Rng R(i + 4242); V p = ld(P + i * 3); const int* idx; int cnt; lightsAt(S, p, idx, cnt);
    std::vector<std::pair<float, int>> c;
    for (int j = 0; j < cnt; j++) { const Light& L = S->lights[idx[j]]; if ((int)L.flags & 24) continue; float a = analytic(L, p) * L.keyw; if (a > 1e-4f) c.push_back({-a, idx[j]}); }
    std::sort(c.begin(), c.end()); if (c.size() > 12) c.resize(12);
    struct K { float w; int i; float v; }; std::vector<K> ks;
    for (auto& q : c) {
      const Light& L = S->lights[q.second]; float all = 0, vis = 0;
      for (int s = 0; s < spp; s++) { LS l; if (!sampleLight(L, p, (s + 0.5f) / spp, fmodf(s * 0.618034f + 0.3f, 1.f), l)) continue; float w = lum(l.e) + 1e-9f; all += w; if (lit(S, L, p, l, R)) vis += w; }
      if (vis > 0) ks.push_back({-q.first * vis / all, q.second, vis / all});
    }
    std::sort(ks.begin(), ks.end(), [](const K& a, const K& b) { return a.w > b.w; });
    for (int k = 0; k < 4; k++) { out[i * 8 + k * 2] = k < (int)ks.size() ? ks[k].i : -1; out[i * 8 + k * 2 + 1] = k < (int)ks.size() ? ks[k].v : 0; }
  }
}
// Visibility of each listed light from each point: out[i*k+j] = visible share, or -1 out of reach.
void bk_vis(void* h, int n, const float* P, int k, const int* which, int spp, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 16)
  for (int i = 0; i < n; i++) {
    Rng R(i + 77); V p = ld(P + i * 3);
    for (int j = 0; j < k; j++) {
      const Light& L = S->lights[which[j]]; float all = 0, vis = 0;
      if (analytic(L, p) > 0) for (int s = 0; s < spp; s++) { LS l; if (sampleLight(L, p, (s + 0.5f) / spp, fmodf(s * 0.618034f + 0.3f, 1.f), l)) { float w = lum(l.e) + 1e-9f; all += w; if (lit(S, L, p, l, R)) vis += w; } }
      out[i * k + j] = all > 0 ? vis / all : -1;
    }
  }
}
// Moves probes that sit too close to a surface away from it.
void bk_relax(void* h, int n, float* P, float r) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 32)
  for (int i = 0; i < n; i++) {
    V p = ld(P + i * 3), p0 = p;
    for (int it = 0; it < 3; it++) {
      float best = r; V push = v3(0);
      for (int j = 0; j < 26; j++) {
        V d = sphere((j + 0.5f) / 26, fmodf(j * 0.618034f, 1.f)); Hit hh;
        if (trace1(S->sc, S->map[0], p, d, best, hh)) { V nn = norm(hh.ng); if (dot(nn, d) > 0) continue; best = hh.t; push = nn * (r - hh.t * std::max(0.3f, -dot(nn, d))); }
      }
      if (best >= r) break;
      V q = p + push; V o = q - p0; float l = len(o); if (l > r * 1.5f) q = p0 + o * (r * 1.5f / l);
      V m = q - p; float ml = len(m); if (ml < 1e-4f || occ1(S->sc, p, m * (1 / ml), ml)) break; p = q;
    }
    st(P + i * 3, p);
  }
}

static V shadeCam(Scene* S, V o, V d, Rng& R, int dspp) {
  Hit h; V glow = v3(0);
  bool hit = trace(S, o, d, 1e30f, h, R, true); float tf = hit ? h.t : 1e30f;
  for (const Light& L : S->lights) if ((int)L.flags & 4) {
    V c = {L.px, L.py, L.pz}, col = {L.r, L.g, L.b}, nn = {L.dx, L.dy, L.dz};
    if (L.type == L_RECT) {
      float dn = dot(nn, d); if (fabsf(dn) < 1e-4f || (dn > 0 && !((int)L.flags & 2))) continue; float t = dot(c - o, nn) / dn; if (t <= 0 || t > tf + 0.05f) continue;
      V q = o + d * t - c, u = {L.ux, L.uy, L.uz}, v = {L.vx, L.vy, L.vz}; if (fabsf(dot(q, u)) <= dot(u, u) && fabsf(dot(q, v)) <= dot(v, v)) glow += col;
      continue;
    }
    float rad = std::max(L.radius, 0.04f), area = PI * rad * rad;
    if (L.type == L_TUBE) {
      V u = {L.ux, L.uy, L.uz}; float uu = std::max(dot(u, u), 1e-8f); V w0 = c - o; float b = dot(d, u), den = uu - b * b;
      float s = den > 1e-8f ? std::max(-1.f, std::min(1.f, (b * dot(d, w0) - dot(u, w0)) / den)) : 0; c = c + u * s; area = 4 * sqrtf(uu) * rad;
    }
    V w0 = c - o; float t = dot(w0, d); if (t <= 0 || t > tf + rad + L.clear) continue;
    V off = w0 - d * t; if (dot(off, off) > rad * rad) continue;
    float k = 1; if (L.type == L_SPOT) k = sstep(L.cosOut, L.cosIn, -dot(d, nn)); if (L.type == L_TUBE && L.soft > 0) k = (1 - L.soft) + L.soft * std::max(0.f, -dot(d, nn)) * 2;
    glow += col * (k / area);
  }
  if (!hit) return skyAt(S, d) + glow;
  Surf s; surf(S, o, d, h, s);
  if (s.flags & M_SKY) return s.em + glow;
  if (s.back) { s.n = s.ng; }
  V q = offs(s), E = S->amb;
  direct(S, q, &s.n, dspp, R, [&](V l, V e) { E += e; }, true);
  if (S->sun) { float c = dot(s.n, S->sunD); if (c > 0) E += S->sunC * (c * sunVis(S, q, R)); }
  Frame F(s.n); V g = F.cosd(R.f(), R.f()); if (dot(g, s.ng) < 0) g = g - s.ng * (2 * dot(g, s.ng));
  E += radiance(S, q, g, R, S->bounces, false) * PI;
  return s.em + s.alb * E * (1 / PI) + glow;
}
// Equirectangular panorama: u = atan2(z,x)/2pi+0.5, v = acos(y)/pi.
void bk_pano(void* h, const float* P, int w, int hh, int spp, float* out) {
  Scene* S = (Scene*)h; V o = ld(P);
#pragma omp parallel for schedule(dynamic, 1)
  for (int y = 0; y < hh; y++) { Rng R(y + 5); for (int x = 0; x < w; x++) {
    V acc = v3(0);
    for (int s = 0; s < spp; s++) { float u = (x + R.f()) / w, v = (y + R.f()) / hh, ph = (u - 0.5f) * 2 * PI, th = v * PI;
      V c = shadeCam(S, o, {sinf(th) * cosf(ph), cosf(th), sinf(th) * sinf(ph)}, R, 2); float l = mx(c); if (l > 400) c = c * (400 / l); acc += c; }
    st(out + (y * w + x) * 3, acc * (1.f / spp)); } }
}
void bk_view(void* h, const float* P, const float* T, float fov, int w, int hh, int spp, float* out) {
  Scene* S = (Scene*)h; V o = ld(P), f = norm(ld(T) - o), r = norm(cross(f, {0, 1, 0})), u = cross(r, f); float k = tanf(fov * PI / 360);
#pragma omp parallel for schedule(dynamic, 1)
  for (int y = 0; y < hh; y++) { Rng R(y + 5); for (int x = 0; x < w; x++) {
    V acc = v3(0);
    for (int s = 0; s < spp; s++) { float sx = ((x + R.f()) / w * 2 - 1) * k * w / hh, sy = (1 - (y + R.f()) / hh * 2) * k;
      acc += shadeCam(S, o, norm(f + r * sx + u * sy), R, 4); }
    st(out + (y * w + x) * 3, acc * (1.f / spp)); } }
}
// Plain ray casts. out 5 per ray: t, tri, nx, ny, nz
void bk_cast(void* h, int n, const float* O, const float* D, float tf, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(static)
  for (int i = 0; i < n; i++) { Hit hh; float* o = out + i * 5;
    if (trace1(S->sc, S->map[0], ld(O + i * 3), ld(D + i * 3), tf, hh)) { o[0] = hh.t; o[1] = hh.tri; st(o + 2, norm(hh.ng)); } else { o[0] = tf; o[1] = -1; o[2] = o[3] = o[4] = 0; } }
}
}
