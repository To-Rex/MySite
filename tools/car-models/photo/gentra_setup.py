# The Gentra's arches, wheels, mirrors and inside.
import numpy as np
from panels import Panels
from gentra_fit import SPEC, GROUPS
from meshcar import ball

_c = np.load('gentra-c.npy')
_p = Panels(SPEC, GROUPS)
reach = lambda x, y: float(_p.height(_c, 'low', x, max(y, 0.3)))
AXLES = (1.30, -1.30)
ARCH = ((1.305, 0.275, 0.388), (-1.30, 0.275, 0.366))
WHEEL = (0.30, 0.19)
TRACK = 1.50
RIM = 0.665
FLOOR = 0.2
PAN = (-1.95, 1.95, 0.26, 0.32, 0.45)
CABIN = (-1.35, 0.72, 0.45, 0.96, 0.58)


def extras(plain, dark):
    out = []
    for s in (1, -1):
        V, N, T = ball((0.63, 1.02, s * 0.925), (0.085, 0.078, 0.112), 0.55)
        out.append(('skin', V, N, np.repeat(plain, len(V), 0), T))
        V, N, T = ball((0.557, 1.022, s * 0.925), (0.016, 0.062, 0.094), 0.5, 8, 4)
        out.append(('trim', V, N, np.repeat(dark, len(V), 0), T))
        V, N, T = ball((0.67, 0.955, s * 0.79), (0.05, 0.028, 0.09), 0.7, 8, 4)
        out.append(('trim', V, N, np.repeat(dark, len(V), 0), T))
    return out
