// Shared pieces of the offline flipbook pipeline: vectors, noise, dense grids and the volume file.
// Volumes are y-up, x fastest, then y, then z.
#pragma once
#include <bits/stdc++.h>
#include <omp.h>
using namespace std;

struct V {
  float x = 0, y = 0, z = 0;
  V() {}
  V(float a, float b, float c) : x(a), y(b), z(c) {}
  V operator+(V o) const { return {x + o.x, y + o.y, z + o.z}; }
  V operator-(V o) const { return {x - o.x, y - o.y, z - o.z}; }
  V operator*(float s) const { return {x * s, y * s, z * s}; }
  V operator*(V o) const { return {x * o.x, y * o.y, z * o.z}; }
  V &operator+=(V o) { x += o.x; y += o.y; z += o.z; return *this; }
  float operator[](int i) const { return i == 0 ? x : i == 1 ? y : z; }
};
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V nrm(V a) { return a * (1 / max(len(a), 1e-9f)); }
static inline float sat(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline V mixv(V a, V b, float t) { return a + (b - a) * t; }
static inline float ss(float a, float b, float x) { float t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }
static inline uint32_t hsh(uint32_t x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
static inline float rnd(uint32_t x) { return (hsh(x) & 0xffffff) / 16777216.f; }

// key=value arguments
static map<string, string> ARGS;
static void parseArgs(int argc, char **argv, int from) {
  for (int i = from; i < argc; i++) { string s = argv[i]; size_t e = s.find('='); if (e != string::npos) ARGS[s.substr(0, e)] = s.substr(e + 1); }
}
static float K(const string &k, float d) { auto i = ARGS.find(k); return i == ARGS.end() ? d : atof(i->second.c_str()); }
static string KS(const string &k, const string &d) { auto i = ARGS.find(k); return i == ARGS.end() ? d : i->second; }

// ------------------------------------------------------------------ noise
static uint8_t perm[512];
static V grad[256];
static void initNoise(int seed) {
  mt19937 r(seed); vector<int> p(256); iota(p.begin(), p.end(), 0); shuffle(p.begin(), p.end(), r);
  for (int i = 0; i < 512; i++) perm[i] = p[i & 255];
  normal_distribution<float> n;
  for (int i = 0; i < 256; i++) grad[i] = nrm({n(r), n(r), n(r)});
}
static inline float fade5(float t) { return t * t * t * (t * (t * 6 - 15) + 10); }
static float noise(V p) {
  float fx = floorf(p.x), fy = floorf(p.y), fz = floorf(p.z);
  int X = (int)fx & 255, Y = (int)fy & 255, Z = (int)fz & 255;
  float x = p.x - fx, y = p.y - fy, z = p.z - fz, u = fade5(x), v = fade5(y), w = fade5(z);
  auto g = [&](int i, int j, int k) { V q = grad[perm[perm[perm[X + i] + Y + j] + Z + k]]; return q.x * (x - i) + q.y * (y - j) + q.z * (z - k); };
  return mixf(mixf(mixf(g(0, 0, 0), g(1, 0, 0), u), mixf(g(0, 1, 0), g(1, 1, 0), u), v), mixf(mixf(g(0, 0, 1), g(1, 0, 1), u), mixf(g(0, 1, 1), g(1, 1, 1), u), v), w) * 1.6f;
}
static inline V rotp(V p) { return V(0.80f * p.y + 0.60f * p.z, -0.80f * p.x + 0.36f * p.y - 0.48f * p.z, -0.60f * p.x - 0.48f * p.y + 0.64f * p.z) * 2.03f + V(17.1f, 3.7f, 9.2f); }
static float fbm(V p, int o, float g = 0.5f) { float s = 0, a = 0.5f; for (int i = 0; i < o; i++) { s += a * noise(p); p = rotp(p); a *= g; } return s; }
static float billow(V p, int o) { float s = 0, a = 0.5f; for (int i = 0; i < o; i++) { s += a * fabsf(noise(p)); p = rotp(p); a *= 0.5f; } return s; }
static float ridge(V p, int o) { float s = 0, a = 0.5f; for (int i = 0; i < o; i++) { float r = 1 - min(1.f, fabsf(noise(p)) * 1.6f); s += a * r * r; p = rotp(p); a *= 0.5f; } return s; }
static float worley(V p) {
  int X = floorf(p.x), Y = floorf(p.y), Z = floorf(p.z); float best = 9;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    uint32_t h = hsh((uint32_t)(X + i) * 73856093u ^ (uint32_t)(Y + j) * 19349663u ^ (uint32_t)(Z + k) * 83492791u);
    V d(X + i + (h & 1023) / 1023.f - p.x, Y + j + ((h >> 10) & 1023) / 1023.f - p.y, Z + k + ((h >> 20) & 1023) / 1023.f - p.z);
    best = min(best, dot(d, d));
  }
  return sat(1 - sqrtf(best));
}
static float lobes(V p) { return worley(p) * 0.55f + worley(p * 2.3f + V(7, 3, 1)) * 0.3f + worley(p * 5.1f + V(1, 9, 4)) * 0.15f; }
static V curl(V p) {
  const float e = 0.05f;
  auto pot = [&](V q) { return V(noise(q), noise(q + V(31.4f, 7.1f, 3.3f)), noise(q + V(-11.f, 19.7f, 41.f))); };
  V dx = (pot(p + V(e, 0, 0)) - pot(p - V(e, 0, 0))) * (0.5f / e), dy = (pot(p + V(0, e, 0)) - pot(p - V(0, e, 0))) * (0.5f / e), dz = (pot(p + V(0, 0, e)) - pot(p - V(0, 0, e))) * (0.5f / e);
  return {dy.z - dz.y, dz.x - dx.z, dx.y - dy.x};
}

// ------------------------------------------------------------------ grid
struct Grid {
  int nx = 0, ny = 0, nz = 0; vector<float> d;
  Grid() {}
  Grid(int a, int b, int c, float v = 0) : nx(a), ny(b), nz(c), d((size_t)a * b * c, v) {}
  bool empty() const { return d.empty(); }
  inline size_t id(int i, int j, int k) const { return ((size_t)k * ny + j) * nx + i; }
  inline float &at(int i, int j, int k) { return d[id(i, j, k)]; }
  inline float at(int i, int j, int k) const { return d[id(i, j, k)]; }
  inline float cl(int i, int j, int k) const { return d[id(clamp(i, 0, nx - 1), clamp(j, 0, ny - 1), clamp(k, 0, nz - 1))]; }
  float s(float x, float y, float z) const {
    x = clamp(x, 0.f, nx - 1.001f); y = clamp(y, 0.f, ny - 1.001f); z = clamp(z, 0.f, nz - 1.001f);
    int i = (int)x, j = (int)y, k = (int)z; float u = x - i, v = y - j, w = z - k;
    const float *p = &d[id(i, j, k)]; size_t sy = nx, sz = (size_t)nx * ny;
    return mixf(mixf(mixf(p[0], p[1], u), mixf(p[sy], p[sy + 1], u), v), mixf(mixf(p[sz], p[sz + 1], u), mixf(p[sz + sy], p[sz + sy + 1], u), v), w);
  }
  float s(V p) const { return s(p.x, p.y, p.z); }
  float out(V p) const { // zero outside
    if (p.x < -0.5f || p.y < -0.5f || p.z < -0.5f || p.x > nx - 0.5f || p.y > ny - 0.5f || p.z > nz - 0.5f) return 0;
    return s(p);
  }
  void mm(V p, float &lo, float &hi) const {
    int i = clamp((int)floorf(p.x), 0, nx - 2), j = clamp((int)floorf(p.y), 0, ny - 2), k = clamp((int)floorf(p.z), 0, nz - 2);
    lo = 1e30f; hi = -1e30f;
    for (int c = 0; c < 8; c++) { float v = at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2)); lo = min(lo, v); hi = max(hi, v); }
  }
  float peak() const { float m = 0; for (float v : d) m = max(m, v); return m; }
};
#define FORALL(g) _Pragma("omp parallel for collapse(2) schedule(static)") for (int k = 0; k < (g).nz; k++) for (int j = 0; j < (g).ny; j++) for (int i = 0; i < (g).nx; i++)

