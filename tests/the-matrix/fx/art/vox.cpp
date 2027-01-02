// Prepares simulated fire volumes for the real-time ray marcher (fx/volume.js) and previews them
// with the same shading model.
//   g++ -O3 -march=native -fopenmp vox.cpp -o vox
//   vox prep in.raw out.vox key=value ...     resample one frame and derive its channels
//   vox view in.vox out.f32 key=value ...     orthographic preview: emission, smoke alpha, smoke light
//   vox flow a.vox b.vox out.f32 key=value    coarse motion from frame a to frame b
//   vox noise out.u8 n=64                     tileable detail noise
// Raw input is the z-up layout of vdbdump.py. Output volumes are y-up, x fastest:
//   int32 nx ny nz, float32 x0 y0 z0 x1 y1 z1 (box in element units), then float32 shape, heat, smoke.
// shape: signed distance to the flame front in element units, positive inside.
#define FLUID_LIB
#include "fluid.cpp"

static map<string, float> K;
static float k_(const string &k, float d) { auto i = K.find(k); return i == K.end() ? d : i->second; }

// Three box passes approximate a gaussian of the given sigma (voxels).
static Grid blurred(const Grid &g, float sigma) {
  Grid a = g; if (sigma <= 0.05f) return a;
  if (sigma < 1.2f) {
    Grid b = g; float w = min(0.33f, sigma * sigma * 0.5f);
    for (int ax = 0; ax < 3; ax++) {
      FORALL(a) { int x = ax == 0, y = ax == 1, z = ax == 2; b.at(i, j, k) = a.at(i, j, k) * (1 - 2 * w) + w * (a.cl(i - x, j - y, k - z) + a.cl(i + x, j + y, k + z)); }
      swap(a.d, b.d);
    }
    return a;
  }
  int r = max(1, (int)roundf(sqrtf(sigma * sigma * 12 / 3 + 1) / 2 - 0.5f));
  int n[3] = {g.nx, g.ny, g.nz}; size_t st[3] = {1, (size_t)g.nx, (size_t)g.nx * g.ny};
  for (int pass = 0; pass < 3; pass++) for (int ax = 0; ax < 3; ax++) {
    int A = (ax + 1) % 3, B = (ax + 2) % 3, N = n[ax];
#pragma omp parallel for collapse(2)
    for (int u = 0; u < n[A]; u++) for (int v = 0; v < n[B]; v++) {
      float *p = &a.d[u * st[A] + v * st[B]]; vector<float> line(N);
      for (int i = 0; i < N; i++) line[i] = p[i * st[ax]];
      auto at = [&](int i) { return line[clamp(i, 0, N - 1)]; };
      float s = 0; for (int i = -r; i <= r; i++) s += at(i);
      for (int i = 0; i < N; i++) { p[i * st[ax]] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); }
    }
  }
  return a;
}

