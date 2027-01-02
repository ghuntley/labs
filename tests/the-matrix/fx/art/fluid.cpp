// Offline 3D fluid simulation and volumetric renderer for the fx flipbooks.
//   g++ -O3 -march=native -fopenmp fluid.cpp -o fluid
//   fluid <kind> <res> <frames> <out.f32> [seed]
// kinds: smoke (6-way puff), wisp (thin 6-way), blast (explosion), roll (rolling fire), flame (looping fire)
// Output layout per pixel is documented beside each renderer.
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
};
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V nrm(V a) { return a * (1 / max(len(a), 1e-9f)); }
static inline float sat(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline float ss(float a, float b, float x) { float t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }
static inline uint32_t hsh(uint32_t x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
static inline float rnd(uint32_t x) { return (hsh(x) & 0xffffff) / 16777216.f; }

static float E_(const char *k, float d) { const char *v = getenv(k); return v ? atof(v) : d; }
static uint8_t perm[512];
static V grad[256];
static void initNoise(int seed) {
  mt19937 r(seed); vector<int> p(256); iota(p.begin(), p.end(), 0); shuffle(p.begin(), p.end(), r);
  for (int i = 0; i < 512; i++) perm[i] = p[i & 255];
  normal_distribution<float> n;
  for (int i = 0; i < 256; i++) grad[i] = nrm({n(r), n(r), n(r)});
}
static inline float fade(float t) { return t * t * t * (t * (t * 6 - 15) + 10); }
static float noise(V p) {
  float fx = floorf(p.x), fy = floorf(p.y), fz = floorf(p.z);
  int X = (int)fx & 255, Y = (int)fy & 255, Z = (int)fz & 255;
  float x = p.x - fx, y = p.y - fy, z = p.z - fz, u = fade(x), v = fade(y), w = fade(z);
  auto g = [&](int i, int j, int k) { V q = grad[perm[perm[perm[X + i] + Y + j] + Z + k]]; return q.x * (x - i) + q.y * (y - j) + q.z * (z - k); };
  return mixf(mixf(mixf(g(0, 0, 0), g(1, 0, 0), u), mixf(g(0, 1, 0), g(1, 1, 0), u), v), mixf(mixf(g(0, 0, 1), g(1, 0, 1), u), mixf(g(0, 1, 1), g(1, 1, 1), u), v), w) * 1.6f;
}
static inline V rotp(V p) { return V(0.80f * p.y + 0.60f * p.z, -0.80f * p.x + 0.36f * p.y - 0.48f * p.z, -0.60f * p.x - 0.48f * p.y + 0.64f * p.z) * 2.02f + V(17.1f, 3.7f, 9.2f); }
static float fbm(V p, int o, float g = 0.5f) { float s = 0, a = 0.5f; for (int i = 0; i < o; i++) { s += a * noise(p); p = rotp(p); a *= g; } return s; }
static float billow(V p, int o) { float s = 0, a = 0.5f; for (int i = 0; i < o; i++) { s += a * fabsf(noise(p)); p = rotp(p); a *= 0.5f; } return s; }
// inverted cellular noise: rounded lobes
static float worley(V p) {
  int X = floorf(p.x), Y = floorf(p.y), Z = floorf(p.z); float best = 9;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    uint32_t h = hsh((X + i) * 73856093u ^ (Y + j) * 19349663u ^ (Z + k) * 83492791u);
    V c(X + i + (h & 1023) / 1023.f, Y + j + ((h >> 10) & 1023) / 1023.f, Z + k + ((h >> 20) & 1023) / 1023.f);
    V d = c - p; best = min(best, dot(d, d));
  }
  return sat(1 - sqrtf(best));
}
static float lobes3(V p) { return worley(p) * 0.55f + worley(p * 2.3f + V(7, 3, 1)) * 0.3f + worley(p * 5.1f + V(1, 9, 4)) * 0.15f; }
static V curl(V p) {
  const float e = 0.05f;
  auto pot = [&](V q) { return V(noise(q), noise(q + V(31.4f, 7.1f, 3.3f)), noise(q + V(-11.f, 19.7f, 41.f))); };
  V dx = (pot(p + V(e, 0, 0)) - pot(p - V(e, 0, 0))) * (0.5f / e), dy = (pot(p + V(0, e, 0)) - pot(p - V(0, e, 0))) * (0.5f / e), dz = (pot(p + V(0, 0, e)) - pot(p - V(0, 0, e))) * (0.5f / e);
  return {dy.z - dz.y, dz.x - dx.z, dx.y - dy.x};
}

// ------------------------------------------------------------------ grid
struct Grid {
  int nx, ny, nz; vector<float> d;
  Grid() : nx(0), ny(0), nz(0) {}
  Grid(int a, int b, int c) : nx(a), ny(b), nz(c), d((size_t)a * b * c, 0.f) {}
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
  void mm(V p, float &lo, float &hi) const {
    int i = clamp((int)p.x, 0, nx - 2), j = clamp((int)p.y, 0, ny - 2), k = clamp((int)p.z, 0, nz - 2);
    lo = 1e30f; hi = -1e30f;
    for (int c = 0; c < 8; c++) { float v = at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2)); lo = min(lo, v); hi = max(hi, v); }
  }
};
#define FORALL(g) _Pragma("omp parallel for collapse(2) schedule(static)") for (int k = 0; k < g.nz; k++) for (int j = 0; j < g.ny; j++) for (int i = 0; i < g.nx; i++)

