"""Sound effects: layered CC0 recordings and synthesis, rendered mono.
python sfx.py [name...]   -> $MXA_WORK/sfx/<name>.<i>.wav"""
import os, sys
import numpy as np
import dsp, orch, sources
from dsp import (SR, N, T, mix, add, fade, cut, fit, trim, speed, semis, rev, lp, hp, bp, eq, svf, drive, crush, noise, pink, brown,
                 sine, saw, square, tri, fm, modal, thump, burst, crackle, decay, ramp, xramp, pts, bell, adsr, lfo, wander, norm, mono)

FX = {}
SLOTS = sources.manifest()['slots'] if os.path.exists(os.path.join(sources.HERE, 'sources.json')) else {}


def fx(name, n=1, lv=-16, maxlen=None):
    def deco(f): FX[name] = (f, n, lv, maxlen); return f
    return deco


def R(): return dsp.rng
def U(a, b): return float(dsp.rng.uniform(a, b))


def S(slot, i=0, pre=None):
    """Recording i of a slot, trimmed and peak-normalised. With `pre`, it starts that long before its main hit."""
    ks = SLOTS[slot] if slot in SLOTS else [slot]
    x = sources.get(ks[i % len(ks)])
    if pre is None: return norm(trim(x, -32), 0.9)
    e = dsp.env_db(x); k = int(np.argmax(e > e.max() - 14))
    return norm(fade(x[max(0, N(k * 0.005) - int(pre * SR)):], 0.002, 0.01), 0.9)


def RAW(slot, i=0):
    ks = SLOTS[slot] if slot in SLOTS else [slot]
    return norm(sources.get(ks[i % len(ks)]), 0.9)


def B(i): return S(f'b{i}')


def head(x, sec, f=None): return fade(cut(x, 0, sec), 0.0005, f if f is not None else sec * 0.4)


def gate(x, rel=-30):
    """Pull down the noise floor around a recorded hit."""
    e = dsp.env_db(x); g = np.clip((e - e.max() - rel) / 10, 0.05, 1)
    g = np.convolve(np.pad(g, 6, mode='edge'), np.ones(13) / 13, 'valid')
    return x * np.interp(np.arange(len(x)), (np.arange(len(g)) + 0.5) * N(0.005), g)


def loudest(x, sec):
    """The loudest `sec` seconds of a recording."""
    if len(x) <= N(sec): return x
    c = np.concatenate([[0], np.cumsum(x ** 2)]); k = N(sec); i = int(np.argmax((c[k:] - c[:-k])[::441])) * 441
    return x[i:i + k]


def steadiest(x, sec):
    if len(x) <= N(sec): return x
    e = dsp.env_db(x, 0.1); k = int(sec * 10); best, bi = 1e9, 0
    for i in range(0, max(1, len(e) - k), 5):
        w = e[i:i + k]; s = w.std() + 0.05 * abs(w.mean() - np.median(e))
        if s < best: best, bi = s, i
    return x[bi * N(0.1):bi * N(0.1) + N(sec)]


def room(x, rt=0.8, wet=0.2, damp=0.5): return mono(dsp.verb(x, rt, wet, damp))
def O(inst, m, d=0.5, v=0.8, **kw): return mono(orch.note(inst, orch.M(m), d, v, **kw))
def H(name, v=0.9, **kw): return mono(orch.hit(name, v, **kw))


def whoosh(sec, lo=300, hi=2500, at=0.45, q=1.5, k=2.0):
    e = bell(sec, at, k); return svf(pink(sec), lo + (hi - lo) * e, q, 'bp') * e * 3


def tone(f, sec, tau=0.1, a=0.003, h=(1, 0.3, 0.1)):
    return sum(g * sine(f * (i + 1), sec) for i, g in enumerate(h)) * decay(sec, tau, a)


def blip(f, sec=0.05, g=1.0): return fade(sine(f, sec) * 0.6 + square(f, sec) * 0.15, 0.002, sec * 0.5) * g


def data(sec, rate=30, lo=800, hi=4000):
    """Chatter of short digital tones."""
    out = np.zeros(N(sec)); t = 0.0
    while t < sec - 0.03:
        d = U(0.4, 1.2) / rate; f = float(R().choice([lo * 2 ** (s / 12) for s in range(0, int(12 * np.log2(hi / lo)), 3)]))
        add(out, blip(f, d, U(0.3, 1)), t); t += d * U(0.8, 1.6)
    return out


def stutter(x, sec, grain=0.04):
    out = np.zeros(N(sec)); t = 0.0
    while t < sec:
        g = N(grain * U(0.5, 2)); i = int(R().integers(0, max(1, len(x) - g))); s = fade(x[i:i + g], 0.002, 0.002)
        for _ in range(int(R().integers(1, 5))):
            if t >= sec: break
            add(out, s if R().random() > 0.2 else s * 0, t); t += len(s) / SR
    return out


def sub_drop(sec=1.5, f0=90, f1=28): return sine(xramp(sec, f0, f1)) * decay(sec, sec / 3, 0.005)


def arc(sec, dens=1.0):
    """Electrical arcing."""
    g = (wander(sec, 25) > 0.1 - 0.5 * (dens - 1)).astype(float); g = lp(g, 300)
    buzz = drive(saw(100 + 20 * wander(sec, 8), None) * 0.7 + hp(noise(sec), 2000) * 2, 4)
    return hp(buzz * g, 300) * 0.5 + crackle(sec, 300 * dens, 1500, 12000)


def dtmf(d, sec=0.09):
    r = {'1': 0, '2': 0, '3': 0, '4': 1, '5': 1, '6': 1, '7': 2, '8': 2, '9': 2, '0': 3}[d]; c = {'1': 0, '4': 0, '7': 0, '3': 2, '6': 2, '9': 2}.get(d, 1)
    return fade(sine((697, 770, 852, 941)[r], sec) + sine((1209, 1336, 1477)[c], sec), 0.004, 0.006) * 0.4


def phone(x): return bp(x, 300, 3400, 3)


# ------------------------------------------------------------------ interface (E minor, the score's home key)
E5, G5, B5, E6 = 659.26, 783.99, 987.77, 1318.5


@fx('ui_move', lv=-24)
def _(i): return mix(tone(E6, 0.06, 0.012, h=(1, 0.2)), (burst(0.01, 3000, 8000, 0.002), 0, 0.5))
@fx('ui_ok', lv=-20)
def _(i): return room(mix(tone(B5, 0.2, 0.05), (tone(E6, 0.3, 0.08), 0.05)), 0.5, 0.15)
@fx('ui_back', lv=-21)
def _(i): return room(mix(tone(B5, 0.15, 0.04), (tone(E5, 0.25, 0.06), 0.05)), 0.5, 0.15)
@fx('ui_error', lv=-20)
def _(i):
    b = fade(lp(square(155.6, 0.09) + square(164.8, 0.09), 1800), 0.003, 0.02)
    return mix(b, (b, 0.12))
