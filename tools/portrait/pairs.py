# Pairs of points between photographs, by way of the head: one photograph laid on it and seen from where the other was taken, and how far that is from the other.
import os, subprocess
from bake import *
from scipy.spatial.transform import Rotation as Ro
from scipy.ndimage import map_coordinates
GRAY={}
def gray(v):
    if v not in GRAY: GRAY[v]=(np.array(Image.open(f'w/{v}.png').convert('L')).astype(np.float32)/255)
    return GRAY[v]
def okmask(v):
    if v in (18,19,20,21,22,23,4): return np.ones((2016,1512),bool)
    return np.array(Image.open(f'w/mask{v}.png'))>200
def P_(X,p): a,z=proj(torch.tensor(X,dtype=torch.float32),torch.tensor(np.asarray(p),dtype=torch.float32)); return a.numpy().astype(float),z.numpy().astype(float)
def eye_(p): return -Ro.from_rotvec(p[:3]).as_matrix().T@np.asarray(p[3:6])
def warp(X,N,v,pv,r,pr,k=.5):
    """photograph r as it would be from where v was taken"""
    w,h=int(W*k),int(H*k); p,z=P_(X,pv); t,b,c,d=raster(p*k,z,Tall,w,h); on=t>=0; tt=Tall[t[on]]; B3=np.stack([1-b[on]-c[on],b[on],c[on]],-1); q=(X[tt]*B3[...,None]).sum(1); n=(N[tt]*B3[...,None]).sum(1); n/=np.linalg.norm(n,axis=1,keepdims=True)
    f=lambda pp:((eye_(pp)-q)*n).sum(1)/np.linalg.norm(eye_(pp)-q,axis=1)
    pr_,zr=P_(q,pr); pp,zz=P_(X,pr); _,_,_,D=raster(pp*k,zz,Tall,w,h); i=(pr_*k).astype(int); inn=(i[:,0]>1)&(i[:,1]>1)&(i[:,0]<w-2)&(i[:,1]<h-2); i=np.clip(i,0,[w-1,h-1]); vis=inn&(zr<D[i[:,1],i[:,0]]+.15)&okmask(r)[i[:,1],i[:,0]]&(f(pr)>.3)&(f(pv)>.3)
    a=np.zeros((h,w),np.float32); m=np.zeros((h,w),bool); a[on]=map_coordinates(gray(r),[pr_[:,1]-.5,pr_[:,0]-.5],order=1,mode='nearest'); m[on]=vis; TT=np.full((h,w),-1); TT[on]=t[on]; BB=np.zeros((h,w,2),np.float32); BB[on]=B3[:,1:]
    return a,m,TT,BB
def flows(jobs,s=18.):
    """jobs: (name, a, mask, v)"""
    d={}
    for n_,a,m,v in jobs: d['a_'+n_]=a; d['m_'+n_]=m; d['b_'+n_]=gray(v).reshape(2016,2,1512,2).mean((1,3)); d['n_'+n_]=okmask(v); d['s_'+n_]=s
    i,o=f'w/_fi{os.getpid()}.npz',f'w/_fo{os.getpid()}.npz'; np.savez(i,**d); subprocess.run([os.environ.get('MP','python3'),'flow_cv.py',i,o],check=True); z=dict(np.load(o)); os.remove(i); os.remove(o); return z
