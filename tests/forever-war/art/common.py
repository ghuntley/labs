# Shared helpers for the offline asset pipeline.
#   FW_CACHE holds downloads and intermediates (default /tmp/fw/src).
import os, json, struct, zlib, time
from urllib import request

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/forever-war'))
OUT = os.path.join(GAME, 'assets')
CACHE = os.environ.get('FW_CACHE', '/tmp/fw/src')
os.makedirs(CACHE, exist_ok=True)


def get(url, name):
    p = os.path.join(CACHE, name)
    if os.path.exists(p) and os.path.getsize(p) > 0:
        return p
    os.makedirs(os.path.dirname(p), exist_ok=True)
    for i in range(4):
        try:
            d = request.urlopen(request.Request(url, headers={'User-Agent': 'forever-war-art/1.0'}), timeout=180).read()
            break
        except Exception:
            if i == 3:
                raise
            time.sleep(2 * (i + 1))
    with open(p + '.part', 'wb') as f:
        f.write(d)
    os.replace(p + '.part', p)
    return p


def ph_files(asset):
    return json.load(open(get(f'https://api.polyhaven.com/files/{asset}', f'ph/{asset}.json')))


def out(rel):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    return p


class Pack:
    """'FWP1' container: u32 json length, json, 4-aligned blobs. Deflated."""

    def __init__(self):
        self.buf = bytearray()

    def add(self, arr):
        while len(self.buf) % 4:
            self.buf.append(0)
        o = len(self.buf)
        self.buf += arr.tobytes()
        return [o, int(arr.size)]

    def save(self, path, meta):
        j = json.dumps(meta, separators=(',', ':')).encode()
        while len(j) % 4:
            j += b' '
        raw = b'FWP1' + struct.pack('<I', len(j)) + j + bytes(self.buf)
        with open(path, 'wb') as f:
            f.write(zlib.compress(raw, 9))
