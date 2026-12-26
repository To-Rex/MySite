# How the person stands. The body the clothes were cut on stood behind its head with the shoulders drawn up; in the
# photographs the chest is under the chin and the shoulders are lower. So all of it is moved, and seen from in
# front none of it is made larger: forward by FWD from the hips up, the shoulders and all that hangs from them down by
# DOWN. Nothing above the edge of the head's own skin moves, and that is where the neck begins to.
# The back is the exception. Brought forward with the chest it was flat, the shoulder blades 3 cm before the seat, and it
# had been too flat before. On the sculpt cut.py takes the arms from, at 175 cm, they are as far back as the seat and
# 5 cm behind the small of the back, with a furrow of 2 cm along the spine. BACK brings the blades there; `lie` measures
# how much of the two hollows is too much for cloth, which is drawn across them. The front and the arms stay.
import numpy as np
FWD,DOWN,BACK=2.5,1.8,3.7; LEVELS=np.arange(-50.,-12,2)
def ease(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def lie(P,arm):
    """What an outfit's back has to be brought out by: along the spine at LEVELS, and at the small of the back."""
    k=np.asarray(arm)<.3; far=lambda P,x,y:P[(np.abs(P[:,0]-x)<1.5)&(np.abs(P[:,1]-y)<2),2].min(initial=0); beside=lambda P,y:(far(P,8,y)+far(P,-8,y))/2
    g=np.array([far(P[k],0,y)-beside(P[k],y)-.5 for y in LEVELS]).clip(0,1.6); g[[0,-1]]=0
    for _ in range(2): g[1:-1]=(g[:-2]+2*g[1:-1]+g[2:])/4
    Q=stance(P[k],arm[k]); return g,float(np.clip(beside(Q,-51)-(beside(Q,-28)+beside(Q,-68))/2-2.6,0,4.5))
def stance(P,arm,back=(0*LEVELS,0)):
    """arm: how much each corner goes with the upper arm, 0 to 1; back: what `lie` says of the outfit it is of."""
    x,y,z=np.asarray(P,float).T; out=ease(0,1,np.clip(arm,0,1)); top=-14.2-.3*np.clip(z,-6.1,3.2)
    below=ease(0,9,top-y); f=FWD*below*np.maximum(ease(-80,-32,y),out); d=DOWN*below*np.maximum(ease(5,15,np.hypot(x,z+2.5))*ease(-62,-26,y),out)
    b=BACK*ease(0,10,top-y)*ease(-50,-24,y)+back[1]*ease(-68,-54,y)*ease(-36,-50,y)
    b=(b*ease(18,10,np.abs(x))+np.interp(y,LEVELS,back[0])*ease(7.5,0,np.abs(x)))*ease(2,-8,z)*(1-out)
    return np.c_[x,y-d,z+f-b]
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
