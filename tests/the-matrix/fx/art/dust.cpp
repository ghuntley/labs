// Offline simulation of pulverised stone for the dust flipbooks of fx/dust.js.
//   g++ -O3 -march=native -fopenmp dust.cpp -o dust
//   dust <kind> <res> <frames> <out.f32> [seed]
// kinds: burst (seen head on), jet (seen from the side, travelling toward +X from the left edge),
//        veil (a broad, settled cloud), trail (a streak left by a flying chunk, head at +X)
// Hundreds of thousands of grains leave in clumps, slow in the air at rates set by their size and
// are carried by a turbulent flow. They are gathered into a grid, lit and rendered.
// Output per pixel: optical depth, light from +X, light from +Y, light from -Z.
#define FLUID_LIB
#include "fluid.cpp"

struct Grain { V p, v; float drag, w, fall; };
// Divergence-free flow: the curl of a vector potential.
static V swirl(V p) {
  const float e = 0.05f;
  auto pot = [&](V q) { return V(noise(q), noise(q + V(31.4f, 7.1f, 3.3f)), noise(q + V(-11.f, 19.7f, 41.f))); };
  V dx = (pot(p + V(e, 0, 0)) - pot(p - V(e, 0, 0))) * (0.5f / e), dy = (pot(p + V(0, e, 0)) - pot(p - V(0, e, 0))) * (0.5f / e), dz = (pot(p + V(0, 0, e)) - pot(p - V(0, 0, e))) * (0.5f / e);
  return {dy.z - dz.y, dz.x - dx.z, dx.y - dy.x};
}

static void splat(Grid &G, V p, float w) {
  if (p.x < 0 || p.y < 0 || p.z < 0 || p.x >= G.nx - 1 || p.y >= G.ny - 1 || p.z >= G.nz - 1) return;
  int i = p.x, j = p.y, k = p.z; float u = p.x - i, v = p.y - j, s = p.z - k;
  for (int c = 0; c < 8; c++) { int a = c & 1, b = (c >> 1) & 1, d = c >> 2; G.at(i + a, j + b, k + d) += w * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? s : 1 - s); }
}
static void blur(Grid &G, int r) {
  if (r <= 0) return;
  Grid T = G; float inv = 1.f / (2 * r + 1);
  FORALL(G) { float s = 0; for (int o = -r; o <= r; o++) s += G.cl(i + o, j, k); T.at(i, j, k) = s * inv; }
  FORALL(G) { float s = 0; for (int o = -r; o <= r; o++) s += T.cl(i, j + o, k); G.at(i, j, k) = s * inv; }
  FORALL(G) { float s = 0; for (int o = -r; o <= r; o++) s += G.cl(i, j, k + o); T.at(i, j, k) = s * inv; }
  swap(G.d, T.d);
}

