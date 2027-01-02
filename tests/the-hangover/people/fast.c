// Rasterising, ray casting and occlusion for the cast build. Compiled on first use by lib.py.
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <float.h>

// Rasterise triangles given in pixel coordinates. Writes triangle id and barycentrics.
// With depth (z per vertex) the nearest (smallest z) wins; otherwise the last.
void raster(int W, int H, int nt, const float *xy, const float *z, const int *tri, int *id, float *bary, float *zb, float tol) {
  for (int i = 0; i < W * H; i++) { id[i] = -1; zb[i] = FLT_MAX; }
  for (int t = 0; t < nt; t++) {
    int a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
    float ax = xy[a * 2], ay = xy[a * 2 + 1], bx = xy[b * 2], by = xy[b * 2 + 1], cx = xy[c * 2], cy = xy[c * 2 + 1];
    float den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (fabsf(den) < 1e-12f) continue;
    int x0 = (int)floorf(fminf(ax, fminf(bx, cx))) - 1, x1 = (int)ceilf(fmaxf(ax, fmaxf(bx, cx))) + 1;
    int y0 = (int)floorf(fminf(ay, fminf(by, cy))) - 1, y1 = (int)ceilf(fmaxf(ay, fmaxf(by, cy))) + 1;
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 >= W) x1 = W - 1; if (y1 >= H) y1 = H - 1;
    // tolerance in pixels, converted per edge
    float la = hypotf(bx - cx, by - cy), lb = hypotf(cx - ax, cy - ay), lc = hypotf(ax - bx, ay - by), ad = fabsf(den);
    float ta = -tol * la / ad, tb = -tol * lb / ad, tc = -tol * lc / ad;
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      float px = x + .5f, py = y + .5f;
      float w0 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den;
      float w1 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den;
      float w2 = 1 - w0 - w1;
      if (w0 < ta || w1 < tb || w2 < tc) continue;
      int inside = w0 >= 0 && w1 >= 0 && w2 >= 0, k = y * W + x;
      float d;
      if (z) d = w0 * z[a] + w1 * z[b] + w2 * z[c] + (inside ? 0 : 1e3f);
      else d = inside ? 0 : -fminf(w0 / la, fminf(w1 / lb, w2 / lc));
      if (d >= zb[k]) continue;
      zb[k] = d; id[k] = t;
      if (!inside) { w0 = fmaxf(w0, 0); w1 = fmaxf(w1, 0); w2 = fmaxf(w2, 0); float s = w0 + w1 + w2 + 1e-12f; w0 /= s; w1 /= s; w2 /= s; }
      bary[k * 3] = w0; bary[k * 3 + 1] = w1; bary[k * 3 + 2] = w2;
    }
  }
}

// ---- bounding volume hierarchy
typedef struct { float lo[3], hi[3]; int l, r, s, n; } Node;
typedef struct { Node *nodes; int nn; float *T; int *idx; float *cen; } BVH;

