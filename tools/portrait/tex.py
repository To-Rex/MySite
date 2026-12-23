# Lays the photographs on the fitted head: every texel looked up in every photograph that sees it.
import sys
from fit import *
from scipy.ndimage import map_coordinates, gaussian_filter, binary_erosion, distance_transform_edt
def atlas_uv():
    """The head's own layout: the face in the unit square; the back of the head in a square of its own."""
    t=tri(T4[:11144]); u=UV[t].copy(); nf=tri(F4[FACE]).shape[0]; return t,u
class Texels:
    """Where every texel of a square picture lies on the head."""
    def __init__(s,tris,uvtri,S):
        s.S=S; P=uvtri.reshape(-1,2)*S; P=np.stack([P[:,0],S-P[:,1]],-1); I=np.arange(len(P)).reshape(-1,3); s.t,b,c,_=raster(P.astype(float),np.zeros(len(P)),I,S,S); s.on=s.t>=0; s.tri=tris[s.t[s.on]]; s.b=np.stack([1-b[s.on]-c[s.on],b[s.on],c[s.on]],-1)
    def at(s,V): return (V[s.tri]*s.b[...,None]).sum(1)
def seen(X,v,ps,k=.5):
    p,z=proj(torch.tensor(X,dtype=torch.float32),ps[v]); w,h=int(W*k),int(H*k); t,b,c,d=raster(p.numpy().astype(float)*k,z.numpy().astype(float),T,w,h); return d
IM={}
def photo(v):
    if v not in IM: IM[v]=(np.array(Image.open(f'w/{v}.png')).astype(np.float32)/255)**2.2
    return IM[v]
def sample(v,p): return np.stack([map_coordinates(photo(v)[...,c],[p[:,1]-.5,p[:,0]-.5],order=1,mode='nearest') for c in range(3)],-1)
OFF={}
def shift(v,pt):
    """Where it really is in the photograph: what align.py measured."""
    if v not in OFF: return pt
    o=OFF[v]; i=[pt[:,1]/8-.5,pt[:,0]/8-.5]; return pt+np.stack([map_coordinates(o[...,c],i,order=1,mode='nearest') for c in (0,1)],-1)
def look(tx,X,v,ps,clear=5):
    """Colour, how squarely it is seen (0 if it is not)."""
    q=tx.at(X); n=tx.at(normals(X,T)); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    pt,z=proj(torch.tensor(q,dtype=torch.float32),ps[v]); pt,z=pt.numpy(),z.numpy(); R=rodr(ps[v][:3]).numpy(); eye=-R.T@ps[v][3:6].numpy(); d=eye-q; d/=np.linalg.norm(d,axis=1,keepdims=True); f=(n*d).sum(1)
    from scipy.ndimage import minimum_filter
    D=seen(X,v,ps); i=np.clip((pt*.5).astype(int),0,[D.shape[1]-1,D.shape[0]-1]); vis=(z<D[i[:,1],i[:,0]]+.12)&(z<minimum_filter(D,2*clear+1)[i[:,1],i[:,0]]+.4)&(pt>12).all(1)&(pt[:,0]<W-12)&(pt[:,1]<H-12)
    m=np.full((H//2,W//2),255,np.uint8) if v in (4,18,20,21,22) else minimum_filter(np.array(Image.open(f'w/mask{v}.png')),5); pt=shift(v,pt); j=np.clip((pt*.5).astype(int),0,[m.shape[1]-1,m.shape[0]-1]); inside=m[j[:,1],j[:,0]]>200
    return sample(v,pt),np.where(vis&inside,np.clip(f,0,1),0),n
def render(X,t3,u3,img,R,c,scale,WW,HH,light=False):
    V=(X-np.array(c))@R.T; P=np.stack([WW/2+V[:,0]*scale,HH/2-V[:,1]*scale],-1); t,b,cc,_=raster(P,-V[:,2],T,WW,HH); on=t>=0; w=np.stack([1-b[on]-cc[on],b[on],cc[on]],-1); u=(u3[t[on]]*w[...,None]).sum(1); S=img.shape[0]
    y=S-u[:,1]*S-.5; x=u[:,0]*S-.5; col=np.stack([map_coordinates(img[...,k],[y,x],order=1,mode='nearest') for k in range(3)],-1); o=np.full((HH,WW,3),.02); o[on]=col; return (np.clip(o,0,1)**(1/2.2)*255).astype(np.uint8)
def yaw(a,e=0): a,e=np.radians([a,e]); r=np.array([np.cos(a),0,-np.sin(a)]); n=np.array([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)]); return np.stack([r,np.cross(n,r),n])
