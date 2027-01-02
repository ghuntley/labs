#!/usr/bin/env python3
"""Records queued voice jobs. Any number of machines may share one queue.

  studio.py QUEUE NAME [KIT]        (setup.sh QUEUE NAME installs everything and runs this)

QUEUE/jobs/<phase>.json      a list of jobs; phases run in name order
QUEUE/refs/<voice>.flac      the designed reference of each voice, with refs.json {voice: {text, ...measurements}}
QUEUE/out/<phase>/<id>.zip   meta.json, takes.flac (every take end to end) and emb.npy
QUEUE/STOP                   ends every worker. Editing the scripts in KIT reloads them.

Casting job  {id, kind: 'cast', text, desc, seed}                    Qwen3-TTS VoiceDesign invents a voice
Line job     {id, voice, want, exp, cap, takes: [{text, seed, opt}], ...}   Fish Audio Drama 3 performs a line
  A take may carry `push`, a relative note used against the best good take so far; `prev` {src, i, text},
  an earlier recorded take to build on; or `also` {src, i, text}, a second reference clip of the same voice.
"""
import glob, hashlib, io, json, os, signal, subprocess, sys, time, traceback, urllib.error, urllib.request, zipfile, zlib
import numpy as np, soundfile as sf
import ears

H = os.environ.get('STUDIO', '/tmp/hv'); W = H + '/work'
PORT = int(os.environ.get('STUDIO_PORT', 8141)); URL = f'http://127.0.0.1:{PORT}'
IDLE = float(os.environ.get('STUDIO_IDLE', 2400)); STALE = 600
FPS = 44100 / 2048
GAP = 4410
# Experts stay memory-mapped so the 10 GB model shares 16 GB with the listening models.
SESSION = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 2048, 'fish_drama3.codec_window_frames': 32,
           'fish_drama3.reuse_reference_prefill': True, 'fish_drama3.reuse_prefill': True, 'fish_drama3.reference_cache_slots': 16,
           'fish_drama3.backbone_prefill_cache_mb': 64, 'fish_drama3.tower_prefill_cache_mb': 64, 'fish_drama3.reference_cache_dir': W + '/cache'}


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data):
    tmp = f'{path}.{os.getpid()}.tmp'
    for i in range(6):
        try:
            with open(tmp, 'wb') as f: f.write(data)
            return os.replace(tmp, path)
        except OSError:
            if i == 5: raise
            time.sleep(2 + 3 * i)


# ------------------------------------------------------------------ storage
def save(path, meta, takes=(), embs=(), sr=44100):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        if len(takes):
            at, parts = 0, []
            for m, x in zip(meta['takes'], takes):
                m['at'], m['n'] = at, len(x); parts += [x, np.zeros(GAP, np.float32)]; at += len(x) + GAP
            f = io.BytesIO(); sf.write(f, np.concatenate(parts), sr, format='FLAC', subtype='PCM_16'); z.writestr('takes.flac', f.getvalue())
            f = io.BytesIO(); np.save(f, np.asarray(embs, np.float16)); z.writestr('emb.npy', f.getvalue())
        meta['sr'] = sr
        z.writestr('meta.json', json.dumps(meta, separators=(',', ':')))
    put(path, b.getvalue())


def read(path, audio=True):
    """-> meta, [audio of each take], embeddings"""
    with zipfile.ZipFile(io.BytesIO(open(path, 'rb').read())) as z:
        meta = json.loads(z.read('meta.json')); names = z.namelist(); takes, emb = [], None
        if 'emb.npy' in names: emb = np.load(io.BytesIO(z.read('emb.npy'))).astype(np.float32)
        if audio and 'takes.flac' in names:
            x, _ = sf.read(io.BytesIO(z.read('takes.flac')), dtype='float32')
            takes = [x[m['at']:m['at'] + m['n']] for m in meta['takes']]
    return meta, takes, emb


# ------------------------------------------------------------------ model server
_srv = None


def alive():
    try: urllib.request.urlopen(URL + '/health', timeout=3); return True
    except Exception: return False


def running():
    try: return json.load(open(W + '/srv.json'))['models'][0]['family'] if alive() else None
    except Exception: return None


def stop():
    global _srv
    try:
        pid = int(open(W + '/srv.pid').read())
        if pid > 1 and b'audiocpp_server' in open(f'/proc/{pid}/cmdline', 'rb').read():
            os.kill(pid, signal.SIGTERM)
            for _ in range(40):
                if (_srv and _srv.poll() is not None) or not os.path.exists(f'/proc/{pid}'): break
                time.sleep(0.5)
            else: os.kill(pid, signal.SIGKILL); time.sleep(2)
    except (OSError, ValueError): pass
    _srv = None


