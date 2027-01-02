// Offline path tracer for the sets of Dark City, on Embree 4.
// Grown from tests/neuromancer/art/world/bake.cpp. Lamps fall off, cone and pattern exactly as
// js/gfx/glsl.js draws them, and light is gathered separately for several groups of lamps so that
// the game can rescale each group when its lamps are switched.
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
#include <map>

static const float PI = 3.14159265358979f;
static const int MAXG = 8;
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
static inline float fract(float x) { return x - floorf(x); }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }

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
  V disc(float u, float v) const { float r = sqrtf(u), p = 2 * PI * v; return t * (r * cosf(p)) + b * (r * sinf(p)); }
};
static inline V sphere(float u, float v) { float z = 1 - 2 * u, r = sqrtf(std::max(0.f, 1 - z * z)), p = 2 * PI * v; return {r * cosf(p), z, r * sinf(p)}; }

// ------------------------------------------------------------------ gobos, as in glsl.js
static float gHash(float x, float y) { x = fract(x * 123.34f); y = fract(y * 456.21f); float d = x * (x + 45.32f) + y * (y + 45.32f); x += d; y += d; return fract(x * y); }
static float gNoise(float x, float y) {
  float i = floorf(x), j = floorf(y), f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  return mixf(mixf(gHash(i, j), gHash(i + 1, j), f), mixf(gHash(i, j + 1), gHash(i + 1, j + 1), f), g);
}
static float gobo(int id, float qx, float qy, float n, float soft) {
  float ax = fabsf(qx), ay = fabsf(qy);
  float frame = 1 - sstep(1 - soft, 1, std::max(ax, ay));
  switch (id) {
    case 1: { float f = fract((qy * 0.5f + 0.5f) * n); float s = sstep(0, 0.12f + soft * 2, f) * (1 - sstep(0.5f, 0.62f + soft * 2, f));
      return frame * s * mixf(0.35f, 1, sstep(0.012f, 0.03f, fabsf(ax - 0.62f))); }
    case 2: { float gx = (qx * 0.5f + 0.5f) * std::max(1.f, floorf(n * 0.67f + 0.5f)), gy = (qy * 0.5f + 0.5f) * n;
      return frame * (1 - sstep(0.44f - soft, 0.47f, fabsf(fract(gx) - 0.5f))) * (1 - sstep(0.44f - soft, 0.47f, fabsf(fract(gy) - 0.5f))); }
    case 3: return frame * (1 - sstep(0.3f - soft, 0.4f, fabsf(fract((qx * 0.5f + 0.5f) * n) - 0.5f)));
    case 4: { float cy = std::max(qy - 0.2f, 0.f) * 1.25f; float w = (1 - sstep(0.9f - soft, 1, sqrtf(qx * qx + cy * cy))) * sstep(-1, -1 + soft, qy);
      return w * sstep(0.03f, 0.06f + soft, ax) * sstep(0.02f, 0.05f + soft, fabsf(qy - 0.2f)); }
    case 5: { float v = gNoise(qx * n, qy * n) * 0.6f + gNoise(qx * n * 2.3f + 7, qy * n * 2.3f + 7) * 0.4f; return sstep(0.42f, 0.62f, v) * (1 - sstep(0.6f, 1, sqrtf(qx * qx + qy * qy))); }
  }
  float r = sqrtf(qx * qx + qy * qy), an = atan2f(qy, qx);
  if (id == 6) { float f = fabsf(fract(an / 6.2831853f * n) - 0.5f); return (1 - sstep(0.36f, 0.46f, f)) * (1 - sstep(0.9f, 1, r)) * sstep(0.15f, 0.25f, r) * sstep(0.02f, 0.06f, fabsf(r - 0.6f)); }
  float sp = fabsf(fract(an / 6.2831853f + r * n * 0.5f) - 0.5f); return sstep(0.12f, 0.3f, sp) * (1 - sstep(0.85f, 1, r));
}

// ------------------------------------------------------------------ scene
enum { L_POINT = 0, L_SPOT = 1, L_AREA = 2 };
enum { LF_NOSHADOW = 1, LF_TWO = 2 };
struct Light {            // 28 floats
  float type, px, py, pz;
  float r, g, b, range;      // point, spot: colour * intensity. area: intensity along its axis
  float dx, dy, dz, radius;  // direction faced; size of the source for soft shadows
  float cosOut, cosIn, near, group; // near: occluders closer than this to the lamp are ignored
  float gid, gn, gsx, gsy;   // gobo
  float leak, bounce, ux, uy; // leak: share of light that passes occluders; bounce: weight in indirect light; area half axes
  float uz, vx, vy, vz;
};
enum { T_TWO = 1, T_NOSHADOW = 2, T_EMITX = 8, T_NOVIS = 32 };
// T_EMITX: emission is carried by an area light.
// T_NOVIS: ignored when measuring lamp visibility.
struct Tri { V alb, em; float cover; int flags, group; };

struct Scene {
  RTCDevice dev; RTCScene sc = nullptr, scT = nullptr, scN = nullptr, scV = nullptr;
  std::vector<float> P; std::vector<Tri> T; std::vector<int> map[4];
  std::vector<Light> lights; int groups = 1;
  V sunD{0, 1, 0}, sunC{0, 0, 0}; float sunAng = 0.01f; bool sun = false; int sunG = 0;
  int skyW = 0, skyH = 0; std::vector<float> sky; V skyC{0, 0, 0}; int skyG = -1; // -1: sky kept apart
  float clampI = 20, bounceK = 1, nearR = 0.4f, decay = 2, backK = 0; int bounces = 4;
  V g0{0, 0, 0}; float gc = 4; int gx = 0, gy = 0, gz = 0; std::vector<int> gOff, gIdx;
};
struct Hit { float t; int tri; V ng; };