@fx('objective', lv=-19)
def _(i): return room(mix(*[(fm(f, 0.8, 2, 1.2 * decay(0.8, 0.1)) * decay(0.8, 0.25, 0.004), k * 0.09, 0.8) for k, f in enumerate((E5, B5, E6))]), 1.2, 0.3)
@fx('checkpoint', lv=-19)
def _(i): return room(mix(tone(329.6, 1.2, 0.4), (tone(493.9, 1.2, 0.4), 0.07, 0.8), (tone(E5, 1.2, 0.4), 0.14, 0.7), (data(0.2, 40, 1500, 4000), 0, 0.15)), 1.5, 0.3)
@fx('success', lv=-17)
def _(i):
    x = mix(*[(O('hn', m, 1.2, 0.8, att=0.05), k * 0.08) for k, m in enumerate(('E3', 'B3', 'E4', 'G#4'))], (O('vln', 'B4', 1.4, 0.7, att=0.2), 0.2), (O('vln', 'E5', 1.4, 0.7, att=0.2), 0.2),
            (H('bd', 0.7), 0.24, 0.8), (O('glock', 'E6', 1, 0.6), 0.3, 0.6))
    return room(x, 2.0, 0.3)
@fx('fail', lv=-17)
def _(i):
    x = mix(*[(O('tbn', m, 1.3, 0.8, bend=np.array([0, -0.5, -3])), 0) for m in ('E3', 'F3', 'A#2')], (sub_drop(2, 80, 30), 0, 0.5), (H('bd'), 0, 1))
    return room(x, 2.2, 0.35)
@fx('qte_ready', lv=-19)
def _(i): return room(mix(tone(E6, 0.25, 0.07, h=(1, 0.5)), (tone(E6 * 1.5, 0.3, 0.08), 0.06, 0.6), (whoosh(0.15, 2000, 6000, 0.8), 0, 0.3)), 0.6, 0.2)
@fx('qte_hit', lv=-17)
def _(i): return room(mix(thump(0.25, 180, 70, 0.06), (tone(E5, 0.5, 0.15, h=(1, 0.5, 0.3)), 0, 0.7), (tone(B5, 0.5, 0.15), 0, 0.5), (burst(0.05, 2000, 8000, 0.01), 0, 0.8)), 0.7, 0.2)
@fx('qte_miss', lv=-19)
def _(i): return mix(drive(lp(saw(xramp(0.3, 220, 110)) + saw(xramp(0.3, 233, 116)), 1500), 2) * decay(0.3, 0.12, 0.003), (thump(0.2, 120, 60, 0.05), 0, 0.6))


# ------------------------------------------------------------------ movement
def step(x, body=0.08): return mix(head(x, 0.3), (thump(0.08, 140, 80, 0.02), 0, body))


def hit1(slot, i): return gate(S(slot, i, 0.008))


@fx('step', 5, -22)
def _(i): return mix(step(hit1('step_concrete', i)), (B(233 + i), 0, 0.4))
@fx('step_run', 5, -20)
def _(i): return mix(step(B((850, 865, 866, 833, 835)[i]), 0.2), (hit1('step_concrete', i), 0, 0.5))
@fx('step_wood', 5, -22)
def _(i): return step(mix(hit1('step_wood', i), (B(248 + i), 0, 0.5)))
@fx('step_metal', 5, -22)
def _(i): return mix(step(eq(hit1('step_metal', i), 'peak', 2500, 4), 0.05), (head(semis(B(308 + i), -2), 0.3), 0, 0.3))
@fx('step_tile', 5, -22)
def _(i): return step(eq(hp(hit1('step_tile', i), 150), 'peak', 3000, 3))
@fx('step_carpet', 5, -25)
def _(i): return step(lp(mix(B(228 + i), (B(333 + i), 0, 0.5)), 2500), 0.15)
@fx('step_dirt', 5, -23)
def _(i): return step(mix(B(238 + i), (head(B((844, 841, 851, 852, 853)[i]), 0.3), 0, 0.7)))
@fx('step_water', 4, -22)
def _(i): return mix(head(S('step_water', i, 0.02), 0.4), (head(semis(B(1711), i - 2), 0.35), 0, 0.6))
@fx('step_wet', 5, -22)
def _(i): return mix(step(hit1('step_concrete', i)), (head(hp(semis(B(1711), 3 + i), 1200), 0.2), 0.01, 0.35))
@fx('step_glass', 4, -23)
def _(i): return mix(step(B(233 + i)), (head(cut(B(1083), i * 0.12), 0.25), 0, 0.5), (B(268 + i), 0, 0.3))


@fx('land', 3, -18)
def _(i): return mix(B(328 + i), (B(850 if i else 865), 0, 0.7), (B(866), 0.04, 0.5), (B(1230 + (0, 4, 16)[i]), 0, 0.3))
@fx('land_metal', 2, -18)
def _(i): return mix(B(303 + i * 2), (thump(0.2, 120, 60, 0.05), 0, 0.6), (B(858 + i * 2), 0, 0.6))
@fx('land_wood', 2, -18)
def _(i): return mix(B(343 + i), (B(298 + i), 0.02, 0.6), (thump(0.2, 120, 60, 0.05), 0, 0.5))
@fx('land_hard', 2, -14)
def _(i): return mix(thump(0.7, 110, 38, 0.18), (B(318 + i), 0, 0.9), (B(1292), 0.01, 0.6), (head(B(1084 + 2 * i), 0.9), 0.05, 0.4), (H('bd'), 0, 1.5))
@fx('jump', 3, -22)
def _(i): return mix(B((1230, 1234, 1246)[i]), (whoosh(0.25, 300, 1200), 0, 0.4), (B(850), 0, 0.3))
@fx('cloth', 4, -23)
def _(i): return head(B((1247, 1677, 1679, 1687)[i]), 0.6)
@fx('roll', 2, -20)
def _(i): return mix(B(1680 + i), (B(329 + i), 0.05, 0.7), (B(334 + i), 0.3, 0.6), (whoosh(0.5, 200, 900), 0, 0.4))
@fx('body_fall', 3, -16)
def _(i): return mix(head(S('body_fall', i, 0.03), 1.0), (thump(0.3, 100, 45, 0.08), 0, 0.35), (B(330 + i), 0.12, 0.4), (B(1230), 0.05, 0.3))


# ------------------------------------------------------------------ melee
@fx('whoosh', 5, -20)
def _(i): return mix(B((1239, 1248, 1244, 988, 1233)[i]), (whoosh(0.22 + 0.03 * i, 500, 2600 + 200 * i), 0, 0.5))
@fx('whoosh_heavy', 4, -17)
def _(i): return mix(semis(B((1231, 1238, 1245, 990)[i]), -3), (whoosh(0.4, 150, 1300, 0.5, 1.2), 0, 0.8))


def smack(i, w=1.0):
    return mix((burst(0.06, 1200, 6000, 0.012), 0, 1.2), (thump(0.2, 170 + 10 * i, 70, 0.05 * w, 0.015), 0, w))


