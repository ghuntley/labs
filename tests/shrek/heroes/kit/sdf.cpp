// Distance-field sculpting kernel for the cast pipeline: primitives, meshing, queries, baking.
// Built on demand by sdf.py: g++ -O3 -fopenmp -shared -fPIC sdf.cpp
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>
#include <algorithm>
#include <unordered_map>
using namespace std;

struct V { float x, y, z; };
static inline V v3(float x, float y, float z) { return {x, y, z}; }
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V norm(V a) { float l = len(a); return l > 1e-20f ? a * (1 / l) : v3(0, 1, 0); }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline V mixv(V a, V b, float t) { return a + (b - a) * t; }
static inline float sstep(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline V ld(const float *p) { return {p[0], p[1], p[2]}; }
static inline void st(float *p, V v) { p[0] = v.x; p[1] = v.y; p[2] = v.z; }

static inline uint32_t hsh(int x, int y, int z) {
  uint32_t h = (uint32_t)x * 0x8da6b343u ^ (uint32_t)y * 0xd8163841u ^ (uint32_t)z * 0xcb1ab31fu;
  h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12; h *= 0x297a2d39u; h ^= h >> 15; return h;
}
static inline float hf(int x, int y, int z) { return (hsh(x, y, z) & 0xffffff) / 16777216.0f; }
static inline float grad(int x, int y, int z, float fx, float fy, float fz) {
  uint32_t h = hsh(x, y, z) & 15;
  float u = h < 8 ? fx : fy, v = h < 4 ? fy : (h == 12 || h == 14 ? fx : fz);
  return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
}
static float gnoise(V p) {
  float X = floorf(p.x), Y = floorf(p.y), Z = floorf(p.z);
  int ix = X, iy = Y, iz = Z; float fx = p.x - X, fy = p.y - Y, fz = p.z - Z;
  float u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  float a = mixf(grad(ix, iy, iz, fx, fy, fz), grad(ix + 1, iy, iz, fx - 1, fy, fz), u);
  float b = mixf(grad(ix, iy + 1, iz, fx, fy - 1, fz), grad(ix + 1, iy + 1, iz, fx - 1, fy - 1, fz), u);
  float c = mixf(grad(ix, iy, iz + 1, fx, fy, fz - 1), grad(ix + 1, iy, iz + 1, fx - 1, fy, fz - 1), u);
  float d = mixf(grad(ix, iy + 1, iz + 1, fx, fy - 1, fz - 1), grad(ix + 1, iy + 1, iz + 1, fx - 1, fy - 1, fz - 1), u);
  return mixf(mixf(a, b, v), mixf(c, d, v), w) * 1.4f;
}
static float fbm(V p, int o) {
  float s = 0, a = 0.5f, n = 0;
  for (int i = 0; i < o; i++) { s += a * gnoise(p); n += a; p = v3(p.y * 1.6f + p.z * 1.2f + 3.1f, p.z * 1.6f - p.x * 1.2f + 1.7f, p.x * 1.6f + p.y * 1.2f + 5.3f); a *= 0.5f; }
  return s / n * 1.5f;
}
static void worley(V p, float &f1, float &f2, float &id) {
  int ix = floorf(p.x), iy = floorf(p.y), iz = floorf(p.z);
  f1 = f2 = 9; id = 0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    uint32_t h = hsh(ix + i, iy + j, iz + k);
    V c = v3(ix + i + (h & 1023) / 1023.f, iy + j + ((h >> 10) & 1023) / 1023.f, iz + k + ((h >> 20) & 1023) / 1023.f);
    float d = len(c - p);
    if (d < f1) { f2 = f1; f1 = d; id = ((h * 2654435761u) >> 16 & 1023) / 1023.f; } else if (d < f2) f2 = d;
  }
}

// ------------------------------------------------------------------ primitives
enum { T_ELL, T_CONE, T_BOX, T_CYL, T_TORUS, T_POLY, T_PLANE, T_LOFT, T_BEGIN, T_END, T_GRID, T_PUSH };
enum { O_UNION, O_SUB, O_INT, O_TAG };
// record: 40 floats
const int REC = 40;
struct Prim {
  int type, op, tag, jump;
  float k, soft;
  V c; float R[9]; float a[12];
  V lo, hi;
};
struct Scene {
  vector<Prim> P; vector<float> D; // shared data: polygons and loft sections
  float U = 1;                      // scene unit (about the size of the object)
  V alo; float cell = 1; int n[3] = {0, 0, 0}; vector<int> start, list; bool acc = false; float lim = 1;
};
static vector<Scene *> S;

