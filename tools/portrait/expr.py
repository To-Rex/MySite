# The expression shapes of the ICT model, laid on this head: how its mouth sits, how large it is, and every shape as steps from its face at rest.
import numpy as np, json, os, glob
from base import *
from scipy.spatial.transform import Rotation as Ro
if not os.path.exists('w/expr.npz'):
    V=lambda n:np.array([q.split()[1:4] for q in open(f'dl/ict/{n}.obj') if q.startswith('v ')],float); mats=[]; m=None
    for q in open('dl/ict/generic_neutral_mesh.obj'):
        if q.startswith('usemtl'): m=q.split()[1]
        elif q.startswith('f '): mats.append(m)
    N0=V('generic_neutral_mesh'); np.savez_compressed('w/expr.npz',**{n:(V(n)-N0).astype(np.float32) for n in sorted(os.path.basename(f)[:-4] for f in glob.glob('dl/ict/*.obj')) if n!='generic_neutral_mesh' and not n.startswith('identity')},mats=np.array(mats))
Z_=np.load('w/expr.npz'); NAMES=[n for n in Z_.files if n!='mats' and not n.startswith('identity')]; MATS=Z_['mats']; HERE=np.load('w/head.npz')['X'].astype(float)
def similar(A,C,w=None):
    """Scale, turn and shift that lay A on C."""
    w=np.ones(len(A)) if w is None else w; w=w/w.sum(); a,c=(A*w[:,None]).sum(0),(C*w[:,None]).sum(0); U,S,Vt=np.linalg.svd(((C-c)*w[:,None]).T@(A-a)); D=np.diag([1,1,np.sign(np.linalg.det(U@Vt))]); R=U@D@Vt; s=np.trace(np.diag(S)@D)/((A-a)**2*w[:,None]).sum(); return s,R,c-s*R@a
i=np.unique(F4[FACE][F4[FACE]>=0]); mc=B[[L68[48],L68[54]]].mean(0); near=np.exp(-((B[i]-mc)**2).sum(1)/(2*3.**2)); s,R,t=similar(B[i],HERE[i],near)