struct Sim {
  int nx, ny, nz;
  Grid u, v, w, den, tmp, fuel, prs, div, src, t1, t2;
  // advected texture coordinates for sub-grid detail
  Grid tx, ty, tz;
  bool floor = false;
  float buoy = 1, weight = 0, vort = 0.3f, cool = 1, diss = 0.1f, burn = 0, heat = 1, soot = 0.5f, expand = 0, damp = 0.1f, turb = 0, turbF = 0.1f, time = 0, sharp = 1;
  int iters = 40; bool carry = true;
  Sim(int a, int b, int c) : nx(a), ny(b), nz(c) {
    for (Grid *g : {&u, &v, &w, &den, &tmp, &fuel, &prs, &div, &src, &t1, &t2, &tx, &ty, &tz}) *g = Grid(a, b, c);
    FORALL(tx) { tx.at(i, j, k) = i; ty.at(i, j, k) = j; tz.at(i, j, k) = k; }
  }
  V vel(V p) const { return {u.s(p), v.s(p), w.s(p)}; }
  Grid t3;
  void adv(Grid &g, float dt, bool mc = true) {
    if (t3.d.empty()) t3 = Grid(nx, ny, nz);
    FORALL(g) {
      V p(i, j, k), a = vel(p), m = p - a * (0.5f * dt);
      t1.at(i, j, k) = g.s(p - vel(m) * dt);
    }
    if (!mc) { swap(g.d, t1.d); return; }
    FORALL(g) { V p(i, j, k); t2.at(i, j, k) = t1.s(p + vel(p) * dt); }
    FORALL(g) {
      V p(i, j, k), a = vel(p), m = p - a * (0.5f * dt), b = p - vel(m) * dt;
      float lo, hi; g.mm(b, lo, hi);
      float r = t1.at(i, j, k) + 0.5f * sharp * (g.at(i, j, k) - t2.at(i, j, k));
      t3.at(i, j, k) = clamp(r, lo, hi);
    }
    swap(g.d, t3.d);
  }
  void project() {
    FORALL(div) {
      float l = u.cl(i - 1, j, k), r = u.cl(i + 1, j, k), b = (floor && j == 0) ? 0 : v.cl(i, j - 1, k), t = v.cl(i, j + 1, k), f = w.cl(i, j, k - 1), bk = w.cl(i, j, k + 1);
      div.at(i, j, k) = 0.5f * (r - l + t - b + bk - f) - src.at(i, j, k);
    }
    for (int it = 0; it < iters; it++)
      for (int c = 0; c < 2; c++) {
#pragma omp parallel for collapse(2)
        for (int k = 0; k < nz; k++) for (int j = 0; j < ny; j++) for (int i = (j + k + c) & 1; i < nx; i += 2) {
          auto P = [&](int a, int b, int cc) -> float {
            if (floor && b < 0) return prs.at(a, 0, cc);
            if (a < 0 || b < 0 || cc < 0 || a >= nx || b >= ny || cc >= nz) return 0;
            return prs.at(a, b, cc);
          };
          float s = (P(i - 1, j, k) + P(i + 1, j, k) + P(i, j - 1, k) + P(i, j + 1, k) + P(i, j, k - 1) + P(i, j, k + 1) - div.at(i, j, k)) / 6.f;
          float &p = prs.at(i, j, k); p += 1.3f * (s - p);
        }
      }
    FORALL(u) {
      auto P = [&](int a, int b, int cc) -> float {
        if (floor && b < 0) return prs.at(a, 0, cc);
        if (a < 0 || b < 0 || cc < 0 || a >= nx || b >= ny || cc >= nz) return 0;
        return prs.at(a, b, cc);
      };
      u.at(i, j, k) -= 0.5f * (P(i + 1, j, k) - P(i - 1, j, k));
      v.at(i, j, k) -= 0.5f * (P(i, j + 1, k) - P(i, j - 1, k));
      w.at(i, j, k) -= 0.5f * (P(i, j, k + 1) - P(i, j, k - 1));
      if (floor && j == 0 && v.at(i, j, k) < 0) v.at(i, j, k) = 0;
    }
  }
  void confine(float dt) {
    if (vort <= 0) return;
    Grid cx(nx, ny, nz), cy(nx, ny, nz), cz(nx, ny, nz), cm(nx, ny, nz);
#pragma omp parallel for collapse(2)
    for (int k = 1; k < nz - 1; k++) for (int j = 1; j < ny - 1; j++) for (int i = 1; i < nx - 1; i++) {
      V c(0.5f * (w.at(i, j + 1, k) - w.at(i, j - 1, k) - v.at(i, j, k + 1) + v.at(i, j, k - 1)),
          0.5f * (u.at(i, j, k + 1) - u.at(i, j, k - 1) - w.at(i + 1, j, k) + w.at(i - 1, j, k)),
          0.5f * (v.at(i + 1, j, k) - v.at(i - 1, j, k) - u.at(i, j + 1, k) + u.at(i, j - 1, k)));
      cx.at(i, j, k) = c.x; cy.at(i, j, k) = c.y; cz.at(i, j, k) = c.z; cm.at(i, j, k) = len(c);
    }
#pragma omp parallel for collapse(2)
    for (int k = 2; k < nz - 2; k++) for (int j = 2; j < ny - 2; j++) for (int i = 2; i < nx - 2; i++) {
      V g(cm.at(i + 1, j, k) - cm.at(i - 1, j, k), cm.at(i, j + 1, k) - cm.at(i, j - 1, k), cm.at(i, j, k + 1) - cm.at(i, j, k - 1));
      V f = cross(nrm(g), V(cx.at(i, j, k), cy.at(i, j, k), cz.at(i, j, k))) * (vort * dt);
      u.at(i, j, k) += f.x; v.at(i, j, k) += f.y; w.at(i, j, k) += f.z;
    }
  }
  void step(float dt) {
    if (time == 0) { vort = E_("VORT", vort); turb = E_("TURB", turb); buoy = E_("BUOY", buoy); cool = E_("COOL", cool); damp = E_("DAMP", damp); expand = E_("EXP", expand); turbF = E_("TF", turbF); burn = E_("BURN", burn); soot = E_("SOOT", soot); heat = E_("HEAT", heat); }
    time += dt;
    FORALL(u) {
      size_t n = u.id(i, j, k);
      float s = 0;
      if (burn > 0 && fuel.d[n] > 0) {
        float b = min(fuel.d[n], burn * dt * (0.4f + fuel.d[n]));
        fuel.d[n] -= b; tmp.d[n] = min(tmp.d[n] + b * heat, 2.5f); den.d[n] += b * soot; s = b * expand / dt;
      }
      src.d[n] = s;
      v.d[n] += (buoy * tmp.d[n] - weight * den.d[n]) * dt;
      if (turb > 0 && (den.d[n] > 0.01f || tmp.d[n] > 0.02f)) {
        V c = curl(V(i, j, k) * turbF + V(0, -time * 0.7f, time * 0.3f)) * (turb * dt * sat(den.d[n] * 3 + tmp.d[n] * 2));
        u.d[n] += c.x; v.d[n] += c.y; w.d[n] += c.z;
      }
      float k1 = expf(-damp * dt); u.d[n] *= k1; v.d[n] *= k1; w.d[n] *= k1;
      // radiative-ish cooling: hot gas cools faster
      float T = tmp.d[n]; tmp.d[n] = max(0.f, T - cool * dt * (0.25f + T * T * 0.6f) * (T > 0 ? 1 : 0));
      den.d[n] *= expf(-diss * dt);
    }
    confine(dt);
    project();
    adv(den, dt); adv(tmp, dt); if (burn > 0) adv(fuel, dt);
    if (carry) { adv(tx, dt, false); adv(ty, dt, false); adv(tz, dt, false); }
    Grid nu = u, nv = v, nw = w;
    adv(nu, dt, false); adv(nv, dt, false); adv(nw, dt, false);
    swap(u.d, nu.d); swap(v.d, nv.d); swap(w.d, nw.d);
  }
};

