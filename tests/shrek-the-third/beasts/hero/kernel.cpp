// Geometry kernel for the cast builder: signed-distance sculpting, meshing, ray casts,
// ambient occlusion, texture rasterisation and a small preview rasteriser.
// Built on demand by kit.py:  g++ -O3 -march=native -fopenmp -shared -fPIC kernel.cpp
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>
#include <algorithm>
#include <unordered_map>
#include <cstdint>
using namespace std;

struct V { float x, y, z; };
static inline V v3(float x, float y, float z) { return {x, y, z}; }
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline V mul(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V nrm(V a) { float l = len(a); return l > 1e-20f ? a * (1 / l) : v3(0, 1, 0); }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline float sstep(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline V ld(const float* p, int i) { return {p[3 * i], p[3 * i + 1], p[3 * i + 2]}; }

// ------------------------------------------------------------------ noise
static inline uint32_t hsh(int x, int y, int z) {
  uint32_t h = (uint32_t)x * 0x8da6b343u ^ (uint32_t)y * 0xd8163841u ^ (uint32_t)z * 0xcb1ab31fu;
  h ^= h >> 13; h *= 0x85ebca6bu; h ^= h >> 16; h *= 0xc2b2ae35u; h ^= h >> 16; return h;
}
static inline float hf(int x, int y, int z) { return (hsh(x, y, z) & 0xffffff) / 16777216.0f; }
static float vnoise(V p) {
  float fx = floorf(p.x), fy = floorf(p.y), fz = floorf(p.z); int x = fx, y = fy, z = fz;
  float u = p.x - fx, v = p.y - fy, w = p.z - fz;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  float a = mixf(mixf(hf(x, y, z), hf(x + 1, y, z), u), mixf(hf(x, y + 1, z), hf(x + 1, y + 1, z), u), v);
  float b = mixf(mixf(hf(x, y, z + 1), hf(x + 1, y, z + 1), u), mixf(hf(x, y + 1, z + 1), hf(x + 1, y + 1, z + 1), u), v);
  return mixf(a, b, w) * 2 - 1;
}
static float fbm(V p, int oct) { float s = 0, a = 0.5f; for (int i = 0; i < oct; i++) { s += a * vnoise(p); p = v3(p.x * 2.03f + 17.1f, p.y * 2.01f + 3.7f, p.z * 1.99f + 9.2f); a *= 0.5f; } return s; }
// cellular: returns F1, F2 in out
static void worley(V p, float& f1, float& f2, float& id) {
  int x = floorf(p.x), y = floorf(p.y), z = floorf(p.z); f1 = f2 = 9; id = 0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) {
    int a = x + i, b = y + j, c = z + k; uint32_t h = hsh(a, b, c);
    V q = v3(a + (h & 1023) / 1023.f, b + ((h >> 10) & 1023) / 1023.f, c + ((h >> 20) & 1023) / 1023.f);
    float d = len(q - p);
    if (d < f1) { f2 = f1; f1 = d; id = hf(a + 7, b, c); } else if (d < f2) f2 = d;
  }
}

// ------------------------------------------------------------------ SDF program
// Each op is OPN floats.
enum { T_SPHERE, T_ELL, T_CONE, T_BOX, T_TORUS, T_CYL, T_PLANE, T_TUBE, T_LOFT, T_PUSH, T_POP, T_NOISE, T_OFFSET, T_SHELL, T_SUPER, T_FOLD, T_WARP, T_UNWARP, T_REF, T_BUMP };
enum { M_UNION, M_SUB, M_INT, M_PAINT };
const int OPN = 40;
// layout: 0 type, 1 mode, 2 k, 3 tag, 4..15 inverse transform (3x4 row major), 16 scale (distance multiplier),
// 17 mirror flag, 18..23 bbox, 24..39 params
struct Op { int type, mode, tag, mirror; float k, sc; float m[12]; float bb[6]; float p[16]; };

struct Scene {
  vector<Op> ops; vector<float> data;
};

static inline float smin(float a, float b, float k) {
  if (k <= 1e-7f) return min(a, b);
  float h = max(k - fabsf(a - b), 0.f) / k; return min(a, b) - h * h * k * 0.25f;
}
static inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }

static inline float sdEll(V p, V r) {
  V q = v3(p.x / r.x, p.y / r.y, p.z / r.z); float k0 = len(q);
  V w = v3(q.x / r.x, q.y / r.y, q.z / r.z); float k1 = len(w);
  if (k1 < 1e-9f) return -min(r.x, min(r.y, r.z));
  return k0 * (k0 - 1) / k1;
}
static inline float sdCone(V p, V a, V b, float r1, float r2) {
  V ba = b - a; float l2 = dot(ba, ba); if (l2 < 1e-12f) return len(p - a) - r1;
  float rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  V pa = p - a; float y = dot(pa, ba), z = y - l2; V xv = pa * l2 - ba * y; float x2 = dot(xv, xv);
  float y2 = y * y * l2, z2 = z * z * l2; float k = (rr > 0 ? 1.f : rr < 0 ? -1.f : 0.f) * rr * rr * x2;
  if (a2 <= 0) return min(len(pa) - r1, len(p - b) - r2);
  if ((z > 0 ? 1.f : -1.f) * a2 * z2 > k) return sqrtf(x2 + z2) * il2 - r2;
  if ((y > 0 ? 1.f : -1.f) * a2 * y2 < k) return sqrtf(x2 + y2) * il2 - r1;
  return (sqrtf(x2 * a2 * il2) + y * rr) * il2 - r1;
}
static inline float sdBox(V p, V b, float r) {
  V q = v3(fabsf(p.x) - b.x + r, fabsf(p.y) - b.y + r, fabsf(p.z) - b.z + r);
  V m = v3(max(q.x, 0.f), max(q.y, 0.f), max(q.z, 0.f));
  return len(m) + min(max(q.x, max(q.y, q.z)), 0.f) - r;
}

