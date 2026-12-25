# A man's overcoat: camel wool, to the knee, buttoned over what is under it. The jacket of a suit let out and let down, hung on the shape again, and then sewn: collar and lapels, seams, hems, pockets, buttons.
from sim import *
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
smooth=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-9)
WAY=('X','P','W','T')  # what each corner has; T, a place on the cloth for each piece it was cut into
edges=lambda F:np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1)
def rims(F): u,c=np.unique(edges(F),axis=0,return_counts=True); return u[c==1]
def adj(F,n): e=np.unique(edges(F),axis=0); A=sp.coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(n,n)).tocsr(); return sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
def only(M,k):
    """Those triangles, and the corners they stand on."""
    F=M['F'][k]; u=np.unique(F); r=np.full(len(M['X']),-1); r[u]=np.arange(len(u)); return dict({a:M[a][u] for a in WAY},F=r[F],I=M['I'][k]),u
def cleft(M,e,at,new=None):
    """The edges e (sorted pairs) are each divided at one place; triangles after them."""
    n=len(M['X']); mid={tuple(k):n+i for i,k in enumerate(e.tolist())}; at=at[:,None]; O={}
    for a in WAY: v=M[a]; t=at[...,None] if v.ndim==3 else at; O[a]=np.concatenate([v,v[e[:,0]]*(1-t)+v[e[:,1]]*t])
    if new: 
        for a,v in new.items(): O[a][n:]=v
    X=O['X']; F=[];I=[]
    for f,i in zip(M['F'].tolist(),M['I'].tolist()):
        m=[mid.get((min(f[k],f[(k+1)%3]),max(f[k],f[(k+1)%3]))) for k in range(3)]; k=sum(x is not None for x in m)
        if k==0: t=[f]
        elif k==1: j=next(q for q in range(3) if m[q] is not None); a,b,c=f[j],f[(j+1)%3],f[(j+2)%3]; t=[[a,m[j],c],[m[j],b,c]]
        elif k==2:
            j=next(q for q in range(3) if m[q] is None); a,b,c=f[j],f[(j+1)%3],f[(j+2)%3]; p,q=m[(j+1)%3],m[(j+2)%3]; t=[[p,c,q]]+([[a,b,p],[a,p,q]] if ((X[a]-X[p])**2).sum()<((X[b]-X[q])**2).sum() else [[a,b,q],[b,p,q]])
        else: t=[[f[0],m[0],m[2]],[m[0],f[1],m[1]],[m[2],m[1],f[2]],m]
        F+=t; I+=[i]*len(t)
    return dict(O,F=np.array(F),I=np.array(I))
def slit(M,f,hold,snap=.22):
    """A line of edges where f is nought; what is close to it already is moved onto it, but not what is held. Gives the mesh and f on it."""
    f=f.copy(); e=np.unique(edges(M['F']),axis=0); a,b=f[e[:,0]],f[e[:,1]]; x=(a*b<0); e=e[x]; t=a[x]/(a[x]-b[x]); M=dict(M,**{k:M[k].copy() for k in WAY}); done=set()
    for (i,j),s in sorted(zip(e.tolist(),t.tolist()),key=lambda q:min(q[1],1-q[1])):
        k,o,s=(i,j,s) if s<.5 else (j,i,1-s)
        if s>snap: break
        if k in done or o in done or hold[k]: continue
        for w in ('X','P'): M[w][k]=M[w][k]*(1-s)+M[w][o]*s
        t_=M['T'][k]*(1-s)+M['T'][o]*s; M['T'][k]=np.where(np.isnan(t_),M['T'][k],t_); f[k]=0; done.add(k)
    a,b=f[e[:,0]],f[e[:,1]]; x=a*b<0; e=e[x]; t=a[x]/(a[x]-b[x]); return cleft(M,e,t),np.r_[f,np.zeros(len(e))]
def finely(M,long,times=4,but=None):
    """No edge longer than that (a number for each corner): new corners where the cloth bends to, not on the straight."""
    for _ in range(times):
        F,X=M['F'],M['X']; h=edges(F); opp=np.concatenate([F[:,2],F[:,0],F[:,1]]); u,inv,c=np.unique(h,axis=0,return_inverse=True,return_counts=True); inv=inv.reshape(-1); L=np.broadcast_to(long,len(X)) if np.ndim(long)==0 else long
        go=np.linalg.norm(X[u[:,0]]-X[u[:,1]],axis=1)>L[u].mean(1)
        if but is not None: go&=~(np.r_[but,np.zeros(len(X)-len(but),bool)][u].all(1))
        if not go.any(): break
        N=normals(X,F); new={}
        for w in ('X','P'):
            V_=M[w]; n=N if w=='X' else normals(V_,F); a,b=V_[u[:,0]],V_[u[:,1]]; d=b-a; new[w]=((a+b)/2+(np.where(c==2,1.,0)*np.clip((d*(n[u[:,1]]-n[u[:,0]])).sum(1),-.5,.5)/8*np.where(c==2,1,0))[:,None]*unit(n[u[:,0]]+n[u[:,1]]))[go]
        if np.ndim(long): long=np.r_[long,L[u].mean(1)[go]]
        M=cleft(M,u[go],np.full(go.sum(),.5),new)
    return M
JACKET='toigo_male_suit_tie_and_jacket'
def row_of(Q,X,start):
    """Along the cloth from one edge to the other, square by square."""
    at={}; [at.setdefault(v,[]).append(i) for i,f in enumerate(Q.tolist()) for v in f]; near=lambda v:{f[(f.index(v)+k)%4] for i in at[v] for f in [Q[i].tolist()] for k in (1,3)}
    path=[start]; go=max(near(start),key=lambda j:abs(unit(X[j]-X[start])[0]))
    while True:
        a,b=path[-1],go; path.append(b); has=[i for i in at[b] if a in Q[i]]; nxt=[j for j in near(b) if not any(j in Q[i] for i in has)]
        if len(nxt)!=1 or nxt[0] in path: return path
        go=nxt[0]
