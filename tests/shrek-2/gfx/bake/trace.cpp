// Path traces a probe grid through a captured stage. No dependencies.
//   g++ -O3 -march=native -std=c++17 -pthread trace.cpp -o trace && ./trace in.bin out.bin
// For each probe and each of six axes it gathers, separately so the runtime can relight:
//   openness, light bounced from a white sky of 1, from a white sun of irradiance 1, and from the lamps.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>
using namespace std;

struct V { float x = 0, y = 0, z = 0;
  V() {} V(float a, float b, float c) : x(a), y(b), z(c) {}
  V operator+(V o) const { return {x + o.x, y + o.y, z + o.z}; } V operator-(V o) const { return {x - o.x, y - o.y, z - o.z}; }
  V operator*(V o) const { return {x * o.x, y * o.y, z * o.z}; } V operator*(float s) const { return {x * s, y * s, z * s}; }
  V& operator+=(V o) { x += o.x; y += o.y; z += o.z; return *this; }
  float operator[](int i) const { return (&x)[i]; } };
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V norm(V a) { float l = len(a); return l > 0 ? a * (1 / l) : V(0, 1, 0); }
static inline V vmin(V a, V b) { return {min(a.x, b.x), min(a.y, b.y), min(a.z, b.z)}; }
static inline V vmax(V a, V b) { return {max(a.x, b.x), max(a.y, b.y), max(a.z, b.z)}; }
static inline float lum(V a) { return .2126f * a.x + .7152f * a.y + .0722f * a.z; }
static inline float sat(float a) { return a < 0 ? 0 : a > 1 ? 1 : a; }
const float PI = 3.14159265f;

struct Rng { uint32_t s; explicit Rng(uint32_t v) : s(v * 747796405u + 2891336453u) { next(); }
  uint32_t next() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return s; }
  float f() { return (next() >> 8) * (1.f / 16777216.f); } };

struct Tri { V a, e1, e2, n, alb, emit; float cover; int flags; }; // flags: 1 two-sided, 2 no sun shadow
struct Node { V lo; int left; V hi; int count; };
struct Lamp { V p, c; float range, decay; V aim; float cosA; };
vector<Tri> T; vector<Node> N; vector<Lamp> L;

struct Head { int magic, ntri, nlamp, nx, ny, nz, rays, bounces; float o[3], cell[3], sun[3], reach, far, cut, shadow, indoor, ground, lift, spill; };
Head H;

static int build(int b, int e, vector<V>& C, int depth = 0) {
  int id = N.size(); N.push_back({});
  V lo(1e30f, 1e30f, 1e30f), hi(-1e30f, -1e30f, -1e30f), cl = lo, ch = hi;
  for (int i = b; i < e; i++) { const Tri& t = T[i]; V p1 = t.a + t.e1, p2 = t.a + t.e2;
    lo = vmin(lo, vmin(t.a, vmin(p1, p2))); hi = vmax(hi, vmax(t.a, vmax(p1, p2))); cl = vmin(cl, C[i]); ch = vmax(ch, C[i]); }
  N[id].lo = lo; N[id].hi = hi;
  V ext = ch - cl; int ax = ext.x > ext.y ? (ext.x > ext.z ? 0 : 2) : (ext.y > ext.z ? 1 : 2);
  if (e - b <= 4 || ext[ax] < 1e-5f) { N[id].left = b; N[id].count = e - b; return id; }
  // binned surface area heuristic
  const int B = 12; V bl[B], bh[B]; int bc[B] = {};
  for (int i = 0; i < B; i++) { bl[i] = V(1e30f, 1e30f, 1e30f); bh[i] = V(-1e30f, -1e30f, -1e30f); }
  float k = B * .9999f / ext[ax];
  for (int i = b; i < e; i++) { const Tri& t = T[i]; int j = min(B - 1, max(0, int((C[i][ax] - cl[ax]) * k))); V p1 = t.a + t.e1, p2 = t.a + t.e2;
    bc[j]++; bl[j] = vmin(bl[j], vmin(t.a, vmin(p1, p2))); bh[j] = vmax(bh[j], vmax(t.a, vmax(p1, p2))); }
  auto area = [](V a, V b) { V d = b - a; return d.x < 0 ? 0.f : d.x * d.y + d.y * d.z + d.z * d.x; };
  float ra[B]; V l(1e30f, 1e30f, 1e30f), h(-1e30f, -1e30f, -1e30f); int c = 0;
  for (int i = B - 1; i > 0; i--) { l = vmin(l, bl[i]); h = vmax(h, bh[i]); c += bc[i]; ra[i] = area(l, h) * c; }
  l = V(1e30f, 1e30f, 1e30f); h = V(-1e30f, -1e30f, -1e30f); c = 0; float best = 1e30f; int sp = 0;
  for (int i = 0; i < B - 1; i++) { l = vmin(l, bl[i]); h = vmax(h, bh[i]); c += bc[i]; float s = area(l, h) * c + ra[i + 1]; if (c && c < e - b && s < best) { best = s; sp = i; } }
  int m = b;
  for (int i = b; i < e; i++) if (int((C[i][ax] - cl[ax]) * k) <= sp) { swap(T[i], T[m]); swap(C[i], C[m]); m++; }
  if (m == b || m == e || depth > 48) m = (b + e) / 2;
  build(b, m, C, depth + 1); int r = build(m, e, C, depth + 1); N[id].left = r; N[id].count = 0; return id;
}

