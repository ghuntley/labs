"""Sampler for VSCO 2 Community Edition (CC0) plus a few MuseScore General (MIT) voices,
and a small sequencer that renders seamless stereo loops."""
import functools, glob, os, re, struct
import numpy as np
import dsp
from dsp import SR, N, add, stereo, mono, fade, speed, lp, hp, db, hz

V = os.path.join(dsp.WORK, 'vsco')
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}

# name: (folder, kind, octave offset, release, pan, gain dB)
LIB = {
    'vln': ('Strings/Violin Section/susVib', 'sus', 12, 0.5, -0.45, 0), 'vln_s': ('Strings/Violin Section/Spic', 'hit', 12, 0, -0.45, 0),
    'vln_t': ('Strings/Violin Section/Trem', 'sus', 12, 0.4, -0.45, 0), 'vln_p': ('Strings/Violin Section/Pizz', 'hit', 12, 0, -0.45, 0),
    'vla': ('Strings/Viola Section/susvib', 'sus', 12, 0.5, 0.1, 0), 'vla_s': ('Strings/Viola Section/spic', 'hit', 12, 0, 0.1, 0),
    'vla_t': ('Strings/Viola Section/trem', 'sus', 12, 0.4, 0.1, 0), 'vla_p': ('Strings/Viola Section/pizz', 'hit', 12, 0, 0.1, 0),
    'vc': ('Strings/Cello Section/susvib', 'sus', 12, 0.5, 0.4, 1), 'vc_s': ('Strings/Cello Section/spic', 'hit', 12, 0, 0.4, 2),
    'vc_t': ('Strings/Cello Section/trem', 'sus', 12, 0.4, 0.4, 1), 'vc_p': ('Strings/Cello Section/pizzT', 'hit', 12, 0, 0.4, 1),
    'cb': ('Strings/Solo Contrabass/SusNV', 'sus', 12, 0.5, 0.2, 2), 'cb_s': ('Strings/Solo Contrabass/Spic', 'hit', 12, 0, 0.2, 3),
    'cb_t': ('Strings/Solo Contrabass/Trem', 'sus', 12, 0.4, 0.2, 2), 'cb_p': ('Strings/Solo Contrabass/Pizz', 'hit', 12, 0, 0.1, 3),
    'solo': ('Strings/Solo Violin/Arco Vib', 'sus', 0, 0.5, -0.15, -2),
    'hn': ('Brass/F Horn/sus', 'sus', 12, 0.35, -0.25, 1), 'hn_s': ('Brass/F Horn/stac', 'hit', 12, 0, -0.25, 2), 'hn_m': ('Brass/F Horn/mute', 'sus', 12, 0.3, -0.25, -2),
    'tbn': ('Brass/Tenor Trombone/sus', 'sus', 12, 0.3, 0.3, 1), 'tbn_s': ('Brass/Tenor Trombone/stac', 'hit', 12, 0, 0.3, 2),
    'tbn_b': ('Brass/OldTrombone/Buzz', 'sus', 12, 0.3, 0.3, 0), 'tbn_f': ('Brass/OldTrombone/Fall', 'hit', 12, 0, 0.3, 0),
    'tba': ('Brass/Tuba/sus', 'sus', 12, 0.3, 0.35, 2), 'tba_s': ('Brass/Tuba/stac', 'hit', 12, 0, 0.35, 2),
    'tpt': ('Brass/Trumpet/sus', 'sus', 12, 0.3, 0.15, -3), 'tpt_s': ('Brass/Trumpet/stac', 'hit', 12, 0, 0.15, -2),
    'tpt_m': ('Brass/Trumpet/harmonM-sus', 'sus', 12, 0.3, 0.2, -4), 'tpt_sm': ('Brass/Trumpet/straightM-sus', 'sus', 12, 0.3, 0.2, -4),
    'fl': ('Woodwinds/Flute/susvib', 'sus', 12, 0.3, -0.1, -3), 'fl_n': ('Woodwinds/Flute/susNV', 'sus', 12, 0.3, -0.1, -3),
    'ob': ('Woodwinds/Oboe/Sus', 'sus', 12, 0.3, 0.1, -4), 'cl': ('Woodwinds/Clarinet/susLong', 'sus', 12, 0.3, -0.1, -3),
    'bn': ('Woodwinds/Bassoon/vib', 'sus', 12, 0.3, 0.15, -2),
    'harp': ('Strings/Harp', 'hit', 0, 0, -0.3, -1), 'glock': ('Percussion/Glock', 'hit', 12, 0, 0.3, -8),
    'mar': ('Percussion/Marimba', 'hit', 12, 0, 0.2, -2), 'pno': ('Keys/Upright Piano', 'hit', 0, 0, 0, 0),
    'timp': ('Percussion/Timpani', 'hit', 0, 0, 0, 3), 'timp_r': ('Percussion/Timpani/Rolls', 'sus', 0, 0.6, 0, 2),
}
TIMP = {1: 41.5, 2: 46.8, 3: 49.5, 4: 52.4, 5: 54.6}
DYN = {'ppp': 0, 'pp': 1, 'p': 2, 'mp': 3, 'soft': 3, 'mf': 4, 'medium': 4, 'f': 5, 'loud': 6, 'ff': 6, 'fff': 7}