static Grid blurred(const Grid &g, float sigma) {
  Grid a = g; if (sigma <= 0.05f || g.empty()) return a;
  if (sigma < 1.2f) {
    Grid b = g; int n = max(1, (int)ceilf(sigma * sigma / 0.6f)); float w = min(0.33f, sigma * sigma * 0.5f / n);
    for (int it = 0; it < n; it++) for (int ax = 0; ax < 3; ax++) {
      FORALL(a) { int x = ax == 0, y = ax == 1, z = ax == 2; b.at(i, j, k) = a.at(i, j, k) * (1 - 2 * w) + w * (a.cl(i - x, j - y, k - z) + a.cl(i + x, j + y, k + z)); }
      swap(a.d, b.d);
    }
    return a;
  }
  int r = max(1, (int)roundf(sqrtf(sigma * sigma * 4 + 1) / 2 - 0.5f));
  int n[3] = {g.nx, g.ny, g.nz}; size_t st[3] = {1, (size_t)g.nx, (size_t)g.nx * g.ny};
  for (int pass = 0; pass < 3; pass++) for (int ax = 0; ax < 3; ax++) {
    int A = (ax + 1) % 3, B = (ax + 2) % 3, N = n[ax];
#pragma omp parallel
    {
      vector<float> line(N);
#pragma omp for collapse(2)
      for (int u = 0; u < n[A]; u++) for (int v = 0; v < n[B]; v++) {
        float *p = &a.d[u * st[A] + v * st[B]];
        for (int i = 0; i < N; i++) line[i] = p[i * st[ax]];
        auto at = [&](int i) { return line[clamp(i, 0, N - 1)]; };
        float s = 0; for (int i = -r; i <= r; i++) s += at(i);
        for (int i = 0; i < N; i++) { p[i * st[ax]] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); }
      }
    }
  }
  return a;
}

