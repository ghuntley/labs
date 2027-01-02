// 3D gas solver for flipbooks. Writes volume files for vol.cpp.
//   g++ -O3 -march=native -fopenmp sim.cpp -o sim
//   sim <kind> <outdir> [res=96] [frames=32] [seed=1] key=value ...
// kinds: puff wisp plume dust kick steam blast fireball flame swirl
// The domain is 100 units wide whatever the resolution. Staggered grid, multigrid pressure,
// MacCormack advection, vorticity confinement, shredding and combustion with expansion.
#include "fxvol.h"

// ------------------------------------------------------------------ pressure
struct Level { int n[3]; Grid p, b, r; };
struct Pressure {
  vector<Level> L; bool floor = false;
  void init(int nx, int ny, int nz, bool fl) {
    floor = fl; L.clear();
    while (true) {
      Level l; l.n[0] = nx; l.n[1] = ny; l.n[2] = nz; l.p = Grid(nx, ny, nz); l.b = Grid(nx, ny, nz); l.r = Grid(nx, ny, nz); L.push_back(move(l));
      if (min({nx, ny, nz}) < 12 || nx % 2 || ny % 2 || nz % 2) break;
      nx /= 2; ny /= 2; nz /= 2;
    }
  }
  inline float P(const Grid &g, int i, int j, int k) const {
    if (j < 0 && floor) j = 0;
    if (i < 0 || j < 0 || k < 0 || i >= g.nx || j >= g.ny || k >= g.nz) return 0;
    return g.at(i, j, k);
  }
  void relax(Level &l, int it) {
    Grid &p = l.p; const Grid &b = l.b;
    for (int n = 0; n < it; n++) for (int c = 0; c < 2; c++) {
#pragma omp parallel for collapse(2) if (p.d.size() > 20000)
      for (int k = 0; k < p.nz; k++) for (int j = 0; j < p.ny; j++) for (int i = (j + k + c) & 1; i < p.nx; i += 2) {
        float s;
        if (i > 0 && j > 0 && k > 0 && i < p.nx - 1 && j < p.ny - 1 && k < p.nz - 1) {
          size_t id = p.id(i, j, k), sy = p.nx, sz = (size_t)p.nx * p.ny; const float *q = &p.d[id];
          s = q[-1] + q[1] + q[-(long)sy] + q[sy] + q[-(long)sz] + q[sz];
        } else s = P(p, i - 1, j, k) + P(p, i + 1, j, k) + P(p, i, j - 1, k) + P(p, i, j + 1, k) + P(p, i, j, k - 1) + P(p, i, j, k + 1);
        float &v = p.at(i, j, k); v += 1.15f * ((s - b.at(i, j, k)) / 6 - v);
      }
    }
  }
  void cycle(int d) {
    Level &l = L[d];
    if (d == (int)L.size() - 1) { relax(l, 20); return; }
    relax(l, 2);
    Grid &p = l.p;
    FORALL(p) l.r.at(i, j, k) = l.b.at(i, j, k) - (P(p, i - 1, j, k) + P(p, i + 1, j, k) + P(p, i, j - 1, k) + P(p, i, j + 1, k) + P(p, i, j, k - 1) + P(p, i, j, k + 1) - 6 * p.at(i, j, k));
    Level &c = L[d + 1];
    FORALL(c.b) {
      float s = 0; for (int q = 0; q < 8; q++) s += l.r.at(2 * i + (q & 1), 2 * j + ((q >> 1) & 1), 2 * k + (q >> 2));
      c.b.at(i, j, k) = s * 0.5f; c.p.at(i, j, k) = 0; // mean * h^2 ratio
    }
    cycle(d + 1);
    FORALL(p) p.at(i, j, k) += c.p.s(i * .5f - .25f, j * .5f - .25f, k * .5f - .25f);
    relax(l, 2);
  }
  void solve(int n) { for (int i = 0; i < n; i++) cycle(0); }
};

// ------------------------------------------------------------------ solver
struct Sim {
  int nx, ny, nz; float h; // h: units per cell
  Grid u, v, w;            // faces: u[i] at x=i, cell centres at i+.5
  Grid den, tmp, fuel, flm, src;
  Grid cu, cv, cw;         // centred velocity
  Grid t1, t2, t3;
  Pressure pr;
  bool floor = false, burnOn = false;
  float time = 0;
  float buoy = 20, weight = 0, vort = 4, cool = 0.5f, diss = 0.05f, damp = 0.2f;
  float burn = 0, heat = 1.5f, soot = 0.5f, expand = 0, tmax = 2.5f;
  float turb = 0, turbF = 0.06f, turbRise = 10, shred = 0, disturb = 0, distF = 0.25f;
  V wind; float windK = 0;
  int cycles = 2;

