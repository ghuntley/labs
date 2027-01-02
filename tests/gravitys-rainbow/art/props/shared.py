"""Shared runtime textures: tileable noise for flames, custard and shimmer."""
from core import *
def main():
    n = 256; y, x = np.mgrid[0:n, 0:n] / n
    def wor(k, seed):
        R = np.random.default_rng(seed); pts = (np.stack(np.meshgrid(range(k), range(k)), -1).reshape(-1, 2) + R.random((k * k, 2))) / k
        d = np.full((n, n), 9.0)
        for px, py in pts:
            dx = np.abs(x - px); dx = np.minimum(dx, 1 - dx); dy = np.abs(y - py); dy = np.minimum(dy, 1 - dy); d = np.minimum(d, np.hypot(dx, dy) * k)
        return np.clip(d, 0, 1)
    im = np.dstack([tnoise(n, 4, 1, 5), tnoise(n, 8, 2, 4), wor(8, 3)])
    save_img(im.astype(np.float32), f'{OUT}/noise.webp', q=90)
if __name__ == '__main__': main()
