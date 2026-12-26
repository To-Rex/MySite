# Whether an arm comes through its sleeve anywhere, and how deep a hand is in what hangs beside it: `python3 check.py`, of what the page has now. The slit at the coverall's wrist shows as skin outside the cloth; double and dinner are too tight, and TIGHT in menWear.ts has no arm drawn in there; a coat is touched by the hands.
import os; from table import *; from scipy.spatial import cKDTree; from stance import stance
D=os.path.dirname(os.path.abspath(__file__))+'/../../../src/assets/men/wear/'; REST=np.array([[(18.547,-22.096,-2.373),(22.815,-47.203,-3.88),(24.597,-72.658,2.739)],[(-18.547,-22.096,-2.373),(-22.821,-47.236,-3.127),(-24.574,-72.288,4.889)]]); J=stance(REST.reshape(-1,3),np.ones(6)).reshape(2,3,3)
def fine(V,F,n): B=[(i/n,j/n,1-(i+j)/n) for i in range(n+1) for j in range(n+1-i)]; return np.concatenate([V[F[:,0]]*a+V[F[:,1]]*b+V[F[:,2]]*c for a,b,c in B])
def round_(P,s,nt=110,na=64,dt=.6):
    """How far out something is, round the arm and along it."""
    a,b,c=J[s]; L=np.linalg.norm(b-a); d1=(b-a)/L; d2=(c-b)/np.linalg.norm(c-b); t1=(P-a)@d1; t2=(P-b)@d2; low=((P-b)@(d1+d2))>0; t=np.where(low,L+t2,t1); foot=np.where(low[:,None],b+t2[:,None]*d2,a+t1[:,None]*d1); r=P-foot; u=np.array([0,0,1.])-d1*d1[2]; u/=np.linalg.norm(u); w=np.cross(d1,u); i=np.floor(t/dt).astype(int); j=np.floor((np.arctan2(r@w,r@u)/(2*np.pi)%1)*na).astype(int)%na; k=(i>=0)&(i<nt); G=np.full((nt,na),-1.); np.maximum.at(G,(i[k],j[k]),np.linalg.norm(r,axis=1)[k]); return G,a[1]-(np.arange(nt)+.5)*dt*.97
if __name__=='__main__':
    h,A=read(D+'arms.bin.gz'); X=places(h,A,0); F=A['0Index']; arm=[round_(fine(X,F[(X[F][:,:,0]*s).min(1)>0],4),i)[0] for i,s in enumerate((1,-1))]
    for f in sorted(os.listdir(D)):
        if not f.endswith('.bin.gz') or f=='arms.bin.gz': continue
        h,A=read(D+f); V,N,F,W=[],[],[],[]; n=0
        for i,p in enumerate(h['parts']):
            if p['name']=='skin': continue
            v=places(h,A,i); V.append(v); N.append(normals(A,f'{i}Normal')); F.append(A[f'{i}Index']+n); W.append(A[f'{i}Arm'][:,0]/21845); n+=len(v)
        V,N,F,W=map(np.concatenate,(V,N,F,W)); end=h['cuff'][0]+23*h['cuff'][1]; leg=F[(W[F].max(1)<.5)&(V[F][:,:,1].min(1)<-62)]; q,m=fine(V,leg,3),fine(N,leg,3); out=[]
        for i,s in enumerate((1,-1)):
            C,y=round_(fine(V,F[(W[F].min(1)>.75)&((V[F][:,:,0]*s).min(1)>8)],5),i); over=np.where((arm[i]>0)&(C>0),arm[i]-C,-9)[(y>end+1.5)&(y<end+(9 if end<-55 else 5))]; P=X[(X[:,0]*s>0)&(X[:,1]<-68)]; d,j=cKDTree(q).query(P); deep=d[(((P-q[j])*m[j]).sum(1)<0)&(d<6)]; out.append(f"out of the sleeve {max(over.max(),0):.1f} cm, {100*(over>0).mean():.0f}%; in the cloth beside it {deep.max() if len(deep) else 0:.1f} cm")
        print(f"{f[:-7]:9} left: {out[0]} | right: {out[1]}")
