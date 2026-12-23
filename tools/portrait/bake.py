# The skin's own colour: what the seven photographs show, with the room's light taken out of it.
import tex, time
from tex import *
from scipy.optimize import nnls, least_squares
import fit
d=np.load('w/free.npz'); ps={v:torch.tensor(d[f'p{v}']) for v in VIEWS}; X3=d['X0']+d['D']; XV={v:X3+d[f'o{v}'] for v in VIEWS}
Tall=np.concatenate([tri(F4[FACE]),tri(F4[BACK])]).astype(np.int64); tex.T=fit.T=Tall; nf=len(tri(F4[FACE]))
def pose4():
    k=3024/1659; from free import EAR
    m=[(EAR[0],(628,1196)),(EAR[1],(592,1270)),(EAR[3],(682,1460)),(int(mir[EAR[0]]),(1383,1180)),(int(mir[EAR[1]]),(1410,1262)),(int(mir[EAR[3]]),(1338,1475))]
    q=X3[[a for a,_ in m]]; c=np.array([b for _,b in m])*k; from scipy.spatial.transform import Rotation as Ro
    def res(p): Y=q@Ro.from_rotvec(p[:3]).as_matrix().T+p[3:]; z=-Y[:,2]; return (np.stack([W/2+FOC*Y[:,0]/z,H/2-FOC*Y[:,1]/z],-1)-c).ravel()
    r=least_squares(res,[0,3.1,0,0,0,-45],x_scale=[.05]*3+[1]*3); print('back view',np.abs(r.fun).mean().round(1),'px',r.x.round(2)); return torch.tensor(r.x,dtype=torch.float32)
def dirs(n=200): i=np.arange(n)+.5; ph=np.arccos(1-2*i/n); th=np.pi*(1+5**.5)*i; return np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],-1)
def sky(X,N,DD,S=420):
    """For each direction, which corners of the mesh it reaches."""
    out=np.zeros((len(DD),len(X)),bool); used=np.zeros(len(X),bool); used[np.unique(Tall)]=1; c=X[used].mean(0); s=S/34
    for i,dd in enumerate(DD):
        u=np.array([0,1,0.]) if abs(dd[1])<.9 else np.array([1,0,0.]); r=np.cross(u,dd); r/=np.linalg.norm(r); R=np.stack([r,np.cross(dd,r),dd]); V=(X-c)@R.T; P=np.stack([S/2+V[:,0]*s,S/2-V[:,1]*s],-1); _,_,_,D=raster(P,-V[:,2],Tall,S,S); j=np.clip((P+N@R[:2].T*[1.5,-1.5]).astype(int),0,S-1); out[i]=(-V[:,2]<D[j[:,1],j[:,0]]+.18)&(N@dd>0)
    return out
if __name__=='__main__':
    t0=time.time(); ps[4]=pose4(); XV[4]=X3; DD=dirs(); N=normals(X3,Tall); vis=sky(X3,N,DD); cosv=np.clip(N@DD.T,0,None); ao=(vis.T*cosv).sum(1)/np.maximum(cosv.sum(1),1e-6); print('sky',round(time.time()-t0,1))
    from scipy.ndimage import gaussian_filter
    shade_={}
    for v in (3,5,7,4):
        soft=np.stack([gaussian_filter(photo(v)[::2,::2,c],4) for c in range(3)],-1); p,z=proj(torch.tensor(XV[v],dtype=torch.float32),ps[v]); p=p.numpy(); z=z.numpy(); D=seen(XV[v],v,ps); i=np.clip((p*.5).astype(int),0,[D.shape[1]-1,D.shape[0]-1]); R=rodr(ps[v][:3]).numpy(); eye=-R.T@ps[v][3:].numpy(); f=((eye-XV[v])/np.linalg.norm(eye-XV[v],axis=1,keepdims=True)*N).sum(1)
        c=soft[i[:,1],i[:,0]]; l=c@[.3,.55,.15]; skin=(z<D[i[:,1],i[:,0]]+.15)&(f>.3)&(l>.07)&(c[:,0]>c[:,2]*1.25)&(np.arange(len(l))<11248)
        A_=(vis*cosv.T).T; y=l/np.median(l[skin]); k=np.where(skin)[0]; g=.12*np.eye(len(DD))*np.sqrt(len(k)/len(DD)); w=np.ones(len(k))
        for _ in range(4): L,_r=nnls(np.concatenate([A_[k]*w[:,None],g]),np.concatenate([y[k]*w,np.zeros(len(DD))])); e=y[k]-A_[k]@L; w=1/np.sqrt(1+(e/.08)**2)
        s=A_@L; shade_[v]=s; print(v,'skin corners',len(k),'light explains',round(1-np.var(np.log(y[k]/np.maximum(s[k],.05)))/np.var(np.log(y[k])),2),'shade range',np.percentile(s[k],[2,50,98]).round(2),round(time.time()-t0,1))
    np.savez('w/light.npz',ao=ao,**{f's{v}':s for v,s in shade_.items()},p4=ps[4].numpy())