HEM,CUFF=-114.5,-77.
def shell():
    """The jacket without what hangs below its waist, let out all round; and the skirt of the coat from there, in one with it."""
    g=garment(JACKET); g['F3'],g['FT3']=tri_of(g); X0=posed(g); c=parts(g); on=c==c[np.argmax(np.where(np.abs(X0[:,0])>27,X0[:,1],-99))]; k=on[g['F3']].all(1); F,FT=g['F3'][k],g['FT3'][k]
    I=connected_components(sp.coo_matrix((np.ones(2*len(FT)),(np.r_[FT[:,0],FT[:,1]],np.r_[FT[:,1],FT[:,2]])),shape=(len(g['T']),)*2),directed=False)[1][FT[:,0]]; I=np.unique(I,return_inverse=True)[1]
    T=np.full((len(X0),12,2),np.nan)
    for i in range(I.max()+1):
        m=I==i; a,b=X0[F[m]],g['T'][FT[m]]; A=np.linalg.norm(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]),axis=1).sum(); d,e=b[:,1]-b[:,0],b[:,2]-b[:,0]; T[F[m].reshape(-1),i]=g['T'][FT[m].reshape(-1)]*np.sqrt(A/np.abs(d[:,0]*e[:,1]-d[:,1]*e[:,0]).sum())
    M=dict(X=X0,P=g['P'],W=g['W'],T=T,F=F,I=I); Q=np.array([f for f in g['F'] if on[f[0]]]); r=np.unique(rims(F)); r=r[(X0[r,2]>9)&(X0[r,0]<-2.6)]; row=row_of(Q,X0,r[np.abs(X0[r,1]+54.2).argmin()])
    # what is below that row goes
    cut_={tuple(sorted(e)) for e in zip(row[:-1],row[1:])}; e=edges(F); t=np.tile(np.arange(len(F)),3); o=np.lexsort((e[:,1],e[:,0])); e,t=e[o],t[o]; j=np.flatnonzero((e[1:]==e[:-1]).all(1)&~np.array([tuple(x) in cut_ for x in e[1:].tolist()])); lab=connected_components(sp.coo_matrix((np.ones(len(j)),(t[j],t[j+1])),shape=(len(F),)*2),directed=False)[1]; keep=lab==lab[np.argmax(X0[F][:,:,0].max(1))]
    M,u=only(M,keep); r=np.full(len(X0),-1); r[u]=np.arange(len(u)); return M,r[row]
LAPEL,SLEEVES,SKIRT,SEWN,FIRM,WHERE=0,(1,4),7,8,10,11  # FIRM: a seam is there; WHERE: column and row in the skirt
def let_out(M,row):
    """Wider than the jacket, for what is worn under it: more at the waist, which hangs straight; padded shoulders; and clear of the neck."""
    B=np.isin(M['I'],SLEEVES); n=len(M['X']); arm=np.zeros(n,bool); arm[M['F'][B]]=1; lap=np.zeros(n,bool); lap[M['F'][M['I']==LAPEL]]=1
    G=M['F'][M['I']!=LAPEL]; y,x=M['X'][:,1],np.abs(M['X'][:,0]); far=np.where(arm,.75,.8+1.3*smooth(-28,-50,y))*smooth(-10,-22,y)
    for w in ('X','P'):
        N=normals(M[w],G); has=np.linalg.norm(N,axis=1)>.5; i=cKDTree(M[w][has]).query(M[w])[1]; N=N[has][i]; A=adj(M['F'],n); d=N*far[:,None]
        for _ in range(3): d=.5*d+.5*(A@d)
        M[w]=M[w]+d
    # the shoulder: a pad lifts its point, and the line from the neck runs straight to it
    X_=M['X']; x=np.abs(X_[:,0]); lift=1.1*np.exp(-((x-19.5)/5.5)**2)*smooth(-29,-20,X_[:,1])*np.exp(-((X_[:,2]+2.5)/8)**2); M['X']=X_+np.c_[np.sign(X_[:,0])*lift*.35,lift,0*lift]
    # round the neck there is a jumper
    X_=M['X']; r=np.hypot(X_[:,0],X_[:,2]+1.6); want=9.4; k=smooth(-27,-15,X_[:,1])*smooth(4,-1,X_[:,2]); push=np.maximum(0,want+.55*(r-6.9)-r)*k*(r<want+4); M['X']=X_+np.c_[X_[:,0],0*r,X_[:,2]+1.6]/r[:,None]*push[:,None]
    return M
