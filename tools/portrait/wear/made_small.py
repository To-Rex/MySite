# What some garments were modelled a little wrong in, put right once they are on: fronts that lie in each other, buttons sunk in the cloth, cuffs that stand off the wrist.
from dress import *
isle=lambda q,*boxes:cut_from(q['T'],q['FT3'],boxes)
def strewn(X,F,cell=.35):
    a=np.linalg.norm(np.cross(X[F[:,1]]-X[F[:,0]],X[F[:,2]]-X[F[:,0]]),axis=1)/2; q=np.repeat(np.arange(len(F)),np.maximum(3,np.ceil(a/cell**2)).astype(int)); g=np.random.default_rng(5); r=np.sqrt(g.random(len(q))); s=g.random(len(q)); return X[F[q,0]]*(1-r)[:,None]+X[F[q,1]]*(r*(1-s))[:,None]+X[F[q,2]]*(r*s)[:,None]
def above(q,high,low,by=.3,wide=1.8):
    """In front, one lies on the other: it comes forward as far as it has to."""
    X=q['X']; S_=strewn(X,q['F3'][low]); S_=S_[S_[:,2]>0]; m=np.setdiff1d(np.unique(q['F3'][high]),np.unique(q['F3'][low])); m=m[X[m,2]>0]; d,i=cKDTree(S_[:,:2]).query(X[m,:2],k=24,distance_upper_bound=wide); on=np.isfinite(d); z=np.where(on,S_[np.where(on,i,0),2],-99).max(1); X[m,2]=np.maximum(X[m,2],z+by)
def seated(q,buttons,cloth,out=.02):
    """Buttons lie flat on the cloth, each as a whole: turned to face as it does, and none of it under."""
    X=q['X']; S_=strewn(X,q['F3'][cloth],.2); c=parts(q)
    for k in np.unique(c[np.unique(q['F3'][buttons])]):
        m=np.where(c==k)[0]
        if len(m)<4: continue
        o=X[m].mean(0); d=o*[1,0,1]-[0,0,-2] if abs(o[0])<19 else o*[1,0,.6]-[np.sign(o[0])*21.5,0,0]; d/=np.linalg.norm(d); r=S_-o; h=r@d; near=np.linalg.norm(r-h[:,None]*d,axis=1)<1.; s=S_[near&(h>h[near&(np.abs(h)<4)].max()-.5)&(np.abs(h)<4)]
        a=s.mean(0); n=np.linalg.svd(s-a)[2][2]; b=np.linalg.svd(X[m]-o)[2][2]; n*=np.sign(n@d) or 1; b*=np.sign(b@n) or 1; v=np.cross(b,n); w=b@n; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); p=(X[m]-o)@(np.eye(3)+K+K@K/(1+w)).T; X[m]=p+o+n*((a-o)@n-(p@n).min()+out)
def cuffed(q,sleeve,wide,rise=7.):
    """The last of a sleeve closes round the wrist."""
    X=q['X']; m=np.unique(q['F3'][sleeve])
    for side in (-1,1):
        a=m[X[m,0]*side>0]; wrist=X_BODY[(X_BODY[:,0]*side>12)&ARMS]; hem=np.percentile(X[a,1],2)
        for i in a:
            y=X[i,1]
            if y>hem+rise: continue
            b=wrist[np.abs(wrist[:,1]-max(y,wrist[:,1].min()+2))<1.2]
            c=(b.min(0)+b.max(0))/2; half=(b.max(0)-b.min(0))[[0,2]]/2; d=(X[i]-c)[[0,2]]; u=np.linalg.norm(d/(half+wide)); k=smooth(hem+rise,hem+rise*.35,y)
            if u>1: X[i,[0,2]]=c[[0,2]]+d*(1-k+k/u)
