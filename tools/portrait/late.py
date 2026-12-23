# Cameras of the close-ups, on the measured head: first by the face's points or by hand, then by the skin itself.
import sys
from chain import *
from pose2 import lm2
from fit import EAR
z=np.load('w/stereo2.npz'); X=X3.copy(); X[:len(z['X'])]=z['X']; PV={int(k[1:]):z[k] for k in z.files if k[0]=='p' and k[1:].isdigit()}
import chain; chain.PV=PV; mE=mir[EAR]
def view(yaw,pitch=0,roll=0): return Ro.from_euler('zxy',[roll,pitch,yaw]).as_rotvec()
sf=np.load('w/sift.npz'); ALL=[view(a,b_,c) for a in (0,.5,-.5) for b_ in (0,.6) for c in (0,np.pi/2,-np.pi/2,np.pi)]
print('19',PV[19].round(2))
m14=[(1625,1574),(1355,1527),(1298,1574),(1115,1748),(1542,2122),(1548,2267),(1307,1617),(1749,1582)]; m23=np.array([(553,1833),(339,2682),(469,2858),(974,3429),(2201,2123),(2737,2096),(605,2846),(629,1461)],float); q,ok=lift(14,m14,X)
for f in (2600.,2679.,2723.,2800.,3100.):
    p,e=pnp(q,m23,f,ALL); print(23,f,p.round(2),e.round(0))
    if f==2723.: PV[23]=p
m=sf['18_23']; qq,ok=lift(23,m[:,2:],X); p,e=pnp(qq[ok],m[ok,:2],3556.,[(Ro.from_euler('z',a)*Ro.from_rotvec(PV[23][:3])).as_rotvec() for a in (0,np.pi/2,-np.pi/2)]); PV[18]=p; print(18,p.round(2),np.percentile(e,[50,90]).round(1))
P22={0:(1290,1470),1:(1705,2100),2:(1665,2650),3:(1310,3395),4:(1190,2600),6:(1410,2330),8:(1310,2570),9:(1540,1530),10:(1490,3150)}
P20={0:(2835,1575),3:(2850,3555),8:(2880,2770),6:(2790,2400),9:(2620,1650),2:(2560,2850)}
m7,_=lift(7,[(1545,1573)],X); q=np.concatenate([X[[EAR[i] for i in P22]],m7]); c=np.array([*P22.values(),(2010,2160)],float); w=np.r_[np.ones(len(P22)),3.]; w[[1,2,8]]=.3
R7=Ro.from_rotvec(PV[7][:3]); st=[(Ro.from_euler('y',y)*R7).as_rotvec() for y in (0,-.3,-.6,.3,.6)]
for r in st: p,e=pnp(q,c,3556.,[r],w); print('  22 try',p.round(2),e.round(0),'cost',(np.minimum(e,60)*w).sum().round(0))
p=min((pnp(q,c,3556.,[r],w) for r in st),key=lambda a:(np.minimum(a[1],60)*w).sum()); p,e=p; PV[22]=p; print(22,p.round(2),e.round(0))
q=X[[mE[i] for i in P20]]; c=np.array([*P20.values()],float)
PV[20],e=pnp(q,c,3556.,[view(2.2)]); m=sf['20_21']; qq,ok=lift(20,m[:,:2],X); PV[21],e=pnp(qq[ok],m[ok,2:],3556.,[PV[20][:3]]); print(21,PV[21].round(2),np.percentile(e,[50,90]).round(1))
import pairs
def fine(v,refs,rounds=3,s=22.):
    N=normals(X,Tall)
    for k in range(rounds):
        jobs=[];kp={}
        for r in refs: a,mm,TT,BB=warp(X,N,v,PV[v],r,PV[r]); jobs.append((f'{v}_{r}',a,mm,v)); kp[r]=(mm,TT,BB)
        o=flows(jobs,s); Q=[pts_of(v,r,o,*kp[r],n=4000) for r in refs]; t=np.concatenate([q[0] for q in Q]); b=np.concatenate([q[1] for q in Q]); c=np.concatenate([q[2] for q in Q]); q=(X[Tall[t]]*b[...,None]).sum(1)
        if len(q)<150: print(v,'few',len(q)); return
        p,e=pnp(q,c,PV[v][6],[PV[v][:3]]); PV[v]=p; print(v,refs,[len(z[0]) for z in Q],'px',np.percentile(e,[50,80,95]).round(1),flush=True)
fine(23,(14,16)); fine(18,(23,9)); fine(22,(7,13)); fine(20,(5,11)); fine(21,(20,))
np.savez('w/late.npz',X=X[:len(z['X'])],**{f'p{v}':p for v,p in PV.items()})

