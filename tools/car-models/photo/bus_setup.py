# The bus's arches, wheels, mirrors and what stands on its roof.
import numpy as np
from meshcar import ball, box

REAR, FRONT, HALF, ROOF, LOW = -6.58, 5.62, 1.275, 3.10, 0.33
reach = lambda x, y: HALF - 0.005
AXLES = (3.05, -3.05)
ARCH = ((3.05, 0.46, 0.60), (-3.05, 0.46, 0.60))
WHEEL = (0.48, 0.32)
TRACK = 2.16
RIM = 0.665
FLOOR = 0.30
SIZE = 2048
PAN = (-6.2, 5.3, 0.36, 0.5, 0.55)
CABIN = (-6.2, 5.2, 0.55, 0.9, 0.7)


def extras(plain, dark):
    out = []
    for x0, x1 in ((-4.36, -2.10), (1.46, 3.66)):
        V, N, T = box(x0, x1, ROOF - 0.02, ROOF + 0.14, 0.82)
        out.append(('skin', V, N, np.repeat(plain, len(V), 0), T))
    for s in (1, -1):
        V, N, T = ball((5.93, 2.12, s * 1.22), (0.07, 0.24, 0.13), 0.6, 8, 5)
        out.append(('trim', V, N, np.repeat(dark, len(V), 0), T))
        V, N, T = ball((5.72, 2.42, s * 1.22), (0.27, 0.045, 0.05), 0.7, 8, 4)
        out.append(('trim', V, N, np.repeat(dark, len(V), 0), T))
    return out
