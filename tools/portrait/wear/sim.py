# Cloth: a garment is made finer, and let hang on the shape that stands, from the lengths it was cut with. Position-based, everything at once and averaged.
from cloth import *
import scipy.sparse as sp, time
def tri_of(g):
    F=[];T_=[]
    for f,ft in zip(g['F'],g['FT']):
        if len(f)==4: F+=[[f[0],f[1],f[2]],[f[0],f[2],f[3]]]; T_+=[[ft[0],ft[1],ft[2]],[ft[0],ft[2],ft[3]]]
        elif len(f)==3: F.append(f); T_.append(ft)
    F=np.array(F); T_=np.array(T_); ok=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2]); return F[ok],T_[ok]
def mask(n,F,smooth=True):
    """One of Loop's subdivisions, as a matrix, and the triangles after it."""
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); opp=np.concatenate([F[:,2],F[:,0],F[:,1]]); s=np.sort(e,1); u,inv,cnt=np.unique(s,axis=0,return_inverse=True,return_counts=True); inv=inv.reshape(-1); m=len(u); edge=cnt!=2
    r=np.concatenate([np.arange(m)]*2); c=u.T.reshape(-1); w=np.where(edge,.5,.375)[r]; O=sp.coo_matrix((np.where(edge[inv],0,.125),(inv,opp)),shape=(m,n)); E=(sp.coo_matrix((w,(r,c)),shape=(m,n))+O).tocsr()
    if not smooth: E=sp.coo_matrix((np.full(2*m,.5),(r,c)),shape=(m,n)).tocsr()
    b=np.zeros(n,bool); b[u[edge].reshape(-1)]=1; A=sp.coo_matrix((np.ones(2*m),(np.r_[u[:,0],u[:,1]],np.r_[u[:,1],u[:,0]])),shape=(n,n)).tocsr(); d=np.maximum(np.asarray(A.sum(1)).ravel(),1); beta=np.where(d==3,3/16,3/(8*d)); inn=sp.diags(np.where(b,0,1-d*beta))+sp.diags(np.where(b,0,beta))@A
    ue=u[edge]; Ab=sp.coo_matrix((np.ones(2*len(ue)),(np.r_[ue[:,0],ue[:,1]],np.r_[ue[:,1],ue[:,0]])),shape=(n,n)).tocsr(); db=np.asarray(Ab.sum(1)).ravel(); two=b&(db==2); bd=sp.diags(np.where(two,.75,np.where(b,1,0)))+sp.diags(np.where(two,.125,0))@Ab
    S=sp.vstack([(inn+bd) if smooth else sp.eye(n),E]).tocsr(); f3=len(F); m0,m1,m2=n+inv[:f3],n+inv[f3:2*f3],n+inv[2*f3:]; return S,np.concatenate([np.stack([F[:,0],m0,m2],1),np.stack([m0,F[:,1],m1],1),np.stack([m2,m1,F[:,2]],1),np.stack([m0,m1,m2],1)])
def loop(n,F,T_,nt,smooth=True):
    """The places, and the picture's in the same way, its seams for edges: or stripes would go in waves."""
    S,F2=mask(n,F,smooth); ST,T2=mask(nt,T_,smooth); return S,F2,ST,T2
def hemmed(X,F,times=10):
    """The edges of the cloth run smooth."""
    e=np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1); u,c=np.unique(e,axis=0,return_counts=True); n=len(X); A=lambda e:(lambda M:sp.diags(1/np.maximum(np.asarray(M.sum(1)).ravel(),1))@M)(sp.coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(n,n)).tocsr()); rim=u[c==1]; on=np.zeros(n,bool); on[rim.reshape(-1)]=1; Ab,Aa=A(rim),A(u); two=on&(np.bincount(rim.reshape(-1),minlength=n)==2); Y=X.copy()
    for _ in range(times): Y=np.where(two[:,None],.5*Y+.5*(Ab@Y),Y); near=(Aa@on.astype(float)>0)&~on; Y=np.where(near[:,None],.7*Y+.3*(Aa@Y),Y)
    return Y
