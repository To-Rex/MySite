# The Andijon polka and the lazgi, as two dancers danced them, for the person of /men. -> src/assets/men/dance/{polka,lazgi}.bin.gz
# usage: folk.py <dir>   (what measure.py and sound.py wrote there)
# Taken from two films that their makers gave to everybody (CC BY, public/men-licence.txt): only how the joints turn. Both are cut
# into phrases, on the beat of the film; here the phrases follow one another on the beat of the recording that is played to them.
import sys,numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d as soft,median_filter
from scipy.spatial.transform import Rotation as R
from body import HERE,WAIST,HIP,KNEE,ANKLE,unit,dot,yxz,quiet,near,told,packed,say
DIR=sys.argv[1]
SWAP=[0,4,5,6,1,2,3,8,7,10,9]+[k+1 if k%2 else k-1 for k in range(11,33)]
from phrases import FILM,DANCES
BACK,THIGH,SHIN=7,8,21; JOIN=1.1 # beats from one phrase to the next
Ry=lambda a:R.from_rotvec(np.outer(a,[0,1,0]))
smooth=lambda u:np.clip(u,0,1)**2*(3-2*np.clip(u,0,1))
class Take:
    def __init__(self,name,film):
        d=np.load(f'{DIR}/{name}.npz'); w=d['world'].copy(); self.t=d['t']; self.beats=np.load(f'{DIR}/bt-{film}.npy'); fps=float(d['fps']); n=len(w); seen=np.clip(np.nan_to_num(w[...,3]),.02,1); X=w[...,:3]*[1,-1,-1]
        lost=np.isnan(X[:,0,0]); seen[lost]=.001
        for j in range(33):
            for c in range(3): X[:,j,c]=np.interp(np.arange(n),np.flatnonzero(~lost),X[~lost,j,c])
        # Seen from behind or in a whirl, left may have been taken for right: it is whatever goes on from the moment before.
        yaw=self.faces(X); went=0.
        for i in range(1,n):
            turn=(yaw[i]-yaw[i-1]-went+np.pi)%(2*np.pi)-np.pi
            if abs(turn)>np.pi/2: X[i:i+1]=X[i:i+1][:,SWAP]; seen[i]=seen[i,SWAP]; yaw[i]=self.faces(X[i:i+1])[0]; turn=(yaw[i]-yaw[i-1]-went+np.pi)%(2*np.pi)-np.pi
            went=np.clip(.6*(went+turn),-.8,.8)
        # What jumps for one picture and back was not seen; what is hardly seen goes by its neighbours.
        M=median_filter(X,(5,1,1)); off=np.linalg.norm(X-M,axis=-1); seen=seen*np.where(off>.12,.05,1); s=1.05*fps/30; self.X=soft(X*seen[...,None],s,axis=0)/soft(seen,s,axis=0)[...,None]
        # One camera sees badly how far away anything is, and always errs alike: as if shins, thighs and back leaned to it. So much is taken off each.
        X=self.X; up=lambda v,deg:R.from_euler('x',-deg,degrees=True).apply(v.reshape(-1,3)).reshape(v.shape); hips=X[:,[23,24]].mean(1)[:,None]; Y=X.copy(); Y[:,:23]=hips+up(X[:,:23]-hips,BACK)
        for s_ in (0,1): h,k,l=23+s_,25+s_,[27+s_,29+s_,31+s_]; Y[:,k]=X[:,h]+up(X[:,k]-X[:,h],THIGH); Y[:,l]=Y[:,[k]]+up(X[:,l]-X[:,[k]],SHIN)
        lean=np.degrees(np.arctan2(*np.median(unit(Y[:,[23,24]].mean(1)-Y[:,[27,28]].mean(1)),0)[[2,1]])); self.X=Y; self.line=CubicSpline(self.t,Y); print(name,'lost',int(lost.sum()),'leans on the whole by',lean.round(1),'degrees')
        # How high the lower foot is over where it was a moment ago and will be: a hop, seen in the picture with the camera held still.
        self.hop=CubicSpline(self.t,self.hops(d,lost,fps))
    @staticmethod
    def faces(X):
        x=unit(X[:,23]-X[:,24])+unit(X[:,11]-X[:,12]); return np.arctan2(-x[:,2],x[:,0])
    def hops(self,d,lost,fps):
        cam,img=d['cam'],d['image'].copy(); n=len(cam); A=np.eye(3); y=np.zeros(n); tall=np.zeros(n)
        for i in range(n):
            g,tx,ty,s=cam[i]; r=g-(cam[i-1][0] if i else 0); A=np.array([[s*np.cos(r),-s*np.sin(r),tx],[s*np.sin(r),s*np.cos(r),ty],[0,0,1]])@A; back=np.linalg.inv(A); k=np.hypot(*back[:2,0]); feet=np.c_[img[i,27:33,:2],np.ones(6)]@back.T; y[i]=np.nanmax(feet[:,1]) if not lost[i] else np.nan; tall[i]=np.linalg.norm(np.diff(img[i][[23,25],:2],axis=0))*k+np.linalg.norm(np.diff(img[i][[25,27],:2],axis=0))*k if not lost[i] else np.nan
        ok=~np.isnan(y); y=np.interp(np.arange(n),np.flatnonzero(ok),y[ok]); cm=82/np.nanpercentile(tall,85); y=soft(y,.8); far=int(.28*fps); ground=soft(np.array([y[max(0,i-far):i+far+1].max() for i in range(n)]),far/2); return np.clip((ground-y)*cm-2.5,0,8)
    def at(self,when,mirror,turned):
        """All that is told of somebody at those moments, but for which way he looks; and that."""
        X=self.line(when); hop=np.clip(self.hop(when),0,8)
        if mirror: X=X[:,SWAP]*[-1,1,1]
        psi=quiet(np.unwrap(self.faces(X)),2)+np.radians(turned)*(-1 if mirror else 1); face=Ry(-psi+np.radians(turned)*(-1 if mirror else 1)); X=np.stack([face.apply(X[:,j]) for j in range(33)],1); v=lambda a,b:unit(X[:,b]-X[:,a])
        up=X[:,[11,12]].mean(1)-X[:,[23,24]].mean(1); fore=lambda s:(X[:,17+s]+X[:,19+s])/2-X[:,15+s]; f=dict(up=unit(up),hip=v(24,23),shoulder=v(12,11),ear=v(8,7),nose=unit(X[:,0]-X[:,[7,8]].mean(1)),hop=hop[:,None])
        for s in (0,1):
            across=X[:,19+s]-X[:,17+s]; f.update({f'thigh{s}':v(23+s,25+s),f'shin{s}':v(25+s,27+s),f'foot{s}':unit(X[:,31+s]-X[:,29+s]),f'arm{s}':v(11+s,13+s),f'fore{s}':v(13+s,15+s),f'hand{s}':unit(fore(s)),f'back{s}':unit(np.cross(across,fore(s)))*(1-2*s)})
        return f,psi
