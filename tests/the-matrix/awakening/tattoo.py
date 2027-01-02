"""The white rabbit tattoo: fine tapered linework and soft shading, as an ink mask.
R = line ink, G = pale fill, B = spread of the ink under the skin. Writes assets/awakening/tattoo.webp."""
import os, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/the-matrix/assets/awakening/tattoo.webp')
S, K = 512, 2
R = random.Random(7)


def spline(pts, closed=False, n=14):
    P = [np.array(p, float) for p in pts]
    if closed: P = [P[-1]] + P + P[:2]
    else: P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        for j in range(n):
            t = j / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[-2])
    return np.array(out)


class Pen:
    def __init__(s):
        s.ink = Image.new('L', (S * K, S * K)); s.fill = Image.new('L', (S * K, S * K))
        s.d = ImageDraw.Draw(s.ink); s.f = ImageDraw.Draw(s.fill)

    def stroke(s, pts, w=4.0, v=255, taper=(0.25, 0.3), raw=False, wob=0.6):
        C = pts if raw else spline(pts)
        seg = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]; L = seg[-1] or 1
        ph = R.uniform(0, 6)
        m = int(L * 2.5) + 2
        for t in np.linspace(0, L, m):
            u = t / L; x = np.interp(t, seg, C[:, 0]); y = np.interp(t, seg, C[:, 1])
            e = min(1, u / max(taper[0], 1e-3), (1 - u) / max(taper[1], 1e-3))
            r = w * 1.5 * (0.25 + 0.75 * math.sin(e * math.pi / 2)) * (0.9 + 0.12 * math.sin(t * 0.05 + ph)) * K / 2
            x = (x + wob * math.sin(t * 0.08 + ph)) * K; y = (y + wob * math.cos(t * 0.07 + ph)) * K
            s.d.ellipse([x - r, y - r, x + r, y + r], fill=v)

    def shape(s, pts, v=255):
        C = [tuple(p * K) for p in spline(pts, True)]
        s.d.polygon(C, fill=0); s.f.polygon(C, fill=v)
        return C

    def hatch(s, clip, box, n, ang, ln=14, w=1.6, v=150, weight=None):
        """Short fur strokes inside a polygon."""
        m = Image.new('L', (S, S)); ImageDraw.Draw(m).polygon([(x / K, y / K) for x, y in clip], fill=255)
        M = np.asarray(m); done = 0; tries = 0
        while done < n and tries < n * 60:
            tries += 1
            x, y = R.uniform(box[0], box[2]), R.uniform(box[1], box[3])
            if not M[int(y), int(x)]: continue
            if weight and R.random() > weight(x, y): continue
            a = ang(x, y) if callable(ang) else ang; a += R.uniform(-0.18, 0.18); l = ln * R.uniform(0.6, 1.3)
            dx, dy = math.cos(a) * l, math.sin(a) * l
            s.stroke([(x, y), (x + dx / 2 - dy * 0.12, y + dy / 2 + dx * 0.12), (x + dx, y + dy)], w * R.uniform(0.7, 1.2), int(v * R.uniform(0.6, 1)), (0.2, 0.7), wob=0)
            done += 1

    def dot(s, x, y, rx, ry, v=255, rot=0):
        c, n = math.cos(rot), math.sin(rot)
        s.d.polygon([((x + rx * math.cos(t) * c - ry * math.sin(t) * n) * K, (y + rx * math.cos(t) * n + ry * math.sin(t) * c) * K) for t in np.linspace(0, 6.3, 24)], fill=v)