PERC = {
    'bd': 'Percussion/BDrumNewhit_v[5-7]*', 'bd_soft': 'Percussion/BDrumNewhit_v[2-4]*', 'bd_roll': 'VSCO 1 Percussion/drums/bass/bdrum_roll1*',
    'taiko': 'VSCO 1 Percussion/drums/other/ethnic/giant/sticks/*_f*', 'taiko_m': 'VSCO 1 Percussion/drums/other/ethnic/giant/mallet/*_f*',
    'taiko_h': 'VSCO 1 Percussion/drums/other/ethnic/giant/hand/*hit_f*', 'rim': 'VSCO 1 Percussion/drums/other/ethnic/giant/*rimshot*',
    'tom': 'VSCO 1 Percussion/drums/tenor/tenor_lower/tenor_f*', 'tom_h': 'VSCO 1 Percussion/drums/tenor/tenor_higher/tenorH_f*',
    'snare': 'Percussion/Snare2-HitSN_v[5-9]*', 'snare_g': 'Percussion/Snare2-HitSN_v[1-3]*', 'snare_r': 'Percussion/Snare2-rollSN_v[3-5]*',
    'crash': 'Percussion/cymbal-crash1_ff*', 'crash_m': 'Percussion/cymbal-crash1_mf*', 'sus': 'Percussion/susCymb1-hit_f*',
    'swell': 'Percussion/susCymb1-cresc-Short*', 'swell_l': 'Percussion/susCymb1-cresc-Median*', 'bow': 'Percussion/susCymb1-bow*',
    'gong': 'Percussion/gongHit_f*', 'gong_s': 'Percussion/gongHit_p*', 'scrape': 'Percussion/gongscrape*',
    'anvil': 'Percussion/Anvil_Hit1_v[2-3]*', 'brake': 'Percussion/BrakeDrum1_Hammer_v[2-3]*', 'belltree': 'Percussion/BellTree*',
    'clave': 'Percussion/Claves1_Hit_v[2-3]*', 'log_h': 'Percussion/LogDrumHi_MedM_v[2-3]*', 'log_l': 'Percussion/LogDrumLo_MedM_v[2-3]*',
    'conga': 'Percussion/Conga-HitN_v[2-3]*', 'tumba': 'Percussion/Tumba-HitN_v[2-3]*', 'shaker': 'VSCO 1 Percussion/varWood/maraca[1-4]*',
    'tamb': 'Percussion/Tamb1-Hit*', 'tri': 'Percussion/Triangle3-Hit_v*', 'rub': 'Percussion/bassdrum_rub*', 'alien': 'Percussion/alien*',
    'metal': 'Miscellania Raw/Misc 1/metal_hit*', 'bowl': 'Miscellania Raw/Misc 2/NepaleseBells/fx1*', 'bowl_l': 'Miscellania Raw/Misc 2/NepaleseBells/fx_long*',
    'chimes': 'VSCO 1 Percussion/varMetal/various/windchimes_*', 'slap': 'VSCO 1 Percussion/varWood/slapstick[1-3]*',
    'frame': 'Miscellania Raw/Misc 2/rtomtom_frame*', 'tsnare': 'Percussion/timpsnaretenor_f*', 'ride': 'Percussion/susCymb1-hitstick_mp*',
    'bellcym': 'Percussion/susCymb1-hit-bell_mf*', 'glass': 'Miscellania Raw/Misc 1/glass_break*', 'tubebell': 'Percussion/TB_hit_C5*',
}


def _note(n):
    m = re.search(r'(?<![A-Za-z])([A-G])(#|b)?(-?\d)(?!\d)', n)
    return 12 * (int(m[3]) + 1) + NOTE[m[1]] + (1 if m[2] == '#' else -1 if m[2] == 'b' else 0) if m else None


def _vel(n):
    m = re.search(r'_(?:v|dyn)(\d)', n)
    if m: return int(m[1])
    for k in re.split(r'[_.]', n):
        if k in DYN: return DYN[k]
    return 1


@functools.lru_cache(None)
def _index(name):
    folder, kind, off = LIB[name][:3]
    out = []
    for f in sorted(glob.glob(os.path.join(V, folder, '*.wav'))):
        b = os.path.basename(f)
        if name == 'pno': m = min(108, 21 + 2 * int(b[-7:-4]))
        elif name.startswith('timp'): m = TIMP[int(b[7])]
        else:
            m = _note(b)
            if m is None: continue
            m += off
        out.append((m, _vel(b), f))
    if not out: raise FileNotFoundError(f'no samples for {name} in {V}/{folder}')
    return out


