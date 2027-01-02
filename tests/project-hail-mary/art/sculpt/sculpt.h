// Sculpts hero models as signed distance fields and bakes them onto light meshes.
// A model file includes this header, then defines:
//   struct Part { const char* name; V lo, hi; float cell, reach, ao; int tris; };
//   extern Part PARTS[]; extern int NPARTS;
//   float field(int part, V p, bool fine);          distance; `fine` adds the detail only the bake carries
//   Surf shade(int part, V p, V n, float ao, float cav);
// and is driven by sculpt.py.
#pragma once
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>
#include <string>
#include <algorithm>
#include <cstdint>
#include <omp.h>
using std::min; using std::max;

struct V {
  float x = 0, y = 0, z = 0;
  V() {} V(float a) : x(a), y(a), z(a) {} V(float a, float b, float c) : x(a), y(b), z(c) {}
  V operator+(V o) const { return {x + o.x, y + o.y, z + o.z}; } V operator-(V o) const { return {x - o.x, y - o.y, z - o.z}; }
  V operator*(V o) const { return {x * o.x, y * o.y, z * o.z}; } V operator*(float s) const { return {x * s, y * s, z * s}; }
  V operator/(float s) const { return {x / s, y / s, z / s}; } V operator-() const { return {-x, -y, -z}; }
  V& operator+=(V o) { x += o.x; y += o.y; z += o.z; return *this; } V& operator*=(float s) { x *= s; y *= s; z *= s; return *this; }
};
inline V operator*(float s, V v) { return v * s; }
inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline float len(V a) { return sqrtf(dot(a, a)); }
inline float len2(float a, float b) { return sqrtf(a * a + b * b); }
inline V norm(V a) { float l = len(a); return l > 1e-12f ? a / l : V(0, 1, 0); }
inline float sat(float a) { return a < 0 ? 0 : a > 1 ? 1 : a; }
inline float clampf(float a, float l, float h) { return a < l ? l : a > h ? h : a; }
inline float mix(float a, float b, float t) { return a + (b - a) * t; }
inline V mix(V a, V b, float t) { return a + (b - a) * t; }
inline float ss(float a, float b, float x) { float t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }
inline float fract(float a) { return a - floorf(a); }
inline V vabs(V a) { return {fabsf(a.x), fabsf(a.y), fabsf(a.z)}; }
inline V vmax(V a, float s) { return {max(a.x, s), max(a.y, s), max(a.z, s)}; }
inline float maxc(V a) { return max(a.x, max(a.y, a.z)); }
const float PI = 3.14159265f, TAU = 6.2831853f;
inline V hex(uint32_t c) { auto f = [](int v) { float s = v / 255.f; return s <= 0.04045f ? s / 12.92f : powf((s + 0.055f) / 1.055f, 2.4f); }; return {f(c >> 16 & 255), f(c >> 8 & 255), f(c & 255)}; }
inline V rotY(V p, float a) { float c = cosf(a), s = sinf(a); return {c * p.x - s * p.z, p.y, s * p.x + c * p.z}; }
inline V rotX(V p, float a) { float c = cosf(a), s = sinf(a); return {p.x, c * p.y - s * p.z, s * p.y + c * p.z}; }
inline V rotZ(V p, float a) { float c = cosf(a), s = sinf(a); return {c * p.x - s * p.y, s * p.x + c * p.y, p.z}; }

