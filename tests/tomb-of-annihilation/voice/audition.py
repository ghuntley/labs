"""Records casting auditions with Qwen3-TTS VoiceDesign. audition.py QUEUE WORKER"""
import glob, io, json, os, random, subprocess, sys, time, urllib.request
import numpy as np, soundfile as sf
import listen as L
Q, ME = sys.argv[1], sys.argv[2]; H = os.environ.get('STUDIO', '/tmp/studio'); W = H + '/w'
def jobs():
    have = set(os.listdir(f'{Q}/castout')); out = []
    for f in sorted(glob.glob(f'{Q}/cast/*.json')):
        try: out += [j for j in json.load(open(f)) if j['id'] + '.json' not in have]
        except Exception: pass
    return out
if not jobs() or os.path.exists(f'{Q}/CASTDONE'): sys.exit(0)
json.dump({'host': '127.0.0.1', 'port': 8093, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False,
           'models': [{'id': 'm', 'family': 'qwen3_tts', 'path': f'{H}/m/qwen.gguf', 'task': 'vdes', 'mode': 'offline'}]}, open(f'{W}/c.json', 'w'))
srv = subprocess.Popen([f'{H}/acpp/audiocpp_server', '--config', f'{W}/c.json', '--no-ui'], stdout=open(f'{W}/c.log', 'a'), stderr=subprocess.STDOUT)
U = 'http://127.0.0.1:8093'
for _ in range(300):
    try: urllib.request.urlopen(U + '/health', timeout=2); break
    except Exception: time.sleep(1)
fails = 0
try:
    while not os.path.exists(f'{Q}/CASTDONE') and not os.path.exists(f'{Q}/STOP') and fails < 6:
        todo = jobs()
        if not todo: break
        j = random.choice(todo[:6])
        json.dump({'t': int(time.time()), 'phase': 'cast', 'job': j['id'], 'left': len(todo)}, open(f'{Q}/status/{ME}.json', 'w'))
        try:
            body = {'model': 'm', 'response_format': 'wav', 'input': j['text'], 'instruct': j['design'], 'language': 'English', 'seed': j['seed'], 'max_tokens': 300}
            r = urllib.request.Request(U + '/v1/audio/speech', json.dumps(body).encode(), {'Content-Type': 'application/json'})
            a, sr = sf.read(io.BytesIO(urllib.request.urlopen(r, timeout=600).read()), dtype='float32')
            if a.ndim > 1: a = a.mean(1)
            o = L.listen(L.to16(a, sr), [j['text']], keep=True, cast=True); o['text'] = j['text']
            b = io.BytesIO(); sf.write(b, a, sr, format='FLAC')
            open(f"{Q}/castout/{j['id']}.flac", 'wb').write(b.getvalue()); open(f"{Q}/castout/{j['id']}.json", 'w').write(json.dumps(o))
            print(j['id'], o['f0'], o['mos'], o.get('age'), flush=True)
        except Exception as e:
            print('fail', j['id'], e, flush=True); fails += 1
finally:
    srv.kill()
