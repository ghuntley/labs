"""CC0 simulation sources the flipbook pipeline can read, and their downloader.
    python3 sources.py [workdir] [name ...]
"""
import os, re, subprocess, sys, zipfile, shutil, glob

JANGA = {
    'campfire': ('Small Camp Fire', '9xx9icyomy2txv7/SmallCampfireVDB.zip'),
    'fire': ('Simple Fire', 'j9yvua10nfvhkvu/Fire_01.rar'),
    'ground': ('Ground Explosion', 'vm64xg0vta64qgl/GroundExplosionVDB.zip'),
    'gas': ('Gasoline Explosion', 'r8dmk4hr8ea0gmm/Gasoline_Explosion_01.rar'),
    'midair': ('Mid-Air Explosion', 'uwmxisgj9xagrdh/Midair_Explosion_01.rar'),
    'chimney': ('Industrial Chimney Smoke', '1luvuum7gf4urxt/IndustrialChimneySmokeVDB.zip'),
    'clouds': ('Cloud Pack', '879onggscuon7ew/CloudPackVDB.zip'),
}
JANGA_URL = 'https://jangafx.com/software/embergen/download/free-vdb-animations'
UNITY_URL = 'https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks'
UA = ['-A', 'Mozilla/5.0 (X11; Linux x86_64)']


def curl(url, dst):
    subprocess.run(['curl', '-sSfL', '--retry', '4', '-C', '-', *UA, '-o', dst + '.part', url], check=True)
    os.replace(dst + '.part', dst)


def unpack(a, d):
    os.makedirs(d, exist_ok=True)
    if a.endswith('.zip'):
        zipfile.ZipFile(a).extractall(d)
    else:
        for tool, args in (('bsdtar', ['-xf', a, '-C', d]), ('unrar', ['x', '-o+', a, d + '/']), ('7zz', ['x', '-y', '-o' + d, a]), ('7z', ['x', '-y', '-o' + d, a])):
            if shutil.which(tool) and subprocess.run([tool, *args], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0:
                return
        sys.exit(f'cannot unpack {a}: install 7zip or unrar')


def num(f):
    m = re.findall(r'(\d+)\.\w+$', f)
    return int(m[0]) if m else 0


def vdb(src, name):
    """Sorted .vdb frames of one JangaFX set."""
    d = os.path.join(src, name)
    if not os.path.exists(d + '/.ok'):
        _, path = JANGA[name]
        a = os.path.join(src, path.split('/')[1])
        os.makedirs(src, exist_ok=True)
        if not os.path.exists(a):
            page = subprocess.run(['curl', '-sSL', *UA, f'https://www.mediafire.com/file/{path}/file'], capture_output=True, text=True).stdout
            m = re.search(r'https?://download[^"]+', page)
            if not m:
                sys.exit(f'download {path} by hand from {JANGA_URL} into {src}')
            curl(m.group(0), a)
        unpack(a, d)
        open(d + '/.ok', 'w').close()
    return sorted(glob.glob(d + '/**/*.vdb', recursive=True), key=lambda f: (num(f), f))


def unity(src, name):
    """Sorted .exr frames of one Unity Labs sequence."""
    d = os.path.join(src, name)
    if not os.path.exists(d + '/.ok'):
        os.makedirs(src, exist_ok=True)
        a = d + '.zip'
        if not os.path.exists(a):
            curl(f'https://unity3d.com/files/labs/downloads/vfx/assets01/{name}/{name}-sequence-exr.zip', a)
        unpack(a, d)
        open(d + '/.ok', 'w').close()
    return sorted(glob.glob(d + '/**/*.exr', recursive=True), key=num)


def credit(name):
    if name in JANGA:
        return {'title': JANGA[name][0], 'author': 'JangaFX', 'licence': 'CC0-1.0', 'url': JANGA_URL}
    if name == 'own':
        return {'title': 'book-kit fluid solver', 'author': 'book-kit', 'licence': 'original', 'url': ''}
    return {'title': name, 'author': 'Unity Labs Paris', 'licence': 'CC0-1.0', 'url': UNITY_URL}


if __name__ == '__main__':
    src = os.path.join(sys.argv[1] if len(sys.argv) > 1 else '/tmp/kit/work/fx', 'src')
    for n in sys.argv[2:]:
        f = vdb(src, n) if n in JANGA else unity(src, n)
        print(n, len(f), f[0] if f else '', flush=True)