static void bounds(BVH *b, Node *n) {
  for (int k = 0; k < 3; k++) { n->lo[k] = FLT_MAX; n->hi[k] = -FLT_MAX; }
  for (int i = n->s; i < n->s + n->n; i++) for (int v = 0; v < 3; v++) for (int k = 0; k < 3; k++) {
    float x = b->T[b->idx[i] * 9 + v * 3 + k]; if (x < n->lo[k]) n->lo[k] = x; if (x > n->hi[k]) n->hi[k] = x;
  }
}
static void split(BVH *b, int ni) {
  Node *n = &b->nodes[ni]; bounds(b, n); n->l = n->r = -1;
  if (n->n <= 4) return;
  float lo[3] = {FLT_MAX, FLT_MAX, FLT_MAX}, hi[3] = {-FLT_MAX, -FLT_MAX, -FLT_MAX};
  for (int i = n->s; i < n->s + n->n; i++) for (int k = 0; k < 3; k++) { float x = b->cen[b->idx[i] * 3 + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
  int ax = 0; for (int k = 1; k < 3; k++) if (hi[k] - lo[k] > hi[ax] - lo[ax]) ax = k;
  if (hi[ax] - lo[ax] < 1e-9f) return;
  float mid = (lo[ax] + hi[ax]) / 2; int i = n->s, j = n->s + n->n - 1;
  while (i <= j) { if (b->cen[b->idx[i] * 3 + ax] < mid) i++; else { int t = b->idx[i]; b->idx[i] = b->idx[j]; b->idx[j] = t; j--; } }
  if (i == n->s || i == n->s + n->n) i = n->s + n->n / 2;
  int l = b->nn++, r = b->nn++;
  b->nodes[l].s = n->s; b->nodes[l].n = i - n->s; b->nodes[r].s = i; b->nodes[r].n = n->s + n->n - i;
  n->l = l; n->r = r; split(b, l); split(b, r);
}
void *bvh_new(int nt, const float *T) {
  BVH *b = calloc(1, sizeof(BVH));
  b->T = malloc(sizeof(float) * 9 * (nt + 1)); memcpy(b->T, T, sizeof(float) * 9 * nt);
  b->idx = malloc(sizeof(int) * (nt + 1)); b->cen = malloc(sizeof(float) * 3 * (nt + 1)); b->nodes = malloc(sizeof(Node) * (2 * nt + 2));
  for (int i = 0; i < nt; i++) { b->idx[i] = i; for (int k = 0; k < 3; k++) b->cen[i * 3 + k] = (T[i * 9 + k] + T[i * 9 + 3 + k] + T[i * 9 + 6 + k]) / 3; }
  b->nn = 1; b->nodes[0].s = 0; b->nodes[0].n = nt; split(b, 0); return b;
}
void bvh_free(void *p) { BVH *b = p; free(b->T); free(b->idx); free(b->cen); free(b->nodes); free(b); }

static int boxhit(Node *n, const float *o, const float *inv, float tmax) {
  float t0 = 0, t1 = tmax;
  for (int k = 0; k < 3; k++) {
    float a = (n->lo[k] - o[k]) * inv[k], c = (n->hi[k] - o[k]) * inv[k];
    if (a > c) { float t = a; a = c; c = t; }
    if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return 0;
  }
  return 1;
}
static float trace(BVH *b, const float *o, const float *d, float tmax, int any, int *hit, float *uv) {
  float inv[3]; for (int k = 0; k < 3; k++) inv[k] = 1.f / (fabsf(d[k]) < 1e-12f ? 1e-12f : d[k]);
  int st[128], sp = 0; st[sp++] = 0; *hit = -1;
  while (sp) {
    Node *n = &b->nodes[st[--sp]];
    if (!boxhit(n, o, inv, tmax)) continue;
    if (n->l >= 0) { if (sp < 126) { st[sp++] = n->l; st[sp++] = n->r; } continue; }
    for (int i = n->s; i < n->s + n->n; i++) {
      const float *A = b->T + b->idx[i] * 9;
      float e1[3] = {A[3] - A[0], A[4] - A[1], A[5] - A[2]}, e2[3] = {A[6] - A[0], A[7] - A[1], A[8] - A[2]};
      float p[3] = {d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]};
      float det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
      if (fabsf(det) < 1e-14f) continue;
      float f = 1 / det, s[3] = {o[0] - A[0], o[1] - A[1], o[2] - A[2]};
      float u = f * (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]); if (u < 0 || u > 1) continue;
      float q[3] = {s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]};
      float v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]); if (v < 0 || u + v > 1) continue;
      float t = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
      if (t > 0 && t < tmax) { tmax = t; *hit = b->idx[i]; uv[0] = u; uv[1] = v; if (any) return t; }
    }
  }
  return tmax;
}
void cast(void *p, int n, const float *o, const float *d, float tmax, float *t, int *hit, float *uv) {
  #pragma omp parallel for schedule(dynamic, 256)
  for (int i = 0; i < n; i++) t[i] = trace(p, o + i * 3, d + i * 3, tmax, 0, hit + i, uv + i * 2);
}
void occlude(void *p, int n, const float *P, const float *N, int rays, float dist, float bias, float *out) {
  #pragma omp parallel for schedule(dynamic, 128)
  for (int i = 0; i < n; i++) {
    const float *nn = N + i * 3; float o[3] = {P[i * 3] + nn[0] * bias, P[i * 3 + 1] + nn[1] * bias, P[i * 3 + 2] + nn[2] * bias};
    float up[3] = {0, 1, 0}; if (fabsf(nn[1]) > .9f) { up[0] = 1; up[1] = 0; }
    float T[3] = {up[1] * nn[2] - up[2] * nn[1], up[2] * nn[0] - up[0] * nn[2], up[0] * nn[1] - up[1] * nn[0]};
    float l = sqrtf(T[0] * T[0] + T[1] * T[1] + T[2] * T[2]) + 1e-12f; for (int k = 0; k < 3; k++) T[k] /= l;
    float B[3] = {nn[1] * T[2] - nn[2] * T[1], nn[2] * T[0] - nn[0] * T[2], nn[0] * T[1] - nn[1] * T[0]};
    float rot = (float)((i * 2654435761u) & 1023) / 1023.f * 6.2832f, occ = 0, uv[2]; int h;
    for (int r = 0; r < rays; r++) {
      float u = (r + .5f) / rays, rr = sqrtf(u), a = r * 2.39996f + rot, x = rr * cosf(a), y = rr * sinf(a), z = sqrtf(1 - u);
      float d[3]; for (int k = 0; k < 3; k++) d[k] = T[k] * x + B[k] * y + nn[k] * z;
      float t = trace(p, o, d, dist, 0, &h, uv);
      if (h >= 0) { float f = t / dist; occ += 1 - f * f; }
    }
    out[i] = 1 - occ / rays;
  }
}

