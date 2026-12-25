# What the mouth does when it talks (faces.py has the expressions): the jaw down, the lips forward and round, drawn wide, shut on each other, the lower one under the teeth, and both apart with the teeth together. A file of its own, for it is asked for when a conversation begins.
import json, struct, gzip, sys
import numpy as np
import faces as f, pack
from living import hang
SAYS={'jaw':{'jawOpen':.6,'mouthLowerDown':.5,'mouthUpperUp':.14},
 'round':{'mouthPucker':1.05,'mouthFunnel':.4},
 'wide':{'mouthStretch':.42,'mouthSmile':.16,'mouthDimple':.12,'mouthLowerDown':.3,'mouthUpperUp':.16},
 'press':{'mouthPress':.42,'mouthRollLower':.24,'mouthRollUpper':.2},
 'bite':{'mouthRollLower':.62,'mouthUpperUp':.34,'jawOpen':.06},
 'part':{'mouthLowerDown':.42,'mouthUpperUp':.3,'mouthFunnel':.12}}
SAID={k:f.made(add=v) for k,v in SAYS.items()}
if __name__=='__main__':
    for k,X in SAID.items():  # as in faces.py: evened out at the corners, the hair of the skin with it
        X0=X.copy()
        for _ in range(30): X[:]=X*(1-f.kc)+f.kc*(f.AD@X)/f.dg
        X+=hang(np.where((np.arange(f.n_)<11248)[:,None],X-X0,0))*(np.arange(f.n_)>=11248)[:,None]*(np.arange(f.n_)<13294)[:,None]
    X=SAID['jaw']; X[f.TG,1]+=.2*f.smooth(4,9,f.G[f.TG,2])
    rest=f.open_(f.G); AO={k:f.open_(f.G+X) for k,X in SAID.items()}; far=1-.7*f.smooth(1.3,2.5,np.abs(f.G[:,0]))  # little light gets into the corners of a mouth that is hardly open
    for k in AO: AO[k][11248:]*=far[11248:]
    np.savez('w/said.npz',**SAID,**{'a_'+k:v for k,v in AO.items()})
    B=f.BUILT; MX=f.csr_matrix((B['md'],B['mi'],B['mp']),shape=(len(B['P']),11248)); LOOK=B['LOOK'][:,0]; a0=MX@rest[:11248]; STEP,TONE=.002,1/250
    U,inv=np.unique(f.MSH,return_inverse=True); U=U[pack.order(inv.reshape(-1,3),len(U))[1]]  # the corners of the mouth in the order faces.py wrote them
    head={'step':STEP,'tone':TONE,'arrays':{}}; blob=b''
    def table(name,a):
        global blob
        a=np.round(np.asarray(a)).astype(np.int64); head['arrays'][name]=dict(at=len(blob),count=len(a),stride=a.shape[1]); blob+=pack.rows(a)
    for k,X in SAID.items():
        d=MX@X[:11248]; d[np.abs(d).max(1)<STEP]=0; tone=np.clip(LOOK*(MX@AO[k][:11248]+.03)/(a0+.03),0,1)-LOOK; tone[~np.abs(d).any(1)]=0; table(k,np.c_[d/STEP,tone/TONE])
        table('in_'+k,np.c_[X[U]/STEP,np.clip(AO[k][U],0,1)**.7/TONE])
    h=json.dumps(head,separators=(',',':')).encode(); z=gzip.compress(struct.pack('<I',len(h))+h+blob,9,mtime=0); open('../../src/assets/men/speech.bin.gz','wb').write(z); print('packed',len(z)//1024,'KB')