  Sim(int a, int b, int c, bool fl) : nx(a), ny(b), nz(c), h(100.f / a), floor(fl) {
    u = Grid(nx + 1, ny, nz); v = Grid(nx, ny + 1, nz); w = Grid(nx, ny, nz + 1);
    for (Grid *g : {&den, &tmp, &fuel, &flm, &src, &cu, &cv, &cw, &t1, &t2, &t3}) *g = Grid(nx, ny, nz);
    pr.init(nx, ny, nz, fl);
  }
  void params() {
    buoy = K("buoy", buoy); weight = K("weight", weight); vort = K("vort", vort); cool = K("cool", cool); diss = K("diss", diss); damp = K("damp", damp);
    burn = K("burn", burn); heat = K("heat", heat); soot = K("soot", soot); expand = K("expand", expand); tmax = K("tmax", tmax);
    turb = K("turb", turb); turbF = K("turbF", turbF); turbRise = K("turbRise", turbRise); shred = K("shred", shred); disturb = K("disturb", disturb); distF = K("distF", distF);
    wind = V(K("wx", wind.x), K("wy", wind.y), K("wz", wind.z)); windK = K("windK", windK);
    burnOn = burn > 0;
  }
  // velocity in cells/s at cell-space point p (cell i spans [i, i+1])
  V vel(V p) const { return {u.s(p.x, p.y - .5f, p.z - .5f), v.s(p.x - .5f, p.y, p.z - .5f), w.s(p.x - .5f, p.y - .5f, p.z)}; }
  V pos(int i, int j, int k) const { return V(i + .5f, j + .5f, k + .5f) * h; }
  void centre() {
    FORALL(cu) { cu.at(i, j, k) = .5f * (u.at(i, j, k) + u.at(i + 1, j, k)); cv.at(i, j, k) = .5f * (v.at(i, j, k) + v.at(i, j + 1, k)); cw.at(i, j, k) = .5f * (w.at(i, j, k) + w.at(i, j, k + 1)); }
  }
  V back(V p, float dt) const { V m = p - vel(p) * (0.5f * dt); return p - vel(m) * dt; }

  // Advect grid g whose samples sit at offset o in cell space.
  vector<V> trace;
  void advect(Grid &g, V o, float dt, bool mc, Grid &a, Grid &b, Grid &c, bool cached = false) {
    if (cached) { FORALL(g) { size_t n = g.id(i, j, k); a.d[n] = g.s(trace[n]); } }
    else { FORALL(g) { V p = V(i, j, k) + o; a.at(i, j, k) = g.s(back(p, dt) - o); } }
    if (!mc) { swap(g.d, a.d); return; }
    FORALL(g) { V p = V(i, j, k) + o; b.at(i, j, k) = a.s(p + vel(p) * dt - o); }
    FORALL(g) {
      V q = cached ? trace[g.id(i, j, k)] : back(V(i, j, k) + o, dt) - o; float lo, hi; g.mm(q, lo, hi);
      c.at(i, j, k) = clamp(a.at(i, j, k) + 0.5f * (g.at(i, j, k) - b.at(i, j, k)), lo, hi);
    }
    swap(g.d, c.d);
  }
  void traceC(float dt) { trace.resize(den.d.size()); FORALL(den) trace[den.id(i, j, k)] = back(V(i + .5f, j + .5f, k + .5f), dt) - V(.5f, .5f, .5f); }
  void advectC(Grid &g, float dt, bool mc = true) { advect(g, V(.5f, .5f, .5f), dt, mc, t1, t2, t3, true); }
  void advectV(float dt) {
    Grid nu = u, nv = v, nw = w;
    auto go = [&](Grid &g, V o) { Grid a(g.nx, g.ny, g.nz), b(g.nx, g.ny, g.nz), c(g.nx, g.ny, g.nz); advect(g, o, dt, true, a, b, c); };
    go(nu, V(0, .5f, .5f)); go(nv, V(.5f, 0, .5f)); go(nw, V(.5f, .5f, 0));
    swap(u.d, nu.d); swap(v.d, nv.d); swap(w.d, nw.d);
  }
  void project() {
    Grid &b = pr.L[0].b;
    FORALL(b) b.at(i, j, k) = (u.at(i + 1, j, k) - u.at(i, j, k)) + (v.at(i, j + 1, k) - v.at(i, j, k)) + (w.at(i, j, k + 1) - w.at(i, j, k)) - src.at(i, j, k);
    pr.solve(cycles);
    const Grid &p = pr.L[0].p;
    FORALL(u) u.at(i, j, k) -= pr.P(p, i, j, k) - pr.P(p, i - 1, j, k);
    FORALL(v) { if (floor && j == 0) v.at(i, j, k) = 0; else v.at(i, j, k) -= pr.P(p, i, j, k) - pr.P(p, i, j - 1, k); }
    FORALL(w) w.at(i, j, k) -= pr.P(p, i, j, k) - pr.P(p, i, j, k - 1);
  }
  // add a centred acceleration field (cells/s^2) to the faces
  void push(const Grid &fx, const Grid &fy, const Grid &fz, float dt) {
    FORALL(u) u.at(i, j, k) += .5f * (fx.cl(i - 1, j, k) + fx.cl(i, j, k)) * dt;
    FORALL(v) v.at(i, j, k) += .5f * (fy.cl(i, j - 1, k) + fy.cl(i, j, k)) * dt;
    FORALL(w) w.at(i, j, k) += .5f * (fz.cl(i, j, k - 1) + fz.cl(i, j, k)) * dt;
  }
  void setVel(int i, int j, int k, V vel, float a) { // vel in units/s
    vel = vel * (1 / h);
    for (int s = 0; s < 2; s++) {
      float &A = u.at(i + s, j, k), &B = v.at(i, j + s, k), &C = w.at(i, j, k + s);
      A = mixf(A, vel.x, a); B = mixf(B, vel.y, a); C = mixf(C, vel.z, a);
    }
  }

