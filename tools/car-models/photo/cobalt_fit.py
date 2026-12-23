# The Cobalt's panels, fitted to its marks and to its outlines.
import json,time
import numpy as np
from PIL import Image
from panels import *
sol=json.load(open('cobalt-solved.json')); P=sol['points']; F={'021':'photos/021.jpg','008':'photos/008.jpg','014':'photos/014.jpg','007':'photos/007.jpg'}
SPEC=dict(
 low=dict(axis='z',out=1,norm=((0,2),(.65,.4)),pow=[(0,0),(1,0),(2,0),(3,0),(4,0),(6,0),(0,1),(0,2),(0,3),(1,1),(2,1),(4,1),(1,2),(2,2)],guess=[.85]+[0]*13),
 up=dict(axis='z',out=1,norm=((0,1.5),(1.05,.4)),pow=[(0,0),(1,0),(2,0),(0,1),(0,2),(1,1),(2,1)],guess=[.79,0,0,-.17,0,0,0]),
 hood=dict(axis='y',out=1,norm=((1.6,.6),(0,.8)),pow=[(0,0),(1,0),(2,0),(0,2),(0,4),(1,2)],guess=[1.,-.08,-.02,-.03,-.03,0]),
 screen=dict(axis='y',out=1,norm=((.75,.4),(0,.7)),pow=[(0,0),(1,0),(2,0),(0,2),(1,2),(0,4)],guess=[1.25,-.2,0,-.03,0,0]),
 roof=dict(axis='y',out=1,norm=((-.4,.7),(0,.6)),pow=[(0,0),(1,0),(2,0),(3,0),(0,2),(0,4),(1,2)],guess=[1.51,0,-.03,0,-.03,-.03,0]),
 back=dict(axis='y',out=1,norm=((-1.4,.4),(0,.7)),pow=[(0,0),(1,0),(2,0),(0,2),(1,2),(0,4)],guess=[1.3,.2,0,-.03,0,0]),
 lid=dict(axis='y',out=1,norm=((-1.9,.3),(0,.7)),pow=[(0,0),(1,0),(2,0),(0,2),(1,2),(0,4)],guess=[1.15,.03,0,-.03,0,0]),
 front=dict(axis='x',out=1,norm=((.6,.3),(0,.8)),pow=[(0,0),(1,0),(2,0),(3,0),(0,2),(0,4),(0,6),(1,2),(2,2),(1,4)],guess=[2.25,0,-.03,0,-.1,-.1,-.2,0,0,0]),
 rear=dict(axis='x',out=-1,norm=((.75,.35),(0,.8)),pow=[(0,0),(1,0),(2,0),(3,0),(0,2),(0,4),(0,6),(1,2),(2,2),(1,4)],guess=[-2.19,0,.03,0,.05,.05,.15,0,0,0]),
 belt=dict(axis='y',out=1,norm=((0,1.2),(0,.8)),pow=[(0,0),(1,0),(2,0),(4,0)],guess=[1.045,0,.02,.05]),
 floor=dict(axis='y',out=-1,norm=((0,2),(0,.8)),pow=[(0,0),(1,0),(2,0),(4,0)],guess=[.235,0,0,.04],stiff=1))
GROUPS=[['low','belt','hood','lid','front','rear','floor'],['low','up','roof','screen','back','floor','front','rear']]
USE=dict(belt=[(.886,1.05,.76),(-.2,1.04,.78),(-1.2,1.085,.75),(1.35,1.22,.6),(-1.75,1.24,.6)],low='rep dcrease door_low seam_low hand_f hand_r arch_f arch_r bf_arch bg_arch bg_kink tl_to bg_lamp seam_belt hl_low'.split(),
 up='fga btop qtr rdoor seam_belt ws_top rs_top'.split(),hood='hood_lamp hoodrear hl_out hood_c'.split()+[(1.2,1.055,0),(1.6,1.,0),(1.95,.94,0),(1.6,.975,.45),(1.95,.9,.42)],screen='cowl ws_top hoodrear'.split(),roof='ws_top rs_top btop ant'.split(),
 back='rs_top rs_low'.split(),lid='rs_low trunk'.split(),front='plf_t plf_b gr_bot gr_topc hood_c int emb_f fogtip hl_in drl_in gr_top fog hood_lamp hl_low bf_arch'.split()+[(2.255,.3,0),(2.2,.3,.42)],
 rear='strip plr_t plr_b emb_r lock tl_ti tl_bi bg_lamp'.split(),floor=[(2.2,.285,0),(1.95,.27,.6),(0,.235,0),(.8,.235,.7),(-.8,.235,.7),(-2.1,.295,0),(-1.9,.285,.6)])
SKIP={'021':[(640,300,700,420),(1380,340,1610,500),(60,900,300,1260),(1100,0,1300,150)],'008':[(90,290,215,390),(600,0,720,110)],'014':[(300,300,360,420),(850,0,900,130),(1240,310,1370,440),(80,860,140,930)],'007':[(180,220,290,320)]}
if __name__=='__main__':
    t=time.time(); PN=Panels(SPEC,GROUPS); views=[]
    for k in F: m=np.array(Image.open(f'cut/{k}.png'))[...,3]>127; views.append((sol['cams'][k],m.shape[1],m.shape[0],outline(m,260,SKIP[k])))
    c=fitted(PN,P,USE,views); print('s',round(time.time()-t,1)); np.save('cobalt-c.npy',c)
    V,T=solid(PN,c,((-2.45,2.45),(.05,1.6),(-1,1))); print(V.min(0).round(3),V.max(0).round(3),len(T)); np.savez('cobalt-mesh.npz',V=V,T=T)
    for k in F: overlay(F[k],V,T,sol['cams'][k],f'look-{k}.jpg')
    print('s',round(time.time()-t,1))