struct Hit { float t; int i; };
// mode 0: closest hit. 1: any hit that blocks the sun.
static bool trace(V o, V d, float tmax, Hit& h, Rng& R, int mode) {
  V inv(1 / (fabsf(d.x) < 1e-9f ? 1e-9f : d.x), 1 / (fabsf(d.y) < 1e-9f ? 1e-9f : d.y), 1 / (fabsf(d.z) < 1e-9f ? 1e-9f : d.z));
  h.t = tmax; h.i = -1; if (N.empty()) return false;
  int st[128], sp = 0; st[sp++] = 0;
  while (sp) {
    int id = st[--sp]; const Node& n = N[id];
    float t0 = 0, t1 = h.t;
    for (int a = 0; a < 3; a++) { float u = (n.lo[a] - o[a]) * inv[a], v = (n.hi[a] - o[a]) * inv[a]; if (u > v) swap(u, v); t0 = max(t0, u); t1 = min(t1, v); }
    if (t0 > t1) continue;
    if (!n.count) { if (sp < 126) { st[sp++] = n.left; st[sp++] = id + 1; } continue; }
    for (int i = n.left; i < n.left + n.count; i++) {
      const Tri& t = T[i]; V p = cross(d, t.e2); float det = dot(t.e1, p); if (fabsf(det) < 1e-12f) continue;
      float id_ = 1 / det; V s = o - t.a; float u = dot(s, p) * id_; if (u < 0 || u > 1) continue;
      V q = cross(s, t.e1); float v = dot(d, q) * id_; if (v < 0 || u + v > 1) continue;
      float tt = dot(t.e2, q) * id_; if (tt <= 1e-4f || tt >= h.t) continue;
      if (mode == 1 && (t.flags & 2)) continue;
      if (t.cover < 1 && R.f() > t.cover) continue;
      h.t = tt; h.i = i; if (mode) return true;
    }
  }
  return h.i >= 0;
}

static V cosDir(V n, Rng& R) {
  float u = R.f(), v = R.f() * 2 * PI, r = sqrtf(u);
  V t = norm(fabsf(n.x) > .5f ? cross(n, V(0, 1, 0)) : cross(n, V(1, 0, 0))), b = cross(n, t);
  return t * (r * cosf(v)) + b * (r * sinf(v)) + n * sqrtf(max(0.f, 1 - u));
}

V SUN;
// How open a ray is that stopped at t (or never).
static float openness(V d, float t, bool hit) {
  if (H.indoor > .5f) return hit ? sat(t / H.reach) * sat(t / H.reach) * .5f + sat(t / H.reach) * .5f : 1.f;
  // outdoors the sky counts most; nearby things weigh more than distant ones
  float nearK = hit ? sat(t / H.reach) : 1.f, farK = hit ? 0.f : 1.f;
  return nearK * .45f + farK * .55f;
}