def skirt(M,row,down=32):
    """Hung from the row: a flare, and the lap of the right front under the left one."""
    X_=M['X'].copy(); f=X_[row]; xz=f[:,[0,2]]; t=np.gradient(xz,axis=0); out=unit(np.c_[t[:,1],-t[:,0]]); out*=np.sign((out*(xz-[0,-1.5])).sum(1))[:,None]; out[[0,-1]]=[0,1]; th=np.arctan2(f[:,0],f[:,2]+1.5); rng=np.random.default_rng(5)
    P=[f];Pp=[M['P'][row]]; m=len(row)
    for k in range(1,down+1):
        s=k/down; y=f[:,1]+(HEM-f[:,1])*s; far=1.5*smooth(-50,-72,y)+2.3*smooth(-62,-118,y); wave=sum(a*np.cos(q*th+p) for q,a,p in ((5,.95,.6),(8,.8,2.1),(11,.5,4.))) ; far=far+wave*smooth(-66,-112,y)*smooth(0,.5,np.abs(th)); Y=np.c_[xz+out*far[:,None],y][:,[0,2,1]]; P.append(Y); Pp.append(M['P'][row]+Y-f)
    P=np.array(P); Pp=np.array(Pp); n=len(X_); id_=np.r_[row,np.arange(n,n+m*down)].reshape(down+1,m); F=[]
    for k in range(down):
        for j in range(m-1): a,b,c,d=id_[k,j],id_[k,j+1],id_[k+1,j+1],id_[k+1,j]; F+=[[a,d,c],[a,c,b]] if (j+k)%2 else [[a,d,b],[b,d,c]]
    w=np.zeros((1,M['W'].shape[1])); w[0,ix['spine05']]=1; u=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P[down//2][:,[0,2]],axis=0),axis=1))]; T=np.full((m*down,12,2),np.nan); T[:,SKIRT]=np.c_[np.tile(u,down),P[1:].reshape(-1,3)[:,1]]; T0=M['T'].copy(); T0[row,SKIRT]=np.c_[u,f[:,1]]; T[:,WHERE]=np.c_[np.tile(np.arange(m),down),np.repeat(np.arange(1,down+1)/down,m)]; T0[row,WHERE]=np.c_[np.arange(m),0*u]
    return dict(X=np.r_[X_,P[1:].reshape(-1,3)],P=np.r_[M['P'],Pp[1:].reshape(-1,3)],W=np.r_[M['W'],np.repeat(w,m*down,0)],T=np.r_[T0,T],F=np.r_[M['F'],np.array(F)],I=np.r_[M['I'],np.full(len(F),SKIRT)]),id_
def tube(P,at,out):
    """What a skirt hangs round is no leg but both of them."""
    from scipy.spatial import ConvexHull
    a=np.linspace(-np.pi,np.pi,73)[:-1]; R=[]
    for y in at:
        p=P[np.abs(P[:,1]-y)<3][:,[0,2]]; h=p[ConvexHull(p).vertices]; d=np.c_[np.sin(a),np.cos(a)]; ce=(h.min(0)+h.max(0))/2; q=(h-ce)@d.T; R.append(np.c_[ce[0]+d[:,0]*q.max(0),np.full(72,y),ce[1]+d[:,1]*q.max(0)])
    n=len(at); F=[[k*72+j,k*72+(j+1)%72,(k+1)*72+j] for k in range(n-1) for j in range(72)]+[[k*72+(j+1)%72,(k+1)*72+(j+1)%72,(k+1)*72+j] for k in range(n-1) for j in range(72)]; return Solid(np.concatenate(R),np.array(F)[:,::-1],out)
class For:
    """A shape that only some of the cloth lies on."""
    def __init__(s,solid,labs,low=-39): s.out,s.so,s.labs,s.low=solid.out,solid,labs,low
    def near(s,X,lab=None): q,n,d=s.so.near(X); return q,n,np.where(np.isin(lab,s.labs)&(X[:,1]<s.low),d,99)
def hang(M,form,steps=110,g=.004,bend=.6):
    """Let hang, over what is worn under it and round the shape its skirt was cut to; the sides give way to the arms."""
    X_=M['X']; x,y=np.abs(X_[:,0]),X_[:,1]; lab=limb(M['W']); trunk=lab==0; arms=BODY[(WM[:,[i for b,i in ix.items() if b.startswith(('upperarm','lowerarm','wrist','finger','metacarpal'))]].sum(1)>.5)[BODY].all(1)]
    pin=np.where(trunk,np.maximum(smooth(-27,-17,y),.7*smooth(9,3,x)*(X_[:,2]>0)*smooth(-56,-48,y)),np.maximum(smooth(-22,-17,y),.8*smooth(CUFF+9,CUFF+4,y)))
    so=[Solid(X,BODY,1.1,WM),For(tube(form,np.arange(-58,HEM-3,-3.),-.9),(0,),-62),For(Solid(X,arms,1.7),(0,))]; return dict(M,X=settle(M['P'],X_,M['F'],pin,so,steps=steps,g=g,bend=bend,iters=12,ease=1.,lab=lab))
def turned(M,rim,deep,th=.45,to=None,F=None):
    """Cloth has two sides: from the edges `rim` it is turned in, th thick, and goes back inside so deep. to: the corners the turn starts from, if other than the edge's own."""
    X_=M['X']; F_=M['F'] if F is None else M['F'][F]; I_=M['I'] if F is None else M['I'][F]; on=np.unique(rim); s_=np.linspace(0,1,9)[None,:,None]; dense=(X_[rim[:,0]][:,None]*(1-s_)+X_[rim[:,1]][:,None]*s_).reshape(-1,3); d=cKDTree(dense).query(X_)[0]; d[on]=0
    N=normals(X_,F_); k=(d[F_]<deep).all(1); f=F_[k]; has={tuple(e) for e in rim.tolist()}; u=np.unique(np.r_[f.ravel(),on]); n=len(X_); r=np.full(n,-1); r[u]=n+np.arange(len(u)); In=X_[u]-N[u]*(th*np.maximum(.25,smooth(-.2,.35,d[u])))[:,None]*0-N[u]*th
    # the way out of the cloth, at each corner of the edge
    away=np.zeros_like(X_); G=[];Gi=[]
    side=np.concatenate([F_[:,[0,1]],F_[:,[1,2]],F_[:,[2,0]]]); t=np.tile(np.arange(len(F_)),3); h=np.array([(min(x),max(x)) in has for x in side.tolist()]); side,t=side[h],t[h]; m=np.cross(X_[side[:,1]]-X_[side[:,0]],N[side].mean(1)); [np.add.at(away,side[:,q],m) for q in (0,1)]; away=unit(away)
    q=np.full(n,-1); q[on]=n+len(u)+np.arange(len(on)); Mid=X_[on]-N[on]*th/2+away[on]*th*.38; b0=np.arange(n) if to is None else to
    for (a,b),i in zip(side.tolist(),I_[t].tolist()): G+=[[b0[b],b0[a],q[a]],[b0[b],q[a],q[b]],[q[b],q[a],r[a]],[q[b],r[a],r[b]]]; Gi+=[i]*4
    out=dict(M,X=np.concatenate([X_,In,Mid]),F=np.concatenate([M['F'],r[f][:,::-1],np.array(G)]),I=np.r_[M['I'],I_[k],np.array(Gi)])
    for w in ('P','W','T'): out[w]=np.concatenate([M[w],M[w][u],M[w][on]])
    return out
def beside(X_,rim):
    """How far from those edges."""
    s_=np.linspace(0,1,9)[None,:,None]; return cKDTree((X_[rim[:,0]][:,None]*(1-s_)+X_[rim[:,1]][:,None]*s_).reshape(-1,3)).query(X_)[0]
class On:
    """The cloth as a ground to lay things on."""
    def __init__(s,X_,F):
        N=normals(X_,F); P=[];n_=[]
        for a,b in ((0,0),(1,0),(0,1),(.5,0),(0,.5),(.5,.5),(.25,.25),(.5,.25),(.25,.5),(.75,.25),(.25,.75),(.25,0),(.75,0),(0,.25),(0,.75)): w=np.array([1-a-b,a,b]); P.append((X_[F]*w[None,:,None]).sum(1)); n_.append((N[F]*w[None,:,None]).sum(1))
        s.P=np.concatenate(P); s.N=unit(np.concatenate(n_)); s.t=cKDTree(s.P)
    def __call__(s,p): i=s.t.query(p)[1]; n=s.N[i]; return p-n*((p-s.P[i])*n).sum(-1,keepdims=True),n
    def walk(s,c,along,far,step=.4):
        """From c so far (a number for each) along the cloth; c, along: (n,3)."""
        p,n=s(c); d=unit(along-(along*n).sum(1,keepdims=True)*n); k=max(1,int(np.ceil(np.abs(far).max()/step))); far=np.broadcast_to(far,len(p))[:,None]
        for _ in range(k): p,n=s(p+d*far/k); d=unit(d-(d*n).sum(1,keepdims=True)*n)
        return p,n,d
    def chart(s,c,along,uv):
        """Places (u,v) of a flat piece of cloth laid down at c: u along, v down from there."""
        m=len(uv); p,n,d=s.walk(np.tile(c,(m,1)),np.tile(np.array(along,float),(m,1)),uv[:,0]); q,n,_=s.walk(p,np.cross(d,n),uv[:,1]); return q,n
def outline(w,h,r,inset,n):
    """Points round a rectangle with round corners (r: above, below), so far inside its edge."""
    P=[]; w2,h2=w/2-inset,h/2-inset
    for (sx,sy),a0 in zip(((1,1),(-1,1),(-1,-1),(1,-1)),(0,90,180,270)):
        R=min(max((r[1] if sy>0 else r[0])-inset,.02),w2,max(h2,.01)); a=np.radians(np.linspace(a0,a0+90,n)); P.append(np.c_[sx*(w2-R)+R*np.cos(a),sy*(max(h2,.01)-R)+R*np.sin(a)])
    P=np.concatenate(P); return P
def dense(P,step):
    """A closed line with a point at least so often."""
    Q=[]; [Q.extend(P[i]+(P[(i+1)%len(P)]-P[i])*t for t in np.linspace(0,1,max(1,int(np.ceil(np.linalg.norm(P[(i+1)%len(P)]-P[i])/step)))+1)[:-1]) for i in range(len(P))]; return np.array(Q)
def patch(M,on,c,along,w,h,r,high,sew=None,skew=0.,I=8,step=1.3):
    """A flap or a welt: two sheets of cloth, its edge round, laid on the coat. high: how far it stands off, of (u,v) and how far inside the edge."""
    ins=[0,.02,.12,.38,.72,.95]; top=min(w,h)/2; ins+=[x for x in (1.7,2.6) if x<top-.5]+[top]; P=[]; base=outline(w,h,r,0,5); k=[max(1,int(np.ceil(np.linalg.norm(base[(i+1)%20]-base[i])/step))) for i in range(20)]
    for a in ins: q=outline(w,h,r,a,5)*[1,a<top]; P.append(np.concatenate([q[i]+(q[(i+1)%20]-q[i])*np.linspace(0,1,k[i]+1)[:-1,None] for i in range(20)]))
    m=len(P[0]); uv=np.concatenate(P); a=np.repeat(ins,m); lay=np.repeat(np.arange(len(ins)),m); sk=uv.copy(); sk[:,1]+=skew*sk[:,0]; q,n=on.chart(np.array(c,float),along,sk); up=np.array([-.12,.2,.40,.46,.41,.46]+[.46]*(len(ins)-6))[lay]; X_=q+n*(up*high(uv[:,0]/w*2,uv[:,1]/h*2))[:,None]
    F=[]; 
    for j in range(len(ins)-1): i=np.arange(m); a,b=j*m+i,j*m+(i+1)%m; F+=[np.c_[a,b,b+m],np.c_[a,b+m,a+m]]
    F=np.concatenate(F); X_=np.r_[X_]; e=normals(X_,F); F=F if (e*n).sum()>0 else F[:,::-1]
    # its middle is a line there and back
    r=np.unique(uv.round(3)+[0,0],axis=0,return_index=True,return_inverse=True); g=r[1][r[2].reshape(-1)]; g[:-m]=np.arange(len(uv)-m); F=g[F]; F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]; u=np.unique(F); r=np.full(len(uv),-1); r[u]=np.arange(len(u)); return joined(M,X_[u],r[F],uv[u],I,m)