  void forces(float dt) {
    centre();
    Grid fx(nx, ny, nz), fy(nx, ny, nz), fz(nx, ny, nz);
    // curl noise on a coarse lattice
    int cs = 4; Grid qx(nx / cs + 2, ny / cs + 2, nz / cs + 2), qy = qx, qz = qx;
    if (turb > 0) FORALL(qx) { V c = curl(V(i, j, k) * (cs * h * turbF) + V(0, -time * turbRise * turbF, time * 0.2f)); qx.at(i, j, k) = c.x; qy.at(i, j, k) = c.y; qz.at(i, j, k) = c.z; }
    Grid ox, oy, oz, om;
    if (vort > 0) {
      ox = Grid(nx, ny, nz); oy = ox; oz = ox; om = ox;
#pragma omp parallel for collapse(2)
      for (int k = 1; k < nz - 1; k++) for (int j = 1; j < ny - 1; j++) for (int i = 1; i < nx - 1; i++) {
        V c(0.5f * (cw.at(i, j + 1, k) - cw.at(i, j - 1, k) - cv.at(i, j, k + 1) + cv.at(i, j, k - 1)),
            0.5f * (cu.at(i, j, k + 1) - cu.at(i, j, k - 1) - cw.at(i + 1, j, k) + cw.at(i - 1, j, k)),
            0.5f * (cv.at(i + 1, j, k) - cv.at(i - 1, j, k) - cu.at(i, j + 1, k) + cu.at(i, j - 1, k)));
        ox.at(i, j, k) = c.x; oy.at(i, j, k) = c.y; oz.at(i, j, k) = c.z; om.at(i, j, k) = len(c);
      }
    }
    FORALL(den) {
      size_t n = den.id(i, j, k); float s = 0, f = 0;
      if (burnOn && fuel.d[n] > 1e-4f) {
        float b = min(fuel.d[n], burn * dt * (0.5f + fuel.d[n]));
        fuel.d[n] -= b; tmp.d[n] = min(tmp.d[n] + b * heat, tmax); den.d[n] += b * soot; s = b * expand / dt; f = b / dt / burn;
      }
      flm.d[n] = max(f, flm.d[n] * expf(-6 * dt));
      src.d[n] = s;
      float T = tmp.d[n], d = den.d[n];
      V F(0, (buoy * T - weight * d) / h, 0);
      float mask = sat(d * 3 + T * 2);
      if (turb > 0 && mask > 0.01f) { V q = V(i, j, k) * (1.f / cs); F += V(qx.s(q), qy.s(q), qz.s(q)) * (turb / h * mask); }
      bool inner = i > 1 && j > 1 && k > 1 && i < nx - 2 && j < ny - 2 && k < nz - 2;
      if (vort > 0 && inner) {
        V g(om.at(i + 1, j, k) - om.at(i - 1, j, k), om.at(i, j + 1, k) - om.at(i, j - 1, k), om.at(i, j, k + 1) - om.at(i, j, k - 1));
        F += cross(nrm(g), V(ox.d[n], oy.d[n], oz.d[n])) * (vort * 1.5f / h);
      }
      if (shred > 0 && inner && T > 0.05f) { // push along the temperature gradient, flipping with heat
        V g(tmp.at(i + 1, j, k) - tmp.at(i - 1, j, k), tmp.at(i, j + 1, k) - tmp.at(i, j - 1, k), tmp.at(i, j, k + 1) - tmp.at(i, j, k - 1));
        float sgn = mixf(-1, 1, ss(0.3f, 1.2f, T));
        F += nrm(g) * (sgn * shred / h * sat(len(g) * 4 / h));
      }
      if (disturb > 0 && mask > 0.05f) {
        float edge = inner ? len(V(den.at(i + 1, j, k) - den.at(i - 1, j, k), den.at(i, j + 1, k) - den.at(i, j - 1, k), den.at(i, j, k + 1) - den.at(i, j, k - 1))) / h : 0;
        if (edge > 0.02f || T > 0.2f) {
          V p = pos(i, j, k) * distF + V(0, -time * 1.5f, time);
          V r(noise(p), noise(p + V(41, 7, 3)), noise(p + V(5, 23, 61)));
          F += r * (2 * disturb / h * sat(edge * 3 + T * 0.5f));
        }
      }
      if (windK > 0) F += (wind * (1 / h) - V(cu.d[n], cv.d[n], cw.d[n])) * (windK * mask);
      fx.d[n] = F.x; fy.d[n] = F.y; fz.d[n] = F.z;
      tmp.d[n] = max(0.f, T - cool * dt * (0.3f + T * T * 0.7f));
      den.d[n] = max(0.f, d * expf(-diss * dt) - diss * 0.05f * dt);
    }
    push(fx, fy, fz, dt);
    if (damp > 0) { float k1 = expf(-damp * dt); for (Grid *g : {&u, &v, &w}) for (float &x : g->d) x *= k1; }
  }
  void step(float dt) {
    forces(dt); project(); advectV(dt); project(); traceC(dt);
    advectC(den, dt); advectC(tmp, dt);
    if (burnOn) { advectC(fuel, dt); advectC(flm, dt); }
    time += dt;
  }
};

