// Renders simulated fire volumes (see vdbdump.py) into flipbook frames.
//   g++ -O3 -march=native -fopenmp vol.cpp -o vol
//   vol in.raw out.f32 key=value ...
// With ppv > 0 (pixels per voxel) only the projected bounds of the volume are rendered and the file
// starts with four int32: width, height and the offset of its corner from the projection of (cx, cy, cz).
// Burning fuel glows mostly in a thin front where vapour meets air, so besides plain volumetric
// emission this renderer can light the isosurface of the temperature field as a folded sheet.
// Output per pixel: emission, smoke alpha, smoke light (0..1), fire glow on smoke, fire coverage.
// With six=1 the output is light from +x -x +y -y +z -z (view space) and alpha, as in fluid.cpp.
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

int main(int argc, char **argv) {
  if (argc < 3) { fprintf(stderr, "vol in.raw out.f32 key=value ...\n"); return 1; }
  for (int i = 3; i < argc; i++) { string s = argv[i]; size_t e = s.find('='); K[s.substr(0, e)] = atof(s.c_str() + e + 1); }
  FILE *f = fopen(argv[1], "rb"); int h[6]; if (!f || fread(h, 4, 6, f) != 6) return 1;
  Grid D(h[0], h[1], h[2]), F(h[0], h[1], h[2]), T(h[0], h[1], h[2]);
  for (Grid *g : {&D, &F, &T}) if (fread(g->d.data(), 4, g->d.size(), f) != g->d.size()) return 1;
  fclose(f);
  V org(h[3], h[4], h[5]);
  initNoise((int)k_("seed", 7));
  int W = k_("w", 384), H = k_("h", W);
  float yaw = k_("yaw", 0) * M_PI / 180, pitch = k_("pitch", 0) * M_PI / 180;
  V ctr(k_("cx", 128), k_("cy", 128), k_("cz", 128)); float half = k_("half", 128); // half height in voxels
  // volumetric emission
  float emit = k_("emit", 0.05f), pw = k_("pow", 1.5f), cut = k_("cut", 0), fg = k_("fg", 1), tg = k_("tg", 0), fext = k_("fext", 0.05f);
  // smoke
  float ext = k_("ext", 0), dcut = k_("dcut", 0), dg = k_("dg", 1), clear = k_("clear", 0), clearAt = k_("clearAt", 0.5f), amb = k_("amb", 0.1f), lext = k_("lext", ext);
  float glow = k_("glow", 0), glowR = k_("glowR", 8);
  // sheets
  float sheet = k_("sheet", 0), iso = k_("iso", 0.15f), iso2 = k_("iso2", 0), sheet2 = k_("sheet2", 0.6f), sw = k_("sw", 0.7f), cap = k_("cap", 5);
  float tail = k_("tail", 4), tk = k_("tk", 0.15f), body = k_("body", 0), ab = k_("ab", 0.08f), sblur = k_("sblur", 0.7f);
  float h0 = k_("h0", 0.3f), h1 = k_("h1", 2.5f), hr = k_("hr", 5), hp = k_("hp", 1), hmax = k_("hmax", 2.5f);
  float var = k_("var", 0), varF = k_("varF", 0.03f), varT = k_("t", 0), rag = k_("rag", 0), ragF = k_("ragF", 0.08f);
  float rimv = k_("rimv", 0), rimF = k_("rimF", 0.05f), rim = k_("rim", 1), halo = k_("halo", 0), haloW = k_("haloW", 2);
  float zcut = k_("zcut", -1e9f), zsoft = k_("zsoft", 10), zclip = k_("zclip", -1e9f), zclipS = k_("zclips", 20);
  V str(k_("sx", 1), k_("sy", 1), k_("sz", 1)); // stretch of the volume about the centre
  bool six = k_("six", 0) > 0;
  int src = k_("src", 1);
  float step = k_("step", 0.6f);

  if (zclip > -1e8f) FORALL(D) { // cut away the stem so the sheet closes underneath
    float m = ss(zclip, zclip + zclipS, k + org.z); size_t id = D.id(i, j, k); D.d[id] *= m; F.d[id] *= m; T.d[id] *= m;
  }
  Grid E(h[0], h[1], h[2]), X(h[0], h[1], h[2]), A(h[0], h[1], h[2]);
  for (size_t i = 0; i < D.d.size(); i++) {
    float v = max(0.f, F.d[i] * fg + T.d[i] * tg - cut);
    E.d[i] = emit > 0 ? powf(v, pw) * emit : 0;
    A.d[i] = fext * min(1.f, sqrtf(v));
    float d = max(0.f, D.d[i] * dg - dcut);
    if (clear > 0) d *= 1 - clear * ss(0, clearAt, v);
    X.d[i] = d;
  }
  Grid S1, S2, Ht, Rv;
  if (sheet > 0) {
    Grid S = blurred(src == 0 ? F : src == 1 ? T : D, sblur);
    Ht = blurred(S, hr);
    for (auto &v : Ht.d) v = powf(clamp(h0 + h1 * v, 0.f, hmax), hp);
    if (rag > 0 || var > 0) {
      Grid S0 = S;
      FORALL(S) {
        size_t id = S.id(i, j, k); if (Ht.d[id] <= 0 && S0.d[id] <= 0) continue;
        V p = V(i, j, k) + org;
        if (rag > 0 && S0.d[id] > 0) S.d[id] = S0.d[id] + rag * iso * fbm(p * ragF + V(0, 0, -varT), 3) * 2 * ss(0, iso * 0.5f, S0.d[id]);
        if (var > 0) Ht.d[id] *= max(0.f, 1 + var * 2.5f * fbm(p * varF + V(3, 7, -varT * 0.5f), 2));
      }
    }
    S1 = signedDist(S, iso);
    if (rimv > 0) { // the front burns unevenly, so silhouettes break up
      Rv = Grid(h[0], h[1], h[2]);
      FORALL(Rv) { size_t id = Rv.id(i, j, k); if (fabsf(S1.d[id]) > 8) { Rv.d[id] = 1; continue; } Rv.d[id] = max(0.f, 1 + rimv * 3 * fbm((V(i, j, k) + org) * rimF + V(11, 5, -varT), 2)); }
    }
    if (iso2 > 0) S2 = signedDist(S, iso2);
  }
  // camera: fwd points from the volume toward the camera
  V fwd(sinf(yaw) * cosf(pitch), -cosf(yaw) * cosf(pitch), sinf(pitch));
  V right = nrm(cross(V(0, 0, 1), fwd)), up = cross(fwd, right);
  bool smoke = ext > 0;
  Grid L, G, L6[6];
  if (smoke && six) { Vol v; v.up = 1; v.D = X; V d6[6] = {right, right * -1, up, up * -1, fwd, fwd * -1}; for (int l = 0; l < 6; l++) L6[l] = lightGrid(v, d6[l], lext, amb); }
  else if (smoke) { Vol v; v.up = 1; v.D = X; L = lightGrid(v, nrm(up + fwd * k_("lf", 0.4f) + right * k_("lr", 0.3f)), lext, amb); }
  if (glow > 0) { Grid src2 = E; if (sheet > 0) for (size_t i = 0; i < E.d.size(); i++) src2.d[i] += S1.d[i] > 0 ? Ht.d[i] * 0.05f : 0; G = blurred(src2, glowR); }

  // projected bounds of the volume in stretched view space
  float lo[3] = {1e9f, 1e9f, 1e9f}, hi[3] = {-1e9f, -1e9f, -1e9f};
  for (int c = 0; c < 8; c++) {
    V q = (org + V(c & 1 ? h[0] : 0, c & 2 ? h[1] : 0, c & 4 ? h[2] : 0) - ctr) * str;
    float pr[3] = {dot(q, right), dot(q, up), dot(q, fwd)};
    for (int a = 0; a < 3; a++) { lo[a] = min(lo[a], pr[a]); hi[a] = max(hi[a], pr[a]); }
  }
  float ppv = k_("ppv", 0); int X0 = 0, Y0 = 0;
  float vpp, left, top; // voxels per pixel, view-space corner
  if (ppv > 0) {
    vpp = 1 / ppv; X0 = floorf(lo[0] * ppv) - 2; Y0 = floorf(-hi[1] * ppv) - 2;
    W = int(ceilf(hi[0] * ppv)) + 2 - X0; H = int(ceilf(-lo[1] * ppv)) + 2 - Y0;
    left = X0 * vpp; top = -Y0 * vpp;
  } else { vpp = 2 * half / H; left = -W * 0.5f * vpp; top = half; }
  float depth = hi[2] + 1;
  int N = (hi[2] - lo[2] + 2) / step + 1; float k = 1 / (sw * 1.7725f);
  V inv(1 / str.x, 1 / str.y, 1 / str.z);
  int C = six ? 7 : 5;
  vector<float> out((size_t)W * H * C);
#pragma omp parallel for schedule(dynamic, 2)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    float a = left + (x + .5f) * vpp, b = top - (y + .5f) * vpp;
    V o = ctr - org + (right * a + up * b + fwd * depth) * inv, dir = fwd * inv;
    float jt = rnd((x + X0 + 4096) * 7919 + (y + Y0 + 4096) * 104729);
    if (six) {
      float T6 = 1, acc[6] = {0};
      for (int s = 0; s < N && T6 > 0.01f; s++) {
        V p = o - dir * ((s + jt) * step);
        if (p.x < 0 || p.y < 0 || p.z < 0 || p.x > h[0] - 1 || p.y > h[1] - 1 || p.z > h[2] - 1) continue;
        float d = X.s(p) * ext; if (d <= 1e-4f) continue;
        float al = 1 - expf(-d * step);
        for (int l = 0; l < 6; l++) acc[l] += T6 * al * L6[l].s(p);
        T6 *= 1 - al;
      }
      float al = 1 - T6, *q = &out[((size_t)y * W + x) * 7];
      for (int l = 0; l < 6; l++) q[l] = al > 1e-3f ? acc[l] / al : 0.6f;
      q[6] = al; continue;
    }
    float Tr = 1, Em = 0, li = 0, ws = 0, gl = 0, cov = 0, p1 = 0, p2 = 0; bool have = false;
    auto sh = [&](float u, float v) { float m = 0.5f * (u + v), hh = max(0.5f * fabsf(v - u), step / cap); return band(m - hh, m + hh, sw) * k; };
    for (int s = 0; s < N && Tr > 0.005f; s++) {
      V p = o - dir * ((s + jt) * step);
      if (p.x < 0 || p.y < 0 || p.z < 0 || p.x > h[0] - 1 || p.y > h[1] - 1 || p.z > h[2] - 1) { have = false; continue; }
      float zm = zcut > -1e8f ? ss(zcut, zcut + zsoft, p.z + org.z) : 1;
      float e = emit > 0 ? E.s(p) : 0, xf = fext > 0 ? A.s(p) : 0, xs = smoke ? X.s(p) * ext : 0;
      if (sheet > 0) {
        float d1 = S1.s(p), d2 = iso2 > 0 ? S2.s(p) : 0;
        if (!have) { p1 = d1; p2 = d2; have = true; }
        if (d1 > -3 * sw || p1 > -3 * sw) {
          float ht = Ht.s(p), in = ss(-0.3f, 1.0f, d1);
          float rv = rim * (rimv > 0 ? Rv.s(p) : 1);
          float es = sh(p1, d1) * rv + in * (tk * expf(-max(d1, 0.f) / tail) + body);
          if (halo > 0 && d1 < 0) es += halo * expf(d1 / haloW);
          if (iso2 > 0) es += sheet2 * (sh(p2, d2) + ss(-0.3f, 1.0f, d2) * tk * expf(-max(d2, 0.f) / tail));
          e += es * sheet * ht; xf += ab * in;
        }
        p1 = d1; p2 = d2;
      }
      e *= zm; xf *= zm; xs *= zm;
      if (e <= 0 && xs <= 1e-5f && xf <= 1e-5f) continue;
      float xt = xs + xf, al = 1 - expf(-xt * step), seg = xt > 1e-6f ? al / xt : step;
      Em += Tr * e * seg;
      if (xt > 1e-6f) {
        float w = Tr * al;
        if (xs > 1e-5f) { float q = w * xs / xt; li += q * L.s(p); ws += q; if (glow > 0) gl += q * G.s(p) * glow; }
        cov += w * xf / xt;
      }
      Tr *= 1 - al;
    }
    float *q = &out[((size_t)y * W + x) * 5];
    q[0] = Em; q[1] = ws; q[2] = ws > 1e-4f ? li / ws : 0; q[3] = gl; q[4] = cov;
  }
  FILE *fo = fopen(argv[2], "wb");
  if (ppv > 0) { int hd[4] = {W, H, X0, Y0}; fwrite(hd, 4, 4, fo); }
  fwrite(out.data(), 4, out.size(), fo); fclose(fo);
}