def joined(M,X_,F,uv,I,tied=0):
    """tied: so many corners at its edge are sewn to the coat, out of sight: an arm that is raised takes both along alike."""
    n=len(M['X']); j=np.flatnonzero(limb(M['W'][:M['own']])==0); i=j[cKDTree(M['X'][j]).query(X_)[1]]; T=np.full((len(X_),12,2),np.nan); T[:,I]=uv; T0=M['T'].copy(); k=np.arange(tied); G=np.c_[n+k,n+(k+1)%max(tied,1),i[:tied]]; T0[i[:tied],I]=uv[:tied]; Y=np.r_[M['X'],X_]
    if tied: N=normals(M['X'],M['F'])[i[:tied]]; g=np.cross(Y[G[:,1]]-Y[G[:,0]],Y[G[:,2]]-Y[G[:,0]]); G=np.where(((g*N).sum(1)<0)[:,None],G[:,::-1],G)
    return dict(M,X=Y,P=np.r_[M['P'],X_],W=np.r_[M['W'],M['W'][i]],T=np.r_[T0,T],F=np.r_[M['F'],F+n,G],I=np.r_[M['I'],np.full(len(F)+tied,I)])
def both(M,L):
    n=len(M['X']); return dict({a:np.concatenate([M[a],L[a]]) for a in WAY},F=np.r_[M['F'],L['F']+n],I=np.r_[M['I'],L['I']])
def between(M,a,b):
    """The edges where pieces a meet pieces b."""
    e=edges(M['F']); t=np.tile(M['I'],3); o=np.lexsort((e[:,1],e[:,0])); e,t=e[o],t[o]; j=np.flatnonzero((e[1:]==e[:-1]).all(1)); p,q=t[j],t[j+1]; k=(np.isin(p,a)&np.isin(q,b))|(np.isin(p,b)&np.isin(q,a)); return e[j[k]]
def column(M,j): c=M['T'][:,WHERE,0]; e=np.unique(edges(M['F'][M['I']==SKIRT]),axis=0); return e[(np.abs(c[e]-j)<1e-6).all(1)]
def lapped(M):
    """The left front lies over the right one."""
    from scipy.interpolate import LinearNDInterpolator
    X_=M['X'].copy(); c=M['T'][:,WHERE,0]; on=lambda k:np.isin(np.arange(len(X_)),M['F'][M['I']==k]); left=(on(6)|(c<14))&(X_[:,2]>3)&(X_[:,1]<-36); right=(on(3)|(c>42))&(X_[:,2]>3)&(X_[:,1]<-40)
    r=np.unique(rims(M['F'])); e=r[left[r]&(X_[r,0]<4)&(X_[r,1]>HEM-9)]; e=e[(c[e]==0)|np.isnan(c[e])]; e=e[np.argsort(X_[e,1])]; edge=lambda y:np.interp(y,X_[e,1],X_[e,0]); z=LinearNDInterpolator(X_[left][:,:2],X_[left,2])
    x,y=X_[right,0],X_[right,1]; b=edge(y); q=z(np.c_[np.maximum(x,b+.15),y]); q=np.where(np.isnan(q),np.interp(y,X_[e,1],X_[e,2]),q); X_[right,2]+=np.minimum(0,q-.62-1.*smooth(-52,-47,y)+.22*np.maximum(b-x,0)+99*smooth(5,9,b-x)-X_[right,2]); return dict(M,X=X_)
