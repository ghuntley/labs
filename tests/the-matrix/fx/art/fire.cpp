// Offline fire and explosion flipbooks: a 3D combustion simulation rendered as thin emissive
// flame sheets wrapped around billowing gas, the way burning fuel vapour actually glows.
//   g++ -O3 -march=native -fopenmp fire.cpp -o fire
//   fire <kind> <res> <frames> <out.f32> [seed] [grid]
// kinds: blast (fuel explosion into black smoke), roll (clean rolling fire), surge (low rolling fire on a floor),
//        flame (looping standing fire), burst (fast small detonation)
// Output per pixel: emission, smoke alpha, smoke light, flow x, flow y (in tile widths per second).
#define FLUID_LIB
#include "fluid.cpp"

// ------------------------------------------------------------------ tileable noise volumes
struct Tile {
  int n; vector<float> d;
  explicit Tile(int n = 128) : n(n), d((size_t)n * n * n) {}
  inline float s(V p) const { // p in tiles
    float x = p.x * n, y = p.y * n, z = p.z * n;
    float fx = floorf(x), fy = floorf(y), fz = floorf(z);
    int m = n - 1, i = (int)fx & m, j = (int)fy & m, k = (int)fz & m, i1 = (i + 1) & m, j1 = (j + 1) & m, k1 = (k + 1) & m;
    float u = x - fx, v = y - fy, w = z - fz;
    auto A = [&](int a, int b, int c) { return d[((size_t)c * n + b) * n + a]; };
    return mixf(mixf(mixf(A(i, j, k), A(i1, j, k), u), mixf(A(i, j1, k), A(i1, j1, k), u), v), mixf(mixf(A(i, j, k1), A(i1, j, k1), u), mixf(A(i, j1, k1), A(i1, j1, k1), u), v), w);
  }
};
static float pnoise(V p, int per, int seed) {
  float fx = floorf(p.x), fy = floorf(p.y), fz = floorf(p.z);
  int X = fx, Y = fy, Z = fz; float x = p.x - fx, y = p.y - fy, z = p.z - fz, u = fade(x), v = fade(y), w = fade(z);
  auto g = [&](int i, int j, int k) {
    int a = ((X + i) % per + per) % per, b = ((Y + j) % per + per) % per, c = ((Z + k) % per + per) % per;
    V q = grad[hsh(a * 73856093u ^ b * 19349663u ^ c * 83492791u ^ seed * 2654435761u) & 255];
    return q.x * (x - i) + q.y * (y - j) + q.z * (z - k);
  };
  return mixf(mixf(mixf(g(0, 0, 0), g(1, 0, 0), u), mixf(g(0, 1, 0), g(1, 1, 0), u), v), mixf(mixf(g(0, 0, 1), g(1, 0, 1), u), mixf(g(0, 1, 1), g(1, 1, 1), u), v), w) * 1.6f;
}
static float pworley(V p, int per, int seed) {
  int X = floorf(p.x), Y = floorf(p.y), Z = floorf(p.z); float best = 9;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    int a = ((X + i) % per + per) % per, b = ((Y + j) % per + per) % per, c = ((Z + k) % per + per) % per;
    uint32_t h = hsh(a * 73856093u ^ b * 19349663u ^ c * 83492791u ^ seed * 40503u);
    V d = V(X + i + (h & 1023) / 1023.f, Y + j + ((h >> 10) & 1023) / 1023.f, Z + k + ((h >> 20) & 1023) / 1023.f) - p; best = min(best, dot(d, d));
  }
  return sat(1 - sqrtf(best));
}
// Signed distance (in cells) to a sparse set of spheres; two offset layers overlap like clustered lobes.
static float pbubble(V p, int per, int seed) {
  int X = floorf(p.x), Y = floorf(p.y), Z = floorf(p.z); float best = 9;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    int a = ((X + i) % per + per) % per, b = ((Y + j) % per + per) % per, c = ((Z + k) % per + per) % per;
    uint32_t h = hsh(a * 73856093u ^ b * 19349663u ^ c * 83492791u ^ seed * 40503u);
    V d = V(X + i + 0.25f + 0.5f * (h & 1023) / 1023.f, Y + j + 0.25f + 0.5f * ((h >> 10) & 1023) / 1023.f, Z + k + 0.25f + 0.5f * ((h >> 20) & 1023) / 1023.f) - p;
    best = min(best, len(d) - (0.42f + 0.3f * rnd(h)));
  }
  return best;
}
struct Noises {
  Tile fbmA, fbmB, fbmC, lobe, base, fine, bub;
  void build(int seed) {
    int n = fbmA.n;
#pragma omp parallel for collapse(2)
    for (int k = 0; k < n; k++) for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) {
      V p = V(i, j, k) * (1.f / n); size_t id = ((size_t)k * n + j) * n + i;
      auto F = [&](int per, int o, int sd, float g) { float s = 0, a = 0.5f; for (int q = 0; q < o; q++) { s += a * pnoise(p * per, per, seed * 31 + sd + q); per *= 2; a *= g; } return s; };
      fbmA.d[id] = F(4, 3, 1, 0.5f); fbmB.d[id] = F(4, 3, 11, 0.5f); fbmC.d[id] = F(4, 3, 21, 0.5f);
      lobe.d[id] = pworley(p * 6, 6, seed + 1) * 0.6f + pworley(p * 12, 12, seed + 2) * 0.28f + pworley(p * 24, 24, seed + 3) * 0.12f;
      base.d[id] = pnoise(p * 8, 8, seed * 7 + 5) + 0.35f * pnoise(p * 16, 16, seed * 7 + 6);
      fine.d[id] = F(8, 3, 41, 0.6f);
      bub.d[id] = pbubble(p * 6, 6, seed + 9);
    }
  }
  V warp(V p) const { return {fbmA.s(p), fbmB.s(p), fbmC.s(p)}; }
};
static Noises NZ;

