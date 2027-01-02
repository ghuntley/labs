"""Records queued voice jobs and keeps the best take of each line.

  python studio.py QUEUE NAME

QUEUE/jobs/<batch>.json   lists of jobs, worked in name order. Any number of workers may share a queue.
QUEUE/refs/<voice>.flac   one designed reference per character; refs.json holds {voice: {text, ar, val, f0}}.
QUEUE/out/<batch>/        <id>.<n>.flac for every take and <id>.json with the measurements.
A STOP file in QUEUE ends every worker. Changing the scripts in QUEUE/kit reloads them.

Audition: {id, kind: 'cast', text, design, seed}                                   Qwen3-TTS VoiceDesign
Line:     {id, voice, want, exp, words, feel, takes: [{text, seed, opt, ref, fix, prev}], min, floor}   Fish Audio Drama 3
A job with `only` is left to the worker of that name.
"""
import glob, hashlib, io, json, math, os, sys, threading, time, traceback, zlib
import numpy as np, soundfile as sf
import ears, engine

Q, ME = sys.argv[1], sys.argv[2]
W = engine.HOME + '/w'
os.makedirs(W, exist_ok=True)
IDLE = float(os.environ.get('STUDIO_IDLE', 5400 if ME == 'local' else 2400))
NOW = {}


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    tmp = f'{path}.{ME}.tmp'
    for n in range(8):  # shared storage sometimes refuses a write for a moment
        try:
            with open(tmp, 'wb') as f:
                f.write(data if isinstance(data, bytes) else json.dumps(data).encode())
            os.replace(tmp, path); return
        except OSError:
            if n == 7: raise
            time.sleep(1 + n * 2)


LOCK = threading.Lock()


def status(**k):
    with LOCK:
        if k:
            NOW.clear(); NOW.update(k)
        try:
            put(f'{Q}/status/{ME}.json', {'t': int(time.time()), **NOW})
        except Exception:
            pass


def heartbeat():
    while True:
        time.sleep(120); status()


def flac(x, sr):
    b = io.BytesIO(); sf.write(b, np.clip(x, -1, 1), sr, format='FLAC', subtype='PCM_16'); return b.getvalue()


def to_wav(src, dst):
    x, sr = sf.read(io.BytesIO(open(src, 'rb').read()), dtype='float32'); sf.write(dst, x, sr, subtype='PCM_16'); return x, sr


REFS = {}


def ref(v):
    if v not in REFS:
        p = f'{W}/{v}.wav'; x, sr = to_wav(f'{Q}/refs/{v}.flac', p)
        REFS[v] = dict(json.load(open(f'{Q}/refs/refs.json'))[v], path=p, vp=ears.voiceprint(ears.mono16(x, sr)))
    return REFS[v]


def trim(x, sr, o, pre=0.06, post=0.18):
    return x[max(0, int((o['t0'] - pre) * sr)):int((o['t1'] + post) * sr)] if o['len'] else x


# ------------------------------------------------------------------ judging
def feeling(o, f, r):
    """How well a take lands on its direction, about -1.5..1.
    f.ar and f.val are shifts from the speaker's resting voice. Falling short costs more than going too far."""
    if not f or o['len'] < 0.8:
        return 0.0

    def off(k, mid):
        rest = 0.5 * (r.get(k, mid) + mid)  # half the speaker's own baseline, half the common one
        want = f.get(k, 0.0); e = o[k] - (rest + want)
        if abs(want) < 0.04:
            return 0.4 * max(0, abs(e) - 0.1)
        return 0.25 * abs(e) if e * want > 0 else max(0, abs(e) - 0.03)
    s = -min(1.0, off('ar', 0.5) * 5) - 0.6 * min(1.0, off('val', 0.42) * 3.5)
    s += 0.5 * min(1, sum(o['emo'].get(e, 0) for e in f.get('emo', ())))
    s -= 0.4 * min(1, sum(o['emo'].get(e, 0) for e in f.get('avoid', ())))
    s += f.get('live', 0.3) * min(o['span'], 12) / 12
    return s * f.get('w', 1.0) * (0.6 if o['len'] < 1.6 else 1.0)


