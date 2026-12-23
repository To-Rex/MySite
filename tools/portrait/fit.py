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
    Y=X@rodr(p[:3]).T+p[3:6]; z=-Y[:,2]; f=p[6] if len(p)>6 else FOC; return torch.stack([W/2+f*Y[:,0]/z,H/2-f*Y[:,1]/z],-1),z  # a seventh number is the lens, where it is another one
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
# Edges traced by hand where the outline alone would mislead: in profile the lips and the chin stand in front of the cheek, so each curve says which part of the head it is the edge of.
NOSE=np.zeros(NV,bool); NOSE[4550:5511]=1; G3=B[T].mean(1); MID=(np.abs(G3[:,0])<2.4)&(G3[:,2]>5.5)&(G3[:,1]>-9.6)&(G3[:,1]<3.2)
pts=lambda *a:np.array(a,float)
MIDDLE={7:pts((830,1520),(822,1550),(812,1575),(798,1600),(783,1622),(766,1640),(750,1655),(741,1670),(736,1690),(736,1705),(741,1718),(750,1730),(763,1738),(780,1743),(800,1745),(815,1749),(827,1753),(831,1760),(831,1775),(828,1790),(824,1805),(821,1825),(819,1845),(815,1862),(815,1872),(819,1882),(828,1893),(840,1903),(853,1911),(848,1920),(842,1930),(839,1945),(839,1955),(843,1965),(852,1974),(862,1983),(873,1998),(880,2010),(887,2025),(889,2040)),
        5:pts((1995,1785),(2003,1810),(2012,1830),(2024,1850),(2038,1875),(2053,1895),(2066,1913),(2075,1930),(2079,1945),(2078,1960),(2070,1975),(2058,1985),(2040,1992),(2015,1996),(2000,2000),(1990,2003),(1985,2010),(1985,2030),(1988,2050),(1991,2075),(1995,2095),(1998,2105),(1996,2118),(1988,2130),(1972,2142),(1958,2151),(1965,2160),(1970,2175),(1971,2188),(1966,2200),(1950,2213),(1936,2228),(1922,2248),(1917,2262))}
CHEEK={7:pts((865,1540),(872,1556),(873,1575),(868,1600),(861,1620),(850,1645),(842,1670),(839,1690),(838,1712),(840,1735),(843,1755),(847,1780),(849,1805),(851,1825),(854,1848),(861,1872),(870,1893),(877,1910),(884,1927),(891,1945),(898,1962),(903,1980)),
       5:pts((1963,1920),(1966,1940),(1967,1960),(1966,1980),(1964,2000),(1961,2020),(1957,2045),(1951,2072),(1944,2098),(1935,2125),(1925,2150),(1915,2172),(1906,2190))}
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
def nearer(a,b_,ids):
    """Corners of the mesh, among these, that are nearer to one set along the skin than to the other."""
    e=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); g=coo_matrix((np.linalg.norm(B[e[:,0]]-B[e[:,1]],axis=1)+1e-6,(e[:,0],e[:,1])),(NV,NV)).tocsr(); f=lambda k:dijkstra(g,directed=False,indices=[L68[i] for i in k],min_only=True); o=np.zeros(NV,bool); o[ids]=1; return o&(f(a)<f(b_))
LIPS=slice(5514,6700); UPPER=nearer((49,50,51,52,53,61,62,63),(55,56,57,58,59,65,66,67),LIPS)
SEAM=pts((1290,2619),(1300,2614),(1315,2616),(1330,2619),(1345,2619),(1360,2617),(1380,2614),(1400,2613),(1420,2613),(1440,2614),(1455,2616),(1470,2620),(1485,2623),(1500,2625),(1515,2626),(1530,2625),(1545,2622),(1560,2620),(1580,2619),(1600,2618),(1620,2618),(1640,2619),(1660,2621),(1680,2623),(1700,2625),(1720,2626),(1735,2625),(1748,2622))
WING={3:[pts((1697,2270),(1701,2285),(1702,2310),(1697,2335),(1688,2355),(1675,2372),(1655,2384),(1640,2393),(1625,2399)),pts((1356,2278),(1355,2300),(1357,2325),(1363,2342),(1375,2360),(1390,2373),(1405,2383),(1425,2392),(1440,2397))]}
def along(c,step=6):
    s=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))]; q=np.arange(0,s[-1],step); c=np.stack([np.interp(q,s,c[:,0]),np.interp(q,s,c[:,1])],-1); t=np.gradient(c,axis=0); n=np.stack([t[:,1],-t[:,0]],-1); return c,n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-9)
def GROUPS(v):
    """(curve, normals, which triangles may be its edge, whether those are drawn alone, how much it counts)"""
    c,n=OUT[v]; far=np.ones(len(c),bool)
    if v in MIDDLE: far=cKDTree(along(MIDDLE[v])[0]).query(c)[0]>14
    g=[(c[far],n[far],np.ones(len(T),bool),False,1.),(*SCALP[v],np.ones(len(T),bool),False,.25)]
    if v in MIDDLE: s=1 if v==7 else -1; g+=[(*along(MIDDLE[v]),MID,True,1.),(*along(CHEEK[v]),(G3[:,0]*s>2.2)&(G3[:,2]>3)&~NOSE[T].any(1),False,1.)]
    if v==3: g.append((*along(SEAM,4),UPPER[T].all(1),True,2.))
    for w_ in WING.get(v,[]): g.append((*along(w_,4),NOSE[T].all(1),True,1.))
    return g
GR={v:GROUPS(v) for v in VIEWS}
def matches(X,v):
    """Points of the model's own edges in a view, paired with the photograph's: (triangle, barycentric, photo point, normal, weight)."""
    with torch.no_grad(): p,z=proj(X,pose[v])
    s=.25; P=(p.numpy()*s).astype(float); z=z.numpy().astype(float); w,h=int(W*s),int(H*s); R=[]; whole=None
    def edges(T_):
        t,bb,cc,D=raster(P,z,T_,w,h); on=t>=0; D=np.where(on,D,1e3); m=D.copy()
        for ax,k in ((0,1),(0,-1),(1,1),(1,-1)): m=np.maximum(m,np.roll(D,k,ax))
        e=on&(m-D>.4); y,x=np.where(e); return t[y,x],bb[y,x],cc[y,x],(np.stack([x,y],-1)+.5)/s
    for c,n,may,alone,g in GR[v]:
        if alone: ids=np.where(may)[0]; t,b1,b2,q=edges(T[may]); t=ids[t]
        else:
            if whole is None: whole=edges(T)
            t,b1,b2,q=whole; k=may[t]; t,b1,b2,q=t[k],b1[k],b2[k],q[k]
        if not len(q) or not len(c): continue
        d,i=cKDTree(q).query(c); ok=d<(400 if may.all() else 40 if g>1 else 120); i=i[ok]; R.append((T[t[i]],np.stack([1-b1[i]-b2[i],b1[i],b2[i]],-1),c[ok],n[ok],np.full(ok.sum(),g)))
    return [torch.tensor(np.concatenate([r[k] for r in R]).astype(np.int64 if k==0 else np.float32)) for k in range(5)]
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
