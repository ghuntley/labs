"""Judges a round of takes and keeps each as trimmed Opus."""
import json, os, subprocess, sys
import numpy as np, soundfile as sf
import ear

J = json.load(open(sys.argv[1])); C = J['cfg']

def miss(o, f, r):
    """Signed distance from where the line should land: (arousal, valence)."""
    return o['aro'] - min(r.get('aro', 0.42) + f['a'], f.get('top', 1)), o['val'] - (r.get('val', 0.45) + f['v'])

def feeling(o, f, r):
    if not f or 'aro' not in o: return 0.0
    ea, ev = miss(o, f, r)
    def off(e, want, mid):  # overshooting costs less than falling short
        w = want - mid; return abs(e) * (0.3 if abs(w) > 0.05 and e * w > 0 else 1.0)
    return -min(1.5, off(ea, f['a'], 0.08) * 3) - 0.5 * min(1.5, off(ev, f['v'], -0.1) * 2.5) - max(0, o['aro'] - f.get('top', 1) - 0.03)

def judge(o, j, r):
    sp, w = o['speech'], j['words']
    if sp < 0.12: return -99.0, False, 'silent'
    f = j.get('feel') or {}; hot = f.get('hot'); tiny = sp < 1.5; short = sp < 3 or hot
    ev = j.get('event')
    need = j.get('need', 0.0 if w <= 1 and len(j['want'][0]) < 6 else 0.5 if w <= 2 else 0.7 if w <= 4 else 0.84)
    if ev: need = max(0, need - 0.12)
    ratio = (sp - o['idle']) / j['exp']
    # Expressive delivery lowers both speaker similarity and predicted naturalness.
    x = max(0.0, o.get('aro', 0.5) - 0.65)
    simmin = j.get('simmin', 0 if tiny else (0.22 if short else C.get('simmin', 0.42) - 0.5 * x) * r.get('simk', 1))
    mosmin = j.get('mosmin', 0 if tiny else (1.8 if short else C.get('mosmin', 3.3) - 4 * x) * r.get('mosk', 1))
    if f.get('shout'): simmin, mosmin = min(simmin, 0.15), min(mosmin, 1.6)
    if f.get('hush'): simmin, mosmin = min(simmin, 0.25), min(mosmin, 2.5)
    why = [n for n, bad in (('words', o['acc'] < need or o['lost'] > (18 if ev else 12)), ('length', not 0.5 <= ratio <= (3.2 if w <= 3 else 2.4 if ev else 2.0)), ('pause', o['gap'] > 3.0),
                            ('voice', o.get('sim', 1) < simmin), ('quality', o.get('mos', 5) < mosmin), ('cutoff', o.get('capped'))) if bad]
    o['feel'] = round(feeling(o, f, r), 3)
    mos = o.get('mos', 4.0)
    s = 8 * o['acc'] + 0.4 * min(mos, 4.3) - 1.0 * max(0, 3.4 - mos) + 1.0 * min(o.get('sim', 0.65), 0.75) + 3.0 * o['feel']
    s -= max(0, ratio - 1.4) * 2 + max(0, 0.65 - ratio) * 4 + max(0, o['gap'] - 1.3) * 0.5 + (3 if o.get('capped') else 0)
    return round(s, 3), not why, ','.join(why)

def again(o, j, r):
    f = j.get('feel')
    if not f or 'aro' not in o or not j.get('retry'): return ''
    ea, _ = miss(o, f, r)
    if f.get('shout'): return ''
    if o['aro'] > f.get('top', 1) + 0.06 and o.get('mos', 5) < 4.1 or ea > C.get('over', 0.3) and o['aro'] > 0.7: return 'soft'
    if f['a'] > 0.2 and ea < -C.get('under', 0.22) or f['a'] < 0 and ea > 0.22: return 'hard'
    return ''

out = []
for e in J['ev']:
    j, r, p = e['line'], e['ref'], e['path']
    if not os.path.exists(p + '.wav'):
        out.append({'id': e['id'], 'i': e['i'], 'ok': False, 'score': -100, 'why': 'empty', 'err': e['g'].get('err', '')}); continue
    a, sr = sf.read(p + '.wav', dtype='float32'); x = ear.to16(a, sr)
    vp = np.array(r['vp'], np.float32) if 'vp' in r else None
    o = ear.listen(x, j['want'], None, full=False)
    seg = x[int(o['t0'] * 16000):int(o['t1'] * 16000)]
    if 'vp' in o:
        v = o.pop('vp')
        if vp is not None: o['sim'] = round(float(v @ vp), 3)
        if J['vp']: o['vp'] = [round(float(q), 3) for q in v]
        if o['speech'] >= 1.5 or J['all']:
            o['mos'] = round(ear.mos(seg), 2)
            if J['all'] or j.get('dims', True):
                A, D, V = ear.dims(seg[:16000 * 8]); o.update(aro=round(A, 3), dom=round(D, 3), val=round(V, 3))
    o['capped'] = bool(e['g'].get('limit')); o.setdefault('feel', 0)
    o['score'], o['ok'], o['why'] = judge(o, j, r); o['i'] = e['i']
    if e.get('for'): o['for'] = e['for']
    if o['ok'] and not e['last'] and not e.get('for'):
        g = again(o, j, r)
        if g: o['again'] = g
    if o['ok'] and o['acc'] > 0.97 and not J['all'] and not j.get('event'): o.pop('heard', None)
    y = a[max(0, int((o['t0'] - 0.1) * sr)):int((o['t1'] + 0.25) * sr)] if o['speech'] else a[:sr // 2]
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', C.get('kbps', '40k'), '-application', 'audio', p + '.ogg'], input=y.astype(np.float32).tobytes(), check=True)
    out.append({'id': e['id'], **o})
json.dump(out, open(sys.argv[2], 'w'))
