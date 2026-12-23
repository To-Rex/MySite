# Fits the head (100 identity shapes, a few expressions, a pose per photograph) to the landmarks and outlines of the seven photographs.
import torch, time, sys
from base import *
from PIL import Image
torch.set_num_threads(4)
NV=11248; W,H=3024,4032; FOC=2810.
T=tri(F4[:11144]).astype(np.int64); Tfb=T
keep=np.array([n.startswith('identity') for n in names]); nid=keep.sum(); ex=[i for i,n in enumerate(names) if not n.startswith('identity')]
b=torch.tensor(B[:NV],dtype=torch.float32); Mi=torch.tensor(M[:nid,:NV].reshape(nid,-1)); Me=torch.tensor(M[ex][:,:NV].reshape(len(ex),-1))
lm={int(k):np.array(v)[:,:2] for k,v in json.load(open('w/lm.json')).items()}
# mirror map
from scipy.spatial import cKDTree
mir=cKDTree(B[:NV]).query(B[:NV]*[-1,1,1])[1]
def earv(x,y):  # vertex of the left ear seen at that place in w/ear.png
    P=np.stack([550-(B[:NV,2])*150,600-B[:NV,1]*150],-1); d=np.hypot(P[:,0]-x,P[:,1]-y); d[B[:NV,0]<6.5]=1e9; c=np.where(d<14)[0]; c=c if len(c) else [d.argmin()]
    return int(c[np.argmax(B[c,0])]) if len(c) else int(d.argmin())
EAR=[earv(*p) for p in ((586,60),(803,343),(745,585),(370,900),(385,520),(345,606),(630,480),(445,215),(480,640),(720,130),(660,740))]
E7=[(1410,1382),(1520,1530),(1498,1665),(1352,1822),(1351,1622),(1350,1688),(1447,1575),(1366,1440),(1392,1658),(1470,1402),(1440,1752)]
E5=[(1393,1675),(1275,1820),(1303,1955),(1450,2088),(1459,1912),(1468,1950),(1362,1862),(1437,1745),(1405,1922),(1320,1710),(1368,2028)]
d67=None
side={7:[(EAR[i],E7[i]) for i in range(len(EAR))]+[(L68[45],(905,1478)),(L68[30],(737,1690)),(L68[33],(826,1752)),(L68[51],(816,1862)),(L68[57],(842,1962))],
      5:[(int(mir[EAR[i]]),E5[i]) for i in range(len(EAR))]+[(L68[36],(1872,1778)),(L68[30],(2080,1945)),(L68[33],(1987,2003)),(L68[51],(1997,2108)),(L68[57],(1967,2198))]}
VIEWS=[1,2,3,5,7]
def rodr(r):
    th=torch.sqrt((r**2).sum()+1e-12); k=r/th; K=torch.stack([torch.stack([0*th,-k[2],k[1]]),torch.stack([k[2],0*th,-k[0]]),torch.stack([-k[1],k[0],0*th])]); return torch.eye(3)+torch.sin(th)*K+(1-torch.cos(th))*K@K
def proj(X,p):
    Y=X@rodr(p[:3]).T+p[3:]; z=-Y[:,2]; return torch.stack([W/2+FOC*Y[:,0]/z,H/2-FOC*Y[:,1]/z],-1),z
