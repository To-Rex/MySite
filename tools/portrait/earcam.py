# The two photographs taken from behind an ear show no face: they are placed by the ear, the hairline and the collar.
import sys
from chain import *
from stereo import EART
from fit import EAR
from scipy.optimize import minimize
z=np.load('w/stereo2.npz'); X=X3.copy(); X[:len(z['X'])]=z['X']; PV={int(k[1:]):z[k] for k in z.files if k[0]=='p' and k[1:].isdigit()}
import chain; chain.PV=PV; mE=mir[EAR]; v=int(sys.argv[1]); f=3556.; E_=np.where(EART)[0]; near=np.zeros(len(Tall),bool); near[:len(EART)]=EART  # same order of triangles in both
S=.2
if v==22:
    C=pts((1042,1680),(1068,1579),(1159,1495),(1294,1468),(1445,1495),(1546,1579),(1630,1714),(1680,1882),(1720,2083),(1730,2285),(1714,2486),(1680,2654),(1630,2856),(1546,3058),(1462,3226),(1378,3360),(1310,3394),(1243,3326),(1200,3192)); face=pts((252,2789),(269,3058),(386,3629),(260,2900))
    mo,_=lift(7,[(1545,1573)],X); idx=[EAR[8],EAR[4],EAR[6]]; P3=np.concatenate([mo,X[idx]]); P2=pts((2010,2160),(1330,2590),(1190,2600),(1420,2330)); pw=np.array([1.,.5,.4,.3]); yaws=(-1.8,-2.05,-2.3); sg=1
else:
    C=pts((3007,1596),(2890,1579),(2755,1613),(2621,1714),(2520,1848),(2446,2016),(2426,2218),(2436,2419),(2476,2621),(2527,2822),(2604,3024),(2688,3226),(2738,3394),(2789,3511),(2856,3552),(2923,3528),(2957,3427)); face=None
    idx=[mE[8],mE[6]]; P3=X[idx]; P2=pts((2890,2772),(2800,2420)); pw=np.array([.6,.2]); yaws=(2.0,2.3,2.6); sg=1
C=along(C,40)[0]
def cost(q,full=False):
    p=np.r_[q[:3],q[3]*1,q[4],q[5],f]; a,zz=P_(X,p)
    if (zz[np.unique(Tall)]<3).any(): return 1e4
    t,b1,b2,D=raster(a*S,zz,Tall,int(W*S),int(H*S)); on=t>=0; D=np.where(on,D,1e3); m=D.copy()
    for ax,k in ((0,1),(0,-1),(1,1),(1,-1)): m=np.maximum(m,np.roll(D,k,ax))
    e=on&(m-D>.25); ee=e&near[np.maximum(t,0)]; y,x=np.where(ee)
    if len(y)<20: return 1e4
    d=cKDTree((np.stack([x,y],-1)+.5)/S).query(C)[0]; r=[np.minimum(d,300)/25]
    e2=np.linalg.norm(P_(P3,p)[0]-P2,axis=1); r.append(np.repeat(np.minimum(e2,400)/25*pw,3))
    if face is not None: y,x=np.where(e&~near[np.maximum(t,0)]); d2=cKDTree((np.stack([x,y],-1)+.5)/S).query(face)[0]; r.append(np.minimum(d2,300)/25)
    if full: return d.mean(),e2,(d2 if face is not None else None)
    return float(np.sqrt(1+np.concatenate(r)**2).sum()-0)
class best: x=PV[v][:6]
s=minimize(cost,best.x,method='Nelder-Mead',options=dict(maxfev=600,initial_simplex=np.r_[[best.x],[best.x+d for d in np.diag([.05,.05,.05,.3,.3,.7])]])); print(v,s.fun,s.x.round(2),cost(s.x,True)); np.save(f'w/ec{v}.npy',np.r_[s.x,f])