@fx('punch', 5, -15)
def _(i): return drive(mix(B(323 + i), (smack(i, 0.8), 0, 0.6), (head(B((1041, 1271, 1040, 1265, 1041)[i]), 0.3), 0, 0.5)), 1.5)
@fx('punch_heavy', 4, -12)
def _(i): return drive(mix(B(318 + i), (smack(i, 1.4), 0, 0.9), (thump(0.5, 120, 40, 0.12), 0, 0.8), (head(B(1271), 0.4), 0, 0.5), (burst(0.15, 400, 3000, 0.03), 0, 0.8)), 2)
@fx('kick', 4, -15)
def _(i): return drive(mix(semis(B(324 + i % 4), -2), (B(328 + i), 0, 0.6), (smack(i + 2, 1.1), 0, 0.7), (B(1687), 0, 0.25)), 1.5)
@fx('kick_heavy', 3, -12)
def _(i): return drive(mix(semis(B(319 + i), -2), (thump(0.6, 130, 36, 0.15), 0, 1.0), (smack(i, 1.5), 0, 0.8), (B(330), 0, 0.6), (head(B(1045), 0.6), 0, 0.35)), 2)
@fx('block', 4, -17)
def _(i): return mix(B(333 + i), (head(lp(B(323 + i), 1800), 0.2), 0, 0.8), (burst(0.04, 800, 3500, 0.01), 0, 0.8), (B(369 + i), 0, 0.3))
@fx('parry', 3, -15)
def _(i): return room(mix(B(323 + i), (burst(0.05, 2000, 9000, 0.01), 0, 1.2), (modal(0.5, [1180 + 60 * i, 1730, 2650, 3900], [.15, .1, .08, .05]), 0, 0.18), (whoosh(0.15, 1500, 5000, 0.3), 0, 0.5), (thump(0.2, 200, 80, 0.04), 0, 0.7)), 0.6, 0.2)
@fx('bone', 3, -16)
def _(i): return mix(head(B((762, 763, 1738)[i]), 0.35), *[(burst(0.03, 900, 5000, 0.006), k * U(0.015, 0.04), U(0.6, 1.4)) for k in range(5)], (thump(0.15, 150, 70, 0.03), 0, 0.6))
@fx('grunt', 5, -19)
def _(i): return head(hp(S('grunt', i), 90), 0.6, 0.1)
@fx('hurt', 5, -18)
def _(i): return head(hp(S('hurt', i), 90), 0.7, 0.12)
@fx('grunt_f', 4, -19)
def _(i): return head(semis(hp(S('grunt_f', i), 120), -1.5), 0.6, 0.1)
@fx('hurt_f', 4, -18)
def _(i): return head(semis(hp(S('hurt_f', i), 120), -1.5), 0.75, 0.15)
@fx('ko', 2, -12)
def _(i): return room(mix(drive(mix(B(320 + i), (thump(0.9, 140, 32, 0.25), 0, 1.2), (smack(i, 1.5), 0, 1)), 2.2), (head(H('gong'), 1.5), 0, 0.8), (head(semis(H('crash'), -7), 1.5), 0, 0.8), (sub_drop(1.2), 0, 0.5)), 1.4, 0.25)


# ------------------------------------------------------------------ guns
def shot(slot, i, sec, body=(160, 55, 0.08), w=0.6, crack=0.6, tail=0.15, rt=0.9, low=0):
    x = head(S(slot, i, 0.004), sec, sec * 0.5)
    if low: x = semis(x, low)
    y = mix(x, (thump(0.4, body[0], body[1], body[2], 0.012), 0, w), (burst(0.03, 2500, 10000, 0.006), 0, crack), (burst(0.3, 150, 1200, body[2]), 0, w))
    return room(drive(norm(y), 1.8), rt, tail)


@fx('pistol', 4, -13)
def _(i): return shot('pistol', i, 0.6)
@fx('deagle', 3, -11)
def _(i): return shot('deagle', i, 0.9, (140, 42, 0.14), 1.0, 0.8, 0.22, 1.4, -1.5)
@fx('smg', 4, -14)
def _(i): return shot('smg', i, 0.28, (190, 70, 0.05), 0.5, 0.6, 0.1, 0.6, 1.5)
@fx('rifle', 4, -12)
def _(i): return shot('rifle', i, 0.5, (170, 50, 0.09), 0.8, 1.0, 0.15, 1.0)
@fx('shotgun', 3, -11)
def _(i): return shot('shotgun', i, 1.1, (130, 38, 0.18), 1.1, 0.7, 0.25, 1.6, -1)
@fx('minigun', 3, -13)
def _(i):
    """A short burst: callers fire this once per four rounds, 0.13 to 0.2 s apart."""
    s = head(S('rifle', i, 0.004), 0.12, 0.08)
    one = mix(s, (thump(0.1, 160, 60, 0.03, 0.01), 0, 0.8), (burst(0.08, 300, 4000, 0.02), 0, 0.8))
    return fade(drive(norm(mix(*[(one, k * 0.03, U(0.8, 1)) for k in range(6)], (lp(saw(33, 0.2), 600) * 0.3, 0, 1))), 2.5), 0.001, 0.08)
@fx('minigun_spin', 1, -18)
def _(i):
    t = 0.9; f = xramp(t, 15, 110)
    return fade((bp(saw(f), 200, 3000) * 0.6 + sine(f * 12) * 0.15 + bp(noise(t), 1000, 4000) * (0.5 + 0.5 * sine(f))) * ramp(t, 0.3, 1), 0.01, 0.25)
@fx('dry_fire', 2, -20)
def _(i): return mix(head(B(1019), 0.15), (modal(0.05, [2800 + 300 * i, 4100], [.01, .008]), 0, 0.3))
@fx('reload', 2, -18)
def _(i): return head(B((1017, 1020)[i]), 1.5, 0.1)
@fx('cock', 3, -18)
def _(i): return mix(head(B((1021, 1005, 1012)[i]), 0.45, 0.08), (modal(0.08, [2200, 3400, 5100], [.02, .015, .01]), 0.0, 0.15))
@fx('shell', 5, -22)
def _(i): return hp(head(hit1('shell', i), 0.6, 0.15), 1500)
@fx('bullets_drop', 1, -17)
def _(i):
    h = [hit1('shell', k) for k in range(5)]; return mix(*[(semis(h[k % len(h)], U(-2, 2)), U(0, 0.5) ** 1.5, U(0.4, 1)) for k in range(14)])
@fx('ricochet', 4, -18)
def _(i):
    t = U(0.4, 0.7); f = xramp(t, U(3500, 5000), U(900, 1600)) * (1 + 0.03 * lfo(t, U(25, 45)))
    return mix((sine(f) * 0.5 + svf(noise(t), f, 12, 'bp') * 2) * decay(t, t / 3, 0.004), (burst(0.03, 2000, 9000, 0.006), 0, 1.5), (head(B(283 + i), 0.1), 0, 0.4))
@fx('bullet_by', 4, -17)
def _(i):
    t = 0.28 + 0.04 * i; e = bell(t, 0.4, 3)
    z = svf(noise(t), xramp(t, 6000, 1200), 3, 'bp') * e * 3
    return mix(z, (burst(0.015, 3000, 12000, 0.003), t * 0.38, 1.5), (head(B(1048), 0.4), 0, 0.3))
