"""The orchestra and the band: sampled instruments, a few synthesised ones, and percussion."""
import glob, os, re
import numpy as np
from scipy import signal
import sampler
from sampler import Inst, SR, D

V, C = 'vsco/', 'vcsl/'
A, S, MB = C + 'Aerophones/', C + 'Idiophones/Struck Idiophones/', C + 'Membranophones/Struck Membranophones/'
fp = lambda n: f'fp/{n}/*/*.sfz'
# name: (file, kind, options) ; mix defaults: pan, reverb send, gain dB
TABLE = {
    'vln': (V + 'ViolinEnsSusVib.sfz', 'sus', dict(rel=.5, att=.06)), 'vln_s': (V + 'ViolinEnsSpic.sfz', 'short', {}), 'vln_p': (V + 'ViolinEnsPizz.sfz', 'short', {}), 'vln_t': (V + 'ViolinEnsTrem.sfz', 'sus', dict(rel=.4, att=.1)),
    'vla': (V + 'ViolaEnsSusVib.sfz', 'sus', dict(rel=.5, att=.06)), 'vla_s': (V + 'ViolaEnsSpic.sfz', 'short', {}), 'vla_p': (V + 'ViolaEnsPizz.sfz', 'short', {}), 'vla_t': (V + 'ViolaEnsTrem.sfz', 'sus', dict(rel=.4, att=.1)),
    'vc': (V + 'CelloEnsSusVib.sfz', 'sus', dict(rel=.5, att=.06)), 'vc_s': (V + 'CelloEnsSpic.sfz', 'short', {}), 'vc_p': (V + 'CelloEnsPizz.sfz', 'short', {}), 'vc_t': (V + 'CelloEnsTrem.sfz', 'sus', dict(rel=.4, att=.1)),
    'cb': (V + 'ContrabassSusVB.sfz', 'sus', dict(rel=.5, att=.06)), 'cb_s': (V + 'ContrabassSpic.sfz', 'short', {}), 'cb_p': (V + 'ContrabassPizz.sfz', 'short', {}), 'cb_t': (V + 'ContrabassTrem.sfz', 'sus', dict(rel=.4, att=.1)),
    'solo': (V + 'SViolinVib.sfz', 'sus', dict(rel=.35, att=.03)), 'solo_s': (V + 'SViolinSpic.sfz', 'short', {}), 'solo_p': (V + 'SViolinPizz.sfz', 'short', {}),
    'harp': (V + 'Harp.sfz', 'ring', dict(rel=1.5, most=4)),
    'fl': (V + 'FluteSusVib.sfz', 'sus', dict(rel=.25, att=.02)), 'fl_s': (V + 'FluteStac.sfz', 'short', {}), 'picc': (V + 'PiccoloSus.sfz', 'sus', dict(rel=.2)), 'picc_s': (V + 'PiccoloStac.sfz', 'short', {}),
    'ob': (V + 'OboeSusVib.sfz', 'sus', dict(rel=.25, att=.02)), 'ob_s': (V + 'OboeStac.sfz', 'short', {}),
    'cl': (V + 'ClarinetSus.sfz', 'sus', dict(rel=.25, att=.02)), 'cl_s': (V + 'ClarinetStac.sfz', 'short', {}),
    'bsn': (V + 'BassoonSus.sfz', 'sus', dict(rel=.25, att=.02)), 'bsn_s': (V + 'BassoonStac.sfz', 'short', {}),
    'hn': (V + 'FHornSus.sfz', 'sus', dict(rel=.4, att=.03)), 'hn_s': (V + 'FHornStac.sfz', 'short', {}),
    'tpt': (V + 'TrumpetSus.sfz', 'sus', dict(rel=.3, att=.01)), 'tpt_s': (V + 'TrumpetStac.sfz', 'short', {}), 'tpt_m': (V + 'TrumpetHarmonMuteSus.sfz', 'sus', dict(rel=.25)),
    'tbn': (V + 'TromboneSus.sfz', 'sus', dict(rel=.35, att=.02)), 'tbn_s': (V + 'TromboneStac.sfz', 'short', {}),
    'tuba': (V + 'TubaSus.sfz', 'sus', dict(rel=.35, att=.02)), 'tuba_s': (V + 'TubaStac.sfz', 'short', {}),
    'timp': (V + 'Timpani.sfz', 'ring', dict(rel=1.0, most=3, shift=0)), 'timp_r': (V + 'TimpaniRolls.sfz', 'sus', dict(rel=.6, shift=0)),
    'glock': (S + 'Glockenspiel.sfz', 'ring', dict(rel=1.2, most=3, shift=12)), 'xylo': (S + 'Xylophone - Medium Mallets.sfz', 'ring', dict(rel=.5, most=1.5, shift=12)),
    'marimba': (S + 'Marimba.sfz', 'ring', dict(rel=.6, most=2)), 'vibes': (S + 'Vibraphone - Soft Mallets.sfz', 'ring', dict(rel=.8, most=4)),
    'bells': (S + 'Tubular Bells 1.sfz', 'ring', dict(rel=2, most=5, shift=0)), 'chimes': (S + 'Hand Chimes.sfz', 'ring', dict(rel=1.5, most=4, shift=0)),
    'glass': (C + 'Idiophones/Friction Idiophones/Wine Glasses - Slow.sfz', 'sus', dict(rel=1, att=.4)), 'kalimba': (C + 'Idiophones/Plucked Idiophones/Kalimba, Kenya.sfz', 'ring', dict(rel=.6, most=2)),
    'rec': (A + 'Edge-blown Aerophones/Baroque Alto Recorder - SusVib.sfz', 'sus', dict(rel=.2, att=.02)), 'rec_s': (A + 'Edge-blown Aerophones/Baroque Soprano Recorder - Staccato.sfz', 'short', {}),
    'ocarina': (A + 'Edge-blown Aerophones/Ocarina, Typical - SusVib.sfz', 'sus', dict(rel=.25, att=.03)),
    'organ': (A + 'Edge-blown Aerophones/Pipe Organ - Quiet.sfz', 'sus', dict(rel=.6, att=.05, shift=0)), 'organ_f': (A + 'Edge-blown Aerophones/Pipe Organ - Loud.sfz', 'sus', dict(rel=.7, att=.04, shift=0)),
    'harmonica': (A + 'Free Aerophones/Harmonica-Hohner-Super64 - Vib.sfz', 'sus', dict(rel=.15, att=.02)),
    'sax_s': (A + 'Reed Aerophones/Tenor Saxophone - Staccato.sfz', 'short', {}), 'sax': (fp('sax'), 'sus', dict(rel=.15, att=.02)),
    'zither': (C + 'Chordophones/Zithers/Dan Tranh - Normal.sfz', 'ring', dict(rel=.8, most=3)), 'strum': (C + 'Chordophones/Composite Chordophones/Strumstick.sfz', 'ring', dict(rel=.4, most=2.5)),
    'cembalo': (C + 'Chordophones/Zithers/Harpsichord, Flemish - 8\'.sfz', 'ring', dict(rel=.3, most=2.5)),
    'epiano': (C + 'Electrophones/TX81Z - FM Piano.sfz', 'ring', dict(rel=.4, most=4)),
    'piano': (fp('piano'), 'ring', dict(rel=.5, most=5)), 'bass': (fp('bass'), 'ring', dict(rel=.08, most=3, reach=14)),
    'egtr': (fp('egtr'), 'ring', dict(rel=.15, most=3)), 'dist': (fp('dist'), 'ring', dict(rel=.1, most=3)),
    'gtr': (fp('nylon'), 'ring', dict(rel=.3, most=3)), 'uke': (fp('uke'), 'ring', dict(rel=.2, most=2)),
    'accord': (fp('accordion'), 'sus', dict(rel=.12, att=.03)), 'hammond': (fp('organ'), 'sus', dict(rel=.1, att=.01, shift=0)),
    'pipes': (fp('pipes'), 'sus', dict(rel=.15, att=.03)),
    'kit': (fp('kit'), 'hit', dict(most=3, layers=4, rr=3)), 'perc': (fp('world'), 'hit', dict(most=1.5, layers=2, rr=3)),
}