@functools.lru_cache(maxsize=900)
def _sample(f, kind):
    x = dsp.load(f, 2)
    e = np.abs(x).max(1); pk = e.max() + 1e-9
    i = int(np.argmax(e > pk * (0.02 if kind == 'sus' else 0.05)))
    x = x[max(0, i - N(0.004 if kind == 'hit' else 0.01)):]
    x = x[:N(9 if kind == 'sus' else 5)]
    # level every sample alike; dynamics come from velocity
    if kind == 'sus': ref = dsp.rms(x[N(0.3):N(3)] if len(x) > N(1.5) else x)
    else:
        ref = dsp.rms(x[:N(0.25)])
        # swells, bowed cymbals and chimes start quietly: level them by their loudest stretch
        c = np.concatenate([[0], np.cumsum((x ** 2).mean(1))]); k = min(len(x), N(0.25))
        top = np.sqrt((c[k:] - c[:-k]).max() / k)
        if top > ref * 2: ref = top * 1.5
    return (x * (0.12 / (ref + 1e-9))).astype(np.float32)


_rr = {}


def _extend(x, n):
    """Lengthen a sustain by crossfading its middle."""
    if len(x) >= n: return x[:n]
    a, b = int(len(x) * 0.3), int(len(x) * 0.85); k = min(N(0.6), (b - a) // 3)
    seg = x[a:b]; out = x[:b].copy(); w = np.linspace(0, 1, k)[:, None]
    while len(out) < n:
        out[-k:] = out[-k:] * np.sqrt(1 - w) + seg[:k] * np.sqrt(w); out = np.concatenate([out, seg[k:]])
    return out[:n]


def pan2(x, p):
    if not p: return x
    return x * np.array([min(1, 1 - p), min(1, 1 + p)])


def note(name, m, dur, vel=0.7, att=0.0, rel=None, bend=None, skip=0.0):
    """Render one note. bend: semitone offset curve over the note (array) or None."""
    if name in SYN: return _wrap(name, SYN[name])(m, dur, vel, att, rel)
    if name in SF2: return sf2_note(name, m, dur, vel, att, rel)
    folder, kind, off, r0, pan, g = LIB[name]
    idx = _index(name)
    near = min({i[0] for i in idx}, key=lambda q: (abs(q - m) + (0.3 if q < m else 0)))
    c = [i for i in idx if i[0] == near]
    vs = sorted({i[1] for i in c}); v = vs[min(len(vs) - 1, int(vel * len(vs)))]
    c = [i for i in c if i[1] == v]
    k = _rr.get((name, near), 0); _rr[(name, near)] = k + 1
    x = _sample(c[k % len(c)][2], kind).astype(np.float64)
    ratio = 2 ** ((m - near) / 12)
    rel = r0 if rel is None else rel
    if kind == 'sus':
        x = x[N(skip):] if skip else x
        n = N(dur + rel)
        x = _extend(x, int(n * ratio * 1.3) + 10 if bend is not None else int(n * ratio) + 10)
        x = speed(x, ratio * 2 ** (np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(bend)), bend) / 12)) if bend is not None else speed(x, ratio)[:n]
        x = fade(x, max(att, 0.004), rel)
    else:
        if name == 'pno' or (rel and name in ('harp', 'mar')):
            x = speed(x[:int(N(dur + (rel or 0.4)) * ratio) + 10], ratio); x = fade(x, 0.001, rel or 0.4)
        elif name in ('vc_s', 'cb_s') and dur < 0.4:
            # low spiccato rings on; damp it in fast runs so the notes stay distinct
            keep = max(0.6, dur * 4); x = fade(speed(x[:int(N(keep) * ratio) + 10], ratio), 0.0005, keep * 0.6)
        else:
            x = fade(speed(x, ratio), 0.0005, 0.05)
    return pan2(x * db(g) * (0.15 + 0.85 * vel) ** 1.5, pan)


def hit(name, vel=0.8, i=None, pitch=0.0, pan=0.0):
    if name in KIT: return pan2(stereo(KIT[name](vel)), pan)
    fs = _perc(name)
    k = _rr.get(name, 0) if i is None else i; _rr[name] = k + 1
    x = _sample(fs[k % len(fs)], 'hit').astype(np.float64)
    if pitch: x = speed(x, 2 ** (pitch / 12))
    return pan2(fade(x, 0.0005, 0.05) * (0.1 + 0.9 * vel) ** 1.5, pan)


@functools.lru_cache(None)
def _perc(name):
    fs = sorted(glob.glob(os.path.join(V, PERC[name])))
    fs = [f for f in fs if f.endswith('.wav')]
    if not fs: raise FileNotFoundError(PERC[name])
    return fs


