# The camera of every later photograph, step by step from those already known, by dense pairs of points.
from pairs import *
from pose2 import pnp,FO
import time
N=normals(X3,Tall); pz=np.load('w/pose2.npz'); PV={v:np.r_[ps[v].numpy(),FOC].astype(float) for v in VIEWS}; PV.update({int(k[1:]):pz[k] for k in pz.files if k not in('p19','p23')})
def lift(v,xy,X=X3,k=.5):
    p,z=P_(X,PV[v]); t,b,c,d=raster(p*k,z,Tall,int(W*k),int(H*k)); i=(np.asarray(xy)*k).astype(int); i=np.clip(i,0,[1511,2015]); q=t[i[:,1],i[:,0]]; B3=np.stack([1-b[i[:,1],i[:,0]]-c[i[:,1],i[:,0]],b[i[:,1],i[:,0]],c[i[:,1],i[:,0]]],-1); return (X[Tall[q]]*B3[...,None]).sum(1),q>=0
def pts_of(v,r,o,m,TT,BB,n=6000,seed=0):
    f,c,e=o[f'f_{v}_{r}'],o[f'c_{v}_{r}'],o[f'e_{v}_{r}']; g=m&(c>.55)&(e<1.5); y,x=np.where(g); i=np.random.default_rng(seed).permutation(len(y))[:n]; y,x=y[i],x[i]; b=BB[y,x]; return TT[y,x],np.stack([1-b.sum(-1),b[:,0],b[:,1]],-1),(np.stack([x,y],-1)+.5+f[y,x])*2,c[y,x]
def refine(v,refs,X=X3,rounds=2,s=18.):
    for k in range(rounds):
        jobs=[];kp={}
        for r in refs: a,m,TT,BB=warp(X,N,v,PV[v],r,PV[r]); jobs.append((f'{v}_{r}',a,m,v)); kp[r]=(m,TT,BB)
        o=flows(jobs,s); Q=[pts_of(v,r,o,*kp[r]) for r in refs]; t=np.concatenate([q[0] for q in Q]); b=np.concatenate([q[1] for q in Q]); c=np.concatenate([q[2] for q in Q])
        q=(X[Tall[t]]*b[...,None]).sum(1)
        if len(q)<200: print(v,'too few',len(q)); return
        p,e=pnp(q,c,FO[v],[PV[v][:3]]); PV[v]=p
        print(v,refs,'points',[len(z[0]) for z in Q],'off by px',np.percentile(e,[50,80,95]).round(1),'pose',p[:6].round(2),flush=True)
if __name__=='__main__':
    t0=time.time()
    for v,refs in ((14,(3,)),(9,(3,5)),(10,(3,7)),(11,(5,9)),(12,(9,5)),(13,(7,10)),(17,(10,7)),(15,(14,12)),(16,(3,14)),(8,(16,3))): refine(v,refs)
    print(round(time.time()-t0)); sf=np.load('w/sift.npz')
    for v,r,refs in ((19,10,(10,17)),(23,16,(16,14)),(18,23,(23,9))):
        m=sf[f'{v}_{r}']; q,ok=lift(r,m[:,2:]); st=[(Ro.from_euler('z',a)*Ro.from_rotvec(PV[r][:3])).as_rotvec() for a in (0,np.pi/2,-np.pi/2,.2,-.2)]; p,e=pnp(q[ok],m[ok,:2],FO[v],st); print(v,'from',r,'median px',np.median(e).round(1),p.round(2)); PV[v]=p; refine(v,refs,rounds=3)
    np.savez('w/pv.npz',**{f'p{v}':p for v,p in PV.items()}); print(round(time.time()-t0))
