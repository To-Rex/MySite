# After the anatomical fit: bends the head freely, as little as it can, onto curves traced by hand, the ears, the outlines, and whatever pairs of points there are.
import sys, scipy.sparse as sp, scipy.sparse.linalg as spl
from scipy.sparse.csgraph import dijkstra
import fit
from fit import *
f4=F4[:11144]; E=np.concatenate([np.stack([f4[:,a],np.where(f4[:,b_]<0,f4[:,0],f4[:,b_])],-1) for a,b_ in((0,1),(1,2),(2,3),(3,0))]); E=E[(E>=0).all(1)&(E[:,0]!=E[:,1])]; E=np.unique(np.sort(E,1),axis=0)
A=sp.coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),(NV,NV)); A=(A+A.T).tocsr(); deg=np.asarray(A.sum(1)).ravel(); L1=sp.diags(np.where(deg>0,1.,0))-sp.diags(1/np.maximum(deg,1))@A; L2=(L1@L1).tocsr()
el=np.linalg.norm(B[E[:,0]]-B[E[:,1]],axis=1); G=sp.coo_matrix((el,(E[:,0],E[:,1])),(NV,NV)); G=(G+G.T).tocsr()
def path(vs):
    out=[vs[0]]
    for a,c in zip(vs[:-1],vs[1:]):
        _,pr=dijkstra(G,indices=a,return_predecessors=True); q=[c]
        while q[-1]!=a: q.append(pr[q[-1]])
        out+=q[::-1][1:]
    return np.array(out)
g=lambda ox,oy,k,sy,P:np.array([(ox+x/k,oy+(y-sy)/k) for x,y in P],float)
eR=lambda P:g(1118,1899,4,0,P); eL=lambda P:g(1632,1917,4,764,P); lp=lambda P:g(1262,2501,2.4,1516,P)
l=lambda *i:[L68[k] for k in i]
CURVES={3:[
 (path(l(36,37,38,39)),eR([(195,403),(240,345),(300,285),(370,235),(440,205),(520,190),(600,190),(680,205),(750,240),(820,290),(890,345),(950,390),(1010,420),(1078,458)])),
 (path(l(39,40,41,36)),eR([(1078,458),(1040,462),(950,466),(860,460),(790,464),(720,482),(640,497),(540,502),(440,502),(360,490),(290,465),(230,430),(195,403)])),
 (path(l(42,43,44,45)),eL([(200,1202),(235,1150),(290,1110),(340,1080),(400,1045),(450,1010),(510,978),(580,955),(660,950),(740,960),(820,985),(890,1020),(960,1065),(1030,1115),(1080,1160),(1105,1192)])),
 (path(l(45,46,47,42)),eL([(1105,1192),(1050,1198),(990,1216),(920,1235),(850,1246),(780,1252),(700,1256),(620,1251),(540,1240),(470,1223),(400,1213),(330,1206),(260,1206),(200,1202)])),
 (path(l(48,49,50,51,52,53,54)),lp([(80,1797),(170,1785),(240,1750),(310,1715),(390,1675),(440,1660),(500,1680),(560,1700),(615,1715),(680,1710),(740,1690),(790,1685),(860,1705),(930,1735),(1000,1760),(1080,1790),(1160,1810)])),
 (path(l(54,55,56,57,58,59,48)),lp([(1160,1810),(1120,1830),(1070,1860),(1000,1910),(930,1970),(860,2010),(780,2035),(700,2050),(620,2052),(540,2050),(460,2035),(380,2000),(300,1940),(230,1880),(170,1830),(80,1797)])),
 (path(l(60,61,62,63,64)),SEAM),(path(l(64,65,66,67,60)),SEAM[::-1]-[0,3])]}
