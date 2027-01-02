"""Prepares the studio queue: kit, settings and measured reference clips.
   EAR=/tmp/st/m python setup.py WORKDIR path/to/audiocpp_server"""
import glob, json, os, shutil, sys, tarfile
import soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, f'{HERE}/studio']
import finish as F, ear

W, server = sys.argv[1:3]; Q = f'{W}/queue'
for d in ('kit', 'refs', 'jobs', 'out', 'status'): os.makedirs(f'{Q}/{d}', exist_ok=True)
for f in glob.glob(f'{HERE}/studio/*.py') + [f'{HERE}/studio/run.sh']: shutil.copy(f, f'{Q}/kit/')
shutil.copy(server, f'{Q}/kit/d3srv')
json.dump(dict(lanes=20, cap=1024, refill=4, temp=1.0, top_p=0.9, top_k=4097, tk=30, rounds=4, idle=3600, batch=500), open(f'{Q}/cfg.json', 'w'))

V = json.load(open(f'{HERE}/voices.json'))['voices']; R = {}; os.makedirs(f'{W}/refs', exist_ok=True)
with tarfile.open(f'{Q}/refs/refs.tar', 'w') as t:
    for i, v in V.items():
        a, sr = sf.read(f'{W}/design/out/{i}.wav', dtype='float32'); x = F.limit(F.norm(F.trim(F.rs(a, sr)), -20))
        p = f'{W}/refs/{i}.flac'; sf.write(p, x, F.SR, subtype='PCM_16'); t.add(p, f'{i}.flac')
        y = ear.to16(x, F.SR)
        R[i] = dict(text=v['text'], f0=ear.pitch(y)[0], vp=[round(float(q), 3) for q in ear.voiceprint(y)], **v['judge'])
json.dump(R, open(f'{Q}/refs/refs.json', 'w'))
print(len(R), 'voices ready in', Q)
