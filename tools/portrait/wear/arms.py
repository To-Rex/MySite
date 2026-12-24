# An arm can be taken hold of on the page and moved. For that each corner says how far along the arm it is, and how much of the room it sees when both arms are away from the body. Adds A and O2 to w/<name>.npz of dress.py.
import sys
from dress import *
import scipy.sparse as sp
from scipy.sparse.linalg import splu
B={s:[P_[b+'.'+s] for b in ('clavicle','upperarm01','lowerarm01','wrist')] for s in 'LR'}
def even(P,F,w,v,pin,length):
    """v made to change slowly along the cloth, but where it is pinned: (M + length² K) v = M v0."""
    n=w.max()+1; X_=np.zeros((n,3)); X_[w]=P; T=w[F]; T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])]; M=np.zeros(n); K=sp.csr_matrix((n,n)); ar=np.linalg.norm(np.cross(X_[T[:,1]]-X_[T[:,0]],X_[T[:,2]]-X_[T[:,0]]),axis=1)/2
    for a,b,c in ((0,1,2),(1,2,0),(2,0,1)):
        d=X_[T[:,a]]-X_[T[:,c]]; e=X_[T[:,b]]-X_[T[:,c]]; cot=np.clip((d*e).sum(1)/np.maximum(np.linalg.norm(np.cross(d,e),axis=1),1e-6),.05,8)/2; K=K+sp.coo_matrix((np.r_[cot,cot],(np.r_[T[:,a],T[:,b]],np.r_[T[:,b],T[:,a]])),shape=(n,n)); np.add.at(M,T[:,a],ar/3)
    M=np.maximum(M,1e-4); A_=(sp.diags(M+length**2*np.asarray(K.sum(1)).ravel())-length**2*K).tocsr(); V_=np.zeros(n); V_[w]=v; p=np.zeros(n,bool); p[w]=pin; f,p=np.flatnonzero(~p),np.flatnonzero(p)
    if len(f): V_[f]=splu(A_[f][:,f].tocsc()).solve((M*V_)[f]-A_[f][:,p]@V_[p])
    return np.clip(V_[w],0,1)
def along(q):
    """0 the trunk, 1 the upper arm, 2 the forearm, 3 the hand, and between them where a joint bends. Of which arm, the side of the middle says."""
    if q['name']=='neck': return np.zeros(len(q['P']))
    P,W_=q['P'],q['W']; left=P[:,0]>=0; x=np.abs(P[:,0]); y=P[:,1]
    share=lambda *b:np.where(left,*[W_[:,[i for n,i in ix.items() if n.endswith(s) and n.startswith(b)]].sum(1) for s in ('.L','.R')])
    hand=share('wrist','metacarpal','finger'); fore=hand+share('lowerarm'); arm=fore+share('upperarm')
    if arm.max()==0: return np.zeros(len(P))
    # Nothing at the middle nor round the neck, which go with neither arm.
    keep=smooth(0,7,x)*(1+(smooth(8,14,np.hypot(P[:,0],P[:,2]+2.5))-1)*smooth(-20,-12,y))
    if q['name']!='hands':
        s,e=B['L'][1],B['L'][2]; m=np.c_[x,P[:,1:]]-s; down=m@(e-s)/np.linalg.norm(e-s); sure=(arm>.5)&(down>11); pin=sure|((arm<=.5)&((np.linalg.norm(m,axis=1)>27)|(x<4)|(y>-10))); w=np.unique(P.round(3),axis=0,return_inverse=True)[1].reshape(-1); slow=np.zeros(len(P))
        for side in (left,~left): slow=np.where(side,even(P,q['F'],w,np.where(side,np.where(sure,1,arm*keep),0),pin|~side,4.),slow)
        # Under the arm it changes over a hand's breadth, or the cloth there would be drawn out to three times its size.
        arm=arm*keep; arm=arm+(slow-arm)*smooth(-18,-28,y)
    else: arm=arm*keep
    arm=np.maximum(arm,fore); a,f,h=[np.clip((v-.02)/.96,0,1) for v in (arm,fore,hand)]; return np.where(f>0,1+f+h,a)
def girdle(P):
    """How much a place goes with the collar bone; the shader has the same (menArms.ts)."""
    x=np.abs(P[:,0]); y=P[:,1]; return (1-smooth(5,20,np.linalg.norm(np.c_[x,P[:,1:]]-B['L'][1],axis=1)))*smooth(-40,-24,y)*smooth(0,7,x)*(1+(smooth(7.5,13,np.hypot(P[:,0],P[:,2]+2.5))-1)*smooth(-20,-12,y))
def raised(P,a,turns=(12,63)):
    """Both arms out to the sides."""
    out=P.copy(); g=girdle(P); up=np.clip(a,0,1)
    for s,k,m in (('L',1,P[:,0]>=0),('R',-1,P[:,0]<0)):
        for deg,c,w in ((turns[1],B[s][1],up),(turns[0],B[s][0],up+g-up*g)):
            t=np.radians(k*deg)/2; r=np.c_[w*np.sin(t),1-w+w*np.cos(t)]; t=2*np.arctan2(r[:,0],r[:,1]); d=out-c; co,si=np.cos(t),np.sin(t); out=np.where(m[:,None],np.c_[d[:,0]*co-d[:,1]*si,d[:,0]*si+d[:,1]*co,d[:,2]]+c,out)
    return out
def under(ps,q):
    """The skin in an open collar goes in, away from the cloth that lies on it: it would come through where the shoulder rises, and cut away it would leave a gap to look into."""
    C=np.concatenate([r['P'] for r in ps if r['name'] not in('neck','hands')]); C=C[C[:,1]>-45]; P,N=q['P'],q['N']; far=np.full(len(P),99.)
    for i,js in enumerate(cKDTree(C).query_ball_point(P,3)): d=C[js]-P[i]; up=d@N[i]; far[i]=np.where((up>-.05)&(np.linalg.norm(d-up[:,None]*N[i],axis=1)<.75),up,99).min(initial=99)
    return P-N*(1.1*smooth(.4,2.4,cKDTree(P[far>1.6]).query(P)[0])*smooth(99,9,far))[:,None]
def armed(ps):
    for q in ps:
        if q['name']=='neck':
            # Seen only there: the rest of it is under the cloth for good.
            c=np.abs(q['P'][q['F']].mean(1)); f=q['F'][(c[:,0]<10.5)&((q['P'][q['F']].mean(1)[:,1]>-18)|(c[:,0]<5.5))]; u=np.unique(f); r=np.full(len(q['P']),-1); r[u]=np.arange(len(u)); q.update({k:q[k][u] for k in ('P','N','U','O','W') if k in q},F=r[f]); q['P']=under(ps,q)
        q['A']=along(q)
    R=[raised(q['P'],q['A']) for q in ps]; k=np.cumsum([len(HP)]+[len(r) for r in R]); V_=np.concatenate([HP]+R); F=np.concatenate([HI]+[q['F']+k[i] for i,q in enumerate(ps)])
    for q,r in zip(ps,R): w=np.unique(q['P'].round(3),axis=0,return_inverse=True)[1].reshape(-1); q['O2']=open_to(r,normals(r,q['F'],w),V_,F)
    return ps
if __name__=='__main__':
    for n in sys.argv[1:]: np.savez(f'w/{n}.npz',parts=np.array(armed([dict(q) for q in np.load(f'w/{n}.npz',allow_pickle=True)['parts']]),object)); print(n,'arms')
