// Offline path tracer for the light inside each set.
// Fills a grid of probes with the irradiance arriving from six directions (an ambient cube),
// and renders one panorama of the lit set for reflections.
//   g++ -O3 -march=native -fopenmp bake.cpp -o bake && ./bake in.bin out.bin
// Units follow three.js: a surface of albedo a under irradiance E leaves with radiance a*E/pi.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include <omp.h>

static const float PI = 3.14159265f;
struct V { float x, y, z; };
static inline V v3(float a) { return {a, a, a}; }
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline V norm(V a) { float l = sqrtf(dot(a, a)); return l > 1e-20f ? a * (1 / l) : V{0, 1, 0}; }
static inline float at(V a, int i) { return (&a.x)[i]; }
static inline float lum(V a) { return 0.2126f * a.x + 0.7152f * a.y + 0.0722f * a.z; }
static inline V vmin(V a, V b) { return {std::min(a.x, b.x), std::min(a.y, b.y), std::min(a.z, b.z)}; }
static inline V vmax(V a, V b) { return {std::max(a.x, b.x), std::max(a.y, b.y), std::max(a.z, b.z)}; }
static inline V cap(V a, float m) { float l = lum(a); return l > m ? a * (m / l) : a; }

struct Rng {
  uint32_t s;
  explicit Rng(uint32_t k) : s(k * 747796405u + 2891336453u) { next(); next(); }
  uint32_t next() { s = s * 747796405u + 2891336453u; uint32_t w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
  float f() { return (next() >> 8) * (1.0f / 16777216.0f); }
};
struct Frame {
  V t, b, n;
  explicit Frame(V N) : n(N) { float s = N.z >= 0 ? 1.f : -1.f, a = -1.f / (s + N.z), c = N.x * N.y * a; t = {1 + s * N.x * N.x * a, s * c, -s * N.x}; b = {c, s + N.y * N.y * a, -N.y}; }
  V cosd(float u, float v) const { float r = sqrtf(u), p = 2 * PI * v; return t * (r * cosf(p)) + b * (r * sinf(p)) + n * sqrtf(std::max(0.f, 1 - u)); }
};

// flags: 1 two-sided, 2 lets the key light through, 4 only there for the bake
struct Tri { V a, b, c, alb, emi; float flags; };
struct Light { V p, c; float range, radius; V d; float cone, share, pad; }; // share: how much of its direct light is baked
struct Head { float ntri, nlight, rays, bounces; V lo; float pad0; V hi; float pad1; float nx, ny, nz, clampv; V sunD; float sunSoft; V sunC; float emitK; V sky; float bounceK; V gnd; float pad2; V pano; float panoW; };

static Head H;
static std::vector<Tri> T;
static std::vector<Light> L;
struct Node { V lo; int l; V hi; int n; };
static std::vector<Node> N;
static std::vector<int> order;
static std::vector<V> cen, tn;
static std::vector<int> emit;
static std::vector<float> cdf, area;

static int build(int s, int e) {
  int id = N.size(); N.push_back({});
  V lo = v3(1e30f), hi = v3(-1e30f), clo = lo, chi = hi;
  for (int i = s; i < e; i++) { const Tri& t = T[order[i]]; lo = vmin(lo, vmin(t.a, vmin(t.b, t.c))); hi = vmax(hi, vmax(t.a, vmax(t.b, t.c))); clo = vmin(clo, cen[order[i]]); chi = vmax(chi, cen[order[i]]); }
  N[id].lo = lo; N[id].hi = hi;
  if (e - s <= 4) { N[id].l = s; N[id].n = e - s; return id; }
  V d = chi - clo; int ax = d.x > d.y ? (d.x > d.z ? 0 : 2) : (d.y > d.z ? 1 : 2);
  int m = (s + e) / 2;
  std::nth_element(order.begin() + s, order.begin() + m, order.begin() + e, [ax](int p, int q) { return at(cen[p], ax) < at(cen[q], ax); });
  build(s, m); int r = build(m, e);
  N[id].l = r; N[id].n = 0;
  return id;
}

static int trace(V o, V d, float& tmax, int skip = 0, bool any = false) {
  V inv{1 / (fabsf(d.x) > 1e-12f ? d.x : 1e-12f), 1 / (fabsf(d.y) > 1e-12f ? d.y : 1e-12f), 1 / (fabsf(d.z) > 1e-12f ? d.z : 1e-12f)};
  int stack[64], sp = 0, hit = -1; stack[sp++] = 0;
  while (sp) {
    int id = stack[--sp]; const Node& n = N[id];
    V a = (n.lo - o) * inv, b = (n.hi - o) * inv, l = vmin(a, b), h = vmax(a, b);
    float t0 = std::max(std::max(l.x, l.y), std::max(l.z, 0.f)), t1 = std::min(std::min(h.x, h.y), std::min(h.z, tmax));
    if (t0 > t1) continue;
    if (!n.n) { stack[sp++] = n.l; stack[sp++] = id + 1; continue; }
    for (int i = n.l; i < n.l + n.n; i++) {
      int k = order[i]; const Tri& t = T[k];
      if ((int)t.flags & skip) continue;
      V e1 = t.b - t.a, e2 = t.c - t.a, p = cross(d, e2); float det = dot(e1, p);
      if (fabsf(det) < 1e-12f) continue;
      float f = 1 / det; V s = o - t.a; float u = dot(s, p) * f; if (u < 0 || u > 1) continue;
      V q = cross(s, e1); float v = dot(d, q) * f; if (v < 0 || u + v > 1) continue;
      float tt = dot(e2, q) * f;
      if (tt > 1e-4f && tt < tmax) { tmax = tt; hit = k; if (any) return k; }
    }
  }
  return hit;
}
static bool clear(V o, V d, float len, int skip = 0) { float t = len; return trace(o, d, t, skip, true) < 0; }
static V skyAt(V d) { float k = std::min(1.f, std::max(0.f, d.y * 2 + 0.5f)); return H.gnd * (1 - k) + H.sky * k; }

// Light arriving at o from one lamp, and the direction it comes from.
static V lamp(const Light& l, V o, Rng& r, V& dir) {
  V j{(r.f() - .5f) * 2, (r.f() - .5f) * 2, (r.f() - .5f) * 2};
  V p = l.p + j * l.radius, w = p - o; float d2 = dot(w, w), d = sqrtf(d2);
  if (d > l.range || d < 1e-3f) return v3(0);
  dir = w * (1 / d);
  float k = 1 / std::max(powf(d, 1.6f), 0.35f), q = d / l.range; q *= q; q *= q; q = 1 - q; k *= q * q;
  if (l.cone > -1) { float c = -dot(dir, l.d); float s = std::min(1.f, std::max(0.f, (c - l.cone) / 0.5f)); k *= s * s * (3 - 2 * s); }
  if (k <= 1e-5f || !clear(o, dir, d - 0.02f)) return v3(0);
  return l.c * k;
}
// One sample of the glowing surfaces.
static V glow(V o, Rng& r, V& dir) {
  if (emit.empty()) return v3(0);
  float total = cdf.back();
  int i = std::min((int)(std::upper_bound(cdf.begin(), cdf.end(), r.f() * total) - cdf.begin()), (int)emit.size() - 1);
  int k = emit[i]; const Tri& t = T[k];
  float u = r.f(), v = r.f(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
  V p = t.a + (t.b - t.a) * u + (t.c - t.a) * v, w = p - o; float d2 = dot(w, w), d = sqrtf(d2);
  if (d < 0.02f) return v3(0);
  dir = w * (1 / d);
  float c = -dot(tn[k], dir); if ((int)t.flags & 1) c = fabsf(c);
  if (c <= 0) return v3(0);
  float pdf = ((i ? cdf[i] - cdf[i - 1] : cdf[i]) / total) / area[k];
  float g = c / (std::max(d2, 0.04f) * pdf);
  if (!clear(o, dir, d - 0.01f)) return v3(0);
  return cap(t.emi * (g * H.emitK), H.clampv * 4);
}

static V direct(V p, V n, Rng& r) {
  V e = v3(0), dir;
  float c = dot(n, H.sunD);
  if (c > 0 && lum(H.sunC) > 0) {
    V d = norm(H.sunD + V{r.f() - .5f, r.f() - .5f, r.f() - .5f} * H.sunSoft);
    if (clear(p, d, 1e4f, 2 | 4)) e = e + H.sunC * c;
  }
  for (const Light& l : L) { V q = lamp(l, p, r, dir); float k = dot(n, dir); if (k > 0) e = e + q * k; }
  V g = glow(p, r, dir); float k = dot(n, dir); if (k > 0) e = e + g * k;
  return e;
}

// Radiance along a ray. Glowing surfaces are counted only when `seen`.
static V radiance(V o, V d, Rng& r, int depth, bool seen, float* dist = nullptr, bool* back = nullptr) {
  V acc = v3(0), thr = v3(1);
  for (int b = 0;; b++) {
    float t = 1e4f; int k = trace(o, d, t);
    if (b == 0 && dist) *dist = t;
    if (k < 0) { acc = acc + thr * skyAt(d); break; }
    const Tri& tri = T[k]; V n = tn[k];
    if (dot(n, d) > 0) { if (b == 0 && back && !((int)tri.flags & 1)) { *back = true; return v3(0); } n = n * -1; }
    if (seen || b > 0) if (seen) acc = acc + thr * tri.emi;
    V p = o + d * t + n * 0.003f;
    thr = thr * tri.alb;
    acc = acc + thr * direct(p, n, r) * ((1 / PI) * (seen && b == 0 ? 1 : H.bounceK));
    if (b + 1 >= depth) break;
    o = p; d = Frame(n).cosd(r.f(), r.f());
  }
  return acc;
}

static const V AX[6] = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}};