def centred(q,sleeve,rise=18.,also=(),alone=False):
    """The end of a sleeve is brought round the wrist, and what is on it with it."""
    own=np.unique(q['F3'][sleeve])
    S_=strewn(q['X'],q['F3'][sleeve],.5)
    for side in (-1,1):
        a=S_[S_[:,0]*side>0]; wrist=X_BODY[(X_BODY[:,0]*side>12)&ARMS]; hem=a[:,1].min(); ys=np.arange(hem,hem+rise,1.); off=[]
        for y in ys: r=a if alone else a[np.abs(a[:,1]-y)<.8]; b=wrist[np.abs(wrist[:,1]-max(y,wrist[:,1].min()+1.5))<1.5]; off.append(((b.min(0)+b.max(0))-(r.min(0)+r.max(0)))/2)
        off=gaussian_filter(np.array(off),(2,0),mode='nearest')
        for z in (q,*also): Z=z['X']; i=np.where((Z[:,0]*side>0)&np.isin(limb(z['W']),(1,3))&(Z[:,1]<hem+rise))[0]; i=np.intersect1d(i,own) if alone else i; Z[i[:,None],[0,2]]+=np.stack([np.interp(Z[i,1],ys,off[:,k]) for k in (0,2)],1)*(np.ones(len(i)) if alone else smooth(hem+rise,hem+rise*.3,Z[i,1]))[:,None]
def inside(q,low,high,out=.25,near=1.3,front=2.5):
    """One garment lies wholly within another where they touch, but for what is seen of it in front."""
    X=q['X']; f=np.unique(q['F3'][high]); r=np.full(len(X),-1); r[f]=np.arange(len(f)); s=Solid(X[f],r[q['F3'][high]],out); m=np.setdiff1d(np.unique(q['F3'][low]),f); m=m[X[m,2]<front]; at,n,d=s.near(X[m]); h=((X[m]-at)*n).sum(1); X[m]-=n*np.where((d<near)&(h>-out),h+out,0)[:,None]
def pressed(q,flap,cloth,out=.35):
    """A flap lies on the cloth."""
    X=q['X']; f=np.unique(q['F3'][cloth]); r=np.full(len(X),-1); r[f]=np.arange(len(f)); s=Solid(X[f],r[q['F3'][cloth]],out); m=np.setdiff1d(np.unique(q['F3'][flap]),f); at,n,_=s.near(X[m]); X[m]-=n*np.maximum(((X[m]-at)*n).sum(1)-out,0)[:,None]
X_BODY=X; ARMS=col('lowerarm','wrist')>.5
def disc(at,n,r=.58,thick=.22,ring=28):
    """A button with a rim, and four holes that are only dark."""
    n=n/np.linalg.norm(n); u=np.cross([0,1,0],n); u/=np.linalg.norm(u); v=np.cross(n,u); t=np.arange(ring)/ring*2*np.pi; c=np.cos(t)[:,None]*u+np.sin(t)[:,None]*v; rows=[(r*.96,0),(r,thick*.4),(r*.97,thick*.85),(r*.88,thick),(r*.76,thick*.82),(r*.68,thick*.62),(r*.3,thick*.6)]; P=np.concatenate([at+c*a+n*h for a,h in rows]+[(at+n*thick*.6)[None]]); F=[]
    for k in range(len(rows)-1):
        for i in range(ring): a,b=k*ring+i,k*ring+(i+1)%ring; F+=[[a,b,b+ring],[a,b+ring,a+ring]]
    k=(len(rows)-1)*ring; F+=[[k+i,k+(i+1)%ring,len(P)-1] for i in range(ring)]; return P,np.array(F)
def rebuttoned(done,b,cloth,look,r=.58,of=-1):
    """Other buttons where those were, among the pieces of that layer."""
    q=done[of]; c=parts(q); X_=q['X']; S_=strewn(done[-1]['X'],done[-1]['F3'][cloth],.2); at=[X_[c==k].mean(0) for k in np.unique(c[np.unique(q['F3'][b])])]; at=[a for i,a in enumerate(at) if all(np.linalg.norm(a-e)>1.2 for e in at[:i])]; P,F=[],[]; k=0
    for a in at: s=S_[(np.linalg.norm(S_[:,:2]-a[:2],axis=1)<r)&(S_[:,2]*a[2]>0)]; s=s[s[:,2]>s[:,2].max()-.5]; n=np.linalg.svd(s-s.mean(0))[2][2]; n*=np.sign(n[2]); o=np.r_[a[:2],s[:,2].mean()]; p,f=disc(o+n*(((s-o)@n).max()+.02),n,r); P.append(p); F.append(f+k); k+=len(p)
    P=np.concatenate(P); F=np.concatenate(F); done[of]=kept(q,~b); q=done[-1]; done.append(dict(name='buttons',X=P,W=q['W'][cKDTree(q['X']).query(P)[1]],F3=F,T=P[:,:2]*1.,FT3=F,mat={},lay='top',look=dict(weave='plain',**look)))
