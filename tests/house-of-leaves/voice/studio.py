"""Records queued jobs and keeps the best take of each.

  python studio.py QUEUE WORKER [WORKERS]

Any number of workers can share one queue.

QUEUE/jobs/<phase>.json   jobs, phases taken in name order
QUEUE/refs/<voice>.wav    one designed reference per character; refs.json holds {text, aro, val, f0}
QUEUE/out/<phase>/        <id>.flac and <id>.json
QUEUE/STOP ends every worker. Editing a script in QUEUE/kit reloads it.

Casting job: {id, w, kind: 'cast', text, design, seed}
Line job:    {id, w, voice, want, exp, words, feel, takes: [{text, seed, opt}], min, floor}
"""
import glob, hashlib, io, json, math, os, shutil, subprocess, sys, threading, time, traceback, urllib.error, urllib.request
import soundfile as sf
import ear

Q, ME = sys.argv[1], int(sys.argv[2])
H = os.environ.get('STUDIO', '/tmp/d3')
W = H + '/w'
os.makedirs(W + '/refs', exist_ok=True)
PORT = 8095
URL = f'http://127.0.0.1:{PORT}'
IDLE = float(os.environ.get('STUDIO_IDLE', 900))
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True,
           'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64}
CACHE = {'fish_drama3.reference_cache_dir': W + '/cache', 'fish_drama3.prefill_cache_dir': W + '/cache', 'fish_drama3.reference_cache_slots': 32}
srv = kind = None


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    tmp = f'{path}.{ME}.tmp'
    for i in range(8):
        try:
            with open(tmp, 'wb') as f:
                f.write(data)
            os.replace(tmp, path)
            return
        except OSError:
            if i == 7:
                raise
            time.sleep(2 + i * 3)


NOW = {}


def status(**k):
    NOW.clear()
    NOW.update(k)
    beat()


def beat():
    try:
        tmp = f'{Q}/status/{ME}.json.{os.getpid()}.tmp'
        with open(tmp, 'w') as f:
            f.write(json.dumps({'t': int(time.time()), **NOW}))
        os.replace(tmp, f'{Q}/status/{ME}.json')
    except Exception:
        pass


def pulse():
    while True:
        time.sleep(60)
        if NOW:
            beat()


def halt():
    global srv, kind
    if srv:
        srv.terminate()
        try:
            srv.wait(20)
        except Exception:
            srv.kill()
            srv.wait()
    srv = kind = None


def start(k):
    global srv, kind
    if kind == k and srv and srv.poll() is None:
        return
    halt()
    try:
        pid = int(open(W + '/srv.pid').read())
        if 'audiocpp_server' in open(f'/proc/{pid}/cmdline').read():
            os.kill(pid, 9)
            time.sleep(3)
    except Exception:
        pass
    if k == 'cast':
        m = {'id': 'm', 'family': 'qwen3_tts', 'path': H + '/m/qwen.gguf', 'task': 'vdes', 'mode': 'offline'}
    else:
        while not os.path.exists(H + '/m/drama.gguf'):
            time.sleep(5)
        m = {'id': 'm', 'family': 'fish_drama3', 'path': H + '/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': {**SESSION, **CACHE}}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(W + '/srv.json', 'w'))
    cmd = [H + '/acpp/audiocpp_server', '--config', W + '/srv.json', '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read():
        cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(W + '/srv.log', 'a'), stderr=subprocess.STDOUT)
    open(W + '/srv.pid', 'w').write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None:
            if k == 'drama' and CACHE:
                CACHE.clear()
                return start(k)
            raise RuntimeError('server died: ' + open(W + '/srv.log').read()[-600:])
        try:
            urllib.request.urlopen(URL + '/health', timeout=2)
            kind = k
            return
        except Exception:
            time.sleep(1)
    raise RuntimeError('server did not start')