# ---------------------------------------------------------------- soundfont voices
SF2 = {'choir': (52, 0.8, -1), 'ooh': (53, 0.8, -1), 'epiano': (4, 0.5, -2), 'organ': (19, 0.5, -4), 'vibes': (11, 1.0, -4), 'celesta': (8, 0.8, -6),
       'koto': (107, 0.6, -2), 'upright': (32, 0.2, 2), 'gtr': (30, 0.2, -5)}


@functools.lru_cache(None)
def _sf2():
    b = open(os.path.join(dsp.WORK, 'sf2/msg.sf2'), 'rb').read()
    ch = {}
    def walk(a, z):
        while a < z - 8:
            t, n = b[a:a + 4], struct.unpack_from('<I', b, a + 4)[0]
            if t == b'LIST': walk(a + 12, a + 8 + n)
            else: ch[t] = (a + 8, n)
            a += 8 + n + (n & 1)
    walk(12, len(b))
    rec = lambda t, f: [struct.unpack_from(f, b, ch[t][0] + i) for i in range(0, ch[t][1], struct.calcsize(f))]
    return b, ch[b'smpl'][0], rec(b'phdr', '<20sHHHIII'), rec(b'pbag', '<HH'), rec(b'pgen', '<HH'), rec(b'inst', '<20sH'), rec(b'ibag', '<HH'), rec(b'igen', '<HH'), rec(b'shdr', '<20sIIIIIBbHH')


def _zones(bags, gens, a, z):
    out = []
    for i in range(a, z): out.append({o: v for o, v in gens[bags[i][0]:bags[i + 1][0]]})
    return out


@functools.lru_cache(None)
def _preset(prog):
    b, base, ph, pb, pg, ins, ib, ig, sh = _sf2()
    i = next(i for i, p in enumerate(ph[:-1]) if p[1] == prog and p[2] == 0)
    rng_ = lambda v: (v & 255, v >> 8)
    out = []
    for pz in _zones(pb, pg, ph[i][3], ph[i + 1][3]):
        if 41 not in pz: continue
        j = pz[41]; zs = _zones(ib, ig, ins[j][1], ins[j + 1][1]); glob_ = zs[0] if 53 not in zs[0] else {}
        for z in zs:
            if 53 not in z: continue
            z = {**glob_, **z}
            lo, hi = rng_(z.get(43, 0x7f00)); vlo, vhi = rng_(z.get(44, 0x7f00))
            s = sh[z[53]]
            s16 = lambda v: v - 65536 if v > 32767 else v
            root = z.get(58, s[6]); tune = s[7] + s16(z.get(52, 0)) + 100 * s16(z.get(51, 0))
            out.append(dict(lo=lo, hi=hi, vlo=vlo, vhi=vhi, root=root - tune / 100, s=s, loop=z.get(54, 0) & 1, att=s16(z.get(48, 0))))
    return out


@functools.lru_cache(None)
def _sf2s(s):
    b, base = _sf2()[:2]
    return np.frombuffer(b, '<i2', s[2] - s[1], base + 2 * s[1]).astype(np.float64) / 32768


