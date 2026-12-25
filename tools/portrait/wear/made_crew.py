# What is made here on the crew jumper: a hoodie, and a down jacket. The jumper is taken apart at its seams, laid flat into a pattern in centimetres, and the new cloth is cut from that and let hang.
from sim import *
from scipy.spatial import cKDTree,Delaunay
from scipy.sparse.linalg import splu
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter
from scipy.sparse.csgraph import connected_components
smooth=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1)); unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
STANDS=X; FRONT,BACK=0,1; SLEEVE=(2,3,4,5)  # the left one's front and back half, the right one's
def rims(F):
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); u,i,c=np.unique(np.sort(e,1),axis=0,return_index=True,return_counts=True); return e[i[c==1]]
def frame(V_,F):
    """Every triangle laid down for itself, and the cotangent across from each of its edges."""
    a=V_[F[:,1]]-V_[F[:,0]]; b=V_[F[:,2]]-V_[F[:,0]]; x=unit(a); y=unit(b-(b*x).sum(1,keepdims=True)*x); L=np.stack([np.zeros((len(F),2)),np.stack([(a*x).sum(1),0*x[:,0]],1),np.stack([(b*x).sum(1),(b*y).sum(1)],1)],1)
    c=[]
    for k in range(3): p,q=L[:,(k+1)%3]-L[:,k],L[:,(k+2)%3]-L[:,k]; c.append(np.clip((p*q).sum(1)/np.maximum(np.abs(p[:,0]*q[:,1]-p[:,1]*q[:,0]),1e-9),-3,12)/2)
    return L,np.stack(c,1),x,y
def stiffness(F,c,n):
    i,j=F[:,[1,2,0]].T.ravel(),F[:,[2,0,1]].T.ravel(); w=c.T.ravel(); A=sp.coo_matrix((np.r_[w,w],(np.r_[i,j],np.r_[j,i])),shape=(n,n)).tocsr(); return sp.diags(np.asarray(A.sum(1)).ravel())-A
def gathered(F,c,L,M,n):
    """What the turned triangles pull at each corner. M: (triangles, 2, k)"""
    out=np.zeros((n,M.shape[2]))
    for k in range(3): i,j=(k+1)%3,(k+2)%3; d=np.einsum('ta,tak->tk',L[:,i]-L[:,j],M)*c[:,k:k+1]; np.add.at(out,F[:,i],d); np.add.at(out,F[:,j],-d)
    return out
def flat(V_,F,U,times=60):
    """Laid flat with the least stretch (as rigid as can be), from a first guess U."""
    L,c,_,_=frame(V_,F); n=len(V_); K=stiffness(F,np.maximum(c,.02),n).tocsc(); lu=splu(K[1:,1:]); c=np.maximum(c,.02); G=np.linalg.inv(np.stack([L[:,1],L[:,2]],1)+np.eye(2)*1e-9)
    for _ in range(times):
        J=G@np.stack([U[F[:,1]]-U[F[:,0]],U[F[:,2]]-U[F[:,0]]],1); a,s,b=np.linalg.svd(J); a[:,:,1]*=np.sign(np.linalg.det(a)*np.linalg.det(b))[:,None]; r=gathered(F,c,L,a@b,n); U=np.r_[np.zeros((1,2)),lu.solve(r[1:])]
    return U
def slit(A,F,h,tags):
    """The cloth cut along h=0: its corners A, its triangles, and for each whether it is on the high side; tags go along."""
    h=np.where(np.abs(h)<1e-3,1e-3,h); f=h[F]; on=(f>0).any(1)&(f<0).any(1); T_=F[on]; r=np.arange(len(T_)); odd=np.sign(h[T_]).sum(1)>0; lone=np.where(odd[:,None],h[T_]<0,h[T_]>0).argmax(1); a,b,c=T_[r,lone],T_[r,(lone+1)%3],T_[r,(lone+2)%3]
    u,i=np.unique(np.sort(np.concatenate([np.c_[a,b],np.c_[a,c]]),1),axis=0,return_inverse=True); i=i.reshape(-1); t=(h[u[:,0]]/(h[u[:,0]]-h[u[:,1]]))[:,None]; ab,ac=i[:len(a)]+len(A),i[len(a):]+len(A); up=h[a]>0
    return np.r_[A,A[u[:,0]]*(1-t)+A[u[:,1]]*t],np.concatenate([F[~on],np.c_[a,ab,ac],np.c_[ab,b,c],np.c_[ab,c,ac]]),np.r_[(f>0).all(1)[~on],up,~up,~up],[np.r_[q[~on],q[on],q[on],q[on]] for q in tags]
def apart(g,neck=None):
    """The jumper cut at its armholes: corners P (as cut), X (as worn), W; and which piece each triangle is of. neck: what of it is cut away round the neck, where this is below 0."""
    F=g['F3']; n=len(g['T']); FT=g['FT3']; c=connected_components(sp.coo_matrix((np.ones(2*len(F)),(np.r_[FT[:,0],FT[:,1]],np.r_[FT[:,1],FT[:,2]])),shape=(n,n)),directed=False)[1][FT[:,0]]; back=np.zeros(len(F),bool)
    for i in np.unique(c): back[c==i]=g['X'][F[c==i]][:,:,2].mean()<-3
    A=np.c_[g['P'],g['X'],g['W']]; part=np.where(back,BACK,FRONT)
    for s,k in ((1,2),(-1,4)): x,y=A[:,0]*s,A[:,1]; A,F,arm,(back,part)=slit(A,F,np.minimum(x-19.4-.12*(y+20),.927*(x-18.2)+.375*(y+29.6)),(back,part)); part=np.where(arm,k+back,part)
    if neck is not None: A,F,on,(part,)=slit(A,F,neck(A[:,3:6]),(part,)); F,part=F[on],part[on]
    u=np.unique(F); r=np.zeros(len(A),int); r[u]=np.arange(len(u)); A=A[u]; return dict(P=A[:,:3],X=A[:,3:6],W=A[:,6:],F=r[F],part=part)
def pattern(m):
    """Each piece flat, up the body or up the arm for v; U[k] has a place for every corner of the whole."""
    U=np.zeros((6,len(m['P']),2))
    for k in range(6):
        f=m['F'][m['part']==k]; u=np.unique(f); r=np.zeros(len(m['P']),int); r[u]=np.arange(len(u)); p=m['P'][u]; e=1-2*(k%2); q=np.c_[p[:,0]*e,p[:,1]]
        if k>1: b='LR'[k>3]; d=(H['lowerarm01.'+b]-H['wrist.'+b])[:2]*[e,1]; d/=np.linalg.norm(d); q=np.c_[q@[d[1],-d[0]],q@d]
        t=flat(p,r[f],q); t-=t.mean(0)-q.mean(0); U[k,u]=t
        if k<2: U[k,u,0]-=np.interp(0,*[a[np.argsort(p[np.abs(p[:,0])<3,0])] for a in (p[np.abs(p[:,0])<3,0],t[np.abs(p[:,0])<3,0])])
    return U