// ------------------------------------------------------------------ detail
// Sub-grid billows carried by the flow on two alternating coordinate sets.
struct Detail {
  float warp = 0, freq = 0.08f, erode = 0, crisp = 0, wisp = 0, lace = 0, up = 1.5f, period = 1.2f, gain = 1, cut = 0, edge = 5, follow = 0.6f, h = 1;
  Grid c[2][3]; float age[2] = {0, 0};
  void params() { warp = K("warp", warp); freq = K("freq", freq); erode = K("erode", erode); crisp = K("crisp", crisp); wisp = K("wisp", wisp); lace = K("lace", lace); up = K("up", up); period = K("period", period); gain = K("gain", gain); cut = K("cut", cut); follow = K("follow", follow); }
  void reset(Sim &S, int s) { for (int a = 0; a < 3; a++) if (c[s][a].empty()) c[s][a] = Grid(S.nx, S.ny, S.nz); FORALL(S.den) { V p = S.pos(i, j, k); c[s][0].at(i, j, k) = p.x + s * 37; c[s][1].at(i, j, k) = p.y; c[s][2].at(i, j, k) = p.z; } }
  void init(Sim &S) { params(); h = S.h; reset(S, 0); reset(S, 1); age[0] = 0; age[1] = period / 2; }
  bool on() const { return warp > 0 || erode > 0 || lace > 0; }
  void step(Sim &S, float dt) {
    if (!on()) return;
    if (period <= 0) { for (int a = 0; a < 3; a++) S.advectC(c[0][a], dt, false); return; }
    for (int s = 0; s < 2; s++) {
      age[s] += dt;
      if (age[s] >= period) { age[s] -= period; reset(S, s); continue; }
      for (int a = 0; a < 3; a++) S.advectC(c[s][a], dt, false);
    }
  }
  template <class Fn> float field(V g, Fn fn) const {
    if (period <= 0) return fn(mixv((g + V(.5f, .5f, .5f)) * h, V(c[0][0].s(g), c[0][1].s(g), c[0][2].s(g)), follow) * freq);
    float w0 = 1 - fabsf(2 * age[0] / period - 1), w1 = 1 - w0, r = 0;
    if (w0 > 0.01f) r += w0 * fn(V(c[0][0].s(g), c[0][1].s(g), c[0][2].s(g)) * freq);
    if (w1 > 0.01f) r += w1 * fn(V(c[1][0].s(g), c[1][1].s(g), c[1][2].s(g)) * freq);
    return r;
  }
  Volume bake(Sim &S, bool fire, float extraCut = 0, float extraGain = 1) {
    Volume o; int X = S.nx * up, Y = S.ny * up, Z = S.nz * up; o.vox = S.h / up; o.nch = fire ? 3 : 1;
    for (int a = 0; a < 3; a++) o.ch[a] = Grid(X, Y, Z);
    float w0 = period > 0 ? 1 - fabsf(2 * age[0] / period - 1) : 1, norm = 1 / sqrtf(w0 * w0 + (1 - w0) * (1 - w0));
    FORALL(o.ch[0]) {
      V g = V(i + .5f, j + .5f, k + .5f) * (1 / up) - V(.5f, .5f, .5f);
      float m = min({g.x, g.z, S.nx - 1 - g.x, S.ny - 1 - g.y, S.nz - 1 - g.z}); if (!S.floor) m = min(m, g.y);
      m = ss(0, edge, m * S.h); if (m <= 0) continue;
      float d0 = S.den.s(g), t0 = fire ? S.tmp.s(g) : 0;
      if (d0 < 0.003f && t0 < 0.1f) continue;
      V q = g;
      if (warp > 0) {
        V dsp(field(g, [](V c) { return fbm(c, 3); }), field(g, [](V c) { return fbm(c + V(9.1f, 3.3f, 1.7f), 3); }), field(g, [](V c) { return fbm(c + V(-4.2f, 8.8f, 5.5f), 3); }));
        q = g + dsp * (warp * norm / S.h);
      }
      float d = S.den.s(q) * gain * extraGain;
      if (erode > 0 && d > 0) {
        float b = field(q, [&](V c) { return (wisp > 0 ? fbm(c * 1.2f, 4) * 0.9f + 0.08f : lobes(c * 1.2f) - 0.45f); }) * norm;
        d = d * (1 + erode * 0.4f) + erode * (b - 0.12f) * 1.8f * sat(1.6f - d * 0.6f + 0.3f);
      }
      d = max(0.f, d - cut - extraCut);
      if (crisp > 0) d = mixf(d, ss(0, 0.45f, d) * max(d, 0.6f), crisp);
      o.ch[0].at(i, j, k) = d * m;
      if (fire) {
        float t = S.tmp.s(q), f = S.flm.s(q);
        if (lace > 0 && t > 0.15f) { float r = field(q, [](V c) { return ridge(c * 1.6f, 3) - 0.3f; }) * norm; t *= max(0.f, 1 + lace * r * 2.2f); }
        o.ch[1].at(i, j, k) = t * m; o.ch[2].at(i, j, k) = f * m;
      }
    }
    return o;
  }
};