// ------------------------------------------------------------------ look
struct FireLook {
  // lengths in units of the tile half width
  float warp = 0.28f, warpS = 2.2f;       // domain warp amount and tile size
  float lobe = 1.9f, lobeS = 2.0f;        // billow displacement of the shape field
  float rag = 0.6f, ragS = 1.5f;
  float iso = 0.45f, soft = 1.2f;         // shape threshold on the simulated gas
  float thick = 0.014f;                   // sheet thickness
  float shell = 1.0f, shellVar = 0.6f;
  float bub = 0.0f, bubS = 1.6f, bubW = 0.25f;   // clustered lobe membranes
  float inner = 0.45f, innerS = 1.8f, curl = 0.35f; // folded sheets
  float mixv = 0.7f;                      // how strongly regions favour lobes or folds
  float lace = 0.8f, laceS = 1.3f, laceW = 0.35f;
  float body = 0.45f, crinkle = 0.6f;      // volumetric glow inside
  float absorb = 5.0f;                    // extinction of burning gas per half width
  float heat0 = 0.8f, heat1 = 2.6f, heatS = 1.6f;
  float emit = 0.45f;
  float smoke = 0, smokeExt = 8, smokeCut = 0.1f, smokeErode = 0.8f, crev = 0;
  float tLo = 0.2f, tHi = 1.2f;
  float grow = 1, follow = 0.35f; V drift; V ctr; V stretch{1, 1, 1};
  float edge = 0.12f;
  float gain = 1, clear = 0, burn = 0, burnCut = 1, burnS = 1.3f, hot = 1;
  float deep = 0.6f, deepAt = 0.5f, tear = 0.4f, asym = 0.5f;
  void tune() {
#define T(n, f) f = E_("F_" n, f)
    T("WARP", warp); T("WARPS", warpS); T("LOBE", lobe); T("LOBES", lobeS); T("RAG", rag); T("RAGS", ragS); T("ISO", iso); T("SOFT", soft);
    T("THICK", thick); T("SHELL", shell); T("SHV", shellVar); T("BUB", bub); T("BUBS", bubS); T("BUBW", bubW); T("MIX", mixv);
    T("INNER", inner); T("INNERS", innerS); T("CURL", curl); T("LACE", lace); T("LACES", laceS); T("LACEW", laceW);
    T("BODY", body); T("CRINK", crinkle); T("ABS", absorb); T("H0", heat0); T("H1", heat1); T("HS", heatS); T("EMIT", emit); T("SMOKE", smoke); T("SEXT", smokeExt);
    T("SCUT", smokeCut); T("SERO", smokeErode); T("CREV", crev); T("TLO", tLo); T("THI", tHi); T("FOL", follow); T("CLEAR", clear); T("BURN", burn); T("BURNS", burnS); T("HOT", hot); T("DEEP", deep); T("DEEPAT", deepAt); T("TEAR", tear); T("ASYM", asym);
#undef T
  }
};

// Two-phase advected coordinates keep carried detail from smearing out.
struct Carry {
  Grid a[3], b[3]; float period = 0.8f, t = 0; int pa = 0, pb = 0;
  void init(const Sim &S) { for (int i = 0; i < 3; i++) { a[i] = Grid(S.nx, S.ny, S.nz); b[i] = Grid(S.nx, S.ny, S.nz); } reset(a); reset(b); }
  void reset(Grid *g) { FORALL(g[0]) { g[0].at(i, j, k) = i; g[1].at(i, j, k) = j; g[2].at(i, j, k) = k; } }
  void step(Sim &S, float dt) {
    t += dt;
    if (period > 0) {
      int na = floorf(t / period), nb = floorf(t / period + 0.5f);
      if (na != pa) { pa = na; reset(a); }
      if (nb != pb) { pb = nb; reset(b); }
    }
    for (int i = 0; i < 3; i++) { S.adv(a[i], dt, false); if (period > 0) S.adv(b[i], dt, false); }
  }
  float wa() const { if (period <= 0) return 1; float f = t / period - floorf(t / period); return 1 - fabsf(2 * f - 1); }
};