// ---- shapes
inline float smin(float a, float b, float k) { float h = max(k - fabsf(a - b), 0.f) / k; return min(a, b) - h * h * k * 0.25f; }
inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }
inline float sdSphere(V p, float r) { return len(p) - r; }
inline float sdEll(V p, V r) { V q(p.x / r.x, p.y / r.y, p.z / r.z); float k0 = len(q); V q2(q.x / r.x, q.y / r.y, q.z / r.z); float k1 = len(q2); return k1 < 1e-9f ? -min(r.x, min(r.y, r.z)) : k0 * (k0 - 1) / k1; }
inline float sdBox(V p, V b, float r = 0) { V q = vabs(p) - b + V(r); return len(vmax(q, 0)) + min(maxc(q), 0.f) - r; }
inline float sdCyl(V p, float r, float h, float e = 0) { float dx = len2(p.x, p.z) - r + e, dy = fabsf(p.y) - h + e; return min(max(dx, dy), 0.f) + len2(max(dx, 0.f), max(dy, 0.f)) - e; }
inline float sdCap(V p, V a, V b, float r0, float r1 = -1) { if (r1 < 0) r1 = r0; V pa = p - a, ba = b - a; float h = sat(dot(pa, ba) / dot(ba, ba)); return len(pa - ba * h) - mix(r0, r1, h); }
inline float along(V p, V a, V b) { V ba = b - a; return sat(dot(p - a, ba) / dot(ba, ba)); }
inline float sdTorus(V p, float R, float r) { return len2(len2(p.x, p.z) - R, p.y) - r; }
inline float extrude(float d2, float y, float h, float e = 0) { float dx = d2 + e, dy = fabsf(y) - h + e; return min(max(dx, dy), 0.f) + len2(max(dx, 0.f), max(dy, 0.f)) - e; }
/** Regular polygon with n sides; r is the distance to a flat side, the first corner lies along +x. */
inline float sdNgon(float x, float y, int n, float r) { float s = TAU / n, a = atan2f(y, x); a = a - s * floorf(a / s) - s / 2; float l = len2(x, y); return l * cosf(a) - r; }
/** Fold space into n wedges; the result has the wedge's axis along +x. */
inline V fold(V p, int n, float a0 = 0, int* id = nullptr) { float s = TAU / n, a = atan2f(p.z, p.x) - a0; float k = floorf(a / s + 0.5f); if (id) *id = ((int)k % n + n) % n; return rotY(p, -(k * s + a0)); }

