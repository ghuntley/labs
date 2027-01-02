"""Shared frame for the legged hunters: a muscled trunk on one skin, digitigrade legs and a tail."""
from sculpt import *


def spine(B, hips, chest, neck, head, jaw, tail):
    B.bone('root', None, hips); B.bone('chest', 'root', chest); B.bone('neck', 'chest', neck); B.bone('head', 'neck', head); B.bone('jaw', 'head', jaw)
    tn = [f'tail{i}' for i in range(len(tail) - 1)]
    for i, n in enumerate(tn): B.bone(n, tn[i - 1] if i else 'root', tail[i])
    return tn


def leg(B, legs, i, parent, hip, knee, ank, toe, ph, alt=0.5):
    n = [f'leg{i}{c}.L' for c in 'abc']; B.bone(n[0], parent, hip); B.bone(n[1], n[0], knee); B.bone(n[2], n[1], ank)
    legs.append(dict(b=n, toe=[float(x) for x in toe], ph=ph, alt=alt)); return n


def toes(B, at, bone, n, spread, length, r, mat='claw', fwd=(0, 0, 1), drop=0.0):
    at = A(at); f = norm(fwd); s = norm(np.cross((0, 1, 0), f))
    for i in range(n):
        o = (i - (n - 1) / 2) / max(n - 1, 1) * 2 if n > 1 else 0; b = at + s * o * spread; d = norm(f + s * o * 0.35)
        B.both(horn(b, b + d * length * (1 - 0.2 * abs(o)) + (0, -drop - b[1] * 0.9, 0), r, (0, r * 1.2, 0), 6, 6, mat=mat, bone=bone))


def tailflesh(s, tn, tail, radii, k, mat=None, sq=1.0):
    for i, n in enumerate(tn): s.add(cone(tail[i], tail[i + 1], radii[i], radii[i + 1], sq), k if i == 0 else k * 0.3, mat, n)
