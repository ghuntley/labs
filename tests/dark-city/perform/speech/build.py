"""Turns aligned phonemes and the sound of each line into performance tracks for js/perform/speech.js.

  python build.py [chapter...]        writes assets/perform/speech/<chapter>.bin

Each track holds timed phonemes with their loudness, the stressed beats, phrases, a slow curve of effort and
pitch, and a reading of the director's note. The curves of the mouth itself are worked out at run time.
"""
import json, os, sys, collections
import numpy as np
from numba import njit
from scipy.signal import butter, sosfiltfilt, resample_poly
from scipy.ndimage import gaussian_filter1d, uniform_filter1d
from common import WORK, ASSETS, SR, manifest, audio
from pack import Pack
from align import PHONES, VOWELS, base
from reading import read, DELIVERY, CUES
from direct import MOODS as VM

HZ = 100          # analysis rate
CHZ = 10          # rate of the slow curves
# How far ahead of the model's mark each kind of sound begins, measured against the loudness of the recordings.
LEAD = dict(stop=0.06, nas=0.05, fric=0.05, liq=0.05, vow=0.035)
STOPS, NAS, FRIC = {'P', 'B', 'T', 'D', 'K', 'G'}, {'M', 'N', 'NG'}, {'S', 'Z', 'SH', 'ZH', 'F', 'V', 'TH', 'DH', 'CH', 'JH', 'HH'}
def kind(p): return 'vow' if p in VOWELS else 'stop' if p in STOPS else 'nas' if p in NAS else 'fric' if p in FRIC else 'liq'

FUNC = set("""a an the and or but nor so of to in on at by for with from as into onto over than that this these those is am are was were be been being
do does did have has had will would shall should can could may might must i me my we us our you your he him his she her it its they them their
i'm i've i'll i'd you're you've you'll he's she's it's we're they're that's there's what's let's if then there here just not""".split())
NEG = {'no', 'not', 'never', 'nothing', 'nobody', 'none', 'nowhere', "don't", "can't", "won't", "didn't", "doesn't", "isn't", "wasn't", "aren't", "couldn't", "wouldn't", "shouldn't", "haven't", "hasn't", 'neither', 'nor'}
YES = {'yes', 'yeah', 'sure', 'certainly', 'exactly', 'indeed', 'right', 'absolutely', 'of', 'course', 'agreed', 'fine'}
WH = {'who', 'what', 'where', 'when', 'why', 'how', 'which', 'whose', "what's", "who's", "where's", "how's", "why's"}
SELF = {'i', 'me', 'my', 'mine', "i'm", 'myself', "i've", "i'll"}
YOU = {'you', 'your', 'yours', "you're", "you've", "you'll", 'yourself'}
ALL = {'all', 'every', 'everyone', 'everything', 'always', 'whole', 'entire', 'everybody', 'everywhere', 'forever', 'world'}
CALL = {'wait', 'stop', 'listen', 'look', 'please', 'help', 'come', 'go', 'run', 'stay', 'tell', 'leave', 'let', 'give', 'take', 'remember', 'think', 'forget', 'hold', 'keep'}
PUNCT = ['', ',', '.', '?', '!', '…']
TAGS = ['neg', 'yes', 'self', 'you', 'all', 'call', 'wh', 'func']
DELIV = [d for d, _ in DELIVERY]
CUEL = [c for c, _ in CUES]
EVENTS = ['', 'laugh', 'sigh', 'gasp']
MOODS = list(VM)


def tag(w):
    t = 0
    for i, S in enumerate((NEG, YES - {'of', 'right', 'fine'}, SELF, YOU, ALL, CALL, WH, FUNC)):
        if w in S: t |= 1 << i
    return t


# ------------------------------------------------------------------ acoustics
def band(a, lo, hi): return sosfiltfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), a)


