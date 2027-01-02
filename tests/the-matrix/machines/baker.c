// Ray-traced texture baker for the machine assets. Built on demand by bake.py:
//   cc -O3 -shared -fPIC -fopenmp -o baker.so baker.c -lm
// Rasterises UV triangles, projects texels of a game mesh onto the sculpt of the same part,
// and measures occlusion, cavity and convexity.
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#ifdef _OPENMP
#include <omp.h>
#endif

typedef struct { float x, y, z; } V3;
static inline V3 v3(float x, float y, float z) { V3 r = {x, y, z}; return r; }
static inline V3 ld(const float *p) { return v3(p[0], p[1], p[2]); }
static inline V3 add(V3 a, V3 b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V3 sub(V3 a, V3 b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V3 mul(V3 a, float s) { return v3(a.x * s, a.y * s, a.z * s); }
static inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V3 cross(V3 a, V3 b) { return v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline V3 nrm(V3 a) { float l = sqrtf(dot(a, a)); return l > 1e-20f ? mul(a, 1 / l) : v3(0, 1, 0); }
static inline float comp(V3 a, int i) { return i == 0 ? a.x : i == 1 ? a.y : a.z; }

// ------------------------------------------------------------------ raster
// uv in texels. Writes triangle id and barycentrics. Texels whose centre is missed but that touch
// a triangle are filled in a second, conservative pass.
void raster(int W, int H, int nt, const float *uv, int32_t *tid, float *bary) {
  for (int i = 0; i < W * H; i++) tid[i] = -1;
  for (int pass = 0; pass < 2; pass++) {
    float eps = pass ? 0.75f : 0.0f;
    for (int t = 0; t < nt; t++) {
      const float *q = uv + t * 6;
      float ax = q[0], ay = q[1], bx = q[2], by = q[3], cx = q[4], cy = q[5];
      float det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (fabsf(det) < 1e-12f) continue;
      int x0 = (int)floorf(fminf(ax, fminf(bx, cx)) - eps), x1 = (int)ceilf(fmaxf(ax, fmaxf(bx, cx)) + eps);
      int y0 = (int)floorf(fminf(ay, fminf(by, cy)) - eps), y1 = (int)ceilf(fmaxf(ay, fmaxf(by, cy)) + eps);
      if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > W) x1 = W; if (y1 > H) y1 = H;
      float id = 1 / det, ad = fabsf(det);
      float e0 = eps * hypotf(cx - bx, cy - by) / ad + 1e-5f, e1 = eps * hypotf(ax - cx, ay - cy) / ad + 1e-5f, e2 = eps * hypotf(bx - ax, by - ay) / ad + 1e-5f;
      for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) {
        int i = y * W + x;
        if (pass && tid[i] >= 0) continue;
        float px = x + 0.5f - ax, py = y + 0.5f - ay;
        float w1 = (px * (cy - ay) - (cx - ax) * py) * id, w2 = ((bx - ax) * py - px * (by - ay)) * id, w0 = 1 - w1 - w2;
        if (w0 < -e0 || w1 < -e1 || w2 < -e2) continue;
        if (pass) { w0 = fmaxf(w0, 0); w1 = fmaxf(w1, 0); w2 = fmaxf(w2, 0); float s = w0 + w1 + w2; w0 /= s; w1 /= s; w2 /= s; }
        tid[i] = t; bary[i * 3] = w0; bary[i * 3 + 1] = w1; bary[i * 3 + 2] = w2;
      }
    }
  }
}

// ------------------------------------------------------------------ BVH
typedef struct { V3 lo, hi; int a, n; } Node;  // n > 0: leaf over order[a, a+n); else children a, a+1
typedef struct { V3 p, e1, e2; int id; } Tri;
typedef struct { Node *nodes; Tri *tris; int nn, nt; const int32_t *grp; } Scene;

static V3 *g_c; static int g_ax;
static int cmpc(const void *a, const void *b) { float d = comp(g_c[*(const int *)a], g_ax) - comp(g_c[*(const int *)b], g_ax); return d < 0 ? -1 : d > 0; }

static void bounds(Scene *s, Tri *src, int *ord, int a, int n, V3 *lo, V3 *hi) {
  *lo = v3(1e30f, 1e30f, 1e30f); *hi = v3(-1e30f, -1e30f, -1e30f);
  for (int i = a; i < a + n; i++) {
    Tri *t = &src[ord[i]]; V3 P[3] = {t->p, add(t->p, t->e1), add(t->p, t->e2)};
    for (int k = 0; k < 3; k++) {
      lo->x = fminf(lo->x, P[k].x); lo->y = fminf(lo->y, P[k].y); lo->z = fminf(lo->z, P[k].z);
      hi->x = fmaxf(hi->x, P[k].x); hi->y = fmaxf(hi->y, P[k].y); hi->z = fmaxf(hi->z, P[k].z);
    }
  }
}

static void build(Scene *s, Tri *src, int *ord, int ni, int a, int n) {
  Node *N = &s->nodes[ni]; bounds(s, src, ord, a, n, &N->lo, &N->hi);
  if (n <= 4) { N->a = a; N->n = n; return; }
  V3 clo = v3(1e30f, 1e30f, 1e30f), chi = v3(-1e30f, -1e30f, -1e30f);
  for (int i = a; i < a + n; i++) { V3 c = g_c[ord[i]]; clo = v3(fminf(clo.x, c.x), fminf(clo.y, c.y), fminf(clo.z, c.z)); chi = v3(fmaxf(chi.x, c.x), fmaxf(chi.y, c.y), fmaxf(chi.z, c.z)); }
  V3 ext = sub(chi, clo); int ax = ext.x > ext.y ? (ext.x > ext.z ? 0 : 2) : (ext.y > ext.z ? 1 : 2);
  float c0 = comp(clo, ax), ce = comp(ext, ax);
  int mid = a + n / 2;
  if (ce > 1e-9f) {
    enum { B = 12 };
    V3 blo[B], bhi[B]; int cnt[B] = {0};
    for (int b = 0; b < B; b++) { blo[b] = v3(1e30f, 1e30f, 1e30f); bhi[b] = v3(-1e30f, -1e30f, -1e30f); }
    float k = B / ce * 0.99999f;
    for (int i = a; i < a + n; i++) {
      int b = (int)((comp(g_c[ord[i]], ax) - c0) * k); cnt[b]++;
      Tri *t = &src[ord[i]]; V3 P[3] = {t->p, add(t->p, t->e1), add(t->p, t->e2)};
      for (int j = 0; j < 3; j++) { blo[b] = v3(fminf(blo[b].x, P[j].x), fminf(blo[b].y, P[j].y), fminf(blo[b].z, P[j].z)); bhi[b] = v3(fmaxf(bhi[b].x, P[j].x), fmaxf(bhi[b].y, P[j].y), fmaxf(bhi[b].z, P[j].z)); }
    }
    float ra[B]; int rc[B]; V3 l = v3(1e30f, 1e30f, 1e30f), h = v3(-1e30f, -1e30f, -1e30f); int c = 0;
    for (int b = B - 1; b > 0; b--) { c += cnt[b]; l = v3(fminf(l.x, blo[b].x), fminf(l.y, blo[b].y), fminf(l.z, blo[b].z)); h = v3(fmaxf(h.x, bhi[b].x), fmaxf(h.y, bhi[b].y), fmaxf(h.z, bhi[b].z)); V3 e = sub(h, l); ra[b] = c ? e.x * e.y + e.y * e.z + e.z * e.x : 0; rc[b] = c; }
    l = v3(1e30f, 1e30f, 1e30f); h = v3(-1e30f, -1e30f, -1e30f); c = 0; float best = 1e38f; int sb = -1;
    for (int b = 0; b < B - 1; b++) { c += cnt[b]; l = v3(fminf(l.x, blo[b].x), fminf(l.y, blo[b].y), fminf(l.z, blo[b].z)); h = v3(fmaxf(h.x, bhi[b].x), fmaxf(h.y, bhi[b].y), fmaxf(h.z, bhi[b].z)); if (!c || !rc[b + 1]) continue; V3 e = sub(h, l); float cost = c * (e.x * e.y + e.y * e.z + e.z * e.x) + rc[b + 1] * ra[b + 1]; if (cost < best) { best = cost; sb = b; } }
    if (sb >= 0) {
      int i = a, j = a + n - 1;
      while (i <= j) { int b = (int)((comp(g_c[ord[i]], ax) - c0) * k); if (b <= sb) i++; else { int tmp = ord[i]; ord[i] = ord[j]; ord[j] = tmp; j--; } }
      mid = i;
    }
  }
  if (mid == a || mid == a + n) { g_ax = ax; qsort(ord + a, n, sizeof(int), cmpc); mid = a + n / 2; }
  int ch = s->nn; s->nn += 2; N->a = ch; N->n = 0;
  build(s, src, ord, ch, a, mid - a); build(s, src, ord, ch + 1, mid, a + n - mid);
}

Scene *scene_new(int nv, const float *pos, int nt, const int32_t *idx, const int32_t *grp) {
  Scene *s = calloc(1, sizeof(Scene)); s->nt = nt; s->grp = grp;
  Tri *src = malloc(sizeof(Tri) * (nt + 1)); int *ord = malloc(sizeof(int) * (nt + 1)); g_c = malloc(sizeof(V3) * (nt + 1));
  for (int i = 0; i < nt; i++) {
    V3 a = ld(pos + idx[i * 3] * 3), b = ld(pos + idx[i * 3 + 1] * 3), c = ld(pos + idx[i * 3 + 2] * 3);
    src[i].p = a; src[i].e1 = sub(b, a); src[i].e2 = sub(c, a); src[i].id = i; ord[i] = i;
    g_c[i] = add(a, mul(add(src[i].e1, src[i].e2), 1 / 3.f));
  }
  s->nodes = malloc(sizeof(Node) * (2 * nt + 2)); s->nn = 1;
  build(s, src, ord, 0, 0, nt);
  s->tris = malloc(sizeof(Tri) * (nt + 1)); for (int i = 0; i < nt; i++) s->tris[i] = src[ord[i]];
  free(src); free(ord); free(g_c); return s;
}
void scene_free(Scene *s) { free(s->nodes); free(s->tris); free(s); }

typedef struct { float t, u, v; int id; } Hit;

static inline float slab(const Node *n, V3 o, V3 inv, float tmax) {
  float t1 = (n->lo.x - o.x) * inv.x, t2 = (n->hi.x - o.x) * inv.x, tmin = fminf(t1, t2), tm = fmaxf(t1, t2);
  t1 = (n->lo.y - o.y) * inv.y; t2 = (n->hi.y - o.y) * inv.y; tmin = fmaxf(tmin, fminf(t1, t2)); tm = fminf(tm, fmaxf(t1, t2));
  t1 = (n->lo.z - o.z) * inv.z; t2 = (n->hi.z - o.z) * inv.z; tmin = fmaxf(tmin, fminf(t1, t2)); tm = fminf(tm, fmaxf(t1, t2));
  return (tm >= fmaxf(tmin, 0) && tmin <= tmax) ? fmaxf(tmin, 0) : 1e30f;
}
static inline int hit_tri(const Tri *t, V3 o, V3 d, float tmax, float *tt, float *u, float *v, float *det) {
  V3 p = cross(d, t->e2); float dt = dot(t->e1, p);
  if (fabsf(dt) < 1e-20f) return 0;
  float id = 1 / dt; V3 s = sub(o, t->p); float uu = dot(s, p) * id; if (uu < -1e-5f || uu > 1.00001f) return 0;
  V3 q = cross(s, t->e1); float vv = dot(d, q) * id; if (vv < -1e-5f || uu + vv > 1.00001f) return 0;
  float x = dot(t->e2, q) * id; if (x < 0 || x > tmax) return 0;
  *tt = x; *u = uu; *v = vv; *det = dt; return 1;
}
static inline V3 invd(V3 d) { return v3(1 / (fabsf(d.x) < 1e-12f ? 1e-12f : d.x), 1 / (fabsf(d.y) < 1e-12f ? 1e-12f : d.y), 1 / (fabsf(d.z) < 1e-12f ? 1e-12f : d.z)); }

// Nearest hit, or any hit when `any`.
static Hit trace(const Scene *s, V3 o, V3 d, float tmax, int any) {
  Hit h = {tmax, 0, 0, -1}; if (!s->nt) return h;
  V3 inv = invd(d); int st[96], sp = 0; st[sp++] = 0;
  while (sp) {
    const Node *n = &s->nodes[st[--sp]];
    if (n->n) {
      for (int i = n->a; i < n->a + n->n; i++) { float t, u, v, dt; if (hit_tri(&s->tris[i], o, d, h.t, &t, &u, &v, &dt)) { h.t = t; h.u = u; h.v = v; h.id = s->tris[i].id; if (any) return h; } }
    } else {
      float a = slab(&s->nodes[n->a], o, inv, h.t), b = slab(&s->nodes[n->a + 1], o, inv, h.t);
      if (a > b) { if (a < 1e30f) st[sp++] = n->a; if (b < 1e30f) st[sp++] = n->a + 1; }
      else { if (b < 1e30f) st[sp++] = n->a + 1; if (a < 1e30f) st[sp++] = n->a; }
      if (sp > 92) break;
    }
  }
  return h;
}

// Projection hit: only triangles of `grp` (or any when grp < 0) facing the ray. The outermost
// front face wins, as in a cage projection.
static Hit project1(const Scene *s, V3 o, V3 d, float tmax, int grp) {
  Hit h = {tmax, 0, 0, -1}; if (!s->nt) return h;
  V3 inv = invd(d); int st[96], sp = 0; st[sp++] = 0;
  while (sp) {
    const Node *n = &s->nodes[st[--sp]];
    if (n->n) {
      for (int i = n->a; i < n->a + n->n; i++) {
        const Tri *t = &s->tris[i]; if (grp >= 0 && s->grp[t->id] != grp) continue;
        float tt, u, v, dt; if (hit_tri(t, o, d, h.t, &tt, &u, &v, &dt) && dt > 0) { h.t = tt; h.u = u; h.v = v; h.id = t->id; }
      }
    } else {
      if (slab(&s->nodes[n->a], o, inv, h.t) < 1e30f) st[sp++] = n->a;
      if (slab(&s->nodes[n->a + 1], o, inv, h.t) < 1e30f) st[sp++] = n->a + 1;
      if (sp > 92) break;
    }
  }
  return h;
}

// reach: per texel (outside, inside). out: tri id, bary (3), signed height.
void project(Scene *s, int n, const float *P, const float *N, const int32_t *grp, const float *reach, int32_t *tid, float *bary, float *hgt) {
#pragma omp parallel for schedule(dynamic, 1024)
  for (int i = 0; i < n; i++) {
    V3 p = ld(P + i * 3), d = ld(N + i * 3); float ro = reach[i * 2], ri = reach[i * 2 + 1];
    Hit h = project1(s, add(p, mul(d, ro)), mul(d, -1), ro + ri, grp ? grp[i] : -1);
    tid[i] = h.id; bary[i * 3] = 1 - h.u - h.v; bary[i * 3 + 1] = h.u; bary[i * 3 + 2] = h.v; hgt[i] = h.id >= 0 ? ro - h.t : 0;
  }
}

// Plain rays.
void cast(Scene *s, int n, const float *O, const float *D, float tmax, int32_t *tid, float *bary, float *dist) {
#pragma omp parallel for schedule(dynamic, 1024)
  for (int i = 0; i < n; i++) {
    Hit h = trace(s, ld(O + i * 3), ld(D + i * 3), tmax, 0);
    tid[i] = h.id; bary[i * 3] = 1 - h.u - h.v; bary[i * 3 + 1] = h.u; bary[i * 3 + 2] = h.v; dist[i] = h.id >= 0 ? h.t : -1;
  }
}

static inline uint32_t hash(uint32_t x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
static inline void frame(V3 n, V3 *t, V3 *b) {
  float sg = n.z >= 0 ? 1.f : -1.f, a = -1 / (sg + n.z), c = n.x * n.y * a;
  *t = v3(1 + sg * n.x * n.x * a, sg * c, -sg * n.x); *b = v3(c, sg + n.y * n.y * a, -n.y);
}

// Occlusion over a cosine-weighted hemisphere. For each of `nr` radii writes the open share.
// With `falloff` near hits count more. `bias` lifts the origin along the normal.
void occlude(Scene *s, int n, const float *P, const float *N, int rays, int nr, const float *radii, float bias, int falloff, uint32_t seed, float *out) {
  float rmax = 0; for (int k = 0; k < nr; k++) rmax = fmaxf(rmax, radii[k]);
#pragma omp parallel for schedule(dynamic, 512)
  for (int i = 0; i < n; i++) {
    V3 d = ld(N + i * 3), o = add(ld(P + i * 3), mul(d, bias)), t, b; frame(d, &t, &b);
    uint32_t h = hash(i * 9781u + seed); float j1 = (h & 0xffff) / 65536.f, j2 = (h >> 16) / 65536.f;
    float acc[8] = {0};
    for (int r = 0; r < rays; r++) {
      float u1 = (r + j1) / rays, u2 = fmodf(r * 0.6180339887f + j2, 1.f);
      float rr = sqrtf(u1), ph = 6.2831853f * u2;
      V3 dir = add(add(mul(t, rr * cosf(ph)), mul(b, rr * sinf(ph))), mul(d, sqrtf(1 - u1)));
      Hit hh = trace(s, o, dir, rmax, 0);
      for (int k = 0; k < nr; k++) {
        if (hh.id < 0 || hh.t >= radii[k]) acc[k] += 1;
        else if (falloff) { float f = hh.t / radii[k]; acc[k] += f * f; }
      }
    }
    for (int k = 0; k < nr; k++) out[i * nr + k] = acc[k] / rays;
  }
}

// Curvature from the surroundings of a point: probes a ring of points around it and compares
// heights. Positive on convex edges, negative in creases, roughly -1..1.
void curvature(Scene *s, int n, const float *P, const float *N, const int32_t *grp, int rays, float radius, uint32_t seed, float *out) {
#pragma omp parallel for schedule(dynamic, 512)
  for (int i = 0; i < n; i++) {
    V3 d = ld(N + i * 3), p = ld(P + i * 3), t, b; frame(d, &t, &b);
    float j = (hash(i * 7919u + seed) & 0xffff) / 65536.f, acc = 0;
    for (int r = 0; r < rays; r++) {
      float ph = 6.2831853f * (r + j) / rays, rad = radius * (0.35f + 0.65f * ((r * 5) % rays + 0.5f) / rays);
      V3 side = add(mul(t, cosf(ph)), mul(b, sinf(ph)));
      // look down onto the neighbouring surface from above the tangent plane
      V3 o = add(add(p, mul(side, rad)), mul(d, radius));
      Hit h = project1(s, o, mul(d, -1), radius * 2, grp ? grp[i] : -1);
      float dh = h.id < 0 ? -radius : radius - h.t;
      float c = -dh / rad; acc += fmaxf(-1.5f, fminf(1.5f, c));
    }
    out[i] = acc / rays;
  }
}

// Share of directions over the sphere from which a point can be seen.
void visible(Scene *s, int n, const float *P, const float *N, int rays, float dist, float bias, float *out) {
#pragma omp parallel for schedule(dynamic, 256)
  for (int i = 0; i < n; i++) {
    V3 d = ld(N + i * 3), o = add(ld(P + i * 3), mul(d, bias)), t, b; frame(d, &t, &b); int open = 0;
    for (int r = 0; r < rays; r++) {
      float z = 0.05f + 0.95f * (r + 0.5f) / rays, rr = sqrtf(1 - z * z), ph = r * 2.39996f;
      V3 dir = add(add(mul(t, rr * cosf(ph)), mul(b, rr * sinf(ph))), mul(d, z));
      if (trace(s, o, dir, dist, 1).id < 0) open++;
    }
    out[i] = (float)open / rays;
  }
}

// Bleed filled texels outward.
void dilate(int W, int H, int C, float *img, uint8_t *mask, int iters) {
  uint8_t *m2 = malloc(W * H); float *i2 = malloc(sizeof(float) * W * H * C);
  for (int it = 0; it < iters; it++) {
    memcpy(m2, mask, W * H);
#pragma omp parallel for schedule(static)
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      int i = y * W + x; if (mask[i]) { memcpy(i2 + i * C, img + i * C, sizeof(float) * C); continue; }
      float acc[16] = {0}; int c = 0;
      for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
        int xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; int j = yy * W + xx;
        if (mask[j]) { c++; for (int k = 0; k < C; k++) acc[k] += img[j * C + k]; }
      }
      if (c) { m2[i] = 1; for (int k = 0; k < C; k++) i2[i * C + k] = acc[k] / c; } else memcpy(i2 + i * C, img + i * C, sizeof(float) * C);
    }
    memcpy(mask, m2, W * H); memcpy(img, i2, sizeof(float) * W * H * C);
  }
  free(m2); free(i2);
}