static void build(Scene* S, RTCScene& sc, std::vector<int>& map) {
  sc = nullptr; if (map.empty()) return;
  sc = rtcNewScene(S->dev);
  RTCGeometry g = rtcNewGeometry(S->dev, RTC_GEOMETRY_TYPE_TRIANGLE);
  float* vb = (float*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_VERTEX, 0, RTC_FORMAT_FLOAT3, 12, map.size() * 3);
  unsigned* ib = (unsigned*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_INDEX, 0, RTC_FORMAT_UINT3, 12, map.size());
  for (size_t i = 0; i < map.size(); i++) { memcpy(vb + i * 9, &S->P[map[i] * 9], 36); for (int k = 0; k < 3; k++) ib[i * 3 + k] = i * 3 + k; }
  rtcCommitGeometry(g); rtcAttachGeometry(sc, g); rtcReleaseGeometry(g); rtcCommitScene(sc);
}
static inline bool trace1(RTCScene sc, const std::vector<int>& map, V o, V d, float tf, Hit& h, float tn = 0) {
  if (!sc) return false;
  RTCRayHit r; r.ray.org_x = o.x; r.ray.org_y = o.y; r.ray.org_z = o.z; r.ray.tnear = tn; r.ray.dir_x = d.x; r.ray.dir_y = d.y; r.ray.dir_z = d.z; r.ray.time = 0; r.ray.tfar = tf; r.ray.mask = -1; r.ray.id = 0; r.ray.flags = 0;
  r.hit.geomID = RTC_INVALID_GEOMETRY_ID; r.hit.instID[0] = RTC_INVALID_GEOMETRY_ID;
  rtcIntersect1(sc, &r);
  if (r.hit.geomID == RTC_INVALID_GEOMETRY_ID) return false;
  h.t = r.ray.tfar; h.tri = map[r.hit.primID]; h.ng = {r.hit.Ng_x, r.hit.Ng_y, r.hit.Ng_z}; return true;
}
static inline bool occ1(RTCScene sc, V o, V d, float tf) {
  if (!sc || tf <= 0) return false;
  RTCRay r; r.org_x = o.x; r.org_y = o.y; r.org_z = o.z; r.tnear = 0; r.dir_x = d.x; r.dir_y = d.y; r.dir_z = d.z; r.time = 0; r.tfar = tf; r.mask = -1; r.id = 0; r.flags = 0;
  rtcOccluded1(sc, &r); return r.tfar < 0;
}
// Share of light passing along a segment.
static float pass(const Scene* S, V o, V d, float tf, bool forVis = false) {
  if (tf <= 0) return 1;
  if (occ1(S->sc, o, d, tf)) return 0;
  if (!forVis && occ1(S->scV, o, d, tf)) return 0;
  float k = 1;
  if (S->scT) for (int i = 0; i < 6; i++) {
    Hit h; if (!trace1(S->scT, S->map[1], o, d, tf, h)) break;
    k *= 1 - S->T[h.tri].cover; if (k < 0.03f) return 0;
    float s = h.t + 2e-3f; o = o + d * s; tf -= s; if (tf <= 0) break;
  }
  return k;
}
static bool trace(const Scene* S, V o, V d, float tf, Hit& h, Rng& R, bool withN = true) {
  bool hit = trace1(S->sc, S->map[0], o, d, tf, h); if (hit) tf = h.t;
  Hit g;
  if (S->scV && trace1(S->scV, S->map[3], o, d, tf, g)) { h = g; tf = g.t; hit = true; }
  if (withN && S->scN && trace1(S->scN, S->map[2], o, d, tf, g)) { h = g; tf = g.t; hit = true; }
  if (S->scT) {
    float adv = 0; V oo = o;
    for (int i = 0; i < 8; i++) {
      if (!trace1(S->scT, S->map[1], oo, d, tf - adv, g)) break;
      if (R.f() < S->T[g.tri].cover) { h = g; h.t += adv; return true; }
      float s = g.t + 2e-3f; oo = oo + d * s; adv += s; if (adv >= tf) break;
    }
  }
  return hit;
}
static V skyAt(const Scene* S, V d) {
  if (!S->skyW) return S->skyC;
  float u = atan2f(d.z, d.x) / (2 * PI) + 0.5f, v = acosf(std::max(-1.f, std::min(1.f, d.y))) / PI;
  int x = std::min(S->skyW - 1, std::max(0, (int)(u * S->skyW))), y = std::min(S->skyH - 1, std::max(0, (int)(v * S->skyH)));
  return ld(&S->sky[(y * S->skyW + x) * 3]);
}

// ------------------------------------------------------------------ lights
static inline float fall(const Scene* S, float d, float range) {
  float q = d / range; q *= q; float w = sat(1 - q * q); float dd = d * d + S->nearR * S->nearR;
  return w * w / (S->decay == 2 ? dd : powf(dd, S->decay * 0.5f));
}
// Unshadowed strength of a lamp toward p (before colour). `blur` widens gobo patterns for bounce light.
static float shape(const Scene* S, const Light& L, V p, V& dir, float& d, float blur = 0) {
  V v = V{L.px, L.py, L.pz} - p; float d2 = dot(v, v);
  if (d2 >= L.range * L.range) { d = 1e9f; dir = v3(0, 1, 0); return 0; }
  d = sqrtf(d2); dir = v * (1 / std::max(d, 1e-4f));
  int t = (int)L.type;
  if (t == L_AREA) {
    float cs = -dot(dir, {L.dx, L.dy, L.dz}); if ((int)L.gid & LF_TWO) cs = fabsf(cs);
    if (L.gid == 4) cs = 1; // omni cluster
    if (cs <= 0) return 0;
    float q = d / L.range; q *= q; float w = sat(1 - q * q);
    return cs * w * w / (d2 + L.radius * L.radius + 0.01f);
  }
  float k = fall(S, d, L.range);
  if (t == L_SPOT) {
    V f = {L.dx, L.dy, L.dz}; float cs = -dot(dir, f);
    if (cs <= L.cosOut) return 0;
    if (L.gid > 0.5f) {
      V up = fabsf(f.y) > 0.98f ? v3(0, 0, 1) : v3(0, 1, 0); V bx = norm(cross(f, up)), by = cross(bx, f);
      float qx = -dot(dir, bx) / cs * L.gsx, qy = -dot(dir, by) / cs * L.gsy;
      if (blur > 0) { // average over the pattern: bounce light does not need every slat
        float s = 0; for (int i = 0; i < 4; i++) s += gobo((int)L.gid, qx + ((i & 1) ? blur : -blur) * 0.5f, qy + (i - 1.5f) * blur, L.gn, 0.03f + d * 0.008f);
        k *= s * 0.25f;
      } else k *= gobo((int)L.gid, qx, qy, L.gn, 0.03f + d * 0.008f);
    } else k *= sstep(L.cosOut, L.cosIn, cs);
  }
  return k;
}
// One visibility sample toward the lamp.
static float visOne(const Scene* S, const Light& L, V p, float u, float v, float radK = 1, bool forVis = false) {
  V c = {L.px, L.py, L.pz}, q = c;
  if ((int)L.type == L_AREA) {
    if ((int)L.gid & 1) return 1;
    q = c + V{L.ux, L.uy, L.uz} * (u * 2 - 1) + V{L.vx, L.vy, L.vz} * (v * 2 - 1);
  } else if (L.radius > 0) {
    V ax = c - p; float dl = len(ax); Frame F(ax * (1 / std::max(dl, 1e-6f)));
    V off = F.disc(u, v) * std::min(L.radius * radK, dl * 0.5f + 0.02f); float ol = len(off);
    if (ol > L.near && L.near < 2.f) { Hit hh; V od = off * (1 / ol); if (trace1(S->sc, S->map[0], c, od, ol, hh, L.near)) off = od * (hh.t * 0.9f); }
    q = c + off;
  }
  V d = q - p; float dist = len(d); d = d * (1 / std::max(dist, 1e-6f));
  float k = pass(S, p, d, dist - L.near, forVis);
  return k + (1 - k) * L.leak;
}
static void lightsAt(const Scene* S, V p, const int*& idx, int& n) {
  static const int none = 0;
  if (!S->gx) { idx = &none; n = 0; return; }
  int x = std::max(0, std::min(S->gx - 1, (int)floorf((p.x - S->g0.x) / S->gc))), y = std::max(0, std::min(S->gy - 1, (int)floorf((p.y - S->g0.y) / S->gc))), z = std::max(0, std::min(S->gz - 1, (int)floorf((p.z - S->g0.z) / S->gc)));
  int c = (z * S->gy + y) * S->gx + x; idx = S->gIdx.data() + S->gOff[c]; n = S->gOff[c + 1] - S->gOff[c];
}
static float sunVis(const Scene* S, V p, Rng& R) {
  Frame F(S->sunD); V d = norm(S->sunD + F.disc(R.f(), R.f()) * S->sunAng); return pass(S, p, d, 1e30f);
}