def sf2_note(name, m, dur, vel, att, rel):
    prog, r0, g = SF2[name]; rel = r0 if rel is None else rel
    zs = [z for z in _preset(prog) if z['lo'] <= m <= z['hi']]
    v = int(vel * 127); zs = [z for z in zs if z['vlo'] <= v <= z['vhi']] or zs
    n = N(dur + rel); out = np.zeros((n, 2))
    for z in zs[:2]:
        s = z['s']; x = _sf2s(s); ratio = 2 ** ((m - z['root']) / 12) * s[5] / SR
        need = int(n * ratio) + 4
        a, e = s[3] - s[1], s[4] - s[1]
        if z['loop'] and e - a > 32 and need > e: x = np.concatenate([x[:e], np.tile(x[a:e], (need - e) // (e - a) + 1)])
        y = speed(x[:need], ratio)[:n]
        w = (0.25, 1.0) if s[9] == 2 else (1.0, 0.25) if s[9] == 4 else (1.0, 1.0)
        out[:len(y), 0] += y * w[0]; out[:len(y), 1] += y * w[1]
    ref = dsp.rms(out[:N(0.25 if name in ('koto', 'vibes', 'celesta', 'epiano', 'upright') else max(0.2, min(dur, 1.0)))])
    out = fade(out * (0.12 / (ref + 1e-6) if ref > 1e-4 else 1), max(att, 0.003), rel)
    return out * db(g) * (0.15 + 0.85 * vel) ** 1.5


# ---------------------------------------------------------------- synths
def _g(vel): return 1.0


def s_sub(m, d, v, a, r):
    r = r or 0.08; t = d + r
    return stereo(fade(dsp.sine(hz(m), t) + 0.15 * dsp.sine(hz(m) * 2, t), a or 0.01, r) * _g(v) * 1.3)


def s_pad(m, d, v, a, r, cut=1400, det=0.14):
    r = r or 1.2; t = d + r
    x = dsp.supersaw(float(hz(m)), t, 6, det)
    x = dsp.svf(x, cut * (0.6 + 0.5 * dsp.pts(t, (0, 0), (0.5, 1), (1, 0.2))), 0.9)
    return fade(x, a or 0.8, r) * _g(v) * 0.5


def s_dark(m, d, v, a, r): return s_pad(m, d, v, a or 1.5, r or 2, 500, 0.2)
def s_air(m, d, v, a, r):
    r = r or 1.5; t = d + r; f = float(hz(m))
    x = sum(stereo(dsp.sine(f * k * (1 + 0.002 * i), t) * (0.6 + 0.4 * dsp.wander(t, 0.7)), p) * g for i, (k, g, p) in enumerate([(1, 1, -0.5), (1.003, 1, 0.5), (2, 0.4, 0.3), (3, 0.15, -0.3)]))
    return fade(x, a or 1.2, r) * _g(v) * 0.5


def s_bass(m, d, v, a, r):
    r = r or 0.05; t = d + r; f = float(hz(m))
    x = dsp.saw(f, t) * 0.6 + dsp.square(f * 1.004, t) * 0.4
    x = dsp.svf(x, 120 + 2200 * v * dsp.decay(t, 0.09), 1.6)
    return stereo(fade(dsp.drive(x + 0.5 * dsp.sine(f, t), 1.5), 0.003, r) * _g(v))


def s_reese(m, d, v, a, r):
    r = r or 0.1; t = d + r; f = float(hz(m))
    x = sum(dsp.saw(f * k, t) for k in (0.993, 1.0, 1.008)) / 2
    x = dsp.drive(dsp.svf(x, 300 + 500 * v + 150 * dsp.lfo(t, 0.7), 1.2), 2.5)
    return stereo(fade(x + 0.6 * dsp.sine(f, t), a or 0.01, r) * _g(v))


def s_pluck(m, d, v, a, r):
    t = max(0.3, d + 0.2); f = float(hz(m))
    x = dsp.saw(f, t) * 0.5 + dsp.square(f * 2, t, 0.3) * 0.3
    return stereo(dsp.svf(x, 300 + 5000 * v * dsp.decay(t, 0.06), 1.4) * dsp.decay(t, 0.16, 0.002) * _g(v) * 1.4)


def s_bell(m, d, v, a, r):
    t = 3.0; f = float(hz(m))
    return stereo(dsp.fm(f, t, 3.5, 2.5 * dsp.decay(t, 0.5)) * dsp.decay(t, 0.9, 0.002) * _g(v) * 0.8)


def s_braam(m, d, v, a, r):
    r = r or 1.0; t = d + r; f = float(hz(m))
    x = dsp.supersaw(f, t, 7, 0.25) + dsp.supersaw(f * 2, t, 5, 0.2) * 0.5
    x = dsp.svf(x, 150 + 2500 * v * dsp.pts(t, (0, 0.2), (0.12, 1), (1, 0.1)), 1.3)
    return fade(dsp.drive(x * 1.5, 2.5), a or 0.06, r) * _g(v) * 0.8


def s_lead(m, d, v, a, r):
    r = r or 0.3; t = d + r; f = float(hz(m)) * 2 ** (dsp.lfo(t, 5, 0.08) * dsp.ramp(t, 0, 1) / 12)
    return stereo(fade(dsp.svf(dsp.saw(f) * 0.5 + dsp.tri(f) * 0.6, 2500, 1), a or 0.03, r) * _g(v) * 0.7)


def s_stab(m, d, v, a, r):
    t = d + 0.25; x = dsp.supersaw(float(hz(m)), t, 5, 0.2)
    return dsp.svf(x, 400 + 4000 * dsp.decay(t, 0.08), 1.5) * dsp.decay(t, 0.12 + d * 0.3, 0.002)[:, None] * _g(v)


def s_acid(m, d, v, a, r):
    t = d + 0.05; x = dsp.saw(float(hz(m)), t)
    return stereo(fade(dsp.drive(dsp.svf(x, 200 + 3000 * v * dsp.decay(t, 0.07), 5) * 1.5, 3), 0.002, 0.04) * _g(v) * 0.7)


def s_glass(m, d, v, a, r):
    t = 2.0; f = float(hz(m))
    return stereo(dsp.modal(t, [f, f * 2.76, f * 5.4], [0.7, 0.3, 0.12], [1, 0.3, 0.12]) * _g(v) * 0.7)


SYN = {'sub': s_sub, 'pad': s_pad, 'dark': s_dark, 'air': s_air, 'bass': s_bass, 'reese': s_reese, 'pluck': s_pluck, 'bell': s_bell,
       'braam': s_braam, 'lead': s_lead, 'stab': s_stab, 'acid': s_acid, 'glassb': s_glass}
SYN_DB = {'sub': -2, 'pad': -3, 'dark': -3, 'air': -4, 'bass': -2, 'reese': -3, 'pluck': -3, 'bell': -4, 'braam': 0, 'lead': -4, 'stab': -2, 'acid': -6, 'glassb': -4}
PLUCKED = {'pluck', 'bell', 'stab', 'glassb', 'acid', 'bass'}


@functools.lru_cache(None)
def _syn_ref(name):
    x = SYN[name](60 if name in PLUCKED or name in ('air', 'lead') else 45, 1.5, 0.7, 0.0, None)
    return 0.12 / (dsp.rms(x[:N(0.25)] if name in PLUCKED else x[N(0.5):N(1.5)]) + 1e-9)


def _wrap(name, f):
    def g(m, d, v, a, r): return f(m, d, v, a, r) * _syn_ref(name) * db(SYN_DB[name]) * (0.15 + 0.85 * v) ** 1.5
    return g


def _k(f):
    @functools.lru_cache(None)
    def c():
        keep = dsp.rng; dsp.seed(f.__name__); x = f(0.8); dsp.rng = keep
        return x * (KIT_LV.get(f.__name__[2:], 0.12) / (dsp.rms(x[:N(0.25)]) + 1e-9))
    return lambda v: c() * (0.1 + 0.9 * v) ** 1.5


KIT_LV = {'kick': 0.16, 'ikick': 0.16, 'boom': 0.18, 'hat': 0.05, 'ohat': 0.05, 'tick': 0.06, 'clap': 0.1, 'etom': 0.14, 'heart': 0.16}


@_k
def k_kick(v): return dsp.drive(dsp.mix(dsp.thump(0.5, 160, 48, 0.16, 0.025), (dsp.burst(0.02, 1500, 6000, 0.004), 0, 0.5)), 1.8)
@_k
def k_ikick(v): return dsp.drive(dsp.mix(dsp.thump(0.45, 220, 52, 0.2, 0.03), (dsp.burst(0.05, 800, 5000, 0.012), 0, 0.8)), 5) * 0.8
@_k
def k_boom(v): return dsp.drive(dsp.mix(dsp.thump(3.0, 110, 32, 0.9, 0.08), (lp(dsp.noise(3), 400) * dsp.decay(3, 0.5), 0, 0.8)), 1.5)
@_k
def k_snare(v): return dsp.drive(dsp.mix((dsp.thump(0.2, 260, 180, 0.05, 0.01), 0, 0.7), (dsp.burst(0.3, 900, 9000, 0.07), 0, 1.6)), 1.5)
@_k
def k_isnare(v): return dsp.drive(dsp.mix(dsp.thump(0.25, 300, 170, 0.06, 0.01), (dsp.burst(0.4, 600, 8000, 0.1), 0, 2), (dsp.modal(0.3, [523, 811, 1347], [0.08, 0.06, 0.05]), 0, 0.3)), 4) * 0.7
@_k
def k_hat(v): return dsp.burst(0.08, 7000, 15000, 0.018) * 1.2
@_k
def k_ohat(v): return dsp.burst(0.4, 6000, 14000, 0.12) * 1.0
@_k
def k_clap(v): return dsp.mix(*[(dsp.burst(0.25, 900, 4000, 0.008 if i < 3 else 0.06), i * 0.011, 2) for i in range(4)])
@_k
def k_tick(v): return dsp.mix(dsp.modal(0.05, [2400, 3700], [0.008, 0.005]), (dsp.burst(0.02, 3000, 9000, 0.003), 0, 1)) * 0.6
@_k
def k_clank(v): return dsp.drive(dsp.mix(dsp.modal(0.8, [317, 489, 763, 1129, 1873, 2711], [.25, .2, .18, .12, .08, .05]), (dsp.burst(0.1, 1000, 6000, 0.02), 0, 1)), 2) * 0.5
@_k
def k_tom(v): return dsp.drive(dsp.mix(dsp.thump(0.6, 180, 85, 0.18, 0.04), (dsp.burst(0.2, 200, 2000, 0.04), 0, 0.8)), 2)
@_k
def k_heart(v): return dsp.mix(dsp.thump(0.3, 80, 45, 0.08, 0.02), (dsp.thump(0.3, 70, 42, 0.07, 0.02), 0.24, 0.7))


KIT = {'kick': k_kick, 'ikick': k_ikick, 'boom': k_boom, 'sn': k_snare, 'isn': k_isnare, 'hat': k_hat, 'ohat': k_ohat, 'clap': k_clap,
       'tick': k_tick, 'clank': k_clank, 'etom': k_tom, 'heart': k_heart}


# ---------------------------------------------------------------- theory
def M(n):
    """'C#4' -> 61"""
    if not isinstance(n, str): return n
    m = re.fullmatch(r'([A-G])([#b]?)(-?\d)', n)
    return 12 * (int(m[3]) + 1) + NOTE[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]]


Q = {'': (0, 4, 7), 'm': (0, 3, 7), '5': (0, 7), 'sus': (0, 5, 7), 'sus2': (0, 2, 7), 'm7': (0, 3, 7, 10), '7': (0, 4, 7, 10), 'M7': (0, 4, 7, 11),
     'm9': (0, 3, 7, 10, 14), 'add9': (0, 4, 7, 14), 'madd9': (0, 3, 7, 14), 'dim': (0, 3, 6), 'dim7': (0, 3, 6, 9), 'aug': (0, 4, 8),
     'mM7': (0, 3, 7, 11), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9), '9': (0, 4, 7, 10, 14), 'M9': (0, 4, 7, 11, 14), 'hd': (0, 3, 6, 10), 'cl': (0, 1, 2, 6), 'q': (0, 5, 10, 15)}


def pc(n): return (NOTE[n[0]] + (1 if '#' in n else -1 if 'b' in n[1:2] else 0)) % 12


def chord(sym):
    """'Ebm7' -> (root pitch class, intervals)"""
    m = re.fullmatch(r'([A-G][#b]?)(.*)', sym); return pc(m[1]), Q[m[2]]


def root(sym, lo=36):
    r = chord(sym)[0]; return lo + (r - lo) % 12


def voice(sym, lo=55, n=None, spread=False):
    """Close voicing with every tone at or above lo."""
    r, iv = chord(sym); ns = sorted(lo + (r + i - lo) % 12 for i in iv)
    if spread and len(ns) > 2: ns = sorted([ns[0]] + [x + 12 if i % 2 == 0 else x for i, x in enumerate(ns[1:])])
    if n:
        k = 0
        while len(ns) < n: ns.append(ns[k] + 12); k += 1
        ns = ns[:n]
    return ns


# ---------------------------------------------------------------- sequencer
# Mix trims in dB for the score: low strings pile up in dense writing, and the piano sits back.
TRIM = {'cb': -2, 'cb_s': -2, 'cb_t': -2, 'cb_p': -3, 'vc_s': -2, 'hn': -1.5, 'pno': 3, 'harp': 2}


class Cue:
    """Two-layer loop. Layer 0 always plays; layer 1 fades in with intensity."""
    def __init__(self, name, bpm, bars, beats=4, rt=2.6, wet=0.32, lufs=-20, layers=2, once=False, swing=0.0):
        self.name, self.bpm, self.bars, self.beats = name, bpm, bars, beats
        self.spb = 60 / bpm; self.len = bars * beats * self.spb
        self.rt, self.wet, self.lufs, self.once, self.swing = rt, wet, lufs, once, swing
        n = N(self.len + (6 if once else 0))
        self.dry = [np.zeros((n, 2)) for _ in range(layers)]; self.send = [np.zeros((n, 2)) for _ in range(layers)]
        self.L = 0; self.rng = dsp.seed(name); self.meta = {}

    def t(self, beat):
        if self.swing:
            f = beat % 1
            if abs(f - 0.5) < 1e-6: beat += self.swing
        return beat * self.spb

    def put(self, x, beat, g=1.0, send=1.0, L=None):
        L = self.L if L is None else L
        at = self.t(beat)
        add(self.dry[L], x, at, g, wrap=not self.once)
        if send: add(self.send[L], x, at, g * send, wrap=not self.once)

    def n(self, inst, m, beat, dur=1, vel=0.7, g=1.0, send=1.0, hum=0.006, **kw):
        if m is None: return
        j = self.rng.normal(0, hum) / self.spb if hum else 0
        v = float(np.clip(vel + self.rng.normal(0, 0.03), 0.05, 1))
        self.put(note(inst, M(m), dur * self.spb, v, **kw), beat + j, g * db(TRIM.get(inst, 0)), send)

    def ch(self, inst, ms, beat, dur=1, vel=0.7, g=1.0, roll=0.0, **kw):
        for i, m in enumerate(ms): self.n(inst, m, beat + i * roll / self.spb, dur, vel, g / max(1, len(ms)) ** 0.5, **kw)

    def h(self, name, beat, vel=0.8, g=1.0, send=0.7, **kw):
        self.put(hit(name, float(np.clip(vel + self.rng.normal(0, 0.03), 0.05, 1)), **kw), beat, g, send)

    def pat(self, name, pat, bar=0, bars=1, step=0.25, vel=0.8, **kw):
        """'x..x..X.' x normal, X accent, o ghost."""
        p = pat.replace(' ', '').replace('|', '')
        for b in range(bars):
            for i, c in enumerate(p):
                if c in 'xXo': self.h(name, (bar + b) * self.beats + i * step, vel * {'x': 0.8, 'X': 1.0, 'o': 0.45}[c], **kw)

    def seq(self, inst, pat, bar=0, bars=1, step=0.25, dur=None, vel=0.7, tr=0, **kw):
        """pat: list of notes or None per step; '!' prefix or (note, vel) for accents."""
        for b in range(bars):
            for i, m in enumerate(pat):
                if m is None: continue
                v = vel
                if isinstance(m, tuple): m, v = m[0], vel * m[1]
                self.n(inst, M(m) + tr, (bar + b) * self.beats + i * step, dur or step, v, **kw)

    def mel(self, inst, s, beat=0, vel=0.7, tr=0, leg=1.0, **kw):
        """'E4:1.5 G4:.5 r:1 C4+E4:2'"""
        for tok in s.split():
            if tok == '|': continue
            p, _, d = tok.partition(':'); d = float(d or 1)
            if p != 'r':
                ms = [M(q) + tr for q in p.split('+')]
                if len(ms) > 1: self.ch(inst, ms, beat, d * leg, vel, **kw)
                else: self.n(inst, ms[0], beat, d * leg, vel, **kw)
            beat += d
        return beat

    def strings(self, ms, beat, dur, vel=0.6, kind='', **kw):
        """Spread a chord over the string sections by register."""
        for m in ms:
            m = M(m); s = 'cb' if m < 43 else 'vc' if m < 55 else 'vla' if m < 64 else 'vln'
            self.n(s + kind, m, beat, dur, vel, g=kw.get('g', 1.0) / len(ms) ** 0.4, **{k: v for k, v in kw.items() if k != 'g'})

    def brass(self, ms, beat, dur, vel=0.8, kind='', **kw):
        g = kw.pop('g', 1.0)
        for m in ms:
            m = M(m); s = 'tba' if m < 40 else 'tbn' if m < 52 else 'hn' if m < 65 else 'tpt'
            self.n(s + kind, m, beat, dur, vel, g=g / len(ms) ** 0.4, **kw)

    def riser(self, beat, dur, g=0.5, lo=200, hi=6000):
        t = dur * self.spb
        x = dsp.svf(dsp.noise(t), dsp.xramp(t, lo, hi), 2, 'bp') * dsp.ramp(t, 0, 1, 2.5)
        self.put(fade(dsp.widen(x), 0.01, 0.02), beat, g)

    def swell(self, beat, g=0.6, long=False):
        x = hit('swell_l' if long else 'swell', 0.8)
        pk = np.argmax(np.convolve(np.abs(mono(x))[::100], np.ones(40), 'same')) * 100 / SR
        self.put(x, beat - pk / self.spb, g)

    def circ(self, f, x):
        """Run a filter around the loop so the seam stays continuous."""
        if self.once: return f(x)
        k = min(len(x), N(1.0)); return f(np.concatenate([x[-k:], x]))[k:]

    def render(self):
        out = []
        for d, s in zip(self.dry, self.send):
            s = self.circ(lambda x: hp(x, 180), s)
            if self.once: w = dsp.verb(s, self.rt, self.wet, 0.5, 0.025, False, 0.0)
            else:
                w = dsp.verb(s, self.rt, self.wet, 0.5, 0.025, True, 0.0); ww = np.zeros_like(s); add(ww, w, 0, 1, True); w = ww
            out.append(self.circ(lambda x: hp(x, 28), d + w))
        if len(out) > 1:   # the upper layer sits a little above the base, which must still carry a scene alone
            out[1] = out[1] * db(np.clip(dsp.lufs(out[0]) + self.meta.get('lift', 2.0) - dsp.lufs(out[1]), -12, 12))
        # tonal balance: nudge the mix toward a gentle orchestral tilt
        full = mono(sum(out)); S = np.abs(np.fft.rfft(full)) ** 2; f = np.fft.rfftfreq(len(full), 1 / SR); tot = S.sum() + 1e-12
        share = lambda a, b: 10 * np.log10(S[(f >= a) & (f < b)].sum() / tot + 1e-9)
        tone = self.meta.get('tone', 0)
        moves = [('low', 90, np.clip((-7 - share(20, 120)) * 0.6, -4, 5)), ('peak', 280, np.clip((-4.5 - share(150, 500)) * 0.8, -4, 2)),
                 ('peak', 3200, np.clip((-12 + tone - share(2000, 6000)) * 0.6, -4, 5)), ('high', 7000, np.clip((-22 + tone - share(6000, 16000)) * 0.5, -6, 6))]
        def master(x):
            for kind, fc, g in moves:
                if abs(g) > 0.5: x = dsp.eq(x, kind, fc, float(g), 0.7)
            return x
        out = [self.circ(master, o) for o in out]
        full = sum(out); g = db(self.lufs - dsp.lufs(full))
        # shared gain riding keeps the layers summing cleanly
        from scipy.ndimage import maximum_filter1d, uniform_filter1d
        pk = maximum_filter1d(np.abs(full * g).max(1), N(0.02), mode='wrap')
        ride = uniform_filter1d(np.minimum(1, 0.85 / (pk + 1e-9)), N(0.01), mode='wrap')
        res = []
        for o in out:
            o = np.clip(o * g * ride[:, None], -0.95, 0.95)
            if self.once: o = fade(o, 0.005, 2.0)
            res.append(o)
        return res