def start(kind):
    global _srv
    fam = 'fish_drama3' if kind == 'drama' else 'qwen3_tts'
    if running() == fam: return
    stop(); os.makedirs(W + '/cache', exist_ok=True)
    m = {'id': 'm', 'family': fam, 'path': f'{H}/m/drama.gguf', 'task': 'clon', 'mode': 'offline', 'session_options': SESSION} if kind == 'drama' else \
        {'id': 'm', 'family': fam, 'path': f'{H}/m/qwen.gguf', 'task': 'vdes', 'mode': 'offline'}
    json.dump({'host': '127.0.0.1', 'port': PORT, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False, 'models': [m]}, open(W + '/srv.json', 'w'))
    cmd = [H + '/acpp/audiocpp_server', '--config', W + '/srv.json', '--no-ui', '--peak-policy', 'lookahead']
    if 'avx512f' in open('/proc/cpuinfo').read(): cmd += ['--backend-impl', 'optimized_v1']
    _srv = subprocess.Popen(cmd, stdout=open(W + '/srv.log', 'a'), stderr=subprocess.STDOUT, start_new_session=True)
    open(W + '/srv.pid', 'w').write(str(_srv.pid))
    for _ in range(600):
        if _srv.poll() is not None: raise RuntimeError('server died: ' + open(W + '/srv.log').read()[-800:])
        if alive(): return
        time.sleep(1)
    raise RuntimeError('server did not start')


def gen(**body):
    r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', **body}).encode(), {'Content-Type': 'application/json'})
    try: data = urllib.request.urlopen(r, timeout=900).read()
    except urllib.error.HTTPError as e: raise RuntimeError(f'{e.code} {e.read().decode(errors="replace")[:300]}')
    x, sr = sf.read(io.BytesIO(data), dtype='float32')
    return (x.mean(1) if x.ndim > 1 else x), sr


def wav(path, x, sr=44100):
    sf.write(path, x, sr, subtype='PCM_16'); return path