struct Acc { V g[MAXG]; };

// Direct light at a bounce vertex, by group. Up to `k` shadow rays chosen in proportion to strength.
static void directAt(const Scene* S, V p, V n, Rng& R, int k, Acc& E) {
  const int* idx; int cnt; lightsAt(S, p, idx, cnt);
  if (cnt) {
    float est[256]; int m = std::min(cnt, 256); float tot = 0;
    for (int i = 0; i < m; i++) {
      const Light& L = S->lights[idx[i]]; V d; float dist; est[i] = 0;
      if (L.bounce <= 0) continue;
      float s = shape(S, L, p, d, dist, 0.08f); if (s <= 0) continue;
      float c = dot(n, d); if (c <= 0) continue;
      est[i] = s * c * L.bounce * (lum({L.r, L.g, L.b}) + 1e-6f); tot += est[i];
    }
    if (tot > 0) {
      float step = tot / k, at = R.f() * step, acc = 0;
      for (int i = 0; i < m; i++) {
        if (est[i] <= 0) continue;
        acc += est[i]; int hits = 0; while (at < acc && hits < k) { hits++; at += step; }
        if (!hits) continue;
        const Light& L = S->lights[idx[i]];
        float vis = visOne(S, L, p, R.f(), R.f());
        if (vis > 0) { V col = {L.r, L.g, L.b}; E.g[(int)L.group] += col * (vis * hits * step / (lum(col) + 1e-6f)); }
      }
    }
  }
  if (S->sun) { float c = dot(n, S->sunD); if (c > 0) E.g[S->sunG] += S->sunC * (c * sunVis(S, p, R)); }
}

struct Path { Acc a; V sky; bool back; float t; bool miss; };

static void radiance(const Scene* S, V o, V d, Rng& R, int depth, Path& out) {
  for (int i = 0; i < S->groups; i++) out.a.g[i] = v3(0);
  out.sky = v3(0); out.back = false; out.t = 1e30f; out.miss = false;
  V thr = v3(1);
  for (int b = 0;; b++) {
    Hit h;
    if (!trace(S, o, d, 1e30f, h, R)) {
      if (!b) { out.miss = true; out.sky = skyAt(S, d); }
      else if (S->skyG >= 0) out.a.g[S->skyG] += thr * skyAt(S, d);
      break;
    }
    const Tri& T = S->T[h.tri]; V ng = norm(h.ng); bool back = dot(ng, d) > 0;
    if (back) { ng = ng * -1; if (T.flags & T_TWO) back = false; }
    if (!b) { out.back = back; out.t = h.t; }
    if (back) { if (S->backK <= 0) break; thr = thr * S->backK; }
    if (!(T.flags & T_EMITX)) out.a.g[T.group] += thr * T.em;
    V q = o + d * h.t + ng * 3e-3f;
    Acc E; for (int i = 0; i < S->groups; i++) E.g[i] = v3(0);
    directAt(S, q, ng, R, b ? 1 : 2, E);
    V a = thr * T.alb * (1 / PI);
    for (int i = 0; i < S->groups; i++) out.a.g[i] += a * E.g[i];
    if (b + 1 >= depth) break;
    thr = thr * T.alb * S->bounceK;
    if (b >= 1) { float pr = std::min(0.95f, mx(thr) * 2.f); if (R.f() > pr) break; thr = thr * (1 / pr); }
    Frame F(ng); d = F.cosd(R.f(), R.f()); o = q;
  }
  for (int i = 0; i < S->groups; i++) { float l = mx(out.a.g[i]); if (l > S->clampI) out.a.g[i] = out.a.g[i] * (S->clampI / l); }
}

