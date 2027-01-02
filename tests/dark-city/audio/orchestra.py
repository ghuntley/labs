"""A small expressive sampler over the CC0 orchestral libraries fetched by fetch.py."""
import os, re, glob, json, struct, subprocess, functools, hashlib
import numpy as np
import soundfile as sf
from dsp import *
from numba_filters import read

LIB = f'{WORK}/lib'
V, L = 'vsco/', 'vcsl/'
STR, WW, BR = V + 'Strings/', V + 'Woodwinds/', V + 'Brass/'
ID, MB = L + 'Idiophones/Struck Idiophones/', L + 'Membranophones/Struck Membranophones/'

# name: (folder, kind, options)   kind s = sustained, h = struck or plucked
# rel release s, att extra attack s, leg legato crossfade s, vib added vibrato cents, pan, gain dB, rng playable range
DEFS = {
    'vln': (STR + 'Violin Section/susVib', 's', dict(rel=.45, leg=.16, pan=-.45, lo=55, hi=96)),
    'vla': (STR + 'Viola Section/susvib', 's', dict(rel=.45, leg=.16, pan=.15, lo=48, hi=86)),
    'vc': (STR + 'Cello Section/susvib', 's', dict(rel=.5, leg=.18, pan=.4, lo=36, hi=76)),
    'cb': (STR + 'Solo Contrabass/SusVib', 's', dict(rel=.5, leg=.2, pan=.25, lo=26, hi=60, ens=2)),
    'cbn': (STR + 'Solo Contrabass/SusNV', 's', dict(rel=.5, leg=.2, pan=.25, lo=26, hi=60, ens=2)),
    'vlnT': (STR + 'Violin Section/Trem', 's', dict(rel=.4, leg=.2, pan=-.4, lo=55, hi=96)),
    'vlaT': (STR + 'Viola Section/trem', 's', dict(rel=.4, leg=.2, pan=.15, lo=48, hi=86)),
    'vcT': (STR + 'Cello Section/trem', 's', dict(rel=.4, leg=.2, pan=.4, lo=36, hi=76)),
    'cbT': (STR + 'Solo Contrabass/Trem', 's', dict(rel=.4, leg=.2, pan=.25, lo=26, hi=60, ens=2)),
    'vlnS': (STR + 'Violin Section/Spic', 'h', dict(pan=-.45, lo=55, hi=96, max=1.0)),
    'vlaS': (STR + 'Viola Section/spic', 'h', dict(pan=.15, lo=48, hi=86, max=1.0)),
    'vcS': (STR + 'Cello Section/spic', 'h', dict(pan=.35, lo=36, hi=76, max=1.2)),
    'cbS': (STR + 'Solo Contrabass/Spic', 'h', dict(pan=.2, lo=26, hi=60, max=1.2, ens=2)),
    'vlnP': (STR + 'Violin Section/Pizz', 'h', dict(pan=-.45, lo=55, hi=96, max=1.5)),
    'vlaP': (STR + 'Viola Section/pizz', 'h', dict(pan=.15, lo=48, hi=86, max=1.5)),
    'vcP': (STR + 'Cello Section/pizzT', 'h', dict(pan=.35, lo=36, hi=76, max=2)),
    'cbP': (STR + 'Solo Contrabass/Pizz', 'h', dict(pan=.2, lo=26, hi=60, max=2.5)),
    'solo': (STR + 'Solo Violin/Arco Vib', 's', dict(rel=.4, leg=.12, pan=-.1, lo=55, hi=98, glide=.035)),
    'soloT': (STR + 'Solo Violin/Trem', 's', dict(rel=.4, leg=.15, pan=-.1, lo=55, hi=98)),
    'harp': (STR + 'Harp', 'h', dict(pan=-.3, lo=28, hi=100, max=5, ring=True)),
    'clar': (WW + 'Clarinet/susLong', 's', dict(rel=.18, leg=.07, pan=-.1, lo=50, hi=91, vib=5, glide=.03)),
    'clarS': (WW + 'Clarinet/stac', 'h', dict(pan=-.1, lo=50, hi=91, max=.8)),
    'bclar': (WW + 'Clarinet/susLong', 's', dict(rel=.25, leg=.09, pan=.1, lo=34, hi=70, down=12)),
    'oboe': (WW + 'Oboe/Vib', 's', dict(rel=.2, leg=.08, pan=.1, lo=58, hi=91)),
    'flute': (WW + 'Flute/susvib', 's', dict(rel=.25, leg=.09, pan=-.15, lo=60, hi=96)),
    'bsn': (WW + 'Bassoon/vib', 's', dict(rel=.2, leg=.08, pan=.15, lo=34, hi=72)),
    'bsnS': (WW + 'Bassoon/stac', 'h', dict(pan=.15, lo=34, hi=72, max=.8)),
    'horn': (BR + 'F Horn/sus', 's', dict(rel=.35, leg=.12, pan=-.25, lo=36, hi=77, ens=2)),
    'horn1': (BR + 'F Horn/sus', 's', dict(rel=.35, leg=.12, pan=-.2, lo=36, hi=77)),
    'hornS': (BR + 'F Horn/stac', 'h', dict(pan=-.25, lo=36, hi=77, max=1.2, ens=2)),
    'hornM': (BR + 'F Horn/mute', 's', dict(rel=.3, leg=.12, pan=-.25, lo=36, hi=77)),
    'tbn': (BR + 'Tenor Trombone/sus', 's', dict(rel=.3, leg=.1, pan=.3, lo=34, hi=72, ens=2)),
    'tbnS': (BR + 'Tenor Trombone/stac', 'h', dict(pan=.3, lo=34, hi=72, max=1.2, ens=2)),
    'tuba': (BR + 'Tuba/sus', 's', dict(rel=.3, leg=.12, pan=.15, lo=26, hi=60)),
    'tubaS': (BR + 'Tuba/stac', 'h', dict(pan=.15, lo=26, hi=60, max=1.2)),
    'tpt': (BR + 'Trumpet/susvib', 's', dict(rel=.25, leg=.08, pan=.1, lo=54, hi=84, glide=.04)),
    'tptS': (BR + 'Trumpet/stac', 'h', dict(pan=.15, lo=54, hi=84, max=1.0)),
    'mute': (BR + 'Trumpet/harmonM-sus', 's', dict(rel=.25, leg=.08, pan=.05, lo=54, hi=84, vib=9, glide=.035)),
    'mute2': (BR + 'Trumpet/straightM-sus', 's', dict(rel=.25, leg=.08, pan=.05, lo=54, hi=84, vib=9, glide=.03)),
    'tenor': (L + 'Aerophones/Reed Aerophones/Tenor Saxophone/Non-Vibrato', 's', dict(rel=.15, leg=.07, pan=0, lo=44, hi=80, vib=16, glide=.035, jazz=1)),
    'tenorS': (L + 'Aerophones/Reed Aerophones/Tenor Saxophone/Staccato', 'h', dict(pan=0, lo=44, hi=80, max=.8)),
    'alto': ('alto/Samples/alto', 's', dict(rel=.15, leg=.07, pan=.05, lo=49, hi=81, vib=16, glide=.035, jazz=1)),
    'acc': ('acc', 's', dict(rel=.12, leg=.04, pan=0, lo=40, hi=90, att=.03)),
    'organ': (L + 'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet', 's', dict(rel=.6, leg=.1, pan=0, lo=36, hi=96)),
    'pedal': (L + 'Aerophones/Edge-blown Aerophones/Pipe Organ/Loud Pedal', 's', dict(rel=.6, leg=.1, pan=0, lo=24, hi=60)),
    'glass': (L + 'Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow', 's', dict(rel=1.0, leg=.4, att=.3, pan=0, lo=60, hi=100)),
    'bowed': (ID + 'Vibraphone/Bowed', 's', dict(rel=1.2, leg=.4, att=.2, pan=.2, lo=50, hi=92)),
    'psaltery': (L + 'Chordophones/Zithers/Psaltery, Bowed and Plucked/LongBow', 's', dict(rel=.8, leg=.3, att=.1, pan=-.2, lo=60, hi=100)),
    'piano': (L + 'Chordophones/Zithers/Grand Piano, Steinway B/Sus', 'h', dict(pan=0, lo=24, hi=100, max=7, rel=.35, damped=True)),
    'upright': (L + 'Chordophones/Zithers/Upright Piano, Knight/Sustains', 'h', dict(pan=-.1, lo=28, hi=100, max=6, rel=.3, damped=True)),
    'bass': ('bass/pizz', 'h', dict(pan=0, lo=28, hi=60, max=2.5, rel=.12, damped=True)),
    'vibes': (ID + 'Vibraphone/Soft Mallets', 'h', dict(pan=.25, lo=53, hi=89, max=5, rel=.6, damped=True)),
    'marimba': (ID + 'Marimba', 'h', dict(pan=-.25, lo=45, hi=96, max=2)),
    'xylo': (ID + 'Xylophone/Medium Mallets', 'h', dict(pan=-.2, lo=65, hi=108, max=1)),
    'glock': (ID + 'Glockenspiel', 'h', dict(pan=.2, lo=79, hi=108, max=3)),
    'chimes': (ID + 'Hand Chimes', 'h', dict(pan=.2, lo=60, hi=96, max=4)),
    'bells': (ID + 'Tubular Bells 2', 'h', dict(pan=.1, lo=55, hi=90, max=8)),
    'timp': (V + 'Percussion/Timpani', 'h', dict(pan=-.1, lo=36, hi=57, max=4)),
    'timpR': (V + 'Percussion/Timpani/Rolls', 's', dict(pan=-.1, lo=36, hi=57, rel=.8, leg=.3)),
    # epic-choir (derived from VocalSet)
    'choir': ('choir:ah', 's', dict(rel=.7, leg=.22, att=.08, pan=0, lo=40, hi=80, rise=.25, flat=.5)),
    'ooh': ('choir:oo', 's', dict(rel=.8, leg=.25, att=.15, pan=0, lo=40, hi=80, rise=.3, flat=.5)),
    'oh': ('choir:oh', 's', dict(rel=.7, leg=.22, att=.1, pan=0, lo=40, hi=80, rise=.25, flat=.5)),
    'men': ('choir:oh:men', 's', dict(rel=.6, leg=.2, att=.06, pan=0, lo=38, hi=66, rise=.2, flat=.5)),
    # rendered once from the MuseScore General soundfont
    'celesta': ('gm:0:8', 'h', dict(pan=.2, lo=60, hi=108, max=3)),
    'musicbox': ('gm:0:10', 'h', dict(pan=.1, lo=60, hi=100, max=3)),
    'bari': ('gm:0:67', 's', dict(rel=.15, leg=.07, pan=-.2, lo=36, hi=69, vib=10)),
}
TIMP = {1: 41.5, 2: 46.8, 3: 49.5, 4: 52.4, 5: 54.6}  # measured principal tone of each drum
# Most libraries name middle C "C3". Exceptions, checked against their SFZ maps and spectra:
OCTAVE = {'solo': 0, 'harp': 0, 'acc': -12, 'piano': 0, 'bass': 0, 'pedal': 0, 'choir': 0, 'ooh': 0, 'oh': 0, 'men': 0}
FIX = {'DCClar_susLong_F#5': -1}
RAW = {'choir', 'ooh', 'oh', 'men', 'piano', 'upright', 'timp', 'timpR', 'bells', 'harp'}  # trust the recorded tuning

