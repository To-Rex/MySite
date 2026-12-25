# where each photograph with the eyes shut was taken from: `start` by the points of the face, `refine` by the spots of skin match.py found in it
from showfit import *; from scipy.optimize import least_squares; from scipy.ndimage import map_coordinates
lm={int(k):np.array(v) for k,v in json.load(open('w/lm36.json')).items()}
SIZE={36:(2316,3088),37:(2316,3088)}; q0=G[np.array(L68)]
def pnp(q,c,f,W,H,r0,w,free):
    def res(p): Y=q@Ro.from_rotvec(p[:3]).as_matrix().T+p[3:6]; z=-Y[:,2]; ff=f*(1+p[6]) if free else f; return np.r_[((np.stack([W/2+ff*Y[:,0]/z,H/2-ff*Y[:,1]/z],-1)-c)*w[:,None]).ravel(),([p[6]*1000] if free else [])]
    best=None
    for r in r0:
        s=least_squares(res,[*r,0,0,-45]+([0.] if free else []),loss='soft_l1',f_scale=6,x_scale=[.05]*3+[1]*3+([.02] if free else []))
        if best is None or s.cost<best.cost: best=s
    p=best.x; e=np.linalg.norm(res(p)[:2*len(q)].reshape(-1,2)/w[:,None],axis=1); return np.r_[p[:6],f*(1+(p[6] if free else 0))],e
starts=[Ro.from_euler('xyz',a).as_rotvec() for a in ((0,0,0),(.6,0,0),(-.6,0,0),(0,.6,0),(0,-.6,0),(0,1.2,0),(0,-1.2,0))]
def start():
    out={}
    for v,m in lm.items():
        im=Image.open(f'raw/{v}.jpg'); f35=im.getexif().get_ifd(0x8769).get(41989) or 26; W,H=SIZE.get(v,(3024,4032)); f=f35*np.hypot(W,H)/np.hypot(36,24)
        w=np.r_[np.full(17,.05),np.full(10,.3),np.full(9,1.),np.full(12,.0),np.full(20,.5)]; w[[36,39,42,45]]=.3; c=m[MP68]
        for ff in (False,True):
            p,e=pnp(q0,c,f,W,H,starts,w+1e-6,ff); print(v,'f',round(p[6]),p.round(2),'nose',e[27:36].mean().round(1),'corners',e[[36,39,42,45]].mean().round(1),'mouth',e[48:].mean().round(1),'far',np.linalg.norm(p[3:6]).round(1))
        out[f'p{v}']=p
    np.savez('w/cam36.npz',**out)
HFc=tri(F4[FACE]).astype(np.int64); TT=tri(T4[FACE]); AT=None
def atlas():
    global AT
    if AT is None: AT=np.load('w/atlas.npz')['face'].astype(np.float32)
    return AT
def ren(q,W,H,k=.5,X=None):
    X=G if X is None else X; r=Ro.from_rotvec(q[:3]).as_matrix(); Y=X@r.T+q[3:6]; z=-Y[:,2]; P=np.stack([W/2+q[6]*Y[:,0]/z,H/2-q[6]*Y[:,1]/z],-1)*k; w,h=int(W*k),int(H*k)
    ok=(z[HFc]>5).all(1); f=HFc[ok]; tt=TT[ok]; t,b,c,_=raster(P,z,f,w,h); on=t>=0; B_=np.stack([1-b[on]-c[on],b[on],c[on]],-1); iz=1/z[f[t[on]]]; B_=B_*iz; B_/=B_.sum(1,keepdims=True)
    u=(UV[tt[t[on]]]*B_[...,None]).sum(1); a=atlas(); S_=a.shape[0]; col=np.stack([map_coordinates(a[...,i],[S_-u[:,1]*S_-.5,u[:,0]*S_-.5],order=1,mode='nearest') for i in range(3)],-1); N=normals(X[:11248],HFc); n=(N[f[t[on]]]*B_[...,None]).sum(1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    pos=(X[f[t[on]]]*B_[...,None]).sum(1); e=-r.T@q[3:6]-pos; d=np.linalg.norm(e,axis=1); cs=np.clip((n*e).sum(1)/d,.05,1); im=np.zeros((h,w,3),np.float32); im[on]=col*cs[:,None]; pp=np.full((h,w,3),np.nan,np.float32); pp[on]=pos; return im,pp
def see(v,p):
    """Writes the head as that photograph would show it, and which place of it each pixel is, for match.py."""
    W,H=SIZE.get(v,(3024,4032)); im,pp=ren(p,W,H); k=np.percentile(im[im.sum(-1)>0],99); Image.fromarray((np.clip(im/k,0,1)**(1/2.2)*255).astype(np.uint8)).save(f'w/r{v}.png'); np.save(f'w/r{v}.npy',pp)
def refine(v,p):
    eyec=[np.array(e['center']) for e in EY]
    W,H=SIZE.get(v,(3024,4032)); m=np.load(f'w/m{v}.npy'); pp=np.load(f'w/r{v}.npy'); i=m[:,:2].astype(int); q=pp[i[:,1],i[:,0]]; ok=np.isfinite(q).all(1); far=np.min([np.linalg.norm(q-c,axis=1) for c in eyec],0); ok&=(far>2.6)&(q[:,1]>-4.5)|(ok&(far>2.6)&(np.abs(q[:,0])>3)&(q[:,1]>-7)); q=q[ok]; c=m[ok,2:4]*2
    # the camera most of them agree on, out of five at a time
    best=(-1,None); rng=np.random.default_rng(1)
    def res(p,q,c): Y=q@Ro.from_rotvec(p[:3]).as_matrix().T+p[3:6]; z=-Y[:,2]; return np.stack([W/2+p[6]*Y[:,0]/z,H/2-p[6]*Y[:,1]/z],-1)-c
    f0=p[6]
    for _ in range(400):
        j=rng.choice(len(q),5,replace=False); s=least_squares(lambda x:np.r_[res(np.r_[x,f0],q[j],c[j]).ravel(),(x-p[:6])*[20,20,20,3,3,3]],p[:6],method='lm',max_nfev=40); n=(np.linalg.norm(res(np.r_[s.x,f0],q,c),axis=1)<9).sum()
        if n>best[0]: best=(n,s.x)
    x=np.r_[best[1],f0]
    for lim in (12,8,6,5):
        k=np.linalg.norm(res(x,q,c),axis=1)<lim; s=least_squares(lambda y:np.r_[res(np.r_[y[:6],f0*(1+y[6])],q[k],c[k]).ravel(),y[6]*2000],np.r_[x[:6],x[6]/f0-1],loss='soft_l1',f_scale=2.,x_scale=[.02]*3+[.5]*3+[.02]); x=np.r_[s.x[:6],f0*(1+s.x[6])]
    e=np.linalg.norm(res(x,q,c),axis=1); print(v,'of',len(q),'agree',k.sum(),'px',np.percentile(e[k],[50,90]).round(2),x.round(3),'spread',q[k].std(0).round(1),flush=True); return x
if __name__=='__main__':
    if sys.argv[1]=='start': start()
    C=dict(np.load('w/cam36.npz'))
    if sys.argv[1]=='refine': C={k:refine(int(k[1:]),p) for k,p in C.items()}; np.savez('w/cam36.npz',**C)
    for k,p in C.items(): see(int(k[1:]),p)
