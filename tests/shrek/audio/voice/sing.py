#!/usr/bin/env python3
"""Sings every `sung` line to the settings in songs.py and mixes in its backing.

  sing.py REFS LINES [--out /tmp/w/songs] [--only chapter/id,...] [--again] [--more N]
  --more N gives unclear parts N more takes and mixes again.

SoulX-Singer (Apache-2.0) performs the notes in each character's designed voice. A voice learns to sing in two
steps: its spoken reference is aligned word by word, a practice phrase is sung from that, and the sung phrase
becomes the reference for the real lines. Takes are judged on pitch and on whether the words come through.
Writes <key>.wav (mix), <key>.dry.wav (lead voice) and <key>.json for pack.py.
"""
import argparse, hashlib, json, os, subprocess, sys, time, zlib
import numpy as np, soundfile as sf, soxr, parselmouth
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, 'kit'), os.path.join(HERE, '../music')]
import produce, direction as D, lips, master, songs, ears, score
from cast import VOICES, role

H = os.environ.get('HV_HOME', '/tmp/hv'); SR = 24000; PAD = .3; N20 = int(.2 * SR)
MODEL = H + '/m/soulx.gguf'
IMPL = ['--backend-impl', 'optimized_v1'] if 'avx512f' in open('/proc/cpuinfo').read() else []
hz = lambda m: 440 * 2 ** ((np.asarray(m, float) - 69) / 12)
midi = lambda f: 69 + 12 * np.log2(np.maximum(f, 1) / 440)
ph_of = lambda ph: 'en_' + '-'.join(ph)

# Where each voice sings comfortably (MIDI), and how far under the voice the backing sits.
CENTRE = {'donkey': 59, 'fiona': 69, 'hood': 58, 'cinderella': 70, 'villagerf': 62, 'townsman': 60, 'merryman': 58, 'man2': 53, 'villager': 52}
UNDER = {'waltz': 9, 'jig': 9, 'party': 7, 'soul': 10, 'travel': 12, 'ballad': 11, 'lonely': 16, 'air': 15}
PRACTICE = [("come:0:1 and:2:0.5 sing:4:1.5 with:5:0.5 me:7:2 _::0.5 the:4:0.5 light:5+7:1+1 is:9:0.5 shining:7+5:1+1 over:4+2:1+1 all:0:2.5", .4),
            ("oh:0:1 sing:-3:0.5 a:-1:0.5 new:0:1 song:4:1.5 _::0.5 let:2:0.5 the:0:0.5 morning:2+4:1+1 rise:7+5:1.5+1 and:4:0.5 fill:5:1 our:4:0.5 hearts:2:1 with:0:0.5 joy:-1+0:1+2", .42)]


def f0(a, lo=60, hi=1200):
    p = parselmouth.Sound(a.astype(np.float64), SR).to_pitch_ac(time_step=.01, pitch_floor=lo, pitch_ceiling=hi, octave_jump_cost=.5)
    n = int(len(a) / SR * 50); xs = p.xs(); v = p.selected_array['frequency']
    return v[np.clip(np.searchsorted(xs, np.arange(n) / 50 + .01), 0, len(xs) - 1)]


def meta(notes, t0=None, end=None, contour=None):
    """notes: [(start, len, midi, phonemes, kind, word)] -> SoulX segment starting at t0."""
    t0 = notes[0][0] - PAD if t0 is None else t0
    rows, at = [], t0
    for s, d, p, ph, k, w in notes:
        gap = s - at
        if gap > .03 or not rows: rows.append(['<SP>', '<SP>', 0, 1, max(gap, .02)])
        elif gap > 0: rows[-1][4] += gap
        elif gap < 0: d = max(.04, d + gap)
        rows.append([w, ph, int(p), k, d]); at = max(at, s) + d
    rows.append(['<SP>', '<SP>', 0, 1, max(.1, (end - at) if end else PAD)])
    total = sum(r[4] for r in rows)
    seg = {'index': 'seg', 'language': 'English', 'time': [0, int(total * 1000) + 20], 'duration': ' '.join(f'{r[4]:.3f}' for r in rows),
           'text': ' '.join(r[0] for r in rows), 'phoneme': ' '.join(r[1] for r in rows), 'note_pitch': ' '.join(str(r[2]) for r in rows), 'note_type': ' '.join(str(r[3]) for r in rows)}
    if contour is not None: seg['f0'] = ' '.join(f'{v:.1f}' for v in contour)
    return seg


