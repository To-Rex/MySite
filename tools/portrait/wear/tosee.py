import numpy as np,json,os
D='see/'; os.makedirs(D,exist_ok=True)
def mesh(name,V,F,uv=None,nor=None,col=None,**kw):
    np.asarray(V,'<f4').tofile(D+name+'.p'); np.asarray(F,'<u4').tofile(D+name+'.i'); m=dict(pos=name+'.p',idx=name+'.i',**kw)
    if uv is not None: np.asarray(uv,'<f4').tofile(D+name+'.u'); m['uv']=name+'.u'
    if nor is not None: np.asarray(nor,'<f4').tofile(D+name+'.n'); m['nor']=name+'.n'
    if col is not None: np.asarray(col,'<f4').tofile(D+name+'.c'); m['col']=name+'.c'
    return m
WHOLE=[dict(**{'from':[330*np.sin(a),-60,330*np.cos(a)]},at=[0,-74,0],fov=33) for a in (0,.8,np.pi/2,np.pi)]
def show(out,meshes,views=WHOLE,w=520,h=940,**kw):
    json.dump(dict(w=w,h=h,views=views,meshes=meshes,**kw),open(D+'scene.json','w')); os.system(f'node view.mjs see/v.jpg see/scene.json'); from PIL import Image; f=[D+f'v-{i}.jpg' for i in range(len(views))] if len(views)>1 else [D+'v.jpg']; I=[Image.open(x) for x in f]; W=Image.new('RGB',(w*len(I),h)); [W.paste(i,(w*k,0)) for k,i in enumerate(I)]; W.save(out)