static float sunVis(V p, Rng& R) {
  float tmax = 400; if (H.cut > 0) { if (p.y >= H.cut) return 1; tmax = (H.cut - p.y) / max(SUN.y, .1f); }
  Hit h; return trace(p, SUN, tmax, h, R, 1) ? 1 - H.shadow : 1;
}
// n = 0 gathers from all round.
static V lampLight(V p, V n, Rng& R) {
  V acc; if (L.empty()) return acc;
  // choose one lamp in proportion to what it could give
  float total = 0, pick = 0; int sel = -1; V sd; float sr = 0;
  for (size_t i = 0; i < L.size(); i++) {
    const Lamp& l = L[i]; V d = l.p - p; float r2 = dot(d, d); if (r2 >= l.range * l.range) continue;
    float r = sqrtf(r2) + 1e-5f; d = d * (1 / r); float c = dot(n, d); if (c <= 0) continue;
    float w = sat(1 - r2 / (l.range * l.range)); float e = w * w * 1.15f / (powf(r, l.decay) + .8f) * c / PI;
    if (l.cosA > -1) { float s = -dot(d, l.aim); e *= sat((s - l.cosA) / max((1 - l.cosA) * .5f, 1e-3f)); }
    float wt = e * lum(l.c); if (wt <= 0) continue;
    total += wt; if (R.f() * total < wt) { sel = i; pick = wt; sd = d; sr = r; }
  }
  if (sel < 0) return acc;
  Hit h; float reach = sr - min(.7f, sr * .3f); // the fitting around a lamp does not block it
  if (reach > 0 && trace(p, sd, reach, h, R, 2)) return acc;
  return L[sel].c * (total / max(lum(L[sel].c), 1e-6f));
}

struct Out { float vis[6]; float sky[18], sun[18], lamp[18]; float valid; float direct[18]; };

static void probe(int idx, Out& O) {
  int ix = idx % H.nx, iy = (idx / H.nx) % H.ny, iz = idx / (H.nx * H.ny);
  V p(H.o[0] + ix * H.cell[0], H.o[1] + iy * H.cell[1], H.o[2] + iz * H.cell[2]);
  Rng R(idx * 2654435761u + 17);
  // step out of anything the probe sits in
  auto inside = [&](V q) { int back = 0; float nearest = 1e9f; V push;
    for (int i = 0; i < 24; i++) { float z = 1 - (2 * i + 1) / 24.f, r = sqrtf(1 - z * z), a = i * 2.39996f; V d(r * cosf(a), z, r * sinf(a)); Hit h;
      if (trace(q, d, H.far, h, R, 0)) { const Tri& t = T[h.i]; if (!(t.flags & 1) && dot(t.n, d) > 0) { back++; if (h.t < nearest) { nearest = h.t; push = d * (h.t + .05f); } } } }
    return make_pair(back, push); };
  auto in = inside(p);
  if (in.first > 6) { V q = p + in.second; V off = q - p; if (fabsf(off.x) < H.cell[0] * .6f && fabsf(off.y) < H.cell[1] * .6f && fabsf(off.z) < H.cell[2] * .6f) { auto i2 = inside(q); if (i2.first <= 6) { p = q; in = i2; } } }
  O = Out{}; O.valid = in.first > 6 ? 0 : 1; if (!O.valid) return;

  // the lamps' own light, shadowed
  if (H.spill > 0) for (const Lamp& l : L) {
    V d = l.p - p; float r2 = dot(d, d); if (r2 >= l.range * l.range) continue;
    float r = sqrtf(r2) + 1e-5f; d = d * (1 / r);
    float w = sat(1 - r2 / (l.range * l.range)), e = w * w * 1.15f / (powf(r, l.decay) + .8f) / PI;
    if (l.cosA > -1) { float s = -dot(d, l.aim); e *= sat((s - l.cosA) / max((1 - l.cosA) * .5f, 1e-3f)); }
    if (e * lum(l.c) < 2e-4f) continue;
    float vis = 0, reach = r - min(.7f, r * .3f); // the fitting around a lamp does not block it
    for (int k = 0; k < 6; k++) { V j = norm(d + V(R.f() - .5f, R.f() - .5f, R.f() - .5f) * (.5f / max(r, .5f))); Hit h; if (reach <= 0 || !trace(p, j, reach, h, R, 2)) vis += 1 / 6.f; }
    if (vis <= 0) continue;
    float cs[6] = {d.x, -d.x, d.y, -d.y, d.z, -d.z};
    for (int k = 0; k < 6; k++) { float c = max(cs[k], 0.f); for (int q = 0; q < 3; q++) O.direct[k * 3 + q] += min(l.c[q] * e, 8.f) * vis * c * H.spill; }
  }
  float wsum[6] = {}; int n = H.rays; float rot = R.f() * 2 * PI;
  for (int i = 0; i < n; i++) {
    float z = 1 - (2 * (i + R.f())) / n, r = sqrtf(max(0.f, 1 - z * z)), a = i * 2.39996f + rot;
    V d(r * cosf(a), z, r * sinf(a)); Hit h;
    bool hit = trace(p, d, H.far, h, R, 0);
    float vis = openness(d, h.t, hit);
    V sky, sun, lamp;
    if (hit) {
      V o = p, dir = d, thr(1, 1, 1); Hit hh = h;
      for (int b = 0; b < H.bounces; b++) {
        const Tri& t = T[hh.i]; V q = o + dir * hh.t, nn = dot(t.n, dir) > 0 ? t.n * -1 : t.n; q += nn * 2e-3f;
        lamp += thr * t.emit;
        thr = thr * t.alb;
        float c = dot(nn, SUN); if (c > 0) sun += thr * (c / PI * sunVis(q, R));
        lamp += thr * lampLight(q, nn, R);
        V nd = cosDir(nn, R); Hit h2; bool h3 = trace(q, nd, H.far, h2, R, 0);
        float ov = openness(nd, h2.t, h3);
        if (H.indoor < .5f && nd.y < 0 && !h3) ov *= .3f;
        sky += thr * ov;
        if (!h3) break;
        o = q; dir = nd; hh = h2;
      }
    } else if (H.indoor < .5f && d.y < 0) {
      // beyond the captured ground
      vis *= .3f; V g(H.ground, H.ground, H.ground); sky = g * .8f; sun = g * (max(SUN.y, 0.f) / PI);
    }
    float cs[6] = {d.x, -d.x, d.y, -d.y, d.z, -d.z};
    for (int k = 0; k < 6; k++) { float w = cs[k]; if (w <= 0) continue; wsum[k] += w; O.vis[k] += vis * w;
      for (int c = 0; c < 3; c++) { O.sky[k * 3 + c] += sky[c] * w; O.sun[k * 3 + c] += sun[c] * w; O.lamp[k * 3 + c] += min(lamp[c], 20.f) * w; } }
  }
  for (int k = 0; k < 6; k++) { float s = 1 / max(wsum[k], 1e-6f); O.vis[k] *= s; for (int c = 0; c < 3; c++) { O.sky[k * 3 + c] *= s; O.sun[k * 3 + c] *= s; O.lamp[k * 3 + c] *= s; } }
}

