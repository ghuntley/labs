"""Panels for the inside of the Hail Mary: a 4x4 atlas of wall modules and a tiling deck.
  python3 cabin.py [preview.jpg]      Order of cells must match PANELS in js/gfx/ship-cabin.js."""
import sys
import numpy as np
from sheets import Sheet, fnoise, ss, rgb

N = 512
W1, W2, W3, G1, G2, DK = '#d9d8d2', '#c9cac6', '#e4e3de', '#8d9298', '#5d6268', '#2c2f33'
BLUE, ORANGE, RED, YEL = '#3d5f8a', '#c8642a', '#b03a2c', '#d4a52a'


def cell(i, col=W1):
    s = Sheet(N, N, 1.6, '#2a2c2f', 0.7, seed=100 + i)
    s.lift(s.sd_rect(4, 4, N - 8, N - 8, 10), 8, 6, col=col, rough=0.42)
    return s


def recess(s, x, y, w, h, r=14, z=4):
    s.lift(s.sd_rect(x, y, w, h, r), -z, 8, 'add', False)


def handle(s, x, y, w=90, col=G2):
    s.lift(s.sd_rect(x - w / 2 - 8, y - 18, w + 16, 36, 10), -10, 5, col='#3a3d42', rough=0.6)
    s.cable([(x - w / 2, y), (x + w / 2, y)], 6, '#b4b8bc', 12, 0.3, 1)


def latch(s, x, y):
    s.lift(s.sd_circ(x, y, 16), -3, 3, col=G1, rough=0.4, metal=0.8); s.lift(s.sd_rect(x - 12, y - 4, 24, 8, 3), 6, 2, col='#c0c4c8', rough=0.3, metal=1)


def plain(i):
    s = cell(i); recess(s, 50, 50, 412, 412, 30, 5); s.screws(4, 4, 504, 504, 24, 6)
    s.text(70, 430, f'HM-{i:02d}-{(i * 37) % 90 + 10}', 14, '#6a6c70'); return s


def split(i):
    s = cell(i, W2); s.H[:] = 0; s.C[:] = rgb('#2a2c2f')
    s.plate(6, 6, 500, 300, W1, 8, 10); s.plate(6, 314, 300, 192, W3, 8, 10); s.plate(314, 314, 192, 192, W2, 8, 10)
    recess(s, 40, 40, 432, 232, 20, 4); s.screws(6, 6, 500, 300, 20, 5, 230); s.screws(6, 314, 300, 192, 18, 5); s.screws(314, 314, 192, 192, 18, 5)
    s.label(350, 390, 120, 'ACCESS', bar=BLUE); s.text(60, 240, 'NO STEP', 16, '#8a3030'); return s


def padded(i):
    s = cell(i, W2); s.lift(s.sd_rect(30, 30, 452, 452, 24), -6, 4); s.quilt(40, 40, 432, 432, 3, 3, '#d8d4c8', 16)
    for x, y in ((184, 184), (328, 184), (184, 328), (328, 328)): s.dome(s.sd_circ(x, y, 7), 3, 7, col='#8a8c90', rough=0.4, metal=0.8)
    return s


def locker(i):
    s = cell(i, W2)
    for k, y in enumerate((24, 262)):
        s.plate(24, y, 464, 226, W3 if k else W1, 6, 14, 6, 4); recess(s, 60, y + 36, 392, 154, 12, 3)
        handle(s, 256, y + 60); s.label(70, y + 150, 150, ['MED KIT 2', 'STOWAGE B'][k], bar=[RED, BLUE][k]); latch(s, 420, y + 160)
        for x in (120, 392): s.lift(s.sd_rect(x - 30, y + 218, 60, 14, 4), 6, 3, col=G1, rough=0.35, metal=0.9)
    return s


def drawers(i):
    s = cell(i, G1)
    for r in range(4):
        for c in range(2):
            x, y = 20 + c * 240, 20 + r * 120; s.plate(x, y, 232, 112, W1 if (r + c) % 3 else W2, 6, 8, 4)
            handle(s, x + 150, y + 56, 70); s.label(x + 16, y + 20, 70, f'{r * 2 + c + 11:02d}-{"ABCDEFGH"[r * 2 + c]}', px=12, bar=[BLUE, ORANGE, '#4a8a5a', YEL][r])
            s.led(x + 30, y + 80, '#50e080' if r != 2 else '#ffb040', 3.5)
    return s