// ---- noise
inline uint32_t hsh(uint32_t x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
inline uint32_t h3(int x, int y, int z) { return hsh((uint32_t)x * 73856093u ^ (uint32_t)y * 19349663u ^ (uint32_t)z * 83492791u); }
inline float rnd(uint32_t h) { return (h & 0xffffff) / 16777216.f; }
inline float rnd3(int x, int y, int z) { return rnd(h3(x, y, z)); }
inline float grad(uint32_t h, float x, float y, float z) { switch (h & 15) { case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y; case 4: return x + z; case 5: return -x + z; case 6: return x - z; case 7: return -x - z; case 8: return y + z; case 9: return -y + z; case 10: return y - z; case 11: return -y - z; case 12: return x + y; case 13: return -x + y; case 14: return -y + z; default: return -y - z; } }
inline float noise(V p) {
  int X = (int)floorf(p.x), Y = (int)floorf(p.y), Z = (int)floorf(p.z); float x = p.x - X, y = p.y - Y, z = p.z - Z;
  auto f = [](float t) { return t * t * t * (t * (t * 6 - 15) + 10); }; float u = f(x), v = f(y), w = f(z);
  auto g = [&](int i, int j, int k) { return grad(h3(X + i, Y + j, Z + k), x - i, y - j, z - k); };
  return mix(mix(mix(g(0, 0, 0), g(1, 0, 0), u), mix(g(0, 1, 0), g(1, 1, 0), u), v), mix(mix(g(0, 0, 1), g(1, 0, 1), u), mix(g(0, 1, 1), g(1, 1, 1), u), v), w);
}
inline V turn(V p) { return V(0.00f * p.x + 0.80f * p.y + 0.60f * p.z, -0.80f * p.x + 0.36f * p.y - 0.48f * p.z, -0.60f * p.x - 0.48f * p.y + 0.64f * p.z) * 2.03f + V(1.7f, 9.2f, 3.1f); }
inline float fbm(V p, int o = 4) { float s = 0, a = 0.5f; for (int i = 0; i < o; i++) { s += a * noise(p); p = turn(p); a *= 0.5f; } return s * 1.6f; }
inline float ridge(V p, int o = 4) { float s = 0, a = 0.5f; for (int i = 0; i < o; i++) { float n = 1 - fabsf(noise(p)) * 1.6f; s += a * n * n; p = turn(p); a *= 0.5f; } return s; }
struct Cell { float f1, f2; uint32_t id; V c; };
inline Cell cells(V p, float j = 1) {
  int X = (int)floorf(p.x), Y = (int)floorf(p.y), Z = (int)floorf(p.z); Cell r{9, 9, 0, V()};
  for (int k = -1; k <= 1; k++) for (int i = -1; i <= 1; i++) for (int l = -1; l <= 1; l++) {
    uint32_t h = h3(X + l, Y + i, Z + k);
    V c(X + l + 0.5f + ((h & 1023) / 1023.f - 0.5f) * j, Y + i + 0.5f + ((h >> 10 & 1023) / 1023.f - 0.5f) * j, Z + k + 0.5f + ((h >> 20 & 1023) / 1023.f - 0.5f) * j);
    V d = c - p; float q = dot(d, d);
    if (q < r.f1) { r.f2 = r.f1; r.f1 = q; r.id = h; r.c = c; } else if (q < r.f2) r.f2 = q;
  }
  r.f1 = sqrtf(r.f1); r.f2 = sqrtf(r.f2); return r;
}

// ---- scanned detail, fed in by sculpt.py as raw rgb+height
struct Scan { int n = 0; std::vector<float> d; V mean; };
static std::vector<Scan> SCANS;
struct Texel { V c; float h; };
inline Texel tap(int s, float u, float v) {
  const Scan& S = SCANS[s]; int n = S.n; u = fract(u) * n; v = fract(v) * n; int x = (int)u % n, y = (int)v % n, x1 = (x + 1) % n, y1 = (y + 1) % n; float fx = u - floorf(u), fy = v - floorf(v);
  float o[4]; for (int i = 0; i < 4; i++) o[i] = mix(mix(S.d[(y * n + x) * 4 + i], S.d[(y * n + x1) * 4 + i], fx), mix(S.d[(y1 * n + x) * 4 + i], S.d[(y1 * n + x1) * 4 + i], fx), fy);
  return {V(o[0], o[1], o[2]), o[3]};
}
/** Triplanar sample; colour comes back relative to the scan's mean. */
inline Texel tri(int s, V p, V n, float scale) {
  V w(powf(fabsf(n.x), 6), powf(fabsf(n.y), 6), powf(fabsf(n.z), 6)); w = w / (w.x + w.y + w.z); p *= scale;
  Texel o{V(), 0}; auto add = [&](float u, float v, float k) { if (k < 0.01f) return; Texel t = tap(s, u, v); o.c += t.c * k; o.h += t.h * k; };
  add(p.z, p.y, w.x); add(p.x + 0.37f, p.z, w.y); add(p.x, p.y + 0.61f, w.z);
  V m = SCANS[s].mean; o.c = V(o.c.x / m.x, o.c.y / m.y, o.c.z / m.z); return o;
}

struct Part { const char* name; V lo, hi; float cell, reach, ao; int tris; float density; };
/** What a point of the surface is made of. `mask` is free for the runtime material. `bump` tilts the normal. */
struct Surf { V c{0.5f}; float rough = 0.6f, metal = 0, mask = 0, emit = 0; V bump; };
extern Part PARTS[]; extern int NPARTS;
float field(int part, V p, bool fine);
Surf shade(int part, V p, V n, float ao, float cav);
#ifndef NO_SETUP
void setup() {}
#else
void setup();
#endif

inline V gradN(int k, V p, float e, bool fine) {
  V a(1, -1, -1), b(-1, -1, 1), c(-1, 1, -1), d(1, 1, 1);
  return norm(a * field(k, p + a * e, fine) + b * field(k, p + b * e, fine) + c * field(k, p + c * e, fine) + d * field(k, p + d * e, fine));
}

// ---- meshing by surface nets
static void meshPart(int k, const char* out) {
  Part& P = PARTS[k]; float h = P.cell; V lo = P.lo - V(h * 2), ext = P.hi - P.lo + V(h * 4);
  int nx = (int)ceilf(ext.x / h) + 1, ny = (int)ceilf(ext.y / h) + 1, nz = (int)ceilf(ext.z / h) + 1;
  std::vector<float> F((size_t)nx * ny * nz); auto at = [&](int x, int y, int z) -> float& { return F[((size_t)z * ny + y) * nx + x]; };
  auto pos = [&](int x, int y, int z) { return lo + V(x, y, z) * h; };
  #pragma omp parallel for schedule(dynamic)
  for (int z = 0; z < nz; z++) for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) at(x, y, z) = field(k, pos(x, y, z), false);
  std::vector<int> id(F.size(), -1); std::vector<V> vs; std::vector<int> fs;
  auto cid = [&](int x, int y, int z) -> int& { return id[((size_t)z * ny + y) * nx + x]; };
  static const int E[12][2] = {{0, 1}, {2, 3}, {4, 5}, {6, 7}, {0, 2}, {1, 3}, {4, 6}, {5, 7}, {0, 4}, {1, 5}, {2, 6}, {3, 7}};
  for (int z = 0; z < nz - 1; z++) for (int y = 0; y < ny - 1; y++) for (int x = 0; x < nx - 1; x++) {
    float c[8]; int m = 0; for (int i = 0; i < 8; i++) { c[i] = at(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2)); if (c[i] < 0) m |= 1 << i; }
    if (m == 0 || m == 255) continue;
    V s; int n = 0;
    for (auto& e : E) { float a = c[e[0]], b = c[e[1]]; if ((a < 0) == (b < 0)) continue; float t = a / (a - b); auto o = [](int i) { return V(i & 1, i >> 1 & 1, i >> 2); }; s += mix(o(e[0]), o(e[1]), t); n++; }
    cid(x, y, z) = vs.size(); vs.push_back(pos(x, y, z) + s * (h / n));
  }
  auto quad = [&](int a, int b, int c, int d, bool flip) { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) std::swap(b, d); int q[6] = {a, b, c, a, c, d}; fs.insert(fs.end(), q, q + 6); };
  for (int z = 1; z < nz - 1; z++) for (int y = 1; y < ny - 1; y++) for (int x = 1; x < nx - 1; x++) {
    bool in = at(x, y, z) < 0;
    if (in != (at(x + 1, y, z) < 0)) quad(cid(x, y - 1, z - 1), cid(x, y, z - 1), cid(x, y, z), cid(x, y - 1, z), !in);
    if (in != (at(x, y + 1, z) < 0)) quad(cid(x - 1, y, z - 1), cid(x - 1, y, z), cid(x, y, z), cid(x, y, z - 1), !in);
    if (in != (at(x, y, z + 1) < 0)) quad(cid(x - 1, y - 1, z), cid(x, y - 1, z), cid(x, y, z), cid(x - 1, y, z), !in);
  }
  FILE* f = fopen(out, "wb"); int hd[2] = {(int)vs.size(), (int)fs.size() / 3}; fwrite(hd, 4, 2, f); fwrite(vs.data(), 12, vs.size(), f); fwrite(fs.data(), 4, fs.size(), f); fclose(f);
}

