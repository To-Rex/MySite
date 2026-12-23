# The shape and every camera together, in w/head.npz: the close-ups and the view from behind are placed on the finished head.
import sys
from chain import *
from pose2 import lm2
from stereo import *
from scipy.optimize import least_squares
z=np.load('w/stereo2.npz'); X=X3.copy(); X[:len(z['X'])]=z['X']; PV={int(k[1:]):z[k] for k in z.files if k[0]=='p' and k[1:].isdigit()}
import chain,pairs; chain.PV=PV; mE=mir[EAR]; sf=np.load('w/sift.npz'); PV[20]=np.load('w/ec20.npy'); PV[22]=np.load('w/ec22.npy')
late=np.load('w/late.npz')
def fine(v,refs,rounds=2,s=22.):
    N=normals(X,Tall)
    for k in range(rounds):
        jobs=[];kp={}
        for r in refs: a,mm,TT,BB=warp(X,N,v,PV[v],r,PV[r]); jobs.append((f'{v}_{r}',a,mm,v)); kp[r]=(mm,TT,BB)
        o=flows(jobs,s); Q=[pts_of(v,r,o,*kp[r],n=4000) for r in refs]; t=np.concatenate([q[0] for q in Q]); b=np.concatenate([q[1] for q in Q]); c=np.concatenate([q[2] for q in Q]); q=(X[Tall[t]]*b[...,None]).sum(1); e_=np.min(np.linalg.norm(q[:,None]-X[[L68[37],L68[44]]],axis=2),1)>1.8; p,e=pnp(q[e_],c[e_],PV[v][6],[PV[v][:3]]); PV[v]=p
    print(v,refs,'px',np.percentile(e,[50,80,95]).round(1),flush=True)
for v in (23,18): PV[v]=late[f'p{v}'].copy()
PV[23][6]=2723.; fine(23,(14,16)); fine(18,(23,9))
m=sf['20_21']; qq,ok=lift(20,m[:,:2],X); PV[21],e=pnp(qq[ok],m[ok,2:],3548.,[PV[20][:3]]); print(21,np.percentile(e,[50,90]).round(1))
# from behind: three points of each ear
k=3024/1659; m=[(EAR[0],(628,1196)),(EAR[1],(592,1270)),(EAR[3],(682,1460)),(int(mir[EAR[0]]),(1383,1180)),(int(mir[EAR[1]]),(1410,1262)),(int(mir[EAR[3]]),(1338,1475))]
p,e=pnp(X[[a for a,_ in m]],np.array([b for _,b in m])*k,2851.,[[0,3.1,0]]); PV[4]=p; print(4,p.round(2),e.round(0))
np.savez('w/head.npz',X=X,**{f'p{v}':np.asarray(p,float) for v,p in PV.items()}); print(sorted(PV))