static vector<Scene*> scenes;

static float evalScene(const Scene& S, V p, int* tagOut = nullptr, float* tagW = nullptr, int ntag = 0, float soft = 0);

// Loft: sections stacked along local y. data per section (8): y, cx, cz, rx, rzf, rzb, n (superellipse exp), unused
static float sdLoft(const Scene& S, const Op& o, V p) {
  int off = (int)o.p[0], n = (int)o.p[1]; const float* d = S.data.data() + off; const int W = 8;
  float y0 = d[0], y1 = d[(n - 1) * W];
  float y = clampf(p.y, y0, y1);
  // uniform resampling is done on the python side
  float f = (y - y0) / (y1 - y0) * (n - 1); int i = min((int)f, n - 2); float t = f - i;
  const float *A = d + i * W, *B = A + W; float s[8];
  for (int c = 1; c < 8; c++) s[c] = mixf(A[c], B[c], t);
  float x = p.x - s[1], z = p.z - s[2];
  float rx = max(s[3], 1e-5f), rz = max(z > 0 ? s[4] : s[5], 1e-5f), e = s[6];
  float u = fabsf(x) / rx, w = fabsf(z) / rz, k0, g;
  if (fabsf(e - 2) < 1e-3f) { k0 = sqrtf(u * u + w * w); g = sqrtf(u * u / (rx * rx) + w * w / (rz * rz)); }
  else {
    k0 = powf(powf(u, e) + powf(w, e), 1 / e);
    if (k0 < 1e-6f) g = 0; else { float c = powf(k0, 1 - e); float gu = c * powf(u, e - 1) / rx, gw = c * powf(w, e - 1) / rz; g = sqrtf(gu * gu + gw * gw); }
  }
  float dist = g < 1e-9f ? -min(rx, rz) : k0 * (k0 - 1) / g;
  if (k0 < 0.5f) dist = mixf((k0 - 1) * min(rx, rz), dist, sstep(0.2f, 0.5f, k0));
  dist *= s[7] > 0 ? s[7] : 1;  // slope correction
  float cap = max(y0 - p.y, p.y - y1);
  if (cap > 0) return dist > 0 ? sqrtf(dist * dist + cap * cap) : cap;
  return max(dist, cap);
}

static inline float prim(const Scene& S, const Op& o, V p) {
  if (o.mirror) p.x = fabsf(p.x);
  V q = v3(o.m[0] * p.x + o.m[1] * p.y + o.m[2] * p.z + o.m[3], o.m[4] * p.x + o.m[5] * p.y + o.m[6] * p.z + o.m[7], o.m[8] * p.x + o.m[9] * p.y + o.m[10] * p.z + o.m[11]);
  const float* a = o.p; float d = 1e9f;
  switch (o.type) {
    case T_SPHERE: d = len(q) - a[0]; break;
    case T_ELL: d = sdEll(q, v3(a[0], a[1], a[2])); break;
    case T_SUPER: {
      V r = v3(a[0], a[1], a[2]); float e = a[3];
      float u = fabsf(q.x) / r.x, v = fabsf(q.y) / r.y, w = fabsf(q.z) / r.z;
      float k0 = powf(powf(u, e) + powf(v, e) + powf(w, e), 1 / e);
      float mr = min(r.x, min(r.y, r.z));
      if (k0 < 1e-5f) { d = -mr; break; }
      float c = powf(k0, 1 - e); float g = len(v3(c * powf(u, e - 1) / r.x, c * powf(v, e - 1) / r.y, c * powf(w, e - 1) / r.z));
      d = (k0 - 1) / max(g, 1e-6f); d = max(d, -mr); break;
    }
    case T_CONE: d = sdCone(q, v3(a[0], a[1], a[2]), v3(a[3], a[4], a[5]), a[6], a[7]); break;
    case T_BOX: d = sdBox(q, v3(a[0], a[1], a[2]), a[3]); break;
    case T_TORUS: {
      // ring in xz plane, radius a0, tube a1, arc half-angle a2 (0 = full), arc centred on +z
      float R = a[0], r = a[1];
      if (a[2] > 0) {
        float ang = atan2f(fabsf(q.x), q.z);
        if (ang > a[2]) { V e = v3(R * sinf(a[2]), 0, R * cosf(a[2])); d = len(v3(fabsf(q.x), q.y, q.z) - e) - r; break; }
      }
      float l = sqrtf(q.x * q.x + q.z * q.z) - R; d = sqrtf(l * l + q.y * q.y) - r; break;
    }
    case T_CYL: {  // along y, radius a0 (bottom) a3 (top), half height a1, round a2
      float t = clampf(q.y / a[1] * 0.5f + 0.5f, 0, 1); float R = mixf(a[0], a[3], t) - a[2];
      float dx = sqrtf(q.x * q.x + q.z * q.z) - R, dy = fabsf(q.y) - a[1] + a[2];
      d = min(max(dx, dy), 0.f) + sqrtf(max(dx, 0.f) * max(dx, 0.f) + max(dy, 0.f) * max(dy, 0.f)) - a[2]; break;
    }
    case T_PLANE: d = q.y; break;  // inside below local y=0
    case T_TUBE: {
      int off = (int)a[0], n = (int)a[1]; const float* t = S.data.data() + off; float k = a[2];
      for (int i = 0; i < n - 1; i++) {
        const float *A = t + i * 4, *B = A + 4;
        float e = sdCone(q, v3(A[0], A[1], A[2]), v3(B[0], B[1], B[2]), A[3], B[3]);
        d = k > 0 ? smin(d, e, k) : min(d, e);
      }
      break;
    }
    case T_LOFT: d = sdLoft(S, o, q); break;
    case T_REF: d = evalScene(*scenes[(int)a[0]], q) - a[1]; break;
  }
  return d * o.sc;
}

