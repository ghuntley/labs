"""Performs queued lines with Fish Audio Drama 3 and keeps the best take of each.

  python studio.py QUEUE WORKER

QUEUE/refs/<voice>.wav    one invented reference per role; refs.json holds {voice: {text, aro, val, f0}}
QUEUE/jobs/<phase>.json   lists of jobs, phases taken in name order
QUEUE/out/<phase>/        <id>.flac and <id>.json
QUEUE/batch/<phase>_<n>.json  {lines: [job]}, written by ../jobs.py
QUEUE/done/<phase>_<n>.tar    log.jsonl and <id>.<take>.flac
A STOP file in QUEUE ends every worker, STOP.WORKER ends one. Changing a script in QUEUE/kit reloads it.

Casting job: {id, kind: 'cast', text, design, seed}
Line job:    {id, voice, want: [spellings], exp, words, feel: {aro, val, emo, avoid, live, hush},
              takes: [{text, seed, temp, top_p}], min, most, floor, hot, keep}
When QUEUE/engine/d3srv (a batched build of audio.cpp) exists, batch.py takes over and performs many lines at once.
"""
import glob, hashlib, io, json, math, os, random, shutil, subprocess, sys, tarfile, time, traceback, urllib.error, urllib.request
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
import listen as L
from judge import score, overdone

Q, ME = sys.argv[1], sys.argv[2]
HOME = os.environ.get('STUDIO', '/tmp/studio')
W = f'{HOME}/w'
PORT = int(os.environ.get('STUDIO_PORT', 8141))
URL = f'http://127.0.0.1:{PORT}'
IDLE = float(os.environ.get('STUDIO_IDLE', 3600))
MODEL = ('https://huggingface.co/ps-naman/drama-3-en-hi-gguf/resolve/3f0c7e68d71fd166250900ef160effec4c6e15e2/drama3-en-hi-rtx4080_q4k_primary.gguf', 14439461504)
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 2048, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True,
           'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64,
           'fish_drama3.reference_cache_slots': 40, 'fish_drama3.reference_cache_dir': f'{HOME}/cache',
           **json.loads(os.environ.get('STUDIO_SESSION', '{}'))}
os.makedirs(f'{HOME}/cache', exist_ok=True)
os.makedirs(W + '/refs', exist_ok=True)
srv = kind = None


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    tmp = f'{path}.{ME}.tmp'
    for i in range(6):
        try:
            with open(tmp, 'wb') as f:
                f.write(data)
            os.replace(tmp, path); return
        except OSError:
            if i == 5:
                raise
            time.sleep(3 * (i + 1))


def status(**k):
    try:
        put(f'{Q}/status/{ME}.json', json.dumps({'t': int(time.time()), **k}).encode())
    except Exception:
        pass


def halt():
    global srv, kind
    if srv:
        srv.terminate()
        try:
            srv.wait(20)
        except Exception:
            srv.kill(); srv.wait()
    srv = kind = None


def fetch():
    """Makes sure the performer is on disk, and gives a 16 GB machine some swap to fall back on."""
    m = f'{HOME}/m/drama.gguf'
    if not os.path.exists('/swapfile') and os.sysconf('SC_PAGE_SIZE') * os.sysconf('SC_PHYS_PAGES') < 24e9:
        subprocess.run('sudo -n fallocate -l 8G /swapfile && sudo -n chmod 600 /swapfile && sudo -n mkswap /swapfile && sudo -n swapon /swapfile', shell=True, capture_output=True)
    for i in range(400):
        if os.path.exists(m) or os.path.exists(f'{HOME}/m/drama.failed'):
            break
        status(phase='downloading'); time.sleep(5)
    if os.path.exists(m) and os.path.getsize(m) != MODEL[1]:
        os.remove(m)
    for i in range(8):
        if os.path.exists(m):
            return
        status(phase='downloading')
        if subprocess.run(['curl', '-fsSL', '--retry', '3', '-C', '-', '-o', m + '.part', MODEL[0]]).returncode == 0:
            os.replace(m + '.part', m); return
        time.sleep(10)
    raise RuntimeError('model download failed')


