# Each expression as the photograph has it: camera, shapes and jaw together, and then what is left bent into the skin.
from show import *; from scipy.optimize import least_squares; import scipy.sparse as sp, scipy.sparse.linalg as sl; from free import path,l
SC=json.load(open('w/scores.json')); W,H=3024,4032; z_=np.load('w/head.npz'); HF_=tri(F4[FACE]).astype(np.int64)
OUTER=[61,146,91,181,84,17,314,405,321,375,291,409,270,269,267,0,37,39,40,185]; UPIN=[78,191,80,81,82,13,312,311,310,415,308]; LOIN=[78,95,88,178,87,14,317,402,318,324,308]
def cam(v): p=z_[f'p{v}'].astype(float); return np.r_[p[:6],(p[6] if len(p)>6 else 2810.)/1000]
def P_(X,q): r=Ro.from_rotvec(q[:3]).as_matrix(); Y=X@r.T+q[3:6]; z=-Y[:,2]; return np.stack([W/2+q[6]*1000*Y[:,0]/z,H/2-q[6]*1000*Y[:,1]/z],-1),z
# ---- each of the reader's 468 places on the skin at rest, from the photographs with a known camera and a closed mouth
Lr=json.load(open('w/lm.json')); hits=[]
for v in (3,2):
    q=cam(v); p,z=P_(HERE,q); k=.5; t_,b_,c_,_=raster(p*k,z,HF_,W//2,H//2); u=(np.array(Lr[str(v)])[:468,:2]*k).astype(int); u=np.clip(u,0,[W//2-1,H//2-1]); hits.append((t_[u[:,1],u[:,0]],b_[u[:,1],u[:,0]],c_[u[:,1],u[:,0]]))
tr,bb,cc=hits[0]; ok=(tr>=0)&(hits[1][0]>=0); a3=HF_[np.maximum(tr,0)]; w3=np.stack([1-bb-cc,bb,cc],-1); Pa=(HERE[a3]*w3[...,None]).sum(1); Pb=(HERE[HF_[np.maximum(hits[1][0],0)]]*np.stack([1-hits[1][1]-hits[1][2],hits[1][1],hits[1][2]],-1)[...,None]).sum(1); same=np.linalg.norm(Pa-Pb,axis=1); ok&=same<.45
r0=Ro.from_rotvec(cam(3)[:3]).as_matrix(); front=(normals(HERE,np.concatenate([HF_,tri(F4[BACK])]))[a3[:,0]]@r0.T)[:,2]>.35; ok&=front; ok[[33,133,362,263]]=1
rows=[(i,a3[i],w3[i]) for i in np.where(ok)[0] if i not in set(OUTER+UPIN+LOIN)]
# the lips by how far along their own edges
def along(vs,k): p=np.array(path(vs)); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(HERE[p],axis=0),axis=1))]; s/=s[-1]; o=[];
def mark(vs,mp_,ref=3):
    """The reader's places along an edge of the mouth, set on the mesh's own edge where they are across at rest."""
    p=np.array(path(vs)); q=cam(ref); L_=np.array(Lr[str(ref)])[:,:2]; pp,zz=P_(HERE[p],q); out=[]; ends=list(zip(mp_,mp_[1:]))+([(mp_[-1],mp_[0])] if mp_ is OUTER else [])
    fine=np.linspace(0,len(p)-1,len(p)*8); j0=fine.astype(int).clip(0,len(p)-2); fr=fine-j0; line=pp[j0]*(1-fr)[:,None]+pp[j0+1]*fr[:,None]
    for a,b_ in ends:
        for al in (0,.25,.5,.75):
            ux,uy=L_[a]*(1-al)+L_[b_]*al; d=np.linalg.norm(line-[ux,uy],axis=1) if mp_ is OUTER else np.abs(line[:,0]-ux); j=int(d.argmin()); out.append(((a,b_,al),np.array([p[j0[j]],p[j0[j]+1],p[j0[j]]]),np.array([1-fr[j],fr[j],0])))
    return out