// Squared Euclidean distance transform along one line (Felzenszwalb).
static void edt1(float *f, int n, size_t st, vector<float> &d, vector<int> &v, vector<float> &z, vector<float> &s) {
  for (int i = 0; i < n; i++) s[i] = f[i * st];
  int k = 0; v[0] = 0; z[0] = -1e20f; z[1] = 1e20f;
  for (int q = 1; q < n; q++) {
    float x;
    while (true) { int p = v[k]; x = ((s[q] + (float)q * q) - (s[p] + (float)p * p)) / (2.f * (q - p)); if (x <= z[k]) k--; else break; }
    k++; v[k] = q; z[k] = x; z[k + 1] = 1e20f;
  }
  k = 0;
  for (int q = 0; q < n; q++) { while (z[k + 1] < q) k++; float t = q - v[k]; d[q] = t * t + s[v[k]]; }
  for (int i = 0; i < n; i++) f[i * st] = d[i];
}
static void edt(Grid &g) {
  int n[3] = {g.nx, g.ny, g.nz}, M = max({g.nx, g.ny, g.nz}); size_t st[3] = {1, (size_t)g.nx, (size_t)g.nx * g.ny};
  for (int ax = 0; ax < 3; ax++) {
    int A = (ax + 1) % 3, B = (ax + 2) % 3;
#pragma omp parallel
    {
      vector<float> d(M), z(M + 1), s(M); vector<int> v(M);
#pragma omp for collapse(2)
      for (int u = 0; u < n[A]; u++) for (int w = 0; w < n[B]; w++) edt1(&g.d[u * st[A] + w * st[B]], n[ax], st[ax], d, v, z, s);
    }
  }
}
// Signed distance in voxels to the isosurface, positive inside. Near the surface the slope of the
// field places it between voxels; further away the distance transform takes over.
static Grid signedDist(const Grid &S, float iso, float lim = 24) {
  Grid in(S.nx, S.ny, S.nz), out(S.nx, S.ny, S.nz);
  for (size_t i = 0; i < S.d.size(); i++) { bool b = S.d[i] > iso; in.d[i] = b ? 1e10f : 0; out.d[i] = b ? 0 : 1e10f; }
  edt(in); edt(out);
  Grid D(S.nx, S.ny, S.nz);
  FORALL(S) {
    size_t id = S.id(i, j, k); float v = S.d[id] - iso;
    float far = v > 0 ? sqrtf(in.d[id]) - 0.5f : -(sqrtf(out.d[id]) - 0.5f);
    far = clamp(far, -lim, lim);
    if (fabsf(far) < 3) {
      V g(S.cl(i + 1, j, k) - S.cl(i - 1, j, k), S.cl(i, j + 1, k) - S.cl(i, j - 1, k), S.cl(i, j, k + 1) - S.cl(i, j, k - 1));
      float gl = len(g) * 0.5f;
      if (gl > 1e-6f) { float near = clamp(v / gl, -3.f, 3.f); far = mixf(near, far, ss(1.0f, 3.0f, fabsf(far))); }
    }
    D.d[id] = far;
  }
  return blurred(D, 0.6f);
}

// Integral of exp(-(x/w)^2) as x moves linearly from a to b, averaged over the segment.
static inline float band(float a, float b, float w) {
  a /= w; b /= w; float d = b - a;
  if (fabsf(d) < 1e-3f) { float m = 0.5f * (a + b); return expf(-m * m); }
  if ((a > 3 && b > 3) || (a < -3 && b < -3)) return 0;
  return 0.886227f * (erff(b) - erff(a)) / d;
}

struct Vox { int n[3]; V lo, hi; Grid S, H, D; V size() const { return hi - lo; } V cell() const { V s = size(); return {s.x / n[0], s.y / n[1], s.z / n[2]}; } };
static Vox readVox(const char *fn) {
  Vox v; FILE *f = fopen(fn, "rb"); if (!f) { fprintf(stderr, "cannot read %s\n", fn); exit(1); }
  float b[6]; if (fread(v.n, 4, 3, f) != 3 || fread(b, 4, 6, f) != 6) exit(1);
  v.lo = {b[0], b[1], b[2]}; v.hi = {b[3], b[4], b[5]};
  for (Grid *g : {&v.S, &v.H, &v.D}) { *g = Grid(v.n[0], v.n[1], v.n[2]); if (fread(g->d.data(), 4, g->d.size(), f) != g->d.size()) exit(1); }
  fclose(f); return v;
}
static void writeVox(const char *fn, const Vox &v) {
  FILE *f = fopen(fn, "wb"); float b[6] = {v.lo.x, v.lo.y, v.lo.z, v.hi.x, v.hi.y, v.hi.z};
  fwrite(v.n, 4, 3, f); fwrite(b, 4, 6, f);
  for (const Grid *g : {&v.S, &v.H, &v.D}) fwrite(g->d.data(), 4, g->d.size(), f);
  fclose(f);
}
static inline bool inside(const Grid &g, V p) { return p.x >= 0 && p.y >= 0 && p.z >= 0 && p.x <= g.nx - 1 && p.y <= g.ny - 1 && p.z <= g.nz - 1; }
static inline float sz(const Grid &g, V p) { return inside(g, p) ? g.s(p) : 0; }