static void savef(const string &fn, const vector<float> &d) { FILE *f = fopen(fn.c_str(), "wb"); fwrite(d.data(), 4, d.size(), f); fclose(f); }

// ------------------------------------------------------------------ rendering
struct Look {
  float gain = 1, cut = 0, detail = 0, freq = 0.1f, erode = 0, follow = 0.3f, drift = 0, grow = 1, edge = 6;
  float tCut = 0.3f, tGain = 1, lace = 0, crisp = 0, wisp = 0, crev = 0;
  V ctr;
};
struct Vol { Grid D, T; float up; };

// Resample the simulation into a finer volume with flow-carried billow detail.
static Vol bake(const Sim &S, const Look &L, float up, bool temp) {
  Vol o; o.up = up; int nx = S.nx * up, ny = S.ny * up, nz = S.nz * up;
  o.D = Grid(nx, ny, nz); if (temp) o.T = Grid(nx, ny, nz);
  FORALL(o.D) {
    V p = V(i + .5f, j + .5f, k + .5f) * (1 / up) - V(.5f, .5f, .5f);
    float m = S.floor ? min({p.x, p.z, S.nx - 1 - p.x, S.ny - 1 - p.y, S.nz - 1 - p.z}) : min({p.x, p.y, p.z, S.nx - 1 - p.x, S.ny - 1 - p.y, S.nz - 1 - p.z});
    m = ss(0, L.edge, m); if (m <= 0) continue;
    float d0 = S.den.s(p), t0 = temp ? S.tmp.s(p) : 0;
    if (d0 < 0.004f && t0 < L.tCut * 0.4f) continue;
    V base = L.ctr + (p - L.ctr) * (1 / L.grow) - V(0, L.drift * S.time, 0);
    V adv(S.tx.s(p), S.ty.s(p), S.tz.s(p));
    V c = (base + (adv - base) * L.follow) * L.freq;
    V q = p;
    if (L.detail > 0) q = p + V(fbm(c, 3), fbm(c + V(9.1f, 3.3f, 1.7f), 3), fbm(c + V(-4.2f, 8.8f, 5.5f), 3)) * L.detail;
    float d = S.den.s(q) * L.gain, lobe = 0.45f;
    if (L.erode > 0 && d > 0) {
      V cw = c * 1.3f + V(fbm(c * 0.7f, 2), fbm(c * 0.7f + V(4, 4, 4), 2), 0) * 0.8f;
      float b = L.wisp > 0 ? billow(cw * 1.2f, 4) * 1.6f : lobes3(cw); // ~0.1..0.8
      lobe = b;
      d = d * (1 + L.erode * 0.5f) - L.erode * (0.75f - b) * 1.6f;
    }
    d = max(0.f, d - L.cut);
    if (L.crisp > 0) d = mixf(d, ss(0, 0.5f, d) * max(d, 0.6f), L.crisp);
    o.D.at(i, j, k) = d * m;
    if (temp) {
      float t = S.tmp.s(q);
      if (L.lace > 0 && t > L.tCut * 0.4f) {
        V c2 = c * 1.5f + V(fbm(c, 2), 0, 0) * 1.5f;
        float r = 1 - fabsf(noise(c2)); r = r * r * r;
        float r2 = 1 - fabsf(noise(c2 * 2.1f + V(5, 5, 5))); r2 = r2 * r2 * r2;
        float bl = billow(c2 * 0.8f, 3);
        float crev = sat((0.55f - lobe) * 2.5f);
        t *= mixf(1.f, 0.5f + 0.6f * r + 0.3f * r2 + (0.3f - bl) * 1.0f + crev * L.crev, L.lace);
      }
      o.T.at(i, j, k) = max(0.f, t - L.tCut) * L.tGain * m;
    }
  }
  return o;
}