def path(X_,e,s,t):
    """The way from corner s to corner t along those edges."""
    from scipy.sparse.csgraph import dijkstra
    p=dijkstra(sp.coo_matrix((np.linalg.norm(X_[e[:,0]]-X_[e[:,1]],axis=1),(e[:,0],e[:,1])),shape=(len(X_),)*2).tocsr(),directed=False,indices=s,return_predecessors=True)[1]; o=[t]
    while o[-1]!=s: o.append(p[o[-1]])
    return np.array(o[::-1])
def often(P,step,keep=None):
    """A line with a point every so far."""
    l=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; t=np.linspace(0,l[-1],int(np.ceil(l[-1]/step))+1); return np.stack([np.interp(t,l,P[:,k]) for k in range(3)],1)
def cut_of(M):
    """The outline of the jacket's left lapel and collar, from where it breaks to the middle of the back."""
    k=M['I']==LAPEL; X_=M['X']; own=np.setdiff1d(np.unique(M['F'][k]),np.unique(M['F'][~k])); e=rims(M['F'][k]); e=e[np.isin(e,own).all(1)]; u=np.unique(e); b=u[X_[u,2]<-8]; b=b[np.abs(X_[b,0]).argmin()]; a=u[(X_[u]-[-1.1,-48,12.1]).__pow__(2).sum(1).argmin()]; return X_[path(X_,e,a,b)]
def collar(M,E0,X0):
    """The lapels and the collar, one cloth: it comes up inside the front, rolls over its edge and lies down on the coat, with a turned edge."""
    X_=M['X']; r=rims(M['F']); u=np.unique(r); neck=u[X_[u,2]<-6]; top=neck[X_[neck,1].argmax()] if 0 else neck[np.abs(X_[neck,0]).argmin()]; L=u[(np.abs(X_[u,1]+50)<1.2)&(X_[u,0]<-1)]; L=L[np.abs(X_[L,1]+50).argmin()]; R=u[(np.abs(X_[u,1]+50)<1.6)&(X_[u,0]>-.5)&(X_[u,2]>0)]; R=R[np.abs(X_[R,1]+50).argmin()]
    d,i=cKDTree(X0).query(np.r_[E0,E0*[-1,1,1]],k=10); w=1/(d+.5)**2; w/=w.sum(1,keepdims=True); E=np.r_[E0,E0*[-1,1,1]]+((X_-X0)[i]*w[...,None]).sum(1); E=[E[:len(E0)],E[len(E0):]]; c=M['T'][:,WHERE,0]; out=[]
    for side,(foot,e) in enumerate(((L,E[0]),(R,E[1]))):
        mine=~((M['I']==(6 if side else 3))|((M['I']==SKIRT)&(np.where(np.isnan(c),28,c)[M['F']]<14 if side else np.where(np.isnan(c),28,c)[M['F']]>42).all(1))); g=On(X_,M['F'][mine])
        q=often(X_[path(X_,r,foot,top)],.5); q=np.stack([np.convolve(np.pad(q[:,k],6,mode='edge') if k else np.pad(q[:,k],6,mode='edge'),np.hanning(15)[1:-1]/np.hanning(15)[1:-1].sum(),'valid') for k in range(3)],1); e=often(np.r_[q[:1],e],1.25)
        # each point of the outline has its place on the roll beside it
        j=np.maximum.accumulate(cKDTree(q).query(e)[1]).astype(float); j=np.convolve(np.pad(j,3,mode='edge'),np.ones(7)/7,'valid'); j[-1]=len(q)-1; q=np.stack([np.interp(j,np.arange(len(q)),q[:,k]) for k in range(3)],1); e=q+(e-q)*(1.08+.5*smooth(0,-7,e[:,2]))[:,None]; t=np.r_[e,e[-2:-8:-1]*[-1,1,1]]; t=np.stack([np.convolve(np.pad(t[:,k],3,mode='edge'),np.hanning(9)[1:-1]/4,'valid') for k in range(3)],1)[:len(e)]; e=e+(t-e)*smooth(2,-3,e[:,2])[:,None]
        if side: k=np.flatnonzero(e[:,1]>-47.7)[0]; q,e=q[k:],e[k:]
        out.append((q,e,g))
    P=[];U=[]; run=0
    for side,(q,e,g) in enumerate(out):
        e,ne=g(e); w=np.linalg.norm(e-q,axis=1); k=np.clip(w/4.5,0,1)[:,None]; d=unit(e-q); _,n0=g(q); d=unit(d-(d*n0).sum(1,keepdims=True)*n0); m=len(q); rows=[]
        for a,h in ((3.2,-.5),(1.5,-.5),(.45,-.47),(-.12,-.3),(-.34,.05),(-.25,.45),(.15,.80)): 
            p,n=(g(q+d*a*k) if a>0 else (q+d*a*k,n0)); rows.append((p+n*h*k,np.full(m,a-4)))
        for t,h in ((.8,.95),(1.7,.9)): p,n=g(q+(e-q)*np.minimum(t/np.maximum(w,1e-6),.3)[:,None]); rows.append((p+n*h*k,np.full(m,t)))
        a0,a1=np.minimum(1.7,.3*w),np.maximum(w-.95,.7*w)
        for f in (.25,.5,.75): a=a0+(a1-a0)*f; p,n=g(q+(e-q)*(a/np.maximum(w,1e-6))[:,None]); rows.append((p+n*(.9-.26*f)*k,a))
        for t,h in ((.95,.63),(.38,.58),(.1,.48),(0,.3),(.08,.12),(1.5,.12)): a=w-np.minimum(t,.3*w); p,n=g(q+(e-q)*(a/np.maximum(w,1e-6))[:,None]); rows.append((p+n*np.minimum(h,h*k[:,0]+.02)[:,None],a+(3 if h==.12 else 0)))
        G=np.stack([x for x,_ in rows],1); l=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; P.append(G); U.append(np.stack([np.stack([a for _,a in rows],1),np.repeat(l[:,None],len(rows),1)],2))
    U[1][...,1]=U[0][-1,0,1]*2-U[1][...,1]+U[1][-1,0,1]-U[0][-1,0,1]; mid=(P[0][-1]+P[1][-1])/2; mid[:,0]=0; G=np.concatenate([P[0][:-1],mid[None],P[1][:-1][::-1]]); V_=np.concatenate([U[0],U[1][:-1][::-1]]); a,b,_=G.shape; i=np.arange(a*b).reshape(a,b); F=np.r_[np.c_[i[:-1,:-1].ravel(),i[1:,1:].ravel(),i[1:,:-1].ravel()],np.c_[i[:-1,:-1].ravel(),i[:-1,1:].ravel(),i[1:,1:].ravel()]]; return G.reshape(-1,3),F,V_.reshape(-1,2)