// ------------------------------------------------------------------ prep
static int prep(const char *in, const char *out) {
  FILE *f = fopen(in, "rb"); int h[6]; if (!f || fread(h, 4, 6, f) != 6) return 1;
  Grid D(h[0], h[1], h[2]), F(h[0], h[1], h[2]), T(h[0], h[1], h[2]);
  for (Grid *g : {&D, &F, &T}) if (fread(g->d.data(), 4, g->d.size(), f) != g->d.size()) return 1;
  fclose(f);
  V org(h[3], h[4], h[5]);
  int src = k_("src", 2);
  float iso = k_("iso", 0.18f), sblur = k_("sblur", 0.7f), hr = k_("hr", 5), h0 = k_("h0", 0.2f), h1 = k_("h1", 3), hp = k_("hp", 1.7f), hmax = k_("hmax", 3);
  float var = k_("var", 0.6f), varF = k_("varF", 0.03f), varT = k_("t", 0), rag = k_("rag", 0.5f), ragF = k_("ragF", 0.08f);
  float rimv = k_("rimv", 0.4f), rimF = k_("rimF", 0.05f), fmix = k_("fmix", 0);
  float zcut = k_("zcut", -1e9f), zsoft = k_("zsoft", 30), zrag = k_("zrag", 0);
  float dg = k_("dg", 1), dcut = k_("dcut", 0.01f), dpow = k_("dpow", 1);
  float unit = k_("unit", 70); V ctr(k_("cx", 128), k_("cy", 128), k_("cz", 0)); // source coords of the origin
  float so = k_("so", 0.1f), si = k_("si", 0.2f);
  V str(k_("sx", 1), k_("sy", 1), k_("sz", 1)); // stretch in output axes
  initNoise((int)k_("seed", 7));

  Grid S = blurred(src == 0 ? D : src == 1 ? F : T, sblur);
  if (zcut > -1e8f) FORALL(S) {
    size_t id = S.id(i, j, k); V p = V(i, j, k) + org;
    float m = ss(zcut, zcut + zsoft, p.z + (zrag > 0 ? zrag * fbm(p * 0.04f, 2) * 2 : 0));
    S.d[id] *= m; D.d[id] *= m; F.d[id] *= m;
  }
  // round off a free body: an ellipsoid mask in source voxels with a ragged rim
  float mr = k_("mr", 0);
  if (mr > 0) {
    V mc(k_("mx", ctr.x), k_("my", ctr.y), k_("mz", ctr.z)); float mzs = k_("mzs", 1), mzb = k_("mzb", mzs), msoft = k_("msoft", 0.3f), mrag = k_("mrag", 0.25f);
    FORALL(S) {
      size_t id = S.id(i, j, k); V p = V(i, j, k) + org, q = (p - mc) * (1 / mr);
      q.z /= q.z < 0 ? mzb : mzs;
      float r = len(q) + mrag * 2 * fbm(p * (2.2f / mr) + V(0, 0, -varT * 0.3f), 3);
      float m = ss(1.0f, 1.0f - msoft, r); S.d[id] *= m; D.d[id] *= m; F.d[id] *= m;
    }
  }
  Grid Ht = blurred(S, hr);
  Grid Fb = fmix > 0 ? blurred(F, hr * 0.5f) : Grid();
  float fine = k_("fine", 0), core = k_("core", 0), coreR = k_("coreR", 14);
  Grid Sf = fine > 0 ? blurred(S, 1.2f) : Grid(), Sc = core > 0 ? blurred(S, coreR) : Grid();
  for (size_t i = 0; i < Ht.d.size(); i++) {
    float base = Ht.d[i], v = h0 + h1 * base + (fmix > 0 ? fmix * Fb.d[i] : 0);
    if (core > 0) v *= 1 + core * (h1 * Sc.d[i] - 0.5f);
    float hv = powf(clamp(v, 0.f, hmax), hp);
    if (fine > 0) hv *= clamp(1 + fine * (Sf.d[i] - base) / (base + iso * 0.5f), 0.2f, 3.f);
    Ht.d[i] = hv;
  }
  if (rag > 0 || var > 0 || rimv > 0) {
    Grid S0 = S;
    FORALL(S) {
      size_t id = S.id(i, j, k); V p = V(i, j, k) + org;
      if (rag > 0 && S0.d[id] > 0) S.d[id] = S0.d[id] + rag * iso * fbm(p * ragF + V(0, 0, -varT), 3) * 2 * ss(0, iso * 0.5f, S0.d[id]);
      float m = 1;
      if (var > 0) m *= max(0.f, 1 + var * 2.5f * fbm(p * varF + V(3, 7, -varT * 0.5f), 2));
      if (rimv > 0) m *= max(0.f, 1 + rimv * 3 * fbm(p * rimF + V(11, 5, -varT), 2));
      Ht.d[id] *= m;
    }
  }
  float lim = max(so, si) * unit * 1.3f + 4;
  Grid SD = signedDist(S, iso, lim);
  for (auto &v : D.d) v = powf(max(0.f, v * dg - dcut), dpow);

  Vox o; o.n[0] = k_("nx", 64); o.n[1] = k_("ny", 64); o.n[2] = k_("nz", 64);
  o.lo = {k_("x0", -1), k_("y0", -1), k_("z0", -1)}; o.hi = {k_("x1", 1), k_("y1", 1), k_("z1", 1)};
  bool ground = k_("ground", 0) > 0;
  auto toE = [&](V p) { V q = (p + org - ctr) * (1 / unit); return V(q.x * str.x, q.z * str.y, -q.y * str.z); };
  if (k_("fit", 0) > 0) { // fit the box around the content
    float dmin = k_("dmin", 0.06f), q = k_("fitq", 0.002f); vector<float> ax[3];
    for (int k = 0; k < h[2]; k += 2) for (int j = 0; j < h[1]; j += 2) for (int i = 0; i < h[0]; i += 2) {
      size_t id = D.id(i, j, k);
      if (SD.d[id] > 0 || D.d[id] > dmin) { V e = toE(V(i, j, k)); ax[0].push_back(e.x); ax[1].push_back(e.y); ax[2].push_back(e.z); }
    }
    if (ax[0].size() > 20) {
      float lo[3], hi[3], m = k_("margin", 0.12f);
      for (int a = 0; a < 3; a++) { auto &v = ax[a]; size_t l = v.size() * q, u = v.size() - 1 - l; nth_element(v.begin(), v.begin() + l, v.end()); lo[a] = v[l] - m; nth_element(v.begin(), v.begin() + u, v.end()); hi[a] = v[u] + m; }
      if (ground) lo[1] = 0;
      o.lo = {lo[0], lo[1], lo[2]}; o.hi = {hi[0], hi[1], hi[2]};
    }
    if (k_("fit", 0) > 1) { printf("%f %f %f %f %f %f\n", o.lo.x, o.lo.y, o.lo.z, o.hi.x, o.hi.y, o.hi.z); return 0; }
  }
  o.S = Grid(o.n[0], o.n[1], o.n[2]); o.H = o.S; o.D = o.S;
  V c = o.cell(); float vs = (c.x + c.y + c.z) / 3 * unit; // source voxels per output voxel
  float kst = cbrt(str.x * str.y * str.z);
  Grid SDb = blurred(SD, vs * k_("pre", 0.35f)), Db = blurred(D, vs * 0.45f);
  // element space (y up) -> source grid
  auto toSrc = [&](V e) { V q(e.x / str.x, -e.z / str.z, e.y / str.y); return ctr + q * unit - org; };
  FORALL(o.S) {
    V e = o.lo + V((i + .5f) * c.x, (j + .5f) * c.y, (k + .5f) * c.z), p = toSrc(e);
    V pc(clamp(p.x, 0.f, h[0] - 1.f), clamp(p.y, 0.f, h[1] - 1.f), clamp(p.z, 0.f, h[2] - 1.f));
    float outside = len(p - pc);
    if (ground && p.z < 0) outside = len(V(p.x - pc.x, p.y - pc.y, 0));
    float s = (SDb.s(pc) - outside) * kst / unit;
    // close the volume off at the faces of its box
    float ed = min({(i + .5f) * c.x, (o.n[0] - i - .5f) * c.x, (k + .5f) * c.z, (o.n[2] - k - .5f) * c.z, (o.n[1] - j - .5f) * c.y, ground ? 1e9f : (j + .5f) * c.y});
    float em = ss(0, 0.1f, ed);
    o.S.at(i, j, k) = clamp(min(s, ed - 0.06f), -so, si);
    o.H.at(i, j, k) = Ht.s(pc);
    o.D.at(i, j, k) = outside > 0 ? 0 : Db.s(pc) * em;
  }
  writeVox(out, o); return 0;
}

