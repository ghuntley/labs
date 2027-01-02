// Renders one volume (see fxvol.h) into a flipbook frame with six-way lighting and fire emission.
//   g++ -O3 -march=native -fopenmp vol.cpp -o vol
//   vol in.fxv out.f32 key=value ...
// Output: int32 w h x0 y0 nch, then float32 pixels. (x0, y0) is the pixel offset of the image corner
// from the projection of (cx, cy, cz), y down. Channels:
//   0..5 light arriving from +x -x +y -y +z(front) -z(back) in view space, unpremultiplied
//   6 smoke alpha   7 emission   8 fire light scattered in smoke   9 fire coverage
// Lengths given to the renderer (ext, emit, ...) are per source unit.
#include "fxvol.h"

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

// Light reaching every cell of a view-aligned extinction grid from one axis direction.
// `ax` 0..2, `sg` +1 when the light sits on the positive side.
static Grid sweep(const Grid &X, int ax, int sg, float step, float ms, float msk, float diff, float amb) {
  int n[3] = {X.nx, X.ny, X.nz}; size_t st[3] = {1, (size_t)X.nx, (size_t)X.nx * X.ny};
  int A = (ax + 1) % 3, B = (ax + 2) % 3, NA = n[A], NB = n[B], N = n[ax];
  Grid L(X.nx, X.ny, X.nz);
  vector<float> od(NA * NB, 0), sc(NA * NB, 1), sc2(NA * NB, 1), tmp(NA * NB);
  for (int s = 0; s < N; s++) {
    int w = sg > 0 ? N - 1 - s : s;
#pragma omp parallel for
    for (int b = 0; b < NB; b++) for (int a = 0; a < NA; a++) {
      size_t id = a * st[A] + b * st[B] + w * st[ax]; int q = b * NA + a;
      float e = X.d[id] * step;
      float direct = expf(-(od[q] + 0.5f * e));
      float multi = 0.6f * sc[q] * expf(-0.5f * e * msk) + 0.4f * sc2[q] * expf(-0.5f * e * msk * 0.3f);
      L.d[id] = amb + (1 - amb) * mixf(direct, multi, ms);
      od[q] += e; sc[q] *= expf(-e * msk); sc2[q] *= expf(-e * msk * 0.3f);
    }
    if (diff > 0) for (vector<float> *f : {&sc, &sc2}) { // scattered light spreads sideways
      vector<float> &F = *f;
#pragma omp parallel for
      for (int b = 0; b < NB; b++) for (int a = 0; a < NA; a++) {
        int q = b * NA + a;
        float m = 0.25f * (F[b * NA + max(a - 1, 0)] + F[b * NA + min(a + 1, NA - 1)] + F[max(b - 1, 0) * NA + a] + F[min(b + 1, NB - 1) * NA + a]);
        tmp[q] = mixf(F[q], m, diff);
      }
      swap(F, tmp);
    }
  }
  return L;
}

