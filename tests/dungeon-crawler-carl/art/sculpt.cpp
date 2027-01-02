// Signed-distance sculpting kernel and texture baker, adapted from tests/orc-gladiators/art
// with extra surfaces: tortoiseshell fur, scales, sequins, plaid, veins, stripes.
// Build: g++ -O3 -march=native -fopenmp -shared -fPIC sculpt.cpp -o libsculpt.so
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>
#include <algorithm>
#include <cstdio>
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
static inline V norm(V a) { float l = len(a); return l > 1e-12f ? a * (1 / l) : v3(0, 1, 0); }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline V mixv(V a, V b, float t) { return a + (b - a) * t; }
static inline float sstep(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline V vabs(V a) { return {fabsf(a.x), fabsf(a.y), fabsf(a.z)}; }

// ---------------------------------------------------------------- noise
static inline uint32_t hsh(int x, int y, int z) {
  uint32_t h = (uint32_t)x * 0x8da6b343u ^ (uint32_t)y * 0xd8163841u ^ (uint32_t)z * 0xcb1ab31fu;
  h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12; h *= 0x297a2d39u; h ^= h >> 15; return h;
}
static inline float hf(int x, int y, int z) { return (hsh(x, y, z) & 0xffffff) / 16777216.0f; }
static float vnoise(V p) {
  int ix = floorf(p.x), iy = floorf(p.y), iz = floorf(p.z);
  float fx = p.x - ix, fy = p.y - iy, fz = p.z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  float a = mixf(hf(ix, iy, iz), hf(ix + 1, iy, iz), fx), b = mixf(hf(ix, iy + 1, iz), hf(ix + 1, iy + 1, iz), fx);
  float c = mixf(hf(ix, iy, iz + 1), hf(ix + 1, iy, iz + 1), fx), d = mixf(hf(ix, iy + 1, iz + 1), hf(ix + 1, iy + 1, iz + 1), fx);
  return mixf(mixf(a, b, fy), mixf(c, d, fy), fz) * 2 - 1;
}
static float fbm(V p, int o = 4) {
  float s = 0, a = 0.5f, n = 0;
  for (int i = 0; i < o; i++) { s += a * vnoise(p); n += a; p = v3(p.y * 1.6f + p.z * 1.2f + 3.1f, p.z * 1.6f - p.x * 1.2f + 1.7f, p.x * 1.6f + p.y * 1.2f + 5.3f); a *= 0.5f; }
  return s / n;
}
// returns F1, F2 in out
static void worley(V p, float &f1, float &f2, float &id) {
  int ix = floorf(p.x), iy = floorf(p.y), iz = floorf(p.z);
  f1 = f2 = 9; id = 0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    uint32_t h = hsh(ix + i, iy + j, iz + k);
    V c = v3(ix + i + (h & 1023) / 1023.f, iy + j + ((h >> 10) & 1023) / 1023.f, iz + k + ((h >> 20) & 1023) / 1023.f);
    float d = len(c - p);
    if (d < f1) { f2 = f1; f1 = d; id = (h >> 8 & 255) / 255.f; } else if (d < f2) f2 = d;
  }
}

// ---------------------------------------------------------------- primitives
// Layout per prim (floats): see sculpt.py
enum { T_ELL, T_CONE, T_BOX, T_CYL, T_TORUS, T_POLY, T_PLANE, T_BEGIN, T_END, T_SHELL };
enum { O_UNION, O_SUB, O_INT, O_PAINT };
struct Prim {
  int type, op, mat, bone;
  float k, paint;       // blend radius, paint softness
  V c;                  // centre
  float R[9];           // world->local rotation rows
  float a[8];           // params
  V lo, hi;
  int jump;             // for BEGIN: index of END
};
static vector<Prim> P;
static vector<float> POLY;

