# The eyes: a ball of life size behind each pair of lids, the lids on it, and their corners and folds as deep as the photographs from the sides show them.
# The points on the face are too few and too far apart here (nobody's lids stay where they were between two photographs), so this is measured by itself.
import json, scipy.sparse as sp, scipy.sparse.linalg as sl
from bake import *; from free import path,l
from scipy.interpolate import PchipInterpolator
BALL,DEEP=1.24,8.1   # its radius, and how far forward its middle is: both eyes, all photographs together
CORNER=(9.19,8.54)   # the corner by the nose and the one by the temple, in depth: the two eyes agree to a fifth of a millimetre
d=dict(np.load('w/head.npz')); X=d['X'].astype(float).copy(); n=len(X); PV={int(k[1:]):d[k].astype(float) for k in d if k[0]=='p' and k[1:].isdigit()}; LM={**json.load(open('w/lm.json')),**json.load(open('w/lm2.json'))}
from scipy.spatial.transform import Rotation as Ro
def cam(v): p=PV[v]; return Ro.from_rotvec(p[:3]).as_matrix(),p[3:6],p[6]
def shot(v,P): R,t,f=cam(v); q=P@R.T+t; return np.stack([W/2-f*q[...,0]/q[...,2],H/2+f*q[...,1]/q[...,2]],-1)
def ray(v,u): R,t,f=cam(v); r=R.T@np.array([(u[0]-W/2)/f,-(u[1]-H/2)/f,-1.]); return -R.T@t,r/np.linalg.norm(r)
def meet(i,views=(3,2,14,9,10)):
    """Where a landmark is, by where every photograph has it; the odd one out counts for little."""
    o,r=zip(*[ray(v,LM[str(v)][i][:2]) for v in views]); A=np.array([np.eye(3)-np.outer(q,q) for q in r]); b=np.array([a@p for a,p in zip(A,o)]); w=np.ones(len(A))
    for _ in range(30): P=np.linalg.solve((A*w[:,None,None]).sum(0),(b*w[:,None]).sum(0)); w=1/np.maximum([np.linalg.norm(a@P-q) for a,q in zip(A,b)],.05)
    return P
f=tri(F4[FACE]).astype(int); E=np.unique(np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1),axis=0); A=sp.coo_matrix((np.ones(2*len(E)),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(n,n)).tocsr(); deg=np.asarray(A.sum(1)).ravel(); Lp=(sp.diags(deg)-A).tocsr(); K2=(Lp@Lp+.05*Lp).tocsr()
eye=ray(3,(0,0))[0]; r3=X-eye; r3/=np.linalg.norm(r3,axis=1,keepdims=True); far=np.linalg.norm(X-eye,axis=1); skin_=(np.arange(n)<9409)&(deg>0); u3=shot(3,X); Q=np.load('w/cloud.npz')['G']; centres=[]
FOLD=((247,30,29,27,28,56,190,113,225,224,223,222,221,189,25,110,24,23,22,26,112),(467,260,259,257,258,286,414,342,445,444,443,442,441,413,255,339,254,253,252,256,341)); SLIDE=.25   # a landmark on smooth skin slides as the head turns, and comes out this much too deep, on the cheeks too
for vs,iris,fold in ((l(36,37,38,39,40,41,36),(1259.3,1975.8),FOLD[0]),(l(42,43,44,45,46,47,42),(1800.3,1991.7),FOLD[1])):
    o,r=ray(3,iris); c=o+r*((DEEP-o[2])/r[2]); centres.append(c); ids=np.array(list(dict.fromkeys(path(vs)))); P=X[ids]; m=len(ids); i,j=np.argmin(np.abs(P[:,0])),np.argmax(np.abs(P[:,0]))
    b=r3[ids]@(c-eye); on=b-np.sqrt(np.maximum(b*b-((c-eye)@(c-eye)-(BALL+.03)**2),0)); ends={i:(CORNER[0]-eye[2])/r3[ids[i],2],j:(CORNER[1]-eye[2])/r3[ids[j],2]}; goal=on.copy(); from_=lambda k:np.linalg.norm(P[:,:2]-P[k,:2],axis=1)
    for arc in (np.arange(min(i,j),max(i,j)+1),np.r_[np.arange(max(i,j),m),np.arange(0,min(i,j)+1)]):
        s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P[arc][:,:2],axis=0),axis=1))]; known=(from_(i)[arc]>.8)&(from_(j)[arc]>.45); known[[0,-1]]=1; y=on[arc].copy(); y[0],y[-1]=ends[arc[0]],ends[arc[-1]]; goal[arc]=PchipInterpolator(s[known],y[known])(s)
    move=np.zeros(n); move[ids]=goal-far[ids]; near=cKDTree(P).query(X)[0]; free=skin_&(near<1.7); free[ids]=0; fi=np.where(free)[0]; soft=np.zeros(n); want=np.zeros(n)
    front=np.where(skin_&(near<2)&(X[:,2]>7))[0]; T=cKDTree(u3[front])
    def pull(pt,w):
        k=front[T.query(shot(3,pt[None]))[1][0]]; g=(pt-eye)@r3[k]-far[k]; soft[k]+=w; want[k]+=w*g; return g
    a=[pull(eye+(q:=meet(k)-eye)*(1-SLIDE/np.linalg.norm(q)),6.) for k in fold]; print('folds to move, mm',(np.array(a)*10).round(1))
    for g in Q[(np.abs(Q[:,:2]-c[:2])<[2.4,1.8]).all(1)&(Q[:,2]>7)]:
        if cKDTree(P).query(g)[0]>.5: pull(g,1.)
    M=K2+sp.diags(soft); move[fi]=sl.spsolve(M[fi][:,fi].tocsc(),want[fi]-K2[fi]@move); X+=r3*move[:,None]*(skin_&(near<1.7))[:,None]
    q=X-c; R_=np.linalg.norm(q,axis=1); inside=skin_&(R_<BALL+.02)&(X[:,2]>c[2]-.3); X[inside]=c+q[inside]/R_[inside,None]*(BALL+.02); print('ball',c.round(2),'lids moved mm',(np.percentile(move[ids],[0,50,100])*10).round(1),'most',(np.abs(move).max()*10).round(1),'pushed out',inside.sum())
d['X']=X.astype(d['X'].dtype); d['eyes']=np.array(centres); d['ball']=np.array(BALL); np.savez('w/head.npz',**d)