static const V DIRS[6] = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}};
// ext is per sim cell
static Grid lightGrid(const Vol &o, V dir, float ext, float amb) {
  const Grid &D = o.D; Grid L(D.nx, D.ny, D.nz);
  FORALL(D) {
    if (D.at(i, j, k) < 1e-3f) { L.at(i, j, k) = -1; continue; }
    V p(i, j, k); float od = 0, st = 0.8f;
    for (int s = 0; s < 16; s++) {
      p += dir * st;
      if (p.x < 0 || p.y < 0 || p.z < 0 || p.x > D.nx - 1 || p.y > D.ny - 1 || p.z > D.nz - 1) break;
      od += D.s(p) * st; st *= 1.28f;
    }
    od *= ext / o.up;
    L.at(i, j, k) = amb + (1 - amb) * (0.6f * expf(-od) + 0.4f * expf(-od * 0.22f));
  }
  // fill empty cells next to filled ones so trilinear lookups stay valid
  Grid F = L;
  FORALL(D) {
    if (L.at(i, j, k) >= 0) continue;
    float s = 0; int n = 0;
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) { float v = L.cl(i + a, j + b, k + c); if (v >= 0) { s += v; n++; } }
    F.at(i, j, k) = n ? s / n : 1;
  }
  return F;
}