# ------------------------------------------------------------------ worker
class Studio:
    def __init__(s, q, name, kit=None):
        s.q, s.name, s.kit = q, name, kit or os.path.dirname(os.path.abspath(__file__))
        s.refs, s.done, s.failed, s.jobs = {}, 0, set(), {}
        os.makedirs(W + '/refs', exist_ok=True); os.makedirs(q + '/status', exist_ok=True)

    def status(s, **k):
        try: put(f'{s.q}/status/{s.name}.json', json.dumps({'t': int(time.time()), 'done': s.done, **k}).encode())
        except OSError: pass

    def ref(s, v):
        if v not in s.refs:
            meta = json.load(open(f'{s.q}/refs/refs.json'))[v]
            s.refs[v] = (wav(f'{W}/refs/{v}.wav', *sf.read(f'{s.q}/refs/{v}.flac', dtype='float32')), meta)
        return s.refs[v]

    def clip(s, c):
        p = f"{W}/refs/{c['src'].replace('/', '_')}.{c.get('i', 0)}.wav"
        if not os.path.exists(p):
            meta, takes, _ = read(f"{s.q}/out/{c['src']}.zip"); wav(p, takes[c.get('i', 0)], meta['sr'])
        return p

    def cast(s, j, out):
        start('cast')
        x, sr = gen(input=j['text'], instruct=j['desc'], language='English', seed=j['seed'], max_tokens=int(len(j['text']) * 2 + 60))
        r, e = ears.measure(x, sr, j['text'])
        log(j['id'], f"f0 {r.get('f0')} mos {r.get('mos')} cer {r.get('cer')} {r['dur']}s")
        save(out, {'id': j['id'], 'job': j, 'takes': [r]}, [x], [e], sr)

    def line(s, j, out, phase):
        import judge
        start('drama'); path, ref = s.ref(j['voice'])
        metas, auds, embs, errs = [], [], [], []
        for i, t in enumerate(j['takes']):
            if judge.enough(j, metas): break
            text, prev = t['text'], None
            good = [k for k, m in enumerate(metas) if m['ok']]
            if t.get('prev'): prev = (s.clip(t['prev']), t['prev']['text'])
            elif t.get('push') and good:
                k = max(good, key=lambda k: metas[k]['score']); prev = (wav(W + '/prev.wav', auds[k]), metas[k]['said']); text = t['push']
            elif t.get('more') and good: text = t['more']
            opt = {'max_tokens': int(j['cap'] * FPS), 'text_chunk_size': 700, **t.get('opt', {})}
            body = {'input': text, 'voice_ref': path, 'reference_text': ref['text'], 'seed': t['seed'], 'options': opt}
            if prev: opt['previous_takes'] = json.dumps([{'text': prev[1], 'audio_path': prev[0]}])
            if t.get('also'):
                del body['voice_ref'], body['reference_text']; body['input'] = '<|speaker:0|> ' + text
                opt['multi_reference_cond'] = json.dumps([{'text': '<|speaker:0|> ' + ref['text'], 'audio_path': path},
                                                          {'text': '<|speaker:0|> ' + t['also']['text'], 'audio_path': s.clip(t['also'])}])
            t0 = time.time()
            try: x, sr = gen(**body)
            except Exception as e:
                log('failed', j['id'], i, e); errs.append(str(e)[:200])
                if not alive(): start('drama')
                continue
            wall = time.time() - t0
            a, b, _ = ears.bounds(x, sr, rel=45, floor=-68)
            cut = len(x) / sr > j['cap'] - 0.25 and (len(x) - b) / sr < 0.8
            if b > a: x = x[max(0, a - sr // 10):b + sr // 4]
            r, e = ears.measure(x, sr, j['want'])
            r.update(i=i, said=text, wall=round(wall, 1), cut=bool(cut))
            judge.rate(j, r, e, ref)
            metas.append(r); auds.append(x); embs.append(e)
            log(j['id'], i, f"{r['why'] or 'ok'} s{r['score']:.1f} cer{r.get('cer', 1):.2f} sim{r.get('sim', 0):.2f} mos{r.get('mos', 0):.1f} feel{r.get('feel', 0):+.2f} "
                f"{r['dur']:.1f}/{j['exp']:.1f}s in {wall:.0f}s | {text}" + (f" => {r.get('heard')}" if r.get('cer', 1) > 0.06 else ''))
            s.status(phase=phase, job=j['id'])
        if not metas: raise RuntimeError(f"{j['id']}: no take recorded: {errs[-1:]}")
        save(out, {'id': j['id'], 'w': s.name, 'takes': metas, **({'errs': errs} if errs else {})}, auds, embs)

    def stamp(s):
        try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted([f'{s.kit}/{n}.py' for n in ('batch', 'ears', 'judge', 'studio')]))).hexdigest()
        except OSError: return None

    def peers(s):
        live = {}
        for f in glob.glob(s.q + '/status/*.json'):
            try:
                st = json.load(open(f))
                if time.time() - st['t'] < STALE and st.get('phase') != 'stopped': live[os.path.basename(f)[:-5]] = st
            except (OSError, ValueError, KeyError): pass
        live.setdefault(s.name, {})
        return live

    def phase(s, f):
        m = os.path.getmtime(f)
        if s.jobs.get(f, (0,))[0] != m: s.jobs[f] = (m, json.load(open(f)))
        return s.jobs[f][1]

    def choose(s, last):
        """The next job: earliest phase first, staying with the voice whose reference is loaded."""
        live = s.peers(); names = sorted(live); me = names.index(s.name)
        held = {(p.get('phase'), p.get('job')) for n, p in live.items() if n != s.name}
        for f in sorted(glob.glob(s.q + '/jobs/*.json')):
            ph = os.path.basename(f)[:-5]
            if os.environ.get('STUDIO_CAST') and not ph.startswith('a'): continue
            try: jobs = s.phase(f)
            except (OSError, ValueError): continue
            d = f'{s.q}/out/{ph}'; have = set(os.listdir(d)) if os.path.isdir(d) else set()
            todo = [j for j in jobs if j['id'] + '.zip' not in have and (ph, j['id']) not in held and (ph, j['id']) not in s.failed]
            if not todo: continue
            grp = lambda j: j.get('grp', j.get('voice', j['id']))
            mine = [j for j in todo if zlib.crc32(grp(j).encode()) % len(names) == me]
            same = [j for j in (mine or todo) if last and grp(j) == last]
            if mine: return ph, (same or mine)[0]
            if same: return ph, same[-1]
            size = {}   # nothing of my own: help with the largest group left, from its far end
            for j in todo: size[grp(j)] = size.get(grp(j), 0) + 1
            big = sorted(size, key=lambda g: -size[g]); g = big[me % min(3, len(big))]
            return ph, [j for j in todo if grp(j) == g][-1]
        return None, None

    def run(s):
        st, idle, last, errs = s.stamp(), 0, None, 0
        while not os.path.exists(s.q + '/STOP'):
            now = s.stamp()
            if now and st and now != st: log('kit changed'); return 3
            ph, j = s.choose(last)
            if not j:
                if os.environ.get('STUDIO_CAST'): break
                s.status(phase='idle'); time.sleep(10); idle += 10
                if idle > IDLE: break
                continue
            idle = 0; d = f'{s.q}/out/{ph}'; os.makedirs(d, exist_ok=True); out = f"{d}/{j['id']}.zip"
            s.status(phase=ph, job=j['id'])
            if os.path.exists(out): continue
            try:
                s.cast(j, out) if j.get('kind') == 'cast' else s.line(j, out, ph)
                s.done += 1; last = j.get('grp', j.get('voice')); errs = 0
            except Exception:
                traceback.print_exc(); s.failed.add((ph, j['id'])); errs += 1
                if errs > 4: s.status(phase='error', err=traceback.format_exc()[-800:]); stop(); return 4
        stop(); s.status(phase='stopped')
        return 0


if __name__ == '__main__':
    sys.exit(Studio(*sys.argv[1:4]).run())
