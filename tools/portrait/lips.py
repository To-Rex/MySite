# The lips touch. From in front the upper one hides how: the photograph from below shows its underside go on back, all the way to the lower one, and the line where they meet.
import scipy.sparse as sp
from bake import *; from free import path,l; from fit import LIPS,UPPER; from PIL import Image; from scipy.ndimage import gaussian_filter,map_coordinates,gaussian_filter1d as g1
d=dict(np.load('w/head.npz')); X=d['X'].astype(float).copy(); sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1)); V=15
up=np.zeros(len(X),bool); up[LIPS]=1; low=up.copy(); up[:len(UPPER)]&=UPPER; low&=~up; e=X[path(l(60,61,62,63,64))]; e=e[np.unique(e[:,0],return_index=True)[1]]; edge=lambda x,c:np.interp(x,e[:,0],e[:,c]); xl,xr=X[l(48)[0]],X[l(54)[0]]
P_=lambda x:proj(torch.tensor(np.atleast_2d(x),dtype=torch.float32),ps[V])[0].numpy().astype(float)
def line(n=240,m=140):
    """The darkest way through the mouth from corner to corner, dark against what lies above and below it."""
    a,b=P_(xl)[0],P_(xr)[0]; ax=(b-a)/np.linalg.norm(b-a); u=np.array([ax[1],-ax[0]]); L=np.linalg.norm(b-a); s=np.linspace(-.06,1.06,n); h=np.linspace(-.34,.34,m)*L; G=a+(s[:,None]*L)[...,None]*ax+h[None,:,None]*u
    I=np.log(8+map_coordinates(gaussian_filter(np.asarray(Image.open(f'w/{V}.png').convert('RGB')).astype(np.float32)@[.3,.55,.15],L/300),[G[...,1],G[...,0]],order=1,mode='nearest')); f=np.abs(h[None]-np.interp(s,((P_(e)-a)@ax)/L,(P_(e)-a)@u)[:,None])/(.2*L); c=gaussian_filter(I,(1,1.2))-gaussian_filter(I,(1,7))+.06*f**2+(f>1); D=c.copy(); B=np.zeros(c.shape,int)
    for i in range(1,n): t=np.stack([np.roll(D[i-1],k)+.02*abs(k) for k in (-2,-1,0,1,2)]); j=t.argmin(0); B[i]=j-2; D[i]+=t.min(0)
    J=[D[-1].argmin()]
    for i in range(n-1,0,-1): J.append(np.clip(J[-1]-B[i][J[-1]],0,m-1))
    return np.stack([g1(q,3) for q in G[np.arange(n),J[::-1]].T],-1)
# along that line, at the height of the upper lip's own edge, or a breath below it
Q=line(); xs=np.linspace(xl[0],xr[0],90); back=np.arange(0,.9,.01); z=[]
for x in xs: C=np.stack([np.full(len(back),x),edge(x,1)-.12*back,edge(x,2)-back],-1); p=P_(C); y=np.interp(p[:,0],Q[:,0],Q[:,1]); z.append(back[np.abs(p[:,1]-y).argmin()])
fade=sm(0,.9,np.minimum(xs-xs[0],xs[-1]-xs)); go=g1(np.array(z),5); print('the lips meet behind the edge, mm:',(go[::9]*10).round(1)); go=np.clip(go,.12,.55)*fade+.04; K=np.stack([xs,np.interp(xs,e[:,0],e[:,1])-.12*go,np.interp(xs,e[:,0],e[:,2])-go],-1); at=lambda x,c:np.interp(x,xs,K[:,c])
# the upper: what lies behind its edge goes back to the line, and past it, before it turns up into the mouth
i=np.where(up)[0]; b=edge(X[i,0],2)-X[i,2]; i=i[(b>0)&(b<1.2)&(X[i,2]>8)]; s=np.hypot(edge(X[i,0],2)-X[i,2],X[i,1]-edge(X[i,0],1)); g=np.interp(X[i,0],xs,go); far=(g+.35*np.interp(X[i,0],xs,fade)+.05)/np.maximum(np.interp(X[i,0],xs,[max(s[np.abs(X[i,0]-x)<.12].max(initial=.2),.2) for x in xs]),.2); r=s*np.maximum(far,1.)
X[i,1]=edge(X[i,0],1)-.12*np.minimum(r,g)+.35*np.maximum(r-g,0); X[i,2]=edge(X[i,0],2)-r
# the lower: its top is pressed up into that, the front of it left where it was measured
i=np.where(low)[0]; F=tri(F4[FACE]); F=F[low[F].all(1)]; top=[]
for x,y0,z0 in K:
    t=X[F]; h=(t[:,:,0].min(1)<=x)&(t[:,:,0].max(1)>x)&(t[:,:,2].min(1)<=z0)&(t[:,:,2].max(1)>z0); best=y0-.25
    for q in t[h]:
        w=np.linalg.lstsq(np.stack([q[:,0],q[:,2],np.ones(3)]),np.array([x,z0,1.]),rcond=None)[0]
        if w.min()>-1e-6: best=max(best,(w*q[:,1]).sum())
    top.append(best)
gap=g1(K[:,1]-np.array(top),4)+.03; print('pressed up, mm:',(gap[::9]*10).round(1)); X[i,1]+=np.interp(X[i,0],xs,np.clip(gap,0,.4)*sm(0,.35,np.minimum(xs-xs[0],xs[-1]-xs)))*sm(.75,.2,at(X[i,0],1)-X[i,1])
# at the corners the two run into each other and into the cheek: there the move is evened out over the mesh, or it tears
f=tri(F4[FACE]).astype(int); E=np.unique(np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1),axis=0); A=sp.coo_matrix((np.ones(2*len(E)),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(len(X),)*2).tocsr(); deg=np.maximum(np.asarray(A.sum(1)),1); was=d['X'].astype(float); D=X-was; k=sm(1.,.35,np.minimum(np.linalg.norm(was-xl,axis=1),np.linalg.norm(was-xr,axis=1)))[:,None]
for _ in range(25): D=D*(1-k)+k*(A@D)/deg
X=was+D
d['X']=X.astype(d['X'].dtype); d['seam']=K; np.savez('w/head.npz',**d)
