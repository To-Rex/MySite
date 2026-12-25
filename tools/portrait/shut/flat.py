# the shut lids laid out flat, along the ball and up it, as each photograph shows them
from lines import *; from scipy.ndimage import gaussian_filter
import living as LV
PX=6.0 # points a degree: 165 a centimetre on the lid
HFc=tri(F4[FACE]).astype(np.int64); TT=tri(T4[FACE]); SHAPE=G.copy(); SHAPE+=D[NM.index('eyeBlink_L')]+D[NM.index('eyeBlink_R')]; X=SHAPE[:11248]; NR=normals(X,HFc)
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4); un=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.clip(a,1e-9,None)**(1/2.4)-.055)
E0,E1_=LV.FLAT_UP; SPAN={k:LV.FLAT[s] for k,s in enumerate('RL')}
def flat(s):
    """What there is at each place of the picture of eye s: triangle, where in it, place, normal, how the skin at rest looks there."""
    c=np.array(EY[s]['center']); q=X-c; a=np.degrees(np.arctan2(q[:,0],q[:,2])); e=np.degrees(np.arctan2(q[:,1],np.hypot(q[:,0],q[:,2]))); r=np.linalg.norm(q,axis=1); a0,a1=SPAN[s]; W_,H_=int((a1-a0)*PX),int((E1_-E0)*PX); f=HFc[((r[HFc]<5)&(q[HFc][:,:,2]>-.5)).all(1)]; ft=TT[((r[HFc]<5)&(q[HFc][:,:,2]>-.5)).all(1)]
    t,b,cc,_=raster(np.stack([(a-a0)*PX,(E1_-e)*PX],-1),-r,f,W_,H_); on=t>=0; w=np.stack([1-b[on]-cc[on],b[on],cc[on]],-1); g=lambda V:(V[f[t[on]]]*w[...,None]).sum(1); full=lambda v,k:fill(on,v,k)
    pos=full(g(X),3); n=g(NR); n/=np.linalg.norm(n,axis=1,keepdims=True); uv=(UV[ft[t[on]]]*w[...,None]).sum(1); return on,pos,full(n,3),full(uv,2)
def fill(on,v,k): o=np.full(on.shape+(k,),np.nan); o[on]=v; return o
def look(v,s,F_):
    on,pos,n,uv=F_; W,H=SIZE.get(v,(3024,4032)); p=C[f'p{v}']; c=np.array(EY[s]['center']); x0,y0,q,*_=crop(v,s); h,w=on.shape; aa=SPAN[s][0]+(np.arange(w)+.5)/PX; ee=E1_-(np.arange(h)+.5)/PX
    line,wide=[np.interp(aa,LV.SHUT['RL'[s]][0],LV.SHUT['RL'[s]][k]) for k in (1,2)]
    P_=proj(np.nan_to_num(pos.reshape(-1,3)),p,W,H).reshape(h,w,2); at=lambda e:P_[np.clip(((E1_-e)*PX).astype(int),0,h-1),np.arange(w)]
    off=[]
    for k,e in ((0,line),(1,line+wide)): m=at(e+.4*(k==0)); r=np.array(READ[v,s][k],float); o=np.argsort(r[:,0]); X_=r[o,0]/q+x0; Y_=r[o,1]/q+y0; d=np.interp(m[:,0],X_,Y_)-m[:,1]; off.append(gaussian_filter(d,PX*2))
    u=np.clip((ee[:,None]-line)/wide,0,None); top=np.clip((ee[:,None]-line-wide)/np.maximum(42-line-wide,8),0,1); dy=np.where(u<1,off[0]+(off[1]-off[0])*u,off[1]*(1-top)**2*(1+2*top)); P_=P_+np.stack([dy*0,dy],-1)
    im=IM(v); col=np.stack([map_coordinates(im[...,k],[P_[...,1]-.5,P_[...,0]-.5],order=1,mode='nearest') for k in range(3)],-1); r=Ro.from_rotvec(p[:3]).as_matrix(); eye=-r.T@p[3:6]; d=eye-pos; dd=np.linalg.norm(d,axis=-1); cs=(n*d).sum(-1)/dd; return col,cs,dd,(line,line+wide)
_im={}
def IM(v):
    if v not in _im: _im[v]=lin(np.asarray(ImageOps.exif_transpose(Image.open(f'raw/{v}.jpg')).convert('RGB')).astype(np.float32)/255)
    return _im[v]