def dance(name,phrases,beats,rate):
    """`beats`: when each beat of the recording is; there is one phrase after another on them."""
    pad=30; takes={t:Take(t,FILM[t]) for t in sorted({p[0] for p in phrases})}; long=sum(p[2] for p in phrases); of=lambda b:np.interp(b,np.arange(len(beats)),beats)
    if long>len(beats)-1: raise SystemExit(f'{name}: {long} beats of dance to {len(beats)-1} of music')
    n=int(round((beats[long]-beats[0])*60)); sec=beats[0]+(np.arange(-pad,n+pad))/60; step=np.diff(beats).mean(); b=np.interp(sec,beats,np.arange(len(beats))); b=np.where(sec<beats[0],(sec-beats[0])/step,b)
    parts,weights,psis=[],[],[]; from_=0; turned_to=0.
    for k,(take,second,m,mirror,turned) in enumerate(phrases):
        T=takes[take]; first=np.abs(T.beats-second).argmin(); film_b=np.interp(b-from_,np.arange(-first,len(T.beats)-first),T.beats); film_b=np.clip(film_b,T.t[0],T.t[-1]); f,psi=T.at(film_b,mirror,turned)
        w=smooth((b-from_)/JOIN+.5 if k else np.ones(len(b)))*smooth((from_+m-b)/JOIN+.5 if k<len(phrases)-1 else np.ones(len(b)))
        i,j=np.searchsorted(b,from_),np.searchsorted(b,from_+m); psi=psi+2*np.pi*np.round((turned_to-psi[i])/2/np.pi); turned_to=psi[min(j,len(psi)-1)]; parts.append(f); weights.append(w); psis.append(psi); from_+=m
    W=np.array(weights); W/=W.sum(0); mix={key:sum(w[:,None]*p[key] for w,p in zip(W,parts)) for key in parts[0]}; psi=(W*np.array(psis)).sum(0); print(name,'phrases',[(p[0],round(float(T_.beats[np.abs(T_.beats-p[1]).argmin()]),2)) for p in phrases for T_ in [takes[p[0]]]],'turned at the end by',np.degrees(psi[-pad]).round(),'from',np.degrees(psi[pad]).round())
    turn=Ry(psi); u={key:turn.apply(unit(mix[key])) for key in mix if key!='hop'}; hop=quiet(mix['hop'][:,0],2)
    def frame(x,y): x=unit(x-y*dot(x,y)); return np.stack([x,y,np.cross(x,y)],-1)
    up=quiet(u['up'],2); T=R.from_matrix(frame(quiet(u['shoulder'],1.5),unit(up))); pelvis=R.from_matrix(frame(quiet(u['hip'],1.5),unit(.35*unit(up)+.65*np.array([0,1,0]))))
    ear=quiet(u['ear'],3); nose=quiet(u['nose'],3); H=R.from_matrix(np.stack([(x:=unit(ear)),np.cross(z:=unit(nose-x*dot(nose,x)),x),z],-1)); hips,chest,head=yxz(pelvis),yxz(T),yxz(T.inv()*H)
    zero=np.zeros(len(b)); hips[:,1]=near(hips[:,1],psi,pad); chest[:,1]=near(chest[:,1],hips[:,1],pad); head[:,1]=near(head[:,1],zero,pad); head[:,0]-=np.median(head[:,0])+.04; head=np.clip(head*[.8,.85,.7],[-.4,-.95,-.3],[.4,.95,.3])
    # Where he is: a foot that carries stays where it is, and the hips go over it; and he does not leave the place.
    thigh,shin=np.linalg.norm(KNEE-HIP),np.linalg.norm(ANKLE-KNEE); ankles=[pelvis.apply((HIP-WAIST)*[1-2*s,1,1])+u[f'thigh{s}']*thigh+u[f'shin{s}']*shin for s in (0,1)]; low=np.minimum(ankles[0][:,1],ankles[1][:,1]); share=np.exp(-np.stack([(a[:,1]-low)/2 for a in ankles])); share/=share.sum(0)
    went=np.cumsum(-sum(s[:,None]*np.gradient(quiet(a,1.5),axis=0) for s,a in zip(share,ankles))[:,[0,2]],0); went=went-soft(went,55,axis=0); went-=went[pad:-pad].mean(0); scale=(thigh+shin)/.785; go=np.stack([went[:,0],hop-low,went[:,1]],1)/scale
    P=[np.zeros((len(b),3)) for _ in range(22)]; P[3]=go
    for s in (0,1): P[4+s]=u[f'thigh{s}']; P[7+s]=P[4+s]+u[f'shin{s}']; P[18+s]=u[f'arm{s}']; P[20+s]=P[18+s]+u[f'fore{s}']
    row=told(P,T,pelvis,hips,chest,head,[quiet(u[f'foot{s}'],3) for s in (0,1)],pad,n,[(quiet(u[f'hand{s}'],2.5),quiet(u[f'back{s}'],3)) for s in (0,1)])
    at=np.interp(of(np.arange(long*rate+1)/rate),sec,np.arange(len(sec))); row=np.stack([np.interp(at,np.arange(len(sec)),c) for c in row.T],1); z=packed(row,long); print(name,row.shape,len(z),'hops',hop.max().round(1)); say(row); return row,z
if __name__=='__main__':
    for name,(phrases,rate) in DANCES.items():
        beats=np.load(f'{DIR}/{name}-beats.npy'); row,z=dance(name,phrases,beats,rate); np.save(f'{DIR}/{name}-row.npy',row); open(f'{HERE}/../../../src/assets/men/dance/{name}.bin.gz','wb').write(z)