def lathe(prof,n):
    a=np.arange(n)*2*np.pi/n; P=np.concatenate([np.c_[r*np.cos(a),r*np.sin(a),np.full(n,h)] for r,h in prof]); i=np.arange(n); return P,np.concatenate([np.concatenate([np.c_[k*n+i,(k+1)*n+i,(k+1)*n+(i+1)%n],np.c_[k*n+i,(k+1)*n+(i+1)%n,k*n+(i+1)%n]]) for k in range(len(prof)-1)])
def button(R,n,h=4):
    """A disc of horn with a rim and four holes; and the thread in them."""
    from scipy.spatial import Delaunay
    P,F=lathe([(.93*R,0),(R,.13*R),(.98*R,.22*R),(.88*R,.29*R),(.76*R,.27*R),(.66*R,.175*R),(.56*R,.17*R)],n); m=len(P); H_=.17*R; b=np.arange(h)*2*np.pi/h; cs=R*.215*np.array([[1,1],[-1,1],[-1,-1],[1,-1]]); hr=.115*R; rings=[ce+hr*np.c_[np.cos(b),np.sin(b)] for ce in cs]; pts=np.concatenate([P[m-n:,:2],*rings]); t=Delaunay(pts).simplices; ce=pts[t].mean(1); inside=np.zeros(len(t),bool)
    for k in range(4): inside|=np.isin(t,np.arange(n+k*h,n+(k+1)*h)).all(1)
    t=t[~inside]; d=pts[t]; s_=(d[:,1,0]-d[:,0,0])*(d[:,2,1]-d[:,0,1])-(d[:,1,1]-d[:,0,1])*(d[:,2,0]-d[:,0,0]); t=np.where(s_[:,None]<0,t[:,::-1],t); P=np.r_[P,np.c_[np.concatenate(rings),np.full(4*h,H_)]]; F=np.r_[F,t+m-n]
    Q=[];G=[]
    for k in range(4):
        i=len(Q); Q+=[[*p,H_] for p in rings[k]]+[[*p,H_*.35] for p in rings[k]]+[[*cs[k],H_*.35]]; j=np.arange(h); G+=np.c_[i+j,i+h+j,i+h+(j+1)%h].tolist()+np.c_[i+j,i+h+(j+1)%h,i+(j+1)%h].tolist()+np.c_[i+h+j,np.full(h,i+2*h),i+h+(j+1)%h][:,[0,2,1]].tolist()
    for y in (cs[0][1],cs[2][1]):
        i=len(Q); w=.055*R; x=cs[0][0]; Q+=[[sx*x*f,y+sy*w,H_+z] for f,z in ((1.12,-.02*R),(.7,.05*R)) for sx in (-1,1) for sy in (-1,1)]; G+=[[i+4,i+6,i+7],[i+4,i+7,i+5],[i,i+4,i+5],[i,i+5,i+1],[i+6,i+2,i+3],[i+6,i+3,i+7]]
    return P,F,np.array(Q,float),np.array(G)
def hole(on,c,along,aside,w=3.3,h=.46):
    """A buttonhole: thread, round a slit."""
    r=[outline(w-2*i,h-2*i,(h/2-i-.01,)*2,0,4) for i in (0,.07,.16,.21)]; m=len(r[0]); p,n=on.chart(np.array(c,float),along,np.concatenate(r)+[aside,0]); X_=p+n*np.repeat([.01,.11,.10,.0],m)[:,None]; i=np.arange(m); F=np.concatenate([np.concatenate([np.c_[k*m+i,k*m+(i+1)%m,(k+1)*m+(i+1)%m],np.c_[k*m+i,(k+1)*m+(i+1)%m,(k+1)*m+i]]) for k in range(3)]); return X_,F if (normals(X_,F)*n).sum()>0 else F[:,::-1]
def set_on(on,c,along,P,lift):
    """A small hard thing, put on the cloth at c: its x along, its z away from the cloth."""
    p,n=on(np.array(c,float)[None]); n=n[0]; u=unit(np.array(along,float)-np.dot(along,n)*n); v=np.cross(n,u); a=np.arange(12)*np.pi/6; r=np.abs(P[:,0]).max(); lift+=.8*max(0,((on(p+r*np.c_[np.cos(a)]*u+r*np.c_[np.sin(a)]*v)[0]-p)@n).max()); return p[0]+n*lift+P@np.stack([u,v,n]),p[0],n
def seam(M,e,deep,wide=.42,proud=None):
    """Where two pieces are sewn the cloth sinks in, in a line."""
    s_=np.unique(e); d=beside(M['X'],e); hold=np.zeros(len(d),bool); hold[s_]=1; M,f=slit(M,np.where(d<4,d,4)-wide,hold); M['T'][f<.05,FIRM,0]=1; X_=M['X'].copy(); n=normals(X_,M['F']); X_[s_]-=n[s_]*deep; d=f+wide
    if proud is not None: k=proud(M,d); X_+=n*k[:,None]
    return dict(M,X=X_)
def slack(M,e):
    """Under the arm: the cloth there lies in no hard folds, and goes with the arm little by little over a hand's breadth."""
    X_=M['X']; low=e[(X_[e][:,:,1]<-28).all(1)]; d=beside(X_,low); A=adj(M['F'],len(X_)); k=(.9*smooth(7,2.5,d))[:,None]
    for _ in range(40): X_=X_+k*(A@X_-X_)
    arm=[i for l in (0,2) for i in LIMBS[l]]; W=M['W'].copy(); s_=W[:,arm].sum(1); keep=smooth(-1,6.5,d); W[:,arm]*=keep[:,None]; W[:,ix['spine02']]+=s_*(1-keep); return dict(M,X=X_,W=W)