static inline float bbDist(const Op& o, V p) {
  if (o.mirror) p.x = fabsf(p.x);
  float dx = max(max(o.bb[0] - p.x, p.x - o.bb[3]), 0.f), dy = max(max(o.bb[1] - p.y, p.y - o.bb[4]), 0.f), dz = max(max(o.bb[2] - p.z, p.z - o.bb[5]), 0.f);
  return max(dx, max(dy, dz));
}

static float evalScene(const Scene& S, V p0, int* tagOut, float* tagW, int ntag, float soft) {
  float stack[16]; V pst[16]; int sp = 0; float d = 1e9f; V p = p0;
  const int n = S.ops.size();
  for (int i = 0; i < n; i++) {
    const Op& o = S.ops[i];
    switch (o.type) {
      case T_PUSH: stack[sp] = d; pst[sp] = p; sp++; d = 1e9f; continue;
      case T_WARP: {  // twist / bend handled as simple ops on the point
        // a0 kind
        int kind = (int)o.p[0];
        if (kind == 0) { // gaussian pull: move space so that geometry shifts by (a4,a5,a6) around centre a1..a3 radius a7
          V c = v3(o.p[1], o.p[2], o.p[3]); V dv = v3(o.p[4], o.p[5], o.p[6]); V r = v3(o.p[7], o.p[8], o.p[9]);
          V q = v3((p.x - c.x) / r.x, (p.y - c.y) / r.y, (p.z - c.z) / r.z); if (o.mirror) { q.x = (fabsf(p.x) - c.x) / r.x; if (p.x < 0) dv.x = -dv.x; }
          float w = expf(-dot(q, q)); p = p - dv * w;
        }
        continue;
      }
      case T_NOISE: { if (fabsf(d) < o.p[0] * 4 + 0.02f) d += o.p[0] * fbm(p * o.p[1] + v3(o.p[3], 0, 0), (int)o.p[2]); continue; }
      case T_FOLD: {  // sinusoidal folds: amp a0, freq a1, dir a2..a4, warp a5, warp freq a6, phase a7; masked by ellipsoid? mask centre a8..a10 radius a11..a13
        float w = 1;
        if (o.p[11] > 0) { V q = v3((p.x - o.p[8]) / o.p[11], (p.y - o.p[9]) / o.p[12], (p.z - o.p[10]) / o.p[13]); w = expf(-dot(q, q) * 1.5f); if (w < 0.01f) continue; }
        if (fabsf(d) > 0.1f) continue;
        V dir = v3(o.p[2], o.p[3], o.p[4]);
        float ph = dot(p, dir) * o.p[1] + o.p[7] + o.p[5] * fbm(p * o.p[6], 2);
        float s = sinf(ph); s = o.p[14] > 0 ? (fabsf(s) * 2 - 1) : s;
        d -= o.p[0] * w * s; continue;
      }
      case T_OFFSET: d -= o.p[0]; continue;
      case T_SHELL: d = fabsf(d + o.p[0] * 0.5f) - o.p[0] * 0.5f; continue;
      case T_BUMP: {  // local inflate: centre a0..a2, radii a3..a5, amount a6
        V q = p; if (o.mirror) q.x = fabsf(q.x);
        q = v3((q.x - o.p[0]) / o.p[3], (q.y - o.p[1]) / o.p[4], (q.z - o.p[2]) / o.p[5]);
        float r2 = dot(q, q); if (r2 < 9) d -= o.p[6] * expf(-r2 * 1.5f); continue;
      }
    }
    float e;
    if (o.type == T_POP) { e = d; sp--; d = stack[sp]; p = pst[sp]; }
    else {
      if (!tagW && o.type != T_PLANE && o.type != T_REF) {
        float b = bbDist(o, p);
        if (o.mode == M_UNION && b > 0 && b > d + o.k) continue;
        if (o.mode == M_SUB && b > 0 && b > -d + o.k) continue;
        if (o.mode == M_PAINT) continue;
      }
      e = prim(S, o, p);
    }
    if (tagW && o.tag >= 0 && o.tag < ntag && (o.mode == M_UNION || o.mode == M_PAINT)) tagW[o.tag] = min(tagW[o.tag], e);
    switch (o.mode) {
      case M_UNION: d = d > 1e8f ? e : smin(d, e, o.k); break;
      case M_SUB: d = smax(d, -e, o.k); break;
      case M_INT: d = smax(d, e, o.k); break;
    }
  }
  return d;
}

static V gradS(const Scene& S, V p, float h) {
  V a = v3(1, -1, -1), b = v3(-1, -1, 1), c = v3(-1, 1, -1), d = v3(1, 1, 1);
  return nrm(a * evalScene(S, p + a * h) + b * evalScene(S, p + b * h) + c * evalScene(S, p + c * h) + d * evalScene(S, p + d * h));
}

