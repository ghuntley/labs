"""Plays notes on sampled instruments.

VSCO 2 Community Edition (CC0) supplies the orchestra through a small SFZ player written here.
MuseScore General (MIT), driven through libfluidsynth, supplies what that library lacks:
guitars, saxophones, choir, celesta, accordion, drum kits and the like.
Samples live in $MUS (default /tmp/mus); see setup.sh.
"""
import ctypes, glob, os, re, functools, random
import numpy as np, soundfile as sf, soxr

MUS = os.environ.get('MUS', '/tmp/mus')
VSCO = f'{MUS}/vsco'
SR = 44100


@functools.lru_cache(maxsize=None)
def load(path, most=9.0):
    info = sf.info(path)
    x, sr = sf.read(path, dtype='float32', always_2d=True, frames=int(most * info.samplerate))
    if x.shape[1] == 1: x = np.repeat(x, 2, 1)
    x = x[:, :2]
    if sr != SR: x = soxr.resample(x, sr, SR).astype(np.float32)
    a = np.abs(x).max(1); pk = a.max() + 1e-9
    on = np.argmax(a > pk * 0.02); x = x[max(0, on - 60):]
    return x


def weight(x, kind):
    """Loudness of a note in its sounding part, lightly weighted toward what the ear hears."""
    from scipy import signal
    w = x[:SR // 10] if kind == 'perc' else x[:SR // 4] if kind != 'sus' else x[SR // 5:SR * 2] if len(x) > SR // 2 else x
    m = w.mean(1).astype(np.float64)
    m = m - 0.5 * signal.sosfilt(signal.butter(1, 150, 'low', fs=SR, output='sos'), m)
    m = m + 0.5 * signal.sosfilt(signal.butter(1, 1500, 'high', fs=SR, output='sos'), m)
    return float(np.sqrt((m ** 2).mean()) + 1e-9)


@functools.lru_cache(maxsize=None)
def even(path, kind):
    """Gain that brings one recording to a common level, so velocity alone decides loudness."""
    x = load(path)
    return min(0.08 / weight(x, kind), 1.5 / (np.abs(x).max() + 1e-9))


def repitch(x, ratio, n):
    """Resamples x by ratio, at most n output frames."""
    if abs(ratio - 1) < 1e-4: return x[:n]
    m = min(n, int((len(x) - 2) / ratio))
    if m <= 0: return x[:0]
    p = np.arange(m) * ratio; i = p.astype(np.int64); f = (p - i).astype(np.float32)[:, None]
    return x[i] * (1 - f) + x[i + 1] * f


def extend(x, n):
    """Lengthens a sustained sample by crossfading its middle over itself."""
    if len(x) >= n: return x[:n]
    a, b = int(len(x) * 0.35), int(len(x) * 0.8); seg = x[a:b]; f = min(len(seg) // 3, SR // 2)
    if f < 100: return np.pad(x, ((0, n - len(x)), (0, 0)))
    up = np.sqrt(np.linspace(0, 1, f, dtype=np.float32))[:, None]; dn = up[::-1]
    out = [x[:b - f]]; tail = x[b - f:b]; have = b - f
    while have < n:
        out.append(tail * dn + seg[:f] * up); out.append(seg[f:-f]); tail = seg[-f:]; have += len(seg) - f
    return np.concatenate(out)[:n]


class Sfz:
    def __init__(s, name, kind='sus', gain=0.0, rel=None, att=0.0, skip=0.0):
        s.name, s.kind, s.gain, s.rel, s.att, s.skip = name, kind, gain, rel, att, skip
        s.R = []; G, grp, cur, base = {}, {}, None, ''
        scope = None
        for line in open(f'{VSCO}/{name}.sfz', errors='replace'):
            line = line.split('//')[0].strip()
            if not line: continue
            if line.startswith('<'):
                tag = line[1:line.index('>')]; line = line[line.index('>') + 1:].strip()
                if tag == 'global': G = {}; scope = G
                elif tag == 'group': grp = dict(G); scope = grp
                elif tag == 'region': cur = dict(grp or G); cur['base'] = base; s.R.append(cur); scope = cur
                else: scope = {}
                if not line: continue
            for k, v in re.findall(r'(\w+)=(.*?)(?=\s+\w+=|$)', line):
                if k == 'default_path': base = v.replace('\\', '/')
                elif scope is not None: scope[k] = v
        s.R = [dict(f=f"{VSCO}/{r['base']}{r['sample']}".replace('\\', '/'), lo=int(r['lokey']), hi=int(r['hikey']), c=int(r['pitch_keycenter']) - float(r.get('tune', 0)) / 100,
                    vl=int(r.get('lovel', 0)), vh=int(r.get('hivel', 127)), g=10 ** (float(r.get('volume', 0)) / 20), rel=float(r.get('ampeg_release', 0.3))) for r in s.R if 'sample' in r]
        s.lo, s.hi = min(r['lo'] for r in s.R), max(r['hi'] for r in s.R)
        s.rr = 0; s.norm = None

    def pick(s, key, vel):
        k = min(max(key, s.lo), s.hi)
        c = [r for r in s.R if r['lo'] <= k <= r['hi']]
        if not c: c = sorted(s.R, key=lambda r: abs(r['c'] - k))[:2]
        d = [r for r in c if r['vl'] <= vel <= r['vh']] or sorted(c, key=lambda r: min(abs(r['vl'] - vel), abs(r['vh'] - vel)))[:1]
        s.rr += 1
        return d[s.rr % len(d)]

    def level(s): return 10 ** (s.gain / 20)

    def note(s, key, vel, dur, legato=False, swell=0.0):
        vel = int(min(127, max(1, vel))); r = s.pick(key, vel); x = load(r['f'])
        ratio = 2 ** ((key - r['c']) / 12)
        g = even(r['f'], s.kind) * (1.4 if s.kind != 'sus' else 1) * 10 ** (s.gain / 20) * (vel / 100) ** 1.3
        if s.kind == 'sus':
            rel = s.rel if s.rel is not None else min(r['rel'], 0.6)
            skip = int((0.09 if legato else s.skip) * SR)
            n = int((dur + rel) * SR)
            src = extend(x, int((n + skip) * ratio) + 4)
            y = repitch(src, ratio, n + skip)[skip:].copy()
            e = np.ones(len(y), np.float32)
            a = int((0.07 if legato else s.att) * SR)
            if a: a = min(a, len(y)); e[:a] = np.linspace(0, 1, a) ** 1.5
            h = min(len(y), int(dur * SR))
            if swell and h > 10: e[:h] *= np.linspace(1 - max(0, swell), 1 + min(0, swell), h) if swell > 0 else np.linspace(1, 1 + swell, h)
            if h < len(y): e[h:] *= e[max(0, h - 1)] * np.linspace(1, 0, len(y) - h) ** 2
            return y * (e * g)[:, None]
        # struck or plucked: ring on, damped after `dur` unless left open
        rel = s.rel if s.rel is not None else 0.25
        n = int((dur + rel) * SR) if s.kind == 'damp' else int(min(6, max(dur + 1.5, 1.0)) * SR)
        y = repitch(x, ratio, n).copy()
        if s.kind == 'damp':
            h = int(dur * SR)
            if h < len(y): y[h:] *= (np.linspace(1, 0, len(y) - h, dtype=np.float32) ** 2)[:, None]
        else:
            f = min(len(y), SR // 4); y[-f:] *= np.linspace(1, 0, f, dtype=np.float32)[:, None]
        return y * g


class Hits:
    """Unpitched percussion: a handful of recordings chosen in turn."""
    def __init__(s, pat, gain=0.0, most=4.0, rate=1.0):
        s.files = sorted(f for p in pat.split('|') for f in glob.glob(f'{VSCO}/{p}'))
        assert s.files, pat
        s.gain, s.most, s.rate, s.i = gain, most, rate, 0

    def note(s, key, vel, dur, legato=False, swell=0.0):
        s.i += 1; x = load(s.files[s.i % len(s.files)], s.most)
        y = repitch(x, s.rate * 2 ** ((key - 60) / 12), int(s.most * SR)).copy()
        f = min(len(y), SR // 10); y[-f:] *= np.linspace(1, 0, f, dtype=np.float32)[:, None]
        return y * min(1.2 / (np.abs(y).max() + 1e-9), 0.16 / weight(y, 'perc')) * 10 ** (s.gain * 0.6 / 20) * (vel / 100) ** 1.4


class Fluid:
    _lib = _syn = None

    @classmethod
    def syn(cls):
        if cls._syn is None:
            L = cls._lib = ctypes.CDLL('libfluidsynth.so.3')
            for f in ('new_fluid_settings', 'new_fluid_synth'): getattr(L, f).restype = ctypes.c_void_p
            L.fluid_settings_setnum.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_double]
            L.fluid_settings_setint.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
            L.new_fluid_synth.argtypes = [ctypes.c_void_p]
            L.fluid_synth_sfload.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
            for f, n in (('noteon', 3), ('noteoff', 2), ('cc', 3), ('program_select', 4), ('pitch_bend', 2), ('all_sounds_off', 1), ('set_channel_type', 2)):
                getattr(L, 'fluid_synth_' + f).argtypes = [ctypes.c_void_p] + [ctypes.c_int] * n
            L.fluid_synth_set_gain.argtypes = [ctypes.c_void_p, ctypes.c_float]
            L.fluid_synth_write_float.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_void_p, ctypes.c_int, ctypes.c_int]
            st = L.new_fluid_settings()
            L.fluid_settings_setnum(st, b'synth.sample-rate', SR); L.fluid_settings_setint(st, b'synth.reverb.active', 0); L.fluid_settings_setint(st, b'synth.chorus.active', 0)
            L.fluid_settings_setint(st, b'synth.polyphony', 512)
            cls._syn = L.new_fluid_synth(st); cls._sf = L.fluid_synth_sfload(cls._syn, f'{MUS}/MuseScore_General.sf2'.encode(), 1)
            L.fluid_synth_set_gain(cls._syn, 0.5)
        return cls._lib, cls._syn

    @classmethod
    def render(cls, prog, bank, notes, n):
        """notes: [(t, dur, key, vel)] -> stereo."""
        L, S = cls.syn(); ch = 9 if bank == 128 else 0
        L.fluid_synth_all_sounds_off(S, -1)
        L.fluid_synth_program_select(S, ch, cls._sf, bank, prog)
        for cc, v in ((7, 110), (10, 64), (11, 127), (91, 0), (93, 0)): L.fluid_synth_cc(S, ch, cc, v)
        ev = sorted([(int(t * SR), 1, k, v) for t, d, k, v in notes] + [(int((t + max(0.02, d)) * SR), 0, k, 0) for t, d, k, v in notes])
        out = np.zeros((n, 2), np.float32); at = 0
        def run(to):
            nonlocal at
            to = min(to, n)
            if to > at:
                p = out.ctypes.data + at * 8; L.fluid_synth_write_float(S, to - at, p, 0, 2, p, 1, 2); at = to
        for t, on, k, v in ev:
            run(max(0, t))
            if on: L.fluid_synth_noteon(S, ch, int(k), int(min(127, max(1, v))))
            else: L.fluid_synth_noteoff(S, ch, int(k))
        run(n); L.fluid_synth_all_sounds_off(S, -1)
        return out


class GM:
    def __init__(s, prog, bank=0, gain=0.0, kind='sus'):
        s.prog, s.bank, s.gain, s.kind, s.norm = prog, bank, gain, kind, None

    def level(s):
        if s.norm is None:
            if s.bank == 128:  # levelled on a plain beat
                beat = [(i * .25, .1, 42, 80) for i in range(8)] + [(0, .2, 36, 100), (1, .2, 36, 100), (.5, .2, 38, 100), (1.5, .2, 38, 100)]
                x = Fluid.render(s.prog, 128, beat, SR * 2); s.norm = min(0.07 / weight(x, 'sus'), 0.45 / (np.abs(x).max() + 1e-9))
            else:
                ks = (48, 60, 72) if s.prog not in (32, 33, 34, 35, 36, 38, 39, 43, 58) else (36, 40, 45)
                v = []
                for k in ks:
                    v.append(weight(Fluid.render(s.prog, s.bank, [(0, 1.0, k, 100)], SR), s.kind))
                s.norm = (0.07 if s.prog in (32, 33, 34, 38) else 0.13 if s.kind != 'sus' else 0.08) / (np.median(v) + 1e-9)
        return s.norm * 10 ** (s.gain * (1 if s.bank == 128 else 0.6) / 20)  # trims were set before weighting

    def render(s, notes, n): return Fluid.render(s.prog, s.bank, notes, n) * s.level()


P1, W1, M1 = 'VSCO 1 Percussion/drums', 'VSCO 1 Percussion/varWood', 'VSCO 1 Percussion/varMetal/various'
PC = 'Percussion'
# name: (maker, pan -1..1, reverb send)
DEFS = {
    'vln': (lambda: Sfz('ViolinEnsSusVib', att=0.03), -0.45, 0.32), 'vla': (lambda: Sfz('ViolaEnsSusVib', att=0.03), 0.1, 0.32),
    'vc': (lambda: Sfz('CelloEnsSusVib', att=0.03), 0.4, 0.3), 'cb': (lambda: Sfz('ContrabassSusVB', gain=-3, att=0.03), 0.3, 0.22),
    'vln_s': (lambda: Sfz('ViolinEnsSpic', 'hit', -2), -0.45, 0.28), 'vla_s': (lambda: Sfz('ViolaEnsSpic', 'hit', -2), 0.1, 0.28),
    'vc_s': (lambda: Sfz('CelloEnsSpic', 'hit', -1), 0.4, 0.25), 'cb_s': (lambda: Sfz('ContrabassSpic', 'hit', -4), 0.3, 0.2),
    'vln_p': (lambda: Sfz('ViolinEnsPizz', 'hit', -2), -0.4, 0.3), 'vla_p': (lambda: Sfz('ViolaEnsPizz', 'hit', -2), 0.1, 0.3),
    'vc_p': (lambda: Sfz('CelloEnsPizz', 'hit', -3), 0.35, 0.28), 'cb_p': (lambda: Sfz('ContrabassPizz', 'hit', -6), 0.2, 0.2),
    'vln_t': (lambda: Sfz('ViolinEnsTrem', gain=-3), -0.4, 0.32), 'vla_t': (lambda: Sfz('ViolaEnsTrem', gain=-3), 0.1, 0.32),
    'vc_t': (lambda: Sfz('CelloEnsTrem', gain=-3), 0.4, 0.3), 'cb_t': (lambda: Sfz('ContrabassTrem', gain=-3), 0.3, 0.25),
    'solo': (lambda: Sfz('SViolinVib', att=0.02), -0.15, 0.3), 'solo_s': (lambda: Sfz('SViolinSpic', 'hit', -2), -0.15, 0.25), 'solo_p': (lambda: Sfz('SViolinPizz', 'hit', -2), -0.15, 0.25),
    'fl': (lambda: Sfz('FluteSusVib', rel=0.25), -0.15, 0.32), 'fl_s': (lambda: Sfz('FluteStac', 'hit', -2), -0.15, 0.3),
    'picc': (lambda: Sfz('PiccoloSus', gain=-5, rel=0.2), -0.2, 0.3), 'picc_s': (lambda: Sfz('PiccoloStac', 'hit', -6), -0.2, 0.3),
    'ob': (lambda: Sfz('OboeSusVib', gain=-2, rel=0.25), 0.15, 0.32), 'ob_s': (lambda: Sfz('OboeStac', 'hit', -3), 0.15, 0.3),
    'cl': (lambda: Sfz('ClarinetSus', rel=0.25), -0.25, 0.3), 'cl_s': (lambda: Sfz('ClarinetStac', 'hit', -2), -0.25, 0.3),
    'bsn': (lambda: Sfz('BassoonSus', rel=0.25), 0.25, 0.28), 'bsn_s': (lambda: Sfz('BassoonStac', 'hit', -1), 0.25, 0.28),
    'hn': (lambda: Sfz('FHornSus', rel=0.4), -0.3, 0.4), 'hn_s': (lambda: Sfz('FHornStac', 'hit', -1), -0.3, 0.38), 'hn_m': (lambda: Sfz('FHornMute', gain=-3), -0.3, 0.4),
    'tpt': (lambda: Sfz('TrumpetSus', gain=-3, rel=0.3), 0.2, 0.32), 'tpt_s': (lambda: Sfz('TrumpetStac', 'hit', -4), 0.2, 0.3),
    'tpt_m': (lambda: Sfz('TrumpetHarmonMuteSus', gain=-4, rel=0.25), 0.2, 0.3), 'tpt_sm': (lambda: Sfz('TrumpetStraightMuteSus', gain=-4, rel=0.2), 0.2, 0.3),
    'tbn': (lambda: Sfz('TromboneSus', gain=-2, rel=0.3), 0.35, 0.32), 'tbn_s': (lambda: Sfz('TromboneStac', 'hit', -2), 0.35, 0.3),
    'tuba': (lambda: Sfz('TubaSus', rel=0.3), 0.3, 0.25), 'tuba_s': (lambda: Sfz('TubaStac', 'hit', -5), 0.3, 0.25),
    'harp': (lambda: Sfz('Harp', 'hit', -1), -0.5, 0.35), 'glock': (lambda: Sfz('Glockenspiel', 'hit', -9), -0.3, 0.4), 'xylo': (lambda: Sfz('Xylophone', 'hit', -6), 0.3, 0.3),
    'mar': (lambda: Sfz('Marimba', 'hit', -3), 0.25, 0.3), 'bells': (lambda: Sfz('TubularBells', 'hit', -8), 0.4, 0.4),
    'timp': (lambda: Sfz('Timpani', 'hit', -3), 0.0, 0.3), 'timp_r': (lambda: Sfz('TimpaniRolls', gain=-3, rel=0.5), 0.0, 0.3),
    'pno': (lambda: Sfz('UprightPiano', 'damp', -1, rel=0.4), 0.0, 0.25), 'organ': (lambda: Sfz('OrganQuiet', gain=-3), 0.0, 0.4),
    # MuseScore General
    'grand': (lambda: GM(0, kind='hit', gain=-1), 0.0, 0.25), 'honky': (lambda: GM(3, kind='hit', gain=-3), 0.1, 0.2), 'ep': (lambda: GM(4, kind='hit', gain=-3), -0.2, 0.25),
    'hpsd': (lambda: GM(6, kind='hit', gain=-6), 0.3, 0.25), 'cel': (lambda: GM(8, kind='hit', gain=-5), 0.35, 0.4), 'mbox': (lambda: GM(10, kind='hit', gain=-7), 0.2, 0.4),
    'vib': (lambda: GM(11, kind='hit', gain=-5), -0.3, 0.35), 'dulc': (lambda: GM(15, kind='hit', gain=-5), 0.3, 0.3), 'hammond': (lambda: GM(16, gain=-7), -0.3, 0.2),
    'acc': (lambda: GM(21, gain=-6), 0.25, 0.22), 'harmonica': (lambda: GM(22, gain=-8), 0.2, 0.25),
    'gtr': (lambda: GM(24, kind='hit', gain=-1), -0.25, 0.22), 'gtr2': (lambda: GM(24, kind='hit', gain=-2), 0.3, 0.22), 'steel': (lambda: GM(25, kind='hit', gain=-3), 0.3, 0.2),
    'jgtr': (lambda: GM(26, kind='hit', gain=-3), 0.3, 0.2), 'egtr': (lambda: GM(27, kind='hit', gain=-4), -0.4, 0.22), 'mgtr': (lambda: GM(28, kind='hit', gain=-4), 0.4, 0.15),
    'odgtr': (lambda: GM(29, gain=-9), -0.45, 0.18), 'dgtr': (lambda: GM(30, gain=-10), 0.45, 0.15),
    'ubass': (lambda: GM(32, kind='hit', gain=0), 0.0, 0.1), 'ebass': (lambda: GM(33, kind='hit', gain=-1), 0.0, 0.05), 'pbass': (lambda: GM(34, kind='hit', gain=-1), 0.0, 0.05),
    'sbass': (lambda: GM(38, gain=-5), 0.0, 0.05), 'choir': (lambda: GM(52, gain=-4), 0.0, 0.45), 'ooh': (lambda: GM(53, gain=-4), 0.0, 0.45),
    'brass': (lambda: GM(61, gain=-5), 0.1, 0.25), 'sbrass': (lambda: GM(62, gain=-9), -0.2, 0.25),
    'asax': (lambda: GM(65, gain=-5), -0.2, 0.25), 'tsax': (lambda: GM(66, gain=-5), 0.2, 0.25), 'bsax': (lambda: GM(67, gain=-5), 0.3, 0.2),
    'eh': (lambda: GM(69, gain=-4), 0.2, 0.35), 'rec': (lambda: GM(74, gain=-6), -0.2, 0.3), 'pan': (lambda: GM(75, gain=-6), 0.2, 0.35), 'whistle': (lambda: GM(78, gain=-10), 0.1, 0.3),
    'ocarina': (lambda: GM(79, gain=-7), 0.1, 0.35), 'lead': (lambda: GM(81, gain=-11), 0.1, 0.3), 'sq': (lambda: GM(80, gain=-12), -0.1, 0.3),
    'pad': (lambda: GM(89, gain=-7), 0.0, 0.4), 'poly': (lambda: GM(90, gain=-9), 0.0, 0.3), 'glass': (lambda: GM(92, gain=-8), 0.0, 0.45), 'halo': (lambda: GM(94, gain=-8), 0.0, 0.45),
    'sweep': (lambda: GM(95, gain=-9), 0.0, 0.4), 'crystal': (lambda: GM(98, kind='hit', gain=-10), 0.3, 0.45), 'banjo': (lambda: GM(105, kind='hit', gain=-6), 0.35, 0.18),
    'fiddle': (lambda: GM(110, gain=-7), -0.3, 0.22), 'kalimba': (lambda: GM(108, kind='hit', gain=-5), 0.3, 0.3), 'sstr': (lambda: GM(50, gain=-8), 0.0, 0.3),
    'kit': (lambda: GM(0, 128, -3), 0.0, 0.12), 'kit80': (lambda: GM(16, 128, -3), 0.0, 0.2), 'brush': (lambda: GM(40, 128, 0), 0.0, 0.15), 'okit': (lambda: GM(48, 128, -3), 0.0, 0.25),
    # percussion
    'bd': (lambda: Hits(f'{PC}/BDrumNewhit_v[4-7]*', 0), 0.0, 0.3), 'bd_s': (lambda: Hits(f'{PC}/BDrumNewhit_v[1-3]*', -6), 0.0, 0.3),
    'sn': (lambda: Hits(f'{PC}/Snare2-HitSN_v[5-9]*', -8, 1.5), -0.15, 0.28), 'sn_s': (lambda: Hits(f'{PC}/Snare2-HitSN_v[1-3]*|{PC}/Snare2-taps_v[2-4]*', -12, 1), -0.15, 0.28),
    'sn_r': (lambda: Hits(f'{PC}/Snare2-rollSN_v[3-5]*', -10, 3), -0.15, 0.3), 'msn': (lambda: Hits(f'{P1}/snare/drum3_marching/*', -9, 1), -0.1, 0.25),
    'crash': (lambda: Hits(f'{PC}/cymbal-crash1_[mf]*', -9, 5), 0.3, 0.3), 'cym': (lambda: Hits(f'{PC}/susCymb1-hit_[mf]p*', -12, 5), -0.3, 0.3),
    'swell': (lambda: Hits(f'{PC}/susCymb1-cresc-Short*', -10, 6), 0.2, 0.3), 'gong': (lambda: Hits(f'{PC}/gongHit_[mf]*.wav', -8, 7), 0.3, 0.35),
    'taiko': (lambda: Hits(f'{P1}/other/ethnic/giant/mallet/*_f*|{"%s/other/ethnic/giant/sticks/*_f_*" % P1}', 0, 3), -0.1, 0.3),
    'taiko2': (lambda: Hits(f'{P1}/other/ethnic/giant/sticks/*_f*', -3, 2.5, 1.2), 0.25, 0.3),
    'tom': (lambda: Hits(f'{P1}/tenor/tenor_lower/tenor_f*', -5, 1.5), -0.3, 0.25), 'tom2': (lambda: Hits(f'{P1}/tenor/tenor_higher/*_f*', -6, 1.5), 0.3, 0.25),
    'frame': (lambda: Hits(f'{P1}/other/ethnic/congo/open/*Low*f*|{P1}/other/ethnic/congo/open/*Low*mp*', -6, 1.5), -0.2, 0.25),
    'frame2': (lambda: Hits(f'{P1}/other/ethnic/congo/muted/*High*|{P1}/other/ethnic/congo/open/*High*', -9, 1), 0.25, 0.25),
    'tamb': (lambda: Hits(f'{PC}/Tamb1-Hit*', -14, 1), 0.4, 0.2), 'tri': (lambda: Hits(f'{PC}/Triangle3-Hit_v*', -16, 2.5), 0.45, 0.3),
    'shaker': (lambda: Hits(f"{W1}/Camo's Shaker/*", -15, 0.6), -0.4, 0.15), 'cabasa': (lambda: Hits(f'{M1}/cabasa_[0-9]*', -15, 0.6), 0.4, 0.15),
    'clave': (lambda: Hits(f'{PC}/Claves1*', -13, 0.6), 0.35, 0.2), 'wood': (lambda: Hits(f'{W1}/wood_click_f*|{W1}/wood_click_mp*', -12, 0.6), -0.3, 0.25),
    'cast': (lambda: Hits(f'{W1}/wood_click[23]*', -12, 0.5, 1.5), 0.35, 0.2),
    'conga': (lambda: Hits(f'{PC}/Conga-HitN_v[2-3]*', -8, 1), -0.3, 0.18), 'conga_t': (lambda: Hits(f'{PC}/Conga-Tap1*|{PC}/Quinto-Tap1*', -12, 0.6), -0.3, 0.18),
    'quinto': (lambda: Hits(f'{PC}/Quinto-HitN_v[2-3]*', -9, 1), -0.2, 0.18), 'tumba': (lambda: Hits(f'{PC}/Tumba-HitN_v[2-3]*', -8, 1), -0.4, 0.18),
    'bongo': (lambda: Hits(f'{P1}/other/Bongos/High*', -11, 0.8), 0.3, 0.18), 'bongo2': (lambda: Hits(f'{P1}/other/Bongos/Low*', -11, 0.8), 0.3, 0.18),
    'cowbell': (lambda: Hits(f'{PC}/Cowbell1_Hit_v[1-2]*', -15, 0.8), 0.2, 0.18), 'guiro': (lambda: Hits(f'{W1}/guiro_short*', -15, 0.8), 0.45, 0.15),
    'guiro_l': (lambda: Hits(f'{W1}/guiro_long*', -15, 1.2), 0.45, 0.15), 'anvil': (lambda: Hits(f'{PC}/Anvil*', -14, 1.5), 0.4, 0.3),
    'brake': (lambda: Hits(f'{PC}/BrakeDrum1*', -16, 1.5), -0.4, 0.3), 'sleigh': (lambda: Hits(f'{PC}/Sleighbells*', -14, 1.5), 0.4, 0.25),
    'chimes': (lambda: Hits(f'{M1}/windchimes_[as]*', -13, 5), 0.3, 0.4), 'tree': (lambda: Hits(f'{PC}/BellTree*', -14, 4), -0.3, 0.4),
    'slap': (lambda: Hits(f'{W1}/slapstick[123]*', -10, 1), 0.2, 0.3), 'ratchet': (lambda: Hits(f'{PC}/Ratchet1-Fast*', -14, 1.5), -0.3, 0.25),
    'log': (lambda: Hits(f'{PC}/LogDrumLo*', -8, 1), -0.3, 0.25), 'log2': (lambda: Hits(f'{PC}/LogDrumHi*', -10, 1), 0.3, 0.25),
    'clap': (lambda: GM(0, 128, -3), 0.0, 0.2),
}
_inst = {}


def inst(name):
    if name not in _inst: _inst[name] = DEFS[name][0]()
    return _inst[name]