@fx('bullet_slow', 4, -14)
def _(i):
    """A round crawling past: pressure wave, doppler drone, tearing air and a rippling wake."""
    t = 2.2 + 0.2 * i; at = 0.45; e = bell(t, at, 2.5)
    f0 = 150 + 25 * i; dop = f0 * (1.25 - 0.6 / (1 + np.exp(-(np.linspace(0, 1, N(t)) - at) * 14)))
    drone = drive(sum(saw(dop * k) * g for k, g in ((1, 1), (1.007, .8), (0.5, .8), (2.01, .3))), 2)
    drone = svf(drone, 200 + 2500 * e, 2) * e
    flut = 0.6 + 0.4 * sine(xramp(t, 38, 14))
    air = svf(pink(t), 300 + 3500 * e, 1.5, 'bp') * e * flut * 3
    rip = sum(sine(dop * k * (1 + 0.01 * lfo(t, 6 + k))) for k in (4, 6.02, 9.1)) * bell(t, 0.6, 2) * (0.5 + 0.5 * sine(11, t)) * 0.12
    tear = crackle(t, 120, 800, 5000) * e
    return room(mix((drone, 0, 0.5), (air, 0, 1), (rip, 0, 1), (tear, 0, 0.5), (sine(dop * 0.5) * e, 0, 0.8), (head(speed(S('pistol', i, 0.004), 0.25), 1.5), t * at - 0.1, 0.25)), 1.8, 0.3)


@fx('impact_concrete', 5, -18)
def _(i): return mix((burst(0.08, 700, 7000, 0.015), 0, 1.5), (head(B(293 + i), 0.25), 0, 0.6), (crackle(0.3, 80, 1500, 6000) * decay(0.3, 0.1), 0.02, 0.6), (thump(0.08, 200, 90, 0.02), 0, 0.5))
@fx('impact_metal', 5, -18)
def _(i): return mix(head(B((278, 279, 281, 1371, 1372)[i]), 0.4), (modal(0.4, [f * U(0.9, 1.1) for f in (1900, 2870, 4130, 5600)], [.12, .09, .07, .05]), 0, 0.25), (burst(0.02, 3000, 10000, 0.004), 0, 1))
@fx('impact_wood', 4, -18)
def _(i): return mix(head(B(353 + i), 0.25), (head(B((1761, 1666, 368, 762)[i]), 0.2), 0, 0.6), (burst(0.04, 1000, 5000, 0.008), 0, 1))
@fx('impact_glass', 4, -18)
def _(i): return mix(head(B(263 + i), 0.35), (crackle(0.25, 150, 3000, 11000) * decay(0.25, 0.07), 0, 1), (burst(0.02, 4000, 12000, 0.004), 0, 1))
@fx('impact_flesh', 4, -18)
def _(i): return mix(lp(B(323 + i), 2500), (thump(0.15, 160, 70, 0.035), 0, 0.8), (head(B(1265), 0.15), 0, 0.5), (burst(0.05, 500, 2500, 0.012), 0, 1))


# ------------------------------------------------------------------ destruction
@fx('glass_break', 4, -14)
def _(i):
    x = B(910 + i) if i < 2 else S('glass_break', i - 2, 0.01)
    tink = mix(*[(modal(0.15, [U(3000, 8000), U(5000, 11000)], [.04, .03]), U(0.1, 1.0), U(0.02, 0.1)) for _ in range(18)])
    return mix(head(x, 1.8, 0.5), (tink, 0, 1), (crackle(0.8, 400, 2500, 12000) * decay(0.8, 0.2), 0, 0.6))
@fx('wall_break', 3, -13)
def _(i): return mix((thump(0.6, 120, 40, 0.15), 0, 0.5), (B(1292), 0, 1), (head(B(293 + i), 0.6), 0, 0.8), (head(B((1084, 1086, 757)[i]), 1.6, 0.6), 0.05, 1.4), (burst(0.5, 200, 3000, 0.1), 0, 1.2), (crackle(1.2, 100, 500, 4000) * decay(1.2, 0.4), 0, 0.8))
@fx('wood_break', 3, -14)
def _(i): return mix(B(343 + i), (head(S('wood_break', i, 0.01), 1.0), 0, 0.9), (B(1268), 0.02, 0.6), *[(head(B(762 + k % 2), 0.3), 0.03 + k * U(0.04, 0.09), 0.6) for k in range(4)], (B(298 + i), 0.25, 0.4))
@fx('debris', 3, -18)
def _(i): return mix(head(B((1084, 1086, 757)[i]), 1.8, 0.7), (crackle(1.5, 60, 600, 5000) * decay(1.5, 0.5), 0, 0.5))


def blast(i, sec, big=False):
    x = head(S('explosion_big' if big else 'explosion', i, 0.01), sec, sec * 0.5)
    body = lp(brown(sec), 500) * decay(sec, sec / 4, 0.004) * 3
    roar = svf(pink(sec), xramp(sec, 6000, 150), 0.8) * decay(sec, sec / 5, 0.002) * 2
    y = mix((norm(x), 0, 1), (thump(sec, 100, 30, sec / 5, 0.05), 0, 1.0), (body, 0, 0.6), (roar, 0, 0.6), (crackle(sec, 80, 500, 5000) * decay(sec, sec / 3), 0.1, 0.4))
    if big: y = mix(y, (head(speed(S('explosion', i + 1, 0.01), 0.7), sec), 0.12, 0.7), (head(B(1084), 3), 0.4, 0.3), (sub_drop(sec, 70, 25), 0, 0.6))
    return room(drive(norm(y), 2.2), 2.0 if big else 1.4, 0.25)


@fx('explosion', 3, -11)
def _(i): return blast(i, 2.6)
@fx('explosion_big', 2, -10)
def _(i): return blast(i, 4.5, True)
@fx('rumble', 2, -15)
def _(i):
    t = 3.5; return mix(lp(brown(t), 180, 4) * bell(t, 0.3, 1.2) * (0.7 + 0.3 * wander(t, 6)) * 3, (lp(head(B((1744, 1703)[i]), t), 600), 0, 0.7))


# ------------------------------------------------------------------ time and cinema
def warped(x, a, b, sec): return speed(x, xramp(sec, a, b))


@fx('slow_in', 1, -14)
def _(i):
    t = 1.6; src = mix(H('crash'), (H('gong'), 0, 1), (pink(3) * 0.5, 0, 1), (sum(saw(f, 3) for f in (110, 164.8, 220.5)) * 0.3, 0, 1))
    y = svf(fit(warped(src, 1.6, 0.25, t), t), xramp(t, 9000, 180), 1.5) * decay(t, 0.7, 0.01)
    return room(mix(norm(y), (sub_drop(t, 120, 30), 0, 0.8), (whoosh(0.8, 200, 3000, 0.15), 0, 0.6), (thump(0.5, 90, 40, 0.15), 0.05, 0.7)), 2.0, 0.3)
@fx('slow_out', 1, -15)
def _(i):
    t = 0.9; src = mix(sum(saw(f, 3) for f in (110, 164.8, 220.5)) * 0.3, pink(3))
    y = svf(fit(warped(src, 0.3, 1.8, t), t), xramp(t, 200, 9000), 1.5) * ramp(t, 0.1, 1, 2)
    return room(mix(fade(norm(y), 0.01, 0.03), (rev(head(H('crash'), 0.9)), 0, 1.5), (thump(0.4, 150, 50, 0.1), t - 0.02, 0.9), (burst(0.2, 1000, 8000, 0.05), t - 0.02, 0.6)), 1.0, 0.25)