# the nose: the front rims of the nostrils, and the wings' lower edge as it curls in under them
arch=[4779,4778,4783,5012,4975,4577,5500,4594]; wing=[4866,4867,4868,4869,4870,4871]
CURVES[3]+=[(path(arch),pts((1395,2347),(1401,2340),(1411,2334),(1425,2333),(1440,2336),(1455,2340),(1468,2347),(1478,2352),(1488,2357),(1500,2366))),(path(mir[arch]),pts((1650,2358),(1645,2353),(1635,2347),(1620,2343),(1600,2342),(1580,2343),(1566,2347),(1554,2356),(1545,2366))),
 (path(wing),pts((1356,2318),(1358,2329),(1363,2342),(1375,2360),(1390,2373),(1405,2383),(1422,2391))),(path(mir[wing]),pts((1701,2318),(1697,2335),(1688,2355),(1675,2372),(1655,2384),(1640,2393)))]
# and the floor of each nostril, as high as it is seen
sill=[4615,4613,4614,4988,4951]
CURVES[3]+=[(path(sill),pts((1403,2355),(1418,2359),(1437,2361),(1460,2360),(1478,2357))),(path(mir[sill]),pts((1643,2363),(1625,2367),(1602,2368),(1582,2364),(1564,2358)))]
# the edge of the jaw and the chin over the neck: only how far across it, not where along it
jaw=path(l(4,5,6,7,8,9,10,11,12))
JAW={3:pts((1100,2720),(1123,2757),(1157,2800),(1187,2843),(1217,2887),(1257,2927),(1297,2967),(1343,3000),(1390,3027),(1450,3043),(1503,3048),(1557,3047),(1610,3037),(1663,3017),(1717,2987),(1763,2950),(1810,2910),(1850,2870),(1890,2823),(1923,2780),(1947,2747)),
     2:pts((1083,2703),(1117,2750),(1157,2790),(1190,2837),(1230,2880),(1277,2920),(1323,2953),(1377,2983),(1437,3000),(1500,3007),(1563,3002),(1623,2987),(1677,2963),(1730,2927),(1783,2873),(1830,2823),(1870,2770),(1910,2717))}