// F shape, N folds, M1 M2 lobe membranes, L lace, H heat, D soot, G lace gate, X regime, K crinkle
struct Fields { Grid F, N, M1, M2, L, H, D, G, X, K; float up; };

static void blur(Grid &g, int r) {
  if (r <= 0) return;
  Grid t = g;
  auto pass = [&](Grid &src, Grid &dst, int ax) {
    FORALL(src) {
      float s = 0, w = 0;
      for (int o = -r; o <= r; o++) { float ww = r + 1 - abs(o); s += ww * src.cl(i + (ax == 0) * o, j + (ax == 1) * o, k + (ax == 2) * o); w += ww; }
      dst.at(i, j, k) = s / w;
    }
  };
  pass(g, t, 0); pass(t, g, 1); pass(g, t, 2); swap(g.d, t.d);
}

// gas: the field whose isosurface is the flame front. heat: temperature. soot: smoke density.
static Fields build(const Sim &S, const Grid &gas, const Grid &heat, const Grid &soot, const Carry &C, const FireLook &L, float up, float half) {
  Fields o; o.up = up; int nx = S.nx * up, ny = S.ny * up, nz = S.nz * up;
  for (Grid *g : {&o.F, &o.N, &o.M1, &o.M2, &o.L, &o.H, &o.D, &o.G, &o.X, &o.K}) *g = Grid(nx, ny, nz);
  Grid mask = gas; FORALL(mask) mask.at(i, j, k) = max(gas.at(i, j, k) * L.gain, soot.at(i, j, k) * (L.smoke > 0 ? 1 : 0));
  int mr = max(2, (int)(L.warp * half * 0.3f)); blur(mask, mr); blur(mask, mr);
  float wa = C.wa(), wb = 1 - wa, wn = 1 / sqrtf(wa * wa + wb * wb);
  V offA = V(0.37f, 0.11f, 0.73f) * (float)(C.pa & 7), offB = V(0.53f, 0.29f, 0.17f) * (float)((C.pb + 3) & 7);
  float floorF = -L.iso * L.soft;
  FORALL(o.F) {
    size_t id = o.F.id(i, j, k);
    V p = V(i + .5f, j + .5f, k + .5f) * (1 / up) - V(.5f, .5f, .5f);
    o.F.d[id] = floorF; o.N.d[id] = 1; o.L.d[id] = 1; o.M1.d[id] = 1; o.M2.d[id] = floorF - L.deepAt;
    if (mask.s(p) < 0.01f) continue;
    float m = S.floor ? min({p.x, p.z, S.nx - 1 - p.x, S.ny - 1 - p.y, S.nz - 1 - p.z}) : min({p.x, p.y, p.z, S.nx - 1 - p.x, S.ny - 1 - p.y, S.nz - 1 - p.z});
    m = ss(0, L.edge * half, m); if (m <= 0) continue;
    V base = L.ctr + (p - L.ctr) * (1 / L.grow) - L.drift;
    auto coord = [&](const Grid *g) { V a(g[0].s(p), g[1].s(p), g[2].s(p)); return ((base + (a - p) * L.follow) * (1 / half)) * L.stretch; };
    V ca = coord(C.a), cb = wb > 0 ? coord(C.b) : ca;
    auto W = [&](float s, V o2) { V r = NZ.warp(ca * (1 / s) + offA + o2) * wa; if (wb > 0) r += NZ.warp(cb * (1 / s) + offB + o2) * wb; return r * wn; };
    auto one = [&](const Tile &T, float s, V o2, V w) { float r = T.s(ca * (1 / s) + offA + o2 + w) * wa; if (wb > 0) r += T.s(cb * (1 / s) + offB + o2 + w) * wb; return r; };
    auto sig = [&](const Tile &T, float s, V o2, V w) { return one(T, s, o2, w) * wn; };

    V w = W(L.warpS, V());
    V q = p + w * (L.warp * half);
    float g = gas.s(q) * L.gain, T = heat.s(q);
    V w2 = W(L.warpS * 0.45f, V(0.3f, 0.7f, 0.1f));
    float lb = 0.45f + (one(NZ.lobe, L.lobeS, V(), w2 * 0.1f) - 0.45f) * wn;
    float rg = sig(NZ.fine, L.ragS, V(0.1f, 0.5f, 0.9f), w2 * (0.6f * L.curl));
    float reg = ss(-0.18f, 0.18f, sig(NZ.fbmA, L.heatS * 1.2f, V(0.23f, 0.71f, 0.55f), V())); // 0 lobes .. 1 folds
    float near = ss(0.0f, 0.6f, g / max(L.iso, 1e-3f));
    float f = (g - L.iso) * L.soft + ((lb - 0.45f) * L.lobe * mixf(1.2f, 0.7f, reg * L.mixv) + rg * L.rag * mixf(1 - 0.7f * L.mixv, 1 + 0.8f * L.mixv, reg)) * near;
    f -= (1 - m) * 1.0f;
    o.F.d[id] = f; o.X.d[id] = reg;
    float hv = L.heat0 + L.heat1 * sig(NZ.fbmB, L.heatS, V(0.61f, 0.13f, 0.37f), w * 0.3f);
    float h = ss(L.tLo, L.tHi, T) * max(hv, 0.f) * m * L.hot, kept = 1;
    if (L.burn > 0) { // burning out eats the flame away in patches
      float bn = 0.5f + 1.8f * sig(NZ.fbmC, L.burnS, V(0.77f, 0.41f, 0.05f), w * 0.4f) + rg * 0.6f;
      float keep = ss(L.burn - 0.15f, L.burn + 0.2f, bn);
      h *= keep; kept = keep; f -= (1 - keep) * 0.8f * L.burnCut; o.F.d[id] = f;
    }
    if (L.crev > 0) h *= mixf(1.f, 0.25f + 1.6f * sat((0.6f - lb) * 2.6f), L.crev);
    o.H.d[id] = h;
    if (h > 0.002f) {
      V w3 = W(L.innerS * 1.3f, V(0.8f, 0.2f, 0.4f)) * L.curl;
      o.N.d[id] = sig(NZ.base, L.innerS, V(0.2f, 0.2f, 0.6f), w3);
      if (L.bub > 0) {
        V bw = w2 * L.bubW + w * (L.bubW * 0.5f);
        float sc = L.bubS / 6; // cells -> half widths
        o.M1.d[id] = one(NZ.bub, L.bubS, V(0.1f, 0.4f, 0.2f), bw) * sc;
      }
      if (L.deep > 0) {
        float lb2 = 0.45f + (one(NZ.lobe, L.lobeS * 0.85f, V(0.5f, 0.25f, 0.75f), w2 * 0.15f) - 0.45f) * wn;
        o.M2.d[id] = (g - L.iso) * L.soft - L.deepAt + (lb2 - 0.45f) * L.lobe * 1.3f + rg * L.rag * 0.5f;
      }
      o.K.d[id] = sig(NZ.fine, L.ragS * 0.8f, V(0.9f, 0.3f, 0.6f), w3);
      if (L.lace > 0) {
        o.G.d[id] = ss(-0.08f, 0.2f, sig(NZ.fbmC, L.heatS * 0.8f, V(0.4f, 0.9f, 0.2f), V()));
        o.L.d[id] = sig(NZ.base, L.laceS, V(0.7f, 0.3f, 0.3f), w3 * 1.5f);
      }
    }
    if (L.smoke > 0) {
      float d = soot.s(q) * L.smoke;
      d = d * (1 + L.smokeErode * 0.5f) - L.smokeErode * (0.72f - lb) * 1.6f - L.smokeCut + rg * 0.3f;
      d = max(0.f, d); d = ss(0, 0.6f, d) * max(d, 0.5f);
      if (L.clear > 0) d *= 1 - L.clear * kept * ss(0.05f, 0.5f, h);
      o.D.d[id] = d * m;
    }
  }
  return o;
}