// Volume file: 'FXV1', int32 nx ny nz nch, float32 ox oy oz (position of voxel 0 in source units),
// float32 vox (source units per voxel), then nch float32 channels: density, heat, flame.
struct Volume { Grid ch[3]; V org; float vox = 1; int nch = 0; };
static bool readVol(const string &fn, Volume &v) {
  FILE *f = fopen(fn.c_str(), "rb"); if (!f) return false;
  char m[4]; int h[4]; float o[4];
  if (fread(m, 1, 4, f) != 4 || memcmp(m, "FXV1", 4) || fread(h, 4, 4, f) != 4 || fread(o, 4, 4, f) != 4) { fclose(f); return false; }
  v.nch = h[3]; v.org = V(o[0], o[1], o[2]); v.vox = o[3];
  for (int c = 0; c < 3; c++) {
    v.ch[c] = Grid(h[0], h[1], h[2]);
    if (c < h[3] && fread(v.ch[c].d.data(), 4, v.ch[c].d.size(), f) != v.ch[c].d.size()) { fclose(f); return false; }
  }
  fclose(f); return true;
}
static void writeVol(const string &fn, const Volume &v) {
  const Grid &g = v.ch[0]; int h[4] = {g.nx, g.ny, g.nz, v.nch}; float o[4] = {v.org.x, v.org.y, v.org.z, v.vox};
  FILE *f = fopen(fn.c_str(), "wb"); fwrite("FXV1", 1, 4, f); fwrite(h, 4, 4, f); fwrite(o, 4, 4, f);
  for (int c = 0; c < v.nch; c++) fwrite(v.ch[c].d.data(), 4, v.ch[c].d.size(), f);
  fclose(f);
}