@fx('heartbeat', 1, -16)
def _(i):
    b = lambda f, g: lp(drive(thump(0.25, f, 42, 0.06, 0.02) * 1.5, 2), 220) * g
    return mix(b(75, 1), (b(68, 0.75), 0.26))
@fx('breath', 3, -21)
def _(i): return fade(hp(RAW('breath', i), 150), 0.06, 0.25)
@fx('sting', 3, -14)
def _(i):
    r = (52, 53, 50)[i]
    x = mix(*[(O('tbn' if s < 6 else 'hn', r + s - (12 if s < 6 else 0), 1.0, 1.0), 0, 1) for s in (0, 1, 6, 7, 11)], *[(O('vln_t', r + 24 + s, 1.4, 0.9), 0, 0.8) for s in (0, 1, 6)],
            (H('bd'), 0, 1.5), (head(H('crash'), 2), 0, 1), (thump(1, 100, 35, 0.3), 0, 0.4), (O('pno', r - 24, 2, 1.0), 0, 1.5))
    return room(x, 2.4, 0.35)
@fx('boom_low', 2, -12)
def _(i): return room(mix(drive(thump(2.5, 90 - 10 * i, 30, 0.7, 0.06), 1.8), (H('bd', pitch=-4 - 2 * i), 0, 2), (lp(brown(2.5), 300) * decay(2.5, 0.6), 0, 1.5), (head(speed(H('gong'), 0.6), 2.5), 0, 0.8)), 2.5, 0.3)
@fx('riser', 2, -16)
def _(i):
    t = 2.1; e = ramp(t, 0, 1, 2.5)
    x = svf(pink(t), xramp(t, 200, 7000), 2.5, 'bp') * 2 + sum(svf(saw(xramp(t, f, f * 4)), xramp(t, 300, 6000), 1) for f in (82.4, 82.9, 123.5)) * 0.25
    return fade(mix(x * e * (0.75 + 0.25 * sine(xramp(t, 4, 30))), (rev(head(H('crash'), t)), 0, 2)), 0.05, 0.03)
@fx('whoosh_cine', 2, -15)
def _(i): return room(mix(whoosh(1.4, 120, 2500 + 800 * i, 0.55, 1.0, 2.5), (whoosh(1.4, 800, 6000, 0.55, 2, 4), 0, 0.3), (sine(xramp(1.4, 50, 90)) * bell(1.4, 0.55), 0, 0.5), (head(B(1252), 1.6), 0, 0.4 if i else 0.0)), 1.5, 0.25)


# ------------------------------------------------------------------ phones and machines
def ring(sec, f1=1180, f2=1480, rate=20):
    """Electromechanical bell: a clapper striking two gongs."""
    g = [modal(0.5, [f, f * 2.71, f * 1.51, f * 4.1], [.25, .12, .15, .05], [1, .5, .3, .2]) for f in (f1, f2)]
    out = np.zeros(N(sec + 0.5))
    for k in range(int(sec * rate)): add(out, g[k % 2], k / rate, U(0.8, 1))
    return out


@fx('phone_ring', 1, -15)
def _(i):
    r = S('phone_ring', 0, 0.01)
    return mix(fade(cut(norm(r), 0, 1.35), 0.003, 0.15), (head(norm(ring(1.2)), 1.4, 0.2), 0, 0.35))
@fx('cell_ring', 1, -17)
def _(i):
    """A late-90s handset trill."""
    out = np.zeros(N(1.3))
    for g in (0, 0.6):
        for k in range(10): add(out, fade(square(2093 if k % 2 else 2637, 0.04, 0.3), 0.002, 0.004), g + k * 0.04)
    return bp(out, 800, 6000)
@fx('phone_pickup', 1, -18)
def _(i): return mix(head(S('phone_pickup'), 0.6, 0.1), (phone(noise(0.15)) * decay(0.15, 0.05), 0.12, 0.3))
@fx('phone_hangup', 1, -18)
def _(i): return mix(head(S('phone_hangup'), 0.6, 0.1), (thump(0.1, 180, 90, 0.02), 0, 0.4))
@fx('dial', 1, -19)
def _(i): return phone(mix(*[(dtmf(d, 0.07), k * 0.11) for k, d in enumerate('5550142')]))
@fx('radio_click', 1, -24)
def _(i): return mix(phone(noise(0.07)) * decay(0.07, 0.02, 0.002), (burst(0.01, 1000, 4000, 0.002), 0, 1))


def modem(sec=3.2):
    """Handshake of a dial-up modem, condensed."""
    ans = sine(2100, 0.6) * np.sign(np.sin(2 * np.pi * 1.1 * T(0.6)) + 0.01)
    fsk = lambda d, a, b: sine(np.repeat(R().choice([a, b], int(d * 300) + 1), N(1 / 300))[:N(d)])
    bong = sum(sine(f, 0.35) for f in (1200, 1600, 2000, 2400)) * decay(0.35, 0.12, 0.005) * 0.4
    scr = bp(np.repeat(R().choice([-1., 1.], N(1.4)), 18)[:N(1.4)], 500, 3200) * (0.7 + 0.3 * square(37, 1.4))
    return phone(fade(mix((ans, 0, 0.5), (fsk(0.5, 980, 1180), 0.6, 0.5), (fsk(0.5, 1650, 1850), 0.75, 0.4), (bong, 1.25), (bong, 1.5), (scr * ramp(1.4, 0.6, 1), 1.8, 0.8)), 0.01, 0.2))[:N(sec)]


@fx('modem', 1, -19)
def _(i): return modem()
@fx('typing', 3, -21)
def _(i): return fade(cut(trim(cut(S('typing', i), 0.5), -20), 0, 1.6), 0.005, 0.1)
@fx('beep', 1, -21)
def _(i): return fade(sine(1760, 0.12) + 0.2 * sine(3520, 0.12), 0.004, 0.03)
@fx('click', 3, -21)
def _(i): return head(B((1205, 1207, 966)[i]), 0.15, 0.04)
@fx('glitch', 4, -17)
def _(i):
    t = 0.5 + 0.15 * i; src = mix(data(1, 25, 300, 3000), (crush(saw(110, 1), 4, 20), 0, 0.4), (noise(1), 0, 0.5), (fm(400, 1, 1.41, 5), 0, 0.4))
    return fade(crush(stutter(src, t, 0.03 + 0.01 * i), 6, 3 + i * 2), 0.002, 0.02)
@fx('code', 2, -20)
def _(i):
    t = 1.6; x = mix(*[(fm(float(R().choice([1318.5, 1568, 1975.5, 2637, 3136, 3951])), 0.3, 2, 1) * decay(0.3, 0.06, 0.002), U(0, t - 0.3), U(0.2, 1)) for _ in range(40)])
    return room(mix(x, (data(t, 50, 2000, 6000), 0, 0.2)), 1.2, 0.35)
