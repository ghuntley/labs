"""Records queued lines one at a time with Fish Audio Drama 3 and keeps the best take of each.
batch.py does the same many times faster where its engine is available.

  python studio.py QUEUE WORKER

QUEUE/refs/<voice>.flac and refs.json {voice: {text, aro, dom, val, f0}}
QUEUE/jobs/<phase>.json, phases taken in name order. Any number of workers may share a queue.
  casting  {id, w, kind: 'cast', text, design, seed}
  line     {id, w, voice, want: [spellings], exp, words, aim: {aro, val, dom, emo, avoid, live, k}, hot, soft,
            takes: [{text, seed, opt, temp, top_p, ref, again, bias}], least, floor, more, keep}
Results: QUEUE/out/<phase>/<id>.flac and <id>.json. QUEUE/STOP ends all workers.
Changing a script in QUEUE/kit reloads it.
"""
import glob, hashlib, io, json, math, os, subprocess, sys, time, traceback, urllib.error, urllib.request, zlib
import numpy as np, soundfile as sf
import listen as L
from judge import judge

Q, ME = (sys.argv[1], sys.argv[2]) if len(sys.argv) > 2 else ('', '0')
S = os.environ.get('STUDIO', '/tmp/studio'); W = S + '/w'; os.makedirs(W + '/refs', exist_ok=True)
PORT = 8141; URL = f'http://127.0.0.1:{PORT}'
IDLE = float(os.environ.get('STUDIO_IDLE', 5400))
KEEP = 24000
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 1792, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True,
           'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64}
server = running = None


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    for i in range(5):
        try:
            tmp = f'{path}.{ME}.tmp'
            with open(tmp, 'wb') as f: f.write(data if isinstance(data, bytes) else json.dumps(data).encode())
            os.replace(tmp, path); return
        except OSError:
            if i == 4: raise
            time.sleep(2 + i * 3)


def status(**k):
    try: put(f'{Q}/status/{ME}.json', {'t': int(time.time()), **k})
    except Exception: pass


def halt():
    global server, running
    if server:
        server.terminate()
        try: server.wait(20)
        except Exception: server.kill(); server.wait()
    server = running = None


def start(kind):
    global server, running
    if running == kind and server and server.poll() is None: return
    halt()
    try:
        pid = int(open(W + '/srv.pid').read())
        if pid > 1 and 'audiocpp_server' in open(f'/proc/{pid}/cmdline').read(): os.kill(pid, 9); time.sleep(3)
    except Exception: pass
    m = {'id': 'm', 'mode': 'offline'}
    if kind == 'cast': m.update(family='qwen3_tts', path=S + '/m/qwen.gguf', task='vdes')
    else:
        while not os.path.exists(S + '/m/drama.gguf'):
            if os.path.exists(S + '/m/drama.failed'): raise RuntimeError('model download failed')
            status(phase='download'); time.sleep(5)
        L.forget('age')
        m.update(family='fish_drama3', path=S + '/m/drama.gguf', task='clon', session_options=SESSION)
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(W + '/srv.json', 'w'))
    cmd = [S + '/acpp/audiocpp_server', '--config', W + '/srv.json', '--no-ui']
    if 'avx512' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    server = subprocess.Popen(cmd, stdout=open(W + '/srv.log', 'a'), stderr=subprocess.STDOUT)
    open(W + '/srv.pid', 'w').write(str(server.pid))
    for _ in range(400):
        if server.poll() is not None: raise RuntimeError('server died: ' + open(W + '/srv.log').read()[-600:])
        try: urllib.request.urlopen(URL + '/health', timeout=2); running = kind; return
        except Exception: time.sleep(1)
    raise RuntimeError('server did not start')


def generate(body):
    req = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(req, timeout=1200).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:300])
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr


_refs = {}
def ref(v):
    if v not in _refs:
        meta = json.load(open(f'{Q}/refs/refs.json'))[v]
        a, sr = sf.read(io.BytesIO(open(f'{Q}/refs/{v}.flac', 'rb').read()), dtype='float32')
        p = f'{W}/refs/{v}.wav'; sf.write(p, a, sr, subtype='PCM_16')
        _refs[v] = dict(meta, path=p, vp=L.voiceprint(L.to16(a, sr)))
    return _refs[v]


def flac(a, sr):
    b = io.BytesIO(); sf.write(b, np.clip(a, -1, 1), sr, format='FLAC', subtype='PCM_16'); return b.getvalue()


def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'; os.makedirs(d, exist_ok=True)
    if audio is not None: put(f'{d}/{jid}.flac', flac(*audio))
    put(f'{d}/{jid}.json', meta)


def cut(a, sr, o, rate=KEEP):
    if o['speech']: a = a[max(0, int((o['t0'] - 0.08) * sr)):int((o['t1'] + 0.25) * sr)]
    return L.to(a, sr, rate), rate