int main(int argc, char **argv) {
  if (argc < 3) { fprintf(stderr, "vol in.fxv out.f32 key=value ...\n"); return 1; }
  parseArgs(argc, argv, 3);
  Volume vol; if (!readVol(argv[1], vol)) { fprintf(stderr, "cannot read %s\n", argv[1]); return 1; }
  initNoise((int)K("seed", 7));
  Grid &D = vol.ch[0], &T = vol.ch[1], &F = vol.ch[2];
  float vox = vol.vox; V org = vol.org;
  // camera
  float yaw = K("yaw", 0) * M_PI / 180, pitch = K("pitch", 0) * M_PI / 180, ppv = K("ppv", 1);
  V ctr(K("cx", 0), K("cy", 0), K("cz", 0));
  V str(K("sx", 1), K("sy", 1), K("sz", 1));
  V fwd(sinf(yaw) * cosf(pitch), sinf(pitch), cosf(yaw) * cosf(pitch));
  V right = nrm(cross(V(0, 1, 0), fwd)), up = cross(fwd, right);
  // smoke
  float ext = K("ext", 0.2f), dg = K("dg", 1), dcut = K("dcut", 0), dpow = K("dpow", 1), dmax = K("dmax", 1e9f);
  float lext = K("lext", 1), ms = K("ms", 0.35f), msk = K("msk", 0.35f), diff = K("diff", 0.5f), amb = K("amb", 0.03f), cav = K("cav", 0.5f), cavR = K("cavR", 6);
  float clear = K("clear", 0), clearAt = K("clearAt", 0.5f), sharpen = K("sharpen", 0);
  // fire
  float tg = K("tg", 1), fg = K("fg", 0), cut = K("cut", 0), pw = K("pow", 2), emit = K("emit", 0), fext = K("fext", 0);
  float sheet = K("sheet", 0), iso = K("iso", 0.3f), sw = K("sw", 0.7f), cap = K("cap", 6), tail = K("tail", 4), tk = K("tk", 0.12f), body = K("body", 0), ab = K("ab", 0.1f);
  float sblur = K("sblur", 0.7f), h0 = K("h0", 0.2f), h1 = K("h1", 1.5f), hr = K("hr", 5), hp = K("hp", 1.5f), hmax = K("hmax", 3);
  float var = K("var", 0), varF = K("varF", 0.03f), t = K("t", 0), rag = K("rag", 0), ragF = K("ragF", 0.08f), rimv = K("rimv", 0), rimF = K("rimF", 0.05f);
  float halo = K("halo", 0), haloW = K("haloW", 2), glow = K("glow", 0), glowR = K("glowR", 10), rise = K("rise", 1);
  float ycut = K("ycut", -1e9f), ysoft = K("ysoft", 10), ytop = K("ytop", 1e9f), ytopS = K("ytopS", 20);
  float rcut = K("rcut", 1e9f), rsoft = K("rsoft", 10); // spherical crop about (rx, ry, rz)
  V rc(K("rx", ctr.x), K("ry", ctr.y), K("rz", ctr.z));
  float step = K("step", 0.7f);
  bool fire = emit > 0 || sheet > 0, smoke = ext > 0;

  Grid H(D.nx, D.ny, D.nz), X(D.nx, D.ny, D.nz);
  Grid Db; if (sharpen > 0) Db = blurred(D, 2.0f);
  FORALL(D) {
    size_t id = D.id(i, j, k); V p = org + V(i, j, k) * vox;
    float m = 1;
    if (ycut > -1e8f) m *= ss(ycut, ycut + ysoft, p.y);
    if (ytop < 1e8f) m *= ss(ytop, ytop - ytopS, p.y);
    if (rcut < 1e8f) m *= ss(rcut, rcut - rsoft, len(p - rc));
    float h = max(0.f, T.d[id] * tg + F.d[id] * fg - cut) * m;
    H.d[id] = h;
    float d = D.d[id]; if (sharpen > 0) d = max(0.f, d + sharpen * (d - Db.d[id]));
    d = min(dmax, max(0.f, d * dg - dcut));
    if (dpow != 1) d = powf(d, dpow);
    if (clear > 0) d *= 1 - clear * ss(0, clearAt, h);
    X.d[id] = d * m * ext;
  }
  Db = Grid();
  Grid E, A, S1, Ht, Rv;
  if (fire) {
    E = Grid(D.nx, D.ny, D.nz); A = Grid(D.nx, D.ny, D.nz);
    for (size_t i = 0; i < H.d.size(); i++) { E.d[i] = emit > 0 ? powf(H.d[i], pw) * emit : 0; A.d[i] = fext * min(1.f, H.d[i]); }
  }
  if (sheet > 0) {
    Grid S = blurred(H, sblur);
    Ht = blurred(S, hr);
    for (auto &v : Ht.d) v = powf(clamp(h0 + h1 * v, 0.f, hmax), hp);
    if (rag > 0 || var > 0) {
      Grid S0 = S;
      FORALL(S) {
        size_t id = S.id(i, j, k); if (S0.d[id] <= 1e-4f && Ht.d[id] <= powf(h0, hp) + 1e-3f) continue;
        V p = org + V(i, j, k) * vox;
        if (rag > 0 && S0.d[id] > 0) S.d[id] = S0.d[id] + rag * iso * fbm(p * ragF + V(0, -t * rise, 0), 3) * 2 * ss(0, iso * 0.5f, S0.d[id]);
        if (var > 0) Ht.d[id] *= max(0.f, 1 + var * 2.5f * fbm(p * varF + V(3, 7 - t * 0.5f * rise, 1), 2));
      }
    }
    S1 = signedDist(S, iso);
    if (rimv > 0) {
      Rv = Grid(D.nx, D.ny, D.nz, 1);
      FORALL(Rv) { size_t id = Rv.id(i, j, k); if (fabsf(S1.d[id]) > 8) continue; Rv.d[id] = max(0.f, 1 + rimv * 3 * fbm((org + V(i, j, k) * vox) * rimF + V(11, 5 - t * rise, 0), 2)); }
    }
  }
  Grid G;
  if (fire && glow > 0 && smoke) {
    Grid src = E;
    if (sheet > 0) for (size_t i = 0; i < E.d.size(); i++) if (S1.d[i] > 0) src.d[i] += Ht.d[i] * 0.05f * sheet;
    // Fire light reaching the smoke: near and far scatter, dimmed by the soot in between.
    Grid g1 = blurred(src, glowR * 0.5f), g2 = blurred(src, glowR * 1.6f), occ = blurred(X, glowR * 0.6f);
    G = g1;
    for (size_t i = 0; i < G.d.size(); i++) { float o = occ.d[i] * glowR * vox; G.d[i] = g1.d[i] * expf(-o * 0.5f) + 1.5f * g2.d[i] * expf(-o * 1.2f); }
  }

  // projected bounds
  float lo[3] = {1e9f, 1e9f, 1e9f}, hi[3] = {-1e9f, -1e9f, -1e9f};
  for (int c = 0; c < 8; c++) {
    V q = (org + V(c & 1 ? D.nx : 0, c & 2 ? D.ny : 0, c & 4 ? D.nz : 0) * vox - ctr) * str;
    float pr[3] = {dot(q, right), dot(q, up), dot(q, fwd)};
    for (int a = 0; a < 3; a++) { lo[a] = min(lo[a], pr[a]); hi[a] = max(hi[a], pr[a]); }
  }
  float vpp = 1 / ppv;
  int X0 = floorf(lo[0] * ppv) - 2, Y0 = floorf(-hi[1] * ppv) - 2;
  int W = int(ceilf(hi[0] * ppv)) + 2 - X0, Hh = int(ceilf(-lo[1] * ppv)) + 2 - Y0;
  float left = X0 * vpp, top = -Y0 * vpp, depth = hi[2] + vox;
  V inv(1 / str.x, 1 / str.y, 1 / str.z);
  auto toGrid = [&](float a, float b, float c) { return (ctr + (right * a + up * b + fwd * c) * inv - org) * (1 / vox); };

  // lighting on a coarser view-aligned grid
  Grid L6[6]; float lc = 1; int lres = K("lres", 160);
  if (smoke) {
    float span = max({hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]});
    lc = max(vox, span / lres);
    Grid VX(max(4, (int)ceilf((hi[0] - lo[0]) / lc)), max(4, (int)ceilf((hi[1] - lo[1]) / lc)), max(4, (int)ceilf((hi[2] - lo[2]) / lc)));
    Grid XS = lc > vox * 1.5f ? blurred(X, 0.4f * lc / vox) : X;
    FORALL(VX) VX.at(i, j, k) = XS.out(toGrid(lo[0] + (i + .5f) * lc, lo[1] + (j + .5f) * lc, lo[2] + (k + .5f) * lc)) * lext;
    // creases between billows see less sky
    Grid occ; if (cav > 0) occ = blurred(VX, max(1.f, cavR / lc));
    for (int l = 0; l < 6; l++) {
      L6[l] = sweep(VX, l / 2, l % 2 ? -1 : 1, lc, ms, msk, diff, amb);
      if (cav > 0) for (size_t i = 0; i < VX.d.size(); i++) L6[l].d[i] *= expf(-cav * occ.d[i] * cavR);
    }
  }

  float stp = step * vox; int N = (hi[2] - lo[2]) / stp + 3; float kk = 1 / (sw * 1.7725f);
  const int C = 10;
  vector<float> out((size_t)W * Hh * C, 0);
  V dir = fwd * inv * (1 / vox);