def sewn(M,E0,X0):
    X_=M['X']; M=dict(M,X=X_-[0,1,0]*(2.2*smooth(-64,-74,X_[:,1])*(limb(M['W'])>0))[:,None]); CP,CF,CU=collar(M,E0,X0)
    top=lambda M,d:.26*smooth(.3,.8,d)*smooth(4,1.2,d)*np.isin(np.arange(len(d)),M['F'][np.isin(M['I'],SLEEVES)])*smooth(-32,-22,M['X'][:,1])
    e=between(M,SLEEVES,(2,3,5,6)); print('armhole',M['X'][e][:,:,1].min().round(1)); M=slack(M,e); e=between(M,SLEEVES,(2,3,5,6)); M=seam(M,e[(M['X'][e][:,:,1]>-31).all(1)],.2,proud=top); M=seam(M,np.r_[between(M,(2,),(5,)),column(M,28)],.10,.35); e=np.r_[between(M,(2,5),(3,6)),column(M,13),column(M,43)]; M=seam(M,e[(beside(M['X'],between(M,SLEEVES,(2,3,5,6)))[e]>1.6).all(1)],.10,.35); M=vent(M)
    # the edges: a line close by, or their round would be a hand wide in the light
    r=rims(M['F']); r=r[~((M['X'][r][:,:,1]>-49.8)&(np.abs(M['X'][r][:,:,0])<12)).all(1)]; hold=np.isin(np.arange(len(M['X'])),rims(M['F'])); M,_=slit(M,np.minimum(beside(M['X'],r),4)-.38,hold)
    r=rims(M['F']); r=r[~((M['X'][r][:,:,1]>-49.8)&(np.abs(M['X'][r][:,:,0])<12)).all(1)]; ground=On(M['X'],M['F']); M['own']=len(M['X']); M=turned(M,r,4.); return joined(M,CP,CF,CU,LAPEL),ground,len(CP)
def vent(M,top=-77.):
    """Slit up the back, the left side over the right."""
    X_=M['X']; c=M['T'][:,WHERE,0]; mid=np.unique(column(M,28)); mid=mid[X_[mid,1]<top]; F=M['F'].copy(); left=np.nanmin(np.where(np.isnan(c[F]),28,c[F]),1)<28; n=len(X_); r=np.arange(n); r[mid]=n+np.arange(len(mid)); f=F.copy(); f[left]=r[F[left]]
    # the side beneath goes on under the other
    d=np.where(M['I'][:,None]==SKIRT,c[F],99); k=left&(d>25.2).all(1)&(X_[F][:,:,1]<top+.5).all(1); g=F[k]; u=np.setdiff1d(np.unique(g),mid); r2=np.arange(n); r2[u]=n+len(mid)+np.arange(len(u)); N=normals(X_,F); open_=smooth(top,top-9,X_[:,1]); near=smooth(26.,28.,np.where(np.isnan(c),0,c))*(np.isin(np.arange(n),np.unique(F[left])))
    Y=X_+N*(.55*open_*near)[:,None]; M2=dict(M,F=np.r_[f,r2[g]],I=np.r_[M['I'],np.full(len(g),SKIRT)])
    for w in WAY: M2[w]=np.concatenate([M[w],M[w][mid],M[w][u]])
    M2['X']=np.concatenate([np.where(np.isin(np.arange(n),mid)[:,None],X_-N*.05,Y),Y[mid]-np.c_[.35*open_[mid],0*mid,0*mid],X_[u]-N[u]*.25]); M2['T'][n:n+len(mid),WHERE,0]=27.99; M2['T'][n+len(mid):,WHERE,0]=-9; return M2
def lighter(M,count,longest=4.2):
    """Corners the cloth can do without are drawn into the one beside them, the flattest places first; never across a seam, nor along an edge but on it."""
    import heapq
    X_=M['X']; F=M['F'].copy(); n=len(X_); fn=np.cross(X_[F[:,1]]-X_[F[:,0]],X_[F[:,2]]-X_[F[:,0]]); ar=np.linalg.norm(fn,axis=1); fu=fn/(ar[:,None]+1e-12); pl=np.c_[fu,-(fu*X_[F[:,0]]).sum(1)]; K=pl[:,:,None]*pl[:,None,:]*ar[:,None,None]/2; Q=np.zeros((n,4,4)); [np.add.at(Q,F[:,k],K) for k in range(3)]
    of=[set() for _ in range(n)]; [of[v].add(i) for i,f in enumerate(F.tolist()) for v in f]; I=M['I'].tolist(); firm=1+60*(M['T'][:,FIRM,0]>0); isl=[frozenset(I[i] for i in o) for o in of]; edge=np.zeros(n,bool); edge[rims(F)]=1; F=F.tolist(); H_=np.c_[X_,np.ones(n)]; stamp=[0]*n; X3=X_.tolist(); left=len(F); alive=[True]*len(F)
    def price(u,v): h=H_[v]; d=X_[u]-X_[v]; l=d@d; return (h@(Q[u]+Q[v])@h+4e-4*l)*firm[u] if l<longest**2 and isl[u]<=isl[v] and (not edge[u] or edge[v]) else None
    near=lambda u:{w for i in of[u] for w in F[i]}-{u}; heap=[]
    def offer(u):
        b=min(((c,v) for v in near(u) for c in [price(u,v)] if c is not None),default=None)
        if b: heapq.heappush(heap,(b[0],u,b[1],stamp[u],stamp[b[1]]))
    [offer(u) for u in range(n) if of[u]]; tried={}
    def ok(u,v):
        both_=of[u]&of[v]; a=near(u)&near(v)
        if len(a)!=len(both_) or len(both_)!=(1 if edge[u] else 2): return False
        for i in of[u]-both_:
            p=[X3[w] for w in F[i]]; q=[X3[v] if w==u else X3[w] for w in F[i]]; g=[]
            for t in (p,q): a1=[t[1][k]-t[0][k] for k in range(3)]; b1=[t[2][k]-t[0][k] for k in range(3)]; g.append((a1[1]*b1[2]-a1[2]*b1[1],a1[2]*b1[0]-a1[0]*b1[2],a1[0]*b1[1]-a1[1]*b1[0]))
            d=sum(x*y for x,y in zip(*g)); l0=sum(x*x for x in g[0]); l1=sum(x*x for x in g[1]); e=max(sum((q[k][j]-q[k-1][j])**2 for j in range(3)) for k in range(3))
            if d<=0 or d*d<.9*l0*l1 or l1<.09*e*e: return False
        return True
    while left>count and heap:
        c,u,v,su,sv=heapq.heappop(heap)
        if not of[u] or su!=stamp[u]: continue
        if sv!=stamp[v] or not of[v]: offer(u); continue
        if not ok(u,v):
            # the next best of its neighbours
            b=min(((c2,w) for w in near(u) for c2 in [price(u,w)] if c2 is not None and (c2,w)>(c,v)),default=None)
            if b: heapq.heappush(heap,(b[0],u,b[1],su,stamp[b[1]]))
            continue
        for i in of[u]&of[v]: alive[i]=False; left-=1; [of[w].discard(i) for w in F[i] if w!=u]
        for i in of[u]:
            if alive[i]: F[i]=[v if w==u else w for w in F[i]]; of[v].add(i)
        of[u]=set(); Q[v]+=Q[u]
        for w in near(v)|{v}: stamp[w]+=1
        for w in near(v)|{v}: offer(w)
    return only(dict(M,F=np.array(F)),np.array(alive))[0]