extern "C" {

// P: 9 floats per triangle. A: 10 floats per triangle (alb rgb, em rgb, cover, flags, group, 0).
void* tr_new(int nt, const float* P, const float* A) {
  Scene* S = new Scene; S->dev = rtcNewDevice(nullptr);
  S->P.assign(P, P + (size_t)nt * 9); S->T.resize(nt);
  for (int i = 0; i < nt; i++) {
    const float* a = A + i * 10; Tri& t = S->T[i];
    t.alb = ld(a); t.em = ld(a + 3); t.cover = a[6]; t.flags = (int)a[7]; t.group = (int)a[8];
    int w = (t.flags & T_NOSHADOW) ? 2 : t.cover < 0.999f ? 1 : (t.flags & T_NOVIS) ? 3 : 0;
    S->map[w].push_back(i);
  }
  build(S, S->sc, S->map[0]); build(S, S->scT, S->map[1]); build(S, S->scN, S->map[2]); build(S, S->scV, S->map[3]);
  return S;
}
void tr_free(void* h) { Scene* S = (Scene*)h; for (auto s : {S->sc, S->scT, S->scN, S->scV}) if (s) rtcReleaseScene(s); rtcReleaseDevice(S->dev); delete S; }
void tr_opts(void* h, int bounces, float clampI, float bounceK, float nearR, float decay, float backK, int groups) {
  Scene* S = (Scene*)h; S->bounces = bounces; S->clampI = clampI; S->bounceK = bounceK; S->nearR = nearR; S->decay = decay; S->backK = backK; S->groups = std::max(1, std::min(MAXG, groups));
}
void tr_sun(void* h, const float* d, const float* c, float ang, int g) { Scene* S = (Scene*)h; S->sunD = norm(ld(d)); S->sunC = ld(c); S->sunAng = ang; S->sun = mx(S->sunC) > 0; S->sunG = g; }
void tr_sky(void* h, int w, int hh, const float* d, int g) { Scene* S = (Scene*)h; S->skyG = g; if (w <= 1) { S->skyW = 0; S->skyC = ld(d); return; } S->skyW = w; S->skyH = hh; S->sky.assign(d, d + w * hh * 3); }
void tr_group(void* h, const int* g) { Scene* S = (Scene*)h; for (size_t i = 0; i < S->T.size(); i++) S->T[i].group = g[i]; }

void tr_lights(void* h, int n, const float* L, const float* box, float cell) {
  Scene* S = (Scene*)h; S->lights.resize(n); if (n) memcpy(S->lights.data(), L, n * sizeof(Light));
  S->g0 = ld(box); V e = ld(box + 3) - S->g0;
  while ((e.x / cell) * (e.y / cell) * (e.z / cell) > 300000) cell *= 1.25f;
  S->gc = cell; S->gx = std::max(1, (int)ceilf(e.x / cell)); S->gy = std::max(1, (int)ceilf(e.y / cell)); S->gz = std::max(1, (int)ceilf(e.z / cell));
  std::vector<std::vector<int>> cells(S->gx * S->gy * S->gz);
  auto cl = [](float v, int m) { return std::max(0, std::min(m - 1, (int)floorf(v))); };
  for (int i = 0; i < n; i++) {
    const Light& l = S->lights[i]; V c = {l.px, l.py, l.pz}; float r = l.range;
    int x0 = cl((c.x - r - S->g0.x) / cell, S->gx), x1 = cl((c.x + r - S->g0.x) / cell, S->gx), y0 = cl((c.y - r - S->g0.y) / cell, S->gy), y1 = cl((c.y + r - S->g0.y) / cell, S->gy), z0 = cl((c.z - r - S->g0.z) / cell, S->gz), z1 = cl((c.z + r - S->g0.z) / cell, S->gz);
    for (int z = z0; z <= z1; z++) for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      V lo = S->g0 + v3(x, y, z) * cell, hi = lo + v3(cell);
      V q = {std::max(lo.x, std::min(hi.x, c.x)), std::max(lo.y, std::min(hi.y, c.y)), std::max(lo.z, std::min(hi.z, c.z))};
      if (len(q - c) <= r) cells[(z * S->gy + y) * S->gx + x].push_back(i);
    }
  }
  S->gOff.assign(1, 0); S->gIdx.clear();
  for (auto& c : cells) { S->gIdx.insert(S->gIdx.end(), c.begin(), c.end()); S->gOff.push_back(c.size() + S->gOff.back()); }
}

// Volume probes. Stride = 16 + 12*G.
// [0] backface fraction [1] mean free distance [2] openness within aoR [3] sky visibility
// [4..6] openness direction (sum of open dirs) [7] sun visibility
// [8..10] sky L0 [11..13] sky L1 (luminance, relative) [14] nearest hit [15] 0
// then per group: L0 rgb, L1 x rgb, y rgb, z rgb.  E(n) = c0 + cx n.x + cy n.y + cz n.z
void tr_probes(void* h, int n, const float* P, int spp, float aoR, int seed, float* out) {
  Scene* S = (Scene*)h; int G = S->groups, W = 16 + 12 * G;
#pragma omp parallel for schedule(dynamic, 16)
  for (int i = 0; i < n; i++) {
    Rng R((uint64_t)i * 104729 + seed * 7919); V p = ld(P + i * 3); float* o = out + (size_t)i * W; memset(o, 0, W * 4);
    V sh[MAXG][4]; for (int g = 0; g < G; g++) for (int k = 0; k < 4; k++) sh[g][k] = v3(0);
    V open = v3(0), s0 = v3(0), s1 = v3(0); float back = 0, fr = 0, ao = 0, sky = 0, nearT = 1e9f, o1 = R.f(), o2 = R.f();
    float w = 4 * PI / spp; Path pa;
    for (int j = 0; j < spp; j++) {
      V d = sphere((j + o1) / spp, fract(o2 + j * 0.618034f));
      radiance(S, p, d, R, S->bounces, pa);
      if (pa.back) back++;
      fr += std::min(pa.t, 30.f); nearT = std::min(nearT, pa.t);
      float v = pa.t >= aoR ? 1 : (pa.t / aoR); ao += v; open += d * v;
      if (pa.miss) { sky++; s0 += pa.sky * (w * 0.25f); s1 += d * (lum(pa.sky) * w * 0.5f); }
      for (int g = 0; g < G; g++) { V e = pa.a.g[g] * w; sh[g][0] += e * 0.25f; sh[g][1] += e * (0.5f * d.x); sh[g][2] += e * (0.5f * d.y); sh[g][3] += e * (0.5f * d.z); }
    }
    float sv = 0; if (S->sun) { for (int j = 0; j < 8; j++) sv += sunVis(S, p, R); sv /= 8; }
    o[0] = back / spp; o[1] = fr / spp; o[2] = ao / spp; o[3] = sky / spp; st(o + 4, open * (1.f / spp)); o[7] = sv;
    st(o + 8, s0); float l0 = lum(s0); st(o + 11, l0 > 1e-9f ? s1 * (1 / l0) : v3(0)); o[14] = nearT;
    for (int g = 0; g < G; g++) for (int k = 0; k < 4; k++) st(o + 16 + g * 12 + k * 3, sh[g][k]);
  }
}

