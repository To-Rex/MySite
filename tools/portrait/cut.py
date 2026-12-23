# The person cut out of each photograph, for the outlines.
import sys,numpy as np
from PIL import Image
from rembg import remove,new_session
s=new_session('isnet-general-use')
for i in range(1,24):
    im=Image.open(f'w/{i}.png').resize((1512,2016),Image.LANCZOS); m=np.array(remove(im,session=s,only_mask=True)); Image.fromarray(m).save(f'w/mask{i}.png')
