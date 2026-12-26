# What is under each point of the picture: place, normals, hollows. -> under.npz
from layout import *
import time
T0=time.time(); p=np.load('posed_left.npz')
def raster(T,V,n=3):
    """T: triangles' corners in the picture (f,3,2); V: values at the corners (f,3,k). -> picture of V, and which triangle."""
    out=np.zeros((H,W,V.shape[2]),np.float32); hit=np.full((H,W),-1); lo=np.floor(T.min(1)-.5).astype(int); hi=np.ceil(T.max(1)+.5).astype(int); size=(hi-lo).max(1); e1=T[:,1]-T[:,0]; e2=T[:,2]-T[:,0]; det=e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]
    for s in np.unique(np.minimum(size,64)):
        k=np.flatnonzero((np.minimum(size,64)==s)&(np.abs(det)>1e-9)); m=int(size[k].max()) if len(k) else 0
        gy,gx=np.mgrid[:m+1,:m+1]; g=np.stack([gx.ravel(),gy.ravel()],1)
        for kk in np.array_split(k,max(1,len(k)*len(g)//4_000_000+1)):
            X=lo[kk][:,None]+g[None]; q=X+.5-T[kk][:,None,0]; b=(q[...,0]*e2[kk][:,None,1]-q[...,1]*e2[kk][:,None,0])/det[kk][:,None]; c=(q[...,1]*e1[kk][:,None,0]-q[...,0]*e1[kk][:,None,1])/det[kk][:,None]; e=-.35/np.maximum(np.sqrt(np.abs(det[kk])),.4)[:,None]
            ok=(b>=e)&(c>=e)&(b+c<=1-e)&(X>=0).all(2)&(X[...,0]<W)&(X[...,1]<H); f,i=np.nonzero(ok); x=X[f,i]; bb,cc=b[f,i],c[f,i]; v=V[kk[f]]; out[x[:,1],x[:,0]]=v[:,0]*(1-bb-cc)[:,None]+v[:,1]*bb[:,None]+v[:,2]*cc[:,None]; hit[x[:,1],x[:,0]]=kk[f]
    return out,hit
def parts(lv):
    P,Q,U,c,t=shown(lv,p); tile=t[:,0]*(t[:,1]==2); near=(c[:,0]>14.5)&(c[:,1]<-24)&np.isin(tile,(2,3)); Q,U,tile=Q[near],U[near],tile[near]; return p[f'R{lv}'],Q,place(U,tile),piece(U.mean(1),tile)
tt=lambda A:np.concatenate([A[:,[0,1,2]],A[:,[0,2,3]]])
R,Q,X,tile=parts(3); F=tt(Q); N=vn(R,tri(p['Q3'][(p['P3'][p['Q3']].mean(1)[:,0]>8)]))
E=np.concatenate([Q[:,[i,(i+1)%4]] for i in range(4)]); used=np.unique(Q); ren=np.zeros(len(R),int); ren[used]=np.arange(len(used)); e=ren[E]; Wm=coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(len(used),)*2).tocsr(); Wm.data[:]=1; Wm=Wm.multiply(1/np.maximum(np.asarray(Wm.sum(1)),1)).tocsr()
cav=[]; B=R[used].copy(); k=0
for n in (3,12,60):
    while k<n: B=Wm@B; k+=1
    c=np.zeros(len(R)); c[used]=((B-R[used])*N[used]).sum(1); cav.append(c)
val=np.concatenate([R,N,np.stack(cav,1)],1); under,hit=raster(tt(X),val[F]); print('raster',under.shape,(hit>=0).mean().round(3),round(time.time()-T0,1))
R1,Q1,X1,tile1=parts(1); F1=tt(Q1); T1=tt(X1); N1=vn(R1,tri(p['Q1'][(p['P1'][p['Q1']].mean(1)[:,0]>8)])); low,hit1=raster(T1,N1[F1]); print('low',(hit1>=0).mean().round(3))
# the directions the page finds the picture's x and y in, on each of the coarse triangles
a=R1[F1]; n=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]); ar=np.linalg.norm(n,axis=1,keepdims=True); n/=ar; g=np.cross(n[:,None],np.stack([a[:,2]-a[:,1],a[:,0]-a[:,2],a[:,1]-a[:,0]],1))/ar[:,None]; gx=(g*T1[...,0:1]).sum(1); gy=(g*T1[...,1:2]).sum(1); px=2/(np.linalg.norm(gx,axis=1)+np.linalg.norm(gy,axis=1)); print('points to a cm',np.percentile(1/px,[1,10,50,90,99]).round(1))
which=np.where(hit>=0,np.concatenate([tile,tile])[np.maximum(hit,0)],-1)
np.savez('under.npz',place=under[...,:3],normal=under[...,3:6],cav=under[...,6:],hit=hit>=0,low=low,hit1=hit1,gx=gx,gy=gy,px=px,lab=which,rest=p['rest'],restbones=p['restbones'])