// ---- baking
static float occlusion(int k, V p, V n, float R, uint32_t seed) {
  V t = norm(cross(n, fabsf(n.y) < 0.9f ? V(0, 1, 0) : V(1, 0, 0))), b = cross(n, t); const int N = 12; float vis = 0, rot = rnd(seed) * TAU;
  for (int i = 0; i < N; i++) {
    float u = (i + 0.5f) / N, r = sqrtf(u), a = i * 2.39996f + rot; V d = t * (r * cosf(a)) + b * (r * sinf(a)) + n * sqrtf(1 - u);
    float s = R * 0.03f, v = 1; V o = p + n * (R * 0.02f);
    for (int j = 0; j < 14 && s < R; j++) { float q = field(k, o + d * s, false); if (q < R * 0.004f) { v = (s / R) * (s / R); break; } s += max(q, R * 0.03f); }
    vis += v;
  }
  return vis / N;
}
static void bake(const char* in, const char* out, int W) {
  FILE* f = fopen(in, "rb"); int nv, nt; if (fread(&nv, 4, 1, f) + fread(&nt, 4, 1, f) != 2) exit(1);
  // per vertex: pos3 nrm3 tan4 uv2 part1
  std::vector<float> A(nv * 13); std::vector<int> I(nt * 3); if (!fread(A.data(), 4, A.size(), f) || !fread(I.data(), 4, I.size(), f)) exit(1); fclose(f);
  std::vector<float> G((size_t)W * W * 13, 0); std::vector<char> M((size_t)W * W, 0);
  for (int t = 0; t < nt; t++) {
    const float *a = &A[I[t * 3] * 13], *b = &A[I[t * 3 + 1] * 13], *c = &A[I[t * 3 + 2] * 13];
    float ax = a[10] * W, ay = a[11] * W, bx = b[10] * W, by = b[11] * W, cx = c[10] * W, cy = c[11] * W;
    float den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (fabsf(den) < 1e-9f) continue;
    int x0 = max(0, (int)floorf(min(ax, min(bx, cx))) - 1), x1 = min(W - 1, (int)ceilf(max(ax, max(bx, cx))) + 1), y0 = max(0, (int)floorf(min(ay, min(by, cy))) - 1), y1 = min(W - 1, (int)ceilf(max(ay, max(by, cy))) + 1);
    float l0 = len2(bx - cx, by - cy), l1 = len2(cx - ax, cy - ay), l2 = len2(ax - bx, ay - by), ar = fabsf(den);
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      float px = x + 0.5f, py = y + 0.5f, u = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den, v = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den, w = 1 - u - v;
      bool inside = u >= 0 && v >= 0 && w >= 0; size_t i = (size_t)y * W + x;
      if (!inside) { if (M[i] || u * ar / l0 < -1.0f || v * ar / l1 < -1.0f || w * ar / l2 < -1.0f) continue; u = sat(u); v = sat(v); w = sat(w); float s = u + v + w; u /= s; v /= s; w /= s; }
      else if (M[i] == 2) continue;
      M[i] = inside ? 2 : 1; for (int q = 0; q < 13; q++) G[i * 13 + q] = a[q] * u + b[q] * v + c[q] * w; G[i * 13 + 9] = a[9]; G[i * 13 + 12] = a[12];
    }
  }
  const int C = 11; std::vector<float> O((size_t)W * W * C, 0);
  #pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < W; y++) for (int x = 0; x < W; x++) {
    size_t i = (size_t)y * W + x; if (!M[i]) continue; const float* g = &G[i * 13];
    V p(g[0], g[1], g[2]), n = norm(V(g[3], g[4], g[5])), t = norm(V(g[6], g[7], g[8])), b = norm(cross(n, t)) * g[9]; int k = (int)(g[12] + 0.5f); Part& P = PARTS[k];
    // settle on the coarse surface, then look along the normal for the fine one
    V q = p; for (int j = 0; j < 4; j++) { float d = field(k, q, false); q = q - gradN(k, q, P.cell * 0.5f, false) * clampf(d, -P.reach, P.reach); }
    V cn = gradN(k, q, P.cell * 0.5f, false);
    float s = P.reach, e = P.cell * 0.04f; V o = q + cn * s; float d0 = 0;
    for (int j = 0; j < 80; j++) { float d = field(k, o - cn * d0, true); if (d < e) break; d0 += max(d * 0.7f, e); if (d0 > 2 * s) { d0 = s; break; } }
    V hp = o - cn * d0; V hn = gradN(k, hp, max(e * 3, P.cell * 0.12f), true);
    float ao = occlusion(k, q, cn, P.ao, h3(x, y, 7));
    float cr = P.ao * 0.12f, cav = sat(field(k, hp + hn * cr, true) / cr);
    Surf S = shade(k, hp, hn, ao, cav);
    hn = norm(hn + S.bump);
    V tn(dot(hn, t), dot(hn, b), dot(hn, n)); if (tn.z < 0.15f) { tn.z = 0.15f; } tn = norm(tn);
    float* r = &O[i * C]; r[0] = S.c.x; r[1] = S.c.y; r[2] = S.c.z; r[3] = tn.x; r[4] = tn.y; r[5] = S.rough; r[6] = ao; r[7] = S.metal; r[8] = S.mask; r[9] = S.emit; r[10] = 1;
  }
  f = fopen(out, "wb"); fwrite(O.data(), 4, O.size(), f); fclose(f);
}

