# The skin's own colour: what the photographs show, with the room's light taken out of it.
import tex, time
from tex import *
from scipy.optimize import nnls, least_squares
import fit
import os; d=np.load('w/head.npz' if os.path.exists('w/head.npz') else 'w/free.npz'); ps={int(k[1:]):torch.tensor(d[k],dtype=torch.float32) for k in d.files if k[0]=='p'}; X3=d['X'] if 'X' in d.files else d['X0']+d['D']; XV={v:X3 for v in ps}
Tall=np.concatenate([tri(F4[FACE]),tri(F4[BACK])]).astype(np.int64); tex.T=fit.T=Tall; nf=len(tri(F4[FACE]))
def dirs(n=200): i=np.arange(n)+.5; ph=np.arccos(1-2*i/n); th=np.pi*(1+5**.5)*i; return np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],-1)
def sky(X,N,DD,S=420):
    """For each direction, which corners of the mesh it reaches."""
    out=np.zeros((len(DD),len(X)),bool); used=np.zeros(len(X),bool); used[np.unique(Tall)]=1; c=X[used].mean(0); s=S/34
    for i,dd in enumerate(DD):
        u=np.array([0,1,0.]) if abs(dd[1])<.9 else np.array([1,0,0.]); r=np.cross(u,dd); r/=np.linalg.norm(r); R=np.stack([r,np.cross(dd,r),dd]); V=(X-c)@R.T; P=np.stack([S/2+V[:,0]*s,S/2-V[:,1]*s],-1); _,_,_,D=raster(P,-V[:,2],Tall,S,S); j=np.clip((P+N@R[:2].T*[1.5,-1.5]).astype(int),0,S-1); out[i]=(-V[:,2]<D[j[:,1],j[:,0]]+.18)&(N@dd>0)
    return out
if __name__=='__main__':
    t0=time.time(); DD=dirs(); N=normals(X3,Tall); vis=sky(X3,N,DD); cosv=np.clip(N@DD.T,0,None); ao=(vis.T*cosv).sum(1)/np.maximum(cosv.sum(1),1e-6); print('sky',round(time.time()-t0,1))
    from scipy.ndimage import gaussian_filter
    shade_={}
    for v in ps:
        soft=np.stack([gaussian_filter(photo(v)[::2,::2,c],4) for c in range(3)],-1); p,z=proj(torch.tensor(XV[v],dtype=torch.float32),ps[v]); p=p.numpy(); z=z.numpy(); D=seen(XV[v],v,ps); i=np.clip((p*.5).astype(int),0,[D.shape[1]-1,D.shape[0]-1]); R=rodr(ps[v][:3]).numpy(); eye=-R.T@ps[v][3:6].numpy(); f=((eye-XV[v])/np.linalg.norm(eye-XV[v],axis=1,keepdims=True)*N).sum(1)
        c=soft[i[:,1],i[:,0]]; l=c@[.3,.55,.15]; m=np.array(Image.open(f'w/mask{v}.png')) if v<18 and v!=4 or v in(19,23) else np.full((2016,1512),255); in_=(p[:,0]>20)&(p[:,1]>20)&(p[:,0]<W-20)&(p[:,1]<H-20); skin=in_&(m[i[:,1],i[:,0]]>200)&(z<D[i[:,1],i[:,0]]+.15)&(f>.3)&(l>.07)&(c[:,0]>c[:,2]*1.25)&(np.arange(len(l))<11248)
        A_=(vis*cosv.T).T; y=l/np.median(l[skin]); k=np.where(skin)[0]; g=.12*np.eye(len(DD))*np.sqrt(len(k)/len(DD)); w=np.ones(len(k))
        for _ in range(4): L,_r=nnls(np.concatenate([A_[k]*w[:,None],g]),np.concatenate([y[k]*w,np.zeros(len(DD))])); e=y[k]-A_[k]@L; w=1/np.sqrt(1+(e/.08)**2)
        s=A_@L; shade_[v]=s; print(v,'skin corners',len(k),'light explains',round(1-np.var(np.log(y[k]/np.maximum(s[k],.05)))/np.var(np.log(y[k])),2),'shade range',np.percentile(s[k],[2,50,98]).round(2),round(time.time()-t0,1))
    np.savez('w/light.npz',ao=ao,**{f's{v}':s for v,s in shade_.items()})