def rms(a, hop=SR // HZ):
    n = max(1, len(a) // hop); x = np.pad(a, (0, max(0, n * hop - len(a))))[:n * hop].reshape(n, hop)
    return np.sqrt((x ** 2).mean(1) + 1e-12)


@njit(cache=True)
def yin(x, sr, hop, win, tmin, tmax):
    n = max(1, (len(x) - win - tmax) // hop); f0 = np.zeros(n); q = np.ones(n); d = np.zeros(tmax + 1)
    for i in range(n):
        o = i * hop
        for t in range(1, tmax + 1):
            s = 0.0
            for j in range(win):
                v = x[o + j] - x[o + j + t]; s += v * v
            d[t] = s
        run = 0.0; best = -1
        for t in range(1, tmax + 1):
            run += d[t]; d[t] = d[t] * t / (run + 1e-12)
        t = tmin
        while t < tmax:
            if d[t] < 0.2:
                while t + 1 < tmax and d[t + 1] < d[t]: t += 1
                best = t; break
            t += 1
        if best < 0:
            best = tmin
            for t in range(tmin, tmax):
                if d[t] < d[best]: best = t
        f0[i] = sr / best; q[i] = d[best]
    return f0, q


def acoustics(r):
    f = f"{WORK}/ac/{r['key']}.npz"
    if os.path.exists(f): return dict(np.load(f))
    a = audio(r).astype(np.float64)
    e = rms(band(a, 150, 4000)); mid = rms(band(a, 500, 3000))
    x = resample_poly(band(a, 60, 1200), 1, 2); sr = 8000
    x = np.pad(x, (160, 400))
    f0, q = yin(x, sr, 80, 240, 16, 130)
    n = len(e); f0 = np.pad(f0, (0, max(0, n - len(f0))))[:n]; q = np.pad(q, (0, max(0, n - len(q))), constant_values=1)[:n]
    f0[(q > 0.35) | (e < np.percentile(e, 95) * 0.08)] = 0
    os.makedirs(WORK + '/ac', exist_ok=True)
    d = dict(e=e.astype(np.float32), mid=mid.astype(np.float32), f0=f0.astype(np.float32)); np.savez(f, **d)
    return d


# ------------------------------------------------------------------ segments
def segments(al, e, dur):
    """Contiguous [word, phone, stress, t0, t1, conf] from the marks, with gaps where the voice rests."""
    top = np.percentile(e, 95) + 1e-9; en = gaussian_filter1d(e / top, 1.5)
    loud = lambda t: en[min(len(en) - 1, max(0, int(t * HZ)))]
    P = []
    for wi, p, a, b, c in al['ph']:
        ph = base(p); st = int(p[-1]) if p[-1].isdigit() else 0
        if b <= a and ph not in ('M', 'B', 'P', 'F', 'V'): continue  # swallowed
        P.append([wi, ph, st, max(0.0, a - LEAD[kind(ph)]), b, c, b <= a])
    if not P: return []
    # swallowed lip sounds borrow a moment from what came before
    for i, s in enumerate(P):
        if s[6]:
            s[3] = max(0.0, s[3] - 0.03)
            if i: s[3] = max(s[3], P[i - 1][3] + 0.02)
        elif i and s[3] < P[i - 1][3] + 0.02: s[3] = P[i - 1][3] + 0.02
    out = []
    for i, s in enumerate(P):
        wi, ph, st, t0, mark, c, _ = s; k = kind(ph)
        nxt = P[i + 1] if i + 1 < len(P) else None
        most = 0.5 if k == 'vow' else 0.22 if k == 'fric' else 0.14
        least = 0.07 if k == 'vow' else 0.05
        if nxt and (nxt[0] == wi or nxt[3] - t0 < 0.24):
            t1 = nxt[3]
            if t1 - t0 > most + 0.15: t1 = t0 + most  # a held sound inside a word is usually a pause the marks straddle
        else:
            lim = min(t0 + most, (nxt[3] - 0.08) if nxt else dur)
            t1 = min(lim, t0 + least)
            while t1 < lim and loud(t1) > (0.12 if k != 'stop' else 0.25): t1 += 0.01
            t1 = max(t1, t0 + 0.04)
            if nxt and nxt[3] - t1 < 0.1: t1 = nxt[3]
        out.append([wi, ph, st, t0, min(t1, max(dur, t0 + 0.03)), c])
    # the first sound of a phrase may begin a little before its mark
    for i, s in enumerate(out):
        prev = out[i - 1][4] if i else 0.0
        if s[3] - prev > 0.05 and kind(s[1]) in ('vow', 'fric', 'nas', 'liq'):
            t = s[3]
            while t > max(prev + 0.05, s[3] - 0.08) and loud(t - 0.01) > 0.15: t -= 0.01
            s[3] = t
    return out


def semis(f): return 12 * np.log2(np.maximum(f, 1) / 100)


def describe(r, al):
    A = acoustics(r); e, f0 = A['e'].astype(float), A['f0'].astype(float)
    dur = len(e) / HZ
    top = np.percentile(e, 95) + 1e-9
    act = e[e > top * 0.15]
    v = f0[f0 > 0]
    return dict(db=20 * np.log10(np.sqrt((act ** 2).mean()) + 1e-9) if len(act) else -40, f0=float(np.median(semis(v))) if len(v) > 10 else None,
                rng=float(np.percentile(semis(v), 90) - np.percentile(semis(v), 10)) if len(v) > 20 else 0.0, voiced=len(v) / max(1, len(act)))


def pace(al):
    ph = al['ph']; v = sum(1 for p in ph if base(p[1]) in VOWELS)
    return v / max(0.4, sum(min(0.3, b[2] - a[2]) for a, b in zip(ph, ph[1:])) + 0.1)


def track(r, al, D, ref):
    A = acoustics(r); e, mid, f0 = A['e'].astype(float), A['mid'].astype(float), A['f0'].astype(float)
    n = len(e); dur = n / HZ
    top = np.percentile(e, 95) + 1e-9; mtop = np.percentile(mid, 95) + 1e-9
    en = e / top
    W = al['words']; S = segments(al, e, dur)
    rd = read(r['mood'], r['direction'])
    M = VM.get(r['mood'], VM['calm'])

    # pitch in semitones about the speaker's own
    vf = f0 > 0; st = np.zeros(n)
    if vf.sum() > 5:
        c = ref['f0'] if ref['f0'] is not None else np.median(semis(f0[vf]))
        st[vf] = np.clip(semis(f0[vf]) - c, -12, 14)
        idx = np.arange(n); sti = np.interp(idx, idx[vf], st[vf])
        # octave slips
        sti = np.clip(sti, np.median(sti[vf]) - 9, np.median(sti[vf]) + 10)
    else: sti = np.zeros(n)
    fr = lambda t: min(n - 1, max(0, int(round(t * HZ))))

    # loudness of each sound, against the loudest nearby so that quiet phrases still move
    near = np.array([en[max(0, i - 40):i + 40].max() for i in range(0, n, 5)]).repeat(5)[:n]
    near = np.maximum(near, 0.45)
    seg = []
    for wi, ph, s, t0, t1, c in S:
        a, b = fr(t0), max(fr(t0) + 1, fr(t1))
        lv = float(np.percentile(en[a:b], 80) / near[a:b].mean())
        seg.append(dict(w=wi, p=ph, s=s, t0=t0, t1=t1, lv=min(1.0, lv), db=20 * np.log10(e[a:b].mean() + 1e-6), f=float(sti[a:b].max()), fm=float(sti[a:b].mean())))

    # phrases: runs of words between rests or full stops
    words = []
    for wi, (w, pu) in enumerate(W):
        ss = [x for x in seg if x['w'] == wi]
        if ss: words.append(dict(i=wi, w=w, pu=pu, t0=ss[0]['t0'], t1=ss[-1]['t1'], seg=ss))
    phrases, cur = [], []
    for k, w in enumerate(words):
        cur.append(w); nx = words[k + 1] if k + 1 < len(words) else None
        if not nx or nx['t0'] - w['t1'] > 0.16 or (w['pu'] in ('.', '?', '!', '…')) or (w['pu'] == ',' and nx['t0'] - w['t1'] > 0.06):
            phrases.append(cur); cur = []

    # prominence of each syllable
    syl = [x for x in seg if x['p'] in VOWELS]
    beats = []
    if syl:
        dbs = np.array([x['db'] for x in syl]); fs = np.array([x['f'] for x in syl]); ds = np.array([x['t1'] - x['t0'] for x in syl])
        z = lambda v, s: (v - np.median(v)) / max(s, np.std(v) * 0.8)
        zd, zf, zt = z(dbs, 3.0), z(fs, 2.0), z(np.log(ds + 0.02), 0.35)
        for x, a, b, c in zip(syl, zd, zf, zt):
            w = W[x['w']][0]
            x['pr'] = 0.45 * a + (0.5 * b if vf.sum() > 5 else 0) + 0.35 * c + {0: -0.7, 1: 0.5, 2: 0.1}[x['s']] - (0.8 if w in FUNC else 0) + (0.3 if w in NEG else 0)
    for P in phrases:
        cand = []
        for w in P:
            vs = [x for x in w['seg'] if 'pr' in x]
            if vs: cand.append((max(vs, key=lambda x: x['pr']), w))
        if not cand: continue
        cand.sort(key=lambda q: -q[0]['pr'])
        chosen = []
        for j, (x, w) in enumerate(cand):
            if j and (x['pr'] < 0.35 or any(abs(x['t0'] - y['t0']) < 0.45 for y, _ in chosen)): continue
            if j >= max(1, round((P[-1]['t1'] - P[0]['t0']) / 0.9)): break
            chosen.append((x, w))
        for j, (x, w) in enumerate(chosen):
            k = float(np.clip(0.55 + 0.22 * x['pr'], 0.25, 1.0)) * (1 if j == 0 else 0.85)
            x['beat'] = k
            beats.append((x['t0'] + min(0.05, (x['t1'] - x['t0']) / 2), k, tag(w['w']), float(np.clip(x['f'] / 8, -1, 1))))
    beats.sort()

    ph_out = []
    for P in phrases:
        t0, t1 = P[0]['t0'], P[-1]['t1']; pu = P[-1]['pu']
        a, b = fr(t0), max(fr(t0) + 1, fr(t1)); L = b - a
        tail = sti[a + int(L * 0.7):b]; body = sti[a:a + max(1, int(L * 0.7))]
        rise = float(np.clip((tail.mean() - body.mean()) / 5, -1, 1)) if L > 20 else 0.0
        wh = any(w['w'] in WH for w in P[:2])
        ph_out.append((t0, t1, PUNCT.index(pu) | (8 if wh else 0), rise, float(np.clip(en[a:b].mean() * 1.8, 0, 1))))

    # sounds outside the words: a laugh, a sigh or a gasp before them, or anything loud the alignment left over
    own = np.zeros(n, bool)
    for x in seg: own[max(0, fr(x['t0']) - 6):fr(x['t1']) + 8] = True
    sm = gaussian_filter1d(en, 2)
    extra = (~own) & (sm > (0.1 if rd['event'] else 0.3))
    if r['fx'] in ('echo', 'pa', 'far'): extra[fr(seg[-1]['t1']) if seg else 0:] = False
    i = 0; first = seg[0]['t0'] if seg else dur
    while i < n:
        if not extra[i]: i += 1; continue
        j = i
        while j < n and (extra[j] or extra[j:j + 8].any()): j += 1
        if j - i >= 8:
            t0 = i / HZ; ev = rd['event'] if t0 < first else ''
            code = {'laugh': 'LAUGH', 'sigh': 'SIGH', 'gasp': 'GASP'}.get(ev, 'VOC' if vf[i:j].mean() > 0.3 else 'SIGH')
            if code == 'SIGH' and not ev and j - i < 25: i = j; continue
            # cut into pulses so that laughter bounces
            step = 12 if code in ('LAUGH', 'VOC') else 20
            for q in range(i, j, step):
                q1 = min(j, q + step)
                if q1 - q < 4: break
                seg.append(dict(w=-1, p=code, s=0, t0=q / HZ, t1=q1 / HZ, lv=min(1.0, float(sm[q:q1].max()) * (1.6 if ev else 1.0))))
        i = j
    seg.sort(key=lambda x: x['t0'])

    # slow curves
    m = max(1, int(np.ceil(dur * CHZ))); hop = HZ // CHZ
    eff = gaussian_filter1d(np.clip(en, 0, 1.2), 18); pit = gaussian_filter1d(sti, 12)
    at = np.minimum(n - 1, (np.arange(m) * hop + hop // 2))
    eff = np.clip(eff[at] / max(0.35, eff.max()), 0, 1); pit = np.clip(pit[at] / 8, -1, 1)

    # arousal: what was asked for, corrected by how this take compares with the speaker's others
    rate = pace(al)
    heard = 0.0
    if ref['n'] > 4:
        heard += np.clip((D['db'] - ref['db'] - M.gain) / 4, -1, 1) * 0.08
        if D['f0'] is not None and ref['f0'] is not None: heard += np.clip((D['f0'] - ref['f0']) / 5, -1, 1) * 0.12
        heard += np.clip((rate - ref['rate']) / 2.5, -1, 1) * 0.06
        if D['rng']: heard += np.clip((D['rng'] - ref['rng']) / 6, -1, 1) * 0.06
    ar = float(np.clip(0.4 + M.ar * 2.0 + heard, 0.05, 1))
    k = float(np.clip((0.62 + 0.12 * M.strength) * rd['k'] + heard * 0.5, 0.45, 1.15))
    return dict(dur=dur, seg=seg, beats=beats, phrases=ph_out, eff=eff, pit=pit, ar=ar, va=float(np.clip(M.va * 6, -1, 1)), k=k, rd=rd, rate=rate,
                conf=al['conf'], loss=al['loss'])


CODES = ['SIL'] + PHONES + ['VOC', 'LAUGH', 'SIGH', 'GASP']
CI = {c: i for i, c in enumerate(CODES)}


def write(ch, items):
    """Segment stream: code, gap before (cs), length (cs), level (0..63) | stress << 6. Long gaps and lengths spill into SIL."""
    seg, beat, phr, cur, index = [], [], [], [], {}
    cs = lambda t: int(round(t * 100))
    for key, T in items:
        s0, b0, p0, c0 = len(seg) // 4, len(beat) // 4, len(phr) // 5, len(cur) // 2
        now = 0
        for x in T['seg']:
            a = max(now, cs(x['t0'])); b = max(a + 2, cs(x['t1']))
            gap = a - now
            while gap > 255: seg += [0, 255, 0, 0]; gap -= 255
            L = b - a; code = CI[x['p']]; lv = int(round(np.clip(x['lv'], 0, 1) * 63)) | (min(3, 3 if x.get('beat') else x['s']) << 6)
            while L > 0:
                l = min(L, 255); seg += [code, gap, l, lv]; gap = 0; L -= l
            now = b
        for t, k, tg, f in T['beats']: beat += [cs(t), int(k * 255), tg, int(round((f + 1) * 127))]
        for t0, t1, fl, rise, lv in T['phrases']: phr += [cs(t0), cs(t1), fl, int(round((rise + 1) * 127)), int(lv * 255)]
        for a, b in zip(T['eff'], T['pit']): cur += [int(a * 255), int(round((b + 1) * 127))]
        rd = T['rd']; mi = lambda m: MOODS.index(m) if m in MOODS else -1
        bits = lambda L, names: sum(1 << names.index(v) for v in L)
        index[key] = [cs(T['dur']), s0, len(seg) // 4 - s0, b0, len(beat) // 4 - b0, p0, len(phr) // 5 - p0, c0, len(cur) // 2 - c0,
                      round(T['ar'], 2), round(T['va'], 2), round(T['k'], 2), mi(rd['mood']), mi(rd['tint']), mi(rd['first']), mi(rd['second']),
                      bits(rd['delivery'], DELIV), bits(rd['cues'], CUEL), EVENTS.index(rd['event']), round(T['conf'], 2)]
    pk = Pack(v=1, hz=CHZ, codes=CODES, moods=MOODS, deliv=DELIV, cues=CUEL, tags=TAGS, events=EVENTS, punct=PUNCT, lines=index)
    pk.add('seg', np.array(seg or [0] * 4, np.uint8)); pk.add('beat', np.array(beat or [0] * 4, np.uint16))
    pk.add('phr', np.array(phr or [0] * 5, np.uint16)); pk.add('cur', np.array(cur or [0, 127], np.uint8))
    pk.save(f'{ASSETS}/speech/{ch}.bin')


def main(only):
    rows = manifest(); AL = json.load(open(WORK + '/align.json'))
    rows = [r for r in rows if r['key'] in AL]
    D = {r['key']: describe(r, AL[r['key']]) for r in rows}
    by = collections.defaultdict(list)
    for r in rows:
        if r['fx'] in ('', 'mind'): by[r['speaker']].append(r)
    REF = {}
    for sp, L in by.items():
        ds = [D[r['key']] for r in L]; f = [d['f0'] for d in ds if d['f0'] is not None]
        REF[sp] = dict(n=len(L), db=float(np.median([d['db'] - VM[r['mood']].gain for d, r in zip(ds, L)])), f0=float(np.median(f)) if f else None,
                       rng=float(np.median([d['rng'] for d in ds])), rate=float(np.median([pace(AL[r['key']]) for r in L])))
    out = collections.defaultdict(list); report = []
    for r in rows:
        if only and not set(only) & set(r['chs']): continue
        ref = REF.get(r['speaker'], dict(n=0, db=-20, f0=None, rng=5, rate=4))
        T = track(r, AL[r['key']], D[r['key']], ref)
        for ch in r['chs']:
            if not only or ch in only: out[ch].append((r['key'], T))
        report.append(dict(id=r['id'], ar=round(T['ar'], 2), k=round(T['k'], 2), beats=len(T['beats']), phr=len(T['phrases']), conf=T['conf'], mood=r['mood'], tint=T['rd']['tint'], d=T['rd']['delivery'], c=T['rd']['cues']))
    for ch, items in out.items(): write(ch, items)
    json.dump(report, open(WORK + '/report.json', 'w'))
    print(len(report), 'tracks')


if __name__ == '__main__': main(sys.argv[1:])