// ------------------------------------------------------------------ the shading model, mirrored in fx/volume.js
struct Model {
  float sw, sheet, cap, tail, tk, body, ab, ext, clear, clearAt, hp;
  Model() {
    sw = k_("sw", 0.012f); sheet = k_("sheet", 1); cap = k_("cap", 6); tail = k_("tail", 0.06f); tk = k_("tk", 8); body = k_("body", 0);
    ab = k_("ab", 8); ext = k_("ext", 25); clear = k_("clear", 0.85f); clearAt = k_("clearAt", 0.8f); hp = k_("hp", 1);
  }
};

static int view(const char *in, const char *out) {
  Vox v = readVox(in); Model M;
  int R = k_("res", 256); float half = k_("half", 1.6f), gain = k_("gain", 1), so = k_("so", 0.1f);
  float yaw = k_("yaw", 0) * M_PI / 180, pitch = k_("pitch", 0) * M_PI / 180;
  V ctr(k_("vx", 0), k_("vy", 0), k_("vz", 0));
  V fwd(sinf(yaw) * cosf(pitch), sinf(pitch), cosf(yaw) * cosf(pitch)), right = nrm(cross(V(0, 1, 0), fwd)), up = cross(fwd, right);
  V c = v.cell(); float step = (c.x + c.y + c.z) / 3 * k_("step", 0.7f);
  auto toG = [&](V e) { V q = e - v.lo; return V(q.x / c.x - .5f, q.y / c.y - .5f, q.z / c.z - .5f); };
  Vol L; L.up = 1; L.D = v.D;
  for (size_t i = 0; i < L.D.d.size(); i++) L.D.d[i] *= 1 - M.clear * ss(0, M.clearAt, v.H.d[i] * gain * ss(-M.sw, M.sw, v.S.d[i]));
  Grid LG = lightGrid(L, nrm({0.4f, 1, 0.5f}), M.ext * (c.x + c.y + c.z) / 3 * 0.7f, 0.1f);
  vector<float> img((size_t)R * R * 3);
  float kk = 1 / (M.sw * 1.7725f), depth = half * 1.8f; int N = 2 * depth / step;
#pragma omp parallel for schedule(dynamic, 2)
  for (int y = 0; y < R; y++) for (int x = 0; x < R; x++) {
    float a = ((x + .5f) / R * 2 - 1) * half, b = (1 - (y + .5f) / R * 2) * half;
    V o = ctr + right * a + up * b + fwd * depth; float Tr = 1, E = 0, li = 0, ws = 0, p1 = -so;
    for (int s = 0; s < N && Tr > 0.005f; s++) {
      V g = toG(o - fwd * (s * step));
      if (!inside(v.S, g)) { p1 = -so; continue; }
      float d = v.S.s(g), ht = v.H.s(g) * gain, sm = L.D.s(g);
      float inn = ss(-M.sw, M.sw * 1.5f, d);
      float m = 0.5f * (p1 + d), hh = max(0.5f * fabsf(d - p1), step / M.cap);
      float e = (band(m - hh, m + hh, M.sw) * kk * M.sheet + inn * (M.tk * expf(-max(d, 0.f) / M.tail) + M.body)) * ht;
      p1 = d;
      float xs = sm * M.ext, xf = M.ab * inn * sat(ht * 2), xt = xs + xf;
      float al = 1 - expf(-xt * step), seg = xt > 1e-6f ? al / xt : step;
      E += Tr * e * seg;
      if (xs > 1e-6f) { float w = Tr * al * xs / xt; li += w * LG.s(g); ws += w; }
      Tr *= 1 - al;
    }
    float *q = &img[((size_t)y * R + x) * 3]; q[0] = E; q[1] = ws; q[2] = ws > 1e-4f ? li / ws : 0;
  }
  savef(out, img); return 0;
}