def in_cm(q):
    """The places on its picture, as centimetres on the cloth; each piece of it for itself, across and down."""
    F,G=q['F3'],q['FT3']; T=q['T'].copy(); c=connected_components(sp.coo_matrix((np.ones(2*len(G)),(np.r_[G[:,0],G[:,1]],np.r_[G[:,1],G[:,2]])),shape=(len(T),)*2),directed=False)[1]; e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); g=np.concatenate([G[:,[0,1]],G[:,[1,2]],G[:,[2,0]]]); l=np.linalg.norm(q['X'][e[:,0]]-q['X'][e[:,1]],axis=1); d=np.abs(q['T'][g[:,0]]-q['T'][g[:,1]])
    for i in np.unique(c[G]):
        if (c[G[:,0]]==i).sum()>400 and np.ptp(q['X'][F[c[G[:,0]]==i]][:,:,1])>25:
            # the ribs of the front run straight, whatever the cloth was pushed by
            m=c[G[:,0]]==i; v=np.unique(np.stack([F[m].ravel(),G[m].ravel()],1),axis=0); p=q['X'][v[:,0]]/20; A=np.stack([p[:,0]**a*p[:,1]**b for a in range(6) for b in range(4)],1); T[v[:,1]]=A@np.linalg.lstsq(A,q['T'][v[:,1]],rcond=None)[0]
        for k in (0,1): m=(c[g[:,0]]==i)&(d[:,k]>4*d[:,1-k]); T[c==i,k]*=np.median(l[m]/d[m,k])
    return T
def soft(M,X0,k,times):
    """What the cloth has moved, evened out where k says (0..1)."""
    d=M['X']-X0; A=adj(M['F'],len(d))
    for _ in range(times): d=d+k[:,None]*(.6*(A@d-d))
    return dict(M,X=X0+d)
FLAP=lambda u,v:.25+.75*smooth(1.02,.55,v)+.35*smooth(.2,-1,v)   # its upper edge is sewn in
WELT=lambda u,v:.35+.65*smooth(-1.,-.2,v)
def overcoat(done):
    M,row=shell(); M=let_out(M,row); M,grid=skirt(M,row); form=M['X'][grid[1:].ravel()]; E0=cut_of(M); M,_=only(M,M['I']!=LAPEL); p=np.abs(M['X']); M=finely(M,np.where((p[:,0]>11.5)&(p[:,1]<36),1.7,2.7),2,~np.isnan(M['T'][:,WHERE,0])); n=normals(done[1]['X'],done[1]['F3'])
    X0=M['X'].copy(); M=hang(M,np.r_[form,done[1]['X']+n*1.9]); y=X0[:,1]; M=soft(M,X0,np.maximum(smooth(-60,-68,y),smooth(11,14,np.abs(X0[:,0]))*smooth(-28,-34,y))*(limb(M['W'])==0),12); M=soft(M,X0,smooth(-39,-31,y)*(limb(M['W'])>0),10); e=hemmed(M['X'],M['F'],8); M['X']=np.where(((limb(M['W'])>0)&(y<-68))[:,None],e,M['X']); M=lapped(M); M,ground,lapel=sewn(M,E0,X0); LP=On(M['X'][-lapel:],M['F'][(M['F']>=len(M['X'])-lapel).all(1)]-len(M['X'])+lapel)
    # pockets at the hips and one on the left breast
    for k in (1,-1): c=ground.t.query([k*15.5,-70.5,9.5])[1]; M=patch(M,ground,ground.P[c],(1,-.03*k,-.35*k),17,6.6,(.5,2.),FLAP)
    c=ground.t.query([13.5,-34.3,9])[1]; M=patch(M,ground,ground.P[c],(1,.12,-.6),11,2.7,(.35,.35),WELT)
    hard=[];thread=[]; front=On(M['X'],M['F'][(M['I']==SKIRT)|(M['I']==6)])
    def add(l,P,F,c): i=cKDTree(M['X'][:M['own']]).query(c)[1]; l.append((P,F,np.repeat(M['W'][i][None],len(P),0)))
    for y in (-52.5,-65,-77.5):
        P,F,Q,G=button(1.4,20); c=(.1,y,front.P[front.t.query([.1,y,16])[1]][2]); B_,at,n=set_on(front,c,(1,0,0),P,.12); add(hard,B_,F,at); add(thread,set_on(front,c,(1,0,0),Q,.12)[0],G,at)
        add(thread,*hole(front,c,(1,0,0),1.),at)
    add(thread,*hole(LP,(9.8,-27.6,14.),(.8,.42,-.1),0.),(9.8,-27.6,12.))
    for s_ in (1,-1):
        arm=On(M['X'],M['F'][M['I']==(4 if s_>0 else 1)]); c=arm.P[arm.t.query([s_*28.5,-73.2,-3.5])[1]]
        for c in arm.walk(np.tile(c,(3,1)),np.tile([0,1.,-.2],(3,1)),np.array([0,2.25,4.5]))[0]: P,F,Q,G=button(.95,10,3); B_,at,n=set_on(arm,c,(0,1,0),P,.08); add(hard,B_,F,at); add(thread,set_on(arm,c,(0,1,0),Q,.08)[0],G,at)
    q=done[2]; look=dict(weave='rib',color='#6b1423',rough=.95,dye=0); q.update(T=in_cm(q),mat={},look=look)
    def one(l,name,color,rough): n=np.cumsum([0]+[len(p) for p,_,_ in l]); X_=np.concatenate([p for p,_,_ in l]); F=np.concatenate([f+k for (_,f,_),k in zip(l,n)]); return dict(name=name,X=X_,W=np.concatenate([w for *_,w in l]),F3=F,FT3=F,T=X_[:,:2].copy(),mat={},lay='top',look=dict(weave='plain',color=color,rough=rough))
    t0=time.time(); M=lighter(M,18500); print('lighter',round(time.time()-t0,1))
    key=M['F']*12+M['I'][:,None]; u,f=np.unique(key,return_inverse=True); T=M['T'][u//12,u%12]; print('bad',np.isnan(T).sum(),{k:int((M['I']==k).sum()) for k in range(12)})
    done+=[dict(name='overcoat',X=M['X'],W=M['W'],F3=M['F'],FT3=f.reshape(-1,3),T=T,mat={},lay='top',look=dict(weave='felt',color='#a98357',rough=.92,dye=1)),one(hard,'horn','#4a2f1d',.35),one(thread,'stitch','#3a2616',.8)]
