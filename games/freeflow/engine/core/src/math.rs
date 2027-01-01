//! Small vector helpers and a deterministic random source.
use core::ops::{Add, AddAssign, Mul, Neg, Sub, SubAssign};

#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct V3 { pub x: f32, pub y: f32, pub z: f32 }

pub const fn v3(x: f32, y: f32, z: f32) -> V3 { V3 { x, y, z } }
pub const UP: V3 = v3(0.0, 1.0, 0.0);
pub const ZERO: V3 = v3(0.0, 0.0, 0.0);

impl Add for V3 { type Output = V3; fn add(self, o: V3) -> V3 { v3(self.x + o.x, self.y + o.y, self.z + o.z) } }
impl Sub for V3 { type Output = V3; fn sub(self, o: V3) -> V3 { v3(self.x - o.x, self.y - o.y, self.z - o.z) } }
impl Mul<f32> for V3 { type Output = V3; fn mul(self, s: f32) -> V3 { v3(self.x * s, self.y * s, self.z * s) } }
impl Neg for V3 { type Output = V3; fn neg(self) -> V3 { v3(-self.x, -self.y, -self.z) } }
impl AddAssign for V3 { fn add_assign(&mut self, o: V3) { *self = *self + o; } }
impl SubAssign for V3 { fn sub_assign(&mut self, o: V3) { *self = *self - o; } }

impl V3 {
    pub fn dot(self, o: V3) -> f32 { self.x * o.x + self.y * o.y + self.z * o.z }
    pub fn cross(self, o: V3) -> V3 { v3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x) }
    pub fn len2(self) -> f32 { self.dot(self) }
    pub fn len(self) -> f32 { self.len2().sqrt() }
    pub fn flat(self) -> V3 { v3(self.x, 0.0, self.z) }
    pub fn norm_or(self, f: V3) -> V3 { let l = self.len(); if l > 1e-5 { self * (1.0 / l) } else { f } }
    pub fn norm(self) -> V3 { self.norm_or(ZERO) }
    pub fn lerp(self, o: V3, t: f32) -> V3 { self + (o - self) * t }
    pub fn dist(self, o: V3) -> f32 { (self - o).len() }
    pub fn clamp_len(self, m: f32) -> V3 { let l = self.len(); if l > m && l > 0.0 { self * (m / l) } else { self } }
    pub fn finite(self) -> bool { self.x.is_finite() && self.y.is_finite() && self.z.is_finite() }
    pub fn toward(self, o: V3, step: f32) -> V3 { let d = o - self; let l = d.len(); if l <= step || l < 1e-6 { o } else { self + d * (step / l) } }
}

pub fn clamp(x: f32, a: f32, b: f32) -> f32 { if x < a { a } else if x > b { b } else { x } }
pub fn lerp(a: f32, b: f32, t: f32) -> f32 { a + (b - a) * t }
pub fn damp(k: f32, dt: f32) -> f32 { 1.0 - (-k * dt).exp() }
pub fn smooth(t: f32) -> f32 { let t = clamp(t, 0.0, 1.0); t * t * (3.0 - 2.0 * t) }
pub fn ease_out(t: f32) -> f32 { let t = 1.0 - clamp(t, 0.0, 1.0); 1.0 - t * t }
pub fn yaw_of(d: V3) -> f32 { d.x.atan2(d.z) }
pub fn from_yaw(a: f32) -> V3 { v3(a.sin(), 0.0, a.cos()) }
pub fn wrap(a: f32) -> f32 {
    let tau = core::f32::consts::TAU;
    let mut a = a % tau;
    if a > core::f32::consts::PI { a -= tau; } else if a < -core::f32::consts::PI { a += tau; }
    a
}
pub fn turn(a: f32, b: f32, step: f32) -> f32 { wrap(a + clamp(wrap(b - a), -step, step)) }

/// Distance from point p to segment ab, and the parameter along it.
pub fn seg_dist(p: V3, a: V3, b: V3) -> (f32, f32) {
    let ab = b - a;
    let l2 = ab.len2();
    let t = if l2 > 1e-8 { clamp((p - a).dot(ab) / l2, 0.0, 1.0) } else { 0.0 };
    ((a + ab * t).dist(p), t)
}

#[derive(Clone, Copy)]
pub struct Rng(pub u32);
impl Rng {
    pub fn next(&mut self) -> u32 {
        let mut x = self.0;
        x ^= x << 13; x ^= x >> 17; x ^= x << 5;
        self.0 = x; x
    }
    pub fn f(&mut self) -> f32 { (self.next() >> 8) as f32 / 16777216.0 }
    pub fn range(&mut self, a: f32, b: f32) -> f32 { a + (b - a) * self.f() }
    pub fn pick(&mut self, n: usize) -> usize { if n == 0 { 0 } else { (self.next() as usize >> 3) % n } }
    pub fn chance(&mut self, p: f32) -> bool { self.f() < p }
    pub fn unit(&mut self) -> V3 {
        let z = self.range(-1.0, 1.0); let a = self.range(0.0, core::f32::consts::TAU);
        let r = (1.0 - z * z).max(0.0).sqrt();
        v3(r * a.cos(), z, r * a.sin())
    }
}