// Crop to the occupied region to save disk and render time.
static Volume cropped(const Volume &v, float tcut = 0.1f) {
  const Grid &g = v.ch[0]; int lo[3] = {g.nx, g.ny, g.nz}, hi[3] = {-1, -1, -1};
  for (int k = 0; k < g.nz; k++) for (int j = 0; j < g.ny; j++) for (int i = 0; i < g.nx; i++) {
    size_t n = g.id(i, j, k);
    if (g.d[n] > 0.004f || (v.nch > 1 && v.ch[1].d[n] > tcut)) { int p[3] = {i, j, k}; for (int a = 0; a < 3; a++) { lo[a] = min(lo[a], p[a]); hi[a] = max(hi[a], p[a]); } }
  }
  if (hi[0] < 0) { lo[0] = lo[1] = lo[2] = 0; hi[0] = hi[1] = hi[2] = 3; }
  int N[3] = {g.nx, g.ny, g.nz};
  for (int a = 0; a < 3; a++) { lo[a] = max(0, lo[a] - 2); hi[a] = min(N[a] - 1, hi[a] + 2); }
  Volume o; o.nch = v.nch; o.vox = v.vox; o.org = v.org + V(lo[0], lo[1], lo[2]) * v.vox;
  for (int c = 0; c < v.nch; c++) {
    o.ch[c] = Grid(hi[0] - lo[0] + 1, hi[1] - lo[1] + 1, hi[2] - lo[2] + 1);
    FORALL(o.ch[c]) o.ch[c].at(i, j, k) = v.ch[c].at(i + lo[0], j + lo[1], k + lo[2]);
  }
  return o;
}

struct Blob { V c; float r; V v; float w; float t0 = 0, t1 = 1e9f; };
static mt19937 R;
static float U(float a = 0, float b = 1) { return a + (b - a) * uniform_real_distribution<float>(0, 1)(R); }