def cast(phase, j):
    start('cast'); t0 = time.time()
    a, sr = generate({'input': j['text'], 'instruct': j['design'], 'language': 'English', 'seed': j['seed'], 'max_tokens': 320})
    o = L.listen(L.to16(a, sr), [j['text']], keep=True, cast=True); o['wall'] = round(time.time() - t0, 1)
    log(j['id'], f"acc={o['acc']} mos={o['mos']} f0={o['f0']} age={o.get('age')} {o['speech']}s in {o['wall']}s")
    save(phase, j['id'], cut(a, sr, o, sr) if o['speech'] else None, o)


def line(phase, j):
    start('drama'); r = ref(j['voice'])
    cap = int(min(900, (j['exp'] * 2.4 + 3) * 21.5)); takes, audio, prints = [], {}, {}
    least = j.get('least', 1)
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        if good and i >= least and (max(x['feel'] for x in good) >= j.get('floor', -9) or i >= least + j.get('more', 1)): break
        t0 = time.time(); v = ref(t['ref']) if t.get('ref') else r
        opt = {'max_tokens': cap, 'text_chunk_size': 700, **t.get('opt', {}), **{b: t[a] for a, b in (('temp', 'temperature'), ('top_p', 'top_p')) if a in t}}
        if t.get('again') and good:  # a note on the best take so far
            b = max(good, key=lambda x: x['score'])['i']; sf.write(W + '/prev.wav', *audio[b], subtype='PCM_16')
            opt['previous_takes'] = json.dumps([{'text': j['takes'][b]['text'], 'audio_path': W + '/prev.wav'}])
            text = t['again']
        else: text = t['text']
        try: a, sr = generate({'input': text, 'voice_ref': v['path'], 'reference_text': v['text'], 'seed': t['seed'], 'options': opt})
        except Exception as e:
            log('failed', j['id'], e); takes.append({'i': i, 'ok': False, 'score': -100, 'err': str(e)[:200]})
            if server.poll() is not None: start('drama')
            continue
        aim = j.get('aim') or {}
        o = L.listen(L.to16(a, sr), j['want'], r['vp'], keep=True, emo=bool(aim.get('emo') or aim.get('avoid')))
        prints[i] = o.pop('vp', None)
        o['capped'] = o['dur'] * 21.5 > cap - 4; o['feel'] = -9
        o['score'], o['ok'], o['why'] = judge(o, j, r); o['score'] = round(o['score'] + t.get('bias', 0), 3)
        o['i'] = i; o['wall'] = round(time.time() - t0, 1)
        takes.append(o); audio[i] = (a, sr)
        log(j['id'], i, f"acc={o['acc']} sim={o['sim']} mos={o['mos']} feel={o['feel']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s")
    if not audio:
        if len(takes) > 1 and not any('no audio' in x['err'].lower() for x in takes): raise RuntimeError(takes[0]['err'])
        return save(phase, j['id'], None, {'takes': takes, 'best': None, 'w': ME})
    b = max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']))
    if j.get('keep'):
        os.makedirs(f'{Q}/out/{phase}', exist_ok=True)
        for x in takes:
            if x['i'] in audio: put(f"{Q}/out/{phase}/{j['id']}_t{x['i']}.flac", flac(*cut(*audio[x['i']], x)))
    save(phase, j['id'], cut(*audio[b['i']], b), {'takes': takes, 'best': b['i'], 'w': ME, 'vp': prints[b['i']]})


def version(d):
    try: return hashlib.sha1(b''.join(open(f'{d}/{f}', 'rb').read() for f in ('listen.py', 'judge.py', 'studio.py'))).hexdigest()
    except Exception: return None


MINE = version(os.path.dirname(os.path.abspath(__file__)))
def stale():
    v = version(f'{Q}/kit'); return v is not None and v != MINE


def crew():
    """Workers heard from lately, and the jobs they are on."""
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
    can_cast = os.path.exists(S + '/m/qwen.gguf')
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
            todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed and (can_cast or j.get('kind') != 'cast')]
            if not todo: continue
            team, held = crew(); own = {}

            def owner(j):
                b = j.get('w', j.get('voice', j['id']))
                if b not in own: own[b] = max(team, key=lambda w: zlib.crc32(f'{w}/{b}'.encode()))
                return own[b]
            todo = [j for j in todo if (phase, j['id']) not in held]
            mine = [j for j in todo if owner(j) == ME]; order = mine
            if not mine and todo:  # help the busiest worker from the far end of its share
                load = {}
                for j in todo: load[owner(j)] = load.get(owner(j), 0) + 1
                busy = sorted(load, key=lambda w: -load[w])
                order = [j for j in todo if owner(j) == busy[team.index(ME) % min(4, len(busy))]][::-1]
            t0 = time.time()
            for k, j in enumerate(order):
                if stop(): break
                if k and (time.time() - t0 > 150 or min(glob.glob(f'{Q}/jobs/*.json') or [pf]) < pf): break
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
