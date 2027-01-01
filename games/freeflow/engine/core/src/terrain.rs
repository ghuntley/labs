//! Deformable heightfield, breakable props and rigid debris.
use crate::defs::*;
use crate::math::*;
use crate::tables::*;

pub struct Terrain {
    pub n: usize,
    pub size: f32,       // full width in metres, centred on the origin
    pub base: Vec<f32>,
    pub h: Vec<f32>,
    pub scorch: Vec<f32>,
    pub version: u32,
    pub dirty: [usize; 4],
    pub radius: f32,     // playable radius
    pub ceiling: f32,
    pub floor: f32,      // lowest a fighter may go (water line etc.)
    pub max_depth: f32,
}

impl Terrain {
    pub fn new() -> Self {
        let m = MAX_GRID * MAX_GRID;
        Terrain { n: 0, size: 400.0, base: vec![0.0; m], h: vec![0.0; m], scorch: vec![0.0; m], version: 0,
            dirty: [0; 4], radius: 150.0, ceiling: 200.0, floor: -1000.0, max_depth: 14.0 }
    }
    pub fn cell(&self) -> f32 { self.size / (self.n.max(2) - 1) as f32 }
    pub fn reset(&mut self) {
        let m = self.n * self.n;
        self.h[..m].copy_from_slice(&self.base[..m]);
        for s in &mut self.scorch[..m] { *s = 0.0; }
        self.version += 1;
        self.dirty = [0, 0, self.n.saturating_sub(1), self.n.saturating_sub(1)];
    }
    pub fn height(&self, x: f32, z: f32) -> f32 {
        if self.n < 2 { return 0.0; }
        let c = self.cell();
        let fx = clamp((x + self.size * 0.5) / c, 0.0, (self.n - 1) as f32 - 0.001);
        let fz = clamp((z + self.size * 0.5) / c, 0.0, (self.n - 1) as f32 - 0.001);
        let (ix, iz) = (fx as usize, fz as usize);
        let (tx, tz) = (fx - ix as f32, fz - iz as f32);
        let i = iz * self.n + ix;
        let a = lerp(self.h[i], self.h[i + 1], tx);
        let b = lerp(self.h[i + self.n], self.h[i + self.n + 1], tx);
        lerp(a, b, tz)
    }
    pub fn ground(&self, x: f32, z: f32) -> f32 { self.height(x, z).max(self.floor) }
    pub fn normal(&self, x: f32, z: f32) -> V3 {
        let e = self.cell().max(0.5);
        v3(self.height(x - e, z) - self.height(x + e, z), 2.0 * e, self.height(x, z - e) - self.height(x, z + e)).norm_or(UP)
    }
    fn mark(&mut self, x0: usize, z0: usize, x1: usize, z1: usize) {
        self.version += 1;
        if self.dirty[0] > self.dirty[2] { self.dirty = [x0, z0, x1, z1]; }
        else { self.dirty = [self.dirty[0].min(x0), self.dirty[1].min(z0), self.dirty[2].max(x1), self.dirty[3].max(z1)]; }
    }
    pub fn clean(&mut self) { self.dirty = [usize::MAX, usize::MAX, 0, 0]; }
    /// Bowl with a raised rim. Returns false when nothing changed.
    pub fn crater(&mut self, x: f32, z: f32, r: f32, depth: f32) -> bool {
        if self.n < 2 || r <= 0.1 || depth <= 0.0 { return false; }
        let c = self.cell();
        let outer = r * 1.45;
        let to = |v: f32| (v + self.size * 0.5) / c;
        let lim = (self.n - 1) as f32;
        let (x0, x1) = (clamp(to(x - outer).floor(), 0.0, lim) as usize, clamp(to(x + outer).ceil(), 0.0, lim) as usize);
        let (z0, z1) = (clamp(to(z - outer).floor(), 0.0, lim) as usize, clamp(to(z + outer).ceil(), 0.0, lim) as usize);
        for iz in z0..=z1 {
            for ix in x0..=x1 {
                let px = ix as f32 * c - self.size * 0.5;
                let pz = iz as f32 * c - self.size * 0.5;
                let d = ((px - x) * (px - x) + (pz - z) * (pz - z)).sqrt() / r;
                if d > 1.45 { continue; }
                let i = iz * self.n + ix;
                let delta = if d < 1.0 {
                    let bowl = (1.0 - d * d).max(0.0);
                    -depth * bowl.powf(0.8) + depth * 0.18 * smooth((d - 0.75) / 0.25)
                } else {
                    depth * 0.18 * (1.0 - smooth((d - 1.0) / 0.45))
                };
                let lo = self.base[i] - self.max_depth;
                let hi = self.base[i] + self.max_depth * 0.25;
                // Diminishing returns keep overlapping craters from tunnelling.
                let used = clamp((self.base[i] - self.h[i]) / self.max_depth, 0.0, 1.0);
                let k = if delta < 0.0 { 1.0 - used * 0.8 } else { 1.0 - used };
                self.h[i] = clamp(self.h[i] + delta * k, lo, hi);
                let s = clamp(1.25 - d, 0.0, 1.0);
                if s > self.scorch[i] { self.scorch[i] = s; }
            }
        }
        self.mark(x0, z0, x1, z1);
        true
    }
    /// March a ray against the heightfield.
    pub fn raycast(&self, o: V3, d: V3, max: f32) -> Option<f32> {
        if self.n < 2 { return if d.y < -1e-4 && o.y > 0.0 { let t = -o.y / d.y; if t <= max { Some(t) } else { None } } else { None }; }
        let step = self.cell().max(1.0);
        let mut t = 0.0;
        let mut prev = 0.0;
        let mut i = 0;
        while t <= max && i < 400 {
            let p = o + d * t;
            let gap = p.y - self.ground(p.x, p.z);
            if gap <= 0.0 {
                let (mut a, mut b) = (prev, t);
                for _ in 0..6 { let m = (a + b) * 0.5; let q = o + d * m; if q.y - self.ground(q.x, q.z) <= 0.0 { b = m } else { a = m } }
                return Some(b);
            }
            prev = t;
            t += (gap * 0.6).max(step * 0.5).min(step * 6.0);
            i += 1;
        }
        None
    }
}