// Integral of exp(-(x/w)^2) as x moves linearly from a to b, averaged over the segment.
static inline float band(float a, float b, float w) {
  a /= w; b /= w; float d = b - a;
  if (fabsf(d) < 1e-3f) { float m = 0.5f * (a + b); return expf(-m * m); }
  if ((a > 3 && b > 3) || (a < -3 && b < -3)) return 0;
  return 0.886227f * (erff(b) - erff(a)) / d;
}

// Converts a field to approximate signed distance (in half widths). The slope is measured over the
// whole zero set and only gently varied, because per-voxel slopes print streaks into the image.
static void toDist(Grid &F, float cell, float vary = 0.5f) {
  Grid G(F.nx, F.ny, F.nz); double sum = 0; long cnt = 0;
#pragma omp parallel for collapse(2) reduction(+ : sum, cnt)
  for (int k = 0; k < F.nz; k++) for (int j = 0; j < F.ny; j++) for (int i = 0; i < F.nx; i++) {
    float v = F.at(i, j, k);
    V g(F.cl(i + 1, j, k) - F.cl(i - 1, j, k), F.cl(i, j + 1, k) - F.cl(i, j - 1, k), F.cl(i, j, k + 1) - F.cl(i, j, k - 1));
    float gl = len(g) / (2 * cell); G.at(i, j, k) = gl;
    if (gl > 1e-3f && fabsf(v) < gl * cell * 1.5f) { sum += gl; cnt++; }
  }
  float mean = cnt ? sum / cnt : 4;
  blur(G, 3);
  FORALL(F) { float gl = mixf(mean, clamp(G.at(i, j, k), mean * 0.4f, mean * 2.5f), vary); F.at(i, j, k) = clamp(F.at(i, j, k) / gl, -1.f, 1.f); }
}

