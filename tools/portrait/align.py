# What is still out of place in each photograph when it is laid on the head, by the skin itself: measured against one already in place, smoothed, and kept, so that no mole is drawn twice.
import sys
from pairs import *
from scipy.ndimage import gaussian_filter
PV={v:ps[v].numpy().astype(float) for v in ps}; OFF={}; N=normals(X3,Tall); CON={}
def warped(v,r):
    a,m,TT,BB=warp(X3,N,v,PV[v],r,PV[r])
    if r in OFF:
        q=(X3[Tall[TT[m]]]*np.concatenate([1-BB[m].sum(-1,keepdims=True),BB[m]],-1)[...,None]).sum(1); p,_=P_(q,PV[r]); o=OFF[r]; i=[p[:,1]/8-.5,p[:,0]/8-.5]; d=np.stack([map_coordinates(o[...,c],i,order=1,mode='nearest') for c in (0,1)],-1); p=p+d; a[m]=map_coordinates(gray(r),[p[:,1]-.5,p[:,0]-.5],order=1,mode='nearest')
    return a,m
for step in ([(14,(3,))],[(9,(14,3)),(10,(14,3)),(23,(14,)),(19,(14,)),(16,(14,))],[(12,(9,14)),(11,(9,)),(13,(10,)),(17,(10,)),(18,(23,)),(15,(14,))],[(5,(11,)),(7,(13,))],[(22,(7,)),(20,(5,))]):
    jobs=[(f'{v}_{r}',*warped(v,r),v) for v,rs in step for r in rs]; o=flows(jobs,20.)
    for v,rs in step:
        A=np.zeros((2016,1512,2)); w_=np.zeros((2016,1512))
        for r in rs: n_=f'{v}_{r}'; f=o['f_'+n_]; g=(o['c_'+n_]>.55)&(o['e_'+n_]<1.5)&(np.hypot(*f.transpose(2,0,1))<(40 if v in(20,22) else 26)); A+=f*g[...,None]; w_+=g
        s=11.; num=np.stack([gaussian_filter(A[...,c],s) for c in (0,1)],-1); den=gaussian_filter(w_,s); num2=np.stack([gaussian_filter(A[...,c],50) for c in (0,1)],-1); den2=gaussian_filter(w_,50); broad=num2/np.maximum(den2,1e-4)[...,None]*np.clip(den2*60,0,1)[...,None]; k=np.clip(den*8,0,1)[...,None]; F=(num/np.maximum(den,1e-4)[...,None]*k+broad*(1-k))*2; OFF[v]=F.reshape(504,4,378,4,2).mean((1,3)); m=w_>0; print(v,rs,'known',round(m.mean(),2),'moved px',np.percentile(np.hypot(*F[m].T),[50,95]).round(1) if m.any() else '-',flush=True)
np.savez('w/off.npz',**{f'o{v}':a.astype(np.float32) for v,a in OFF.items()})