def vent(i):
    s = cell(i); s.plate(60, 70, 392, 300, W2, 3, 16); s.louvres(90, 100, 332, 240, 12, '#b8bab8'); s.screws(60, 70, 392, 300, 15, 5)
    s.label(150, 400, 210, 'ECLSS RETURN AIR', bar=BLUE); s.text(256, 450, 'KEEP CLEAR', 16, '#a03a2c', anchor='mm'); return s


def utility(i):
    s = cell(i, W2); s.plate(50, 60, 412, 250, '#3a3e44', 4, 12, rough=0.5)
    for k, (c, t) in enumerate(((BLUE, 'H2O'), ('#4a8a5a', 'O2'), (YEL, 'N2'), (G1, 'VAC'))):
        x = 110 + k * 97; s.lift(s.sd_circ(x, 150, 34), 6, 4, col='#a8acb0', rough=0.3, metal=1); s.lift(s.sd_circ(x, 150, 26), 8, 3, col=c, rough=0.4, metal=0)
        s.lift(s.sd_circ(x, 150, 14), -10, 3, col='#15161a'); s.text(x, 210, t, 18, '#e0e0e0', anchor='mm'); s.led(x, 250, '#50e080', 4)
    for k in range(3):
        x = 70 + k * 130; s.plate(x, 350, 110, 100, DK, 4, 8); s.lift(s.sd_circ(x + 55, 400, 26), 5, 3, col='#b0a070', rough=0.35, metal=1)
        for a in range(5): s.lift(s.sd_circ(x + 55 + 13 * np.cos(a * 1.257), 400 + 13 * np.sin(a * 1.257), 4), -5, 1, col='#111111')
    return s


def breakers(i):
    s = cell(i, W2); s.plate(30, 30, 452, 452, '#4a4f56', 3, 10, rough=0.5)
    s.text(256, 62, 'POWER DISTRIBUTION', 18, '#e8e8e8', anchor='mm')
    for r in range(4):
        y = 130 + r * 88; s.paint(s.sd_rect(60, y - 38, 392, 2), '#8a8e94')
        for c in range(8):
            x = 82 + c * 50; s.toggle(x, y, RED if (r == 3 and c > 5) else None); s.text(x, y + 32, f'{r + 1}{c + 1}', 11, '#c8c8c8', anchor='mm', bold=False)
            if r == 0: s.led(x + 16, y - 24, '#50e080', 3)
    return s


def controls(i):
    s = cell(i, W2); s.plate(30, 40, 452, 432, '#33373d', 4, 14, rough=0.45)
    s.lift(s.sd_rect(60, 70, 250, 150, 6), -5, 3, col='#0c1a24', rough=0.12, emit=0.15)
    for k in range(6): s.paint(s.sd_rect(80, 90 + k * 20, 60 + (k * 53) % 140, 8), ['#50c0ff', '#60e0a0', '#ffc050'][k % 3], emit=0.9)
    for k in range(2): s.knob(370 + (k % 2) * 60 - 10, 110, 18); s.knob(360 + k * 60, 190, 14)
    for r in range(3):
        for c in range(6): s.button(64 + c * 66, 260 + r * 60, 50, 40, ['#d8d8d0', '#d8d8d0', '#e0a030', '#c8d0d8', '#50b080', '#c04030'][(r * 5 + c * 7) % 6], 0.7 if (r + c) % 4 == 1 else 0)
    return s


