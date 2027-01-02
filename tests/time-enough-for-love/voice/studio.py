"""Records queued voice jobs and checks every take.
  python studio.py QUEUE WORKER WORKERS

QUEUE/jobs/<phase>.json  a list of jobs, taken in name order
QUEUE/refs/<voice>.wav   one designed reference per character, with refs.json {voice: {text}}
QUEUE/out/<phase>/       <id>.flac and <id>.json
A STOP file in QUEUE ends every worker. An optional QUEUE/crew.json {keep: [workers], idle: seconds}
keeps only the listed workers and sets how long they wait once the queue is empty.

Casting job:  {id, kind: 'cast', text, design, seed}
Line job:     {id, voice, want: [spellings], exp, words, takes: [{text, seed, opt}], min, feel: {aro, val, emo}}
A retake may carry `prev` {src, text}, an earlier take its note refers to, or `also` {src, text},
a second clip of the same voice in the right mood. `src` is a path under QUEUE/out. `keep` stores every take.
"""
import glob, io, json, os, shutil, subprocess, sys, time, traceback, urllib.error, urllib.request
import numpy as np, soundfile as sf
import judge as J

Q, ME, N = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
H = os.environ.get('WIT_HOME', '/tmp/wv'); W = f'{H}/w'; os.makedirs(W + '/refs', exist_ok=True)
PORT = 8093; URL = f'http://127.0.0.1:{PORT}'
IDLE = float(os.environ.get('WIT_IDLE', 2700))
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64}
srv, kind = None, None


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    tmp = f'{path}.{ME}.tmp'
    with open(tmp, 'wb') as f: f.write(data)
    os.replace(tmp, path)


def status(**k):
    try: put(f'{Q}/status/{ME}.json', json.dumps({'t': int(time.time()), **k}).encode())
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
        if 'audiocpp_server' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(3)
    except Exception: pass
    m = {'id': 'm', 'family': 'qwen3_tts', 'path': f'{H}/m/qwen.gguf', 'task': 'vdes', 'mode': 'offline'} if k == 'cast' else \
        {'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': SESSION}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(f'{W}/srv.json', 'w'))
    cmd = [f'{H}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(f'{W}/srv.log', 'a'), stderr=subprocess.STDOUT); open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(300):
        if srv.poll() is not None: raise RuntimeError('server died: ' + open(f'{W}/srv.log').read()[-600:])
        try:
            urllib.request.urlopen(URL + '/health', timeout=2); kind = k; return
        except Exception: time.sleep(1)
    raise RuntimeError('server did not start')


def gen(body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(r, timeout=900).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:300])
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr


REFS = {}
def ref(v):
    if v not in REFS:
        p = f'{W}/refs/{v}.wav'; shutil.copyfile(f'{Q}/refs/{v}.wav', p)
        REFS[v] = (p, json.load(open(f'{Q}/refs/refs.json'))[v]['text'], J.voiceprint(J.load(p)))
    return REFS[v]


def clip(src):
    """An earlier take, as WAV, for use as history or as a second reference."""
    p = f"{W}/refs/{src.replace('/', '_')}.wav"
    if not os.path.exists(p):
        a, sr = sf.read(f'{Q}/out/{src}.flac', dtype='float32'); sf.write(p, a, sr)
    return p


def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    if audio is not None:
        b = io.BytesIO(); sf.write(b, audio[0], audio[1], format='FLAC'); put(f'{d}/{jid}.flac', b.getvalue())
    put(f'{d}/{jid}.json', json.dumps(meta).encode())


def feeling(o, f):
    """How well a take lands on the intended arousal, valence and emotion, roughly -1..1."""
    if not f: return 0.0
    s = 0.0
    def off(k, mid):  # falling short of the intended feeling costs more than going past it
        d = o[k] - f[k]; over = (d > 0) == (f[k] > mid)
        return abs(d) * (0.4 if over else 1)
    if 'aro' in f: s -= min(1, off('aro', 0.48) * 3)
    if 'val' in f: s -= min(1, off('val', 0.42) * 2.5) * 0.7
    if f.get('emo'): s += min(1, sum(o.get('emo', {}).get(e, 0) for e in f['emo'])) * 0.8
    if f.get('live'): s += min(o['rng'], 12) / 12 * 0.3
    return s


def score(o, j):
    sp, w = o['speech'], j['words']
    if sp < 0.15: return -99, False, 'silent'
    need = j.get('need', 0.6 if w <= 2 else 0.75 if w <= 4 else 0.85)
    ratio = (sp - o.get('idle', max(0, o['gap'] - 0.8))) / j['exp']
    tiny = sp < 1.6
    simmin = j.get('simmin', 0.0 if tiny else 0.25 if sp < 3 else 0.35)
    mosmin = j.get('mosmin', 0.0 if tiny else 2.3 if sp < 3 else 2.7)
    why = [n for n, bad in (('words', o['acc'] < need), ('length', not 0.45 <= ratio <= (3.2 if w <= 3 else 2.3)), ('pause', o['gap'] > 6),
                            ('voice', o['sim'] < simmin), ('quality', o['mos'] < mosmin), ('cutoff', o.get('capped'))) if bad]
    o['feel'] = round(feeling(o, j.get('feel')), 3)
    s = 8 * o['acc'] + 0.5 * o['mos'] + 2.0 * min(o['sim'], 0.75) + j.get('fw', 1) * o['feel']
    s -= max(0, ratio - 1.6) * 2 + max(0, 0.6 - ratio) * 4 + max(0, o['gap'] - 1.2) * 0.5 + (3 if o.get('capped') else 0)
    return round(s, 3), not why, ','.join(why)