int main(int argc, char **argv) {
  string kind = argv[1]; int res = atoi(argv[2]), F = atoi(argv[3]); string out = argv[4]; int seed = argc > 5 ? atoi(argv[5]) : 1;
  initNoise(seed * 31 + 7); mt19937 R(seed * 977); uniform_real_distribution<float> ud(0, 1); normal_distribution<float> nd(0, 1);
  auto U = [&]() { return ud(R); }; auto N = [&]() { return nd(R); }; auto NV = [&]() { return V(N(), N(), N()); };
  const int G = 128; const float half = G * 0.5f; V C(half, half, half);
  vector<Grain> P; int count = 500000;
  float diff = 0.5f, total = 2.2f, turb = 9, turbF = 0.035f, grav = 6, ext = 1.0f, soft = 1;

  // A clump of grains sharing a direction and speed.
  auto clump = [&](V o, V dir, float speed, float spread, int n, float w, float heavy) {
    for (int i = 0; i < n; i++) {
      float h = powf(U(), 3) * heavy; // 0 powder .. 1 coarse
      Grain g; g.p = o + NV() * 1.5f;
      g.v = nrm(dir + NV() * spread) * (speed * (0.3f + 0.8f * U() + h * 0.2f));
      g.drag = mixf(4.5f, 2.6f, h) * (0.8f + 0.4f * U()); g.w = w * (0.5f + U()) * (1 + h * 2); g.fall = 0.2f + h * 3;
      P.push_back(g);
    }
  };

  if (kind == "burst") {
    int nc = 90;
    for (int c = 0; c < nc; c++) {
      V d = nrm(NV()); d.z *= 0.6f; d = nrm(d);
      bool spike = U() < 0.3f;
      float sp = spike ? 170 + 60 * U() : 110 + 100 * U();
      clump(C + d * 4, d, sp, spike ? 0.05f + 0.06f * U() : 0.2f + 0.3f * U(), count / nc, 0.5f + 1.2f * U(), spike ? 0.8f : 0.3f);
    }
    total = 2.2f; turb = 7; ext = E_("EXT", 0.9f);
  } else if (kind == "jet") {
    V O(G * 0.07f, half, half); int nc = 80;
    for (int c = 0; c < nc; c++) {
      float wide = U(); bool spike = U() < 0.35f;
      V d = nrm(V(1, N() * 0.24f * (0.5f + wide), N() * 0.24f * (0.5f + wide)));
      float sp = spike ? 340 + 80 * U() : 200 + 240 * U() * (1 - wide * 0.4f);
      clump(O + V(U() * 6, N() * 3, N() * 3), d, sp, spike ? 0.03f + 0.05f * U() : 0.12f + 0.2f * U(), count / nc, 0.5f + 1.2f * U(), spike ? 0.7f : 0.25f);
    }
    total = 1.8f; turb = 7; grav = 5; ext = E_("EXT", 0.9f);
  } else if (kind == "veil") {
    // settled cloud: broad, uneven, with no outline
    vector<V> cs; vector<float> rs; for (int i = 0; i < 12; i++) { cs.push_back(C + V(N() * 17, N() * 13, N() * 12)); rs.push_back(11 + 9 * U()); }
    for (int i = 0; i < count; i++) {
      int c = (int)(U() * cs.size()) % cs.size(); Grain g; g.p = cs[c] + NV() * rs[c];
      float m = sat(0.6f + 1.8f * fbm(g.p * 0.035f, 4));
      g.v = V(); g.drag = 4; g.w = m; g.fall = 0.1f; P.push_back(g);
    }
    total = 4; turb = 4; turbF = 0.03f; grav = 1; ext = E_("EXT", 0.5f); soft = 2; diff = 0.3f;
  } else if (kind == "trail") {
    // emitted along X; the head (right) is youngest and tightest
    for (int i = 0; i < count; i++) {
      float u = U(); Grain g; float age = 1 - u;
      float r = 3.f + 13 * powf(age, 0.7f);
      float m = sat(0.75f + 0.7f * fbm(V(u * 4, 3, 1), 3));
      g.p = V(G * (0.06f + 0.88f * u), half + N() * r, half + N() * r);
      g.v = V(10 * u, N() * 3, N() * 3); g.drag = 4; g.w = m * (0.3f + 0.7f * u) * ss(0, 0.3f, u) * ss(1, 0.9f, u); g.fall = 0.3f; P.push_back(g);
    }
    total = 1.6f; turb = 3.5f; turbF = 0.04f; grav = 2; ext = E_("EXT", 0.7f); soft = 1.5f;
  } else return 1;

  // coarse flow field
  const int Q = 40; Grid fx(Q, Q, Q), fy(Q, Q, Q), fz(Q, Q, Q);
  auto flow = [&](float t) { FORALL(fx) { V p = V(i, j, k) * ((float)G / Q) * turbF + V(t * 0.15f, t * 0.1f, 0); V c = swirl(p) + swirl(p * 2.3f + V(5, 5, 5)) * 0.6f; fx.at(i, j, k) = c.x; fy.at(i, j, k) = c.y; fz.at(i, j, k) = c.z; } };
  flow(0);
  float time = 0; const float dt = 1 / 60.f; int steps = 0;
  auto step = [&]() {
    if (++steps % 12 == 0) flow(time);
    float q = (float)Q / G;
#pragma omp parallel for
    for (size_t n = 0; n < P.size(); n++) {
      Grain &g = P[n]; V s = g.p * q; V f = V(fx.s(s), fy.s(s), fz.s(s)) * turb;
      float k = expf(-g.drag * dt);
      g.v = g.v * k; g.v.y -= grav * g.fall * dt;
      uint32_t h = hsh(n * 2654435761u + steps * 40503u);
      V j((h & 1023) / 511.5f - 1, ((h >> 10) & 1023) / 511.5f - 1, ((h >> 20) & 1023) / 511.5f - 1);
      g.p += (g.v + f * min(1.f, g.drag / 4)) * dt + j * diff;
      if (kind == "jet" && g.p.x < 4) { g.p.x = 4 + (4 - g.p.x); g.v.x = fabsf(g.v.x) * 0.3f; }
    }
    time += dt;
  };

  vector<float> img((size_t)F * res * res * 4);
  bool bursty = kind == "burst" || kind == "jet";
  for (int fr = 0; fr < F; fr++) {
    float t = (float)fr / max(1, F - 1);
    float want = bursty ? 0.16f + total * (0.3f * t + 0.7f * t * t) : 0.3f + total * t;
    while (time < want) step();
    Grid D(G, G, G);
    for (auto &g : P) splat(D, g.p, g.w);
    Grid S = D; blur(S, 2); blur(S, 2);
    // early on the grains streak; later they diffuse into a cloud
    float mixk = bursty ? mixf(0.4f, 0.9f, ss(0, 0.7f, t)) : 0.75f;
    if (soft > 1) { blur(S, soft > 1.6f ? 3 : 2); mixk = 0.95f; }
    else if (bursty && t > 0.2f) { Grid S2 = S; blur(S2, 2); float kk = ss(0.2f, 0.7f, t); for (size_t n = 0; n < S.d.size(); n++) S.d[n] = mixf(S.d[n], S2.d[n], kk); }
    // every frame is brought to the same peak; the packer sets how the cloud thins over time
    vector<float> s; for (size_t n = 0; n < S.d.size(); n += 7) if (S.d[n] > 1e-5f) s.push_back(S.d[n]);
    nth_element(s.begin(), s.begin() + s.size() * 95 / 100, s.end());
    float gain = 1 / s[s.size() * 95 / 100];
    Vol o; o.up = 1; o.D = Grid(G, G, G);
    FORALL(D) {
      float d = mixf(D.at(i, j, k), S.at(i, j, k), mixk) * gain;
      // fine structure riding on the cloud
      if (d < 1e-3f) continue;
      float n = sat(0.7f + 1.1f * fbm(V(i, j, k) * 0.06f + V(0, time * 0.2f, 0), 4));
      d *= n;
      if (bursty) d = max(0.f, d - 0.12f * t * t * (1.2f - n));
      o.D.at(i, j, k) = d;
    }
    float e = ext * 0.06f;
    Grid Lx = lightGrid(o, DIRS[0], e * 1.3f, 0.2f), Ly = lightGrid(o, DIRS[2], e * 1.3f, 0.2f), Lz = lightGrid(o, DIRS[5], e * 1.3f, 0.2f);
#pragma omp parallel for
    for (int y = 0; y < res; y++) for (int x = 0; x < res; x++) {
      float a = (x + .5f) / res * G - .5f, b = (1 - (y + .5f) / res) * G - .5f, T = 1, od = 0, l1 = 0, l2 = 0, l3 = 0, ws = 0;
      for (int s = G - 1; s >= 0; s--) {
        float d = o.D.s(a, b, s); if (d < 1e-4f) continue;
        float al = 1 - expf(-d * e); float w = T * al; od += d * e;
        l1 += w * Lx.s(a, b, s); l2 += w * Ly.s(a, b, s); l3 += w * Lz.s(a, b, s); ws += w; T *= 1 - al;
      }
      float *q = &img[(((size_t)fr * res + y) * res + x) * 4];
      q[0] = od; q[1] = ws > 1e-5f ? l1 / ws : 0.8f; q[2] = ws > 1e-5f ? l2 / ws : 0.8f; q[3] = ws > 1e-5f ? l3 / ws : 0.8f;
    }
    fprintf(stderr, "\r%s %d/%d", kind.c_str(), fr + 1, F);
  }
  fprintf(stderr, "\n");
  savef(out, img); return 0;
}