@fx('download', 1, -18)
def _(i):
    t = 1.5; return room(mix(data(t, 45, 600, 5000) * ramp(t, 0.4, 1), (svf(saw(xramp(t, 100, 800)), xramp(t, 400, 5000), 3) * ramp(t, 0.2, 1), 0, 0.3), (tone(E6, 0.4, 0.1), t, 0.6)), 0.8, 0.2)


def warp(sec, up=True):
    a, b = (60, 2400) if up else (2400, 60); e = ramp(sec, 0.05, 1, 2) if up else ramp(sec, 1, 0, 0.6)
    sh = sum(sine(xramp(sec, a * k, b * k) * (1 + 0.02 * lfo(sec, 7 + k))) / k for k in (1, 1.5, 2, 3.01))
    return (sh * 0.4 + svf(pink(sec), xramp(sec, a * 3, b * 3), 3, 'bp') * 2) * e * (0.7 + 0.3 * sine(xramp(sec, 8, 60) if up else xramp(sec, 60, 8)))


@fx('jack_in', 1, -14)
def _(i):
    """Jack seats, line handshake, then the rush down the wire."""
    k = 1.1   # scenes white out about a second after the call
    return room(mix((B(1021), 0, 0.8), (modal(0.3, [900, 2300, 3700], [.08, .05, .03]), 0, 0.3), (fade(cut(modem(), 1.25, 2.3), 0.01, 0.1), 0.05, 0.6), (warp(1.0), 0.1, 1),
                    (thump(1.2, 120, 30, 0.35), k, 1.2), (burst(0.8, 500, 9000, 0.15), k, 0.8), (data(0.8, 60, 1500, 6000) * decay(0.8, 0.3), k, 0.3),
                    (fade(fit(cut(modem(), 2.0), 0.8), 0.01, 0.1) * decay(0.8, 0.3), k, 0.3)), 1.8, 0.3)
@fx('jack_out', 1, -15)
def _(i): return room(mix((burst(0.3, 500, 9000, 0.06), 0, 0.8), (warp(1.4, False), 0, 1), (thump(0.6, 100, 35, 0.15), 0, 0.8), (fit(cut(modem(), 2), 0.6) * decay(0.6, 0.2), 0.1, 0.4), (B(1019), 1.2, 0.6)), 1.5, 0.3)
@fx('morph', 2, -16)
def _(i):
    t = 1.3; e = bell(t, 0.5, 1.5); f = 180 * 2 ** (wander(t, 9) * 1.2)
    v = sum(svf(saw(f * k), 600 + 500 * wander(t, 12) + j * 700, 6, 'bp') for j, k in enumerate((1, 1.01, 1.5)))
    return room(mix(v * e, (stutter(data(1, 40, 400, 3000), t, 0.025) * e, 0, 0.25), (whoosh(t, 200, 2000, 0.5), 0, 0.6), (head(B(1539), 0.8), 0.2, 0.4)), 1.0, 0.25)
@fx('freeze', 1, -15)
def _(i):
    src = mix(H('crash'), (sum(saw(f, 2) for f in (220, 277, 330)) * 0.3, 0, 1), pink(2))
    y = fade(fit(warped(src, 1.2, 0.05, 0.7), 0.7), 0.002, 0.1)
    glass = sum(sine(f, 2.0) * (0.6 + 0.4 * lfo(2.0, 3 + k)) for k, f in enumerate((2637, 3951, 5274))) * decay(2.0, 0.6, 0.05) * 0.1
    return room(mix(norm(y), (glass, 0.5), (thump(0.8, 80, 30, 0.25), 0.6, 0.8)), 2.2, 0.35)
@fx('spoon', 1, -19)
def _(i):
    t = 1.8; f = 1400 * 2 ** (pts(t, (0, 0), (0.5, -7), (1, -3)) / 12 + 0.01 * lfo(t, 5))
    return room(sum(sine(f * k) * g for k, g in ((1, 1), (2.76, .5), (5.4, .2), (1.004, .7))) * bell(t, 0.3, 1.5), 2.0, 0.4)
@fx('mirror', 1, -16)
def _(i):
    t = 3.0; e = bell(t, 0.5, 1.5)
    x = sum(fm(f * (1 + 0.01 * wander(t, 2)), t, 1.5 + k * 0.37, 2 * e) for k, f in enumerate((110, 164.8, 220, 329.6, 440)))
    return room(mix(svf(x, 300 + 3000 * e, 2) * e * 0.3, (speed(B(1539), 0.5), 0.5, 0.5), (whoosh(t, 100, 1200, 0.5, 3), 0, 0.8)), 2.5, 0.4)


# ------------------------------------------------------------------ doors and places
@fx('door_open', 3, -18)
def _(i): return head(S('door_open', i, 0.12), 1.2, 0.3)
@fx('door_close', 3, -17)
def _(i): return mix(head(S('door_close', i, 0.05), 0.9, 0.2), (thump(0.15, 120, 60, 0.04), 0.05, 0.3))
@fx('door_kick', 2, -12)
def _(i): return drive(mix(B(343 + i), (head(B((868, 1274)[i]), 1.0), 0, 1), (thump(0.5, 120, 40, 0.12), 0, 1), (head(S('wood_break', i, 0.01), 0.6), 0.02, 0.6), (B(762), 0.03, 0.5)), 1.6)
@fx('knock', 2, -17)
def _(i): return head(B((877, 878)[i]), 1.0, 0.1)
@fx('lock', 2, -19)
def _(i): return head(B((1892, 1896)[i]), 0.5, 0.1)
@fx('lever', 1, -17)
def _(i): return mix(B(900), (B(405), 0.15, 0.8), (thump(0.2, 140, 60, 0.05), 0.15, 0.6))
@fx('elevator_ding', 1, -18)
def _(i): return room(mix(modal(1.8, [1318.5, 2637, 3640, 5274], [.7, .4, .25, .1], [1, .4, .2, .1]), (modal(1.8, [1046.5, 2093, 2888], [.8, .4, .25], [1, .4, .2]), 0.4)), 1.2, 0.2)
@fx('metal_detector', 1, -18)
def _(i):
    b = fade(lp(square(1250, 0.16) + square(1875, 0.16) * 0.5, 5000), 0.004, 0.01); return mix(*[(b, k * 0.24) for k in range(4)])
@fx('alarm', 1, -17)
def _(i):
    t = 2.4; f = np.where((T(t) % 0.8) < 0.4, 620, 830) * 1.0
    x = lp(drive(square(f, None, 0.4) + saw(f * 1.005), 2), 3500) * (0.8 + 0.2 * ((T(t) % 0.4) < 0.36))
    return room(fade(x, 0.01, 0.1), 1.2, 0.25)
@fx('thunder', 3, -13)
def _(i):
    x = S('thunder', i); e = dsp.env_db(x, 0.05); a = max(0, np.argmax(e) * 0.05 - 0.3)
    return mix(fade(cut(x, a, a + 5), 0.02, 2), (lp(brown(4), 200) * decay(4, 1.2, 0.05), 0, 1.5))