def score(o, j, r):
    """Gates on words, length, identity and quality. Past a modest bar, identity and quality stop counting,
    because both fall for genuinely acted speech; the feeling then decides."""
    sp, w = o['len'], j['words']
    if sp < 0.15:
        return -99.0, False, 'silent'
    need = j.get('need', 0.55 if w <= 2 else 0.75 if w <= 4 else 0.86)
    ratio = (sp - o['slack']) / j['exp']
    hot, tiny = j.get('hot', 0), sp < 1.5
    simmin = 0.0 if tiny else (0.2 if sp < 3 else 0.32 if sp < 6 else 0.4) - 0.1 * hot
    mosmin = 0.0 if tiny else (2.2 if sp < 3 else 2.8) - 0.8 * hot
    simmin, mosmin = j.get('simmin', simmin), j.get('mosmin', mosmin)
    drift = 12 * math.log2(o['f0'] / r['f0']) if o['f0'] and r.get('f0') else 0.0
    extra = 2.8 if j.get('event') else 1.6
    why = [n for n, bad in (('words', o['acc'] < need or o['lost'] > j.get('lost', 11)),
                            ('length', not 0.5 <= ratio <= (3.2 if w <= 3 else 2.1)),
                            ('pause', o['gap'] > 3.5),
                            ('noise', o['pre'] > extra or o['post'] > extra + 0.4),
                            ('voice', o['sim'] < simmin or (not hot and not tiny and abs(drift) > 12)),
                            ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped'))) if bad]
    o['feel'] = round(feeling(o, j.get('feel'), r), 3)
    s = 6 * min(o['acc'], 0.95) + 0.35 * min(o['mos'], 3.4 if hot else 4.0) + 1.5 * min(o['sim'], 0.45 if hot else 0.62) + 1.3 * o['feel']
    if not hot and not tiny and o['mos'] < 3.6:
        s -= (3.6 - o['mos']) * 0.8
    s -= max(0, ratio - 1.5) * 2 + max(0, 0.7 - ratio) * 4 + max(0, o['gap'] - 1.3) * 0.5 + (3 if o.get('capped') else 0)
    if not hot:
        s -= 0.08 * max(0, abs(drift) - 7)
    return round(s, 3), not why, ','.join(why)


def note(o, j, r):
    """A relative note that pushes an earlier take toward its direction."""
    f = j.get('feel') or {}
    want = f.get('ar', 0.0); e = (0.5 * (r.get('ar', 0.5) + 0.5) + want) - o['ar']
    if abs(want) >= 0.08 and e * want > 0 and abs(e) > 0.06:
        return 'with more energy' if e > 0 else 'softer'
    return ''


# ------------------------------------------------------------------ jobs
def cast(d, j):
    engine.start('design'); t0 = time.time()
    x, sr = engine.speak(j['text'], instruct=j['design'], language='English', seed=j['seed'], max_tokens=360)
    o = ears.listen(ears.mono16(x, sr), j['text'], keep=True, cast=True); o['wall'] = round(time.time() - t0, 1)
    log(j['id'], f"acc={o['acc']} mos={o['mos']} f0={o['f0']} age={o.get('age')} ar={o['ar']} {o['len']}s in {o['wall']}s")
    put(f"{d}/{j['id']}.flac", flac(trim(x, sr, o), sr)); put(f"{d}/{j['id']}.json", o)


def line(d, j):
    engine.start('drama'); r = ref(j['voice'])
    cap = int(min(1000, (j['exp'] * 2.4 + 3) * 21.5)); takes = []
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        least = j.get('min', 1)
        if good and i >= least and (max(x['feel'] for x in good) >= j.get('floor', -9) or i >= least + j.get('extra', 1)):
            break
        t0 = time.time(); c = ref(t['ref']) if t.get('ref') else r
        opt = {'max_tokens': cap, 'text_chunk_size': 800, **t.get('opt', {})}
        text = t['text']
        if t.get('fix'):
            # a director's note on the best earlier take, heard in context
            prev = max(good, key=lambda x: x['score']) if good else None
            src = f"{d}/{j['id']}.{prev['i']}.flac" if prev else None
            if t.get('prev'):
                prev = t['prev']; src = f"{Q}/{prev['f']}"
            if prev is None:
                if not t.get('plain'):
                    continue
                text = t['plain']
            else:
                if t['fix'] != 1:
                    push = ', '.join(x for x in (t['fix'], note(prev, j, r)) if x)
                    text = f"[{push} versus previous] {t['text']}"
                to_wav(src, f'{W}/prev.wav')
                opt['previous_takes'] = json.dumps([{'text': prev['text'], 'audio_path': f'{W}/prev.wav'}])
        if t.get('refs'):
            opt['references'] = json.dumps([{'text': '<|speaker:0|> ' + ref(v)['text'], 'audio_path': ref(v)['path']} for v in t['refs']])
            body = dict(seed=t['seed'], options=opt)
        else:
            body = dict(voice_ref=c['path'], reference_text=c['text'], seed=t['seed'], options=opt)
        try:
            x, sr = engine.speak(text, **body)
        except Exception as e:
            log('failed', j['id'], e); takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if not engine.alive():
                engine.start('drama')
            continue
        o = ears.listen(ears.mono16(x, sr), j['want'], r['vp'])
        o['capped'] = o['dur'] * 21.5 > cap - 4; o['feel'] = -9.0
        o['score'], o['ok'], o['why'] = score(o, j, r); o['score'] = round(o['score'] + t.get('bias', 0), 3)
        o.update(i=i, text=text, wall=round(time.time() - t0, 1))
        takes.append(o); put(f"{d}/{j['id']}.{i}.flac", flac(trim(x, sr, o), sr))
        log(j['id'], i, f"acc={o['acc']} sim={o['sim']} mos={o['mos']} ar={o['ar']} val={o['val']} feel={o['feel']} {o['len']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s")
    done = [x for x in takes if 'err' not in x]
    if not done and takes and not any(k in x['err'].lower() for x in takes for k in ('no audio', 'empty', 'before producing')):
        raise RuntimeError(takes[0]['err'])
    best = max(done, key=lambda x: (x['ok'], x['score']))['i'] if done else None
    put(f"{d}/{j['id']}.json", {'takes': takes, 'best': best, 'w': ME})


# ------------------------------------------------------------------ sharing the queue
def version(d):
    try:
        return hashlib.sha1(b''.join(open(f'{d}/{f}', 'rb').read() for f in ('ears.py', 'engine.py', 'studio.py'))).hexdigest()
    except OSError:
        return None


MINE = version(os.path.dirname(os.path.abspath(__file__)))


def reload_if_stale():
    v = version(f'{Q}/kit')
    if v is not None and v != MINE:
        engine.stop(); sys.exit(3)


def crew():
    now, out, held = time.time(), {ME}, set()
    for f in glob.glob(f'{Q}/status/*.json'):
        w = os.path.basename(f)[:-5]
        if w == ME:
            continue
        try:
            s = json.load(open(f))
        except Exception:
            continue
        if now - s['t'] < 900 and s.get('batch') not in ('stopped', 'error'):
            out.add(w)
            if s.get('job'):
                held.add((s['batch'], s['job']))
    return sorted(out), held


def stop():
    return os.path.exists(f'{Q}/STOP') or os.path.exists(f'{Q}/STOP.{ME}')


def main():
    os.makedirs(f'{Q}/status', exist_ok=True); status(batch='ready')
    threading.Thread(target=heartbeat, daemon=True).start()
    idle = done = 0; failed, cache = set(), {}
    while not stop():
        reload_if_stale(); did = False
        files = sorted(glob.glob(f'{Q}/jobs/*.json'))
        for f in files:
            b = os.path.basename(f)[:-5]
            try:
                mt = os.path.getmtime(f)
                if cache.get(f, (0,))[0] != mt:
                    cache[f] = (mt, json.load(open(f)))
                jobs = cache[f][1]
            except Exception:
                continue
            d = f'{Q}/out/{b}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in jobs if j['id'] + '.json' not in have and (b, j['id']) not in failed and j.get('only', ME) == ME]
            if not todo:
                continue
            team, held = crew(); me = team.index(ME); own = {}

            def owner(j):
                g = j.get('g', j['id'])
                if g not in own:
                    own[g] = max(team, key=lambda w: zlib.crc32(f'{w}/{g}'.encode()))
                return own[g]
            todo = [j for j in todo if (b, j['id']) not in held]
            mine = [j for j in todo if owner(j) == ME]; order = mine
            if not mine and todo:  # lend a hand from the far end of a busy share
                load = {}
                for j in todo:
                    load[owner(j)] = load.get(owner(j), 0) + 1
                busy = sorted(load, key=lambda w: -load[w])
                order = [j for j in todo if owner(j) == busy[me % min(4, len(busy))]][::-1]
            os.makedirs(d, exist_ok=True); t0 = time.time()
            for k, j in enumerate(order):
                if stop() or (k and time.time() - t0 > 150):
                    break
                if k:
                    reload_if_stale()
                if os.path.exists(f"{d}/{j['id']}.json"):
                    continue
                status(batch=b, job=j['id'], done=done, left=len(mine) - k)
                try:
                    (cast if j.get('kind') == 'cast' else line)(d, j); done += 1
                except Exception:
                    traceback.print_exc(); failed.add((b, j['id']))
                    if len(failed) > 6:
                        status(batch='error', err=traceback.format_exc()[-600:]); engine.stop(); sys.exit(4)
                did = True
                if not mine:
                    break
            if did:
                break
        if did:
            idle = 0; continue
        status(batch='idle', done=done); idle += 10; time.sleep(10)
        if idle > IDLE:
            break
    engine.stop(); status(batch='stopped', done=done)


if __name__ == '__main__':
    main()