// ------------------------------------------------------------------ flow
// Coarse displacement (element units) carrying frame a onto frame b, by multiscale demons on a
// shared grid covering both boxes.
static int flow(const char *fa, const char *fb, const char *out) {
  Vox A = readVox(fa), B = readVox(fb);
  V lo(min(A.lo.x, B.lo.x), min(A.lo.y, B.lo.y), min(A.lo.z, B.lo.z)), hi(max(A.hi.x, B.hi.x), max(A.hi.y, B.hi.y), max(A.hi.z, B.hi.z));
  int n[3] = {(int)k_("nx", 12), (int)k_("ny", 12), (int)k_("nz", 12)};
  float so = k_("so", 0.1f), si = k_("si", 0.2f);
  auto feat = [&](const Vox &v, V e) {
    V c = v.cell(), q = e - v.lo; V g(q.x / c.x - .5f, q.y / c.y - .5f, q.z / c.z - .5f);
    if (!inside(v.S, g)) return 0.f;
    return sat((v.S.s(g) + so) / (so + si * 0.5f)) * 0.7f + sat(v.D.s(g) * 2) * 0.5f;
  };
  const int U = 3; int m[3] = {n[0] * U, n[1] * U, n[2] * U};
  V ext = hi - lo, c(ext.x / m[0], ext.y / m[1], ext.z / m[2]);
  Grid a(m[0], m[1], m[2]), b = a, ux = a, uy = a, uz = a;
  FORALL(a) { V e = lo + V((i + .5f) * c.x, (j + .5f) * c.y, (k + .5f) * c.z); a.at(i, j, k) = feat(A, e); b.at(i, j, k) = feat(B, e); }
  for (float sig : {4.f, 2.f, 1.f}) {
    Grid ga = blurred(a, sig), gb = blurred(b, sig);
    for (int it = 0; it < 40; it++) {
      FORALL(a) {
        V p(i, j, k), u(ux.at(i, j, k), uy.at(i, j, k), uz.at(i, j, k));
        // symmetric: compare a at p - u/2 with b at p + u/2
        V pa = p - u * 0.5f, pb = p + u * 0.5f;
        float df = gb.s(pb) - ga.s(pa);
        auto gr = [&](const Grid &g, V q) { return V(g.s(q.x + 1, q.y, q.z) - g.s(q.x - 1, q.y, q.z), g.s(q.x, q.y + 1, q.z) - g.s(q.x, q.y - 1, q.z), g.s(q.x, q.y, q.z + 1) - g.s(q.x, q.y, q.z - 1)) * 0.5f; };
        V g = (gr(ga, pa) + gr(gb, pb)) * 0.5f;
        V du = g * (-df / (dot(g, g) + df * df * 0.2f + 1e-4f));
        float l = len(du); if (l > 1) du = du * (1 / l);
        ux.at(i, j, k) += du.x; uy.at(i, j, k) += du.y; uz.at(i, j, k) += du.z;
      }
      ux = blurred(ux, 1.5f); uy = blurred(uy, 1.5f); uz = blurred(uz, 1.5f);
    }
  }
  vector<float> o((size_t)n[0] * n[1] * n[2] * 3);
  for (int k = 0; k < n[2]; k++) for (int j = 0; j < n[1]; j++) for (int i = 0; i < n[0]; i++) {
    V p((i + .5f) * U - .5f, (j + .5f) * U - .5f, (k + .5f) * U - .5f); float *q = &o[(((size_t)k * n[1] + j) * n[0] + i) * 3];
    q[0] = ux.s(p) * c.x; q[1] = uy.s(p) * c.y; q[2] = uz.s(p) * c.z;
  }
  savef(out, o); return 0;
}