def start(k):
    global srv, kind
    if kind == k and srv and srv.poll() is None:
        return
    halt()
    try:
        pid = int(open(f'{W}/srv.pid').read())
        if 'audiocpp_server' in open(f'/proc/{pid}/cmdline').read():
            os.kill(pid, 9); time.sleep(3)
    except Exception:
        pass
    if k == 'cast':
        m = {'id': 'm', 'family': 'qwen3_tts', 'path': f'{HOME}/m/qwen.gguf', 'task': 'vdes', 'mode': 'offline'}
    else:
        fetch()
        m = {'id': 'm', 'family': 'fish_drama3', 'path': f'{HOME}/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': SESSION}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(f'{W}/srv.json', 'w'))
    cmd = [f'{HOME}/acpp/audiocpp_server', '--config', f'{W}/srv.json', '--no-ui', '--peak-policy', 'lookahead']
    if 'avx512' in open('/proc/cpuinfo').read():
        cmd += ['--backend-impl', 'optimized_v1']
    srv = subprocess.Popen(cmd, stdout=open(f'{W}/srv.log', 'a'), stderr=subprocess.STDOUT)
    open(f'{W}/srv.pid', 'w').write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None:
            raise RuntimeError('server died: ' + open(f'{W}/srv.log').read()[-600:])
        try:
            urllib.request.urlopen(URL + '/health', timeout=2); kind = k; return
        except Exception:
            time.sleep(1)
    raise RuntimeError('server did not start')


