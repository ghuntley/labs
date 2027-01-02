// Ray-traced texture baker and mesh helpers, called from native.py through ctypes.
// Built by setup.sh together with meshoptimizer (MIT).
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <vector>
#include <algorithm>
#include <thread>
#include <atomic>
#include <functional>
#include "meshoptimizer.h"

struct V { float x, y, z; };
static inline V v3(float x, float y, float z) { return {x, y, z}; }
static inline V ld(const float* p, int i) { return {p[i * 3], p[i * 3 + 1], p[i * 3 + 2]}; }
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline V nrm(V a) { float l = std::sqrt(dot(a, a)); return l > 1e-20f ? a * (1 / l) : v3(0, 1, 0); }
static inline float ax(V a, int i) { return i == 0 ? a.x : i == 1 ? a.y : a.z; }
static inline V vmin(V a, V b) { return {std::min(a.x, b.x), std::min(a.y, b.y), std::min(a.z, b.z)}; }
static inline V vmax(V a, V b) { return {std::max(a.x, b.x), std::max(a.y, b.y), std::max(a.z, b.z)}; }

static void parallel(int n, int threads, const std::function<void(int)>& f) {
  std::atomic<int> next(0);
  auto run = [&]() { for (;;) { int i = next.fetch_add(1); if (i >= n) break; f(i); } };
  std::vector<std::thread> T;
  for (int i = 1; i < threads; i++) T.emplace_back(run);
  run();
  for (auto& t : T) t.join();
}

struct Rng {
  uint32_t s;
  explicit Rng(uint32_t a) : s(a * 747796405u + 2891336453u) { u(); }
  uint32_t u() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return s; }
  float f() { return (u() >> 8) * (1.0f / 16777216.0f); }
};

// ------------------------------------------------------------------ BVH
struct Tri { V a, e1, e2; int id; };
struct Node { V lo, hi; int left, count; };  // count 0: inner, left child at left, right at left+1
struct Hit { float t, u, v; int id; bool back; };

struct BVH {
  std::vector<Tri> tris; std::vector<Node> nodes;
  void build(const float* P, const uint32_t* I, int n) {
    tris.resize(n); std::vector<V> C(n);
    for (int i = 0; i < n; i++) {
      V a = ld(P, I[i * 3]), b = ld(P, I[i * 3 + 1]), c = ld(P, I[i * 3 + 2]);
      tris[i] = {a, b - a, c - a, i};
    }
    nodes.clear(); nodes.reserve(n * 2 + 2); nodes.push_back({});
    if (n) split(0, 0, n);
  }
  static V cen(const Tri& t) { return t.a + (t.e1 + t.e2) * (1 / 3.f); }
  void split(int ni, int s, int e) {
    V lo = v3(1e30f, 1e30f, 1e30f), hi = lo * -1, clo = lo, chi = hi;
    for (int i = s; i < e; i++) {
      const Tri& t = tris[i];
      lo = vmin(lo, vmin(t.a, vmin(t.a + t.e1, t.a + t.e2))); hi = vmax(hi, vmax(t.a, vmax(t.a + t.e1, t.a + t.e2)));
      V c = cen(t); clo = vmin(clo, c); chi = vmax(chi, c);
    }
    nodes[ni].lo = lo; nodes[ni].hi = hi;
    if (e - s <= 4) { nodes[ni].left = s; nodes[ni].count = e - s; return; }
    V ext = chi - clo; int k = ext.x > ext.y ? (ext.x > ext.z ? 0 : 2) : (ext.y > ext.z ? 1 : 2);
    // binned SAH
    const int B = 12; int cnt[B] = {0}; V bl[B], bh[B];
    for (int b = 0; b < B; b++) { bl[b] = v3(1e30f, 1e30f, 1e30f); bh[b] = bl[b] * -1; }
    float c0 = ax(clo, k), sc = ax(ext, k) > 1e-12f ? B / ax(ext, k) : 0;
    int mid = (s + e) / 2;
    if (sc > 0) {
      for (int i = s; i < e; i++) {
        const Tri& t = tris[i]; int b = std::min(B - 1, int((ax(cen(t), k) - c0) * sc)); cnt[b]++;
        bl[b] = vmin(bl[b], vmin(t.a, vmin(t.a + t.e1, t.a + t.e2))); bh[b] = vmax(bh[b], vmax(t.a, vmax(t.a + t.e1, t.a + t.e2)));
      }
      auto area = [](V l, V h) { V d = h - l; return d.x < 0 ? 0.f : d.x * d.y + d.y * d.z + d.z * d.x; };
      float la[B], ra[B]; int lc[B];
      V l = v3(1e30f, 1e30f, 1e30f), h = l * -1; int c = 0;
      for (int b = 0; b < B; b++) { l = vmin(l, bl[b]); h = vmax(h, bh[b]); c += cnt[b]; la[b] = area(l, h); lc[b] = c; }
      l = v3(1e30f, 1e30f, 1e30f); h = l * -1;
      for (int b = B - 1; b >= 0; b--) { l = vmin(l, bl[b]); h = vmax(h, bh[b]); ra[b] = area(l, h); }
      float best = 1e30f; int bi = -1;
      for (int b = 0; b < B - 1; b++) if (lc[b] && lc[b] < e - s) { float cost = la[b] * lc[b] + ra[b + 1] * (e - s - lc[b]); if (cost < best) { best = cost; bi = b; } }
      if (bi >= 0) mid = int(std::partition(tris.begin() + s, tris.begin() + e, [&](const Tri& t) { return std::min(B - 1, int((ax(cen(t), k) - c0) * sc)) <= bi; }) - tris.begin());
    }
    if (mid == s || mid == e) mid = (s + e) / 2;
    int L = nodes.size(); nodes.push_back({}); nodes.push_back({});
    nodes[ni].left = L; nodes[ni].count = 0;
    split(L, s, mid); split(L + 1, mid, e);
  }
  static inline float slab(const Node& n, V o, V inv, float tmax) {
    float t0 = 0, t1 = tmax;
    float a = (n.lo.x - o.x) * inv.x, b = (n.hi.x - o.x) * inv.x; t0 = std::max(t0, std::min(a, b)); t1 = std::min(t1, std::max(a, b));
    a = (n.lo.y - o.y) * inv.y; b = (n.hi.y - o.y) * inv.y; t0 = std::max(t0, std::min(a, b)); t1 = std::min(t1, std::max(a, b));
    a = (n.lo.z - o.z) * inv.z; b = (n.hi.z - o.z) * inv.z; t0 = std::max(t0, std::min(a, b)); t1 = std::min(t1, std::max(a, b));
    return t0 <= t1 ? t0 : 1e30f;
  }
  template <class F> bool trace(V o, V d, float tmax, Hit& h, F accept, bool any = false) const {
    if (tris.empty()) return false;
    V inv = {1 / (std::fabs(d.x) < 1e-12f ? 1e-12f : d.x), 1 / (std::fabs(d.y) < 1e-12f ? 1e-12f : d.y), 1 / (std::fabs(d.z) < 1e-12f ? 1e-12f : d.z)};
    int st[96]; int sp = 0; st[sp++] = 0; bool found = false; h.t = tmax;
    while (sp) {
      const Node& n = nodes[st[--sp]];
      if (slab(n, o, inv, h.t) >= 1e30f) continue;
      if (n.count) {
        for (int i = n.left; i < n.left + n.count; i++) {
          const Tri& t = tris[i];
          V p = cross(d, t.e2); float det = dot(t.e1, p);
          if (std::fabs(det) < 1e-18f) continue;
          float id = 1 / det; V s = o - t.a; float u = dot(s, p) * id; if (u < -1e-5f || u > 1.00001f) continue;
          V q = cross(s, t.e1); float v = dot(d, q) * id; if (v < -1e-5f || u + v > 1.00001f) continue;
          float tt = dot(t.e2, q) * id;
          if (tt > 0 && tt < h.t && accept(t.id, det < 0)) {
            h = {tt, u, v, t.id, det < 0}; found = true;
            if (any) return true;
          }
        }
      } else if (sp < 94) {
        float a = slab(nodes[n.left], o, inv, h.t), b = slab(nodes[n.left + 1], o, inv, h.t);
        if (a < b) { if (b < 1e30f) st[sp++] = n.left + 1; st[sp++] = n.left; }
        else { if (a < 1e30f) st[sp++] = n.left; if (b < 1e30f) st[sp++] = n.left + 1; }
      }
    }
    return found;
  }
};