rim=path([EAR[i] for i in (0,9,1,2,10,3)])
CURVES[7]=[(rim,np.array([(1375,1392),(1410,1382),(1455,1392),(1490,1425),(1512,1475),(1521,1530),(1518,1590),(1508,1640),(1494,1680),(1475,1715),(1440,1760),(1400,1800),(1352,1822),(1335,1812)],float))]
CURVES[5]=[(mir[rim],np.array([(1425,1682),(1393,1675),(1350,1685),(1310,1715),(1285,1760),(1275,1820),(1280,1880),(1292,1930),(1318,1975),(1355,2020),(1400,2062),(1450,2088),(1470,2078)],float))]
def dense(c,n=400): s=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))]; q=np.linspace(0,s[-1],n); return np.stack([np.interp(q,s,c[:,0]),np.interp(q,s,c[:,1])],-1)
def rows(X,v,pose_v,extra=()):
    """Constraints of one view: triangles, barycentrics, targets, normals (or nan for both axes), weights in 1/px."""
    with torch.no_grad(): p=proj(torch.tensor(X,dtype=torch.float32),pose_v)[0].numpy()
    R=[]
    for vs,c in CURVES.get(v,[]):
        q=dense(c); s=np.r_[0,np.cumsum(np.hypot(*np.diff(p[vs],axis=0).T))]; s/=s[-1]+1e-9; d,i=cKDTree(q).query(p[vs]); t=np.gradient(q,axis=0)[i]; n=np.stack([t[:,1],-t[:,0]],-1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
        R.append((np.stack([vs]*3,-1),np.tile([1.,0,0],(len(vs),1)),q[i],n,np.full(len(vs),.5)))
        e=q[(s*(len(q)-1)).astype(int)]; R.append((np.stack([vs]*3,-1),np.tile([1.,0,0],(len(vs),1)),e,np.full((len(vs),2),np.nan),np.full(len(vs),.06)))
    if v in JAW: d,i=cKDTree(q:=dense(JAW[v])).query(p[jaw]); t=np.gradient(q,axis=0)[i]; n=np.stack([t[:,1],-t[:,0]],-1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; k=(i>3)&(i<len(q)-4); R.append((np.stack([jaw[k]]*3,-1),np.tile([1.,0,0],(k.sum(),1)),q[i][k],n[k],np.full(k.sum(),.03)))
    if v in lm:
        k=np.array(range(17,68)) if v!=3 else np.array(range(17,36)); i=np.array(L68)[k]; w_=np.where(k<27,.03,np.where(k<31,.12,np.where(k<36,.02,.08))); R.append((np.stack([i]*3,-1),np.tile([1.,0,0],(len(i),1)),lm[v][np.array(MP68)[k]],np.full((len(i),2),np.nan),w_))
    elif v in side:
        i=np.array([a for a,_ in side[v]]); R.append((np.stack([i]*3,-1),np.tile([1.,0,0],(len(i),1)),np.array([c for _,c in side[v]],float),np.full((len(i),2),np.nan),np.where(np.arange(len(i))<11,.12,.05)))
    m=[a.numpy() for a in matches(torch.tensor(X,dtype=torch.float32),v)]; R.append((m[0],m[1],m[2],m[3],np.where(m[4]>1,.4,np.where(m[4]==1,.14,.04))))
    R+=list(extra)
    return [np.concatenate([r[k] for r in R]) for k in range(5)]
# How the skin resists: as a thin plate, by its curvature over its area, so that how closely the mesh is woven does not matter. Plain skin is stiff; lips, lids, nostrils and ears are not.
def plate(X):
    I=[];J=[];C=[]; A3=np.zeros(NV)
    for a,b_,c in ((0,1,2),(1,2,0),(2,0,1)):
        u=X[T[:,a]]-X[T[:,c]]; w=X[T[:,b_]]-X[T[:,c]]; ar=np.linalg.norm(np.cross(u,w),axis=1); k=np.clip((u*w).sum(1)/np.maximum(ar,1e-6),.05,4)/2; I+=[T[:,a],T[:,b_]]; J+=[T[:,b_],T[:,a]]; C+=[k,k]; np.add.at(A3,T[:,a],ar/6)
    Q=sp.coo_matrix((np.concatenate(C),(np.concatenate(I),np.concatenate(J))),(NV,NV)).tocsr(); return sp.diags(np.asarray(Q.sum(1)).ravel())-Q,np.maximum(A3,1e-3)
S_,AREA=plate(B[:NV]); soft=np.zeros(NV); soft[LIPS]=1; soft[4550:5511]=1; soft[dijkstra(G,indices=np.r_[rim,mir[rim]],min_only=True)<1.7]=1; soft[np.unique(np.concatenate([path(l(36,37,38,39,40,41,36)),path(l(42,43,44,45,46,47,42))]))]=1
for _ in range(3): soft=np.maximum(soft*(soft==1),(A@soft)/np.maximum(deg,1))
def stiff(plain,fine): return np.exp(np.log(plain)*(1-soft)+np.log(fine)*soft)
def solve(X0,off,D,pose,lam=(40.,1.),lam1=2.,mu=.1,extra={},views=VIEWS,it=1,cloud=None):
    AA=sp.csr_matrix((3*NV,3*NV)); bb=np.zeros(3*NV); st={}
    for v in views:
        X=X0+D+off[v]; t,bc,c,n,w=rows(X,v,pose[v],extra.get(v,())); R=rodr(pose[v][:3]).numpy().astype(float); q=(X[t]*bc[...,None]).sum(1); Y=q@R.T+pose[v][3:6].numpy(); z=-Y[:,2]; FOC=float(pose[v][6]) if len(pose[v])>6 else fit.FOC
        J=np.zeros((len(t),2,3)); J[:,0,0]=FOC/z; J[:,0,2]=FOC*Y[:,0]/z**2; J[:,1,1]=-FOC/z; J[:,1,2]=-FOC*Y[:,1]/z**2; J=J@R
        p=np.stack([W/2+FOC*Y[:,0]/z,H/2-FOC*Y[:,1]/z],-1); r=c-p
        two=np.isnan(n[:,0]); k1=np.where(~two)[0]; k2=np.where(two)[0]
        Jr=np.concatenate([(J[k1]*n[k1][:,:,None]).sum(1),J[k2,0],J[k2,1]]); rr=np.concatenate([(r[k1]*n[k1]).sum(1),r[k2,0],r[k2,1]]); ix=np.concatenate([k1,k2,k2]); ww=w[ix]
        ww=ww/np.sqrt(1+(rr*ww/2.)**2)
        I=np.repeat(np.arange(len(ix)),9); co=(t[ix][:,:,None]*3+np.arange(3)).reshape(-1); va=(bc[ix][:,:,None]*Jr[:,None,:]*ww[:,None,None]).reshape(-1)
        S=sp.csr_matrix((va,(I,co)),(len(ix),3*NV)); AA=AA+S.T@S; Dv=D.reshape(-1); bb+=S.T@(rr*ww+S@Dv); st[v]=(round(float(np.abs(rr[:len(k1)]).mean()),1),round(float(np.abs(rr[len(k1):]).mean()),1))
    if cloud is not None:  # points measured in space: (triangle's corners, barycentrics, point, normal, weight in 1/cm)
        t,bc,Q,n,w=cloud; q=((X0+D)[t]*bc[...,None]).sum(1); rr=((Q-q)*n).sum(1); w=w/np.sqrt(1+(rr/.12)**2); S=sp.csr_matrix(((bc[:,:,None]*n[:,None]*w[:,None,None]).reshape(-1),(np.repeat(np.arange(len(t)),9),(t[:,:,None]*3+np.arange(3)).reshape(-1))),(len(t),3*NV)); AA=AA+S.T@S; bb+=S.T@(rr*w+S@D.reshape(-1)); st['cloud']=np.percentile(np.abs(rr),[50,90]).round(3).tolist()
    Rg=sp.kron(S_.T@sp.diags(stiff(*lam)/AREA)@S_+lam1*S_+mu**2*sp.eye(NV),sp.eye(3)); D=spl.spsolve((AA+Rg).tocsc(),bb).reshape(-1,3); return D,st
def repose(X,v,p0,extra=()):
    from scipy.optimize import least_squares
    t,bc,c,n,w=rows(X,v,p0,extra); q=(X[t]*bc[...,None]).sum(1); two=np.isnan(n[:,0]); n0=np.nan_to_num(n)
    from scipy.spatial.transform import Rotation as Ro
    def res(p): Y=q@Ro.from_rotvec(p[:3]).as_matrix().T+p[3:6]; z=-Y[:,2]; FOC=p[6] if len(p)>6 else fit.FOC; r=np.stack([W/2+FOC*Y[:,0]/z,H/2-FOC*Y[:,1]/z],-1)-c; return np.concatenate([(r*n0).sum(1)[~two]*w[~two],r[two,0]*w[two],r[two,1]*w[two]])
    return torch.tensor(least_squares(res,p0.numpy().astype(float),loss='soft_l1',x_scale=[.05]*3+[1]*3).x,dtype=torch.float32)
def load():
    d=torch.load('w/fit.pt'); wi.data=d['wi']; [we[k].data.copy_(v) for k,v in d['we'].items()]
    with torch.no_grad(): S={v:shape(v).numpy().astype(float) for v in VIEWS}
    return S[3],{v:S[v]-S[3] for v in VIEWS},dict(d['pose'])
if __name__=='__main__':
    X0,off,ps=load(); D=np.zeros_like(X0)
    for k in range(5):
        pose.update(ps); D,st=solve(X0,off,D,ps);
        for v in VIEWS: ps[v]=repose(X0+D+off[v],v,ps[v])
        print(k,st,'max bend cm',round(float(np.linalg.norm(D,axis=1).max()),2),flush=True)
    np.savez('w/free.npz',X0=X0,D=D,**{f'o{v}':off[v] for v in VIEWS},**{f'p{v}':ps[v].numpy() for v in VIEWS})
