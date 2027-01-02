"""Cuts, cleans and packs the motion library into assets/act/motion.bin.

  python build.py [--sheet out.jpg regex]

Rotations are local, stored as x, y, z of the quaternion (w >= 0) in 12 bits, delta coded per channel
and split into low and high byte planes. `mid` is the midpoint of the hip joints in reference metres
(leg 0.85 m, ankle 0.09 m). `curl` holds four finger curls per hand.
"""
import os, re, sys
import numpy as np
from scipy.ndimage import gaussian_filter1d, uniform_filter1d
from scipy.signal import find_peaks

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '../art')]
from motion import Clip, TRACKS, quats, yaw_of, norm
from pack import Pack
import clips

NAMES = {'hips': 'hips', 'spine': 'spine', 'chest': 'chest', 'upperChest': 'chest2', 'neck': 'neck', 'head': 'head'}
for s in 'LR':
    for a, b in zip(('shoulder', 'upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot', 'toe'), ('clav', 'ua', 'fa', 'hand', 'th', 'sh', 'ft', 'toe')): NAMES[a + s] = b + s
Q = 2047


def circ(a): return np.arctan2(np.sin(a).mean(), np.cos(a).mean())


def activity(c):
    P = c.fk(); h = P[:, [9, 13]] - c.mid[:, None]
    v = np.linalg.norm(np.gradient(h, axis=0), axis=2).sum(1) * c.fps
    return uniform_filter1d(v + 0.5 * (h[:, :, 1].max(1) - np.percentile(h[:, :, 1], 10)), max(1, int(c.fps)))


def window(c, sec, lively):
    if c.dur <= sec + 0.5: return c
    if not lively: return c.cut(0, sec)
    a = activity(c); n = int(sec * c.fps); cs = np.concatenate([[0], np.cumsum(a)])
    i = int(np.argmax(cs[n:] - cs[:-n])); return c.sl(i, i + n)


def ground(c):
    P = c.fk(); low = np.percentile(np.minimum(P[:, 16, 1], P[:, 20, 1]), 10)
    c.mid[:, 1] += 0.09 - low; return c


def cycle(c, o):
    d = c.mid[-1] - c.mid[0]; d[1] = 0; L = np.linalg.norm(d)
    if L > 0.3: c = c.turn(-np.arctan2(d[0], d[2]))
    n = len(c) - 1; u = np.arange(n + 1) / n
    c.mid[:, [0, 2]] -= c.mid[0, [0, 2]] + u[:, None] * (c.mid[-1, [0, 2]] - c.mid[0, [0, 2]])
    c.mid[:, 0] -= c.mid[:n, 0].mean(); c.mid[:, 2] -= c.mid[:n, 2].mean()
    c = ground(c.sl(0, n)); P = c.fk()
    k = int(np.argmax(P[:, 16, 2] - P[:, 20, 2]))  # phase 0: left foot furthest forward
    r = lambda x: np.roll(x, -k, axis=0)
    return Clip(r(c.W), r(c.mid), r(c.curl), c.fps), o.get('stride', L)