extern "C" {

int scene_new(const float* ops, int n, const float* data, int nd) {
  Scene* S = new Scene; S->ops.resize(n); S->data.assign(data, data + nd);
  for (int i = 0; i < n; i++) {
    const float* f = ops + i * OPN; Op& o = S->ops[i];
    o.type = f[0]; o.mode = f[1]; o.k = f[2]; o.tag = f[3]; memcpy(o.m, f + 4, 48); o.sc = f[16]; o.mirror = f[17]; memcpy(o.bb, f + 18, 24); memcpy(o.p, f + 24, 64);
  }
  scenes.push_back(S); return scenes.size() - 1;
}
void scene_eval(int s, const float* P, int n, float* out) {
  const Scene& S = *scenes[s];
#pragma omp parallel for schedule(static)
  for (int i = 0; i < n; i++) out[i] = evalScene(S, ld(P, i));
}
void scene_grad(int s, const float* P, int n, float h, float* out) {
  const Scene& S = *scenes[s];
#pragma omp parallel for schedule(static)
  for (int i = 0; i < n; i++) { V g = gradS(S, ld(P, i), h); out[3 * i] = g.x; out[3 * i + 1] = g.y; out[3 * i + 2] = g.z; }
}
void scene_tags(int s, const float* P, int n, int ntag, float* out) {
  const Scene& S = *scenes[s];
#pragma omp parallel for schedule(static)
  for (int i = 0; i < n; i++) { float* w = out + (size_t)i * ntag; for (int t = 0; t < ntag; t++) w[t] = 1e9f; evalScene(S, ld(P, i), nullptr, w, ntag); }
}
// project points onto iso level `iso`
void scene_project(int s, float* P, int n, float iso, int iters, float h) {
  const Scene& S = *scenes[s];
#pragma omp parallel for schedule(static)
  for (int i = 0; i < n; i++) {
    V p = ld(P, i);
    for (int k = 0; k < iters; k++) { float d = evalScene(S, p) - iso; if (fabsf(d) < h * 0.05f) break; V g = gradS(S, p, h); p = p - g * clampf(d, -0.05f, 0.05f); }
    P[3 * i] = p.x; P[3 * i + 1] = p.y; P[3 * i + 2] = p.z;
  }
}
// March along rays. mode 0: from outside inward (first hit). mode 1: from inside outward (first exit).
// mode 2: last exit scanning from far end backwards (outermost surface).
void scene_cast(int s, const float* O, const float* D, int n, float tmax, float iso, int mode, float* out) {
  const Scene& S = *scenes[s];
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) {
    V o = ld(O, i), d = ld(D, i); float res = -1;
    if (mode == 1) {
      float t = 0, prev = 0; float f = evalScene(S, o) - iso;
      for (int k = 0; k < 400 && t < tmax; k++) {
        if (f > 0) { float a = prev, b = t; for (int j = 0; j < 20; j++) { float m = (a + b) / 2; if (evalScene(S, o + d * m) - iso > 0) b = m; else a = m; } res = (a + b) / 2; break; }
        prev = t; t += max(-f * 0.7f, tmax / 2000); f = evalScene(S, o + d * t) - iso;
      }
    } else {
      float t = 0, prev = 0; V oo = o, dd = d;
      if (mode == 2) { oo = o + d * tmax; dd = d * -1; }
      float f = evalScene(S, oo) - iso;
      for (int k = 0; k < 600 && t < tmax; k++) {
        if (f < 0) { float a = prev, b = t; for (int j = 0; j < 20; j++) { float m = (a + b) / 2; if (evalScene(S, oo + dd * m) - iso < 0) b = m; else a = m; } res = (a + b) / 2; if (mode == 2) res = tmax - res; break; }
        prev = t; t += max(f * 0.7f, tmax / 3000); f = evalScene(S, oo + dd * t) - iso;
      }
    }
    out[i] = res;
  }
}
// SDF ambient occlusion
void scene_ao(int s, const float* P, const float* N, int n, float radius, float* out) {
  const Scene& S = *scenes[s];
  const int K = 24; V dirs[K];
  for (int i = 0; i < K; i++) { float z = (i + 0.5f) / K, r = sqrtf(1 - z * z), a = i * 2.39996f; dirs[i] = v3(r * cosf(a), r * sinf(a), z); }
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) {
    V p = ld(P, i), nn = ld(N, i); V t = nrm(cross(nn, fabsf(nn.y) < 0.9f ? v3(0, 1, 0) : v3(1, 0, 0))), b = cross(nn, t);
    float occ = 0, wsum = 0;
    for (int k = 0; k < K; k++) {
      V dl = dirs[k]; V d = t * dl.x + b * dl.y + nn * dl.z; float w = dl.z;
      float vis = 1; float dist = radius * 0.04f;
      for (int j = 0; j < 10 && dist < radius; j++) {
        float f = evalScene(S, p + nn * (radius * 0.01f) + d * dist);
        vis = min(vis, clampf(f / (dist * 0.35f) + 0.3f, 0, 1) + (1 - clampf(f / (dist * 0.35f) + 0.3f, 0, 1)) * (dist / radius) * 0.6f);
        if (f < 0) break;
        dist += max(f, radius * 0.06f);
      }
      occ += w * vis; wsum += w;
    }
    out[i] = occ / wsum;
  }
}

// ------------------------------------------------------------------ surface nets
static vector<float> gV; static vector<int> gF;
int mesh_out(float* V_, int* F_) { if (V_) memcpy(V_, gV.data(), gV.size() * 4); if (F_) memcpy(F_, gF.data(), gF.size() * 4); return 0; }