def cast(phase, j):
    start('cast')
    a, sr = gen({'input': j['text'], 'instruct': j['design'], 'language': 'English', 'seed': j['seed'], 'max_tokens': 300})
    save(phase, j['id'], (a, sr), J.judge(J.to16(a, sr), [j['text']]))


def line(phase, j):
    start('drama'); p, text, vp = ref(j['voice'])
    cap = int(min(700, (j['exp'] * 2.6 + 3) * 21.5)); takes, audio = [], {}
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        if good and (i >= j.get('min', 1)) and (max(x['feel'] for x in good) >= j.get('floor', -9) or i > j.get('min', 1)): break
        t0 = time.time()
        body = {'input': t['text'], 'voice_ref': p, 'reference_text': text, 'seed': t['seed'], 'options': {'max_tokens': cap, 'text_chunk_size': 600, **t.get('opt', {})}}
        if t.get('prev'): body['options']['previous_takes'] = json.dumps([{'text': t['prev']['text'], 'audio_path': clip(t['prev']['src'])}])
        if t.get('also'):
            del body['voice_ref'], body['reference_text']
            body['options']['multi_reference_cond'] = json.dumps([{'text': '<|speaker:0|> ' + text, 'audio_path': p}, {'text': '<|speaker:0|> ' + t['also']['text'], 'audio_path': clip(t['also']['src'])}])
            body['input'] = '<|speaker:0|> ' + t['text']
        try: a, sr = gen(body)
        except Exception as e:
            log('failed', j['id'], e); takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if srv.poll() is not None: start('drama')
            continue
        o = J.judge(J.to16(a, sr), j['want'], vp); o['capped'] = o['dur'] * 21.5 > cap - 4; o.setdefault('feel', -9)
        o['score'], o['ok'], o['why'] = score(o, j); o['i'] = i; o['wall'] = round(time.time() - t0, 1)
        takes.append(o); audio[i] = (a, sr)
        log(j['id'], i, f"acc={o['acc']} sim={o['sim']} mos={o['mos']} feel={o['feel']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s")
    if not audio: return save(phase, j['id'], None, {'takes': takes, 'best': None})
    b = max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']))
    if j.get('keep'):
        for i, (a, sr) in audio.items():
            if i == b['i']: continue
            os.makedirs(f'{Q}/out/{phase}', exist_ok=True); buf = io.BytesIO(); sf.write(buf, a, sr, format='FLAC'); put(f'{Q}/out/{phase}/{j["id"]}.{i}.flac', buf.getvalue())
    save(phase, j['id'], audio[b['i']], {'takes': takes, 'best': b['i'], 'w': ME})


def stamp(): return max(os.path.getmtime(f) for f in glob.glob(f'{Q}/kit/*.py'))


def main():
    global N, IDLE
    os.makedirs(f'{Q}/status', exist_ok=True)
    slot = ME
    if os.path.exists(f'{Q}/crew.json'):
        crew = json.load(open(f'{Q}/crew.json')); IDLE = crew.get('idle', IDLE)
        if ME not in crew['keep']: status(phase='released'); return
        slot, N = crew['keep'].index(ME), len(crew['keep'])
    st = stamp(); idle = done = 0; failed = set()
    while not os.path.exists(f'{Q}/STOP'):
        did = False
        try:  # the crew may change while we work
            crew = json.load(open(f'{Q}/crew.json')); IDLE = crew.get('idle', IDLE)
            if ME not in crew['keep']: break
            slot, N = crew['keep'].index(ME), len(crew['keep'])
        except Exception: pass
        for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
            phase = os.path.basename(pf)[:-5]
            try: jobs = json.load(open(pf))
            except Exception: continue
            d = f'{Q}/out/{phase}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed]
            mine = [j for j in todo if j['w'] % N == slot]; order = mine
            if not mine and todo:  # lend a hand to the busiest worker, from the far end of its share
                load = {}
                for j in todo: load[j['w'] % N] = load.get(j['w'] % N, 0) + 1
                busy = sorted((w for w in load if load[w] > 1), key=lambda w: -load[w])
                if busy:
                    taken = set()
                    for f in glob.glob(f'{Q}/status/*.json'):
                        try:
                            o = json.load(open(f))
                            if o.get('phase') == phase and f != f'{Q}/status/{ME}.json': taken.add(o.get('job'))
                        except Exception: pass
                    order = [j for j in todo if j['w'] % N == busy[slot % min(3, len(busy))]][1:][::-1]
                    order = [j for j in order if j['id'] not in taken]
                    rank = [w for w in range(N) if w not in load].index(slot)  # each helper takes a different job
                    order = order[rank:rank + 1]
            for j in order:
                if os.path.exists(f'{d}/{j["id"]}.json'): continue
                if os.path.exists(f'{Q}/STOP'): break
                if stamp() != st: halt(); sys.exit(3)
                try:
                    if json.load(open(f'{Q}/crew.json'))['keep'] != crew['keep']: did = True; break
                except Exception: pass
                status(phase=phase, job=j['id'], done=done, left=len(mine))
                try: (cast if j.get('kind') == 'cast' else line)(phase, j); done += 1
                except Exception:
                    traceback.print_exc(); failed.add((phase, j['id']))
                    if len(failed) > 6: status(err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
                did = True
                if not mine: break
            if did: break
        if did: idle = 0; continue
        if stamp() != st: halt(); sys.exit(3)
        if idle >= IDLE: break
        status(phase='idle', done=done); idle += 10; time.sleep(10)
    halt(); status(phase='stopped', done=done)


main()
