# The eyes of the first head, which are the ones that look like the person, set into the measured one: their shape here, their skin in atlas.py.
# w/eyes.npz has them: X, eyes, lashes and face, as the tools of commit 942fa1d made them.
import json, scipy.sparse as sp, scipy.sparse.linalg as sl
from bake import *; from free import path,l
RINGS=(l(36,37,38,39,40,41,36),l(42,43,44,45,46,47,42)); o_=np.load('w/eyes.npz'); d=dict(np.load('w/head.npz')); X=d['X'].astype(float).copy(); n=len(X); was=o_['X'].astype(float); old=json.loads(str(o_['eyes']))
f=tri(F4[FACE]).astype(int); E=np.unique(np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1),axis=0); A=sp.coo_matrix((np.ones(2*len(E)),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(n,n)).tocsr(); deg=np.asarray(A.sum(1)).ravel(); Lp=(sp.diags(deg)-A).tocsr(); K2=(Lp@Lp+.05*Lp).tocsr(); skin_=(np.arange(n)<9409)&(deg>0); eyes=[]; shifts=[]; lashes=o_['lashes'].astype(float)
for vs,e in zip(RINGS,old):
    far=cKDTree(was[path(vs)]).query(was)[0]; ring=skin_&(far>1.3)&(far<2.4); shifts.append(np.median(X[ring]-was[ring],0))
shifts=np.array(shifts); shifts[:,1]=shifts[:,1].mean()  # and as level as they were
for vs,e,t in zip(RINGS,old,shifts):
    far=cKDTree(was[path(vs)]).query(was)[0]; whole=skin_&(far<.7); free=skin_&(far>=.7)&(far<2.2); move=np.zeros((n,3)); move[whole]=(was+t-X)[whole]; fi=np.where(free)[0]; move[fi]=sl.splu(K2[fi][:,fi].tocsc()).solve(-(K2[fi]@move)); X+=move
    lashes[np.sign(lashes[:,0,0])==np.sign(e['center'][0])]+=t
    print('set by',t.round(2),'moved mm: the eye',(np.linalg.norm(move[whole],axis=1).max()*10).round(1),'round it',(np.linalg.norm(move[fi],axis=1).max()*10).round(1)); eyes.append(dict(center=(np.array(e['center'])+t).round(4).tolist(),gaze=e['gaze'],upper=X[path(vs[:4])].round(3).tolist(),lower=X[path(vs[3:])].round(3).tolist()))
d['X']=X.astype(d['X'].dtype); d['eyes']=np.array(json.dumps(eyes)); d['lashes']=lashes.astype(np.float32); d.pop('ball',None); np.savez('w/head.npz',**d)