def necked(q,shirt,jacket,low=1.3,out=.35):
    """Behind the neck a jacket stands outside the shirt's collar, and a finger lower."""
    X=q['X']; S_=strewn(X,q['F3'][shirt],.3); S_=S_[S_[:,1]>-20]; m=np.unique(q['F3'][jacket]); m=m[(X[m,1]>-20)&(X[m,2]<5)]; a,r=np.arctan2(S_[:,0],-S_[:,2]),np.hypot(S_[:,0],S_[:,2]); b=np.arctan2(X[m,0],-X[m,2]); X[m,1]-=low*smooth(-17,-11,X[m,1])*smooth(5,1,X[m,2])
    for i,t in zip(m,b):
        k=np.abs(a-t)<.12
        if not k.any(): continue
        y=S_[k,1]; k[k]=np.abs(y-np.clip(X[i,1],y.min(),y.max()))<1; h=np.hypot(*X[i,[0,2]]); X[i,[0,2]]*=max(1,1+((r[k].max()+out)/h-1)*smooth(5,3,X[i,2]))
def closed(q,shirt,neck=6.7):
    """Beside and behind, a collar comes up to the neck, and what stands round it with it."""
    X=q['X']; polar=lambda P:(np.arctan2(P[:,0],-P[:,2]),np.hypot(P[:,0],P[:,2])); S_=strewn(X,q['F3'][shirt],.3); S_=S_[S_[:,1]>-15]; a,r=polar(S_); g=np.linspace(-np.pi,np.pi,49)
    near=np.array([np.percentile(r[np.abs(a-v)<.2],3) if (np.abs(a-v)<.2).any() else 9 for v in g]); gap=gaussian_filter(np.maximum(near-neck,0),1.5,mode='wrap'); m=np.where(X[:,1]>-24)[0]; c,h=polar(X[m]); d=np.interp(c,g,gap)*smooth(17,np.interp(c,g,near),h)*smooth(-24,-14,X[m,1])*smooth(5,1,X[m,2]); print('collar closed by',gap.round(1).tolist()[::6]); X[m[:,None],[0,2]]*=(1-d/np.maximum(h,1))[:,None]
def stood(q,shirt,down=5.,neck=6.5):
    """A collar that is only its fall gets the stand inside it, so that nothing but the shirt is seen between it and the neck."""
    X,F,T=q['X'],q['F3'][shirt],q['FT3'][shirt]; e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); t=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); _,i,n=np.unique(np.sort(e,1),axis=0,return_index=True,return_counts=True); e,t=e[i[n==1]],t[i[n==1]]
    k=((np.hypot(X[e][:,:,0],X[e][:,:,2])<7.3)&(X[e][:,:,1]>-13)&(X[e][:,:,2]<3.5)).all(1); e,t=e[k],t[k]; a=e.ravel(); P=X[a].copy(); P[:,[0,2]]*=(neck/np.hypot(P[:,0],P[:,2]))[:,None]; P[:,1]-=down; m,c=len(X),np.arange(len(e))*2; o=np.stack([e[:,1],e[:,0],m+c],1); p=np.stack([e[:,1],m+c,m+c+1],1); print('stand',len(e)); w=len(q['T']); U=q['T'][t.ravel()]; v=q['T'][np.unique(q['FT3'][shirt])].mean(0)
    return dict(q,X=np.concatenate([X,P]),W=np.concatenate([q['W'],q['W'][a]]),F3=np.concatenate([q['F3'],o,p]),T=np.concatenate([q['T'],U+(v-U)*[0,1]]),FT3=np.concatenate([q['FT3'],np.stack([t[:,1],t[:,0],w+c],1),np.stack([t[:,1],w+c,w+c+1],1)]))