// Edge-aware blur of a per-texel channel set, guided by position and normal.
void denoise(int W, int H, int C, const float *img, const float *P, const float *N, const uint8_t *mask, int R, float tol, float *out) {
#pragma omp parallel for schedule(dynamic, 8)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    int i = y * W + x; if (!mask[i]) { memcpy(out + i * C, img + i * C, sizeof(float) * C); continue; }
    V3 p = ld(P + i * 3), n = ld(N + i * 3); float acc[16] = {0}, ws = 0;
    for (int dy = -R; dy <= R; dy++) for (int dx = -R; dx <= R; dx++) {
      int xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; int j = yy * W + xx; if (!mask[j]) continue;
      V3 d = sub(ld(P + j * 3), p); float dd = dot(d, d); if (dd > tol * tol) continue;
      float nd = dot(n, ld(N + j * 3)); if (nd < 0.7f) continue;
      float w = expf(-(dx * dx + dy * dy) / (float)(R * R + 1)) * nd * nd;
      ws += w; for (int k = 0; k < C; k++) acc[k] += img[j * C + k] * w;
    }
    for (int k = 0; k < C; k++) out[i * C + k] = acc[k] / ws;
  }
}

// Fast 3D gradient-free value noise fbm for per-texel shading.
static inline float lat(int x, int y, int z, uint32_t s) { return (hash((uint32_t)x * 73856093u ^ (uint32_t)y * 19349663u ^ (uint32_t)z * 83492791u ^ s * 2654435761u) & 0xffffff) / 16777216.f; }
static float vnoise(float x, float y, float z, uint32_t s) {
  float fx = floorf(x), fy = floorf(y), fz = floorf(z); int ix = (int)fx, iy = (int)fy, iz = (int)fz;
  float u = x - fx, v = y - fy, w = z - fz; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  float a = lat(ix, iy, iz, s), b = lat(ix + 1, iy, iz, s), c = lat(ix, iy + 1, iz, s), d = lat(ix + 1, iy + 1, iz, s);
  float e = lat(ix, iy, iz + 1, s), f = lat(ix + 1, iy, iz + 1, s), g = lat(ix, iy + 1, iz + 1, s), h = lat(ix + 1, iy + 1, iz + 1, s);
  a += (b - a) * u; c += (d - c) * u; e += (f - e) * u; g += (h - g) * u; a += (c - a) * v; e += (g - e) * v; return a + (e - a) * w;
}
// Gradient noise, smoother and less blocky than value noise. Roughly 0..1.
static inline float grad(int x, int y, int z, float u, float v, float w, uint32_t s) {
  uint32_t h = hash((uint32_t)x * 73856093u ^ (uint32_t)y * 19349663u ^ (uint32_t)z * 83492791u ^ s * 2654435761u) & 15;
  float a = h < 8 ? u : v, b = h < 4 ? v : (h == 12 || h == 14 ? u : w);
  return ((h & 1) ? -a : a) + ((h & 2) ? -b : b);
}
static float gnoise(float x, float y, float z, uint32_t s) {
  float fx = floorf(x), fy = floorf(y), fz = floorf(z); int ix = (int)fx, iy = (int)fy, iz = (int)fz;
  float u = x - fx, v = y - fy, w = z - fz;
  float a = u * u * u * (u * (u * 6 - 15) + 10), b = v * v * v * (v * (v * 6 - 15) + 10), c = w * w * w * (w * (w * 6 - 15) + 10);
#define G(i, j, k) grad(ix + i, iy + j, iz + k, u - i, v - j, w - k, s)
#define L(p, q, t) ((p) + ((q) - (p)) * (t))
  float r = L(L(L(G(0, 0, 0), G(1, 0, 0), a), L(G(0, 1, 0), G(1, 1, 0), a), b), L(L(G(0, 0, 1), G(1, 0, 1), a), L(G(0, 1, 1), G(1, 1, 1), a), b), c);
  return 0.5f + 0.75f * r;
}
// mode 0 fbm, 1 ridged, 2 value
void fbm(int n, const float *P, float sx, float sy, float sz, int oct, float gain, uint32_t seed, int mode, float *out) {
#pragma omp parallel for schedule(static)
  for (int i = 0; i < n; i++) {
    float x = P[i * 3] / sx + 31.7f, y = P[i * 3 + 1] / sy + 17.3f, z = P[i * 3 + 2] / sz + 5.1f, s = 0, w = 1, tot = 0;
    for (int o = 0; o < oct; o++) {
      float v = mode == 2 ? vnoise(x, y, z, seed + o) : gnoise(x, y, z, seed + o);
      if (mode == 1) v = 1 - fabsf(v * 2 - 1);
      s += v * w; tot += w; w *= gain;
      float nx = (0.8f * x - 0.6f * y) * 2.03f + 11.1f, ny = (0.6f * x + 0.8f * y) * 2.03f + 3.3f; z = z * 2.03f + 7.7f; x = nx; y = ny;
    }
    out[i] = s / tot;
  }
}
// Cellular noise: distance to nearest feature (F1) and a per-cell random.
void cells(int n, const float *P, float size, uint32_t seed, float *f1, float *f2, float *id) {
#pragma omp parallel for schedule(static)
  for (int i = 0; i < n; i++) {
    float x = P[i * 3] / size, y = P[i * 3 + 1] / size, z = P[i * 3 + 2] / size; int ix = (int)floorf(x), iy = (int)floorf(y), iz = (int)floorf(z);
    float a = 9, b = 9, c = 0;
    for (int dz = -1; dz <= 1; dz++) for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
      int cx = ix + dx, cy = iy + dy, cz = iz + dz;
      float px = cx + lat(cx, cy, cz, seed) - x, py = cy + lat(cx, cy, cz, seed + 1) - y, pz = cz + lat(cx, cy, cz, seed + 2) - z, d = sqrtf(px * px + py * py + pz * pz);
      if (d < a) { b = a; a = d; c = lat(cx, cy, cz, seed + 3); } else if (d < b) b = d;
    }
    f1[i] = a; f2[i] = b; id[i] = c;
  }
}