int main(int argc, char** argv) {
  FILE* f = fopen(argv[1], "rb"); if (!f) return 1;
  if (fread(&H, sizeof H, 1, f) != 1) return 1;
  T.resize((int)H.ntri); L.resize((int)H.nlight);
  if (fread(T.data(), sizeof(Tri), T.size(), f) != T.size()) return 1;
  if (fread(L.data(), sizeof(Light), L.size(), f) != L.size()) return 1;
  fclose(f);
  float sum = 0;
  for (size_t i = 0; i < T.size(); i++) {
    V c = cross(T[i].b - T[i].a, T[i].c - T[i].a); float a = sqrtf(dot(c, c)) * 0.5f;
    area.push_back(a); tn.push_back(norm(c)); cen.push_back((T[i].a + T[i].b + T[i].c) * (1 / 3.f));
    if (a < 1e-9f) continue;
    order.push_back(i);
    float w = lum(T[i].emi) * a; if (w > 1e-6f) { sum += w; emit.push_back(i); cdf.push_back(sum); }
  }
  build(0, order.size());
  int nx = H.nx, ny = H.ny, nz = H.nz, n = nx * ny * nz, rays = H.rays;
  std::vector<float> out(n * 20, 0.f);
  V step{(H.hi.x - H.lo.x) / (nx - 1), (H.hi.y - H.lo.y) / (ny - 1), (H.hi.z - H.lo.z) / (nz - 1)};
  #pragma omp parallel for schedule(dynamic, 16)
  for (int i = 0; i < n; i++) {
    int x = i % nx, y = (i / nx) % ny, z = i / (nx * ny);
    V o = H.lo + V{x * step.x, y * step.y, z * step.z};
    Rng r(i + 1);
    V cube[6]; for (auto& c : cube) c = v3(0);
    float open = 0; int backs = 0; float rot = r.f() * 2 * PI;
    auto add = [&](V d, V e) { for (int a = 0; a < 6; a++) { float c = dot(AX[a], d); if (c > 0) cube[a] = cube[a] + e * c; } };
    for (int s = 0; s < rays; s++) {
      float yy = 1 - 2 * (s + 0.5f) / rays, rr = sqrtf(std::max(0.f, 1 - yy * yy)), ph = s * 2.39996f + rot;
      V d{rr * cosf(ph), yy, rr * sinf(ph)}; float dist; bool back = false;
      V c = radiance(o, d, r, (int)H.bounces, false, &dist, &back);
      if (back) { backs++; continue; }
      add(d, cap(c, H.clampv) * (4 * PI / rays));
      open += std::min(1.f, dist / 1.5f);
    }
    float* q = &out[i * 20];
    q[19] = backs > rays / 4 ? 0 : 1;
    if (q[19] == 0) continue;
    int ls = std::max(8, rays / 8);
    for (const Light& l : L) for (int s = 0; s < ls; s++) { V d; V e = lamp(l, o, r, d); add(d, e * (l.share / ls)); }
    int gs = rays / 2;
    for (int s = 0; s < gs; s++) { V d; V e = glow(o, r, d); add(d, e * (1.f / gs)); }
    for (int a = 0; a < 6; a++) { q[a * 3] = cube[a].x; q[a * 3 + 1] = cube[a].y; q[a * 3 + 2] = cube[a].z; }
    q[18] = open / std::max(1, rays - backs);
  }
  int W = H.panoW, Hh = W / 2;
  std::vector<float> pano(W * Hh * 3, 0.f);
  #pragma omp parallel for schedule(dynamic, 2)
  for (int y = 0; y < Hh; y++) for (int x = 0; x < W; x++) {
    Rng r(1000003 + y * W + x); V acc = v3(0); int S = 24;
    for (int s = 0; s < S; s++) {
      float u = (x + r.f()) / W, v = (y + r.f()) / Hh, ph = (u - 0.5f) * 2 * PI, th = (v - 0.5f) * PI;
      V d{cosf(th) * cosf(ph), sinf(th), cosf(th) * sinf(ph)};
      acc = acc + cap(radiance(H.pano, d, r, 2, true), 30);
    }
    float* q = &pano[(y * W + x) * 3]; q[0] = acc.x / S; q[1] = acc.y / S; q[2] = acc.z / S;
  }
  f = fopen(argv[2], "wb"); fwrite(out.data(), 4, out.size(), f); fwrite(pano.data(), 4, pano.size(), f); fclose(f);
  return 0;
}
