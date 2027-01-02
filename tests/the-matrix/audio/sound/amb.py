"""Ambience beds: seamless stereo loops of CC0 field recordings and synthesis.
python amb.py [name...]   -> $MXA_WORK/amb/<name>.wav"""
import os, sys
import numpy as np
import dsp, sources
from dsp import SR, N, T, add, lp, hp, bp, eq, svf, drive, noise, pink, brown, sine, saw, square, fm, modal, thump, burst, crackle, decay, wander, lfo, stereo, mono

AMB = {}
LEN = 20.0
XF = 2.0


def amb(name, lv=-28, sec=LEN):
    def deco(f): AMB[name] = (f, lv, sec); return f
    return deco


def U(a, b): return float(dsp.rng.uniform(a, b))
def slots(): return sources.manifest()['slots']


def lvl(x, db=-20):
    """Set a layer's RMS."""
    return x * (dsp.db(db) / (dsp.rms(x) + 1e-9))


def steady(x, sec):
    """Start of the steadiest stretch, avoiding one-off bangs."""
    e = dsp.env_db(x, 0.1); k = int(sec * 10)
    if len(e) <= k: return 0
    med = np.median(e); best, bi = 1e9, 0
    for i in range(0, len(e) - k, 5):
        w = e[i:i + k]; s = w.std() + 0.3 * max(0, w.max() - np.median(w) - 8) + 0.1 * abs(w.mean() - med)
        if s < best: best, bi = s, i
    return bi * N(0.1)


def flatten(x, amt=0.6):
    """Tame slow swells and spikes so the loop has no landmark."""
    from scipy.ndimage import uniform_filter1d
    e = np.sqrt(uniform_filter1d(mono(x) ** 2, N(0.5)) + 1e-12)
    g = (np.median(e) / e) ** amt
    g = uniform_filter1d(np.clip(g, 0.25, 2.5), N(0.3))
    return x * (g if x.ndim == 1 else g[:, None])


