# Encodes mono speech as bare Opus packets, each led by its length in two bytes.
# The game decodes them with its own libopus build, so every browser plays them alike.
import struct, subprocess

def packets(ogg):
    i, cur = 0, b''
    while i < len(ogg):
        assert ogg[i:i + 4] == b'OggS'
        n = ogg[i + 26]; lace = ogg[i + 27:i + 27 + n]; i += 27 + n
        for l in lace:
            cur += ogg[i:i + l]; i += l
            if l < 255: yield cur; cur = b''

def frames(ogg):
    p = list(packets(ogg)); assert p[0][:8] == b'OpusHead'
    return b''.join(struct.pack('<H', len(x)) + x for x in p[2:])

def encode(src, kbps, raw=None):
    inp = ['-f', 'f32le', '-ar', str(raw), '-ac', '1', '-i', '-'] if raw else ['-i', '-']
    r = subprocess.run(['ffmpeg', '-v', 'error', *inp, '-ac', '1', '-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'on', '-application', 'audio',
                        '-frame_duration', '40', '-compression_level', '10', '-map_metadata', '-1', '-fflags', '+bitexact', '-f', 'ogg', '-'], input=src, capture_output=True, check=True)
    return frames(r.stdout)