// Surface samples. Stride = 16 + 3*G.
// [0..2] direction of arriving light (luminance weighted, |.|<=1) [3] backface fraction
// [4..6] bent normal * openness [7] ao   [8..10] sky irradiance [11] sky visibility [12] sun visibility [13] far openness
// J: optional 6 floats, two half axes to jitter over.
void tr_surface(void* h, int n, const float* P, const float* N, const float* J, int spp, float aoR, float farR, int seed, float* out) {
  Scene* S = (Scene*)h; int G = S->groups, W = 16 + 3 * G;
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) {
    Rng R((uint64_t)i * 7919 + seed * 104729); V p = ld(P + i * 3), nn = norm(ld(N + i * 3)); Frame F(nn);
    float* o = out + (size_t)i * W; memset(o, 0, W * 4);
    V acc[MAXG]; for (int g = 0; g < G; g++) acc[g] = v3(0);
    V pts[4] = {p, p, p, p};
    if (J) { V ju = ld(J + i * 6), jv = ld(J + i * 6 + 3);
      for (int k = 0; k < 4; k++) { V off = ju * (((k & 1) + R.f()) - 1) + jv * (((k >> 1) + R.f()) - 1); float l = len(off); if (l < 1e-5f) continue;
        V d = off * (1 / l); Hit hh; if (trace1(S->sc, S->map[0], p, d, l + 0.01f, hh)) l = std::max(0.f, hh.t - 0.01f) * 0.8f; pts[k] = p + d * l; } }
    V dir = v3(0), bent = v3(0), sky = v3(0); float wsum = 0, back = 0, ao = 0, far = 0, sv = 0, o1 = R.f(), o2 = R.f(); Path pa;
    for (int j = 0; j < spp; j++) {
      V d = F.cosd(fract(o1 + (j + 0.5f) / spp), fract(o2 + j * 0.618034f + (R.f() - 0.5f) / spp));
      radiance(S, pts[j & 3], d, R, S->bounces, pa);
      if (pa.back) back++;
      float v = pa.t >= aoR ? 1 : (pa.t / aoR) * (pa.t / aoR) * 0.6f; ao += v;
      float f = pa.t >= farR ? 1 : pa.t / farR; far += f; bent += d * (0.5f * v + 0.5f * f);
      if (pa.miss) { sv++; sky += pa.sky; }
      float l = 0; for (int g = 0; g < G; g++) { acc[g] += pa.a.g[g]; l += lum(pa.a.g[g]); }
      l /= std::max(dot(nn, d), 0.15f); dir += d * l; wsum += l;
    }
    float inv = 1.f / std::max(spp, 1);
    if (wsum > 0) st(o, dir * (1 / wsum));
    o[3] = back * inv; st(o + 4, bent * inv); o[7] = ao * inv; st(o + 8, sky * (PI * inv)); o[11] = sv * inv;
    if (S->sun && dot(nn, S->sunD) > -0.1f) { float s = 0; for (int j = 0; j < 8; j++) s += sunVis(S, pts[j & 3], R); o[12] = s / 8; }
    o[13] = far * inv;
    for (int g = 0; g < G; g++) st(o + 16 + g * 3, acc[g] * (PI * inv));
  }
}

// Occlusion only. out 8: ao, bent*ao xyz, far openness, backface fraction, sky, 0
void tr_ao(void* h, int n, const float* P, const float* N, int spp, float aoR, float farR, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) {
    Rng R(i + 17); V p = ld(P + i * 3), nn = norm(ld(N + i * 3)); Frame F(nn); float ao = 0, far = 0, back = 0, sky = 0, o1 = R.f(), o2 = R.f(); V b = v3(0);
    for (int j = 0; j < spp; j++) {
      V d = F.cosd(fract(o1 + (j + 0.5f) / spp), fract(o2 + j * 0.618034f)); Hit hh; float v = 1, f = 1;
      if (trace(S, p, d, farR, hh, R)) { float k = hh.t / aoR; v = k >= 1 ? 1 : k * k * 0.6f; f = hh.t / farR; if (dot(hh.ng, d) > 0 && !(S->T[hh.tri].flags & T_TWO)) back++; } else sky++;
      ao += v; far += f; b += d * (0.5f * v + 0.5f * f);
    }
    float* o = out + i * 8; float inv = 1.f / spp; o[0] = ao * inv; st(o + 1, b * inv); o[4] = far * inv; o[5] = back * inv; o[6] = sky * inv; o[7] = 0;
  }
}

// Visibility of lamps. For each point i and slot j, which[i*k+j] is a lamp (or -1).
// out[i*k+j] = visibility 0..1, or -1 where the lamp does not reach. J optional jitter (3 floats: half extents).
// N optional: receivers facing away report -2.
void tr_vis(void* h, int n, const float* P, const float* N, const float* J, int k, const int* which, int spp, float radK, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 32)
  for (int i = 0; i < n; i++) {
    Rng R(i * 31 + 99); V p = ld(P + i * 3);
    for (int j = 0; j < k; j++) {
      int li = which[(size_t)i * k + j]; float& o = out[(size_t)i * k + j];
      if (li < 0) { o = -1; continue; }
      const Light& L = S->lights[li]; V c = {L.px, L.py, L.pz}, v = c - p; float d = len(v);
      if (d >= L.range) { o = -1; continue; }
      v = v * (1 / std::max(d, 1e-5f));
      if ((int)L.type == L_SPOT && -dot(v, {L.dx, L.dy, L.dz}) < L.cosOut - 0.08f) { o = -1; continue; }
      if (N && dot(ld(N + i * 3), v) < -0.05f) { o = -2; continue; }
      float s = 0, o1 = R.f(), o2 = R.f();
      for (int q = 0; q < spp; q++) {
        V pp = p;
        if (J) { V off = ld(J + i * 3) * v3(R.f() * 2 - 1, R.f() * 2 - 1, R.f() * 2 - 1); float l = len(off);
          if (l > 1e-4f) { V dd = off * (1 / l); Hit hh; if (trace1(S->sc, S->map[0], p, dd, l, hh)) l = hh.t * 0.7f; pp = p + dd * l; } }
        s += visOne(S, L, pp, (q + o1) / spp, fract(o2 + q * 0.618034f), radK, true);
      }
      o = s / spp;
    }
  }
}