static vector<Blob> cluster(int n, V C, float spread, float r0, float r1, float speed, float flat = 1, float ymin = -1) {
  vector<Blob> B; float ph = U(0, 6.28f);
  for (int i = 0; i < n; i++) {
    float y = 1 - (1 - ymin) * (i + .5f) / n, r = sqrtf(max(0.f, 1 - y * y)), a = i * 2.39996f + ph;
    V d = nrm({cosf(a) * r + U(-.3f, .3f), y * flat + U(-.2f, .2f), sinf(a) * r + U(-.3f, .3f)});
    B.push_back({C + d * (spread * U(0.5f, 1.2f)), U(r0, r1), d * (speed * U(0.6f, 1.4f)), U(0.6f, 1.2f)});
  }
  return B;
}
// Inject blobs. `vk` blends velocity toward the blob's.
static void emit(Sim &S, const vector<Blob> &B, float amt, float den, float tmp, float fuel, float nf = 0.12f, float vk = 1, float nAmt = 1.2f) {
  if (amt <= 0) return;
  FORALL(S.den) {
    V p = S.pos(i, j, k); float nz = -1;
    for (auto &b : B) {
      if (S.time < b.t0 || S.time > b.t1) continue;
      V d = p - b.c; if (fabsf(d.x) > b.r * 1.4f || fabsf(d.y) > b.r * 1.4f || fabsf(d.z) > b.r * 1.4f) continue;
      float r = len(d) / b.r; if (r > 1.4f) continue;
      if (nz < 0) nz = sat(0.75f + nAmt * fbm(p * nf + V(0, -S.time * 2, S.time), 3));
      float w = ss(1.3f, 0.5f, r) * amt, e = w * nz * b.w;
      size_t n = S.den.id(i, j, k);
      S.den.d[n] = max(S.den.d[n], den * e); S.tmp.d[n] = max(S.tmp.d[n], tmp * e); S.fuel.d[n] = max(S.fuel.d[n], fuel * e);
      if (vk > 0 && len(b.v) > 0) S.setVel(i, j, k, b.v, sat(w * vk));
    }
  }
}