#pragma omp parallel for schedule(dynamic, 2)
  for (int y = 0; y < Hh; y++) for (int x = 0; x < W; x++) {
    float a = left + (x + .5f) * vpp, b = top - (y + .5f) * vpp;
    V o = toGrid(a, b, depth);
    float jt = rnd((x + X0 + 8192) * 7919 + (y + Y0 + 8192) * 104729) * 0.8f;
    float Tr = 1, Em = 0, acc[6] = {0}, ws = 0, gl = 0, cov = 0, p1 = 0; bool have = false;
    float la = (a - lo[0]) / lc - .5f, lb = (b - lo[1]) / lc - .5f;
    for (int s = 0; s < N && Tr > 0.004f; s++) {
      float dist = (s + jt) * stp; V p = o - dir * (dist / vox);
      if (p.x < 0 || p.y < 0 || p.z < 0 || p.x > D.nx - 1 || p.y > D.ny - 1 || p.z > D.nz - 1) { have = false; continue; }
      float xs = smoke ? X.s(p) : 0, e = 0, xf = 0;
      if (fire) {
        if (emit > 0) e = E.s(p);
        if (fext > 0) xf = A.s(p);
        if (sheet > 0) {
          float d1 = S1.s(p);
          if (!have) { p1 = d1; have = true; }
          if (d1 > -3 * sw - haloW * (halo > 0) * 3 || p1 > -3 * sw) {
            float ht = Ht.s(p), in = ss(-0.3f, 1.0f, d1);
            float m = 0.5f * (p1 + d1), hh = max(0.5f * fabsf(d1 - p1), step / cap);
            float es = band(m - hh, m + hh, sw) * kk * (rimv > 0 ? Rv.s(p) : 1) + in * (tk * expf(-max(d1, 0.f) / tail) + body);
            if (halo > 0 && d1 < 0) es += halo * expf(d1 / haloW);
            e += es * sheet * ht / vox; xf += ab * in / vox;
          }
          p1 = d1;
        }
      }
      if (e <= 0 && xs <= 1e-6f && xf <= 1e-6f) continue;
      float xt = xs + xf, al = 1 - expf(-xt * stp), seg = xt > 1e-6f ? al / xt : stp;
      Em += Tr * e * seg;
      if (xt > 1e-6f) {
        float w = Tr * al;
        if (xs > 1e-6f) {
          float q = w * xs / xt, lz = (depth - dist - lo[2]) / lc - .5f;
          for (int l = 0; l < 6; l++) acc[l] += q * L6[l].s(la, lb, lz);
          ws += q; if (!G.empty()) gl += q * G.s(p) * glow;
        }
        cov += w * xf / xt;
      }
      Tr *= 1 - al;
    }
    float *q = &out[((size_t)y * W + x) * C];
    for (int l = 0; l < 6; l++) q[l] = ws > 1e-4f ? acc[l] / ws : 0;
    q[6] = ws; q[7] = Em; q[8] = gl; q[9] = cov;
  }
  FILE *fo = fopen(argv[2], "wb"); int hd[5] = {W, Hh, X0, Y0, C}; fwrite(hd, 4, 5, fo); fwrite(out.data(), 4, out.size(), fo); fclose(fo);
}
