# The photographs the right way up, and without what the phone wrote beside them (where they were taken, among it).
from PIL import Image, ImageOps
import numpy as np, os
os.makedirs('w',exist_ok=True)
for i in range(1,24):
    im=ImageOps.exif_transpose(Image.open(f'raw/{i}.jpg')).convert('RGB')
    if im.size[0]>im.size[1]: im=im.rotate(90,expand=True)  # one is taken with the phone on its side
    if i<8: assert im.size==(3024,4032),im.size
    else: im=im.resize((3024,4032),Image.LANCZOS)
    Image.fromarray(np.array(im)).save(f'w/{i}.png',compress_level=1)
