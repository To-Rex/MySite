# The person cut out of each photograph, for the outlines.
import sys,numpy as np
from PIL import Image
from rembg import remove,new_session
s=new_session('isnet-general-use')
for i in range(1,8):
    im=Image.open(f'w/{i}.png').resize((1512,2016),Image.LANCZOS); m=np.array(remove(im,session=s,only_mask=True)); Image.fromarray(m).save(f'w/mask{i}.png')
ms=[Image.open(f'w/mask{i}.png').resize((378,504)) for i in range(1,8)]; S=Image.new('L',(378*7,504)); [S.paste(m,(378*k,0)) for k,m in enumerate(ms)]; S.save('w/masks.png')
