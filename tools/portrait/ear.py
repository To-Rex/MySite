# How far a place stands off the skull it is on: an ear is what does.
import numpy as np
sm=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
terms=lambda y,z:np.stack([np.ones_like(y),y,z,y*y,y*z,z*z,y**3,y*y*z,y*z*z,z**3],-1)
def make(X,N,ids):
    fit={}
    for s in (1,-1):
        q=X[ids]; n=N[ids]; k=(q[:,0]*s>4)&(q[:,1]>-6)&(q[:,1]<10.5)&(q[:,2]>-7.5)&(q[:,2]<6)&(n[:,0]*s>.35)&~((q[:,1]>-3.2)&(q[:,1]<6.4)&(q[:,2]>-4.2)&(q[:,2]<2.6))
        c,res,_,_=np.linalg.lstsq(terms(q[k,1],q[k,2]),q[k,0]*s,rcond=None); fit[s]=c; print('skull side',s,k.sum(),'fits within',np.abs(terms(q[k,1],q[k,2])@c-q[k,0]*s).mean().round(3))
    def earness(q):
        y,z=q[...,1],q[...,2]; box=(y>-3.4)&(y<6.8)&(z>-4.6)&(z<2.8); T=terms(y,z); off=np.where(q[...,0]>0,q[...,0]-T@fit[1],-q[...,0]-T@fit[-1]); return sm(.2,.5,off)*box
    return earness