static void frame(V n, V& t, V& b) {
  float s = n.z >= 0 ? 1.f : -1.f, a = -1.f / (s + n.z), c = n.x * n.y * a;
  t = {1 + s * n.x * n.x * a, s * c, -s * n.x}; b = {c, s + n.y * n.y * a, -n.y};
}
static inline V hemi(V n, V t, V b, float u, float v) {
  float r = std::sqrt(u), a = 6.2831853f * v;
  return t * (r * std::cos(a)) + b * (r * std::sin(a)) + n * std::sqrt(std::max(0.f, 1 - u));
}

// Tileable 3D gradient noise sampled at points. Returns roughly -1..1.
static inline uint32_t hsh(int x, int y, int z, uint32_t s) { uint32_t h = s ^ (x * 0x8da6b343u) ^ (y * 0xd8163841u) ^ (z * 0xcb1ab31fu); h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12; h *= 0x297a2d39u; h ^= h >> 15; return h; }
static inline float grad(uint32_t h, float x, float y, float z) {
  switch (h & 15) {
    case 0: case 12: return x + y; case 1: case 13: return -x + y; case 2: return x - y; case 3: return -x - y;
    case 4: return x + z; case 5: return -x + z; case 6: return x - z; case 7: return -x - z;
    case 8: return y + z; case 9: case 14: return -y + z; case 10: return y - z; default: return -y - z;
  }
}
static float gnoise(float x, float y, float z, uint32_t s) {
  float fx = std::floor(x), fy = std::floor(y), fz = std::floor(z); int X = int(fx), Y = int(fy), Z = int(fz);
  x -= fx; y -= fy; z -= fz;
  auto f = [](float t) { return t * t * t * (t * (t * 6 - 15) + 10); };
  float u = f(x), v = f(y), w = f(z);
  auto g = [&](int i, int j, int k) { return grad(hsh(X + i, Y + j, Z + k, s), x - i, y - j, z - k); };
  auto l = [](float a, float b, float t) { return a + (b - a) * t; };
  return l(l(l(g(0, 0, 0), g(1, 0, 0), u), l(g(0, 1, 0), g(1, 1, 0), u), v), l(l(g(0, 0, 1), g(1, 0, 1), u), l(g(0, 1, 1), g(1, 1, 1), u), v), w);
}
// ---- signed distance fields, evaluated from a small program, and meshed by surface nets
// Each instruction is 16 floats: op, then operands.
enum { S_SPH = 1, S_BOX, S_CAP, S_CYL, S_TOR, S_ELL, S_CONE, S_PLANE, S_EXT, S_LATHE, S_UNION = 20, S_SUB, S_INT, S_SHELL, S_ROUND, S_DISP, S_XFORM, S_END, S_MIRROR, S_SCALE, S_BUMP };
struct Prog { const float* c; int n; const float* aux; };