NOTE = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}
DYN = {'ppp': 0, 'pp': 1, 'p': 2, 'soft': 2, 'quiet': 2, 'mp': 3, 'mf': 4, 'med': 4, 'medium': 4, 'f': 5, 'loud': 5, 'ff': 6, 'fff': 7}


def midi(name):
    if isinstance(name, (int, float, np.integer, np.floating)): return name
    m = re.fullmatch(r'([A-Ga-g])([#b]*)(-?\d)', name)
    if not m: raise ValueError(name)
    return 12 * (int(m[3]) + 1) + NOTE[m[1].lower()] + m[2].count('#') - m[2].count('b')


def parse(fn):
    b = os.path.splitext(os.path.basename(fn))[0]
    m = re.search(r'(?:^|[_ ])([A-Ga-g])([#b]?)(-?\d)(?=$|_)', b)
    note = 12 * (int(m[3]) + 1) + NOTE[m[1].lower()] + {'#': 1, 'b': -1, '': 0}[m[2]] if m else None
    v = re.search(r'_vl?(\d)(?:_|$)', b)
    if v: vel = int(v[1])
    else:
        vel = 3
        for tok in b.split('_'):
            if tok in DYN: vel = DYN[tok]
        if 'pizz_' in b and re.search(r'_[pmf][a-d]$', b): vel = {'p': 2, 'm': 4, 'f': 5}[b[-2]]
    t = re.search(r'Timpani(\d)', b)
    return note, vel, int(t[1]) if t else None


