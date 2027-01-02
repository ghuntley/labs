# Performs queued lines with Fish Audio Drama 3 (drama3-small on audio.cpp), listens back to every
# take and keeps the one that best lands the direction.
#   python3 studio.py QUEUE WORKER
# QUEUE/refs/<voice>.wav and refs.json   {voice: {text, aro, val, f0}}
# QUEUE/jobs/<batch>.json                [{id, voice, want: [spellings], exp, takes: [{text, seed, opt}], min, more, feel}]
# QUEUE/out/<batch>/<id>.flac, <id>.json
import os, re, sys, io, json, glob, time, math, shutil, subprocess, http.client, traceback
import numpy as np, soundfile as sf
import qc

H = os.environ.get('D3_HOME', '/tmp/d3'); W = f'{H}/w'; PORT = 8097
os.makedirs(f'{W}/refs', exist_ok=True)
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1536, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64}
srv = None

def call(path, body=None, timeout=1200):
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=timeout)
    try:
        c.request('POST' if body else 'GET', path, json.dumps(body) if body else None, {'Content-Type': 'application/json'})
        r = c.getresponse(); d = r.read()
        if r.status != 200: raise RuntimeError(f'{r.status} {d[:300].decode(errors="replace")}')
        return d
    finally: c.close()

def alive():
    try: call('/health', timeout=3); return True
    except Exception: return False

def halt():
    global srv
    try:
        pid = int(open(f'{W}/srv.pid').read())
        if 'audiocpp' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(3)
    except Exception: pass
    if srv: srv.wait()
    srv = None