// Draws antialiased strands over an image, back to front. Each strand has n points of (x, y, radius, value, alpha).
// col and a hold premultiplied coverage. wrapx repeats across the image.
void strands(int W, int H, int ns, int n, const float *P, float *col, float *a, int wrapx, int wrapy) {
  float *cov = calloc(W * H, sizeof(float)), *val = calloc(W * H, sizeof(float));
  int *touched = malloc(sizeof(int) * W * H);
  for (int s = 0; s < ns; s++) {
    const float *S = P + (size_t)s * n * 5; int nt = 0;
    for (int i = 0; i + 1 < n; i++) {
      const float *p = S + i * 5, *q = p + 5; float r = fmaxf(p[2], q[2]) + 1;
      int x0 = (int)floorf(fminf(p[0], q[0]) - r), x1 = (int)ceilf(fmaxf(p[0], q[0]) + r), y0 = (int)floorf(fminf(p[1], q[1]) - r), y1 = (int)ceilf(fmaxf(p[1], q[1]) + r);
      float dx = q[0] - p[0], dy = q[1] - p[1], l2 = dx * dx + dy * dy + 1e-9f;
      for (int y = y0; y <= y1; y++) {
        int yy = y; if (wrapy) yy = ((y % H) + H) % H; else if (y < 0 || y >= H) continue;
        for (int x = x0; x <= x1; x++) {
          int xx = x; if (wrapx) xx = ((x % W) + W) % W; else if (x < 0 || x >= W) continue;
          float px = x + .5f - p[0], py = y + .5f - p[1], t = fminf(1, fmaxf(0, (px * dx + py * dy) / l2));
          float d = hypotf(px - dx * t, py - dy * t), rad = p[2] + (q[2] - p[2]) * t;
          float c = rad < .5f ? fmaxf(0, 1 - d) * rad * 2 : fminf(1, fmaxf(0, rad + .5f - d));
          c *= p[4] + (q[4] - p[4]) * t;
          if (c <= 0) continue;
          int k = yy * W + xx;
          if (cov[k] == 0) touched[nt++] = k;
          if (c > cov[k]) { cov[k] = c; val[k] = p[3] + (q[3] - p[3]) * t; }
        }
      }
    }
    for (int i = 0; i < nt; i++) { int k = touched[i]; float c = cov[k]; col[k] = col[k] * (1 - c) + val[k] * c; a[k] = a[k] * (1 - c) + c; cov[k] = 0; }
  }
  free(cov); free(val); free(touched);
}