def rec(slot, sec, i=0, off=0.0, flat=0.5):
    """A loop of `sec` seconds cut from a recording. Mono sources are spread by offsetting the channels."""
    ks = slots()[slot] if slot in slots() else [slot]
    x = sources.get(ks[i % len(ks)], 2)
    need = sec + XF
    if len(x) < N(need):   # too short: chain two passes
        y = dsp.loopify(x, len(x) / SR - XF - 0.05, XF)
        while len(y) < N(need): y = np.concatenate([y, y])
        x = y
    a = steady(x, need) if not off else min(N(off), len(x) - N(need))
    y = x[a:a + N(need)]
    if flat: y = flatten(y, flat)
    y = dsp.loopify(y, sec, XF)
    if np.corrcoef(y[::50, 0], y[::50, 1])[0, 1] > 0.95:
        m = y[:, 0]; y = np.stack([m, 0.55 * m + 0.75 * np.roll(m, len(m) // 2)], 1)
    return lvl(y)


def circ(f, x):
    k = min(len(x), N(1.0)); return f(np.concatenate([x[-k:], x]))[k:]


def gen(f, sec):
    """Loop a generator f(sec) -> mono or stereo."""
    return dsp.loopify(f(sec + XF), sec, XF)


def wide(f, sec): return np.stack([gen(f, sec), gen(f, sec)], 1)


def cyc(sec, n): return n / sec   # a rate that completes n whole cycles per loop


def osc(f, sec, ph=0.0):
    """Sine snapped to a whole number of cycles, so it loops by itself."""
    f = round(f * sec) / sec; return sine(f, sec, ph)


def hum(sec, f=60, h=(1, .6, .4, .2, .15, .1), buzz=0.0):
    f = round(f * sec) / sec
    x = sum(g * sine(f * (i + 1), sec, i) for i, g in enumerate(h))
    if buzz: x = x + buzz * hp(drive(x, 6), 800)
    return lvl(stereo(x))


def air(sec, lo=80, hi=600): return lvl(wide(lambda t: bp(pink(t), lo, hi), sec))


def wind(sec, f=500, q=1.5, depth=0.5, n=3):
    def one(t):
        c = f * 2 ** (depth * 2 * wander(t, 0.25))
        return svf(pink(t), c, q, 'bp') * (0.65 + 0.35 * wander(t, 0.3))
    return lvl(wide(one, sec))


def scatter(sec, n, make, g=(0.3, 1.0), spread=0.8):
    out = np.zeros((N(sec), 2))
    for k in range(n):
        add(out, stereo(make(k), U(-spread, spread)), (k + U(0, 0.8)) * sec / n, U(*g), wrap=True)
    return out


def space(x, rt=2.0, wet=0.4): return dsp.verb_loop(x, rt, wet)


def drip():
    f = U(700, 1800); return sine(dsp.xramp(0.06, f, f * 2.2)) * decay(0.06, 0.015)


def tick(f=None): return modal(0.05, [f or U(1500, 5000)], [0.008])


def clank():
    f = U(150, 500); return modal(1.5, [f, f * 1.47, f * 2.09, f * 2.76], [.5, .4, .3, .2])


def L(x, db): return x * dsp.db(db)


# ------------------------------------------------------------------ interiors
def muffle(x, f): return circ(lambda y: lp(y, f), x)


def far(x, f=2500, rt=1.5, wet=0.6):
    """Push a layer into the distance."""
    return lvl(dsp.verb_loop(muffle(x, f), rt, wet))


def keys(sec):
    """A burst of distant typing."""
    x = sources.get(slots()['typing'][int(U(0, 3))]); a = U(1, len(x) / SR - sec - 1)
    return dsp.fade(dsp.norm(dsp.cut(x, a, a + sec)), 0.05, 0.1)


def footfall():
    ks = slots()['step_tile']; return dsp.norm(dsp.trim(sources.get(ks[int(U(0, len(ks)))])))


def walker(n=8, gap=0.55):
    return dsp.mix(*[(footfall(), k * gap + U(-0.02, 0.02), 0.4 + 0.6 * np.sin(np.pi * (k + 0.5) / n)) for k in range(n)])


@amb('room', -36, 16)
def _(s): return L(muffle(rec('a_vent', s, 1), 2500), -4) + L(air(s, 60, 900), -4) + L(muffle(rec('a_city_night', s), 300), -10)


@amb('hotel', -33)
def _(s):
    return L(muffle(rec('a_vent', s, 1), 2500), -3) + L(hum(s, 60, buzz=0.3), -12) + L(muffle(rec('a_city_night', s), 400), -6) + L(air(s, 100, 500), -8)


@amb('apartment', -32)
def _(s): return L(muffle(rec('a_fridge', s), 1500), -8) + L(muffle(rec('a_city_day', s, 1), 1200), -2) + L(air(s, 80, 1200), -8)


@amb('office', -30)
def _(s):
    typing = space(scatter(s, 7, lambda k: keys(U(1.5, 3.5)), (0.3, 1.0)), 0.8, 0.4)
    return rec('a_vent', s) + L(far(rec('a_crowd', s, 1), 1800, 1.0), -9) + L(lvl(muffle(typing, 4000)), -12) + L(hum(s, 60, buzz=0.5), -20)


@amb('hum', -32, 12)
def _(s):
    flick = (1 - 0.3 * (gen(lambda t: wander(t, 6), s) > 0.6))[:, None]
    return L(hum(s, 60, (0.5, 1, .5, .6, .3, .4, .2, .3), 1.0), -2) * circ(lambda x: lp(x, 40), flick) + L(air(s, 80, 700), -6) + L(rec('a_hum', s), -4)


@amb('lobby', -30)
def _(s):
    walk = space(scatter(s, 4, lambda k: walker(int(U(6, 11)), U(0.45, 0.6)), (0.5, 1.0)), 2.5, 0.8)
    return far(rec('a_crowd', s, 1), 1500, 3.0, 1.0) + L(lvl(walk), -10) + L(muffle(rec('a_vent', s, 1), 800), -5)


@amb('restaurant', -28)
def _(s): return rec('a_restaurant', s) + L(far(rec('a_restaurant', s, 1, flat=0), 5000, 1.0, 0.5), -14)


@amb('dojo', -34)
def _(s):
    return L(muffle(rec('a_garden', s), 3000), -6) + L(muffle(rec('a_garden', s, 1), 6000), -6) + L(wind(s, 400, 1.0, 0.3), -8) + L(space(scatter(s, 3, lambda k: modal(3, [196 * (1 + k * 0.5), 196 * 2.7 * (1 + k * 0.5)], [1.2, 0.6]) * np.minimum(1, T(3) / 0.3)), 3, 0.6), -18)


@amb('club', -26, 16)
def _(s):
    # muffled pulse from the next room under a crowd
    beat = 60 / 128; out = np.zeros((N(s), 2)); n = round(s / beat)
    for k in range(n):
        add(out, thump(0.3, 120, 48, 0.1), k * s / n, 1, True); add(out, burst(0.1, 2000, 6000, 0.03), (k + 0.5) * s / n, 0.3, True)
    return muffle(rec('a_crowd', s), 3500) + L(np.roll(rec('a_crowd', s, 1), N(5), 0), -6) + L(lvl(circ(lambda x: lp(x, 900), out)), -6)


# ------------------------------------------------------------------ outdoors
@amb('city_night', -30)
def _(s): return rec('a_city_night', s) + L(air(s, 40, 250), -8)


@amb('city_day', -27)
def _(s): return rec('a_city_day', s) + L(rec('a_street', s), -7)


@amb('crowd', -28)
def _(s): return rec('a_crowd', s) + L(rec('a_street', s, 1), -5)


@amb('market', -28)
def _(s):
    m = rec('a_market', s)
    return m + L(np.roll(m, N(7), 0)[:, ::-1], -4) + L(far(rec('a_market', s, 1), 3500, 1.2, 0.5), -9) + L(rec('a_market', s, 2), -16)


@amb('rain', -27)
def _(s): return circ(lambda x: eq(x, 'high', 5000, -4), rec('a_rain', s)) + L(lvl(wide(lambda t: bp(pink(t), 400, 3000), s)), -12) + L(lvl(wide(lambda t: crackle(t, 500, 1200, 7000), s)), -10)


@amb('storm', -24)
def _(s): return rec('a_storm', s, flat=0.3) + L(rec('a_storm', s, 1, flat=0.3), -4) + L(rec('a_rain', s, 1), -5) + L(wind(s, 450, 1.2, 0.6), -6) + L(lvl(wide(lambda t: lp(brown(t), 120), s)), -6)


@amb('wind_high', -27)
def _(s): return rec('a_wind', s) + L(wind(s, 600, 2.5, 0.6), -4) + L(wind(s, 1400, 8, 0.4), -14)


@amb('wasteland', -28)
def _(s):
    moan = sum(osc(f, s) * (0.5 + 0.5 * osc(cyc(s, k + 1), s, k)) for k, f in enumerate((73.4, 110, 146.8, 155.6)))
    return rec('a_wasteland', s) + L(wind(s, 300, 3, 0.7), -4) + L(lvl(dsp.widen(moan, 17)), -12)


# ------------------------------------------------------------------ machines and transit
def engine_room(s):
    f = round(31 * s) / s
    throb = sum(g * sine(f * k, s) for k, g in ((1, 1), (2, .8), (3, .5), (4.0, .3), (7, .15))) * (0.8 + 0.2 * osc(cyc(s, 60), s))
    return lvl(stereo(drive(throb * 0.6, 2)))


@amb('ship', -28)
def _(s):
    hiss = L(lvl(wide(lambda t: bp(noise(t), 2000, 7000) * (0.5 + 0.5 * wander(t, 0.4)), s)), -14)
    blips = space(scatter(s, 10, lambda k: dsp.fade(sine(U(900, 2400), 0.06), 0.005, 0.02), (0.02, 0.06)), 1.2, 0.5)
    return rec('a_machine', s) + L(engine_room(s), -5) + hiss + blips + space(scatter(s, 3, lambda k: clank(), (0.01, 0.03)), 2, 0.6)


@amb('ship_alarm', -24, 16)
def _(s):
    out = np.zeros((N(s), 2))
    for k in range(8):
        t = 1.0; f = dsp.pts(t, (0, 500), (0.7, 900), (1, 850))
        add(out, stereo(lp(drive(square(f) * 0.5 + saw(f * 1.01) * 0.5, 2), 2500) * dsp.adsr(t, 0.03, 0.1, 0.9, 0.15), 0.3 if k % 2 else -0.3), k * 2.0, 1, True)
    return rec('a_machine', s, 1) + L(engine_room(s), -3) + L(lvl(space(out, 1.8, 0.5)), -7) + L(lvl(wide(lambda t: lp(brown(t), 150) * (0.6 + 0.4 * wander(t, 2)), s)), -4)


@amb('pod_field', -27)
def _(s):
    drone = sum(osc(f, s) * g for f, g in ((41.2, 1), (41.5, .8), (61.7, .5), (82.4, .4), (123.6, .2), (164.9, .1)))
    pulse = 0.7 + 0.3 * osc(cyc(s, 12), s)
    gurgle = scatter(s, 60, lambda k: sine(dsp.xramp(0.12, U(150, 300), U(400, 800))) * decay(0.12, 0.04, 0.01), (0.02, 0.08))
    return (L(lvl(stereo(drive(drone * 0.5, 1.5) * pulse)), -5) + rec('a_machine', s, 1) + L(wind(s, 500, 1.5, 0.5), -5) + space(gurgle, 3, 0.6)
            + L(lvl(wide(lambda t: crackle(t, 40, 1500, 8000), s)), -16) + space(scatter(s, 4, lambda k: clank(), (0.02, 0.05)), 3.5, 0.7))


@amb('sewer', -30)
def _(s):
    return space(rec('a_sewer', s), 3, 0.3) + space(scatter(s, 26, lambda k: drip(), (0.03, 0.12)), 3, 0.7) + L(air(s, 40, 200), -8)


@amb('sprinklers', -27, 16)
def _(s): return circ(lambda x: eq(lp(x, 7000), 'high', 4000, -8), rec('a_sprinkler', s)) + L(rec('a_rain', s, 1), -3) + L(lvl(wide(lambda t: crackle(t, 300, 800, 5000), s)), -12)


@amb('subway', -28)
def _(s): return space(rec('a_subway', s), 2.5, 0.3) + L(hum(s, 50, buzz=0.4), -14) + L(air(s, 40, 200), -8)


@amb('helicopter', -24, 12)
def _(s):
    r = cyc(s, round(s * 11)); t = T(s); chop = (0.5 + 0.5 * np.sin(2 * np.pi * r * t)) ** 3
    body = lvl(stereo(circ(lambda x: lp(x, 500), gen(brown, s)) * (0.4 + chop)))
    whine = lvl(stereo(osc(1250, s) * 0.5 + osc(2500, s) * 0.2 + osc(187, s)))
    return rec('a_heli', s) + L(body, -5) + L(whine, -18)


@amb('car', -29, 16)
def _(s): return circ(lambda x: eq(lp(hp(x, 50), 3000), 'low', 120, -6), rec('a_car', s)) + L(air(s, 150, 900), -10)


# ------------------------------------------------------------------ abstract
@amb('void', -36, 16)
def _(s):
    x = sum(stereo(osc(f, s) * (0.8 + 0.2 * osc(cyc(s, k + 1), s, k * 1.3)) * g, p) for k, (f, g, p) in enumerate(((110, 1, 0), (164.8, .6, -.4), (220.4, .4, .4), (659.3, .08, -.6), (987.8, .05, .6))))
    return lvl(x) + L(air(s, 200, 2000), -8)


@amb('code', -30, 16)
def _(s):
    notes = [659.3, 784, 987.8, 1318.5, 1568, 1975.5, 2637, 3136]
    rain = scatter(s, 220, lambda k: fm(float(dsp.rng.choice(notes)), 0.25, 2, 1.0) * decay(0.25, 0.05, 0.003), (0.1, 1), 1.0)
    chatter = scatter(s, 160, lambda k: dsp.fade(square(U(1500, 5000), 0.02), 0.002, 0.01), (0.05, 0.3), 1.0)
    drone = sum(osc(f, s) * g for f, g in ((82.4, 1), (123.5, .6), (164.8, .4), (247, .2)))
    return lvl(space(rain, 2.5, 0.5)) + L(lvl(space(chatter, 1.5, 0.4)), -10) + L(lvl(stereo(drone)), -4) + L(wind(s, 3000, 4, 0.5), -14)


def build(name, out):
    f, lv, sec = AMB[name]; dsp.seed('amb' + name)
    x = np.nan_to_num(f(sec))
    x = circ(lambda y: hp(y, 30), x)
    x = x * dsp.db(lv - dsp.lufs(x))
    pk = dsp.peak(x)
    if pk > 0.8: x = circ(lambda y: dsp.limit(y, 0.8), x)
    dsp.save(f'{out}/{name}.wav', x)
    print(name, f'{len(x) / SR:.1f}s {dsp.lufs(x):.1f}', flush=True)


if __name__ == '__main__':
    out = os.path.join(dsp.WORK, 'amb')
    for n in sys.argv[1:] or AMB: build(n, out)
