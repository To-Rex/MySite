# The Gentra's panels, fitted to its marks and to its outlines.
from sedan import panels,GROUPS,fit
SPEC=panels(hood=(1.6,.6),screen=(.65,.4),back=(-1.45,.35),lid=(-1.95,.25),guess=dict(hood=.96,screen=1.2,roof=1.44,back=1.2,lid=1.0,front=2.2,rear=-2.2,belt=1.0,floor=.25,low=.84,up=.76))
SPEC['low']['pow']+=[(1.30,.29,.38,.13),(-1.30,.29,.36,.13)]; SPEC['low']['guess']+=[.02,.02]
SPEC['hood']['pow']+=[(3,0)]; SPEC['hood']['guess']+=[0]; SPEC['hood']['free']=(.85,-1); SPEC['lid']['free']=(-1.55,1)
F={'049':'photos/049.jpg','056':'photos/056.jpg','060':'photos/060.jpg','023':'photos/023.jpg'}
USE=dict(belt=[(.8,1.0,.72),(-.26,.99,.74),(-1.37,1.035,.70),(1.35,1.2,.6),(-1.8,1.2,.6)],
 low='rep door_low seam_low rdoor_low hand_f hand_r arch_f arch_r bf_arch bg_arch strip_f strip_seam strip_r tl_to tl_bo seam_belt hl_out'.split(),
 up='fga fga2 btop qtr rdoor_belt seam_belt ws_top rs_top'.split(),hood='hood_lampo hoodrear hl_up gr_top'.split()+[(1.2,1.0,0),(1.6,.935,0),(1.95,.84,0)],
 screen='cowl ws_top hoodrear'.split(),roof='ws_top rs_top btop'.split(),back='rs_top rs_low'.split(),lid='rs_low lidc tl_tm tl_ti'.split(),
 front='plf_t plf_b gr_top emb_f hl_in hl_up fog_in fog_out hood_lampo hl_out bf_arch'.split()+[(2.21,.30,0)],
 rear='plr_t plr_b emb_r lock tl_ti tl_bi tl_bo tl_to bar lidlow'.split(),floor=[(2.2,.245,0),(1.95,.205,.62),(0,.225,0),(.8,.225,.7),(-.8,.225,.7),(-2.15,.30,0),(-1.9,.27,.6)])
SKIP={'049':[(300,290,520,470),(1270,235,1370,330),(100,520,260,820),(530,700,720,1180)],'056':[(1470,265,1580,370),(1600,520,1739,760),(240,740,530,911),(830,600,1110,911)],'060':[(390,240,500,350),(1360,250,1540,380),(140,900,430,1108),(1235,640,1380,1108),(1600,480,1744,820)],'023':[(440,500,520,600),(140,690,640,1000),(1040,740,1330,1060),(1400,880,1670,1010)]}
if __name__=='__main__': fit('gentra',SPEC,USE,F,SKIP)
