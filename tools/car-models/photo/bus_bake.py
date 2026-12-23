# The bus. Its faces are flat, so each comes straight off a photograph through the four corners of it that are known.
import carbake; carbake.W=2048
from carbake import *
import panels
from panels import Panels,solid
from bus_setup import *
flat=lambda axis,out,at,uv,slope=0:dict(axis=axis,out=out,norm=uv,pow=[(0,0),(1,0),(0,2)],guess=[at,*(slope if slope else (0,0))])
SPEC=dict(low=flat('z',1,HALF,((0,3),(1.5,1.5))),roof=flat('y',1,ROOF,((0,3),(0,1.2)),(0,-.03)),front=flat('x',1,FRONT,((1.6,1.5),(0,1.2)),(-.07,-.07)),rear=flat('x',-1,REAR,((1.6,1.5),(0,1.2)),(.03,.04)),floor=flat('y',-1,LOW,((0,3),(0,1.2))))
P=Panels(SPEC,[list(SPEC)]); c=np.concatenate([np.array(p['guess'],float) for p in SPEC.values()]); np.save('bus-c.npy',c)
V,T=solid(P,c,((REAR-.1,FRONT+.1),(.2,3.3),(0,1.35)),edge=.055,step=.03); print(V.min(0).round(2),V.max(0).round(2),len(T)); np.savez('bus-mesh.npz',V=V,T=T)
def homography(A,B):
    M=[]
    for (x,y),(u,v) in zip(A,B): M+=[[x,y,1,0,0,0,-u*x,-u*y,-u],[0,0,0,x,y,1,-v*x,-v*y,-v]]
    return np.linalg.svd(np.array(M,float))[2][-1].reshape(3,3)
class Flat(Shot):
    """A photograph of one flat face of the bus: a homography from the face's metres to its pixels."""
    def __init__(s,file,axis,side,world,pixels): Photo.__init__(s,file,[0]*10); s.axis=axis; s.side=side; s.H3=homography(world,pixels)
    def px(s,X): q=np.stack([X[:,s.axis],X[:,1],np.ones(len(X))],-1)@s.H3.T; return q[:,:2]/q[:,2:]
box4=lambda f,a,b,c,d:f([(a,b),(c,b),(c,d),(a,d)])
u1=lambda P:[(200+x/2.5714,270+y/2.5714) for x,y in P]; u3=lambda P:[(250+x/1.2587,520+y/1.2587) for x,y in P]; u4=lambda P:[(900+x/3,560+y/3) for x,y in P]
m=142.3; at=lambda x,y:(527+(x+3.05)*m,437+.0092*(x+3.05)*m-(y-.48)*m)   # the side view is square on: metres to its pixels
W4=[(-6,.5),(5,.5),(5,3),(-6,3)]; A=Flat('photos/202.jpg',0,1,W4,u3([at(*p) for p in W4]))
R=Flat('photos/203.jpg',2,1,[(-1.25,.33),(1.2,.33),(1.2,3.08),(-1.25,3.08)],u1([(28,1383),(862,1465),(872,48),(100,132)]))
B=Flat('photos/204.jpg',2,1,[(1.25,.33),(-1.25,.33),(-1.25,3.02),(1.25,3.02)],u4([(165,1262),(985,1236),(966,252),(180,202)]))
R.mark('tail',u1([(733,893),(790,935),(826,985),(831,1215),(800,1253),(720,1278),(726,1100)])); R.mark('blank',box4(u1,270,285,575,415),box4(u1,350,470,450,665),box4(u1,350,840,415,900),box4(u1,85,1070,280,1115),box4(u1,555,1090,692,1138),box4(u1,335,1145,405,1205),box4(u1,540,1212,722,1275),box4(u1,60,1185,210,1240),box4(u1,365,180,450,280),box4(u1,700,240,750,270)); R.mark('plate',box4(u1,275,1300,465,1390))
B.mark('lamps',*[u4(oval(x,y,24,26)) for x,y in ((276,1092),(326,1105),(379,1112))]); B.mark('sign',box4(u4,360,285,850,425)); B.mark('blank',box4(u4,195,825,375,895),box4(u4,300,510,345,555),box4(u4,615,920,700,955),box4(u4,255,300,300,340)); B.mark('badge',box4(u4,615,1030,705,1130)); B.mark('plate',box4(u4,560,1165,775,1245))
RECT={'side':(0,0,1440,356,(REAR,FRONT),(.30,3.18)),'left':(0,360,1440,356,(REAR,FRONT),(.30,3.18)),'front':(1444,0,300,356,(0,1.28),(.30,3.18)),'rear':(1748,0,300,356,(0,1.28),(.30,3.18)),'top':(1444,360,300,120,(REAR,FRONT),(0,1.28)),'wheel':(1444,500,212,212,(0,1),(0,1)),'plain':(1700,500,40,40,(0,1),(0,1)),'dark':(1760,500,40,40,(0,1),(0,1))}
K=Bake('bus',SPEC,[list(SPEC)],ARCH,RECT,target=1500)
K.cuts(lambda P,n:np.minimum(np.where(P[:,0]<-6.2,np.abs(R.f('tail',P))/115,9),np.where(P[:,0]>5.2,np.abs(B.f('lamps',P))/110,9)),[('lamp_rear',lambda P:R.f('tail',P),lambda v,n:v[:,0]<-6.35),('lamp_front',lambda P:B.f('lamps',P),lambda v,n:v[:,0]>5.35)],longest=.13)
def calm(a,grey=.9):
    """The bodywork grey under whatever light it was taken in; what is green, red or amber stays so."""
    g=lum(a)[...,None]; r,gg,b=a[...,0],a[...,1],a[...,2]; keep=np.clip(np.maximum(gg/(np.maximum(r,b)+.02)-1.25,r/(b+.02)-1.8)*3,0,1)[...,None]; return a*keep+(g*grey+a*(1-grey))*(1-keep)
