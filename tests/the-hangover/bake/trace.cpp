// Path traces light transfer into a grid of probes. Driven by bake.py through ctypes.
#include <embree4/rtcore.h>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <vector>
#include <algorithm>
#include <omp.h>

struct V { float x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline V operator*(V a, float b) { return {a.x * b, a.y * b, a.z * b}; }
static inline V& operator+=(V& a, V b) { a.x += b.x; a.y += b.y; a.z += b.z; return a; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V norm(V a) { float l = len(a); return l > 1e-12f ? a * (1 / l) : V{0, 1, 0}; }
static inline float lum(V a) { return 0.2126f * a.x + 0.7152f * a.y + 0.0722f * a.z; }
static inline float sat(float v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
static const V Z{0, 0, 0};
static const float PI = 3.14159265f;

struct Rng {
  uint32_t s;
  float operator()() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return (s >> 8) * (1.0f / 16777216.0f); }
};
static uint32_t hash(uint32_t x) { x ^= x >> 16; x *= 0x7feb352d; x ^= x >> 15; x *= 0x846ca68b; x ^= x >> 16; return x | 1; }

static void basis(V n, V& t, V& b) {
  float s = n.z >= 0 ? 1.f : -1.f, a = -1.f / (s + n.z), c = n.x * n.y * a;
  t = {1 + s * n.x * n.x * a, s * c, -s * n.x}; b = {c, s + n.y * n.y * a, -n.y};
}
static V cosine(V n, float u, float v) {
  float r = sqrtf(u), p = 2 * PI * v; V t, b; basis(n, t, b);
  return norm(t * (r * cosf(p)) + b * (r * sinf(p)) + n * sqrtf(std::max(0.f, 1 - u)));
}

struct Lamp { V p; float r; V c; float cosO; V d; float cosI; float chan, clear, pad0, pad1; };
struct Tri { V alb; float a; V em; float flags; };
struct Params {
  float lo[3], size[3]; int n[3];
  float sunD[3]; int rays, bounces, indoor;
  float floorY, aoR, ground, reach;
  float shellLo[3], shellHi[3];   // indoors, whatever lies beyond this box counts as the outside world
  float gAlb[3], gY;              // stand-in ground
  float leak;                     // daylight through openings that are neither glazed nor marked
  int nwin; const float* win;     // marked windows: x y z r
};

struct Scene {
  RTCDevice dev; RTCScene sc[3]; std::vector<int> map[3]; // 0 opaque, 1 partial, 2 glazing
  const Tri* T; const Lamp* L; int nl; Params P; V sunD;
};

static void build(Scene& S, int k, const float* pos, int nt) {
  for (int i = 0; i < nt; i++) if ((((int)S.T[i].flags & 4) ? 2 : S.T[i].a < 0.97f ? 1 : 0) == k) S.map[k].push_back(i);
  S.sc[k] = nullptr; if (S.map[k].empty()) return;
  S.sc[k] = rtcNewScene(S.dev);
  RTCGeometry g = rtcNewGeometry(S.dev, RTC_GEOMETRY_TYPE_TRIANGLE);
  size_t m = S.map[k].size();
  float* vb = (float*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_VERTEX, 0, RTC_FORMAT_FLOAT3, 12, m * 3);
  unsigned* ib = (unsigned*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_INDEX, 0, RTC_FORMAT_UINT3, 12, m);
  for (size_t i = 0; i < m; i++) { memcpy(vb + i * 9, pos + S.map[k][i] * 9, 36); ib[i * 3] = i * 3; ib[i * 3 + 1] = i * 3 + 1; ib[i * 3 + 2] = i * 3 + 2; }
  rtcCommitGeometry(g); rtcAttachGeometry(S.sc[k], g); rtcReleaseGeometry(g); rtcCommitScene(S.sc[k]);
}

struct Hit { float t; int tri; V n; bool back; };
static inline bool trace1(Scene& S, int k, V o, V d, float t0, float t1, Hit& h) {
  if (!S.sc[k]) return false;
  RTCRayHit r; r.ray.org_x = o.x; r.ray.org_y = o.y; r.ray.org_z = o.z; r.ray.tnear = t0; r.ray.dir_x = d.x; r.ray.dir_y = d.y; r.ray.dir_z = d.z;
  r.ray.time = 0; r.ray.tfar = t1; r.ray.mask = -1; r.ray.id = 0; r.ray.flags = 0;
  r.hit.geomID = RTC_INVALID_GEOMETRY_ID; r.hit.instID[0] = RTC_INVALID_GEOMETRY_ID;
  rtcIntersect1(S.sc[k], &r);
  if (r.hit.geomID == RTC_INVALID_GEOMETRY_ID) return false;
  h.t = r.ray.tfar; h.tri = S.map[k][r.hit.primID]; h.n = norm({r.hit.Ng_x, r.hit.Ng_y, r.hit.Ng_z});
  h.back = dot(h.n, d) > 0; if (h.back) h.n = h.n * -1;
  return true;
}
// Stochastic transparency for gather rays.
static Tri GROUND;
static inline bool outside(Scene& S, V p) {
  const Params& P = S.P;
  return P.indoor && (p.x < P.shellLo[0] || p.y < P.shellLo[1] || p.z < P.shellLo[2] || p.x > P.shellHi[0] || p.y > P.shellHi[1] || p.z > P.shellHi[2]);
}
static bool trace0(Scene& S, V o, V d, float tf, Rng& R, Hit& h);
static bool trace(Scene& S, V o, V d, float tf, Rng& R, Hit& h) {
  bool any = trace0(S, o, d, tf, R, h);
  if (any && outside(S, o + d * h.t)) return false;
  if (!any && d.y < -1e-4f && o.y > S.P.gY) {
    float t = (S.P.gY - o.y) / d.y;
    if (t < tf && !S.P.indoor) { h.t = t; h.tri = -1; h.n = {0, 1, 0}; h.back = false; return true; }
  }
  return any;
}
static bool trace0(Scene& S, V o, V d, float tf, Rng& R, Hit& h) {
  bool any = trace1(S, 0, o, d, 0, tf, h);
  if (S.sc[1]) {
    float t0 = 0, t1 = any ? h.t : tf; Hit q;
    for (int i = 0; i < 6 && trace1(S, 1, o, d, t0, t1, q); i++) {
      if (R() < S.T[q.tri].a) { h = q; return true; }
      t0 = q.t + 1e-3f;
    }
  }
  return any;
}
static float visible(Scene& S, V o, V d, float tf, bool sun) {
  if (S.sc[0]) {
    if (sun) {
      float t0 = 0; Hit q;
      for (int i = 0; i < 4; i++) {
        if (!trace1(S, 0, o, d, t0, tf, q)) break;
        if (!((int)S.T[q.tri].flags & 2)) return 0;
        t0 = q.t + 1e-3f;
      }
    } else {
      RTCRay r; r.org_x = o.x; r.org_y = o.y; r.org_z = o.z; r.tnear = 0; r.dir_x = d.x; r.dir_y = d.y; r.dir_z = d.z; r.time = 0; r.tfar = tf; r.mask = -1; r.id = 0; r.flags = 0;
      rtcOccluded1(S.sc[0], &r); if (r.tfar < 0) return 0;
    }
  }
  float v = 1;
  if (S.sc[1]) {
    float t0 = 0; Hit q;
    for (int i = 0; i < 4 && trace1(S, 1, o, d, t0, tf, q); i++) { v *= 1 - S.T[q.tri].a; if (v < 0.03f) return 0; t0 = q.t + 2e-3f; }
  }
  return v;
}

// The renderer's falloff.
static inline float atten(const Lamp& l, V toL, float d2) {
  if (d2 > l.r * l.r) return 0;
  float d = sqrtf(d2), q = d / l.r; q *= q; q *= q; float w = sat(1 - q); float a = w * w / (d2 + 0.35f);
  if (l.cosO > -1.5f) { float c = -dot(toL, l.d) / std::max(d, 1e-4f); float u = sat((c - l.cosO) / std::max(l.cosI - l.cosO, 1e-4f)); a *= u * u * (3 - 2 * u); }
  return a;
}
static inline float lampVis(Scene& S, const Lamp& l, V o, V toL, float d) {
  float tf = d - l.clear; if (tf <= 0.01f) return 1;
  return visible(S, o, toL * (1 / d), tf, false);
}
static inline float sky(Scene& S, V d) { return d.y >= 0 ? 1.f : S.P.ground; }
// Daylight arriving along a ray that left the building.
static float skyFrom(Scene& S, V o, V d) {
  float v = sky(S, d);
  if (!S.P.indoor || S.P.leak >= 1) return v;
  Hit h; if (trace1(S, 2, o, d, 0, 300, h)) return v;
  for (int i = 0; i < S.P.nwin; i++) {
    const float* w = S.P.win + i * 4; V c = V{w[0], w[1], w[2]} - o; float t = std::max(0.f, dot(c, d)); V q = c - d * t;
    if (dot(q, q) < w[3] * w[3]) return v;
  }
  return v * S.P.leak;
}
static void open3(Scene& S, const float* pos, int nt) { for (int k = 0; k < 3; k++) build(S, k, pos, nt); }
static void close3(Scene& S) { for (int k = 0; k < 3; k++) if (S.sc[k]) rtcReleaseScene(S.sc[k]); rtcReleaseDevice(S.dev); }

struct Gather { V sky, sun, lamp; };

// Radiance leaving a hit point, split by source. Units: outgoing radiance for unit-normalised inputs.
static Gather shade(Scene& S, V p, V n, const Tri& t, Rng& R, int depth) {
  Gather g{Z, Z, Z};
  V o = p + n * 0.004f;
  float nl = dot(n, S.sunD);
  if (nl > 0 && S.P.reach > 0) { float v = visible(S, o, S.sunD, 200, true); if (v > 0) g.sun = t.alb * (nl * v / PI); }
  for (int i = 0; i < S.nl; i++) {
    const Lamp& l = S.L[i]; V tl = l.p - o; float d2 = dot(tl, tl);
    float a = atten(l, tl, d2); if (a <= 0) continue;
    float d = sqrtf(d2), c = dot(n, tl) / std::max(d, 1e-4f); if (c <= 0) continue;
    a *= c; if (a * lum(l.c) < 2e-3f) continue;
    float v = lampVis(S, l, o, tl, d); if (v > 0) g.lamp += l.c * t.alb * (a * v / PI);
  }
  g.lamp += t.em;
  if (depth < S.P.bounces) {
    V d = cosine(n, R(), R()); Hit h;
    if (trace(S, o, d, 300, R, h)) {
      Gather q = shade(S, o + d * h.t, h.n, (h.tri < 0 ? GROUND : S.T[h.tri]), R, depth + 1);
      g.sky += q.sky * t.alb; g.sun += q.sun * t.alb; g.lamp += q.lamp * t.alb;
    } else g.sky += t.alb * skyFrom(S, o, d);
  }
  return g;
}

// Per probe output, 32 floats:
//  0-2 sky mean, 3-5 sky L1 | 6-8 sun mean, 9-11 sun L1 | 12-14 lamp mean, 15-17 lamp L1
//  18 open mean, 19-21 open L1 | 22-25 visibility per channel | 26 aggregate visibility, 27 weight, 28 sun visibility, 29 valid, 30 enclosure, 31 direct lamp
//  32-34 position | 35 links to +x, +y, +z neighbours (bits) | 36 roofed | 37 floored
enum { OUT = 40 };

extern "C" void bake(const float* pos, const float* att, int nt, const float* lamps, int nl, const Params* P, float* out) {
  Scene S; S.dev = rtcNewDevice(nullptr); S.T = (const Tri*)att; S.L = (const Lamp*)lamps; S.nl = nl; S.P = *P;
  S.sunD = norm({P->sunD[0], P->sunD[1], P->sunD[2]});
  GROUND = Tri{{P->gAlb[0], P->gAlb[1], P->gAlb[2]}, 1, Z, 0};
  open3(S, pos, nt);
  int nx = P->n[0], ny = P->n[1], nz = P->n[2], N = nx * ny * nz, rays = P->rays;
  V cell{P->size[0] / nx, P->size[1] / ny, P->size[2] / nz};
  std::vector<V> dirs(rays);
  for (int i = 0; i < rays; i++) { float y = 1 - 2 * (i + 0.5f) / rays, r = sqrtf(1 - y * y), a = i * 2.39996323f; dirs[i] = {cosf(a) * r, y, sinf(a) * r}; }

  #pragma omp parallel for schedule(dynamic, 16)
  for (int id = 0; id < N; id++) {
    int i = id % nx, j = (id / nx) % ny, k = id / (nx * ny);
    V c{P->lo[0] + (i + 0.5f) * cell.x, P->lo[1] + (j + 0.5f) * cell.y, P->lo[2] + (k + 0.5f) * cell.z};
    float* o = out + (size_t)id * OUT; memset(o, 0, OUT * 4);
    Rng R{hash(id * 7919 + 13)};

    // Step out of walls and furniture.
    auto buried = [&](V p) {
      int back = 0, close = 0, m = 32;
      for (int s = 0; s < m; s++) { Hit h; V d = dirs[(s * rays) / m]; if (trace1(S, 0, p, d, 0, 20, h)) { if (h.back && !((int)S.T[h.tri].flags & 1)) back++; if (h.t < 0.03f) close++; } }
      return back > m * 0.3f || close > m / 2;
    };
    bool ok = c.y > P->gY;
    if (ok && buried(c)) {
      ok = false;
      static const float off[6][3] = {{0, 1, 0}, {1, 0, 0}, {-1, 0, 0}, {0, 0, 1}, {0, 0, -1}, {0, -1, 0}};
      for (auto& f : off) { V q = c + V{f[0] * cell.x, f[1] * cell.y, f[2] * cell.z} * 0.4f; if (!buried(q)) { c = q; ok = true; break; } }
    }
    if (!ok) continue;

    float rot = R() * 2 * PI, cr = cosf(rot), sr = sinf(rot);
    V m[3] = {Z, Z, Z}, l1[3] = {Z, Z, Z}; float om = 0, esc = 0, up = 0; V o1 = Z;
    for (int s = 0; s < rays; s++) {
      V d0 = dirs[s], d{d0.x * cr - d0.z * sr, d0.y, d0.x * sr + d0.z * cr};
      Gather g{Z, Z, Z}; Hit h; float open = 1;
      if (trace(S, c, d, 300, R, h)) {
        g = shade(S, c + d * h.t, h.n, (h.tri < 0 ? GROUND : S.T[h.tri]), R, 1);
        float u = sat(h.t / P->aoR); open = u * u * (3 - 2 * u);
        float e = lum(g.lamp); if (e > 8) g.lamp = g.lamp * (8 / e);
        if (d.y > 0.25f && h.t < 14) esc += 1;
      } else { float v = skyFrom(S, c, d); g.sky = {v, v, v}; }
      if (d.y > 0.25f) up += 1;
      V gs[3] = {g.sky, g.sun, g.lamp};
      for (int q = 0; q < 3; q++) { m[q] += gs[q]; l1[q] += d * lum(gs[q]); }
      om += open; o1 += d * open;
    }
    float inv = 1.f / rays;
    for (int q = 0; q < 3; q++) {
      V a = m[q] * inv, b = l1[q] * inv; float L0 = lum(a);
      V dd = L0 > 1e-7f ? b * (2 / L0) : Z;
      o[q * 6] = a.x; o[q * 6 + 1] = a.y; o[q * 6 + 2] = a.z; o[q * 6 + 3] = dd.x; o[q * 6 + 4] = dd.y; o[q * 6 + 5] = dd.z;
    }
    o[18] = om * inv; if (om > 1e-6f) { V dd = o1 * (2 / om); o[19] = dd.x; o[20] = dd.y; o[21] = dd.z; }

    // Soft visibility of each lamp over the cell.
    float cv[4] = {0, 0, 0, 0}, cw[4] = {0, 0, 0, 0}, tv = 0, tw = 0;
    for (int q = 0; q < nl; q++) {
      const Lamp& l = S.L[q]; V tl = l.p - c; float d2 = dot(tl, tl);
      float a = atten(l, tl, d2) * lum(l.c); if (a <= 1e-5f) continue;
      float v = 0; const int K = 8;
      for (int s = 0; s < K; s++) {
        V p = s ? c + V{(R() - .5f) * cell.x, (R() - .5f) * cell.y, (R() - .5f) * cell.z} * 0.8f : c;
        if (s) { V dd = p - c; float dl = len(dd); if (dl > 1e-4f && visible(S, c, dd * (1 / dl), dl, false) < 0.5f) p = c; }
        V t2 = l.p + V{R() - .5f, R() - .5f, R() - .5f} * 0.15f - p; v += lampVis(S, l, p, t2, len(t2));
      }
      v /= K; tv += v * a; tw += a;
      int ch = (int)l.chan; if (ch >= 0 && ch < 4) { cv[ch] += v * a; cw[ch] += a; }
    }
    for (int q = 0; q < 4; q++) o[22 + q] = cw[q] > 0 ? cv[q] / cw[q] : -1;
    o[26] = tw > 0 ? tv / tw : 1; o[27] = tw; o[31] = tv;
    o[28] = P->reach > 0 ? visible(S, c, S.sunD, 200, true) : 0;
    o[29] = 1; o[30] = esc / std::max(up, 1.f);
    o[32] = c.x; o[33] = c.y; o[34] = c.z;
    Hit h; o[36] = trace1(S, 0, c, V{0, 1, 0}, 0, 16, h) || trace1(S, 2, c, V{0, 1, 0}, 0, 16, h) || trace1(S, 1, c, V{0, 1, 0}, 0, 16, h);
    o[37] = trace1(S, 0, c, V{0, -1, 0}, 0, c.y - P->lo[1] + 1.5f, h);
  }
  #pragma omp parallel for schedule(dynamic, 64)
  for (int id = 0; id < N; id++) {
    float* o = out + (size_t)id * OUT; if (o[29] < 0.5f) continue;
    int i = id % nx, j = (id / nx) % ny, k = id / (nx * ny), bits = 0;
    int nb[3] = {i + 1 < nx ? id + 1 : -1, j + 1 < ny ? id + nx : -1, k + 1 < nz ? id + nx * ny : -1};
    for (int a = 0; a < 3; a++) {
      if (nb[a] < 0) continue; float* q = out + (size_t)nb[a] * OUT; if (q[29] < 0.5f) continue;
      V c{o[32], o[33], o[34]}, d = V{q[32], q[33], q[34]} - c; float l = len(d); if (l < 1e-4f) { bits |= 1 << a; continue; }
      d = d * (1 / l); Hit h;
      if (trace1(S, 0, c, d, 0, l, h)) continue;
      bits |= (1 << a) | (trace1(S, 2, c, d, 0, l, h) ? 0 : 8 << a);
    }
    o[35] = bits;
  }
  close3(S);
}

// For each lamp: how far the nearest geometry is around it, and the share of nearby directions blocked.
extern "C" void probeLamps(const float* pos, const float* att, int nt, const float* pts, int n, float* out) {
  Scene S; S.dev = rtcNewDevice(nullptr); S.T = (const Tri*)att; S.L = nullptr; S.nl = 0; memset(&S.P, 0, sizeof S.P);
  open3(S, pos, nt);
  for (int i = 0; i < n; i++) {
    V c{pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]}; std::vector<float> ds; int back = 0;
    for (int s = 0; s < 64; s++) {
      float y = 1 - 2 * (s + 0.5f) / 64, r = sqrtf(1 - y * y), a = s * 2.39996323f; V d{cosf(a) * r, y, sinf(a) * r}; Hit h;
      if (trace1(S, 0, c, d, 0, 50, h)) { ds.push_back(h.t); if (h.back && h.t < 1) back++; } else ds.push_back(50);
    }
    std::sort(ds.begin(), ds.end());
    out[i * 4] = ds[0]; out[i * 4 + 1] = ds[16]; out[i * 4 + 2] = ds[32]; out[i * 4 + 3] = back / 64.f;
  }
  close3(S);
}

// For each lamp, the share of directions in which its light gets at least `reach` metres past its fitting.
extern "C" void lampReach(const float* pos, const float* att, int nt, const float* lamps, int nl, float reach, float* out) {
  Scene S; S.dev = rtcNewDevice(nullptr); S.T = (const Tri*)att; S.L = (const Lamp*)lamps; S.nl = nl; memset(&S.P, 0, sizeof S.P);
  open3(S, pos, nt);
  for (int q = 0; q < nl; q++) {
    const Lamp& l = S.L[q]; float v = 0, w = 0; const int m = 256;
    for (int s = 0; s < m; s++) {
      float y = 1 - 2 * (s + 0.5f) / m, r = sqrtf(1 - y * y), a = s * 2.39996323f; V d{cosf(a) * r, y, sinf(a) * r};
      float k = 1;
      if (l.cosO > -1.5f) { if (dot(d, l.d) < l.cosO) continue; }
      else if (d.y > 0.5f) k = 0.3f;
      v += k * visible(S, l.p + d * l.clear, d, std::min(reach, l.r * 0.5f), false); w += k;
    }
    out[q] = w > 0 ? v / w : 1;
  }
  close3(S);
}
