# The chapan: cut flat from its pattern, sewn, put on with the arms held out, and let hang while they come down. Over it a sash with its knot; under it a shirt's front and boots.
from sim import *
from scipy.spatial import cKDTree,Delaunay
# Centimetres: the mesh; long; half as wide at chest, waist and hem; the armhole; sleeve, half round at its top and cuff; the fronts past the middle; neck; the band
A_,L_,WC,WW,WH,AH,SL,SW,CU,OV,NK,BW=3.1,124.,28.,28.5,38.,25.,48.,24.5,15.,4.,8.4,3.2
BELT,WAIST=(-60.5,4.6),(49.,50.);  Q_=A_*.75**.5; sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1)); unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-9)
def line(*p,a=A_,end=False):
    """Places evenly along a line, its last left out."""
    p=np.array(p,float); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; t=np.linspace(0,s[-1],max(1,round(s[-1]/a))+1)[:None if end else -1]; return np.stack([np.interp(t,s,p[:,i]) for i in range(p.shape[1])],1)
def inside(P,O):
    a,b=O,np.roll(O,-1,0); x,y=P[:,:1],P[:,1:]; c=(a[:,1]>y)!=(b[:,1]>y); return ((x<(b[:,0]-a[:,0])*(y-a[:,1])/np.where(c,b[:,1]-a[:,1],1)+a[:,0])&c).sum(1)%2==1
