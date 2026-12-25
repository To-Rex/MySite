# the same spots of skin in the head as camera.py drew it and in the photograph, no further apart than so many points (argument)
import cv2, numpy as np, sys
from PIL import Image, ImageOps
cl=cv2.createCLAHE(3.,(16,16))
for v in range(36,43):
    a=cv2.cvtColor(np.array(Image.open(f'w/r{v}.png')),cv2.COLOR_RGB2GRAY); h,w=a.shape; b=cv2.cvtColor(np.array(ImageOps.exif_transpose(Image.open(f'raw/{v}.jpg')).convert('RGB').resize((w,h),Image.LANCZOS)),cv2.COLOR_RGB2GRAY)
    m=cv2.erode((a>0).astype(np.uint8)*255,np.ones((15,15))); s=cv2.SIFT_create(40000,contrastThreshold=.008,edgeThreshold=14); ka,da=s.detectAndCompute(cl.apply(a),m); kb,db=s.detectAndCompute(cl.apply(b),cv2.dilate(m,np.ones((121,121))))
    pa=np.float32([k.pt for k in ka]); pb=np.float32([k.pt for k in kb]); R=float(sys.argv[1]); out=[]
    # each spot against those within reach of it only
    order=np.argsort(pb[:,0]); xs=pb[order,0]
    for i in range(len(pa)):
        l,r=np.searchsorted(xs,[pa[i,0]-R,pa[i,0]+R]); j=order[l:r]; j=j[np.abs(pb[j,1]-pa[i,1])<R]
        if len(j)<2: continue
        d=np.linalg.norm(db[j]-da[i],axis=1); o=np.argsort(d); far=np.hypot(*(pb[j]-pb[j[o[0]]]).T)>4; d2=d[far].min() if far.any() else 1e9
        if d[o[0]]<.86*d2: out.append((*pa[i],*pb[j[o[0]]],d[o[0]]/d2))
    np.save(f'w/m{v}.npy',np.array(out)); print(v,len(pa),len(pb),'matched',len(out),flush=True)
