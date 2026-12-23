# The wings of the nose: rounded where the mesh had a ridge the measured points do not have.
from bake import *; import scipy.sparse as sp, scipy.sparse.linalg as sl
d=dict(np.load('w/head.npz')); X=d['X'].astype(float).copy(); c=np.load('w/cloud.npz'); G=c['G']; f=tri(F4[FACE]).astype(int); n=len(X)
E=np.unique(np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1),axis=0); A=sp.coo_matrix((np.ones(2*len(E)),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(n,n)).tocsr(); deg=np.asarray(A.sum(1)).ravel(); L=sp.diags(np.where(deg>0,1/np.maximum(deg,1),0))@A-sp.eye(n)
sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
N0=normals(X,Tall); ax=np.abs(X[:,0]); nx=np.abs(N0[:,0])*np.sign(N0[:,0]*X[:,0])
k=sm(1.35,1.8,ax)*sm(2.6,2.35,ax)*sm(-.85,-.55,X[:,1])*sm(1.6,1.1,X[:,1])*sm(10.5,10.8,X[:,2])*sm(13.2,12.7,X[:,2])*sm(-.1,.25,nx)*(deg>0)*(np.arange(n)<9409); fr=np.where(k>.02)[0]; print('corners',len(fr),'by side',(X[fr,0]>0).sum())
from fit import NOSE
hole=np.zeros(n,bool); hole[NOSE]=1; fr=fr[~hole[fr]]
P0=X.copy(); lam=float(sys.argv[1]) if len(sys.argv)>1 else .15
for it in range(6):
    N=normals(X,Tall); T=cKDTree(X[fr]); g=G[(np.abs(G[:,0])>1.2)&(np.abs(G[:,0])<2.7)&(G[:,1]>-1)&(G[:,1]<1.7)&(G[:,2]>10.3)]; dd,i=T.query(g,k=4); ok=dd[:,0]<.3; g=g[ok]; dd=dd[ok]; i=fr[i[ok]]; w=1/(dd+.03)**2; w/=w.sum(1,keepdims=True)
    m=(N[i]*w[...,None]).sum(1); m/=np.linalg.norm(m,axis=1,keepdims=True); r=((g-(X[i]*w[...,None]).sum(1))*m).sum(1); rob=1/(1+(r/.06)**2)*(np.abs(r)<.35)
    rows=np.repeat(np.arange(len(g)),12); cols=(i[:,:,None]*3+np.arange(3)).reshape(-1); val=(w[:,:,None]*m[:,None,:]*np.sqrt(rob)[:,None,None]).reshape(-1); D=sp.coo_matrix((val,(rows,cols)),shape=(len(g),3*n)).tocsr(); R=r*np.sqrt(rob)
    L3=sp.kron(L,sp.eye(3)).tocsr(); keep=np.zeros(n); keep[fr]=1; rowsf=np.zeros(n); rowsf[fr]=1; W=sp.diags(np.repeat(rowsf*lam*8,3)); S=W@L3; b=-(S@X.reshape(-1)); fc=(fr[:,None]*3+np.arange(3)).reshape(-1);
    stay=sp.diags(.25/np.maximum(np.repeat(k[fr],3),.05))@sp.eye(3*n).tocsr()[fc]
    M=sp.vstack([D,S,stay])[:,fc]; y=np.concatenate([R,b,-(stay@(X-P0).reshape(-1))]); z=sl.lsqr(M,y,atol=1e-7,btol=1e-7,iter_lim=400)[0]; X[fr]+=z.reshape(-1,3)
    if it in(0,5): print(it,'points',len(g),'off mm',(np.median(np.abs(r))*10).round(2),(np.percentile(np.abs(r),80)*10).round(2),'moved mm',(np.linalg.norm(X-P0,axis=1)[fr].max()*10).round(2))
d['X']=X.astype(d['X'].dtype); np.savez('w/head.npz',**d)
