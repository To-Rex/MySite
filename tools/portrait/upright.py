# The photographs the right way up, and without what the phone wrote beside them (where they were taken, among it).
from PIL import Image, ImageOps
import os
os.makedirs('w',exist_ok=True)
for i in range(1,8):
    im=ImageOps.exif_transpose(Image.open(f'raw/{i}.jpg')).convert('RGB'); assert im.size==(3024,4032),im.size; Image.fromarray(__import__('numpy').array(im)).save(f'w/{i}.png')
