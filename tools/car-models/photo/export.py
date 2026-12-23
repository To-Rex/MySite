# Writes a finished car as the raw GLB process.mjs reads.
from pathlib import Path
from meshcar import assemble
from bake import glb

RAW = str(Path(__file__).resolve().parent.parent / 'raw') + '/'


def export(car, images, tall=1):
    parts, _ = assemble(car)
    parts = [(r, V, N, U * [1, tall], T) for r, V, N, U, T in parts]
    M = {
        'skin': dict(color=0, mask=1),
        'lamp_front': dict(color=0),
        'lamp_rear': dict(color=0),
        'rim': dict(color=0),
        'tyre': dict(factor=[0.035, 0.035, 0.037, 1], rough=0.9),
        'glass': dict(factor=[0.05, 0.06, 0.07, 1]),
        'trim': dict(factor=[0.02, 0.02, 0.021, 1], rough=0.8),
        'cabin': dict(factor=[0.02, 0.02, 0.02, 1]),
    }
    count = {}
    for p in parts:
        count[p[0]] = count.get(p[0], 0) + len(p[4])
    glb(RAW + car + '.glb', [(role, {'name': role, **M[role]}, V, N, U, T) for role, V, N, U, T in parts], images)
    print(car, count, 'body', sum(n for r, n in count.items() if r not in ('rim', 'tyre')))
