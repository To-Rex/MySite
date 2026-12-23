# Where one photograph is found in another without knowing anything of either: a start for the close-ups.
import cv2,numpy as np
cv2.setNumThreads(4); F={}
def feat(v,k):
    if (v,k) not in F:
        im=cv2.imread(f'w/{v}.png',0); im=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA); im=cv2.createCLAHE(3.,(16,16)).apply(im); m=None
        if v not in (18,20,21,22,23): m=cv2.resize(cv2.imread(f'w/mask{v}.png',0),im.shape[::-1]); m=(cv2.erode(m,np.ones((9,9)))>200).astype(np.uint8)*255
        s=cv2.SIFT_create(12000,contrastThreshold=.012,edgeThreshold=12); p,d=s.detectAndCompute(im,m); d=np.sqrt(d/(d.sum(1,keepdims=True)+1e-6)); F[v,k]=(np.array([q.pt for q in p])/k,d.astype(np.float32))
    return F[v,k]
out={}
for a,b,ka,kb in ((23,14,.4,.8),(23,16,.4,.8),(23,8,.4,.8),(18,23,.4,.5),(18,9,.35,.8),(18,14,.35,.8),(19,10,.4,.7),(19,13,.4,.7),(19,17,.4,.7),(20,21,.4,.4),(20,11,.35,.8),(21,5,.35,.8),(20,5,.35,.8),(22,7,.4,.8),(22,13,.4,.8)):
    pa,da=feat(a,ka); pb,db=feat(b,kb); m=cv2.BFMatcher().knnMatch(da,db,k=2); g=[(x.queryIdx,x.trainIdx) for x,y in m if x.distance<.82*y.distance]; g=np.array(g).reshape(-1,2)
    if len(g)<8: print(a,b,len(g)); continue
    A,B=pa[g[:,0]],pb[g[:,1]]; M,inl=cv2.estimateAffine2D(A,B,method=cv2.RANSAC,ransacReprojThreshold=45,maxIters=20000,confidence=.999); i=inl.ravel()>0; print(a,b,'tried',len(g),'agree',i.sum(),M.round(2).tolist()); out[f'{a}_{b}']=np.concatenate([A[i],B[i]],1)
np.savez('w/sift.npz',**out)
