# The head's shape from what was measured: the cloud of points, the curves traced by hand, the outlines; the cameras are those of the bundle.
from free import *
import free
from cmp import *
# the ears in the later photographs: the notch under the canal and the bump behind it
EARS={11:{5:(712,2508),8:(600,2465)},9:{5:(717,2811)},12:{5:(508,2475)},13:{5:(2315,2548),8:(2425,2490)},10:{5:(2535,2665)}}
RIM={11:pts((424,2066),(439,2037),(467,2016),(499,2005),(530,2005)),110:pts((424,2066),(417,2100),(408,2156),(405,2212),(404,2275),(404,2337),(405,2400),(414,2462),(427,2512),(446,2562),(474,2612),(508,2656),(542,2694),(586,2734),(630,2762),(674,2781),(724,2789)),
 12:pts((472,2020),(437,2030),(419,2056),(414,2094),(416,2156),(417,2212),(414,2262),(403,2319),(394,2375),(387,2412),(384,2462),(387,2525),(392,2594),(403,2637),(425,2675),(456,2703),(487,2722),(525,2726),(556,2719)),
 9:pts((519,2303),(494,2311),(472,2333),(464,2361),(470,2399),(484,2449),(500,2499),(509,2555),(516,2617),(524,2667),(536,2724),(550,2774),(569,2824),(591,2874),(609,2924),(628,2977),(656,3017),(694,3044),(750,3054)),
 13:pts((2475,2059),(2506,2045),(2547,2039),(2581,2047),(2609,2069),(2625,2100),(2631,2131),(2637,2169),(2642,2225),(2647,2275),(2646,2325),(2639,2375),(2631,2425),(2624,2475),(2609,2525),(2591,2569),(2562,2612),(2528,2656),(2500,2697),(2475,2741),(2452,2769),(2411,2800),(2361,2811),(2311,2797)),
 10:pts((2708,2206),(2724,2192),(2749,2189),(2780,2197),(2802,2222),(2808,2250),(2802,2294),(2796,2337),(2791,2381),(2785,2437),(2776,2487),(2764,2537),(2749,2587),(2727,2637),(2705,2694),(2677,2737),(2658,2775),(2649,2806),(2627,2859),(2601,2881),(2539,2900),(2495,2887),(2464,2862)),
 17:pts((2644,2249),(2669,2236),(2694,2233),(2725,2244),(2747,2269),(2756,2306),(2766,2356),(2775,2406),(2780,2469),(2779,2531),(2775,2587),(2769,2644),(2753,2706),(2728,2775),(2706,2831),(2700,2881),(2684,2931),(2653,2975),(2619,2999),(2581,3006),(2550,2997)),
 22:pts((1159,1495),(1294,1468),(1445,1495),(1546,1579),(1630,1714),(1680,1882),(1720,2083),(1730,2285),(1714,2486),(1680,2654),(1630,2856),(1546,3058),(1462,3226)),
 20:pts((3007,1596),(2890,1579),(2755,1613),(2621,1714),(2520,1848),(2446,2016),(2426,2218),(2436,2419),(2476,2621),(2527,2822),(2604,3024),(2688,3226),(2738,3394)),
 14:pts((915,2112),(907,2125),(906,2142),(913,2162)),140:pts((949,2550),(947,2575),(950,2600),(959,2625))}
near_=dijkstra(G,indices=np.r_[rim,mir[rim]],min_only=True)<1.0; EART=near_[T].all(1)
for v in RIM:
    if v in (20,22): continue  # their cameras come from the ear itself
    u=v//10 if v>=100 else v; GR.setdefault(u,[]).append((*along(RIM[v],5),EART,False,.5 if u in (20,22) else 1.))
EARS[17]={}; EARS[14]={}
def ears(v): m=EARS[v]; i=np.array([(EAR if v in(10,13,17,22) else mir[EAR])[k] for k in m]); return [] if not m else [(np.stack([i]*3,-1),np.tile([1.,0,0],(len(i),1)),np.array([*m.values()],float),np.full((len(i),2),np.nan),np.full(len(i),.12))]
def tidy(G,s,z,k,X,vox=.25):
    """Leaves out what lies on hair, then takes the middle one of the points of each small cube of space."""
    from scipy.ndimage import gaussian_filter
    dark=np.zeros(len(z['Q']),bool)
    for v in set(z['cam']): m=z['cam']==v; g=gaussian_filter(gray(int(v))[::4,::4],2); u=np.clip((z['u'][m]/4).astype(int),0,[755,1007]); y=g[u[:,1],u[:,0]]; f=np.median(y); np.logical_or.at(dark,z['pt'][m],y<f*.62)
    ok=~dark[k]&(G[:,1]>-12.5); t,b,d,n,P=surf(X,G); ok&=np.abs(d)<.6; G,s,d,n=G[ok],s[ok],d[ok],n[ok]
    _,i=np.unique(np.floor(G/vox).astype(int),axis=0,return_inverse=True); i=i.ravel(); o=np.argsort(i); cut=np.r_[0,np.cumsum(np.bincount(i))]; A=[];S=[]
    for a,b_ in zip(cut[:-1],cut[1:]):
        j=o[a:b_]
        if len(j)<3: continue
        m=np.median(G[j],0); e=np.median(np.abs(d[j]-np.median(d[j])))*1.5; A.append(m); S.append(np.hypot(e,.03)/np.sqrt(min(len(j),6))+.012)
    A,S=np.array(A),np.array(S); q=cKDTree(A).query(A,k=9)[1]; d=surf(X,A)[2]; keep=np.abs(d-np.median(d[q],1))<.07; print('cloud',len(G),'->',keep.sum(),'cubes; how sure, cm',np.percentile(S[keep],[10,50,90]).round(3)); return A[keep],S[keep]
