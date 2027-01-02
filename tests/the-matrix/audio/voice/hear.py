"""Extra hearings for transcripts. One recogniser pass is unreliable on short lines, where one wrong word changes the meaning.

The leading takes of every line, and any take with a doubtful transcript, are heard again by Whisper
(when faster-whisper is installed). Where the two recognisers disagree, Parakeet listens once more with extra
silence around the clip. `doubt` is the share of hearings that differ from the script.
Results are cached in $MXA_WORK/hear-cache.json."""
import json, os, random
import numpy as np
import judge as J, text as T, worker as W

SHORT = 6
CACHE = os.path.join(J.WORK, 'hear-cache.json')
_m = {}


def _load(f, i):
    m = os.environ.get('MXA_MIRROR')   # optional local copy of the queue's output
    if m and os.path.exists(os.path.join(m, *f.split('/')[-2:])): f = os.path.join(m, *f.split('/')[-2:])
    return J.resample(W.read(f)[1][i], 44100, 16000).astype(np.float32)


def _z(s): return np.zeros(int(s * 16000), np.float32)


def parakeet(x, pad=1.0):
    if 'p' not in _m: _m['p'] = J.Judge(mos=False)
    return _m['p'].asr(np.concatenate([_z(pad), x, _z(pad)]))


def whisper():
    if 'w' not in _m:
        try:
            from faster_whisper import WhisperModel
            _m['w'] = WhisperModel(os.environ.get('MXA_WHISPER', 'small.en'), device='cpu', compute_type='int8', cpu_threads=4)
        except Exception as e:
            print('no second recogniser:', e); _m['w'] = None
    return _m['w']


def alone(x):
    s, _ = whisper().transcribe(np.concatenate([_z(0.5), x, _z(0.5)]), beam_size=5, language='en', condition_on_previous_text=False, without_timestamps=True)
    return ' '.join(q.text.strip() for q in s)


def together(xs):
    """Several unrelated clips in one pass, split again by word timing."""
    parts, spans, p = [_z(0.6)], [], 9600
    for x in xs: spans.append((p / 16000, (p + len(x)) / 16000)); parts += [x, _z(0.8)]; p += len(x) + 12800
    s, _ = whisper().transcribe(np.concatenate(parts), beam_size=3, language='en', condition_on_previous_text=False, word_timestamps=True)
    out = ['' for _ in xs]
    for seg in s:
        for w in seg.words:
            c = (w.start + w.end) / 2
            out[min(range(len(spans)), key=lambda k: max(spans[k][0] - c, c - spans[k][1], 0))] += w.word
    return [o.strip() for o in out]


def save(c):
    json.dump(c, open(CACHE + f'.{os.getpid()}', 'w')); os.replace(CACHE + f'.{os.getpid()}', CACHE)


_seen = None


def known(row):
    """Whether this take was already checked, so earlier findings are kept."""
    global _seen
    if _seen is None: _seen = {k for k, v in json.load(open(CACHE)).items() if 'w' in v or 'p' in v} if os.path.exists(CACHE) else set()
    return f'{row[0]}/{row[4]["id"]}/{row[1]}' in _seen


def off(job, h): return T.errors(job['want'], h)[1] > 0


def hear(rows):
    """rows: [(phase, i, take, emb, job, path)] to check. Adds t['heard'] and t['doubt'] and adopts the majority transcript."""
    c = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    rows = [(f'{ph}/{job["id"]}/{i}', i, t, job, f) for ph, i, t, e, job, f in rows if 'attr' in t and job['nw'] > 0]
    audio = {}
    get = lambda r: audio[r[0]] if r[0] in audio else audio.setdefault(r[0], _load(r[4], r[1]))
    need = [r for r in rows if 'w' not in c.get(r[0], {})]
    if need and whisper():
        random.Random(1).shuffle(need); batch = []; n = [0]   # keep takes of one line apart

        def flush():
            for r, h in zip(batch, together([get(r) for r in batch])):
                if off(r[3], h) or off(r[3], r[2]['asr']): h = alone(get(r))   # a slip may be the batching's fault
                c.setdefault(r[0], {})['w'] = h; audio.pop(r[0], None)
            batch.clear(); n[0] += 1
            if n[0] % 10 == 0: save(c)
        for r in need:
            if batch and (sum(len(get(b)) for b in batch) + len(get(r)) + 12800 * len(batch) > 16000 * 26 or any(b[3]['want'] == r[3]['want'] for b in batch)): flush()
            batch.append(r)
        if batch: flush()
        save(c)
    dirty = False
    for r in rows:
        k, i, t, job, f = r; e = c.setdefault(k, {})
        if 'p' not in e and (off(job, t['asr']) or ('w' in e and off(job, e['w']))): e['p'] = parakeet(get(r)); dirty = True
        audio.pop(k, None)
    if dirty: save(c)
    for k, i, t, job, f in rows:
        H = [t['asr'], *[c[k][q] for q in ('w', 'p') if q in c[k]]]
        E = sorted(((T.errors(job['want'], h), h) for h in H), key=lambda e: e[0][1])
        t['heard'] = H; t['doubt'] = round(sum(e[1] > 0 for e, _ in E) / len(E), 2)
        (wer, cer, lost), h = E[len(E) // 2] if len(E) == 3 else E[0]
        t.update(asr=h, wer=round(wer, 3), cer=round(cer, 3), lost=lost)


def endings(rows):
    """Adds t['end']: the level of a take's last 40 ms relative to its speech, in dB. Near 0 means it was cut off mid-word."""
    c = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    dirty = False
    for ph, i, t, e, job, f in rows:
        d = c.setdefault(f'{ph}/{job["id"]}/{i}', {})
        if 'e' not in d:
            x = _load(f, i); n = len(x) // 160
            v = 10 * np.log10((x[:n * 160].reshape(n, 160) ** 2).mean(1) + 1e-10) if n > 10 else np.full(10, -99.0)
            d['e'] = round(float(v[-4:].mean() - np.percentile(v, 95)), 1); dirty = True
        t['end'] = d['e']
    if dirty: save(c)