def pipes(i):
    s = cell(i, '#6a6e74'); s.lift(s.sd_rect(40, 20, 432, 472, 10), -14, 5, col='#3a3d42', rough=0.6, metal=0.5)
    for k, (x, r, c, m) in enumerate(((100, 26, '#b8bcc0', 1), (170, 16, '#b07048', 1), (225, 20, '#d8d8d0', 0), (290, 12, '#3d5f8a', 0), (325, 12, '#3d5f8a', 0), (400, 34, '#c8c4b8', 0))):
        s.cable([(x, 0), (x, 512)], r, c, 22, 0.35 if m else 0.6, m)
        for y in (110, 400): s.lift(s.sd_rect(x - r - 6, y - 12, 2 * r + 12, 24, 4), 8, 4, col='#50555c', rough=0.4, metal=0.8)
        if not m: s.paint(s.sd_rect(x - r, 240, 2 * r, 20), [RED, YEL, '#4a8a5a'][k % 3])
    sl, X, Y = s.win(366, 20, 434, 492, 0); s.H[sl] += 2 * np.sin(Y / 5)
    s.lift(s.sd_circ(225, 320, 30), 10, 4, col=RED, rough=0.4); s.lift(s.sd_circ(225, 320, 18), -8, 3, col='#3a3d42'); s.lift(s.sd_rect(197, 315, 56, 10), 8, 2, col=RED)
    return s


def cables(i):
    s = cell(i, W2); s.lift(s.sd_rect(30, 30, 452, 452, 12), -14, 5, col='#34373c', rough=0.6, metal=0.4)
    r = s.r
    for k in range(16):
        x0 = 70 + k * 24; x1 = 256 + (x0 - 256) * 0.6; t = np.linspace(0, 1, 16); xs = x0 + (x1 - x0) * np.sin(t * 3.1416) ** 2 + 3 * np.sin(t * 9 + k)
        s.cable(list(zip(xs, t * 470 + 20)), r.uniform(5, 10), ['#1c1d20', '#2c3036', '#b8b8b0', '#3a3e44', '#2c4a7a', '#a8a8a0', '#8a4a30', '#1c1d20'][k % 8], 10 + k % 3 * 3)
    for y in (150, 360): s.lift(s.sd_rect(60, y, 392, 16, 4), 22, 4, 'max', col='#c8c8c0', rough=0.8)
    s.lift(s.sd_rect(150, 220, 210, 90, 8), 30, 5, 'set', col='#8d9298', rough=0.45, metal=0.6); s.label(180, 250, 150, 'BUS A / B', bar=YEL); return s


def hatch(i):
    s = cell(i); s.lift(s.sd_circ(256, 256, 200), -6, 6, col='#2a2c2f'); s.lift(s.sd_circ(256, 256, 190), 12, 10, col=W2, rough=0.4)
    s.lift(s.sd_circ(256, 256, 130), -5, 8)
    for a in range(12): s.screw(256 + 165 * np.cos(a * 0.5236), 256 + 165 * np.sin(a * 0.5236), 7)
    handle(s, 256, 256, 140); s.text(256, 180, 'ROTATE 90°', 18, '#50545a', anchor='mm'); s.text(256, 335, 'SERVICE', 18, '#50545a', anchor='mm')
    s.screws(4, 4, 504, 504, 26, 6); return s


def soft(i):
    s = cell(i, '#b8b4a8'); s.lift(s.sd_rect(20, 20, 472, 472, 40), 18, 60, col='#dcd8cc', rough=0.92)
    sl, X, Y = s.win(0, 0, N, N, 0); s.H[sl] += 4 * fnoise((N, N), 90, 7) * ss(20, 120, np.minimum(np.minimum(X, N - X), np.minimum(Y, N - Y)))
    s.groove(s.sd_rect(60, 60, 392, 392, 30, 6), 3, 3); s.paint(s.sd_line([(90, 256), (420, 256)], 3), '#55585c'); s.lift(s.sd_rect(400, 246, 30, 20, 4), 6, 2, col='#a0a4a8', metal=1, rough=0.3)
    for x in (150, 360): s.lift(s.sd_rect(x - 16, 20, 32, 472, 3), 4, 3, col='#8a8478', rough=0.9); s.lift(s.sd_rect(x - 22, 330, 44, 50, 6), 6, 3, col='#30343a', rough=0.4)
    s.label(190, 120, 130, 'CTB 07', px=16); return s


def ribbed(i):
    s = cell(i, W2)
    for k in range(7): s.lift(s.sd_rect(50, 50 + k * 62, 412, 36, 16), 7, 12)
    s.screws(4, 4, 504, 504, 24, 6); return s