# ------------------------------------------------------------------ the real world
@fx('emp', 1, -11)
def _(i):
    """Charge, discharge crack, a vast falling wave, then everything spins down."""
    c = 0.25; t = 4.0
    charge = (svf(saw(xramp(c, 80, 1600)), xramp(c, 300, 8000), 3) * 0.4 + sine(xramp(c, 400, 5000)) * 0.2) * ramp(c, 0, 1, 2)
    wave = drive(sum(saw(xramp(t, f, f / 12)) for f in (400, 403, 601, 800)), 3)
    wave = svf(wave, xramp(t, 8000, 60), 2.5) * decay(t, 1.2, 0.003)
    down = sum(sine(xramp(3, f, 20)) for f in (220, 331, 440)) * decay(3, 1.0, 0.2) * 0.3
    return room(mix((charge, 0, 0.6), (burst(0.4, 1000, 14000, 0.06), c, 2), (arc(1.5) * decay(1.5, 0.4), c, 0.8), (wave, c, 0.5), (thump(3, 110, 25, 0.9, 0.08), c, 1.4),
                    (svf(pink(t), xramp(t, 6000, 80), 1) * decay(t, 1.0), c, 1.5), (down, c + 0.5, 1), (head(B(1134), 1.3), c, 0.4)), 2.5, 0.3)
@fx('zap', 3, -16)
def _(i):
    t = 0.5 + 0.2 * i; return mix(arc(t, 1.3) * decay(t, t / 2, 0.002), (head(B(1414), t), 0, 0.5), (sine(xramp(0.15, 3000, 200)) * decay(0.15, 0.05), 0, 0.4))
@fx('lightning_rifle', 2, -12)
def _(i): return room(mix(arc(0.9, 1.6) * decay(0.9, 0.3, 0.001), (fm(xramp(0.6, 2400, 60), None, 1.41, 6 * decay(0.6, 0.2)) * decay(0.6, 0.2), 0, 0.7), (thump(0.8, 160, 35, 0.2), 0, 1.2), (burst(0.3, 1500, 12000, 0.05), 0, 1.5)), 1.5, 0.3)


def shriek(t, f0, f1):
    """Machine-creature scream: inharmonic FM cluster, ring modulation, chittering."""
    c = pts(t, (0, f0), (0.15, f1), (0.6, f1 * 0.92), (1, f0 * 0.8)) * (1 + 0.04 * wander(t, 30) + 0.015 * lfo(t, 31))
    x = sum(fm(c * k, None, r, 3 + 2 * wander(t, 10)) * g for k, r, g in ((1, 1.41, 1), (1.06, 2.73, .7), (1.498, 0.51, .6), (2.13, 3.31, .35), (0.5, 1.93, .5)))
    x = x * (0.6 + 0.4 * sine(c * 0.37))
    x = drive(x * 0.5, 3)
    form = svf(x, 1800 + 1200 * wander(t, 6), 3, 'bp') + svf(x, 3800 + 800 * wander(t, 8), 4, 'bp') * 0.7
    chit = bp(crackle(t, 200, 2000, 9000), 2000, 9000) * (sine(23 + 5 * wander(t, 3)) > 0)
    hiss = svf(noise(t), c * 3, 8, 'bp') * 2
    return (form + x * 0.15 + chit * 0.8 + hiss) * adsr(t, 0.04, 0.3, 0.8, t * 0.4)


@fx('sentinel', 3, -13)
def _(i):
    t = 2.2 + 0.3 * i; rec = speed(fade(loudest(S('shriek', i), 2.0), 0.05, 0.5), 0.8 + 0.1 * i)
    rec = fit(rec, t) * (0.5 + 0.5 * sine(170 + 40 * i, t))
    return room(mix((norm(shriek(t, 500 + 80 * i, 1100 + 150 * i)), 0, 1), (norm(rec), 0, 0.5), (norm(shriek(t, 260, 420 + 30 * i)), 0.05, 0.4), (lp(drive(saw(55, t), 3), 300) * bell(t, 0.3), 0, 0.3)), 2.4, 0.35)
@fx('sentinel_attack', 2, -13)
def _(i):
    t = 1.1
    return room(mix((norm(shriek(t, 700, 1700 + 200 * i)), 0, 1), (whoosh(0.6, 300, 4000, 0.7), 0, 0.8), *[(head(B(278 + k), 0.2), 0.45 + k * 0.05, 0.6) for k in range(4)],
                    (thump(0.5, 140, 40, 0.12), 0.5, 1), (arc(0.5) * decay(0.5, 0.2), 0.5, 0.5)), 1.5, 0.3)
@fx('laser_cut', 1, -16)
def _(i):
    t = 2.5; e = adsr(t, 0.1, 0.2, 0.9, 0.3)
    return mix(fit(head(cut(B(1413), 0.5), t), t) * e, (drive(saw(120, t) + sine(2400 + 100 * wander(t, 5), None) * 0.3, 2) * e, 0, 0.15), (hp(noise(t), 3000) * e * (0.6 + 0.4 * wander(t, 20)), 0, 0.8), (crackle(t, 400, 2000, 10000) * e, 0, 1))
@fx('servo', 3, -19)
def _(i):
    t = 0.5 + 0.15 * i; f = pts(t, (0, 300), (0.3, 700 + 100 * i), (0.8, 650 + 100 * i), (1, 250))
    return mix(bp(saw(f) + square(f * 2.5) * 0.3, 400, 4000) * adsr(t, 0.03, 0.1, 0.8, 0.08) * 0.4, (head(B(1427), t), 0, 0.7), (B(1895), t - 0.05, 0.4))
@fx('splash', 3, -16)
def _(i): return head(B((734, 705, 1293)[i]), 1.6, 0.5)
@fx('goo', 3, -18)
def _(i): return mix(head(S('goo', i, 0.08), 0.9, 0.2), (head(B((1539, 799, 102)[i]), 0.8), 0, 0.5))
@fx('gulp', 2, -20)
def _(i): return head(S(f'b{(1646, 1644)[i]}', 0, 0.1), 0.6, 0.1)
@fx('glass_clink', 3, -20)
def _(i): return head(S(f'b{(915, 913, 914)[i]}', 0, 0.01), 0.8, 0.3)
@fx('cable_snap', 2, -14)
def _(i):
    t = 1.0; tw = sum(sine(xramp(t, f, f * 0.4) * (1 + 0.05 * lfo(t, 18))) for f in (300 + 50 * i, 607, 911)) * decay(t, 0.25)
    return room(mix((burst(0.05, 1500, 10000, 0.01), 0, 2), (tw, 0, 0.4), (whoosh(0.4, 500, 4000, 0.2), 0.02, 0.8), (thump(0.3, 150, 50, 0.07), 0, 0.8), (head(B(1549), 0.5), 0.1, 0.5)), 1.0, 0.2)
@fx('takeoff', 1, -11)
def _(i):
    t = 3.5
    return room(mix((thump(2.5, 120, 28, 0.7, 0.05), 0, 1.4), (burst(0.3, 300, 10000, 0.05), 0, 1.5), (H('bd'), 0, 2), (svf(pink(t), xramp(t, 300, 5000), 1.2, 'bp') * pts(t, (0, 1), (0.2, .8), (1, 0)), 0, 3),
                    (svf(sum(saw(xramp(t, f, f * 3)) for f in (55, 55.5, 82.5)), xramp(t, 400, 4000), 1) * decay(t, 1.0, 0.05), 0, 0.3), (head(B(1084), 2), 0.1, 0.3)), 2.5, 0.3)
