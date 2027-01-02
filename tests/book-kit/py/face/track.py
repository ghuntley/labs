"""Encodes performance tracks into a kit pack. Read by runtime/face/track.js."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kitpack import Pack

HZ = 100
PHONES = ['sil', 'AA', 'AE', 'AH', 'AX', 'EH', 'IH', 'IY', 'AO', 'UH', 'UW', 'ER',
          'P', 'B', 'M', 'F', 'V', 'TH', 'DH', 'T', 'D', 'N', 'L', 'S', 'Z', 'SH', 'ZH', 'CH', 'JH', 'R', 'W', 'Y', 'K', 'G', 'NG', 'HH',
          'voice', 'laugh', 'breath', 'sigh', 'gasp', 'sob', 'other']
PH = {p: i for i, p in enumerate(PHONES)}
EVENTS = ['beat', 'phrase', 'end', 'question', 'mood', 'moodK', 'nod', 'shake', 'shrug', 'think', 'glance', 'blink', 'delivery', 'cut']
EV = {e: i for i, e in enumerate(EVENTS)}
DELIVERY = {'whisper': 1, 'shout': 2, 'laugh': 4, 'sing': 8, 'cry': 16, 'soft': 32, 'strained': 64, 'fallback': 128}


def u8(x): return int(round(min(1, max(0, x)) * 255))


def encode(tracks, path, **meta):
    """tracks: [{id, dur, expr, k, arousal, valence, flags, conf,
                 segs: [(cls, t0, t1, amp, stress, word)], events: [(t, kind, v)]}]
    Gaps between segments become silence. For 'mood' events v is an expression name."""
    exprs = ['neutral']
    def ex(n):
        if n not in exprs: exprs.append(n)
        return exprs.index(n)
    cols = {k: [] for k in ('dur', 'expr', 'k', 'aro', 'val', 'flags', 'conf', 'nseg', 'nev', 'cls', 'len', 'att', 'evt', 'evk', 'evv')}
    ids = []; silent = []; opts = {}
    for tr in tracks:
        if tr.get('silent'): silent.append(len(ids))
        if tr.get('opts'): opts[str(len(ids))] = tr['opts']
        ids.append(str(tr['id']).replace('\n', ' '))
        n0, e0 = len(cols['cls']), len(cols['evt'])
        cur = 0

        def put(c, end, att):
            nonlocal cur
            d = end - cur
            while d > 0:
                step = min(d, 255); d -= step; cur += step
                cols['cls'].append(c); cols['len'].append(step); cols['att'].append(att | (128 if d > 0 else 0))
                att &= ~64
        for c, t0, t1, amp, stress, word in tr.get('segs', []):
            a, b = int(round(t0 * HZ)), int(round(t1 * HZ))
            if a > cur: put(0, a, 0)
            if b <= cur: b = cur + 1 if c in ('P', 'B', 'M') else cur
            if b <= cur: continue
            put(PH.get(c, PH['AX']), b, int(round(min(1, max(0, amp)) * 15)) | (min(3, int(stress)) << 4) | (64 if word else 0))
        dur = max(cur, int(round(tr['dur'] * HZ)))
        if dur > cur: put(0, dur, 0)
        et = 0
        for t, kind, v in sorted(tr.get('events', []), key=lambda e: e[0]):
            q = max(et, int(round(t * HZ)))
            cols['evt'].append(min(65535, q - et)); et += min(65535, q - et); cols['evk'].append(EV[kind])
            cols['evv'].append(ex(v) if kind == 'mood' else int(v) if kind == 'delivery' else u8(v))
        cols['dur'].append(min(65535, dur)); cols['expr'].append(ex(tr.get('expr', 'neutral'))); cols['k'].append(u8(tr.get('k', 0)))
        cols['aro'].append(u8(tr.get('arousal', 0.4))); cols['val'].append(int(round(min(1, max(-1, tr.get('valence', 0))) * 127)))
        cols['flags'].append(int(tr.get('flags', 0))); cols['conf'].append(u8(tr.get('conf', 1)))
        cols['nseg'].append(len(cols['cls']) - n0); cols['nev'].append(len(cols['evt']) - e0)
    if silent: meta['silent'] = silent
    if opts: meta['opts'] = opts
    pk = Pack(kind='face-tracks', v=1, hz=HZ, exprs=exprs, **meta)
    pk.add('ids', np.frombuffer('\n'.join(ids).encode(), np.uint8))
    types = {'dur': 'u2', 'nseg': 'u2', 'nev': 'u2', 'evt': 'u2', 'val': 'i1'}
    for k, v in cols.items(): pk.add(k, np.array(v, dtype=types.get(k, 'u1')))
    return pk.save(path)