int main(int argc, char** argv) {
  if (argc < 3) { fprintf(stderr, "usage: trace in out\n"); return 1; }
  FILE* f = fopen(argv[1], "rb"); if (!f || fread(&H, sizeof H, 1, f) != 1 || H.magic != 0x53324231) { fprintf(stderr, "bad input\n"); return 1; }
  vector<float> raw(size_t(H.ntri) * 17); if (fread(raw.data(), 4, raw.size(), f) != raw.size()) return 1;
  vector<V> C; T.reserve(H.ntri);
  for (int i = 0; i < H.ntri; i++) { float* r = &raw[size_t(i) * 17]; bool ok = true; for (int q = 0; q < 17; q++) if (!isfinite(r[q]) || fabsf(r[q]) > 1e6f) ok = false; if (!ok) continue; Tri t; t.a = V(r[0], r[1], r[2]); t.e1 = V(r[3], r[4], r[5]) - t.a; t.e2 = V(r[6], r[7], r[8]) - t.a;
    V n = cross(t.e1, t.e2); if (len(n) < 1e-10f) continue; t.n = norm(n); t.alb = V(powf(r[9], H.lift), powf(r[10], H.lift), powf(r[11], H.lift)); t.emit = V(r[12], r[13], r[14]); t.cover = r[15]; t.flags = int(r[16]);
    T.push_back(t); C.push_back(t.a + (t.e1 + t.e2) * (1 / 3.f)); }
  for (int i = 0; i < H.nlamp; i++) { float r[12]; if (fread(r, 4, 12, f) != 12) return 1; L.push_back({V(r[0], r[1], r[2]), V(r[3], r[4], r[5]), r[6], r[7], V(r[8], r[9], r[10]), r[11]}); }
  fclose(f);
  SUN = norm(V(H.sun[0], H.sun[1], H.sun[2]));
  N.reserve(T.size()); if (!T.empty()) build(0, T.size(), C);
  int total = H.nx * H.ny * H.nz; vector<Out> out(total); atomic<int> next(0);
  vector<thread> th; for (unsigned i = 0; i < max(1u, thread::hardware_concurrency()); i++) th.emplace_back([&] { for (;;) { int k = next.fetch_add(16); if (k >= total) break; for (int j = k; j < min(total, k + 16); j++) probe(j, out[j]); } });
  for (auto& t : th) t.join();
  f = fopen(argv[2], "wb"); fwrite(out.data(), sizeof(Out), total, f); fclose(f);
  return 0;
}
