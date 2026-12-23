# Standing at ease: the bones of the CC0 rig turned one by one, the skin after them.
from body import *
from scipy.spatial.transform import Rotation as Ro
V=V+np.array([0,4.0-joint(V,'eye.L____head')[1],-4.0]); NB=len(V)
BN=RIG['bones']; order=[];
def add(b):
    if b in order: return
    p=BN[b]['parent'];
    if p: add(p)
    order.append(b)
for b in BN: add(b)
H={b:joint(V,BN[b]['head']) for b in BN}; T={b:joint(V,BN[b]['tail']) for b in BN}; ix={b:i for i,b in enumerate(order)}
WM=np.zeros((NB,len(order)),np.float32)
for b,ws in W.items():
    for v,w in ws: WM[v,ix[b]]+=w
s=WM.sum(1);
none=s<1e-6
if none.any():
    from scipy.spatial import cKDTree
    ok=np.where(~none)[0]; WM[none]=WM[ok[cKDTree(V[ok]).query(V[none])[1]]]; s=WM.sum(1)
WM/=s[:,None]
def pose(turns):
    """turns: bone -> rotation about its own head, in the world's axes, on top of its parent's."""
    R={};P_={}
    for b in order:
        p=BN[b]['parent']; Rp=R[p] if p else Ro.identity(); r=turns.get(b);
        P_[b]=(P_[p]+Rp.apply(H[b]-H[p])) if p else H[b]; R[b]=r(Rp,b)*Rp if callable(r) else r*Rp if r is not None else Rp
    return R,P_
def to(direction,twist=0,end=None):
    """Turned so that the bone (or the stretch to `end`) points that way."""
    d=np.array(direction,float); d/=np.linalg.norm(d)
    def f(Rp,b):
        a=Rp.apply((H[end] if end else T[b])-H[b]); a/=np.linalg.norm(a); ax=np.cross(a,d); n=np.linalg.norm(ax); r=Ro.from_rotvec(ax/n*np.arctan2(n,a@d)) if n>1e-9 else Ro.identity(); return Ro.from_rotvec(d*np.radians(twist))*r
    return f
def skin(X,WX,R,P_):
    out=np.zeros_like(X)
    for b in order:
        w=WX[:,ix[b]]; m=w>1e-6
        if m.any(): out[m]+=w[m,None]*(R[b].apply(X[m]-H[b])+P_[b])
    return out
def sided(side): return 1 if side=='L' else -1
def ease():
    t={}
    for s in 'LR':
        k=sided(s); t[f'clavicle.{s}']=Ro.from_euler('z',-k*5,degrees=True)
        t[f'upperarm01.{s}']=to((k*.17,-1,-.06 if s=='L' else -.03),k*-10,f'lowerarm01.{s}'); t[f'lowerarm01.{s}']=to((k*.07,-1,.26 if s=='L' else .32),k*18,f'wrist.{s}'); t[f'wrist.{s}']=to((k*-.02,-1,.16),k*28,f'finger3-1.{s}')
        for f in range(2,6):
            for j,(x,z) in enumerate(((.10,1.),(.36,.8),(.55,.6))): t[f'finger{f}-{j+1}.{s}']=to((-k*(x+.05*(f-2)*(1+j)),-1,z*(.24,.15,.07,.0)[f-2]+.02))
        for j,d in enumerate(((-.42,-.80,.46),(-.30,-.95,.26),(-.34,-1,.12))): t[f'finger1-{j+1}.{s}']=to((k*d[0],d[1],d[2]))
        t[f'upperleg01.{s}']=to((k*(.045 if s=='L' else .035),-1,.03 if s=='L' else -.01),k*0,f'lowerleg01.{s}'); t[f'lowerleg01.{s}']=to((k*.03,-1,-.055),0,f'foot.{s}')
        t[f'foot.{s}']=to((k*.30 if s=='R' else k*.2,-.42,1.),0,f'toe1-1.{s}')
    return t
R_,P_=pose(ease()); X=skin(V,WM,R_,P_); FLOOR=X[body,1].min()
if __name__=='__main__':
    print([b for b in order if 'toe1' in b or 'finger3' in b or 'finger1' in b]); print('floor',FLOOR,'was',V[body,1].min()); np.savez('out_pose.npz',V=X,F=BODY); print({b:P_[b].round(1).tolist() for b in ('upperarm01.L','lowerarm01.L','wrist.L','finger3-1.L','upperleg01.L','lowerleg01.L','foot.L')})