// Channels: +x -x +y -y +z -z alpha
static void renderSix(const Sim &S, const Look &Lk, int res, float ext, float amb, float *out, V ctr, float half) {
  Vol o = bake(S, Lk, 1.5f, false);
  Grid L[6]; for (int l = 0; l < 6; l++) L[l] = lightGrid(o, DIRS[l], ext, amb);
#pragma omp parallel for schedule(dynamic, 2)
  for (int y = 0; y < res; y++) for (int x = 0; x < res; x++) {
    float a = (x + .5f) / res * 2 - 1, b = 1 - (y + .5f) / res * 2;
    int N = o.D.nz; float dz = 1.f / o.up, T = 1, acc[6] = {0}, jt = rnd(x * 7919 + y * 104729) * 0.5f;
    for (int s = 0; s < N && T > 0.01f; s++) {
      V p = (V(ctr.x + a * half, ctr.y + b * half, 0) + V(.5f, .5f, 0)) * o.up - V(.5f, .5f, 0); p.z = N - 1 - (s + jt);
      float d = o.D.s(p); if (d <= 1e-3f) continue;
      float al = 1 - expf(-d * ext * dz);
      for (int l = 0; l < 6; l++) acc[l] += T * al * L[l].s(p);
      T *= 1 - al;
    }
    float al = 1 - T; float *q = out + ((size_t)y * res + x) * 7;
    for (int l = 0; l < 6; l++) q[l] = al > 1e-3f ? acc[l] / al : 0.6f;
    q[6] = al * ss(1.0f, 0.88f, max(fabsf(a), fabsf(b)));
  }
}

// Channels: emission (premultiplied), light top, light +x, alpha, light front
static void renderFire(const Sim &S, const Look &Lk, int W, int H, float ext, float fireExt, float emit, float *out, V ctr, float half) {
  Vol o = bake(S, Lk, 1.5f, true);
  Grid L1 = lightGrid(o, nrm({0.2f, 1, 0.3f}), ext, 0.1f), L2 = lightGrid(o, DIRS[0], ext, 0.1f), L3 = lightGrid(o, DIRS[4], ext, 0.1f);
#pragma omp parallel for schedule(dynamic, 2)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    float a = (x + .5f) / W * 2 - 1, b = 1 - (y + .5f) / H * 2;
    int N = o.D.nz; float dz = 1.f / o.up, T = 1, E = 0, l1 = 0, l2 = 0, l3 = 0, ws = 0, jt = rnd(x * 7919 + y * 104729) * 0.5f;
    for (int s = 0; s < N && T > 0.01f; s++) {
      V p = (V(ctr.x + a * half * W / H, ctr.y + b * half, 0) + V(.5f, .5f, 0)) * o.up - V(.5f, .5f, 0); p.z = N - 1 - (s + jt);
      float d = o.D.s(p), t = o.T.s(p);
      if (d <= 1e-3f && t <= 1e-3f) continue;
      float es = d * ext, ef = min(t, 1.5f) * fireExt, e = es + ef;
      E += T * (t * t * 1.2f + t * 0.3f) * emit * dz;
      float al = 1 - expf(-e * dz);
      if (d > 1e-3f) { float w = T * al; l1 += w * L1.s(p); l2 += w * L2.s(p); l3 += w * L3.s(p); ws += w; }
      T *= 1 - al;
    }
    float edge = ss(1.0f, 0.9f, max(fabsf(a), fabsf(b)));
    float *q = out + ((size_t)y * W + x) * 5;
    q[0] = E * edge; q[1] = ws > 1e-3f ? l1 / ws : 0.7f; q[2] = ws > 1e-3f ? l2 / ws : 0.7f; q[3] = (1 - T) * edge; q[4] = ws > 1e-3f ? l3 / ws : 0.7f;
  }
}

