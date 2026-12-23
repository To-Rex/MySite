# All cameras, the lenses and the skin's points at once: least squares over every track (each camera 6 numbers, one lens for the first seven photographs and one for the later).
from pairs import *
import sys,time
LENS=lambda v:0 if v<8 else (2 if v==23 else 1)
def rot(w): return Ro.from_rotvec(w).as_matrix()
def ba(R,PV,F,Q0=None,it=25,sig=2.,fix=3,freeF=True,say=True,prior=(40.,50.)):
    F0=np.array(F,float); pw=1/np.array([*prior,1.])**2
    key=R[:,0].astype(np.int64)*100000+R[:,2].astype(np.int64); uk,inv=np.unique(key,return_inverse=True); n=len(uk)
    first=np.unique(key,return_index=True)[1]; cam=np.r_[uk//100000,R[:,1].astype(int)]; pt=np.r_[np.arange(n),inv]; u=np.r_[R[first,3:5],R[:,5:7]]
    cams=sorted(set(cam)); ci={c:i for i,c in enumerate(cams)}; c=np.array([ci[a] for a in cam]); P=np.array([np.r_[PV[a][:6]] for a in cams],float); L=np.array([LENS(a) for a in cams]); F=np.array(F,float); nc=len(cams)
    def pr(P,F,Q):
        Rm=rot(P[:,:3]); Y=np.einsum('nij,nj->ni',Rm[c],Q[pt])+P[c,3:]; z=-Y[:,2]; f=F[L[c]]; return np.stack([W/2+f*Y[:,0]/z,H/2-f*Y[:,1]/z],-1),Y,Rm
    # start: where the rays of the known cameras meet
    Rm=rot(P[:,:3]); C=-np.einsum('nji,nj->ni',Rm,P[:,3:]); d=np.stack([(u[:,0]-W/2)/F[L[c]],-(u[:,1]-H/2)/F[L[c]],-np.ones(len(u))],-1); d=np.einsum('nji,nj->ni',Rm[c],d); d/=np.linalg.norm(d,axis=1,keepdims=True); M=np.eye(3)-d[:,:,None]*d[:,None]; A=np.zeros((n,3,3)); b=np.zeros((n,3)); np.add.at(A,pt,M); np.add.at(b,pt,np.einsum('nij,nj->ni',M,C[c]))
    if Q0 is not None: g=1e-3; A+=g*np.eye(3); b+=g*Q0(uk)
    Q=np.linalg.solve(A,b[...,None])[...,0]; lam=1e-3; K=6*nc+3; cost=None
    def total(P,F,Q): r=u-pr(P,F,Q)[0]; e=(r**2).sum(1)/sig**2; return 2*np.sum(np.sqrt(1+e)-1)+50*np.sum((F-F0)**2*pw),r
    c0,r=total(P,F,Q)
    for k in range(it):
        p,Y,Rm=pr(P,F,Q); r=u-p; w=1/np.sqrt(1+(r**2).sum(1)/sig**2)/sig**2; z=-Y[:,2]; f=F[L[c]]
        Jy=np.zeros((len(u),2,3)); Jy[:,0,0]=f/z; Jy[:,0,2]=f*Y[:,0]/z**2; Jy[:,1,1]=-f/z; Jy[:,1,2]=-f*Y[:,1]/z**2; Jp=Jy@Rm[c]
        RQ=Y-P[c,3:]; sk=np.zeros((len(u),3,3)); sk[:,0,1]=RQ[:,2]; sk[:,0,2]=-RQ[:,1]; sk[:,1,0]=-RQ[:,2]; sk[:,1,2]=RQ[:,0]; sk[:,2,0]=RQ[:,1]; sk[:,2,1]=-RQ[:,0]  # d(R q)/d(left small turn)
        Jc=np.concatenate([Jy@sk,Jy],2); Jf=np.stack([Y[:,0]/z,-Y[:,1]/z],-1)
        J=np.zeros((len(u),2,K),np.float32); ii=np.arange(len(u));
        for a in range(6): J[ii,:,6*c+a]=Jc[:,:,a]
        J[ii,:,6*nc+L[c]]=Jf
        Hcc=np.einsum('nai,n,naj->ij',J,w,J,optimize=True).astype(float); gc=np.einsum('nai,n,na->i',J,w,r,optimize=True).astype(float)
        Hcc[6*nc:,6*nc:]+=50*np.diag(pw); gc[6*nc:]-=50*pw*(F-F0)
        V=np.zeros((n,3,3)); gp=np.zeros((n,3)); np.add.at(V,pt,np.einsum('nai,n,naj->nij',Jp,w,Jp)); np.add.at(gp,pt,np.einsum('nai,n,na->ni',Jp,w,r)); Wc=np.zeros((n,K,3),np.float32); np.add.at(Wc,pt,np.einsum('nai,n,naj->nij',J,w,Jp,optimize=True).astype(np.float32))
        while True:
            Vi=np.linalg.inv(V*(1+lam*np.eye(3))+1e-6*np.eye(3)); WV=np.einsum('nij,njk->nik',Wc,Vi); S=Hcc*(1+lam*np.eye(K))-np.einsum('nik,njk->ij',WV,Wc,optimize=True); g=gc-np.einsum('nik,nk->i',WV,gp)
            hold=[6*ci[fix]+a for a in range(6)]+[6*nc+2]+([] if freeF else [6*nc,6*nc+1]); far=6*ci[14]+int(np.argmax(np.abs(P[ci[14],3:]-P[ci[fix],3:])))+3 if 14 in ci else None
            hold+=[far] if far else []; fr=np.setdiff1d(np.arange(K),hold); dx=np.zeros(K); dx[fr]=np.linalg.solve(S[np.ix_(fr,fr)]+1e-9*np.eye(len(fr)),g[fr]); dq=np.einsum('nij,nj->ni',Vi,gp-np.einsum('nik,i->nk',Wc,dx))
            P2=P.copy(); dd=dx[:6*nc].reshape(-1,6); P2[:,:3]=(Ro.from_rotvec(dd[:,:3])*Ro.from_rotvec(P[:,:3])).as_rotvec(); P2[:,3:]+=dd[:,3:]; F2=F+dx[6*nc:]; Q2=Q+dq; c1,_=total(P2,F2,Q2)
            if c1<c0 or lam>1e6: break
            lam*=5
        gain=(c0-c1)/c0; P,F,Q,c0=P2,F2,Q2,c1; lam=max(lam/5,1e-7)
        if say and k%5==4: print(k+1,'cost',round(c0),'lens',F.round(0),flush=True)
        if gain<1e-5: break
    e=np.linalg.norm(total(P,F,Q)[1],axis=1); print('px per camera',{a:round(float(np.median(e[c==i])),1) for a,i in ci.items()},'all',np.percentile(e,[50,80,95]).round(1),'lens',F.round(0))
    return {a:np.r_[P[i],F[L[i]]] for a,i in ci.items()},F,Q,uk,pt,cam,u,e
if __name__=='__main__':
    z=np.load(sys.argv[2] if len(sys.argv)>2 else 'w/pv.npz'); PV={int(k[1:]):z[k] for k in z.files if k[0]=='p' and k[1:].isdigit()}; Z=[np.load(f'w/tr_{a}.npz') for a in (sys.argv[1] if len(sys.argv)>1 else 'abc')]; R=np.concatenate([a['R'] for a in Z]); t,b=Z[0]['t'],Z[0]['b']; t0=time.time()
    PB,F,Q,uk,pt,cam,u,e=ba(R,PV,[2810,3494,2679],it=40); print(round(time.time()-t0),'s')
    np.savez('w/ba.npz',F=F,Q=Q,uk=uk,pt=pt,cam=cam,u=u,e=e,**{f'p{v}':p for v,p in PB.items()})
    sys.exit()
    i=uk%100000; q=(X3[Tall[t[i]]]*b[i][...,None]).sum(1); good=np.ones(len(i),bool); np.logical_and.at(good,pt,e<6); A,B_=Q[good],q[good]
    for _ in range(3): ca,cb=A.mean(0),B_.mean(0); U,S,Vt=np.linalg.svd((A-ca).T@(B_-cb)); Rr=(Vt.T*[1,1,np.sign(np.linalg.det(Vt.T@U.T))])@U.T; s=S.sum()/((A-ca)**2).sum();
    d=(A-ca)@Rr.T*s+cb-B_; print('points',good.sum(),'scale',round(s,3),'turn',Ro.from_matrix(Rr).as_rotvec().round(3),'from the model, cm',np.abs(d).mean(0).round(3),np.percentile(np.linalg.norm(d,axis=1),[50,90,98]).round(2))