def finer(g,times,smooth=True):
    F,T_=tri_of(g); P=g['P']; W_=g['W']; t=g['T']
    # what was modelled in one place is one place: seams in the picture are none in the cloth
    for _ in range(times): S,F,ST,T_=loop(len(P),F,T_,len(t),smooth); P=S@P; W_=S@W_; t=ST@t
    return dict(g,P=P,W=W_,T=t,F3=F,FT3=T_)
LIMBS=[[ix[b] for b in ix if b.endswith('.'+s) and b.startswith(k)] for s in 'LR' for k in (('upperarm','lowerarm','wrist','finger','metacarpal','shoulder'),('upperleg','lowerleg','foot','toe'))]
def limb(W_):
    """Which limb a corner belongs to, 1 to 4, or 0 for the trunk: a sleeve lies on its arm, whatever else is near."""
    s=np.stack([W_[:,i].sum(1) for i in LIMBS],1); return np.where(s.max(1)>.5,s.argmax(1)+1,0)
class Solid:
    """What cloth lies on: the shape that stands, or a garment under this one."""
    def __init__(s,P,F,out=.35,W_=None,level=False):
        from scipy.spatial import cKDTree
        g=dict(P=P,W=np.zeros((len(P),1)) if W_ is None else W_,T=np.zeros((1,2)),F=F.tolist(),FT=np.zeros_like(F).tolist()); g=finer(g,1); N=normals(g['P'],g['F3']); used=np.unique(g['F3'])
        if level:
            # What goes over it is only ever pushed outwards: by a waistband's own edge it would be dragged up or down.
            r=(g['P']-[0,0,-2])*[1,0,1]; r/=np.linalg.norm(r,axis=1,keepdims=True)+1e-9; N=N*[1,0,1]; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9; N=np.where(((N*r).sum(1)<.3)[:,None]&(g['P'][:,1:2]>-85),r,N)
        s.out=out; s.of={}; l=limb(g['W'][used]) if W_ is not None else np.zeros(len(used),int); P=g['P'][used]; N=N[used]
        for k in range(5 if W_ is not None else 1):
            m=np.ones(len(l),bool) if W_ is None else (l==k)|((l==0)&(k in(2,4)))|((k==0)&((l==2)|(l==4)))|((k in(1,3))&(l==0)&(P[:,1]>-24)&(np.abs(P[:,0])>10)); s.of[k]=(cKDTree(P[m]),P[m],N[m])
    def near(s,X,lab=None):
        q=np.zeros_like(X); n=np.zeros_like(X); dd=np.full(len(X),99.)
        for k,(t,P,N) in s.of.items():
            m=np.ones(len(X),bool) if lab is None or len(s.of)==1 else lab==k
            if not m.any(): continue
            d,i=t.query(X[m],k=4,workers=2); w=1/(d+.05)**2; w/=w.sum(1,keepdims=True); q[m]=(P[i]*w[...,None]).sum(1); nn=(N[i]*w[...,None]).sum(1); n[m]=nn/(np.linalg.norm(nn,axis=1,keepdims=True)+1e-9); dd[m]=d[:,0]
        return q,n,dd
