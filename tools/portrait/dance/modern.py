# A dance that somebody really danced, for the person of /men. -> src/assets/men/dance.bin.gz
# usage: modern.py motions.zip   (AIST++ annotations, "Motion Data Only", CC BY 4.0, Google LLC: https://google.github.io/aistplusplus_dataset/)
# Only how the dancer's joints turn is taken from there: no film, no music and no body model. What is written is one row for
# each moment, as src/components/three/menStance.ts tells a pose, on the bones of whoever is at /men.
import sys,os,gzip,json,pickle,struct,zipfile,numpy as np; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.append(HERE+'/..')
import pack
from scipy.ndimage import gaussian_filter1d as soft,binary_opening
from scipy.spatial.transform import Rotation as R
TAKE,BPM,FIRST,BEATS,RATE='gLH_sFM_cAll_d17_mLH4_ch12',120,16,32,20
# Somebody with the arms held out, in metres; only the directions matter.
PARENT=[-1,0,0,0,1,2,3,4,5,6,7,8,9,9,9,12,13,14,16,17,18,19]
BONES=np.array([[0,0,0],[.07,-.09,0],[-.07,-.09,0],[0,.11,-.027],[.035,-.38,-.005],[-.035,-.38,-.005],[0,.135,0],[-.0145,-.4,-.043],[.0145,-.4,-.043],[0,.053,.025],[.026,-.055,.12],[-.026,-.055,.12],[0,.21,-.04],[.08,.12,-.036],[-.08,.12,-.036],[0,.075,.05],[.094,.03,-.009],[-.094,.03,-.009],[.257,-.013,-.024],[-.257,-.013,-.024],[.252,.008,-.003],[-.252,.008,-.003]])
# The person's own: menLegs.ts and menArms.ts, centimetres from the middle of the head.
WAIST,HIP,KNEE,ANKLE=np.array([[0,-56,-2],[9.2,-72.5,-1.8],[13.4,-114.5,-4.3],[15,-153.5,-6.]])
ARM=np.array([[[2.296,-17.57,-.987],[18.547,-21.107,.113],[22.815,-49.003,-1.38],[24.597,-74.458,5.239]],[[-2.296,-17.57,-.987],[-18.547,-21.107,.113],[-22.821,-49.036,-.627],[-24.574,-74.088,7.389]]])
HAND=np.array([[[.075,-.98,.165],[.6,0,.8]],[[-.045,-.98,.15],[-.64,0,.77]]])
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
dot=lambda a,b:(a*b).sum(-1,keepdims=True)
def about(axis,angle): return R.from_rotvec(np.outer(angle,axis))
def frame(a,b): return np.stack([a,b,np.cross(a,b)],-1)
def yxz(r): y,x,z=r.as_euler('YXZ').T; return np.stack([x,np.unwrap(y),-z],1)
def main():
    d=pickle.loads(zipfile.ZipFile(sys.argv[1]).read(f'motions/{TAKE}.pkl')); turn=d['smpl_poses'].reshape(-1,24,3); went=d['smpl_trans']/d['smpl_scaling']
    G,P=[],[]
    for j in range(22):
        r=R.from_rotvec(turn[:,j]); up=PARENT[j]; G.append(r if j==0 else G[up]*r); P.append(went if j==0 else P[up]+G[up].apply(BONES[j]))
    a,b=[int(round(k*3600/BPM)) for k in (FIRST,FIRST+BEATS)]; pad=30; a0,b0=max(0,a-pad),min(len(turn),b+pad)
    # Looking at whoever looks, on the whole.
    ahead=G[9].apply([0,0,1])[a:b].mean(0); face=R.from_euler('y',-np.arctan2(ahead[0],ahead[2])); G=[face*g[a0:b0] for g in G]; P=[face.apply(p[a0:b0]) for p in P]; n=b0-a0
    quiet=lambda q,s=1.6:soft(q,s,axis=0)
    # The chest is one piece here, from the small of the back to the shoulders.
    def torso(spine,neck,left,right): y=unit(neck-spine); x=unit(left-right-y*dot(left-right,y)); return np.stack([x,y,np.cross(x,y)],-1)
    still=[BONES[0]]; [still.append(still[PARENT[j]]+BONES[j]) for j in range(1,22)]; T=R.from_matrix(torso(P[3],P[12],P[16],P[17])@torso(*(still[j] for j in (3,12,16,17))).T)
    hips,chest,head=yxz(G[0]),yxz(T),yxz(T.inv()*G[15]); near=lambda yaw,to:yaw+2*np.pi*np.round((to[pad]-yaw[pad])/2/np.pi); hips[:,1]=near(hips[:,1],np.zeros(n)); chest[:,1]=near(chest[:,1],hips[:,1]); head[:,1]=near(head[:,1],np.zeros(n))
    # Legs of the person's own length, turned as the dancer's are; and all of it as high as has the lower foot on the floor, but for a leap.
    own=lambda j,k,long:unit(P[k]-P[j])*long
    thigh,shin=np.linalg.norm(KNEE-HIP),np.linalg.norm(ANKLE-KNEE); ankles=[]; knees=[]
    for s,(h,k,l) in enumerate(((1,4,7),(2,5,8))):
        hip=G[0].apply((HIP-WAIST)*[1-2*s,1,1]); knee=hip+own(h,k,thigh); knees.append(knee); ankles.append(knee+own(k,l,shin))
    scale=(thigh+shin)/.785; go=(P[3]-P[3][pad:pad+b-a].mean(0))*scale-[0,0,14]; low=np.minimum(ankles[0][:,1],ankles[1][:,1]); high=go[:,1]+low; floor=soft(np.array([high[max(0,i-20):i+21].min() for i in range(n)]),8)
    at=np.stack([go[:,0],np.clip(high-floor,0,None)-low+ANKLE[1]-WAIST[1],go[:,2]],1); at[:,1]=quiet(at[:,1],2.2); feet=[]
    for s in (0,1):
        k=1-2*s; ankle=ankles[s]+at+WAIST-ANKLE*[k,1,1]; toes=G[7+s].apply([k*.2,0,1]); yaw=near(quiet(np.unwrap(np.arctan2(toes[:,0],toes[:,2])),4)-k*.2,hips[:,1])
        # A foot that carries does not slide: while it is low and slow it is where it is on the whole.
        speed=np.linalg.norm(np.gradient(quiet(ankle[:,[0,2]],2),axis=0),axis=1)*60; down=binary_opening((speed<42)&(ankle[:,1]<7),np.ones(7)); held=ankle.copy(); weight=down.astype(float); i=0
        while i<n:
            if not down[i]: i+=1; continue
            j=i
            while j<n and down[j] and np.linalg.norm(ankle[j,[0,2]]-ankle[i,[0,2]])<5: j+=1
            held[i:j,0],held[i:j,2]=np.median(ankle[i:j,0]),np.median(ankle[i:j,2]); held[i:j,1]=np.minimum(held[i:j,1],6); yaw[i:j]=np.median(yaw[i:j]); i=max(j,i+1)
        ankle=quiet(held,2); yaw=quiet(yaw,2); up=np.clip(ankle[:,1],0,None)
        heel=np.arcsin(np.clip(up/13,0,.72)); rise=8.6*(np.cos(heel)-1)+12*np.sin(heel); slip=12*(1-np.cos(heel))+8.6*np.sin(heel)
        # Where the knee looks, besides where the toes do; one that is straight looks nowhere.
        line=unit(ankles[s]-G[0].apply((HIP-WAIST)*[k,1,1])); pole=knees[s]-G[0].apply((HIP-WAIST)*[k,1,1]); pole=pole-line*dot(pole,line); bent=np.linalg.norm(pole,axis=1); aim=np.arctan2(pole[:,0],pole[:,2])-yaw; aim=(aim+np.pi)%(2*np.pi)-np.pi
        out=quiet(np.clip(k*aim,-.5,.9)*np.clip((bent-3)/8,0,1)+.1*(1-np.clip((bent-3)/8,0,1)),4); feet.append(np.stack([ankle[:,0]-np.sin(yaw)*slip,up-rise,ankle[:,2]-np.cos(yaw)*slip,yaw,heel,out],1))
    arms=[]; inv=T.inv()
    for s,(sh,el,wr) in enumerate(((16,18,20),(17,19,21))):
        k=1-2*s; collar,shoulder,elbow,wrist=ARM[s]; long=[np.linalg.norm(elbow-shoulder),np.linalg.norm(wrist-elbow)]
        up,fore=(unit(quiet(inv.apply(P[b_]-P[a_]),1.8)) for a_,b_ in ((sh,el),(el,wr)))
        # The collar bone goes with the arm, as Arm.girdle has it.
        lifted=np.arccos(np.clip(-up[:,1],-1,1)); girdle=about([0,0,1],k*.2*np.clip(lifted-np.radians(12),0,None))*about([0,1,0],-k*np.radians(8)*np.clip(up[:,2],0,1)); S_=girdle.apply(shoulder-collar)+collar
        E=S_+up*long[0]; W=E+fore*long[1]
        # No forearm through the chest.
        W[:,2]=np.where(np.abs(W[:,0])<17,np.maximum(W[:,2],13),W[:,2]); W=quiet(W,1.2)
        # How far the elbow is swung about the line from shoulder to wrist (Arm.elbow).
        along=unit(W-S_); a0_=unit(wrist-shoulder); o0=elbow-shoulder; o0=unit(o0-a0_*(o0@a0_)); t=np.clip((np.degrees(np.arccos(np.clip(-along[:,1],-1,1)))-12)/48,0,1); t=(t*t*(3-2*t))[:,None]
        out=o0*(1-t)+np.array([.62*k,-.7,-.35])*t; out=unit(out-along*dot(out,along)); aside=np.cross(along,out); e=E-S_; swing=np.unwrap(np.arctan2(k*dot(e,aside)[:,0],dot(e,out)[:,0])); swing-=2*np.pi*np.round(np.median(swing)/2/np.pi)
        # The hand as the forearm takes it along, turned a little palm down, and a moment late.
        rest=frame(unit(elbow-shoulder),unit(np.cross(elbow-shoulder,wrist-elbow))); hinge=np.cross(up,fore); straight=np.linalg.norm(hinge,axis=1); hinge[straight<.12]=np.nan
        for c in range(3): ok=~np.isnan(hinge[:,c]); hinge[:,c]=np.interp(np.arange(n),np.flatnonzero(ok),hinge[ok,c])
        hinge=quiet(hinge,3); hinge=unit(hinge-up*dot(hinge,up)); hold=R.from_matrix(frame(up,hinge)@rest.T); f0=unit(wrist-elbow); way=hold.inv().apply(fore); turnto=[R.align_vectors(w[None],f0[None])[0].as_quat() for w in way]; held=hold*R.from_quat(turnto)
        way,back=held.apply(unit(HAND[s,0])),held.apply(unit(HAND[s,1])); back=R.from_rotvec(fore*(-k*np.radians(28))).apply(back); late=np.concatenate([np.repeat(way[:1],4,0),way[:-4]]); way=unit(quiet(way+.9*(late-way),2)); back=quiet(back,3)
        arms.append(np.c_[W*[k,1,1],way*[k,1,1],back*[k,1,1],swing])
    row=np.c_[at,quiet(hips,2),quiet(chest,2),quiet(head,3),feet[0],feet[1],arms[0],arms[1]]
    when=np.linspace(pad,pad+b-a,int((b-a)/60*RATE)+1); row=np.stack([np.interp(when,np.arange(n),c) for c in row.T],1); low,span=row.min(0),np.maximum(np.ptp(row,axis=0),1e-6)
    # As fine as a tenth of a millimetre, or a thousandth of a turn.
    fine=np.maximum(span/65535,np.where(np.abs(row).max(0)>9,.02,.002)); q=np.round((row-low)/fine).astype(int); raw=pack.rows(q)
    head=dict(low=np.round(low,4).tolist(),fine=np.round(fine,6).tolist(),beats=BEATS,arrays=dict(rows=dict(at=0,count=len(q),stride=q.shape[1],shift=0))); b_=json.dumps(head,separators=(',',':')).encode(); z=gzip.compress(struct.pack('<I',len(b_))+b_+raw,9,mtime=0)
    open(HERE+'/../../../src/assets/men/dance.bin.gz','wb').write(z); print(q.shape,len(z),'at',np.ptp(row[:,:3],axis=0).round(1),'high',row[:,1].min().round(1),row[:,1].max().round(1))
    for name,c in (('hips',slice(3,6)),('chest',slice(6,9)),('head',slice(9,12)),('left foot',slice(12,18)),('right foot',slice(18,24)),('left arm',slice(24,34)),('right arm',slice(34,44))): print(name,row[:,c].min(0).round(2),row[:,c].max(0).round(2))
main()
