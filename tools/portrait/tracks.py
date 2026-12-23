# Follows some thousands of points of the skin from photograph to photograph. Each track starts in one photograph and is found in its neighbours.
from pairs import *
import sys,time
NB={3:(14,9,10,2,16,19),14:(3,9,10,12,16,15,8,19),9:(14,3,12,11),10:(14,3,17,13,19,16),12:(9,11,14,15,17),11:(5,9,12),5:(11,9),13:(7,10,17),7:(13,17),17:(13,10,12),16:(14,3,8),8:(16,14),19:(10,14)}
def sample(X,n,seed=1):
    r=np.random.default_rng(seed); ar=np.linalg.norm(np.cross(X[Tall[:,1]]-X[Tall[:,0]],X[Tall[:,2]]-X[Tall[:,0]]),axis=1); ar[X[Tall].mean(1)[:,1]<-16]=0; cg=X[Tall].mean(1); dense=((np.abs(cg[:,0])>6.6)&(np.abs(cg[:,2]+1.5)<3.5)&(cg[:,1]<3)&(cg[:,1]>-6))|((np.abs(cg[:,0])<2.6)&(cg[:,2]>7.5)&(np.abs(cg[:,1]+1.5)<3)); ar[dense]*=4; t=r.choice(len(Tall),n,p=ar/ar.sum()); b=r.dirichlet([1,1,1],n); return t,b
def tracks(X,PV,n=9000,s=18.,who=None,tag=''):
    N=normals(X,Tall); t,b=sample(X,n); q=(X[Tall[t]]*b[...,None]).sum(1); nn=(N[Tall[t]]*b[...,None]).sum(1); nn/=np.linalg.norm(nn,axis=1,keepdims=True); R=[]
    def seen_(v,k=.5):
        p,z=P_(X,PV[v]); u,zq=P_(q,PV[v]); D=raster(p*k,z,Tall,int(W*k),int(H*k))[3]; i=(u*k).astype(int); ok=(i[:,0]>8)&(i[:,1]>8)&(i[:,0]<int(W*k)-8)&(i[:,1]<int(H*k)-8); i=np.clip(i,0,[int(W*k)-1,int(H*k)-1]); e=eye_(PV[v])-q; f=(e*nn).sum(1)/np.linalg.norm(e,axis=1); return u,ok&(zq<D[i[:,1],i[:,0]]+.12)&(f>.35)&okmask(v)[i[:,1],i[:,0]]
    for r,vs in NB.items():
        if who and r not in who: continue
        ur,vr=seen_(r); jobs=[]
        for v in vs: a,m,_,_=warp(X,N,v,PV[v],r,PV[r]); jobs.append((f'{v}_{r}',a,m,v))
        o=flows(jobs,s)
        for v in vs:
            uv,vv=seen_(v); i=np.clip((uv*.5).astype(int),0,[1511,2015]); f=o[f'f_{v}_{r}'][i[:,1],i[:,0]]; g=vr&vv&(o[f'c_{v}_{r}'][i[:,1],i[:,0]]>.6)&(o[f'e_{v}_{r}'][i[:,1],i[:,0]]<1.); k=np.where(g)[0]; R.append(np.c_[np.full(len(k),r),np.full(len(k),v),k,ur[k],(uv+2*f)[k]])
    return t,b,np.concatenate(R)
if __name__=='__main__':  # tracks.py <tag> <photographs> <points> <patch> [shape and cameras, by default those of chain.py]
    z=np.load(sys.argv[5] if len(sys.argv)>5 else 'w/pv.npz'); PV={int(k[1:]):z[k] for k in z.files if k[0]=='p' and k[1:].isdigit()}; X=X3.copy()
    if 'X' in z.files: X[:len(z['X'])]=z['X']
    t,b,R=tracks(X,PV,n=int(sys.argv[3]),s=float(sys.argv[4]),who=[int(a) for a in sys.argv[2].split(',')]); np.savez(f'w/tr_{sys.argv[1]}.npz',t=t,b=b,R=R); print(sys.argv[1],len(R))
