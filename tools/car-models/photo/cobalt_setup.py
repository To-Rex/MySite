# The Cobalt's arches, wheels, mirrors and inside.
import numpy as np
from meshcar import ball
from panels import Panels
from cobalt_fit import SPEC, GROUPS

_c = np.load('cobalt-c.npy')
_p = Panels(SPEC, GROUPS)
reach = lambda x, y: float(_p.height(_c, 'low', x, max(y, 0.3)))
AXLES = (1.31, -1.31)
ARCH = ((1.305, 0.312, 0.392), (-1.29, 0.312, 0.376))
WHEEL = (0.317, 0.19)
TRACK = 1.50
RIM = 0.665
FLOOR = 0.2
PAN = (-1.95, 1.95, 0.27, 0.33, 0.45)
CABIN = (-1.35, 0.75, 0.45, 1.0, 0.60)


def extras(plain, dark):
    out = []
    for s in (1, -1):
        V, N, T = ball((0.62, 1.05, s * 0.935), (0.085, 0.078, 0.115), 0.55)
        out.append(('skin', V, N, np.repeat(plain, len(V), 0), T))
        V, N, T = ball((0.547, 1.052, s * 0.935), (0.016, 0.062, 0.097), 0.5, 8, 4)
        out.append(('trim', V, N, np.repeat(dark, len(V), 0), T))
        V, N, T = ball((0.66, 0.985, s * 0.80), (0.05, 0.028, 0.09), 0.7, 8, 4)
        out.append(('trim', V, N, np.repeat(dark, len(V), 0), T))
    return out