def seams(m):
    """Where pieces meet, and their free edges: each a row of corners from end to end, with the pieces it borders."""
    F=m['F']; e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); u,i=np.unique(np.sort(e,1),axis=0,return_inverse=True); i=i.reshape(-1); a=np.full(len(u),9); b=np.full(len(u),-1); pt=np.tile(m['part'],3); np.minimum.at(a,i,pt); np.maximum.at(b,i,pt); one=np.bincount(i)==1; b=np.where(one,-1,b); out=[]
    for x,y in np.unique(np.c_[a,b][a!=b],axis=0):
        k=u[(a==x)&(b==y)]; nb={}
        for p,q in k.tolist(): nb.setdefault(p,[]).append(q); nb.setdefault(q,[]).append(p)
        left=set(nb)
        while left:
            ends=sorted(p for p in left if len(nb[p])==1); p=(ends or sorted(left))[0]; row_=[p]; left.discard(p)
            while (n:=[q for q in nb[p] if q in left]): p=n[0]; left.discard(p); row_.append(p)
            if len(row_)>1: out.append((tuple(k for k in (int(x),int(y)) if k>=0),np.array(row_)))
    return out
def climb(m,U,held={}):
    """One height for the whole cloth, a centimetre to a centimetre: up the body and up the sleeves, and the same on both sides of every seam."""
    F=m['F']; L,c,_,_=frame(m['X'],F); n=len(m['X']); c=np.maximum(c,.02); t=np.take_along_axis(U[m['part']],F[:,:,None],1); J=np.linalg.inv(np.stack([L[:,1],L[:,2]],1)+np.eye(2)*1e-9)@np.stack([t[:,1]-t[:,0],t[:,2]-t[:,0]],1); d=J[:,:,1:]; d=d/np.maximum(np.linalg.norm(d,axis=1,keepdims=True),1e-6)
    r=gathered(F,c,L,d,n)[:,0]; K=stiffness(F,c,n).tocsr(); h=np.zeros(n); fix=np.zeros(n,bool)
    for i,v in held.items(): h[list(i)]=v; fix[list(i)]=1
    if not fix.any(): fix[0]=1
    a,b=np.flatnonzero(~fix),np.flatnonzero(fix); h[a]=splu(K[a][:,a].tocsc()).solve(r[a]-K[a][:,b]@h[b]); return h
def within(q,A):
    """Inside the outline whose sides are A (n,2,2)."""
    x,y=q[:,:1],q[:,1:]; a,b=A[:,0],A[:,1]; on=(a[:,1]>y)!=(b[:,1]>y); s=a[:,0]+(y-a[:,1])/np.where(on,b[:,1]-a[:,1],1)*(b[:,0]-a[:,0]); return ((x<s)&on).sum(1)%2==1
def off(q,A):
    a,d=A[:,0],A[:,1]-A[:,0]; t=np.clip(((q[:,None]-a)*d).sum(2)/np.maximum((d*d).sum(1),1e-12),0,1); return np.linalg.norm(q[:,None]-a-d*t[...,None],axis=2).min(1)
def under_(Q,f,q):
    """Which triangle of a flat piece a place lies in, and where in it."""
    def at(q,t):
        a=Q[f[t]]; d1,d2,p=a[:,:,1]-a[:,:,0],a[:,:,2]-a[:,:,0],q[:,None]-a[:,:,0]; det=d1[...,0]*d2[...,1]-d1[...,1]*d2[...,0]; ok=det>1e-9; det=np.where(ok,det,1); v=(p[...,0]*d2[...,1]-p[...,1]*d2[...,0])/det; w=(d1[...,0]*p[...,1]-d1[...,1]*p[...,0])/det; b=np.stack([1-v-w,v,w],2); lo=np.where(ok,b.min(2),-1e9); k=lo.argmax(1); r=np.arange(len(q)); return t[r,k],b[r,k],lo[r,k]
    t,b,lo=at(q,cKDTree(Q[f].mean(1)).query(q,k=min(16,len(f)))[1])
    for i in np.array_split(np.flatnonzero(lo<-1e-6),1+(lo<-1e-6).sum()//50):
        if len(i): t[i],b[i],_=at(q[i],np.tile(np.arange(len(f)),(len(i),1)))
    b=np.clip(b,0,1); return f[t],b/b.sum(1,keepdims=True)
def recut(m,U,Q,ticks,inside,gap):
    """The pieces cut again from even triangles. Q: the plane each is laid in; ticks(pieces,row): where along a seam corners go (0..n-1 of its row); inside(k,lo,hi): places within; gap: how far these keep from the edge."""
    src=np.c_[m['P'],m['X'],m['W']]; A=[]; key={}; count=0; T_=[]; F_=[];FT_=[];part=[]; sides={k:[] for k in range(6)}; edge={k:[] for k in range(6)}; rows=[]
    for ps,r in seams(m):
        s=ticks(ps,r); i=np.minimum(s.astype(int),len(r)-2); t=(s-i)[:,None]; ids=[]
        for j in range(len(s)):
            e=r[0] if j==0 else r[-1] if j==len(s)-1 else None
            if e is not None and e in key: ids.append(key[e]); continue
            ids.append(count); count+=1; A.append(src[r[i[j]]]*(1-t[j])+src[r[i[j]+1]]*t[j])
            if e is not None: key[e]=ids[-1]
        rows.append((ps,np.array(ids)))
        for k in ps: q=np.c_[Q[k],U[k]]; q=q[r[i]]*(1-t)+q[r[i+1]]*t; sides[k].append(np.stack([q[:-1,:2],q[1:,:2]],1)); edge[k].append((ids,q))
    A=[np.array(A)]; at_=0
    for k in range(6):
        f=m['F'][m['part']==k]; S=np.concatenate(sides[k]); ids=np.concatenate([i for i,_ in edge[k]]); q=np.concatenate([q for _,q in edge[k]]); ids,o=np.unique(ids,return_index=True); q=q[o]; p=inside(k,S.reshape(-1,2).min(0),S.reshape(-1,2).max(0)); p=p[within(p,S)]; p=p[off(p,S)>gap]
        t,b=under_(Q[k],f,p); A.append((src[t]*b[...,None]).sum(1)); all_=np.r_[ids,np.arange(len(p))+count]; count+=len(p); pts=np.r_[q[:,:2],p]; d=Delaunay(pts).simplices; a=pts[d]; ar=(a[:,1,0]-a[:,0,0])*(a[:,2,1]-a[:,0,1])-(a[:,1,1]-a[:,0,1])*(a[:,2,0]-a[:,0,0]); d=np.where((ar<0)[:,None],d[:,[0,2,1]],d); d=d[within(a.mean(1),S)&(np.abs(ar)>1e-4)]
        T_.append(np.r_[q[:,2:],(U[k][t]*b[...,None]).sum(1)]); F_.append(all_[d]); FT_.append(d+at_); at_+=len(pts); part.append(np.full(len(d),k))
    A=np.concatenate(A); return dict(P=A[:,:3],X=A[:,3:6],W=A[:,6:],T=np.concatenate(T_),F3=np.concatenate(F_),FT3=np.concatenate(FT_),part=np.concatenate(part)),rows
def hang(X,base,F,part,T,FT,ease,pin,solids,steps=100,g=.003,blow=None,bend=.2,iters=10,apart_=None):
    """Like settle, but with cloth to spare: ease (triangles,2), how much longer it is across and along than on the shape it is hung on (base); blow: how hard each corner is pushed outwards from inside. The sleeves and the body keep out of each other."""
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); t=np.concatenate([T[FT[:,a]]-T[FT[:,b]] for a,b in ((0,1),(1,2),(2,0))]); ez=np.tile(ease,(3,1)); more=lambda t,z:np.linalg.norm(t*z,axis=1)/np.maximum(np.linalg.norm(t,axis=1),1e-6); l=np.linalg.norm(np.concatenate([base[F[:,a]]-base[F[:,b]] for a,b in ((0,1),(1,2),(2,0))]),axis=1)*more(t,ez); u,inv,cnt=np.unique(np.sort(e,1),axis=0,return_inverse=True,return_counts=True); inv=inv.reshape(-1); L=np.bincount(inv,l)/cnt
    opp=np.concatenate([F[:,2],F[:,0],F[:,1]]); topp=np.concatenate([T[FT[:,i]] for i in (2,0,1)]); o=np.argsort(inv,kind='stable'); i2=inv[o]; same=np.where(i2[1:]==i2[:-1])[0]; p,q=o[same],o[same+1]; B=np.stack([opp[p],opp[q]],1); pt=np.tile(part,3); LB=np.linalg.norm(base[B[:,0]]-base[B[:,1]],axis=1)*np.where(pt[p]==pt[q],more(topp[p]-topp[q],ez[p]),1)
    E=np.concatenate([u,B]); L=np.r_[L,LB]; k=np.r_[np.ones(len(u)),np.full(len(B),bend)]; free=1-pin; wi,wj=free[E[:,0]],free[E[:,1]]; ws=np.maximum(wi+wj,1e-6); n=len(X); I=np.r_[E[:,0],E[:,1]]; G=sp.coo_matrix((np.ones(len(I)),(I,np.arange(len(I)))),shape=(n,len(I))).tocsr(); c_=np.maximum(np.bincount(I,np.r_[k,k],n),1); X=X.copy(); V_=np.zeros_like(X); lab=np.zeros(n,int); lab[F]=np.where(part<2,0,np.where(part<4,1,3))[:,None]
    for st in range(steps):
        V_*=.9 if st<steps*.7 else .6; V_[:,1]-=g*free
        if blow is not None: V_+=normals(X,F)*(blow*free)[:,None]
        Y=X+V_*free[:,None]
        if st%4==0: near=[(so,)+so.near(Y,lab) for so in solids]
        for it in range(iters):
            d=Y[E[:,0]]-Y[E[:,1]]; l=np.linalg.norm(d,axis=1)+1e-9; c=(k*(l-L)/l/ws)[:,None]*d; Y+=(G@np.concatenate([-c*wi[:,None],c*wj[:,None]]))*(1.5/c_)[:,None]
            for so,q,nn,dd in near:
                h=((Y-q)*nn).sum(1); lack=np.where((h<so.out)&(h>-6)&(dd<8),so.out-h,0)*free; Y+=nn*(lack*(.35 if it<iters-1 else 1))[:,None]
                if it==iters-1: t=Y-X; t-=(t*nn).sum(1,keepdims=True)*nn; Y-=t*(.4*(lack>0))[:,None]
        if apart_ is not None: Y=Y+(clear(Y,F,lab,apart_)-Y)*free[:,None]
        V_=Y-X; X=Y
    return X
