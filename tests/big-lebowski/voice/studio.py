"""Records queued voice jobs and keeps the best take of each line.

  python studio.py QUEUE NAME

QUEUE/jobs/<phase>.json   lists of jobs, taken in name order. Any number of workers may share a queue.
QUEUE/refs/<voice>.flac   one designed reference per character, with refs.json {voice: {text, aro, val, f0}}
QUEUE/out/<phase>/        <id>.flac and <id>.json
A STOP file in QUEUE ends every worker. Editing the scripts in QUEUE/kit reloads them.

Audition: {id, w, kind: 'cast', text, design, seed}                       (Qwen3-TTS VoiceDesign)
Line:     {id, w, voice, want, exp, words, feel, takes: [{text, seed, opt, ref, prev}], min, floor}   (Fish Audio Drama 3)
"""
import glob, hashlib, io, json, math, os, subprocess, sys, time, traceback, urllib.error, urllib.request, zlib
import numpy as np, soundfile as sf
import listen as L

Q, ME = sys.argv[1], sys.argv[2]
H = os.environ.get('STUDIO', '/tmp/dr'); W = H + '/w'; os.makedirs(W + '/refs', exist_ok=True)
PORT = 8097; URL = f'http://127.0.0.1:{PORT}'
IDLE = float(os.environ.get('STUDIO_IDLE', 3600))
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1792, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True,
           'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64}
srv = kind = None


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    tmp = f'{path}.{ME}.tmp'
    for i in range(5):
        try:
            with open(tmp, 'wb') as f: f.write(data if isinstance(data, bytes) else json.dumps(data).encode())
            return os.replace(tmp, path)
        except OSError:
            if i == 4: raise
            time.sleep(2 + 3 * i)


def status(**k):
    try: put(f'{Q}/status/{ME}.json', {'t': int(time.time()), **k})
    except Exception: pass


def halt():
    global srv, kind
    if srv:
        srv.terminate()
        try: srv.wait(20)
        except Exception: srv.kill(); srv.wait()
    srv = kind = None


def start(k):
    global srv, kind
    if kind == k and srv and srv.poll() is None: return
    halt()
    try:
        pid = int(open(f'{W}/srv.pid').read())
        if pid > 1 and 'audiocpp_server' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(3)
    except Exception: pass
    if k == 'cast': m = {'id': 'm', 'family': 'qwen3_tts', 'path': f'{H}/m/qwen.gguf', 'task': 'vdes', 'mode': 'offline'}
    else:
        while not os.path.exists(f'{H}/m/drama.gguf'):
            if os.path.exists(f'{H}/m/drama.failed'): raise RuntimeError('model download failed')
            status(phase='download'); time.sleep(5)
        m = {'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': SESSION}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(f'{W}/srv.json', 'w'))
    cmd = [f'{H}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(f'{W}/srv.log', 'a'), stderr=subprocess.STDOUT); open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None: raise RuntimeError('server died: ' + open(f'{W}/srv.log').read()[-600:])
        try: urllib.request.urlopen(URL + '/health', timeout=2); kind = k; return
        except Exception: time.sleep(1)
    raise RuntimeError('server did not start')


def gen(body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(r, timeout=1200).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:300])
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr


def wav(src, dst):
    a, sr = sf.read(io.BytesIO(open(src, 'rb').read()), dtype='float32'); sf.write(dst, a, sr, subtype='PCM_16'); return a, sr


REFS = {}
def ref(v):
    if v not in REFS:
        p = f'{W}/refs/{v}.wav'; a, sr = wav(f'{Q}/refs/{v}.flac', p)
        REFS[v] = dict(json.load(open(f'{Q}/refs/refs.json'))[v], path=p, secs=len(a) / sr, vp=L.voiceprint(L.rs(a, sr)))
    return REFS[v]


def flac(a, sr):
    b = io.BytesIO(); sf.write(b, np.clip(a, -1, 1), sr, format='FLAC', subtype='PCM_16'); return b.getvalue()


def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    if audio is not None: put(f'{d}/{jid}.flac', flac(*audio))
    put(f'{d}/{jid}.json', meta)