static inline V toLocal(const Prim &q, V p) {
  V d = p - q.c;
  return {q.R[0] * d.x + q.R[1] * d.y + q.R[2] * d.z, q.R[3] * d.x + q.R[4] * d.y + q.R[5] * d.z, q.R[6] * d.x + q.R[7] * d.y + q.R[8] * d.z};
}
static float sdEll(V p, V r) {
  V a = v3(p.x / r.x, p.y / r.y, p.z / r.z), b = v3(a.x / r.x, a.y / r.y, a.z / r.z);
  float k0 = len(a), k1 = len(b);
  if (k1 < 1e-6f) return -min(r.x, min(r.y, r.z));
  return k0 * (k0 - 1) / k1;
}
static float sdPoly2(float x, float y, int off, int n) {
  const float *v = &POLY[off];
  float d = 1e9, s = 1;
  for (int i = 0, j = n - 1; i < n; j = i, i++) {
    float ex = v[j * 2] - v[i * 2], ey = v[j * 2 + 1] - v[i * 2 + 1], wx = x - v[i * 2], wy = y - v[i * 2 + 1];
    float t = clampf((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
    float bx = wx - ex * t, by = wy - ey * t;
    d = min(d, bx * bx + by * by);
    bool c1 = y >= v[i * 2 + 1], c2 = y < v[j * 2 + 1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * sqrtf(d);
}
static float primD(const Prim &q, V w) {
  V p = toLocal(q, w);
  const float *a = q.a;
  switch (q.type) {
    case T_ELL: return sdEll(p, v3(a[0], a[1], a[2]));
    case T_CONE: { // along local y from 0..L, radii r1,r2, squash in z (a[3]) and x (a[4])
      float L = a[0], r1 = a[1], r2 = a[2], sz = a[3], sx = a[4];
      V s = v3(p.x / sx, p.y, p.z / sz);
      float t = clampf(s.y / L, 0, 1);
      float bulge = a[5] * sinf(3.14159265f * powf(t, a[6] > 0 ? a[6] : 1));
      float r = mixf(r1, r2, t) + bulge;
      float d = len(v3(s.x, s.y - t * L, s.z)) - r;
      return d * min(sx, sz);
    }
    case T_BOX: {
      V d = v3(fabsf(p.x) - a[0] + a[3], fabsf(p.y) - a[1] + a[3], fabsf(p.z) - a[2] + a[3]);
      return len(v3(max(d.x, 0.f), max(d.y, 0.f), max(d.z, 0.f))) + min(max(d.x, max(d.y, d.z)), 0.f) - a[3];
    }
    case T_CYL: { // along y, radius a0, half height a1, round a2, top radius a3
      float t = clampf((p.y + a[1]) / (2 * a[1]), 0, 1), r = mixf(a[0], a[3], t);
      float dx = sqrtf(p.x * p.x + p.z * p.z) - r + a[2], dy = fabsf(p.y) - a[1] + a[2];
      return min(max(dx, dy), 0.f) + sqrtf(max(dx, 0.f) * max(dx, 0.f) + max(dy, 0.f) * max(dy, 0.f)) - a[2];
    }
    case T_TORUS: { // in xz plane
      float l = sqrtf(p.x * p.x + p.z * p.z) - a[0];
      return sqrtf(l * l + p.y * p.y * a[2] * a[2]) - a[1];
    }
    case T_POLY: { // xy polygon extruded in z with half thickness a2, bevel a3, wedge a4
      float d2 = sdPoly2(p.x, p.y, (int)a[0], (int)a[1]);
      float th = a[2];
      if (a[4] > 0) th = a[2] * (0.12f + 0.88f * clampf(-d2 / a[4], 0, 1));
      float dz = fabsf(p.z) - th;
      float r = a[3];
      float ex = d2 + r, ez = dz + r;
      return min(max(ex, ez), 0.f) + sqrtf(max(ex, 0.f) * max(ex, 0.f) + max(ez, 0.f) * max(ez, 0.f)) - r;
    }
    case T_PLANE: return p.y;
  }
  return 1e9;
}
static inline float smin(float a, float b, float k, float &h) {
  if (k <= 1e-6f) { h = a < b ? 1 : 0; return min(a, b); }
  h = clampf(0.5f + 0.5f * (b - a) / k, 0, 1);
  return mixf(b, a, h) - k * h * (1 - h);
}
static inline float boxD(const Prim &q, V p) {
  float dx = max(max(q.lo.x - p.x, p.x - q.hi.x), 0.f), dy = max(max(q.lo.y - p.y, p.y - q.hi.y), 0.f), dz = max(max(q.lo.z - p.z, p.z - q.hi.z), 0.f);
  return max(dx, max(dy, dz));
}

// Materials
struct Mat { V col, col2; float rough, metal, kind, scale, bump, emit, wear, skin; };
static vector<Mat> M;

struct Hit { float d; int m0, m1; float w; int prim; };

static inline float apply(float d, float e, int op, float k, float &h) {
  switch (op) {
    case O_UNION: return smin(d, e, k, h);
    case O_SUB: { float r = -smin(-d, e, k, h); return r; } // h: weight of old
    case O_INT: { float r = -smin(-d, -e, k, h); return r; }
  }
  h = 1; return d;
}

struct Accel { V lo; float cell; int n[3]; vector<int> start, list; bool on = false; } AC;
static const float ACLIM = 0.16f;

template <bool TRACK>
static Hit evalRange(int i0, int i1, V p, float lim, const int *L = nullptr) {
  Hit H{1e3f, 0, 0, 0, -1};
  for (int ii = i0; ii < i1; ii++) {
    int i = L ? L[ii] : ii;
    const Prim &q = P[i];
    float e; Hit G{};
    int op = q.op; float k = q.k; int mat = q.mat; float paint = q.paint; int pi = i;
    if (q.type == T_BEGIN) {
      const Prim &E = P[q.jump];
      op = E.op; k = E.k; mat = E.mat; paint = E.paint;
      if (op != O_INT) {
        float bd = boxD(q, p);
        float reach = (op == O_UNION ? min(H.d, lim) : lim) + k + (TRACK ? paint : 0);
        if (bd > reach) { if (!L) ii = q.jump; continue; }
      }
      G = evalRange<TRACK>(i + 1, q.jump, p, lim);
      e = G.d;
      if (E.a[0] > 0) e = fabsf(e + E.a[1]) - E.a[0]; // shell
      e -= E.a[2];
      if (E.a[3] > 0 && e < E.a[3] * 3 + 0.05f) {
        V nq = p * E.a[4]; int kind = (int)E.a[5];
        if (kind == 0) e += E.a[3] * fbm(nq, 3) * 1.6f;
        else if (kind == 1) e += E.a[3] * (fbm(v3(nq.x, nq.y * 0.35f, nq.z), 2) * 1.8f);           // fur / hanging
        else if (kind == 2) { float f1, f2, id; worley(nq, f1, f2, id); e += E.a[3] * ((id - 0.5f) + (1 - sstep(0, 0.15f, f2 - f1)) * 0.8f + fbm(nq * 2, 2) * 0.5f); } // rock
        else if (kind == 3) e += E.a[3] * sinf(nq.x + nq.z * 0.7f + fbm(nq * 0.3f, 2) * 4) * (0.6f + 0.4f * vnoise(nq * 0.2f)); // folds
      }
      pi = G.prim; if (!L) ii = q.jump;
    } else {
      if (op != O_INT) {
        float bd = boxD(q, p);
        float reach = (op == O_UNION ? min(H.d, lim) : lim) + k + (TRACK ? paint : 0);
        if (bd > reach) continue;
      }
      e = primD(q, p);
      G = {e, mat, mat, 0, pi};
    }
    if (q.type == T_BEGIN && mat >= 0) { G.m0 = G.m1 = mat; G.w = 0; }
    float h;
    if (op == O_PAINT) {
      if (TRACK && e < paint) {
        float w = 1 - sstep(-paint, paint, e);
        if (w > 0.01f) { if (H.w > 0.5f) H.m0 = H.m1; H.m1 = G.w > 0.5f ? G.m1 : G.m0; H.w = w; }
      }
      continue;
    }
    float nd = apply(H.d, e, op, k, h);
    if (TRACK) {
      if (op == O_UNION) {
        float s = max(paint, 1e-4f);
        float w = 1 - sstep(-s, s, e - H.d);
        if (H.prim < 0) { H.m0 = G.m0; H.m1 = G.m1; H.w = G.w; H.prim = pi; }
        else {
          int gm = G.w > 0.5f ? G.m1 : G.m0, hm = H.w > 0.5f ? H.m1 : H.m0;
          if (w >= 0.999f) { H.m0 = G.m0; H.m1 = G.m1; H.w = G.w; }
          else if (w > 0.001f && gm != hm) { H.m0 = hm; H.m1 = gm; H.w = w; }
          if (e < H.d) H.prim = pi;
        }
      } else if (mat >= 0 && (G.m0 >= 0)) {
        float s = max(paint, 1e-4f);
        float w = 1 - sstep(-s, s, H.d - (op == O_SUB ? -e : e));
        if (w > 0.001f) { if (H.w > 0.5f) H.m0 = H.m1; H.m1 = G.w > 0.5f ? G.m1 : G.m0; H.w = w; }
      }
    }
    H.d = nd;
  }
  return H;
}
template <bool TRACK> static inline Hit EV(V p, float lim) {
  if (AC.on && lim <= ACLIM) {
    int x = (int)floorf((p.x - AC.lo.x) / AC.cell), y = (int)floorf((p.y - AC.lo.y) / AC.cell), z = (int)floorf((p.z - AC.lo.z) / AC.cell);
    if (x >= 0 && y >= 0 && z >= 0 && x < AC.n[0] && y < AC.n[1] && z < AC.n[2]) {
      int c = (x * AC.n[1] + y) * AC.n[2] + z;
      return evalRange<TRACK>(AC.start[c], AC.start[c + 1], p, lim, AC.list.data());
    }
    return evalRange<TRACK>(0, 0, p, lim);
  }
  return evalRange<TRACK>(0, P.size(), p, lim);
}
static void buildAccel() {
  AC.on = false;
  V lo = v3(1e9, 1e9, 1e9), hi = v3(-1e9, -1e9, -1e9);
  vector<int> top;
  for (int i = 0; i < (int)P.size(); i++) {
    const Prim &q = P[i]; top.push_back(i);
    int op = q.type == T_BEGIN ? P[q.jump].op : q.op;
    if (op == O_UNION) { lo = v3(min(lo.x, q.lo.x), min(lo.y, q.lo.y), min(lo.z, q.lo.z)); hi = v3(max(hi.x, q.hi.x), max(hi.y, q.hi.y), max(hi.z, q.hi.z)); }
    if (q.type == T_BEGIN) i = q.jump;
  }
  if (top.size() < 12) return;
  float pad = ACLIM + 0.15f; lo = lo - v3(pad, pad, pad); hi = hi + v3(pad, pad, pad);
  V e = hi - lo; float cell = max(max(e.x, max(e.y, e.z)) / 40.f, 0.02f);
  AC.lo = lo; AC.cell = cell; AC.n[0] = ceilf(e.x / cell); AC.n[1] = ceilf(e.y / cell); AC.n[2] = ceilf(e.z / cell);
  int N_ = AC.n[0] * AC.n[1] * AC.n[2];
  vector<vector<int>> cells(N_);
  for (int i : top) {
    const Prim &q = P[i]; const Prim &E = q.type == T_BEGIN ? P[q.jump] : q;
    float m = ACLIM + E.k + E.paint + 0.01f;
    int a[3], b[3]; float l3[3] = {q.lo.x - lo.x, q.lo.y - lo.y, q.lo.z - lo.z}, h3[3] = {q.hi.x - lo.x, q.hi.y - lo.y, q.hi.z - lo.z};
    for (int c = 0; c < 3; c++) {
      if (E.op == O_INT) { a[c] = 0; b[c] = AC.n[c] - 1; continue; }
      a[c] = max(0, (int)floorf((l3[c] - m) / cell)); b[c] = min(AC.n[c] - 1, (int)floorf((h3[c] + m) / cell));
    }
    for (int x = a[0]; x <= b[0]; x++) for (int y = a[1]; y <= b[1]; y++) for (int z = a[2]; z <= b[2]; z++) cells[(x * AC.n[1] + y) * AC.n[2] + z].push_back(i);
  }
  AC.start.assign(N_ + 1, 0); AC.list.clear();
  for (int c = 0; c < N_; c++) { AC.start[c] = AC.list.size(); AC.list.insert(AC.list.end(), cells[c].begin(), cells[c].end()); }
  AC.start[N_] = AC.list.size(); AC.on = true;
}
static inline float D(V p, float lim = 0.3f) { return min(EV<false>(p, lim).d, lim); }
static V N(V p, float e) {
  V a = v3(1, -1, -1), b = v3(-1, -1, 1), c = v3(-1, 1, 1), d = v3(1, 1, 1);
  return norm(a * D(p + a * e, 0.05f) + b * D(p + b * e, 0.05f) + c * D(p + c * e, 0.05f) + d * D(p + d * e, 0.05f));
}

// ---------------------------------------------------------------- surfaces
enum { K_SKIN, K_METAL, K_LEATHER, K_CLOTH, K_BONE, K_HAIR, K_WOOD, K_STONE, K_GLOW, K_CHITIN, K_MAIL, K_EYE, K_FUR, K_FLAT, K_ROPE, K_GEM, K_TORTIE, K_SCALE, K_SEQUIN, K_PLAID, K_VEIN, K_STRIPE, K_FURZ };
struct Surf { V col; float rough, metal, h, emit, skin; };

static float surfH(const Mat &m, V p, float &aux) {
  float s = m.scale; aux = 0;
  V q = p * s;
  switch ((int)m.kind) {
    case K_SKIN: {
      float f1, f2, id; worley(q * 1.0f, f1, f2, id);
      float pores = sstep(0.0f, 0.35f, f1) * 0.35f;
      float wr = fbm(v3(q.x * 0.12f, q.y * 0.35f, q.z * 0.12f), 3);
      float crease = 1 - fabsf(fbm(q * 0.18f + v3(7, 1, 3), 3)) * 6; crease = clampf(crease, 0, 1) * sstep(0.0f, 0.3f, vnoise(q * 0.05f));
      aux = crease;
      return pores * 0.6f + wr * 0.7f - crease * 0.3f;
    }
    case K_METAL: {
      float f1, f2, id; worley(q * 0.35f, f1, f2, id);
      float dent = f1 * 0.25f + fbm(q * 0.15f, 3) * 0.6f;
      float sc = 1 - fabsf(vnoise(v3(q.x * 0.08f + q.y * 0.05f, q.y * 1.4f, q.z * 0.3f))) * 14; sc = clampf(sc, 0, 1) * sstep(0.0f, 0.3f, vnoise(q * 0.1f));
      float sc2 = 1 - fabsf(vnoise(v3(q.x * 1.3f, q.y * 0.1f + q.z * 0.07f, q.z * 0.2f + 9))) * 16; sc2 = clampf(sc2, 0, 1) * sstep(0.1f, 0.4f, vnoise(q * 0.13f + v3(4, 4, 4)));
      aux = max(sc, sc2);
      return dent + fbm(q * 0.6f, 2) * 0.3f - aux * 0.5f;
    }
    case K_LEATHER: {
      float f1, f2, id; worley(q, f1, f2, id);
      float cell = sstep(0.0f, 0.25f, f2 - f1);
      float fold = 1 - fabsf(fbm(q * 0.1f, 3)) * 5; fold = clampf(fold, 0, 1);
      aux = fold;
      return cell * 0.4f + fbm(q * 0.15f, 3) * 0.8f - fold * 0.7f;
    }
    case K_CLOTH: {
      float w = sinf(q.x * 6.28f + q.z * 4.f) * sinf(q.y * 6.28f);
      float fold = fbm(v3(q.x * 0.12f, q.y * 0.03f, q.z * 0.12f), 3);
      aux = fold;
      return w * 0.25f + fold * 3.0f;
    }
    case K_BONE: {
      float st = fbm(v3(q.x * 0.8f, q.y * 0.08f, q.z * 0.8f), 3);
      float cr = 1 - fabsf(fbm(q * 0.2f, 3)) * 8; cr = clampf(cr, 0, 1);
      aux = cr;
      return st * 0.8f - cr * 0.6f;
    }
    case K_HAIR: case K_FUR: {
      float warp = fbm(q * 0.05f, 2) * 3;
      float st = vnoise(v3(q.x * 1.2f + warp, q.y * 0.08f, q.z * 1.2f + warp)) + 0.6f * vnoise(v3(q.x * 2.7f + warp, q.y * 0.15f, q.z * 2.7f));
      float clump = vnoise(v3(q.x * 0.3f + warp * 0.5f, q.y * 0.06f, q.z * 0.3f));
      aux = st * 0.6f + clump * 0.5f;
      return st * 0.7f + clump * 1.5f;
    }
    case K_WOOD: {
      float g = fbm(v3(q.x, q.y * 0.06f, q.z), 3);
      float r = sinf(g * 18 + q.x * 0.5f);
      aux = r * 0.5f + g;
      return r * 0.3f + g;
    }
    case K_STONE: {
      float f1, f2, id; worley(q * 0.2f, f1, f2, id);
      float cr = 1 - sstep(0.0f, 0.08f, f2 - f1);
      aux = cr;
      return fbm(q * 0.5f, 4) * 1.5f + (id - 0.5f) * 0.8f - cr * 1.2f;
    }
    case K_CHITIN: {
      float f1, f2, id; worley(q * 0.5f, f1, f2, id);
      aux = fbm(q * 0.1f, 3);
      return sstep(0, 0.4f, f1) * 0.4f + aux * 1.2f;
    }
    case K_MAIL: {
      float row = floorf(q.y);
      float u = (q.x + q.z) + (fmodf(fabsf(row), 2) * 0.5f);
      float cx = u - floorf(u) - 0.5f, cy = (q.y - row - 0.5f) * 1.1f;
      float r = sqrtf(cx * cx + cy * cy);
      float ring = 1 - clampf(fabsf(r - 0.36f) / 0.16f, 0, 1);
      aux = ring;
      return ring;
    }
    case K_ROPE: {
      float t = sinf((q.y + q.x * 0.7f + q.z * 0.7f) * 6.28f);
      aux = t;
      return t + vnoise(q * 3) * 0.3f;
    }
    case K_GLOW: { aux = fbm(q, 3); return aux; }
    case K_TORTIE: case K_FURZ: case K_STRIPE: {
      float warp = fbm(q * 0.05f, 2) * 3;
      float st = vnoise(v3(q.x * 1.2f + warp, q.y * 1.0f + warp, q.z * 0.22f + q.y * 0.3f)) + 0.6f * vnoise(v3(q.x * 2.7f + warp, q.y * 2.4f, q.z * 0.4f));
      float clump = vnoise(v3(q.x * 0.3f + warp * 0.5f, q.y * 0.3f, q.z * 0.12f));
      aux = st * 0.6f + clump * 0.5f;
      return st * 0.7f + clump * 1.5f;
    }
    case K_SCALE: {
      float f1, f2, id; worley(q, f1, f2, id);
      aux = sstep(0.0f, 0.22f, f2 - f1);
      return aux * (1.2f - f1 * 0.6f) + (id - 0.5f) * 0.3f;
    }
    case K_SEQUIN: { float f1, f2, id; worley(q, f1, f2, id); aux = id; return sstep(0.0f, 0.2f, f2 - f1) * (0.5f + id); }
    case K_PLAID: { float w = sinf(q.x * 60.f + q.z * 40.f) * sinf(q.y * 60.f); aux = fbm(q * 1.2f, 3); return w * 0.2f + aux * 3; }
    case K_VEIN: {
      float f1, f2, id; worley(q * 8, f1, f2, id);
      float v = 1 - fabsf(fbm(q + v3(3, 1, 7), 3)) * 7; v = clampf(v, 0, 1);
      aux = v * v;
      return aux * 2.5f + sstep(0.0f, 0.35f, f1) * 0.3f;
    }
  }
  return 0;
}
// cav: >0 convex edge, <0 crevice. ao 0..1
static Surf shade(int mi, V p, V n, float cav, float ao) {
  const Mat &m = M[mi];
  Surf s{m.col, m.rough, m.metal, 0, m.emit, m.skin};
  float aux; s.h = surfH(m, p, aux) * m.bump;
  float big = fbm(p * 6 + v3(mi * 3.3f, 0, 0), 3), mid = fbm(p * 28 + v3(0, mi * 1.7f, 0), 3);
  float edge = sstep(0.08f, 0.5f, cav), crev = sstep(0.05f, 0.5f, -cav);
  switch ((int)m.kind) {
    case K_SKIN: {
      s.col = mixv(m.col, m.col2, sstep(-0.35f, 0.45f, big + mid * 0.3f) * m.wear);
      s.col = s.col * (1 + mid * 0.10f);
      s.col = mixv(s.col, s.col * v3(1.18f, 1.12f, 1.0f), edge * 0.6f);
      s.col = mixv(s.col, s.col * v3(0.62f, 0.42f, 0.38f), clampf(crev * 0.7f + aux * 0.12f, 0, 1));
      s.rough = m.rough + mid * 0.15f - edge * 0.08f + crev * 0.1f;
      break;
    }
    case K_METAL: {
      float grime = sstep(-0.1f, 0.4f, big + mid * 0.6f) * m.wear;
      s.col = m.col * (1 + mid * 0.25f);
      s.col = mixv(s.col, m.col2, clampf(grime * 0.7f + crev * 0.8f + (1 - ao) * 0.6f, 0, 1));
      float wear = clampf(edge * 1.2f + aux * 0.5f, 0, 1);
      s.col = mixv(s.col, mixv(m.col, v3(0.9f, 0.88f, 0.85f), 0.55f), wear * 0.8f);
      s.rough = m.rough + grime * 0.25f + crev * 0.2f - wear * 0.15f + mid * 0.1f;
      s.metal = m.metal * (1 - clampf(grime * 0.5f + crev * 0.5f, 0, 0.8f) * (1 - wear));
      break;
    }
    case K_LEATHER: {
      s.col = mixv(m.col, m.col2, sstep(-0.3f, 0.3f, big + mid * 0.5f));
      s.col = mixv(s.col, s.col * 1.7f + v3(0.03f, 0.02f, 0.01f), edge * 0.7f * m.wear);
      s.col = s.col * (1 - crev * 0.5f - aux * 0.3f);
      s.rough = m.rough - edge * 0.15f + mid * 0.1f;
      break;
    }
    case K_CLOTH: {
      s.col = mixv(m.col, m.col2, sstep(-0.2f, 0.4f, big + mid * 0.5f) * m.wear);
      s.col = s.col * (1 + aux * 0.5f + mid * 0.15f) * (1 - crev * 0.4f) * (1 + edge * 0.2f);
      break;
    }
    case K_BONE: {
      s.col = mixv(m.col, m.col2, clampf(sstep(-0.1f, 0.4f, big + mid * 0.5f) * m.wear + crev + aux * 0.6f + (1 - ao), 0, 1));
      s.rough = m.rough + crev * 0.2f;
      break;
    }
    case K_HAIR: case K_FUR: {
      s.col = mixv(m.col, m.col2, clampf(0.5f + aux * 0.8f + big * 0.6f, 0, 1));
      s.col = s.col * (1 - crev * 0.5f) * (1 + edge * 0.25f);
      break;
    }
    case K_WOOD: s.col = mixv(m.col, m.col2, clampf(0.5f + aux * 0.6f, 0, 1)) * (1 - crev * 0.5f) * (1 + edge * 0.4f); break;
    case K_STONE: {
      s.col = mixv(m.col, m.col2, sstep(-0.3f, 0.3f, big + mid * 0.5f)) * (1 + edge * 0.5f) * (1 - crev * 0.5f);
      if (m.emit > 0) {
        float gate = sstep(-0.05f, 0.2f, fbm(p * 1.7f + v3(3, 1, 2), 2));
        float gl = clampf(aux * gate * 1.2f + crev * 0.5f * gate, 0, 1);
        s.col = mixv(m.col * (0.7f + 0.6f * sstep(-0.3f, 0.3f, big + mid)), m.col, 0.3f) * (1 + edge * 0.6f) * (1 - aux * 0.5f);
        s.emit = m.emit * gl; s.col = mixv(s.col, mixv(m.col2, v3(1, 0.8f, 0.4f), gl * gl * 0.5f), gl);
      }
      else s.col = s.col * (1 - aux * 0.6f);
      break;
    }
    case K_GLOW: s.col = mixv(m.col, m.col2, clampf(0.5f + aux * 1.5f, 0, 1)); break;
    case K_CHITIN: {
      s.col = mixv(m.col, m.col2, clampf(sstep(-0.2f, 0.3f, aux + big * 0.5f) * m.wear + edge * 0.6f, 0, 1)) * (1 - crev * 0.6f);
      s.rough = m.rough + crev * 0.3f + mid * 0.1f;
      break;
    }
    case K_MAIL: s.col = mixv(m.col2, m.col * (1 + mid * 0.3f), aux); s.metal = m.metal * aux; s.rough = m.rough + (1 - aux) * 0.3f; break;
    case K_ROPE: s.col = mixv(m.col2, m.col, 0.5f + 0.5f * aux); break;
    case K_EYE: case K_GEM: s.col = m.col; break;
    case K_FURZ: s.col = mixv(m.col, m.col2, clampf(0.5f + aux * 0.8f + big * 0.6f, 0, 1)) * (1 - crev * 0.5f) * (1 + edge * 0.25f); break;
    case K_TORTIE: {
      float t = fbm(p * (m.wear * 10) + v3(1.3f, 4.1f, 2.2f), 4) + aux * 0.06f;
      s.col = mixv(m.col, m.col2, sstep(-0.04f, 0.06f, t)) * (1 + aux * 0.35f) * (1 - crev * 0.5f);
      break;
    }
    case K_STRIPE: {
      float t = sinf(p.z * m.wear * 60 + fbm(p * 8, 2) * 4 + aux * 0.4f);
      s.col = mixv(m.col, m.col2, sstep(0.1f, 0.6f, t)) * (1 + aux * 0.3f) * (1 - crev * 0.5f);
      break;
    }
    case K_SCALE: s.col = mixv(m.col2, m.col * (1 + big * 0.3f + mid * 0.15f), aux) * (1 - crev * 0.5f) * (1 + edge * 0.3f); s.rough = m.rough + (1 - aux) * 0.2f; break;
    case K_SEQUIN: s.col = mixv(m.col, m.col2, aux * aux); s.rough = m.rough + aux * 0.2f; s.emit = m.emit * sstep(0.93f, 1.0f, aux); break;
    case K_PLAID: {
      V q = p * m.scale; float a = sinf((q.x + q.z) * 6.28f), b = sinf(q.y * 6.28f);
      float t = (sstep(-0.1f, 0.1f, a) + sstep(-0.1f, 0.1f, b)) * 0.5f;
      s.col = mixv(m.col, m.col2, t) * (1 + aux * 0.4f) * (1 - crev * 0.4f); break;
    }
    case K_VEIN: s.col = mixv(m.col * (1 + mid * 0.12f), m.col2, aux * m.wear) * (1 - crev * 0.5f); s.emit = m.emit * aux; s.rough = m.rough - aux * 0.15f; break;
    default: s.col = mixv(m.col, m.col2, sstep(-0.3f, 0.3f, big)) * (1 - crev * 0.4f);
  }
  s.rough = clampf(s.rough, 0.05f, 1);
  return s;
}

extern "C" {
void set_scene(const float *prims, int n, const float *poly, int np, const float *mats, int nm) {
  P.assign(n, Prim{});
  const int S = 4 + 2 + 3 + 9 + 8 + 6 + 1;
  for (int i = 0; i < n; i++) {
    const float *f = prims + i * S; Prim &q = P[i];
    q.type = f[0]; q.op = f[1]; q.mat = f[2]; q.bone = f[3]; q.k = f[4]; q.paint = f[5];
    q.c = v3(f[6], f[7], f[8]); memcpy(q.R, f + 9, 36); memcpy(q.a, f + 18, 32);
    q.lo = v3(f[26], f[27], f[28]); q.hi = v3(f[29], f[30], f[31]); q.jump = f[32];
  }
  POLY.assign(poly, poly + np);
  M.resize(nm); memcpy(M.data(), mats, nm * sizeof(Mat));
  buildAccel();
}

void grid(float *out, int nx, int ny, int nz, float ox, float oy, float oz, float h) {
  // coarse pass to skip empty space
  const int B = 6;
  int bx = (nx + B - 1) / B, by = (ny + B - 1) / B, bz = (nz + B - 1) / B;
  float rad = B * h * 0.9f;
#pragma omp parallel for schedule(dynamic)
  for (int b = 0; b < bx * by * bz; b++) {
    int i0 = (b / (by * bz)) * B, j0 = ((b / bz) % by) * B, k0 = (b % bz) * B;
    V c = v3(ox + (i0 + B * 0.5f) * h, oy + (j0 + B * 0.5f) * h, oz + (k0 + B * 0.5f) * h);
    float lim = min(rad * 3, ACLIM); if (rad * 2 > ACLIM) lim = rad * 3;
    float dc = D(c, lim);
    bool skip = fabsf(dc) > rad * 1.8f;
    for (int i = i0; i < min(nx, i0 + B); i++) for (int j = j0; j < min(ny, j0 + B); j++) for (int k = k0; k < min(nz, k0 + B); k++)
      out[((size_t)i * ny + j) * nz + k] = skip ? dc : D(v3(ox + i * h, oy + j * h, oz + k * h), lim);
  }
}
void eval_pts(const float *pts, int n, float *out) {
#pragma omp parallel for
  for (int i = 0; i < n; i++) out[i] = D(v3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]), 1.0f);
}
void normals(const float *pts, int n, float e, float *out) {
#pragma omp parallel for
  for (int i = 0; i < n; i++) { V r = N(v3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]), e); out[i * 3] = r.x; out[i * 3 + 1] = r.y; out[i * 3 + 2] = r.z; }
}
// Per-vertex bone affinity from the primitives that formed the surface.
void bone_w(const float *pts, int n, int nb, float soft, float *out) {
#pragma omp parallel for
  for (int i = 0; i < n; i++) {
    V p = v3(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
    float *w = out + (size_t)i * nb;
    vector<float> best(nb, 1e3f);
    for (auto &q : P) {
      if (q.bone < 0 || q.op != O_UNION || q.type >= T_PLANE) continue;
      if (boxD(q, p) > 0.3f) continue;
      float d = max(primD(q, p), 0.f);
      best[q.bone] = min(best[q.bone], d);
    }
    float mn = *min_element(best.begin(), best.end());
    float s = 0;
    for (int b = 0; b < nb; b++) { w[b] = best[b] < 1e2f ? expf(-(best[b] - mn) / soft) : 0; s += w[b]; }
    for (int b = 0; b < nb; b++) w[b] /= max(s, 1e-9f);
  }
}

// Rasterize triangles into a g-buffer in texture space.
// out per texel: pos3 nrm3 tan4
void raster(const float *pos, const float *nrm, const float *tan, const float *uv, const int *tri, int nt, int W, int H, float *g, int *mask) {
  for (int t = 0; t < nt; t++) {
    int id[3] = {tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]};
    float x[3], y[3];
    for (int i = 0; i < 3; i++) { x[i] = uv[id[i] * 2] * W; y[i] = uv[id[i] * 2 + 1] * H; }
    float area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
    if (fabsf(area) < 1e-9f) continue;
    int x0 = max(0, (int)floorf(min({x[0], x[1], x[2]})) - 1), x1 = min(W - 1, (int)ceilf(max({x[0], x[1], x[2]})) + 1);
    int y0 = max(0, (int)floorf(min({y[0], y[1], y[2]})) - 1), y1 = min(H - 1, (int)ceilf(max({y[0], y[1], y[2]})) + 1);
    for (int py = y0; py <= y1; py++) for (int px = x0; px <= x1; px++) {
      float cx = px + 0.5f, cy = py + 0.5f;
      float w0 = ((x[1] - cx) * (y[2] - cy) - (x[2] - cx) * (y[1] - cy)) / area;
      float w1 = ((x[2] - cx) * (y[0] - cy) - (x[0] - cx) * (y[2] - cy)) / area;
      float w2 = 1 - w0 - w1;
      float tol = -0.02f;
      int o = py * W + px;
      bool in = w0 >= tol && w1 >= tol && w2 >= tol;
      if (!in) {
        if (mask[o]) continue;
        // conservative: accept near-edge texels for thin triangles
        float l0 = hypotf(x[2] - x[1], y[2] - y[1]), l1 = hypotf(x[0] - x[2], y[0] - y[2]), l2 = hypotf(x[1] - x[0], y[1] - y[0]);
        float A = fabsf(area);
        if (w0 * A / l0 < -0.8f || w1 * A / l1 < -0.8f || w2 * A / l2 < -0.8f) continue;
      }
      mask[o] = in ? 2 : 1;
      float *G = g + (size_t)o * 10;
      for (int c = 0; c < 3; c++) { G[c] = pos[id[0] * 3 + c] * w0 + pos[id[1] * 3 + c] * w1 + pos[id[2] * 3 + c] * w2; G[3 + c] = nrm[id[0] * 3 + c] * w0 + nrm[id[1] * 3 + c] * w1 + nrm[id[2] * 3 + c] * w2; }
      for (int c = 0; c < 4; c++) G[6 + c] = tan[id[0] * 4 + c] * w0 + tan[id[1] * 4 + c] * w1 + tan[id[2] * 4 + c] * w2;
    }
  }
}

// params: [search, eps, aoScale, cavScale, bumpEps, aoStrength]
void bake(const float *g, const int *mask, int W, int H, const float *prm, float *alb, float *nor, float *orm, float *ext) {
  float search = prm[0], eps = prm[1], aos = prm[2], cavs = prm[3], be = prm[4], aoK = prm[5];
#pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    int o = y * W + x; if (!mask[o]) continue;
    const float *G = g + (size_t)o * 10;
    V p0 = v3(G[0], G[1], G[2]), n0 = norm(v3(G[3], G[4], G[5]));
    V t0 = v3(G[6], G[7], G[8]); t0 = norm(t0 - n0 * dot(n0, t0));
    V b0 = cross(n0, t0) * (G[9] < 0 ? -1.f : 1.f);
    // Walk to the nearest surface along the low-poly normal, in whichever direction it lies.
    V p = p0; bool hit = false;
    {
      float d0 = D(p0, search * 2), sg = d0 > 0 ? -1.f : 1.f, t = 0;
      for (int i = 0; i < 40; i++) {
        float d = D(p0 + n0 * (t * sg), search * 2) * -sg;
        if (d < eps * 0.15f) { hit = true; break; }
        t += max(d * 0.7f, eps * 0.25f);
        if (t > search) break;
      }
      p = p0 + n0 * (t * sg);
    }
    if (!hit) {
      p = p0;
      for (int i = 0; i < 8; i++) { float d = D(p, 0.1f); V nn = N(p, eps); p = p - nn * clampf(d, -search * 0.5f, search * 0.5f); }
      if (len(p - p0) > search * 1.5f) p = p0;
    }
    V n = N(p, eps);
    { float dn = dot(n, n0); if (dn < 0.5f) n = norm(mixv(n0, n, sstep(-0.2f, 0.5f, dn))); }
    // AO
    float ao = 0, ws = 0; V pa = p + n * (eps * 2);
    V ta = norm(cross(n, fabsf(n.y) < 0.9f ? v3(0, 1, 0) : v3(1, 0, 0))), tb = cross(n, ta);
    for (int i = 1; i <= 5; i++) {
      float hgt = aos * i * i / 25.f;
      float d = D(pa + n * hgt, min(aos * 1.2f, ACLIM));
      ao += clampf(d / hgt, 0, 1); ws += 1;
    }
    for (int i = 0; i < 6; i++) {
      float an = i * 1.0472f;
      V dir = norm(n + (ta * cosf(an) + tb * sinf(an)) * 0.9f);
      float hgt = aos * 0.5f;
      ao += clampf(D(pa + dir * hgt, aos) / (hgt * 0.7f), 0, 1); ws += 1;
    }
    ao /= ws; ao = clampf(1 - (1 - ao) * aoK, 0, 1);
    // cavity / curvature
    float c1 = (D(p + n * cavs, 0.1f) - cavs) / cavs;            // <0 concave
    float c2 = (-D(p - n * cavs, 0.1f) - cavs) / cavs;           // <0 convex
    float c3 = (D(p + n * (cavs * 3), 0.1f) - cavs * 3) / (cavs * 3);
    float c4 = (-D(p - n * (cavs * 3), 0.1f) - cavs * 3) / (cavs * 3);
    float cav = (max(-c2, 0.f) - max(-c1, 0.f)) * 1.5f + (max(-c4, 0.f) - max(-c3, 0.f)) * 0.8f;
    Hit h = EV<true>(p, 0.05f);
    Surf s = shade(h.m0, p, n, cav, ao);
    int hm = h.m0;
    if (h.w > 0.001f && h.m1 != h.m0) {
      Surf s2 = shade(h.m1, p, n, cav, ao);
      s.col = mixv(s.col, s2.col, h.w); s.rough = mixf(s.rough, s2.rough, h.w); s.metal = mixf(s.metal, s2.metal, h.w);
      s.emit = mixf(s.emit, s2.emit, h.w); s.skin = mixf(s.skin, s2.skin, h.w);
      if (h.w > 0.5f) hm = h.m1;
    }
    const Mat &m = M[hm];
    if (m.bump > 0) {
      float a;
      V ua = norm(cross(n, fabsf(n.y) < 0.9f ? v3(0, 1, 0) : v3(1, 0, 0))), ub = cross(n, ua);
      float h0 = surfH(m, p, a), hu = surfH(m, p + ua * be, a), hv = surfH(m, p + ub * be, a);
      n = norm(n - ua * ((hu - h0) * m.bump) - ub * ((hv - h0) * m.bump));
    }
    alb[o * 3] = s.col.x; alb[o * 3 + 1] = s.col.y; alb[o * 3 + 2] = s.col.z;
    nor[o * 3] = dot(n, t0); nor[o * 3 + 1] = dot(n, b0); nor[o * 3 + 2] = max(dot(n, n0), 0.05f);
    orm[o * 3] = ao; orm[o * 3 + 1] = s.rough; orm[o * 3 + 2] = s.metal;
    ext[o * 2] = s.emit; ext[o * 2 + 1] = s.skin;
  }
}