@fx('monitor_beep', 1, -22)
def _(i): return fade(sine(1000, 0.14) + 0.1 * sine(2000, 0.14), 0.005, 0.02)
@fx('flatline', 1, -21)
def _(i): return fade(sine(1000, 2.8) + 0.1 * sine(2000, 2.8), 0.005, 0.6)


# ------------------------------------------------------------------ vehicles
@fx('car_pass', 2, -17)
def _(i): return fade(loudest(S('car_pass', i), 4.0), 0.8, 1.2)
@fx('car_door', 2, -17)
def _(i): return mix(head(S('car_door', i, 0.03), 0.7, 0.2), (thump(0.2, 110, 55, 0.05), 0.03, 0.5))
@fx('engine', 2, -17)
def _(i): return fade(cut(RAW('engine', i), 0, 3.0), 0.05, 0.8)
@fx('skid', 2, -16)
def _(i): return fade(loudest(B((795, 794)[i]), 1.8), 0.03, 0.5)
@fx('crash', 2, -11)
def _(i): return drive(norm(mix(head(S('crash', i, 0.03), 2.4, 0.8), (thump(0.8, 110, 35, 0.2), 0, 1), (B(303), 0, 0.7), (head(B(911), 1.2), 0.05, 0.5), (head(B(1289), 1.8), 0.1, 0.4))), 1.5)
@fx('train', 1, -14)
def _(i):
    t = 5.0; x = fit(loudest(S('train', i), t), t)
    return fade(mix(x * ramp(t, 0.3, 1), (lp(brown(t), 250) * ramp(t, 0.2, 1), 0, 2), *[(thump(0.15, 120, 60, 0.04), 1 + k * 0.5 + o, 0.2 + k * 0.06) for k in range(8) for o in (0, 0.12)]), 0.2, 1.0)
@fx('train_brake', 1, -15)
def _(i):
    t = 3.0; x = fit(loudest(S('train_brake', i), t), t)
    sq = sum(sine(f * (1 + 0.004 * wander(t, 8)) * ramp(t, 1, 0.97)) * (0.5 + 0.5 * wander(t, 4)) for f in (2870, 3310, 4120))
    return fade(mix(x, (sq * bell(t, 0.4, 1), 0, 0.12)), 0.1, 0.8)
@fx('heli', 1, -15)
def _(i): return fade(fit(loudest(S('a_heli', 0), 4.0), 4.0) * bell(4.0, 0.4, 0.8), 0.3, 1)


# ------------------------------------------------------------------ ambience spots and emitter loops
@fx('amb_siren', 2, -20)
def _(i): return room(lp(fade(loudest(S('siren', i), 5), 1.5, 2), 2500), 2, 0.4)
@fx('amb_dog', 2, -20)
def _(i): return room(lp(head(gate(S('dog', i, 0.02)), 1.5), 3000), 1.5, 0.4)
@fx('amb_horn', 2, -20)
def _(i): return room(lp(head(S('horn', i), 1.0, 0.2), 3000), 1.2, 0.3)
@fx('amb_creak', 3, -22)
def _(i): return head(B((846, 847, 849)[i]), 1.2, 0.3)
@fx('amb_phone', 1, -22)
def _(i): return room(lp(FX['cell_ring'][0](0), 2500), 1.0, 0.5)
@fx('amb_clank', 3, -20)
def _(i): return room(head(semis(H('metal', i=i * 3), -5), 1.5), 2.0, 0.5)
@fx('amb_steam', 1, -22)
def _(i): return fade(B(1444), 0.1, 1)
@fx('amb_drip', 4, -22)
def _(i): return room(mix(head(B((703, 732, 733, 740)[i]), 0.4), (sine(xramp(0.05, 900 + 200 * i, 2200)) * decay(0.05, 0.015), 0, 0.3)), 2.5, 0.6)
@fx('amb_chime', 2, -22)
def _(i): return fade(head(H('chimes', i=i), 4), 0.05, 1.5)
@fx('amb_gust', 2, -20)
def _(i): return whoosh(3.5, 200, 900 + 300 * i, 0.5, 2, 1.5)


def loop(x, sec=4.0): return dsp.loopify(x, sec, 0.5)


@fx('loop_fire', 1, -20)
def _(i): return loop(mix(fit(cut(RAW('b1735'), 0.5), 4.6), (crackle(4.6, 30, 800, 6000), 0, 0.5), (lp(brown(4.6), 300), 0, 0.5)))
@fx('loop_steam', 1, -22)
def _(i): return loop(bp(noise(4.6), 1500, 9000) * (0.8 + 0.2 * wander(4.6, 3)))
@fx('loop_rain', 1, -22)
def _(i): return loop(mix(steadiest(RAW('a_rain'), 4.6), (crackle(4.6, 400, 1500, 8000), 0, 0.2)))
@fx('loop_electric', 1, -22)
def _(i): return loop(mix(arc(4.6, 0.8), (lp(saw(60, 4.6), 800), 0, 0.1)))
@fx('loop_water', 1, -20)
def _(i): return loop(cut(RAW('b1725'), 0.5, 5.2))
@fx('loop_wind', 1, -22)
def _(i): return loop(svf(pink(4.6), 500 + 300 * wander(4.6, 1), 2, 'bp'))
@fx('loop_flies', 1, -24)
def _(i): return loop(sum(bp(saw(f * (1 + 0.12 * wander(4.6, 4) + 0.03 * wander(4.6, 40))), 250, 2500) * np.clip(0.4 + wander(4.6, 1.2), 0, 1) ** 2 * (0.7 + 0.3 * wander(4.6, 30)) for f in (180, 215, 250, 290)))


KEEP = {'riser', 'slow_out', 'emp', 'jack_in', 'bullet_slow', 'whoosh_cine', 'mirror', 'morph'}   # timing from the first sample matters


def build(name, out):
    f, n, lv, maxlen = FX[name]
    for i in range(n):
        dsp.seed(f'{name}{i}'); orch._rr.clear()
        x = np.nan_to_num(mono(np.asarray(f(i), float)))
        if name.startswith('loop_'):
            x = x * dsp.db(lv - dsp.loud(x, 1.0))
            if dsp.peak(x) > 0.89: k = N(0.1); x = dsp.limit(np.concatenate([x[-k:], x, x[:k]]))[k:-k]
        else:
            x = trim(hp(x, 25), -80 if name in KEEP else -45, -50)
            if len(x) > N(7): x = fade(x[:N(7)], 0, 1.5)
            x = fade(dsp.level(x, lv), 0.0005, 0.01)
        dsp.save(f'{out}/{name}.{i}.wav', x)
    return name


if __name__ == '__main__':
    out = os.path.join(dsp.WORK, 'sfx'); os.makedirs(out, exist_ok=True)
    bad = 0
    for n in sys.argv[1:] or FX:
        try: build(n, out)
        except Exception as e:
            import traceback; traceback.print_exc(); print('FAILED', n, e); bad += 1
    sys.exit(1 if bad else 0)