int main(int argc, char **argv) {
  if (argc < 3) { fprintf(stderr, "sim kind outdir key=value ...\n"); return 1; }
  string kind = argv[1], out = argv[2]; parseArgs(argc, argv, 3);
  int G = ((int)K("res", 96)) / 8 * 8, F = K("frames", 32), seed = K("seed", 1);
  initNoise(seed * 17 + 3); R.seed(seed * 101);
  float dt = K("dt", 1 / 36.f), total = 3, pre = 0, curve = 1;
  bool fire = false;
  unique_ptr<Sim> Sp; Detail Dt;
  function<void(Sim &)> src = [](Sim &) {};
  float cutEnd = 0, gainEnd = 1;
  auto make = [&](float ay, float az, bool fl) -> Sim & { Sp.reset(new Sim(G, (int)(G * ay) / 8 * 8, (int)(G * az) / 8 * 8, fl)); return *Sp; };
  V C(50, 50, 50);

  if (kind == "puff" || kind == "wisp") {
    bool wisp = kind == "wisp"; Sim &S = make(1, 1, false);
    S.buoy = 4; S.vort = 5; S.cool = 0.4f; S.diss = wisp ? 0.12f : 0.04f; S.damp = 1.5f; S.turb = wisp ? 34 : 22; S.turbF = wisp ? 0.05f : 0.06f; S.disturb = wisp ? 0 : 15;
    auto B = cluster(wisp ? 10 : 18, C, 13, 10, 15, 0); B.push_back({C, 18, V(), 1});
    auto J = cluster(wisp ? 10 : 20, C, 11, 6, 10, K("jet", wisp ? 50 : 55));
    emit(S, B, 1, wisp ? 0.9f : 1.3f, 0.5f, 0);
    src = [=](Sim &S) { if (S.time < 0.15f) emit(S, J, 1, wisp ? 1.0f : 1.4f, 0.6f, 0); };
    Dt.warp = wisp ? 6 : 4; Dt.freq = 0.07f; Dt.erode = wisp ? 0.5f : 0.65f; Dt.crisp = wisp ? 0 : 0.4f; Dt.wisp = wisp; Dt.cut = 0.04f; Dt.period = 0;
    pre = 0.3f; total = 2.4f; cutEnd = wisp ? 0.1f : 0.16f; gainEnd = 1.5f;
  } else if (kind == "plume" || kind == "steam") {
    bool st = kind == "steam"; Sim &S = make(1.75f, 1, true);
    S.buoy = st ? 60 : 45; S.vort = 6; S.cool = st ? 0.9f : 0.35f; S.diss = st ? 0.45f : 0.08f; S.damp = 0.3f; S.turb = st ? 55 : 40; S.turbF = 0.05f; S.turbRise = 30; S.disturb = 40;
    float sp = K("jet", st ? 130 : 50), rad = K("rad", st ? 6 : 10);
    src = [=](Sim &S) {
      float pulse = 0.75f + 0.5f * noise(V(S.time * 2.2f, 3.3f, 1.1f)) * 1.5f;
      FORALL(S.den) {
        V p = S.pos(i, j, k); if (p.y > 22) continue;
        float r = len(V(p.x - 50, (p.y - 8) * 1.2f, p.z - 50)) / rad; if (r > 1.4f) continue;
        float w = ss(1.4f, 0.6f, r), n = sat(0.7f + 1.6f * fbm(p * 0.12f + V(0, -S.time * 3, 0), 3));
        size_t id = S.den.id(i, j, k);
        S.den.d[id] = max(S.den.d[id], w * n * 1.4f * pulse); S.tmp.d[id] = max(S.tmp.d[id], w * 1.2f * pulse);
        V jit(noise(V(S.time * 1.5f, 0, 0)), 0, noise(V(S.time * 1.5f, 9, 0)));
        S.setVel(i, j, k, (V(0, 1, 0) + jit * 0.5f) * (sp * pulse), w);
      }
    };
    Dt.warp = 4; Dt.freq = 0.07f; Dt.erode = st ? 0.45f : 0.6f; Dt.crisp = st ? 0 : 0.35f; Dt.wisp = st; Dt.period = 1.0f; Dt.up = 1.25f;
    pre = K("pre", 4); total = 3;
  } else if (kind == "dust" || kind == "kick") {
    bool kick = kind == "kick"; Sim &S = make(kick ? 1.25f : 0.75f, 1, true);
    S.buoy = 6; S.weight = kick ? 14 : 8; S.vort = 5; S.cool = 0.5f; S.diss = 0.12f; S.damp = kick ? 1.6f : 1.8f; S.turb = 25; S.turbF = 0.06f; S.disturb = 25;
    vector<Blob> J;
    if (kick) {
      for (int i = 0; i < 9; i++) { float a = U(0, 6.28f), s = i ? U(0.15f, 0.5f) : 0; V d = nrm({cosf(a) * s, 1, sinf(a) * s}); Blob b{V(50, 8, 50) + V(d.x, 0, d.z) * 10, U(5, 8), d * (K("jet", 260) * U(0.6f, 1.2f)), U(0.7f, 1.2f)}; b.t1 = U(0.15f, 0.3f); J.push_back(b); }
      for (auto &b : cluster(10, V(50, 6, 50), 6, 5, 8, 70, 0.2f, 0)) { b.t1 = 0.15f; J.push_back(b); }
    } else {
      for (int i = 0; i < 22; i++) { float a = i * 2.39996f; V d = nrm({cosf(a), U(0.05f, 0.6f), sinf(a)}); Blob b{V(50, 8, 50) + d * 8, U(6, 10), d * (K("jet", 120) * U(0.6f, 1.3f)), U(0.6f, 1.2f)}; b.t1 = U(0.12f, 0.3f); J.push_back(b); }
      Blob b{V(50, 10, 50), 12, V(0, 60, 0), 1}; b.t1 = 0.2f; J.push_back(b);
    }
    src = [=](Sim &S) { if (S.time < 0.35f) emit(S, J, 1, 1.5f, 0.4f, 0); };
    Dt.warp = 5; Dt.freq = 0.07f; Dt.erode = 0.55f; Dt.crisp = 0.2f; Dt.cut = 0.03f; Dt.period = 0; Dt.follow = 0.4f;
    total = 2.8f; curve = 1.5f; pre = 0.04f; cutEnd = 0.25f; gainEnd = 1.3f;
  } else if (kind == "blast" || kind == "fireball") {
    bool air = kind == "fireball"; Sim &S = make(air ? 1 : 1.25f, 1, !air); fire = true;
    V c = air ? C : V(50, 14, 50);
    S.buoy = air ? 10 : 22; S.vort = 6; S.cool = 0.55f; S.diss = 0.05f; S.damp = 2.2f; S.burn = 1.6f; S.heat = 1.8f; S.soot = 1.1f; S.expand = 0.5f;
    S.turb = 35; S.turbF = 0.07f; S.shred = 60; S.disturb = 60;
    auto J = cluster(22, c, 8, 5, 9, K("jet", 130), 1, air ? -1 : 0.05f);
    for (auto &b : J) b.t1 = U(0.08f, 0.2f);
    Blob core{c, 13, V(0, air ? 0 : 30, 0), 1.2f}; core.t1 = 0.25f; J.push_back(core);
    src = [=](Sim &S) { if (S.time < 0.3f) emit(S, J, 1, 0.25f, 1.8f, 1.3f, 0.14f); };
    Dt.warp = 4; Dt.freq = 0.08f; Dt.erode = 0.6f; Dt.crisp = 0.45f; Dt.lace = 0.6f; Dt.cut = 0.04f; Dt.period = 0; Dt.follow = 0.4f;
    total = 3.2f; curve = 1.6f; pre = 0.03f; cutEnd = 0.25f; gainEnd = 1.6f; dt = K("dt", 1 / 60.f);
  } else if (kind == "flame") {
    Sim &S = make(1.5f, 1, true); fire = true;
    S.buoy = 160; S.vort = 8; S.cool = 2.2f; S.diss = 1.5f; S.damp = 0.4f; S.burn = 5; S.heat = 2.2f; S.soot = 0.15f; S.expand = 0.2f;
    S.turb = 180; S.turbF = 0.08f; S.turbRise = 60; S.shred = 250;
    float rad = K("rad", 18);
    src = [=](Sim &S) {
      FORALL(S.den) {
        V p = S.pos(i, j, k); if (p.y > 26) continue;
        float r = len(V((p.x - 50) / rad, (p.y - 8) / 8, (p.z - 50) / rad)); if (r > 1.3f) continue;
        float n = sat(0.5f + 2.6f * fbm(p * 0.11f + V(0, -S.time * 2.5f, S.time * 0.8f), 3)), e = ss(1.25f, 0.6f, r) * n;
        size_t id = S.den.id(i, j, k); S.fuel.d[id] = max(S.fuel.d[id], e * 1.2f); S.tmp.d[id] = max(S.tmp.d[id], e * 1.3f);
      }
    };
    Dt.warp = 3; Dt.freq = 0.1f; Dt.lace = 0.7f; Dt.period = 0.5f; Dt.up = 1.25f;
    pre = 1.5f; total = 1.6f; dt = K("dt", 1 / 60.f);
  } else if (kind == "swirl") { // curling filaments for magic
    Sim &S = make(1, 1, false);
    S.buoy = 0; S.vort = 6; S.cool = 0.3f; S.diss = 0.9f; S.damp = 0.8f; S.turb = 40; S.turbF = 0.035f; S.turbRise = 8;
    vector<Blob> J = cluster(6, C, 20, 3, 4.5f, 0);
    for (auto &b : J) { V r = nrm(b.c - C); b.c.z = 50 + (b.c.z - 50) * 0.4f; b.v = nrm(cross(r, V(0, 0, 1))) * 90 + r * -20; }
    src = [=](Sim &S) {
      vector<Blob> M = J; float a = S.time * 2.5f;
      for (auto &b : M) { auto rot = [&](V p) { return V(p.x * cosf(a) - p.y * sinf(a), p.x * sinf(a) + p.y * cosf(a), p.z); }; b.c = C + rot(b.c - C); b.v = rot(b.v); }
      emit(S, M, 1, 1.5f, 0.5f, 0, 0.15f, 0.5f, 2.0f);
    };
    Dt.warp = 4; Dt.freq = 0.05f; Dt.erode = 0.3f; Dt.wisp = 1; Dt.cut = 0.05f;
    pre = 1.2f; total = 2.4f;
  } else { fprintf(stderr, "unknown kind %s\n", kind.c_str()); return 1; }

  Sim &S = *Sp; S.params(); Dt.init(S);
  total = K("time", total); pre = K("pre", pre); curve = K("curve", curve);
  auto adv = [&]() { src(S); S.step(dt); Dt.step(S, dt); };
  while (S.time < pre) adv();
  float t0 = S.time;
  for (int f = 0; f < F; f++) {
    float u = F > 1 ? (float)f / (F - 1) : 0, want = t0 + total * powf(u, curve);
    while (S.time < want - dt * 0.5f) adv();
    char fn[1024]; snprintf(fn, sizeof fn, "%s/%04d.fxv", out.c_str(), f);
    writeVol(fn, cropped(Dt.bake(S, fire, cutEnd * u * u, mixf(1, gainEnd, u))));
    fprintf(stderr, "\r%s %d/%d", kind.c_str(), f + 1, F);
  }
  fprintf(stderr, "\n");
}