def perform(ref, seg, seed=1, steps=16, cfg=3.0):
    tf, wf = f'{WORK}/t.json', f'{WORK}/o.wav'; json.dump([seg], open(tf, 'w'))
    if os.path.exists(wf): os.remove(wf)
    cmd = [H + '/acpp/audiocpp_cli', '--backend', 'cpu', '--threads', os.environ.get('SING_THREADS', str(os.cpu_count())), *IMPL, '--task', 'gen', '--family', 'soulx_singer',
           '--model', MODEL, '--voice-ref', ref + '.wav', '--out', wf]
    for k, v in dict(reference_metadata_file=ref + '.json', target_metadata_file=tf, control='score', num_steps=steps, guidance_scale=cfg, seed=seed).items(): cmd += ['--request-option', f'{k}={v}']
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=1800)
    if r.returncode: raise RuntimeError((r.stdout[-300:] + r.stderr[-800:]).strip())
    a, sr = sf.read(wf, dtype='float32')
    if a.ndim > 1: a = a.mean(1)
    return a if sr == SR else soxr.resample(a, sr, SR).astype(np.float32)


def judge(a, seg, text):
    ds = [float(x) for x in seg['duration'].split()]; ps = [int(x) for x in seg['note_pitch'].split()]
    lo, hi = min(p for p in ps if p), max(ps)
    f = f0(a, max(55, float(hz(lo - 8))), min(1600, float(hz(hi + 8))))
    at = 0; hit = tot = vo = 0
    for d, p in zip(ds, ps):
        if p:
            i = int((at + d * .25) * 50); j = max(i + 1, int((at + d * .85) * 50)); s = f[i:j]
            tot += len(s); v = s[s > 0]; vo += len(v); hit += int((np.abs(midi(v) - p) < 1).sum())
        at += d
    heard = ''
    if text:
        x = ears.to16(a, SR); heard = ' '.join(w for w, _ in ears.hear(x / (np.abs(x).max() + 1e-6) * .7))
    cer = min(1, ears.errors(text, heard)[0]) if text else 0
    r = dict(hit=round(hit / max(1, tot), 3), vo=round(vo / max(1, tot), 3), cer=round(cer, 3), heard=heard)
    r['q'] = round((1 - cer if text else .8) + .6 * r['hit'] + .3 * r['vo'], 3)
    return r


def best(ref, seg, text, seed, tries=3, steps=16, alt=None):
    top = None
    for k in range(tries):
        s = alt if alt and k == 1 else seg
        a = perform(ref, s, seed + k * 101, steps, 3.0 if k < 2 else 2.5); r = judge(a, s, text); r['seed'] = seed + k * 101
        if top is None or r['q'] > top[0]['q']: top = (r, a)
        if r['cer'] < .1 and r['hit'] > .6: break
    return top


def keep(path, a, seg):
    a = master.fit(a, max(len(a), int((seg['time'][1] / 1000 + .05) * SR)))
    sf.write(path + '.wav', a / (np.abs(a).max() + 1e-6) * .8, SR, subtype='PCM_16'); json.dump([seg], open(path + '.json', 'w'))


def singer(v, refs, R):
    """-> path stem of the sung reference for voice v."""
    stem = f"{WORK}/{v}-{R[v]['h']}"
    if os.path.exists(stem + '.json'): return stem
    a, sr = sf.read(f'{refs}/{v}.flac', dtype='float32')
    if sr != SR: a = soxr.resample(a, sr, SR).astype(np.float32)
    ws = lips.words(R[v]['text']); spans = lips.align(ears.to16(a, SR), ws)
    base = R[v]['f0']; f = f0(a, max(55, base * .6), base * 2.2); usual = int(round(float(midi(base))))
    notes = []
    for w, (s, e) in zip(ws, spans):
        c = f[int(s * 50):max(int(s * 50) + 1, int(e * 50))]; c = c[c > 0]
        notes.append((s, max(.06, e - s), int(round(float(midi(np.median(c))))) if len(c) else usual, ph_of(songs.pronounce(w)), 2, w))
    keep(stem + '-0', a, meta(notes, 0, len(a) / SR))
    centre = CENTRE.get(v, 64 if VOICES[v]['g'] in 'fc' else 55); src = stem + '-0'
    for i, (spec, beat) in enumerate(PRACTICE):
        notes, t, text = [], 0., []
        for tok in spec.split():
            w, ps, bs = tok.split(':')
            if w == '_': t += float(bs) * beat; continue
            text.append(w)
            for k, (p, b) in enumerate(zip(ps.split('+'), bs.split('+'))):
                d = float(b) * beat; notes.append((t, d, centre - 3 + int(p), ph_of(songs.pronounce(w)), 3 if k else 2, w)); t += d
        seg = meta(notes); r, y = best(src, seg, ' '.join(text), 21 + i, 2, 20)
        print(f'  {v} practice {i + 1}: {r}', flush=True)
        src = stem if i == len(PRACTICE) - 1 else f'{stem}-{i + 1}'; keep(src, y, seg)
    return stem