def gen(body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try:
        data = urllib.request.urlopen(r, timeout=900).read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(e.read().decode()[:300])
    a, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (a.mean(1) if a.ndim > 1 else a), sr


REFS = {}


def ref(v):
    src = f'{Q}/refs/{v}.wav'
    stamp = os.path.getmtime(src)
    if v not in REFS or REFS[v]['stamp'] != stamp:
        p = f'{W}/refs/{v}.{int(stamp)}.wav'
        shutil.copyfile(src, p)
        r = json.load(open(f'{Q}/refs/refs.json'))[v]
        REFS[v] = dict(r, path=p, stamp=stamp, vp=np.array(r['vp'], np.float32) if r.get('vp') else L.voiceprint(L.load(p)))
    return REFS[v]


def save(phase, jid, audio, meta):
    d = f'{Q}/out/{phase}'
    os.makedirs(d, exist_ok=True)
    if audio is not None:
        b = io.BytesIO(); sf.write(b, audio[0], audio[1], format='FLAC', subtype='PCM_16')
        put(f'{d}/{jid}.flac', b.getvalue())
    if meta is not None:
        put(f'{d}/{jid}.json', json.dumps(meta).encode())


def cast(phase, j):
    start('cast')
    a, sr = gen({'input': j['text'], 'instruct': j['design'], 'language': 'English', 'seed': j['seed'], 'max_tokens': 400})
    save(phase, j['id'], (a, sr), L.listen(L.to16(a, sr), [j['text']], keep=True))


def line(phase, j, keep_all=False):
    start('drama')
    r = ref(j['voice'])
    cap = int(min(900, (j['exp'] * 2.4 + 3 + j.get('extra', 0)) * 21.5))
    takes, audio = [], {}
    least = j.get('min', 1)
    for i, t in enumerate(j['takes']):
        good = [x for x in takes if x['ok']]
        made = len([x for x in takes if x['i'] in audio])
        if not j.get('all'):
            if good and made >= least and (max(x['feel'] for x in good) >= j.get('floor', -9) or made > least):
                break
            if made >= j.get('most', 5):
                break
        use = ref(t['ref']) if t.get('ref') else r
        opt = {'max_tokens': cap, 'text_chunk_size': 600, **t.get('opt', {})}
        hot = not good and any(overdone(x, j, r) for x in takes if 'aro' in x)
        text = t['milder'] if hot and t.get('milder') else t['text']
        opt.update({k2: t[k1] for k1, k2 in (('temp', 'temperature'), ('top_p', 'top_p')) if k1 in t})
        t0 = time.time()
        try:
            a, sr = gen({'input': text, 'voice_ref': use['path'], 'reference_text': use['text'], 'seed': t['seed'], 'options': opt})
        except Exception as e:
            log('failed', j['id'], e); takes.append({'i': i, 'ok': False, 'score': -100, 'feel': -9, 'err': str(e)[:200]})
            if srv.poll() is not None:
                start('drama')
            continue
        wall = time.time() - t0
        o = L.listen(L.to16(a, sr), j['want'], r['vp'], keep=j.get('vp', False))
        o['capped'] = o['dur'] * 21.5 > cap - 4
        o.setdefault('feel', -9)
        o['score'], o['ok'], o['why'] = score(o, j, r)
        o.update(i=i, text=text, wall=round(wall, 1), cost=round(time.time() - t0 - wall, 1))
        takes.append(o)
        audio[i] = (a[max(0, int((o['t0'] - 0.25) * sr)):int((o['t1'] + 0.4) * sr)] if o['speech'] else a, sr)
        log(j['id'], i, f"acc={o['acc']} sim={o['sim']} mos={o['mos']} feel={o['feel']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'} in {o['wall']}s", '' if o['ok'] else o['heard'])
    if not audio:
        if takes and not any(k in x['err'].lower() for x in takes for k in ('no audio', 'empty', 'before producing')):
            raise RuntimeError(takes[0]['err'])
        if keep_all:
            return {'id': j['id'], 'best': None, 'takes': takes}, {}
        return save(phase, j['id'], None, {'takes': takes, 'best': None})
    b = max((x for x in takes if x['i'] in audio), key=lambda x: (x['ok'], x['score']))
    if keep_all:
        return {'id': j['id'], 'best': b['i'], 'takes': takes}, {x['i']: audio[x['i']] for x in takes if x['i'] in audio and (x is b or x['ok'] or j.get('all'))}
    if j.get('keep'):
        for i, au in audio.items():
            if i != b['i']:
                save(phase, f"{j['id']}_t{i}", au, None)
    save(phase, j['id'], audio[b['i']], {'takes': takes, 'best': b['i'], 'w': ME})


def batch(name, B):
    """Performs a batch one line at a time and packs it the way batch.py does."""
    part = f'{W}/{name}'; os.makedirs(part, exist_ok=True)
    for j in B['lines']:
        if os.path.exists(f"{part}/{j['id']}.json"):
            continue
        if os.path.exists(f'{Q}/STOP') or os.path.exists(f'{Q}/STOP.{ME}'):
            return False
        status(phase=name, group=name, job=j['id'])
        row, kept = line(name, dict(j, all=B.get('all')), True)
        for i, (a, sr) in kept.items():
            g = math.gcd(sr, 24000)
            sf.write(f"{part}/{j['id']}.{i}.flac", np.clip(resample_poly(a, 24000 // g, sr // g), -1, 1), 24000, format='FLAC', subtype='PCM_16')
        json.dump(row, open(f"{part}/{j['id']}.json", 'w'))
    with open(f'{part}/log.jsonl', 'w') as f:
        f.write(json.dumps({'stats': [], 'by': ME}) + '\n')
        for j in B['lines']:
            f.write(open(f"{part}/{j['id']}.json").read() + '\n')
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode='w') as t:
        for fn in ['log.jsonl'] + sorted(os.path.basename(p) for p in glob.glob(f'{part}/*.flac')):
            t.add(f'{part}/{fn}', f'{name}/{fn}')
    os.makedirs(f'{Q}/done', exist_ok=True)
    put(f'{Q}/done/{name}.tar', buf.getvalue()); shutil.rmtree(part)
    return True


def stamp():
    try:
        return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{Q}/kit/*.py')))).hexdigest()
    except Exception:
        return None


def busy():
    """Jobs other live workers are recording."""
    out = set()
    for f in glob.glob(f'{Q}/status/*.json'):
        if os.path.basename(f) == f'{ME}.json':
            continue
        try:
            s = json.load(open(f))
            if time.time() - s['t'] < 600 and s.get('group'):
                out.add((s['phase'], s['group']))
        except Exception:
            pass
    return out


def main():
    os.makedirs(f'{Q}/status', exist_ok=True)
    fetch()
    if os.path.exists(f'{Q}/engine/d3srv') and 'amx_int8' in open('/proc/cpuinfo').read():
        here = os.path.dirname(os.path.abspath(__file__))
        if not os.path.exists(f'{HOME}/d3srv'):
            shutil.copyfile(f'{Q}/engine/d3srv', f'{HOME}/d3srv.part'); os.chmod(f'{HOME}/d3srv.part', 0o755); os.replace(f'{HOME}/d3srv.part', f'{HOME}/d3srv')
        os.execv(sys.executable, [sys.executable, '-u', f'{here}/batch.py', Q, ME])
    st = stamp(); idle = done = 0; failed = set(); seen = set(); cache = {}
    can_cast = os.path.exists(f'{HOME}/m/qwen.gguf')
    stopped = lambda: os.path.exists(f'{Q}/STOP') or os.path.exists(f'{Q}/STOP.{ME}')
    while not stopped():
        did = False
        for pf in sorted(glob.glob(f'{Q}/jobs/*.json')):
            phase = os.path.basename(pf)[:-5]; seen.add(phase)
            try:
                mt = os.path.getmtime(pf)
                if cache.get(pf, (0,))[0] != mt:
                    cache[pf] = (mt, json.load(open(pf)))
                jobs = cache[pf][1]
            except Exception:
                continue
            d = f'{Q}/out/{phase}'
            have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in jobs if j['id'] + '.json' not in have and (phase, j['id']) not in failed and (can_cast or j.get('kind') != 'cast')]
            if not todo:
                continue
            # A group is a run of lines in one voice, so the reference stays cached.
            taken = busy()
            groups = list(dict.fromkeys(j.get('g', j['id']) for j in todo))
            free = [g for g in groups if (phase, g) not in taken]
            if not free:
                continue
            g = random.choice(free[:3])
            status(phase=phase, group=g, done=done, left=len(todo)); time.sleep(random.uniform(1, 3))
            if (phase, g) in busy():
                did = True; break
            for j in [j for j in todo if j.get('g', j['id']) == g]:
                if os.path.exists(f"{d}/{j['id']}.json"):
                    continue
                if stopped():
                    break
                if stamp() not in (None, st):
                    halt(); sys.exit(3)
                status(phase=phase, group=g, job=j['id'], done=done, left=len(todo))
                try:
                    (cast if j.get('kind') == 'cast' else line)(phase, j); done += 1
                except Exception:
                    traceback.print_exc(); failed.add((phase, j['id']))
                    if len(failed) > 6:
                        status(err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
                did = True
                if any(os.path.basename(f)[:-5] < phase and os.path.basename(f)[:-5] not in seen for f in glob.glob(f'{Q}/jobs/*.json')):
                    break
            if did:
                break
        if not did:
            taken = busy()
            for bf in sorted(glob.glob(f'{Q}/batch/*.json')):
                name = os.path.basename(bf)[:-5]
                if os.path.exists(f'{Q}/done/{name}.tar') or (name, name) in taken or (name, name) in failed:
                    continue
                status(phase=name, group=name, done=done); time.sleep(random.uniform(1, 3))
                if (name, name) in busy():
                    did = True; break
                try:
                    done += bool(batch(name, json.load(open(bf))))
                except Exception:
                    traceback.print_exc(); failed.add((name, name))
                    if len(failed) > 6:
                        status(err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
                did = True; break
        if did:
            idle = 0; continue
        if stamp() not in (None, st):
            halt(); sys.exit(3)
        status(phase='idle', done=done); idle += 10; time.sleep(10)
        if idle > IDLE:
            break
    halt(); status(phase='stopped', done=done)


if __name__ == '__main__':
    main()
