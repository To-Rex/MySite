# How the skin of the hands goes with their fingers: which bones each corner follows, and by how much. -> wear/hands.bin.gz
# posed_<side>.npz (hang.py) knows where the joints are; stance.py has moved the arms with the body since.
import sys,os,gzip,struct,json,numpy as np; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.append(HERE+'/..'); sys.path.append(HERE)
import table as tab,pack
from scipy.sparse import coo_matrix,diags
from scipy.sparse.csgraph import dijkstra
OUT=HERE+'/../../../src/assets/men/wear/'
MOVED=np.array([0,-1.8,2.5])
NEAR_T,NEAR_F,SOFT,WEB=(1.5,2.9),(1.3,2.4),24,8
def smooth(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def weigh(P,F,B):
    """P, F: one hand, its corners in one place made one. B: five fingers of four joints. -> a share for the hand and for fifteen bones."""
    E=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); n=len(P); L=np.linalg.norm(P[E[:,0]]-P[E[:,1]],axis=1)+1e-6; G=coo_matrix((L,(E[:,0],E[:,1])),shape=(n,n)).tocsr()
    tips=[np.linalg.norm(P-b[3],axis=1).argmin() for b in B]; D=dijkstra(G,directed=False,indices=tips); W=np.zeros((n,16)); W[:,0]=1
    # A finger is what is nearer to its own tip than to any other, over the skin; and past its first joint.
    of=np.argmin(D-np.array([np.linalg.norm(np.diff(b,axis=0),axis=1).sum() for b in B])[:,None]*.5,0)
    for k,b in enumerate(B):
        thumb=k==4; m=of==k; p=P[m]; d=[(b[i+1]-b[i])/np.linalg.norm(b[i+1]-b[i]) for i in range(3)]
        # Half way round each joint, at right angles to the middle of the two bones that meet there.
        first=d[0] if thumb else d[0]*.8+np.array([0,-1,.1])*.2; share=[]
        for i,(dir_,soft) in enumerate(((first,(1.6 if thumb else 1.0)),(d[0]+d[1],.55),(d[1]+d[2],.45))): dir_=dir_/np.linalg.norm(dir_); share.append(smooth((p-b[i])@dir_,-soft,soft))
        # What lies beside the thumb when it hangs is not on it: it counts how far that is over the skin.
        if thumb: share=[s*smooth(D[k][np.linalg.norm(P-b[i],axis=1).argmin()]-D[k][m]+c,0,2.2) for i,(s,c) in enumerate(zip(share,(1.2,1.0,1.2)))]
        # And what is far from the bones of any of them is on none.
        far=np.min([np.linalg.norm(p-b[i]-np.clip((p-b[i])@d[i]/np.linalg.norm(b[i+1]-b[i]),0,1)[:,None]*(b[i+1]-b[i]),axis=1) for i in range(3)],0); share[0]=share[0]*(1-smooth(far,*((NEAR_T if thumb else NEAR_F))))
        a,b_,c=share; b_=np.minimum(a,b_); c=np.minimum(b_,c); W[m]=0; W[np.flatnonzero(m),0]=1-a; W[np.flatnonzero(m),1+k*3]=a-b_; W[np.flatnonzero(m),2+k*3]=b_-c; W[np.flatnonzero(m),3+k*3]=c
    # The skin between two fingers goes with both.
    A=coo_matrix((np.ones(len(E)*2),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(n,n)).tocsr(); A.data[:]=1; M=diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    for _ in range(5): W=.5*W+.5*(M@W)
    # Most of all between the thumb and the first one, which go farthest from each other.
    web=((of==4)&(M@(of!=4)>0)|(of!=4)&(M@(of==4)>0)).astype(float); soft=W
    for _ in range(SOFT): soft=.5*soft+.5*(M@soft)
    for _ in range(WEB): web=np.maximum(web,.9*(M@web))
    web=np.clip(web*2,0,1)[:,None]
    return W*(1-web)+soft*web
def main():
    h,T=tab.read(OUT+'arms.bin.gz'); P=tab.places(h,T,0); F=T['0Index']; arm=T['0Arm'][:,0]/21845; at=np.flatnonzero(arm>2.02); Ws=np.zeros((len(P),16)); Ws[:,0]=1; J=[]
    for s,side in((1,'left'),(-1,'right')):
        z=np.load(f'posed_{side}.npz'); B=(z['bones']+MOVED)*[s,1,1]; J.append(B); mine=np.flatnonzero((P[:,0]*s>0)&(P[:,1]<-62)); u,first,inv=np.unique(P[mine].round(3),axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); new=np.full(len(P),-1); new[mine]=inv; f=new[F]; f=f[(f>=0).all(1)]; f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]
        Ws[mine]=weigh(u,f,B if s>0 else B)[inv]
    # The four that matter most, in 255ths.
    o=np.argsort(-Ws,1)[:,:4]; w=np.take_along_axis(Ws,o,1); w/=w.sum(1,keepdims=True); q=np.round(w*255).astype(int); q[:,0]+=255-q.sum(1); o[q==0]=0; on=np.flatnonzero(Ws[:,0]<.995); on=on[np.argsort(on)]
    head=dict(joints=np.round(np.array(J),3).tolist(),arrays={}); blob=b''
    def put(k,a,**kw):
        nonlocal blob; raw=pack.rows(a); head['arrays'][k]=dict(at=len(blob),count=len(a),stride=a.shape[1],shift=0); blob+=raw; print(k,len(a),len(gzip.compress(raw,9)))
    put('on',on[:,None]); put('bones',o[on,0:1]+o[on,1:2]*16+o[on,2:3]*256+o[on,3:4]*4096); put('shares',np.c_[q[on,0]+q[on,1]*256,q[on,2]+q[on,3]*256])
    b=json.dumps(head,separators=(',',':')).encode(); z=gzip.compress(struct.pack('<I',len(b))+b+blob,9,mtime=0); open(OUT+'hands.bin.gz','wb').write(z); print('hands.bin.gz',len(z))
    np.savez('hands.npz',W=Ws,J=np.array(J))
if __name__=='__main__': main()
