# Where the camera stood for each of the later photographs, by the face's points on the head there is.
from bake import *
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Ro
lm2={int(k):np.array(v) for k,v in json.load(open('w/lm2.json')).items()}
FO={v:3494. for v in range(8,23)}; FO[23]=2679.
def pnp(q,c,f,r0,w=None,free_f=False):
    w=np.ones(len(q)) if w is None else w
    def res(p): Y=q@Ro.from_rotvec(p[:3]).as_matrix().T+p[3:6]; z=-Y[:,2]; ff=f*(1+p[6]) if free_f else f; return np.concatenate([((np.stack([W/2+ff*Y[:,0]/z,H/2-ff*Y[:,1]/z],-1)-c)*w[:,None]).ravel(),[p[6]*500] if free_f else []])
    best=None
    for r in r0:
        s=least_squares(res,[*r,0,0,-45]+([0.] if free_f else []),loss='soft_l1',f_scale=6,x_scale=[.05]*3+[1]*3+([.02] if free_f else []))
        if best is None or s.cost<best.cost: best=s
    p=best.x; e=np.linalg.norm(res(p)[:2*len(q)].reshape(-1,2)/w[:,None],axis=1); return np.r_[p[:6],f*(1+(p[6] if free_f else 0))],e
if __name__=='__main__':
    out={}
    starts=[Ro.from_euler('xyz',a).as_rotvec() for a in ((0,0,0),(.6,0,0),(-.6,0,0),(0,.9,0),(0,-.9,0),(0,1.4,0),(0,-1.4,0))]; turned=[(Ro.from_euler('z',s_*np.pi/2)*Ro.from_rotvec(r)).as_rotvec() for r in starts for s_ in (1,-1)]
    for v,m in lm2.items():
        w=np.r_[np.full(17,.05),np.full(10,.4),np.full(9,1.),np.full(12,.5),np.full(20,.5)]; q=XV[3][L68]; c=m[MP68]
        for ff in (False,True):
            p,e=pnp(q,c,FO[v],turned if v==23 else starts,w,ff); print(v,'focal free' if ff else 'focal set ',p.round(2),'err nose',e[27:36].mean().round(1),'eyes',e[36:48].mean().round(1),'mouth',e[48:].mean().round(1),'cm away',np.linalg.norm(p[3:6]).round(1))
            if not ff: out[v]=p
    np.savez('w/pose2.npz',**{f'p{v}':p for v,p in out.items()})