struct View { V ctr; float half; V right{1, 0, 0}, up{0, 1, 0}, fwd{0, 0, 1}; float depth = 0; };

static void render(const Sim &S, Fields &o, const FireLook &L, const View &Vw, int W, int H, float *out) {
  float cell = 1 / (o.up * Vw.half); // in half widths
  Grid F0 = o.F; // keep the raw field for soft masks
  float vary = E_("F_VARY", 0.5f); toDist(o.F, cell, vary); toDist(o.N, cell, vary); if (L.lace > 0) toDist(o.L, cell, vary); if (L.deep > 0) toDist(o.M2, cell, vary);
  Grid Lt;
  if (L.smoke > 0) { Vol v; v.up = o.up; v.D = o.D; Lt = lightGrid(v, nrm(Vw.up + Vw.fwd * 0.45f + Vw.right * 0.35f), L.smokeExt / Vw.half, 0.08f); }
  float depth = Vw.depth > 0 ? Vw.depth : Vw.half;
  int N = (int)(2 * depth * o.up * 1.0f); float dzc = 2 * depth / N, dz = dzc / Vw.half;
  auto toF = [&](V p) { return (p + V(.5f, .5f, .5f)) * o.up - V(.5f, .5f, .5f); };
  float aspect = (float)W / H, k = 1 / (L.thick * 1.7725f);
  // grazing crossings would otherwise run away
  float cap = E_("F_CAP", 6.0f);
#pragma omp parallel for schedule(dynamic, 2)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    float a = ((x + .5f) / W * 2 - 1) * aspect, b = 1 - (y + .5f) / H * 2;
    float T = 1, E = 0, li = 0, ws = 0, sm = 0; V fl; float fw = 0;
    V o0 = Vw.ctr + Vw.right * (a * Vw.half) + Vw.up * (b * Vw.half) + Vw.fwd * depth;
    float jt = rnd(x * 7919 + y * 104729);
    float pf = 0, pn = 0, pl = 0, p1 = 0, p2 = 0; bool have = false;
    // limit how much one crossing can gather at grazing angles
    auto sheet = [&](float u, float v) { float m = 0.5f * (u + v), h = max(0.5f * fabsf(v - u), dz / cap); return band(m - h, m + h, L.thick) * k; };
    for (int s = 0; s < N && T > 0.008f; s++) {
      V sp = o0 - Vw.fwd * ((s + jt) * dzc);
      if (sp.x < 0 || sp.y < 0 || sp.z < 0 || sp.x > S.nx - 1 || sp.y > S.ny - 1 || sp.z > S.nz - 1) { have = false; continue; }
      V p = toF(sp);
      float d = L.smoke > 0 ? o.D.s(p) : 0, h = o.H.s(p);
      if (h <= 0.002f && d <= 1e-3f) { have = false; continue; }
      float e = 0, ext = 0;
      if (h > 0.002f) {
        float f = o.F.s(p), n = o.N.s(p), l = L.lace > 0 ? o.L.s(p) : 1, m1 = o.M1.s(p), m2 = o.M2.s(p);
        if (!have) { pf = f; pn = n; pl = l; p1 = m1; p2 = m2; have = true; }
        float fr = F0.s(p), in = ss(-0.05f, 0.2f, fr), reg = o.X.s(p), cr = o.K.s(p);
        float wl = mixf(1, 1.5f - 1.3f * reg, L.mixv), wf = mixf(1, 0.3f + 1.3f * reg, L.mixv);
        // a crisp front with a softer glow trailing inside it
        float tail = (f > 0 ? expf(-f / (L.thick * 5)) : 0) * k * 0.2f * L.asym;
        float torn = mixf(1, sat(0.5f + cr * 4), L.tear * mixf(0.4f, 1.6f, reg));
        e = (sheet(pf, f) + tail) * L.shell * mixf(1, sat(0.6f + cr * 3), L.shellVar) * torn;
        if (in > 0) {
          e += sheet(pn, n) * L.inner * in * wf;
          if (L.bub > 0) e += sheet(p1, m1) * L.bub * in * wl;
          if (L.deep > 0) e += sheet(p2, m2) * L.deep * in * wl;
        }
        if (L.lace > 0 && fr < 0.2f) e += sheet(pl, l) * L.lace * o.G.s(p) * ss(-L.laceW, -0.02f, fr) * (1 - in);
        float bodyK = max(0.f, 1 + cr * 4 * L.crinkle * mixf(0.5f, 1.5f, reg));
        e = e * L.emit * h + L.body * in * h * h * ss(0, 0.6f, fr) * bodyK;
        ext = in * L.absorb;
        pf = f; pn = n; pl = l; p1 = m1; p2 = m2;
      } else have = false;
      float es = d * L.smokeExt, et = ext + es;
      float al = 1 - expf(-et * dz);
      float seg = et > 1e-4f ? al / et : dz; // integrated transmittance over the step
      E += T * e * seg;
      if (d > 1e-3f) { float w = T * al * es / et; li += w * Lt.s(p); ws += w; sm += w; }
      float wgt = T * (e * seg + al);
      if (wgt > 1e-5f) { fl += S.vel(sp) * wgt; fw += wgt; }
      T *= 1 - al;
    }
    float edge = ss(1.0f, 0.92f, max(fabsf(a / aspect), fabsf(b)));
    float *q = out + ((size_t)y * W + x) * 5;
    q[0] = E * edge; q[1] = sm * edge; q[2] = ws > 1e-3f ? li / ws : -1;
    if (fw > 1e-5f) { fl = fl * (1 / fw / (2 * Vw.half)); q[3] = dot(fl, Vw.right); q[4] = dot(fl, Vw.up); } else q[3] = q[4] = 0;
  }
}