#[derive(Clone, Copy, Default)]
pub struct Prop {
    pub def: PropDef,
    pub mask: u32,
    pub hp: [f32; 8],
    pub segs: usize,
    pub shake: f32,
    pub version: u32,
    pub base: f32,
}

impl Prop {
    pub fn new(def: PropDef, ground: f32) -> Prop {
        let segs = (def.segs as usize).clamp(1, 8);
        Prop { def, mask: (1u32 << segs) - 1, hp: [def.hp.max(1.0); 8], segs, shake: 0.0, version: 0, base: ground + def.y }
    }
    pub fn seg_h(&self) -> f32 { self.def.height / self.segs as f32 }
    pub fn radius_at(&self, y: f32) -> f32 {
        let t = clamp((y - self.base) / self.def.height.max(0.1), 0.0, 1.0);
        self.def.radius * lerp(1.0, if self.def.taper > 0.0 { self.def.taper } else { 1.0 }, t)
    }
    pub fn seg_at(&self, y: f32) -> Option<usize> {
        if y < self.base - 2.0 || y > self.base + self.def.height { return None; }
        Some((((y - self.base) / self.seg_h()).max(0.0) as usize).min(self.segs - 1))
    }
    pub fn alive(&self, s: usize) -> bool { self.mask & (1 << s) != 0 }
    pub fn center(&self, s: usize) -> V3 { v3(self.def.x, self.base + (s as f32 + 0.5) * self.seg_h(), self.def.z) }
    /// Segment touched by a sphere, if any.
    pub fn touch(&self, p: V3, r: f32) -> Option<usize> {
        if self.mask == 0 { return None; }
        let dx = p.x - self.def.x; let dz = p.z - self.def.z;
        let lim = self.def.radius + r;
        if dx * dx + dz * dz > lim * lim { return None; }
        let s = self.seg_at(p.y)?;
        let rr = self.radius_at(p.y) + r;
        if dx * dx + dz * dz > rr * rr { return None; }
        if self.alive(s) { Some(s) } else { None }
    }
    pub fn top(&self) -> f32 {
        let mut s = 0; while s < self.segs && self.alive(s) { s += 1; }
        self.base + s as f32 * self.seg_h()
    }
}

#[derive(Clone, Copy, Default)]
pub struct Debris { pub on: bool, pub p: V3, pub v: V3, pub r: V3, pub w: V3, pub size: f32, pub kind: f32, pub age: f32, pub rest: bool }

pub struct Rubble { pub items: Vec<Debris>, pub next: usize }
impl Rubble {
    pub fn new() -> Self { Rubble { items: vec![Debris::default(); MAX_DEBRIS], next: 0 } }
    /// Let rubble near a point crumble away, clearing the stage for a quiet beat.
    pub fn sweep(&mut self, at: V3, r: f32, life: f32) { for d in &mut self.items { if d.on && d.p.dist(at) < r { d.age = d.age.max(life - 0.6); } } }
    pub fn clear(&mut self) { for d in &mut self.items { d.on = false; } self.next = 0; }
    pub fn spawn(&mut self, rng: &mut Rng, p: V3, v: V3, size: f32, kind: f32) {
        let i = self.next; self.next = (self.next + 1) % MAX_DEBRIS;
        self.items[i] = Debris { on: true, p, v, r: rng.unit() * 3.0, w: rng.unit() * rng.range(2.0, 9.0), size, kind, age: 0.0, rest: false };
    }
    pub fn step(&mut self, t: &Terrain, g: f32, life: f32, dt: f32) {
        for d in &mut self.items {
            if !d.on { continue; }
            d.age += dt;
            if d.age > life { d.on = false; continue; }
            if d.rest { continue; }
            d.v.y -= g * dt;
            d.p += d.v * dt;
            d.r += d.w * dt;
            let gy = t.height(d.p.x, d.p.z) + d.size * 0.35;
            if d.p.y < gy {
                d.p.y = gy;
                if d.v.y < -4.0 {
                    let n = t.normal(d.p.x, d.p.z);
                    let vn = d.v.dot(n);
                    d.v = (d.v - n * (1.35 * vn)) * 0.55;
                    d.w = d.w * 0.5;
                } else { d.rest = true; d.v = ZERO; }
            }
        }
    }
}