K.paint(np.ones(len(K.X)),.42); K.mask[:]=0; ch=K.ch; X=K.X; ink=np.array([.0045,.005,.0055])
sel=lambda i:(ch==i)&K.on
S_=calm(A.sample(X)); S_=np.minimum(S_*.8,.55); K.col[sel(0)]=S_[sel(0)]
rr=R.sample(R.on(X)); rr=calm(rr)*.75; f=R.at(R.sdf('blank'),X); rr=np.where((f<2)[:,None],ink,rr); f=R.at(R.sdf('plate'),X); rr=np.where((f<2)[:,None],.36,rr); K.col[sel(3)]=np.minimum(rr,.6)[sel(3)]
low=X[:,1]<1.18; Q=X.copy(); Q[:,2]=np.where(low,np.abs(X[:,2]),-np.abs(X[:,2])); B.on=lambda P:P
bb=B.sample(Q); blue=np.clip((bb[:,2]/(np.maximum(bb[:,0],bb[:,1])+.02)-1.35)*2,0,1)[:,None]; bb=bb*(1-blue)+blue*lum(bb)[:,None]*np.array([.12,1.5,.25]); bb=calm(bb); glass=(~low)&(X[:,1]<2.86); bb=np.where(glass[:,None],np.minimum(lum(bb)[:,None]*.08+.005,.016),bb)
for n_,v_ in (('blank',ink),('sign',ink),('badge',.02),('plate',.36)):
    f=B.at(B.sdf(n_),Q); bb=np.where((f<1.5)[:,None],v_,bb)
K.col[sel(2)]=np.minimum(bb*1.05,.6)[sel(2)]; K.col[sel(1)]=.46
# ---- the side, tidied: every door shut, nobody's name on it; then the left side, which has no doors
x0,y0,w,h,(a0,a1),(b0,b1)=RECT['side']; C=np.clip(K.col,0,1).reshape(2048,2048,3); I=C[y0:y0+h,x0:x0+w].copy()
def cr(u,v): X_=(u-527)/m-3.05; Y_=.48-(v-437-.0092*(u-527))/m; return (X_-a0)/(a1-a0)*w,(b1-Y_)/(b1-b0)*h
def fill(u0,v0,u1_,v1,val=None,img=None):
    img=I if img is None else img; p,q=cr(u0,v0); r,s=cr(u1_,v1); p,q,r,s=[int(round(t)) for t in (p,q,r,s)]; img[q:s,p:r]=ink if val is None else val