// ---- a quick look at the coarse and fine fields side by side
static void preview(int k, const char* out, float yaw, float pitch, int W) {
  Part& P = PARTS[k]; V c = (P.lo + P.hi) * 0.5f; float R = len(P.hi - P.lo) * 0.5f; std::vector<unsigned char> img(W * W * 3);
  V fw = rotY(rotX(V(0, 0, -1), -pitch), yaw), rt = norm(cross(fw, V(0, 1, 0))), up = cross(rt, fw), L = norm(rt * -0.6f + up * 0.7f - fw * 0.5f);
  #pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < W; y++) for (int x = 0; x < W; x++) {
    V o = c - fw * (R * 2) + rt * ((x / (float)W - 0.5f) * R * 1.8f) + up * ((0.5f - y / (float)W) * R * 1.8f); float t = 0; V col(0.05f, 0.05f, 0.06f);
    for (int i = 0; i < 200 && t < R * 4; i++) { float d = field(k, o + fw * t, true); if (d < R * 0.0005f) {
        V p = o + fw * t, n = gradN(k, p, P.cell * 0.15f, true); float ao = occlusion(k, p, n, P.ao, x * 977 + y), cr = P.ao * 0.12f; Surf S = shade(k, p, n, ao, sat(field(k, p + n * cr, true) / cr)); n = norm(n + S.bump);
        float sh = 1, s = R * 0.01f; for (int j = 0; j < 40 && s < R; j++) { float q = field(k, p + n * (R * 0.005f) + L * s, false); sh = min(sh, 8 * q / s); if (sh < 0.01f) break; s += max(q, R * 0.01f); }
        float sp = powf(sat(dot(n, norm(L - fw))), mix(200, 6, S.rough)) * (1 - S.rough) * 0.6f;
        col = S.c * (sat(dot(n, L)) * sat(sh) * 2.2f + ao * 0.6f) + V(sp * sat(sh)) + S.c * (S.emit * 3); break; } t += max(d * 0.8f, R * 0.0004f); }
    for (int i = 0; i < 3; i++) { float v = (&col.x)[i]; v = v / (1 + v * 0.4f); img[(y * W + x) * 3 + i] = (unsigned char)(sat(powf(v, 1 / 2.2f)) * 255); }
  }
  FILE* f = fopen(out, "wb"); fprintf(f, "P6 %d %d 255\n", W, W); fwrite(img.data(), 1, img.size(), f); fclose(f);
}