// Unshadowed and shadowed irradiance from every lamp at every point, facing the lamp (or along N). out[i*nl + l] * 2.
void tr_matrix(void* h, int n, const float* P, const float* N, int spp, float* out) {
  Scene* S = (Scene*)h; int nl = S->lights.size();
#pragma omp parallel for schedule(dynamic, 16)
  for (int i = 0; i < n; i++) {
    Rng R(i + 5); V p = ld(P + i * 3);
    for (int l = 0; l < nl; l++) {
      const Light& L = S->lights[l]; V d; float dist; float s = shape(S, L, p, d, dist, 0.08f) * lum({L.r, L.g, L.b});
      if (N && s > 0) s *= std::max(0.f, dot(ld(N + i * 3), d));
      float v = 0; if (s > 0) { for (int q = 0; q < spp; q++) v += visOne(S, L, p, (q + R.f()) / spp, R.f()); v /= spp; }
      out[((size_t)i * nl + l) * 2] = s; out[((size_t)i * nl + l) * 2 + 1] = s * v;
    }
  }
}

// Direct light of the first `nl` lamps gathered at each point. out 4: unshadowed, shadowed (facing each lamp),
// shadowed along N, strongest single lamp (facing it).
void tr_direct(void* h, int n, const float* P, const float* N, int nl, int spp, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 32)
  for (int i = 0; i < n; i++) {
    Rng R(i * 13 + 7); V p = ld(P + i * 3), nn = N ? ld(N + i * 3) : v3(0, 1, 0);
    const int* idx; int cnt; lightsAt(S, p, idx, cnt); float un = 0, sh = 0, sn = 0, top = 0;
    for (int q = 0; q < cnt; q++) {
      if (idx[q] >= nl) continue;
      const Light& L = S->lights[idx[q]]; V d; float dist; float s = shape(S, L, p, d, dist, 0.1f) * lum({L.r, L.g, L.b});
      if (s <= 1e-5f) continue;
      float v = 0; for (int j = 0; j < spp; j++) v += visOne(S, L, p, (j + R.f()) / spp, R.f(), 1, true); v /= spp;
      un += s; sh += s * v; sn += s * v * std::max(0.f, dot(nn, d)); top = std::max(top, s * v);
    }
    float* o = out + i * 4; o[0] = un; o[1] = sh; o[2] = sn; o[3] = top;
  }
}

// Ray casts against everything solid. out 8: t, tri, n xyz (geometric, as wound), back, 0
void tr_cast(void* h, int n, const float* O, const float* D, const float* tf, int solidOnly, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(static)
  for (int i = 0; i < n; i++) {
    Hit hh; float* o = out + i * 8; V d = ld(D + i * 3), org = ld(O + i * 3); Rng R(i + 1);
    bool hit;
    if (solidOnly) { hit = trace1(S->sc, S->map[0], org, d, tf[i], hh); Hit g; if (S->scV && trace1(S->scV, S->map[3], org, d, hit ? hh.t : tf[i], g)) { hh = g; hit = true; } }
    else hit = trace(S, org, d, tf[i], hh, R);
    if (hit) { V ng = norm(hh.ng); o[0] = hh.t; o[1] = hh.tri; st(o + 2, ng); o[5] = dot(ng, d) > 0 && !(S->T[hh.tri].flags & T_TWO); o[6] = o[7] = 0; }
    else { o[0] = tf[i]; o[1] = -1; for (int k = 2; k < 8; k++) o[k] = 0; }
  }
}

// How enclosed each point is. out 8: backface fraction, mean free, nearest, push xyz (away from near hits), 0
void tr_probe_fit(void* h, int n, const float* P, int spp, float reach, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) {
    V p = ld(P + i * 3), push = v3(0), esc = v3(0); float back = 0, fr = 0, nr = 1e9f, escT = 1e9f;
    for (int j = 0; j < spp; j++) {
      V d = sphere((j + 0.5f) / spp, fract(j * 0.618034f)); Hit hh;
      bool hit = trace1(S->sc, S->map[0], p, d, 50, hh); Hit g;
      if (S->scV && trace1(S->scV, S->map[3], p, d, hit ? hh.t : 50, g)) { hh = g; hit = true; }
      float t = hit ? hh.t : 50;
      if (hit && dot(hh.ng, d) > 0 && !(S->T[hh.tri].flags & T_TWO)) { back++; if (t < escT) { escT = t; esc = d; } }
      fr += t; nr = std::min(nr, t);
      if (t < reach) push += d * -(reach - t);
    }
    float* o = out + i * 8; o[0] = back / spp; o[1] = fr / spp; o[2] = nr; st(o + 3, push * (4.f / spp));
    if (back / spp > 0.25f && escT < 1e8f) { st(o + 3, esc * (escT + reach * 0.5f)); o[6] = 1; } else o[6] = 0;
    o[7] = 0;
  }
}

// Whether segments between pairs of points are clear.
void tr_link(void* h, int n, const float* A, const float* B, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(static)
  for (int i = 0; i < n; i++) { V a = ld(A + i * 3), d = ld(B + i * 3) - a; float l = len(d); out[i] = l < 1e-5f ? 1 : pass(S, a, d * (1 / l), l); }
}