def clear(X,F,lab,gap):
    """Where a sleeve and the side come through each other, each gives way by half."""
    N=normals(X,F); X=X.copy(); low=X[:,1]<-20
    for a in (1,3):
        i,j=np.flatnonzero((lab==a)&low),np.flatnonzero((lab==0)&low&(X[:,0]*(2-a)>8)); o=X.copy()
        for i,j in ((i,j),(j,i)):
            d,t=cKDTree(o[j]).query(o[i],k=3); q=o[j[t]].mean(1); n=unit(N[j[t]].sum(1)); h=((o[i]-q)*n).sum(1); X[i]+=n*(np.where((h<gap)&(h>-4)&(d[:,0]<4)&((N[i]*n).sum(1)<-.2),gap-h,0)*.5)[:,None]
    return X
def round_(F,n):
    """What lies next to each corner, averaged."""
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); A=sp.coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(n,n)).tocsr(); return sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
def soft_(z,F,times):
    A=round_(F,len(z))
    for _ in range(times): z=.5*z+.5*(A@z)
    return z
def even_(X,F,times,keep=None):
    """Smoother, and no smaller."""
    A=round_(F,len(X)); w=(1-(0 if keep is None else keep))*np.ones(len(X))
    for _ in range(times):
        for k in (.5,-.53): X=X+(k*w)[:,None]*(A@X-X)
    return X
def sheet(V,ring=False,turn=False):
    """A piece from rows of places, V (rows, places, 3); ring: each row closes. Its picture is as big as it is."""
    m,n=V.shape[:2]; k=n+ring; i=np.arange((m-1)*(k-1)).reshape(m-1,k-1); r,c=np.divmod(i.ravel(),k-1); quad=lambda w,wrap:np.stack([r*w+c,r*w+((c+1)%n if wrap else c+1),(r+1)*w+((c+1)%n if wrap else c+1),(r+1)*w+c],1); F,FT=[np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]) for q in (quad(n,ring),quad(k,False))]
    Vk=np.concatenate([V,V[:,:1]],1) if ring else V; u=np.r_[0,np.linalg.norm(np.diff(Vk,axis=1),axis=2).mean(0).cumsum()]; v=np.r_[0,np.linalg.norm(np.diff(V,axis=0),axis=2).mean(1).cumsum()]; T=np.stack(np.meshgrid(u,v),2).reshape(-1,2)
    if turn: F,FT=F[:,::-1],FT[:,::-1]
    return dict(X=V.reshape(-1,3),F3=F,FT3=FT,T=T)
def like(q,piece,**kw):
    """It moves with the cloth it is on."""
    return dict(piece,W=q['W'][cKDTree(q['X']).query(piece['X'])[1]],P=piece['X'],mat={},lay='top',**kw)
def loop_(rows,which,X):
    """The free edge of two pieces, once round."""
    a,b=[r for ps,r in rows if ps in which and (len(ps)==1) and X[r][:,1].mean()<-50]; b=b if b[0]==a[-1] else b[::-1]; return np.r_[a,b[1:-1]]
def band(X,ring,down,prof,rng,ripple=0.):
    """A strip round an open end, sewn to its very edge: prof, how far out and how far down each of its rows lies, and how much it is gathered there."""
    L=X[ring]; n=len(L); d=unit(np.array(down,float)); o=L-L.mean(0); o-=(o@d)[:,None]*d; w=unit(np.cross(np.roll(L,-1,0)-np.roll(L,1,0),d)); w*=np.sign((w*o).sum(1))[:,None]
    for _ in range(6): w=unit(w+.5*np.roll(w,1,0)+.5*np.roll(w,-1,0)); 
    z=rng.normal(0,1,n); z=(z-np.roll(z,1))*ripple*.6; soft=L.copy()
    for _ in range(4): soft=.5*soft+.25*(np.roll(soft,1,0)+np.roll(soft,-1,0))
    return sheet(np.stack([(L if a==b==0 else soft)+w*(a+z*g)[:,None]+d*b for a,b,g in prof]),True,np.cross(L[1]-L[0],d)@w[0]<0)
def tube(C,up,w,h,n=8,flat_=1.):
    """Drawn along C: half as wide as w, half as high as h, up the way its height goes; closed at both ends."""
    C=np.array(C,float); m=len(C); w,h=[np.ones(m)*v for v in (w,h)]; t=unit(np.gradient(C,axis=0)); s=unit(np.cross(np.ones((m,1))*np.array(up,float),t)); u=np.cross(t,s); a=np.arange(n)/n*2*np.pi; r=lambda v:np.sign(v)*np.abs(v)**flat_
    V=C[:,None]+s[:,None]*(r(np.cos(a))[None,:,None]*w[:,None,None])+u[:,None]*(r(np.sin(a))[None,:,None]*h[:,None,None]); q=t*np.minimum(w,h)[:,None]*.3; V=np.concatenate([(C[0]+(V[0]-C[0])*.02-q[0])[None],(C[0]+(V[0]-C[0])*.7-q[0])[None],V,(C[-1]+(V[-1]-C[-1])*.7+q[-1])[None],(C[-1]+(V[-1]-C[-1])*.02+q[-1])[None]]); return sheet(V,True)
