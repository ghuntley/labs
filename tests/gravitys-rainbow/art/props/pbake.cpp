// Ray-traced masks for prop textures: occlusion, cavity, convexity, thickness, sky, rounded normals
// and transfer from a high-detail sculpt. Built on demand by bake.py against the Embree in $GR_HOME.
#include <embree4/rtcore.h>
#include <cmath>
#include <vector>
#include <cstdint>
#include <algorithm>
extern "C" {
struct V { float x, y, z; };
static inline V v3(float x, float y, float z) { return {x, y, z}; }
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline V norm(V a) { float l = sqrtf(dot(a, a)); return l > 1e-20f ? a * (1 / l) : v3(0, 1, 0); }
static inline V ld(const float* p) { return {p[0], p[1], p[2]}; }
static inline void st(float* p, V v) { p[0] = v.x; p[1] = v.y; p[2] = v.z; }
struct Rng { uint32_t s; Rng(uint32_t i) { s = i * 747796405u + 2891336453u; f(); } float f() { s = s * 747796405u + 2891336453u; uint32_t w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return ((w >> 22u) ^ w) * (1.0f / 4294967296.0f); } };
struct Frame { V t, b, n; Frame(V N) : n(N) { float s = N.z >= 0 ? 1.f : -1.f, a = -1 / (s + N.z), c = N.x * N.y * a; t = {1 + s * N.x * N.x * a, s * c, -s * N.x}; b = {c, s + N.y * N.y * a, -N.y}; }
  V w(V d) const { return t * d.x + b * d.y + n * d.z; }
  V cosd(float u, float v) const { float r = sqrtf(u), p = 6.2831853f * v; return w({r * cosf(p), r * sinf(p), sqrtf(std::max(0.f, 1 - u))}); } };

struct Scene { RTCDevice dev; RTCScene sc; std::vector<float> P, N; std::vector<int> I, G; };
struct Hit { float t, u, v; int tri; V ng; };
static inline bool trace(Scene* S, V o, V d, float tf, Hit& h) {
  RTCRayHit r; r.ray.org_x = o.x; r.ray.org_y = o.y; r.ray.org_z = o.z; r.ray.tnear = 0; r.ray.dir_x = d.x; r.ray.dir_y = d.y; r.ray.dir_z = d.z; r.ray.time = 0; r.ray.tfar = tf; r.ray.mask = -1; r.ray.id = 0; r.ray.flags = 0;
  r.hit.geomID = RTC_INVALID_GEOMETRY_ID; r.hit.instID[0] = RTC_INVALID_GEOMETRY_ID;
  rtcIntersect1(S->sc, &r);
  if (r.hit.geomID == RTC_INVALID_GEOMETRY_ID) return false;
  h.t = r.ray.tfar; h.u = r.hit.u; h.v = r.hit.v; h.tri = r.hit.primID; h.ng = norm({r.hit.Ng_x, r.hit.Ng_y, r.hit.Ng_z}); return true;
}
static inline V snorm(Scene* S, const Hit& h) { const int* i = &S->I[h.tri * 3]; return norm(ld(&S->N[i[0] * 3]) * (1 - h.u - h.v) + ld(&S->N[i[1] * 3]) * h.u + ld(&S->N[i[2] * 3]) * h.v); }

void* pb_new(int nv, const float* P, const float* N, int nt, const int* I, const int* G) {
  Scene* S = new Scene; S->dev = rtcNewDevice(nullptr); S->sc = rtcNewScene(S->dev);
  S->P.assign(P, P + nv * 3); S->N.assign(N, N + nv * 3); S->I.assign(I, I + nt * 3); S->G.assign(G, G + nt);
  RTCGeometry g = rtcNewGeometry(S->dev, RTC_GEOMETRY_TYPE_TRIANGLE);
  float* vb = (float*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_VERTEX, 0, RTC_FORMAT_FLOAT3, 12, nv); std::copy(P, P + nv * 3, vb);
  unsigned* ib = (unsigned*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_INDEX, 0, RTC_FORMAT_UINT3, 12, nt); std::copy(I, I + nt * 3, ib);
  rtcCommitGeometry(g); rtcAttachGeometry(S->sc, g); rtcReleaseGeometry(g); rtcCommitScene(S->sc); return S;
}
void pb_free(void* h) { Scene* S = (Scene*)h; rtcReleaseScene(S->sc); rtcReleaseDevice(S->dev); delete S; }

// out[8]: ao, cavity, convex, thickness, sky, inside, bent.x.. stored separately
// R: ao radius, cavity radius, convex radius, thickness radius, epsilon
void pb_masks(void* h, int n, const float* P, const float* N, const float* FN, int spp, const float* R, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(dynamic, 256)
  for (int i = 0; i < n; i++) {
    Rng g(i + 11); V p = ld(P + i * 3), nn = norm(ld(N + i * 3)), fn = norm(ld(FN + i * 3));
    if (dot(fn, nn) < 0) fn = fn * -1;
    V o = p + fn * R[4]; Frame F(nn); float ao = 0, cav = 0, cvx = 0, th = 0, sky = 0, skyw = 0, ins = 0;
    float o1 = g.f(), o2 = g.f(); float far = std::max(R[0], R[1]);
    for (int j = 0; j < spp; j++) {
      V d = F.cosd(fmodf(o1 + (j + 0.5f) / spp, 1.f), fmodf(o2 + j * 0.618034f, 1.f));
      float k = dot(d, fn); if (k < 0.02f) d = norm(d - fn * (k - 0.02f));
      Hit hh; float a = 1, c = 1;
      if (trace(S, o, d, far, hh)) {
        float q = std::min(1.f, hh.t / R[0]); a = q * q * (3 - 2 * q) * 0.5f + q * q * 0.5f;
        q = std::min(1.f, hh.t / R[1]); c = q;
        if (dot(hh.ng, d) > 0) ins += 1;
      }
      ao += a; cav += c; float w = std::max(0.f, d.y); sky += w * a; skyw += w;
    }
    int m = std::max(4, spp / 2); V oi = p - fn * R[4]; Frame B(nn * -1);
    for (int j = 0; j < m; j++) {
      float u = fmodf(o1 + (j + 0.5f) / m, 1.f), v = fmodf(o2 + j * 0.618034f, 1.f);
      V d = B.cosd(u * 0.98f, v); float k = -dot(d, fn); if (k < 0.02f) d = norm(d + fn * (k - 0.02f));
      Hit hh; float c = 1, t = 1;
      if (trace(S, oi, d, std::max(R[2], R[3]), hh)) { c = std::min(1.f, hh.t / R[2]); t = std::min(1.f, hh.t / R[3]); }
      cvx += 1 - c; th += t;
    }
    float* q = out + i * 6; q[0] = ao / spp; q[1] = cav / spp; q[2] = cvx / m; q[3] = th / m; q[4] = skyw > 1e-3f ? sky / skyw : 0; q[5] = ins / spp;
  }
}

// Nearest hit along rays: out[4] = t, tri, u, v
void pb_cast(void* h, int n, const float* O, const float* D, float tf, float* out) {
  Scene* S = (Scene*)h;
#pragma omp parallel for schedule(static)
  for (int i = 0; i < n; i++) { Hit hh; float* o = out + i * 4;
    if (trace(S, ld(O + i * 3), ld(D + i * 3), tf, hh)) { o[0] = hh.t; o[1] = hh.tri; o[2] = hh.u; o[3] = hh.v; } else { o[0] = tf; o[1] = -1; o[2] = o[3] = 0; } }
}
}