def cams(z,c):
    out={}
    for k in z:
        if k[0]=='p' and k[1:].isdigit():
            p=z[k]; R=Ro.from_rotvec(p[:3]).as_matrix(); Rn=R@c['R'].T; t=c['sc']*p[3:6]-Rn@c['t']; out[int(k[1:])]=np.r_[Ro.from_matrix(Rn).as_rotvec(),t,p[6]]
    return out
def bend(X0,D,PV,G,s,rounds=8,lam=(6.,1.),k3=.6,off=None,views=(2,3,5,7,*EARS),say=True,extra={}):
    extra={**{v:ears(v) for v in EARS},**extra}
    off=off or {v:np.zeros_like(X0) for v in views}; P={v:torch.tensor(PV[v],dtype=torch.float32) for v in views}
    for v in views: fit.pose[v]=P[v]
    w=k3/np.maximum(s,.015)
    for k in range(rounds):
        t,b,d,n,_=surf((X0+D),G); ok=np.abs(d)<.9; D,st=solve(X0,off,D,P,lam=lam,extra=extra,views=views,cloud=(Tall[t[ok]],b[ok],G[ok],n[ok],w[ok]))
        if say and k in (0,rounds-1): print(k,st,'max bend',np.linalg.norm(D,axis=1).max().round(2),flush=True)
    return D
if __name__=='__main__':
    z=dict(np.load('w/ba.npz')); c=dict(np.load('w/cloud.npz')); PV=cams(z,c); PV.update({v:np.load(f'w/ec{v}.npy') for v in (20,22)}); G,s=c['G'],c['s']; T0=time.time(); X0=X3[:NV].copy(); lam=(float(sys.argv[2]),1.) if len(sys.argv)>2 else (15.,1.)
    D=np.load(sys.argv[1])['X']-X0 if len(sys.argv)>1 else np.zeros_like(X0)
    if len(sys.argv)>3:  # the anatomical shape nearest to what was found: what is left to bend is then small and smooth
        Xn=X0+D; wv=np.where(np.arange(NV)<9409,1.,.6)*np.sqrt(AREA/np.median(AREA)).clip(.3,3); wv[Xn[:,1]<-13]*=.1; Mm=np.concatenate([Mi.numpy(),Me.numpy()*.5]).T.astype(np.float64); W3=np.repeat(wv,3)
        def frame(A,B_,w): s_,R_,t_=similar(A,B_,w); return s_*A@R_.T+t_
        B0=B[:NV]
        for _ in range(4): Bs=frame(B0+0,Xn,wv**2) if _==0 else Bs; s_,R_,t_=similar(B0+(Mm@cw).reshape(-1,3) if _ else B0,Xn,wv**2); target=((Xn-t_)@R_/s_-B0).reshape(-1); H_=(Mm*W3[:,None]).T@(Mm*W3[:,None])+float(sys.argv[3])*np.eye(Mm.shape[1]); cw=np.linalg.solve(H_,(Mm*W3[:,None]).T@(target*W3))
        X0=s_*(B0+(Mm@cw).reshape(-1,3))@R_.T+t_; D=Xn-X0; print('anatomical shape: scale',round(s_,3),'left over cm',np.percentile(np.linalg.norm(D,axis=1),[50,90,99]).round(2),'numbers up to',np.abs(cw).max().round(1))
    k=s<.15; A,S=tidy(G[k],s[k],z,c['k'][k],X0+D)
    for l,cut in ((600.,.12),(150.,.08),(lam[0],None)):
        D=bend(X0,D,PV,A,S,rounds=3 if cut else 5,lam=(l,float(sys.argv[4]) if len(sys.argv)>4 else 2.),say=not cut)
        if cut: d=surf(X0+D,A)[2]; q=cKDTree(A).query(A,k=13)[1]; bad=np.abs(d)>cut; print('stiff',l,'left out',bad.sum(),'of',len(bad),'at',A[bad].mean(0).round(1)); A,S=A[~bad],S[~bad]
    print(round(time.time()-T0))
    np.savez('w/stereo2.npz',X=X0+D,G=A,s=S,**{f'p{v}':p for v,p in PV.items()})
