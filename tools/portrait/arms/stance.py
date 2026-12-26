# How the person stands. The body the clothes were cut on stood behind its head with the shoulders drawn up; in the
# photographs the chest is under the chin and the shoulders are lower. So all of it is moved, and none of it is made
# larger: forward by FWD from the hips up, the shoulders and all that hangs from them down by DOWN. Nothing above the
# edge of the head's own skin moves, and that is where the neck begins to.
import numpy as np
FWD,DOWN=2.5,1.8
def ease(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def stance(P,arm):
    """arm: how much each corner goes with the upper arm, 0 to 1."""
    x,y,z=np.asarray(P,float).T; out=ease(0,1,np.clip(arm,0,1)); top=-14.2-.3*np.clip(z,-6.1,3.2)
    below=ease(0,9,top-y); f=FWD*below*np.maximum(ease(-80,-32,y),out); d=DOWN*below*np.maximum(ease(5,15,np.hypot(x,z+2.5))*ease(-62,-26,y),out)
    return np.c_[x,y-d,z+f]
def facing(P,F,one):
    n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); s=np.zeros((one.max()+1,3))
    for k in range(3): np.add.at(s,one[F[:,k]],n)
    s=s[one]; return s/np.maximum(np.linalg.norm(s,axis=1,keepdims=True),1e-12)
def turned(N,P,Q,F):
    """The normals N, each turned as the cloth about it has been by going from P to Q."""
    one=np.unique(np.round(P,3),axis=0,return_inverse=True)[1].reshape(-1); a,b=facing(P,F,one),facing(Q,F,one); c=np.cross(a,b); w=1+(a*b).sum(1,keepdims=True); ok=w[:,0]>.5
    out=N.copy(); r=N+np.cross(c,N)+np.cross(c,np.cross(c,N))/np.maximum(w,.5); out[ok]=r[ok]; return out/np.linalg.norm(out,axis=1,keepdims=True)
def cuffs(c): return [round(c[0]-DOWN-c[2]*FWD,2),c[1],c[2]]
if __name__=='__main__':
    J=np.array([[2.296,-17.57,-2.02],[18.547,-22.096,-2.373],[22.815,-47.203,-3.88],[24.597,-72.658,2.739],[24.372,-83.895,4.537],[20.854,-92.752,5.814],[-2.296,-17.57,-2.02],[-18.547,-22.096,-2.373],[-22.821,-47.236,-3.127],[-24.574,-72.288,4.889],[-24.349,-83.525,6.687],[-20.831,-92.381,7.964]]); print(stance(J,np.array([0,1,1,1,1,1]*2)).round(3).tolist())