def settle(P0,X,F,pin,solids,steps=160,g=.02,bend=.25,ease=1.,stick=.4,iters=8,follow=0.,push=.35,lab=None):
    """P0: as it was cut; X: where it starts; pin 0..1: how much a corner stays where the bones put it."""
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); opp=np.concatenate([F[:,2],F[:,0],F[:,1]]); s=np.sort(e,1); u,inv=np.unique(s,axis=0,return_inverse=True); inv=inv.reshape(-1); o=np.argsort(inv,kind='stable'); i2=inv[o]; same=np.where(i2[1:]==i2[:-1])[0]; B=np.stack([opp[o[same]],opp[o[same+1]]],1)
    E=np.concatenate([u,B]); L=np.linalg.norm(P0[E[:,0]]-P0[E[:,1]],axis=1)*ease; k=np.r_[np.ones(len(u)),np.full(len(B),bend)]; free=1-pin; wi,wj=free[E[:,0]],free[E[:,1]]; ws=np.maximum(wi+wj,1e-6); n=len(X)
    I=np.r_[E[:,0],E[:,1]]; G=sp.coo_matrix((np.ones(len(I)),(I,np.arange(len(I)))),shape=(n,len(I))).tocsr(); cnt=np.maximum(np.asarray(sp.coo_matrix((np.r_[k,k],(I,np.zeros(len(I),int))),shape=(n,1)).todense()).ravel(),1); X=X.copy(); start=X.copy(); V_=np.zeros_like(X)
    for st in range(steps):
        damp=.90 if st<steps*.7 else .6; V_*=damp; V_[:,1]-=g*free; Y=X+V_*free[:,None]
        if st%4==0: near=[(so,)+so.near(Y,lab) for so in solids]
        for it in range(iters):
            d=Y[E[:,0]]-Y[E[:,1]]; l=np.linalg.norm(d,axis=1)+1e-9; c=(k*(l-L)/l/ws)[:,None]*d; Y+=(G@np.concatenate([-c*wi[:,None],c*wj[:,None]]))*(1.5/cnt)[:,None]
            if follow: Y+=(start-Y)*follow
            for so,q,nn,dd in near:
                h=((Y-q)*nn).sum(1); lack=np.where((h<so.out)&(h>-6)&(dd<8),so.out-h,0)*free; Y+=nn*(lack*push)[:,None] if it<iters-1 else nn*lack[:,None]
                if it==iters-1: t=Y-X; t-=(t*nn).sum(1,keepdims=True)*nn; Y-=t*(stick*(lack>0))[:,None]
        V_=Y-X; X=Y
    return X
def parts(g):
    F=g['F3']; n=len(g['P']); from scipy.sparse.csgraph import connected_components
    return connected_components(sp.coo_matrix((np.ones(2*len(F)),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),shape=(n,n)),directed=False)[1]
def pins(g,X0):
    """What hangs from the shoulders is held there, what is worn at the waist there; collars and small things keep their shape."""
    c=parts(g); y=X0[:,1]; pin=np.zeros(len(X0)); sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
    for i in range(c.max()+1):
        m=c==i; h=y[m]; top,low=h.max(),h.min()
        if m.sum()<400: pin[m]=1
        elif top>-30: pin[m]=np.maximum(sm(-19,-15.5,h),0)
        else: pin[m]=np.maximum(sm(top-9,top-4,h),sm(low+3,low,h)*.6)
    return pin
if __name__=='__main__':
    import sys; from tosee import *; from PIL import Image
    z=np.load('../w/built.npz'); arms=np.isin(BODY,np.where(WM[:,[ix[b] for b in ix if b.startswith(('lowerarm','wrist','finger','metacarpal'))]].sum(1)>.5)[0]).all(1)
    t0=time.time(); so=Solid(X,BODY); n=sys.argv[1]; g=finer(garment(n),int(sys.argv[2])); X0=posed(g); print('corners',len(X0),'edge',np.linalg.norm(X0[g['F3'][:,0]]-X0[g['F3'][:,1]],axis=1).mean().round(2),round(time.time()-t0,1),'s')
    pin=pins(g,X0)
    Xs=settle(g['P'],X0,g['F3'],pin,[so],g=float(sys.argv[3] or .004),iters=12,ease=1.01); print('moved',np.linalg.norm(Xs-X0,axis=1).max().round(2),np.linalg.norm(Xs-X0,axis=1).mean().round(2),round(time.time()-t0,1),'s'); ms=[]
    for k,Q in enumerate((X0,Xs)):
        h=dict(g,F=g['F3'].tolist(),FT=g['FT3'].tolist()); P,T_,F,w=split(h,Q); tx={}
        for a,b in (('diffuseTexture','map'),('normalmapTexture','normalMap')):
            f=g['mat'].get(a); f=f and glob.glob(g['dir']+os.path.basename(f))
            if f: Image.open(f[0]).convert('RGB').save(f'see/{n}_{b}.png'); tx[b]=f'{n}_{b}.png'
        show(f'w/sim{k}.jpg',[mesh('head',z['P'],z['idx'],nor=z['NN'],color='#b08a74'),mesh('g',P,F,uv=T_,nor=normals(P,F,w),**tx),mesh('arms',X,BODY[arms],color='#b08a74')],floor=float(FLOOR),views=[WHOLE[1],dict(**{'from':[10,-20,130]},at=[0,-40,0],fov=33),dict(**{'from':[-110,-20,70]},at=[0,-40,0],fov=33)])
    print(round(time.time()-t0,1),'s')