// Reference render for checking. mode 0 full, 1 direct only, 2 indirect only, 3 albedo, 4 unshadowed direct.
void tr_view(void* h, const float* P, const float* T, float fov, int w, int hh, int spp, int mode, float* out) {
  Scene* S = (Scene*)h; V o = ld(P), f = norm(ld(T) - o), r = norm(cross(f, {0, 1, 0})), u = cross(r, f); float k = tanf(fov * PI / 360);
#pragma omp parallel for schedule(dynamic, 1)
  for (int y = 0; y < hh; y++) { Rng R(y + 5); for (int x = 0; x < w; x++) {
    V acc = v3(0);
    for (int s = 0; s < spp; s++) {
      float sx = ((x + R.f()) / w * 2 - 1) * k * w / hh, sy = (1 - (y + R.f()) / hh * 2) * k; V d = norm(f + r * sx + u * sy), org = o; Hit hit; bool got = false;
      for (int it = 0; it < 6; it++) { got = trace(S, org, d, 1e30f, hit, R); if (!got) break; if (dot(hit.ng, d) > 0 && !(S->T[hit.tri].flags & T_TWO)) { org = org + d * (hit.t + 1e-3f); got = false; continue; } break; }
      if (!got) { acc += skyAt(S, d); continue; }
      const Tri& t = S->T[hit.tri]; V ng = norm(hit.ng); if (dot(ng, d) > 0) ng = ng * -1;
      if (mode == 3) { acc += t.alb + t.em; continue; }
      V q = org + d * hit.t + ng * 3e-3f, E = v3(0), I = v3(0);
      if (mode != 2) {
        const int* idx; int cnt; lightsAt(S, q, idx, cnt);
        for (int i = 0; i < cnt; i++) { const Light& L = S->lights[idx[i]]; if ((int)L.type == L_AREA) continue; V l; float dist; float sh = shape(S, L, q, l, dist); if (sh <= 0) continue; float c = dot(ng, l); if (c <= 0) continue;
          float v = mode == 4 ? 1 : visOne(S, L, q, R.f(), R.f()); E += V{L.r, L.g, L.b} * (sh * c * v); }
        if (S->sun) { float c = dot(ng, S->sunD); if (c > 0) E += S->sunC * (c * (mode == 4 ? 1 : sunVis(S, q, R))); }
      }
      if (mode == 0 || mode == 2) { Frame F(ng); Path pa; radiance(S, q, F.cosd(R.f(), R.f()), R, S->bounces, pa); for (int g = 0; g < S->groups; g++) I += pa.a.g[g] * PI; I += pa.sky * PI; }
      acc += (mode == 2 ? v3(0) : t.em) + t.alb * (E + I) * (1 / PI);
    }
    st(out + (y * w + x) * 3, acc * (1.f / spp)); } }
}
}

// ------------------------------------------------------------------ surface patches
// The surface cache: space is cut into cubic cells, and in each cell the surfaces facing each of the
// six axis directions are projected onto a small square of texels.
struct Cand { float d; V n; float w; int tri; };
struct PatchOut { int cx, cy, cz, k; float d0, d1; };

static inline void axes(int k, int& a, int& u, int& v, float& s) { a = k >> 1; u = (a + 1) % 3; v = (a + 2) % 3; s = (k & 1) ? -1.f : 1.f; }
static inline float comp(V p, int i) { return i == 0 ? p.x : i == 1 ? p.y : p.z; }
static inline V mk(int a, int u, int v, float A, float U, float W) { float r[3]; r[a] = A; r[u] = U; r[v] = W; return {r[0], r[1], r[2]}; }

struct Patches { std::vector<PatchOut> list; std::vector<float> P, N; std::vector<unsigned char> ok; };

