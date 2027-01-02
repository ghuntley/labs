"""Soft organic shapes for the training builds: blended distance fields, meshed with surface nets."""
import math
import numpy as np
import bpy, bmesh


class Sculpt:
    def __init__(self, lo, hi, cell):
        self.lo = np.array(lo, float); self.cell = cell
        n = np.ceil((np.array(hi, float) - self.lo) / cell).astype(int) + 1
        ax = [self.lo[i] + np.arange(n[i]) * cell for i in range(3)]
        self.P = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
        self.d = np.full(tuple(n), 1e3)

    def _union(self, e, k):
        if k <= 0: self.d = np.minimum(self.d, e); return
        h = np.clip(0.5 + 0.5 * (e - self.d) / k, 0, 1)
        self.d = e * (1 - h) + self.d * h - k * h * (1 - h)

    def _ell(self, c, r, tilt=0.0):
        q = self.P - np.array(c, float)
        if tilt:
            cs, sn = math.cos(tilt), math.sin(tilt)
            q = np.stack([q[..., 0] * cs + q[..., 1] * sn, -q[..., 0] * sn + q[..., 1] * cs, q[..., 2]], -1)
        r = np.array(r if hasattr(r, '__len__') else (r, r, r), float)
        k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-9)

    def ball(self, c, r, k=0.02, tilt=0.0):
        """Ellipsoid; tilt turns it in the XY plane."""
        self._union(self._ell(c, r, tilt), k); return self

    def cut(self, c, r, k=0.01, tilt=0.0):
        e = -self._ell(c, r, tilt)
        h = np.clip(0.5 - 0.5 * (e - self.d) / k, 0, 1)
        self.d = e * (1 - h) + self.d * h + k * h * (1 - h); return self

    def limb(self, pts, radii, k=0.02, inner=None):
        """Tapered chain through pts, joined to the rest with blend k."""
        e = np.full(self.d.shape, 1e3)
        for a, b, ra, rb in zip(pts, pts[1:], radii, radii[1:]):
            a, b = np.array(a, float), np.array(b, float); ab = b - a; pa = self.P - a
            t = np.clip((pa @ ab) / (ab @ ab), 0, 1)
            s = np.linalg.norm(pa - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
            kk = inner if inner is not None else k * 0.5
            h = np.clip(0.5 + 0.5 * (s - e) / kk, 0, 1)
            e = s * (1 - h) + e * h - kk * h * (1 - h)
        self._union(e, k); return self

    def mesh(self, tris=None):
        """(verts, faces), optionally decimated to about `tris` triangles."""
        d = self.d; ins = d < 0
        nx, ny, nz = d.shape
        cnt = np.zeros((nx - 1, ny - 1, nz - 1), int)
        C = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
        for i, j, k in C: cnt += ins[i:nx - 1 + i, j:ny - 1 + j, k:nz - 1 + k]
        cells = np.argwhere((cnt > 0) & (cnt < 8))
        idx = -np.ones(cnt.shape, int); idx[tuple(cells.T)] = np.arange(len(cells))
        val = {c: d[cells[:, 0] + c[0], cells[:, 1] + c[1], cells[:, 2] + c[2]] for c in C}
        acc = np.zeros((len(cells), 3)); num = np.zeros(len(cells))
        for a in C:
            for ax in range(3):
                if a[ax]: continue
                b = list(a); b[ax] = 1; b = tuple(b)
                va, vb = val[a], val[b]; m = (va < 0) != (vb < 0)
                t = np.where(m, va / np.where(m, va - vb, 1), 0)
                acc += (np.array(a) + (np.array(b) - np.array(a)) * t[:, None]) * m[:, None]; num += m
        V = self.lo + (cells + acc / num[:, None]) * self.cell
        F = []
        for ax in range(3):
            u, v = (ax + 1) % 3, (ax + 2) % 3
            s0 = [slice(0, None)] * 3; s1 = [slice(0, None)] * 3; s0[ax] = slice(0, -1); s1[ax] = slice(1, None)
            A, B = ins[tuple(s0)], ins[tuple(s1)]
            E = np.argwhere(A != B); E = E[(E[:, u] > 0) & (E[:, v] > 0) & (E[:, u] < cnt.shape[u]) & (E[:, v] < cnt.shape[v])]
            def at(du, dv):
                q = E.copy(); q[:, u] -= du; q[:, v] -= dv; return idx[tuple(q.T)]
            Q = np.stack([at(1, 1), at(0, 1), at(0, 0), at(1, 0)], 1)
            flip = ~A[tuple(E.T)]; Q[flip] = Q[flip][:, ::-1]
            F.append(Q)
        F = np.concatenate(F)
        me = bpy.data.meshes.new('sculpt'); me.from_pydata(V.tolist(), [], F.tolist()); me.update()
        ob = bpy.data.objects.new('sculpt', me); bpy.context.scene.collection.objects.link(ob)
        sm = ob.modifiers.new('s', 'SMOOTH'); sm.factor = 0.6; sm.iterations = 4
        if tris and len(F) * 2 > tris:
            dm = ob.modifiers.new('d', 'DECIMATE'); dm.ratio = tris / (len(F) * 2)
        ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m2 = ev.to_mesh()
        out = ([tuple(v.co) for v in m2.vertices], [tuple(p.vertices) for p in m2.polygons])
        ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
        return out