def whole(notes, split=False):
    """Joins syllables back into words, the way SoulX-Singer was trained: one entry per note, later notes of a word marked 3.
    `split` keeps each syllable on its own note, which is clearer in quick passages."""
    out, words = [], {}
    for t, d, p, ph, k, w, i in notes:
        if k == 2: words.setdefault(i, []).extend(ph)
    for t, d, p, ph, k, w, i in notes:
        first = not out or out[-1][6] != i
        out.append([t, d, p, ph_of(ph if split else words[i]), k if split else 2 if first else 3, w.lower(), i])
    # very short notes borrow a little from their neighbours
    for j, q in enumerate(out):
        need = .14 - q[1]
        if need <= 0: continue
        if j and abs(out[j - 1][0] + out[j - 1][1] - q[0]) < .01 and out[j - 1][1] > .3:
            b = min(need, .05); q[0] -= b; q[1] += b; out[j - 1][1] -= b; need -= b
        if need > 0 and j + 1 < len(out) and abs(q[0] + q[1] - out[j + 1][0]) < .01 and out[j + 1][1] > .3:
            b = min(need, .05); q[1] += b; out[j + 1][0] += b; out[j + 1][1] -= b
    return [tuple(q[:6]) for q in out]


def runs(notes, most=9.0, starts=None):
    out, cur = [], []
    for q in notes:
        if cur and q[4] == 2 and (starts is None or any(abs(q[0] - t) < .06 for t in starts)) and q[0] - (cur[-1][0] + cur[-1][1]) > .04 and q[0] - cur[0][0] > most * .45 and notes[-1][0] - cur[0][0] > most: out.append(cur); cur = []
        cur.append(q)
    return out + [cur]


def retune(a, notes, pull=.7, wobble=0.0, seed=0):
    """Draws the sung pitch toward the written notes; `wobble` adds a comic, unsteady vibrato."""
    from parselmouth.praat import call
    ps = [q[2] for q in notes]; lo, hi = max(55, float(hz(min(ps) - 8))), min(1600, float(hz(max(ps) + 8)))
    snd = parselmouth.Sound(a.astype(np.float64), SR); man = call(snd, 'To Manipulation', .01, lo, hi); tier = call(man, 'Extract pitch tier')
    n = call(tier, 'Get number of points'); pts = [(call(tier, 'Get time from index', i), call(tier, 'Get value at index', i)) for i in range(1, n + 1)]
    call(tier, 'Remove points between', 0, len(a) / SR + 1); r = np.random.default_rng(seed)
    off = {j: r.uniform(-.6, .6) for j in range(len(notes))}
    j = 0
    for t, f in pts:
        while j + 1 < len(notes) and notes[j + 1][0] <= t: j += 1
        s, d, p = notes[j][:3]; m = float(midi(f)); u = t - s
        if -.02 < u < d + .05 and abs(m - p) < 3:
            w = pull * min(1, max(0, u / .06))
            m += (p - m) * w
            if wobble: m += wobble * (off[j] * .6 + .55 * np.sin(2 * np.pi * 6.5 * u) * min(1, max(0, (u - .15) / .3)) - .8 * np.exp(-max(0, u) * 12))
        call(tier, 'Add point', t, float(hz(m)))
    call([tier, man], 'Replace pitch tier')
    return master.fit(call(man, 'Get resynthesis (overlap-add)').values[0].astype(np.float32), len(a))


