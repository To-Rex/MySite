# The BYD's arches, wheels, mirrors, rails and inside.
import numpy as np
from panels import Panels
from byd_fit import SPEC, GROUPS
from meshcar import ball

_c = np.load('byd-c.npy')
_p = Panels(SPEC, GROUPS)
reach = lambda x, y: float(_p.height(_c, 'low', x, max(y, 0.35)))
AXLES = (1.3825, -1.3825)
ARCH = ((1.3825, 0.355, 0.43), (-1.3825, 0.355, 0.43))
WHEEL = (0.355, 0.235)
TRACK = 1.58
RIM = 0.665
FLOOR = 0.23
PAN = (-1.95, 1.95, 0.27, 0.35, 0.45)
CABIN = (-1.75, 0.8, 0.55, 1.14, 0.62)


def rail(z, seg=10, r=0.014):
    """A roof rail: a thin bar that follows the roof and comes down to it at both ends."""
    V = []
    N = []
    T = []
    X = np.linspace(-1.58, 0.21, seg + 1)
    for i, x in enumerate(X):
        w = z * (1 - 0.06 * ((x + 0.6) / 0.9) ** 2)
        y = float(_p.height(_c, 'roof', x, w)) + 0.018 * min(1, 3 * min(i, seg - i) / seg)
        for a in np.arange(6) / 5 * 2 * np.pi:
            n = (0, np.sin(a), np.cos(a))
            V.append((x, y + n[1] * r * 1.2, w * 1.0 + n[2] * r))
            N.append(n)
    for i in range(seg):
        for j in range(5):
            a = i * 6 + j
            b = a + 6
            T += [[a, b, a + 1], [a + 1, b, b + 1]]
    return np.array(V), np.array(N, float), np.array(T, np.int64)


def extras(plain, dark):
    out = []
    steel = np.array([[932 / 1024, (780 + 20) / 1024]])
    for s in (1, -1):
        V, N, T = ball((0.68, 1.19, s * 1.01), (0.10, 0.082, 0.118), 0.6)
        out.append(('skin', V, N, np.repeat(plain, len(V), 0), T))
        V, N, T = ball((0.585, 1.195, s * 1.01), (0.016, 0.066, 0.098), 0.5, 8, 4)
        out.append(('trim', V, N, np.repeat(dark, len(V), 0), T))
        V, N, T = ball((0.72, 1.105, s * 0.90), (0.055, 0.03, 0.10), 0.7, 8, 4)
        out.append(('trim', V, N, np.repeat(dark, len(V), 0), T))
        V, N, T = rail(0.60)
        out.append(('skin', V * [1, 1, s], N * [1, 1, s], np.repeat(steel, len(V), 0), T))
    return out