def gen(body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try:
        data = urllib.request.urlopen(r, timeout=1200).read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(e.read().decode()[:300])
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr


REFS = {}


def ref(v):
    if v not in REFS:
        p = f'{W}/refs/{v}.wav'
        shutil.copyfile(f'{Q}/refs/{v}.wav', p)
        REFS[v] = dict(json.load(open(f'{Q}/refs/refs.json'))[v], path=p, vp=ear.voiceprint(ear.load(p)))
    return REFS[v]


def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'
    os.makedirs(d, exist_ok=True)
    if audio is not None:
        b = io.BytesIO()
        sf.write(b, audio[0], audio[1], format='FLAC')
        put(f'{d}/{jid}.flac', b.getvalue())
    put(f'{d}/{jid}.json', json.dumps(meta).encode())


def feeling(o, f, r):
    """How well a take lands on the intended feeling, about -1.6..1.3. Targets are offsets from the voice at rest."""
    if not f:
        return 0.0

    def off(x, rest, way):  # falling short costs more than going too far
        e = x - (rest + way)
        if abs(way) <= 0.03:  # no particular demand: only extremes count against it
            return max(0, abs(e) - 0.12) * 0.6
        return abs(e) * (0.25 if e * way > 0 else 1.0)

    # one reference clip is a noisy baseline, so lean toward the usual resting point
    aro, val = 0.4 * r['aro'] + 0.6 * 0.52, 0.25 * r['val'] + 0.75 * 0.42
    s = -min(1, off(o['aro'], aro, f.get('aro', 0)) * 3) - 0.4 * min(1, off(o['val'], val, f.get('val', 0)) * 2)
    if f.get('emo'):
        s += 0.7 * min(1, sum(o['emo'].get(e, 0) for e in f['emo']))
    if f.get('avoid'):
        s -= 0.5 * min(1, sum(o['emo'].get(e, 0) for e in f['avoid']))
    if f.get('live', 1):
        s += 0.3 * min(o['rng'], 12) / 12
    else:
        s -= 0.3 * min(o['rng'], 12) / 12
    return s


def score(o, j, r):
    sp, w = o['speech'], j['words']
    if sp < 0.15:
        return -99, False, 'silent'
    need = j.get('need', 0.6 if w <= 2 else 0.75 if w <= 4 else 0.86)
    ratio = (sp - o['idle']) / j['exp']
    tiny, hot = sp < 1.6, j.get('hot')
    simmin = j.get('simmin', 0.0 if tiny else 0.22 if hot else 0.33 if sp < 3 else 0.42)
    mosmin = j.get('mosmin', 0.0 if tiny else 2.2 if sp < 3 or hot else 2.8)
    words_ok = o['acc'] >= need and o['lost'] <= j.get('lost', 12) and o['edge'] <= j.get('edge', 4)
    why = [n for n, bad in (('words', not words_ok), ('length', not 0.5 <= ratio <= (3.2 if w <= 3 else 2.1)), ('pause', o['gap'] > 4),
                            ('voice', o['sim'] < simmin), ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped'))) if bad]
    o['feel'] = round(feeling(o, j.get('feel'), r), 3)
    s = 8 * o['acc'] - 0.05 * min(o['edge'], 10) + 0.5 * o['mos'] + (1.0 if hot else 2.0) * min(o['sim'], 0.75) + 1.3 * o['feel']
    s -= max(0, ratio - 1.5) * 2 + max(0, 0.65 - ratio) * 4 + max(0, o['gap'] - 1.3) * 0.5 + (3 if o.get('capped') else 0)
    if o['f0'] and r.get('f0') and not hot:
        s -= 0.1 * max(0, abs(12 * math.log2(o['f0'] / r['f0'])) - 7)
    return round(s, 3), not why, ','.join(why)


def cast(phase, j):
    start('cast')
    a, sr = gen({'input': j['text'], 'instruct': j['design'], 'language': 'English', 'seed': j['seed'], 'max_tokens': 400})
    save(phase, j['id'], (a, sr), ear.listen(ear.to16(a, sr), [j['text']], full=False))


def line(phase, j):
    start('drama')
    r = ref(j['voice'])
    cap = int(min(800, (j['exp'] * 2.3 + 3) * 21.5))
    takes, audio = [], {}
    least = j.get('min', 1)
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        if good and i >= least and (max(x['feel'] for x in good) >= j.get('floor', -9) or len(good) > least or i >= 3):
            break
        if t.get('redo') and good:  # a second reading, aimed at what the first one missed
            t = {**t, 'text': t['redo']}
        t0 = time.time()
        try:
            a, sr = gen({'input': t['text'], 'voice_ref': r['path'], 'reference_text': r['text'], 'seed': t['seed'],
                         'options': {'max_tokens': cap, 'text_chunk_size': 600, **t.get('opt', {})}})
        except Exception as e:
            log('failed', j['id'], e)
            takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if srv.poll() is not None:
                start('drama')
            continue
        o = ear.listen(ear.to16(a, sr), j['want'], r['vp'])
        o['capped'] = o['dur'] * 21.5 > cap - 4
        o.setdefault('feel', -9)
        o['score'], o['ok'], o['why'] = score(o, j, r)
        o['i'], o['wall'] = i, round(time.time() - t0, 1)
        takes.append(o)
        audio[i] = (a, sr)
        log(j['id'], i, f"acc={o['acc']} sim={o['sim']} mos={o['mos']} feel={o['feel']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s")
    if not audio:
        return save(phase, j['id'], None, {'takes': takes, 'best': None})
    b = max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']))
    save(phase, j['id'], audio[b['i']], {'takes': takes, 'best': b['i'], 'w': ME})


def stamp():
    try:
        return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{Q}/kit/*.py')))).hexdigest()
    except Exception:
        return None


def others():
    """Jobs other live workers hold."""
    held, alive = set(), []
    for f in glob.glob(f'{Q}/status/*.json'):
        try:
            w, st = int(os.path.basename(f)[:-5]), json.load(open(f))
        except Exception:
            continue
        if w != ME and time.time() - st['t'] < 420 and st.get('phase') != 'stopped':
            alive.append(w)
            held.add((st.get('phase'), st.get('job')))
    return held, sorted(alive + [ME])


def main():
    os.makedirs(f'{Q}/status', exist_ok=True)
    st = stamp()
    idle = done = 0
    failed = set()
    status(phase='ready', done=0)
    threading.Thread(target=pulse, daemon=True).start()
    while not os.path.exists(f'{Q}/STOP'):
        did = False
        held, alive = others()
        for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
            phase = os.path.basename(pf)[:-5]
            try:
                jobs = json.load(open(pf))
            except Exception:
                continue
            d = f'{Q}/out/{phase}'
            have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed and (phase, j['id']) not in held]
            if not todo:
                continue
            # any number of workers may share the queue; each prefers its own share
            mine = [j for j in todo if alive[j['w'] % len(alive)] == ME]
            for j in (mine or todo[::-1])[:8]:
                if os.path.exists(f"{d}/{j['id']}.json") or (phase, j['id']) in others()[0]:
                    continue
                if os.path.exists(f'{Q}/STOP'):
                    break
                if stamp() not in (None, st):
                    halt()
                    sys.exit(3)
                status(phase=phase, job=j['id'], done=done, left=len(todo))
                try:
                    (cast if j.get('kind') == 'cast' else line)(phase, j)
                    done += 1
                except Exception:
                    traceback.print_exc()
                    failed.add((phase, j['id']))
                    if len(failed) > 6:
                        status(phase='stopped', err=traceback.format_exc()[-600:])
                        halt()
                        sys.exit(4)
                did = True
            if did:
                break
        if did:
            idle = 0
            continue
        if stamp() not in (None, st):
            halt()
            sys.exit(3)
        status(phase='idle', done=done)
        idle += 15
        time.sleep(15)
        if idle > IDLE:
            break
    halt()
    status(phase='stopped', done=done)


if __name__ == '__main__':
    main()