void scene_mesh(int s, const float* lo, const float* hi, float h, float iso, int* counts) {
  const Scene& S = *scenes[s];
  int nx = ceilf((hi[0] - lo[0]) / h) + 1, ny = ceilf((hi[1] - lo[1]) / h) + 1, nz = ceilf((hi[2] - lo[2]) / h) + 1;
  const int B = 6;
  int bx = (nx + B - 1) / B + 1, by = (ny + B - 1) / B + 1, bz = (nz + B - 1) / B + 1;
  nx = (bx - 1) * B + 1; ny = (by - 1) * B + 1; nz = (bz - 1) * B + 1;
  auto P = [&](float i, float j, float k) { return v3(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); };
  vector<float> C((size_t)bx * by * bz);
#pragma omp parallel for
  for (int k = 0; k < bz; k++) for (int j = 0; j < by; j++) for (int i = 0; i < bx; i++) C[((size_t)k * by + j) * bx + i] = evalScene(S, P(i * B, j * B, k * B)) - iso;
  vector<float> G((size_t)nx * ny * nz, 1e9f);
  auto gi = [&](int i, int j, int k) { return ((size_t)k * ny + j) * nx + i; };
  float thr = h * B * 1.8f;
  vector<char> act((size_t)(bx - 1) * (by - 1) * (bz - 1), 0);
  for (int k = 0; k < bz - 1; k++) for (int j = 0; j < by - 1; j++) for (int i = 0; i < bx - 1; i++) {
    float mn = 1e9f; for (int c = 0; c < 8; c++) mn = min(mn, fabsf(C[((size_t)(k + (c >> 2)) * by + j + ((c >> 1) & 1)) * bx + i + (c & 1)]));
    if (mn < thr) act[((size_t)k * (by - 1) + j) * (bx - 1) + i] = 1;
  }
#pragma omp parallel for schedule(dynamic)
  for (int k = 0; k < bz - 1; k++) for (int j = 0; j < by - 1; j++) for (int i = 0; i < bx - 1; i++) {
    if (!act[((size_t)k * (by - 1) + j) * (bx - 1) + i]) continue;
    for (int c = 0; c <= B; c++) for (int b = 0; b <= B; b++) for (int a = 0; a <= B; a++) {
      int x = i * B + a, y = j * B + b, z = k * B + c; G[gi(x, y, z)] = evalScene(S, P(x, y, z)) - iso;
    }
  }
  // close the border
  for (int k = 0; k < nz; k++) for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) {
    if (i == 0 || j == 0 || k == 0 || i == nx - 1 || j == ny - 1 || k == nz - 1) { float& g = G[gi(i, j, k)]; if (g < 0) g = h * 0.5f; }
  }
  vector<int> cell((size_t)nx * ny * nz, -1);
  gV.clear(); gF.clear();
  static const int E[12][2] = {{0, 1}, {2, 3}, {4, 5}, {6, 7}, {0, 2}, {1, 3}, {4, 6}, {5, 7}, {0, 4}, {1, 5}, {2, 6}, {3, 7}};
  for (int k = 0; k < nz - 1; k++) for (int j = 0; j < ny - 1; j++) for (int i = 0; i < nx - 1; i++) {
    float c[8]; int m = 0; bool bad = false;
    for (int q = 0; q < 8; q++) { c[q] = G[gi(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] > 1e8f) { bad = true; break; } if (c[q] < 0) m |= 1 << q; }
    if (bad || m == 0 || m == 255) continue;
    V acc = v3(0, 0, 0); int cnt = 0;
    for (auto& e : E) {
      float a = c[e[0]], b = c[e[1]]; if ((a < 0) == (b < 0)) continue;
      float t = a / (a - b);
      V pa = v3(e[0] & 1, (e[0] >> 1) & 1, e[0] >> 2), pb = v3(e[1] & 1, (e[1] >> 1) & 1, e[1] >> 2);
      acc = acc + pa + (pb - pa) * t; cnt++;
    }
    acc = acc * (1.f / cnt); V w = P(i + acc.x, j + acc.y, k + acc.z);
    cell[gi(i, j, k)] = gV.size() / 3; gV.push_back(w.x); gV.push_back(w.y); gV.push_back(w.z);
  }
  auto quad = [&](int a, int b, int c, int d, bool flip) {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) swap(b, d);
    V A = ld(gV.data(), a), Bv = ld(gV.data(), b), Cv = ld(gV.data(), c), D = ld(gV.data(), d);
    if (len(A - Cv) < len(Bv - D)) { int f[6] = {a, b, c, a, c, d}; gF.insert(gF.end(), f, f + 6); }
    else { int f[6] = {a, b, d, b, c, d}; gF.insert(gF.end(), f, f + 6); }
  };
  for (int k = 1; k < nz - 1; k++) for (int j = 1; j < ny - 1; j++) for (int i = 1; i < nx - 1; i++) {
    float g0 = G[gi(i, j, k)]; if (g0 > 1e8f) continue; bool in = g0 < 0;
    float g = G[gi(i + 1, j, k)];
    if (g < 1e8f && (g < 0) != in) quad(cell[gi(i, j - 1, k - 1)], cell[gi(i, j, k - 1)], cell[gi(i, j, k)], cell[gi(i, j - 1, k)], !in);
    g = G[gi(i, j + 1, k)];
    if (g < 1e8f && (g < 0) != in) quad(cell[gi(i - 1, j, k - 1)], cell[gi(i - 1, j, k)], cell[gi(i, j, k)], cell[gi(i, j, k - 1)], !in);
    g = G[gi(i, j, k + 1)];
    if (g < 1e8f && (g < 0) != in) quad(cell[gi(i - 1, j - 1, k)], cell[gi(i, j - 1, k)], cell[gi(i, j, k)], cell[gi(i - 1, j, k)], !in);
  }
  counts[0] = gV.size() / 3; counts[1] = gF.size() / 3;
}