def below(q,y=-64):
    """Of trousers under a jacket, no more than comes out of it."""
    return kept(q,q['X'][q['F3']][:,:,1].min(1)<y)
def dinner(done):
    q=done[-1]; right,left=isle(q,(.36,.75,.44,.85)),isle(q,(.53,.75,.61,.85)); rl,ll=isle(q,(.18,.75,.23,.85)),isle(q,(.25,.75,.3,.85)); above(q,rl,right); above(q,left,right|rl,.5,2.6); above(q,ll,left|right|rl); inside(q,left|right|isle(q,(.05,.75,.12,.85)),rl|ll,.2); centred(q,isle(q,(.5,.12,.56,.22)),also=done[-2:-1]); t=done[-2]; y=t['X'][t['F3']][:,:,1]; rebuttoned(done,isle(t,(.7,.2,.97,.7))&(y>-52).all(1),left,dict(color='#0c0c0e',rough=.3),.95,-2); done[-3]=below(done[-3])
def double(done):
    q=done[-1]; left,right=isle(q,(.28,.7,.38,.85)),isle(q,(.05,.7,.15,.85)); ll,rl=isle(q,(.47,.5,.505,.6)),isle(q,(.515,.5,.55,.6)); above(q,rl,right); above(q,left,right|rl); above(q,ll,left|right|rl); inside(q,isle(q,(.62,.82,.72,.88)),left|right|rl|ll|isle(q,(.1,.25,.25,.35),(.65,.69,.75,.73))); necked(q,isle(q,(.44,.8,.77,.94)),left|right|isle(q,(.1,.25,.25,.35),(.65,.69,.75,.73))); closed(q,isle(q,(.44,.88,.77,.94))); centred(q,isle(q,(.45,.15,.55,.25)),also=done[-2:-1]); t=done[-2]; centred(t,isle(t,(.5,.82,.55,.88)),4.,alone=True); done[-2]=below(t); seated(q,isle(q,(.86,.86,.9,.9)),isle(q,(.28,.7,.38,.85),(.05,.7,.15,.85))|isle(q,(.45,.15,.55,.25))); done[-1]=stood(q,isle(q,(.44,.88,.77,.94)))
def coverall(done):
    q=done[-1]; cuffed(q,isle(q,(.57,.73,1,.98)),1.); flap=isle(q,(.43,.78,.47,.81)); y=q['X'][q['F3']][:,:,1].mean(1); pressed(q,flap&(y>-45),~flap&(y>-50)&(np.abs(q['X'][q['F3']][:,:,0].mean(1))<19))
def polo(done):
    """Its buttons are cubes, its neck is as wide as a boat's, and its collar lies on the shoulders like a child's: round buttons, cloth up to the neck, and a collar that stands there and turns over."""
    q=done[-1]; rebuttoned(done,isle(q,(.55,.5,.57,.57)),isle(q,(0,0,.54,1)),dict(color='#e9e6dd',rough=.35)); b=done.pop(); q=done[-1]; done[-1]=q=kept(q,~isle(q,(.8,.2,.88,.4))); done+=[*collar(q),b]
def sheet(P,away):
    """The triangles of rows of corners, facing away from a place."""
    m,n=P.shape[:2]; i=np.arange(m*n).reshape(m,n); A,B,C,D=i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]; F=np.concatenate([np.stack([A,B,C],-1).reshape(-1,3),np.stack([A,C,D],-1).reshape(-1,3)]); X_=P.reshape(-1,3); c=X_[F]; return F if (np.cross(c[:,1]-c[:,0],c[:,2]-c[:,0])*(c.mean(1)-away)).sum()>0 else F[:,::-1]
def lain(P,on,out,times=6,ends=(1,-1)):
    """Rows of corners are pushed off what they lie on, and lie smooth."""
    a,b=ends
    for _ in range(times):
        Q=P.reshape(-1,3)
        for s in on: at,n,d=s.near(Q); h=((Q-at)*n).sum(1); Q=Q+n*np.where((h<out)&(h>-6),out-h,0)[:,None]
        P=Q.reshape(P.shape); K=P.copy(); K[1:-1]=.5*K[1:-1]+.25*(K[2:]+K[:-2]); K[:,1:-1]=.5*K[:,1:-1]+.25*(K[:,2:]+K[:,:-2]); K[:a]=P[:a]; K[b:]=P[b:] if b<0 else K[b:]; P=K
    return P