def patch(G,N,lift,foot=.04,inset=.12):
    """Cloth laid on cloth: G and N, places and which way is out; lift, how high it lies; its edge goes down to what is under it."""
    m,n=G.shape[:2]; w=lambda k:np.r_[0,inset/k,np.linspace(0,1,k)[1:-1],1-inset/k,1]; at_=lambda A,k:(lambda x:(lambda i:A[i]*(1-(x-i))[:,None,None]+A[i+1]*(x-i)[:,None,None])(np.minimum(x.astype(int),k-2)))(w(k)*(k-1)); two=lambda A:at_(at_(A,m).transpose(1,0,2),n).transpose(1,0,2); L=np.ones((m,n,1))*(lift if np.ndim(lift)==0 else lift[...,None]); G,N,L=two(G),two(N),two(L); L[[0,-1]]=foot; L[:,[0,-1]]=foot; return sheet(G+unit(N)*L)
def teeth(C,N,S,pitch=.42,w=.3):
    """A closed zip along C: N out of the cloth, S across."""
    s=np.r_[0,np.linalg.norm(np.diff(C,axis=0),axis=1).cumsum()]; k=int(s[-1]/pitch*2); x=np.arange(k+1)/k*s[-1]; C,N,S=[np.stack([np.interp(x,s,A[:,j]) for j in range(3)],1) for A in (C,N,S)]; o=np.arange(k+1)%2; z=lambda a,b,c:C+S*a+N*(b*o+c*(1-o))[:,None]
    return sheet(np.stack([z(-w,.03,.03),z(-w*.7,.22,.08),z(w*.7,.08,.22),z(w,.03,.03)],1))
def puller(C,N,S,long=2.6):
    """The slider of a zip, and the tab that hangs from it, C where it is, S across the zip."""
    C,N,S=np.array(C),unit(np.array(N)),unit(np.array(S)); d=np.cross(S,N); d=d if d[1]<0 else -d; a=[tube([C+N*.25-d*.55,C+N*.3-d*.2,C+N*.3+d*.35,C+N*.25+d*.6],N,[.3,.42,.38,.26],[.2,.25,.25,.2],6,.6)]
    hang_=unit(d+np.array([0,-.6,0])); hang_-=N*(hang_@N)*.9; o=C+N*.62; a+=[tube([C+N*.45-d*.25,o-d*.05,o+d*.35],N,.13,.09,4),tube([o+d*.2+hang_*x*long for x in (0,.3,.9,1)],N,[.16,.24,.32,.28],.07,6,.6)]; return a
RIB,GREY=6.,'#8f9499'  # how high the ribs at the hem and the cuffs are
def even_points(U,X,d):
    """Where corners go for plain cloth: evenly."""
    def ticks(ps,r): s=np.r_[0,np.linalg.norm(np.diff(X[r],axis=0),axis=1).cumsum()]; n=max(1,int(round(s[-1]/d))); return np.interp(np.arange(n+1)/n*s[-1],s,np.arange(len(r)))
    def inside(k,lo,hi): return np.concatenate([np.stack(np.broadcast_arrays(np.arange(lo[0]+d*.5*(i%2),hi[0],d),v),1) for i,v in enumerate(np.arange(lo[1],hi[1],d*.866))])
    return ticks,inside
def cuff(X,ring,down,solid,lab,high,tight):
    """A rib from the edge down: it lies on what is under it, and is turned in at its end."""
    L=X[ring]; n=len(L); d=unit(np.array(down,float)); s=np.linspace(0,high-.35,8); o=L-L.mean(0); w=unit(o-(o@d)[:,None]*d); V=[L]; wrap=lambda Y:.5*Y+.25*(np.roll(Y,1,0)+np.roll(Y,-1,0))
    for a_,b in zip(s[:-1],s[1:]):
        Y=V[-1]+d*(b-a_)
        for _ in range(4): a,nn,_=solid.near(Y,np.full(n,lab)); m=nn-(nn@d)[:,None]*d; Y=wrap(Y+m*(np.clip(tight+.25*np.sin(np.pi*b/high)-((Y-a)*nn).sum(1),-.5,1.5)*.7)[:,None])
        V.append(Y)
    e,b=V[-1],V[-3]; t=unit(e-b); V+=[e-w*.1+t*.18,e-w*.24+t*.22,e-w*.38+t*.08,b-w*.5]; return sheet(np.stack(V),True,np.cross(L[1]-L[0],d)@w[0]<0)