def start():
    global srv
    if alive(): return
    halt()
    m = {'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': SESSION}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(f'{W}/srv.json', 'w'))
    cmd = [f'{H}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(f'{W}/srv.log', 'a'), stderr=subprocess.STDOUT, start_new_session=True)
    open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None: raise RuntimeError('server died: ' + open(f'{W}/srv.log').read()[-500:])
        if alive(): return
        time.sleep(1)
    raise RuntimeError('server did not start')

def perform(ref, text, seed, cap, opt=None):
    body = {'model': 'm', 'response_format': 'wav', 'input': text, 'voice_ref': ref['path'], 'reference_text': ref['text'], 'seed': seed,
            'options': {'max_tokens': cap, 'text_chunk_size': 600, **(opt or {})}}
    a, sr = sf.read(io.BytesIO(call('/v1/audio/speech', body)), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr

def listen(a, sr, want, ref, deep=True):
    s = qc.shape(a, sr); o = {k: s[k] for k in ('dur', 'gap', 'idle', 'lvl')}; o['raw'] = round(len(a) / sr, 2)
    if s['dur'] < 0.15: return dict(o, cer=1.0, asr='', cut=True, sim=0, mos=0, f0=0, rng=0)
    x = qc.to16(a[int(s['t0'] * sr):int(s['t1'] * sr)], sr)
    o['asr'] = qc.asr(x)
    o['cer'] = round(min(qc.cer(w, o['asr']) for w in want), 3)
    o['cut'] = all(qc.clipped(w, o['asr']) for w in want)
    o['sim'] = round(float(qc.spk(x) @ ref['vp']), 3)
    if o['cer'] > 0.5: return dict(o, mos=0, f0=0, rng=0)
    o['mos'] = round(qc.mos(x), 2); o['f0'], o['rng'] = qc.prosody(x)
    if deep:
        A, D, V = qc.adv(x); o.update(aro=round(A, 3), dom=round(D, 3), val=round(V, 3))
        o['emo'] = {k: round(v, 2) for k, v in qc.emo(x).items() if v >= 0.03}
    return o

def feeling(o, f, ref):
    """How well a take lands on the intended feeling. Falling short costs more than overshooting."""
    if not f or 'aro' not in o: return 0.0
    s = 0.0
    for k, wt, lo, hi in (('aro', 1.0, 0.18, 0.85), ('val', 0.5, 0.12, 0.8)):
        want = f.get(k, 0)
        if abs(want) < 0.03: continue
        want = max(min(0, lo - ref[k]), min(max(0, hi - ref[k]), want))  # a voice already low has little room to drop
        if abs(want) < 0.03: continue
        s += wt * max(-1, min(1.2, (o[k] - ref[k]) / want))
    e = o.get('emo', {})
    s += 1.0 * min(1, sum(e.get(k, 0) for k in f.get('emo', []))) - 0.8 * min(1, sum(e.get(k, 0) for k in f.get('avoid', [])))
    if f.get('live'): s += 0.4 * min(o['rng'], 12) / 12
    return round(s, 3)

def judge(o, j, ref):
    words = len(j['want'][0].split()); hot = j.get('hot', False)
    if o['dur'] < 0.15: return dict(o, bad=['silent'], score=-99, feel=-9)
    lim = j.get('lim', 0.4 if words <= 2 else 0.25 if words <= 4 else 0.14)
    ratio = (o['dur'] - o['idle']) / j['exp']; o['ratio'] = round(ratio, 2)
    tiny, brief = o['dur'] < 1.5, o['dur'] < 3.2
    simmin = j.get('simmin', (0.2 if o['dur'] > 1.0 else 0.12 if o['dur'] > 0.7 else 0) if tiny else (0.3 if brief else 0.38) if hot else (0.36 if brief else 0.43))
    mosmin = j.get('mosmin', (2.2 if o['dur'] > 0.9 else 0) if tiny else 2.6 if brief or hot else 3.2)
    if tiny: simmin, mosmin = min(simmin, 0.2), min(mosmin, 2.2)
    mute = not o['f0'] and o['dur'] > 0.9 and o['cer'] <= 0.5 and not j.get('whisper')  # no voiced sound at all
    bad = [n for n, b in (('words', o['cer'] > lim or o['cut']), ('length', not (0.4 if words <= 5 else 0.5) <= ratio <= (3.0 if words <= 3 else 2.0)), ('pause', o['gap'] > 5),  # shorter pauses are trimmed in mastering
                          
                          ('voice', o['sim'] < simmin), ('quality', o['mos'] < mosmin or mute), ('runaway', o.get('capped'))) if b]
    o['feel'] = feeling(o, j.get('feel'), ref)
    s = -8 * o['cer'] + 0.7 * min(o['mos'], 4.4) + 2.5 * min(o['sim'], 0.75) + o['feel']
    s -= max(0, ratio - 1.5) * 2 + max(0, 0.7 - ratio) * 4 + max(0, o['gap'] - 1.2) * 0.6
    if o['f0'] and ref.get('f0'):
        o['st'] = round(12 * math.log2(o['f0'] / ref['f0']), 1)
        s -= 0.15 * max(0, abs(o['st']) - (9 if hot else 6))
    return dict(o, bad=bad, score=round(s - 20 * len(bad), 3))

def record(j, ref):
    takes, audio = [], {}
    least, more = j.get('min', 1), j.get('more', 0)
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if not x['bad']]
        if good and i >= least and (i >= least + more or max(x['feel'] for x in good) >= j.get('floor', -9)): break
        # intelligible takes that only drift a little from the reference are kept after three tries
        if i >= 3 and any(set(x['bad']) <= {'voice', 'pause'} and x['sim'] > 0.3 for x in takes): break
        t0 = time.time(); text = t['text']
        cap = int(min(900, (j['exp'] * (1.9 if i == 0 else 2.3) + (2.0 if i == 0 else 2.5)) * 21.5))
        # staged pauses and noises are what most often derail a take, so a retry after one does without them
        if any({'words', 'runaway', 'length'} & set(x['bad']) for x in takes): text = re.sub(r'\s+', ' ', re.sub(r'\[(short pause|long pause|pause|sighs?|laughs?|small laugh|chuckles?|gasps?|sobs?|clears throat)\]', '', text)).strip()
        try: a, sr = perform(ref, text, t['seed'], cap, t.get('opt'))
        except Exception as e:
            print('failed', j['id'], e, flush=True); takes.append(dict(i=i, bad=['error'], err=str(e)[:200], score=-100, feel=-9))
            if not alive(): start()
            continue
        o = listen(a, sr, j['want'], ref, j.get('deep', True)); o['capped'] = o['raw'] * 21.5 > cap - 4
        o = judge(o, j, ref); o.update(i=i, wall=round(time.time() - t0, 1)); takes.append(o); audio[i] = (a, sr)
        print(j['id'], i, f"cer={o['cer']} sim={o['sim']} mos={o['mos']} feel={o['feel']} {o['dur']}/{j['exp']}s {','.join(o['bad']) or 'ok'} {o['wall']}s", flush=True)
    if not audio: return None, dict(takes=takes, best=None)
    b = max((x for x in takes if x['i'] in audio), key=lambda x: x['score'])
    a, sr = audio[b['i']]
    return (qc.trim(a, sr), sr), dict(takes=takes, best=b['i'])

# ------------------------------------------------------------------ queue
def put(path, data):
    tmp = f'{path}.{ME}.tmp'
    with open(tmp, 'wb') as f: f.write(data)
    os.replace(tmp, path)

def status(msg):
    try: open(f'{Q}/status/{ME}', 'w').write(f"{time.strftime('%H:%M:%S', time.gmtime())} {msg}\n")
    except OSError: pass

REFS = {}
def ref(v):
    if v not in REFS:
        p = f'{W}/refs/{v}.wav'; shutil.copyfile(f'{Q}/refs/{v}.wav', p)
        REFS[v] = dict(json.load(open(f'{Q}/refs/refs.json'))[v], path=p, vp=qc.spk(qc.to16(*qc.load(p))))
    return REFS[v]

def stamp():
    try: return os.path.getmtime(f'{Q}/code.tar')
    except OSError: return None

def claim():
    """The first unfinished batch nobody holds, or failing that the tail of someone else's."""
    busy = []
    for f in sorted(glob.glob(f'{Q}/jobs/*.json')):
        b = os.path.basename(f)[:-5]; d = f'{Q}/out/{b}'
        if os.path.exists(f'{d}/DONE'): continue
        try: jobs = json.load(open(f))
        except Exception: continue
        have = set(os.listdir(d)) if os.path.isdir(d) else set()
        todo = [j for j in jobs if j['id'] + '.json' not in have]
        if not todo: os.makedirs(d, exist_ok=True); open(f'{d}/DONE', 'w').write('1'); continue
        c = f'{d}/claim'
        try: held = time.time() - os.path.getmtime(c) < 1200 and open(c).read() != ME
        except OSError: held = False
        if held: busy.append((len(todo), b, todo)); continue
        os.makedirs(d, exist_ok=True); open(c, 'w').write(ME); time.sleep(2)
        if open(c).read() == ME: return b, todo, True
    busy = [x for x in busy if x[0] > 2]
    if busy:
        busy.sort(reverse=True); _, b, todo = busy[sum(map(ord, ME)) % min(2, len(busy))]
        return b, todo[::-1][:1], False
    return None, [], False

def main():
    st = stamp(); idle = 0
    stop = lambda: os.path.exists(f'{Q}/STOP') or os.path.exists(f'{Q}/STOP.{ME}')
    while not stop():
        if stamp() not in (None, st): sys.exit(3)
        b, todo, mine = claim()
        if not b:
            status('idle'); idle += 15; time.sleep(15)
            if idle > float(os.environ.get('D3_IDLE', 240)): break
            continue
        idle = 0; d = f'{Q}/out/{b}'; start()
        for n, j in enumerate(todo):
            if stop(): break
            if stamp() not in (None, st): sys.exit(3)
            if os.path.exists(f"{d}/{j['id']}.json"): continue
            if mine: open(f'{d}/claim', 'w').write(ME)
            status(f'{b} {n}/{len(todo)} {j["voice"]}')
            try: audio, meta = record(j, ref(j['voice']))
            except Exception:
                traceback.print_exc(); audio, meta = None, dict(takes=[], best=None, err=traceback.format_exc()[-400:])
            if audio:
                buf = io.BytesIO(); sf.write(buf, np.clip(audio[0], -1, 1), audio[1], format='FLAC', subtype='PCM_16'); put(f"{d}/{j['id']}.flac", buf.getvalue())
            put(f"{d}/{j['id']}.json", json.dumps(dict(meta, w=ME, voice=j['voice'])).encode())
    halt(); status('stopped')

if __name__ == '__main__':
    Q, ME = sys.argv[1], sys.argv[2]
    main()