// ------------------------------------------------------------------ BVH over triangles
struct Node { V lo, hi; int l, r, start, cnt; };
struct BVH { vector<V> v; vector<int> f; vector<int> idx; vector<Node> nodes; vector<V> cen; };
static vector<BVH*> bvhs;
static int build(BVH& b, int s, int e) {
  Node n; n.lo = v3(1e9, 1e9, 1e9); n.hi = v3(-1e9, -1e9, -1e9); V clo = n.lo, chi = n.hi;
  for (int i = s; i < e; i++) {
    int t = b.idx[i];
    for (int k = 0; k < 3; k++) { V p = b.v[b.f[3 * t + k]]; n.lo = v3(min(n.lo.x, p.x), min(n.lo.y, p.y), min(n.lo.z, p.z)); n.hi = v3(max(n.hi.x, p.x), max(n.hi.y, p.y), max(n.hi.z, p.z)); }
    V c = b.cen[t]; clo = v3(min(clo.x, c.x), min(clo.y, c.y), min(clo.z, c.z)); chi = v3(max(chi.x, c.x), max(chi.y, c.y), max(chi.z, c.z));
  }
  n.l = n.r = -1; n.start = s; n.cnt = e - s; int id = b.nodes.size(); b.nodes.push_back(n);
  if (e - s > 4) {
    V ext = chi - clo; int ax = ext.x > ext.y ? (ext.x > ext.z ? 0 : 2) : (ext.y > ext.z ? 1 : 2); int m = (s + e) / 2;
    nth_element(b.idx.begin() + s, b.idx.begin() + m, b.idx.begin() + e, [&](int a, int c) { return (&b.cen[a].x)[ax] < (&b.cen[c].x)[ax]; });
    int l = build(b, s, m), r = build(b, m, e); b.nodes[id].l = l; b.nodes[id].r = r; b.nodes[id].cnt = 0;
  }
  return id;
}
static inline bool hitBox(const Node& n, V o, V inv, float tmax) {
  float t0 = 0, t1 = tmax;
  for (int a = 0; a < 3; a++) {
    float ta = ((&n.lo.x)[a] - (&o.x)[a]) * (&inv.x)[a], tb = ((&n.hi.x)[a] - (&o.x)[a]) * (&inv.x)[a];
    if (ta > tb) swap(ta, tb); t0 = max(t0, ta); t1 = min(t1, tb); if (t0 > t1) return false;
  }
  return true;
}
static int trace(const BVH& b, V o, V d, float& tmax, float& bu, float& bv, bool any) {
  V inv = v3(1 / (fabsf(d.x) > 1e-12f ? d.x : 1e-12f), 1 / (fabsf(d.y) > 1e-12f ? d.y : 1e-12f), 1 / (fabsf(d.z) > 1e-12f ? d.z : 1e-12f));
  int st[64], sp = 0, hit = -1; st[sp++] = 0;
  while (sp) {
    const Node& n = b.nodes[st[--sp]]; if (!hitBox(n, o, inv, tmax)) continue;
    if (n.cnt) {
      for (int i = n.start; i < n.start + n.cnt; i++) {
        int t = b.idx[i]; V A = b.v[b.f[3 * t]], e1 = b.v[b.f[3 * t + 1]] - A, e2 = b.v[b.f[3 * t + 2]] - A;
        V pv = cross(d, e2); float det = dot(e1, pv); if (fabsf(det) < 1e-14f) continue; float id = 1 / det;
        V tv = o - A; float u = dot(tv, pv) * id; if (u < 0 || u > 1) continue;
        V qv = cross(tv, e1); float v = dot(d, qv) * id; if (v < 0 || u + v > 1) continue;
        float tt = dot(e2, qv) * id; if (tt > 0 && tt < tmax) { tmax = tt; bu = u; bv = v; hit = t; if (any) return hit; }
      }
    } else { st[sp++] = n.l; st[sp++] = n.r; }
  }
  return hit;
}
int bvh_new(const float* P, int nv, const int* F, int nf) {
  BVH* b = new BVH; b->v.resize(nv); memcpy(b->v.data(), P, nv * 12); b->f.assign(F, F + nf * 3); b->idx.resize(nf); b->cen.resize(nf);
  for (int i = 0; i < nf; i++) { b->idx[i] = i; b->cen[i] = (b->v[F[3 * i]] + b->v[F[3 * i + 1]] + b->v[F[3 * i + 2]]) * (1 / 3.f); }
  if (nf) build(*b, 0, nf); bvhs.push_back(b); return bvhs.size() - 1;
}
void bvh_free(int i) { delete bvhs[i]; bvhs[i] = nullptr; }
void bvh_cast(int bi, const float* O, const float* D, int n, float tmax, float* T, int* I, float* UV) {
  const BVH& b = *bvhs[bi];
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) { float t = tmax, u = 0, v = 0; int h = b.nodes.empty() ? -1 : trace(b, ld(O, i), ld(D, i), t, u, v, false); T[i] = h < 0 ? -1 : t; if (I) I[i] = h; if (UV) { UV[2 * i] = u; UV[2 * i + 1] = v; } }
}
void bvh_ao(int bi, const float* P, const float* N, int n, int rays, float radius, float bias, float* out) {
  const BVH& b = *bvhs[bi];
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) {
    V p = ld(P, i), nn = ld(N, i); V t = nrm(cross(nn, fabsf(nn.y) < 0.9f ? v3(0, 1, 0) : v3(1, 0, 0))), bt = cross(nn, t);
    float occ = 0; float rot = hf(i, 3, 7) * 6.283f;
    for (int k = 0; k < rays; k++) {
      float u = (k + 0.5f) / rays, r = sqrtf(u), a = k * 2.39996f + rot; V d = t * (r * cosf(a)) + bt * (r * sinf(a)) + nn * sqrtf(1 - u);
      float tm = radius, bu, bv; if (!b.nodes.empty() && trace(b, p + nn * bias, d, tm, bu, bv, false) >= 0) occ += 1 - (tm / radius) * (tm / radius);
    }
    out[i] = 1 - occ / rays;
  }
}
// closest point on mesh
static V closestTri(V p, V a, V b, V c, float& u, float& v) {
  V ab = b - a, ac = c - a, ap = p - a; float d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) { u = v = 0; return a; }
  V bp = p - b; float d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) { u = 1; v = 0; return b; }
  float vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { u = d1 / (d1 - d3); v = 0; return a + ab * u; }
  V cp = p - c; float d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) { u = 0; v = 1; return c; }
  float vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { u = 0; v = d2 / (d2 - d6); return a + ac * v; }
  float va = d3 * d6 - d5 * d4; if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { float w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); u = 1 - w; v = w; return b + (c - b) * w; }
  float den = 1 / (va + vb + vc); u = vb * den; v = vc * den; return a + ab * u + ac * v;
}
static inline float boxD2(const Node& n, V p) {
  float dx = max(max(n.lo.x - p.x, p.x - n.hi.x), 0.f), dy = max(max(n.lo.y - p.y, p.y - n.hi.y), 0.f), dz = max(max(n.lo.z - p.z, p.z - n.hi.z), 0.f); return dx * dx + dy * dy + dz * dz;
}
void bvh_closest(int bi, const float* P, int n, int* I, float* UV, float* Dd) {
  const BVH& b = *bvhs[bi];
#pragma omp parallel for schedule(dynamic, 64)
  for (int i = 0; i < n; i++) {
    V p = ld(P, i); float best = 1e18f; int hit = -1; float hu = 0, hv = 0; int st[128], sp = 0; if (!b.nodes.empty()) st[sp++] = 0;
    while (sp) {
      const Node& nd = b.nodes[st[--sp]]; if (boxD2(nd, p) >= best) continue;
      if (nd.cnt) for (int k = nd.start; k < nd.start + nd.cnt; k++) {
        int t = b.idx[k]; float u, v; V q = closestTri(p, b.v[b.f[3 * t]], b.v[b.f[3 * t + 1]], b.v[b.f[3 * t + 2]], u, v); float d = dot(q - p, q - p);
        if (d < best) { best = d; hit = t; hu = u; hv = v; }
      } else {
        float dl = boxD2(b.nodes[nd.l], p), dr = boxD2(b.nodes[nd.r], p);
        if (dl < dr) { st[sp++] = nd.r; st[sp++] = nd.l; } else { st[sp++] = nd.l; st[sp++] = nd.r; }
      }
    }
    I[i] = hit; UV[2 * i] = hu; UV[2 * i + 1] = hv; Dd[i] = sqrtf(best);
  }
}