def feeling(o, f, r):
    """How well a take lands on its direction, roughly -1.5..1.2.
    f.aro and f.val are shifts from the speaker's resting voice. Falling short costs more than going too far."""
    if not f or not o.get('speech'): return 0.0

    def off(k, mid, trust):
        rest = mid + trust * (r.get(k, mid) - mid); want = f.get(k, 0); e = o[k] - (rest + want)
        return abs(e) * (0.3 if abs(want) > 0.03 and e * want > 0 else 1.0 if abs(want) > 0.03 else 0.5)
    s = -min(1.0, max(0, off('aro', 0.48, 0.6) - 0.03) * 4) - f.get('vw', 0.6) * min(1.0, max(0, off('val', 0.42, 0.25) - 0.04) * 3)
    if f.get('emo'): s += 0.4 * min(1, sum(o['emo'].get(e, 0) for e in f['emo']))
    if f.get('avoid'): s -= 0.25 * min(1, sum(o['emo'].get(e, 0) for e in f['avoid']))
    s += f.get('live', 0.3) * min(o['rng'], 12) / 12
    return s * f.get('w', 1.0)


def score(o, j, r):
    sp, w = o['speech'], j['words']
    if sp < 0.15: return -99, False, 'silent'
    need = j.get('need', 0.6 if w <= 2 else 0.75 if w <= 4 else 0.86)
    ratio = (sp - o['idle']) / j['exp']
    tiny, hot = sp < 1.6, j.get('hot')
    simmin = j.get('simmin', 0.0 if tiny else 0.2 if sp < 3 or hot else 0.32)
    mosmin = j.get('mosmin', 0.0 if tiny else 2.0 if sp < 3 or hot else 2.8)
    drift = 12 * math.log2(o['f0'] / r['f0']) if o['f0'] and r.get('f0') else 0
    why = [n for n, bad in (('words', o['acc'] < need or o['lost'] > j.get('lost', 12)), ('length', not 0.5 <= ratio <= (3.2 if w <= 3 else 2.1)),
                            ('pause', o['gap'] > 5), ('voice', o['sim'] < simmin or (not hot and not tiny and abs(drift) > 11)),
                            ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped'))) if bad]
    o['feel'] = round(feeling(o, j.get('feel'), r), 3)
    s = 6 * o['acc'] + 0.4 * min(o['mos'], 4.3) + 1.8 * min(o['sim'], 0.72) + o['feel']
    s -= max(0, ratio - 1.5) * 2 + max(0, 0.65 - ratio) * 4 + max(0, o['gap'] - 1.3) * 0.5 + (3 if o.get('capped') else 0)
    if not hot: s -= 0.1 * max(0, abs(drift) - 6)
    return round(s, 3), not why, ','.join(why)


def trim(a, sr, o, pre=0.08, post=0.2):
    return a[max(0, int((o['t0'] - pre) * sr)):int((o['t1'] + post) * sr)] if o['speech'] else a


def cast(phase, j):
    start('cast'); t0 = time.time()
    a, sr = gen({'input': j['text'], 'instruct': j['design'], 'language': 'English', 'seed': j['seed'], 'max_tokens': 320, **j.get('opt', {})})
    o = L.listen(L.rs(a, sr), [j['text']], keep=True); o['wall'] = round(time.time() - t0, 1)
    log(j['id'], f"acc={o['acc']} mos={o['mos']} f0={o['f0']} aro={o['aro']} {o['speech']}s in {o['wall']}s")
    save(phase, j['id'], (trim(a, sr, o), sr), o)


def line(phase, j):
    start('drama'); r = ref(j['voice'])
    cap = int(min(900, 1500 - r['secs'] * 21.5, (j['exp'] * 2.4 + 3) * 21.5)); takes, audio, prints = [], {}, {}
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        if good and (i >= j.get('min', 1) or max(x['feel'] for x in good) >= j.get('sure', 9)) and (max(x['feel'] for x in good) >= j.get('floor', -9) or i >= j.get('min', 1) + j.get('extra', 1)): break
        t0 = time.time(); c = ref(t['ref']) if t.get('ref') else r
        opt = {'max_tokens': cap, 'text_chunk_size': 700, **t.get('opt', {})}
        if t.get('prev'):
            wav(f"{Q}/out/{t['prev']['f']}", f'{W}/prev.wav')
            opt['previous_takes'] = json.dumps([{'text': t['prev']['text'], 'audio_path': f'{W}/prev.wav'}])
        try: a, sr = gen({'input': t['text'], 'voice_ref': c['path'], 'reference_text': c['text'], 'seed': t['seed'], 'options': opt})
        except Exception as e:
            log('failed', j['id'], e); takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if srv.poll() is not None: start('drama')
            continue
        o = L.listen(L.rs(a, sr), j['want'], r['vp'], keep=True)
        prints[i] = o.pop('vp', None)
        o['capped'] = o['dur'] * 21.5 > cap - 4; o['feel'] = -9
        o['score'], o['ok'], o['why'] = score(o, j, r); o['score'] += t.get('bias', 0)
        o['i'] = i; o['wall'] = round(time.time() - t0, 1)
        takes.append(o); audio[i] = (trim(a, sr, o), sr)
        log(j['id'], i, f"acc={o['acc']} sim={o['sim']} mos={o['mos']} aro={o['aro']} feel={o['feel']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s")
    if not audio:
        if len(takes) > 1 and not any('no audio' in x['err'].lower() for x in takes): raise RuntimeError(takes[0]['err'])
        return save(phase, j['id'], None, {'takes': takes, 'best': None, 'w': ME})
    b = max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']))
    if j.get('all'):
        os.makedirs(f'{Q}/out/{phase}', exist_ok=True)
        for i, au in audio.items():
            if i != b['i']: put(f"{Q}/out/{phase}/{j['id']}.t{i}.flac", flac(*au))
    save(phase, j['id'], audio[b['i']], {'takes': takes, 'best': b['i'], 'w': ME, 'vp': prints[b['i']]})


def version(d):
    try: return hashlib.sha1(b''.join(open(f'{d}/{f}', 'rb').read() for f in ('listen.py', 'studio.py'))).hexdigest()
    except Exception: return None


MINE = version(os.path.dirname(os.path.abspath(__file__)))
def stale():
    v = version(f'{Q}/kit'); return v is not None and v != MINE


def team():
    """Workers heard from lately, and the jobs they hold."""
    now, out, held = time.time(), {ME}, set()
    for f in glob.glob(f'{Q}/status/*.json'):
        w = os.path.basename(f)[:-5]
        if w == ME: continue
        try:
            d = json.load(open(f))
            if now - d['t'] < 600 and d.get('phase') not in ('stopped', 'error'):
                out.add(w)
                if d.get('job'): held.add((d['phase'], d['job']))
        except Exception: pass
    return sorted(out), held


def main():
    os.makedirs(f'{Q}/status', exist_ok=True); status(phase='ready')
    idle = done = 0; failed = set(); cache = {}
    stop = lambda: os.path.exists(f'{Q}/STOP') or os.path.exists(f'{Q}/STOP.{ME}')
    while not stop():
        if stale(): halt(); sys.exit(3)
        did = False
        for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
            phase = os.path.basename(pf)[:-5]
            try:
                mt = os.path.getmtime(pf)
                if cache.get(pf, (0,))[0] != mt: cache[pf] = (mt, json.load(open(pf)))
                jobs = cache[pf][1]
            except Exception: continue
            d = f'{Q}/out/{phase}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed]
            if not todo: continue
            crew, held = team(); me = crew.index(ME); own = {}

            def owner(j):
                b = j['w']
                if b not in own: own[b] = max(crew, key=lambda w: zlib.crc32(f'{w}/{b}'.encode()))
                return own[b]
            todo = [j for j in todo if (phase, j['id']) not in held]
            mine = [j for j in todo if owner(j) == ME]; order = mine
            if not mine and todo:  # lend a hand from the far end of the busiest share
                load = {}
                for j in todo: load[owner(j)] = load.get(owner(j), 0) + 1
                busy = sorted(load, key=lambda w: -load[w])
                order = [j for j in todo if owner(j) == busy[me % min(4, len(busy))]][::-1]
            t0 = time.time()
            for k, j in enumerate(order):
                if stop(): break
                if k and (time.time() - t0 > 120 or (glob.glob(f'{Q}/jobs/*.json') and min(glob.glob(f'{Q}/jobs/*.json')) < pf and k % 3 == 0)): break
                if k and stale(): halt(); sys.exit(3)
                if os.path.exists(f"{d}/{j['id']}.json"): continue
                status(phase=phase, job=j['id'], done=done, left=len(mine) - k)
                try: (cast if j.get('kind') == 'cast' else line)(phase, j); done += 1
                except Exception:
                    traceback.print_exc(); failed.add((phase, j['id']))
                    if len(failed) > 8: status(phase='error', err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
                did = True
                if not mine: break
            if did: break
        if did: idle = 0; continue
        status(phase='idle', done=done); idle += 10; time.sleep(10)
        if idle > IDLE: break
    halt(); status(phase='stopped', done=done)


if __name__ == '__main__': main()