def spectrum(x):
    n = 1 << 17; seg = x[:n] * np.hanning(min(len(x), n))
    return np.abs(np.fft.rfft(seg, n)), SR / n


def fine(S, df, m):
    """Cents offset of the recorded pitch from m."""
    f0 = float(hz(m)); acc = wsum = 0
    for h in range(1, 7):
        f = f0 * h
        if f > 5000: break
        i, w = int(round(f / df)), max(3, int(f * .035 / df))
        seg = S[i - w:i + w + 1]; j = int(seg.argmax())
        if 0 < j < len(seg) - 1:
            a, b, c = np.log(seg[j - 1:j + 2] + 1e-9); d = .5 * (a - c) / (a - 2 * b + c - 1e-12)
            cents = 1200 * np.log2((i - w + j + d) * df / f); acc += cents * seg[j]; wsum += seg[j]
    return acc / wsum if wsum else 0


def readwav(fn, maxlen=14):
    info = sf.info(fn); x, sr = sf.read(fn, frames=int(maxlen * info.samplerate), dtype='float32', always_2d=True)
    if x.shape[1] == 1: x = np.repeat(x, 2, 1)
    x = x[:, :2]
    if sr != SR:
        from scipy.signal import resample_poly
        from math import gcd
        g = gcd(sr, SR); x = f32(resample_poly(x, SR // g, sr // g, axis=0))
    return x


def gm_render(notes, bank, prog, length, path):
    """notes: [(start s, dur s, pitch, vel)] through FluidSynth, dry."""
    tpb = 960  # 120 bpm -> 1920 ticks/s
    def vlq(n):
        o = [n & 127]; n >>= 7
        while n: o.append((n & 127) | 128); n >>= 7
        return bytes(reversed(o))
    ch = 9 if bank == 128 else 0
    ev = [(0, 0, bytes([0xB0 | ch, 0, bank % 128])), (0, 0, bytes([0xC0 | ch, prog])), (0, 0, bytes([0xB0 | ch, 91, 0])), (0, 0, bytes([0xB0 | ch, 93, 0]))]
    for t, d, p, v in notes:
        ev += [(int(t * 1920) + 10, 2, bytes([0x90 | ch, p, v])), (int((t + d) * 1920) + 10, 1, bytes([0x80 | ch, p, 0]))]
    ev.append((int(length * 1920), 3, b'\xff\x2f\x00')); ev.sort(key=lambda e: e[:2])
    out, now = bytearray(), 0
    for t, _, m in ev: out += vlq(t - now) + m; now = t
    mid = path + '.mid'; open(mid, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, tpb) + b'MTrk' + struct.pack('>I', len(out)) + out)
    subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.6', '-r', str(SR), '-F', path, f'{WORK}/MuseScore_General.sf2', mid], check=True, capture_output=True)
    os.remove(mid)


def gm_bank(name, bank, prog, kind, lo, hi):
    d = f'{LIB}/gm/{name}'
    if not os.path.isdir(d):
        os.makedirs(d + '.tmp', exist_ok=True)
        ps = list(range(lo, hi + 1, 3)); step = 8 if kind == 's' else 4; hold = 6.5 if kind == 's' else 3
        gm_render([(i * step, hold, p, 90) for i, p in enumerate(ps)], bank, prog, len(ps) * step + 1, d + '.tmp/all.wav')
        x = readwav(d + '.tmp/all.wav', 10000); os.remove(d + '.tmp/all.wav')
        for i, p in enumerate(ps): sf.write(f'{d}.tmp/n{p}.wav', x[i * step * SR:(i + 1) * step * SR], SR, subtype='PCM_24')
        os.replace(d + '.tmp', d)
    return d


CACHE = f'{WORK}/analysis.json'
_an = json.load(open(CACHE)) if os.path.exists(CACHE) else {}


def _body(x, kind):
    e = follow(x, .02); top = e.max()
    on = int(np.argmax(e > top * (.03 if kind == 's' else .05)))
    on = max(0, on - N(.01 if kind == 's' else .003))
    return on, e, top


class Inst:
    def __init__(s, name):
        folder, s.kind, s.o = DEFS[name]; s.name = name; o = s.o
        if folder.startswith('gm:'):
            _, b, p = folder.split(':'); folder = gm_bank(name, int(b), int(p), s.kind, o['lo'], o['hi'])
            files = sorted(glob.glob(folder + '/*.wav')); meta = [(f, int(os.path.basename(f)[1:-4]), 3, None) for f in files]
        elif folder.startswith('choir:'):
            _, vow, *who = folder.split(':'); meta = []
            split = {'B': (0, 55), 'T': (56, 99)} if who else {'B': (0, 51), 'T': (52, 59), 'A': (60, 66), 'S': (67, 99)}
            for sec, (a, b) in split.items():
                for f in sorted(glob.glob(f'{LIB}/choir/samples/{sec}/{sec}_{vow}_*.wav')):
                    _, _, d, nn = os.path.basename(f)[:-4].split('_'); m = midi(nn.replace('s', '#'))
                    if a <= m <= b: meta.append((f, m, DYN[d], None))
        else:
            files = sorted(glob.glob(f'{LIB}/{folder}/*.wav') + glob.glob(f'{LIB}/{folder}/*.flac'))
            meta = [(f, *parse(f)) for f in files]
        if not meta: raise FileNotFoundError(folder)
        key = folder
        if key not in _an: _an[key] = s.analyse(meta); json.dump(_an, open(CACHE + f'.{os.getpid()}', 'w')); os.replace(CACHE + f'.{os.getpid()}', CACHE)
        an = _an[key]; s.zones = []
        for f, n, v, t in meta:
            a = an['files'].get(os.path.basename(f))
            if a: s.zones.append(dict(f=f, m=a['m'], c=a['c'], v=v, lvl=a['lvl']))
        vs = sorted({z['v'] for z in s.zones}); s.layers = vs
        for z in s.zones: z['L'] = vs.index(z['v'])
        s.mem = {}; s.rr = {}

    def analyse(s, meta):
        data = []
        for f, n, v, t in meta:
            x = readwav(f, 6); on, e, top = _body(x, s.kind); y = mono(x[on:])
            seg = y[N(.4):N(2.4)] if s.kind == 's' and len(y) > N(1.5) else y[N(.03):N(1.2)]
            S, df = spectrum(seg if len(seg) > 2000 else y)
            lvl = float(np.sqrt(np.mean(y[:N(1.5 if s.kind == 's' else .25)] ** 2)) + 1e-9)
            data.append((f, n, v, t, S, df, lvl))
        out = {}; k = OCTAVE.get(s.name, 12)
        for f, n, v, t, S, df, lvl in data:
            b = os.path.basename(f)
            if t: m = TIMP[t]; out[b] = dict(m=int(round(m)), c=float((m - round(m)) * 100), lvl=lvl); continue
            if n is None: continue
            if f.startswith(f'{LIB}/gm'): out[b] = dict(m=n, c=0., lvl=lvl); continue
            m = n + k + sum(d for p, d in FIX.items() if b.startswith(p))
            c = 0. if s.name in RAW else float(np.clip(fine(S, df, m), -45, 45))
            out[b] = dict(m=m, c=c, lvl=lvl)
        return dict(files=out, shift=k)

    def zone(s, m, vel, r):
        nl = len(s.layers); want = min(nl - 1, int(vel * nl))
        best = min(abs(z['m'] - m) + (0 if z['m'] >= m else .1) for z in s.zones)
        near = [z for z in s.zones if abs(z['m'] - m) + (0 if z['m'] >= m else .1) <= best + 1e-6]
        dl = min(abs(z['L'] - want) for z in near); near = [z for z in near if abs(z['L'] - want) == dl]
        k = (near[0]['m'], near[0]['L']); i = s.rr.get(k, int(r.integers(8))) + 1; s.rr[k] = i
        return near[i % len(near)]

    def sample(s, z):
        f = z['f']
        if f in s.mem: return s.mem[f]
        x = readwav(f, 12 if s.kind == 's' else s.o.get('max', 3) + 1)
        on, e, top = _body(x, s.kind)
        if s.name == 'acc': on = 0
        x = x[on:]
        info = dict(x=x)
        if s.kind == 's':
            sm = follow(x, .12) + 1e-7
            ref = np.percentile(sm, 80)
            idx = np.where(sm > ref * .4)[0]
            end = int(idx[-1]) if len(idx) else len(x) - 1
            end = max(min(end, len(x) - 1), min(len(x) - 1, N(.5)))
            speak = int(np.argmax(sm > ref * .5))
            # skip the dead air before a slow swell, keep a natural rise
            keep = N(s.o.get('rise', .12))
            if speak > keep and s.name != 'acc':
                cut = speak - keep; x = fade(x[cut:], .03, 0); sm = sm[cut:]; end -= cut; speak = keep
            body = sm[speak:max(end, speak + 100)]
            lvl = float(np.median(body))
            # even out slow drift so that written dynamics decide the shape
            k = s.o.get('flat', .7)
            if k:
                slow = follow(x, .5) + 1e-6; g = np.clip((lvl / slow) ** k, .5, 2.5)
                g[:speak] = g[min(speak, len(g) - 1)]; g[end:] = g[max(0, end - 1)]
                x = mul(x, f32(g))
            info.update(x=x, end=end, att=speak, lvl=float(np.sqrt(np.mean(x[speak:max(end, speak + 100)] ** 2)) + 1e-9))
            if s.name == 'acc': info['loop'] = acc_loops()[os.path.basename(f)]
        else:
            info['lvl'] = float(np.sqrt(np.mean(x[:N(.25)] ** 2)) + 1e-9)
        s.mem[f] = info
        return info

    def extend(s, info, need, r):
        x, end = info['x'], info['end']
        if 'loop' in info:
            a, b = info['loop']
            if need <= b: return x
            reps = (need - a) // (b - a) + 1
            return np.concatenate([x[:a]] + [x[a:b]] * reps)
        if need <= end: return x
        a = min(max(info['att'] + N(.25), int(end * .35)), int(end * .6)); b = end
        if b - a < N(.8): a = max(0, min(info['att'], b - N(.8)))
        seg = x[a:b]; k = min(N(.6), len(seg) // 3)
        out = [x[:b - k]]; tail = x[b - k:b]; have = b - k
        w = np.linspace(0, 1, k, dtype=np.float32)[:, None]; fi, fo = np.sin(w * np.pi / 2), np.cos(w * np.pi / 2)
        while have < need:
            o = int(r.integers(0, max(1, len(seg) // 4))); piece = seg[o:]
            out.append(tail * fo + piece[:k] * fi); out.append(piece[k:-k]); tail = piece[-k:]; have += len(piece) - k
        out.append(tail)
        return np.concatenate(out)

    def note(s, m, dur, vel, r, legato=False, prev=None, att=None, rel=None, shape=None, bend=None, detune=0.0, hold=False):
        """Returns (stereo array, lead seconds): start the array `lead` before the beat."""
        o = s.o; src = m + o.get('down', 0)
        z = s.zone(src, vel, r); info = s.sample(z)
        semis = m - z['m'] - z['c'] / 100 + detune / 100
        rate = 2 ** (semis / 12)
        if s.kind == 'h':
            x = info['x']; mx = o.get('max', 3)
            length = min(mx, dur + o.get('rel', .3)) if o.get('damped') and not hold else mx
            if o.get('gate'): length = min(length, dur + .08)
            n = min(N(length), int((len(x) - 3) / rate))
            y = varispeed(x[:int(n * rate) + 4], rate)[:n] if rate != 1 else x[:n]
            rl = o.get('rel', .3) if o.get('damped') else min(.3, length / 3)
            y = fade(y, .001, min(rl, len(y) / SR / 2))
            g = (.1 / info['lvl']) * (.12 + .88 * vel ** 1.6)
            return y * g, 0.0
        rel = rel if rel is not None else o.get('rel', .3)
        lead = 0.0; start = 0
        if legato:
            xf = o.get('leg', .1); start = min(info['att'] + N(r.uniform(.08, .3)), max(0, info['end'] // 2)); lead = xf * .6; a = xf
        else:
            a = att if att is not None else o.get('att', .004)
            lead = min(info['att'] / SR * .7, .08)
        n = N(lead + dur + rel)
        x = s.extend(info, int(start + n * rate * 1.06) + 8, r)[start:]
        t = np.arange(n) / SR; cents = np.zeros(n)
        moving = False
        vib = o.get('vib', 0)
        if vib and dur > .35:
            depth = np.clip((t - .25) / .5, 0, 1) * vib; ph = 2 * np.pi * np.cumsum(5.2 + .4 * np.sin(t * 1.3 + r.uniform(0, 6))) / SR
            w = np.sin(ph); cents += depth * ((w - .6) * .8 if o.get('jazz') else w); moving = True
        if legato and prev is not None and o.get('glide'):
            iv = np.clip(prev - m, -7, 7); gl = o['glide'] * (1 + abs(iv) / 8)
            cents += np.clip(iv, -2, 2) * 60 * np.exp(-t / (gl / 2.5)); moving = True
        elif o.get('jazz') and not legato and dur > .3:
            cents += -45 * np.exp(-t / .04); moving = True
        if bend is not None: cents += curve(n, bend) * 100; moving = True
        if moving: y = varispeed(x, rate * 2 ** (cents / 1200))
        else: y = varispeed(x[:int(n * rate) + 4], rate)
        y = fit(y, n)
        e = np.ones(n, np.float32); ia = min(n, N(a)); e[:ia] = np.linspace(0, 1, ia) ** (1 if legato else 1.5)
        ir_ = min(n, N(rel)); e[n - ir_:] *= np.linspace(1, 0, ir_) ** 2
        if shape is not None: e *= curve(n, shape)
        g = (.1 / info['lvl']) * (.15 + .85 * vel ** 1.5)
        y = mul(y, e) * g
        if vel < .5 and len(s.layers) < 3: y = lp(y, 1500 + 9000 * vel, 1)
        return y, lead


@functools.lru_cache(None)
def acc_loops():
    t = open(glob.glob(f'{LIB}/acc/*.sfz')[0]).read()
    return {m[0]: (int(m[1]), int(m[2])) for m in re.findall(r'sample=(.*?\.flac).*?loop_start=(\d+) loop_end=(\d+)', t, re.S)}


@functools.lru_cache(None)
def inst(name): return Inst(name)


# ------------------------------------------------------------------ unpitched
P1, P2 = V + 'Percussion/', V + 'VSCO 1 Percussion/'
KIT = {
    'bd': [P1 + 'BDrumNewhit_v[2-7]*'], 'bdsoft': [P1 + 'BDrumNewhit_v[1-3]*'], 'bdroll': [MB + 'Bass Drum 2/bassdrum_roll_mf.wav'],
    'taiko': [P2 + 'drums/other/ethnic/giant/mallet/*_f*', P2 + 'drums/other/ethnic/giant/sticks/*_f*'],
    'tomL': [P2 + 'drums/tenor/tenor_lower/tenor_[mf]*'], 'tomH': [P2 + 'drums/tenor/tenor_higher/tenorH_[mf]*'],
    'snare': [P1 + 'Snare2-HitSN_v[3579]*'], 'snareM': [P2 + 'drums/snare/drum3_marching/snare3_[pf]*'], 'rim': [P2 + 'drums/snare/drum3_marching/snare3_click*'],
    'roll': [P1 + 'Snare2-rollSN_v[35]*'],
    'crash': [P1 + 'cymbal-crash1_[mf]f*'], 'crashS': [P1 + 'cymbal-crash1_[mp]p*'], 'sus': [P1 + 'susCymb1-hit_[mf]*'],
    'swell': [P1 + 'susCymb1-cresc-Median*'], 'swellL': [P1 + 'susCymb1-cresc-Long*'], 'swellS': [P1 + 'susCymb1-cresc-Short*'],
    'gong': [P1 + 'gongHit_[mf]*'], 'gongL': [P1 + 'gongHit_fff*'], 'gongP': [P1 + 'gongHit_p.*'], 'scrape': [P1 + 'gongscrape_mf*'],
    'bowcym': [P1 + 'susCymb1-bow-*'], 'anvil': [ID + 'Anvil/Anvil_Hit1*'], 'brake': [ID + 'Brake Drum/BrakeDrum1_Hammer*'],
    'brake2': [ID + 'Brake Drum/BrakeDrum2_Hammer3*'], 'clank': [V + 'Miscellania Raw/Misc 1/metal_hit[1-9].wav'],
    'wood': [ID + 'Woodblock/wood_click_[fmp]*'], 'tick': [ID + 'Woodblock/wood_click3*'], 'tock': [ID + 'Woodblock/wood_click2*'],
    'clave': [ID + 'Claves/Claves1*'], 'guiro': [ID + 'Guiro/Guiro_Hit*'], 'guiroL': [ID + 'Guiro/Guiro_Med*'],
    'conga': [ID.replace('Idiophones/Struck Idiophones/', 'Membranophones/Struck Membranophones/') + 'Conga/Conga_HitN*'],
    'tumba': [MB + 'Conga/Tumba_HitN*'], 'quinto': [MB + 'Conga/Quinto_HitN*'], 'slap': [MB + 'Conga/Quinto_HitFM*'],
    'bongoH': [MB + 'Bongos/BongoH_Hit1*'], 'bongoL': [MB + 'Bongos/BongoL_Hit1*'], 'shaker': [ID + 'Shaker, Small/Mid_ShakerHighFaster*'],
    'cabasa': [ID + 'Cabasa/Cabasa1_Hit*'], 'cowbell': [ID + 'Cowbells/Cowbell1_Muted*'],
    'ride': ['brush/Samples/ride/*'], 'brush': ['brush/Samples/snare_main/*'], 'stir': ['brush/Samples/snare_stir/*'],
    'hat': ['brush/Samples/hat_foot/*'], 'kick': ['brush/Samples/marching_kick/*'],
    'tree': [P1 + 'BellTree_Stroke*'], 'chime': [ID + 'Mark Trees/Legacy/windchimes_slow*'], 'ratchet': [ID + 'Ratchet/Ratchet1_Crank*'],
    'tri': [P1 + 'Triangle6-Hit_v*'], 'logdrum': [P1 + 'LogDrumLo*'],
}


@functools.lru_cache(None)
def kit(name):
    fs = sorted(f for p in KIT[name] for f in glob.glob(f'{LIB}/{p}'))
    if not fs: raise FileNotFoundError(name)
    out = []
    for f in fs:
        x = readwav(f, 10); x = trim(x, -45, -60)
        e = follow(x, .15); out.append((float(e.max()), x))
    out.sort(key=lambda a: a[0])
    return out


LONG = {'stir': .35, 'bowcym': .5, 'scrape': .5, 'chime': .6, 'ride': .3, 'guiro': .6, 'anvil': .6, 'brake': .7, 'brake2': .7, 'cowbell': .6, 'clave': .7, 'hat': .5, 'brush': .8}


def hit(name, vel, r, semis=0.0, maxlen=6):
    k = kit(name); i = int(np.clip(vel * len(k) + r.uniform(-1.5, 1.5) * (len(k) > 4), 0, len(k) - 1)); lvl, x = k[i]
    rate = 2 ** (semis / 12); x = x[:int(N(maxlen) * rate) + 4]
    if semis: x = shift(x, semis)
    if len(x) >= N(maxlen) - 10: x = fade(x[:N(maxlen)], 0, maxlen / 3)
    return x * (.1 / (lvl + 1e-9)) * (.1 + .9 * vel ** 1.6) * LONG.get(name, 1)


if __name__ == '__main__':
    import sys
    for n in sys.argv[1:] or DEFS:
        i = inst(n); a = _an[DEFS[n][0]] if DEFS[n][0] in _an else {}
        ms = [z['m'] for z in i.zones]; cs = [z['c'] for z in i.zones]
        z = i.zone(int(np.median(ms)), .6, rng(1)); inf = i.sample(z)
        print(f"{n:9s} {min(ms)}-{max(ms)} shift {a.get('shift')} layers {i.layers} n{len(ms)} cents {np.mean(cs):+.0f}±{np.std(cs):.0f} len {len(inf['x'])/SR:.1f} att {inf.get('att',0)/SR:.2f} end {inf.get('end',0)/SR:.1f} ", flush=True)