def collar(q,fall=5.4,opens=13.,around=150):
    X_,F=q['X'],q['F3']; e=np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1); u,n=np.unique(e,axis=0,return_counts=True); r=np.unique(u[n==1]); r=r[(X_[r,1]>-18.2)&(np.abs(X_[r,0])<14)]; p=X_[r]; mid=np.array([0,0,-.3]); t=np.linspace(np.radians(opens),2*np.pi-np.radians(opens),around); fine=np.linspace(0,2*np.pi,721)[:-1]
    # the neckline there is, from the opening round behind to the opening
    a=np.arctan2(p[:,0],p[:,2]-mid[2])%(2*np.pi); o=np.argsort(a); foot=np.stack([np.interp(t,fine,gaussian_filter(np.interp(fine,np.r_[a[o]-2*np.pi,a[o],a[o]+2*np.pi],np.tile(p[o,k],3)),5,mode='wrap')) for k in range(3)],1)
    f=(1+np.cos(t))/2; side=np.abs(np.sin(t)); out=np.stack([np.sin(t),0*t,np.cos(t)],1); ring=lambda R,y:mid+out*R[:,None]+np.stack([0*t,y,0*t],1); base=ring(7.9+.4*side-1.1*f**4,-10.2-1.*side**2-5.4*f**1.6); crest=ring(7.35+.3*side-.9*f**4,-7.4-1.3*side**2-5.6*f**1.6)
    yoke=np.stack([foot*(1-s)+base*s for s in np.linspace(0,1,9)]); yoke=lain(yoke,[Solid(X,BODY,.3)],.45); base=yoke[-1]; tip=np.exp(-((np.minimum(t,2*np.pi-t)-np.radians(opens))/.42)**2)
    stand=[base*(1-s)+crest*s for s in np.linspace(0,1,6)]+[crest+out*.27*(1-np.cos(h))+[0,.27*np.sin(h),0] for h in np.radians((35,75,120,155))]; down=out+np.stack([np.sign(np.sin(t))*.25*tip,-.75-1.6*(1-side)**1.3,0*t],1); down/=np.linalg.norm(down,axis=1,keepdims=True); L_=fall+1.3*tip
    over=np.stack([crest+out*.54+down*(L_*s)[:,None]+[0,-.1,0] for s in np.linspace(.04,1,13)]); G=Solid(np.concatenate([X_,yoke.reshape(-1,3)]),np.concatenate([F,sheet(yoke,mid-[0,25,0])+len(X_)]),.25); over=lain(over,[G],.3,8)
    g=np.cross(np.gradient(over,axis=0),np.gradient(over,axis=1)); g/=np.linalg.norm(g,axis=2,keepdims=True)+1e-9; g*=np.sign((g*(over-mid+[0,20,0])).sum()); top=over+g*.13; P=np.concatenate([np.stack(stand),top,(over[-1:]+top[-1:])/2+(top[-1:]-top[-2:-1])*.12,over[::-1]])
    along=lambda P,k:np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P[:,k],axis=0),axis=1))]); arc=lambda P,k:np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P[k],axis=0),axis=1))])
    def piece(name,P,away,k,look): Xc=P.reshape(-1,3); F2=sheet(P,away); F2=F2[:,::-1] if name=='trim' else F2; return dict(name=name,X=Xc,W=q['W'][cKDTree(X_).query(Xc)[1]],F3=F2,T=np.stack([np.tile(arc(P,k),len(P)),np.repeat(-along(P,around//4),around)],1),FT3=F2,mat={},lay='top',look=look)
    # up behind, over the top and down in front: the stand's own face is the one to the neck
    c=piece('trim',P,mid,8,dict(weave='rib',color='#2c4a63',dye=1)); y=piece('yoke',yoke,mid-[0,25,0],0,dict(weave='pique',color='#2c4a63',dye=1)); return y,c
