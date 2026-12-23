# Lays the cloud of measured points on the head there is, in its own scale, and says how far off that head is.
from ba import *
from scipy.spatial import cKDTree
def cloud(z,PB):
    pt,cam,u,e,Q=z['pt'],z['cam'],z['u'],z['e'],z['Q']; n=len(Q); C=np.stack([eye_(PB[a]) for a in cam]); d=C-Q[pt]; dist=np.linalg.norm(d,axis=1); d/=dist[:,None]; f=np.array([PB[a][6] for a in cam]); ok=e<5
    # how surely each point is known, along its worst direction
    A=np.zeros((n,3,3)); M=(np.eye(3)-d[:,:,None]*d[:,None])*((f/dist)**2)[:,None,None]*ok[:,None,None]; np.add.at(A,pt,M); ev=np.linalg.eigvalsh(A)[:,0]; s=1.5/np.sqrt(np.maximum(ev,1e-9)); cnt=np.bincount(pt[ok],minlength=n); return s,cnt
def similar(A,B_,w):
    w=w/w.sum(); ca,cb=(A*w[:,None]).sum(0),(B_*w[:,None]).sum(0); U,S,Vt=np.linalg.svd(((A-ca)*w[:,None]).T@(B_-cb)); g=np.sign(np.linalg.det(Vt.T@U.T)); Rr=(Vt.T*[1,1,g])@U.T; s=(S*[1,1,g]).sum()/(((A-ca)**2).sum(1)*w).sum(); return s,Rr,cb-s*Rr@ca
def surf(X,Q):
    """nearest place on the mesh: triangle, barycentrics, signed distance along its normal"""
    N=normals(X,Tall); cen=X[Tall].mean(1); _,k=cKDTree(cen).query(Q,k=24); a,b,c=X[Tall[k,0]],X[Tall[k,1]],X[Tall[k,2]]; q=Q[:,None]; e0,e1,e2=b-a,c-a,q-a; d00=(e0*e0).sum(-1); d01=(e0*e1).sum(-1); d11=(e1*e1).sum(-1); d20=(e2*e0).sum(-1); d21=(e2*e1).sum(-1); dn=d00*d11-d01**2+1e-12; v=(d11*d20-d01*d21)/dn; w=(d00*d21-d01*d20)/dn
    B3=np.clip(np.stack([1-v-w,v,w],-1),0,1); B3/=B3.sum(-1,keepdims=True); P=a*B3[...,:1]+b*B3[...,1:2]+c*B3[...,2:]; dd=np.linalg.norm(P-q,axis=-1); j=dd.argmin(1); i=np.arange(len(Q)); t=k[i,j]; B3=B3[i,j]; nn=(N[Tall[t]]*B3[...,None]).sum(1); nn/=np.linalg.norm(nn,axis=1,keepdims=True); return t,B3,((Q-P[i,j])*nn).sum(1),nn,P[i,j]
if __name__=='__main__':
    X3=X3.copy(); S0=np.load(sys.argv[2])['X'] if len(sys.argv)>2 else X3; X3[:len(S0)]=S0; z=dict(np.load('w/ba.npz')); PB={int(k[1:]):z[k] for k in z if k[0]=='p' and k!='pt'}; s,cnt=cloud(z,PB); Q=z['Q']; Z=np.load(f'w/tr_{sys.argv[1][0]}.npz'); t,b=Z['t'],Z['b']; i=z['uk']%100000; q=(X3[Tall[t[i]]]*b[i][...,None]).sum(1)
    k=(s<.25)&(cnt>1); print('known within 2.5 mm',k.sum(),'within 1 mm',(s<.1).sum()); g=Q[k]; w=1/s[k]**2; sc,Rr,tr=similar(g,q[k],np.minimum(w,400))
    for it in range(30):
        G=sc*g@Rr.T+tr; T_,B3,d,nn,P=surf(X3,G); ww=np.minimum(w,400)/(1+(d/.15)**2); s2,R2,t2=similar(G,P,ww); sc,Rr,tr=s2*sc,R2@Rr,s2*R2@tr+t2
    print('scale',round(sc,3),Ro.from_matrix(Rr).as_rotvec().round(3),tr.round(2),'distance to the model, cm',np.percentile(np.abs(d),[50,80,95]).round(3)); np.savez('w/cloud.npz',G=G,d=d,s=s[k]*sc,sc=sc,R=Rr,t=tr,k=np.where(k)[0])
    o=s[k]*sc<.12; cv=Image.new('RGB',(1800,900),(20,20,20)); from PIL import ImageDraw; dr=ImageDraw.Draw(cv)
    for j,(h,sg) in enumerate(((0,1),(2,1),(2,-1))):
        for i in np.where(o&((G[:,0]*sg>0) if h==2 else True))[0]:
            x=300+600*j+G[i,h]*(32 if h==0 else 32*sg)-(0 if h==0 else 32*sg*3); y=400-G[i,1]*32; c=float(np.clip(d[i]/.4,-1,1)); col=(255,int(255*(1-c)),int(255*(1-c))) if c>0 else (int(255*(1+c)),int(255*(1+c)),255); dr.ellipse([x-3,y-3,x+3,y+3],fill=col)
    cv.save('w/cloud.png')
    for v in sorted(PB): p=PB[v]; e=sc*Rr@eye_(p)+tr; print(v,'camera at',e.round(1),end=' | ')
