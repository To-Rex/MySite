# A quick look at a mesh: from any side, with light, without anything else.
import numpy as np
from PIL import Image, ImageDraw
def vn(P,F):
    n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); N=np.zeros_like(P); [np.add.at(N,F[:,k],n) for k in range(3)]; return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
def tri(Q): return np.concatenate([Q[:,[0,1,2]],Q[:,[0,2,3]]])
def shot(P,F,view,cm,at,size=(700,900),up=(0,1,0),value=None,marks=(),N=None,light=(.5,.7,.6)):
    """Orthographic, `cm` across. value: a colour for each corner."""
    d=np.array(view,float); d/=np.linalg.norm(d); r=np.cross(up,d); r/=np.linalg.norm(r); u=np.cross(d,r); w,h=size; k=w/cm; at=np.array(at,float); N=vn(P,F) if N is None else N
    q=P-at; x,y,z=q@r*k+w/2,h/2-q@u*k,q@d; a=np.stack([x,y],1); l=np.array(light[0]*r+light[1]*u+light[2]*d); l/=np.linalg.norm(l); lit=.18+.82*np.clip((N@l+.25)/1.25,0,1); c=np.ones((len(P),3))*[.8,.66,.58] if value is None else value
    c=c*lit[:,None]; Z=np.full((h,w),-1e9); C=np.ones((h,w,3))*.35
    # each triangle by as many points as it needs
    A=a[F]; e=np.maximum(np.ptp(A,axis=1).max(1),.01); n=np.ceil(e*1.5).astype(int).clip(1,60)
    for m in np.unique(n):
        f=F[n==m]; i,j=np.meshgrid(np.arange(m+1),np.arange(m+1),indexing='ij'); o=i+j<=m; b=np.stack([i[o],j[o],m-i[o]-j[o]],1)/m
        xy=np.einsum('kc,fcd->fkd',b,a[f]).reshape(-1,2); zz=np.einsum('kc,fc->fk',b,z[f]).ravel(); cc=np.einsum('kc,fcd->fkd',b,c[f]).reshape(-1,3); X=np.round(xy).astype(int); ok=(X>=0).all(1)&(X[:,0]<w)&(X[:,1]<h); X,zz,cc=X[ok],zz[ok],cc[ok]; o=np.argsort(zz); X,zz,cc=X[o],zz[o],cc[o]; better=zz>Z[X[:,1],X[:,0]]; X,zz,cc=X[better],zz[better],cc[better]; Z[X[:,1],X[:,0]]=zz; C[X[:,1],X[:,0]]=cc
    im=Image.fromarray((np.clip(C,0,1)**(1/2.2)*255).astype(np.uint8)); dr=ImageDraw.Draw(im)
    for name,p in marks: p=np.array(p,float)-at; X=(p@r*k+w/2,h/2-p@u*k); dr.ellipse([X[0]-4,X[1]-4,X[0]+4,X[1]+4],outline=(0,60,255),width=2); dr.text((X[0]+6,X[1]-6),str(name),fill=(0,60,255))
    return im
