# What the face does when it talks (faces.py has the expressions of the photographs), put together from the model's shapes. A file of its own, for it is asked for when a conversation begins.
import json, struct, gzip, sys
import numpy as np
import faces as f, pack
from living import hang
# ---- the mouth: the jaw down, the lips drawn in and round, forward and apart, drawn wide, shut on each other, the lower one under the teeth, both apart with the teeth together, both shut although the jaw is down, and the tip of the tongue up behind the teeth.
# Nobody's mouth does quite the same on the left as on the right
JAW={'jawOpen':.6,'mouthLowerDown_L':.45,'mouthLowerDown_R':.38,'mouthUpperUp':.1,'mouthStretch':.08}
SAYS={'jaw':JAW,
 'round':{'mouthPucker':1.,'mouthFunnel':.3},
 'flare':{'mouthFunnel':.9,'mouthPucker':.35},
 'wide':{'mouthStretch_L':.44,'mouthStretch_R':.38,'mouthSmile_L':.2,'mouthSmile_R':.14,'mouthDimple':.12,'mouthLowerDown':.3,'mouthUpperUp_L':.2,'mouthUpperUp_R':.14,'cheekSquint':.06},
 'press':{'mouthPress_L':.45,'mouthPress_R':.38,'mouthRollLower':.24,'mouthRollUpper':.2,'cheekPuff':.05},
 'bite':{'mouthRollLower':.62,'mouthUpperUp':.34,'jawOpen':.06},
 'part':{'mouthLowerDown_L':.46,'mouthLowerDown_R':.38,'mouthUpperUp_L':.32,'mouthUpperUp_R':.26,'mouthFunnel':.12},
 'seal':{'mouthClose':.6,**{k:-v for k,v in JAW.items() if k!='jawOpen'}},
 'tip':{}}
# ---- and what goes with the words: each brow up, the middle of both, both down, the eyes narrowed by the cheeks, the wings of the nose, the eyes wide, a smile to each side, and the corners of the mouth down over the chin
MIEN={'browL':{'browOuterUp_L':.9,'browInnerUp_L':.45},'browR':{'browOuterUp_R':.9,'browInnerUp_R':.45},'inner':{'browInnerUp':.8,'browDown':.1},'frown':{'browDown':.75,'noseSneer':.06},
 'squint':{'eyeSquint':.5,'cheekSquint':.6},'nose':{'noseSneer':.5},'stare':{'eyeWide':.5},
 'smileL':{'mouthSmile_L':.55,'mouthDimple_L':.2,'mouthUpperUp_L':.08},'smileR':{'mouthSmile_R':.55,'mouthDimple_R':.2,'mouthUpperUp_R':.08},'down':{'mouthFrown':.5,'mouthShrugLower':.45}}
MOUTHY=[*SAYS,'smileL','smileR','down']; DONE={k:f.made(add=v) for k,v in {**SAYS,**MIEN}.items()}
if __name__=='__main__':
    head_=np.arange(f.n_)<11248
    for k,X in DONE.items():
        if k in MOUTHY:  # as in faces.py: evened out at the corners, the hair of the skin with it
            X0=X.copy()
            for _ in range(30): X[:]=X*(1-f.kc)+f.kc*(f.AD@X)/f.dg
            X+=hang(np.where(head_[:,None],X-X0,0))*(np.arange(f.n_)>=11248)[:,None]*(np.arange(f.n_)<13294)[:,None]
        else:  # the lips are the mouth's own business
            X[:9409]*=f.smooth(.7,2.4,f.cKDTree(f.lipline).query(f.G[:9409])[0])[:,None]; X[9409:]=0
    for k in ('squint','stare'):  # the lids stay outside the ball
        X=DONE[k]
        for e in f.eyes: c=np.array(e['center']); r0=np.linalg.norm(f.G[:9409]-c,axis=1); m=(r0<1.95)&(f.G[:9409,2]>c[2]); v=f.G[:9409][m]+X[:9409][m]-c; r=np.linalg.norm(v,axis=1); want=np.maximum(r,np.minimum(r0[m],1.535)); X[:9409][m]+=v*(want/r-1)[:,None]
    # the tongue lies on the floor of an open mouth; its tip goes from there to behind the edge of the upper teeth, bent up from the middle on
    T=f.G[f.TG]; front=f.smooth(4,9,T[:,2]); DONE['jaw'][f.TG,1]+=.2*front
    half=.4*DONE['jaw']+.4*DONE['part']; up=f.G[17039:21451]; up=up[np.linalg.norm(f.D[f.NM.index('jawOpen')][17039:21451],axis=1)<.05]; edge=up[np.abs(up[:,0])<.8]; edge=edge[edge[:,1]<edge[:,1].min()+.12].mean(0)
    at=T+half[f.TG]; tip=at[T[:,2]>T[:,2].max()-.5]; go=np.array([0,edge[1]+.25-tip[:,1].max(),edge[2]-.35-tip[:,2].max()]); DONE['tip'][f.TG]=f.smooth(4.5,8.6,T[:,2])[:,None]*go; print('teeth',edge.round(2),'the tip goes',go.round(2))
    far=1-.7*f.smooth(1.3,2.5,np.abs(f.G[:,0]))  # little light gets into the corners of a mouth that is hardly open
    def sky(X): a=f.open_(f.G+X); a[11248:]*=far[11248:]; return a
    rest=f.open_(f.G); on={'seal':DONE['jaw'],'tip':half}; AO={k:sky(X+on.get(k,0)) for k,X in DONE.items()}; WAS={k:sky(X) for k,X in on.items()}
    np.savez('w/said.npz',**DONE,**{'a_'+k:v for k,v in AO.items()})
    B=f.BUILT; MX=f.csr_matrix((B['md'],B['mi'],B['mp']),shape=(len(B['P']),11248)); LOOK=B['LOOK'][:,0]; a0=MX@rest[:11248]; STEP,TONE=.002,1/250
    U,inv=np.unique(f.MSH,return_inverse=True); U=U[pack.order(inv.reshape(-1,3),len(U))[1]]  # the corners of the mouth in the order faces.py wrote them
    head={'step':STEP,'tone':TONE,'arrays':{}}; blob=b''
    def table(name,a):
        global blob
        a=np.round(np.asarray(a)).astype(np.int64); head['arrays'][name]=dict(at=len(blob),count=len(a),stride=a.shape[1]); blob+=pack.rows(a)
    lit=lambda a:np.clip(LOOK*(MX@a[:11248]+.03)/(a0+.03),0,1); within=lambda a:np.clip(a[U],0,1)**.7
    for k,X in DONE.items():
        d=MX@X[:11248]; d[np.abs(d).max(1)<STEP*(1 if k in SAYS else 2)]=0; tone=lit(AO[k])-(lit(WAS[k]) if k in WAS else LOOK); tone[~np.abs(d).any(1)]=0; table(k,np.c_[d/STEP,tone/TONE])
        if k in MOUTHY: table('in_'+k,np.c_[X[U]/STEP,(within(AO[k])-(within(WAS[k]) if k in WAS else 0))/TONE])
    h=json.dumps(head,separators=(',',':')).encode(); z=gzip.compress(struct.pack('<I',len(h))+h+blob,9,mtime=0); open('../../src/assets/men/speech.bin.gz' if len(sys.argv)<2 else sys.argv[1],'wb').write(z); print('packed',len(z)//1024,'KB')