// ------------------------------------------------------------------ UV rasterisation: per texel triangle id and barycentrics
void raster_uv(const float* uv, const int* F, int nf, int W, int H, int* I, float* Bc) {
  for (int i = 0; i < W * H; i++) I[i] = -1;
  for (int t = 0; t < nf; t++) {
    float x[3], y[3];
    for (int k = 0; k < 3; k++) { x[k] = uv[2 * F[3 * t + k]] * W - 0.5f; y[k] = uv[2 * F[3 * t + k] + 1] * H - 0.5f; }
    int x0 = max(0, (int)floorf(min(x[0], min(x[1], x[2])))), x1 = min(W - 1, (int)ceilf(max(x[0], max(x[1], x[2]))));
    int y0 = max(0, (int)floorf(min(y[0], min(y[1], y[2])))), y1 = min(H - 1, (int)ceilf(max(y[0], max(y[1], y[2]))));
    float area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (fabsf(area) < 1e-12f) continue;
    for (int j = y0; j <= y1; j++) for (int i = x0; i <= x1; i++) {
      float w1 = ((i - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j - y[0])) / area;
      float w2 = ((x[1] - x[0]) * (j - y[0]) - (i - x[0]) * (y[1] - y[0])) / area;
      float w0 = 1 - w1 - w2; const float e = -1e-4f;
      if (w0 < e || w1 < e || w2 < e) continue;
      int o = j * W + i; I[o] = t; Bc[2 * o] = w1; Bc[2 * o + 1] = w2;
    }
  }
}

void noise3(const float* P, int n, int kind, int oct, float* out) {
#pragma omp parallel for schedule(static)
  for (int i = 0; i < n; i++) {
    V p = ld(P, i);
    if (kind == 0) out[i] = fbm(p, oct);
    else if (kind == 1) out[i] = vnoise(p);
    else { float a, b, c; worley(p, a, b, c); out[3 * i] = a; out[3 * i + 1] = b; out[3 * i + 2] = c; }
  }
}