static float sdPoly(const float* p, int n, float x, float y) {
  float d = 1e30f, s = 1;
  for (int i = 0, j = n - 1; i < n; j = i++) {
    float ax_ = p[i * 2], ay = p[i * 2 + 1], bx = p[j * 2], by = p[j * 2 + 1];
    float ex = bx - ax_, ey = by - ay, wx = x - ax_, wy = y - ay;
    float t = std::min(1.f, std::max(0.f, (wx * ex + wy * ey) / std::max(ex * ex + ey * ey, 1e-20f)));
    float qx = wx - ex * t, qy = wy - ey * t; d = std::min(d, qx * qx + qy * qy);
    bool c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * std::sqrt(d);
}
static inline float len2(float a, float b) { return std::sqrt(a * a + b * b); }
static inline float smin(float a, float b, float k) { if (k <= 0) return std::min(a, b); float h = std::max(k - std::fabs(a - b), 0.f) / k; return std::min(a, b) - h * h * k * .25f; }

static float evalS(const Prog& G, V p0, int* id) {
  float st[64]; int ids[64]; int sp = 0; V ps[32]; float sc[32]; int pp = 0; ps[0] = p0; sc[0] = 1;
  for (int i = 0; i < G.n; i++) {
    const float* c = G.c + i * 16; int op = int(c[0]); V p = ps[pp]; float d = 0; bool prim = true;
    switch (op) {
      case S_SPH: { V q = p - v3(c[1], c[2], c[3]); d = std::sqrt(dot(q, q)) - c[4]; break; }
      case S_BOX: { V q = p - v3(c[1], c[2], c[3]); float r = c[7]; V e = {std::fabs(q.x) - c[4] + r, std::fabs(q.y) - c[5] + r, std::fabs(q.z) - c[6] + r};
        V m = vmax(e, v3(0, 0, 0)); d = std::sqrt(dot(m, m)) + std::min(std::max(e.x, std::max(e.y, e.z)), 0.f) - r; break; }
      case S_CAP: { V a = v3(c[1], c[2], c[3]), b = v3(c[4], c[5], c[6]), pa = p - a, ba = b - a; float h = std::min(1.f, std::max(0.f, dot(pa, ba) / std::max(dot(ba, ba), 1e-20f)));
        V q = pa - ba * h; d = std::sqrt(dot(q, q)) - (c[7] + (c[8] - c[7]) * h); break; }
      case S_CYL: case S_CONE: { // along Y
        V q = p - v3(c[1], c[2], c[3]); float rr = len2(q.x, q.z), h = c[5], r = c[7];
        if (op == S_CYL) { float dx = rr - c[4] + r, dy = std::fabs(q.y) - h + r; d = std::min(std::max(dx, dy), 0.f) + len2(std::max(dx, 0.f), std::max(dy, 0.f)) - r; }
        else { float r1 = c[4] - r, r2 = c[6] - r; h -= r; float k1x = r2, k1y = h, k2x = r2 - r1, k2y = 2 * h;
          float cax = rr - std::min(rr, q.y < 0 ? r1 : r2), cay = std::fabs(q.y) - h;
          float t = std::min(1.f, std::max(0.f, ((k1x - rr) * k2x + (k1y - q.y) * k2y) / (k2x * k2x + k2y * k2y)));
          float cbx = rr - k1x + k2x * t, cby = q.y - k1y + k2y * t; float s = (cbx < 0 && cay < 0) ? -1.f : 1.f;
          d = s * std::sqrt(std::min(cax * cax + cay * cay, cbx * cbx + cby * cby)) - r; }
        break; }
      case S_TOR: { V q = p - v3(c[1], c[2], c[3]); d = len2(len2(q.x, q.z) - c[4], q.y) - c[5]; break; }
      case S_ELL: { V q = p - v3(c[1], c[2], c[3]); V r = v3(c[4], c[5], c[6]); V a = {q.x / r.x, q.y / r.y, q.z / r.z}, b = {a.x / r.x, a.y / r.y, a.z / r.z};
        float k0 = std::sqrt(dot(a, a)), k1 = std::sqrt(dot(b, b)); d = k1 > 1e-12f ? k0 * (k0 - 1) / k1 : -std::min(r.x, std::min(r.y, r.z)); break; }
      case S_PLANE: d = p.x * c[1] + p.y * c[2] + p.z * c[3] - c[4]; break;
      case S_EXT: { float r = c[4]; float d2 = sdPoly(G.aux + int(c[1]), int(c[2]), p.x, p.y) + r; float dz = std::fabs(p.z) - c[3] + r;
        d = std::min(std::max(d2, dz), 0.f) + len2(std::max(d2, 0.f), std::max(dz, 0.f)) - r; break; }
      case S_LATHE: d = sdPoly(G.aux + int(c[1]), int(c[2]), len2(p.x, p.z), p.y) - c[3]; break;
      default: prim = false;
    }
    if (prim) { st[sp] = d * sc[pp]; ids[sp++] = int(c[15]); continue; }
    switch (op) {
      case S_UNION: { float b = st[--sp], a = st[sp - 1]; if (b < a) ids[sp - 1] = ids[sp]; st[sp - 1] = smin(a, b, c[1]); break; }
      case S_SUB: { float b = st[--sp], a = st[sp - 1]; if (c[2] > 0 && -b > a) ids[sp - 1] = ids[sp]; st[sp - 1] = -smin(-a, b, c[1]); break; }
      case S_INT: { float b = st[--sp], a = st[sp - 1]; st[sp - 1] = -smin(-a, -b, c[1]); break; }
      case S_SHELL: st[sp - 1] = std::fabs(st[sp - 1]) - c[1]; break;
      case S_ROUND: st[sp - 1] -= c[1]; break;
      case S_DISP: { float f = c[2], a = 1, s = 0, t = 0; V q = p * f; for (int o = 0; o < int(c[3]); o++) { s += gnoise(q.x, q.y, q.z, uint32_t(c[4]) + o) * a; t += a; a *= .5f; q = q * 2.03f + v3(1.3f, 2.1f, .7f); } st[sp - 1] += s / t * c[1]; break; }
      case S_XFORM: { V q = p - v3(c[10], c[11], c[12]); float s = c[13];
        ps[pp + 1] = v3(c[1] * q.x + c[2] * q.y + c[3] * q.z, c[4] * q.x + c[5] * q.y + c[6] * q.z, c[7] * q.x + c[8] * q.y + c[9] * q.z) * (1 / s); sc[pp + 1] = sc[pp] * s; pp++; break; }
      case S_MIRROR: { V q = p; if (c[1] > 0) q.x = std::fabs(q.x); if (c[2] > 0) q.y = std::fabs(q.y); if (c[3] > 0) q.z = std::fabs(q.z); ps[pp + 1] = q; sc[pp + 1] = sc[pp]; pp++; break; }
      case S_SCALE: { ps[pp + 1] = v3(p.x / c[1], p.y / c[2], p.z / c[3]); sc[pp + 1] = sc[pp] * std::min(c[1], std::min(c[2], c[3])); pp++; break; }
      case S_END: pp--; break;
    }
  }
  if (id) *id = ids[0];
  return st[0];
}
static V gradS(const Prog& G, V p, float e) {
  return nrm(v3(evalS(G, p + v3(e, 0, 0), 0) - evalS(G, p - v3(e, 0, 0), 0), evalS(G, p + v3(0, e, 0), 0) - evalS(G, p - v3(0, e, 0), 0), evalS(G, p + v3(0, 0, e), 0) - evalS(G, p - v3(0, 0, e), 0)));
}

static std::vector<float> gV, gN; static std::vector<uint32_t> gI; static std::vector<int> gId;

extern "C" {

void sdf_eval(const float* c, int n, const float* aux, int m, const float* P, float* out) {
  Prog G{c, n, aux};
  parallel((m + 4095) / 4096, 4, [&](int ch) { for (int i = ch * 4096; i < std::min(m, ch * 4096 + 4096); i++) out[i] = evalS(G, ld(P, i), 0); });
}
// Meshes a field inside the box lo..hi with cells of size h. Returns the vertex count; fetch with sdf_get.
int sdf_mesh(const float* c, int n, const float* aux, const float* lo, const float* hi, float h, int* ntri) {
  Prog G{c, n, aux}; V L = ld(lo, 0) - v3(h, h, h) * 2, Hh = ld(hi, 0) + v3(h, h, h) * 2;
  int nx = int((Hh.x - L.x) / h) + 2, ny = int((Hh.y - L.y) / h) + 2, nz = int((Hh.z - L.z) / h) + 2;
  std::vector<float> F(size_t(nx) * ny * nz);
  auto at = [&](int x, int y, int z) { return (size_t(z) * ny + y) * nx + x; };
  auto pos = [&](float x, float y, float z) { return L + v3(x * h, y * h, z * h); };
  // coarse pass skips empty space
  const int K = 4; int cx = nx / K + 2, cy = ny / K + 2, cz = nz / K + 2; std::vector<float> Cf(size_t(cx) * cy * cz);
  parallel(cz, 4, [&](int z) { for (int y = 0; y < cy; y++) for (int x = 0; x < cx; x++) Cf[(size_t(z) * cy + y) * cx + x] = evalS(G, pos(x * K, y * K, z * K), 0); });
  parallel(nz, 4, [&](int z) { for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) {
    float q = Cf[(size_t((z + K / 2) / K) * cy + (y + K / 2) / K) * cx + (x + K / 2) / K];
    F[at(x, y, z)] = std::fabs(q) > h * K * 2.5f ? q : evalS(G, pos(x, y, z), 0); } });
  std::vector<int> cell(F.size(), -1); std::vector<V> vs;
  const int O[8][3] = {{0,0,0},{1,0,0},{0,1,0},{1,1,0},{0,0,1},{1,0,1},{0,1,1},{1,1,1}};
  const int E[12][2] = {{0,1},{2,3},{4,5},{6,7},{0,2},{1,3},{4,6},{5,7},{0,4},{1,5},{2,6},{3,7}};
  for (int z = 0; z < nz - 1; z++) for (int y = 0; y < ny - 1; y++) for (int x = 0; x < nx - 1; x++) {
    float f[8]; int m = 0; for (int i = 0; i < 8; i++) { f[i] = F[at(x + O[i][0], y + O[i][1], z + O[i][2])]; if (f[i] < 0) m |= 1 << i; }
    if (m == 0 || m == 255) continue;
    V s = v3(0, 0, 0); int k = 0;
    for (auto& e : E) { float a = f[e[0]], b = f[e[1]]; if ((a < 0) == (b < 0)) continue; float t = a / (a - b);
      s = s + v3(O[e[0]][0] + (O[e[1]][0] - O[e[0]][0]) * t, O[e[0]][1] + (O[e[1]][1] - O[e[0]][1]) * t, O[e[0]][2] + (O[e[1]][2] - O[e[0]][2]) * t); k++; }
    s = s * (1.f / k); cell[at(x, y, z)] = vs.size(); vs.push_back(pos(x + s.x, y + s.y, z + s.z));
  }
  gI.clear();
  auto quad = [&](int a, int b, int c2, int d, bool flip) { if (a < 0 || b < 0 || c2 < 0 || d < 0) return;
    if (flip) std::swap(b, d);
    V e1 = vs[a] - vs[c2], e2 = vs[b] - vs[d];
    if (dot(e1, e1) < dot(e2, e2)) gI.insert(gI.end(), {uint32_t(a), uint32_t(b), uint32_t(c2), uint32_t(a), uint32_t(c2), uint32_t(d)});
    else gI.insert(gI.end(), {uint32_t(a), uint32_t(b), uint32_t(d), uint32_t(b), uint32_t(c2), uint32_t(d)}); };
  for (int z = 1; z < nz - 1; z++) for (int y = 1; y < ny - 1; y++) for (int x = 1; x < nx - 1; x++) {
    bool in = F[at(x, y, z)] < 0;
    if (in != (F[at(x + 1, y, z)] < 0)) quad(cell[at(x, y - 1, z - 1)], cell[at(x, y, z - 1)], cell[at(x, y, z)], cell[at(x, y - 1, z)], !in);
    if (in != (F[at(x, y + 1, z)] < 0)) quad(cell[at(x - 1, y, z - 1)], cell[at(x - 1, y, z)], cell[at(x, y, z)], cell[at(x, y, z - 1)], !in);
    if (in != (F[at(x, y, z + 1)] < 0)) quad(cell[at(x - 1, y - 1, z)], cell[at(x, y - 1, z)], cell[at(x, y, z)], cell[at(x - 1, y, z)], !in);
  }
  gV.resize(vs.size() * 3); gN.resize(vs.size() * 3); gId.resize(vs.size());
  int nv = vs.size();
  parallel((nv + 1023) / 1024, 4, [&](int ch) { for (int i = ch * 1024; i < std::min(nv, ch * 1024 + 1024); i++) {
    V p = vs[i], p0 = p;
    for (int it = 0; it < 3; it++) { float d = evalS(G, p, 0); V g = gradS(G, p, h * .25f); p = p - g * d; }
    V dd = p - p0; if (dot(dd, dd) > h * h) p = p0;
    V g = gradS(G, p, h * .35f); int id; evalS(G, p, &id);
    gV[i * 3] = p.x; gV[i * 3 + 1] = p.y; gV[i * 3 + 2] = p.z; gN[i * 3] = g.x; gN[i * 3 + 1] = g.y; gN[i * 3 + 2] = g.z; gId[i] = id; } });
  *ntri = gI.size() / 3; return nv;
}
void sdf_get(float* V_, float* N, uint32_t* I, int* id) { std::copy(gV.begin(), gV.end(), V_); std::copy(gN.begin(), gN.end(), N); std::copy(gI.begin(), gI.end(), I); std::copy(gId.begin(), gId.end(), id); }


// Rasterises triangles in UV space. uv in 0..1, v up; row 0 of the output is the top.
// out_tri: triangle or -1; out_bc: barycentrics of corners 1 and 2.
void raster(int W, int H, const float* uv, const uint32_t* I, int nt, int* out_tri, float* out_bc) {
  std::fill(out_tri, out_tri + W * H, -1);
  for (int pass = 0; pass < 2; pass++)
    for (int i = 0; i < nt; i++) {
      float x[3], y[3];
      for (int k = 0; k < 3; k++) { x[k] = uv[I[i * 3 + k] * 2] * W; y[k] = (1 - uv[I[i * 3 + k] * 2 + 1]) * H; }
      float det = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
      if (std::fabs(det) < 1e-10f) continue;
      float pad = pass ? 1.0f : 0.f;
      int x0 = std::max(0, int(std::floor(std::min({x[0], x[1], x[2]}) - pad))), x1 = std::min(W - 1, int(std::ceil(std::max({x[0], x[1], x[2]}) + pad)));
      int y0 = std::max(0, int(std::floor(std::min({y[0], y[1], y[2]}) - pad))), y1 = std::min(H - 1, int(std::ceil(std::max({y[0], y[1], y[2]}) + pad)));
      float L[3];
      for (int k = 0; k < 3; k++) { int a = (k + 1) % 3, b = (k + 2) % 3; L[k] = std::hypot(x[b] - x[a], y[b] - y[a]); }
      for (int py = y0; py <= y1; py++) for (int px = x0; px <= x1; px++) {
        int o = py * W + px; if (pass && out_tri[o] >= 0) continue;
        float cx = px + .5f - x[0], cy = py + .5f - y[0];
        float b1 = (cx * (y[2] - y[0]) - (x[2] - x[0]) * cy) / det, b2 = ((x[1] - x[0]) * cy - cx * (y[1] - y[0])) / det, b0 = 1 - b1 - b2;
        if (!pass) { if (b0 < -1e-4f || b1 < -1e-4f || b2 < -1e-4f) continue; }
        else {
          float ad = std::fabs(det);
          if (b0 * ad / L[0] < -.75f || b1 * ad / L[1] < -.75f || b2 * ad / L[2] < -.75f) continue;
          b0 = std::max(b0, 0.f); b1 = std::max(b1, 0.f); b2 = std::max(b2, 0.f); float s = b0 + b1 + b2; b1 /= s; b2 /= s;
        }
        out_tri[o] = i; out_bc[o * 2] = b1; out_bc[o * 2 + 1] = b2;
      }
    }
}

struct BakeIn {
  int n;                 // samples
  const int* ltri; const float* lbc;
  const float *lP, *lN; const uint32_t* lI; const int* lG; int lnt;
  const float *hP, *hN; const uint32_t* hI; const int* hG; int hnt;
  const float* hBevel;   // per high triangle: radius of the rounded edge, 0 for none
  const float* hEdge;    // per high triangle: radius over which convexity is measured
  const uint32_t* occ;   // per group: mask of groups that shade it
  const float* cage;     // per group: reach of the search; < 0 means the meshes are the same
  int ngroups;
  float aoDist, cavDist, eps;
  int aoRays, cavRays, edgeRays, bevelRays;
  int plane;             // 0 none, 1 floor y=0, 2 wall z=0, 3 ceiling at planeAt
  float planeAt;
  int threads;
  const float* lCage;   // per low triangle, or null
  const int* lSelf;     // per low triangle: the high triangle it is, or -1
  const int *lM, *hM;   // match ids: a low triangle looks first for high ones of its own id (0: any; negative lM: the nearest hit)
};
struct BakeOut { int* tri; float* bc; float* P; float* N; float* G; float* ao; float* cav; float* edge; float* depth; };

void bake(const BakeIn* in, BakeOut* out) {
  const BakeIn& B = *in;
  BVH bvh; bvh.build(B.hP, B.hI, B.hnt);
  std::vector<V> FN(B.hnt);
  for (int i = 0; i < B.hnt; i++) { V a = ld(B.hP, B.hI[i * 3]); FN[i] = nrm(cross(ld(B.hP, B.hI[i * 3 + 1]) - a, ld(B.hP, B.hI[i * 3 + 2]) - a)); }
  auto interp = [](const float* A, const uint32_t* I, int t, float u, float v) { return ld(A, I[t * 3]) * (1 - u - v) + ld(A, I[t * 3 + 1]) * u + ld(A, I[t * 3 + 2]) * v; };
  auto plane = [&](V o, V d, float tmax) -> float {
    if (!B.plane) return tmax;
    float p = B.plane == 2 ? o.z : o.y, q = B.plane == 2 ? d.z : d.y, at = B.plane == 3 ? B.planeAt : 0, sg = B.plane == 3 ? -1.f : 1.f;
    q *= sg; if (q > -1e-4f) return tmax;
    float t = (at - p) * sg / q; return t > -B.eps * 8 && t < tmax ? std::max(t, 0.f) : tmax;
  };
  const int CH = 512;
  parallel((B.n + CH - 1) / CH, B.threads, [&](int ch) {
    for (int i = ch * CH; i < std::min(B.n, ch * CH + CH); i++) {
      Rng R(i * 2654435761u + 17);
      int lt = B.ltri[i]; float lu = B.lbc[i * 2], lv = B.lbc[i * 2 + 1];
      int g = B.lG[lt];
      V P = interp(B.lP, B.lI, lt, lu, lv), N = nrm(interp(B.lN, B.lI, lt, lu, lv));
      V la = ld(B.lP, B.lI[lt * 3]), LG = nrm(cross(ld(B.lP, B.lI[lt * 3 + 1]) - la, ld(B.lP, B.lI[lt * 3 + 2]) - la));
      int ht = -1; float hu = lu, hv = lv, depth = 0; bool flip = false;
      float cg = B.lCage ? B.lCage[lt] : B.cage[g];
      int mid = B.lM ? B.lM[lt] : 0; bool nearest = mid < 0; if (nearest) mid = -mid; // a light copy of one surface takes the nearest point of it
      auto mine = [&](int id) { return B.hG[id] == g && (!mid || B.hM[id] == mid || B.hM[id] == 0); };
      if (cg < 0) ht = B.lSelf ? B.lSelf[lt] : lt;
      else {
        Hit h; auto same = [&](int id, bool back) { return !back && mine(id) && dot(FN[id], LG) > -0.2f; };
        V o = P + N * cg; bool f1 = false;
        if (nearest) {
          Hit a, b; auto in = [&](int id, bool back) { return !back && mine(id) && dot(FN[id], LG) > -0.2f; };
          auto out = [&](int id, bool back) { return back && mine(id) && dot(FN[id], LG) > -0.2f; };
          float e = cg * 0.002f;
          bool fa = bvh.trace(P + N * e, N * -1, cg, a, in), fb = bvh.trace(P, N, fa ? a.t : cg, b, out);
          if (fb) { h = b; h.t = cg - b.t; f1 = true; } else if (fa) { h = a; h.t = cg + a.t - e; f1 = true; }
        }
        // the outermost surface facing this way, but not one far outside when another lies on the spot
        else f1 = bvh.trace(o, N * -1, cg * 2, h, same);
        if (!nearest && f1 && h.t < cg * 0.5f) {
          Hit h2; if (bvh.trace(P + N * (cg * 0.35f), N * -1, cg * 0.7f, h2, same)) { h = h2; h.t += cg * 0.65f; }
        }
        if (!f1) {
          auto anyf = [&](int id, bool) { return mine(id); };
          if (bvh.trace(P + N * cg, N * -1, cg * 3, h, anyf)) { f1 = true; flip = h.back; }
          else {
            V t, b; frame(N, t, b); float best = 1e30f;
            for (int k = 0; k < 16; k++) {
              float a = k * 2.39996f, z = 1 - 2 * (k + .5f) / 16, r = std::sqrt(1 - z * z);
              V d = t * (r * std::cos(a)) + b * (r * std::sin(a)) + N * z; Hit h2;
              if (bvh.trace(P, d, std::min(best, cg * 2), h2, anyf)) { best = h2.t; h = h2; f1 = true; flip = dot(FN[h2.id], N) < 0; h.t = cg; }
            }
          }
        }
        if (f1) { ht = h.id; hu = h.u; hv = h.v; depth = h.t - cg; }
      }
      V Q = P, M = N, G = LG;
      if (ht >= 0) {
        Q = interp(B.hP, B.hI, ht, hu, hv); M = nrm(interp(B.hN, B.hI, ht, hu, hv)); G = FN[ht];
        if (flip) { M = M * -1; G = G * -1; }
        if (dot(M, G) < 0) M = G;
      }
      uint32_t mask = B.occ[g];
      auto shade = [&](int id, bool) { return (mask >> (B.hG[id] & 31)) & 1u; };
      V t, b; frame(M, t, b);
      V O = Q + G * B.eps + M * (B.eps * .5f);
      float r0 = R.f(), r1 = R.f();
      auto seq = [&](int k, int n, float& u, float& v) { u = (k + R.f()) / n; v = std::fmod(r0 + k * 0.618034f + r1 * 0.1f, 1.f); };

      // rounded edges: average the normals of the surface within a small ball, probed along three axes
      V S = M;
      float br = ht >= 0 ? B.hBevel[ht] : 0;
      if (br > 0 && B.bevelRays > 0) {
        V acc = M * 1.5f;
        auto sameg = [&](int id, bool back) { return B.hG[id] == g && !back; };
        V tg, bg; frame(G, tg, bg);
        for (int k = 0; k < B.bevelRays; k++) {
          int axis = k % 4; V n0 = axis < 2 ? G : axis == 2 ? tg : bg, t0 = axis < 2 ? tg : axis == 2 ? bg : G, b0 = axis < 2 ? bg : axis == 2 ? G : tg;
          if (axis >= 2 && (k / 4) % 2) n0 = n0 * -1;
          float u = (k + R.f()) / B.bevelRays, a = 6.2831853f * std::fmod(r1 + k * 0.618034f, 1.f), rr = br * std::sqrt(u);
          float hh = std::sqrt(std::max(br * br - rr * rr, 0.f));
          V o = Q + t0 * (rr * std::cos(a)) + b0 * (rr * std::sin(a)) + n0 * hh;
          Hit h;
          if (bvh.trace(o, n0 * -1, hh * 2, h, sameg)) {
            V m = nrm(interp(B.hN, B.hI, h.id, h.u, h.v));
            if (dot(m, G) > -0.2f) acc = acc + m * (axis < 2 ? 1.f : 2.f);
          }
        }
        S = nrm(acc);
      }
      // wide occlusion
      float ao = 0;
      for (int k = 0; k < B.aoRays; k++) {
        float u, v; seq(k, B.aoRays, u, v); V d = hemi(M, t, b, u * .98f, v);
        if (dot(d, G) < 0) d = d - G * (2 * dot(d, G));
        Hit h; float tt = bvh.trace(O, d, B.aoDist, h, shade) ? h.t : B.aoDist;
        tt = plane(O, d, tt);
        if (tt < B.aoDist) ao += 1 - std::pow(tt / B.aoDist, 1.5f);
      }
      float cav = 0;
      for (int k = 0; k < B.cavRays; k++) {
        float u, v; seq(k, B.cavRays, u, v); V d = hemi(M, t, b, u * .98f, v);
        if (dot(d, G) < 0) d = d - G * (2 * dot(d, G));
        Hit h; float tt = bvh.trace(O, d, B.cavDist, h, shade) ? h.t : B.cavDist;
        tt = plane(O, d, tt);
        if (tt < B.cavDist) cav += 1 - tt / B.cavDist;
      }
      // convexity: how soon rays sent inward leave the solid again
      float edge = 0; float er = ht >= 0 ? B.hEdge[ht] : 0;
      if (er > 0 && B.edgeRays > 0) {
        V I0 = Q - G * B.eps; auto sameg = [&](int id, bool) { return B.hG[id] == g; };
        V tg, bg; frame(G, tg, bg);
        for (int k = 0; k < B.edgeRays; k++) {
          float u, v; seq(k, B.edgeRays, u, v);
          // mostly grazing, so that thin boards do not read as all edge
          V d = hemi(G * -1, tg, bg, .6f + .39f * u, v); Hit h;
          if (bvh.trace(I0, d, er, h, sameg)) { if (h.back && dot(FN[h.id], G) > -0.5f) edge += 1 - h.t / er; }
        }
        edge /= B.edgeRays;
      }
      out->tri[i] = ht; out->bc[i * 2] = hu; out->bc[i * 2 + 1] = hv;
      out->P[i * 3] = Q.x; out->P[i * 3 + 1] = Q.y; out->P[i * 3 + 2] = Q.z;
      out->N[i * 3] = S.x; out->N[i * 3 + 1] = S.y; out->N[i * 3 + 2] = S.z;
      out->G[i * 3] = M.x; out->G[i * 3 + 1] = M.y; out->G[i * 3 + 2] = M.z;
      out->ao[i] = B.aoRays ? 1 - ao / B.aoRays : 1; out->cav[i] = B.cavRays ? 1 - cav / B.cavRays : 1;
      out->edge[i] = edge; out->depth[i] = depth;
    }
  });
}

// Share of rays from each point that escape; used to find hidden faces.
void visible(const float* P, const uint32_t* I, int nt, const int* G, const uint32_t* occ, int ns, const float* O, const float* D, const int* g, float dist, int rays, int plane, float* out) {
  BVH bvh; bvh.build(P, I, nt);
  parallel((ns + 255) / 256, 4, [&](int ch) {
    for (int i = ch * 256; i < std::min(ns, ch * 256 + 256); i++) {
      Rng R(i + 99); V n = ld(D, i), o = ld(O, i), t, b; frame(n, t, b); uint32_t mask = occ[g[i]]; int esc = 0;
      for (int k = 0; k < rays; k++) {
        V d = hemi(n, t, b, (k + R.f()) / rays * .97f, R.f()); Hit h;
        if (plane == 1 && d.y < 0 && o.y < dist) continue;
        if (!bvh.trace(o, d, dist, h, [&](int id, bool) { return (mask >> (G[id] & 31)) & 1u; }, true)) esc++;
      }
      out[i] = float(esc) / rays;
    }
  });
}

// First hit along each ray.
void cast(const float* P, const uint32_t* I, int nt, int n, const float* O, const float* D, float tmax, float* outT, int* outI) {
  BVH bvh; bvh.build(P, I, nt);
  parallel((n + 1023) / 1024, 4, [&](int ch) {
    for (int i = ch * 1024; i < std::min(n, ch * 1024 + 1024); i++) {
      Hit h; bool f = bvh.trace(ld(O, i), ld(D, i), tmax, h, [](int, bool) { return true; });
      outT[i] = f ? h.t : -1; outI[i] = f ? h.id : -1;
    }
  });
}

int simplify(uint32_t* dst, const uint32_t* I, int ni, const float* P, int nv, const float* A, int na, const float* W, const uint8_t* lock, int target, float err, unsigned opt, float* res) {
  return int(meshopt_simplifyWithAttributes(dst, I, ni, P, nv, 12, A, na * 4, W, na, lock, target, err, opt, res));
}
int simplify_update(uint32_t* I, int ni, float* P, int nv, float* A, int na, const float* W, const uint8_t* lock, int target, float err, unsigned opt, float* res) {
  return int(meshopt_simplifyWithUpdate(I, ni, P, nv, 12, A, na * 4, W, na, lock, target, err, opt, res));
}
int sloppy(uint32_t* dst, const uint32_t* I, int ni, const float* P, int nv, int target, float err) {
  return int(meshopt_simplifySloppy(dst, I, ni, P, nv, 12, nullptr, target, err, nullptr));
}
void cache(uint32_t* dst, const uint32_t* I, int ni, int nv) { meshopt_optimizeVertexCache(dst, I, ni, nv); }
void normals(float* out, const uint32_t* I, int ni, const float* P, int nv, float crease, float smooth) { meshopt_generateNormals(out, I, ni, P, nv, crease, smooth); }
int remesh(float* dst, int maxt, const uint32_t* I, int ni, const float* P, int nv, int res, unsigned opt) { return int(meshopt_remesh(dst, maxt, I, ni, P, nv, 12, res, opt)); }

void fbm(int n, const float* P, float freq, int oct, uint32_t seed, int mode, float* out) {
  parallel((n + 4095) / 4096, 4, [&](int ch) {
    for (int i = ch * 4096; i < std::min(n, ch * 4096 + 4096); i++) {
      float x = P[i * 3] * freq, y = P[i * 3 + 1] * freq, z = P[i * 3 + 2] * freq, a = 1, s = 0, tot = 0;
      for (int o = 0; o < oct; o++) {
        float q = gnoise(x, y, z, seed * 7919 + o);
        if (mode == 1) q = 1 - std::fabs(q) * 2;
        s += q * a; tot += a; a *= .5f;
        float nx = x * 1.6f + z * 1.2f + 3.1f, nz = -x * 1.2f + z * 1.6f + 1.7f; x = nx; z = nz; y = y * 2.03f + 5.3f;
      }
      out[i] = s / tot;
    }
  });
}
// Cellular noise: out[0] distance to nearest, out[1] to second, out[2] cell random.
void cells(int n, const float* P, float freq, uint32_t seed, float* out) {
  parallel((n + 2047) / 2048, 4, [&](int ch) {
    for (int i = ch * 2048; i < std::min(n, ch * 2048 + 2048); i++) {
      float x = P[i * 3] * freq, y = P[i * 3 + 1] * freq, z = P[i * 3 + 2] * freq; int X = int(std::floor(x)), Y = int(std::floor(y)), Z = int(std::floor(z));
      float d1 = 9, d2 = 9; uint32_t id = 0;
      for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
        uint32_t h = hsh(X + a, Y + b, Z + c, seed);
        float dx = X + a + (h & 1023) / 1023.f - x, dy = Y + b + ((h >> 10) & 1023) / 1023.f - y, dz = Z + c + ((h >> 20) & 1023) / 1023.f - z;
        float d = dx * dx + dy * dy + dz * dz;
        if (d < d1) { d2 = d1; d1 = d; id = h; } else if (d < d2) d2 = d;
      }
      out[i * 3] = std::sqrt(d1); out[i * 3 + 1] = std::sqrt(d2); out[i * 3 + 2] = (hsh(id, 1, 2, seed) & 65535) / 65535.f;
    }
  });
}
}