static inline V toLocal(const Prim &q, V p) {
  V d = p - q.c;
  return {q.R[0] * d.x + q.R[1] * d.y + q.R[2] * d.z, q.R[3] * d.x + q.R[4] * d.y + q.R[5] * d.z, q.R[6] * d.x + q.R[7] * d.y + q.R[8] * d.z};
}
static inline float sdEll(V p, V r) {
  V a = v3(p.x / r.x, p.y / r.y, p.z / r.z), b = v3(a.x / r.x, a.y / r.y, a.z / r.z);
  float k0 = len(a), k1 = len(b);
  if (k1 < 1e-9f) return -min(r.x, min(r.y, r.z));
  return k0 * (k0 - 1) / k1;
}
static inline float sdEll2(float x, float y, float rx, float ry, float e) {
  float ax = fabsf(x) / rx, ay = fabsf(y) / ry, k0;
  if (e == 2) k0 = sqrtf(ax * ax + ay * ay);
  else k0 = powf(powf(ax, e) + powf(ay, e), 1 / e);
  if (k0 < 1e-6f) return -min(rx, ry);
  // gradient length estimate
  float g;
  if (e == 2) { float bx = ax / rx, by = ay / ry; g = sqrtf(bx * bx + by * by) / k0; }
  else { float gx = powf(ax, e - 1) / rx, gy = powf(ay, e - 1) / ry; g = sqrtf(gx * gx + gy * gy) / powf(k0, e - 1); }
  return (k0 - 1) / max(g, 1e-9f) * (k0 > 1 ? 1.f : 1.f);
}
static float sdPoly2(const float *v, float x, float y, int n) {
  float d = 1e30f, s = 1;
  for (int i = 0, j = n - 1; i < n; j = i, i++) {
    float ex = v[j * 2] - v[i * 2], ey = v[j * 2 + 1] - v[i * 2 + 1], wx = x - v[i * 2], wy = y - v[i * 2 + 1];
    float t = clampf((wx * ex + wy * ey) / max(ex * ex + ey * ey, 1e-20f), 0, 1);
    float bx = wx - ex * t, by = wy - ey * t;
    d = min(d, bx * bx + by * by);
    bool c1 = y >= v[i * 2 + 1], c2 = y < v[j * 2 + 1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * sqrtf(d);
}
// Loft section: c3, X3, Z3, rx, rzf, rzb, e = 13 floats. Each span is a swept ellipse; spans are united.
const int LS = 13;
static inline float k3(float x, float y, float z, float e) {
  if (e == 2) return sqrtf(x * x + y * y + z * z);
  return powf(powf(fabsf(x), e) + powf(fabsf(y), e) + powf(fabsf(z), e), 1 / e);
}
static float sdLoft(const Scene &sc, const Prim &q, V w) {
  const float *L = &sc.D[(int)q.a[0]]; int n = (int)q.a[1];
  float best = 1e30f;
  for (int i = 0; i < n - 1; i++) {
    const float *A = L + i * LS, *B = A + LS;
    V a = ld(A), b = ld(B), ab = b - a; float l2 = max(dot(ab, ab), 1e-20f), il = 1 / sqrtf(l2); V T = ab * il;
    float t = dot(w - a, ab) / l2;
    float rm = max(max(max(A[9], A[10]), max(A[11], B[9])), max(B[10], B[11])) * max(1.f, max(q.a[2], q.a[3]));
    float tc = clampf(t, 0, 1);
    float dl = len(w - (a + ab * tc)); if (dl - rm > best) continue;
    // interior joints are shared mitre planes, so neighbouring spans meet without bulges
    float s1 = dot(w - a, i > 0 ? norm(norm(a - ld(A - LS)) + T) : T), s2 = dot(w - b, i < n - 2 ? norm(T + norm(ld(B + LS) - b)) : T);
    bool before = i > 0 && s1 < 0, after = i < n - 2 && s2 > 0;
    tc = clampf(s1 / max(s1 - s2, 1e-9f), 0, 1);
    V X = norm(mixv(ld(A + 3), ld(B + 3), tc)), Z = norm(mixv(ld(A + 6), ld(B + 6), tc));
    V c = a + ab * tc, d = w - c;
    float rx = mixf(A[9], B[9], tc), e = mixf(A[12], B[12], tc);
    float x = dot(d, X), z = dot(d, Z), rf = mixf(A[10], B[10], tc), rb = mixf(A[11], B[11], tc), rz = mixf(rb, rf, sstep(-0.35f, 0.35f, z / (0.5f * (rf + rb))));
    // slope correction for tapering spans
    float slope = (max(B[9], B[10]) - max(A[9], A[10])) * il, corr = 1 / sqrtf(1 + slope * slope);
    float res;
    bool endc = (i == 0 && t < 0) || (i == n - 2 && t > 1);
    if (endc) {
      float o = fabsf(dot(d, T)), cap = t < 0 ? q.a[2] : q.a[3], rc = min(rx, rz) * cap;
      if (rc < 1e-3f * rm) { float d2 = sdEll2(x, z, rx, rz, e); res = d2 > 0 ? sqrtf(d2 * d2 + o * o) : o; }
      else {
        float k0 = k3(x / rx, o / rc, z / rz, e);
        float g = len(v3(x / (rx * rx), o / (rc * rc), z / (rz * rz))) / max(k0, 1e-9f);
        res = (k0 - 1) / max(g, 1e-9f);
      }
    } else if (before || after) {
      // outside this span's slab: only matters far from the surface on the outer side of a bend
      float o = fabsf(dot(d, T)); float d2 = sdEll2(x, z, rx, rz, e);
      if (d2 <= 0) continue;
      res = sqrtf(d2 * d2 + o * o);
    } else res = sdEll2(x, z, rx, rz, e) * corr;
    best = min(best, res);
  }
  return best;
}

// Sampled distance grid: a0 offset, a1 cell, a2..4 dims; local origin at c.
static float sdGrid(const Scene &sc, const Prim &q, V p) {
  const float *G = &sc.D[(int)q.a[0]]; float h = q.a[1]; int nx = q.a[2], ny = q.a[3], nz = q.a[4];
  float x = p.x / h, y = p.y / h, z = p.z / h;
  float cx = clampf(x, 0, nx - 1.001f), cy = clampf(y, 0, ny - 1.001f), cz = clampf(z, 0, nz - 1.001f);
  int i = cx, j = cy, k = cz; float fx = cx - i, fy = cy - j, fz = cz - k;
  const float *g = G + ((size_t)i * ny + j) * nz + k; size_t sx = (size_t)ny * nz;
  float d = mixf(mixf(mixf(g[0], g[1], fz), mixf(g[nz], g[nz + 1], fz), fy), mixf(mixf(g[sx], g[sx + 1], fz), mixf(g[sx + nz], g[sx + nz + 1], fz), fy), fx);
  float o = len(v3(x - cx, y - cy, z - cz)) * h;
  return o > 0 ? max(d, 0.f) + o : d;
}
static float primD(const Scene &sc, const Prim &q, V w) {
  const float *a = q.a;
  if (q.type == T_GRID) return sdGrid(sc, q, toLocal(q, w));
  if (q.type == T_LOFT) return sdLoft(sc, q, w);
  V p = toLocal(q, w);
  switch (q.type) {
    case T_ELL: {
      // a0..2 radii, a3 back z radius, a4 superellipse exponent, a5 taper (x scale change along y), a6 lower y radius
      float rz = a[2] == a[3] ? a[2] : mixf(a[3], a[2], sstep(-0.3f, 0.3f, p.z / (0.5f * (a[2] + a[3])))), ry = a[1] == a[6] ? a[1] : mixf(a[6], a[1], sstep(-0.3f, 0.3f, p.y / (0.5f * (a[1] + a[6])))), rx = a[0];
      if (a[5] != 0) { float s = max(0.2f, 1 + a[5] * clampf(p.y / ry, -1, 1)); rx *= s; rz *= 1 + (s - 1) * a[7]; }
      if (a[4] == 2) return sdEll(p, v3(rx, ry, rz));
      float e = a[4]; V u = v3(fabsf(p.x) / rx, fabsf(p.y) / ry, fabsf(p.z) / rz);
      float k0 = powf(powf(u.x, e) + powf(u.y, e) + powf(u.z, e), 1 / e);
      if (k0 < 1e-6f) return -min(rx, min(ry, rz));
      V g = v3(powf(u.x, e - 1) / rx, powf(u.y, e - 1) / ry, powf(u.z, e - 1) / rz);
      return (k0 - 1) * powf(k0, e - 1) / max(len(g), 1e-9f);
    }
    case T_CONE: { // along y 0..L, r1 r2, sx sz, bulge, bulge pos
      float L = a[0], r1 = a[1], r2 = a[2], sx = a[3], sz = a[4];
      V s = v3(p.x / sx, p.y, p.z / sz);
      float t = clampf(s.y / L, 0, 1);
      float r = mixf(r1, r2, t);
      if (a[5] != 0) r += a[5] * sinf(3.14159265f * powf(t, a[6]));
      return (len(v3(s.x, s.y - t * L, s.z)) - r) * min(sx, sz);
    }
    case T_BOX: {
      V d = v3(fabsf(p.x) - a[0] + a[3], fabsf(p.y) - a[1] + a[3], fabsf(p.z) - a[2] + a[3]);
      return len(v3(max(d.x, 0.f), max(d.y, 0.f), max(d.z, 0.f))) + min(max(d.x, max(d.y, d.z)), 0.f) - a[3];
    }
    case T_CYL: {
      float t = clampf((p.y + a[1]) / (2 * a[1]), 0, 1), r = mixf(a[0], a[3], t);
      float dx = sqrtf(p.x * p.x + p.z * p.z) - r + a[2], dy = fabsf(p.y) - a[1] + a[2];
      return min(max(dx, dy), 0.f) + sqrtf(max(dx, 0.f) * max(dx, 0.f) + max(dy, 0.f) * max(dy, 0.f)) - a[2];
    }
    case T_TORUS: {
      float l = sqrtf(p.x * p.x + p.z * p.z * a[3] * a[3]) - a[0];
      return sqrtf(l * l + p.y * p.y * a[2] * a[2]) - a[1];
    }
    case T_POLY: { // xy outline extruded along z; a2 half thickness, a3 bevel, a4 pillow width, a5 bend (curvature in x)
      float z = p.z + a[5] * p.x * p.x;
      float d2 = sdPoly2(&sc.D[(int)a[0]], p.x, p.y, (int)a[1]);
      if (a[4] > 0) { // pillow: thickness grows inward
        float u = clampf(-d2 / a[4], 0, 1), th = a[2] * sqrtf(max(0.f, 1 - (1 - u) * (1 - u)));
        float dz = fabsf(z) - th;
        if (d2 > 0) return sqrtf(d2 * d2 + z * z) - a[3];
        return max(d2, dz * 0.8f) - a[3];
      }
      float r = a[3], ex = d2 + r, ez = fabsf(z) - a[2] + r;
      return min(max(ex, ez), 0.f) + sqrtf(max(ex, 0.f) * max(ex, 0.f) + max(ez, 0.f) * max(ez, 0.f)) - r;
    }
    case T_PLANE: return p.y;
  }
  return 1e9f;
}
static inline float smin(float a, float b, float k) {
  if (k <= 0 || fabsf(a - b) >= k) return min(a, b);
  float h = clampf(0.5f + 0.5f * (b - a) / k, 0, 1);
  return mixf(b, a, h) - k * h * (1 - h);
}
static inline float boxD(const Prim &q, V p) {
  float dx = max(max(q.lo.x - p.x, p.x - q.hi.x), 0.f), dy = max(max(q.lo.y - p.y, p.y - q.hi.y), 0.f), dz = max(max(q.lo.z - p.z, p.z - q.hi.z), 0.f);
  return max(dx, max(dy, dz));
}
static float displace(const Prim &E, V p, float e) {
  const float *a = E.a; // 0 shell, 1 inset, 2 grow, 3 amp, 4 freq, 5 kind, 6..8 stretch
  if (a[0] > 0) e = fabsf(e + a[1]) - a[0];
  e -= a[2];
  if (a[3] > 0 && fabsf(e) < a[3] * 4 + E.k) {
    V q = v3(p.x * a[6], p.y * a[7], p.z * a[8]) * a[4];
    switch ((int)a[5]) {
      case 0: e += a[3] * fbm(q, 3); break;
      case 1: { float f1, f2, id; worley(q, f1, f2, id); e += a[3] * (f1 - 0.5f) * 1.5f; break; }          // lumps
      case 2: e += a[3] * (fabsf(fbm(q, 2)) * 2 - 0.6f); break;                                         // creases
      case 3: e += a[3] * sinf(q.x + q.z * 0.6f + fbm(q * 0.35f, 2) * 5) * (0.6f + 0.5f * gnoise(q * 0.3f)); break; // folds
      case 4: e += a[3] * sinf(q.y + fbm(q * 0.4f, 2) * 5); break;                                       // rings
    }
  }
  return e;
}
static float evalR(const Scene &sc, int i0, int i1, V p, float lim, const int *L) {
  float d = 1e9f;
  for (int ii = i0; ii < i1; ii++) {
    int i = L ? L[ii] : ii;
    const Prim &q = sc.P[i];
    const Prim &E = q.type == T_BEGIN ? sc.P[q.jump] : q;
    int op = E.op; float k = E.k, e;
    if (q.type == T_PUSH) {
      // soft brush: moves the surface out (or in) inside an ellipsoid
      V l = toLocal(q, p); float r2 = (l.x * l.x) / (q.a[0] * q.a[0]) + (l.y * l.y) / (q.a[1] * q.a[1]) + (l.z * l.z) / (q.a[2] * q.a[2]);
      if (r2 < 1) { float f = 1 - r2; d -= q.a[3] * f * f * (q.a[4] > 0 ? f : 1); }
      continue;
    }
    if (op == O_TAG) { if (q.type == T_BEGIN && !L) ii = q.jump; continue; }
    if (op != O_INT) {
      float bd = boxD(q, p), reach = (op == O_UNION ? min(d, lim) : lim) + k;
      if (bd > reach) { if (q.type == T_BEGIN && !L) ii = q.jump; continue; }
    }
    if (q.type == T_BEGIN) { e = displace(E, p, evalR(sc, i + 1, q.jump, p, lim + k + fabsf(E.a[2]) + E.a[0] + fabsf(E.a[1]) + E.a[3] * 2, nullptr)); if (!L) ii = q.jump; }
    else e = primD(sc, q, p);
    if (op == O_UNION) d = smin(d, e, k);
    else if (op == O_SUB) d = -smin(-d, e, k);
    else d = -smin(-d, -e, k);
  }
  return d;
}
static inline float D(const Scene &sc, V p, float lim) {
  if (sc.acc && lim <= sc.lim) {
    int x = (int)floorf((p.x - sc.alo.x) / sc.cell), y = (int)floorf((p.y - sc.alo.y) / sc.cell), z = (int)floorf((p.z - sc.alo.z) / sc.cell);
    if (x >= 0 && y >= 0 && z >= 0 && x < sc.n[0] && y < sc.n[1] && z < sc.n[2]) {
      int c = (x * sc.n[1] + y) * sc.n[2] + z;
      return min(evalR(sc, sc.start[c], sc.start[c + 1], p, lim, sc.list.data()), lim);
    }
    return lim;
  }
  return min(evalR(sc, 0, sc.P.size(), p, lim, nullptr), lim);
}
static V N(const Scene &sc, V p, float e) {
  float l = e * 20;
  V a = v3(1, -1, -1), b = v3(-1, -1, 1), c = v3(-1, 1, -1), d = v3(1, 1, 1);
  return norm(a * D(sc, p + a * e, l) + b * D(sc, p + b * e, l) + c * D(sc, p + c * e, l) + d * D(sc, p + d * e, l));
}
static void buildAccel(Scene &sc) {
  sc.acc = false;
  V lo = v3(1e9, 1e9, 1e9), hi = v3(-1e9, -1e9, -1e9); vector<int> top;
  for (int i = 0; i < (int)sc.P.size(); i++) {
    const Prim &q = sc.P[i]; const Prim &E = q.type == T_BEGIN ? sc.P[q.jump] : q;
    if (E.op != O_TAG) top.push_back(i);
    if (E.op == O_UNION) { lo = v3(min(lo.x, q.lo.x), min(lo.y, q.lo.y), min(lo.z, q.lo.z)); hi = v3(max(hi.x, q.hi.x), max(hi.y, q.hi.y), max(hi.z, q.hi.z)); }
    if (q.type == T_BEGIN) i = q.jump;
  }
  if (top.size() < 10) return;
  sc.lim = sc.U * 0.12f;
  float pad = sc.lim * 1.5f; lo = lo - v3(pad, pad, pad); hi = hi + v3(pad, pad, pad);
  V e = hi - lo; float cell = max(e.x, max(e.y, e.z)) / 32.f;
  sc.alo = lo; sc.cell = cell; sc.n[0] = ceilf(e.x / cell); sc.n[1] = ceilf(e.y / cell); sc.n[2] = ceilf(e.z / cell);
  int NN = sc.n[0] * sc.n[1] * sc.n[2];
  vector<vector<int>> cells(NN);
  for (int i : top) {
    const Prim &q = sc.P[i]; const Prim &E = q.type == T_BEGIN ? sc.P[q.jump] : q;
    float m = sc.lim + E.k + sc.U * 0.01f;
    float l3[3] = {q.lo.x - lo.x, q.lo.y - lo.y, q.lo.z - lo.z}, h3[3] = {q.hi.x - lo.x, q.hi.y - lo.y, q.hi.z - lo.z};
    int a[3], b[3];
    for (int c = 0; c < 3; c++) {
      if (E.op == O_INT) { a[c] = 0; b[c] = sc.n[c] - 1; continue; }
      a[c] = max(0, (int)floorf((l3[c] - m) / cell)); b[c] = min(sc.n[c] - 1, (int)floorf((h3[c] + m) / cell));
    }
    for (int x = a[0]; x <= b[0]; x++) for (int y = a[1]; y <= b[1]; y++) for (int z = a[2]; z <= b[2]; z++) cells[(x * sc.n[1] + y) * sc.n[2] + z].push_back(i);
  }
  sc.start.assign(NN + 1, 0); sc.list.clear();
  for (int c = 0; c < NN; c++) { sc.start[c] = sc.list.size(); sc.list.insert(sc.list.end(), cells[c].begin(), cells[c].end()); }
  sc.start[NN] = sc.list.size(); sc.acc = true;
}

static vector<float> MV; static vector<int> MF;

static float aoAt(const Scene &sc, V p, V n, float R, float eps) {
  V ta = norm(cross(n, fabsf(n.y) < 0.9f ? v3(0, 1, 0) : v3(1, 0, 0))), tb = cross(n, ta);
  V pa = p + n * (eps * 2);
  float occ = 0, ws = 0;
  for (int i = 0; i < 9; i++) {
    float an = i * 2.39996f, r = i == 0 ? 0 : 0.35f + 0.6f * (i / 8.f);
    V dir = norm(n * (1.0f - r * 0.5f) + (ta * cosf(an) + tb * sinf(an)) * r);
    float o = 0;
    for (int j = 0; j < 4; j++) {
      float h = R * (0.06f + 0.94f * (j * j + j) / 12.f);
      float d = D(sc, pa + dir * h, h * 1.2f);
      float expect = h * dot(dir, n);
      o = max(o, clampf(1 - d / expect, 0, 1) * (1 - j * 0.15f));
    }
    occ += o; ws += 1;
  }
  return 1 - occ / ws;
}

extern "C" {
int scene_new(const float *prims, int n, const float *data, int nd, float U) {
  Scene *sc = new Scene; sc->U = U; sc->P.resize(n); sc->D.assign(data, data + nd);
  for (int i = 0; i < n; i++) {
    const float *f = prims + i * REC; Prim &q = sc->P[i];
    q.type = f[0]; q.op = f[1]; q.tag = f[2]; q.jump = f[3]; q.k = f[4]; q.soft = f[5];
    q.c = ld(f + 6); memcpy(q.R, f + 9, 36); memcpy(q.a, f + 18, 48); q.lo = ld(f + 30); q.hi = ld(f + 33);
  }
  buildAccel(*sc);
  for (size_t i = 0; i < S.size(); i++) if (!S[i]) { S[i] = sc; return i; }
  S.push_back(sc); return S.size() - 1;
}
void scene_free(int s) { delete S[s]; S[s] = nullptr; }

void eval(int s, const float *p, int n, float lim, float *o) {
  const Scene &sc = *S[s];
#pragma omp parallel for schedule(static) if (n > 2000)
  for (int i = 0; i < n; i++) o[i] = D(sc, ld(p + i * 3), lim);
}
void normals(int s, const float *p, int n, float e, float *o) {
  const Scene &sc = *S[s];
#pragma omp parallel for if (n > 1000)
  for (int i = 0; i < n; i++) st(o + i * 3, N(sc, ld(p + i * 3), e));
}
void project(int s, float *p, int n, float off, float e, int it, float maxstep) {
  const Scene &sc = *S[s];
#pragma omp parallel for if (n > 1000)
  for (int i = 0; i < n; i++) {
    V q = ld(p + i * 3);
    for (int j = 0; j < it; j++) {
      float d = D(sc, q, maxstep * 4 + fabsf(off)) - off;
      if (fabsf(d) < e * 0.02f) break;
      q = q - N(sc, q, e) * clampf(d, -maxstep, maxstep);
    }
    st(p + i * 3, q);
  }
}
// March each ray to the first crossing. mode 0: from outside inward; 1: from inside outward; 2: last exit (outermost) scanning back from far.
void rays(int s, const float *o, const float *d, int n, float far, float step, int mode, float *out) {
  const Scene &sc = *S[s];
#pragma omp parallel for schedule(dynamic, 64) if (n > 500)
  for (int i = 0; i < n; i++) {
    V O = ld(o + i * 3), Dr = ld(d + i * 3); float res = -1;
    if (mode == 2) {
      float t = far, prev = D(sc, O + Dr * t, far);
      while (t > 0) {
        float tn = max(0.f, t - max(prev * 0.8f, step));
        float e = D(sc, O + Dr * tn, far);
        if (e < 0) { float a = tn, b = t; for (int k = 0; k < 18; k++) { float m = (a + b) / 2; if (D(sc, O + Dr * m, far) < 0) a = m; else b = m; } res = (a + b) / 2; break; }
        t = tn; prev = e;
      }
    } else {
      float sg = mode == 0 ? 1 : -1, t = 0, prev = D(sc, O, far) * sg;
      if (prev < 0) res = 0;
      else while (t < far) {
        float tn = t + max(prev * 0.8f, step);
        float e = D(sc, O + Dr * tn, far) * sg;
        if (e < 0) { float a = t, b = tn; for (int k = 0; k < 18; k++) { float m = (a + b) / 2; if (D(sc, O + Dr * m, far) * sg < 0) b = m; else a = m; } res = (a + b) / 2; break; }
        t = tn; prev = e;
      }
    }
    out[i] = res;
  }
}
// Soft membership of each tag.
void tags(int s, const float *p, int n, int nt, float soft, float *out) {
  const Scene &sc = *S[s];
  vector<int> ids; for (int i = 0; i < (int)sc.P.size(); i++) { const Prim &q = sc.P[i]; if (q.tag >= 0 && q.tag < nt && (q.type < T_PLANE + 2 || q.type == T_GRID) && q.type != T_PLANE && (q.op == O_UNION || q.op == O_TAG)) ids.push_back(i); }
#pragma omp parallel for if (n > 1000)
  for (int i = 0; i < n; i++) {
    V q = ld(p + i * 3); float *w = out + (size_t)i * nt;
    for (int b = 0; b < nt; b++) w[b] = 1e9f;
    for (int id : ids) { const Prim &P = sc.P[id]; if (boxD(P, q) > w[P.tag]) continue; float d = primD(sc, P, q); w[P.tag] = min(w[P.tag], d); }
    float mn = 1e9f; for (int b = 0; b < nt; b++) { w[b] = max(w[b], -soft); mn = min(mn, w[b]); }
    float sum = 0; for (int b = 0; b < nt; b++) { w[b] = expf(-(w[b] - mn) / soft); if (w[b] < 0.01f) w[b] = 0; sum += w[b]; }
    for (int b = 0; b < nt; b++) w[b] /= max(sum, 1e-9f);
  }
}
void ao(int s, const float *p, const float *n, int cnt, float R, float eps, float *o) {
  const Scene &sc = *S[s];
#pragma omp parallel for schedule(dynamic, 256)
  for (int i = 0; i < cnt; i++) o[i] = aoAt(sc, ld(p + i * 3), ld(n + i * 3), R, eps);
}
// curvature: >0 convex, <0 concave
void curv(int s, const float *p, const float *n, int cnt, float r, float *o) {
  const Scene &sc = *S[s];
#pragma omp parallel for
  for (int i = 0; i < cnt; i++) {
    V q = ld(p + i * 3), nn = ld(n + i * 3);
    V ta = norm(cross(nn, fabsf(nn.y) < 0.9f ? v3(0, 1, 0) : v3(1, 0, 0))), tb = cross(nn, ta);
    float acc = 0;
    for (int k = 0; k < 6; k++) { float an = k * 1.0472f; V dir = ta * cosf(an) + tb * sinf(an); acc += D(sc, q + dir * r, r * 2); }
    o[i] = acc / 6 / r;
  }
}
void thickness(int s, const float *p, const float *n, int cnt, float far, float *o) {
  const Scene &sc = *S[s];
#pragma omp parallel for
  for (int i = 0; i < cnt; i++) {
    V q = ld(p + i * 3), nn = ld(n + i * 3); float t = far * 0.02f;
    for (int k = 0; k < 40 && t < far; k++) { float d = -D(sc, q - nn * t, far); if (d < 0) break; t += max(d, far * 0.02f); }
    o[i] = min(t, far);
  }
}
void noise(const float *p, int n, int oct, float *o) {
#pragma omp parallel for if (n > 4000)
  for (int i = 0; i < n; i++) o[i] = oct <= 1 ? gnoise(ld(p + i * 3)) : fbm(ld(p + i * 3), oct);
}
void cells(const float *p, int n, float *o) {
#pragma omp parallel for if (n > 2000)
  for (int i = 0; i < n; i++) worley(ld(p + i * 3), o[i * 3], o[i * 3 + 1], o[i * 3 + 2]);
}

// Surface nets over a sparse evaluation of the grid.
void mesh(int s, float ox, float oy, float oz, float h, int nx, int ny, int nz, int *counts) {
  const Scene &sc = *S[s];
  vector<float> g((size_t)nx * ny * nz);
  auto I = [&](int i, int j, int k) { return ((size_t)i * ny + j) * nz + k; };
  const int B = 6; int bx = (nx + B - 1) / B, by = (ny + B - 1) / B, bz = (nz + B - 1) / B;
  float rad = B * h * 0.9f, lim = rad * 3;
#pragma omp parallel for schedule(dynamic)
  for (int b = 0; b < bx * by * bz; b++) {
    int i0 = (b / (by * bz)) * B, j0 = ((b / bz) % by) * B, k0 = (b % bz) * B;
    float dc = D(sc, v3(ox + (i0 + B * 0.5f) * h, oy + (j0 + B * 0.5f) * h, oz + (k0 + B * 0.5f) * h), lim);
    bool skip = fabsf(dc) > rad * 2.0f;
    for (int i = i0; i < min(nx, i0 + B); i++) for (int j = j0; j < min(ny, j0 + B); j++) for (int k = k0; k < min(nz, k0 + B); k++) {
      float v = skip ? dc : D(sc, v3(ox + i * h, oy + j * h, oz + k * h), lim);
      if (i == 0 || j == 0 || k == 0 || i == nx - 1 || j == ny - 1 || k == nz - 1) v = max(v, h * 0.5f);
      g[I(i, j, k)] = v;
    }
  }
  MV.clear(); MF.clear();
  unordered_map<size_t, int> vid; vid.reserve(1 << 16);
  static const int E[12][2] = {{0, 1}, {2, 3}, {4, 5}, {6, 7}, {0, 2}, {1, 3}, {4, 6}, {5, 7}, {0, 4}, {1, 5}, {2, 6}, {3, 7}};
  for (int i = 0; i < nx - 1; i++) for (int j = 0; j < ny - 1; j++) for (int k = 0; k < nz - 1; k++) {
    float c[8]; int m = 0;
    for (int q = 0; q < 8; q++) { c[q] = g[I(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q; }
    if (m == 0 || m == 255) continue;
    V acc = v3(0, 0, 0); int cnt = 0;
    for (auto &e : E) {
      int a = e[0], b = e[1]; if ((c[a] < 0) == (c[b] < 0)) continue;
      float t = c[a] / (c[a] - c[b]);
      acc = acc + mixv(v3(a & 1, (a >> 1) & 1, a >> 2), v3(b & 1, (b >> 1) & 1, b >> 2), t); cnt++;
    }
    acc = acc * (1.f / cnt);
    vid[I(i, j, k)] = MV.size() / 3;
    MV.push_back(ox + (i + acc.x) * h); MV.push_back(oy + (j + acc.y) * h); MV.push_back(oz + (k + acc.z) * h);
  }
  auto quad = [&](int a, int b, int c, int d, bool flip) {
    if (flip) swap(b, d);
    V A = ld(&MV[a * 3]), Bq = ld(&MV[b * 3]), C = ld(&MV[c * 3]), Dq = ld(&MV[d * 3]);
    if (len(A - C) < len(Bq - Dq)) MF.insert(MF.end(), {a, b, c, a, c, d}); else MF.insert(MF.end(), {a, b, d, b, c, d});
  };
  for (auto &kv : vid) {
    size_t id = kv.first; int k = id % nz, j = (id / nz) % ny, i = id / ((size_t)nz * ny);
    bool in = g[id] < 0;
    if (j > 0 && k > 0 && in != (g[I(i + 1, j, k)] < 0)) quad(kv.second, vid[I(i, j - 1, k)], vid[I(i, j - 1, k - 1)], vid[I(i, j, k - 1)], !in);
    if (i > 0 && k > 0 && in != (g[I(i, j + 1, k)] < 0)) quad(kv.second, vid[I(i, j, k - 1)], vid[I(i - 1, j, k - 1)], vid[I(i - 1, j, k)], !in);
    if (i > 0 && j > 0 && in != (g[I(i, j, k + 1)] < 0)) quad(kv.second, vid[I(i - 1, j, k)], vid[I(i - 1, j - 1, k)], vid[I(i, j - 1, k)], !in);
  }
  counts[0] = MV.size() / 3; counts[1] = MF.size() / 3;
}
void mesh_get(float *v, int *f) { memcpy(v, MV.data(), MV.size() * 4); memcpy(f, MF.data(), MF.size() * 4); }

static float triDist(V p, V a, V b, V c, V &cp) {
  V ab = b - a, ac = c - a, ap = p - a;
  float d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) { cp = a; return len(p - cp); }
  V bp = p - b; float d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) { cp = b; return len(p - cp); }
  float vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { cp = a + ab * (d1 / (d1 - d3)); return len(p - cp); }
  V cq = p - c; float d5 = dot(ab, cq), d6 = dot(ac, cq);
  if (d6 >= 0 && d5 <= d6) { cp = c; return len(p - cp); }
  float vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { cp = a + ac * (d2 / (d2 - d6)); return len(p - cp); }
  float va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { cp = b + (c - b) * ((d4 - d3) / ((d4 - d3) + (d5 - d6))); return len(p - cp); }
  float den = 1 / (va + vb + vc); cp = a + ab * (vb * den) + ac * (vc * den); return len(p - cp);
}
// Signed distance grid of a closed mesh. Narrow band exact, the rest filled by sweeping.
void meshgrid(const float *P, const float *Nn, const int *T, int nt, float ox, float oy, float oz, float h, int nx, int ny, int nz, float *out) {
  size_t NN = (size_t)nx * ny * nz; auto I = [&](int i, int j, int k) { return ((size_t)i * ny + j) * nz + k; };
  vector<float> dist(NN, 1e9f); vector<int> who(NN, -1); vector<V> cpv(NN);
  V O = v3(ox, oy, oz);
  for (int t = 0; t < nt; t++) {
    V a = ld(P + T[t * 3] * 3), b = ld(P + T[t * 3 + 1] * 3), c = ld(P + T[t * 3 + 2] * 3);
    int lo[3], hi[3]; float A[3] = {a.x, a.y, a.z}, B[3] = {b.x, b.y, b.z}, C[3] = {c.x, c.y, c.z}, o[3] = {ox, oy, oz}; int n[3] = {nx, ny, nz};
    for (int k = 0; k < 3; k++) { lo[k] = max(0, (int)floorf((min({A[k], B[k], C[k]}) - o[k]) / h) - 2); hi[k] = min(n[k] - 1, (int)ceilf((max({A[k], B[k], C[k]}) - o[k]) / h) + 2); }
    for (int i = lo[0]; i <= hi[0]; i++) for (int j = lo[1]; j <= hi[1]; j++) for (int k = lo[2]; k <= hi[2]; k++) {
      V cp; float d = triDist(O + v3(i * h, j * h, k * h), a, b, c, cp); size_t id = I(i, j, k);
      if (d < dist[id]) { dist[id] = d; who[id] = t; cpv[id] = cp; }
    }
  }
  for (int pass = 0; pass < 2; pass++) for (int dir = 0; dir < 8; dir++) {
    int di = dir & 1 ? -1 : 1, dj = dir & 2 ? -1 : 1, dk = dir & 4 ? -1 : 1;
    for (int ii = 0; ii < nx; ii++) for (int jj = 0; jj < ny; jj++) for (int kk = 0; kk < nz; kk++) {
      int i = di > 0 ? ii : nx - 1 - ii, j = dj > 0 ? jj : ny - 1 - jj, k = dk > 0 ? kk : nz - 1 - kk; size_t id = I(i, j, k);
      V p = O + v3(i * h, j * h, k * h);
      int nb[3][3] = {{i - di, j, k}, {i, j - dj, k}, {i, j, k - dk}};
      for (auto &q : nb) {
        if (q[0] < 0 || q[1] < 0 || q[2] < 0 || q[0] >= nx || q[1] >= ny || q[2] >= nz) continue;
        size_t o = I(q[0], q[1], q[2]); if (who[o] < 0 || who[o] == who[id]) continue;
        float d = len(p - cpv[o]);
        if (d < dist[id] + h) { int t = who[o]; V cp; d = triDist(p, ld(P + T[t * 3] * 3), ld(P + T[t * 3 + 1] * 3), ld(P + T[t * 3 + 2] * 3), cp); if (d < dist[id]) { dist[id] = d; who[id] = t; cpv[id] = cp; } }
      }
    }
  }
  // sign by ray parity along three axes (majority), robust for closed meshes
  vector<uint8_t> votes(NN, 0);
  for (int ax = 0; ax < 3; ax++) {
    int u = (ax + 1) % 3, w = (ax + 2) % 3, n[3] = {nx, ny, nz}; float o[3] = {ox, oy, oz};
    vector<vector<float>> hits((size_t)n[u] * n[w]);
    for (int t = 0; t < nt; t++) {
      const float *A = P + T[t * 3] * 3, *B = P + T[t * 3 + 1] * 3, *C = P + T[t * 3 + 2] * 3;
      int u0 = max(0, (int)floorf((min({A[u], B[u], C[u]}) - o[u]) / h)), u1 = min(n[u] - 1, (int)ceilf((max({A[u], B[u], C[u]}) - o[u]) / h));
      int w0 = max(0, (int)floorf((min({A[w], B[w], C[w]}) - o[w]) / h)), w1 = min(n[w] - 1, (int)ceilf((max({A[w], B[w], C[w]}) - o[w]) / h));
      double ar = (double)(B[u] - A[u]) * (C[w] - A[w]) - (double)(C[u] - A[u]) * (B[w] - A[w]); if (fabs(ar) < 1e-20) continue;
      for (int a = u0; a <= u1; a++) for (int b = w0; b <= w1; b++) {
        double pu = o[u] + a * (double)h + h * 0.00137, pw = o[w] + b * (double)h + h * 0.00211;
        double l1 = ((pu - A[u]) * (C[w] - A[w]) - (C[u] - A[u]) * (pw - A[w])) / ar, l2 = ((B[u] - A[u]) * (pw - A[w]) - (pu - A[u]) * (B[w] - A[w])) / ar;
        if (l1 < 0 || l2 < 0 || l1 + l2 >= 1) continue;
        hits[(size_t)a * n[w] + b].push_back(A[ax] + l1 * (B[ax] - A[ax]) + l2 * (C[ax] - A[ax]));
      }
    }
    for (int a = 0; a < n[u]; a++) for (int b = 0; b < n[w]; b++) {
      auto &H = hits[(size_t)a * n[w] + b]; if (H.size() < 2) continue; sort(H.begin(), H.end());
      for (size_t m = 0; m + 1 < H.size(); m += 2) for (int s = max(0, (int)ceilf((H[m] - o[ax]) / h)); s < n[ax] && o[ax] + s * h < H[m + 1]; s++) { int q[3]; q[ax] = s; q[u] = a; q[w] = b; votes[I(q[0], q[1], q[2])]++; }
    }
  }
  for (size_t i = 0; i < NN; i++) out[i] = votes[i] >= 2 ? -dist[i] : dist[i];
}

// First hit of each ray on a triangle soup (brute force over a coarse grid of buckets).
void meshray(const float *P, const int *T, int nt, const float *O, const float *Dr, int n, float *tout, int *iout, float *bc) {
  V lo = v3(1e9, 1e9, 1e9), hi = v3(-1e9, -1e9, -1e9);
  for (int t = 0; t < nt * 3; t++) { V p = ld(P + T[t] * 3); lo = v3(min(lo.x, p.x), min(lo.y, p.y), min(lo.z, p.z)); hi = v3(max(hi.x, p.x), max(hi.y, p.y), max(hi.z, p.z)); }
  V e = hi - lo; float cell = max(max(e.x, max(e.y, e.z)) / 48, 1e-6f); lo = lo - v3(cell, cell, cell) * 0.01f;
  int nx = e.x / cell + 1, ny = e.y / cell + 1, nz = e.z / cell + 1;
  vector<vector<int>> B((size_t)nx * ny * nz);
  auto cl = [&](float v, float o, int n) { return max(0, min(n - 1, (int)floorf((v - o) / cell))); };
  for (int t = 0; t < nt; t++) {
    V a = ld(P + T[t * 3] * 3), b = ld(P + T[t * 3 + 1] * 3), c = ld(P + T[t * 3 + 2] * 3);
    for (int i = cl(min({a.x, b.x, c.x}), lo.x, nx); i <= cl(max({a.x, b.x, c.x}), lo.x, nx); i++)
      for (int j = cl(min({a.y, b.y, c.y}), lo.y, ny); j <= cl(max({a.y, b.y, c.y}), lo.y, ny); j++)
        for (int k = cl(min({a.z, b.z, c.z}), lo.z, nz); k <= cl(max({a.z, b.z, c.z}), lo.z, nz); k++) B[((size_t)i * ny + j) * nz + k].push_back(t);
  }
#pragma omp parallel for schedule(dynamic, 64)
  for (int r = 0; r < n; r++) {
    V o = ld(O + r * 3), d = ld(Dr + r * 3); float best = 1e30f; int bi = -1; float bu = 0, bv = 0;
    float oo[3] = {o.x - lo.x, o.y - lo.y, o.z - lo.z}, dd[3] = {d.x, d.y, d.z}; int nn[3] = {nx, ny, nz};
    float t0 = 0, t1 = 1e30f;
    for (int a = 0; a < 3; a++) {
      float ext = nn[a] * cell;
      if (fabsf(dd[a]) < 1e-12f) { if (oo[a] < 0 || oo[a] > ext) t1 = -1; continue; }
      float ta = -oo[a] / dd[a], tb = (ext - oo[a]) / dd[a]; if (ta > tb) swap(ta, tb); t0 = max(t0, ta); t1 = min(t1, tb);
    }
    if (t0 <= t1) {
      int c[3], st[3]; float tm[3], td[3];
      for (int a = 0; a < 3; a++) {
        c[a] = max(0, min(nn[a] - 1, (int)floorf((oo[a] + dd[a] * t0) / cell))); st[a] = dd[a] > 0 ? 1 : -1;
        td[a] = fabsf(dd[a]) < 1e-12f ? 1e30f : cell / fabsf(dd[a]);
        tm[a] = fabsf(dd[a]) < 1e-12f ? 1e30f : (((c[a] + (st[a] > 0)) * cell) - oo[a]) / dd[a];
      }
      while (true) {
        for (int t : B[((size_t)c[0] * ny + c[1]) * nz + c[2]]) {
          V a = ld(P + T[t * 3] * 3), e1 = ld(P + T[t * 3 + 1] * 3) - a, e2 = ld(P + T[t * 3 + 2] * 3) - a, pv = cross(d, e2); float det = dot(e1, pv);
          if (fabsf(det) < 1e-20f) continue; float inv = 1 / det; V tv = o - a; float u = dot(tv, pv) * inv; if (u < -1e-5f || u > 1.00001f) continue;
          V qv = cross(tv, e1); float v = dot(d, qv) * inv; if (v < -1e-5f || u + v > 1.00001f) continue;
          float tt = dot(e2, qv) * inv; if (tt > 0 && tt < best) { best = tt; bi = t; bu = u; bv = v; }
        }
        int a = tm[0] < tm[1] ? (tm[0] < tm[2] ? 0 : 2) : (tm[1] < tm[2] ? 1 : 2);
        if (best <= tm[a]) break;
        c[a] += st[a]; if (c[a] < 0 || c[a] >= nn[a]) break; tm[a] += td[a];
      }
    }
    tout[r] = bi < 0 ? -1 : best; iout[r] = bi; bc[r * 2] = bu; bc[r * 2 + 1] = bv;
  }
}

// Rasterise per-vertex attributes (C channels) into texture space. tri id per texel in tid (-1 empty).
void raster(const float *uv, const float *attr, int C, const int *tri, int nt, int W, int H, float *g, int *tid) {
  vector<uint8_t> st8((size_t)W * H, 0);
  for (int pass = 0; pass < 2; pass++)
  for (int t = 0; t < nt; t++) {
    int id[3] = {tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]};
    float x[3], y[3];
    for (int i = 0; i < 3; i++) { x[i] = uv[id[i] * 2] * W; y[i] = uv[id[i] * 2 + 1] * H; }
    float area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
    if (fabsf(area) < 1e-10f) continue;
    int x0 = max(0, (int)floorf(min({x[0], x[1], x[2]})) - 1), x1 = min(W - 1, (int)ceilf(max({x[0], x[1], x[2]})) + 1);
    int y0 = max(0, (int)floorf(min({y[0], y[1], y[2]})) - 1), y1 = min(H - 1, (int)ceilf(max({y[0], y[1], y[2]})) + 1);
    float l0 = hypotf(x[2] - x[1], y[2] - y[1]) + 1e-9f, l1 = hypotf(x[0] - x[2], y[0] - y[2]) + 1e-9f, l2 = hypotf(x[1] - x[0], y[1] - y[0]) + 1e-9f, A = fabsf(area);
    for (int py = y0; py <= y1; py++) for (int px = x0; px <= x1; px++) {
      int o = py * W + px; if (pass == 1 && st8[o]) continue;
      float cx = px + 0.5f, cy = py + 0.5f;
      float w0 = ((x[1] - cx) * (y[2] - cy) - (x[2] - cx) * (y[1] - cy)) / area;
      float w1 = ((x[2] - cx) * (y[0] - cy) - (x[0] - cx) * (y[2] - cy)) / area;
      float w2 = 1 - w0 - w1;
      if (pass == 0) { if (w0 < -1e-4f || w1 < -1e-4f || w2 < -1e-4f) continue; }
      else {
        if (w0 * A / l0 < -0.75f || w1 * A / l1 < -0.75f || w2 * A / l2 < -0.75f) continue;
        w0 = max(w0, 0.f); w1 = max(w1, 0.f); w2 = max(w2, 0.f); float sm = w0 + w1 + w2; w0 /= sm; w1 /= sm; w2 /= sm;
      }
      st8[o] = 1; tid[o] = t;
      for (int c = 0; c < C; c++) g[(size_t)o * C + c] = attr[id[0] * C + c] * w0 + attr[id[1] * C + c] * w1 + attr[id[2] * C + c] * w2;
    }
  }
}

// Clay preview by sphere tracing. col: optional per-tag colours.
void preview(int s, float *img, int W, int H, const float *cam, const float *cols, int ncol) {
  const Scene &sc = *S[s]; float U = sc.U;
  V eye = ld(cam), at = ld(cam + 3); float fov = cam[6];
  V f = norm(at - eye), r = norm(cross(f, v3(0, 1, 0))), u = cross(r, f);
  V L = norm(r * -0.6f + u * 0.7f - f * 0.6f), L2 = norm(r * 0.8f + u * 0.3f + f * 0.5f);
  float dist = len(at - eye), far = dist + U * 3;
#pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    float sx = (2 * (x + 0.5f) / W - 1) * fov * W / H, sy = (1 - 2 * (y + 0.5f) / H) * fov;
    V d = norm(f + r * sx + u * sy);
    float t = max(0.f, dist - U * 2), lim = U * 0.1f; bool hit = false; V p;
    for (int i = 0; i < 500 && t < far; i++) { p = eye + d * t; float e = D(sc, p, lim); if (e < U * 0.0004f) { hit = true; break; } t += e * 0.7f; }
    V c = v3(0.16f, 0.17f, 0.2f) * (1.3f - (float)y / H);
    if (hit) {
      V n = N(sc, p, U * 0.0015f);
      float a = aoAt(sc, p, n, U * 0.12f, U * 0.002f);
      V base = v3(0.55f, 0.5f, 0.45f);
      if (ncol > 0) {
        float best = 1e9f; int bt = -1;
        for (auto &q : sc.P) if (q.tag >= 0 && q.tag < ncol && (q.type < T_BEGIN || q.type == T_GRID) && q.type != T_PLANE && (q.op == O_UNION || q.op == O_TAG)) { if (boxD(q, p) > best) continue; float e = primD(sc, q, p); if (e < best) { best = e; bt = q.tag; } }
        if (bt >= 0) base = ld(cols + bt * 3);
      }
      float sh = 1, s2 = U * 0.01f;
      for (int i = 0; i < 48 && s2 < U; i++) { float e = D(sc, p + n * (U * 0.004f) + L * s2, lim); sh = min(sh, 8 * e / s2); if (sh < 0.01f) break; s2 += clampf(e, U * 0.005f, U * 0.08f); }
      sh = clampf(sh, 0, 1);
      float dif = max((dot(n, L) + 0.2f) / 1.2f, 0.f) * sh;
      V hv = norm(L - d); float sp = powf(max(dot(n, hv), 0.f), 40) * 0.15f * sh;
      V amb = mixv(v3(0.16f, 0.13f, 0.11f), v3(0.32f, 0.36f, 0.44f), n.y * 0.5f + 0.5f) * a;
      c = base * (v3(1.25f, 1.15f, 1.05f) * dif + amb + v3(0.4f, 0.5f, 0.7f) * (max(dot(n, L2), 0.f) * 0.7f * a)) + v3(1, 1, 1) * sp;
    }
    float *o = img + (y * W + x) * 3;
    o[0] = powf(c.x / (1 + c.x * 0.25f), 1 / 2.2f); o[1] = powf(c.y / (1 + c.y * 0.25f), 1 / 2.2f); o[2] = powf(c.z / (1 + c.z * 0.25f), 1 / 2.2f);
  }
}

// Software rasteriser for quick mesh previews: z-buffered, per-vertex colour and normal.
void draw(float *img, float *zb, int W, int H, const float *M, const float *P, const float *Nn, const float *C, const int *T, int nt, const float *eye) {
  V E = ld(eye);
  for (int t = 0; t < nt; t++) {
    int id[3] = {T[t * 3], T[t * 3 + 1], T[t * 3 + 2]};
    float x[3], y[3], w[3]; bool bad = false;
    for (int i = 0; i < 3; i++) {
      V p = ld(P + id[i] * 3);
      float cx = M[0] * p.x + M[1] * p.y + M[2] * p.z + M[3], cy = M[4] * p.x + M[5] * p.y + M[6] * p.z + M[7], cw = M[12] * p.x + M[13] * p.y + M[14] * p.z + M[15];
      if (cw <= 1e-5f) { bad = true; break; }
      w[i] = 1 / cw; x[i] = (cx * w[i] * 0.5f + 0.5f) * W; y[i] = (0.5f - cy * w[i] * 0.5f) * H;
    }
    if (bad) continue;
    float area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
    if (fabsf(area) < 1e-9f) continue;
    int x0 = max(0, (int)floorf(min({x[0], x[1], x[2]}))), x1 = min(W - 1, (int)ceilf(max({x[0], x[1], x[2]})));
    int y0 = max(0, (int)floorf(min({y[0], y[1], y[2]}))), y1 = min(H - 1, (int)ceilf(max({y[0], y[1], y[2]})));
    for (int py = y0; py <= y1; py++) for (int px = x0; px <= x1; px++) {
      float cx = px + 0.5f, cy = py + 0.5f;
      float a = ((x[1] - cx) * (y[2] - cy) - (x[2] - cx) * (y[1] - cy)) / area, b = ((x[2] - cx) * (y[0] - cy) - (x[0] - cx) * (y[2] - cy)) / area, c = 1 - a - b;
      if (a < 0 || b < 0 || c < 0) continue;
      float iw = a * w[0] + b * w[1] + c * w[2]; int o = py * W + px;
      if (iw <= zb[o]) continue; zb[o] = iw;
      a = a * w[0] / iw; b = b * w[1] / iw; c = c * w[2] / iw;
      V n = norm(ld(Nn + id[0] * 3) * a + ld(Nn + id[1] * 3) * b + ld(Nn + id[2] * 3) * c);
      V col = ld(C + id[0] * 3) * a + ld(C + id[1] * 3) * b + ld(C + id[2] * 3) * c;
      V p = ld(P + id[0] * 3) * a + ld(P + id[1] * 3) * b + ld(P + id[2] * 3) * c;
      V v = norm(E - p); if (dot(n, v) < 0) n = n * -1;
      V rt = norm(cross(v3(0, 1, 0), v));
      V L = norm(v * 0.7f + rt * 0.6f + v3(0, 0.7f, 0));
      float dif = max((dot(n, L) + 0.25f) / 1.25f, 0.f);
      float sp = powf(max(dot(n, norm(L + v)), 0.f), 50) * 0.12f;
      float rim = powf(1 - max(dot(n, v), 0.f), 3) * 0.25f;
      V lin = v3(col.x * col.x, col.y * col.y, col.z * col.z);
      V amb = mixv(v3(0.2f, 0.17f, 0.15f), v3(0.36f, 0.4f, 0.48f), n.y * 0.5f + 0.5f);
      V r = lin * (amb + v3(1.1f, 1.02f, 0.95f) * dif) + v3(1, 1, 1) * sp + v3(0.8f, 0.9f, 1) * rim * 0.5f;
      st(img + o * 3, v3(sqrtf(r.x / (1 + r.x * 0.2f)), sqrtf(r.y / (1 + r.y * 0.2f)), sqrtf(r.z / (1 + r.z * 0.2f))));
    }
  }
}
}