def marked(i):
    s = cell(i); recess(s, 50, 130, 412, 330, 24, 4); s.paint(s.sd_rect(4, 60, 504, 40), BLUE, 0.45)
    s.text(60, 80, 'DECK  ·  SECTION 4', 20, '#f0f0f0', anchor='lm'); s.hazard(70, 400, 372, 30)
    s.lift(s.sd_poly([(256, 170), (330, 300), (182, 300)]), 0.5, 1, col=YEL); s.text(256, 255, '!', 70, '#1a1a1a', anchor='mm')
    s.text(256, 340, 'CAUTION  HIGH VOLTAGE', 18, '#303030', anchor='mm'); s.screws(4, 4, 504, 504, 24, 6); return s


def gauges(i):
    s = cell(i, W2); s.plate(40, 50, 432, 220, '#c0c4c8', 4, 12, rough=0.35, metal=0.8)
    for k in range(3):
        x = 120 + k * 136; s.lift(s.sd_circ(x, 150, 56), 8, 5, col=DK, rough=0.4, metal=0.5); s.lift(s.sd_circ(x, 150, 46), -6, 2, col='#ecebe4', rough=0.15, metal=0)
        for a in np.linspace(2.4, 7.0, 11): s.paint(s.sd_line([(x + 36 * np.cos(a), 150 + 36 * np.sin(a)), (x + 43 * np.cos(a), 150 + 43 * np.sin(a))], 1.2), '#222222')
        a = 3.5 + k; s.paint(s.sd_line([(x, 150), (x + 36 * np.cos(a), 150 + 36 * np.sin(a))], 2), RED); s.text(x, 240, ['CABIN', 'O2 PP', 'COOLANT'][k], 14, '#222222', anchor='mm')
    s.grille(60, 310, 392, 150, 14); return s


CELLS = [plain, split, padded, locker, drawers, vent, utility, breakers, controls, pipes, cables, hatch, soft, ribbed, marked, gauges]


def deck():
    """Two by two metres of bolted floor plates."""
    n = 1024; s = Sheet(n, n, 2.0, '#1c1d20', 0.8, seed=5, wrap=True)
    for i in range(2):
        for j in range(2):
            x, y = i * 512 + 4, j * 512 + 4; c = ['#5c6066', '#565a60', '#60646a', '#585c62'][i * 2 + j]
            s.lift(s.sd_rect(x, y, 504, 504, 8), 8, 5, col=c, rough=0.62, metal=0.15)
            sl, X, Y = s.win(x + 40, y + 40, x + 464, y + 464, 0)
            if (i + j) % 2 == 0:  # anti-slip studs
                u, v = (X % 24) - 12, (Y % 24) - 12; s.H[sl] += 1.6 * ss(7, 3, np.hypot(u, v)); s.R[sl] = 0.75; s.M[sl] = 0; s.C[sl] *= 0.8
            else:
                g = ss(0.93, 1, np.sin(Y / 12.0)); s.H[sl] -= 2.0 * g; s.C[sl] *= (1 - 0.12 * g)[..., None]
            s.screws(x, y, 504, 504, 20, 7, 230)
            if i == j: s.lift(s.sd_rect(x + 200, y + 236, 104, 32, 12), -6, 4, col='#2a2c30'); s.cable([(x + 215, y + 252), (x + 290, y + 252)], 5, '#a0a4a8', 6, 0.3, 1)
    s.grain(0.05, 0.1, 0.2, 200); s.wear(0.6, 0.6)
    sc = ss(0.2, 0.8, fnoise((n, n), 150, 9)); s.R -= sc * 0.1; s.C *= (1 + sc * 0.05)[..., None]
    return s


if __name__ == '__main__':
    A = Sheet(N * 4, N * 4, 1.6, seed=3)
    for i, f in enumerate(CELLS):
        c = f(i); c.grain(0.015, 0.06, 0.04, 120); c.wear(0.35, 0.35); A.paste(c, (i % 4) * N, (i // 4) * N)
    A.save('cabin', 40, preview=sys.argv[1] if len(sys.argv) > 1 else None)
    deck().save('flooring', 14, preview=sys.argv[1].replace('.', '2.') if len(sys.argv) > 1 else None)