// ------------------------------------------------------------------ preview rasteriser
// MVP: column-major 4x4. Outputs colour with simple lighting. attrs per vertex: pos3 nrm3 col3
void preview(const float* P, const float* N, const float* C, int nv, const int* F, int nf, const float* M, const float* eye, int W, int H, float* img, float* zb) {
  vector<float> S((size_t)nv * 4);
  for (int i = 0; i < nv; i++) {
    V p = ld(P, i); float r[4];
    for (int k = 0; k < 4; k++) r[k] = M[k] * p.x + M[4 + k] * p.y + M[8 + k] * p.z + M[12 + k];
    S[4 * i] = (r[0] / r[3] * 0.5f + 0.5f) * W; S[4 * i + 1] = (0.5f - r[1] / r[3] * 0.5f) * H; S[4 * i + 2] = r[2] / r[3]; S[4 * i + 3] = r[3];
  }
  V E = ld(eye, 0), L = nrm(ld(eye, 1)), L2 = nrm(ld(eye, 2));
  for (int t = 0; t < nf; t++) {
    int id[3] = {F[3 * t], F[3 * t + 1], F[3 * t + 2]};
    const float *a = &S[4 * id[0]], *b = &S[4 * id[1]], *c = &S[4 * id[2]];
    if (a[3] <= 0 || b[3] <= 0 || c[3] <= 0) continue;
    int x0 = max(0, (int)floorf(min(a[0], min(b[0], c[0])))), x1 = min(W - 1, (int)ceilf(max(a[0], max(b[0], c[0]))));
    int y0 = max(0, (int)floorf(min(a[1], min(b[1], c[1])))), y1 = min(H - 1, (int)ceilf(max(a[1], max(b[1], c[1]))));
    float area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (fabsf(area) < 1e-9f) continue;
    for (int j = y0; j <= y1; j++) for (int i = x0; i <= x1; i++) {
      float px = i + 0.5f, py = j + 0.5f;
      float w1 = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / area;
      float w2 = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / area; float w0 = 1 - w1 - w2;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      float z = w0 * a[2] + w1 * b[2] + w2 * c[2]; int o = j * W + i; if (z >= zb[o]) continue; zb[o] = z;
      float q0 = w0 / a[3], q1 = w1 / b[3], q2 = w2 / c[3], qs = 1 / (q0 + q1 + q2); q0 *= qs; q1 *= qs; q2 *= qs;
      V n = nrm(ld(N, id[0]) * q0 + ld(N, id[1]) * q1 + ld(N, id[2]) * q2), col = ld(C, id[0]) * q0 + ld(C, id[1]) * q1 + ld(C, id[2]) * q2;
      V p = ld(P, id[0]) * q0 + ld(P, id[1]) * q1 + ld(P, id[2]) * q2; V vd = nrm(E - p);
      if (dot(n, vd) < 0) n = n * -1;
      float d1 = max(0.f, (dot(n, L) + 0.25f) / 1.25f), d2 = max(0.f, dot(n, L2)) * 0.35f, amb = 0.22f + 0.12f * n.y;
      V hv = nrm(L + vd); float sp = powf(max(0.f, dot(n, hv)), 40) * 0.12f;
      float rim = powf(1 - max(0.f, dot(n, vd)), 3) * 0.15f;
      V r = col * (d1 * 0.85f + amb) + mul(col, v3(0.8f, 0.9f, 1.1f)) * d2 + v3(1, 1, 1) * (sp + rim);
      img[3 * o] = r.x; img[3 * o + 1] = r.y; img[3 * o + 2] = r.z;
    }
  }
}

// Laplacian-ish smoothing helper: uniform neighbour averaging with per-vertex weights
void smooth(float* P, int nv, int dim, const int* F, int nf, const float* W, int iters, float lam, float mu) {
  vector<int> cnt(nv + 1, 0); vector<pair<int, int>> ed; ed.reserve(nf * 6);
  for (int t = 0; t < nf; t++) for (int k = 0; k < 3; k++) { int a = F[3 * t + k], b = F[3 * t + (k + 1) % 3]; ed.push_back({a, b}); ed.push_back({b, a}); }
  sort(ed.begin(), ed.end()); ed.erase(unique(ed.begin(), ed.end()), ed.end());
  for (auto& e : ed) cnt[e.first + 1]++; for (int i = 0; i < nv; i++) cnt[i + 1] += cnt[i];
  vector<float> Q((size_t)nv * dim);
  for (int it = 0; it < iters; it++) for (int pass = 0; pass < (mu != 0 ? 2 : 1); pass++) {
    float l = pass ? mu : lam;
#pragma omp parallel for schedule(static)
    for (int i = 0; i < nv; i++) {
      int c = cnt[i + 1] - cnt[i]; float w = (W ? W[i] : 1) * l;
      for (int d = 0; d < dim; d++) {
        float s = 0; for (int k = cnt[i]; k < cnt[i + 1]; k++) s += P[(size_t)ed[k].second * dim + d];
        float v = P[(size_t)i * dim + d]; Q[(size_t)i * dim + d] = c ? v + w * (s / c - v) : v;
      }
    }
    memcpy(P, Q.data(), Q.size() * 4);
  }
}

// ------------------------------------------------------------------ stroke rasteriser for strand textures
// S: x0 y0 w0 x1 y1 w1 a0 a1 id depth t0 t1 (12 floats, pixels; w is half width). out: coverage, id, depth, along.
// Later strokes lie on top. wrap tiles in both directions.
void strokes(const float* S, int n, int W, int H, int wrap, float* out) {
  for (int s = 0; s < n; s++) {
    const float* q = S + s * 12;
    float x0 = q[0], y0 = q[1], w0 = q[2], x1 = q[3], y1 = q[4], w1 = q[5];
    float wm = max(w0, w1) + 1.5f;
    int ax = (int)floorf(min(x0, x1) - wm), bx = (int)ceilf(max(x0, x1) + wm), ay = (int)floorf(min(y0, y1) - wm), by = (int)ceilf(max(y0, y1) + wm);
    float dx = x1 - x0, dy = y1 - y0, l2 = max(dx * dx + dy * dy, 1e-8f);
    for (int y = ay; y <= by; y++) for (int x = ax; x <= bx; x++) {
      int X = x, Y = y;
      if (wrap) { X = ((x % W) + W) % W; Y = ((y % H) + H) % H; } else if (x < 0 || y < 0 || x >= W || y >= H) continue;
      float px = x + 0.5f - x0, py = y + 0.5f - y0, tr = (px * dx + py * dy) / l2;
      // joints between segments of one stroke belong to one segment only
      if ((tr < 0 && q[10] > 0) || (tr >= 1 && q[11] < 1)) continue;
      float t = clampf(tr, 0, 1);
      float ex = px - dx * t, ey = py - dy * t, d = sqrtf(ex * ex + ey * ey), w = mixf(w0, w1, t);
      float c = w < 0.5f ? clampf(1.0f - d, 0, 1) * w * 2 : clampf(w + 0.5f - d, 0, 1);
      c *= mixf(q[6], q[7], t);
      if (c <= 0.002f) continue;
      float* o = out + 4 * ((size_t)Y * W + X);
      float k = o[0] < 1e-4f ? 1.0f : c;
      o[1] = mixf(o[1], q[8], k); o[2] = mixf(o[2], q[9], k); o[3] = mixf(o[3], mixf(q[10], q[11], t), k);
      o[0] = o[0] + c * (1 - o[0]);
    }
  }
}
}
