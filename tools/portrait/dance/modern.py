# A dance that somebody really danced, for the person of /men. -> src/assets/men/dance/modern.bin.gz
# usage: modern.py motions.zip   (AIST++ annotations, "Motion Data Only", CC BY 4.0, Google LLC: https://google.github.io/aistplusplus_dataset/)
# Only how the dancer's joints turn is taken from there: no film, no music and no body model. What is written is one row for
# each moment, as src/components/three/menStance.ts tells a pose, on the bones of whoever is at /men.
import sys,pickle,zipfile,numpy as np
from scipy.spatial.transform import Rotation as R
from body import HERE,unit,dot,yxz,near,told,packed,say
TAKE,BPM,FIRST,BEATS,RATE='gLH_sFM_cAll_d17_mLH4_ch12',120,16,32,20
# Somebody with the arms held out, in metres; only the directions matter.
PARENT=[-1,0,0,0,1,2,3,4,5,6,7,8,9,9,9,12,13,14,16,17,18,19]
BONES=np.array([[0,0,0],[.07,-.09,0],[-.07,-.09,0],[0,.11,-.027],[.035,-.38,-.005],[-.035,-.38,-.005],[0,.135,0],[-.0145,-.4,-.043],[.0145,-.4,-.043],[0,.053,.025],[.026,-.055,.12],[-.026,-.055,.12],[0,.21,-.04],[.08,.12,-.036],[-.08,.12,-.036],[0,.075,.05],[.094,.03,-.009],[-.094,.03,-.009],[.257,-.013,-.024],[-.257,-.013,-.024],[.252,.008,-.003],[-.252,.008,-.003]])
def main():
    d=pickle.loads(zipfile.ZipFile(sys.argv[1]).read(f'motions/{TAKE}.pkl')); turn=d['smpl_poses'].reshape(-1,24,3); went=d['smpl_trans']/d['smpl_scaling']
    G,P=[],[]
    for j in range(22):
        r=R.from_rotvec(turn[:,j]); up=PARENT[j]; G.append(r if j==0 else G[up]*r); P.append(went if j==0 else P[up]+G[up].apply(BONES[j]))
    a,b=[int(round(k*3600/BPM)) for k in (FIRST,FIRST+BEATS)]; pad=30; a0,b0=max(0,a-pad),min(len(turn),b+pad)
    # Looking at whoever looks, on the whole.
    ahead=G[9].apply([0,0,1])[a:b].mean(0); face=R.from_euler('y',-np.arctan2(ahead[0],ahead[2])); G=[face*g[a0:b0] for g in G]; P=[face.apply(p[a0:b0]) for p in P]; n=b0-a0
    # The chest is one piece here, from the small of the back to the shoulders.
    def torso(spine,neck,left,right): y=unit(neck-spine); x=unit(left-right-y*dot(left-right,y)); return np.stack([x,y,np.cross(x,y)],-1)
    still=[BONES[0]]; [still.append(still[PARENT[j]]+BONES[j]) for j in range(1,22)]; T=R.from_matrix(torso(P[3],P[12],P[16],P[17])@torso(*(still[j] for j in (3,12,16,17))).T)
    hips,chest,head=yxz(G[0]),yxz(T),yxz(T.inv()*G[15]); hips[:,1]=near(hips[:,1],np.zeros(n),pad); chest[:,1]=near(chest[:,1],hips[:,1],pad); head[:,1]=near(head[:,1],np.zeros(n),pad)
    row=told(P,T,G[0],hips,chest,head,[G[7+s].apply([(1-2*s)*.2,0,1]) for s in (0,1)],pad,b-a)
    when=np.linspace(pad,pad+b-a,int((b-a)/60*RATE)+1); row=np.stack([np.interp(when,np.arange(n),c) for c in row.T],1)
    z=packed(row,BEATS); open(HERE+'/../../../src/assets/men/dance/modern.bin.gz','wb').write(z); print(row.shape,len(z)); say(row)
main()