MORE = 0   # extra takes for parts whose words came out unclear


def voice_part(v, refs, R, notes, total, text, seed, tries, before=(), alt=None, said=None, more=None):
    more = MORE if more is None else more
    key = hashlib.sha1(json.dumps([v, R[v]['h'], notes, seed, tries, 2, *before]).encode()).hexdigest()[:14]; c = f'{WORK}/p-{key}'
    if os.path.exists(c + '.json'):
        r, a = json.load(open(c + '.json')), sf.read(c + '.wav', dtype='float32')[0]
        if not more or before or r['cer'] < .08 or r.get('more', 0) >= more: return r, a
        r2, a2 = voice_part(v, refs, R, notes, total, text, seed + 5000, more, before, alt, said, 0)
        if r2['q'] > r['q']: r, a = r2, a2; sf.write(c + '.wav', a, SR, subtype='FLOAT')
        r = dict(r, more=more); json.dump(r, open(c + '.json', 'w')); return r, a
    ref = singer(v, refs, R); out = np.zeros(int(total * SR) + SR, np.float32); rs = []
    if before:   # a lone note sings poorly: sing a run-up to it and cut that away
        pre = sum(d for d, _ in before) + .3; t = notes[0][0] - pre; lead = []
        for d, p in before: lead.append((t, d, p, 'en_L-AA1', 2, 'la')); t += d
        seg = meta(lead + list(notes)); r, a = best(ref, seg, text, seed, tries)
        a = a[int(pre * SR):].copy(); a[:N20] = 0; a[N20:N20 + 1200] *= np.linspace(0, 1, 1200)
        i = int(round((notes[0][0] - PAD) * SR)); a = a[:len(out) - i]; out[i:i + len(a)] = a
        r = dict(r, **judge(a, meta(notes), text))
        sf.write(c + '.wav', out, SR, subtype='FLOAT'); json.dump(r, open(c + '.json', 'w')); return r, out
    for k, run in enumerate(runs(notes, starts={t for t, _ in said} if said else None)):
        seg = meta(run); lo, hi = run[0][0] - .01, run[-1][0] + .01
        words = ' '.join(w for t, w in said if lo <= t <= hi) if text else ''
        other = meta([q for q in alt if lo <= q[0] <= hi]) if alt else None
        r, a = best(ref, seg, words, seed + k * 7, tries, alt=other); rs.append(r)
        i = int(round((run[0][0] - PAD) * SR)); a = a[:len(out) - i].copy(); f = min(len(a), 480); a[-f:] *= np.linspace(1, 0, f); out[i:i + len(a)] += a
    r = {k: round(float(np.mean([x[k] for x in rs])), 3) for k in ('hit', 'vo', 'cer', 'q')}; r['heard'] = ' '.join(x['heard'] for x in rs)
    sf.write(c + '.wav', out, SR, subtype='FLOAT'); json.dump(r, open(c + '.json', 'w'))
    return r, out


def backing(S):
    st = S['S'].get('style', 'air'); meter = S['S'].get('meter', 4)
    if S['S'].get('flow'): S = dict(S, beats=S['beats'] + meter, prog=S['prog'] + [score.Chord(S['prog'][-1].name, S['beats'], meter)])   # runs on under the next line
    c = songs.accompany(S)
    if st in ('waltz', 'jig', 'party', 'soul', 'travel', 'ballad') and not S['S'].get('cut') and not S['S'].get('flow'):
        # land on the last stressed note with one ringing chord
        P = S['S'].get('pulse', 1); on = lambda t: abs((t - S['lead']) / P - round((t - S['lead']) / P)) < 1e-3
        end = max(t for t, d, p, k, s in S['grid'] if k == 2 and on(t)) - S['lead']
        ch = c.chord(end + .01); ring = max(1.0, S['beats'] - S['lead'] - end)
        for p in c.parts:
            if p.inst in ('glock', 'solo'): continue
            p.ev = [e for e in p.ev if e[0] < end - .02]
            if p.inst == 'perc':
                p.n(end, 1, {'party': 'c', 'soul': 'c', 'jig': 'tamb', 'waltz': 'tri', 'travel': 'wood'}.get(st, 'tri'), .7)
                if st in ('party', 'soul'): p.n(end, 1, 'k', .9)
            elif p.inst in ('tuba_s', 'bass', 'cb_p', 'vc'): p.n(end, ring, ch.low(33), .85)
            elif p.inst in ('vln_p', 'tpt_s', 'egtr'): p.n(end, ring, c.voicing(ch, 60, 74, 3), .8)
            else: p.n(end, ring, c.voicing(ch, 55, 72, 4), .75)
        if st in ('waltz', 'jig'): c.part('hn' if st == 'jig' else 'cl', db=-6).n(end, ring, c.voicing(ch, 55, 70, 3), .6)
    m = score.master(c.render(loop=False, tail=2.0), -20, loop=False)[0].mean(1)
    return soxr.resample(m, score.SR, SR).astype(np.float32)