# ---------------------------------------------------------------- synthesised voices
hz = lambda p: 440 * 2 ** ((p - 69) / 12)


class Synth:
    def __init__(s, name, kind='sus'): s.name, s.kind, s.n = name, kind, 0

    def note(s, p, v, dur, legato=False, swell=0.0):
        s.n += 1; r = np.random.default_rng(s.n * 131 + int(p)); f = hz(p); g = 0.16 * (0.25 + 0.75 * v) ** 1.6
        if s.name in ('celesta', 'musicbox', 'bell'):
            n = int(min(3.0, dur + 1.6) * SR); t = np.arange(n) / SR
            parts = {'celesta': [(1, 1, 2.2), (2, .25, 4), (4, .18, 7), (5.4, .04, 14)], 'musicbox': [(1, 1, 2.6), (3, .12, 6), (6.27, .2, 9), (17.5, .05, 30)],
                     'bell': [(1, 1, 1.2), (2.76, .5, 2), (5.4, .3, 3.5), (8.93, .15, 6)]}[s.name]
            y = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * d * (0.6 + f / 1500)) for k, a, d in parts if f * k < SR / 2.2)
            y[:60] *= np.linspace(0, 1, 60); y[-800:] *= np.linspace(0, 1, 800)[::-1]
            return np.stack([y, y], 1).astype(np.float32) * g
        rel = {'choir': .7, 'ooh': .8, 'pad': 1.2, 'sub': .15, 'whistle': .12, 'kazoo': .06, 'lead': .15}[s.name]
        att = {'choir': .35, 'ooh': .45, 'pad': .8, 'sub': .01, 'whistle': .04, 'kazoo': .03, 'lead': .01}[s.name]
        n = int((dur + rel) * SR); t = np.arange(n) / SR
        env = np.minimum(1, t / att) * np.where(t > dur, np.exp(-5 * (t - dur) / rel), 1)
        if s.name in ('choir', 'ooh'):
            F = [(730, 90, 1), (1090, 110, .5), (2440, 170, .25), (3400, 250, .08)] if s.name == 'choir' else [(320, 70, 1), (800, 100, .35), (2300, 200, .06)]
            out = np.zeros((n, 2))
            for i in range(6):
                vib = 1 + 0.006 * np.sin(2 * np.pi * r.uniform(4.6, 5.8) * t + r.uniform(0, 6)) + r.uniform(-.006, .006)
                ph = 2 * np.pi * np.cumsum(f * vib) / SR; y = np.zeros(n)
                for k in range(1, int(min(40, 5000 / f))):
                    a = sum(w * np.exp(-0.5 * ((f * k - c) / (bw * 1.3)) ** 2) for c, bw, w in F) + 0.15 / k
                    if a > 0.02: y += a * np.sin(k * ph + k)
                pan = (i / 5) * 1.4 - .7; out[:, 0] += y * (1 - pan) * .5; out[:, 1] += y * (1 + pan) * .5
            return (out * env[:, None] * g * 0.5).astype(np.float32)
        if s.name == 'pad':
            out = np.zeros((n, 2))
            for i, d in enumerate((-.008, -.003, .003, .008)):
                ph = 2 * np.pi * f * (1 + d) * t + i; y = sum(np.sin(k * ph) / k ** 1.6 for k in range(1, 7)); out[:, i % 2] += y
            return (out * env[:, None] * g * .5).astype(np.float32)
        if s.name == 'sub': y = np.tanh(1.5 * np.sin(2 * np.pi * f * t)) * 1.2
        elif s.name == 'whistle':
            vib = 1 + 0.008 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / .3) - 0.03 * np.exp(-t * 30)
            ph = 2 * np.pi * np.cumsum(f * vib) / SR; y = np.sin(ph) + .05 * np.sin(2 * ph)
            nz = signal.sosfilt(signal.butter(2, [f * .8, min(SR / 2.1, f * 1.3)], 'band', fs=SR, output='sos'), r.standard_normal(n)); y = y * .8 + nz * .5
        elif s.name == 'kazoo':
            vib = 1 + 0.012 * np.sin(2 * np.pi * 6 * t); ph = np.cumsum(f * vib) / SR % 1
            y = signal.sosfilt(signal.butter(2, [500, 3000], 'band', fs=SR, output='sos'), (ph * 2 - 1) + .3 * r.standard_normal(n)) * 1.5
        else:
            ph = np.cumsum(f * (1 + .004 * np.sin(2 * np.pi * 5 * t))) / SR % 1
            y = signal.sosfilt(signal.butter(2, 2500, 'low', fs=SR, output='sos'), np.where(ph < .5, .6, -.6))
        y = (y * env * g).astype(np.float32); return np.stack([y, y], 1)