def hoodie(done):
    rng=np.random.default_rng(8); top=[q for q in done if q['lay']=='top'][0]; legs=[q for q in done if q['lay']=='legs'][0]; m=apart(top); U=pattern(m); held={}
    for ps,r in seams(m):
        if len(ps)==1 and m['X'][r][:,1].mean()<-50: held[tuple(r)]=0. if ps[0]<2 else -8.
    h=climb(m,U,held); part=m['part']; lab=np.zeros(len(h),int); lab[m['F']]=np.where(part<2,0,np.where(part<4,1,3))[:,None]
    # cut off a little below where the ribs begin: what is over hangs over them
    up=np.where(lab>0,h+8,h); A,F,on,(part,)=slit(np.c_[m['P'],m['X'],m['W'],U.transpose(1,0,2).reshape(len(h),12),h],m['F'],up-RIB+np.where(lab>0,.7,1.2),(part,)); F,part=F[on],part[on]; u=np.unique(F); r=np.zeros(len(A),int); r[u]=np.arange(len(u)); A=A[u]; k=6+m['W'].shape[1]; m=dict(P=A[:,:3],X=A[:,3:6],W=A[:,6:k],F=r[F],part=part); U=A[:,k:k+12].reshape(-1,6,2).transpose(1,0,2); h=A[:,-1]
    q,rows=recut(m,U,U,*even_points(U,m['X'],1.05),.55); X,F,part=q['X'],q['F3'],q['part']; n=len(X); d,i=cKDTree(m['X']).query(X,k=3); w=1/(d+1e-3); hh=(h[i]*w).sum(1)/w.sum(1); lab=np.zeros(n,int); lab[F]=np.where(part<2,0,np.where(part<4,1,3))[:,None]
    body_=Solid(STANDS,BODY,.55,WM); jeans=Solid(legs['X'],legs['F3'],.35,None,True); print('cloth',len(F),'corners',n)
    N=normals(X,F); base=even_(X,F,6)+N*.7; pin=smooth(-20,-15,X[:,1])*(lab==0); ribs=[]
    for which,dn,l in (((0,),(1,)),np.array([0,-1.,0]),0),(((2,),(3,)),unit(P_['wrist.L']-P_['lowerarm01.L']),1),(((4,),(5,)),unit(P_['wrist.R']-P_['lowerarm01.R']),3):
        ring=loop_(rows,which,X); so=jeans if l==0 else body_; Y=X[ring]-dn*1.2; a,nn,_=so.near(Y,np.full(len(ring),l)); Y=a+nn*(.9 if l==0 else .85)
        for _ in range(6): Y=.5*Y+.25*(np.roll(Y,1,0)+np.roll(Y,-1,0))
        base[ring]=Y; pin[ring]=1; g=cuff(base,ring,dn,so,l,RIB,.6); ribs.append(dict(g,W=np.tile(q['W'][ring],(len(g['X'])//len(ring),1)),P=g['X'],mat={},lay='top',name='ribs',look=dict(weave='rib',color=GREY,rough=.95,dye=1)))
    # above the cuffs the sleeves are given their shape, for left to hang they twist and slip into the arm: gathered, and hanging a little over the rib
    end=hh+8.7-RIB; full=smooth(0,1.3,end)*smooth(9.5,3,end)*(lab>0)
    for l,s_ in ((1,'L'),(3,'R')):
        dn=unit(P_['wrist.'+s_]-P_['lowerarm01.'+s_]); o=X-P_['wrist.'+s_]; o=o-(o@dn)[:,None]*dn; t=np.arctan2(o[:,0],o[:,2]); g=np.sin(7*t+1.1*np.sin(2*t+l))+.6*np.sin(12*t+l); i=lab==l; base[i]+=((N*(.55+.2*g)[:,None]+dn*(1.25+.25*np.sin(3*t+l))[:,None])*full[:,None])[i]
    pin=np.where((lab>0)&(pin<.99),np.where(end<4.8,1,.9*smooth(8.5,4.8,end)),pin)
    solids=[body_,jeans]+[Solid(g['X'],g['F3'],.12) for g in ribs]; low=smooth(-22,-34,X[F][:,:,1].mean(1))[:,None]; to=smooth(0,7,(hh-np.where(lab>0,RIB-8.7,RIB-1.2))[F].mean(1)); ease=1+low*np.where((part<2)[:,None],[.09,.06],np.c_[.07*to-.05*(1-to),.05+0*to])
    z=soft_(rng.normal(0,1,n),F,6); z=.4*z/z.std(); end=hh+8.7-RIB; a=np.where(lab>0,.75*smooth(26,4,end)*np.sin(end*2*np.pi/(4.6+.05*end)+1.3*np.sin(X[:,2]*.45+lab)+z*2),0); st=base+N*((z+a)*(1-pin))[:,None]; X=hang(st,base,F,part,q['T'],q['FT3'],ease,pin,solids,steps=120,g=np.where(lab>0,.0012,.004),bend=.8,apart_=.2)
    of=np.zeros(len(q['T']),int); of[q['FT3']]=F; Q=np.c_[q['T'][:,0],hh[of]]; grey=dict(name='hoodie',look=dict(weave='fleece',color=GREY,rough=.95,dye=1)); q.update(mat={},lay='top',**grey); new=[q]+ribs; add=lambda g,kw:new.append(like(q,g,**kw))
    # the sleeves lie in soft folds; the seams draw the cloth in a little
    X=even_(X,F,6,np.maximum(np.where(lab>0,0,.6),pin>.99)); X=outside(X,[(so,lab) for so in solids],1-(pin>.99))
    N=normals(X,F); sewn=np.unique(np.concatenate([r for ps,r in rows if len(ps)==2 and (max(ps)<2 or min(ps)<2)])); X[sewn]-=N[sewn]*.13
    # smooth where the pocket goes
    u0=np.full(n,99.); f=part==FRONT; u0[F[f]]=np.abs(q['T'][q['FT3'][f]][:,:,0]); v=(hh-POUCH[0])/POUCH[1]; deep=np.where((X[:,2]>0)&(lab==0),np.minimum(wide_(np.clip(v,0,1))-u0,np.minimum(v,1-v)*POUCH[1]),-9); X=even_(X,F,30,1-smooth(-1.2,.8,deep)); q['X']=X
    add(pouch(q,Q,rng),grey); hid=(deep>2.6)[F].all(1); q.update(F3=F[~hid],FT3=q['FT3'][~hid],part=part[~hid])
    g,G,GN=hood(q,rows,rng); add(g,grey); cords(q,G,GN,add)
    done[:]=[z for z in done if z is not top]+new
POUCH=(7.4,19.5)  # the pocket's foot above the hem, and its height
wide_=lambda v:14.2-5.6*np.clip((v-.27)/.73,0,1)**.85
def outside(X,solids,free,out=0.):
    for _ in range(2):
        for so,lab in solids: a,nn,d=so.near(X,lab); h=((X-a)*nn).sum(1); lack=so.out+out-h; X=X+nn*(np.where((lack>0)&(lack<3)&(d<5),lack,0)*free)[:,None]
    return X
def pouch(q,Q,rng):
    """The pocket across the front: sewn on at the foot, the top and low at its sides, open where they slant."""
    e=np.r_[.35,0,.12,.85,1.1,1.35]; r_=np.r_[e,np.linspace(2.6,POUCH[1]-2.6,13),POUCH[1]-e[::-1]]; c=np.linspace(-1,1,17)[1:-1]; v=r_/POUCH[1]; w=wide_(np.clip(v,0,1)); m=len(r_)
    slant=smooth(.25,.33,v)*smooth(1.,.93,v); lip=np.r_[1.7,0,.02,.85,1.1,1.35]; ed=e+(lip-e)*slant[:,None]; inn=np.array([(a-2.4)*c for a in w]); D=np.concatenate([-w[:,None]+ed,inn,(w[:,None]-ed)[:,::-1]],1); k=D.shape[1]
    B,N=place(q,Q,np.stack([D,np.repeat(np.clip(r_,0,POUCH[1])[:,None],k,1)+POUCH[0]],2))
    for _ in range(5): B[1:-1]=.5*B[1:-1]+.25*(B[2:]+B[:-2]); B[:,1:-1]=.5*B[:,1:-1]+.25*(B[:,2:]+B[:,:-2])
    for _ in range(3): N[1:-1]=N[1:-1]+.5*(N[2:]+N[:-2]); N[:,1:-1]=N[:,1:-1]+.5*(N[:,2:]+N[:,:-2]); N=unit(N)
    hem=np.r_[.03,.05,.36,.42,.30,.44]; L=np.minimum(np.r_[hem,np.full(m-12,.5),hem[::-1]][:,None],np.r_[hem,np.full(k-12,.5),hem[::-1]][None]); L=L*np.ones((m,k))
    gape=np.sin(np.pi*np.clip((v-.27)/.73,0,1))**.7; mouth=np.r_[.12,.62,.95,1.,.86,1.]; side=np.stack([mouth*a+hem*(1-a) for a in slant*(.45+.55*gape)]); L[:,:6]=np.where(slant[:,None]>0,side,L[:,:6]); L[:,-6:]=L[:,:6][:,::-1]
    x=np.abs(D)/w[:,None]; y=np.clip(v,0,1)[:,None]; bag=np.sin(np.pi*np.clip(y,0,1))**.6*np.clip(1-x**4,0,1); z=gaussian_filter(rng.normal(0,1,(m,k)),(3,2.2)); L=L+bag*(.55+1.6*z)+bag*.22*np.sin(D*.55+y*7)*np.exp(-((y-.35)/.35)**2); L=np.maximum(L,.03)
    V=B+N*L[...,None]; so=Solid(q['X'],q['F3'],0.); return sheet(outside(V.reshape(-1,3),[(so,None)],1,np.minimum(L,.3).ravel()).reshape(V.shape))
HOOD=np.array([  # from the middle of the back round to the front: how far round; where it lies on the back, its mouth, the bottom of the hollow
 (0,   0,-31,-14.5,   0,-8.9,-16.6,   0,-13.2,-12.2),(.07, 2.8,-30.7,-14.5, 2.2,-8.75,-16.45, 1.6,-13.1,-12.1),(.15, 5.6,-29.2,-14.5, 4.6,-8.3,-16., 3.4,-12.9,-11.9),(.30, 10,-24.5,-13.5, 9.2,-7.2,-12.9, 6.8,-11.4,-9.8),(.42, 13.4,-17.5,-10, 11.7,-7.1,-8.2, 8.8,-9.6,-6.8),(.52, 14.2,-13,-4.5, 12.4,-7.7,-3.3, 9.7,-9.2,-3),
 (.64, 12.6,-13.2,1, 11.5,-8.7,1.6, 9.5,-10.2,.6),(.76, 9.6,-15.6,4.8, 9.5,-10.4,5, 8,-12.8,3.6),(.88, 5.6,-18,6.8, 6,-12,7.4, 5.2,-15.2,5.6),(1, .6,-19.2,7.4, 1.4,-13.2,8.1, 1,-16.2,6.3),(1.08, -2.2,-18.6,7.4, -1.2,-13.9,8.2, -1.4,-16.4,6.4)])
def hood(q,rows,rng):
    """Lying on the back: from where it touches the cloth up its outside, over the rolled mouth, and down into the hollow to the neck."""
    from scipy.interpolate import PchipInterpolator as Through
    b=np.r_[0,.02,.05,np.linspace(.09,1,25)]*1.08; u=np.r_[-b[:0:-1],b]; n=len(u); a=np.abs(u); S=Through(HOOD[:,0],HOOD[:,1:])(a); s=np.where(u<0,-1.,1.)[:,None]*[1,0,0]+[0,1,1]; B,R,I=S[:,:3]*s,S[:,3:6]*s,S[:,6:]*s
    so=Solid(q['X'],q['F3'],.3); front=smooth(.7,.95,a); left=(u>0)*front; lift=(.25+.85*left)[:,None]
    c,nn,_=so.near(B); B=c+nn*.08; e=unit((R-[0,0,-1.6])*[1,0,1]); f=np.where(front>.5,1,0)[:,None]; R=R+e*(left*.95)[:,None]; I=I+e*(left*.5)[:,None]
    ne=np.concatenate([r for ps,r in rows if len(ps)==1 and q['X'][r][:,1].mean()>-50]); X=q['X'][ne]; az=lambda p:np.arctan2(p[:,0],p[:,2]+2.); o=np.argsort(az(X)); X=X[o]; aa=az(X); t=az(I); Nk=np.stack([np.interp(t,np.r_[aa-2*np.pi,aa,aa+2*np.pi],np.tile(X[:,k],3)) for k in range(3)],1); in_=unit(([0,0,-2.]-Nk)*[1,0,1])
    t=np.r_[0,.025,.07,.13,.2,.27,.34,.41,.48,.55,.62,.69,.755,.81,.84,.87,.94]; big=np.interp(a,[0,.3,.5,.7,.9,1.1],[3.,2.6,1.7,.9,.45,.4])+.5*left; V=[B+(R-B)*x+e*(big*np.sin(np.pi*x**.62)**.8)[:,None]-(0 if j!=14 else e*.13) for j,x in enumerate(t)]
    V+=[R+e*.12,R-e*.38+[0,.33,0],R-e*.85+[0,.02,0]]; T_=np.r_[0,.45,1.,1.6,2.]; K=np.stack([R-e*.85,(R-e*.95)*.55+I*.45,I,I*.4+Nk*.6+[0,.5,0],Nk+[0,.35,0]-in_*.25]); P=Through(T_,K); V+=[P(x)+(e*.1 if j==2 else 0) for j,x in enumerate((.1,.2,.26,.32,.45,.6,.75,.9,1.05,1.2,1.35,1.5,1.65,1.8,1.9,2.))]; V+=[Nk+in_*.15-[0,.25,0]]
    V=np.stack(V); m=len(V); mid=(V+V[::-1])/2; V[:,0]=mid[:,0]; V[:,-1]=mid[:,-1]
    g=sheet(V); turn=(normals(g['X'],g['F3']).reshape(m,n,3)[6,n//2]@[0,0,-1])<0; g=sheet(V,False,turn); x=g['X'].copy(); w=np.zeros((m,n)); w[0]=np.maximum(front,.8); w[-1]=w[-2]=1; w[17:20]=.25; w=np.maximum(w,.95*smooth(.86,.97,a))
    zz=gaussian_filter(rng.normal(0,1,(m,n)),(1.5,1.3)); zz/=zz.std(); st=x+normals(x,g['F3'])*(.35*zz*(1-w)*(1-front)).reshape(-1,1); F=g['F3']; low=np.tile(1-front,m)[F].mean(1)
    x=hang(st,x,F,np.zeros(len(F),int),g['T'],g['FT3'],1+low[:,None]*[.07,.05],w.ravel(),[so],steps=70,g=.003,bend=.35); g['X']=x; G=x.reshape(m,n,3); GN=normals(x,F).reshape(m,n,3)
    c=n//2; 
    # hanging cloth sags in bows under its mouth, a little otherwise on the left than on the right
    k=np.arange(m)/17.; bow=lambda at_,wide,amp,deep:amp*np.exp(-((k[:,None]-at_-deep*a**2)/wide)**2); D=(bow(.70,.055,.55,-.9)-bow(.60,.06,.5,-1.0)+bow(.47,.07,.6,-1.3)*(1+.25*u)-bow(.36,.06,.35,-1.2)+bow(.24,.07,.3,-.6)*(1-.4*u))*smooth(.62,.3,a)*smooth(.97,.82,k)[:,None]; G+=GN*D[...,None]; GN=normals(G.reshape(-1,3),F).reshape(m,n,3)
    G[1:17,c]-=GN[1:17,c]*.17; G[1:17,[c-1,c+1]]+=GN[1:17,[c-1,c+1]]*.06; g['X']=G.reshape(-1,3); return g,G,GN
def cords(q,G,GN,add):
    n=G.shape[1]; metal=dict(name='eyelets',look=dict(weave='metal',color='#a9abad',rough=.3)); cord=dict(name='cords',look=dict(weave='plain',color='#d9d7d0',rough=.9)); C=np.r_[q['X'],G[:20].reshape(-1,3)]; C=C[C[:,2]>1]; near_=cKDTree(C[:,:2])
    for s,j,long in ((1,n-5,24.),(-1,4,21.8)):
        p,N=G[11,j],unit(GN[11,j]); x=unit(np.cross([0,1.,0],N)); y=np.cross(N,x); a=np.arange(16)/16*2*np.pi; add(sheet(np.stack([p+N*h+(x*np.cos(a)[:,None]+y*np.sin(a)[:,None])*r for r,h in ((.68,.0),(.64,.14),(.5,.2),(.36,.16),(.3,.02))]),True),metal)
        t=np.linspace(0,1,30); xy=np.c_[p[0]+s*(.9*t+.35*np.sin(t*5.)),p[1]-long*t]; z=np.array([C[i,2].max() if len(i) else np.nan for i in near_.query_ball_point(xy,1.)]); z=np.interp(t,t[~np.isnan(z)],z[~np.isnan(z)])+.12
        for _ in range(4): z=np.maximum(z,np.convolve(np.r_[z[0],z,z[-1]],[.25,.5,.25],'valid'))
        P=np.c_[xy,z]; P[0]=p+N*.05; P[1]=P[1]*.4+(p+N*.5-[0,.45,0])*.6; add(tube(P,[0,0,1],.4,.13,8,.7),cord); d=unit(P[-1]-P[-3]); add(tube([P[-1]-d*.1,P[-1]+d*.2,P[-1]+d*2.1,P[-1]+d*2.3],[0,0,1],[.33,.36,.33,.24],[.2,.21,.2,.15],10),metal)
ROW=6.5  # how high a row of quilting is
def rows_(h,Q,X,lines={}):
    """Where corners go for quilting: along each seam close together, fewer up on the round of a row; and along the lines of zips and pockets."""
    lv=np.r_[0,.06,.17,.33,.5,.67,.83,.94]; levels=((np.arange(-11,4)[:,None]+lv)*ROW).ravel(); wide=(.9,.95,1.2,1.5,1.7,1.5,1.2,.95)
    def ticks(ps,r):
        s=np.r_[0,np.linalg.norm(np.diff(X[r],axis=0),axis=1).cumsum()]; y=h[r]; i,l=np.nonzero((y[:-1,None]-levels)*(y[1:,None]-levels)<0); a=np.sort(s[i]+(levels[l]-y[i])/(y[i+1]-y[i])*(s[i+1]-s[i])); keep=[0.]
        for v in a:
            if v-keep[-1]>.3 and s[-1]-v>.3: keep.append(v)
        keep.append(s[-1]); at_=np.concatenate([[0.]]+[a+(b-a)*np.arange(1,n+1)/n for a,b in zip(keep[:-1],keep[1:]) for n in (max(1,int(round((b-a)/1.15))),)]); return np.interp(at_,s,np.arange(len(r)))
    def inside(k,lo,hi):
        p=np.concatenate([np.c_[np.arange(lo[0]+d*(.25+.5*(i%2)),hi[0],d),np.zeros((len(np.arange(lo[0]+d*(.25+.5*(i%2)),hi[0],d)),1))+l] for i,l in enumerate(levels) for d in (wide[i%8],) if lo[1]<l<hi[1]]); q=lines.get(k)
        return p if q is None else np.r_[p[cKDTree(q).query(p)[0]>.62],q]
    return ticks,inside
def puckers(row_,along,rng,step=1.25):
    """Small gathers along every line of stitches, each side of it its own, gone a finger's breadth away."""
    up=np.abs(row_-np.round(row_)); x=(along+200)/step; i=x.astype(int); t=x-i; t=t*t*(3-2*t); side=2*np.round(row_).astype(int)+(row_>np.round(row_)); side-=side.min(); g=rng.normal(0,1,(side.max()+1,400)); return .23*(g[side,i%400]*(1-t)+g[side,(i+1)%400]*t)*np.exp(-up*ROW/.9)*smooth(0,.03,up)
def place(q,Q,to,smooth_=0):
    """Places on the front of a piece of clothing: to, in the plane Q its corners have; and which way is out there."""
    f=q['part']==FRONT; t,b=under_(Q,q['FT3'][f],to.reshape(-1,2)); N=normals(q['X'],q['F3']); of=np.zeros(len(Q),int); of[q['FT3']]=q['F3']; X,N=[(A[of[t]]*b[...,None]).sum(1).reshape(to.shape[:-1]+(3,)) for A in (q['X'],N)]
    for _ in range(smooth_): X[1:-1],N[1:-1]=.5*X[1:-1]+.25*(X[2:]+X[:-2]),.5*N[1:-1]+.25*(N[2:]+N[:-2])
    return X,unit(N)
NECK=lambda x,z:np.interp(np.abs(np.arctan2(x,z+1.6)),np.radians([0,30,60,90,120,150,180]),[-19.4,-18.,-14.,-10.4,-10.5,-11.8,-12.4])  # how high the collar is sewn on, all round
POCKET=((10.8,-28.5),(14.6,-44.))  # its ends, on the front's own plane
def puffer(done):
    rng=np.random.default_rng(5); top=[q for q in done if q['lay']=='top'][0]
    m=apart(top,lambda X:np.where(np.hypot(X[:,0],X[:,2]+1.6)<11.5,NECK(X[:,0],X[:,2])+.9-X[:,1],9)); U=pattern(m); held={}
    for ps,r in seams(m):
        if len(ps)==1 and m['X'][r][:,1].mean()<-50: held[tuple(r)]=-ROW*8 if ps[0]<2 else -ROW*9
    h=climb(m,U,held); Q=np.stack([np.c_[U[k][:,0],h] for k in range(6)])
    # the front is flat along the zip
    y=np.arange(-8*ROW+.6,ROW*2,.8); zip_=np.concatenate([np.c_[np.full(len(y),x),y] for x in (-1.3,0,1.3)])
    t=np.linspace(0,1,18)[:,None]; A,B=np.array(POCKET); ac=unit(B-A)[::-1]*[-1,1]; pk=[A+(B-A)*t+ac*x for x in (-1.1,0,1.1)]; ticks,inside=rows_(h,Q,m['X'],{0:np.concatenate([zip_]+pk+[x*[-1,1] for x in pk])}); q,rows=recut(m,U,Q,ticks,inside,.42); X,F,part=q['X'],q['F3'],q['part']; n=len(X)
    d,i=cKDTree(m['X']).query(X,k=3); w=1/(d+1e-3); hh=(h[i]*w).sum(1)/w.sum(1); up=(hh/ROW)%1; seam=np.minimum(up,1-up)<.03; pin=seam.astype(float); lab=np.zeros(n,int); lab[F]=np.where(part<2,0,np.where(part<4,1,3))[:,None]
    rim=np.zeros(n,bool)
    for ps,r in rows:
        if len(ps)==1: rim[r]=1
        elif ps[0]<2<=ps[1]: pin[r]=1
    pin[rim]=1; u0=np.full(n,99.); f=part==FRONT; u0[F[f]]=np.abs(q['T'][q['FT3'][f]][:,:,0]); pin[(u0<1.35)&(X[:,2]>0)]=1; r=np.c_[u0,hh]-A; e=B-A; l=np.linalg.norm(e); pin[(X[:,2]>0)&(np.abs(r@(e/l)-l/2)<l/2+.1)&(np.abs(r@ac)<1.15)]=1
    end=np.where(lab>0,hh+ROW*9,99); out=np.where(lab>0,.5+.6*smooth(0,5,end),1.1); base=even_(X,F,12,rim.astype(float)); N=normals(base,F); base=base+N*out[:,None]
    so=Solid(STANDS,BODY,.8,WM); a,nn,dd=so.near(base,lab); lack=.8-((base-a)*nn).sum(1); base+=nn*(np.where((lack>0)&(dd<5),lack,0))[:,None]; base=clear(base,F,lab,.15); N=normals(base,F); pin[(base[:,1]>NECK(base[:,0],base[:,2])-.6)&(np.hypot(base[:,0],base[:,2]+1.6)<12.5)]=1
    start=base+N*((1.6*np.sin(np.pi*up)+rng.normal(0,.15,n))*(1-pin))[:,None]; ease=np.where((part<2)[:,None],[1.07,1.27],[1.06,1.19])
    print('cloth',len(F),'corners',n); so.out=.45; X=hang(start,base,F,part,q['T'],q['FT3'],ease,pin,[so],steps=70,g=.002,blow=np.full(n,.03),bend=.12,apart_=.2)
    X=X+normals(X,F)*(puckers(hh/ROW,np.where(lab>0,X[:,2]*1.2+X[:,0],X[:,0]*np.where(X[:,2]<-3,-1,1)+99*(X[:,2]<-3)),rng)*(1-pin))[:,None]
    look=dict(weave='nylon',color='#1c2a44',rough=.45,dye=1); q.update(X=X,name='puffer',mat={},lay='top',look=look); new=[q]
    q['T']=q['T']*[1.05,1.15]; of=np.zeros(len(q['T']),int); of[q['FT3']]=F; Q=np.c_[q['T'][:,0]/1.05,hh[of]]; navy=dict(name='puffer',look=look); metal=dict(name='zip',look=dict(weave='metal',color='#7f838a',rough=.35)); black=dict(name='tape',look=dict(weave='plain',color='#121826',rough=.9)); add=lambda g,kw:new.append(like(q,g,**kw))
    # elastic at the hem and the cuffs: narrow, gathered, turned in
    E=((0,0,0),(.32,.25,1),(.42,.75,1),(.27,1.28,1),(-.1,1.5,.6),(-.5,1.3,.4),(-.6,.6,.2))
    for which,dn in (((0,),(1,)),(0,-1,0)),(((2,),(3,)),P_['wrist.L']-P_['lowerarm01.L']),(((4,),(5,)),P_['wrist.R']-P_['lowerarm01.R']): edge=loop_(rows,which,X); g=like(q,band(X,edge,dn,E,rng,.12),**navy); new.append(dict(g,W=np.tile(q['W'][edge],(len(E),1))))
    # the collar: two rows, outside and in, over a fold at the top
    n=92; a=(np.arange(n)/n*2-1)*np.pi; ring=lambda r,y:np.stack([r*np.sin(a),y,-1.6+r*np.cos(a)],1); near_=(X[:,1]>-32)&(np.hypot(X[:,0],X[:,2]+1.6)<17); lay=LinearNDInterpolator(X[near_][:,[0,2]],X[near_][:,1]); yb=NECK(np.sin(a),np.cos(a)-1.6); f=np.fft.rfft(yb); f[7:]=0; yb=np.fft.irfft(f,n); x=np.linspace(6,13.5,76); g=lay(np.sin(a)[:,None]*x,np.cos(a)[:,None]*x-1.6); g=np.where(np.isnan(g),99,g); rb=np.array([x[np.flatnonzero(v>t)[-1]] if (v>t).any() else 8. for v,t in zip(g,yb)]); f=np.fft.rfft(rb); f[9:]=0; rb=np.fft.irfft(f,n)+.1
    deg=np.degrees(np.abs(a)); yt=np.interp(deg,[0,32,60,90,130,180],[-11.3,-11.,-8.6,-6.,-5.2,-5.1]); ri=np.interp(deg,[0,60,90,180],[8.75,9.,8.65,8.45]); f=np.fft.rfft(yt); f[7:]=0; yt=np.fft.irfft(f,n); lv=np.r_[0,.09,.27,.5,.73,.91]/2; B0_,Bt=ring(rb,yb),ring(ri+.75,yt); I0,It=ring(ri-.05,yb*.75+yt*.25-1.2),ring(ri+.05,yt)
    V=[B0_+(Bt-B0_)*t for t in np.r_[lv,lv+.5]]+[Bt,(Bt+It)/2+[0,.22,0],It]+[It+(I0-It)*t for t in (.06,.2,.4,.56,.62,.8,1)]; k=np.r_[1,0,0,0,0,0,1,0,0,0,0,0,.9,.9,.9,0,0,0,1,0,0,1]
    c=sheet(np.array(V),True); bs=c['X'].copy(); N=normals(bs,c['F3']); assert (N[:n]*ring(1,0*a)).sum()>0; pin=np.maximum(np.repeat(k,n),np.tile(np.abs(a)<.17,len(V))*(np.repeat(np.arange(len(V)),n)<14)); inner=np.repeat(np.arange(len(V)),n)>13; st=bs+N*((np.where(inner,.25,.9)+rng.normal(0,.12,len(bs)))*(1-pin))[:,None]
    e=np.where(inner[c['F3']].all(1)[:,None],[1.03,1.05],[1.05,1.24]); c['X']=hang(st,bs,c['F3'],np.zeros(len(c['F3']),int),c['T'],c['FT3'],e,pin,[],steps=50,g=.001,blow=np.where(inner,.006,.03),bend=.12); add(c,navy); G=c['X'].reshape(len(V),n,3); GN=normals(c['X'],c['F3']).reshape(G.shape)
    # the zip, up the front and up the collar to the guard under the chin
    y=np.arange(-8*ROW,ROW,.4); C,N=place(q,Q,np.c_[0*y,y]); k=(C[:,1]<G[0,n//2,1]-.4); C=np.r_[C[k],G[:13,n//2]]; N=np.r_[N[k],GN[:13,n//2]]
    s=np.r_[0,np.linalg.norm(np.diff(C,axis=0),axis=1).cumsum()]; x=np.arange(0,s[-1]-3.4,.7); C,N=[np.stack([np.interp(x,s,A[:,j]) for j in range(3)],1) for A in (C,N)]
    for _ in range(6): C[1:-1],N[1:-1]=.5*C[1:-1]+.25*(C[2:]+C[:-2]),.5*N[1:-1]+.25*(N[2:]+N[:-2])
    N=unit(N*[0,1,1]); C=C+N*(.2*np.exp(-((C[:,1]-G[0,n//2,1])/1.6)**2))[:,None]; S=np.tile([1.,0,0],(len(C),1)); add(sheet(np.stack([C+S*x+N*z for x,z in ((-1.2,.2),(0,.24),(1.2,.2))],1)),black); [add(sheet(np.stack([C+S*x*e+N*z for x,z in ((.85,.22),(.95,.46),(1.4,.44),(1.85,-.05))][::e],1)),navy) for e in (1,-1)]; add(teeth(C+N*.24,N,S),metal)
    j=np.arange(n//2-2,n//2+3); g=np.r_[np.arange(7,16)]; add(patch(G[g][:,j],GN[g][:,j],.45),navy); p=G[7,n//2]; [add(z,metal) for z in puller(p+unit(GN[7,n//2])*.3,GN[7,n//2],[1,0,0])]
    # pockets, on the slant, with zips between two lips
    for s_ in (1,-1):
        A,B=np.array(POCKET)*[s_,1]; t=np.linspace(0,1,34)[:,None]; c2=A+(B-A)*t; d=unit(B-A); w=np.array([-d[1],d[0]]); C,N=place(q,Q,c2,9); S=place(q,Q,c2+w*.5,9)[0]-C; S=unit(S-(S*N).sum(1,keepdims=True)*N); L_=np.linalg.norm(B-A); sh=np.minimum(1,np.minimum(t,1-t)*L_/.5+.15); prof=((-1.1,.04),(-1.02,.3),(-.62,.46),(-.3,.36),(-.24,.14),(.24,.14),(.3,.36),(.62,.46),(1.02,.3),(1.1,.04)); lip=sheet(np.stack([C+S*x+N*(.04+(z-.04)*sh) for x,z in prof],1)); f=lip['F3']; f=f if (normals(lip['X'],f)*np.repeat(N,10,0)).sum()>0 else None
        if f is None: lip['F3'],lip['FT3']=lip['F3'][:,::-1],lip['FT3'][:,::-1]
        add(lip,navy); z=teeth((C+N*.13)[2:-2],N[2:-2],S[2:-2],.4,.2); f=(normals(z['X'],z['F3'])*N.mean(0)).sum()>0
        if not f: z['F3'],z['FT3']=z['F3'][:,::-1],z['FT3'][:,::-1]
        add(z,metal); [add(z,metal) for z in puller(C[3]+N[3]*.2,N[3],S[3],2.)]
    done[:]=[z for z in done if z is not top]+new