rows+=mark(l(48,49,50,51,52,53,54,55,56,57,58,59,48),OUTER)
inner=mark(l(60,61,62,63,64),UPIN)+mark(l(64,65,66,67,60),LOIN)
WT={i:.5 for i,_,_ in rows if not isinstance(i,tuple)}; seen=lambda lm,k:lm[k] if not isinstance(k,tuple) else lm[k[0]]*(1-k[2])+lm[k[1]]*k[2]
for i in (70,63,105,66,107,336,296,334,293,300,46,53,52,65,55,285,295,282,283,276): WT[i]=1.5
tv=np.arange(17039,21451); low=np.linalg.norm(D[NM.index('jawOpen')][tv],axis=1)>.05; f_=lambda m,top:(lambda c:c[(np.abs(G[c,0]-G[tv,0].mean())<.7)&(G[c,2]>G[c,2].max()-.45)])(tv[m]); U_=f_(~low,1); D_=f_(low,0); ue=U_[np.argsort(G[U_,1])[:12]]; de=D_[np.argsort(-G[D_,1])[:12]]; print('edges of the front teeth: upper',G[ue].mean(0).round(2),'lower',G[de].mean(0).round(2))
TEETH={'25':((247,262),(247,267)),'28':((248,258),(248,262)),'29':((235,240),(248,290)),'34':((252,257),(255,262)),'35':((248,223),(252,322)),'26':((240,162),None),'27':((245,190),None)}
SHAPES=['jawOpen','mouthFunnel','mouthSmile_L','mouthSmile_R','mouthStretch_L','mouthStretch_R','mouthUpperUp_L','mouthUpperUp_R','mouthLowerDown_L','mouthLowerDown_R','mouthFrown_L','mouthFrown_R','mouthShrugUpper','mouthShrugLower','mouthRollUpper','mouthRollLower','noseSneer_L','noseSneer_R','cheekSquint_L','cheekSquint_R','browDown_L','browDown_R','browInnerUp_L','browInnerUp_R','browOuterUp_L','browOuterUp_R','eyeSquint_L','eyeSquint_R','eyeWide_L','eyeWide_R']
if __name__=='__main__':
    COST=np.array([3. if any(k in n for k in('nose','Roll','Shrug','Funnel','cheek')) else 1.5 for n in SHAPES]); Dk=np.stack([D[NM.index(n)] for n in SHAPES]); OUTF={}; E_=np.unique(np.sort(np.concatenate([HF_[:,[0,1]],HF_[:,[1,2]],HF_[:,[2,0]]]),1),axis=0); n=9409; A=sp.coo_matrix((np.ones(2*len(E_)),(np.r_[E_[:,0],E_[:,1]],np.r_[E_[:,1],E_[:,0]])),shape=(n,n)).tocsr(); deg=np.maximum(np.asarray(A.sum(1)).ravel(),1); Lp=(sp.eye(n)-sp.diags(1/deg)@A).tocsr()
    for v in ('25','26','27','28','29','33','34','35'):
        lm=np.array(SC[v]['lm'])[:,:2]; R_=rows+([] if v=='33' else inner); hid={146,91,181,84,17,314,405,321,375,95,88,178,87,14,317,402,318,324}; R_=[x for x in R_ if not(v=='27' and isinstance(x[0],tuple) and (x[0][0] in hid or x[0][1] in hid))]; ix=np.array([x[1] for x in R_]); wx=np.array([x[2] for x in R_]); u=np.array([seen(lm,x[0]) for x in R_]); ww=np.array([WT.get(x[0],1.5) if not isinstance(x[0],tuple) else 1.5 for x in R_])
        size=np.linalg.norm(lm[33]-lm[263]); X0=(G[ix]*wx[...,None]).sum(1); Ds=(Dk[:,ix]*wx[None,...,None]).sum(2); tp=[];
        if v in TEETH:
            c=lm[OUTER].mean(0); r=(lm[OUTER][:,0].max()-lm[OUTER][:,0].min())*.85
            for q_,vs in zip(TEETH[v],(ue,de)):
                if q_: tp.append((G[vs].mean(0),Dk[:,vs].mean(1),c-r+np.array(q_)*2*r/500))
        TX=np.array([a for a,_,_ in tp]).reshape(-1,3); TD=np.array([b_ for _,b_,_ in tp]).reshape(-1,len(SHAPES),3).transpose(1,0,2); TU=np.array([c_ for *_,c_ in tp]).reshape(-1,2); X1=np.concatenate([X0,TX]); D1=np.concatenate([Ds,TD],1); U1=np.concatenate([u,TU]); w1=np.r_[ww,np.full(len(TU),8.)]; m_=len(SHAPES)
        f=lambda q:np.r_[((P_(X1+np.tensordot(q[7:],D1,1),q)[0]-U1)*w1[:,None]).ravel()/size*89.5,q[7:]*COST*3,(q[6]-2.81)*10]; best=None
        for pit in (-.2,.15):
            q0=np.r_[pit,0,0,0,0,-38,2.81,np.full(m_,.05)]; r=least_squares(f,q0,bounds=(np.r_[-2,-2,-2,-60,-60,-150,2.4,np.zeros(m_)],np.r_[2,2,2,60,60,-12,3.4,np.ones(m_)*1.15]),loss='soft_l1',f_scale=6.,max_nfev=40)
            if best is None or r.cost<best.cost: best=r
        q=best.x; X=G+np.tensordot(q[7:],Dk,1); p,z=P_((X[ix]*wx[...,None]).sum(1),q); e=np.linalg.norm(p-u,axis=1)/size*89.5; rr=Ro.from_rotvec(q[:3]).as_matrix()
        # ---- what is left, seen from this camera, as a smooth bend of the skin; along the line of sight nothing is known and nothing moves but smoothly
        g=(1/(q[6]*1000)); du=(u-p)*z[:,None]*g; J=sp.coo_matrix((wx.ravel(),(np.repeat(np.arange(len(ix)),3),ix.ravel())),shape=(len(ix),n)).tocsr(); al=np.where(np.array([isinstance(x[0],tuple) for x in R_]),.3,.12); al=al*np.clip(1.6-e/8,0.1,1); W_=sp.diags(al); free=(np.linalg.norm(G[:n]-G[L68[33]],axis=1)<9.5)&(np.bincount(HF_.ravel(),minlength=n)>0); fi=np.where(free)[0]; K=(Lp.T@Lp*3.+sp.eye(n)*.002+J.T@W_@J)[fi][:,fi].tocsc(); lu=sl.splu(K); bend=np.zeros((n,3))
        a_=np.zeros((n,3))
        for ax,s_ in ((0,1),(1,-1)): sol=np.zeros(n); sol[fi]=lu.solve((J.T@(al*du[:,ax]*s_))[fi]); a_+=sol[:,None]*rr[ax][None]
        X2=X.copy(); X2[:n]+=a_; p2,_=P_((X2[ix]*wx[...,None]).sum(1),q); e2=np.linalg.norm(p2-u,axis=1)/size*89.5; lipm=np.array([isinstance(x[0],tuple) for x in R_]); OUTF[v]=dict(cam=q[:7],w=q[7:],bend=a_)
        tt_=np.linalg.norm(P_(TX+np.tensordot(q[7:],TD,1),q)[0]-TU,axis=1)/size*89.5 if len(TU) else []
        print(v,'mm: lips %.1f -> %.1f rest %.1f -> %.1f'%(e[lipm].mean(),e2[lipm].mean(),e[~lipm].mean(),e2[~lipm].mean()),'teeth',np.round(tt_,1),'dist %.0f pitch %.0f f %.2f'%(-q[5],np.degrees(q[0]),q[6]),'bend %.1f'%(np.linalg.norm(a_,axis=1).max()*10),{a.replace('mouth','m'):round(float(b_),2) for a,b_ in zip(SHAPES,q[7:]) if b_>.12})
    np.savez('w/faces.npz',**{f'{k}_{v}':OUTF[v][k] for v in OUTF for k in OUTF[v]},shapes=np.array(SHAPES))