SYNTH = {'celesta': 'ring', 'musicbox': 'ring', 'bell': 'ring', 'choir': 'sus', 'ooh': 'sus', 'pad': 'sus', 'sub': 'sus', 'whistle': 'sus', 'kazoo': 'sus', 'lead': 'sus'}
_inst = {}


def inst(name):
    if name not in _inst:
        if name in SYNTH: _inst[name] = Synth(name, SYNTH[name])
        else: f, k, o = TABLE[name]; _inst[name] = Inst(name, f, k, **o)
    return _inst[name]


# ---------------------------------------------------------------- percussion
KIT = {'k': ('kit', 48), 's': ('kit', 50), 'S': ('kit', 51), 'h': ('kit', 52), 'o': ('kit', 53), 'r': ('kit', 54), 'rb': ('kit', 55), 'c': ('kit', 58), 'C': ('kit', 59), 'x': ('kit', 60),
       't1': ('kit', 61), 't2': ('kit', 62), 't3': ('kit', 63), 't4': ('kit', 64), 'rim': ('kit', 65),
       'cajon': ('perc', 48), 'cajon2': ('perc', 50), 'bongo': ('perc', 52), 'bongo2': ('perc', 53), 'shaker': ('perc', 55), 'shaker2': ('perc', 56), 'tamb': ('perc', 57), 'clap': ('perc', 59),
       'clave': ('perc', 60), 'cast': ('perc', 61), 'conga': ('perc', 62), 'conga2': ('perc', 63), 'conga3': ('perc', 64), 'doom': ('perc', 69), 'tak': ('perc', 70)}