def upbeat(ch, l):
    """Seconds of upbeat before the first downbeat of a sung line."""
    S = songs.compose(f"{ch}/{l['id']}", l, VOICES[role(l['who'])['voice']]['g'])
    return S['lead'] * 60 / S['S']['bpm'] - S['notes'][0][0] + .08


def sing(ch, l, refs, R, out, again=False, after=None):
    name = f"{ch}/{l['id']}"; v0 = role(l['who'])['voice']; key = D.key_of(l, v0)
    S = songs.compose(name, l, VOICES[v0]['g']); o = S['S']; st = o.get('style', 'air'); spb = 60 / o['bpm']
    flow = bool(o.get('flow') and after); room = upbeat(ch, after) if flow else 0
    if flow: S = songs.compose(name, l, VOICES[v0]['g'], room=room + .05)
    voices = [x for x in o.get('voices', [(v0, 0, 1)]) if x[0] in R] or [(v0, 0, 1)]
    stamp = hashlib.sha1(json.dumps([S['notes'], o, [R[v]['h'] for v, *_ in voices], room, 5], default=str).encode()).hexdigest()[:12]
    if not again and os.path.exists(f'{out}/{key}.json') and json.load(open(f'{out}/{key}.json')).get('stamp') == stamp: return
    t0 = time.time()
    # room before the first note for the model; trimmed away afterwards
    shift = PAD + .1; notes = [(t + shift, *rest) for t, *rest in S['notes']]
    end = notes[-1][0] + notes[-1][1]; total = max(end, S['beats'] * spb + shift) + 2.5
    text = '' if st == 'air' and o.get('notes') else l['text']
    seed = zlib.crc32(name.encode()) % 10000; mix = np.zeros(int(total * SR) + SR, np.float32); lead = None; facts = []; got = []
    said = [(t, w) for j, (t, d, p, ph, k, w, wi) in enumerate(notes) if not j or notes[j - 1][6] != wi]
    for n, (v, steps, g) in enumerate(voices):
        mine = [(t, d, songs.harmony(p, steps, o), *rest) for t, d, p, *rest in notes]
        # a harmony that strays far from the singer's range moves by an octave
        mid = np.median([q[2] for q in mine]); cen = CENTRE.get(v, 64 if VOICES[v]['g'] in 'fc' else 55)
        lift = o.get('lift', 0); move = (12 * round((cen - mid) / 12) if n and abs(mid - cen) > 9 else 0) - lift
        mine = [(t, d, p + move, *rest) for t, d, p, *rest in mine]
        quick = bool(o.get('split')); low = whole(mine, quick); alt = whole(mine, not quick) if text else None
        before = [(d * spb, p - lift) for _, d, p, *_ in songs.written(o.get('before', ''))]
        r, a = voice_part(v, refs, R, low, total, text, seed + n * 13, 3 if n == 0 else 1, before, alt, said)
        a = retune(a, low, .85 if st == 'waltz' else .6, o.get('wobble', 0), seed)
        if o.get('held'): k = int((end - .5) * SR); a = a.copy(); a[k:k + SR // 4] *= np.linspace(1, 0, SR // 4); a[k + SR // 4:] = 0
        if lift: a = master.shift(a, lift)
        a = master.compress(master.level(master.filt(a, 'high', 90)))
        got.append([g, a]); facts.append(dict(r, voice=v))
    # in a chorus the clearest voice comes forward
    c = min(range(len(got)), key=lambda i: facts[i]['cer'])
    if c and facts[0]['cer'] - facts[c]['cer'] > .06: got[c][0] = max(got[c][0], got[0][0]); got[0][0] *= .7
    for n in range(len(got)):   # and a muddled one steps back
        if facts[n]['cer'] - facts[c]['cer'] > .15: got[n][0] *= .5
    lead = got[0][1]
    for n, (g, a) in enumerate(got):
        lag = int(SR * (.012 + .01 * n)) if n and st in ('party', 'jig') else 0
        mix[lag:] += g * a[:len(a) - lag]
    vox = master.reverb(master.level(mix), 1.1 if st != 'air' else 1.6, .16 if st != 'air' else .22, tail=0)
    b = backing(S); i = int(round((S['lead'] * spb + shift) * SR)); b = master.level(b, master.TARGET - UNDER.get(st, 10))
    full = vox.copy(); m = min(len(b), len(full) - i); full[i:i + m] += b[:m]
    start = int((notes[0][0] - .08) * SR)
    beat = S['lead'] * spb + shift - start / SR
    dur = (end - start / SR) + (0 if o.get('cut') else .1); sync = {}
    if o.get('cut'): stop = int(end * SR); fade = int(.012 * SR)
    elif flow:
        # The game should ask for the next line a little before it is due; the mixer then starts it on the beat.
        nxt = beat + (S['beats'] - S['lead']) * spb; dur = nxt - room - .4; sync = {'bpm': o['bpm'], 'beat': round(beat, 3), 'next': round(nxt, 3)}
        stop = min(len(full), start + int((nxt + .5) * SR)); fade = int(.5 * SR)
    else:
        if st in ('waltz', 'jig', 'party'): sync = {'bpm': o['bpm'], 'beat': round(beat, 3), 'next': 0}
        stop = min(len(full), int((end + (.9 if st in ('ballad', 'air', 'soul', 'lonely') else .6)) * SR)); fade = int(.4 * SR)
    full = master.limit(master.level(full[start:stop], master.TARGET + 1 + o.get('db', 0)))
    full[-fade:] *= np.linspace(1, 0, fade); full[:120] *= np.linspace(0, 1, 120)
    dry = lead[start:stop]
    spans = {}
    for t, d, p, ph, k, w, wi in notes:
        s = spans.setdefault(wi, [t - start / SR, 0]); s[1] = t + d - start / SR
    sf.write(f'{out}/{key}.wav', full, SR, subtype='PCM_16'); sf.write(f'{out}/{key}.dry.wav', dry, SR, subtype='PCM_16')
    json.dump({'line': name, 'stamp': stamp, 'dur': round(dur, 2), 'spans': [[round(a, 3), round(b, 3)] for _, (a, b) in sorted(spans.items())], 'parts': facts, **sync, **({'key': score.pc(o['key'])} if sync else {}), **({'held': 1} if o.get('held') else {})}, open(f'{out}/{key}.json', 'w'))
    f = facts[0]; print(f"{name:20} {dur:4.1f}s hit {f['hit']:.2f} cer {f['cer']:.2f} ({time.time() - t0:.0f}s) {f['heard']}", flush=True)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('refs'); ap.add_argument('src'); ap.add_argument('--out', default='/tmp/w/songs'); ap.add_argument('--only'); ap.add_argument('--again', action='store_true'); ap.add_argument('--more', type=int, default=0)
    a = ap.parse_args(); MORE = a.more; lips.fetch(); WORK = a.out + '/work'; os.makedirs(WORK, exist_ok=True)
    if not os.path.exists(MODEL):
        subprocess.run(['curl', '-fsSL', '--retry', '5', '-o', MODEL + '.part', 'https://huggingface.co/audio-cpp/SoulX-Singer-GGUF/resolve/main/SoulX-Singer-GGUF/soulx-singer-q8_0.gguf'], check=True); os.replace(MODEL + '.part', MODEL)
    R = json.load(open(a.refs + '/refs.json'))
    for ch, L in produce.chapters(a.src):
        for i, l in enumerate(L):
            if produce.sung(l) and (not a.only or any(f"{ch}/{l['id']}".startswith(x) for x in a.only.split(','))):
                nx = L[i + 1] if i + 1 < len(L) and produce.sung(L[i + 1]) else None
                sing(ch, l, a.refs, R, a.out, a.again or bool(a.more), nx)
