# How the dancers of three films moved: where the joints of one of them are, picture by picture. -> <dir>/<piece>.npz, for folk.py
# usage: measure.py <dir> <model>   (<dir>/<film>.mp4 and .m4a: the films below, from youtube.com/watch?v=<film>, given to everybody by
# their makers (CC BY, public/men-licence.txt); <model>: pose_landmarker_heavy.task of MediaPipe, https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker)
import sys,numpy as np,cv2,mediapipe as mp
from mediapipe.tasks import python as T; from mediapipe.tasks.python import vision as V
from phrases import POLKA,LAZGI,ENSEMBLE
DIR,MODEL=sys.argv[1:3]
# piece: (film, from, to, where the hips of the one who is meant are in the first picture, half of what is cut out round them)
PIECES={'E':(POLKA,70.2,73.7,310,300,230),'F':(POLKA,85.56,88.6,339,300,220),'H':(POLKA,29.25,31.1,250,256,190),'C':(POLKA,46.6,49.6,686,246,175),'D':(POLKA,56.8,64.5,640,250,170),
        'A1':(LAZGI,220.6,226.6,940,395,300),'L1':(LAZGI,256,268,1010,400,230),'L2':(LAZGI,268,280,850,440,190),'N1':(ENSEMBLE,129.4,136.6,448,190,115),'N3':(ENSEMBLE,90,95.4,373,215,105)}
SWAP=[0,4,5,6,1,2,3,8,7,10,9]+[k+1 if k%2 else k-1 for k in range(11,33)]
sees=V.PoseLandmarker.create_from_options(V.PoseLandmarkerOptions(base_options=T.BaseOptions(model_asset_path=MODEL),running_mode=V.RunningMode.IMAGE,num_poses=4,min_pose_detection_confidence=.3,min_pose_presence_confidence=.3))
for name,(film,a,b,x,y,h) in PIECES.items():
    c=cv2.VideoCapture(f'{DIR}/{film}.mp4'); fps=c.get(5); c.set(cv2.CAP_PROP_POS_FRAMES,round(a*fps)); W,P,U,times=[],[],[],[]; hip=np.array([x,y]); v=np.zeros(2); lost=0; prev=None; roll=0; R=[]
    size=h
    for n in range(int((b-a)*fps)):
        ok,f=c.read()
        if not ok: break
        g=cv2.cvtColor(f,cv2.COLOR_BGR2GRAY); H,Wd=g.shape
        # How the camera turned and went, by what stands still behind them
        M=np.eye(2,3)
        if prev is not None:
            mask=np.full(g.shape,255,np.uint8); mask[:, max(0,int(hip[0]-size*.5)):int(hip[0]+size*.5)]=0
            q=cv2.goodFeaturesToTrack(prev,400,.01,8,mask=mask)
            if q is not None:
                r,s,_=cv2.calcOpticalFlowPyrLK(prev,g,q,None); good=s[:,0]==1
                m,_=cv2.estimateAffinePartial2D(q[good],r[good],ransacReprojThreshold=1.5)
                if m is not None: M=m
        prev=g; roll+=np.arctan2(M[1,0],M[0,0]); R.append((roll,M[0,2],M[1,2],np.hypot(M[0,0],M[1,0])))
        hip=M[:,:2]@hip+M[:,2]
        # Cut out upright, however the camera was held, and looked at twice: as it is and as in a mirror
        s=size; X,Y=hip+v*.5; k=768/(2*s); an=roll; ca,sa=np.cos(-an)*k,np.sin(-an)*k; M2=np.array([[ca,-sa,384-ca*X+sa*Y],[sa,ca,384-sa*X-ca*Y]]); crop=cv2.warpAffine(f,M2,(768,768),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); back=cv2.invertAffineTransform(M2); two=[]
        for flip in (0,1):
            r=sees.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.ascontiguousarray(cv2.cvtColor(crop[:,::-1] if flip else crop,cv2.COLOR_BGR2RGB)))); best=None
            for l,w in zip(r.pose_landmarks,r.pose_world_landmarks):
                q=np.array([[a_.x*768,a_.y*768,a_.z*768,a_.visibility] for a_ in l]); w=np.array([[a_.x,a_.y,a_.z,a_.visibility] for a_ in w])
                if flip: q=q[SWAP]; w=w[SWAP]; q[:,0]=767-q[:,0]; w[:,0]*=-1
                p=q.copy(); p[:,:2]=q[:,:2]@back[:,:2].T+back[:,2]; far=np.linalg.norm(p[23:25,:2].mean(0)-hip-v*.5); tall=np.ptp(q[[0,27,28,29,30],1])/k
                if best is None or far<best[0]: best=(far,p,w,tall)
            if best and best[0]<size*.45: two.append(best)
        # The two may take his left for his right: then the surer one is right.
        best=None
        if len(two)==2:
            a_,b_=two; apart=np.abs(a_[2][11:13,:3]-b_[2][11:13,:3]).max()
            best=(max(a_[0],b_[0]),(a_[1]+b_[1])/2,(a_[2]+b_[2])/2,(a_[3]+b_[3])/2) if apart<.16 else max(two,key=lambda q:q[2][11:33,3].mean())
        elif two: best=two[0]
        if best and best[0]<size*.45:
            now=best[1][23:25,:2].mean(0); v=.5*v+.5*(now-hip); hip=now; size=.95*size+.05*np.clip(best[3]*.72,h*.6,h*1.6); W.append(best[2]); P.append(best[1]); lost=0
        else: lost+=1; v*=.5; W.append(np.full((33,4),np.nan)); P.append(np.full((33,4),np.nan))
        U.append(size); times.append(a+n/fps)
    np.savez(f'{DIR}/{name}.npz',world=np.array(W),image=np.array(P),t=np.array(times),cam=np.array(R),fps=fps); W=np.array(W); print(name,len(W),'lost',int(np.isnan(W[:,0,0]).sum()),'seen',np.nanmean(W[:,[13,14,15,16,25,26,27,28],3],0).round(2),'roll',np.degrees([r[0] for r in R]).min().round(1),np.degrees([r[0] for r in R]).max().round(1))