P = V + 'Percussion/'; GI = V + 'VSCO 1 Percussion/drums/other/ethnic/giant/'
HITS = {  # name: glob, ordered soft to loud by file name
    'bd': P + 'BDrumNewhit_v[2-7]*', 'sn': P + 'Snare2-HitSN_v[3-9]*', 'sn2': P + 'Snare2-HitNS*', 'tap': P + 'Snare2-taps*', 'roll': P + 'Snare2-rollSN_v[35]*',
    'crash': P + 'cymbal-crash1_*', 'sus': P + 'susCymb1-hit_*', 'swell': P + 'susCymb1-cresc-Short*', 'swell2': P + 'susCymb1-cresc-Median*', 'gong': P + 'gongHit_*',
    'tri': P + 'Triangle3-Hit_*', 'tri2': P + 'Triangle3-HitM_*', 'tree': P + 'BellTree*', 'sleigh': P + 'Sleighbells*', 'cow': P + 'Cowbell1*', 'anvil': P + 'Anvil*',
    'wood': S + 'Woodblock/wood_click_f*', 'wood2': S + 'Woodblock/wood_click3*', 'log': P + 'LogDrumLo*', 'log2': P + 'LogDrumHi*', 'guiro': P + 'Guiro-Hit*',
    'taiko': GI + 'mallet/*_f*', 'taiko2': GI + 'sticks/*_f*', 'taiko3': GI + 'hand/*hit_f*', 'frame': MB + 'Frame Drum/HDrumL_Hit_v*', 'frame2': MB + 'Frame Drum/HDrumS_Hit_v*',
    'claps': S + 'Claps/Clap_*', 'whip': S + 'Slapstick/slapstick_rr*', 'mark': S + 'Mark Trees/*/*', 'tenor': P + 'timpsnaretenor*', 'tamb2': P + 'Tamb1-Hit*',
    'flex': S + 'Flexatone/flexatone[12]*', 'ratchet': P + 'Ratchet1-Fast*', 'vslap': S + 'Vibraslap/*/*', 'jaw': 'fp/jaw/*/*/*1*.wav', 'fall': V + 'Brass/OldTrombone/Fall/*A2*',
}
DYN = {'ppp': 0, 'pp': 1, 'p': 2, 'mp': 3, 'mf': 4, 'f': 5, 'ff': 6, 'fff': 7}
_hits = {}; _n = [0]


def _order(f):
    b = os.path.basename(f); m = re.search(r'_(ppp|pp|p|mp|mf|fff|ff|f)[_.]', b)
    return (DYN[m.group(1)] if m else 0, b)


def hit(name, v=0.8, tune=0):
    if name in KIT: i, k = KIT[name]; return inst(i).note(k, v, 1)
    if name not in _hits:
        fs = sorted(glob.glob(D + '/' + HITS[name]), key=_order)
        if not fs: raise RuntimeError('no samples for ' + name)
        xs = []
        for f in fs:
            x, _ = sampler.load(f, 6); e = np.abs(x[:SR]).max(1); x = x[max(0, np.argmax(e > e.max() * .03) - 40):] if not name.startswith('swell') else x
            xs.append((x, sampler.rms(x)))
        top = max(l for _, l in xs); _hits[name] = [x * (0.1 / top) * (top / l) ** 0.6 for x, l in xs]
    L = _hits[name]; _n[0] += 1
    i = int(np.clip(v * len(L) + (_n[0] % 2) - 0.5, 0, len(L) - 1)); x = L[i]
    if tune: import soxr; x = soxr.resample(x, SR * 2 ** (tune / 12), SR, quality='LQ').astype(np.float32)
    return x * (0.25 + 0.75 * v) ** 1.6 * 1.6


if __name__ == '__main__':
    import sys
    for n in sys.argv[1:] or TABLE:
        I = inst(n); print(f'{n:10} keys {I.keys[0]}-{I.keys[-1]} n{len(I.keys)} shift {I.shift} layers {I.R[0]["nl"]}', flush=True); sampler._wav.clear()
    for n in HITS: print(n, len(glob.glob(D + '/' + HITS[n])), end='; ')