// mask[t]: 1 if triangle t receives. Returns a handle.
// Each texel keeps up to a few candidate layers; the patch takes the frontmost layer that is open to view.
extern "C" void* pt_build(void* h, const unsigned char* mask, const float* lo, float cell, const int* dims, int R, float minDot, float slab, float margin) {
  Scene* S = (Scene*)h; V o = ld(lo); float tx = cell / R;
  int nt = S->T.size();
  // key: column (k, iu, iv) in global texel coords -> candidates
  std::unordered_map<uint64_t, std::vector<Cand>> cols; cols.reserve(1 << 16);
  auto key = [](int k, int iu, int iv) { return ((uint64_t)k << 48) | ((uint64_t)(iu & 0xffffff) << 24) | (uint64_t)(iv & 0xffffff); };
  for (int t = 0; t < nt; t++) {
    if (!mask[t]) continue;
    V A = ld(&S->P[t * 9]), B = ld(&S->P[t * 9 + 3]), C = ld(&S->P[t * 9 + 6]);
    V n = cross(B - A, C - A); float ar = len(n); if (ar < 1e-10f) continue; n = n * (1 / ar);
    for (int side = 0; side < ((S->T[t].flags & T_TWO) ? 2 : 1); side++) {
      V nn = side ? n * -1 : n;
      for (int k = 0; k < 6; k++) {
        int a, u, v; float s; axes(k, a, u, v, s);
        float dt = comp(nn, a) * s; if (dt < minDot) continue;
        float au = (comp(A, u) - comp(o, u)) / tx, av = (comp(A, v) - comp(o, v)) / tx, bu = (comp(B, u) - comp(o, u)) / tx, bv = (comp(B, v) - comp(o, v)) / tx, cu = (comp(C, u) - comp(o, u)) / tx, cv = (comp(C, v) - comp(o, v)) / tx;
        float ad = comp(A, a) - comp(o, a), bd = comp(B, a) - comp(o, a), cd = comp(C, a) - comp(o, a);
        int U = dims[u] * R, W = dims[v] * R;
        int u0 = std::max(0, (int)floorf(std::min(au, std::min(bu, cu)))), u1 = std::min(U - 1, (int)floorf(std::max(au, std::max(bu, cu))));
        int v0 = std::max(0, (int)floorf(std::min(av, std::min(bv, cv)))), v1 = std::min(W - 1, (int)floorf(std::max(av, std::max(bv, cv))));
        if (u0 > u1 || v0 > v1) continue;
        float den = (bv - cv) * (au - cu) + (cu - bu) * (av - cv); if (fabsf(den) < 1e-12f) continue;
        float cover = std::min(1.f, fabsf(den) * 0.5f);
        bool any = false;
        for (int j = v0; j <= v1; j++) for (int i = u0; i <= u1; i++) {
          float px = i + 0.5f, py = j + 0.5f;
          float w0 = ((bv - cv) * (px - cu) + (cu - bu) * (py - cv)) / den, w1 = ((cv - av) * (px - cu) + (au - cu) * (py - cv)) / den, w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          any = true; cols[key(k, i, j)].push_back({ad * w0 + bd * w1 + cd * w2, nn, 1.f, t});
        }
        if (!any) { // small triangle: note it at its centre
          int i = (int)floorf((au + bu + cu) / 3), j = (int)floorf((av + bv + cv) / 3);
          if (i >= 0 && j >= 0 && i < U && j < W) cols[key(k, i, j)].push_back({(ad + bd + cd) / 3, nn, std::max(cover, 0.02f), t});
        }
      }
    }
  }
  // gather per patch
  std::map<uint64_t, std::vector<std::pair<int, Cand>>> per;
  for (auto& kv : cols) {
    int k = kv.first >> 48, iu = (kv.first >> 24) & 0xffffff, iv = kv.first & 0xffffff; int a, u, v; float s; axes(k, a, u, v, s);
    for (const Cand& c : kv.second) {
      int ca = (int)floorf(c.d / cell);
      for (int q = ca - 1; q <= ca + 1; q++) {
        if (q < 0 || q >= dims[a]) continue;
        float rel = c.d - q * cell; if (rel < -margin || rel > cell + margin) continue;
        int cc[3]; cc[a] = q; cc[u] = iu / R; cc[v] = iv / R;
        uint64_t id = ((((uint64_t)cc[2] * dims[1] + cc[1]) * dims[0] + cc[0]) * 6) + k;
        Cand e = c; if (q != ca) e.w *= 0.001f; // borrowed from the neighbouring cell
        per[id].push_back({(iv % R) * R + iu % R, e});
      }
    }
  }
  std::vector<std::pair<uint64_t, std::vector<std::pair<int, Cand>>*>> all; for (auto& kv : per) all.push_back({kv.first, &kv.second});
  Patches* out = new Patches; int np = all.size();
  std::vector<PatchOut> L(np); std::vector<float> PP((size_t)np * R * R * 3), NN(PP.size()); std::vector<unsigned char> OK((size_t)np * R * R, 0); std::vector<char> keep(np, 0);
#pragma omp parallel for schedule(dynamic, 16)
  for (int i = 0; i < np; i++) {
    uint64_t id = all[i].first; auto& cs = *all[i].second; int k = id % 6; uint64_t c = id / 6;
    int cc[3] = {(int)(c % dims[0]), (int)((c / dims[0]) % dims[1]), (int)(c / ((uint64_t)dims[0] * dims[1]))};
    int a, u, v; float s; axes(k, a, u, v, s);
    float own = 0; for (auto& e : cs) if (e.second.w > 0.01f) own += e.second.w;
    if (own < 0.3f) continue;
    std::sort(cs.begin(), cs.end(), [&](auto& x, auto& y) { return x.second.d * s > y.second.d * s; });
    V dir = mk(a, u, v, s, 0, 0);
    auto pos = [&](int t, float d) { return o + mk(a, u, v, d, (cc[u] * R + t % R + 0.5f) * tx, (cc[v] * R + t / R + 0.5f) * tx); };
    // drop candidates that are covered closely from the front (buried under another surface)
    std::vector<char> vis(cs.size(), 1);
    for (size_t e = 0; e < cs.size(); e++) {
      V p = pos(cs[e].first, cs[e].second.d) + cs[e].second.n * 0.004f; Hit hh;
      if (trace1(S->sc, S->map[0], p, dir, std::max(0.02f, tx * 0.5f), hh)) vis[e] = 0;
      else if (trace1(S->sc, S->map[0], p, dir, cell * 2, hh) && dot(hh.ng, dir) > 0 && !(S->T[hh.tri].flags & T_TWO)) vis[e] = 0; // inside something
    }
    // choose the layer holding the most visible area, preferring the front
    float best = -1, bd = 0; size_t bi = 0;
    for (size_t e = 0; e < cs.size();) {
      float d0 = cs[e].second.d, w = 0; size_t f = e; std::vector<char> seen(R * R, 0);
      while (f < cs.size() && (d0 - cs[f].second.d) * s <= slab) { if (vis[f] && !seen[cs[f].first]) { w += cs[f].second.w; if (cs[f].second.w >= 1) seen[cs[f].first] = 1; } f++; }
      if (w > best * 1.6f) { best = w; bd = d0; bi = e; }
      e = f;
    }
    if (best < 0.25f) continue;
    float dmin = 1e9f, dmax = -1e9f; int cnt = 0;
    std::vector<float> wt(R * R, 0);
    for (size_t e = bi; e < cs.size() && (bd - cs[e].second.d) * s <= slab; e++) {
      if (!vis[e]) continue; int t = cs[e].first; const Cand& c = cs[e].second;
      if (wt[t] > 0 && (wt[t] >= 1 || c.w <= wt[t])) continue;
      if (!wt[t]) cnt++;
      wt[t] = std::max(c.w, 0.002f);
      size_t q = (size_t)i * R * R + t; st(&PP[q * 3], pos(t, c.d)); st(&NN[q * 3], c.n); OK[q] = 1;
      dmin = std::min(dmin, c.d); dmax = std::max(dmax, c.d);
    }
    if (!cnt) continue;
    L[i] = {cc[0], cc[1], cc[2], k, dmin - cc[a] * cell, dmax - cc[a] * cell}; keep[i] = 1;
  }
  for (int i = 0; i < np; i++) if (keep[i]) {
    out->list.push_back(L[i]); size_t q = (size_t)i * R * R;
    out->P.insert(out->P.end(), PP.begin() + q * 3, PP.begin() + (q + R * R) * 3); out->N.insert(out->N.end(), NN.begin() + q * 3, NN.begin() + (q + R * R) * 3);
    out->ok.insert(out->ok.end(), OK.begin() + q, OK.begin() + q + R * R);
  }
  return out;
}
extern "C" int pt_count(void* p) { return ((Patches*)p)->list.size(); }
extern "C" void pt_get(void* p, float* info, float* P, float* N, unsigned char* ok) {
  Patches* o = (Patches*)p;
  for (size_t i = 0; i < o->list.size(); i++) { auto& l = o->list[i]; float* f = info + i * 6; f[0] = l.cx; f[1] = l.cy; f[2] = l.cz; f[3] = l.k; f[4] = l.d0; f[5] = l.d1; }
  memcpy(P, o->P.data(), o->P.size() * 4); memcpy(N, o->N.data(), o->N.size() * 4); memcpy(ok, o->ok.data(), o->ok.size());
  delete o;
}