def paste(src,dst,img,v0=150,v1=482):
    s0,s1,d0,d1=[cr(u,300)[0] for u in (*src,*dst)]; q,s=[int(round(cr(src[0],v)[1])) for v in (v0,v1)]; n=int(round(d1))-int(round(d0)); xs=np.linspace(s0,s1,n); shift=cr(src[0],300)[1]-cr(dst[0],300)[1]
    yy=np.arange(q,s); yy=yy[(yy>=0)&(yy<h)]; o=np.stack([nd.map_coordinates(I0[...,i],[np.repeat((yy+shift)[:,None],n,1),np.repeat(xs[None],len(yy),0)],order=1,mode='nearest') for i in range(I0.shape[2])],-1); img[yy[0]:yy[-1]+1,int(round(d0)):int(round(d0))+n]=o
for r_ in ((1090,325,1220,385),(1088,185,1296,248),(1430,170,1490,255),(1340,195,1415,232),(1283,258,1524,347),(735,340,776,378),(1472,328,1535,345),(1545,205,1700,300),(705,165,725,190),(1000,330,1032,400),(1735,340,1760,400)): fill(*r_)
fill(1545,212,1628,300,(.010,.011,.013)); fill(1642,212,1718,300,(.010,.011,.013)); vv,uu=np.mgrid[0:h,0:w]; xx=a0+(uu+.5)/w*(a1-a0); yy_=b1-(vv+.5)/h*(b1-b0); U=527+(xx+3.05)*m; V_=437+.0092*(xx+3.05)*m-(yy_-.48)*m
skirt=V_>425; I[skirt]=lum(I[skirt])[:,None]  # the marker lamps are out
out=((U<100)&(V_<112)&(np.hypot(U-100,V_-112)>57))|((U>1690)&(V_<130)&(np.hypot(U-1690,V_-130)>57))|(V_<56+.0113*(U-100)); I[out]=.42
# the lights are on inside: brightest at the ceiling, the panes' own frames and rails over it
glow=np.zeros((h,w),np.float32)
def pane(u0,v0,u1_,v1,top,foot):
    global I
    d=np.minimum.reduce([U-u0,u1_-U,V_-v0,v1-V_]); a=np.clip(d/3+.5,0,1); t=np.clip((V_-v0)/(v1-v0),0,1); L=lum(I); L=np.minimum(L*2.2,.22)
    body=(top+(foot-top)*t)*(.88+.12*np.sin(U*.21)*np.sin(U*.047)); J=(body+L)[...,None]*np.array([1.,.97,.88]); I=I*(1-a[...,None])+J*a[...,None]; np.maximum(glow,a,out=glow)
for u0,u1_ in ((396,503),(508,624),(632,789),(1012,1152),(1160,1290),(1297,1464)): pane(u0,166,u1_,316,.15,.035)
for u0,u1_ in ((1548,1627),(1643,1718)): pane(u0,180,u1_,436,.17,.05)
I0=np.concatenate([I,glow[...,None]],-1); I=I0.copy()
paste((1528,1738),(172,392),I); paste((1528,1738),(792,1008),I)
Lf=I0.copy(); paste((612,792),(172,392),Lf); paste((612,792),(792,1008),Lf); paste((612,792),(1528,1745),Lf)
C[y0:y0+h,x0:x0+w]=I[...,:3]; X1,Y1=RECT['left'][:2]; C[Y1:Y1+h,X1:X1+w]=Lf[...,:3]; lit=np.zeros((2048,2048)); lit[y0:y0+h,x0:x0+w]=I[...,3]; lit[Y1:Y1+h,X1:X1+w]=Lf[...,3]; K.col=C.reshape(-1,3); K.base=.46
import export as ex
real=ex.export; blue=Image.fromarray((np.stack([lit*0,lit*0,lit],-1)*255).round().astype('uint8')); ex.export=lambda car,im:real(car,[i.crop((0,0,2048,1024)) for i in (im[0],blue)],2)
hub=np.array([3.05,.48,0]); K.done(A,(hub,u3([(1395,445)])[0]),.492,1.0)
