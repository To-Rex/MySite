# Which of the arm is shown, where it goes in the picture, and what is under each of the picture's points.
from show import *
from scipy.sparse import coo_matrix
W,H=2048,1152
PIECES={'back':(1.2*1262,2.0712,2.9428,6,6),'palm':(1.2*1262,2.4750,2.5740,706,6),'wrist':(1262,2.0785,2.2965,6,856),'arm':(.775*1190,3.1920,2.9720,1444,6)}  # points to a tile; the tile's u and v at the piece's top left corner, and where that goes
def piece(m,tile):
    """Which of the four pieces quads belong to, by the middle of each in the sculpt's own layout."""
    u,v=m[:,0],m[:,1]; return np.where(tile==3,3,np.where((v<2.30)&(u<2.52),2,np.where((u<np.where(v>2.5,2.555,2.53))&((v>2.43)|((u<2.40)&(v>2.38))),0,1)))
def place(U,tile):
    """Tiles of the sculpt -> points of the picture, from the top left."""
    k=piece(U.mean(1),tile); T=np.array(list(PIECES.values()))[k][:,None]; return np.stack([(U[...,0]-T[...,1])*T[...,0]+T[...,3],(T[...,2]-U[...,1])*T[...,0]+T[...,4]],-1)
def shown(lv,posed):
    """The quads of one arm as it is posed: corners, quads, the sculpt's own layout, the middle of each and its tile."""
    P,Q,U=posed[f'P{lv}'],posed[f'Q{lv}'],posed[f'U{lv}']; c=P[Q].mean(1); t=np.floor(U.mean(1)).astype(int); return P,Q,U,c,t