def piece(sides,banded):
    """One piece of cloth: its edge as given, even triangles within in columns that run with the stripes, a row of corners where the band ends. Also which corners each side has, and the triangles of the band."""
    O=np.concatenate(sides); k=np.cumsum([0]+[len(s) for s in sides]); n=len(O); at=[np.r_[np.arange(k[i],k[i+1]),k[i+1]%n] for i in range(len(sides))]; turn=np.sign(sum(O[:,0]*np.roll(O[:,1],-1)-O[:,1]*np.roll(O[:,0],-1))); R=[line(*O[np.concatenate([at[i][:-1] for i in b]+[at[b[-1]][-1:]])],a=.05,end=True) for b in banded]; near=cKDTree(np.concatenate(R)); E=[O]
    for r in R: d=unit(np.gradient(r,axis=0)); q=r+BW*turn*np.stack([-d[:,1],d[:,0]],1); q=line(*q[(near.query(q)[0]>BW-.02)&inside(q,O)],end=True); E.append(q[cKDTree(O).query(q)[0]>.5*A_])
    E=np.concatenate(E); lo,hi=O.min(0),O.max(0); G=np.concatenate([np.stack([0*y+i*Q_,y],1) for i in range(int(lo[0]//Q_),int(hi[0]//Q_)+2) for y in [np.arange(lo[1]+A_*.5*(i%2),hi[1]+A_,A_)]]); G=G[inside(G,O)]; G=G[(cKDTree(E).query(G)[0]>.62*A_)&(near.query(G)[0]>BW)]
    P=np.concatenate([E,G]); F=Delaunay(P).simplices; F=F[inside(P[F].mean(1),O)]; a,b=P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]; ar=a[:,0]*b[:,1]-a[:,1]*b[:,0]; F=np.where((ar<0)[:,None],F[:,::-1],F)[np.abs(ar)>.05]; return P,F,at,near.query(P[F].mean(1))[0]<BW*.9
def halfwide(d): return np.interp(d,[0,AH,AH+18,AH+30,L_],[WC,WC,WW,WW+1.2,WH])
def pattern():
    """The left half, x to the side and y to the back over the shoulder (0), and its sleeve, y along the arm."""
    e=L_-WH**2/710; h=np.linspace(0,WH,9); hem=np.stack([h,L_-h*h/710],1); d=np.linspace(e-BW,AH,12); side=np.stack([halfwide(d),d],1); up=np.concatenate([[[WH,e]],line(*side),[[WC,AH]]]); t=np.linspace(0,np.pi/2,9); neck=np.stack([NK*np.cos(t),2.4*np.sin(t)],1); c=unit(np.array([SW-CU,-SL]))*-BW; under=np.concatenate([[[CU,SL]],line((CU,SL)-c,(SW,0)),[[SW,0]]])
    b=piece([line((5.,-L_),(-OV,-64),(-OV,-46),(-OV+.8,-39.5),(-.6,-31),(3.,-19.5),(6.1,-9),(7.6,-3.4),(NK,0)),line(*neck),np.concatenate([[[0,2.4]],line((0,2.4+BW),(0,L_-BW)),[[0,L_-BW]]]),line(*hem),up[:-1],line((WC,AH),(WC,-AH)),up[:0:-1]*[1,-1],line(*(hem[:0:-1]*[1,-1]),(5.,-L_))],[(7,0,1),(3,)])
    s=piece([line((-SW,0),(SW,0)),under[:0:-1],line((CU,SL),(-CU,SL)),under[:-1]*[-1,1]],[(2,)]); return b,s
def whole(g):
    """For each corner of the cloth: its place on the pattern, whether of the body (0) or a sleeve (1), and the side."""
    u,i=np.unique(g['F3'],return_index=True); i=g['FT3'].reshape(-1)[i]; return dict(g,n=len(u),p=g['T'][i],k=g['kind'][i].round().astype(int),s=np.sign(g['side'][i]))
def cut():
    """All of it sewn."""
    (P,F,b,bb),(Q,G,s,sb)=pattern(); nb,ns=len(P),len(Q); T=np.concatenate([P,Q,P*[-1,1],Q*[-1,1]]); o=np.cumsum([0,nb,ns,nb]); FT=np.concatenate([F,G[:,::-1]+o[1],F[:,::-1]+o[2],G+o[3]]); to=np.arange(len(T))
    def sew(a,b):
        assert len(a)==len(b)
        for i,j in zip(a,b): i,j=sorted((to[i],to[j])); to[to==j]=i
    for x,y in ((0,o[1]),(o[2],o[3])): sew(b[4]+x,b[6][::-1]+x); sew(b[5]+x,s[0][::-1]+y); sew(s[1]+y,s[3][::-1]+y)
    sew(b[2],b[2]+o[2]); return whole(dict(T=T,FT3=FT,F3=np.unique(to,return_inverse=True)[1][FT],kind=np.repeat([0.,1,0,1],[nb,ns,nb,ns]),side=np.repeat([1.,-1],nb+ns),band=np.r_[bb,sb,bb,sb]))
def finest(g,X):
    """Every triangle in four."""
    S,F=mask(g['n'],g['F3']); Q,FT=mask(len(g['T']),g['FT3'],False); return whole(dict(T=Q@g['T'],FT3=FT,F3=F,kind=Q@g['kind'],side=Q@g['side'],band=np.tile(g['band'],4))),S@X
def rods(g):
    """How long each edge was cut, and how far apart what lies across it."""
    F,FT,T=g['F3'],g['FT3'],g['T']; pairs=lambda f:np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); last=lambda f:np.concatenate([f[:,2],f[:,0],f[:,1]]); e,t,o,ot=pairs(F),pairs(FT),last(F),last(FT); s=np.sort(e,1); u,inv=np.unique(s,axis=0,return_inverse=True); inv=inv.reshape(-1); ln=np.linalg.norm(T[t[:,0]]-T[t[:,1]],axis=1); L=np.bincount(inv,ln)/np.bincount(inv)
    t=np.where((e[:,0]!=s[:,0])[:,None],t[:,::-1],t); d=(T[t[:,1]]-T[t[:,0]])/ln[:,None]; r=T[ot]-T[t[:,0]]; x=(r*d).sum(1); y=np.abs(d[:,0]*r[:,1]-d[:,1]*r[:,0]); q=np.argsort(inv,kind='stable'); i=np.flatnonzero(inv[q][1:]==inv[q][:-1]); i,j=q[i],q[i+1]; return np.concatenate([u,np.stack([o[i],o[j]],1)]),np.r_[L,np.hypot(x[i]-x[j],y[i]+y[j])],len(u)
def held(k):
    """The body with its arms out to the sides (0), or down as it stands (1); and its elbows and wrists."""
    t=ease()
    for s in 'LR':
        q=sided(s)
        for b,e,a,tw in ((f'upperarm01.{s}',f'lowerarm01.{s}',(q*.17,-1,-.06 if s=='L' else -.03),-10),(f'lowerarm01.{s}',f'wrist.{s}',(q*.07,-1,.26 if s=='L' else .32),18)): h=np.arctan2(1,q*a[0])*k+(1-k)*.12; t[b]=to((q*np.cos(h),-np.sin(h),a[2]*k),q*tw*k,e)
    R,Q=pose(t); return skin(V,WM,R,Q),{q:(Q[f'lowerarm01.{s}'],Q[f'wrist.{s}']) for q,s in ((1,'L'),(-1,'R'))}
USED=np.unique(BODY); LB=limb(WM)[USED]; HAND=WM[USED][:,[ix[b] for b in ix if b.startswith(('wrist','finger','metacarpal'))]].sum(1)>.6
class On:
    """What the cloth lies on, of the body as it is held: the trunk and legs, each arm to the wrist, the hands, or whatever is nearest."""
    def __init__(s,Q,bones): N=normals(Q,BODY); s.bones=bones; s.of={k:(cKDTree(Q[i]),Q[i],N[i]) for k,m in (('all',~HAND),('trunk',LB%2==0),(1,(LB==1)&~HAND),(-1,(LB==3)&~HAND),('hands',HAND)) for i in [USED[m]]}
    def __call__(s,k,Y,m,out):
        t,P,N=s.of[k]; j=np.flatnonzero(m); d,i=t.query(Y[j],k=4,distance_upper_bound=9); ok=np.isfinite(d[:,3]); j,d,i=j[ok],d[ok],i[ok]; w=1/(d+.1)**2; w/=w.sum(1,keepdims=True); return j,(P[i]*w[...,None]).sum(1),unit((N[i]*w[...,None]).sum(1)),out[j]
def girth():
    """How far the trunk reaches to each side at the waist."""
    q=X[USED[(LB%2==0)&(np.abs(X[USED,1]-BELT[0])<BELT[1]+1)]]; a=np.arctan2(q[:,0],q[:,2]+2); r=np.hypot(q[:,0],q[:,2]+2); th=np.linspace(-np.pi,np.pi,73); R=np.array([np.percentile(r[np.abs((a-t+np.pi)%(2*np.pi)-np.pi)<.2],95) for t in th]); K=np.exp(-np.linspace(-1.5,1.5,9)**2); return th,np.convolve(np.r_[R[-5:-1],R,R[1:5]],K/K.sum(),'valid')
class Cloth:
    """The robe on the body. Its lengths are those of the pattern (position-based, everything at once and averaged, as in sim.py)."""
    def __init__(s,g,X,bend=.3):
        s.X=X.copy(); s.V=np.zeros_like(X); s.E,s.L,m=rods(g); n=len(X); w=np.r_[np.ones(m),np.full(len(s.E)-m,bend)]; I=np.r_[s.E[:,0],s.E[:,1]]; s.G=sp.coo_matrix((np.r_[-w,w],(I,np.tile(np.arange(len(s.E)),2))),shape=(n,len(s.E))).tocsr(); s.c=(.75/np.bincount(I,np.r_[w,w],n))[:,None]
        p,k,q=g['p'],g['k'],g['s']; u,d=p[:,0]*q,np.abs(p[:,1]); front=p[:,1]<0; s.p=p; s.body=k==0; s.th,s.R=girth()
        s.over=np.where(s.body&front&(q>0),1.5*sm(10,5,u)*sm(20,42,d),0); high=s.body&(d<AH+6); s.on=[('all',high),('trunk',s.body&~high),(1,(k==1)&(q==1)),(-1,(k==1)&(q==-1))]  # the left front lies over the right one
        t=np.arctan2(p[:,1]/2.4,u/NK); s.nk=np.flatnonzero(s.body&(np.abs(np.hypot(u/NK,p[:,1]/2.4)-1)<.02)&(p[:,1]>-.1)); s.at=np.stack([q*8.9*np.cos(t),-9.2-1.8*np.sin(t),-1.8-8.6*np.sin(t)],1)[s.nk]; s.waist=np.where(front,WAIST[0],WAIST[1])-d; s.belt=np.flatnonzero(s.body&(np.abs(s.waist)<BELT[1])); s.shut=np.flatnonzero(s.body&front&(u<8)&(d>42)&(d<80)); s.cuffs=[(np.flatnonzero((k==1)&(q==i)&(p[:,1]>SL-10)),i) for i in (1,-1)]
    def kept(s,Y,on,room):
        """The neck on its place, the fronts together, the cuffs at the wrists, the waist no wider than the sash."""
        Y[s.nk]+=.3*(s.at-Y[s.nk]); Y[s.shut,0]+=.15*(s.p[s.shut,0]-Y[s.shut,0])
        for m,q in s.cuffs: a,o=on.bones[q]; ax=unit(o-a); r=Y[m]-o; c=r[s.p[m,1]>SL-4].mean(0); x=r-(r@ax)[:,None]*ax; Y[m]+=(.2*sm(SL-5,SL-2,s.p[m,1])*(1.8+s.p[m,1]-SL-r@ax))[:,None]*ax-.1*sm(SL-7,SL-3,s.p[m,1])[:,None]*(c-c@ax*ax)+.12*sm(SL-10,SL-1,s.p[m,1])[:,None]*(unit(x-c+c@ax*ax)*CU/np.pi-x+c-c@ax*ax)
        r=np.hypot(Y[:,0],Y[:,2]+1.6); m=s.body&(Y[:,1]>-17)&(r<8.7); Y[m]=(Y[m]-[0,0,-1.6])*np.c_[8.7/r[m],0*r[m]+1,8.7/r[m]]+[0,0,-1.6]
        if room is not None: Y[s.belt,1]+=.1*(BELT[0]+s.waist[s.belt]-Y[s.belt,1]); m=s.body&(np.abs(Y[:,1]-BELT[0])<BELT[1]); y=Y[m]+[0,0,2]; q=np.minimum(1,(np.interp(np.arctan2(y[:,0],y[:,2]),s.th,s.R)+room+s.over[m])/np.hypot(y[:,0],y[:,2])); Y[m]=y*np.c_[q,0*q+1,q]-[0,0,2]
    def run(s,on,times,room=None,hands=True,damp=.9,g=.02,iters=20,out=1.2,stick=.4,wide=2.2):
        a,b=s.E.T; e=s.E; A=sp.coo_matrix((np.ones(2*len(e)),(np.r_[a,b],np.r_[b,a])),shape=(len(s.X),)*2).tocsr(); A=((A@A)>0).tocsr()
        for i in range(times):
            if i%3==0: near=[on(k,s.X,m,out+s.over) for k,m in s.on]+([on('hands',s.X,s.X[:,1]<-60,0*s.over+.8)] if hands else [])
            if i%2==0: c=cKDTree(s.X).query_pairs(wide,output_type='ndarray'); c=c[~np.asarray(A[c[:,0],c[:,1]]).ravel()&(s.over[c].max(1)<.1)]
            rm=room and np.interp(i,[0,times*.7],room); s.V*=damp; s.V[:,1]-=g; Y=s.X+s.V
            for it in range(iters):
                d=Y[a]-Y[b]; l=np.sqrt((d*d).sum(1))+1e-9; Y+=(s.G@((1-s.L/l)[:,None]*d))*s.c; s.kept(Y,on,rm)
                if it%4==3 and len(c): d=Y[c[:,0]]-Y[c[:,1]]; l=np.sqrt((d*d).sum(1))+1e-9; d*=(.35*np.maximum(0,wide-l)/l)[:,None]; np.add.at(Y,c[:,0],d); np.add.at(Y,c[:,1],-d)
                for m,q,n,o in near:
                    y=Y[m]; h=((y-q)*n).sum(1); on_=(h<o)&(h>-7); push=np.where(on_,o-h,0)[:,None]*n
                    if it==iters-1: t=y-s.X[m]+push; t-=(t*n).sum(1,keepdims=True)*n; Y[m]=y+push-t*(stick*on_)[:,None]
                    else: Y[m]=y+.6*push
            s.V=Y-s.X; s.V*=np.minimum(1,3/(np.linalg.norm(s.V,axis=1,keepdims=True)+1e-9)); s.X=Y
        return s
def begin(g):
    """Round a person with the arms out."""
    p,kind,s=g['p'],g['k'],g['s']; u=p[:,0]*s; d=np.abs(p[:,1]); w=sm(0,AH,d); t=u/halfwide(d)*np.pi/2; a=np.minimum(d/21,1)*np.pi/2; b=13.5*np.sin(a)*(1+.35*sm(40,L_,d))+3*((s>0)&(p[:,1]<0))*sm(14,6,u)*sm(20,42,d); body_=np.stack([s*(u*(1-w)+w*18*halfwide(d)/WC*np.sin(t)),-9.5-3*sm(8,20,np.abs(u))-13.5*(1-np.cos(a))-np.maximum(d-21,0),np.where(p[:,1]>0,-1,1)*b*(1-w+w*np.cos(t))-1.6],1)
    r=np.interp(p[:,1],[0,SL],[SW,CU])/np.pi; a=u/np.maximum(r,1); return np.where((kind==1)[:,None],np.stack([s*(WC-2+p[:,1]),-19.5-.12*p[:,1]+(r+1)*np.cos(a),-2.4-(r+1)*np.sin(a)],1),body_)+np.random.default_rng(1).normal(0,.05,(g['n'],3))
def drape(say=lambda *a:None):
    g=cut(); c=Cloth(g,begin(g)); c.run(On(*held(0)),50,hands=False,damp=.85); say('on',g,c.X)
    for a in np.linspace(0,1,37)[1:]: c.run(On(*held(a)),6,hands=a>.8)
    on=On(*held(1)); c.run(on,40); say('down',g,c.X); c.run(on,90,(9,1.6)).run(on,120,(1.6,1.6),damp=.93).run(on,40,(1.6,1.6),damp=.6); say('still',g,c.X); f,Y=finest(g,evened(g,c.X,2)); say('finer',f,Y); Y=Cloth(f,Y).run(on,40,(1.6,1.6),damp=.7,wide=1.2).X; Z=evened(f,smoothed(Y,edges(f['F3'])[1]),4); say('fine',f,Z); return f,Z,g
def edges(F,G=None):
    """All of them, as their triangles run; those at the edge of the cloth; and these again by G, the same triangles on the cloth."""
    pairs=lambda f:np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); e=pairs(F); _,i,c=np.unique(np.sort(e,1),axis=0,return_index=True,return_counts=True); return (e[i],e[i[c==1]])+(() if G is None else (pairs(G)[i[c==1]],))
def smoothed(X,E,times=5):
    """A line of the cloth without its corners, and a ring as wide as it was."""
    n=len(X); M=sp.coo_matrix((np.ones(2*len(E)),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(n,n)).tocsr(); two=(np.asarray(M.sum(1)).ravel()==2)[:,None]
    for k in (.5,-.52)*times: X=np.where(two,X+k*(.5*(M@X)-X),X)
    return X
def evened(f,X,times):
    """The stripes run straight: each corner goes where those round it, by their places on the cloth, would have it."""
    F,G,T=f['F3'],f['FT3'],f['T']; m=len(T); e=T[G[:,1:]]-T[G[:,:1]]; inv=np.linalg.inv(e+0); i=np.concatenate([F[:,[0,1,2]],F[:,[0,1,2]]]).T.reshape(-1); c=np.concatenate([F[:,[1,2,0]],F[:,[2,0,1]]]).T.reshape(-1); ti=np.concatenate([G]*2).T.reshape(-1); tc=np.concatenate([G[:,[1,2,0]],G[:,[2,0,1]]]).T.reshape(-1); A=sp.coo_matrix((np.ones(len(ti)),(ti,tc)),shape=(m,m)).tocsr()+sp.eye(m); A=sp.diags(1/np.asarray(A.sum(1)).ravel())@A; n=np.bincount(i,minlength=f['n'])[:,None]; own=sp.coo_matrix((np.ones(F.size),(G.reshape(-1),np.repeat(np.arange(len(F)),3))),shape=(m,len(F))).tocsr(); own=sp.diags(1/np.maximum(np.asarray(own.sum(1)).ravel(),1))@own; dT=T[tc]-T[ti]; sum_=sp.coo_matrix((np.ones(len(i)),(i,np.arange(len(i)))),shape=(f['n'],len(i))).tocsr()
    for _ in range(times): J=np.einsum('fij,fjk->fik',inv,X[F[:,1:]]-X[F[:,:1]]).reshape(-1,6); J=A@(A@(own@J)); X=X+.6*((sum_@(X[c]-np.einsum('ij,ijk->ik',dT,J[ti].reshape(-1,2,3))))/n-X)
    return X
def coat(f,Y):
    """The cloth a little quilted, and its band, that turns round the edge and in."""
    F,G,b,T=f['F3'],f['FT3'],f['band'],f['T']; n,m=len(Y),len(T); have=lambda F:np.isin(np.arange(n),F); rim=have(F[~b])&have(F[b]); _,E,Et=edges(F,G); _,C,Ct=edges(F[b],G[b]); k=rim[C].all(1); C,Ct=C[k],Ct[k]
    Y=smoothed(Y,C); N=normals(Y,F); puff=np.where(rim,0,.62*np.abs(np.sin(np.pi*f['p'][:,0]/(2*Q_)))**.8-.36); cloth=dict(X=Y+N*puff[:,None],F3=F[~b],T=T,FT3=G[~b])
    def away(E,at,N):
        """From the band outwards over these edges."""
        t=np.zeros((len(at),3)); v=np.cross(at[E[:,1]]-at[E[:,0]],N[E[:,0]]); [np.add.at(t,E[:,j],v) for j in (0,1)]; return unit(t)
    o,r=away(E,Y,N),away(C,Y,N); up=np.tile([0,0,1.],(m,1)); up[f['side']<0]*=-1; up[f['kind']>.5]*=-1; flat=np.c_[T,0*T[:,0]]; oT,rT=away(Et,flat,up)[:,:2],away(Ct,flat,up)[:,:2]; th=.43; top=Y+N*.22; top[rim]=(Y-r*.18+N*.2)[rim]; mid=Y-N*(th-.22); q=np.pi/4
    rows=[top]+[mid+N*th*np.sin(a)+o*th*np.cos(a) for a in (q,0,-q)]+[mid-N*th,Y+r*.9-N*.4]; places=[T]+[T+oT*th*a for a in (q,2*q,3*q)]+[T+oT*th*4*q*(np.abs(oT).sum(1)>0)[:,None],T-rT*.9]; join=lambda E,i,j,n:np.concatenate([np.stack([E[:,0]+i*n,E[:,1]+j*n,E[:,1]+i*n],1),np.stack([E[:,0]+i*n,E[:,0]+j*n,E[:,1]+j*n],1)])
    made=lambda B,E,C,n:np.concatenate([B,B[:,::-1]+4*n]+[join(E,i,i+1,n) for i in range(4)]+[join(C,0,5,n)]); return cloth,dict(X=np.concatenate(rows),T=np.concatenate(places),F3=made(F[b],E,C,n),FT3=made(G[b],Et,Ct,m))
def sheet(P,T,flip=False):
    """Triangles of rows of places; if the cloth has a column more than the places, it goes round."""
    m,n=P.shape[:2]; c=T.shape[1]; i,j=[a.reshape(-1) for a in np.meshgrid(np.arange(m-1),np.arange(c-1),indexing='ij')]; q=lambda w:np.stack([i*w+j%w if w==n else 0,0*i],0); at=lambda w,a,b:(i+a)*w+(j+b)%w; F=[np.concatenate([np.stack([at(w,0,0),at(w,0,1),at(w,1,1)],1),np.stack([at(w,0,0),at(w,1,1),at(w,1,0)],1)]) for w in (n,c)]
    if flip: F=[f[:,::-1] for f in F]
    k=(F[0][:,0]!=F[0][:,1])&(F[0][:,1]!=F[0][:,2])&(F[0][:,0]!=F[0][:,2]); return dict(X=P.reshape(-1,3),T=T.reshape(-1,2),F3=F[0][k],FT3=F[1][k])
def joined(ps):
    a=np.cumsum([0]+[len(p['X']) for p in ps]); b=np.cumsum([0]+[len(p['T']) for p in ps]); return dict(X=np.concatenate([p['X'] for p in ps]),T=np.concatenate([p['T'] for p in ps]),F3=np.concatenate([p['F3']+i for p,i in zip(ps,a)]),FT3=np.concatenate([p['FT3']+i for p,i in zip(ps,b)]))
def curve(p,n):
    """Smoothly through some places."""
    from scipy.interpolate import CubicSpline
    p=np.array(p,float); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; return CubicSpline(s,p)(np.linspace(0,s[-1],n)),np.linspace(0,s[-1],n)
def folds(u,k,ph): return np.abs(np.sin(np.pi*(k*u+ph)))**.75-.6  # round backs, sharp valleys
def strand(path,wide,thick,fold,k,ph,n=30,rows=26,end=None,face=(0,0,1)):
    """Gathered cloth along a line: so wide, so thick, its folds so deep. end: how its last edge is cut, further by so much at each place across."""
    p,s=curve(path,rows); v=np.linspace(0,1,rows); at=lambda a:np.interp(v,np.linspace(0,1,len(a)),a)[:,None]; w,t,f=at(wide),at(thick),at(fold); d=unit(np.gradient(p,axis=0)); x=unit(np.cross(d,np.array(face,float))); z=np.cross(x,d); a=np.arange(n)/n*2*np.pi; c,q=np.cos(a),np.sin(a); u=(np.sign(c)*np.abs(c)**.8)[None]/2
    if end is not None: t=t*np.where(v>.999,0,1)[:,None]
    y=t/2*(np.sign(q)*np.abs(q)**.7)[None]+f*folds(u+.5,k,ph+.25*np.sin(3*v[:,None])); P=p[:,None]+x[:,None]*(w*u)[...,None]+z[:,None]*y[...,None]
    if end is not None: P=P+d[:,None]*(end(u)*(v[:,None]**2))[...,None]
    g=np.r_[np.abs(np.diff(np.r_[u[0],u[0][:1]]))]; T=np.stack([np.tile(np.r_[0,np.cumsum(g)][None]*max(wide)*1.3,(rows,1)),np.tile(s[:,None],(1,n+1))],-1); return sheet(P,T,True)
def sash(R):
    """Wound twice round the waist, gathered towards its knot. R: the places of the robe."""
    Q=R[(np.abs(R[:,1]-BELT[0])<9)&(np.hypot(R[:,0],R[:,2]+2)<24)&(np.abs(R[:,0])<18.5)]; ang,rad=np.arctan2(Q[:,0],Q[:,2]+2),np.hypot(Q[:,0],Q[:,2]+2); tr=cKDTree(np.stack([np.r_[ang-2*np.pi,ang,ang+2*np.pi]*15,np.tile(Q[:,1],3)],1)); rr=np.tile(rad,3)
    def lies(th,y):
        d,i=tr.query(np.stack([th*15,y],-1).reshape(-1,2),k=10); return np.max(rr[i]-.12*d,1).reshape(th.shape)
    KN=.10; n,m=100,15; th=np.linspace(0,2*np.pi,n+1)[:-1]+KN; v=np.linspace(0,1,m); off=np.minimum(th-KN,2*np.pi-(th-KN)); near=sm(1.7,.1,off); rng=np.random.default_rng(4); wave=lambda k:sum(rng.normal(0,1/j)*np.sin(j*(th-KN)+rng.uniform(0,6)) for j in range(1,k))
    half=4.4-2.1*near**1.5; mid=BELT[0]+.35*np.sin(th*2+1)+.3*near; TH,V_=np.meshgrid(th,v,indexing='ij'); Yb=mid[:,None]+half[:,None]*(2*V_-1)*(1+.05*wave(6)[:,None]); ker=np.hanning(13); ker/=ker.sum(); ring=lambda a,k:np.concatenate([a[-k:],a,a[:k]]); soft=lambda a:np.convolve(ring(a,6),ker,'valid'); base=lies(TH,Yb); base=np.stack([soft(np.max([ring(c,2)[i:i+n] for i in range(5)],0)) for c in base.T],1); body_=soft(np.max(base,1))
    # its folds run round and slowly change; where one winding ends over the other there is a step
    f=(.5+.15*near)[:,None]*(folds(V_,3.4,.16*wave(5)[:,None]+.1)*(.75+.25*np.tanh(wave(7)))[:,None]+.4*folds(V_,7,.3*wave(6)[:,None])*(.6+.4*np.tanh(wave(8)))[:,None]); step=.28*sm(-.03,.03,V_-.42-.28*np.sin(TH*.5+.4)-.05*wave(5)[:,None]); r=soft(np.max(np.maximum(base+.15,body_[:,None]+.25),1))[:,None]+.45+f+step+(.5*near+1.2*sm(.3,.03,off))[:,None]; e=sm(0,.10,V_)*sm(1,.90,V_); r=np.where((V_==0)|(V_==1),base-.35,base+.1+(r-base-.1)*e**.6)
    P=np.stack([r*np.sin(TH),Yb,r*np.cos(TH)-2],-1); wound=sheet(np.transpose(P,(1,0,2)),np.stack(np.meshgrid(np.linspace(0,1,m)*13,np.linspace(0,2*np.pi*15.5,n+1),indexing='ij'),-1))
    c=np.array([np.sin(KN),0,np.cos(KN)]); side=np.array([c[2],0,-c[0]]); o=c*(body_[0]+.9)+[0,BELT[0]+.3,-2]; at=lambda *p:np.array([o+side*x+np.array([0,y,0])+c*z for x,y,z in p])
    F_=R[(R[:,2]>0)&(np.abs(R[:,0])<16)&(R[:,1]>-105)]; tf=cKDTree(F_[:,:2])
    def hang(x0,x1,y0,y1,k=9):
        """Down over the skirt."""
        t=np.linspace(0,1,k); x=o[0]+x0+(x1-x0)*t**.8; y=o[1]+y0+(y1-y0)*t; d,i=tf.query(np.stack([x,y],1),k=14); z=np.max(F_[i,2],1); z=np.maximum(z,np.convolve(np.r_[z[0],z,z[-1]],np.ones(3)/3,'valid')); return np.stack([x,y,z+1.],1)
    la,lb=hang(1.3,3.6,-3.6,-27),hang(-1.2,-4.2,-3.4,-18.5)
    ps=[wound,strand(at((-.1,.8,-1.),(-.3,2.1,.3),(-.1,2.,2.2),(.3,.1,3.),(.5,-1.7,2.5),(.35,-2.6,1.1),(.1,-2.,-.6)),[2.,2.6,3.2,3.4,3.2,2.7,2.2],[.7,.8,.9,.9,.9,.8,.7],[.2,.28,.32,.32,.32,.28,.2],3,.2,rows=16,n=18,face=tuple(c)),
        strand(np.r_[at((.5,-.4,1.3),(.9,-1.9,1.5)),la],[1.8,2.4,3.,4.2,5.2,6.,6.6,7.,7.2],[1.1,1.,.8,.6,.5,.45,.4,.4,.35],[.3,.5,.6,.62,.6,.55,.5,.45,.4],3.4,.15,rows=24,n=26,end=lambda u:4.5*(.5-np.abs(u-.12))-1),
        strand(np.r_[at((-.4,-.4,1.1),(-.8,-1.9,1.2)),lb],[1.8,2.4,3.2,4.4,5.4,6.2,6.8,7.2],[1.1,1.,.8,.6,.5,.45,.4,.35],[.3,.5,.62,.65,.6,.55,.5,.42],3.1,.55,rows=18,n=26,end=lambda u:-4.*(np.abs(u+.2))+1)]; return joined(ps)
def shirt():
    """What is seen of a white shirt: a low standing collar, the front with its placket, two buttons."""
    H=np.load('../w/built.npz')['P']; B=X[USED[LB==0]]; g=finer(dict(P=X,W=np.zeros((NB,1)),T=np.zeros((1,2)),F=BODY[(limb(WM)[BODY]%2==0).all(1)].tolist(),FT=np.zeros((int((limb(WM)[BODY]%2==0).all(1).sum()),3),int).tolist()),1)['P']; g=g[(g[:,1]>-60)&(g[:,1]<-13)]; Q=np.concatenate([H[(H[:,1]<-7)&(H[:,2]<7)],g]); a=np.arctan2(Q[:,0],Q[:,2]+1.6); r=np.hypot(Q[:,0],Q[:,2]+1.6); tr=cKDTree(np.stack([np.r_[a-2*np.pi,a,a+2*np.pi]*9,np.tile(Q[:,1],3)],1)); r=np.tile(r,3)
    def out(th,y): d,i=tr.query(np.stack([np.broadcast_to(th,y.shape)*9,y],-1).reshape(-1,2),k=8); w=1/(d+.15)**2; return ((r[i]*w).sum(1)/w.sum(1)).reshape(y.shape)
    from scipy.ndimage import gaussian_filter1d as G; even=lambda a,k:(lambda b:np.concatenate([b,b[...,:1]],-1))(G(a[...,:-1],k,mode='wrap'))
    n=64; t=np.linspace(-1,1,n+1); th=np.pi*(.55*t+.45*t**3); foot=-13.-2.9*np.cos(th)-.1*np.cos(2*th); far=12+25*sm(1.5,.6,np.abs(th)); ys=np.linspace(0,1,60)[:,None]*-40+foot[None]; rs=np.maximum.accumulate(even(G(out(th[None],ys),2,axis=0,mode='nearest'),3),0); a,b=np.gradient(rs,axis=0),np.gradient(ys,axis=0); l=np.hypot(a,b)+1e-6; rs,ys=rs-b/l*.6,ys+a/l*.6; L=np.concatenate([0*th[None],np.cumsum(np.hypot(np.diff(rs,axis=0),np.diff(ys,axis=0)),0)]); m=14; S_=np.linspace(0,1,m)[:,None]*far[None]; Y=np.stack([np.interp(S_[:,i],L[:,i],ys[:,i]) for i in range(n+1)],1); Ro=np.stack([np.interp(S_[:,i],L[:,i],rs[:,i]) for i in range(n+1)],1)
    x=lambda R_,Y_,t_:np.stack([R_*np.sin(t_),Y_,R_*np.cos(t_)-1.6],-1)
    drape_=.3*np.sin(S_*.5+3*np.abs(th)[None]*2)*sm(2,9,S_)*sm(1.1,.6,np.abs(th))[None]+.25*np.sin(np.abs(th)[None]*17+S_*.12)*sm(1,8,S_)*sm(.12,.3,np.abs(th))[None]; P=x(Ro+drape_,Y,th[None]); yoke=sheet(P,np.stack([th[None]*(6.5+S_*.25),S_],-1),True)
    # the collar: up, over its edge, and down inside; its ends meet rounded under the throat
    nk=even(out(th,foot+1.4),6); base=np.maximum(Ro[0],nk+.45); top=2.9-1.1*sm(.16,0,np.abs(th))**2; row=[(0,.0,-.35),(.12,.16,0),(.5,.2,0),(.9,.16,0),(1.,.06,0),(1.,-.10,0),(.88,-.17,0),(.4,-.18,0),(0,-.12,0)]; C=np.stack([x((base*(1-k)+(nk+.62)*k)+e,foot+top*k+d,th) for k,e,d in row],0); gap=.035*np.sign(np.where(th==0,1,th))*sm(.2,0,np.abs(th)); col=sheet(C,np.stack([np.broadcast_to(th*7.5,(len(row),n+1)),np.broadcast_to(np.array([0,.4,1.5,2.7,3,3.2,3.5,4.8,6])[:,None],(len(row),n+1))],-1),False)
    i=n//2; s=np.linspace(0,30,22); y=np.interp(s,L[:,i],ys[:,i]); z=np.interp(s,L[:,i],rs[:,i])-1.6; w=np.array([-1.45,-1.42,-1.2,0,1.2,1.42,1.45]); h=np.array([-.25,.12,.2,.24,.2,.12,-.25]); bow=.03*w**2; pl=sheet(np.stack([np.broadcast_to(w,(22,7)),np.broadcast_to(y[:,None],(22,7)),z[:,None]+.12+h-bow],-1),np.stack([np.broadcast_to(w,(22,7)),np.broadcast_to(s[:,None],(22,7))],-1),True)
    return joined([yoke,col,pl]),[(0,np.interp(q,s,y),np.interp(q,s,z)+.42) for q in (4.5,12.5,20.5)]
def button(p,r=.55,h=.2):
    a=np.arange(10)/10*2*np.pi; row=[(.001,.05),(.5,.04),(.85,0),(1,-.08),(1,-h)]; P=np.array([[p+np.array([r*k*np.cos(b),r*k*np.sin(b),e]) for b in a] for k,e in row]); return sheet(P,np.stack(np.meshgrid(np.arange(5)*.1,np.arange(11)*.3,indexing='ij'),-1),True)
def worn(name,q,lay,weave,color,rough,W,**more):
    """A piece of what is worn, with the weights of its corners, or (places, weights) of what it lies on."""
    if isinstance(W,tuple): d,i=cKDTree(W[0]).query(q['X'],k=3); w=1/(d+.05); W=(W[1][i]*w[...,None]).sum(1)/w.sum(1)[:,None]
    q=part(dict(q,P=q['X'],W=W),slice(None)); return dict(q,name=name,mat={},lay=lay,look=dict(weave=weave,color=color,rough=rough,**more))
def bones(f,Y):
    """The robe goes with the body under it: a sleeve with its arm, the rest with the trunk, and gradually from one to the other round the seam."""
    p,arm=np.abs(f['p']),f['k']==1; below=sm(AH+14,AH-10,np.where(arm,p[:,0]*AH/SW,p[:,1])); go=np.where(arm,below+(1-below)*sm(0,10,p[:,1]),below*sm(15,WC,p[:,0]))[:,None]
    def of(m,q): i=USED[q&~HAND]; d,j=cKDTree(X[i]).query(Y[m],k=6); w=1/(d+.5); return (WM[i][j]*w[...,None]).sum(1)/w.sum(1)[:,None]
    W=(1-go)*of(slice(None),LB%2==0); fore=WM[USED][:,[i for b,i in ix.items() if b.startswith(('lowerarm','wrist'))]].sum(1); low=np.where(arm,sm(9,16,p[:,1]),0)[:,None]
    # of the forearm only what is well down the sleeve: under the arm the cloth hangs beside the elbow and is none of it
    for q in (1,-1): m,l=f['s']==q,LB==(1 if q>0 else 3); W[m]+=go[m]*((1-low[m])*of(m,l&(fore<.01))+low[m]*of(m,l))
    return W
def chapan(done):
    f,Y,g=drape(); c,b=coat(f,Y); W=bones(f,Y); trunk=(Y[f['k']==0],W[f['k']==0]); y=c['X'][:,1]; hid=(f['k']==0)&(np.abs(y-BELT[0])<3.2); k=~hid[c['F3']].all(1); s=sash(np.concatenate([c['X'][f['k']==0],b['X']]))
    # the inside of the skirt, seen where it parts: the corners cut first are still the first ones
    Z=Y[:g['n']]; N=normals(Z,g['F3']); l=~g['band']&(Z[g['F3']][:,:,1].max(1)<-82)
    # the boots whole, and of the trousers what is seen between the skirts
    boots=[q for q in done if 'boots' in q['name']][0]; o=garment(boots['name']); o['F3'],o['FT3']=tri_of(o); boots.update(o,X=posed(o)); legs=[q for q in done if 'trousers' in q['name']][0]; tucked(legs,boots)
    sh,bu=shirt(); e=Y[np.unique(edges(f['F3'])[1])]; e=e[(e[:,1]>-60)&(e[:,1]<-12)&(e[:,2]>0)&(np.abs(e[:,0])<14)]; C=sh['X'][sh['F3']].mean(1); d=(cKDTree(e[:,:2]*[1,.6]).query(C[:,:2]*[1,.6])[0]); far=np.array([np.abs(e[np.abs(e[:,1]-h)<2.5][:,0]).max(initial=0) for h in C[:,1]]); sk=(C[:,1]>-47)&((np.abs(C[:,0])<far+2.5)&(C[:,2]>0)|(C[:,1]>np.where(C[:,2]<-3,-15.5,-18))); body_=(X[USED[LB==0]],WM[USED[LB==0]])
    # on the shoulders the shirt is nearly level and would lie in them: there it is the skin that is seen, a little out
    from dress import neck_patch
    p,q,_e=neck_patch(); nn=normals(p,q); C=p[q].mean(1); r=np.hypot(C[:,0],C[:,2]+1.6); q=q[(C[:,1]<-9.5)&(r>6.25)&(C[:,1]>np.where(C[:,2]<-3,-16.5,-19.5))&(np.abs(C[:,0])<15)]; p=p+nn*.28; under=dict(X=p,F3=q,T=np.stack([p[:,0],np.hypot(p[:,1],p[:,2])],1),FT3=q)
    lined=joined([b,dict(X=Z-N*.55,F3=g['F3'][l][:,::-1],T=g['T'],FT3=g['FT3'][l][:,::-1])])
    done+=[worn('chapan',dict(c,F3=c['F3'][k],FT3=c['FT3'][k]),'top','bekasab','#ffffff',.8,W,dye=1),worn('jiyak',lined,'top','velvet','#3a1018',.95,np.concatenate([W]*(len(b['X'])//len(W))+[W[:g['n']]])),worn('belbog',s,'top','satin','#8c1f2a',.5,trunk),worn('shirt',joined([dict(sh,F3=sh['F3'][sk],FT3=sh['FT3'][sk]),under]),'top','linen','#ece9e0',.9,body_),worn('buttons',joined([button(p) for p in bu]),'top','plain','#d9d3c2',.4,body_)]
def tucked(q,boots):
    """Trousers in the boots: drawn in over their tops and then down inside; and of both only what may be seen."""
    Y=q['X'].copy(); B=boots['X']; boots.update(part(boots,boots['X'][boots['F3']][:,:,1].max(1)<-109))
    for s in (1,-1):
        r=B[(B[:,0]*s>0)&(B[:,1]<-107)&(B[:,1]>-116)]; o=r.mean(0)*[1,0,1]; m=np.flatnonzero((Y[:,0]*s>0)&(Y[:,1]<-92)); at=lambda P:(np.arctan2(P[:,0],P[:,2]),np.hypot(P[:,0],P[:,2])); a,l=at(r-o); d=(Y[m]-o)*[1,0,1]; b,k=at(d); R=np.array([np.percentile(l[np.abs((a-x+np.pi)%(2*np.pi)-np.pi)<.35],85) for x in b]); y=Y[m,1]; want=R+np.interp(y,[-114,-111,-108.5,-104,-92],[-1.2,-.8,.6,1.6,6]); Y[m]-=d*np.maximum(0,1-want/np.maximum(k,.1))[:,None]
    q['X']=Y; C=Y[q['F3']].mean(1); q.update(part(q,(C[:,1]<-74)&(C[:,1]>-112.5)&(np.abs(C[:,0])<15)&(C[:,2]>-7)))
def part(q,k):
    """Those triangles only."""
    u,f=np.unique(q['F3'][k],return_inverse=True); v,t=np.unique(q['FT3'][k],return_inverse=True); return dict(X=q['X'][u],P=q['P'][u],W=q['W'][u],F3=f.reshape(-1,3),T=q['T'][v],FT3=t.reshape(-1,3))
