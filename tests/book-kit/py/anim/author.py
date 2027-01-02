"""Key-pose authoring on the canonical rig, for motion no source covers.

A key is a dict; missing fields carry over from the previous key.
  t        seconds
  hips     [x,y,z] hip position
  hip      [pitch,yaw,roll] degrees of the pelvis (+pitch leans forward, +yaw turns left)
  bend     [pitch,yaw,roll] spread over the spine
  head     [pitch,yaw,roll] relative to the chest, or look=[x,y,z] world point
  fL, fR   [x,z] or [x,y,z] ankle placement; fyawL/fyawR degrees; fpitchL/fpitchR heel lift degrees
  hL, hR   wrist target [x,y,z]; pL, pR elbow pole direction
  bR       blade direction for a held weapon; eR edge direction
  dL, nL   finger direction and palm normal for a free hand (also dR, nR)
  ease     'io' | 'in' | 'out' | 'lin' | 'snap' for the segment ending at this key
Hand targets are in model space relative to the ground point under the hips unless space='world'.
"""
import os, sys
import numpy as np
from scipy.interpolate import PchipInterpolator
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
import edit as E

D = np.pi / 180
# Grip frame in the canonical right-hand frame: blade axis and grip centre.
GRIP_TILT = 0.45
GRIP_AXIS = norm([-np.sin(GRIP_TILT), 0, np.cos(GRIP_TILT)])       # right hand
GRIP_EDGE = norm([-np.cos(GRIP_TILT), 0, -np.sin(GRIP_TILT)])
GRIP_AT = np.array([-0.078, -0.032, 0.004])


def grip_rot(blade, edge, side='R'):
    """World rotation of the hand so that the held blade points along `blade` with its edge toward `edge`."""
    s = np.array([1, 1, 1.]) if side == 'R' else np.array([-1, 1, 1.])
    return align(GRIP_AXIS * s, GRIP_EDGE * s, blade, edge)


def hand_rot(fingers, palm, side='R'):
    g = -1 if side == 'R' else 1
    return align([g, 0, 0.], [0, -1., 0], fingers, palm)


EASE = {'io': lambda u: u * u * (3 - 2 * u), 'lin': lambda u: u, 'in': lambda u: u * u, 'out': lambda u: 1 - (1 - u) ** 2,
        'snap': lambda u: 1 - (1 - u) ** 3, 'whip': lambda u: u ** 2.6, 'soft': lambda u: u * u * u * (u * (6 * u - 15) + 10)}


def fill(keys):
    out, cur = [], {}
    for k in keys:
        cur = {**{a: b for a, b in cur.items() if a != 'ease'}, **k}; out.append(dict(cur))
    return out


def curve(keys, field, ts, lag=0.0, default=None, spline=True):
    ks = [k for k in keys if field in k]
    if not ks: return None if default is None else np.tile(np.asarray(default, float), (len(ts), 1)) if np.ndim(default) else np.full(len(ts), float(default))
    T_ = np.array([k['t'] for k in ks]); V = np.array([np.atleast_1d(np.asarray(k[field], float)) for k in ks])
    x = np.clip(ts - lag, T_[0], T_[-1])
    if len(ks) == 1: out = np.tile(V[0], (len(ts), 1))
    else:
        # warp time inside each segment by its easing, then run a monotone spline through
        xw = x.copy()
        for i in range(1, len(ks)):
            e = ks[i].get('ease')
            if e:
                sel = (x >= T_[i - 1]) & (x <= T_[i]); u = (x[sel] - T_[i - 1]) / (T_[i] - T_[i - 1])
                xw[sel] = T_[i - 1] + EASE[e](u) * (T_[i] - T_[i - 1])
        out = PchipInterpolator(T_, V, axis=0)(xw) if spline and len(ks) > 2 else np.stack([np.interp(xw, T_, V[:, j]) for j in range(V.shape[1])], 1)
    return out[:, 0] if np.ndim(ks[0][field]) == 0 else out


def foot_curve(keys, s, ts, lift=0.07):
    """Foot path: planted between equal keys, arcing between different ones."""
    ks = [(k['t'], np.array(k['f' + s], float), k.get('fyaw' + s, 0.), k.get('fpitch' + s, 0.)) for k in keys if 'f' + s in k]
    pos = np.zeros((len(ts), 3)); yaw = np.zeros(len(ts)); pitch = np.zeros(len(ts)); planted = np.ones(len(ts))
    def P3(v): return np.array([v[0], 0, v[1]]) if len(v) == 2 else v
    for i, t in enumerate(ts):
        j = max(0, min(len(ks) - 1, np.searchsorted([k[0] for k in ks], t, 'right') - 1))
        a = ks[j]; b = ks[min(j + 1, len(ks) - 1)]
        u = 0 if b[0] <= a[0] else np.clip((t - a[0]) / (b[0] - a[0]), 0, 1)
        pa, pb = P3(a[1]), P3(b[1]); dist = np.linalg.norm((pb - pa)[[0, 2]])
        e = EASE['io'](u)
        pos[i] = pa + (pb - pa) * e; yaw[i] = a[2] + (b[2] - a[2]) * e; pitch[i] = a[3] + (b[3] - a[3]) * e
        if dist > 0.04:
            pos[i, 1] += np.sin(np.pi * u) * min(lift * 1.6, lift * (0.5 + dist * 1.5))
            if 0.05 < u < 0.95: planted[i] = 0
    return pos, yaw, pitch, planted