// Quick clay/colour preview by sphere tracing, for iterating on sculpts.
void preview(float *img, int W, int H, const float *cam, int color) {
  V eye = v3(cam[0], cam[1], cam[2]), at = v3(cam[3], cam[4], cam[5]); float fov = cam[6];
  V f = norm(at - eye), r = norm(cross(f, v3(0, 1, 0))), u = cross(r, f);
  V L = norm(v3(0.6f, 0.7f, 0.6f)), L2 = norm(v3(-0.7f, 0.3f, -0.6f));
#pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    float sx = (2 * (x + 0.5f) / W - 1) * fov * W / H, sy = (1 - 2 * (y + 0.5f) / H) * fov;
    V d = norm(f + r * sx + u * sy);
    float t = 0; bool hit = false; V p;
    for (int i = 0; i < 400 && t < 20; i++) { p = eye + d * t; float e = D(p, 0.15f); if (e < 0.0006f) { hit = true; break; } t += e * 0.8f; }
    V c = v3(0.12f, 0.12f, 0.14f) * (1.2f - (float)y / H);
    if (hit) {
      V n = N(p, 0.0015f);
      float ao = 0; for (int i = 1; i <= 5; i++) { float hh = 0.012f * i * i; ao += clampf(D(p + n * hh, hh > 0.16f ? 0.4f : 0.16f) / hh, 0, 1); } ao /= 5;
      V base = v3(0.6f, 0.55f, 0.5f); float rough = 0.5f, metal = 0, emit = 0;
      if (color) {
        Hit h = EV<true>(p, 0.05f);
        float cs = 0.006f; float cav = (max(D(p - n * cs) + cs, 0.f) - max(cs - D(p + n * cs), 0.f)) / cs * 1.5f;
        Surf s = shade(h.m0, p, n, cav, ao);
        if (h.w > 0) { Surf s2 = shade(h.m1, p, n, cav, ao); s.col = mixv(s.col, s2.col, h.w); s.rough = mixf(s.rough, s2.rough, h.w); s.metal = mixf(s.metal, s2.metal, h.w); s.emit = mixf(s.emit, s2.emit, h.w); }
        base = v3(powf(s.col.x, 2.2f), powf(s.col.y, 2.2f), powf(s.col.z, 2.2f)); rough = s.rough; metal = s.metal; emit = s.emit;
      }
      float sh = 1, st = 0.01f;
      for (int i = 0; i < 40 && st < 1.5f; i++) { float e = D(p + n * 0.004f + L * st, 0.15f); sh = min(sh, 10 * e / st); if (sh < 0.01f) break; st += clampf(e, 0.005f, 0.1f); }
      sh = clampf(sh, 0, 1);
      float dif = max(dot(n, L), 0.f) * sh;
      V hv = norm(L - d); float sp = powf(max(dot(n, hv), 0.f), mixf(200, 8, rough)) * (1 - rough) * 2 * sh;
      V amb = mixv(v3(0.10f, 0.08f, 0.07f), v3(0.25f, 0.3f, 0.4f), n.y * 0.5f + 0.5f) * ao;
      V rim = v3(0.5f, 0.6f, 0.8f) * (max(dot(n, L2), 0.f) * 0.8f * ao);
      V key = v3(1.6f, 1.45f, 1.3f) * dif;
      c = base * (key + amb + rim) * (1 - metal * 0.6f) + mixv(v3(1, 1, 1) * 0.3f, base * 2, metal) * sp + base * (amb * 2 * metal) + base * (emit * 3);
    }
    float *o = img + (y * W + x) * 3;
    o[0] = powf(c.x / (1 + c.x * 0.3f), 1 / 2.2f); o[1] = powf(c.y / (1 + c.y * 0.3f), 1 / 2.2f); o[2] = powf(c.z / (1 + c.z * 0.3f), 1 / 2.2f);
  }
}
}
