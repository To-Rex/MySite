# What every step shares: the model, its layout, and a small rasteriser.
import numpy as np, json, os, sys
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../car-models/photo'))
from car import raster
Z=np.load('w/ict.npz'); B=Z['B']; M=Z['M']; names=list(Z['names']); UV=Z['uv']; F4=Z['F']; T4=Z['Ft']
def tri(f): a=f[:,[0,1,2]]; q=f[f[:,3]>=0][:,[0,2,3]]; return np.concatenate([a,q])
FACE=slice(0,9230); BACK=slice(9230,11144)
L68=[1225,1888,1052,367,1719,1722,2199,1447,966,3661,4390,3927,3924,2608,3272,4088,3443,268,493,1914,2044,1401,3615,4240,4114,2734,2509,978,4527,4942,4857,1140,2075,1147,4269,3360,1507,1542,1537,1528,1518,1511,3742,3751,3756,3721,3725,3732,5708,5695,2081,0,4275,6200,6213,6346,6461,5518,5957,5841,5702,5711,5533,6216,6207,6470,5517,5966]
MP68=[127,234,93,132,58,136,150,176,152,400,379,365,288,361,323,454,356,70,63,105,66,107,336,296,334,293,300,168,197,5,4,75,97,2,326,305,33,160,158,133,153,144,362,385,387,263,373,380,61,39,37,0,267,269,291,405,314,17,84,181,78,82,13,312,308,317,14,87]
def normals(V,T):
    n=np.zeros_like(V); f=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]])
    for k in range(3): np.add.at(n,T[:,k],f)
    return n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-12)
def shade(V,T,R,scale,W,H,c=(0,0,0),N=None):
    """An orthographic look: R rows are right, up, towards the eye."""
    X=(V-np.array(c))@R.T; P=np.stack([W/2+X[:,0]*scale,H/2-X[:,1]*scale],-1); t,b,cc,_=raster(P,-X[:,2],T.astype(np.int64),W,H)
    N=normals(V,T) if N is None else N; n=N@R.T; on=t>=0; tt=T[t[on]]; w=np.stack([1-b[on]-cc[on],b[on],cc[on]],-1)
    nn=(n[tt]*w[...,None]).sum(1); nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9
    im=np.full((H,W,3),30,np.uint8); l=np.clip(nn@np.array([.35,.45,.82]),0,1)*.85+.1; im[on]=(np.array([225,205,190])*l[:,None]).clip(0,255); return im,P,t