def build(keys, fps=30, lag=None, base=None, space='hips', loop=False, look_at=None):
    """Solve keys into a Motion. lag: per-group delays in seconds for overlapping action."""
    raw = keys; keys = fill(keys); lag = {'hips': -0.04, 'hip': -0.05, 'bend': -0.02, 'hand': 0.0, 'blade': 0.03, **(lag or {})}
    dur = keys[-1]['t']; n = int(round(dur * fps)) + 1; ts = np.linspace(0, dur, n)
    # lags fade out at both ends so clips start and end exactly on their keys
    def C(f, g=None, default=None):
        l = lag.get(g, 0) if g else 0
        if not l: return curve(keys, f, ts, 0, default)
        fade = sstep(0, 0.15, ts) * sstep(0, 0.2, dur - ts)
        return curve(keys, f, ts - l * fade, 0, default)
    m = Motion(np.tile(np.eye(3), (n, NB, 1, 1)), C('hips', 'hips', J[0]), (n - 1) / dur)
    m.meta['src'] = 'authored'
    eul = lambda v: euler(v[:, 0] * D, v[:, 1] * D, v[:, 2] * D)
    hip = C('hip', 'hip', [0, 0, 0.]); bend = C('bend', 'bend', [0, 0, 0.])
    m.W[:] = eul(hip)[:, None]
    acc = eul(hip)
    for b, k in (('spine', .3), ('chest', .35), ('chest2', .35)):
        v = bend * k; acc = acc @ euler(v[:, 0] * D, v[:, 1] * D, v[:, 2] * D); m.set_world(b, acc)
    # head
    hd = C('head', None, [0, 0, 0.])
    lk = C('look') if any('look' in k for k in keys) else (None if look_at is None else np.tile(np.asarray(look_at, float), (n, 1)))
    chest = m.W[:, 3].copy()
    if lk is not None:
        P = m.P(); d = norm(lk - (P[:, 5] + [0, 0.1, 0]))
        yaw = np.arctan2(d[:, 0], d[:, 2]); pt = np.arcsin(np.clip(d[:, 1], -1, 1))
        want = ry(yaw) @ rx(-pt) @ eul(hd)
        rel = rv_of(T(chest) @ want); a = np.linalg.norm(rel, axis=1, keepdims=True); rel = rel * np.minimum(1, 1.3 / np.maximum(a, 1e-6))
    else: rel = rv_of(eul(hd))
    m.set_world('neck', chest @ m_rv(rel * 0.4)); m.set_world('head', chest @ m_rv(rel))
    # legs
    for fi, (s, g) in enumerate((('L', 1), ('R', -1))):
        if 'f' + s not in keys[0]:
            for k in keys: k.setdefault('f' + s, [0.11 * g, 0])
        fk_ = [k for r, k in zip(raw, keys) if not r.get('nofeet')]
        pos, yaw, pitch, pl = foot_curve(fk_, s, ts)
        R = ry(yaw * D) @ rx(pitch * D)
        # pivot about the ball when the heel lifts
        ball = OFF[B['toe' + s]]
        flat = mv(ry(yaw * D), ball); lifted = mv(R, ball)
        ank = pos + [0, ANKLE, 0] + (flat - lifted)
        pole = mv(ry(yaw * D * 0.7 + hip[:, 1] * D * 0.3), [0.12 * g, 0, 1.])
        m.W[:, B['ft' + s]] = R; m.W[:, B['toe' + s]] = ry(yaw * D) @ rx(np.where(pl > 0, 0, pitch * 0.5) * D)
        solve_limb(m, 'leg' + s, ank, pole)
        m.W[:, B['ft' + s]] = R; m.W[:, B['toe' + s]] = ry(yaw * D) @ rx(np.where(pl > 0, 0, pitch * 0.5) * D)
        m.c[:, CH['plantL'] + fi] = smooth(pl, 1.0)
    arms(m, keys, C, space)
    m.loop = loop
    return m