struct Blob { V c; float r; V v; float w; };

#ifndef FLUID_LIB
int main(int argc, char **argv) {
  string kind = argv[1]; int res = atoi(argv[2]), F = atoi(argv[3]); string out = argv[4]; int seed = argc > 5 ? atoi(argv[5]) : 1;
  int G = argc > 6 ? atoi(argv[6]) : 80;
  initNoise(seed * 17 + 3); mt19937 R(seed * 101); uniform_real_distribution<float> ud(0, 1);
  float sc = G / 80.f; // lengths and speeds are authored for an 80-cell grid
  auto lobes = [&](int n, V C, float spread, float r0, float r1, float speed, float flat) {
    vector<Blob> B; float ph = ud(R) * 6.28f;
    for (int i = 0; i < n; i++) {
      float y = 1 - 2 * (i + .5f) / n, r = sqrtf(1 - y * y), a = i * 2.39996f + ph;
      V d = nrm({cosf(a) * r + (ud(R) - .5f) * .5f, y * flat + (ud(R) - .5f) * .5f, sinf(a) * r + (ud(R) - .5f) * .5f});
      B.push_back({C + d * (spread * sc * (0.5f + 0.7f * ud(R))), mixf(r0, r1, ud(R)) * sc, d * (speed * sc * (0.6f + 0.8f * ud(R))), 0.6f + 0.6f * ud(R)});
    }
    return B;
  };
  auto inject = [&](Sim &S, vector<Blob> &B, float den, float tmp, float fuel, float nf) {
    FORALL(S.den) {
      V p(i, j, k); float d = 0; V v; float ws = 0;
      for (auto &b : B) { float r = len(p - b.c) / b.r; d = max(d, ss(1.15f, 0.45f, r) * b.w); float w = ss(2.2f, 0.3f, r); v += b.v * w; ws += w; }
      if (ws > 1) v = v * (1 / ws) * 1.3f;
      float n = sat(0.7f + 1.3f * fbm(p * (nf / sc), 3));
      S.den.at(i, j, k) = d * n * den; S.tmp.at(i, j, k) = d * n * tmp; S.fuel.at(i, j, k) = d * n * fuel;
      S.u.at(i, j, k) = v.x; S.v.at(i, j, k) = v.y; S.w.at(i, j, k) = v.z;
    }
  };
  auto tune = [&](Look &L) { L.detail = E_("DET", L.detail); L.erode = E_("ERO", L.erode); L.freq = E_("FRQ", L.freq); L.lace = E_("LACE", L.lace); L.tGain = E_("TG", L.tGain); L.tCut = E_("TC", L.tCut); L.crisp = E_("CRISP", L.crisp); L.follow = E_("FOL", L.follow); };

  // Jets fired from the core for a short while build rolling, mushrooming lobes.
  auto jets = [&](Sim &S, vector<Blob> &B, float amt, float den, float tmp, float fuel) {
    FORALL(S.den) {
      V p(i, j, k);
      for (auto &b : B) {
        float r = len(p - b.c) / b.r; if (r > 1.3f) continue;
        float w = ss(1.3f, 0.5f, r) * amt;
        float n = sat(0.75f + 1.2f * fbm(p * (0.15f / sc) + V(0, 0, S.time * 4), 2));
        S.den.at(i, j, k) = max(S.den.at(i, j, k), den * w * n * b.w);
        S.tmp.at(i, j, k) = max(S.tmp.at(i, j, k), tmp * w * n);
        S.fuel.at(i, j, k) = max(S.fuel.at(i, j, k), fuel * w * n * b.w);
        S.u.at(i, j, k) = mixf(S.u.at(i, j, k), b.v.x, w); S.v.at(i, j, k) = mixf(S.v.at(i, j, k), b.v.y, w); S.w.at(i, j, k) = mixf(S.w.at(i, j, k), b.v.z, w);
      }
    }
  };

  if (kind == "smoke" || kind == "wisp") {
    bool wisp = kind == "wisp";
    Sim S(G, G, G); V C(G / 2.f, G / 2.f, G / 2.f);
    S.buoy = 5 * sc; S.vort = wisp ? 4 : 5; S.cool = 0.4f; S.diss = wisp ? 0.15f : 0.03f; S.damp = 1.6f;
    S.turb = (wisp ? 26 : 20) * sc; S.turbF = (wisp ? 0.06f : 0.07f) / sc;
    auto B = lobes(wisp ? 10 : 16, C, 12, 9, 13, 20, 1);
    B.push_back({C, 16 * sc, V(), 1});
    inject(S, B, wisp ? 1.0f : 1.4f, 0.5f, 0, 0.12f);
    auto J = lobes(wisp ? 10 : 16, C, 10, 6, 9, E_("JET", wisp ? 45 : 42), 1);
    Look L; L.ctr = C; L.detail = 4 * sc; L.freq = 0.085f / sc; L.erode = wisp ? 0.5f : 0.8f; L.crisp = wisp ? 0 : 0.45f; L.wisp = wisp; L.follow = 0.2f; L.edge = 6 * sc; tune(L);
    vector<float> img((size_t)F * res * res * 7);
    float dt = 0.03f, total = wisp ? 3.0f : 2.4f;
    for (int i = 0; i < 5; i++) { jets(S, J, 1, wisp ? 1.0f : 1.5f, 0.6f, 0); S.step(dt); }
    int per = max(1, (int)roundf(total / dt / F));
    for (int fr = 0; fr < F; fr++) {
      float t = (float)fr / max(1, F - 1);
      L.grow = 1 + 0.3f * (1 - expf(-t * 3));
      L.gain = 1 + 0.6f * t;
      L.cut = (wisp ? 0.03f : 0.06f) + (wisp ? 0.15f : 0.2f) * t * t;
      renderSix(S, L, res, E_("EXT", (wisp ? 0.14f : 0.35f)) / sc, wisp ? 0.35f : 0.15f, &img[(size_t)fr * res * res * 7], C, G * 0.42f);
      for (int i = 0; i < per; i++) S.step(dt);
      fprintf(stderr, "\r%s %d/%d", kind.c_str(), fr + 1, F);
    }
    savef(out, img); return 0;
  }

  if (kind == "blast" || kind == "roll") {
    bool roll = kind == "roll";
    Sim S(G, G, G); V C(G / 2.f, G * 0.46f, G / 2.f);
    S.buoy = (roll ? 14 : 12) * sc; S.vort = 6; S.cool = roll ? 0.6f : 0.5f; S.diss = 0.05f; S.damp = 2.0f;
    S.burn = roll ? 1.8f : 2.2f; S.heat = 1.8f; S.soot = roll ? 0.4f : 1.4f; S.expand = 0.3f;
    S.turb = (roll ? 32 : 26) * sc; S.turbF = 0.08f / sc;
    auto B = lobes(14, C, roll ? 11 : 8, 8, 11, 20, 1);
    B.push_back({C, 13 * sc, V(), 1.2f});
    inject(S, B, 0.3f, roll ? 1.2f : 1.8f, 1.3f, 0.14f);
    auto J = lobes(18, C, 8, 6, 9, E_("JET", roll ? 50 : 70), 1);
    Look L; L.ctr = C; L.detail = 4 * sc; L.freq = 0.09f / sc; L.erode = 0.7f; L.crisp = 0.5f; L.edge = 6 * sc;
    L.tCut = 0.3f; L.tGain = 1.0f; L.lace = roll ? 0.9f : 0.8f; L.crev = roll ? 0.3f : 0.6f; L.follow = 0.2f; tune(L);
    vector<float> img((size_t)F * res * res * 5);
    float dt = 0.02f, total = roll ? 2.4f : 3.0f, done = 0;
    int pre = roll ? 14 : 4;
    for (int i = 0; i < pre; i++) { jets(S, J, 1, 0.4f, roll ? 1.2f : 1.8f, 1.2f); S.step(dt); }
    for (int fr = 0; fr < F; fr++) {
      float t = (float)fr / max(1, F - 1);
      // spend more frames on the fast start
      float want = total * (roll ? t : (0.4f * t + 0.6f * t * t));
      while (done < want) {
        if (!roll && done < 0.08f) jets(S, J, 1 - done / 0.08f, 0.5f, 1.8f, 1.2f);
        if (roll && t < 0.8f) {
          FORALL(S.fuel) { V p(i, j, k); float r = len(p - C) / (17 * sc); if (r < 1) { float n = sat(0.2f + fbm(p * (0.12f / sc) + V(0, 0, S.time * 1.5f), 2) * 3); S.fuel.at(i, j, k) = max(S.fuel.at(i, j, k), n * 1.1f * (1 - t)); } }
        }
        S.step(dt); done += dt;
      }
      L.grow = 1 + 0.5f * (1 - expf(-t * 4));
      L.gain = 1 + 0.8f * t;
      L.cut = 0.05f + 0.3f * t * t * t;
      renderFire(S, L, res, res, E_("EXT", roll ? 0.3f : 0.4f) / sc, E_("FEXT", 0.35f) / sc, E_("EMIT", 0.2f) / sc, &img[(size_t)fr * res * res * 5], V(G / 2.f, G / 2.f, G / 2.f), G * 0.47f);
      fprintf(stderr, "\r%s %d/%d", kind.c_str(), fr + 1, F);
    }
    savef(out, img); return 0;
  }

  if (kind == "flame") {
    int H = G * 5 / 4, D = G * 3 / 4;
    Sim S(G, H, D); S.floor = true;
    S.buoy = 150 * sc; S.vort = 8; S.cool = 2.0f; S.diss = 2.f; S.damp = 0.3f; S.burn = 5; S.heat = 2.0f; S.soot = 0.1f; S.expand = 0.15f;
    S.turb = 160 * sc; S.turbF = 0.1f / sc;
    Look L; L.ctr = V(G / 2.f, 0, D / 2.f); L.detail = 3 * sc; L.freq = 0.11f / sc; L.follow = 0; L.drift = 50 * sc; L.edge = 5 * sc; L.tCut = 0.35f; L.tGain = 1; L.lace = 0.8f; tune(L);
    int X = max(1, F / 4), T = F + X; // extra frames for the loop crossfade
    vector<float> img((size_t)T * res * res * 5);
    float dt = 0.016f;
    auto feed = [&]() {
      FORALL(S.fuel) {
        if (j > 20 * sc) continue;
        float dx = (i - G / 2.f) / (15 * sc), dz = (k - D / 2.f) / (11 * sc), dy = (j - 9 * sc) / (7 * sc);
        float r = sqrtf(dx * dx + dz * dz + dy * dy);
        if (r > 1.3f) continue;
        float n = sat(0.55f + 2.4f * fbm(V(i, j, k) * (0.13f / sc) + V(0, -S.time * 2.5f, S.time * 0.8f), 3));
        float e = ss(1.25f, 0.6f, r) * n;
        S.fuel.at(i, j, k) = max(S.fuel.at(i, j, k), e * 1.2f);
        S.tmp.at(i, j, k) = max(S.tmp.at(i, j, k), e * 1.4f);
      }
    };
    for (int i = 0; i < 100; i++) { feed(); S.step(dt); }
    for (int fr = 0; fr < T; fr++) {
      renderFire(S, L, res, res, 0.15f / sc, E_("FEXT", 0.25f) / sc, E_("EMIT", 0.12f) / sc, &img[(size_t)fr * res * res * 5], V(G / 2.f, G * 0.5f, D / 2.f), G * 0.5f);
      for (int i = 0; i < 2; i++) { feed(); S.step(dt); }
      fprintf(stderr, "\r%s %d/%d", kind.c_str(), fr + 1, T);
    }
    savef(out, img); return 0;
  }
  return 1;
}
#endif