// ------------------------------------------------------------------ scenarios
int main(int argc, char **argv) {
  if (argc < 5) { fprintf(stderr, "fire <kind> <res> <frames> <out.f32> [seed] [grid]\n"); return 1; }
  string kind = argv[1]; int res = atoi(argv[2]), F = atoi(argv[3]); string out = argv[4]; int seed = argc > 5 ? atoi(argv[5]) : 1;
  int G = argc > 6 ? atoi(argv[6]) : 80;
  initNoise(seed * 17 + 3); NZ.build(seed); mt19937 R(seed * 101); uniform_real_distribution<float> ud(0, 1);
  float sc = G / 80.f, up = E_("UP", 2.0f);
  int only = E_("ONLY", -1);
  auto rr = [&](float a, float b) { return a + (b - a) * ud(R); };
  auto lobes = [&](int n, V C, float spread, float r0, float r1, float speed, V shape) {
    vector<Blob> B; float ph = ud(R) * 6.28f;
    for (int i = 0; i < n; i++) {
      float y = 1 - 2 * (i + .5f) / n, r = sqrtf(1 - y * y), a = i * 2.39996f + ph;
      V d = nrm({cosf(a) * r + (ud(R) - .5f) * .6f, y + (ud(R) - .5f) * .6f, sinf(a) * r + (ud(R) - .5f) * .6f}) * shape;
      B.push_back({C + d * (spread * sc * rr(0.5f, 1.2f)), rr(r0, r1) * sc, d * (speed * sc * rr(0.6f, 1.4f)), rr(0.6f, 1.2f)});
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
  auto jets = [&](Sim &S, vector<Blob> &B, float amt, float den, float tmp, float fuel) {
    FORALL(S.den) {
      V p(i, j, k);
      for (auto &b : B) {
        float r = len(p - b.c) / b.r; if (r > 1.3f) continue;
        float w = ss(1.3f, 0.5f, r) * amt, n = sat(0.75f + 1.2f * fbm(p * (0.15f / sc) + V(0, 0, S.time * 4), 2));
        S.den.at(i, j, k) = max(S.den.at(i, j, k), den * w * n * b.w);
        S.tmp.at(i, j, k) = max(S.tmp.at(i, j, k), tmp * w * n);
        S.fuel.at(i, j, k) = max(S.fuel.at(i, j, k), fuel * w * n * b.w);
        S.u.at(i, j, k) = mixf(S.u.at(i, j, k), b.v.x, w); S.v.at(i, j, k) = mixf(S.v.at(i, j, k), b.v.y, w); S.w.at(i, j, k) = mixf(S.w.at(i, j, k), b.v.z, w);
      }
    }
  };
  int X = kind == "flame" ? max(1, F / 4) : 0, TOT = F + X;
  vector<float> img((size_t)TOT * res * res * 5);
  // CACHE=<prefix> stores simulated states so looks can be retuned without rerunning the simulation.
  const char *cache = getenv("CACHE");
  auto io = [&](FILE *f, bool wr, Sim &S, Carry &C, Grid &gas, Grid &heat) {
    auto rw = [&](void *p, size_t n) { if (wr) fwrite(p, 1, n, f); else if (fread(p, 1, n, f) != n) exit(3); };
    for (Grid *g : {&gas, &heat, &S.den, &S.u, &S.v, &S.w, &C.a[0], &C.a[1], &C.a[2], &C.b[0], &C.b[1], &C.b[2]}) rw(g->d.data(), g->d.size() * 4);
    rw(&C.t, 4); rw(&C.pa, 4); rw(&C.pb, 4);
  };
  bool cached = cache && ifstream(string(cache) + to_string(TOT - 1)).good();
  auto frame = [&](int fr, Sim &S, Carry &C, FireLook &L, View &Vw, Grid gas, Grid heat) {
    fprintf(stderr, "\r%s %d/%d", kind.c_str(), fr + 1, TOT);
    if (cache) { string fn = cache + to_string(fr); if (cached) { if (only >= 0 && fr != only) return; FILE *f = fopen(fn.c_str(), "rb"); io(f, false, S, C, gas, heat); fclose(f); } else { FILE *f = fopen(fn.c_str(), "wb"); io(f, true, S, C, gas, heat); fclose(f); } }
    if (only >= 0 && fr != only) return;
    Grid g = gas; blur(g, (int)E_("BLUR", (kind == "flame" ? 1.5f : 3.f) * G / 64.f + 0.5f));
    Fields o = build(S, g, heat, S.den, C, L, up, Vw.half);
    render(S, o, L, Vw, res, res, &img[(size_t)fr * res * res * 5]);
  };
  // time stamps so the packer can turn flow into per-frame displacement
  vector<float> stamps;

  if (kind == "roll" || kind == "surge") {
    // Clean burning vapour. `den` carries the gas that defines the flame front.
    bool surge = kind == "surge";
    Sim S(G, G, G); S.carry = false; S.floor = surge;
    V C0(G / 2.f, surge ? G * 0.2f : G * 0.47f, G / 2.f);
    S.buoy = (surge ? 16 : 14) * sc; S.vort = 7; S.cool = 0.3f; S.diss = 0.2f; S.damp = 1.8f;
    S.burn = 1.5f; S.heat = 1.6f; S.soot = 0.5f; S.expand = 0.25f; S.turb = 34 * sc; S.turbF = 0.08f / sc;
    V shape = surge ? V(1.1f, 0.6f, 0.9f) : V(1, 1, 1);
    auto B = lobes(14, C0, 12, 8, 12, 18, shape); B.push_back({C0, 14 * sc, V(), 1.2f});
    inject(S, B, 1.3f, 1.6f, 1.2f, 0.14f);
    auto J = lobes(16, C0, 9, 6, 9, E_("JET", 45), shape);
    if (surge) for (auto &b : J) { b.v.y = fabsf(b.v.y) * 0.8f + 6 * sc; b.c.y = max(b.c.y, 5 * sc); }
    Carry C; C.init(S); C.period = E_("PER", 1.0f);
    FireLook L; L.ctr = C0; L.iso = 0.45f; L.tLo = 0.1f; L.tHi = 1.0f; L.tune();
    float iso0 = L.iso, hot0 = L.hot, dt = 0.02f, total = E_("TOTAL", 2.0f), done = 0;
    auto step = [&]() { if (cached) return; S.step(dt); C.step(S, dt); };
    for (int i = 0; i < 12 && !cached; i++) { jets(S, J, 1, 1.3f, 1.6f, 1.2f); step(); }
    View Vw; Vw.ctr = V(G / 2.f, G / 2.f, G / 2.f); Vw.half = G * 0.48f;
    for (int fr = 0; fr < F; fr++) {
      float t = (float)fr / max(1, F - 1), want = total * t;
      while (done < want - 1e-4f) {
        if (t < 0.6f && !cached) FORALL(S.fuel) {
          V p(i, j, k), d = (p - C0) * (1 / (16 * sc)); d = V(d.x / shape.x, d.y / shape.y, d.z / shape.z); float r = len(d);
          if (r < 1) { float n = sat(0.2f + fbm(p * (0.12f / sc) + V(0, 0, S.time * 1.5f), 2) * 3) * (1 - t); S.fuel.at(i, j, k) = max(S.fuel.at(i, j, k), n * 1.1f); S.den.at(i, j, k) = max(S.den.at(i, j, k), n * 1.0f); }
        }
        step(); done += dt;
      }
      L.grow = 1 + 0.3f * (1 - expf(-t * 3));
      L.drift = V(0, t * 6 * sc, 0);
      float die = ss(0.5f, 1.0f, t);
      L.iso = iso0 + E_("DIE", 0.15f) * die;
      L.burn = E_("F_BURN", 1.05f * die);
      L.hot = hot0 * (1 - 0.45f * die);
      stamps.push_back(done);
      frame(fr, S, C, L, Vw, S.den, S.tmp);
    }
  } else if (kind == "blast" || kind == "burst") {
    // Fuel explosion: a bright bloom that rolls over into black smoke with fire lingering in pockets.
    bool burst = kind == "burst";
    Sim S(G, G, G); S.carry = false;
    V C0(G / 2.f, G * 0.45f, G / 2.f);
    S.buoy = 10 * sc; S.vort = 7; S.cool = 0.4f; S.diss = 0.04f; S.damp = 2.2f;
    S.burn = 2.0f; S.heat = 1.8f; S.soot = 1.3f; S.expand = 0.3f; S.turb = 24 * sc; S.turbF = 0.08f / sc;
    auto B = lobes(18, C0, 10, 9, 12, 22, V(1, 1, 1)); B.push_back({C0, 15 * sc, V(), 1.3f});
    inject(S, B, 0.9f, 1.8f, 1.3f, 0.14f);
    auto J = lobes(26, C0, 9, 7, 10, E_("JET", 55), V(1, 1, 1));
    Carry C; C.init(S); C.period = E_("PER", 1.4f);
    FireLook L; L.ctr = C0; L.iso = 0.4f; L.smoke = 1; L.smokeExt = 12; L.body = 1.0f; L.absorb = 5; L.tLo = 0.0f; L.tHi = 0.6f; L.lace = 0.5f; L.crev = 0.35f; L.burnCut = 0; L.clear = 0.95f; L.burnS = 1.8f; L.tune();
    float sm0 = L.smoke, cr0 = L.crev, hot0 = L.hot, dt = 0.02f, total = E_("TOTAL", burst ? 2.0f : 3.0f), done = 0;
    auto step = [&]() { if (cached) return; S.step(dt); C.step(S, dt); };
    for (int i = 0; i < 5 && !cached; i++) { jets(S, J, 1, 0.7f, 1.8f, 1.2f); step(); }
    View Vw; Vw.ctr = V(G / 2.f, G / 2.f, G / 2.f); Vw.half = G * 0.48f;
    for (int fr = 0; fr < F; fr++) {
      float t = (float)fr / max(1, F - 1), want = total * (0.45f * t + 0.55f * t * t);
      while (done < want - 1e-4f) { if (done < 0.08f && !cached) jets(S, J, 1 - done / 0.08f, 0.7f, 1.8f, 1.2f); step(); done += dt; }
      L.grow = 1 + 0.5f * (1 - expf(-t * 4));
      float s0 = E_("SM0", 0.5f);
      L.smoke = sm0 * (s0 + (1 - s0) * ss(0.05f, 0.5f, t)) * (1 + 0.5f * t);
      L.gain = 1 + 0.8f * t;
      L.crev = cr0 * ss(0.1f, 0.5f, t);
      float life = burst ? 0.7f : 0.95f;
      L.burn = E_("F_BURN", 0.02f + 1.1f * powf(sat(t / life), E_("BP", 1.25f)));
      L.hot = hot0 * mixf(1.25f, 0.95f, ss(0, 0.6f, t));
      stamps.push_back(done);
      Grid heat = S.tmp; FORALL(heat) heat.at(i, j, k) = S.tmp.at(i, j, k) + S.den.at(i, j, k) * 0.8f;
      frame(fr, S, C, L, Vw, S.den, heat);
    }
  } else if (kind == "flame") {
    int H = G * 5 / 4, D = G * 3 / 4;
    Sim S(G, H, D); S.floor = true; S.carry = false;
    S.buoy = 150 * sc; S.vort = 9; S.cool = 2.0f; S.diss = 2.f; S.damp = 0.3f; S.burn = 5; S.heat = 2.0f; S.soot = 1.0f; S.expand = 0.15f;
    S.turb = 160 * sc; S.turbF = 0.1f / sc;
    Carry C; C.init(S); C.period = E_("PER", 0.5f);
    FireLook L; L.ctr = V(G / 2.f, 0, D / 2.f); L.iso = 0.45f; L.tLo = 0.2f; L.tHi = 1.1f; L.warp = 0.14f; L.lobe = 0.7f; L.rag = 0.5f; L.follow = 0.8f;
    L.stretch = V(1.2f, 0.7f, 1.2f); L.hot = 1.5f; L.body = 0.9f; L.absorb = 4; L.heat1 = 1.6f; L.heat0 = 0.9f; L.tune();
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
    for (int i = 0; i < 100 && !cached; i++) { feed(); S.step(dt); if (i > 60) C.step(S, dt); }
    View Vw; Vw.ctr = V(G / 2.f, G * 0.5f, D / 2.f); Vw.half = G * 0.5f; Vw.depth = D * 0.5f;
    for (int fr = 0; fr < TOT; fr++) {
      stamps.push_back(fr * 2 * dt);
      frame(fr, S, C, L, Vw, S.tmp, S.tmp);
      for (int i = 0; i < 2 && !cached; i++) { feed(); S.step(dt); C.step(S, dt); }
    }
  } else return 1;
  fprintf(stderr, "\n");
  // flow becomes displacement to the next frame
  for (int fr = 0; fr < TOT; fr++) {
    float dt = fr + 1 < TOT ? stamps[fr + 1] - stamps[fr] : TOT > 1 ? stamps[fr] - stamps[fr - 1] : 0;
    float *q = &img[(size_t)fr * res * res * 5];
    for (int i = 0; i < res * res; i++) { q[i * 5 + 3] *= dt; q[i * 5 + 4] *= dt; }
  }
  savef(out, img);
  return 0;
}