def arms(m, keys, C, space='hips', w=None):
    n = len(m)
    for s, g in (('L', 1), ('R', -1)):
        h = C('h' + s, 'hand')
        if h is None: continue
        sp = keys[0].get('space' + s, space)
        P = m.P(); chest = m.W[:, 3]
        if sp == 'hips': off = m.root * [1, 0, 1]; F = np.tile(np.eye(3), (n, 1, 1))
        elif sp == 'body': off = m.root - J[0]; F = np.tile(np.eye(3), (n, 1, 1))
        elif sp == 'chest':
            F = chest; off = P[:, 3] - mv(chest, J[3])
        else: off = np.zeros((n, 3)); F = np.tile(np.eye(3), (n, 1, 1))
        tgt = mv(F, h) + off
        pole = mv(F, C('p' + s, 'hand', [0.5 * g, -1, -0.3]))
        # the shoulder reaches with the arm
        sh = P[:, B['ua' + s]]; to = tgt - sh; dist = np.linalg.norm(to, axis=1)
        reach = np.clip((dist - 0.35) / 0.3, 0, 1) * 0.22
        cd = mv(chest, [g, 0, 0.]); want = norm(cd + norm(to) * reach[:, None] + mv(chest, [0, 1., 0]) * np.clip((to[:, 1]) * 0.5, -0.1, 0.25)[:, None])
        m.rot('clav' + s, swing(cd, want))
        blade = C('b' + s, 'blade')
        if blade is not None:
            blade = norm(mv(F, blade)); edge = norm(mv(F, C('e' + s, 'blade', [0, 0, 1.])))
            H = grip_rot(blade, edge, s)
            at = GRIP_AT * ([1, 1, 1] if s == 'R' else [-1, 1, 1])
            wrist = tgt - mv(H, at)          # with a blade, h is the grip centre
        else:
            H = None; wrist = tgt
            d = C('d' + s, 'hand')
            if d is not None: H = hand_rot(norm(mv(F, d)), norm(mv(F, C('n' + s, 'hand', [-g, 0, 0.]))), s)
        solve_limb(m, 'arm' + s, wrist, pole, w)
        if H is not None:
            fa = m.W[:, B['fa' + s]]
            rel = rv_of(T(fa) @ H); a = np.linalg.norm(rel, axis=1, keepdims=True)
            H2 = fa @ m_rv(rel * np.minimum(1, 2.6 / np.maximum(a, 1e-6)))
            m.W[:, B['hand' + s]] = H2 if w is None else slerp(m.W[:, B['hand' + s]], H2, np.broadcast_to(w, (n,)))
        if blade is not None and s == 'R':
            P = m.P(); Hh = m.W[:, B['handR']]
            m.aux['sword'] = P[:, B['handR']] + mv(Hh, GRIP_AT); m.aux['sword_dir'] = mv(Hh, GRIP_AXIS)


def over(m, keys, space='body', lag=None, w=None):
    """Drive the arms of an existing clip from keys."""
    keys = fill(keys); ts = m.t(); lag = {'hand': 0, 'blade': 0.03, **(lag or {})}
    C = lambda f, g=None, default=None: curve(keys, f, ts, lag.get(g, 0) if g else 0, default)
    arms(m, keys, C, space, w); return m


def life(m, src, k=1.0, bones=None, offset=0.0):
    """Add the small residual motion of a captured clip."""
    L = to_local(src.W); mu = np.stack([mean_rot(L[:, i]) for i in range(NB)])[None]
    msk = np.ones(NB) if bones is None else np.array([1. if b in bones else 0 for b in BODY])
    s2 = src.copy(); s2.loop = True
    return E.additive(m, s2, k, msk, ref=mu, offset=offset)


def follow(m, bones=('head', 'handL', 'uaL'), freq=14, zeta=0.5, k=0.5):
    """Secondary motion: bones trail and overshoot their parents' rotation."""
    dt = 1 / m.fps
    for b in bones:
        i = B[b]; q = cont(q_of(m.W[:, i])); x = q[0].copy(); v = np.zeros(4); out = np.zeros_like(q)
        for f in range(len(q)):
            for _ in range(4):
                v += ((q[f] - x) * freq * freq - 2 * zeta * freq * v) * dt / 4; x = x + v * dt / 4
            out[f] = x
        out = norm(out)
        fade = sstep(0, 0.25, m.dur - m.t()) if not m.loop else np.ones(len(m))
        m.set_world(i, m_of(nlerp(q, out, k * fade)))
    return m


def place_hand(m, s, wrist, H, w=None, pole=None):
    """Move a wrist to `wrist` with world rotation H, keeping the elbow's bend."""
    ik(m, 'arm' + s, wrist, pole, keep_end=False, w=w)
    i = B['hand' + s]
    m.W[:, i] = H if w is None else slerp(m.W[:, i], H, np.broadcast_to(w, (len(m),)))
    return m


def hold_prop(m, s, centre, y, z, gy, gz, at, w=None, pole=None):
    """Put hand s where it holds a prop at `centre` with prop axes y, z. gy, gz, at: the grip frame
    in the right-hand canonical frame (runtime/anim/props.js GRIPS), at in metres."""
    f = np.array([1, 1, 1.]) if s == 'R' else np.array([-1, 1, 1.])
    n = len(m); bc = lambda v: np.broadcast_to(np.asarray(v, float), (n, 3))
    H = align(np.array(gy) * f, np.array(gz) * f, bc(y), bc(z))
    return place_hand(m, s, bc(centre) - mv(H, np.array(at) * f), H, w, pole)