// ------------------------------------------------------------------ tileable noise
static float pnoise(V p, int per, int seed) {
  float fx = floorf(p.x), fy = floorf(p.y), fz = floorf(p.z); int X = fx, Y = fy, Z = fz;
  float x = p.x - fx, y = p.y - fy, z = p.z - fz, u = fade(x), v = fade(y), w = fade(z);
  auto g = [&](int i, int j, int k) {
    int a = ((X + i) % per + per) % per, b = ((Y + j) % per + per) % per, c = ((Z + k) % per + per) % per;
    V q = grad[hsh(a * 73856093u ^ b * 19349663u ^ c * 83492791u ^ seed * 2654435761u) & 255]; return q.x * (x - i) + q.y * (y - j) + q.z * (z - k);
  };
  return mixf(mixf(mixf(g(0, 0, 0), g(1, 0, 0), u), mixf(g(0, 1, 0), g(1, 1, 0), u), v), mixf(mixf(g(0, 0, 1), g(1, 0, 1), u), mixf(g(0, 1, 1), g(1, 1, 1), u), v), w) * 1.6f;
}
static float pworley(V p, int per, int seed) {
  int X = floorf(p.x), Y = floorf(p.y), Z = floorf(p.z); float best = 9;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    int a = ((X + i) % per + per) % per, b = ((Y + j) % per + per) % per, c = ((Z + k) % per + per) % per;
    uint32_t h = hsh(a * 73856093u ^ b * 19349663u ^ c * 83492791u ^ seed * 2654435761u);
    V d = V(X + i + (h & 1023) / 1023.f, Y + j + ((h >> 10) & 1023) / 1023.f, Z + k + ((h >> 20) & 1023) / 1023.f) - p; best = min(best, dot(d, d));
  }
  return sat(1 - sqrtf(best));
}
static float pfbm(V p, int per, int oct, int seed, int mode = 0) {
  float s = 0, a = 0.5f, t = 0;
  for (int o = 0; o < oct; o++) {
    float n = pnoise(p * per, per, seed + o);
    if (mode == 1) n = 1 - fabsf(n) * 1.5f; else if (mode == 2) n = fabsf(n) * 1.5f;
    s += a * n; t += a; a *= 0.5f; per *= 2;
  }
  return s / t;
}
// R billows (rounded lobes), G warped ridges (flame lace), B soft fbm, A fine fbm
static int noiseTex(const char *out) {
  int n = k_("n", 64); initNoise(11);
  vector<float> ch[4]; for (auto &c : ch) c.resize((size_t)n * n * n);
#pragma omp parallel for collapse(2)
  for (int k = 0; k < n; k++) for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) {
    V p((i + .5f) / n, (j + .5f) / n, (k + .5f) / n); size_t id = ((size_t)k * n + j) * n + i;
    V w(pfbm(p, 4, 2, 50), pfbm(p, 4, 2, 60), pfbm(p, 4, 2, 70));
    V q = p + w * 0.06f;
    ch[0][id] = pworley(q * 4, 4, 1) * 0.55f + pworley(q * 8, 8, 2) * 0.3f + pworley(q * 16, 16, 3) * 0.15f;
    V q2 = p + w * 0.12f;
    float r1 = 1 - fabsf(pnoise(q2 * 4, 4, 20)), r2 = 1 - fabsf(pnoise(q2 * 8, 8, 21)), r3 = 1 - fabsf(pnoise(q2 * 16, 16, 22));
    ch[1][id] = r1 * r1 * r1 * 0.55f + r2 * r2 * r2 * 0.3f + r3 * r3 * r3 * 0.15f;
    ch[2][id] = pfbm(p, 4, 4, 30);
    ch[3][id] = pfbm(q, 8, 3, 40, 2);
  }
  vector<uint8_t> o((size_t)n * n * n * 4);
  for (int c = 0; c < 4; c++) {
    vector<float> s = ch[c]; sort(s.begin(), s.end()); float lo = s[s.size() / 200], hi = s[s.size() - 1 - s.size() / 200];
    for (size_t i = 0; i < s.size(); i++) o[i * 4 + c] = (uint8_t)(sat((ch[c][i] - lo) / (hi - lo)) * 255 + .5f);
  }
  FILE *f = fopen(out, "wb"); fwrite(o.data(), 1, o.size(), f); fclose(f); return 0;
}

int main(int argc, char **argv) {
  if (argc < 3) { fprintf(stderr, "vox prep|view|flow|noise ...\n"); return 1; }
  vector<string> pos;
  for (int i = 2; i < argc; i++) { string s = argv[i]; size_t e = s.find('='); if (e == string::npos) pos.push_back(s); else K[s.substr(0, e)] = atof(s.c_str() + e + 1); }
  string m = argv[1];
  if (m == "prep") return prep(pos[0].c_str(), pos[1].c_str());
  if (m == "view") return view(pos[0].c_str(), pos[1].c_str());
  if (m == "flow") return flow(pos[0].c_str(), pos[1].c_str(), pos[2].c_str());
  if (m == "noise") return noiseTex(pos[0].c_str());
  return 1;
}