pose={1:[.25,0,0,0,-2,-46],2:[0,0,0,0,-2,-42],3:[0,0,0,0,-2,-42],5:[0,1.6,0,3,0,-50],7:[0,-1.6,0,3,2,-50]}
pose={k:torch.tensor(v,dtype=torch.float32,requires_grad=True) for k,v in pose.items()}
wi=torch.zeros(nid,requires_grad=True); we={g:torch.zeros(len(ex),requires_grad=True) for g in 'abs'}; grp={1:'a',2:'b',3:'b',5:'s',7:'s'}
wl=torch.ones(68); wl[:17]=0; wl[17:27]=.25; wl[27:31]=.6
def shape(v): return (b.reshape(-1)+wi@Mi+we[grp[v]]@Me).reshape(-1,3)
# photograph outlines, only where they are skin
from skimage import measure
def outline(v):
    m=np.array(Image.open(f'w/mask{v}.png')).astype(float)/255; c=max(measure.find_contours(np.pad(m,1),.5),key=len)-1; c=c[:,::-1]*2+1
    d=np.gradient(measure.approximate_polygon(c,0),axis=0); s=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))]; q=np.arange(0,s[-1],12); c=np.stack([np.interp(q,s,c[:,0]),np.interp(q,s,c[:,1])],-1)
    t=np.roll(c,-2,0)-np.roll(c,2,0); n=np.stack([t[:,1],-t[:,0]],-1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    k=(c+n*8).round().astype(int)//2; k=np.clip(k,0,[m.shape[1]-1,m.shape[0]-1]); inside=m[k[:,1],k[:,0]]>.5; n[inside]*=-1  # outwards
    return c,n
RNG={1:lambda c:(c[:,1]>2080)&(c[:,1]<2480),2:lambda c:(c[:,1]>2130)&(c[:,1]<2720),3:lambda c:(c[:,1]>2150)&(c[:,1]<2760),5:lambda c:(c[:,0]>1700)&(c[:,1]>1400)&(c[:,1]<2470)&~((c[:,1]>1600)&(c[:,1]<1800)),7:lambda c:(c[:,0]<1160)&(c[:,1]>1080)&(c[:,1]<2290)&~((c[:,1]>1320)&(c[:,1]<1515))}
def hair(v):
    c,n=outline(v)
    if v in(2,3): k=c[:,1]<2010; x=(c[:,0]-1530)/560; d=np.interp(c[:,1],[1230,1450,1750,2010],[1.5,1.2,.7,.35])
    elif v==1: k=c[:,1]<1850; d=np.interp(c[:,1],[1210,1400,1650,1850],[1.6,1.2,.7,.35])
    elif v==5: k=(c[:,1]<1330)|((c[:,0]<1100)&(c[:,1]<2130)); d=np.where(c[:,0]>1400,np.interp(c[:,0],[1400,1700,1980],[1.5,1.5,1.0]),np.interp(c[:,1],[1050,1300,1700,2130],[1.5,1.7,1.4,.35]))
    else: k=(c[:,1]<1000)|((c[:,0]>1600)&(c[:,1]<1930)); d=np.where(c[:,0]<1500,np.interp(c[:,0],[920,1200,1500],[1.0,1.5,1.5]),np.interp(c[:,1],[790,1080,1500,1930],[1.5,1.7,1.4,.35]))
    z=-pose0[v][5]; return c[k]-n[k]*(d[k]*FOC/z)[:,None],n[k]
pose0={1:[0]*5+[-47],2:[0]*5+[-41],3:[0]*5+[-41],5:[0]*5+[-52],7:[0]*5+[-52]}
SCALP={v:hair(v) for v in VIEWS}
OUT={v:tuple(a[RNG[v](outline(v)[0])] for a in outline(v)) for v in VIEWS}
def matches(X,v):
    """Points of the model's own outline in a view, paired with the photograph's: (triangle, barycentric, photo point, normal)."""
    with torch.no_grad(): p,z=proj(X,pose[v])
    s=.25; P=p.numpy()*s; w,h=int(W*s),int(H*s); t,bb,cc,_=raster(P.astype(float),z.numpy().astype(float),T,w,h); on=t>=0
    from scipy.ndimage import binary_erosion
    e=on&~binary_erosion(on,border_value=1); y,x=np.where(e); q=(np.stack([x,y],-1)+.5)/s; c,n=(np.concatenate(a) for a in zip(OUT[v],SCALP[v])); g=np.r_[np.ones(len(OUT[v][0])),np.full(len(SCALP[v][0]),.25)]; d,i=cKDTree(q).query(c); ok=d<400
    ti=t[y[i],x[i]]; B3=np.stack([1-bb[y[i],x[i]]-cc[y[i],x[i]],bb[y[i],x[i]],cc[y[i],x[i]]],-1)
    return [torch.tensor(a[ok]) for a in (T[ti],B3.astype(np.float32),c.astype(np.float32),n.astype(np.float32),g.astype(np.float32))]
def run(steps,lr,contour,freeid=True,reg=1.,rex=4.,say=100):
    P=[{'params':list(pose.values()),'lr':lr}]+([{'params':[wi],'lr':lr*2},{'params':list(we.values()),'lr':lr}] if freeid else []); o=torch.optim.Adam(P); mt={}
    for it in range(steps):
        L=0; X={v:shape(v) for v in VIEWS}; info={}
        if contour and it%25==0: mt={v:matches(X[v],v) for v in VIEWS}
        for v in VIEWS:
            p,_=proj(X[v],pose[v])
            if v in lm: e=p[L68]-torch.tensor(lm[v][MP68],dtype=torch.float32); l=(wl*torch.sqrt((e**2).sum(1)+9)).sum()/51; r=torch.sqrt((e[27:]**2).sum(1)).mean()
            else: i=[a for a,_ in side[v]]; e=p[i]-torch.tensor([c for _,c in side[v]],dtype=torch.float32); l=.7*torch.sqrt((e**2).sum(1)+25).mean(); r=torch.sqrt((e**2).sum(1)).mean()
            L=L+l; info[v]=[float(r.detach())]
            if contour: t,B3,c,n,g=mt[v]; q=(p[t]*B3[...,None]).sum(1); dd=((q-c)*n).sum(1); L=L+contour*(g*torch.sqrt(dd**2+16)).sum()/g.sum(); info[v].append(float(dd.detach()[g==1].abs().mean())); info[v].append(float(dd.detach()[g<1].abs().mean()))
        L=L+reg*(wi**2).sum()+rex*sum((w**2).sum() for w in we.values())+rex*3*sum((torch.relu(-w)**2).sum() for w in we.values()); o.zero_grad(); L.backward(); o.step()
        if it%say==say-1: print(it+1,round(float(L.detach()),2),{k:[round(a,1) for a in x] for k,x in info.items()},'id',round(float(wi.detach().abs().max()),2),flush=True)
if __name__=='__main__':
    t=time.time(); run(300,.05,0,False,say=300); run(300,.02,0,say=300,reg=.3); run(700,.015,1.,say=350,reg=.15); run(200,.004,1.,say=200,reg=.15); print('s',round(time.time()-t),'id',np.sort(np.abs(wi.detach().numpy()))[::-1][:8].round(2))
    torch.save(dict(pose={k:v.detach() for k,v in pose.items()},wi=wi.detach(),we={k:v.detach() for k,v in we.items()}),'w/fit.pt')
    print({v:p.detach().numpy().round(2).tolist() for v,p in pose.items()}); print({ex_n:round(float(x),2) for ex_n,x in zip([names[i] for i in ex],we['b']) if abs(x)>.08})
