# Centre lines of the fingers: rings of equal distance over the skin from each finger's tip.
from show import *
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
z=np.load('src.npz'); P=z['P2']; Q=z['Q2']; F=tri(Q)
E=np.concatenate([Q[:,[i,(i+1)%4]] for i in range(4)]+[Q[:,[0,2]],Q[:,[1,3]]]); G=coo_matrix((np.linalg.norm(P[E[:,0]]-P[E[:,1]],axis=1),(E[:,0],E[:,1])),shape=(len(P),)*2).tocsr()
# the far ends of the hand: places with nothing further from the wrist round them
w=np.argmin(np.linalg.norm(P-[37.5,87,6],axis=1)); d=dijkstra(G,directed=False,indices=w)
hand=np.flatnonzero(P[:,1]<88); tips=[]
o=hand[np.argsort(-d[hand])]
for i in o:
    if all(np.linalg.norm(P[i]-P[j])>1.6 for j in tips) and d[i]>=d[np.linalg.norm(P-P[i],axis=1)<1.6].max()-1e-9: tips.append(i)
    if len(tips)==5: break
tips=sorted(tips,key=lambda i:-P[i][2]); print([P[i].round(1).tolist() for i in tips])
D=dijkstra(G,directed=False,indices=tips); out={}
for n,i,dd in zip(('thumb','index','middle','ring','little'),tips,D):
    line=[]
    for s in np.arange(.6,7.2,.4):
        r=(abs(dd-s)<.12); 
        if r.sum()<8: continue
        line.append(P[r].mean(0))
    out[n]=np.array(line)
np.savez('lines.npz',tips=P[tips],**out)