def prepare(name, o):
    c = Clip.load(o['src']); kind = o['kind']; meta = {'k': kind}
    src = o['src'][0]
    if 'cut' in o: c = c.cut(*o['cut'])
    if o.get('reverse'): c = Clip(c.W[::-1].copy(), c.mid[::-1].copy(), c.curl[::-1].copy(), c.fps)
    if o.get('mirror'): c = c.mirror()
    once = o.get('once') or kind == 'once' or (kind == 'floor' and not o.get('loop'))
    fps = o.get('fps', 30 if kind in ('move', 'once', 'floor') and not o.get('loop') else 15 if name.startswith(('say', 'argue', 'present')) or once else 12)
    if kind == 'move':
        c, stride = cycle(c, o); meta['stride'] = round(float(stride), 3); loop = True
    else:
        loop = not once
        if loop: c = window(c, o.get('len', 16 if name.startswith('say') else 10 if kind != 'sit' else 8), name.startswith(('say', 'seethe', 'fret')))
        face = o.get('face', 'mean' if loop else 'start')
        P = c.fk()
        if face == 'back':
            f = 0 if c.mid[0, 1] < c.mid[-1, 1] else -1; d = P[f, 5] - c.mid[f]; a = np.arctan2(-d[0], -d[2])
        elif face == 'reach':
            d = (P[:, 13] - c.mid).mean(0); a = np.arctan2(d[0], d[2])
        elif face == 'end': a = yaw_of(c.W[-1, 0])
        elif face == 'start': a = yaw_of(c.W[0, 0]) if src != 'r' else 0
        else: a = circ(yaw_of(c.W[:, 0])) if src != 'r' or kind == 'sit' else circ(yaw_of(c.W[:, 3])) * 0.7
        if kind == 'air': a = 0
        c = c.turn(-a)
        anc = o.get('anchor', 'mean' if loop else 'start')
        base = c.mid.mean(0) if anc == 'mean' else c.mid[-1 if anc == 'end' else 0].copy()
        c.mid[:, [0, 2]] -= base[[0, 2]]
        if kind in ('stand', 'sit', 'low'):
            keep = o.get('keep', 0.6 if np.ptp(c.mid[:, [0, 2]], 0).max() > 0.15 else 1)
            c.mid[:, [0, 2]] *= keep
        elif 'keep' in o: c.mid[:, [0, 2]] *= o['keep']
        if kind == 'floor':
            P = c.fk(); f = int(np.argmin(c.mid[:, 1]))
            low = np.percentile(P[f, :, 1], 15)
            c.mid[:, 1] -= max(0, min(0.12, low - 0.07)) if o.get('loop') else max(0, min(0.1, low - 0.08))
        elif kind != 'air': c = ground(c)
        if src == 'c': c = c.smooth(1.2 if loop else 0.6)
        c = c.rate(fps, o.get('speed', 1))
        if loop: c = c.loop(0.8 if c.dur > 3 else c.dur / 4)
    if 'fist' in o: c.curl[:] = o['fist']
    elif (c.curl < 0).any(): c.curl[:] = 0.3
    if kind == 'sit':
        P = c.fk(); meta['seat'] = round(float(c.mid[:, 1].mean() - 0.12), 3)
        meta['hands'] = [round(float(v), 3) for v in P[:, [9, 13]].mean((0, 1))]
    if name.startswith('say') or name in ('argue', 'crouchSay', 'crouchSayF'):
        # strokes: moments when a raised hand moves fastest
        P = c.fk(); h = P[:, [9, 13]] - c.mid[:, None]
        v = np.linalg.norm(np.gradient(h, axis=0), axis=2) * c.fps
        up = np.clip((h[:, :, 1] - 0.02) / 0.2, 0, 1) + np.clip((h[:, :, 2] - 0.12) / 0.2, 0, 1) * 0.5
        e = gaussian_filter1d((v * (0.3 + up)).max(1) + up.max(1) * 0.15, c.fps * 0.15, mode='wrap')
        pk, _ = find_peaks(e, height=0.2, distance=int(c.fps * 0.7))
        st = []
        for i in pk:
            w = slice(max(0, i - int(c.fps * .4)), i + int(c.fps * .5))
            lift = (up[w].max(0)); hand = int(np.argmax(lift + v[w].mean(0) * .3)); both = lift.min() > .45
            hb = 9 if hand == 0 else 13; palm = c.W[i, hb] @ [0, -1., 0]; q = h[i, hand] * [1 if hand == 0 else -1, 1, 1]
            # 0 low and easy, 1 palm up, 2 palm down or chopping, 3 toward the self, 4 reaching out, 5 high and wide
            kind = 5 if q[1] > .42 or q[0] > .45 else 3 if q[0] < .08 and q[2] < .3 else 4 if q[2] > .42 else 1 if palm[1] > .35 else 2 if palm[1] < -.35 or abs(palm[0]) > .7 else 0
            st += [round(i / c.fps, 2), round(float(min(1.5, e[i])), 2), hand + 2 * int(both), kind]
        meta['strokes'] = st
    # mean heading of the head, so the runtime can aim it
    f = c.W[:, 5] @ [0, 0, 1.]; m = norm(f.mean(0))
    meta['look'] = [round(float(np.arctan2(m[0], m[2])), 3), round(float(np.arcsin(np.clip(m[1], -1, 1))), 3)]
    meta['loop'] = 1 if loop else 0
    return c, meta


def planes(a):
    """(F, C) ints -> delta coded low and high bytes, channel major."""
    d = np.diff(a.astype(np.int32), axis=0, prepend=0).T.astype(np.int16).view(np.uint16)
    return (d & 255).astype(np.uint8).tobytes() + (d >> 8).astype(np.uint8).tobytes()


def main():
    if '--sheet' in sys.argv:
        from sticks import sheet
        out, rx = sys.argv[2], sys.argv[3]
        sheet([(n, prepare(n, o)[0]) for n, o in clips.CLIPS.items() if re.search(rx, n)], out, 8, 40); return
    pk = Pack(kind='motion', bones=[NAMES[b] for b in TRACKS], q=Q, clips={}); blob = bytearray(); total = 0
    for n, o in clips.CLIPS.items():
        c, meta = prepare(n, o)
        q = quats(c.local()); q[q[..., 3] < 0] *= -1
        r = np.round(q[..., :3] * Q).reshape(len(c), -1)
        m = np.round(c.mid * 2000)
        cu = np.stack([c.curl[:, :, 0], c.curl[:, :, 1], c.curl[:, :, 2], c.curl[:, :, 3:].mean(2)], 2)
        cu = np.round(np.clip(cu, 0, 1) * 60).reshape(len(c), -1)
        b = planes(np.concatenate([r, m, cu], 1))
        meta.update(o=len(blob), n=len(c), fps=round(c.fps, 3)); blob += b; total += len(c)
        pk.meta['clips'][n] = meta
    pk.add('d', np.frombuffer(bytes(blob), np.uint8))
    os.makedirs(os.path.join(HERE, '../../../games/blindsight/assets/act'), exist_ok=True)
    print(len(clips.CLIPS), 'clips', total, 'frames'); pk.save('act/motion.bin')


if __name__ == '__main__': main()