int main(int argc, char** argv) {
  if (const char* s = getenv("SCANS")) { std::string all = s; size_t i = 0; while (i < all.size()) { size_t j = all.find(':', i); if (j == std::string::npos) j = all.size(); FILE* f = fopen(all.substr(i, j - i).c_str(), "rb"); Scan S; if (fread(&S.n, 4, 1, f)) { S.d.resize((size_t)S.n * S.n * 4); if (!fread(S.d.data(), 4, S.d.size(), f)) return 1; } fclose(f); double m[3] = {0, 0, 0}; for (size_t q = 0; q < S.d.size(); q += 4) for (int c = 0; c < 3; c++) m[c] += S.d[q + c]; S.mean = V(m[0] / (S.n * S.n), m[1] / (S.n * S.n), m[2] / (S.n * S.n)); SCANS.push_back(S); i = j + 1; } }
  setup(); std::string cmd = argv[1];
  if (cmd == "list") for (int k = 0; k < NPARTS; k++) printf("%s %d %f\n", PARTS[k].name, PARTS[k].tris, PARTS[k].density > 0 ? PARTS[k].density : 1.f);
  else if (cmd == "mesh") meshPart(atoi(argv[2]), argv[3]);
  else if (cmd == "bake") bake(argv[2], argv[3], atoi(argv[4]));
  else if (cmd == "look") preview(atoi(argv[2]), argv[3], atof(argv[4]), atof(argv[5]), atoi(argv[6]));
  return 0;
}