def draw():
    p = Pen()
    # far ear, laid back
    e2 = [(262, 150), (236, 104), (206, 66), (196, 52), (214, 56), (250, 92), (282, 140)]
    c = p.shape(e2, 200); p.stroke(e2[:4], 4.2); p.stroke(e2[3:], 3.4)
    p.hatch(c, (190, 50, 290, 150), 26, 0.95, 14, 1.5, 120)
    # far foreleg
    fl = [(318, 300), (330, 360), (334, 404), (352, 414), (346, 424), (318, 424), (312, 380), (300, 320)]
    c = p.shape(fl, 200); p.stroke(fl[:7], 3.4); p.hatch(c, (300, 300, 350, 420), 22, 1.7, 12, 1.5, 130)
    # tail
    tl = [(128, 360), (104, 352), (92, 372), (98, 396), (120, 404), (138, 390)]
    c = p.shape(tl); p.stroke(tl[:5], 3.6); p.hatch(c, (90, 350, 140, 405), 18, 2.6, 10, 1.5, 120)
    # body and head in one outline, sitting upright
    body = [(140, 404), (122, 372), (124, 330), (146, 286), (184, 248), (222, 218), (244, 190), (252, 164), (270, 142), (302, 134), (334, 144),
            (362, 166), (384, 192), (388, 208), (378, 220), (360, 226), (338, 232), (330, 252), (336, 290), (330, 330), (318, 372), (316, 408),
            (334, 418), (330, 430), (296, 430), (292, 400), (286, 370), (262, 392), (240, 410), (262, 420), (262, 432), (170, 432)]
    c = p.shape(body)
    # outline in broken, weighted strokes
    p.stroke(body[0:8], 5.0, taper=(0.15, 0.2))
    p.stroke(body[7:14], 4.2, taper=(0.2, 0.15))
    p.stroke(body[13:17], 3.8, taper=(0.1, 0.3))
    p.stroke(body[16:22], 4.2, taper=(0.25, 0.15))
    p.stroke(body[21:25], 4.0, taper=(0.1, 0.1))
    p.stroke(body[24:28], 3.2, taper=(0.1, 0.4))
    p.stroke(body[27:] + [body[0]], 4.6, taper=(0.2, 0.2))
    # haunch and hind foot
    p.stroke([(176, 300), (214, 306), (240, 338), (238, 378), (214, 404), (190, 414)], 4.0, taper=(0.4, 0.2))
    p.stroke([(160, 416), (196, 414), (236, 414)], 2.6, 200)
    p.stroke([(246, 424), (256, 428)], 2, 200); p.stroke([(238, 428), (248, 431)], 1.8, 180)
    # foreleg
    p.stroke([(276, 300), (284, 336), (286, 372)], 3.4, taper=(0.5, 0.2))
    p.stroke([(316, 422), (322, 429)], 1.8, 200); p.stroke([(308, 423), (312, 430)], 1.8, 180)
    # cheek, eye, nose, mouth
    p.stroke([(292, 214), (312, 230), (338, 232)], 2.6, 210, (0.5, 0.3))
    p.stroke([(316, 172), (330, 164), (346, 172)], 2.6, 220)
    p.dot(332, 180, 10, 8, 255, 0.25); p.dot(335, 177, 3, 2.6, 0)
    p.stroke([(322, 186), (332, 191), (342, 186)], 1.6, 170)
    p.dot(384, 204, 5, 4, 255, 0.6)
    p.stroke([(383, 209), (380, 216), (370, 220)], 2.2, 230)
    for a, b, cc in (((372, 208), (400, 200), (428, 198)), ((372, 212), (402, 214), (430, 222)), ((370, 215), (394, 226), (414, 240))): p.stroke([a, b, cc], 1.5, 170, (0.1, 0.8))
    # shading: fur strokes gathered on the shadow side
    flow = lambda x, y: 2.2 + 0.5 * math.sin(x * 0.02) if y > 240 else 2.9
    p.hatch(c, (120, 230, 300, 430), 220, flow, 16, 1.8, 160, lambda x, y: max(0, (y - 300) / 130) * 0.9 + (0.5 if x < 170 else 0) * 0.8)
    p.hatch(c, (150, 290, 250, 420), 70, lambda x, y: math.atan2(y - 360, x - 190) + 1.57, 14, 1.6, 140, lambda x, y: 1 if 30 < math.hypot(x - 190, y - 365) < 52 and x > 190 else 0)
    p.hatch(c, (270, 230, 340, 420), 110, 1.75, 13, 1.6, 140, lambda x, y: 1 if x < 305 or y < 270 else 0.2)
    p.hatch(c, (250, 190, 380, 240), 40, 2.8, 11, 1.5, 130)
    p.hatch(c, (140, 210, 260, 320), 30, 2.3, 14, 1.4, 100)
    # near ear
    e1 = [(270, 150), (258, 100), (252, 58), (258, 36), (274, 50), (290, 96), (296, 140)]
    c = p.shape(e1); p.stroke(e1[:4], 4.4, taper=(0.2, 0.1)); p.stroke(e1[3:], 4.0, taper=(0.1, 0.3))
    p.stroke([(278, 136), (268, 96), (262, 58)], 2.4, 220, (0.3, 0.5)); p.stroke([(262, 60), (276, 96), (286, 130)], 1.8, 170)
    p.hatch(c, (258, 60, 290, 140), 24, 1.4, 10, 1.4, 130, lambda x, y: 1 if abs(x - (262 + (y - 58) * 0.22)) < 7 else 0)
    return p


def build():
    p = draw()
    ink = np.asarray(p.ink.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255
    fill = np.asarray(p.fill.resize((S, S), Image.LANCZOS).filter(ImageFilter.GaussianBlur(3))).astype(np.float32) / 255
    g = np.random.default_rng(3)
    def nz(n):
        return np.asarray(Image.fromarray(g.random((n, n)).astype(np.float32)).resize((S, S), Image.BICUBIC))
    # healed ink: uneven density and a soft halo
    ink = ink * np.clip(0.72 + 0.5 * (nz(12) - 0.5) + 0.35 * (nz(90) - 0.5) + 0.15, 0.4, 1)
    soft = np.asarray(Image.fromarray((ink * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.9))).astype(np.float32) / 255
    halo = np.asarray(Image.fromarray((ink * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))).astype(np.float32) / 255
    out = np.dstack([soft, fill * (0.7 + 0.5 * nz(10)), np.clip(halo * 2.2, 0, 1)])
    im = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))
    im.save(OUT, quality=88, method=6)
    return out


if __name__ == '__main__':
    o = build()
    if os.environ.get('PREVIEW'):
        skin = np.array([0.85, 0.68, 0.58]) * np.ones((S, S, 3))
        skin = skin * (1 - o[..., :1] * np.array([0.8, 0.7, 0.55])) * (1 - o[..., 2:] * 0.15)
        Image.fromarray((skin * 255).astype(np.uint8)).save(os.environ['PREVIEW'])
